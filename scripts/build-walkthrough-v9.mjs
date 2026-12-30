#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "okusipe-2026-video");
const V9_DIR = join(MEDIA_DIR, "v9");
const CAPTURES_DIR = join(V9_DIR, "captures");
const FRAMES_DIR = join(V9_DIR, "frames");
const ANIM_DIR = join(V9_DIR, "anim");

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

// High-legibility 1080p layout: wide browser canvas (1480x846) + compact high-contrast side rail (384px)
export const W = 1920;
export const H = 1080;
export const SRC_W = 1440;
export const SRC_H = 900;
export const WIN_X = 20;
export const WIN_Y = 86;
export const CHROME_H = 28;
export const IMG_W = 1480;
export const IMG_H = 846;
export const IMG_Y = WIN_Y + CHROME_H; // 114..960 (12px above y=972 timeline)
export const RAIL_X = 1516;
export const RAIL_W = 384; // 1516..1900 (20px right margin)
export const ASPECT = IMG_W / IMG_H; // ~1.7494

export const MISSION_STAGES = [
  { id: "author-review", label: "Author Review", firstShotId: "01-author-review-landing" },
  { id: "local-app", label: "Local App", firstShotId: "04-start-screen-drop" },
  { id: "chapters", label: "Chapters", firstShotId: "06-tab1-chapters" },
  { id: "tables", label: "Data & Tables", firstShotId: "08-tab2-tables" },
  { id: "builtin", label: "Built-In Checks", firstShotId: "11-tab3-check-our-work" },
  { id: "optional-ai", label: "Optional AI", firstShotId: "14-optional-ai-picker" },
  { id: "report", label: "Report & PDF", firstShotId: "17-tab4-report-certificate" },
];

function resolveCrop(crop) {
  const cw = Math.min(SRC_W, Math.max(320, crop?.cw ?? SRC_W));
  const ch = Math.min(SRC_H, cw / ASPECT);
  const actualCw = ch * ASPECT;
  const cx = Math.max(0, Math.min(SRC_W - actualCw, crop?.cx ?? (SRC_W - actualCw) / 2));
  const cy = Math.max(0, Math.min(SRC_H - ch, crop?.cy ?? 0));
  return { cx, cy, cw: actualCw, ch, scale: IMG_W / actualCw };
}

