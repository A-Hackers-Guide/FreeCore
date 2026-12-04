// FreeTools round 6, everyday helpers (pure, unit-tested in tests/r6-life.test.mjs):
// gift-exchange draw, bingo cards and caller, dice notation, cash counting and
// word-search puzzles. Every function takes an optional rng() for repeatable tests.
import { parseNum } from "./numparse.js";

export function mulberry(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Secure random in [0, 1) where crypto exists.
// Drawn from a buffer refilled 256 values at a time: one crypto call per value made big draws crawl.
const rbuf = new Uint32Array(256);
let rpos = rbuf.length;
export const secureRandom = () => { try { if (rpos >= rbuf.length) { crypto.getRandomValues(rbuf); rpos = 0; } return rbuf[rpos++] / 4294967296; } catch { return Math.random(); } };
export function shuffle(arr, rng = secureRandom) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ================================================== gift exchange draw */
// Lines of names; names on the same line (comma-separated) are one household and never draw each other.
export function parsePeople(text) {
  const people = [], seen = new Set(), dupes = [];
  String(text ?? "").split(/\r?\n/).forEach((line, g) => {
    for (const raw of line.split(/[,;]/)) {
      const name = raw.trim().replace(/\s+/g, " ").slice(0, 60);
      if (!name) continue;
      const k = name.toLowerCase();
      if (seen.has(k)) { dupes.push(name); continue; }
      seen.add(k); people.push({ name, group: g });
    }
  });
  return { people, dupes };
}
// Exclusions "A > B" (A must not give to B), one per line.
export function parseExclusions(text, people) {
  const by = new Map(people.map((p) => [p.name.toLowerCase(), p.name]));
  const out = [], unknown = [];
  const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  for (const line of String(text ?? "").split(/\r?\n/)) {
    // The separator "x" needs spaces round it, so names like Alex, Max or Xena aren't split.
    const m = /^\s*(.+?)\s*(?:->|→|>|!=)\s*(.+?)\s*$/.exec(line) || /^\s*(.+?)\s+x\s+(.+?)\s*$/i.exec(line);
    if (!m) continue;
    const a = by.get(norm(m[1])), b = by.get(norm(m[2]));
    if (a && b) out.push([a, b]); else unknown.push(line.trim());
  }
  return { pairs: out, unknown };
}
export const MAX_DRAW = 2000;
function giftRule(people, exclude) {
  const low = people.map((p) => String(p.name).toLowerCase());
  const banned = new Set((exclude || []).map(([a, b]) => String(a).toLowerCase() + "\u0000" + String(b).toLowerCase()));
  return (g, r) => g !== r && people[g].group !== people[r].group && !banned.has(low[g] + "\u0000" + low[r]);
}
// Returns [{ giver, receiver }] or null when no draw is possible. A perfect matching (augmenting paths,
// so an impossible set of rules is reported straight away instead of searched forever), then mixed by
// random valid swaps. Pairs giving to each other are avoided whenever a swap can remove them.
export function drawGifts(people, { exclude = [], noSwaps = true, rng = secureRandom } = {}) {
  const n = people?.length || 0;
  if (n < 2 || n > MAX_DRAW) return null;
  const can = giftRule(people, exclude);
  const adj = [];
  for (let g = 0; g < n; g++) {
    const a = [];
    for (let r = 0; r < n; r++) if (can(g, r)) a.push(r);
    if (!a.length) return null;
    adj.push(shuffle(a, rng));
  }
  const recv = new Int32Array(n).fill(-1), giver = new Int32Array(n).fill(-1);
  const order = shuffle([...Array(n).keys()], rng);
  for (const g of order) for (const r of adj[g]) if (giver[r] < 0) { recv[g] = r; giver[r] = g; break; }
  // Augmenting paths by breadth-first search (no recursion, so 2,000 people can't overflow the stack).
  const prev = new Int32Array(n), seen = new Int32Array(n).fill(-1);
  for (const s of order) {
    if (recv[s] >= 0) continue;
    const queue = [s];
    let found = -1;
    for (let qi = 0; qi < queue.length && found < 0; qi++) {
      const g = queue[qi];
      for (const r of adj[g]) {
        if (seen[r] === s) continue;
        seen[r] = s; prev[r] = g;
        if (giver[r] < 0) { found = r; break; }
        queue.push(giver[r]);
      }
    }
    if (found < 0) return null;
    for (let r = found; r >= 0;) { const g = prev[r], next = recv[g]; recv[g] = r; giver[r] = g; r = next; }
  }
  // Mix: swap two givers' receivers when both still follow the rules.
  const avoid = noSwaps && n > 2;
  const swap = (a, b) => { const ra = recv[a], rb = recv[b]; recv[a] = rb; recv[b] = ra; giver[rb] = a; giver[ra] = b; };
  // People in a give-to-each-other pair among those a swap of a and b can affect.
  const pairs = (a, b) => { const S = [a, b, giver[a], giver[b]]; let c = 0; for (let i = 0; i < 4; i++) if (S.indexOf(S[i]) === i && recv[recv[S[i]]] === S[i]) c++; return c; };
  const iters = 30 * n + 200;
  for (let it = 0; it < iters; it++) {
    const a = Math.floor(rng() * n), b = Math.floor(rng() * n);
    if (a === b || !can(a, recv[b]) || !can(b, recv[a])) continue;
    if (!avoid) { swap(a, b); continue; }
    const before = pairs(a, b); swap(a, b);
    if (pairs(a, b) > before) swap(a, b); // swapping back restores the draw exactly
  }
  if (avoid) {
    for (let pass = 0; pass < 6; pass++) {
      let left = 0;
      for (let a = 0; a < n; a++) {
        if (recv[recv[a]] !== a) continue;
        let fixed = false;
        const start = Math.floor(rng() * n);
        for (let k = 0; k < n && !fixed; k++) {
          const b = (start + k) % n;
          if (b === a || !can(a, recv[b]) || !can(b, recv[a])) continue;
          const before = pairs(a, b); swap(a, b);
          if (pairs(a, b) < before) fixed = true; else swap(a, b);
        }
        if (!fixed) left++;
      }
      if (!left) break;
    }
  }
  return Array.from(recv, (r, g) => ({ giver: people[g].name, receiver: people[r].name }));
}
// Why no draw is possible, in words (or null when one is).
export function drawProblem(people, exclude = []) {
  const n = people?.length || 0;
  if (n < 2) return "Add at least 2 people.";
  if (n > MAX_DRAW) return `The draw handles up to ${MAX_DRAW.toLocaleString("en")} people; there are ${n.toLocaleString("en")}.`;
  const sizes = new Map();
  for (const p of people) sizes.set(p.group, (sizes.get(p.group) || 0) + 1);
  for (const [g, s] of sizes) if (s * 2 > n) {
    const names = people.filter((p) => p.group === g).slice(0, 3).map((p) => p.name).join(", ");
    return `One household (${names}${s > 3 ? ", …" : ""}) has ${s} of the ${n} people. That's more than half, so they can't all give to other households. Split it or add people.`;
  }
  const can = giftRule(people, exclude);
  for (let g = 0; g < n; g++) { let ok = false; for (let r = 0; r < n && !ok; r++) ok = can(g, r); if (!ok) return `${people[g].name} can't give to anyone with these households and rules.`; }
  for (let r = 0; r < n; r++) { let ok = false; for (let g = 0; g < n && !ok; g++) ok = can(g, r); if (!ok) return `Nobody can give to ${people[r].name} with these households and rules.`; }
  return drawGifts(people, { exclude, noSwaps: false, rng: mulberry(1) }) ? null : "No draw works with these households and rules. Remove a rule or split a household.";
}

/* =============================================================== bingo */
// 75-ball card: columns B 1-15, I 16-30, N 31-45, G 46-60, O 61-75; centre is free.
export function bingoCard(rng = secureRandom) {
  const cols = [0, 1, 2, 3, 4].map((c) => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1), rng).slice(0, 5));
  const rows = [0, 1, 2, 3, 4].map((r) => cols.map((col) => col[r]));
  rows[2][2] = null;
  return rows;
}
// Word bingo: size×size from a word list (centre free on odd sizes when free=true).
export function wordBingoCard(words, size = 5, { free = true, rng = secureRandom } = {}) {
  const uniq = [...new Set(words.map((w) => String(w).trim()).filter(Boolean))];
  const need = size * size - (free && size % 2 ? 1 : 0);
  if (uniq.length < need) return { error: `A ${size}×${size} card needs ${need} different words; you have ${uniq.length}.` };
  const pick = shuffle(uniq, rng).slice(0, need);
  const rows = [];
  let k = 0;
  for (let r = 0; r < size; r++) { const row = []; for (let c = 0; c < size; c++) row.push(free && size % 2 && r === (size - 1) / 2 && c === r ? null : pick[k++]); rows.push(row); }
  return { rows };
}
export const bingoLetter = (n) => "BINGO"[Math.floor((n - 1) / 15)] || "";
export function makeCaller(max = 75, rng = secureRandom) {
  return { order: shuffle(Array.from({ length: max }, (_, i) => i + 1), rng), pos: 0 };
}

