const KIND_ALIASES = new Map([
  ["table", "table"],
  ["tables", "table"],
  ["tab", "table"],
  ["tabs", "table"],
  ["tbl", "table"],
  ["tbls", "table"],
  ["figure", "figure"],
  ["figures", "figure"],
  ["fig", "figure"],
  ["figs", "figure"],
  ["exhibit", "exhibit"],
  ["exhibits", "exhibit"],
  ["exh", "exhibit"],
  ["exhs", "exhibit"],
  ["chart", "chart"],
  ["charts", "chart"],
  ["plate", "plate"],
  ["plates", "plate"],
  ["panel", "panel"],
  ["panels", "panel"],
  ["box", "box"],
  ["boxes", "box"],
  ["plot", "plot"],
  ["plots", "plot"],
  ["graph", "graph"],
  ["graphs", "graph"],
  ["diagram", "diagram"],
  ["diagrams", "diagram"],
  ["listing", "listing"],
  ["listings", "listing"],
  ["algorithm", "algorithm"],
  ["algorithms", "algorithm"],
  ["alg", "algorithm"],
  ["algs", "algorithm"],
  ["equation", "equation"],
  ["equations", "equation"],
  ["eq", "equation"],
  ["eqs", "equation"],
  ["eqn", "equation"],
  ["eqns", "equation"],
]);

const EXHIBIT_KIND_RE =
  /^(?:tables?|tabs?|tbls?|figures?|figs?|exhibits?|exhs?|charts?|plates?|panels?|boxes?|plots?|graphs?|diagrams?|listings?)(?:[-_\s].*)?$/i;

const KIND_TOKEN_PATTERN =
  "(?:tables?|tabs?\\.?|tbls?\\.?|figures?|figs?\\.?|exhibits?|exhs?\\.?|charts?|plates?|panels?|boxes?|plots?|graphs?|diagrams?|listings?|algorithms?|algs?\\.?|equations?|eqns?\\.?|eqs?\\.?)";

const LEADING_EXHIBIT_RE = new RegExp(
  `^(?:(supplementary|supplemental|appendix)\\s+)?(${KIND_TOKEN_PATTERN})(?:\\s*:\\s*|\\s*(?:no\\.?\\s*|#\\s*)?)((?:[a-z][.-]?)?\\d+(?:[.-]\\d+)*[a-z]?)(?=$|[\\s:.\\-)\\],;])`,
  "i",
);

const LEADING_ROMAN_EXHIBIT_RE = new RegExp(
  `^(?:(supplementary|supplemental|appendix)\\s+)?(${KIND_TOKEN_PATTERN})\\s+(?:no\\.?\\s*|#\\s*)?(x{1,3}(?:ix|iv|v?i{0,3})|ix|iv|v?i{1,3}|v)(?=$|[\\s:.\\-)\\],;])`,
  "i",
);

const LEADING_LETTER_EXHIBIT_RE = new RegExp(
  `^(?:(supplementary|supplemental|appendix)\\s+)?(${KIND_TOKEN_PATTERN})\\s+([a-z])(?=$|[:\\-.)\\],;]|\\s+(?:[-:]))`,
  "i",
);

const PANEL_LETTER_RE = /^(panel|box|plate)\s+([a-z])(?=$|[\s:.\-)\],;])/i;

