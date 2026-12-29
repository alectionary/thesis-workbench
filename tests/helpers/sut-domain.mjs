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
const egressMod = pubbugMode
  ? await loadPubBugTsModule("@/lib/dissertation-workspace/egress")
  : gatesMod;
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

export const { parseYaml, stringifyYaml } = yamlMod;
export const {
  computeChapterCacheKey,
  evaluateChapterStaleness,
  hashFileList,
  hashFilesCombined,
  sha256File,
} = hashGraphMod;
export const {
  attachUpstreamStaleness,
  evaluateJobLineage,
  hashJobInputsAndCommand,
} = lineageMod;
export const {
  auditIncomingBundle,
  BUNDLE_SCHEMA,
  evaluateTwoHypothesisRubric,
} = gatesMod;
export const scanOutboundEgress = egressMod.scanOutboundEgress ?? gatesMod.scanOutboundEgress;
export const {
  buildCleanRehearsalEnv,
  rehearseJobDeterminism,
  scanProjectPreflight,
  scanScriptPreflight,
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
  buildTypedProofFromFinding,
  extractDoiFromUrl,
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
