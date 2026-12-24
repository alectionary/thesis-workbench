#!/usr/bin/env node
// Renders 8 crisp 1920x1080 PNG slides for the Abbott (2010) Thesis Workbench + PubBug
// introduction & walkthrough video, plus narration scripts and manifest for ffmpeg assembly.
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const SLIDES_DIR = join(MEDIA_DIR, "slides");
const DOCS_IMG = join(REPO_ROOT, "docs", "images");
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

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const SCENES = [
  {
    id: "01-title",
    title: "Introduction: Local-First Dissertation Verification",
    narration:
      "Welcome. Whether you are a graduate student preparing your dissertation defense, or a professor teaching a quantitative methods seminar, checking a multi-chapter psychometric thesis is hard. Today, I will walk you through Thesis Workbench powered by local PubBug, using Daniel Abbott's 2010 University of Nebraska psychometrics dissertation as a real-world example.",
  },
  {
    id: "02-architecture",
    title: "Architecture: Wrapping Local PubBug Without Duplicating Code",
    narration:
      "Instead of pushing multi-week thesis state into a web app, we split the architecture cleanly. PubBug stays a stateless, deterministic forensic engine running strictly on your own laptop, covering Statcheck, GRIM, sufficient-statistics matrix reanalysis, figure digitization, and Lean proofs. Thesis Workbench wraps your dissertation folder with a living manifest, per-chapter hash caching, exhibit staleness detection, and a local browser dashboard. Unpublished drafts never leave your machine.",
  },
  {
    id: "03-abbott-launch",
    title: "Meet Abbott (2010) & One-Command Local Launch",
    narration:
      "Our target is Abbott 2010: Constructing a Creative Self-Efficacy Inventory. It fits nine confirmatory factor analysis models in Mplus 5.2 using robust maximum likelihood, with 308 participants starting the survey and a 37-item correlation matrix printed in Table 3.2 at N equals 296, plus a qualitative interview phase. Launching the workbench takes three local commands: status, check, and u i, opening a loopback dashboard on 127.0.0.1.",
  },
  {
    id: "04-chapters-board",
    title: "Step 1: Complete Scope Accounting on the Chapters Board",
    narration:
      "Tab one is the Chapters Board. Notice the first rule of rigorous dissertation checking: account for the whole dissertation, not just one convenient table. Chapter 3 covers all nine Appendix J models, Chapter 4 covers rival parsimony models and convergent validity, and Research Question 4, the qualitative interview phase, is explicitly tracked as out of covariance scope rather than silently omitted.",
  },
  {
    id: "05-staleness-compute",
    title: "Step 2: Cryptographic Exhibit Freshness & Compute Provenance",
    narration:
      "Tab two tracks exhibit freshness and compute jobs. Every table and comparison file is cryptographically bound to its generating CSV output with a SHA-256 hash. Right now all four bindings are in sync. If you rerun an R or Mplus script and a CSV changes, Thesis Workbench immediately flips that chapter to stale before outdated numbers ever reach your committee. And declared compute scripts never execute silently; they require explicit approval.",
  },
  {
    id: "06-sufficient-stats",
    title: "Step 3: Sufficient-Statistics Rescue & What Replicates",
    narration:
      "In real replication seminars, students often hit a blocker: the original raw data and Mplus 5.2 are not available. Missing raw data is not missing evidence. Table 3.2 prints the full correlation matrix and standard deviations at N equals 296, verified positive-definite with a K M O of 0.925. Refitting all nine models in R lavaan and OpenMx reproduces every single degree of freedom, refined SRMR to one thousandth, the exact five-model parsimony order, and the unscaled chi-square identity.",
  },
  {
    id: "07-disagreements-self-correction",
    title: "Step 4: Two-Hypothesis Triage & Owning a Self-Correction",
    narration:
      "Tab three teaches the most important habit in quantitative replication: every disagreement tests our own assumptions first. First, the gap in refined C F I and R M S E A is explained by an estimator boundary—matrix M L lacks raw-data kurtosis for M L R scaling—so it is not an error in Abbott 2010. Second, the printed negative scaled chi-square difference on page 131 is a real arithmetic discrepancy, though the substantive conclusion still holds. Third, checking our own formula caught a misidentification of the Satorra-Bentler numerator, documented transparently as a self-correction.",
  },
  {
    id: "08-dossier-and-next",
    title: "Step 5: Committee Verification Appendix & Classroom Adoption",
    narration:
      "Finally, Tab four generates a single, auditable Verification Appendix recording the exact PubBug engine hash, chapter coverage, pinned output digests, blocker decisions, disagreements, and explicit unchecked scope. For professors running a one-week replication lab, this lets you grade students on epistemic calibration rather than bugs found. Both Thesis Workbench and PubBug are MIT open source on GitHub—clone the repo and try the Abbott 2010 workspace locally today.",
  },
];