function cleanRawLabel(label) {
  if (label === null || label === undefined) return "";
  let s = String(label);
  // Unwrap simple LaTeX text styling commands such as \textbf{...}
  s = s.replace(/\\(?:textbf|textit|emph|mathrm|text)\{([^{}]*)\}/g, "$1");
  // Strip common Markdown emphasis / code markers
  s = s.replace(/[*_`]+/g, "");
  // Normalize unicode spaces and dashes
  s = s
    .replace(/\u00a0/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return s;
}

function canonicalKind(rawKind) {
  const cleaned = String(rawKind || "").replace(/\.$/, "").toLowerCase();
  return KIND_ALIASES.get(cleaned) || cleaned;
}

function formatPrefixedKey(prefix, kind, id) {
  const normKind = canonicalKind(kind);
  const normId = id.toLowerCase();
  if (!prefix) return `${normKind} ${normId}`;

  const normPrefix = prefix.toLowerCase();
  if (normPrefix === "supplementary" || normPrefix === "supplemental") {
    if (/^s(?:\d|\.)/.test(normId)) return `${normKind} ${normId}`;
    return `supplementary ${normKind} ${normId}`;
  }
  if (normPrefix === "appendix") {
    if (/^[a-z](?:\d|\.)/.test(normId)) return `${normKind} ${normId}`;
    return `appendix ${normKind} ${normId}`;
  }
  return `${normKind} ${normId}`;
}

/**
 * Normalize an exhibit label (e.g. "Table 3.2: Refined Fit", "Fig. 1")
 * into a canonical key (e.g. "table 3.2", "figure 1") for matching
 * detected inventory exhibits against declared chapter bindings.
 */
export function normalizeExhibitLabel(label) {
  const cleaned = cleanRawLabel(label);
  if (!cleaned) return "";

  const numMatch = cleaned.match(LEADING_EXHIBIT_RE);
  if (numMatch) {
    return formatPrefixedKey(numMatch[1], numMatch[2], numMatch[3]);
  }

  const panelMatch = cleaned.match(PANEL_LETTER_RE);
  if (panelMatch) {
    return `${canonicalKind(panelMatch[1])} ${panelMatch[2]}`;
  }

  const romanMatch = cleaned.match(LEADING_ROMAN_EXHIBIT_RE);
  if (romanMatch) {
    return formatPrefixedKey(romanMatch[1], romanMatch[2], romanMatch[3]);
  }

  const letterMatch = cleaned.match(LEADING_LETTER_EXHIBIT_RE);
  if (letterMatch) {
    return formatPrefixedKey(letterMatch[1], letterMatch[2], letterMatch[3]);
  }

  // Fallback normalization for non-numbered custom exhibit titles
  const expanded = cleaned.replace(
    new RegExp(`^(${KIND_TOKEN_PATTERN})(?=$|[\\s:_-])`, "i"),
    (_, k) => canonicalKind(k),
  );
  return expanded
    .replace(/[:;,()[\]_/]+/g, " ")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsCanonicalKey(haystack, needle) {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  if (needle.length > haystack.length) return false;
  // Require whitespace/string boundaries so "table 1" never matches "table 10" or "table 1.2"
  const re = new RegExp(`(?:^|\\s)${escapeRegExp(needle)}(?=$|\\s)`);
  return re.test(haystack);
}

function exhibitKeysMatch(keyA, keyB) {
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;
  return containsCanonicalKey(keyA, keyB) || containsCanonicalKey(keyB, keyA);
}

function isExhibitInventoryItem(item) {
  if (!item || typeof item !== "object") return false;
  if (item.kind !== undefined && item.kind !== null && String(item.kind).trim() !== "") {
    return EXHIBIT_KIND_RE.test(String(item.kind).trim());
  }
  return true;
}

function extractItemLabel(item) {
  const raw = item?.label || item?.id || item?.caption || item?.title || "";
  return String(raw).trim();
}

/**
 * Compute exhibit binding coverage for a single chapter against its detected inventory.
 */
export function computeChapterBindingCoverage(chapter, inventory) {
  const ch = chapter && typeof chapter === "object" ? chapter : {};
  const chapterId = ch.id !== undefined && ch.id !== null ? String(ch.id) : "";
  const items = Array.isArray(inventory?.items) ? inventory.items : [];
  const rawBindings = Array.isArray(ch.bindings) ? ch.bindings : [];

  // Deduplicate detected table/figure/exhibit items by canonical key
  const detected = [];
  const seenDetectedKeys = new Set();
  for (const item of items) {
    if (!isExhibitInventoryItem(item)) continue;
    const label = extractItemLabel(item);
    if (!label) continue;
    const key = normalizeExhibitLabel(label);
    if (!key || seenDetectedKeys.has(key)) continue;
    seenDetectedKeys.add(key);
    detected.push({ label, key });
  }

  // Deduplicate declared bindings by canonical key
  const declaredBindings = [];
  const seenBindingKeys = new Set();
  for (const binding of rawBindings) {
    const label = String(binding?.exhibit || "").trim();
    if (!label) continue;
    const key = normalizeExhibitLabel(label);
    if (!key || seenBindingKeys.has(key)) continue;
    seenBindingKeys.add(key);
    declaredBindings.push({ label, key });
  }

  if (detected.length === 0) {
    const boundExhibits = declaredBindings.map((b) => b.label);
    const boundCount = boundExhibits.length;
    return {
      chapterId,
      detectedCount: 0,
      boundCount,
      unboundCount: 0,
      coverageRatio: boundCount > 0 ? 1 : null,
      boundExhibits,
      unboundExhibits: [],
    };
  }

  const boundExhibits = [];
  const unboundExhibits = [];
  for (const det of detected) {
    const matched = declaredBindings.some((b) => exhibitKeysMatch(det.key, b.key));
    if (matched) {
      boundExhibits.push(det.label);
    } else {
      unboundExhibits.push(det.label);
    }
  }

  const detectedCount = detected.length;
  const boundCount = boundExhibits.length;
  const unboundCount = unboundExhibits.length;

  return {
    chapterId,
    detectedCount,
    boundCount,
    unboundCount,
    coverageRatio: boundCount / detectedCount,
    boundExhibits,
    unboundExhibits,
  };
}

function resolveInventoryForChapter(chapterId, runIndex) {
  const entry = runIndex.get(chapterId);
  if (!entry) return null;
  if (entry.inventory !== undefined) return entry.inventory;
  if (Array.isArray(entry.items)) return entry;
  return null;
}

/**
 * Roll up exhibit binding coverage across all chapters in a dissertation project.
 */
export function computeProjectBindingCoverage(chapters = [], chapterRuns = []) {
  const runIndex = new Map();
  if (chapterRuns instanceof Map) {
    for (const [id, val] of chapterRuns.entries()) {
      runIndex.set(String(id), val);
    }
  } else if (Array.isArray(chapterRuns)) {
    for (const run of chapterRuns) {
      const id = run?.chapterId ?? run?.id;
      if (id !== undefined && id !== null && String(id) !== "") {
        runIndex.set(String(id), run);
      }
    }
  }

  const chapterList = Array.isArray(chapters) ? chapters : [];
  const perChapter = chapterList.map((ch) => {
    const id = ch?.id !== undefined && ch?.id !== null ? String(ch.id) : "";
    const inventory = resolveInventoryForChapter(id, runIndex);
    return computeChapterBindingCoverage(ch, inventory);
  });

  let detectedCount = 0;
  let boundCount = 0;
  let unboundCount = 0;
  for (const c of perChapter) {
    detectedCount += c.detectedCount;
    boundCount += c.boundCount;
    unboundCount += c.unboundCount;
  }

  const totalAccounted = boundCount + unboundCount;
  const coverageRatio = totalAccounted > 0 ? boundCount / totalAccounted : null;

  return {
    detectedCount,
    boundCount,
    unboundCount,
    coverageRatio,
    chapters: perChapter,
  };
}

export const SKIPPED_PAGES_WARNING_THRESHOLD = 0.4;

function toPositiveInt(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
}

function toNonNegativeNumber(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function extractSegmentSpan(seg) {
  const ch = seg?.chapter && typeof seg.chapter === "object" ? seg.chapter : seg;
  const startPage = toPositiveInt(ch?.startPage ?? ch?.pageStart ?? seg?.startPage ?? seg?.pageStart);
  const endPage = toPositiveInt(ch?.endPage ?? ch?.pageEnd ?? seg?.endPage ?? seg?.pageEnd ?? startPage);
  if (!startPage || !endPage) return null;
  const lo = Math.min(startPage, endPage);
  const hi = Math.max(startPage, endPage);
  return {
    id: String(ch?.id ?? seg?.id ?? ""),
    title: String(ch?.title ?? seg?.title ?? ch?.id ?? ""),
    kind: String(ch?.kind ?? seg?.kind ?? ""),
    startPage: lo,
    endPage: hi,
    pageCount: hi - lo + 1,
    skipped:
      seg?.skipped === true ||
      (seg?.skipped !== false && Boolean(ch?.skipProseAudit ?? seg?.skipProseAudit)),
    explicitlyAudited: seg?.skipped === false,
  };
}

/**
 * Extract page-level scan coverage from a single PubBug dissertation audit report.
 * Handles both explicit coverage fields (`skippedPages`, `totalPages`, `skippedPct`)
 * and chapter segment ranges (`inventory.chapters` + `chapters`).
 */
export function extractAuditPageCoverage(report, { source = "" } = {}) {
  if (!report || typeof report !== "object") {
    return {
      source: String(source || ""),
      totalPages: 0,
      skippedPages: 0,
      auditedPages: 0,
      skippedRatio: 0,
      skippedPct: 0,
      skippedSections: [],
    };
  }

  const cov = report.coverage && typeof report.coverage === "object" ? report.coverage : {};
  const totals = report.totals && typeof report.totals === "object" ? report.totals : {};

  const explicitTotal = toNonNegativeNumber(
    cov.totalPages ?? totals.totalPages ?? report.totalPages,
  );
  const explicitSkipped = toNonNegativeNumber(
    cov.skippedPages ?? totals.skippedPages ?? report.skippedPages,
  );
  const explicitPct = toNonNegativeNumber(
    cov.skippedPct ?? totals.skippedPct ?? report.skippedPct,
  );

  // Merge full inventory chapter segments with audit chapter results (report.chapters may be filtered by --chapters)
  const segById = new Map();
  const anonymousSegs = [];
  for (const rawSeg of Array.isArray(report.inventory?.chapters) ? report.inventory.chapters : []) {
    const span = extractSegmentSpan(rawSeg);
    if (!span) continue;
    if (span.id) segById.set(span.id, span);
    else anonymousSegs.push(span);
  }
  for (const rawSeg of Array.isArray(report.chapters) ? report.chapters : []) {
    const span = extractSegmentSpan(rawSeg);
    if (!span) continue;
    if (span.id && segById.has(span.id)) {
      const prev = segById.get(span.id);
      segById.set(span.id, {
        ...prev,
        ...span,
        skipped: span.explicitlyAudited ? false : span.skipped,
      });
    } else if (span.id) {
      segById.set(span.id, span);
    } else {
      anonymousSegs.push(span);
    }
  }

  const allSegments = [...segById.values(), ...anonymousSegs];
  const auditedPageSet = new Set();
  const skippedPageSet = new Set();
  const skippedSections = [];
  let maxSegPage = 0;

  for (const seg of allSegments) {
    if (seg.endPage > maxSegPage) maxSegPage = seg.endPage;
    if (seg.skipped) {
      for (let p = seg.startPage; p <= seg.endPage; p++) skippedPageSet.add(p);
      skippedSections.push({
        id: seg.id,
        title: seg.title || seg.id || "Skipped section",
        startPage: seg.startPage,
        endPage: seg.endPage,
        pageCount: seg.pageCount,
      });
    } else {
      for (let p = seg.startPage; p <= seg.endPage; p++) auditedPageSet.add(p);
    }
  }
  for (const p of auditedPageSet) {
    skippedPageSet.delete(p);
  }

  const fallbackTotal = toNonNegativeNumber(
    report.pageCount ?? report.inventory?.pageCount ?? (maxSegPage > 0 ? maxSegPage : 0),
  );
  const totalPages = Math.round(explicitTotal && explicitTotal > 0 ? explicitTotal : fallbackTotal || 0);

  let skippedPages = 0;
  let skippedRatio = 0;
  let skippedPct = 0;

  if (totalPages > 0 && explicitSkipped !== null) {
    skippedPages = Math.min(totalPages, Math.round(explicitSkipped));
    skippedRatio = skippedPages / totalPages;
    skippedPct = explicitPct !== null ? explicitPct : Math.round(skippedRatio * 1000) / 10;
  } else if (totalPages > 0 && explicitPct !== null) {
    skippedRatio = explicitPct / 100;
    skippedPages = Math.min(totalPages, Math.round(totalPages * skippedRatio));
    skippedPct = explicitPct;
  } else if (totalPages > 0 && skippedPageSet.size > 0) {
    skippedPages = Math.min(totalPages, skippedPageSet.size);
    skippedRatio = skippedPages / totalPages;
    skippedPct = Math.round(skippedRatio * 1000) / 10;
  } else if (explicitPct !== null) {
    skippedRatio = explicitPct / 100;
    skippedPct = explicitPct;
  }

  return {
    source: String(source || ""),
    totalPages,
    skippedPages,
    auditedPages: totalPages > 0 ? Math.max(0, totalPages - skippedPages) : 0,
    skippedRatio,
    skippedPct,
    skippedSections,
  };
}

/**
 * Aggregate page coverage across one or more audited source documents (deduplicated by source path).
 */
export function aggregatePageCoverage(entries = []) {
  const bySource = new Map();
  let anonIdx = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== "object") continue;
    const key = entry.source ? String(entry.source) : `__src_${anonIdx++}`;
    const existing = bySource.get(key);
    if (!existing || (entry.totalPages || 0) > (existing.totalPages || 0) || (entry.skippedPct || 0) > (existing.skippedPct || 0)) {
      bySource.set(key, entry);
    }
  }

  let totalPages = 0;
  let skippedPages = 0;
  let maxPctOnly = null;
  const sources = [];
  const skippedSections = [];

  for (const item of bySource.values()) {
    const tp = toNonNegativeNumber(item.totalPages) || 0;
    const sp = toNonNegativeNumber(item.skippedPages) || 0;
    const pct = toNonNegativeNumber(item.skippedPct);
    if (tp > 0) {
      totalPages += Math.round(tp);
      skippedPages += Math.min(Math.round(tp), Math.round(sp));
      if (item.source) sources.push(item.source);
    } else if (pct !== null && pct > 0) {
      maxPctOnly = maxPctOnly === null ? pct : Math.max(maxPctOnly, pct);
      if (item.source) sources.push(item.source);
    }
    if (Array.isArray(item.skippedSections)) {
      for (const sec of item.skippedSections) skippedSections.push(sec);
    }
  }

  const skippedRatio =
    totalPages > 0
      ? skippedPages / totalPages
      : maxPctOnly !== null
        ? maxPctOnly / 100
        : 0;
  const skippedPct =
    totalPages > 0
      ? Math.round(skippedRatio * 1000) / 10
      : maxPctOnly !== null
        ? maxPctOnly
        : 0;

  return {
    totalPages,
    skippedPages,
    auditedPages: totalPages > 0 ? Math.max(0, totalPages - skippedPages) : 0,
    skippedRatio,
    skippedPct,
    sources,
    skippedSections,
  };
}

/**
 * Emit a structured plain-English warning whenever skipped pages exceed the threshold (>40% by default).
 */
export function buildCoverageWarning(coverage, { threshold = SKIPPED_PAGES_WARNING_THRESHOLD } = {}) {
  if (!coverage || typeof coverage !== "object") return null;
  const totalPages = toNonNegativeNumber(coverage.totalPages) || 0;
  const skippedPages = toNonNegativeNumber(coverage.skippedPages) || 0;
  const explicitPct = toNonNegativeNumber(coverage.skippedPct);

  const ratio =
    totalPages > 0
      ? Math.min(1, skippedPages / totalPages)
      : explicitPct !== null
        ? explicitPct / 100
        : 0;

  const thresholdPct = Math.round(threshold * 100);
  const triggered =
    totalPages > 0
      ? skippedPages / totalPages > threshold
      : explicitPct !== null && explicitPct > thresholdPct;

  if (!triggered) return null;

  const displayPct = Math.round(ratio * 100);
  const pageDetail =
    totalPages > 0 ? ` (${Math.round(skippedPages)} of ${Math.round(totalPages)} pages)` : "";
  const message = `${displayPct}% of pages${pageDetail} were skipped during automated checks (often because a manuscript-style thesis has a References section after Chapter 1). Later chapters were not scanned yet.`;

  return {
    code: "high_skipped_pages",
    severity: "HIGH",
    skippedPages: Math.round(skippedPages),
    totalPages: Math.round(totalPages),
    skippedPct: displayPct,
    thresholdPct,
    sources: Array.isArray(coverage.sources) ? coverage.sources : coverage.source ? [coverage.source] : [],
    skippedSections: Array.isArray(coverage.skippedSections) ? coverage.skippedSections : [],
    message,
  };
}
