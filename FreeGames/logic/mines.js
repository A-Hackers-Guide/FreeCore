// Sapper (mine sweeping) logic. Pure: no DOM.
// Field: { w, h, n, mine: Uint8Array, near: Uint8Array }. Cell index = y * w + x.
export function neighbours(w, h, i) {
  const x = i % w, y = (i / w) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < w && yy < h) out.push(yy * w + xx);
  }
  return out;
}
function count(f) { for (let i = 0; i < f.w * f.h; i++) f.near[i] = neighbours(f.w, f.h, i).reduce((a, j) => a + f.mine[j], 0); }

// Seeded field. Also returns `start`: a cell with no neighbouring mines (a good first click).
export function makeField(w, h, n, rng) {
  const f = { w, h, n, mine: new Uint8Array(w * h), near: new Uint8Array(w * h) };
  const cells = [...Array(w * h).keys()];
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (let k = 0; k < n; k++) f.mine[cells[k]] = 1;
  count(f);
  const zeros = [];
  for (let i = 0; i < w * h; i++) if (!f.mine[i] && !f.near[i]) zeros.push(i);
  f.start = zeros.length ? zeros[Math.floor(rng() * zeros.length)] : cells[n];
  return f;
}
// First click is always safe: move any mine in or around `i` to the first free far cell.
export function makeSafe(f, i) {
  const zone = new Set([i, ...neighbours(f.w, f.h, i)]);
  let moved = false;
  for (const z of zone) {
    if (!f.mine[z]) continue;
    for (let j = 0; j < f.w * f.h; j++) if (!f.mine[j] && !zone.has(j)) { f.mine[j] = 1; f.mine[z] = 0; moved = true; break; }
  }
  if (moved) count(f);
  return moved;
}
// state: Uint8Array (0 hidden, 1 open, 2 flag). Returns { opened: [indices], boom: index|-1 }.
export function reveal(f, state, i) {
  if (state[i] !== 0) return { opened: [], boom: -1 };
  if (f.mine[i]) { state[i] = 1; return { opened: [i], boom: i }; }
  const opened = [], stack = [i];
  state[i] = 1;
  while (stack.length) {
    const c = stack.pop();
    opened.push(c);
    if (f.near[c]) continue;
    for (const j of neighbours(f.w, f.h, c)) if (state[j] === 0 && !f.mine[j]) { state[j] = 1; stack.push(j); }
  }
  return { opened, boom: -1 };
}
// Open all unflagged neighbours of an open number whose flags match it.
export function chord(f, state, i) {
  if (state[i] !== 1 || !f.near[i]) return { opened: [], boom: -1 };
  const nb = neighbours(f.w, f.h, i);
  if (nb.filter((j) => state[j] === 2).length !== f.near[i]) return { opened: [], boom: -1 };
  const opened = []; let boom = -1;
  for (const j of nb) if (state[j] === 0) { const r = reveal(f, state, j); opened.push(...r.opened); if (r.boom >= 0) boom = r.boom; }
  return { opened, boom };
}
export const isWon = (f, state) => { for (let i = 0; i < f.w * f.h; i++) if (!f.mine[i] && state[i] !== 1) return false; return true; };
