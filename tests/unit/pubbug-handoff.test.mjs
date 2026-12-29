// @tier PORTABLE
// @module src/pubbug-handoff.mjs, src/gates.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  auditIncomingBundle,
  buildPubBugHandoff,
  buildPubBugScreenHandoff,
  buildTypedProofFromFinding,
  BUNDLE_SCHEMA,
  extractDoiFromUrl,
  extractProjectReferenceIdentifiersFromStore,
  extractReferenceIdentifiers,
  isValidPubBugDoi,
  MemoryWorkspaceStore,
  normalizeDoi,
} from "../helpers/sut-domain.mjs";

test("pubbug-handoff normalizes DOIs + UNT ARKs and builds pre-filled Contribute/Studio URLs", () => {
  assert.equal(normalizeDoi("https://doi.org/10.12794/metadc1833419"), "10.12794/metadc1833419");
  assert.equal(
    normalizeDoi("https://digital.library.unt.edu/ark:/67531/metadc1833419/m2/1/high_res_d/DELISLE.pdf"),
    "10.12794/metadc1833419",
  );
  assert.equal(isValidPubBugDoi("10.12794/metadc1833419"), true);
  assert.equal(isValidPubBugDoi("osu1658353404080671"), false);
  assert.equal(
    extractDoiFromUrl(
      "https://example.edu/thesis/42",
      '<meta name="citation_doi" content="10.33540/2190">',
    ),
    "10.33540/2190",
  );

  // Typed statcheck proof -> /contribute#draft=... (both round parens and APA square brackets)
  const proof = buildTypedProofFromFinding({ excerpt: "F(1, 437) = 4.14, p = .036" });
  assert.deepEqual(proof, {
    method: "F",
    inputs: [4.14, 1, 437],
    operator: "=",
    reported: "0.036",
  });
  const bracketProof = buildTypedProofFromFinding({ excerpt: "F[1, 1189] = 0.851, p < .001" });
  assert.deepEqual(bracketProof, {
    method: "F",
    inputs: [0.851, 1, 1189],
    operator: "<",
    reported: "0.001",
  });

  const handoff = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: "DeLisle (2021)",
    finding: {
      chapterId: "chapter-3",
      page: 45,
      detector: "statcheck",
      excerpt: "F(1, 437) = 4.14, p = .036",
    },
  });
  assert.equal(handoff.eligible, true);
  assert.equal(handoff.kind, "contribute");
  assert.ok(handoff.url.startsWith("https://pubbug.org/contribute#draft="));
  const decodedDraft = JSON.parse(
    Buffer.from(handoff.url.split("#draft=")[1], "base64url").toString("utf8"),
  );
  assert.equal(decodedDraft.doi, "10.12794/metadc1833419");
  assert.deepEqual(decodedDraft.proof, proof);

  // Non-typed disagreement -> /studio#import=...
  const studio = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: "DeLisle (2021)",
    disagreement: {
      id: "dis-se",
      exhibit: "Table 2 (p. 66)",
      reported: "Skewness = 1.05 (.01)",
      computed: "SPSS SE_skew = 0.0904 for N = 734",
      resolution: "Digit typo in Skewness SE",
    },
  });
  assert.equal(studio.eligible, true);
  assert.equal(studio.kind, "studio");
  assert.ok(studio.url.startsWith("https://pubbug.org/studio#import="));

  // Missing/invalid DOI -> strictly ineligible
  const blocked = buildPubBugHandoff({ doi: "", finding: { excerpt: "F(1, 437) = 4.14, p = .036" } });
  assert.equal(blocked.eligible, false);
});

