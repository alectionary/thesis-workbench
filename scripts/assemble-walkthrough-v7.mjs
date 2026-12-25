#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CURSOR_ANIM_FPS,
  CURSOR_TOTAL_FRAMES,
  MISSION_STAGES,
  renderAllV7Frames,
  V7_SHOTS,
} from "./build-walkthrough-v7.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V7_DIR = join(MEDIA_DIR, "v7");
const AUDIO_DIR = join(V7_DIR, "audio");
const NORM_DIR = join(V7_DIR, "norm-audio");
const FRAMES_DIR = join(V7_DIR, "frames");
const ANIM_DIR = join(V7_DIR, "anim");
const CLIPS_DIR = join(V7_DIR, "clips");

const FFMPEG = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const FFPROBE = existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe";

function probeDuration(filePath) {
  const out = execFileSync(
    FFPROBE,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf8" },
  ).trim();
  return Number.parseFloat(out);
}

function formatSrtTime(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function formatChapterTime(sec) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function splitCaptions(text, maxChars = 76) {
  const words = text.split(/\s+/);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      chunks.push(cur);
      cur = w;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

mkdirSync(NORM_DIR, { recursive: true });
mkdirSync(CLIPS_DIR, { recursive: true });

// 1. Normalize all 18 atomic audio clips (each with comfortable breath pad; extra 0.35s for click shots)
const durationsByShot = {};
for (const shot of V7_SHOTS) {
  const mp3 = join(AUDIO_DIR, `${shot.id}.mp3`);
  if (!existsSync(mp3)) throw new Error(`Missing ElevenLabs MP3 for ${shot.id}: ${mp3}`);
  const wav = join(NORM_DIR, `${shot.id}.wav`);
  const padSec = shot.endClick ? 0.70 : 0.45;
  execFileSync(FFMPEG, [
    "-y",
    "-i",
    mp3,
    "-af",
    `loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=${padSec}`,
    "-ar",
    "48000",
    "-ac",
    "2",
    wav,
  ]);
  durationsByShot[shot.id] = probeDuration(wav);
}

// 2. Render all base frames + 32-frame 30 fps animated cursor sequences with exact proportional timeline ticks
const { totalDur, stagePositions } = await renderAllV7Frames(durationsByShot);

const concatLines = [];
const srtEntries = [];
const shotManifest = [];
let cursor = 0;
let srtIndex = 1;
const animDur = CURSOR_TOTAL_FRAMES / CURSOR_ANIM_FPS;

for (const shot of V7_SHOTS) {
  const wav = join(NORM_DIR, `${shot.id}.wav`);
  const dur = durationsByShot[shot.id];
  const clipOut = join(CLIPS_DIR, `${shot.id}.mp4`);
  const basePng = join(FRAMES_DIR, `${shot.id}.png`);

  shotManifest.push({
    id: shot.id,
    stageIndex: shot.stageIndex,
    title: shot.title,
    start: Number(cursor.toFixed(3)),
    duration: Number(dur.toFixed(3)),
  });

  const chunks = splitCaptions(shot.narration);
  const speakDur = Math.max(0.5, dur - (shot.endClick ? 0.60 : 0.35));
  const perChunk = speakDur / chunks.length;
  for (let i = 0; i < chunks.length; i++) {
    const start = cursor + i * perChunk;
    const end = Math.min(cursor + dur - 0.10, start + perChunk);
    srtEntries.push(`${srtIndex++}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${chunks[i]}\n`);
  }

  // Smooth edge-to-edge 30 fps live blue progress bar across x = 0..1920 via FFmpeg overlay!
  const barXExpr = `-1920+1920*(t+${cursor.toFixed(3)})/${totalDur.toFixed(3)}`;
  const headXExpr = `1920*(t+${cursor.toFixed(3)})/${totalDur.toFixed(3)}-3`;

  if (shot.endClick && dur > animDur + 0.25) {
    const staticDur = dur - animDur;
    const animPattern = join(ANIM_DIR, shot.id, "f-%03d.png");
    execFileSync(FFMPEG, [
      "-y",
      "-loop", "1", "-framerate", "30", "-t", staticDur.toFixed(3), "-i", basePng,
      "-framerate", String(CURSOR_ANIM_FPS), "-i", animPattern,
      "-f", "lavfi", "-i", `color=c=#38bdf8:s=1920x8:r=30:d=${dur.toFixed(3)}`,
      "-f", "lavfi", "-i", `color=c=#e0f2fe:s=6x16:r=30:d=${dur.toFixed(3)}`,
      "-i", wav,
      "-filter_complex",
      `[0:v]format=yuv420p,fps=30,setpts=PTS-STARTPTS[v0];[1:v]format=yuv420p,fps=30,setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1:a=0[vcat];[vcat][2:v]overlay=x='${barXExpr}':y=986:shortest=1[vbar];[vbar][3:v]overlay=x='${headXExpr}':y=982:shortest=1,format=yuv420p[vout]`,
      "-map", "[vout]",
      "-map", "4:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k",
      "-t", dur.toFixed(3),
      clipOut,
    ]);
  } else {
    execFileSync(FFMPEG, [
      "-y",
      "-loop", "1", "-framerate", "30", "-t", dur.toFixed(3), "-i", basePng,
      "-f", "lavfi", "-i", `color=c=#38bdf8:s=1920x8:r=30:d=${dur.toFixed(3)}`,
      "-f", "lavfi", "-i", `color=c=#e0f2fe:s=6x16:r=30:d=${dur.toFixed(3)}`,
      "-i", wav,
      "-filter_complex",
      `[0:v]format=yuv420p,fps=30[v0];[v0][1:v]overlay=x='${barXExpr}':y=986:shortest=1[vbar];[vbar][2:v]overlay=x='${headXExpr}':y=982:shortest=1,format=yuv420p[vout]`,
      "-map", "[vout]",
      "-map", "3:a",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k",
      "-t", dur.toFixed(3),
      clipOut,
    ]);
  }

  concatLines.push(`file '${clipOut.replace(/'/g, "'\\''")}'`);
  cursor += dur;
  console.log(`Built V7 shot ${shot.id} (${dur.toFixed(2)}s${shot.endClick ? " + animated cursor click" : ""})`);
}

// Build YouTube chapters from exact stage start timestamps
const chapters = stagePositions.map((st, idx) => {
  const titles = [
    "ThesisWorkbench.org & One-Line Install (Mac & Windows)",
    "The Start Screen: Drop a File or Explore an Example",
    "Tab 1: Chapters & Inline Source Preview (No AI Required)",
    "Tab 2: Linked Tables, 9-Model CSV & Verification Scripts",
    "Tab 3: Built-In Checks, Mplus vs. R & Page Evidence",
    "Optional Step: One-Click Run with AI & Page 131 Catch",
    "Tab 4: Shareable Verification Report & Printable PDF",
  ];
  return `${formatChapterTime(st.startSec)} ${titles[idx] || st.label}`;
});

writeFileSync(
  join(V7_DIR, "timeline-manifest.json"),
  JSON.stringify(
    {
      totalDuration: Number(totalDur.toFixed(3)),
      trackX1: 0,
      trackX2: 1920,
      stages: stagePositions,
      shots: shotManifest,
    },
    null,
    2,
  ),
  "utf8",
);

const concatList = join(V7_DIR, "concat.txt");
writeFileSync(concatList, `${concatLines.join("\n")}\n`, "utf8");

const srtPath = join(MEDIA_DIR, "thesis-workbench-walkthrough-v7.srt");
writeFileSync(srtPath, `${srtEntries.join("\n")}\n`, "utf8");

const chaptersPath = join(MEDIA_DIR, "youtube-chapters-v7.txt");
writeFileSync(chaptersPath, `${chapters.join("\n")}\n`, "utf8");

const rawMerged = join(V7_DIR, "merged-v7.mp4");
execFileSync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", rawMerged]);

const finalMp4 = join(MEDIA_DIR, "thesis-workbench-walkthrough-v7.mp4");
execFileSync(FFMPEG, [
  "-y",
  "-i",
  rawMerged,
  "-i",
  srtPath,
  "-c:v",
  "copy",
  "-c:a",
  "copy",
  "-c:s",
  "mov_text",
  "-metadata:s:s:0",
  "language=eng",
  "-movflags",
  "+faststart",
  finalMp4,
]);

console.log(`\nAssembled V7 final video: ${finalMp4} (${probeDuration(finalMp4).toFixed(1)}s)`);
console.log(`Subtitles: ${srtPath}`);
console.log("YouTube Chapters:\n" + chapters.join("\n"));
