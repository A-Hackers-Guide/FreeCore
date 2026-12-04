// Piecework — pure jigsaw logic: grid choice, tab/blank edge generation with bezier
// curves, piece outlines, snapping, groups and completion. No DOM.
//
// Pieces store their CENTRE position (x, y) in board units where one unit = one piece
// width, measured from the board's top-left corner, plus rot (quarter turns) and g (group id).
// Home of piece (c, r) is ((c + .5), (r + .5) * ph / pw).

export const COUNTS = [12, 35, 70, 140];

// Pick cols × rows close to `count` with near-square pieces for an image of aspect w/h.
export function gridFor(count, aspect) {
  let best = null;
  for (let rows = 2; rows <= 20; rows++) for (let cols = 2; cols <= 24; cols++) {
    const n = cols * rows, pieceAspect = aspect * rows / cols;
    const err = Math.abs(n - count) / count * 3 + Math.abs(Math.log(pieceAspect));
    if (!best || err < best.err) best = { cols, rows, err };
  }
  return { cols: best.cols, rows: best.rows };
}

// Edge table. h[r][c] = edge between (c, r) and (c, r+1) (horizontal line), for r < rows-1.
// v[r][c] = edge between (c, r) and (c+1, r) (vertical line), for c < cols-1.
// Each edge: { s: +1 | -1, m (centre 0.42..0.58), w (width scale), h (height scale), j1, j2 (wobble) }.
// s = +1 means the bump points to +y (horizontal edge) / +x (vertical edge), i.e. into the
// lower / right piece: the upper / left piece has a TAB there and the other a BLANK.
export function makeEdges(rng, cols, rows) {
  const e = () => ({ s: rng() < 0.5 ? 1 : -1, m: 0.5 + (rng() - 0.5) * 0.16, w: 0.9 + rng() * 0.22, h: 0.9 + rng() * 0.2, j1: (rng() - 0.5) * 0.08, j2: (rng() - 0.5) * 0.08 });
  const h = [], v = [];
  for (let r = 0; r < rows - 1; r++) { h.push([]); for (let c = 0; c < cols; c++) h[r].push(e()); }
  for (let r = 0; r < rows; r++) { v.push([]); for (let c = 0; c < cols - 1; c++) v[r].push(e()); }
  return { cols, rows, h, v };
}

// Signs of a piece's four sides [top, right, bottom, left]: +1 tab (sticks out), -1 blank, 0 flat.
export function pieceSides(E, c, r) {
  return [
    r > 0 ? -E.h[r - 1][c].s : 0,
    c < E.cols - 1 ? E.v[r][c].s : 0,
    r < E.rows - 1 ? E.h[r][c].s : 0,
    c > 0 ? -E.v[r][c - 1].s : 0,
  ];
}

// Canonical edge shape in (u, n) space: u along the edge in [0, 1] of its length L,
// n sideways in units of `k` (= min(pw, ph)). Returns cubic segments [[c1, c2, end], ...]
// starting from (0, 0), with points [u, n] in absolute units (u * L, n * k).
const TEMPLATE = [
  [[0.2, 0], [0.4, 0.0], [0.40, 0.03]],
  [[0.42, 0.07], [0.3, 0.12], [0.36, 0.17]],
  [[0.4, 0.23], [0.45, 0.26], [0.5, 0.26]],
  [[0.55, 0.26], [0.6, 0.23], [0.64, 0.17]],
  [[0.7, 0.12], [0.58, 0.07], [0.6, 0.03]],
  [[0.6, 0.0], [0.8, 0], [1, 0]],
];
export function edgeCurve(edge, L, k) {
  if (!edge) return TEMPLATE.map((_, i) => [[(i + 1 / 3) * L / 6, 0], [(i + 2 / 3) * L / 6, 0], [(i + 1) * L / 6, 0]]);
  const tabW = k / L; // keep tab width proportional to the shorter side
  const mapU = (u, idx, pt) => {
    if ((idx === 0 && pt < 2) || (idx === 5 && pt > 0)) return u * L; // straight shoulders stay put
    return (edge.m + (u - 0.5) * tabW * edge.w) * L;
  };
  return TEMPLATE.map((seg, idx) => seg.map(([u, n], pt) => {
    let nn = n * edge.h * edge.s;
    if (idx === 0 && pt === 0) nn += edge.j1 * edge.s; // gentle shoulder wobble
    if (idx === 5 && pt === 1) nn += edge.j2 * edge.s;
    let uu = mapU(u, idx, pt);
    if (idx === 0 && pt === 1) uu = Math.min(uu, (edge.m - 0.1 * tabW) * L);
    if (idx === 5 && pt === 0) uu = Math.max(uu, (edge.m + 0.1 * tabW) * L);
    return [uu, nn * k];
  }));
}

