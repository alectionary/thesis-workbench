#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V7_DIR = join(MEDIA_DIR, "v7");
const CAPTURES_DIR = join(V7_DIR, "captures");
const FRAMES_DIR = join(V7_DIR, "frames");
const ANIM_DIR = join(V7_DIR, "anim");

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

export const W = 1920;
export const H = 1080;
export const WIN_X = 48;
export const WIN_Y = 100;
export const CHROME_H = 34;
export const IMG_W = 1280;
export const IMG_H = 800;
export const IMG_Y = WIN_Y + CHROME_H;
export const SX = IMG_W / 1440;
export const SY = IMG_H / 900;

export const MISSION_STAGES = [
  { id: "install", label: "Install", firstShotId: "01-website-hero" },
  { id: "start", label: "Start Screen", firstShotId: "03-start-screen-drop" },
  { id: "chapters", label: "Chapters", firstShotId: "05-tab1-chapters" },
  { id: "tables", label: "Data & Tables", firstShotId: "07-tab2-tables" },
  { id: "builtin", label: "Built-In Checks", firstShotId: "10-tab3-check-our-work" },
  { id: "optional-ai", label: "Optional AI", firstShotId: "13-optional-ai-picker" },
  { id: "report", label: "Report & PDF", firstShotId: "16-tab4-report-certificate" },
];

