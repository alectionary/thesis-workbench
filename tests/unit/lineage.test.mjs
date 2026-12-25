// @tier PORTABLE
// @module src/lineage.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { evaluateChapterStaleness } from "../../src/hash-graph.mjs";
import {
  attachUpstreamStaleness,
  evaluateJobLineage,
  hashJobInputsAndCommand,
} from "../../src/lineage.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeRel(rootDir, relPath, content) {
  const abs = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
}

test("hashJobInputsAndCommand deduplicates and sorts inputs and depends deterministically", async () => {
  const dir = makeTempDir("thesis-wb-lineage-hash-");
  try {
    writeRel(dir, "data/raw.csv", "x,y\n1,2\n");
    writeRel(dir, "scripts/model.py", "print('ok')\n");
    writeRel(dir, "scripts/helpers.py", "HELPER = 1\n");

    const h1 = await hashJobInputsAndCommand(dir, {
      id: "job-1",
      inputs: ["data/raw.csv", "scripts/helpers.py"],
      depends: ["scripts/model.py", "scripts/helpers.py"],
      command: ["python3", "scripts/model.py", "--seed", 42],
    });

    const h2 = await hashJobInputsAndCommand(dir, {
      id: "job-1",
      inputs: ["scripts/model.py"],
      depends: ["scripts/helpers.py", "data/raw.csv"],
      command: ["python3", "scripts/model.py", "--seed", "42"],
    });

    assert.deepEqual(h1.inputFiles, ["data/raw.csv", "scripts/helpers.py", "scripts/model.py"]);
    assert.deepEqual(h1.missingInputs, []);
    assert.equal(h1.inputsSha256, h2.inputsSha256);
    assert.equal(h1.commandSha256, h2.commandSha256);
    assert.equal(Object.keys(h1.inputHashes).length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("evaluateJobLineage covers never_run, in_sync, input/depends/command edits, and missing_inputs", async () => {
  const dir = makeTempDir("thesis-wb-lineage-eval-");
  try {
    writeRel(dir, "data/panel.csv", "id,val\n1,10\n");
    writeRel(dir, "code/fit.py", "BETA = 1.0\n");

    const job = {
      id: "job-fit",
      chapter: "ch-2",
      inputs: ["data/panel.csv"],
      depends: ["code/fit.py"],
      outputs: ["results/table2.csv"],
      command: ["python3", "code/fit.py", "--alpha", "0.05"],
    };

    // 1. never_run
    const neverRun = await evaluateJobLineage(dir, job);
    assert.equal(neverRun.jobId, "job-fit");
    assert.equal(neverRun.chapter, "ch-2");
    assert.equal(neverRun.state, "never_run");
    assert.equal(neverRun.inputsChanged, false);
    assert.equal(neverRun.commandChanged, false);
    assert.equal(neverRun.pinnedInputsSha256, null);
    assert.equal(neverRun.pinnedCommandSha256, null);
    assert.deepEqual(neverRun.missingInputs, []);

    // Pin hashes as if the job just ran => in_sync
    job.last_run_at = "2026-01-15T12:00:00Z";
    job.last_inputs_sha256 = neverRun.currentInputsSha256;
    job.last_command_sha256 = neverRun.currentCommandSha256;

    const inSync = await evaluateJobLineage(dir, job);
    assert.equal(inSync.state, "in_sync");
    assert.equal(inSync.inputsChanged, false);
    assert.equal(inSync.commandChanged, false);
    assert.equal(inSync.pinnedInputsSha256, inSync.currentInputsSha256);
    assert.equal(inSync.pinnedCommandSha256, inSync.currentCommandSha256);

    // 2. Editing a file in job.inputs triggers upstream_stale
    writeRel(dir, "data/panel.csv", "id,val\n1,99\n");
    const inputEdited = await evaluateJobLineage(dir, job);
    assert.equal(inputEdited.state, "upstream_stale");
    assert.equal(inputEdited.inputsChanged, true);
    assert.equal(inputEdited.commandChanged, false);

    // Re-pin after input edit => back to in_sync
    job.last_inputs_sha256 = inputEdited.currentInputsSha256;
    assert.equal((await evaluateJobLineage(dir, job)).state, "in_sync");

    // 3. Editing a file in job.depends triggers upstream_stale
    writeRel(dir, "code/fit.py", "BETA = 2.5\n");
    const dependsEdited = await evaluateJobLineage(dir, job);
    assert.equal(dependsEdited.state, "upstream_stale");
    assert.equal(dependsEdited.inputsChanged, true);
    assert.equal(dependsEdited.commandChanged, false);

    // Re-pin after depends edit => back to in_sync
    job.last_inputs_sha256 = dependsEdited.currentInputsSha256;
    assert.equal((await evaluateJobLineage(dir, job)).state, "in_sync");

    // 4. Editing job.command triggers upstream_stale
    job.command = ["python3", "code/fit.py", "--alpha", "0.01"];
    const cmdEdited = await evaluateJobLineage(dir, job);
    assert.equal(cmdEdited.state, "upstream_stale");
    assert.equal(cmdEdited.inputsChanged, false);
    assert.equal(cmdEdited.commandChanged, true);
    assert.notEqual(cmdEdited.currentCommandSha256, cmdEdited.pinnedCommandSha256);

    // Re-pin command => back to in_sync
    job.last_command_sha256 = cmdEdited.currentCommandSha256;
    assert.equal((await evaluateJobLineage(dir, job)).state, "in_sync");

    // 5. Removing an input triggers missing_inputs
    fs.unlinkSync(path.join(dir, "data/panel.csv"));
    const missing = await evaluateJobLineage(dir, job);
    assert.equal(missing.state, "missing_inputs");
    assert.deepEqual(missing.missingInputs, ["data/panel.csv"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("attachUpstreamStaleness upgrades pinned in_sync binding to upstream_stale and flips isStale", async () => {
  const dir = makeTempDir("thesis-wb-lineage-attach-");
  try {
    writeRel(dir, "chapters/ch1.tex", "Table 1 shows results.\n");
    writeRel(dir, "data/raw.csv", "a,b\n1,2\n");
    writeRel(dir, "scripts/make_table.py", "print('v1')\n");
    writeRel(dir, "results/table1.csv", "stat,val\nmean,1.5\n");
    writeRel(dir, "results/table2.csv", "stat,val\nsd,0.3\n");

    const chapter = {
      id: "ch-1",
      status: "verified",
      sources: ["chapters/ch1.tex"],
      supplements: [],
      bindings: [
        {
          exhibit: "Table 1",
          produced_by_job: "job-table1",
          output_files: ["results/table1.csv"],
          pinned_output_sha256: "",
        },
        {
          exhibit: "Table 2",
          output_files: ["results/table2.csv"],
          pinned_output_sha256: "",
        },
      ],
    };

    // Pin both outputs so evaluateChapterStaleness reports in_sync and isStale = false
    const initial = await evaluateChapterStaleness(dir, chapter);
    chapter.bindings[0].pinned_output_sha256 = initial.bindings[0].current_output_sha256;
    chapter.bindings[1].pinned_output_sha256 = initial.bindings[1].current_output_sha256;

    const job1 = {
      id: "job-table1",
      chapter: "ch-1",
      inputs: ["data/raw.csv"],
      depends: ["scripts/make_table.py"],
      outputs: ["results/table1.csv"],
      command: ["python3", "scripts/make_table.py"],
    };
    const job2 = {
      id: "job-table2",
      chapter: "ch-1",
      inputs: ["data/raw.csv"],
      depends: [],
      outputs: ["results/table2.csv"],
      command: ["python3", "scripts/make_table2.py"],
    };
    const unrelatedJob = {
      id: "job-other",
      chapter: "ch-9",
      inputs: ["data/missing_other.csv"],
      outputs: ["results/other.csv"],
      command: ["python3", "other.py"],
    };

    const h1 = await hashJobInputsAndCommand(dir, job1);
    job1.last_run_at = "2026-01-15T12:00:00Z";
    job1.last_inputs_sha256 = h1.inputsSha256;
    job1.last_command_sha256 = h1.commandSha256;

    const h2 = await hashJobInputsAndCommand(dir, job2);
    job2.last_run_at = "2026-01-15T12:00:00Z";
    job2.last_inputs_sha256 = h2.inputsSha256;
    job2.last_command_sha256 = h2.commandSha256;

    // Everything in sync initially
    const baseStaleness = await evaluateChapterStaleness(dir, chapter);
    assert.equal(baseStaleness.isStale, false);

    const synced = await attachUpstreamStaleness(dir, baseStaleness, [job1, job2, unrelatedJob]);
    assert.equal(synced.isStale, false);
    assert.equal(synced.upstreamStaleCount, 0);
    assert.equal(synced.bindings[0].state, "in_sync");
    assert.equal(synced.bindings[0].upstream_state, "in_sync");
    assert.equal(synced.bindings[0].upstream_job_id, "job-table1");
    assert.equal(synced.bindings[1].state, "in_sync");
    assert.equal(synced.bindings[1].upstream_state, "in_sync");
    assert.equal(synced.bindings[1].upstream_job_id, "job-table2");
    assert.deepEqual(
      synced.jobLineage.map((j) => j.jobId),
      ["job-table1", "job-table2"],
    );

    // Mutate job1's depends script without regenerating results/table1.csv
    writeRel(dir, "scripts/make_table.py", "print('v2')\n");
    const staleBase = await evaluateChapterStaleness(dir, chapter);
    assert.equal(staleBase.isStale, false);
    assert.equal(staleBase.bindings[0].state, "in_sync");

    const enriched = await attachUpstreamStaleness(dir, staleBase, [job1, job2, unrelatedJob]);
    assert.equal(enriched.isStale, true);
    assert.equal(enriched.upstreamStaleCount, 1);
    assert.equal(enriched.bindings[0].state, "upstream_stale");
    assert.equal(enriched.bindings[0].upstream_state, "upstream_stale");
    assert.equal(enriched.bindings[0].upstream_job_id, "job-table1");
    assert.equal(enriched.bindings[1].state, "in_sync");
    assert.equal(enriched.bindings[1].upstream_state, "in_sync");
    assert.equal(enriched.bindings[1].upstream_job_id, "job-table2");
    // Original staleness object was not mutated
    assert.equal(staleBase.isStale, false);
    assert.equal(staleBase.bindings[0].state, "in_sync");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("attachUpstreamStaleness preserves stale/missing_output states and handles unbound or missing_inputs jobs", async () => {
  const dir = makeTempDir("thesis-wb-lineage-edge-");
  try {
    writeRel(dir, "chapters/ch2.tex", "Chapter 2\n");
    writeRel(dir, "data/in1.csv", "a\n1\n");
    writeRel(dir, "results/out1.csv", "v\n1\n");
    writeRel(dir, "results/out2.csv", "v\n2\n");
    writeRel(dir, "results/out3.csv", "v\n3\n");

    const chapter = {
      id: "ch-2",
      status: "verified",
      sources: ["chapters/ch2.tex"],
      supplements: [],
      bindings: [
        {
          exhibit: "Already Stale Output",
          produced_by_job: "job-1",
          output_files: ["results/out1.csv"],
          pinned_output_sha256: "deadbeef",
        },
        {
          exhibit: "Missing Input Job",
          produced_by_job: "job-missing-in",
          output_files: ["results/out2.csv"],
          pinned_output_sha256: "",
        },
        {
          exhibit: "Unbound Exhibit",
          output_files: ["results/out3.csv"],
          pinned_output_sha256: "",
        },
      ],
    };

    const base = await evaluateChapterStaleness(dir, chapter);
    chapter.bindings[1].pinned_output_sha256 = base.bindings[1].current_output_sha256;
    chapter.bindings[2].pinned_output_sha256 = base.bindings[2].current_output_sha256;
    const pinnedBase = await evaluateChapterStaleness(dir, chapter);

    const job1 = {
      id: "job-1",
      chapter: "ch-2",
      inputs: ["data/in1.csv"],
      outputs: ["results/out1.csv"],
      command: ["python3", "run.py"],
      last_run_at: "2026-01-15T12:00:00Z",
      last_inputs_sha256: "old-hash-mismatch",
      last_command_sha256: "old-cmd-mismatch",
    };

    const jobMissingIn = {
      id: "job-missing-in",
      chapter: "ch-2",
      inputs: ["data/does-not-exist.csv"],
      outputs: ["results/out2.csv"],
      command: ["python3", "run2.py"],
      last_run_at: "2026-01-15T12:00:00Z",
      last_inputs_sha256: "some-hash",
    };

    const enriched = await attachUpstreamStaleness(dir, pinnedBase, [job1, jobMissingIn]);

    assert.equal(enriched.bindings[0].state, "stale");
    assert.equal(enriched.bindings[0].upstream_state, "upstream_stale");
    assert.equal(enriched.bindings[0].upstream_job_id, "job-1");

    assert.equal(enriched.bindings[1].state, "in_sync");
    assert.equal(enriched.bindings[1].upstream_state, "missing_inputs");
    assert.equal(enriched.bindings[1].upstream_job_id, "job-missing-in");

    assert.equal(enriched.bindings[2].state, "in_sync");
    assert.equal(enriched.bindings[2].upstream_state, null);
    assert.equal(enriched.bindings[2].upstream_job_id, null);

    assert.equal(enriched.upstreamStaleCount, 2);
    assert.equal(enriched.isStale, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("attachUpstreamStaleness picks highest severity across competing jobs and normalizes relative output paths", async () => {
  const dir = makeTempDir("thesis-wb-lineage-prio-");
  try {
    writeRel(dir, "chapters/ch1.md", "Chapter 1\n");
    writeRel(dir, "data/in.csv", "x\n1\n");
    writeRel(dir, "results/shared.csv", "a\n1\n");

    const chapter = {
      id: "ch-1",
      status: "verified",
      sources: ["chapters/ch1.md"],
      supplements: [],
      bindings: [
        {
          exhibit: "Shared Table",
          output_files: ["./results/shared.csv"],
          pinned_output_sha256: "",
        },
      ],
    };

    const initial = await evaluateChapterStaleness(dir, chapter);
    chapter.bindings[0].pinned_output_sha256 = initial.bindings[0].current_output_sha256;
    const pinned = await evaluateChapterStaleness(dir, chapter);

    const h = await hashJobInputsAndCommand(dir, {
      inputs: ["data/in.csv"],
      command: ["node", "ok.mjs"],
    });
    const cleanJob = {
      id: "job-clean",
      chapter: "ch-1",
      inputs: ["data/in.csv"],
      outputs: ["results\\shared.csv"],
      command: ["node", "ok.mjs"],
      last_run_at: "2026-01-15T12:00:00Z",
      last_inputs_sha256: h.inputsSha256,
      last_command_sha256: h.commandSha256,
    };
    const staleJob = {
      id: "job-stale",
      chapter: "ch-1",
      inputs: ["data/in.csv"],
      outputs: ["results/shared.csv"],
      command: ["node", "changed.mjs"],
      last_run_at: "2026-01-15T12:00:00Z",
      last_inputs_sha256: h.inputsSha256,
      last_command_sha256: "stale-command-hash",
    };

    const enriched = await attachUpstreamStaleness(dir, pinned, [cleanJob, staleJob]);
    assert.equal(enriched.bindings[0].state, "upstream_stale");
    assert.equal(enriched.bindings[0].upstream_job_id, "job-stale");
    assert.equal(enriched.isStale, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
