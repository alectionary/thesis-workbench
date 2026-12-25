// @tier PORTABLE
// @module src/manifest.mjs, src/hash-graph.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  computeChapterCacheKey,
  evaluateChapterStaleness,
  hashFileList,
  hashFilesCombined,
} from "../../src/hash-graph.mjs";
import {
  importReplicationPlan,
  initProject,
  loadManifest,
  normalizeManifest,
  saveManifest,
  validateManifest,
} from "../../src/manifest.mjs";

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

test("normalizeManifest and validateManifest enforce offline privacy lock and structural integrity", () => {
  const forcedOffline = normalizeManifest({
    engine: { pubbug_bin: "auto", allow_network: true },
  });
  assert.equal(forcedOffline.engine.allow_network, false);

  const mutated = normalizeManifest({
    mode: "external_replication",
    chapters: [
      { id: "ch-1", title: "Ch 1", status: "verified" },
      { id: "ch-1", title: "Dup", status: "verified" },
    ],
    jobs: [{ id: "job-1", chapter: "ch-unknown", command: [] }],
    disagreements: [
      {
        id: "dis-bad-ch",
        chapter: "ch-missing",
        status: "open",
      },
      {
        id: "dis-trivial",
        chapter: "ch-1",
        status: "explained",
        hypotheses: [
          { side: "ours", statement: "Check formula", tested: true, outcome: "checked" },
          { side: "draft", statement: "Typo in table" },
        ],
      },
    ],
  });
  mutated.schema_version = 2;
  mutated.engine.allow_network = true;

  const res = validateManifest(mutated);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /Unsupported schema_version/i.test(e)));
  assert.ok(res.errors.some((e) => /allow_network must remain false/i.test(e)));
  assert.ok(res.errors.some((e) => /Duplicate chapter id/i.test(e)));
  assert.ok(res.errors.some((e) => /Job job-1 references unknown chapter/i.test(e)));
  assert.ok(res.errors.some((e) => /Disagreement dis-bad-ch references unknown chapter/i.test(e)));
  assert.ok(res.errors.some((e) => /disagreement dis-trivial.*substantive/i.test(e)));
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

