// Word Hunt grid generator — pure. Places words in the allowed directions, fills the rest.
export const DIRS8 = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
export const DIRS_BY_LEVEL = [DIRS8.slice(0, 3), DIRS8.slice(0, 4), DIRS8];
const FILL = "EEEEEAAAARRRIIIOOOTTTNNNSSSLLCCUUDDPPMMHHGBFYWKVXZJQ";
export function generate(rng, size, wordList, dirs, count) {
  const grid = Array.from({ length: size }, () => Array(size).fill(""));
  const pool = rng.shuffle(wordList.filter((w) => w.length <= size)).slice(0, count + 6);
  pool.sort((a, b) => b.length - a.length);
  const placed = [];
  for (const word of pool) {
    if (placed.length >= count) break;
    let ok = false;
    for (let tries = 0; tries < 300 && !ok; tries++) {
      const [dx, dy] = dirs[Math.floor(rng() * dirs.length)];
      const x = Math.floor(rng() * size), y = Math.floor(rng() * size);
      const ex = x + dx * (word.length - 1), ey = y + dy * (word.length - 1);
      if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
      let fits = true;
      for (let i = 0; i < word.length; i++) { const c = grid[y + dy * i][x + dx * i]; if (c && c !== word[i]) { fits = false; break; } }
      if (!fits) continue;
      for (let i = 0; i < word.length; i++) grid[y + dy * i][x + dx * i] = word[i];
      placed.push({ word, x, y, dx, dy });
      ok = true;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!grid[y][x]) grid[y][x] = FILL[Math.floor(rng() * FILL.length)];
  return { grid, placed };
}
// Cells from (x0,y0) to (x1,y1) if they form a straight 8-direction line, else null.
export function lineCells(x0, y0, x1, y1) {
  const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (!(x0 === x1 || y0 === y1 || Math.abs(x1 - x0) === Math.abs(y1 - y0))) return null;
  return Array.from({ length: n + 1 }, (_, i) => [x0 + dx * i, y0 + dy * i]);
}
// Which placed word (if any, not yet found) matches the selected cells, either way round.
export function matchSelection(placed, cells, found = new Set()) {
  if (!cells || cells.length < 2) return null;
  const key = (cs) => cs.map(([x, y]) => x + "," + y).join(";");
  const k1 = key(cells), k2 = key(cells.slice().reverse());
  for (const p of placed) {
    if (found.has(p.word)) continue;
    const pc = Array.from({ length: p.word.length }, (_, i) => [p.x + p.dx * i, p.y + p.dy * i]);
    const k = key(pc);
    if (k === k1 || k === k2) return p;
  }
  return null;
}
