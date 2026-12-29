#!/usr/bin/env node
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { applyBundle, extractBundleFromText } from "../src/ai-helper.mjs";
import { exportDossier } from "../src/dossier.mjs";
import { exportStandardArtifact } from "../src/exporters.mjs";
import { createProjectFromUrl } from "../src/hub.mjs";
import { importReplicationPlan, initProject } from "../src/manifest.mjs";
import { NodeWorkspaceStore } from "../src/node-workspace-store.mjs";
import {
  getProjectStatus,
  rehearseDeclaredJob,
  runAdHocFileCheck,
  runChecks,
  runDeclaredJob,
  runProjectPreflight,
  verifyChapter,
} from "../src/orchestrator.mjs";
import { PubBugAdapter } from "../src/pubbug-adapter.mjs";
import {
  buildPubBugHandoff,
  buildPubBugScreenHandoff,
  extractProjectReferenceIdentifiersFromStore,
  isValidPubBugDoi,
  normalizeDoi,
} from "../src/pubbug-handoff.mjs";
import { startUiServer } from "../src/server.mjs";

const USAGE = [
  "thesis-workbench — Local-first dissertation verification workbench (powered by PubBug)",
  "",
  "Usage:",
  "  thesis-workbench init [dir] [--mode author_draft|external_replication] [--pubbug <path>] [--force]",
  "  thesis-workbench status [dir] [--json]",
  "  thesis-workbench check [chapter-id|file] [--dir <dir>] [--no-cache] [--pubbug <path>] [--json]",
  "  thesis-workbench verify-chapter <chapter-id> [--dir <dir>] [--force] [--json]",
  "  thesis-workbench run <job-id> [--dir <dir>] --approve [--json]",
  "  thesis-workbench rehearse <job-id> [--dir <dir>] --approve [--json]",
  "  thesis-workbench preflight [--dir <dir>] [--json]",
  "  thesis-workbench apply <bundle.json> [--dir <dir>] [--pubbug <path>] [--json]",
  "  thesis-workbench submit-pubbug [--dir <dir>] [--doi <doi>] [--id <disagreement-id>] [--include-raw-flags] [--json]",
  "  thesis-workbench screen-references [--dir <dir>] [--origin <url>] [--json]",
  "  thesis-workbench import-url <url-or-doi> [--workspace <dir>] [--openalex] [--no-openalex] [--fetchpdf] [--email <email>] [--pubbug <path>] [--json]",
  "  thesis-workbench export [--dir <dir>] [--format markdown|codecheck-yml|codecheck-html|ssde-readme] [--out <file>]",
  "  thesis-workbench import-plan <study-dir> [--out <dir>]",
  "  thesis-workbench app [--port <4321>] [--workspace <dir>] [--open]",
  "  thesis-workbench ui [--dir <dir>] [--port <4321>] [--hub] [--open]",
].join("\n");

const VALUE_FLAGS = new Set([
  "--dir",
  "--mode",
  "--pubbug",
  "--out",
  "--format",
  "--port",
  "--workspace",
  "--doi",
  "--id",
  "--email",
  "--origin",
]);

function getFlag(argv, name) {
  const idx = argv.indexOf(name);
  if (idx < 0 || idx + 1 >= argv.length) return undefined;
  return argv[idx + 1];
}

function getPositional(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (VALUE_FLAGS.has(tok)) {
      i++;
      continue;
    }
    if (tok.startsWith("--")) continue;
    out.push(tok);
  }
  return out;
}

function printStatusTable(status) {
  const { manifest, chapters, summary } = status;
  console.log(`${manifest.title}  [${manifest.mode}]`);
  console.log(
    `Verified: ${summary.verified}/${summary.totalChapters} | Stale: ${summary.stale} | Drafting/Ready: ${summary.drafting + summary.ready} | Planned: ${summary.planned} | Open disagreements: ${summary.openDisagreements}\n`,
  );
  for (const ch of chapters) {
    const badge = ch.status.toUpperCase().padEnd(8);
    const staleNote =
      ch.staleness.staleCount > 0 ? ` [${ch.staleness.staleCount} stale exhibit(s)]` : "";
    const disNote =
      ch.openDisagreements > 0 ? ` [${ch.openDisagreements} open disagreement(s)]` : "";
    console.log(`  ${badge}  ${ch.id.padEnd(18)}  ${ch.title}${staleNote}${disNote}`);
  }
  if (status.coverage_warning?.message) {
    console.log(`\nWarning — Incomplete scan coverage:\n  ${status.coverage_warning.message}`);
  }
}

