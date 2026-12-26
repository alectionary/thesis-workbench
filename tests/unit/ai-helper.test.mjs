// @tier PORTABLE
// @module src/ai-helper.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  applyBundle,
  buildAiHelperPrompt,
  BUNDLE_SCHEMA,
  extractBundleFromText,
  loadManifest,
  normalizeManifest,
  saveManifest,
  STATE_DIRNAME,
} from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { withTempDir } from "../helpers/workspace-fixtures.mjs";

test("buildAiHelperPrompt covers all 3 tasks, agent modes, disagreement lookup, and outbound egress redaction", () => {
  const fakeHome = ["", "Users", "alice", "secret", "survey.csv"].join("/");
  const fakeKey = "AIza" + "SyAbCdEfGhIjKlMnOpQrStUvWxYz1234";
  const status = {
    manifest: {
      title: `Study from ${fakeHome}`,
      chapters: [{ id: "ch-1", title: "Chapter 1", status: "drafting" }],
      disagreements: [
        {
          id: "dis-1",
          chapter: "ch-1",
          exhibit: "Table 1.1",
          reported: `p = 0.05 (key ${fakeKey})`,
          computed: "p = 0.09",
          status: "open",
        },
        {
          id: "dis-2",
          chapter: "ch-1",
          exhibit: "Table 1.2",
          reported: "CFI = 0.96",
          computed: "CFI = 0.92",
          status: "open",
        },
      ],
      blockers: [],
    },
  };

  const triageWeb = buildAiHelperPrompt({ task: "triage-h1", status, disagreementId: "dis-1", agentMode: "web_chat" });
  assert.equal(triageWeb.egressScan.clean, false);
  assert.doesNotMatch(triageWeb.prompt, /alice|AIza/);
  assert.match(triageWeb.prompt, /\[REDACTED_HOME_PATH\]/);
  assert.match(triageWeb.prompt, /\[REDACTED_SECRET\]/);
  assert.match(triageWeb.prompt, /Apply & Auto-Update Report/);

  const triageSecond = buildAiHelperPrompt({ task: "triage-h1", status, disagreementId: "dis-2", agentMode: "local_agent" });
  assert.match(triageSecond.prompt, /Disagreement ID: dis-2/);
  assert.ok(triageSecond.prompt.includes(`${STATE_DIRNAME}/agent-bundle.json`));

  const refit = buildAiHelperPrompt({ task: "refit-r", status: { manifest: { title: "Clean", chapters: [], disagreements: [] } } });
  assert.equal(refit.egressScan.clean, true);
  assert.match(refit.prompt, /lavaan/);

  const digitize = buildAiHelperPrompt({ task: "digitize-table", status: { manifest: { title: "Clean", chapters: [], disagreements: [] } } });
  assert.match(digitize.prompt, /PASTE PRINTED TABLE TEXT/);
});

test("extractBundleFromText extracts last valid JSON fence, raw JSON, or R/CSV fallbacks", () => {
  assert.throws(() => extractBundleFromText("   "));

  const multiFence = [
    "```json",
    "{ invalid json }",
    "```",
    "```json",
    JSON.stringify({ schema: BUNDLE_SCHEMA, summary: "first" }),
    "```",
    "```json",
    JSON.stringify({ schema: BUNDLE_SCHEMA, summary: "second" }),
    "```",
  ].join("\n");
  assert.equal(extractBundleFromText(multiFence).summary, "second");

  const rawJson = JSON.stringify({ schema: BUNDLE_SCHEMA, summary: "raw" });
  assert.equal(extractBundleFromText(rawJson).summary, "raw");

  const rFallback = extractBundleFromText("Here is your script:\n```r\nset.seed(1)\ncat('hi')\n```\n");
  assert.equal(rFallback.files[0].path, "simulation/ai_refit.R");
  assert.equal(rFallback.jobs[0].id, "ai-refit-r");

  const csvFallback = extractBundleFromText("Table:\n```csv\na,b\n1,2\n```\n");
  assert.equal(csvFallback.files[0].path, "outputs/ai_extracted_table.csv");

  assert.throws(() => extractBundleFromText("Just prose with no structured block."), /bundle|json/i);
});

test("applyBundle refuses path traversal and disallowed executable extensions before writing anything", async () => {
  await withTempDir("thesis-wb-ai-safe-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    const manifest = normalizeManifest({
      title: "Safe Bundle Test",
      chapters: [{ id: "ch-1", title: "Ch 1", status: "planned" }],
    });
    await saveManifest(dir, manifest);

    await assert.rejects(
      () => applyBundle(dir, { files: [{ path: "../escape.R", content: "bad" }] }, { adapter }),
      /unsafe|outside|traversal/i,
    );
    await assert.rejects(
      () => applyBundle(dir, { files: [{ path: "simulation/../../escape.csv", content: "bad" }] }, { adapter }),
      /unsafe|outside|traversal/i,
    );
    assert.equal(existsSync(join(dir, "..", "escape.R")), false);

    for (const badPath of ["scripts/evil.sh", "scripts/evil.mjs", "scripts/evil.js", "ui/evil.html"]) {
      await assert.rejects(
        () => applyBundle(dir, { files: [{ path: badPath, content: "bad" }] }, { adapter }),
        /extension|unsupported/i,
      );
      assert.equal(existsSync(join(dir, badPath)), false);
    }
  });
});

test("applyBundle normalizes string commands and binding aliases and warns on empty commands or incomplete bindings", async () => {
  await withTempDir("thesis-wb-ai-norm-", async (dir) => {
    const adapter = new FakePubBugAdapter();
    const manifest = normalizeManifest({
      title: "Bundle Normalization Test",
      chapters: [{ id: "ch-1", title: "Ch 1", status: "drafting" }],
    });
    await saveManifest(dir, manifest);

    const res = await applyBundle(
      dir,
      {
        jobs: [
          {
            id: "job-str",
            chapter_id: "ch-1",
            command: "python3 scripts/run.py --label 'Table 1'",
            outputs: ["outputs/t1.csv"],
          },
          {
            id: "job-empty",
            chapter: "ch-1",
            outputs: ["outputs/t2.csv"],
          },
        ],
        bindings: [
          {
            chapter_id: "ch-1",
            exhibit: "Table 1",
            job_id: "job-str",
            output: "outputs/t1.csv",
          },
          {
            chapter: "ch-1",
            exhibit: "Table 2",
          },
        ],
      },
      { adapter },
    );

    assert.deepEqual(res.applied.bindingsAdded, ["ch-1:Table 1"]);
    assert.ok(
      res.applied.gateWarnings.some((w) => /job-empty/i.test(w) && /empty command/i.test(w)),
      "Expected warning for job with empty command",
    );
    assert.ok(
      res.applied.gateWarnings.some((w) => /Table 2/i.test(w) && /output_files/i.test(w)),
      "Expected warning for skipped binding missing output_files",
    );

    const { manifest: saved } = await loadManifest(dir);
    const jobStr = saved.jobs.find((j) => j.id === "job-str");
    assert.deepEqual(jobStr.command, ["python3", "scripts/run.py", "--label", "Table 1"]);
    assert.equal(jobStr.chapter, "ch-1");
    const binding = saved.chapters[0].bindings.find((b) => b.exhibit === "Table 1");
    assert.equal(binding.produced_by_job, "job-str");
    assert.deepEqual(binding.output_files, ["outputs/t1.csv"]);
  });
});
