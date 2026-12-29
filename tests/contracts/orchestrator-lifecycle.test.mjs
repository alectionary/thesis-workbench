// @tier CONTRACT
// @module src/orchestrator.mjs, src/ai-helper.mjs, src/manifest.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  applyBundle,
  buildPubBugHandoff,
  BUNDLE_SCHEMA,
  DEFAULT_DOSSIER_FILENAME,
  exportStandardArtifact,
  generateDossierMarkdown,
  getProjectStatus,
  initProject,
  loadManifest,
  rehearseDeclaredJob,
  runAdHocFileCheck,
  runChecks,
  runDeclaredJob,
  saveManifest,
  STATE_DIRNAME,
  verifyChapter,
} from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { buildSyntheticPdf, withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

test("monolithic initProject + segment_id chapter filtering honors dissertation-chapter-filter capability", async () => {
  await withTempDir("thesis-wb-contract-mono-", async (dir) => {
    writeFixtureFiles(dir, {
      "main.txt": [
        "Chapter 1: Intro",
        "",
        "Pilot check: 10 of 20 (50.0%) passed.",
        "\f",
        "Chapter 2: Analysis",
        "",
        "Primary check: 3 of 8 (75.0%) passed.",
      ].join("\n"),
    });

    const adapter = new FakePubBugAdapter();
    const initRes = await initProject(dir, { adapter });
    assert.equal(initRes.manifest.chapters.length, 2);
    assert.ok(initRes.manifest.chapters[0].segment_id);
    assert.ok(initRes.manifest.chapters[1].segment_id);

    const ch1Only = await runChecks(dir, { chapterId: initRes.manifest.chapters[0].id, adapter });
    assert.equal(ch1Only.chapters.length, 1);
    assert.equal(ch1Only.chapters[0].totalFlags, 0);
    const auditCall = adapter.calls.find((c) => c.method === "dissertationAudit");
    assert.deepEqual(auditCall.options.chapterIds, [initRes.manifest.chapters[0].segment_id]);

    const ch2Only = await runChecks(dir, { chapterId: initRes.manifest.chapters[1].id, adapter });
    assert.equal(ch2Only.chapters.length, 1);
    assert.ok(ch2Only.chapters[0].totalFlags >= 1);

    // Without dissertation-chapter-filter capability, adapter receives no chapterIds filter
    const legacyAdapter = new FakePubBugAdapter({
      engineHash: "aaaa1111bbbb2222",
      capabilities: ["verify", "dissertation"],
    });
    await runChecks(dir, { chapterId: initRes.manifest.chapters[0].id, adapter: legacyAdapter, useCache: false });
    const legacyCall = legacyAdapter.calls.find((c) => c.method === "dissertationAudit");
    assert.equal(legacyCall.options.chapterIds, undefined);

    // Full multi-chapter run on a monolithic document batches into ONE dissertationAudit call (not N calls!)
    const batchAdapter = new FakePubBugAdapter({ engineHash: "cccc3333dddd4444" });
    const fullRun = await runChecks(dir, { adapter: batchAdapter, useCache: false });
    const batchAuditCalls = batchAdapter.calls.filter((c) => c.method === "dissertationAudit");
    assert.equal(batchAuditCalls.length, 1, "Expected 1 batched dissertationAudit call for monolithic PDF chapters");
    assert.equal(fullRun.chapters.length, 2);
    assert.equal(fullRun.chapters[0].totalFlags, 0);
    assert.ok(fullRun.chapters[1].totalFlags >= 1);
    assert.equal(typeof fullRun.rollup.totalConsistentChecks, "number");
  });
});

test("runChecks orchestrates all 4 detector pipelines, maps production schemas, and isolates supplement errors", async () => {
  await withTempDir("thesis-wb-contract-pipelines-", async (dir) => {
    const badCsvAbs = join(dir, "data", "broken.csv");
    const crashSupAbs = join(dir, "data", "crash.csv");
    writeFixtureFiles(dir, {
      "chapters/ch1.pdf": buildSyntheticPdf([
        {
          lines: ["Chapter 1: Empirical", "See Table ?? for regression output."],
          uris: ["https://example.com/todo-repo"],
        },
      ]),
      "data/broken.csv": "id,val\n1,#REF!\n",
      "data/crash.csv": "id,val\n1,2\n",
      "proofs/Main.lean": "theorem t : True := by\n  sorry\n",
    });

    const adapter = new FakePubBugAdapter({
      verifyOverrides: new Map([[crashSupAbs, new Error("Simulated supplement parser crash")]]),
    });
    const initRes = await initProject(dir, { adapter });
    const manifest = initRes.manifest;
    manifest.chapters[0].sources = ["chapters/ch1.pdf", "chapters/missing-file.md"];
    manifest.chapters[0].supplements = ["data/broken.csv", "data/crash.csv", "data/missing-sup.csv"];
    manifest.chapters[0].checks = ["inventory", "audit", "verify", "pdf-links"];
    manifest.chapters[0].lean_dirs = ["proofs"];
    await saveManifest(dir, manifest);

    const report = await runChecks(dir, { adapter, useCache: false });
    const ch = report.chapters[0];
    const detectors = ch.findings.map((f) => f.detector);

    // 1. Missing source file
    assert.ok(detectors.includes("workbench:missing_file"));
    // 2. Supplement verifyPath with production ruleId label + missing supplement + crash resilience
    const supFinding = ch.findings.find((f) => f.source === "data/broken.csv");
    assert.ok(supFinding);
    assert.equal(supFinding.label, "xray.formula_error");
    assert.ok(detectors.includes("workbench:missing_supplement"));
    assert.ok(detectors.includes("workbench:verify_error"));
    // 3. Lean audit with specific detector label (not generic fallback)
    const leanFinding = ch.findings.find((f) => f.detector === "pubbug:lean-audit");
    assert.ok(leanFinding);
    assert.equal(leanFinding.label, "lean_incomplete_proof_sorry");
    // 4. PDF links audit reads production report.findings (not silently dropped!)
    const pdfFindings = ch.findings.filter((f) => f.detector === "pubbug:pdf-links");
    assert.ok(pdfFindings.length >= 2, "PDF link findings from report.findings must be surfaced");
    assert.ok(pdfFindings.some((f) => f.label === "pdf_placeholder_uri" && /example\.com/.test(f.excerpt)));
    assert.ok(pdfFindings.some((f) => f.label === "pdf_unresolved_reference_token"));

    // Capability gating: stripping lean-audit & pdf-links skips those calls
    const strippedAdapter = new FakePubBugAdapter({
      engineHash: "9999888877776666",
      capabilities: ["verify", "dissertation"],
    });
    await runChecks(dir, { adapter: strippedAdapter, useCache: false });
    assert.equal(strippedAdapter.calls.some((c) => c.method === "leanAudit"), false);
    assert.equal(strippedAdapter.calls.some((c) => c.method === "pdfLinksAudit"), false);
  });
});

test("runChecks cache hits preserve live staleness & upstream_stale findings and invalidate on engineHash change", async () => {
  await withTempDir("thesis-wb-contract-cache-", async (dir) => {
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1\n\nPrimary sample N = 412 (206 of 412, 50.0%).\n",
      "chapters/ch2.md": "# Chapter 2\n\nSubsample N = 398 (199 of 398, 50.0%).\n",
      "code/run.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/t1.csv", "a\\n1\\n");\n',
      "outputs/t1.csv": "a\n1\n",
    });

    const adapter = new FakePubBugAdapter({ engineHash: "1111222233334444" });
    await initProject(dir, { adapter });
    const { manifest } = await loadManifest(dir);
    // Keep outputs/t1.csv bound strictly as a job output (not a chapter supplement) so output edits test cache-hit staleness parity
    manifest.chapters[0].supplements = [];
    manifest.chapters[0].bindings.push({
      exhibit: "Table 1.1",
      produced_by_job: "job-1",
      output_files: ["outputs/t1.csv"],
      pinned_output_sha256: "",
    });
    manifest.jobs.push({
      id: "job-1",
      chapter: manifest.chapters[0].id,
      runtime: "local_shell",
      command: [process.execPath, "code/run.mjs"],
      inputs: ["code/run.mjs"],
      outputs: ["outputs/t1.csv"],
    });
    manifest.invariants.expected_samples.push({
      label: "Primary cohort",
      n: 412,
      chapters: [manifest.chapters[0].id, manifest.chapters[1].id],
    });
    await saveManifest(dir, manifest);

    // Run job + verify chapter (pins outputs and writes snapshot)
    await assert.rejects(() => runDeclaredJob(dir, "job-1", { approve: false }), /approval/i);
    const jobRes = await runDeclaredJob(dir, "job-1", { approve: true });
    assert.equal(jobRes.exitCode, 0);
    assert.ok(existsSync(join(dir, STATE_DIRNAME, "jobs", "job-1-last.json")));

    const verRes = await verifyChapter(dir, manifest.chapters[0].id);
    assert.equal(verRes.status, "verified");
    assert.ok(existsSync(join(dir, STATE_DIRNAME, "snapshots", `${manifest.chapters[0].id}.txt`)));

    // First check runs adapter; detects cross-chapter N-drift on ch2
    const run1 = await runChecks(dir, { adapter });
    assert.equal(run1.chapters[0].cached, false);
    assert.equal(run1.chapters[0].status, "verified");
    assert.equal(run1.rollup.sampleAlerts.length, 1);
    const auditCallsAfterRun1 = adapter.calls.filter((c) => c.method === "dissertationAudit").length;
    assert.equal(auditCallsAfterRun1, 2);

    // Second check hits cache with ZERO additional dissertationAudit calls
    const run2 = await runChecks(dir, { adapter });
    assert.equal(run2.chapters[0].cached, true);
    assert.equal(adapter.calls.filter((c) => c.method === "dissertationAudit").length, auditCallsAfterRun1);

    // Mutate upstream job script WITHOUT changing chapter prose => cached check MUST still flip status to stale & surface finding
    writeFileSync(join(dir, "code", "run.mjs"), 'import fs from "node:fs"; fs.writeFileSync("outputs/t1.csv", "a\\n2\\n");\n', "utf8");
    const run3 = await runChecks(dir, { adapter });
    assert.equal(run3.chapters[0].cached, true);
    assert.equal(run3.chapters[0].status, "stale");
    assert.ok(run3.chapters[0].findings.some((f) => f.detector === "workbench:upstream_staleness"));

    // Mutate pinned output CSV => cached check surfaces workbench:staleness
    writeFileSync(join(dir, "outputs", "t1.csv"), "a\n99\n", "utf8");
    const run4 = await runChecks(dir, { adapter });
    assert.equal(run4.chapters[0].cached, true);
    assert.ok(run4.chapters[0].findings.some((f) => f.detector === "workbench:staleness"));

    // Changing engineHash invalidates cache
    const upgradedAdapter = new FakePubBugAdapter({ engineHash: "5555666677778888" });
    const run5 = await runChecks(dir, { adapter: upgradedAdapter });
    assert.equal(run5.chapters[0].cached, false);

    // Rehearse job records determinism in manifest + jobs/job-1-rehearsal.json
    const reh = await rehearseDeclaredJob(dir, "job-1", { approve: true });
    assert.equal(reh.deterministic, true);
    assert.ok(existsSync(join(dir, STATE_DIRNAME, "jobs", "job-1-rehearsal.json")));
    const status = await getProjectStatus(dir);
    assert.equal(status.manifest.jobs[0].last_rehearsal.deterministic, true);
  });
});

