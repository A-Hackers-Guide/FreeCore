// Loopline — loop-drawing logic. Pure (no DOM): topology, generator, solver, win check.
// Grid of n×n cells. Edges are indexed: horizontal edges first (r 0..n, c 0..n-1 → r*n+c),
// then vertical edges (r 0..n-1, c 0..n → HN + r*(n+1)+c). Vertices: r*(n+1)+c.
// Clues: Int8Array(n*n), -1 = no clue, else 0..3 (the number of the cell's sides on the loop).

const TOPO = new Map();
export function topo(n) {
  if (TOPO.has(n)) return TOPO.get(n);
  const HN = (n + 1) * n, E = HN * 2, V = (n + 1) * (n + 1);
  const ea = new Int32Array(E), eb = new Int32Array(E);
  const vertEdges = Array.from({ length: V }, () => []);
  const edgeCells = Array.from({ length: E }, () => []);
  const cellEdges = [];
  const vid = (r, c) => r * (n + 1) + c;
  for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) { const e = r * n + c; ea[e] = vid(r, c); eb[e] = vid(r, c + 1); }
  for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) { const e = HN + r * (n + 1) + c; ea[e] = vid(r, c); eb[e] = vid(r + 1, c); }
  for (let e = 0; e < E; e++) { vertEdges[ea[e]].push(e); vertEdges[eb[e]].push(e); }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const es = [hEdge(n, r, c), vEdge(n, r, c + 1), hEdge(n, r + 1, c), vEdge(n, r, c)]; // top right bottom left
    cellEdges.push(es);
    for (const e of es) edgeCells[e].push(r * n + c);
  }
  const t = { n, HN, E, V, ea, eb, vertEdges, edgeCells, cellEdges };
  TOPO.set(n, t);
  return t;
}
export const hEdge = (n, r, c) => r * n + c;
export const vEdge = (n, r, c) => (n + 1) * n + r * (n + 1) + c;
// Edge → {h: bool, r, c}
export function edgeRC(n, e) {
  const HN = (n + 1) * n;
  if (e < HN) return { h: true, r: Math.floor(e / n), c: e % n };
  const k = e - HN;
  return { h: false, r: Math.floor(k / (n + 1)), c: k % (n + 1) };
}

/* ------------------------------------------------------------ region → loop */
// Grow a random cell region whose boundary is one simple loop: region connected,
// outside connected (no holes) and no two cells touching only at a corner.
export function growRegion(rng, n, target) {
  const inR = new Uint8Array(n * n);
  const at = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? 0 : inR[r * n + c]);
  const s = rng.int(n * n);
  inR[s] = 1;
  let size = 1;
  const okCorners = (r, c) => {
    for (let vr = r; vr <= r + 1; vr++) for (let vc = c; vc <= c + 1; vc++) {
      const a = at(vr - 1, vc - 1), b = at(vr - 1, vc), d = at(vr, vc - 1), e = at(vr, vc);
      if (a === e && b === d && a !== b) return false;
    }
    return true;
  };
  const outsideConnected = () => {
    const seen = new Uint8Array(n * n), q = [];
    let outs = 0;
    for (let i = 0; i < n * n; i++) {
      if (inR[i]) continue;
      outs++;
      const r = (i / n) | 0, c = i % n;
      if (r === 0 || c === 0 || r === n - 1 || c === n - 1) { seen[i] = 1; q.push(i); }
    }
    let k = 0;
    while (k < q.length) {
      const i = q[k++], r = (i / n) | 0, c = i % n;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const j = rr * n + cc;
        if (!inR[j] && !seen[j]) { seen[j] = 1; q.push(j); }
      }
    }
    return q.length === outs;
  };
  let guard = 0;
  while (size < target && guard++ < n * n * 4) {
    const front = [];
    for (let i = 0; i < n * n; i++) {
      if (inR[i]) continue;
      const r = (i / n) | 0, c = i % n;
      const nb = at(r - 1, c) + at(r + 1, c) + at(r, c - 1) + at(r, c + 1);
      if (nb) front.push([i, nb]);
    }
    rng.shuffle(front);
    // Prefer cells with few region neighbours: wigglier loops.
    front.sort((a, b) => (rng() < 0.7 ? a[1] - b[1] : 0));
    let added = false;
    for (const [i] of front) {
      const r = (i / n) | 0, c = i % n;
      inR[i] = 1;
      if (okCorners(r, c) && outsideConnected()) { size++; added = true; break; }
      inR[i] = 0;
    }
    if (!added) break;
  }
  return inR;
}
export function regionEdges(n, inR) {
  const t = topo(n), lines = new Uint8Array(t.E);
  for (let e = 0; e < t.E; e++) {
    const cs = t.edgeCells[e];
    const a = cs[0] != null ? inR[cs[0]] : 0, b = cs[1] != null ? inR[cs[1]] : 0;
    lines[e] = a !== b ? 1 : 0;
  }
  return lines;
}
export function cluesFor(n, lines) {
  const t = topo(n), cl = new Int8Array(n * n);
  for (let i = 0; i < n * n; i++) cl[i] = t.cellEdges[i].reduce((s, e) => s + (lines[e] ? 1 : 0), 0);
  return cl;
}

