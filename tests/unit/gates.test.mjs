// @tier PORTABLE
// @module src/gates.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  auditIncomingBundle,
  BUNDLE_SCHEMA,
  evaluateTwoHypothesisRubric,
  scanOutboundEgress,
} from "../helpers/sut-domain.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("scanOutboundEgress passes clean summary statistics text untouched", () => {
  const cleanPrompt = [
    "Project: Psychometric Validation Dissertation",
    "Summary statistics only (N = 412):",
    "CFI = 0.961, RMSEA = 0.042, chi2(48) = 82.4, p = 0.0014.",
    "Contact placeholder: reviewer@" + "example.org and bot@" + "users.noreply.github.com.",
    "Small 3-row illustrative table:",
    "participant_id,score",
    "P01,4.2",
    "P02,3.8",
    "P03,4.5",
  ].join("\n");

  const res = scanOutboundEgress(cleanPrompt);
  assert.equal(res.clean, true);
  assert.equal(res.highSeverityCount, 0);
  assert.deepEqual(res.findings, []);
  assert.equal(res.redactedText, cleanPrompt);
});

test("scanOutboundEgress detects and redacts Unix and Windows home paths", () => {
  const unixPath = ["", "Users", "alice", "thesis", "data.csv"].join("/");
  const linuxPath = ["", "home", "bob", "dissertation", "model.R"].join("/");
  const winPath = ["C:", "Users", "carol", "Documents", "raw.csv"].join("\\");
  const text = `Inputs: ${unixPath}, ${linuxPath}, and ${winPath}`;

  const res = scanOutboundEgress(text);
  assert.equal(res.clean, false);
  assert.equal(res.highSeverityCount, 0);
  const pathFinding = res.findings.find((f) => f.kind === "personal_home_path");
  assert.ok(pathFinding);
  assert.equal(pathFinding.count, 3);
  assert.equal(pathFinding.severity, "MEDIUM");
  assert.doesNotMatch(res.redactedText, /alice|bob|carol/);
  assert.equal(
    res.redactedText,
    "Inputs: [REDACTED_HOME_PATH]/thesis/data.csv, [REDACTED_HOME_PATH]/dissertation/model.R, and [REDACTED_HOME_PATH]/Documents\\raw.csv",
  );
});

test("scanOutboundEgress detects and redacts API secrets, Bearer tokens, SSNs, and non-allowed emails", () => {
  const fakeGoogleKey = "AIza" + "SyAbCdEfGhIjKlMnOpQrStUvWxYz1234";
  const fakeOpenAiKey = "sk-" + "proj_abcdefghijklmnopqrstuvwxyz123456";
  const fakeGhToken = "ghp_" + "1234567890abcdefghij1234567890ab";
  const fakeBearer = "Bearer " + "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc123";
  const fakeSsn = ["123", "45", "6789"].join("-");
  const privateEmail = ["jane.doe", "university.edu"].join("@");
  const allowedEmail = ["author", "example.com"].join("@");

  const text = [
    `Key1=${fakeGoogleKey}`,
    `Key2=${fakeOpenAiKey}`,
    `Key3=${fakeGhToken}`,
    `Auth: ${fakeBearer}`,
    `SSN: ${fakeSsn}`,
    `Private: ${privateEmail}`,
    `Allowed: ${allowedEmail}`,
  ].join("\n");

  const res = scanOutboundEgress(text);
  assert.equal(res.clean, false);
  assert.equal(res.highSeverityCount, 2);

  const secretFinding = res.findings.find((f) => f.kind === "api_secret_token");
  assert.ok(secretFinding);
  assert.equal(secretFinding.severity, "HIGH");
  assert.equal(secretFinding.count, 4);

  const ssnFinding = res.findings.find((f) => f.kind === "ssn_pattern");
  assert.ok(ssnFinding);
  assert.equal(ssnFinding.severity, "HIGH");
  assert.equal(ssnFinding.count, 1);

  const emailFinding = res.findings.find((f) => f.kind === "email_address");
  assert.ok(emailFinding);
  assert.equal(emailFinding.severity, "MEDIUM");
  assert.equal(emailFinding.count, 1);

  assert.doesNotMatch(res.redactedText, /AIza|sk-proj|ghp_|eyJhbGci|123-45-6789|jane\.doe/);
  assert.match(res.redactedText, /\[REDACTED_SECRET\]/);
  assert.match(res.redactedText, /\[REDACTED_SSN\]/);
  assert.match(res.redactedText, /\[REDACTED_EMAIL\]/);
  assert.ok(res.redactedText.includes(allowedEmail));
});

