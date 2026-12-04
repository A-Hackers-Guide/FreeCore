// Fleet Hunt — hidden-fleet guessing game. Pure logic + computer shooter. No DOM.
// Cells are indices 0..99 (idx = y * 10 + x). A ship is { id, x, y, dir } (dir 0 = across, 1 = down).
// A board is { ships: [ship], shots: number[100] } where shots[i] = 0 untouched, 1 miss, 2 hit.
export const N = 10;
export const SHIPS = [
  { id: "corsair", name: "Corsair", len: 5 },
  { id: "tidecutter", name: "Tidecutter", len: 4 },
  { id: "kestrel", name: "Kestrel", len: 3 },
  { id: "lantern", name: "Lantern", len: 3 },
  { id: "skiff", name: "Skiff", len: 2 },
];
export const LEN = Object.fromEntries(SHIPS.map((s) => [s.id, s.len]));
export const NAME = Object.fromEntries(SHIPS.map((s) => [s.id, s.name]));

export function cells(ship) {
  const len = LEN[ship.id] ?? ship.len, out = [];
  for (let k = 0; k < len; k++) {
    const x = ship.x + (ship.dir ? 0 : k), y = ship.y + (ship.dir ? k : 0);
    out.push(x < 0 || x >= N || y < 0 || y >= N ? -1 : y * N + x);
  }
  return out;
}
export const inBounds = (ship) => cells(ship).every((c) => c >= 0);
// Can `ship` sit on the board alongside `ships` (ignoring any ship with the same id)?
export function canPlace(ships, ship) {
  if (!inBounds(ship)) return false;
  const used = new Set();
  for (const s of ships) if (s.id !== ship.id) for (const c of cells(s)) used.add(c);
  return cells(ship).every((c) => !used.has(c));
}
export function validFleet(ships) {
  if (ships.length !== SHIPS.length) return false;
  if (new Set(ships.map((s) => s.id)).size !== SHIPS.length || !ships.every((s) => LEN[s.id])) return false;
  const used = new Set();
  for (const s of ships) for (const c of cells(s)) { if (c < 0 || used.has(c)) return false; used.add(c); }
  return true;
}
export function randomFleet(rng = Math.random) {
  for (;;) {
    const ships = [];
    let ok = true;
    for (const def of SHIPS) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const dir = rng() < 0.5 ? 0 : 1;
        const s = { id: def.id, x: Math.floor(rng() * (dir ? N : N - def.len + 1)), y: Math.floor(rng() * (dir ? N - def.len + 1 : N)), dir };
        if (canPlace(ships, s)) { ships.push(s); placed = true; }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
}
export const newBoard = (ships) => ({ ships: ships.map((s) => ({ ...s })), shots: Array(N * N).fill(0) });
export const shipAt = (board, idx) => board.ships.find((s) => cells(s).includes(idx)) || null;
export const isSunk = (board, ship) => cells(ship).every((c) => board.shots[c] === 2);
export const shipsLeft = (board) => board.ships.filter((s) => !isSunk(board, s)).length;
export const allSunk = (board) => shipsLeft(board) === 0;

// Fire at idx. → { result: "miss" | "hit" | "sunk" | "repeat" | "invalid", ship?, won? }. Mutates board.
export function fire(board, idx) {
  if (!(idx >= 0 && idx < N * N) || idx !== Math.floor(idx)) return { result: "invalid" };
  if (board.shots[idx]) return { result: "repeat" };
  const s = shipAt(board, idx);
  if (!s) { board.shots[idx] = 1; return { result: "miss" }; }
  board.shots[idx] = 2;
  if (isSunk(board, s)) return { result: "sunk", ship: s, won: allSunk(board) };
  return { result: "hit", ship: s };
}
// What the shooter knows about a board: 0 unknown, 1 miss, 2 hit (ship afloat), 3 part of a sunk ship.
export function view(board) {
  const v = board.shots.slice();
  for (const s of board.ships) if (isSunk(board, s)) for (const c of cells(s)) v[c] = 3;
  return v;
}
// Lengths of ships still afloat (what the shooter is told when a ship sinks).
export const remainingLens = (board) => board.ships.filter((s) => !isSunk(board, s)).map((s) => LEN[s.id]);
export const shotCount = (board) => board.shots.reduce((n, v) => n + (v ? 1 : 0), 0);

/* ------------------------------------------------------------------ computer */
const nb = (i) => { const x = i % N, y = (i / N) | 0, o = []; if (x > 0) o.push(i - 1); if (x < N - 1) o.push(i + 1); if (y > 0) o.push(i - N); if (y < N - 1) o.push(i + N); return o; };
const pickMax = (scores, cand, rng) => {
  let best = -Infinity, list = [];
  for (const i of cand) { const s = scores[i]; if (s > best) { best = s; list = [i]; } else if (s === best) list.push(i); }
  return list[Math.floor(rng() * list.length)];
};
// Cells next to unsunk hits, preferring continuations of a line of hits.
function targetCells(v) {
  const hits = [];
  for (let i = 0; i < N * N; i++) if (v[i] === 2) hits.push(i);
  if (!hits.length) return null;
  const line = [], adj = [];
  for (const h of hits) {
    const x = h % N, y = (h / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = x - dx, py = y - dy; // the opposite neighbour is also a hit → extend the line
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue;
      const n = ny * N + nx;
      if (v[n] !== 0) continue;
      if (px >= 0 && px < N && py >= 0 && py < N && v[py * N + px] === 2) line.push(n); else adj.push(n);
    }
  }
  return line.length ? line : adj.length ? adj : null;
}
// Probability density: count how many placements of the remaining ships cover each unknown cell.
export function density(v, lens) {
  const score = Array(N * N).fill(0);
  for (const len of lens) for (let dir = 0; dir < 2; dir++) for (let y = 0; y < (dir ? N - len + 1 : N); y++) for (let x = 0; x < (dir ? N : N - len + 1); x++) {
    let ok = true, hits = 0;
    const cs = [];
    for (let k = 0; k < len; k++) {
      const c = (y + (dir ? k : 0)) * N + x + (dir ? 0 : k);
      const s = v[c];
      if (s === 1 || s === 3) { ok = false; break; }
      if (s === 2) hits++;
      cs.push(c);
    }
    if (!ok) continue;
    const w = hits ? 40 * hits * hits : 1; // placements through known hits are far more likely
    for (const c of cs) if (v[c] === 0) score[c] += w;
  }
  return score;
}
// Pick the next shot. v = view of the target board (cells marked 4 are already chosen this salvo).
// diff 0 easy (random, sometimes follows hits), 1 normal (hunt with parity + target), 2 hard (density).
export function aiShot(v, lens, diff = 1, rng = Math.random) {
  const unknown = [];
  for (let i = 0; i < N * N; i++) if (v[i] === 0) unknown.push(i);
  if (!unknown.length) return -1;
  const vv = v.map((c) => (c === 4 ? 0 : c)); // pending salvo shots count as unknown for placements
  if (diff <= 0) {
    const t = targetCells(v);
    if (t && rng() < 0.4) return t[Math.floor(rng() * t.length)];
    return unknown[Math.floor(rng() * unknown.length)];
  }
  if (diff === 1) {
    const t = targetCells(v);
    if (t) return t[Math.floor(rng() * t.length)];
    const minLen = lens.length ? Math.min(...lens) : 2;
    const par = unknown.filter((i) => ((i % N) + ((i / N) | 0)) % minLen === 0);
    const pool = par.length ? par : unknown;
    return pool[Math.floor(rng() * pool.length)];
  }
  const sc = density(vv, lens.length ? lens : [2]);
  // pending cells (4) are never chosen; break ties toward checkerboard cells in hunt mode
  const anyHit = v.some((c) => c === 2);
  const minLen = lens.length ? Math.min(...lens) : 2;
  if (!anyHit) for (const i of unknown) if (((i % N) + ((i / N) | 0)) % minLen === 0) sc[i] += 0.5;
  return pickMax(sc, unknown, rng);
}
// Several shots at once (salvo rule); never repeats a cell.
export function aiSalvo(board, n, diff, rng) {
  const v = view(board), lens = remainingLens(board), out = [];
  for (let k = 0; k < n; k++) { const s = aiShot(v, lens, diff, rng); if (s < 0) break; out.push(s); v[s] = 4; }
  return out;
}
