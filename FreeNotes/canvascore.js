// Canvas helpers, pure (no DOM): groups, JSON Canvas (the open .canvas format
// Obsidian uses, https://jsoncanvas.org) import/export, and a standalone SVG
// picture of a canvas for "Export as image".
//
// Our canvas: { id, name, items: [{ id, type: card|sticky|note|link|group, x, y, w, h, text, color, noteId, url, label }],
//               edges: [{ id, from, to, label, fromSide?, toSide?, color? }], view }

// JSON Canvas preset colours "1"–"6" (red, orange, yellow, green, cyan, purple).
export const PRESETS = { 1: "#fb464c", 2: "#e9973f", 3: "#e0de71", 4: "#44cf6e", 5: "#53dfdd", 6: "#a882ff" };
const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;
export const safeColor = (c) => (c == null || c === "" ? "" : PRESETS[c] ? PRESETS[c] : HEX.test(String(c)) ? String(c) : "");

// Items whose box lies fully inside the group's box (other groups included, so nested groups move along).
export function groupMembers(items, g) {
  return items.filter((i) => i !== g && i.id !== g.id && i.x >= g.x && i.y >= g.y && i.x + i.w <= g.x + g.w && i.y + i.h <= g.y + g.h);
}
// A group box around the given items with some padding (and room for the label).
export function boundsOf(items, pad = 30) {
  if (!items.length) return null;
  const minX = Math.min(...items.map((i) => i.x)), minY = Math.min(...items.map((i) => i.y));
  const maxX = Math.max(...items.map((i) => i.x + i.w)), maxY = Math.max(...items.map((i) => i.y + i.h));
  return { x: minX - pad, y: minY - pad - 20, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 + 20 };
}
// Draw order: groups first (biggest at the back), then everything else.
export function drawOrder(items) {
  const groups = items.filter((i) => i.type === "group").sort((a, b) => b.w * b.h - a.w * a.h);
  return [...groups, ...items.filter((i) => i.type !== "group")];
}

