# Thesis Workbench → Production `dnncha/pubbug` Single-PR Migration Plan (Model 4: Browser-First + Shared Local CLI Core)

This document specifies the **single-PR, complete end-state** migration plan for folding all Thesis Workbench functionality into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug) using a **zero-duplication, 3-tier Model 4 architecture**:

- **Shared browser-pure core (`src/lib/dissertation-workspace/`):** 11 zero-`node:*`, zero-`Buffer` TypeScript modules backed by a tiny `WorkspaceStore` interface (Web Crypto `crypto.subtle` SHA-256 + POSIX path helpers + strict root containment) — already extracted, verified by an automated browser-purity guard, and parity-tested in `thesis-workbench`.
- **Browser UI inside PubBug’s existing `/author-review` (Tier 1 & Tier 2):** Lazy-loaded via dynamic `import()` (matching `/author-review`’s existing `project-review.ts` pattern so the `-81%` initial client bundle stays untouched), keeping `Recovery.tsx` (`localStorage` + `StorageEvent` cross-tab conflict detection) untouched for single-draft text recovery while storing multi-file/dissertation workspace state in a separate **IndexedDB** store (`pubbug.dissertation.workspace.v1`, Tier 1, zero install on Safari/Firefox/Chrome) with optional **`showDirectoryPicker()`** local folder sync (Tier 2 on Chrome/Edge) and graceful CLI handoff for script execution.
- **Local CLI & Disk Runtime under `pubbug dissertation` (Tier 3):** Uses the exact same core modules via `NodeWorkspaceStore` + `InProcessPubBugEngineAdapter` (with `fflate` `.docx` extraction) for terminal automation, ad hoc `pubbug dissertation check <file>`, `--approve` 2× determinism rehearsal of R/Python/Stata/Julia scripts, Lean 4 audits, and optional local server (`pubbug dissertation app`).

Once this single PR merges into `dnncha/pubbug`, **all Thesis Workbench code lives inside `dnncha/pubbug`**—there is no second-stage cutover or ongoing shim maintenance in `thesis-workbench`.

See [tests/MIGRATION-MAP.md](./tests/MIGRATION-MAP.md) for the companion module-by-module test map and single-command parity runner (`npm run test:parity`).

---

## 1. Executive Summary, Product Mission & 3-Tier Model 4 Architecture

### 1.1 Primary Mission: Informal, No-DOI Pre-Submission Self-Audit

Thesis Workbench exists primarily so **students and professors can run informal self-audits on unpublished, non-finalized manuscripts, dissertations, tables, and analysis scripts before submission**—with **no DOI required, no account, no public upload, and zero forced submission**:

- **Zero-install browser self-audit (`/author-review`, Tiers 1–2):** Drop any unpublished `.docx`, `.pdf`, `.tex`, `.md`, plus optional scripts/tables into `/author-review` with no account, no DOI, and no server upload. Get chapter segmentation, `>40%` skipped-pages coverage warnings, 7-rule static script portability preflight, SHA-256 exhibit/script staleness tracking, printed-page visual inspection (browser `pdfjs-dist` `<canvas>`), Two-Hypothesis disagreement tracking, PII egress redaction, and downloadable Committee/CODECHECK/SSDE exports.
- **Full local disk & execution self-audit (`pubbug dissertation`, Tier 3):** Run `pubbug dissertation check <draft-file>` (ad hoc offline check, zero `thesis.yaml`, zero disk writes) or `pubbug dissertation init`/`check`/`preflight`/`rehearse --approve`/`export`/`app` on `127.0.0.1` for local R/Python/Stata/Julia execution, Lean 4 proof checks, and air-gapped workflows.
- **Strictly opt-in DOI & citation bridges:**
  - **Published DOI submission handoff:** If a document *does* have a valid published DOI (e.g., `external_replication` mode or a seminar), the opt-in 1-click handoff into **Audit Studio** (`/studio#import=...`) and **Contribute** (`/contribute#draft=...`) activates with mandatory PII redaction. Unpublished no-DOI drafts never prompt for or permit public submission.
  - **Draft reference screening (`/screen`):** Both unpublished drafts and published works offer an explicit, opt-in **Screen References** button (`POST /api/pubbug/screen-references` / `screen-references` CLI / browser `/author-review` button) that extracts **only** cited public identifiers (DOIs, PMIDs, arXiv IDs from `.bib`/`.ris`/reference sections — never draft prose, titles, or local paths) and opens PubBug’s OpenAlex-backed `/screen?ids=...` retraction & finding screener.
  - **Published DOI PDF recovery (`external_replication` only):** When pasting a published DOI or blocked publisher URL into `import-url` / `/api/hub/import-url` (never on `author_draft` uploads, and disabled whenever `PUBBUG_OFFLINE_ONLY=1`), `hub.ts` can fall back to OpenAlex + Europe PMC (honoring `OPENALEX_API_KEY` for `content.openalex.org` without logging/storing the key, and delegating to `paper-fetch.ts` metadata where helpful) plus an optional CLI-only `--fetchpdf` / `PUBBUG_FETCHPDF_FALLBACK=1` local `fetchpdf --no-playwright --no-cookies --tracksource` fallback (with optional `UNPAYWALL_EMAIL`) when `fetchpdf` is installed on `PATH` (zero hard Python dependency).

