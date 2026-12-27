# Example Dissertation: Okusipe (2026) — UK Universities' Biodiversity Action Plans

This bundled Thesis Workbench workspace replicates and verifies the quantitative Chapter 4 results and Appendix 4 Excel outputs from:

> **Obafemi McArthur Okusipe (2026).** *Assessment of United Kingdom Universities’ Biodiversity Action Plans.* Doctoral dissertation, University of Surrey. DOI: [`10.15126/thesis.902434`](https://doi.org/10.15126/thesis.902434)

## What This Example Demonstrates

1. **Built-in statistical checks (no AI required):** Automatically flags reported Pearson correlation p-value discrepancies in Chapter 4 (e.g., `r(9) = .28, p = .011` when exact two-tailed `p = 0.4043`; `r(9) = -.49, p = .041` when exact `p = 0.1260`).
2. **Check our work first (`Explained` vs. `Needs review`):** Shows how checking the text first resolves a two-tailed flag on `t(10) = -1.88, p < 0.05` (p. 195 explicitly specifies a **one-tailed** t-test, where one-tailed `p = 0.0448 < 0.05`).
3. **Side-by-side dissertation page crops:** Pairs every discrepancy card with cropped paragraphs and Excel appendix tables from the original dissertation PDF (`evidence/`).
4. **Optional AI-assisted deep audit:** Demonstrates how reading Appendix screenshots and prose side-by-side uncovers two reversed ANOVA significance conclusions (`F(2, 18) = [19.92], p > 0.05` vs. Appendix 4.20 `P-value = 2.73E-05`; `F(2, 84) = [3.21], p = 0.05` vs. Appendix 4.3 `P-value = 0.0452`) and an Excel range-selection bug in Appendix 4.10 that included the **Total row** (`89`, `110`) as an 11th data point.
5. **Explicit qualitative scope transparency:** Retains the semi-structured expert interview phase (`ch5-interviews`) visibly as out-of-scope rather than silently omitting it.

## Run Locally

```bash
node bin/thesis-workbench.mjs check --dir examples/okusipe-2026
node bin/thesis-workbench.mjs ui --dir examples/okusipe-2026 --open
```
