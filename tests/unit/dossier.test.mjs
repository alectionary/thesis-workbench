// @tier PORTABLE
// @module src/dossier.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { exportDossier, generateDossierMarkdown } from "../../src/dossier.mjs";
import { normalizeManifest, saveManifest, STATE_DIRNAME } from "../../src/manifest.mjs";
import { withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

test("generateDossierMarkdown renders pre-check workspace with all 6 required sections", async () => {
  await withTempDir("thesis-wb-dossier-pre-", async (dir) => {
    writeFixtureFiles(dir, { "chapters/ch1.md": "# Chapter 1\n" });
    const manifest = normalizeManifest({
      mode: "author_draft",
      title: "Pre-Check Thesis",
      author: "A. Candidate",
      chapters: [
        { id: "ch-1", title: "Chapter 1", status: "drafting", sources: ["chapters/ch1.md"] },
        { id: "ch-2", title: "Chapter 2", status: "planned", sources: [] },
      ],
    });
    await saveManifest(dir, manifest);

    const md = await generateDossierMarkdown(dir);
    for (const heading of [
      "# Dissertation Verification & Reproducibility Appendix",
      "## 1. Chapter Readiness Summary",
      "## 2. Exhibit Freshness & Provenance Bindings",
      "## 3. Deterministic PubBug Findings & Cross-Chapter Alerts",
      "## 4. Compute & Reproduction Jobs",
      "## 5. Disagreements & Blocker Decisions",
      "## 6. Explicit Unchecked Scope & Limitations",
    ]) {
      assert.ok(md.includes(heading), `Missing heading: ${heading}`);
    }
    assert.match(md, /Not yet run/);
    assert.match(md, /_No check has been run yet\._/);
    assert.match(md, /`ch-2`/);
    assert.match(md, /allow_network: false/);
  });
});

test("generateDossierMarkdown renders findings, determinism status, binding coverage, and redacts outbound PII/secrets", async () => {
  await withTempDir("thesis-wb-dossier-pii-", async (dir) => {
    const fakeHome = ["", "Users", "alice", "private", "raw.csv"].join("/");
    const fakeKey = "sk-" + "proj_abcdefghijklmnopqrstuvwxyz123456";
    const fakeSsn = ["123", "45", "6789"].join("-");
    const fakeEmail = ["student", "private-uni.edu"].join("@");
    const longExcerpt = "X".repeat(220);

    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1\n",
      "outputs/t1.csv": "a,b\n1,2\n",
    });
    const manifest = normalizeManifest({
      mode: "author_draft",
      title: "Checked Thesis",
      author: "A. Candidate",
      chapters: [
        {
          id: "ch-1",
          title: "Chapter 1",
          status: "verified",
          sources: ["chapters/ch1.md"],
          bindings: [{ exhibit: "Table 1.1", output_files: ["outputs/t1.csv"], pinned_output_sha256: "" }],
        },
      ],
      jobs: [
        {
          id: "job-det",
          chapter: "ch-1",
          command: ["node", "sim.mjs"],
          design_count: 10,
          run_count: 10,
          last_exit_code: 0,
          last_run_at: "2026-04-10T10:00:00Z",
          last_rehearsal: { deterministic: true, diff_files: [] },
        },
        {
          id: "job-nondet",
          chapter: "ch-1",
          command: ["node", "rand.mjs"],
          last_exit_code: 0,
          last_rehearsal: { deterministic: false, diff_files: ["outputs/rand.csv"] },
        },
      ],
      disagreements: [
        {
          id: "dis-1",
          chapter: "ch-1",
          exhibit: "Table 1.1",
          reported: "0.05",
          computed: "0.06",
          status: "open",
          resolution: `Loaded from ${fakeHome} with ${fakeKey}, SSN ${fakeSsn}, contact ${fakeEmail}`,
        },
      ],
      blockers: [
        {
          id: "blk-1",
          chapter: "ch-1",
          kind: "engine_fallback",
          source_path: "Mplus 8",
          fallback: "R lavaan",
          decision: { by: "person", date: "2026-04-10", summary: "Approved" },
        },
      ],
    });
    await saveManifest(dir, manifest);

    writeFixtureFiles(dir, {
      [`${STATE_DIRNAME}/last-check.json`]: JSON.stringify({
        checkedAt: "2026-04-10T12:00:00Z",
        engine: { pubbugVersion: "0.1.0", engineHash: "0123456789abcdef" },
        chapters: [
          {
            chapterId: "ch-1",
            totalFlags: 1,
            findings: [
              {
                severity: "HIGH",
                detector: "statcheck",
                label: "Mismatch",
                excerpt: longExcerpt,
              },
            ],
            inventory: {
              items: [
                { kind: "table", label: "Table 1.1" },
                { kind: "table", label: "Table 1.2" },
              ],
            },
          },
        ],
        preflight: {
          scannedFiles: ["sim.mjs"],
          summary: { total: 2, defects: 1, normalizations: 1 },
        },
        rollup: {
          sampleAlerts: [
            {
              severity: "MEDIUM",
              chapterId: "ch-1",
              kind: "cross_chapter_sample_drift",
              message: "Expected N=412",
            },
          ],
        },
      }),
    });

    const exported = await exportDossier(dir, "CUSTOM-APPENDIX.md");
    assert.equal(exported.outPath, join(dir, "CUSTOM-APPENDIX.md"));
    const onDisk = await readFile(exported.outPath, "utf8");
    assert.equal(onDisk, exported.markdown);

    assert.match(onDisk, /PubBug 0\.1\.0 \(`engine 0123456789abcdef`\)/);
    assert.match(onDisk, /Exhibit Binding Coverage: \*\*1\/2\*\* detected exhibits bound \(50%; 1 unbound\)/);
    assert.match(onDisk, /10 of 10/);
    assert.match(onDisk, /\| `job-det` \|.*\| deterministic \|/);
    assert.match(onDisk, /\| `job-nondet` \|.*\| non-deterministic \(1 diff\) \|/);
    assert.match(onDisk, /Static script preflight: \*\*1\*\* portability defect\(s\), \*\*1\*\* normalization suggestion\(s\)/);
    assert.match(onDisk, /Expected N=412/);
    // Findings excerpt truncated at 180 chars
    assert.ok(!onDisk.includes("X".repeat(181)));
    assert.ok(onDisk.includes("X".repeat(180)));

    // Privacy egress redaction invariant
    assert.doesNotMatch(onDisk, /alice|sk-proj|123-45-6789|private-uni\.edu/);
    assert.match(onDisk, /\[REDACTED_HOME_PATH\]/);
    assert.match(onDisk, /\[REDACTED_SECRET\]/);
    assert.match(onDisk, /\[REDACTED_SSN\]/);
    assert.match(onDisk, /\[REDACTED_EMAIL\]/);
  });
});
