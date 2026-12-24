# Introduction & Walkthrough: Replicating Abbott (2010) With Thesis Workbench + PubBug

**Audience:** Graduate students verifying an in-progress dissertation or thesis, and professors teaching quantitative methods, psychometrics, or replication seminars.
**Case Study:** Daniel H. Abbott (2010), *Constructing a Creative Self-Efficacy Inventory: A Mixed Methods Inquiry* (Ph.D. dissertation, University of Nebraska–Lincoln; [DigitalCommons@UNL](https://digitalcommons.unl.edu/cehsdiss/68/)).
**Runnable Workspace:** [`examples/abbott-2010`](../examples/abbott-2010) (adapted from [`alectionary/vibe-math/formalization/abbott-ctse`](https://github.com/alectionary/vibe-math/tree/master/formalization/abbott-ctse)).

---

## Part 1 — Short Introduction (2–3 Minutes for Students & Faculty)

### Why This Library Exists
When you write a psychometric dissertation—or assign students to replicate a published thesis in a graduate seminar—two problems show up immediately:

1. **Dissertations are multi-month, multi-chapter workspaces, not one-off checks.** You have Chapter 3 CFA models, Chapter 4 rival models and validity tables, an R or Mplus script, a correlation matrix, and sometimes a qualitative chapter that isn't a statistical model at all. Re-running one script can silently make a printed table stale.
2. **Unpublished drafts must stay private.** A Ph.D. candidate cannot upload an in-progress dissertation or restricted student dataset to a public web service.

**Thesis Workbench** solves both by wrapping **local PubBug** as a zero-upload forensic engine:
- **PubBug** handles the deterministic statistical and forensic checks locally (`Statcheck`, `GRIM`, `SEM/matrix` sufficient-statistics reanalysis, `MCSE` comparison, figure digitization, Lean 4 proof checks, and PDF hyperlink audits).
- **Thesis Workbench** wraps your dissertation folder in a living manifest (`thesis.yaml`), runs PubBug incrementally per chapter, caches results by SHA-256 hash, flags stale tables the moment a CSV changes, logs software/data blockers and two-hypothesis disagreements, and exports a clean **Committee / Replication Verification Appendix**.

### Why Abbott (2010) Is the Ideal Walkthrough Target
Abbott (2010) is a classic mixed-methods psychometrics dissertation:
- **Models:** 9 confirmatory factor analysis (CFA) specifications in Appendix J for Creative Thinking Self-Efficacy (**CTSE II**, 4 factors: fluency, flexibility, elaboration, originality) and Creative Performance Self-Efficacy (**CPSE II**, 3 factors: domain, field, personality), plus a general-factor restriction and 4 rival models.
- **Original software & sample:** **Mplus 5.2** with robust maximum likelihood (**MLR**); `N = 308` began the instrument and **Table 3.2** prints the `37 × 37` correlation matrix and item SDs at **`N = 296`**.
- **Qualitative phase (RQ 4):** Participant interviews—not a covariance model, so it teaches *honest scope accounting*.
- **Real methodological lessons:** It demonstrates (1) rescuing a replication via **sufficient statistics** when raw data and Mplus 5.2 aren't available, (2) distinguishing **estimator boundaries** from author errors, (3) documenting a real printed discrepancy ($\chi^2(2) = -21.803$), and (4) owning a **self-correction** when our own formula identification was wrong (`CORRECTIONS.md`).

---

## Part 2 — Step-by-Step Hands-On Walkthrough

### Step 1 — Run the Local Check & Launch the Workbench (30 Seconds)

From the root of `thesis-workbench` (with a local checkout of `alectionary/pubbug` beside it, or `PUBBUG_BIN` set):

```bash
# 1. Inspect chapter statuses, exhibit hashes, blockers, and disagreements
node bin/thesis-check.mjs status --dir examples/abbott-2010

# 2. Run local PubBug checks per chapter + cross-chapter sample-size rollup
node bin/thesis-check.mjs check --dir examples/abbott-2010

# 3. Launch the 100% local loopback UI (never uploads anything)
node bin/thesis-check.mjs ui --dir examples/abbott-2010
```

Open **`http://127.0.0.1:4321`**. Notice the blue privacy banner at the top confirming `127.0.0.1`, `allow_network: false`, and your local PubBug engine version + capability pills (`dissertation-chapter-filter`, `matrix`, `digitize`, `reanalyze`, `lean-audit`, `pdf-links`).

---

### Step 2 — Inspect the Chapter & Scope Board (Tab 1)

![Abbott 2010 Chapters Board](images/abbott-01-chapters.svg)

Look at how the entire dissertation is accounted for—not just one convenient table:
- **`ch3-cfa-models` (`VERIFIED`):** Covers all 9 Appendix J models, Table 3.2 matrix diagnostics, and Satorra–Bentler scaled chi-square difference checks.
- **`ch4-rivals-validity` (`VERIFIED`):** Covers the 5-model AIC parsimony ranking and Table 4.1 convergent validity correlations (Beghetto’s BCSE and Openness).
- **`rq4-interviews` (`READY` / out of covariance scope):** Explicitly tracked in the coverage ledger so a reader never mistakes an unrefit qualitative chapter for a replicated statistical result.

---

### Step 3 — Verify Exhibit Freshness & Compute Provenance (Tab 2)

![Abbott 2010 Staleness and Compute](images/abbott-02-staleness.svg)

Every quantitative exhibit in `thesis.yaml` is cryptographically bound to its generating CSV output:
- `Appendix J Nine-Model Comparison` → `outputs/comparison.csv`
- `Table 3.2 Matrix Diagnostics (KMO & Eigenvalues)` → `outputs/matrix_checks.csv`
- `Satorra-Bentler Scaled Difference Checks` → `outputs/satorra_printed.csv`

When all files match their pinned SHA-256 hashes, every row shows **`IN_SYNC`**. If a student edits `fit_models.R` and reruns it (`thesis-check run fit-models-r --approve`), any changed CSV automatically flips its chapter to **`STALE`** until the manuscript table is updated and re-pinned with `thesis-check verify-chapter`.

---

### Step 4 — Log Software Blockers & Sufficient-Statistics Rescues (Tab 3, Bottom)

In real psychometric replications, students often hit a wall: *"The dissertation used Mplus 5.2 on raw data we don’t have—are we stuck?"*

**Rule:** Missing raw data is not yet missing evidence. Before marking an analysis `input_unavailable`, check for **sufficient statistics**.

In Abbott (2010):
- **Table 3.2** prints the `37 × 37` correlation matrix and item SDs (`N = 296`).
- Matrix diagnostics (`outputs/matrix_checks.csv`) verify it is positive-definite ($\lambda_{\min} = 0.0851$, $\lambda_{\max} = 14.1548$) with **KMO = `0.925`** across all 37 columns (`0.935` on CTSE/CPSE items), matching the printed **`.93`**.
- Under **Blockers** (`blk-mplus-mlr-to-lavaan`), we record the explicit fallback from **Mplus 5.2 (MLR)** to **R `lavaan` 0.6.17 + `OpenMx` 2.21.11 (Wishart ML)**, document what Table 3.2 *can* and *cannot* recover, and attach a dated human decision.

---

### Step 5 — Separate What Replicates From What Disagrees (Tab 3, Top)

![Abbott 2010 Disagreements and Blockers](images/abbott-03-issues.svg)

Refitting all 9 Appendix J models from Table 3.2 yields a crystal-clear picture:

| Claim in Abbott (2010) | Printed | Refit (`lavaan` / `OpenMx`) | Verdict |
| :--- | :--- | :--- | :--- |
| Degrees of freedom (all 9 Appendix J models) | `181, 178, 179, 326, 326, 536, 311, 327, 326` | Exact match on all 9 | **Match** |
| Refined model SRMR | `.057` | `.0578` | **Close (~0.001)** |
| Parsimony ranking (5 rival models) | Revised < Implied struct < Implied ind < All < Held | Identical ordering | **Match** |
| AIC gap (revised vs. all indicators) | `235.09` | `234.12` | **Match** |
| Implied-structure unscaled $\chi^2$ (`526.884 × 1.357`) | `714.98` | `715.13` | **Match** |
| Convergent validity (BCSE / Openness with CTSE & CPSE) | `.53/.69` and `.45/.53` | `.529/.685` and `.435/.523` | **Close** |
| Refined model CFI & RMSEA | `.954` and `.046` (MLR, $c = 1.463$) | `.939` and `.072` (Wishart ML) | **Explained (Estimator Boundary)** |
| General-factor scaled difference (p. 131) | $\chi^2(2) = -21.803$ | $+7.231$ on `1 df` (documented) / $+4.023$ on `1 df` | **Open Discrepancy** |
| Initial vs. refined scaled difference (p. 130) | $\chi^2(3) = 52.457$ | `52.4568` via $(T_0 - T_1)/c_d$ vs. `74.3889` via Satorra–Bentler (2001) | **Fixed in Prose (`CORRECTIONS.md`)** |

---

### Step 6 — The Two-Hypothesis Teaching Moment (Why Every Flag Tests *Us* First)

Notice the three disagreements recorded in Tab 3—each teaches a different, essential skill for graduate students:

1. **Benign Estimator Boundary (`dis-refined-mlr-fit` → `explained`):**
   CFI drops from `.954` to `.939` and RMSEA rises from `.046` to `.072` when refitting from Table 3.2. A careless auditor would flag this as an error. Testing Hypothesis 1 (*our estimator lacks raw-data kurtosis for MLR scaling $c = 1.463$*) confirms that all 9 DFs, SRMR (`.057` vs `.0578`), and the unscaled $\chi^2$ identity (`714.98` vs `715.13`) hold—so the CFI/RMSEA gap is a **known matrix-vs-raw-data limit**, not an error in Abbott (2010).
2. **Real Printed Discrepancy Without Overclaiming (`dis-general-neg-chisq` → `open`):**
   Page 131 prints $\chi^2(2) = -21.803$ for the general-factor comparison, even though the printed model DFs are `179` and `178` (difference = `1`, not `2`), and neither scaled-difference formula gives a negative value. We document the exact arithmetic mismatch while noting honestly that **the substantive conclusion (the general factor fits worse) still holds**.
3. **Catching Our Own Mistake (`dis-satorra-formula-self-correction` → `fixed_in_prose`):**
   On page 130 ($\chi^2(3) = 52.457$), the first replication note marked it a match because $(T_0 - T_1)/c_d = (350.161 - 295.571)/1.0407 = 52.4568$. Re-checking **our own formula** against Satorra & Bentler (2001) revealed that the documented test puts the *unscaled* normal-theory difference in the numerator, $(T_0 c_0 - T_1 c_1)/c_d = 74.3889$. Logging that self-correction transparently in `CORRECTIONS.md` and `thesis.yaml` models scientific integrity for students.

---

### Step 7 — Export the Verification & Reproducibility Appendix (Tab 4)

![Abbott 2010 Defense Dossier](images/abbott-04-dossier.svg)

Click **Download `VERIFICATION-APPENDIX.md`** or run:

```bash
node bin/thesis-check.mjs export --dir examples/abbott-2010 --out VERIFICATION-APPENDIX.md
```

This outputs a committee-ready or seminar-ready appendix listing:
- Exact local PubBug version and `engineHash`
- Chapter-by-chapter status and pinned output SHA-256 digests
- All compute jobs (`9 of 9` Appendix J models)
- Every disagreement (with competing hypotheses & resolutions) and blocker decision
- Explicit **Unchecked Scope & Limitations** (raw-data MLR scaling not recoverable from Table 3.2; qualitative RQ 4 interviews not a covariance model)

---

## Classroom Adoption Guide for Professors (1-Week Replication Lab)

If you teach a graduate SEM, psychometrics, or quantitative methods seminar, you can assign this as a structured lab:

1. **Assign a dissertation or published CFA/SEM paper** with a printed correlation/covariance matrix (or let students run `thesis-check init` on their own thesis draft).
2. **Require three artifacts for full credit:**
   - `thesis.yaml` with **complete scope accounting** (including non-quantitative phases and software blockers),
   - A clean `thesis-check check` run via local PubBug (plus any R/`lavaan` refit CSVs bound in `bindings:`), and
   - `VERIFICATION-APPENDIX.md` documenting at least **two competing hypotheses** (testing the student’s own code/assumptions first!) for every numeric disagreement.
3. **Grade on epistemic calibration, not "bugs found":** A clean replication or a well-documented benign estimator boundary (like MLR vs. ML on Abbott 2010) earns full marks—just as much as catching a real typo.
