# Dissertation Verification & Reproducibility Appendix

- **Title:** Okusipe (2026) — Assessment of UK Universities' Biodiversity Action Plans (Surrey)
- **Author:** Obafemi McArthur Okusipe (2026)
- **Workflow Mode:** `external_replication`
- **Generated At:** 2026-12-27T00:45:53.263Z
- **Verification Engine:** PubBug 0.1.0 (`engine d7cdc188711278b0`)
- **Deterministic Engine Boundary:** Core PubBug checks run locally (`allow_network: false`); files are only sent externally if you opt into AI assistance.

## 1. Chapter Readiness Summary

Verified: **2/3** | Stale: **0** | Drafting/Ready: **1** | Planned: **0** | Open Disagreements: **4**

| Chapter | Status | Sources | Deterministic Flags | Stale Exhibits | Open Disagreements |
| --- | --- | --- | ---: | ---: | ---: |
| Chapter 4: UK Universities' Biodiversity Action Plans Results (`ch4-bap-results`) | `verified` | `chapters/ch4-bap-results.md` | 8 | 0 | 3 |
| Appendix 4: Excel Analysis ToolPak Tables (4.3–4.20) (`app4-excel-outputs`) | `verified` | `chapters/app4-excel-outputs.md` | 0 | 0 | 1 |
| Section 4.4: Semi-Structured Expert Interviews (Out of Scope) (`ch5-interviews`) | `ready` | `chapters/ch5-interviews.md` | 0 | 0 | 0 |

## 2. Exhibit Freshness & Provenance Bindings

| Chapter | Exhibit | State | Output Files | Pinned SHA-256 |
| --- | --- | --- | --- | --- |
| `ch4-bap-results` | Chapter 4 ANOVA Significance Audit (pp. 171, 191, 206) | `in_sync` | `outputs/anova_checks.csv` | `4897dc9a9984` |
| `ch4-bap-results` | Chapter 4 Pearson Correlation p-Value Audit (9 Pairs) | `in_sync` | `outputs/correlation_checks.csv` | `2e5e128bf9bc` |
| `ch4-bap-results` | Excel Range, One-Tailed t-Test & Table 4.4 Audit | `in_sync` | `outputs/excel_audit.csv` | `2700e7da420f` |
| `app4-excel-outputs` | Appendix 4.10 & 4.20 Excel Output Reproduction | `in_sync` | `outputs/excel_audit.csv` | `2700e7da420f` |

## 3. Deterministic PubBug Findings & Cross-Chapter Alerts

- **[CRITICAL] `chapter-4` (statcheck)** — Statcheck decision error: `t(10) = -2.05, p < 0.05`
- **[CRITICAL] `chapter-4` (statcheck)** — Statcheck decision error: `t(10) = -1.88, p < 0.05`
- **[CRITICAL] `chapter-4` (statcheck)** — Statcheck decision error: `r(9) = .28, p = .011`
- **[CRITICAL] `chapter-4` (statcheck)** — Statcheck decision error: `r(9) = -.49, p = .041`
- **[HIGH] `chapter-4` (statcheck)** — Statcheck p-value mismatch: `r(9) = -.63, p = .045`
- **[HIGH] `chapter-4` (statcheck)** — Statcheck p-value mismatch: `r(9) = .47, p = .05`
- **[HIGH] `chapter-4` (statcheck)** — Statcheck p-value mismatch: `r(9) = .55, p = .05`
- **[CRITICAL] `chapter-4` (statcheck)** — Statcheck decision error: `r(4) = 0.07, p < .05`
- **[HIGH] `ch4-bap-results` (workbench:staleness)** — Stale exhibit (Chapter 4 ANOVA Significance Audit (pp. 171, 191, 206)): `Output changed since last pin: outputs/anova_checks.csv`
- **[HIGH] `ch4-bap-results` (workbench:staleness)** — Stale exhibit (Chapter 4 Pearson Correlation p-Value Audit (9 Pairs)): `Output changed since last pin: outputs/correlation_checks.csv`
- **[HIGH] `ch4-bap-results` (workbench:staleness)** — Stale exhibit (Excel Range, One-Tailed t-Test & Table 4.4 Audit): `Output changed since last pin: outputs/excel_audit.csv`
- **[HIGH] `app4-excel-outputs` (workbench:staleness)** — Stale exhibit (Appendix 4.10 & 4.20 Excel Output Reproduction): `Output changed since last pin: outputs/excel_audit.csv`

## 4. Compute & Reproduction Jobs

| Job | Chapter | Design Coverage | Last Exit | Determinism (2x) | Last Run |
| --- | --- | --- | --- | --- | --- |
| `verify-okusipe-py` | `ch4-bap-results` | 15 of 15 | 0 | deterministic | 2026-12-27T00:45:52.486Z |

