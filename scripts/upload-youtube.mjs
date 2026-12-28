#!/usr/bin/env node
/**
 * Automated YouTube Data API v3 uploader for Thesis Workbench walkthrough videos.
 *
 * Uploads an MP4 video (resumable upload) + timed SRT captions track (multipart/related)
 * with title, description, chapter timestamps, and privacyStatus ("unlisted" by default).
 * Optionally updates embedded YouTube links across site/index.html and docs (--update-docs).
 *
 * Zero external npm dependencies (Node 22+ built-in fetch/http/crypto/fs).
 * Stores OAuth client & refresh token strictly outside the repo at:
 *   ~/.config/thesis-workbench/youtube-client.json (0600)
 *   ~/.config/thesis-workbench/youtube-token.json  (0600)
 */
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_DIR = join(REPO_ROOT, "media", "okusipe-2026-video");
const DEFAULT_VIDEO = join(MEDIA_DIR, "thesis-workbench-walkthrough-v8.mp4");
const DEFAULT_SRT = join(MEDIA_DIR, "thesis-workbench-walkthrough-v8.srt");
const DEFAULT_CHAPTERS = join(MEDIA_DIR, "youtube-chapters-v8.txt");
const DEFAULT_TITLE = "Thesis Workbench Walkthrough: Verify Your Dissertation Before Sharing (Okusipe 2026)";
const DEFAULT_BASE_DESCRIPTION = [
  "Verify your dissertation's statistics, tables, scripts, and PDF page evidence on your laptop — free and open source for Mac and Windows.",
  "",
  "Website & one-line install: https://thesisworkbench.org/",
  "GitHub repository: https://github.com/alectionary/thesis-workbench",
  "Example dissertation: Obafemi McArthur Okusipe (2026), Assessment of United Kingdom Universities' Biodiversity Action Plans (University of Surrey, DOI: 10.15126/thesis.902434)",
].join("\n");

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
];

const CONFIG_DIR = process.env.THESIS_WORKBENCH_YT_CONFIG_DIR
  || join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "thesis-workbench");
const CLIENT_PATH = join(CONFIG_DIR, "youtube-client.json");
const TOKEN_PATH = join(CONFIG_DIR, "youtube-token.json");

function parseArgs(argv) {
  const opts = {
    help: false,
    status: false,
    auth: false,
    dryRun: false,
    updateDocs: false,
    noSrt: false,
    noOpen: false,
    setup: "",
    video: DEFAULT_VIDEO,
    srt: DEFAULT_SRT,
    chapters: DEFAULT_CHAPTERS,
    title: DEFAULT_TITLE,
    description: "",
    descriptionFile: "",
    privacy: "unlisted",
    category: "27",
    language: "en",
    captionName: "English",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${a}`);
      return argv[++i];
    };
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--status") opts.status = true;
    else if (a === "--auth") opts.auth = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--update-docs") opts.updateDocs = true;
    else if (a === "--no-srt") opts.noSrt = true;
    else if (a === "--no-open") opts.noOpen = true;
    else if (a === "--setup") opts.setup = resolve(next());
    else if (a === "--video") opts.video = resolve(next());
    else if (a === "--srt") opts.srt = resolve(next());
    else if (a === "--chapters") opts.chapters = resolve(next());
    else if (a === "--title") opts.title = next();
    else if (a === "--description") opts.description = next();
    else if (a === "--description-file") opts.descriptionFile = resolve(next());
    else if (a === "--privacy") opts.privacy = next();
    else if (a === "--category") opts.category = next();
    else if (a === "--language") opts.language = next();
    else if (a === "--caption-name") opts.captionName = next();
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!["unlisted", "private", "public"].includes(opts.privacy)) {
    throw new Error(`Invalid --privacy "${opts.privacy}" (expected unlisted, private, or public)`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/upload-youtube.mjs [options]

One-time setup (official YouTube Data API v3 Desktop OAuth):
  --setup <client_secret.json>  Import Google Cloud Desktop OAuth JSON (saved 0600 outside repo) and authenticate
  --auth                        Run or refresh OAuth sign-in in your browser
  --status                      Verify saved OAuth credentials and print connected YouTube channel

Upload options:
  --video <path>                MP4 file to upload (default: media/okusipe-2026-video/thesis-workbench-walkthrough-v8.mp4)
  --srt <path>                  SRT subtitle file to attach (default: media/okusipe-2026-video/thesis-workbench-walkthrough-v8.srt)
  --no-srt                      Skip uploading a caption track
  --chapters <path>             Chapter timestamps file appended to description (default: youtube-chapters-v8.txt)
  --title <text>                Video title
  --description <text>          Base video description (chapters appended automatically if --chapters exists)
  --description-file <path>     Read base description from a file
  --privacy <mode>              unlisted (default), private, or public
  --category <id>               YouTube categoryId (default: 27 = Education)
  --language <bcp47>            Video & caption language (default: en)
  --caption-name <label>        Caption track display name (default: English)
  --update-docs                 Replace YouTube video ID across site/index.html, README.md, and walkthrough docs
  --dry-run                     Verify auth, files, and metadata without uploading
  --no-open                     Do not auto-open the OAuth URL in a browser during --auth/--setup

Config directory (outside repo): ${CONFIG_DIR}`);
}