export const V7_SHOTS = [
  {
    id: "01-website-hero",
    stageIndex: 0,
    title: "ThesisWorkbench.org — Built for Graduate Students",
    url: "https://thesisworkbench.org/",
    img: "01-website-hero.png",
    narration:
      "Checking every statistic, table, and model in a dissertation before you share it is stressful. Thesis Workbench brings those checks into one clean app on your laptop — free and open source, for Mac and Windows.",
    spots: [
      { ux: 326, uy: 174, uw: 788, uh: 396, color: "#38bdf8", label: "thesisworkbench.org", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "One App for Your Dissertation",
        body: "Verify chapters, tables, and statistics on your laptop — free and open source for Mac and Windows.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Built-In Checks + Optional AI",
        body: "Core checks run automatically right away, with optional one-click AI analysis whenever you want deeper review.",
      },
    ],
    endClick: { from: [820, 620], to: [490, 444], targetBox: [392, 422, 196, 44] },
  },
  {
    id: "02-website-install",
    stageIndex: 0,
    title: "One-Line Install for Mac & Windows",
    url: "https://thesisworkbench.org/#install",
    img: "01b-website-install.png",
    narration:
      "Visit thesisworkbench.org, pick Mac or Windows, and paste one install command once. It sets up a double-clickable desktop app automatically.",
    spots: [
      { ux: 302, uy: 260, uw: 836, uh: 326, color: "#22c55e", label: "Copy one line for Mac or Windows", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Paste Once",
        body: "Choose macOS or Windows, copy the one-line installer, and paste it once.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Double-Click to Launch",
        body: "Creates a desktop app automatically — no terminal commands needed afterward.",
      },
    ],
  },
  {
    id: "03-start-screen-drop",
    stageIndex: 1,
    title: "Start Screen: Drop Any Chapter or Paste a PDF Link",
    img: "02-start-screen.png",
    narration:
      "Open the app and you land on this clean Start Screen. Drop in any PDF, Word document, LaTeX file, or Markdown chapter — or paste a direct PDF link — to run automatic statistical, table, and sample-size checks right on your laptop.",
    spots: [
      { ux: 368, uy: 224, uw: 704, uh: 258, color: "#38bdf8", label: "Drop PDF, Word, LaTeX, or Markdown", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Drop a File or Link",
        body: "Drag in a dissertation straight from Finder or File Explorer, or paste a direct public PDF link.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Automatic Built-In Checks",
        body: "Scans reported statistics, table arithmetic, and sample sizes right on your laptop — no AI account needed.",
      },
    ],
  },
  {
    id: "04-start-screen-example",
    stageIndex: 1,
    title: "Explore the Built-In Example Dissertation",
    img: "02-start-screen.png",
    narration:
      "Want to see how it works before using your own files? Click Open on Explore an Example Dissertation to try a real psychometric study with nine factor models.",
    spots: [
      { ux: 368, uy: 526, uw: 704, uh: 94, color: "#22c55e", label: "", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Try a Real Example First",
        body: "Walk through a real psychometric dissertation with 9 factor models and embedded page crops before using your own draft.",
      },
    ],
    endClick: { from: [740, 420], to: [998, 574], targetBox: [964, 554, 68, 40] },
  },
  {
    id: "05-tab1-chapters",
    stageIndex: 2,
    title: "Tab 1: Chapters — Built-In Status (No AI Required)",
    img: "v6-03-tab1-clean.png",
    narration:
      "You start on Tab 1: Chapters. With no AI account needed, built-in checks scan every chapter and show what is verified, whether anything was flagged, and keep qualitative chapters openly visible so nothing is skipped. Let's click Preview on Chapter 3.",
    spots: [
      { ux: 166, uy: 144, uw: 1108, uh: 174, color: "#22c55e", label: "Built-in chapter status (no AI needed)", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Every Chapter Accounted For",
        body: "Quantitative chapters show Verified with 0 flags; the qualitative interview phase stays openly visible.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Preview Right in the App",
        body: "Click Preview on any chapter card to inspect text and printed statistics without leaving the screen.",
      },
    ],
    endClick: { from: [720, 460], to: [388, 282], targetBox: [354, 266, 68, 32] },
  },
  {
    id: "06-tab1-preview",
    stageIndex: 2,
    title: "Tab 1: Inline Chapter Preview",
    img: "v6-04-tab1-preview-clean.png",
    narration:
      "You can read the chapter text and every printed model fit statistic right inside the app without digging through folders. Next, let's switch to Tab 2: Data and Tables.",
    spots: [
      { ux: 220, uy: 500, uw: 990, uh: 290, color: "#38bdf8", label: "Printed model fit lines inside Chapter 3", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Read Source Numbers Directly",
        body: "Every printed chi-square, CFI, RMSEA, SRMR, and AIC is readable right inside the chapter preview.",
      },
    ],
    endClick: { from: [720, 480], to: [1206, 120], targetBox: [1192, 106, 28, 28] },
  },
  {
    id: "07-tab2-tables",
    stageIndex: 3,
    title: "Tab 2: Linked Tables & Outdated-Data Alerts",
    img: "v6-05-tab2-clean.png",
    narration:
      "Each table in your dissertation is linked to the data file behind it. If you re-run an analysis script and a file changes, its table immediately flags as needing an update. Let's preview the nine-model comparison table.",
    spots: [
      { ux: 166, uy: 176, uw: 1108, uh: 232, color: "#22c55e", label: "", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Catch Stale Tables Automatically",
        body: "Every table tracks its underlying CSV file so edited outputs never leave old numbers behind in your manuscript.",
      },
    ],
    endClick: { from: [680, 320], to: [1212, 238], targetBox: [1178, 222, 68, 32] },
  },
  {
    id: "08-tab2-csv-numbers",
    stageIndex: 3,
    title: "Tab 2: Side-by-Side 9-Model Comparison (Exact Numbers)",
    img: "v6-06-tab2-csv-clean.png",
    narration:
      "Without even opening Excel, you can compare all nine factor models side by side. Look at the highlighted degrees-of-freedom columns: all nine match identically. And on the refined model row, the printed S R M R of point zero five seven matches our refit at point zero five seven eight. Now let's preview the verification script underneath.",
    spots: [
      { ux: 364, uy: 344, uw: 148, uh: 330, color: "#38bdf8", label: "All 9 df match identically", labelPos: "top" },
      { ux: 222, uy: 572, uw: 996, uh: 36, color: "#22c55e", label: "", labelPos: "top" },
      { ux: 848, uy: 572, uw: 184, uh: 36, color: "#22c55e", label: "Refined SRMR: .057 vs .0578", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Exact Degrees of Freedom (9 / 9)",
        body: "DF_PUB and DF_OURS match on every single model row (536, 179, 311, 326, 327, 181, 178, 326, 326).",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Refined Row SRMR Match",
        body: "On the refined row, printed SRMR (.057) matches the refit (.0578) to within 0.0008.",
      },
    ],
    endClick: { from: [940, 590], to: [1206, 246], targetBox: [1192, 232, 28, 28] },
  },
  {
    id: "09-tab2-script",
    stageIndex: 3,
    title: "Tab 2: Inspect & Run Verification Scripts",
    img: "v6-07-tab2-script-clean.png",
    narration:
      "You can inspect every line of any verification script before clicking Run or checking that it gives identical results on repeat runs. Now let's open Tab 3: Issues and Triage.",
    spots: [
      { ux: 228, uy: 306, uw: 820, uh: 256, color: "#a855f7", label: "Readable verification code", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#a855f7",
        title: "Transparent, Runnable Scripts",
        body: "Inspect the exact code first, run it only when you choose, and confirm identical results across repeat runs.",
      },
    ],
    endClick: { from: [640, 420], to: [1206, 88], targetBox: [1192, 74, 28, 28] },
  },
  {
    id: "10-tab3-check-our-work",
    stageIndex: 4,
    title: "Tab 3: Check Our Own Work First (Mplus vs. R)",
    img: "v6-08-tab3-pre-ai.png",
    narration:
      "Before using any AI, built-in checks and refit scripts flag numeric mismatches — and always ask you to check your own work first before blaming the dissertation. Here, the original study ran Mplus on raw participant data, while the refit ran R on the printed correlation matrix. That software difference naturally shifts C F I and R M S E A even though all nine degrees of freedom match, so this card is marked Explained — not an error.",
    spots: [
      { ux: 574, uy: 276, uw: 258, uh: 36, color: "#22c55e", label: "", labelPos: "right" },
      { ux: 192, uy: 320, uw: 612, uh: 122, color: "#38bdf8", label: "", labelPos: "bottom" },
      { ux: 192, uy: 454, uw: 612, uh: 170, color: "#f59e0b", label: "", labelPos: "bottom-right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#f59e0b",
        title: "Check Our Work First",
        body: "Before calling a number an error, test whether a software or data difference explains the gap.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Mplus vs. R Matrix Refit",
        body: "Raw-data Mplus MLR vs. printed-matrix R ML naturally shifts CFI and RMSEA while all 9 dfs match — not an error in the thesis.",
      },
    ],
  },
  {
    id: "11-tab3-page130-crop",
    stageIndex: 4,
    title: "Tab 3: Original Page 130 Evidence Right Beside the Numbers",
    img: "v6-08-tab3-pre-ai.png",
    narration:
      "And right beside those numbers sits the actual cropped paragraph from page 130 of the dissertation, so you can click to zoom in and verify every printed digit with your own eyes.",
    spots: [
      { ux: 814, uy: 320, uw: 444, uh: 200, color: "#38bdf8", label: "Actual page 130 crop inside the app", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Verify Every Digit Visually",
        body: "Click any embedded dissertation crop to zoom full-screen and confirm the exact printed statistics yourself.",
      },
    ],
  },
  {
    id: "12-tab3-page131-builtin",
    stageIndex: 4,
    title: "Tab 3: Page 131 Flag — Needs Review",
    img: "v7-tab3-card2-pre-ai.png",
    narration:
      "Scroll down to the next card and you see a real open question. On page 131, the dissertation prints a negative 21.803 scaled chi-square difference on two degrees of freedom, even though the two models differ by only one degree of freedom — 179 minus 178. That stays clearly flagged as Needs review.",
    spots: [
      { ux: 820, uy: 92, uw: 204, uh: 34, color: "#ef4444", label: "", labelPos: "right" },
      { ux: 192, uy: 136, uw: 612, uh: 94, color: "#ef4444", label: "", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#ef4444",
        title: "Real Open Discrepancy on Page 131",
        body: "Printed chi2(2) = -21.803 does not match 179 - 178 = 1 df, so it stays flagged as Needs review.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Ready for Optional AI?",
        body: "Everything so far ran with built-in checks only. Next, click Run with AI in the top right if you want a deeper look.",
      },
    ],
    endClick: { from: [820, 260], to: [1372, 29], targetBox: [1324, 13, 96, 32] },
  },
  {
    id: "13-optional-ai-picker",
    stageIndex: 5,
    title: "Optional Step: One-Click Run with AI",
    img: "v6-09-ai-modal-clean.png",
    narration:
      "Everything you just saw runs automatically on your laptop with no AI required. If you want a second pair of eyes to read page screenshots, compare text against tables, or draft extra scripts, you can optionally click Run with AI. It detects AI assistants already on your computer — using your existing subscription — or lets you copy a prompt into any open AI chat and sync back automatically.",
    spots: [
      { ux: 462, uy: 232, uw: 516, uh: 436, color: "#38bdf8", label: "Optional local AI picker", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Uses Your Existing Subscription",
        body: "Auto-detects AI tools already installed on your computer — like Google Antigravity, Claude Code, or Codex.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Or Copy Prompt With Auto-Sync",
        body: "Prefer pasting into an open AI chat? Click Copy Prompt and the app updates automatically when the reply saves.",
      },
    ],
    endClick: { from: [680, 520], to: [910, 386], targetBox: [886, 370, 48, 32] },
  },
  {
    id: "14-optional-ai-results",
    stageIndex: 5,
    title: "Optional AI: Live Activity Feed & Summary Card",
    img: "06-ai-done-banner.png",
    narration:
      "If you choose to run AI, a live activity feed shows every step in plain English. When it finishes, a Latest AI Analysis summary appears right below your chapters, and one click jumps straight to what it found.",
    spots: [
      { ux: 160, uy: 72, uw: 1120, uh: 242, color: "#22c55e", label: "Live plain-English activity feed", labelPos: "bottom-right" },
      { ux: 160, uy: 574, uw: 1120, uh: 152, color: "#6366f1", label: "Latest AI Analysis appears after running", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Watch Every Step Live",
        body: "See plain-English progress as your AI reads chapters, checks screenshots, and updates your report.",
      },
      {
        stepNum: "2", accent: "#6366f1",
        title: "One-Click Jumps to Findings",
        body: "Click View Findings to inspect every new AI discovery right alongside your built-in checks.",
      },
    ],
    endClick: { from: [620, 440], to: [224, 294], targetBox: [174, 280, 100, 28] },
  },
  {
    id: "15-optional-ai-p131-catch",
    stageIndex: 5,
    title: "Optional AI Catch: Page 131 Prose Typo (Found by AI)",
    img: "11-tab3-p131-ai.png",
    narration:
      "New discoveries are clearly labeled Found by AI. Reading the page 131 screenshot, the AI caught a subtle typo in the text: right underneath the printed C F I of point nine four five, the paragraph writes model C F I point zero five four and criterion point zero five — visible immediately in the crop right beside it.",
    spots: [
      { ux: 874, uy: 120, uw: 196, uh: 34, color: "#6366f1", label: "Labeled: Found by AI", labelPos: "top" },
      { ux: 192, uy: 162, uw: 298, uh: 112, color: "#6366f1", label: "", labelPos: "bottom" },
      { ux: 814, uy: 166, uw: 444, uh: 306, color: "#38bdf8", label: "CFI = .945 right above .054 in crop", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#6366f1",
        title: "Caught Directly From Page 131",
        body: "Prose cites 'model CFI (.054)' and 'criterion for CFI (.05)' right below printed CFI = .945.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Confirm in Two Seconds",
        body: "Every AI finding is clearly labeled Found by AI and paired with the exact cropped paragraph.",
      },
    ],
  },
  {
    id: "16-tab4-report-certificate",
    stageIndex: 6,
    title: "Tab 4: Shareable Verification Report & Exports",
    img: "12-tab4-report.png",
    narration:
      "Finally, Tab 4 compiles everything you verified — chapters, linked tables, scripts, discrepancy notes, and whether optional AI was used — into one shareable Verification Report. Let's click Printable Certificate.",
    spots: [
      { ux: 588, uy: 60, uw: 690, uh: 46, color: "#22c55e", label: "One-click export formats", labelPos: "bottom-right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Ready to Share",
        body: "Copy text, download Markdown, export a Replication README, or open a Printable Certificate.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Transparent AI Disclosure",
        body: "Automatically records whether built-in checks only or optional AI analysis were used.",
      },
    ],
    endClick: { from: [860, 260], to: [734, 83], targetBox: [672, 69, 124, 28] },
  },
  {
    id: "17-printable-certificate",
    stageIndex: 6,
    title: "Printable Certificate & One-Click Return",
    img: "13-printable-certificate.png",
    narration:
      "That opens a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.",
    spots: [
      { ux: 226, uy: 24, uw: 224, uh: 44, color: "#38bdf8", label: "Back to Thesis Workbench", labelPos: "bottom" },
      { ux: 1070, uy: 24, uw: 144, uh: 44, color: "#22c55e", label: "Print / Save PDF", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Clean Printable PDF",
        body: "Click Print / Save PDF for a formatted summary — the top toolbar hides automatically when printed.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "One-Click Return",
        body: "Click Back to Thesis Workbench to jump straight back to your open project.",
      },
    ],
  },
  {
    id: "18-outro",
    stageIndex: 6,
    title: "Get Started at thesisworkbench.org",
    kind: "outro",
    narration:
      "Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.",
    spots: [],
    cards: [],
  },
];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function headerBar(stageLabel, title) {
  return `
  <rect x="0" y="0" width="${W}" height="80" fill="#091022" />
  <line x1="0" y1="80" x2="${W}" y2="80" stroke="#1e293b" stroke-width="1.5" />
  <rect x="44" y="20" width="40" height="40" rx="10" fill="#2563eb" />
  <text x="64" y="47" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">TW</text>
  <text x="100" y="36" font-size="13.5" font-weight="700" fill="#38bdf8">${esc(stageLabel)}</text>
  <text x="100" y="64" font-size="24" font-weight="800" fill="#f8fafc">${esc(title)}</text>
  <rect x="1508" y="22" width="368" height="36" rx="18" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <circle cx="1528" cy="40" r="4.5" fill="#22c55e" />
  <text x="1542" y="45" font-size="14.5" font-weight="600" fill="#e2e8f0">thesisworkbench.org · Free · Mac &amp; Windows</text>`;
}

