// Live channels (Pluto TV style) built from public-domain / Creative Commons
// lineups. Pure functions, unit-tested in node: the programme is computed
// from the clock alone, so every viewer sees the same thing at the same time,
// with no server, no account and no tracking.
//
// Each channel's lineup is shuffled once per cycle (a seeded shuffle, so the
// order changes every day or two but is the same on every device), and each
// channel starts at its own offset so two channels never line up.
import { CHANNEL_DATA } from "./channeldata.js";

export const EPOCH = Date.UTC(2026, 0, 1); // the schedule's "time zero"

// FNV-1a: a small, stable string hash.
export function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
// mulberry32: a tiny seeded PRNG (same sequence everywhere).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A seeded permutation of 0..n-1 (Fisher–Yates).
export function permutation(n, seed) {
  const p = Array.from({ length: n }, (_, i) => i);
  const r = rng(seed);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  return p;
}

// [id, dur, title, ep?] rows -> channel objects.
export function normChannel(c) {
  const items = (c.items || []).map((x) => (Array.isArray(x) ? { id: x[0], dur: Math.max(60, Math.round(+x[1] || 0)), title: x[2] || x[0], ep: x[3] || "" } : { ...x, dur: Math.max(60, Math.round(+x.dur || 0)) }))
    .filter((x) => x.id && x.dur > 0);
  return { ...c, items, length: items.reduce((s, x) => s + x.dur, 0) };
}
export const CHANNELS = CHANNEL_DATA.map(normChannel);
export const channelById = (id, list = CHANNELS) => list.find((c) => c.id === id) || null;
export const channelsFor = ({ kids = false } = {}, list = CHANNELS) => list.filter((c) => !kids || c.kids);

// The order of the lineup in cycle k. The first item is swapped when it would
// repeat the previous cycle's last item (n >= 3, so the last item never moves).
export function cycleOrder(ch, k) {
  const n = ch.items.length;
  const seed = hashStr(ch.id) ^ Math.imul(k | 0, 0x9e3779b1);
  const p = permutation(n, seed >>> 0);
  if (n >= 3) {
    const prev = permutation(n, (hashStr(ch.id) ^ Math.imul((k - 1) | 0, 0x9e3779b1)) >>> 0);
    if (p[0] === prev[n - 1]) [p[0], p[1]] = [p[1], p[0]];
  }
  return p;
}

const prog = (ch, k, pos, i, startSec) => {
  const it = ch.items[i];
  const start = EPOCH + startSec * 1000;
  return { channel: ch.id, item: it, index: i, cycle: k, pos, title: it.title, start, stop: start + it.dur * 1000 };
};

// What's on `ch` at `now` (ms): { item, start, stop (ms), offset (s into it), cycle, pos }.
export function programAt(ch, now = Date.now()) {
  if (!ch || !ch.items.length || !(ch.length > 0)) return null;
  const L = ch.length;
  const shift = hashStr(ch.id + ":offset") % L;
  const t = Math.floor((now - EPOCH) / 1000) + shift;
  const k = Math.floor(t / L);
  let within = t - k * L;
  const order = cycleOrder(ch, k);
  let startSec = k * L - shift;
  for (let pos = 0; pos < order.length; pos++) {
    const d = ch.items[order[pos]].dur;
    if (within < d) {
      const p = prog(ch, k, pos, order[pos], startSec);
      return { ...p, offset: Math.max(0, (now - p.start) / 1000) };
    }
    within -= d;
    startSec += d;
  }
  return null; // unreachable
}

// The programme after p (crossing into the next cycle when needed).
export function nextProgram(ch, p) {
  const L = ch.length, shift = hashStr(ch.id + ":offset") % L;
  let { cycle: k, pos } = p;
  let startSec = (p.stop - EPOCH) / 1000;
  pos++;
  if (pos >= ch.items.length) { k++; pos = 0; startSec = k * L - shift; }
  const order = cycleOrder(ch, k);
  return prog(ch, k, pos, order[pos], startSec);
}

// Programmes overlapping [from, to) (ms), in order; at most `max`.
export function programsBetween(ch, from, to, max = 200) {
  const out = [];
  let p = programAt(ch, from);
  while (p && p.start < to && out.length < max) { out.push(p); p = nextProgram(ch, p); }
  return out;
}
export const upNext = (ch, now = Date.now(), n = 3) => programsBetween(ch, now, Infinity, n + 1).slice(1);

// Channel surfing: the channel `dir` steps away, wrapping around.
export function neighborChannel(list, id, dir) {
  if (!list.length) return null;
  const i = list.findIndex((c) => c.id === id);
  return list[((i < 0 ? 0 : i + dir) % list.length + list.length) % list.length];
}

// Channel numbers like a TV: 101, 102, ...
export const channelNumber = (list, id) => 101 + Math.max(0, list.findIndex((c) => c.id === id));
