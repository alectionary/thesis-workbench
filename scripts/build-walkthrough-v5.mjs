#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V5_DIR = join(MEDIA_DIR, "v5");
const CAPTURES_DIR = join(V5_DIR, "captures");
const FRAMES_DIR = join(V5_DIR, "frames");
const PRESENTER_IMG = join(MEDIA_DIR, "presenter-portrait.jpg");

const SHARP_CANDIDATES = [
  join(REPO_ROOT, "node_modules", "sharp"),
  resolve(REPO_ROOT, "..", "alectionary-pubbug", "node_modules", ".pnpm", "sharp@0.35.5_@types+node@22.20.8", "node_modules", "sharp"),
];

const req = createRequire(import.meta.url);
let sharpMod = null;
for (const c of SHARP_CANDIDATES) {
  if (existsSync(c)) {
    sharpMod = req(c);
    break;
  }
}
if (!sharpMod) {
  throw new Error("Could not locate sharp for PNG rasterization.");
}

const W = 1920;
const H = 1080;

export const MISSION_STAGES = [
  { id: "website", label: "INSTALL" },
  { id: "start", label: "START SCREEN" },
  { id: "chapters", label: "CHAPTERS" },
  { id: "ai", label: "RUN WITH AI" },
  { id: "tables", label: "DATA & SCRIPTS" },
  { id: "triage", label: "ISSUES & TRIAGE" },
  { id: "report", label: "REPORT & PDF" },
];