/* ------------------------------------------------------------ win check */
// lines: array where truthy (=== 1) means a drawn line. Any single closed loop that matches every clue wins.
export function checkLoop(n, clues, lines) {
  const t = topo(n);
  const isL = (e) => lines[e] === 1 || lines[e] === true;
  let total = 0, first = -1;
  for (let e = 0; e < t.E; e++) if (isL(e)) { total++; if (first < 0) first = e; }
  if (!total) return { ok: false, reason: "empty" };
  for (let v = 0; v < t.V; v++) {
    let d = 0;
    for (const e of t.vertEdges[v]) if (isL(e)) d++;
    if (d !== 0 && d !== 2) return { ok: false, reason: d > 2 ? "branch" : "open" };
  }
  // walk the loop from the first edge
  let count = 0, prevE = -1, e = first, v = t.ea[first];
  const start = v;
  do {
    count++;
    const w = t.ea[e] === v ? t.eb[e] : t.ea[e];
    let nxt = -1;
    for (const f of t.vertEdges[w]) if (f !== e && isL(f)) { nxt = f; break; }
    prevE = e; e = nxt; v = w;
    if (e < 0) return { ok: false, reason: "open" };
  } while (v !== start && count <= total);
  void prevE;
  if (count !== total) return { ok: false, reason: "several" };
  for (let i = 0; i < n * n; i++) {
    if (clues[i] < 0) continue;
    let k = 0;
    for (const f of t.cellEdges[i]) if (isL(f)) k++;
    if (k !== clues[i]) return { ok: false, reason: "clue" };
  }
  return { ok: true };
}