function svgSlideWrapper({ tag, title, subtitle, content, footer = "alectionary/thesis-workbench · powered by local PubBug · 100% offline (127.0.0.1)" }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  <rect width="1920" height="1080" fill="#f1f5f9"/>
  <!-- Top bar -->
  <rect x="0" y="0" width="1920" height="118" fill="#0f172a"/>
  <rect x="64" y="28" width="16" height="62" rx="4" fill="#3b82f6"/>
  <text x="98" y="54" font-size="18" font-weight="700" fill="#93c5fd" letter-spacing="1.5">${esc(tag.toUpperCase())}</text>
  <text x="98" y="92" font-size="34" font-weight="800" fill="#ffffff">${esc(title)}</text>
  ${subtitle ? `<text x="1856" y="72" text-anchor="end" font-size="20" font-weight="600" fill="#cbd5e1">${esc(subtitle)}</text>` : ""}
  ${content}
  <!-- Footer -->
  <rect x="0" y="1028" width="1920" height="52" fill="#ffffff"/>
  <line x1="0" y1="1028" x2="1920" y2="1028" stroke="#cbd5e1"/>
  <text x="64" y="1061" font-size="17" font-weight="600" fill="#475569">${esc(footer)}</text>
  <text x="1856" y="1061" text-anchor="end" font-size="17" font-weight="600" fill="#1d4ed8">MIT Open Source · Abbott (2010) Walkthrough</text>
</svg>`;
}

function renderTitleSlideSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f3d56"/>
    </linearGradient>
    <linearGradient id="badge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#0d9488"/>
    </linearGradient>
  </defs>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  <rect width="1920" height="1080" fill="url(#bg)"/>
  <circle cx="1680" cy="180" r="320" fill="#3b82f6" opacity="0.08"/>
  <circle cx="1520" cy="900" r="260" fill="#14b8a6" opacity="0.08"/>

  <!-- Brand pill -->
  <rect x="120" y="150" width="76" height="76" rx="18" fill="url(#badge)"/>
  <text x="158" y="200" text-anchor="middle" font-size="30" font-weight="800" fill="#ffffff">TW</text>
  <text x="218" y="182" font-size="22" font-weight="700" fill="#93c5fd" letter-spacing="2">THESIS WORKBENCH + LOCAL PUBBUG</text>
  <text x="218" y="216" font-size="20" fill="#cbd5e1">Introduction &amp; Hands-On Walkthrough for Graduate Students &amp; Professors</text>

  <!-- Main Title -->
  <text x="120" y="365" font-size="68" font-weight="800" fill="#ffffff">Verifying &amp; Replicating a</text>
  <text x="120" y="452" font-size="68" font-weight="800" fill="#60a5fa">Psychometric Dissertation Locally</text>

  <!-- Case study box -->
  <rect x="120" y="520" width="1680" height="185" rx="18" fill="#ffffff" fill-opacity="0.07" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="2"/>
  <text x="164" y="572" font-size="19" font-weight="700" fill="#5eead4" letter-spacing="1.5">LIVE CASE STUDY</text>
  <text x="164" y="622" font-size="34" font-weight="700" fill="#ffffff">Daniel H. Abbott (2010) — Constructing a Creative Self-Efficacy Inventory</text>
  <text x="164" y="668" font-size="23" fill="#cbd5e1">Ph.D. Dissertation, University of Nebraska–Lincoln · 9 Appendix J CFA/SEM Models · Table 3.2 (N = 296) · Mixed Methods</text>

  <!-- Feature pills -->
  <rect x="120" y="760" width="330" height="62" rx="31" fill="#1e3a8a" stroke="#60a5fa" stroke-opacity="0.5"/>
  <text x="285" y="799" text-anchor="middle" font-size="22" font-weight="700" fill="#eff6ff">100% Local (127.0.0.1)</text>

  <rect x="476" y="760" width="340" height="62" rx="31" fill="#134e4a" stroke="#2dd4bf" stroke-opacity="0.5"/>
  <text x="646" y="799" text-anchor="middle" font-size="22" font-weight="700" fill="#f0fdfa">Zero Cloud Upload</text>

  <rect x="842" y="760" width="410" height="62" rx="31" fill="#1e293b" stroke="#94a3b8" stroke-opacity="0.5"/>
  <text x="1047" y="799" text-anchor="middle" font-size="22" font-weight="700" fill="#f8fafc">Per-Chapter Hash &amp; Staleness</text>

  <rect x="1278" y="760" width="350" height="62" rx="31" fill="#1e293b" stroke="#94a3b8" stroke-opacity="0.5"/>
  <text x="1453" y="799" text-anchor="middle" font-size="22" font-weight="700" fill="#f8fafc">MIT Open Source</text>

  <text x="120" y="965" font-size="22" class="mono" fill="#94a3b8">github.com/alectionary/thesis-workbench   ·   github.com/alectionary/pubbug</text>
</svg>`;
}

