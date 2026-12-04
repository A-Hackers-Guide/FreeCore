// FreeTools round 3 (play): pure helpers for the maths trainer, teams,
// tournaments, durations and download times (tested in tests/play.test.mjs).

/* ------------------------------------------------------------ maths quiz */
// rnd(n) → integer 0..n-1 (pass a secure one from lib/secrets.js).
const between = (rnd, a, b) => a + rnd(b - a + 1);
export const QUIZ_OPS = { add: "+", sub: "−", mul: "×", div: "÷" };
export function quizQuestion({ ops = ["add", "sub", "mul", "div"], level = 1, table = 0 } = {}, rnd) {
  const op = ops[rnd(ops.length)] || "add";
  let a, b, answer;
  if (op === "add" || op === "sub") {
    const [lo, hi] = level === 1 ? [1, 10] : level === 2 ? [2, 50] : [10, 250];
    a = between(rnd, lo, hi); b = between(rnd, lo, hi);
    if (op === "sub" && level < 3 && b > a) [a, b] = [b, a];
    answer = op === "add" ? a + b : a - b;
  } else {
    const [lo1, hi1, lo2, hi2] = level === 1 ? [1, 5, 1, 10] : level === 2 ? [2, 12, 2, 12] : [3, 20, 4, 25];
    let x = table || between(rnd, lo1, hi1), y = between(rnd, lo2, hi2);
    if (!table && rnd(2)) [x, y] = [y, x];
    if (op === "mul") { a = x; b = y; answer = x * y; }
    else { const t = table || x; a = t * y; b = t; answer = y; } // exact division
  }
  return { op, a, b, answer, text: `${a} ${QUIZ_OPS[op]} ${b}` };
}

/* ------------------------------------------------------------------ teams */
// Deal captains one per team, then everyone else (already shuffled by the caller) to the smallest team.
export function makeTeams(names, nTeams, captains = []) {
  nTeams = Math.max(1, Math.min(nTeams, names.length || 1));
  const teams = Array.from({ length: nTeams }, () => []);
  const capSet = new Set(captains);
  const caps = names.filter((n) => capSet.has(n));
  const rest = names.filter((n) => !capSet.has(n));
  caps.forEach((c, i) => (i < nTeams ? teams[i].push(c) : rest.unshift(c)));
  for (const n of rest) {
    let k = 0;
    for (let i = 1; i < nTeams; i++) if (teams[i].length < teams[k].length) k = i;
    teams[k].push(n);
  }
  return teams;
}
export const teamsForSize = (count, perTeam) => Math.max(1, Math.ceil(count / Math.max(1, perTeam)));

/* ------------------------------------------------------------ tournaments */
// Circle method. Returns rounds of [a, b] pairs; b (or a) is null for a bye.
export function roundRobin(names) {
  const list = names.slice();
  if (list.length < 2) return [];
  if (list.length % 2) list.push(null);
  const n = list.length, rounds = [];
  let arr = list.slice();
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      let a = arr[i], b = arr[n - 1 - i];
      if (a === null) [a, b] = [b, a];
      if (i === 0 && r % 2) [a, b] = b === null ? [a, b] : [b, a]; // alternate "home" for the fixed player
      pairs.push([a, b]);
    }
    rounds.push(pairs);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  return rounds;
}
// Standard seeding order for a bracket of `size` (power of 2): 1,8,4,5,2,7,3,6 for 8.
export function seedOrder(size) {
  let order = [1];
  while (order.length < size) {
    const s = order.length * 2 + 1;
    order = order.flatMap((x) => [x, s - x]);
  }
  return order;
}
// Knockout bracket; names in seed order. rounds[r][m] = { a, b, winner }. Byes advance automatically.
export function knockout(names) {
  const n = names.length;
  if (n < 2) return { size: n, rounds: [] };
  let size = 1; while (size < n) size *= 2;
  const order = seedOrder(size).map((s) => (s <= n ? names[s - 1] : null));
  const rounds = [];
  const first = [];
  for (let i = 0; i < size; i += 2) first.push({ a: order[i], b: order[i + 1], winner: null });
  rounds.push(first);
  for (let m = size / 4; m >= 1; m /= 2) rounds.push(Array.from({ length: m }, () => ({ a: null, b: null, winner: null })));
  const br = { size, rounds };
  first.forEach((mt, i) => { if (mt.a !== null && mt.b === null) setWinner(br, 0, i, mt.a); else if (mt.b !== null && mt.a === null) setWinner(br, 0, i, mt.b); });
  return br;
}
export const isBye = (mt) => (mt.a === null) !== (mt.b === null);
// Set (or change) a winner and push it into the next round; later results that depended on it are cleared.
export function setWinner(br, r, m, who) {
  const mt = br.rounds[r][m];
  if (who !== mt.a && who !== mt.b) return br;
  mt.winner = who;
  let rr = r, mm = m, val = who;
  while (rr + 1 < br.rounds.length) {
    const next = br.rounds[rr + 1][mm >> 1];
    const side = mm % 2 ? "b" : "a";
    if (next[side] === val) break;
    const old = next[side];
    next[side] = val;
    if (next.winner !== null && next.winner === old) { next.winner = null; val = null; rr++; mm >>= 1; continue; }
    break;
  }
  return br;
}
export const champion = (br) => (br.rounds.length ? br.rounds[br.rounds.length - 1][0].winner : null);
export function roundName(r, total) {
  const left = total - r;
  return left === 1 ? "Final" : left === 2 ? "Semi-finals" : left === 3 ? "Quarter-finals" : `Round ${r + 1}`;
}

