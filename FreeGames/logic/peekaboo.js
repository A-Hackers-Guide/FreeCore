// Peekaboo Patch — pure logic: seeded pop-up scheduler for 3×3 burrows, booping and scoring. No DOM.
// A burrow holds at most one critter at a time: { kind: "critter"|"gold"|"bee", type: 0..3, t0, up, booped }.
export const MODES = {
  gentle: { time: 0, up: [2.2, 3.2], gap: [0.8, 1.4], maxUp: 2, bee: 0, gold: 0.1, missBreaks: false },
  minute: { time: 60, up: [1.1, 1.7], gap: [0.45, 0.9], maxUp: 3, bee: 0.13, gold: 0.1, missBreaks: true },
  busy: { time: 60, up: [0.75, 1.2], gap: [0.22, 0.55], maxUp: 4, bee: 0.2, gold: 0.16, missBreaks: true },
};
export const HOLES = 9;
export const RISE = 0.18; // seconds to pop up / duck down
export const BOOPED_SHOW = 0.4; // a booped critter stays visible this long, then the burrow is free

// Number-pad layout: 7 8 9 is the top row.
export const NUMPAD = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
export const holeForKey = (k) => (NUMPAD[k] ?? -1);

export function newGame(mode = "minute") {
  const m = MODES[mode] ? mode : "minute";
  return { mode: m, t: 0, holes: Array(HOLES).fill(null), nextAt: 0.6, score: 0, combo: 0, bestCombo: 0, hits: 0, golds: 0, beesHit: 0, misses: 0, escaped: 0 };
}
const range = (rng, [a, b]) => a + rng() * (b - a);
export const activeCount = (st) => st.holes.filter((c) => c && !c.booped).length;
export const timeLeft = (st) => (MODES[st.mode].time ? Math.max(0, MODES[st.mode].time - st.t) : Infinity);
export const isOver = (st) => MODES[st.mode].time > 0 && st.t >= MODES[st.mode].time;

// Advance time; returns events [{ type: "spawn"|"hide"|"clear", hole, kind }].
export function tick(st, dt, rng) {
  const M = MODES[st.mode], ev = [];
  if (isOver(st)) return ev;
  st.t += dt;
  for (let i = 0; i < HOLES; i++) {
    const c = st.holes[i];
    if (!c) continue;
    if (c.booped) { if (st.t >= c.boopedAt + BOOPED_SHOW) { st.holes[i] = null; ev.push({ type: "clear", hole: i }); } }
    else if (st.t >= c.t0 + c.up) {
      st.holes[i] = null;
      ev.push({ type: "hide", hole: i, kind: c.kind });
      if (c.kind !== "bee") { st.escaped++; if (M.missBreaks) st.combo = 0; }
    }
  }
  // speed up a little as a timed game goes on
  const ramp = M.time ? 1 - 0.3 * Math.min(1, st.t / M.time) : 1;
  while (st.t >= st.nextAt && !isOver(st)) {
    const free = [];
    for (let i = 0; i < HOLES; i++) if (!st.holes[i]) free.push(i);
    if (activeCount(st) < M.maxUp && free.length) {
      const hole = free[Math.floor(rng() * free.length)];
      const r = rng();
      const kind = r < M.bee ? "bee" : r < M.bee + M.gold ? "gold" : "critter";
      const c = { kind, type: Math.floor(rng() * 4), t0: st.t, up: range(rng, M.up) * (kind === "gold" ? 0.8 : 1) * (0.85 + 0.15 * ramp), booped: false, boopedAt: 0 };
      st.holes[hole] = c;
      ev.push({ type: "spawn", hole, kind });
    }
    st.nextAt += range(rng, M.gap) * ramp;
  }
  return ev;
}

// Combo bonus: +1 for every 5 boops in a row.
export const comboBonus = (combo) => Math.floor(combo / 5);

// Boop a burrow. → { result: "hit"|"gold"|"bee"|"empty"|"late", points, combo }
export function boop(st, hole) {
  const M = MODES[st.mode];
  const c = st.holes[hole];
  if (hole < 0 || hole >= HOLES || !c) {
    st.misses++;
    if (M.missBreaks) st.combo = 0;
    return { result: "empty", points: 0, combo: st.combo };
  }
  if (c.booped) return { result: "late", points: 0, combo: st.combo };
  c.booped = true; c.boopedAt = st.t;
  if (c.kind === "bee") {
    st.beesHit++; st.combo = 0;
    const before = st.score;
    st.score = Math.max(0, st.score - 1);
    return { result: "bee", points: st.score - before, combo: 0 };
  }
  st.combo++; st.bestCombo = Math.max(st.bestCombo, st.combo); st.hits++;
  let points = (c.kind === "gold" ? 3 : 1) + comboBonus(st.combo);
  if (c.kind === "gold") st.golds++;
  st.score += points;
  return { result: c.kind === "gold" ? "gold" : "hit", points, combo: st.combo };
}

// 0..1 how far out of its burrow a critter is (for drawing).
export function popAmount(c, t) {
  if (!c) return 0;
  if (c.booped) return Math.max(0, 1 - (t - c.boopedAt) / BOOPED_SHOW);
  const a = (t - c.t0) / RISE, b = (c.t0 + c.up - t) / RISE;
  return Math.max(0, Math.min(1, a, b));
}
