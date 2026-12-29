// @tier ADAPTER-SEAM
// @module src/pubbug-adapter.mjs
import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { isPubBugTarget } from "../helpers/sut-target.mjs";
import { PubBugAdapter, resolvePubBugInvocation } from "../helpers/sut-workflow.mjs";
import { withTempDir, writeExecutableScript, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

const SUBPROCESS_SEAM_SKIP = isPubBugTarget()
  ? "Subprocess PubBugAdapter seam is collapsed into InProcessPubBugEngineAdapter under SUT_TARGET=pubbug"
  : false;

test("resolvePubBugInvocation enforces precedence and wraps .mjs scripts vs native binaries", { skip: SUBPROCESS_SEAM_SKIP }, async () => {
  await withTempDir("thesis-wb-resolve-", async (dir) => {
    const explicitMjs = join(dir, "explicit", "bin", "pubbug.mjs");
    const envBin = join(dir, "envbin", "pubbug-native");
    const siblingProd = join(dir, "pubbug", "bin", "pubbug.mjs");
    const siblingDnncha = join(dir, "dnncha-pubbug", "bin", "pubbug.mjs");

    writeFixtureFiles(dir, {
      "explicit/bin/pubbug.mjs": "console.log('ok');\n",
      "pubbug/bin/pubbug.mjs": "console.log('ok');\n",
      "dnncha-pubbug/bin/pubbug.mjs": "console.log('ok');\n",
    });
    writeExecutableScript(envBin, "#!/bin/sh\necho ok\n");

    // 1. Explicit configuredBin beats env & siblings
    const r1 = resolvePubBugInvocation(explicitMjs, {
      env: { PUBBUG_BIN: envBin },
      parentDir: dir,
      cwd: join(dir, "empty-cwd"),
    });
    assert.equal(r1.command, process.execPath);
    assert.deepEqual(r1.baseArgs, [explicitMjs]);

    // 2. env.PUBBUG_BIN beats siblings; native binary uses direct command
    const r2 = resolvePubBugInvocation("auto", {
      env: { PUBBUG_BIN: envBin },
      parentDir: dir,
      cwd: join(dir, "empty-cwd"),
    });
    assert.equal(r2.command, envBin);
    assert.deepEqual(r2.baseArgs, []);

    // 3. Sibling pubbug/ beats dnncha-pubbug/
    const r3 = resolvePubBugInvocation("auto", {
      env: {},
      parentDir: dir,
      cwd: join(dir, "empty-cwd"),
    });
    assert.equal(r3.resolvedPath, siblingProd);

    // 4. When no candidate exists, falls back to "pubbug" on PATH
    const isolatedRoot = join(dir, "isolated", "workspace");
    const r4 = resolvePubBugInvocation("auto", {
      env: {},
      parentDir: isolatedRoot,
      cwd: join(isolatedRoot, "nested"),
    });
    assert.equal(r4.command, "pubbug");
    assert.deepEqual(r4.baseArgs, []);
    assert.equal(r4.rootDir, null);
    assert.notEqual(r3.resolvedPath, siblingDnncha);
  });
});

test("PubBugAdapter strips remote API env vars, enforces PUBBUG_OFFLINE_ONLY=1, and handles exit codes 0/1/2", { skip: SUBPROCESS_SEAM_SKIP }, async () => {
  const prevPubbugApi = process.env.PUBBUG_API_URL;
  const prevPapercveApi = process.env.PAPERCVE_API_URL;

  await withTempDir("thesis-wb-adapter-seam-", async (dir) => {
    const mockPubbug = join(dir, "bin", "pubbug.mjs");
    writeFixtureFiles(dir, {
      "bin/pubbug.mjs": [
        "const args = process.argv.slice(2);",
        "const envEcho = {",
        "  PUBBUG_API_URL: process.env.PUBBUG_API_URL ?? null,",
        "  PAPERCVE_API_URL: process.env.PAPERCVE_API_URL ?? null,",
        "  PUBBUG_OFFLINE_ONLY: process.env.PUBBUG_OFFLINE_ONLY ?? null,",
        "};",
        'if (args[0] === "version") {',
        '  console.log(JSON.stringify({ name: "pubbug", pubbugVersion: "1.2.3", engineHash: "abcdef0123456789", schemaVersion: 1, capabilities: ["verify", "dissertation", "lean-audit", "pdf-links"], envEcho }));',
        "  process.exit(0);",
        "}",
        'if (args[0] === "dissertation" && args[1] === "audit") {',
        "  console.log(JSON.stringify({ envEcho, args, totals: { totalFlags: 1 }, chapters: [] }));",
        "  process.exit(2);",
        "}",
        'if (args[0] === "dissertation" && args[1] === "validate") {',
        "  console.log(JSON.stringify({ valid: true, args, envEcho }));",
        "  process.exit(0);",
        "}",
        'if (args[0] === "dissertation" && args[1] === "lean-audit") {',
        "  console.log(JSON.stringify({ clean: false, args, findings: [] }));",
        '  process.exit(args.includes("--strict") ? 2 : 0);',
        "}",
        'if (args[0] === "dissertation" && args[1] === "pdf-links") {',
        "  console.log(JSON.stringify({ clean: false, args, findings: [] }));",
        '  process.exit(args.includes("--strict") ? 2 : 0);',
        "}",
        'if (args[0] === "dissertation" && args[1] === "fail") {',
        '  console.error("fatal boom");',
        "  process.exit(1);",
        "}",
        'if (args[0] === "verify") {',
        '  if (args[1].endsWith("nonjson.txt")) { console.error("verify crashed"); process.exit(1); }',
        '  console.log(JSON.stringify({ schema: "pubbug.preflight.v1", status: "needs_review", flagged: 1, findings: [{ kind: "statcheck" }], envEcho }));',
        "  process.exit(1);",
        "}",
        'if (args[0] === "hang") {',
        "  setTimeout(() => {}, 10000);",
        "}",
      ].join("\n"),
    });

    try {
      process.env.PUBBUG_API_URL = "https://remote-should-be-stripped.example";
      process.env.PAPERCVE_API_URL = "https://legacy-should-be-stripped.example";

      const adapter = new PubBugAdapter({ pubbugBin: mockPubbug });

      // 1. getEngineInfo memoizes and enforces offline env
      const info1 = await adapter.getEngineInfo();
      const info2 = await adapter.getEngineInfo();
      assert.equal(info1, info2, "getEngineInfo should memoize");
      assert.equal(info1.envEcho.PUBBUG_API_URL, null);
      assert.equal(info1.envEcho.PAPERCVE_API_URL, null);
      assert.equal(info1.envEcho.PUBBUG_OFFLINE_ONLY, "1");

      // 2. Exit code 2 resolves cleanly on dissertationAudit and forwards --chapters & --plan
      const auditRes = await adapter.dissertationAudit(join(dir, "doc.md"), {
        chapterIds: ["ch-1", "ch-2"],
        planPath: join(dir, "plan.json"),
      });
      assert.equal(auditRes.exitCode, 2);
      assert.equal(auditRes.report.envEcho.PUBBUG_API_URL, null);
      assert.equal(auditRes.report.envEcho.PUBBUG_OFFLINE_ONLY, "1");
      assert.ok(auditRes.report.args.includes("--chapters"));
      assert.ok(auditRes.report.args.includes("ch-1,ch-2"));
      assert.ok(auditRes.report.args.includes("--plan"));

      // 2b. validateCoverage, leanAudit, and pdfLinksAudit forward all CLI flags and handle exit code 2
      const valRes = await adapter.validateCoverage(join(dir, "inv.json"), {
        planPath: join(dir, "plan.json"),
        disagreementsPath: join(dir, "dis.json"),
        availabilityPath: join(dir, "avail.json"),
        mode: "author_draft",
      });
      assert.equal(valRes.exitCode, 0);
      for (const flag of ["--plan", "--disagreements", "--availability", "--mode", "author_draft"]) {
        assert.ok(valRes.validation.args.includes(flag), `Missing forwarded flag ${flag}`);
      }

      const leanRes = await adapter.leanAudit(join(dir, "proofs"), {
        inventoryPath: join(dir, "inv.json"),
        strict: true,
      });
      assert.equal(leanRes.exitCode, 2);
      assert.ok(leanRes.report.args.includes("--inventory"));
      assert.ok(leanRes.report.args.includes("--strict"));

      const pdfRes = await adapter.pdfLinksAudit(join(dir, "draft.pdf"), { strict: true });
      assert.equal(pdfRes.exitCode, 2);
      assert.ok(pdfRes.report.args.includes("--strict"));

      // 3. Exit code 1 throws with exitCode/stderr on runDissertationBin
      await assert.rejects(
        () => adapter.runDissertationBin(["fail"], { allowExitCode2: true }),
        (err) => err.exitCode === 1 && /fatal boom/.test(err.stderr),
      );

      // 4. verifyPath resolves JSON stdout on exit 1 and rejects on non-JSON failure
      const verRes = await adapter.verifyPath(join(dir, "flagged.md"));
      assert.equal(verRes.exitCode, 1);
      assert.equal(verRes.report.flagged, 1);
      assert.equal(verRes.report.envEcho.PUBBUG_API_URL, null);
      assert.equal(verRes.report.envEcho.PUBBUG_OFFLINE_ONLY, "1");

      await assert.rejects(
        () => adapter.verifyPath(join(dir, "nonjson.txt")),
        /PubBug verify failed/i,
      );

      // 5. Timeout aborts hung subprocess
      const fastTimeout = new PubBugAdapter({ pubbugBin: mockPubbug, timeoutMs: 80 });
      await assert.rejects(() => fastTimeout.runCli(["hang"]));
    } finally {
      if (prevPubbugApi === undefined) delete process.env.PUBBUG_API_URL;
      else process.env.PUBBUG_API_URL = prevPubbugApi;
      if (prevPapercveApi === undefined) delete process.env.PAPERCVE_API_URL;
      else process.env.PAPERCVE_API_URL = prevPapercveApi;
    }
  });
});

test("PubBugAdapter falls back to legacy engineInfo and bin/dissertation.mjs when version --json fails", { skip: SUBPROCESS_SEAM_SKIP }, async () => {
  await withTempDir("thesis-wb-adapter-legacy-", async (dir) => {
    const mockPubbug = join(dir, "bin", "pubbug.mjs");
    writeFixtureFiles(dir, {
      "bin/pubbug.mjs": "process.exit(1);\n",
      "bin/dissertation.mjs": [
        "const args = process.argv.slice(2);",
        "const envEcho = {",
        "  PUBBUG_API_URL: process.env.PUBBUG_API_URL ?? null,",
        "  PUBBUG_OFFLINE_ONLY: process.env.PUBBUG_OFFLINE_ONLY ?? null,",
        "};",
        'if (args[0] === "audit") { console.log(JSON.stringify({ legacyDiss: true, totals: { totalFlags: 1 }, chapters: [] })); process.exit(2); }',
        'if (args[0] === "fail") { console.error("legacy boom"); process.exit(1); }',
        "console.log(JSON.stringify({ legacyDiss: true, envEcho, items: [] }));",
      ].join("\n"),
    });

    const adapter = new PubBugAdapter({ pubbugBin: mockPubbug });
    const info = await adapter.getEngineInfo();
    assert.equal(info.pubbugVersion, "legacy");
    assert.equal(info.engineHash, "legacy-local");
    assert.equal(info.schemaVersion, 0);

    const inv = await adapter.dissertationInventory(join(dir, "thesis.md"));
    assert.equal(inv.legacyDiss, true);
    assert.equal(inv.envEcho.PUBBUG_API_URL, null);
    assert.equal(inv.envEcho.PUBBUG_OFFLINE_ONLY, "1");

    // Legacy bin/dissertation.mjs allows exit code 2 on audit and throws on exit code 1
    const legacyAudit = await adapter.dissertationAudit(join(dir, "thesis.md"));
    assert.equal(legacyAudit.exitCode, 2);
    assert.equal(legacyAudit.report.legacyDiss, true);

    await assert.rejects(
      () => adapter.runDissertationBin(["fail"], { allowExitCode2: true }),
      /legacy boom/i,
    );
  });
});