/* -------------------------------------------------------------- durations */
// One duration in seconds (signed). "1:30" = 1 h 30 min, "1:30:15", "45m", "2h 15m", "1.5h", "90s", "1d 2h"; a bare number = minutes.
export function parseDur(s) {
  s = String(s).trim().toLowerCase().replace(/,/g, ".");
  if (!s) return NaN;
  let sign = 1;
  if (/^[-−]/.test(s)) { sign = -1; s = s.slice(1).trim(); }
  else if (s[0] === "+") s = s.slice(1).trim();
  let m;
  if ((m = /^(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(s))) return sign * (+m[1] * 3600 + +m[2] * 60 + (m[3] ? +m[3] : 0));
  if (/^\d+(\.\d+)?$/.test(s)) return sign * parseFloat(s) * 60;
  const re = /(\d+(?:\.\d+)?)\s*(d|days?|h|hr|hrs|hours?|m|min|mins|minutes?|s|sec|secs|seconds?)\b/g;
  let total = 0, used = "";
  while ((m = re.exec(s))) {
    const v = parseFloat(m[1]), u = m[2][0];
    total += v * (u === "d" ? 86400 : u === "h" ? 3600 : u === "m" ? 60 : 1);
    used += m[0];
  }
  if (!used || s.replace(re, "").replace(/\s|and/g, "")) return NaN;
  return sign * total;
}
export function sumDurations(text) {
  const lines = String(text).split(/\n/).map((l) => l.trim()).filter(Boolean).map((line) => ({ line, secs: parseDur(line) }));
  const total = lines.reduce((a, l) => a + (Number.isFinite(l.secs) ? l.secs : 0), 0);
  return { lines, total, bad: lines.filter((l) => !Number.isFinite(l.secs)).length };
}
// 8100 → "2:15:00" (hours keep counting past 24).
export function fmtHMS(sec) {
  const neg = sec < 0;
  let s = Math.round(Math.abs(sec) * 1000) / 1000;
  const hh = Math.floor(s / 3600); s -= hh * 3600;
  const mm = Math.floor(s / 60); s -= mm * 60;
  const ss = Number.isInteger(s) ? String(s).padStart(2, "0") : s.toFixed(3).replace(/0+$/, "").padStart(6, "0");
  return `${neg ? "−" : ""}${hh}:${String(mm).padStart(2, "0")}:${ss}`;
}
export function fmtWords(sec) {
  const neg = sec < 0; let s = Math.round(Math.abs(sec));
  const d = Math.floor(s / 86400); s %= 86400;
  const hh = Math.floor(s / 3600); s %= 3600;
  const mm = Math.floor(s / 60); s %= 60;
  const parts = [d && `${d} d`, hh && `${hh} h`, mm && `${mm} min`, (s || (!d && !hh && !mm)) && `${s} s`].filter(Boolean);
  return (neg ? "−" : "") + parts.join(" ");
}
// "22:00", "6:30 pm", "0630" → minutes after midnight.
export function parseClockTime(s) {
  s = String(s).trim().toLowerCase();
  const m = /^(\d{1,2})(?::?(\d{2}))?(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(s);
  if (!m) return NaN;
  let hh = +m[1]; const mm = m[2] ? +m[2] : 0, ss = m[3] ? +m[3] : 0;
  if (m[4]) { if (hh < 1 || hh > 12) return NaN; if (m[4][0] === "p" && hh < 12) hh += 12; if (m[4][0] === "a" && hh === 12) hh = 0; }
  if (hh > 24 || mm > 59 || ss > 59 || (hh === 24 && (mm || ss))) return NaN;
  return hh * 60 + mm + ss / 60;
}
// Minutes from a to b, wrapping past midnight.
export function clockDiff(a, b) {
  const x = parseClockTime(a), y = parseClockTime(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
  return ((y - x) % 1440 + 1440) % 1440;
}

/* ----------------------------------------------------------- downloads */
export const SIZE_UNITS = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
// bits per second
export const SPEED_UNITS = { bps: 1, kbps: 1e3, Mbps: 1e6, Gbps: 1e9, "B/s": 8, "kB/s": 8e3, "MB/s": 8e6, "GB/s": 8e9 };
export function downloadSeconds(bytes, bitsPerSec, overheadPct = 0) {
  const eff = bitsPerSec * (1 - Math.min(99, Math.max(0, overheadPct)) / 100);
  return eff > 0 ? (bytes * 8) / eff : Infinity;
}
export function speedNeeded(bytes, seconds, overheadPct = 0) {
  if (!(seconds > 0)) return Infinity;
  return (bytes * 8) / seconds / (1 - Math.min(99, Math.max(0, overheadPct)) / 100);
}
