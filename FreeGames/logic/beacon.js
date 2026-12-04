// Beacon Hall (light-placement logic) — pure rules, generator, solver and hints. No DOM.
// Grid n×n, index r*n+c. Cell values: FLOOR (-1) open floor, WALL (5) plain wall, 0..4 numbered wall
// (exactly that many lamps on the floor squares directly beside it, up/down/left/right).
// A lamp lights its own square and every floor square in a straight line until a wall. Goal: every
// floor square lit, no lamp lit by another lamp, every number satisfied. Puzzles have one answer.
export const FLOOR = -1, WALL = 5;
export const SIZES = [7, 9, 11];
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const isWall = (v) => v !== FLOOR;

export function neighbours(n, i) {
  const r = (i / n) | 0, c = i % n, out = [];
  for (const [dr, dc] of DIRS) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc); }
  return out;
}
// Floor squares a lamp on i would light (i included).
export function sightOf(grid, n, i) {
  const out = [i], r0 = (i / n) | 0, c0 = i % n;
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && r < n && c >= 0 && c < n && grid[r * n + c] === FLOOR) { out.push(r * n + c); r += dr; c += dc; }
  }
  return out;
}
function sights(grid, n) { const s = []; for (let i = 0; i < n * n; i++) s.push(grid[i] === FLOOR ? sightOf(grid, n, i) : []); return s; }

// Player view: lit squares, lamps that see each other, wall counts. lamps: Set or array of indexes.
export function check(p, lamps) {
  const { n, grid } = p, set = lamps instanceof Set ? lamps : new Set(lamps);
  const lit = new Uint8Array(n * n), clash = new Set(), walls = new Map();
  for (const i of set) for (const j of sightOf(grid, n, i)) { lit[j]++; if (j !== i && set.has(j)) { clash.add(i); clash.add(j); } }
  let dark = 0;
  for (let i = 0; i < n * n; i++) if (grid[i] === FLOOR && !lit[i]) dark++;
  let wallsOk = true;
  for (let i = 0; i < n * n; i++) {
    const v = grid[i];
    if (v < 0 || v > 4) continue;
    const have = neighbours(n, i).filter((j) => set.has(j)).length;
    walls.set(i, { need: v, have });
    if (have !== v) wallsOk = false;
  }
  return { lit, clash, walls, dark, solved: dark === 0 && clash.size === 0 && wallsOk };
}

// Count solutions (stops at `limit`). → { count, solution (first found), aborted }
export function solve(p, { limit = 2, maxNodes = 200000 } = {}) {
  const { n, grid } = p, N = n * n, see = sights(grid, n);
  const lamp = new Uint8Array(N), lit = new Uint8Array(N), ban = new Uint8Array(N);
  const nums = [];
  for (let i = 0; i < N; i++) if (grid[i] >= 0 && grid[i] <= 4) nums.push(i);
  const adjNums = Array.from({ length: N }, () => []);
  for (const w of nums) for (const j of neighbours(n, w)) adjNums[j].push(w);
  const numNb = nums.map((w) => neighbours(n, w).filter((j) => grid[j] === FLOOR));
  let count = 0, first = null, nodes = 0, aborted = false;
  const canLamp = (i) => grid[i] === FLOOR && !lamp[i] && !lit[i] && !ban[i] && adjNums[i].every((w) => neighbours(n, w).filter((j) => lamp[j]).length < grid[w]);
  function numsOk() {
    for (let k = 0; k < nums.length; k++) {
      const w = nums[k]; let have = 0, room = 0;
      for (const j of numNb[k]) { if (lamp[j]) have++; else if (canLamp(j)) room++; }
      if (have > grid[w] || have + room < grid[w]) return false;
    }
    return true;
  }
  function place(i, d) { lamp[i] = 1; for (const j of see[i]) lit[j] += d; }
  function unplace(i) { lamp[i] = 0; for (const j of see[i]) lit[j]--; }
  function rec() {
    if (aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!numsOk()) return;
    // a numbered wall that needs all of its remaining room is forced
    for (let k = 0; k < nums.length; k++) {
      const w = nums[k]; let have = 0; const room = [];
      for (const j of numNb[k]) { if (lamp[j]) have++; else if (canLamp(j)) room.push(j); }
      if (have < grid[w] && have + room.length === grid[w]) {
        const placed = [];
        for (const j of room) { if (!canLamp(j)) { for (const q of placed) unplace(q); return; } place(j, 1); placed.push(j); }
        rec();
        for (const q of placed) unplace(q);
        return;
      }
    }
    // darkest corner first: the unlit square with the fewest places a lamp could light it from
    let best = -1, bestOpts = null;
    for (let i = 0; i < N; i++) {
      if (grid[i] !== FLOOR || lit[i]) continue;
      const opts = see[i].filter(canLamp);
      if (!opts.length) return;
      if (!bestOpts || opts.length < bestOpts.length) { best = i; bestOpts = opts; if (opts.length === 1) break; }
    }
    if (best < 0) {
      for (let k = 0; k < nums.length; k++) if (numNb[k].filter((j) => lamp[j]).length !== grid[nums[k]]) return;
      count++;
      if (!first) first = [...lamp.keys()].filter((i) => lamp[i]);
      return;
    }
    const banned = [];
    for (const s of bestOpts) {
      if (!canLamp(s)) continue;
      place(s, 1); rec(); unplace(s);
      if (count >= limit || aborted) break;
      ban[s] = 1; banned.push(s); // every answer with a lamp on s has been counted
    }
    for (const s of banned) ban[s] = 0;
  }
  rec();
  return { count, solution: first, aborted };
}

