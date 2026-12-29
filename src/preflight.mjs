import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { hashFilesCombined } from "./hash-graph.mjs";
import { NodeWorkspaceStore } from "./node-workspace-store.mjs";
import {
  buildCleanRehearsalEnv as buildCleanRehearsalEnvCore,
  isSupportedScript,
  scanProjectPreflightFromStore,
  scanScriptPreflightPure,
  SUPPORTED_SCRIPT_EXTENSIONS,
} from "./preflight-core.mjs";
import { isWorkspaceStore } from "./workspace-store.mjs";

const execFileAsync = promisify(execFile);

export {
  isSupportedScript,
  scanProjectPreflightFromStore,
  scanScriptPreflightPure,
  SUPPORTED_SCRIPT_EXTENSIONS,
};

function findRepoRoot(startDir) {
  let cur = resolve(startDir);
  for (let i = 0; i < 5; i++) {
    if (existsSync(resolve(cur, ".git"))) return cur;
    const parent = resolve(cur, "..");
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

function makeDiskRefChecker(projectDir) {
  const roots = [projectDir];
  const repoRoot = findRepoRoot(projectDir);
  if (repoRoot && repoRoot !== resolve(projectDir)) {
    roots.push(repoRoot);
  }
  return (refPath) => roots.some((baseDir) => existsSync(resolve(baseDir, refPath)));
}

export function scanScriptPreflight(relPath, content, { projectDir = null, fileExists = null } = {}) {
  const checker =
    typeof fileExists === "function"
      ? fileExists
      : projectDir
        ? makeDiskRefChecker(projectDir)
        : null;
  return scanScriptPreflightPure(relPath, content, { fileExists: checker });
}

export async function scanProjectPreflight(projectDirOrStore, relPaths) {
  if (isWorkspaceStore(projectDirOrStore)) {
    return scanProjectPreflightFromStore(projectDirOrStore, relPaths);
  }
  const rootDir = resolve(projectDirOrStore);
  const store = new NodeWorkspaceStore(rootDir);
  return scanProjectPreflightFromStore(store, relPaths, {
    fileExists: makeDiskRefChecker(rootDir),
  });
}

export function buildCleanRehearsalEnv(baseEnv = process.env) {
  return buildCleanRehearsalEnvCore(baseEnv);
}

async function executeRehearsalOnce(rootDir, command, outputs, env, timeoutMs, runNumber) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();

  let exitCode = 0;
  let stdout = "";
  let stderr = "";
  try {
    const [exe, ...cmdArgs] = command;
    const res = await execFileAsync(exe, cmdArgs, {
      cwd: rootDir,
      env,
      timeout: timeoutMs,
      maxBuffer: 32 * 1024 * 1024,
    });
    stdout = res.stdout;
    stderr = res.stderr;
  } catch (err) {
    exitCode = typeof err?.code === "number" ? err.code : 1;
    stdout = typeof err?.stdout === "string" ? err.stdout : "";
    stderr = typeof err?.stderr === "string" ? err.stderr : String(err?.message || err);
  }

  const durationMs = Date.now() - t0;
  const finishedAt = new Date().toISOString();
  const hashed = await hashFilesCombined(rootDir, outputs);

  return {
    runNumber,
    startedAt,
    finishedAt,
    durationMs,
    exitCode,
    combinedSha256: hashed.combinedSha256,
    hashes: hashed.hashes,
    missingOutputs: hashed.missing,
    stdoutTail: stdout.slice(-4000),
    stderrTail: stderr.slice(-4000),
  };
}

/**
 * Clean twice-run determinism rehearsal for a declared compute job (adapted from repkit reprun).
 */
export async function rehearseJobDeterminism(
  projectDir,
  job,
  { approve = false, timeoutMs = 10 * 60 * 1000 } = {},
) {
  const jobId = job?.id || "unknown";
  if (!approve) {
    throw new Error(
      `Refusing to rehearse job "${jobId}" without explicit approval. Re-run with approve: true after inspecting the command.`,
    );
  }
  if (!job || !Array.isArray(job.command) || job.command.length === 0 || !job.command[0]) {
    throw new Error(`Job "${jobId}" must declare a non-empty command array before rehearsal.`);
  }

  const rootDir = resolve(projectDir);
  const outputs = [...new Set((job.outputs || []).filter(Boolean))].sort();
  const env = buildCleanRehearsalEnv(process.env);

  const run1 = await executeRehearsalOnce(rootDir, job.command, outputs, env, timeoutMs, 1);
  const run2 = await executeRehearsalOnce(rootDir, job.command, outputs, env, timeoutMs, 2);

  const diffFiles = [];
  for (const rel of outputs) {
    const h1 = run1.hashes[rel];
    const h2 = run2.hashes[rel];
    if (!h1 || !h2 || h1 !== h2) {
      diffFiles.push(rel);
    }
  }

  const deterministic =
    run1.exitCode === 0 &&
    run2.exitCode === 0 &&
    outputs.length > 0 &&
    diffFiles.length === 0 &&
    run1.missingOutputs.length === 0 &&
    run2.missingOutputs.length === 0;

  return {
    jobId: job.id,
    chapter: job.chapter || "",
    deterministic,
    run1,
    run2,
    diffFiles,
    envPolicy: {
      TZ: "UTC",
      LC_ALL: "C",
      LANG: "C",
      PYTHONHASHSEED: "0",
      networkProxiesStripped: true,
    },
    rehearsedAt: new Date().toISOString(),
  };
}
