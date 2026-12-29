// @tier STANDALONE-HOST
// @module bin/thesis-workbench.mjs
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { CLI_INVOCATION, runCli } from "../helpers/sut-host.mjs";
import {
  BUNDLE_SCHEMA,
  loadManifest,
  MANIFEST_FILENAME,
  saveManifest,
} from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { buildSyntheticPdf, withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

const execFileAsync = promisify(execFile);

async function captureCli(argv, opts = {}) {
  const out = [];
  const err = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args) => out.push(args.join(" "));
  console.error = (...args) => err.push(args.join(" "));
  try {
    const code = await runCli(argv, opts);
    return { code, stdout: out.join("\n"), stderr: err.join("\n") };
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
}

test("CLI help, unknown command, and missing required arguments return expected exit codes", async () => {
  assert.equal((await captureCli([])).code, 0);
  assert.equal((await captureCli(["--help"])).code, 0);
  assert.equal((await captureCli(["-h"])).code, 0);

  const unknown = await captureCli(["does-not-exist"]);
  assert.equal(unknown.code, 1);
  assert.match(unknown.stderr, /Unknown command/);

  assert.equal((await captureCli(["verify-chapter"])).code, 1);
  assert.equal((await captureCli(["run"])).code, 1);
  assert.equal((await captureCli(["rehearse"])).code, 1);
  assert.equal((await captureCli(["apply"])).code, 1);
  assert.equal((await captureCli(["import-plan"])).code, 1);
});

test("CLI executes full workflow across init, status, check, verify-chapter, run, rehearse, preflight, apply, export, and import-plan", async () => {
  await withTempDir("thesis-wb-cli-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1: Clean\n\nAll 50 of 100 (50.0%) passed.\n",
      "chapters/ch2.md": "# Chapter 2: Flagged\n\nResult gave t(38) = 4.20, p = 0.45.\n",
      "code/det.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/t1.csv", "a\\n1\\n");\n',
      "code/nondet.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/rand.csv", String(Math.random()));\n',
      "code/bad.R": "x <- rnorm(10)\n",
      "outputs/t1.csv": "a\n1\n",
      "outputs/rand.csv": "0\n",
    });

    // 1. init
    const initRes = await captureCli(["init", dir, "--mode", "author_draft", "--json"], { adapter });
    assert.equal(initRes.code, 0);
    assert.equal(JSON.parse(initRes.stdout).manifest.chapters.length, 2);

    // Wire jobs & supplements
    const { manifest } = await loadManifest(dir);
    const ch1Id = manifest.chapters[0].id;
    manifest.chapters[0].supplements.push("code/bad.R");
    manifest.jobs.push(
      {
        id: "job-det",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "code/det.mjs"],
        inputs: ["code/det.mjs"],
        outputs: ["outputs/t1.csv"],
      },
      {
        id: "job-nondet",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "code/nondet.mjs"],
        inputs: ["code/nondet.mjs"],
        outputs: ["outputs/rand.csv"],
      },
      {
        id: "job-fail",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "-e", "process.exit(2)"],
        inputs: [],
        outputs: [],
      },
    );
    await saveManifest(dir, manifest);

    // 2. status (valid => 0)
    const stValid = await captureCli(["status", dir, "--json"]);
    assert.equal(stValid.code, 0);
    assert.equal(JSON.parse(stValid.stdout).validation.valid, true);

    // 3. check: clean single chapter => 0; full project with flagged ch2 => 2
    const chkClean = await captureCli(["check", ch1Id, "--dir", dir, "--json"], { adapter });
    assert.equal(chkClean.code, 0);
    const chkFlagged = await captureCli(["check", "--dir", dir, "--no-cache"], { adapter });
    assert.equal(chkFlagged.code, 2);

    // 4. verify-chapter => 0
    const ver = await captureCli(["verify-chapter", ch1Id, "--dir", dir, "--json"]);
    assert.equal(ver.code, 0);
    assert.equal(JSON.parse(ver.stdout).status, "verified");

    // 5. run: approved passing => 0; approved failing => 1
    assert.equal((await captureCli(["run", "job-det", "--dir", dir, "--approve", "--json"])).code, 0);
    assert.equal((await captureCli(["run", "job-fail", "--dir", dir, "--approve"])).code, 1);

    // 6. rehearse: deterministic => 0; non-deterministic => 2
    assert.equal((await captureCli(["rehearse", "job-det", "--dir", dir, "--approve", "--json"])).code, 0);
    assert.equal((await captureCli(["rehearse", "job-nondet", "--dir", dir, "--approve"])).code, 2);

    // 7. preflight: unseeded bad.R => exit 2 (both JSON and human-readable output)
    const pf = await captureCli(["preflight", "--dir", dir, "--json"]);
    assert.equal(pf.code, 2);
    assert.ok(JSON.parse(pf.stdout).summary.defects >= 1);
    const pfHuman = await captureCli(["preflight", "--dir", dir]);
    assert.equal(pfHuman.code, 2);
    assert.match(pfHuman.stdout, /Preflight scanned/i);

    // 8. apply bundle => 0 (both JSON and human-readable output)
    const bundlePath = join(dir, "bundle.json");
    writeFileSync(
      bundlePath,
      JSON.stringify({
        schema: BUNDLE_SCHEMA,
        summary: "CLI applied note",
        files: [{ path: "simulation/note.md", content: "# Note\n" }],
      }),
      "utf8",
    );
    const app = await captureCli(["apply", bundlePath, "--dir", dir, "--json"], { adapter });
    assert.equal(app.code, 0);
    assert.ok(existsSync(join(dir, "simulation", "note.md")));
    const appHuman = await captureCli(["apply", bundlePath, "--dir", dir], { adapter });
    assert.equal(appHuman.code, 0);
    assert.match(appHuman.stdout, /Applied bundle/i);

    // 9. export all 4 formats => 0 (JSON + human-readable markdown & standard artifact)
    for (const fmt of ["markdown", "codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const exp = await captureCli(["export", "--dir", dir, "--format", fmt, "--json"]);
      assert.equal(exp.code, 0, `CLI export ${fmt} failed`);
      assert.ok(existsSync(JSON.parse(exp.stdout).outPath));
    }
    const expMdHuman = await captureCli(["export", "--dir", dir, "--format", "markdown"]);
    assert.equal(expMdHuman.code, 0);
    assert.match(expMdHuman.stdout, /Wrote verification report/i);
    const expYmlHuman = await captureCli(["export", "--dir", dir, "--format", "codecheck-yml"]);
    assert.equal(expYmlHuman.code, 0);
    assert.match(expYmlHuman.stdout, /Wrote codecheck-yml artifact/i);

    // 10. submit-pubbug (missing DOI => 1; empty vs populated with --doi and --id; JSON & human modes) + verify-chapter --force
    const noDoiSub = await captureCli(["submit-pubbug", "--dir", dir]);
    assert.equal(noDoiSub.code, 1);

    const subJson = await captureCli(["submit-pubbug", "--dir", dir, "--doi", "10.12794/metadc1833419", "--json"]);
    assert.equal(subJson.code, 0);
    assert.ok(JSON.parse(subJson.stdout).count >= 1);

    const subHuman = await captureCli(["submit-pubbug", "--dir", dir, "--doi", "10.12794/metadc1833419"]);
    assert.equal(subHuman.code, 0);
    assert.match(subHuman.stdout, /https:\/\/pubbug\.org\//);

    const subFilteredEmpty = await captureCli([
      "submit-pubbug",
      "--dir",
      dir,
      "--doi",
      "10.12794/metadc1833419",
      "--id",
      "nonexistent-dis-id",
    ]);
    assert.equal(subFilteredEmpty.code, 0);
    assert.match(subFilteredEmpty.stdout, /No confirmed discrepancies/i);

    // Add an open disagreement to ch1Id: verify-chapter fails without --force and succeeds with --force
    const mForForce = (await loadManifest(dir)).manifest;
    mForForce.disagreements.push({
      id: "dis-cli-open",
      chapter: ch1Id,
      exhibit: "Table 1.1",
      reported: "0.05",
      computed: "0.06",
      status: "open",
    });
    await saveManifest(dir, mForForce);
    await assert.rejects(() => captureCli(["verify-chapter", ch1Id, "--dir", dir]), /open disagreement/i);
    const forcedVer = await captureCli(["verify-chapter", ch1Id, "--dir", dir, "--force"]);
    assert.equal(forcedVer.code, 0);
    assert.match(forcedVer.stdout, /Verified/i);

    // 11. import-plan => 0 (human-readable + JSON) and invalid external_replication status => 2
    const planSrc = join(dir, "study-src");
    const planOut = join(dir, "study-out");
    const planOutHuman = join(dir, "study-out-human");
    writeFixtureFiles(planSrc, {
      "REPLICATION-PLAN.yaml": [
        "schema_version: 1",
        'dissertation: "CLI Plan Test"',
        "parts:",
        "  - id: p1",
        '    label: "Part 1"',
        "    status: planned",
      ].join("\n"),
    });
    const imp = await captureCli(["import-plan", planSrc, "--out", planOut, "--json"]);
    assert.equal(imp.code, 0);
    const impHuman = await captureCli(["import-plan", planSrc, "--out", planOutHuman]);
    assert.equal(impHuman.code, 0);
    assert.match(impHuman.stdout, /Imported replication plan/i);
    // Explicitly mark chapter planned in external_replication mode to assert status exit code 2
    const importedManifest = (await loadManifest(planOut)).manifest;
    importedManifest.chapters[0].status = "planned";
    await saveManifest(planOut, importedManifest);
    const badStatus = await captureCli(["status", planOut]);
    assert.equal(badStatus.code, 2, "external_replication with planned chapter must exit 2");
  });
});

