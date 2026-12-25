import assert from "node:assert/strict";
import test from "node:test";
import { parseYaml, stringifyYaml } from "../src/yaml.mjs";

test("parseYaml and stringifyYaml round-trip a full thesis.yaml manifest", () => {
  const sample = {
    schema_version: 1,
    mode: "author_draft",
    title: "Multilevel Models: Missing Data & Robustness",
    author: "J. Doe",
    root_document: "main.tex",
    engine: { pubbug_bin: "auto", allow_network: false },
    chapters: [
      {
        id: "ch1-intro",
        title: "Chapter 1: Intro",
        status: "verified",
        sources: ["chapters/ch1.tex"],
        supplements: [],
        checks: ["inventory", "audit"],
        bindings: [
          {
            exhibit: "Table 1.1",
            output_files: ["outputs/t1.csv"],
            pinned_output_sha256: "abc123",
          },
        ],
        lean_dirs: [],
      },
    ],
    invariants: {
      expected_samples: [{ label: "Cohort", n: 412, chapters: ["ch1-intro"] }],
      allow_partial_chapters: true,
    },
    blockers: [],
    disagreements: [],
  };

  const yamlText = stringifyYaml(sample);
  const parsed = parseYaml(yamlText);
  assert.deepEqual(parsed, sample);
});

test("parseYaml handles comments, inline arrays, booleans, numbers, and replication plans", () => {
  const raw = `
# Replication plan header
schema_version: 1
dissertation: "Koziol (2020). Example Thesis."
source_locator: "sources/thesis.pdf"
parts:
  - id: ch4-grid
    kind: condition
    label: "Chapter 4 crossed settings"
    headline: true
    design_count: 208
    run_count: 208
    status: replicated
    evidence: ["simulation/outputs/grid.csv"] # inline comment
removals: []
`;
  const parsed = parseYaml(raw);
  assert.equal(parsed.schema_version, 1);
  assert.equal(parsed.parts.length, 1);
  assert.equal(parsed.parts[0].id, "ch4-grid");
  assert.equal(parsed.parts[0].headline, true);
  assert.equal(parsed.parts[0].design_count, 208);
  assert.deepEqual(parsed.parts[0].evidence, ["simulation/outputs/grid.csv"]);
  assert.deepEqual(parsed.removals, []);
});

test("parseYaml handles PyYAML multiline wrapped scalars, block chomping, multiline flow arrays, and anchors/aliases", () => {
  const raw = `
schema_version: 1
dissertation: 'Chen, D. (2021). Statistical mediation analysis
  in regression discontinuity design (Doctoral dissertation).
  Adviser''s note included.'
parts:
- id: ch-4
  plan: Account for every chapter and
    run the full simulation design.
  covers: [study-dissertation, ch-4,
           rq-3, pe-table-4-8]
  notes: >-
    Folded block scalar
    with chomping indicator.
  reported_to_person: &id001
    date: '2026-11-08'
    summary: Confirmed restricted data
      cannot be shared.
- id: ch-5
  reported_to_person: *id001
`;
  const parsed = parseYaml(raw);
  assert.equal(parsed.schema_version, 1);
  assert.match(parsed.dissertation, /Adviser's note included\.$/);
  assert.equal(parsed.parts.length, 2);
  assert.equal(parsed.parts[0].plan, "Account for every chapter and run the full simulation design.");
  assert.deepEqual(parsed.parts[0].covers, ["study-dissertation", "ch-4", "rq-3", "pe-table-4-8"]);
  assert.equal(parsed.parts[0].notes, "Folded block scalar with chomping indicator.");
  assert.deepEqual(parsed.parts[1].reported_to_person, parsed.parts[0].reported_to_person);
});
