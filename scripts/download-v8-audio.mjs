#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const V8_DIR = join(REPO_ROOT, "media", "okusipe-2026-video", "v8");
const AUDIO_DIR = join(V8_DIR, "audio");
const URLS_PATH = join(V8_DIR, "audio-urls.json");

mkdirSync(AUDIO_DIR, { recursive: true });
const urls = JSON.parse(readFileSync(URLS_PATH, "utf8"));

for (const [id, url] of Object.entries(urls)) {
  const out = join(AUDIO_DIR, `${id}.mp3`);
  if (existsSync(out)) {
    console.log(`Already cached ${id}.mp3`);
    continue;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed downloading ${id}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(out, buf);
  console.log(`Downloaded ${id}.mp3 (${buf.length} bytes)`);
}
