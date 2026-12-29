# Thesis Workbench → Production `dnncha/pubbug` Single-PR Migration Plan

This document specifies the **single-PR, complete end-state** migration plan for moving all Thesis Workbench code into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug). Once this single PR merges, **all Thesis Workbench code lives inside `dnncha/pubbug`**—there is no second-stage cutover or ongoing shim maintenance in `thesis-workbench`.

Every target path, build constraint, security invariant, and test tier below is grounded directly in both codebases, the merged upstream seam [PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`), and the merged dissertation-chapter continuation fix [PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`).

See [tests/MIGRATION-MAP.md](./tests/MIGRATION-MAP.md) for the companion module-by-module test map and single-command parity runner (`npm run test:parity`).

---

## 1. Executive Summary, Product Mission & Minimal-Blast-Radius Scope

### 1.1 Primary Mission: Local-First Pre-Submission & Ad Hoc Draft Evaluation

Thesis Workbench exists primarily so **students and professors can evaluate their own unpublished manuscripts, dissertations, tables, and analysis scripts locally before submission**—without needing a DOI, creating a public preprint, signing into PubBug, uploading private drafts, or being forced to submit a report anywhere:

- **Ad hoc & no-DOI first (`author_draft` default):** Dropping any standalone `.pdf`, `.docx`, `.tex`, or `.md` draft into the local Hub (`pubbug dissertation app`) or running `pubbug dissertation check <draft-file>` (zero `thesis.yaml`, zero disk writes) or `pubbug dissertation init` + `check` works immediately offline (`PUBBUG_OFFLINE_ONLY=1`, `allow_network: false`) with no DOI and zero forced submission.
- **Optional DOI-gated integration:** When a dissertation or paper *does* have a valid DOI (e.g., `external_replication` mode or a methods seminar), the opt-in 1-click handoff to **Audit Studio** (`/studio#import=...`) and **Contribute** (`/contribute#draft=...`) activates cleanly with mandatory PII/secret redaction. Unpublished no-DOI drafts never prompt for or permit public submission.

### 1.2 Minimal-Blast-Radius Single PR Boundary (Zero Unnecessary Work)

To keep the `dnncha/pubbug` PR clean, safe, and easy to review, the PR avoids all unnecessary refactors of unrelated `dnncha/pubbug` files:

