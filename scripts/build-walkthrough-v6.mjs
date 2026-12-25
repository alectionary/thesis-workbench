#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V6_DIR = join(MEDIA_DIR, "v6");
const CAPTURES_DIR = join(V6_DIR, "captures");
const FRAMES_DIR = join(V6_DIR, "frames");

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
  { id: "tables", label: "DATA & SCRIPTS" },
  { id: "builtin", label: "BUILT-IN CHECKS" },
  { id: "optional-ai", label: "OPTIONAL AI" },
  { id: "report", label: "REPORT & PDF" },
];

export const V6_BEATS = [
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
    id: "03-tab1-chapters-clean",
    stageIndex: 2,
    chapterTitle: "Tab 1: Chapters & Inline Source Preview (No AI Required)",
    narration:
      "Opening the example dissertation brings you to Tab 1: Chapters. Right away — without needing any AI subscription — built-in checks scan every chapter and show whether it is verified, whether automatic checks flagged anything, and whether linked tables are up to date, while keeping the qualitative interview phase openly visible so nothing is quietly skipped. Click Preview on any chapter to read its text and numbers right inside the app.",
    steps: [
      { id: "03a", weight: 0.56, kind: "capture", img: "v6-03-tab1-clean.png", mode: "tab1-clean" },
      { id: "03b", weight: 0.44, kind: "capture", img: "v6-04-tab1-preview-clean.png", mode: "tab1-preview" },
    ],
  },
  {
    id: "04-tab2-tables-clean",
    stageIndex: 3,
    chapterTitle: "Tab 2: Linked Tables, Side-by-Side CSVs & Analysis Scripts",
    narration:
      "Click Tab 2: Data and Tables. Every table in your dissertation is linked to the data file behind it — so if you re-run an R or Python script and a number changes, that table immediately flags as needing an update. Click Preview on any CSV to inspect all nine factor models side by side without opening Excel: all nine degrees of freedom match identically, and S R M R matches closely at point zero five seven. Right below that, under Analysis Scripts, you can preview any verification script, click Run whenever you want, or check that it repeats identically.",
    steps: [
      { id: "04a", weight: 0.34, kind: "capture", img: "v6-05-tab2-clean.png", mode: "tab2-clean" },
      { id: "04b", weight: 0.36, kind: "capture", img: "v6-06-tab2-csv-clean.png", mode: "tab2-csv" },
      { id: "04c", weight: 0.30, kind: "capture", img: "v6-07-tab2-script-clean.png", mode: "tab2-script" },
    ],
  },
  {
    id: "05-tab3-builtin-triage",
    stageIndex: 4,
    chapterTitle: "Tab 3: Built-In Discrepancy Cards & Page Evidence",
    narration:
      "Click Tab 3: Issues and Triage. Before using any AI at all, built-in checks and refit scripts flag numeric mismatches and pair them with Hypothesis 1 discipline: always test whether our own script or software settings explain a difference before assuming an error in the dissertation. On this first card, the original study used Mplus on raw data while the refit used R on the printed correlation matrix, so C F I and R M S E A shift as expected while all nine degrees of freedom match — clearly marked Explained, not an error, with the actual crop from page 130 right beside the numbers. Right below it, page 131 prints a negative 21.803 scaled difference on two degrees of freedom when the model degrees of freedom differ by one — flagged clearly as Needs review.",
    steps: [
      { id: "05a", weight: 0.50, kind: "capture", img: "v6-08-tab3-pre-ai.png", mode: "tab3-builtin-badges" },
      { id: "05b", weight: 0.50, kind: "capture", img: "v6-08-tab3-pre-ai.png", mode: "tab3-builtin-crop" },
    ],
  },
  {
    id: "06-optional-run-with-ai",
    stageIndex: 5,
    chapterTitle: "Optional Step: Click Run with AI for Deeper Checks",
    narration:
      "Everything up to here runs automatically on your laptop with no AI required. Now, if you want a second pair of eyes to read page screenshots, compare prose against tables, or draft extra verification scripts, you can optionally click Run with AI in the top right. Thesis Workbench automatically detects AI assistants already installed on your computer — such as Google Antigravity, Claude Code, or Codex — using your existing subscription, or lets you click Copy Prompt to paste into any open AI chat and sync back automatically. While it runs, you see a live plain-English activity feed. When it finishes, a Latest AI Analysis summary appears, and new findings are clearly labeled Found by AI — like this prose catch on page 131, where the text writes a C F I of point zero five four and a cutoff of point zero five right underneath the printed C F I of point nine four five.",
    steps: [
      { id: "06a", weight: 0.36, kind: "capture", img: "v6-09-ai-modal-clean.png", mode: "ai-picker-clean" },
      { id: "06b", weight: 0.30, kind: "capture", img: "06-ai-done-banner.png", mode: "ai-feed" },
      { id: "06c", weight: 0.34, kind: "capture", img: "11-tab3-p131-ai.png", mode: "tab3-ai-catch" },
    ],
  },
  {
    id: "07-tab4-report-certificate",
    stageIndex: 6,
    chapterTitle: "Tab 4: Shareable Verification Report & Printable Certificate",
    narration:
      "Finally, click Tab 4: Verification Report. Everything you checked — verified chapters, linked tables, scripts, discrepancy notes, and AI disclosure — compiles automatically into a clean report you can share with anyone reviewing your work. Copy the text, download the Markdown report, export a Replication README, or click Printable Certificate to open a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.",
    steps: [
      { id: "07a", weight: 0.48, kind: "capture", img: "12-tab4-report.png", mode: "tab4-report" },
      { id: "07b", weight: 0.52, kind: "capture", img: "13-printable-certificate.png", mode: "tab4-cert" },
    ],
  },
  {
    id: "08-outro",
    stageIndex: 6,
    chapterTitle: "Get Started at ThesisWorkbench.org",
    narration:
      "Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.",
    steps: [
      { id: "08a", weight: 0.50, kind: "outro", reveal: 1 },
      { id: "08b", weight: 0.50, kind: "outro", reveal: 2 },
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
    } else if (labelPos === "right") {
      lx = x + w + 8;
      ly = y + (h - 28) / 2;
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
        body: "Verify chapters, check statistics and tables automatically, and optionally run deeper AI checks — free and open source.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Built for Mac & Windows",
        body: "Runs right on your laptop with instant built-in checks — plus an optional one-click connection to Gemini, Claude, or Codex.",
      });
  } else if (step.mode === "web-install") {
    overlays = spot(302, 260, 836, 326, "#22c55e", "COPY ONE LINE FOR MAC OR WINDOWS", "bottom");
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
        body: "Automatically scans reported statistics, table arithmetic, and sample sizes right on your laptop — no AI account required.",
      });
  } else if (step.mode === "hub-example") {
    overlays = spot(368, 526, 704, 166, "#22c55e", "EXPLORE AN EXAMPLE DISSERTATION", "bottom");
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
  } else if (step.mode === "tab1-clean") {
    overlays = spot(166, 144, 1108, 174, "#22c55e", "BUILT-IN CHAPTER STATUS — NO AI NEEDED", "bottom") +
      spot(1322, 12, 102, 34, "#38bdf8", "OPTIONAL AI", "bottom-right");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Every Chapter Accounted For",
        body: "Built-in checks run immediately on your laptop. Quantitative chapters show Verified with 0 flags; the qualitative interview phase stays openly visible.",
      }) +
      calloutBox({
        x: rx, y: 388, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "Run with AI Stays Optional",
        body: "Notice the clean workspace before any AI is used — Run with AI sits quietly in the top right until you choose to click it.",
      });
  } else if (step.mode === "tab1-preview") {
    overlays = spot(196, 84, 1048, 732, "#38bdf8", "INLINE CHAPTER PREVIEW");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Read Chapters Right in the App",
        body: "Click Preview on any chapter card to inspect text and printed fit indices without hunting through folders.",
      });
  } else if (step.mode === "tab2-clean") {
    overlays = spot(166, 176, 1108, 232, "#22c55e", "LINKED TABLES — UP TO DATE", "top-center") +
      spot(166, 462, 1108, 106, "#a855f7", "RUN & VERIFY SCRIPTS", "bottom");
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
    overlays = spot(196, 52, 1048, 796, "#a855f7", "INSPECT ANY VERIFICATION SCRIPT");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Transparent, Readable Code",
        body: "Click Preview on any script to inspect the exact Python or R checks before clicking Run or Check Repeatability.",
      });
  } else if (step.mode === "tab3-builtin-badges") {
    overlays = spot(166, 140, 1108, 68, "#f59e0b", "HYPOTHESIS 1 FIRST", "bottom-center") +
      spot(574, 276, 258, 36, "#22c55e", "BUILT-IN STATUS & SOURCE", "right") +
      spot(166, 822, 1108, 74, "#ef4444", "PAGE 131 FLAG: NEEDS REVIEW");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Built-In Checks First",
        body: "Before using any AI, refit scripts flag numeric mismatches clearly — Explained (not an error) for p. 130, Needs review for p. 131.",
      }) +
      calloutBox({
        x: rx, y: 388, w: rw, stepNum: "2", accent: "#f59e0b",
        title: "Test Our Work First",
        body: "Always checks whether software differences (raw-data Mplus MLR vs matrix R ML) explain a gap before blaming the dissertation.",
      });
  } else if (step.mode === "tab3-builtin-crop") {
    overlays = spot(814, 320, 444, 200, "#38bdf8", "REAL PAGE 130 CROP INSIDE APP", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Original Page Right Beside Numbers",
        body: "Click the cropped dissertation screenshot anytime to zoom full-screen and verify every printed digit.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#ef4444",
        title: "Honest Split of Findings",
        body: "Page 130 CFI/RMSEA shifts are explained by estimator differences; page 131's negative -21.803 chi-square stays flagged as Needs review.",
      });
  } else if (step.mode === "ai-picker-clean") {
    overlays = spot(462, 232, 516, 436, "#38bdf8", "OPTIONAL: ONE-CLICK LOCAL AI PICKER");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "Optional Second Pair of Eyes",
        body: "Click Run with AI whenever you want deeper prose and screenshot checks. Detects Gemini, Claude Code, or Codex already on your laptop.",
      }) +
      calloutBox({
        x: rx, y: 388, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Or Copy Prompt With Auto-Sync",
        body: "Prefer pasting into an open AI chat? Click Copy Prompt and the webpage automatically refreshes as soon as the reply saves.",
      });
  } else if (step.mode === "ai-feed") {
    overlays = spot(160, 72, 1120, 242, "#22c55e", "LIVE ACTIVITY FEED & ONE-CLICK JUMPS", "bottom-right") +
      spot(160, 574, 1120, 152, "#6366f1", "LATEST AI ANALYSIS APPEARS AFTER RUNNING", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Watch Every Step Live",
        body: "If you choose to run AI, follow plain-English progress as it reads chapters, checks screenshots, and refreshes your report automatically.",
      }) +
      calloutBox({
        x: rx, y: 388, w: rw, stepNum: "4", accent: "#6366f1",
        title: "Clear Separation From Built-In Checks",
        body: "Only after an AI run does the Latest AI Analysis card appear, with one-click jumps to new findings and scripts.",
      });
  } else if (step.mode === "tab3-ai-catch") {
    overlays = spot(164, 96, 1112, 532, "#6366f1", "NEW FINDING LABELED: FOUND BY AI") +
      spot(814, 166, 444, 306, "#38bdf8", "VISIBLE RIGHT IN PAGE 131 CROP", "bottom");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "5", accent: "#6366f1",
        title: "Caught Directly From Page 131",
        body: "Marked Found by AI: the text writes 'model CFI (.054)' and 'criterion for CFI (.05)' right underneath the printed CFI = .945.",
      }) +
      calloutBox({
        x: rx, y: 388, w: rw, stepNum: "6", accent: "#38bdf8",
        title: "Verify With Your Own Eyes",
        body: "Because the cropped dissertation page sits right next to the AI finding, you can confirm the catch in two seconds.",
      });
  } else if (step.mode === "tab4-report") {
    overlays = spot(588, 60, 690, 46, "#22c55e", "ONE-CLICK EXPORT OPTIONS", "bottom-right");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Shareable Verification Report",
        body: "Automatically summarizes chapters, linked tables, scripts, discrepancy notes, and whether optional AI was used.",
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
  <rect x="76" y="132" width="1768" height="352" rx="18" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <text x="116" y="182" font-size="16" font-weight="800" letter-spacing="0.12em" fill="#38bdf8">START AT THESISWORKBENCH.ORG — ONE LINE TO INSTALL (MAC &amp; WINDOWS)</text>
  <text x="116" y="236" font-size="18" font-weight="700" fill="#bae6fd">macOS (Terminal):</text>
  <text x="116" y="272" font-size="22" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash</text>
  <text x="116" y="334" font-size="18" font-weight="700" fill="#bbf7d0">Windows 10 / 11 (PowerShell):</text>
  <text x="116" y="370" font-size="22" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex</text>
  <text x="116" y="438" font-size="20" font-weight="700" fill="#ffffff">Double-click Thesis Workbench → drop your dissertation or click Explore an Example Dissertation.</text>`;

  const c2 = reveal >= 2
    ? `
  <rect x="76" y="524" width="864" height="316" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2" />
  <text x="112" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#4ade80">FREE &amp; OPEN SOURCE · BUILT FOR GRADUATE STUDENTS</text>
  <text x="112" y="630" font-size="32" font-weight="800" fill="#ffffff">thesisworkbench.org</text>
  <text x="112" y="674" font-size="20" font-weight="600" fill="#bae6fd">github.com/alectionary/thesis-workbench</text>
  <text x="112" y="728" font-size="18.5" fill="#cbd5e1">• Automatic statistical, table &amp; sample-size checks (no AI required)</text>
  <text x="112" y="762" font-size="18.5" fill="#cbd5e1">• Optional one-click AI checks with Gemini, Claude, or Codex</text>
  <text x="112" y="796" font-size="18.5" fill="#86efac">• Shareable Verification Report &amp; Printable Certificate</text>

  <rect x="976" y="524" width="868" height="316" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="1012" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">VERIFY IN MINUTES</text>
  <text x="1012" y="626" font-size="23" font-weight="800" fill="#ffffff">Check your own dissertation chapters —</text>
  <text x="1012" y="660" font-size="23" font-weight="800" fill="#ffffff">or explore the built-in example:</text>
  <text x="1012" y="716" font-size="18.5" fill="#cbd5e1">1. Drop a PDF, Word, LaTeX, or Markdown file</text>
  <text x="1012" y="752" font-size="18.5" fill="#cbd5e1">2. Review built-in checks (and optionally click Run with AI)</text>
  <text x="1012" y="788" font-size="18.5" fill="#cbd5e1">3. Export your Verification Report or Printable PDF</text>`
    : "";

  return `${c1}\n${c2}`;
}

function buildFrameSvg(beat, step, { captureUris, progressFraction, clockSec }) {
  const stageLabel = `STAGE ${beat.stageIndex + 1} OF ${MISSION_STAGES.length} · ${MISSION_STAGES[beat.stageIndex].label}`;
  let body = "";
  if (step.kind === "capture") body = renderCaptureScene(step, captureUris);
  else if (step.kind === "outro") body = renderOutroScene(step.reveal);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;">
  <rect width="${W}" height="${H}" fill="#050a16" />
  ${headerBar(stageLabel, beat.chapterTitle)}
  ${body}
  ${missionTimelineBar({ stageIndex: beat.stageIndex, progressFraction, clockSec })}
</svg>`;
}

