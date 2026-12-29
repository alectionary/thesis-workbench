import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { applyBundle, buildAiHelperPrompt, extractBundleFromText } from "./ai-helper.mjs";
import { buildClientCopyPrompt, detectAiBackends, runAutonomousAnalysis, saveSettings } from "./ai-runner.mjs";
import { DEFAULT_DOSSIER_FILENAME, exportDossier, generateDossierMarkdown } from "./dossier.mjs";
import {
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
} from "./exporters.mjs";
import { sha256File } from "./hash-graph.mjs";
import {
  clearAllLocalProjects,
  clearProjectCache,
  createProjectFromUpload,
  createProjectFromUrl,
  deleteLocalProject,
  getDefaultWorkspaceDir,
  listHubProjects,
} from "./hub.mjs";
import { loadManifest, MANIFEST_FILENAME, saveManifest, STATE_DIRNAME, VALID_DISAGREEMENT_STATUSES, VALID_MODES } from "./manifest.mjs";
import {
  getProjectStatus,
  rehearseDeclaredJob,
  runChecks,
  runDeclaredJob,
  runProjectPreflight,
  verifyChapter,
} from "./orchestrator.mjs";
import {
  buildPubBugHandoff,
  buildPubBugScreenHandoff,
  extractProjectReferenceIdentifiersFromStore,
  isValidPubBugDoi,
  normalizeDoi,
} from "./pubbug-handoff.mjs";
import { NodeWorkspaceStore } from "./node-workspace-store.mjs";

const execFileAsync = promisify(execFile);
const UI_HTML_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "ui", "index.html");
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF_MAGIC = Buffer.from("%PDF-", "ascii");
const LOOPBACK_HOST_RE = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;

function normalizeLoopbackHost(raw) {
  return String(raw || "").trim().toLowerCase();
}

function validateLoopbackRequest(req, pathname, csrfToken) {
  const hostHeader = normalizeLoopbackHost(req.headers?.host);
  if (hostHeader && !LOOPBACK_HOST_RE.test(hostHeader)) {
    return "Forbidden host header";
  }

  const originHeader = String(req.headers?.origin || "").trim();
  if (originHeader) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(originHeader);
    } catch {
      return "Forbidden cross-origin request";
    }
    const originHost = normalizeLoopbackHost(parsedOrigin.host);
    if (parsedOrigin.protocol !== "http:" || !LOOPBACK_HOST_RE.test(originHost)) {
      return "Forbidden cross-origin request";
    }
    if (hostHeader && originHost !== hostHeader) {
      return "Origin does not match Host header";
    }
  }

  const secFetchSite = String(req.headers?.["sec-fetch-site"] || "").trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return "Forbidden cross-site request";
  }

  const method = String(req.method || "GET").toUpperCase();
  const isMutating = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const isApiRoute = pathname.startsWith("/api/");
  const suppliedToken = String(req.headers?.["x-pubbug"] || "").trim();
  if (isMutating || (isApiRoute && originHeader)) {
    if (!csrfToken || suppliedToken !== csrfToken) {
      return "Missing or invalid X-PubBug CSRF token";
    }
  }

  return null;
}

const MAC_PDFKIT_RENDER_SWIFT = `import Foundation
import PDFKit
import AppKit

let args = CommandLine.arguments
guard args.count >= 4, let pageNum = Int(args[2]), pageNum >= 1 else {
  fputs("INVALID_ARGS\\n", stderr)
  exit(2)
}
let pdfUrl = URL(fileURLWithPath: args[1])
let outUrl = URL(fileURLWithPath: args[3])
guard let doc = PDFDocument(url: pdfUrl) else {
  fputs("INVALID_PDF\\n", stderr)
  exit(4)
}
if pageNum > doc.pageCount {
  fputs("PAGE_OUT_OF_RANGE:\\(doc.pageCount)\\n", stderr)
  exit(3)
}
guard let page = doc.page(at: pageNum - 1) else {
  fputs("PAGE_OUT_OF_RANGE:\\(doc.pageCount)\\n", stderr)
  exit(3)
}
let bounds = page.bounds(for: .mediaBox)
let scale: CGFloat = 2.0
let width = max(1, Int(ceil(bounds.width * scale)))
let height = max(1, Int(ceil(bounds.height * scale)))
guard let rep = NSBitmapImageRep(
  bitmapDataPlanes: nil,
  pixelsWide: width,
  pixelsHigh: height,
  bitsPerSample: 8,
  samplesPerPixel: 4,
  hasAlpha: true,
  isPlanar: false,
  colorSpaceName: .deviceRGB,
  bytesPerRow: 0,
  bitsPerPixel: 0
) else {
  fputs("BITMAP_ERROR\\n", stderr)
  exit(5)
}
NSGraphicsContext.saveGraphicsState()
if let ctx = NSGraphicsContext(bitmapImageRep: rep) {
  NSGraphicsContext.current = ctx
  let cg = ctx.cgContext
  cg.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  cg.fill(CGRect(x: 0, y: 0, width: width, height: height))
  cg.scaleBy(x: scale, y: scale)
  cg.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
  page.draw(with: .mediaBox, to: cg)
  ctx.flushGraphics()
}
NSGraphicsContext.restoreGraphicsState()
guard let pngData = rep.representation(using: .png, properties: [:]) else {
  fputs("PNG_ENCODE_ERROR\\n", stderr)
  exit(6)
}
try pngData.write(to: outUrl)
`;

function findExecutableOnPath(name, searchPath = process.env.PATH || "") {
  if (!searchPath) return null;
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of String(searchPath).split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = join(dir, `${name}${ext}`);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

async function isValidPngFile(filePath) {
  try {
    const buf = await readFile(filePath);
    return buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC);
  } catch {
    return false;
  }
}

