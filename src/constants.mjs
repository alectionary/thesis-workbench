/**
 * Shared Phase 1 domain constants (`types.ts` / `constants.ts` in `dnncha/pubbug`).
 * Kept in a zero-dependency leaf module so Phase 1 pure unit tests (`sut-domain.mjs`)
 * never transitively pull Phase 2 engine/manifest modules.
 */

export const MANIFEST_FILENAME = "thesis.yaml";
export const STATE_DIRNAME = ".thesis-workbench";

export const VALID_MODES = new Set(["author_draft", "external_replication"]);

export const VALID_CHAPTER_STATUSES = new Set([
  "planned",
  "drafting",
  "ready",
  "verified",
  "stale",
]);

export const VALID_DISAGREEMENT_STATUSES = new Set([
  "open",
  "fixed_in_prose",
  "fixed_in_code",
  "explained",
  "deferred",
]);
