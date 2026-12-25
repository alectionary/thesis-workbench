// @tier PORTABLE
// @module src/preflight.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildCleanRehearsalEnv,
  rehearseJobDeterminism,
  scanProjectPreflight,
  scanScriptPreflight,
} from "../../src/preflight.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function syntheticUnixPath(...segments) {
  return ["", ...segments].join("/");
}

test("scanScriptPreflight detects R defects, normalizations, missing refs, and ignores comments", () => {
  const dir = makeTempDir("thesis-wb-preflight-r-");
  try {
    fs.mkdirSync(path.join(dir, "data"), { recursive: true });
    fs.writeFileSync(path.join(dir, "data", "present.csv"), "x\n1\n", "utf8");

    const fakeUserPath = syntheticUnixPath("Users", "alice", "data.csv");
    const rScript = [
      `# ${fakeUserPath}`,
      "# install.packages('ggplot2')",
      "# set.seed(42)",
      `setwd("${syntheticUnixPath("opt", "thesis")}")`,
      `raw <- read.csv("${fakeUserPath}")`,
      'ok <- read.csv("data/present.csv")',
      'miss <- read.csv("data/missing.csv")',
      'web <- read.csv("https://example.org/data.csv")',
      'interp <- read.csv("${DATA_DIR}/file.csv")',
      'download.file("https://example.org/a.zip", "a.zip")',
      'install.packages("dplyr")',
      "draws <- rnorm(100)",
    ].join("\n");

    const findings = scanScriptPreflight("scripts/analysis.R", rScript, { projectDir: dir });
    const rules = findings.map((f) => f.rule);

    assert.equal(findings.filter((f) => f.rule === "hardcoded_absolute_path").length, 2);
    assert.ok(findings.every((f) => f.line >= 4), "Comment-only lines 1-3 must be ignored");
    assert.ok(rules.includes("unseeded_rng"), "Commented-out set.seed must not suppress unseeded_rng");
    assert.ok(rules.includes("missing_local_reference"));
    assert.equal(
      findings.filter((f) => f.rule === "missing_local_reference").length,
      1,
      "Only missing.csv should be flagged (present.csv, URL, interpolated, and absolute paths skipped)",
    );
    assert.ok(rules.includes("network_fetch_in_script"));
    assert.ok(rules.includes("inline_package_install"));

    for (const f of findings) {
      assert.equal(f.file, "scripts/analysis.R");
      assert.ok(Number.isInteger(f.line) && f.line > 0);
      assert.ok(f.category === "defect" || f.category === "normalization");
      assert.ok(["P0", "P1", "P2", "P3"].includes(f.severity));
      assert.ok(typeof f.message === "string" && f.message.length > 0);
      assert.ok(typeof f.losslessFixHint === "string" && f.losslessFixHint.length > 0);
    }

    const seededR = ["set.seed(2026)", "draws <- rnorm(100)"].join("\n");
    const seededFindings = scanScriptPreflight("scripts/seeded.R", seededR);
    assert.equal(seededFindings.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("scanScriptPreflight detects Python absolute paths, unseeded vs seeded RNG, and normalizations", () => {
  const dir = makeTempDir("thesis-wb-preflight-py-");
  try {
    const fakeHomePath = syntheticUnixPath("home", "bob", "dataset.csv");
    const pyUnseeded = [
      "# comment with D:/ignored/path.csv and pip install foo",
      "import numpy as np",
      "import requests",
      `p1 = "${fakeHomePath}"`,
      'p2 = "D:/project/raw.csv"',
      'df = pd.read_csv("data/absent.csv")',
      'resp = requests.get("https://example.org/api")',
      "# run pip install pandas",
      'os.system("pip install pandas")',
      "x = np.random.normal(size=10)",
    ].join("\n");

    const findings = scanScriptPreflight("scripts/model.py", pyUnseeded, { projectDir: dir });
    const byRule = new Map();
    for (const f of findings) {
      byRule.set(f.rule, (byRule.get(f.rule) || 0) + 1);
    }
    assert.equal(byRule.get("hardcoded_absolute_path"), 2);
    assert.equal(byRule.get("missing_local_reference"), 1);
    assert.equal(byRule.get("network_fetch_in_script"), 1);
    assert.equal(byRule.get("inline_package_install"), 1);
    assert.equal(byRule.get("unseeded_rng"), 1);

    const pySeeded = [
      "import numpy as np",
      "rng = np.random.default_rng(42)",
      "vals = rng.normal(size=10)",
    ].join("\n");
    assert.equal(scanScriptPreflight("scripts/clean.py", pySeeded).length, 0);

    const rHelper = [
      "draw_sizes <- function(J) {",
      "  round(20 + 2 * rnorm(J))",
      "}",
    ].join("\n");
    assert.equal(scanScriptPreflight("scripts/helper.R", rHelper, { projectDir: dir }).length, 0);

    const pyHelper = [
      "import numpy as np",
      "def sample_batch(n):",
      "    return np.random.normal(size=n)",
    ].join("\n");
    assert.equal(scanScriptPreflight("scripts/helper.py", pyHelper, { projectDir: dir }).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("scanScriptPreflight handles Stata sort vs sort, stable, version, comments, and local refs", () => {
  const dir = makeTempDir("thesis-wb-preflight-do-");
  try {
    fs.mkdirSync(path.join(dir, "data"), { recursive: true });
    fs.writeFileSync(path.join(dir, "data", "panel.dta"), "stub", "utf8");

    const badDo = [
      "* sort id",
      "/* block comment",
      "   sort id",
      "   ssc install estout",
      "*/",
      '// cd "/tmp/ignored"',
      'use "data/panel", clear',
      'do "scripts/missing_helper.do"',
      "sort id year",
      "sort id year, stable",
      "sort id ///",
      "  , stable",
      "gen u = runiform()",
      "ssc install reghdfe",
    ].join("\n");

    const findings = scanScriptPreflight("scripts/reg.do", badDo, { projectDir: dir });
    const rules = findings.map((f) => f.rule);

    assert.equal(
      findings.filter((f) => f.rule === "stata_unstable_sort").length,
      1,
      "Only the non-stable sort on line 9 should be flagged",
    );
    assert.equal(findings.find((f) => f.rule === "stata_unstable_sort").line, 9);
    assert.ok(rules.includes("stata_missing_version"));
    assert.ok(rules.includes("unseeded_rng"));
    assert.ok(rules.includes("inline_package_install"));
    assert.equal(
      findings.filter((f) => f.rule === "missing_local_reference").length,
      1,
      "data/panel resolves to data/panel.dta; only scripts/missing_helper.do is missing",
    );

    const goodDo = [
      "version 18.0",
      "set seed 12345",
      'use "data/panel.dta", clear',
      "sort id year, stable",
      "gen u = runiform()",
    ].join("\n");
    assert.equal(scanScriptPreflight("scripts/clean.do", goodDo, { projectDir: dir }).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("scanScriptPreflight supports JS, Julia nested comments, Mplus .inp and ignores unsupported extensions", () => {
  const jsFindings = scanScriptPreflight(
    "scripts/sim.mjs",
    ["// Math.random()", "/* Math.random() */", "const r = Math.random();"].join("\n"),
  );
  assert.equal(jsFindings.length, 1);
  assert.equal(jsFindings[0].rule, "unseeded_rng");
  assert.equal(jsFindings[0].line, 3);

  const inpFindings = scanScriptPreflight(
    "models/sem.inp",
    ['! DATA: FILE IS "C:\\ignored\\data.dat";', 'DATA: FILE IS "C:\\work\\data.dat";'].join("\n"),
  );
  assert.equal(inpFindings.length, 1);
  assert.equal(inpFindings[0].rule, "hardcoded_absolute_path");
  assert.equal(inpFindings[0].line, 2);

  const jlFindings = scanScriptPreflight(
    "scripts/est.jl",
    [
      "#= block comment #= nested Pkg.add(\"Ignored\") =# still comment =#",
      'Pkg.add("DataFrames")',
      "Random.seed!(42)",
    ].join("\n"),
  );
  assert.equal(jlFindings.length, 1);
  assert.equal(jlFindings[0].rule, "inline_package_install");
  assert.equal(jlFindings[0].line, 2);

  assert.deepEqual(scanScriptPreflight("chapters/ch1.tex", "setwd('/abs')"), []);
});

test("scanProjectPreflight aggregates scannedFiles and summary counters across scripts", async () => {
  const dir = makeTempDir("thesis-wb-preflight-proj-");
  try {
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "scripts", "a.R"),
      `x <- rnorm(10)\nsetwd("${syntheticUnixPath("Users", "tester", "proj")}")\n`,
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "scripts", "b.do"), "sort id\n", "utf8");
    fs.writeFileSync(path.join(dir, "notes.tex"), "Not a script", "utf8");

    const res = await scanProjectPreflight(dir, [
      "scripts/a.R",
      "scripts/b.do",
      "scripts/does-not-exist.py",
      "notes.tex",
    ]);

    assert.deepEqual(res.scannedFiles, ["scripts/a.R", "scripts/b.do"]);
    assert.equal(res.summary.total, res.findings.length);
    assert.equal(res.summary.p0, 1);
    assert.equal(res.summary.p1, 2);
    assert.equal(res.summary.p2, 1);
    assert.equal(res.summary.p3, 0);
    assert.equal(res.summary.defects, 3);
    assert.equal(res.summary.normalizations, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("buildCleanRehearsalEnv normalizes locale/TZ/Python hash seed and strips proxy/API vars", () => {
  const original = {
    PATH: "/usr/bin:/bin",
    TZ: "America/New_York",
    LC_ALL: "en_US.UTF-8",
    LANG: "en_US.UTF-8",
    PYTHONHASHSEED: "random",
    HTTP_PROXY: "http://proxy:8080",
    HTTPS_PROXY: "http://proxy:8080",
    ALL_PROXY: "socks5://proxy:1080",
    http_proxy: "http://proxy:8080",
    https_proxy: "http://proxy:8080",
    all_proxy: "socks5://proxy:1080",
    PUBBUG_API_URL: "https://example.org",
    PAPERCVE_API_URL: "https://example.org",
  };

  const clean = buildCleanRehearsalEnv(original);
  assert.equal(clean.TZ, "UTC");
  assert.equal(clean.LC_ALL, "C");
  assert.equal(clean.LANG, "C");
  assert.equal(clean.PYTHONHASHSEED, "0");
  assert.equal(clean.PATH, "/usr/bin:/bin");

  for (const key of [
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "http_proxy",
    "https_proxy",
    "all_proxy",
    "PUBBUG_API_URL",
    "PAPERCVE_API_URL",
  ]) {
    assert.equal(Object.hasOwn(clean, key), false, `${key} should be stripped`);
  }

  assert.equal(original.TZ, "America/New_York");
  assert.equal(original.HTTP_PROXY, "http://proxy:8080");
});

test("rehearseJobDeterminism refuses without approval or empty command and handles failing/missing outputs", async () => {
  const dir = makeTempDir("thesis-wb-rehearse-deny-");
  try {
    await assert.rejects(
      () =>
        rehearseJobDeterminism(dir, {
          id: "job-1",
          command: [process.execPath, "-e", "console.log('ok')"],
          outputs: ["out.csv"],
        }),
      /Refusing to rehearse job "job-1" without explicit approval/,
    );

    await assert.rejects(
      () => rehearseJobDeterminism(dir, { id: "job-empty", command: [], outputs: [] }, { approve: true }),
      /non-empty command array/i,
    );

    const noOutputs = await rehearseJobDeterminism(
      dir,
      { id: "job-no-out", command: [process.execPath, "-e", ""], outputs: [] },
      { approve: true },
    );
    assert.equal(noOutputs.deterministic, false);

    const missingOut = await rehearseJobDeterminism(
      dir,
      { id: "job-miss", command: [process.execPath, "-e", ""], outputs: ["never-written.csv"] },
      { approve: true },
    );
    assert.equal(missingOut.deterministic, false);
    assert.deepEqual(missingOut.run1.missingOutputs, ["never-written.csv"]);

    const failing = await rehearseJobDeterminism(
      dir,
      { id: "job-fail", command: [process.execPath, "-e", "process.exit(3)"], outputs: ["a.csv"] },
      { approve: true },
    );
    assert.equal(failing.deterministic, false);
    assert.equal(failing.run1.exitCode, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rehearseJobDeterminism passes on a deterministic Node script and applies clean env", async () => {
  const dir = makeTempDir("thesis-wb-rehearse-det-");
  try {
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(dir, "out"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "scripts", "deterministic.mjs"),
      [
        'import { writeFileSync } from "node:fs";',
        'const row = [process.env.TZ, process.env.LC_ALL, process.env.PYTHONHASHSEED, process.env.HTTP_PROXY || "none"].join(",");',
        'writeFileSync("out/table.csv", `tz,lc,pyhash,proxy\\n${row}\\n`, "utf8");',
      ].join("\n"),
      "utf8",
    );

    const res = await rehearseJobDeterminism(
      dir,
      {
        id: "det-job",
        chapter: "ch-2",
        command: [process.execPath, "scripts/deterministic.mjs"],
        outputs: ["out/table.csv"],
      },
      { approve: true },
    );

    assert.equal(res.jobId, "det-job");
    assert.equal(res.chapter, "ch-2");
    assert.equal(res.deterministic, true);
    assert.equal(res.run1.exitCode, 0);
    assert.equal(res.run2.exitCode, 0);
    assert.deepEqual(res.diffFiles, []);
    assert.deepEqual(res.run1.missingOutputs, []);
    assert.deepEqual(res.run2.missingOutputs, []);
    assert.equal(res.run1.combinedSha256, res.run2.combinedSha256);
    assert.deepEqual(res.envPolicy, {
      TZ: "UTC",
      LC_ALL: "C",
      LANG: "C",
      PYTHONHASHSEED: "0",
      networkProxiesStripped: true,
    });
    assert.ok(res.rehearsedAt);

    const written = fs.readFileSync(path.join(dir, "out", "table.csv"), "utf8");
    assert.ok(written.includes("UTC,C,0,none"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rehearseJobDeterminism catches non-determinism on a Node script writing Math.random() to CSV", async () => {
  const dir = makeTempDir("thesis-wb-rehearse-nondet-");
  try {
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(dir, "out"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "scripts", "nondet.mjs"),
      [
        'import { writeFileSync } from "node:fs";',
        'writeFileSync("out/random.csv", `val\\n${Math.random()}\\n${Math.random()}\\n`, "utf8");',
      ].join("\n"),
      "utf8",
    );

    const res = await rehearseJobDeterminism(
      dir,
      {
        id: "nondet-job",
        chapter: "ch-3",
        command: [process.execPath, "scripts/nondet.mjs"],
        outputs: ["out/random.csv"],
      },
      { approve: true },
    );

    assert.equal(res.jobId, "nondet-job");
    assert.equal(res.chapter, "ch-3");
    assert.equal(res.deterministic, false);
    assert.equal(res.run1.exitCode, 0);
    assert.equal(res.run2.exitCode, 0);
    assert.deepEqual(res.diffFiles, ["out/random.csv"]);
    assert.notEqual(res.run1.combinedSha256, res.run2.combinedSha256);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
