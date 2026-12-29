# Test Architecture & Single-PR PubBug Migration Map

This test suite is organized into **4 explicit migration tiers** so that every test protects `thesis-workbench` against regressions today *and* verifies a **single-PR** migration into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug) in one command (`npm run test:parity`). For the full single-PR technical migration plan, see [MIGRATION-PLAN.md](../MIGRATION-PLAN.md).

Both `thesis-workbench` and production `pubbug` use Node's built-in `node:test` + `node:assert/strict` runner (Node `>= 22`, invoked via `scripts/run-tests.mjs` so directory expansion and `--sut=pubbug` / `--require-live` flags work identically on Node 22 LTS, Node 24+, macOS, Linux, and Windows).

---

## 1. Test Tiers & Single-PR Migration Expectations

Every test file declares its tier in a 2-line header (`// @tier ...` and `// @module ...`):

| Tier | Directory | Command | Requires Local `pubbug`? | Single-PR Verification Expectation in `dnncha/pubbug` |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Domain Unit** (`PORTABLE`) | `tests/unit/` | `npm run test:unit` | No | **Must stay green unchanged** under `SUT_TARGET=pubbug`. Pure workspace domain logic (YAML, manifest validation, hash graph, job lineage, egress/rubric gates, script preflight, exhibit provenance & `>40%` skipped-pages warning, DOI-gated handoff, dossier & no-DOI archival exports). |
| **2. Invariant & Workflow Contracts** (`CONTRACT`) | `tests/contracts/` | `npm run test:contracts` | Dual-mode (offline `FakePubBugAdapter` always runs; live `pubbug` parity runs when available or when `PUBBUG_REQUIRE_LIVE=1`) | **Must stay green** against `InProcessPubBugEngineAdapter`. Proves schema/exit-code parity and core product guarantees: ad hoc no-DOI `author_draft` pre-submission flow, offline-by-default lock, caching, staleness, `--approve` execution lock, AI rubric downgrade gate, `>40%` skipped-pages warning, and live Zod handoff parity. |
| **3. Seam / Adapter Characterization** (`ADAPTER-SEAM`) | `tests/adapters/` | `npm run test:adapters` | No (uses isolated mock CLIs, fake binaries, and mocked `fetch`) | **Verifies boundary security & integration contracts** (`PUBBUG_OFFLINE_ONLY=1`, SSRF protection in `net-safety.ts`, `0o600` settings, NDJSON progress/timeouts) preserved by the single `dnncha/pubbug` PR. |
| **4. Standalone Host & Live E2E** (`STANDALONE-HOST`) | `tests/e2e/` | `npm run test:e2e` | `server-routes`, `cli-host`, `ui-and-tooling`: No<br>`pubbug-live-seam`: Yes (skips cleanly unless `PUBBUG_BIN` or `PUBBUG_REQUIRE_LIVE=1`) | **Verifies host parity** for `pubbug dissertation <subcmd>` CLI exit codes, all 32 local HTTP routes (including ad hoc no-DOI draft upload and `GET /api/page-preview`), `ui/index.html` route parity, `SUT_TARGET` env switching, and post-merge installer/landing-page cutover. |

### Running Tests

```sh
# Syntax-check every .mjs file in bin/, src/, scripts/, tests/
npm run check

# Fast offline tiers against local thesis-workbench (SUT_TARGET=local)
npm run test:unit
npm run test:contracts
npm run test:adapters
node --test tests/e2e/server-routes.test.mjs tests/e2e/cli-host.test.mjs

# Full suite including live PubBug CLI seam & Zod handoff parity
PUBBUG_REQUIRE_LIVE=1 PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test

# Single-command parity verification against a single dnncha/pubbug PR branch (zero file edits)
PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity

# Repo privacy & identity hygiene
npm run hygiene
```

---

## 2. Module-by-Module Migration Matrix

