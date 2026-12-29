/**
 * PubBug DOI normalization and 1-click pre-filled handoff URL builder.
 * Matches PubBug's `encodeDraftHandoff` (/contribute#draft=...) and
 * `encodeStudioImport` (/studio#import=...) formats so human reviewers can
 * inspect and submit confirmed true positives for dissertations with a DOI
 * without requiring API keys or sending unpublished drafts automatically.
 */

import { scanOutboundEgress } from "./gates-core.mjs";
import { toBase64UrlUtf8 } from "./workspace-store.mjs";

const DOI_RE = /^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i;
const MAX_ENCODED_CHARS = 24_000;

function redactOutbound(text) {
  const raw = String(text || "");
  if (!raw) return "";
  const scan = scanOutboundEgress(raw);
  return scan.clean ? raw : scan.redactedText;
}

export function normalizeDoi(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";

  // Map University of North Texas Digital Library ARK URLs/IDs to their minted DataCite DOI
  const untArk = trimmed.match(/ark:\/67531\/(metadc\d+)/i);
  if (untArk?.[1]) {
    return `10.12794/${untArk[1].toLowerCase()}`;
  }

  const cleaned = trimmed
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[.,;)\]]+$/, "")
    .trim();
  if (DOI_RE.test(cleaned)) {
    return cleaned;
  }
  return trimmed;
}

export function isValidPubBugDoi(raw) {
  const norm = normalizeDoi(raw);
  return DOI_RE.test(norm);
}

