/**
 * Node.js filesystem WorkspaceStore adapter implementing the same contract as
 * MemoryWorkspaceStore (and future browser IndexedDB / FileSystemAccess stores),
 * with strict root-directory & symlink containment.
 */
import { createHash } from "node:crypto";
import { existsSync, realpathSync, statSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { normalizeRelPath, resolveContainedRelPath } from "./workspace-store.mjs";

const SKIP_WALK_DIRS = new Set([".git", "node_modules", ".thesis-workbench", ".pubbug"]);

function isInsideRoot(rootReal, targetReal) {
  const rel = relative(rootReal, targetReal);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

export class NodeWorkspaceStore {
  constructor(projectDir) {
    this.rootDir = resolve(projectDir);
    this._rootReal = existsSync(this.rootDir) ? realpathSync(this.rootDir) : this.rootDir;
  }

  _getRootRealSync() {
    if (existsSync(this.rootDir)) {
      this._rootReal = realpathSync(this.rootDir);
    }
    return this._rootReal;
  }

  async _getRootReal() {
    if (existsSync(this.rootDir)) {
      this._rootReal = await realpath(this.rootDir);
    }
    return this._rootReal;
  }

  tryResolvePath(relPath) {
    const cleanRel = resolveContainedRelPath(relPath);
    if (!cleanRel) return null;
    const candidate = resolve(this.rootDir, cleanRel);
    const rel = relative(this.rootDir, candidate);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) return null;
    return candidate;
  }

  resolvePath(relPath) {
    const candidate = this.tryResolvePath(relPath);
    if (!candidate) {
      throw new Error(`Workspace path escapes root or is invalid: "${relPath}"`);
    }
    return candidate;
  }

  hasSync(relPath) {
    const abs = this.tryResolvePath(relPath);
    if (!abs || !existsSync(abs)) return false;
    try {
      const rootReal = this._getRootRealSync();
      const targetReal = realpathSync(abs);
      if (!isInsideRoot(rootReal, targetReal)) return false;
      return statSync(targetReal).isFile();
    } catch {
      return false;
    }
  }

  async exists(relPath) {
    const abs = this.tryResolvePath(relPath);
    if (!abs || !existsSync(abs)) return false;
    try {
      const rootReal = await this._getRootReal();
      const targetReal = await realpath(abs);
      if (!isInsideRoot(rootReal, targetReal)) return false;
      return (await stat(targetReal)).isFile();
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

  async _assertSafeWriteTarget(relPath) {
    const abs = this.resolvePath(relPath);
    const rootReal = await this._getRootReal();
    // Walk up to the nearest existing ancestor and verify it stays contained inside rootReal
    let ancestor = dirname(abs);
    while (!existsSync(ancestor)) {
      const parent = dirname(ancestor);
      if (parent === ancestor) break;
      ancestor = parent;
    }
    if (existsSync(ancestor)) {
      const ancestorReal = await realpath(ancestor);
      if (ancestorReal !== rootReal && !isInsideRoot(rootReal, ancestorReal)) {
        throw new Error(`Write target escapes workspace root via symlink: "${relPath}"`);
      }
    }
    if (existsSync(abs)) {
      const targetReal = await realpath(abs);
      if (!isInsideRoot(rootReal, targetReal)) {
        throw new Error(`Write target escapes workspace root via symlink: "${relPath}"`);
      }
    }
    return abs;
  }

  async writeText(relPath, content) {
    const abs = await this._assertSafeWriteTarget(relPath);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, String(content ?? ""), "utf8");
  }

  async writeBytes(relPath, bytes) {
    const abs = await this._assertSafeWriteTarget(relPath);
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