export const V9_SHOTS = [
  {
    id: "01-author-review-landing",
    stageIndex: 0,
    title: "PubBug Author Review — Private Pre-Submission Self-Review",
    url: "https://pubbug.org/author-review",
    img: "01-author-review-landing.png",
    crop: { cx: 120, cy: 100, cw: 1200 },
    narration:
      "Checking every statistic, table, and script in a draft before you share it is stressful. On PubBug's Author Review page, you can run a private self-review right in your browser — with no account and no published DOI needed. Drop a single manuscript for a quick check, or click Dissertation workspace to check your full project.",
    spots: [
      { ux: 186, uy: 482, uw: 390, uh: 126, color: "#38bdf8", label: "", labelPos: "top" },
      { ux: 186, uy: 684, uw: 182, uh: 58, color: "#22c55e", label: "Open full workspace", labelPos: "right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Private Self-Review in Browser",
        body: "Check a Word file, PDF, LaTeX, or Markdown draft right on your device — no login and no DOI required.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Expand for Full Dissertations",
        body: "Click Dissertation workspace to check chapters, scripts, and linked tables without leaving the page.",
      },
    ],
    endClick: { from: [540, 560], to: [275, 714], targetBox: [196, 690, 159, 48] },
  },
  {
    id: "02-author-review-workspace-top",
    stageIndex: 0,
    title: "Browser Dissertation Workspace — Script Portability Preflight",
    url: "https://pubbug.org/author-review",
    img: "02-author-review-workspace-top.png",
    crop: { cx: 50, cy: 84, cw: 1380 },
    narration:
      "The Dissertation workspace opens right on the page and keeps your unpublished draft in your browser. Leave the DOI blank for private work. Drop in your chapters, analysis scripts, and tables, and the built-in portability check immediately catches brittle code — like hardcoded file paths and unseeded random numbers — with plain-English fixes.",
    spots: [
      { ux: 718, uy: 382, uw: 510, uh: 104, color: "#38bdf8", label: "Private draft mode (DOI optional)", labelPos: "top-right" },
      { ux: 214, uy: 602, uw: 1012, uh: 254, color: "#ef4444", label: "", labelPos: "top-right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "No DOI Required",
        body: "Defaults to private Author draft mode in browser storage so work in progress stays unpublished.",
      },
      {
        stepNum: "2", accent: "#ef4444",
        title: "7-Rule Script Preflight",
        body: "Instantly flags hardcoded paths and unseeded random calls with concrete, plain-English fixes.",
      },
    ],
    endClick: { from: [650, 420], to: [1036, 260], targetBox: [918, 236, 236, 48] },
  },
  {
    id: "03-author-review-workspace-bottom",
    stageIndex: 0,
    title: "Browser Workspace — Freshness, Discrepancies & Local Exports",
    url: "https://pubbug.org/author-review",
    img: "03-author-review-workspace-bottom.png",
    crop: { cx: 55, cy: 76, cw: 1370 },
    narration:
      "Right below, you can pin output tables to catch stale numbers, log discrepancies by checking your own code first, download committee reports, or optionally screen only your cited references without uploading draft text. And for full multi-hundred-page dissertation PDFs, you can launch the matching desktop app right on your laptop.",
    spots: [
      { ux: 214, uy: 106, uw: 1012, uh: 88, color: "#22c55e", label: "Pinned output stays in sync", labelPos: "top-right" },
      { ux: 214, uy: 532, uw: 1012, uh: 56, color: "#22c55e", label: "Check your own code first (H1 + H2)", labelPos: "top-right" },
      { ux: 214, uy: 608, uw: 940, uh: 232, color: "#38bdf8", label: "", labelPos: "bottom-right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Pin Tables & Log Checks",
        body: "Track when output tables go stale and document why a reported number differs from your script.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Export Locally or Scale Up",
        body: "Download Committee, CODECHECK, and Replication files — or open the local desktop app for large PDFs.",
      },
    ],
  },
  {
    id: "04-start-screen-drop",
    stageIndex: 1,
    title: "Local Desktop App: Drop a Chapter or Paste a PDF Link / DOI",
    url: "PubBug Dissertation Workspace — Local App",
    img: "04-start-screen-updated.png",
    crop: { cx: 195, cy: 72, cw: 1050 },
    narration:
      "Open the local app and you land on this clean Start Screen. Drop in any PDF, Word document, LaTeX file, or Markdown chapter — or paste a direct PDF link or published DOI — to run automatic statistical, table, and sample-size checks right on your laptop.",
    spots: [
      { ux: 376, uy: 220, uw: 688, uh: 260, color: "#38bdf8", label: "", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Drop a File, Link, or DOI",
        body: "Drag in a dissertation from Finder or File Explorer, or paste a public PDF link or published DOI.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "Automatic Built-In Checks",
        body: "Scans reported statistics, table arithmetic, and sample sizes right on your laptop — no AI account needed.",
      },
    ],
  },
  {
    id: "05-start-screen-example",
    stageIndex: 1,
    title: "Explore the Built-In Example Dissertation (Okusipe 2026)",
    url: "PubBug Dissertation Workspace — Local App",
    img: "04-start-screen-updated.png",
    crop: { cx: 195, cy: 72, cw: 1050 },
    narration:
      "Want to see how it works before using your own files? Click Open on Explore an Example Dissertation to try a real 2026 climate policy study with reversed ANOVA and correlation findings.",
    spots: [
      { ux: 376, uy: 523, uw: 688, uh: 86, color: "#22c55e", label: "", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Try a Real 2026 Case Study",
        body: "Walk through Okusipe (2026) — a UK universities biodiversity study with reversed ANOVA conclusions and embedded page crops.",
      },
    ],
    endClick: { from: [740, 420], to: [1018, 566], targetBox: [984, 548, 68, 36] },
  },
  {
    id: "06-tab1-chapters",
    stageIndex: 2,
    title: "Tab 1: Chapters — Built-In Status (No AI Required)",
    url: "PubBug Dissertation Workspace — Local App",
    img: "03-tab1-clean.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "You start on Tab 1: Chapters. With no AI account needed, built-in checks scan every chapter, immediately flag eight statistical issues in Chapter 4, and keep the qualitative interview section openly visible so nothing is skipped. Let's click Preview on Chapter 4.",
    spots: [
      { ux: 168, uy: 140, uw: 1104, uh: 178, color: "#22c55e", label: "Built-in chapter status (8 automatic flags in Ch. 4)", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Every Chapter Accounted For",
        body: "Chapter 4 immediately flags 8 statistical issues automatically; the qualitative interview section stays openly visible.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Preview Right in the App",
        body: "Click Preview on any chapter card to inspect text and printed statistics without leaving the screen.",
      },
    ],
    endClick: { from: [720, 460], to: [391, 282], targetBox: [358, 269, 67, 26] },
  },
  {
    id: "07-tab1-preview",
    stageIndex: 2,
    title: "Tab 1: Inline Chapter Preview",
    url: "PubBug Dissertation Workspace — Local App",
    img: "04-tab1-preview-clean.png",
    crop: { cx: 140, cy: 48, cw: 1160 },
    narration:
      "You can read the chapter text and every printed statistical result right inside the app without digging through folders. Next, let's switch to Tab 2: Data and Tables.",
    spots: [
      { ux: 222, uy: 255, uw: 970, uh: 422, color: "#38bdf8", label: "", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Read Source Numbers Directly",
        body: "Every printed F-statistic, correlation, p-value, and Appendix note is readable right inside the chapter preview.",
      },
    ],
    endClick: { from: [720, 460], to: [1207, 91], targetBox: [1195, 79, 25, 24] },
  },
  {
    id: "08-tab2-tables",
    stageIndex: 3,
    title: "Tab 2: Linked Tables & Outdated-Data Alerts",
    url: "PubBug Dissertation Workspace — Local App",
    img: "05-tab2-clean.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "Each table in your dissertation is linked to the data file behind it. If you re-run an analysis script and a file changes, its table immediately flags as needing an update. Let's preview the ANOVA verification table.",
    spots: [
      { ux: 168, uy: 175, uw: 1104, uh: 235, color: "#22c55e", label: "", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Catch Stale Tables Automatically",
        body: "Every verification table tracks its CSV output so edited scripts never leave stale numbers behind.",
      },
    ],
    endClick: { from: [680, 320], to: [1218, 241], targetBox: [1185, 228, 67, 26] },
  },
  {
    id: "09-tab2-csv-numbers",
    stageIndex: 3,
    title: "Tab 2: Side-by-Side ANOVA Verification Table",
    url: "PubBug Dissertation Workspace — Local App",
    img: "06-tab2-csv-clean.png",
    crop: { cx: 170, cy: 148, cw: 1100 },
    narration:
      "Without even opening Excel, you can compare printed results against exact recomputed values side by side. Look at the highlighted rows: on page 206, an F of 19.92 is reported as p greater than 0.05 and not significant, when the exact p-value is 2.73 times ten to the minus five. And on page 171, p equals 0.0452 was rounded to 0.05 and called not significant. Now let's preview the verification script underneath.",
    spots: [
      { ux: 218, uy: 453, uw: 1002, uh: 35, color: "#ef4444", label: "", labelPos: "top" },
      { ux: 218, uy: 487, uw: 1002, uh: 35, color: "#f59e0b", label: "", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#ef4444",
        title: "Page 206 Conclusion Reversed",
        body: "F(2, 18) = 19.92 is called not significant (p > 0.05), when exact p = 2.73e-05 (p < 0.001).",
      },
      {
        stepNum: "2", accent: "#f59e0b",
        title: "Page 171 Rounding Reversal",
        body: "Exact p = 0.0452 (< 0.05) was rounded to 0.05 and interpreted as no significant difference.",
      },
    ],
    endClick: { from: [940, 500], to: [1207, 365], targetBox: [1195, 353, 25, 24] },
  },
  {
    id: "10-tab2-script",
    stageIndex: 3,
    title: "Tab 2: Inspect & Run Verification Scripts",
    url: "PubBug Dissertation Workspace — Local App",
    img: "07-tab2-script-clean.png",
    crop: { cx: 145, cy: 48, cw: 1150 },
    narration:
      "You can inspect every line of any verification script before clicking Run or checking that it gives identical results on repeat runs. Now let's open Tab 3: Issues and Triage.",
    spots: [
      { ux: 222, uy: 158, uw: 960, uh: 484, color: "#a855f7", label: "Readable, repeatable verification code", labelPos: "top" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#a855f7",
        title: "Transparent, Runnable Scripts",
        body: "Inspect the exact code first, run it only when you choose, and confirm identical results across repeat runs.",
      },
    ],
    endClick: { from: [640, 420], to: [1207, 91], targetBox: [1195, 79, 25, 24] },
  },
  {
    id: "11-tab3-check-our-work",
    stageIndex: 4,
    title: "Tab 3: Check Our Own Work First (One-Tailed t-Test)",
    url: "PubBug Dissertation Workspace — Local App",
    img: "08-tab3-pre-ai.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "Before using any AI, built-in checks flag numeric mismatches — and always ask you to check your own work first before blaming the dissertation. Here, a default two-tailed check flags t equals minus 1.88 with p less than 0.05. Reading the text shows the author explicitly specified a one-tailed t-test, where the one-tailed p is 0.0448, so this card is marked Explained — not an error.",
    spots: [
      { ux: 686, uy: 90, uw: 164, uh: 29, color: "#22c55e", label: "", labelPos: "right" },
      { ux: 190, uy: 172, uw: 612, uh: 82, color: "#38bdf8", label: "", labelPos: "bottom" },
      { ux: 190, uy: 260, uw: 612, uh: 126, color: "#f59e0b", label: "", labelPos: "bottom-right" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#f59e0b",
        title: "Check Our Work First",
        body: "Before calling a number an error, test whether a one-tailed specification or rounding explains the flag.",
      },
      {
        stepNum: "2", accent: "#22c55e",
        title: "One-Tailed Spec Confirmed",
        body: "Page 195 explicitly specifies a one-tailed t-test (p = 0.0448 < 0.05), so it is marked Explained — not an error.",
      },
    ],
  },
  {
    id: "12-tab3-page195-crop",
    stageIndex: 4,
    title: "Tab 3: Original Page 195 Evidence Right Beside the Numbers",
    url: "PubBug Dissertation Workspace — Local App",
    img: "08-tab3-pre-ai.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "And right beside those numbers sits the actual cropped paragraph from page 195 of the dissertation, so you can click to zoom in and verify the exact wording with your own eyes.",
    spots: [
      { ux: 814, uy: 172, uw: 438, uh: 156, color: "#38bdf8", label: "Actual page 195 crop inside the app", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#38bdf8",
        title: "Verify Every Word Visually",
        body: "Click any embedded dissertation crop to zoom full-screen and confirm the exact printed wording yourself.",
      },
    ],
  },
  {
    id: "13-tab3-page206-builtin",
    stageIndex: 4,
    title: "Tab 3: Page 206 Reversed ANOVA — Needs Review",
    url: "PubBug Dissertation Workspace — Local App",
    img: "09-tab3-card2-pre-ai.png",
    crop: { cx: 14, cy: 0, cw: 1412 },
    narration:
      "Scroll down to the next card and you see a real conclusion reversal. On page 206, the dissertation reports F of 2 and 18 equals 19.92 with p greater than 0.05 and calls it not statistically significant, even though the exact p-value is 2.73 times ten to the minus five. That stays clearly flagged as Needs review.",
    spots: [
      { ux: 897, uy: 90, uw: 104, uh: 29, color: "#ef4444", label: "", labelPos: "right" },
      { ux: 190, uy: 172, uw: 612, uh: 100, color: "#ef4444", label: "", labelPos: "bottom" },
      { ux: 814, uy: 172, uw: 438, uh: 318, color: "#38bdf8", label: "Page 206 crop: F(2, 18) = [19.92], p > 0.05", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#ef4444",
        title: "Conclusion Reversed on Page 206",
        body: "F(2, 18) = 19.92 is printed as p > 0.05 (not significant) despite Appendix 4.20's P-value = 2.73E-05.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Ready for Optional AI?",
        body: "Everything so far ran with built-in checks only. Next, click Run with AI in the top right for a deeper look.",
      },
    ],
    endClick: { from: [820, 260], to: [1373, 28], targetBox: [1330, 16, 86, 24] },
  },
  {
    id: "14-optional-ai-picker",
    stageIndex: 5,
    title: "Optional Step: One-Click Run with AI",
    url: "PubBug Dissertation Workspace — Local App",
    img: "10-ai-modal-clean.png",
    crop: { cx: 145, cy: 112, cw: 1150 },
    narration:
      "Everything you just saw runs automatically on your laptop with no AI required. If you want a second pair of eyes to read page screenshots, compare text against tables, or draft extra scripts, you can optionally click Run with AI. It detects AI assistants already on your computer — using your existing subscription — or lets you copy a prompt into any AI chat window and sync back automatically.",
    spots: [
      { ux: 466, uy: 142, uw: 508, uh: 616, color: "#38bdf8", label: "", labelPos: "top" },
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
        body: "Prefer pasting into your own AI chat window? Click Copy Prompt and the app updates automatically when the reply saves.",
      },
    ],
    endClick: { from: [680, 490], to: [911, 396], targetBox: [888, 381, 46, 29] },
  },
  {
    id: "15-optional-ai-results",
    stageIndex: 5,
    title: "Optional AI: Live Activity Feed & Summary Card",
    url: "PubBug Dissertation Workspace — Local App",
    img: "11-ai-done-banner.png",
    crop: { cx: 70, cy: 54, cw: 1300 },
    narration:
      "If you choose to run AI, a live activity feed shows every step in plain English. When it finishes, a Latest AI Analysis summary appears right below your chapters, and one click jumps straight to what it found.",
    spots: [
      { ux: 170, uy: 68, uw: 1100, uh: 265, color: "#22c55e", label: "", labelPos: "bottom-right" },
      { ux: 170, uy: 588, uw: 1100, uh: 158, color: "#6366f1", label: "Latest AI Analysis appears after running", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#22c55e",
        title: "Watch Every Step Live",
        body: "See plain-English progress as your AI reads chapters, checks Excel screenshots, and updates your report.",
      },
      {
        stepNum: "2", accent: "#6366f1",
        title: "One-Click Jumps to Findings",
        body: "Click View Findings to inspect every new AI discovery right alongside your built-in checks.",
      },
    ],
    endClick: { from: [620, 440], to: [242, 304], targetBox: [191, 291, 102, 26] },
  },
  {
    id: "16-optional-ai-app410-catch",
    stageIndex: 5,
    title: "Optional AI Catch: Appendix 4.10 Excel Total-Row Bug (Found by AI)",
    url: "PubBug Dissertation Workspace — Local App",
    img: "12-tab3-app410-ai.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "New discoveries are clearly labeled Found by AI. Reading the Appendix 4.10 Excel screenshot, the AI caught a hidden spreadsheet bug: the paired t-test uses ten observations, while the ANOVA directly underneath accidentally included the Total row as an eleventh data point, inflating variance fiftyfold and collapsing F from 2.27 down to 0.1075.",
    spots: [
      { ux: 869, uy: 90, uw: 94, uh: 29, color: "#6366f1", label: "Labeled: Found by AI", labelPos: "top" },
      { ux: 190, uy: 172, uw: 612, uh: 118, color: "#6366f1", label: "", labelPos: "bottom" },
      { ux: 814, uy: 172, uw: 438, uh: 318, color: "#38bdf8", label: "App. 4.10: Obs = 10 vs Count = 11 (Total row)", labelPos: "bottom" },
    ],
    cards: [
      {
        stepNum: "1", accent: "#6366f1",
        title: "Caught From Appendix 4.10",
        body: "Excel ANOVA dragged the Total row (89, 110) in as an 11th item, inflating variance ~50x and collapsing F from 2.27 to 0.1075.",
      },
      {
        stepNum: "2", accent: "#38bdf8",
        title: "Confirm in Two Seconds",
        body: "Every AI finding is clearly labeled Found by AI and paired with the exact cropped Appendix table.",
      },
    ],
  },
  {
    id: "17-tab4-report-certificate",
    stageIndex: 6,
    title: "Tab 4: Shareable Verification Report & Exports",
    url: "PubBug Dissertation Workspace — Local App",
    img: "13-tab4-report.png",
    crop: { cx: 145, cy: 52, cw: 1150 },
    narration:
      "Finally, Tab 4 compiles everything you verified — chapters, linked tables, scripts, discrepancy notes, and whether optional AI was used — into one shareable Verification Report. Let's click Printable Certificate.",
    spots: [
      { ux: 584, uy: 139, uw: 688, uh: 38, color: "#22c55e", label: "One-click export formats", labelPos: "bottom-right" },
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
    endClick: { from: [860, 290], to: [745, 158], targetBox: [678, 145, 135, 26] },
  },
  {
    id: "18-printable-certificate",
    stageIndex: 6,
    title: "Printable Certificate & One-Click Return",
    url: "PubBug Dissertation Workspace — Local App",
    img: "14-printable-certificate.png",
    crop: { cx: 155, cy: 6, cw: 1130 },
    narration:
      "That opens a formatted certificate ready to print or save as a PDF, with one click right back to the workspace.",
    spots: [
      { ux: 226, uy: 24, uw: 221, uh: 44, color: "#38bdf8", label: "Back to workspace", labelPos: "bottom" },
      { ux: 1076, uy: 26, uw: 138, uh: 40, color: "#22c55e", label: "Print / Save PDF", labelPos: "bottom" },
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
        body: "Jump straight back to your open dissertation project whenever you want to keep refining.",
      },
    ],
  },
  {
    id: "19-outro",
    stageIndex: 6,
    title: "Start Privately at pubbug.org/author-review",
    kind: "outro",
    narration:
      "Ready to check your own draft or dissertation before you share it? Start privately right in your browser at pubbug.org/author-review — with no install and no DOI needed — or launch the local desktop app for full dissertation PDFs and repeat-run checks.",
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
  <rect x="0" y="0" width="${W}" height="76" fill="#091022" />
  <line x1="0" y1="76" x2="${W}" y2="76" stroke="#1e293b" stroke-width="1.5" />
  <rect x="20" y="18" width="40" height="40" rx="10" fill="#0f766e" />
  <text x="40" y="45" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">PB</text>
  <text x="74" y="34" font-size="14" font-weight="700" fill="#38bdf8">${esc(stageLabel)}</text>
  <text x="74" y="61" font-size="25" font-weight="800" fill="#f8fafc">${esc(title)}</text>
  <rect x="1474" y="20" width="426" height="36" rx="18" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <circle cx="1494" cy="38" r="4.5" fill="#22c55e" />
  <text x="1508" y="43" font-size="15" font-weight="600" fill="#e2e8f0">pubbug.org/author-review · Private · No DOI Needed</text>`;
}

function calloutBox({ x, y, w, title, body, accent = "#38bdf8", stepNum = "" }) {
  const titleMaxChars = stepNum ? Math.floor((w - 78) / 11.4) : Math.floor((w - 36) / 11.4);
  const titleLines = wrapLines(title, Math.max(16, titleMaxChars));
  const bodyLines = wrapLines(body, Math.floor((w - 40) / 10.6));
  const titleBlockH = titleLines.length * 26;
  const bodyStartY = y + 20 + titleBlockH + 14;
  const h = 20 + titleBlockH + 14 + bodyLines.length * 27 + 16;
  const tx = x + (stepNum ? 60 : 20);

  return {
    h,
    svg: `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#0b1326" fill-opacity="0.96" stroke="${accent}" stroke-width="2.5" />
      ${stepNum ? `<rect x="${x + 16}" y="${y + 16}" width="32" height="30" rx="8" fill="${accent}" />
        <text x="${x + 32}" y="${y + 37}" text-anchor="middle" font-size="17" font-weight="800" fill="#04101f">${esc(stepNum)}</text>` : ""}
      ${titleLines.map((l, i) => `<text x="${tx}" y="${y + 37 + i * 26}" font-size="20" font-weight="800" fill="#ffffff">${esc(l)}</text>`).join("\n")}
      ${bodyLines.map((l, i) => `<text x="${x + 20}" y="${bodyStartY + 18 + i * 27}" font-size="18.5" fill="#e2e8f0">${esc(l)}</text>`).join("\n")}
    </g>`,
  };
}

function edgeToEdgeTimelineBase({ activeStageIndex, stagePositions }) {
  const barY = 972;
  const trackY = 990;

  const ticks = stagePositions.map((st, idx) => {
    const x = Math.max(0, Math.min(W, st.x));
    const labelX = Math.max(76, Math.min(W - 76, x));
    const active = idx === activeStageIndex;
    const done = idx < activeStageIndex;
    const textFill = active ? "#ffffff" : done ? "#bae6fd" : "#94a3b8";
    const tickFill = active ? "#38bdf8" : done ? "#38bdf8" : "#475569";
    return `
      <rect x="${Math.max(0, x - 1.5).toFixed(1)}" y="${trackY - 7}" width="3" height="22" rx="1.5" fill="${tickFill}" />
      <text x="${labelX.toFixed(1)}" y="${trackY + 42}" text-anchor="middle" font-size="14.5" font-weight="${active ? 800 : 600}" fill="${textFill}">${esc(st.label)}</text>`;
  }).join("\n");

  return `
  <rect x="0" y="${barY}" width="${W}" height="${H - barY}" fill="#070d1a" />
  <line x1="0" y1="${barY}" x2="${W}" y2="${barY}" stroke="#1e293b" stroke-width="1.5" />
  <rect x="0" y="${trackY - 4}" width="${W}" height="8" fill="#1e293b" />
  ${ticks}`;
}

function mapPt(ux, uy, cropRect) {
  return [
    WIN_X + (ux - cropRect.cx) * cropRect.scale,
    IMG_Y + (uy - cropRect.cy) * cropRect.scale,
  ];
}

function renderSpotlight(sp, cropRect) {
  const [x, y] = mapPt(sp.ux, sp.uy, cropRect);
  const w = sp.uw * cropRect.scale;
  const h = sp.uh * cropRect.scale;
  const label = sp.label || "";
  const pillW = Math.max(146, label.length * 9.2 + 28);
  let lx = x;
  let ly = Math.max(IMG_Y + 6, y - 34);
  const pos = sp.labelPos || "top";
  if (pos === "top-center") {
    lx = x + (w - pillW) / 2;
  } else if (pos === "top-right") {
    lx = x + w - pillW;
  } else if (pos === "bottom") {
    ly = Math.min(IMG_Y + IMG_H - 36, y + h + 6);
  } else if (pos === "bottom-center") {
    lx = x + (w - pillW) / 2;
    ly = Math.min(IMG_Y + IMG_H - 36, y + h + 6);
  } else if (pos === "bottom-right") {
    lx = x + w - pillW;
    ly = Math.min(IMG_Y + IMG_H - 36, y + h + 6);
  } else if (pos === "right") {
    lx = x + w + 8;
    ly = y + (h - 30) / 2;
  }
  lx = Math.max(WIN_X + 6, Math.min(WIN_X + IMG_W - pillW - 6, lx));

  return `
  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="10" fill="${sp.color}" fill-opacity="0.10" stroke="${sp.color}" stroke-width="4" />
  ${label ? `<rect x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" width="${pillW.toFixed(1)}" height="30" rx="7" fill="${sp.color}" />
    <text x="${(lx + 14).toFixed(1)}" y="${(ly + 20.5).toFixed(1)}" font-size="15.5" font-weight="700" fill="#04101f">${esc(label)}</text>` : ""}`;
}

function renderCursorOverlay({ ux, uy, hoverBox = null, clickProgress = 0 }, cropRect) {
  const [cx, cy] = mapPt(ux, uy, cropRect);
  const scale = clickProgress > 0 && clickProgress < 0.5 ? 0.90 : 1.0;

  let hoverSvg = "";
  if (hoverBox) {
    const [bx, by, bw, bh] = hoverBox;
    const [hx, hy] = mapPt(bx, by, cropRect);
    hoverSvg = `<rect x="${hx.toFixed(1)}" y="${hy.toFixed(1)}" width="${(bw * cropRect.scale).toFixed(1)}" height="${(bh * cropRect.scale).toFixed(1)}" rx="8" fill="#38bdf8" fill-opacity="0.18" stroke="#38bdf8" stroke-width="3.2" />`;
  }

  let rippleSvg = "";
  if (clickProgress > 0) {
    const r = 8 + clickProgress * 32;
    const opacity = Math.max(0, 0.85 * (1 - clickProgress));
    rippleSvg = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="3.5" opacity="${opacity.toFixed(2)}" />`;
  }

  return `
  ${hoverSvg}
  ${rippleSvg}
  <g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) scale(${scale})">
    <path d="M 0,0 L 0,30 L 7.8,23.2 L 13.6,35.6 L 18.2,33.4 L 12.3,21 L 22.8,21 Z" fill="#0f172a" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" />
  </g>`;
}

