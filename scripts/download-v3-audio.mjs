#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const V3_DIR = join(REPO_ROOT, "media", "abbott-2010-video", "v3");
const AUDIO_DIR = join(V3_DIR, "audio");
const URLS_PATH = join(V3_DIR, "audio-urls.json");

mkdirSync(AUDIO_DIR, { recursive: true });
const urls = JSON.parse(readFileSync(URLS_PATH, "utf8"));

for (const [id, url] of Object.entries(urls)) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed downloading ${id}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const out = join(AUDIO_DIR, `${id}.mp3`);
  writeFileSync(out, buf);
  console.log(`Downloaded ${id}.mp3 (${buf.length} bytes)`);
}
