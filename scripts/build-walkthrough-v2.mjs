#!/usr/bin/env node
// V2 progressive-reveal slide & SpaceX-style mission-bar renderer for the Abbott (2010)
// Thesis Workbench + PubBug introduction & walkthrough video.
// - Framed for graduate students & professors (SPSS/Mplus/Word audience, zero prior PubBug knowledge)
// - Progressive sub-step reveals synchronized within each voiceover beat (no wall-of-text dumps)
// - SpaceX-style mission telemetry progress bar with continuous fill & T+ mission clock
// - Circular warm human presenter PiP badge composited cleanly into every frame
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V2_DIR = join(MEDIA_DIR, "v2");
const FRAMES_DIR = join(V2_DIR, "frames");
const DOCS_IMG = join(REPO_ROOT, "docs", "images");
const PRESENTER_JPG = join(MEDIA_DIR, "presenter-portrait.jpg");
const ABBOTT_FIGURES = resolve(
  REPO_ROOT,
  "..",
  "peers",
  "alectionary__vibe-math",
  "formalization",
  "abbott-ctse",
  "paper",
  "figures",
);

const SHARP_PKG = resolve(
  REPO_ROOT,
  "..",
  "alectionary-pubbug",
  "node_modules",
  ".pnpm",
  "sharp@0.35.5_@types+node@22.20.8",
  "node_modules",
  "sharp",
  "package.json",
);
const req = createRequire(SHARP_PKG);
const sharp = req(".");

export const STAGES = [
  { id: 0, label: "THE PROBLEM" },
  { id: 1, label: "WHAT IT IS" },
  { id: 2, label: "ABBOTT (2010)" },
  { id: 3, label: "SCOPE & FRESHNESS" },
  { id: 4, label: "SUFFICIENT STATS" },
  { id: 5, label: "TWO HYPOTHESES" },
  { id: 6, label: "APPENDIX" },
];