/* ------------------------------------------------------------ solver */
// st: Int8Array(E): -1 unknown, 0 no line, 1 line. Returns false on contradiction.
function propagate(t, clues, st, queue) {
  const { V, vertEdges, cellEdges, edgeCells, ea, eb, n } = t;
  // Scratch queue + membership flags are reused between calls (cleared again on exit).
  const inQ = t.inQ || (t.inQ = new Uint8Array(V + n * n));
  const q = t.q || (t.q = []);
  q.length = 0;
  const r = propagateIn(t, clues, st, queue, inQ, q);
  for (let i = 0; i < q.length; i++) inQ[q[i]] = 0;
  q.length = 0;
  return r;
}
function propagateIn(t, clues, st, queue, inQ, q) {
  const { V, vertEdges, cellEdges, edgeCells, ea, eb, n } = t;
  const push = (k) => { if (!inQ[k]) { inQ[k] = 1; q.push(k); } };
  if (queue === "all") { for (let i = 0; i < V + n * n; i++) push(i); }
  else if (typeof queue === "number") { push(ea[queue]); push(eb[queue]); for (const c of edgeCells[queue]) push(V + c); }
  const set = (e, val) => {
    if (st[e] === val) return true;
    if (st[e] !== -1) return false;
    st[e] = val;
    push(ea[e]); push(eb[e]);
    for (const c of edgeCells[e]) push(V + c);
    return true;
  };
  for (;;) {
    let qi = 0;
    while (qi < q.length) {
      const k = q[qi++];
      inQ[k] = 0;
      if (qi > 4096) { q.splice(0, qi); qi = 0; }
      if (k < V) {
        const es = vertEdges[k];
        let L = 0, U = 0;
        for (const e of es) { if (st[e] === 1) L++; else if (st[e] === -1) U++; }
        if (L > 2 || (L === 1 && U === 0)) return false;
        if (L === 2 && U) { for (const e of es) if (st[e] === -1 && !set(e, 0)) return false; }
        else if (L === 1 && U === 1) { for (const e of es) if (st[e] === -1 && !set(e, 1)) return false; }
        else if (L === 0 && U === 1) { for (const e of es) if (st[e] === -1 && !set(e, 0)) return false; }
      } else {
        const c = k - V, need = clues[c];
        if (need < 0) continue;
        const es = cellEdges[c];
        let L = 0, U = 0;
        for (const e of es) { if (st[e] === 1) L++; else if (st[e] === -1) U++; }
        if (L > need || L + U < need) return false;
        if (U && L === need) { for (const e of es) if (st[e] === -1 && !set(e, 0)) return false; }
        else if (U && L + U === need) { for (const e of es) if (st[e] === -1 && !set(e, 1)) return false; }
      }
    }
    q.length = 0;
    // loop rule: no closed sub-loop while other lines exist
    const r = loopRule(t, st, set);
    if (r === false) return false;
    if (!q.length) return true;
  }
}
function loopRule(t, st, set) {
  const { V, vertEdges, ea, eb, E } = t;
  const deg = new Uint8Array(V);
  let total = 0;
  for (let e = 0; e < E; e++) if (st[e] === 1) { total++; deg[ea[e]]++; deg[eb[e]]++; }
  if (!total) return true;
  const seen = new Uint8Array(V);
  const other = (e, v) => (ea[e] === v ? eb[e] : ea[e]);
  const closers = [];
  for (let v = 0; v < V; v++) {
    if (deg[v] !== 1 || seen[v]) continue;
    // walk the path
    let cur = v, prev = -1, len = 0;
    seen[v] = 1;
    for (;;) {
      let nx = -1;
      for (const e of vertEdges[cur]) if (st[e] === 1 && e !== prev) { nx = e; break; }
      if (nx < 0) break;
      len++; prev = nx; cur = other(nx, cur); seen[cur] = 1;
      if (deg[cur] === 1) break;
    }
    const end = cur;
    // unknown edge joining the two ends closes a loop
    for (const e of vertEdges[v]) if (st[e] === -1 && other(e, v) === end) closers.push([e, len]);
  }
  // a closed cycle?
  for (let v = 0; v < V; v++) {
    if (deg[v] !== 2 || seen[v]) continue;
    let cur = v, prev = -1, len = 0;
    seen[v] = 1;
    for (;;) {
      let nx = -1;
      for (const e of vertEdges[cur]) if (st[e] === 1 && e !== prev) { nx = e; break; }
      if (nx < 0) break;
      len++; prev = nx; cur = other(nx, cur);
      if (cur === v) break;
      seen[cur] = 1;
    }
    if (cur === v) {
      if (len < total) return false;
      for (let e = 0; e < E; e++) if (st[e] === -1 && !set(e, 0)) return false;
      return true;
    }
  }
  for (const [e, len] of closers) if (len < total && st[e] === -1) { if (!set(e, 0)) return false; }
  return true;
}
// Count solutions (up to limit). Returns { count, solution (Uint8Array lines), nodes, aborted }.
// With `avoid` (a known solution's lines), only solutions different from it are counted and the
// search tries the other value first, so "is it unique?" = solve(..., { avoid: sol, limit: 1 }).count === 0.
export function solve(n, clues, { limit = 2, maxNodes = 30000, start, avoid = null } = {}) {
  const t = topo(n);
  const st = new Int8Array(t.E).fill(-1);
  if (start) for (let e = 0; e < t.E; e++) st[e] = start[e];
  let count = 0, solution = null, nodes = 0, aborted = false;
  const dfs = (s, first) => { // first: "all" or the edge just set
    if (count >= limit || aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!propagate(t, clues, s, first)) return;
    // choose a branch edge: extend a path end if possible
    let pick = -1;
    const deg = new Uint8Array(t.V);
    for (let e = 0; e < t.E; e++) if (s[e] === 1) { deg[t.ea[e]]++; deg[t.eb[e]]++; }
    for (let v = 0; v < t.V && pick < 0; v++) if (deg[v] === 1) for (const e of t.vertEdges[v]) if (s[e] === -1) { pick = e; break; }
    if (pick < 0) for (let e = 0; e < t.E; e++) if (s[e] === -1) { pick = e; break; }
    if (pick < 0) {
      const lines = Uint8Array.from(s, (x) => (x === 1 ? 1 : 0));
      if (avoid) { let same = true; for (let e = 0; e < lines.length; e++) if (lines[e] !== avoid[e]) { same = false; break; } if (same) return; }
      if (checkLoop(n, clues, lines).ok) { count++; if (!solution) solution = lines; }
      return;
    }
    for (const val of avoid ? (avoid[pick] ? [0, 1] : [1, 0]) : [1, 0]) {
      const c = Int8Array.from(s);
      c[pick] = val;
      dfs(c, pick);
      if (count >= limit || aborted) return;
    }
  };
  dfs(st, "all");
  return { count, solution, nodes, aborted };
}

