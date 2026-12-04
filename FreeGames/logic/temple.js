// Tile Temple — layouts, free-tile rules and solvable deals. Pure.
// Positions are in half-tile units: a tile covers x..x+2, y..y+2 on layer z.
export const KINDS = 35; // 3 suits × 9 + 8 glyphs, four copies each = 140 tiles
const rect = (x0, y0, cols, rows, z) => { const out = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push({ x: x0 + i * 2, y: y0 + j * 2, z }); return out; };
export const LAYOUTS = [
  { name: "Shrine", pos: [...rect(0, 0, 8, 4, 0), ...rect(2, 1, 6, 3, 1), ...rect(4, 2, 4, 2, 2), ...rect(6, 3, 2, 1, 3), { x: -2, y: 3, z: 0 }, { x: 16, y: 3, z: 0 }] },
  { name: "Pagoda", pos: [...rect(0, 0, 12, 6, 0), ...rect(3, 1, 9, 5, 1), ...rect(6, 3, 6, 3, 2), { x: 11, y: 5, z: 3 }, { x: -2, y: 5, z: 0 }, { x: 24, y: 5, z: 0 }] },
  { name: "Tower", pos: [...rect(0, 0, 8, 6, 0), ...rect(1, 1, 7, 5, 1), ...rect(2, 2, 6, 4, 2), ...rect(3, 3, 5, 3, 3), ...rect(4, 4, 4, 2, 4), ...rect(5, 5, 3, 1, 5), { x: 7, y: 5, z: 6 }] },
];
const overlap = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
// Is position i free among the present set (array of position indices)?
export function isFree(pos, i, present) {
  const t = pos[i];
  let left = false, right = false;
  for (const j of present) {
    if (j === i) continue;
    const u = pos[j];
    if (u.z > t.z && overlap(u, t)) return false;
    if (u.z === t.z && Math.abs(u.y - t.y) < 2) { if (u.x === t.x - 2) left = true; else if (u.x === t.x + 2) right = true; }
  }
  return !left || !right;
}
export const freeList = (pos, present) => present.filter((i) => isFree(pos, i, present));
// Deal kinds onto the present positions so the game can be won: simulate play, removing
// random free pairs and labelling each pair with the next kind. kinds: array of kind ids
// (pairs, i.e. each kind appears an even number of times). → { kindAt: Map(pos -> kind), order: [[a,b],...] }
export function deal(pos, present, kinds, rng) {
  const pairs = [];
  const counts = {};
  kinds.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  for (const k in counts) for (let c = 0; c < counts[k] / 2; c++) pairs.push(+k);
  for (let attempt = 0; attempt < 400; attempt++) {
    const left = present.slice(), kindAt = new Map(), order = [];
    const ps = pairs.slice();
    for (let i = ps.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ps[i], ps[j]] = [ps[j], ps[i]]; }
    let ok = true;
    while (left.length) {
      const free = freeList(pos, left);
      if (free.length < 2) { ok = false; break; }
      // prefer high tiles so stacks don't end up holding pairs on top of each other
      free.sort((a, b) => pos[b].z - pos[a].z + (rng() - 0.5) * 2.5);
      const a = free[0], b = free[1 + Math.floor(rng() * (free.length - 1))];
      const k = ps.pop();
      kindAt.set(a, k); kindAt.set(b, k); order.push([a, b]);
      left.splice(left.indexOf(a), 1); left.splice(left.indexOf(b), 1);
    }
    if (ok) return { kindAt, order };
  }
  return null;
}
// Portrait screens get the layout turned on its side (x and y swapped).
export const layoutPos = (i, portrait = false) => (portrait ? LAYOUTS[i].pos.map((p) => ({ x: p.y, y: p.x, z: p.z })) : LAYOUTS[i].pos);
export function newDeal(layoutIndex, rng, pos = LAYOUTS[layoutIndex].pos) {
  const pairPool = [];
  for (let k = 0; k < KINDS; k++) pairPool.push(k, k);
  for (let i = pairPool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pairPool[i], pairPool[j]] = [pairPool[j], pairPool[i]]; }
  const kinds = pairPool.slice(0, pos.length / 2).flatMap((k) => [k, k]);
  const present = pos.map((_, i) => i);
  return { pos, ...deal(pos, present, kinds, rng) };
}
// A matching pair of free tiles, or null. tiles: Map(posIndex -> kind)
export function findPair(pos, tiles) {
  const present = [...tiles.keys()];
  const byKind = {};
  for (const i of freeList(pos, present)) { const k = tiles.get(i); (byKind[k] = byKind[k] || []).push(i); if (byKind[k].length === 2) return byKind[k]; }
  return null;
}
