// YAML front matter of Markdown notes (the subset FreeNotes writes and that
// Obsidian & co. commonly use), pure so it can be tested in Node.
// One YAML scalar as we write it: plain, "JSON-quoted" (with \" escapes) or 'single'.
export function yamlScalar(v) {
  v = String(v).trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  return v.replace(/\s+#.*$/, "");
}
// a, "b, c", 'd'  →  ["a", "b, c", "d"]
export function yamlList(v) {
  const out = [];
  const re = /\s*("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+)\s*(?:,|$)/g;
  let m;
  while ((m = re.exec(v)) && m[0]) { const x = yamlScalar(m[1]); if (x) out.push(x); }
  return out;
}
export function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const k = /^(\w[\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!k) continue;
    if (/^(__proto__|constructor|prototype)$/i.test(k[1])) continue; // round 7: never touch the object's prototype
    let v = k[2].trim();
    if (/^\{.*\}$/.test(v)) { try { v = JSON.parse(v); } catch {} }
    else if (/^\[.*\]$/.test(v)) v = yamlList(v.slice(1, -1));
    else if (!v) { // block list:  tags:⏎  - a⏎  - b
      const items = [];
      while (i + 1 < lines.length && /^\s+-\s+/.test(lines[i + 1])) items.push(yamlScalar(lines[++i].replace(/^\s+-\s+/, "")));
      v = items.length ? items : "";
    } else v = yamlScalar(v);
    meta[k[1].toLowerCase()] = v;
  }
  return { meta, body: text.slice(m[0].length) };
}
