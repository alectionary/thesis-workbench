// @tier CONTRACT
// @module src/workspace-store.mjs, src/node-workspace-store.mjs, src/*-core.mjs
import assert from "node:assert/strict";
import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  attachUpstreamStaleness,
  attachUpstreamStalenessFromStore,
  auditIncomingBundle,
  auditIncomingBundleFromStore,
  buildPubBugHandoff,
  BUNDLE_SCHEMA,
  computeChapterCacheKey,
  computeChapterCacheKeyAsync,
  evaluateChapterStaleness,
  evaluateChapterStalenessFromStore,
  evaluateJobLineage,
  evaluateJobLineageFromStore,
  extractProjectReferenceIdentifiersFromStore,
  hashFilesCombined,
  hashFilesCombinedFromStore,
  MemoryWorkspaceStore,
  NodeWorkspaceStore,
  resolveContainedRelPath,
  scanProjectPreflight,
  scanProjectPreflightFromStore,
  sha256Bytes,
  sha256Text,
  sha256TextAsync,
  toBase64UrlUtf8,
} from "../helpers/sut-domain.mjs";
import {
  exportStandardArtifact,
  generateDossierMarkdown,
  getProjectStatus,
  initProject,
  renderDossierMarkdown,
  renderStandardArtifact,
} from "../helpers/sut-workflow.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { withTempDir, writeFixtureFiles } from "../helpers/workspace-fixtures.mjs";