function renderCaptureScene(shot, shotImageUri, cropRect, cursorState = null) {
  const barLabel = shot.url || "PubBug Dissertation Workspace — Local App";
  const overlays = (shot.spots || []).map((sp) => renderSpotlight(sp, cropRect)).join("\n");

  const measured = (shot.cards || []).map((c) => calloutBox({ x: RAIL_X, y: 0, w: RAIL_W, ...c }));
  const gap = 24;
  const totalStackH = measured.reduce((sum, m) => sum + m.h, 0) + Math.max(0, measured.length - 1) * gap;
  let sideY = IMG_Y + Math.max(8, Math.round((IMG_H - totalStackH) * 0.34));
  const sideCards = (shot.cards || []).map((c) => {
    const built = calloutBox({ x: RAIL_X, y: sideY, w: RAIL_W, ...c });
    sideY += built.h + gap;
    return built.svg;
  }).join("\n");

  const cursorSvg = cursorState ? renderCursorOverlay(cursorState, cropRect) : "";

  return `
  <g>
    <rect x="${WIN_X}" y="${WIN_Y}" width="${IMG_W}" height="${CHROME_H + IMG_H}" rx="12" fill="#0f172a" stroke="#334155" stroke-width="2" />
    <rect x="${WIN_X}" y="${WIN_Y}" width="${IMG_W}" height="${CHROME_H}" rx="12" fill="#1e293b" />
    <rect x="${WIN_X}" y="${WIN_Y + 14}" width="${IMG_W}" height="14" fill="#1e293b" />
    <circle cx="${WIN_X + 20}" cy="${WIN_Y + 14}" r="5.5" fill="#ef4444" />
    <circle cx="${WIN_X + 38}" cy="${WIN_Y + 14}" r="5.5" fill="#f59e0b" />
    <circle cx="${WIN_X + 56}" cy="${WIN_Y + 14}" r="5.5" fill="#22c55e" />
    <rect x="${WIN_X + 430}" y="${WIN_Y + 4}" width="620" height="20" rx="10" fill="#0f172a" />
    <text x="${WIN_X + 740}" y="${WIN_Y + 18}" text-anchor="middle" font-size="13" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">${esc(barLabel)}</text>
    <image href="${shotImageUri}" x="${WIN_X}" y="${IMG_Y}" width="${IMG_W}" height="${IMG_H}" preserveAspectRatio="none" />
  </g>
  ${overlays}
  ${cursorSvg}
  ${sideCards}`;
}

