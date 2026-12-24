#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const V2_DIR = join(REPO_ROOT, "media", "abbott-2010-video", "v2");
const AUDIO_DIR = join(V2_DIR, "audio");

async function main() {
  await mkdir(AUDIO_DIR, { recursive: true });
  const items = JSON.parse(await readFile(join(V2_DIR, "audio-urls.json"), "utf8"));
  for (const item of items) {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${item.id}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const outPath = join(AUDIO_DIR, `${item.id}.mp3`);
    await writeFile(outPath, buf);
    console.log(`Downloaded ${item.id}.mp3 (${buf.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
