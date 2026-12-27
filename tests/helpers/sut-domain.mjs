/**
 * Phase 1 System-Under-Test (SUT) barrel: pure, zero-subprocess domain modules.
 *
 * MIGRATION GUIDE (Phase 1):
 * This barrel intentionally imports ZERO Phase 2–4 modules (`orchestrator`, `dossier`,
 * `exporters`, `ai-helper`, `hub`, `ai-runner`, `server`, `bin/*`) so Phase 1 pure
 * domain tests (`yaml`, `hash-graph`, `lineage`, `gates`, `preflight`, `provenance`)
 * can run in `dnncha/pubbug` as soon as `src/lib/dissertation-workspace/*.ts` Phase 1
 * files are ported — before any orchestrator, CLI, or Studio code exists.
 */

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
  auditIncomingBundle,
  BUNDLE_SCHEMA,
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
  aggregatePageCoverage,
  buildCoverageWarning,
  computeChapterBindingCoverage,
  computeProjectBindingCoverage,
  extractAuditPageCoverage,
  normalizeExhibitLabel,
  SKIPPED_PAGES_WARNING_THRESHOLD,
} from "../../src/provenance.mjs";
export {
  buildPubBugHandoff,
  buildTypedProofFromFinding,
  extractDoiFromUrl,
  isValidPubBugDoi,
  normalizeDoi,
} from "../../src/pubbug-handoff.mjs";
export {
  MANIFEST_FILENAME,
  STATE_DIRNAME,
  VALID_CHAPTER_STATUSES,
  VALID_DISAGREEMENT_STATUSES,
  VALID_MODES,
} from "../../src/constants.mjs";