function renderOutroScene() {
  return `
  <rect x="36" y="108" width="1848" height="390" rx="18" fill="#0b1220" stroke="#22c55e" stroke-width="2.5" />
  <text x="76" y="162" font-size="19" font-weight="800" fill="#4ade80">Start Privately in Your Browser — No Install, No Account, No DOI Needed</text>
  <text x="76" y="232" font-size="40" font-weight="800" fill="#ffffff">pubbug.org/author-review</text>
  <text x="76" y="286" font-size="22.5" fill="#e2e8f0">Drop a Word file or PDF for a quick check — or click Dissertation workspace for chapters, scripts, and linked tables.</text>
  <text x="76" y="348" font-size="20" font-weight="700" fill="#bae6fd">Need full multi-hundred-page PDFs or repeat-run script checks? Launch the matching local app:</text>
  <text x="76" y="394" font-size="23.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">pubbug dissertation app --open</text>
  <text x="76" y="440" font-size="23.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">pubbug dissertation check ./chapter-1.pdf</text>

  <rect x="36" y="532" width="906" height="384" rx="18" fill="#111c36" stroke="#38bdf8" stroke-width="2" />
  <text x="74" y="586" font-size="17" font-weight="700" fill="#38bdf8">Private Pre-Submission Self-Review · Free &amp; Open Source</text>
  <text x="74" y="646" font-size="32" font-weight="800" fill="#ffffff">Built for Drafts &amp; Dissertations</text>
  <text x="74" y="692" font-size="21" font-weight="600" fill="#bae6fd">github.com/dnncha/pubbug</text>
  <text x="74" y="754" font-size="20.5" fill="#e2e8f0">• Automatic statistical, table &amp; script portability checks (no AI required)</text>
  <text x="74" y="796" font-size="20.5" fill="#e2e8f0">• Optional one-click AI checks with Gemini, Claude, or Codex</text>
  <text x="74" y="838" font-size="20.5" fill="#86efac">• Opt-in reference screening — never uploads draft text</text>

  <rect x="974" y="532" width="910" height="384" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="1012" y="586" font-size="17" font-weight="700" fill="#c084fc">Verify in Minutes</text>
  <text x="1012" y="646" font-size="26" font-weight="800" fill="#ffffff">Check your own draft before sharing —</text>
  <text x="1012" y="684" font-size="26" font-weight="800" fill="#ffffff">or explore Okusipe (2026) built in:</text>
  <text x="1012" y="754" font-size="20.5" fill="#e2e8f0">1. Start at pubbug.org/author-review or drop a PDF/Word/LaTeX file</text>
  <text x="1012" y="798" font-size="20.5" fill="#e2e8f0">2. Review built-in checks (and optionally click Run with AI)</text>
  <text x="1012" y="842" font-size="20.5" fill="#e2e8f0">3. Export Committee Appendix, CODECHECK, or Printable PDF</text>`;
}

