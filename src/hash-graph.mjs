import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

export async function sha256File(filePath) {
  const buf = await readFile(filePath);
  return createHash("sha256").update(buf).digest("hex");
}

export function sha256Text(text) {
  return createHash("sha256").update(String(text)).digest("hex");
}

export async function hashFileList(projectDir, relPaths) {
  const hashes = {};
  const missing = [];
  const sorted = [...new Set((relPaths || []).filter(Boolean))].sort();

  for (const rel of sorted) {
    const abs = resolve(projectDir, rel);
    if (!existsSync(abs)) {
      missing.push(rel);
      continue;
    }
    const info = await stat(abs);
    if (info.isFile()) {
      hashes[rel] = await sha256File(abs);
    } else {
      missing.push(rel);
    }
  }

  return { hashes, missing };
}

export async function hashFilesCombined(projectDir, relPaths) {
  const { hashes, missing } = await hashFileList(projectDir, relPaths);
  const hasher = createHash("sha256");
  for (const rel of Object.keys(hashes).sort()) {
    hasher.update(`${rel}:${hashes[rel]}\n`);
  }
  for (const rel of missing) {
    hasher.update(`MISSING:${rel}\n`);
  }
  return {
    combinedSha256: hasher.digest("hex"),
    hashes,
    missing,
  };
}

export async function evaluateChapterStaleness(projectDir, chapter) {
  const bindingResults = [];
  let staleCount = 0;
  let missingOutputCount = 0;
  let unpinnedCount = 0;

  for (const binding of chapter.bindings || []) {
    const outputFiles = binding.output_files || [];
    const { combinedSha256, hashes, missing } = await hashFilesCombined(projectDir, outputFiles);
    const pinned = binding.pinned_output_sha256 || "";

    let state = "in_sync";
    if (outputFiles.length === 0 || missing.length > 0) {
      state = "missing_output";
      missingOutputCount++;
    } else if (!pinned) {
      state = "unpinned";
      unpinnedCount++;
    } else if (pinned !== combinedSha256) {
      state = "stale";
      staleCount++;
    }

    bindingResults.push({
      exhibit: binding.exhibit,
      produced_by_job: binding.produced_by_job || null,
      output_files: outputFiles,
      current_output_sha256: missing.length === 0 && outputFiles.length > 0 ? combinedSha256 : null,
      pinned_output_sha256: pinned || null,
      missing_files: missing,
      file_hashes: hashes,
      state,
    });
  }

  const sourceInfo = await hashFilesCombined(projectDir, chapter.sources || []);
  const supplementInfo = await hashFilesCombined(projectDir, chapter.supplements || []);

  const isStale = staleCount > 0 || chapter.status === "stale";
  return {
    chapterId: chapter.id,
    sourcesCombinedSha256: sourceInfo.combinedSha256,
    supplementsCombinedSha256: supplementInfo.combinedSha256,
    missingSources: sourceInfo.missing,
    missingSupplements: supplementInfo.missing,
    bindings: bindingResults,
    staleCount,
    missingOutputCount,
    unpinnedCount,
    isStale,
  };
}

export function computeChapterCacheKey({
  chapterId,
  sourcesSha256,
  supplementsSha256,
  checks,
  engineHash,
  rootDocSha256 = "",
}) {
  const normalizedChecks = [...(checks || [])].sort().join(",");
  return sha256Text(
    JSON.stringify({
      chapterId,
      sourcesSha256,
      supplementsSha256,
      checks: normalizedChecks,
      engineHash,
      rootDocSha256,
    }),
  ).slice(0, 24);
}