function ensureConfigDir() {
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
}

function writeSecretJson(filePath, obj) {
  ensureConfigDir();
  writeFileSync(filePath, `${JSON.stringify(obj, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(filePath, 0o600);
  } catch {}
}

function loadClientConfig() {
  if (!existsSync(CLIENT_PATH)) {
    throw new Error(
      `Missing YouTube OAuth client JSON at ${CLIENT_PATH}.\n`
      + `Create a Desktop App OAuth 2.0 Client ID in Google Cloud Console (with YouTube Data API v3 enabled), download the JSON, and run:\n`
      + `  node scripts/upload-youtube.mjs --setup /path/to/client_secret.json`,
    );
  }
  const raw = JSON.parse(readFileSync(CLIENT_PATH, "utf8"));
  const cfg = raw.installed || raw.web || raw;
  if (!cfg.client_id || !cfg.client_secret) {
    throw new Error(`Invalid OAuth client JSON at ${CLIENT_PATH}: expected installed.client_id and installed.client_secret.`);
  }
  return {
    clientId: cfg.client_id,
    clientSecret: cfg.client_secret,
    authUri: cfg.auth_uri || "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUri: cfg.token_uri || "https://oauth2.googleapis.com/token",
  };
}

function tryOpenBrowser(url) {
  if (process.platform === "darwin") {
    execFile("open", [url], () => {});
  } else if (process.platform === "win32") {
    execFile("cmd", ["/c", "start", "", url], () => {});
  } else {
    execFile("xdg-open", [url], () => {});
  }
}

async function runOAuthFlow(client, { noOpen = false } = {}) {
  const state = randomBytes(16).toString("hex");
  let resolveCode;
  let rejectCode;
  const codePromise = new Promise((res, rej) => {
    resolveCode = res;
    rejectCode = rej;
  });

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    if (reqUrl.pathname !== "/oauth2callback") {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const err = reqUrl.searchParams.get("error");
    const gotState = reqUrl.searchParams.get("state");
    const code = reqUrl.searchParams.get("code");
    if (err) {
      res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<h1>Authorization failed</h1><p>${err}</p>`);
      rejectCode(new Error(`Google OAuth error: ${err}`));
      return;
    }
    if (gotState !== state || !code) {
      res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<h1>Invalid OAuth state or missing code</h1>");
      rejectCode(new Error("Invalid OAuth state or missing authorization code."));
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<h1>YouTube Uploader Authorized</h1><p>You can close this tab and return to Thesis Workbench.</p>");
    resolveCode(code);
  });

  await new Promise((res) => server.listen(0, "127.0.0.1", res));
  const { port } = server.address();
  const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;

  const authUrl = new URL(client.authUri);
  authUrl.searchParams.set("client_id", client.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", SCOPES.join(" "));
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", state);

  console.log("\nAuthorize YouTube upload access in your browser:\n");
  console.log(`  ${authUrl.toString()}\n`);
  console.log(`Waiting for OAuth callback on ${redirectUri} ...`);
  if (!noOpen) tryOpenBrowser(authUrl.toString());

  let code;
  try {
    code = await codePromise;
  } finally {
    server.close();
  }

  const body = new URLSearchParams({
    code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const tokenRes = await fetch(client.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(`Token exchange failed (${tokenRes.status}): ${JSON.stringify(tokenData)}`);
  }

  const saved = {
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token,
    scope: tokenData.scope || SCOPES.join(" "),
    token_type: tokenData.token_type || "Bearer",
    expires_at: Date.now() + Math.max(60, Number(tokenData.expires_in || 3600) - 60) * 1000,
    updated_at: new Date().toISOString(),
  };
  writeSecretJson(TOKEN_PATH, saved);
  console.log(`Saved YouTube OAuth token (mode 0600) to ${TOKEN_PATH}`);
  return saved;
}

async function getValidAccessToken(client) {
  if (!existsSync(TOKEN_PATH)) {
    throw new Error(
      `No YouTube OAuth token found at ${TOKEN_PATH}.\n`
      + `Run once to sign in: node scripts/upload-youtube.mjs --auth`,
    );
  }
  const tok = JSON.parse(readFileSync(TOKEN_PATH, "utf8"));
  if (tok.access_token && tok.expires_at && Date.now() < tok.expires_at) {
    return tok.access_token;
  }
  if (!tok.refresh_token) {
    throw new Error(`Saved token lacks refresh_token. Re-authorize with: node scripts/upload-youtube.mjs --auth`);
  }

  const body = new URLSearchParams({
    client_id: client.clientId,
    client_secret: client.clientSecret,
    refresh_token: tok.refresh_token,
    grant_type: "refresh_token",
  });
  const res = await fetch(client.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth token refresh failed (${res.status}): ${JSON.stringify(data)}`);
  }
  const updated = {
    ...tok,
    access_token: data.access_token,
    expires_at: Date.now() + Math.max(60, Number(data.expires_in || 3600) - 60) * 1000,
    updated_at: new Date().toISOString(),
  };
  writeSecretJson(TOKEN_PATH, updated);
  return updated.access_token;
}

async function fetchMyChannel(accessToken) {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Channel lookup failed (${res.status}): ${JSON.stringify(data)}`);
  }
  const item = data.items?.[0];
  return item
    ? { id: item.id, title: item.snippet?.title || "(untitled)", customUrl: item.snippet?.customUrl || "" }
    : null;
}

async function uploadVideoResumable(accessToken, { videoPath, title, description, privacy, category, language }) {
  const stat = statSync(videoPath);
  const videoBytes = readFileSync(videoPath);

  const metadata = {
    snippet: {
      title,
      description,
      categoryId: String(category),
      defaultLanguage: language,
      defaultAudioLanguage: language,
    },
    status: {
      privacyStatus: privacy,
      selfDeclaredMadeForKids: false,
    },
  };

  // Step 1: Initiate resumable upload session
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(stat.size),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify(metadata),
    },
  );
  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`YouTube resumable init failed (${initRes.status}): ${errText}`);
  }
  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube resumable init response did not include a Location header.");
  }

  // Step 2: PUT video payload
  console.error(`Uploading ${(stat.size / (1024 * 1024)).toFixed(2)} MB video to YouTube (${privacy})...`);
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(stat.size),
    },
    body: videoBytes,
  });
  const data = await putRes.json().catch(async () => ({ raw: await putRes.text() }));
  if (!putRes.ok || !data.id) {
    throw new Error(`YouTube video upload failed (${putRes.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function uploadCaptionsMultipart(accessToken, { videoId, srtPath, language, name }) {
  const boundary = `tw_yt_caption_${randomBytes(12).toString("hex")}`;
  const metadata = JSON.stringify({
    snippet: {
      videoId,
      language,
      name,
      isDraft: false,
    },
  });
  const srtBuf = readFileSync(srtPath);

  const head = Buffer.from(
    `--${boundary}\r\n`
    + `Content-Type: application/json; charset=UTF-8\r\n\r\n`
    + `${metadata}\r\n`
    + `--${boundary}\r\n`
    + `Content-Type: application/x-subrip\r\n\r\n`,
    "utf8",
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  const body = Buffer.concat([head, srtBuf, tail]);

  console.error(`Uploading timed SRT subtitles (${srtBuf.length} bytes, ${language})...`);
  const res = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(body.length),
      },
      body,
    },
  );
  const data = await res.json().catch(async () => ({ raw: await res.text() }));
  if (!res.ok || !data.id) {
    throw new Error(`YouTube captions.insert failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

function updateDocsVideoId(videoId) {
  const targets = [
    join(REPO_ROOT, "site", "index.html"),
    join(REPO_ROOT, "README.md"),
    join(REPO_ROOT, "docs", "okusipe-2026-walkthrough.md"),
    join(REPO_ROOT, "docs", "youtube-walkthrough-script.md"),
  ];
  const updated = [];
  for (const filePath of targets) {
    if (!existsSync(filePath)) continue;
    const before = readFileSync(filePath, "utf8");
    const after = before
      .replace(/(youtube-nocookie\.com\/embed\/)[A-Za-z0-9_-]{11}/g, `$1${videoId}`)
      .replace(/(youtu\.be\/)[A-Za-z0-9_-]{11}/g, `$1${videoId}`);
    if (after !== before) {
      writeFileSync(filePath, after, "utf8");
      updated.push(filePath);
    }
  }
  return updated;
}

function buildDescription(opts) {
  const base = opts.descriptionFile
    ? readFileSync(opts.descriptionFile, "utf8").trim()
    : (opts.description || DEFAULT_BASE_DESCRIPTION).trim();
  if (opts.chapters && existsSync(opts.chapters) && !base.includes("Chapters:")) {
    const ch = readFileSync(opts.chapters, "utf8").trim();
    if (ch) return `${base}\n\nChapters:\n${ch}`;
  }
  return base;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  if (opts.setup) {
    if (!existsSync(opts.setup)) {
      throw new Error(`Client secret file not found: ${opts.setup}`);
    }
    ensureConfigDir();
    copyFileSync(opts.setup, CLIENT_PATH);
    try {
      chmodSync(CLIENT_PATH, 0o600);
    } catch {}
    console.log(`Imported OAuth client JSON (mode 0600) to ${CLIENT_PATH}`);
    const client = loadClientConfig();
    const tok = await runOAuthFlow(client, { noOpen: opts.noOpen });
    const channel = await fetchMyChannel(tok.access_token);
    console.log(JSON.stringify({ ok: true, clientPath: CLIENT_PATH, tokenPath: TOKEN_PATH, channel }, null, 2));
    return;
  }

  if (opts.auth) {
    const client = loadClientConfig();
    const tok = await runOAuthFlow(client, { noOpen: opts.noOpen });
    const channel = await fetchMyChannel(tok.access_token);
    console.log(JSON.stringify({ ok: true, tokenPath: TOKEN_PATH, channel }, null, 2));
    return;
  }

  const client = loadClientConfig();
  const accessToken = await getValidAccessToken(client);

  if (opts.status) {
    const channel = await fetchMyChannel(accessToken);
    console.log(JSON.stringify({ ok: true, configDir: CONFIG_DIR, channel }, null, 2));
    return;
  }

  if (!existsSync(opts.video)) {
    throw new Error(`Video file not found: ${opts.video}`);
  }
  const hasSrt = !opts.noSrt && opts.srt && existsSync(opts.srt);
  if (!opts.noSrt && opts.srt && !existsSync(opts.srt)) {
    throw new Error(`SRT file not found: ${opts.srt} (pass --no-srt to skip captions)`);
  }

  const description = buildDescription(opts);
  if (opts.dryRun) {
    const channel = await fetchMyChannel(accessToken);
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          channel,
          video: opts.video,
          videoBytes: statSync(opts.video).size,
          srt: hasSrt ? opts.srt : null,
          title: opts.title,
          privacy: opts.privacy,
          category: opts.category,
          language: opts.language,
          descriptionPreview: description,
        },
        null,
        2,
      ),
    );
    return;
  }

  const videoRes = await uploadVideoResumable(accessToken, {
    videoPath: opts.video,
    title: opts.title,
    description,
    privacy: opts.privacy,
    category: opts.category,
    language: opts.language,
  });

  let captionRes = null;
  if (hasSrt) {
    captionRes = await uploadCaptionsMultipart(accessToken, {
      videoId: videoRes.id,
      srtPath: opts.srt,
      language: opts.language,
      name: opts.captionName,
    });
  }

  const updatedFiles = opts.updateDocs ? updateDocsVideoId(videoRes.id) : [];

  const result = {
    videoId: videoRes.id,
    url: `https://youtu.be/${videoRes.id}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoRes.id}?rel=0`,
    studioUrl: `https://studio.youtube.com/video/${videoRes.id}/edit`,
    privacyStatus: videoRes.status?.privacyStatus || opts.privacy,
    captionId: captionRes?.id || null,
    captionLanguage: captionRes?.snippet?.language || null,
    updatedFiles,
  };
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(`upload-youtube error: ${err.message}`);
  process.exit(1);
});
