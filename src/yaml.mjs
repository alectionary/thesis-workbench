// Zero-dependency YAML 1.2 subset parser and serializer for thesis.yaml
// and REPLICATION-PLAN.yaml / DISAGREEMENTS.yaml manifests.

function stripInlineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && line[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i).trimEnd();
      }
    }
  }
  return line.trimEnd();
}

function splitTopLevel(text, delimiter) {
  const parts = [];
  let current = "";
  let depthBracket = 0;
  let depthBrace = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && text[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (ch === "[") depthBracket++;
      else if (ch === "]") depthBracket--;
      else if (ch === "{") depthBrace++;
      else if (ch === "}") depthBrace--;
      else if (ch === delimiter && depthBracket === 0 && depthBrace === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function findKeyColon(text) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && text[i - 1] !== "\\") inDouble = !inDouble;
    else if (ch === ":" && !inSingle && !inDouble) {
      const next = text[i + 1];
      if (next === undefined || next === " " || next === "\t") {
        return i;
      }
    }
  }
  return -1;
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "null" || s === "~") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "[]") return [];
  if (s === "{}") return {};

  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ",").map(parseScalar);
  }
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj = {};
    for (const entry of splitTopLevel(inner, ",")) {
      const idx = findKeyColon(entry);
      if (idx > 0) {
        const key = String(parseScalar(entry.slice(0, idx)));
        obj[key] = parseScalar(entry.slice(idx + 1));
      }
    }
    return obj;
  }
  if (/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num)) return num;
  }
  return s;
}

function tokenizeLines(text) {
  const rawLines = text.replace(/\r\n?/g, "\n").split("\n");
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cleaned = stripInlineComment(rawLines[i]);
    if (!cleaned.trim() || cleaned.trim() === "---" || cleaned.trim() === "...") continue;
    const match = cleaned.match(/^(\s*)(.*)$/);
    lines.push({
      indent: match[1].length,
      text: match[2],
      lineNumber: i + 1,
    });
  }
  return lines;
}

function isBlockScalarHeader(s) {
  return /^[|>][+-]?\d*$/.test(s);
}

function isUnclosedQuoted(s) {
  if (s.startsWith("'")) {
    let i = 1;
    let closed = false;
    while (i < s.length) {
      if (s[i] === "'") {
        if (s[i + 1] === "'") {
          i += 2;
          continue;
        }
        closed = i === s.length - 1;
        break;
      }
      i++;
    }
    return !closed;
  }
  if (s.startsWith('"')) {
    let i = 1;
    let closed = false;
    while (i < s.length) {
      if (s[i] === "\\" && i + 1 < s.length) {
        i += 2;
        continue;
      }
      if (s[i] === '"') {
        closed = i === s.length - 1;
        break;
      }
      i++;
    }
    return !closed;
  }
  return false;
}

function isUnclosedFlow(s) {
  if (!s.startsWith("[") && !s.startsWith("{")) return false;
  let depthBracket = 0;
  let depthBrace = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && s[i - 1] !== "\\") inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "[") depthBracket++;
      else if (ch === "]") depthBracket--;
      else if (ch === "{") depthBrace++;
      else if (ch === "}") depthBrace--;
    }
  }
  return depthBracket > 0 || depthBrace > 0;
}

function consumeScalarValue(valStr, lines, idx, minContIndent, anchors) {
  let raw = valStr;
  let anchorName = null;

  const anchorMatch = raw.match(/^&([^\s]+)(?:\s+(.*))?$/);
  if (anchorMatch) {
    anchorName = anchorMatch[1];
    raw = (anchorMatch[2] || "").trim();
  }

  const aliasMatch = raw.match(/^\*([^\s]+)$/);
  if (aliasMatch) {
    const aliased = anchors.get(aliasMatch[1]);
    return {
      value: aliased !== undefined ? structuredClone(aliased) : null,
      nextIndex: idx,
      anchorName,
    };
  }

  if (isBlockScalarHeader(raw)) {
    const folded = raw.startsWith(">");
    const blockText = [];
    while (idx < lines.length && lines[idx].indent >= minContIndent) {
      blockText.push(lines[idx].text);
      idx++;
    }
    const value = blockText.join(folded ? " " : "\n");
    if (anchorName) anchors.set(anchorName, value);
    return { value, nextIndex: idx, anchorName };
  }

  if (!raw) {
    return { value: undefined, nextIndex: idx, anchorName };
  }

  if (isUnclosedFlow(raw)) {
    let combined = raw;
    while (idx < lines.length && isUnclosedFlow(combined)) {
      combined += " " + lines[idx].text;
      idx++;
    }
    const value = parseScalar(combined);
    if (anchorName) anchors.set(anchorName, value);
    return { value, nextIndex: idx, anchorName };
  }

  if (isUnclosedQuoted(raw)) {
    let combined = raw;
    while (idx < lines.length && isUnclosedQuoted(combined)) {
      combined += " " + lines[idx].text;
      idx++;
    }
    const value = parseScalar(combined);
    if (anchorName) anchors.set(anchorName, value);
    return { value, nextIndex: idx, anchorName };
  }

  if (!raw.startsWith("'") && !raw.startsWith('"') && !raw.startsWith("[") && !raw.startsWith("{")) {
    let combined = raw;
    while (
      idx < lines.length &&
      lines[idx].indent >= minContIndent &&
      lines[idx].text !== "-" &&
      !lines[idx].text.startsWith("- ")
    ) {
      combined += " " + lines[idx].text;
      idx++;
    }
    const value = parseScalar(combined);
    if (anchorName) anchors.set(anchorName, value);
    return { value, nextIndex: idx, anchorName };
  }

  const value = parseScalar(raw);
  if (anchorName) anchors.set(anchorName, value);
  return { value, nextIndex: idx, anchorName };
}