export const V5_BEATS = [
  {
    id: "01-website-install",
    stageIndex: 0,
    chapterTitle: "ThesisWorkbench.org & One-Line Install (Mac & Windows)",
    narration:
      "If you are a graduate student working on your dissertation — or checking a published study for a methods seminar — you know how stressful it is to double-check every statistic, table, and model before sharing your work. Thesis Workbench brings all of that into one clean app on your laptop. Visit thesisworkbench.org, copy one install command for Mac or Windows, and paste it once. It sets everything up automatically and creates a double-clickable desktop app.",
    steps: [
      { id: "01a", weight: 0.48, kind: "capture", img: "01-website-hero.png", url: "https://thesisworkbench.org/", mode: "web-hero" },
      { id: "01b", weight: 0.52, kind: "capture", img: "01b-website-install.png", url: "https://thesisworkbench.org/#install", mode: "web-install" },
    ],
  },
  {
    id: "02-start-screen",
    stageIndex: 1,
    chapterTitle: "The Start Screen: Drop a File, Paste a Link, or Explore an Example",
    narration:
      "When you open Thesis Workbench, you land on this clean Start Screen. Drag in any dissertation PDF, Word document, LaTeX file, or Markdown chapter to run automatic statistical, table, and sample-size checks right away — or paste a direct PDF link. Want to see how everything works first? Click Explore an Example Dissertation right below to try every feature on a real psychometric dissertation with nine factor models.",
    steps: [
      { id: "02a", weight: 0.52, kind: "capture", img: "02-start-screen.png", mode: "hub-drop" },
      { id: "02b", weight: 0.48, kind: "capture", img: "02-start-screen.png", mode: "hub-example" },
    ],
  },
  {
    id: "03-tab1-chapters",
    stageIndex: 2,
    chapterTitle: "Tab 1: Chapters, Inline Source Preview & Latest AI Summary",
    narration:
      "Opening the example dissertation brings you to Tab 1: Chapters. Each chapter gets a simple card showing whether it is verified, whether automatic checks flagged anything, and whether its linked tables are up to date — including the qualitative interview phase kept openly visible so nothing is quietly skipped. Click Preview on any chapter to read its text and numbers right inside the app, and notice the Latest AI Analysis card sitting cleanly below the chapters.",
    steps: [
      { id: "03a", weight: 0.52, kind: "capture", img: "03-tab1-chapters.png", mode: "tab1-cards" },
      { id: "03b", weight: 0.48, kind: "capture", img: "04-tab1-preview-source.png", mode: "tab1-preview" },
    ],
  },
  {
    id: "04-run-with-ai",
    stageIndex: 3,
    chapterTitle: "One-Click Run with AI (Uses the AI Already on Your Computer)",
    narration:
      "Here is one of the biggest upgrades in Thesis Workbench: click Run with AI in the top right. Instead of making you copy and paste long prompts or pay for separate API keys, it automatically finds the AI assistants already on your computer — like Google Antigravity, Claude Code, or Codex — using your existing subscription. Prefer pasting into an open AI chat? Click Copy Prompt, and this page updates automatically as soon as the reply is saved. While it works, you see a live plain-English activity feed, and when it finishes, one click jumps straight to every new finding and script.",
    steps: [
      { id: "04a", weight: 0.54, kind: "capture", img: "05-ai-modal.png", mode: "ai-picker" },
      { id: "04b", weight: 0.46, kind: "capture", img: "06-ai-done-banner.png", mode: "ai-feed" },
    ],
  },
  {
    id: "05-tab2-tables-scripts",
    stageIndex: 4,
    chapterTitle: "Tab 2: Linked Tables, Side-by-Side CSVs & Analysis Scripts",
    narration:
      "Click Tab 2: Data and Tables. Every table in your dissertation is linked to the data file behind it — so if you re-run an R or Python script and a number changes, that table immediately flags as needing an update. Click Preview on any CSV to inspect all nine factor models side by side without opening Excel: all nine degrees of freedom match identically, and S R M R matches closely at point zero five seven. Right below that, under Analysis Scripts, you can preview the verification script written by AI, click Run whenever you want, or verify that it repeats identically.",
    steps: [
      { id: "05a", weight: 0.34, kind: "capture", img: "07-tab2-data-tables.png", mode: "tab2-overview" },
      { id: "05b", weight: 0.36, kind: "capture", img: "08-tab2-csv-preview.png", mode: "tab2-csv" },
      { id: "05c", weight: 0.30, kind: "capture", img: "09-tab2-script-preview.png", mode: "tab2-script" },
    ],
  },
  {
    id: "06-tab3-triage",
    stageIndex: 5,
    chapterTitle: "Tab 3: Plain-English Discrepancy Cards & Page Evidence",
    narration:
      "Click Tab 3: Issues and Triage. Automatic checks flag numeric mismatches and AI helps investigate why — but Thesis Workbench always tests Hypothesis 1 first: could our own script or software settings explain the difference before assuming a mistake in the paper? Look at the plain-English badges on this first card: Refit script, AI added context, and Explained — not an error. Because the original study used Mplus on raw data while the refit used R on the printed correlation matrix, C F I and R M S E A shift as expected while all nine degrees of freedom match. And the actual cropped page from page 130 sits right beside the numbers.",
    steps: [
      { id: "06a", weight: 0.48, kind: "capture", img: "10-tab3-card1-p130.png", mode: "tab3-badges" },
      { id: "06b", weight: 0.52, kind: "capture", img: "10-tab3-card1-p130.png", mode: "tab3-crop130" },
    ],
  },
  {
    id: "07-tab3-ai-discoveries",
    stageIndex: 5,
    chapterTitle: "Automatic Checks + AI Working Together (Page 131 Catch)",
    narration:
      "Scroll down and you see how automatic checks and AI work together. On page 131, the printed Satorra-Bentler difference is negative 21.803 on two degrees of freedom, when the printed model degrees of freedom differ by one — flagged clearly as Needs review. Right below it, marked Found by AI, is a brand-new catch directly from reading the page screenshot: the dissertation text cites a C F I of point zero five four and a cutoff of point zero five right underneath the actual printed C F I of point nine four five. And at the bottom, Data and Software Notes documents software differences and non-statistical chapters cleanly.",
    steps: [
      { id: "07a", weight: 0.48, kind: "capture", img: "11-tab3-p131-ai.png", mode: "tab3-ai-typo" },
      { id: "07b", weight: 0.52, kind: "capture", img: "11-tab3-p131-ai.png", mode: "tab3-ai-crop" },
    ],
  },
  {
    id: "08-tab4-report-certificate",
    stageIndex: 6,
    chapterTitle: "Tab 4: Shareable Verification Report & Printable Certificate",
    narration:
      "Finally, click Tab 4: Verification Report. Everything you checked — verified chapters, linked tables, scripts, discrepancy notes, and AI disclosure — compiles automatically into a clean report you can share with anyone reviewing your work. Copy the text, download the Markdown report, export a Replication README, or click Printable Certificate to open a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.",
    steps: [
      { id: "08a", weight: 0.48, kind: "capture", img: "12-tab4-report.png", mode: "tab4-report" },
      { id: "08b", weight: 0.52, kind: "capture", img: "13-printable-certificate.png", mode: "tab4-cert" },
    ],
  },
  {
    id: "09-outro",
    stageIndex: 6,
    chapterTitle: "Get Started at ThesisWorkbench.org",
    narration:
      "Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.",
    steps: [
      { id: "09a", weight: 0.50, kind: "outro", reveal: 1 },
      { id: "09b", weight: 0.50, kind: "outro", reveal: 2 },
    ],
  },
];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `T+ ${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function imgDataUri(filePath) {
  const buf = readFileSync(filePath);
  const ext = filePath.toLowerCase().endsWith(".png") ? "png" : "jpeg";
  return `data:image/${ext};base64,${buf.toString("base64")}`;
}

function wrapLines(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function presenterPiP(presenterUri) {
  const cx = 1786;
  const cy = 834;
  const r = 80;
  return `
  <defs>
    <clipPath id="presenter-clip"><circle cx="${cx}" cy="${cy}" r="${r}" /></clipPath>
    <filter id="pip-shadow" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#020617" flood-opacity="0.58" />
    </filter>
  </defs>
  <g filter="url(#pip-shadow)">
    <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="#0f172a" stroke="#38bdf8" stroke-width="3.5" />
    <image href="${presenterUri}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#presenter-clip)" />
  </g>
  <rect x="${cx - 66}" y="${cy + r - 12}" width="132" height="25" rx="12.5" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5" />
  <circle cx="${cx - 46}" cy="${cy + r + 0.5}" r="4.5" fill="#22c55e" />
  <text x="${cx + 7}" y="${cy + r + 5}" text-anchor="middle" font-size="12" font-weight="700" fill="#e2e8f0">Methods Guide</text>`;
}

function missionTimelineBar({ stageIndex, progressFraction, clockSec }) {
  const barY = 958;
  const trackX1 = 104;
  const trackX2 = 1690;
  const trackY = barY + 42;
  const trackW = trackX2 - trackX1;
  const fillW = Math.max(0, Math.min(trackW, trackW * progressFraction));

  const nodes = MISSION_STAGES.map((st, idx) => {
    const x = trackX1 + (trackW * idx) / (MISSION_STAGES.length - 1);
    const done = idx < stageIndex;
    const active = idx === stageIndex;
    const fill = done ? "#38bdf8" : active ? "#0f172a" : "#1e293b";
    const stroke = done || active ? "#38bdf8" : "#475569";
    const textFill = active ? "#ffffff" : done ? "#bae6fd" : "#64748b";
    const ring = active
      ? `<circle cx="${x}" cy="${trackY}" r="14" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.45" />`
      : "";
    return `${ring}
      <circle cx="${x}" cy="${trackY}" r="${active ? 8.5 : 6}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />
      <text x="${x}" y="${trackY + 34}" text-anchor="middle" font-size="13" font-weight="${active ? 800 : 700}" letter-spacing="0.06em" fill="${textFill}">${esc(st.label)}</text>`;
  }).join("\n");

  return `
  <rect x="0" y="${barY}" width="${W}" height="${H - barY}" fill="#070d1a" />
  <line x1="0" y1="${barY}" x2="${W}" y2="${barY}" stroke="#1e293b" stroke-width="2" />
  <text x="104" y="${barY + 23}" font-size="11.5" font-weight="800" letter-spacing="0.14em" fill="#64748b">WALKTHROUGH TIMELINE</text>
  <rect x="1726" y="${barY + 20}" width="136" height="44" rx="10" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <text x="1794" y="${barY + 48}" text-anchor="middle" font-size="20" font-weight="800" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">${esc(fmtClock(clockSec))}</text>
  <line x1="${trackX1}" y1="${trackY}" x2="${trackX2}" y2="${trackY}" stroke="#1e293b" stroke-width="5" stroke-linecap="round" />
  <line x1="${trackX1}" y1="${trackY}" x2="${trackX1 + fillW}" y2="${trackY}" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" />
  ${nodes}`;
}

