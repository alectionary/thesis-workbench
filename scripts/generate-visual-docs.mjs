#!/usr/bin/env node
// Generates crisp, GitHub-renderable SVG preview snapshots matching the redesigned
// minimalist Thesis Workbench UI directly from live project state.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateDossierMarkdown } from "../src/dossier.mjs";
import { getProjectStatus } from "../src/orchestrator.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(REPO_ROOT, "docs", "images");

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

const DEMO_DIR = resolve(REPO_ROOT, getArg("--dir", "examples/psychometric-dissertation"));
const PREFIX = getArg("--prefix", "");

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function trunc(s, n) {
  const str = String(s ?? "");
  return str.length > n ? `${str.slice(0, n - 1)}…` : str;
}

function fmtChapterStatus(s) {
  return ({ verified: "Verified", stale: "Needs update", drafting: "In progress", ready: "Ready", planned: "Planned" }[s] || s);
}

function fmtBindingState(s) {
  return ({ in_sync: "Up to date", stale: "Needs update", upstream_stale: "Script changed", missing_output: "Not generated yet", unpinned: "Not verified yet" }[s] || s);
}

function fmtDisStatus(s) {
  return ({ open: "Needs review", explained: "Explained", fixed_in_prose: "Fixed in text", fixed_in_code: "Fixed in script", deferred: "Deferred" }[s] || s);
}

function fmtBlockerKind(k) {
  return ({
    engine_fallback: "Different software",
    out_of_scope: "Non-statistical",
    input_unavailable: "Data unavailable",
    not_run: "Not run yet",
  }[k] || k);
}

function pillColor(state) {
  const s = String(state || "").toLowerCase();
  if (["verified", "in_sync", "explained", "fixed_in_prose", "fixed_in_code"].includes(s)) {
    return { bg: "#dcfce7", fg: "#15803d" };
  }
  if (["stale", "upstream_stale", "open", "high", "missing_output"].includes(s)) {
    return { bg: "#fee2e2", fg: "#dc2626" };
  }
  if (["drafting", "ready", "medium", "unpinned", "engine_fallback"].includes(s)) {
    return { bg: "#fef3c7", fg: "#b45309" };
  }
  if (s === "ai") {
    return { bg: "#eef2ff", fg: "#4338ca" };
  }
  return { bg: "#f4f4f5", fg: "#52525b" };
}

