import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function makeTempDir(prefix = "thesis-wb-test-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

export async function withTempDir(prefix, fn) {
  const dir = makeTempDir(prefix);
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function writeFixtureFiles(rootDir, fileMap) {
  for (const [rel, content] of Object.entries(fileMap)) {
    const abs = join(rootDir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    if (Buffer.isBuffer(content)) {
      writeFileSync(abs, content);
    } else {
      writeFileSync(abs, String(content), "utf8");
    }
  }
}

export function writeExecutableScript(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
  if (process.platform !== "win32") {
    chmodSync(filePath, 0o755);
  }
  return filePath;
}

function escapePdfString(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Builds a minimal valid %PDF-1.4 document containing text lines and optional URI link annotations
 * so both FakePubBugAdapter and live dnncha-pubbug pdf-links/dissertation detectors can parse it.
 */
export function buildSyntheticPdf(pages = [{ lines: ["Chapter 1: Intro"], uris: [] }]) {
  const objects = [];
  const totalPages = pages.length;
  const pageObjNums = [];
  const contentObjNums = [];
  const annotObjNumsByPage = [];

  let nextObj = 3;
  for (let i = 0; i < totalPages; i++) {
    const pageObj = nextObj++;
    const contentObj = nextObj++;
    const annots = [];
    for (let u = 0; u < (pages[i].uris || []).length; u++) {
      annots.push(nextObj++);
    }
    pageObjNums.push(pageObj);
    contentObjNums.push(contentObj);
    annotObjNumsByPage.push(annots);
  }
  const fontObj = nextObj++;

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`,
  );

  for (let i = 0; i < totalPages; i++) {
    const spec = pages[i];
    const ops = [];
    let y = 740;
    for (const line of spec.lines || []) {
      ops.push(`BT /F1 11 Tf 72 ${y} Td (${escapePdfString(line)}) Tj ET`);
      y -= 18;
    }
    const stream = `${ops.join("\n")}\n`;
    const annots = annotObjNumsByPage[i];
    const annotsField = annots.length > 0 ? ` /Annots [${annots.map((n) => `${n} 0 R`).join(" ")}]` : "";
    objects.push(
      `${pageObjNums[i]} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObj} 0 R >> >>${annotsField} /Contents ${contentObjNums[i]} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjNums[i]} 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}endstream\nendobj\n`,
    );
    for (let u = 0; u < annots.length; u++) {
      const uri = spec.uris[u];
      objects.push(
        `${annots[u]} 0 obj\n<< /Type /Annot /Subtype /Link /Rect [72 700 220 715] /A << /S /URI /URI (${escapePdfString(uri)}) >> >>\nendobj\n`,
      );
    }
  }

  objects.push(`${fontObj} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);

  const chunks = [Buffer.from("%PDF-1.4\n", "utf8")];
  const offsets = [0];
  let pos = chunks[0].length;
  for (const obj of objects) {
    offsets.push(pos);
    const buf = Buffer.from(obj, "utf8");
    chunks.push(buf);
    pos += buf.length;
  }

  const totalObjects = objects.length;
  const xrefOffset = pos;
  let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= totalObjects; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "utf8"));
  return Buffer.concat(chunks);
}
