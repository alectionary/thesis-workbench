# Visual Walkthrough: Checking a Psychometric Dissertation or Class Paper

This guide walks a graduate student or professor step by step through verifying an in-progress psychometric dissertation (or replicating a published thesis/paper) using **Thesis Workbench** powered by **local PubBug**.

> **Privacy first:** Everything runs on your own machine (`127.0.0.1`). Unpublished chapters, spreadsheets, datasets, and scripts are **never** uploaded to `pubbug.org`.

---

## How It Works (Architecture at a Glance)

```mermaid
flowchart LR
    A["Your Dissertation Folder<br/>(.tex / .docx / .pdf / .qmd + R / Mplus / CSV)"] --> B["Thesis Workbench<br/>(thesis.yaml + local 127.0.0.1 UI)"]
    B -->|"Per-chapter JSON calls<br/>(offline, cached by SHA-256)"| C["Local PubBug Engine<br/>(Statcheck · GRIM · SEM · Matrix · Digitize · Lean · PDF Links)"]
    C --> B
    B --> D["1. Chapter Readiness Board"]
    B --> E["2. Exhibit Freshness &amp; Compute Jobs"]
    B --> F["3. Two-Hypothesis Disagreement &amp; Blocker Log"]
    B --> G["4. Committee Verification Appendix (.md)"]
```

---

## Try the Built-In Psychometric Demo in 30 Seconds

The repository includes a realistic synthetic psychometric dissertation in [`examples/psychometric-dissertation`](../examples/psychometric-dissertation):
- **Chapter 1 (`ch1-introduction.tex`):** Research questions, hypotheses, and clean pilot proportions.
- **Chapter 2 (`ch2-methods.tex`):** `N = 412` calibration/validation split, `set.seed(2024)` / Mplus `SEED = 2024`, and `Table 2.1` sufficient statistics (means, SDs, correlations).
- **Chapter 3 (`ch3-simulation.tex`):** 24-condition Monte Carlo invariance simulation, `Table 3.2` bound to `outputs/sim_fit_summary.csv`, plus intentional errors for teaching: a Statcheck mismatch (`t(38) = 4.20, p = 0.45`), a percentage slip (`17 of 50 (42.0%)`), cross-chapter sample drift (`N = 398` vs `N = 412`), and a stale exhibit hash.
- **Chapter 4 (`ch4-discussion.tex`):** Marked `planned` so you can see how incomplete chapters never block checking earlier chapters.

Launch the workbench on the demo:

```bash
node bin/thesis-check.mjs check --dir examples/psychometric-dissertation
node bin/thesis-check.mjs ui --dir examples/psychometric-dissertation
```

Then open `http://127.0.0.1:4321` in your browser.

---

## Step 1 — Chapters & Deterministic Readiness Board

![Chapters Board](images/01-chapters.svg)

- Every chapter gets a clear status pill: **`VERIFIED`**, **`STALE`**, **`DRAFTING`**, or **`PLANNED`**.
- Each card surfaces what local PubBug indexed automatically: **Flags**, **Consistent checks**, **Stale exhibits**, **Exhibits (Tables/Figures)**, **Formal Statements/Hypotheses**, and **PRNG Seeds** (`set.seed(...)`, `SEED = ...`).
- Click **Check Chapter** to re-audit just one chapter (cached by content hash + PubBug `engineHash`), or **Mark Verified & Pin** once you have resolved flags and want to freeze the chapter’s exhibit hashes.

---

## Step 2 — Exhibit Freshness & Compute Jobs

![Staleness and Compute Tab](images/02-staleness.svg)

- **Exhibit-to-Output Bindings:** Every table or figure linked to a CSV/output file in `thesis.yaml` is hashed. If you rerun an R/Mplus/Python script and `outputs/sim_fit_summary.csv` changes, `Table 3.2` immediately flips to **`STALE`** before you accidentally submit outdated numbers to your committee.
- **Declared Compute Jobs:** Tracks simulation grid completeness (`24 of 24`) and requires explicit `--approve` from your terminal (`thesis-check run sim-grid --approve`) so untrusted or expensive scripts are never run silently.

---

## Step 3 — Triage Flags, Disagreements & Software Blockers

![Issues, Disagreements, and Blockers Tab](images/03-issues.svg)

- **Deterministic PubBug Findings & Cross-Chapter Alerts:** Shows every arithmetic, Statcheck, GRIM, spreadsheet, and cross-chapter `N`-drift alert with its exact excerpt.
- **One-Click Two-Hypothesis Triage:** Click **Triage** on any finding to open the structured disagreement form pre-filled with two competing hypotheses:
  1. *Could our check/script assumption explain it?* (rounding, one-tailed test, subset `N`, missingness weights)
  2. *Is it a draft prose/table slip or stale paste?*
- **Software & Data Blockers:** Log real-world psychometric constraints (e.g., *Mplus 8.10 → R `lavaan` fallback*, noting whether published sufficient statistics in `Table 2.1` permit exact ML refitting) with a dated human decision right in the browser.

---

## Step 4 — Export the Committee & Defense Verification Appendix

![Defense Dossier Tab](images/04-dossier.svg)

- Click **Copy Markdown** or **Download `VERIFICATION-APPENDIX.md`** (or run `thesis-check export`) to produce a transparent appendix for your advisor, committee, or replication reviewer.
- Records exact PubBug version and `engineHash`, chapter-by-chapter coverage, pinned exhibit SHA-256 digests, resolved/open disagreements, blocker decisions, and a mandatory **Explicit Unchecked Scope & Limitations** section.