/* ======================================================= dice notation */
// Terms joined by + or −: a number, or NdS with optional ! (explode), khN / klN (keep), dhN / dlN (drop).
// S may be a number, % (100) or F (fudge: −1, 0, +1).
export function parseDice(src) {
  const s = String(src ?? "").replace(/\s+/g, "").toLowerCase().replace(/−/g, "-");
  if (!s) throw new Error("Type something like 2d6+3.");
  if (s.length > 200) throw new Error("That's too long.");
  const terms = [];
  const re = /([+-]?)(?:(\d*)d(\d+|%|f)(!)?(?:(kh|kl|dh|dl|k|d)(\d+))?|(\d+))/gy;
  let m, pos = 0;
  while (pos < s.length) {
    re.lastIndex = pos;
    m = re.exec(s);
    if (!m || m[0] === "" || (pos > 0 && !m[1])) throw new Error(`Can't read “${s.slice(pos)}”. Use forms like 3d6, d20+5, 4d6kh3, 2d10!, 4dF.`);
    const sign = m[1] === "-" ? -1 : 1;
    if (m[7] !== undefined) terms.push({ sign, k: Number(m[7]) });
    else {
      const n = m[2] === "" ? 1 : Number(m[2]);
      const sides = m[3] === "%" ? 100 : m[3] === "f" ? "F" : Number(m[3]);
      if (!(n >= 1 && n <= 1000)) throw new Error("Use between 1 and 1000 dice.");
      if (sides !== "F" && !(sides >= 2 && sides <= 1e6)) throw new Error("Dice need 2 to 1,000,000 sides.");
      let keep = null;
      if (m[5]) {
        const c = Number(m[6]), op = m[5] === "k" ? "kh" : m[5] === "d" ? "dl" : m[5];
        if (!(c >= 1 && c <= n)) throw new Error(`Can't keep or drop ${c} of ${n} dice.`);
        keep = op === "kh" ? { hi: true, n: c } : op === "kl" ? { hi: false, n: c } : op === "dh" ? { hi: false, n: n - c } : { hi: true, n: n - c };
        if (!keep.n) throw new Error("That drops every die.");
      }
      if (m[4] && sides === "F") throw new Error("Fudge dice can't explode.");
      terms.push({ sign, n, sides, explode: !!m[4], keep, text: m[0].replace(/^[+-]/, "") });
    }
    pos = re.lastIndex;
  }
  return terms;
}
const face = (sides, rng) => (sides === "F" ? Math.floor(rng() * 3) - 1 : 1 + Math.floor(rng() * sides));
export function rollDice(terms, rng = secureRandom) {
  let total = 0;
  const parts = [];
  for (const t of terms) {
    if (t.k !== undefined) { total += t.sign * t.k; parts.push({ text: String(t.k), sign: t.sign, value: t.k }); continue; }
    const rolls = [];
    for (let i = 0; i < t.n; i++) {
      let v = face(t.sides, rng), sum = v, guard = 0;
      if (t.explode) while (v === t.sides && guard++ < 100) { v = face(t.sides, rng); sum += v; }
      rolls.push(sum);
    }
    let kept = rolls.map((v, i) => ({ v, i, kept: true }));
    if (t.keep) {
      const sorted = [...kept].sort((a, b) => (t.keep.hi ? b.v - a.v : a.v - b.v));
      const keepIdx = new Set(sorted.slice(0, t.keep.n).map((x) => x.i));
      kept = kept.map((x) => ({ ...x, kept: keepIdx.has(x.i) }));
    }
    const value = kept.filter((x) => x.kept).reduce((a, x) => a + x.v, 0);
    total += t.sign * value;
    parts.push({ text: t.text, sign: t.sign, value, rolls: kept });
  }
  return { total, parts };
}
// Exact probability distribution of the total when it's small enough to work out; otherwise null.
function termDist(t) {
  if (t.k !== undefined) return new Map([[t.sign * t.k, 1]]);
  if (t.explode) return null;
  const faces = t.sides === "F" ? [-1, 0, 1] : Array.from({ length: t.sides }, (_, i) => i + 1);
  if (!t.keep) {
    // Repeated convolution on a typed array; work ≈ n²·F²/2, capped so typing "1000d20" can't freeze the page.
    const F = faces.length, lo = faces[0];
    if (t.n * t.n * F * F / 2 > 3e7) return null;
    let d = new Float64Array([1]);
    for (let i = 0; i < t.n; i++) {
      const nd = new Float64Array(d.length + F - 1);
      for (let s = 0; s < d.length; s++) { const p = d[s] / F; if (p) for (let f = 0; f < F; f++) nd[s + f] += p; }
      d = nd;
    }
    const m = new Map();
    for (let s = 0; s < d.length; s++) if (d[s]) m.set(t.sign * (s + t.n * lo), d[s]);
    return m;
  }
  if (faces.length ** t.n > 300000) return null;
  const d = new Map(), idx = new Array(t.n).fill(0), P = 1 / faces.length ** t.n;
  for (;;) {
    const vals = idx.map((i) => faces[i]).sort((a, b) => (t.keep.hi ? b - a : a - b));
    const s = t.sign * vals.slice(0, t.keep.n).reduce((a, b) => a + b, 0);
    d.set(s, (d.get(s) || 0) + P);
    let k = 0;
    while (k < t.n && ++idx[k] === faces.length) { idx[k] = 0; k++; }
    if (k === t.n) break;
  }
  return d;
}
// Exact mean of the sum of the k highest of n fair dice with faces lo..hi (k ≤ n):
// k·lo + Σ_v E[min(k, number of dice ≥ v)], the count being Binomial(n, P(die ≥ v)). Null when too much work.
function keepHighMean(n, k, lo, hi) {
  const F = hi - lo + 1;
  if (F * (n + 1) > 5e6) return null;
  const lf = [0];
  for (let i = 1; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i);
  let mean = k * lo;
  for (let v = lo + 1; v <= hi; v++) {
    const p = (hi - v + 1) / F;
    if (p >= 1) { mean += k; continue; }
    const lp = Math.log(p), lq = Math.log1p(-p);
    let e = 0;
    for (let m = 1; m <= n; m++) e += Math.min(k, m) * Math.exp(lf[n] - lf[m] - lf[n - m] + m * lp + (n - m) * lq);
    mean += e;
  }
  return Math.min(k * hi, Math.max(k * lo, mean)); // rounding can't push it past the possible range
}
export function diceStats(terms) {
  let min = 0, max = 0, mean = 0, upOpen = false, downOpen = false, meanKnown = true;
  for (const t of terms) {
    if (t.k !== undefined) { min += t.sign * t.k; max += t.sign * t.k; mean += t.sign * t.k; continue; }
    const lo = t.sides === "F" ? -1 : 1, hi = t.sides === "F" ? 1 : t.sides, c = t.keep ? t.keep.n : t.n;
    // Exploding dice have no top; subtracted, they have no bottom.
    if (t.explode) { if (t.sign > 0) { upOpen = true; min += c * lo; } else { downOpen = true; max -= c * lo; } }
    else if (t.sign > 0) { min += c * lo; max += c * hi; } else { min -= c * hi; max -= c * lo; }
    if (!t.keep) mean += t.sign * t.n * (t.sides === "F" ? 0 : t.explode ? ((t.sides + 1) / 2) * (t.sides / (t.sides - 1)) : (t.sides + 1) / 2);
    else if (!t.explode) {
      // Keeping the k lowest is the mirror image of keeping the k highest.
      const m = keepHighMean(t.n, t.keep.n, lo, hi);
      if (m == null) meanKnown = false; else mean += t.sign * (t.keep.hi ? m : t.keep.n * (lo + hi) - m);
    } else meanKnown = false;
  }
  let dist = new Map([[0, 1]]);
  for (const t of terms) {
    const d = termDist(t);
    if (!d || dist.size * d.size > 2e6) { dist = null; break; }
    const nd = new Map();
    for (const [a, p] of dist) for (const [b, q] of d) nd.set(a + b, (nd.get(a + b) || 0) + p * q);
    dist = nd;
  }
  if (dist) { mean = [...dist].reduce((a, [s, p]) => a + s * p, 0); meanKnown = true; }
  else if (!meanKnown) {
    // Exploding keep/drop, or keep/drop on huge dice: estimate by simulation with a fixed seed,
    // with fewer runs when there are many dice so it stays quick.
    const dice = terms.reduce((a, t) => a + (t.n || 0), 0);
    const N = Math.max(200, Math.min(20000, Math.floor(2e6 / Math.max(1, dice))));
    const r = mulberry(12345); let s = 0;
    for (let i = 0; i < N; i++) s += rollDice(terms, r).total;
    mean = s / N;
  }
  return { min: downOpen ? -Infinity : min, max: upOpen ? Infinity : max, mean, dist: dist ? [...dist].sort((a, b) => a[0] - b[0]) : null, exact: !!dist, meanExact: meanKnown };
}
export const chanceAtLeast = (dist, x) => (dist ? dist.filter(([s]) => s >= x).reduce((a, [, p]) => a + p, 0) : NaN);