/* ------------------------------------------------------------ JSON Canvas */
const int = (v, d = 0) => (Number.isFinite(+v) ? Math.round(+v) : d);
// toJSONCanvas(canvas, { notePath(noteId) → "Folder/Title.md" | null })
export function toJSONCanvas(c, { notePath = () => null } = {}) {
  const nodes = [];
  for (const it of drawOrder(c.items || [])) {
    const base = { id: String(it.id), x: int(it.x), y: int(it.y), width: int(it.w, 250), height: int(it.h, 120) };
    if (it.color) base.color = it.color;
    if (it.type === "group") nodes.push({ ...base, type: "group", ...(it.label || it.text ? { label: it.label || it.text } : {}) });
    else if (it.type === "link") nodes.push({ ...base, type: "link", url: it.url || "" });
    else if (it.type === "note") {
      const p = notePath(it.noteId);
      nodes.push(p ? { ...base, type: "file", file: p } : { ...base, type: "text", text: "(missing note)" });
    } else nodes.push({ ...base, type: "text", text: it.text || "", ...(it.type === "sticky" && !it.color ? { color: "3" } : {}) });
  }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (c.edges || []).filter((e) => ids.has(String(e.from)) && ids.has(String(e.to))).map((e) => ({
    id: String(e.id), fromNode: String(e.from), toNode: String(e.to), ...(e.fromSide ? { fromSide: e.fromSide } : {}), ...(e.toSide ? { toSide: e.toSide } : {}),
    toEnd: "arrow", ...(e.label ? { label: e.label } : {}), ...(e.color ? { color: e.color } : {}) }));
  return { nodes, edges };
}
// fromJSONCanvas(json, { findNote(path) → noteId | null, newId }) → { items, edges, missing: [paths] }
export function fromJSONCanvas(data, { findNote = () => null, newId = () => Math.random().toString(36).slice(2, 10) } = {}) {
  if (typeof data === "string") data = JSON.parse(data);
  if (!data || typeof data !== "object" || !Array.isArray(data.nodes)) throw new Error("Not a JSON Canvas file (no nodes).");
  const idMap = new Map();
  const items = [], missing = [];
  for (const n of data.nodes.slice(0, 5000)) {
    if (!n || typeof n !== "object") continue;
    const id = newId();
    idMap.set(String(n.id), id);
    const base = { id, x: int(n.x), y: int(n.y), w: Math.max(40, int(n.width, 250)), h: Math.max(30, int(n.height, 120)) };
    const color = n.color != null ? String(n.color) : "";
    const col = PRESETS[color] ? color : HEX.test(color) ? color : "";
    if (n.type === "group") items.push({ ...base, type: "group", text: "", label: typeof n.label === "string" ? n.label.slice(0, 2000) : "", color: col });
    else if (n.type === "link") items.push({ ...base, type: "link", url: /^https?:\/\//i.test(String(n.url || "")) ? String(n.url) : "", text: "", color: col });
    else if (n.type === "file") {
      const path = typeof n.file === "string" ? n.file.slice(0, 2000) : "";
      const noteId = findNote(path);
      if (noteId) items.push({ ...base, type: "note", noteId, text: "", color: col });
      else {
        missing.push(path);
        const name = path.split("/").pop().replace(/\.md$/i, "");
        items.push({ ...base, type: "card", text: /\.md$/i.test(path) || !/\./.test(path) ? `[[${name}]]` : `📎 ${path}`, color: col });
      }
    } else items.push({ ...base, type: col === "3" ? "sticky" : "card", text: typeof n.text === "string" ? n.text.slice(0, 200000) : "", color: col });
  }
  const edges = [];
  for (const e of Array.isArray(data.edges) ? data.edges.slice(0, 20000) : []) { // round 2: capped like the nodes
    if (!e || typeof e !== "object") continue; // round 2: a null edge threw a TypeError
    const from = idMap.get(String(e.fromNode)), to = idMap.get(String(e.toNode));
    if (!from || !to) continue;
    edges.push({ id: newId(), from, to, label: typeof e.label === "string" ? e.label.slice(0, 2000) : "", ...(e.fromSide ? { fromSide: String(e.fromSide) } : {}), ...(e.toSide ? { toSide: String(e.toSide) } : {}), ...(e.color ? { color: String(e.color) } : {}) });
  }
  return { items, edges, missing };
}

/* ------------------------------------------------------------- SVG image */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Greedy word wrap to at most maxLines lines of ~maxChars characters.
export function wrapText(text, maxChars, maxLines = 99) {
  const out = [];
  for (const para of String(text || "").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > maxChars) { if (line) { out.push(line); line = ""; } out.push(w.slice(0, maxChars)); w = w.slice(maxChars); }
      if (!line) line = w; else if ((line + " " + w).length <= maxChars) line += " " + w; else { out.push(line); line = w; }
    }
    out.push(line);
    if (out.length > maxLines) break;
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.?$/, "…"); }
  return out;
}
// Point on a's border toward b's centre.
export function anchor(a, b) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
  const dx = bx - ax, dy = by - ay;
  if (!dx && !dy) return [ax, ay];
  const t = Math.min((a.w / 2) / Math.abs(dx || 1e-9), (a.h / 2) / Math.abs(dy || 1e-9));
  return [ax + dx * t, ay + dy * t];
}
// canvasSVG(canvas, { textOf(item) → plain text, titleOf(item) → string|null, dark }) → standalone SVG markup
export function canvasSVG(c, { textOf = (i) => i.text || "", titleOf = () => null, dark = false } = {}) {
  const items = c.items || [];
  const b = boundsOf(items, 40) || { x: 0, y: 0, w: 400, h: 300 };
  const fg = dark ? "#e8e8e8" : "#1d1d1f", bg = dark ? "#1b1b1d" : "#ffffff", card = dark ? "#2a2a2e" : "#ffffff", line = dark ? "#5a5a60" : "#c9c9cf", accent = "#e08a00";
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${b.w}" height="${b.h}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">`;
  out += `<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${line}"/></marker></defs>`;
  out += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${bg}"/>`;
  const byId = new Map(items.map((i) => [i.id, i]));
  let edges = "";
  for (const e of c.edges || []) {
    const p = byId.get(e.from), q = byId.get(e.to);
    if (!p || !q) continue;
    const [x1, y1] = anchor(p, q), [x2, y2] = anchor(q, p);
    edges += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${safeColor(e.color) || line}" stroke-width="2" fill="none" marker-end="url(#a)"/>`;
    if (e.label) edges += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${((y1 + y2) / 2 - 6).toFixed(1)}" font-size="13" text-anchor="middle" fill="${fg}" paint-order="stroke" stroke="${bg}" stroke-width="4">${esc(e.label)}</text>`;
  }
  let groups = "", cards = "";
  for (const it of drawOrder(items)) {
    const col = safeColor(it.color);
    if (it.type === "group") {
      groups += `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="14" fill="${col || accent}" fill-opacity=".08" stroke="${col || line}" stroke-width="2" stroke-dasharray="6 5"/>`;
      if (it.label || it.text) groups += `<text x="${it.x + 14}" y="${it.y + 24}" font-size="15" font-weight="700" fill="${fg}">${esc(it.label || it.text)}</text>`;
      continue;
    }
    const fill = it.type === "sticky" ? col || "#fff3a3" : card;
    const ink = it.type === "sticky" ? "#1d1d1f" : fg;
    cards += `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="10" fill="${fill}" stroke="${it.type === "sticky" ? "none" : col || line}" stroke-width="${col && it.type !== "sticky" ? 3 : 1.5}"/>`;
    const title = titleOf(it);
    const cw = Math.max(8, Math.floor((it.w - 24) / 7.4));
    const maxLines = Math.max(1, Math.floor((it.h - (title ? 46 : 22)) / 18));
    let y = it.y + 26;
    if (title) { cards += `<text x="${it.x + 12}" y="${y}" font-size="15" font-weight="700" fill="${ink}">${esc(wrapText(title, Math.floor(cw * 0.9), 1)[0] || "")}</text>`; y += 24; }
    for (const l of wrapText(textOf(it), cw, maxLines)) { cards += `<text x="${it.x + 12}" y="${y}" font-size="13" fill="${ink}">${esc(l)}</text>`; y += 18; }
  }
  return out + groups + edges + cards + `</svg>`;
}
