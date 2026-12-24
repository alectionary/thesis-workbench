#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const CONSUMER_EMAIL_RE =
  /@(?:[a-z0-9-]+\.)?(?:gmail\.com|googlemail\.com|hotmail\.[a-z.]+|outlook\.[a-z.]+|live\.[a-z.]+|yahoo\.[a-z.]+|msn\.com|icloud\.com|me\.com|aol\.com|proton\.me|protonmail\.com)\b/i;

const HOSTNAME_EMAIL_RE =
  /@(?:[a-z0-9-]+|(?:[a-z0-9-]+\.)+(?:local|lan|home|localdomain|internal))\b/i;

const MACHINE_NAME_RE = /\b(?:MacBook(?:Pro|Air)?|iMac|Mac-mini|Macmini)\b/i;
const PRIVATE_PATH_RE = /\/(?:Users|home)\/[a-zA-Z0-9._-]+\//;

const DOC_EXEMPT = new Set(["CONTRIBUTING.md", "scripts/check-hygiene.mjs"]);
const BINARY_EXT_RE = /\.(?:png|jpe?g|webp|gif|pdf|mp4|mp3|wav|ico)$/i;

function checkEmailString(label, text, errors) {
  const emails = String(text || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+/g) || [];
  for (const email of emails) {
    if (CONSUMER_EMAIL_RE.test(email)) {
      errors.push(`${label}: consumer email domain not allowed (${email})`);
    } else if (
      !/users\.noreply\.github\.com$/i.test(email) &&
      !/^noreply@github\.com$/i.test(email) &&
      HOSTNAME_EMAIL_RE.test(email)
    ) {
      errors.push(`${label}: machine-hostname email not allowed (${email})`);
    }
  }
}

function checkTrackedFiles(files, errors) {
  for (const rel of files) {
    if (!rel || DOC_EXEMPT.has(rel) || BINARY_EXT_RE.test(rel)) continue;
    const abs = resolve(rel);
    if (!existsSync(abs)) continue;
    const content = readFileSync(abs, "utf8");
    if (PRIVATE_PATH_RE.test(content)) {
      errors.push(`${rel}: contains a personal home-directory path`);
    }
    if (MACHINE_NAME_RE.test(content)) {
      errors.push(`${rel}: contains a Mac machine name token`);
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  const errors = [];

  if (args[0] === "--commit-msg" && args[1]) {
    const msg = readFileSync(resolve(args[1]), "utf8");
    checkEmailString("commit message", msg, errors);
    try {
      const author = execFileSync("git", ["var", "GIT_AUTHOR_IDENT"], { encoding: "utf8" });
      const committer = execFileSync("git", ["var", "GIT_COMMITTER_IDENT"], { encoding: "utf8" });
      checkEmailString("GIT_AUTHOR_IDENT", author, errors);
      checkEmailString("GIT_COMMITTER_IDENT", committer, errors);
    } catch {
      // ignore if outside git
    }
  } else if (args[0] === "--staged") {
    const out = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], {
      encoding: "utf8",
    });
    const files = out.split(/\r?\n/).filter(Boolean);
    checkTrackedFiles(files, errors);
  } else {
    const out = execFileSync("git", ["ls-files"], { encoding: "utf8" });
    const files = out.split(/\r?\n/).filter(Boolean);
    checkTrackedFiles(files, errors);
    try {
      const logOut = execFileSync("git", ["log", "-n", "20", "--format=%an <%ae> %cn <%ce> %s"], {
        encoding: "utf8",
      });
      checkEmailString("git log", logOut, errors);
    } catch {
      // No commits yet
    }
  }

  if (errors.length > 0) {
    console.error("Hygiene check failed:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  console.log("Hygiene check passed.");
}

main();
