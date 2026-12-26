// @tier ADAPTER-SEAM
// @module src/ai-runner.mjs
import assert from "node:assert/strict";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import test from "node:test";
import {
  buildClientCopyPrompt,
  detectAiBackends,
  HARNESS_SPECS,
  loadSettings,
  runAutonomousAnalysis,
  runSpawnWithStdin,
  saveSettings,
} from "../helpers/sut-host.mjs";
import { BUNDLE_SCHEMA, initProject, STATE_DIRNAME } from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { buildSyntheticPdf, withTempDir, writeExecutableScript, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

test("loadSettings and saveSettings merge patches, handle corrupt JSON, and apply 0o600 permissions", async () => {
  await withTempDir("thesis-wb-settings-", async (dir) => {
    const settingsPath = join(dir, "nested", "settings.json");
    assert.deepEqual(await loadSettings(settingsPath), {});

    await saveSettings({ geminiModel: "gemini-2.5-flash" }, settingsPath);
    await saveSettings({ preferredHarness: "claude" }, settingsPath);
    const loaded = await loadSettings(settingsPath);
    assert.deepEqual(loaded, { geminiModel: "gemini-2.5-flash", preferredHarness: "claude" });

    if (process.platform !== "win32") {
      assert.equal(statSync(settingsPath).mode & 0o777, 0o600);
    }

    writeFileSync(settingsPath, "{ broken json", "utf8");
    assert.deepEqual(await loadSettings(settingsPath), {});
  });
});

test("HARNESS_SPECS builds valid invocations for all supported local CLI harnesses", () => {
  const ids = new Set(HARNESS_SPECS.map((s) => s.id));
  for (const required of ["antigravity", "gemini", "claude", "codex", "grokbuild", "opencode"]) {
    assert.ok(ids.has(required), `Missing required harness spec: ${required}`);
  }
  for (const spec of HARNESS_SPECS) {
    const inv = spec.buildInvocation(`/fake/${spec.binaries[0]}`, "Check thesis");
    assert.equal(inv.cmd, `/fake/${spec.binaries[0]}`);
    assert.ok(Array.isArray(inv.args) && inv.args.length >= 1);
    const hasPrompt = inv.stdin === "Check thesis" || inv.args.includes("Check thesis");
    assert.equal(hasPrompt, true, `${spec.id} must pass prompt via args or stdin`);
  }
});

test("detectAiBackends honors isolated searchPath, env keys, and saved preferredHarness", async () => {
  await withTempDir("thesis-wb-detect-", async (dir) => {
    const settingsPath = join(dir, "settings.json");
    const binDir = join(dir, "bin");

    // 1. Nothing installed, no API key
    const empty = await detectAiBackends({ settingsPath, searchPath: "", env: {} });
    assert.equal(empty.configured, false);
    assert.equal(empty.defaultBackend, "none");
    assert.deepEqual(empty.harnesses, []);
    assert.equal(empty.hasGeminiApiKey, false);

    // 2. API key only => gemini_api default
    const keyOnly = await detectAiBackends({
      settingsPath,
      searchPath: "",
      env: { GEMINI_API_KEY: "test-key" },
    });
    assert.equal(keyOnly.configured, true);
    assert.equal(keyOnly.defaultBackend, "gemini_api");
    assert.equal(keyOnly.hasGeminiApiKey, true);

    // 3. Fake claude + gemini binaries on isolated searchPath
    const ext = process.platform === "win32" ? ".cmd" : "";
    writeExecutableScript(join(binDir, `gemini${ext}`), "#!/bin/sh\necho ok\n");
    writeExecutableScript(join(binDir, `claude${ext}`), "#!/bin/sh\necho ok\n");
    await saveSettings({ preferredHarness: "claude" }, settingsPath);

    const both = await detectAiBackends({ settingsPath, searchPath: binDir, env: {} });
    assert.equal(both.configured, true);
    assert.equal(both.defaultBackend, "claude");
    assert.deepEqual(both.harnesses.map((h) => h.id), ["gemini", "claude"]);
  });
});

test("runSpawnWithStdin parses agy-ndjson progress events, pipes stdin, and enforces timeouts/cancellation", async () => {
  await withTempDir("thesis-wb-spawn-", async (dir) => {
    // 1. agy-ndjson stream parsing
    const ndjsonEvents = [
      JSON.stringify({ event: "init" }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 1,
          step_type: "tool",
          state: "ACTIVE",
          tool_name: "read_file",
          tool_info: { parameters: { Path: "chapters/ch1.md" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 1,
          step_type: "tool",
          state: "DONE",
          duration_seconds: 0.4,
          tool_name: "read_file",
          tool_info: { parameters: { Path: "chapters/ch1.md" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 2,
          step_type: "tool",
          state: "ACTIVE",
          tool_name: "list_dir",
          tool_info: { parameters: { DirectoryPath: "chapters" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 3,
          step_type: "tool",
          state: "ACTIVE",
          tool_name: "grep_search",
          tool_info: { parameters: { Query: "Table 1.1" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 4,
          step_type: "tool",
          state: "WAITING",
          tool_name: "run_command",
          tool_info: { parameters: { CommandLine: "Rscript simulation/fit.R" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 5,
          step_type: "tool",
          state: "ACTIVE",
          tool_name: "write_to_file",
          tool_info: { parameters: { TargetFile: "simulation/fit.R" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 6,
          step_type: "agent_response",
          text_delta: "Drafting..." + "x".repeat(1600),
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 6,
          step_type: "agent_response",
          state: "DONE",
          duration_seconds: 1.2,
        },
      }),
      JSON.stringify({ event: "result", result: { response: "FINAL_BUNDLE_TEXT" } }),
    ].join("\\n") + "\\n";

    const progress = [];
    const ndRes = await runSpawnWithStdin(
      process.execPath,
      ["-e", `process.stderr.write("stderr status\\n"); process.stdout.write(${JSON.stringify(ndjsonEvents.replace(/\\n/g, "\n"))});`],
      {
        cwd: dir,
        env: process.env,
        stdinText: null,
        streamFormat: "agy-ndjson",
        onProgress: (m) => progress.push(m),
      },
    );
    assert.equal(ndRes.stdout, "FINAL_BUNDLE_TEXT");
    assert.ok(progress.some((m) => /Connected to Google Antigravity/i.test(m)));
    assert.ok(progress.some((m) => /Reading chapters\/ch1\.md/i.test(m)));
    assert.ok(progress.some((m) => /Listing files in chapters/i.test(m)));
    assert.ok(progress.some((m) => /Searching for "Table 1\.1"/i.test(m)));
    assert.ok(progress.some((m) => /Waiting on permission/i.test(m)));
    assert.ok(progress.some((m) => /Drafting simulation\/fit\.R/i.test(m)));
    assert.ok(progress.some((m) => /Completed reasoning step/i.test(m)));
    assert.ok(progress.some((m) => /stderr status/i.test(m)));
    assert.ok(progress.some((m) => /Received analysis/i.test(m)));

    // 2. Stdin piping
    const echoRes = await runSpawnWithStdin(
      process.execPath,
      ["-e", "let s=''; process.stdin.on('data', d => s+=d); process.stdin.on('end', () => process.stdout.write('GOT:' + s));"],
      { cwd: dir, env: process.env, stdinText: "hello-thesis" },
    );
    assert.equal(echoRes.stdout, "GOT:hello-thesis");

    // 3. Idle timeout
    await assert.rejects(
      () =>
        runSpawnWithStdin(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], {
          cwd: dir,
          env: process.env,
          idleTimeoutMs: 60,
          timeoutMs: 2000,
        }),
      /no activity/i,
    );

    // 4. Hard safety timeout (periodic stdout keeps idle timer alive until hard timer triggers)
    await assert.rejects(
      () =>
        runSpawnWithStdin(
          process.execPath,
          ["-e", "setInterval(() => process.stdout.write('tick\\n'), 20);"],
          {
            cwd: dir,
            env: process.env,
            idleTimeoutMs: 5000,
            timeoutMs: 90,
          },
        ),
      /safety limit/i,
    );

    // 5. Non-zero exit with empty stdout rejects with stderr diagnostic
    await assert.rejects(
      () =>
        runSpawnWithStdin(process.execPath, ["-e", "console.error('cli crash'); process.exit(2);"], {
          cwd: dir,
          env: process.env,
        }),
      /exited 2.*cli crash/i,
    );

    // 6. External cancellation via onChild
    await assert.rejects(
      () =>
        runSpawnWithStdin(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], {
          cwd: dir,
          env: process.env,
          onChild: (child) => setTimeout(() => child.kill("SIGTERM"), 40),
        }),
      /cancelled/i,
    );
  });
});

test("runAutonomousAnalysis supports needsSetup error, gemini_api (with PDF), and local harness execution", async () => {
  await withTempDir("thesis-wb-autorun-", async (dir) => {
    const settingsPath = join(dir, "settings.json");
    const binDir = join(dir, "fake-bin");
    writeFixtureFiles(dir, {
      "chapters/ch1.md": "# Chapter 1\n\nWe observed 10 of 20 (50.0%).\n",
      "chapters/ch2.pdf": buildSyntheticPdf([{ lines: ["Chapter 2: PDF"] }]),
    });

    const adapter = new FakePubBugAdapter();
    await initProject(dir, { adapter });

    // 1. No backends or API key => needsSetup error; explicit gemini_api without key => needsSetup; uninstalled harness => error
    await assert.rejects(
      () => runAutonomousAnalysis(dir, { settingsPath, searchPath: "", env: {}, adapter }),
      (err) => err.needsSetup === true,
    );
    await assert.rejects(
      () => runAutonomousAnalysis(dir, { backend: "gemini_api", settingsPath, searchPath: "", env: {}, adapter }),
      (err) => err.needsSetup === true,
    );
    await assert.rejects(
      () => runAutonomousAnalysis(dir, { backend: "codex", settingsPath, searchPath: "", env: {}, adapter }),
      /not installed/i,
    );

    // 1b. Empty model response fails cleanly
    await assert.rejects(
      () =>
        runAutonomousAnalysis(dir, {
          backend: "gemini_api",
          apiKeyOverride: "fake-key",
          settingsPath,
          searchPath: "",
          env: {},
          adapter,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            async json() {
              return { candidates: [{ content: { parts: [{ text: "   " }] } }] };
            },
          }),
        }),
      /empty response/i,
    );

    // 2. Gemini API with inline PDF part + error handling
    let capturedBody = null;
    await assert.rejects(
      () =>
        runAutonomousAnalysis(dir, {
          backend: "gemini_api",
          apiKeyOverride: "fake-key",
          settingsPath,
          searchPath: "",
          env: {},
          adapter,
          fetchImpl: async () => ({
            ok: false,
            status: 429,
            async json() {
              return { error: { message: "Quota exceeded" } };
            },
          }),
        }),
      /Quota exceeded/,
    );

    const apiRes = await runAutonomousAnalysis(dir, {
      backend: "gemini_api",
      apiKeyOverride: "fake-key",
      settingsPath,
      searchPath: "",
      env: {},
      adapter,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(init.body);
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
                          schema: BUNDLE_SCHEMA,
                          summary: "Gemini API check complete",
                          files: [{ path: "simulation/api_check.R", content: "set.seed(1)\n" }],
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
    assert.equal(apiRes.ok, true);
    assert.ok(capturedBody.contents[0].parts.some((p) => p.inline_data?.mime_type === "application/pdf"));
    assert.ok(existsSync(join(dir, "simulation", "api_check.R")));
    assert.equal((await loadSettings(settingsPath)).preferredHarness, "gemini_api");

    // 3. Local harness execution (mocked spawnRunner with fake binary on isolated searchPath)
    const ext = process.platform === "win32" ? ".cmd" : "";
    writeExecutableScript(join(binDir, `claude${ext}`), "#!/bin/sh\necho ok\n");
    const harnessRes = await runAutonomousAnalysis(dir, {
      backend: "claude",
      settingsPath,
      searchPath: `${binDir}${delimiter}`,
      env: {},
      adapter,
      spawnRunner: async (cmd, args, opts) => {
        assert.match(cmd, /claude/);
        // Standalone thesis-workbench sets cwd=projectDir; under MIGRATION-PLAN.md D6, pubbug-studio defaults to an empty lockdown dir.
        assert.equal(opts.cwd, dir);
        assert.ok(typeof opts.stdinText === "string" && opts.stdinText.includes(BUNDLE_SCHEMA));
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            schema: BUNDLE_SCHEMA,
            summary: "Local harness pass",
            files: [{ path: "simulation/local_check.R", content: "set.seed(2)\n" }],
          }),
          stderr: "",
        };
      },
    });
    assert.equal(harnessRes.ok, true);
    assert.equal(harnessRes.backend, "claude");
    assert.ok(existsSync(join(dir, "simulation", "local_check.R")));

    // 4. Client copy prompt points to <STATE_DIRNAME>/inbox/analysis-bundle.json and supports extended replication mode
    const copyPrompt = buildClientCopyPrompt(dir, harnessRes.status);
    assert.ok(copyPrompt.includes(join(STATE_DIRNAME, "inbox", "analysis-bundle.json")));
    const extPrompt = buildClientCopyPrompt(
      dir,
      { manifest: { ...harnessRes.status.manifest, doi: "10.12794/metadc1833419" } },
      { mode: "extended" },
    );
    assert.ok(extPrompt.includes("EXTENDED REPLICATION STUDY GOALS"));
    assert.ok(extPrompt.includes("fixed_in_prose"));
    assert.ok(extPrompt.includes("10.12794/metadc1833419"));
  });
});
