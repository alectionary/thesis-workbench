// @tier PORTABLE
// @module src/provenance.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregatePageCoverage,
  buildCoverageWarning,
  computeChapterBindingCoverage,
  computeProjectBindingCoverage,
  extractAuditPageCoverage,
  normalizeExhibitLabel,
} from "../helpers/sut-domain.mjs";

test("normalizeExhibitLabel canonicalizes tables, figures, abbreviations, and suffixes", () => {
  assert.equal(normalizeExhibitLabel("Table 3.2: Refined Fit"), "table 3.2");
  assert.equal(normalizeExhibitLabel("Table 3.2 — Refined Fit"), "table 3.2");
  assert.equal(normalizeExhibitLabel("Table 3.2 Refined Fit"), "table 3.2");
  assert.equal(normalizeExhibitLabel("Tab. 3.2"), "table 3.2");
  assert.equal(normalizeExhibitLabel("Tbl. 4.1.2: Robustness"), "table 4.1.2");
  assert.equal(normalizeExhibitLabel("Fig. 1"), "figure 1");
  assert.equal(normalizeExhibitLabel("Figure 2a (Sensitivity)"), "figure 2a");
  assert.equal(normalizeExhibitLabel("Supplementary Figure S3: Diagnostics"), "figure s3");
  assert.equal(normalizeExhibitLabel("Supplementary Table S.1: Sensitivity"), "table s.1");
  assert.equal(normalizeExhibitLabel("Supplementary Table 2: Balance"), "supplementary table 2");
  assert.equal(normalizeExhibitLabel("Supplemental Table 2"), "supplementary table 2");
  assert.equal(normalizeExhibitLabel("Appendix Table A.1: Full Grid"), "table a.1");
  assert.equal(normalizeExhibitLabel("Table A-2: Alternative Specification"), "table a-2");
  assert.equal(normalizeExhibitLabel("Table II: Summary Coefficients"), "table ii");
  assert.equal(normalizeExhibitLabel("Panel B: Holdout Cohort"), "panel b");
  assert.equal(normalizeExhibitLabel("**Table 1.1:** Main Results"), "table 1.1");
  assert.equal(normalizeExhibitLabel("\\textbf{Fig. 4}: Convergence"), "figure 4");
  assert.equal(normalizeExhibitLabel("tab:3.2"), "table 3.2");
  assert.equal(normalizeExhibitLabel("Model Comparison Summary"), "model comparison summary");
  assert.equal(normalizeExhibitLabel(""), "");
  assert.equal(normalizeExhibitLabel(null), "");
});

test("computeChapterBindingCoverage computes full, partial, and zero-detected coverage", () => {
  const inventory = {
    items: [
      { kind: "table", label: "Table 3.1: Baseline Demographics" },
      { kind: "table", label: "Table 3.2: Refined Fit" },
      { kind: "figure", label: "Fig. 1: Survival Curves" },
      { kind: "theorem", label: "Theorem 3.1: Identifiability" },
      { kind: "equation", label: "Equation 3.1" },
      { kind: "table", label: "Table 3.2" },
    ],
  };

  const full = computeChapterBindingCoverage(
    {
      id: "ch-3",
      bindings: [
        { exhibit: "Table 3.1", output_files: ["out/t31.csv"] },
        { exhibit: "Tab. 3.2", output_files: ["out/t32.csv"] },
        { exhibit: "Figure 1", output_files: ["out/fig1.png"] },
      ],
    },
    inventory,
  );
  assert.equal(full.chapterId, "ch-3");
  assert.equal(full.detectedCount, 3);
  assert.equal(full.boundCount, 3);
  assert.equal(full.unboundCount, 0);
  assert.equal(full.coverageRatio, 1);
  assert.equal(full.boundExhibits.length, 3);
  assert.deepEqual(full.unboundExhibits, []);

  const partial = computeChapterBindingCoverage(
    {
      id: "ch-3",
      bindings: [{ exhibit: "Table 3.2", output_files: ["out/t32.csv"] }],
    },
    inventory,
  );
  assert.equal(partial.detectedCount, 3);
  assert.equal(partial.boundCount, 1);
  assert.equal(partial.unboundCount, 2);
  assert.ok(Math.abs(partial.coverageRatio - 1 / 3) < 1e-12);
  assert.deepEqual(partial.boundExhibits, ["Table 3.2: Refined Fit"]);
  assert.deepEqual(partial.unboundExhibits, [
    "Table 3.1: Baseline Demographics",
    "Fig. 1: Survival Curves",
  ]);

  const zeroEmpty = computeChapterBindingCoverage(
    { id: "ch-5", bindings: [] },
    { items: [] },
  );
  assert.equal(zeroEmpty.detectedCount, 0);
  assert.equal(zeroEmpty.boundCount, 0);
  assert.equal(zeroEmpty.unboundCount, 0);
  assert.equal(zeroEmpty.coverageRatio, null);
  assert.deepEqual(zeroEmpty.boundExhibits, []);
  assert.deepEqual(zeroEmpty.unboundExhibits, []);

  const zeroWithBindings = computeChapterBindingCoverage(
    {
      id: "ch-2",
      bindings: [{ exhibit: "Table 2.1", output_files: ["outputs/grid.csv"] }],
    },
    null,
  );
  assert.equal(zeroWithBindings.detectedCount, 0);
  assert.equal(zeroWithBindings.boundCount, 1);
  assert.equal(zeroWithBindings.unboundCount, 0);
  assert.equal(zeroWithBindings.coverageRatio, 1);
  assert.deepEqual(zeroWithBindings.boundExhibits, ["Table 2.1"]);
  assert.deepEqual(zeroWithBindings.unboundExhibits, []);
});