test("CLI subprocess smoke check executes configured CLI invocation and enforces --approve lock", async () => {
  await withTempDir("thesis-wb-cli-proc-", async (dir) => {
    const help = await execFileAsync(CLI_INVOCATION.command, [...CLI_INVOCATION.baseArgs, "--help"]);
    for (const verb of ["init", "status", "check", "verify-chapter", "export"]) {
      assert.ok(help.stdout.includes(verb), `Expected --help output to list "${verb}"`);
    }

    writeFixtureFiles(dir, {
      [MANIFEST_FILENAME]: [
        "schema_version: 1",
        "mode: author_draft",
        'title: "Subprocess Test"',
        "chapters:",
        "  - id: ch-1",
        '    title: "Ch 1"',
        "    status: planned",
        "jobs:",
        "  - id: j1",
        "    chapter: ch-1",
        '    command: ["node", "-e", "console.log(1)"]',
      ].join("\n"),
    });

    await assert.rejects(
      () => execFileAsync(CLI_INVOCATION.command, [...CLI_INVOCATION.baseArgs, "run", "j1", "--dir", dir]),
      (err) => err.code === 1 && /approval/i.test(err.stderr),
    );

    // Subprocess `app --port 0` binds cleanly to 127.0.0.1 and shuts down on SIGTERM (standalone host check)
    const startupStdout = await new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(
        CLI_INVOCATION.command,
        [...CLI_INVOCATION.baseArgs, "app", "--port", "0", "--workspace", dir],
        { stdio: ["ignore", "pipe", "pipe"] },
      );
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        rejectPromise(new Error(`CLI app did not print URL within timeout. stdout=${out} stderr=${err}`));
      }, 5000);
      child.stdout.on("data", (chunk) => {
        out += chunk.toString("utf8");
        if (/http:\/\/127\.0\.0\.1:\d+/.test(out) && /Press Ctrl\+C/i.test(out)) {
          clearTimeout(timer);
          child.kill("SIGTERM");
          resolvePromise(out);
        }
      });
      child.stderr.on("data", (chunk) => {
        err += chunk.toString("utf8");
      });
      child.on("error", (e) => {
        clearTimeout(timer);
        rejectPromise(e);
      });
    });
    assert.match(startupStdout, /http:\/\/127\.0\.0\.1:\d+/);
    assert.match(startupStdout, /127\.0\.0\.1 only/i);
  });
});