/* ======================================================== cash counter */
// Denominations in minor units (cents). Notes and coins commonly in use.
export const CASH = {
  USD: { sym: "$", minor: 2, notes: [10000, 5000, 2000, 1000, 500, 200, 100], coins: [100, 50, 25, 10, 5, 1] },
  EUR: { sym: "€", minor: 2, notes: [50000, 20000, 10000, 5000, 2000, 1000, 500], coins: [200, 100, 50, 20, 10, 5, 2, 1] },
  GBP: { sym: "£", minor: 2, notes: [5000, 2000, 1000, 500], coins: [200, 100, 50, 20, 10, 5, 2, 1] },
  CAD: { sym: "$", minor: 2, notes: [10000, 5000, 2000, 1000, 500], coins: [200, 100, 25, 10, 5] },
  AUD: { sym: "$", minor: 2, notes: [10000, 5000, 2000, 1000, 500], coins: [200, 100, 50, 20, 10, 5] },
  NZD: { sym: "$", minor: 2, notes: [10000, 5000, 2000, 1000, 500], coins: [200, 100, 50, 20, 10] },
  CHF: { sym: "Fr.", minor: 2, notes: [100000, 20000, 10000, 5000, 2000, 1000], coins: [500, 200, 100, 50, 20, 10, 5] },
  INR: { sym: "₹", minor: 2, notes: [50000, 20000, 10000, 5000, 2000, 1000], coins: [2000, 1000, 500, 200, 100] },
  JPY: { sym: "¥", minor: 0, notes: [10000, 5000, 2000, 1000], coins: [500, 100, 50, 10, 5, 1] },
  MXN: { sym: "$", minor: 2, notes: [100000, 50000, 20000, 10000, 5000, 2000], coins: [2000, 1000, 500, 200, 100, 50] },
  ZAR: { sym: "R", minor: 2, notes: [20000, 10000, 5000, 2000, 1000], coins: [500, 200, 100, 50, 20, 10] },
  SEK: { sym: "kr", minor: 2, notes: [100000, 50000, 20000, 10000, 5000, 2000], coins: [1000, 500, 200, 100] },
};
// counts: { "n:2000": 3, "c:25": 4 } → totals in minor units (exact integers, no float drift).
export function cashTotal(cur, counts) {
  const c = CASH[cur];
  if (!c) return null;
  const rows = [];
  let total = 0, pieces = 0;
  for (const [kind, list] of [["n", c.notes], ["c", c.coins]]) for (const v of list) {
    const raw = counts[`${kind}:${v}`];
    const n = Number.isFinite(Number(raw)) && Number(raw) > 0 ? Math.min(1e7, Math.floor(Number(raw))) : 0;
    total += n * v; pieces += n;
    rows.push({ kind, value: v, count: n, sub: n * v });
  }
  return { rows, total, pieces };
}
export function fmtMinor(units, cur) {
  const c = CASH[cur] || { minor: 2, sym: "" };
  if (!Number.isFinite(units)) return "—";
  const neg = units < 0, a = Math.abs(units);
  const major = Math.floor(a / 10 ** c.minor), minor = a % 10 ** c.minor;
  const s = major.toLocaleString("en-US") + (c.minor ? "." + String(minor).padStart(c.minor, "0") : "");
  return (neg ? "−" : "") + c.sym + s;
}
// How small coins are written: 50p, 50 c, 50c, 50 Rp…
const MINOR_SIGN = { EUR: " c", GBP: "p", ZAR: "c", CHF: " Rp.", AUD: "c", NZD: "c", INR: " p", SEK: " öre" };
export const denomLabel = (v, cur) => { const c = CASH[cur]; return v >= 10 ** c.minor ? c.sym + (v / 10 ** c.minor).toLocaleString("en-US") : `${v}${c.minor ? (MINOR_SIGN[cur] ?? "¢") : ""}`; };
// Parse a typed money amount ("1,234.50") to minor units, or NaN.
export function toMinor(s, cur) {
  // Same reading rules as every other FreeTools number box ("1,234.50", "1.234,50", "250,00"), then exact
  // minor units: more decimals than the currency has is an error, not a silent rounding.
  const c = CASH[cur] || { minor: 2 };
  const t = String(s ?? "").trim().replace(/^([+-]?)[^\d.,+-]+/, "$1").replace(/[^\d.,]+$/, "");
  if (!/\d/.test(t)) return NaN;
  const n = parseNum(t), v = Math.round(n * 10 ** c.minor);
  if (!Number.isFinite(n) || Math.abs(n * 10 ** c.minor - v) > 1e-6 * Math.max(1, Math.abs(v))) return NaN;
  return Number.isSafeInteger(v) ? v || 0 : NaN;
}

