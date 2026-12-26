import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyBundle } from "../../src/ai-helper.mjs";
import { buildClientCopyPrompt } from "../../src/ai-runner.mjs";
import { auditIncomingBundle, BUNDLE_SCHEMA } from "../../src/gates.mjs";
import { loadManifest, saveManifest } from "../../src/manifest.mjs";
import { rehearseDeclaredJob, runDeclaredJob, verifyChapter } from "../../src/orchestrator.mjs";
import {
  buildPubBugHandoff,
  buildTypedProofFromFinding,
  extractDoiFromUrl,
  isValidPubBugDoi,
  normalizeDoi,
} from "../../src/pubbug-handoff.mjs";
import { createWorkbenchHandler } from "../../src/server.mjs";

test("pubbug-handoff normalizes DOIs + UNT ARKs and builds pre-filled Contribute/Studio URLs", () => {
  assert.equal(normalizeDoi("https://doi.org/10.12794/metadc1833419"), "10.12794/metadc1833419");
  assert.equal(
    normalizeDoi("https://digital.library.unt.edu/ark:/67531/metadc1833419/m2/1/high_res_d/DELISLE.pdf"),
    "10.12794/metadc1833419",
  );
  assert.equal(isValidPubBugDoi("10.12794/metadc1833419"), true);
  assert.equal(isValidPubBugDoi("osu1658353404080671"), false);
  assert.equal(
    extractDoiFromUrl(
      "https://example.edu/thesis/42",
      '<meta name="citation_doi" content="10.33540/2190">',
    ),
    "10.33540/2190",
  );

  // Typed statcheck proof -> /contribute#draft=... (both round parens and APA square brackets)
  const proof = buildTypedProofFromFinding({ excerpt: "F(1, 437) = 4.14, p = .036" });
  assert.deepEqual(proof, {
    method: "F",
    inputs: [4.14, 1, 437],
    operator: "=",
    reported: "0.036",
  });
  const bracketProof = buildTypedProofFromFinding({ excerpt: "F[1, 1189] = 0.851, p < .001" });
  assert.deepEqual(bracketProof, {
    method: "F",
    inputs: [0.851, 1, 1189],
    operator: "<",
    reported: "0.001",
  });

  const handoff = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: "DeLisle (2021)",
    finding: {
      chapterId: "chapter-3",
      page: 45,
      detector: "statcheck",
      excerpt: "F(1, 437) = 4.14, p = .036",
    },
  });
  assert.equal(handoff.eligible, true);
  assert.equal(handoff.kind, "contribute");
  assert.ok(handoff.url.startsWith("https://pubbug.org/contribute#draft="));
  const decodedDraft = JSON.parse(
    Buffer.from(handoff.url.split("#draft=")[1], "base64url").toString("utf8"),
  );
  assert.equal(decodedDraft.doi, "10.12794/metadc1833419");
  assert.deepEqual(decodedDraft.proof, proof);

  // Non-typed disagreement -> /studio#import=...
  const studio = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: "DeLisle (2021)",
    disagreement: {
      id: "dis-se",
      exhibit: "Table 2 (p. 66)",
      reported: "Skewness = 1.05 (.01)",
      computed: "SPSS SE_skew = 0.0904 for N = 734",
      resolution: "Digit typo in Skewness SE",
    },
  });
  assert.equal(studio.eligible, true);
  assert.equal(studio.kind, "studio");
  assert.ok(studio.url.startsWith("https://pubbug.org/studio#import="));

  // Missing/invalid DOI -> strictly ineligible
  const blocked = buildPubBugHandoff({ doi: "", finding: { excerpt: "F(1, 437) = 4.14, p = .036" } });
  assert.equal(blocked.eligible, false);
});

