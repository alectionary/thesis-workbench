/**
 * Behavioral HTTP host driver for Tier 4 server tests.
 *
 * MIGRATION GUIDE (Phase 4):
 * - All standalone HTTP endpoint paths are centralized in `ROUTES` below.
 * - Pass `defaultHeaders` (e.g., `{ host: "127.0.0.1:3976", "x-pubbug": token }`
 *   per MIGRATION-PLAN.md Decision D5) once when creating the driver so every
 *   request automatically carries the required loopback auth/CSRF headers.
 */
import { invokeHandler, invokeRawHandler } from "./http-harness.mjs";

const BASE_ROUTES = Object.freeze({
  ui: "/",
  state: "/api/state",
  check: "/api/check",
  verifyChapter: "/api/verify-chapter",
  metadata: "/api/metadata",
  pubbugHandoff: "/api/pubbug/handoff",
  pubbugScreenReferences: "/api/pubbug/screen-references",
  disagreements: "/api/disagreements",
  blockers: "/api/blockers",
  dossier: "/api/dossier",
  export: "/api/export",
  preflight: "/api/preflight",
  asset: "/api/asset",
  preview: "/api/preview",
  pagePreview: "/api/page-preview",
  clearCache: "/api/clear-cache",
  runJob: "/api/run-job",
  rehearseJob: "/api/rehearse-job",
  hubProjects: "/api/hub/projects",
  hubOpen: "/api/hub/open",
  hubUpload: "/api/hub/upload",
  hubImportUrl: "/api/hub/import-url",
  hubDelete: "/api/hub/delete",
  aiStatus: "/api/ai/status",
  aiSettings: "/api/ai/settings",
  aiPrompt: "/api/ai/prompt",
  aiApply: "/api/ai/apply",
  aiRun: "/api/ai/run",
  aiRunStatus: "/api/ai/run-status",
  aiCancel: "/api/ai/cancel",
  aiDismiss: "/api/ai/dismiss",
  aiLastOutput: "/api/ai/last-output",
  aiClientPrompt: "/api/ai/client-prompt",
});

export function prefixRoutes(apiPrefix = "/api", baseRoutes = BASE_ROUTES) {
  const cleanPrefix = String(apiPrefix || "/api").replace(/\/+$/, "");
  const mapped = {};
  for (const [key, val] of Object.entries(baseRoutes)) {
    mapped[key] = val.startsWith("/api/") ? `${cleanPrefix}${val.slice(4)}` : val;
  }
  return Object.freeze(mapped);
}

export const ROUTES = process.env.SUT_API_PREFIX
  ? prefixRoutes(process.env.SUT_API_PREFIX, BASE_ROUTES)
  : BASE_ROUTES;

const defaultHost = process.env.SUT_HOST || "127.0.0.1:4321";
const defaultOrigin = process.env.SUT_ORIGIN || `http://${defaultHost}`;
export const DEFAULT_HEADERS = Object.freeze({
  host: defaultHost,
  origin: defaultOrigin,
  ...(process.env.SUT_CSRF_TOKEN ? { "x-pubbug": process.env.SUT_CSRF_TOKEN } : {}),
});

function withQuery(basePath, params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      qs.set(k, String(v));
    }
  }
  const encoded = qs.toString();
  return encoded ? `${basePath}?${encoded}` : basePath;
}