test("verifyChapter rejects missing sources/outputs and applyBundle enforces gates + refreshes dossier offline", async () => {
  await withTempDir("thesis-wb-contract-apply-", async (dir) => {
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1\n\nWe observed 10 of 20 (50.0%).\n",
    });
    const adapter = new FakePubBugAdapter();
    await initProject(dir, { adapter });
    const { manifest } = await loadManifest(dir);
    manifest.chapters[0].bindings.push({
      exhibit: "Table 1.1",
      output_files: ["outputs/missing.csv"],
      pinned_output_sha256: "",
    });
    await saveManifest(dir, manifest);

    await assert.rejects(() => verifyChapter(dir, manifest.chapters[0].id), /missing/i);

    const applied = await applyBundle(
      dir,
      {
        schema: BUNDLE_SCHEMA,
        summary: "Add refit script and test gate downgrade",
        files: [{ path: "simulation/refit.R", content: "set.seed(1)\n" }],
        jobs: [
          {
            id: "refit-r",
            chapter: manifest.chapters[0].id,
            command: ["Rscript", "simulation/refit.R"],
            inputs: ["simulation/refit.R"],
            outputs: ["outputs/new.csv"],
          },
        ],
        bindings: [
          {
            chapter: manifest.chapters[0].id,
            exhibit: "Table 1.2",
            produced_by_job: "refit-r",
            output_files: ["outputs/new.csv"],
          },
        ],
        disagreements: [
          {
            id: "dis-gated",
            chapter: manifest.chapters[0].id,
            exhibit: "Table 1.2",
            reported: "0.95",
            computed: "0.92",
            status: "explained",
            hypotheses: [
              { side: "ours", statement: "Check estimator", tested: true, outcome: "checked" },
              { side: "draft", statement: "Typo" },
            ],
            resolution: "Trivial check",
          },
        ],
        blockers: [
          {
            id: "blk-1",
            chapter: manifest.chapters[0].id,
            kind: "engine_fallback",
            source_path: "Mplus",
            fallback: "R lavaan",
          },
        ],
      },
      { adapter, backendName: "FakeHarness" },
    );

    assert.equal(applied.ok, true);
    assert.deepEqual(applied.applied.filesWritten, ["simulation/refit.R"]);
    assert.equal(applied.applied.downgradedDisagreements.length, 1);
    assert.equal(applied.status.manifest.disagreements[0].status, "open");
    assert.equal(applied.status.manifest.ai_history.length, 1);
    assert.equal(applied.status.manifest.ai_history[0].backend, "FakeHarness");
    assert.ok(existsSync(join(dir, DEFAULT_DOSSIER_FILENAME)));
    assert.ok(existsSync(join(dir, STATE_DIRNAME, "ai-last-output.md")));
    const lastOut = readFileSync(join(dir, STATE_DIRNAME, "ai-last-output.md"), "utf8");
    assert.match(lastOut, /FakeHarness/);
    assert.match(lastOut, /Safety & Rubric Gate Notes/);
  });
});