function parseBlock(lines, startIndex, minIndent, anchors) {
  if (startIndex >= lines.length) return { value: null, nextIndex: startIndex };
  const first = lines[startIndex];
  if (first.indent < minIndent) return { value: null, nextIndex: startIndex };

  if (first.text === "-" || first.text.startsWith("- ")) {
    return parseSequence(lines, startIndex, first.indent, anchors);
  }
  return parseMapping(lines, startIndex, first.indent, anchors);
}

function parseSequence(lines, startIndex, baseIndent, anchors) {
  const items = [];
  let idx = startIndex;

  while (idx < lines.length) {
    const line = lines[idx];
    if (line.indent < baseIndent) break;
    if (line.indent > baseIndent) {
      throw new Error(`Unexpected indentation on YAML line ${line.lineNumber}`);
    }
    if (line.text !== "-" && !line.text.startsWith("- ")) break;

    const rest = line.text === "-" ? "" : line.text.slice(2).trim();
    idx++;

    if (!rest) {
      if (idx < lines.length && lines[idx].indent > baseIndent) {
        const child = parseBlock(lines, idx, lines[idx].indent, anchors);
        items.push(child.value);
        idx = child.nextIndex;
      } else {
        items.push(null);
      }
      continue;
    }

    const colonIdx = findKeyColon(rest);
    if (colonIdx > 0 && !rest.startsWith('"') && !rest.startsWith("'") && !rest.startsWith("{") && !rest.startsWith("[")) {
      const obj = {};
      const key = String(parseScalar(rest.slice(0, colonIdx)));
      const valStr = rest.slice(colonIdx + 1).trim();
      const itemIndent = baseIndent + 2;

      const scalar = consumeScalarValue(valStr, lines, idx, itemIndent + 1, anchors);
      idx = scalar.nextIndex;
      if (scalar.value !== undefined) {
        obj[key] = scalar.value;
      } else if (idx < lines.length && lines[idx].indent > itemIndent) {
        const child = parseBlock(lines, idx, lines[idx].indent, anchors);
        obj[key] = child.value;
        if (scalar.anchorName) anchors.set(scalar.anchorName, child.value);
        idx = child.nextIndex;
      } else if (
        idx < lines.length &&
        lines[idx].indent === itemIndent &&
        (lines[idx].text === "-" || lines[idx].text.startsWith("- "))
      ) {
        const child = parseSequence(lines, idx, itemIndent, anchors);
        obj[key] = child.value;
        if (scalar.anchorName) anchors.set(scalar.anchorName, child.value);
        idx = child.nextIndex;
      } else {
        obj[key] = null;
      }

      if (idx < lines.length && lines[idx].indent >= itemIndent) {
        const extra = parseMapping(lines, idx, lines[idx].indent, anchors);
        Object.assign(obj, extra.value);
        idx = extra.nextIndex;
      }
      items.push(obj);
    } else {
      const scalar = consumeScalarValue(rest, lines, idx, baseIndent + 2, anchors);
      idx = scalar.nextIndex;
      items.push(scalar.value !== undefined ? scalar.value : null);
    }
  }

  return { value: items, nextIndex: idx };
}