test("pubbug-handoff covers t/chi2/r/z parsers, pre-attached proof validation, URL/DC.Identifier DOI extraction, and outbound PII redaction", () => {
  // 1. Additional DOI extraction branches (URL-embedded DOI, reversed meta attrs, DC.Identifier)
  assert.equal(
    extractDoiFromUrl("https://repository.example.edu/items/10.5555/thesis.2024.01/full.pdf"),
    "10.5555/thesis.2024.01",
  );
  assert.equal(
    extractDoiFromUrl("https://example.edu/item", '<meta content="10.33540/9999" name="citation_doi">'),
    "10.33540/9999",
  );
  assert.equal(
    extractDoiFromUrl("https://example.edu/item", '<meta name="DC.Identifier.DOI" content="doi:10.1234/abcd.5">'),
    "10.1234/abcd.5",
  );
  assert.equal(extractDoiFromUrl("https://example.edu/no-doi", "<html></html>"), "");

  // 2. t, chi2, r, z, and pre-attached proof validation
  assert.deepEqual(buildTypedProofFromFinding({ excerpt: "t(48) = -2.50, p = -.02" }), null);
  assert.deepEqual(buildTypedProofFromFinding({ excerpt: "t(48) = -2.50, p ≤ .02" }), {
    method: "t",
    inputs: [-2.5, 48],
    operator: "<=",
    reported: "0.02",
  });
  assert.deepEqual(buildTypedProofFromFinding({ excerpt: "χ²(3) = 14.2, p ≥ .005" }), {
    method: "chi2",
    inputs: [14.2, 3],
    operator: ">=",
    reported: "0.005",
  });
  assert.deepEqual(buildTypedProofFromFinding({ excerpt: "r[88] = .34, p > .05" }), {
    method: "r",
    inputs: [0.34, 88],
    operator: ">",
    reported: "0.05",
  });
  assert.deepEqual(buildTypedProofFromFinding({ excerpt: "z = -1.96, p = .050" }), {
    method: "z",
    inputs: [-1.96],
    operator: "=",
    reported: "0.050",
  });

  // Valid pre-attached proof object vs invalid non-finite or >6 inputs
  assert.deepEqual(
    buildTypedProofFromFinding({
      proof: { method: "percent", inputs: [3, 8], operator: "≤", reported: "-.5" },
    }),
    { method: "percent", inputs: [3, 8], operator: "<=", reported: "-0.5" },
  );
  assert.equal(
    buildTypedProofFromFinding({
      proof: { method: "percent", inputs: ["not-a-number", 8], operator: "=", reported: "0.5" },
    }),
    null,
  );
  assert.equal(
    buildTypedProofFromFinding({
      proof: { method: "sum", inputs: [1, 2, 3, 4, 5, 6, 7], operator: "=", reported: "28" },
    }),
    null,
  );

  // 3. Outbound PII / home-path / secret redaction invariant on both Contribute and Studio handoff URLs
  const fakeHome = ["", "Users", "alice", "private", "thesis.csv"].join("/");
  const fakeSecret = "sk-" + "proj_abcdefghijklmnopqrstuvwxyz123456";
  const fakeEmail = ["student", "private-uni.edu"].join("@");

  const draftHandoff = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    finding: {
      chapterId: "ch-2",
      page: 12,
      excerpt: `F(1, 100) = 5.20, p = .09 (checked ${fakeHome})`,
      assumption: `Verified locally using key ${fakeSecret} by ${fakeEmail}`,
    },
  });
  assert.equal(draftHandoff.kind, "contribute");
  const draftJson = Buffer.from(draftHandoff.url.split("#draft=")[1], "base64url").toString("utf8");
  assert.doesNotMatch(draftJson, /alice|sk-proj|private-uni\.edu/);
  assert.match(draftJson, /\[REDACTED_HOME_PATH\]/);
  assert.match(draftJson, /\[REDACTED_SECRET\]/);
  assert.match(draftJson, /\[REDACTED_EMAIL\]/);

  const studioHandoff = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: `Draft from ${fakeHome}`,
    disagreement: {
      id: "dis-pii",
      exhibit: "Table 3.1",
      reported: "CFI = 0.96",
      computed: "CFI = 0.91",
      resolution: `Recomputed from ${fakeHome} (${fakeEmail}) with ${fakeSecret}`,
      hypotheses: [
        { side: "ours", statement: "Check scaling", outcome: `Tested on ${fakeHome}` },
      ],
    },
  });
  assert.equal(studioHandoff.kind, "studio");
  const studioJson = Buffer.from(studioHandoff.url.split("#import=")[1], "base64url").toString("utf8");
  assert.doesNotMatch(studioJson, /alice|sk-proj|private-uni\.edu/);
  assert.match(studioJson, /\[REDACTED_HOME_PATH\]/);
  assert.match(studioJson, /\[REDACTED_SECRET\]/);
  assert.match(studioJson, /\[REDACTED_EMAIL\]/);
});

