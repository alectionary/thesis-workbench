# Chapter 4: Rival Models, Convergent Validity, and Qualitative Phase (Abbott, 2010)

## Rival Model Parsimony Ranking (N = 296)

Refitting all nine Appendix J specifications from Table 3.2 in R (`lavaan` 0.6.17 Wishart ML and `OpenMx` 2.21.11) reproduces all nine printed degrees of freedom (`181, 178, 179, 326, 326, 536, 311, 327, 326`) and the exact AIC parsimony ordering:

1. Revised model with saturated correlates (df = 326, printed AIC = 76438.957)
2. Implied-structure model (df = 327, printed chi2 = 526.884, scaling = 1.357; implied unscaled chi2 = 714.98 vs. fitted ML = 715.13)
3. Implied-indicators model (df = 326, printed AIC = 76570.611)
4. All-indicator model (df = 536, printed AIC = 76674.046; AIC gap vs. revised = 235.09 printed vs. 234.12 fitted)
5. Held model (df = 311, printed AIC = 76777.647)

## Table 4.1 Convergent Validity Correlations (N = 296)

- Beghetto Creative Self-Efficacy (BCSE) with CTSE: printed r = .53 vs. refit r = .529; with CPSE: printed r = .69 vs. refit r = .685.
- Openness to Experience (OPEN) with CTSE: printed r = .45 vs. refit r = .435; with CPSE: printed r = .53 vs. refit r = .523.

## Research Question 4: Qualitative Interview Phase (Out of Covariance Scope)

Research Question 4 analyzes qualitative participant interviews. Interview transcripts are not a covariance model and are explicitly recorded as out-of-scope for CFA matrix refitting rather than silently omitted.