// Full outline of piece (c, r) in piece-local pixels (origin = piece's top-left corner,
// size pw × ph), clockwise. Returns { start: [x, y], segs: [[c1, c2, end], ...] }.
export function pieceOutline(E, c, r, pw, ph) {
  const k = Math.min(pw, ph);
  const segs = [];
  const push = (curve, map, reverse) => {
    if (!reverse) { for (const s of curve) segs.push(s.map(map)); return; }
    // reverse a chain of cubics: walk backwards, swapping control points
    const pts = [[0, 0]];
    for (const s of curve) pts.push(s[2]);
    for (let i = curve.length - 1; i >= 0; i--) segs.push([curve[i][1], curve[i][0], pts[i]].map(map));
  };
  const hTop = r > 0 ? E.h[r - 1][c] : null, hBot = r < E.rows - 1 ? E.h[r][c] : null;
  const vL = c > 0 ? E.v[r][c - 1] : null, vR = c < E.cols - 1 ? E.v[r][c] : null;
  // top: canonical left→right, bump +n = +y (into this piece when s = +1)
  push(edgeCurve(hTop, pw, k), ([u, n]) => [u, n], false);
  // right: canonical top→bottom, bump +n = +x (outward)
  push(edgeCurve(vR, ph, k), ([u, n]) => [pw + n, u], false);
  // bottom: canonical left→right at y = ph, traversed right→left
  push(edgeCurve(hBot, pw, k), ([u, n]) => [u, ph + n], true);
  // left: canonical top→bottom at x = 0, traversed bottom→top
  push(edgeCurve(vL, ph, k), ([u, n]) => [n, u], true);
  return { start: [0, 0], segs };
}

// Sample a cubic chain into points (for tests / hit testing).
export function sampleOutline(o, steps = 8) {
  const pts = [o.start.slice()];
  let p0 = o.start;
  for (const [c1, c2, e] of o.segs) {
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, cc = 3 * (1 - t) * t * t, d = t ** 3;
      pts.push([a * p0[0] + b * c1[0] + cc * c2[0] + d * e[0], a * p0[1] + b * c1[1] + cc * c2[1] + d * e[1]]);
    }
    p0 = e;
  }
  return pts;
}

/* ------------------------------------------------------------- state */
// A new puzzle: pieces scattered by the caller-supplied `place(i)` → {x, y} (board units).
export function newPuzzle(rng, cols, rows, aspectPiece, place, rotate = false) {
  const E = makeEdges(rng, cols, rows);
  const pieces = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const p = place(i, c, r);
    pieces.push({ c, r, x: p.x, y: p.y, rot: rotate ? rng.int(4) : 0, g: i, placed: false });
  }
  return { cols, rows, ph: aspectPiece, E, pieces };
}
// ph = piece height in board units (piece width = 1).
export const home = (st, p) => ({ x: p.c + 0.5, y: (p.r + 0.5) * st.ph });
export const groupOf = (st, g) => st.pieces.filter((p) => p.g === g);