test("orchestrator handles unknown chapters/jobs, unchanged-output jobs, corrupt last-check.json, and statements/seeds rollups", async () => {
  await withTempDir("thesis-wb-contract-edge-", async (dir) => {
    writeFixtureFiles(dir, {
      "chapters/ch1.md": [
        "# Chapter 1: Proofs & Seeds",
        "",
        "Theorem 1.1: Identifiability holds under Assumption A.",
        "Table 1.1: Simulation Parameters",
        "We ran set.seed(2026) and observed 10 of 20 (50.0%).",
      ].join("\n"),
      "code/noop.mjs": 'import fs from "node:fs"; fs.writeFileSync("outputs/stable.csv", "a\\n1\\n");\n',
      "outputs/stable.csv": "a\n1\n",
    });

    const adapter = new FakePubBugAdapter();
    await initProject(dir, { adapter });
    const { manifest } = await loadManifest(dir);
    const chId = manifest.chapters[0].id;
    manifest.chapters[0].bindings.push({
      exhibit: "Table 1.1",
      produced_by_job: "job-noop",
      output_files: ["outputs/stable.csv"],
      pinned_output_sha256: "",
    });
    manifest.jobs.push(
      {
        id: "job-noop",
        chapter: chId,
        runtime: "local_shell",
        command: [process.execPath, "code/noop.mjs"],
        inputs: ["code/noop.mjs"],
        outputs: ["outputs/stable.csv"],
      },
      {
        id: "job-empty-cmd",
        chapter: chId,
        runtime: "local_shell",
        command: [],
        inputs: [],
        outputs: [],
      },
      {
        id: "job-nonzero",
        chapter: chId,
        runtime: "local_shell",
        command: [process.execPath, "-e", "console.error('boom'); process.exit(4)"],
        inputs: [],
        outputs: [],
      },
    );
    await saveManifest(dir, manifest);

    // Unknown chapter / job / empty command rejections
    await assert.rejects(() => runChecks(dir, { chapterId: "no-such-ch", adapter }), /Unknown chapter/i);
    await assert.rejects(() => verifyChapter(dir, "no-such-ch"), /Unknown chapter/i);
    await assert.rejects(() => runDeclaredJob(dir, "no-such-job", { approve: true }), /Unknown job/i);
    await assert.rejects(() => rehearseDeclaredJob(dir, "no-such-job", { approve: true }), /Unknown job/i);
    await assert.rejects(() => runDeclaredJob(dir, "job-empty-cmd", { approve: true }), /no command/i);

    // Verify chapter, then re-run job-noop producing identical bytes => chapter stays verified
    await verifyChapter(dir, chId);
    const noopLog = await runDeclaredJob(dir, "job-noop", { approve: true });
    assert.equal(noopLog.exitCode, 0);
    assert.equal(noopLog.outputsChanged, false);
    assert.deepEqual(noopLog.staleChapters, []);
    assert.equal((await getProjectStatus(dir)).chapters[0].status, "verified");

    // Non-zero job records exitCode and stderrTail
    const failLog = await runDeclaredJob(dir, "job-nonzero", { approve: true });
    assert.equal(failLog.exitCode, 4);
    assert.match(failLog.stderrTail, /boom/);

    // Rollup aggregates statements and seeds from chapter inventory
    const report = await runChecks(dir, { adapter, useCache: false });
    assert.ok(report.rollup.statementsTotal >= 1);
    assert.ok(report.rollup.seedsTotal >= 1);

    // Corrupt last-check.json does not break getProjectStatus
    writeFileSync(join(dir, STATE_DIRNAME, "last-check.json"), "{ invalid json", "utf8");
    const resilientStatus = await getProjectStatus(dir);
    assert.equal(resilientStatus.lastCheck, null);
    assert.equal(resilientStatus.chapters.length, 1);

    // runDeclaredJob & rehearseDeclaredJob update run_count + refresh dossier; verifyChapter blocks open disagreements unless forced
    const { manifest: m2 } = await loadManifest(dir);
    m2.jobs[0].design_count = 1;
    m2.jobs[0].run_count = 0;
    m2.disagreements.push({
      id: "dis-open-block",
      chapter: chId,
      exhibit: "Table 1.1",
      reported: "p = .036",
      computed: "p = .0425",
      source_detector: "statcheck",
      status: "open",
      hypotheses: [],
      resolution: "",
    });
    await saveManifest(dir, m2);
    writeFileSync(join(dir, DEFAULT_DOSSIER_FILENAME), "STALE_PLACEHOLDER\n", "utf8");

    const runLog2 = await runDeclaredJob(dir, "job-noop", { approve: true });
    assert.equal(runLog2.exitCode, 0);
    assert.equal((await loadManifest(dir)).manifest.jobs[0].run_count, 1);
    const appendix1 = readFileSync(join(dir, DEFAULT_DOSSIER_FILENAME), "utf8");
    assert.ok(!appendix1.includes("STALE_PLACEHOLDER"));
    assert.ok(appendix1.includes("1 of 1"));

    const reh2 = await rehearseDeclaredJob(dir, "job-noop", { approve: true });
    assert.equal(reh2.deterministic, true);
    assert.ok(readFileSync(join(dir, DEFAULT_DOSSIER_FILENAME), "utf8").includes("deterministic"));

    await assert.rejects(() => verifyChapter(dir, chId), /open disagreement/i);
    const forced = await verifyChapter(dir, chId, { force: true });
    assert.equal(forced.status, "verified");
  });
});

