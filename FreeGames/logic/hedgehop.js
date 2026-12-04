// Hedgehop (lane crossing) — pure rules: lanes, movement, collisions, scoring. No DOM.
// The field is COLS cells wide and ROWS rows tall. Row 0 holds the four hedge burrows (the goal).
// From the start (row 12) up: a stretch of brook with drifting logs, two farm lanes with carts and
// tractors, a grass verge, three more lanes, another verge, and a second stretch of brook below the hedge. The hedgehog's position is { row, x } where x is the
// centre of the hedgehog in cell units (column c has its centre at c + 0.5).
export const COLS = 11, ROWS = 13, START_ROW = 12;
// Every stretch of brook borders somewhere safe to wait (the start, a verge or the hedge row).
export const WATER_ROWS = [1, 2, 10, 11], ROAD_ROWS = [4, 5, 6, 8, 9], VERGE_ROWS = [3, 7];
export const BURROWS = [1, 4, 6, 9]; // columns of the four burrows in row 0
export const LIFE_TIME = 40; // seconds per attempt
const PAD = 3, PERIOD = COLS + PAD * 2; // items wrap around a loop a little wider than the field
export const DIFFS = [
  { speed: 0.75, lives: 5, logLen: 1 },
  { speed: 1, lives: 3, logLen: 0 },
  { speed: 1.25, lives: 3, logLen: -1 },
];

// Level layout. rng: () => [0,1). Every road lane leaves gaps wide enough to cross;
// every brook lane has logs close enough to hop between.
export function makeLevel(level, diff, rng) {
  const D = DIFFS[diff] ?? DIFFS[1], up = 1 + Math.min(level - 1, 8) * 0.1;
  const lanes = [];
  ROAD_ROWS.forEach((row, k) => {
    const dir = k % 2 ? 1 : -1;
    const len = [2, 1, 3, 1, 2][k];
    const count = len === 3 ? 2 : len === 2 ? 3 : 3 + (level > 3 ? 1 : 0);
    const speed = (0.9 + rng() * 0.5 + k * 0.18) * D.speed * up;
    lanes.push({ row, kind: "road", dir, speed, items: spread(count, len, rng, 2.2) });
  });
  WATER_ROWS.forEach((row, k) => {
    const dir = k % 2 ? -1 : 1;
    const len = Math.max(2, [3, 4, 3, 2][k] + D.logLen - (level > 4 ? 1 : 0));
    const count = Math.max(2, Math.round(PERIOD / (len + 2.6)));
    const speed = (0.6 + rng() * 0.4 + (k % 3) * 0.2) * D.speed * up;
    lanes.push({ row, kind: "water", dir, speed, items: spread(count, len, rng, 1) });
  });
  return lanes;
}
// count items of length len spaced around the loop with a little jitter, never closer than minGap.
function spread(count, len, rng, minGap) {
  const step = PERIOD / count, slack = Math.max(0, step - len - minGap);
  const off = rng() * PERIOD;
  return Array.from({ length: count }, (_, i) => ({ x: wrap(off + i * step + rng() * slack * 0.6), len }));
}
export const wrap = (x) => ((((x + PAD) % PERIOD) + PERIOD) % PERIOD) - PAD;

export function advance(lanes, dt) {
  for (const l of lanes) for (const it of l.items) it.x = wrap(it.x + l.dir * l.speed * dt);
}
export const laneAt = (lanes, row) => lanes.find((l) => l.row === row) || null;

// Does the span [a, b] overlap the item (taking the wrap into account)?
function overlaps(it, a, b) {
  for (const s of [it.x, it.x - PERIOD, it.x + PERIOD]) if (a < s + it.len && b > s) return true;
  return false;
}
export const itemUnder = (lane, x, half = 0) => lane.items.find((it) => overlaps(it, x - half, x + half)) || null;

// Where the hedgehog stands now: "safe", "hit" (by a cart), "log" (riding), "water" (fell in), "swept" (carried off the edge).
export function status(lanes, hog) {
  if (hog.x < 0.15 || hog.x > COLS - 0.15) return "swept";
  const lane = laneAt(lanes, hog.row);
  if (!lane) return "safe";
  if (lane.kind === "road") return itemUnder(lane, hog.x, 0.3) ? "hit" : "safe";
  return itemUnder(lane, hog.x, 0) ? "log" : "water";
}
// Logs carry the hedgehog along. Call this before advance() each frame, so the log under the
// hedgehog is found before it moves.
export function carry(lanes, hog, dt) {
  const lane = laneAt(lanes, hog.row);
  if (lane && lane.kind === "water" && itemUnder(lane, hog.x, 0)) hog.x += lane.dir * lane.speed * dt;
}
// One hop. Off the brook the hedgehog snaps back onto the column grid. → new {row, x} or null if blocked.
export function hop(hog, dir) {
  const d = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[dir];
  if (!d) return null;
  const row = hog.row + d[0];
  let x = hog.x + d[1];
  if (row < 0 || row > START_ROW || x < 0.2 || x > COLS - 0.2) return null;
  if (!WATER_ROWS.includes(row)) x = Math.min(COLS - 0.5, Math.max(0.5, Math.floor(x) + 0.5));
  return { row, x };
}
// Arriving in row 0: the index of the free burrow under the hedgehog, or -1 (bumped the hedge / burrow taken).
export function burrowAt(x, filled) {
  for (let i = 0; i < BURROWS.length; i++) if (Math.abs(x - (BURROWS[i] + 0.5)) < 0.75) return filled[i] ? -1 : i;
  return -1;
}
// Points for reaching a burrow: 50 plus 2 for every whole second left on the clock.
export const homeScore = (timeLeft) => 50 + 2 * Math.max(0, Math.floor(timeLeft));
export const levelBonus = (level) => 200 + 50 * (level - 1);
export const stepScore = 10; // each new row reached in a life

export function validLanes(lanes) {
  return Array.isArray(lanes) && lanes.length === ROAD_ROWS.length + WATER_ROWS.length &&
    lanes.every((l) => [...ROAD_ROWS, ...WATER_ROWS].includes(l.row) && (l.kind === "road" || l.kind === "water") && (l.dir === 1 || l.dir === -1) &&
      Number.isFinite(l.speed) && l.speed > 0 && Array.isArray(l.items) && l.items.length > 0 && l.items.every((it) => Number.isFinite(it.x) && it.len >= 1 && it.len <= 5));
}
// Largest gap between items in a lane (used by tests and to sanity-check layouts).
export function gaps(lane) {
  const xs = lane.items.map((it) => [(((it.x + PAD) % PERIOD) + PERIOD) % PERIOD, it.len]).sort((a, b) => a[0] - b[0]);
  return xs.map(([x, len], i) => { const nx = i + 1 < xs.length ? xs[i + 1][0] : xs[0][0] + PERIOD; return nx - (x + len); });
}
export { PERIOD };
