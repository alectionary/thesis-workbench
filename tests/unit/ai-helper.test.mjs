// @tier PORTABLE
// @module src/ai-helper.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  applyBundle,
  buildAiHelperPrompt,
  extractBundleFromText,
} from "../../src/ai-helper.mjs";
import { normalizeManifest, saveManifest } from "../../src/manifest.mjs";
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
  assert.match(triageSecond.prompt, /thesis-workbench apply \.thesis-workbench\/agent-bundle\.json/);

  const refit = buildAiHelperPrompt({ task: "refit-r", status: { manifest: { title: "Clean", chapters: [], disagreements: [] } } });
  assert.equal(refit.egressScan.clean, true);
  assert.match(refit.prompt, /lavaan/);

  const digitize = buildAiHelperPrompt({ task: "digitize-table", status: { manifest: { title: "Clean", chapters: [], disagreements: [] } } });
  assert.match(digitize.prompt, /PASTE PRINTED TABLE TEXT/);
});

test("extractBundleFromText extracts last valid JSON fence, raw JSON, or R/CSV fallbacks", () => {
  assert.throws(() => extractBundleFromText("   "), /Paste the AI assistant's response first/i);

  const multiFence = [
    "```json",
    "{ invalid json }",
    "```",
    "```json",
    JSON.stringify({ schema: "THESIS_WORKBENCH_BUNDLE_V1", summary: "first" }),
    "```",
    "```json",
    JSON.stringify({ schema: "THESIS_WORKBENCH_BUNDLE_V1", summary: "second" }),
    "```",
  ].join("\n");
  assert.equal(extractBundleFromText(multiFence).summary, "second");

  const rawJson = JSON.stringify({ schema: "THESIS_WORKBENCH_BUNDLE_V1", summary: "raw" });
  assert.equal(extractBundleFromText(rawJson).summary, "raw");

  const rFallback = extractBundleFromText("Here is your script:\n```r\nset.seed(1)\ncat('hi')\n```\n");
  assert.equal(rFallback.files[0].path, "simulation/ai_refit.R");
  assert.equal(rFallback.jobs[0].id, "ai-refit-r");

  const csvFallback = extractBundleFromText("Table:\n```csv\na,b\n1,2\n```\n");
  assert.equal(csvFallback.files[0].path, "outputs/ai_extracted_table.csv");

  assert.throws(() => extractBundleFromText("Just prose with no structured block."), /Could not find a THESIS_WORKBENCH_BUNDLE/i);
});

test("applyBundle refuses path traversal and disallowed executable extensions before writing anything", async () => {
  await withTempDir("thesis-wb-ai-safe-", async (dir) => {
    const manifest = normalizeManifest({
      title: "Safe Bundle Test",
      chapters: [{ id: "ch-1", title: "Ch 1", status: "planned" }],
    });
    await saveManifest(dir, manifest);

    await assert.rejects(
      () => applyBundle(dir, { files: [{ path: "../escape.R", content: "bad" }] }),
      /unsafe file path/i,
    );
    await assert.rejects(
      () => applyBundle(dir, { files: [{ path: "simulation/../../escape.csv", content: "bad" }] }),
      /unsafe file path/i,
    );
    assert.equal(existsSync(join(dir, "..", "escape.R")), false);

    for (const badPath of ["scripts/evil.sh", "scripts/evil.mjs", "scripts/evil.js", "ui/evil.html"]) {
      await assert.rejects(
        () => applyBundle(dir, { files: [{ path: badPath, content: "bad" }] }),
        /Unsupported file extension/i,
      );
      assert.equal(existsSync(join(dir, badPath)), false);
    }
  });
});