async function renderPdfPageToPng(
  pdfAbsPath,
  pageNum,
  outPngPath,
  { searchPath = process.env.PATH || "", disableMacPdfKit = false, timeoutMs = 30_000 } = {},
) {
  const cacheDir = dirname(outPngPath);
  await mkdir(cacheDir, { recursive: true });
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tmpPrefix = join(cacheDir, `.render-${token}`);
  const tmpPng = `${tmpPrefix}.png`;
  let lastRenderErr = null;

  try {
    const pdftoppmBin = findExecutableOnPath("pdftoppm", searchPath);
    if (pdftoppmBin) {
      try {
        await execFileAsync(
          pdftoppmBin,
          ["-png", "-r", "144", "-f", String(pageNum), "-l", String(pageNum), "-singlefile", pdfAbsPath, tmpPrefix],
          { timeout: timeoutMs },
        );
        if (await isValidPngFile(tmpPng)) {
          await rename(tmpPng, outPngPath);
          return { renderer: "pdftoppm" };
        }
        lastRenderErr = { code: "page_out_of_range", message: `Page ${pageNum} does not exist in this PDF.` };
      } catch (err) {
        if (err?.code !== "ENOENT" && err?.code !== "EPERM" && err?.code !== "EACCES") {
          lastRenderErr = {
            code: "page_out_of_range",
            message: `Page ${pageNum} could not be rendered. Check that this page number exists in the PDF.`,
          };
        }
      }
      await rm(tmpPng, { force: true }).catch(() => {});
    }

    const gsBin = findExecutableOnPath("gs", searchPath);
    if (gsBin && !lastRenderErr) {
      try {
        await execFileAsync(
          gsBin,
          [
            "-dSAFER",
            "-dBATCH",
            "-dNOPAUSE",
            "-dQUIET",
            "-sDEVICE=png16m",
            "-r144",
            `-dFirstPage=${pageNum}`,
            `-dLastPage=${pageNum}`,
            `-sOutputFile=${tmpPng}`,
            pdfAbsPath,
          ],
          { timeout: timeoutMs },
        );
        if (await isValidPngFile(tmpPng)) {
          await rename(tmpPng, outPngPath);
          return { renderer: "gs" };
        }
        lastRenderErr = { code: "page_out_of_range", message: `Page ${pageNum} does not exist in this PDF.` };
      } catch (err) {
        if (err?.code !== "ENOENT" && err?.code !== "EPERM" && err?.code !== "EACCES") {
          lastRenderErr = {
            code: "page_out_of_range",
            message: `Page ${pageNum} could not be rendered. Check that this page number exists in the PDF.`,
          };
        }
      }
      await rm(tmpPng, { force: true }).catch(() => {});
    }

    if (process.platform === "darwin" && !disableMacPdfKit && !lastRenderErr && existsSync("/usr/bin/swift")) {
      const swiftScript = join(cacheDir, ".render-pdf-page.swift");
      const moduleCacheDir = join(tmpdir(), "thesis-workbench-swift-module-cache");
      await mkdir(moduleCacheDir, { recursive: true }).catch(() => {});
      await writeFile(swiftScript, MAC_PDFKIT_RENDER_SWIFT, "utf8");
      try {
        await execFileAsync(
          "/usr/bin/swift",
          ["-module-cache-path", moduleCacheDir, swiftScript, pdfAbsPath, String(pageNum), tmpPng],
          { timeout: timeoutMs },
        );
        if (await isValidPngFile(tmpPng)) {
          await rename(tmpPng, outPngPath);
          return { renderer: "pdfkit" };
        }
      } catch (err) {
        const stderr = String(err?.stderr || "");
        const oorMatch = stderr.match(/PAGE_OUT_OF_RANGE:(\d+)/);
        if (oorMatch) {
          const totalPages = Number(oorMatch[1]);
          const e = new Error(`Page ${pageNum} does not exist in this PDF (${totalPages} page${totalPages === 1 ? "" : "s"} total).`);
          e.code = "page_out_of_range";
          e.totalPages = totalPages;
          throw e;
        }
        if (stderr.includes("INVALID_PDF")) {
          const e = new Error("This file could not be opened as a valid PDF.");
          e.code = "invalid_pdf";
          throw e;
        }
        if (err?.code !== "ENOENT" && err?.code !== "EPERM" && err?.code !== "EACCES") {
          lastRenderErr = {
            code: "render_failed",
            message: "Could not render this PDF page preview locally.",
          };
        }
      }
      await rm(tmpPng, { force: true }).catch(() => {});
    }

    if (lastRenderErr) {
      const e = new Error(lastRenderErr.message);
      e.code = lastRenderErr.code;
      throw e;
    }

    const unavail = new Error(
      "Printed page preview is not available on this computer because no local PDF renderer (pdftoppm, Ghostscript, or macOS PDFKit) was found.",
    );
    unavail.code = "pdf_renderer_unavailable";
    throw unavail;
  } finally {
    await rm(tmpPng, { force: true }).catch(() => {});
  }
}

const ASSET_MIME = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
  [".pdf", "application/pdf"],
]);

const TEXT_PREVIEW_EXTS = new Set([".csv", ".tsv", ".md", ".txt", ".tex", ".r", ".py", ".yaml", ".yml", ".json"]);

function resolveSafeProjectPath(rootDir, relPath) {
  if (!relPath || typeof relPath !== "string") return null;
  const cleaned = relPath.replace(/^\/+/, "");
  const full = resolve(rootDir, cleaned);
  const rel = relative(rootDir, full);
  if (!rel || isAbsolute(rel) || rel.startsWith("..") || rel.includes("..\\") || rel.includes("../")) {
    return null;
  }
  return { full, rel: rel.split("\\").join("/") };
}

function parseDelimited(text, delimiter = ",") {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) throw new Error("Request body too large");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

