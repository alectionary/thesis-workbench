// @tier STANDALONE-HOST
// @module src/server.mjs
import assert from "node:assert/strict";
import { existsSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createWorkbenchHandler, startUiServer } from "../helpers/sut-host.mjs";
import {
  BUNDLE_SCHEMA,
  initProject,
  loadManifest,
  saveManifest,
  STATE_DIRNAME,
} from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { createWorkbenchDriver, prefixRoutes, ROUTES } from "../helpers/workbench-driver.mjs";
import { buildSyntheticDocx, buildSyntheticPdf, withTempDir, writeExecutableScript, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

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

    const drv = createWorkbenchDriver(handler, {
      defaultHeaders: { host: "127.0.0.1:4321" },
    });

    // 1. UI root + no-project state fallback + hub listing
    const uiRes = await drv.getUi();
    assert.equal(uiRes.statusCode, 200);
    assert.match(uiRes.headers["Content-Type"], /text\/html/);
    assert.match(uiRes.body, /<!doctype html>|<html/i);

    const noProjState = await drv.getState();
    assert.equal(noProjState.statusCode, 200);
    assert.equal(noProjState.json().noProject, true);

    const openMissing = await drv.openHubProject(join(wsDir, "nope"));
    assert.equal(openMissing.statusCode, 404);

    // 2. URL import (422 browser fallback + 200 PDF import)
    const cfRes = await drv.importHubUrl("https://example.edu/blocked-cf.pdf");
    assert.equal(cfRes.statusCode, 422);
    assert.equal(cfRes.json().needsBrowserDownload, true);

    const impRes = await drv.importHubUrl("https://example.edu/good.pdf");
    assert.equal(impRes.statusCode, 200, impRes.body);
    assert.equal(impRes.json().ok, true);

    // 3. Upload a draft chapter & open it
    const upRes = await drv.uploadToHub(
      Buffer.from("# Chapter 1: Results\n\nTable 1.1: Summary\n50 of 100 (50.0%) passed.\n", "utf8"),
      { filename: "draft-ch1.md", title: "Draft Study" },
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
    assert.equal((await drv.getAsset("evidence/chart.png")).headers["Content-Type"], "image/png");
    assert.equal((await drv.getAsset("../secret.png")).statusCode, 403);
    assert.equal((await drv.getAsset("outputs/bin.dat")).statusCode, 400);
    assert.equal((await drv.getAsset("evidence/missing.png")).statusCode, 404);

    const csvPrev = await drv.getPreview("outputs/table.csv");
    assert.equal(csvPrev.statusCode, 200);
    assert.equal(csvPrev.json().kind, "table");
    assert.equal(csvPrev.json().rows[0][0], "Row, 1");
    assert.equal(csvPrev.json().rows[0][1], 'Quoted "val"\nline2');

    const tsvPrev = await drv.getPreview("outputs/tab.tsv");
    assert.equal(tsvPrev.json().headers[1], "v");

    const hugePrev = await drv.getPreview("outputs/huge.txt");
    assert.equal(hugePrev.json().truncated, true);
    assert.equal(hugePrev.json().content.length, 64_000);

    const pdfPrev = await drv.getPreview("outputs/doc.pdf");
    assert.equal(pdfPrev.json().kind, "pdf");
    assert.equal((await drv.getPreview("../escape.txt")).statusCode, 403);
    assert.equal((await drv.getPreview("outputs/bin.dat")).statusCode, 400);
    assert.equal((await drv.getPreview("outputs/nope.csv")).statusCode, 404);

    // 5. Check, verify-chapter, disagreements, blockers, preflight, dossier, exports
    assert.equal((await drv.check({ useCache: false })).statusCode, 200);
    assert.equal((await drv.verifyChapter({})).statusCode, 400);
    assert.equal((await drv.verifyChapter({ chapterId: chId })).statusCode, 200);

    const dis1 = await drv.saveDisagreement({
      id: "d1",
      chapter: chId,
      reported: "0.05",
      computed: "0.06",
      status: "open",
    });
    assert.equal(dis1.statusCode, 200);
    const disUpdate = await drv.saveDisagreement({
      id: "d1",
      status: "explained",
      resolution: "Updated",
    });
    assert.equal(disUpdate.json().disagreements[0].status, "explained");

    assert.equal((await drv.saveBlocker({ id: "b1", chapter: chId })).statusCode, 200);
    const metaRes = await drv.saveMetadata({
      doi: "https://digital.library.unt.edu/ark:/67531/metadc984216/",
    });
    assert.equal(metaRes.statusCode, 200);
    assert.equal(metaRes.json().doi, "10.12794/metadc984216");
    const handoffRes = await drv.pubbugHandoff({ disagreementId: "d1" });
    assert.equal(handoffRes.statusCode, 200);
    assert.equal(handoffRes.json().eligible, true);
    assert.equal(handoffRes.json().doi, "10.12794/metadc984216");
    assert.ok(handoffRes.json().url.startsWith("https://pubbug.org/"));
    assert.equal((await drv.getPreflight()).statusCode, 200);
    assert.match((await drv.getDossier()).json().markdown, /Dissertation Verification/);

    for (const fmt of ["markdown", "codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const exp = await drv.exportArtifact(fmt);
      assert.equal(exp.statusCode, 200, `Export format ${fmt} failed`);
    }
    const rawHtml = await drv.exportArtifact("codecheck-html", { raw: true });
    assert.match(rawHtml.headers["Content-Type"], /text\/html/);
    assert.equal((await drv.exportArtifact("bogus")).statusCode, 400);

    // 6. Job approval gates + execution
    assert.equal((await drv.runJob({ jobId: "sim-1", approve: false })).statusCode, 400);
    assert.equal((await drv.runJob({ jobId: "sim-1", approve: true })).statusCode, 200);
    assert.equal((await drv.rehearseJob({ jobId: "sim-1", approve: false })).statusCode, 400);
    assert.equal((await drv.rehearseJob({ jobId: "sim-1", approve: true })).json().rehearsal.deterministic, true);

    // 7. Unknown route -> 404; single-project delete + clear-cache; delete all local projects
    assert.equal((await drv.request("GET", "/api/does-not-exist")).statusCode, 404);
    const clearCacheRes = await drv.clearCache();
    assert.equal(clearCacheRes.statusCode, 200);
    assert.equal(clearCacheRes.json().ok, true);

    const openValid = await drv.openHubProject(activeDir);
    assert.equal(openValid.statusCode, 200);
    assert.equal(openValid.json().activeDir, activeDir);

    const singleDel = await drv.deleteHubProject({ dir: activeDir });
    assert.equal(singleDel.statusCode, 200);
    assert.equal(existsSync(activeDir), false);

    // After deleting the active project, clear-cache reports 400 (no active project)
    const noActiveClear = await drv.clearCache();
    assert.equal(noActiveClear.statusCode, 400);

    // Oversized JSON body (> 1 MB) fails cleanly with 500
    const oversized = await drv.requestRaw("POST", drv.routes.hubOpen, Buffer.alloc(1024 * 1024 + 16, 0x20));
    assert.equal(oversized.statusCode, 500);
    assert.match(oversized.json().error, /too large/i);

    const clearAll = await drv.deleteHubProject({ all: true });
    assert.equal(clearAll.statusCode, 200);
    assert.ok(clearAll.json().deletedCount >= 1);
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

    const drv = createWorkbenchDriver(handler, {
      defaultHeaders: { host: "127.0.0.1:4321" },
    });

    // 1. Crashed running state recovers to "interrupted"
    const recovered = await drv.getAiRunStatus();
    assert.equal(recovered.json().run.state, "interrupted");

    // 2. AI settings write strictly to isolated settingsPath
    const beforeAi = await drv.getAiStatus();
    assert.equal(beforeAi.json().configured, false);

    const saveAi = await drv.saveAiSettings({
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

    const afterBadInbox = await drv.getAiRunStatus();
    assert.equal(afterBadInbox.json().run.state, "error");
    assert.equal(existsSync(badInboxFile), false);

    // 4. Prompt, Apply, Client-Prompt, Happy-Path Inbox Auto-Sync, Async /api/ai/run + Cancel + Dismiss
    const promptRes = await drv.getAiPrompt({ task: "triage-h1", agentMode: "local_agent" });
    assert.equal(promptRes.statusCode, 200);
    assert.ok(promptRes.json().prompt.includes(BUNDLE_SCHEMA));

    const applyRes = await drv.applyAi({
      bundle: {
        schema: BUNDLE_SCHEMA,
        summary: "Direct apply test",
        files: [{ path: "simulation/direct.R", content: "set.seed(1)\n" }],
      },
    });
    assert.equal(applyRes.statusCode, 200, applyRes.body);
    assert.ok(existsSync(join(dir, "simulation", "direct.R")));

    const cpRes = await drv.getAiClientPrompt();
    assert.equal(cpRes.statusCode, 200);
    writeFileSync(
      join(cpRes.json().inboxDir, "good-bundle.json"),
      JSON.stringify({
        schema: BUNDLE_SCHEMA,
        summary: "Inbox auto-synced bundle",
        files: [{ path: "simulation/from_inbox.R", content: "set.seed(2)\n" }],
      }),
      "utf8",
    );
    const inboxDone = await drv.getAiRunStatus();
    assert.equal(inboxDone.json().run.state, "done");
    assert.ok(existsSync(join(dir, "simulation", "from_inbox.R")));

    const dismissRes = await drv.dismissAiRun();
    assert.equal(dismissRes.statusCode, 200);
    assert.equal(dismissRes.json().run, null);

    // Async AI run + concurrent alreadyRunning guard + cancel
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
    const cancelDrv = createWorkbenchDriver(cancelHandler);
    const runStart = await cancelDrv.startAiRun({
      backend: "gemini_api",
      label: "Mock Gemini",
    });
    assert.equal(runStart.statusCode, 200);
    assert.equal(runStart.json().run.state, "running");

    const runDup = await cancelDrv.startAiRun({
      backend: "gemini_api",
    });
    assert.equal(runDup.json().alreadyRunning, true);

    const cancelRes = await cancelDrv.cancelAiRun();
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
      await new Promise((r) => setTimeout(r, 10));
    }

    // Last-output endpoint returns applied summary, and synthesizes fallback when ai-last-output.md is absent
    const lastOut = await drv.getAiLastOutput();
    assert.equal(lastOut.statusCode, 200);
    assert.equal(lastOut.json().exists, true);
    assert.match(lastOut.json().content, /Inbox auto-synced bundle/);

    // 4b. Async /api/ai/run happy-path completion (done) and failure path (error) + synthesized last-output fallback
    const asyncDoneHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        schema: BUNDLE_SCHEMA,
                        summary: "Async run completed cleanly",
                        disagreements: [
                          {
                            id: "dis-async-1",
                            exhibit: "Table 1.1",
                            reported: "0.05",
                            computed: "0.051",
                            status: "open",
                            resolution: "Pending check",
                          },
                        ],
                        blockers: [
                          {
                            id: "blk-async-1",
                            kind: "engine_fallback",
                            source_path: "Mplus",
                            decision: { by: "ai-harness", summary: "Use lavaan" },
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      }),
    });
    const asyncDoneDrv = createWorkbenchDriver(asyncDoneHandler);
    const startDone = await asyncDoneDrv.startAiRun({ backend: "gemini_api", label: "Mock Done" });
    assert.equal(startDone.statusCode, 200);
    let doneStatus = null;
    for (let i = 0; i < 40; i++) {
      doneStatus = (await asyncDoneDrv.getAiRunStatus()).json();
      if (!doneStatus.running) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(doneStatus.run.state, "done");
    assert.match(doneStatus.run.summary, /Async run completed cleanly/);

    // Remove ai-last-output.md to exercise synthesized fallback from manifest.ai_history + ai-run.json
    const { unlinkSync } = await import("node:fs");
    unlinkSync(join(dir, STATE_DIRNAME, "ai-last-output.md"));
    const synthOut = await asyncDoneDrv.getAiLastOutput();
    assert.equal(synthOut.statusCode, 200);
    assert.equal(synthOut.json().exists, true);
    assert.match(synthOut.json().content, /AI-Added Findings & Disagreements/);
    assert.match(synthOut.json().content, /Blocker Decisions/);
    assert.match(synthOut.json().content, /Run Activity Log/);

    // Async /api/ai/run error path transitions run.state to "error"
    const asyncErrHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        async json() {
          return { error: { message: "Upstream model unavailable" } };
        },
      }),
    });
    const asyncErrDrv = createWorkbenchDriver(asyncErrHandler);
    await asyncErrDrv.startAiRun({ backend: "gemini_api", label: "Mock Err" });
    let errStatus = null;
    for (let i = 0; i < 40; i++) {
      errStatus = (await asyncErrDrv.getAiRunStatus()).json();
      if (!errStatus.running) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(errStatus.run.state, "error");
    assert.match(errStatus.run.error, /Upstream model unavailable/);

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
        const resp = await fetch(`${live.url}${drv.routes.state}`);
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

    // 6. Phase 4 migration simulation: mounting handler at /workspace/api with prefixRoutes, injected uiHtmlPath/examplesDir, and X-PubBug headers
    let observedHeaders = null;
    const customUiPath = join(dir, "custom-studio-shell.html");
    writeFileSync(customUiPath, "<!doctype html><html><body>Injected Studio Shell</body></html>", "utf8");
    const basePrefixedHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      examplesDir: null,
      uiHtmlPath: customUiPath,
      settingsPath,
      apiPrefix: "/workspace/api",
      csrfToken: "test-csrf-token",
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    const prefixedHandler = async (req, res) => {
      observedHeaders = req.headers;
      return basePrefixedHandler(req, res);
    };
    const studioDrv = createWorkbenchDriver(prefixedHandler, {
      routes: prefixRoutes("/workspace/api"),
      defaultHeaders: {
        host: "127.0.0.1:3976",
        origin: "http://127.0.0.1:3976",
        "x-pubbug": "test-csrf-token",
      },
    });
    writeFixtureFiles(dir, { "outputs/relocated.pdf": buildSyntheticPdf([{ lines: ["Relocated"] }]) });
    const relocatedUi = await studioDrv.getUi();
    assert.equal(relocatedUi.statusCode, 200);
    assert.match(relocatedUi.body, /Injected Studio Shell/);
    const relocatedHub = await studioDrv.listHubProjects();
    assert.equal(relocatedHub.statusCode, 200);
    assert.equal(relocatedHub.json().projects.some((p) => p.kind === "example"), false);
    const relocatedState = await studioDrv.getState();
    assert.equal(relocatedState.statusCode, 200);
    assert.equal(observedHeaders["x-pubbug"], "test-csrf-token");
    assert.equal(observedHeaders.origin, "http://127.0.0.1:3976");
    const relocatedPdfPrev = await studioDrv.getPreview("outputs/relocated.pdf");
    assert.equal(relocatedPdfPrev.statusCode, 200);
    assert.ok(relocatedPdfPrev.json().assetUrl.startsWith("/workspace/api/asset?path="));
    // Unmounted base ROUTES.state returns 404 when mounted under /workspace/api
    assert.equal((await studioDrv.request("GET", ROUTES.state)).statusCode, 404);
  });
});

