// Calendar and time-zone maths for FreeTools' clock tools: zone offsets via
// Intl, wall-clock time in a zone → UTC, zone search by city / abbreviation,
// ISO and US week numbers, month grids and HIIT plans. Pure functions; dates
// for calendar maths are UTC-midnight milliseconds (no local-time surprises).

export const DAY = 86400000;

/* -------------------------------------------------------------- time zones */
const dtfCache = new Map();
function dtf(tz) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" });
    dtfCache.set(tz, f);
  }
  return f;
}
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
// Wall-clock parts of an instant in a zone.
export function zoneParts(tz, ms) {
  const p = {};
  for (const x of dtf(tz).formatToParts(new Date(ms))) if (x.type !== "literal") p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour % 24, mm: +p.minute, ss: +p.second, wd: WD[p.weekday] };
}
// Minutes east of UTC for `tz` at instant `ms` (e.g. +330 for India).
export function zoneOffset(tz, ms = Date.now()) {
  try {
    const p = zoneParts(tz, ms);
    return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - Math.floor(ms / 1000) * 1000) / 60000);
  } catch { return 0; }
}
// The instant when the wall clock in `tz` shows y-m-d hh:mm (m is 1-based).
// Times skipped by a DST jump resolve to the later offset; repeated times to the first.
export function zonedToUtc(y, m, d, hh, mm, tz) {
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const offs = [...new Set([-1, 0, 1].map((k) => zoneOffset(tz, wall + k * DAY)))];
  const ok = offs.map((o) => wall - o * 60000).filter((t) => { const p = zoneParts(tz, t); return Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm) === wall; });
  if (ok.length) return Math.min(...ok);
  return wall - Math.min(...offs) * 60000; // in a DST gap: read it with the standard (smaller) offset
}
export function offsetLabel(min) {
  const s = min < 0 ? "−" : "+", a = Math.abs(min);
  return `UTC${s}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`;
}
// Is daylight saving in effect? (Offset larger than the smaller of January's and July's.)
export function isDST(tz, ms = Date.now()) {
  const y = new Date(ms).getUTCFullYear();
  const jan = zoneOffset(tz, Date.UTC(y, 0, 1)), jul = zoneOffset(tz, Date.UTC(y, 6, 1));
  return jan !== jul && zoneOffset(tz, ms) === Math.max(jan, jul);
}
export const observesDST = (tz, year = new Date().getUTCFullYear()) => zoneOffset(tz, Date.UTC(year, 0, 1)) !== zoneOffset(tz, Date.UTC(year, 6, 1));

// Common abbreviations and names → a representative zone.
export const ZONE_ALIASES = {
  utc: "UTC", gmt: "UTC", z: "UTC", zulu: "UTC",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago",
  est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York",
  akst: "America/Anchorage", akdt: "America/Anchorage", hst: "Pacific/Honolulu", hawaii: "Pacific/Honolulu",
  ast: "America/Halifax", adt: "America/Halifax", nst: "America/St_Johns", ndt: "America/St_Johns",
  bst: "Europe/London", wet: "Europe/Lisbon", west: "Europe/Lisbon", ist: "Asia/Kolkata", irish: "Europe/Dublin",
  cet: "Europe/Paris", cest: "Europe/Paris", eet: "Europe/Athens", eest: "Europe/Athens", msk: "Europe/Moscow",
  gst: "Asia/Dubai", pkt: "Asia/Karachi", npt: "Asia/Kathmandu", bdt: "Asia/Dhaka", ict: "Asia/Bangkok", wib: "Asia/Jakarta",
  sgt: "Asia/Singapore", hkt: "Asia/Hong_Kong", pht: "Asia/Manila", awst: "Australia/Perth", jst: "Asia/Tokyo", kst: "Asia/Seoul",
  acst: "Australia/Adelaide", acdt: "Australia/Adelaide", aest: "Australia/Sydney", aedt: "Australia/Sydney",
  nzst: "Pacific/Auckland", nzdt: "Pacific/Auckland", sast: "Africa/Johannesburg", cat: "Africa/Maputo", eat: "Africa/Nairobi", wat: "Africa/Lagos",
  brt: "America/Sao_Paulo", art: "America/Argentina/Buenos_Aires", clt: "America/Santiago", cot: "America/Bogota", pet: "America/Lima",
  india: "Asia/Kolkata", china: "Asia/Shanghai", japan: "Asia/Tokyo", korea: "Asia/Seoul", uk: "Europe/London", germany: "Europe/Berlin",
  france: "Europe/Paris", spain: "Europe/Madrid", italy: "Europe/Rome", russia: "Europe/Moscow", brazil: "America/Sao_Paulo", mexico: "America/Mexico_City",
  "new york": "America/New_York", "los angeles": "America/Los_Angeles", "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles",
  "washington": "America/New_York", boston: "America/New_York", miami: "America/New_York", atlanta: "America/New_York", dallas: "America/Chicago",
  houston: "America/Chicago", "las vegas": "America/Los_Angeles", beijing: "Asia/Shanghai", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata",
  mumbai: "Asia/Kolkata", bangalore: "Asia/Kolkata", bengaluru: "Asia/Kolkata", hyderabad: "Asia/Kolkata", chennai: "Asia/Kolkata",
  "ho chi minh": "Asia/Ho_Chi_Minh", saigon: "Asia/Ho_Chi_Minh", "hanoi": "Asia/Bangkok", munich: "Europe/Berlin", frankfurt: "Europe/Berlin",
  barcelona: "Europe/Madrid", milan: "Europe/Rome", geneva: "Europe/Zurich", "tel aviv": "Asia/Jerusalem", "abu dhabi": "Asia/Dubai",
  kathmandu: "Asia/Kathmandu", nepal: "Asia/Kathmandu", kolkata: "Asia/Kolkata", calcutta: "Asia/Kolkata", kyiv: "Europe/Kyiv", kiev: "Europe/Kyiv", yangon: "Asia/Yangon",
  adelaide: "Australia/Adelaide", darwin: "Australia/Darwin", "st johns": "America/St_Johns", newfoundland: "America/St_Johns", tehran: "Asia/Tehran", iran: "Asia/Tehran", kabul: "Asia/Kabul",
  "cape town": "Africa/Johannesburg", melbourne: "Australia/Melbourne", brisbane: "Australia/Brisbane", "rio de janeiro": "America/Sao_Paulo",
};
// Browsers still list some zones under their old names (Asia/Calcutta, Europe/Kiev...).
export const LEGACY_ZONES = { "Asia/Calcutta": "Asia/Kolkata", "Asia/Katmandu": "Asia/Kathmandu", "Asia/Saigon": "Asia/Ho_Chi_Minh", "Asia/Rangoon": "Asia/Yangon",
  "Europe/Kiev": "Europe/Kyiv", "America/Godthab": "America/Nuuk", "Africa/Asmera": "Africa/Asmara", "Atlantic/Faeroe": "Atlantic/Faroe", "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei", "Pacific/Enderbury": "Pacific/Kanton", "America/Buenos_Aires": "America/Argentina/Buenos_Aires", "Asia/Dacca": "Asia/Dhaka", "Asia/Thimbu": "Asia/Thimphu",
  "Asia/Ulan_Bator": "Asia/Ulaanbaatar", "Asia/Ujung_Pandang": "Asia/Makassar", "America/Indianapolis": "America/Indiana/Indianapolis", "America/Louisville": "America/Kentucky/Louisville" };
