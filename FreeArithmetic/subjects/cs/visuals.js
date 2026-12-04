// FreeArithmetic CS custom visuals. Pure functions returning SVG strings.
// Colours come from CSS variables (light/dark themes) or bright fixed fills.
import { esc } from "./util.js";

const svg = (w, h, body, label = "diagram") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="max-width:100%;height:auto" role="img" aria-label="${esc(label)}" font-family="system-ui,sans-serif">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.anchor || "middle"}" dominant-baseline="central" font-size="${o.size || 14}" fill="${o.fill || "var(--text)"}"${o.bold ? ' font-weight="700"' : ""}>${esc(s)}</text>`;

/* ---------------------------------------------------------------- cs-grid
   { w, h, walls:[[c,r]], robot:[c,r], goal:[c,r]|null, dir?: "N"|"E"|"S"|"W", coins?:[[c,r]] }
   Columns 1..w from the left, rows 1..h from the BOTTOM. */
function grid(v) {
  const w = v.w || 5, h = v.h || 5, S = 44, ox = 26, oy = 8;
  const W = ox + w * S + 8, H = oy + h * S + 26;
  const X = (c) => ox + (c - 1) * S, Y = (r) => oy + (h - r) * S;
  let b = `<rect x="${ox}" y="${oy}" width="${w * S}" height="${h * S}" fill="var(--panel)" stroke="var(--line)" stroke-width="2"/>`;
  for (let c = 1; c < w; c++) b += `<line x1="${ox + c * S}" y1="${oy}" x2="${ox + c * S}" y2="${oy + h * S}" stroke="var(--line)"/>`;
  for (let r = 1; r < h; r++) b += `<line x1="${ox}" y1="${oy + r * S}" x2="${ox + w * S}" y2="${oy + r * S}" stroke="var(--line)"/>`;
  for (let c = 1; c <= w; c++) b += T(X(c) + S / 2, oy + h * S + 13, c, { size: 12, fill: "var(--muted)" });
  for (let r = 1; r <= h; r++) b += T(ox - 12, Y(r) + S / 2, r, { size: 12, fill: "var(--muted)" });
  for (const [c, r] of v.walls || []) b += `<rect x="${X(c) + 2}" y="${Y(r) + 2}" width="${S - 4}" height="${S - 4}" rx="4" fill="#78716c"/><path d="M${X(c) + 2} ${Y(r) + S / 2}h${S - 4}M${X(c) + S / 2} ${Y(r) + 2}v${S / 2 - 2}" stroke="#a8a29e" stroke-width="2"/>`;
  if (v.goal) {
    const cx = X(v.goal[0]) + S / 2, cy = Y(v.goal[1]) + S / 2, R = 15, r2 = 6.5;
    let pts = "";
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r2 : R; pts += `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)} `; }
    b += `<polygon points="${pts.trim()}" fill="#facc15" stroke="#a16207" stroke-width="1.5"/>`;
  }
  if (v.robot) {
    const x = X(v.robot[0]) + S / 2, y = Y(v.robot[1]) + S / 2;
    b += `<g><rect x="${x - 13}" y="${y - 11}" width="26" height="22" rx="5" fill="#0ea5e9" stroke="#075985" stroke-width="1.5"/><circle cx="${x - 5}" cy="${y - 2}" r="3" fill="#fff"/><circle cx="${x + 5}" cy="${y - 2}" r="3" fill="#fff"/><line x1="${x}" y1="${y - 11}" x2="${x}" y2="${y - 17}" stroke="#075985" stroke-width="2"/><circle cx="${x}" cy="${y - 18}" r="2.5" fill="#f43f5e"/></g>`;
    if (v.dir) {
      const d = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[v.dir];
      const tx = x + d[0] * 19, ty = y + d[1] * 19;
      b += `<path d="M${x + d[0] * 12} ${y + d[1] * 12}L${tx} ${ty}" stroke="#f43f5e" stroke-width="3"/><circle cx="${tx}" cy="${ty}" r="3.5" fill="#f43f5e"/>`;
    }
  }
  return svg(W, H, b, "robot grid");
}

/* --------------------------------------------------------------- cs-gates
   { circuit: node, inputs: { A: 1, B: 0 }, showValues?: bool }
   node = { g: "AND"|"OR"|"NOT"|"XOR"|"NAND"|"NOR", in: [node, ...] } | { v: "A" } */
