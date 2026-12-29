# Test Architecture & Single-PR PubBug Migration Map (Model 4)

This test suite is organized into **4 explicit migration tiers** so that every test protects `thesis-workbench` today *and* verifies the **single-PR Model 4 migration** (Browser-First `/author-review` + Shared Local CLI Core) into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug) in one command (`PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity`). Once that single PR merges, **all Thesis Workbench code lives inside `dnncha/pubbug`**. For the full plan, see [MIGRATION-PLAN.md](../MIGRATION-PLAN.md).

Both `thesis-workbench` and production `pubbug` use Node's built-in `node:test` + `node:assert/strict` runner (Node `>= 22`, invoked via `scripts/run-tests.mjs` so directory expansion and `--sut=pubbug` / `--require-live` flags work identically on macOS, Linux, and Windows).

---

## 1. Test Tiers & Single-PR Migration Expectations

Every test file declares its tier in a 2-line header (`// @tier ...` and `// @module ...`):

| Tier | Directory | Command | Requires Local `pubbug`? | Single-PR Verification Expectation (`SUT_TARGET=pubbug`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Domain Unit** (`PORTABLE`) | `tests/unit/` | `npm run test:unit` | No | **All 11 suites pass unchanged** against `src/lib/dissertation-workspace/*.ts` (YAML, manifest, hash graph, lineage, egress/rubric gates, script preflight, provenance & `>40%` skipped-pages warning, opt-in DOI handoff, dossier & no-DOI archival exports). |
| **2. Invariant & Workflow Contracts** (`CONTRACT`) | `tests/contracts/` | `npm run test:contracts` | Dual-mode (`FakePubBugAdapter` + live/in-process parity) | **All 4 suites pass** (`engine-adapter-contract`, `orchestrator-lifecycle`, `handoff-schema-contract`, `workspace-store-parity`), proving byte-identical behavior across `MemoryWorkspaceStore` (browser) and `NodeWorkspaceStore` (CLI), ad hoc no-DOI `author_draft` + `runAdHocFileCheck`, `--approve` lock, AI rubric gate, `>40%` skipped-pages warning, and live Zod handoff parity. |
| **3. Seam / Adapter Characterization** (`ADAPTER-SEAM`) | `tests/adapters/` | `npm run test:adapters` | No | `hub-workspace`, `hub-ingestion`, and `ai-runner` verify SSRF protection, octet-stream HTML fallback, `0o600` settings, and NDJSON streaming; `pubbug-adapter` skips cleanly under `SUT_TARGET=pubbug`. |
| **4. Standalone Host & Live E2E** (`STANDALONE-HOST`) | `tests/e2e/` | `npm run test:e2e` | `pubbug-live-seam` only | `cli-host` verifies `pubbug dissertation` (including ad hoc `check <file>` & `ui`/`app` flags); `server-routes` verifies all 32 routes, `.docx` & `.pdf` no-DOI uploads, mocked `pdftoppm`/`gs` `/api/page-preview`, & `Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF security; `ui-and-tooling` enforces the **zero-`node:*` browser-purity guard** & ported `server.ts`/`ui.html` parity; `pubbug-live-seam` runs via `InProcessPubBugEngineAdapter`. |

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

## 2. Module-by-Module Migration Matrix (Browser-Pure Core + Node CLI Layer)

| `thesis-workbench` Module | Browser-Pure? | Test Tier & Suite(s) | Target in `dnncha/pubbug` (Single PR) | Invariant Contract Protected |
| :--- | :---: | :--- | :--- | :--- |
| `src/constants.mjs` | **Yes** | `PORTABLE` (`manifest`, `sut-domain`) | `src/lib/dissertation-workspace/types.ts` | Leaf constants & strict TS interfaces with zero `node:*` imports |
| `src/workspace-store.mjs` | **Yes** | `CONTRACT` (`workspace-store-parity`) | `src/lib/dissertation-workspace/workspace-store.ts` | `WorkspaceStore` contract, `MemoryWorkspaceStore`, Web Crypto SHA-256, `toBase64UrlUtf8`, pure POSIX path helpers |
| `src/yaml.mjs` | **Yes** | `PORTABLE` (`yaml`) | `src/lib/dissertation-workspace/yaml.ts` | Lossless round-trip of `thesis.yaml`, PyYAML multiline scalars, block chomping, anchors/aliases |
| `src/provenance.mjs` | **Yes** | `PORTABLE` (`provenance`) | `src/lib/dissertation-workspace/provenance.ts` | Canonical exhibit normalization (`Table 1` ≠ `Table 10`), `>40%` skipped-pages `coverage_warning`, & binding coverage |
| `src/hash-graph-core.mjs` | **Yes** | `CONTRACT` (`workspace-store-parity`) | `src/lib/dissertation-workspace/hash-graph-core.ts` | Store-backed exhibit freshness & Web Crypto cache keys (identical to Node SHA-256) |
| `src/lineage-core.mjs` | **Yes** | `CONTRACT` (`workspace-store-parity`) | `src/lib/dissertation-workspace/lineage-core.ts` | Store-backed `inputs` + `depends` + `command` hashing & `upstream_stale` upgrades |
| `src/gates-core.mjs` | **Yes** | `PORTABLE` + `CONTRACT` (`gates`, `workspace-store-parity`) | `src/lib/dissertation-workspace/gates-core.ts` | Outbound PII/path/secret/raw-table redaction, Two-Hypothesis rubric, pure bundle gate |
| `src/preflight-core.mjs` | **Yes** | `PORTABLE` + `CONTRACT` (`preflight`, `workspace-store-parity`) | `src/lib/dissertation-workspace/preflight-core.ts` | 7-rule static portability scan across `.r`/`.py`/`.do`/`.jl`/`.mjs`/`.js`/`.inp` over any `WorkspaceStore` |
| `src/exporters-core.mjs` | **Yes** | `PORTABLE` + `CONTRACT` (`exporters`, `workspace-store-parity`) | `src/lib/dissertation-workspace/exporters-core.ts` | Pure browser-downloadable generators (`codecheck.yml` v2.0, zero-CDN XSS-escaped HTML5 certificate, SSDE `REPLICATION-README.md`) |
| `src/dossier-core.mjs` | **Yes** | `PORTABLE` + `CONTRACT` (`dossier`, `workspace-store-parity`) | `src/lib/dissertation-workspace/dossier-core.ts` | Pure 6-section `renderDossierMarkdown(status)` with `coverage_warning` & mandatory `scanOutboundEgress` |
| `src/pubbug-handoff.mjs` | **Yes** | `PORTABLE` + `CONTRACT` (`pubbug-handoff`, `handoff-schema-contract`) | `src/lib/dissertation-workspace/pubbug-handoff.ts` → `src/lib/handoff.ts` | Opt-in DOI/UNT-ARK handoff (rejected when no DOI), APA `()`/`[]` proof parsing, `[Gate: ...]` stripping, Web-safe base64url, citation-ID-only `/screen` handoff, live Zod parity |
| `src/node-workspace-store.mjs` | Node | `CONTRACT` (`workspace-store-parity`) | `src/lib/dissertation-workspace/node-workspace-store.ts` | `NodeWorkspaceStore` implementing `WorkspaceStore` over `node:fs` / `node:crypto` |
| `src/hash-graph.mjs` | Node | `PORTABLE` (`hash-graph`) | `src/lib/dissertation-workspace/hash-graph.ts` | Thin Node wrapper over `hash-graph-core.ts` + sync `sha256Text`/`computeChapterCacheKey` |
| `src/lineage.mjs` | Node | `PORTABLE` (`lineage`) | `src/lib/dissertation-workspace/lineage.ts` | Thin Node wrapper over `lineage-core.ts` + `NodeWorkspaceStore` |
| `src/gates.mjs` | Node | `PORTABLE` (`gates`) | `src/lib/dissertation-workspace/gates.ts` | Thin Node wrapper passing `existsSync` or `store.hasSync` to `gates-core.ts` |
| `src/preflight.mjs` | Node | `PORTABLE` (`preflight`) | `src/lib/dissertation-workspace/preflight.ts` | Thin Node wrapper over `preflight-core.ts` + `--approve` 2× clean-env `rehearseJobDeterminism` |
| `src/exporters.mjs` | Node | `PORTABLE` (`exporters`) | `src/lib/dissertation-workspace/exporters.ts` | Thin Node disk writer over `exporters-core.ts` (`exportStandardArtifact`) |
| `src/dossier.mjs` | Node | `PORTABLE` (`dossier`) | `src/lib/dissertation-workspace/dossier.ts` | Thin Node disk writer over `dossier-core.ts` (`generateDossierMarkdown`, `exportDossier`) |
| `src/manifest.mjs` | Node | `PORTABLE` + `CONTRACT` (`manifest`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/manifest.ts` | Default private `author_draft` mode (no DOI), hard `allow_network: false` lock, `initProject`, `importReplicationPlan` |
| `src/project-status.mjs` | Node | `CONTRACT` (`orchestrator-lifecycle`) | `src/lib/dissertation-workspace/project-status.ts` | Acyclic live staleness + `coverage_warning` + binding coverage rollup (`oxlint` `import/no-cycle` safe) |
| `src/ai-helper.mjs` | Node | `PORTABLE` + `CONTRACT` (`ai-helper`, `orchestrator-lifecycle`) | `src/lib/dissertation-workspace/ai-helper.ts` | Contained file writes (path-traversal + extension whitelist), command/alias normalization, gated upserts, dossier refresh |
| `src/orchestrator.mjs` | Node | `CONTRACT` (`orchestrator-lifecycle`) | `src/lib/dissertation-workspace/orchestrator.ts` | Chapter caching, monolithic PDF single-call batching, `runAdHocFileCheck` (zero `thesis.yaml`/DOI), `N`-drift alerts, `--approve` lock |
| `src/pubbug-adapter.mjs` | Node | `CONTRACT` + `ADAPTER-SEAM` (`engine-adapter-contract`, `pubbug-adapter`) | `src/lib/dissertation-workspace/{engine-adapter,document-loader,engine-info}.ts` | Collapses CLI subprocess seam into `InProcessPubBugEngineAdapter` and wires `fflate` `.docx` `word/document.xml` extraction into `document-loader.ts` |
| `src/ai-runner.mjs` | Node | `ADAPTER-SEAM` (`ai-runner`) | `src/lib/dissertation-workspace/ai-runner.ts` | `0o600` settings file, opt-in-only AI invocation, NDJSON stream parsing, timeouts & cancellation |
| `src/hub.mjs` | Node | `ADAPTER-SEAM` (`hub-workspace`, `hub-ingestion`) | `src/lib/dissertation-workspace/hub.ts` | Self-contained `isBlockedHost` SSRF guard, `%PDF-` check, octet-stream HTML fallback, opt-in published-DOI OpenAlex/EPMC + `fetchpdf` recovery, ad hoc no-DOI uploads, deletion containment |
| `src/server.mjs`, `ui/index.html` | Node | `STANDALONE-HOST` (`server-routes`, `pubbug-live-seam`, `ui-and-tooling`) | `src/lib/dissertation-workspace/{server.ts,ui.html}` | Hardened `127.0.0.1:4321` offline fallback UI (`Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF, `.pdf`/`.docx` uploads, `GET /api/page-preview`) |
| `bin/thesis-workbench.mjs` | Node | `STANDALONE-HOST` (`cli-host`) | `bin/dissertation.mjs` + `bin/pubbug.mjs` | `pubbug dissertation` workspace subcommands (including ad hoc `check <file>`, `ui`, `app`) & exit codes `0`/`1`/`2` |

---

## 3. Single-PR Env Switch (`SUT_TARGET=pubbug`) & DI Seams

All path, schema, adapter, and HTTP route coupling is centralized in `tests/helpers/` (`sut-target.mjs`, `sut-domain.mjs`, `sut-workflow.mjs`, `sut-host.mjs`, `engine-contract-suite.mjs`, `workbench-driver.mjs`) so `PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity` verifies the single PR with zero manual file edits.

Preserved DI parameters:
- `runChecks(projectDir, { chapterId, useCache, pubbugBin, adapter })`, `runAdHocFileCheck(filePath, { pubbugBin, adapter })`, and `verifyChapter(projectDir, chapterId, { force })` (`src/orchestrator.mjs`)
- `initProject(projectDir, { mode, pubbugBin, force, adapter })` (`src/manifest.mjs`)
- `applyBundle(projectDir, bundle, { pubbugBin, adapter, backendName, rawResponseText })` (`src/ai-helper.mjs`)
- `listHubProjects({ workspaceDir, activeDir, examplesDir })`, `createProjectFromUpload({ ..., doi, pubbugBin, adapter })`, and `createProjectFromUrl({ ..., pubbugBin, adapter, fetchImpl, fetchTimeoutMs, openAlexFallback, openAlexApiKey, fetchpdfFallback, unpaywallEmail, fetchpdfRunner, env })` (`src/hub.mjs`)
- `detectAiBackends({ settingsPath, searchPath, env })` and `runAutonomousAnalysis(projectDir, { ..., mode, adapter, settingsPath, searchPath, env, fetchImpl, spawnRunner })` (`src/ai-runner.mjs`)
- `createWorkbenchHandler(projectDir, { pubbugBin, adapter, workspaceDir, examplesDir, uiHtmlPath, startOnHub, settingsPath, fetchImpl, aiRunnerOptions, pdfRendererOptions, apiPrefix, csrfToken })` (`src/server.mjs`, attaches `handler.csrfToken`)
- `runCli(argv, { adapter, startServer, fetchImpl, fetchpdfRunner, env })` (`bin/thesis-workbench.mjs`)

---

## 4. Production `pubbug` Upstream Status (Merged)

All upstream prerequisites are already merged on `dnncha/pubbug` `main`:
1. **[PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`):** `PUBBUG_OFFLINE_ONLY=1` fail-closed lock (`"offline-lock"`), Julia (`.jl`) dossier auditing, and `--mode author_draft|external_replication` disagreement validation.
2. **[PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`):** Resumes dissertation chapter auditing after per-chapter `References` headings.
