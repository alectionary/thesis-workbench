import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join, relative, resolve } from "node:path";

const LEAN_SKIP_DIRS = new Set([".git", "node_modules", ".lake"]);
const SKIP_CHAPTER_RE = /\b(?:table of contents|contents|references|bibliography|works cited|index)\b/i;
const CHAPTER_HEAD_RE = /^(?:#{1,3}\s*)?(?:chapter\s+(\d+|[ivx]+)\b[:.\-\s]*(.*)|appendix\s+([a-z0-9]+)\b[:.\-\s]*(.*)|(table of contents|references|bibliography)\b.*)$/i;
const EXHIBIT_RE = /\b(Table|Figure|Fig\.?)\s+(\d+(?:\.\d+)?[a-z]?)\b(?:[:.\-\s]+([^\n]{0,80}))?/gi;
const STATEMENT_RE = /\b(Theorem|Lemma|Proposition|Corollary|Hypothesis)\s+(\d+(?:\.\d+)?)\b(?:[:.\-\s]+([^\n]{0,80}))?/gi;
const SEED_RE = /\b(?:set\.seed|np\.random\.seed|random\.seed|SEED\s*=)\s*\(?\s*(\d{1,12})\s*\)?/gi;
const STATCHECK_T_RE = /\bt\s*\(\s*(\d+(?:\.\d+)?)\s*\)\s*=\s*(-?\d+(?:\.\d+)?)\s*,\s*p\s*=\s*(\d*\.?\d+)/gi;
const PCT_RE = /\b(\d+)\s+of\s+(\d+)\s*\(\s*(\d+(?:\.\d+)?)%\s*\)/gi;

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function slug(text, fallback) {
  const s = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || fallback;
}

function extractTextFromFileBuffer(filePath, buf) {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".pdf") {
    const raw = buf.toString("latin1");
    const matches = [...raw.matchAll(/\(([^()]*)\)\s*Tj/g)].map((m) =>
      m[1].replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\\/g, "\\"),
    );
    return matches.length > 0 ? matches.join("\n") : raw;
  }
  if (ext === ".docx") {
    // Stored ZIP fixture (from buildSyntheticDocx) embeds raw UTF-8 word/document.xml
    const xml = buf.toString("utf8");
    const paras = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)]
      .map((m) =>
        [...m[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
          .map((t) =>
            t[1]
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .replace(/&quot;/g, '"')
              .replace(/&amp;/g, "&"),
          )
          .join(""),
      )
      .filter(Boolean);
    if (paras.length > 0) return paras.join("\n");
  }
  return buf.toString("utf8");
}

function segmentDocument(text, fileName) {
  const pages = String(text || "").split("\f");
  const chapters = [];
  let current = null;

  for (let p = 0; p < pages.length; p++) {
    const pageNum = p + 1;
    const pageText = pages[p];
    const lines = pageText.replace(/\r\n?/g, "\n").split("\n");
    let foundHead = null;
    for (const line of lines) {
      const m = line.trim().match(CHAPTER_HEAD_RE);
      if (m) {
        foundHead = line.trim().replace(/^#+\s*/, "");
        break;
      }
    }

    if (foundHead) {
      if (current) chapters.push(current);
      const numMatch = foundHead.match(/^chapter\s+(\d+)/i);
      const id = numMatch
        ? `ch-${numMatch[1]}`
        : slug(foundHead.slice(0, 32), `section-${chapters.length + 1}`);
      current = {
        id,
        title: foundHead,
        pageStart: pageNum,
        pageEnd: pageNum,
        skipProseAudit: SKIP_CHAPTER_RE.test(foundHead),
        text: pageText,
      };
    } else if (current) {
      current.pageEnd = pageNum;
      current.text += `\n\f\n${pageText}`;
    } else {
      current = {
        id: slug(fileName.replace(/\.[^.]+$/, ""), "ch-1"),
        title: fileName.replace(/\.[^.]+$/, ""),
        pageStart: pageNum,
        pageEnd: pageNum,
        skipProseAudit: false,
        text: pageText,
      };
    }
  }
  if (current) chapters.push(current);
  return chapters;
}

function analyzeProseFindings(chapter) {
  const findings = [];
  if (chapter.skipProseAudit) return findings;

  for (const m of chapter.text.matchAll(STATCHECK_T_RE)) {
    const df = Number(m[1]);
    const tVal = Math.abs(Number(m[2]));
    const pVal = Number(m[3]);
    if ((tVal >= 3.0 && pVal >= 0.05) || (tVal < 1.0 && pVal <= 0.01 && df >= 5)) {
      findings.push({
        detector: "statcheck",
        severity: "HIGH",
        label: "Reported p-value inconsistent with t-statistic",
        excerpt: m[0],
        chapterId: chapter.id,
        page: chapter.pageStart,
      });
    }
  }

  for (const m of chapter.text.matchAll(PCT_RE)) {
    const num = Number(m[1]);
    const den = Number(m[2]);
    const repPct = Number(m[3]);
    if (den > 0) {
      const calc = (num / den) * 100;
      if (Math.abs(calc - repPct) > 0.5) {
        findings.push({
          detector: "percentage",
          severity: "HIGH",
          label: `Percentage discrepancy (${num}/${den} = ${calc.toFixed(1)}%, reported ${repPct}%)`,
          excerpt: m[0],
          chapterId: chapter.id,
          page: chapter.pageStart,
        });
      }
    }
  }

  return findings;
}

async function collectLeanFiles(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (LEAN_SKIP_DIRS.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectLeanFiles(abs, out);
    } else if (entry.isFile() && entry.name.endsWith(".lean")) {
      out.push(abs);
    }
  }
  return out;
}