- **Only 3 existing files in `dnncha/pubbug` are modified:**
  1. `bin/dissertation.mjs` — wire the stateful workspace subcommands (`init`, `status`, `check [chapter-id|file]`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`), add optional `{ adapter, startServer }` DI to `runDissertationCli`, return exit `0` on `--help`/`-h`/empty args, and delegate document/Lean loading to `src/lib/dissertation-workspace/document-loader.ts` (adding `.docx` `word/document.xml` extraction via `fflate`).
  2. `bin/pubbug.mjs` — delegate `version --json` hash calculation to `src/lib/dissertation-workspace/engine-info.ts` and advertise `"dissertation-workspace"` in `capabilities` + usage help.
  3. `NET.md` — register the new `scripts/dissertation-workspace-*.test.mjs` test signals.
- **Strictly UNTOUCHED in this PR (zero unrelated churn or bundle risk):**
  - `src/app/api/mcp/route.ts` (keep `isBlockedHost` self-contained in `src/lib/dissertation-workspace/hub.ts`)
  - `src/lib/forensics/dissertation-inventory.ts` (keep `normalizeExhibitLabel` & `coverage_warning` helpers in `src/lib/dissertation-workspace/provenance.ts`)
  - `src/components/Studio.tsx`, `src/app/studio/`, `src/app/workbench/` (preserves Studio's `-51%` client bundle diet and avoids colliding with PubBug's Assumption Workbench)
  - `public/companion.tgz` and `public/mcp.tgz` (zero tarball bloat; `scripts/check-packages.mjs` passes unchanged)
  - No binary example assets (`examples/` PNG crops stay out of `dnncha/pubbug`; tests use synthetic PDF/DOCX/text generators)

### 1.3 Capabilities Migrated Into `src/lib/dissertation-workspace/`

1. **Stateful Local Workspace & Ad Hoc File Check (`manifest.ts`, `orchestrator.ts`, `project-status.ts`, `yaml.ts`):** `author_draft` default vs. `external_replication`, chapter lifecycle (`planned` → `drafting` → `ready` → `verified` → `stale`), `engineHash`-keyed check caches, `runAdHocFileCheck` (zero-setup single-file offline check with no `thesis.yaml`), cross-chapter `N`-drift alerts, and availability blockers.
2. **Exhibit Freshness, Coverage Warning & Compute Lineage DAG (`hash-graph.ts`, `lineage.ts`, `provenance.ts`):** Canonical exhibit normalization (`Table 1` ≠ `Table 10`), `>40%` skipped-pages `coverage_warning` diagnostics, 4 base exhibit freshness states (`unpinned`, `in_sync`, `stale`, `missing_output`), and upstream job `inputs` + `depends` + `command` SHA-256 propagation (`upstream_stale`).
3. **Static Script Portability Preflight & 2× Determinism Rehearsal (`preflight.ts`):** 7 zero-execution portability rules across `.r`, `.py`, `.do`, `.jl`, `.mjs`, `.js`, and `.inp` plus `rehearseJobDeterminism()` (clean `TZ=UTC`, `LC_ALL=C`, `LANG=C`, `PYTHONHASHSEED=0`, proxy-stripped environment).
4. **Two-Hypothesis Triage Gates, PII Egress Redaction & Contained AI Bundle Loop (`gates.ts`, `ai-helper.ts`):** H1-before-H2 rubric, unexecuted-job-output downgrade (`auditIncomingBundle`), unconditional `scanOutboundEgress` PII/secret/participant-table redaction, and path-contained `THESIS_WORKBENCH_BUNDLE_V1` application without auto-executing scripts.
5. **Committee & Archival Exports + Opt-In DOI Handoff (`dossier.ts`, `exporters.ts`, `pubbug-handoff.ts`):** PII-redacted 6-section `VERIFICATION-APPENDIX.md`, CODECHECK v2.0 `codecheck.yml`, zero-CDN XSS-escaped HTML5 `VERIFICATION-CERTIFICATE.html`, SSDE `REPLICATION-README.md`, `REPLICATION-PLAN.yaml` import (all offline without a DOI), plus opt-in DOI-gated Audit Studio (`/studio#import=...`) & Contribute (`/contribute#draft=...`) handoff delegating wire encoding to `src/lib/handoff.ts`.
6. **Hardened Local Visual Start Hub, Printed Page Preview & AI Runner (`hub.ts`, `ai-runner.ts`, `server.ts`, `ui.html`):** Zero-config `.pdf`/`.docx`/`.tex`/`.md` drag-and-drop Hub, SSRF-hardened academic URL ingestion, path-contained CSV/asset preview, 2× cached `GET /api/page-preview` (`pdftoppm`/`gs`/macOS PDFKit with clean `501` fallback), `0o600` opt-in AI settings/runner, and loopback `Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF protection on `127.0.0.1:4321`.

### 1.4 Non-Negotiable Product, Security & Privacy Invariants

- **Ad hoc no-DOI pre-submission default (zero forced submission):** `initProject`, Hub uploads, and `runAdHocFileCheck` default to `mode: "author_draft"`, require no DOI, work completely offline, export all committee/archival artifacts without a DOI, and keep PubBug handoff strictly opt-in and hard-gated to valid DOIs.
- **Offline-by-default deterministic engine:** `manifest.engine.allow_network` is locked to `false`; in-process calls invoke strictly local forensic functions (`dissertation-inventory.ts`, `local-dossier.ts`, `lean-audit.ts`, `pdf-links-audit.ts`).
- **Loopback-only server binding & cross-origin defense:** Local HTTP endpoints bind exclusively to `"127.0.0.1"` and enforce loopback `Host` validation, same-origin `Origin` validation, `Sec-Fetch-Site: cross-site` rejection, and `X-PubBug` CSRF token verification (injected via `<meta name="pubbug-csrf">` on `GET /` and exposed on `handler.csrfToken`) on all state-mutating and browser-origin `/api/*` requests while allowing origin-less native desktop readiness polls (`GET /api/hub/projects`).
- **Explicit human `--approve` execution gate:** `runDeclaredJob` and `rehearseDeclaredJob` refuse execution without explicit `approve: true` / `--approve`; `applyBundle` never executes scripts.
- **Mandatory outbound PII / secret / participant-table egress redaction:** `scanOutboundEgress` runs unconditionally on AI prompts, exported dossiers, and optional DOI handoffs (stripping `[Gate: ...]` annotations and gating raw flags behind `--include-raw-flags`).
- **`0o600` local settings permissions:** Persisted AI configuration / API key files are written with `0o600` permissions on POSIX filesystems.
- **SSRF & magic-header validation on URL ingestion:** Rejects non-HTTP(S) schemes, loopback, `0.0.0.0/8`, RFC1918, link-local, ULA, CGNAT, all IPv4-mapped IPv6 (`::ffff:...` including hex-normalized `[::ffff:7f00:1]`), `.local`/`.internal` hosts, and 1st/2nd-hop redirects to private targets, and verifies `%PDF-` magic bytes.
- **Strict filesystem containment:** `applyBundle`, `/api/asset`, `/api/preview`, `/api/page-preview`, `.tex` `\input`/`\include`/`\subfile` expansion, and Hub deletion reject symlink/path escapes.

---

## 2. Target Architecture & Ownership Map in `dnncha/pubbug`

### 2.1 Build, TypeScript & Linter Constraints in `dnncha/pubbug`

1. **Strict `tsconfig.json` flags:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`, `allowUnreachableCode: false`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true` (string literal unions + `as const`, explicit `| undefined` on optional interface fields).
2. **Type-aware `oxlint` (`pnpm check`):** Runs `oxlint --type-aware --type-check --deny-warnings` across `src/`, `scripts/`, and `bin/` (`typescript/no-explicit-any`, `typescript/no-non-null-assertion`, `typescript/consistent-type-imports`, `typescript/only-throw-error`, `typescript/no-floating-promises`, `import/no-cycle`).
3. **CommonJS transpile compatibility (`scripts/load-engine.mjs`) & Node test runner:** `load-engine.mjs` transpiles `.ts` to CommonJS (`ES2022`) and `pnpm test` runs `node scripts/run-node-tests.mjs scripts/*.test.mjs`. **Never use `import.meta.url` or `import.meta.dirname` inside `src/lib/**/*.ts`**; inject `examplesDir` / `uiHtmlPath` from `bin/dissertation.mjs`.

### 2.2 Module-by-Module Ownership Matrix (1:1 Port Into `dnncha/pubbug`)

| `thesis-workbench` Source | Target Path in `dnncha/pubbug` | Notes |
| :--- | :--- | :--- |
| `src/constants.mjs` | `src/lib/dissertation-workspace/types.ts` | Leaf constants (`MANIFEST_FILENAME`, `STATE_DIRNAME`, `VALID_MODES`, `VALID_CHAPTER_STATUSES`, `VALID_DISAGREEMENT_STATUSES`) + strict TS interfaces. |
| `src/yaml.mjs` | `src/lib/dissertation-workspace/yaml.ts` | Zero-dep YAML 1.2 subset (`parseYaml`, `stringifyYaml`). |
| `src/hash-graph.mjs` | `src/lib/dissertation-workspace/hash-graph.ts` | `sha256File`, `sha256Text`, `hashFileList`, `hashFilesCombined`, `evaluateChapterStaleness`, `computeChapterCacheKey`. |
| `src/lineage.mjs` | `src/lib/dissertation-workspace/lineage.ts` | `hashJobInputsAndCommand`, `evaluateJobLineage`, `attachUpstreamStaleness`. |
| `src/provenance.mjs` | `src/lib/dissertation-workspace/provenance.ts` | `normalizeExhibitLabel`, `extractAuditPageCoverage`, `aggregatePageCoverage`, `buildCoverageWarning`, `SKIPPED_PAGES_WARNING_THRESHOLD`, binding coverage helpers. |
| `src/gates.mjs` | `src/lib/dissertation-workspace/gates.ts` | `scanOutboundEgress`, `evaluateTwoHypothesisRubric`, `auditIncomingBundle`, `BUNDLE_SCHEMA`. |
| `src/preflight.mjs` | `src/lib/dissertation-workspace/preflight.ts` | `scanScriptPreflight`, `scanProjectPreflight`, `buildCleanRehearsalEnv`, `rehearseJobDeterminism`. |
| `src/pubbug-handoff.mjs` | `src/lib/dissertation-workspace/pubbug-handoff.ts` | Opt-in DOI/UNT-ARK normalization, APA `()`/`[]` proof parsing, `[Gate: ...]` stripping, PII redaction, delegating wire encoding to `src/lib/handoff.ts`. |
| `src/pubbug-adapter.mjs` | `src/lib/dissertation-workspace/{engine-adapter,document-loader,engine-info}.ts` | Collapses CLI subprocess seam into `InProcessPubBugEngineAdapter` (accepting `{ rootDir, pubbugBin }`), extracts `.tex`/PDF/Lean loader + **adds `fflate` `.docx` `word/document.xml` extraction** in `document-loader.ts`, and centralizes `computeEngineInfo` (`engine-info.ts`, preserving `offline-dossier.ts` in `hashInputs`). |
| `src/manifest.mjs` | `src/lib/dissertation-workspace/manifest.ts` | `normalizeManifest`, `validateManifest`, `loadManifest`, `saveManifest`, `initProject` (`author_draft` default), `importReplicationPlan`. |
| `src/project-status.mjs` | `src/lib/dissertation-workspace/project-status.ts` | Acyclic leaf status aggregator (`getProjectStatus` with `coverage_warning` rollup). |
| `src/exporters.mjs` | `src/lib/dissertation-workspace/exporters.ts` | Offline no-DOI exports (`codecheck.yml`, HTML5 certificate, SSDE `REPLICATION-README.md`). |
| `src/dossier.mjs` | `src/lib/dissertation-workspace/dossier.ts` | 6-section `VERIFICATION-APPENDIX.md` with `coverage_warning` + mandatory `scanOutboundEgress`. |
| `src/ai-helper.mjs` | `src/lib/dissertation-workspace/ai-helper.ts` | `buildAiHelperPrompt`, `extractBundleFromText`, `applyBundle`, `resolveSafeTarget`. |
| `src/orchestrator.mjs` | `src/lib/dissertation-workspace/orchestrator.ts` | `runChecks`, `runAdHocFileCheck` (zero-setup single-file draft check), `verifyChapter`, `runDeclaredJob`, `rehearseDeclaredJob`, `runProjectPreflight`. |
| `src/hub.mjs` | `src/lib/dissertation-workspace/hub.ts` | `isBlockedHost` SSRF guard + Hub project lifecycle (`listHubProjects`, `createProjectFromUpload`, `createProjectFromUrl`, `deleteLocalProject`, `clearProjectCache`) with injectable `{ examplesDir }`. |
| `src/ai-runner.mjs` | `src/lib/dissertation-workspace/ai-runner.ts` | `0o600` settings, opt-in CLI/Gemini runner, NDJSON streaming (keeps `public/companion.tgz` untouched). |
| `src/server.mjs`, `ui/index.html` | `src/lib/dissertation-workspace/{server.ts,ui.html}` | Hardened loopback server (`Host`/`Origin`/`Sec-Fetch-Site`/`X-PubBug` CSRF + `handler.csrfToken` + `<meta name="pubbug-csrf">`), ad hoc `.pdf`/`.docx`/`.tex`/`.md` Hub, `GET /api/page-preview` (`pdftoppm`/`gs`/PDFKit + `501` fallback), served by `pubbug dissertation app`/`ui`. |
| `bin/thesis-workbench.mjs` | `bin/dissertation.mjs` + `bin/pubbug.mjs` | Extends `runDissertationCli(argv, { adapter, startServer } = {})` with workspace subcommands (`init`, `status`, `check [chapter-id\|file]`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`) alongside existing stateless `inventory`/`audit`/`validate`/`lean-audit`/`pdf-links`. |