function buildShotSvg(shot, { shotImageUri, cropRect, stagePositions, cursorState = null }) {
  const stageLabel = `Stage ${shot.stageIndex + 1} of ${MISSION_STAGES.length} · ${MISSION_STAGES[shot.stageIndex].label}`;
  const body = shot.kind === "outro"
    ? renderOutroScene()
    : renderCaptureScene(shot, shotImageUri, cropRect, cursorState);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;">
  <rect width="${W}" height="${H}" fill="#050a16" />
  ${headerBar(stageLabel, shot.title)}
  ${body}
  ${edgeToEdgeTimelineBase({ activeStageIndex: shot.stageIndex, stagePositions })}
</svg>`;
}

async function buildCroppedDataUri(filePath, cropRect) {
  const meta = await sharpMod(filePath).metadata();
  const dprX = (meta.width || SRC_W) / SRC_W;
  const dprY = (meta.height || SRC_H) / SRC_H;
  const left = Math.max(0, Math.round(cropRect.cx * dprX));
  const top = Math.max(0, Math.round(cropRect.cy * dprY));
  const width = Math.min((meta.width || SRC_W) - left, Math.max(1, Math.round(cropRect.cw * dprX)));
  const height = Math.min((meta.height || SRC_H) - top, Math.max(1, Math.round(cropRect.ch * dprY)));

  const buf = await sharpMod(filePath)
    .extract({ left, top, width, height })
    .resize(IMG_W, IMG_H, { kernel: "lanczos3" })
    .png({ compressionLevel: 6 })
    .toBuffer();
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function assertOverlaysInsideCrop(shot, cropRect) {
  const pad = 4;
  const inBounds = (x, y) =>
    x >= cropRect.cx - pad &&
    x <= cropRect.cx + cropRect.cw + pad &&
    y >= cropRect.cy - pad &&
    y <= cropRect.cy + cropRect.ch + pad;

  for (const sp of shot.spots || []) {
    if (!inBounds(sp.ux, sp.uy) || !inBounds(sp.ux + sp.uw, sp.uy + sp.uh)) {
      throw new Error(
        `[${shot.id}] Spotlight (${sp.ux},${sp.uy},${sp.uw}x${sp.uh}) extends outside crop (${cropRect.cx.toFixed(0)},${cropRect.cy.toFixed(0)},${cropRect.cw.toFixed(0)}x${cropRect.ch.toFixed(0)})`,
      );
    }
  }
  if (shot.endClick) {
    const [tx, ty] = shot.endClick.to;
    if (!inBounds(tx, ty)) {
      throw new Error(
        `[${shot.id}] Cursor click target (${tx},${ty}) lies outside crop (${cropRect.cx.toFixed(0)},${cropRect.cy.toFixed(0)},${cropRect.cw.toFixed(0)}x${cropRect.ch.toFixed(0)})`,
      );
    }
  }
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const CURSOR_ANIM_FPS = 30;
export const CURSOR_GLIDE_FRAMES = 20;
export const CURSOR_HOVER_FRAMES = 4;
export const CURSOR_CLICK_FRAMES = 8;
export const CURSOR_TOTAL_FRAMES = CURSOR_GLIDE_FRAMES + CURSOR_HOVER_FRAMES + CURSOR_CLICK_FRAMES;

export async function renderAllV9Frames(durationsByShot = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });
  mkdirSync(ANIM_DIR, { recursive: true });

  const defaultDur = 12;
  const starts = {};
  let cursor = 0;
  for (const shot of V9_SHOTS) {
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

  const croppedCache = new Map();

  for (const shot of V9_SHOTS) {
    let shotImageUri = null;
    let cropRect = null;
    if (shot.img) {
      cropRect = resolveCrop(shot.crop);
      assertOverlaysInsideCrop(shot, cropRect);
      const cacheKey = `${shot.img}:${cropRect.cx.toFixed(1)}:${cropRect.cy.toFixed(1)}:${cropRect.cw.toFixed(1)}`;
      if (!croppedCache.has(cacheKey)) {
        croppedCache.set(cacheKey, await buildCroppedDataUri(join(CAPTURES_DIR, shot.img), cropRect));
      }
      shotImageUri = croppedCache.get(cacheKey);
    }

    const baseSvg = buildShotSvg(shot, { shotImageUri, cropRect, stagePositions, cursorState: null });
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
          shotImageUri,
          cropRect,
          stagePositions,
          cursorState: { ux, uy, hoverBox, clickProgress },
        });
        const outPng = join(shotAnimDir, `f-${String(f).padStart(3, "0")}.png`);
        jobs.push(sharpMod(Buffer.from(svg)).resize(W, H).png({ compressionLevel: 4 }).toFile(outPng));
      }
      for (let i = 0; i < jobs.length; i += 8) {
        await Promise.all(jobs.slice(i, i + 8));
      }
    }
  }

  console.log(`Rendered all ${V9_SHOTS.length} zoomed Retina V9 base frames + animated cursor sequences into ${V9_DIR}`);
  return { totalDur, stagePositions, starts };
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v9.mjs")) {
  await renderAllV9Frames();
}
