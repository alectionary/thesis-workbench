# YouTube Walkthrough Script (V6): Verifying a Dissertation with Thesis Workbench

**Target audience:** Graduate students writing a dissertation or checking a published study for a methods seminar  
**Runtime:** ~5 minutes 15 seconds (8 beats, 18 progressive-reveal frames, 1080p, screen-first without AI avatar)  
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

## Beat 3 — Tab 1: Chapters & Inline Source Preview (No AI Required)
- **Visuals:** Clean pre-AI Tab 1 (`1. Chapters`) showing the three chapter cards (including the qualitative interview phase kept openly visible) with **Run with AI** sitting quietly as an optional button in the top right (`03a`), then clicking **Preview** to inspect Chapter 3 text and printed fit indices inside the app (`03b`).
- **Narration:**
  > Opening the example dissertation brings you to Tab 1: Chapters. Right away — without needing any AI subscription — built-in checks scan every chapter and show whether it is verified, whether automatic checks flagged anything, and whether linked tables are up to date, while keeping the qualitative interview phase openly visible so nothing is quietly skipped. Click Preview on any chapter to read its text and numbers right inside the app.

## Beat 4 — Tab 2: Linked Tables, Side-by-Side CSVs & Analysis Scripts
- **Visuals:** Clean pre-AI Tab 2 (`2. Data & Tables`) highlighting linked tables (`Up to date`) and `Analysis Scripts` (`04a`), inline CSV preview of all 9 Appendix J factor models (`04b`), and inline Python verification script preview (`04c`).
- **Narration:**
  > Click Tab 2: Data and Tables. Every table in your dissertation is linked to the data file behind it — so if you re-run an R or Python script and a number changes, that table immediately flags as needing an update. Click Preview on any CSV to inspect all nine factor models side by side without opening Excel: all nine degrees of freedom match identically, and SRMR matches closely at 0.057. Right below that, under Analysis Scripts, you can preview any verification script, click Run whenever you want, or check that it repeats identically.

## Beat 5 — Tab 3: Built-In Discrepancy Cards & Page Evidence
- **Visuals:** Clean pre-AI Tab 3 (`3. Issues & Triage`) showing built-in checks before any AI is run: Hypothesis 1 banner, `Explained (not an error)` + `Refit script` on page 130, and `Needs review` + `Refit script` on page 131 (`05a`), then spotlighting the embedded page 130 crop (`05b`).
- **Narration:**
  > Click Tab 3: Issues and Triage. Before using any AI at all, built-in checks and refit scripts flag numeric mismatches and pair them with Hypothesis 1 discipline: always test whether our own script or software settings explain a difference before assuming an error in the dissertation. On this first card, the original study used Mplus on raw data while the refit used R on the printed correlation matrix, so CFI and RMSEA shift as expected while all nine degrees of freedom match — clearly marked Explained, not an error, with the actual crop from page 130 right beside the numbers. Right below it, page 131 prints a negative 21.803 scaled difference on two degrees of freedom when the model degrees of freedom differ by one — flagged clearly as Needs review.

## Beat 6 — Optional Step: Click Run with AI for Deeper Checks
- **Visuals:** Clicking **Run with AI** from the clean pre-AI Tab 1 to open the local AI picker (`Google Antigravity (Gemini)`, `Claude Code`, `Codex`, plus `Copy Prompt for Any Open AI Chat`) (`06a`), then what appears *after* you choose to run it: the live activity feed and `Latest AI Analysis` card (`06b`), followed by the new `Found by AI` catch on page 131 (`model CFI (.054)` and `criterion for CFI (.05)` directly underneath `CFI = .945`) (`06c`).
- **Narration:**
  > Everything up to here runs automatically on your laptop with no AI required. Now, if you want a second pair of eyes to read page screenshots, compare prose against tables, or draft extra verification scripts, you can optionally click Run with AI in the top right. Thesis Workbench automatically detects AI assistants already installed on your computer — such as Google Antigravity, Claude Code, or Codex — using your existing subscription, or lets you click Copy Prompt to paste into any open AI chat and sync back automatically. While it runs, you see a live plain-English activity feed. When it finishes, a Latest AI Analysis summary appears, and new findings are clearly labeled Found by AI — like this prose catch on page 131, where the text writes a CFI of 0.054 and a cutoff of 0.05 right underneath the printed CFI of 0.945.

## Beat 7 — Tab 4: Shareable Verification Report & Printable Certificate
- **Visuals:** Tab 4 (`4. Verification Report`) highlighting one-click export buttons (`Copy Text`, `Printable Certificate`, `CODECHECK (.yml)`, `Replication README`, `Download Report (.md)`) (`07a`), then the formatted Printable Certificate highlighting `← Back to Thesis Workbench` and `Print / Save PDF` (`07b`).
- **Narration:**
  > Finally, click Tab 4: Verification Report. Everything you checked — verified chapters, linked tables, scripts, discrepancy notes, and AI disclosure — compiles automatically into a clean report you can share with anyone reviewing your work. Copy the text, download the Markdown report, export a Replication README, or click Printable Certificate to open a formatted certificate ready to print or save as a PDF, with one click right back to Thesis Workbench.

## Beat 8 — Get Started at ThesisWorkbench.org
- **Visuals:** Clean full-width outro card with Mac & Windows one-line install commands (`08a`) and `thesisworkbench.org` + 3-step summary (`08b`).
- **Narration:**
  > Ready to check your own dissertation before you share it — or explore the built-in example? Visit thesisworkbench.org, copy the one-line installer for Mac or Windows, and start verifying your chapters in minutes.

---

## Rebuilding the Video Locally

```bash
# 1. Render all 18 progressive-reveal 1920x1080 frames
node scripts/build-walkthrough-v6.mjs

# 2. Download voiceover clips (if regenerating narration)
node scripts/download-v6-audio.mjs

# 3. Assemble final 1080p MP4 with embedded English subtitles and YouTube chapters
node scripts/assemble-walkthrough-v6.mjs
```