const zoneOk = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } };
export const modernZone = (tz) => (LEGACY_ZONES[tz] && zoneOk(LEGACY_ZONES[tz]) ? LEGACY_ZONES[tz] : tz);
const FALLBACK_ZONES = ["UTC", "Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Moscow", "Africa/Cairo", "Africa/Lagos", "Africa/Johannesburg", "Asia/Dubai", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Shanghai", "Asia/Tokyo", "Asia/Singapore", "Australia/Adelaide", "Australia/Sydney", "Pacific/Auckland", "America/St_Johns", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo", "America/Mexico_City", "America/Toronto"];
// Every zone this browser knows, with modern names, UTC first.
export function allZones() {
  let z;
  try { z = Intl.supportedValuesOf("timeZone"); } catch { return FALLBACK_ZONES.slice(); }
  z = [...new Set(z.map(modernZone))].filter((x) => x !== "UTC").sort();
  return ["UTC", ...z];
}
export const localZone = () => { try { return modernZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"); } catch { return "UTC"; } };
export const cityOf = (tz) => (tz === "UTC" ? "UTC" : tz.split("/").pop().replace(/_/g, " "));
export const regionOf = (tz) => (tz.includes("/") ? tz.split("/").slice(0, -1).join(" / ").replace(/_/g, " ") : "");
const fold = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Rank zones for a query: alias hits first, then city prefix, city contains, region/zone contains.
export function searchZones(q, zones) {
  const s = fold(q).trim();
  if (!s) return [];
  const out = new Map();
  const alias = ZONE_ALIASES[s];
  if (alias) out.set(alias, 100);
  for (const [k, z] of Object.entries(ZONE_ALIASES)) if (k.length > 3 && k.startsWith(s) && !out.has(z)) out.set(z, 60);
  for (const z of zones) {
    const c = fold(cityOf(z)), full = fold(z.replace(/_/g, " "));
    const sc = c === s ? 90 : c.startsWith(s) ? 70 : c.includes(s) ? 40 : full.includes(s) ? 20 : 0;
    if (sc && (out.get(z) || 0) < sc) out.set(z, sc);
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([z]) => z);
}

/* ---------------------------------------------------------------- weeks */
// d: UTC-midnight ms (or Date / "YYYY-MM-DD").
export function toDay(d) {
  if (typeof d === "string") { const [y, m, dd] = d.split("-").map(Number); const t = new Date(Date.UTC(2000, 0, 1)); t.setUTCFullYear(y, m - 1, dd); return t.getTime(); }
  if (d instanceof Date) return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.floor(d / DAY) * DAY;
}
export const isoDate = (t) => new Date(t).toISOString().slice(0, 10);
export const weekdayOf = (t) => new Date(t).getUTCDay();
export function isoWeek(d) {
  const t = toDay(d), wd = (weekdayOf(t) + 6) % 7; // Mon=0
  const thu = t + (3 - wd) * DAY, y = new Date(thu).getUTCFullYear();
  return { year: y, week: 1 + Math.floor((thu - Date.UTC(y, 0, 1)) / (7 * DAY)), day: wd + 1 };
}
export const isoWeekString = (d) => { const w = isoWeek(d); return `${w.year}-W${String(w.week).padStart(2, "0")}-${w.day}`; };
// Monday and Sunday of ISO week `week` of `year`.
export function isoWeekRange(year, week) {
  const jan4 = Date.UTC(year, 0, 4), mon1 = jan4 - ((weekdayOf(jan4) + 6) % 7) * DAY;
  const start = mon1 + (week - 1) * 7 * DAY;
  return { start, end: start + 6 * DAY };
}
export const weeksInYear = (year) => isoWeek(Date.UTC(year, 11, 28)).week;
// US-style week: weeks start on Sunday; the week containing January 1 is week 1.
export function usWeek(d) {
  const t = toDay(d), y = new Date(t).getUTCFullYear(), jan1 = Date.UTC(y, 0, 1);
  return 1 + Math.floor(((t - jan1) / DAY + weekdayOf(jan1)) / 7);
}
export const dayOfYear = (d) => { const t = toDay(d); return 1 + Math.round((t - Date.UTC(new Date(t).getUTCFullYear(), 0, 1)) / DAY); };

// Rows of 7 days covering month `m` (0-based) of `y`; weekStart 0=Sun, 1=Mon, 6=Sat.
export function monthGrid(y, m, weekStart = 1) {
  const first = Date.UTC(y, m, 1), lead = (weekdayOf(first) - weekStart + 7) % 7;
  const start = first - lead * DAY, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const rows = Math.ceil((lead + days) / 7), weeks = [];
  for (let r = 0; r < rows; r++) {
    const cells = [];
    for (let c = 0; c < 7; c++) { const t = start + (r * 7 + c) * DAY; cells.push({ t, day: new Date(t).getUTCDate(), inMonth: new Date(t).getUTCMonth() === m, wd: weekdayOf(t) }); }
    // ISO week of the row = week of its Monday (or the first in-month day's week when the row has no Monday in range).
    const mon = cells.find((x) => x.wd === 1) || cells[0];
    weeks.push({ week: isoWeek(mon.t).week, cells });
  }
  return weeks;
}

/* ---------------------------------------------------------- HIIT plans */
// "1:30", "90", "1m 30s", "2m" → seconds.
export function parseSecs(s) {
  s = String(s ?? "").trim().toLowerCase();
  if (!s) return 0;
  let m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (m) return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
  m = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec)?)?$/.exec(s);
  if (m && (m[1] || m[2] || m[3])) return Math.round((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0));
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : NaN;
}
export const fmtSecs = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
// cfg: { warm, work, rest, rounds, sets, setRest, cool } (seconds / counts) → phases.
export function hiitPlan(cfg) {
  const out = [], rounds = Math.max(1, cfg.rounds | 0), sets = Math.max(1, cfg.sets | 0);
  if (cfg.warm > 0) out.push({ kind: "warm", dur: cfg.warm, round: 0, set: 0 });
  for (let s = 1; s <= sets; s++) {
    for (let r = 1; r <= rounds; r++) {
      if (cfg.work > 0) out.push({ kind: "work", dur: cfg.work, round: r, set: s });
      if (cfg.rest > 0 && r < rounds) out.push({ kind: "rest", dur: cfg.rest, round: r, set: s });
    }
    if (s < sets && cfg.setRest > 0) out.push({ kind: "setrest", dur: cfg.setRest, round: rounds, set: s });
  }
  if (cfg.cool > 0) out.push({ kind: "cool", dur: cfg.cool, round: 0, set: 0 });
  return out;
}

/* ------------------------------------------------------------- misc */
export const TEMPOS = [[24, "Larghissimo"], [40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [92, "Andante"], [108, "Andantino"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"], [Infinity, "Prestissimo"]];
export const tempoName = (bpm) => (Number.isFinite(bpm) ? TEMPOS.find(([max]) => bpm < max)[1] : "");
// Average BPM from tap times (ms); ignores taps more than 2 s apart.
export function tapBpm(taps) {
  const t = taps.slice(-6), gaps = [];
  for (let i = 1; i < t.length; i++) { const g = t[i] - t[i - 1]; if (g > 0 && g < 2000) gaps.push(g); }
  if (!gaps.length) return null;
  return Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
}
// Chess clock: time left after a move took `used` ms, by timing mode.
export function chessAfterMove(left, used, { mode = "fischer", inc = 0 } = {}) {
  const ms = inc * 1000;
  if (mode === "fischer") return left - used + ms;
  if (mode === "bronstein") return left - used + Math.min(used, ms);
  if (mode === "delay") return left - Math.max(0, used - ms);
  return left - used;
}
