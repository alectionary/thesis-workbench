#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderAllV3Frames, V3_BEATS } from "./build-walkthrough-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V3_DIR = join(MEDIA_DIR, "v3");
const AUDIO_DIR = join(V3_DIR, "audio");
const NORM_DIR = join(V3_DIR, "norm-audio");
const FRAMES_DIR = join(V3_DIR, "frames");
const CLIPS_DIR = join(V3_DIR, "clips");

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

const durationsByBeat = {};
for (const beat of V3_BEATS) {
  const mp3 = join(AUDIO_DIR, `${beat.id}.mp3`);
  if (!existsSync(mp3)) throw new Error(`Missing ElevenLabs MP3 for ${beat.id}: ${mp3}`);
  const wav = join(NORM_DIR, `${beat.id}.wav`);
  execFileSync(FFMPEG, [
    "-y",
    "-i",
    mp3,
    "-af",
    "loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.65",
    "-ar",
    "48000",
    "-ac",
    "2",
    wav,
  ]);
  durationsByBeat[beat.id] = probeDuration(wav);
}

await renderAllV3Frames(durationsByBeat);

const concatLines = [];
const srtEntries = [];
const chapters = [];
let cursor = 0;
let srtIndex = 1;
const XFADE = 0.35;

for (const beat of V3_BEATS) {
  const wav = join(NORM_DIR, `${beat.id}.wav`);
  const dur = durationsByBeat[beat.id];
  const clipOut = join(CLIPS_DIR, `${beat.id}.mp4`);

  chapters.push(`${formatChapterTime(cursor)} ${beat.chapterTitle}`);

  const chunks = splitCaptions(beat.narration);
  const perChunk = Math.max(0.4, (dur - 0.55) / chunks.length);
  for (let i = 0; i < chunks.length; i++) {
    const start = cursor + i * perChunk;
    const end = Math.min(cursor + dur - 0.15, start + perChunk);
    srtEntries.push(`${srtIndex++}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${chunks[i]}\n`);
  }

  const steps = beat.steps;
  if (steps.length === 1) {
    const png = join(FRAMES_DIR, `${steps[0].id}.png`);
    execFileSync(FFMPEG, [
      "-y",
      "-loop",
      "1",
      "-framerate",
      "30",
      "-i",
      png,
      "-i",
      wav,
      "-c:v",
      "libx264",
      "-tune",
      "stillimage",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-t",
      dur.toFixed(3),
      clipOut,
    ]);
  } else {
    const args = ["-y"];
    const stepDurs = steps.map((s, idx) => {
      const base = dur * s.weight;
      return idx < steps.length - 1 ? base + XFADE : base;
    });
    for (let i = 0; i < steps.length; i++) {
      const png = join(FRAMES_DIR, `${steps[i].id}.png`);
      args.push("-loop", "1", "-framerate", "30", "-t", stepDurs[i].toFixed(3), "-i", png);
    }
    args.push("-i", wav);

    const filterParts = [];
    for (let i = 0; i < steps.length; i++) {
      filterParts.push(`[${i}:v]format=yuv420p,fps=30,settb=AVTB[v${i}]`);
    }
    let prev = "v0";
    let offset = dur * steps[0].weight;
    for (let i = 1; i < steps.length; i++) {
      const outLabel = i === steps.length - 1 ? "vout" : `xf${i}`;
      filterParts.push(
        `[${prev}][v${i}]xfade=transition=fade:duration=${XFADE}:offset=${Math.max(0.2, offset).toFixed(3)}[${outLabel}]`,
      );
      prev = outLabel;
      offset += dur * steps[i].weight;
    }

    args.push(
      "-filter_complex",
      filterParts.join(";"),
      "-map",
      "[vout]",
      "-map",
      `${steps.length}:a`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-t",
      dur.toFixed(3),
      clipOut,
    );
    execFileSync(FFMPEG, args);
  }

  concatLines.push(`file '${clipOut.replace(/'/g, "'\\''")}'`);
  cursor += dur;
  console.log(`Built V3 beat ${beat.id} (${steps.length} reveal steps, ${dur.toFixed(2)}s)`);
}

const concatList = join(V3_DIR, "concat.txt");
writeFileSync(concatList, `${concatLines.join("\n")}\n`, "utf8");

const srtPath = join(MEDIA_DIR, "abbott-2010-walkthrough-v3.srt");
writeFileSync(srtPath, `${srtEntries.join("\n")}\n`, "utf8");

const chaptersPath = join(MEDIA_DIR, "youtube-chapters-v3.txt");
writeFileSync(chaptersPath, `${chapters.join("\n")}\n`, "utf8");

const rawMerged = join(V3_DIR, "merged-v3.mp4");
execFileSync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", rawMerged]);

const finalMp4 = join(MEDIA_DIR, "abbott-2010-walkthrough-v3.mp4");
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

console.log(`\nAssembled V3 final video: ${finalMp4} (${probeDuration(finalMp4).toFixed(1)}s)`);
console.log(`Subtitles: ${srtPath}`);
console.log("YouTube Chapters:\n" + chapters.join("\n"));