function headerBar(stageLabel, title, rightPill = "THESISWORKBENCH.ORG · FREE · MAC & WINDOWS") {
  return `
  <rect x="0" y="0" width="${W}" height="82" fill="#091022" />
  <line x1="0" y1="82" x2="${W}" y2="82" stroke="#1e293b" stroke-width="1.5" />
  <rect x="44" y="21" width="40" height="40" rx="10" fill="#2563eb" />
  <text x="64" y="48" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">TW</text>
  <text x="100" y="38" font-size="12" font-weight="800" letter-spacing="0.14em" fill="#38bdf8">${esc(stageLabel)}</text>
  <text x="100" y="65" font-size="24.5" font-weight="800" fill="#f8fafc">${esc(title)}</text>
  <rect x="1484" y="24" width="392" height="34" rx="17" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <circle cx="1504" cy="41" r="4.5" fill="#22c55e" />
  <text x="1518" y="46" font-size="13" font-weight="700" fill="#bae6fd">${esc(rightPill)}</text>`;
}

function calloutBox({ x, y, w, title, body, accent = "#38bdf8", stepNum = "" }) {
  const lines = wrapLines(body, Math.floor((w - 44) / 10.2));
  const h = 58 + lines.length * 26;
  return `
  <g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#0b1326" fill-opacity="0.96" stroke="${accent}" stroke-width="2.5" />
    ${stepNum ? `<rect x="${x + 16}" y="${y + 14}" width="32" height="28" rx="8" fill="${accent}" />
      <text x="${x + 32}" y="${y + 33}" text-anchor="middle" font-size="16" font-weight="800" fill="#04101f">${esc(stepNum)}</text>` : ""}
    <text x="${x + (stepNum ? 60 : 20)}" y="${y + 34}" font-size="19" font-weight="800" fill="#ffffff">${esc(title)}</text>
    ${lines.map((l, i) => `<text x="${x + 20}" y="${y + 66 + i * 26}" font-size="16.5" fill="#cbd5e1">${esc(l)}</text>`).join("\n")}
  </g>`;
}