---

## 3. Single-PR Internal Build Sequence & Verification Gate

All work lands in **ONE PR on `dnncha/pubbug`** (4 clean internal commits/milestones):

1. **Commit 1 — Pure Domain Library:** Port `types.ts`, `yaml.ts`, `hash-graph.ts`, `lineage.ts`, `provenance.ts`, `gates.ts`, `preflight.ts`, `pubbug-handoff.ts` + `scripts/dissertation-workspace-unit.test.mjs`.
2. **Commit 2 — In-Process Engine Adapter (`.docx` + `.pdf` + `.tex` + Lean) & Workflow:** Add `document-loader.ts` (wiring `fflate` `.docx` `word/document.xml` extraction), `engine-info.ts`, `engine-adapter.ts`, `manifest.ts`, `project-status.ts`, `exporters.ts`, `dossier.ts`, `ai-helper.ts`, `orchestrator.ts`, `hub.ts`, `index.ts` + `scripts/dissertation-workspace-contracts.test.mjs`.
3. **Commit 3 — Unified `pubbug dissertation` CLI:** Wire workspace subcommands (including ad hoc `check <file>`) into `bin/dissertation.mjs` and `"dissertation-workspace"` capability into `bin/pubbug.mjs` + `scripts/dissertation-workspace-cli.test.mjs`.
4. **Commit 4 — Hardened Local Pre-Submission UI & `NET.md` Registration:** Add `ai-runner.ts`, `server.ts`, `ui.html` + `scripts/dissertation-workspace-server.test.mjs` and register all 4 new `scripts/dissertation-workspace-*.test.mjs` signals in `NET.md`.