function renderArchitectureSlideSvg() {
  const content = `
    <!-- Box 1: Dissertation folder -->
    <rect x="84" y="210" width="490" height="650" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="84" y="210" width="490" height="68" rx="20" fill="#1e293b"/>
    <text x="120" y="254" font-size="24" font-weight="700" fill="#ffffff">1. Your Dissertation Folder</text>
    <text x="120" y="330" font-size="22" font-weight="700" fill="#0f172a">Living Draft &amp; Artifacts</text>
    <text x="120" y="376" font-size="20" class="mono" fill="#334155">• chapters/*.tex / .docx / .pdf</text>
    <text x="120" y="416" font-size="20" class="mono" fill="#334155">• code/fit_models.R / Mplus</text>
    <text x="120" y="456" font-size="20" class="mono" fill="#334155">• outputs/*.csv / figures</text>
    <text x="120" y="496" font-size="20" class="mono" fill="#334155">• thesis.yaml (living plan)</text>
    <rect x="120" y="560" width="418" height="250" rx="14" fill="#eff6ff" stroke="#bfdbfe"/>
    <text x="146" y="606" font-size="20" font-weight="700" fill="#1e3a8a">Privacy Invariant</text>
    <text x="146" y="646" font-size="19" fill="#1e40af">allow_network: false</text>
    <text x="146" y="688" font-size="19" fill="#1e40af">Unpublished thesis text and</text>
    <text x="146" y="720" font-size="19" fill="#1e40af">restricted datasets never leave</text>
    <text x="146" y="752" font-size="19" fill="#1e40af">your local machine.</text>

    <!-- Arrow 1 -->
    <line x1="586" y1="535" x2="684" y2="535" stroke="#1d4ed8" stroke-width="5"/>
    <polygon points="684,522 710,535 684,548" fill="#1d4ed8"/>

    <!-- Box 2: Thesis Workbench -->
    <rect x="716" y="210" width="510" height="650" rx="20" fill="#ffffff" stroke="#1d4ed8" stroke-width="3"/>
    <rect x="716" y="210" width="510" height="68" rx="20" fill="#1d4ed8"/>
    <text x="752" y="254" font-size="24" font-weight="700" fill="#ffffff">2. Thesis Workbench (Wrapper)</text>
    <text x="752" y="330" font-size="22" font-weight="700" fill="#0f172a">Stateful Orchestrator + Local UI</text>
    <text x="752" y="378" font-size="20" fill="#334155">✓ Per-chapter incremental checks</text>
    <text x="752" y="422" font-size="20" fill="#334155">✓ Content-addressed SHA-256 cache</text>
    <text x="752" y="466" font-size="20" fill="#334155">✓ Exhibit-to-CSV staleness alerts</text>
    <text x="752" y="510" font-size="20" fill="#334155">✓ Cross-chapter sample (N) rollup</text>
    <text x="752" y="554" font-size="20" fill="#334155">✓ Explicit --approve compute jobs</text>
    <text x="752" y="598" font-size="20" fill="#334155">✓ Two-hypothesis disagreement triage</text>
    <text x="752" y="642" font-size="20" fill="#334155">✓ Software blocker &amp; fallback log</text>
    <text x="752" y="686" font-size="20" fill="#334155">✓ Committee Verification Appendix</text>
    <rect x="752" y="734" width="438" height="82" rx="12" fill="#f0fdfa" stroke="#99f6e4"/>
    <text x="776" y="772" font-size="18" font-weight="700" fill="#0f766e">Zero Duplicated Detectors</text>
    <text x="776" y="800" font-size="17" fill="#115e59">Calls local PubBug CLI over JSON seam</text>

    <!-- Arrow 2 -->
    <line x1="1238" y1="535" x2="1336" y2="535" stroke="#0f766e" stroke-width="5"/>
    <polygon points="1336,522 1362,535 1336,548" fill="#0f766e"/>

    <!-- Box 3: Local PubBug Engine -->
    <rect x="1368" y="210" width="468" height="650" rx="20" fill="#ffffff" stroke="#0f766e" stroke-width="3"/>
    <rect x="1368" y="210" width="468" height="68" rx="20" fill="#0f766e"/>
    <text x="1404" y="254" font-size="24" font-weight="700" fill="#ffffff">3. Local PubBug Engine</text>
    <text x="1404" y="330" font-size="22" font-weight="700" fill="#0f172a">Stateless Forensic Primitives</text>
    <text x="1404" y="378" font-size="20" fill="#334155">• dissertation inventory &amp; audit</text>
    <text x="1404" y="420" font-size="20" fill="#334155">• --chapter incremental filter</text>
    <text x="1404" y="462" font-size="20" fill="#334155">• Statcheck, GRIM &amp; APA scales</text>
    <text x="1404" y="504" font-size="20" fill="#334155">• Sufficient-stats matrix &amp; MCSE</text>
    <text x="1404" y="546" font-size="20" fill="#334155">• Spreadsheet X-ray &amp; verify</text>
    <text x="1404" y="588" font-size="20" fill="#334155">• Calibrated figure digitizer</text>
    <text x="1404" y="630" font-size="20" fill="#334155">• Lean 4 proof &amp; PDF-link audits</text>
    <rect x="1404" y="688" width="396" height="128" rx="12" fill="#f8fafc" stroke="#cbd5e1"/>
    <text x="1426" y="724" font-size="16" font-weight="700" fill="#475569">VERSION HANDSHAKE</text>
    <text x="1426" y="756" font-size="17" class="mono" fill="#0f172a">pubbug version --json</text>
    <text x="1426" y="786" font-size="16" class="mono" fill="#0f766e">engineHash: 8deb222739bac359</text>
  `;
  return svgSlideWrapper({
    tag: "Architecture",
    title: "Why Wrap PubBug Instead of Duplicating Detectors?",
    subtitle: "Clean bounded contexts",
    content,
  });
}