test("computeChapterBindingCoverage handles kind-less items and avoids prefix collisions", () => {
  const inventory = {
    items: [
      { id: "Table 1" },
      { caption: "Table 10: Extended Results" },
      { title: "Table 1.2: Subgroup Check" },
      { label: "Main Regression Summary (Full Sample)" },
    ],
  };

  const cov = computeChapterBindingCoverage(
    {
      id: "ch-4",
      bindings: [
        { exhibit: "Table 1", output_files: ["out/t1.csv"] },
        { exhibit: "Main Regression Summary", output_files: ["out/reg.csv"] },
      ],
    },
    inventory,
  );

  assert.equal(cov.detectedCount, 4);
  assert.equal(cov.boundCount, 2);
  assert.equal(cov.unboundCount, 2);
  assert.equal(cov.coverageRatio, 0.5);
  assert.deepEqual(cov.boundExhibits, [
    "Table 1",
    "Main Regression Summary (Full Sample)",
  ]);
  assert.deepEqual(cov.unboundExhibits, [
    "Table 10: Extended Results",
    "Table 1.2: Subgroup Check",
  ]);
});

test("computeProjectBindingCoverage rolls up arrays and Map inputs across chapters", () => {
  const chapters = [
    {
      id: "ch-1",
      bindings: [{ exhibit: "Table 1.1", output_files: ["out/t11.csv"] }],
    },
    {
      id: "ch-2",
      bindings: [{ exhibit: "Table 2.1", output_files: ["out/t21.csv"] }],
    },
    {
      id: "ch-3",
      bindings: [],
    },
  ];

  const chapterRuns = [
    {
      chapterId: "ch-1",
      inventory: {
        items: [
          { kind: "table", label: "Table 1.1: Sample Overview" },
          { kind: "figure", label: "Fig. 1.1: Flowchart" },
        ],
      },
    },
    {
      chapterId: "ch-2",
      inventory: null,
    },
    {
      chapterId: "ch-3",
      skipped: true,
      inventory: null,
    },
  ];

  const project = computeProjectBindingCoverage(chapters, chapterRuns);
  assert.equal(project.detectedCount, 2);
  assert.equal(project.boundCount, 2);
  assert.equal(project.unboundCount, 1);
  assert.ok(Math.abs(project.coverageRatio - 2 / 3) < 1e-12);
  assert.equal(project.chapters.length, 3);
  assert.equal(project.chapters[0].chapterId, "ch-1");
  assert.equal(project.chapters[0].coverageRatio, 0.5);
  assert.equal(project.chapters[1].chapterId, "ch-2");
  assert.equal(project.chapters[1].coverageRatio, 1);
  assert.equal(project.chapters[2].chapterId, "ch-3");
  assert.equal(project.chapters[2].coverageRatio, null);

  // Map-keyed direct inventory lookup must yield identical results
  const mapRuns = new Map([
    ["ch-1", chapterRuns[0].inventory],
    ["ch-2", null],
  ]);
  const fromMap = computeProjectBindingCoverage(chapters, mapRuns);
  assert.equal(fromMap.detectedCount, project.detectedCount);
  assert.equal(fromMap.boundCount, project.boundCount);
  assert.equal(fromMap.unboundCount, project.unboundCount);

  const emptyProject = computeProjectBindingCoverage([], []);
  assert.equal(emptyProject.detectedCount, 0);
  assert.equal(emptyProject.boundCount, 0);
  assert.equal(emptyProject.unboundCount, 0);
  assert.equal(emptyProject.coverageRatio, null);
  assert.deepEqual(emptyProject.chapters, []);
});