/**
 * Schema-faithful offline test double for PubBugAdapter.
 * Implements all 7 methods with response shapes matching production dnncha-pubbug,
 * and records every call in `this.calls` for contract assertions.
 */
export class FakePubBugAdapter {
  constructor({
    pubbugVersion = "0.1.0-fake",
    engineHash = "f00dbabe12345678",
    schemaVersion = 1,
    capabilities = [
      "verify",
      "dissertation",
      "dissertation-chapter-filter",
      "dissertation-workspace",
      "offline-lock",
      "reanalyze",
      "reproduce",
      "revision",
      "digitize",
      "lean-audit",
      "pdf-links",
    ],
    resolvedPath = "fake://pubbug",
    verifyOverrides = new Map(),
  } = {}) {
    this.info = {
      name: "pubbug",
      pubbugVersion,
      engineHash,
      schemaVersion,
      capabilities: [...capabilities],
      resolvedPath,
    };
    this.verifyOverrides = verifyOverrides;
    this.calls = [];
  }

  async getEngineInfo() {
    this.calls.push({ method: "getEngineInfo" });
    return { ...this.info, capabilities: [...this.info.capabilities] };
  }

  async dissertationInventory(filePath) {
    const abs = resolve(filePath);
    this.calls.push({ method: "dissertationInventory", filePath: abs });
    const buf = await readFile(abs);
    const sourceSha256 = sha256(buf);
    const text = extractTextFromFileBuffer(abs, buf);
    const segments = segmentDocument(text, basename(abs));

    const items = [];
    const statements = [];
    const seeds = [];
    const seenItems = new Set();

    for (const seg of segments) {
      if (seg.skipProseAudit) continue;
      for (const m of seg.text.matchAll(EXHIBIT_RE)) {
        const rawKind = m[1].toLowerCase().startsWith("fig") ? "figure" : "table";
        const label = `${rawKind === "figure" ? "Figure" : "Table"} ${m[2]}`;
        const key = `${seg.id}:${label.toLowerCase()}`;
        if (seenItems.has(key)) continue;
        seenItems.add(key);
        items.push({
          label,
          kind: rawKind,
          chapterId: seg.id,
          page: seg.pageStart,
          caption: (m[3] || "").trim(),
          moments: /\b(?:mean|sd|correlation|covariance)\b/i.test(seg.text),
        });
      }
      for (const m of seg.text.matchAll(STATEMENT_RE)) {
        statements.push({
          kind: m[1].toLowerCase(),
          label: `${m[1]} ${m[2]}`,
          chapterId: seg.id,
          page: seg.pageStart,
          excerpt: (m[3] || "").trim(),
        });
      }
      for (const m of seg.text.matchAll(SEED_RE)) {
        seeds.push({
          seed: Number(m[1]),
          chapterId: seg.id,
          page: seg.pageStart,
          excerpt: m[0],
        });
      }
    }

    return {
      sourcePath: abs,
      sourceSha256,
      pageCount: Math.max(1, String(text || "").split("\f").length),
      chapters: segments.map(({ id, title, pageStart, pageEnd, skipProseAudit }) => ({
        id,
        title,
        startPage: pageStart,
        endPage: pageEnd,
        pageStart,
        pageEnd,
        skipProseAudit,
      })),
      items,
      statements,
      seeds,
      summary: {
        totalChapters: segments.length,
        totalExhibits: items.length,
        totalStatements: statements.length,
        totalSeeds: seeds.length,
      },
    };
  }