test("runChecks emits structured coverage_warning when >40% of pages are skipped (fresh and cached) and omits it at <=40%", async () => {
  await withTempDir("thesis-wb-contract-skipwarn-", async (dir) => {
    // 10-page manuscript-style thesis: 3 pages of Chapter 1 followed by 7 pages swallowed by References (70% skipped)
    const manuscriptPages = [
      "# Chapter 1: Introduction\n\nAll 50 of 100 (50.0%) passed.",
      "Intro body page 2.",
      "Intro conclusions page 3.",
      "# References\n\nSmith (2020).",
      "Later manuscript text after references (page 5).",
      "Later manuscript text (page 6).",
      "Later manuscript text (page 7).",
      "Later manuscript text (page 8).",
      "Later manuscript text (page 9).",
      "Later manuscript text (page 10).",
    ].join("\n\f\n");

    writeFixtureFiles(dir, {
      "dissertation.txt": manuscriptPages,
    });

    const adapter = new FakePubBugAdapter();
    await initProject(dir, { adapter });

    // Fresh run -> triggers coverage_warning (70% skipped)
    const fresh = await runChecks(dir, { adapter, useCache: false });
    assert.ok(fresh.coverage_warning, "Expected coverage_warning when 70% of pages are skipped");
    assert.equal(fresh.coverage_warning.code, "high_skipped_pages");
    assert.equal(fresh.coverage_warning.skippedPages, 7);
    assert.equal(fresh.coverage_warning.totalPages, 10);
    assert.equal(fresh.coverage_warning.skippedPct, 70);
    assert.equal(fresh.rollup.coverage_warning.skippedPct, 70);
    assert.match(fresh.coverage_warning.message, /70% of pages/i);

    // Cached run -> MUST preserve coverage_warning identically
    const cached = await runChecks(dir, { adapter, useCache: true });
    assert.equal(cached.chapters[0].cached, true);
    assert.ok(cached.coverage_warning);
    assert.equal(cached.coverage_warning.skippedPct, 70);

    // getProjectStatus also surfaces coverage_warning
    const status = await getProjectStatus(dir);
    assert.ok(status.coverage_warning);
    assert.equal(status.coverage_warning.skippedPct, 70);

    // Exactly 40% skipped (4 of 10 pages) -> must NOT emit coverage_warning
    const okPages = [
      "# Chapter 1: Introduction\n\nAll 50 of 100 (50.0%) passed.",
      "Page 2.",
      "Page 3.",
      "Page 4.",
      "Page 5.",
      "Page 6.",
      "# References\n\nRef page 7.",
      "Ref page 8.",
      "Ref page 9.",
      "Ref page 10.",
    ].join("\n\f\n");
    writeFileSync(join(dir, "dissertation.txt"), okPages, "utf8");
    const underThreshold = await runChecks(dir, { adapter, useCache: false });
    assert.equal(underThreshold.coverage_warning, null);
    assert.equal(underThreshold.rollup.coverage_warning, null);
    assert.equal(underThreshold.rollup.pageCoverage.skippedPages, 4);
    assert.equal(underThreshold.rollup.pageCoverage.totalPages, 10);
  });
});

