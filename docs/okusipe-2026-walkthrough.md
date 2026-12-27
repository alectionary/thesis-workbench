# Introduction & Walkthrough: Exploring Okusipe (2026) With Thesis Workbench + PubBug

**Audience:** Graduate students verifying an in-progress dissertation or thesis, and researchers learning quantitative verification workflows.  
**Example Dissertation:** Obafemi McArthur Okusipe (2026), *Assessment of United Kingdom Universities’ Biodiversity Action Plans* (Ph.D. dissertation, University of Surrey; DOI [`10.15126/thesis.902434`](https://doi.org/10.15126/thesis.902434)).  
**Runnable Workspace:** [`examples/okusipe-2026`](../examples/okusipe-2026)  
**Video Walkthrough:** [Watch on YouTube (`youtu.be/O1ibp5zt2Bs`)](https://youtu.be/O1ibp5zt2Bs)

---

## Part 1 — Why This Walkthrough Matters

When you write a quantitative dissertation—or replicate a published thesis in a graduate seminar—small spreadsheet and reporting mistakes can quietly invert your main statistical conclusions:

1. **Spreadsheet clicks and scientific notation are easy to misread.** Misreading Excel's `2.73E-05` as `> 0.05`, rounding `p = 0.0452` up to `0.05`, or dragging a `Total` row into an Excel ANOVA range can flip a finding from significant to insignificant (or vice versa) without raising a single software error.
2. **Checking our own assumptions first matters just as much.** An automated two-tailed check flags `t(10) = -1.88, p < 0.05` on page 195—until you inspect the page screenshot and see the paragraph explicitly states *"a one tail t-test"* (`one-tailed p = 0.0448 < 0.05`), turning an apparent error into an **Explained** check.
3. **Dissertations are multi-chapter workspaces with private drafts.** Thesis Workbench runs local deterministic checks chapter by chapter, links tables to verification CSVs, tracks qualitative sections visibly as out-of-scope, and lets you optionally run deeper AI audits on page screenshots.

### Why Okusipe (2026) Is the Featured Walkthrough Target
Okusipe (2026) examines UK public universities' Biodiversity Action Plans (`N = 69` survey respondents, Chapter 4 statistical tests + Appendix 4 Microsoft Excel Analysis ToolPak printouts + Section 4.4 semi-structured expert interviews):
- **Automatic built-in catches (no AI needed):** Built-in statistical checks immediately flag impossible Pearson correlation p-values in Chapter 4 (e.g., `r(9) = .28, p = .011` vs. exact `p = 0.4043`; `r(9) = -.49, p = .041` vs. exact `p = 0.1260`).
- **Two-hypothesis calibration ("check our work first"):** Page 195's `t(10) = -1.88, p < 0.05` shows why checking the text for a one-tailed specification prevents a false positive.
- **Two reversed ANOVA conclusions:** On page 206 (`F(2, 18) = [19.92], p > 0.05` vs. Appendix 4.20 `P-value = 2.73E-05`) and page 171 (`F(2, 84) = [3.21], p = 0.05` vs. Appendix 4.3 `P-value = 0.045157`), both ANOVA conclusions are inverted in the prose.
- **Spreadsheet range bugs in Appendix 4:** Reading the Appendix 4.10 screenshot reveals Excel's Single-Factor ANOVA accidentally included the **Total row** (`89`, `110`) as an 11th data point (`Count = 11`, `Sum = 178` & `220`), inflating variance ~50× and collapsing `F` from `2.27` down to `0.1075`.
- **Qualitative phase (Section 4.4):** Semi-structured expert interviews are retained openly as out-of-scope so nothing in the thesis is silently skipped.

---

## Part 2 — Step-by-Step Hands-On Walkthrough

### Step 1 — Run the Local Check & Launch the Workbench (30 Seconds)

From the root of `thesis-workbench`:

```bash
# 1. Inspect chapter statuses, exhibit hashes, blockers, and disagreements
node bin/thesis-workbench.mjs status --dir examples/okusipe-2026

# 2. Run local checks per chapter + cross-chapter sample-size rollup
node bin/thesis-workbench.mjs check --dir examples/okusipe-2026

# 3. Launch the local web UI
node bin/thesis-workbench.mjs ui --dir examples/okusipe-2026 --open
```

---

### Step 2 — Inspect the Chapter & Scope Board (Tab 1)

![Okusipe 2026 Chapters Board](images/okusipe-01-chapters.svg)

Every section of the dissertation is accounted for visibly:
- **`ch4-bap-results` (`VERIFIED`):** Covers Chapter 4's ANOVA, Pearson correlation, one-tailed t-test, and Table 4.4 checks (`N = 69` survey respondents).
- **`app4-excel-outputs` (`VERIFIED`):** Covers Appendix 4's printed Excel Analysis ToolPak outputs (Appendices 4.3–4.20).
- **`ch5-interviews` (`READY` / out of quantitative scope):** Explicitly tracks the Section 4.4 semi-structured expert interview phase so readers see what was and was not statistically audited.

---

### Step 3 — Verify Data, Tables & Scripts (Tab 2)

![Okusipe 2026 Data and Tables](images/okusipe-02-staleness.svg)

Every verification table in `thesis.yaml` is linked to its CSV output and checked automatically for staleness:
- `Chapter 4 ANOVA Significance Audit (pp. 171, 191, 206)` → `outputs/anova_checks.csv`
- `Chapter 4 Pearson Correlation p-Value Audit (9 Pairs)` → `outputs/correlation_checks.csv`
- `Excel Range, One-Tailed t-Test & Table 4.4 Audit` → `outputs/excel_audit.csv`

Click **Preview** on any CSV to inspect exact recomputed p-values side by side without leaving the browser, or preview and re-run `scripts/verify_okusipe_checks.py` (`thesis-workbench rehearse verify-okusipe-py --dir examples/okusipe-2026 --approve`) to confirm identical results across repeat runs.

---

### Step 4 — Separate Explained Flags From Real Discrepancies (Tab 3)

![Okusipe 2026 Issues and Triage](images/okusipe-03-issues.svg)

Checking Chapter 4 against Appendix 4 produces a crystal-clear scorecard:

| Check in Okusipe (2026) | Printed in Dissertation | Recomputed / Appendix Value | Outcome |
| :--- | :--- | :--- | :--- |
| Drivers one-tailed t-test (p. 195) | `t(10) = -1.88, p < 0.05` (one tail) | Two-tailed `0.0895`; **one-tailed `0.0448`** | **Explained (One-Tailed Spec)** |
| Climate-action agreement ANOVA (p. 206 / App. 4.20) | `F(2, 18) = [19.92], p > 0.05` (*"insignificant"*) | Exact `p = 2.73 × 10⁻⁵` (**significant**) | **Needs Review (Reversed)** |
| BAP quality-score ANOVA (p. 171 / App. 4.3) | `F(2, 84) = [3.21], p = 0.05` (*"no significant difference"*) | Exact `p = 0.0452 < 0.05` (**significant**) | **Needs Review (Reversed)** |
| Biodiversity-loss correlations (p. 177) | `r(9) = .28, p = .011`; `r(9) = -.49, p = .041` (*"significant"*) | Exact `p = 0.4043`, `p = 0.1260` (**not significant**) | **Needs Review (Reversed)** |
| Motivating-factors Excel ANOVA (App. 4.10, p. 357) | `Count = 11`, `Sum = 178 & 220`, `F(1, 20) = 0.1075` | Clean `n = 10` (no Total row): `F(1, 18) = 2.27, p = 0.149` | **Needs Review (Excel Range Bug)** |

---

### Step 5 — Two-Hypothesis Discipline (Test Our Own Assumptions First)

Notice how Tab 3 pairs every card with cropped screenshots from the actual dissertation PDF (`evidence/`):
1. **Check our work first (`dis-onetail-t-explained` → `Explained`):** A default two-tailed check flags `t(10) = -1.88, p < 0.05` (`p = 0.0895`). Reading `evidence/p195_onetail_t.png` confirms the text explicitly states *"a one tail t-test"*, where `p = 0.0448 < 0.05`. Marking it **Explained** prevents a false accusation.
2. **Catch conclusion-reversing p-value errors (`dis-climate-anova-reversed`, `dis-quality-anova-reversed`, `dis-correlations-reversed` → `Needs review`):** Side-by-side crops of p. 206, p. 171, p. 177, and Appendix 4.20 prove that neither one-tailed testing nor rounding can reconcile `F(2, 18) = 19.92, p > 0.05` (exact `2.73 × 10⁻⁵`) or `r(9) = .28, p = .011` (exact `0.4043`).
3. **Catch hidden spreadsheet bugs with optional AI (`dis-excel-total-row-bug` → `Found by AI`):** Inspecting `evidence/app410_total_row.png` shows the Paired t-Test table using `Observations = 10` (`Variance = 11.88` / `7.56`) right above a Single-Factor ANOVA using `Count = 11` (`Sum = 178` & `220`, `Variance = 593.96` / `897.80`) — proving the Excel selection accidentally included the `Total` row (`89`, `110`).

---

### Step 6 — Export the Verification Report (Tab 4)

![Okusipe 2026 Verification Report](images/okusipe-04-dossier.svg)

Click **Printable Certificate** or **Download `VERIFICATION-APPENDIX.md`** (or run `node bin/thesis-workbench.mjs export --dir examples/okusipe-2026 --out VERIFICATION-APPENDIX.md`) to export a complete, auditable summary of every chapter, linked table, script run, disagreement, and out-of-scope qualitative section.