export async function runCli(
  argv,
  { adapter: injectedAdapter, startServer = startUiServer, fetchImpl, fetchpdfRunner, env } = {},
) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(USAGE);
    return 0;
  }

  const pos = getPositional(rest);
  const jsonMode = rest.includes("--json");
  const dirFlag = getFlag(rest, "--dir");
  const pubbugBin = getFlag(rest, "--pubbug");

  if (cmd === "init") {
    const targetDir = resolve(dirFlag || pos[0] || process.cwd());
    const mode = getFlag(rest, "--mode") || "author_draft";
    const force = rest.includes("--force");
    const adapter = injectedAdapter || new PubBugAdapter({ pubbugBin: pubbugBin || "auto" });
    const res = await initProject(targetDir, { mode, pubbugBin: pubbugBin || "auto", force, adapter });
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Initialized ${res.manifestPath} (${res.manifest.chapters.length} chapter(s), mode=${res.manifest.mode})`);
    }
    return 0;
  }

  if (cmd === "status") {
    const targetDir = resolve(dirFlag || pos[0] || process.cwd());
    const status = await getProjectStatus(targetDir);
    if (jsonMode) {
      console.log(JSON.stringify(status, null, 2));
    } else {
      printStatusTable(status);
    }
    return status.validation.valid ? 0 : 2;
  }

  if (cmd === "check") {
    const candidateFile = !dirFlag && pos[0] ? resolve(pos[0]) : null;
    if (candidateFile && existsSync(candidateFile) && statSync(candidateFile).isFile()) {
      const adhocReport = await runAdHocFileCheck(candidateFile, {
        pubbugBin,
        adapter: injectedAdapter,
      });
      if (jsonMode) {
        console.log(JSON.stringify(adhocReport, null, 2));
      } else {
        console.log(
          `Ad hoc offline check: ${adhocReport.file} (PubBug ${adhocReport.engine.pubbugVersion} ${adhocReport.engine.engineHash})`,
        );
        for (const ch of adhocReport.chapters) {
          const tag = ch.totalFlags > 0 ? "FLAGS   " : "CLEAN   ";
          console.log(`  ${tag}  ${ch.chapterId.padEnd(18)}  flags=${ch.totalFlags}  consistent=${ch.consistentChecks}`);
        }
        if (adhocReport.coverage_warning?.message) {
          console.log(`\nWarning — Incomplete scan coverage:\n  ${adhocReport.coverage_warning.message}`);
        }
      }
      return adhocReport.totalFlags > 0 ? 2 : 0;
    }

    const targetDir = resolve(dirFlag || process.cwd());
    const chapterId = pos[0] || null;
    const useCache = !rest.includes("--no-cache");
    const report = await runChecks(targetDir, { chapterId, useCache, pubbugBin, adapter: injectedAdapter });
    if (jsonMode) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(
        `Checked ${report.chapters.filter((c) => !c.skipped).length} chapter(s) with PubBug ${report.engine.pubbugVersion} (${report.engine.engineHash})`,
      );
      for (const ch of report.chapters) {
        const tag = ch.skipped
          ? "SKIPPED "
          : ch.totalFlags > 0 || ch.staleness.staleCount > 0
            ? "FLAGS   "
            : "CLEAN   ";
        const cacheTag = ch.cached ? " (cached)" : "";
        const skipTag = ch.skipped && ch.skipReason ? ` (${ch.skipReason})` : "";
        console.log(
          `  ${tag}  ${ch.chapterId.padEnd(18)}  flags=${ch.totalFlags}  stale=${ch.staleness.staleCount}${cacheTag}${skipTag}`,
        );
      }
      if (report.rollup.sampleAlerts.length > 0) {
        console.log("\nCross-chapter sample alerts:");
        for (const alert of report.rollup.sampleAlerts) {
          console.log(`  - ${alert.message}`);
        }
      }
      if (report.coverage_warning?.message) {
        console.log(`\nWarning — Incomplete scan coverage:\n  ${report.coverage_warning.message}`);
      }
    }
    const hasIssues =
      report.rollup.totalFlags > 0 ||
      report.rollup.totalStaleBindings > 0 ||
      report.rollup.sampleAlerts.length > 0;
    return hasIssues ? 2 : 0;
  }

  if (cmd === "verify-chapter") {
    const chapterId = pos[0];
    if (!chapterId) {
      console.error("Usage: thesis-workbench verify-chapter <chapter-id> [--dir <dir>] [--force]");
      return 1;
    }
    const targetDir = resolve(dirFlag || process.cwd());
    const force = rest.includes("--force");
    const res = await verifyChapter(targetDir, chapterId, { force });
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        `Verified ${res.chapterId} (pinned ${res.pinnedBindings} exhibit binding(s), source=${res.verifiedSourceSha256.slice(0, 12)})`,
      );
    }
    return 0;
  }

  if (cmd === "run") {
    const jobId = pos[0];
    if (!jobId) {
      console.error("Usage: thesis-workbench run <job-id> [--dir <dir>] --approve");
      return 1;
    }
    const targetDir = resolve(dirFlag || process.cwd());
    const approve = rest.includes("--approve");
    const log = await runDeclaredJob(targetDir, jobId, { approve });
    if (jsonMode) {
      console.log(JSON.stringify(log, null, 2));
    } else {
      console.log(
        `Job ${log.jobId} exited ${log.exitCode} (outputsChanged=${log.outputsChanged}, staleChapters=[${log.staleChapters.join(", ")}])`,
      );
    }
    return log.exitCode === 0 ? 0 : 1;
  }

  if (cmd === "rehearse") {
    const jobId = pos[0];
    if (!jobId) {
      console.error("Usage: thesis-workbench rehearse <job-id> [--dir <dir>] --approve");
      return 1;
    }
    const targetDir = resolve(dirFlag || process.cwd());
    const approve = rest.includes("--approve");
    const res = await rehearseDeclaredJob(targetDir, jobId, { approve });
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        `Rehearsed ${res.jobId} (2x clean env): deterministic=${res.deterministic}, run1=${res.run1.exitCode}, run2=${res.run2.exitCode}, diffFiles=[${res.diffFiles.join(", ")}]`,
      );
    }
    return res.deterministic ? 0 : 2;
  }

  if (cmd === "preflight") {
    const targetDir = resolve(dirFlag || pos[0] || process.cwd());
    const res = await runProjectPreflight(targetDir);
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        `Preflight scanned ${res.scannedFiles.length} script(s): ${res.summary.defects} defect(s), ${res.summary.normalizations} normalization(s)`,
      );
      for (const f of res.findings) {
        console.log(`  [${f.severity}/${f.category}] ${f.file}:${f.line} (${f.rule}) — ${f.message}`);
      }
    }
    return res.summary.defects > 0 ? 2 : 0;
  }

  if (cmd === "apply") {
    const bundlePath = pos[0];
    if (!bundlePath) {
      console.error("Usage: thesis-workbench apply <bundle.json> [--dir <dir>]");
      return 1;
    }
    const targetDir = resolve(dirFlag || process.cwd());
    const raw = await readFile(resolve(bundlePath), "utf8");
    const bundle = extractBundleFromText(raw);
    const res = await applyBundle(targetDir, bundle, { pubbugBin, adapter: injectedAdapter });
    if (jsonMode) {
      console.log(JSON.stringify({ ok: res.ok, applied: res.applied, dossierPath: res.dossierPath }, null, 2));
    } else {
      console.log(`Applied bundle: ${res.applied.summary}`);
      console.log(
        `  files=${res.applied.filesWritten.length} jobs=${res.applied.jobsUpdated.length} bindings=${res.applied.bindingsAdded.length} disagreements=${res.applied.disagreementsUpdated.length} blockers=${res.applied.blockersUpdated.length}`,
      );
      for (const w of res.applied.gateWarnings || []) {
        console.log(`  warning: ${w}`);
      }
      console.log(`Auto-refreshed checks and updated ${res.dossierPath}`);
    }
    return 0;
  }

  if (cmd === "submit-pubbug") {
    const targetDir = resolve(dirFlag || pos[0] || process.cwd());
    const status = await getProjectStatus(targetDir);
    const manifest = status.manifest || {};
    const doi = normalizeDoi(getFlag(rest, "--doi") || manifest.doi || "");
    if (!isValidPubBugDoi(doi)) {
      console.error(
        "A valid published DOI (e.g. --doi 10.12794/metadc1833419 or doi: in thesis.yaml) is required to build a PubBug submission link.",
      );
      return 1;
    }
    const filterId = getFlag(rest, "--id");
    const includeRawFlags = rest.includes("--include-raw-flags");
    const handoffs = [];
    const allDisagreements = manifest.disagreements || [];
    const disList = allDisagreements.filter((d) => !filterId || d.id === filterId);
    for (const d of disList) {
      handoffs.push({
        id: d.id,
        label: d.exhibit || d.id,
        ...buildPubBugHandoff({ doi, title: manifest.title || "", disagreement: d }),
      });
    }
    const shouldIncludeRawFlags =
      includeRawFlags ||
      (allDisagreements.length === 0 && !filterId) ||
      (Boolean(filterId) && handoffs.length === 0);
    if (shouldIncludeRawFlags) {
      const findings = (status.lastCheck?.chapters || []).flatMap((c) =>
        (c.findings || []).map((f) => ({ chapterId: c.chapterId, ...f })),
      );
      for (const f of findings) {
        if (filterId && f.id !== filterId) continue;
        handoffs.push({
          id: f.id || f.detector,
          label: f.label || f.detector,
          ...buildPubBugHandoff({ doi, title: manifest.title || "", finding: f }),
        });
      }
    }
    if (jsonMode) {
      console.log(JSON.stringify({ doi, count: handoffs.length, handoffs }, null, 2));
    } else if (handoffs.length === 0) {
      console.log(`No confirmed discrepancies or PubBug flags found for DOI ${doi}.`);
    } else {
      console.log(`PubBug review & submission links for DOI ${doi} (review before publishing):`);
      for (const h of handoffs) {
        console.log(`  - [${h.kind}] ${h.label}\n    ${h.url}`);
      }
    }
    return 0;
  }

  if (cmd === "screen-references") {
    const targetDir = resolve(dirFlag || pos[0] || process.cwd());
    const status = await getProjectStatus(targetDir);
    const manifest = status.manifest || {};
    const store = new NodeWorkspaceStore(targetDir);
    const extracted = await extractProjectReferenceIdentifiersFromStore(store, {
      excludeDoi: manifest.doi || "",
    });
    const handoff = buildPubBugScreenHandoff({
      identifiers: extracted.identifiers,
      origin: getFlag(rest, "--origin") || "https://pubbug.org",
    });
    if (jsonMode) {
      console.log(
        JSON.stringify(
          {
            ...handoff,
            sources: extracted.sources,
            totalFound: extracted.totalFound,
            truncated: extracted.truncated,
          },
          null,
          2,
        ),
      );
    } else if (!handoff.eligible) {
      console.log(handoff.reason);
    } else {
      console.log(`Found ${handoff.count} public reference identifier(s) across ${extracted.sources.length} file(s).`);
      console.log(`PubBug /screen link (only public DOIs/PMIDs/arXiv IDs — no draft text):`);
      console.log(`  ${handoff.url}`);
    }
    return handoff.eligible ? 0 : 1;
  }

  if (cmd === "import-url") {
    const targetUrl = pos[0];
    if (!targetUrl) {
      console.error(
        "Usage: thesis-workbench import-url <url-or-doi> [--workspace <dir>] [--openalex] [--no-openalex] [--fetchpdf] [--email <email>] [--json]",
      );
      return 1;
    }
    const workspaceDir = getFlag(rest, "--workspace");
    const openAlexFallback = rest.includes("--no-openalex")
      ? false
      : rest.includes("--openalex")
        ? true
        : undefined;
    const fetchpdfFallback = rest.includes("--fetchpdf") ? true : undefined;
    const unpaywallEmail = getFlag(rest, "--email");
    const res = await createProjectFromUrl({
      ...(workspaceDir ? { workspaceDir: resolve(workspaceDir) } : {}),
      inputUrl: targetUrl,
      pubbugBin: pubbugBin || "auto",
      adapter: injectedAdapter,
      ...(fetchImpl ? { fetchImpl } : {}),
      ...(openAlexFallback !== undefined ? { openAlexFallback } : {}),
      ...(fetchpdfFallback !== undefined ? { fetchpdfFallback } : {}),
      ...(unpaywallEmail ? { unpaywallEmail } : {}),
      ...(fetchpdfRunner ? { fetchpdfRunner } : {}),
      ...(env ? { env } : {}),
    });
    if (jsonMode) {
      console.log(
        JSON.stringify(
          {
            projectDir: res.projectDir,
            sourceUrl: res.sourceUrl,
            pdfUrl: res.pdfUrl,
            recoverySource: res.recoverySource,
            doi: res.manifest.doi || "",
            title: res.manifest.title,
          },
          null,
          2,
        ),
      );
    } else {
      console.log(`Imported published work into ${res.projectDir} (via ${res.recoverySource})`);
      if (res.manifest.doi) console.log(`  DOI: ${res.manifest.doi}`);
      console.log(`  PDF: ${res.pdfUrl}`);
    }
    return 0;
  }

  if (cmd === "export") {
    const targetDir = resolve(dirFlag || process.cwd());
    const format = getFlag(rest, "--format") || "markdown";
    const outPath = getFlag(rest, "--out");
    if (format === "markdown" || format === "md") {
      const res = await exportDossier(targetDir, outPath || "VERIFICATION-APPENDIX.md");
      if (jsonMode) {
        console.log(JSON.stringify({ format: "markdown", outPath: res.outPath, bytes: Buffer.byteLength(res.markdown) }, null, 2));
      } else {
        console.log(`Wrote verification report to ${res.outPath}`);
      }
      return 0;
    }
    const res = await exportStandardArtifact(targetDir, { format, outPath });
    if (jsonMode) {
      console.log(JSON.stringify({ format: res.format, outPath: res.outPath, bytes: res.bytes }, null, 2));
    } else {
      console.log(`Wrote ${res.format} artifact to ${res.outPath}`);
    }
    return 0;
  }

  if (cmd === "import-plan") {
    const studyDir = pos[0];
    if (!studyDir) {
      console.error("Usage: thesis-workbench import-plan <study-dir> [--out <dir>]");
      return 1;
    }
    const outDir = getFlag(rest, "--out");
    const res = await importReplicationPlan(studyDir, { outDir });
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Imported replication plan into ${res.manifestPath} (${res.manifest.chapters.length} part(s))`);
    }
    return 0;
  }

  if (cmd === "ui" || cmd === "app") {
    const explicitDir = dirFlag || pos[0];
    const targetDir = explicitDir ? resolve(explicitDir) : cmd === "app" ? null : resolve(process.cwd());
    const workspaceDir = getFlag(rest, "--workspace");
    const startOnHub = cmd === "app" || rest.includes("--hub");
    const port = Number(getFlag(rest, "--port") || 4321);
    const shouldOpen = rest.includes("--open");
    const { url } = await startServer(targetDir, { port, pubbugBin, adapter: injectedAdapter, workspaceDir, startOnHub });
    console.log("");
    console.log(`Thesis Workbench is running locally at:     ${url}`);
    console.log(`Mode:                                       ${startOnHub ? "Visual Start Hub (drag & drop PDF / paste URL)" : targetDir}`);
    console.log("Local server:                               127.0.0.1 only (core checks run offline; optional AI runs only when invoked)");
    console.log("");
    if (shouldOpen) {
      try {
        const opener =
          process.platform === "darwin"
            ? ["open", [url]]
            : process.platform === "win32"
              ? ["cmd", ["/c", "start", "", url]]
              : ["xdg-open", [url]];
        const child = spawn(opener[0], opener[1], { detached: true, stdio: "ignore" });
        child.unref();
        console.log("Opened in your default browser. Press Ctrl+C here when finished.");
      } catch {
        console.log(`Open ${url} in Chrome, Safari, or Edge. Press Ctrl+C here when finished.`);
      }
    } else {
      console.log(`Open ${url} in Chrome, Safari, or Edge (or re-run with --open). Press Ctrl+C to stop.`);
    }
    return null;
  }

  console.error(`Unknown command "${cmd}".\n\n${USAGE}`);
  return 1;
}

const invokedHref = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedHref || process.argv[1]?.endsWith("thesis-workbench.mjs")) {
  runCli(process.argv.slice(2))
    .then((code) => {
      if (typeof code === "number") process.exitCode = code;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
