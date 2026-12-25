import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function resolveLivePubBugBin() {
  const candidates = [
    process.env.PUBBUG_BIN,
    resolve(REPO_ROOT, "..", "pubbug", "bin", "pubbug.mjs"),
    resolve(REPO_ROOT, "..", "dnncha-pubbug", "bin", "pubbug.mjs"),
    resolve(REPO_ROOT, "..", "alectionary-pubbug-fork-main", "bin", "pubbug.mjs"),
    resolve(REPO_ROOT, "..", "alectionary-pubbug-engine-seam", "bin", "pubbug.mjs"),
    resolve(REPO_ROOT, "..", "alectionary-pubbug", "bin", "pubbug.mjs"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const abs = resolve(candidate);
    if (existsSync(abs)) return abs;
  }
  return null;
}

export function requireLivePubBug() {
  return Boolean(process.env.PUBBUG_BIN || process.env.PUBBUG_REQUIRE_LIVE === "1");
}
