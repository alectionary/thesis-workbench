# Thesis Workbench (`thesis-check`)

A local-first dissertation verification and replication workbench that wraps **local PubBug** as its deterministic forensic engine.

Instead of duplicating statistical or forensic detectors—or pushing multi-week thesis state into PubBug’s stateless web app—`thesis-workbench` owns the living dissertation workspace (`thesis.yaml`, per-chapter hash caching, exhibit-to-output staleness tracking, resumable compute jobs, two-hypothesis disagreement triage, and a 4-tab local UI) and delegates all math, statistical, table, spreadsheet, figure, Lean, and PDF-link checks to local PubBug.

## Privacy Guarantee

Unpublished dissertations never leave your machine. `thesis-workbench` runs exclusively against a **local PubBug CLI** (`PUBBUG_BIN` or sibling checkout) with remote endpoints stripped (`allow_network: false`), and its local web UI binds strictly to `127.0.0.1`.

## Requirements

- **Node.js 22+** (zero external runtime dependencies)
- A local **PubBug** checkout (e.g., `alectionary-pubbug` / `dnncha/pubbug`), discovered automatically if placed beside this repo or via `PUBBUG_BIN=/path/to/pubbug/bin/pubbug.mjs`

## Quickstart

```bash
cd /path/to/your-dissertation

# 1. Auto-discover chapters, root document, and supplements into thesis.yaml
node /path/to/thesis-workbench/bin/thesis-check.mjs init .

# 2. Run incremental per-chapter checks via local PubBug + cross-chapter rollup
node /path/to/thesis-workbench/bin/thesis-check.mjs check

# 3. Launch the 100% local 4-tab web UI (Chapters, Staleness, Issues, Defense Dossier)
node /path/to/thesis-workbench/bin/thesis-check.mjs ui

# 4. Mark a clean chapter verified & pin its exhibit output SHA-256 hashes
node /path/to/thesis-workbench/bin/thesis-check.mjs verify-chapter ch1-intro

# 5. Export a committee / defense verification appendix
node /path/to/thesis-workbench/bin/thesis-check.mjs export --out VERIFICATION-APPENDIX.md
```

## Working With `vibe-math` External Replications

Import an existing `vibe-math` `REPLICATION-PLAN.yaml` + `DISAGREEMENTS.yaml` study into `thesis.yaml` (`mode: external_replication`):

```bash
node /path/to/thesis-workbench/bin/thesis-check.mjs import-vibemath /path/to/study-dir
```

## Architecture Split

- **PubBug (Engine):** Stateless deterministic detectors (`version --json`, `dissertation inventory`, `dissertation audit --chapters`, `dissertation validate`, `verify --ci`, `digitize`, `reanalyze`, `revision`, `lean-audit`, `pdf-links`).
- **Thesis Workbench (Orchestrator + UI):** Living `thesis.yaml` manifest, content-addressed per-chapter caching keyed by `(chapter_hashes, pubbug_engine_hash)`, exhibit-to-output staleness binding, cross-chapter sample-size (`N`) rollup, approved compute jobs, disagreement/blocker ledger, local UI, and Committee Dossier export.

## License

MIT — Copyright (c) 2026 alectionary
