#!/usr/bin/env node
// Generates crisp, GitHub-renderable SVG visual documentation snapshots directly from
// live Thesis Workbench state (so visual docs always reflect real local PubBug outputs).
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

function pillColor(state) {
  const s = String(state || "").toLowerCase();
  if (["verified", "in_sync", "explained", "fixed_in_prose", "fixed_in_code"].includes(s)) {
    return { bg: "#dcfce7", fg: "#15803d" };
  }
  if (["stale", "open", "high", "missing_output"].includes(s)) {
    return { bg: "#fee2e2", fg: "#b91c1c" };
  }
  if (["drafting", "ready", "medium", "unpinned", "engine_fallback"].includes(s)) {
    return { bg: "#fef3c7", fg: "#b45309" };
  }
  return { bg: "#eef2f6", fg: "#526074" };
}

function frameSvg({ title, subtitle, activeTab, engineText, kpis, body, height = 740 }) {
  const tabs = [
    { id: "chapters", label: "1. Chapters" },
    { id: "staleness", label: "2. Staleness & Compute" },
    { id: "issues", label: "3. Issues, Disagreements & Blockers" },
    { id: "dossier", label: "4. Defense Dossier" },
  ];

  let tabX = 36;
  const tabsSvg = tabs
    .map((t) => {
      const w = t.label.length * 7.8 + 26;
      const isAct = t.id === activeTab;
      const out = `
        <text x="${tabX + 10}" y="226" font-size="13" font-weight="${isAct ? "700" : "600"}" fill="${isAct ? "#1d4ed8" : "#526074"}">${esc(t.label)}</text>
        ${isAct ? `<rect x="${tabX}" y="236" width="${w}" height="3" rx="1.5" fill="#1d4ed8"/>` : ""}
      `;
      tabX += w + 12;
      return out;
    })
    .join("");

  const kpiW = 216;
  const kpisSvg = kpis
    .map((k, i) => {
      const x = 36 + i * (kpiW + 12);
      const valColor = k.tone === "bad" ? "#b91c1c" : k.tone === "ok" ? "#15803d" : k.tone === "warn" ? "#b45309" : "#0f172a";
      return `
        <rect x="${x}" y="122" width="${kpiW}" height="76" rx="10" fill="#ffffff" stroke="#dfe5ef"/>
        <text x="${x + 14}" y="143" font-size="10.5" font-weight="700" fill="#526074">${esc(k.label.toUpperCase())}</text>
        <text x="${x + 14}" y="172" font-size="22" font-weight="800" fill="${valColor}">${esc(k.value)}</text>
        <text x="${x + 14}" y="189" font-size="11" fill="#526074">${esc(k.sub)}</text>
      `;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  <rect width="1200" height="${height}" fill="#f5f7fb"/>
  <!-- Header -->
  <rect x="0" y="0" width="1200" height="68" fill="#ffffff"/>
  <line x1="0" y1="68" x2="1200" y2="68" stroke="#dfe5ef"/>
  <rect x="36" y="16" width="36" height="36" rx="9" fill="#1d4ed8"/>
  <text x="54" y="39" text-anchor="middle" font-size="14" font-weight="800" fill="#ffffff">TW</text>
  <text x="84" y="32" font-size="16" font-weight="700" fill="#0f172a">${esc(title)}</text>
  <text x="84" y="50" font-size="12" fill="#526074">${esc(subtitle)}</text>
  <rect x="1010" y="18" width="154" height="32" rx="8" fill="#1d4ed8"/>
  <text x="1087" y="39" text-anchor="middle" font-size="12.5" font-weight="700" fill="#ffffff">Check All Chapters</text>

  <!-- Privacy banner -->
  <rect x="36" y="80" width="1128" height="30" rx="8" fill="#eff6ff" stroke="#bfdbfe"/>
  <text x="50" y="99" font-size="12" fill="#1e3a8a"><tspan font-weight="700">100% Local Verification Boundary:</tspan> Running on 127.0.0.1 · allow_network: false · ${esc(engineText)}</text>

  <!-- KPI cards -->
  ${kpisSvg}

  <!-- Tabs -->
  <line x1="36" y1="239" x2="1164" y2="239" stroke="#dfe5ef"/>
  ${tabsSvg}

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

  const eng = lastCheck?.engine;
  const engineText = eng
    ? `PubBug ${eng.pubbugVersion} (${eng.engineHash}) · ${eng.capabilities.length} capabilities`
    : "PubBug local CLI";
  const subtitle = `Mode: ${manifest.mode} · Author: ${manifest.author} · Verified: ${summary.verified}/${summary.totalChapters}`;

  const runsById = new Map((lastCheck?.chapters || []).map((c) => [c.chapterId, c]));
  const totalFindings = (lastCheck?.chapters || []).reduce((s, c) => s + (c.findings?.length || 0), 0);
  const sampleAlerts = lastCheck?.rollup?.sampleAlerts || [];
  const totalIssues = totalFindings + sampleAlerts.length;
  const totalStale = chapters.reduce((s, c) => s + (c.staleness?.staleCount || 0), 0);

  const kpis = [
    { label: "Chapters Verified", value: `${summary.verified} / ${summary.totalChapters}`, sub: `${summary.planned} planned · ${summary.stale} stale`, tone: "default" },
    { label: "Deterministic Flags", value: String(totalIssues), sub: `${sampleAlerts.length} cross-chapter N alert`, tone: totalIssues > 0 ? "bad" : "ok" },
    { label: "Stale Exhibits", value: String(totalStale), sub: "Bound tables out of sync", tone: totalStale > 0 ? "bad" : "ok" },
    { label: "Open Disagreements", value: String(summary.openDisagreements), sub: `${summary.totalBlockers} blocker logged`, tone: summary.openDisagreements > 0 ? "warn" : "ok" },
    { label: "Indexed Exhibits", value: String(lastCheck?.rollup?.exhibitsTotal ?? 0), sub: `${lastCheck?.rollup?.statementsTotal ?? 0} statements · ${lastCheck?.rollup?.seedsTotal ?? 0} seeds`, tone: "default" },
  ];

  // 1. Chapters Board SVG
  const cardsSvg = chapters
    .map((ch, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 36 + col * 572;
      const y = 260 + row * 195;
      const run = runsById.get(ch.id);
      const inv = run?.inventory?.summary;
      const pc = pillColor(ch.status);
      const accent = ch.status === "stale" ? "#b91c1c" : ch.status === "verified" ? "#15803d" : "#94a3b8";
      const src = ch.sources.length ? ch.sources.join(", ") : "not drafted yet";
      return `
        <rect x="${x}" y="${y}" width="556" height="176" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
        <rect x="${x}" y="${y}" width="5" height="176" rx="2" fill="${accent}"/>
        <text x="${x + 20}" y="${y + 30}" font-size="15" font-weight="700" fill="#0f172a">${esc(trunc(ch.title, 48))}</text>
        <rect x="${x + 454}" y="${y + 13}" width="84" height="22" rx="11" fill="${pc.bg}"/>
        <text x="${x + 496}" y="${y + 28}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${pc.fg}">${esc(ch.status.toUpperCase())}</text>
        <text x="${x + 20}" y="${y + 52}" font-size="12" fill="#526074" class="mono">${esc(ch.id)} · ${esc(src)}</text>
        <rect x="${x + 20}" y="${y + 68}" width="92" height="26" rx="6" fill="#f8fafc" stroke="#dfe5ef"/>
        <text x="${x + 30}" y="${y + 85}" font-size="12" fill="#0f172a">Flags: <tspan font-weight="700">${run ? run.totalFlags : "—"}</tspan></text>
        <rect x="${x + 120}" y="${y + 68}" width="114" height="26" rx="6" fill="#f8fafc" stroke="#dfe5ef"/>
        <text x="${x + 130}" y="${y + 85}" font-size="12" fill="#0f172a">Consistent: <tspan font-weight="700">${run ? run.consistentChecks : "—"}</tspan></text>
        <rect x="${x + 242}" y="${y + 68}" width="92" height="26" rx="6" fill="#f8fafc" stroke="#dfe5ef"/>
        <text x="${x + 252}" y="${y + 85}" font-size="12" fill="#0f172a">Stale: <tspan font-weight="700">${ch.staleness.staleCount}</tspan></text>
        <rect x="${x + 342}" y="${y + 68}" width="194" height="26" rx="6" fill="#f8fafc" stroke="#dfe5ef"/>
        <text x="${x + 352}" y="${y + 85}" font-size="12" fill="#0f172a">Exhibits: <tspan font-weight="700">${inv ? inv.totalExhibits : 0}</tspan> · Seeds: <tspan font-weight="700">${inv ? inv.seedCount : 0}</tspan></text>
        <rect x="${x + 20}" y="${y + 122}" width="116" height="32" rx="7" fill="#ffffff" stroke="#dfe5ef"/>
        <text x="${x + 78}" y="${y + 143}" text-anchor="middle" font-size="12" font-weight="600" fill="#0f172a">Check Chapter</text>
        <rect x="${x + 146}" y="${y + 122}" width="150" height="32" rx="7" fill="${ch.status === "planned" ? "#cbd5e1" : "#1d4ed8"}"/>
        <text x="${x + 221}" y="${y + 143}" text-anchor="middle" font-size="12" font-weight="600" fill="#ffffff">Mark Verified &amp; Pin</text>
      `;
    })
    .join("");

  await writeFile(
    join(OUT_DIR, `${PREFIX}01-chapters.svg`),
    frameSvg({ title: manifest.title, subtitle, activeTab: "chapters", engineText, kpis, body: cardsSvg, height: 675 }),
    "utf8",
  );

  // 2. Staleness & Compute SVG
  const bindings = chapters.flatMap((ch) => ch.staleness.bindings.map((b) => ({ chapterId: ch.id, ...b })));
  const rowH = 48;
  const bindingsBoxH = Math.max(96, 42 + bindings.length * rowH);
  const bRows = bindings
    .map((b, i) => {
      const y = 342 + i * rowH;
      const pc = pillColor(b.state);
      const curColor = b.state === "in_sync" ? "#15803d" : "#b91c1c";
      return `
        <text x="52" y="${y}" font-size="12" class="mono" fill="#0f172a">${esc(trunc(b.chapterId, 22))}</text>
        <text x="236" y="${y}" font-size="12.5" font-weight="700" fill="#0f172a">${esc(trunc(b.exhibit, 30))}</text>
        <rect x="492" y="${y - 15}" width="78" height="22" rx="11" fill="${pc.bg}"/>
        <text x="531" y="${y}" text-anchor="middle" font-size="10" font-weight="700" fill="${pc.fg}">${esc(b.state.toUpperCase())}</text>
        <text x="590" y="${y}" font-size="11.5" class="mono" fill="#0f172a">${esc(trunc(b.output_files.join(", "), 30))}</text>
        <text x="860" y="${y - 4}" font-size="11" class="mono" fill="#526074">Pinned: ${esc(trunc(b.pinned_output_sha256 || "unpinned", 14))}</text>
        <text x="860" y="${y + 12}" font-size="11" class="mono" fill="${curColor}">Current: ${esc(trunc(b.current_output_sha256 || "missing", 14))}</text>
      `;
    })
    .join("");

  const jobsHeaderY = 286 + bindingsBoxH + 44;
  const jobsBoxY = jobsHeaderY + 12;
  const jRows = (manifest.jobs || [])
    .map((j, i) => {
      const y = jobsBoxY + 52 + i * 40;
      return `
        <text x="52" y="${y}" font-size="12.5" class="mono" fill="#0f172a">${esc(j.id)}</text>
        <text x="236" y="${y}" font-size="12.5" class="mono" fill="#0f172a">${esc(j.chapter)}</text>
        <text x="450" y="${y}" font-size="13" font-weight="700" fill="#15803d">${esc(`${j.run_count ?? 0} of ${j.design_count ?? 0}`)}</text>
        <text x="590" y="${y}" font-size="12" class="mono" fill="#0f172a">${esc((j.command || []).join(" "))}</text>
        <text x="920" y="${y}" font-size="12" fill="#526074">${esc(j.last_run_at || "Run with --approve")}</text>
      `;
    })
    .join("");

  const stalenessHeight = Math.max(620, jobsBoxY + 115);
  const stalenessBody = `
    <text x="36" y="274" font-size="15" font-weight="700" fill="#0f172a">Exhibit-to-Output Freshness Bindings</text>
    <rect x="36" y="286" width="1128" height="${bindingsBoxH}" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
    <rect x="36" y="286" width="1128" height="32" rx="12" fill="#f1f5f9"/>
    <text x="52" y="307" font-size="11" font-weight="700" fill="#526074">CHAPTER</text>
    <text x="236" y="307" font-size="11" font-weight="700" fill="#526074">EXHIBIT</text>
    <text x="498" y="307" font-size="11" font-weight="700" fill="#526074">STATE</text>
    <text x="590" y="307" font-size="11" font-weight="700" fill="#526074">OUTPUT FILES</text>
    <text x="860" y="307" font-size="11" font-weight="700" fill="#526074">PINNED VS CURRENT SHA-256</text>
    ${bRows}

    <text x="36" y="${jobsHeaderY}" font-size="15" font-weight="700" fill="#0f172a">Declared Compute &amp; Simulation Jobs</text>
    <rect x="36" y="${jobsBoxY}" width="1128" height="92" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
    <rect x="36" y="${jobsBoxY}" width="1128" height="32" rx="12" fill="#f1f5f9"/>
    <text x="52" y="${jobsBoxY + 21}" font-size="11" font-weight="700" fill="#526074">JOB ID</text>
    <text x="236" y="${jobsBoxY + 21}" font-size="11" font-weight="700" fill="#526074">CHAPTER</text>
    <text x="450" y="${jobsBoxY + 21}" font-size="11" font-weight="700" fill="#526074">COVERAGE</text>
    <text x="590" y="${jobsBoxY + 21}" font-size="11" font-weight="700" fill="#526074">COMMAND</text>
    <text x="920" y="${jobsBoxY + 21}" font-size="11" font-weight="700" fill="#526074">STATUS</text>
    ${jRows}
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}02-staleness.svg`),
    frameSvg({ title: manifest.title, subtitle, activeTab: "staleness", engineText, kpis, body: stalenessBody, height: stalenessHeight }),
    "utf8",
  );

  // 3. Issues, Disagreements & Blockers SVG
  const allFindings = [
    ...(lastCheck?.chapters || []).flatMap((c) => (c.findings || []).map((f) => ({ chapterId: c.chapterId, ...f }))),
    ...sampleAlerts.map((a) => ({ chapterId: a.chapterId, severity: a.severity, detector: a.kind, label: a.label, excerpt: a.message })),
  ];
  const displayRows =
    allFindings.length > 0
      ? allFindings.slice(0, 5).map((f) => ({
          col1: f.chapterId,
          badge: f.severity,
          col3: f.detector,
          col4: f.label,
          col5: f.excerpt,
          action: "Triage",
        }))
      : (manifest.disagreements || []).slice(0, 5).map((d) => ({
          col1: d.chapter,
          badge: d.status,
          col3: d.id,
          col4: d.exhibit,
          col5: `${d.reported} vs ${d.computed}`,
          action: d.status,
        }));
  const fRows = displayRows
    .map((f, i) => {
      const y = 340 + i * 38;
      const pc = pillColor(f.badge);
      return `
        <text x="52" y="${y}" font-size="12" class="mono" fill="#0f172a">${esc(trunc(f.col1, 20))}</text>
        <rect x="200" y="${y - 14}" width="84" height="20" rx="10" fill="${pc.bg}"/>
        <text x="242" y="${y}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${pc.fg}">${esc(trunc(String(f.badge).toUpperCase(), 12))}</text>
        <text x="296" y="${y}" font-size="11.5" class="mono" fill="#0f172a">${esc(trunc(f.col3, 24))}</text>
        <text x="480" y="${y}" font-size="12" font-weight="600" fill="#0f172a">${esc(trunc(f.col4, 32))}</text>
        <text x="720" y="${y}" font-size="11.5" class="mono" fill="#526074">${esc(trunc(f.col5, 48))}</text>
        <rect x="1086" y="${y - 15}" width="64" height="24" rx="6" fill="#ffffff" stroke="#dfe5ef"/>
        <text x="1118" y="${y + 1}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1d4ed8">${esc(trunc(f.action, 9))}</text>
      `;
    })
    .join("");

  const section3Title =
    allFindings.length > 0
      ? "Deterministic PubBug Findings & Cross-Chapter Alerts"
      : "Recorded Two-Hypothesis Disagreements";
  const blk = manifest.blockers[0];
  const issuesBody = `
    <text x="36" y="274" font-size="15" font-weight="700" fill="#0f172a">${esc(section3Title)}</text>
    <rect x="36" y="286" width="1128" height="220" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
    <rect x="36" y="286" width="1128" height="32" rx="12" fill="#f1f5f9"/>
    <text x="52" y="307" font-size="11" font-weight="700" fill="#526074">CHAPTER</text>
    <text x="200" y="307" font-size="11" font-weight="700" fill="#526074">STATUS</text>
    <text x="296" y="307" font-size="11" font-weight="700" fill="#526074">ID / DETECTOR</text>
    <text x="480" y="307" font-size="11" font-weight="700" fill="#526074">EXHIBIT / FINDING</text>
    <text x="720" y="307" font-size="11" font-weight="700" fill="#526074">REPORTED VS COMPUTED</text>
    ${fRows}

    <text x="36" y="544" font-size="15" font-weight="700" fill="#0f172a">Software / Data Blockers &amp; Sufficient-Statistics Decisions</text>
    <rect x="36" y="556" width="1128" height="106" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
    <rect x="36" y="556" width="1128" height="32" rx="12" fill="#f1f5f9"/>
    <text x="52" y="577" font-size="11" font-weight="700" fill="#526074">BLOCKER ID</text>
    <text x="246" y="577" font-size="11" font-weight="700" fill="#526074">SOURCE → FALLBACK</text>
    <text x="500" y="577" font-size="11" font-weight="700" fill="#526074">SUFFICIENT STATISTICS</text>
    <text x="790" y="577" font-size="11" font-weight="700" fill="#526074">HUMAN DECISION</text>
    ${
      blk
        ? `
      <text x="52" y="616" font-size="11.5" class="mono" fill="#0f172a">${esc(trunc(blk.id, 24))}</text>
      <text x="246" y="616" font-size="12" font-weight="600" fill="#0f172a">${esc(trunc(`${blk.source_path} → ${blk.fallback}`, 34))}</text>
      <text x="500" y="616" font-size="12" fill="#15803d">${esc(trunc(blk.sufficient_statistics?.what || "Yes", 38))}</text>
      <text x="790" y="616" font-size="12" fill="#0f172a">${esc(trunc(blk.decision?.summary || "", 48))}</text>
    `
        : ""
    }
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}03-issues.svg`),
    frameSvg({ title: manifest.title, subtitle, activeTab: "issues", engineText, kpis, body: issuesBody, height: 700 }),
    "utf8",
  );

  // 4. Defense Dossier SVG
  const previewLines = dossierMd.split("\n").slice(0, 26);
  const mdLinesSvg = previewLines
    .map((ln, i) => `<text x="56" y="${324 + i * 18}" font-size="12" class="mono" fill="${ln.startsWith("#") ? "#1d4ed8" : "#0f172a"}" font-weight="${ln.startsWith("#") ? "700" : "400"}">${esc(trunc(ln, 128))}</text>`)
    .join("");

  const dossierBody = `
    <text x="36" y="274" font-size="15" font-weight="700" fill="#0f172a">Committee &amp; Defense Verification Appendix (VERIFICATION-APPENDIX.md)</text>
    <rect x="920" y="254" width="244" height="30" rx="8" fill="#1d4ed8"/>
    <text x="1042" y="274" text-anchor="middle" font-size="12" font-weight="700" fill="#ffffff">Download VERIFICATION-APPENDIX.md</text>
    <rect x="36" y="294" width="1128" height="496" rx="12" fill="#ffffff" stroke="#dfe5ef"/>
    ${mdLinesSvg}
  `;

  await writeFile(
    join(OUT_DIR, `${PREFIX}04-dossier.svg`),
    frameSvg({ title: manifest.title, subtitle, activeTab: "dossier", engineText, kpis, body: dossierBody, height: 820 }),
    "utf8",
  );

  console.log(`Generated 4 live visual documentation SVGs (${PREFIX || "default"}) in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
