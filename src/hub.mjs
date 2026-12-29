import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { initProject, loadManifest, MANIFEST_FILENAME, saveManifest, STATE_DIRNAME } from "./manifest.mjs";
import { runChecks } from "./orchestrator.mjs";
import { PubBugAdapter } from "./pubbug-adapter.mjs";
import { extractDoiFromUrl, isValidPubBugDoi, normalizeDoi } from "./pubbug-handoff.mjs";

const execFileAsync = promisify(execFile);

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_UPLOAD_EXTS = new Set([".pdf", ".docx", ".tex", ".qmd", ".rmd", ".md", ".txt"]);

export function getDefaultWorkspaceDir() {
  return process.env.THESIS_WORKBENCH_HOME
    ? resolve(process.env.THESIS_WORKBENCH_HOME)
    : join(homedir(), "ThesisWorkbench", "projects");
}

function slugifyName(name, fallback = "dissertation") {
  const s = String(name || "")
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || fallback;
}

function uniqueProjectDir(workspaceDir, baseSlug) {
  let candidate = join(workspaceDir, baseSlug);
  if (!existsSync(candidate)) return candidate;
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 12);
  candidate = join(workspaceDir, `${baseSlug}-${stamp}`);
  let n = 2;
  while (existsSync(candidate)) {
    candidate = join(workspaceDir, `${baseSlug}-${stamp}-${n++}`);
  }
  return candidate;
}

export async function listHubProjects({
  workspaceDir = getDefaultWorkspaceDir(),
  activeDir = null,
  examplesDir = join(PACKAGE_ROOT, "examples"),
} = {}) {
  const projects = [];
  const seen = new Set();

  const tryAdd = async (dir, kind, badge, displayTitle = "") => {
    const abs = resolve(dir);
    if (seen.has(abs)) return;
    if (!existsSync(join(abs, MANIFEST_FILENAME))) return;
    seen.add(abs);
    try {
      const { manifest } = await loadManifest(abs);
      projects.push({
        dir: abs,
        title: displayTitle || manifest.title,
        manifestTitle: manifest.title,
        author: manifest.author || "",
        mode: manifest.mode,
        chapterCount: manifest.chapters.length,
        disagreementCount: manifest.disagreements.length,
        kind,
        badge,
        active: activeDir ? resolve(activeDir) === abs : false,
      });
    } catch {
      // Skip unreadable manifests cleanly
    }
  };

  // Bundled showcase walkthroughs shipped with Thesis Workbench (omitted when examplesDir is null)
  if (examplesDir) {
    const resolvedExamples = resolve(examplesDir);
    await tryAdd(
      join(resolvedExamples, "okusipe-2026"),
      "example",
      "Sample climate-policy dissertation · reversed ANOVAs, page crops & interactive checks",
      "Explore an Example Dissertation",
    );
    await tryAdd(
      join(resolvedExamples, "psychometric-dissertation"),
      "example",
      "Sample thesis draft · see how statistical flags and outdated-table alerts work",
      "Explore an In-Progress Draft Example",
    );
  }

  // Currently opened project if outside defaults
  if (activeDir) {
    await tryAdd(activeDir, "local", "Current project");
  }

  // User's saved local projects inside workspaceDir
  if (existsSync(workspaceDir)) {
    const entries = await readdir(workspaceDir, { withFileTypes: true }).catch(() => []);
    entries.sort((a, b) => b.name.localeCompare(a.name));
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      await tryAdd(join(workspaceDir, entry.name), "local", "Local project");
    }
  }

  return projects;
}

