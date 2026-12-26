// @tier CONTRACT
// @module src/pubbug-handoff.mjs <-> dnncha/pubbug src/lib/handoff.ts
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { requireLivePubBug, resolveLivePubBugBin } from "../helpers/pubbug-locator.mjs";
import { buildPubBugHandoff } from "../helpers/sut-domain.mjs";

const SAMPLE_PROOF_CASES = [
  { name: "F round parens", excerpt: "Primary ANOVA gave F(2, 145) = 6.84, p = .041 in Table 3." },
  { name: "F square brackets", excerpt: "Interaction contrast F[1, 1189] = 0.851, p < .001." },
  { name: "t test", excerpt: "Treatment difference t[38] = 4.20, p = 0.45." },
  { name: "chi2 test", excerpt: "Goodness of fit chi2(4) = 18.6, p = .048." },
  { name: "correlation r", excerpt: "Scale correlation r(118) = -0.42, p >= .05." },
  { name: "z test", excerpt: " Sobel test gave z = 3.25, p <= .002." },
];

test("[Offline Schema] buildPubBugHandoff produces DraftSchema & StudioImportSchema-compatible fields across all 5 proof methods", () => {
  for (const tc of SAMPLE_PROOF_CASES) {
    const res = buildPubBugHandoff({
      doi: "10.12794/metadc1833419",
      title: "Sample Dissertation (2024)",
      finding: { chapterId: "ch-3", page: 42, detector: "statcheck", excerpt: tc.excerpt },
    });
    assert.equal(res.eligible, true, tc.name);
    assert.equal(res.kind, "contribute", tc.name);
    const hash = new URL(res.url).hash;
    assert.ok(hash.startsWith("#draft="), tc.name);
    const parsed = JSON.parse(Buffer.from(hash.slice("#draft=".length), "base64url").toString("utf8"));
    assert.equal(parsed.doi, "10.12794/metadc1833419");
    assert.ok(["F", "t", "chi2", "r", "z"].includes(parsed.proof.method));
    assert.ok(["=", "<", ">", "<=", ">="].includes(parsed.proof.operator));
    assert.ok(Array.isArray(parsed.proof.inputs) && parsed.proof.inputs.every(Number.isFinite));
  }

  const studioRes = buildPubBugHandoff({
    doi: "10.12794/metadc1833419",
    title: "Sample Dissertation (2024)",
    disagreement: {
      id: "dis-1",
      exhibit: "Table 2 (p. 66)",
      reported: "CFI = 0.961",
      computed: "CFI = 0.912",
      resolution: "Refit from printed covariance matrix differs in CFI.",
    },
  });
  assert.equal(studioRes.eligible, true);
  assert.equal(studioRes.kind, "studio");
  const studioHash = new URL(studioRes.url).hash;
  assert.ok(studioHash.startsWith("#import="));
});

const liveBin = resolveLivePubBugBin();
const liveRoot = liveBin ? resolve(dirname(liveBin), "..") : null;
const liveLoadEngine = liveRoot ? resolve(liveRoot, "scripts", "load-engine.mjs") : null;
const liveHandoffTs = liveRoot ? resolve(liveRoot, "src", "lib", "handoff.ts") : null;
const hasLiveHandoff = Boolean(liveLoadEngine && existsSync(liveLoadEngine) && liveHandoffTs && existsSync(liveHandoffTs));

if (!hasLiveHandoff && requireLivePubBug()) {
  test("[Live PubBug Zod Handoff] requires local PubBug checkout with src/lib/handoff.ts when PUBBUG_REQUIRE_LIVE=1", () => {
    assert.fail("Expected local PubBug checkout with scripts/load-engine.mjs and src/lib/handoff.ts.");
  });
} else {
  test(
    "[Live PubBug Zod Handoff] decodeDraftHandoff and decodeStudioImport accept every Thesis Workbench handoff URL",
    { skip: hasLiveHandoff ? false : "No local PubBug checkout found (set PUBBUG_BIN to enable live Zod parity)" },
    async () => {
      const { require: tsReq } = await import(pathToFileURL(liveLoadEngine).href);
      const handoffLib = tsReq(liveHandoffTs);
      assert.equal(typeof handoffLib.decodeDraftHandoff, "function");
      assert.equal(typeof handoffLib.decodeStudioImport, "function");

      for (const tc of SAMPLE_PROOF_CASES) {
        const res = buildPubBugHandoff({
          doi: "10.12794/metadc1833419",
          title: "Sample Dissertation (2024)",
          finding: { chapterId: "ch-3", page: 42, detector: "statcheck", excerpt: tc.excerpt },
        });
        const decoded = handoffLib.decodeDraftHandoff(new URL(res.url).hash);
        assert.ok(decoded, `Live decodeDraftHandoff rejected ${tc.name}: ${res.url}`);
        assert.equal(decoded.doi, "10.12794/metadc1833419");
        assert.deepEqual(decoded.proof, res.draft.proof);
      }

      const studioRes = buildPubBugHandoff({
        doi: "10.12794/metadc1833419",
        title: "Sample Dissertation (2024)",
        disagreement: {
          id: "dis-1",
          exhibit: "Table 2 (p. 66)",
          reported: "CFI = 0.961",
          computed: "CFI = 0.912",
          resolution: "Refit from printed covariance matrix differs in CFI.",
          hypotheses: [
            { side: "ours", statement: "Check ML vs MLM scaling", tested: true, outcome: "Tested both estimators in lavaan" },
            { side: "draft", statement: "Printed table value from unrefined model", tested: true, outcome: "Matches Model 1" },
          ],
        },
      });
      const decodedStudio = handoffLib.decodeStudioImport(new URL(studioRes.url).hash);
      assert.ok(decodedStudio, `Live decodeStudioImport rejected studio URL: ${studioRes.url}`);
      assert.equal(decodedStudio.doi, "10.12794/metadc1833419");
      assert.equal(decodedStudio.verdict, "discrepancy");
    },
  );
}
