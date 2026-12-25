#!/usr/bin/env python3
"""Self-contained verification of Abbott (2010) Appendix J Satorra-Bentler checks and Chapter 4 rival AIC ordering."""

import csv
from pathlib import Path


def satorra_bentler(t0: float, df0: int, c0: float, t1: float, df1: int, c1: float) -> dict:
    df_diff = df0 - df1
    cd = (df0 * c0 - df1 * c1) / df_diff
    diff_scaled_over_cd = (t0 - t1) / cd
    diff_unscaled_over_cd = (t0 * c0 - t1 * c1) / cd
    return {
        "df_diff": df_diff,
        "cd": round(cd, 6),
        "diff_scaled_over_cd": round(diff_scaled_over_cd, 6),
        "diff_unscaled_over_cd": round(diff_unscaled_over_cd, 6),
    }


def main() -> None:
    out_dir = Path("outputs")
    out_dir.mkdir(parents=True, exist_ok=True)

    contrasts = [
        ("initial_vs_refined", 350.161, 181, 1.456, 295.571, 178, 1.463, 3, 52.457),
        ("general_vs_refined", 319.462, 179, 1.488, 295.571, 178, 1.463, 2, -21.803),
    ]

    satorra_out = out_dir / "satorra_recheck.csv"
    with satorra_out.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "contrast",
                "df_pub",
                "df_diff",
                "cd",
                "printed_diff",
                "diff_scaled_over_cd",
                "diff_unscaled_over_cd",
            ],
        )
        writer.writeheader()
        for name, t0, df0, c0, t1, df1, c1, df_pub, printed in contrasts:
            res = satorra_bentler(t0, df0, c0, t1, df1, c1)
            writer.writerow({
                "contrast": name,
                "df_pub": df_pub,
                "printed_diff": printed,
                **res,
            })

    comp_path = out_dir / "comparison.csv"
    if comp_path.exists():
        with comp_path.open("r", encoding="utf-8") as f:
            rows = {r["model"]: r for r in csv.DictReader(f)}

        rivals = ["revised_sat", "implied_struct", "implied_ind", "all", "held"]
        pub_aics = [float(rows[m]["aic_pub"]) for m in rivals]
        ours_aics = [float(rows[m]["aic_ours"]) for m in rivals]
        assert pub_aics == sorted(pub_aics), f"Published AIC order mismatch: {pub_aics}"
        assert ours_aics == sorted(ours_aics), f"Refit AIC order mismatch: {ours_aics}"
        for m, r in rows.items():
            assert int(r["df_ours"]) == int(r["df_pub"]), f"df mismatch for {m}"

        audit_out = out_dir / "rival_audit_summary.csv"
        with audit_out.open("w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(
                f,
                fieldnames=["rank", "model", "df", "aic_pub", "aic_ours", "srmr_pub", "srmr_ours", "srmr_gap"],
            )
            writer.writeheader()
            for idx, m in enumerate(rivals, start=1):
                r = rows[m]
                writer.writerow({
                    "rank": idx,
                    "model": m,
                    "df": int(r["df_pub"]),
                    "aic_pub": round(float(r["aic_pub"]), 3),
                    "aic_ours": round(float(r["aic_ours"]), 3),
                    "srmr_pub": round(float(r["srmr_pub"]), 4),
                    "srmr_ours": round(float(r["srmr_ours"]), 4),
                    "srmr_gap": round(float(r["srmr_gap"]), 4),
                })


if __name__ == "__main__":
    main()
