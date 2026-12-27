#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { V8_SHOTS as ACTIVE_SHOTS } from "./build-walkthrough-v8.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "okusipe-2026-video");
const V8_DIR = join(MEDIA_DIR, "v8");
const QA_DIR = join(V8_DIR, "qa-frames");
const FINAL_MP4 = join(MEDIA_DIR, "thesis-workbench-walkthrough-v8.mp4");
const MANIFEST_PATH = join(V8_DIR, "timeline-manifest.json");

const FFMPEG = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const FFPROBE = existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe";

const FORBIDDEN_PATTERNS = [
  { re: /hypothesis\s*1\s*discipline/i, label: "Internal jargon ('Hypothesis 1 discipline')" },
  { re: /\bnode\.js\b/i, label: "Unnecessary Node.js callout" },
  { re: /\bpubbug\b/i, label: "Internal engine name ('PubBug') in grad-student narration" },
  { re: /\bsha-?256\b/i, label: "Engineer jargon ('SHA-256')" },
  { re: /\ballow_network\b/i, label: "Engineer flag ('allow_network')" },
  { re: /\b127\.0\.0\.1\b/, label: "Raw localhost IP ('127.0.0.1')" },
  { re: /\bfixed_in_prose\b/i, label: "Raw enum ('FIXED_IN_PROSE')" },
  { re: /\bnote corrected\b/i, label: "Confusing label ('Note corrected')" },
  { re: /\bdefense dossier\b/i, label: "Old term ('Defense Dossier')" },
  { re: /\bmethods guide\b/i, label: "Fake presenter name ('Methods Guide')" },
  { re: /presenter-portrait/i, label: "AI presenter avatar reference" },
  { re: /\bprofessors?\b/i, label: "Off-audience mention ('professors')" },
  { re: /100%\s*local/i, label: "Overstated '100% local' claim" },
  { re: /THESISWORKBENCH\.ORG\s*·\s*FREE/, label: "ALL-UPPERCASE top-right pill" },
];

const errors = [];

// 1. Audit every shot's narration, title, and callout text
for (const shot of ACTIVE_SHOTS) {
  const texts = [
    shot.title,
    shot.narration,
    ...(shot.cards || []).flatMap((c) => [c.title, c.body]),
    ...(shot.spots || []).map((s) => s.label || ""),
  ].join("\n");

  for (const { re, label } of FORBIDDEN_PATTERNS) {
    if (re.test(texts)) {
      errors.push(`[${shot.id}] Failed jargon/style gate: ${label}`);
    }
  }

  // Enforce 1-to-1 atomic shot (no multi-step guessed weights)
  if (Array.isArray(shot.steps) && shot.steps.length > 1) {
    errors.push(`[${shot.id}] Violates 1-atomic-clip-per-shot rule (found ${shot.steps.length} weighted substeps)`);
  }

  // Verify every spotlight pill is mixed/readable case (not shouting >12 chars ALL CAPS)
  for (const sp of shot.spots || []) {
    if (sp.label && sp.label.length >= 12 && sp.label === sp.label.toUpperCase()) {
      errors.push(`[${shot.id}] Spotlight label is ALL CAPS (hard to read): "${sp.label}"`);
    }
  }
}