test("GET /api/page-preview enforces path/type/page validation, caches 2x PNG renders, and returns 501 when no renderer is available", async () => {
  await withTempDir("thesis-wb-page-prev-", async (dir) => {
    const settingsPath = join(dir, ".test-settings.json");
    const adapter = new FakePubBugAdapter();
    const twoPagePdf = buildSyntheticPdf([
      { lines: ["Chapter 1: Printed Page 1", "Table 1.1 Mean = 4.20"] },
      { lines: ["Chapter 2: Printed Page 2", "Table 2.1 Mean = 3.85"] },
    ]);
    writeFixtureFiles(dir, {
      "chapters/thesis.pdf": twoPagePdf,
      "chapters/not-a-pdf.txt": "plain text",
      "chapters/fake.pdf": "this is not really a pdf",
    });
    await initProject(dir, { adapter });

    const handler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    const drv = createWorkbenchDriver(handler, {
      defaultHeaders: { host: "127.0.0.1:4321" },
    });

    // 1. Validation & path-traversal rejection
    assert.equal((await drv.getPagePreview("", 1)).statusCode, 400);
    assert.equal((await drv.getPagePreview("../secret.pdf", 1)).statusCode, 403);
    assert.equal((await drv.getPagePreview("chapters/../../etc/passwd.pdf", 1)).statusCode, 403);
    assert.equal((await drv.getPagePreview("chapters/not-a-pdf.txt", 1)).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/fake.pdf", 1)).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/thesis.pdf", 0)).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/thesis.pdf", -2)).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/thesis.pdf", "1.5")).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/thesis.pdf", "abc")).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/thesis.pdf", "")).statusCode, 400);
    assert.equal((await drv.getPagePreview("chapters/missing.pdf", 1)).statusCode, 404);

    // 2. Real PNG rendering (or clean 501 if running on a minimal headless CI host without pdftoppm/gs/PDFKit)
    const p1Res = await drv.getPagePreview("chapters/thesis.pdf", 1);
    if (p1Res.statusCode === 200) {
      assert.equal(p1Res.headers["Content-Type"], "image/png");
      assert.equal(p1Res.headers["X-Page-Preview-Cache"], "miss");
      assert.ok(p1Res.rawBody.length > 100, "Expected non-trivial rendered PNG image");
      assert.deepEqual(
        [...p1Res.rawBody.subarray(0, 4)],
        [0x89, 0x50, 0x4e, 0x47],
        "Rendered page preview must start with PNG magic bytes",
      );

      // Second request hits disk cache under .thesis-workbench/cache/page-previews/<hash>-p1.png
      const { readdirSync } = await import("node:fs");
      const cacheFiles = readdirSync(join(dir, STATE_DIRNAME, "cache", "page-previews"));
      assert.ok(
        cacheFiles.some((f) => /^[a-f0-9]{16}-p1\.png$/.test(f)),
        `Expected cached PNG in page-previews/, got: ${cacheFiles.join(", ")}`,
      );
      const p1Cached = await drv.getPagePreview("chapters/thesis.pdf", 1);
      assert.equal(p1Cached.statusCode, 200);
      assert.equal(p1Cached.headers["X-Page-Preview-Cache"], "hit");
      assert.equal(p1Cached.rawBody.length, p1Res.rawBody.length);

      // Page 2 renders distinctly
      const p2Res = await drv.getPagePreview("chapters/thesis.pdf", 2);
      assert.equal(p2Res.statusCode, 200);
      assert.deepEqual([...p2Res.rawBody.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

      // Out-of-range page rejected with 400
      const p99Res = await drv.getPagePreview("chapters/thesis.pdf", 99);
      assert.equal(p99Res.statusCode, 400);
      assert.match(p99Res.json().error, /page 99/i);
    } else {
      assert.equal(p1Res.statusCode, 501);
      assert.equal(p1Res.json().code, "pdf_renderer_unavailable");
    }

    // 3. Explicit no-renderer host simulation always returns clean JSON 501
    const noRendererHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      pdfRendererOptions: { searchPath: "", disableMacPdfKit: true },
    });
    const noRendererDrv = createWorkbenchDriver(noRendererHandler, {
      defaultHeaders: { host: "127.0.0.1:4321" },
    });
    // Use a fresh PDF so it doesn't hit the cache created above
    writeFixtureFiles(dir, {
      "chapters/fresh-for-501.pdf": buildSyntheticPdf([{ lines: ["Page 1 only"] }]),
    });
    const unavailRes = await noRendererDrv.getPagePreview("chapters/fresh-for-501.pdf", 1);
    assert.equal(unavailRes.statusCode, 501);
    assert.equal(unavailRes.json().code, "pdf_renderer_unavailable");
    assert.match(unavailRes.json().error, /PDF renderer/i);
  });
});