test("scanOutboundEgress supports custom allowedDomains including subdomains", () => {
  const subEmail = ["chair", "stat.uni.example"].join("@");
  const otherEmail = ["person", "outside.test"].join("@");
  const res = scanOutboundEgress(`Emails: ${subEmail} and ${otherEmail}`, {
    allowedDomains: ["uni.example"],
  });
  assert.equal(res.clean, false);
  assert.ok(res.redactedText.includes(subEmail));
  assert.doesNotMatch(res.redactedText, /outside\.test/);
});

test("scanOutboundEgress flags raw participant CSV and TSV tables of >= 8 rows as HIGH severity", () => {
  const csvRows = [
    "participant_id,age,score",
    ...Array.from({ length: 8 }, (_, idx) => `P0${idx + 1},${20 + idx},${80 + idx}`),
  ].join("\n");

  const csvRes = scanOutboundEgress(`Attached raw data:\n${csvRows}\n`);
  assert.equal(csvRes.clean, false);
  assert.equal(csvRes.highSeverityCount, 1);
  const tableFinding = csvRes.findings.find((f) => f.kind === "raw_participant_table");
  assert.ok(tableFinding);
  assert.equal(tableFinding.severity, "HIGH");
  assert.equal(tableFinding.count, 1);
  assert.match(tableFinding.sample, /participant_id/);
  assert.ok(csvRes.redactedText.includes("P01,20,80"), "Table should be flagged rather than silently mangled");

  const tsvRows = [
    "Student ID\tFirst Name\tDOB\tGPA",
    ...Array.from({ length: 9 }, (_, idx) => `S${idx + 1}\tPerson${idx + 1}\t2000-01-0${idx + 1}\t3.${idx}`),
  ].join("\n");

  const tsvRes = scanOutboundEgress(tsvRows);
  assert.equal(tsvRes.clean, false);
  assert.equal(tsvRes.highSeverityCount, 1);
  const tsvFinding = tsvRes.findings.find((f) => f.kind === "raw_participant_table");
  assert.ok(tsvFinding);
  assert.equal(tsvFinding.severity, "HIGH");
  assert.match(tsvFinding.sample, /TSV/);

  const shortCsv = [
    "subject_id,score",
    ...Array.from({ length: 7 }, (_, idx) => `S${idx + 1},${idx}`),
  ].join("\n");
  assert.equal(scanOutboundEgress(shortCsv).clean, true);
});

