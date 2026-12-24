#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V3_DIR = join(MEDIA_DIR, "v3");
const CAPTURES_DIR = join(V3_DIR, "captures");
const FRAMES_DIR = join(V3_DIR, "frames");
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
  { id: "setup", label: "SETUP" },
  { id: "firstlook", label: "FIRST LOOK" },
  { id: "tab1", label: "TAB 1: CHAPTERS" },
  { id: "tab2", label: "TAB 2: DATA & CSVs" },
  { id: "tab3", label: "TAB 3: TRIAGE" },
  { id: "whowrong", label: "WHO WAS WRONG?" },
  { id: "export", label: "EXPORT & START" },
];

export const V3_BEATS = [
  {
    id: "01-setup",
    stageIndex: 0,
    chapterTitle: "What You Need (Works Identically on Mac & Windows)",
    narration:
      "If you are a graduate student or professor used to S P S S, Mplus, or Word, you have probably never heard of PubBug — and you do not need to be a programmer to use this. PubBug is a free, open-source spellchecker for statistics that runs completely offline on your laptop, and Thesis Workbench is the friendly local browser dashboard wrapped around it. Everything works identically on Mac, Windows, or Linux. All you install is the free Node.js runtime, then place two folders side by side on your computer: pubbug and thesis-workbench.",
    steps: [
      { id: "01a", weight: 0.36, kind: "setup", reveal: 1 },
      { id: "01b", weight: 0.34, kind: "setup", reveal: 2 },
      { id: "01c", weight: 0.30, kind: "setup", reveal: 3 },
    ],
  },
  {
    id: "02-commands",
    stageIndex: 0,
    chapterTitle: "The Exact Two Commands You Type — And What Happens",
    narration:
      "Let's literally begin from scratch. Open Terminal on a Mac, or PowerShell on Windows, step into the thesis-workbench folder, and type just two commands. First: node bin/thesis-check.mjs check --dir examples/abbott-2010. That runs PubBug offline across Daniel Abbott's 2010 psychometrics dissertation and prints a quick status check in your terminal. Second: node bin/thesis-check.mjs ui --dir examples/abbott-2010 --open. A private server starts at 127.0.0.1 port 4321, nothing leaves your computer, and your browser opens automatically.",
    steps: [
      { id: "02a", weight: 0.45, kind: "terminal", reveal: 1 },
      { id: "02b", weight: 0.55, kind: "terminal", reveal: 2 },
    ],
  },
  {
    id: "03-first-look",
    stageIndex: 1,
    chapterTitle: "First Look at the Browser Screen (127.0.0.1:4321)",
    narration:
      "Here is the exact browser window that opens. You never have to touch the terminal again to explore your dissertation. Right at the top is a blue privacy banner confirming everything stays on 127.0.0.1 with network access locked off. Below it are four numbered workflow tabs — Chapters, Staleness and Compute, Issues and Disagreements, and Defense Dossier — plus five summary counters and a blue Check All Chapters button in the top right.",
    steps: [
      { id: "03a", weight: 0.44, kind: "capture", img: "01-tab1-chapters.png", mode: "first-look-top" },
      { id: "03b", weight: 0.56, kind: "capture", img: "01-tab1-chapters.png", mode: "first-look-nav" },
    ],
  },
  {
    id: "04-tab1-chapters",
    stageIndex: 2,
    chapterTitle: "Tab 1: Chapters, Out-of-Scope Phases & Preview Source",
    narration:
      "On Tab 1, you see one card for each part of Abbott's 2010 creative self-efficacy dissertation. Chapter 3 covers the nine Mplus confirmatory factor models, Chapter 4 covers the rival parsimony models and validity correlations, and notice the third card: Research Question 4 is a qualitative interview phase, kept openly visible as out of scope instead of quietly left out. Click Preview Source on any card, and a pop-up opens right in the browser so you can inspect the exact text and printed statistics without hunting through folders.",
    steps: [
      { id: "04a", weight: 0.54, kind: "capture", img: "01-tab1-chapters.png", mode: "tab1-cards" },
      { id: "04b", weight: 0.46, kind: "capture", img: "02-tab1-preview-source.png", mode: "tab1-preview" },
    ],
  },
  {
    id: "05-tab2-freshness",
    stageIndex: 3,
    chapterTitle: "Tab 2: Digital Fingerprints & Declared Compute Jobs",
    narration:
      "Next, click Tab 2: Staleness and Compute. Every thesis writer knows the fear of editing an analysis script and accidentally leaving last month's numbers inside a manuscript table. Here, each exhibit is linked to the exact output CSV that generated it, with a green IN_SYNC fingerprint. Below that sits the declared R refit script — covering all nine of nine Appendix J models — which never runs silently behind your back. And right on the right edge of every row is a Preview Table button.",
    steps: [
      { id: "05a", weight: 0.52, kind: "capture", img: "03-tab2-staleness.png", mode: "tab2-bindings" },
      { id: "05b", weight: 0.48, kind: "capture", img: "03-tab2-staleness.png", mode: "tab2-jobs" },
    ],
  },
  {
    id: "06-tab2-comparison",
    stageIndex: 3,
    chapterTitle: "Clicking Preview Table: All 9 CFA Models Side-by-Side",
    narration:
      "Watch what happens when you click Preview Table on outputs/comparison.csv. You do not need to open Excel or R to see what replicated. The workbench displays all nine Abbott models side-by-side — published versus computed. Look at the degrees of freedom columns: 536, 179, 311, 326, 327, 181, 178, 326, 326 — all nine match identically, proving the model structures are right. Look at S R M R: point zero five seven printed versus point zero five seven eight computed. Only C F I and R M S E A shift slightly, and that leads straight to Tab 3.",
    steps: [
      { id: "06a", weight: 0.52, kind: "capture", img: "04-tab2-comparison-csv.png", mode: "tab2-csv-df" },
      { id: "06b", weight: 0.48, kind: "capture", img: "04-tab2-comparison-csv.png", mode: "tab2-csv-fit" },
    ],
  },
  {
    id: "07-tab3-triage",
    stageIndex: 4,
    chapterTitle: "Tab 3: What the Tool Tells You vs. What You Decide",
    narration:
      "Click Tab 3: Issues, Disagreements and Blockers. Right at the top is a yellow guide explaining an essential boundary. The tool automatically flags numeric mismatches and puts your computed values next to the printed draft. What the tool does not do is guess who made a mistake. Instead, every disagreement card requires you to test Hypothesis 1 — could our own code or estimator explain this — before Hypothesis 2, blaming the dissertation. And look on the right side of the first card: the actual cropped image of Abbott page 130 lives right inside the screen so you can verify every digit side by side.",
    steps: [
      { id: "07a", weight: 0.45, kind: "capture", img: "06-tab3-triage-and-card1.png", mode: "tab3-banner" },
      { id: "07b", weight: 0.55, kind: "capture", img: "06-tab3-triage-and-card1.png", mode: "tab3-card1" },
    ],
  },
  {
    id: "08-tab3-general",
    stageIndex: 5,
    chapterTitle: "Real Open Discrepancy on Page 131 (With Embedded Page Crop)",
    narration:
      "Scroll down on Tab 3 to the second card: the general-factor chi-square difference on page 131. Again, the cropped page from Abbott's dissertation sits right beside the numbers. The printed text reports chi-square with 2 degrees of freedom equals minus 21.803. Our Hypothesis 1 tested whether any alternative formula could reproduce minus 21.803 — and it was refuted, because the printed model degrees of freedom are 179 and 178, a difference of 1, giving plus 7.231. So we log it honestly in red as Open, while noting that Abbott's substantive conclusion still holds.",
    steps: [
      { id: "08a", weight: 0.50, kind: "capture", img: "07-tab3-card2-general.png", mode: "tab3-card2-crop" },
      { id: "08b", weight: 0.50, kind: "capture", img: "07-tab3-card2-general.png", mode: "tab3-card2-verdict" },
    ],
  },
  {
    id: "09-self-correction",
    stageIndex: 5,
    chapterTitle: "How We Caught Our Own Mistake (Tool Output + Hypothesis 1)",
    narration:
      "Now here is a fair question: when a replication finds a mistake, how do you know it was our mistake and not the author's? The tool does not magically tell you that. Look at what actually happened. Clicking Preview Table on satorra_printed.csv showed two exact numbers: 52.4568 and 74.3889. Because Card 3 forced us to test Hypothesis 1 — check our own work first — we checked Satorra and Bentler 2001 and caught that our own first note had mislabeled which quotient was the documented formula. We recorded that self-correction right in the card, and right below it in Blockers, clicking View Source Page Crop even opens Abbott's printed Table 3.2 correlation matrix.",
    steps: [
      { id: "09a", weight: 0.34, kind: "capture", img: "05-tab2-satorra-csv.png", mode: "satorra-csv" },
      { id: "09b", weight: 0.42, kind: "capture", img: "08-tab3-card3-self-fix.png", mode: "tab3-card3" },
      { id: "09c", weight: 0.24, kind: "capture", img: "09-tab3-table32-crop.png", mode: "tab3-table32" },
    ],
  },
  {
    id: "10-tab4-dossier",
    stageIndex: 6,
    chapterTitle: "Tab 4: Exporting Your Committee Verification Appendix",
    narration:
      "Finally, click Tab 4: Defense Dossier. Everything you just inspected — verified chapters, SHA-256 exhibit fingerprints, the nine-model compute job, all three disagreements, and explicit out-of-scope boundaries like Research Question 4 — is compiled automatically into a clean Markdown appendix. Click Copy Markdown or the blue Download button, and you have a single transparent verification record ready for your dissertation committee or a methods seminar grade.",
    steps: [
      { id: "10a", weight: 0.50, kind: "capture", img: "10-tab4-dossier.png", mode: "tab4-preview" },
      { id: "10b", weight: 0.50, kind: "capture", img: "10-tab4-dossier.png", mode: "tab4-download" },
    ],
  },
  {
    id: "11-your-thesis",
    stageIndex: 6,
    chapterTitle: "Run the Exact Same 3 Commands on Your Own Thesis",
    narration:
      "To run this on your own unpublished dissertation or a student's class paper, the workflow is the exact same three commands on Mac or Windows: init inside your thesis folder to scan your chapters into thesis.yaml, check to run PubBug offline, and ui with --open to review every table, page crop, and hypothesis in your browser. Everything is MIT-licensed, completely local, and linked below so you can try the Abbott 2010 example yourself in two minutes.",
    steps: [
      { id: "11a", weight: 0.50, kind: "outro", reveal: 1 },
      { id: "11b", weight: 0.50, kind: "outro", reveal: 2 },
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
  <text x="104" y="${barY + 23}" font-size="11.5" font-weight="800" letter-spacing="0.14em" fill="#64748b">WALKTHROUGH MISSION TIMELINE</text>
  <rect x="1726" y="${barY + 20}" width="136" height="44" rx="10" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <text x="1794" y="${barY + 48}" text-anchor="middle" font-size="20" font-weight="800" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">${esc(fmtClock(clockSec))}</text>
  <line x1="${trackX1}" y1="${trackY}" x2="${trackX2}" y2="${trackY}" stroke="#1e293b" stroke-width="5" stroke-linecap="round" />
  <line x1="${trackX1}" y1="${trackY}" x2="${trackX1 + fillW}" y2="${trackY}" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" />
  ${nodes}`;
}

function headerBar(stageLabel, title, rightPill = "100% LOCAL · MAC & WINDOWS") {
  return `
  <rect x="0" y="0" width="${W}" height="82" fill="#091022" />
  <line x1="0" y1="82" x2="${W}" y2="82" stroke="#1e293b" stroke-width="1.5" />
  <rect x="44" y="21" width="40" height="40" rx="10" fill="#1d4ed8" />
  <text x="64" y="48" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">TW</text>
  <text x="100" y="38" font-size="12" font-weight="800" letter-spacing="0.14em" fill="#38bdf8">${esc(stageLabel)}</text>
  <text x="100" y="65" font-size="25" font-weight="800" fill="#f8fafc">${esc(title)}</text>
  <rect x="1578" y="24" width="298" height="34" rx="17" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <circle cx="1598" cy="41" r="4.5" fill="#22c55e" />
  <text x="1612" y="46" font-size="13" font-weight="700" fill="#bae6fd">${esc(rightPill)}</text>`;
}

function calloutBox({ x, y, w, title, body, accent = "#38bdf8", stepNum = "" }) {
  const lines = wrapLines(body, Math.floor((w - 44) / 10.5));
  const h = 58 + lines.length * 26;
  return `
  <g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#0b1326" fill-opacity="0.95" stroke="${accent}" stroke-width="2.5" />
    ${stepNum ? `<rect x="${x + 16}" y="${y + 14}" width="32" height="28" rx="8" fill="${accent}" />
      <text x="${x + 32}" y="${y + 33}" text-anchor="middle" font-size="16" font-weight="800" fill="#04101f">${esc(stepNum)}</text>` : ""}
    <text x="${x + (stepNum ? 60 : 20)}" y="${y + 34}" font-size="19" font-weight="800" fill="#ffffff">${esc(title)}</text>
    ${lines.map((l, i) => `<text x="${x + 20}" y="${y + 66 + i * 26}" font-size="16.5" fill="#cbd5e1">${esc(l)}</text>`).join("\n")}
  </g>`;
}

function renderSetupScene(reveal) {
  const c1 = reveal >= 1
    ? `<rect x="76" y="138" width="548" height="340" rx="18" fill="#111c36" stroke="#38bdf8" stroke-width="2.5" />
       <text x="110" y="182" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#38bdf8">1 · WHAT PUBBUG ACTUALLY IS</text>
       <text x="110" y="226" font-size="28" font-weight="800" fill="#ffffff">A Spellchecker for Statistics</text>
       <text x="110" y="274" font-size="19" fill="#cbd5e1">• Checks reported t, F, chi-square, and p values</text>
       <text x="110" y="310" font-size="19" fill="#cbd5e1">• Catches table sum &amp; percentage slips</text>
       <text x="110" y="346" font-size="19" fill="#cbd5e1">• Flags sample-size N drift across chapters</text>
       <text x="110" y="394" font-size="17" font-weight="700" fill="#86efac">Free · Open-source · Runs 100% offline</text>
       <text x="110" y="424" font-size="16" fill="#94a3b8">No prior knowledge of PubBug required.</text>`
    : "";

  const c2 = reveal >= 2
    ? `<rect x="664" y="138" width="548" height="340" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2.5" />
       <text x="698" y="182" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#4ade80">2 · WORKS ON MAC, WINDOWS &amp; LINUX</text>
       <text x="698" y="226" font-size="28" font-weight="800" fill="#ffffff">One Free Installer: Node.js 22+</text>
       <text x="698" y="274" font-size="19" fill="#cbd5e1">• Download from nodejs.org (Mac or Windows)</text>
       <text x="698" y="310" font-size="19" fill="#cbd5e1">• Zero extra npm packages to configure</text>
       <text x="698" y="346" font-size="19" fill="#cbd5e1">• Optional: R (lavaan) only if refitting models</text>
       <text x="698" y="394" font-size="17" font-weight="700" fill="#fde68a">Same exact commands in Mac Terminal</text>
       <text x="698" y="424" font-size="17" font-weight="700" fill="#fde68a">and Windows PowerShell.</text>`
    : "";

  const c3 = reveal >= 3
    ? `<rect x="1252" y="138" width="584" height="340" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2.5" />
       <text x="1286" y="182" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">3 · SIMPLE 2-FOLDER LAYOUT</text>
       <text x="1286" y="226" font-size="28" font-weight="800" fill="#ffffff">Put Two Folders Side-by-Side</text>
       <rect x="1286" y="254" width="516" height="190" rx="12" fill="#070d1a" stroke="#334155" stroke-width="1.5" />
       <text x="1312" y="294" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">Documents/dissertation-check/</text>
       <text x="1312" y="334" font-size="20" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">  ├── pubbug/              (the checker)</text>
       <text x="1312" y="374" font-size="20" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">  └── thesis-workbench/    (the dashboard)</text>
       <text x="1312" y="418" font-size="16" fill="#cbd5e1">Auto-discovered automatically — no env vars!</text>`
    : "";

  const bottomBanner = reveal >= 2
    ? `<rect x="76" y="520" width="1570" height="170" rx="18" fill="#0f172a" stroke="#1e3a8a" stroke-width="2" />
       <text x="116" y="570" font-size="15" font-weight="800" letter-spacing="0.1em" fill="#38bdf8">BUILT FOR GRAD STUDENTS &amp; PROFESSORS WHO LIVE IN SPSS, MPLUS, OR WORD</text>
       <text x="116" y="618" font-size="25" font-weight="700" fill="#f8fafc">You type two short lines once — then click through everything in a normal browser window.</text>
       <text x="116" y="658" font-size="19" fill="#94a3b8">Your unpublished chapters, datasets, and tables never upload anywhere (locked to 127.0.0.1).</text>`
    : "";

  return `${c1}\n${c2}\n${c3}\n${bottomBanner}`;
}

function renderTerminalScene(reveal) {
  const step1 = `
  <rect x="76" y="122" width="1578" height="364" rx="16" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <rect x="76" y="122" width="1578" height="44" rx="16" fill="#172033" />
  <circle cx="106" cy="144" r="7" fill="#ef4444" /><circle cx="130" cy="144" r="7" fill="#f59e0b" /><circle cx="154" cy="144" r="7" fill="#22c55e" />
  <text x="184" y="150" font-size="15" font-weight="700" fill="#cbd5e1">Mac Terminal  /  Windows PowerShell  —  Step 1: Run Offline Check</text>
  <text x="110" y="210" font-size="23" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">$ cd thesis-workbench</text>
  <text x="110" y="252" font-size="23" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">$ node bin/thesis-check.mjs check --dir examples/abbott-2010</text>
  <line x1="110" y1="278" x2="1610" y2="278" stroke="#1e293b" stroke-width="1.5" />
  <text x="110" y="316" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#e2e8f0">Checked 3 chapter(s) with PubBug 0.1.0 (8deb222739bac359)</text>
  <text x="110" y="356" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#86efac">  CLEAN    ch3-cfa-models       flags=0   stale=0</text>
  <text x="110" y="392" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#86efac">  CLEAN    ch4-rivals-validity  flags=0   stale=0</text>
  <text x="110" y="428" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#fcd34d">  CLEAN    rq4-interviews       flags=0   stale=0   (out-of-scope phase accounted for)</text>`;

  const step2 = reveal >= 2
    ? `
  <rect x="76" y="516" width="1578" height="360" rx="16" fill="#0b1220" stroke="#22c55e" stroke-width="2.5" />
  <rect x="76" y="516" width="1578" height="44" rx="16" fill="#14291f" />
  <circle cx="106" cy="538" r="7" fill="#ef4444" /><circle cx="130" cy="538" r="7" fill="#f59e0b" /><circle cx="154" cy="538" r="7" fill="#22c55e" />
  <text x="184" y="544" font-size="15" font-weight="700" fill="#bbf7d0">Step 2: Launch the Local Dashboard (Auto-Opens Your Browser)</text>
  <text x="110" y="606" font-size="24" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">$ node bin/thesis-check.mjs ui --dir examples/abbott-2010 --open</text>
  <line x1="110" y1="632" x2="1610" y2="632" stroke="#1e293b" stroke-width="1.5" />
  <text x="110" y="676" font-size="20" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#ffffff">Thesis Workbench UI is running locally at:  http://127.0.0.1:4321</text>
  <text x="110" y="716" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">Project folder:                             examples/abbott-2010</text>
  <text x="110" y="754" font-size="19" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">Privacy lock:                               127.0.0.1 only (nothing uploaded)</text>
  <text x="110" y="806" font-size="20" font-weight="700" fill="#86efac">→ Chrome, Safari, or Edge opens automatically. Everything next happens by clicking.</text>`
    : "";

  return `${step1}\n${step2}`;
}

function renderCaptureScene(step, captureUris) {
  // Real 1440x900 browser capture placed inside crisp desktop browser chrome on left/center,
  // leaving breathing room on right for progressive callout cards + bottom-right presenter PiP.
  const winX = 48;
  const winY = 104;
  const chromeH = 34;
  const imgW = 1280;
  const imgH = 800; // exact 1440:900 (16:10) aspect ratio!
  const imgY = winY + chromeH;
  const uri = captureUris[step.img];

  // Helper to convert 1440x900 native UI coords into 1920x1080 canvas coords
  const sx = imgW / 1440;
  const sy = imgH / 900;
  const spot = (ux, uy, uw, uh, color = "#38bdf8", label = "") => {
    const x = winX + ux * sx;
    const y = imgY + uy * sy;
    const w = uw * sx;
    const h = uh * sy;
    return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${color}" fill-opacity="0.10" stroke="${color}" stroke-width="4" />
    ${label ? `<rect x="${x}" y="${y - 30}" width="${Math.max(150, label.length * 10 + 24)}" height="28" rx="6" fill="${color}" />
      <text x="${x + 12}" y="${y - 11}" font-size="14" font-weight="800" fill="#04101f">${esc(label)}</text>` : ""}`;
  };

  let overlays = "";
  let sideCards = "";
  const rx = 1356;
  const rw = 520;

  if (step.mode === "first-look-top") {
    overlays = spot(140, 102, 1160, 88, "#38bdf8", "1. LOCAL PRIVACY BAR") +
      spot(1245, 22, 178, 48, "#22c55e", "CHECK ALL");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "Real Browser Window",
        body: "This is the exact page that opens at http://127.0.0.1:4321. Nothing leaves your laptop.",
      }) +
      calloutBox({
        x: rx, y: 310, w: rw, stepNum: "2", accent: "#22c55e",
        title: "One-Click Recheck",
        body: "Whenever you edit a chapter or table, click Check All Chapters — no terminal commands needed.",
      });
  } else if (step.mode === "first-look-nav") {
    overlays = spot(140, 194, 1160, 106, "#38bdf8", "4 WORKFLOW STEPS") +
      spot(140, 312, 1160, 134, "#f59e0b", "5 LIVE KPI COUNTERS") +
      spot(140, 464, 880, 44, "#a855f7", "4 CLICKABLE TABS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#a855f7",
        title: "Where You Navigate",
        body: "Click the 4 numbered steps or the 4 tabs: Chapters, Staleness & Compute, Issues & Blockers, and Defense Dossier.",
      }) +
      calloutBox({
        x: rx, y: 334, w: rw, stepNum: "4", accent: "#f59e0b",
        title: "At-a-Glance Health",
        body: "Chapters Verified (2/3), Deterministic Flags (0), Stale Exhibits (0), and Open Disagreements (1) stay live at the top.",
      });
  } else if (step.mode === "tab1-cards") {
    overlays = spot(144, 518, 760, 290, "#22c55e", "VERIFIED QUANTITATIVE CHAPTERS") +
      spot(914, 518, 378, 290, "#f59e0b", "RQ 4 KEPT VISIBLE (OUT OF SCOPE)");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Chapter-by-Chapter Scope",
        body: "Chapter 3 (9 CFA models) and Chapter 4 (rival parsimony & Table 4.1 validity) are verified and pinned.",
      }) +
      calloutBox({
        x: rx, y: 334, w: rw, stepNum: "2", accent: "#f59e0b",
        title: "No Quiet Omissions",
        body: "RQ 4 is a qualitative interview phase. It stays visible as Ready / Out of Scope instead of vanishing.",
      });
  } else if (step.mode === "tab1-preview") {
    overlays = spot(104, 62, 1232, 774, "#38bdf8", "INLINE CHAPTER SOURCE PREVIEW");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Click 'Preview Source'",
        body: "Reads chapters/ch3-measurement-models.md right inside the browser — showing every printed Appendix J fit index.",
      }) +
      calloutBox({
        x: rx, y: 334, w: rw, stepNum: "4", accent: "#22c55e",
        title: "Zero File Hunting",
        body: "Press Escape or Close (Esc) to return straight to your chapter cards.",
      });
  } else if (step.mode === "tab2-bindings") {
    overlays = spot(74, 272, 1292, 356, "#22c55e", "SHA-256 EXHIBIT FINGERPRINTS") +
      spot(1202, 336, 146, 278, "#38bdf8", "PREVIEW TABLE");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Stale-Table Prevention",
        body: "Each exhibit pins a SHA-256 fingerprint of its CSV output. If R or Mplus updates a CSV, it turns red STALE automatically.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "Click 'Preview Table'",
        body: "Inspect comparison.csv, matrix_checks.csv, or satorra_printed.csv without opening Excel or R.",
      });
  } else if (step.mode === "tab2-jobs") {
    overlays = spot(74, 676, 1292, 118, "#a855f7", "DECLARED R REFIT JOB (9 OF 9 MODELS)");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#a855f7",
        title: "Explicit Compute Jobs",
        body: "fit-models-r runs Rscript simulation/fit_models.R across all 9 of 9 Appendix J CFA designs.",
      }) +
      calloutBox({
        x: rx, y: 334, w: rw, stepNum: "4", accent: "#f59e0b",
        title: "Never Silent",
        body: "Compute jobs only run when you explicitly pass --approve in the terminal.",
      });
  } else if (step.mode === "tab2-csv-df") {
    overlays = spot(286, 314, 174, 392, "#22c55e", "9/9 DFs EXACT");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "DF_PUB vs. DF_OURS",
        body: "All nine CFA models match degrees of freedom identically (536, 179, 311, 326, 327, 181, 178, 326, 326).",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "Built-In Key Columns",
        body: "Automatically summarizes the 13 key published-vs-computed columns (or click Show All 31 Columns).",
      });
  } else if (step.mode === "tab2-csv-fit") {
    overlays = spot(872, 314, 210, 392, "#22c55e", "SRMR MATCHES") +
      spot(464, 314, 404, 392, "#f59e0b", "CFI / RMSEA SHIFT");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "SRMR Matches Closely",
        body: "Refined model SRMR is .057 printed vs. .0578 computed — confirming the covariance fit.",
      }) +
      calloutBox({
        x: rx, y: 334, w: rw, stepNum: "4", accent: "#f59e0b",
        title: "Why CFI & RMSEA Differ",
        body: "Refined CFI (.954 vs .9388) and RMSEA (.046 vs .0721) shift because Table 3.2 lacks raw-data kurtosis for MLR scaling (1.463).",
      });
  } else if (step.mode === "tab3-banner") {
    overlays = spot(78, 108, 1284, 206, "#f59e0b", "TOOL VS. HUMAN BOUNDARY");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#f59e0b",
        title: "What the Tool Does",
        body: "Automatically flags numeric mismatches (t/F/p, sums, N drift, stale CSVs) and shows computed vs. printed numbers.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "What YOU Decide",
        body: "The tool NEVER guesses who was wrong. It requires testing Hypothesis 1 (our code/assumptions) before Hypothesis 2 (the paper).",
      });
  } else if (step.mode === "tab3-card1") {
    overlays = spot(824, 616, 514, 224, "#38bdf8", "REAL ABBOTT P. 130 CROP INSIDE UI") +
      spot(100, 718, 706, 152, "#22c55e", "HYPOTHESIS 1 TESTED FIRST");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Page 130 Lives in the UI",
        body: "The cropped dissertation page sits directly inside the Disagreement Card (click it anytime to zoom full-screen).",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "4", accent: "#22c55e",
        title: "Verdict: EXPLAINED",
        body: "Hypothesis 1 confirmed: matrix ML lacks raw-data MLR scaling (1.463). Not an error in Abbott (2010).",
      });
  } else if (step.mode === "tab3-card2-crop") {
    overlays = spot(824, 204, 514, 320, "#38bdf8", "REAL ABBOTT P. 131 CROP") +
      spot(100, 200, 706, 98, "#ef4444", "PRINTED -21.803 VS +7.231");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#ef4444",
        title: "Card 2: General Factor (p. 131)",
        body: "Printed line reports Satorra-Bentler chi2(2) = -21.803 — visible right inside the embedded p. 131 crop.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "2", accent: "#38bdf8",
        title: "Hypothesis 1 Tested & Refuted",
        body: "Printed dfs are 179 and 178 (difference = 1, not 2), and neither formula yields -21.803.",
      });
  } else if (step.mode === "tab3-card2-verdict") {
    overlays = spot(100, 588, 706, 86, "#ef4444", "LOGGED HONESTLY AS OPEN");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#ef4444",
        title: "Honest 'OPEN' Status",
        body: "Without original Mplus loglikelihood output, we do not overclaim — we log the discrepancy transparently.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "4", accent: "#22c55e",
        title: "Substantive Finding Holds",
        body: "Under both printed and recomputed tests, the general-factor model still fits worse than the refined 7-factor model.",
      });
  } else if (step.mode === "satorra-csv") {
    overlays = spot(104, 330, 1232, 238, "#38bdf8", "REAL CSV MODAL: 52.4568 VS 74.3889");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "How Did We Know It Was Us?",
        body: "The tool did NOT guess! Clicking Preview Table on satorra_printed.csv printed BOTH quotients side-by-side: 52.4568 vs. 74.3889.",
      }) +
      calloutBox({
        x: rx, y: 378, w: rw, stepNum: "2", accent: "#f59e0b",
        title: "Prompted Hypothesis 1 Check",
        body: "That exact 3-decimal match (52.4568 -> 52.457) made us re-check Satorra & Bentler (2001) on our own notes.",
      });
  } else if (step.mode === "tab3-card3") {
    overlays = spot(100, 192, 706, 152, "#38bdf8", "HYPOTHESIS 1 CAUGHT OUR OWN SLIP") +
      spot(100, 488, 706, 76, "#22c55e", "SELF-CORRECTION LOGGED");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#22c55e",
        title: "Card 3: Our Self-Correction",
        body: "Hypothesis 1 confirmed our first note mislabeled (T0-T1)/cd as the documented Satorra-Bentler equation.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "4", accent: "#a855f7",
        title: "Recorded in CORRECTIONS.md",
        body: "Because the UI forces Hypothesis 1 first, mistakes by the replicator get caught and logged — not blamed on the author.",
      });
  } else if (step.mode === "tab3-table32") {
    overlays = spot(104, 224, 1232, 474, "#22c55e", "TABLE 3.2 SUFFICIENT STATISTICS CROP");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "5", accent: "#22c55e",
        title: "Click 'View Source Page Crop'",
        body: "Under Blockers on Tab 3, one click zooms straight into Abbott's printed Table 3.2 correlation matrix (N = 296).",
      });
  } else if (step.mode === "tab4-preview") {
    overlays = spot(74, 650, 1292, 238, "#38bdf8", "AUTO-GENERATED MARKDOWN APPENDIX");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#38bdf8",
        title: "Live Committee Dossier",
        body: "Automatically aggregates chapter status, PubBug engine version, SHA-256 bindings, jobs, disagreements, and unchecked scope.",
      });
  } else if (step.mode === "tab4-download") {
    overlays = spot(700, 582, 666, 56, "#22c55e", "ONE-CLICK COPY OR DOWNLOAD");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "2", accent: "#22c55e",
        title: "Ready for Defense or Seminar",
        body: "Click Download VERIFICATION-APPENDIX.md to attach a transparent reproducibility appendix to your dissertation or class paper.",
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
    <text x="${winX + 640}" y="${winY + 21}" text-anchor="middle" font-size="13" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">http://127.0.0.1:4321/</text>
    <image href="${uri}" x="${winX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid meet" />
  </g>
  ${overlays}
  ${sideCards}`;
}

function renderOutroScene(reveal) {
  const c1 = `
  <rect x="76" y="136" width="1578" height="378" rx="18" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <text x="116" y="186" font-size="15" font-weight="800" letter-spacing="0.12em" fill="#38bdf8">TRY IT ON YOUR OWN DISSERTATION OR SEMINAR PAPER (MAC &amp; WINDOWS)</text>
  <text x="116" y="246" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8"># 1. Scan your thesis folder into thesis.yaml</text>
  <text x="116" y="286" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">node /path/to/thesis-workbench/bin/thesis-check.mjs init .</text>
  <text x="116" y="344" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8"># 2. Run local PubBug checks offline</text>
  <text x="116" y="384" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">node /path/to/thesis-workbench/bin/thesis-check.mjs check</text>
  <text x="116" y="442" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8"># 3. Open the 4-tab browser dashboard</text>
  <text x="116" y="482" font-size="25" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#38bdf8">node /path/to/thesis-workbench/bin/thesis-check.mjs ui --open</text>`;

  const c2 = reveal >= 2
    ? `
  <rect x="76" y="554" width="764" height="270" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2" />
  <text x="112" y="604" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#4ade80">OPEN SOURCE &amp; MIT LICENSED</text>
  <text x="112" y="654" font-size="24" font-weight="800" fill="#ffffff">github.com/alectionary/thesis-workbench</text>
  <text x="112" y="698" font-size="22" font-weight="700" fill="#bae6fd">github.com/alectionary/pubbug</text>
  <text x="112" y="752" font-size="18" fill="#cbd5e1">Includes the bundled Abbott (2010) example +</text>
  <text x="112" y="782" font-size="18" fill="#cbd5e1">a synthetic in-progress psychometric thesis demo.</text>

  <rect x="876" y="554" width="778" height="270" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="912" y="604" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">1-WEEK GRADUATE METHODS LAB</text>
  <text x="912" y="654" font-size="22" font-weight="800" fill="#ffffff">Every student picks one public dissertation:</text>
  <text x="912" y="700" font-size="19" fill="#cbd5e1">• Run check + ui --open locally (Mac or Windows)</text>
  <text x="912" y="736" font-size="19" fill="#cbd5e1">• Test Hypothesis 1 first on every disagreement</text>
  <text x="912" y="772" font-size="19" fill="#cbd5e1">• Submit VERIFICATION-APPENDIX.md for grading</text>`
    : "";

  return `${c1}\n${c2}`;
}

function buildFrameSvg(beat, step, { presenterUri, captureUris, progressFraction, clockSec }) {
  const stageLabel = `STAGE ${beat.stageIndex + 1} OF ${MISSION_STAGES.length} · ${MISSION_STAGES[beat.stageIndex].label}`;
  let body = "";
  if (step.kind === "setup") body = renderSetupScene(step.reveal);
  else if (step.kind === "terminal") body = renderTerminalScene(step.reveal);
  else if (step.kind === "capture") body = renderCaptureScene(step, captureUris);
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

export async function renderAllV3Frames(durationsByBeat = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });
  const presenterUri = imgDataUri(PRESENTER_IMG);

  const captureFiles = [
    "01-tab1-chapters.png",
    "02-tab1-preview-source.png",
    "03-tab2-staleness.png",
    "04-tab2-comparison-csv.png",
    "05-tab2-satorra-csv.png",
    "06-tab3-triage-and-card1.png",
    "07-tab3-card2-general.png",
    "08-tab3-card3-self-fix.png",
    "09-tab3-table32-crop.png",
    "10-tab4-dossier.png",
  ];
  const captureUris = {};
  for (const f of captureFiles) {
    captureUris[f] = imgDataUri(join(CAPTURES_DIR, f));
  }

  const defaultDur = 24;
  const totalDur = V3_BEATS.reduce((sum, b) => sum + (durationsByBeat?.[b.id] || defaultDur), 0);
  let elapsed = 0;

  for (const beat of V3_BEATS) {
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

  console.log(`Rendered all V3 progressive-reveal frames into ${FRAMES_DIR}`);
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v3.mjs")) {
  await renderAllV3Frames();
}
