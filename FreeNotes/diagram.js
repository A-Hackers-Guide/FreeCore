// Simple diagrams from text, rendered on this device to SVG. Pure (no DOM).
// A small Mermaid-like flowchart dialect inside ```flow / ```mermaid blocks:
//
//   graph TD            (or LR / BT / RL; "flowchart" works too)
//   A[Start] --> B{Is it ok?}
//   B -->|yes| C(Ship it)
//   B -- no --> D((Stop))
//   C -.-> E[/Log/]  ;  A ==> E
//
// Shapes: [box] (rounded) {diamond} ((circle)) [/parallelogram/] [(database)]
// Edges: --> (arrow), --- (line), -.-> (dotted), ==> (thick), with |label| or -- label -->.
// Chains (A --> B --> C), "&" (A & B --> C), %% comments, "direction" lines.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const SHAPES = [
  ["circle", /^\(\((.*)\)\)$/], ["db", /^\[\((.*)\)\]$/], ["para", /^\[\/(.*)\/\]$/], ["round", /^\((.*)\)$/],
  ["diamond", /^\{(.*)\}$/], ["box", /^\[(.*)\]$/], ["flag", /^>(.*)\]$/],
];
const EDGE_RE = /\s*(<?(?:-->|---|-\.->|-\.-|==>|===|--x|--o)|--\s+[^-][^>]*?\s+-->|==\s+[^=][^>]*?\s+==>|-\.\s+[^.][^>]*?\s+\.->)\s*(?:\|([^|]*)\|)?\s*/;

function parseNodeRef(tok, nodes, order) {
  tok = tok.trim();
  if (!tok) return null;
  const m = /^([\wÀ-￿.-]+)\s*(.*)$/u.exec(tok);
  if (!m) return null;
  const id = m[1];
  let label = null, shape = null;
  const rest = m[2].trim();
  if (rest) {
    for (const [s, re] of SHAPES) { const x = re.exec(rest); if (x) { shape = s; label = x[1].trim().replace(/^"(.*)"$/, "$1"); break; } }
  }
  if (!nodes.has(id)) { nodes.set(id, { id, label: label ?? id, shape: shape || "box" }); order.push(id); }
  else if (label != null) { const n = nodes.get(id); n.label = label; n.shape = shape; }
  return id;
}

// parseFlow(text) → { dir, nodes: [{id,label,shape}], edges: [{from,to,label,style,arrow}] }
export function parseFlow(text) {
  const nodes = new Map(), order = [], edges = [];
  let dir = "TD";
  const lines = String(text || "").replace(/\r/g, "").split(/\n|;(?![^[{(]*[\]})])/);
  for (let raw of lines) {
    const line = raw.replace(/%%.*$/, "").trim();
    if (!line) continue;
    let m;
    if ((m = /^(?:graph|flowchart)\s*(TD|TB|LR|RL|BT)?\s*$/i.exec(line))) { if (m[1]) dir = m[1].toUpperCase(); continue; }
    if ((m = /^direction\s+(TD|TB|LR|RL|BT)$/i.exec(line))) { dir = m[1].toUpperCase(); continue; }
    if (/^(classDef|class|style|linkStyle|click|subgraph|end)\b/.test(line)) continue;
    // split into node groups and edges
    const parts = [];
    let rest = line;
    while (rest) {
      const em = findEdge(rest);
      if (!em) { parts.push({ nodes: rest }); break; }
      parts.push({ nodes: rest.slice(0, em.index) });
      parts.push({ edge: em });
      rest = rest.slice(em.index + em.len);
    }
    let prev = null;
    for (const p of parts) {
      if (p.nodes != null) {
        const ids = p.nodes.split(/\s+&\s+/).map((t) => parseNodeRef(t, nodes, order)).filter(Boolean);
        if (prev && prev.edge && prev.from) for (const a of prev.from) for (const b of ids) edges.push({ from: a, to: b, label: prev.edge.label, style: prev.edge.style, arrow: prev.edge.arrow });
        prev = { from: ids };
      } else if (prev) prev.edge = p.edge;
    }
  }
  if (dir === "TB") dir = "TD";
  return { dir, nodes: order.map((id) => nodes.get(id)), edges };
}
const EDGE_AT = new RegExp(EDGE_RE.source, "y");
function findEdge(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("[({".includes(c)) { depth++; continue; }
    if ("])}".includes(c)) { depth = Math.max(0, depth - 1); continue; }
    if (depth || !/[\s<=-]/.test(c)) continue;
    EDGE_AT.lastIndex = i;
    const m = EDGE_AT.exec(s);
    if (!m) continue;
    const tok = m[1];
    let label = (m[2] || "").trim();
    const inl = /^(?:--|==|-\.)\s+(.*?)\s+(?:-->|==>|\.->)$/.exec(tok);
    if (inl) label = inl[1].trim();
    const style = /\./.test(tok) ? "dotted" : /=/.test(tok) ? "thick" : "solid";
    const arrow = /(>|x|o)$/.test(tok);
    return { index: i, len: m[0].length, label, style, arrow };
  }
  return null;
}