test("MemoryWorkspaceStore (browser-pure) and NodeWorkspaceStore (CLI) produce identical hashes, staleness, lineage, preflight, and gate outcomes", async () => {
  await withTempDir("thesis-wb-dual-store-", async (dir) => {
    const fixtureFiles = {
      "chapters/ch1.md": [
        "# Chapter 1: Empirical",
        "",
        "Table 1.1 summarizes N = 120 cases.",
        "12500",
        "We cite 10.1055/a-2870-7457 and own preprint 10.12794/metadc1833419.",
      ].join("\n"),
      "references.bib": "@article{k, doi = {10.1038/nature12373}, note = {PMID: 32511404}}\n",
      "data/clean.csv": "id,y\n1,2.5\n2,3.1\n",
      "scripts/fit.R": 'df <- read.csv("data/clean.csv")\nx <- rnorm(10)\n',
      "scripts/missing_ref.py": 'import pandas as pd\ndf = pd.read_csv("data/missing.csv")\n',
      "outputs/table1.csv": "term,est\nintercept,1.25\n",
    };
    writeFixtureFiles(dir, fixtureFiles);

    const memStore = new MemoryWorkspaceStore(fixtureFiles);
    const nodeStore = new NodeWorkspaceStore(dir);

    // 1. Web Crypto SHA-256 matches Node crypto SHA-256 byte-for-byte
    const sampleText = "Unicode test: α = 0.05, χ²(2) = 9.41, p ≤ .01 — Table 1";
    assert.equal(await sha256TextAsync(sampleText), sha256Text(sampleText));
    assert.equal(
      toBase64UrlUtf8(sampleText),
      Buffer.from(sampleText, "utf8").toString("base64url"),
    );

    // 2. listFiles & combined hashing match across MemoryWorkspaceStore and NodeWorkspaceStore
    assert.deepEqual(await memStore.listFiles(), await nodeStore.listFiles());
    const rels = ["chapters/ch1.md", "outputs/table1.csv", "outputs/absent.csv"];
    const memHash = await hashFilesCombinedFromStore(memStore, rels);
    const nodeHash = await hashFilesCombined(dir, rels);
    assert.deepEqual(memHash, nodeHash);

    // 3. Cache key async (Web Crypto) matches sync (Node crypto)
    const cacheOpts = {
      chapterId: "ch1",
      sourcesSha256: memHash.combinedSha256,
      supplementsSha256: "abc123",
      checks: ["audit", "inventory"],
      engineHash: "0123456789abcdef",
      rootDocSha256: "",
    };
    assert.equal(await computeChapterCacheKeyAsync(cacheOpts), computeChapterCacheKey(cacheOpts));

    // 4. Chapter staleness + upstream lineage DAG match identically (including upstream_stale upgrade)
    const outPinned = (await hashFilesCombinedFromStore(memStore, ["outputs/table1.csv"])).combinedSha256;
    const chapter = {
      id: "ch1",
      status: "verified",
      sources: ["chapters/ch1.md"],
      supplements: ["scripts/fit.R"],
      bindings: [
        {
          exhibit: "Table 1.1",
          produced_by_job: "job-fit",
          output_files: ["outputs/table1.csv"],
          pinned_output_sha256: outPinned,
        },
      ],
    };
    const job = {
      id: "job-fit",
      chapter: "ch1",
      command: ["Rscript", "scripts/fit.R"],
      inputs: ["scripts/fit.R", "data/clean.csv"],
      outputs: ["outputs/table1.csv"],
      last_run_at: "2026-12-29T00:00:00Z",
      last_inputs_sha256: "0000000000000000000000000000000000000000000000000000000000000000",
      last_command_sha256: await sha256TextAsync(JSON.stringify(["Rscript", "scripts/fit.R"])),
    };

    const memStale = await evaluateChapterStalenessFromStore(memStore, chapter);
    const nodeStale = await evaluateChapterStaleness(dir, chapter);
    assert.deepEqual(memStale, nodeStale);
    assert.equal(memStale.bindings[0].state, "in_sync");

    const memLin = await evaluateJobLineageFromStore(memStore, job);
    const nodeLin = await evaluateJobLineage(dir, job);
    assert.deepEqual(memLin, nodeLin);
    assert.equal(memLin.state, "upstream_stale");

    const memAttached = await attachUpstreamStalenessFromStore(memStore, memStale, [job]);
    const nodeAttached = await attachUpstreamStaleness(dir, nodeStale, [job]);
    assert.deepEqual(memAttached, nodeAttached);
    assert.equal(memAttached.bindings[0].state, "upstream_stale");
    assert.equal(memAttached.isStale, true);

    // 5. Static 7-rule script portability preflight matches across MemoryWorkspaceStore and NodeWorkspaceStore
    const scriptPaths = ["scripts/fit.R", "scripts/missing_ref.py"];
    const memPf = await scanProjectPreflightFromStore(memStore, scriptPaths);
    const nodePf = await scanProjectPreflight(dir, scriptPaths);
    assert.deepEqual(memPf, nodePf);
    assert.ok(memPf.findings.some((f) => f.rule === "unseeded_rng" && f.file === "scripts/fit.R"));
    assert.ok(memPf.findings.some((f) => f.rule === "missing_local_reference" && f.file === "scripts/missing_ref.py"));

    // 6. auditIncomingBundle behaves identically with MemoryWorkspaceStore vs disk projectDir
    const bundle = {
      schema: BUNDLE_SCHEMA,
      summary: "Dual-store gate parity",
      jobs: [
        { id: "j-ok", chapter: "ch1", command: ["Rscript", "scripts/fit.R"], outputs: ["outputs/table1.csv"] },
        { id: "j-missing", chapter: "ch1", command: ["Rscript", "scripts/fit.R"], outputs: ["outputs/not-yet.csv"] },
      ],
      disagreements: [
        {
          id: "dis-1",
          chapter: "ch1",
          exhibit: "Table 1.1",
          status: "explained",
          resolution: "Checked outputs/not-yet.csv.",
          hypotheses: [
            { side: "ours", statement: "Check rounding", tested: true, outcome: "Verified 3-decimal rounding in R" },
            { side: "draft", statement: "Table rounded", tested: true, outcome: "Matches Table 1.1" },
          ],
        },
      ],
    };
    const manifest = { chapters: [{ id: "ch1", bindings: [] }], disagreements: [] };
    const memAudit = auditIncomingBundle(memStore, bundle, manifest);
    const nodeAudit = auditIncomingBundle(dir, bundle, manifest);
    assert.equal(memAudit.downgradedDisagreements.length, 1);
    assert.deepEqual(memAudit.downgradedDisagreements, nodeAudit.downgradedDisagreements);
    assert.deepEqual(memAudit.warnings, nodeAudit.warnings);

    // 6b. extractProjectReferenceIdentifiersFromStore matches identically across MemoryWorkspaceStore & NodeWorkspaceStore
    const memRefs = await extractProjectReferenceIdentifiersFromStore(memStore, {
      excludeDoi: "10.12794/metadc1833419",
    });
    const nodeRefs = await extractProjectReferenceIdentifiersFromStore(nodeStore, {
      excludeDoi: "10.12794/metadc1833419",
    });
    assert.deepEqual(memRefs, nodeRefs);
    assert.deepEqual(memRefs.identifiers, [
      "10.1038/nature12373",
      "PMID:32511404",
      "10.1055/a-2870-7457",
    ]);

    // 7. Browser-pure renderDossierMarkdown & renderStandardArtifact match disk exporters
    const adapter = new FakePubBugAdapter();
    await initProject(dir, { adapter });
    const status = await getProjectStatus(dir);
    const pureMd = renderDossierMarkdown(status);
    const diskMd = await generateDossierMarkdown(dir);
    assert.equal(
      pureMd.replace(/Generated At:\*\* .*/, "Generated At:** <TS>"),
      diskMd.replace(/Generated At:\*\* .*/, "Generated At:** <TS>"),
    );

    const scrubIso = (s) => String(s).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, "<ISO>");
    for (const format of ["codecheck-yml", "codecheck-html", "ssde-readme"]) {
      const pureArt = renderStandardArtifact(status, { format, projectDir: dir });
      const diskArt = await exportStandardArtifact(dir, { format, status });
      assert.equal(scrubIso(pureArt.content), scrubIso(diskArt.content), `Mismatch in ${format}`);
      assert.equal(pureArt.bytes, diskArt.bytes, `Byte-length mismatch in ${format}`);
    }

    // 8. Browser-pure buildPubBugHandoff handles Unicode safely with Web base64url
    const handoff = buildPubBugHandoff({
      doi: "10.12794/metadc1833419",
      title: "Unicode Dissertation: α & χ² — Draft",
      finding: { chapterId: "ch1", detector: "statcheck", excerpt: "chi2(2) = 9.41, p = .04" },
    });
    assert.equal(handoff.eligible, true);
    assert.ok(handoff.url.includes("#draft="));

    // 9. Read/write/exists/hasSync contract parity across MemoryWorkspaceStore & NodeWorkspaceStore
    for (const store of [memStore, nodeStore]) {
      await store.writeText("notes/check.txt", "hello world");
      assert.equal(store.hasSync("notes/check.txt"), true);
      assert.equal(await store.exists("notes/check.txt"), true);
      assert.equal(await store.readText("notes/check.txt"), "hello world");
      await store.writeBytes("notes/bin.dat", new Uint8Array([1, 2, 3, 4]));
      assert.deepEqual([...(await store.readBytes("notes/bin.dat"))], [1, 2, 3, 4]);
      assert.equal(await store.readBytes("notes/missing.dat"), null);
      assert.equal(await store.readText("notes/missing.txt"), null);
      assert.equal(await store.sha256("notes/missing.txt"), null);
      assert.equal(store.hasSync("notes/missing.txt"), false);
    }
    assert.equal(memStore.deleteFile("notes/check.txt"), true);
    assert.equal(await memStore.exists("notes/check.txt"), false);

    // 10. Minimal async-only WorkspaceStore (no sha256(), no hasSync() — mirrors IndexedDB / FileSystemDirectoryHandle)
    const asyncOnlyFiles = {
      ...fixtureFiles,
      "scripts/slash.R": 'df <- read.csv("data//clean.csv")\nset.seed(1)\nx <- rnorm(5)\n',
      "data/panel.dta": "stata-binary-stub",
      "scripts/stata_ok.do": 'version 18.0\nuse "data/panel"\nsort id, stable\n',
    };
    const backing = new MemoryWorkspaceStore(asyncOnlyFiles);
    const asyncOnlyStore = {
      exists: (p) => backing.exists(p),
      readBytes: (p) => backing.readBytes(p),
      readText: (p) => backing.readText(p),
      listFiles: () => backing.listFiles(),
    };
    // Exercises hash-graph-core readBytes -> sha256Bytes fallback
    const asyncHash = await hashFilesCombinedFromStore(asyncOnlyStore, rels);
    assert.deepEqual(asyncHash, nodeHash);
    // Exercises preflight-core listFiles() fallback + normalizeRelPath + Stata .dta resolution
    const asyncPf = await scanProjectPreflightFromStore(asyncOnlyStore, [
      "scripts/fit.R",
      "scripts/missing_ref.py",
      "scripts/slash.R",
      "scripts/stata_ok.do",
    ]);
    assert.deepEqual(
      asyncPf.findings.filter((f) => f.file === "scripts/slash.R" || f.file === "scripts/stata_ok.do"),
      [],
      "Normalized data//clean.csv and Stata .dta refs must resolve cleanly in async-only store",
    );
    assert.ok(asyncPf.findings.some((f) => f.rule === "missing_local_reference" && f.file === "scripts/missing_ref.py"));
    // Exercises async-only auditIncomingBundleFromStore
    const asyncAudit = await auditIncomingBundleFromStore(asyncOnlyStore, bundle, manifest);
    assert.deepEqual(asyncAudit.downgradedDisagreements, nodeAudit.downgradedDisagreements);
    assert.deepEqual(asyncAudit.warnings, nodeAudit.warnings);

    // 11. Sliced Uint8Array.subarray hashes ONLY the slice, not the full underlying ArrayBuffer
    const fullBuf = new TextEncoder().encode("XXhelloYY");
    const sliceView = fullBuf.subarray(2, 7);
    assert.equal(await sha256Bytes(sliceView), await sha256TextAsync("hello"));
    assert.notEqual(await sha256Bytes(sliceView), await sha256Bytes(fullBuf));
  });
});