  async dissertationAudit(filePath, { chapterIds, planPath } = {}) {
    const abs = resolve(filePath);
    this.calls.push({ method: "dissertationAudit", filePath: abs, options: { chapterIds, planPath } });
    const buf = await readFile(abs);
    const text = extractTextFromFileBuffer(abs, buf);
    const segments = segmentDocument(text, basename(abs));
    const inventory = await this.dissertationInventory(abs);
    // Remove nested self-call from spy so callers see clean top-level audit calls
    this.calls.pop();

    const filterSet =
      Array.isArray(chapterIds) && chapterIds.length > 0
        ? new Set(chapterIds.map((x) => String(x).toLowerCase()))
        : null;

    const matched = filterSet
      ? segments.filter((s) => filterSet.has(s.id.toLowerCase()))
      : segments;

    if (filterSet && matched.length === 0) {
      const err = new Error(`No chapters matched filter: ${chapterIds.join(", ")}`);
      err.exitCode = 1;
      throw err;
    }

    let totalFlags = 0;
    let consistentChecks = 0;
    const chapterReports = matched.map((seg) => {
      const chapterSummary = {
        id: seg.id,
        title: seg.title,
        pageStart: seg.pageStart,
        pageEnd: seg.pageEnd,
        skipProseAudit: seg.skipProseAudit,
      };
      if (seg.skipProseAudit) {
        return {
          chapter: chapterSummary,
          skipped: true,
          totalFlags: 0,
          findingLocators: [],
        };
      }
      const locators = analyzeProseFindings(seg);
      totalFlags += locators.length;
      if (locators.length === 0) consistentChecks++;
      return {
        chapter: chapterSummary,
        skipped: false,
        totalFlags: locators.length,
        findingLocators: locators,
      };
    });

    let exitCode = 0;
    let coverageValidation = null;
    if (planPath) {
      const val = await this.validateCoverageFromObject(inventory, resolve(planPath));
      coverageValidation = val.validation;
      exitCode = val.exitCode;
    }

    return {
      exitCode,
      report: {
        sourcePath: abs,
        sourceSha256: inventory.sourceSha256,
        pageCount: inventory.pageCount,
        auditedAt: new Date().toISOString(),
        filteredChapterIds: filterSet ? matched.map((s) => s.id) : null,
        inventory,
        chapters: chapterReports,
        totals: {
          chaptersAudited: chapterReports.filter((c) => !c.skipped).length,
          totalFlags,
          consistentChecks,
        },
        ...(coverageValidation ? { coverageValidation } : {}),
      },
    };
  }