function renderAbbottLaunchSlideSvg() {
  const content = `
    <!-- Left Card: Abbott (2010) facts -->
    <rect x="72" y="168" width="840" height="800" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <text x="114" y="228" font-size="28" font-weight="800" fill="#0f172a">Case Study: Abbott (2010)</text>
    <text x="114" y="264" font-size="20" fill="#475569">Constructing a Creative Self-Efficacy Inventory: A Mixed Methods Inquiry</text>
    <line x1="114" y1="290" x2="870" y2="290" stroke="#e2e8f0"/>

    <text x="114" y="344" font-size="21" font-weight="700" fill="#1d4ed8">Measurement Architecture</text>
    <text x="114" y="382" font-size="20" fill="#1e293b">• CTSE II (4 factors): fluency, flexibility, elaboration, originality</text>
    <text x="114" y="418" font-size="20" fill="#1e293b">• CPSE II (3 factors): domain, field, personality</text>
    <text x="114" y="454" font-size="20" fill="#1e293b">• 9 Appendix J CFA/SEM models + rival parsimony ranking</text>

    <text x="114" y="524" font-size="21" font-weight="700" fill="#1d4ed8">Original Estimator &amp; Sufficient Statistics</text>
    <text x="114" y="562" font-size="20" fill="#1e293b">• Software: Mplus 5.2 with robust ML (MLR)</text>
    <text x="114" y="598" font-size="20" fill="#1e293b">• Sample: N = 308 began; Table 3.2 correlation matrix at N = 296</text>
    <text x="114" y="634" font-size="20" fill="#1e293b">• Positive definite (min eigen = 0.0851), KMO = 0.925 (printed .93)</text>

    <text x="114" y="704" font-size="21" font-weight="700" fill="#1d4ed8">Mixed-Methods Scope Discipline</text>
    <text x="114" y="742" font-size="20" fill="#1e293b">• Research Question 4 analyzes qualitative interviews</text>
    <text x="114" y="778" font-size="20" fill="#1e293b">• Explicitly tracked as out of covariance scope—never silently hidden</text>

    <rect x="114" y="836" width="756" height="92" rx="12" fill="#f0fdfa" stroke="#99f6e4"/>
    <text x="142" y="874" font-size="18" font-weight="700" fill="#0f766e">Source Record (UNL DigitalCommons)</text>
    <text x="142" y="906" font-size="17" class="mono" fill="#115e59">https://digitalcommons.unl.edu/cehsdiss/68/</text>

    <!-- Right Card: Terminal -->
    <rect x="954" y="168" width="894" height="800" rx="18" fill="#0f172a" stroke="#334155" stroke-width="2"/>
    <circle cx="994" cy="204" r="8" fill="#ef4444"/>
    <circle cx="1020" cy="204" r="8" fill="#f59e0b"/>
    <circle cx="1046" cy="204" r="8" fill="#22c55e"/>
    <text x="1080" y="210" font-size="16" class="mono" fill="#94a3b8">Local Terminal — examples/abbott-2010</text>
    <line x1="954" y1="234" x2="1848" y2="234" stroke="#1e293b"/>

    <text x="990" y="286" font-size="19" class="mono" fill="#38bdf8">$ node bin/thesis-check.mjs status --dir examples/abbott-2010</text>
    <text x="990" y="324" font-size="18" class="mono" fill="#e2e8f0">Abbott (2010) — Creative Self-Efficacy [external_replication]</text>
    <text x="990" y="354" font-size="18" class="mono" fill="#94a3b8">Verified: 2/3 | Stale: 0 | Open disagreements: 1</text>
    <text x="990" y="392" font-size="18" class="mono" fill="#4ade80">  VERIFIED  ch3-cfa-models       Chapter 3 &amp; Appendix J</text>
    <text x="990" y="422" font-size="18" class="mono" fill="#4ade80">  VERIFIED  ch4-rivals-validity  Chapter 4 Rivals &amp; Table 4.1</text>
    <text x="990" y="452" font-size="18" class="mono" fill="#fbbf24">  READY     rq4-interviews       RQ 4 Qualitative Interviews</text>

    <text x="990" y="520" font-size="19" class="mono" fill="#38bdf8">$ node bin/thesis-check.mjs check --dir examples/abbott-2010</text>
    <text x="990" y="558" font-size="18" class="mono" fill="#e2e8f0">Checked 3 chapter(s) with PubBug 0.1.0 (8deb222739bac359)</text>
    <text x="990" y="592" font-size="18" class="mono" fill="#4ade80">  CLEAN     ch3-cfa-models       flags=0  stale=0</text>
    <text x="990" y="622" font-size="18" class="mono" fill="#4ade80">  CLEAN     ch4-rivals-validity  flags=0  stale=0</text>
    <text x="990" y="652" font-size="18" class="mono" fill="#4ade80">  CLEAN     rq4-interviews       flags=0  stale=0</text>

    <text x="990" y="720" font-size="19" class="mono" fill="#38bdf8">$ node bin/thesis-check.mjs ui --dir examples/abbott-2010</text>
    <text x="990" y="758" font-size="19" class="mono" fill="#5eead4">Thesis Workbench UI running locally at http://127.0.0.1:4321</text>
    <text x="990" y="790" font-size="18" class="mono" fill="#94a3b8">100% local loopback only (127.0.0.1). Press Ctrl+C to stop.</text>

    <rect x="990" y="838" width="820" height="96" rx="12" fill="#1e293b" stroke="#334155"/>
    <text x="1016" y="870" font-size="16" font-weight="700" fill="#93c5fd">10 LOCAL PUBBUG CAPABILITIES ACTIVE</text>
    <text x="1016" y="896" font-size="15" class="mono" fill="#e2e8f0">verify · dissertation · dissertation-chapter-filter · matrix · digitize</text>
    <text x="1016" y="920" font-size="15" class="mono" fill="#e2e8f0">reanalyze · reproduce · revision · lean-audit · pdf-links</text>
  `;
  return svgSlideWrapper({
    tag: "Setup & Launch",
    title: "Meet Abbott (2010) & Three-Command Local Launch",
    subtitle: "Zero cloud upload",
    content,
  });
}

