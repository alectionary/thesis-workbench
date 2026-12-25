import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { computeChapterCacheKey, evaluateChapterStaleness } from "../src/hash-graph.mjs";
import {
  importReplicationPlan,
  normalizeManifest,
  validateManifest,
} from "../src/manifest.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("validateManifest enforces author_draft vs external_replication invariants", () => {
  const draft = normalizeManifest({
    mode: "author_draft",
    chapters: [{ id: "ch-5", title: "Discussion", status: "planned" }],
  });
  assert.equal(validateManifest(draft).valid, true);

  const extInvalid = normalizeManifest({
    mode: "external_replication",
    chapters: [{ id: "ch-5", title: "Discussion", status: "planned" }],
    disagreements: [
      {
        id: "dis-1",
        chapter: "ch-5",
        status: "explained",
        hypotheses: [{ side: "ours", statement: "Only one hypothesis" }],
      },
    ],
  });
  const res = validateManifest(extInvalid);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /cannot remain 'planned'/i.test(e)));
  assert.ok(res.errors.some((e) => /at least two competing hypotheses/i.test(e)));
});

test("evaluateChapterStaleness detects unpinned, in_sync, stale, and missing_output states", async () => {
  const dir = makeTempDir("thesis-wb-stale-");
  try {
    fs.writeFileSync(path.join(dir, "ch1.tex"), "Chapter 1 text", "utf8");
    fs.writeFileSync(path.join(dir, "out.csv"), "a,b\n1,2\n", "utf8");

    const chapter = {
      id: "ch-1",
      status: "verified",
      sources: ["ch1.tex"],
      supplements: [],
      bindings: [{ exhibit: "Table 1", output_files: ["out.csv"], pinned_output_sha256: "" }],
    };

    const unpinned = await evaluateChapterStaleness(dir, chapter);
    assert.equal(unpinned.bindings[0].state, "unpinned");
    assert.equal(unpinned.isStale, false);

    // Pin the current hash => in_sync
    chapter.bindings[0].pinned_output_sha256 = unpinned.bindings[0].current_output_sha256;
    const inSync = await evaluateChapterStaleness(dir, chapter);
    assert.equal(inSync.bindings[0].state, "in_sync");
    assert.equal(inSync.isStale, false);

    // Mutate output => stale
    fs.writeFileSync(path.join(dir, "out.csv"), "a,b\n1,9\n", "utf8");
    const stale = await evaluateChapterStaleness(dir, chapter);
    assert.equal(stale.bindings[0].state, "stale");
    assert.equal(stale.isStale, true);

    // Delete output => missing_output
    fs.unlinkSync(path.join(dir, "out.csv"));
    const missing = await evaluateChapterStaleness(dir, chapter);
    assert.equal(missing.bindings[0].state, "missing_output");
    assert.equal(missing.missingOutputCount, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("computeChapterCacheKey changes when PubBug engineHash changes", () => {
  const base = {
    chapterId: "ch-1",
    sourcesSha256: "aaa",
    supplementsSha256: "bbb",
    checks: ["inventory", "audit"],
    engineHash: "1111111111111111",
  };
  const k1 = computeChapterCacheKey(base);
  const k2 = computeChapterCacheKey({ ...base, checks: ["audit", "inventory"] });
  const k3 = computeChapterCacheKey({ ...base, engineHash: "2222222222222222" });
  assert.equal(k1, k2, "Check ordering should not bust cache");
  assert.notEqual(k1, k3, "Engine upgrade must invalidate cache");
});

test("importReplicationPlan converts REPLICATION-PLAN.yaml and DISAGREEMENTS.yaml to thesis.yaml", async () => {
  const dir = makeTempDir("thesis-wb-vm-unit-");
  try {
    fs.writeFileSync(
      path.join(dir, "REPLICATION-PLAN.yaml"),
      [
        "schema_version: 1",
        'dissertation: "Example (2024). Simulation Thesis."',
        'source_locator: "sources/thesis.pdf"',
        "parts:",
        "  - id: ch4-grid",
        "    kind: condition",
        '    label: "Chapter 4 simulation grid"',
        "    design_count: 208",
        "    run_count: 208",
        "    status: replicated",
        '    evidence: "results/grid.csv"',
        "  - id: ch5-empirical",
        "    kind: analysis",
        '    label: "Chapter 5 empirical analysis"',
        "    status: input_unavailable",
        "    limit_kind: input_unavailable",
        '    reason: "Restricted survey dataset not archived"',
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "DISAGREEMENTS.yaml"),
      [
        "disagreements:",
        "  - id: dis-1",
        "    part: ch4-grid",
        '    location: "Table 4.2"',
        '    source_value: "0.052"',
        '    our_value: "0.059"',
        '    conclusion: "explained"',
      ].join("\n"),
      "utf8",
    );

    const imported = await importReplicationPlan(dir);
    assert.equal(imported.manifest.mode, "external_replication");
    assert.equal(imported.manifest.chapters.length, 2);
    assert.equal(imported.manifest.chapters[0].status, "verified");
    assert.equal(imported.manifest.blockers.length, 1);
    assert.equal(imported.manifest.jobs.length, 1);
    assert.equal(imported.manifest.jobs[0].design_count, 208);
    assert.equal(imported.manifest.disagreements.length, 1);
    assert.equal(imported.manifest.disagreements[0].status, "explained");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
