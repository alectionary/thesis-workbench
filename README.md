# Thesis Workbench (`thesis-check`)

A local-first dissertation verification and replication workbench that wraps **local PubBug** as its deterministic forensic engine.

Instead of duplicating statistical or forensic detectors—or pushing multi-week thesis state into PubBug’s stateless web app—`thesis-workbench` owns the living dissertation workspace (`thesis.yaml`, per-chapter hash caching, exhibit-to-output staleness tracking, approved compute jobs, two-hypothesis disagreement & blocker triage, and a 4-tab local UI) and delegates all math, statistical, table, spreadsheet, figure, matrix, Lean, and PDF-link checks to local PubBug.

![Thesis Workbench Chapters Board](docs/images/01-chapters.svg)

> **Visual Guides, Walkthroughs & Ecosystem:**
> - [**Abbott (2010) Psychometrics Dissertation: Intro & Full Walkthrough (Grad Students & Professors)**](docs/abbott-2010-walkthrough.md)
> - [In-Progress Draft Visual Walkthrough (Synthetic Psychometric Demo)](docs/walkthrough.md)
> - [YouTube Walkthrough Storyboard & Shot List](docs/youtube-walkthrough-script.md)
> - [MIT-Licensed Peer Projects](docs/peer-projects.md)

## Privacy Guarantee

Unpublished dissertations never leave your machine. `thesis-workbench` runs exclusively against a **local PubBug CLI** (`PUBBUG_BIN` or sibling checkout) with remote endpoints stripped (`allow_network: false`), and its local web UI binds strictly to `127.0.0.1`.

## One-Line Install (Mac & Windows — Zero AI Subscription Needed)

> **No Gemini, Claude, or ChatGPT subscription required (`$0`, 100% local & offline).**
> Prerequisite: **Node.js 22+** (free installer at [nodejs.org](https://nodejs.org)). Git is optional.

**macOS (paste once in Terminal):**
```bash
curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash
```
Installs `pubbug` and `thesis-workbench` locally, builds a double-clickable **`Thesis Workbench.app`** in `~/Applications`, and launches it automatically.

**Windows 10 / 11 (paste once in PowerShell):**
```powershell
irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex
```
Installs both tools locally, creates a double-clickable **`Thesis Workbench`** Desktop shortcut (standalone Edge desktop window, no black terminal box), and launches it automatically.

### What Happens Next (Zero Command Line After Install)

Double-click **`Thesis Workbench`** on Mac or Windows to open the **Start Hub**, where you can:
1. **Drag & drop any dissertation PDF** (or Word `.docx` / LaTeX `.tex` / Markdown chapter) straight from Finder or Windows File Explorer for instant offline statistical & arithmetic checks.
2. **Paste a public dissertation URL** (e.g., `https://digitalcommons.unl.edu/cehsdiss/68/` for Abbott 2010) to download the public PDF locally once and check it offline.
3. **Open the bundled Abbott (2010) walkthrough** in one click to explore a complete 9-model R `lavaan` refit with inline CSV previews, embedded dissertation page crops, and Two-Hypothesis triage.

> **Optional Tier 2 (Guided Gemini / Claude / ChatGPT Helper — Zero API Keys, Auto-Updates Report):** Automatic PDF statistical & staleness checks require **$0 and zero AI subscriptions**. When you want help transcribing a printed table, writing an R `lavaan` refit script, or testing Hypothesis 1 on a disagreement, click **Ask Gemini / AI Helper** inside the app:
> 1. **Copy Prompt & Open Gemini** (pre-filled with summary numbers only, IRB privacy notice, and the `THESIS_WORKBENCH_BUNDLE_V1` auto-update schema).
> 2. **Paste Gemini's reply back** and click **Apply & Auto-Update Report** — saves files safely, updates triage cards, re-runs offline PubBug checks, and refreshes `VERIFICATION-APPENDIX.md` automatically (or for local CLI agents like Antigravity / Gemini CLI / Claude Code / Codex, runs `thesis-check apply <bundle.json>` per [`.agents/skills/dissertation-check/SKILL.md`](.agents/skills/dissertation-check/SKILL.md)).

## CLI Usage (Optional — Mac Terminal & Windows PowerShell)

```bash
# Open the visual Start Hub (drag & drop PDF / paste URL)
node bin/thesis-check.mjs app --open

# Or jump directly into the bundled Abbott (2010) walkthrough
node bin/thesis-check.mjs check --dir examples/abbott-2010
node bin/thesis-check.mjs ui --dir examples/abbott-2010 --open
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