| `thesis-workbench` Module | Test Tier & Suite(s) | Production `pubbug` Target (Single PR) | Invariant Contract Protected | Migration Fate |
| :--- | :--- | :--- | :--- | :--- |
| `src/constants.mjs` | `PORTABLE` (`manifest.test.mjs`, `sut-domain.mjs`) | `src/lib/dissertation-workspace/types.ts` | `MANIFEST_FILENAME`, `STATE_DIRNAME`, and valid mode/chapter/disagreement status sets with zero workflow/host imports | **PORT-DIRECT** |
| `src/yaml.mjs` | `PORTABLE` (`tests/unit/yaml.test.mjs`) | `src/lib/dissertation-workspace/yaml.ts` | Lossless round-trip of `thesis.yaml`, PyYAML multiline scalars, block chomping, deep-cloned anchors/aliases | **PORT-DIRECT** |
| `src/hash-graph.mjs` | `PORTABLE` (`tests/unit/hash-graph.test.mjs`) | `src/lib/dissertation-workspace/hash-graph.ts` | Exhibit freshness states (`unpinned`/`in_sync`/`stale`/`missing_output`) and `engineHash`-keyed chapter cache | **PORT-DIRECT** |
| `src/lineage.mjs` | `PORTABLE` (`tests/unit/lineage.test.mjs`) | `src/lib/dissertation-workspace/lineage.ts` | `inputs` + `depends` + `command` hashing upgrades `in_sync` exhibits to `upstream_stale` without mutating base staleness | **PORT-DIRECT** |
| `src/manifest.mjs` | `PORTABLE` + `CONTRACT` (`manifest.test.mjs`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/manifest.ts` | Default private `author_draft` mode (no DOI required), hard `engine.allow_network: false` lock, schema warnings, `initProject` discovery & `lean_dirs` dedup | **PORT-DIRECT** |
| `src/gates.mjs` | `PORTABLE` (`tests/unit/gates.test.mjs`) | `src/lib/dissertation-workspace/{egress,gates}.ts` + `dissertation-inventory.ts` | Outbound PII/path/secret/raw-table redaction (reusable across Studio/Notebook); strict Two-Hypothesis rubric & unexecuted-job-output downgrade | **MERGE-INTO-EXISTING** / **PORT-DIRECT** |
| `src/preflight.mjs` | `PORTABLE` (`tests/unit/preflight.test.mjs`) | `src/lib/dissertation-workspace/preflight.ts` | Static R/Python/Stata/JS/Julia/Mplus portability scan (reusable across PubBug `/preflight`) + 2× clean-env (`TZ=UTC`, `LC_ALL=C`, `PYTHONHASHSEED=0`) determinism rehearsal | **PORT-DIRECT** |
| `src/provenance.mjs` | `PORTABLE` (`tests/unit/provenance.test.mjs`) | `src/lib/forensics/dissertation-inventory.ts` + `src/lib/dissertation-workspace/provenance.ts` | Canonical exhibit normalization (`Table 1` != `Table 10`), `>40%` skipped-pages `coverage_warning` (`0ee47fe`), & chapter/project binding coverage | **MERGE-INTO-EXISTING** / **PORT-DIRECT** |
| `src/pubbug-handoff.mjs` | `PORTABLE` + `CONTRACT` (`pubbug-handoff.test.mjs`, `handoff-schema-contract.test.mjs`) | `src/lib/dissertation-workspace/pubbug-handoff.ts` → `src/lib/handoff.ts` | Strictly opt-in DOI/UNT-ARK handoff (rejected when no DOI), APA `()`/`[]` typed-proof extraction, `scanOutboundEgress` PII redaction, `[Gate: ...]` stripping, `--include-raw-flags`, live Zod compatibility | **MERGE-INTO-EXISTING** |
| `src/project-status.mjs` | `CONTRACT` (`orchestrator-lifecycle.test.mjs`) | `src/lib/dissertation-workspace/project-status.ts` | Acyclic live staleness + `coverage_warning` + binding coverage rollup (`oxlint` `import/no-cycle` safe) | **PORT-DIRECT** |
| `src/exporters.mjs` | `PORTABLE` (`tests/unit/exporters.test.mjs`) | `src/lib/dissertation-workspace/exporters.ts` | Offline no-DOI archival exports (`codecheck.yml` v2.0, zero-CDN XSS-escaped HTML5 certificate, SSDE `REPLICATION-README.md`) | **PORT-DIRECT** |
| `src/dossier.mjs` | `PORTABLE` (`tests/unit/dossier.test.mjs`) | `src/lib/dissertation-workspace/dossier.ts` | 6-section `VERIFICATION-APPENDIX.md`, `coverage_warning` reporting, mandatory `scanOutboundEgress` redaction, Section 6 scope disclaimer | **PORT-DIRECT** |
| `src/ai-helper.mjs` | `PORTABLE` + `CONTRACT` (`ai-helper`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/ai-helper.ts` | Contained file writes (path-traversal + extension whitelist), string-command & binding-alias normalization, schema warnings, gated upserts, auto-check & dossier refresh | **PORT-DIRECT** |
| `src/orchestrator.mjs` | `CONTRACT` (`tests/contracts/orchestrator-lifecycle.test.mjs`) | `src/lib/dissertation-workspace/orchestrator.ts` | Per-chapter caching with live staleness & `coverage_warning` parity, monolithic PDF single-call batching, cross-chapter `N`-drift alerts, `--approve` job lock, `verifyChapter(..., { force })`, ad hoc no-DOI `author_draft` flow | **PORT-DIRECT** (in-process adapter) |
| `src/pubbug-adapter.mjs` | `CONTRACT` + `ADAPTER-SEAM` (`engine-adapter-contract`, `pubbug-adapter`) | `src/lib/dissertation-workspace/{engine-adapter,document-loader,engine-info}.ts` | Collapses CLI subprocess seam into `InProcessPubBugEngineAdapter`, wires `fflate` `.docx` `word/document.xml` extraction into `document-loader.ts`, and preserves `PUBBUG_OFFLINE_ONLY=1` + exit-code/JSON contracts (`pubbug-adapter.test.mjs` skips cleanly under `SUT_TARGET=pubbug`) | **COLLAPSE-SEAM** |
| `src/ai-runner.mjs` | `ADAPTER-SEAM` (`tests/adapters/ai-runner.test.mjs`) | `src/lib/dissertation-workspace/ai-runner.ts` | `0o600` settings file, opt-in-only AI invocation, NDJSON stream parsing, idle/hard timeouts & cancellation (without bloating `public/companion.tgz`) | **PORT-DIRECT** |
| `src/hub.mjs` | `ADAPTER-SEAM` (`hub-workspace`, `hub-ingestion`) | `src/lib/net-safety.ts` + `src/lib/dissertation-workspace/hub.ts` | Shared SSRF private-network blocking (IPv4/CGNAT/IPv6/hex-normalized `::ffff:`/1st & 2nd-hop redirects), `%PDF-` magic-header check, ad hoc no-DOI drag-and-drop project creation, workspace-only deletion containment | **MERGE-INTO-EXISTING** |
| `src/server.mjs`, `ui/index.html`, `desktop/macos/*` | `STANDALONE-HOST` (`server-routes`, `pubbug-live-seam`, `ui-and-tooling`) | `src/lib/dissertation-workspace/{server.ts,ui.html}` (served by `pubbug dissertation app`/`ui`) | `127.0.0.1`-only binding + `Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF hardening (`handler.csrfToken` + `<meta name="pubbug-csrf">`), ad hoc no-DOI PDF/DOCX upload/check/export, `GET /api/page-preview` (`pdftoppm`/`gs`/PDFKit + `501` fallback), path-contained asset/CSV preview, explicit `approve: true` job gate | **PORT-HARDENED-LOCAL** (zero Studio / `companion.tgz` bloat) |
| `bin/thesis-workbench.mjs` | `STANDALONE-HOST` (`tests/e2e/cli-host.test.mjs`) | `bin/dissertation.mjs` + `bin/pubbug.mjs` | Workspace subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`) & exit codes `0`/`1`/`2` alongside existing stateless ad hoc commands | **MERGE-INTO-EXISTING** |