function gates(v) {
  const root = v.circuit;
  const depth = (n) => (n.v ? 0 : 1 + Math.max(...n.in.map(depth)));
  const D = depth(root);
  let leaves = 0;
  const pos = new Map();
  (function lay(n, d) {
    if (n.v) { pos.set(n, { x: 0, y: leaves++ }); return; }
    n.in.forEach((c) => lay(c, d + 1));
    const ys = n.in.map((c) => pos.get(c).y);
    pos.set(n, { x: 0, y: ys.reduce((a, b) => a + b, 0) / ys.length, d });
  })(root, 0);
  const colW = 110, rowH = 52, W = 60 + (D + 1) * colW + 40, H = Math.max(80, leaves * rowH + 20);
  const P = (n) => { const p = pos.get(n); const lvl = n.v ? 0 : D - (p.d || 0); return { x: 30 + lvl * colW, y: 20 + p.y * rowH + 10 }; };
  let b = "";
  (function draw(n) {
    const p = P(n);
    if (n.v) {
      b += `<rect x="${p.x - 22}" y="${p.y - 14}" width="44" height="28" rx="6" fill="var(--panel)" stroke="var(--line)" stroke-width="1.5"/>` +
        T(p.x, p.y, v.showValues === false || !v.inputs ? n.v : `${n.v}=${v.inputs[n.v]}`, { size: 13, bold: true });
      return;
    }
    for (const c of n.in) {
      const q = P(c), sx = q.x + 22, mx = (sx + p.x - 30) / 2;
      b += `<path d="M${sx} ${q.y}H${mx}V${p.y + (n.in.length > 1 ? (c === n.in[0] ? -7 : 7) : 0)}H${p.x - 30}" fill="none" stroke="var(--muted)" stroke-width="2"/>`;
      draw(c);
    }
    const col = { AND: "#38bdf8", OR: "#4ade80", NOT: "#f472b6", XOR: "#a78bfa", NAND: "#fb923c", NOR: "#facc15" }[n.g] || "#94a3b8";
    b += `<rect x="${p.x - 30}" y="${p.y - 17}" width="60" height="34" rx="${n.g === "NOT" ? 17 : 8}" fill="${col}" stroke="#334155" stroke-width="1.5"/>` + T(p.x, p.y, n.g, { size: 12, bold: true, fill: "#0f172a" });
  })(root);
  const rp = P(root);
  b += `<path d="M${rp.x + 30} ${rp.y}h28" stroke="var(--muted)" stroke-width="2"/>` + T(rp.x + 66, rp.y, "?", { size: 16, bold: true, fill: "var(--accent)" });
  return svg(W, H, b, "logic gate circuit");
}

/* ---------------------------------------------------------------- cs-tree
   { nodes: [{ id, label, x, depth }], edges: [[from, to]] }   x = in-order column */
function tree(v) {
  const nodes = v.nodes || [], cols = Math.max(1, ...nodes.map((n) => n.x + 1)), depth = Math.max(0, ...nodes.map((n) => n.depth));
  const W = Math.max(160, cols * 46 + 20), H = (depth + 1) * 64 + 10;
  const at = (n) => ({ x: 20 + n.x * 46 + 13, y: 30 + n.depth * 64 });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let b = "";
  for (const [f, t] of v.edges || []) { const a = at(byId.get(f)), c = at(byId.get(t)); b += `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="var(--muted)" stroke-width="2"/>`; }
  for (const n of nodes) { const p = at(n); b += `<circle cx="${p.x}" cy="${p.y}" r="18" fill="var(--panel)" stroke="var(--accent)" stroke-width="2.5"/>` + T(p.x, p.y, n.label, { size: 14, bold: true }); }
  return svg(W, H, b, "tree");
}

/* --------------------------------------------------------------- cs-graph
   { nodes: ["A","B",...], edges: [["A","B", w?], ...], directed?: bool, highlight?: ["A"] } */
