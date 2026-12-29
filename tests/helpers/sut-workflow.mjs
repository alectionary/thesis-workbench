/**
 * Milestone 2 System-Under-Test (SUT) barrel: stateful workflow, exports & engine adapter.
 *
 * SINGLE-PR PARITY SWITCH:
 * - Default (`SUT_TARGET=local`): loads `thesis-workbench/src/*.mjs`.
 * - Parity (`SUT_TARGET=pubbug`): loads `dnncha/pubbug/src/lib/dissertation-workspace/*.ts`
 *   (with `InProcessPubBugEngineAdapter`) via `scripts/load-engine.mjs`.
 *
 * Intentionally imports ZERO Milestone 3–4 host modules (`hub`, `ai-runner`, `server`, `bin/*`).
 */
import { isPubBugTarget, loadPubBugTsModule } from "./sut-target.mjs";

export * from "./sut-domain.mjs";

const pubbugMode = isPubBugTarget();

const manifestMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/manifest")
  : await import("../../src/manifest.mjs");
const exportersMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/exporters")
  : await import("../../src/exporters.mjs");
const dossierMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/dossier")
  : await import("../../src/dossier.mjs");
const aiHelperMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/ai-helper")
  : await import("../../src/ai-helper.mjs");
const orchestratorMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/orchestrator")
  : await import("../../src/orchestrator.mjs");
const projectStatusMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/project-status")
  : orchestratorMod;
const adapterMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/engine-adapter")
  : await import("../../src/pubbug-adapter.mjs");

export const {
  importReplicationPlan,
  initProject,
  loadManifest,
  normalizeManifest,
  saveManifest,
  validateManifest,
} = manifestMod;
export const {
  buildAiDisclosure,
  exportStandardArtifact,
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
  renderStandardArtifact,
} = exportersMod;
export const {
  DEFAULT_DOSSIER_FILENAME,
  exportDossier,
  generateDossierMarkdown,
  renderDossierMarkdown,
} = dossierMod;
export const {
  applyBundle,
  buildAiHelperPrompt,
  extractBundleFromText,
} = aiHelperMod;
export const getProjectStatus =
  orchestratorMod.getProjectStatus ?? projectStatusMod.getProjectStatus;
export const {
  rehearseDeclaredJob,
  runAdHocFileCheck,
  runChecks,
  runDeclaredJob,
  runProjectPreflight,
  verifyChapter,
} = orchestratorMod;
export const PubBugAdapter = adapterMod.InProcessPubBugEngineAdapter ?? adapterMod.PubBugAdapter;
export const resolvePubBugInvocation = adapterMod.resolvePubBugInvocation;