/* ========================================================= word search */
const DIRS = { E: [0, 1], S: [1, 0], SE: [1, 1], NE: [-1, 1], W: [0, -1], N: [-1, 0], NW: [-1, -1], SW: [1, -1] };
export const cleanWord = (w) => String(w).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z]/g, "");
export function wordSearch(words, { size = 12, diagonal = true, backwards = false, rng = secureRandom } = {}) {
  size = Math.max(5, Math.min(30, Math.floor(size) || 12));
  const all = [...new Set((Array.isArray(words) ? words : []).map(cleanWord).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length);
  const list = all.slice(0, 60);
  const dirs = ["E", "S", ...(diagonal ? ["SE", "NE"] : []), ...(backwards ? ["W", "N", ...(diagonal ? ["NW", "SW"] : [])] : [])];
  const grid = Array.from({ length: size }, () => new Array(size).fill(""));
  // Words past the 60-word limit are reported as skipped, never dropped silently.
  const placed = [], skipped = all.slice(60);
  for (const w of list) {
    if (w.length > size) { skipped.push(w); continue; }
    let done = false;
    const tries = [];
    for (const d of dirs) for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) tries.push([d, r, c]);
    for (const [d, r, c] of shuffle(tries, rng)) {
      const [dr, dc] = DIRS[d];
      const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
      if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
      let ok = true;
      for (let i = 0; i < w.length && ok; i++) { const g = grid[r + dr * i][c + dc * i]; if (g && g !== w[i]) ok = false; }
      if (!ok) continue;
      for (let i = 0; i < w.length; i++) grid[r + dr * i][c + dc * i] = w[i];
      placed.push({ word: w, r, c, dir: d });
      done = true; break;
    }
    if (!done) skipped.push(w);
  }
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const solution = grid.map((row) => row.map((x) => x || "."));
  for (const row of grid) for (let c = 0; c < size; c++) if (!row[c]) row[c] = A[Math.floor(rng() * 26)];
  return { grid, solution, placed, skipped, size };
}
export function readWord(grid, { r, c, dir, word }) {
  const [dr, dc] = DIRS[dir];
  let s = "";
  for (let i = 0; i < word.length; i++) s += grid[r + dr * i]?.[c + dc * i] ?? "";
  return s;
}
