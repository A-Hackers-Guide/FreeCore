// Dockhand — warehouse crate-pushing rules and a push-optimal solver.
// Pure (no DOM): imported by the game, the tests and the offline level generator.
// Map characters: # wall, space floor, . goal, $ crate, * crate on goal, @ worker, + worker on goal,
// _ outside (void; drawn as water).
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const DCH = { up: "u", down: "d", left: "l", right: "r" };
export const CHD = { u: "up", d: "down", l: "left", r: "right" };

// Parse a level map (array of row strings) into a structure with cell indices.
export function parse(rows) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const wall = new Uint8Array(w * h), goal = new Uint8Array(w * h), floor = new Uint8Array(w * h);
  const boxes = [];
  let player = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] || "_", i = y * w + x;
    if (c === "#") wall[i] = 1;
    else if (c === "_") { /* void */ }
    else {
      floor[i] = 1;
      if (c === "." || c === "*" || c === "+") goal[i] = 1;
      if (c === "$" || c === "*") boxes.push(i);
      if (c === "@" || c === "+") player = i;
    }
  }
  // floor cells the worker can never reach are treated as void (keeps the drawing tidy)
  const lv = { w, h, wall, goal, floor, goals: [], boxes: boxes.sort((a, b) => a - b), player };
  for (let i = 0; i < w * h; i++) if (goal[i]) lv.goals.push(i);
  lv.live = liveCells(lv);
  return lv;
}

const step = (lv, i, d) => {
  const x = (i % lv.w) + d[0], y = ((i / lv.w) | 0) + d[1];
  return x < 0 || y < 0 || x >= lv.w || y >= lv.h ? -1 : y * lv.w + x;
};
export const neighbour = step;
export const isFloor = (lv, i) => i >= 0 && lv.floor[i] === 1;

// Cells from which a crate can still reach some goal (pull-reachability from the goals).
export function liveCells(lv) {
  const live = new Uint8Array(lv.w * lv.h), q = [];
  for (const g of lv.goals) { live[g] = 1; q.push(g); }
  while (q.length) {
    const c = q.pop();
    for (const d of Object.values(DIRS)) {
      const n1 = step(lv, c, d), n2 = n1 >= 0 ? step(lv, n1, d) : -1;
      if (isFloor(lv, n1) && isFloor(lv, n2) && !live[n1]) { live[n1] = 1; q.push(n1); }
    }
  }
  return live;
}

// Flood fill of cells the worker can walk to. Returns { seen (Uint8Array), min (canonical cell) }.
export function reach(lv, boxSet, from) {
  const seen = new Uint8Array(lv.w * lv.h), q = [from];
  seen[from] = 1;
  let min = from;
  while (q.length) {
    const c = q.pop();
    if (c < min) min = c;
    for (const d of DV) {
      const n = step(lv, c, d);
      if (n >= 0 && lv.floor[n] && !seen[n] && !boxSet.has(n)) { seen[n] = 1; q.push(n); }
    }
  }
  return { seen, min };
}
const DV = Object.values(DIRS);
const DN = Object.keys(DIRS);

// Shortest walk (without pushing) as a list of direction names, or null.
export function walkPath(lv, boxSet, from, to) {
  if (from === to) return [];
  if (!isFloor(lv, to) || boxSet.has(to)) return null;
  const prev = new Int32Array(lv.w * lv.h).fill(-1), pd = new Int8Array(lv.w * lv.h);
  prev[from] = from;
  const q = [from];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi];
    if (c === to) break;
    for (let k = 0; k < 4; k++) {
      const n = step(lv, c, DV[k]);
      if (n >= 0 && lv.floor[n] && prev[n] < 0 && !boxSet.has(n)) { prev[n] = c; pd[n] = k; q.push(n); }
    }
  }
  if (prev[to] < 0) return null;
  const path = [];
  for (let c = to; c !== from; c = prev[c]) path.push(DN[pd[c]]);
  return path.reverse();
}

// Try one move. Returns { player, boxes, pushed } (new arrays) or null if blocked.
export function tryMove(lv, player, boxes, dir) {
  const d = DIRS[dir];
  const n = step(lv, player, d);
  if (!isFloor(lv, n)) return null;
  const bi = boxes.indexOf(n);
  if (bi < 0) return { player: n, boxes, pushed: false };
  const n2 = step(lv, n, d);
  if (!isFloor(lv, n2) || boxes.includes(n2)) return null;
  const nb = boxes.slice(); nb[bi] = n2;
  return { player: n, boxes: nb, pushed: true, from: n, to: n2 };
}
export const solved = (lv, boxes) => boxes.every((b) => lv.goal[b] === 1);

