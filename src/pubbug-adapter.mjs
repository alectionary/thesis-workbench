import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function resolvePubBugInvocation(
  configuredBin = "auto",
  { env = process.env, parentDir = resolve(PACKAGE_ROOT, ".."), cwd = process.cwd() } = {},
) {
  const candidates = [];

  if (configuredBin && configuredBin !== "auto") {
    candidates.push(configuredBin);
  }
  if (env?.PUBBUG_BIN) {
    candidates.push(env.PUBBUG_BIN);
  }

  // Sibling local checkouts (prefer production dnncha/pubbug checkout first)
  candidates.push(
    join(parentDir, "pubbug", "bin", "pubbug.mjs"),
    join(parentDir, "dnncha-pubbug", "bin", "pubbug.mjs"),
    join(cwd, "..", "pubbug", "bin", "pubbug.mjs"),
    join(cwd, "..", "dnncha-pubbug", "bin", "pubbug.mjs"),
    join(parentDir, "alectionary-pubbug-fork-main", "bin", "pubbug.mjs"),
    join(parentDir, "alectionary-pubbug-engine-seam", "bin", "pubbug.mjs"),
    join(parentDir, "alectionary-pubbug-cli-mcp-wiring", "bin", "pubbug.mjs"),
    join(parentDir, "alectionary-pubbug", "bin", "pubbug.mjs"),
  );

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (existsSync(resolved)) {
      if (resolved.endsWith(".mjs") || resolved.endsWith(".js")) {
        return {
          command: process.execPath,
          baseArgs: [resolved],
          resolvedPath: resolved,
          rootDir: resolve(dirname(resolved), ".."),
        };
      }
      return {
        command: resolved,
        baseArgs: [],
        resolvedPath: resolved,
        rootDir: dirname(resolved),
      };
    }
  }

  // Fallback to `pubbug` on PATH
  return {
    command: "pubbug",
    baseArgs: [],
    resolvedPath: "pubbug",
    rootDir: null,
  };
}

function buildOfflineEnv() {
  // Hard privacy lock: strip remote PubBug API overrides so unpublished drafts never leave localhost.
  const env = { ...process.env };
  delete env.PUBBUG_API_URL;
  delete env.PAPERCVE_API_URL;
  env.PUBBUG_OFFLINE_ONLY = "1";
  return env;
}

export class PubBugAdapter {
  constructor(options = {}) {
    this.invocation = resolvePubBugInvocation(options.pubbugBin || "auto");
    this.timeoutMs = options.timeoutMs || 180_000;
    this._engineInfo = null;
  }

  async runCli(args, { allowExitCode2 = false } = {}) {
    const fullArgs = [...this.invocation.baseArgs, ...args];
    try {
      const { stdout, stderr } = await execFileAsync(this.invocation.command, fullArgs, {
        env: buildOfflineEnv(),
        timeout: this.timeoutMs,
        maxBuffer: 32 * 1024 * 1024,
      });
      return { exitCode: 0, stdout, stderr };
    } catch (error) {
      const exitCode = typeof error?.code === "number" ? error.code : 1;
      const stdout = typeof error?.stdout === "string" ? error.stdout : "";
      const stderr = typeof error?.stderr === "string" ? error.stderr : String(error?.message || error);
      if (allowExitCode2 && exitCode === 2) {
        return { exitCode: 2, stdout, stderr };
      }
      const err = new Error(
        `PubBug CLI failed (exit ${exitCode}) for "${args.join(" ")}": ${stderr.trim() || stdout.slice(0, 200)}`,
      );
      err.exitCode = exitCode;
      err.stdout = stdout;
      err.stderr = stderr;
      throw err;
    }
  }

  async runDissertationBin(args, { allowExitCode2 = false } = {}) {
    const info = await this.getEngineInfo();
    if (info.capabilities.includes("dissertation")) {
      return this.runCli(["dissertation", ...args], { allowExitCode2 });
    }
    if (this.invocation.rootDir) {
      const dissPath = join(this.invocation.rootDir, "bin", "dissertation.mjs");
      if (existsSync(dissPath)) {
        try {
          const { stdout, stderr } = await execFileAsync(process.execPath, [dissPath, ...args], {
            env: buildOfflineEnv(),
            timeout: this.timeoutMs,
            maxBuffer: 32 * 1024 * 1024,
          });
          return { exitCode: 0, stdout, stderr };
        } catch (error) {
          const exitCode = typeof error?.code === "number" ? error.code : 1;
          const stdout = typeof error?.stdout === "string" ? error.stdout : "";
          const stderr = typeof error?.stderr === "string" ? error.stderr : String(error?.message || error);
          if (allowExitCode2 && exitCode === 2) {
            return { exitCode: 2, stdout, stderr };
          }
          throw new Error(`PubBug dissertation CLI failed (exit ${exitCode}): ${stderr.trim()}`);
        }
      }
    }
    return this.runCli(["dissertation", ...args], { allowExitCode2 });
  }