export async function createProjectFromUpload({
  workspaceDir = getDefaultWorkspaceDir(),
  filename,
  buffer,
  title,
  doi = "",
  mode = "author_draft",
  pubbugBin = "auto",
  adapter: injectedAdapter,
}) {
  const safeBase = basename(String(filename || "dissertation.pdf")).replace(/[^a-zA-Z0-9._ -]/g, "_");
  const ext = extname(safeBase).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
    throw new Error(
      `Unsupported file type "${ext || "unknown"}". Please drop a PDF, Word (.docx), LaTeX (.tex), or Markdown (.md/.txt) file.`,
    );
  }
  if (!buffer || buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (ext === ".pdf") {
    const head = Buffer.from(buffer).subarray(0, 1024).toString("latin1");
    if (!head.includes("%PDF-")) {
      throw new Error(
        "This file is not a valid PDF (it may be an HTML download page or corrupted file). Open the link in your browser, save the actual PDF, and drop it here.",
      );
    }
  }

  await mkdir(workspaceDir, { recursive: true });
  const slug = slugifyName(title || safeBase, "dissertation");
  const projectDir = uniqueProjectDir(workspaceDir, slug);
  const sourcesDir = join(projectDir, "sources");
  await mkdir(sourcesDir, { recursive: true });
  await writeFile(join(sourcesDir, safeBase), buffer);

  const adapter = injectedAdapter || new PubBugAdapter({ pubbugBin });
  const { manifest } = await initProject(projectDir, { mode, pubbugBin, adapter });
  manifest.title = String(title || safeBase.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  if (doi) {
    manifest.doi = normalizeDoi(doi);
  }
  await saveManifest(projectDir, manifest);

  const report = await runChecks(projectDir, { pubbugBin, adapter, useCache: false });
  return { projectDir, manifest, report };
}

export function isBlockedHost(hostname) {
  const raw = String(hostname || "").toLowerCase().trim();
  const h = raw.replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h === "::" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  if (/^0\./.test(h) || /^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  // Carrier-grade NAT / shared address space (RFC 6598: 100.64.0.0/10, e.g. Tailscale)
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  // Block all IPv4-mapped IPv6 (WHATWG URL normalizes ::ffff:127.0.0.1 to hex ::ffff:7f00:1)
  if (h.startsWith("::ffff:")) return true;
  if (/^(?:fc|fd|fe[89ab])[0-9a-f]*:/i.test(h)) return true;
  return false;
}

export function discoverPdfFromHtml(html, baseUrl) {
  const text = String(html || "");
  let title = "";
  const citationTitle = text.match(/<meta[^>]+name=["']citation_title["'][^>]+content=["']([^"']+)["']/i)
    || text.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']citation_title["']/i);
  if (citationTitle) {
    title = citationTitle[1].replace(/\s+/g, " ").trim();
  } else {
    const titleTag = text.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleTag) title = titleTag[1].replace(/\s+/g, " ").trim();
  }

  const patterns = [
    /<meta[^>]+name=["']citation_pdf_url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']citation_pdf_url["']/i,
    /href=["']([^"']*viewcontent\.cgi[^"']*)["']/i,
    /href=["']([^"']+\.pdf(?:\?[^"']*)?)["']/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const rawHref = m[1].replace(/&amp;/g, "&").trim();
      try {
        return { pdfUrl: new URL(rawHref, baseUrl).href, title };
      } catch {
        // continue
      }
    }
  }
  return { pdfUrl: null, title };
}

function extractDispositionFilename(headerVal) {
  const raw = String(headerVal || "");
  if (!raw) return "";
  const star = raw.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\s]+)/i);
  if (star && star[1]) {
    try {
      return decodeURIComponent(star[1].replace(/^["']|["']$/g, ""));
    } catch {
      return star[1].replace(/^["']|["']$/g, "");
    }
  }
  const plain = raw.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i);
  return (plain?.[1] || plain?.[2] || "").trim();
}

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

function isSafeExternalHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    return (u.protocol === "https:" || u.protocol === "http:") && !isBlockedHost(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Resolves open-access PDF download candidates for a published DOI via OpenAlex
 * and Europe PMC (plus `content.openalex.org` when `OPENALEX_API_KEY` is provided).
 * Strictly for published external_replication imports — never called for unpublished drafts.
 */
export async function resolveOpenAlexPdfCandidates(
  doi,
  {
    fetchImpl = globalThis.fetch,
    fetchTimeoutMs = 12_000,
    openAlexApiKey = "",
  } = {},
) {
  const normDoi = normalizeDoi(doi);
  if (!isValidPubBugDoi(normDoi) || typeof fetchImpl !== "function") {
    return { doi: normDoi, title: "", candidates: [] };
  }
  const apiKey = String(openAlexApiKey || "").trim();
  const baseWorkUrl = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(normDoi)}`;
  const workUrl = apiKey ? `${baseWorkUrl}?api_key=${encodeURIComponent(apiKey)}` : baseWorkUrl;

  const opts = {
    headers: {
      "User-Agent": "ThesisWorkbench/0.1 (local academic reproducibility check)",
      Accept: "application/json",
    },
    redirect: "follow",
  };
  if (Number.isFinite(fetchTimeoutMs) && fetchTimeoutMs > 0 && typeof AbortSignal?.timeout === "function") {
    opts.signal = AbortSignal.timeout(fetchTimeoutMs);
  }

  let data = null;
  try {
    const res = await fetchImpl(workUrl, opts);
    if (!res?.ok) return { doi: normDoi, title: "", candidates: [] };
    data = await res.json();
  } catch {
    return { doi: normDoi, title: "", candidates: [] };
  }

  const title = typeof data?.title === "string" ? data.title.replace(/\s+/g, " ").trim() : "";
  const seen = new Set();
  const candidates = [];
  const pushCandidate = (url, source, displayUrl = url) => {
    const clean = String(url || "").trim();
    if (!clean || !isSafeExternalHttpUrl(clean)) return;
    const key = displayUrl.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ url: clean, displayUrl, source });
  };

  if (data?.best_oa_location?.pdf_url) {
    pushCandidate(data.best_oa_location.pdf_url, "openalex_best_oa");
  }
  if (Array.isArray(data?.locations)) {
    for (const loc of data.locations) {
      if (loc?.pdf_url) pushCandidate(loc.pdf_url, "openalex_location");
    }
  }
  const pmcDigits = String(data?.ids?.pmcid || "").match(/(?:^|\/)(?:PMC)?(\d+)\/?$/i)?.[1];
  if (pmcDigits) {
    pushCandidate(
      `https://europepmc.org/backend/ptpmcrender.fcgi?accid=PMC${pmcDigits}&blobtype=pdf`,
      "europepmc",
    );
  }
  if (data?.open_access?.oa_url) {
    pushCandidate(data.open_access.oa_url, "openalex_oa_url");
  }
  const workId = String(data?.id || "").match(/\/(W\d+)$/i)?.[1];
  if (apiKey && workId) {
    const displayUrl = `https://content.openalex.org/works/${workId}.pdf`;
    pushCandidate(`${displayUrl}?api_key=${encodeURIComponent(apiKey)}`, "openalex_content", displayUrl);
  }

  return { doi: normDoi, title, candidates };
}

/**
 * Opt-in local `fetchpdf` CLI fallback for published DOIs when direct publisher
 * URLs return 403/429. Always runs with `--no-playwright --no-cookies --tracksource`
 * and never adds a hard Python dependency when `fetchpdf` is absent.
 */
export async function runFetchPdfFallback(
  doi,
  {
    unpaywallEmail = "",
    timeoutMs = 30_000,
    searchPath = process.env.PATH || "",
    execFileImpl = execFileAsync,
  } = {},
) {
  const normDoi = normalizeDoi(doi);
  if (!isValidPubBugDoi(normDoi)) {
    return { ok: false, reason: "A valid published DOI is required for fetchpdf fallback." };
  }
  const binPath = findExecutableOnPath("fetchpdf", searchPath);
  if (!binPath) {
    return { ok: false, reason: "fetchpdf CLI is not installed on PATH." };
  }

  const outDir = await mkdtemp(join(tmpdir(), "thesis-wb-fetchpdf-"));
  try {
    const args = ["-o", outDir, "--no-playwright", "--no-cookies", "--tracksource"];
    const email = String(unpaywallEmail || "").trim();
    if (email) args.push("--email", email);
    args.push(normDoi);

    await execFileImpl(binPath, args, { timeout: timeoutMs });
    const entries = await readdir(outDir).catch(() => []);
    for (const name of entries) {
      if (!name.toLowerCase().endsWith(".pdf")) continue;
      const buf = await readFile(join(outDir, name));
      if (buf.subarray(0, 16).toString("latin1").includes("%PDF-")) {
        return {
          ok: true,
          buffer: buf,
          filename: name,
          pdfUrl: `https://doi.org/${normDoi}`,
          source: "fetchpdf",
        };
      }
    }
    return { ok: false, reason: "fetchpdf did not produce a valid PDF file." };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  } finally {
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function createProjectFromUrl({
  workspaceDir = getDefaultWorkspaceDir(),
  inputUrl,
  pubbugBin = "auto",
  adapter,
  fetchImpl = globalThis.fetch,
  fetchTimeoutMs = 20_000,
  openAlexFallback = undefined,
  openAlexApiKey = undefined,
  fetchpdfFallback = undefined,
  unpaywallEmail = undefined,
  fetchpdfRunner = runFetchPdfFallback,
  env = process.env,
}) {
  const resolvedOpenAlexKey = String(openAlexApiKey ?? env?.OPENALEX_API_KEY ?? "").trim();
  const resolvedUnpaywallEmail = String(unpaywallEmail ?? env?.UNPAYWALL_EMAIL ?? "").trim();
  const rawInput = String(inputUrl || "").trim();
  const inputLooksBareDoi = !/^https?:\/\//i.test(rawInput) && isValidPubBugDoi(rawInput);
  const initialDoi = inputLooksBareDoi ? normalizeDoi(rawInput) : extractDoiFromUrl(rawInput);
  const normalizedInputUrl = inputLooksBareDoi ? `https://doi.org/${initialDoi}` : rawInput;

  let parsed;
  try {
    parsed = new URL(normalizedInputUrl);
  } catch {
    throw new Error("Please paste a valid web address starting with https:// or a published DOI (10.xxxx/...)");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// dissertation links are supported.");
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error("Private/local network URLs cannot be fetched via URL import.");
  }

  const headers = {
    "User-Agent": "ThesisWorkbench/0.1 (local academic reproducibility check)",
    Accept: "application/pdf,text/html;q=0.9,*/*;q=0.8",
  };
  const makeBrowserErr = (msg, openUrl) => {
    const err = new Error(msg);
    err.needsBrowserDownload = true;
    err.openUrl = openUrl;
    return err;
  };
  const fetchWithTimeout = async (url, hostLabel) => {
    const opts = { headers, redirect: "follow" };
    if (Number.isFinite(fetchTimeoutMs) && fetchTimeoutMs > 0 && typeof AbortSignal?.timeout === "function") {
      opts.signal = AbortSignal.timeout(fetchTimeoutMs);
    }
    try {
      return await fetchImpl(url, opts);
    } catch (err) {
      const isTimeout = err && (err.name === "TimeoutError" || err.name === "AbortError" || /timed?\s*out/i.test(String(err.message || "")));
      throw makeBrowserErr(
        isTimeout
          ? `Timed out waiting for ${hostLabel} (${Math.round(fetchTimeoutMs / 1000)}s). Open the page in your browser, save the PDF, and drop it here.`
          : `Could not reach ${hostLabel} directly. Open the page in your browser, save the PDF, and drop it here.`,
        parsed.href,
      );
    }
  };

  let pdfUrl = parsed.href;
  let pdfBuffer = null;
  let discoveredTitle = "";
  let discoveredDoi = initialDoi;
  let dispositionName = "";
  let recoverySource = "direct";
  let directError = null;

  try {
    const firstRes = await fetchWithTimeout(parsed.href, parsed.hostname);
    if (!firstRes.ok) {
      const isCf = Boolean(firstRes.headers.get("cf-mitigated")) || firstRes.status === 403 || firstRes.status === 401;
      throw makeBrowserErr(
        isCf
          ? `${parsed.hostname} requires a browser check before downloading. Open it in your browser, save the PDF, and drop it here.`
          : `Could not download from ${parsed.hostname} (HTTP ${firstRes.status}). Save the PDF in your browser and drop it here.`,
        parsed.href,
      );
    }

    const ct = String(firstRes.headers.get("content-type") || "").toLowerCase();
    const cdName = extractDispositionFilename(firstRes.headers.get("content-disposition"));
    pdfUrl = firstRes.url || parsed.href;
    try {
      if (isBlockedHost(new URL(pdfUrl).hostname)) {
        throw new Error("Redirect target points to a blocked local address.");
      }
    } catch (err) {
      if (err instanceof Error && /blocked local address/i.test(err.message)) throw err;
    }
    if (!discoveredDoi) discoveredDoi = extractDoiFromUrl(pdfUrl);
    dispositionName = cdName;

    const isBinaryCandidate =
      ct.includes("application/pdf") ||
      ct.includes("application/octet-stream") ||
      pdfUrl.toLowerCase().endsWith(".pdf") ||
      cdName.toLowerCase().endsWith(".pdf");

    if (isBinaryCandidate && typeof firstRes.arrayBuffer === "function") {
      const rawBuf = Buffer.from(await firstRes.arrayBuffer());
      const looksPdf = rawBuf.subarray(0, 16).toString("latin1").includes("%PDF-");
      if (looksPdf || ct.includes("application/pdf") || pdfUrl.toLowerCase().endsWith(".pdf") || cdName.toLowerCase().endsWith(".pdf")) {
        pdfBuffer = rawBuf;
      } else {
        // Octet-stream turned out to be HTML; fall back to HTML PDF-link discovery
        const html = rawBuf.toString("utf8");
        const found = discoverPdfFromHtml(html, pdfUrl);
        discoveredTitle = found.title;
        if (!discoveredDoi) discoveredDoi = extractDoiFromUrl(pdfUrl, html);
        if (!found.pdfUrl) {
          throw makeBrowserErr(
            `No direct PDF link found on ${parsed.hostname}. Open the page in your browser, save the PDF, and drop it here.`,
            parsed.href,
          );
        }
        const targetParsed = new URL(found.pdfUrl);
        if (isBlockedHost(targetParsed.hostname)) {
          throw new Error("Resolved PDF link points to a blocked local address.");
        }
        const pdfRes = await fetchWithTimeout(targetParsed.href, targetParsed.hostname);
        if (!pdfRes.ok) {
          const isCf = Boolean(pdfRes.headers.get("cf-mitigated")) || pdfRes.status === 403 || pdfRes.status === 401;
          throw makeBrowserErr(
            isCf
              ? `${targetParsed.hostname} requires a human browser check before downloading PDFs. Click below to open the page, save the PDF, and drop it here.`
              : `Server returned HTTP ${pdfRes.status}. Open the page in your browser, save the PDF, and drop it here.`,
            parsed.href,
          );
        }
        pdfUrl = pdfRes.url || targetParsed.href;
        if (isBlockedHost(new URL(pdfUrl).hostname)) {
          throw new Error("Redirect target points to a blocked local address.");
        }
        dispositionName = extractDispositionFilename(pdfRes.headers.get("content-disposition")) || dispositionName;
        pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
      }
    } else {
      const html = await firstRes.text();
      const found = discoverPdfFromHtml(html, pdfUrl);
      discoveredTitle = found.title;
      if (!discoveredDoi) discoveredDoi = extractDoiFromUrl(pdfUrl, html);
      if (!found.pdfUrl) {
        throw makeBrowserErr(
          `No direct PDF link found on ${parsed.hostname}. Open the page in your browser, save the PDF, and drop it here.`,
          parsed.href,
        );
      }
      const targetParsed = new URL(found.pdfUrl);
      if (isBlockedHost(targetParsed.hostname)) {
        throw new Error("Resolved PDF link points to a blocked local address.");
      }
      const pdfRes = await fetchWithTimeout(targetParsed.href, targetParsed.hostname);
      if (!pdfRes.ok) {
        const isCf = Boolean(pdfRes.headers.get("cf-mitigated")) || pdfRes.status === 403 || pdfRes.status === 401;
        throw makeBrowserErr(
          isCf
            ? `${targetParsed.hostname} requires a human browser check before downloading PDFs. Click below to open the page, save the PDF, and drop it here.`
            : `Server returned HTTP ${pdfRes.status}. Open the page in your browser, save the PDF, and drop it here.`,
          parsed.href,
        );
      }
      pdfUrl = pdfRes.url || targetParsed.href;
      if (isBlockedHost(new URL(pdfUrl).hostname)) {
        throw new Error("Redirect target points to a blocked local address.");
      }
      dispositionName = extractDispositionFilename(pdfRes.headers.get("content-disposition")) || dispositionName;
      pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
    }

    // Sanity-check PDF magic header (%PDF-)
    const headStr = pdfBuffer.subarray(0, 16).toString("latin1");
    if (!headStr.includes("%PDF-")) {
      pdfBuffer = null;
      throw makeBrowserErr(
        `${parsed.hostname} returned a web page instead of a PDF (likely a login or browser check). Open it in your browser, save the PDF, and drop it here.`,
        parsed.href,
      );
    }
  } catch (err) {
    if (!err || !err.needsBrowserDownload) throw err;
    directError = err;
  }

  // Opt-in published-DOI recovery (never runs in PUBBUG_OFFLINE_ONLY=1 or without a valid published DOI)
  const offlineLocked = String(env?.PUBBUG_OFFLINE_ONLY || "") === "1";
  const allowOpenAlex =
    !offlineLocked &&
    isValidPubBugDoi(discoveredDoi) &&
    (openAlexFallback === true ||
      (openAlexFallback !== false &&
        (inputLooksBareDoi ||
          parsed.hostname.toLowerCase() === "doi.org" ||
          parsed.hostname.toLowerCase() === "dx.doi.org" ||
          String(env?.PUBBUG_OPENALEX_FALLBACK || "") === "1")));

  if (!pdfBuffer && allowOpenAlex) {
    const oa = await resolveOpenAlexPdfCandidates(discoveredDoi, {
      fetchImpl,
      fetchTimeoutMs: Math.min(fetchTimeoutMs, 12_000),
      openAlexApiKey: resolvedOpenAlexKey,
    });
    if (!discoveredTitle && oa.title) discoveredTitle = oa.title;
    for (const candidate of oa.candidates) {
      try {
        const res = await fetchWithTimeout(candidate.url, new URL(candidate.displayUrl).hostname);
        if (!res?.ok || typeof res.arrayBuffer !== "function") continue;
        const resolvedUrl = res.url || candidate.displayUrl;
        if (!isSafeExternalHttpUrl(resolvedUrl)) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.subarray(0, 16).toString("latin1").includes("%PDF-")) continue;
        pdfBuffer = buf;
        pdfUrl = candidate.source === "openalex_content" ? candidate.displayUrl : resolvedUrl;
        dispositionName = extractDispositionFilename(res.headers?.get?.("content-disposition")) || dispositionName;
        recoverySource = candidate.source;
        break;
      } catch {
        // Try next candidate cleanly
      }
    }
  }

  const allowFetchPdf =
    !offlineLocked &&
    isValidPubBugDoi(discoveredDoi) &&
    (fetchpdfFallback === true ||
      (fetchpdfFallback !== false && String(env?.PUBBUG_FETCHPDF_FALLBACK || "") === "1"));

  if (!pdfBuffer && allowFetchPdf && typeof fetchpdfRunner === "function") {
    const recovered = await fetchpdfRunner(discoveredDoi, {
      unpaywallEmail: resolvedUnpaywallEmail,
      timeoutMs: Math.max(fetchTimeoutMs, 20_000),
    });
    if (recovered?.ok && recovered.buffer) {
      const buf = Buffer.from(recovered.buffer);
      if (buf.subarray(0, 16).toString("latin1").includes("%PDF-")) {
        pdfBuffer = buf;
        pdfUrl = recovered.pdfUrl || `https://doi.org/${discoveredDoi}`;
        dispositionName = recovered.filename || dispositionName;
        recoverySource = recovered.source || "fetchpdf";
      }
    }
  }

  if (!pdfBuffer) {
    throw directError || makeBrowserErr(`Could not retrieve PDF from ${parsed.hostname}. Save the PDF in your browser and drop it here.`, parsed.href);
  }

  const fallbackName = `${slugifyName(discoveredTitle || dispositionName || basename(new URL(pdfUrl).pathname) || "dissertation")}.pdf`;
  const result = await createProjectFromUpload({
    workspaceDir,
    filename: fallbackName,
    buffer: pdfBuffer,
    title: discoveredTitle || fallbackName.replace(/\.pdf$/i, ""),
    ...(discoveredDoi ? { doi: discoveredDoi } : {}),
    mode: "external_replication",
    pubbugBin,
    adapter,
  });

  return {
    ...result,
    sourceUrl: parsed.href,
    pdfUrl,
    recoverySource,
  };
}

export async function deleteLocalProject({ workspaceDir = getDefaultWorkspaceDir(), targetDir }) {
  const hub = resolve(workspaceDir);
  const abs = resolve(String(targetDir || ""));
  const rel = relative(hub, abs);
  if (!rel || isAbsolute(rel) || rel.startsWith("..") || rel.includes("../") || rel.includes("..\\")) {
    throw new Error("Only local projects inside your Thesis Workbench workspace can be deleted.");
  }
  await rm(abs, { recursive: true, force: true });
  return { deleted: abs };
}

export async function clearAllLocalProjects({ workspaceDir = getDefaultWorkspaceDir() } = {}) {
  const hub = resolve(workspaceDir);
  if (!existsSync(hub)) return { deletedCount: 0 };
  const entries = await readdir(hub, { withFileTypes: true }).catch(() => []);
  let deletedCount = 0;
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    await rm(join(hub, entry.name), { recursive: true, force: true });
    deletedCount++;
  }
  return { deletedCount };
}

export async function clearProjectCache(projectDir) {
  const abs = resolve(projectDir);
  for (const dirName of [STATE_DIRNAME, ".thesis-check"]) {
    const cacheDir = join(abs, dirName);
    if (existsSync(cacheDir)) {
      await rm(cacheDir, { recursive: true, force: true });
    }
  }
  return { cleared: abs };
}