// 2. Audit rendered SVG frames (when present) for any forbidden text, ALL-CAPS pill, or AI avatar
const FRAMES_DIR = join(V8_DIR, "frames");
if (existsSync(FRAMES_DIR)) {
  for (const shot of ACTIVE_SHOTS) {
    const svgPath = join(FRAMES_DIR, `${shot.id}.svg`);
    if (!existsSync(svgPath)) continue;
    const svgText = readFileSync(svgPath, "utf8").replace(/data:image\/[^"]+/g, "");
    for (const { re, label } of FORBIDDEN_PATTERNS) {
      if (re.test(svgText)) {
        errors.push(`[${shot.id}.svg] Rendered SVG contains forbidden pattern: ${label}`);
      }
    }
  }
}

// 3. Audit timeline manifest and final MP4 if already built
if (existsSync(MANIFEST_PATH) && existsSync(FINAL_MP4)) {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  if (manifest.trackX1 !== 0 || manifest.trackX2 !== 1920) {
    errors.push(`Timeline track must span full width 0..1920 (got ${manifest.trackX1}..${manifest.trackX2})`);
  }

  // Probe MP4 streams
  const probeJson = JSON.parse(
    execFileSync(FFPROBE, ["-v", "error", "-show_format", "-show_streams", "-of", "json", FINAL_MP4], {
      encoding: "utf8",
    }),
  );
  const vStream = probeJson.streams.find((s) => s.codec_type === "video");
  const aStream = probeJson.streams.find((s) => s.codec_type === "audio");
  const sStream = probeJson.streams.find((s) => s.codec_type === "subtitle");
  if (!vStream || vStream.width !== 1920 || vStream.height !== 1080) {
    errors.push(`Expected 1920x1080 video stream, got ${vStream?.width}x${vStream?.height}`);
  }
  if (!aStream || Number(aStream.sample_rate) !== 48000) {
    errors.push(`Expected 48000 Hz audio stream, got ${aStream?.sample_rate}`);
  }
  if (!sStream || sStream.codec_name !== "mov_text") {
    errors.push(`Expected embedded mov_text subtitle stream, got ${sStream?.codec_name}`);
  }
  const vDur = Number.parseFloat(vStream?.duration || "0");
  const aDur = Number.parseFloat(aStream?.duration || "0");
  if (Math.abs(vDur - aDur) > 0.35) {
    errors.push(`Audio/video duration drift too large: video=${vDur.toFixed(2)}s audio=${aDur.toFixed(2)}s`);
  }

  // Extract midpoint PNG frame for EVERY shot directly from final encoded MP4
  // AND measure the actual blue progress-bar width at y=990 to verify 1:1 QuickTime alignment!
  mkdirSync(QA_DIR, { recursive: true });
  const { createRequire } = await import("node:module");
  const req = createRequire(import.meta.url);
  const sharpPath = [
    join(REPO_ROOT, "node_modules", "sharp"),
    resolve(REPO_ROOT, "..", "alectionary-pubbug", "node_modules", ".pnpm", "sharp@0.35.5_@types+node@22.20.8", "node_modules", "sharp"),
  ].find((p) => existsSync(p));
  const sharpMod = sharpPath ? req(sharpPath) : null;

  for (const entry of manifest.shots) {
    const mid = entry.start + entry.duration * 0.45;
    const outPng = join(QA_DIR, `${entry.id}-mid.png`);
    execFileSync(FFMPEG, [
      "-y",
      "-ss",
      mid.toFixed(3),
      "-i",
      FINAL_MP4,
      "-frames:v",
      "1",
      outPng,
    ]);
    if (sharpMod) {
      const { data, info } = await sharpMod(outPng).raw().toBuffer({ resolveWithObject: true });
      const row = 990 * info.width * info.channels;
      let rightmostBlue = 0;
      for (let x = 0; x < info.width; x++) {
        const r = data[row + x * info.channels];
        const g = data[row + x * info.channels + 1];
        const b = data[row + x * info.channels + 2];
        // Match #38bdf8 fill or #e0f2fe playhead (high blue + high green)
        if (b > 175 && g > 140) rightmostBlue = x;
      }
      const expectedX = (mid / manifest.totalDuration) * 1920;
      if (Math.abs(rightmostBlue - expectedX) > 25) {
        errors.push(`[${entry.id}] Timeline bar misaligned at t=${mid.toFixed(2)}s: measured x=${rightmostBlue}px vs expected x=${expectedX.toFixed(0)}px`);
      }
    }
  }
  console.log(`Extracted & timeline-verified ${manifest.shots.length} midpoint QA frames from ${FINAL_MP4} into ${QA_DIR}`);
} else {
  console.log("Static script & builder QA only (MP4 not assembled yet).");
}

if (errors.length > 0) {
  console.error("\nWALKTHROUGH VIDEO QA FAILED:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log("\nWalkthrough Video QA gate PASSED (0 errors).");
