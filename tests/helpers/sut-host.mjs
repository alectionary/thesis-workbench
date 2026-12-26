/**
 * Phases 3–4 System-Under-Test (SUT) barrel: host surfaces (CLI, Hub, AI Runner, HTTP Server).
 *
 * MIGRATION GUIDE (Phases 3–4):
 * - Phase 3: Point `runCli` and `CLI_INVOCATION` at `dnncha/pubbug`'s `bin/dissertation.mjs`
 *   (e.g., `{ command: process.execPath, baseArgs: [pubbugBin, "dissertation"] }`).
 * - Phase 4: Point `hub`, `ai-runner`, and `server` exports at `src/lib/dissertation-workspace/*`
 *   or `bin/pubbug-studio.mjs` per MIGRATION-PLAN.md Section 2.4.
 */
import { join } from "node:path";
import { REPO_ROOT } from "./pubbug-locator.mjs";

export {
  clearAllLocalProjects,
  clearProjectCache,
  createProjectFromUpload,
  createProjectFromUrl,
  deleteLocalProject,
  discoverPdfFromHtml,
  getDefaultWorkspaceDir,
  isBlockedHost,
  listHubProjects,
} from "../../src/hub.mjs";
export {
  buildClientCopyPrompt,
  detectAiBackend,
  detectAiBackends,
  HARNESS_SPECS,
  loadSettings,
  runAutonomousAnalysis,
  runAutonomousGeminiAnalysis,
  runSpawnWithStdin,
  saveSettings,
} from "../../src/ai-runner.mjs";
export { createWorkbenchHandler, startUiServer } from "../../src/server.mjs";
export { runCli } from "../../bin/thesis-workbench.mjs";

export const CLI_INVOCATION = Object.freeze({
  command: process.execPath,
  baseArgs: [join(REPO_ROOT, "bin", "thesis-workbench.mjs")],
});