test("CLI check and status emit structured coverage_warning in JSON and plain-English text when >40% pages are skipped", async () => {
  await withTempDir("thesis-wb-cli-skipwarn-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    // 5 pages total: 2 audited (Ch 1), 3 skipped (References) => 60% skipped (>40%)
    writeFixtureFiles(dir, {
      "thesis.txt": [
        "# Chapter 1: Overview\n\nAll 10 of 20 (50.0%) passed.",
        "Overview results page 2.",
        "# References\n\nRef 1.",
        "Ref 2.",
        "Ref 3.",
      ].join("\n\f\n"),
    });

    await captureCli(["init", dir, "--json"], { adapter });

    const checkJson = await captureCli(["check", "--dir", dir, "--json"], { adapter });
    assert.equal(checkJson.code, 0);
    const parsed = JSON.parse(checkJson.stdout);
    assert.ok(parsed.coverage_warning);
    assert.equal(parsed.coverage_warning.skippedPct, 60);
    assert.equal(parsed.coverage_warning.skippedPages, 3);
    assert.equal(parsed.coverage_warning.totalPages, 5);

    const checkText = await captureCli(["check", "--dir", dir], { adapter });
    assert.equal(checkText.code, 0);
    assert.match(checkText.stdout, /Incomplete scan coverage/i);
    assert.match(checkText.stdout, /60% of pages/i);

    const statusText = await captureCli(["status", dir]);
    assert.equal(statusText.code, 0);
    assert.match(statusText.stdout, /Incomplete scan coverage/i);
    assert.match(statusText.stdout, /60% of pages/i);

    // Update to <=40% skipped (2 of 5 = 40%) -> warning disappears
    writeFixtureFiles(dir, {
      "thesis.txt": [
        "# Chapter 1: Overview\n\nAll 10 of 20 (50.0%) passed.",
        "Overview page 2.",
        "Overview page 3.",
        "# References\n\nRef 1.",
        "Ref 2.",
      ].join("\n\f\n"),
    });
    const cleanJson = await captureCli(["check", "--dir", dir, "--no-cache", "--json"], { adapter });
    assert.equal(cleanJson.code, 0);
    assert.equal(JSON.parse(cleanJson.stdout).coverage_warning, null);

    const cleanText = await captureCli(["check", "--dir", dir], { adapter });
    assert.equal(cleanText.code, 0);
    assert.doesNotMatch(cleanText.stdout, /Incomplete scan coverage/i);
  });
});