// → { n, grid, sol } with exactly one answer. Deterministic for a given rng.
export function generate(rng, n = 7) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const N = n * n, grid = new Array(N).fill(FLOOR);
    // walls with rotational symmetry (the classic look), about a fifth of the hall
    const target = Math.round(N * (0.17 + rng() * 0.06));
    let walls = 0;
    for (let tries = 0; walls < target && tries < N * 4; tries++) {
      const i = Math.floor(rng() * N), j = N - 1 - i;
      if (grid[i] !== FLOOR) continue;
      grid[i] = WALL; grid[j] = WALL; walls += i === j ? 1 : 2;
    }
    // lamps: light the hall greedily from random dark squares
    const lamps = new Set(), lit = new Uint8Array(N);
    const order = [...Array(N).keys()].filter((i) => grid[i] === FLOOR);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (const i of order) {
      if (lit[i]) continue;
      const opts = sightOf(grid, n, i).filter((j) => !lit[j]);
      const s = opts[Math.floor(rng() * opts.length)];
      lamps.add(s);
      for (const q of sightOf(grid, n, s)) lit[q] = 1;
    }
    // number every wall, then take numbers away while the answer stays unique
    const full = grid.slice();
    for (let i = 0; i < N; i++) if (full[i] === WALL) full[i] = neighbours(n, i).filter((j) => lamps.has(j)).length;
    const p = { n, grid: full };
    const first = solve(p, { limit: 2 });
    if (first.count !== 1 || first.aborted) continue;
    const wallList = [...Array(N).keys()].filter((i) => full[i] !== FLOOR);
    for (let i = wallList.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [wallList[i], wallList[j]] = [wallList[j], wallList[i]]; }
    for (const w of wallList) {
      const keep = full[w];
      full[w] = WALL;
      const r = solve(p, { limit: 2 });
      if (r.count !== 1 || r.aborted) full[w] = keep;
    }
    const sol = solve(p, { limit: 1 }).solution;
    return { n, grid: full, sol: sol.slice().sort((a, b) => a - b) };
  }
  throw new Error("beacon: could not generate a puzzle");
}

// Hint for the player's lamps: a wrong lamp first, then a square that must hold a lamp.
// → { i, kind: "wrong" | "lamp", text } or null when solved.
export function hint(p, lamps) {
  const set = lamps instanceof Set ? lamps : new Set(lamps), sol = new Set(p.sol);
  for (const i of set) if (!sol.has(i)) return { i, kind: "wrong", text: "This lamp isn't part of the answer." };
  const { n, grid } = p, st = check(p, set);
  // prefer a lamp the numbers force: a numbered wall whose free floor squares all need lamps
  for (let w = 0; w < n * n; w++) {
    const v = grid[w];
    if (v < 0 || v > 4) continue;
    const nb = neighbours(n, w).filter((j) => grid[j] === FLOOR && !st.lit[j]);
    const have = neighbours(n, w).filter((j) => set.has(j)).length;
    if (v - have > 0 && nb.length === v - have) { const i = nb.find((j) => sol.has(j)); if (i != null) return { i, kind: "lamp", text: `The ${v} beside it needs a lamp on every free square.` }; }
  }
  // a dark square that only one square can still light
  for (let i = 0; i < n * n; i++) {
    if (grid[i] !== FLOOR || st.lit[i]) continue;
    const opts = sightOf(grid, n, i).filter((j) => !st.lit[j]);
    if (opts.length === 1 && sol.has(opts[0])) return { i: opts[0], kind: "lamp", text: "Only a lamp here can light the dark square it faces." };
  }
  const i = p.sol.find((j) => !set.has(j));
  return i == null ? null : { i, kind: "lamp", text: "A lamp belongs here." };
}

export function validPuzzle(p) {
  if (!p || !SIZES.concat([5]).includes(p.n) || !Array.isArray(p.grid) || p.grid.length !== p.n * p.n || !Array.isArray(p.sol)) return false;
  if (!p.grid.every((v) => v === FLOOR || v === WALL || (Number.isInteger(v) && v >= 0 && v <= 4))) return false;
  if (!p.sol.every((i) => Number.isInteger(i) && p.grid[i] === FLOOR)) return false;
  return check(p, p.sol).solved;
}

export const workerApi = { generate(seed, n) { let a = seed >>> 0; const rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return generate(rng, n); } };