test("gates.mjs propagates unexecuted jobs across cross-chapter bindings and warns on unknown disagreement status", () => {
  const manifest = {
    chapters: [
      { id: "chapter-3", title: "Results", bindings: [] },
      { id: "chapter-4", title: "Tables", bindings: [] },
    ],
    disagreements: [],
  };
  const bundle = {
    schema: BUNDLE_SCHEMA,
    jobs: [
      {
        id: "rep-job",
        chapter: "chapter-3",
        command: ["node", "-e", ""],
        inputs: [],
        outputs: ["outputs/comparison.csv"],
        design_count: 1,
        run_count: 0,
      },
    ],
    bindings: [
      {
        chapter: "chapter-4",
        exhibit: "Table 2",
        produced_by_job: "rep-job",
        output_files: ["outputs/comparison.csv"],
      },
    ],
    disagreements: [
      {
        id: "dis-cross-ch",
        chapter: "chapter-4",
        exhibit: "Table 2",
        reported: "0.01",
        computed: "0.09",
        status: "explained",
        hypotheses: [
          { side: "ours", statement: "Check formula", tested: true, outcome: "Checked SPSS formula for N=734" },
          { side: "draft", statement: "Check printed cell", tested: true, outcome: "Printed 0.01 in Table 2" },
        ],
        resolution: "Typo in table",
      },
      {
        id: "dis-bad-status",
        chapter: "chapter-3",
        exhibit: "p. 45",
        reported: "p = .036",
        computed: "p = .0425",
        status: "confirmed_draft_bug",
        hypotheses: [
          { side: "ours", statement: "Check F test", tested: true, outcome: "Exact p-value is 0.0425" },
          { side: "draft", statement: "Check prose", tested: true, outcome: "Printed p = .036 in prose" },
        ],
        resolution: "Typo",
      },
    ],
  };

  const dir = mkdtempSync(join(tmpdir(), "tw-gates-cross-"));
  try {
    const res = auditIncomingBundle(dir, bundle, manifest);
    assert.equal(res.downgradedDisagreements.length, 2);
    const cross = res.downgradedDisagreements.find((d) => d.id === "dis-cross-ch");
    assert.equal(cross?.gate, "unexecuted_job_output");
    const bad = res.downgradedDisagreements.find((d) => d.id === "dis-bad-status");
    assert.equal(bad?.gate, "invalid_status");
    assert.ok(res.warnings.some((w) => w.includes("Unrecognized disagreement status")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("buildPubBugHandoff omits empty printed/computed clauses in fallback summary", () => {
  const h1 = buildPubBugHandoff({
    doi: "10.7275/16776110",
    title: "Test Thesis",
    finding: {
      detector: "psych_efa_communality",
      label: "Communality mismatch (i01)",
      excerpt: "i01 0.66 0.01 0.04 0.48 0.52 1",
    },
  });
  assert.equal(h1.kind, "studio");
  assert.doesNotMatch(h1.studioPayload.summary, /vs computed ""/);
  assert.match(h1.studioPayload.summary, /printed "i01 0\.66/);

  const h2 = buildPubBugHandoff({
    doi: "10.12794/metadc1833438",
    title: "Test Thesis",
    disagreement: {
      id: "d-empty-rep",
      exhibit: "Table 1",
      reported: "",
      computed: "Exact chi2 = 74.19",
    },
  });
  assert.equal(h2.kind, "studio");
  assert.doesNotMatch(h2.studioPayload.summary, /printed ""/);
  assert.match(h2.studioPayload.summary, /computed "Exact chi2 = 74\.19"/);
});

test("buildPubBugHandoff strips internal [Gate: ...] annotations from outbound studio summary", () => {
  const hOnlyGate = buildPubBugHandoff({
    doi: "10.12794/metadc1404535",
    title: "Test Thesis",
    disagreement: {
      id: "d-gate-only",
      exhibit: "Table 5 (p. 26)",
      reported: "AIC = 330233.94",
      computed: "AIC = 329750.78",
      resolution:
        '[Gate: Unrecognized disagreement status "dissertation-error" (valid: open, explained, fixed_in_prose, fixed_in_code, deferred)]',
    },
  });
  assert.equal(hOnlyGate.kind, "studio");
  assert.doesNotMatch(hOnlyGate.studioPayload.summary, /\[Gate:/);
  assert.match(hOnlyGate.studioPayload.summary, /Table 5 \(p\. 26\): printed "AIC = 330233\.94" vs computed "AIC = 329750\.78"/);

  const hMixed = buildPubBugHandoff({
    doi: "10.12794/metadc1404535",
    title: "Test Thesis",
    disagreement: {
      id: "d-gate-mixed",
      exhibit: "Table 5 (p. 26)",
      reported: "AIC = 330233.94",
      computed: "AIC = 329750.78",
      resolution:
        "Table 5 prints CAIC under the AIC header. [Gate: Declared compute job output has not been executed locally yet]",
    },
  });
  assert.equal(hMixed.kind, "studio");
  assert.equal(hMixed.studioPayload.summary, "Table 5 prints CAIC under the AIC header.");
});

test("reference screener extracts only public citation IDs from .bib/text via WorkspaceStore and builds /screen handoff without leaking draft prose", async () => {
  const bibContent = [
    "@article{smith2020,",
    "  title = {Secret Draft Context Never Sent},",
    "  doi = {10.1038/nature12373},",
    "}",
    "@article{jones2021,",
    "  url = {https://doi.org/10.1016/s0140-6736(07)60669-2.},",
    "  note = {See also PMID: 32511404 and https://arxiv.org/abs/2401.12345v2},",
    "}",
  ].join("\n");

  const directIds = extractReferenceIdentifiers(bibContent);
  assert.deepEqual(directIds, [
    "10.1038/nature12373",
    "10.1016/s0140-6736(07)60669-2",
    "PMID:32511404",
    "10.48550/arXiv.2401.12345",
  ]);

  const store = new MemoryWorkspaceStore({
    "references.bib": bibContent,
    "chapters/ch1.md": [
      "# Confidential Unpublished Dissertation Chapter",
      "Private cohort notes from University Clinic.",
      "12500",
      "90210",
      "We cite (10.1055/a-2870-7457) and our own published preprint 10.12794/metadc1833419.",
    ].join("\n"),
    ".thesis-workbench/cache/ignored.txt": "10.9999/should-be-ignored",
  });

  const extracted = await extractProjectReferenceIdentifiersFromStore(store, {
    excludeDoi: "10.12794/metadc1833419",
  });
  assert.deepEqual(extracted.identifiers, [
    "10.1038/nature12373",
    "10.1016/s0140-6736(07)60669-2",
    "PMID:32511404",
    "10.48550/arXiv.2401.12345",
    "10.1055/a-2870-7457",
  ]);
  assert.equal(extracted.sources[0].path, "references.bib");
  assert.equal(extracted.sources[1].path, "chapters/ch1.md");

  // Standalone numbers in manuscript prose are NOT mistaken for PMIDs, while explicit identifiers list accepts bare numeric PMIDs
  assert.deepEqual(extractReferenceIdentifiers("Sample size\n12500\n90210\n"), []);
  assert.deepEqual(buildPubBugScreenHandoff({ identifiers: ["32511404"] }).identifiers, ["PMID:32511404"]);

  const screen = buildPubBugScreenHandoff({ identifiers: extracted.identifiers });
  assert.equal(screen.eligible, true);
  assert.equal(screen.kind, "screen");
  assert.equal(screen.count, 5);
  assert.equal(screen.truncatedInUrl, false);
  assert.ok(screen.url.startsWith("https://pubbug.org/screen?ids="));
  const decodedIds = decodeURIComponent(screen.url.split("?ids=")[1]);
  assert.equal(decodedIds, extracted.identifiers.join("\n"));
  assert.doesNotMatch(screen.url, /Confidential|Clinic|Secret|should-be-ignored|metadc1833419|12500|90210/i);

  // Empty input -> ineligible cleanly with helpful .bib/.ris guidance
  const empty = buildPubBugScreenHandoff({ text: "No citations in this unpublished draft." });
  assert.equal(empty.eligible, false);
  assert.equal(empty.count, 0);
  assert.match(empty.reason, /\.bib|\.ris/i);

  // Non-http(s) origin schemes are strictly rejected on both handoff builders
  const badScreenOrigin = buildPubBugScreenHandoff({
    identifiers: ["10.1038/nature12373"],
    origin: "javascript:alert(1)",
  });
  assert.equal(badScreenOrigin.eligible, false);
  assert.match(badScreenOrigin.reason, /http:\/\/ and https:\/\//i);

  const badHandoffOrigin = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    finding: { chapterId: "ch-1", page: 1, excerpt: "F(1, 437) = 4.14, p = .036" },
    origin: "javascript:alert(1)",
  });
  assert.equal(badHandoffOrigin.eligible, false);
  assert.match(badHandoffOrigin.reason, /http:\/\/ and https:\/\//i);

  // >maxUrlIds truncates URL safely while preserving full copyPayload
  const manyIds = Array.from({ length: 50 }, (_, i) => `10.1000/ref-${i + 1}`);
  const large = buildPubBugScreenHandoff({ identifiers: manyIds, maxUrlIds: 10 });
  assert.equal(large.eligible, true);
  assert.equal(large.count, 50);
  assert.equal(large.urlCount, 10);
  assert.equal(large.truncatedInUrl, true);
  assert.equal(large.copyPayload.split("\n").length, 50);
});
