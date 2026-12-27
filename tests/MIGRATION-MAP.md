# Test Architecture & PubBug Migration Map

This test suite is organized into **4 explicit migration tiers** so that every test protects `thesis-workbench` against regressions today *and* gives an unambiguous signal if/when `thesis-workbench` is migrated into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug). For the full phase-by-phase technical migration plan, see [MIGRATION-PLAN.md](../MIGRATION-PLAN.md).

Both `thesis-workbench` and production `pubbug` use Node's built-in `node:test` + `node:assert/strict` runner (Node `>= 22`, invoked via `scripts/run-tests.mjs` so directory expansion works identically on Node 22 LTS, Node 24+, macOS, Linux, and Windows).

---

## 1. Test Tiers & Migration Expectations

Every test file declares its tier in a 2-line header (`// @tier ...` and `// @module ...`):

| Tier | Directory | Command | Requires Local `pubbug`? | Migration Expectation into Production `pubbug` |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Domain Unit** (`PORTABLE`) | `tests/unit/` | `npm run test:unit` | No | **Must stay green unchanged.** Pure workspace domain logic (YAML, manifest validation, hash graph, job lineage, egress/rubric gates, script preflight, exhibit provenance, dossier & standards exports). Only import paths or `.mjs`→`.ts` syntax should change. |
| **2. Invariant & Workflow Contracts** (`CONTRACT`) | `tests/contracts/` | `npm run test:contracts` | Dual-mode (offline `FakePubBugAdapter` always runs; live `pubbug` parity runs when available or when `PUBBUG_REQUIRE_LIVE=1`) | **Must stay green, swapping only the injected engine adapter.** Proves that `FakePubBugAdapter` and live `dnncha/pubbug` obey identical schemas/exit codes, and that core product guarantees (caching, staleness, `--approve` execution lock, AI rubric downgrade gate, detector wiring) hold regardless of whether PubBug is invoked via CLI subprocess or direct in-process TypeScript imports. |
| **3. Seam / Adapter Characterization** (`ADAPTER-SEAM`) | `tests/adapters/` | `npm run test:adapters` | No (uses isolated mock CLIs, fake binaries, and mocked `fetch`) | **Expected to evolve or be replaced at integration boundaries.** Documents the exact behavioral & security contracts (offline env lock, SSRF protection, `0o600` settings, NDJSON progress/timeouts) that production `pubbug` replacements (`src/lib/*`, `bin/pubbug-studio.mjs`) must preserve so nothing is silently dropped. |
| **4. Standalone Host & Live E2E** (`STANDALONE-HOST`) | `tests/e2e/` | `npm run test:e2e` | `server-routes`, `cli-host`, `ui-and-tooling`: No<br>`pubbug-live-seam`: Yes (skips cleanly unless `PUBBUG_BIN` or `PUBBUG_REQUIRE_LIVE=1`) | **Guards the standalone app today; becomes a parity checklist during migration.** Covers the standalone `127.0.0.1` HTTP server, `ui/index.html` script syntax & route parity, `bin/thesis-workbench.mjs` CLI exit codes, Phase 5B/5C installer/desktop/landing-page cutover integrity (`install.sh`, `install.ps1`, `desktop/macos/*`, `site/index.html`), repo hygiene, and end-to-end bundled dissertations (`examples/okusipe-2026`, `examples/psychometric-dissertation`). |

### Running Tests

```sh
# Syntax-check every .mjs file in bin/, src/, scripts/, tests/
npm run check

# Fast offline tiers (zero external PubBug checkout needed)
npm run test:unit
npm run test:contracts
npm run test:adapters
node --test tests/e2e/server-routes.test.mjs tests/e2e/cli-host.test.mjs

# Full suite including live PubBug parity & E2E (fails hard if PUBBUG_BIN is missing)
PUBBUG_REQUIRE_LIVE=1 PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test

# Repo privacy & identity hygiene
npm run hygiene
```

---

## 2. Module-by-Module Migration Matrix

