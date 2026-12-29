# Thesis Workbench → Production `dnncha/pubbug` Single-PR Migration Plan

This document specifies the **single-PR** technical migration plan for folding `thesis-workbench` into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug). Every target path, function signature, build constraint, packaging gate, security invariant, and test tier below is grounded directly in both codebases, the merged upstream seam [PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`), and the merged dissertation-chapter continuation fix [PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`).

See [tests/MIGRATION-MAP.md](./tests/MIGRATION-MAP.md) for the companion module-by-module test tier map and single-command parity runner (`npm run test:parity`).

---

## 1. Executive Summary, Product Mission & Architectural Fit

### 1.1 Primary Mission: Local-First Pre-Submission & Ad Hoc Draft Evaluation

Thesis Workbench exists primarily so **students and professors can evaluate their own unpublished manuscripts, dissertations, tables, and analysis scripts locally before submission**—without needing a DOI, creating a public preprint, signing into PubBug, uploading private drafts, or being forced to submit a report anywhere:

- **Ad hoc & no-DOI first (`author_draft` default):** Dropping a standalone `.pdf`, `.docx`, `.tex`, or `.md` draft into the local Hub (or running `pubbug dissertation audit <draft>` / `pubbug dissertation init` + `check`) must work immediately on `127.0.0.1` with zero DOI, zero network calls (`PUBBUG_OFFLINE_ONLY=1`, `allow_network: false`), and zero forced submission.
- **Optional DOI-gated integration:** When a dissertation or paper *does* have a valid DOI (for example, in `external_replication` mode or a methods seminar), the opt-in 1-click handoff to **Audit Studio** (`/studio#import=...`) and **Contribute** (`/contribute#draft=...`) activates cleanly with mandatory PII/secret redaction. Unpublished no-DOI drafts never prompt for or permit public submission.

### 1.2 What `thesis-workbench` Adds to `dnncha/pubbug` (in One Cohesive PR)

Production `dnncha/pubbug` already provides strong **stateless, single-pass** dissertation and local file auditing (`src/lib/forensics/dissertation-inventory.ts`, `src/lib/local-dossier.ts`, `src/lib/forensics/lean-audit.ts`, `src/lib/forensics/pdf-links-audit.ts`, `bin/dissertation.mjs`, and `bin/reproduce.mjs`). This single PR adds both **cross-cutting forensic utilities** reusable across `/studio`, `/author-review`, and `/preflight` and the **stateful, longitudinal local workspace layer** under `src/lib/dissertation-workspace/`:

1. **Stateful Local Workspace & Manifest (`thesis.yaml` + `.thesis-workbench/`):** Tracks workflow mode (`author_draft` default vs. `external_replication`), chapter lifecycle states (`planned`, `drafting`, `ready`, `verified`, `stale`), per-chapter `engineHash`-keyed check caches, text snapshots for revision diffs, cross-chapter sample-size (`N`) drift invariants, and software/data availability blockers.
2. **Exhibit Freshness, Coverage Warning & Upstream Compute Lineage DAG (`src/hash-graph.mjs`, `src/lineage.mjs`, `src/provenance.mjs`):** Binds inventoried tables/figures (normalized via `normalizeExhibitLabel` so `"Table 1"` never collides with `"Table 10"` or `"Table 1.2"`) to declared output files and producing jobs; emits structured `>40%` skipped-pages `coverage_warning` diagnostics (`extractAuditPageCoverage`, `aggregatePageCoverage`, `buildCoverageWarning`); evaluates 4 base exhibit freshness states (`unpinned`, `in_sync`, `stale`, `missing_output`); and propagates upstream job `inputs` + `depends` + `command` SHA-256 changes to upgrade `in_sync` bindings to `upstream_stale` without mutating pinned hashes.
3. **Static Script Portability Preflight & 2× Determinism Rehearsal (`src/preflight.mjs`):** Complements `dnncha/pubbug`'s statistical/ML leakage detectors (`code-audit.ts`) with 7 zero-execution portability rules across `.r`, `.py`, `.do`, `.jl`, `.mjs`, `.js`, and `.inp` (`hardcoded_absolute_path`, `unseeded_rng` with pure-helper-module exemption, `stata_unstable_sort` across `///` continuations, `stata_missing_version`, `missing_local_reference`, `network_fetch_in_script`, `inline_package_install`) plus `rehearseJobDeterminism()` (twice-run byte-for-byte output hash comparison under a clean `TZ=UTC`, `LC_ALL=C`, `LANG=C`, `PYTHONHASHSEED=0`, proxy-stripped environment).
4. **Two-Hypothesis Triage Gates, Outbound PII Egress Redaction & Contained AI Bundle Loop (`src/gates.mjs`, `src/ai-helper.mjs`):** Enforces Hypothesis 1 (`ours`/`check` self-error ruled out with a substantive non-trivial outcome) before Hypothesis 2 (`draft`/`source`), automatically downgrades closed AI-proposed disagreements backed by unexecuted job outputs (`auditIncomingBundle`), runs `scanOutboundEgress` unconditionally on AI prompts/exports/handoffs, and applies `THESIS_WORKBENCH_BUNDLE_V1` payloads under strict path-containment and extension whitelisting without auto-executing scripts.
5. **Committee & Archival Standards Exports (`src/dossier.mjs`, `src/exporters.mjs`, `importReplicationPlan`):** Generates a PII-redacted 6-section `VERIFICATION-APPENDIX.md` (with mandatory Section 6 unchecked-scope and AI-assistance disclosures), CODECHECK v2.0 `codecheck.yml`, zero-CDN XSS-escaped HTML5 `VERIFICATION-CERTIFICATE.html`, Social Science Data Editors (SSDE) `REPLICATION-README.md`, and bidirectional import from `REPLICATION-PLAN.yaml` / `DISAGREEMENTS.yaml`—all working offline without a DOI.
6. **Hardened Local Visual Start Hub, Printed Page Preview & Loopback UI (`src/hub.mjs`, `src/server.mjs`, `ui/index.html`):** Provides zero-config ad hoc PDF/LaTeX/Word drag-and-drop project creation, SSRF-hardened academic repository URL/HTML `<meta name="citation_pdf_url">` ingestion, path-contained CSV/asset preview, 2× cached printed page inspection (`GET /api/page-preview` via `pdftoppm`/`gs`/macOS PDFKit with clean `501` fallback), and `.thesis-workbench/inbox/` file-drop auto-sync on `127.0.0.1:4321`.

