// @tier STANDALONE-HOST
// @module ui/index.html, site/index.html, install.sh, install.ps1, desktop/macos/*, scripts/check-hygiene.mjs
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import vm from "node:vm";
import { REPO_ROOT } from "../helpers/pubbug-locator.mjs";
import { BUNDLE_SCHEMA } from "../helpers/sut-domain.mjs";
import { getSutTarget, isPubBugTarget, resolvePubBugRoot } from "../helpers/sut-target.mjs";
import { ROUTES } from "../helpers/workbench-driver.mjs";
import { withTempDir } from "../helpers/workspace-fixtures.mjs";

const execFileAsync = promisify(execFile);

test("ui/index.html inline script compiles cleanly and every UI /api/* call matches server routes and workbench-driver ROUTES", () => {
  const pubbugMode = isPubBugTarget();
  const targetRoot = pubbugMode ? resolvePubBugRoot() : REPO_ROOT;
  const htmlPath = pubbugMode
    ? join(targetRoot, "src", "lib", "dissertation-workspace", "ui.html")
    : join(REPO_ROOT, "ui", "index.html");
  const serverPath = pubbugMode
    ? join(targetRoot, "src", "lib", "dissertation-workspace", "server.ts")
    : join(REPO_ROOT, "src", "server.mjs");
  const html = readFileSync(htmlPath, "utf8");
  const serverSrc = readFileSync(serverPath, "utf8");

  // 1. Validate every inline <script> block parses cleanly as JavaScript
  const scriptBlocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scriptBlocks.length >= 1, "Expected at least one inline <script> block in ui/index.html");
  for (let i = 0; i < scriptBlocks.length; i++) {
    assert.doesNotThrow(
      () => new vm.Script(scriptBlocks[i], { filename: `ui/index.html#script-${i + 1}` }),
      `Inline script #${i + 1} in ui/index.html failed syntax validation`,
    );
  }

  // 2. UI-to-server route parity contract: every /api/... path referenced in ui/index.html must exist in server.mjs and ROUTES
  const uiApiPaths = new Set([...html.matchAll(/\/api\/[a-z0-9/-]+/gi)].map((m) => m[0]));
  const serverApiPaths = new Set(
    [...serverSrc.matchAll(/url\.pathname\s*===\s*"(\/api\/[^"]+)"/g)].map((m) => m[1]),
  );
  const driverApiPaths = new Set(Object.values(ROUTES).filter((r) => r.startsWith("/api/")));

  assert.ok(uiApiPaths.size >= 15, `Expected UI API calls to be discovered, found ${uiApiPaths.size}`);
  for (const apiPath of uiApiPaths) {
    assert.ok(
      serverApiPaths.has(apiPath),
      `UI calls ${apiPath}, which is not implemented in src/server.mjs`,
    );
    assert.ok(
      driverApiPaths.has(apiPath),
      `UI calls ${apiPath}, which is missing from tests/helpers/workbench-driver.mjs ROUTES`,
    );
  }

  // Every server route should also be covered by ROUTES so migration route-mapping stays complete
  for (const srvPath of serverApiPaths) {
    assert.ok(
      driverApiPaths.has(srvPath),
      `Server implements ${srvPath}, which is missing from tests/helpers/workbench-driver.mjs ROUTES`,
    );
  }

  // 3. UI contains coverage warning banner, CSRF token header, & Inspect Printed Page lightbox hooks
  assert.ok(html.includes('id="coverage-warning-banner"'), "ui/index.html missing coverage-warning-banner element");
  assert.ok(html.includes("Incomplete Scan Coverage"), "ui/index.html missing plain-English skipped-pages banner copy");
  assert.ok(html.includes("Inspect Printed Page"), "ui/index.html missing Inspect Printed Page button label");
  assert.ok(html.includes("openPrintedPageInspector"), "ui/index.html missing openPrintedPageInspector modal handler");
  assert.ok(html.includes("/api/page-preview"), "ui/index.html missing /api/page-preview endpoint hook");
  assert.ok(html.includes("pubbug-csrf") && html.includes("X-PubBug"), "ui/index.html missing X-PubBug CSRF token wiring");
});