// Offset from piece a to its neighbour b (dc, dr grid steps) when both have rotation rot.
export function rotOffset(dc, dr, ph, rot) {
  let x = dc, y = dr * ph;
  for (let k = 0; k < ((rot % 4) + 4) % 4; k++) { const t = x; x = -y; y = t; } // 90° clockwise (screen coords)
  return { x, y };
}
export function moveGroup(st, g, dx, dy) { for (const p of st.pieces) if (p.g === g) { p.x += dx; p.y += dy; } }

// Rotate a group 90° clockwise around piece `pivot`'s centre.
export function rotateGroup(st, g, pivot) {
  const px = pivot.x, py = pivot.y;
  for (const p of st.pieces) if (p.g === g) {
    const dx = p.x - px, dy = p.y - py;
    p.x = px - dy; p.y = py + dx;
    p.rot = (p.rot + 1) % 4;
  }
}

function neighbours(st, p) {
  const out = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = p.c + dc, r = p.r + dr;
    if (c >= 0 && r >= 0 && c < st.cols && r < st.rows) out.push({ q: st.pieces[r * st.cols + c], dc, dr });
  }
  return out;
}

// After dropping group g: snap it to matching neighbours and/or its home on the board.
// tol in board units. Returns { joined: n groups merged, placed: bool }.
export function snap(st, g, tol = 0.3) {
  let joined = 0, placed = st.pieces.some((p) => p.g === g && p.placed);
  for (let guard = 0; guard < st.pieces.length; guard++) {
    let changed = false;
    for (const p of st.pieces) {
      if (p.g !== g) continue;
      for (const { q, dc, dr } of neighbours(st, p)) {
        if (q.g === g || q.rot !== p.rot) continue;
        const off = rotOffset(dc, dr, st.ph, p.rot);
        const sx = q.x - (p.x + off.x), sy = q.y - (p.y + off.y);
        if (Math.hypot(sx, sy) > tol) continue;
        const og = q.g, otherPlaced = q.placed;
        if (otherPlaced && !placed) { moveGroup(st, g, sx, sy); placed = true; }
        else if (!otherPlaced) moveGroup(st, og, -sx, -sy);
        for (const o of st.pieces) if (o.g === og) o.g = g;
        joined++; changed = true;
      }
    }
    if (!changed) break;
  }
  if (placed) for (const p of st.pieces) if (p.g === g) p.placed = true;
  // home snap: any piece within tol of its home (unrotated) pins the whole group to the board
  if (!placed) {
    for (const p of st.pieces) {
      if (p.g !== g || p.rot !== 0) continue;
      const h = home(st, p), sx = h.x - p.x, sy = h.y - p.y;
      if (Math.hypot(sx, sy) <= tol) {
        moveGroup(st, g, sx, sy);
        placed = true;
        for (const o of st.pieces) if (o.g === g) o.placed = true;
        // merge with already placed pieces so the board acts as one group
        const anyPlaced = st.pieces.find((o) => o.placed && o.g !== g);
        if (anyPlaced) { const pg = anyPlaced.g; for (const o of st.pieces) if (o.g === pg) o.g = g; }
        break;
      }
    }
  } else {
    for (const o of st.pieces) if (o.placed) o.g = g;
  }
  // a fully assembled (but loose) puzzle drops onto the board by itself
  if (!placed && st.pieces.every((p) => p.g === g) && st.pieces.every((p) => p.rot === 0)) {
    const p = st.pieces[0], h = home(st, p);
    moveGroup(st, g, h.x - p.x, h.y - p.y);
    for (const o of st.pieces) o.placed = true;
    placed = true;
  }
  return { joined, placed };
}

export const isComplete = (st) => st.pieces.every((p) => p.placed);
export const isEdge = (st, p) => p.c === 0 || p.r === 0 || p.c === st.cols - 1 || p.r === st.rows - 1;
export const placedCount = (st) => st.pieces.filter((p) => p.placed).length;
