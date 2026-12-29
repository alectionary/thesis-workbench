/**
 * Environment-driven System-Under-Test (SUT) target resolver for single-PR
 * migration parity verification.
 *
 * Defaults to `"local"` (tests against `thesis-workbench/src/*.mjs`).
 * Set `SUT_TARGET=pubbug` (optionally with `PUBBUG_ROOT=/path/to/dnncha-pubbug`)
 * or run `npm run test:parity` to execute the entire 4-tier test suite directly
 * against a single `dnncha/pubbug` PR branch with zero manual edits to SUT barrels.
 */
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveLivePubBugBin } from "./pubbug-locator.mjs";

const VALID_SUT_TARGETS = new Set(["local", "pubbug"]);
let cachedTsReq = null;
let cachedPubBugRoot = null;

export function getSutTarget(env = process.env) {
  const raw = String(env.SUT_TARGET || "local").trim().toLowerCase();
  if (!VALID_SUT_TARGETS.has(raw)) {
    throw new Error(
      `Invalid SUT_TARGET="${env.SUT_TARGET}". Expected "local" or "pubbug".`,
    );
  }
  return raw;
}

export function isPubBugTarget(env = process.env) {
  return getSutTarget(env) === "pubbug";
}

export function resolvePubBugRoot(env = process.env) {
  if (env.PUBBUG_ROOT) {
    const abs = resolve(env.PUBBUG_ROOT);
    if (!existsSync(abs)) {
      throw new Error(`PUBBUG_ROOT does not exist: ${abs}`);
    }
    return abs;
  }
  const liveBin = resolveLivePubBugBin();
  if (liveBin) {
    return resolve(dirname(liveBin), "..");
  }
  throw new Error(
    'SUT_TARGET="pubbug" requires a local dnncha/pubbug checkout. Set PUBBUG_ROOT=/path/to/dnncha-pubbug (or PUBBUG_BIN).',
  );
}

export async function loadPubBugTsModule(specifier, env = process.env) {
  const root = resolvePubBugRoot(env);
  if (!cachedTsReq || cachedPubBugRoot !== root) {
    const loaderPath = resolve(root, "scripts", "load-engine.mjs");
    if (!existsSync(loaderPath)) {
      throw new Error(
        `Missing PubBug TS loader at ${loaderPath}. Verify PUBBUG_ROOT points to a dnncha/pubbug checkout.`,
      );
    }
    const mod = await import(pathToFileURL(loaderPath).href);
    cachedTsReq = mod.require;
    cachedPubBugRoot = root;
  }
  return cachedTsReq(specifier);
}

export async function loadPubBugEsmModule(relPath, env = process.env) {
  const root = resolvePubBugRoot(env);
  const abs = resolve(root, relPath);
  if (!existsSync(abs)) {
    throw new Error(`Missing PubBug ESM module at ${abs}.`);
  }
  return import(pathToFileURL(abs).href);
}