test("ad hoc student/professor draft upload evaluates locally without a DOI and never forces PubBug submission", async () => {
  await withTempDir("thesis-wb-adhoc-nodoi-http-", async (dir) => {
    const workspaceDir = join(dir, "workspace");
    const settingsPath = join(dir, ".test-settings.json");
    const adapter = new FakePubBugAdapter();

    const handler = createWorkbenchHandler(null, {
      adapter,
      workspaceDir,
      settingsPath,
      startOnHub: true,
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    const drv = createWorkbenchDriver(handler);

    // 1. Ad hoc drag-and-drop upload of an unpublished draft PDF (no DOI, no prior thesis.yaml)
    const draftPdf = buildSyntheticPdf([
      { lines: ["Chapter 1: Pre-Submission Draft", "Reported 12 of 24 (50.0%) participants."] },
    ]);
    const uploaded = await drv.uploadToHub(draftPdf, {
      filename: "unpublished-student-draft.pdf",
      title: "Pre-Submission Student Draft",
    });
    assert.equal(uploaded.statusCode, 200, uploaded.body);
    assert.equal(uploaded.json().ok, true);

    // 2. Active project defaults to private offline author_draft with no DOI
    const state = (await drv.getState()).json();
    assert.equal(state.manifest.mode, "author_draft");
    assert.equal(state.manifest.engine.allow_network, false);
    assert.ok(!state.manifest.doi);

    // 3. Local checks, committee dossier, and printable certificate succeed with zero DOI or submission
    const checkRes = await drv.check({ useCache: false });
    assert.equal(checkRes.statusCode, 200);
    const dossierRes = await drv.getDossier();
    assert.equal(dossierRes.statusCode, 200);
    assert.ok(dossierRes.json().markdown.length > 50);
    const certRes = await drv.exportArtifact("codecheck-html");
    assert.equal(certRes.statusCode, 200);
    assert.match(certRes.json().content, /<!DOCTYPE html>/i);

    // 4. Attempting PubBug handoff without a DOI is cleanly rejected (opt-in only for DOI-bearing works)
    const handoffRes = await drv.pubbugHandoff({
      finding: { chapterId: "ch-1", detector: "statcheck", excerpt: "t(48) = 2.15, p = .037" },
    });
    assert.equal(handoffRes.statusCode, 400);
    assert.equal(handoffRes.json().eligible, false);

    // 5. Ad hoc Word (.docx) draft upload also evaluates locally with zero DOI
    const draftDocx = buildSyntheticDocx([
      "Chapter 1: Word Manuscript Draft",
      "Survey sample: 20 of 40 (50.0%) participants completed follow-up.",
    ]);
    const docxUpload = await drv.uploadToHub(draftDocx, {
      filename: "student-word-draft.docx",
      title: "Word Manuscript Draft",
    });
    assert.equal(docxUpload.statusCode, 200, docxUpload.body);
    assert.equal(docxUpload.json().ok, true);
    const docxState = (await drv.getState()).json();
    assert.equal(docxState.manifest.mode, "author_draft");
    assert.ok(!docxState.manifest.doi);
    assert.ok(docxState.manifest.chapters.length >= 1);
  });
});

test("loopback security enforces Host, Origin, Sec-Fetch-Site, and X-PubBug CSRF token while allowing native readiness polls", async () => {
  await withTempDir("thesis-wb-sec-", async (dir) => {
    const settingsPath = join(dir, ".test-settings.json");
    const adapter = new FakePubBugAdapter();
    writeFixtureFiles(dir, { "chapters/ch1.md": "# Chapter 1\n\nAll 5 of 10 (50.0%) passed.\n" });
    await initProject(dir, { adapter });

    const handler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      csrfToken: "fixed-test-csrf-token-1234",
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    assert.equal(handler.csrfToken, "fixed-test-csrf-token-1234");
    const drv = createWorkbenchDriver(handler);

    // 1. GET / injects <meta name="pubbug-csrf"> and X-Content-Type-Options: nosniff
    const uiRes = await drv.getUi();
    assert.equal(uiRes.statusCode, 200);
    assert.match(uiRes.body, /<meta name="pubbug-csrf" content="fixed-test-csrf-token-1234" \/>/);
    assert.equal(uiRes.headers["X-Content-Type-Options"], "nosniff");

    // 2. Native desktop launcher readiness poll (no Origin, loopback Host) succeeds with 200
    const pollRes = await drv.request("GET", ROUTES.hubProjects, undefined, {
      host: "127.0.0.1:4321",
      origin: null,
      "x-pubbug": null,
    });
    assert.equal(pollRes.statusCode, 200);

    // 3. DNS-rebinding / foreign Host header rejected with 403
    const badHost = await drv.request("GET", ROUTES.state, undefined, { host: "evil.example:4321" });
    assert.equal(badHost.statusCode, 403);
    assert.match(badHost.json().error, /Forbidden host/i);

    // 4. Foreign Origin rejected with 403
    const badOrigin = await drv.request("POST", ROUTES.check, {}, { origin: "https://evil.example" });
    assert.equal(badOrigin.statusCode, 403);
    assert.match(badOrigin.json().error, /cross-origin/i);

    // 5. Origin/Host port mismatch rejected with 403
    const mismatchOrigin = await drv.request("POST", ROUTES.check, {}, {
      host: "127.0.0.1:4321",
      origin: "http://127.0.0.1:9999",
    });
    assert.equal(mismatchOrigin.statusCode, 403);
    assert.match(mismatchOrigin.json().error, /Origin does not match Host/i);

    // 6. Cross-site Sec-Fetch-Site rejected with 403
    const crossSite = await drv.request("GET", ROUTES.state, undefined, {
      origin: null,
      "x-pubbug": null,
      "sec-fetch-site": "cross-site",
    });
    assert.equal(crossSite.statusCode, 403);
    assert.match(crossSite.json().error, /cross-site/i);

    // 7. POST missing or wrong X-PubBug CSRF token rejected with 403
    const noCsrfPost = await drv.request("POST", ROUTES.check, {}, { "x-pubbug": null });
    assert.equal(noCsrfPost.statusCode, 403);
    assert.match(noCsrfPost.json().error, /CSRF token/i);

    const wrongCsrfPost = await drv.request("POST", ROUTES.check, {}, { "x-pubbug": "wrong-token" });
    assert.equal(wrongCsrfPost.statusCode, 403);

    // 8. Browser-origin GET /api/* missing X-PubBug rejected with 403
    const noCsrfBrowserGet = await drv.request("GET", ROUTES.state, undefined, {
      origin: "http://127.0.0.1:4321",
      "x-pubbug": null,
    });
    assert.equal(noCsrfBrowserGet.statusCode, 403);
  });
});

test("GET /api/page-preview exercises mocked pdftoppm and gs renderer fallbacks and error branches", { skip: process.platform === "win32" }, async () => {
  await withTempDir("thesis-wb-mock-render-", async (dir) => {
    const settingsPath = join(dir, ".test-settings.json");
    const adapter = new FakePubBugAdapter();
    const validPngHex = "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de";
    const pdfA = buildSyntheticPdf([{ lines: ["PDF A page 1"] }]);
    const pdfB = buildSyntheticPdf([{ lines: ["PDF B page 1"] }]);
    const pdfC = buildSyntheticPdf([{ lines: ["PDF C page 1"] }]);
    writeFixtureFiles(dir, {
      "chapters/a.pdf": pdfA,
      "chapters/b.pdf": pdfB,
      "chapters/c.pdf": pdfC,
    });
    await initProject(dir, { adapter });

    // 1. Mock pdftoppm succeeds for page 1 and exits non-zero for page 9
    const binPpm = join(dir, "mock-bin-ppm");
    writeExecutableScript(
      join(binPpm, "pdftoppm"),
      `#!/bin/sh
page=""
prefix=""
while [ $# -gt 0 ]; do
  if [ "$1" = "-f" ]; then shift; page="$1"; fi
  prefix="$1"
  shift
done
if [ "$page" = "9" ]; then
  echo "invalid page" >&2
  exit 1
fi
node -e 'require("node:fs").writeFileSync(process.argv[1], Buffer.from("${validPngHex}", "hex"))' "$prefix.png"
`,
    );
    const ppmHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      pdfRendererOptions: { searchPath: binPpm, disableMacPdfKit: true },
    });
    const ppmDrv = createWorkbenchDriver(ppmHandler);
    const ppmOk = await ppmDrv.getPagePreview("chapters/a.pdf", 1);
    assert.equal(ppmOk.statusCode, 200, ppmOk.body);
    assert.equal(ppmOk.headers["Content-Type"], "image/png");
    assert.equal(ppmOk.headers["X-Page-Preview-Cache"], "miss");
    assert.deepEqual([...ppmOk.rawBody.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    const ppmOor = await ppmDrv.getPagePreview("chapters/a.pdf", 9);
    assert.equal(ppmOor.statusCode, 400);
    assert.equal(ppmOor.json().code, "page_out_of_range");

    // 2. Mock gs fallback when pdftoppm is absent
    const binGs = join(dir, "mock-bin-gs");
    writeExecutableScript(
      join(binGs, "gs"),
      `#!/bin/sh
out=""
for arg in "$@"; do
  case "$arg" in
    -sOutputFile=*) out="\${arg#-sOutputFile=}" ;;
  esac
done
node -e 'require("node:fs").writeFileSync(process.argv[1], Buffer.from("${validPngHex}", "hex"))' "$out"
`,
    );
    const gsHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      pdfRendererOptions: { searchPath: binGs, disableMacPdfKit: true },
    });
    const gsDrv = createWorkbenchDriver(gsHandler);
    const gsOk = await gsDrv.getPagePreview("chapters/b.pdf", 1);
    assert.equal(gsOk.statusCode, 200, gsOk.body);
    assert.equal(gsOk.headers["Content-Type"], "image/png");
    assert.equal(gsOk.headers["X-Page-Preview-Cache"], "miss");
    assert.deepEqual([...gsOk.rawBody.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

    // 3. Mock gs failing exits cleanly with 400 page_out_of_range
    const binGsFail = join(dir, "mock-bin-gs-fail");
    writeExecutableScript(join(binGsFail, "gs"), "#!/bin/sh\necho bad page >&2\nexit 1\n");
    const gsFailHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      pdfRendererOptions: { searchPath: binGsFail, disableMacPdfKit: true },
    });
    const gsFailDrv = createWorkbenchDriver(gsFailHandler);
    const gsFail = await gsFailDrv.getPagePreview("chapters/c.pdf", 1);
    assert.equal(gsFail.statusCode, 400);
    assert.equal(gsFail.json().code, "page_out_of_range");
  });
});