function renderScorecardSlideSvg() {
  const rows = [
    ["9 Appendix J model dfs", "181, 178, 179, 326, 326, 536, 311, 327, 326", "Exact match on all 9", "MATCH", "#dcfce7", "#15803d"],
    ["Refined model SRMR", ".057", ".0578", "CLOSE", "#dcfce7", "#15803d"],
    ["5-model AIC parsimony rank", "Revised < Struct < Ind < All < Held", "Identical order", "MATCH", "#dcfce7", "#15803d"],
    ["AIC gap (revised vs. all)", "235.09", "234.12", "MATCH", "#dcfce7", "#15803d"],
    ["Implied-struct unscaled χ²", "526.884 × 1.357 = 714.98", "715.13 (fitted ML)", "MATCH", "#dcfce7", "#15803d"],
    ["Table 4.1 validity (BCSE / OPEN)", ".53 / .69  &  .45 / .53", ".529 / .685  &  .435 / .523", "CLOSE", "#dcfce7", "#15803d"],
    ["Refined CFI & RMSEA", ".954 and .046 (Mplus MLR, c=1.463)", ".939 and .072 (Matrix ML)", "ESTIMATOR", "#fef3c7", "#b45309"],
  ];

  const rowsSvg = rows
    .map((r, i) => {
      const y = 342 + i * 74;
      return `
        <line x1="72" y1="${y - 44}" x2="1172" y2="${y - 44}" stroke="#e2e8f0"/>
        <text x="96" y="${y}" font-size="19" font-weight="700" fill="#0f172a">${esc(r[0])}</text>
        <text x="430" y="${y}" font-size="18" fill="#334155">${esc(r[1])}</text>
        <text x="790" y="${y}" font-size="18" font-weight="600" fill="#0f172a">${esc(r[2])}</text>
        <rect x="1032" y="${y - 24}" width="118" height="32" rx="16" fill="${r[4]}"/>
        <text x="1091" y="${y - 2}" text-anchor="middle" font-size="14" font-weight="800" fill="${r[5]}">${esc(r[3])}</text>
      `;
    })
    .join("");

  const content = `
    <!-- Left table -->
    <rect x="72" y="168" width="1100" height="802" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <text x="96" y="218" font-size="25" font-weight="800" fill="#0f172a">Refit Scorecard From Table 3.2 Sufficient Statistics (N = 296)</text>
    <text x="96" y="248" font-size="17" fill="#475569">R lavaan 0.6.17 + OpenMx 2.21.11 Wishart ML vs. Printed Mplus 5.2 MLR</text>
    <rect x="72" y="266" width="1100" height="44" fill="#f1f5f9"/>
    <text x="96" y="294" font-size="14" font-weight="700" fill="#475569">CLAIM</text>
    <text x="430" y="294" font-size="14" font-weight="700" fill="#475569">PUBLISHED (ABBOTT 2010)</text>
    <text x="790" y="294" font-size="14" font-weight="700" fill="#475569">REFIT (LAVAAN / OPENMX)</text>
    <text x="1052" y="294" font-size="14" font-weight="700" fill="#475569">VERDICT</text>
    ${rowsSvg}

    <rect x="96" y="868" width="1052" height="76" rx="12" fill="#eff6ff" stroke="#bfdbfe"/>
    <text x="122" y="900" font-size="18" font-weight="700" fill="#1e3a8a">Rule: Missing Raw Data Is Not Missing Evidence</text>
    <text x="122" y="928" font-size="17" fill="#1e40af">Always check Table 3.2 correlation/covariance matrices &amp; SDs before marking a study unavailable.</text>

    <!-- Right panel for real Abbott 2010 page 130 crop + blocker summary -->
    <rect x="1206" y="168" width="642" height="802" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <text x="1238" y="218" font-size="24" font-weight="800" fill="#0f172a">Primary Source Excerpt (p. 130)</text>
    <text x="1238" y="248" font-size="16" fill="#475569">Printed refined model &amp; Satorra–Bentler line</text>
    <!-- Placeholder region where refined_fit.png is composited by sharp -->
    <rect x="1238" y="272" width="578" height="330" rx="12" fill="#f8fafc" stroke="#cbd5e1"/>

    <rect x="1238" y="632" width="578" height="306" rx="14" fill="#f0fdfa" stroke="#99f6e4"/>
    <text x="1264" y="674" font-size="20" font-weight="800" fill="#0f766e">Logged Blocker Decision</text>
    <text x="1264" y="712" font-size="17" class="mono" fill="#115e59">blk-mplus-mlr-to-lavaan</text>
    <text x="1264" y="752" font-size="18" fill="#0f172a">• Source: Mplus 5.2 (MLR, raw data)</text>
    <text x="1264" y="788" font-size="18" fill="#0f172a">• Fallback: lavaan + OpenMx (ML)</text>
    <text x="1264" y="824" font-size="18" fill="#0f172a">• Sufficient stats: Table 3.2 (N = 296)</text>
    <text x="1264" y="860" font-size="18" fill="#0f172a">• Matrix PD: min λ = 0.0851, KMO = 0.925</text>
    <text x="1264" y="896" font-size="18" font-weight="700" fill="#0f766e">• Raw MLR scaling limit kept explicit</text>
  `;
  return svgSlideWrapper({
    tag: "Step 3 · Sufficient Statistics",
    title: "Rescuing a CFA Replication From Table 3.2",
    subtitle: "9 of 9 models refit",
    content,
  });
}

