#!/usr/bin/env node
// Assembles rendered 1920x1080 slides + per-scene narration audio into a YouTube-ready
// 1080p H.264/AAC MP4 with smooth transitions, .srt subtitles, and YouTube chapter timestamps.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const SLIDES_DIR = join(MEDIA_DIR, "slides");
const AUDIO_DIR = join(MEDIA_DIR, "audio");
const CLIPS_DIR = join(MEDIA_DIR, "clips");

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
    if (trimmed.length <= 105) {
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
  const scenes = JSON.parse(await readFile(join(MEDIA_DIR, "scenes.json"), "utf8"));

  const concatEntries = [];
  const srtBlocks = [];
  const chapterLines = [];
  let cursor = 0;
  let srtIndex = 1;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const slidePng = join(SLIDES_DIR, `${scene.id}.png`);
    const rawAudio = join(AUDIO_DIR, `${scene.id}.aiff`);
    const wavAudio = join(CLIPS_DIR, `${scene.id}.wav`);
    const clipMp4 = join(CLIPS_DIR, `${scene.id}.mp4`);

    if (!existsSync(slidePng)) throw new Error(`Missing slide: ${slidePng}`);
    if (!existsSync(rawAudio)) throw new Error(`Missing narration audio: ${rawAudio}`);

    // Normalize narration and add gentle 0.55s lead-in and 0.95s tail pause
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        rawAudio,
        "-af",
        "highpass=f=80,loudnorm=I=-16:TP=-1.5:LRA=11,adelay=550|550,apad=pad_dur=0.95",
        "-ar",
        "48000",
        "-ac",
        "2",
        wavAudio,
      ],
      { stdio: "pipe" },
    );

    const speechDur = probeDuration(rawAudio);
    const clipDur = probeDuration(wavAudio);
    const fadeOutStart = Math.max(0.5, clipDur - 0.35);

    // Render crisp 1080p scene clip with smooth 0.35s fade-in/fade-out
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-loop",
        "1",
        "-framerate",
        "30",
        "-i",
        slidePng,
        "-i",
        wavAudio,
        "-t",
        clipDur.toFixed(3),
        "-vf",
        `scale=1920:1080,format=yuv420p,fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart.toFixed(3)}:d=0.35`,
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

    const exactClipDur = probeDuration(clipMp4);
    concatEntries.push(`file '${clipMp4.replace(/'/g, "'\\''")}'`);
    chapterLines.push(`${fmtChapterTime(cursor)} ${scene.title}`);

    // Build proportional SRT cues for this scene
    const chunks = splitCaptionChunks(scene.narration);
    const totalChars = chunks.reduce((s, c) => s + c.length, 0) || 1;
    let speechCursor = cursor + 0.55;
    for (const chunk of chunks) {
      const dur = (chunk.length / totalChars) * speechDur;
      const start = speechCursor;
      const end = Math.min(cursor + exactClipDur - 0.15, start + dur);
      srtBlocks.push(`${srtIndex++}\n${fmtSrtTime(start)} --> ${fmtSrtTime(end)}\n${chunk}\n`);
      speechCursor = end;
    }

    cursor += exactClipDur;
    console.log(`Built scene ${scene.id} (${exactClipDur.toFixed(2)}s)`);
  }

  const concatListPath = join(CLIPS_DIR, "concat.txt");
  const srtPath = join(MEDIA_DIR, "abbott-2010-walkthrough.srt");
  const chaptersPath = join(MEDIA_DIR, "youtube-chapters.txt");
  const rawMerged = join(CLIPS_DIR, "merged.mp4");
  const finalMp4 = join(MEDIA_DIR, "abbott-2010-walkthrough.mp4");

  await writeFile(concatListPath, `${concatEntries.join("\n")}\n`, "utf8");
  await writeFile(srtPath, `${srtBlocks.join("\n")}\n`, "utf8");
  await writeFile(chaptersPath, `${chapterLines.join("\n")}\n`, "utf8");

  // Concatenate scene clips losslessly
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-c",
      "copy",
      rawMerged,
    ],
    { stdio: "pipe" },
  );

  // Mux soft English subtitles + faststart for instant web/YouTube playback
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      rawMerged,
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
      "title=Thesis Workbench + PubBug: Abbott (2010) Dissertation Walkthrough",
      "-movflags",
      "+faststart",
      finalMp4,
    ],
    { stdio: "pipe" },
  );

  const totalDur = probeDuration(finalMp4);
  console.log(`\nAssembled final video: ${finalMp4} (${totalDur.toFixed(1)}s)`);
  console.log(`Subtitles: ${srtPath}`);
  console.log(`YouTube chapters:\n${chapterLines.join("\n")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
