// @tier CONTRACT
// @module src/pubbug-adapter.mjs, tests/helpers/fake-pubbug-adapter.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { registerEngineContractSuite } from "../helpers/engine-contract-suite.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { requireLivePubBug, resolveLivePubBugBin } from "../helpers/pubbug-locator.mjs";
import { isPubBugTarget, resolvePubBugRoot } from "../helpers/sut-target.mjs";
import { PubBugAdapter } from "../helpers/sut-workflow.mjs";

// 1. Offline FakePubBugAdapter always runs
registerEngineContractSuite("FakePubBugAdapter", () => new FakePubBugAdapter());

// 2. Live dnncha-pubbug parity runs whenever a local PubBug checkout exists (or in-process under SUT_TARGET=pubbug)
if (isPubBugTarget()) {
  const rootDir = resolvePubBugRoot();
  registerEngineContractSuite("InProcessPubBugEngineAdapter", () => new PubBugAdapter({ rootDir }));
} else {
  const liveBin = resolveLivePubBugBin();
  if (!liveBin && requireLivePubBug()) {
    test("[Live PubBugAdapter] requires live PubBug binary when PUBBUG_BIN or PUBBUG_REQUIRE_LIVE=1 is set", () => {
      assert.fail("Expected local PubBug CLI (PUBBUG_BIN or sibling checkout), but none was found.");
    });
  } else {
    registerEngineContractSuite(
      "Live PubBugAdapter",
      () => new PubBugAdapter({ pubbugBin: liveBin }),
      { skipReason: liveBin ? null : "No local PubBug checkout found (set PUBBUG_BIN to enable live parity)" },
    );
  }
}
