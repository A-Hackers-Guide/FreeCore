// Graph model + force layout for the Graph screen, pure (tested in Node).
//
// buildGraph(notes, { titleOf, showTags, orphans, limit }) →
//   { nodes, edges: [[a, b]], total, tick(alpha) }
// node: { id, n (the note) | tag, label, x, y, vx, vy, deg, nb: [neighbour nodes] }
// `limit` keeps the most linked notes (then the most recently edited); 0 = all.

export const LIMITS = [[150, "150 notes"], [400, "400 notes"], [1000, "1,000 notes"], [3000, "3,000 notes"], [0, "All notes"]];
const CELL = 400, CUT2 = CELL * CELL;

export function buildGraph(notes, { titleOf = (n) => n.title || "", showTags = false, orphans = true, limit = 400 } = {}) {
  const byTitle = new Map();
  for (const n of notes) { const t = String(titleOf(n)).toLowerCase(); const o = byTitle.get(t); if (!o || n.updated > o.updated) byTitle.set(t, n); }
  // degree over the whole collection first, so the limit keeps the hubs
  const deg = new Map(), links = new Map();
  for (const n of notes) {
    const out = new Set();
    for (const l of n.links || []) { const b = byTitle.get(String(l).toLowerCase()); if (b && b.id !== n.id) out.add(b); }
    links.set(n.id, out);
    for (const b of out) { deg.set(n.id, (deg.get(n.id) || 0) + 1); deg.set(b.id, (deg.get(b.id) || 0) + 1); }
  }
  let pool = notes.filter((n) => orphans || deg.get(n.id) || (showTags && (n.tags || []).length));
  pool.sort((a, b) => (deg.get(b.id) || 0) - (deg.get(a.id) || 0) || (b.updated || 0) - (a.updated || 0));
  const total = pool.length;
  if (limit > 0 && pool.length > limit) pool = pool.slice(0, limit);
  const nodes = [], idx = new Map();
  const place = (i) => { const r = 30 * Math.sqrt(i + 1), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r]; }; // sunflower spiral
  for (const n of pool) {
    const [x, y] = place(nodes.length);
    const node = { id: n.id, n, label: String(titleOf(n)).slice(0, 32), x, y, vx: 0, vy: 0, deg: 0, nb: [] };
    idx.set(n.id, node); nodes.push(node);
  }
  const edges = [];
  const link = (a, b) => { edges.push([a, b]); a.deg++; b.deg++; a.nb.push(b); b.nb.push(a); };
  // A↔B links in both directions are one edge (they were drawn and counted twice).
  const seen = new Set();
  for (const a of nodes) for (const bn of links.get(a.id) || []) {
    const b = idx.get(bn.id); if (!b || b === a) continue;
    const k = a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
    if (!seen.has(k)) { seen.add(k); link(a, b); }
  }
  if (showTags) {
    const count = new Map();
    for (const a of [...nodes]) for (const t of a.n.tags || []) count.set(t, (count.get(t) || 0) + 1);
    const keep = new Set([...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 120).map((x) => x[0]));
    const tagNodes = new Map();
    for (const a of [...nodes]) for (const t of a.n.tags || []) {
      if (!keep.has(t)) continue;
      let tn = tagNodes.get(t);
      if (!tn) { const [x, y] = place(nodes.length); tn = { id: "tag:" + t, tag: t, label: "#" + t, x, y, vx: 0, vy: 0, deg: 0, nb: [] }; tagNodes.set(t, tn); nodes.push(tn); }
      link(a, tn);
    }
  }
  // One step of the force layout: repulsion between nodes closer than CELL
  // (found through a spatial grid), springs along links, a pull to the centre.
  function tick(alpha = 1) {
    const grid = new Map();
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]; a.i = i;
      const k = Math.floor(a.x / CELL) + "," + Math.floor(a.y / CELL);
      let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(a);
    }
    for (const a of nodes) {
      const cx = Math.floor(a.x / CELL), cy = Math.floor(a.y / CELL);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const c = grid.get(gx + "," + gy);
        if (!c) continue;
        for (const b of c) {
          if (b.i <= a.i) continue;
          let dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy + 0.01;
          if (d2 > CUT2) continue;
          const f = 900 / d2;
          dx *= f; dy *= f; a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
        }
      }
    }
    for (const [a, b] of edges) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 70) * 0.01 * 0.05;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const a of nodes) {
      if (a.fixed) { a.vx = a.vy = 0; continue; }
      a.vx -= a.x * 0.002; a.vy -= a.y * 0.002;
      // cap the step so a crowded start can't fling nodes away
      const sp = Math.hypot(a.vx, a.vy); if (sp > 60) { a.vx *= 60 / sp; a.vy *= 60 / sp; }
      a.x += a.vx * alpha; a.y += a.vy * alpha; a.vx *= 0.6; a.vy *= 0.6;
    }
  }
  return { nodes, edges, total, tick };
}
