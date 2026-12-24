# YouTube Video Walkthrough Script: Replicating & Verifying a Psychometric Dissertation

**Target audience:** Graduate students preparing a thesis/dissertation defense, methods professors teaching quantitative replication seminars, and peer reviewers.
**Target length:** 8–10 minutes
**Demo workspace:** `examples/psychometric-dissertation` (zero R/Mplus setup required for viewers to follow along)

---

## Shot 1 — The Hook (0:00–1:00)
- **Visual:** Split screen — a 200-page LaTeX/PDF psychometric dissertation on the left, `thesis-workbench` Chapter Board (`http://127.0.0.1:4321`) on the right.
- **Talking points:**
  - Every quant grad student knows the dread of rerunning an Mplus or R simulation the night before sending Chapter 3 to their committee—and wondering if one table or `p`-value in the prose is now out of date.
  - And if you’re a professor teaching a replication seminar, students need a structured way to check a whole dissertation—not just one convenient table—without leaking unpublished drafts to the cloud.
  - Today we’ll walk through **Thesis Workbench**, a 100% local wrapper built on top of **PubBug**’s deterministic forensic engine.

## Shot 2 — One-Command Setup & Privacy Boundary (1:00–2:15)
- **Visual:** Terminal running:
  ```bash
  node bin/thesis-check.mjs init examples/psychometric-dissertation
  node bin/thesis-check.mjs check --dir examples/psychometric-dissertation
  node bin/thesis-check.mjs ui --dir examples/psychometric-dissertation
  ```
- **Highlight on screen:** The blue **100% Local Verification Boundary** bar (`127.0.0.1`, `allow_network: false`) and the PubBug capability pills (`dissertation-chapter-filter`, `matrix`, `digitize`, `lean-audit`, `pdf-links`).
- **Talking points:**
  - Notice `Chapter 4: Discussion` is marked `planned`—you can start verifying Chapters 1–3 *while you’re still writing* Chapter 4.
  - Nothing leaves your laptop. All checks run locally through PubBug’s CLI and cache results per chapter by SHA-256 hash.

## Shot 3 — Reading the Chapter Board (2:15–3:45)
- **Visual:** Tab 1 (**Chapters**) — zoom in on the KPI strip and Chapter 2 vs Chapter 3 cards.
- **Talking points:**
  - Chapter 1 and Chapter 2 are clean and verified. Notice the chips on Chapter 2: PubBug automatically indexed **Table 2.1**, **2 PRNG seeds** (`set.seed(2024)` / `SEED = 2024`), and verified the `206 of 412 (50.0%)` calibration/validation split.
  - Chapter 3 immediately lights up red: **2 deterministic flags**, **1 stale exhibit**, and **1 cross-chapter sample-size alert**.

## Shot 4 — Catching Stale Tables Before Your Committee Does (3:45–5:15)
- **Visual:** Tab 2 (**Staleness & Compute**) — show `Table 3.2` flagged **`STALE`** because `outputs/sim_fit_summary.csv` has a newer SHA-256 than the pinned hash, plus the `sim-grid` job (`24 of 24` conditions).
- **Talking points:**
  - Why is `Table 3.2` stale? Because the simulation CSV changed after the table was pasted into LaTeX.
  - Show how `thesis-check run sim-grid --approve` runs declared scripts only when you explicitly approve them, and automatically marks any chapter bound to its outputs as `stale`.

## Shot 5 — Two-Hypothesis Triage & Software Blockers (5:15–7:30)
- **Visual:** Tab 3 (**Issues, Disagreements & Blockers**).
  1. Point to the 3 live catches on Chapter 3:
     - `statcheck`: `t(38) = 4.20, p = 0.45` (p-value contradiction)
     - `percent`: `17 of 50 (42.0%)` (should be `34.0%`)
     - `cross_chapter_sample_drift`: Chapter 3 reports `N = 398` vs expected `N = 412` from Methods
  2. Click **Triage** on the `statcheck` row to show the pre-filled **Two-Hypothesis Disagreement Form** (*Hypothesis 1: check/model assumption* vs *Hypothesis 2: prose/table typo*).
  3. Scroll to **Software / Data Blockers** showing `Mplus 8.10 → R lavaan 0.6-19` with `sufficient_statistics: found: true` (`Table 2.1` means, SDs, correlations, and `N = 412`).
- **Talking points:**
  - A flag is the *start* of an investigation, never an accusation. We always test whether our own check or a legitimate model detail explains it before calling it a typo.
  - And when a class paper uses proprietary software like Mplus, you don’t silently switch to `lavaan`—you log the blocker, check whether published sufficient statistics reproduce the model exactly, and record your decision transparently.

## Shot 6 — Pinning a Chapter & Exporting the Defense Appendix (7:30–9:00)
- **Visual:** Click **Mark Verified & Pin** on Chapter 3 (after showing what happens once fixed), switch to Tab 4 (**Defense Dossier**), and click **Download `VERIFICATION-APPENDIX.md`**.
- **Talking points:**
  - Every committee member or journal referee gets a single, plain-English reproducibility appendix: exact PubBug engine version + hash, chapter coverage, pinned output SHA-256s, resolved disagreements, and an explicit **Unchecked Scope & Limitations** section (including `ch4-discussion` still being planned).
  - For external replications of *published* dissertations, mention `thesis-check import-vibemath <study-dir>` to bring in a full `REPLICATION-PLAN.yaml` + `DISAGREEMENTS.yaml` in `external_replication` mode.

## Shot 7 — Outro & Call to Action (9:00–9:30)
- **Visual:** GitHub repos `alectionary/thesis-workbench` and `alectionary/pubbug` (MIT licensed).
- **Talking points:** Clone the repo, run the 30-second psychometric demo on your own laptop, and drop links to class-paper replication examples in the comments.
