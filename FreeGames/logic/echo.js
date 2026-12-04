// Echo Pads — pure rules: seeded pad sequences, input checking, playback speed,
// and the pass-and-play elimination match. No DOM.
import { mulberry32 } from "../lib/rng.js";

export const PADS = 4; // 0 up · 1 left · 2 right · 3 down
export const STEP_TIMEOUT = 5; // seconds allowed per input step

// The first n pads of the sequence for a seed. Prefix-stable: genSeq(s, n) is
// always the start of genSeq(s, n + k), so a resumed or daily game continues
// identically. Never three of the same pad in a row.
export function genSeq(seed, n) {
  const r = mulberry32((seed >>> 0) ^ 0x5eed1234);
  const out = [];
  while (out.length < n) {
    let p = r.int(PADS);
    const k = out.length;
    if (k >= 2 && out[k - 1] === p && out[k - 2] === p) p = (p + 1 + r.int(PADS - 1)) % PADS;
    out.push(p);
  }
  return out;
}

// Check one pressed pad at position pos. → "ok" (keep going) | "done" (whole sequence repeated) | "wrong"
export function check(seq, pos, pad) {
  if (pos < 0 || pos >= seq.length || seq[pos] !== pad) return "wrong";
  return pos === seq.length - 1 ? "done" : "ok";
}

// Playback timing for a sequence of length len. on = light time, gap = dark time (s).
export function timing(len, speed = false) {
  if (speed) {
    const on = Math.max(0.14, 0.42 - (len - 1) * 0.03);
    return { on, gap: Math.max(0.06, on * 0.45) };
  }
  const on = Math.max(0.3, 0.55 - (len - 1) * 0.012);
  return { on, gap: Math.max(0.12, on * 0.4) };
}

/* ---------------------------------------------------- pass and play match */
export function newMatch(players) {
  return { players, alive: Array(players).fill(true), turn: 0, seq: [], out: [] };
}
export const aliveCount = (m) => m.alive.filter(Boolean).length;
export const winner = (m) => (aliveCount(m) === 1 ? m.alive.indexOf(true) : -1);
// Next alive player after `from` (wrapping); -1 if nobody else is alive.
export function nextAlive(m, from = m.turn) {
  for (let k = 1; k <= m.players; k++) { const i = (from + k) % m.players; if (m.alive[i]) return i; }
  return -1;
}
// Current player repeated the sequence and adds a pad; play passes on.
export function addPad(m, pad) {
  if (!(pad >= 0 && pad < PADS)) throw new Error("bad pad");
  const seq = [...m.seq, pad];
  return { ...m, seq, turn: nextAlive(m) };
}
// Current player made a mistake (or ran out of time): out of the game.
export function eliminate(m) {
  const alive = m.alive.slice(); alive[m.turn] = false;
  const n = { ...m, alive, out: [...m.out, m.turn] };
  const w = winner(n);
  return w >= 0 ? { ...n, turn: w } : { ...n, turn: nextAlive(n, m.turn) };
}