test("extractAuditPageCoverage and buildCoverageWarning trigger strictly above 40% skipped pages", () => {
  // 1. Explicit skippedPages/totalPages: >40% triggers, ==40% and <40% do NOT trigger
  const warn66 = buildCoverageWarning(
    extractAuditPageCoverage({ skippedPages: 66, totalPages: 100 }, { source: "thesis.pdf" }),
  );
  assert.ok(warn66);
  assert.equal(warn66.code, "high_skipped_pages");
  assert.equal(warn66.skippedPages, 66);
  assert.equal(warn66.totalPages, 100);
  assert.equal(warn66.skippedPct, 66);
  assert.match(warn66.message, /66% of pages/i);
  assert.match(warn66.message, /References/i);

  const exact40 = buildCoverageWarning(
    extractAuditPageCoverage({ skippedPages: 40, totalPages: 100 }, { source: "thesis.pdf" }),
  );
  assert.equal(exact40, null, "Exactly 40% skipped must NOT trigger warning");

  const under40 = buildCoverageWarning(
    extractAuditPageCoverage({ skippedPages: 12, totalPages: 100 }, { source: "thesis.pdf" }),
  );
  assert.equal(under40, null);

  const justOver40 = buildCoverageWarning(
    extractAuditPageCoverage({ skippedPages: 41, totalPages: 100 }, { source: "thesis.pdf" }),
  );
  assert.ok(justOver40);
  assert.equal(justOver40.skippedPct, 41);

  // 2. Explicit skippedPct > 40 without totalPages
  const pctOnlyWarn = buildCoverageWarning(
    extractAuditPageCoverage({ coverage: { skippedPct: 55 } }, { source: "draft.pdf" }),
  );
  assert.ok(pctOnlyWarn);
  assert.equal(pctOnlyWarn.skippedPct, 55);
  assert.equal(
    buildCoverageWarning(extractAuditPageCoverage({ coverage: { skippedPct: 40 } })),
    null,
  );

  // 3. Derived from inventory.chapters even when report.chapters was filtered to Chapter 1 only
  const manuscriptReport = {
    pageCount: 100,
    inventory: {
      pageCount: 100,
      chapters: [
        { id: "front-matter", title: "Front Matter", startPage: 1, endPage: 5, skipProseAudit: true },
        { id: "chapter-1", title: "Chapter 1", startPage: 6, endPage: 34, skipProseAudit: false },
        { id: "references", title: "References", startPage: 35, endPage: 100, skipProseAudit: true },
      ],
    },
    chapters: [
      { chapter: { id: "chapter-1", title: "Chapter 1", startPage: 6, endPage: 34, skipProseAudit: false }, skipped: false },
    ],
  };
  const cov = extractAuditPageCoverage(manuscriptReport, { source: "manuscript.pdf" });
  assert.equal(cov.totalPages, 100);
  assert.equal(cov.skippedPages, 71);
  assert.equal(cov.auditedPages, 29);
  const manuscriptWarn = buildCoverageWarning(cov);
  assert.ok(manuscriptWarn);
  assert.equal(manuscriptWarn.skippedPct, 71);
  assert.ok(manuscriptWarn.skippedSections.some((s) => s.title === "References"));

  // 4. Shared boundary page between audited Chapter 1 and skipped References is not double-counted as skipped
  const boundaryCov = extractAuditPageCoverage({
    pageCount: 10,
    inventory: {
      pageCount: 10,
      chapters: [
        { id: "ch-1", title: "Chapter 1", startPage: 1, endPage: 6, skipProseAudit: false },
        { id: "refs", title: "References", startPage: 6, endPage: 10, skipProseAudit: true },
      ],
    },
  });
  assert.equal(boundaryCov.skippedPages, 4);
  assert.equal(buildCoverageWarning(boundaryCov), null, "4/10 = 40% must not trigger");

  // 5. aggregatePageCoverage deduplicates repeated monolithic source references
  const agg = aggregatePageCoverage([cov, cov]);
  assert.equal(agg.totalPages, 100);
  assert.equal(agg.skippedPages, 71);
});