function frameSvg({ title, activeTab, summaryParts, tabCounts, body, height = 640 }) {
  const tabs = [
    { id: "chapters", label: "1. Chapters", count: tabCounts.chapters, alert: false },
    { id: "staleness", label: "2. Data & Tables", count: tabCounts.stale, alert: tabCounts.stale > 0 },
    { id: "issues", label: "3. Issues & Triage", count: tabCounts.issues, alert: tabCounts.issues > 0 },
    { id: "dossier", label: "4. Verification Report", count: null, alert: false },
  ];

  let tabX = 36;
  const tabsSvg = tabs
    .map((t) => {
      const hasCount = t.count !== null && t.count !== undefined;
      const w = t.label.length * 7.6 + (hasCount ? 42 : 20);
      const isAct = t.id === activeTab;
      const badgeX = tabX + t.label.length * 7.5 + 14;
      const badgeBg = t.alert ? "#fee2e2" : "#f4f4f5";
      const badgeFg = t.alert ? "#dc2626" : "#52525b";
      const out = `
        <text x="${tabX + 8}" y="100" font-size="13.5" font-weight="600" fill="${isAct ? "#09090b" : "#71717a"}">${esc(t.label)}</text>
        ${
          hasCount
            ? `<rect x="${badgeX}" y="86" width="22" height="18" rx="9" fill="${badgeBg}"/>
               <text x="${badgeX + 11}" y="99" text-anchor="middle" font-size="11" font-weight="700" fill="${badgeFg}">${esc(String(t.count))}</text>`
            : ""
        }
        ${isAct ? `<rect x="${tabX}" y="112" width="${w}" height="2.5" rx="1.25" fill="#2563eb"/>` : ""}
      `;
      tabX += w + 12;
      return out;
    })
    .join("");

  const summarySvg = summaryParts
    .map((p, idx) => {
      const x = 820 + idx * 92;
      const color = p.tone === "ok" ? "#15803d" : p.tone === "bad" ? "#dc2626" : p.tone === "warn" ? "#b45309" : "#09090b";
      return `<text x="${x}" y="100" font-size="12.5" fill="#71717a"><tspan font-weight="700" fill="${color}">${esc(p.val)}</tspan> ${esc(p.lbl)}</text>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  <rect width="1200" height="${height}" fill="#fafafa"/>

  <!-- Minimal Header -->
  <rect x="0" y="0" width="1200" height="58" fill="#ffffff"/>
  <line x1="0" y1="58" x2="1200" y2="58" stroke="#e4e4e7"/>
  <rect x="28" y="14" width="30" height="30" rx="8" fill="#111827"/>
  <text x="43" y="34" text-anchor="middle" font-size="12.5" font-weight="700" fill="#ffffff">TW</text>
  <text x="70" y="34" font-size="14.5" font-weight="650" fill="#09090b">${esc(trunc(title, 52))}</text>

  <!-- Runs on your laptop pill -->
  <circle cx="578" cy="29" r="3.5" fill="#22c55e"/>
  <text x="588" y="33" font-size="12" fill="#71717a">Runs on your laptop</text>

  <!-- Header buttons -->
  <text x="838" y="33" font-size="12.5" font-weight="500" fill="#71717a">Clear Cache</text>
  <rect x="918" y="15" width="60" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
  <text x="948" y="33" text-anchor="middle" font-size="12.5" font-weight="600" fill="#09090b">Switch</text>
  <rect x="986" y="15" width="76" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
  <text x="1024" y="33" text-anchor="middle" font-size="12.5" font-weight="600" fill="#09090b">Check All</text>
  <rect x="1070" y="15" width="94" height="28" rx="7" fill="#2563eb"/>
  <text x="1117" y="33" text-anchor="middle" font-size="12.5" font-weight="600" fill="#ffffff">Run with AI</text>

  <!-- Subbar Tabs + Inline Summary -->
  <line x1="36" y1="114" x2="1164" y2="114" stroke="#e4e4e7"/>
  ${tabsSvg}
  ${summarySvg}

  <!-- Body -->
  ${body}
</svg>
`;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const status = await getProjectStatus(DEMO_DIR);
  const dossierMd = await generateDossierMarkdown(DEMO_DIR);
  const { manifest, chapters, lastCheck, summary } = status;

  const runsById = new Map((lastCheck?.chapters || []).map((c) => [c.chapterId, c]));
  const totalFindings = (lastCheck?.chapters || []).reduce((s, c) => s + (c.findings?.length || 0), 0);
  const sampleAlerts = lastCheck?.rollup?.sampleAlerts || [];
  const totalIssues = totalFindings + sampleAlerts.length;
  const totalStale = chapters.reduce(
    (s, c) => s + (c.staleness?.staleCount || 0) + (c.staleness?.bindings || []).filter((b) => b.state === "upstream_stale").length,
    0,
  );

  const summaryParts = [
    { val: `${summary.verified}/${summary.totalChapters}`, lbl: "Verified", tone: summary.verified === summary.totalChapters ? "ok" : "default" },
    { val: String(lastCheck ? totalIssues : "—"), lbl: "Flags", tone: totalIssues > 0 ? "bad" : "ok" },
    { val: String(totalStale), lbl: "Outdated", tone: totalStale > 0 ? "bad" : "ok" },
    { val: String(summary.openDisagreements), lbl: "Review", tone: summary.openDisagreements > 0 ? "warn" : "ok" },
  ];
  const tabCounts = {
    chapters: chapters.length,
    stale: totalStale,
    issues: totalIssues + summary.openDisagreements,
  };

  // 1. Chapters Board SVG
  const cols = chapters.length <= 3 ? 3 : 2;
  const cardW = cols === 3 ? 364 : 556;
  const cardGap = 18;
  const cardsSvg = chapters
    .map((ch, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 36 + col * (cardW + cardGap);
      const y = 138 + row * 184;
      const run = runsById.get(ch.id);
      const inv = run?.inventory?.summary;
      const pc = pillColor(ch.status);
      const accent = ch.status === "stale" ? "#dc2626" : ch.status === "verified" ? "#15803d" : "#e4e4e7";
      const src = ch.sources.length ? ch.sources.join(", ") : "Not drafted yet";
      const label = fmtChapterStatus(ch.status);
      const pillW = Math.max(62, label.length * 7.2 + 18);
      return `
        <rect x="${x}" y="${y}" width="${cardW}" height="164" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
        ${ch.status === "verified" || ch.status === "stale" ? `<rect x="${x}" y="${y}" width="3.5" height="164" rx="1.75" fill="${accent}"/>` : ""}
        <text x="${x + 18}" y="${y + 30}" font-size="14" font-weight="650" fill="#09090b">${esc(trunc(ch.title, cols === 3 ? 28 : 48))}</text>
        <rect x="${x + cardW - pillW - 14}" y="${y + 14}" width="${pillW}" height="22" rx="11" fill="${pc.bg}"/>
        <text x="${x + cardW - pillW / 2 - 14}" y="${y + 29}" text-anchor="middle" font-size="11" font-weight="600" fill="${pc.fg}">${esc(label)}</text>
        <text x="${x + 18}" y="${y + 54}" font-size="11.5" fill="#71717a" class="mono">${esc(trunc(src, cols === 3 ? 38 : 60))}</text>
        <text x="${x + 18}" y="${y + 82}" font-size="12.5" fill="#71717a">Flags: <tspan font-weight="700" fill="#09090b">${run ? run.totalFlags : "—"}</tspan> · Outdated: <tspan font-weight="700" fill="#09090b">${ch.staleness.staleCount}</tspan> · Tables: <tspan font-weight="700" fill="#09090b">${inv ? inv.totalExhibits : ch.staleness.bindings.length}</tspan></text>
        <rect x="${x + 18}" y="${y + 114}" width="64" height="30" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="${x + 50}" y="${y + 133}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Check</text>
        <rect x="${x + 90}" y="${y + 114}" width="102" height="30" rx="7" fill="${ch.status === "planned" ? "#d4d4d8" : "#2563eb"}"/>
        <text x="${x + 141}" y="${y + 133}" text-anchor="middle" font-size="12" font-weight="600" fill="#ffffff">Mark Verified</text>
        <rect x="${x + 200}" y="${y + 114}" width="68" height="30" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="${x + 234}" y="${y + 133}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Preview</text>
      `;
    })
    .join("");

  const aiHist = Array.isArray(manifest.ai_history) ? manifest.ai_history : [];
  const rowsCount = Math.ceil(chapters.length / cols);
  const aiCardY = 138 + rowsCount * 184 + 6;
  const aiCardSvg =
    aiHist.length > 0
      ? `
        <rect x="36" y="${aiCardY}" width="1128" height="122" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
        <rect x="36" y="${aiCardY}" width="3.5" height="122" rx="1.75" fill="#6366f1"/>
        <text x="56" y="${aiCardY + 30}" font-size="14.5" font-weight="650" fill="#09090b">Latest AI Analysis</text>
        <rect x="190" y="${aiCardY + 14}" width="176" height="22" rx="11" fill="#eef2ff"/>
        <text x="278" y="${aiCardY + 29}" text-anchor="middle" font-size="11" font-weight="600" fill="#4338ca">${esc(aiHist[aiHist.length - 1].backend || "AI Assistant")}</text>
        <rect x="1026" y="${aiCardY + 14}" width="120" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="1086" y="${aiCardY + 32}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">View Full Output</text>
        <text x="56" y="${aiCardY + 60}" font-size="13" fill="#27272a">${esc(trunc(aiHist[aiHist.length - 1].summary, 134))}</text>
        <rect x="56" y="${aiCardY + 78}" width="116" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="114" y="${aiCardY + 96}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">View Findings →</text>
        <rect x="180" y="${aiCardY + 78}" width="132" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="246" y="${aiCardY + 96}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Scripts &amp; Tables →</text>
        <rect x="320" y="${aiCardY + 78}" width="146" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="393" y="${aiCardY + 96}" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Verification Report →</text>
      `
      : "";

  const chHeight = aiHist.length > 0 ? aiCardY + 150 : 138 + rowsCount * 184 + 28;
  await writeFile(
    join(OUT_DIR, `${PREFIX}01-chapters.svg`),
    frameSvg({ title: manifest.title, activeTab: "chapters", summaryParts, tabCounts, body: cardsSvg + aiCardSvg, height: Math.max(460, chHeight) }),
    "utf8",
  );

  // 2. Data & Tables SVG
  const bindings = chapters.flatMap((ch) => ch.staleness.bindings.map((b) => ({ chapterId: ch.id, ...b })));
  const rowH = 44;
  const bindingsBoxH = Math.max(88, 40 + bindings.length * rowH);
  const bRows = bindings
    .map((b, i) => {
      const y = 216 + i * rowH;
      const pc = pillColor(b.state);
      const lbl = fmtBindingState(b.state);
      const pillW = Math.max(76, lbl.length * 7 + 18);
      return `
        <text x="52" y="${y}" font-size="12" class="mono" fill="#09090b">${esc(trunc(b.chapterId, 20))}</text>
        <text x="220" y="${y}" font-size="12.5" font-weight="600" fill="#09090b">${esc(trunc(b.exhibit, 34))}</text>
        <rect x="498" y="${y - 15}" width="${pillW}" height="22" rx="11" fill="${pc.bg}"/>
        <text x="${498 + pillW / 2}" y="${y}" text-anchor="middle" font-size="11" font-weight="600" fill="${pc.fg}">${esc(lbl)}</text>
        <text x="630" y="${y}" font-size="12" class="mono" fill="#09090b">${esc(trunc(b.output_files.join(", "), 30))}</text>
        <text x="890" y="${y}" font-size="11.5" class="mono" fill="#71717a">${esc(b.current_output_sha256 ? b.current_output_sha256.slice(0, 8) : "not generated")}</text>
        <rect x="1080" y="${y - 16}" width="68" height="24" rx="6" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="1114" y="${y}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#09090b">Preview</text>
      `;
    })
    .join("");

  const jobsHeaderY = 162 + bindingsBoxH + 38;
  const jobsBoxY = jobsHeaderY + 14;
  const jobsList = manifest.jobs || [];
  const jobsBoxH = Math.max(88, 40 + jobsList.length * 42);
  const jRows = jobsList
    .map((j, i) => {
      const y = jobsBoxY + 58 + i * 42;
      return `
        <text x="52" y="${y}" font-size="12" class="mono" fill="#09090b">${esc(j.id)}</text>
        <text x="220" y="${y}" font-size="12" class="mono" fill="#09090b">${esc(j.chapter)}</text>
        <text x="410" y="${y}" font-size="12.5" font-weight="650" fill="#15803d">${esc(j.design_count !== undefined ? `${j.run_count ?? 0}/${j.design_count}` : "—")}</text>
        <text x="500" y="${y}" font-size="11.5" class="mono" fill="#09090b">${esc(trunc((j.command || []).join(" "), 42))}</text>
        <text x="860" y="${y}" font-size="12" fill="#71717a">${esc(j.last_run_at ? `${j.last_run_at.slice(0, 10)} (OK)` : "Not run yet")}</text>
        <rect x="1010" y="${y - 16}" width="64" height="24" rx="6" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="1042" y="${y}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#09090b">Preview</text>
        <rect x="1082" y="${y - 16}" width="64" height="24" rx="6" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="1114" y="${y}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#09090b">Run</text>
      `;
    })
    .join("");

  const stalenessBody = `
    <text x="36" y="150" font-size="15" font-weight="650" fill="#09090b">Tables &amp; Data Files</text>
    <text x="1164" y="150" text-anchor="end" font-size="12.5" fill="#71717a">Alerts you automatically if a data file changes after you verified a chapter.</text>
    <rect x="36" y="162" width="1128" height="${bindingsBoxH}" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
    <rect x="36" y="162" width="1128" height="32" rx="12" fill="#f4f4f5"/>
    <text x="52" y="182" font-size="11" font-weight="650" fill="#71717a">CHAPTER</text>
    <text x="220" y="182" font-size="11" font-weight="650" fill="#71717a">TABLE / FIGURE</text>
    <text x="498" y="182" font-size="11" font-weight="650" fill="#71717a">STATUS</text>
    <text x="630" y="182" font-size="11" font-weight="650" fill="#71717a">DATA FILE</text>
    <text x="890" y="182" font-size="11" font-weight="650" fill="#71717a">VERSION</text>
    ${bRows}

    <text x="36" y="${jobsHeaderY}" font-size="15" font-weight="650" fill="#09090b">Analysis Scripts</text>
    <rect x="36" y="${jobsBoxY}" width="1128" height="${jobsBoxH}" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
    <rect x="36" y="${jobsBoxY}" width="1128" height="32" rx="12" fill="#f4f4f5"/>
    <text x="52" y="${jobsBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">SCRIPT</text>
    <text x="220" y="${jobsBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">CHAPTER</text>
    <text x="410" y="${jobsBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">MODELS</text>
    <text x="500" y="${jobsBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">COMMAND</text>
    <text x="860" y="${jobsBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">LAST RUN</text>
    ${jRows}
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}02-staleness.svg`),
    frameSvg({ title: manifest.title, activeTab: "staleness", summaryParts, tabCounts, body: stalenessBody, height: Math.max(480, jobsBoxY + jobsBoxH + 36) }),
    "utf8",
  );

  // 3. Issues & Triage SVG
  const allFindings = [
    ...(lastCheck?.chapters || []).flatMap((c) => (c.findings || []).map((f) => ({ chapterId: c.chapterId, ...f }))),
    ...sampleAlerts.map((a) => ({ chapterId: a.chapterId, severity: a.severity, detector: a.kind, label: a.label, excerpt: a.message })),
  ];
  const displayRows =
    allFindings.length > 0
      ? allFindings.slice(0, 5).map((f) => ({
          col1: f.chapterId,
          badgeState: f.severity,
          badgeLabel: f.severity,
          col3: f.detector,
          col4: f.label,
          col5: f.excerpt,
          action: "Investigate",
        }))
      : (manifest.disagreements || []).slice(0, 5).map((d) => ({
          col1: d.chapter,
          badgeState: d.status,
          badgeLabel: fmtDisStatus(d.status),
          col3: d.source_detector === "ai-helper" ? "Found by AI" : "Refit script",
          col4: d.exhibit,
          col5: `${d.reported} vs ${d.computed}`,
          action: "Details",
        }));

  const issuesBoxH = Math.max(120, 44 + displayRows.length * 42);
  const fRows = displayRows
    .map((f, i) => {
      const y = 266 + i * 42;
      const pc = pillColor(f.badgeState);
      const pillW = Math.max(84, f.badgeLabel.length * 6.8 + 16);
      return `
        <text x="52" y="${y}" font-size="12" class="mono" fill="#09090b">${esc(trunc(f.col1, 18))}</text>
        <rect x="192" y="${y - 15}" width="${pillW}" height="22" rx="11" fill="${pc.bg}"/>
        <text x="${192 + pillW / 2}" y="${y}" text-anchor="middle" font-size="11" font-weight="600" fill="${pc.fg}">${esc(trunc(f.badgeLabel, 14))}</text>
        <text x="308" y="${y}" font-size="12" fill="#52525b">${esc(trunc(f.col3, 18))}</text>
        <text x="444" y="${y}" font-size="12" font-weight="600" fill="#09090b">${esc(trunc(f.col4, 34))}</text>
        <text x="712" y="${y}" font-size="11.5" class="mono" fill="#71717a">${esc(trunc(f.col5, 44))}</text>
        <rect x="1066" y="${y - 16}" width="82" height="24" rx="6" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="1107" y="${y}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#09090b">${esc(f.action)}</text>
      `;
    })
    .join("");

  const blkHeaderY = 212 + issuesBoxH + 34;
  const blkBoxY = blkHeaderY + 14;
  const blkList = (manifest.blockers || []).slice(0, 3);
  const blkBoxH = Math.max(88, 40 + blkList.length * 42);
  const blkRows = blkList
    .map((b, i) => {
      const y = blkBoxY + 58 + i * 42;
      const lbl = fmtBlockerKind(b.kind);
      const pc = pillColor(b.kind);
      const pillW = Math.max(96, lbl.length * 6.8 + 16);
      return `
        <text x="52" y="${y}" font-size="11.5" class="mono" fill="#09090b">${esc(trunc(b.id, 22))}</text>
        <rect x="236" y="${y - 15}" width="${pillW}" height="22" rx="11" fill="${pc.bg}"/>
        <text x="${236 + pillW / 2}" y="${y}" text-anchor="middle" font-size="11" font-weight="600" fill="${pc.fg}">${esc(lbl)}</text>
        <text x="396" y="${y}" font-size="12" font-weight="600" fill="#09090b">${esc(trunc(`${b.source_path || b.reason || "—"} → ${b.fallback || ""}`, 40))}</text>
        <text x="736" y="${y}" font-size="12" fill="#52525b">${esc(trunc(b.decision?.summary || "—", 54))}</text>
      `;
    })
    .join("");

  const issuesBody = `
    <rect x="36" y="136" width="1128" height="38" rx="10" fill="#fffbeb" stroke="#fde68a"/>
    <text x="52" y="160" font-size="12.5" fill="#78350f"><tspan font-weight="700">How to read findings:</tspan> Automatic checks flag numeric mismatches and AI helps investigate why. Always test our own assumptions first before blaming the paper.</text>

    <text x="36" y="200" font-size="15" font-weight="650" fill="#09090b">${esc(allFindings.length > 0 ? "Automatic Check Flags" : "Discrepancies & Page Evidence")}</text>
    <rect x="36" y="212" width="1128" height="${issuesBoxH}" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
    <rect x="36" y="212" width="1128" height="32" rx="12" fill="#f4f4f5"/>
    <text x="52" y="232" font-size="11" font-weight="650" fill="#71717a">CHAPTER</text>
    <text x="192" y="232" font-size="11" font-weight="650" fill="#71717a">STATUS</text>
    <text x="308" y="232" font-size="11" font-weight="650" fill="#71717a">SOURCE</text>
    <text x="444" y="232" font-size="11" font-weight="650" fill="#71717a">FINDING</text>
    <text x="712" y="232" font-size="11" font-weight="650" fill="#71717a">DETAILS</text>
    ${fRows}

    <text x="36" y="${blkHeaderY}" font-size="15" font-weight="650" fill="#09090b">Data &amp; Software Notes</text>
    <rect x="36" y="${blkBoxY}" width="1128" height="${blkBoxH}" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
    <rect x="36" y="${blkBoxY}" width="1128" height="32" rx="12" fill="#f4f4f5"/>
    <text x="52" y="${blkBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">NOTE</text>
    <text x="236" y="${blkBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">CATEGORY</text>
    <text x="396" y="${blkBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">ORIGINAL → ALTERNATIVE</text>
    <text x="736" y="${blkBoxY + 20}" font-size="11" font-weight="650" fill="#71717a">DECISION</text>
    ${blkRows}
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}03-issues.svg`),
    frameSvg({ title: manifest.title, activeTab: "issues", summaryParts, tabCounts, body: issuesBody, height: Math.max(540, blkBoxY + blkBoxH + 36) }),
    "utf8",
  );

  // 4. Verification Report SVG
  const previewLines = dossierMd.split("\n").slice(0, 26);
  const mdLinesSvg = previewLines
    .map((ln, i) => `<text x="56" y="${214 + i * 18}" font-size="12" class="mono" fill="${ln.startsWith("#") ? "#2563eb" : "#18181b"}" font-weight="${ln.startsWith("#") ? "700" : "400"}">${esc(trunc(ln, 126))}</text>`)
    .join("");

  const dossierBody = `
    <text x="36" y="152" font-size="15" font-weight="650" fill="#09090b">Verification Report &amp; Exports</text>
    <rect x="742" y="132" width="84" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
    <text x="784" y="150" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Copy Text</text>
    <rect x="834" y="132" width="146" height="28" rx="7" fill="#ffffff" stroke="#e4e4e7"/>
    <text x="907" y="150" text-anchor="middle" font-size="12" font-weight="600" fill="#09090b">Printable Certificate</text>
    <rect x="988" y="132" width="176" height="28" rx="7" fill="#2563eb"/>
    <text x="1076" y="150" text-anchor="middle" font-size="12" font-weight="600" fill="#ffffff">Download Report (.md)</text>
    <rect x="36" y="176" width="1128" height="510" rx="12" fill="#ffffff" stroke="#e4e4e7"/>
    ${mdLinesSvg}
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}04-dossier.svg`),
    frameSvg({ title: manifest.title, activeTab: "dossier", summaryParts, tabCounts, body: dossierBody, height: 720 }),
    "utf8",
  );

  console.log(`Generated 4 live visual documentation SVGs (${PREFIX || "default"}) in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