### 1.2 Three-Tier Progressive Fallback Matrix (Zero Duplication)

| Capability | Tier 1: Pure Browser + IndexedDB *(Zero install, any browser)* | Tier 2: Browser + Linked Local Folder *(`showDirectoryPicker`, Chrome/Edge)* | Tier 3: Local CLI (`pubbug dissertation` + `NodeWorkspaceStore`) |
| :--- | :--- | :--- | :--- |
| **Ad hoc no-DOI draft check (`.pdf`, `.docx`, `.tex`, `.md`)** | Full (IndexedDB removes `localStorage` 5 MB quota & 30 MB recovery ceiling) | Full | Full (`pubbug dissertation check <file>` & `app`) |
| **Chapter segmentation, `>40%` skipped-pages warning, `N`-drift** | Full (pure TS `provenance.ts`) | Full | Full |
| **7-rule static script portability preflight (`.r`/`.py`/`.do`/`.jl`/`.inp`)** | Full (pure TS `preflight-core.ts`) | Full (rescans folder in 1 click) | Full |
| **Two-Hypothesis gates & PII/participant-table egress redaction** | Full (pure TS `gates-core.ts`) | Full | Full |
| **Printed page visual inspector** | Full (browser `pdfjs-dist` `<canvas>` per page) | Full | Full (`GET /api/page-preview` `pdftoppm`/`gs`/PDFKit) |
| **Committee & archival exports (`VERIFICATION-APPENDIX.md`, HTML certificate, `codecheck.yml`, SSDE `README`)** | Full (browser download + exportable `thesis.yaml`) | Full (writes directly to thesis folder) | Full |
| **SHA-256 exhibit freshness & script→table lineage DAG** | Snapshot-based (re-hashes dropped updates; persisted in IndexedDB) | Live on-disk (1-click re-hash without re-uploading) | Live on-disk (`thesis.yaml` + CLI) |
| **Execute & 2×-rehearse local R/Python/Stata/Julia scripts (`--approve`) + Lean 4** | Graceful fallback: static preflight + exact copy-paste `pubbug dissertation rehearse <job> --approve` command | Graceful fallback (browser sandbox cannot spawn OS processes) | Full local execution (`--approve` gate) |

### 1.3 Minimal-Blast-Radius Single PR Boundary

- **Strictly UNTOUCHED in `dnncha/pubbug`:**
  - `src/app/api/mcp/route.ts` (keep SSRF guard self-contained in `hub.ts`)
  - `src/lib/forensics/dissertation-inventory.ts` (keep `normalizeExhibitLabel` & `coverage_warning` in `provenance.ts`)
  - `src/components/Studio.tsx`, `src/app/studio/`, `src/app/workbench/` (zero Studio bundle regression; never collide with Assumption Workbench)
  - `public/companion.tgz` and `public/mcp.tgz` (zero tarball bloat; `scripts/check-packages.mjs` passes unchanged)
  - Zero binary example fixtures committed (tests use synthetic PDF/DOCX/text generators)
