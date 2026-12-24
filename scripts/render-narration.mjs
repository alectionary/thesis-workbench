#!/usr/bin/env node
// Generates local macOS narration tracks (.aiff) for each scene in media/abbott-2010-video/scenes.json.
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "abbott-2010-video");
const AUDIO_DIR = join(MEDIA_DIR, "audio");

async function main() {
  await mkdir(AUDIO_DIR, { recursive: true });
  const voice = process.env.TTS_VOICE || "Samantha";
  const rate = process.env.TTS_RATE || "172";
  const scenes = JSON.parse(await readFile(join(MEDIA_DIR, "scenes.json"), "utf8"));

  for (const scene of scenes) {
    const outPath = join(AUDIO_DIR, `${scene.id}.aiff`);
    execFileSync("say", ["-v", voice, "-r", rate, "-o", outPath, scene.narration], {
      stdio: "inherit",
    });
    console.log(`Synthesized ${scene.id}.aiff`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
