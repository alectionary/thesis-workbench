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
const childEnv = { ...process.env };
for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i];
  if (arg === "--require-live") {
    childEnv.PUBBUG_REQUIRE_LIVE = "1";
  } else if (arg.startsWith("--sut=")) {
    childEnv.SUT_TARGET = arg.slice("--sut=".length);
  } else if (arg === "--sut" && i + 1 < rawArgs.length) {
    childEnv.SUT_TARGET = rawArgs[++i];
  } else if (arg.startsWith("--pubbug-root=")) {
    childEnv.PUBBUG_ROOT = arg.slice("--pubbug-root=".length);
  } else if (arg === "--pubbug-root" && i + 1 < rawArgs.length) {
    childEnv.PUBBUG_ROOT = rawArgs[++i];
  } else if (arg.startsWith("-")) {
    flags.push(arg);
  } else {
    targets.push(arg);
  }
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
  env: childEnv,
});

if (res.error) {
  console.error(res.error.message);
  process.exit(1);
}
process.exit(res.status ?? 1);
