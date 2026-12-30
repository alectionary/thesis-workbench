# Thesis Workbench

> **Now integrated into PubBug ([dnncha/pubbug#265](https://github.com/dnncha/pubbug/pull/265))!**
> - **Browser self-review (private, no install, no DOI required):** [**pubbug.org/author-review**](https://pubbug.org/author-review) → click **Dissertation workspace**
> - **Local desktop app & CLI:** `pubbug dissertation app --open` or `pubbug dissertation check ./chapter-1.pdf` in [github.com/dnncha/pubbug](https://github.com/dnncha/pubbug)
> - **Updated Walkthrough Video:** [**Watch on YouTube (Okusipe 2026)**](https://youtu.be/XN1xW56IzL4)

Verify every chapter of your dissertation in one place. Check statistics, tables, and sample sizes automatically on your laptop, get alerted when an analysis script changes an output table, run deeper checks with your AI assistant in one click, and export a clean Verification Report.

![Thesis Workbench Chapters Board](docs/images/01-chapters.svg)

> **Guides & Walkthroughs:**
> - [**Watch the Updated Walkthrough Video (Okusipe 2026)**](https://youtu.be/XN1xW56IzL4)
> - [**Explore an Example Dissertation: Full Okusipe (2026) Walkthrough**](docs/okusipe-2026-walkthrough.md)
> - [In-Progress Draft Walkthrough](docs/walkthrough.md)
> - [Related Open-Source Projects](docs/peer-projects.md)

## Quick Install (Mac & Windows)

Requires **Node.js 22+** (free download at [nodejs.org](https://nodejs.org)). Git is optional.

**macOS (paste once in Terminal):**
```bash
curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash
```
Installs Thesis Workbench on your laptop, creates **`Thesis Workbench.app`** in `~/Applications`, and opens it automatically.

**Windows 10 / 11 (paste once in PowerShell):**
```powershell
irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex
```
Installs Thesis Workbench, creates a **`Thesis Workbench`** shortcut on your Desktop, and opens it automatically.

## What You Can Do Inside the App

Double-click **Thesis Workbench** on Mac or Windows to open the Start Screen:

1. **Drop any dissertation file** — drag in a `.pdf`, Word `.docx`, LaTeX `.tex`, or Markdown chapter to run automatic statistical, table, and sample-size checks right on your computer.
2. **Paste a public PDF link** — fetch a public dissertation PDF once and inspect it locally.
3. **Explore an Example Dissertation** — click once to walk through a real UK climate-policy dissertation (Okusipe, 2026) with reversed ANOVA and correlation checks, CSV previews, dissertation page screenshots, and side-by-side verification notes.
4. **Run with AI in one click** — connect the AI assistant already installed on your computer (Google Antigravity / Gemini, Gemini CLI, Claude Code, Codex, GrokBuild, or OpenCode) — or copy a prompt into any AI chat window — to inspect tables, draft R/Python verification scripts, investigate discrepancies, and update your report automatically.
5. **Export a Verification Report** — download a clean Markdown report, open a **Printable Certificate**, or export standard `codecheck.yml` and Replication README files for anyone reviewing your work.

## Command Line (Optional)

```bash
# Open the Start Screen in your browser
node bin/thesis-workbench.mjs app --open

# Or open the bundled example dissertation directly
node bin/thesis-workbench.mjs check --dir examples/okusipe-2026
node bin/thesis-workbench.mjs ui --dir examples/okusipe-2026 --open
```

Working directly inside a dissertation folder:

```bash
cd /path/to/your-dissertation

# 1. Discover chapters, tables, and scripts into thesis.yaml
node /path/to/thesis-workbench/bin/thesis-workbench.mjs init .

# 2. Run per-chapter checks
node /path/to/thesis-workbench/bin/thesis-workbench.mjs check

# 3. Launch the 4-tab web interface
node /path/to/thesis-workbench/bin/thesis-workbench.mjs ui

# 4. Mark a chapter verified and track its linked tables for future edits
node /path/to/thesis-workbench/bin/thesis-workbench.mjs verify-chapter ch1-intro

# 5. Export a Verification Report
node /path/to/thesis-workbench/bin/thesis-workbench.mjs export --out VERIFICATION-APPENDIX.md
```

You can also import an existing replication plan directory (`REPLICATION-PLAN.yaml` + `DISAGREEMENTS.yaml`):

```bash
node /path/to/thesis-workbench/bin/thesis-workbench.mjs import-plan /path/to/study-dir
```

## How It Works

- **[PubBug](https://github.com/dnncha/pubbug/) (Statistical Engine):** Runs automatic checks on test statistics, p-values, percentages, tables, spreadsheets, correlation matrices, and analysis scripts right on your machine.
- **Thesis Workbench (Workspace & UI):** Organizes chapters, tracks when script changes make a table outdated, connects to your AI assistant for deeper investigation, and exports clean Verification Reports.

## License

MIT — Copyright (c) 2026 alectionary