/* ------------------------------------------------------------ generator */
export const SIZES = [5, 7, 10];
const KEEP = [0.55, 0.42, 0.34]; // stop removing clues below this share (easier small grids)

export function generate(rng, n, { keep } = {}) {
  const di = SIZES.indexOf(n);
  const minKeep = Math.ceil(n * n * (keep ?? KEEP[di < 0 ? 1 : di]));
  const maxNodes = n <= 5 ? 4000 : n <= 7 ? 5000 : 1500; // 10×10: a smaller budget keeps generation ~4× faster (a clue or two more)
  for (let attempt = 0; attempt < 30; attempt++) {
    const target = Math.round(n * n * (0.42 + rng() * 0.16));
    const region = growRegion(rng, n, target);
    let size = 0;
    for (const x of region) size += x;
    if (size < n * n * 0.3) continue;
    const sol = regionEdges(n, region);
    const clues = cluesFor(n, sol);
    { const r0 = solve(n, clues, { limit: 1, maxNodes, avoid: sol }); if (r0.count !== 0 || r0.aborted) continue; }
    const order = rng.shuffle([...Array(n * n).keys()]);
    let have = n * n;
    for (const c of order) {
      if (have <= minKeep) break;
      const saved = clues[c];
      clues[c] = -1;
      const r = solve(n, clues, { limit: 1, maxNodes, avoid: sol });
      if (r.count !== 0 || r.aborted) clues[c] = saved;
      else have--;
    }
    return { n, clues: Array.from(clues), sol: Array.from(sol) };
  }
  // fallback (practically unreachable): full clues of a simple ring
  const region = new Uint8Array(n * n);
  for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) region[r * n + c] = 1;
  const sol = regionEdges(n, region);
  return { n, clues: Array.from(cluesFor(n, sol)), sol: Array.from(sol) };
}
