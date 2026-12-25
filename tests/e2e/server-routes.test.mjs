// @tier STANDALONE-HOST
// @module src/server.mjs
import assert from "node:assert/strict";
import { existsSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { initProject, loadManifest, saveManifest, STATE_DIRNAME } from "../../src/manifest.mjs";
import { createWorkbenchHandler, startUiServer } from "../../src/server.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { invokeHandler, invokeRawHandler } from "../helpers/http-harness.mjs";
import { buildSyntheticPdf, withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

test("server routes cover Hub, upload, URL import, asset/preview containment, verification, exports, and jobs", async () => {
  await withTempDir("thesis-wb-srv-ws-", async (wsDir) => {
    const settingsPath = join(wsDir, ".test-settings.json");
    const adapter = new FakePubBugAdapter();
    const pdfBytes = buildSyntheticPdf([{ lines: ["Chapter 1: Imported PDF"] }]);

    const handler = createWorkbenchHandler(null, {
      adapter,
      workspaceDir: wsDir,
      startOnHub: true,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      fetchImpl: async (url) => {
        if (String(url).includes("blocked-cf")) {
          return { ok: false, status: 403, headers: new Headers({ "cf-mitigated": "1" }) };
        }
        return {
          ok: true,
          status: 200,
          url: String(url),
          headers: new Headers({ "content-type": "application/pdf" }),
          async arrayBuffer() {
            return pdfBytes;
          },
        };
      },
    });

    // 1. UI root + no-project state fallback + hub listing
    const uiRes = await invokeHandler(handler, "GET", "/");
    assert.equal(uiRes.statusCode, 200);
    assert.match(uiRes.headers["Content-Type"], /text\/html/);
    assert.match(uiRes.body, /Thesis Workbench/);

    const noProjState = await invokeHandler(handler, "GET", "/api/state");
    assert.equal(noProjState.statusCode, 200);
    assert.equal(noProjState.json().noProject, true);

    const openMissing = await invokeHandler(handler, "POST", "/api/hub/open", { dir: join(wsDir, "nope") });
    assert.equal(openMissing.statusCode, 404);

    // 2. URL import (422 browser fallback + 200 PDF import)
    const cfRes = await invokeHandler(handler, "POST", "/api/hub/import-url", {
      url: "https://example.edu/blocked-cf.pdf",
    });
    assert.equal(cfRes.statusCode, 422);
    assert.equal(cfRes.json().needsBrowserDownload, true);

    const impRes = await invokeHandler(handler, "POST", "/api/hub/import-url", {
      url: "https://example.edu/good.pdf",
    });
    assert.equal(impRes.statusCode, 200, impRes.body);
    assert.equal(impRes.json().ok, true);

    // 3. Upload a draft chapter & open it
    const upRes = await invokeRawHandler(
      handler,
      "POST",
      "/api/hub/upload",
      Buffer.from("# Chapter 1: Results\n\nTable 1.1: Summary\n50 of 100 (50.0%) passed.\n", "utf8"),
      { "x-filename": encodeURIComponent("draft-ch1.md"), "x-title": encodeURIComponent("Draft Study") },
    );
    assert.equal(upRes.statusCode, 200, upRes.body);
    const activeDir = upRes.json().activeDir;

    // Seed project files for asset/preview/job tests
    const bigText = "A".repeat(70_000);
    writeFixtureFiles(activeDir, {
      "evidence/chart.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      "outputs/table.csv": 'label,note\n"Row, 1","Quoted ""val""\nline2"\n',
      "outputs/tab.tsv": "k\tv\n1\t2\n",
      "outputs/huge.txt": bigText,
      "outputs/doc.pdf": pdfBytes,
      "outputs/bin.dat": Buffer.from([0, 1, 2]),
      "code/sim.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/table.csv", "label,note\\n1,ok\\n");\n',
    });

    const { manifest } = await loadManifest(activeDir);
    const chId = manifest.chapters[0].id;
    manifest.jobs.push({
      id: "sim-1",
      chapter: chId,
      runtime: "local_shell",
      command: [process.execPath, "code/sim.mjs"],
      inputs: ["code/sim.mjs"],
      outputs: ["outputs/table.csv"],
    });
    await saveManifest(activeDir, manifest);

    // 4. Asset & Preview endpoints + traversal/type guards
    assert.equal((await invokeHandler(handler, "GET", "/api/asset?path=evidence/chart.png")).headers["Content-Type"], "image/png");
    assert.equal((await invokeHandler(handler, "GET", "/api/asset?path=../secret.png")).statusCode, 403);
    assert.equal((await invokeHandler(handler, "GET", "/api/asset?path=outputs/bin.dat")).statusCode, 400);
    assert.equal((await invokeHandler(handler, "GET", "/api/asset?path=evidence/missing.png")).statusCode, 404);

    const csvPrev = await invokeHandler(handler, "GET", "/api/preview?path=outputs/table.csv");
    assert.equal(csvPrev.statusCode, 200);
    assert.equal(csvPrev.json().kind, "table");
    assert.equal(csvPrev.json().rows[0][0], "Row, 1");
    assert.equal(csvPrev.json().rows[0][1], 'Quoted "val"\nline2');

    const tsvPrev = await invokeHandler(handler, "GET", "/api/preview?path=outputs/tab.tsv");
    assert.equal(tsvPrev.json().headers[1], "v");

    const hugePrev = await invokeHandler(handler, "GET", "/api/preview?path=outputs/huge.txt");
    assert.equal(hugePrev.json().truncated, true);
    assert.equal(hugePrev.json().content.length, 64_000);

    const pdfPrev = await invokeHandler(handler, "GET", "/api/preview?path=outputs/doc.pdf");
    assert.equal(pdfPrev.json().kind, "pdf");
    assert.equal((await invokeHandler(handler, "GET", "/api/preview?path=../escape.txt")).statusCode, 403);
    assert.equal((await invokeHandler(handler, "GET", "/api/preview?path=outputs/bin.dat")).statusCode, 400);
    assert.equal((await invokeHandler(handler, "GET", "/api/preview?path=outputs/nope.csv")).statusCode, 404);

    // 5. Check, verify-chapter, disagreements, blockers, preflight, dossier, exports
    assert.equal((await invokeHandler(handler, "POST", "/api/check", { useCache: false })).statusCode, 200);
    assert.equal((await invokeHandler(handler, "POST", "/api/verify-chapter", {})).statusCode, 400);
    assert.equal((await invokeHandler(handler, "POST", "/api/verify-chapter", { chapterId: chId })).statusCode, 200);

    const dis1 = await invokeHandler(handler, "POST", "/api/disagreements", {
      id: "d1",
      chapter: chId,
      reported: "0.05",
      computed: "0.06",
      status: "open",
    });
    assert.equal(dis1.statusCode, 200);
    const disUpdate = await invokeHandler(handler, "POST", "/api/disagreements", {
      id: "d1",
      status: "explained",
      resolution: "Updated",
    });
    assert.equal(disUpdate.json().disagreements[0].status, "explained");

    assert.equal((await invokeHandler(handler, "POST", "/api/blockers", { id: "b1", chapter: chId })).statusCode, 200);
    assert.equal((await invokeHandler(handler, "GET", "/api/preflight")).statusCode, 200);
    assert.match((await invokeHandler(handler, "GET", "/api/dossier")).json().markdown, /Dissertation Verification/);

    for (const fmt of ["markdown", "codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const exp = await invokeHandler(handler, "GET", `/api/export?format=${fmt}`);
      assert.equal(exp.statusCode, 200, `Export format ${fmt} failed`);
    }
    const rawHtml = await invokeHandler(handler, "GET", "/api/export?format=codecheck-html&raw=1");
    assert.match(rawHtml.headers["Content-Type"], /text\/html/);
    assert.equal((await invokeHandler(handler, "GET", "/api/export?format=bogus")).statusCode, 400);

    // 6. Job approval gates + execution
    assert.equal((await invokeHandler(handler, "POST", "/api/run-job", { jobId: "sim-1", approve: false })).statusCode, 400);
    assert.equal((await invokeHandler(handler, "POST", "/api/run-job", { jobId: "sim-1", approve: true })).statusCode, 200);
    assert.equal((await invokeHandler(handler, "POST", "/api/rehearse-job", { jobId: "sim-1", approve: false })).statusCode, 400);
    assert.equal((await invokeHandler(handler, "POST", "/api/rehearse-job", { jobId: "sim-1", approve: true })).json().rehearsal.deterministic, true);

    // 7. Unknown route -> 404; delete all local projects
    assert.equal((await invokeHandler(handler, "GET", "/api/does-not-exist")).statusCode, 404);
    const clearAll = await invokeHandler(handler, "POST", "/api/hub/delete", { all: true });
    assert.equal(clearAll.statusCode, 200);
    assert.ok(clearAll.json().deletedCount >= 2);
  });
});

test("server AI routes isolate settingsPath, recover interrupted runs, quarantine broken inbox files, and bind 127.0.0.1", async () => {
  await withTempDir("thesis-wb-srv-ai-", async (dir) => {
    const settingsPath = join(dir, "isolated-settings.json");
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1\n\nAll 10 of 20 (50.0%) passed.\n",
    });
    await initProject(dir, { adapter });

    // Pre-populate a crashed "running" ai-run.json to test restart recovery
    writeFixtureFiles(dir, {
      [`${STATE_DIRNAME}/ai-run.json`]: JSON.stringify({
        id: "old-run",
        projectDir: dir,
        state: "running",
        startedAt: Date.now() - 10000,
      }),
    });

    const handler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
    });

    // 1. Crashed running state recovers to "interrupted"
    const recovered = await invokeHandler(handler, "GET", "/api/ai/run-status");
    assert.equal(recovered.json().run.state, "interrupted");

    // 2. AI settings write strictly to isolated settingsPath
    const beforeAi = await invokeHandler(handler, "GET", "/api/ai/status");
    assert.equal(beforeAi.json().configured, false);

    const saveAi = await invokeHandler(handler, "POST", "/api/ai/settings", {
      geminiApiKey: "isolated-test-key",
      geminiModel: "gemini-2.5-flash",
    });
    assert.equal(saveAi.statusCode, 200);
    assert.equal(saveAi.json().hasGeminiApiKey, true);
    assert.ok(existsSync(settingsPath));

    // 3. Corrupt inbox JSON older than 5s gets quarantined to processed/failed-*
    const inboxDir = join(dir, STATE_DIRNAME, "inbox");
    mkdirSync(inboxDir, { recursive: true });
    const badInboxFile = join(inboxDir, "broken.json");
    writeFileSync(badInboxFile, "{ not valid json", "utf8");
    const oldTime = new Date(Date.now() - 10_000);
    utimesSync(badInboxFile, oldTime, oldTime);

    const afterBadInbox = await invokeHandler(handler, "GET", "/api/ai/run-status");
    assert.equal(afterBadInbox.json().run.state, "error");
    assert.equal(existsSync(badInboxFile), false);

    // 4. Prompt, Apply, Client-Prompt, Happy-Path Inbox Auto-Sync, Async /api/ai/run + Cancel + Dismiss
    const promptRes = await invokeHandler(handler, "GET", "/api/ai/prompt?task=triage-h1&agentMode=local_agent");
    assert.equal(promptRes.statusCode, 200);
    assert.match(promptRes.json().prompt, /THESIS_WORKBENCH_BUNDLE_V1/);

    const applyRes = await invokeHandler(handler, "POST", "/api/ai/apply", {
      bundle: {
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "Direct apply test",
        files: [{ path: "simulation/direct.R", content: "set.seed(1)\n" }],
      },
    });
    assert.equal(applyRes.statusCode, 200, applyRes.body);
    assert.ok(existsSync(join(dir, "simulation", "direct.R")));

    const cpRes = await invokeHandler(handler, "GET", "/api/ai/client-prompt");
    assert.equal(cpRes.statusCode, 200);
    writeFileSync(
      join(cpRes.json().inboxDir, "good-bundle.json"),
      JSON.stringify({
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "Inbox auto-synced bundle",
        files: [{ path: "simulation/from_inbox.R", content: "set.seed(2)\n" }],
      }),
      "utf8",
    );
    const inboxDone = await invokeHandler(handler, "GET", "/api/ai/run-status");
    assert.equal(inboxDone.json().run.state, "done");
    assert.ok(existsSync(join(dir, "simulation", "from_inbox.R")));

    const dismissRes = await invokeHandler(handler, "POST", "/api/ai/dismiss");
    assert.equal(dismissRes.statusCode, 200);
    assert.equal(dismissRes.json().run, null);

    // Async /api/ai/run + concurrent alreadyRunning guard + /api/ai/cancel
    let resolvePending = null;
    const cancelHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      fetchImpl: () =>
        new Promise((res) => {
          resolvePending = res;
        }),
    });
    const runStart = await invokeHandler(cancelHandler, "POST", "/api/ai/run", {
      backend: "gemini_api",
      label: "Mock Gemini",
    });
    assert.equal(runStart.statusCode, 200);
    assert.equal(runStart.json().run.state, "running");

    const runDup = await invokeHandler(cancelHandler, "POST", "/api/ai/run", {
      backend: "gemini_api",
    });
    assert.equal(runDup.json().alreadyRunning, true);

    const cancelRes = await invokeHandler(cancelHandler, "POST", "/api/ai/cancel");
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(cancelRes.json().run.state, "cancelled");
    if (resolvePending) {
      resolvePending({
        ok: false,
        status: 500,
        async json() {
          return { error: { message: "cancelled" } };
        },
      });
    }

    // Last-output endpoint returns applied summary
    const lastOut = await invokeHandler(handler, "GET", "/api/ai/last-output");
    assert.equal(lastOut.statusCode, 200);
    assert.equal(lastOut.json().exists, true);
    assert.match(lastOut.json().content, /Inbox auto-synced bundle/);

    // 5. Real TCP loopback listen binds strictly to 127.0.0.1
    const live = await startUiServer(dir, {
      port: 0,
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    try {
      assert.equal(live.server.address().address, "127.0.0.1");
      assert.ok(live.port > 0);
      assert.equal(live.url, `http://127.0.0.1:${live.port}`);
      try {
        const resp = await fetch(`${live.url}/api/state`);
        assert.equal(resp.status, 200);
        const data = await resp.json();
        assert.equal(data.summary.totalChapters, 1);
      } catch (err) {
        // Sandboxed environments without loopback connect permission raise EPERM; server bind invariant above already passed.
        if (err?.cause?.code !== "EPERM" && err?.code !== "EPERM") throw err;
      }
    } finally {
      await new Promise((res) => live.server.close(res));
    }
  });
});
