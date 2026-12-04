// Hexfuse — pure rules. A flat-top hexagonal board (axial coords q, r) where every
// tile slides in one of six directions. Equal gems fuse into the next rank; a prism
// fuses with any gem (or shatters a cracked tile); cracked tiles are frozen in place
// until two fusions happen next to them.
import { mulberry32 } from "../lib/rng.js";

// Directions for flat-top hexes, in the order of the keys Q W E / A S D.
export const DIRS = [
  { id: "nw", key: "q", dq: -1, dr: 0, ang: -150 },
  { id: "n", key: "w", dq: 0, dr: -1, ang: -90 },
  { id: "ne", key: "e", dq: 1, dr: -1, ang: -30 },
  { id: "sw", key: "a", dq: -1, dr: 1, ang: 150 },
  { id: "s", key: "s", dq: 0, dr: 1, ang: 90 },
  { id: "se", key: "d", dq: 1, dr: 0, ang: 30 },
];
export const DIR_INDEX = Object.fromEntries(DIRS.map((d, i) => [d.id, i]));
// Clockwise ring order starting at north (used by the remote's aim arrow).
export const RING = ["n", "ne", "se", "s", "sw", "nw"];

export const CRACK_HITS = 2;

// All cells of a hex board of the given radius, plus a lookup "q,r" → index.
export function makeBoard(radius) {
  const cells = [];
  for (let r = -radius; r <= radius; r++) for (let q = -radius; q <= radius; q++) {
    if (Math.abs(q + r) <= radius) cells.push({ q, r });
  }
  const index = new Map(cells.map((c, i) => [c.q + "," + c.r, i]));
  const at = (q, r) => { const i = index.get(q + "," + r); return i === undefined ? -1 : i; };
  const nbrs = cells.map((c) => DIRS.map((d) => at(c.q + d.dq, c.r + d.dr)).filter((i) => i >= 0));
  return { radius, cells, at, nbrs, size: cells.length };
}

// Snap a swipe angle (degrees, screen space: 0 = right, 90 = down) to a direction id.
export function dirFromAngle(deg) {
  let best = null, bd = 1e9;
  for (const d of DIRS) {
    const diff = Math.abs((((deg - d.ang) % 360) + 540) % 360 - 180);
    if (diff < bd) { bd = diff; best = d.id; }
  }
  return best;
}

// Tiles: { id, k: "g" (gem) | "p" (prism) | "c" (cracked), v: rank (gems / cracked), h: hits left (cracked) }
export const gem = (v, id = 0) => ({ id, k: "g", v });
export const prism = (id = 0) => ({ id, k: "p", v: 0 });
export const cracked = (v, id = 0, h = CRACK_HITS) => ({ id, k: "c", v, h });

// Can tile `a` (moving) fuse into tile `b` (resting)? Returns the resulting rank or 0.
export function fuseResult(a, b) {
  if (!a || !b) return 0;
  if (a.k === "c") return 0; // cracked tiles never move
  if (b.k === "c") return a.k === "p" ? b.v + 1 : 0; // only a prism breaks into a cracked tile
  if (a.k === "p" && b.k === "p") return 2;
  if (a.k === "p") return b.v + 1;
  if (b.k === "p") return a.v + 1;
  return a.v === b.v ? a.v + 1 : 0;
}

export const points = (rank) => rank * rank * 5;