function calloutBox({ x, y, w, title, body, accent = "#38bdf8", stepNum = "" }) {
  const lines = wrapLines(body, Math.floor((w - 44) / 10.2));
  const h = 58 + lines.length * 26;
  return {
    h,
    svg: `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#0b1326" fill-opacity="0.96" stroke="${accent}" stroke-width="2.5" />
      ${stepNum ? `<rect x="${x + 16}" y="${y + 14}" width="32" height="28" rx="8" fill="${accent}" />
        <text x="${x + 32}" y="${y + 33}" text-anchor="middle" font-size="16" font-weight="800" fill="#04101f">${esc(stepNum)}</text>` : ""}
      <text x="${x + (stepNum ? 60 : 20)}" y="${y + 34}" font-size="19" font-weight="800" fill="#ffffff">${esc(title)}</text>
      ${lines.map((l, i) => `<text x="${x + 20}" y="${y + 66 + i * 26}" font-size="16.5" fill="#cbd5e1">${esc(l)}</text>`).join("\n")}
    </g>`,
  };
}

function edgeToEdgeTimelineBase({ activeStageIndex, stagePositions }) {
  // Full edge-to-edge track x = 0..1920 so QuickTime scrubber matches 1-to-1!
  // The animated glowing blue fill bar is overlaid smoothly at 30 fps by FFmpeg at y = 986..994.
  const barY = 972;
  const trackY = 990;

  const ticks = stagePositions.map((st, idx) => {
    const x = Math.max(0, Math.min(W, st.x));
    const labelX = Math.max(66, Math.min(W - 66, x));
    const active = idx === activeStageIndex;
    const done = idx < activeStageIndex;
    const textFill = active ? "#ffffff" : done ? "#bae6fd" : "#94a3b8";
    const tickFill = active ? "#38bdf8" : done ? "#38bdf8" : "#475569";
    return `
      <rect x="${Math.max(0, x - 1.5).toFixed(1)}" y="${trackY - 7}" width="3" height="22" rx="1.5" fill="${tickFill}" />
      <text x="${labelX.toFixed(1)}" y="${trackY + 42}" text-anchor="middle" font-size="14" font-weight="${active ? 800 : 600}" fill="${textFill}">${esc(st.label)}</text>`;
  }).join("\n");

  return `
  <rect x="0" y="${barY}" width="${W}" height="${H - barY}" fill="#070d1a" />
  <line x1="0" y1="${barY}" x2="${W}" y2="${barY}" stroke="#1e293b" stroke-width="1.5" />
  <rect x="0" y="${trackY - 4}" width="${W}" height="8" fill="#1e293b" />
  ${ticks}`;
}