function parseMapping(lines, startIndex, baseIndent, anchors) {
  const obj = {};
  let idx = startIndex;

  while (idx < lines.length) {
    const line = lines[idx];
    if (line.indent < baseIndent) break;
    if (line.indent > baseIndent) {
      throw new Error(`Unexpected indentation on YAML line ${line.lineNumber}`);
    }
    if (line.text === "-" || line.text.startsWith("- ")) break;

    const colonIdx = findKeyColon(line.text);
    if (colonIdx < 0) {
      throw new Error(`Expected key: value on YAML line ${line.lineNumber}: ${line.text}`);
    }
    const key = String(parseScalar(line.text.slice(0, colonIdx)));
    const valStr = line.text.slice(colonIdx + 1).trim();
    idx++;

    const scalar = consumeScalarValue(valStr, lines, idx, baseIndent + 1, anchors);
    idx = scalar.nextIndex;
    if (scalar.value !== undefined) {
      obj[key] = scalar.value;
    } else if (idx < lines.length && lines[idx].indent > baseIndent) {
      const child = parseBlock(lines, idx, lines[idx].indent, anchors);
      obj[key] = child.value;
      if (scalar.anchorName) anchors.set(scalar.anchorName, child.value);
      idx = child.nextIndex;
    } else if (
      idx < lines.length &&
      lines[idx].indent === baseIndent &&
      (lines[idx].text === "-" || lines[idx].text.startsWith("- "))
    ) {
      const child = parseSequence(lines, idx, baseIndent, anchors);
      obj[key] = child.value;
      if (scalar.anchorName) anchors.set(scalar.anchorName, child.value);
      idx = child.nextIndex;
    } else {
      obj[key] = null;
    }
  }

  return { value: obj, nextIndex: idx };
}

export function parseYaml(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return {};
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fall through to YAML block parser
    }
  }
  const lines = tokenizeLines(trimmed);
  if (lines.length === 0) return {};
  const anchors = new Map();
  return parseBlock(lines, 0, lines[0].indent, anchors).value;
}

function formatScalar(val) {
  if (val === null || val === undefined) return "null";
  if (typeof val === "boolean" || typeof val === "number") return String(val);
  const str = String(val);
  if (str === "") return '""';
  const needsQuote =
    /^(?:true|false|null|~)$/i.test(str) ||
    /^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(str) ||
    /[:#[\]{}&*!|>'"%@`,?]/.test(str) ||
    /^\s|\s$/.test(str) ||
    str.includes("\n");
  return needsQuote ? JSON.stringify(str) : str;
}

function isSimplePrimitiveArray(arr) {
  return (
    arr.length <= 6 &&
    arr.every((v) => v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") &&
    arr.map(formatScalar).join(", ").length <= 72
  );
}

function stringifyNode(val, indent) {
  const pad = " ".repeat(indent);
  if (val === null || val === undefined || typeof val !== "object") {
    return formatScalar(val);
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";
    if (isSimplePrimitiveArray(val)) {
      return `[${val.map(formatScalar).join(", ")}]`;
    }
    const out = [];
    for (const item of val) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const entries = Object.entries(item).filter(([, v]) => v !== undefined);
        if (entries.length === 0) {
          out.push(`${pad}- {}`);
          continue;
        }
        const [firstKey, firstVal] = entries[0];
        const firstRendered = stringifyKeyValue(firstKey, firstVal, indent + 2);
        out.push(`${pad}- ${firstRendered.trimStart()}`);
        for (let i = 1; i < entries.length; i++) {
          const [k, v] = entries[i];
          out.push(stringifyKeyValue(k, v, indent + 2));
        }
      } else {
        out.push(`${pad}- ${stringifyNode(item, indent + 2)}`);
      }
    }
    return `\n${out.join("\n")}`;
  }

  const entries = Object.entries(val).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return "{}";
  return entries.map(([k, v]) => stringifyKeyValue(k, v, indent)).join("\n");
}

function stringifyKeyValue(key, val, indent) {
  const pad = " ".repeat(indent);
  const safeKey = /^[a-zA-Z0-9_.-]+$/.test(key) ? key : JSON.stringify(key);
  if (val === null || val === undefined || typeof val !== "object") {
    return `${pad}${safeKey}: ${formatScalar(val)}`;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return `${pad}${safeKey}: []`;
    if (isSimplePrimitiveArray(val)) {
      return `${pad}${safeKey}: [${val.map(formatScalar).join(", ")}]`;
    }
    return `${pad}${safeKey}:${stringifyNode(val, indent + 2)}`;
  }
  const entries = Object.entries(val).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return `${pad}${safeKey}: {}`;
  return `${pad}${safeKey}:\n${stringifyNode(val, indent + 2)}`;
}

export function stringifyYaml(value) {
  if (value === null || value === undefined || typeof value !== "object") {
    return `${formatScalar(value)}\n`;
  }
  const rendered = stringifyNode(value, 0);
  return `${rendered.replace(/^\n/, "")}\n`;
}
