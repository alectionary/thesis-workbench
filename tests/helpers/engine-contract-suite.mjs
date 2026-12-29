/**
 * Reusable 7-method EngineAdapter contract test suite.
 *
 * MIGRATION GUIDE (Phase 2):
 * Import `registerEngineContractSuite` in `dnncha/pubbug` (`scripts/dissertation-workspace-contracts.test.mjs`)
 * and call it directly with `() => new InProcessPubBugEngineAdapter()` alongside
 * `() => new FakePubBugAdapter()` to verify 100% parity without duplicating assertions.
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildSyntheticDocx, buildSyntheticPdf, withTempDir, writeFixtureFiles } from "./workspace-fixtures.mjs";

export function registerEngineContractSuite(suiteName, createAdapter, { skipReason = null } = {}) {
  test(`[${suiteName}] getEngineInfo returns version, 16-hex engineHash, and dissertation capabilities`, { skip: skipReason || false }, async () => {
    const adapter = createAdapter();
    const info = await adapter.getEngineInfo();
    assert.equal(info.name, "pubbug");
    assert.equal(typeof info.pubbugVersion, "string");
    assert.ok(info.pubbugVersion.length > 0);
    assert.match(info.engineHash, /^[a-f0-9]{16}$/);
    assert.ok(Number(info.schemaVersion) >= 1);
    assert.ok(Array.isArray(info.capabilities));
    for (const cap of ["verify", "dissertation", "dissertation-chapter-filter", "lean-audit", "pdf-links"]) {
      assert.ok(info.capabilities.includes(cap), `Missing capability "${cap}"`);
    }
    assert.equal(typeof info.resolvedPath, "string");
  });

  test(`[${suiteName}] dissertationInventory segments chapters, skips TOC/References, and indexes exhibits/statements/seeds`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-inv-", async (dir) => {
      const docPath = join(dir, "thesis.md");
      writeFileSync(
        docPath,
        [
          "TABLE OF CONTENTS",
          "Chapter 1 ... 1",
          "\f",
          "# Chapter 1: Introduction",
          "",
          "Table 1.1: Baseline Cohort Summary",
          "Mean and SD reported for N = 200. Seed set.seed(202604).",
          "\f",
          "# Chapter 2: Results",
          "",
          "Theorem 2.1: Asymptotic Consistency",
          "Figure 2.1: Power Curves",
          "\f",
          "# References",
          "",
          "Smith (2020). Unaudited reference prose.",
        ].join("\n"),
        "utf8",
      );

      const adapter = createAdapter();
      const inv = await adapter.dissertationInventory(docPath);
      assert.match(inv.sourceSha256, /^[a-f0-9]{64}$/);
      assert.ok(Array.isArray(inv.chapters) && inv.chapters.length >= 3);
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 2);
      assert.ok(inv.items.some((i) => /table\s*1\.1/i.test(i.label)));
      assert.ok(inv.items.some((i) => /figure\s*2\.1/i.test(i.label)));
      assert.ok(Array.isArray(inv.statements) && inv.statements.length >= 1);
      assert.ok(Array.isArray(inv.seeds) && inv.seeds.length >= 1);
      const refs = inv.chapters.find((c) => /references/i.test(c.title || c.id));
      assert.ok(refs && refs.skipProseAudit === true, "References chapter must be marked skipProseAudit");
    });
  });

  test(`[${suiteName}] dissertationAudit supports full audit, --chapters filtering, and rejects unknown chapter filters`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-audit-", async (dir) => {
      const docPath = join(dir, "thesis.md");
      writeFileSync(
        docPath,
        [
          "# Chapter 1: Clean Methods",
          "",
          "We enrolled N = 100 participants; 50 of 100 (50.0%) were assigned to treatment.",
          "\f",
          "# Chapter 2: Flagged Results",
          "",
          "The test statistic was t(38) = 4.20, p = 0.45 and 3 of 8 (75.0%) responded.",
          "\f",
          "# References",
          "",
          "Quoted text t(40) = 4.50, p = 0.80 must be skipped in references.",
        ].join("\n"),
        "utf8",
      );

      const adapter = createAdapter();
      const full = await adapter.dissertationAudit(docPath);
      assert.equal(full.exitCode, 0);
      assert.ok(full.report.totals.totalFlags >= 1);
      const ch1 = full.report.chapters.find((c) => /chapter\s*1/i.test(c.chapter?.title || "") || /ch[-_]?1/i.test(c.chapter?.id || ""));
      const ch2 = full.report.chapters.find((c) => /chapter\s*2/i.test(c.chapter?.title || "") || /ch[-_]?2/i.test(c.chapter?.id || ""));
      const refs = full.report.chapters.find((c) => /references/i.test(c.chapter?.title || c.chapter?.id || ""));
      assert.ok(ch1 && ch2, `Expected Chapter 1 and Chapter 2 in ${JSON.stringify(full.report.chapters.map((c) => c.chapter))}`);
      assert.equal(ch1.totalFlags, 0);
      assert.ok(ch2.totalFlags >= 1);
      assert.ok(Array.isArray(ch2.findingLocators) && ch2.findingLocators.length >= 1);
      for (const loc of ch2.findingLocators) {
        assert.equal(typeof loc.detector, "string");
        assert.equal(typeof loc.severity, "string");
      }
      if (refs) assert.equal(refs.skipped, true);

      // Filtered to Chapter 1 only => clean
      const ch1Only = await adapter.dissertationAudit(docPath, { chapterIds: [ch1.chapter.id] });
      assert.equal(ch1Only.exitCode, 0);
      assert.equal(ch1Only.report.totals.totalFlags, 0);
      assert.ok(Array.isArray(ch1Only.report.filteredChapterIds));

      // Unknown chapter filter must reject (non-zero exit)
      await assert.rejects(
        () => adapter.dissertationAudit(docPath, { chapterIds: ["nonexistent-chapter-999"] }),
      );
    });
  });

  test(`[${suiteName}] verifyPath returns PreflightReceipt JSON on clean (exit 0) and flagged (exit 1) inputs`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-verify-", async (dir) => {
      const cleanPath = join(dir, "clean.md");
      const badPath = join(dir, "flagged.md");
      writeFileSync(cleanPath, "All 50 of 100 (50.0%) participants completed the trial.\n", "utf8");
      writeFileSync(badPath, "Primary outcome gave t(38) = 4.20, p = 0.45 and 3 of 8 (75.0%) passed.\n", "utf8");

      const adapter = createAdapter();
      const cleanRes = await adapter.verifyPath(cleanPath);
      assert.equal(cleanRes.exitCode, 0);
      assert.equal(cleanRes.report.schema, "pubbug.preflight.v1");
      assert.equal(cleanRes.report.status, "clean");
      assert.equal(cleanRes.report.flagged, 0);
      assert.deepEqual(cleanRes.report.findings, []);

      const badRes = await adapter.verifyPath(badPath);
      assert.equal(badRes.exitCode, 1);
      assert.equal(badRes.report.schema, "pubbug.preflight.v1");
      assert.ok(badRes.report.flagged >= 1);
      assert.ok(Array.isArray(badRes.report.findings) && badRes.report.findings.length >= 1);
    });
  });

  test(`[${suiteName}] validateCoverage returns exit 0 for complete plans and exit 2 for missing labels`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-cov-", async (dir) => {
      const docPath = join(dir, "thesis.md");
      writeFileSync(
        docPath,
        [
          "# Chapter 1: Results",
          "",
          "Table 1.1: Summary of Baseline Metrics",
          "",
          "Figure 1.1: Distribution of Outcomes",
          "",
        ].join("\n"),
        "utf8",
      );

      const adapter = createAdapter();
      const inv = await adapter.dissertationInventory(docPath);
      const invPath = join(dir, "inventory.json");
      writeFileSync(invPath, JSON.stringify(inv, null, 2), "utf8");

      const validItems = {};
      for (const item of inv.items) {
        validItems[item.label] =
          item.kind === "table"
            ? {
                use: "read",
                identityChecks: [{ identity: "Verified printed table totals match", holds: true }],
              }
            : {
                use: "read",
                dataFile: "outputs/extracted.csv",
              };
      }
      const validPlanPath = join(dir, "plan-valid.json");
      writeFileSync(
        validPlanPath,
        JSON.stringify({ sourceSha256: inv.sourceSha256, items: validItems }),
        "utf8",
      );
      const ok = await adapter.validateCoverage(invPath, { planPath: validPlanPath });
      assert.equal(ok.exitCode, 0, JSON.stringify(ok.validation));
      assert.equal(ok.validation.valid, true);
      assert.deepEqual(ok.validation.missingLabels, []);

      const incompletePlanPath = join(dir, "plan-missing.json");
      writeFileSync(
        incompletePlanPath,
        JSON.stringify({
          sourceSha256: inv.sourceSha256,
          items: {},
        }),
        "utf8",
      );
      const fail = await adapter.validateCoverage(invPath, { planPath: incompletePlanPath });
      assert.equal(fail.exitCode, 2);
      assert.equal(fail.validation.valid, false);
      assert.ok(fail.validation.missingLabels.length >= 1);
    });
  });

  test(`[${suiteName}] leanAudit detects sorry/axiom and returns exit 2 under strict mode`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-lean-", async (dir) => {
      writeFixtureFiles(dir, {
        "Main.lean": "theorem incomplete_lemma : True := by\n  sorry\n",
      });
      const adapter = createAdapter();
      const loose = await adapter.leanAudit(dir, { strict: false });
      assert.equal(loose.exitCode, 0);
      assert.equal(loose.report.clean, false);
      assert.ok(
        loose.report.findings.some((f) => f.detector === "lean_incomplete_proof_sorry" && f.severity === "CRITICAL"),
      );

      const strict = await adapter.leanAudit(dir, { strict: true });
      assert.equal(strict.exitCode, 2);
      assert.equal(strict.report.clean, false);
    });
  });

  test(`[${suiteName}] pdfLinksAudit returns report.findings and exits 2 under strict mode`, { skip: skipReason || false }, async () => {
    await withTempDir("thesis-wb-contract-pdf-", async (dir) => {
      const pdfPath = join(dir, "draft.pdf");
      writeFileSync(
        pdfPath,
        buildSyntheticPdf([
          {
            lines: ["Chapter 1: Draft", "See Table ?? for final numbers."],
            uris: ["https://example.com/placeholder-repo"],
          },
        ]),
      );
      const adapter = createAdapter();
      const loose = await adapter.pdfLinksAudit(pdfPath, { strict: false });
      assert.equal(loose.exitCode, 0);
      assert.equal(loose.report.clean, false);
      assert.ok(Array.isArray(loose.report.findings) && loose.report.findings.length >= 1);
      assert.ok(loose.report.findings.every((f) => typeof f.detector === "string" && typeof f.severity === "string"));

      const strict = await adapter.pdfLinksAudit(pdfPath, { strict: true });
      assert.equal(strict.exitCode, 2);
      assert.equal(strict.report.clean, false);
    });
  });

  test(`[${suiteName}] PR #162 capability-gated seam: offline-lock, Julia (.jl) verify, and disagreement --mode`, { skip: skipReason || false }, async (t) => {
    const adapter = createAdapter();
    const info = await adapter.getEngineInfo();
    if (!info.capabilities.includes("offline-lock")) {
      t.skip("Engine does not yet advertise offline-lock capability (pending PubBug PR #162)");
      return;
    }

    await withTempDir("thesis-wb-contract-pr162-", async (dir) => {
      // 0. Live CLI offline-lock enforcement: remote command must fail closed under PUBBUG_OFFLINE_ONLY=1
      if (typeof adapter.runCli === "function") {
        await assert.rejects(
          () => adapter.runCli(["audit", "10.1000/test"]),
          /PUBBUG_OFFLINE_ONLY=1 blocked remote network request/i,
        );
      }

      // 1. Julia (.jl) pre-split leakage audit via verifyPath
      const jlPath = join(dir, "analysis.jl");
      writeFileSync(
        jlPath,
        "using StatsBase\ndt = fit(ZScoreTransform, X)\ntrain, test = partition(eachindex(y), 0.8)\n",
        "utf8",
      );
      const jlRes = await adapter.verifyPath(jlPath);
      assert.equal(jlRes.exitCode, 1);
      assert.ok(jlRes.report.findings.some((f) => f.ruleId === "code.julia_presplit_preprocess"));

      // 2. Disagreement validation mode: author_draft permits open manual triage; external_replication rejects
      const disPath = join(dir, "disagreements.json");
      writeFileSync(
        disPath,
        JSON.stringify({
          disagreements: [
            {
              id: "dis-draft-1",
              exhibit: "Table 1.1",
              reported: "p = 0.04",
              computed: "p = 0.06",
              status: "open",
              source_detector: "ui",
            },
          ],
        }),
        "utf8",
      );
      const draftOk = await adapter.validateCoverage(null, {
        disagreementsPath: disPath,
        mode: "author_draft",
      });
      assert.equal(draftOk.exitCode, 0);
      assert.equal(draftOk.validation.valid, true);

      const strictFail = await adapter.validateCoverage(null, {
        disagreementsPath: disPath,
        mode: "external_replication",
      });
      assert.equal(strictFail.exitCode, 2);
      assert.equal(strictFail.validation.valid, false);
    });
  });

  test(`[${suiteName}] .docx document extraction segments chapters and detects statistical flags (dissertation-workspace capability)`, { skip: skipReason || false }, async (t) => {
    const adapter = createAdapter();
    const info = await adapter.getEngineInfo();
    if (!info.capabilities.includes("dissertation-workspace")) {
      t.skip("Engine does not yet advertise dissertation-workspace (.docx) capability");
      return;
    }

    await withTempDir("thesis-wb-contract-docx-", async (dir) => {
      const docxPath = join(dir, "draft.docx");
      writeFileSync(
        docxPath,
        buildSyntheticDocx([
          "Chapter 1: Methods",
          "Table 1.1 summarizes baseline measures for N = 80 participants.",
          "In the primary comparison, t(38) = 4.20, p = 0.45.",
        ]),
      );

      const inv = await adapter.dissertationInventory(docxPath);
      assert.ok(inv.chapters.length >= 1, "Expected .docx inventory to discover at least one chapter");
      assert.ok(
        inv.items.some((it) => /Table\s+1\.1/i.test(it.label)),
        `Expected .docx inventory to extract Table 1.1, got: ${JSON.stringify(inv.items)}`,
      );

      const audit = await adapter.dissertationAudit(docxPath);
      assert.equal(audit.exitCode, 0);
      assert.ok(audit.report.totals.totalFlags >= 1, "Expected .docx audit to flag inconsistent t(38) = 4.20, p = 0.45");
    });
  });
}