export function createWorkbenchDriver(handler, options = {}) {
  const isOptionsObj =
    options &&
    typeof options === "object" &&
    ("routes" in options || "defaultHeaders" in options);
  const routes = isOptionsObj ? options.routes || ROUTES : options.ui ? options : ROUTES;
  const handlerCsrf = handler && typeof handler.csrfToken === "string" ? { "x-pubbug": handler.csrfToken } : {};
  const defaultHeaders = isOptionsObj
    ? { ...DEFAULT_HEADERS, ...handlerCsrf, ...(options.defaultHeaders || {}) }
    : { ...DEFAULT_HEADERS, ...handlerCsrf };
  const mergeHeaders = (headers = {}) => {
    const out = { ...defaultHeaders };
    for (const [k, v] of Object.entries(headers || {})) {
      if (v === undefined || v === null) delete out[k];
      else out[k] = v;
    }
    return out;
  };

  return {
    routes,
    defaultHeaders,
    request(method, urlPath, body, headers) {
      return invokeHandler(handler, method, urlPath, body, mergeHeaders(headers));
    },
    requestRaw(method, urlPath, rawBuffer, headers) {
      return invokeRawHandler(handler, method, urlPath, rawBuffer, mergeHeaders(headers));
    },
    getUi() {
      return invokeHandler(handler, "GET", routes.ui, undefined, mergeHeaders());
    },
    getState() {
      return invokeHandler(handler, "GET", routes.state, undefined, mergeHeaders());
    },
    check(body = {}) {
      return invokeHandler(handler, "POST", routes.check, body, mergeHeaders());
    },
    verifyChapter(body = {}) {
      return invokeHandler(handler, "POST", routes.verifyChapter, body, mergeHeaders());
    },
    saveMetadata(body = {}) {
      return invokeHandler(handler, "POST", routes.metadata, body, mergeHeaders());
    },
    pubbugHandoff(body = {}) {
      return invokeHandler(handler, "POST", routes.pubbugHandoff, body, mergeHeaders());
    },
    screenReferences(body = {}) {
      return invokeHandler(handler, "POST", routes.pubbugScreenReferences, body, mergeHeaders());
    },
    saveDisagreement(body) {
      return invokeHandler(handler, "POST", routes.disagreements, body, mergeHeaders());
    },
    saveBlocker(body) {
      return invokeHandler(handler, "POST", routes.blockers, body, mergeHeaders());
    },
    getDossier() {
      return invokeHandler(handler, "GET", routes.dossier, undefined, mergeHeaders());
    },
    exportArtifact(format, { raw = false } = {}) {
      return invokeHandler(
        handler,
        "GET",
        withQuery(routes.export, { format, ...(raw ? { raw: "1" } : {}) }),
        undefined,
        mergeHeaders(),
      );
    },
    getPreflight() {
      return invokeHandler(handler, "GET", routes.preflight, undefined, mergeHeaders());
    },
    getAsset(relPath) {
      return invokeHandler(handler, "GET", withQuery(routes.asset, { path: relPath }), undefined, mergeHeaders());
    },
    getPreview(relPath) {
      return invokeHandler(handler, "GET", withQuery(routes.preview, { path: relPath }), undefined, mergeHeaders());
    },
    getPagePreview(file, page) {
      return invokeHandler(handler, "GET", withQuery(routes.pagePreview, { file, page }), undefined, mergeHeaders());
    },
    clearCache() {
      return invokeHandler(handler, "POST", routes.clearCache, undefined, mergeHeaders());
    },
    runJob(body) {
      return invokeHandler(handler, "POST", routes.runJob, body, mergeHeaders());
    },
    rehearseJob(body) {
      return invokeHandler(handler, "POST", routes.rehearseJob, body, mergeHeaders());
    },
    listHubProjects() {
      return invokeHandler(handler, "GET", routes.hubProjects, undefined, mergeHeaders());
    },
    openHubProject(dir) {
      return invokeHandler(handler, "POST", routes.hubOpen, { dir }, mergeHeaders());
    },
    uploadToHub(buffer, { filename = "dissertation.pdf", title = "" } = {}) {
      const headers = { "x-filename": encodeURIComponent(filename) };
      if (title) headers["x-title"] = encodeURIComponent(title);
      return invokeRawHandler(handler, "POST", routes.hubUpload, buffer, mergeHeaders(headers));
    },
    importHubUrl(url, extra = {}) {
      return invokeHandler(handler, "POST", routes.hubImportUrl, { url, ...extra }, mergeHeaders());
    },
    deleteHubProject(body) {
      return invokeHandler(handler, "POST", routes.hubDelete, body, mergeHeaders());
    },
    getAiStatus() {
      return invokeHandler(handler, "GET", routes.aiStatus, undefined, mergeHeaders());
    },
    saveAiSettings(body) {
      return invokeHandler(handler, "POST", routes.aiSettings, body, mergeHeaders());
    },
    getAiPrompt(params = {}) {
      return invokeHandler(handler, "GET", withQuery(routes.aiPrompt, params), undefined, mergeHeaders());
    },
    applyAi(body) {
      return invokeHandler(handler, "POST", routes.aiApply, body, mergeHeaders());
    },
    startAiRun(body = {}) {
      return invokeHandler(handler, "POST", routes.aiRun, body, mergeHeaders());
    },
    getAiRunStatus() {
      return invokeHandler(handler, "GET", routes.aiRunStatus, undefined, mergeHeaders());
    },
    cancelAiRun() {
      return invokeHandler(handler, "POST", routes.aiCancel, undefined, mergeHeaders());
    },
    dismissAiRun() {
      return invokeHandler(handler, "POST", routes.aiDismiss, undefined, mergeHeaders());
    },
    getAiLastOutput() {
      return invokeHandler(handler, "GET", routes.aiLastOutput, undefined, mergeHeaders());
    },
    getAiClientPrompt() {
      return invokeHandler(handler, "GET", routes.aiClientPrompt, undefined, mergeHeaders());
    },
  };
}
