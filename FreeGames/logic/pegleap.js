// Peg Leap — peg solitaire rules, boards and a solver. Pure: no DOM.
// A board is written as rows of characters: "o" = peg, "." = empty hole (the
// starting gap), " " = no hole. Square boards jump along rows and columns;
// "hex" boards (triangles, hexagons) are written in skewed rows where cell (r, c)
// sits at x = c - r/2, and jump along the three lines of a triangular grid.
import { SOLUTIONS } from "./pegleap-boards.js";

export const BOARDS = [
  { id: "tent", name: "Tent", rows: ["  .  ", "ooooo", "ooooo"], note: "Original · a quick warm-up" },
  { id: "wheel", name: "Wheel", rows: ["  o  ", "ooooo", "o . o", "ooooo", "  o  "], note: "Original" },
  { id: "tri", name: "Triangle", hex: true, rows: [".", "oo", "ooo", "oooo", "ooooo"], note: "15 holes, six ways to jump" },
  { id: "spool", name: "Spool", rows: [" ooo ", "ooooo", " .oo ", " ooo ", "ooooo"], note: "Original" },
  { id: "lozenge", name: "Lozenge", hex: true, rows: ["ooooo", "ooooo", "oo.oo", "ooooo"], note: "Original · slanted jumps" },
  { id: "castle", name: "Castle", rows: ["o o o", "ooooo", "oo.oo", "ooooo", "oo oo"], note: "Original" },
  { id: "tri21", name: "Tall Triangle", hex: true, rows: ["o", "oo", "ooo", "oo.o", "ooooo", "oooooo"], note: "21 holes" },
  { id: "heart", name: "Heart", rows: [" oo oo ", "ooo.ooo", "ooooooo", " ooooo ", "  ooo  ", "   o   "], note: "Original" },
  { id: "tower", name: "Twin Towers", rows: ["oo   oo", "oo   oo", "ooooooo", "ooo.ooo", "ooooooo", "  ooo  "], note: "Original" },
  { id: "cross", name: "Classic Cross", rows: ["  ooo  ", "  ooo  ", "ooooooo", "ooo.ooo", "ooooooo", "  ooo  ", "  ooo  "], note: "The 33-hole classic" },
  { id: "diamond", name: "Diamond", rows: ["    o    ", "   ooo   ", "  oo.oo  ", " ooooooo ", "ooooooooo", " ooooooo ", "  ooooo  ", "   ooo   ", "    o    "], note: "41 holes" },
  { id: "wide", name: "Wide Cross", rows: ["   ooo   ", "   ooo   ", "   ooo   ", "ooooooooo", "oooo.oooo", "ooooooooo", "   ooo   ", "   ooo   ", "   ooo   "], note: "45 holes, long arms" },
];

const ORTH = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const HEX = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]];

// → { def, holes: [{r, c, x, y}], at(r, c) → index | -1, moves: [[from, over, to]], start: [0/1 per hole], gaps: [start empty holes] }
const cache = new Map();
export function parse(def) {
  if (typeof def === "string") def = BOARDS.find((b) => b.id === def);
  if (cache.has(def.id)) return cache.get(def.id);
  const holes = [], idx = new Map(), start = [];
  def.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== "o" && ch !== ".") return;
    idx.set(r * 100 + c, holes.length);
    holes.push({ r, c, x: def.hex ? c - r / 2 : c, y: def.hex ? r * 0.8660254 : r });
    start.push(ch === "o" ? 1 : 0);
  }));
  const at = (r, c) => idx.get(r * 100 + c) ?? -1;
  const moves = [];
  holes.forEach((h, a) => {
    for (const [dr, dc] of def.hex ? HEX : ORTH) {
      const b = at(h.r + dr, h.c + dc), t = at(h.r + 2 * dr, h.c + 2 * dc);
      if (b >= 0 && t >= 0) moves.push([a, b, t]);
    }
  });
  const minX = Math.min(...holes.map((h) => h.x)), minY = Math.min(...holes.map((h) => h.y));
  for (const h of holes) { h.x -= minX; h.y -= minY; }
  const B = { def, id: def.id, holes, at, moves, start, gaps: start.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0),
    w: Math.max(...holes.map((h) => h.x)) + 1, h: Math.max(...holes.map((h) => h.y)) + 1, solution: SOLUTIONS[def.id] || null };
  // The "bullseye" hole: where the stored one-peg solution ends. That's the starting gap on most boards;
  // on boards where a one-peg finish in the gap is impossible (Lozenge, Heart) or unproven, it is a hole
  // known to be reachable, so the Bullseye badge is always earnable.
  const sol = B.solution;
  B.bull = sol && sol.length ? sol[sol.length - 1][1] : B.gaps.length === 1 ? B.gaps[0] : -1;
  cache.set(def.id, B);
  return B;
}

