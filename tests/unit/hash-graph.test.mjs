// @tier PORTABLE
// @module src/hash-graph.mjs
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
} from "../helpers/sut-domain.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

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