async function renderFramedDashboardSlide({ tag, title, subtitle, dashboardSvgPath, calloutTitle, calloutBody, outPngPath }) {
  const baseSvg = svgSlideWrapper({
    tag,
    title,
    subtitle,
    content: `
      <rect x="64" y="142" width="1792" height="72" rx="12" fill="#eff6ff" stroke="#bfdbfe"/>
      <text x="92" y="172" font-size="19" font-weight="800" fill="#1e3a8a">${esc(calloutTitle)}</text>
      <text x="92" y="200" font-size="17" fill="#1e40af">${esc(calloutBody)}</text>
      <rect x="64" y="232" width="1792" height="774" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    `,
  });

  const baseBuf = await sharp(Buffer.from(baseSvg)).png().toBuffer();
  const dashBuf = await sharp(dashboardSvgPath)
    .resize(1756, 742, { fit: "contain", background: "#f5f7fb" })
    .png()
    .toBuffer();

  await sharp(baseBuf)
    .composite([{ input: dashBuf, left: 82, top: 248 }])
    .png()
    .toFile(outPngPath);
}

async function main() {
  await mkdir(SLIDES_DIR, { recursive: true });

  // 1. Title slide
  await sharp(Buffer.from(renderTitleSlideSvg()))
    .png()
    .toFile(join(SLIDES_DIR, "01-title.png"));

  // 2. Architecture slide
  await sharp(Buffer.from(renderArchitectureSlideSvg()))
    .png()
    .toFile(join(SLIDES_DIR, "02-architecture.png"));

  // 3. Abbott launch slide
  await sharp(Buffer.from(renderAbbottLaunchSlideSvg()))
    .png()
    .toFile(join(SLIDES_DIR, "03-abbott-launch.png"));

  // 4. Chapters Board (live Abbott SVG)
  await renderFramedDashboardSlide({
    tag: "Step 1 · Complete Scope",
    title: "Account for Every Chapter & Research Question",
    subtitle: "Tab 1 · Chapters",
    dashboardSvgPath: join(DOCS_IMG, "abbott-01-chapters.svg"),
    calloutTitle: "Complete Coverage Means Accounting for Every Part — Not Silently Dropping Non-Quantitative Phases",
    calloutBody: "Chapter 3 (9 Appendix J models) and Chapter 4 (rivals & Table 4.1) are verified; RQ 4 (qualitative interviews) is explicitly tracked as out of covariance scope.",
    outPngPath: join(SLIDES_DIR, "04-chapters-board.png"),
  });

  // 5. Staleness & Compute (live Abbott SVG)
  await renderFramedDashboardSlide({
    tag: "Step 2 · Exhibit Freshness",
    title: "Bind Tables & Results to Cryptographic SHA-256 Hashes",
    subtitle: "Tab 2 · Staleness & Compute",
    dashboardSvgPath: join(DOCS_IMG, "abbott-02-staleness.svg"),
    calloutTitle: "Never Submit a Stale Table to Your Committee",
    calloutBody: "comparison.csv, matrix_checks.csv, and satorra_printed.csv are SHA-pinned. Any script rerun that alters a CSV immediately marks its chapter STALE.",
    outPngPath: join(SLIDES_DIR, "05-staleness-compute.png"),
  });

  // 6. Sufficient Statistics Scorecard + real Abbott 2010 page 130 crop
  const scoreBaseBuf = await sharp(Buffer.from(renderScorecardSlideSvg())).png().toBuffer();
  const refinedCrop = await sharp(join(ABBOTT_FIGURES, "refined_fit.png"))
    .resize(558, 310, { fit: "contain", background: "#ffffff" })
    .png()
    .toBuffer();
  await sharp(scoreBaseBuf)
    .composite([{ input: refinedCrop, left: 1248, top: 282 }])
    .png()
    .toFile(join(SLIDES_DIR, "06-sufficient-stats.png"));

  // 7. Disagreements & Self-Correction (live Abbott SVG)
  await renderFramedDashboardSlide({
    tag: "Step 4 · Two-Hypothesis Triage",
    title: "Test Our Own Assumptions & Formula First",
    subtitle: "Tab 3 · Disagreements & Blockers",
    dashboardSvgPath: join(DOCS_IMG, "abbott-03-issues.svg"),
    calloutTitle: "Three Methodological Lessons in One Dissertation",
    calloutBody: "1) CFI/RMSEA gap = MLR vs ML estimator boundary (not an author error).  2) chi2(2) = -21.803 documented without overclaiming.  3) CORRECTIONS.md caught our own Satorra–Bentler formula slip.",
    outPngPath: join(SLIDES_DIR, "07-disagreements-self-correction.png"),
  });

  // 8. Defense Dossier (live Abbott SVG)
  await renderFramedDashboardSlide({
    tag: "Step 5 · Committee Deliverable",
    title: "Export an Auditable Verification Appendix & Classroom Rubric",
    subtitle: "Tab 4 · Defense Dossier",
    dashboardSvgPath: join(DOCS_IMG, "abbott-04-dossier.svg"),
    calloutTitle: "Ready for Thesis Committees, Referees & Graduate Replication Seminars",
    calloutBody: "Exports VERIFICATION-APPENDIX.md with PubBug engineHash, pinned SHA-256s, blocker decisions, disagreements, and explicit unchecked scope. Grade on epistemic calibration.",
    outPngPath: join(SLIDES_DIR, "08-dossier-and-next.png"),
  });

  await writeFile(
    join(MEDIA_DIR, "scenes.json"),
    `${JSON.stringify(SCENES, null, 2)}\n`,
    "utf8",
  );
  console.log(`Rendered ${SCENES.length} 1920x1080 slides into ${SLIDES_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
