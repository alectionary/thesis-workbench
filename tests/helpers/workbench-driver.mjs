/**
 * Behavioral HTTP host driver for Tier 4 server tests.
 *
 * MIGRATION GUIDE:
 * All standalone HTTP endpoint paths are centralized in `ROUTES` below.
 * If Thesis Workbench routes are mounted under a different prefix in `dnncha/pubbug`
 * (e.g. `/api/studio/thesis/*` or Next.js route handlers), update ONLY `ROUTES`
 * (or swap the underlying transport call) instead of editing URLs across E2E tests.
 */
import { invokeHandler, invokeRawHandler } from "./http-harness.mjs";

export const ROUTES = Object.freeze({
  ui: "/",
  state: "/api/state",
  check: "/api/check",
  verifyChapter: "/api/verify-chapter",
  disagreements: "/api/disagreements",
  blockers: "/api/blockers",
  dossier: "/api/dossier",
  export: "/api/export",
  preflight: "/api/preflight",
  asset: "/api/asset",
  preview: "/api/preview",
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

export function createWorkbenchDriver(handler, routes = ROUTES) {
  return {
    routes,
    request(method, urlPath, body, headers) {
      return invokeHandler(handler, method, urlPath, body, headers);
    },
    requestRaw(method, urlPath, rawBuffer, headers) {
      return invokeRawHandler(handler, method, urlPath, rawBuffer, headers);
    },
    getUi() {
      return invokeHandler(handler, "GET", routes.ui);
    },
    getState() {
      return invokeHandler(handler, "GET", routes.state);
    },
    check(body = {}) {
      return invokeHandler(handler, "POST", routes.check, body);
    },
    verifyChapter(body = {}) {
      return invokeHandler(handler, "POST", routes.verifyChapter, body);
    },
    saveDisagreement(body) {
      return invokeHandler(handler, "POST", routes.disagreements, body);
    },
    saveBlocker(body) {
      return invokeHandler(handler, "POST", routes.blockers, body);
    },
    getDossier() {
      return invokeHandler(handler, "GET", routes.dossier);
    },
    exportArtifact(format, { raw = false } = {}) {
      return invokeHandler(
        handler,
        "GET",
        withQuery(routes.export, { format, ...(raw ? { raw: "1" } : {}) }),
      );
    },
    getPreflight() {
      return invokeHandler(handler, "GET", routes.preflight);
    },
    getAsset(relPath) {
      return invokeHandler(handler, "GET", withQuery(routes.asset, { path: relPath }));
    },
    getPreview(relPath) {
      return invokeHandler(handler, "GET", withQuery(routes.preview, { path: relPath }));
    },
    clearCache() {
      return invokeHandler(handler, "POST", routes.clearCache);
    },
    runJob(body) {
      return invokeHandler(handler, "POST", routes.runJob, body);
    },
    rehearseJob(body) {
      return invokeHandler(handler, "POST", routes.rehearseJob, body);
    },
    listHubProjects() {
      return invokeHandler(handler, "GET", routes.hubProjects);
    },
    openHubProject(dir) {
      return invokeHandler(handler, "POST", routes.hubOpen, { dir });
    },
    uploadToHub(buffer, { filename = "dissertation.pdf", title = "" } = {}) {
      const headers = { "x-filename": encodeURIComponent(filename) };
      if (title) headers["x-title"] = encodeURIComponent(title);
      return invokeRawHandler(handler, "POST", routes.hubUpload, buffer, headers);
    },
    importHubUrl(url) {
      return invokeHandler(handler, "POST", routes.hubImportUrl, { url });
    },
    deleteHubProject(body) {
      return invokeHandler(handler, "POST", routes.hubDelete, body);
    },
    getAiStatus() {
      return invokeHandler(handler, "GET", routes.aiStatus);
    },
    saveAiSettings(body) {
      return invokeHandler(handler, "POST", routes.aiSettings, body);
    },
    getAiPrompt(params = {}) {
      return invokeHandler(handler, "GET", withQuery(routes.aiPrompt, params));
    },
    applyAi(body) {
      return invokeHandler(handler, "POST", routes.aiApply, body);
    },
    startAiRun(body = {}) {
      return invokeHandler(handler, "POST", routes.aiRun, body);
    },
    getAiRunStatus() {
      return invokeHandler(handler, "GET", routes.aiRunStatus);
    },
    cancelAiRun() {
      return invokeHandler(handler, "POST", routes.aiCancel);
    },
    dismissAiRun() {
      return invokeHandler(handler, "POST", routes.aiDismiss);
    },
    getAiLastOutput() {
      return invokeHandler(handler, "GET", routes.aiLastOutput);
    },
    getAiClientPrompt() {
      return invokeHandler(handler, "GET", routes.aiClientPrompt);
    },
  };
}