test("ad hoc pre-submission author_draft workflow succeeds end-to-end with no DOI, zero network, and opt-in-only PubBug handoff", async () => {
  await withTempDir("thesis-wb-contract-adhoc-nodoi-", async (dir) => {
    writeFixtureFiles(dir, {
      "chapters/ch1-draft.md": [
        "# Chapter 1: Unpublished Student Draft",
        "",
        "Pilot survey: 25 of 50 (50.0%) respondents completed both waves.",
        "Regression yielded t(48) = 2.15, p = .037.",
      ].join("\n"),
      "scripts/analysis.R": "set.seed(42)\nx <- rnorm(50)\n",
    });

    const adapter = new FakePubBugAdapter();
    const initRes = await initProject(dir, { adapter });
    assert.equal(initRes.manifest.mode, "author_draft", "Default workspace mode must be private author_draft");
    assert.equal(initRes.manifest.engine.allow_network, false, "Pre-submission draft checks must remain offline by default");
    assert.ok(!initRes.manifest.doi, "Unpublished drafts must not require or invent a DOI");

    const checkRes = await runChecks(dir, { adapter, useCache: false });
    assert.equal(checkRes.chapters.length, 1);
    assert.equal(checkRes.chapters[0].totalFlags, 0);

    const verified = await verifyChapter(dir, initRes.manifest.chapters[0].id);
    assert.equal(verified.status, "verified");

    const dossier = await generateDossierMarkdown(dir);
    assert.match(dossier, /Unpublished Student Draft|author_draft/i);
    for (const format of ["codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const exported = await exportStandardArtifact(dir, { format });
      assert.ok(exported.content.length > 50, `Expected non-empty ${format} export without a DOI`);
    }

    // PubBug handoff/submission stays strictly opt-in and gated to DOI-bearing works
    const noDoiHandoff = buildPubBugHandoff({
      doi: initRes.manifest.doi || "",
      title: initRes.manifest.title,
      finding: { chapterId: "ch-1", detector: "statcheck", excerpt: "t(48) = 2.15, p = .037" },
    });
    assert.equal(noDoiHandoff.eligible, false);
    assert.ok(!noDoiHandoff.url);

    // Zero-setup ad hoc single-file check runs offline without creating thesis.yaml or requiring a DOI
    await withTempDir("thesis-wb-adhoc-file-only-", async (soloDir) => {
      const draftPath = join(soloDir, "standalone-draft.md");
      writeFixtureFiles(soloDir, {
        "standalone-draft.md": "# Chapter 1: Solo Draft\n\nPrimary check: 10 of 20 (50.0%) passed.\n",
      });
      const soloRes = await runAdHocFileCheck(draftPath, { adapter });
      assert.equal(soloRes.adhoc, true);
      assert.equal(soloRes.mode, "author_draft");
      assert.equal(soloRes.totalFlags, 0);
      assert.equal(existsSync(join(soloDir, "thesis.yaml")), false, "Ad hoc check must not write thesis.yaml");
      await assert.rejects(() => runAdHocFileCheck(join(soloDir, "missing.pdf"), { adapter }), /not found/i);
    });
  });
});
