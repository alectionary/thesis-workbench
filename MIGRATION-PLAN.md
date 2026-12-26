# Thesis Workbench → Production `dnncha/pubbug` Migration Plan

This document specifies the phase-by-phase technical plan for migrating `thesis-workbench` into production [`dnncha/pubbug`](https://github.com/dnncha/pubbug). Every target path, function signature, build constraint, packaging gate, and test tier below is grounded directly in both codebases and upstream seam [PR #162](https://github.com/dnncha/pubbug/pull/162).

See [tests/MIGRATION-MAP.md](./tests/MIGRATION-MAP.md) for the companion module-by-module test tier map.

---

## 1. Executive Summary & Architectural Fit

### 1.1 What `thesis-workbench` Adds to `dnncha/pubbug`

Production `dnncha/pubbug` already provides strong **stateless, single-pass** dissertation and local file auditing (`src/lib/forensics/dissertation-inventory.ts`, `src/lib/local-dossier.ts`, `src/lib/forensics/lean-audit.ts`, `src/lib/forensics/pdf-links-audit.ts`, `bin/dissertation.mjs`, and `bin/reproduce.mjs`). `thesis-workbench` adds the **stateful, longitudinal local workspace layer** that authors and external replicators need across months of drafting and re-computation:

1. **Stateful Local Workspace & Manifest (`thesis.yaml` + `.thesis-workbench/`):** Tracks workflow mode (`author_draft` vs. `external_replication`), chapter lifecycle states (`planned`, `drafting`, `ready`, `verified`, `stale`), per-chapter `engineHash`-keyed check caches, text snapshots for revision diffs, cross-chapter sample-size (`N`) drift invariants, and software/data availability blockers.
2. **Exhibit Freshness & Upstream Compute Lineage DAG (`src/hash-graph.mjs`, `src/lineage.mjs`, `src/provenance.mjs`):** Binds inventoried tables/figures (normalized via `normalizeExhibitLabel` so `"Table 1"` never collides with `"Table 10"` or `"Table 1.2"`) to declared output files and producing jobs. Evaluates 4 base exhibit freshness states (`unpinned`, `in_sync`, `stale`, `missing_output`) and propagates upstream job `inputs` + `depends` + `command` SHA-256 changes to upgrade `in_sync` bindings to `upstream_stale` without mutating pinned hashes.
3. **Static Script Portability Preflight & 2× Determinism Rehearsal (`src/preflight.mjs`):** Complements `dnncha/pubbug`'s statistical/ML leakage detectors (`code-audit.ts`) with 7 zero-execution portability rules across `.r`, `.py`, `.do`, `.jl`, `.mjs`, `.js`, and `.inp` (`hardcoded_absolute_path`, `unseeded_rng` with pure-helper-module exemption, `stata_unstable_sort` across `///` continuations, `stata_missing_version`, `missing_local_reference`, `network_fetch_in_script`, `inline_package_install`) plus `rehearseJobDeterminism()` (twice-run byte-for-byte output hash comparison under a clean `TZ=UTC`, `LC_ALL=C`, `LANG=C`, `PYTHONHASHSEED=0`, proxy-stripped environment).
4. **Two-Hypothesis Triage Gates & Contained AI Bundle Loop (`src/gates.mjs`, `src/ai-helper.mjs`):** Enforces Hypothesis 1 (`ours`/`check` self-error ruled out with a substantive non-trivial outcome) before Hypothesis 2 (`draft`/`source`), automatically downgrades closed AI-proposed disagreements backed by unexecuted job outputs (`auditIncomingBundle`), and applies `THESIS_WORKBENCH_BUNDLE_V1` payloads under strict path-containment and extension whitelisting without auto-executing scripts.
5. **Committee & Archival Standards Exports (`src/dossier.mjs`, `src/exporters.mjs`, `importReplicationPlan`):** Generates a PII-redacted 6-section `VERIFICATION-APPENDIX.md` (with mandatory Section 6 unchecked-scope and AI-assistance disclosures), CODECHECK v2.0 `codecheck.yml`, zero-CDN XSS-escaped HTML5 `VERIFICATION-CERTIFICATE.html`, Social Science Data Editors (SSDE) `REPLICATION-README.md`, and bidirectional import from `REPLICATION-PLAN.yaml` / `DISAGREEMENTS.yaml`.
6. **Local Visual Start Hub & Loopback UI (`src/hub.mjs`, `src/server.mjs`, `ui/index.html`):** Provides zero-config PDF/LaTeX/Word drag-and-drop project creation, SSRF-hardened academic repository URL/HTML `<meta name="citation_pdf_url">` ingestion, path-contained CSV/asset preview, and `.thesis-workbench/inbox/` file-drop auto-sync.

### 1.2 Subsystem Overlap Map

| Capability Area | `thesis-workbench` Module(s) | Existing `dnncha/pubbug` Subsystem | Relationship |
| :--- | :--- | :--- | :--- |
| Chapter segmentation, exhibit/statement/seed inventory, coverage & disagreement schema | `src/pubbug-adapter.mjs`, `src/provenance.mjs`, `src/gates.mjs` | `src/lib/forensics/dissertation-inventory.ts`, `bin/dissertation.mjs`, MCP `inventory_dissertation` & `validate_dissertation_coverage` | `thesis-workbench` wraps `dissertation-inventory.ts` stateful-over-time; canonical exhibit label matching and rubric helpers merge cleanly. |
| Multi-format supplement forensics (`.xlsx`, `.csv`, `.r`, `.py`, `.do`, `.jl`, `.inp`, `.bib`, images) | `src/pubbug-adapter.mjs` (`verifyPath`) | `src/lib/local-dossier.ts` (`runLocalDossierAudit`), `bin/pubbug.mjs verify --ci` | Direct in-process replacement (`privacyMode: "journal-ci"`). |
| Formal proof & PDF link checks | `src/pubbug-adapter.mjs` (`leanAudit`, `pdfLinksAudit`) | `src/lib/forensics/lean-audit.ts`, `src/lib/forensics/pdf-links-audit.ts` | Direct in-process replacement. |
| Code auditing & local reproduction execution | `src/preflight.mjs`, `src/orchestrator.mjs` (`runDeclaredJob`) | `src/lib/forensics/*-code-audit.ts` (ML/statistical validity) & `bin/reproduce.mjs` (containerized `docker`/`podman` `--network=none` replay) | Complementary: `*-code-audit.ts` checks statistical/leakage bugs; `preflight.mjs` checks portability + 2× host determinism; `reproduce.mjs` provides optional container runtime isolation. |
| Local AI CLI bridge & settings | `src/ai-runner.mjs` | `bin/pubbug-studio.mjs` (`public/companion.tgz`, `127.0.0.1:3976`) & `src/lib/studio.ts` | High overlap in CLI discovery (`codex`, `claude`, `agy`, `gemini`, `grok`, `opencode`) and NDJSON streaming, with an intentional sandbox difference (Section 4, D6). |
| URL fetch & SSRF filtering | `src/hub.mjs` (`isBlockedHost`, `createProjectFromUrl`) | `src/app/api/mcp/route.ts` (`assertSafePublicUrl`, `fetchPublicBytes`) | Deduplicate into a single shared SSRF guard module (`src/lib/net-safety.ts`). |
| Web/Desktop UI surfaces | `src/server.mjs`, `ui/index.html`, `desktop/macos/*` | `src/app/studio/page.tsx` + `bin/pubbug-studio.mjs` + `companion/mac/main.swift` (Note: `src/app/workbench/page.tsx` is already PubBug's interactive proof-replay "Assumption workbench") | Consolidate into `Studio` / `Companion` (Option A) or retain as a thin companion shell (Option B); avoid colliding with `/workbench`. |

### 1.3 Upstream Seam Status (`dnncha/pubbug` PR #162)

All three engine-boundary prerequisites identified during `thesis-workbench` contract stratification are implemented in [`dnncha/pubbug` PR #162](https://github.com/dnncha/pubbug/pull/162) (`scripts/workbench-upstream-seam.test.mjs`):

1. **Hard Offline CLI Lock (`bin/pubbug.mjs`):** Honors `PUBBUG_OFFLINE_ONLY=1` via `apiFetch()`, failing closed on remote network commands (`audit`, `lookup`, `screen-citations`, `code-audit <url>`, `ideas`, `compute`) while advertising `"offline-lock"` in `pubbug version --json` `capabilities`.
2. **Julia (`.jl`) Supplement & Dossier Auditing (`src/lib/forensics/julia-code-audit.ts`, `src/lib/forensics/code-audit.ts`, `src/lib/local-dossier.ts`, `scripts/pack-mcp.mjs`, `scripts/check-packages.mjs`):** Adds `".jl"` to `LOCAL_DOSSIER_EXTENSIONS`, detects pre-split preprocessing, circular feature selection, seed-scan loops, and unseeded top-level RNG (respecting nested `#= ... =#` comments and pure helper functions), and packs `julia-code-audit.cjs` into `public/mcp.tgz`.
3. **Mode-Aware Disagreement Validation (`src/lib/forensics/dissertation-inventory.ts`, `bin/dissertation.mjs`):** Adds `--mode external_replication|author_draft` to `dissertation validate`, normalizes workbench `hypotheses` arrays (`side: "ours" | "check"` and `side: "draft" | "source"`) via `extractWorkbenchHypotheses()`, maps workbench statuses via `WORKBENCH_STATUS_TO_CLASSIFICATION`, and allows open manual `author_draft` entries while still enforcing strict Two-Hypothesis checks on closed, AI-assisted (`ai-helper` / `ai-harness`), and `external_replication` records.

### 1.4 Non-Negotiable Security & Privacy Invariants

Every phase of the migration MUST preserve these invariants under automated test enforcement:

- **Offline-by-default deterministic engine:** `manifest.engine.allow_network` is normalized and validated as `false`; any subprocess boundary strips `PUBBUG_API_URL` and `PAPERCVE_API_URL` and sets `PUBBUG_OFFLINE_ONLY=1`, and in-process calls invoke strictly local forensic functions (`dissertation-inventory.ts`, `local-dossier.ts`, `lean-audit.ts`, `pdf-links-audit.ts`).
- **Loopback-only server binding & cross-origin defense:** Local HTTP endpoints bind exclusively to `"127.0.0.1"` (never `0.0.0.0` or `::`) and MUST enforce `Host`, `Origin`, and session/CSRF token validation matching `bin/pubbug-studio.mjs` (`isAuthorized`) so arbitrary websites cannot trigger local checks or reads via browser requests or DNS rebinding.
- **Explicit human `--approve` execution gate:** `runDeclaredJob` and `rehearseDeclaredJob` refuse execution unless `approve: true` / `--approve` is explicitly supplied by the user; `applyBundle` registers jobs in `thesis.yaml` without ever executing them.
- **Mandatory outbound PII / secret / participant-table egress redaction:** `scanOutboundEgress` runs unconditionally on generated AI prompts (`buildAiHelperPrompt`), exported dossiers (`generateDossierMarkdown`), and 1-click PubBug handoff URLs (`buildPubBugHandoff`), redacting POSIX/Windows personal home paths, API tokens (`AIza...`, `sk-...`, `ghp_...`, `Bearer ...`), SSNs, non-allowlisted emails, and flagging raw participant-level CSV/TSV tables (`>= 8` rows with identifier columns such as `participant_id`, `subject_id`, `mrn`, `dob`, `ssn`).
- **`0o600` local settings permissions:** Any persisted user AI configuration / API key file is written with `0o600` permissions on POSIX filesystems.
- **SSRF & magic-header validation on URL ingestion:** Remote dissertation fetches reject non-HTTP(S) schemes, loopback, `0.0.0.0/8`, RFC1918, link-local (`169.254.0.0/16`, `fe80::/10`), ULA (`fc00::/7`), CGNAT (`100.64.0.0/10`), all IPv4-mapped IPv6 (`::ffff:...`, including WHATWG URL hex-normalized forms like `[::ffff:7f00:1]`), `.local`/`.internal` hosts, and both first-hop and second-hop (`citation_pdf_url`) post-redirect private targets, and verify the `%PDF-` magic header before creating a project.
- **Strict filesystem containment:** `applyBundle` (whitelisted extensions only), `/api/asset`, `/api/preview`, `.tex` `\input`/`\include`/`\subfile` expansion, and Hub project deletion reject symlinks/paths escaping the project or workspace root.

---

## 2. Target Architecture & Ownership Map in `dnncha/pubbug`

### 2.1 Build, TypeScript & Linter Constraints in `dnncha/pubbug`

Ported TypeScript modules under `src/lib/` in `dnncha/pubbug` must satisfy three repo-specific constraints from day one:

1. **Strict `tsconfig.json` flags:** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true` (no `enum` or `namespace` runtime syntax; use string literal unions + `as const`), and explicit `| undefined` on optional interface properties.
2. **Type-aware `oxlint` (`pnpm check`):** `.oxlintrc.json` enforces `typescript/no-explicit-any`, `typescript/no-non-null-assertion`, `typescript/consistent-type-imports`, `typescript/only-throw-error`, `typescript/no-floating-promises`, and `import/no-cycle`.
3. **CommonJS transpile compatibility (`scripts/load-engine.mjs` & `scripts/pack-mcp.mjs`):** Both scripts compile `.ts` files on-the-fly with `ts.transpileModule(..., { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 })`. **Never use `import.meta.url` or `import.meta.dirname` inside `src/lib/**/*.ts`**; inject `examplesDir` / `uiHtmlPath` from `bin/*.mjs` entrypoints instead.

### 2.2 Module-by-Module Ownership Matrix

| `thesis-workbench` Source | Strategy | Target Path(s) in `dnncha/pubbug` | Exact Ownership & Deduplication Notes |
| :--- | :--- | :--- | :--- |
| `src/constants.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/types.ts` | Zero-dependency Phase 1 leaf constants (`MANIFEST_FILENAME`, `STATE_DIRNAME`, `VALID_MODES`, `VALID_CHAPTER_STATUSES`, `VALID_DISAGREEMENT_STATUSES`) kept separate from `manifest.ts` so Phase 1 pure domain modules & tests have zero Phase 2 dependencies. |
| `src/yaml.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/yaml.ts` | Zero-dependency YAML 1.2 subset (`parseYaml`, `stringifyYaml`). Note: `dnncha/pubbug` currently has no YAML parser in `package.json`. |
| `src/hash-graph.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/hash-graph.ts` | `sha256File`, `sha256Text`, `hashFileList`, `hashFilesCombined`, `evaluateChapterStaleness`, `computeChapterCacheKey`. |
| `src/lineage.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/lineage.ts` | `hashJobInputsAndCommand`, `evaluateJobLineage`, `attachUpstreamStaleness`. |
| `src/manifest.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/manifest.ts` | `normalizeManifest` (including optional normalized top-level `manifest.doi` and `job.run_count`), `validateManifest`, `loadManifest`, `saveManifest`, `initProject`, `importReplicationPlan`. Defaults to `InProcessPubBugEngineAdapter` instead of dynamic-importing `pubbug-adapter.mjs`. |
| `src/preflight.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/preflight.ts` | `scanScriptPreflight`, `scanProjectPreflight`, `buildCleanRehearsalEnv`, `rehearseJobDeterminism`. Kept distinct from `src/lib/forensics/code-audit.ts` (portability/determinism vs. ML/statistical validity). |
| `src/exporters.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/exporters.ts` | `buildAiDisclosure`, `generateCodecheckYaml`, `generateCodecheckCertificateHtml`, `generateSsdeReadmeMarkdown`, `exportStandardArtifact`. |
| `src/dossier.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/dossier.ts` | `generateDossierMarkdown`, `exportDossier`, `DEFAULT_DOSSIER_FILENAME`. Calls `scanOutboundEgress` unconditionally before returning Markdown. |
| `src/ai-helper.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/ai-helper.ts` | `BUNDLE_SCHEMA`, `buildAiHelperPrompt`, `extractBundleFromText`, `applyBundle` (with string-command argv parsing and `chapter_id`/`job_id`/`output`/`outputs` binding alias normalization), `resolveSafeTarget`. |
| `src/orchestrator.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/orchestrator.ts` | `getProjectStatus`, `runChecks` (single-call monolithic PDF chapter batching), `verifyChapter` (including `{ force }` override for open disagreements), `runDeclaredJob` (auto-incrementing `run_count`), `rehearseDeclaredJob`, `runProjectPreflight`. Swaps default `PubBugAdapter` for `InProcessPubBugEngineAdapter` while preserving optional `{ adapter }` DI for contract tests. |
| `src/provenance.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/forensics/dissertation-inventory.ts` + `src/lib/dissertation-workspace/provenance.ts` | Merge `normalizeExhibitLabel` (and `exhibitKeysMatch`) into `dissertation-inventory.ts` so `validateInventoryCoverage` and `validateDisagreementRecords` can match `"Table 3.2: Refined Fit"` / `"Fig. 1"` canonically; keep `computeChapterBindingCoverage` and `computeProjectBindingCoverage` in `provenance.ts` importing `normalizeExhibitLabel`. |
| `src/pubbug-handoff.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/dissertation-workspace/pubbug-handoff.ts` (calling `encodeDraftHandoff` / `encodeStudioImport` in `src/lib/handoff.ts`) | DOI/UNT-ARK normalization, APA `()`/`[]` typed-proof extraction, `scanOutboundEgress` PII redaction, and DOI-gated handoff URL builder. Delegate wire encoding to `src/lib/handoff.ts` in Phase 2 so only one encoder exists. |
| `src/project-status.mjs` | **`PORT-DIRECT`** | `src/lib/dissertation-workspace/project-status.ts` | Leaf status aggregator (`getProjectStatus`) separated from `orchestrator.ts` so `dossier.ts`, `exporters.ts`, and `orchestrator.ts` form a strict DAG with zero `import/no-cycle` violations. |
| `src/gates.mjs` | **`MERGE-INTO-EXISTING`** + **`PORT-DIRECT`** | `src/lib/dissertation-workspace/egress.ts`, `src/lib/dissertation-workspace/gates.ts`, `src/lib/forensics/dissertation-inventory.ts` | Port `scanOutboundEgress` into standalone `egress.ts` (reusable by Studio/Notebook exports); keep `evaluateTwoHypothesisRubric` and `auditIncomingBundle` in `gates.ts`, aligned with `extractWorkbenchHypotheses` in `dissertation-inventory.ts`. |
| `src/pubbug-adapter.mjs` | **`COLLAPSE-SEAM`** | `src/lib/dissertation-workspace/engine-adapter.ts` + `src/lib/dissertation-workspace/document-loader.ts` | Replace CLI `execFile` subprocess calls with `InProcessPubBugEngineAdapter` calling TypeScript modules directly in-process (detailed in Section 2.3). |
| `bin/thesis-workbench.mjs` | **`MERGE-INTO-EXISTING`** | `bin/dissertation.mjs` + `bin/pubbug.mjs` | Extend `runDissertationCli` in `bin/dissertation.mjs` (invoked via `pubbug dissertation <subcmd>`) with workspace subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`). |
| `src/hub.mjs` | **`MERGE-INTO-EXISTING`** | `src/lib/net-safety.ts` + `src/lib/dissertation-workspace/hub.ts` | Extract `assertSafePublicUrl` / `isBlockedHost` (union of `src/app/api/mcp/route.ts` and `src/hub.mjs` IPv4/IPv6/CGNAT/redirect checks) into `src/lib/net-safety.ts`; port project lifecycle (`listHubProjects`, `createProjectFromUpload`, `createProjectFromUrl`, `deleteLocalProject`, `clearProjectCache`) into `hub.ts` with explicit `{ examplesDir }` parameter (no `import.meta.url`). |
| `src/ai-runner.mjs` | **`MERGE-INTO-EXISTING`** | `bin/pubbug-studio.mjs` (shared CLI runner primitives) + `src/lib/dissertation-workspace/ai-runner.ts` | Unify CLI binary discovery (`ENV_ALLOWLIST`, shim rejection, NDJSON parsers for `agy`/`claude`/`codex`/`gemini`/`grok`/`opencode`) with `bin/pubbug-studio.mjs` while keeping `0o600` settings, Gemini API fallback, and `THESIS_WORKBENCH_BUNDLE_V1` application in `ai-runner.ts`. |
| `src/server.mjs`, `ui/index.html` | **`REPLACE-OR-COMPANION`** | See Section 2.4 Decision Tree (`bin/pubbug-studio.mjs` + `src/app/studio` vs. companion shell) | Governed by Maintainer Decision D4/D5 (Option A: fold into `pubbug-studio.mjs` / Audit Studio; Option B: standalone local workspace server / companion shell). |
| `install.sh`, `install.ps1` | **`UPDATE-OR-RETIRE`** | Updated in `thesis-workbench` (Phase 5B) or superseded by `npx -y https://pubbug.org/companion.tgz` / `dnncha/pubbug` installer | Currently clone both `dnncha/pubbug` and `alectionary/thesis-workbench`, run `bin/thesis-workbench.mjs app --port 4321`, and (`install.ps1`) poll `/api/hub/projects`. Must be updated in sync with CLI/route changes (Decision D11). |
| `desktop/macos/build-mac-app.sh`, `desktop/macos/ThesisWorkbenchApp.swift` | **`REPLACE-OR-COMPANION`** | Retire in favor of `companion/mac/main.swift` (Option A) or retarget `ThesisWorkbenchScript` + readiness probe to `pubbug dissertation app` (Option B) | Currently hardcode `bin/thesis-workbench.mjs`, `app --port 4321`, and `/api/hub/projects` readiness probe. |
| `site/index.html`, `.github/workflows/pages.yml` | **`UPDATE-OR-REDIRECT`** | `https://thesisworkbench.org/` handoff/banner or redirect + new dissertation docs/CTA on `pubbug.org` | 34 KB GitHub Pages landing page referencing `install.sh`, `install.ps1`, `docs/images/*.svg`, and walkthrough docs (Decision D11). |
| `README.md`, `docs/*`, `scripts/generate-visual-docs.mjs`, `scripts/build-walkthrough-*.mjs`, `scripts/assemble-walkthrough-*.mjs` | **`UPDATE-DOCS` / `FREEZE-MEDIA`** | Updated CLI/URL guides in `thesis-workbench` + `dnncha/pubbug` docs; historical v0.1 video scripts frozen unless re-recorded | Command tables (`thesis-workbench` → `pubbug dissertation`) and walkthrough links update in Phase 5C; one-off video assembly scripts follow Decision D12. |
| `.github/workflows/ci.yml`, `scripts/check-syntax.mjs`, `scripts/run-tests.mjs`, `scripts/check-hygiene.mjs` | **`RETIRE-OR-SHIM-CI`** | Core CI moves to `dnncha/pubbug` (`pnpm validate` + `scripts/gate.sh`); `thesis-workbench` CI shrinks to validating thin shim, installers, and `site/` | Keeps `thesisworkbench.org`, `install.sh`, and any compatibility shim continuously tested while `thesis-workbench` remains live. |
| `examples/abbott-2010`, `examples/psychometric-dissertation` | **SLIM-FIXTURE** | `scripts/fixtures/dissertation-workspace/` (synthetic text/CSV fixtures only) | Do NOT commit 940 KB of binary PNG page crops into `dnncha/pubbug` or bundle them into `public/mcp.tgz` / `public/companion.tgz`; retain compact text/CSV fixtures for E2E tests. |

### 2.3 `COLLAPSE-SEAM` Blueprint: `src/pubbug-adapter.mjs` → `engine-adapter.ts`

In `thesis-workbench`, `PubBugAdapter` spawns `node bin/pubbug.mjs` and `node bin/dissertation.mjs` up to `N` times per check run. Inside `dnncha/pubbug`, `InProcessPubBugEngineAdapter` implements the exact 7-method `EngineAdapter` interface in-process without child processes:

1. **Extract shared document/Lean loaders out of `bin/dissertation.mjs` into `src/lib/dissertation-workspace/document-loader.ts`:**
   - Currently, recursive `.tex` `\input`/`\include`/`\subfile` containment expansion (`expandTexFileRecursive`, `resolveContainedTexTarget`), PDF unpacking dispatch (`loadInputDocument` calling `unpackDissertationPdf` in `src/lib/forensics/pdf-extract.ts`), and directory traversal for `.lean`/`lake-manifest.json`/`lean-toolchain` (`collectLeanAuditFiles`) live directly inside `bin/dissertation.mjs`.
   - Extracting these three helpers into `src/lib/dissertation-workspace/document-loader.ts` and calling them from **both** `bin/dissertation.mjs` and `InProcessPubBugEngineAdapter` guarantees 100% identical `.tex` expansion and `.pdf` extraction between CLI and workspace runs.
2. **Extract deterministic `computeEngineInfo(rootDir)` into `src/lib/dissertation-workspace/engine-info.ts`:**
   - Centralizes the SHA-256 `hashInputs` digest currently in `bin/pubbug.mjs` (`version --json`), adding `src/lib/forensics/julia-code-audit.ts`, `src/lib/forensics/lean-audit.ts`, and `src/lib/forensics/pdf-links-audit.ts` so chapter cache invalidation triggers automatically whenever any underlying forensic detector changes.
3. **Direct method mapping on `InProcessPubBugEngineAdapter`:**
   - `getEngineInfo()` → `computeEngineInfo(rootDir)` (returns `{ name, pubbugVersion, engineHash, schemaVersion: 1, capabilities, resolvedPath: "in-process" }`).
   - `dissertationInventory(filePath)` → `loadInputDocument(filePath)` → `buildSourceInventory(loaded.input, { filename: loaded.filename, sourceSha256: loaded.sourceSha256 })`.
   - `dissertationAudit(filePath, { chapterIds, planPath })` → `loadInputDocument(filePath)` → `auditDissertationByChapter(loaded.input, { filename, sourceSha256, chapterIds, coveragePlan })` (throws on unmatched `chapterIds` and returns `exitCode: 2` on invalid `coverageValidation`, matching `bin/dissertation.mjs`).
   - `verifyPath(targetPath)` → `runLocalDossierAudit({ targetPath: resolve(targetPath), privacyMode: "journal-ci" })` → returns `{ exitCode: receipt.flagged > 0 ? 1 : 0, report: receipt, stderr: "" }`.
   - `validateCoverage(inventoryPath, { planPath, disagreementsPath, availabilityPath, mode })` → calls `validateInventoryCoverage`, `validateDisagreementRecords(..., { inventory, mode })`, and `validateAvailabilityLedger` directly, returning `{ exitCode: allValid ? 0 : 2, validation }`.
   - `leanAudit(leanDir, { inventoryPath, strict })` → `collectLeanAuditFiles(leanDir)` → `auditLeanFiles` + optional `crossCheckLeanTheoremInventory`.
   - `pdfLinksAudit(pdfPath, { strict })` → `auditPdfHyperlinks(new Uint8Array(await readFile(pdfPath)), { filename })`.

### 2.4 `REPLACE-OR-COMPANION` Decision Tree (`server.mjs`, `ui/index.html`, `desktop/macos`)

Notice two critical facts in `dnncha/pubbug`:
- **`/workbench` is already taken:** `src/app/workbench/page.tsx` is PubBug's public "Assumption workbench" (interactive proof replay). Dissertation workspace UI routes on `pubbug.org` belong under `/studio` (e.g., `/studio?mode=dissertation` or `/dissertation`), never `/workbench`.
- **`bin/pubbug-studio.mjs` is packaged verbatim as a single file:** `scripts/pack-companion.mjs` copies `bin/pubbug-studio.mjs` to `package/studio.mjs` inside `public/companion.tgz`, and `scripts/check-packages.mjs` asserts byte-for-byte equality (`npx -y https://pubbug.org/companion.tgz`).

```
Should end users run the visual Dissertation Workspace via `npx https://pubbug.org/companion.tgz` + `pubbug.org/studio`?
├── YES → Option A: Fold into `pubbug-studio.mjs` + `src/app/studio`
│   ├── Mount workspace HTTP handlers under `/workspace/*` on `127.0.0.1:3976` inside Companion,
│   │   gated by `pubbug-studio.mjs`'s existing `Host === 127.0.0.1:3976`, `Origin`, and
│   │   `X-PubBug-Session` / `X-PubBug` pairing auth.
│   ├── Update `scripts/pack-companion.mjs` & `scripts/check-packages.mjs` to transpile
│   │   `src/lib/dissertation-workspace/*.ts` + required forensics into `package/lib/*.cjs`
│   │   (mirroring `scripts/pack-mcp.mjs`), OR expose local UI only from full repo / CLI installs.
│   ├── Port `ui/index.html` views into a `"dissertation"` workflow tab in `src/components/Studio.tsx`
│   │   (and retire `desktop/macos/ThesisWorkbenchApp.swift` in favor of `companion/mac/main.swift`).
│
└── NO (Keep `public/companion.tgz` as a tiny zero-dep agent bridge) → Option B: Repo CLI + Local UI Server / Companion Shell
    ├── Keep `bin/pubbug-studio.mjs` and `public/companion.tgz` single-file and dependency-free.
    ├── Ship `src/lib/dissertation-workspace/*.ts` + `pubbug dissertation <init|status|check|...|ui>`
    │   in `dnncha/pubbug`, serving the self-contained HTML UI on `127.0.0.1:4321` (hardened with
    │   `Host`/`Origin`/CSRF session token checks).
    └── Optionally retain `thesis-workbench` (or `desktop/macos/`) as a thin desktop wrapper that
        launches `pubbug dissertation app`.
```

---

## 3. Phased Migration Sequence

Each phase below is sized as a single, independently reviewable pull request in `dnncha/pubbug` that leaves `main` green and deployable.

### Phase 0 — Upstream Seam Merge & Alignment Lock (Prerequisite)

- **Scope:** Merge [`dnncha/pubbug` PR #162](https://github.com/dnncha/pubbug/pull/162) and lock Maintainer Decisions D1–D10 (Section 4).
- **Files in `dnncha/pubbug` (already prepared in PR #162):**
  - `bin/pubbug.mjs`, `bin/dissertation.mjs`
  - `src/lib/forensics/julia-code-audit.ts`, `src/lib/forensics/code-audit.ts`, `src/lib/forensics/dissertation-inventory.ts`, `src/lib/local-dossier.ts`
  - `scripts/pack-mcp.mjs`, `scripts/check-packages.mjs`, `public/mcp.tgz`
  - `scripts/workbench-upstream-seam.test.mjs`
- **Behavioral Changes:** `PUBBUG_OFFLINE_ONLY=1` fails closed on remote CLI calls; `.jl` files are audited by `pubbug verify --ci` and `pubbug-mcp`; `dissertation validate --mode author_draft|external_replication` accepts workbench `hypotheses` records.
- **Verification Gate:**
  - In `dnncha/pubbug`: `corepack pnpm check && corepack pnpm test` (runs `scripts/workbench-upstream-seam.test.mjs` and `scripts/check-packages.mjs`).
  - In `thesis-workbench`: `PUBBUG_REQUIRE_LIVE=1 PUBBUG_BIN=../dnncha-pubbug/bin/pubbug.mjs npm test` passes all 4 tiers including capability-gated tests in `tests/contracts/engine-adapter-contract.test.mjs`.
- **Rollback / Coexistence:** Additive flags and capabilities only; `thesis-workbench` continues working standalone via `PubBugAdapter`.

---

### Phase 1 — Pure Portable Domain Library (`PORT-DIRECT` + Core Merges)

- **Scope:** Port all zero-subprocess, pure workspace domain modules to TypeScript in `dnncha/pubbug`, unify SSRF & exhibit-label helpers, and port Tier 1 (`PORTABLE`) unit tests.
- **Files Created / Modified in `dnncha/pubbug`:**
  - Create `src/lib/net-safety.ts` (unified `assertSafePublicUrl`, `isBlockedHost`, redirect target check; refactor `src/app/api/mcp/route.ts` to import it).
  - Modify `src/lib/forensics/dissertation-inventory.ts` (export `normalizeExhibitLabel` and optional canonical matching in `validateInventoryCoverage` / `validateDisagreementRecords`).
  - Create `src/lib/dissertation-workspace/yaml.ts`
  - Create `src/lib/dissertation-workspace/hash-graph.ts`
  - Create `src/lib/dissertation-workspace/lineage.ts`
  - Create `src/lib/dissertation-workspace/provenance.ts`
  - Create `src/lib/dissertation-workspace/egress.ts` (`scanOutboundEgress`)
  - Create `src/lib/dissertation-workspace/gates.ts` (`evaluateTwoHypothesisRubric`, `auditIncomingBundle`)
  - Create `src/lib/dissertation-workspace/preflight.ts` (`scanScriptPreflight`, `scanProjectPreflight`, `buildCleanRehearsalEnv`, `rehearseJobDeterminism`)
  - Create `src/lib/dissertation-workspace/pubbug-handoff.ts` (`normalizeDoi`, `isValidPubBugDoi`, `extractDoiFromUrl`, `buildTypedProofFromFinding`, `buildPubBugHandoff`, delegating wire encoding to `src/lib/handoff.ts`)
  - Create `src/lib/dissertation-workspace/types.ts` (ports `src/constants.mjs` + shared strict TS interfaces with explicit `| undefined` optional fields for `exactOptionalPropertyTypes: true`).
  - Update `docs/peer-projects.md` if needed to credit MIT peer inspiration (`reproai` / `repkit`) for `preflight.ts`, per `AGENTS.md` provenance rules.
  - Create `scripts/dissertation-workspace-unit.test.mjs` (loads TS modules via `./load-engine.mjs`) and register the signal in `NET.md`.
- **Behavioral Changes:** None to existing `pubbug` CLI, Next.js pages, or MCP tools. Pure library addition.
- **Verification Gate:**
  - Point `tests/helpers/sut-domain.mjs` exports at `dnncha/pubbug/src/lib/dissertation-workspace/*.ts` via `scripts/load-engine.mjs`: all 7 Phase-1 `tests/unit/*.test.mjs` suites (`yaml`, `hash-graph`, `lineage`, `gates`, `preflight`, `provenance`, `pubbug-handoff`, out of 11 Tier 1 suites total) plus `tests/contracts/handoff-schema-contract.test.mjs` pass unchanged with zero Phase 2–4 imports.
  - In `dnncha/pubbug`: `corepack pnpm typecheck`, `corepack pnpm check` (`oxlint --type-aware`), `python3 scripts/netcheck.py NET.md`, and `node --test scripts/dissertation-workspace-unit.test.mjs scripts/dissertation-inventory.test.mjs scripts/cli-mcp-dissertation-wiring.test.mjs`.
- **Rollback / Coexistence:** Self-contained new files under `src/lib/dissertation-workspace/` plus backwards-compatible helper extraction in `net-safety.ts` and `dissertation-inventory.ts`; revertible in one commit with zero user-facing impact.

---

### Phase 2 — Shared Document Loader, In-Process Engine Adapter (`COLLAPSE-SEAM`) & Orchestrator

- **Scope:** Collapse the `PubBugAdapter` subprocess seam into `InProcessPubBugEngineAdapter` and port `manifest.ts`, `orchestrator.ts`, `exporters.ts`, `dossier.ts`, `ai-helper.ts`, and `hub.ts`.
- **Files Created / Modified in `dnncha/pubbug`:**
  - Create `src/lib/dissertation-workspace/document-loader.ts` (extract `expandTexFileRecursive`, `loadInputDocument`, and `collectLeanAuditFiles` from `bin/dissertation.mjs`; update `bin/dissertation.mjs` to call `document-loader.ts`).
  - Create `src/lib/dissertation-workspace/engine-info.ts` (extract `computeEngineInfo` from `bin/pubbug.mjs`; update `bin/pubbug.mjs` `version` handler to use it).
  - Create `src/lib/dissertation-workspace/engine-adapter.ts` (`InProcessPubBugEngineAdapter` + `EngineAdapter` TS interface).
  - Create `src/lib/dissertation-workspace/manifest.ts`
  - Create `src/lib/dissertation-workspace/project-status.ts` (`getProjectStatus`, keeping `dossier` ↔ `exporters` ↔ `orchestrator` strictly acyclic for `oxlint` `import/no-cycle`)
  - Create `src/lib/dissertation-workspace/orchestrator.ts`
  - Create `src/lib/dissertation-workspace/exporters.ts`
  - Create `src/lib/dissertation-workspace/dossier.ts`
  - Create `src/lib/dissertation-workspace/ai-helper.ts`
  - Create `src/lib/dissertation-workspace/hub.ts` (accepts `{ examplesDir?: string | undefined }` rather than `import.meta.url`).
  - Create `src/lib/dissertation-workspace/index.ts` (clean barrel export).
  - Create `scripts/dissertation-workspace-contracts.test.mjs` (runs the full Tier 1 + Tier 2 `engine-adapter-contract` and `orchestrator-lifecycle` matrix against both `FakePubBugAdapter` and `InProcessPubBugEngineAdapter`) and wire into `NET.md`.
- **Behavioral Changes:**
  - Workspace checks (`initProject`, `runChecks`, `applyBundle`, `createProjectFromUpload`, `createProjectFromUrl`) execute 100% in-process with zero `child_process.execFile` overhead for PubBug detectors (typically 5–10× faster on multi-chapter dissertations because `pdfjs-dist` and TypeScript compilation initialize once per process).
  - `engineInfo.resolvedPath` reports `"in-process"` while `engineInfo.engineHash` remains a 16-hex SHA-256 digest compatible with existing `.thesis-workbench/cache/*.json` keys.
- **Verification Gate:**
  - All 11 Tier 1 (`PORTABLE`) unit suites and all 3 Tier 2 (`CONTRACT`) suites (`engine-adapter-contract.test.mjs`, `orchestrator-lifecycle.test.mjs`, `handoff-schema-contract.test.mjs`) pass against `InProcessPubBugEngineAdapter` with only `tests/helpers/sut-domain.mjs` and `tests/helpers/sut-workflow.mjs` updated.
  - In `dnncha/pubbug`: `corepack pnpm typecheck`, `corepack pnpm check` (verifying `import/no-cycle` across `manifest` ↔ `project-status` ↔ `orchestrator` ↔ `dossier` ↔ `exporters` ↔ `ai-helper`), `corepack pnpm test`.
- **Rollback / Coexistence:** `bin/pubbug.mjs` and `bin/dissertation.mjs` external CLI flags and JSON outputs remain byte-identical (verified by `scripts/cli-mcp-dissertation-wiring.test.mjs`).

---

### Phase 3 — Unified CLI Integration (`bin/dissertation.mjs` & `bin/pubbug.mjs`)

- **Scope:** Expose stateful workspace commands directly through `pubbug dissertation ...` (or `pubbug workspace ...`, per Decision D3) and preserve strict `0`/`1`/`2` exit-code contracts.
- **Files Modified / Created in `dnncha/pubbug`:**
  - Modify `bin/dissertation.mjs`: add workspace subcommands (`init`, `status`, `check`, `verify-chapter`, `run`, `rehearse`, `preflight`, `apply`, `submit-pubbug`, `export`, `import-plan`) alongside existing stateless subcommands (`inventory`, `audit`, `validate`, `lean-audit`, `pdf-links`), delegating via `scripts/load-engine.mjs` to `src/lib/dissertation-workspace/index.ts`.
  - Modify `bin/pubbug.mjs`: update top-level usage string and `version --json` `capabilities` (advertise `"dissertation-workspace"`). Ensure `PUBBUG_OFFLINE_ONLY=1` continues allowing all local `dissertation` subcommands while blocking `import-url` if offline lock is set.
  - Create `scripts/dissertation-workspace-cli.test.mjs` (ported from `tests/e2e/cli-host.test.mjs` + synthetic bundled dissertation E2E from `tests/e2e/pubbug-live-seam.test.mjs`) and wire into `NET.md`.
- **Behavioral Changes:**
  - Command prefix changes from `thesis-workbench <subcmd>` to `pubbug dissertation <subcmd>` (note: `check` and `preflight` already exist as top-level `pubbug check <draft.json>` and `pubbug preflight <file>` commands in `bin/pubbug.mjs`, so scoping workspace commands under `pubbug dissertation <subcmd>` avoids top-level flag collisions).
  - `--pubbug <path>` CLI flag becomes a deprecated no-op (accepted silently for backwards compatibility, since the engine now runs in-process).
  - Exit codes preserved: `0` = clean/valid, `1` = usage/runtime/missing-approval error (or non-zero job exit on `run`), `2` = verification/staleness/preflight/determinism/validation findings (`status`, `check`, `rehearse`, `preflight`).
- **Verification Gate:**
  - Adapt `runCli` and `CLI_INVOCATION` in `tests/helpers/sut-host.mjs` to invoke `runDissertationCli(argv)` from `bin/dissertation.mjs`; `tests/e2e/cli-host.test.mjs` and `scripts/cli-mcp-dissertation-wiring.test.mjs` must both pass 100%.
  - Run `corepack pnpm validate` (`pnpm check && pnpm test`) and `for f in bin/*.mjs; do node --check "$f"; done`.
- **Rollback / Coexistence:** Existing `pubbug dissertation <inventory|audit|validate|lean-audit|pdf-links>` invocations are untouched and tested by `scripts/cli-mcp-dissertation-wiring.test.mjs`.

---

### Phase 4 — Local UI / Studio Host & AI Runner Consolidation

- **Scope:** Integrate the local HTTP workspace handler and optional AI runner according to the chosen `REPLACE-OR-COMPANION` path (Section 2.4) while upgrading loopback HTTP security to `bin/pubbug-studio.mjs` standards.
- **Files Created / Modified in `dnncha/pubbug`:**
  - Create `src/lib/dissertation-workspace/ai-runner.ts` (ports `loadSettings`/`saveSettings` with `0o600` chmod, `detectAiBackends`, `buildClientCopyPrompt`, and `runAutonomousAnalysis` including `{ mode: "standard" | "extended" }`, reusing `ENV_ALLOWLIST` and NDJSON event parsers aligned with `bin/pubbug-studio.mjs`).
  - Create `src/lib/dissertation-workspace/server.ts` (ports `createWorkbenchHandler` with configurable `apiPrefix`, `uiHtmlPath`, and `examplesDir` — all already supported as DI options in `src/server.mjs` so zero `import.meta.url` or binary example assets are needed — plus **mandatory loopback security hardening** matching `bin/pubbug-studio.mjs`'s `isAuthorized(req)`: verify `Host` matches `127.0.0.1:<port>` and require same-origin `Origin` + `X-PubBug` token or paired `https://pubbug.org` `Origin` + `X-PubBug-Session` token across all routes including `/metadata`, `/pubbug/handoff`, `/asset`, and `/preview`).
  - **If Option A (Fold into `Studio` + `pubbug-studio.mjs`):**
    - Mount `/workspace/*` routes inside `bin/pubbug-studio.mjs` (`127.0.0.1:3976`) behind `isAuthorized(req)`.
    - Add a Dissertation Workspace view under `src/app/studio` / `src/components/Studio.tsx` (`?mode=dissertation`) and update `src/lib/domain/surface-architecture.ts` (do NOT touch `src/app/workbench`).
  - **If Option B (Local CLI UI Server / Companion Shell):**
    - Add `pubbug dissertation ui` / `pubbug dissertation app` to `bin/dissertation.mjs`, serving `src/lib/dissertation-workspace/ui.html` (ported from `ui/index.html` with injected CSRF token header `X-PubBug`) on `127.0.0.1:4321`.
  - Create `scripts/dissertation-workspace-server.test.mjs` (ported from `tests/e2e/server-routes.test.mjs`, `tests/adapters/ai-runner.test.mjs`, `tests/adapters/hub-ingestion.test.mjs`, plus new `Host`/`Origin`/CSRF negative tests).
- **Behavioral Changes:**
  - HTTP routes move under `/workspace/api/*` (Option A on port `3976`) or remain `/api/*` on `127.0.0.1:4321` with mandatory `Host` + `X-PubBug` CSRF header enforcement (Option B).
  - Default local settings path shifts from `~/.thesis-workbench/settings.json` to `~/.pubbug/workspace-settings.json` (with automatic read fallback to `~/.thesis-workbench/settings.json` if present).
- **Verification Gate:**
  - Update `ROUTES` (via `prefixRoutes("/workspace/api")`) and `DEFAULT_HEADERS` (`Origin` + `X-PubBug` / `X-PubBug-Session`) in `tests/helpers/workbench-driver.mjs`: all route contract tests in `server-routes.test.mjs`, `ai-runner.test.mjs`, and `hub-ingestion.test.mjs` pass.
  - Run `bash scripts/gate.sh` in `dnncha/pubbug` (Next.js production build + Playwright E2E suites `check-contributions.sh`, `check-workbench.sh`, `check-studio.sh`).
- **Rollback / Coexistence:** Local workspace endpoints remain opt-in (only active when the user launches Companion or `pubbug dissertation ui`); `pubbug.org` SSR/Vercel routes incur zero server-side filesystem access.

---

### Phase 5 — Packaging (`mcp.tgz` / `companion.tgz`), Installers, Landing Pages, Docs & `thesis-workbench` Cutover

- **Scope:** Wire distributable archives and web entry points in `dnncha/pubbug`, update or sunset `thesis-workbench`'s installers, desktop app scripts, `thesisworkbench.org` landing page, walkthrough docs, and CI workflows so existing links and one-line install commands never silently break.
- **Phase 5A — `dnncha/pubbug` Packaging, `NET.md` & Web Surface:**
  - **MCP archive (`scripts/pack-mcp.mjs`, `scripts/check-packages.mjs`, `bin/pubbug-mcp.mjs`, `public/mcp.tgz`):** Keep `public/mcp.tgz` lean. Only add `dissertation-inventory` or `dissertation-workspace` modules to `MCP_MODULES` if local stdio MCP tools (e.g. `check_local_dissertation_workspace`) are explicitly added to `LOCAL_TOOLS` in `bin/pubbug-mcp.mjs`; otherwise keep `public/mcp.tgz` untouched at ~140 KB and verify with `node scripts/check-packages.mjs`.
  - **Companion archive (`scripts/pack-companion.mjs`, `scripts/check-packages.mjs`, `public/companion.tgz`):**
    - Under Option A: extend `scripts/pack-companion.mjs` + `scripts/check-packages.mjs` to transpile `src/lib/dissertation-workspace/*.ts` into `package/lib/*.cjs` alongside `studio.mjs`, and regenerate `public/companion.tgz`.
    - Under Option B: leave `scripts/pack-companion.mjs` and `public/companion.tgz` completely untouched.
  - **`pubbug.org` landing & docs:** Add dissertation workspace entry point / documentation on `pubbug.org` (e.g. `/studio` dissertation mode or docs section) so `thesisworkbench.org` has a canonical destination URL.
  - **Signal registration:** Verify `NET.md` has every new `scripts/dissertation-workspace-*.test.mjs` signal wired to `inner` / `gate` triggers and every bug-class escape logged at rungs 1–4 where applicable.
- **Phase 5B — Installers, Desktop App Scripts & Thin CLI Shim (`thesis-workbench`):**
  - **`install.sh` & `install.ps1` (Decision D11):**
    - Under Option A (Studio/Companion): update both one-line installers so existing `curl .../install.sh | bash` and `irm .../install.ps1 | iex` users receive a clear migration notice and launch/install `pubbug` Companion (`npx -y https://pubbug.org/companion.tgz`) pointing at `https://pubbug.org/studio?mode=dissertation`.
    - Under Option B (PubBug CLI + local UI): stop cloning two repositories — install/update only `dnncha/pubbug`, retarget `install.sh` and `install.ps1` (`$cliPath`, `Launch-ThesisWorkbench.ps1`) to `pubbug/bin/pubbug.mjs dissertation app --port 4321`, and update the `install.ps1` HTTP readiness probe (`/api/hub/projects`) if routes changed in Phase 4.
  - **`desktop/macos/build-mac-app.sh` & `desktop/macos/ThesisWorkbenchApp.swift`:**
    - Under Option A: retire in favor of `dnncha/pubbug`'s `companion/mac/main.swift`.
    - Under Option B: update `CLI_SCRIPT` in `build-mac-app.sh` and `findWorkbenchScript()` / `proc.arguments` (`dissertation`, `app`, `--port`) / `loadWhenReady` readiness probe URL in `ThesisWorkbenchApp.swift` to match the migrated `pubbug` entrypoint and port/route.
  - **Thin CLI shim (`bin/thesis-workbench.mjs`):** Optionally publish a final `0.2.0` thin CLI shim in `thesis-workbench` that delegates `thesis-workbench <cmd>` to `pubbug dissertation <cmd>` when a migrated `pubbug` checkout/install is detected.
- **Phase 5C — Landing Page (`site/index.html`), Walkthrough Docs, Media Scripts & CI (`thesis-workbench`):**
  - **Landing page (`site/index.html` & `.github/workflows/pages.yml`, Decision D11):** Update `https://thesisworkbench.org/` either with a "Now built into PubBug" banner + updated install/launch commands pointing to `pubbug.org`, or with a clean handoff/redirect page to `pubbug.org/studio`. Keep `.github/workflows/pages.yml` publishing `_site/` + `docs/images/*.svg` cleanly without broken asset links.
  - **Documentation & walkthroughs (`README.md`, `docs/walkthrough.md`, `docs/abbott-2010-walkthrough.md`):** Add a migration notice, command mapping table (`thesis-workbench <cmd>` → `pubbug dissertation <cmd>`), and updated screenshots/links.
  - **Visual & video generation scripts (`scripts/generate-visual-docs.mjs`, `scripts/build-walkthrough-*.mjs`, `scripts/assemble-walkthrough-*.mjs`, `docs/youtube-walkthrough-script.md`, Decision D12):** Either freeze as historical v0.1 archival assets when archiving `thesis-workbench`, or regenerate SVGs/walkthroughs against the migrated `pubbug` UI once Option A/B stabilizes.
  - **Repo CI (`.github/workflows/ci.yml`):** Shrink `thesis-workbench` CI to validate the compatibility shim (if kept), `install.sh` / `build-mac-app.sh` syntax, `site/index.html` script/asset integrity, and `npm run hygiene`, while core engine/workspace CI runs in `dnncha/pubbug`.
- **Verification Gate:**
  - Full `dnncha/pubbug` release gate: `corepack pnpm validate && bash scripts/gate.sh` (including `node scripts/check-packages.mjs`, `python3 scripts/package-extension.py --check`, `python3 scripts/netcheck.py NET.md`, `node scripts/verify-registry.mjs`, `next build`, and all Playwright suites).
  - In `thesis-workbench`: `npm run check && npm run hygiene` + `tests/e2e/ui-and-tooling.test.mjs` passing (verifying `install.sh` & `build-mac-app.sh` shell syntax, launcher readiness-probe parity, and `site/index.html` inline script & asset/link integrity).
- **Rollback / Coexistence:** `thesis-workbench` v0.1.0 remains tagged and functional against `pubbug` via CLI `PubBugAdapter` if any downstream user has not switched commands yet.

---

## 4. Known Friction Points, Schema Deltas & Open Alignment Decisions

The table below lists concrete architectural and naming decisions to confirm with the `dnncha/pubbug` creator before merging Phases 1–4, along with recommended defaults that preserve backwards compatibility:

| # | Decision Topic | Current `thesis-workbench` | Current `dnncha/pubbug` | Recommended Alignment & Compatibility Path |
| :--- | :--- | :--- | :--- | :--- |
| **D1** | **Workspace manifest filename** | `thesis.yaml` | Stateless `REPLICATION-PLAN.yaml` / `DISAGREEMENTS.yaml` / JSON coverage plans | **Keep `thesis.yaml` as primary** (or accept `pubbug-workspace.yaml` with automatic fallback to `thesis.yaml` on load so existing dissertation folders and examples continue working without renaming). |
| **D2** | **Local state & cache directory** | `.thesis-workbench/` (project) & `~/.thesis-workbench/` (settings) & `~/ThesisWorkbench/projects` (Hub) | `.pubbug/` conventions | **Support dual-read, single-write:** prefer `.pubbug/workspace/` (or `.thesis-workbench/` if unchanged) when initializing new projects, but detect and use an existing `.thesis-workbench/` directory if present in `projectDir`. |
| **D3** | **CLI subcommand namespace** | `thesis-workbench <init\|status\|check\|verify-chapter\|run\|rehearse\|preflight\|apply\|submit-pubbug\|export\|import-plan\|ui\|app>` | `pubbug dissertation <inventory\|audit\|validate\|lean-audit\|pdf-links>` (note top-level `pubbug check` & `pubbug preflight` already exist for other workflows) | **Mount under `pubbug dissertation <subcmd>`** (zero collisions between the 5 stateless verbs and 11 stateful workspace verbs; `submit-pubbug` may optionally alias `handoff`), OR introduce `pubbug workspace <subcmd>` if the maintainer wants a crisp boundary between stateless document forensics and stateful project folders. |
| **D4** | **Web route & UI surface (`Studio` vs `/workbench` collision)** | Standalone `ui/index.html` served at `http://127.0.0.1:4321/` | `https://pubbug.org/workbench` is **already** the Assumption Workbench (`src/components/Workbench.tsx`); `https://pubbug.org/studio` pairs with `127.0.0.1:3976` | **Never mount under `/workbench`.** Use `/studio?mode=dissertation` (Option A) or `pubbug dissertation ui` on `127.0.0.1:4321` (Option B). Apply `AGENTS.md` plain-writing guidelines (Zinsser style) to UI labels during port. |
| **D5** | **Loopback HTTP security model** | `src/server.mjs` binds `127.0.0.1:4321` without `Host`/`Origin`/token headers | `bin/pubbug-studio.mjs` enforces `req.headers.host === host`, strict `Origin` allowlist, 6-digit `pairCode`, and `X-PubBug` / `X-PubBug-Session` tokens + strict CSP | **Mandatory upgrade to `pubbug-studio.mjs` security model:** whether Option A or Option B is chosen, all state-mutating and file-reading loopback endpoints MUST require `Host` match + same-origin `X-PubBug` token (or paired `X-PubBug-Session`). |
| **D6** | **AI Runner sandbox vs. project-file access** | `src/ai-runner.mjs` spawns CLI harnesses with `cwd: projectDir` so agents can read local `.pdf`/`.tex`/`.csv` chapters directly, plus optional Gemini API key (`0o600` settings) | `bin/pubbug-studio.mjs` spawns CLI harnesses in an empty temp dir (`mkdtemp`) with `--sandbox read-only` and `AGY_LOCKDOWN_SETTINGS` denying `read_file(*)`, `write_file(*)`, `command(*)`, `mcp(*)` | **Keep tool-free/read-only lockdown as default:** pass `scanOutboundEgress`-redacted chapter text/summaries in stdin (matching `pubbug-studio.mjs`), or require an explicit `--allow-project-read` user toggle before allowing a local CLI agent read-only access to `projectDir` (still denying `write_file(*)` and `command(*)`, since `applyBundle` handles all writes safely). |
| **D7** | **Two-Hypothesis rubric & status/classification delta** | `gates.mjs` requires `outcome.trim().length >= 6` (non-trivial) and uses statuses `open`, `fixed_in_prose`, `fixed_in_code`, `explained`, `deferred` | `dissertation-inventory.ts` (PR #162) requires `isConcreteText(..., 12)` (`>= 12` chars) and maps statuses to 4 `DisagreementClassification` values | **Harmonize minimum outcome length and classification:** keep `>= 6` chars (or raise fixture outcomes to `>= 12` chars) in `evaluateTwoHypothesisRubric` for interactive author drafts, and allow an optional explicit `classification` field on `thesis.yaml` disagreements so `external_replication` mode maps losslessly to all 4 `DisagreementClassification` values (`reproduction_bug_fixed`, `benign_rounding_or_mcse`, `ambiguous_method_underspecified`, `verified_paper_discrepancy`). |
| **D8** | **Archive size & binary fixture hygiene (`companion.tgz`, `mcp.tgz`, git tree)** | `examples/abbott-2010` is 940 KB (includes binary PNG page crops); `examples/psychometric-dissertation` is 60 KB | `public/mcp.tgz` is ~140 KB; `public/companion.tgz` is a single ~67 KB `.mjs` file; `dnncha/pubbug` actively strips binary `.jpg`/`.mp4`/`.zip` assets from git | **Do not commit binary example assets into `dnncha/pubbug`:** convert E2E dissertation fixtures to compact text/Markdown/CSV/synthetic-PDF generators (like `buildSyntheticDissertationPdf` in `scripts/cli-mcp-dissertation-wiring.test.mjs`), keeping git diff and tarball sizes minimal. |
| **D9** | **YAML parser vs. `zod` validation** | Zero-dep `src/yaml.mjs` + hand-written `normalizeManifest` / `validateManifest` | `package.json` includes `zod@^4.6.7` and `fflate@^0.8.4`, with **no** third-party YAML package | **Port `src/yaml.mjs` → `yaml.ts` directly** (adds zero npm dependencies while preserving lossless round-trip and block-chomping behavior tested by `yaml.test.mjs`), optionally pairing with `zod` schemas at MCP/API boundaries. |
| **D10** | **Node engine & TS loader constraints** | `"node": ">=22.0.0"`, pure ESM `.mjs` using `import.meta.url` in `pubbug-adapter.mjs`, `hub.mjs`, `server.mjs` | CI runs Node 22 (`ubuntu-24.04`); packaged tarballs specify `"node": ">=22.13.0"`; `scripts/load-engine.mjs` transpiles `.ts` to **CommonJS** | **Eliminate `import.meta.url` from all `src/lib/dissertation-workspace/*.ts` files** (pass paths from `bin/*.mjs`), use `import type` everywhere (`verbatimModuleSyntax`), and avoid TS `enum`/`namespace` (`erasableSyntaxOnly`). |
| **D11** | **Landing page (`thesisworkbench.org`), installers & desktop wrappers** | `site/index.html` (`pages.yml`), `install.sh`, `install.ps1`, `desktop/macos/*` clone 2 repos & launch `bin/thesis-workbench.mjs` | `pubbug.org` landing/Studio + `companion/mac/main.swift` + `npx https://pubbug.org/companion.tgz` | **Preserve existing URLs without silent breakage:** keep `install.sh`/`install.ps1` working as forwarders (Option A → Companion/Studio; Option B → single-repo `pubbug dissertation app`) and update `thesisworkbench.org` to either a PubBug-powered landing page or a clean redirect to `pubbug.org/studio`. |
| **D12** | **Walkthrough docs & demo video generation scripts** | `docs/*`, `docs/images/*.svg`, `scripts/generate-visual-docs.mjs`, `scripts/build-walkthrough-*.mjs`, `scripts/assemble-walkthrough-*.mjs` | `dnncha/pubbug` docs/guides (no large media assembly scripts in repo) | **Update text docs (`README.md`, `docs/*.md`), freeze v0.1 video scripts:** keep command tables current in docs, and archive/freeze the historical v0.1 video build scripts rather than porting them into `dnncha/pubbug`. |

---

## 5. Test Portability & Verification Strategy During Migration

### 5.1 Phase-Aligned Migration Seams (`sut-*.mjs`, `engine-contract-suite.mjs`, `workbench-driver.mjs`)

`thesis-workbench`'s 22 test files are isolated from internal file paths, subprocess invocation details, and route prefixes through phase-scoped helpers (zero direct `../../src/` or `../../bin/` imports in any test file):

1. **Phase-aligned SUT barrels (`sut-domain.mjs` → `sut-workflow.mjs` → `sut-host.mjs`):**
   - **Phase 1 (`tests/helpers/sut-domain.mjs`):** Pure domain modules only (`yaml`, `hash-graph`, `lineage`, `gates`, `preflight`, `provenance`, `pubbug-handoff`, shared constants) with **zero** static Phase 2–4 imports, so all 7 Phase 1 unit tests (`yaml`, `hash-graph`, `lineage`, `gates`, `preflight`, `provenance`, `pubbug-handoff`) run immediately in `dnncha/pubbug` via `scripts/load-engine.mjs` before any orchestrator, CLI, or Studio code exists.
   - **Phase 2 (`tests/helpers/sut-workflow.mjs`):** Adds `manifest`, `project-status`, `exporters`, `dossier`, `ai-helper`, `orchestrator`, and the engine adapter — zero Phase 3–4 host imports.
   - **Phases 3–4 (`tests/helpers/sut-host.mjs`):** Adds `hub`, `ai-runner`, `server`, `runCli`, and `CLI_INVOCATION` (`{ command, baseArgs }`).
   ```js
   // Example Phase 1 swap in sut-domain.mjs inside dnncha/pubbug
   // (Note: scripts/load-engine.mjs resolves "@/" directly to dnncha/pubbug's src/):
   import { require as tsReq } from "../../scripts/load-engine.mjs";

   export const { parseYaml, stringifyYaml } = tsReq("@/lib/dissertation-workspace/yaml");
   export const {
     computeChapterCacheKey,
     evaluateChapterStaleness,
     hashFileList,
     hashFilesCombined,
     sha256File,
   } = tsReq("@/lib/dissertation-workspace/hash-graph");
   ```
2. **Reusable Engine Contract Runner (`tests/helpers/engine-contract-suite.mjs`):**
   Exports `registerEngineContractSuite(name, createAdapter)` directly so Phase 2 can invoke it on `InProcessPubBugEngineAdapter` in 3 lines without duplicating or editing contract assertions.
3. **Behavioral HTTP Driver (`tests/helpers/workbench-driver.mjs`):**
   All 31 HTTP endpoints (`/` + 30 `/api/*` routes) are centralized in `ROUTES` (with `prefixRoutes("/workspace/api")` for Phase 4 Option A), and `DEFAULT_HEADERS` / `createWorkbenchDriver(handler, { routes, defaultHeaders })` automatically injects loopback auth/CSRF headers (`Host`, `Origin`, `X-PubBug` / `X-PubBug-Session`) across every request.

### 5.2 Four-Tier Fate Matrix Across Migration Phases

| Tier & Suite(s) | Current Files (`thesis-workbench`) | Phase 1 (Pure Lib) | Phase 2 (In-Process Adapter) | Phase 3 (Unified CLI) | Phase 4–5 (Studio/UI & Packaging) | Target Test File in `dnncha/pubbug` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier 1: `PORTABLE`**<br>(7 Phase-1 pure suites + 4 Phase-2 workflow suites) | Phase 1 (`sut-domain`): `tests/unit/{yaml,hash-graph,lineage,gates,preflight,provenance,pubbug-handoff}.test.mjs`<br>Phase 2 (`sut-workflow`): `tests/unit/{manifest,exporters,dossier,ai-helper}.test.mjs` | **All 7 Phase-1 suites MUST STAY GREEN UNCHANGED** (zero Phase 2–4 imports) | **All 11 suites MUST STAY GREEN UNCHANGED** | **MUST STAY GREEN UNCHANGED** | **MUST STAY GREEN UNCHANGED** | `scripts/dissertation-workspace-unit.test.mjs` |
| **Tier 2: `CONTRACT`**<br>(3 dual-mode invariant suites) | `tests/contracts/{engine-adapter-contract,orchestrator-lifecycle,handoff-schema-contract}.test.mjs` (backed by `engine-contract-suite.mjs`) | Runs in `thesis-workbench` against CLI `PubBugAdapter` & live `src/lib/handoff.ts` | **MUST STAY GREEN**, invoking `registerEngineContractSuite` on `InProcessPubBugEngineAdapter` alongside `FakePubBugAdapter` and verifying `decodeDraftHandoff`/`decodeStudioImport` Zod compatibility | **MUST STAY GREEN UNCHANGED** | **MUST STAY GREEN UNCHANGED** | `scripts/dissertation-workspace-contracts.test.mjs` |
| **Tier 3: `ADAPTER-SEAM`**<br>(4 boundary characterization suites) | `tests/adapters/pubbug-adapter.test.mjs`<br>`tests/adapters/hub-workspace.test.mjs`<br>`tests/adapters/hub-ingestion.test.mjs`<br>`tests/adapters/ai-runner.test.mjs` | Unchanged in `thesis-workbench` | `pubbug-adapter.test.mjs` **EVOLVES / RETIRES** into CLI offline-lock tests (`scripts/workbench-upstream-seam.test.mjs`); `hub-workspace` & `hub-ingestion` test `net-safety.ts` + `hub.ts` (with `examplesDir: null`) | Preserved | `ai-runner.test.mjs` **EVOLVES** to assert unified `pubbug-studio.mjs` / `ai-runner.ts` lockdown flags, `0o600` settings, & NDJSON streaming | `scripts/workbench-upstream-seam.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |
| **Tier 4: `STANDALONE-HOST`**<br>(4 host & E2E suites) | `tests/e2e/cli-host.test.mjs`<br>`tests/e2e/server-routes.test.mjs`<br>`tests/e2e/ui-and-tooling.test.mjs`<br>`tests/e2e/pubbug-live-seam.test.mjs` | Unchanged in `thesis-workbench` | Synthetic E2E workflow tests in `pubbug-live-seam.test.mjs` port cleanly; binary `examples/` fixture tests stay standalone per D8 | `cli-host.test.mjs` **ADAPTS** via `CLI_INVOCATION` in `sut-host.mjs` to `pubbug dissertation <subcmd>` (exit codes `0`/`1`/`2` preserved) | `server-routes.test.mjs` **ADAPTS** via `workbench-driver.mjs` (`ROUTES` + `defaultHeaders`); `ui-and-tooling.test.mjs` guards Phase 5B/5C cutover (`install.sh` & `build-mac-app.sh` syntax, `install.ps1` / `ThesisWorkbenchApp.swift` readiness-probe parity, `site/index.html` script & asset integrity) without locking marketing prose, then retires from `dnncha/pubbug` under Option A | `scripts/dissertation-workspace-cli.test.mjs` + `scripts/dissertation-workspace-server.test.mjs` |

### 5.3 Integration into `dnncha/pubbug` CI & `NET.md`

Because `dnncha/pubbug`'s `package.json` runs `node --test scripts/*.test.mjs` (top-level `scripts/` glob, non-recursive) and `python3 scripts/netcheck.py NET.md` on every push:

1. **Test placement:** Place migrated test entrypoints directly under `scripts/dissertation-workspace-*.test.mjs` (with shared test helpers in `scripts/helpers/dissertation-workspace/` so `scripts/*.test.mjs` discovers only test entrypoints).
2. **`NET.md` registration:** Every new test file and invariant guard added in Phases 1–4 MUST have a corresponding row in `NET.md`'s Signals table with an explicit wired trigger (`inner` / `ci` / `gate`) so `python3 scripts/netcheck.py NET.md` passes without unwired-signal errors.
3. **Pre-merge validation checklist for every phase PR:**
   ```sh
   corepack pnpm typecheck
   corepack pnpm check
   corepack pnpm test
   for f in bin/*.mjs; do node --check "$f"; done
   python3 scripts/netcheck.py NET.md
   node scripts/check-packages.mjs
   ```
