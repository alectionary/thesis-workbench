# Test Architecture & Single-PR PubBug Migration Map

This test suite is organized into **4 explicit migration tiers** so that every test protects `thesis-workbench` today *and* verifies the **single-PR** migration into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug) in one command (`PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity`). Once that single PR merges, **all Thesis Workbench code lives inside `dnncha/pubbug`**. For the full single-PR plan, see [MIGRATION-PLAN.md](../MIGRATION-PLAN.md).

Both `thesis-workbench` and production `pubbug` use Node's built-in `node:test` + `node:assert/strict` runner (Node `>= 22`, invoked via `scripts/run-tests.mjs` so directory expansion and `--sut=pubbug` / `--require-live` flags work identically on macOS, Linux, and Windows).

---

## 1. Test Tiers & Single-PR Migration Expectations

Every test file declares its tier in a 2-line header (`// @tier ...` and `// @module ...`):

| Tier | Directory | Command | Requires Local `pubbug`? | Single-PR Verification Expectation (`SUT_TARGET=pubbug`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Domain Unit** (`PORTABLE`) | `tests/unit/` | `npm run test:unit` | No | **All 11 suites pass unchanged** against `src/lib/dissertation-workspace/*.ts` (YAML, manifest, hash graph, lineage, egress/rubric gates, script preflight, provenance & `>40%` skipped-pages warning, opt-in DOI handoff, dossier & no-DOI archival exports). |
| **2. Invariant & Workflow Contracts** (`CONTRACT`) | `tests/contracts/` | `npm run test:contracts` | Dual-mode (offline `FakePubBugAdapter` + live/in-process parity) | **All 3 suites pass** against `InProcessPubBugEngineAdapter`: ad hoc no-DOI `author_draft` flow, zero-setup `runAdHocFileCheck`, offline-by-default lock, caching, staleness, `--approve` lock, AI rubric downgrade gate, `>40%` skipped-pages warning, and live Zod handoff parity. |
| **3. Seam / Adapter Characterization** (`ADAPTER-SEAM`) | `tests/adapters/` | `npm run test:adapters` | No | `hub-workspace`, `hub-ingestion`, and `ai-runner` verify SSRF protection, octet-stream HTML fallback, `0o600` settings, and NDJSON streaming; `pubbug-adapter` skips cleanly under `SUT_TARGET=pubbug` because the subprocess seam collapses into `InProcessPubBugEngineAdapter`. |
| **4. Standalone Host & Live E2E** (`STANDALONE-HOST`) | `tests/e2e/` | `npm run test:e2e` | `pubbug-live-seam` only | `cli-host` verifies `pubbug dissertation` (including ad hoc `check <file>` & `ui`/`app` flags); `server-routes` verifies all 32 routes, `.docx` & `.pdf` no-DOI uploads, mocked `pdftoppm`/`gs` `/api/page-preview`, & `Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF security; `ui-and-tooling` checks ported `server.ts` & `ui.html`; `pubbug-live-seam` runs via `InProcessPubBugEngineAdapter`. |

### Running Tests

```sh
# Syntax-check every .mjs file in bin/, src/, scripts/, tests/
npm run check

# Offline tiers against local thesis-workbench (SUT_TARGET=local)
npm run test:unit
npm run test:contracts
npm run test:adapters
node --test tests/e2e/cli-host.test.mjs tests/e2e/server-routes.test.mjs tests/e2e/ui-and-tooling.test.mjs

# Full suite including live PubBug CLI seam & Zod handoff parity
PUBBUG_REQUIRE_LIVE=1 PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs npm test

# Single-command parity verification against the single dnncha/pubbug PR branch (zero edits)
PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity

# Repo privacy & identity hygiene
npm run hygiene
```

---

## 2. Module-by-Module Migration Matrix (1:1 Port Into `dnncha/pubbug`)

| `thesis-workbench` Module | Test Tier & Suite(s) | Target in `dnncha/pubbug` (Single PR) | Invariant Contract Protected |
| :--- | :--- | :--- | :--- |
| `src/constants.mjs` | `PORTABLE` (`manifest.test.mjs`, `sut-domain.mjs`) | `src/lib/dissertation-workspace/types.ts` | Leaf constants & strict TS interfaces with zero workflow/host imports |
| `src/yaml.mjs` | `PORTABLE` (`tests/unit/yaml.test.mjs`) | `src/lib/dissertation-workspace/yaml.ts` | Lossless round-trip of `thesis.yaml`, PyYAML multiline scalars, block chomping, anchors/aliases |
| `src/hash-graph.mjs` | `PORTABLE` (`tests/unit/hash-graph.test.mjs`) | `src/lib/dissertation-workspace/hash-graph.ts` | Exhibit freshness states (`unpinned`/`in_sync`/`stale`/`missing_output`) and `engineHash`-keyed cache |
| `src/lineage.mjs` | `PORTABLE` (`tests/unit/lineage.test.mjs`) | `src/lib/dissertation-workspace/lineage.ts` | `inputs` + `depends` + `command` hashing upgrades `in_sync` exhibits to `upstream_stale` |
| `src/manifest.mjs` | `PORTABLE` + `CONTRACT` (`manifest.test.mjs`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/manifest.ts` | Default private `author_draft` mode (no DOI required), hard `allow_network: false` lock, schema warnings, `initProject` discovery |
| `src/gates.mjs` | `PORTABLE` (`tests/unit/gates.test.mjs`) | `src/lib/dissertation-workspace/gates.ts` | Outbound PII/path/secret/raw-table redaction; strict Two-Hypothesis rubric & unexecuted-job-output downgrade |
| `src/preflight.mjs` | `PORTABLE` (`tests/unit/preflight.test.mjs`) | `src/lib/dissertation-workspace/preflight.ts` | 7-rule static portability scan + 2× clean-env (`TZ=UTC`, `LC_ALL=C`, `PYTHONHASHSEED=0`) determinism rehearsal |
| `src/provenance.mjs` | `PORTABLE` (`tests/unit/provenance.test.mjs`) | `src/lib/dissertation-workspace/provenance.ts` | Canonical exhibit normalization (`Table 1` ≠ `Table 10`), `>40%` skipped-pages `coverage_warning`, & binding coverage |
| `src/pubbug-handoff.mjs` | `PORTABLE` + `CONTRACT` (`pubbug-handoff.test.mjs`, `handoff-schema-contract.test.mjs`) | `src/lib/dissertation-workspace/pubbug-handoff.ts` → `src/lib/handoff.ts` | Opt-in DOI/UNT-ARK handoff (rejected when no DOI), APA `()`/`[]` proof parsing, `[Gate: ...]` stripping, PII redaction, live Zod parity |
| `src/project-status.mjs` | `CONTRACT` (`orchestrator-lifecycle.test.mjs`) | `src/lib/dissertation-workspace/project-status.ts` | Acyclic live staleness + `coverage_warning` + binding coverage rollup (`oxlint` `import/no-cycle` safe) |
| `src/exporters.mjs` | `PORTABLE` (`tests/unit/exporters.test.mjs`) | `src/lib/dissertation-workspace/exporters.ts` | Offline no-DOI archival exports (`codecheck.yml` v2.0, zero-CDN XSS-escaped HTML5 certificate, SSDE `REPLICATION-README.md`) |
| `src/dossier.mjs` | `PORTABLE` (`tests/unit/dossier.test.mjs`) | `src/lib/dissertation-workspace/dossier.ts` | 6-section `VERIFICATION-APPENDIX.md`, `coverage_warning`, mandatory `scanOutboundEgress` redaction |
| `src/ai-helper.mjs` | `PORTABLE` + `CONTRACT` (`ai-helper`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/ai-helper.ts` | Contained file writes (path-traversal + extension whitelist), command/alias normalization, gated upserts, dossier refresh |
| `src/orchestrator.mjs` | `CONTRACT` (`tests/contracts/orchestrator-lifecycle.test.mjs`) | `src/lib/dissertation-workspace/orchestrator.ts` | Chapter caching, monolithic PDF single-call batching, `runAdHocFileCheck` (zero `thesis.yaml`/DOI), `N`-drift alerts, `--approve` lock |
| `src/pubbug-adapter.mjs` | `CONTRACT` + `ADAPTER-SEAM` (`engine-adapter-contract`, `pubbug-adapter`) | `src/lib/dissertation-workspace/{engine-adapter,document-loader,engine-info}.ts` | Collapses CLI subprocess seam into `InProcessPubBugEngineAdapter` and wires `fflate` `.docx` `word/document.xml` extraction into `document-loader.ts` |
| `src/ai-runner.mjs` | `ADAPTER-SEAM` (`tests/adapters/ai-runner.test.mjs`) | `src/lib/dissertation-workspace/ai-runner.ts` | `0o600` settings file, opt-in-only AI invocation, NDJSON stream parsing, timeouts & cancellation (zero `companion.tgz` changes) |
| `src/hub.mjs` | `ADAPTER-SEAM` (`hub-workspace`, `hub-ingestion`) | `src/lib/dissertation-workspace/hub.ts` | Self-contained `isBlockedHost` SSRF guard (no edits to `mcp/route.ts`), `%PDF-` check, octet-stream HTML fallback, ad hoc no-DOI uploads, deletion containment |
| `src/server.mjs`, `ui/index.html` | `STANDALONE-HOST` (`server-routes`, `pubbug-live-seam`, `ui-and-tooling`) | `src/lib/dissertation-workspace/{server.ts,ui.html}` | `127.0.0.1` + `Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF hardening (`handler.csrfToken` + `<meta name="pubbug-csrf">`), ad hoc no-DOI PDF/DOCX uploads, `GET /api/page-preview` (`pdftoppm`/`gs`/PDFKit + `501` fallback) |
| `bin/thesis-workbench.mjs` | `STANDALONE-HOST` (`tests/e2e/cli-host.test.mjs`) | `bin/dissertation.mjs` + `bin/pubbug.mjs` | `pubbug dissertation` workspace subcommands (including ad hoc `check <file>`, `ui`, `app`) & exit codes `0`/`1`/`2` alongside existing stateless commands |

---

## 3. Single-PR Env Switch (`SUT_TARGET=pubbug`) & DI Seams

All path, schema, adapter, and HTTP route coupling is centralized in `tests/helpers/` (`sut-target.mjs`, `sut-domain.mjs`, `sut-workflow.mjs`, `sut-host.mjs`, `engine-contract-suite.mjs`, `workbench-driver.mjs`) so `PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity` verifies the single PR with zero manual file edits.

Preserved DI parameters:
- `runChecks(projectDir, { chapterId, useCache, pubbugBin, adapter })`, `runAdHocFileCheck(filePath, { pubbugBin, adapter })`, and `verifyChapter(projectDir, chapterId, { force })` (`src/orchestrator.mjs`)
- `initProject(projectDir, { mode, pubbugBin, force, adapter })` (`src/manifest.mjs`)
- `applyBundle(projectDir, bundle, { pubbugBin, adapter, backendName, rawResponseText })` (`src/ai-helper.mjs`)
- `listHubProjects({ workspaceDir, activeDir, examplesDir })`, `createProjectFromUpload({ ..., doi, pubbugBin, adapter })`, and `createProjectFromUrl({ ..., pubbugBin, adapter, fetchImpl, fetchTimeoutMs })` (`src/hub.mjs`)
- `detectAiBackends({ settingsPath, searchPath, env })` and `runAutonomousAnalysis(projectDir, { ..., mode, adapter, settingsPath, searchPath, env, fetchImpl, spawnRunner })` (`src/ai-runner.mjs`)
- `createWorkbenchHandler(projectDir, { pubbugBin, adapter, workspaceDir, examplesDir, uiHtmlPath, startOnHub, settingsPath, fetchImpl, aiRunnerOptions, pdfRendererOptions, apiPrefix, csrfToken })` (`src/server.mjs`, attaches `handler.csrfToken`)
- `runCli(argv, { adapter, startServer })` (`bin/thesis-workbench.mjs`)

---

## 4. Production `pubbug` Upstream Status (Merged)

All upstream prerequisites are already merged on `dnncha/pubbug` `main`:
1. **[PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`):** `PUBBUG_OFFLINE_ONLY=1` fail-closed lock (`"offline-lock"`), Julia (`.jl`) dossier auditing, and `--mode author_draft|external_replication` disagreement validation.
2. **[PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`):** Resumes dissertation chapter auditing after per-chapter `References` headings.
