// @tier STANDALONE-HOST
// @module ui/index.html, scripts/check-hygiene.mjs, install.sh
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import vm from "node:vm";
import { REPO_ROOT } from "../helpers/pubbug-locator.mjs";
import { ROUTES } from "../helpers/workbench-driver.mjs";
import { withTempDir } from "../helpers/workspace-fixtures.mjs";

const execFileAsync = promisify(execFile);

test("ui/index.html inline script compiles cleanly and every UI /api/* call matches server routes and workbench-driver ROUTES", () => {
  const htmlPath = join(REPO_ROOT, "ui", "index.html");
  const serverPath = join(REPO_ROOT, "src", "server.mjs");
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

test("install.sh passes bash -n shell syntax validation", { skip: process.platform === "win32" }, async () => {
  const installerPath = join(REPO_ROOT, "install.sh");
  const res = await execFileAsync("bash", ["-n", installerPath]);
  assert.equal(res.stderr, "");
});
