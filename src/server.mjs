import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateDossierMarkdown } from "./dossier.mjs";
import { loadManifest, saveManifest, VALID_DISAGREEMENT_STATUSES } from "./manifest.mjs";
import { getProjectStatus, runChecks, verifyChapter } from "./orchestrator.mjs";

const UI_HTML_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "ui", "index.html");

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

export function createWorkbenchHandler(projectDir, { pubbugBin } = {}) {
  const rootDir = resolve(projectDir);

  return async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    try {
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        const html = await readFile(UI_HTML_PATH, "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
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
        const report = await runChecks(rootDir, { chapterId, useCache, pubbugBin });
        sendJson(res, 200, report);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/verify-chapter") {
        const body = await readJsonBody(req);
        if (!body.chapterId) {
          sendJson(res, 400, { error: "chapterId is required" });
          return;
        }
        const result = await verifyChapter(rootDir, String(body.chapterId));
        sendJson(res, 200, result);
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

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  };
}

export async function startUiServer(projectDir, { port = 4321, pubbugBin } = {}) {
  const server = createServer(createWorkbenchHandler(projectDir, { pubbugBin }));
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