- **Existing files touched in `dnncha/pubbug` (strictly bounded):**
  1. `src/app/author-review/` (`AuthorReview.tsx` + `project-review.ts`; leave `Recovery.tsx` `localStorage` cross-tab conflict detection untouched) — strictly additive, lazy-loaded (`next/dynamic` / dynamic `import()`) workspace/export/preflight panels + separate `IndexedDbWorkspaceStore` (`pubbug.dissertation.workspace.v1`) + optional `showDirectoryPicker` folder link, preserving existing single-manuscript `/author-review` flows and `scripts/author-review.cjs` Playwright gates 100%.
  2. `bin/dissertation.mjs` — wire workspace subcommands (`init`, `status`, `check [chapter-id|file]`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `screen-references`, `import-url [--openalex|--no-openalex] [--fetchpdf] [--email]`, `export`, `import-plan`, `ui`, `app`), add `{ adapter, startServer, fetchImpl, fetchpdfRunner }` DI to `runDissertationCli`, return exit `0` on `--help`/`-h`, and delegate document/Lean loading to `document-loader.ts` (adding `fflate` `.docx` `word/document.xml` extraction).
  3. `bin/pubbug.mjs` — delegate `version --json` hash calculation to `engine-info.ts` and advertise `"dissertation-workspace"`.
  4. `NET.md` — register the new `scripts/dissertation-workspace-*.test.mjs` test signals.

### 1.4 Non-Negotiable Product, Security & Privacy Invariants

- **Browser-purity boundary (CI-enforced):** All 11 browser-pure core modules MUST have **zero `node:*` imports**, **zero `Buffer.*` calls**, and **zero `process.*` globals**, proven by the automated guard in `tests/e2e/ui-and-tooling.test.mjs` and verified byte-for-byte across `MemoryWorkspaceStore` and `NodeWorkspaceStore` in `tests/contracts/workspace-store-parity.test.mjs`.
- **Ad hoc no-DOI pre-submission default (zero forced submission):** Browser `/author-review`, local Hub uploads, `initProject`, and `runAdHocFileCheck` default to `mode: "author_draft"`, require no DOI, work offline, export all committee/archival artifacts without a DOI, and keep PubBug handoff strictly opt-in and hard-gated to valid DOIs.
- **Offline-by-default deterministic engine:** `manifest.engine.allow_network` is locked to `false`; in-process calls invoke strictly local forensic functions (`dissertation-inventory.ts`, `local-dossier.ts`, `lean-audit.ts`, `pdf-links-audit.ts`).
- **Loopback-only server binding & cross-origin defense:** Local HTTP endpoints bind exclusively to `"127.0.0.1"` and enforce loopback `Host` validation, same-origin `Origin` validation, `Sec-Fetch-Site: cross-site` rejection, and `X-PubBug` CSRF token verification (`<meta name="pubbug-csrf">` + `handler.csrfToken`) on all state-mutating and browser-origin `/api/*` requests while allowing origin-less native readiness polls (`GET /api/hub/projects`).
- **Explicit human `--approve` execution gate:** `runDeclaredJob` and `rehearseDeclaredJob` refuse execution without explicit `approve: true` / `--approve`; `applyBundle` never executes scripts.
- **Mandatory outbound PII / secret / participant-table egress redaction:** `scanOutboundEgress` runs unconditionally on AI prompts, exported dossiers, and optional DOI handoffs (stripping `[Gate: ...]` annotations and gating raw flags behind `--include-raw-flags`).
- **`0o600` local settings permissions, SSRF protection, and strict filesystem containment** preserved across all Node/CLI/server surfaces.

---

## 2. Target Architecture & Ownership Map in `dnncha/pubbug`

### 2.1 Build, TypeScript & Linter Constraints in `dnncha/pubbug`

1. **Strict `tsconfig.json` flags:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`, `allowUnreachableCode: false`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true` (string literal unions + `as const`, explicit `| undefined` on optional interface fields).
2. **Type-aware `oxlint` (`pnpm check`):** Runs `oxlint --type-aware --type-check --deny-warnings` across `src/`, `scripts/`, and `bin/` (`typescript/no-explicit-any`, `typescript/no-non-null-assertion`, `typescript/consistent-type-imports`, `typescript/only-throw-error`, `typescript/no-floating-promises`, `import/no-cycle`).
3. **CommonJS transpile compatibility (`scripts/load-engine.mjs`) & Node test runner:** `load-engine.mjs` transpiles `.ts` to CommonJS (`ES2022`) and `pnpm test` runs `node scripts/run-node-tests.mjs scripts/*.test.mjs`. **Never use `import.meta.url` or `import.meta.dirname` inside `src/lib/**/*.ts`**.

### 2.2 Module-by-Module Ownership Matrix (1:1 Port Into `dnncha/pubbug`)

#### A. Browser-Pure Core (ZERO `node:*`, ZERO `Buffer` — Shared by `/author-review` Browser UI & `pubbug dissertation` CLI)

