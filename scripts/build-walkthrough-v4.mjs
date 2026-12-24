#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V4_DIR = join(MEDIA_DIR, "v4");
const CAPTURES_DIR = join(V4_DIR, "captures");
const FRAMES_DIR = join(V4_DIR, "frames");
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
  { id: "install", label: "1-LINE INSTALL" },
  { id: "starthub", label: "DROP PDF / URL" },
  { id: "tab1", label: "TAB 1: CHAPTERS" },
  { id: "tab2", label: "TAB 2: DATA & CSVs" },
  { id: "tab3", label: "TAB 3: TRIAGE" },
  { id: "whowrong", label: "WHO WAS WRONG?" },
  { id: "export", label: "EXPORT & START" },
];

export const V4_BEATS = [
  {
    id: "01-one-line-install",
    audioSource: "v4",
    stageIndex: 0,
    chapterTitle: "One-Line Install for Graduate Students (Mac & Windows)",
    narration:
      "If you are a graduate student working on your dissertation — or replicating one for a methods seminar — you probably live in S P S S, Mplus, or Word, and you have probably never heard of PubBug. PubBug is a free, open-source spellchecker for statistics that runs completely offline on your laptop, and Thesis Workbench wraps it in a simple desktop app. To install it on a Mac or Windows PC, you only need the free Node.js installer, then paste one single line from GitHub. That one line downloads everything locally, puts a double-clickable Thesis Workbench app icon on your computer, and launches it right away — so you never have to fight with the command line again.",
    steps: [
      { id: "01a", weight: 0.44, kind: "install", reveal: 1 },
      { id: "01b", weight: 0.56, kind: "install", reveal: 2 },
    ],
  },
  {
    id: "02-start-hub-no-ai",
    audioSource: "v4",
    stageIndex: 1,
    chapterTitle: "The Start Screen: Zero AI Subscription Required, Drop a PDF or URL",
    narration:
      "Here is the exact visual app window that opens when you double-click Thesis Workbench. First, an important question: do you need a paid Gemini, Claude, or ChatGPT subscription? No. Everything in Tier 1 is zero dollars and completely offline — PubBug deterministically checks reported statistics, table sums, sample sizes, and CSV freshness without any AI key. If you also want to refit an author's full Mplus models in R, you can write that R script yourself — still zero dollars — or optionally pair with an AI coding assistant. Right below that, you can either drag and drop a dissertation PDF from Finder or Windows File Explorer, or paste a public university repository link like Abbott 2010's Nebraska DigitalCommons page.",
    steps: [
      { id: "02a", weight: 0.48, kind: "capture", img: "00-start-hub.png", mode: "hub-no-ai" },
      { id: "02b", weight: 0.52, kind: "capture", img: "00-start-hub.png", mode: "hub-drop-url" },
    ],
  },
  {
    id: "03-pdf-dropped-live",
    audioSource: "v4",
    stageIndex: 1,
    chapterTitle: "Instant Offline PDF Scan — Then Opening the Abbott (2010) Refit",
    narration:
      "Watch what happens seconds after you drop a PDF or paste a public URL. Thesis Workbench saves the file locally, runs offline PubBug across it, and opens this four-tab dashboard — automatically indexing the exhibits while keeping everything locked to 127.0.0.1 so unpublished drafts never leave your laptop. From the top bar, you can click Start or Switch Dissertation anytime. Let's open the bundled Abbott 2010 psychometrics walkthrough to see all four tabs in action on a real completed nine-model CFA refit.",
    steps: [
      { id: "03a", weight: 0.52, kind: "capture", img: "00b-pdf-dropped-result.png", mode: "pdf-dropped" },
      { id: "03b", weight: 0.48, kind: "capture", img: "01-tab1-chapters.png", mode: "first-look-nav" },
    ],
  },
  {
    id: "04-tab1-chapters",
    audioSource: "v3",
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
    audioSource: "v3",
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
    audioSource: "v3",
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
    audioSource: "v3",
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
    audioSource: "v3",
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
    audioSource: "v3",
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
    audioSource: "v3",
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
    id: "11-grad-outro",
    audioSource: "v4",
    stageIndex: 6,
    chapterTitle: "Try It Today — One Line to Install, Double-Click to Run",
    narration:
      "Ready to check your own dissertation draft before defense, or replicate a published dissertation for a graduate methods course? Paste the one-line installer for Mac or Windows from the link below, double-click Thesis Workbench, and drop your first PDF — completely free, completely offline, with zero AI subscription required.",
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

function headerBar(stageLabel, title, rightPill = "FREE · MAC & WINDOWS · $0 AI NEEDED") {
  return `
  <rect x="0" y="0" width="${W}" height="82" fill="#091022" />
  <line x1="0" y1="82" x2="${W}" y2="82" stroke="#1e293b" stroke-width="1.5" />
  <rect x="44" y="21" width="40" height="40" rx="10" fill="#1d4ed8" />
  <text x="64" y="48" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">TW</text>
  <text x="100" y="38" font-size="12" font-weight="800" letter-spacing="0.14em" fill="#38bdf8">${esc(stageLabel)}</text>
  <text x="100" y="65" font-size="25" font-weight="800" fill="#f8fafc">${esc(title)}</text>
  <rect x="1518" y="24" width="358" height="34" rx="17" fill="#0f172a" stroke="#1e3a8a" stroke-width="1.5" />
  <circle cx="1538" cy="41" r="4.5" fill="#22c55e" />
  <text x="1552" y="46" font-size="13" font-weight="700" fill="#bae6fd">${esc(rightPill)}</text>`;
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

function renderInstallScene(reveal) {
  const intro = `
  <rect x="76" y="118" width="1768" height="170" rx="18" fill="#111c36" stroke="#38bdf8" stroke-width="2.5" />
  <text x="112" y="160" font-size="14" font-weight="800" letter-spacing="0.12em" fill="#38bdf8">FOR GRADUATE STUDENTS IN SPSS, MPLUS, R, OR WORD</text>
  <text x="112" y="206" font-size="29" font-weight="800" fill="#ffffff">PubBug = Offline Spellchecker for Statistics · Thesis Workbench = Simple Desktop App</text>
  <text x="112" y="248" font-size="19" fill="#cbd5e1">Only prerequisite: free Node.js 22+ from nodejs.org (Git not even required). Zero AI subscription needed ($0).</text>`;

  const cmds = reveal >= 2
    ? `
  <rect x="76" y="320" width="864" height="314" rx="16" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <rect x="76" y="320" width="864" height="44" rx="16" fill="#172033" />
  <circle cx="106" cy="342" r="7" fill="#ef4444" /><circle cx="130" cy="342" r="7" fill="#f59e0b" /><circle cx="154" cy="342" r="7" fill="#22c55e" />
  <text x="182" y="348" font-size="15" font-weight="700" fill="#bae6fd">macOS — Paste ONE Line in Terminal</text>
  <rect x="104" y="392" width="808" height="72" rx="10" fill="#050a16" stroke="#1e3a8a" stroke-width="1.5" />
  <text x="122" y="424" font-size="16" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">curl -fsSL https://raw.githubusercontent.com/alectionary/</text>
  <text x="122" y="450" font-size="16" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">thesis-workbench/main/install.sh | bash</text>
  <text x="106" y="502" font-size="17.5" font-weight="700" fill="#ffffff">What happens automatically:</text>
  <text x="106" y="536" font-size="16.5" fill="#cbd5e1">1. Downloads pubbug + thesis-workbench into ~/ThesisWorkbench</text>
  <text x="106" y="566" font-size="16.5" fill="#cbd5e1">2. Installs double-clickable Thesis Workbench.app in ~/Applications</text>
  <text x="106" y="596" font-size="16.5" fill="#86efac">3. Opens the desktop app window — never touch Terminal again!</text>

  <rect x="976" y="320" width="868" height="314" rx="16" fill="#0b1220" stroke="#22c55e" stroke-width="2.5" />
  <rect x="976" y="320" width="868" height="44" rx="16" fill="#14291f" />
  <text x="1008" y="348" font-size="15" font-weight="700" fill="#bbf7d0">Windows 10 / 11 — Paste ONE Line in PowerShell</text>
  <rect x="1004" y="392" width="812" height="72" rx="10" fill="#050a16" stroke="#166534" stroke-width="1.5" />
  <text x="1022" y="424" font-size="16" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">irm https://raw.githubusercontent.com/alectionary/</text>
  <text x="1022" y="450" font-size="16" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">thesis-workbench/main/install.ps1 | iex</text>
  <text x="1006" y="502" font-size="17.5" font-weight="700" fill="#ffffff">What happens automatically:</text>
  <text x="1006" y="536" font-size="16.5" fill="#cbd5e1">1. Downloads both tools into %USERPROFILE%\\ThesisWorkbench</text>
  <text x="1006" y="566" font-size="16.5" fill="#cbd5e1">2. Creates a double-clickable Thesis Workbench Desktop shortcut</text>
  <text x="1006" y="596" font-size="16.5" fill="#86efac">3. Opens built-in Edge in standalone desktop app mode!</text>

  <rect x="76" y="666" width="1570" height="148" rx="16" fill="#0f172a" stroke="#a855f7" stroke-width="2" />
  <text x="112" y="712" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">SAME VISUAL APP ON MAC AND WINDOWS — ZERO TERMINAL AFTER INSTALL</text>
  <text x="112" y="754" font-size="22" font-weight="700" fill="#ffffff">Next time, just double-click the Thesis Workbench app icon to drag &amp; drop a PDF.</text>
  <text x="112" y="790" font-size="17" fill="#94a3b8">Every check runs locally on 127.0.0.1 — unpublished dissertation drafts never leave your laptop.</text>`
    : "";

  return `${intro}\n${cmds}`;
}

function renderCaptureScene(step, captureUris) {
  const winX = 48;
  const winY = 104;
  const chromeH = 34;
  const imgW = 1280;
  const imgH = 800;
  const imgY = winY + chromeH;
  const uri = captureUris[step.img];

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

  if (step.mode === "hub-no-ai") {
    overlays = spot(148, 250, 560, 126, "#22c55e", "$0 · NO AI SUBSCRIPTION NEEDED") +
      spot(724, 250, 566, 126, "#a855f7", "OPTIONAL TIER 2 REFITS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "No Gemini / Claude Required",
        body: "Automatic PDF checks (t/F/chi2/p, table sums, N drift, CSV freshness) cost $0 and run 100% offline with zero API keys.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "2", accent: "#a855f7",
        title: "Optional AI Assistant (Tier 2)",
        body: "For full R/Python model refits like Abbott's 9 CFAs, write the script yourself (still $0) or optionally use any AI coding agent.",
      });
  } else if (step.mode === "hub-drop-url") {
    overlays = spot(120, 418, 616, 250, "#38bdf8", "DRAG & DROP A PDF HERE") +
      spot(754, 418, 566, 250, "#f59e0b", "OR PASTE A PUBLIC URL");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Drag & Drop From Finder / Explorer",
        body: "Drop your own dissertation PDF, Word (.docx), or LaTeX chapter straight into the window — zero uploading.",
      }) +
      calloutBox({
        x: rx, y: 368, w: rw, stepNum: "4", accent: "#f59e0b",
        title: "Or Paste Abbott's UNL URL",
        body: "Paste https://digitalcommons.unl.edu/cehsdiss/68/ — downloads the public PDF locally once, then checks it offline.",
      });
  } else if (step.mode === "pdf-dropped") {
    overlays = spot(574, 26, 326, 42, "#22c55e", "CHECKED LOCALLY IN SECONDS") +
      spot(1112, 348, 250, 148, "#38bdf8", "EXHIBITS INDEXED") +
      spot(904, 22, 232, 48, "#a855f7", "SWITCH DISSERTATION");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "1", accent: "#22c55e",
        title: "Instant $0 PDF Check",
        body: "Dropped abbott-2010-paper.pdf directly into the window — PubBug indexed 6 exhibits offline in seconds.",
      }) +
      calloutBox({
        x: rx, y: 356, w: rw, stepNum: "2", accent: "#a855f7",
        title: "One-Click Project Switcher",
        body: "Click Start / Switch Dissertation anytime to jump to the bundled Abbott (2010) full 9-model R refit walkthrough.",
      });
  } else if (step.mode === "first-look-nav") {
    overlays = spot(140, 194, 1160, 106, "#38bdf8", "4 WORKFLOW STEPS") +
      spot(140, 464, 880, 44, "#a855f7", "4 CLICKABLE TABS");
    sideCards =
      calloutBox({
        x: rx, y: 120, w: rw, stepNum: "3", accent: "#38bdf8",
        title: "Abbott (2010) Full Showcase",
        body: "Now we are inside the bundled Abbott (2010) workspace — showing what a completed Tier-2 R lavaan refit looks like across all 4 tabs.",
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
        body: "Reads chapters/ch3-measurement-models.md right inside the app — showing every printed Appendix J fit index.",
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
        body: "Compute jobs only run when you explicitly approve them.",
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
        title: "Page 130 Lives in the App",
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
    <text x="${winX + 640}" y="${winY + 21}" text-anchor="middle" font-size="13" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#94a3b8">Thesis Workbench — Local Desktop App (127.0.0.1:4321)</text>
    <image href="${uri}" x="${winX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid meet" />
  </g>
  ${overlays}
  ${sideCards}`;
}

function renderOutroScene(reveal) {
  const c1 = `
  <rect x="76" y="132" width="1578" height="352" rx="18" fill="#0b1220" stroke="#38bdf8" stroke-width="2.5" />
  <text x="116" y="180" font-size="15" font-weight="800" letter-spacing="0.12em" fill="#38bdf8">ONE LINE TO INSTALL · DOUBLE-CLICK TO RUN (MAC &amp; WINDOWS)</text>
  <text x="116" y="232" font-size="18" font-weight="700" fill="#bae6fd">macOS (Terminal):</text>
  <text x="116" y="268" font-size="21" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">curl -fsSL https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.sh | bash</text>
  <text x="116" y="330" font-size="18" font-weight="700" fill="#bbf7d0">Windows 10 / 11 (PowerShell):</text>
  <text x="116" y="366" font-size="21" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#4ade80">irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex</text>
  <text x="116" y="434" font-size="20" font-weight="700" fill="#ffffff">Then just double-click Thesis Workbench → drag &amp; drop a PDF or paste a public dissertation URL.</text>`;

  const c2 = reveal >= 2
    ? `
  <rect x="76" y="524" width="764" height="296" rx="18" fill="#111c36" stroke="#22c55e" stroke-width="2" />
  <text x="112" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#4ade80">FREE · MIT LICENSED · $0 NO AI SUBSCRIPTION NEEDED</text>
  <text x="112" y="624" font-size="24" font-weight="800" fill="#ffffff">github.com/alectionary/thesis-workbench</text>
  <text x="112" y="668" font-size="22" font-weight="700" fill="#bae6fd">github.com/alectionary/pubbug</text>
  <text x="112" y="722" font-size="18" fill="#cbd5e1">• Automatic PDF &amp; staleness checks cost $0 offline</text>
  <text x="112" y="754" font-size="18" fill="#cbd5e1">• Optional AI assistant only if you want help writing R refits</text>
  <text x="112" y="786" font-size="18" fill="#86efac">• Bundled Abbott (2010) showcase ready in 1 click</text>

  <rect x="876" y="524" width="778" height="296" rx="18" fill="#111c36" stroke="#a855f7" stroke-width="2" />
  <text x="912" y="574" font-size="14" font-weight="800" letter-spacing="0.1em" fill="#c084fc">BUILT FOR YOUR DISSERTATION OR METHODS SEMINAR</text>
  <text x="912" y="624" font-size="22" font-weight="800" fill="#ffffff">Check your own chapters before defense —</text>
  <text x="912" y="658" font-size="22" font-weight="800" fill="#ffffff">or replicate a public dissertation in 1 week:</text>
  <text x="912" y="712" font-size="18.5" fill="#cbd5e1">1. Drop a PDF or paste a university repository URL</text>
  <text x="912" y="746" font-size="18.5" fill="#cbd5e1">2. Test Hypothesis 1 first on every disagreement</text>
  <text x="912" y="780" font-size="18.5" fill="#cbd5e1">3. Download VERIFICATION-APPENDIX.md</text>`
    : "";

  return `${c1}\n${c2}`;
}

function buildFrameSvg(beat, step, { presenterUri, captureUris, progressFraction, clockSec }) {
  const stageLabel = `STAGE ${beat.stageIndex + 1} OF ${MISSION_STAGES.length} · ${MISSION_STAGES[beat.stageIndex].label}`;
  let body = "";
  if (step.kind === "install") body = renderInstallScene(step.reveal);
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

export async function renderAllV4Frames(durationsByBeat = null) {
  mkdirSync(FRAMES_DIR, { recursive: true });
  const presenterUri = imgDataUri(PRESENTER_IMG);

  const captureFiles = [
    "00-start-hub.png",
    "00b-pdf-dropped-result.png",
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

  const defaultDur = 26;
  const totalDur = V4_BEATS.reduce((sum, b) => sum + (durationsByBeat?.[b.id] || defaultDur), 0);
  let elapsed = 0;

  for (const beat of V4_BEATS) {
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

  console.log(`Rendered all V4 progressive-reveal frames into ${FRAMES_DIR}`);
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("build-walkthrough-v4.mjs")) {
  await renderAllV4Frames();
}