test("CLI ui/app flags pass port, workspace, and startOnHub options, and submit-pubbug formats disagreement links in text mode", async () => {
  await withTempDir("thesis-wb-cli-ui-flags-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1: Results\n\nReported F(2, 40) = 5.12, p = .041.\n",
    });
    await captureCli(["init", dir, "--json"], { adapter });
    const { manifest } = await loadManifest(dir);
    manifest.disagreements.push({
      id: "dis-1",
      chapter: manifest.chapters[0].id,
      exhibit: "Table 1",
      reported: "p = .041",
      computed: "p = .010",
      status: "open",
      resolution: "Recomputed from printed F-ratio.",
      hypotheses: [],
    });
    await saveManifest(dir, manifest);

    // 1. submit-pubbug without DOI fails cleanly (opt-in only for DOI-bearing works)
    const noDoi = await captureCli(["submit-pubbug", "--dir", dir]);
    assert.equal(noDoi.code, 1);
    assert.match(noDoi.stderr, /valid published DOI/i);

    // 2. submit-pubbug with explicit --doi prints review links in text mode
    const withDoi = await captureCli(["submit-pubbug", "--dir", dir, "--doi", "10.12794/metadc1833419"]);
    assert.equal(withDoi.code, 0);
    assert.match(withDoi.stdout, /10\.12794\/metadc1833419/);
    assert.match(withDoi.stdout, /https:\/\/pubbug\.org\/studio#import=/);

    // 3. app / ui subcommands forward --port, --workspace, --hub, and targetDir cleanly
    const calls = [];
    const fakeStartServer = async (targetDir, opts) => {
      calls.push({ targetDir, opts });
      return { url: `http://127.0.0.1:${opts.port}` };
    };
    const appRes = await captureCli(["app", "--port", "4555", "--workspace", dir], {
      adapter,
      startServer: fakeStartServer,
    });
    assert.equal(appRes.code, null);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].targetDir, null);
    assert.equal(calls[0].opts.port, 4555);
    assert.equal(calls[0].opts.startOnHub, true);
    assert.equal(calls[0].opts.workspaceDir, dir);

    const uiRes = await captureCli(["ui", dir, "--port", "4666", "--hub"], {
      adapter,
      startServer: fakeStartServer,
    });
    assert.equal(uiRes.code, null);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].targetDir, dir);
    assert.equal(calls[1].opts.port, 4666);
    assert.equal(calls[1].opts.startOnHub, true);
  });
});

test("CLI check <file> runs ad hoc offline draft checks without init, thesis.yaml, or DOI", async () => {
  await withTempDir("thesis-wb-cli-adhoc-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    const cleanFile = join(dir, "clean-draft.md");
    const flaggedFile = join(dir, "flagged-draft.txt");
    writeFixtureFiles(dir, {
      "clean-draft.md": "# Chapter 1: Clean Draft\n\nAll 20 of 40 (50.0%) respondents finished.\n",
      "flagged-draft.txt": [
        "# Chapter 1: Draft With Flag\n\nReported t(38) = 4.20, p = 0.45.",
        "# References\n\nRef 1.",
        "Ref 2.",
      ].join("\n\f\n"),
    });

    // Clean standalone file -> exit 0, no thesis.yaml written
    const cleanText = await captureCli(["check", cleanFile], { adapter });
    assert.equal(cleanText.code, 0);
    assert.match(cleanText.stdout, /Ad hoc offline check/i);
    assert.match(cleanText.stdout, /CLEAN/);
    assert.equal(existsSync(join(dir, MANIFEST_FILENAME)), false);

    // Flagged standalone file -> exit 2, JSON includes adhoc + coverage_warning (>40% skipped)
    const flaggedJson = await captureCli(["check", flaggedFile, "--json"], { adapter });
    assert.equal(flaggedJson.code, 2);
    const parsed = JSON.parse(flaggedJson.stdout);
    assert.equal(parsed.adhoc, true);
    assert.equal(parsed.mode, "author_draft");
    assert.ok(parsed.totalFlags >= 1);
    assert.ok(parsed.coverage_warning);
    assert.equal(existsSync(join(dir, MANIFEST_FILENAME)), false);

    const flaggedText = await captureCli(["check", flaggedFile], { adapter });
    assert.equal(flaggedText.code, 2);
    assert.match(flaggedText.stdout, /Incomplete scan coverage/i);
  });
});