test("MemoryWorkspaceStore and NodeWorkspaceStore enforce strict root-directory & symlink containment", async () => {
  await withTempDir("thesis-wb-store-contain-", async (parentDir) => {
    const projectDir = join(parentDir, "project");
    const outsideFile = join(parentDir, "secret.txt");
    writeFixtureFiles(projectDir, { "chapters/ch1.md": "Safe chapter\n" });
    writeFileSync(outsideFile, "TOP_SECRET\n", "utf8");

    const memStore = new MemoryWorkspaceStore({ "chapters/ch1.md": "Safe chapter\n" });
    const nodeStore = new NodeWorkspaceStore(projectDir);

    const escapePaths = [
      "../secret.txt",
      "chapters/../../secret.txt",
      "/etc/passwd",
      "C:\\Windows\\win.ini",
      "chapters/bad\0name.txt",
      "",
    ];

    for (const badPath of escapePaths) {
      assert.equal(resolveContainedRelPath(badPath), null, `Expected null for ${JSON.stringify(badPath)}`);
      for (const store of [memStore, nodeStore]) {
        assert.equal(store.hasSync(badPath), false);
        assert.equal(await store.exists(badPath), false);
        assert.equal(await store.readText(badPath), null);
        assert.equal(await store.readBytes(badPath), null);
        assert.equal(await store.sha256(badPath), null);
        await assert.rejects(() => store.writeText(badPath, "evil"), /escapes root|invalid/i);
        await assert.rejects(() => store.writeBytes(badPath, new Uint8Array([1])), /escapes root|invalid/i);
      }
    }

    // Valid nested relative normalization (`chapters/./sub/../ch1.md` -> `chapters/ch1.md`) works identically
    assert.equal(resolveContainedRelPath("chapters/./sub/../ch1.md"), "chapters/ch1.md");
    assert.equal(await memStore.readText("chapters/./sub/../ch1.md"), "Safe chapter\n");
    assert.equal(await nodeStore.readText("chapters/./sub/../ch1.md"), "Safe chapter\n");

    // Symlink escape on NodeWorkspaceStore is blocked for both reads and writes
    if (process.platform !== "win32") {
      const linkPath = join(projectDir, "chapters", "escape-link.txt");
      symlinkSync(outsideFile, linkPath);
      assert.equal(nodeStore.hasSync("chapters/escape-link.txt"), false);
      assert.equal(await nodeStore.exists("chapters/escape-link.txt"), false);
      assert.equal(await nodeStore.readText("chapters/escape-link.txt"), null);
      assert.equal(await nodeStore.sha256("chapters/escape-link.txt"), null);
      await assert.rejects(
        () => nodeStore.writeText("chapters/escape-link.txt", "overwrite"),
        /escapes workspace root via symlink/i,
      );
    }
  });
});
