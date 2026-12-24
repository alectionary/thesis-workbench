import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { applyBundle, extractBundleFromText } from "./ai-helper.mjs";
import { getProjectStatus } from "./orchestrator.mjs";

const execFileAsync = promisify(execFile);

const SETTINGS_DIR = join(homedir(), ".thesis-workbench");
const SETTINGS_FILE = join(SETTINGS_DIR, "settings.json");

export async function loadSettings(settingsPath = SETTINGS_FILE) {
  try {
    const raw = await readFile(settingsPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export async function saveSettings(patch, settingsPath = SETTINGS_FILE) {
  const dir = resolve(settingsPath, "..");
  await mkdir(dir, { recursive: true });
  const prev = await loadSettings(settingsPath);
  const next = { ...prev, ...patch };
  await writeFile(settingsPath, JSON.stringify(next, null, 2), "utf8");
  try {
    await chmod(settingsPath, 0o600);
  } catch {
    // Windows ignores POSIX chmod cleanly
  }
  return next;
}

async function findExecutable(name) {
  const cmd = process.platform === "win32" ? "where" : "which";
  try {
    const { stdout } = await execFileAsync(cmd, [name], { timeout: 2500 });
    const first = stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    return first || null;
  } catch {
    return null;
  }
}

export async function detectAiBackend({ settingsPath = SETTINGS_FILE } = {}) {
  const settings = await loadSettings(settingsPath);
  const envKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const savedKey = settings.geminiApiKey || "";
  const apiKey = envKey || savedKey;
  const model = settings.geminiModel || "gemini-2.5-flash";
  const geminiCli = await findExecutable("gemini");

  if (apiKey) {
    return {
      configured: true,
      backend: "gemini_api",
      model,
      source: envKey ? "env" : "saved",
      geminiCliPath: geminiCli,
    };
  }
  if (geminiCli) {
    return {
      configured: true,
      backend: "gemini_cli",
      model,
      source: "cli",
      geminiCliPath: geminiCli,
    };
  }
  return {
    configured: false,
    backend: "none",
    model,
    source: "none",
    geminiCliPath: null,
  };
}

function buildAutonomousSystemPrompt(status) {
  const manifest = status?.manifest || {};
  const chapterList = (manifest.chapters || [])
    .map((c) => `- ${c.id}: ${c.title} (status=${c.status}, sources=${(c.sources || []).join(", ")})`)
    .join("\n");
  const existingFindings = (status?.lastCheck?.chapters || [])
    .flatMap((c) => (c.findings || []).map((f) => `- [${c.chapterId}] (${f.detector}) ${f.label}: ${f.excerpt || ""}`))
    .slice(0, 40)
    .join("\n");

  return [
    "You are an expert quantitative methodologist and reproducibility auditor running inside Thesis Workbench.",
    "Analyze the attached dissertation chapter(s) / PDF completely autonomously and return ONE JSON object matching THESIS_WORKBENCH_BUNDLE_V1.",
    "",
    `Dissertation: ${manifest.title || "Untitled"}`,
    `Mode: ${manifest.mode || "author_draft"}`,
    `Chapters:\n${chapterList || "- (single document)"}`,
    existingFindings ? `Existing deterministic PubBug findings:\n${existingFindings}` : "No prior deterministic flags yet.",
    "",
    "STRICT SCIENTIFIC RULES:",
    "1. For every discrepancy or notable statistical claim you check, apply the Two-Hypothesis Rule: test Hypothesis 1 (side: \"ours\" — could an estimator difference, rounding rule, missing raw-data scaling factor, or formula choice explain it?) BEFORE Hypothesis 2 (side: \"draft\" — transcription or calculation error in the dissertation).",
    "2. Never fabricate computed numbers from running models you did not execute. If a printed summary table (e.g. correlation matrix + SDs + N) allows refitting models in R (lavaan) or Python, write a clean self-contained script under `simulation/` + declare the job under `jobs` + bind its output CSV under `bindings`.",
    "3. Identify any software/data blockers (e.g. Mplus/SPSS raw data unavailable) and explicitly note whether printed sufficient statistics exist.",
    "4. Output ONLY valid JSON matching this exact schema (no markdown prose outside JSON):",
    JSON.stringify({
      schema: "THESIS_WORKBENCH_BUNDLE_V1",
      summary: "Concise 1-sentence summary of what you audited and created",
      files: [{ path: "simulation/refit.R", content: "# Optional self-contained R/Python refit script or extracted CSV" }],
      jobs: [{ id: "refit-r", chapter: manifest.chapters?.[0]?.id || "ch-1", command: ["Rscript", "simulation/refit.R"], inputs: ["simulation/refit.R"], outputs: ["outputs/comparison.csv"], design_count: 1, run_count: 0 }],
      bindings: [{ chapter: manifest.chapters?.[0]?.id || "ch-1", exhibit: "Model Fit Table", produced_by_job: "refit-r", output_files: ["outputs/comparison.csv"] }],
      disagreements: [
        {
          id: "dis-1",
          chapter: manifest.chapters?.[0]?.id || "ch-1",
          exhibit: "Exact table or page",
          reported: "Value printed in dissertation",
          computed: "Recomputed value or formula check",
          status: "open",
          hypotheses: [
            { side: "ours", statement: "Hypothesis 1 (check our assumptions/formula first)", tested: true, outcome: "Result" },
            { side: "draft", statement: "Hypothesis 2 (check dissertation text/table)", tested: true, outcome: "Result" },
          ],
          resolution: "Plain-English verdict",
        },
      ],
      blockers: [
        {
          id: "blk-1",
          chapter: manifest.chapters?.[0]?.id || "ch-1",
          kind: "engine_fallback",
          source_path: "Original software / unavailable raw data",
          fallback: "R lavaan / sufficient-statistics refit",
          sufficient_statistics: { found: true, what: "Printed summary table if found", sufficient: true, why: "What it can/cannot recover" },
          decision: { by: "gemini", date: new Date().toISOString().slice(0, 10), summary: "Recommended path" },
        },
      ],
    }),
  ].join("\n");
}

async function collectProjectParts(projectDir, status) {
  const parts = [{ text: buildAutonomousSystemPrompt(status) }];
  const seen = new Set();
  const root = resolve(projectDir);

  for (const ch of status?.manifest?.chapters || []) {
    for (const rel of ch.sources || []) {
      if (seen.has(rel)) continue;
      seen.add(rel);
      const abs = resolve(root, rel);
      if (!existsSync(abs)) continue;
      const ext = extname(abs).toLowerCase();
      if (ext === ".pdf") {
        const buf = await readFile(abs);
        // Official Gemini inline PDF supports up to ~20 MB directly
        if (buf.length <= 18 * 1024 * 1024) {
          parts.push({
            inline_data: {
              mime_type: "application/pdf",
              data: buf.toString("base64"),
            },
          });
        } else {
          parts.push({ text: `[PDF ${rel} exceeds 18 MB inline limit; use chapter summary & PubBug findings above.]` });
        }
      } else {
        const txt = await readFile(abs, "utf8").catch(() => "");
        if (txt) {
          parts.push({ text: `\n--- FILE: ${rel} ---\n${txt.slice(0, 48_000)}` });
        }
      }
    }
  }
  return parts;
}

export async function runAutonomousGeminiAnalysis(
  projectDir,
  {
    pubbugBin,
    apiKeyOverride,
    modelOverride,
    settingsPath = SETTINGS_FILE,
    fetchImpl = globalThis.fetch,
    apiBaseUrl = "https://generativelanguage.googleapis.com/v1beta",
  } = {},
) {
  const root = resolve(projectDir);
  const status = await getProjectStatus(root);
  const settings = await loadSettings(settingsPath);
  const apiKey = apiKeyOverride || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || settings.geminiApiKey || "";
  const model = modelOverride || settings.geminiModel || "gemini-2.5-flash";

  let rawResponseText = "";
  let usedBackend = "gemini_api";

  if (apiKey) {
    const parts = await collectProjectParts(root, status);
    const endpoint = `${apiBaseUrl.replace(/\/+$/, "")}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.error?.message || `Gemini API returned HTTP ${res.status}`;
      throw new Error(msg);
    }
    rawResponseText =
      payload?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("\n")
        .trim() || "";
    if (!rawResponseText) {
      throw new Error("Gemini returned an empty response.");
    }
  } else {
    const geminiCli = await findExecutable("gemini");
    if (!geminiCli) {
      const err = new Error("Gemini is not connected yet. Add a free Gemini API key once (or install official Gemini CLI).");
      err.needsSetup = true;
      throw err;
    }
    usedBackend = "gemini_cli";
    const prompt = buildAutonomousSystemPrompt(status);
    const { stdout } = await execFileAsync(geminiCli, ["-p", prompt], {
      cwd: root,
      timeout: 180_000,
      maxBuffer: 16 * 1024 * 1024,
    });
    rawResponseText = stdout;
  }

  const bundle = extractBundleFromText(rawResponseText);
  const applied = await applyBundle(root, bundle, { pubbugBin });
  return {
    ...applied,
    backend: usedBackend,
    model,
  };
}
