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
  buildTypedProofFromFinding,
  BUNDLE_SCHEMA,
  extractDoiFromUrl,
  isValidPubBugDoi,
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