test("site/index.html inline script compiles cleanly and all referenced local images, docs, and raw installer paths exist", () => {
  const sitePath = join(REPO_ROOT, "site", "index.html");
  const html = readFileSync(sitePath, "utf8");

  // 1. Validate every inline <script> block compiles cleanly
  const scriptBlocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (let i = 0; i < scriptBlocks.length; i++) {
    assert.doesNotThrow(
      () => new vm.Script(scriptBlocks[i], { filename: `site/index.html#script-${i + 1}` }),
      `Inline script #${i + 1} in site/index.html failed syntax validation`,
    );
  }

  // 2. Every images/*.svg asset referenced by site/index.html must exist in docs/images/ (copied by .github/workflows/pages.yml)
  const imageRefs = new Set([...html.matchAll(/images\/([a-z0-9._-]+\.(?:svg|png|webp|jpg))/gi)].map((m) => m[1]));
  for (const img of imageRefs) {
    assert.ok(
      existsSync(join(REPO_ROOT, "docs", "images", img)) || existsSync(join(REPO_ROOT, "site", "images", img)),
      `Landing page references images/${img}, but it is missing from docs/images/ and site/images/`,
    );
  }

  // 3. Any thesis-workbench repo file links (blob/main/... or raw.githubusercontent.com/.../main/...) must exist on disk
  //    (External pubbug.org / dnncha/pubbug links added in Phase 5C are allowed freely without locking copy.)
  const repoFileRefs = [
    ...html.matchAll(/https:\/\/github\.com\/alectionary\/thesis-workbench\/blob\/main\/([^\s"'<>#?]+)/g),
    ...html.matchAll(/https:\/\/raw\.githubusercontent\.com\/alectionary\/thesis-workbench\/main\/([^\s"'<>#?]+)/g),
  ].map((m) => m[1]);
  for (const rel of new Set(repoFileRefs)) {
    assert.ok(
      existsSync(join(REPO_ROOT, rel)),
      `Landing page links to ${rel} in this repo, which does not exist`,
    );
  }
});

test("desktop and Windows launchers poll valid server readiness routes (Phase 5B cutover parity)", () => {
  const serverSrc = readFileSync(join(REPO_ROOT, "src", "server.mjs"), "utf8");
  const serverApiPaths = new Set(
    [...serverSrc.matchAll(/url\.pathname\s*===\s*"(\/api\/[^"]+)"/g)].map((m) => m[1]),
  );
  const driverApiPaths = new Set(Object.values(ROUTES).filter((r) => r.startsWith("/api/")));

  for (const launcherRel of ["install.ps1", join("desktop", "macos", "ThesisWorkbenchApp.swift")]) {
    const src = readFileSync(join(REPO_ROOT, launcherRel), "utf8");
    const polledPaths = new Set([...src.matchAll(/127\.0\.0\.1(?::\d+|:\\\(port\))(\/api\/[a-z0-9/-]+)/gi)].map((m) => m[1]));
    for (const apiPath of polledPaths) {
      assert.ok(
        serverApiPaths.has(apiPath),
        `${launcherRel} readiness probe polls ${apiPath}, which is not implemented in src/server.mjs`,
      );
      assert.ok(
        driverApiPaths.has(apiPath),
        `${launcherRel} readiness probe polls ${apiPath}, which is missing from workbench-driver ROUTES`,
      );
    }
  }
});

test("scripts/check-hygiene.mjs passes clean commit messages and rejects consumer/hostname emails", async () => {
  await withTempDir("thesis-wb-hygiene-", async (dir) => {
    const hygieneScript = join(REPO_ROOT, "scripts", "check-hygiene.mjs");

    // 1. Clean commit message with GitHub noreply email passes
    const cleanMsg = join(dir, "clean-msg.txt");
    writeFileSync(
      cleanMsg,
      `test: verify clean commit\n\nCo-authored-by: Bot <12345+bot@${["users", "noreply", "github", "com"].join(".")}>\n`,
      "utf8",
    );
    const okRes = await execFileAsync(process.execPath, [hygieneScript, "--commit-msg", cleanMsg], {
      cwd: REPO_ROOT,
    });
    assert.match(okRes.stdout, /Hygiene check passed/i);

    // 2. Consumer email domain is rejected (constructed dynamically to keep this file itself hygienic)
    const badConsumerMsg = join(dir, "bad-consumer.txt");
    const syntheticConsumer = `person@${["gm", "ail.com"].join("")}`;
    writeFileSync(badConsumerMsg, `chore: leak ${syntheticConsumer}\n`, "utf8");
    await assert.rejects(
      () => execFileAsync(process.execPath, [hygieneScript, "--commit-msg", badConsumerMsg], { cwd: REPO_ROOT }),
      (err) => err.code === 1 && /consumer email/i.test(err.stderr),
    );

    // 3. Machine hostname .local email is rejected
    const badHostMsg = join(dir, "bad-host.txt");
    const syntheticHost = `dev@workstation.${"local"}`;
    writeFileSync(badHostMsg, `chore: leak ${syntheticHost}\n`, "utf8");
    await assert.rejects(
      () => execFileAsync(process.execPath, [hygieneScript, "--commit-msg", badHostMsg], { cwd: REPO_ROOT }),
      (err) => err.code === 1 && /machine-hostname email/i.test(err.stderr),
    );
  });
});

test("install.sh and desktop/macos/build-mac-app.sh pass bash -n shell syntax validation", { skip: process.platform === "win32" }, async () => {
  for (const rel of ["install.sh", join("desktop", "macos", "build-mac-app.sh")]) {
    const res = await execFileAsync("bash", ["-n", join(REPO_ROOT, rel)]);
    assert.equal(res.stderr, "", `${rel} produced bash -n warnings`);
  }
});

test("migration test architecture guard: zero direct src/bin imports, phase-isolated SUT barrels, and driver-routed HTTP tests", async () => {
  const { readdirSync } = await import("node:fs");
  const { dirname, relative, resolve } = await import("node:path");

  function walkTests(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkTests(abs));
      else if (entry.name.endsWith(".test.mjs")) out.push(abs);
    }
    return out;
  }

  function collectTransitiveImports(entryAbs, seen = new Set()) {
    if (seen.has(entryAbs) || !existsSync(entryAbs)) return seen;
    seen.add(entryAbs);
    const src = readFileSync(entryAbs, "utf8");
    for (const m of src.matchAll(/(?:import|export)[\s\S]*?from\s+["'](\.[^"']+)["']/g)) {
      collectTransitiveImports(resolve(dirname(entryAbs), m[1]), seen);
    }
    for (const m of src.matchAll(/import\(\s*["'](\.[^"']+)["']\s*\)/g)) {
      collectTransitiveImports(resolve(dirname(entryAbs), m[1]), seen);
    }
    return seen;
  }

  const phase1Graph = [...collectTransitiveImports(join(REPO_ROOT, "tests", "helpers", "sut-domain.mjs"))].map((p) =>
    relative(REPO_ROOT, p).split("\\").join("/"),
  );
  const phase2Graph = [...collectTransitiveImports(join(REPO_ROOT, "tests", "helpers", "sut-workflow.mjs"))].map((p) =>
    relative(REPO_ROOT, p).split("\\").join("/"),
  );
  assert.deepEqual(
    phase1Graph.filter((p) =>
      /(?:manifest|project-status|orchestrator|dossier|exporters|ai-helper|pubbug-adapter|hub|ai-runner|server|bin\/)/.test(p),
    ),
    [],
    "sut-domain.mjs must not statically or dynamically pull Phase 2–4 modules",
  );
  assert.deepEqual(
    phase2Graph.filter((p) => /(?:hub|ai-runner|server|bin\/)/.test(p)),
    [],
    "sut-workflow.mjs must not statically or dynamically pull Phase 3–4 host modules",
  );

  // Enforce strict acyclic module graph across src/*.mjs (or ported dnncha/pubbug src/lib/dissertation-workspace/*.ts under SUT_TARGET=pubbug)
  const pubbugMode = isPubBugTarget();
  const srcDir = pubbugMode
    ? join(resolvePubBugRoot(), "src", "lib", "dissertation-workspace")
    : join(REPO_ROOT, "src");
  const srcExt = pubbugMode ? ".ts" : ".mjs";
  const srcFiles = readdirSync(srcDir)
    .filter((f) => f.endsWith(srcExt))
    .map((f) => join(srcDir, f));
  const adj = new Map();
  for (const abs of srcFiles) {
    const s = readFileSync(abs, "utf8");
    if (pubbugMode) {
      assert.equal(
        /\bimport\.meta\b/.test(s),
        false,
        `Ported TS module ${relative(srcDir, abs)} must not use import.meta (breaks scripts/load-engine.mjs CJS transpile)`,
      );
    }
    const resolveRelEdge = (spec) => {
      const candidate = resolve(dirname(abs), spec);
      if (existsSync(candidate)) return candidate;
      if (pubbugMode && existsSync(`${candidate}.ts`)) return `${candidate}.ts`;
      return candidate;
    };
    const edges = [
      ...[...s.matchAll(/(?:import|export)[\s\S]*?from\s+["'](\.[^"']+)["']/g)].map((m) => resolveRelEdge(m[1])),
      ...[...s.matchAll(/import\(\s*["'](\.[^"']+)["']\s*\)/g)].map((m) => resolveRelEdge(m[1])),
    ];
    adj.set(abs, edges);
  }
  const cycles = [];
  for (const start of srcFiles) {
    const stack = [[start, [start]]];
    const visited = new Set();
    while (stack.length > 0) {
      const [curr, trail] = stack.pop();
      for (const nxt of adj.get(curr) || []) {
        if (nxt === start && trail.length > 1) {
          cycles.push([...trail, start].map((p) => relative(srcDir, p)).join(" -> "));
        } else if (!trail.includes(nxt) && !visited.has(nxt)) {
          visited.add(nxt);
          stack.push([nxt, [...trail, nxt]]);
        }
      }
    }
  }
  assert.deepEqual(cycles, [], `Detected circular imports in ${srcDir} (blocks oxlint import/no-cycle): ${cycles.join("; ")}`);

  const planText = readFileSync(join(REPO_ROOT, "MIGRATION-PLAN.md"), "utf8");
  const mapText = readFileSync(join(REPO_ROOT, "tests", "MIGRATION-MAP.md"), "utf8");
  if (!pubbugMode) {
    for (const abs of srcFiles) {
      const rel = relative(REPO_ROOT, abs).split("\\").join("/");
      assert.ok(planText.includes(`\`${rel}\``), `MIGRATION-PLAN.md is missing module entry for ${rel}`);
      assert.ok(mapText.includes(`\`${rel}\``), `tests/MIGRATION-MAP.md is missing module entry for ${rel}`);
    }
  }

  for (const abs of walkTests(join(REPO_ROOT, "tests"))) {
    const rel = relative(REPO_ROOT, abs).split("\\").join("/");
    const baseName = rel.split("/").pop().replace(/\.test\.mjs$/, "");
    assert.ok(planText.includes(baseName), `MIGRATION-PLAN.md is missing test suite ${rel}`);
    const src = readFileSync(abs, "utf8");
    assert.match(src, /^\/\/ @tier\s+(?:PORTABLE|CONTRACT|ADAPTER-SEAM|STANDALONE-HOST)$/m, `${rel} missing valid @tier header`);
    assert.match(src, /^\/\/ @module\s+.+$/m, `${rel} missing @module header`);
    assert.equal(
      /\.\.\/\.\.\/(?:src|bin)\//.test(src),
      false,
      `${rel} must import via tests/helpers/sut-*.mjs instead of direct ../../src or ../../bin imports`,
    );
    assert.equal(
      src.includes(BUNDLE_SCHEMA),
      false,
      `${rel} must import BUNDLE_SCHEMA instead of hardcoding the schema string`,
    );
    for (const m of src.matchAll(/(?:createWorkbenchHandler|startUiServer)\s*\([\s\S]{0,300}?\)/g)) {
      const snippet = m[0];
      assert.ok(
        snippet.includes("workspaceDir") && snippet.includes("settingsPath"),
        `${rel} calls createWorkbenchHandler/startUiServer without isolated workspaceDir + settingsPath`,
      );
    }
    if (rel !== "tests/e2e/ui-and-tooling.test.mjs") {
      assert.equal(
        /["']\/api\/(?!does-not-exist)/.test(src),
        false,
        `${rel} must route HTTP calls through tests/helpers/workbench-driver.mjs`,
      );
    }
    if (rel.startsWith("tests/unit/") || rel.startsWith("tests/contracts/")) {
      assert.equal(
        /sut-host\.mjs|sut\.mjs/.test(src),
        false,
        `${rel} must import the narrowest phase barrel (sut-domain.mjs or sut-workflow.mjs), not sut-host.mjs`,
      );
    }
  }
});

test("single-PR SUT_TARGET parity switch defaults to local, accepts pubbug, and rejects invalid targets", () => {
  assert.equal(getSutTarget({}), "local");
  assert.equal(isPubBugTarget({}), false);
  assert.equal(getSutTarget({ SUT_TARGET: "pubbug" }), "pubbug");
  assert.equal(isPubBugTarget({ SUT_TARGET: "PUBBUG" }), true);
  assert.throws(() => getSutTarget({ SUT_TARGET: "unknown-target" }), /Invalid SUT_TARGET/);
  assert.throws(
    () => resolvePubBugRoot({ PUBBUG_ROOT: join(REPO_ROOT, "does-not-exist-pubbug-checkout") }),
    /PUBBUG_ROOT does not exist/,
  );
});

test("browser-pure core modules have zero node:* imports, zero Buffer calls, and zero process globals", async () => {
  const { dirname, relative, resolve } = await import("node:path");
  const pubbugMode = isPubBugTarget();
  const targetBase = pubbugMode ? resolvePubBugRoot() : REPO_ROOT;
  const BROWSER_PURE_FILES = new Set(
    pubbugMode
      ? [
          "src/lib/dissertation-workspace/types.ts",
          "src/lib/dissertation-workspace/yaml.ts",
          "src/lib/dissertation-workspace/provenance.ts",
          "src/lib/dissertation-workspace/pubbug-handoff.ts",
          "src/lib/dissertation-workspace/workspace-store.ts",
          "src/lib/dissertation-workspace/hash-graph-core.ts",
          "src/lib/dissertation-workspace/lineage-core.ts",
          "src/lib/dissertation-workspace/gates-core.ts",
          "src/lib/dissertation-workspace/preflight-core.ts",
          "src/lib/dissertation-workspace/exporters-core.ts",
          "src/lib/dissertation-workspace/dossier-core.ts",
        ]
      : [
          "src/constants.mjs",
          "src/yaml.mjs",
          "src/provenance.mjs",
          "src/pubbug-handoff.mjs",
          "src/workspace-store.mjs",
          "src/hash-graph-core.mjs",
          "src/lineage-core.mjs",
          "src/gates-core.mjs",
          "src/preflight-core.mjs",
          "src/exporters-core.mjs",
          "src/dossier-core.mjs",
        ],
  );
  // In dnncha/pubbug, pubbug-handoff.ts may optionally delegate to PubBug's browser-pure handoff/reference helpers
  const ALLOWED_PUBBUG_SHARED_IMPORTS = new Set([
    "src/lib/handoff.ts",
    "src/lib/domain/reference-input.ts",
  ]);

  function walkBrowserDeps(entryAbs, seen = new Set()) {
    if (seen.has(entryAbs)) return seen;
    seen.add(entryAbs);
    const src = readFileSync(entryAbs, "utf8");
    const rel = relative(targetBase, entryAbs).split("\\").join("/");

    assert.equal(
      /from\s+["']node:/.test(src) || /import\(\s*["']node:/.test(src),
      false,
      `Browser-pure module ${rel} must not import node:* built-ins`,
    );
    assert.equal(
      /\bBuffer\s*\./.test(src),
      false,
      `Browser-pure module ${rel} must not use Node Buffer.* (use Web TextEncoder/Uint8Array)`,
    );
    assert.equal(
      /\bprocess\.(?:env|cwd|platform|versions|argv)\b/.test(src),
      false,
      `Browser-pure module ${rel} must not access Node process.* globals`,
    );
    assert.equal(
      /\b(?:createRequire|__dirname|__filename)\b|\brequire\s*\(|\bimport\.meta\b/.test(src),
      false,
      `Browser-pure module ${rel} must not use CJS/Node globals or import.meta`,
    );

    const depSpecs = [
      ...[...src.matchAll(/(?:import|export)[\s\S]*?from\s+["'](\.[^"']+|@\/[^"']+)["']/g)].map((m) => m[1]),
      ...[...src.matchAll(/import\(\s*["'](\.[^"']+|@\/[^"']+)["']\s*\)/g)].map((m) => m[1]),
    ];
    for (const spec of depSpecs) {
      let targetAbs = spec.startsWith("@/")
        ? resolve(targetBase, "src", spec.slice(2))
        : resolve(dirname(entryAbs), spec);
      if (pubbugMode && !existsSync(targetAbs) && existsSync(`${targetAbs}.ts`)) {
        targetAbs = `${targetAbs}.ts`;
      }
      const targetRel = relative(targetBase, targetAbs).split("\\").join("/");
      assert.ok(
        BROWSER_PURE_FILES.has(targetRel) || (pubbugMode && ALLOWED_PUBBUG_SHARED_IMPORTS.has(targetRel)),
        `Browser-pure module ${rel} imports non-browser module ${targetRel}`,
      );
      walkBrowserDeps(targetAbs, seen);
    }
    return seen;
  }

  for (const rel of BROWSER_PURE_FILES) {
    const abs = join(targetBase, rel);
    assert.ok(existsSync(abs), `Expected browser-pure core module ${rel} to exist`);
    walkBrowserDeps(abs);
  }
});
