import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  buildChapterCacheKeyPayload,
  computeChapterCacheKeyAsync,
  evaluateChapterStalenessFromStore,
  hashFileListFromStore,
  hashFilesCombinedFromStore,
} from "./hash-graph-core.mjs";
import { NodeWorkspaceStore } from "./node-workspace-store.mjs";
import { isWorkspaceStore } from "./workspace-store.mjs";

export {
  computeChapterCacheKeyAsync,
  evaluateChapterStalenessFromStore,
  hashFileListFromStore,
  hashFilesCombinedFromStore,
};

function toStore(projectDirOrStore) {
  return isWorkspaceStore(projectDirOrStore)
    ? projectDirOrStore
    : new NodeWorkspaceStore(projectDirOrStore);
}

export async function sha256File(filePath) {
  const buf = await readFile(filePath);
  return createHash("sha256").update(buf).digest("hex");
}

export function sha256Text(text) {
  return createHash("sha256").update(String(text)).digest("hex");
}

export async function hashFileList(projectDirOrStore, relPaths) {
  return hashFileListFromStore(toStore(projectDirOrStore), relPaths);
}

export async function hashFilesCombined(projectDirOrStore, relPaths) {
  return hashFilesCombinedFromStore(toStore(projectDirOrStore), relPaths);
}

export async function evaluateChapterStaleness(projectDirOrStore, chapter) {
  return evaluateChapterStalenessFromStore(toStore(projectDirOrStore), chapter);
}

export function computeChapterCacheKey(params) {
  return sha256Text(buildChapterCacheKeyPayload(params));
}