---

## 3. Single-PR Env Switch (`SUT_TARGET=pubbug`) & DI Seams

All path, schema, adapter, and HTTP route coupling is centralized in five helpers so the entire suite switches cleanly between local `thesis-workbench` and a single `dnncha/pubbug` PR branch with zero manual file edits:

1. **Env-driven SUT Target Switch (`tests/helpers/sut-target.mjs`):** Reads `SUT_TARGET` (`"local"` default or `"pubbug"`) and `PUBBUG_ROOT` (falling back to `PUBBUG_BIN` / sibling checkout) to load `dnncha/pubbug/src/lib/dissertation-workspace/*.ts` via `scripts/load-engine.mjs` and `bin/dissertation.mjs`.
2. **Milestone-isolated SUT barrels (`tests/helpers/sut-domain.mjs`, `sut-workflow.mjs`, `sut-host.mjs`):** Every test imports modules and domain constants exclusively from the narrowest barrel it needs (zero direct `../../src/` or `../../bin/` imports in test files), preserving strict acyclicity and Milestone 1–4 isolation inside the single PR.
3. **Reusable Engine Contract Runner (`tests/helpers/engine-contract-suite.mjs`):** Exports `registerEngineContractSuite(name, createAdapter)` to run the identical 7-method contract against both `FakePubBugAdapter` and `InProcessPubBugEngineAdapter`.
4. **Behavioral HTTP driver (`tests/helpers/workbench-driver.mjs`):** Centralizes all 32 HTTP endpoints in `ROUTES` (configurable via `SUT_API_PREFIX`), supplies loopback `DEFAULT_HEADERS` (configurable via `SUT_HOST`, `SUT_ORIGIN`, `SUT_CSRF_TOKEN`), and enforces strict parity between `ui/index.html`, `src/server.mjs`, and `ROUTES` in `tests/e2e/ui-and-tooling.test.mjs`.

