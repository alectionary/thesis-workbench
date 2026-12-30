# YouTube Walkthrough Script (V9): Private Self-Review & Dissertation Workspace on PubBug (Okusipe 2026)

**Target audience:** Graduate students checking an unpublished draft or dissertation before submission, or verifying a published study for a methods seminar  
**Example Dissertation:** Obafemi McArthur Okusipe (2026), *Assessment of United Kingdom Universities’ Biodiversity Action Plans* (University of Surrey; DOI `10.15126/thesis.902434`)  
**Format:** 19 atomic shots, 1 audio clip per shot, 30 fps animated browser clicks, full-width QuickTime-aligned timeline bar, no AI avatar  
**YouTube Video:** [youtu.be/XN1xW56IzL4](https://youtu.be/XN1xW56IzL4)  
**Browser Self-Review:** [pubbug.org/author-review](https://pubbug.org/author-review)  
**Repository:** [github.com/dnncha/pubbug](https://github.com/dnncha/pubbug) (PR `#265`)  
**QA Gate:** Verified automatically via `node scripts/verify-walkthrough-video-v9.mjs` (`.agents/skills/walkthrough-video-qa/SKILL.md`)

---

## Stage 1 — Author Review (Browser Self-Review, No DOI Needed)
- **Shot 01 (`01-author-review-landing`):** `https://pubbug.org/author-review` landing page → animated cursor clicks `Dissertation workspace`.
  > Checking every statistic, table, and script in a draft before you share it is stressful. On PubBug's Author Review page, you can run a private self-review right in your browser — with no account and no published DOI needed. Drop a single manuscript for a quick check, or click Dissertation workspace to check your full project.
- **Shot 02 (`02-author-review-workspace-top`):** Inline Dissertation & Reproducibility Workspace open (`Author draft (private, no DOI)` + optional DOI left blank + `1. 7-Rule Script Portability Preflight` catching `P0` hardcoded path & `P1` unseeded RNG) → animated cursor clicks `Pin exhibit SHA-256 hashes`.
  > The Dissertation workspace opens right on the page and keeps your unpublished draft in your browser. Leave the DOI blank for private work. Drop in your chapters, analysis scripts, and tables, and the built-in portability check immediately catches brittle code — like hardcoded file paths and unseeded random numbers — with plain-English fixes.
- **Shot 03 (`03-author-review-workspace-bottom`):** Scrolled browser workspace showing `in_sync` exhibit freshness, `H1+H2 logged` Two-Hypothesis disagreement ledger, local Committee / CODECHECK / SSDE download buttons, and opt-in `Screen 2 cited reference(s) on /screen` (only public citation IDs — never draft text).
  > Right below, you can pin output tables to catch stale numbers, log discrepancies by checking your own code first, download committee reports, or optionally screen only your cited references without uploading draft text. And for full multi-hundred-page dissertation PDFs, you can launch the matching desktop app right on your laptop.

## Stage 2 — Local App (`pubbug dissertation app`)
- **Shot 04 (`04-start-screen-drop`):** Updated local Start Screen drop zone + `"Or paste a public PDF link or published DOI (e.g. 10.12794/...)"` bar.
  > Open the local app and you land on this clean Start Screen. Drop in any PDF, Word document, LaTeX file, or Markdown chapter — or paste a direct PDF link or published DOI — to run automatic statistical, table, and sample-size checks right on your laptop.
- **Shot 05 (`05-start-screen-example`):** Spotlight on **Explore an Example Dissertation** → animated cursor clicks `Open`.
  > Want to see how it works before using your own files? Click Open on Explore an Example Dissertation to try a real 2026 climate policy study with reversed ANOVA and correlation findings.

## Stage 3 — Chapters
- **Shot 06 (`06-tab1-chapters`):** Clean pre-AI Tab 1 (`1. Chapters`) showing 8 automatic flags in Chapter 4 and out-of-scope qualitative interviews → animated cursor clicks `Preview` on Chapter 4.
  > You start on Tab 1: Chapters. With no AI account needed, built-in checks scan every chapter, immediately flag eight statistical issues in Chapter 4, and keep the qualitative interview section openly visible so nothing is skipped. Let's click Preview on Chapter 4.
- **Shot 07 (`07-tab1-preview`):** Inline Chapter 4 preview highlighting the printed ANOVA and correlation results → cursor closes modal.
  > You can read the chapter text and every printed statistical result right inside the app without digging through folders. Next, let's switch to Tab 2: Data and Tables.

## Stage 4 — Data & Tables
- **Shot 08 (`08-tab2-tables`):** Clean pre-AI Tab 2 linked tables (`Up to date`) → animated cursor clicks `Preview` on `outputs/anova_checks.csv`.
  > Each table in your dissertation is linked to the data file behind it. If you re-run an analysis script and a file changes, its table immediately flags as needing an update. Let's preview the ANOVA verification table.
- **Shot 09 (`09-tab2-csv-numbers`):** Inline ANOVA CSV modal spotlighting the page 206 (`F = 19.92, p > 0.05` vs `2.73e-05`) and page 171 (`p = 0.05` vs `0.0452`) rows → cursor closes modal.
  > Without even opening Excel, you can compare printed results against exact recomputed values side by side. Look at the highlighted rows: on page 206, an F of 19.92 is reported as p greater than 0.05 and not significant, when the exact p-value is 2.73 times ten to the minus five. And on page 171, p equals 0.0452 was rounded to 0.05 and called not significant. Now let's preview the verification script underneath.
- **Shot 10 (`10-tab2-script`):** Inline Python script preview (`scripts/verify_okusipe_checks.py`) → cursor closes modal.
  > You can inspect every line of any verification script before clicking Run or checking that it gives identical results on repeat runs. Now let's open Tab 3: Issues and Triage.

## Stage 5 — Built-In Checks
- **Shot 11 (`11-tab3-check-our-work`):** Clean pre-AI Tab 3 Card 1 spotlighting `Explained (not an error)`, `PRINTED` (`t(10) = -1.88, p < 0.05`), `COMPUTED` (`one-tailed p = 0.0448`), and `Check our work first`.
  > Before using any AI, built-in checks flag numeric mismatches — and always ask you to check your own work first before blaming the dissertation. Here, a default two-tailed check flags t equals minus 1.88 with p less than 0.05. Reading the text shows the author explicitly specified a one-tailed t-test, where the one-tailed p is 0.0448, so this card is marked Explained — not an error.
- **Shot 12 (`12-tab3-page195-crop`):** Same clean Tab 3 spotlighting the embedded page 195 paragraph crop right beside the numbers.
  > And right beside those numbers sits the actual cropped paragraph from page 195 of the dissertation, so you can click to zoom in and verify the exact wording with your own eyes.
- **Shot 13 (`13-tab3-page206-builtin`):** Pre-AI Tab 3 scrolled to Card 2 spotlighting `Needs review`, `F(2, 18) = [19.92], p > 0.05` vs `p = 2.73e-05`, and the embedded page 206 crop → animated cursor clicks top-right `Run with AI`.
  > Scroll down to the next card and you see a real conclusion reversal. On page 206, the dissertation reports F of 2 and 18 equals 19.92 with p greater than 0.05 and calls it not statistically significant, even though the exact p-value is 2.73 times ten to the minus five. That stays clearly flagged as Needs review.

## Stage 6 — Optional AI
- **Shot 14 (`14-optional-ai-picker`):** Clean pre-AI `Run AI Analysis` modal → animated cursor clicks `Run`.
  > Everything you just saw runs automatically on your laptop with no AI required. If you want a second pair of eyes to read page screenshots, compare text against tables, or draft extra scripts, you can optionally click Run with AI. It detects AI assistants already on your computer — using your existing subscription — or lets you copy a prompt into any AI chat window and sync back automatically.
- **Shot 15 (`15-optional-ai-results`):** Live activity feed completion banner + `Latest AI Analysis` card → animated cursor clicks `View Findings`.
  > If you choose to run AI, a live activity feed shows every step in plain English. When it finishes, a Latest AI Analysis summary appears right below your chapters, and one click jumps straight to what it found.
- **Shot 16 (`16-optional-ai-app410-catch`):** Post-AI Tab 3 spotlighting `Found by AI`, the `PRINTED`/`COMPUTED` boxes (`Count = 11, Sum = 178 & 220` vs `Count = 10, Sum = 89 & 110`), and the embedded Appendix 4.10 Excel screenshot crop.
  > New discoveries are clearly labeled Found by AI. Reading the Appendix 4.10 Excel screenshot, the AI caught a hidden spreadsheet bug: the paired t-test uses ten observations, while the ANOVA directly underneath accidentally included the Total row as an eleventh data point, inflating variance fiftyfold and collapsing F from 2.27 down to 0.1075.

## Stage 7 — Report & PDF
- **Shot 17 (`17-tab4-report-certificate`):** Tab 4 export buttons → animated cursor clicks `Printable Certificate`.
  > Finally, Tab 4 compiles everything you verified — chapters, linked tables, scripts, discrepancy notes, and whether optional AI was used — into one shareable Verification Report. Let's click Printable Certificate.
- **Shot 18 (`18-printable-certificate`):** Formatted Okusipe (2026) Printable Certificate spotlighting `Print / Save PDF` and `← Back to Thesis Workbench`.
  > That opens a formatted certificate ready to print or save as a PDF, with one click right back to the workspace.
- **Shot 19 (`19-outro`):** Clean full-width outro with `pubbug.org/author-review` (browser self-review, no DOI needed) and `pubbug dissertation app --open` / `pubbug dissertation check ./chapter-1.pdf`.
  > Ready to check your own draft or dissertation before you share it? Start privately right in your browser at pubbug.org/author-review — with no install and no DOI needed — or launch the local desktop app for full dissertation PDFs and repeat-run checks.

---

## Rebuilding & Verifying Locally

```bash
# 1. Assemble final 1080p MP4 (30 fps animated cursor clicks + edge-to-edge timeline)
node scripts/assemble-walkthrough-v9.mjs

# 2. Run mandatory automated QA gate & extract all 19 midpoint MP4 frames
node scripts/verify-walkthrough-video-v9.mjs
```
