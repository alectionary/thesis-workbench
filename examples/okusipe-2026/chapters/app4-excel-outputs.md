# Appendix 4: Excel Analysis ToolPak Outputs (Appendices 4.3–4.20)

Structured transcription of the Appendix 4 Excel statistical tables in Okusipe (2026), DOI `10.15126/thesis.902434` (survey cohort `N = 69` UK public university respondents).

## Appendix 4.3 (p. 351) — BAP Quality Scores One-Way ANOVA

- Groups: Basic elements (`n = 29`), Endogenous factors (`n = 29`), Exogenous factors (`n = 29`)
- Between Groups: `df = 2`, `F = 3.214691`, `P-value = 0.045157`, `F crit = 3.105157`
- Within Groups: `df = 84`

## Appendix 4.10 (p. 357) — Motivating Factors Before vs. After 2024

- Raw 10 motivating factor counts:
  - Before 2024 (`n = 10`, sum = `89`): `[17, 7, 10, 6, 7, 11, 5, 9, 7, 10]`
  - After 2024 (`n = 10`, sum = `110`): `[16, 13, 14, 11, 8, 8, 12, 10, 8, 10]`
- Excel Paired t-Test table on the same page uses `Observations = 10`, `Variance = 11.878` & `7.5556`, `df = 9`, `t Stat = -2.0451`, `P(T<=t) one-tail = 0.0356`, `Pearson r = 0.4692`.
- Excel Single-Factor ANOVA directly underneath accidentally includes the **Total row (`89`, `110`)** as an 11th observation: `Count = 11`, `Sum = 178` & `220`, `Variance = 593.96` & `897.8`, `F(1, 20) = 0.1075`, `P-value = 0.7464`.

## Appendix 4.14 (p. 361) — Barriers Paired t-Test Range Error

- Excel Single-Factor ANOVA and Correlation report `Count = 13` barriers (`r = 0.7561`).
- Excel Paired t-Test on the same page checked `"Labels"`, consuming the first data row `(9, 7)` as column headers and silently dropping 1 of 13 pairs (`Observations = 12`, `df = 11`, `r = 0.7016`).

## Appendix 4.20 (p. 367) — Climate-Action Agreement One-Way ANOVA

- 7 climate-action items across 3 agreement levels (`Disagree Sum = 14`, `Neutral Sum = 52`, `Agree Sum = 73`).
- Row 1 (carbon capture & net zero): `Disagree = 4 (28.57%)`, `Neutral = 10 (19.23%)`, `Agree = 9 (12.33%)`.
- Excel Single-Factor ANOVA: `SS_between = 255.5238`, `df = 2`, `MS = 127.762`, `SS_within = 115.4286`, `df = 18`, `MS = 6.4127`, `F = 19.92327`, `P-value = 2.73E-05`, `F crit = 3.554557`.