  async verifyPath(targetPath) {
    const abs = resolve(targetPath);
    this.calls.push({ method: "verifyPath", filePath: abs });

    if (this.verifyOverrides.has(abs)) {
      const override = this.verifyOverrides.get(abs);
      if (override instanceof Error) throw override;
      const findings = Array.isArray(override) ? override : [];
      return {
        exitCode: findings.length > 0 ? 1 : 0,
        stderr: "",
        report: {
          schema: "pubbug.preflight.v1",
          status: findings.length > 0 ? "needs_review" : "clean",
          flagged: findings.length,
          files: [{ path: abs, sha256: "override", bytes: 0 }],
          findings,
        },
      };
    }

    const buf = await readFile(abs);
    const text = buf.toString("utf8");
    const ext = extname(abs).toLowerCase();
    const findings = [];

    if ((ext === ".csv" || ext === ".tsv") && (/#REF!|#DIV\/0!|ANOMALY/i.test(text))) {
      findings.push({
        file: basename(abs),
        kind: "spreadsheet",
        severity: "HIGH",
        ruleId: "xray.formula_error",
        location: "row 2",
        detail: "Spreadsheet formula or anomaly error detected",
      });
    } else if ((ext === ".py" || ext === ".r") && /TEST_LEAKAGE/i.test(text)) {
      findings.push({
        file: basename(abs),
        kind: "code",
        severity: "HIGH",
        ruleId: "code.leakage",
        location: "line 1",
        detail: "Potential train/test leakage pattern detected",
      });
    } else if (ext === ".jl" && /ZScoreTransform/.test(text) && /partition\s*\(/.test(text)) {
      findings.push({
        file: basename(abs),
        kind: "code",
        severity: "CRITICAL",
        ruleId: "code.julia_presplit_preprocess",
        location: `${basename(abs)}:2`,
        detail: "julia_presplit_preprocess: Standardization fit before train/test partition",
      });
    } else if (ext === ".md" || ext === ".txt") {
      const proseFindings = analyzeProseFindings({ id: "doc", skipProseAudit: false, text });
      for (const pf of proseFindings) {
        findings.push({
          file: basename(abs),
          kind: pf.detector,
          severity: pf.severity,
          ruleId: `prose.${pf.detector}`,
          location: basename(abs),
          detail: pf.label,
        });
      }
    }

    return {
      exitCode: findings.length > 0 ? 1 : 0,
      stderr: "",
      report: {
        schema: "pubbug.preflight.v1",
        status: findings.length > 0 ? "needs_review" : "clean",
        flagged: findings.length,
        files: [{ path: abs, sha256: sha256(buf), bytes: buf.length }],
        findings,
      },
    };
  }

  async validateCoverageFromObject(inventory, planPath) {
    const plan = JSON.parse(await readFile(planPath, "utf8"));
    const errors = [];
    const expectedSha = plan.sourceSha256 || plan.source_sha256;
    if (expectedSha && inventory.sourceSha256 && expectedSha !== inventory.sourceSha256) {
      errors.push(`sourceSha256 mismatch: plan=${expectedSha} vs inventory=${inventory.sourceSha256}`);
    }
    const rawItems = plan.items ?? plan.source_items ?? {};
    const entryMap = new Map();
    if (Array.isArray(rawItems)) {
      for (const entry of rawItems) {
        if (entry && entry.label) entryMap.set(String(entry.label), entry);
      }
    } else if (rawItems && typeof rawItems === "object") {
      for (const [label, entry] of Object.entries(rawItems)) {
        entryMap.set(label, entry);
      }
    }

    const inventoryLabels = new Set((inventory.items || []).map((i) => String(i.label || "")));
    const missingLabels = [];
    const unknownLabels = [];

    for (const label of entryMap.keys()) {
      if (!inventoryLabels.has(label)) {
        unknownLabels.push(label);
        errors.push(`source_items ${label}: not an inventoried caption in the source`);
      }
    }

    for (const item of inventory.items || []) {
      const entry = entryMap.get(item.label);
      if (!entry) {
        missingLabels.push(item.label);
        errors.push(`source_items: ${item.label} is in the source but missing from plan`);
        continue;
      }
      if (entry.use !== "read" && entry.use !== "excluded") {
        errors.push(`source_items ${item.label}: use must be "read" or "excluded"`);
      }
      for (const chk of entry.identityChecks || []) {
        if (chk && chk.holds === false && !chk.disagreementId) {
          errors.push(`Failed identity check without disagreementId: ${chk.identity || "unnamed"}`);
        }
      }
    }

    const valid = errors.length === 0;
    return {
      exitCode: valid ? 0 : 2,
      validation: {
        valid,
        missingLabels,
        unknownLabels,
        errors,
      },
    };
  }

  async validateCoverage(
    inventoryPath,
    { planPath, disagreementsPath, availabilityPath, mode } = {},
  ) {
    const invAbs = inventoryPath ? resolve(inventoryPath) : null;
    this.calls.push({
      method: "validateCoverage",
      filePath: invAbs,
      options: { planPath, disagreementsPath, availabilityPath, mode },
    });
    const inventory = invAbs ? JSON.parse(await readFile(invAbs, "utf8")) : null;
    let planRes = {
      exitCode: 0,
      validation: { valid: true, missingLabels: [], unknownLabels: [], errors: [] },
    };
    if (planPath && inventory) {
      planRes = await this.validateCoverageFromObject(inventory, resolve(planPath));
    }
    if (disagreementsPath) {
      const rawDis = JSON.parse(await readFile(resolve(disagreementsPath), "utf8"));
      const list = Array.isArray(rawDis) ? rawDis : rawDis?.disagreements || [];
      const effMode = mode === "author_draft" ? "author_draft" : "external_replication";
      const disErrors = [];
      for (const rec of list) {
        const isOpenManual =
          effMode === "author_draft" &&
          rec.status === "open" &&
          rec.source_detector !== "ai-helper" &&
          rec.classification === undefined;
        if (!isOpenManual && !rec.classification && !Array.isArray(rec.hypotheses)) {
          disErrors.push(`disagreement ${rec.id || "?"}: requires classification or Two-Hypothesis entries`);
        }
      }
      const disValid = disErrors.length === 0;
      const allValid = planRes.validation.valid && disValid;
      return {
        exitCode: allValid ? 0 : 2,
        validation: {
          ...planRes.validation,
          valid: allValid,
          disagreementsValidation: { valid: disValid, totalRecords: list.length, errors: disErrors },
        },
      };
    }
    return planRes;
  }

  async leanAudit(leanDir, { inventoryPath, strict = false } = {}) {
    const absDir = resolve(leanDir);
    this.calls.push({ method: "leanAudit", filePath: absDir, options: { inventoryPath, strict } });
    const files = await collectLeanFiles(absDir);
    const findings = [];
    let declarationCount = 0;

    for (const file of files) {
      const rel = relative(absDir, file).split("\\").join("/");
      const lines = (await readFile(file, "utf8")).split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^\s*(?:theorem|lemma)\s+/.test(line)) declarationCount++;
        if (/\bsorry\b/.test(line)) {
          findings.push({
            detector: "lean_incomplete_proof_sorry",
            severity: "CRITICAL",
            file: rel,
            line: i + 1,
            message: "Incomplete proof using sorry",
            excerpt: line.trim(),
          });
        }
        if (/^\s*axiom\s+/.test(line)) {
          findings.push({
            detector: "lean_custom_axiom",
            severity: "HIGH",
            file: rel,
            line: i + 1,
            message: "Custom axiom declared",
            excerpt: line.trim(),
          });
        }
      }
    }

    const critical = findings.filter((f) => f.severity === "CRITICAL").length;
    const high = findings.filter((f) => f.severity === "HIGH").length;
    const clean = findings.length === 0;
    return {
      exitCode: strict && critical + high > 0 ? 2 : 0,
      report: {
        clean,
        findings,
        summary: {
          filesScanned: files.length,
          declarations: declarationCount,
          critical,
          high,
          totalFindings: findings.length,
        },
      },
    };
  }

