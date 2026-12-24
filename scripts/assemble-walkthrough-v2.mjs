#!/usr/bin/env node
// V2 Video Assembler:
// 1. Probes exact ElevenLabs MP3 audio duration for each of the 12 beats
// 2. Allocates progressive sub-step reveal timings inside every beat
// 3. Renders all 26 progressive 1920x1080 frames with exact SpaceX mission-timeline progress & T+ clock
// 4. Stitches all 26 frames with smooth 0.35s xfade dissolve transitions + normalized ElevenLabs narration
// 5. Outputs abbott-2010-walkthrough-v2.mp4, .srt subtitles, and YouTube chapters
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BEATS, renderAllV2Frames } from "./build-walkthrough-v2.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const V2_DIR = join(MEDIA_DIR, "v2");
const AUDIO_DIR = join(V2_DIR, "audio");
const FRAMES_DIR = join(V2_DIR, "frames");
const CLIPS_DIR = join(V2_DIR, "clips");

function probeDuration(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" },
  ).trim();
  const dur = Number(out);
  if (!Number.isFinite(dur) || dur <= 0) {
    throw new Error(`Invalid duration (${out}) for ${filePath}`);
  }
  return dur;
}

function fmtSrtTime(sec) {
  const msTotal = Math.round(sec * 1000);
  const h = Math.floor(msTotal / 3_600_000);
  const m = Math.floor((msTotal % 3_600_000) / 60_000);
  const s = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function fmtChapterTime(sec) {
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function splitCaptionChunks(text) {
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
  const chunks = [];
  for (const s of sentences) {
    const trimmed = s.trim();
    if (trimmed.length <= 98) {
      chunks.push(trimmed);
    } else {
      const words = trimmed.split(/\s+/);
      const mid = Math.ceil(words.length / 2);
      chunks.push(words.slice(0, mid).join(" "));
      chunks.push(words.slice(mid).join(" "));
    }
  }
  return chunks.filter(Boolean);
}

async function main() {
  await mkdir(CLIPS_DIR, { recursive: true });

  // Pass 1: Normalize each beat's ElevenLabs MP3 to 48kHz stereo WAV with natural lead/tail pauses
  const timingBeats = [];
  let cursor = 0;

  for (const beat of BEATS) {
    const mp3Path = join(AUDIO_DIR, `${beat.id}.mp3`);
    if (!existsSync(mp3Path)) {
      throw new Error(`Missing ElevenLabs audio file: ${mp3Path}`);
    }
    const wavPath = join(CLIPS_DIR, `${beat.id}.wav`);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        mp3Path,
        "-af",
        "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11,adelay=450|450,apad=pad_dur=0.75",
        "-ar",
        "48000",
        "-ac",
        "2",
        wavPath,
      ],
      { stdio: "pipe" },
    );

    const speechDur = probeDuration(mp3Path);
    const beatDur = probeDuration(wavPath);
    const weightSum = beat.steps.reduce((s, st) => s + st.weight, 0);

    let stepCursor = cursor;
    const timedSteps = beat.steps.map((st) => {
      const d = (st.weight / weightSum) * beatDur;
      const entry = {
        id: st.id,
        startSec: stepCursor,
        durationSec: d,
      };
      stepCursor += d;
      return entry;
    });

    timingBeats.push({
      ...beat,
      wavPath,
      speechDur,
      startSec: cursor,
      durationSec: beatDur,
      steps: timedSteps,
    });
    cursor += beatDur;
  }

  const timingManifest = { totalDuration: cursor, beats: timingBeats };
  await writeFile(join(V2_DIR, "timing.json"), `${JSON.stringify(timingManifest, null, 2)}\n`, "utf8");

  // Pass 2: Render all progressive 1920x1080 frames with exact SpaceX progress bar & T+ clock
  await renderAllV2Frames(timingManifest);

  // Pass 3: Build per-beat video clips with smooth 0.35s xfade progressive reveals between sub-steps!
  const concatEntries = [];
  const srtBlocks = [];
  const chapterLines = [];
  let srtIdx = 1;
  const XFADE_DUR = 0.35;

  for (const beat of timingBeats) {
    const clipMp4 = join(CLIPS_DIR, `${beat.id}.mp4`);
    const inputs = [];
    const filterParts = [];

    // Build xfade chain across beat's progressive sub-steps so elements smoothly appear mid-beat!
    for (let i = 0; i < beat.steps.length; i++) {
      const st = beat.steps[i];
      const pngPath = join(FRAMES_DIR, `${st.id}.png`);
      // Extend each step except last by XFADE_DUR so xfade overlap preserves exact total beat duration
      const padDur = i < beat.steps.length - 1 ? st.durationSec + XFADE_DUR : st.durationSec;
      inputs.push("-loop", "1", "-framerate", "30", "-t", padDur.toFixed(3), "-i", pngPath);
      filterParts.push(`[${i}:v]scale=1920:1080,format=yuv420p,setsar=1[v${i}]`);
    }

    let lastLabel = "v0";
    let offset = 0;
    for (let i = 1; i < beat.steps.length; i++) {
      offset += beat.steps[i - 1].durationSec;
      const outLabel = i === beat.steps.length - 1 ? "vmerged" : `vx${i}`;
      filterParts.push(
        `[${lastLabel}][v${i}]xfade=transition=fade:duration=${XFADE_DUR}:offset=${offset.toFixed(3)}[${outLabel}]`,
      );
      lastLabel = outLabel;
    }

    // Add gentle 0.25s fade-in/out at beat boundaries
    const fadeOutStart = Math.max(0.3, beat.durationSec - 0.25);
    filterParts.push(
      `[${lastLabel}]fade=t=in:st=0:d=0.25,fade=t=out:st=${fadeOutStart.toFixed(3)}:d=0.25[vout]`,
    );

    const audioInputIdx = beat.steps.length;
    inputs.push("-i", beat.wavPath);

    execFileSync(
      "ffmpeg",
      [
        "-y",
        ...inputs,
        "-filter_complex",
        filterParts.join(";"),
        "-map",
        "[vout]",
        "-map",
        `${audioInputIdx}:a`,
        "-t",
        beat.durationSec.toFixed(3),
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-r",
        "30",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-shortest",
        clipMp4,
      ],
      { stdio: "pipe" },
    );

    const exactDur = probeDuration(clipMp4);
    concatEntries.push(`file '${clipMp4.replace(/'/g, "'\\''")}'`);
    chapterLines.push(`${fmtChapterTime(beat.startSec)} ${beat.chapterTitle}`);

    // Proportional SRT cues
    const chunks = splitCaptionChunks(beat.narration);
    const totalChars = chunks.reduce((s, c) => s + c.length, 0) || 1;
    let sc = beat.startSec + 0.45;
    for (const chunk of chunks) {
      const d = (chunk.length / totalChars) * beat.speechDur;
      const end = Math.min(beat.startSec + exactDur - 0.1, sc + d);
      srtBlocks.push(`${srtIdx++}\n${fmtSrtTime(sc)} --> ${fmtSrtTime(end)}\n${chunk}\n`);
      sc = end;
    }

    console.log(`Built V2 beat ${beat.id} (${beat.steps.length} reveal steps, ${exactDur.toFixed(2)}s)`);
  }

  const concatPath = join(CLIPS_DIR, "concat.txt");
  const mergedPath = join(CLIPS_DIR, "merged.mp4");
  const srtPath = join(MEDIA_DIR, "abbott-2010-walkthrough-v2.srt");
  const chaptersPath = join(MEDIA_DIR, "youtube-chapters-v2.txt");
  const finalMp4 = join(MEDIA_DIR, "abbott-2010-walkthrough-v2.mp4");

  await writeFile(concatPath, `${concatEntries.join("\n")}\n`, "utf8");
  await writeFile(srtPath, `${srtBlocks.join("\n")}\n`, "utf8");
  await writeFile(chaptersPath, `${chapterLines.join("\n")}\n`, "utf8");

  execFileSync(
    "ffmpeg",
    ["-y", "-f", "concat", "-safe", "0", "-i", concatPath, "-c", "copy", mergedPath],
    { stdio: "pipe" },
  );

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      mergedPath,
      "-i",
      srtPath,
      "-map",
      "0:v",
      "-map",
      "0:a",
      "-map",
      "1:0",
      "-c:v",
      "copy",
      "-c:a",
      "copy",
      "-c:s",
      "mov_text",
      "-metadata:s:s:0",
      "language=eng",
      "-metadata",
      "title=Verifying & Replicating a Psychometric Dissertation Locally — Abbott (2010)",
      "-movflags",
      "+faststart",
      finalMp4,
    ],
    { stdio: "pipe" },
  );

  const totalFinal = probeDuration(finalMp4);
  console.log(`\nAssembled V2 final video: ${finalMp4} (${totalFinal.toFixed(1)}s)`);
  console.log(`Subtitles: ${srtPath}`);
  console.log(`YouTube Chapters:\n${chapterLines.join("\n")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
