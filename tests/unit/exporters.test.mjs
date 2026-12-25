// @tier PORTABLE
// @module src/exporters.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildAiDisclosure,
  exportStandardArtifact,
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
} from "../../src/exporters.mjs";
import { parseYaml } from "../../src/yaml.mjs";

function makeSampleStatus(overrides = {}) {
  const base = {
    projectDir: "sample-thesis",
    manifestPath: "sample-thesis/thesis.yaml",
    manifest: {
      schema_version: 1,
      mode: "author_draft",
      title: "Robustness of Multilevel Growth Models under Missing Data",
      author: "A. Researcher",
      root_document: "manuscript/dissertation.tex",
      engine: {
        pubbug_bin: "auto",
        allow_network: false,
      },
      chapters: [
        {
          id: "ch1-methods",
          title: "Chapter 1: Simulation Design",
          status: "verified",
          sources: ["chapters/ch1.tex"],
          supplements: ["data/raw_cohort.csv", "scripts/clean_data.do", "models/cfa.inp"],
          checks: ["inventory", "audit", "verify"],
          bindings: [
            {
              exhibit: "Table 1.1",
              produced_by_job: "job-sim-r",
              output_files: ["outputs/table1_1.csv"],
              pinned_output_sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            },
          ],
          lean_dirs: [],
        },
        {
          id: "ch2-empirical",
          title: "Chapter 2: Empirical Application",
          status: "verified",
          sources: ["chapters/ch2.tex"],
          supplements: ["data/weights.xlsx", "scripts/summarize.py"],
          checks: ["inventory", "audit"],
          bindings: [
            {
              exhibit: "Figure 2.1",
              produced_by_job: "job-plot-py",
              output_files: ["outputs/fig2_1.csv", "outputs/fig2_1_meta.tsv"],
              pinned_output_sha256: "111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
            },
          ],
          lean_dirs: [],
        },
      ],
      jobs: [
        {
          id: "job-sim-r",
          chapter: "ch1-methods",
          runtime: "local_shell",
          command: ["Rscript", "scripts/run_sim.R"],
          inputs: ["scripts/run_sim.R", "data/panel.tsv"],
          outputs: ["outputs/table1_1.csv"],
          design_count: 48,
          run_count: 48,
          seeds_detected: true,
          last_run_at: "2026-04-10T14:00:00.000Z",
          last_exit_code: 0,
          last_rehearsal: {
            deterministic: true,
            runs: 2,
            checked_at: "2026-04-10T14:10:00.000Z",
          },
        },
        {
          id: "job-plot-py",
          chapter: "ch2-empirical",
          runtime: "local_shell",
          command: ["python3", "scripts/summarize.py"],
          inputs: ["scripts/summarize.py", "data/weights.xlsx"],
          outputs: ["outputs/fig2_1.csv", "outputs/fig2_1_meta.tsv"],
          seeds_detected: false,
          last_run_at: "2026-04-10T14:20:00.000Z",
          last_exit_code: 0,
        },
        {
          id: "job-check-node",
          chapter: "ch2-empirical",
          runtime: "local_shell",
          command: ["node", "scripts/check_totals.mjs"],
          inputs: ["scripts/check_totals.mjs"],
          outputs: [],
          seeds_detected: false,
          last_run_at: "2026-04-10T14:25:00.000Z",
          last_exit_code: 0,
        },
      ],
      invariants: {
        expected_samples: [{ label: "Cohort", n: 412, chapters: ["ch1-methods", "ch2-empirical"] }],
        allow_partial_chapters: true,
      },
      blockers: [
        {
          id: "blk-irb-1",
          chapter: "ch2-empirical",
          kind: "input_unavailable",
          reason: "Restricted clinical survey rows cannot be redistributed.",
          sufficient_statistics: "Published 6x6 correlation matrix, SD vector, and N=412 in Appendix B",
          decision: {
            by: "author",
            summary: "Refit from published sufficient statistics.",
          },
        },
      ],
      disagreements: [],
    },
    validation: { valid: true, errors: [] },
    chapters: [
      {
        id: "ch1-methods",
        title: "Chapter 1: Simulation Design",
        status: "verified",
        declaredStatus: "verified",
        sources: ["chapters/ch1.tex"],
        supplements: ["data/raw_cohort.csv", "scripts/clean_data.do", "models/cfa.inp"],
        checks: ["inventory", "audit", "verify"],
        staleness: {
          chapterId: "ch1-methods",
          staleCount: 0,
          missingOutputCount: 0,
          unpinnedCount: 0,
          isStale: false,
          bindings: [
            {
              exhibit: "Table 1.1",
              produced_by_job: "job-sim-r",
              output_files: ["outputs/table1_1.csv"],
              pinned_output_sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
              current_output_sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
              file_hashes: {
                "outputs/table1_1.csv": "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
              },
              missing_files: [],
              state: "in_sync",
            },
          ],
        },
        openDisagreements: 0,
        blockers: 0,
        verifiedAt: "2026-04-10T14:30:00.000Z",
      },
      {
        id: "ch2-empirical",
        title: "Chapter 2: Empirical Application",
        status: "verified",
        declaredStatus: "verified",
        sources: ["chapters/ch2.tex"],
        supplements: ["data/weights.xlsx", "scripts/summarize.py"],
        checks: ["inventory", "audit"],
        staleness: {
          chapterId: "ch2-empirical",
          staleCount: 0,
          missingOutputCount: 0,
          unpinnedCount: 0,
          isStale: false,
          bindings: [
            {
              exhibit: "Figure 2.1",
              produced_by_job: "job-plot-py",
              output_files: ["outputs/fig2_1.csv", "outputs/fig2_1_meta.tsv"],
              pinned_output_sha256: "111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
              current_output_sha256: "111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
              file_hashes: {
                "outputs/fig2_1.csv": "aaaabbbbccccddddeeeeffff0000111122223333444455556666777788889999",
                "outputs/fig2_1_meta.tsv": "9999888877776666555544443333222211110000ffffeeeeddddccccbbbbaaaa",
              },
              missing_files: [],
              state: "in_sync",
            },
          ],
        },
        openDisagreements: 0,
        blockers: 1,
        verifiedAt: "2026-04-10T14:35:00.000Z",
      },
    ],
    lastCheck: {
      checkedAt: "2026-04-10T15:00:00.000Z",
      engine: {
        pubbugVersion: "0.9.4",
        engineHash: "9f8e7d6c5b4a",
      },
      chapters: [
        { chapterId: "ch1-methods", totalFlags: 0, findings: [] },
        { chapterId: "ch2-empirical", totalFlags: 0, findings: [] },
      ],
      rollup: {
        totalFlags: 0,
        totalStaleBindings: 0,
        sampleAlerts: [],
      },
    },
    summary: {
      totalChapters: 2,
      verified: 2,
      stale: 0,
      drafting: 0,
      ready: 0,
      planned: 0,
      openDisagreements: 0,
      totalBlockers: 1,
    },
  };

  return {
    ...base,
    ...overrides,
    manifest: {
      ...base.manifest,
      ...(overrides.manifest || {}),
    },
    summary: {
      ...base.summary,
      ...(overrides.summary || {}),
    },
  };
}

