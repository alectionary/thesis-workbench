---
name: walkthrough-video-qa
description: Mandatory pre-render and post-encode QA checklist and automated gate for Thesis Workbench walkthrough videos. Enforces plain-English graduate-student script clarity, zero guessed timing weights (1 atomic clip per visual state), exact cell/element highlighting synced to spoken numbers, animated browser cursor interactions, edge-to-edge timeline alignment with QuickTime/YouTube scrubbers, and frame-by-frame inspection of the final encoded MP4.
---

# Walkthrough Video QA Skill

Run this checklist **before generating narration** and **after encoding the final `.mp4`** on every walkthrough video update. Never deliver a video that has not passed both the automated gate (`node scripts/verify-walkthrough-video.mjs`) and the visual frame-vs-transcript audit.

## 1. Script & Audience Audit (Run BEFORE Generating Audio)

Every spoken sentence and every on-screen callout card must pass all of these rules:

- **Target audience is graduate students.** Never address "professors", "committee members", or software engineers unless describing an optional audience neutrally.
- **Zero internal or technical jargon.** Reject words/phrases that normal graduate students do not know or do not care about:
  - `Hypothesis 1 discipline`, `PubBug`, `SHA-256`, `allow_network`, `127.0.0.1`, `FIXED_IN_PROSE`, `Note corrected`, `Defense Dossier`, `deterministic forensic engine`.
  - Never sell runtime prerequisites (like `Node.js` or `Python`) as headline features.
- **No AI avatar or fake presenter name.** Never overlay a synthetic headshot or labels like `Methods Guide`.
- **No blanket "100% local / zero upload" claims** when optional `Run with AI` is shown.
- **True chronological honesty (Pre-AI → Optional AI → Post-AI):**
  - Every capture shown *before* the optional `Run with AI` beat must be taken from a genuinely clean pre-AI workspace (no green AI completion banner, no `Latest AI Analysis` card, no `AI added context` or `Found by AI` badges).
  - Explicitly introduce `Run with AI` as an **optional** step.
- **Readable typography:** Never put long header pills or badges in `ALL UPPERCASE`; use clean mixed/sentence case (e.g., `thesisworkbench.org · Free · Mac & Windows`).

## 2. Exact Audio ↔ Visual Synchronization Rule

**NEVER use hand-guessed fractional `weight` splits inside a long multi-topic audio clip.**

- Use **1 atomic audio clip per visual shot** (each shot covers one focused UI view or one focused highlight).
- Every specific number, column, row, badge, or screenshot mentioned in a shot's spoken narration **MUST**:
  1. Be **100% visible (not scrolled off-screen or clipped)** inside that shot's captured screenshot, AND
  2. Have an **explicit visual spotlight box tightly enclosing that exact number, column, row, or crop** during that exact shot — and **NOT** during an unrelated earlier shot!
- Example: Never highlight a cropped dissertation page screenshot while the narration is explaining a one-tailed vs. two-tailed statistical check; highlight the numeric check in Shot A, then highlight the cropped dissertation screenshot in Shot B when the narration actually points to the screenshot.

## 3. Natural Browser Feel (Animated Cursor & Clicks)

- Avoid jarring static slide jumps between views.
- Whenever the walkthrough navigates to a tab, clicks `Open`, opens a `Preview` modal, closes a modal, clicks `Run with AI`, or opens `Printable Certificate`, animate a crisp macOS cursor at 30 fps gliding smoothly onto the exact target button/tab, displaying a hover highlight + click ripple ring right before switching to the resulting view.
- Never animate a cursor clicking a button or tab that is not actually visible in the current screenshot (e.g., scrolled off-screen).

## 4. Edge-to-Edge QuickTime-Aligned Timeline Bar

- The walkthrough timeline bar at the bottom of the 1920×1080 frame **must span edge-to-edge (`x = 0` to `x = 1920`)** so its fill matches QuickTime's and YouTube's playback scrubber bar 1-to-1.
- Position every stage/chapter marker at its **exact proportional timestamp** (`(stageStartSec / totalDurationSec) * 1920`), never evenly spaced.
- Advance the blue progress fill continuously at **30 fps** (`(t / totalDurationSec) * 1920`).

## 5. Mandatory Post-Encode Verification

1. Run the automated gate:
   ```bash
   node scripts/verify-walkthrough-video.mjs
   ```
   This validates:
   - Zero forbidden jargon or ALL-CAPS header pills in script & SVGs.
   - 1-to-1 shot-to-audio mapping (no multi-step guessed weight splits).
   - Edge-to-edge timeline (`x=0..1920`) with exact proportional chapter ticks.
   - `ffprobe` stream health (1920×1080 H.264 30fps, 48 kHz AAC stereo, embedded `mov_text` English subtitles, audio/video duration delta `< 0.25s`).
   - Extracts **1 PNG frame directly from the final encoded `.mp4` at the exact midpoint of every shot** into `media/okusipe-2026-video/v8/qa-frames/`.
2. **Visually inspect EVERY extracted `.mp4` frame side-by-side against that shot's exact spoken narration.** Confirm:
   - Every spoken number/element is visible, unclipped, and highlighted in that exact frame.
   - Zero text overlaps from spotlight pills.
   - Zero leaked AI banners in pre-AI shots.
   - Timeline fill matches the shot's exact timestamp proportion.

## 6. Automated YouTube Upload (`scripts/upload-youtube.mjs`)

**Do NOT use browser automation (`setInputFiles`) on `studio.youtube.com`:** YouTube Studio runs alongside Google authentication frames, so browser sandboxes block programmatic file uploads there. Instead, upload via the official zero-dependency YouTube Data API v3 CLI (`scripts/upload-youtube.mjs`), which uploads both the `.mp4` (resumable upload) and timed `.srt` caption track (`captions.insert`), sets `privacyStatus: "unlisted"` by default (allowed without Google compliance audit since YouTube's Nov 2, 2026 policy update), and can auto-update embedded links across `site/index.html` and docs.

### One-Time OAuth Setup (stored outside the repo at `~/.config/thesis-workbench/`, mode `0600`)

1. In [Google Cloud Console](https://console.cloud.google.com/):
   - Create/select a project and enable **YouTube Data API v3**.
   - Under **Google Auth Platform → Audience / OAuth consent screen**, set User Type **External**, add your YouTube Google account as a **Test user**, and add scopes `youtube.upload` and `youtube.force-ssl` (or let the consent prompt request them).
   - Under **Clients / Credentials → Create Credentials → OAuth client ID → Desktop app**, download the JSON file.
2. Import and authorize once:
   ```bash
   node scripts/upload-youtube.mjs --setup ~/Downloads/client_secret_*.json
   ```
3. Verify the connected channel anytime:
   ```bash
   node scripts/upload-youtube.mjs --status
   ```

### Every Subsequent Walkthrough Upload (1 Command, Zero Manual Clicks)

```bash
node scripts/upload-youtube.mjs --privacy unlisted --update-docs
```

This automatically uploads `media/okusipe-2026-video/thesis-workbench-walkthrough-v8.mp4` + `thesis-workbench-walkthrough-v8.srt` + `youtube-chapters-v8.txt` as an **Unlisted** video, updates the YouTube video ID in `site/index.html`, `README.md`, `docs/okusipe-2026-walkthrough.md`, and `docs/youtube-walkthrough-script.md`, and prints the exact `https://youtu.be/<id>` and YouTube Studio edit URLs.
