// Puck Rink — pure air-hockey physics + computer opponent. No DOM.
// Canonical rink: x across (0..RW), y along (0..RL). Player 0 defends the bottom goal (y = RL),
// player 1 the top goal (y = 0). Games rotate this frame for landscape screens.

export const RW = 420, RL = 760, GW = 150, PR = 20, MR = 32, TARGET = 7, MAXV = 1900;

export const makePuck = (x = RW / 2, y = RL / 2, vx = 0, vy = 0) => ({ x, y, vx, vy });
export const makeMallet = (side) => ({ x: RW / 2, y: side === 0 ? RL - 90 : 90, vx: 0, vy: 0 });

// Is x inside the goal mouth (the puck can pass the end line there)?
export const inMouth = (x) => Math.abs(x - RW / 2) < GW / 2 - PR * 0.4;

// Advance the puck by dt. Returns { wall: bool, goal: null | 0 | 1 } — goal = the player who scored.
export function stepPuck(p, dt, friction = 0.35) {
  const f = Math.pow(1 - friction, dt);
  p.vx *= f; p.vy *= f;
  p.x += p.vx * dt; p.y += p.vy * dt;
  let wall = false, goal = null;
  if (p.x < PR) { p.x = PR; p.vx = Math.abs(p.vx) * 0.92; wall = true; }
  if (p.x > RW - PR) { p.x = RW - PR; p.vx = -Math.abs(p.vx) * 0.92; wall = true; }
  if (p.y < PR) {
    if (inMouth(p.x)) { if (p.y < -PR) goal = 0; }
    else if (p.y > -PR * 0.5) { p.y = PR; p.vy = Math.abs(p.vy) * 0.92; wall = true; }
  }
  if (p.y > RL - PR) {
    if (inMouth(p.x)) { if (p.y > RL + PR) goal = 1; }
    else if (p.y < RL + PR * 0.5) { p.y = RL - PR; p.vy = -Math.abs(p.vy) * 0.92; wall = true; }
  }
  // Inside the goal pocket: keep it within the mouth's side walls.
  if ((p.y < 0 || p.y > RL) && goal == null) {
    const lo = RW / 2 - GW / 2 + PR, hi = RW / 2 + GW / 2 - PR;
    if (p.x < lo) { p.x = lo; p.vx = Math.abs(p.vx); }
    if (p.x > hi) { p.x = hi; p.vx = -Math.abs(p.vx); }
  }
  return { wall, goal };
}

// Circle–circle hit between puck and mallet. The mallet is treated as infinitely heavy:
// the puck reflects off it relative to the mallet's own velocity (velocity transfer).
// Returns the impact speed (0 = no hit).
export function collide(p, m, restitution = 0.9) {
  const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy), min = PR + MR;
  if (d >= min) return 0;
  const nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : -1;
  p.x = m.x + nx * min; p.y = m.y + ny * min; // push out
  const rvx = p.vx - m.vx, rvy = p.vy - m.vy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0.0001; // already separating
  p.vx -= (1 + restitution) * vn * nx; p.vy -= (1 + restitution) * vn * ny;
  const s = Math.hypot(p.vx, p.vy);
  if (s > MAXV) { p.vx *= MAXV / s; p.vy *= MAXV / s; }
  return -vn;
}

// Keep a mallet inside the rink and its own half.
export function clampMallet(m, side) {
  m.x = Math.max(MR, Math.min(RW - MR, m.x));
  if (side === 0) m.y = Math.max(RL / 2 + MR, Math.min(RL - MR, m.y));
  else m.y = Math.max(MR, Math.min(RL / 2 - MR, m.y));
}

// Where the computer mallet `m` (defending `side`) wants to be. level 0..2, err = aim/position error,
// aimX = where to shoot along the far end line (use -RW/2 or 1.5�RW to bank off a side rail).
export function aiTarget(p, m, side, level = 1, err = 0, aimX = RW / 2) {
  const gy = side === 1 ? 0 : RL, sign = side === 1 ? 1 : -1; // sign: from my goal into the rink
  const depth = sign * (p.y - gy); // puck distance from my goal line
  const speed = Math.hypot(p.vx, p.vy), toward = sign * p.vy < -60;
  const clampX = (x) => Math.max(MR, Math.min(RW - MR, x));
  if (depth < RL / 2 && depth > 0 && (!toward || speed < 300 + level * 150)) {
    // Pinned against my own end wall: nobody can get behind it, so just knock it out sideways.
    if (depth < MR * 1.3) {
      const out = p.x < RW / 2 ? -1 : 1, side = p.x + out * (MR + PR + 6);
      const ready = out < 0 ? m.x < p.x - (MR + PR) * 0.7 : m.x > p.x + (MR + PR) * 0.7;
      if (ready) return { x: clampX(p.x - out * 40), y: p.y, strike: true };
      // get to the wall side first, staying clear of the puck
      return { x: clampX(side), y: Math.abs(m.x - side) < 10 ? p.y : gy + sign * (depth + MR + PR + 8), strike: false };
    }
    const behind = sign * (p.y - m.y) > MR * 0.4; // mallet is between the puck and my goal
    if (behind) {
      // Strike: drive through the puck toward the aim point.
      const aimY = side === 1 ? RL : 0;
      let ax = p.x - (aimX + err), ay = p.y - aimY; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
      return { x: p.x - ax * (MR + PR) * 0.5, y: p.y - ay * (MR + PR) * 0.5, strike: true };
    }
    // Get round to the goal side of the puck without knocking it toward my own goal.
    const room = MR + PR + 14;
    const sx = p.x - room < MR ? 1 : p.x + room > RW - MR ? -1 : m.x < p.x ? -1 : 1;
    if (Math.abs(m.x - p.x) < room - 4) return { x: clampX(p.x + sx * room), y: m.y, strike: false };
    return { x: clampX(p.x + sx * room), y: p.y - sign * room, strike: false };
  }
  // Defend: on the line from my goal centre to the puck, or where a shot will cross my crease.
  const homeY = gy + sign * (62 + level * 8);
  let tx;
  if (toward && Math.abs(p.vy) > 1) {
    const t = (homeY - p.y) / p.vy;
    let x = p.x + p.vx * Math.max(0, t);
    const span = RW - 2 * PR; x -= PR; x = ((x % (2 * span)) + 2 * span) % (2 * span); if (x > span) x = 2 * span - x; x += PR;
    tx = level === 0 ? RW / 2 + (x - RW / 2) * 0.6 : x;
  } else {
    const dy = Math.max(1, depth);
    tx = RW / 2 + (p.x - RW / 2) * Math.min(1, (homeY - gy) * sign / dy) * (0.7 + level * 0.15);
  }
  // Never stray far outside the goal mouth when defending.
  tx = Math.max(RW / 2 - GW * 0.75, Math.min(RW / 2 + GW * 0.75, tx + err * 0.3));
  return { x: clampX(tx), y: homeY, strike: false };
}

// Move a mallet toward a target at most `speed` units/s; sets its velocity. Returns the mallet.
export function steer(m, tx, ty, speed, dt) {
  const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy), step = speed * dt;
  const k = d > step ? step / d : 1;
  const nx = m.x + dx * k, ny = m.y + dy * k;
  m.vx = dt > 0 ? (nx - m.x) / dt : 0; m.vy = dt > 0 ? (ny - m.y) / dt : 0;
  m.x = nx; m.y = ny;
  return m;
}

// Scoring: returns the winner (0/1) once someone reaches `to`, else null.
export function addPoint(score, p, to = TARGET) {
  score[p]++;
  return score[p] >= to ? p : null;
}
