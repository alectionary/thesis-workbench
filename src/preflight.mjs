import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { promisify } from "node:util";
import { hashFilesCombined } from "./hash-graph.mjs";

const execFileAsync = promisify(execFile);

const SUPPORTED_SCRIPT_EXTENSIONS = new Set([
  ".r",
  ".py",
  ".do",
  ".jl",
  ".mjs",
  ".js",
  ".inp",
]);

const STRIPPED_REHEARSAL_ENV_KEYS = [
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "PUBBUG_API_URL",
  "PAPERCVE_API_URL",
];

// Hardcoded path patterns (constructed so no literal personal home paths appear in source).
const UNIX_HOME_PATH_RE = /(?:^|[\s"'`(=,:])\/(?:Users|home)\/[^\s"'`),;]+/;
const WINDOWS_DRIVE_PATH_RE = /(?:^|[\s"'`(=,:])[A-Za-z]:(?:\\|\/)[^\s"'`),;]+/;
const SETWD_ABS_RE = /\bsetwd\s*\(\s*["']\/[^"']*["']/;
const CD_ABS_RE = /(?:^|[;\s])cd\s+["']?\/[^\s"']+/i;

const STOCHASTIC_PATTERNS = [
  /\brnorm\s*\(/,
  /\brunif\s*\(/,
  /\bsample\s*\(/,
  /\brbinom\s*\(/,
  /\bboot\s*\(/,
  /\bnp\.random\./,
  /\brandom\.random\b/,
  /\brandom\.choice\b/,
  /\brandom\.shuffle\b/,
  /\bruniform\s*\(/,
  /\brnormal\s*\(/,
  /\bMath\.random\s*\(/,
];

const SEED_PATTERNS = [
  /\bset\.seed\s*\(/,
  /\bnp\.random\.seed\s*\(/,
  /\bdefault_rng\s*\(/,
  /\brandom\.seed\s*\(/,
  /\bset\s+seed\b/i,
  /\bRandom\.seed!/,
  /\bseed\s*=\s*(?!None\b|NULL\b)/i,
];

const STATA_SORT_RE = /^(?:(?:quietly|qui|capture|cap|noisily|noi)\s+)*sort\s+([^=\s].*)$/i;
const STATA_STABLE_OPT_RE = /,\s*.*\bstable\b/i;
const STATA_VERSION_RE = /^version\s+\d+(?:\.\d+)?\b/i;

const LOCAL_FUNC_REF_RE =
  /\b(?:read\.csv|read_csv|readRDS|source)\s*\(\s*(?:(?:file|filepath_or_buffer)\s*=\s*)?["']([^"']+)["']/g;
const STATA_LOCAL_REF_RE = /(?:^|[;\s])(use|do)\s+["']([^"']+)["']/gi;

const URL_SCHEME_RE = /^(?:https?|ftp):\/\//i;
const INTERPOLATED_PATH_RE = /[${%]/;
const ABSOLUTE_PATH_PREFIX_RE = /^(?:\/|\\|~|[A-Za-z]:[\\/])/;

const NETWORK_FETCH_PATTERNS = [
  /\bdownload\.file\s*\(/,
  /\burllib\.request\b/,
  /\brequests\.get\s*\(/,
  /\bcurl\s+/,
  /\bwget\s+/,
];

const INLINE_INSTALL_PATTERNS = [
  /\binstall\.packages\s*\(/,
  /\bssc\s+install\b/i,
  /\bpip3?\s+install\b/,
  /\bPkg\.add\s*\(/,
];

function isSupportedScript(relPath) {
  if (!relPath || typeof relPath !== "string") return false;
  return SUPPORTED_SCRIPT_EXTENSIONS.has(extname(relPath).toLowerCase());
}

function stripCommentsForLine(line, ext, state) {
  if (ext === ".do" && !state.inBlockComment && line.trimStart().startsWith("*")) {
    return { code: "", stataContinuation: false };
  }

  let out = "";
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let escape = false;
  let stataContinuation = false;

  const supportsSingleQuote = ext !== ".do";
  const supportsBacktick = ext === ".js" || ext === ".mjs";
  const supportsCBlock = ext === ".js" || ext === ".mjs" || ext === ".do";
  const supportsSlashSlash = ext === ".js" || ext === ".mjs" || ext === ".do";
  const supportsHash = ext === ".r" || ext === ".py" || ext === ".jl";
  const supportsJuliaBlock = ext === ".jl";
  const supportsBang = ext === ".inp";

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];

    if (state.inBlockComment) {
      if (supportsCBlock && ch === "*" && next === "/") {
        state.inBlockComment = false;
        i++;
      } else if (supportsJuliaBlock && ch === "=" && next === "#") {
        state.inBlockComment = false;
        i++;
      }
      continue;
    }

    if (escape) {
      out += ch;
      escape = false;
      continue;
    }

    if (inSingle || inDouble || inBacktick) {
      out += ch;
      if (ch === "\\" && ext !== ".do") {
        escape = true;
      } else if (inSingle && ch === "'") {
        inSingle = false;
      } else if (inDouble && ch === '"') {
        inDouble = false;
      } else if (inBacktick && ch === "`") {
        inBacktick = false;
      }
      continue;
    }

    if (supportsJuliaBlock && ch === "#" && next === "=") {
      state.inBlockComment = true;
      i++;
      continue;
    }
    if (supportsHash && ch === "#") {
      break;
    }
    if (supportsBang && ch === "!") {
      break;
    }
    if (supportsCBlock && ch === "/" && next === "*") {
      state.inBlockComment = true;
      i++;
      continue;
    }
    if (supportsSlashSlash && ch === "/" && next === "/") {
      if (ext === ".do" && line[i + 2] === "/") {
        stataContinuation = true;
      }
      break;
    }

    if (ch === '"') {
      inDouble = true;
    } else if (supportsSingleQuote && ch === "'") {
      inSingle = true;
    } else if (supportsBacktick && ch === "`") {
      inBacktick = true;
    }
    out += ch;
  }

  return { code: out, stataContinuation };
}

function extractCodeLines(content, ext) {
  const rawLines = String(content ?? "").split(/\r?\n/);
  const state = { inBlockComment: false };
  const codeLines = [];

  for (let i = 0; i < rawLines.length; i++) {
    const { code, stataContinuation } = stripCommentsForLine(rawLines[i], ext, state);
    const trimmed = code.trim();
    if (trimmed.length > 0) {
      codeLines.push({ line: i + 1, code, trimmed, stataContinuation });
    }
  }

  return codeLines;
}

function makeFinding(file, line, rule, category, severity, message, losslessFixHint) {
  return {
    file,
    line,
    rule,
    category,
    severity,
    message,
    losslessFixHint,
  };
}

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

function hasLocalReferenceOnDisk(projectDir, refPath, ext, stataCommand = null) {
  const roots = [projectDir];
  const repoRoot = findRepoRoot(projectDir);
  if (repoRoot && repoRoot !== resolve(projectDir)) {
    roots.push(repoRoot);
  }
  for (const baseDir of roots) {
    if (existsSync(resolve(baseDir, refPath))) return true;
    if (ext === ".do" && stataCommand === "use" && !refPath.toLowerCase().endsWith(".dta")) {
      if (existsSync(resolve(baseDir, `${refPath}.dta`))) return true;
    }
    if (ext === ".do" && stataCommand === "do" && !refPath.toLowerCase().endsWith(".do")) {
      if (existsSync(resolve(baseDir, `${refPath}.do`))) return true;
    }
  }
  return false;
}

function isPureHelperModule(codeLines, ext) {
  if (ext === ".r") {
    let braceDepth = 0;
    let sawFunction = false;
    let hasTopLevelStochastic = false;
    for (const { trimmed } of codeLines) {
      if (braceDepth === 0) {
        if (/(?:<-|=)\s*function\s*\(/.test(trimmed)) {
          sawFunction = true;
        } else if (STOCHASTIC_PATTERNS.some((re) => re.test(trimmed))) {
          hasTopLevelStochastic = true;
        }
      }
      for (const ch of trimmed) {
        if (ch === "{") braceDepth++;
        else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
      }
    }
    return sawFunction && !hasTopLevelStochastic;
  }
  if (ext === ".py") {
    let sawDef = false;
    let hasTopLevelStochastic = false;
    for (const { code, trimmed } of codeLines) {
      const indent = code.length - code.trimStart().length;
      if (indent === 0) {
        if (/^(?:def|class)\s+/.test(trimmed)) sawDef = true;
        else if (STOCHASTIC_PATTERNS.some((re) => re.test(trimmed))) hasTopLevelStochastic = true;
      }
    }
    return sawDef && !hasTopLevelStochastic;
  }
  return false;
}

/**
 * Static, zero-execution script preflight scanner adapted from reproai & repkit repscan.
 */
export function scanScriptPreflight(relPath, content, { projectDir = null } = {}) {
  if (!isSupportedScript(relPath)) return [];

  const ext = extname(relPath).toLowerCase();
  const codeLines = extractCodeLines(content, ext);
  if (codeLines.length === 0) return [];

  const findings = [];
  let firstStochasticLine = null;
  let firstStochasticMatch = "";
  let hasSeed = false;
  let hasStataVersion = false;

  // Build logical statements for Stata `///` continuation checks (e.g., sort ... /// \n , stable).
  const stataLogicalStatements = [];
  if (ext === ".do") {
    let pending = null;
    for (const entry of codeLines) {
      if (pending) {
        pending.text = `${pending.text} ${entry.trimmed}`;
        if (!entry.stataContinuation) {
          stataLogicalStatements.push(pending);
          pending = null;
        }
      } else if (entry.stataContinuation) {
        pending = { line: entry.line, text: entry.trimmed };
      } else {
        stataLogicalStatements.push({ line: entry.line, text: entry.trimmed });
      }
    }
    if (pending) stataLogicalStatements.push(pending);
  }

  for (const { line, code, trimmed } of codeLines) {
    // 1. hardcoded_absolute_path (P0, defect)
    if (
      UNIX_HOME_PATH_RE.test(code) ||
      WINDOWS_DRIVE_PATH_RE.test(code) ||
      SETWD_ABS_RE.test(code) ||
      CD_ABS_RE.test(code)
    ) {
      findings.push(
        makeFinding(
          relPath,
          line,
          "hardcoded_absolute_path",
          "defect",
          "P0",
          `Hardcoded machine-specific or absolute path detected on line ${line}.`,
          "Replace hardcoded absolute paths with project-relative paths (e.g., here::here() in R, pathlib.Path in Python, or relative paths from the project root).",
        ),
      );
    }

    // 2. Track stochastic usage & RNG seeding across non-comment lines
    if (firstStochasticLine === null) {
      for (const re of STOCHASTIC_PATTERNS) {
        const m = code.match(re);
        if (m) {
          firstStochasticLine = line;
          firstStochasticMatch = m[0].trim();
          break;
        }
      }
    }
    if (!hasSeed) {
      for (const re of SEED_PATTERNS) {
        if (re.test(code)) {
          hasSeed = true;
          break;
        }
      }
    }

    // 4. Track Stata version declaration
    if (ext === ".do" && !hasStataVersion && STATA_VERSION_RE.test(trimmed)) {
      hasStataVersion = true;
    }

    // 5. missing_local_reference (P1, defect, when projectDir is provided)
    if (projectDir) {
      const checkedOnLine = new Set();
      const refs = [];

      for (const m of code.matchAll(LOCAL_FUNC_REF_RE)) {
        refs.push({ refPath: m[1].trim(), stataCommand: null });
      }
      if (ext === ".do") {
        for (const m of code.matchAll(STATA_LOCAL_REF_RE)) {
          refs.push({ refPath: m[2].trim(), stataCommand: m[1].toLowerCase() });
        }
      }

      for (const { refPath, stataCommand } of refs) {
        if (!refPath || checkedOnLine.has(refPath)) continue;
        checkedOnLine.add(refPath);
        if (
          URL_SCHEME_RE.test(refPath) ||
          INTERPOLATED_PATH_RE.test(refPath) ||
          ABSOLUTE_PATH_PREFIX_RE.test(refPath)
        ) {
          continue;
        }
        if (!hasLocalReferenceOnDisk(projectDir, refPath, ext, stataCommand)) {
          findings.push(
            makeFinding(
              relPath,
              line,
              "missing_local_reference",
              "defect",
              "P1",
              `Referenced local path "${refPath}" does not exist under the project root.`,
              "Ensure the referenced file exists relative to the project root, commit/archive the input, or record an unavailable-input blocker.",
            ),
          );
        }
      }
    }

    // 6. network_fetch_in_script (P2, normalization)
    if (NETWORK_FETCH_PATTERNS.some((re) => re.test(code))) {
      findings.push(
        makeFinding(
          relPath,
          line,
          "network_fetch_in_script",
          "normalization",
          "P2",
          `Network fetch call detected on line ${line}; analysis scripts should run offline.`,
          "Pre-download external files into a versioned local data directory and read them locally so reproduction works offline.",
        ),
      );
    }

    // 7. inline_package_install (P2, normalization)
    if (INLINE_INSTALL_PATTERNS.some((re) => re.test(code))) {
      findings.push(
        makeFinding(
          relPath,
          line,
          "inline_package_install",
          "normalization",
          "P2",
          `Inline package installation detected on line ${line}.`,
          "Move package installation out of analysis scripts into an environment lockfile or setup manifest (e.g., renv.lock, requirements.txt, Project.toml).",
        ),
      );
    }
  }

  // Emit file-level unseeded_rng (P1, defect), skipping pure function-only helper modules sourced by seeded callers
  if (firstStochasticLine !== null && !hasSeed && !isPureHelperModule(codeLines, ext)) {
    const cleanMatch = firstStochasticMatch.endsWith("(") ? `${firstStochasticMatch})` : firstStochasticMatch;
    findings.push(
      makeFinding(
        relPath,
        firstStochasticLine,
        "unseeded_rng",
        "defect",
        "P1",
        `Stochastic call (${cleanMatch}) found without an explicit RNG seed in ${relPath}.`,
        "Set an explicit fixed seed before stochastic calls (e.g., set.seed(), np.random.default_rng(), random.seed(), set seed, or Random.seed!).",
      ),
    );
  }

  // Stata-specific rules
  if (ext === ".do") {
    // 3. stata_unstable_sort (P1, defect)
    for (const stmt of stataLogicalStatements) {
      if (STATA_SORT_RE.test(stmt.text) && !STATA_STABLE_OPT_RE.test(stmt.text)) {
        findings.push(
          makeFinding(
            relPath,
            stmt.line,
            "stata_unstable_sort",
            "defect",
            "P1",
            `Stata 'sort' without ', stable' option on line ${stmt.line} can break ties non-deterministically.`,
            "Add ', stable' to the Stata sort command (e.g., 'sort id year, stable').",
          ),
        );
      }
    }

    // 4. stata_missing_version (P2, normalization)
    if (!hasStataVersion) {
      findings.push(
        makeFinding(
          relPath,
          1,
          "stata_missing_version",
          "normalization",
          "P2",
          `Stata script ${relPath} is missing a 'version <num>' declaration.`,
          "Add an explicit Stata version header (e.g., 'version 18.0') at the top of the .do file.",
        ),
      );
    }
  }

  findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return findings;
}

/**
 * Scan all existing supported scripts in relPaths under projectDir.
 */
export async function scanProjectPreflight(projectDir, relPaths) {
  const rootDir = resolve(projectDir);
  const scannedFiles = [];
  const findings = [];
  const seen = new Set();

  for (const rel of relPaths || []) {
    if (!rel || seen.has(rel)) continue;
    seen.add(rel);
    if (!isSupportedScript(rel)) continue;

    const abs = resolve(rootDir, rel);
    if (!existsSync(abs)) continue;
    const info = await stat(abs);
    if (!info.isFile()) continue;

    const content = await readFile(abs, "utf8");
    scannedFiles.push(rel);
    findings.push(...scanScriptPreflight(rel, content, { projectDir: rootDir }));
  }

  const summary = {
    total: findings.length,
    defects: 0,
    normalizations: 0,
    p0: 0,
    p1: 0,
    p2: 0,
    p3: 0,
  };

  for (const f of findings) {
    if (f.category === "defect") summary.defects++;
    else if (f.category === "normalization") summary.normalizations++;

    if (f.severity === "P0") summary.p0++;
    else if (f.severity === "P1") summary.p1++;
    else if (f.severity === "P2") summary.p2++;
    else if (f.severity === "P3") summary.p3++;
  }

  return { scannedFiles, findings, summary };
}

/**
 * Construct a clean, deterministic environment for rehearsal runs.
 */
export function buildCleanRehearsalEnv(baseEnv = process.env) {
  const env = { ...(baseEnv || {}) };
  for (const key of STRIPPED_REHEARSAL_ENV_KEYS) {
    delete env[key];
  }
  env.TZ = "UTC";
  env.LC_ALL = "C";
  env.LANG = "C";
  env.PYTHONHASHSEED = "0";
  return env;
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