test("POST /api/pubbug/screen-references returns public citation IDs only and rejects projects without citation IDs", async () => {
  await withTempDir("thesis-wb-srv-screen-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    const settingsPath = join(dir, "settings.json");
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Unpublished Draft\n\nPrivate student notes without any DOIs.\n",
    });
    await initProject(dir, { adapter });

    const handler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: dir,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
    });
    const drv = createWorkbenchDriver(handler);

    // 1. No citation IDs -> clean 400
    const emptyRes = await drv.screenReferences();
    assert.equal(emptyRes.statusCode, 400);
    assert.equal(emptyRes.json().eligible, false);

    // 2. Adding a .bib file returns a /screen?ids=... URL with ONLY public identifiers
    writeFixtureFiles(dir, {
      "refs.bib": "@article{a, title={Private Note}, doi={10.1038/nature12373}}\n@article{b, note={PMID: 32511404}}\n",
    });
    const okRes = await drv.screenReferences();
    assert.equal(okRes.statusCode, 200, okRes.body);
    const body = okRes.json();
    assert.equal(body.eligible, true);
    assert.deepEqual(body.identifiers, ["10.1038/nature12373", "PMID:32511404"]);
    assert.ok(body.url.startsWith("https://pubbug.org/screen?ids="));
    assert.doesNotMatch(body.url, /Private|Unpublished/i);

    // 3. Invalid origin scheme is rejected with 400 on both /api/pubbug/screen-references and /api/pubbug/handoff
    const badScreenOrigin = await drv.screenReferences({ origin: "javascript:alert(1)" });
    assert.equal(badScreenOrigin.statusCode, 400);
    assert.equal(badScreenOrigin.json().eligible, false);

    const badHandoffOrigin = await drv.pubbugHandoff({
      doi: "10.12794/metadc1833419",
      finding: { chapterId: "ch1", page: 1, excerpt: "F(1, 437) = 4.14, p = .036" },
      origin: "javascript:alert(1)",
    });
    assert.equal(badHandoffOrigin.statusCode, 400);
    assert.equal(badHandoffOrigin.json().eligible, false);

    // 4. POST /api/hub/import-url forwards openAlexFallback and reports recoverySource
    const pdfBytes = buildSyntheticPdf([{ lines: ["Chapter 1: Server OA Recovery"] }]);
    const hubWs = join(dir, "hub-ws");
    const oaHandler = createWorkbenchHandler(dir, {
      adapter,
      workspaceDir: hubWs,
      settingsPath,
      aiRunnerOptions: { searchPath: "", env: {} },
      fetchImpl: async (url) => {
        const s = String(url);
        if (s.startsWith("https://publisher.example.org/")) {
          return { ok: false, status: 403, headers: new Headers() };
        }
        if (s.startsWith("https://api.openalex.org/works/")) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            async json() {
              return {
                title: "Server OA Thesis",
                best_oa_location: { pdf_url: "https://oa.example.org/server-oa.pdf" },
              };
            },
          };
        }
        return {
          ok: true,
          status: 200,
          url: s,
          headers: new Headers({ "content-type": "application/pdf" }),
          async arrayBuffer() {
            return pdfBytes;
          },
        };
      },
    });
    const oaDrv = createWorkbenchDriver(oaHandler);
    const savedOffline = process.env.PUBBUG_OFFLINE_ONLY;
    delete process.env.PUBBUG_OFFLINE_ONLY;
    try {
      const imported = await oaDrv.importHubUrl("https://publisher.example.org/doi/10.5555/server-oa.2026", {
        openAlexFallback: true,
      });
      assert.equal(imported.statusCode, 200, imported.body);
      const impJson = imported.json();
      assert.equal(impJson.recoverySource, "openalex_best_oa");
      assert.equal(impJson.pdfUrl, "https://oa.example.org/server-oa.pdf");
    } finally {
      if (savedOffline !== undefined) process.env.PUBBUG_OFFLINE_ONLY = savedOffline;
    }
  });
});