test("gates.mjs propagates unexecuted jobs across cross-chapter bindings and warns on unknown disagreement status", () => {
  const manifest = {
    chapters: [
      { id: "chapter-3", title: "Results", bindings: [] },
      { id: "chapter-4", title: "Tables", bindings: [] },
    ],
    disagreements: [],
  };
  const bundle = {
    schema: BUNDLE_SCHEMA,
    jobs: [
      {
        id: "rep-job",
        chapter: "chapter-3",
        command: ["node", "-e", ""],
        inputs: [],
        outputs: ["outputs/comparison.csv"],
        design_count: 1,
        run_count: 0,
      },
    ],
    bindings: [
      {
        chapter: "chapter-4",
        exhibit: "Table 2",
        produced_by_job: "rep-job",
        output_files: ["outputs/comparison.csv"],
      },
    ],
    disagreements: [
      {
        id: "dis-cross-ch",
        chapter: "chapter-4",
        exhibit: "Table 2",
        reported: "0.01",
        computed: "0.09",
        status: "explained",
        hypotheses: [
          { side: "ours", statement: "Check formula", tested: true, outcome: "Checked SPSS formula for N=734" },
          { side: "draft", statement: "Check printed cell", tested: true, outcome: "Printed 0.01" },
        ],
        resolution: "Typo in table",
      },
      {
        id: "dis-bad-status",
        chapter: "chapter-3",
        exhibit: "p. 45",
        reported: "p = .036",
        computed: "p = .0425",
        status: "confirmed_draft_bug",
        hypotheses: [
          { side: "ours", statement: "Check F test", tested: true, outcome: "Exact p is 0.0425" },
          { side: "draft", statement: "Check prose", tested: true, outcome: "Printed .036" },
        ],
        resolution: "Typo",
      },
    ],
  };

  const dir = mkdtempSync(join(tmpdir(), "tw-gates-cross-"));
  try {
    const res = auditIncomingBundle(dir, bundle, manifest);
    assert.equal(res.downgradedDisagreements.length, 2);
    const cross = res.downgradedDisagreements.find((d) => d.id === "dis-cross-ch");
    assert.equal(cross?.gate, "unexecuted_job_output");
    const bad = res.downgradedDisagreements.find((d) => d.id === "dis-bad-status");
    assert.equal(bad?.gate, "invalid_status");
    assert.ok(res.warnings.some((w) => w.includes("Unrecognized disagreement status")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("run/rehearse update run_count + refresh VERIFICATION-APPENDIX.md, verifyChapter blocks open disagreements, and extended AI prompt works", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tw-lifecycle-fixes-"));
  try {
    writeFileSync(join(dir, "ch1.md"), "# Chapter 1\nResults: F(1, 437) = 4.14, p = .036.\n", "utf8");
    writeFileSync(
      join(dir, "script.mjs"),
      'import fs from "node:fs"; fs.mkdirSync("outputs", { recursive: true }); fs.writeFileSync("outputs/out.csv", "a,b\\n1,2\\n");\n',
      "utf8",
    );
    await saveManifest(dir, {
      schema_version: 1,
      mode: "external_replication",
      title: "Lifecycle Test",
      author: "Tester",
      doi: "10.12794/metadc1833419",
      root_document: "ch1.md",
      engine: { pubbug_bin: "auto", allow_network: false },
      chapters: [
        {
          id: "ch-1",
          title: "Chapter 1",
          status: "drafting",
          sources: ["ch1.md"],
          supplements: [],
          checks: ["inventory", "audit"],
          bindings: [{ exhibit: "Table 1", produced_by_job: "job-1", output_files: ["outputs/out.csv"], pinned_output_sha256: "" }],
          lean_dirs: [],
        },
      ],
      jobs: [
        {
          id: "job-1",
          chapter: "ch-1",
          runtime: "local_shell",
          command: [process.execPath, "script.mjs"],
          inputs: ["script.mjs"],
          outputs: ["outputs/out.csv"],
          design_count: 1,
          run_count: 0,
        },
      ],
      invariants: { expected_samples: [], allow_partial_chapters: true },
      blockers: [],
      disagreements: [
        {
          id: "dis-1",
          chapter: "ch-1",
          exhibit: "Table 1",
          reported: "p = .036",
          computed: "p = .0425",
          source_detector: "statcheck",
          status: "open",
          hypotheses: [],
          resolution: "",
        },
      ],
    });
    writeFileSync(join(dir, "VERIFICATION-APPENDIX.md"), "STALE_PLACEHOLDER\n", "utf8");

    // 1. Run job -> updates run_count to 1 and refreshes VERIFICATION-APPENDIX.md
    const runLog = await runDeclaredJob(dir, "job-1", { approve: true });
    assert.equal(runLog.exitCode, 0);
    const { manifest: m1 } = await loadManifest(dir);
    assert.equal(m1.jobs[0].run_count, 1);
    const appendix1 = readFileSync(join(dir, "VERIFICATION-APPENDIX.md"), "utf8");
    assert.ok(!appendix1.includes("STALE_PLACEHOLDER"));
    assert.ok(appendix1.includes("1 of 1"));

    // 2. Rehearse job -> deterministic and keeps run_count = 1
    const reh = await rehearseDeclaredJob(dir, "job-1", { approve: true });
    assert.equal(reh.deterministic, true);
    const appendix2 = readFileSync(join(dir, "VERIFICATION-APPENDIX.md"), "utf8");
    assert.ok(appendix2.includes("deterministic"));

    // 3. verifyChapter blocks while open disagreement exists, succeeds with { force: true }
    await assert.rejects(() => verifyChapter(dir, "ch-1"), /open disagreement/i);
    const verified = await verifyChapter(dir, "ch-1", { force: true });
    assert.equal(verified.status, "verified");

    // 4. Extended prompt includes replication study guidance and valid status list
    const extPrompt = buildClientCopyPrompt(dir, { manifest: m1 }, { mode: "extended" });
    assert.ok(extPrompt.includes("EXTENDED REPLICATION STUDY GOALS"));
    assert.ok(extPrompt.includes("fixed_in_prose"));
    assert.ok(extPrompt.includes("10.12794/metadc1833419"));

    // 5. Server metadata & PubBug handoff routes work cleanly
    const handler = createWorkbenchHandler(dir);
    const callRoute = (method, path, body) =>
      new Promise((resolvePromise) => {
        const chunks = [];
        const raw = body ? JSON.stringify(body) : "";
        const req = {
          method,
          url: path,
          headers: { host: "127.0.0.1:4321", "content-type": "application/json" },
          async *[Symbol.asyncIterator]() {
            if (raw) yield Buffer.from(raw);
          },
        };
        const res = {
          statusCode: 200,
          writeHead(code) { this.statusCode = code; },
          end(data) {
            if (data) chunks.push(Buffer.from(data));
            resolvePromise({ statusCode: this.statusCode, json: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
          },
        };
        handler(req, res);
      });

    const metaRes = await callRoute("POST", "/api/metadata", {
      doi: "https://digital.library.unt.edu/ark:/67531/metadc984216/",
    });
    assert.equal(metaRes.statusCode, 200);
    assert.equal(metaRes.json.doi, "10.12794/metadc984216");

    const handoffRes = await callRoute("POST", "/api/pubbug/handoff", {
      disagreementId: "dis-1",
    });
    assert.equal(handoffRes.statusCode, 200);
    assert.equal(handoffRes.json.eligible, true);
    assert.equal(handoffRes.json.doi, "10.12794/metadc984216");
    assert.ok(handoffRes.json.url.startsWith("https://pubbug.org/"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