function renderSpotlight(sp) {
  const x = WIN_X + sp.ux * SX;
  const y = IMG_Y + sp.uy * SY;
  const w = sp.uw * SX;
  const h = sp.uh * SY;
  const label = sp.label || "";
  const pillW = Math.max(132, label.length * 8.6 + 26);
  let lx = x;
  let ly = Math.max(IMG_Y + 6, y - 32);
  const pos = sp.labelPos || "top";
  if (pos === "top-center") {
    lx = x + (w - pillW) / 2;
  } else if (pos === "top-right") {
    lx = x + w - pillW;
  } else if (pos === "bottom") {
    ly = Math.min(IMG_Y + IMG_H - 34, y + h + 5);
  } else if (pos === "bottom-center") {
    lx = x + (w - pillW) / 2;
    ly = Math.min(IMG_Y + IMG_H - 34, y + h + 5);
  } else if (pos === "bottom-right") {
    lx = x + w - pillW;
    ly = Math.min(IMG_Y + IMG_H - 34, y + h + 5);
  } else if (pos === "right") {
    lx = x + w + 8;
    ly = y + (h - 28) / 2;
  }
  lx = Math.max(WIN_X + 6, Math.min(WIN_X + IMG_W - pillW - 6, lx));

  return `
  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="10" fill="${sp.color}" fill-opacity="0.10" stroke="${sp.color}" stroke-width="3.8" />
  ${label ? `<rect x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" width="${pillW.toFixed(1)}" height="28" rx="7" fill="${sp.color}" />
    <text x="${(lx + 13).toFixed(1)}" y="${(ly + 19).toFixed(1)}" font-size="14" font-weight="700" fill="#04101f">${esc(label)}</text>` : ""}`;
}

