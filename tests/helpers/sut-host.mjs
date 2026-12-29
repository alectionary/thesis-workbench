/**
 * Milestones 3–4 System-Under-Test (SUT) barrel: host surfaces (CLI, Hub, AI Runner, HTTP Server).
 *
 * SINGLE-PR PARITY SWITCH:
 * - Default (`SUT_TARGET=local`): loads `thesis-workbench/src/*.mjs` and `bin/thesis-workbench.mjs`.
 * - Parity (`SUT_TARGET=pubbug`): loads `dnncha/pubbug/src/lib/dissertation-workspace/*`,
 *   `src/lib/net-safety.ts`, and `bin/dissertation.mjs` + `bin/pubbug.mjs dissertation`.
 */
import { join } from "node:path";
import { REPO_ROOT } from "./pubbug-locator.mjs";
import {
  isPubBugTarget,
  loadPubBugEsmModule,
  loadPubBugTsModule,
  resolvePubBugRoot,
} from "./sut-target.mjs";

const pubbugMode = isPubBugTarget();

const hubMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/hub")
  : await import("../../src/hub.mjs");
const netSafetyMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/net-safety")
  : hubMod;
const aiRunnerMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/ai-runner")
  : await import("../../src/ai-runner.mjs");
const serverMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/server")
  : await import("../../src/server.mjs");
const cliMod = pubbugMode
  ? await loadPubBugEsmModule("bin/dissertation.mjs")
  : await import("../../bin/thesis-workbench.mjs");

export const {
  clearAllLocalProjects,
  clearProjectCache,
  createProjectFromUpload,
  createProjectFromUrl,
  deleteLocalProject,
  discoverPdfFromHtml,
  getDefaultWorkspaceDir,
  listHubProjects,
} = hubMod;
export const isBlockedHost = hubMod.isBlockedHost ?? netSafetyMod.isBlockedHost;
export const {
  buildClientCopyPrompt,
  detectAiBackend,
  detectAiBackends,
  HARNESS_SPECS,
  loadSettings,
  runAutonomousAnalysis,
  runAutonomousGeminiAnalysis,
  runSpawnWithStdin,
  saveSettings,
} = aiRunnerMod;
export const { createWorkbenchHandler, startUiServer } = serverMod;
export const runCli = cliMod.runDissertationCli ?? cliMod.runCli;

export const CLI_INVOCATION = Object.freeze(
  pubbugMode
    ? {
        command: process.execPath,
        baseArgs: [join(resolvePubBugRoot(), "bin", "pubbug.mjs"), "dissertation"],
      }
    : {
        command: process.execPath,
        baseArgs: [join(REPO_ROOT, "bin", "thesis-workbench.mjs")],
      },
);