export async function renderAllV6Frames(durationsByBeat = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });

  const captureFiles = [
    "01-website-hero.png",
    "01b-website-install.png",
    "02-start-screen.png",
    "v6-03-tab1-clean.png",
    "v6-04-tab1-preview-clean.png",
    "v6-05-tab2-clean.png",
    "v6-06-tab2-csv-clean.png",
    "v6-07-tab2-script-clean.png",
    "v6-08-tab3-pre-ai.png",
    "v6-09-ai-modal-clean.png",
    "06-ai-done-banner.png",
    "11-tab3-p131-ai.png",
    "12-tab4-report.png",
    "13-printable-certificate.png",
  ];
  const captureUris = {};
  for (const f of captureFiles) {
    captureUris[f] = imgDataUri(join(CAPTURES_DIR, f));
  }

  const defaultDur = 28;
  const totalDur = V6_BEATS.reduce((sum, b) => sum + (durationsByBeat?.[b.id] || defaultDur), 0);
  let elapsed = 0;

  for (const beat of V6_BEATS) {
    const beatDur = durationsByBeat?.[beat.id] || defaultDur;
    let stepElapsed = 0;
    for (const step of beat.steps) {
      const stepClock = elapsed + stepElapsed;
      const frac = totalDur > 0 ? Math.min(1, stepClock / totalDur) : 0;
      const svg = buildFrameSvg(beat, step, {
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

  console.log(`Rendered all V6 progressive-reveal frames into ${FRAMES_DIR}`);
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v6.mjs")) {
  await renderAllV6Frames();
}