async function readRawBody(req, maxBytes = 50 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error(`File exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createWorkbenchHandler(
  projectDir,
  {
    pubbugBin,
    adapter,
    workspaceDir = getDefaultWorkspaceDir(),
    examplesDir,
    uiHtmlPath = UI_HTML_PATH,
    startOnHub = false,
    settingsPath,
    fetchImpl,
    aiRunnerOptions = {},
    pdfRendererOptions = {},
    apiPrefix = "/api",
    csrfToken = randomBytes(24).toString("hex"),
  } = {},
) {
  const cleanApiPrefix = String(apiPrefix || "/api").replace(/\/+$/, "") || "/api";
  const hubListOpts = examplesDir !== undefined ? { examplesDir } : {};
  let rootDir = projectDir ? resolve(projectDir) : null;
  if (rootDir && !existsSync(join(rootDir, MANIFEST_FILENAME))) {
    rootDir = null;
  }
  const hubDir = resolve(workspaceDir);
  let activeAiRun = null;
  let activeAiChild = null;
  let processingInbox = false;

  async function processInboxIfPresent(dir) {
    if (!dir || processingInbox) return null;
    const inboxDir = join(dir, STATE_DIRNAME, "inbox");
    if (!existsSync(inboxDir)) return null;
    processingInbox = true;
    try {
      const entries = await readdir(inboxDir, { withFileTypes: true }).catch(() => []);
      const jsonFiles = entries
        .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".json"))
        .map((e) => e.name)
        .sort();
      if (jsonFiles.length === 0) return null;

      const processedDir = join(inboxDir, "processed");
      await mkdir(processedDir, { recursive: true });
      let lastApplied = null;
      for (const fname of jsonFiles) {
        const srcPath = join(inboxDir, fname);
        try {
          const raw = await readFile(srcPath, "utf8");
          const bundle = extractBundleFromText(raw);
          const applied = await applyBundle(dir, bundle, {
            pubbugBin,
            adapter,
            backendName: "External AI Client (Auto-Synced)",
            rawResponseText: raw,
          });
          await rename(srcPath, join(processedDir, `${Date.now()}-${fname}`));
          const now = Date.now();
          activeAiRun = {
            id: `inbox-${now}`,
            projectDir: dir,
            state: "done",
            backend: "external_client",
            backendName: "External AI Client (Auto-Synced)",
            startedAt: now,
            finishedAt: now,
            message: `Auto-imported ${fname}: ${applied.applied.summary}`,
            summary: applied.applied.summary,
            applied: applied.applied,
            logs: [
              { t: 0, text: `Detected ${fname} in ${STATE_DIRNAME}/inbox/` },
              { t: 0, text: `Applied updates, ran offline PubBug checks & refreshed report: ${applied.applied.summary}` },
            ],
            error: "",
          };
          await persistAiRun(dir, activeAiRun);
          lastApplied = activeAiRun;
        } catch (err) {
          // Wait if file is half-written; if older than 5s, record parse error
          const st = await stat(srcPath).catch(() => null);
          if (st && Date.now() - st.mtimeMs > 5000) {
            await rename(srcPath, join(processedDir, `failed-${Date.now()}-${fname}`)).catch(() => {});
            const now = Date.now();
            activeAiRun = {
              id: `inbox-err-${now}`,
              projectDir: dir,
              state: "error",
              backend: "external_client",
              backendName: "External AI Client",
              startedAt: now,
              finishedAt: now,
              message: `Could not apply ${fname}: ${err instanceof Error ? err.message : String(err)}`,
              summary: "",
              logs: [{ t: 0, text: `Error applying ${fname}: ${err instanceof Error ? err.message : String(err)}` }],
              error: err instanceof Error ? err.message : String(err),
            };
          }
        }
      }
      return lastApplied;
    } finally {
      processingInbox = false;
    }
  }

  async function persistAiRun(dir, runObj) {
    if (!dir || !runObj) return;
    try {
      const stateDir = join(dir, STATE_DIRNAME);
      await mkdir(stateDir, { recursive: true });
      await writeFile(join(stateDir, "ai-run.json"), JSON.stringify(runObj, null, 2), "utf8");
    } catch {
      // non-fatal
    }
  }

  async function clearPersistedAiRun(dir) {
    if (!dir) return;
    try {
      await rm(join(dir, STATE_DIRNAME, "ai-run.json"), { force: true });
    } catch {
      // non-fatal
    }
  }

  async function loadPersistedAiRun(dir) {
    if (!dir) return null;
    try {
      const raw = await readFile(join(dir, STATE_DIRNAME, "ai-run.json"), "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && parsed.state === "running") {
        // Server restarted while a previous run was active; mark cleanly instead of hanging forever
        parsed.state = "interrupted";
        parsed.message = "Previous server session restarted before this run finished. Click Run with AI to re-run.";
        parsed.finishedAt = parsed.finishedAt || Date.now();
      }
      return parsed;
    } catch {
      return null;
    }
  }

  const handler = async (req, res) => {
    if (typeof res.setHeader === "function") {
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    const rawUrl = new URL(req.url || "/", "http://127.0.0.1");
    const pathname =
      cleanApiPrefix !== "/api" && rawUrl.pathname.startsWith(`${cleanApiPrefix}/`)
        ? `/api${rawUrl.pathname.slice(cleanApiPrefix.length)}`
        : cleanApiPrefix !== "/api" && rawUrl.pathname.startsWith("/api/")
          ? "/__unmounted__"
          : rawUrl.pathname;
    const url = { pathname, searchParams: rawUrl.searchParams };
    const authError = validateLoopbackRequest(req, pathname, csrfToken);
    if (authError) {
      sendJson(res, 403, { error: authError });
      return;
    }
    try {
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        const rawHtml = await readFile(uiHtmlPath, "utf8");
        const metaTag = `<meta name="pubbug-csrf" content="${csrfToken}" />`;
        const html = rawHtml.includes("</head>")
          ? rawHtml.replace("</head>", `  ${metaTag}\n</head>`)
          : `${metaTag}\n${rawHtml}`;
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/hub/projects") {
        const projects = await listHubProjects({ workspaceDir: hubDir, activeDir: rootDir, ...hubListOpts });
        const hasLiveRun = Boolean(activeAiRun && activeAiRun.state === "running");
        sendJson(res, 200, {
          startOnHub: hasLiveRun ? false : Boolean(startOnHub || !rootDir),
          activeDir: rootDir,
          workspaceDir: hubDir,
          projects,
        });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/hub/delete") {
        const body = await readJsonBody(req);
        if (body.all === true) {
          const resClear = await clearAllLocalProjects({ workspaceDir: hubDir });
          if (rootDir && !relative(hubDir, rootDir).startsWith("..")) rootDir = null;
          const projects = await listHubProjects({ workspaceDir: hubDir, activeDir: rootDir, ...hubListOpts });
          sendJson(res, 200, { ok: true, ...resClear, projects });
          return;
        }
        const resDel = await deleteLocalProject({ workspaceDir: hubDir, targetDir: body.dir });
        if (rootDir && resolve(rootDir) === resDel.deleted) rootDir = null;
        const projects = await listHubProjects({ workspaceDir: hubDir, activeDir: rootDir, ...hubListOpts });
        sendJson(res, 200, { ok: true, ...resDel, projects });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/clear-cache") {
        if (!rootDir) {
          sendJson(res, 400, { error: "No active project" });
          return;
        }
        await clearProjectCache(rootDir);
        if (activeAiRun && activeAiRun.projectDir === rootDir && activeAiRun.state !== "running") {
          activeAiRun = null;
        }
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: true, status });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/hub/open") {
        const body = await readJsonBody(req);
        const target = body.dir ? resolve(String(body.dir)) : null;
        if (!target || !existsSync(join(target, MANIFEST_FILENAME))) {
          sendJson(res, 404, { error: `Selected folder does not contain a ${MANIFEST_FILENAME} project` });
          return;
        }
        rootDir = target;
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: true, activeDir: rootDir, status });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/hub/upload") {
        const rawName = req.headers?.["x-filename"] ? decodeURIComponent(String(req.headers["x-filename"])) : "dissertation.pdf";
        const rawTitle = req.headers?.["x-title"] ? decodeURIComponent(String(req.headers["x-title"])) : "";
        const buffer = await readRawBody(req, 50 * 1024 * 1024);
        const created = await createProjectFromUpload({
          workspaceDir: hubDir,
          filename: rawName,
          buffer,
          title: rawTitle || undefined,
          pubbugBin: pubbugBin || "auto",
          adapter,
        });
        rootDir = created.projectDir;
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: true, activeDir: rootDir, status, report: created.report });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/hub/import-url") {
        const body = await readJsonBody(req);
        try {
          const created = await createProjectFromUrl({
            workspaceDir: hubDir,
            inputUrl: body.url,
            pubbugBin: pubbugBin || "auto",
            adapter,
            ...(fetchImpl ? { fetchImpl } : {}),
            ...(typeof body.openAlexFallback === "boolean" ? { openAlexFallback: body.openAlexFallback } : {}),
            ...(typeof body.fetchpdfFallback === "boolean" ? { fetchpdfFallback: body.fetchpdfFallback } : {}),
          });
          rootDir = created.projectDir;
          const status = await getProjectStatus(rootDir);
          sendJson(res, 200, {
            ok: true,
            activeDir: rootDir,
            sourceUrl: created.sourceUrl,
            pdfUrl: created.pdfUrl,
            recoverySource: created.recoverySource || "direct",
            status,
            report: created.report,
          });
        } catch (err) {
          if (err && err.needsBrowserDownload) {
            sendJson(res, 422, {
              error: err.message,
              needsBrowserDownload: true,
              openUrl: err.openUrl || body.url,
            });
            return;
          }
          throw err;
        }
        return;
      }

      if (!rootDir) {
        sendJson(res, 200, { noProject: true, startOnHub: true });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/asset") {
        const reqPath = url.searchParams.get("path") || "";
        const safe = resolveSafeProjectPath(rootDir, reqPath);
        if (!safe) {
          sendJson(res, 403, { error: "Path must stay inside the local dissertation folder" });
          return;
        }
        const mime = ASSET_MIME.get(extname(safe.full).toLowerCase());
        if (!mime) {
          sendJson(res, 400, { error: "Unsupported asset file type" });
          return;
        }
        try {
          const data = await readFile(safe.full);
          res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store" });
          res.end(data);
        } catch {
          sendJson(res, 404, { error: `Asset not found: ${safe.rel}` });
        }
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/preview") {
        const reqPath = url.searchParams.get("path") || "";
        const safe = resolveSafeProjectPath(rootDir, reqPath);
        if (!safe) {
          sendJson(res, 403, { error: "Path must stay inside the local dissertation folder" });
          return;
        }
        const ext = extname(safe.full).toLowerCase();
        if (ext === ".pdf") {
          sendJson(res, 200, {
            kind: "pdf",
            path: safe.rel,
            assetUrl: `${cleanApiPrefix}/asset?path=${encodeURIComponent(safe.rel)}`,
          });
          return;
        }
        if (!TEXT_PREVIEW_EXTS.has(ext)) {
          sendJson(res, 400, { error: `Preview not supported for ${ext || "binary"} files` });
          return;
        }
        try {
          const raw = await readFile(safe.full, "utf8");
          if (ext === ".csv" || ext === ".tsv") {
            const parsed = parseDelimited(raw, ext === ".tsv" ? "\t" : ",");
            sendJson(res, 200, {
              kind: "table",
              path: safe.rel,
              headers: parsed[0] || [],
              rows: parsed.slice(1, 201),
              totalRows: Math.max(0, parsed.length - 1),
            });
          } else {
            sendJson(res, 200, {
              kind: "text",
              path: safe.rel,
              content: raw.slice(0, 64_000),
              truncated: raw.length > 64_000,
            });
          }
        } catch {
          sendJson(res, 404, { error: `File not found: ${safe.rel}` });
        }
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/page-preview") {
        const reqFile = url.searchParams.get("file") || "";
        if (!reqFile.trim()) {
          sendJson(res, 400, { error: "A PDF file path is required." });
          return;
        }
        const safe = resolveSafeProjectPath(rootDir, reqFile);
        if (!safe) {
          sendJson(res, 403, { error: "File path must stay inside the local dissertation folder." });
          return;
        }
        if (extname(safe.full).toLowerCase() !== ".pdf") {
          sendJson(res, 400, { error: "Page previews are only available for PDF files." });
          return;
        }
        const rawPage = String(url.searchParams.get("page") || "").trim();
        if (!/^[1-9]\d*$/.test(rawPage)) {
          sendJson(res, 400, { error: "Page number must be a whole number starting at 1." });
          return;
        }
        const pageNum = Number(rawPage);
        if (!Number.isSafeInteger(pageNum) || pageNum > 100_000) {
          sendJson(res, 400, { error: "Page number is out of range." });
          return;
        }
        if (!existsSync(safe.full)) {
          sendJson(res, 404, { error: `PDF file not found: ${safe.rel}` });
          return;
        }
        try {
          const [realRoot, realTarget] = await Promise.all([realpath(rootDir), realpath(safe.full)]);
          const realRel = relative(realRoot, realTarget);
          if (!realRel || isAbsolute(realRel) || realRel.startsWith("..")) {
            sendJson(res, 403, { error: "File path must stay inside the local dissertation folder." });
            return;
          }
        } catch {
          sendJson(res, 404, { error: `PDF file not found: ${safe.rel}` });
          return;
        }
        const headBuf = await readFile(safe.full);
        if (headBuf.length < 5 || !headBuf.subarray(0, 5).equals(PDF_MAGIC)) {
          sendJson(res, 400, { error: "This file does not appear to be a valid PDF." });
          return;
        }
        const fileHash = (await sha256File(safe.full)).slice(0, 16);
        const cacheDir = join(rootDir, STATE_DIRNAME, "cache", "page-previews");
        const cachedPng = join(cacheDir, `${fileHash}-p${pageNum}.png`);
        if (existsSync(cachedPng) && (await isValidPngFile(cachedPng))) {
          const data = await readFile(cachedPng);
          res.writeHead(200, {
            "Content-Type": "image/png",
            "Cache-Control": "no-store",
            "X-Page-Preview-Cache": "hit",
          });
          res.end(data);
          return;
        }
        try {
          await renderPdfPageToPng(safe.full, pageNum, cachedPng, pdfRendererOptions);
          const data = await readFile(cachedPng);
          res.writeHead(200, {
            "Content-Type": "image/png",
            "Cache-Control": "no-store",
            "X-Page-Preview-Cache": "miss",
          });
          res.end(data);
        } catch (err) {
          if (err?.code === "pdf_renderer_unavailable") {
            sendJson(res, 501, { error: err.message, code: err.code });
          } else if (err?.code === "page_out_of_range" || err?.code === "invalid_pdf") {
            sendJson(res, 400, {
              error: err.message,
              code: err.code,
              ...(err.totalPages ? { totalPages: err.totalPages } : {}),
            });
          } else {
            sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
          }
        }
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/state") {
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, status);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/check") {
        const body = await readJsonBody(req);
        const chapterId = body.chapterId ? String(body.chapterId) : null;
        const useCache = body.useCache !== false;
        const report = await runChecks(rootDir, { chapterId, useCache, pubbugBin, adapter });
        sendJson(res, 200, report);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/verify-chapter") {
        const body = await readJsonBody(req);
        if (!body.chapterId) {
          sendJson(res, 400, { error: "chapterId is required" });
          return;
        }
        const result = await verifyChapter(rootDir, String(body.chapterId), {
          force: Boolean(body.force),
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/metadata") {
        const body = await readJsonBody(req);
        const { manifest } = await loadManifest(rootDir);
        if (body.doi !== undefined) {
          const rawDoi = String(body.doi || "").trim();
          if (!rawDoi) {
            delete manifest.doi;
          } else {
            const norm = normalizeDoi(rawDoi);
            if (!isValidPubBugDoi(norm)) {
              sendJson(res, 400, {
                error: "Enter a valid published DOI (e.g. 10.12794/metadc1833419) or UNT ARK URL.",
              });
              return;
            }
            manifest.doi = norm;
          }
        }
        if (body.mode !== undefined && VALID_MODES.has(String(body.mode))) {
          manifest.mode = String(body.mode);
        }
        if (body.title !== undefined && String(body.title).trim()) {
          manifest.title = String(body.title).trim();
        }
        await saveManifest(rootDir, manifest);
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: true, doi: manifest.doi || "", mode: manifest.mode, status });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/pubbug/handoff") {
        const body = await readJsonBody(req);
        const status = await getProjectStatus(rootDir);
        const manifest = status.manifest || {};
        const doi = body.doi !== undefined ? String(body.doi) : manifest.doi || "";
        const disagreement = body.disagreementId
          ? (manifest.disagreements || []).find((d) => d.id === String(body.disagreementId)) || null
          : body.disagreement || null;
        const finding = body.finding || null;
        const handoff = buildPubBugHandoff({
          doi,
          title: manifest.title || "",
          finding,
          disagreement,
          origin: body.origin ? String(body.origin) : "https://pubbug.org",
        });
        if (!handoff.eligible) {
          sendJson(res, 400, { error: handoff.reason, ...handoff });
          return;
        }
        sendJson(res, 200, handoff);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/pubbug/screen-references") {
        const body = await readJsonBody(req);
        const { manifest } = await loadManifest(rootDir);
        const store = new NodeWorkspaceStore(rootDir);
        const extracted =
          Array.isArray(body.identifiers) || typeof body.text === "string"
            ? { identifiers: [], totalFound: 0, truncated: false, sources: [] }
            : await extractProjectReferenceIdentifiersFromStore(store, {
                excludeDoi: manifest.doi || "",
              });
        const handoff = buildPubBugScreenHandoff({
          identifiers: Array.isArray(body.identifiers) ? body.identifiers : extracted.identifiers,
          text: typeof body.text === "string" ? body.text : "",
          origin: body.origin ? String(body.origin) : "https://pubbug.org",
        });
        if (!handoff.eligible) {
          sendJson(res, 400, { error: handoff.reason, ...handoff, sources: extracted.sources });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          ...handoff,
          sources: extracted.sources,
          totalFound: extracted.totalFound || handoff.count,
          truncated: Boolean(extracted.truncated),
        });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/disagreements") {
        const body = await readJsonBody(req);
        const { manifest } = await loadManifest(rootDir);
        const id = String(body.id || `dis-${manifest.disagreements.length + 1}`);
        const status = VALID_DISAGREEMENT_STATUSES.has(body.status) ? body.status : "open";
        const existing = manifest.disagreements.find((d) => d.id === id);
        if (existing) {
          existing.status = status;
          if (body.resolution !== undefined) existing.resolution = String(body.resolution);
          if (Array.isArray(body.hypotheses)) existing.hypotheses = body.hypotheses;
          if (body.evidence_image !== undefined) existing.evidence_image = String(body.evidence_image);
          if (body.evidence_caption !== undefined) existing.evidence_caption = String(body.evidence_caption);
          if (body.page !== undefined && Number.isInteger(Number(body.page)) && Number(body.page) >= 1) {
            existing.page = Number(body.page);
          }
          if (body.source_file !== undefined) existing.source_file = String(body.source_file);
        } else {
          manifest.disagreements.push({
            id,
            chapter: String(body.chapter || ""),
            exhibit: String(body.exhibit || ""),
            reported: String(body.reported || ""),
            computed: String(body.computed || ""),
            source_detector: String(body.source_detector || "ui"),
            status,
            hypotheses: Array.isArray(body.hypotheses) ? body.hypotheses : [],
            resolution: String(body.resolution || ""),
            ...(body.evidence_image ? { evidence_image: String(body.evidence_image) } : {}),
            ...(body.evidence_caption ? { evidence_caption: String(body.evidence_caption) } : {}),
            ...(Number.isInteger(Number(body.page)) && Number(body.page) >= 1 ? { page: Number(body.page) } : {}),
            ...(body.source_file ? { source_file: String(body.source_file) } : {}),
          });
        }
        await saveManifest(rootDir, manifest);
        sendJson(res, 200, { ok: true, id, disagreements: manifest.disagreements });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/blockers") {
        const body = await readJsonBody(req);
        const { manifest } = await loadManifest(rootDir);
        const id = String(body.id || `blk-${manifest.blockers.length + 1}`);
        const entry = {
          id,
          chapter: String(body.chapter || ""),
          kind: String(body.kind || "engine_fallback"),
          source_path: String(body.source_path || ""),
          fallback: String(body.fallback || ""),
          exact_reproduction: String(body.exact_reproduction || "not_possible"),
          sufficient_statistics: {
            found: Boolean(body.sufficient_found),
            what: String(body.sufficient_what || ""),
            sufficient: Boolean(body.sufficient_ok),
            why: String(body.sufficient_why || ""),
          },
          decision: {
            by: "person",
            date: new Date().toISOString().slice(0, 10),
            summary: String(body.decision_summary || ""),
          },
        };
        const idx = manifest.blockers.findIndex((b) => b.id === id);
        if (idx >= 0) manifest.blockers[idx] = entry;
        else manifest.blockers.push(entry);
        await saveManifest(rootDir, manifest);
        sendJson(res, 200, { ok: true, id, blockers: manifest.blockers });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/dossier") {
        const markdown = await generateDossierMarkdown(rootDir);
        sendJson(res, 200, { markdown });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/export") {
        const format = url.searchParams.get("format") || "markdown";
        const status = await getProjectStatus(rootDir);
        let content = "";
        let filename = DEFAULT_DOSSIER_FILENAME;
        let contentType = "text/markdown; charset=utf-8";
        if (format === "codecheck-yml") {
          content = generateCodecheckYaml(status, { projectDir: rootDir });
          filename = "codecheck.yml";
          contentType = "text/yaml; charset=utf-8";
        } else if (format === "codecheck-html") {
          content = generateCodecheckCertificateHtml(status, {
            showBackLink: url.searchParams.get("raw") === "1",
          });
          filename = "VERIFICATION-CERTIFICATE.html";
          contentType = "text/html; charset=utf-8";
        } else if (format === "ssde-readme") {
          content = generateSsdeReadmeMarkdown(status);
          filename = "REPLICATION-README.md";
          contentType = "text/markdown; charset=utf-8";
        } else if (format === "markdown") {
          content = await generateDossierMarkdown(rootDir);
        } else {
          sendJson(res, 400, { error: `Unsupported export format: ${format}` });
          return;
        }
        if (url.searchParams.get("raw") === "1") {
          res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
          res.end(content);
          return;
        }
        sendJson(res, 200, { format, filename, content });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/preflight") {
        const preflight = await runProjectPreflight(rootDir);
        sendJson(res, 200, preflight);
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/ai/status") {
        const aiStatus = await detectAiBackends({
          ...(settingsPath ? { settingsPath } : {}),
          ...aiRunnerOptions,
        });
        sendJson(res, 200, aiStatus);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/ai/settings") {
        const body = await readJsonBody(req);
        const patch = {};
        if (body.geminiApiKey) patch.geminiApiKey = String(body.geminiApiKey).trim();
        if (body.geminiModel) patch.geminiModel = String(body.geminiModel).trim();
        if (body.preferredHarness) patch.preferredHarness = String(body.preferredHarness).trim();
        await saveSettings(patch, ...(settingsPath ? [settingsPath] : []));
        const aiStatus = await detectAiBackends({
          ...(settingsPath ? { settingsPath } : {}),
          ...aiRunnerOptions,
        });
        sendJson(res, 200, { ok: true, ...aiStatus });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/ai/run-status") {
        if (rootDir && (!activeAiRun || activeAiRun.state !== "running")) {
          await processInboxIfPresent(rootDir);
        }
        const inMemoryForProject =
          activeAiRun && (activeAiRun.state === "running" || !rootDir || activeAiRun.projectDir === rootDir)
            ? activeAiRun
            : null;
        const runToShow = inMemoryForProject || (await loadPersistedAiRun(rootDir));
        const manifestStat = rootDir ? await stat(join(rootDir, MANIFEST_FILENAME)).catch(() => null) : null;
        sendJson(res, 200, {
          running: Boolean(activeAiRun && activeAiRun.state === "running"),
          run: runToShow,
          manifestMtimeMs: manifestStat ? manifestStat.mtimeMs : 0,
        });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/ai/dismiss") {
        if (activeAiRun && activeAiRun.state !== "running" && (!rootDir || activeAiRun.projectDir === rootDir)) {
          activeAiRun = null;
        }
        if (rootDir && (!activeAiRun || activeAiRun.state !== "running" || activeAiRun.projectDir !== rootDir)) {
          await clearPersistedAiRun(rootDir);
        }
        sendJson(res, 200, {
          ok: true,
          run: activeAiRun && activeAiRun.state === "running" ? activeAiRun : null,
        });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/ai/last-output") {
        if (!rootDir) {
          sendJson(res, 400, { error: "Open a dissertation project first." });
          return;
        }
        const outPath = join(rootDir, STATE_DIRNAME, "ai-last-output.md");
        if (existsSync(outPath)) {
          const content = await readFile(outPath, "utf8");
          sendJson(res, 200, { exists: true, content });
          return;
        }
        // Synthesize a clean readable summary from manifest.ai_history + ai-run.json for runs applied earlier
        const { manifest } = await loadManifest(rootDir);
        const persistedRun = await loadPersistedAiRun(rootDir);
        const history = Array.isArray(manifest.ai_history) ? manifest.ai_history : [];
        const latest = history[history.length - 1] || null;
        if (!latest && !persistedRun) {
          sendJson(res, 200, { exists: false, content: "No AI analysis has been applied to this project yet." });
          return;
        }
        const aiDis = (manifest.disagreements || []).filter((d) => d.source_detector === "ai-helper");
        const aiBlk = (manifest.blockers || []).filter((b) => b.decision?.by === "ai-harness");
        const lines = [
          "# Latest AI Analysis",
          "",
          ...(latest?.applied_at ? [`- **Applied at:** ${latest.applied_at}`] : []),
          ...(latest?.backend || persistedRun?.backendName
            ? [`- **Assistant:** ${latest?.backend || persistedRun?.backendName}`]
            : []),
          `- **Summary:** ${latest?.summary || persistedRun?.summary || persistedRun?.message || ""}`,
          "",
        ];
        if (aiDis.length > 0) {
          lines.push("## AI-Added Findings & Disagreements", "");
          for (const d of aiDis) {
            lines.push(`### ${d.exhibit || d.id} (\`${d.status}\`)`);
            lines.push(`- **Printed:** ${d.reported}`);
            lines.push(`- **Computed:** ${d.computed}`);
            if (d.resolution) lines.push(`- **Verdict:** ${d.resolution}`);
            lines.push("");
          }
        }
        if (aiBlk.length > 0) {
          lines.push("## Blocker Decisions", "");
          for (const b of aiBlk) {
            lines.push(`- **${b.id}** (\`${b.kind}\`): ${b.decision?.summary || b.source_path}`);
          }
          lines.push("");
        }
        if (Array.isArray(persistedRun?.logs) && persistedRun.logs.length > 0) {
          lines.push("## Run Activity Log", "");
          for (const item of persistedRun.logs) {
            const m = Math.floor((item.t || 0) / 60);
            const s = String((item.t || 0) % 60).padStart(2, "0");
            lines.push(`- \`${m}:${s}\` ${item.text}`);
          }
          lines.push("");
        }
        sendJson(res, 200, { exists: true, content: lines.join("\n") });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/ai/client-prompt") {
        if (!rootDir) {
          sendJson(res, 400, { error: "Open a dissertation project first." });
          return;
        }
        const mode = url.searchParams.get("mode") === "extended" ? "extended" : "standard";
        const status = await getProjectStatus(rootDir);
        await mkdir(join(rootDir, STATE_DIRNAME, "inbox"), { recursive: true });
        sendJson(res, 200, {
          prompt: buildClientCopyPrompt(rootDir, status, { mode }),
          mode,
          inboxDir: join(rootDir, STATE_DIRNAME, "inbox"),
          projectDir: rootDir,
        });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/ai/cancel") {
        if (activeAiChild) {
          try { activeAiChild.kill("SIGTERM"); } catch {}
          activeAiChild = null;
        }
        if (activeAiRun && activeAiRun.state === "running") {
          activeAiRun.state = "cancelled";
          activeAiRun.message = "Cancelled by user.";
          activeAiRun.finishedAt = Date.now();
          await persistAiRun(activeAiRun.projectDir || rootDir, activeAiRun);
        }
        sendJson(res, 200, { ok: true, run: activeAiRun });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/ai/run") {
        const body = await readJsonBody(req);
        if (activeAiRun && activeAiRun.state === "running") {
          sendJson(res, 200, { ok: true, alreadyRunning: true, run: activeAiRun });
          return;
        }
        if (body.geminiApiKey) {
          await saveSettings({ geminiApiKey: String(body.geminiApiKey).trim() }, ...(settingsPath ? [settingsPath] : []));
        }
        const backend = body.backend ? String(body.backend) : "";
        const analysisMode = body.mode === "extended" ? "extended" : "standard";
        const label = body.label ? String(body.label) : backend || "AI";
        const runId = `run-${Date.now()}`;
        const startedAt = Date.now();
        const runDir = rootDir;
        activeAiRun = {
          id: runId,
          projectDir: runDir,
          state: "running",
          backend,
          backendName: label,
          startedAt,
          finishedAt: null,
          message: `Launching ${label}...`,
          logs: [{ t: 0, text: `Launching ${label}...` }],
          error: "",
          summary: "",
        };
        await persistAiRun(runDir, activeAiRun);

        const appendLog = (text) => {
          if (!activeAiRun || activeAiRun.id !== runId) return;
          const clean = String(text || "").trim();
          if (!clean) return;
          const prev = activeAiRun.logs[activeAiRun.logs.length - 1];
          if (prev && prev.text === clean) return;
          const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
          activeAiRun.logs.push({ t: elapsedSec, text: clean });
          if (activeAiRun.logs.length > 80) activeAiRun.logs.shift();
          activeAiRun.message = clean;
          persistAiRun(runDir, activeAiRun);
        };

        // Run asynchronously so UI gets immediate response + live progress polling
        runAutonomousAnalysis(runDir, {
          backend,
          mode: analysisMode,
          pubbugBin,
          adapter,
          ...(settingsPath ? { settingsPath } : {}),
          ...(fetchImpl ? { fetchImpl } : {}),
          ...aiRunnerOptions,
          apiKeyOverride: body.geminiApiKey ? String(body.geminiApiKey).trim() : undefined,
          onProgress: (msg) => {
            if (activeAiRun && activeAiRun.id === runId && activeAiRun.state === "running") {
              appendLog(msg);
            }
          },
          onChild: (child) => {
            activeAiChild = child;
          },
        })
          .then((result) => {
            activeAiChild = null;
            if (activeAiRun && activeAiRun.id === runId && activeAiRun.state === "running") {
              activeAiRun.state = "done";
              activeAiRun.backendName = result.backendName || label;
              activeAiRun.summary = result.applied?.summary || "Updated report.";
              activeAiRun.applied = result.applied || null;
              appendLog(`Done: ${activeAiRun.summary}`);
              activeAiRun.finishedAt = Date.now();
              persistAiRun(runDir, activeAiRun);
            }
          })
          .catch((err) => {
            activeAiChild = null;
            if (activeAiRun && activeAiRun.id === runId && activeAiRun.state === "running") {
              activeAiRun.state = "error";
              activeAiRun.error = err instanceof Error ? err.message : String(err);
              appendLog(`Error: ${activeAiRun.error}`);
              activeAiRun.finishedAt = Date.now();
              persistAiRun(runDir, activeAiRun);
            }
          });

        sendJson(res, 200, { ok: true, run: activeAiRun });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/ai/prompt") {
        const task = url.searchParams.get("task") || "triage-h1";
        const disagreementId = url.searchParams.get("disagreementId") || "";
        const agentMode = url.searchParams.get("agentMode") || "web_chat";
        const status = await getProjectStatus(rootDir);
        const promptObj = buildAiHelperPrompt({ task, status, disagreementId, agentMode });
        sendJson(res, 200, { ...promptObj, projectDir: rootDir });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/ai/apply") {
        const body = await readJsonBody(req);
        const bundle = body.bundle || extractBundleFromText(body.rawText || "");
        const result = await applyBundle(rootDir, bundle, {
          pubbugBin,
          adapter,
          rawResponseText: body.rawText || "",
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/run-job") {
        const body = await readJsonBody(req);
        if (!body.jobId || body.approve !== true) {
          sendJson(res, 400, { error: "Explicit approval (approve: true) and jobId are required." });
          return;
        }
        const jobLog = await runDeclaredJob(rootDir, String(body.jobId), { approve: true });
        await runChecks(rootDir, { pubbugBin, adapter, useCache: true });
        const dossier = await exportDossier(rootDir, DEFAULT_DOSSIER_FILENAME);
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: jobLog.exitCode === 0, jobLog, status, dossierMarkdown: dossier.markdown });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/rehearse-job") {
        const body = await readJsonBody(req);
        if (!body.jobId || body.approve !== true) {
          sendJson(res, 400, { error: "Explicit approval (approve: true) and jobId are required." });
          return;
        }
        const rehearsal = await rehearseDeclaredJob(rootDir, String(body.jobId), { approve: true });
        await runChecks(rootDir, { pubbugBin, adapter, useCache: true });
        const dossier = await exportDossier(rootDir, DEFAULT_DOSSIER_FILENAME);
        const status = await getProjectStatus(rootDir);
        sendJson(res, 200, { ok: rehearsal.deterministic, rehearsal, status, dossierMarkdown: dossier.markdown });
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  };
  handler.csrfToken = csrfToken;
  return handler;
}

export async function startUiServer(
  projectDir,
  {
    port = 4321,
    pubbugBin,
    adapter,
    workspaceDir,
    examplesDir,
    uiHtmlPath,
    startOnHub = false,
    settingsPath,
    fetchImpl,
    aiRunnerOptions,
    pdfRendererOptions,
    apiPrefix,
    csrfToken,
  } = {},
) {
  const server = createServer(
    createWorkbenchHandler(projectDir, {
      pubbugBin,
      adapter,
      workspaceDir,
      examplesDir,
      uiHtmlPath,
      startOnHub,
      settingsPath,
      fetchImpl,
      aiRunnerOptions,
      pdfRendererOptions,
      apiPrefix,
      csrfToken,
    }),
  );
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, "127.0.0.1", () => resolveListen());
  });
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  return {
    server,
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}`,
  };
}
