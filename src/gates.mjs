import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  auditIncomingBundleFromStore,
  auditIncomingBundlePure,
  BUNDLE_SCHEMA,
  evaluateTwoHypothesisRubric,
  scanOutboundEgress,
} from "./gates-core.mjs";
import { isWorkspaceStore } from "./workspace-store.mjs";

export {
  auditIncomingBundleFromStore,
  auditIncomingBundlePure,
  BUNDLE_SCHEMA,
  evaluateTwoHypothesisRubric,
  scanOutboundEgress,
};

/**
 * Audits an incoming THESIS_WORKBENCH_BUNDLE_V1 payload before application.
 * Accepts either a filesystem projectDir string or a WorkspaceStore with hasSync().
 */
export function auditIncomingBundle(projectDirOrStore, bundle, manifest = {}) {
  let fileExists = () => false;
  if (isWorkspaceStore(projectDirOrStore) && typeof projectDirOrStore.hasSync === "function") {
    fileExists = (outRel) => projectDirOrStore.hasSync(outRel);
  } else if (projectDirOrStore && typeof projectDirOrStore === "string") {
    const rootDir = resolve(projectDirOrStore);
    fileExists = (outRel) => existsSync(resolve(rootDir, outRel));
  }
  return auditIncomingBundlePure(bundle, manifest, { fileExists });
}