// 2×2 freeze check around a freshly pushed crate: four cells all wall/crate with a crate off-goal.
function frozen(lv, boxSet, c) {
  const x = c % lv.w, y = (c / lv.w) | 0;
  for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    let blocked = true, offGoal = false;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const xx = x + ox + dx, yy = y + oy + dy;
      if (xx < 0 || yy < 0 || xx >= lv.w || yy >= lv.h) continue;
      const i = yy * lv.w + xx;
      if (boxSet.has(i)) { if (!lv.goal[i]) offGoal = true; }
      else if (lv.floor[i]) { blocked = false; break; }
    }
    if (blocked && offGoal) return true;
  }
  return false;
}
export function isDeadlocked(lv, boxes) {
  const set = new Set(boxes);
  return boxes.some((b) => !lv.goal[b] && (!lv.live[b] || frozen(lv, set, b)));
}

// Breadth-first search over pushes (worker position normalised to its reachable area), so the
// first solution found uses the fewest pushes. Returns { pushes, moves: "lrUD…" } or null.
// Lower-case letters are walking steps, upper-case letters are pushes.
export function solve(lv, { player = lv.player, boxes = lv.boxes, maxNodes = 2e6, timeMs = 0 } = {}) {
  const t0 = timeMs ? Date.now() : 0;
  const start = boxes.slice().sort((a, b) => a - b);
  if (solved(lv, start)) return { pushes: 0, moves: "" };
  if (isDeadlocked(lv, start)) return null;
  const keyOf = (bx, pmin) => bx.join(",") + ":" + pmin;
  const S = [{ boxes: start, player, parent: -1, from: -1, dir: -1 }];
  const seen = new Set([keyOf(start, reach(lv, new Set(start), player).min)]);
  for (let qi = 0; qi < S.length; qi++) {
    if (S.length > maxNodes) return null;
    if (timeMs && (qi & 255) === 0 && Date.now() - t0 > timeMs) return null;
    const s = S[qi], set = new Set(s.boxes), r = reach(lv, set, s.player);
    for (let bi = 0; bi < s.boxes.length; bi++) {
      const b = s.boxes[bi];
      for (let k = 0; k < 4; k++) {
        const d = DV[k], behind = step(lv, b, [-d[0], -d[1]]), to = step(lv, b, d);
        if (behind < 0 || !r.seen[behind] || !isFloor(lv, to) || set.has(to) || !lv.live[to]) continue;
        const nb = s.boxes.slice(); nb[bi] = to; nb.sort((a, c) => a - c);
        const nset = new Set(nb);
        if (!lv.goal[to] && frozen(lv, nset, to)) continue;
        const key = keyOf(nb, reach(lv, nset, b).min);
        if (seen.has(key)) continue;
        seen.add(key);
        S.push({ boxes: nb, player: b, parent: qi, from: b, dir: k });
        if (solved(lv, nb)) return { pushes: depth(S, S.length - 1), moves: rebuild(lv, S, S.length - 1, player, start) };
      }
    }
  }
  return null;
}
function depth(S, i) { let n = 0; while (S[i].parent >= 0) { n++; i = S[i].parent; } return n; }
function rebuild(lv, S, i, player, start) {
  const chain = [];
  while (S[i].parent >= 0) { chain.push(S[i]); i = S[i].parent; }
  chain.reverse();
  let p = player, boxes = start.slice(), out = "";
  for (const s of chain) {
    const d = DV[s.dir], behind = step(lv, s.from, [-d[0], -d[1]]);
    const walk = walkPath(lv, new Set(boxes), p, behind);
    out += walk.map((n) => DCH[n]).join("") + DCH[DN[s.dir]].toUpperCase();
    const to = step(lv, s.from, d);
    boxes = boxes.map((b) => (b === s.from ? to : b));
    p = s.from;
  }
  return out;
}

// Replays a move string; returns { player, boxes, pushes, moves, ok } (ok = every step was legal).
export function replay(lv, moves) {
  let player = lv.player, boxes = lv.boxes.slice(), pushes = 0, n = 0;
  for (const ch of moves) {
    const r = tryMove(lv, player, boxes, CHD[ch.toLowerCase()]);
    if (!r) return { player, boxes, pushes, moves: n, ok: false };
    player = r.player; boxes = r.boxes; n++; if (r.pushed) pushes++;
  }
  return { player, boxes, pushes, moves: n, ok: true };
}

// Stars for a finished level: 3 at or under the reference moves, 2 within 50 % more, else 1.
export const starsFor = (moves, par) => (moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1);

// Entry point for the shared worker (lib/worker.js): hints are solved off the main thread
// with a time budget, so a hard position never freezes the game.
export const workerApi = {
  solve(lv, opts) { return solve(lv, opts); },
};