| `thesis-workbench` Module | Test Tier & Suite(s) | Production `pubbug` Overlap / Target | Invariant Contract Protected | Expected Migration Fate |
| :--- | :--- | :--- | :--- | :--- |
| `src/constants.mjs` | `PORTABLE` (`manifest.test.mjs`, `sut-domain.mjs`) | Leaf Phase 1 domain constants (`types.ts`) | `MANIFEST_FILENAME`, `STATE_DIRNAME`, and valid mode/chapter/disagreement status sets with zero Phase 2–4 imports | **PORT-DIRECT** (`src/lib/dissertation-workspace/types.ts`) |
| `src/yaml.mjs` | `PORTABLE` (`tests/unit/yaml.test.mjs`) | None (zero-dep YAML 1.2 subset) | Lossless round-trip of `thesis.yaml`, PyYAML multiline scalars, block chomping, deep-cloned anchors/aliases | **PORT-DIRECT** (`src/lib/dissertation-workspace/yaml.ts`) |
| `src/hash-graph.mjs` | `PORTABLE` (`tests/unit/hash-graph.test.mjs`) | Complements SHA-256 hashing in `src/lib/forensics/dissertation-inventory.ts` | Exhibit freshness states (`unpinned`/`in_sync`/`stale`/`missing_output`) and `engineHash`-keyed chapter cache | **PORT-DIRECT** (`src/lib/dissertation-workspace/hash-graph.ts`) |
| `src/lineage.mjs` | `PORTABLE` (`tests/unit/lineage.test.mjs`) | None (upstream script/input DAG tracking) | `inputs` + `depends` + `command` hashing upgrades `in_sync` exhibits to `upstream_stale` without mutating base staleness | **PORT-DIRECT** (`src/lib/dissertation-workspace/lineage.ts`) |
| `src/manifest.mjs` | `PORTABLE` + `CONTRACT` (`manifest.test.mjs`, `orchestrator-lifecycle`) | Bridges `REPLICATION-PLAN.yaml` / `DISAGREEMENTS.yaml` & `dissertation-inventory.ts` | Hard `engine.allow_network: false` lock; `author_draft` vs `external_replication` validation; `initProject` discovery & `lean_dirs` dedup | **PORT-DIRECT** (`src/lib/dissertation-workspace/manifest.ts`) |
| `src/gates.mjs` | `PORTABLE` (`tests/unit/gates.test.mjs`) | Aligns with Two-Hypothesis validation in `dissertation-inventory.ts` (`validateDisagreementRecords`) | Outbound PII/path/secret/raw-table redaction; strict Two-Hypothesis rubric & unexecuted-job-output downgrade | **MERGE-INTO-EXISTING** / **PORT-DIRECT** alongside `dissertation-inventory.ts` |
| `src/preflight.mjs` | `PORTABLE` (`tests/unit/preflight.test.mjs`) | Complements `src/lib/forensics/code-audit.ts`, `sem-code-audit.ts`, `stata-code-audit.ts`, and `bin/reproduce.mjs` | Static R/Python/Stata/JS/Julia/Mplus portability scan + 2x clean-env (`TZ=UTC`, `LC_ALL=C`, `PYTHONHASHSEED=0`) determinism rehearsal | **PORT-DIRECT** (`src/lib/dissertation-workspace/preflight.ts`) |
| `src/provenance.mjs` | `PORTABLE` (`tests/unit/provenance.test.mjs`) | Complements `validateInventoryCoverage` in `src/lib/forensics/dissertation-inventory.ts` | Canonical exhibit normalization (`Table 1` != `Table 10`) & chapter/project binding coverage | **MERGE-INTO-EXISTING** (`dissertation-inventory.ts` / workspace lib) |
| `src/pubbug-handoff.mjs` | `PORTABLE` + `CONTRACT` (`pubbug-handoff.test.mjs`, `handoff-schema-contract.test.mjs`) | Calls `encodeDraftHandoff` / `encodeStudioImport` in `src/lib/handoff.ts` | DOI/UNT-ARK normalization, APA `()`/`[]` typed-proof extraction, `scanOutboundEgress` PII redaction, live `DraftSchema`/`StudioImportSchema` Zod compatibility | **MERGE-INTO-EXISTING** (`src/lib/handoff.ts` + workspace wrapper) |
| `src/project-status.mjs` | `CONTRACT` (`orchestrator-lifecycle.test.mjs`) | Acyclic status reader shared by `dossier.ts`, `exporters.ts`, `orchestrator.ts` | Live staleness + binding coverage rollup without circular imports (`oxlint` `import/no-cycle` safe) | **PORT-DIRECT** (`src/lib/dissertation-workspace/project-status.ts`) |
| `src/exporters.mjs` | `PORTABLE` (`tests/unit/exporters.test.mjs`) | New archival export formats (`codecheck.yml` v2.0, HTML5 certificate, SSDE `README.md`) | Self-contained zero-CDN HTML5 (XSS-escaped), AI disclosure, runtime inference, `[AUTHOR TO PROVIDE]` markers | **PORT-DIRECT** (`src/lib/dissertation-workspace/exporters.ts`) |
| `src/dossier.mjs` | `PORTABLE` (`tests/unit/dossier.test.mjs`) | Complements `src/lib/local-dossier.ts` receipt export | 6-section `VERIFICATION-APPENDIX.md`, mandatory `scanOutboundEgress` redaction, Section 6 scope disclaimer | **PORT-DIRECT** (`src/lib/dissertation-workspace/dossier.ts`) |
| `src/ai-helper.mjs` | `PORTABLE` + `CONTRACT` (`ai-helper`, `orchestrator-lifecycle`) | Local triage bundle protocol (`THESIS_WORKBENCH_BUNDLE_V1`) | Contained file writes (path-traversal + extension whitelist), string-command & binding-alias normalization, gated upserts, auto-check & dossier refresh | **PORT-DIRECT** (`src/lib/dissertation-workspace/ai-helper.ts`) |
| `src/orchestrator.mjs` | `CONTRACT` (`tests/contracts/orchestrator-lifecycle.test.mjs`) | Coordinates `dissertation-inventory.ts`, `local-dossier.ts`, `lean-audit.ts`, `pdf-links-audit.ts` | Per-chapter caching with live staleness parity, monolithic PDF single-call batching, cross-chapter `N`-drift alerts, `--approve` job lock, `verifyChapter(..., { force })` hash pinning | **PORT-DIRECT** (swap injected `PubBugAdapter` for direct in-process TS calls) |
| `src/pubbug-adapter.mjs` | `CONTRACT` + `ADAPTER-SEAM` (`engine-adapter-contract`, `pubbug-adapter`) | Calls `bin/pubbug.mjs` (`version`, `verify --ci`) & `bin/dissertation.mjs` (`inventory`, `audit`, `validate`, `lean-audit`, `pdf-links`) | Strips `PUBBUG_API_URL`/`PAPERCVE_API_URL`, sets `PUBBUG_OFFLINE_ONLY=1`, normalizes JSON + exit codes `0`/`1`/`2` | **COLLAPSE-SEAM** (replace CLI subprocess with in-process TS imports inside `pubbug`) |
| `src/ai-runner.mjs` | `ADAPTER-SEAM` (`tests/adapters/ai-runner.test.mjs`) | Direct overlap with `bin/pubbug-studio.mjs` (local `agy`/`gemini`/`claude`/`codex`/`grok`/`opencode` runner) | `0o600` settings file, opt-in-only AI invocation, NDJSON stream parsing, idle/hard timeouts & cancellation | **MERGE-INTO-EXISTING** (`bin/pubbug-studio.mjs`) |
| `src/hub.mjs` | `ADAPTER-SEAM` (`hub-workspace`, `hub-ingestion`) | Overlaps SSRF guards in `src/app/api/mcp/route.ts` & local workspace management in `bin/pubbug-studio.mjs` | SSRF private-network blocking (IPv4/CGNAT/IPv6/hex-normalized `::ffff:`/1st & 2nd-hop redirects), `%PDF-` magic-header check, workspace-only deletion containment, injectable `examplesDir` | **MERGE-INTO-EXISTING** (`src/lib/net-safety.ts` + `bin/pubbug-studio.mjs` / local studio routes) |
| `src/server.mjs`, `ui/index.html`, `desktop/macos/*` | `STANDALONE-HOST` (`server-routes`, `pubbug-live-seam`) | Overlaps `bin/pubbug-studio.mjs` (`127.0.0.1:3976`) & Next.js `src/app/` UI | `127.0.0.1`-only binding, path-contained asset/CSV preview, explicit `approve: true` job gate, inbox auto-sync | **REPLACE-OR-COMPANION** (fold into `pubbug-studio.mjs` / Next.js UI or keep companion shell) |
| `bin/thesis-workbench.mjs` | `STANDALONE-HOST` (`tests/e2e/cli-host.test.mjs`) | Overlaps `bin/pubbug.mjs dissertation ...` & `bin/dissertation.mjs` | Subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`) & exit codes `0`/`1`/`2` | **MERGE-INTO-EXISTING** (`pubbug dissertation` / `pubbug workspace` subcommands) |

---

## 3. Phase-Aligned Migration Entry Points & DI Seams

To make migrating this suite into `dnncha/pubbug` incremental (phase-by-phase) instead of an all-or-nothing rewrite, all path, schema, adapter, and HTTP route coupling is centralized in four small helpers:

1. **Phase-aligned SUT barrels (`tests/helpers/sut-domain.mjs`, `sut-workflow.mjs`, `sut-host.mjs`):** Every test imports modules and domain constants (`MANIFEST_FILENAME`, `STATE_DIRNAME`, `BUNDLE_SCHEMA`, `DEFAULT_DOSSIER_FILENAME`) exclusively from the narrowest phase barrel it belongs to (zero direct `../../src/` imports in test files). In Phase 1, you swap **only `sut-domain.mjs`** (zero Phase 2–4 imports); in Phase 2, **only `sut-workflow.mjs`**; in Phases 3–4, **only `sut-host.mjs`** (including `CLI_INVOCATION`).
2. **Reusable Engine Contract Runner (`tests/helpers/engine-contract-suite.mjs`):** Exports `registerEngineContractSuite(name, createAdapter)` so Phase 2 can run the identical 7-method contract against `InProcessPubBugEngineAdapter` directly without duplicating assertions.
3. **Behavioral HTTP driver (`tests/helpers/workbench-driver.mjs`):** Centralizes every standalone `/api/*` route in `ROUTES` (with `prefixRoutes("/workspace/api")` for Phase 4 route relocation), supplies loopback `DEFAULT_HEADERS` (`host` + `origin`, extensible via `defaultHeaders` for `X-PubBug` / `X-PubBug-Session` CSRF tokens), and exposes semantic methods (`getState()`, `check()`, `uploadToHub()`, `applyAi()`, `pubbugHandoff()`, etc.). `tests/e2e/ui-and-tooling.test.mjs` enforces strict parity between `ui/index.html`, `src/server.mjs`, and `ROUTES`.

The following non-breaking optional DI parameters decouple core logic from host/subprocess infrastructure so contract tests run identically offline and against live `pubbug` (or future in-process TS modules):

- `runChecks(projectDir, { chapterId, useCache, pubbugBin, adapter })` and `verifyChapter(projectDir, chapterId, { force })` (`src/orchestrator.mjs`)
- `initProject(projectDir, { mode, pubbugBin, force, adapter })` (`src/manifest.mjs`)
- `applyBundle(projectDir, bundle, { pubbugBin, adapter, backendName, rawResponseText })` (`src/ai-helper.mjs`)
- `listHubProjects({ workspaceDir, activeDir, examplesDir })`, `createProjectFromUpload({ ..., doi, pubbugBin, adapter })`, and `createProjectFromUrl({ ..., pubbugBin, adapter, fetchImpl, fetchTimeoutMs })` (`src/hub.mjs`)
- `detectAiBackends({ settingsPath, searchPath, env })` and `runAutonomousAnalysis(projectDir, { ..., mode, adapter, settingsPath, searchPath, env, fetchImpl, spawnRunner })` (`src/ai-runner.mjs`)
- `createWorkbenchHandler(projectDir, { pubbugBin, adapter, workspaceDir, examplesDir, uiHtmlPath, startOnHub, settingsPath, fetchImpl, aiRunnerOptions, apiPrefix })` (`src/server.mjs`)
- `resolvePubBugInvocation(configuredBin, { env, parentDir, cwd })` (`src/pubbug-adapter.mjs`)
- `runCli(argv, { adapter })` (`bin/thesis-workbench.mjs`)

---

## 4. Production `pubbug` Alignment Status

All three upstream seam items discovered during stratification are implemented in [`dnncha/pubbug` PR #162](https://github.com/dnncha/pubbug/pull/162) and automatically verified via capability-gated contract tests in `tests/contracts/engine-adapter-contract.test.mjs`:

1. **`PUBBUG_OFFLINE_ONLY=1` enforcement in `pubbug/bin/pubbug.mjs`:** Fails closed on remote CLI commands (`audit`, `lookup`, `screen-citations`, `code-audit <url>`, `ideas`, `compute`) and advertises `"offline-lock"` in `version --json` `capabilities`.
2. **Julia (`.jl`) supplement & code auditing in `pubbug/src/lib/local-dossier.ts` & `julia-code-audit.ts`:** Adds `".jl"` to `LOCAL_DOSSIER_EXTENSIONS` and runs static leakage/reproducibility checks via `pubbug verify <file.jl> --ci`.
3. **Two-Hypothesis `author_draft` vs `external_replication` modes in `dissertation-inventory.ts` & `bin/dissertation.mjs`:** Adds `--mode author_draft|external_replication` and normalizes workbench `hypotheses` records (`ours`/`check` + `draft`/`source`) while preserving strict gating on closed, AI-assisted, and `external_replication` entries.