function renderCursorOverlay({ ux, uy, hoverBox = null, clickProgress = 0 }) {
  const cx = WIN_X + ux * SX;
  const cy = IMG_Y + uy * SY;
  const scale = clickProgress > 0 && clickProgress < 0.5 ? 0.90 : 1.0;

  let hoverSvg = "";
  if (hoverBox) {
    const [bx, by, bw, bh] = hoverBox;
    hoverSvg = `<rect x="${(WIN_X + bx * SX).toFixed(1)}" y="${(IMG_Y + by * SY).toFixed(1)}" width="${(bw * SX).toFixed(1)}" height="${(bh * SY).toFixed(1)}" rx="8" fill="#38bdf8" fill-opacity="0.18" stroke="#38bdf8" stroke-width="3" />`;
  }

  let rippleSvg = "";
  if (clickProgress > 0) {
    const r = 8 + clickProgress * 30;
    const opacity = Math.max(0, 0.85 * (1 - clickProgress));
    rippleSvg = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="3.5" opacity="${opacity.toFixed(2)}" />`;
  }

  // Crisp macOS-style vector pointer arrow with drop shadow
  return `
  ${hoverSvg}
  ${rippleSvg}
  <g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) scale(${scale})">
    <path d="M 0,0 L 0,28 L 7.2,21.5 L 12.6,33 L 16.8,31 L 11.4,19.5 L 21,19.5 Z" fill="#0f172a" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />
  </g>`;
}

function renderCaptureScene(shot, captureUris, cursorState = null) {
  const uri = captureUris[shot.img];
  const barLabel = shot.url || "Thesis Workbench — Desktop App";
  const overlays = (shot.spots || []).map(renderSpotlight).join("\n");

  let sideY = 122;
  const sideCards = (shot.cards || []).map((c) => {
    const built = calloutBox({ x: 1356, y: sideY, w: 520, ...c });
    sideY += built.h + 24;
    return built.svg;
  }).join("\n");

  const cursorSvg = cursorState ? renderCursorOverlay(cursorState) : "";

  return `
  <g>
    <rect x="${WIN_X}" y="${WIN_Y}" width="${IMG_W}" height="${CHROME_H + IMG_H}" rx="14" fill="#0f172a" stroke="#334155" stroke-width="2" />
    <rect x="${WIN_X}" y="${WIN_Y}" width="${IMG_W}" height="${CHROME_H}" rx="14" fill="#1e293b" />
    <rect x="${WIN_X}" y="${WIN_Y + 18}" width="${IMG_W}" height="16" fill="#1e293b" />
    <circle cx="${WIN_X + 22}" cy="${WIN_Y + 17}" r="6" fill="#ef4444" />
    <circle cx="${WIN_X + 42}" cy="${WIN_Y + 17}" r="6" fill="#f59e0b" />
    <circle cx="${WIN_X + 62}" cy="${WIN_Y + 17}" r="6" fill="#22c55e" />
    <rect x="${WIN_X + 360}" y="${WIN_Y + 6}" width="560" height="22" rx="11" fill="#0f172a" />
    <text x="${WIN_X + 640}" y="${WIN_Y + 21}" text-anchor="middle" font-size="13" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">${esc(barLabel)}</text>
    <image href="${uri}" x="${WIN_X}" y="${IMG_Y}" width="${IMG_W}" height="${IMG_H}" preserveAspectRatio="xMidYMid meet" />
  </g>
  ${overlays}
  ${cursorSvg}
  ${sideCards}`;
}

function renderOutroScene() {
  return `
  <rect x="76" y="132" width="1768" height="352" rx="18" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <text x="116" y="182" font-size="17" font-weight="800" fill="#38bdf8">Start at thesisworkbench.org — One line to install (Mac &amp; Windows)</text>
  <text x="116" y="236" font-size="18" font-weight="700" fill="#bae6fd">macOS (Terminal):</text>
  <text x="116" y="272" font-size="22" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash</text>
  <text x="116" y="334" font-size="18" font-weight="700" fill="#bbf7d0">Windows 10 / 11 (PowerShell):</text>
  <text x="116" y="370" font-size="22" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex</text>
  <text x="116" y="438" font-size="20" font-weight="700" fill="#ffffff">Double-click Thesis Workbench → drop your dissertation or click Explore an Example Dissertation.</text>

  <rect x="76" y="524" width="864" height="332" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2" />
  <text x="112" y="576" font-size="15" font-weight="700" fill="#4ade80">Free &amp; Open Source · Built for Graduate Students</text>
  <text x="112" y="632" font-size="32" font-weight="800" fill="#ffffff">thesisworkbench.org</text>
  <text x="112" y="676" font-size="20" font-weight="600" fill="#bae6fd">github.com/alectionary/thesis-workbench</text>
  <text x="112" y="732" font-size="18.5" fill="#cbd5e1">• Automatic statistical, table &amp; sample-size checks (no AI required)</text>
  <text x="112" y="768" font-size="18.5" fill="#cbd5e1">• Optional one-click AI checks with Gemini, Claude, or Codex</text>
  <text x="112" y="804" font-size="18.5" fill="#86efac">• Shareable Verification Report &amp; Printable Certificate</text>

  <rect x="976" y="524" width="868" height="332" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="1012" y="576" font-size="15" font-weight="700" fill="#c084fc">Verify in Minutes</text>
  <text x="1012" y="630" font-size="23" font-weight="800" fill="#ffffff">Check your own dissertation chapters —</text>
  <text x="1012" y="664" font-size="23" font-weight="800" fill="#ffffff">or explore the built-in example:</text>
  <text x="1012" y="722" font-size="18.5" fill="#cbd5e1">1. Drop a PDF, Word, LaTeX, or Markdown file</text>
  <text x="1012" y="760" font-size="18.5" fill="#cbd5e1">2. Review built-in checks (and optionally click Run with AI)</text>
  <text x="1012" y="798" font-size="18.5" fill="#cbd5e1">3. Export your Verification Report or Printable PDF</text>`;
}

function buildShotSvg(shot, { captureUris, stagePositions, cursorState = null }) {
  const stageLabel = `Stage ${shot.stageIndex + 1} of ${MISSION_STAGES.length} · ${MISSION_STAGES[shot.stageIndex].label}`;
  const body = shot.kind === "outro"
    ? renderOutroScene()
    : renderCaptureScene(shot, captureUris, cursorState);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;">
  <rect width="${W}" height="${H}" fill="#050a16" />
  ${headerBar(stageLabel, shot.title)}
  ${body}
  ${edgeToEdgeTimelineBase({ activeStageIndex: shot.stageIndex, stagePositions })}
</svg>`;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const CURSOR_ANIM_FPS = 30;
export const CURSOR_GLIDE_FRAMES = 20; // 0.67s smooth glide
export const CURSOR_HOVER_FRAMES = 4;  // 0.13s hover pause
export const CURSOR_CLICK_FRAMES = 8;  // 0.27s click press + ripple
export const CURSOR_TOTAL_FRAMES = CURSOR_GLIDE_FRAMES + CURSOR_HOVER_FRAMES + CURSOR_CLICK_FRAMES; // 32 frames = 1.07s

export async function renderAllV7Frames(durationsByShot = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });
  mkdirSync(ANIM_DIR, { recursive: true });

  const captureFiles = [...new Set(V7_SHOTS.filter((s) => s.img).map((s) => s.img))];
  const captureUris = {};
  for (const f of captureFiles) {
    captureUris[f] = imgDataUri(join(CAPTURES_DIR, f));
  }

  // Compute exact proportional stage marker x-positions across 0..1920!
  const defaultDur = 12;
  const starts = {};
  let cursor = 0;
  for (const shot of V7_SHOTS) {
    starts[shot.id] = cursor;
    cursor += durationsByShot?.[shot.id] || defaultDur;
  }
  const totalDur = Math.max(1, cursor);

  const stagePositions = MISSION_STAGES.map((st) => {
    const startSec = starts[st.firstShotId] ?? 0;
    return {
      ...st,
      startSec,
      x: (startSec / totalDur) * W,
    };
  });

  // Render static base frame for each shot + 32-frame 30fps animated cursor sequence when endClick is set
  for (const shot of V7_SHOTS) {
    const baseSvg = buildShotSvg(shot, { captureUris, stagePositions, cursorState: null });
    writeFileSync(join(FRAMES_DIR, `${shot.id}.svg`), baseSvg, "utf8");
    await sharpMod(Buffer.from(baseSvg)).resize(W, H).png({ compressionLevel: 6 }).toFile(join(FRAMES_DIR, `${shot.id}.png`));

    if (shot.endClick) {
      const shotAnimDir = join(ANIM_DIR, shot.id);
      mkdirSync(shotAnimDir, { recursive: true });
      const { from: [x0, y0], to: [x1, y1], targetBox } = shot.endClick;

      const jobs = [];
      for (let f = 0; f < CURSOR_TOTAL_FRAMES; f++) {
        let ux = x1;
        let uy = y1;
        let hoverBox = null;
        let clickProgress = 0;

        if (f < CURSOR_GLIDE_FRAMES) {
          const p = easeInOutCubic(f / (CURSOR_GLIDE_FRAMES - 1));
          ux = x0 + (x1 - x0) * p;
          uy = y0 + (y1 - y0) * p;
          if (p > 0.85) hoverBox = targetBox;
        } else if (f < CURSOR_GLIDE_FRAMES + CURSOR_HOVER_FRAMES) {
          hoverBox = targetBox;
        } else {
          hoverBox = targetBox;
          clickProgress = (f - CURSOR_GLIDE_FRAMES - CURSOR_HOVER_FRAMES + 1) / CURSOR_CLICK_FRAMES;
        }

        const svg = buildShotSvg(shot, {
          captureUris,
          stagePositions,
          cursorState: { ux, uy, hoverBox, clickProgress },
        });
        const outPng = join(shotAnimDir, `f-${String(f).padStart(3, "0")}.png`);
        jobs.push(sharpMod(Buffer.from(svg)).resize(W, H).png({ compressionLevel: 4 }).toFile(outPng));
      }
      // Process in parallel batches of 8 for blazing speed
      for (let i = 0; i < jobs.length; i += 8) {
        await Promise.all(jobs.slice(i, i + 8));
      }
    }
  }

  console.log(`Rendered all ${V7_SHOTS.length} V7 base frames + animated cursor sequences into ${V7_DIR}`);
  return { totalDur, stagePositions, starts };
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v7.mjs")) {
  await renderAllV7Frames();
}
