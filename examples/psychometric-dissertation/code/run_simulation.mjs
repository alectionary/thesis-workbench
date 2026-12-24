#!/usr/bin/env node
// Lightweight deterministic stand-in for an R/Mplus simulation script used in walkthrough demos.
// Running this script updates outputs/sim_fit_summary.csv to demonstrate live exhibit staleness tracking.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const outPath = resolve("outputs/sim_fit_summary.csv");
const rows = [
  "condition,cfi,rmsea,srmr,replications",
  "complete_baseline,0.964,0.038,0.031,500",
  "mar20_fiml,0.952,0.048,0.039,500",
  "mar20_listwise,0.909,0.077,0.071,500",
];
writeFileSync(outPath, `${rows.join("\n")}\n`, "utf8");
console.log(`Updated ${outPath} (24 of 24 conditions complete)`);
