# Thesis Workbench (`thesis-check`)

A local-first dissertation verification and replication workbench that wraps **local PubBug** as its deterministic forensic engine.

Instead of duplicating statistical or forensic detectors—or pushing multi-week thesis state into PubBug’s stateless web app—`thesis-workbench` owns the living dissertation workspace (`thesis.yaml`, per-chapter hash caching, exhibit-to-output staleness tracking, approved compute jobs, two-hypothesis disagreement & blocker triage, and a 4-tab local UI) and delegates all math, statistical, table, spreadsheet, figure, matrix, Lean, and PDF-link checks to local PubBug.

![Thesis Workbench Chapters Board](docs/images/01-chapters.svg)

> **Visual Guides & Walkthroughs:**
> - [**Abbott (2010) Psychometrics Dissertation: Intro & Full Walkthrough (Grad Students & Professors)**](docs/abbott-2010-walkthrough.md)
> - [In-Progress Draft Visual Walkthrough (Synthetic Psychometric Demo)](docs/walkthrough.md)
> - [YouTube Walkthrough Storyboard & Shot List](docs/youtube-walkthrough-script.md)

## Privacy Guarantee

Unpublished dissertations never leave your machine. `thesis-workbench` runs exclusively against a **local PubBug CLI** (`PUBBUG_BIN` or sibling checkout) with remote endpoints stripped (`allow_network: false`), and its local web UI binds strictly to `127.0.0.1`.

## Requirements (macOS, Windows, and Linux)

- **Node.js 22+** (free installer at [nodejs.org](https://nodejs.org) — zero external npm packages required for Thesis Workbench)
- A local copy of **PubBug** (`alectionary/pubbug` `main` or `dnncha/pubbug`) placed in the **same parent folder** as `thesis-workbench` (auto-discovered on macOS, Windows, and Linux without setting environment variables; or point explicitly with `--pubbug /path/to/pubbug/bin/pubbug.mjs`)

## Step-by-Step Start (Identical on Mac Terminal & Windows PowerShell)

1. **Download both folders side-by-side** (e.g., inside `Documents/dissertation-check/`):

```bash
git clone https://github.com/alectionary/pubbug.git
git clone https://github.com/alectionary/thesis-workbench.git
cd thesis-workbench
```

2. **Try the real Abbott (2010) psychometrics dissertation walkthrough** (works identically in macOS Terminal and Windows PowerShell):

```bash
node bin/thesis-check.mjs check --dir examples/abbott-2010
node bin/thesis-check.mjs ui --dir examples/abbott-2010 --open
```

Your browser opens `http://127.0.0.1:4321` locally (nothing is uploaded). You can click through:
- **Tab 1 — Chapters:** See every phase (`ch3-cfa-models`, `ch4-rivals-validity`, and out-of-scope `rq4-interviews`), click **Check Chapter**, or click **Preview Source** to read the chapter text inline.
- **Tab 2 — Staleness & Compute:** Inspect exhibit SHA-256 fingerprints, see the declared R refit job (`9 of 9` CFA models), and click **Preview Table** on `outputs/comparison.csv` or `outputs/satorra_printed.csv` to view the exact numbers right inside the browser.
- **Tab 3 — Issues, Disagreements & Blockers:** Inspect PubBug flags alongside **Two-Hypothesis Triage cards** (with tested outcomes, recorded verdicts, and click-to-zoom cropped pages from Abbott 2010 pp. 130–131 and Table 3.2).
- **Tab 4 — Defense Dossier:** Preview, copy, or download `VERIFICATION-APPENDIX.md`.

Or try the bundled synthetic in-progress draft (`examples/psychometric-dissertation`) with intentional Statcheck, percentage, and stale-table issues:

```bash
node bin/thesis-check.mjs check --dir examples/psychometric-dissertation
node bin/thesis-check.mjs ui --dir examples/psychometric-dissertation --open
```

## Quickstart on Your Own Dissertation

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

- **PubBug (Engine):** Stateless deterministic detectors (`version --json`, `dissertation inventory`, `dissertation audit --chapters`, `dissertation validate`, `verify --ci`, `digitize`, `matrix`, `reanalyze`, `revision`, `lean-audit`, `pdf-links`).
- **Thesis Workbench (Orchestrator + UI):** Living `thesis.yaml` manifest, content-addressed per-chapter caching keyed by `(chapter_hashes, pubbug_engine_hash)`, exhibit-to-output staleness binding, cross-chapter sample-size (`N`) rollup, approved compute jobs, disagreement/blocker ledger, local UI, and Committee Dossier export.

## License

MIT — Copyright (c) 2026 alectionary