Optional DI parameters preserved across the single-PR port:
- `runChecks(projectDir, { chapterId, useCache, pubbugBin, adapter })` and `verifyChapter(projectDir, chapterId, { force })` (`src/orchestrator.mjs`)
- `initProject(projectDir, { mode, pubbugBin, force, adapter })` (`src/manifest.mjs`)
- `applyBundle(projectDir, bundle, { pubbugBin, adapter, backendName, rawResponseText })` (`src/ai-helper.mjs`)
- `listHubProjects({ workspaceDir, activeDir, examplesDir })`, `createProjectFromUpload({ ..., doi, pubbugBin, adapter })`, and `createProjectFromUrl({ ..., pubbugBin, adapter, fetchImpl, fetchTimeoutMs })` (`src/hub.mjs`)
- `detectAiBackends({ settingsPath, searchPath, env })` and `runAutonomousAnalysis(projectDir, { ..., mode, adapter, settingsPath, searchPath, env, fetchImpl, spawnRunner })` (`src/ai-runner.mjs`)
- `createWorkbenchHandler(projectDir, { pubbugBin, adapter, workspaceDir, examplesDir, uiHtmlPath, startOnHub, settingsPath, fetchImpl, aiRunnerOptions, pdfRendererOptions, apiPrefix, csrfToken })` (`src/server.mjs`, attaches `handler.csrfToken`)
- `resolvePubBugInvocation(configuredBin, { env, parentDir, cwd })` (`src/pubbug-adapter.mjs`)
- `runCli(argv, { adapter, startServer })` (`bin/thesis-workbench.mjs`)

---

## 4. Production `pubbug` Upstream Status (Merged)

All upstream prerequisites are already merged on `dnncha/pubbug` `main`:
1. **[PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`):** `PUBBUG_OFFLINE_ONLY=1` fail-closed lock (`"offline-lock"` capability), Julia (`.jl`) dossier auditing (`julia-code-audit.ts`), and `--mode author_draft|external_replication` disagreement validation.
2. **[PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`):** Resumes dissertation chapter auditing after per-chapter `References` headings in manuscript-style dissertations.