| `thesis-workbench` Source | Target Path in `dnncha/pubbug` | Role in Browser (`/author-review`) & CLI |
| :--- | :--- | :--- |
| `src/constants.mjs` | `src/lib/dissertation-workspace/types.ts` | Leaf constants & strict TS interfaces (`MANIFEST_FILENAME`, `STATE_DIRNAME`, modes, statuses). |
| `src/workspace-store.mjs` | `src/lib/dissertation-workspace/workspace-store.ts` | `WorkspaceStore` interface, `MemoryWorkspaceStore`, Web Crypto `sha256Bytes`/`sha256TextAsync`, `toBase64UrlUtf8`, pure POSIX path helpers. |
| `src/yaml.mjs` | `src/lib/dissertation-workspace/yaml.ts` | Zero-dep YAML 1.2 subset (`parseYaml`, `stringifyYaml`) for browser & CLI `thesis.yaml` import/export. |
| `src/provenance.mjs` | `src/lib/dissertation-workspace/provenance.ts` | `normalizeExhibitLabel`, `>40%` skipped-pages `coverage_warning` (`extractAuditPageCoverage`, `aggregatePageCoverage`, `buildCoverageWarning`), binding coverage. |
| `src/hash-graph-core.mjs` | `src/lib/dissertation-workspace/hash-graph-core.ts` | Store-backed `hashFileListFromStore`, `hashFilesCombinedFromStore`, `evaluateChapterStalenessFromStore`, `computeChapterCacheKeyAsync`. |
| `src/lineage-core.mjs` | `src/lib/dissertation-workspace/lineage-core.ts` | Store-backed `hashJobInputsAndCommandFromStore`, `evaluateJobLineageFromStore`, `attachUpstreamStalenessFromStore`. |
| `src/gates-core.mjs` | `src/lib/dissertation-workspace/gates-core.ts` | `BUNDLE_SCHEMA`, `scanOutboundEgress`, `evaluateTwoHypothesisRubric`, `auditIncomingBundlePure`, async `auditIncomingBundleFromStore` (for IndexedDB / FileSystemDirectoryHandle). |
| `src/preflight-core.mjs` | `src/lib/dissertation-workspace/preflight-core.ts` | 7-rule static portability scanner (`scanScriptPreflightPure`, `scanProjectPreflightFromStore`, `buildCleanRehearsalEnv`). |
| `src/exporters-core.mjs` | `src/lib/dissertation-workspace/exporters-core.ts` | Pure generators (`buildAiDisclosure`, `generateCodecheckYaml`, `generateCodecheckCertificateHtml`, `generateSsdeReadmeMarkdown`, `renderStandardArtifact`). |
| `src/dossier-core.mjs` | `src/lib/dissertation-workspace/dossier-core.ts` | Pure 6-section `renderDossierMarkdown(status)` with mandatory `scanOutboundEgress` redaction. |
| `src/pubbug-handoff.mjs` | `src/lib/dissertation-workspace/pubbug-handoff.ts` | Opt-in DOI/UNT-ARK normalization, APA `()`/`[]` proof parsing, `[Gate: ...]` stripping, Web-safe base64url / `src/lib/handoff.ts` delegation, and citation-ID-only `/screen` handoff (`extractReferenceIdentifiers`, `extractProjectReferenceIdentifiersFromStore`, `buildPubBugScreenHandoff`). |

#### B. Node / CLI / Local Host Layer (Thin Disk & Process Adapters for Tier 3 `pubbug dissertation`)

