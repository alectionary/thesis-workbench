/**
 * Browser-pure WorkspaceStore contract, Web Crypto SHA-256 helpers, pure POSIX
 * relative-path utilities, and in-memory MemoryWorkspaceStore implementation.
 *
 * ZERO `node:*` imports and ZERO `Buffer` dependencies — runs identically in
 * browsers (IndexedDB / OPFS / FileSystemAccess adapters) and Node.js 22+.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

export function normalizeRelPath(relPath) {
  return String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/")
    .replace(/\/$/, "");
}

export function basenameRel(relPath) {
  const norm = normalizeRelPath(relPath);
  if (!norm) return "";
  const idx = norm.lastIndexOf("/");
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

export function extnameRel(relPath) {
  const base = basenameRel(relPath);
  if (!base) return "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot) : "";
}

export function toBase64UrlUtf8(text) {
  const bytes = textEncoder.encode(String(text ?? ""));
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function utf8ByteLength(text) {
  return textEncoder.encode(String(text ?? "")).byteLength;
}

export async function sha256Bytes(bytes) {
  const view =
    bytes instanceof Uint8Array
      ? bytes
      : bytes instanceof ArrayBuffer
        ? new Uint8Array(bytes)
        : textEncoder.encode(String(bytes ?? ""));
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API (globalThis.crypto.subtle) is unavailable in this runtime.");
  }
  const digest = await subtle.digest("SHA-256", view);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256TextAsync(text) {
  return sha256Bytes(textEncoder.encode(String(text ?? "")));
}

export function isWorkspaceStore(candidate) {
  return Boolean(
    candidate &&
      typeof candidate === "object" &&
      typeof candidate.exists === "function" &&
      typeof candidate.readBytes === "function" &&
      typeof candidate.readText === "function",
  );
}

/**
 * Pure in-memory WorkspaceStore (mirrors browser Tier 1 IndexedDB / Tier 2
 * FileSystemDirectoryHandle snapshots with zero Node.js dependencies).
 */
export class MemoryWorkspaceStore {
  constructor(initialFiles = {}) {
    this._files = new Map();
    if (initialFiles instanceof Map) {
      for (const [k, v] of initialFiles.entries()) {
        this.setFile(k, v);
      }
    } else if (initialFiles && typeof initialFiles === "object") {
      for (const [k, v] of Object.entries(initialFiles)) {
        this.setFile(k, v);
      }
    }
  }

  setFile(relPath, content) {
    const key = normalizeRelPath(relPath);
    if (!key) return;
    if (content instanceof Uint8Array) {
      this._files.set(key, new Uint8Array(content));
    } else if (content instanceof ArrayBuffer) {
      this._files.set(key, new Uint8Array(content.slice(0)));
    } else {
      this._files.set(key, textEncoder.encode(String(content ?? "")));
    }
  }

  deleteFile(relPath) {
    return this._files.delete(normalizeRelPath(relPath));
  }

  hasSync(relPath) {
    return this._files.has(normalizeRelPath(relPath));
  }

  async exists(relPath) {
    return this.hasSync(relPath);
  }

  async readBytes(relPath) {
    const hit = this._files.get(normalizeRelPath(relPath));
    return hit ? new Uint8Array(hit) : null;
  }

  async readText(relPath) {
    const hit = this._files.get(normalizeRelPath(relPath));
    return hit ? textDecoder.decode(hit) : null;
  }

  async writeText(relPath, content) {
    this.setFile(relPath, String(content ?? ""));
  }

  async writeBytes(relPath, bytes) {
    this.setFile(relPath, bytes);
  }

  async listFiles() {
    return [...this._files.keys()].sort();
  }

  async sha256(relPath) {
    const bytes = await this.readBytes(relPath);
    return bytes ? sha256Bytes(bytes) : null;
  }
}
