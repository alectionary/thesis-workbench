/**
 * Convenience aggregator barrel re-exporting all 3 phase-aligned SUT barrels.
 *
 * Individual test files should import the narrowest phase barrel they need:
 * - Phase 1 (pure domain): `tests/helpers/sut-domain.mjs`
 * - Phase 2 (workflow/orchestrator/exports/engine): `tests/helpers/sut-workflow.mjs`
 * - Phases 3–4 (CLI/Hub/AI runner/HTTP server): `tests/helpers/sut-host.mjs`
 */
export * from "./sut-workflow.mjs";
export * from "./sut-host.mjs";
