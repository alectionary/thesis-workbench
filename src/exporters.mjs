import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  buildAiDisclosure,
  FORMAT_DEFAULTS,
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
  renderStandardArtifact,
} from "./exporters-core.mjs";
import { getProjectStatus } from "./project-status.mjs";

export {
  buildAiDisclosure,
  FORMAT_DEFAULTS,
  generateCodecheckCertificateHtml,
  generateCodecheckYaml,
  generateSsdeReadmeMarkdown,
  renderStandardArtifact,
};

export async function exportStandardArtifact(projectDir, { format, outPath, status } = {}) {
  if (!format || !Object.prototype.hasOwnProperty.call(FORMAT_DEFAULTS, format)) {
    throw new Error(
      `Unsupported export format "${format}". Expected one of: ${Object.keys(FORMAT_DEFAULTS).join(", ")}.`,
    );
  }

  const resolvedStatus = status || (await getProjectStatus(projectDir));
  const rendered = renderStandardArtifact(resolvedStatus, { format, projectDir });

  const target = resolve(projectDir, outPath || rendered.defaultFilename);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, rendered.content, "utf8");

  return {
    format: rendered.format,
    outPath: target,
    content: rendered.content,
    bytes: rendered.bytes,
  };
}
