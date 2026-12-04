// FreeTools round 6, everyday helpers (pure, unit-tested in tests/r6-life.test.mjs):
// gift-exchange draw, bingo cards and caller, dice notation, cash counting and
// word-search puzzles. Every function takes an optional rng() for repeatable tests.

export function mulberry(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Secure random in [0, 1) where crypto exists.
export const secureRandom = () => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch { return Math.random(); } };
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
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = /^\s*(.+?)\s*(?:>|->|→|!=|x)\s*(.+?)\s*$/.exec(line);
    if (!m) continue;
    const a = by.get(m[1].toLowerCase()), b = by.get(m[2].toLowerCase());
    if (a && b) out.push([a, b]); else unknown.push(line.trim());
  }
  return { pairs: out, unknown };
}
// Returns [{ giver, receiver }] or null when no draw is possible. Backtracking over a shuffled order,
// so every valid draw can come out; one big cycle is preferred (nobody swaps gifts with each other) when possible.
export function drawGifts(people, { exclude = [], noSwaps = true, rng = secureRandom } = {}) {
  const n = people.length;
  if (n < 2 || n > 500) return null;
  const banned = new Set(exclude.map(([a, b]) => a.toLowerCase() + "\u0000" + b.toLowerCase()));
  const can = (g, r) => g !== r && people[g].group !== people[r].group && !banned.has(people[g].name.toLowerCase() + "\u0000" + people[r].name.toLowerCase());
  const tryDraw = (avoidSwaps) => {
    const order = shuffle([...Array(n).keys()], rng);
    const recv = new Array(n).fill(-1), taken = new Array(n).fill(false);
    let steps = 0;
    const go = (k) => {
      if (++steps > 200000) return false;
      if (k === n) return true;
      const g = order[k];
      for (const r of shuffle([...Array(n).keys()], rng)) {
        if (taken[r] || !can(g, r)) continue;
        if (avoidSwaps && n > 2 && recv[r] === g) continue;
        recv[g] = r; taken[r] = true;
        if (go(k + 1)) return true;
        recv[g] = -1; taken[r] = false;
      }
      return false;
    };
    return go(0) ? recv : null;
  };
  const recv = (noSwaps && tryDraw(true)) || tryDraw(false);
  return recv ? recv.map((r, g) => ({ giver: people[g].name, receiver: people[r].name })) : null;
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
    if (t.n * faces.length > 20000) return null;
    let d = new Map([[0, 1]]);
    for (let i = 0; i < t.n; i++) {
      const nd = new Map();
      for (const [s, p] of d) for (const f of faces) nd.set(s + f, (nd.get(s + f) || 0) + p / faces.length);
      d = nd;
    }
    return new Map([...d].map(([s, p]) => [t.sign * s, p]));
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
export function diceStats(terms) {
  let min = 0, max = 0, mean = 0, unbounded = false;
  for (const t of terms) {
    if (t.k !== undefined) { min += t.sign * t.k; max += t.sign * t.k; mean += t.sign * t.k; continue; }
    const lo = t.sides === "F" ? -1 : 1, hi = t.sides === "F" ? 1 : t.sides, c = t.keep ? t.keep.n : t.n;
    if (t.explode) { unbounded = true; t.sign > 0 ? (min += c * lo) : (max -= c * lo); }
    else if (t.sign > 0) { min += c * lo; max += c * hi; } else { min -= c * hi; max -= c * lo; }
    if (!t.keep) mean += t.sign * t.n * (t.sides === "F" ? 0 : t.explode ? ((t.sides + 1) / 2) * (t.sides / (t.sides - 1)) : (t.sides + 1) / 2);
  }
  let dist = new Map([[0, 1]]);
  for (const t of terms) {
    const d = termDist(t);
    if (!d || dist.size * d.size > 4e6) { dist = null; break; }
    const nd = new Map();
    for (const [a, p] of dist) for (const [b, q] of d) nd.set(a + b, (nd.get(a + b) || 0) + p * q);
    dist = nd;
  }
  if (dist) mean = [...dist].reduce((a, [s, p]) => a + s * p, 0);
  else if (terms.some((t) => t.keep)) {
    // Keep/drop on many dice: estimate the mean by simulation with a fixed seed.
    const r = mulberry(12345); let s = 0; const N = 20000;
    for (let i = 0; i < N; i++) s += rollDice(terms, r).total;
    mean = s / N;
  }
  return { min, max: unbounded ? Infinity : max, mean, dist: dist ? [...dist].sort((a, b) => a[0] - b[0]) : null, exact: !!dist };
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
export const denomLabel = (v, cur) => { const c = CASH[cur]; return v >= 10 ** c.minor ? c.sym + (v / 10 ** c.minor).toLocaleString("en-US") : `${v}${c.minor ? (cur === "EUR" ? " c" : cur === "GBP" ? "p" : "¢") : ""}`; };
// Parse a typed money amount ("1,234.50") to minor units, or NaN.
export function toMinor(s, cur) {
  const c = CASH[cur] || { minor: 2 };
  const t = String(s ?? "").trim().replace(/[\s,_]/g, "").replace(/^[^\d.-]+/, "");
  if (!/^-?\d*(\.\d*)?$/.test(t) || !/\d/.test(t)) return NaN;
  const [i, f = ""] = t.replace("-", "").split(".");
  if (f.length > c.minor) return NaN;
  const v = Number(i || 0) * 10 ** c.minor + Number((f + "00").slice(0, c.minor) || 0);
  return Number.isSafeInteger(v) ? (t.startsWith("-") ? -v : v) : NaN;
}

/* ========================================================= word search */
const DIRS = { E: [0, 1], S: [1, 0], SE: [1, 1], NE: [-1, 1], W: [0, -1], N: [-1, 0], NW: [-1, -1], SW: [1, -1] };
export const cleanWord = (w) => String(w).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z]/g, "");
export function wordSearch(words, { size = 12, diagonal = true, backwards = false, rng = secureRandom } = {}) {
  size = Math.max(5, Math.min(30, Math.floor(size) || 12));
  const list = [...new Set(words.map(cleanWord).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length).slice(0, 60);
  const dirs = ["E", "S", ...(diagonal ? ["SE", "NE"] : []), ...(backwards ? ["W", "N", ...(diagonal ? ["NW", "SW"] : [])] : [])];
  const grid = Array.from({ length: size }, () => new Array(size).fill(""));
  const placed = [], skipped = [];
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