test("evaluateTwoHypothesisRubric passes valid closed disagreements and rejects incomplete or trivial H1 checks", () => {
  const validClosed = {
    id: "dis-1",
    status: "explained",
    hypotheses: [
      {
        side: "ours",
        statement: "4-decimal rounding in reported p-value",
        tested: true,
        outcome: "Matches reported 0.0024 when rounded to 4 decimals",
      },
      {
        side: "draft",
        statement: "Transcription error in results prose",
        tested: true,
        outcome: "Refuted by rounding check",
      },
    ],
  };
  assert.deepEqual(evaluateTwoHypothesisRubric(validClosed), { passed: true, reasons: [] });

  const validCheckSide = {
    id: "dis-check",
    status: "fixed_in_code",
    hypotheses: [
      {
        side: "check",
        statement: "Degrees of freedom mis-specified in refit script",
        tested: true,
        outcome: "Using df=118 reproduces printed t-statistic exactly",
      },
      {
        side: "draft",
        statement: "Printed statistic is wrong",
      },
    ],
  };
  assert.deepEqual(evaluateTwoHypothesisRubric(validCheckSide), { passed: true, reasons: [] });

  const onlyOne = evaluateTwoHypothesisRubric({
    status: "explained",
    hypotheses: [{ side: "ours", statement: "Only one", tested: true, outcome: "Substantive check" }],
  });
  assert.equal(onlyOne.passed, false);
  assert.ok(onlyOne.reasons.some((r) => /at least two/i.test(r)));

  const missingOurs = evaluateTwoHypothesisRubric({
    status: "explained",
    hypotheses: [
      { side: "draft", statement: "Author error", tested: true, outcome: "Substantive check" },
      { side: "source", statement: "OCR error", tested: true, outcome: "Substantive check" },
    ],
  });
  assert.equal(missingOurs.passed, false);
  assert.ok(missingOurs.reasons.some((r) => /side "ours"/i.test(r)));

  const untested = evaluateTwoHypothesisRubric({
    status: "fixed_in_prose",
    hypotheses: [
      { side: "ours", statement: "Check formula", tested: false, outcome: "Did not run yet" },
      { side: "draft", statement: "Author typo" },
    ],
  });
  assert.equal(untested.passed, false);
  assert.ok(untested.reasons.some((r) => /tested/i.test(r)));

  for (const badOutcome of ["", "no", "yes", "checked", "Checked.", "ok", "n/a", "none", "pass", "fail", "short"]) {
    const res = evaluateTwoHypothesisRubric({
      status: "explained",
      hypotheses: [
        { side: "ours", statement: "Check estimator", tested: true, outcome: badOutcome },
        { side: "draft", statement: "Draft transcription error" },
      ],
    });
    assert.equal(res.passed, false, `Expected outcome ${JSON.stringify(badOutcome)} to fail rubric`);
    assert.ok(res.reasons.some((r) => /substantive/i.test(r)));
  }

  const emptyOther = evaluateTwoHypothesisRubric({
    status: "explained",
    hypotheses: [
      { side: "ours", statement: "Check scaling", tested: true, outcome: "Confirmed scaling mismatch" },
      { side: "draft", statement: "   " },
    ],
  });
  assert.equal(emptyOther.passed, false);
  assert.ok(emptyOther.reasons.some((r) => /competing hypothesis/i.test(r)));

  const openDis = evaluateTwoHypothesisRubric({
    status: "open",
    hypotheses: [
      { side: "ours", statement: "Check estimator", tested: false, outcome: "" },
      { side: "draft", statement: "Possible typo" },
    ],
  });
  assert.deepEqual(openDis, { passed: true, reasons: [] });

  const nonStrict = evaluateTwoHypothesisRubric(
    {
      status: "explained",
      hypotheses: [
        { side: "ours", statement: "Check", tested: false, outcome: "no" },
        { side: "draft", statement: "" },
      ],
    },
    { strict: false },
  );
  assert.deepEqual(nonStrict, { passed: true, reasons: [] });
});

