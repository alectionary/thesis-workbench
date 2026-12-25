# Thesis Workbench (`thesis-workbench`)

A local-first dissertation verification and replication workbench that wraps **local PubBug** as its deterministic forensic engine.

Instead of duplicating statistical or forensic detectors—or pushing multi-week thesis state into PubBug’s stateless web app—`thesis-workbench` owns the living dissertation workspace (`thesis.yaml`, per-chapter hash caching, exhibit-to-output staleness tracking, approved compute jobs, two-hypothesis disagreement & blocker triage, and a 4-tab local UI) and delegates all math, statistical, table, spreadsheet, figure, matrix, Lean, and PDF-link checks to local PubBug.

![Thesis Workbench Chapters Board](docs/images/01-chapters.svg)

> **Visual Guides, Walkthroughs & Ecosystem:**
> - [**Explore an Example Dissertation: Full Psychometrics Walkthrough**](docs/abbott-2010-walkthrough.md)
> - [In-Progress Draft Visual Walkthrough (Synthetic Psychometric Demo)](docs/walkthrough.md)
> - [YouTube Walkthrough Storyboard & Shot List](docs/youtube-walkthrough-script.md)
> - [MIT-Licensed Peer Projects](docs/peer-projects.md)

## Local-First Privacy Model

Core deterministic checks (`Check All` / `thesis-workbench check`) run locally against a **local PubBug CLI** (`PUBBUG_BIN` or sibling checkout) with remote endpoints stripped (`allow_network: false`), and the web UI binds strictly to `127.0.0.1`. External providers are only contacted if you explicitly opt into **Run with AI**.

## One-Line Install (Mac & Windows — Zero AI Subscription Needed)

> **No Gemini, Claude, or ChatGPT subscription required for core checks (`$0`, runs locally and offline).**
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
2. **Paste a public dissertation URL** (for example, a direct arXiv or open-repository PDF link) to download the public PDF locally once and check it offline.
3. **Click "Explore an Example Dissertation"** in one click to walk through a complete 9-model R `lavaan` refit with inline CSV previews, embedded dissertation page crops, and Two-Hypothesis triage.

> **Optional Local AI Analysis (Zero API Keys Required):** Automatic PDF statistical & staleness checks require **$0 and zero AI subscriptions**. When you want help transcribing a printed table, writing an R or Python refit script, or testing Hypothesis 1 on a disagreement, click **Run with AI** inside the app:
> 1. Pick your locally installed AI harness (Google Antigravity / Gemini, Gemini CLI, Claude Code, Codex, GrokBuild, or OpenCode) — or click **Copy Prompt for Your Open AI Client** to auto-sync back from `.thesis-workbench/inbox/`.
> 2. Thesis Workbench applies updates safely, runs offline PubBug checks, refreshes the pages, and updates `VERIFICATION-APPENDIX.md` automatically (or via `thesis-workbench apply <bundle.json>` per [`.agents/skills/dissertation-check/SKILL.md`](.agents/skills/dissertation-check/SKILL.md)).

## CLI Usage (Optional — Mac Terminal & Windows PowerShell)

```bash
# Open the visual Start Hub (drag & drop PDF / paste URL)
node bin/thesis-workbench.mjs app --open

# Or jump directly into the bundled example dissertation
node bin/thesis-workbench.mjs check --dir examples/abbott-2010
node bin/thesis-workbench.mjs ui --dir examples/abbott-2010 --open
```

## Quickstart on Your Own Dissertation

```bash
cd /path/to/your-dissertation

# 1. Auto-discover chapters, root document, and supplements into thesis.yaml
node /path/to/thesis-workbench/bin/thesis-workbench.mjs init .

# 2. Run incremental per-chapter checks via local PubBug + cross-chapter rollup
node /path/to/thesis-workbench/bin/thesis-workbench.mjs check

# 3. Launch the local 4-tab web UI (Chapters, Data & Tables, Issues & Triage, Verification Report)
node /path/to/thesis-workbench/bin/thesis-workbench.mjs ui

# 4. Mark a clean chapter verified & pin its exhibit output SHA-256 hashes
node /path/to/thesis-workbench/bin/thesis-workbench.mjs verify-chapter ch1-intro

# 5. Export a shareable verification report
node /path/to/thesis-workbench/bin/thesis-workbench.mjs export --out VERIFICATION-APPENDIX.md
```

## Importing an Existing Replication Plan

Import a directory containing `REPLICATION-PLAN.yaml` + `DISAGREEMENTS.yaml` into `thesis.yaml` (`mode: external_replication`):

```bash
node /path/to/thesis-workbench/bin/thesis-workbench.mjs import-plan /path/to/study-dir
```

## Architecture Split

- **PubBug (Engine):** Stateless deterministic detectors (`version --json`, `dissertation inventory`, `dissertation audit --chapters`, `dissertation validate`, `verify --ci`, `digitize`, `matrix`, `reanalyze`, `revision`, `lean-audit`, `pdf-links`).
- **Thesis Workbench (Orchestrator + UI):** Living `thesis.yaml` manifest, content-addressed per-chapter caching keyed by `(chapter_hashes, pubbug_engine_hash)`, exhibit-to-output staleness binding, cross-chapter sample-size (`N`) rollup, approved compute jobs, disagreement/blocker ledger, local UI, and Verification Report / CODECHECK / SSDE exports.

## License

MIT — Copyright (c) 2026 alectionary
