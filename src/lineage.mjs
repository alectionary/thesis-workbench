import {
  attachUpstreamStalenessFromStore,
  evaluateJobLineageFromStore,
  hashJobInputsAndCommandFromStore,
} from "./lineage-core.mjs";
import { NodeWorkspaceStore } from "./node-workspace-store.mjs";
import { isWorkspaceStore } from "./workspace-store.mjs";

export {
  attachUpstreamStalenessFromStore,
  evaluateJobLineageFromStore,
  hashJobInputsAndCommandFromStore,
};

function toStore(projectDirOrStore) {
  return isWorkspaceStore(projectDirOrStore)
    ? projectDirOrStore
    : new NodeWorkspaceStore(projectDirOrStore);
}

export async function hashJobInputsAndCommand(projectDirOrStore, job) {
  return hashJobInputsAndCommandFromStore(toStore(projectDirOrStore), job);
}

export async function evaluateJobLineage(projectDirOrStore, job) {
  return evaluateJobLineageFromStore(toStore(projectDirOrStore), job);
}

export async function attachUpstreamStaleness(projectDirOrStore, chapterStaleness, jobs = []) {
  return attachUpstreamStalenessFromStore(toStore(projectDirOrStore), chapterStaleness, jobs);
}