export const BEATS = [
  {
    index: 0,
    id: "01-problem",
    stage: 0,
    chapterTitle: "The Problem: Stale Tables & Unpublished Draft Privacy",
    steps: [
      { id: "01a", weight: 0.34 },
      { id: "01b", weight: 0.33 },
      { id: "01c", weight: 0.33 },
    ],
    narration:
      "If you have ever rerun an SPSS or Mplus model the night before sending a chapter to your advisor, you know that sinking feeling: did I update every number in Table 3 and every p-value in the text? Dissertations span months, dozens of tables, and sometimes qualitative chapters too, and you cannot upload an unpublished thesis or restricted student data to a public website.",
  },
  {
    index: 1,
    id: "02-pubbug",
    stage: 1,
    chapterTitle: "What Is PubBug? A Spellchecker for Statistics",
    steps: [
      { id: "02a", weight: 0.45 },
      { id: "02b", weight: 0.55 },
    ],
    narration:
      "That is where a free, open-source tool called PubBug comes in. Think of PubBug like a spellchecker for statistics. You may have heard people talk about auditing published science. PubBug automates those checks for p-values, percentages, sample sizes, and correlation matrices.",
  },
  {
    index: 3,
    id: "03-workbench",
    stage: 1,
    chapterTitle: "Thesis Workbench: A Friendly Local Workspace Around Your Draft",
    steps: [
      { id: "03a", weight: 0.48 },
      { id: "03b", weight: 0.52 },
    ],
    narration:
      "On its own, PubBug checks one document at a time. Thesis Workbench wraps a friendly, browser-based workspace around your dissertation folder, so even if you spend your life in Word, SPSS, or Mplus, you can check one chapter at a time right on your own laptop. Nothing ever leaves your computer.",
  },
  {
    index: 4,
    id: "04-abbott-intro",
    stage: 2,
    chapterTitle: "Case Study: Abbott (2010) Creative Self-Efficacy Dissertation",
    steps: [
      { id: "04a", weight: 0.48 },
      { id: "04b", weight: 0.52 },
    ],
    narration:
      "Let us walk through a real example: Daniel Abbott's 2010 University of Nebraska dissertation on measuring creative self-efficacy, how confident people feel in their creative thinking and creative performance.",
  },
  {
    index: 5,
    id: "05-abbott-design",
    stage: 2,
    chapterTitle: "Study Design: 9 CFA Models in Mplus 5.2 + Qualitative RQ 4",
    steps: [
      { id: "05a", weight: 0.52 },
      { id: "05b", weight: 0.48 },
    ],
    narration:
      "In the quantitative study, he fit nine confirmatory factor analysis models in Mplus 5.2, starting with 308 participants and printing a 37-item correlation matrix for 296 people in Table 3.2. He also ran a qualitative interview study for Research Question 4. When you open this project in Thesis Workbench, everything runs privately in your own browser across four simple tabs.",
  },
  {
    index: 6,
    id: "06-chapters",
    stage: 3,
    chapterTitle: "Tab 1: Complete Scope Accounting on the Chapters Board",
    steps: [
      { id: "06a", weight: 0.50 },
      { id: "06b", weight: 0.50 },
    ],
    narration:
      "Tab one is your Chapters Board. Chapter 3 tracks all nine measurement models, and Chapter 4 tracks the rival models and validity correlations, both verified. Notice Research Question 4 at the bottom: the qualitative interviews. Good replication never quietly skips a chapter; it keeps qualitative work explicitly visible as out of statistical scope.",
  },
  {
    index: 7,
    id: "07-freshness",
    stage: 3,
    chapterTitle: "Tab 2: Digital Fingerprints Prevent Stale Tables",
    steps: [
      { id: "07a", weight: 0.52 },
      { id: "07b", weight: 0.48 },
    ],
    narration:
      "Tab two solves the stale-table nightmare. Each table is linked to the spreadsheet or CSV that produced it using a digital fingerprint. Right now every row is green and in sync. If you rerun an Mplus or R script and an output file changes by even one digit, that chapter immediately flags as stale until you update your manuscript.",
  },
  {
    index: 8,
    id: "08-sufficient-stats",
    stage: 4,
    chapterTitle: "Rescuing a Replication From Table 3.2 Sufficient Statistics",
    steps: [
      { id: "08a", weight: 0.36 },
      { id: "08b", weight: 0.64 },
    ],
    narration:
      "Now here is a roadblock every methods professor knows well: what if you want to replicate a thesis, but you do not have the original Mplus software or the raw student data? Missing raw data does not mean missing evidence. Table 3.2 prints the full correlation matrix and standard deviations for all 296 participants, positive-definite, with a K M O of 0.925. We log our switch from Mplus to free R packages, lavaan and OpenMx, right in the blocker log so every assumption stays transparent.",
  },
  {
    index: 9,
    id: "09-scorecard",
    stage: 4,
    chapterTitle: "What Replicates Cleanly Across All Nine CFA Models",
    steps: [
      { id: "09a", weight: 0.34 },
      { id: "09b", weight: 0.33 },
      { id: "09c", weight: 0.33 },
    ],
    narration:
      "Refitting all nine models from that printed matrix recovers every single degree of freedom, reproduces the refined SRMR to about one thousandth, keeps the exact five-model parsimony ranking, and matches the Table 4.1 validity correlations.",
  },
  {
    index: 10,
    id: "10-estimator",
    stage: 5,
    chapterTitle: "Tab 3: Test Your Own Assumptions First (Estimator Boundary)",
    steps: [
      { id: "10a", weight: 0.38 },
      { id: "10b", weight: 0.62 },
    ],
    narration:
      "What about the numbers that do not match? Tab three teaches the single most important habit in scientific replication: whenever a number disagrees, test your own assumptions first. Look at the first card. Our refit gave a slightly lower C F I and higher R M S E A than page 130. That is not a mistake in Abbott 2010. Mplus used a robust estimator that adjusts for non-normal survey responses using raw data, which a printed correlation matrix simply cannot see. We mark it explained.",
  },
  {
    index: 11,
    id: "11-discrepancy-self-fix",
    stage: 5,
    chapterTitle: "Documenting Real Discrepancies & Owning a Self-Correction",
    steps: [
      { id: "11a", weight: 0.50 },
      { id: "11b", weight: 0.50 },
    ],
    narration:
      "On page 131, a negative scaled chi-square difference really is an arithmetic discrepancy, though the main conclusion, that a single general factor fits worse, still holds. And on page 130, re-checking our own formula caught a mistake we had made in the Satorra-Bentler numerator, logged openly as a self-correction.",
  },
  {
    index: 12,
    id: "12-appendix-outro",
    stage: 6,
    chapterTitle: "Tab 4: Verification Appendix & 1-Week Graduate Seminar Lab",
    steps: [
      { id: "12a", weight: 0.48 },
      { id: "12b", weight: 0.52 },
    ],
    narration:
      "Finally, Tab four exports one plain-English Verification Appendix for your committee or seminar instructor: what was checked, which outputs match their digital fingerprints, every documented fallback, and an honest list of what was not checked. For professors, this makes a great one-week methods lab graded on careful calibration rather than hunting for errors. Both Thesis Workbench and PubBug are free and open source on GitHub. Try the built-in Abbott 2010 workspace on your own laptop today.",
  },
];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtMissionClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `T+ ${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function renderSpaceXBarSvg(activeStage, progressFrac, elapsedSec) {
  const barY = 988;
  const trackStart = 270;
  const trackEnd = 1650;
  const trackW = trackEnd - trackStart;
  const fillW = Math.max(0, Math.min(trackW, trackW * progressFrac));

  const nodesSvg = STAGES.map((st, idx) => {
    const x = trackStart + (idx / (STAGES.length - 1)) * trackW;
    const isDone = idx < activeStage;
    const isActive = idx === activeStage;
    const fill = isDone ? "#10b981" : isActive ? "#38bdf8" : "#334155";
    const textCol = isActive ? "#ffffff" : isDone ? "#99f6e4" : "#64748b";
    return `
      ${isActive ? `<circle cx="${x}" cy="${barY + 34}" r="15" fill="#38bdf8" fill-opacity="0.24"/>` : ""}
      <circle cx="${x}" cy="${barY + 34}" r="${isActive ? 8 : 6}" fill="${fill}" stroke="${isActive ? "#ffffff" : "#0b1220"}" stroke-width="${isActive ? 2.5 : 2}"/>
      <text x="${x}" y="${barY + 67}" text-anchor="middle" font-size="12.5" font-weight="${isActive ? "800" : "600"}" fill="${textCol}" letter-spacing="0.8">${esc(st.label)}</text>
    `;
  }).join("");

  return `
    <rect x="0" y="${barY}" width="1920" height="92" fill="#070d19"/>
    <line x1="0" y1="${barY}" x2="1920" y2="${barY}" stroke="#1e293b" stroke-width="2"/>
    <!-- Left telemetry readout -->
    <text x="48" y="${barY + 35}" font-size="13" font-weight="700" fill="#38bdf8" letter-spacing="1.4">MISSION TIMELINE</text>
    <text x="48" y="${barY + 66}" font-size="22" font-weight="800" class="mono" fill="#f8fafc">${fmtMissionClock(elapsedSec)}</text>
    <!-- Track -->
    <line x1="${trackStart}" y1="${barY + 34}" x2="${trackEnd}" y2="${barY + 34}" stroke="#1e293b" stroke-width="5" stroke-linecap="round"/>
    <line x1="${trackStart}" y1="${barY + 34}" x2="${trackStart + fillW}" y2="${barY + 34}" stroke="url(#spacexFill)" stroke-width="5" stroke-linecap="round"/>
    ${nodesSvg}
    <!-- Right badge -->
    <text x="1872" y="${barY + 41}" text-anchor="end" font-size="13" font-weight="700" fill="#94a3b8">STAGE ${activeStage + 1} OF ${STAGES.length}</text>
    <text x="1872" y="${barY + 64}" text-anchor="end" font-size="12" class="mono" fill="#38bdf8">100% LOCAL · MIT</text>
  `;
}

function frameSvg({ dark = false, eyebrow, headline, subline, body, activeStage, progressFrac, elapsedSec }) {
  const bg = dark ? "url(#darkBg)" : "#f4f7fb";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <linearGradient id="darkBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1220"/>
      <stop offset="60%" stop-color="#152238"/>
      <stop offset="100%" stop-color="#0d3448"/>
    </linearGradient>
    <linearGradient id="spacexFill" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
  </defs>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  <rect width="1920" height="1080" fill="${bg}"/>
  ${
    !dark
      ? `
    <rect x="0" y="0" width="1920" height="108" fill="#0b1220"/>
    <rect x="64" y="24" width="10" height="60" rx="5" fill="#38bdf8"/>
    <text x="92" y="48" font-size="16" font-weight="700" fill="#7dd3fc" letter-spacing="1.6">${esc(eyebrow.toUpperCase())}</text>
    <text x="92" y="84" font-size="32" font-weight="800" fill="#ffffff">${esc(headline)}</text>
    ${subline ? `<text x="1856" y="68" text-anchor="end" font-size="18" font-weight="600" fill="#cbd5e1">${esc(subline)}</text>` : ""}
  `
      : ""
  }
  ${body}
  ${renderSpaceXBarSvg(activeStage, progressFrac, elapsedSec)}
</svg>`;
}