export function extractDoiFromUrl(inputUrl, htmlText = "") {
  const urlStr = String(inputUrl || "").trim();
  const fromUrlArk = urlStr.match(/ark:\/67531\/(metadc\d+)/i);
  if (fromUrlArk?.[1]) return `10.12794/${fromUrlArk[1].toLowerCase()}`;

  const fromUrlDoi = urlStr.match(/(10\.\d{4,9}\/[-._;()/:a-z0-9]+)/i);
  if (fromUrlDoi?.[1]) {
    const candidate = fromUrlDoi[1]
      .replace(/\/(?:full|download|pdf|content|view)(?:\.pdf)?$/i, "")
      .replace(/\.pdf$/i, "")
      .replace(/\/+$/, "");
    if (isValidPubBugDoi(candidate)) {
      return normalizeDoi(candidate);
    }
  }

  if (htmlText) {
    const metaPatterns = [
      /<meta[^>]+name=["']citation_doi["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']citation_doi["']/i,
      /<meta[^>]+name=["']DC\.Identifier(?:\.DOI)?["'][^>]+content=["']([^"']+)["']/i,
    ];
    for (const re of metaPatterns) {
      const m = htmlText.match(re);
      if (m?.[1] && isValidPubBugDoi(m[1])) {
        return normalizeDoi(m[1]);
      }
    }
  }
  return "";
}

function toBase64Url(json) {
  return toBase64UrlUtf8(json);
}

function normalizeOp(op) {
  const s = String(op || "=").trim();
  if (s === "≤" || s === "<=") return "<=";
  if (s === "≥" || s === ">=") return ">=";
  if (s === "<" || s === ">" || s === "=") return s;
  return "=";
}

function normalizeReportedDecimal(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith(".")) return `0${s}`;
  if (s.startsWith("-.")) return `-0${s.slice(1)}`;
  return s;
}

/**
 * Parses a verified statcheck or arithmetic finding into a PubBug typed Proof.
 * Returns null if the finding does not map cleanly to a single typed Proof.
 */
export function buildTypedProofFromFinding(finding) {
  if (!finding || typeof finding !== "object") return null;

  // Already carries a PubBug proof object (e.g. numberChecks)
  if (
    finding.proof &&
    typeof finding.proof === "object" &&
    typeof finding.proof.method === "string" &&
    Array.isArray(finding.proof.inputs) &&
    finding.proof.inputs.length >= 1 &&
    finding.proof.inputs.length <= 6 &&
    typeof finding.proof.reported === "string"
  ) {
    const nums = finding.proof.inputs.map(Number);
    if (nums.every(Number.isFinite)) {
      return {
        method: finding.proof.method,
        inputs: nums,
        operator: normalizeOp(finding.proof.operator),
        reported: normalizeReportedDecimal(finding.proof.reported),
      };
    }
  }

  // Parse statcheck excerpts such as "F(1, 437) = 4.14, p = .036" or "t(1035) = -81, p = .42"
  const text = String(finding.excerpt || finding.rawMatch || finding.reported || "").trim();
  if (!text) return null;

  const fMatch = text.match(
    /\bF\s*[\[(]\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*[\])]\s*=\s*(-?\d*\.?\d+)\s*[,;]\s*p\s*(=|<|>|<=|>=|≤|≥)\s*(0?\.\d+)/i,
  );
  if (fMatch) {
    return {
      method: "F",
      inputs: [Number(fMatch[3]), Number(fMatch[1]), Number(fMatch[2])],
      operator: normalizeOp(fMatch[4]),
      reported: normalizeReportedDecimal(fMatch[5]),
    };
  }

  const tMatch = text.match(
    /\bt\s*[\[(]\s*(\d+(?:\.\d+)?)\s*[\])]\s*=\s*(-?\d*\.?\d+)\s*[,;]\s*p\s*(=|<|>|<=|>=|≤|≥)\s*(0?\.\d+)/i,
  );
  if (tMatch) {
    return {
      method: "t",
      inputs: [Number(tMatch[2]), Number(tMatch[1])],
      operator: normalizeOp(tMatch[3]),
      reported: normalizeReportedDecimal(tMatch[4]),
    };
  }

  const chiMatch = text.match(
    /(?:χ\s*[2²]|chi[- ]?(?:2|square))\s*[\[(]\s*(\d+(?:\.\d+)?)\s*[\])]\s*=\s*(\d*\.?\d+)\s*[,;]\s*p\s*(=|<|>|<=|>=|≤|≥)\s*(0?\.\d+)/i,
  );
  if (chiMatch) {
    return {
      method: "chi2",
      inputs: [Number(chiMatch[2]), Number(chiMatch[1])],
      operator: normalizeOp(chiMatch[3]),
      reported: normalizeReportedDecimal(chiMatch[4]),
    };
  }

  const rMatch = text.match(
    /\br\s*[\[(]\s*(\d+(?:\.\d+)?)\s*[\])]\s*=\s*(-?\d*\.?\d+)\s*[,;]\s*p\s*(=|<|>|<=|>=|≤|≥)\s*(0?\.\d+)/i,
  );
  if (rMatch) {
    return {
      method: "r",
      inputs: [Number(rMatch[2]), Number(rMatch[1])],
      operator: normalizeOp(rMatch[3]),
      reported: normalizeReportedDecimal(rMatch[4]),
    };
  }

  const zMatch = text.match(
    /\bz\s*=\s*(-?\d*\.?\d+)\s*[,;]\s*p\s*(=|<|>|<=|>=|≤|≥)\s*(0?\.\d+)/i,
  );
  if (zMatch) {
    return {
      method: "z",
      inputs: [Number(zMatch[1])],
      operator: normalizeOp(zMatch[2]),
      reported: normalizeReportedDecimal(zMatch[3]),
    };
  }

  return null;
}

/**
 * Builds a 1-click pre-filled PubBug submission handoff URL for a confirmed
 * finding or disagreement on a dissertation that has a valid DOI.
 */
export function buildPubBugHandoff({
  doi,
  title = "",
  finding = null,
  disagreement = null,
  origin = "https://pubbug.org",
  agent = "thesis-workbench",
} = {}) {
  const normDoi = normalizeDoi(doi);
  if (!isValidPubBugDoi(normDoi)) {
    return {
      eligible: false,
      doi: normDoi,
      reason:
        "A valid published DOI (e.g. 10.12794/metadc1833419) is required to submit to PubBug. Unpublished or non-DOI theses stay local.",
    };
  }

  const baseOrigin = String(origin || "https://pubbug.org").replace(/\/+$/, "");
  const sourceItem = disagreement || finding || {};
  const proof = buildTypedProofFromFinding(finding) || buildTypedProofFromFinding(disagreement);

  const location = redactOutbound(
    disagreement?.exhibit ||
      (finding?.page
        ? `${finding.chapterId || "Dissertation"}, p. ${finding.page}`
        : finding?.chapterId || "Dissertation"),
  )
    .trim()
    .slice(0, 120);

  const excerpt = redactOutbound(
    disagreement?.reported || finding?.excerpt || finding?.rawMatch || finding?.label || "",
  )
    .trim()
    .slice(0, 400);

  const assumption = redactOutbound(
    finding?.assumption ||
      disagreement?.hypotheses?.find((h) => String(h?.side || "").toLowerCase() === "ours")
        ?.outcome ||
      "Two-sided test with exact printed degrees of freedom and no unstated adjustment.",
  )
    .trim()
    .slice(0, 320);

  if (proof && excerpt.length >= 8 && location.length >= 3) {
    const draft = {
      doi: normDoi.slice(0, 120),
      location,
      excerpt,
      assumption: assumption.length >= 8 ? assumption : "Standard two-sided calculation from printed values.",
      agent: String(agent || "thesis-workbench").slice(0, 60),
      proof,
    };
    const encoded = toBase64Url(JSON.stringify(draft));
    const url =
      encoded.length <= MAX_ENCODED_CHARS
        ? `${baseOrigin}/contribute#draft=${encoded}`
        : `${baseOrigin}/contribute?doi=${encodeURIComponent(normDoi)}`;
    return {
      eligible: true,
      kind: "contribute",
      doi: normDoi,
      url,
      draft,
    };
  }

  const fallbackLabel = disagreement?.exhibit || finding?.label || "Finding";
  const computedText = String(disagreement?.computed || finding?.explanation || "").trim();
  const fallbackSummary = [
    `${fallbackLabel}:`,
    excerpt ? `printed "${excerpt}"` : "",
    excerpt && computedText ? "vs" : "",
    computedText ? `computed "${computedText}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const cleanResolution = String(disagreement?.resolution || "")
    .replace(/\s*\[Gate:[^\]]*\]/g, "")
    .trim();
  const summary = redactOutbound(cleanResolution || fallbackSummary)
    .trim()
    .slice(0, 4000);

  const evidenceLines = [];
  if (location) evidenceLines.push(`Location: ${location}`);
  if (excerpt) evidenceLines.push(`Printed: ${excerpt}`);
  if (disagreement?.computed) evidenceLines.push(`Computed: ${disagreement.computed}`);
  if (finding?.explanation) evidenceLines.push(`Check: ${finding.explanation}`);
  for (const h of disagreement?.hypotheses || []) {
    if (h?.statement) {
      evidenceLines.push(
        `${String(h.side || "").toLowerCase() === "ours" ? "H1 (ours)" : "H2 (source)"}: ${h.statement}${h.outcome ? ` -> ${h.outcome}` : ""}`,
      );
    }
  }
  const cleanEvidence = redactOutbound(evidenceLines.join("\n")).slice(0, 8000);
  const cleanTitle = title ? redactOutbound(title).slice(0, 300) : "";

  const studioPayload = {
    doi: normDoi.slice(0, 120),
    ...(cleanTitle ? { title: cleanTitle } : {}),
    summary: summary || "Verified discrepancy from Thesis Workbench.",
    evidence: cleanEvidence,
    limitations:
      "Audited from published dissertation PDF and printed summary statistics via Thesis Workbench; human review required before publishing.",
    verdict: "discrepancy",
    agent: String(agent || "thesis-workbench").slice(0, 80),
  };

  const encoded = toBase64Url(JSON.stringify(studioPayload));
  const url =
    encoded.length <= MAX_ENCODED_CHARS
      ? `${baseOrigin}/studio#import=${encoded}`
      : `${baseOrigin}/studio?q=${encodeURIComponent(normDoi)}#load`;

  return {
    eligible: true,
    kind: "studio",
    doi: normDoi,
    url,
    studioPayload,
    sourceId: sourceItem.id || "",
  };
}
