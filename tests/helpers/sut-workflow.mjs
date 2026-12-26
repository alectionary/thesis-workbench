/**
 * Phase 2 System-Under-Test (SUT) barrel: stateful workflow, exports & engine adapter.
 *
 * MIGRATION GUIDE (Phase 2):
 * Update this file to point at `dnncha/pubbug`'s `src/lib/dissertation-workspace/*.ts`
 * (via `scripts/load-engine.mjs`) and `InProcessPubBugEngineAdapter`. This barrel has
 * ZERO Phase 3–4 host dependencies (`hub`, `ai-runner`, `server`, `bin/*`).
 */

export * from "./sut-domain.mjs";

export {
  importReplicationPlan,
  initProject,
  loadManifest,
  normalizeManifest,
  saveManifest,
  validateManifest,
} from "../../src/manifest.mjs";
export {
  buildAiDisclosure,
  exportStandardArtifact,
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
} from "../../src/exporters.mjs";
export {
  DEFAULT_DOSSIER_FILENAME,
  exportDossier,
  generateDossierMarkdown,
} from "../../src/dossier.mjs";
export {
  applyBundle,
  buildAiHelperPrompt,
  extractBundleFromText,
} from "../../src/ai-helper.mjs";
export {
  getProjectStatus,
  rehearseDeclaredJob,
  runChecks,
  runDeclaredJob,
  runProjectPreflight,
  verifyChapter,
} from "../../src/orchestrator.mjs";
export { PubBugAdapter, resolvePubBugInvocation } from "../../src/pubbug-adapter.mjs";