test("CLI screen-references and import-url expose opt-in /screen handoff and published-DOI fetchpdf recovery", async () => {
  await withTempDir("thesis-wb-cli-screen-import-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Draft Chapter\n\nSecret draft text.\n",
      "references.bib": "@article{k, doi = {10.1038/nature12373}}\n",
    });
    await captureCli(["init", dir, "--json"], { adapter });

    // 1. screen-references returns /screen?ids=... in both JSON and text modes without leaking draft text
    const screenJson = await captureCli(["screen-references", "--dir", dir, "--json"]);
    assert.equal(screenJson.code, 0);
    const screenParsed = JSON.parse(screenJson.stdout);
    assert.equal(screenParsed.eligible, true);
    assert.deepEqual(screenParsed.identifiers, ["10.1038/nature12373"]);
    assert.ok(screenParsed.url.startsWith("https://pubbug.org/screen?ids="));
    assert.doesNotMatch(screenParsed.url, /Secret/);

    const screenText = await captureCli(["screen-references", "--dir", dir]);
    assert.equal(screenText.code, 0);
    assert.match(screenText.stdout, /Found 1 public reference identifier/);
    assert.match(screenText.stdout, /https:\/\/pubbug\.org\/screen\?ids=/);

    // 1b. screen-references on empty-citation project returns exit 1 in text mode
    const emptyDir = join(dir, "empty-refs");
    writeFixtureFiles(emptyDir, { "chapters/ch1.md": "# No citations here\n\nJust 12500 participants.\n" });
    await captureCli(["init", emptyDir, "--json"], { adapter });
    const screenEmpty = await captureCli(["screen-references", "--dir", emptyDir]);
    assert.equal(screenEmpty.code, 1);
    assert.match(screenEmpty.stdout, /\.bib|\.ris/i);

    // 2. import-url missing arg returns exit 1; with <doi> --fetchpdf works in JSON and text modes
    const missingUrl = await captureCli(["import-url"]);
    assert.equal(missingUrl.code, 1);
    assert.match(missingUrl.stderr, /Usage: (?:thesis-workbench|pubbug dissertation) import-url/);

    const wsDir = join(dir, "hub-ws");
    const pdfBytes = buildSyntheticPdf([{ lines: ["Chapter 1: Imported DOI"] }]);
    const importRes = await captureCli(
      [
        "import-url",
        "10.5555/cli-doi.2026",
        "--workspace",
        wsDir,
        "--no-openalex",
        "--fetchpdf",
        "--email",
        "researcher@example.org",
        "--json",
      ],
      {
        adapter,
        env: {},
        fetchImpl: async () => ({ ok: false, status: 403, headers: new Headers() }),
        fetchpdfRunner: async (doi, opts) => {
          assert.equal(doi, "10.5555/cli-doi.2026");
          assert.equal(opts.unpaywallEmail, "researcher@example.org");
          return { ok: true, buffer: pdfBytes, filename: "cli-doi.pdf", source: "fetchpdf" };
        },
      },
    );
    assert.equal(importRes.code, 0, importRes.stderr);
    const imported = JSON.parse(importRes.stdout);
    assert.equal(imported.doi, "10.5555/cli-doi.2026");
    assert.equal(imported.recoverySource, "fetchpdf");

    const importText = await captureCli(
      ["import-url", "10.5555/cli-text.2026", "--workspace", wsDir, "--no-openalex", "--fetchpdf"],
      {
        adapter,
        env: {},
        fetchImpl: async () => ({ ok: false, status: 403, headers: new Headers() }),
        fetchpdfRunner: async () => ({ ok: true, buffer: pdfBytes, filename: "cli-text.pdf", source: "fetchpdf" }),
      },
    );
    assert.equal(importText.code, 0, importText.stderr);
    assert.match(importText.stdout, /Imported published work into/);
    assert.match(importText.stdout, /DOI: 10\.5555\/cli-text\.2026/);
  });
});