// Layered layout (longest path from sources, cycles broken by DFS), then a
// couple of barycentre passes to reduce crossings.
export function layoutFlow(g, { charW = 7.2, nodeH = 40, gapX = 40, gapY = 56 } = {}) {
  const ids = g.nodes.map((n) => n.id);
  const idx = new Map(ids.map((id, i) => [id, i]));
  const out = ids.map(() => []), inn = ids.map(() => []);
  // break cycles: DFS, drop back edges from the layering graph
  const state = ids.map(() => 0), back = new Set();
  const dfs = (u) => { state[u] = 1; for (const [k, e] of g.edges.entries()) { if (idx.get(e.from) !== u) continue; const v = idx.get(e.to); if (state[v] === 1) back.add(k); else if (!state[v]) dfs(v); } state[u] = 2; };
  ids.forEach((_, i) => { if (!state[i]) dfs(i); });
  g.edges.forEach((e, k) => { if (back.has(k) || e.from === e.to) return; out[idx.get(e.from)].push(idx.get(e.to)); inn[idx.get(e.to)].push(idx.get(e.from)); });
  const layer = ids.map(() => 0);
  const topo = [], indeg = inn.map((a) => a.length), q = ids.map((_, i) => i).filter((i) => !indeg[i]);
  while (q.length) { const u = q.shift(); topo.push(u); for (const v of out[u]) { layer[v] = Math.max(layer[v], layer[u] + 1); if (!--indeg[v]) q.push(v); } }
  const L = Math.max(0, ...layer) + 1;
  const layers = [...Array(L)].map(() => []);
  ids.forEach((_, i) => layers[layer[i]].push(i));
  const pos = ids.map(() => 0);
  const setPos = () => layers.forEach((l) => l.forEach((u, k) => { pos[u] = k; }));
  setPos();
  for (let pass = 0; pass < 4; pass++) {
    const down = pass % 2 === 0;
    for (let li = down ? 1 : L - 2; down ? li < L : li >= 0; li += down ? 1 : -1) {
      const bc = (u) => { const nb = down ? inn[u] : out[u]; return nb.length ? nb.reduce((a, v) => a + pos[v], 0) / nb.length : pos[u]; };
      layers[li].sort((a, b) => bc(a) - bc(b));
      layers[li].forEach((u, k) => { pos[u] = k; });
    }
  }
  const horiz = g.dir === "LR" || g.dir === "RL";
  const size = g.nodes.map((n) => {
    const lines = wrapLabel(n.label);
    const w = Math.max(...lines.map((l) => l.length)) * charW + 28;
    let W = Math.max(64, w), H = nodeH + (lines.length - 1) * 16;
    if (n.shape === "diamond") { W = W * 1.35 + 10; H = H * 1.45; }
    if (n.shape === "circle") { W = H = Math.max(W, H); }
    return { w: W, h: H, lines };
  });
  // place layers
  const along = [], across = ids.map(() => 0);
  let cursor = 20;
  for (const l of layers) {
    const thick = Math.max(...l.map((u) => horiz ? size[u].w : size[u].h));
    for (const u of l) along[u] = cursor + thick / 2;
    cursor += thick + (horiz ? gapX + 30 : gapY);
  }
  const breadth = layers.map((l) => l.reduce((a, u) => a + (horiz ? size[u].h : size[u].w), 0) + (l.length - 1) * (horiz ? gapY / 2 : gapX));
  const maxB = Math.max(...breadth, 0);
  layers.forEach((l, li) => {
    let c = 20 + (maxB - breadth[li]) / 2;
    for (const u of l) { const s = horiz ? size[u].h : size[u].w; across[u] = c + s / 2; c += s + (horiz ? gapY / 2 : gapX); }
  });
  const flipAlong = g.dir === "BT" || g.dir === "RL";
  const total = cursor - (horiz ? gapX + 30 : gapY) + 20;
  const nodes = g.nodes.map((n, i) => {
    let a = along[i];
    if (flipAlong) a = total - a;
    return { ...n, ...size[i], x: horiz ? a : across[i], y: horiz ? across[i] : a };
  });
  const W = horiz ? total : maxB + 40, H = horiz ? maxB + 40 : total;
  return { nodes, edges: g.edges, width: Math.max(W, 80), height: Math.max(H, 60), dir: g.dir };
}
function wrapLabel(s) {
  const words = String(s).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > 22 && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur || !lines.length) lines.push(cur);
  return lines.slice(0, 4);
}
// Point where the line from the node centre towards (tx, ty) leaves its shape.
function boundary(n, tx, ty) {
  const dx = tx - n.x, dy = ty - n.y;
  if (!dx && !dy) return [n.x, n.y];
  if (n.shape === "circle") { const r = n.w / 2, d = Math.hypot(dx, dy); return [n.x + dx / d * r, n.y + dy / d * r]; }
  if (n.shape === "diamond") { const t = 1 / (Math.abs(dx) / (n.w / 2) + Math.abs(dy) / (n.h / 2)); return [n.x + dx * t, n.y + dy * t]; }
  const t = Math.min((n.w / 2) / Math.abs(dx || 1e-9), (n.h / 2) / Math.abs(dy || 1e-9));
  return [n.x + dx * t, n.y + dy * t];
}