| `thesis-workbench` Source | Target Path in `dnncha/pubbug` | Notes |
| :--- | :--- | :--- |
| `src/node-workspace-store.mjs` | `src/lib/dissertation-workspace/node-workspace-store.ts` | `NodeWorkspaceStore` implementing `WorkspaceStore` over `node:fs` / `node:crypto`. |
| `src/hash-graph.mjs` | `src/lib/dissertation-workspace/hash-graph.ts` | Thin Node wrapper accepting `projectDir` or `WorkspaceStore` + sync `sha256Text`/`computeChapterCacheKey`. |
| `src/lineage.mjs` | `src/lib/dissertation-workspace/lineage.ts` | Thin Node wrapper delegating to `lineage-core.ts` + `NodeWorkspaceStore`. |
| `src/gates.mjs` | `src/lib/dissertation-workspace/gates.ts` | Thin Node wrapper supplying `existsSync` or `store.hasSync` to `gates-core.ts`. |
| `src/preflight.mjs` | `src/lib/dissertation-workspace/preflight.ts` | Thin Node wrapper delegating static scans to `preflight-core.ts` + adding `--approve` `rehearseJobDeterminism`. |
| `src/exporters.mjs` | `src/lib/dissertation-workspace/exporters.ts` | Thin Node wrapper writing `renderStandardArtifact` output to disk (`exportStandardArtifact`). |
| `src/dossier.mjs` | `src/lib/dissertation-workspace/dossier.ts` | Thin Node wrapper calling `getProjectStatus` + `renderDossierMarkdown` + `writeFile`. |
| `src/pubbug-adapter.mjs` | `src/lib/dissertation-workspace/{engine-adapter,document-loader,engine-info}.ts` | Collapses CLI subprocess seam into `InProcessPubBugEngineAdapter`, wires `fflate` `.docx` `word/document.xml` extraction in `document-loader.ts`, centralizes `computeEngineInfo` (`engine-info.ts`, preserving `offline-dossier.ts` in `hashInputs`). |
| `src/manifest.mjs` | `src/lib/dissertation-workspace/manifest.ts` | `normalizeManifest`, `validateManifest`, `loadManifest`, `saveManifest`, `initProject` (`author_draft` default), `importReplicationPlan`. |
| `src/project-status.mjs` | `src/lib/dissertation-workspace/project-status.ts` | Acyclic leaf status aggregator (`getProjectStatus` with `coverage_warning` rollup). |
| `src/ai-helper.mjs` | `src/lib/dissertation-workspace/ai-helper.ts` | `buildAiHelperPrompt`, `extractBundleFromText`, `applyBundle`, `resolveSafeTarget`. |
| `src/orchestrator.mjs` | `src/lib/dissertation-workspace/orchestrator.ts` | `runChecks`, `runAdHocFileCheck`, `verifyChapter`, `runDeclaredJob`, `rehearseDeclaredJob`, `runProjectPreflight`. |
| `src/hub.mjs` | `src/lib/dissertation-workspace/hub.ts` | Self-contained `isBlockedHost` SSRF guard + local Hub lifecycle (`listHubProjects`, `createProjectFromUpload`, `createProjectFromUrl` with opt-in published-DOI OpenAlex/Europe PMC/`OPENALEX_API_KEY` + CLI-only `fetchpdf` recovery, `deleteLocalProject`, `clearProjectCache`). |
| `src/ai-runner.mjs` | `src/lib/dissertation-workspace/ai-runner.ts` | `0o600` settings, opt-in CLI/Gemini runner, NDJSON streaming (keeps `public/companion.tgz` untouched). |
| `src/server.mjs`, `ui/index.html` | `src/lib/dissertation-workspace/{server.ts,ui.html}` | Hardened `127.0.0.1:4321` local UI (`Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF + `/api/page-preview`) for air-gapped / offline `pubbug dissertation app` users. |
| `bin/thesis-workbench.mjs` | `bin/dissertation.mjs` + `bin/pubbug.mjs` | Extends `runDissertationCli(argv, { adapter, startServer, fetchImpl, fetchpdfRunner } = {})` with workspace subcommands (`init`, `status`, `check [chapter-id\|file]`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `screen-references`, `import-url`, `export`, `import-plan`, `ui`, `app`). |

---

## 3. Single-PR Internal Build Sequence & Verification Gate

All work lands in **ONE PR on `dnncha/pubbug`** (5 clean internal commits):

1. **Commit 1 — Browser-Pure Core Library:** Port the 11 zero-`node:*` core modules into `src/lib/dissertation-workspace/` + `scripts/dissertation-workspace-unit.test.mjs`.
2. **Commit 2 — Node Store, In-Process Engine Adapter (`.docx`/`.pdf`/`.tex`/Lean) & Workflow:** Port `node-workspace-store.ts`, `document-loader.ts` (with `fflate` `.docx` extraction), `engine-info.ts`, `engine-adapter.ts`, wrappers, `manifest.ts`, `project-status.ts`, `ai-helper.ts`, `orchestrator.ts`, `hub.ts`, `index.ts` + `scripts/dissertation-workspace-contracts.test.mjs` (including dual-store `MemoryWorkspaceStore` vs `NodeWorkspaceStore` parity).
3. **Commit 3 — Unified `pubbug dissertation` CLI & Optional Offline Local UI:** Wire workspace subcommands (including ad hoc `check <file>`) into `bin/dissertation.mjs`, `"dissertation-workspace"` capability into `bin/pubbug.mjs`, plus `ai-runner.ts`, `server.ts`, `ui.html` + `scripts/dissertation-workspace-cli.test.mjs` & `scripts/dissertation-workspace-server.test.mjs`.
4. **Commit 4 — Browser-First `/author-review` Integration (Tiers 1 & 2):**
   - Keep `Recovery.tsx` (`localStorage` + `StorageEvent` cross-tab conflict detection) 100% untouched for single-draft text recovery, and add a separate `IndexedDbWorkspaceStore` (`pubbug.dissertation.workspace.v1`) plus optional `FileSystemAccessWorkspaceStore` (`showDirectoryPicker()` on Chrome/Edge with automatic fallback to IndexedDB on Safari/Firefox) for multi-file/dissertation workspaces.
   - Wire the lazy-loaded browser-pure core (`provenance.ts` `>40%` skipped-pages warning, `preflight-core.ts` 7-rule script scan, `hash-graph-core.ts`/`lineage-core.ts` staleness DAG, `gates-core.ts` async `auditIncomingBundleFromStore`, `pubbug-handoff.ts` citation-ID-only `/screen` handoff, `dossier-core.ts` + `exporters-core.ts` Committee/CODECHECK/SSDE downloads, and graceful Tier 3 CLI rehearsal instructions) into `/author-review` behind dynamic `import()` so initial client bundle size and `scripts/author-review.cjs` stay untouched.
5. **Commit 5 — `NET.md` Registration & Full Gate Verification:** Register all new `scripts/dissertation-workspace-*.test.mjs` signals in `NET.md` and pass the full CI + Playwright gate.

### Pre-Merge Verification Gate (Single PR)
1. **In `dnncha/pubbug`:**
   ```sh
   corepack pnpm typecheck
   corepack pnpm check
   corepack pnpm test
   for f in bin/*.mjs; do node --check "$f"; done
   bash scripts/gate.sh
   ```
2. **Single-command cross-repo parity check from `thesis-workbench` (all 23 suites, zero edits):**
   ```sh
   PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity
   ```

Once this single PR merges into `dnncha/pubbug`, **all Thesis Workbench code lives inside `dnncha/pubbug`**.

---

## 4. Single-Command Parity Verification Matrix (`SUT_TARGET=pubbug`)

| Tier & Suite(s) | `thesis-workbench` Files | Single-PR Parity Expectation (`npm run test:parity`) | Target Test File in `dnncha/pubbug` |
| :--- | :--- | :--- | :--- |
| **Tier 1: `PORTABLE`** (11 unit suites) | `tests/unit/{yaml,hash-graph,lineage,gates,preflight,provenance,pubbug-handoff,manifest,exporters,dossier,ai-helper}.test.mjs` | **All 11 suites pass unchanged** against `src/lib/dissertation-workspace/*.ts` | `scripts/dissertation-workspace-unit.test.mjs` |
| **Tier 2: `CONTRACT`** (4 dual-mode suites) | `tests/contracts/{engine-adapter-contract,orchestrator-lifecycle,handoff-schema-contract,workspace-store-parity}.test.mjs` | **All 4 suites pass**, proving `InProcessPubBugEngineAdapter`, ad hoc no-DOI `author_draft` + `runAdHocFileCheck`, live Zod handoff, and byte-identical `MemoryWorkspaceStore` vs `NodeWorkspaceStore` parity | `scripts/dissertation-workspace-contracts.test.mjs` |
| **Tier 3: `ADAPTER-SEAM`** (4 boundary suites) | `tests/adapters/{pubbug-adapter,hub-workspace,hub-ingestion,ai-runner}.test.mjs` | `hub-workspace`, `hub-ingestion`, and `ai-runner` pass against `hub.ts` & `ai-runner.ts`; `pubbug-adapter` skips cleanly under `SUT_TARGET=pubbug` | `scripts/workbench-upstream-seam.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
| **Tier 4: `STANDALONE-HOST`** (4 host & E2E suites) | `tests/e2e/{cli-host,server-routes,ui-and-tooling,pubbug-live-seam}.test.mjs` | `cli-host` verifies `pubbug dissertation` (including ad hoc `check <file>`, `screen-references`, `import-url --fetchpdf`, & `ui`/`app` flags); `server-routes` verifies all 33 routes (including `/api/pubbug/screen-references`), `.docx` upload, mocked `pdftoppm`/`gs` `/api/page-preview`, & CSRF/Origin/Host security; `ui-and-tooling` enforces the browser-purity guard & ported `server.ts`/`ui.html` parity; `pubbug-live-seam` runs via `InProcessPubBugEngineAdapter` | `scripts/dissertation-workspace-cli.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