function renderCaptureScene(step, captureUris) {
  const winX = 48;
  const winY = 104;
  const chromeH = 34;
  const imgW = 1280;
  const imgH = 800;
  const imgY = winY + chromeH;
  const uri = captureUris[step.img];
  const barLabel = step.url || "Thesis Workbench — Desktop App";

  const sx = imgW / 1440;
  const sy = imgH / 900;
  const spot = (ux, uy, uw, uh, color = "#38bdf8", label = "", labelPos = "top") => {
    const x = winX + ux * sx;
    const y = imgY + uy * sy;
    const w = uw * sx;
    const h = uh * sy;
    const pillW = Math.max(150, label.length * 9.5 + 24);
    let lx = x;
    let ly = Math.max(imgY + 6, y - 30);
    if (labelPos === "top-center") {
      lx = x + (w - pillW) / 2;
    } else if (labelPos === "top-right") {
      lx = x + w - pillW;
    } else if (labelPos === "bottom") {
      ly = Math.min(imgY + imgH - 34, y + h + 4);
    } else if (labelPos === "bottom-center") {
      lx = x + (w - pillW) / 2;
      ly = Math.min(imgY + imgH - 34, y + h + 4);
    } else if (labelPos === "bottom-right") {
      lx = x + w - pillW;
      ly = Math.min(imgY + imgH - 34, y + h + 4);
    }
    return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${color}" fill-opacity="0.09" stroke="${color}" stroke-width="4" />
    ${label ? `<rect x="${lx}" y="${ly}" width="${pillW}" height="28" rx="6" fill="${color}" />
      <text x="${lx + 12}" y="${ly + 19}" font-size="13.5" font-weight="800" fill="#04101f">${esc(label)}</text>` : ""}`;
  };

  let overlays = "";
  let sideCards = "";
  const rx = 1356;
  const rw = 520;

  if (step.mode === "web-hero") {
    overlays = spot(326, 174, 788, 396, "#38bdf8", "THESISWORKBENCH.ORG");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "One App for Your Dissertation",
        body: "Verify chapters, check statistics and tables automatically, and run deeper AI checks in one click — free and open source.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Built for Mac & Windows",
        body: "Runs right on your laptop with instant built-in checks plus seamless connection to Gemini, Claude, or Codex.",
      });
  } else if (step.mode === "web-install") {
    overlays = spot(302, 260, 836, 326, "#22c55e", "COPY ONE LINE FOR MAC OR WINDOWS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Paste Once, Then Click the App",
        body: "Pick macOS or Windows, copy one install command, and paste it once. Installs a double-clickable desktop app automatically.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Only Free Node.js Needed",
        body: "Works on any Mac or Windows 10/11 laptop without complex setup or terminal commands afterward.",
      });
  } else if (step.mode === "hub-drop") {
    overlays = spot(368, 224, 704, 258, "#38bdf8", "DROP PDF, WORD, LATEX, OR MARKDOWN");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "Drag & Drop Any Chapter or PDF",
        body: "Drop your dissertation straight from Finder or File Explorer — or paste a direct public PDF link below.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Instant Built-In Checks",
        body: "Automatically scans reported statistics, table arithmetic, and sample sizes right on your laptop.",
      });
  } else if (step.mode === "hub-example") {
    overlays = spot(368, 526, 704, 166, "#22c55e", "EXPLORE AN EXAMPLE DISSERTATION");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Try the Built-In Example First",
        body: "Click Explore an Example Dissertation to walk through a real psychometric thesis with 9 factor models and embedded page crops.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Or Test an In-Progress Draft",
        body: "Open the In-Progress Draft example to see how outdated-table alerts and statistical flags work while you write.",
      });
  } else if (step.mode === "tab1-cards") {
    overlays = spot(160, 382, 1120, 174, "#22c55e", "CHAPTER CARDS & STATUS", "top-center") +
      spot(160, 574, 1120, 152, "#6366f1", "LATEST AI ANALYSIS SUMMARY", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Every Chapter Accounted For",
        body: "Quantitative chapters show Verified with 0 flags; the qualitative interview phase stays openly visible so nothing is quietly omitted.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#6366f1",
        title: "Latest AI Analysis Card",
        body: "Right below your chapters, see the AI summary with one-click jumps to findings, scripts, and the full AI output.",
      });
  } else if (step.mode === "tab1-preview") {
    overlays = spot(196, 86, 1048, 728, "#38bdf8", "INLINE CHAPTER PREVIEW");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Read Chapters Right in the App",
        body: "Click Preview on any chapter card to inspect text and printed fit indices without hunting through folders.",
      });
  } else if (step.mode === "ai-picker") {
    overlays = spot(462, 192, 516, 516, "#38bdf8", "ONE-CLICK LOCAL AI PICKER");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "Uses Your Existing AI Subscription",
        body: "Auto-detects Google Antigravity (Gemini), Claude Code, or Codex already on your laptop — no expensive API keys needed.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Or Copy Prompt With Auto-Sync",
        body: "Prefer pasting into any open AI chat? Click Copy Prompt and the webpage automatically refreshes as soon as the output saves.",
      });
  } else if (step.mode === "ai-feed") {
    overlays = spot(160, 72, 1120, 242, "#22c55e", "LIVE ACTIVITY FEED & ONE-CLICK JUMPS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Watch Every Step Live",
        body: "Follow plain-English progress as your AI reads chapters, checks tables, and writes verification scripts.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Automatic Report Refresh",
        body: "When finished, one click opens View Findings, Scripts & Tables, Verification Report, or Full AI Output.",
      });
  } else if (step.mode === "tab2-overview") {
    overlays = spot(160, 412, 1120, 232, "#22c55e", "LINKED TABLES — UP TO DATE") +
      spot(160, 694, 1120, 118, "#a855f7", "RUN & VERIFY SCRIPTS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Outdated Table Alerts",
        body: "Each table is linked to its CSV file. If a script updates a file, its pill immediately flags as Needs update.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#a855f7",
        title: "You Control Every Script",
        body: "Preview code, click Run when ready, or click Check Repeatability to confirm identical results across runs.",
      });
  } else if (step.mode === "tab2-csv") {
    overlays = spot(196, 206, 1048, 488, "#38bdf8", "9 FACTOR MODELS SIDE BY SIDE");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Inspect CSVs Without Excel",
        body: "All 9 Appendix J models match degrees of freedom identically, and SRMR matches closely (.057 vs .0578).",
      });
  } else if (step.mode === "tab2-script") {
    overlays = spot(196, 76, 1048, 748, "#a855f7", "AI-WRITTEN VERIFICATION SCRIPT");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Transparent, Readable Code",
        body: "Click Preview on verify-printed-py to inspect the exact Python script that checked every Satorra-Bentler formula and AIC rank.",
      });
  } else if (step.mode === "tab3-badges") {
    overlays = spot(164, 58, 1112, 66, "#f59e0b", "HYPOTHESIS 1 FIRST", "bottom-center") +
      spot(566, 194, 392, 42, "#22c55e", "PLAIN-ENGLISH SOURCE & STATUS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Crystal-Clear Badges",
        body: "Every card tells you who flagged it and what happened: Refit script + AI added context -> Explained (not an error).",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#f59e0b",
        title: "Test Our Work First",
        body: "Always checks whether software differences (raw-data Mplus MLR vs matrix R ML) explain a gap before blaming the paper.",
      });
  } else if (step.mode === "tab3-crop130") {
    overlays = spot(814, 240, 444, 232, "#38bdf8", "REAL PAGE 130 CROP INSIDE APP", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Original Page Right Beside Numbers",
        body: "Click the cropped dissertation screenshot anytime to zoom full-screen and verify every printed digit.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#22c55e",
        title: "Honest Conclusion",
        body: "CFI and RMSEA shift as expected without raw-data kurtosis — not a mistake in the dissertation.",
      });
  } else if (step.mode === "tab3-ai-typo") {
    overlays = spot(164, 96, 1112, 532, "#6366f1", "NEW FINDING: FOUND BY AI");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#6366f1",
        title: "Caught Directly From Page 131",
        body: "Marked Found by AI: the text writes 'model CFI (.054)' and 'criterion for CFI (.05)' right below the printed CFI = .945.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#ef4444",
        title: "Flagged Clearly as Needs Review",
        body: "Both the negative -21.803 Satorra-Bentler line and this prose typo stay clearly flagged without overclaiming.",
      });
  } else if (step.mode === "tab3-ai-crop") {
    overlays = spot(814, 166, 444, 306, "#38bdf8", "VISIBLE RIGHT IN THE SCREENSHOT", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Verify With Your Own Eyes",
        body: "Because the cropped dissertation page sits right next to the AI finding, you can confirm the catch in two seconds.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#22c55e",
        title: "Plus Data & Software Notes",
        body: "Right below, software differences and non-statistical sections are logged cleanly so reviewers have full context.",
      });
  } else if (step.mode === "tab4-report") {
    overlays = spot(588, 60, 690, 46, "#22c55e", "ONE-CLICK EXPORT OPTIONS", "bottom-right");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Shareable Verification Report",
        body: "Automatically summarizes chapters, linked tables, scripts, discrepancy notes, and AI disclosure for anyone reviewing your work.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "Multiple Export Formats",
        body: "Copy text, download Markdown, export a Replication README or CODECHECK file, or open a Printable Certificate.",
      });
  } else if (step.mode === "tab4-cert") {
    overlays = spot(226, 24, 224, 44, "#38bdf8", "1-CLICK BACK TO WORKBENCH", "bottom") +
      spot(1070, 24, 144, 44, "#22c55e", "PRINT / SAVE PDF", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Ready to Print or Save as PDF",
        body: "Click Print / Save PDF for a clean formatted certificate — toolbar hides automatically when printed.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#38bdf8",
        title: "Seamless Navigation",
        body: "Click Back to Thesis Workbench to jump straight back to your open dissertation.",
      });
  }

  return `
  <g>
    <rect x="${winX}" y="${winY}" width="${imgW}" height="${chromeH + imgH}" rx="14" fill="#0f172a" stroke="#334155" stroke-width="2" />
    <rect x="${winX}" y="${winY}" width="${imgW}" height="${chromeH}" rx="14" fill="#1e293b" />
    <rect x="${winX}" y="${winY + 18}" width="${imgW}" height="16" fill="#1e293b" />
    <circle cx="${winX + 22}" cy="${winY + 17}" r="6" fill="#ef4444" />
    <circle cx="${winX + 42}" cy="${winY + 17}" r="6" fill="#f59e0b" />
    <circle cx="${winX + 62}" cy="${winY + 17}" r="6" fill="#22c55e" />
    <rect x="${winX + 360}" y="${winY + 6}" width="560" height="22" rx="11" fill="#0f172a" />
    <text x="${winX + 640}" y="${winY + 21}" text-anchor="middle" font-size="13" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">${esc(barLabel)}</text>
    <image href="${uri}" x="${winX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid meet" />
  </g>
  ${overlays}
  ${sideCards}`;
}

function renderOutroScene(reveal) {
  const c1 = `
  <rect x="76" y="132" width="1578" height="352" rx="18" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <text x="116" y="182" font-size="16" font-weight="800" letter-spacing="0.12em" fill="#38bdf8">START AT THESISWORKBENCH.ORG — ONE LINE TO INSTALL (MAC &amp; WINDOWS)</text>
  <text x="116" y="236" font-size="18" font-weight="700" fill="#bae6fd">macOS (Terminal):</text>
  <text x="116" y="272" font-size="21" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash</text>
  <text x="116" y="334" font-size="18" font-weight="700" fill="#bbf7d0">Windows 10 / 11 (PowerShell):</text>
  <text x="116" y="370" font-size="21" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex</text>
  <text x="116" y="438" font-size="20" font-weight="700" fill="#ffffff">Double-click Thesis Workbench → drop your dissertation or click Explore an Example Dissertation.</text>`;

  const c2 = reveal >= 2
    ? `
  <rect x="76" y="524" width="764" height="296" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2" />
  <text x="112" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#4ade80">FREE &amp; OPEN SOURCE · BUILT FOR GRADUATE STUDENTS</text>
  <text x="112" y="628" font-size="30" font-weight="800" fill="#ffffff">thesisworkbench.org</text>
  <text x="112" y="672" font-size="20" font-weight="600" fill="#bae6fd">github.com/alectionary/thesis-workbench</text>
  <text x="112" y="724" font-size="18" fill="#cbd5e1">• Automatic statistical, table &amp; sample-size checks</text>
  <text x="112" y="756" font-size="18" fill="#cbd5e1">• One-click AI analysis using Gemini, Claude, or Codex</text>
  <text x="112" y="788" font-size="18" fill="#86efac">• Shareable Verification Report &amp; Printable Certificate</text>

  <rect x="876" y="524" width="778" height="296" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="912" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">VERIFY IN MINUTES</text>
  <text x="912" y="624" font-size="22" font-weight="800" fill="#ffffff">Check your own dissertation chapters —</text>
  <text x="912" y="658" font-size="22" font-weight="800" fill="#ffffff">or explore the built-in example:</text>
  <text x="912" y="712" font-size="18.5" fill="#cbd5e1">1. Drop a PDF, Word, LaTeX, or Markdown file</text>
  <text x="912" y="746" font-size="18.5" fill="#cbd5e1">2. Click Run with AI for deeper verification</text>
  <text x="912" y="780" font-size="18.5" fill="#cbd5e1">3. Export your Verification Report or Printable PDF</text>`
    : "";

  return `${c1}\n${c2}`;
}

function buildFrameSvg(beat, step, { presenterUri, captureUris, progressFraction, clockSec }) {
  const stageLabel = `STAGE ${beat.stageIndex + 1} OF ${MISSION_STAGES.length} · ${MISSION_STAGES[beat.stageIndex].label}`;
  let body = "";
  if (step.kind === "capture") body = renderCaptureScene(step, captureUris);
  else if (step.kind === "outro") body = renderOutroScene(step.reveal);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;">
  <rect width="${W}" height="${H}" fill="#050a16" />
  ${headerBar(stageLabel, beat.chapterTitle)}
  ${body}
  ${presenterPiP(presenterUri)}
  ${missionTimelineBar({ stageIndex: beat.stageIndex, progressFraction, clockSec })}
</svg>`;
}

export async function renderAllV5Frames(durationsByBeat = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });
  const presenterUri = imgDataUri(PRESENTER_IMG);

  const captureFiles = [
    "01-website-hero.png",
    "01b-website-install.png",
    "02-start-screen.png",
    "03-tab1-chapters.png",
    "04-tab1-preview-source.png",
    "05-ai-modal.png",
    "06-ai-done-banner.png",
    "07-tab2-data-tables.png",
    "08-tab2-csv-preview.png",
    "09-tab2-script-preview.png",
    "10-tab3-card1-p130.png",
    "11-tab3-p131-ai.png",
    "12-tab4-report.png",
    "13-printable-certificate.png",
  ];
  const captureUris = {};
  for (const f of captureFiles) {
    captureUris[f] = imgDataUri(join(CAPTURES_DIR, f));
  }

  const defaultDur = 24;
  const totalDur = V5_BEATS.reduce((sum, b) => sum + (durationsByBeat?.[b.id] || defaultDur), 0);
  let elapsed = 0;

  for (const beat of V5_BEATS) {
    const beatDur = durationsByBeat?.[beat.id] || defaultDur;
    let stepElapsed = 0;
    for (const step of beat.steps) {
      const stepClock = elapsed + stepElapsed;
      const frac = totalDur > 0 ? Math.min(1, stepClock / totalDur) : 0;
      const svg = buildFrameSvg(beat, step, {
        presenterUri,
        captureUris,
        progressFraction: frac,
        clockSec: stepClock,
      });
      const svgPath = join(FRAMES_DIR, `${step.id}.svg`);
      const pngPath = join(FRAMES_DIR, `${step.id}.png`);
      writeFileSync(svgPath, svg, "utf8");
      await sharpMod(Buffer.from(svg)).resize(W, H).png({ compressionLevel: 6 }).toFile(pngPath);
      stepElapsed += beatDur * step.weight;
    }
    elapsed += beatDur;
  }

  console.log(`Rendered all V5 progressive-reveal frames into ${FRAMES_DIR}`);
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v5.mjs")) {
  await renderAllV5Frames();
}
