#!/usr/bin/env python3
"""Deterministic verification script for Okusipe (2026), DOI 10.15126/thesis.902434.

Recomputes exact ANOVA, Pearson correlation, one-tailed t-test, Excel range-selection,
and Table 4.4 arithmetic checks using Python's standard library only (zero external deps).
"""
import csv
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "outputs"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def betacf(a: float, b: float, x: float) -> float:
    maxit, eps, fpmin = 200, 3e-12, 1e-300
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d
    for m in range(1, maxit + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def betainc(a: float, b: float, x: float) -> float:
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
        + a * math.log(x) + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * betacf(a, b, x) / a
    return 1.0 - bt * betacf(b, a, 1.0 - x) / b


def t_p_two_tailed(t_val: float, df: int) -> float:
    return betainc(df / 2.0, 0.5, df / (df + t_val * t_val))


def r_p_two_tailed(r_val: float, df: int) -> float:
    if abs(r_val) >= 1.0:
        return 0.0
    t_val = r_val * math.sqrt(df / (1.0 - r_val * r_val))
    return t_p_two_tailed(t_val, df)


def f_p_upper(f_val: float, df1: int, df2: int) -> float:
    return betainc(df2 / 2.0, df1 / 2.0, df2 / (df2 + df1 * f_val))


def one_way_anova(group_a: list[float], group_b: list[float]) -> tuple[float, float, int, int]:
    n = len(group_a)
    mean_a = sum(group_a) / n
    mean_b = sum(group_b) / n
    grand = (sum(group_a) + sum(group_b)) / (2 * n)
    ss_between = n * (mean_a - grand) ** 2 + n * (mean_b - grand) ** 2
    ss_within = sum((v - mean_a) ** 2 for v in group_a) + sum((v - mean_b) ** 2 for v in group_b)
    df1, df2 = 1, 2 * n - 2
    f_stat = (ss_between / df1) / (ss_within / df2)
    return f_stat, f_p_upper(f_stat, df1, df2), df1, df2


def main() -> None:
    # 1. ANOVA checks (including App. 4.10 Total-row comparison)
    before_10 = [17, 7, 10, 6, 7, 11, 5, 9, 7, 10]
    after_10 = [16, 13, 14, 11, 8, 8, 12, 10, 8, 10]
    f10_clean, p10_clean, _, df2_clean = one_way_anova(before_10, after_10)
    f10_total, p10_total, _, df2_total = one_way_anova(
        before_10 + [sum(before_10)], after_10 + [sum(after_10)]
    )

    anova_rows = [
        {
            "test_id": "App_4.20_Climate_Agreement",
            "page": "p. 206 / App. 4.20",
            "df1": 2,
            "df2": 18,
            "F_printed": 19.9233,
            "p_printed": "> 0.05",
            "p_exact": f"{f_p_upper(19.92327, 2, 18):.2e}",
            "prose_claim": "Not significant",
            "actual_result": "Significant (p < 0.001)",
            "conclusion_reversed": "YES",
        },
        {
            "test_id": "App_4.3_BAP_Quality",
            "page": "p. 171 / App. 4.3",
            "df1": 2,
            "df2": 84,
            "F_printed": 3.2147,
            "p_printed": "= 0.05",
            "p_exact": f"{f_p_upper(3.214691, 2, 84):.4f}",
            "prose_claim": "Not significant",
            "actual_result": "Significant (p = 0.045)",
            "conclusion_reversed": "YES",
        },
        {
            "test_id": "App_4.10_Motivating_With_Total",
            "page": "p. 191 / App. 4.10",
            "df1": 1,
            "df2": df2_total,
            "F_printed": round(f10_total, 4),
            "p_printed": "0.7464",
            "p_exact": f"{p10_total:.4f}",
            "prose_claim": "Includes Total row (n=11)",
            "actual_result": f"Clean n=10: F(1,{df2_clean})={f10_clean:.2f}, p={p10_clean:.4f}",
            "conclusion_reversed": "RANGE_BUG",
        },
    ]

    with (OUT_DIR / "anova_checks.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(anova_rows[0].keys()))
        writer.writeheader()
        writer.writerows(anova_rows)

    # 2. Pearson correlation p-value audit (Chapter 4)
    corr_specs = [
        ("p. 177", "Causes: Highest vs Medium", 0.28, 9, "= .011", "Significant"),
        ("p. 177", "Causes: Medium vs Least", -0.49, 9, "= .041", "Significant"),
        ("p. 177", "Causes: Highest vs Least", -0.63, 9, "= .045", "Significant"),
        ("p. 191", "Motivating: Before vs After 2024", 0.47, 9, "= .05", "Moderately related"),
        ("p. 192", "Hindering: Before vs After 2024", 0.55, 9, "= .05", "Significant"),
        ("p. 194", "Contributions: Before vs After (stale r)", 0.55, 9, "= .05", "Significant"),
        ("p. 205", "Budget: Previous vs Future", 0.07, 4, "< .05", "Not significant"),
        ("p. 171", "Quality: Basic vs Endogenous", 0.80, 27, "= .011", "Significant"),
        ("p. 171", "Quality: Basic vs Exogenous", 0.75, 27, "= .041", "Significant"),
    ]
    corr_rows = []
    for page, label, r_val, df, p_rep, claim in corr_specs:
        p_ex = r_p_two_tailed(r_val, df)
        p_fmt = f"{p_ex:.2e}" if p_ex < 0.001 else f"{p_ex:.4f}"
        is_sig = p_ex < 0.05
        if claim == "Significant" and not is_sig:
            verdict = "REVERSED (Not significant)"
        elif claim == "Not significant" and p_rep == "< .05":
            verdict = "CONTRADICTORY (p < .05 printed for NS)"
        elif not is_sig:
            verdict = "MISMATCH (Exact p > 0.05)"
        else:
            verdict = "P_MISMATCH (Sig holds)"
        corr_rows.append({
            "page": page,
            "pair": label,
            "r": f"{r_val:.2f}",
            "df": df,
            "p_printed": p_rep,
            "p_exact_2tail": p_fmt,
            "prose_claim": claim,
            "verdict": verdict,
        })

    with (OUT_DIR / "correlation_checks.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(corr_rows[0].keys()))
        writer.writeheader()
        writer.writerows(corr_rows)

    # 3. Excel range, one-tailed t-test check, and Table 4.4 arithmetic
    p_t188_2tail = t_p_two_tailed(-1.88, 10)
    p_t188_1tail = p_t188_2tail / 2.0
    excel_rows = [
        {
            "check_id": "p195_one_tail_t_test",
            "location": "Ch. 4 p. 195",
            "printed": "t(10) = -1.88, p < 0.05 (one tail)",
            "computed": f"2-tail p={p_t188_2tail:.4f}; 1-tail p={p_t188_1tail:.4f}",
            "status": "EXPLAINED_ONE_TAILED",
        },
        {
            "check_id": "app410_anova_total_row",
            "location": "App. 4.10 p. 357",
            "printed": "Count=11, Sum=178 & 220, F(1,20)=0.1075",
            "computed": f"Clean n=10: Sum=89 & 110, F(1,18)={f10_clean:.4f}, p={p10_clean:.4f}",
            "status": "EXCEL_TOTAL_ROW_BUG",
        },
        {
            "check_id": "app414_labels_dropped_row",
            "location": "App. 4.14 p. 361",
            "printed": "Paired t-Test Obs=12, df=11, r=0.7016",
            "computed": "ANOVA/Corr Count=13, df=12, r=0.7561 (row 1 eaten as header)",
            "status": "EXCEL_LABELS_BUG",
        },
        {
            "check_id": "p206_agree_denominator",
            "location": "Ch. 4 p. 206 / App. 4.20",
            "printed": "9 (17.31%) agreed",
            "computed": f"9 / 73 Agree = {9/73*100:.2f}% (17.31% = 9 / 52 Neutral)",
            "status": "WRONG_DENOMINATOR",
        },
        {
            "check_id": "table44_habitat_loss_sum",
            "location": "Ch. 4 Table 4.4 p. 179",
            "printed": "11 + 16 + 7 = 33 (10.07%)",
            "computed": f"11 + 16 + 7 = {11+16+7} (34/332 = {34/332*100:.2f}%)",
            "status": "ROW_SUM_ERROR",
        },
    ]

    with (OUT_DIR / "excel_audit.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(excel_rows[0].keys()))
        writer.writeheader()
        writer.writerows(excel_rows)

    print("Wrote outputs/anova_checks.csv, outputs/correlation_checks.csv, outputs/excel_audit.csv")


if __name__ == "__main__":
    main()
