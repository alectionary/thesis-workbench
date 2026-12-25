// @tier STANDALONE-HOST
// @module bin/thesis-workbench.mjs
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { runCli } from "../../bin/thesis-workbench.mjs";
import { loadManifest, saveManifest } from "../../src/manifest.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { REPO_ROOT } from "../helpers/pubbug-locator.mjs";
import { withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

const execFileAsync = promisify(execFile);
const CLI_PATH = join(REPO_ROOT, "bin", "thesis-workbench.mjs");

async function captureCli(argv, opts = {}) {
  const out = [];
  const err = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args) => out.push(args.join(" "));
  console.error = (...args) => err.push(args.join(" "));
  try {
    const code = await runCli(argv, opts);
    return { code, stdout: out.join("\n"), stderr: err.join("\n") };
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
}

test("CLI help, unknown command, and missing required arguments return expected exit codes", async () => {
  assert.equal((await captureCli([])).code, 0);
  assert.equal((await captureCli(["--help"])).code, 0);
  assert.equal((await captureCli(["-h"])).code, 0);

  const unknown = await captureCli(["does-not-exist"]);
  assert.equal(unknown.code, 1);
  assert.match(unknown.stderr, /Unknown command/);

  assert.equal((await captureCli(["verify-chapter"])).code, 1);
  assert.equal((await captureCli(["run"])).code, 1);
  assert.equal((await captureCli(["rehearse"])).code, 1);
  assert.equal((await captureCli(["apply"])).code, 1);
  assert.equal((await captureCli(["import-plan"])).code, 1);
});

test("CLI executes full workflow across init, status, check, verify-chapter, run, rehearse, preflight, apply, export, and import-plan", async () => {
  await withTempDir("thesis-wb-cli-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1: Clean\n\nAll 50 of 100 (50.0%) passed.\n",
      "chapters/ch2.md": "# Chapter 2: Flagged\n\nResult gave t(38) = 4.20, p = 0.45.\n",
      "code/det.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/t1.csv", "a\\n1\\n");\n',
      "code/nondet.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/rand.csv", String(Math.random()));\n',
      "code/bad.R": "x <- rnorm(10)\n",
      "outputs/t1.csv": "a\n1\n",
      "outputs/rand.csv": "0\n",
    });

    // 1. init
    const initRes = await captureCli(["init", dir, "--mode", "author_draft", "--json"], { adapter });
    assert.equal(initRes.code, 0);
    assert.equal(JSON.parse(initRes.stdout).manifest.chapters.length, 2);

    // Wire jobs & supplements
    const { manifest } = await loadManifest(dir);
    const ch1Id = manifest.chapters[0].id;
    manifest.chapters[0].supplements.push("code/bad.R");
    manifest.jobs.push(
      {
        id: "job-det",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "code/det.mjs"],
        inputs: ["code/det.mjs"],
        outputs: ["outputs/t1.csv"],
      },
      {
        id: "job-nondet",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "code/nondet.mjs"],
        inputs: ["code/nondet.mjs"],
        outputs: ["outputs/rand.csv"],
      },
      {
        id: "job-fail",
        chapter: ch1Id,
        runtime: "local_shell",
        command: [process.execPath, "-e", "process.exit(2)"],
        inputs: [],
        outputs: [],
      },
    );
    await saveManifest(dir, manifest);

    // 2. status (valid => 0)
    const stValid = await captureCli(["status", dir, "--json"]);
    assert.equal(stValid.code, 0);
    assert.equal(JSON.parse(stValid.stdout).validation.valid, true);

    // 3. check: clean single chapter => 0; full project with flagged ch2 => 2
    const chkClean = await captureCli(["check", ch1Id, "--dir", dir, "--json"], { adapter });
    assert.equal(chkClean.code, 0);
    const chkFlagged = await captureCli(["check", "--dir", dir, "--no-cache"], { adapter });
    assert.equal(chkFlagged.code, 2);

    // 4. verify-chapter => 0
    const ver = await captureCli(["verify-chapter", ch1Id, "--dir", dir, "--json"]);
    assert.equal(ver.code, 0);
    assert.equal(JSON.parse(ver.stdout).status, "verified");

    // 5. run: approved passing => 0; approved failing => 1
    assert.equal((await captureCli(["run", "job-det", "--dir", dir, "--approve", "--json"])).code, 0);
    assert.equal((await captureCli(["run", "job-fail", "--dir", dir, "--approve"])).code, 1);

    // 6. rehearse: deterministic => 0; non-deterministic => 2
    assert.equal((await captureCli(["rehearse", "job-det", "--dir", dir, "--approve", "--json"])).code, 0);
    assert.equal((await captureCli(["rehearse", "job-nondet", "--dir", dir, "--approve"])).code, 2);

    // 7. preflight: unseeded bad.R => exit 2
    const pf = await captureCli(["preflight", "--dir", dir, "--json"]);
    assert.equal(pf.code, 2);
    assert.ok(JSON.parse(pf.stdout).summary.defects >= 1);

    // 8. apply bundle => 0
    const bundlePath = join(dir, "bundle.json");
    writeFileSync(
      bundlePath,
      JSON.stringify({
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "CLI applied note",
        files: [{ path: "simulation/note.md", content: "# Note\n" }],
      }),
      "utf8",
    );
    const app = await captureCli(["apply", bundlePath, "--dir", dir, "--json"], { adapter });
    assert.equal(app.code, 0);
    assert.ok(existsSync(join(dir, "simulation", "note.md")));

    // 9. export all 4 formats => 0
    for (const fmt of ["markdown", "codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const exp = await captureCli(["export", "--dir", dir, "--format", fmt, "--json"]);
      assert.equal(exp.code, 0, `CLI export ${fmt} failed`);
      assert.ok(existsSync(JSON.parse(exp.stdout).outPath));
    }

    // 10. import-plan => 0 and invalid external_replication status => 2
    const planSrc = join(dir, "study-src");
    const planOut = join(dir, "study-out");
    writeFixtureFiles(planSrc, {
      "REPLICATION-PLAN.yaml": [
        "schema_version: 1",
        'dissertation: "CLI Plan Test"',
        "parts:",
        "  - id: p1",
        '    label: "Part 1"',
        "    status: planned",
      ].join("\n"),
    });
    const imp = await captureCli(["import-plan", planSrc, "--out", planOut, "--json"]);
    assert.equal(imp.code, 0);
    // Explicitly mark chapter planned in external_replication mode to assert status exit code 2
    const importedManifest = (await loadManifest(planOut)).manifest;
    importedManifest.chapters[0].status = "planned";
    await saveManifest(planOut, importedManifest);
    const badStatus = await captureCli(["status", planOut]);
    assert.equal(badStatus.code, 2, "external_replication with planned chapter must exit 2");
  });
});

test("CLI subprocess smoke check executes bin/thesis-workbench.mjs and enforces --approve lock", async () => {
  await withTempDir("thesis-wb-cli-proc-", async (dir) => {
    const help = await execFileAsync(process.execPath, [CLI_PATH, "--help"]);
    assert.match(help.stdout, /thesis-workbench/);

    writeFixtureFiles(dir, {
      "thesis.yaml": [
        "schema_version: 1",
        "mode: author_draft",
        'title: "Subprocess Test"',
        "chapters:",
        "  - id: ch-1",
        '    title: "Ch 1"',
        "    status: planned",
        "jobs:",
        "  - id: j1",
        "    chapter: ch-1",
        '    command: ["node", "-e", "console.log(1)"]',
      ].join("\n"),
    });

    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "run", "j1", "--dir", dir]),
      (err) => err.code === 1 && /without explicit approval/i.test(err.stderr),
    );
  });
});