test("hashFileList, hashFilesCombined, and computeChapterCacheKey handle sorting, missing entries, and engineHash", async () => {
  const dir = makeTempDir("thesis-wb-hash-");
  try {
    fs.writeFileSync(path.join(dir, "a.csv"), "x\n1\n", "utf8");
    fs.writeFileSync(path.join(dir, "b.csv"), "y\n2\n", "utf8");
    fs.mkdirSync(path.join(dir, "subdir"), { recursive: true });

    const list1 = await hashFileList(dir, ["b.csv", "a.csv", "a.csv", "subdir", "absent.csv"]);
    assert.deepEqual(Object.keys(list1.hashes), ["a.csv", "b.csv"]);
    assert.deepEqual(list1.missing, ["absent.csv", "subdir"]);

    const c1 = await hashFilesCombined(dir, ["b.csv", "a.csv"]);
    const c2 = await hashFilesCombined(dir, ["a.csv", "b.csv"]);
    assert.equal(c1.combinedSha256, c2.combinedSha256);

    const base = {
      chapterId: "ch-1",
      sourcesSha256: "aaa",
      supplementsSha256: "bbb",
      checks: ["inventory", "audit"],
      engineHash: "1111111111111111",
      rootDocSha256: "root1",
    };
    const k1 = computeChapterCacheKey(base);
    const k2 = computeChapterCacheKey({ ...base, checks: ["audit", "inventory"] });
    const k3 = computeChapterCacheKey({ ...base, engineHash: "2222222222222222" });
    const k4 = computeChapterCacheKey({ ...base, rootDocSha256: "root2" });
    assert.equal(k1, k2, "Check ordering should not bust cache");
    assert.notEqual(k1, k3, "Engine upgrade must invalidate cache");
    assert.notEqual(k1, k4, "Root document change must invalidate segment cache");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadManifest, saveManifest, and initProject discover chapters, supplements, lean_dirs, and empty fallback", async () => {
  const dir = makeTempDir("thesis-wb-init-");
  try {
    await assert.rejects(() => loadManifest(dir), /thesis-workbench init/i);

    // 1. Empty directory => single planned fallback chapter
    const emptyInit = await initProject(dir, { mode: "author_draft" });
    assert.equal(emptyInit.manifest.chapters.length, 1);
    assert.equal(emptyInit.manifest.chapters[0].status, "planned");

    // Existing thesis.yaml refuses overwrite unless force: true
    await assert.rejects(() => initProject(dir, { mode: "author_draft" }), /already exists/i);

    // 2. Multi-chapter directory with matching supplements & nested .lean directories
    fs.mkdirSync(path.join(dir, "chapters"), { recursive: true });
    fs.mkdirSync(path.join(dir, "code"), { recursive: true });
    fs.mkdirSync(path.join(dir, "proofs", "sub"), { recursive: true });
    fs.writeFileSync(path.join(dir, "chapters", "ch1-intro.md"), "# Chapter 1\n", "utf8");
    fs.writeFileSync(path.join(dir, "chapters", "ch2-results.md"), "# Chapter 2\n", "utf8");
    fs.writeFileSync(path.join(dir, "code", "ch2-results.R"), "x <- 1\n", "utf8");
    fs.writeFileSync(path.join(dir, "proofs", "Main.lean"), "theorem t : True := trivial\n", "utf8");
    fs.writeFileSync(path.join(dir, "proofs", "sub", "Aux.lean"), "theorem a : True := trivial\n", "utf8");

    const multiInit = await initProject(dir, { mode: "author_draft", force: true });
    assert.equal(multiInit.manifest.chapters.length, 2);
    const ch2 = multiInit.manifest.chapters.find((c) => c.sources.includes("chapters/ch2-results.md"));
    assert.ok(ch2);
    assert.deepEqual(ch2.supplements, ["code/ch2-results.R"]);
    assert.ok(ch2.checks.includes("verify"));
    // Nested proofs/sub must collapse under proofs on chapters[0]
    assert.deepEqual(multiInit.manifest.chapters[0].lean_dirs, ["proofs"]);

    // saveManifest + loadManifest round-trip
    multiInit.manifest.author = "A. Scholar";
    await saveManifest(dir, multiInit.manifest);
    const reloaded = await loadManifest(dir);
    assert.equal(reloaded.manifest.author, "A. Scholar");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("importReplicationPlan converts REPLICATION-PLAN.yaml and DISAGREEMENTS.yaml to thesis.yaml", async () => {
  const dir = makeTempDir("thesis-wb-vm-unit-");
  const outDir = makeTempDir("thesis-wb-vm-out-");
  try {
    await assert.rejects(() => importReplicationPlan(dir), /Missing REPLICATION-PLAN\.yaml/i);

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
        '    evidence: "results/grid.csv; results/summary.csv"',
        "  - id: ch5-empirical",
        "    kind: analysis",
        '    label: "Chapter 5 empirical analysis"',
        "    status: input_unavailable",
        "    limit_kind: [input_unavailable, software_unavailable]",
        '    reason: "Restricted survey dataset not archived"',
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "DISAGREEMENTS.yaml"),
      [
        "disagreements:",
        "  - id: dis-1",
        "    covers: [ch4-grid, table-4-2]",
        '    location: "Table 4.2"',
        '    source_value: "0.052"',
        '    our_value: "0.059"',
        '    conclusion: "explained"',
        "    hypotheses:",
        "      - side: ours",
        '        claim: "Check MCSE"',
        '        outcome: "Matches within 2 MCSE"',
        "      - side: source",
        '        claim: "Source typo"',
        '        outcome: "Refuted"',
      ].join("\n"),
      "utf8",
    );

    const imported = await importReplicationPlan(dir, { outDir });
    assert.equal(imported.manifest.mode, "external_replication");
    assert.equal(imported.manifest.chapters.length, 2);
    assert.equal(imported.manifest.chapters[0].status, "verified");
    assert.deepEqual(imported.manifest.chapters[0].supplements, [
      "results/grid.csv",
      "results/summary.csv",
    ]);
    assert.equal(imported.manifest.blockers.length, 1);
    assert.equal(imported.manifest.blockers[0].kind, "input_unavailable");
    assert.equal(imported.manifest.jobs.length, 1);
    assert.equal(imported.manifest.jobs[0].design_count, 208);
    assert.equal(imported.manifest.disagreements.length, 1);
    assert.equal(imported.manifest.disagreements[0].chapter, "ch4-grid");
    assert.equal(imported.manifest.disagreements[0].status, "explained");
    assert.equal(imported.manifest.disagreements[0].hypotheses[1].side, "draft");
    assert.ok(fs.existsSync(path.join(outDir, "thesis.yaml")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});