  async getEngineInfo() {
    if (this._engineInfo) return this._engineInfo;
    try {
      const res = await this.runCli(["version", "--json"]);
      const parsed = JSON.parse(res.stdout);
      this._engineInfo = {
        ...parsed,
        resolvedPath: this.invocation.resolvedPath,
      };
      return this._engineInfo;
    } catch {
      this._engineInfo = {
        name: "pubbug",
        pubbugVersion: "legacy",
        engineHash: "legacy-local",
        schemaVersion: 0,
        capabilities: ["verify", "revision"],
        resolvedPath: this.invocation.resolvedPath,
      };
      return this._engineInfo;
    }
  }

  async dissertationInventory(filePath) {
    const res = await this.runDissertationBin(["inventory", resolve(filePath)]);
    return JSON.parse(res.stdout);
  }

  async dissertationAudit(filePath, { chapterIds, planPath } = {}) {
    const args = ["audit", resolve(filePath)];
    if (Array.isArray(chapterIds) && chapterIds.length > 0) {
      args.push("--chapters", chapterIds.join(","));
    }
    if (planPath) {
      args.push("--plan", resolve(planPath));
    }
    const res = await this.runDissertationBin(args, { allowExitCode2: true });
    return {
      exitCode: res.exitCode,
      report: JSON.parse(res.stdout),
    };
  }

  async verifyPath(targetPath) {
    // `pubbug verify <path> --ci` exits 1 when flags exist; capture JSON stdout cleanly.
    const fullArgs = [...this.invocation.baseArgs, "verify", resolve(targetPath), "--ci"];
    try {
      const { stdout, stderr } = await execFileAsync(this.invocation.command, fullArgs, {
        env: buildOfflineEnv(),
        timeout: this.timeoutMs,
        maxBuffer: 32 * 1024 * 1024,
      });
      return { exitCode: 0, report: JSON.parse(stdout), stderr };
    } catch (error) {
      const stdout = typeof error?.stdout === "string" ? error.stdout : "";
      if (stdout.trim().startsWith("{")) {
        return {
          exitCode: typeof error?.code === "number" ? error.code : 1,
          report: JSON.parse(stdout),
          stderr: typeof error?.stderr === "string" ? error.stderr : "",
        };
      }
      throw new Error(`PubBug verify failed: ${error?.stderr || error?.message || error}`);
    }
  }

  async validateCoverage(
    inventoryPath,
    { planPath, disagreementsPath, availabilityPath, mode } = {},
  ) {
    const args = ["validate"];
    if (inventoryPath) args.push(resolve(inventoryPath));
    if (planPath) args.push("--plan", resolve(planPath));
    if (disagreementsPath) args.push("--disagreements", resolve(disagreementsPath));
    if (availabilityPath) args.push("--availability", resolve(availabilityPath));
    if (mode) args.push("--mode", String(mode));
    const res = await this.runDissertationBin(args, { allowExitCode2: true });
    return {
      exitCode: res.exitCode,
      validation: JSON.parse(res.stdout),
    };
  }

  async leanAudit(leanDir, { inventoryPath, strict = false } = {}) {
    const args = ["lean-audit", resolve(leanDir)];
    if (inventoryPath) args.push("--inventory", resolve(inventoryPath));
    if (strict) args.push("--strict");
    const res = await this.runDissertationBin(args, { allowExitCode2: true });
    return { exitCode: res.exitCode, report: JSON.parse(res.stdout) };
  }

  async pdfLinksAudit(pdfPath, { strict = false } = {}) {
    const args = ["pdf-links", resolve(pdfPath)];
    if (strict) args.push("--strict");
    const res = await this.runDissertationBin(args, { allowExitCode2: true });
    return { exitCode: res.exitCode, report: JSON.parse(res.stdout) };
  }
}