  async pdfLinksAudit(pdfPath, { strict = false } = {}) {
    const abs = resolve(pdfPath);
    this.calls.push({ method: "pdfLinksAudit", filePath: abs, options: { strict } });
    const raw = (await readFile(abs)).toString("latin1");
    const findings = [];

    for (const m of raw.matchAll(/\/URI\s*\(([^)]+)\)/g)) {
      const uri = m[1];
      if (/^file:/i.test(uri)) {
        findings.push({
          detector: "pdf_leaked_local_uri",
          severity: "HIGH",
          page: 1,
          uri,
          excerpt: uri,
          message: `Leaked local file URI: ${uri}`,
        });
      } else if (/example\.com/i.test(uri)) {
        findings.push({
          detector: "pdf_placeholder_uri",
          severity: "MEDIUM",
          page: 1,
          uri,
          excerpt: uri,
          message: `Placeholder URI detected: ${uri}`,
        });
      }
    }

    const text = extractTextFromFileBuffer(abs, Buffer.from(raw, "latin1"));
    const unresolved = text.match(/(?:Table|Figure|Section|Eq\.?)\s+\?\?|\[\?\]/g) || [];
    for (const tok of unresolved) {
      findings.push({
        detector: "pdf_unresolved_reference_token",
        severity: "HIGH",
        page: 1,
        excerpt: tok,
        message: `Unresolved LaTeX reference token: ${tok}`,
      });
    }

    const clean = findings.length === 0;
    return {
      exitCode: strict && !clean ? 2 : 0,
      report: {
        clean,
        findings,
        summary: {
          totalFindings: findings.length,
        },
      },
    };
  }
}