export const pegCount = (pegs) => pegs.reduce((a, v) => a + v, 0);
export const isLegal = (B, pegs, m) => !!(pegs[m[0]] && pegs[m[1]] && !pegs[m[2]]);
export const legalMoves = (B, pegs) => B.moves.filter((m) => isLegal(B, pegs, m));
export const movesFrom = (B, pegs, from) => B.moves.filter((m) => m[0] === from && isLegal(B, pegs, m));
// Find the move from → to, if it is a legal jump.
export const findMove = (B, pegs, from, to) => B.moves.find((m) => m[0] === from && m[2] === to && isLegal(B, pegs, m)) || null;
export function apply(pegs, m) { const p = pegs.slice(); p[m[0]] = 0; p[m[1]] = 0; p[m[2]] = 1; return p; }
export const isOver = (B, pegs) => !B.moves.some((m) => isLegal(B, pegs, m));
// Expand a stored solution ([from, to] pairs) into full moves.
export const expand = (B, sol) => sol.map(([a, t]) => B.moves.find((m) => m[0] === a && m[2] === t));

/* ----------------------------------------------------------------- solver */
// Depth-first search with a memo of dead positions, packed in two 32-bit words
// (boards up to 53 holes). Returns { moves, exhausted }: moves = full move list
// to one peg (on `target` if given, -1 = anywhere), or null.
export function solve(B, pegs, { budget = 300000, target = -1, rng = null } = {}) {
  const n = B.holes.length;
  if (n > 53) throw new Error("board too big");
  const bit = (i) => (i < 32 ? [1 << i, 0] : [0, 1 << (i - 32)]);
  const order = B.moves.map((_, k) => k);
  if (rng) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const M = order.map((k) => { const [a, b, t] = B.moves[k]; const A = bit(a), O = bit(b), T = bit(t); return [A[0] | O[0], A[1] | O[1], T[0], T[1], k]; });
  let lo = 0, hi = 0, cnt = 0;
  pegs.forEach((p, i) => { if (p) { const x = bit(i); lo |= x[0]; hi |= x[1]; cnt++; } });
  const [tl, th] = target >= 0 ? bit(target) : [0, 0];
  const dead = new Set(), path = [];
  let nodes = 0, exhausted = false;
  function dfs(lo, hi, cnt) {
    if (cnt === 1) return target < 0 || (lo & tl) !== 0 || (hi & th) !== 0;
    const key = hi * 4294967296 + (lo >>> 0);
    if (dead.has(key)) return false;
    if (++nodes > budget) { exhausted = true; return false; }
    for (let k = 0; k < M.length; k++) {
      const m = M[k];
      if ((lo & m[0]) === m[0] && (hi & m[1]) === m[1] && (lo & m[2]) === 0 && (hi & m[3]) === 0) {
        path.push(m[4]);
        if (dfs(lo ^ (m[0] | m[2]), hi ^ (m[1] | m[3]), cnt - 1)) return true;
        path.pop();
        if (exhausted) return false;
      }
    }
    dead.add(key);
    return false;
  }
  const ok = cnt > 0 && dfs(lo, hi, cnt);
  return { moves: ok ? path.map((k) => B.moves[k]) : null, exhausted };
}

// Hint: the next move of a one-peg finish, or null. Uses the stored solution when
// the position lies on it, else a bounded search.
export function hint(B, pegs, { budget = 120000 } = {}) {
  if (isOver(B, pegs)) return null;
  if (B.solution) {
    let p = B.start;
    const sol = expand(B, B.solution);
    for (let k = 0; k < sol.length; k++) {
      if (p.every((v, i) => v === pegs[i])) return sol[k];
      p = apply(p, sol[k]);
    }
  }
  const r = solve(B, pegs, { budget });
  return r.moves ? r.moves[0] : null;
}

export const newGame = (id) => { const B = parse(id); return { id: B.id, pegs: B.start.slice(), moves: 0 }; };