### Pre-Merge Verification Gate (Run Before Opening & Merging the Single PR)
1. **In `dnncha/pubbug`:**
   ```sh
   corepack pnpm typecheck
   corepack pnpm check
   corepack pnpm test
   for f in bin/*.mjs; do node --check "$f"; done
   bash scripts/gate.sh
   ```
2. **Single-command cross-repo parity check from `thesis-workbench` (all 22 suites, zero edits):**
   ```sh
   PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity
   ```

Once this single PR merges into `dnncha/pubbug`, **all Thesis Workbench code lives in `dnncha/pubbug`** and `thesis-workbench` requires no further code changes.

---

## 4. Alignment Defaults Locked for the Single PR

| # | Decision Topic | Locked Default |
| :--- | :--- | :--- |
| **D1** | **Manifest filename** | `thesis.yaml` (lossless compatibility with existing workspaces) |
| **D2** | **Local state & settings dir** | `.thesis-workbench/` (project) & `~/.pubbug/workspace-settings.json` with read fallback to `~/.thesis-workbench/settings.json` |
| **D3** | **CLI namespace** | `pubbug dissertation <subcmd>` (`init`, `status`, `check [chapter-id\|file]`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`) |
| **D4** | **UI surface** | Local `pubbug dissertation app`/`ui` on `127.0.0.1:4321`; zero changes to `/studio`, `/workbench`, or `public/companion.tgz` |
| **D5** | **Loopback HTTP security** | `Host`, `Origin`, `Sec-Fetch-Site`, and `X-PubBug` CSRF token (`handler.csrfToken` + `<meta name="pubbug-csrf">`) |
| **D6** | **AI Runner posture** | Opt-in only, `0o600` settings, `scanOutboundEgress`-redacted prompts, explicit `--approve` for any job execution |
| **D7** | **Two-Hypothesis rubric** | `>= 6` chars for interactive `author_draft` entries; strict H1-before-H2 gate on closed/AI/external records |
| **D8** | **Fixtures & binaries** | Synthetic text/CSV/PDF/DOCX generators only inside `dnncha/pubbug` (zero binary assets committed) |
| **D9** | **YAML parser** | Zero-dependency `yaml.ts` (adds zero npm dependencies) |
| **D10** | **CJS transpile & strict TS** | Zero `import.meta.url` in `src/lib/**/*.ts`; satisfies all `tsconfig.json` & `oxlint` rules |

---

## 5. Single-Command Parity Verification Matrix (`SUT_TARGET=pubbug`)

| Tier & Suite(s) | `thesis-workbench` Files | Single-PR Parity Expectation (`npm run test:parity`) | Target Test File in `dnncha/pubbug` |
| :--- | :--- | :--- | :--- |
| **Tier 1: `PORTABLE`** (11 unit suites) | `tests/unit/{yaml,hash-graph,lineage,gates,preflight,provenance,pubbug-handoff,manifest,exporters,dossier,ai-helper}.test.mjs` | **All 11 suites pass unchanged** against `src/lib/dissertation-workspace/*.ts` | `scripts/dissertation-workspace-unit.test.mjs` |
| **Tier 2: `CONTRACT`** (3 dual-mode suites) | `tests/contracts/{engine-adapter-contract,orchestrator-lifecycle,handoff-schema-contract}.test.mjs` | **All 3 suites pass** against `InProcessPubBugEngineAdapter`, covering ad hoc no-DOI `author_draft` + `runAdHocFileCheck` + live Zod handoff parity | `scripts/dissertation-workspace-contracts.test.mjs` |
| **Tier 3: `ADAPTER-SEAM`** (4 boundary suites) | `tests/adapters/{pubbug-adapter,hub-workspace,hub-ingestion,ai-runner}.test.mjs` | `hub-workspace`, `hub-ingestion`, and `ai-runner` pass against `hub.ts` & `ai-runner.ts`; `pubbug-adapter` skips cleanly under `SUT_TARGET=pubbug` (CLI offline lock already verified by `scripts/workbench-upstream-seam.test.mjs`) | `scripts/workbench-upstream-seam.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
| **Tier 4: `STANDALONE-HOST`** (4 host & E2E suites) | `tests/e2e/{cli-host,server-routes,ui-and-tooling,pubbug-live-seam}.test.mjs` | `cli-host` verifies `pubbug dissertation` (including ad hoc `check <file>` & `ui`/`app` flags); `server-routes` verifies all 32 routes, `.docx` upload, mocked `pdftoppm`/`gs` `/api/page-preview`, & CSRF/Origin/Host security; `ui-and-tooling` checks ported `server.ts` & `ui.html`; `pubbug-live-seam` runs via `InProcessPubBugEngineAdapter` | `scripts/dissertation-workspace-cli.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
