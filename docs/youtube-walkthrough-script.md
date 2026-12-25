# YouTube Walkthrough Script (V7): Verifying a Dissertation with Thesis Workbench

**Target audience:** Graduate students writing a dissertation or checking a published study for a methods seminar  
**Runtime:** ~5 minutes 09 seconds (18 atomic shots, 1 audio clip per shot, 30 fps animated browser clicks, full-width QuickTime-aligned timeline bar, no AI avatar)  
**Website:** [thesisworkbench.org](https://thesisworkbench.org/)  
**Repository:** [github.com/alectionary/thesis-workbench](https://github.com/alectionary/thesis-workbench)  
**QA Gate:** Verified automatically via `node scripts/verify-walkthrough-video.mjs` (`.agents/skills/walkthrough-video-qa/SKILL.md`)

---

## Stage 1 — Install (0:00)
- **Shot 01 (`01-website-hero`):** `https://thesisworkbench.org/` hero → animated cursor clicks `One-Line Install (Mac & Windows)`.
  > Checking every statistic, table, and model in a dissertation before you share it is stressful. Thesis Workbench brings those checks into one clean app on your laptop — free and open source, for Mac and Windows.
- **Shot 02 (`02-website-install`):** `https://thesisworkbench.org/#install` Quick Install card (Mac & Windows one-line installer).
  > Visit thesisworkbench.org, pick Mac or Windows, and paste one install command once. It sets up a double-clickable desktop app automatically.

## Stage 2 — Start Screen (0:24)
- **Shot 03 (`03-start-screen-drop`):** Clean Start Screen drop zone + PDF link bar.
  > Open the app and you land on this clean Start Screen. Drop in any PDF, Word document, LaTeX file, or Markdown chapter — or paste a direct PDF link — to run automatic statistical, table, and sample-size checks right on your laptop.
- **Shot 04 (`04-start-screen-example`):** Spotlight on **Explore an Example Dissertation** → animated cursor clicks `Open`.
  > Want to see how it works before using your own files? Click Open on Explore an Example Dissertation to try a real psychometric study with nine factor models.

## Stage 3 — Chapters (0:50)
- **Shot 05 (`05-tab1-chapters`):** Clean pre-AI Tab 1 (`1. Chapters`) → animated cursor clicks `Preview` on Chapter 3.
  > You start on Tab 1: Chapters. With no AI account needed, built-in checks scan every chapter and show what is verified, whether anything was flagged, and keep qualitative chapters openly visible so nothing is skipped. Let's click Preview on Chapter 3.
- **Shot 06 (`06-tab1-preview`):** Inline Chapter 3 preview highlighting the printed Appendix J fit lines → cursor closes modal.
  > You can read the chapter text and every printed model fit statistic right inside the app without digging through folders. Next, let's switch to Tab 2: Data and Tables.

## Stage 4 — Data & Tables (1:19)
- **Shot 07 (`07-tab2-tables`):** Clean pre-AI Tab 2 linked tables (`Up to date`) → animated cursor clicks `Preview` on `outputs/comparison.csv`.
  > Each table in your dissertation is linked to the data file behind it. If you re-run an analysis script and a file changes, its table immediately flags as needing an update. Let's preview the nine-model comparison table.
- **Shot 08 (`08-tab2-csv-numbers`):** Inline 9-model CSV modal with cell-level spotlights on `DF_PUB` / `DF_OURS` (all 9 rows match) and the `refined` row `SRMR_PUB` (`0.057`) vs `SRMR_OURS` (`0.0578`) → cursor closes modal.
  > Without even opening Excel, you can compare all nine factor models side by side. Look at the highlighted degrees-of-freedom columns: all nine match identically. And on the refined model row, the printed SRMR of 0.057 matches our refit at 0.0578. Now let's preview the verification script underneath.
- **Shot 09 (`09-tab2-script`):** Inline Python script preview highlighting `satorra_bentler(...)` → cursor closes modal.
  > You can inspect every line of any verification script before clicking Run or checking that it gives identical results on repeat runs. Now let's open Tab 3: Issues and Triage.

## Stage 5 — Built-In Checks (2:13)
- **Shot 10 (`10-tab3-check-our-work`):** Clean pre-AI Tab 3 spotlighting `PRINTED` (Mplus 5.2 MLR), `COMPUTED` (lavaan Wishart ML), `Check our work first`, and `Explained (not an error)` (without highlighting the page 130 crop yet).
  > Before using any AI, built-in checks and refit scripts flag numeric mismatches — and always ask you to check your own work first before blaming the dissertation. Here, the original study ran Mplus on raw participant data, while the refit ran R on the printed correlation matrix. That software difference naturally shifts CFI and RMSEA even though all nine degrees of freedom match, so this card is marked Explained — not an error.
- **Shot 11 (`11-tab3-page130-crop`):** Same clean Tab 3 now spotlighting the embedded page 130 crop right beside the numbers.
  > And right beside those numbers sits the actual cropped paragraph from page 130 of the dissertation, so you can click to zoom in and verify every printed digit with your own eyes.
- **Shot 12 (`12-tab3-page131-builtin`):** Pre-AI Tab 3 scrolled to Card 2 spotlighting `Needs review` and `-21.803` on 2 df vs `179 - 178 = 1` df → animated cursor glides to the top-right blue `Run with AI` button and clicks.
  > Scroll down to the next card and you see a real open question. On page 131, the dissertation prints a negative 21.803 scaled chi-square difference on two degrees of freedom, even though the two models differ by only one degree of freedom — 179 minus 178. That stays clearly flagged as Needs review.

## Stage 6 — Optional AI (3:24)
- **Shot 13 (`13-optional-ai-picker`):** Clean pre-AI `Run AI Analysis` modal (local AI assistants + `Copy Prompt for Any Open AI Chat`) → animated cursor clicks `Run`.
  > Everything you just saw runs automatically on your laptop with no AI required. If you want a second pair of eyes to read page screenshots, compare text against tables, or draft extra scripts, you can optionally click Run with AI. It detects AI assistants already on your computer — using your existing subscription — or lets you copy a prompt into any open AI chat and sync back automatically.
- **Shot 14 (`14-optional-ai-results`):** Live activity feed completion banner + `Latest AI Analysis` card → animated cursor clicks `View Findings`.
  > If you choose to run AI, a live activity feed shows every step in plain English. When it finishes, a Latest AI Analysis summary appears right below your chapters, and one click jumps straight to what it found.
- **Shot 15 (`15-optional-ai-p131-catch`):** Post-AI Tab 3 spotlighting `Found by AI`, the `PRINTED` box (`model CFI (.054)` / `criterion for CFI (.05)`), and the page 131 crop showing `CFI = .945` directly above `.054`.
  > New discoveries are clearly labeled Found by AI. Reading the page 131 screenshot, the AI caught a subtle typo in the text: right underneath the printed CFI of 0.945, the paragraph writes model CFI 0.054 and criterion 0.05 — visible immediately in the crop right beside it.

## Stage 7 — Report & PDF (4:29)
- **Shot 16 (`16-tab4-report-certificate`):** Tab 4 export buttons → animated cursor clicks `Printable Certificate`.
  > Finally, Tab 4 compiles everything you verified — chapters, linked tables, scripts, discrepancy notes, and whether optional AI was used — into one shareable Verification Report. Let's click Printable Certificate.
- **Shot 17 (`17-printable-certificate`):** Formatted Printable Certificate spotlighting `Print / Save PDF` and `← Back to Thesis Workbench`.
  > That opens a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.
- **Shot 18 (`18-outro`):** Clean full-width outro with `thesisworkbench.org` and Mac & Windows one-line install commands.
  > Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.

---

## Rebuilding & Verifying Locally

```bash
# 1. Assemble final 1080p MP4 (30 fps animated cursor clicks + edge-to-edge timeline)
node scripts/assemble-walkthrough-v7.mjs

# 2. Run mandatory automated QA gate & extract all 18 midpoint MP4 frames
node scripts/verify-walkthrough-video.mjs
```