// renderFlow(text) → SVG markup string (uses currentColor + CSS classes so it follows the theme).
export function renderFlow(text) {
  const g = parseFlow(text);
  if (!g.nodes.length) return `<p class="diagram-error">Empty diagram. Start with “graph TD” and lines like “A[Start] --> B[End]”.</p>`;
  if (g.nodes.length > 300) return `<p class="diagram-error">Diagram too large (max 300 boxes).</p>`;
  const L = layoutFlow(g);
  const byId = new Map(L.nodes.map((n) => [n.id, n]));
  let edges = "", labels = "", shapes = "";
  for (const e of L.edges) {
    const a = byId.get(e.from), b = byId.get(e.to);
    if (!a || !b) continue;
    let d, mx, my;
    if (a === b) {
      const x = a.x + a.w / 2, y = a.y;
      d = `M${x} ${y - 8} C${x + 40} ${y - 30} ${x + 40} ${y + 30} ${x} ${y + 8}`; mx = x + 34; my = y;
    } else {
      const [x1, y1] = boundary(a, b.x, b.y), [x2, y2] = boundary(b, a.x, a.y);
      d = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`; mx = (x1 + x2) / 2; my = (y1 + y2) / 2;
    }
    edges += `<path class="fl-edge fl-${e.style}" d="${d}"${e.arrow ? ' marker-end="url(#fl-arrow)"' : ""}/>`;
    if (e.label) {
      const w = e.label.length * 6.6 + 10;
      labels += `<g class="fl-elabel"><rect x="${(mx - w / 2).toFixed(1)}" y="${(my - 10).toFixed(1)}" width="${w.toFixed(1)}" height="20" rx="4"/><text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}">${esc(e.label)}</text></g>`;
    }
  }
  for (const n of L.nodes) {
    const x = n.x - n.w / 2, y = n.y - n.h / 2;
    let s;
    switch (n.shape) {
      case "diamond": s = `<polygon points="${n.x},${y} ${x + n.w},${n.y} ${n.x},${y + n.h} ${x},${n.y}"/>`; break;
      case "circle": s = `<circle cx="${n.x}" cy="${n.y}" r="${n.w / 2}"/>`; break;
      case "round": s = `<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${n.h / 2}"/>`; break;
      case "para": s = `<polygon points="${x + 10},${y} ${x + n.w},${y} ${x + n.w - 10},${y + n.h} ${x},${y + n.h}"/>`; break;
      case "db": s = `<path d="M${x} ${y + 6} a${n.w / 2} 6 0 0 0 ${n.w} 0 a${n.w / 2} 6 0 0 0 ${-n.w} 0 v${n.h - 12} a${n.w / 2} 6 0 0 0 ${n.w} 0 v${-(n.h - 12)}"/>`; break;
      case "flag": s = `<polygon points="${x},${y} ${x + n.w},${y} ${x + n.w},${y + n.h} ${x},${y + n.h} ${x + 12},${n.y}"/>`; break;
      default: s = `<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="6"/>`;
    }
    const lh = 16, top = n.y - ((n.lines.length - 1) * lh) / 2 + 4;
    const txt = n.lines.map((l, i) => `<tspan x="${n.x}" y="${(top + i * lh).toFixed(1)}">${esc(l)}</tspan>`).join("");
    shapes += `<g class="fl-node fl-${n.shape}">${s}<text>${txt}</text></g>`;
  }
  const W = Math.ceil(L.width), H = Math.ceil(L.height);
  return `<svg class="flow" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Flowchart with ${L.nodes.length} boxes" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><marker id="fl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="fl-head"/></marker></defs>` +
    edges + shapes + labels + `</svg>`;
}
