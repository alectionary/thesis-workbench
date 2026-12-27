import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { evaluateChapterStaleness } from "./hash-graph.mjs";
import { attachUpstreamStaleness } from "./lineage.mjs";
import { loadManifest, STATE_DIRNAME, validateManifest } from "./manifest.mjs";
import {
  aggregatePageCoverage,
  buildCoverageWarning,
  computeChapterBindingCoverage,
  computeProjectBindingCoverage,
  extractAuditPageCoverage,
} from "./provenance.mjs";

export async function getProjectStatus(projectDir) {
  const rootDir = resolve(projectDir);
  const { manifestPath, manifest } = await loadManifest(rootDir);
  const validation = validateManifest(manifest);

  // Load last rollup report if available
  const lastReportPath = join(rootDir, STATE_DIRNAME, "last-check.json");
  let lastCheck = null;
  if (existsSync(lastReportPath)) {
    try {
      lastCheck = JSON.parse(await readFile(lastReportPath, "utf8"));
    } catch {
      lastCheck = null;
    }
  }

  const runsByChapter = new Map((lastCheck?.chapters || []).map((c) => [c.chapterId, c]));

  const chapterStatuses = [];
  for (const ch of manifest.chapters) {
    const baseStaleness = await evaluateChapterStaleness(rootDir, ch);
    const staleness = await attachUpstreamStaleness(rootDir, baseStaleness, manifest.jobs);
    const openDisagreements = manifest.disagreements.filter(
      (d) => d.chapter === ch.id && d.status === "open",
    ).length;
    const chapterBlockers = manifest.blockers.filter((b) => b.chapter === ch.id).length;
    const prevRun = runsByChapter.get(ch.id);
    const bindingCoverage = computeChapterBindingCoverage(ch, prevRun?.inventory || null);

    const effectiveStatus =
      ch.status === "planned"
        ? "planned"
        : staleness.isStale
          ? "stale"
          : ch.status;

    chapterStatuses.push({
      id: ch.id,
      title: ch.title,
      status: effectiveStatus,
      declaredStatus: ch.status,
      sources: ch.sources,
      supplements: ch.supplements,
      checks: ch.checks,
      staleness,
      bindingCoverage,
      openDisagreements,
      blockers: chapterBlockers,
      verifiedAt: ch.verified_at || null,
    });
  }

  const bindingCoverage = computeProjectBindingCoverage(
    manifest.chapters,
    lastCheck?.chapters || [],
  );

  let pageCoverage = lastCheck?.rollup?.pageCoverage || null;
  if (!pageCoverage && lastCheck?.chapters) {
    const entries = [];
    for (const run of lastCheck.chapters) {
      for (const [rel, raw] of Object.entries(run.rawReports || {})) {
        if (raw?.pageCoverage) {
          entries.push({ ...raw.pageCoverage, source: raw.pageCoverage.source || rel });
        } else if (raw?.totals || run.inventory) {
          entries.push(
            extractAuditPageCoverage({ totals: raw?.totals, inventory: run.inventory }, { source: rel }),
          );
        }
      }
    }
    if (entries.length > 0) pageCoverage = aggregatePageCoverage(entries);
  }
  const coverage_warning =
    lastCheck?.coverage_warning ??
    lastCheck?.rollup?.coverage_warning ??
    (pageCoverage ? buildCoverageWarning(pageCoverage) : null);

  return {
    projectDir: rootDir,
    manifestPath,
    manifest,
    validation,
    chapters: chapterStatuses,
    bindingCoverage,
    pageCoverage,
    coverage_warning,
    lastCheck,
    summary: {
      totalChapters: chapterStatuses.length,
      verified: chapterStatuses.filter((c) => c.status === "verified").length,
      stale: chapterStatuses.filter((c) => c.status === "stale").length,
      upstreamStaleBindings: chapterStatuses.reduce(
        (sum, c) => sum + (c.staleness.upstreamStaleCount || 0),
        0,
      ),
      drafting: chapterStatuses.filter((c) => c.status === "drafting").length,
      ready: chapterStatuses.filter((c) => c.status === "ready").length,
      planned: chapterStatuses.filter((c) => c.status === "planned").length,
      openDisagreements: manifest.disagreements.filter((d) => d.status === "open").length,
      totalBlockers: manifest.blockers.length,
    },
  };
}
