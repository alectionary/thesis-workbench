// @tier ADAPTER-SEAM
// @module src/hub.mjs
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  clearAllLocalProjects,
  clearProjectCache,
  deleteLocalProject,
  discoverPdfFromHtml,
  getDefaultWorkspaceDir,
  listHubProjects,
} from "../helpers/sut-host.mjs";
import {
  MANIFEST_FILENAME,
  normalizeManifest,
  saveManifest,
  STATE_DIRNAME,
} from "../helpers/sut-workflow.mjs";
import { REPO_ROOT } from "../helpers/pubbug-locator.mjs";
import { withTempDir } from "../helpers/workspace-fixtures.mjs";

test("getDefaultWorkspaceDir honors THESIS_WORKBENCH_HOME", async () => {
  const prev = process.env.THESIS_WORKBENCH_HOME;
  await withTempDir("thesis-wb-home-", async (dir) => {
    try {
      process.env.THESIS_WORKBENCH_HOME = dir;
      assert.equal(getDefaultWorkspaceDir(), dir);
    } finally {
      if (prev === undefined) delete process.env.THESIS_WORKBENCH_HOME;
      else process.env.THESIS_WORKBENCH_HOME = prev;
    }
  });
});

test("discoverPdfFromHtml resolves citation_pdf_url, DigitalCommons viewcontent, generic .pdf links, and titles", () => {
  const metaHtml = `
    <html><head>
      <meta content="https://repo.example.edu/download/thesis.pdf?v=1&amp;dl=1" name="citation_pdf_url" />
      <meta content="  A   Mixed-Methods   Study  " name="citation_title" />
    </head></html>`;
  const r1 = discoverPdfFromHtml(metaHtml, "https://repo.example.edu/item/1");
  assert.equal(r1.pdfUrl, "https://repo.example.edu/download/thesis.pdf?v=1&dl=1");
  assert.equal(r1.title, "A Mixed-Methods Study");

  const dcHtml = `
    <html><head><title>Repository Item</title></head>
    <body><a href="/cgi/viewcontent.cgi?article=42&amp;context=diss">Download</a></body></html>`;
  const r2 = discoverPdfFromHtml(dcHtml, "https://digitalcommons.example.edu/diss/42/");
  assert.equal(r2.pdfUrl, "https://digitalcommons.example.edu/cgi/viewcontent.cgi?article=42&context=diss");
  assert.equal(r2.title, "Repository Item");

  const directLinkHtml = `<html><body><a href="files/paper.pdf?download=1">PDF</a></body></html>`;
  const r3 = discoverPdfFromHtml(directLinkHtml, "https://archive.example.edu/papers/");
  assert.equal(r3.pdfUrl, "https://archive.example.edu/papers/files/paper.pdf?download=1");

  const empty = discoverPdfFromHtml("<html><head><title>No PDF</title></head><body>Hi</body></html>", "https://x.example/");
  assert.equal(empty.pdfUrl, null);
  assert.equal(empty.title, "No PDF");
});

test("listHubProjects supports injectable examplesDir (or null), lists valid local/active projects, and skips corrupt manifests", async () => {
  await withTempDir("thesis-wb-hub-list-", async (wsDir) => {
    await withTempDir("thesis-wb-ext-active-", async (extDir) => {
      const localProj = join(wsDir, "my-thesis");
      mkdirSync(localProj, { recursive: true });
      await saveManifest(localProj, normalizeManifest({ title: "Local Thesis" }));

      const corruptProj = join(wsDir, "corrupt-proj");
      mkdirSync(corruptProj, { recursive: true });
      writeFileSync(join(corruptProj, MANIFEST_FILENAME), "invalid_line_no_colon\n", "utf8");

      await saveManifest(extDir, normalizeManifest({ title: "External Active Thesis" }));

      // 1. Default standalone repo examplesDir includes bundled examples
      const projects = await listHubProjects({ workspaceDir: wsDir, activeDir: extDir });
      assert.ok(projects.some((p) => p.kind === "example" && /Example Dissertation/i.test(p.title)));
      assert.ok(projects.some((p) => p.title === "Local Thesis" && p.kind === "local"));
      const active = projects.find((p) => p.dir === extDir);
      assert.ok(active);
      assert.equal(active.active, true);
      assert.ok(!projects.some((p) => p.dir === corruptProj));

      // 2. examplesDir: null omits binary repo examples cleanly (MIGRATION-PLAN.md D8/D10)
      const noExamples = await listHubProjects({ workspaceDir: wsDir, activeDir: extDir, examplesDir: null });
      assert.equal(noExamples.some((p) => p.kind === "example"), false);
      assert.ok(noExamples.some((p) => p.title === "Local Thesis" && p.kind === "local"));
    });
  });
});

test("deleteLocalProject, clearAllLocalProjects, and clearProjectCache enforce strict workspace containment", async () => {
  await withTempDir("thesis-wb-hub-del-", async (wsDir) => {
    const p1 = join(wsDir, "proj-a");
    const p2 = join(wsDir, "proj-b");
    const dotDir = join(wsDir, ".keep-hidden");
    mkdirSync(p1, { recursive: true });
    mkdirSync(p2, { recursive: true });
    mkdirSync(dotDir, { recursive: true });
    mkdirSync(join(p1, STATE_DIRNAME), { recursive: true });
    mkdirSync(join(p1, ".thesis-check"), { recursive: true });
    writeFileSync(join(p1, MANIFEST_FILENAME), "schema_version: 1\n", "utf8");

    // clearProjectCache removes only cache dirs, preserving manifest
    await clearProjectCache(p1);
    assert.equal(existsSync(join(p1, STATE_DIRNAME)), false);
    assert.equal(existsSync(join(p1, ".thesis-check")), false);
    assert.equal(existsSync(join(p1, MANIFEST_FILENAME)), true);

    // Refuses deleting workspace root, parent escape, or external directories
    await assert.rejects(() => deleteLocalProject({ workspaceDir: wsDir, targetDir: wsDir }), /local projects|workspace/i);
    await assert.rejects(
      () => deleteLocalProject({ workspaceDir: wsDir, targetDir: join(wsDir, "..", "outside") }),
      /local projects|workspace/i,
    );
    await assert.rejects(
      () => deleteLocalProject({ workspaceDir: wsDir, targetDir: join(REPO_ROOT, "examples", "okusipe-2026") }),
      /local projects|workspace/i,
    );

    // Deleting a contained local project succeeds
    await deleteLocalProject({ workspaceDir: wsDir, targetDir: p1 });
    assert.equal(existsSync(p1), false);
    assert.equal(existsSync(p2), true);

    // clearAllLocalProjects deletes remaining non-hidden dirs while leaving hidden dirs intact
    const cleared = await clearAllLocalProjects({ workspaceDir: wsDir });
    assert.equal(cleared.deletedCount, 1);
    assert.equal(existsSync(p2), false);
    assert.equal(existsSync(dotDir), true);
  });
});