test("auditIncomingBundle downgrades rubric failures and unexecuted job outputs without mutating input", () => {
  const dir = makeTempDir("thesis-wb-gates-");
  try {
    const manifest = {
      chapters: [
        { id: "ch-1", title: "Chapter 1" },
        { id: "ch-2", title: "Chapter 2" },
      ],
      disagreements: [],
    };

    const incoming = {
      schema: BUNDLE_SCHEMA,
      summary: "Refit script and triage proposals",
      files: [{ path: "simulation/refit.R", content: "cat('fit\\n')\n" }],
      jobs: [
        {
          id: "refit-ch1",
          chapter: "ch-1",
          command: ["Rscript", "simulation/refit.R"],
          inputs: ["simulation/refit.R"],
          outputs: ["outputs/comparison.csv"],
        },
      ],
      disagreements: [
        {
          id: "dis-unexecuted",
          chapter: "ch-1",
          exhibit: "Table 1.2",
          reported: "CFI = 0.95",
          computed: "CFI = 0.91",
          status: "fixed_in_prose",
          hypotheses: [
            {
              side: "ours",
              statement: "MLR vs ML estimator difference",
              tested: true,
              outcome: "Tested both ML and MLR estimators in refit script",
            },
            {
              side: "draft",
              statement: "Reported CFI transcribed from wrong model",
              tested: true,
              outcome: "Matches unrefined model",
            },
          ],
          resolution: "Refit showed mismatch.",
        },
        {
          id: "dis-bad-rubric",
          chapter: "ch-2",
          exhibit: "Table 2.1",
          reported: "p = 0.04",
          computed: "p = 0.09",
          status: "explained",
          hypotheses: [
            { side: "ours", statement: "Check rounding", tested: true, outcome: "checked" },
            { side: "draft", statement: "Typo" },
          ],
          resolution: "Checked it.",
        },
        {
          id: "dis-cross-ref",
          chapter: "ch-2",
          exhibit: "outputs/comparison.csv",
          reported: "RMSEA = 0.05",
          computed: "RMSEA = 0.07",
          status: "explained",
          hypotheses: [
            {
              side: "ours",
              statement: "Check covariance input scaling",
              tested: true,
              outcome: "Verified scaling factor matches printed SDs",
            },
            {
              side: "draft",
              statement: "Printed RMSEA from older run",
            },
          ],
          resolution: "See outputs/comparison.csv for details.",
        },
      ],
    };

    const originalSnapshot = JSON.stringify(incoming);
    const audited = auditIncomingBundle(dir, incoming, manifest);

    assert.equal(JSON.stringify(incoming), originalSnapshot);
    assert.equal(audited.downgradedDisagreements.length, 3);
    assert.equal(audited.warnings.length, 3);
    for (const d of audited.bundle.disagreements) {
      assert.equal(d.status, "open");
      assert.match(d.resolution, /\[Gate:/);
    }
    assert.match(
      audited.bundle.disagreements[0].resolution,
      /Refit showed mismatch\.\s+\[Gate: Declared compute job output has not been executed locally yet\]/,
    );
    assert.equal(audited.downgradedDisagreements[0].gate, "unexecuted_job_output");
    assert.equal(audited.downgradedDisagreements[1].gate, "two_hypothesis_rubric");
    assert.equal(audited.downgradedDisagreements[2].gate, "unexecuted_job_output");

    // Re-auditing a bundle whose resolution already includes [Gate: ...] is idempotent
    const reAudited = auditIncomingBundle(dir, {
      ...audited.bundle,
      disagreements: audited.bundle.disagreements.map((d) => ({ ...d, status: "explained" })),
    }, manifest);
    const gateMatches = reAudited.bundle.disagreements[1].resolution.match(/\[Gate:/g) || [];
    assert.equal(gateMatches.length, 1);

    assert.equal(audited.aiDisclosure.touchedByAi, true);
    assert.match(audited.aiDisclosure.appliedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(audited.aiDisclosure.summary, "Refit script and triage proposals");
    assert.equal(audited.aiDisclosure.filesWrittenCount, 1);
    assert.equal(audited.aiDisclosure.downgradedCount, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("auditIncomingBundle allows valid inline rounding triage when job has outputs: [] or output exists on disk", () => {
  const dir = makeTempDir("thesis-wb-gates-ok-");
  try {
    fs.mkdirSync(path.join(dir, "outputs"), { recursive: true });
    fs.writeFileSync(path.join(dir, "outputs", "existing.csv"), "metric,val\ncfi,0.95\n", "utf8");

    const manifest = {
      chapters: [
        { id: "ch-1", title: "Chapter 1" },
        { id: "ch-2", title: "Chapter 2" },
      ],
    };

    const bundle = {
      schema: BUNDLE_SCHEMA,
      summary: "Inline rounding check with stub script + existing output",
      files: [{ path: "simulation/verify_pilot.R", content: "cat('ok\\n')\n" }],
      jobs: [
        {
          id: "verify-pilot-r",
          chapter: "ch-1",
          command: ["Rscript", "simulation/verify_pilot.R"],
          inputs: ["simulation/verify_pilot.R"],
          outputs: [],
        },
        {
          id: "existing-fit-r",
          chapter: "ch-2",
          command: ["Rscript", "simulation/fit.R"],
          inputs: ["simulation/fit.R"],
          outputs: ["outputs/existing.csv"],
        },
      ],
      disagreements: [
        {
          id: "dis-pilot-rounding",
          chapter: "ch-1",
          exhibit: "Pilot t-test",
          reported: "p = 0.0024",
          computed: "p = 0.00241",
          status: "explained",
          hypotheses: [
            { side: "ours", statement: "Rounding to 4 decimals", tested: true, outcome: "Matches printed value at 4 decimals" },
            { side: "draft", statement: "Typo in text", tested: true, outcome: "Refuted by rounding verification" },
          ],
          resolution: "4-decimal rounding; consistent.",
        },
        {
          id: "dis-existing-output",
          chapter: "ch-2",
          exhibit: "Table 2.1",
          reported: "CFI = 0.95",
          computed: "CFI = 0.950",
          status: "explained",
          hypotheses: [
            { side: "ours", statement: "Trailing zero formatting", tested: true, outcome: "Matches outputs/existing.csv" },
            { side: "draft", statement: "Value mismatch" },
          ],
          resolution: "Matches outputs/existing.csv.",
        },
      ],
    };

    const audited = auditIncomingBundle(dir, bundle, manifest);
    assert.equal(audited.downgradedDisagreements.length, 0);
    assert.deepEqual(audited.warnings, []);
    assert.equal(audited.bundle.disagreements[0].status, "explained");
    assert.equal(audited.bundle.disagreements[1].status, "explained");
    assert.equal(audited.aiDisclosure.downgradedCount, 0);
    assert.equal(audited.aiDisclosure.filesWrittenCount, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