async function buildCircularPresenterBadge() {
  const size = 166;
  const maskSvg = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
  );
  const avatar = await sharp(PRESENTER_JPG)
    .resize(size, size, { fit: "cover", position: "top" })
    .composite([{ input: maskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();

  const badgeW = 204;
  const badgeH = 216;
  const frame = Buffer.from(`
    <svg width="${badgeW}" height="${badgeH}" xmlns="http://www.w3.org/2000/svg">
      <style>text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }</style>
      <!-- Outer soft audio halo -->
      <circle cx="102" cy="94" r="91" fill="#38bdf8" fill-opacity="0.18"/>
      <circle cx="102" cy="94" r="86" fill="#0b1220" stroke="#38bdf8" stroke-width="4"/>
      <!-- Name pill -->
      <rect x="26" y="170" width="152" height="30" rx="15" fill="#0b1220" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="1.5"/>
      <circle cx="44" cy="185" r="5" fill="#10b981"/>
      <text x="108" y="190" text-anchor="middle" font-size="12.5" font-weight="700" fill="#f8fafc">Methods Guide</text>
    </svg>
  `);
  return sharp(frame)
    .composite([{ input: avatar, left: 19, top: 11 }])
    .png()
    .toBuffer();
}

function buildStepSvg(stepId, activeStage, progressFrac, elapsedSec) {
  // Stage 0: THE PROBLEM (01a -> 01b -> 01c progressive reveals)
  if (stepId.startsWith("01")) {
    const showCard1 = stepId === "01b" || stepId === "01c";
    const showCard2 = stepId === "01c";
    return frameSvg({
      dark: true,
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <text x="120" y="135" font-size="20" font-weight="700" fill="#7dd3fc" letter-spacing="2">FOR GRADUATE STUDENTS &amp; PROFESSORS</text>
        <text x="120" y="220" font-size="58" font-weight="800" fill="#ffffff">You rerun an SPSS or Mplus model</text>
        <text x="120" y="294" font-size="58" font-weight="800" fill="#38bdf8">the night before sending a chapter...</text>
        <text x="120" y="362" font-size="28" fill="#cbd5e1">Did every number in Table 3—and every p-value in the text—actually get updated?</text>

        ${
          showCard1
            ? `
          <rect x="120" y="435" width="760" height="260" rx="18" fill="#ffffff" fill-opacity="0.08" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="2"/>
          <text x="160" y="492" font-size="18" font-weight="700" fill="#7dd3fc" letter-spacing="1.2">CHALLENGE 1 · MULTI-MONTH SCALE</text>
          <text x="160" y="544" font-size="30" font-weight="700" fill="#ffffff">Dissertations aren't short papers</text>
          <text x="160" y="594" font-size="22" fill="#cbd5e1">• Chapters evolve over months across Word, LaTeX, R &amp; Mplus</text>
          <text x="160" y="634" font-size="22" fill="#cbd5e1">• Dozens of tables, figures, and sometimes qualitative interviews</text>
        `
            : ""
        }

        ${
          showCard2
            ? `
          <rect x="920" y="435" width="760" height="260" rx="18" fill="#ffffff" fill-opacity="0.08" stroke="#10b981" stroke-opacity="0.55" stroke-width="2"/>
          <text x="960" y="492" font-size="18" font-weight="700" fill="#6ee7b7" letter-spacing="1.2">CHALLENGE 2 · STRICT PRIVACY</text>
          <text x="960" y="544" font-size="30" font-weight="700" fill="#ffffff">Unpublished drafts can't go to the cloud</text>
          <text x="960" y="594" font-size="22" fill="#cbd5e1">• You can't upload an in-progress thesis to a public web tool</text>
          <text x="960" y="634" font-size="22" fill="#cbd5e1">• Restricted participant data must stay on your own computer</text>
        `
            : ""
        }
      `,
    });
  }

  // Stage 1: WHAT IT IS — 02a/02b Meet PubBug (zero prior knowledge assumed!)
  if (stepId === "02a" || stepId === "02b") {
    const showTiles = stepId === "02b";
    const tiles = [
      ["p-Values & Tests", "Checks t, F, chi-square & reported p-values automatically"],
      ["Percentages & Counts", "Catches impossible whole-person percentages & totals"],
      ["Sample Sizes (N)", "Spots sample-size drift from Methods to Results"],
      ["Correlation Matrices", "Tests matrix validity & refits models from Table 3.2"],
    ];
    return frameSvg({
      eyebrow: "What Is PubBug?",
      headline: "Think of PubBug Like a Spellchecker for Statistics",
      subline: "Free · Open Source · Runs on Your Laptop",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="162" width="1560" height="175" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <text x="140" y="220" font-size="22" font-weight="700" fill="#1d4ed8">NEVER HEARD OF PUBBUG? HERE IS THE 15-SECOND VERSION</text>
        <text x="140" y="268" font-size="28" font-weight="700" fill="#0f172a">Just as Word underlines spelling typos, PubBug checks your statistical reporting automatically.</text>
        <text x="140" y="308" font-size="22" fill="#475569">Used by scientists auditing published papers—and now available privately for your own thesis drafts.</text>

        ${
          showTiles
            ? tiles
                .map((t, i) => {
                  const col = i % 2;
                  const row = Math.floor(i / 2);
                  const x = 96 + col * 800;
                  const y = 385 + row * 215;
                  return `
                    <rect x="${x}" y="${y}" width="760" height="182" rx="16" fill="#ffffff" stroke="#38bdf8" stroke-width="2.5"/>
                    <rect x="${x}" y="${y}" width="10" height="182" rx="4" fill="#1d4ed8"/>
                    <text x="${x + 38}" y="${y + 64}" font-size="28" font-weight="800" fill="#0f172a">${esc(t[0])}</text>
                    <text x="${x + 38}" y="${y + 114}" font-size="22" fill="#475569">${esc(t[1])}</text>
                  `;
                })
                .join("")
            : ""
        }
      `,
    });
  }

  // Stage 1: WHAT IT IS — 03a/03b Meet Thesis Workbench
  if (stepId === "03a" || stepId === "03b") {
    const showHighlight = stepId === "03b";
    return frameSvg({
      eyebrow: "How They Fit Together",
      headline: "Thesis Workbench Wraps PubBug Into a Friendly Local Workspace",
      subline: "Built for Word, SPSS, Mplus & R users",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <!-- Left card: Your folder -->
        <rect x="96" y="185" width="460" height="530" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <rect x="96" y="185" width="460" height="64" rx="18" fill="#1e293b"/>
        <text x="130" y="226" font-size="23" font-weight="700" fill="#ffffff">Your Thesis Folder</text>
        <text x="130" y="305" font-size="23" fill="#0f172a">• Word, LaTeX, or PDF chapters</text>
        <text x="130" y="355" font-size="23" fill="#0f172a">• SPSS, Mplus, or R scripts</text>
        <text x="130" y="405" font-size="23" fill="#0f172a">• Output CSVs &amp; spreadsheets</text>
        <text x="130" y="455" font-size="23" fill="#0f172a">• Qualitative chapter notes</text>

        <line x1="568" y1="450" x2="646" y2="450" stroke="#1d4ed8" stroke-width="5"/>
        <polygon points="646,437 670,450 646,463" fill="#1d4ed8"/>

        <!-- Middle card: Thesis Workbench -->
        <rect x="676" y="185" width="520" height="530" rx="18" fill="#ffffff" stroke="#1d4ed8" stroke-width="3"/>
        <rect x="676" y="185" width="520" height="64" rx="18" fill="#1d4ed8"/>
        <text x="710" y="226" font-size="23" font-weight="700" fill="#ffffff">Thesis Workbench (Browser UI)</text>
        <text x="710" y="305" font-size="22" fill="#0f172a">✓ Check one chapter at a time</text>
        <text x="710" y="355" font-size="22" fill="#0f172a">✓ Flags stale tables automatically</text>
        <text x="710" y="405" font-size="22" fill="#0f172a">✓ Tracks software &amp; data fallbacks</text>
        <text x="710" y="455" font-size="22" fill="#0f172a">✓ Logs two-hypothesis disagreements</text>
        <text x="710" y="505" font-size="22" fill="#0f172a">✓ Exports a Committee Appendix</text>

        <line x1="1208" y1="450" x2="1286" y2="450" stroke="#0f766e" stroke-width="5"/>
        <polygon points="1286,437 1310,450 1286,463" fill="#0f766e"/>

        <!-- Right card: Local PubBug -->
        <rect x="1316" y="185" width="370" height="530" rx="18" fill="#ffffff" stroke="#0f766e" stroke-width="3"/>
        <rect x="1316" y="185" width="370" height="64" rx="18" fill="#0f766e"/>
        <text x="1350" y="226" font-size="23" font-weight="700" fill="#ffffff">Local PubBug Engine</text>
        <text x="1350" y="305" font-size="22" fill="#0f172a">• Runs the math checks</text>
        <text x="1350" y="355" font-size="22" fill="#0f172a">• Indexes tables &amp; seeds</text>
        <text x="1350" y="405" font-size="22" fill="#0f172a">• Checks matrix fit &amp; stats</text>
        <text x="1350" y="455" font-size="22" fill="#0f172a">• 100% offline</text>

        ${
          showHighlight
            ? `
          <rect x="96" y="760" width="1590" height="150" rx="16" fill="#0f766e"/>
          <text x="142" y="824" font-size="30" font-weight="800" fill="#ffffff">Privacy Guarantee: Nothing Ever Leaves Your Laptop</text>
          <text x="142" y="870" font-size="22" fill="#ccfbf1">Opens right in your own browser on 127.0.0.1 — no account, no cloud upload, no command-line expertise required.</text>
        `
            : ""
        }
      `,
    });
  }

  // Stage 2: ABBOTT (2010) — 04a/04b
  if (stepId === "04a" || stepId === "04b") {
    const showFactors = stepId === "04b";
    return frameSvg({
      eyebrow: "Real Psychometrics Case Study",
      headline: "Daniel H. Abbott (2010) — University of Nebraska–Lincoln",
      subline: "Constructing a Creative Self-Efficacy Inventory",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="170" width="1580" height="190" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <text x="142" y="232" font-size="20" font-weight="700" fill="#1d4ed8" letter-spacing="1">THE DISSERTATION</text>
        <text x="142" y="286" font-size="36" font-weight="800" fill="#0f172a">Constructing a Creative Self-Efficacy Inventory: A Mixed Methods Inquiry</text>
        <text x="142" y="330" font-size="22" fill="#475569">How is confidence in one's own creativity structured—and do the printed factor models replicate?</text>

        ${
          showFactors
            ? `
          <rect x="96" y="410" width="765" height="390" rx="18" fill="#ffffff" stroke="#3b82f6" stroke-width="3"/>
          <rect x="96" y="410" width="765" height="66" rx="18" fill="#eff6ff"/>
          <text x="138" y="454" font-size="24" font-weight="800" fill="#1d4ed8">Creative Thinking Self-Efficacy (CTSE II)</text>
          <text x="138" y="530" font-size="26" font-weight="700" fill="#0f172a">4 First-Order Factors</text>
          <text x="138" y="586" font-size="24" fill="#334155">1. Fluency</text>
          <text x="138" y="634" font-size="24" fill="#334155">2. Flexibility</text>
          <text x="138" y="682" font-size="24" fill="#334155">3. Elaboration</text>
          <text x="138" y="730" font-size="24" fill="#334155">4. Originality</text>

          <rect x="910" y="410" width="765" height="390" rx="18" fill="#ffffff" stroke="#0d9488" stroke-width="3"/>
          <rect x="910" y="410" width="765" height="66" rx="18" fill="#f0fdfa"/>
          <text x="952" y="454" font-size="24" font-weight="800" fill="#0f766e">Creative Performance Self-Efficacy (CPSE II)</text>
          <text x="952" y="530" font-size="26" font-weight="700" fill="#0f172a">3 First-Order Factors</text>
          <text x="952" y="586" font-size="24" fill="#334155">1. Domain</text>
          <text x="952" y="634" font-size="24" fill="#334155">2. Field</text>
          <text x="952" y="682" font-size="24" fill="#334155">3. Personality</text>
        `
            : ""
        }
      `,
    });
  }

  // Stage 2: ABBOTT (2010) — 05a/05b Design + 4-tab overview
  if (stepId === "05a" || stepId === "05b") {
    const showTabs = stepId === "05b";
    return frameSvg({
      eyebrow: "Inside Abbott (2010)",
      headline: "Mixed-Methods Study Design & Four-Tab Local Dashboard",
      subline: "Mplus 5.2 · N = 308 → 296 · Qualitative RQ 4",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="168" width="770" height="340" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <text x="136" y="224" font-size="22" font-weight="800" fill="#1d4ed8">Quantitative Phase (Appendix J)</text>
        <text x="136" y="280" font-size="24" fill="#0f172a">• 9 Confirmatory Factor Analysis (CFA) models</text>
        <text x="136" y="330" font-size="24" fill="#0f172a">• Fit in Mplus 5.2 (robust maximum likelihood)</text>
        <text x="136" y="380" font-size="24" fill="#0f172a">• N = 308 started · Table 3.2 matrix at N = 296</text>
        <text x="136" y="430" font-size="24" fill="#0f172a">• 5 rival models + Table 4.1 validity correlations</text>

        <rect x="904" y="168" width="770" height="340" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <text x="944" y="224" font-size="22" font-weight="800" fill="#0f766e">Qualitative Phase (RQ 4)</text>
        <text x="944" y="280" font-size="24" fill="#0f172a">• Participant interview study</text>
        <text x="944" y="330" font-size="24" fill="#0f172a">• Not a covariance-structure model</text>
        <text x="944" y="380" font-size="24" fill="#0f172a">• Must be tracked honestly as out of statistical scope</text>

        ${
          showTabs
            ? `
          <rect x="96" y="555" width="1578" height="340" rx="18" fill="#0f172a"/>
          <text x="142" y="616" font-size="22" font-weight="700" fill="#7dd3fc" letter-spacing="1.2">WHEN YOU OPEN THESIS WORKBENCH (HTTP://127.0.0.1:4321)</text>
          <rect x="142" y="655" width="350" height="190" rx="14" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
          <text x="170" y="706" font-size="22" font-weight="800" fill="#ffffff">1. Chapters</text>
          <text x="170" y="748" font-size="18" fill="#cbd5e1">Traffic-light board for</text>
          <text x="170" y="778" font-size="18" fill="#cbd5e1">every chapter &amp; RQ</text>

          <rect x="520" y="655" width="350" height="190" rx="14" fill="#1e293b" stroke="#10b981" stroke-width="2"/>
          <text x="548" y="706" font-size="22" font-weight="800" fill="#ffffff">2. Freshness</text>
          <text x="548" y="748" font-size="18" fill="#cbd5e1">Digital fingerprints on</text>
          <text x="548" y="778" font-size="18" fill="#cbd5e1">tables &amp; CSV outputs</text>

          <rect x="898" y="655" width="350" height="190" rx="14" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/>
          <text x="926" y="706" font-size="22" font-weight="800" fill="#ffffff">3. Triage &amp; Blockers</text>
          <text x="926" y="748" font-size="18" fill="#cbd5e1">Two-hypothesis checks</text>
          <text x="926" y="778" font-size="18" fill="#cbd5e1">&amp; software fallbacks</text>

          <rect x="1276" y="655" width="350" height="190" rx="14" fill="#1e293b" stroke="#a78bfa" stroke-width="2"/>
          <text x="1304" y="706" font-size="22" font-weight="800" fill="#ffffff">4. Appendix</text>
          <text x="1304" y="748" font-size="18" fill="#cbd5e1">One-click Committee</text>
          <text x="1304" y="778" font-size="18" fill="#cbd5e1">Verification Report</text>
        `
            : ""
        }
      `,
    });
  }

  // Stage 4: SUFFICIENT STATS — 09a / 09b / 09c progressive scorecard!
  if (stepId === "09a" || stepId === "09b" || stepId === "09c") {
    const visibleCount = stepId === "09a" ? 2 : stepId === "09b" ? 4 : 6;
    const allRows = [
      ["9 Appendix J model dfs", "181, 178, 179, 326, 326, 536, 311, 327, 326", "Exact match on all 9", "EXACT MATCH"],
      ["Refined model SRMR", ".057", ".0578 (within 0.001)", "CLOSE MATCH"],
      ["5-model AIC parsimony order", "Revised < Struct < Ind < All < Held", "Identical ranking", "EXACT MATCH"],
      ["AIC gap (revised vs. all)", "235.09", "234.12", "MATCH"],
      ["Implied-struct unscaled χ²", "526.884 × 1.357 = 714.98", "715.13 (fitted ML)", "MATCH"],
      ["Table 4.1 validity (BCSE / OPEN)", ".53 / .69  and  .45 / .53", ".529 / .685  and  .435 / .523", "CLOSE MATCH"],
    ];
    const rowsSvg = allRows
      .slice(0, visibleCount)
      .map((r, i) => {
        const y = 328 + i * 92;
        const isNewest = i >= visibleCount - 2;
        return `
          <rect x="96" y="${y - 46}" width="1570" height="78" rx="12" fill="${isNewest ? "#f0fdfa" : "#ffffff"}" stroke="${isNewest ? "#10b981" : "#e2e8f0"}" stroke-width="${isNewest ? 2.5 : 1.5}"/>
          <text x="128" y="${y}" font-size="22" font-weight="800" fill="#0f172a">${esc(r[0])}</text>
          <text x="540" y="${y}" font-size="21" fill="#334155">${esc(r[1])}</text>
          <text x="1030" y="${y}" font-size="21" font-weight="700" fill="#0f172a">${esc(r[2])}</text>
          <rect x="1450" y="${y - 26}" width="184" height="38" rx="19" fill="#dcfce7"/>
          <text x="1542" y="${y - 1}" text-anchor="middle" font-size="15" font-weight="800" fill="#15803d">${esc(r[3])}</text>
        `;
      })
      .join("");

    return frameSvg({
      eyebrow: "What Replicates From Table 3.2",
      headline: "Refitting All 9 Models in Free R Packages (lavaan & OpenMx)",
      subline: `${visibleCount} of 6 key checks revealed`,
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="160" width="1570" height="80" rx="14" fill="#eff6ff" stroke="#bfdbfe"/>
        <text x="130" y="196" font-size="20" font-weight="800" fill="#1e3a8a">Zero raw data needed to verify model structure, degrees of freedom, SRMR, parsimony order &amp; validity.</text>
        <text x="130" y="224" font-size="17" fill="#1e40af">Column 1: Printed in Abbott (2010)   ·   Column 2: Independent Refit From Table 3.2 (N = 296)</text>
        ${rowsSvg}
      `,
    });
  }

  // Stage 5: TWO HYPOTHESES — 10a/10b (Estimator boundary) & 11a/11b (Discrepancy + Self-Correction)
  if (stepId === "10a" || stepId === "10b") {
    const showCard = stepId === "10b";
    return frameSvg({
      eyebrow: "Tab 3 · Two-Hypothesis Triage",
      headline: "Rule #1: Test Your Own Assumptions Before Blaming the Author",
      subline: "Disagreement 1 of 3",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="165" width="1570" height="145" rx="18" fill="#0f172a"/>
        <text x="142" y="222" font-size="20" font-weight="700" fill="#fbbf24" letter-spacing="1.2">THE CORE REPLICATION HABIT</text>
        <text x="142" y="274" font-size="34" font-weight="800" fill="#ffffff">A mismatch is the START of an investigation—never an instant accusation.</text>

        ${
          showCard
            ? `
          <rect x="96" y="355" width="1570" height="510" rx="18" fill="#ffffff" stroke="#10b981" stroke-width="3"/>
          <rect x="96" y="355" width="1570" height="72" rx="18" fill="#dcfce7"/>
          <text x="140" y="402" font-size="26" font-weight="800" fill="#15803d">Disagreement 1 — Refined Model CFI &amp; RMSEA (p. 130)   →   EXPLAINED (NOT AN AUTHOR ERROR)</text>

          <rect x="140" y="465" width="690" height="165" rx="14" fill="#f8fafc" stroke="#cbd5e1"/>
          <text x="172" y="510" font-size="18" font-weight="700" fill="#475569">PRINTED IN ABBOTT (2010)</text>
          <text x="172" y="560" font-size="32" font-weight="800" fill="#0f172a">CFI = .954 · RMSEA = .046</text>
          <text x="172" y="602" font-size="19" fill="#475569">Mplus 5.2 MLR (robust scaling factor c = 1.463)</text>

          <rect x="866" y="465" width="756" height="165" rx="14" fill="#f8fafc" stroke="#cbd5e1"/>
          <text x="898" y="510" font-size="18" font-weight="700" fill="#475569">OUR MATRIX REFIT (LAVAAN / OPENMX)</text>
          <text x="898" y="560" font-size="32" font-weight="800" fill="#0f172a">CFI = .939 · RMSEA = .072</text>
          <text x="898" y="602" font-size="19" fill="#475569">Normal-theory Wishart ML on Table 3.2 correlation matrix</text>

          <rect x="140" y="665" width="1482" height="160" rx="14" fill="#eff6ff" stroke="#bfdbfe"/>
          <text x="174" y="714" font-size="22" font-weight="800" fill="#1e3a8a">Why Testing Hypothesis 1 (Our Own Estimator) Matters:</text>
          <text x="174" y="756" font-size="21" fill="#1e40af">Mplus MLR adjusts for non-normal survey responses using raw item-level data. A printed correlation matrix</text>
          <text x="174" y="790" font-size="21" fill="#1e40af">cannot carry raw-data kurtosis—so the CFI/RMSEA shift is a known estimator limit, not a mistake in the thesis.</text>
        `
            : ""
        }
      `,
    });
  }

  if (stepId === "11a" || stepId === "11b") {
    const showSelfFix = stepId === "11b";
    return frameSvg({
      eyebrow: "Tab 3 · Discrepancies & Self-Correction",
      headline: "Honest Reporting Cuts Both Ways: Their Arithmetic & Ours",
      subline: "Disagreements 2 & 3 of 3",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="168" width="1570" height="335" rx="18" fill="#ffffff" stroke="#ef4444" stroke-width="3"/>
        <rect x="96" y="168" width="1570" height="66" rx="18" fill="#fee2e2"/>
        <text x="140" y="212" font-size="25" font-weight="800" fill="#b91c1c">Disagreement 2 — Page 131 General-Factor Difference   →   OPEN DISCREPANCY</text>
        <text x="140" y="282" font-size="26" font-weight="700" fill="#0f172a">Printed:  χ²(2) = −21.803      vs.      Documented Satorra–Bentler:  χ²(1) = +7.231</text>
        <text x="140" y="334" font-size="22" fill="#334155">• Printed model degrees of freedom are 179 and 178 (difference = 1, not 2), and neither formula yields −21.803.</text>
        <text x="140" y="378" font-size="22" font-weight="700" fill="#0f766e">• Calibrated takeaway: Real printed discrepancy—yet the substantive conclusion (general factor fits worse) still holds.</text>
        <text x="140" y="422" font-size="20" fill="#475569">• Never overclaim: report the exact arithmetic gap without exaggerating its impact on the thesis conclusions.</text>

        ${
          showSelfFix
            ? `
          <rect x="96" y="540" width="1570" height="350" rx="18" fill="#ffffff" stroke="#2563eb" stroke-width="3"/>
          <rect x="96" y="540" width="1570" height="66" rx="18" fill="#dbeafe"/>
          <text x="140" y="584" font-size="25" font-weight="800" fill="#1d4ed8">Disagreement 3 — Page 130 Scaled Difference (CORRECTIONS.md)   →   OUR SELF-CORRECTION</text>
          <text x="140" y="652" font-size="25" font-weight="700" fill="#0f172a">Printed: χ²(3) = 52.457   ·   (T₀ − T₁)/c_d = 52.4568   ·   Documented (T₀c₀ − T₁c₁)/c_d = 74.3889</text>
          <text x="140" y="704" font-size="22" fill="#334155">• Our first replication draft misidentified (T₀ − T₁)/c_d as the documented Satorra &amp; Bentler (2001) formula.</text>
          <text x="140" y="748" font-size="22" fill="#334155">• Re-checking our own formula caught the mistake and separated the two quotients in exact decimal arithmetic.</text>
          <text x="140" y="796" font-size="22" font-weight="700" fill="#1d4ed8">• Logged openly in CORRECTIONS.md &amp; thesis.yaml—modeling real scientific integrity for students.</text>
        `
            : ""
        }
      `,
    });
  }

  return null;
}

async function renderFramePng(stepId, activeStage, progressFrac, elapsedSec, presenterBadgeBuf, outPath) {
  const pureSvg = buildStepSvg(stepId, activeStage, progressFrac, elapsedSec);
  if (pureSvg) {
    const base = await sharp(Buffer.from(pureSvg)).png().toBuffer();
    await sharp(base)
      .composite([{ input: presenterBadgeBuf, left: 1690, top: 760 }])
      .png()
      .toFile(outPath);
    return;
  }

  // Composite dashboard / real-scan frames
  if (stepId === "06a" || stepId === "06b") {
    const spotlight =
      stepId === "06a"
        ? `<rect x="282" y="502" width="1200" height="196" rx="14" fill="none" stroke="#10b981" stroke-width="5"/>
           <rect x="96" y="132" width="1570" height="74" rx="12" fill="#dcfce7" stroke="#86efac"/>
           <text x="128" y="164" font-size="20" font-weight="800" fill="#15803d">Verified Quantitative Chapters Highlighted</text>
           <text x="128" y="192" font-size="18" fill="#166534">Chapter 3 (9 Appendix J models) and Chapter 4 (rival models &amp; Table 4.1 validity) are both green and verified.</text>`
        : `<rect x="282" y="708" width="598" height="194" rx="14" fill="none" stroke="#f59e0b" stroke-width="5"/>
           <rect x="96" y="132" width="1570" height="74" rx="12" fill="#fef3c7" stroke="#fcd34d"/>
           <text x="128" y="164" font-size="20" font-weight="800" fill="#b45309">Qualitative Chapter Explicitly Tracked (Never Silently Omitted)</text>
           <text x="128" y="192" font-size="18" fill="#92400e">Research Question 4 (qualitative interviews) stays visible on the board as out of statistical scope.</text>`;

    const baseSvg = frameSvg({
      eyebrow: "Tab 1 · Chapters Board",
      headline: "Account for the Whole Dissertation — Not One Convenient Table",
      subline: "Abbott (2010) Live View",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="220" width="1570" height="742" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      `,
    });
    const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}</style>${spotlight}</svg>`;
    const dashBuf = await sharp(join(DOCS_IMG, "abbott-01-chapters.svg"))
      .resize(1536, 710, { fit: "contain", background: "#f5f7fb" })
      .png()
      .toBuffer();

    const base = await sharp(Buffer.from(baseSvg)).png().toBuffer();
    await sharp(base)
      .composite([
        { input: dashBuf, left: 112, top: 236 },
        { input: Buffer.from(overlaySvg), left: 0, top: 0 },
        { input: presenterBadgeBuf, left: 1690, top: 760 },
      ])
      .png()
      .toFile(outPath);
    return;
  }

  if (stepId === "07a" || stepId === "07b") {
    const banner =
      stepId === "07a"
        ? `<rect x="96" y="132" width="1570" height="74" rx="12" fill="#dcfce7" stroke="#86efac"/>
           <text x="128" y="164" font-size="20" font-weight="800" fill="#15803d">Every Table Is Sealed With a Digital Fingerprint</text>
           <text x="128" y="192" font-size="18" fill="#166534">All 4 CSV outputs (comparison.csv, matrix_checks.csv, satorra_printed.csv) currently match their pinned fingerprints.</text>`
        : `<rect x="96" y="132" width="1570" height="74" rx="12" fill="#fee2e2" stroke="#fca5a5"/>
           <text x="128" y="164" font-size="20" font-weight="800" fill="#b91c1c">Rerun Mplus or R and Forget to Update Table 3? Instant STALE Alert!</text>
           <text x="128" y="192" font-size="18" fill="#991b1b">Even a single changed digit flips that chapter red before outdated numbers ever reach your committee.</text>`;

    const baseSvg = frameSvg({
      eyebrow: "Tab 2 · Exhibit Freshness",
      headline: "Stop Stale Tables Before They Reach Your Advisor",
      subline: "Digital fingerprints on every CSV",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `<rect x="96" y="220" width="1570" height="742" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>`,
    });
    const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}</style>${banner}</svg>`;
    const dashBuf = await sharp(join(DOCS_IMG, "abbott-02-staleness.svg"))
      .resize(1536, 710, { fit: "contain", background: "#f5f7fb" })
      .png()
      .toBuffer();

    const base = await sharp(Buffer.from(baseSvg)).png().toBuffer();
    await sharp(base)
      .composite([
        { input: dashBuf, left: 112, top: 236 },
        { input: Buffer.from(overlaySvg), left: 0, top: 0 },
        { input: presenterBadgeBuf, left: 1690, top: 760 },
      ])
      .png()
      .toFile(outPath);
    return;
  }

  if (stepId === "08a" || stepId === "08b") {
    const showRescue = stepId === "08b";
    const baseSvg = frameSvg({
      eyebrow: "Sufficient Statistics Rescue",
      headline: "No Mplus License? No Raw Student Data? You Are Not Stuck.",
      subline: "Table 3.2 (N = 296)",
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <rect x="96" y="160" width="1570" height="150" rx="18" fill="#fef3c7" stroke="#f59e0b" stroke-width="2.5"/>
        <text x="140" y="216" font-size="20" font-weight="800" fill="#b45309">THE CLASSIC METHODS-SEMINAR BLOCKER</text>
        <text x="140" y="266" font-size="30" font-weight="800" fill="#0f172a">Abbott (2010) used Mplus 5.2 on raw survey data that is no longer archived.</text>

        ${
          showRescue
            ? `
          <rect x="96" y="348" width="840" height="540" rx="18" fill="#ffffff" stroke="#10b981" stroke-width="3"/>
          <rect x="96" y="348" width="840" height="62" rx="18" fill="#dcfce7"/>
          <text x="136" y="388" font-size="22" font-weight="800" fill="#15803d">Missing Raw Data ≠ Missing Evidence</text>
          <text x="136" y="458" font-size="23" font-weight="700" fill="#0f172a">Table 3.2 Prints Full Sufficient Statistics (N = 296)</text>
          <text x="136" y="506" font-size="21" fill="#334155">• Complete 37 × 37 item correlation matrix + item SDs</text>
          <text x="136" y="548" font-size="21" fill="#334155">• Verified positive-definite (min eigenvalue = 0.0851)</text>
          <text x="136" y="590" font-size="21" fill="#334155">• KMO sampling adequacy = 0.925 (printed .93)</text>
          <rect x="136" y="640" width="760" height="205" rx="14" fill="#f0fdfa" stroke="#99f6e4"/>
          <text x="166" y="684" font-size="19" font-weight="800" fill="#0f766e">Logged Transparently in Blocker Ledger</text>
          <text x="166" y="724" font-size="20" fill="#0f172a">Original: Mplus 5.2 (MLR on raw data)</text>
          <text x="166" y="762" font-size="20" fill="#0f172a">Fallback: Free R packages (lavaan + OpenMx)</text>
          <text x="166" y="800" font-size="20" font-weight="700" fill="#0f766e">Decision &amp; limits recorded—never hidden silently</text>

          <rect x="970" y="348" width="696" height="540" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
          <text x="1006" y="398" font-size="22" font-weight="800" fill="#0f172a">Original Printed Excerpt (Abbott 2010, p. 130)</text>
          <text x="1006" y="428" font-size="17" fill="#475569">Refined CFA fit &amp; Satorra–Bentler test line</text>
          <rect x="1006" y="454" width="624" height="390" rx="12" fill="#f8fafc" stroke="#cbd5e1"/>
        `
            : ""
        }
      `,
    });

    const base = await sharp(Buffer.from(baseSvg)).png().toBuffer();
    const layers = [];
    if (showRescue) {
      const refinedCrop = await sharp(join(ABBOTT_FIGURES, "refined_fit.png"))
        .resize(600, 360, { fit: "contain", background: "#ffffff" })
        .png()
        .toBuffer();
      layers.push({ input: refinedCrop, left: 1018, top: 468 });
    }
    layers.push({ input: presenterBadgeBuf, left: 1690, top: 760 });
    await sharp(base).composite(layers).png().toFile(outPath);
    return;
  }

  if (stepId === "12a" || stepId === "12b") {
    if (stepId === "12a") {
      const baseSvg = frameSvg({
        eyebrow: "Tab 4 · Committee Deliverable",
        headline: "One Plain-English Verification Appendix Ready to Share",
        subline: "VERIFICATION-APPENDIX.md",
        activeStage,
        progressFrac,
        elapsedSec,
        body: `
          <rect x="96" y="132" width="1570" height="74" rx="12" fill="#eff6ff" stroke="#bfdbfe"/>
          <text x="128" y="164" font-size="20" font-weight="800" fill="#1e3a8a">Everything an Advisor, Committee Member, or Referee Needs in One File</text>
          <text x="128" y="192" font-size="18" fill="#1e40af">Lists chapter coverage, pinned digital fingerprints, documented fallbacks, disagreements, and explicit unchecked scope.</text>
          <rect x="96" y="220" width="1570" height="742" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        `,
      });
      const dashBuf = await sharp(join(DOCS_IMG, "abbott-04-dossier.svg"))
        .resize(1536, 710, { fit: "contain", background: "#f5f7fb" })
        .png()
        .toBuffer();
      const base = await sharp(Buffer.from(baseSvg)).png().toBuffer();
      await sharp(base)
        .composite([
          { input: dashBuf, left: 112, top: 236 },
          { input: presenterBadgeBuf, left: 1690, top: 760 },
        ])
        .png()
        .toFile(outPath);
      return;
    }

    // 12b: Outro & Classroom Rubric
    const outroSvg = frameSvg({
      dark: true,
      activeStage,
      progressFrac,
      elapsedSec,
      body: `
        <text x="120" y="135" font-size="20" font-weight="700" fill="#6ee7b7" letter-spacing="2">READY FOR YOUR THESIS OR GRADUATE SEMINAR</text>
        <text x="120" y="218" font-size="56" font-weight="800" fill="#ffffff">Grade on Careful Calibration —</text>
        <text x="120" y="288" font-size="56" font-weight="800" fill="#38bdf8">Not on "Bugs Found"</text>

        <rect x="120" y="352" width="760" height="370" rx="18" fill="#ffffff" fill-opacity="0.08" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="2"/>
        <text x="160" y="408" font-size="22" font-weight="800" fill="#7dd3fc">1-WEEK GRADUATE METHODS LAB</text>
        <text x="160" y="464" font-size="23" fill="#f8fafc">1. Pick a thesis or CFA paper with a printed matrix</text>
        <text x="160" y="514" font-size="23" fill="#f8fafc">2. Account for every chapter (including qualitative)</text>
        <text x="160" y="564" font-size="23" fill="#f8fafc">3. Test your own assumptions on any mismatch</text>
        <text x="160" y="614" font-size="23" fill="#f8fafc">4. Submit VERIFICATION-APPENDIX.md</text>

        <rect x="920" y="352" width="740" height="370" rx="18" fill="#ffffff" fill-opacity="0.08" stroke="#10b981" stroke-opacity="0.55" stroke-width="2"/>
        <text x="960" y="408" font-size="22" font-weight="800" fill="#6ee7b7">FREE &amp; MIT OPEN SOURCE ON GITHUB</text>
        <text x="960" y="472" font-size="25" font-weight="700" class="mono" fill="#ffffff">github.com/alectionary/thesis-workbench</text>
        <text x="960" y="520" font-size="25" font-weight="700" class="mono" fill="#7dd3fc">github.com/alectionary/pubbug</text>
        <text x="960" y="592" font-size="21" fill="#cbd5e1">Includes the runnable Abbott (2010) workspace</text>
        <text x="960" y="628" font-size="21" fill="#cbd5e1">and a synthetic in-progress psychometrics demo.</text>
        <text x="960" y="676" font-size="20" font-weight="700" fill="#6ee7b7">100% Local · Zero Cloud Upload · Node 22+</text>
      `,
    });
    const base = await sharp(Buffer.from(outroSvg)).png().toBuffer();
    await sharp(base)
      .composite([{ input: presenterBadgeBuf, left: 1690, top: 760 }])
      .png()
      .toFile(outPath);
  }
}

export async function renderAllV2Frames(timingManifest) {
  await mkdir(FRAMES_DIR, { recursive: true });
  const presenterBadgeBuf = await buildCircularPresenterBadge();

  const totalDur = timingManifest.totalDuration;
  for (const beat of timingManifest.beats) {
    for (const step of beat.steps) {
      const progressFrac = totalDur > 0 ? Math.min(1, (step.startSec + step.durationSec * 0.5) / totalDur) : 0;
      const outPath = join(FRAMES_DIR, `${step.id}.png`);
      await renderFramePng(
        step.id,
        beat.stage,
        progressFrac,
        step.startSec,
        presenterBadgeBuf,
        outPath,
      );
    }
  }
  console.log(`Rendered all V2 progressive-reveal frames into ${FRAMES_DIR}`);
}

const isDirectRun = process.argv[1]?.endsWith("build-walkthrough-v2.mjs");
if (isDirectRun) {
  await mkdir(V2_DIR, { recursive: true });
  await writeFile(join(V2_DIR, "beats.json"), `${JSON.stringify(BEATS, null, 2)}\n`, "utf8");
  console.log(`Wrote ${BEATS.length} beats metadata to ${join(V2_DIR, "beats.json")}`);
}
