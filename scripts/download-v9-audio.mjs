#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const V9_DIR = join(REPO_ROOT, "media", "okusipe-2026-video", "v9");
const AUDIO_DIR = join(V9_DIR, "audio");
mkdirSync(AUDIO_DIR, { recursive: true });

const urls = JSON.parse(readFileSync(join(V9_DIR, "audio-urls.json"), "utf8"));

await Promise.all(
  Object.entries(urls).map(async ([id, url]) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed downloading ${id}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(join(AUDIO_DIR, `${id}.mp3`), buf);
    console.log(`Downloaded ${id}.mp3 (${buf.length} bytes)`);
  }),
);
console.log(`Downloaded all ${Object.keys(urls).length} V9 audio clips into ${AUDIO_DIR}`);
