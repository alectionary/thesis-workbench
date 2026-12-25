#!/usr/bin/env node
import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const REPO_ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const ROOTS = ["bin", "src", "scripts", "tests"];
const CONCURRENCY = 8;

async function collectMjsFiles(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectMjsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".mjs")) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  const files = [];
  for (const rel of ROOTS) {
    await collectMjsFiles(join(REPO_ROOT, rel), files);
  }
  if (files.length === 0) {
    console.error("No .mjs files found to check.");
    process.exit(1);
  }

  const failures = [];
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      const file = files[cursor++];
      try {
        await execFileAsync(process.execPath, ["--check", file]);
      } catch (err) {
        const rel = relative(REPO_ROOT, file).split("\\").join("/");
        const detail = String(err?.stderr || err?.message || err).trim();
        failures.push(`${rel}: ${detail}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, () => worker()));

  if (failures.length > 0) {
    console.error(`Syntax check failed on ${failures.length}/${files.length} file(s):\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`Syntax check passed (${files.length} ESM files).`);
}

main();
