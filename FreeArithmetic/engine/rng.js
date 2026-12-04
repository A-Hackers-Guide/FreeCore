// Seeded randomness for FreeArithmetic. Pure (no DOM) so node tests can import it.
//   const r = makeRng(seed);
//   r()            -> float in [0, 1)
//   r.int(lo, hi)  -> integer in [lo, hi] (both inclusive)
//   r.nz(lo, hi)   -> non-zero integer in [lo, hi]
//   r.pick(arr), r.shuffle(arr) (in place, returns arr), r.sample(arr, k), r.chance(p), r.sign()
// The same seed always gives the same sequence, so a seed (or a link that
// carries one) reproduces a whole problem set.

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

export function makeRng(seed) {
  let a = (typeof seed === "string" ? hashStr(seed) : Number(seed)) >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => { if (hi === undefined) { hi = lo - 1; lo = 0; } if (hi < lo) [lo, hi] = [hi, lo]; return lo + Math.floor(r() * (hi - lo + 1)); };
  r.nz = (lo, hi) => { for (let i = 0; i < 100; i++) { const v = r.int(lo, hi); if (v !== 0) return v; } return hi > 0 ? hi : lo; };
  r.float = (lo, hi) => lo + r() * (hi - lo);
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p = 0.5) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  r.sample = (arr, k) => r.shuffle(arr.slice()).slice(0, k);
  // Pick from [[weight, value], ...]
  r.weighted = (pairs) => {
    const tot = pairs.reduce((s, p) => s + p[0], 0);
    let x = r() * tot;
    for (const [w, v] of pairs) { x -= w; if (x < 0) return v; }
    return pairs[pairs.length - 1][1];
  };
  r.state = () => a >>> 0;
  r.fork = (label) => makeRng(hashStr(a + ":" + label));
  return r;
}

export const randomSeed = () => (Math.floor(Math.random() * 4294967296)) >>> 0;

// Seeds as short shareable strings (base 36).
export const seedToStr = (s) => (s >>> 0).toString(36);
export const strToSeed = (s) => { const n = parseInt(String(s), 36); return Number.isFinite(n) ? n >>> 0 : hashStr(String(s)); };

// Local calendar day as YYYY-MM-DD.
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function dayNumber(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
export function addDays(key, n) {
  const t = new Date((dayNumber(key) + n) * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
export const dailySeed = (label, day = todayKey()) => hashStr(day + ":" + label);

// Consecutive days (ending today, or yesterday if today isn't done yet).
export function streakOf(days, today = todayKey()) {
  const set = new Set(days);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) { n++; day = addDays(day, -1); }
  return n;
}
