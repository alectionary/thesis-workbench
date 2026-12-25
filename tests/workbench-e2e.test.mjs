import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { exportDossier } from "../src/dossier.mjs";
import { runAutonomousGeminiAnalysis } from "../src/ai-runner.mjs";
import { createProjectFromUrl, discoverPdfFromHtml } from "../src/hub.mjs";
import { importReplicationPlan, initProject, loadManifest, saveManifest } from "../src/manifest.mjs";
import {
  getProjectStatus,
  runChecks,
  runDeclaredJob,
  verifyChapter,
} from "../src/orchestrator.mjs";
import { PubBugAdapter } from "../src/pubbug-adapter.mjs";
import { createWorkbenchHandler } from "../src/server.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveTestPubBugBin() {
  const candidates = [
    process.env.PUBBUG_BIN,
    path.resolve(REPO_ROOT, "..", "pubbug", "bin", "pubbug.mjs"),
    path.resolve(REPO_ROOT, "..", "dnncha-pubbug", "bin", "pubbug.mjs"),
    path.resolve(REPO_ROOT, "..", "alectionary-pubbug-fork-main", "bin", "pubbug.mjs"),
    path.resolve(REPO_ROOT, "..", "alectionary-pubbug-engine-seam", "bin", "pubbug.mjs"),
    path.resolve(REPO_ROOT, "..", "alectionary-pubbug", "bin", "pubbug.mjs"),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const ENGINE_SEAM_PUBBUG = resolveTestPubBugBin();

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function invokeHandler(handler, method, urlPath, bodyObj) {
  const bodyStr = bodyObj !== undefined ? JSON.stringify(bodyObj) : "";
  const req = {
    method,
    url: urlPath,
    async *[Symbol.asyncIterator]() {
      if (bodyStr) yield Buffer.from(bodyStr, "utf8");
    },
  };
  let statusCode = 200;
  let headers = {};
  let payload = "";
  const res = {
    writeHead(code, hdrs) {
      statusCode = code;
      headers = hdrs || {};
    },
    end(chunk) {
      if (chunk) payload += String(chunk);
    },
  };
  await handler(req, res);
  return { statusCode, headers, body: payload };
}

test("end-to-end in-progress dissertation lifecycle via local PubBug engine seam", async () => {
  assert.ok(fs.existsSync(ENGINE_SEAM_PUBBUG), `Expected local PubBug CLI at ${ENGINE_SEAM_PUBBUG}`);
  const dir = makeTempDir("thesis-wb-e2e-");

  try {
    fs.mkdirSync(path.join(dir, "chapters"), { recursive: true });
    fs.mkdirSync(path.join(dir, "outputs"), { recursive: true });
    fs.mkdirSync(path.join(dir, "code"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "chapters", "ch1-methods.txt"),
      "Chapter 1: Methods\n\nWe enrolled N = 412 participants; 206 of 412 (50.0%) were in treatment.\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "chapters", "ch2-results.txt"),
      "Chapter 2: Results\n\nIn the subsample (N = 398), the primary test gave t(38) = 4.20, p = 0.45.\n",
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "outputs", "grid.csv"), "cond,rmsea\n1,0.041\n", "utf8");
    fs.writeFileSync(
      path.join(dir, "code", "update_output.mjs"),
      'import fs from "node:fs"; fs.writeFileSync("outputs/grid.csv", "cond,rmsea\\n1,0.048\\n");\n',
      "utf8",
    );

    const adapter = new PubBugAdapter({ pubbugBin: ENGINE_SEAM_PUBBUG });
    const initRes = await initProject(dir, {
      mode: "author_draft",
      pubbugBin: ENGINE_SEAM_PUBBUG,
      adapter,
    });
    assert.equal(initRes.manifest.chapters.length, 2);

    // Add a planned chapter, exhibit binding, compute job, and expected sample invariant
    const { manifest } = await loadManifest(dir);
    manifest.chapters[1].bindings.push({
      exhibit: "Table 2.1",
      produced_by_job: "sim-grid",
      output_files: ["outputs/grid.csv"],
      pinned_output_sha256: "",
    });
    manifest.chapters.push({
      id: "ch3-discussion",
      title: "Chapter 3: Discussion",
      status: "planned",
      sources: [],
      supplements: [],
      checks: ["inventory", "audit"],
      bindings: [],
      lean_dirs: [],
    });
    manifest.jobs.push({
      id: "sim-grid",
      chapter: manifest.chapters[1].id,
      runtime: "local_shell",
      command: [process.execPath, "code/update_output.mjs"],
      inputs: ["code/update_output.mjs"],
      outputs: ["outputs/grid.csv"],
      design_count: 10,
      run_count: 10,
      seeds_detected: false,
    });
    manifest.invariants.expected_samples.push({
      label: "Primary cohort",
      n: 412,
      chapters: [manifest.chapters[0].id, manifest.chapters[1].id],
    });
    await saveManifest(dir, manifest);

    // 1. Run full check: ch1 clean, ch2 catches Statcheck mismatch, ch3 skipped (planned), cross-chapter N-drift caught
    const firstRun = await runChecks(dir, { pubbugBin: ENGINE_SEAM_PUBBUG });
    assert.match(firstRun.engine.engineHash, /^[a-f0-9]{16}$/);
    const ch1Run = firstRun.chapters.find((c) => c.chapterId === manifest.chapters[0].id);
    const ch2Run = firstRun.chapters.find((c) => c.chapterId === manifest.chapters[1].id);
    const ch3Run = firstRun.chapters.find((c) => c.chapterId === "ch3-discussion");

    assert.equal(ch1Run.totalFlags, 0);
    assert.ok(ch2Run.totalFlags >= 1, "Chapter 2 should flag t(38)=4.20, p=0.45");
    assert.equal(ch3Run.skipped, true);
    assert.equal(firstRun.rollup.sampleAlerts.length, 1);
    assert.equal(firstRun.rollup.sampleAlerts[0].chapterId, manifest.chapters[1].id);

    // 2. Second run hits content-addressed cache
    const secondRun = await runChecks(dir, { pubbugBin: ENGINE_SEAM_PUBBUG });
    assert.equal(secondRun.chapters[0].cached, true);
    assert.equal(secondRun.chapters[1].cached, true);

    // 3. Verify Chapter 2 (pins grid.csv hash), then run job with --approve => flips Chapter 2 to stale
    const ver = await verifyChapter(dir, manifest.chapters[1].id);
    assert.equal(ver.status, "verified");
    assert.equal(ver.pinnedBindings, 1);

    await assert.rejects(
      () => runDeclaredJob(dir, "sim-grid", { approve: false }),
      /without explicit approval/i,
    );

    const jobLog = await runDeclaredJob(dir, "sim-grid", { approve: true });
    assert.equal(jobLog.exitCode, 0);
    assert.equal(jobLog.outputsChanged, true);
    assert.deepEqual(jobLog.staleChapters, [manifest.chapters[1].id]);

    const statusAfterJob = await getProjectStatus(dir);
    const ch2Status = statusAfterJob.chapters.find((c) => c.id === manifest.chapters[1].id);
    assert.equal(ch2Status.status, "stale");
    assert.equal(ch2Status.staleness.staleCount, 1);

    // 4. Export Committee Dossier
    const dossier = await exportDossier(dir, "VERIFICATION-APPENDIX.md");
    assert.ok(fs.existsSync(dossier.outPath));
    assert.match(dossier.markdown, /Dissertation Verification & Reproducibility Appendix/);
    assert.match(dossier.markdown, /Explicit Unchecked Scope & Limitations/);
    assert.match(dossier.markdown, /ch3-discussion/);

    // 5. Verify local UI HTTP handler endpoints
    const handler = createWorkbenchHandler(dir, { pubbugBin: ENGINE_SEAM_PUBBUG });
    const htmlRes = await invokeHandler(handler, "GET", "/");
    assert.equal(htmlRes.statusCode, 200);
    assert.match(htmlRes.body, /Thesis Workbench/);

    const stateRes = await invokeHandler(handler, "GET", "/api/state");
    assert.equal(stateRes.statusCode, 200);
    const stateJson = JSON.parse(stateRes.body);
    assert.equal(stateJson.summary.stale, 1);

    const disRes = await invokeHandler(handler, "POST", "/api/disagreements", {
      id: "dis-ch2-t",
      chapter: manifest.chapters[1].id,
      exhibit: "Inline prose",
      reported: "p = 0.45",
      computed: "p < 0.001",
      status: "fixed_in_prose",
      resolution: "Typo corrected to p < 0.001",
    });
    assert.equal(disRes.statusCode, 200);
    assert.equal(JSON.parse(disRes.body).disagreements.length, 1);

    const blkRes = await invokeHandler(handler, "POST", "/api/blockers", {
      chapter: manifest.chapters[1].id,
      kind: "engine_fallback",
      source_path: "Mplus 8.10",
      fallback: "R lavaan 0.6-19",
      sufficient_found: true,
      sufficient_what: "Table 2.1 covariance matrix + N=412",
      sufficient_ok: true,
      decision_summary: "Approved lavaan fallback for draft check",
    });
    assert.equal(blkRes.statusCode, 200);
    assert.equal(JSON.parse(blkRes.body).blockers.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("psychometric dissertation example runs clean E2E check against local PubBug", async () => {
  const srcExample = path.join(REPO_ROOT, "examples", "psychometric-dissertation");
  const dir = makeTempDir("thesis-wb-psych-demo-");
  try {
    fs.cpSync(srcExample, dir, { recursive: true });
    const report = await runChecks(dir, { pubbugBin: ENGINE_SEAM_PUBBUG, useCache: false });

    const ch1 = report.chapters.find((c) => c.chapterId === "ch1-introduction");
    const ch2 = report.chapters.find((c) => c.chapterId === "ch2-methods");
    const ch3 = report.chapters.find((c) => c.chapterId === "ch3-simulation");
    const ch4 = report.chapters.find((c) => c.chapterId === "ch4-discussion");

    assert.equal(ch1.totalFlags, 0);
    assert.equal(ch2.totalFlags, 0);
    assert.ok(ch3.totalFlags >= 2, "Chapter 3 should flag both Statcheck and percentage arithmetic slips");
    assert.equal(ch3.staleness.staleCount, 1, "Table 3.2 should surface as stale");
    assert.equal(ch4.skipped, true, "Planned Chapter 4 should be skipped cleanly");
    assert.equal(report.rollup.sampleAlerts.length, 1, "Cross-chapter N=398 vs N=412 drift should alert");
    assert.ok(report.rollup.seedsTotal >= 2, "R/Mplus PRNG seeds should be indexed");
    assert.ok(report.rollup.exhibitsTotal >= 2, "Tables 2.1 and 3.2 should be indexed");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Abbott (2010) external replication example validates strictly and runs cleanly via local PubBug", async () => {
  const srcExample = path.join(REPO_ROOT, "examples", "abbott-2010");
  const dir = makeTempDir("thesis-wb-abbott-");
  try {
    fs.cpSync(srcExample, dir, { recursive: true });
    const status = await getProjectStatus(dir);
    assert.equal(status.manifest.mode, "external_replication");
    assert.equal(status.validation.valid, true, status.validation.errors.join("; "));
    assert.ok(status.manifest.blockers.length >= 2);
    assert.ok(status.manifest.disagreements.length >= 3);

    const report = await runChecks(dir, { pubbugBin: ENGINE_SEAM_PUBBUG, useCache: false });
    assert.equal(report.chapters.length, 3);
    assert.equal(report.rollup.sampleAlerts.length, 0, "Table 3.2 N=296 invariant should hold across Ch. 3 & Ch. 4");
    const ch3 = report.chapters.find((c) => c.chapterId === "ch3-cfa-models");
    const pinnedBindings = ch3.staleness.bindings.filter((b) => b.pinned_output_sha256);
    assert.ok(pinnedBindings.length >= 3 && pinnedBindings.every((b) => b.state === "in_sync"), "Pinned Abbott 2010 CSVs should be in sync");

    // Verify local UI endpoints serve Abbot 2010 page crops & CSV previews while blocking traversal
    const handler = createWorkbenchHandler(dir, { pubbugBin: ENGINE_SEAM_PUBBUG });
    const imgRes = await invokeHandler(handler, "GET", "/api/asset?path=evidence/refined_fit.png");
    assert.equal(imgRes.statusCode, 200);
    assert.equal(imgRes.headers["Content-Type"], "image/png");

    const traversalRes = await invokeHandler(handler, "GET", "/api/asset?path=../package.json");
    assert.equal(traversalRes.statusCode, 403);

    const csvRes = await invokeHandler(handler, "GET", "/api/preview?path=outputs/satorra_printed.csv");
    assert.equal(csvRes.statusCode, 200);
    const csvJson = JSON.parse(csvRes.body);
    assert.equal(csvJson.kind, "table");
    assert.equal(csvJson.rows.length, 2);
    assert.equal(csvJson.headers[0], "contrast");

    const mdRes = await invokeHandler(handler, "GET", "/api/preview?path=chapters/ch3-measurement-models.md");
    assert.equal(mdRes.statusCode, 200);
    assert.equal(JSON.parse(mdRes.body).kind, "text");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("monolithic dissertation init + per-chapter --chapter filtering via PubBug engine seam", async () => {
  const dir = makeTempDir("thesis-wb-mono-");
  try {
    fs.writeFileSync(
      path.join(dir, "main.txt"),
      [
        "Chapter 1: Intro",
        "",
        "Pilot check: 10 of 20 (50.0%) passed.",
        "\f",
        "Chapter 2: Analysis",
        "",
        "Primary check: 3 of 8 (75.0%) passed.",
      ].join("\n"),
      "utf8",
    );

    const adapter = new PubBugAdapter({ pubbugBin: ENGINE_SEAM_PUBBUG });
    const initRes = await initProject(dir, { pubbugBin: ENGINE_SEAM_PUBBUG, adapter });
    assert.equal(initRes.manifest.chapters.length, 2);
    assert.ok(initRes.manifest.chapters[0].segment_id);
    assert.ok(initRes.manifest.chapters[1].segment_id);

    // Check only Chapter 1: should audit only segment 1 and stay clean (0 flags)
    const ch1Only = await runChecks(dir, {
      chapterId: initRes.manifest.chapters[0].id,
      pubbugBin: ENGINE_SEAM_PUBBUG,
    });
    assert.equal(ch1Only.chapters.length, 1);
    assert.equal(ch1Only.chapters[0].totalFlags, 0);

    // Check only Chapter 2: should catch the 3 of 8 (75.0%) arithmetic discrepancy
    const ch2Only = await runChecks(dir, {
      chapterId: initRes.manifest.chapters[1].id,
      pubbugBin: ENGINE_SEAM_PUBBUG,
    });
    assert.equal(ch2Only.chapters.length, 1);
    assert.ok(ch2Only.chapters[0].totalFlags >= 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("importReplicationPlan converts REPLICATION-PLAN.yaml and DISAGREEMENTS.yaml to thesis.yaml", async () => {
  const dir = makeTempDir("thesis-wb-vm-");
  try {
    fs.writeFileSync(
      path.join(dir, "REPLICATION-PLAN.yaml"),
      [
        "schema_version: 1",
        'dissertation: "Example (2024). Simulation Thesis."',
        'source_locator: "sources/thesis.pdf"',
        "parts:",
        "  - id: ch4-grid",
        "    kind: condition",
        '    label: "Chapter 4 simulation grid"',
        "    design_count: 208",
        "    run_count: 208",
        "    status: replicated",
        '    evidence: "results/grid.csv"',
        "  - id: ch5-empirical",
        "    kind: analysis",
        '    label: "Chapter 5 empirical analysis"',
        "    status: input_unavailable",
        "    limit_kind: input_unavailable",
        '    reason: "Restricted survey dataset not archived"',
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "DISAGREEMENTS.yaml"),
      [
        "disagreements:",
        "  - id: dis-1",
        "    part: ch4-grid",
        '    location: "Table 4.2"',
        '    source_value: "0.052"',
        '    our_value: "0.059"',
        '    conclusion: "explained"',
      ].join("\n"),
      "utf8",
    );

    const imported = await importReplicationPlan(dir);
    assert.equal(imported.manifest.mode, "external_replication");
    assert.equal(imported.manifest.chapters.length, 2);
    assert.equal(imported.manifest.chapters[0].status, "verified");
    assert.equal(imported.manifest.blockers.length, 1);
    assert.equal(imported.manifest.jobs.length, 1);
    assert.equal(imported.manifest.jobs[0].design_count, 208);
    assert.equal(imported.manifest.disagreements.length, 1);
    assert.equal(imported.manifest.disagreements[0].status, "explained");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Start Hub supports drag-and-drop file upload, DigitalCommons URL discovery, and SSRF guard", async () => {
  const wsDir = makeTempDir("thesis-wb-hub-");
  try {
    // 1. DigitalCommons HTML metadata discovery (matches UNL Abbott 2010 page structure)
    const sampleHtml = `
      <html><head>
        <meta name="citation_title" content="Constructing a Creative Self-Efficacy Inventory: A Mixed Methods Inquiry" />
        <meta name="citation_pdf_url" content="https://digitalcommons.unl.edu/cgi/viewcontent.cgi?article=1067&amp;context=cehsdiss" />
      </head><body></body></html>`;
    const found = discoverPdfFromHtml(sampleHtml, "https://digitalcommons.unl.edu/cehsdiss/68/");
    assert.equal(
      found.pdfUrl,
      "https://digitalcommons.unl.edu/cgi/viewcontent.cgi?article=1067&context=cehsdiss",
    );
    assert.match(found.title, /Creative Self-Efficacy Inventory/);

    // 2. SSRF guard blocks localhost/loopback URL imports
    await assert.rejects(
      () => createProjectFromUrl({ workspaceDir: wsDir, inputUrl: "http://127.0.0.1:4321/secret.pdf" }),
      /Private\/local network URLs/i,
    );

    // 3. Hub handler starts on Hub, lists bundled walkthroughs, and accepts dropped draft upload
    const handler = createWorkbenchHandler(null, {
      pubbugBin: ENGINE_SEAM_PUBBUG,
      workspaceDir: wsDir,
      startOnHub: true,
    });

    const hubRes = await invokeHandler(handler, "GET", "/api/hub/projects");
    assert.equal(hubRes.statusCode, 200);
    const hubJson = JSON.parse(hubRes.body);
    assert.equal(hubJson.startOnHub, true);
    assert.ok(hubJson.projects.some((p) => /Explore an Example Dissertation/i.test(p.title)));

    // Simulate drag-and-drop file upload over /api/hub/upload
    const draftBytes = Buffer.from(
      "Chapter 1: Pilot Study\n\nWe tested N = 120 students; 60 of 120 (50.0%) passed and t(118) = 3.10, p = 0.0024.\n",
      "utf8",
    );
    const uploadReq = {
      method: "POST",
      url: "/api/hub/upload",
      headers: { "x-filename": encodeURIComponent("pilot-chapter.md") },
      async *[Symbol.asyncIterator]() {
        yield draftBytes;
      },
    };
    let statusCode = 200;
    let body = "";
    await handler(uploadReq, {
      writeHead(code) {
        statusCode = code;
      },
      end(chunk) {
        if (chunk) body += String(chunk);
      },
    });
    assert.equal(statusCode, 200, body);
    const upJson = JSON.parse(body);
    assert.equal(upJson.ok, true);
    assert.equal(upJson.status.manifest.chapters.length, 1);
    assert.ok(fs.existsSync(path.join(upJson.activeDir, "sources", "pilot-chapter.md")));

    // 4. Guided AI Helper prompt + auto-apply bundle updates files, thesis.yaml, and VERIFICATION-APPENDIX.md
    const promptRes = await invokeHandler(
      handler,
      "GET",
      "/api/ai/prompt?task=triage-h1&agentMode=local_agent",
    );
    assert.equal(promptRes.statusCode, 200);
    const promptJson = JSON.parse(promptRes.body);
    assert.match(promptJson.prompt, /THESIS_WORKBENCH_BUNDLE_V1/);
    assert.match(promptJson.prompt, /thesis-workbench apply/);
    assert.match(promptJson.prompt, /Hypothesis 1/);

    const geminiReply = [
      "Here is the Two-Hypothesis check and R verification script:",
      "```json",
      JSON.stringify({
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "Added R refit script and resolved pilot rounding check",
        files: [{ path: "simulation/verify_pilot.R", content: "# R refit check\ncat('ok\\n')\n" }],
        jobs: [
          {
            id: "verify-pilot-r",
            chapter: upJson.status.manifest.chapters[0].id,
            command: ["Rscript", "simulation/verify_pilot.R"],
            inputs: ["simulation/verify_pilot.R"],
            outputs: [],
          },
        ],
        disagreements: [
          {
            id: "dis-pilot-rounding",
            chapter: upJson.status.manifest.chapters[0].id,
            exhibit: "Pilot t-test",
            reported: "p = 0.0024",
            computed: "p = 0.00241",
            status: "explained",
            hypotheses: [
              { side: "ours", statement: "Rounding to 4 decimals", tested: true, outcome: "Matches exactly" },
              { side: "draft", statement: "Typo in text", tested: true, outcome: "Refuted" },
            ],
            resolution: "4-decimal rounding; consistent.",
          },
        ],
      }),
      "```",
    ].join("\n");

    const applyRes = await invokeHandler(handler, "POST", "/api/ai/apply", { rawText: geminiReply });
    assert.equal(applyRes.statusCode, 200, applyRes.body);
    const applyJson = JSON.parse(applyRes.body);
    assert.equal(applyJson.ok, true);
    assert.deepEqual(applyJson.applied.filesWritten, ["simulation/verify_pilot.R"]);
    assert.deepEqual(applyJson.applied.disagreementsUpdated, ["dis-pilot-rounding"]);
    assert.ok(fs.existsSync(path.join(upJson.activeDir, "simulation", "verify_pilot.R")));
    assert.ok(fs.existsSync(path.join(upJson.activeDir, "VERIFICATION-APPENDIX.md")));
    assert.match(applyJson.dossierMarkdown, /dis-pilot-rounding/);

    // Traversal attack inside AI bundle must be rejected
    const badRes = await invokeHandler(handler, "POST", "/api/ai/apply", {
      bundle: { files: [{ path: "../escape.R", content: "bad" }] },
    });
    assert.equal(badRes.statusCode, 500);
    assert.match(badRes.body, /unsafe file path/i);

    // Autonomous one-click Gemini runner (mocked official Gemini API) writes files & refreshes dossier without manual steps
    const autoRes = await runAutonomousGeminiAnalysis(upJson.activeDir, {
      pubbugBin: ENGINE_SEAM_PUBBUG,
      apiKeyOverride: "test-key",
      fetchImpl: async (url, init) => {
        assert.match(String(url), /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:generateContent/);
        assert.equal(init.method, "POST");
        return {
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
                          schema: "THESIS_WORKBENCH_BUNDLE_V1",
                          summary: "Autonomous Gemini pass checked pilot chapter",
                          files: [{ path: "simulation/auto_check.R", content: "cat('auto\\n')\n" }],
                          disagreements: [
                            {
                              id: "dis-auto-gemini",
                              chapter: upJson.status.manifest.chapters[0].id,
                              exhibit: "Pilot check",
                              reported: "p = 0.0024",
                              computed: "p = 0.00241",
                              status: "explained",
                              hypotheses: [
                                { side: "ours", statement: "Rounding", tested: true, outcome: "Matches" },
                                { side: "draft", statement: "Typo", tested: true, outcome: "Refuted" },
                              ],
                              resolution: "Rounding only.",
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
        };
      },
    });
    assert.equal(autoRes.ok, true);
    assert.ok(fs.existsSync(path.join(upJson.activeDir, "simulation", "auto_check.R")));
    assert.match(autoRes.dossierMarkdown, /dis-auto-gemini/);

    // Copy-Prompt client route + automatic .thesis-workbench/inbox/ drop-in sync
    const cpRes = await invokeHandler(handler, "GET", "/api/ai/client-prompt");
    assert.equal(cpRes.statusCode, 200);
    const cpJson = JSON.parse(cpRes.body);
    assert.match(cpJson.prompt, /\.thesis-workbench\/inbox\/analysis-bundle\.json/);
    assert.ok(fs.existsSync(cpJson.inboxDir));

    fs.writeFileSync(
      path.join(cpJson.inboxDir, "analysis-bundle.json"),
      JSON.stringify({
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "External client dropped analysis bundle",
        files: [{ path: "simulation/external_client.R", content: "cat('synced\\n')\n" }],
      }),
      "utf8",
    );
    const stRes = await invokeHandler(handler, "GET", "/api/ai/run-status");
    assert.equal(stRes.statusCode, 200);
    const stJson = JSON.parse(stRes.body);
    assert.equal(stJson.run.state, "done");
    assert.match(stJson.run.summary, /External client dropped analysis bundle/);
    assert.ok(fs.existsSync(path.join(upJson.activeDir, "simulation", "external_client.R")));
    assert.equal(fs.existsSync(path.join(cpJson.inboxDir, "analysis-bundle.json")), false);
    assert.equal(fs.existsSync(path.join(upJson.activeDir, ".thesis-workbench", "ai-run.json")), true);
    assert.equal(fs.existsSync(path.join(upJson.activeDir, ".thesis-workbench", "ai-last-output.md")), true);

    const lastOutRes = await invokeHandler(handler, "GET", "/api/ai/last-output");
    assert.equal(lastOutRes.statusCode, 200);
    const lastOutJson = JSON.parse(lastOutRes.body);
    assert.equal(lastOutJson.exists, true);
    assert.match(lastOutJson.content, /External client dropped analysis bundle/);
    assert.match(lastOutJson.content, /simulation\/external_client\.R/);

    // Dismissing a completed/errored AI run clears both server memory and persisted ai-run.json
    const dismissRes = await invokeHandler(handler, "POST", "/api/ai/dismiss");
    assert.equal(dismissRes.statusCode, 200);
    assert.equal(fs.existsSync(path.join(upJson.activeDir, ".thesis-workbench", "ai-run.json")), false);
    const afterDismissRes = await invokeHandler(handler, "GET", "/api/ai/run-status");
    assert.equal(afterDismissRes.statusCode, 200);
    assert.equal(JSON.parse(afterDismissRes.body).run, null);

    // Clear project cache & delete local project cleanly (while blocking deletions outside workspaceDir)
    const clearRes = await invokeHandler(handler, "POST", "/api/clear-cache");
    assert.equal(clearRes.statusCode, 200);
    assert.equal(fs.existsSync(path.join(upJson.activeDir, ".thesis-workbench")), false);

    const badDelRes = await invokeHandler(handler, "POST", "/api/hub/delete", {
      dir: path.join(REPO_ROOT, "examples", "abbott-2010"),
    });
    assert.equal(badDelRes.statusCode, 500);

    const delRes = await invokeHandler(handler, "POST", "/api/hub/delete", { dir: upJson.activeDir });
    assert.equal(delRes.statusCode, 200);
    assert.equal(fs.existsSync(upJson.activeDir), false);
  } finally {
    fs.rmSync(wsDir, { recursive: true, force: true });
  }
});

test("wired peer adaptations (1, 2, 3, 4a, 5a/5b) work end-to-end across orchestrator, gates, server, and exports", async () => {
  const dir = makeTempDir("thesis-wb-peers-e2e-");
  try {
    fs.mkdirSync(path.join(dir, "chapters"), { recursive: true });
    fs.mkdirSync(path.join(dir, "code"), { recursive: true });
    fs.mkdirSync(path.join(dir, "outputs"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "chapters", "ch1-results.md"),
      [
        "# Chapter 1: Results",
        "",
        "We evaluated N = 200 participants (100 of 200, 50.0% in treatment).",
        "",
        "Table 1.1: Model Fit Summary",
        "model | cfi",
        "m1 | 0.961",
        "",
        "Table 1.2: Robustness Checks",
        "spec | cfi",
        "alt | 0.958",
        "",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "code", "fit.mjs"),
      'import fs from "node:fs"; fs.writeFileSync("outputs/table1.csv", "model,cfi\\nm1,0.961\\n");\n',
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "code", "unseeded.R"),
      "x <- rnorm(100)\nwrite.csv(data.frame(x), 'outputs/sim.csv')\n",
      "utf8",
    );

    const adapter = new PubBugAdapter({ pubbugBin: ENGINE_SEAM_PUBBUG });
    await initProject(dir, { mode: "author_draft", pubbugBin: ENGINE_SEAM_PUBBUG, adapter });
    const { manifest } = await loadManifest(dir);
    manifest.author = "A. Researcher";
    manifest.chapters[0].supplements.push("code/unseeded.R");
    manifest.chapters[0].bindings.push({
      exhibit: "Table 1.1",
      produced_by_job: "fit-m1",
      output_files: ["outputs/table1.csv"],
      pinned_output_sha256: "",
    });
    manifest.jobs.push({
      id: "fit-m1",
      chapter: manifest.chapters[0].id,
      runtime: "local_shell",
      command: [process.execPath, "code/fit.mjs"],
      inputs: ["code/fit.mjs"],
      outputs: ["outputs/table1.csv"],
      seeds_detected: true,
    });
    await saveManifest(dir, manifest);

    // 1. Run job, verify chapter, then edit input script WITHOUT re-running => upstream_stale
    await runDeclaredJob(dir, "fit-m1", { approve: true });
    await verifyChapter(dir, manifest.chapters[0].id);
    const cleanStatus = await getProjectStatus(dir);
    assert.equal(cleanStatus.chapters[0].staleness.bindings[0].state, "in_sync");

    fs.appendFileSync(path.join(dir, "code", "fit.mjs"), "// modified upstream code\n", "utf8");
    const staleStatus = await getProjectStatus(dir);
    assert.equal(staleStatus.chapters[0].staleness.bindings[0].state, "upstream_stale");
    assert.equal(staleStatus.chapters[0].status, "stale");
    assert.equal(staleStatus.summary.upstreamStaleBindings, 1);

    // 3 + 4a. Server endpoints: preflight catches unseeded.R, 2x rehearsal proves determinism, check reports bindingCoverage
    const handler = createWorkbenchHandler(dir, { pubbugBin: ENGINE_SEAM_PUBBUG });
    const pfRes = await invokeHandler(handler, "GET", "/api/preflight");
    assert.equal(pfRes.statusCode, 200);
    const pfJson = JSON.parse(pfRes.body);
    assert.ok(pfJson.findings.some((f) => f.rule === "unseeded_rng" && f.file === "code/unseeded.R"));

    const rehRes = await invokeHandler(handler, "POST", "/api/rehearse-job", {
      jobId: "fit-m1",
      approve: true,
    });
    assert.equal(rehRes.statusCode, 200, rehRes.body);
    const rehJson = JSON.parse(rehRes.body);
    assert.equal(rehJson.ok, true);
    assert.equal(rehJson.rehearsal.deterministic, true);
    assert.equal(rehJson.status.chapters[0].staleness.bindings[0].state, "in_sync");

    const checkReport = await runChecks(dir, { pubbugBin: ENGINE_SEAM_PUBBUG, useCache: false });
    assert.equal(checkReport.rollup.bindingCoverage.detectedCount, 2);
    assert.equal(checkReport.rollup.bindingCoverage.boundCount, 1);
    assert.equal(checkReport.rollup.bindingCoverage.unboundCount, 1);
    assert.equal(checkReport.rollup.bindingCoverage.coverageRatio, 0.5);

    // 2. Inbound AI bundle gate downgrades bare/untested disagreement to "open" & records ai_history
    const gatedApply = await invokeHandler(handler, "POST", "/api/ai/apply", {
      bundle: {
        schema: "THESIS_WORKBENCH_BUNDLE_V1",
        summary: "Test gate enforcement",
        disagreements: [
          {
            id: "dis-bare",
            chapter: manifest.chapters[0].id,
            exhibit: "Table 1.1",
            reported: "0.961",
            computed: "0.950",
            status: "explained",
            hypotheses: [
              { side: "ours", statement: "Check code", tested: true, outcome: "no" },
              { side: "draft", statement: "Typo", tested: false },
            ],
            resolution: "Dismissed",
          },
        ],
      },
    });
    assert.equal(gatedApply.statusCode, 200, gatedApply.body);
    const gatedJson = JSON.parse(gatedApply.body);
    assert.equal(gatedJson.applied.downgradedDisagreements.length, 1);
    assert.equal(gatedJson.status.manifest.disagreements[0].status, "open");
    assert.ok(Array.isArray(gatedJson.status.manifest.ai_history));

    // 5a/5b. Standards exports via /api/export
    const ccYml = await invokeHandler(handler, "GET", "/api/export?format=codecheck-yml");
    assert.equal(ccYml.statusCode, 200);
    assert.match(JSON.parse(ccYml.body).content, /codecheck\.org\.uk\/spec\/config\/2\.0/);

    const ccHtml = await invokeHandler(handler, "GET", "/api/export?format=codecheck-html&raw=1");
    assert.equal(ccHtml.statusCode, 200);
    assert.match(ccHtml.headers["Content-Type"], /text\/html/);
    assert.match(ccHtml.body, /Verification Certificate/i);

    const ssde = await invokeHandler(handler, "GET", "/api/export?format=ssde-readme");
    assert.equal(ssde.statusCode, 200);
    assert.match(JSON.parse(ssde.body).content, /Data Availability and Provenance Statements/);
    assert.match(JSON.parse(ssde.body).content, /AUTHOR TO/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