test("buildAiDisclosure reports deterministic-only workspace accurately", () => {
  const status = makeSampleStatus();
  const disclosure = buildAiDisclosure(status);

  assert.equal(disclosure.aiUsed, false);
  assert.deepEqual(disclosure.counts, {
    aiDisagreements: 0,
    aiBlockers: 0,
    bundleApplies: 0,
  });
  assert.equal(
    disclosure.statement,
    "No AI assistant bundles were applied; all checks and manifest entries were generated deterministically offline.",
  );
});

test("buildAiDisclosure detects AI disagreements, AI blockers, and ai_history bundles", () => {
  const status = makeSampleStatus({
    manifest: {
      disagreements: [
        {
          id: "dis-1",
          chapter: "ch1-methods",
          exhibit: "Table 1.1",
          reported: "0.041",
          computed: "0.042",
          source_detector: "ai-helper",
          status: "explained",
          resolution: "Rounding at third decimal place.",
        },
        {
          id: "dis-2",
          chapter: "ch2-empirical",
          exhibit: "Figure 2.1",
          reported: "12.4",
          computed: "12.4",
          source_detector: "manual",
          status: "explained",
        },
      ],
      blockers: [
        {
          id: "blk-ai",
          chapter: "ch2-empirical",
          kind: "input_unavailable",
          reason: "Summary table digitized with assistant.",
          decision: {
            by: "gemini",
            summary: "Verified against printed appendix.",
          },
        },
      ],
      ai_history: [
        { appliedAt: "2026-04-10T12:00:00.000Z", summary: "Added refit script" },
        { appliedAt: "2026-04-10T12:30:00.000Z", summary: "Triaged Table 1.1 rounding" },
      ],
    },
  });

  const disclosure = buildAiDisclosure(status);
  assert.equal(disclosure.aiUsed, true);
  assert.deepEqual(disclosure.counts, {
    aiDisagreements: 1,
    aiBlockers: 1,
    bundleApplies: 2,
  });
  assert.match(disclosure.statement, /^AI-assisted triage or script generation was used on this workspace \(/);
  assert.match(disclosure.statement, /2 AI bundle applies/);
  assert.match(disclosure.statement, /1 AI-assisted disagreement/);
  assert.match(disclosure.statement, /1 AI-assisted blocker decision/);
  assert.match(
    disclosure.statement,
    /deterministic offline checks and local execution remain the authoritative verification record\.$/,
  );
});

test("generateCodecheckYaml produces valid CODECHECK v2.0 YAML that round-trips via parseYaml", () => {
  const status = makeSampleStatus();
  const yamlText = generateCodecheckYaml(status, { projectDir: "sample-thesis" });
  const parsed = parseYaml(yamlText);

  assert.equal(parsed.version, "https://codecheck.org.uk/spec/config/2.0/");
  assert.equal(parsed.paper.title, "Robustness of Multilevel Growth Models under Missing Data");
  assert.deepEqual(parsed.paper.authors, [{ name: "A. Researcher" }]);
  assert.equal(parsed.paper.reference, "manuscript/dissertation.tex");
  assert.deepEqual(parsed.codechecker, [{ name: "A. Researcher" }]);
  assert.equal(parsed.check_time, "2026-04-10T15:00:00.000Z");

  assert.equal(parsed.manifest.length, 3);
  assert.equal(parsed.manifest[0].file, "outputs/table1_1.csv");
  assert.match(parsed.manifest[0].comment, /Table 1\.1/);
  assert.match(parsed.manifest[0].comment, /ch1-methods/);
  assert.match(parsed.manifest[0].comment, /state=in_sync/);
  assert.match(parsed.manifest[0].comment, /abcdef123456/);

  assert.equal(parsed.manifest[1].file, "outputs/fig2_1.csv");
  assert.match(parsed.manifest[1].comment, /Figure 2\.1/);
  assert.match(parsed.manifest[1].comment, /111122223333/);

  assert.match(parsed.summary, /Verified 2\/2 chapters/);
  assert.match(parsed.summary, /PubBug 0\.9\.4/);
  assert.match(parsed.summary, /9f8e7d6c5b4a/);
  assert.match(parsed.summary, /No AI assistant bundles were applied/);
});

test("generateCodecheckYaml falls back cleanly when author is absent", () => {
  const status = makeSampleStatus({
    manifest: { author: "" },
  });
  const parsed = parseYaml(generateCodecheckYaml(status));

  assert.deepEqual(parsed.paper.authors, []);
  assert.deepEqual(parsed.codechecker, [{ name: "Local Dissertation Author (Self-Check)" }]);
});

test("generateCodecheckCertificateHtml renders valid self-contained HTML5, escapes XSS, and reflects all badge states", () => {
  const xssPayload = `<script>alert("xss")</script>`;
  const status = makeSampleStatus({
    manifest: {
      title: `Dissertation with ${xssPayload}`,
      author: `Dr. <img src=x onerror=alert(1)>`,
      disagreements: [
        {
          id: "dis-xss",
          chapter: "ch2-empirical",
          exhibit: `Table ${xssPayload}`,
          reported: "0.95",
          computed: "0.91",
          source_detector: "ai-helper",
          status: "open",
          hypotheses: [
            { side: "ours", note: "Estimator mismatch" },
            { side: "draft", note: "Typo in table" },
          ],
          resolution: `Pending ${xssPayload}`,
        },
      ],
    },
    chapters: [
      ...makeSampleStatus().chapters.slice(0, 1),
      {
        ...makeSampleStatus().chapters[1],
        status: "stale",
        openDisagreements: 1,
        staleness: {
          ...makeSampleStatus().chapters[1].staleness,
          staleCount: 1,
          isStale: true,
          bindings: [
            {
              exhibit: `Figure ${xssPayload}`,
              produced_by_job: "job-plot-py",
              output_files: ["outputs/fig2_1.csv"],
              pinned_output_sha256: "111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
              current_output_sha256: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
              state: "upstream_stale",
            },
          ],
        },
      },
    ],
    summary: {
      totalChapters: 2,
      verified: 1,
      stale: 1,
      drafting: 0,
      ready: 0,
      planned: 0,
      openDisagreements: 1,
      totalBlockers: 1,
    },
  });

  const html = generateCodecheckCertificateHtml(status);

  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<\/html>\s*$/);
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /https?:\/\/[^"']*(?:cdn|fonts\.googleapis|unpkg|jsdelivr)/i);
  assert.doesNotMatch(html, /<script>alert\("xss"\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /@media print/);
  assert.match(html, /@page/);
  assert.match(html, /Print \/ Save PDF/);

  const liveHtml = generateCodecheckCertificateHtml(status, { showBackLink: true });
  assert.match(liveHtml, /href="\/#dossier"/);
  assert.match(liveHtml, /Back to Thesis Workbench/);

  assert.match(html, /Action Required/);
  assert.match(html, /PubBug 0\.9\.4/);
  assert.match(html, /9f8e7d6c5b4a/);
  assert.match(html, /allow_network: false/);
  assert.match(html, /Chapter Readiness &amp; Binding Coverage/);
  assert.match(html, /Exhibit Manifest &amp; Freshness/);
  assert.match(html, /upstream_stale/);
  assert.match(html, /Compute Jobs &amp; Determinism Rehearsal/);
  assert.match(html, /Deterministic \(2 runs\)/);
  assert.match(html, /0 \(OK\)/);
  assert.match(html, /Two-Hypothesis Disagreements &amp; Blocker Decisions/);
  assert.match(html, /AI Assistance Disclosure/);
  assert.match(html, /Explicit Unchecked Scope &amp; Limitations/);

  const cleanHtml = generateCodecheckCertificateHtml(makeSampleStatus());
  assert.match(cleanHtml, />Verified<\/span>/);

  const failedJobStatus = makeSampleStatus({
    manifest: {
      jobs: [{ ...makeSampleStatus().manifest.jobs[0], last_exit_code: 1 }],
    },
  });
  assert.match(generateCodecheckCertificateHtml(failedJobStatus), /Action Required/);

  const nonDetStatus = makeSampleStatus({
    manifest: {
      jobs: [{ ...makeSampleStatus().manifest.jobs[0], last_rehearsal: { deterministic: false } }],
    },
  });
  assert.match(generateCodecheckCertificateHtml(nonDetStatus), /Action Required/);

  const draftingStatus = makeSampleStatus({
    chapters: [{ ...makeSampleStatus().chapters[0], status: "drafting" }],
    summary: {
      totalChapters: 1,
      verified: 0,
      stale: 0,
      drafting: 1,
      ready: 0,
      planned: 0,
      openDisagreements: 0,
      totalBlockers: 0,
    },
  });
  assert.match(generateCodecheckCertificateHtml(draftingStatus), />In Progress<\/span>/);
});

test("generateSsdeReadmeMarkdown emits all SSDE sections, infers runtimes (including Julia/SAS/Quarto/Lean), and inserts markers", () => {
  const base = makeSampleStatus();
  const extraCh = {
    id: "ch3-formal",
    title: "Chapter 3: Formal Proofs",
    status: "verified",
    declaredStatus: "verified",
    sources: ["chapters/ch3.qmd"],
    supplements: ["scripts/est.jl", "scripts/proc.sas"],
    checks: ["inventory", "audit"],
    bindings: [],
    lean_dirs: ["proofs"],
    staleness: { chapterId: "ch3-formal", staleCount: 0, missingOutputCount: 0, unpinnedCount: 0, isStale: false, bindings: [] },
    openDisagreements: 0,
    blockers: 0,
  };
  const status = makeSampleStatus({
    manifest: {
      chapters: [...base.manifest.chapters, extraCh],
    },
    chapters: [...base.chapters, extraCh],
  });
  const md = generateSsdeReadmeMarkdown(status);

  for (const heading of [
    "# Replication Package README",
    "## Data Availability and Provenance Statements",
    "## Dataset List",
    "## Computational Requirements",
    "## Description of Programs / Code",
    "## Instructions to Replicators",
    "## List of Tables and Programs",
    "## AI Assistance & Verification Notes",
  ]) {
    assert.ok(md.includes(heading), `Missing heading: ${heading}`);
  }

  assert.match(md, /Published 6x6 correlation matrix, SD vector, and N=412/);
  assert.match(md, /\[AUTHOR TO PROVIDE: data access\/IRB statement/);
  assert.match(md, /`data\/raw_cohort\.csv`/);
  assert.match(md, /`data\/panel\.tsv`/);
  assert.match(md, /`data\/weights\.xlsx`/);
  assert.match(md, /\*\*R\*\*/);
  assert.match(md, /\*\*Python\*\*/);
  assert.match(md, /\*\*Stata\*\*/);
  assert.match(md, /\*\*Mplus\*\*/);
  assert.match(md, /\*\*Node\.js\*\*/);
  assert.match(md, /\*\*Julia\*\*/);
  assert.match(md, /\*\*SAS\*\*/);
  assert.match(md, /\*\*Quarto\*\*/);
  assert.match(md, /\*\*Lean 4\*\*/);
  assert.match(md, /Random seed detected\./);
  assert.match(md, /Determinism rehearsal passed across 2 runs\./);
  assert.match(
    md,
    /\| Table 1\.1 \| `ch1-methods` \| `job-sim-r` \(`Rscript scripts\/run_sim\.R`\) \| `outputs\/table1_1\.csv` \| `abcdef123456` \|/,
  );
  assert.match(md, /No AI assistant bundles were applied/);
});

test("generateSsdeReadmeMarkdown inserts AUTHOR TO PROVIDE markers when manifest metadata is sparse", () => {
  const sparseStatus = {
    manifest: {
      title: "",
      author: "",
      root_document: "",
      mode: "author_draft",
      jobs: [],
      blockers: [],
      disagreements: [],
    },
    chapters: [],
    lastCheck: null,
  };

  const md = generateSsdeReadmeMarkdown(sparseStatus);
  assert.match(md, /\[AUTHOR TO PROVIDE: author name and affiliation\]/);
  assert.match(md, /\[AUTHOR TO PROVIDE: primary manuscript filename\]/);
  assert.match(md, /\[AUTHOR TO PROVIDE: list all raw and derived datasets/);
  assert.match(md, /\[AUTHOR TO PROVIDE: required statistical software/);
  assert.match(md, /\[AUTHOR TO PROVIDE: description of all scripts/);
  assert.match(md, /\[AUTHOR TO PROVIDE: table mapping each manuscript table\/figure/);
  assert.match(md, /\[AUTHOR TO VERIFY:/);
});

test("exportStandardArtifact writes all three formats with default and custom paths to a temp dir", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "thesis-exporters-"));
  const status = makeSampleStatus();

  try {
    const ymlRes = await exportStandardArtifact(tempDir, { format: "codecheck-yml", status });
    assert.equal(ymlRes.format, "codecheck-yml");
    assert.equal(ymlRes.outPath, join(tempDir, "codecheck.yml"));
    assert.equal(ymlRes.bytes, Buffer.byteLength(ymlRes.content, "utf8"));
    const ymlDisk = await readFile(ymlRes.outPath, "utf8");
    assert.equal(ymlDisk, ymlRes.content);
    assert.equal(parseYaml(ymlDisk).version, "https://codecheck.org.uk/spec/config/2.0/");

    const htmlRes = await exportStandardArtifact(tempDir, { format: "codecheck-html", status });
    assert.equal(htmlRes.format, "codecheck-html");
    assert.equal(htmlRes.outPath, join(tempDir, "VERIFICATION-CERTIFICATE.html"));
    assert.equal(htmlRes.bytes, Buffer.byteLength(htmlRes.content, "utf8"));
    const htmlDisk = await readFile(htmlRes.outPath, "utf8");
    assert.equal(htmlDisk, htmlRes.content);
    assert.ok(htmlDisk.startsWith("<!DOCTYPE html>"));

    const readmeRes = await exportStandardArtifact(tempDir, {
      format: "ssde-readme",
      outPath: "replication/REPLICATION-README.md",
      status,
    });
    assert.equal(readmeRes.format, "ssde-readme");
    assert.equal(readmeRes.outPath, join(tempDir, "replication", "REPLICATION-README.md"));
    assert.equal(readmeRes.bytes, Buffer.byteLength(readmeRes.content, "utf8"));
    const readmeDisk = await readFile(readmeRes.outPath, "utf8");
    assert.equal(readmeDisk, readmeRes.content);
    assert.ok(readmeDisk.includes("# Replication Package README"));

    await assert.rejects(
      () => exportStandardArtifact(tempDir, { format: "invalid-format", status }),
      /Unsupported export format/,
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