## 5. Disagreements & Blocker Decisions

- **Disagreement `dis-onetail-t-explained` (`ch4-bap-results`, Pre- vs. post-2024 drivers one-tailed t-test (Chapter 4, p. 195)) — `explained`**: reported `One-tail t-test: t(10) = -1.88, p < 0.05 (statistically significant)` vs computed `Two-tailed p = 0.0895 (> 0.05); one-tailed p = 0.0448 (< 0.05)`. Explained by explicit one-tailed t-test specification in prose (one-tailed p = 0.0448 < 0.05); not a significance error.
- **Disagreement `dis-climate-anova-reversed` (`ch4-bap-results`, Climate-action agreement ANOVA & percentage denominator (Ch. 4, p. 206 vs. App. 4.20)) — `open`**: reported `Statistically insignificant difference: F(2, 18) = [19.92], p > 0.05; 9 (17.31%) agreed` vs computed `Exact F(2, 18) = 19.92327 yields p = 2.73e-05 (p < 0.001, highly significant); 9 / 73 Agree = 12.33% (17.31% = 9 / 52 Neutral)`. Open critical discrepancy: reverses a highly significant ANOVA (p = 2.73e-05) into an 'insignificant' claim and prints wrong percentage denominator (17.31% vs 12.33%).
- **Disagreement `dis-quality-anova-reversed` (`ch4-bap-results`, BAP quality-score ANOVA significance reversal (Ch. 4, p. 171 vs. App. 4.3)) — `open`**: reported `No statistically significant difference: F(2, 84) = [3.21], p = 0.05` vs computed `Exact F(2, 84) = 3.214691 yields p = 0.045157 < 0.05 (even rounded F = 3.21 gives p = 0.04535 < 0.05)`. Open critical discrepancy: rounding 0.0452 to 0.05 inverted the ANOVA significance conclusion.
- **Disagreement `dis-correlations-reversed` (`ch4-bap-results`, Pearson correlation p-value reversals across Chapter 4 (pp. 171–205)) — `open`**: reported `r(9) = .28, p = .011 (sig); r(9) = -.49, p = .041 (sig); r(9) = .55, p = .05 (sig, pp. 192 & 194); r(4) = 0.07, p < .05 (insig)` vs computed `Exact two-tailed p-values: r(9)=.28 -> p=0.4043 (NS); r(9)=-.49 -> p=0.1260 (NS); r(9)=.55 -> p=0.0796 (NS); r(4)=.07 -> p=0.8952 (NS)`. Open critical discrepancy: 9 impossible correlation p-values across Chapter 4, including multiple significance reversals.
- **Disagreement `dis-excel-total-row-bug` (`app4-excel-outputs`, Appendix 4.10 Excel ANOVA includes Total row as 11th data point (p. 357)) — `open`**: reported `Excel Single-Factor ANOVA: Count = 11, Sum = 178 & 220, Variance = 593.96 & 897.8, F(1, 20) = 0.1075, p = 0.7464` vs computed `Clean 10-item ANOVA (excluding Total row 89 & 110): Count = 10, Sum = 89 & 110, Variance = 11.88 & 7.56, F(1, 18) = 2.2683, p = 0.1493`. Open high discrepancy: Excel range-selection error inflated within-group variance ~50x and collapsed F from 2.27 to 0.1075.
- **Blocker `blk-excel-to-python` (`ch4-bap-results`, `engine_fallback`)**: Microsoft Excel Analysis ToolPak outputs printed in Appendix 4 (pp. 351–367) → Zero-dependency Python standard-library verification script (scripts/verify_okusipe_checks.py). Recompute all ANOVA, correlation, one-tailed t-test, and Excel range-selection checks deterministically in Python from printed Appendix 4 tables.
- **Blocker `blk-ch5-qualitative` (`ch5-interviews`, `out_of_scope`)**: Semi-structured expert interview transcripts (Section 4.4) → Explicitly documented as out-of-scope qualitative phase. Retain Section 4.4 expert interviews explicitly in the chapter ledger as out-of-scope rather than silently omitting them.

## 6. Explicit Unchecked Scope & Limitations

- **Planned / unstarted chapters:** None
- **Not yet verified chapters:** `ch5-interviews`
- **AI assistance disclosure:** AI-assisted triage or script generation was used on this workspace (1 AI bundle apply, 1 AI-assisted disagreement, 2 AI-assisted blocker decisions); deterministic offline checks and local execution remain the authoritative verification record.
- **Methodological boundary:** Passing deterministic arithmetic, statistical, freshness, and code checks does not establish raw data provenance, causal identification, or substantive theoretical validity.