### 1.3 Upstream Status & Audit Studio Bundle Constraints

- **Prerequisites already merged in `dnncha/pubbug` `main`:**
  - [PR #162](https://github.com/dnncha/pubbug/pull/162) (`8a513d6b`): Hard `PUBBUG_OFFLINE_ONLY=1` lock (`"offline-lock"` capability), Julia (`.jl`) dossier auditing (`julia-code-audit.ts`), and `--mode author_draft|external_replication` disagreement validation.
  - [PR #245](https://github.com/dnncha/pubbug/pull/245) (`351f1b83`): Resumes dissertation chapter auditing after per-chapter `References` headings in manuscript-style dissertations.
- **Locked UI Integration Choice (Local-First `pubbug dissertation app`/`ui` — Zero Studio / `companion.tgz` Bloat):**
  - `dnncha/pubbug` recently executed a major client bundle diet on Audit Studio (`-51%` Studio bundle, lazy `studio-scan.ts`, leaf `studio-meta.ts`, `zod` purged from client bundles) and keeps `public/companion.tgz` as a single ~67 KB zero-dependency agent bridge (`bin/pubbug-studio.mjs`).
  - Furthermore, `src/app/workbench/page.tsx` is already PubBug's public "Assumption workbench", and students/professors evaluating unpublished pre-submission drafts need a **100% offline, zero-remote-origin** local UI with no DOI or submission requirement.
  - Therefore, this single PR ships the **local-first `pubbug dissertation app` / `ui` server (`127.0.0.1:4321`)** upgraded to `bin/pubbug-studio.mjs`'s `Host`/`Origin`/CSRF security model, leaves `src/components/Studio.tsx` and `public/companion.tgz` completely untouched, promotes cross-cutting libraries (`net-safety.ts`, `egress.ts`, `preflight.ts`, skipped-pages coverage warning) for PubBug-wide reuse, and preserves opt-in 1-click Audit Studio (`/studio#import=...`) & Contribute (`/contribute#draft=...`) handoffs for DOI-bearing works.

### 1.4 Subsystem Overlap Map

| Capability Area | `thesis-workbench` Module(s) | Existing `dnncha/pubbug` Subsystem | Relationship in Single PR |
| :--- | :--- | :--- | :--- |
| Chapter segmentation, exhibit/statement/seed inventory, skipped-pages warning, coverage & disagreement schema | `src/pubbug-adapter.mjs`, `src/provenance.mjs`, `src/gates.mjs` | `src/lib/forensics/dissertation-inventory.ts`, `bin/dissertation.mjs`, MCP `inventory_dissertation` & `validate_dissertation_coverage` | `dissertation-workspace` wraps `dissertation-inventory.ts` stateful-over-time; `normalizeExhibitLabel` and `>40%` skipped-pages warning merge cleanly. |
| Multi-format supplement forensics (`.xlsx`, `.csv`, `.r`, `.py`, `.do`, `.jl`, `.inp`, `.bib`, images) | `src/pubbug-adapter.mjs` (`verifyPath`) | `src/lib/local-dossier.ts` (`runLocalDossierAudit`), `bin/pubbug.mjs verify --ci` | Direct in-process replacement (`privacyMode: "journal-ci"`). |
| Formal proof & PDF link checks | `src/pubbug-adapter.mjs` (`leanAudit`, `pdfLinksAudit`) | `src/lib/forensics/lean-audit.ts`, `src/lib/forensics/pdf-links-audit.ts` | Direct in-process replacement. |
| Code auditing & local reproduction execution | `src/preflight.mjs`, `src/orchestrator.mjs` (`runDeclaredJob`) | `src/lib/forensics/*-code-audit.ts` (ML/statistical validity) & `bin/reproduce.mjs` (containerized `docker`/`podman` `--network=none` replay) | Complementary: `*-code-audit.ts` checks statistical/leakage bugs; `preflight.ts` checks portability + 2× host determinism (reusable across PubBug). |
| Local AI CLI bridge & settings | `src/ai-runner.mjs` | `bin/pubbug-studio.mjs` (`public/companion.tgz`, `127.0.0.1:3976`) & `src/lib/studio.ts` | Align `ENV_ALLOWLIST`, shim rejection, and NDJSON parsers while keeping `public/companion.tgz` single-file and untouched. |
| URL fetch & SSRF filtering | `src/hub.mjs` (`isBlockedHost`, `createProjectFromUrl`) | `src/app/api/mcp/route.ts` (`assertSafePublicUrl`, `fetchPublicBytes`) | Deduplicate into a single shared SSRF guard module (`src/lib/net-safety.ts`). |
| Local UI, printed page preview & desktop launcher | `src/server.mjs`, `ui/index.html`, `desktop/macos/*` | `src/app/studio/page.tsx` + `bin/pubbug-studio.mjs` (Note: `src/app/workbench/page.tsx` is already PubBug's "Assumption workbench") | Serve self-contained `pubbug dissertation app`/`ui` on `127.0.0.1:4321` with `Host`/`Origin`/CSRF hardening; never touch `/workbench` or bloat `/studio`. |

### 1.5 Non-Negotiable Product, Security & Privacy Invariants

The single `dnncha/pubbug` PR MUST preserve every invariant below under automated test enforcement:

- **Ad hoc no-DOI pre-submission default (zero forced submission):** `initProject` and ad hoc Hub uploads default to `mode: "author_draft"`, require no DOI, work completely offline, export all committee/archival artifacts without a DOI, and keep PubBug handoff/submission strictly opt-in and hard-gated to valid DOI-bearing works.
- **Offline-by-default deterministic engine:** `manifest.engine.allow_network` is normalized and validated as `false`; any subprocess boundary strips `PUBBUG_API_URL` and `PAPERCVE_API_URL` and sets `PUBBUG_OFFLINE_ONLY=1`, and in-process calls invoke strictly local forensic functions (`dissertation-inventory.ts`, `local-dossier.ts`, `lean-audit.ts`, `pdf-links-audit.ts`).
- **Loopback-only server binding & cross-origin defense:** Local HTTP endpoints bind exclusively to `"127.0.0.1"` (never `0.0.0.0` or `::`) and enforce loopback `Host` validation, same-origin `Origin` validation, `Sec-Fetch-Site: cross-site` rejection, and `X-PubBug` CSRF token verification (injected into served `ui.html` via `<meta name="pubbug-csrf">` and exposed as `handler.csrfToken` for `workbench-driver.mjs`) on all state-mutating (`POST`/`PUT`/`DELETE`/`PATCH`) and browser-origin `/api/*` requests while keeping origin-less native desktop launcher readiness polls (`GET /api/hub/projects`) working.
- **Explicit human `--approve` execution gate:** `runDeclaredJob` and `rehearseDeclaredJob` refuse execution unless `approve: true` / `--approve` is explicitly supplied by the user; `applyBundle` registers jobs in `thesis.yaml` without ever executing them.
- **Mandatory outbound PII / secret / participant-table egress redaction:** `scanOutboundEgress` runs unconditionally on generated AI prompts (`buildAiHelperPrompt`), exported dossiers (`generateDossierMarkdown`), and 1-click PubBug handoff URLs (`buildPubBugHandoff`, stripping internal `[Gate: ...]` tags and gating raw flags behind `--include-raw-flags`), redacting POSIX/Windows personal home paths, API tokens (`AIza...`, `sk-...`, `ghp_...`, `Bearer ...`), SSNs, non-allowlisted emails, and flagging raw participant-level CSV/TSV tables (`>= 8` rows with identifier columns such as `participant_id`, `subject_id`, `mrn`, `dob`, `ssn`).
- **`0o600` local settings permissions:** Any persisted user AI configuration / API key file is written with `0o600` permissions on POSIX filesystems.
- **SSRF & magic-header validation on URL ingestion:** Remote dissertation fetches reject non-HTTP(S) schemes, loopback, `0.0.0.0/8`, RFC1918, link-local (`169.254.0.0/16`, `fe80::/10`), ULA (`fc00::/7`), CGNAT (`100.64.0.0/10`), all IPv4-mapped IPv6 (`::ffff:...`, including WHATWG URL hex-normalized forms like `[::ffff:7f00:1]`), `.local`/`.internal` hosts, and both first-hop and second-hop (`citation_pdf_url`) post-redirect private targets, and verify the `%PDF-` magic header before creating a project.
- **Strict filesystem containment:** `applyBundle` (whitelisted extensions only), `/api/asset`, `/api/preview`, `/api/page-preview`, `.tex` `\input`/`\include`/`\subfile` expansion, and Hub project deletion reject symlinks/paths escaping the project or workspace root.

---

## 2. Target Architecture & Ownership Map in `dnncha/pubbug`

### 2.1 Build, TypeScript & Linter Constraints in `dnncha/pubbug`

All TypeScript modules ported under `src/lib/` in `dnncha/pubbug` must satisfy three repo-specific constraints from day one:

1. **Strict `tsconfig.json` flags:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`, `allowUnreachableCode: false`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true` (no `enum` or `namespace` runtime syntax; use string literal unions + `as const`), and explicit `| undefined` on optional interface properties.
2. **Type-aware `oxlint` (`pnpm check`):** `.oxlintrc.json` runs `oxlint --type-aware --type-check --deny-warnings` across `src/`, `scripts/`, AND `bin/`, enforcing `typescript/no-explicit-any`, `typescript/no-non-null-assertion`, `typescript/consistent-type-imports`, `typescript/only-throw-error`, `typescript/no-floating-promises`, and `import/no-cycle`.
3. **CommonJS transpile compatibility (`scripts/load-engine.mjs` & `scripts/pack-mcp.mjs`) & Node test runner:** `load-engine.mjs` compiles `.ts` files on-the-fly with `ts.transpileModule(..., { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 })` and `pnpm test` executes `node scripts/run-node-tests.mjs scripts/*.test.mjs`. **Never use `import.meta.url` or `import.meta.dirname` inside `src/lib/**/*.ts`**; inject `examplesDir` / `uiHtmlPath` from `bin/*.mjs` entrypoints instead.

### 2.2 Module-by-Module Ownership Matrix

| `thesis-workbench` Source | Strategy | Target Path(s) in `dnncha/pubbug` | Exact Ownership & Deduplication Notes |
| :--- | :--- | :--- | :--- |
| `src/constants.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/types.ts` | Zero-dependency Milestone 1 leaf constants (`MANIFEST_FILENAME`, `STATE_DIRNAME`, `VALID_MODES`, `VALID_CHAPTER_STATUSES`, `VALID_DISAGREEMENT_STATUSES`). |
| `src/yaml.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/yaml.ts` | Zero-dependency YAML 1.2 subset (`parseYaml`, `stringifyYaml`). Note: `dnncha/pubbug` currently has no YAML parser in `package.json`. |
| `src/hash-graph.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/hash-graph.ts` | `sha256File`, `sha256Text`, `hashFileList`, `hashFilesCombined`, `evaluateChapterStaleness`, `computeChapterCacheKey`. |
| `src/lineage.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/lineage.ts` | `hashJobInputsAndCommand`, `evaluateJobLineage`, `attachUpstreamStaleness`. |
| `src/manifest.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/manifest.ts` | `normalizeManifest` (including optional `manifest.doi`, `job.run_count`, and schema warnings from `7b580a4`), `validateManifest`, `loadManifest`, `saveManifest`, `initProject`, `importReplicationPlan`. Defaults to `InProcessPubBugEngineAdapter` and `mode: "author_draft"`. |
| `src/preflight.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/preflight.ts` | `scanScriptPreflight`, `scanProjectPreflight`, `buildCleanRehearsalEnv`, `rehearseJobDeterminism`. Reusable by `/preflight` and `pubbug verify`; distinct from `code-audit.ts` (portability/determinism vs. ML/statistical validity). |
| `src/exporters.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/exporters.ts` | `buildAiDisclosure`, `generateCodecheckYaml`, `generateCodecheckCertificateHtml`, `generateSsdeReadmeMarkdown`, `exportStandardArtifact` (all work offline without a DOI). |
| `src/dossier.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/dossier.ts` | `generateDossierMarkdown` (including `coverage_warning` banner section from `0ee47fe`), `exportDossier`, `DEFAULT_DOSSIER_FILENAME`. Calls `scanOutboundEgress` unconditionally. |
| `src/ai-helper.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/ai-helper.ts` | `BUNDLE_SCHEMA`, `buildAiHelperPrompt`, `extractBundleFromText`, `applyBundle` (string-command argv parsing, binding-alias normalization, schema warnings), `resolveSafeTarget`. |
| `src/orchestrator.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/orchestrator.ts` | `getProjectStatus`, `runChecks` (single-call monolithic PDF chapter batching + `>40%` skipped-pages `coverage_warning` fresh & cached), `verifyChapter` (`{ force }` override), `runDeclaredJob` (auto-incrementing `run_count`), `rehearseDeclaredJob`, `runProjectPreflight`. Uses `InProcessPubBugEngineAdapter` with DI `{ adapter }`. |
| `src/provenance.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/forensics/dissertation-inventory.ts` + `src/lib/dissertation-workspace/provenance.ts` | Merge `normalizeExhibitLabel` into `dissertation-inventory.ts`; port `extractAuditPageCoverage`, `aggregatePageCoverage`, `buildCoverageWarning`, `SKIPPED_PAGES_WARNING_THRESHOLD`, and binding coverage helpers in `provenance.ts`. |
| `src/pubbug-handoff.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/dissertation-workspace/pubbug-handoff.ts` (calling `encodeDraftHandoff` / `encodeStudioImport` in `src/lib/handoff.ts`) | Strictly opt-in DOI/UNT-ARK normalization, APA `()`/`[]` typed-proof extraction, `scanOutboundEgress` PII redaction, `[Gate: ...]` stripping (`cadd67a`), `--include-raw-flags` gating (`7b580a4`), and single wire encoder delegation to `src/lib/handoff.ts`. |
| `src/project-status.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/project-status.ts` | Acyclic leaf status aggregator (`getProjectStatus` with `coverage_warning` rollup) preventing `oxlint` `import/no-cycle` across `dossier`, `exporters`, and `orchestrator`. |
| `src/gates.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/dissertation-workspace/egress.ts`, `src/lib/dissertation-workspace/gates.ts`, `src/lib/forensics/dissertation-inventory.ts` | Port `scanOutboundEgress` into standalone `egress.ts` (reusable by Studio/Notebook exports); keep `evaluateTwoHypothesisRubric` and `auditIncomingBundle` in `gates.ts`. |
| `src/pubbug-adapter.mjs` | **`COLLAPSE-SEAM`** | `src/lib/dissertation-workspace/engine-adapter.ts` + `src/lib/dissertation-workspace/document-loader.ts` + `src/lib/dissertation-workspace/engine-info.ts` | Replace CLI `execFile` subprocess calls with `InProcessPubBugEngineAdapter` calling TypeScript forensic modules directly in-process (Section 2.3). |
| `bin/thesis-workbench.mjs` | **`MERGE-INTO-EXISTING`** | `bin/dissertation.mjs` + `bin/pubbug.mjs` | Extend `runDissertationCli` in `bin/dissertation.mjs` (invoked via `pubbug dissertation <subcmd>`) with stateful workspace subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`) while keeping existing stateless `audit`/`inventory`/`validate`/`lean-audit`/`pdf-links` untouched for ad hoc single-file use. |
| `src/hub.mjs` | **`MERGE-INTO-EXISTING`** | `src/lib/net-safety.ts` + `src/lib/dissertation-workspace/hub.ts` | Extract `assertSafePublicUrl` / `isBlockedHost` (union of `src/app/api/mcp/route.ts` and `src/hub.mjs`) into `src/lib/net-safety.ts`; port local project Hub lifecycle (`listHubProjects`, `createProjectFromUpload`, `createProjectFromUrl`, `deleteLocalProject`, `clearProjectCache`) into `hub.ts` with injectable `{ examplesDir }`. |
| `src/ai-runner.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/ai-runner.ts` | Keep `0o600` settings, opt-in CLI/Gemini runner, and NDJSON streaming aligned with `bin/pubbug-studio.mjs` `ENV_ALLOWLIST`/shim rules without bloating `public/companion.tgz`. |
| `src/server.mjs`, `ui/index.html` | **`PORT-HARDENED-LOCAL`** | `src/lib/dissertation-workspace/server.ts` + `src/lib/dissertation-workspace/ui.html` | Served locally by `pubbug dissertation app` / `ui` on `127.0.0.1:4321` (including `GET /api/page-preview` 2× PNG cache + Inspect Printed Page modal from `0ee47fe`), upgraded with `Host`/`Origin`/`X-PubBug` CSRF validation. Zero changes to `src/components/Studio.tsx`, `src/app/workbench/`, or `public/companion.tgz`. |
| `install.sh`, `install.ps1`, `desktop/macos/*`, `site/index.html`, `docs/*` | **`POST-MERGE CUTOVER`** (in `thesis-workbench` repo) | Updated in `thesis-workbench` after the single `dnncha/pubbug` PR merges | Single-repo installers pointing at `pubbug dissertation app`, updated `thesisworkbench.org` handoff/docs, optional thin `0.2.0` CLI shim, and frozen v0.1 video scripts. |
| `examples/okusipe-2026`, `examples/psychometric-dissertation` | **`SLIM-FIXTURE`** | `scripts/fixtures/dissertation-workspace/` (synthetic text/CSV fixtures only) | Do NOT commit binary PNG page crops into `dnncha/pubbug` or bundle them into `public/mcp.tgz` / `public/companion.tgz`. |

### 2.3 `COLLAPSE-SEAM` Blueprint: `src/pubbug-adapter.mjs` → `engine-adapter.ts`

Inside `dnncha/pubbug`, `InProcessPubBugEngineAdapter` implements the exact 7-method `EngineAdapter` interface in-process without child-process `execFile` overhead (5–10× faster on multi-chapter dissertations):

1. **Extract shared document/Lean loaders out of `bin/dissertation.mjs` into `src/lib/dissertation-workspace/document-loader.ts`:** Share `expandTexFileRecursive`, `resolveContainedTexTarget`, `loadInputDocument`, and `collectLeanAuditFiles` between `bin/dissertation.mjs` and `InProcessPubBugEngineAdapter`. **Mandatory `.docx` fix:** wire `fflate` `word/document.xml` extraction (matching `src/lib/local-dossier.ts`) into `loadInputDocument` so Word `.docx` student/professor drafts are parsed as clean text instead of raw PKZIP bytes.
2. **Extract deterministic `computeEngineInfo(rootDir)` into `src/lib/dissertation-workspace/engine-info.ts`:** Centralize `bin/pubbug.mjs`'s SHA-256 `hashInputs` digest (preserving `src/lib/forensics/offline-dossier.ts` alongside `local-dossier.ts`, `julia-code-audit.ts`, `lean-audit.ts`, and `pdf-links-audit.ts`) so chapter cache invalidation triggers automatically whenever any detector changes.
3. **Direct method mapping on `InProcessPubBugEngineAdapter`:**
   - `getEngineInfo()` → `computeEngineInfo(rootDir)` (`resolvedPath: "in-process"`, `capabilities` includes `"offline-lock"`, `"dissertation-chapter-filter"`, `"dissertation-workspace"`).
   - `dissertationInventory(filePath)` → `loadInputDocument` → `buildSourceInventory`.
   - `dissertationAudit(filePath, { chapterIds, planPath })` → `loadInputDocument` → `auditDissertationByChapter`.
   - `verifyPath(targetPath)` → `runLocalDossierAudit({ targetPath: resolve(targetPath), privacyMode: "journal-ci" })`.
   - `validateCoverage(inventoryPath, { planPath, disagreementsPath, availabilityPath, mode })` → `validateInventoryCoverage` + `validateDisagreementRecords` + `validateAvailabilityLedger`.
   - `leanAudit(leanDir, { inventoryPath, strict })` → `collectLeanAuditFiles` → `auditLeanFiles` + optional `crossCheckLeanTheoremInventory`.
   - `pdfLinksAudit(pdfPath, { strict })` → `auditPdfHyperlinks`.

---

## 3. Single-PR Implementation Plan (`dnncha/pubbug`) + Post-Merge Cutover

The entire migration into `dnncha/pubbug` lands as **ONE cohesive, self-contained pull request** organized into four clean internal build milestones (each verifiable as a logical commit inside the PR before opening review):

### Single `dnncha/pubbug` PR — Internal Milestones 1–4

#### Milestone 1 — Pure Portable Domain Library & Cross-Cutting Helpers
- Create `src/lib/net-safety.ts` (unified SSRF guard; refactor `src/app/api/mcp/route.ts` to import it).
- Merge `normalizeExhibitLabel` into `src/lib/forensics/dissertation-inventory.ts`.
- Create `src/lib/dissertation-workspace/{types,yaml,hash-graph,lineage,provenance,egress,gates,preflight,pubbug-handoff}.ts` (`pubbug-handoff.ts` delegates encoding to `src/lib/handoff.ts`).
- Update `docs/peer-projects.md` for MIT peer provenance (`reproai` / `repkit`) if needed.
- Add `scripts/dissertation-workspace-unit.test.mjs` and register in `NET.md`.
- **Internal checkpoint:** `SUT_TARGET=pubbug PUBBUG_ROOT=../dnncha-pubbug npm run test:unit` passes 100% of Milestone 1 suites.

#### Milestone 2 — In-Process Engine Adapter (`COLLAPSE-SEAM`) & Stateful Workflow
- Extract `src/lib/dissertation-workspace/document-loader.ts` from `bin/dissertation.mjs` and `engine-info.ts` from `bin/pubbug.mjs`.
- Create `src/lib/dissertation-workspace/{engine-adapter,manifest,project-status,orchestrator,exporters,dossier,ai-helper,hub,index}.ts` (strictly acyclic for `oxlint` `import/no-cycle`, zero `import.meta.url`).
- Add `scripts/dissertation-workspace-contracts.test.mjs` (running `engine-adapter-contract`, `orchestrator-lifecycle`, and live Zod `handoff-schema-contract` against both `FakePubBugAdapter` and `InProcessPubBugEngineAdapter`) and register in `NET.md`.
- **Internal checkpoint:** `SUT_TARGET=pubbug PUBBUG_ROOT=../dnncha-pubbug npm run test:unit && SUT_TARGET=pubbug PUBBUG_ROOT=../dnncha-pubbug npm run test:contracts` passes 100%.

#### Milestone 3 — Unified `pubbug dissertation` CLI
- Extend `runDissertationCli(argv, { adapter, startServer } = {})` in `bin/dissertation.mjs` with the stateful workspace subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`, `ui`, `app`) alongside the existing stateless ad hoc single-file commands (`inventory`, `audit <draft.pdf|.docx|.tex|.md>`, `validate`, `lean-audit`, `pdf-links`). Return exit `0` for `--help` / `-h` / empty args (while keeping `unknown` subcommands at exit `1` and existing `cli-mcp-dissertation-wiring.test.mjs` green).
- Update `bin/pubbug.mjs` usage + `version --json` (`"dissertation-workspace"` capability); keep `--pubbug <path>` as a silent no-op and preserve strict `0`/`1`/`2` exit codes.
- Add `scripts/dissertation-workspace-cli.test.mjs` and register in `NET.md`.

#### Milestone 4 — Hardened Local Pre-Submission UI (`127.0.0.1:4321`) & AI Runner
- Create `src/lib/dissertation-workspace/ai-runner.ts` (`0o600` settings, opt-in CLI/Gemini runner, NDJSON streaming, default read-only/redacted prompt safety with explicit workspace-read opt-in).
- Create `src/lib/dissertation-workspace/server.ts` and `src/lib/dissertation-workspace/ui.html` (including ad hoc drag-and-drop Hub for `.pdf`/`.docx`/`.tex`/`.md`, `GET /api/page-preview` 2× PNG cache + Inspect Printed Page modal, and **mandatory `Host` + `Origin` + `Sec-Fetch-Site` + `X-PubBug` CSRF token verification**, injecting `<meta name="pubbug-csrf">` into `ui.html` and exposing `handler.csrfToken` + `{ csrfToken }` DI for `workbench-driver.mjs`).
- Keep `src/components/Studio.tsx`, `src/app/workbench/`, `public/companion.tgz`, and `public/mcp.tgz` completely untouched (zero bundle regression).
- Add `scripts/dissertation-workspace-server.test.mjs` (covering all 32 routes, ad hoc no-DOI PDF/DOCX pre-submission flows, mocked `pdftoppm`/`gs` `/api/page-preview` paths, and `Host`/`Origin`/`Sec-Fetch-Site`/CSRF negative tests) and register in `NET.md`.

#### Single-PR Verification Gate (Run Before Opening & Merging the PR)
1. **In `dnncha/pubbug`:**
   ```sh
   corepack pnpm typecheck
   corepack pnpm check
   corepack pnpm test
   for f in bin/*.mjs; do node --check "$f"; done
   python3 scripts/netcheck.py NET.md
   node scripts/check-packages.mjs
   bash scripts/gate.sh
   ```
2. **Single-command cross-repo parity from `thesis-workbench` (zero manual file edits):**
   ```sh
   PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity
   ```

### Post-Merge Cutover (Follow-Up in `thesis-workbench` Repo Only)
After the single `dnncha/pubbug` PR merges and passes all CI checks:
- Update `install.sh`, `install.ps1`, and `desktop/macos/{build-mac-app.sh,ThesisWorkbenchApp.swift}` to install/launch `pubbug dissertation app --port 4321` from a single repo (`dnncha/pubbug`) instead of cloning two repositories.
- Optionally ship a thin `0.2.0` CLI shim in `bin/thesis-workbench.mjs` forwarding `thesis-workbench <cmd>` → `pubbug dissertation <cmd>`.
- Update `site/index.html`, `README.md`, and `docs/*` with the `pubbug dissertation` command table while keeping `thesisworkbench.org` live and freezing historical v0.1 video build scripts (`scripts/build-walkthrough-*.mjs`, `scripts/assemble-walkthrough-*.mjs`).

---

## 4. Alignment Decisions & Defaults Locked for the Single PR

| # | Decision Topic | Single-PR Default | Rationale & Compatibility |
| :--- | :--- | :--- | :--- |
| **D1** | **Workspace manifest filename** | Keep `thesis.yaml` (optionally also accept `pubbug-workspace.yaml` on read) | Existing student folders and examples continue working without renaming. |
| **D2** | **Local state & settings dir** | Support dual-read (`.thesis-workbench/` or `.pubbug/workspace/`); `~/.pubbug/workspace-settings.json` with read fallback to `~/.thesis-workbench/settings.json` | Zero breakage for existing local projects and `0o600` AI settings. |
| **D3** | **CLI namespace** | Mount all workspace verbs under `pubbug dissertation <subcmd>` | Zero collision with top-level `pubbug check` / `pubbug preflight` or existing stateless `pubbug dissertation audit`/`inventory`. |
| **D4** | **UI surface & Studio boundary** | Ship hardened local UI (`pubbug dissertation app`/`ui` on `127.0.0.1:4321`); never touch `/workbench`, `Studio.tsx`, or `public/companion.tgz` | Preserves 100% offline/private student pre-submission UX and Studio's `-51%` client bundle diet; optional DOI-only handoff links directly into `/studio#import=...`. |
| **D5** | **Loopback HTTP security** | Enforce `Host === 127.0.0.1:<port>`, same-origin `Origin`, and `X-PubBug` CSRF token across all routes | Matches `bin/pubbug-studio.mjs` security bar against browser/DNS-rebinding attacks. |
| **D6** | **AI Runner sandbox** | Default to `scanOutboundEgress`-redacted stdin / read-only posture; require explicit opt-in before granting CLI agent project-dir read access; never auto-execute scripts | Matches PubBug lockdown philosophy while preserving `applyBundle` safe writes and `--approve` job gating. |
| **D7** | **Two-Hypothesis rubric delta** | Keep `>= 6` chars for interactive `author_draft` entries and allow optional explicit `classification` mapping in `external_replication` mode | Smooth student drafting experience with lossless PubBug validation. |
| **D8** | **Binary fixture hygiene** | Synthetic text/CSV/PDF generators only inside `dnncha/pubbug` (no binary PNG crops) | Keeps PR diff, git tree, and tarballs lean. |
| **D9** | **YAML parser** | Port zero-dep `src/yaml.mjs` → `yaml.ts` directly | Adds zero npm dependencies while preserving round-trip fidelity. |
| **D10** | **Node & CJS transpile rules** | Zero `import.meta.url` in `src/lib/**/*.ts`; strict `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly` | Passes `scripts/load-engine.mjs`, `pnpm typecheck`, and `oxlint`. |

---

## 5. Single-Command Parity Verification (`SUT_TARGET=pubbug`)

`thesis-workbench`'s 22 test files are decoupled from internal paths through four phase-isolated helpers (`tests/helpers/sut-target.mjs`, `sut-domain.mjs`, `sut-workflow.mjs`, `sut-host.mjs`) plus `tests/helpers/engine-contract-suite.mjs` and `tests/helpers/workbench-driver.mjs`.

- **Default mode (`npm test`):** `SUT_TARGET=local` tests `thesis-workbench/src/*.mjs` and `bin/thesis-workbench.mjs`.
- **Single-PR parity mode (`PUBBUG_ROOT=/path/to/dnncha-pubbug npm run test:parity`):** `SUT_TARGET=pubbug` automatically switches all three SUT barrels and `CLI_INVOCATION` to load `dnncha/pubbug/src/lib/dissertation-workspace/*.ts` (via `scripts/load-engine.mjs`), `src/lib/net-safety.ts`, and `bin/pubbug.mjs dissertation` with **zero manual edits**. Optional `SUT_API_PREFIX`, `SUT_HOST`, `SUT_ORIGIN`, and `SUT_CSRF_TOKEN` env vars configure `workbench-driver.mjs` headers/prefixes automatically.

### Four-Tier Fate Matrix in the Single PR

| Tier & Suite(s) | Current Files (`thesis-workbench`) | Single-PR Verification Expectation (`SUT_TARGET=pubbug`) | Target Test File in `dnncha/pubbug` |
| :--- | :--- | :--- | :--- |
| **Tier 1: `PORTABLE`** (11 unit suites) | Milestone 1 (`sut-domain`): `tests/unit/{yaml,hash-graph,lineage,gates,preflight,provenance,pubbug-handoff}.test.mjs`<br>Milestone 2 (`sut-workflow`): `tests/unit/{manifest,exporters,dossier,ai-helper}.test.mjs` | **All 11 suites MUST pass unchanged** against `src/lib/dissertation-workspace/*.ts` | `scripts/dissertation-workspace-unit.test.mjs` |
| **Tier 2: `CONTRACT`** (3 dual-mode invariant suites) | `tests/contracts/{engine-adapter-contract,orchestrator-lifecycle,handoff-schema-contract}.test.mjs` | **All 3 suites MUST pass** against `InProcessPubBugEngineAdapter`, including no-DOI ad hoc `author_draft` pre-submission and live Zod handoff parity | `scripts/dissertation-workspace-contracts.test.mjs` |
| **Tier 3: `ADAPTER-SEAM`** (4 boundary suites) | `tests/adapters/{pubbug-adapter,hub-workspace,hub-ingestion,ai-runner}.test.mjs` | `hub-workspace`, `hub-ingestion`, and `ai-runner` verify `net-safety.ts`, `hub.ts`, and `ai-runner.ts`; `pubbug-adapter` remains covered by `scripts/workbench-upstream-seam.test.mjs` | `scripts/workbench-upstream-seam.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
| **Tier 4: `STANDALONE-HOST`** (4 host & E2E suites) | `tests/e2e/{cli-host,server-routes,ui-and-tooling,pubbug-live-seam}.test.mjs` | `cli-host` verifies `pubbug dissertation <subcmd>` exit codes `0`/`1`/`2`; `server-routes` verifies all 32 routes (including `/api/page-preview` and ad hoc no-DOI draft upload); `ui-and-tooling` guards `thesis-workbench` post-merge cutover & `SUT_TARGET` switch | `scripts/dissertation-workspace-cli.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