function graph(v) {
  const N = v.nodes.length, R = N <= 4 ? 80 : N <= 6 ? 100 : 120, cx = R + 34, cy = R + 30;
  const P = {};
  v.nodes.forEach((n, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / N; P[n] = [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  let b = v.directed ? `<defs><marker id="csArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>` : "";
  for (const [f, t, w] of v.edges) {
    const [x1, y1] = P[f], [x2, y2] = P[t], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const sx = x1 + (dx / len) * 19, sy = y1 + (dy / len) * 19, ex = x2 - (dx / len) * 21, ey = y2 - (dy / len) * 21;
    b += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="var(--muted)" stroke-width="2"${v.directed ? ' marker-end="url(#csArr)"' : ""}/>`;
    if (w !== undefined && w !== null) {
      const mx = (x1 + x2) / 2 - (dy / len) * 11, my = (y1 + y2) / 2 + (dx / len) * 11;
      b += `<rect x="${(mx - 11).toFixed(1)}" y="${(my - 9).toFixed(1)}" width="22" height="18" rx="4" fill="var(--panel)" stroke="var(--line)"/>` + T(mx.toFixed(1), my.toFixed(1), w, { size: 12, bold: true, fill: "var(--accent)" });
    }
  }
  const hl = new Set(v.highlight || []);
  for (const n of v.nodes) { const [x, y] = P[n]; b += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="18" fill="${hl.has(n) ? "#facc15" : "var(--panel)"}" stroke="var(--accent)" stroke-width="2.5"/>` + T(x.toFixed(1), y.toFixed(1), n, { size: 15, bold: true, fill: hl.has(n) ? "#0f172a" : "var(--text)" }); }
  return svg(2 * cx, 2 * cy - 2, b, "graph");
}

/* -------------------------------------------------------------- cs-pixels
   { rows: ["0110", "1001"], palette?: { "0": "#fff", "1": "#111" }, labels?: bool } */
function pixels(v) {
  const rows = v.rows || [], h = rows.length, w = Math.max(...rows.map((r) => r.length)), S = w > 12 ? 20 : 30, ox = v.labels ? 28 : 6;
  const pal = v.palette || { 0: "#f8fafc", 1: "#1e293b" };
  let b = "";
  rows.forEach((row, r) => {
    if (v.labels) b += T(14, 6 + r * S + S / 2, r + 1, { size: 12, fill: "var(--muted)" });
    for (let c = 0; c < row.length; c++) b += `<rect x="${ox + c * S}" y="${6 + r * S}" width="${S}" height="${S}" fill="${pal[row[c]] || "#94a3b8"}" stroke="var(--line)"/>`;
  });
  return svg(ox + w * S + 6, h * S + 12, b, "pixel grid");
}

/* ----------------------------------------------------------- cs-automaton
   { states: ["q0","q1"], start: "q0", accept: ["q1"], delta: { q0: { a: "q1", b: "q0" }, ... } } */
function automaton(v) {
  const N = v.states.length, R = N <= 2 ? 90 : N === 3 ? 95 : 110;
  const cx = R + 60, cy = N <= 2 ? 90 : R + 50;
  const P = {};
  v.states.forEach((s, i) => {
    if (N <= 2) P[s] = [cx - R + i * 2 * R, cy];
    else { const a = Math.PI + (2 * Math.PI * i) / N; P[s] = [cx + R * Math.cos(a), cy + R * Math.sin(a)]; }
  });
  const lab = {};
  for (const s of v.states) for (const [sym, t] of Object.entries(v.delta[s] || {})) { const k = s + ">" + t; (lab[k] = lab[k] || []).push(sym); }
  let b = `<defs><marker id="csAut" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--text)"/></marker></defs>`;
  for (const [k, syms] of Object.entries(lab)) {
    const [f, t] = k.split(">"), text = syms.join(",");
    const [x1, y1] = P[f], [x2, y2] = P[t];
    if (f === t) {
      const ang = Math.atan2(y1 - cy, x1 - cx) || -Math.PI / 2, ux = N <= 2 ? 0 : Math.cos(ang), uy = N <= 2 ? -1 : Math.sin(ang);
      const bx = x1 + ux * 22, by = y1 + uy * 22, px = -uy, py = ux;
      b += `<path d="M${(bx + px * 8).toFixed(1)} ${(by + py * 8).toFixed(1)}C${(bx + ux * 38 + px * 22).toFixed(1)} ${(by + uy * 38 + py * 22).toFixed(1)} ${(bx + ux * 38 - px * 22).toFixed(1)} ${(by + uy * 38 - py * 22).toFixed(1)} ${(bx - px * 8).toFixed(1)} ${(by - py * 8).toFixed(1)}" fill="none" stroke="var(--text)" stroke-width="1.6" marker-end="url(#csAut)"/>`;
      b += T((x1 + ux * 66).toFixed(1), (y1 + uy * 66).toFixed(1), text, { size: 13, bold: true, fill: "var(--accent)" });
      continue;
    }
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    const both = lab[t + ">" + f] ? 16 : 0;
    const sx = x1 + (dx / len) * 24 + nx * both * 0.5, sy = y1 + (dy / len) * 24 + ny * both * 0.5;
    const ex = x2 - (dx / len) * 26 + nx * both * 0.5, ey = y2 - (dy / len) * 26 + ny * both * 0.5;
    const mx = (x1 + x2) / 2 + nx * (both * 1.8), my = (y1 + y2) / 2 + ny * (both * 1.8);
    b += `<path d="M${sx.toFixed(1)} ${sy.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="var(--text)" stroke-width="1.6" marker-end="url(#csAut)"/>`;
    b += T((mx + nx * 10).toFixed(1), (my + ny * 10).toFixed(1), text, { size: 13, bold: true, fill: "var(--accent)" });
  }
  const acc = new Set(v.accept);
  for (const s of v.states) {
    const [x, y] = P[s];
    b += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
    if (acc.has(s)) b += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="none" stroke="var(--text)" stroke-width="1.5"/>`;
    b += T(x.toFixed(1), y.toFixed(1), s, { size: 13, bold: true });
    if (s === v.start) b += `<path d="M${(x - 52).toFixed(1)} ${y.toFixed(1)}H${(x - 25).toFixed(1)}" stroke="var(--text)" stroke-width="2" marker-end="url(#csAut)"/>` + T((x - 50).toFixed(1), (y - 11).toFixed(1), "start", { size: 10, fill: "var(--muted)", anchor: "start" });
  }
  return svg(2 * cx, N <= 2 ? 180 : 2 * cy, b, "state diagram");
}

export const VISUALS = { "cs-grid": grid, "cs-gates": gates, "cs-tree": tree, "cs-graph": graph, "cs-pixels": pixels, "cs-automaton": automaton };
