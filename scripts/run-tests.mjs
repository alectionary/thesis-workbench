#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

function collectTests(target, out) {
  const abs = resolve(target);
  const st = statSync(abs);
  if (st.isFile()) {
    out.push(abs);
    return;
  }
  if (!st.isDirectory()) return;
  const entries = readdirSync(abs, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const child = join(abs, entry.name);
    if (entry.isDirectory()) {
      collectTests(child, out);
    } else if (entry.isFile() && entry.name.endsWith(".test.mjs")) {
      out.push(child);
    }
  }
}

const rawArgs = process.argv.slice(2);
const flags = [];
const targets = [];
for (const arg of rawArgs) {
  if (arg.startsWith("-")) flags.push(arg);
  else targets.push(arg);
}

const roots = targets.length > 0 ? targets : ["tests/unit", "tests/contracts", "tests/adapters", "tests/e2e"];
const files = [];
for (const root of roots) {
  collectTests(root, files);
}

if (files.length === 0) {
  console.error(`No *.test.mjs files found under: ${roots.join(", ")}`);
  process.exit(1);
}

const res = spawnSync(process.execPath, ["--test", ...flags, ...files], {
  stdio: "inherit",
});

if (res.error) {
  console.error(res.error.message);
  process.exit(1);
}
process.exit(res.status ?? 1);
