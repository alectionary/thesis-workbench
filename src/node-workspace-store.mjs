/**
 * Node.js filesystem WorkspaceStore adapter implementing the same contract as
 * MemoryWorkspaceStore (and future browser IndexedDB / FileSystemAccess stores).
 */
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { normalizeRelPath } from "./workspace-store.mjs";

const SKIP_WALK_DIRS = new Set([".git", "node_modules", ".thesis-workbench", ".pubbug"]);

export class NodeWorkspaceStore {
  constructor(projectDir) {
    this.rootDir = resolve(projectDir);
  }

  resolvePath(relPath) {
    return resolve(this.rootDir, String(relPath || ""));
  }

  hasSync(relPath) {
    if (!relPath) return false;
    const abs = this.resolvePath(relPath);
    if (!existsSync(abs)) return false;
    try {
      return statSync(abs).isFile();
    } catch {
      return false;
    }
  }

  async exists(relPath) {
    if (!relPath) return false;
    const abs = this.resolvePath(relPath);
    if (!existsSync(abs)) return false;
    try {
      return (await stat(abs)).isFile();
    } catch {
      return false;
    }
  }

  async readBytes(relPath) {
    if (!(await this.exists(relPath))) return null;
    const buf = await readFile(this.resolvePath(relPath));
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  async readText(relPath) {
    if (!(await this.exists(relPath))) return null;
    return readFile(this.resolvePath(relPath), "utf8");
  }

  async writeText(relPath, content) {
    const abs = this.resolvePath(relPath);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, String(content ?? ""), "utf8");
  }

  async writeBytes(relPath, bytes) {
    const abs = this.resolvePath(relPath);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, bytes);
  }

  async listFiles() {
    const out = [];
    const walk = async (dir) => {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (SKIP_WALK_DIRS.has(entry.name)) continue;
          await walk(join(dir, entry.name));
        } else if (entry.isFile()) {
          out.push(normalizeRelPath(relative(this.rootDir, join(dir, entry.name))));
        }
      }
    };
    await walk(this.rootDir);
    return out.sort();
  }

  async sha256(relPath) {
    if (!(await this.exists(relPath))) return null;
    const buf = await readFile(this.resolvePath(relPath));
    return createHash("sha256").update(buf).digest("hex");
  }
}