// Slide every tile on `tiles` (array, one entry per cell, null = empty) in direction `dirId`.
// Returns { tiles, moved, moves: [{id, from, to}], fusions: [{at, v, ids, prism}], freed: [cell], score }.
// Pure: the input array is not modified.
export function slide(board, tiles, dirId) {
  const d = DIRS[DIR_INDEX[dirId]];
  const out = tiles.map((t) => (t ? { ...t } : null));
  const merged = new Set();
  const moves = [], fusions = [];
  let score = 0;
  // Order cells from the leading edge backwards: larger projection on the direction first.
  const order = board.cells.map((c, i) => i).sort((a, b) => projOn(board.cells[b], d) - projOn(board.cells[a], d));
  for (const i of order) {
    const t = out[i];
    if (!t || t.k === "c") continue;
    let cur = i;
    for (;;) {
      const c = board.cells[cur];
      const nx = board.at(c.q + d.dq, c.r + d.dr);
      if (nx < 0) break;
      const o = out[nx];
      if (!o) { out[nx] = out[cur]; out[cur] = null; cur = nx; continue; }
      if (!merged.has(nx)) {
        const v = fuseResult(t, o);
        if (v) {
          const wasPrism = t.k === "p" || o.k === "p";
          const brokeCrack = o.k === "c";
          out[nx] = { id: o.id, k: "g", v };
          out[cur] = null;
          merged.add(nx);
          fusions.push({ at: nx, v, ids: [t.id, o.id], prism: wasPrism, crack: brokeCrack });
          score += points(v) + (brokeCrack ? 25 : 0);
          moves.push({ id: t.id, from: i, to: nx, fused: true });
          cur = -1;
        }
      }
      break;
    }
    if (cur >= 0 && cur !== i) moves.push({ id: t.id, from: i, to: cur, fused: false });
  }
  // Each fusion chips the cracked tiles around it; at zero hits they become normal gems.
  const freed = [];
  for (const f of fusions) {
    for (const n of board.nbrs[f.at]) {
      const o = out[n];
      if (o && o.k === "c" && !merged.has(n)) {
        o.h -= 1;
        if (o.h <= 0) { out[n] = { id: o.id, k: "g", v: o.v }; freed.push(n); score += 25; }
      }
    }
  }
  const moved = moves.length > 0;
  return { tiles: out, moved, moves, fusions, freed, score };
}
function projOn(c, d) {
  // cube coords projection: use dot product in 2D layout space so ordering is exact
  const x = 1.5 * c.q, y = Math.sqrt(3) * (c.r + c.q / 2);
  const dx = 1.5 * d.dq, dy = Math.sqrt(3) * (d.dr + d.dq / 2);
  return x * dx + y * dy;
}

export function canMove(board, tiles) {
  return DIRS.some((d) => slide(board, tiles, d.id).moved);
}

export const maxRank = (tiles) => tiles.reduce((m, t) => (t && t.k !== "p" ? Math.max(m, t.v) : m), 0);

// Spawning. `rng` is a mulberry32 instance (state is saved so the sequence is exact).
// opts: { prisms: bool, prismRate: chance per spawn (default .06), cracks: bool, move: number }
export function spawn(board, tiles, rng, nextId, opts = {}) {
  const empty = [];
  tiles.forEach((t, i) => { if (!t) empty.push(i); });
  if (!empty.length) return null;
  const cell = empty[rng.int(empty.length)];
  const roll = rng();
  const move = opts.move || 0;
  const hasPrism = tiles.some((t) => t && t.k === "p");
  const nCracks = tiles.filter((t) => t && t.k === "c").length;
  const top = maxRank(tiles);
  let tile;
  if (opts.prisms !== false && move >= 6 && !hasPrism && roll < (opts.prismRate ?? 0.06)) tile = prism(nextId);
  else if (opts.cracks && move >= 12 && nCracks < (board.radius >= 3 ? 3 : 2) && empty.length > 4 && roll > 0.94 && top >= 3) {
    tile = cracked(1 + rng.int(Math.max(1, top - 1)), nextId);
  } else tile = gem(rng() < 0.12 ? 2 : 1, nextId);
  const out = tiles.slice();
  out[cell] = tile;
  return { tiles: out, cell, tile };
}

// A fresh game state from a seed.
export function newGame(radius, seed, opts = {}) {
  const board = makeBoard(radius);
  const rng = mulberry32(seed >>> 0);
  let tiles = new Array(board.size).fill(null);
  let nextId = 1;
  for (let k = 0; k < 2; k++) { const s = spawn(board, tiles, rng, nextId++, { ...opts, move: 0 }); tiles = s.tiles; }
  return { radius, tiles, nextId, rng: rng.state(), score: 0, moves: 0, best: maxRank(tiles), cracksBroken: 0 };
}

// Apply a move to a state (pure). Returns { state, result, spawned } or null when nothing moves.
export function play(state, dirId, opts = {}) {
  const board = makeBoard(state.radius);
  const res = slide(board, state.tiles, dirId);
  if (!res.moved) return null;
  const rng = mulberry32(state.rng);
  let nextId = state.nextId;
  const sp = spawn(board, res.tiles, rng, nextId++, { ...opts, move: state.moves + 1 });
  const tiles = sp ? sp.tiles : res.tiles;
  const st = {
    ...state, tiles, nextId, rng: rng.state(),
    score: state.score + res.score, moves: state.moves + 1, best: Math.max(state.best, maxRank(tiles)),
    cracksBroken: (state.cracksBroken || 0) + res.freed.length + res.fusions.filter((f) => f.crack).length,
  };
  return { state: st, result: res, spawned: sp };
}
