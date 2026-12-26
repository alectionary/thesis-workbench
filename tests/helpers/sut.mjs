/**
 * Single System-Under-Test (SUT) import barrel for all Thesis Workbench tests.
 *
 * MIGRATION GUIDE:
 * When migrating Thesis Workbench modules into production `dnncha/pubbug`
 * (e.g., `src/lib/dissertation-workspace/*.ts` loaded via `scripts/load-engine.mjs`),
 * update ONLY the re-exports and constants in this file rather than rewriting
 * import paths across 18+ test files.
 */

// --- Pure Domain Modules (Tier 1: PORTABLE) ---
export { parseYaml, stringifyYaml } from "../../src/yaml.mjs";
export {
  computeChapterCacheKey,
  evaluateChapterStaleness,
  hashFileList,
  hashFilesCombined,
  sha256File,
} from "../../src/hash-graph.mjs";
export {
  attachUpstreamStaleness,
  evaluateJobLineage,
  hashJobInputsAndCommand,
} from "../../src/lineage.mjs";
export {
  importReplicationPlan,
  initProject,
  loadManifest,
  MANIFEST_FILENAME,
  normalizeManifest,
  saveManifest,
  STATE_DIRNAME,
  VALID_CHAPTER_STATUSES,
  VALID_DISAGREEMENT_STATUSES,
  VALID_MODES,
  validateManifest,
} from "../../src/manifest.mjs";
export {
  auditIncomingBundle,
  evaluateTwoHypothesisRubric,
  scanOutboundEgress,
} from "../../src/gates.mjs";
export {
  buildCleanRehearsalEnv,
  rehearseJobDeterminism,
  scanProjectPreflight,
  scanScriptPreflight,
} from "../../src/preflight.mjs";
export {
  computeChapterBindingCoverage,
  computeProjectBindingCoverage,
  normalizeExhibitLabel,
} from "../../src/provenance.mjs";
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
  BUNDLE_SCHEMA,
  extractBundleFromText,
} from "../../src/ai-helper.mjs";

// --- Workflow Orchestration (Tier 2: CONTRACT) ---
export {
  getProjectStatus,
  rehearseDeclaredJob,
  runChecks,
  runDeclaredJob,
  runProjectPreflight,
  verifyChapter,
} from "../../src/orchestrator.mjs";

// --- Integration Seam Adapters (Tier 3: ADAPTER-SEAM) ---
export { PubBugAdapter, resolvePubBugInvocation } from "../../src/pubbug-adapter.mjs";
export {
  clearAllLocalProjects,
  clearProjectCache,
  createProjectFromUpload,
  createProjectFromUrl,
  deleteLocalProject,
  discoverPdfFromHtml,
  getDefaultWorkspaceDir,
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

// --- Standalone Host Surfaces (Tier 4: STANDALONE-HOST) ---
export { createWorkbenchHandler, startUiServer } from "../../src/server.mjs";
export { runCli } from "../../bin/thesis-workbench.mjs";
