# YouTube Walkthrough Script (V5): Verifying a Dissertation with Thesis Workbench

**Target audience:** Graduate students writing a dissertation or checking a published study for a methods seminar  
**Runtime:** ~5 minutes 15 seconds (9 beats, 19 progressive-reveal frames, 1080p)  
**Website:** [thesisworkbench.org](https://thesisworkbench.org/)  
**Repository:** [github.com/alectionary/thesis-workbench](https://github.com/alectionary/thesis-workbench)  
**Built-in example:** Bundled psychometric dissertation (`examples/abbott-2010`, 9 factor models, embedded page crops, and runnable verification script)

---

## Beat 1 — ThesisWorkbench.org & One-Line Install (Mac & Windows)
- **Visuals:** Live capture of `https://thesisworkbench.org/` hero (`01a`) transitioning to `https://thesisworkbench.org/#install` Quick Install card (`01b`).
- **Narration:**
  > If you are a graduate student working on your dissertation — or checking a published study for a methods seminar — you know how stressful it is to double-check every statistic, table, and model before sharing your work. Thesis Workbench brings all of that into one clean app on your laptop. Visit thesisworkbench.org, copy one install command for Mac or Windows, and paste it once. It sets everything up automatically and creates a double-clickable desktop app.

## Beat 2 — The Start Screen: Drop a File, Paste a Link, or Explore an Example
- **Visuals:** Clean Thesis Workbench Start Screen highlighting the PDF/Word/LaTeX/Markdown drop zone (`02a`), then highlighting **Explore an Example Dissertation** and **Explore an In-Progress Draft Example** (`02b`).
- **Narration:**
  > When you open Thesis Workbench, you land on this clean Start Screen. Drag in any dissertation PDF, Word document, LaTeX file, or Markdown chapter to run automatic statistical, table, and sample-size checks right away — or paste a direct PDF link. Want to see how everything works first? Click Explore an Example Dissertation right below to try every feature on a real psychometric dissertation with nine factor models.

## Beat 3 — Tab 1: Chapters, Inline Source Preview & Latest AI Summary
- **Visuals:** Tab 1 (`1. Chapters`) showing the three chapter cards (including the qualitative interview phase kept openly visible) and the `Latest AI Analysis` card below (`03a`), then clicking **Preview** to inspect Chapter 3 text and printed fit indices inside the app (`03b`).
- **Narration:**
  > Opening the example dissertation brings you to Tab 1: Chapters. Each chapter gets a simple card showing whether it is verified, whether automatic checks flagged anything, and whether its linked tables are up to date — including the qualitative interview phase kept openly visible so nothing is quietly skipped. Click Preview on any chapter to read its text and numbers right inside the app, and notice the Latest AI Analysis card sitting cleanly below the chapters.

## Beat 4 — One-Click Run with AI (Uses the AI Already on Your Computer)
- **Visuals:** Clicking **Run with AI** to open the local AI picker (`Google Antigravity (Gemini)`, `Claude Code`, `Codex`, plus `Copy Prompt for Any Open AI Chat` with `.thesis-workbench/inbox/` auto-sync) (`04a`), then the live scrolling activity feed and green completion banner with one-click jump buttons (`04b`).
- **Narration:**
  > Here is one of the biggest upgrades in Thesis Workbench: click Run with AI in the top right. Instead of making you copy and paste long prompts or pay for separate API keys, it automatically finds the AI assistants already on your computer — like Google Antigravity, Claude Code, or Codex — using your existing subscription. Prefer pasting into an open AI chat? Click Copy Prompt, and this page updates automatically as soon as the reply is saved. While it works, you see a live plain-English activity feed, and when it finishes, one click jumps straight to every new finding and script.

## Beat 5 — Tab 2: Linked Tables, Side-by-Side CSVs & Analysis Scripts
- **Visuals:** Tab 2 (`2. Data & Tables`) highlighting linked tables (`Up to date`) and `Analysis Scripts` (`05a`), inline CSV preview of all 9 Appendix J factor models (`05b`), and inline Python script preview (`simulation/verify_printed_checks.py`) (`05c`).
- **Narration:**
  > Click Tab 2: Data and Tables. Every table in your dissertation is linked to the data file behind it — so if you re-run an R or Python script and a number changes, that table immediately flags as needing an update. Click Preview on any CSV to inspect all nine factor models side by side without opening Excel: all nine degrees of freedom match identically, and SRMR matches closely at 0.057. Right below that, under Analysis Scripts, you can preview the verification script written by AI, click Run whenever you want, or verify that it repeats identically.

## Beat 6 — Tab 3: Plain-English Discrepancy Cards & Page Evidence
- **Visuals:** Tab 3 (`3. Issues & Triage`) highlighting the Hypothesis 1 banner and plain-English source/status pills (`Explained (not an error)`, `Refit script`, `AI added context`) (`06a`), then spotlighting the embedded page 130 crop right beside the printed and computed numbers (`06b`).
- **Narration:**
  > Click Tab 3: Issues and Triage. Automatic checks flag numeric mismatches and AI helps investigate why — but Thesis Workbench always tests Hypothesis 1 first: could our own script or software settings explain the difference before assuming a mistake in the paper? Look at the plain-English badges on this first card: Refit script, AI added context, and Explained — not an error. Because the original study used Mplus on raw data while the refit used R on the printed correlation matrix, CFI and RMSEA shift as expected while all nine degrees of freedom match. And the actual cropped page from page 130 sits right beside the numbers.

## Beat 7 — Automatic Checks + AI Working Together (Page 131 Catch)
- **Visuals:** Tab 3 scrolled to the `Found by AI` / `Needs review` card for the page 131 CFI prose typo (`07a`), then spotlighting the embedded page 131 screenshot where `model CFI (.054)` and `criterion for CFI (.05)` appear right beneath `CFI = .945` (`07b`).
- **Narration:**
  > Scroll down and you see how automatic checks and AI work together. On page 131, the printed Satorra-Bentler difference is negative 21.803 on two degrees of freedom, when the printed model degrees of freedom differ by one — flagged clearly as Needs review. Right below it, marked Found by AI, is a brand-new catch directly from reading the page screenshot: the dissertation text cites a CFI of 0.054 and a cutoff of 0.05 right underneath the actual printed CFI of 0.945. And at the bottom, Data and Software Notes documents software differences and non-statistical chapters cleanly.

## Beat 8 — Tab 4: Shareable Verification Report & Printable Certificate
- **Visuals:** Tab 4 (`4. Verification Report`) highlighting one-click export buttons (`Copy Text`, `Printable Certificate`, `CODECHECK (.yml)`, `Replication README`, `Download Report (.md)`) (`08a`), then the formatted Printable Certificate highlighting `← Back to Thesis Workbench` and `Print / Save PDF` (`08b`).
- **Narration:**
  > Finally, click Tab 4: Verification Report. Everything you checked — verified chapters, linked tables, scripts, discrepancy notes, and AI disclosure — compiles automatically into a clean report you can share with anyone reviewing your work. Copy the text, download the Markdown report, export a Replication README, or click Printable Certificate to open a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.

## Beat 9 — Get Started at ThesisWorkbench.org
- **Visuals:** Clean outro card with Mac & Windows one-line install commands (`09a`) and `thesisworkbench.org` + 3-step summary (`09b`).
- **Narration:**
  > Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.

---

## Rebuilding the Video Locally

```bash
# 1. Render all 19 progressive-reveal 1920x1080 frames
node scripts/build-walkthrough-v5.mjs

# 2. Download voiceover clips (if regenerating narration)
node scripts/download-v5-audio.mjs

# 3. Assemble final 1080p MP4 with embedded English subtitles and YouTube chapters
node scripts/assemble-walkthrough-v5.mjs
```
