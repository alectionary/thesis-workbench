/**
 * Milestone 1 System-Under-Test (SUT) barrel: pure, zero-subprocess domain modules.
 *
 * SINGLE-PR PARITY SWITCH:
 * - Default (`SUT_TARGET=local`): loads `thesis-workbench/src/*.mjs`.
 * - Parity (`SUT_TARGET=pubbug`): loads `dnncha/pubbug/src/lib/dissertation-workspace/*.ts`
 *   via `scripts/load-engine.mjs` with zero manual edits.
 *
 * Intentionally imports ZERO workflow/host modules (`manifest`, `project-status`,
 * `orchestrator`, `dossier`, `exporters`, `ai-helper`, `pubbug-adapter`, `hub`,
 * `ai-runner`, `server`, `bin/*`) so Milestone 1 pure domain invariants remain
 * strictly acyclic and isolated.
 */
import { isPubBugTarget, loadPubBugTsModule } from "./sut-target.mjs";

const pubbugMode = isPubBugTarget();

const yamlMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/yaml")
  : await import("../../src/yaml.mjs");
const hashGraphMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/hash-graph")
  : await import("../../src/hash-graph.mjs");
const lineageMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/lineage")
  : await import("../../src/lineage.mjs");
const gatesMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/gates")
  : await import("../../src/gates.mjs");
const preflightMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/preflight")
  : await import("../../src/preflight.mjs");
const provenanceMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/provenance")
  : await import("../../src/provenance.mjs");
const handoffMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/pubbug-handoff")
  : await import("../../src/pubbug-handoff.mjs");
const constantsMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/types")
  : await import("../../src/constants.mjs");
const workspaceStoreMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/workspace-store")
  : await import("../../src/workspace-store.mjs");
const nodeWorkspaceStoreMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/node-workspace-store")
  : await import("../../src/node-workspace-store.mjs");

export const { parseYaml, stringifyYaml } = yamlMod;
export const {
  computeChapterCacheKey,
  computeChapterCacheKeyAsync,
  evaluateChapterStaleness,
  evaluateChapterStalenessFromStore,
  hashFileList,
  hashFileListFromStore,
  hashFilesCombined,
  hashFilesCombinedFromStore,
  sha256File,
  sha256Text,
} = hashGraphMod;
export const {
  attachUpstreamStaleness,
  attachUpstreamStalenessFromStore,
  evaluateJobLineage,
  evaluateJobLineageFromStore,
  hashJobInputsAndCommand,
  hashJobInputsAndCommandFromStore,
} = lineageMod;
export const {
  auditIncomingBundle,
  auditIncomingBundleFromStore,
  auditIncomingBundlePure,
  BUNDLE_SCHEMA,
  evaluateTwoHypothesisRubric,
  scanOutboundEgress,
} = gatesMod;
export const {
  buildCleanRehearsalEnv,
  rehearseJobDeterminism,
  scanProjectPreflight,
  scanProjectPreflightFromStore,
  scanScriptPreflight,
  scanScriptPreflightPure,
} = preflightMod;
export const {
  aggregatePageCoverage,
  buildCoverageWarning,
  computeChapterBindingCoverage,
  computeProjectBindingCoverage,
  extractAuditPageCoverage,
  normalizeExhibitLabel,
  SKIPPED_PAGES_WARNING_THRESHOLD,
} = provenanceMod;
export const {
  buildPubBugHandoff,
  buildPubBugScreenHandoff,
  buildTypedProofFromFinding,
  extractDoiFromUrl,
  extractProjectReferenceIdentifiersFromStore,
  extractReferenceIdentifiers,
  isValidPubBugDoi,
  normalizeDoi,
} = handoffMod;
export const {
  MANIFEST_FILENAME,
  STATE_DIRNAME,
  VALID_CHAPTER_STATUSES,
  VALID_DISAGREEMENT_STATUSES,
  VALID_MODES,
} = constantsMod;
export const {
  basenameRel,
  extnameRel,
  isWorkspaceStore,
  MemoryWorkspaceStore,
  normalizeRelPath,
  resolveContainedRelPath,
  sha256Bytes,
  sha256TextAsync,
  toBase64UrlUtf8,
  utf8ByteLength,
} = workspaceStoreMod;
export const { NodeWorkspaceStore } = nodeWorkspaceStoreMod;
