// One instant in many date/time formats, and the reverse (auto-detecting the
// input). All maths in UTC milliseconds; BigInt where precision matters.

export const EPOCHS = {
  filetime: 11644473600000n, // 1601-01-01 → 1970, ms
  dotnet: 62135596800000n, // 0001-01-01 → 1970, ms
  cocoa: 978307200000, // 2001-01-01
  gps: 315964800000, // 1980-01-06
};
export const GPS_LEAP = 18; // GPS is ahead of UTC by 18 s (since 2017)

const pad = (n, l = 2) => String(Math.trunc(Math.abs(n))).padStart(l, "0");
// ISO 8601 years: 4 digits for 0000-9999, otherwise signed and 6 digits.
const yr = (y) => (y >= 0 && y <= 9999 ? pad(y, 4) : (y < 0 ? "-" : "+") + pad(y, 6));
const MAX_MS = 8.64e15; // the range of a JavaScript Date
export function zoneOffset(tz, ms) {
  if (!tz || tz === "UTC") return 0;
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(ms)).filter((x) => x.type !== "literal").map((x) => [x.type, +x.value]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000);
  } catch { return 0; }
}
const offStr = (m, colon = true) => (m === 0 && !colon ? "+0000" : `${m < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(m) / 60))}${colon ? ":" : ""}${pad(Math.abs(m) % 60)}`);
// Wall-clock parts of `ms` at a fixed offset (minutes).
function wall(ms, off) { const d = new Date(ms + off * 60000); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds(), dow: d.getUTCDay() }; }
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isoWeekDate(y, m, d) {
  const t = Date.UTC(y, m - 1, d), dow = (new Date(t).getUTCDay() + 6) % 7; // Mon=0
  const thu = new Date(t + (3 - dow) * 86400000), wy = thu.getUTCFullYear();
  const week = 1 + Math.floor((thu - Date.UTC(wy, 0, 1)) / 86400000 / 7);
  return { year: wy, week, day: dow + 1 };
}
export const dayOfYear = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;

// Spreadsheet serials (wall time as UTC). The 1900 system keeps the historic fake 29 Feb 1900 (serial 60).
export function toExcel(ms, system = 1900) {
  const days = ms / 86400000;
  if (system === 1904) return days + 24107; // 1904-01-01 is 24107 days before 1970
  const s = days + 25569; // 1899-12-30 base
  return s < 61 ? s - 1 : s; // before 1 Mar 1900 the bug shifts by one
}
export function fromExcel(serial, system = 1900) {
  if (system === 1904) return (serial - 24107) * 86400000;
  const s = serial < 61 ? serial + 1 : serial;
  return (s - 25569) * 86400000;
}
export const toJulian = (ms) => ms / 86400000 + 2440587.5;
export const fromJulian = (jd) => (jd - 2440587.5) * 86400000;
export const toFiletime = (ms) => (BigInt(Math.round(ms)) + EPOCHS.filetime) * 10000n;
export const fromFiletime = (ft) => Number(BigInt(ft) / 10000n - EPOCHS.filetime);
export const toTicks = (ms) => (BigInt(Math.round(ms)) + EPOCHS.dotnet) * 10000n;
export const fromTicks = (t) => Number(BigInt(t) / 10000n - EPOCHS.dotnet);
export const toWebkit = (ms) => (BigInt(Math.round(ms)) + EPOCHS.filetime) * 1000n;
export const fromWebkit = (t) => Number(BigInt(t) / 1000n - EPOCHS.filetime);
export function toGPS(ms) { const s = (ms - EPOCHS.gps) / 1000 + GPS_LEAP; return { week: Math.floor(s / 604800), seconds: +(s - Math.floor(s / 604800) * 604800).toFixed(3), total: s }; }

export function formatAll(ms, tz = "UTC") {
  if (!(Math.abs(ms) <= MAX_MS)) throw new Error("That moment is outside the range dates can show (about 271,821 BC to AD 275,760).");
  const off = zoneOffset(tz, ms), w = wall(ms, off), u = wall(ms, 0);
  const frac = w.ms ? "." + pad(w.ms, 3) : "";
  const iw = isoWeekDate(w.y, w.mo, w.d), doy = dayOfYear(w.y, w.mo, w.d);
  const bigMs = BigInt(Math.round(ms));
  const g = toGPS(ms);
  return [
    ["iso", "ISO 8601 (UTC)", new Date(ms).toISOString()],
    ["isoz", "ISO 8601 (with offset)", `${yr(w.y)}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}:${pad(w.s)}${frac}${offStr(off)}`],
    ["rfc3339", "RFC 3339", `${yr(w.y)}-${pad(w.mo)}-${pad(w.d)} ${pad(w.h)}:${pad(w.mi)}:${pad(w.s)}${frac}${off === 0 ? "Z" : offStr(off)}`],
    ["rfc2822", "RFC 2822 (email)", `${DOW[w.dow]}, ${pad(w.d)} ${MON[w.mo - 1]} ${w.y} ${pad(w.h)}:${pad(w.mi)}:${pad(w.s)} ${offStr(off, false)}`],
    ["http", "HTTP date", `${DOW[u.dow]}, ${pad(u.d)} ${MON[u.mo - 1]} ${u.y} ${pad(u.h)}:${pad(u.mi)}:${pad(u.s)} GMT`],
    ["unix", "Unix seconds", String(Math.floor(ms / 1000))],
    ["unixms", "Unix milliseconds", String(bigMs)],
    ["unixus", "Unix microseconds", String(bigMs * 1000n)],
    ["unixns", "Unix nanoseconds", String(bigMs * 1000000n)],
    ["excel", "Spreadsheet serial (1900 system)", String(+toExcel(ms + off * 60000).toFixed(8))],
    ["excel1904", "Spreadsheet serial (1904 system)", String(+toExcel(ms + off * 60000, 1904).toFixed(8))],
    ["jd", "Julian Day", String(+toJulian(ms).toFixed(6))],
    ["mjd", "Modified Julian Day", String(+(toJulian(ms) - 2400000.5).toFixed(6))],
    ["filetime", "FILETIME (100 ns since 1601)", String(toFiletime(ms))],
    ["ldap", "LDAP / Active Directory", String(toFiletime(ms))],
    ["ticks", "Ticks (100 ns since year 1)", String(toTicks(ms))],
    ["webkit", "WebKit time (µs since 1601)", String(toWebkit(ms))],
    ["cocoa", "Cocoa reference date (s since 2001)", String(+((ms - EPOCHS.cocoa) / 1000).toFixed(3))],
    ["gps", "GPS week & seconds", `week ${g.week}, ${g.seconds} s`],
    ["isoweek", "ISO week date", `${yr(iw.year)}-W${pad(iw.week)}-${iw.day}`],
    ["ordinal", "Ordinal date", `${yr(w.y)}-${pad(doy, 3)}`],
    ["doy", "Day of year", `${doy} of ${(w.y % 4 === 0 && w.y % 100 !== 0) || w.y % 400 === 0 ? 366 : 365}`],
  ];
}

export const INPUT_KINDS = [["auto", "Auto-detect"], ["date", "Date text (ISO, RFC…)"], ["unix", "Unix seconds"], ["unixms", "Unix ms"], ["unixus", "Unix µs"], ["unixns", "Unix ns"],
  ["excel", "Spreadsheet serial (1900)"], ["excel1904", "Spreadsheet serial (1904)"], ["jd", "Julian Day"], ["mjd", "Modified Julian Day"], ["filetime", "FILETIME / LDAP"], ["ticks", "Ticks (100 ns since year 1)"],
  ["webkit", "WebKit µs"], ["cocoa", "Cocoa seconds"], ["gps", "GPS seconds"]];

const inRange = (r) => { if (!(Math.abs(r.ms) <= MAX_MS)) throw new Error("That number is outside the range dates can show (about 271,821 BC to AD 275,760)."); return r; };
// Returns { ms, kind } or throws.
export function parseAny(input, kind = "auto") {
  const s = String(input).trim();
  if (!s) throw new Error("Type a date or a number.");
  const isNum = /^-?\d+(\.\d+)?$/.test(s);
  const num = Number(s);
  const big = () => { if (!/^-?\d+$/.test(s)) throw new Error("This format needs a whole number."); return BigInt(s); };
  const byKind = {
    unix: () => num * 1000, unixms: () => num, unixus: () => Number(big() / 1000n), unixns: () => Number(big() / 1000000n),
    excel: () => fromExcel(num), excel1904: () => fromExcel(num, 1904), jd: () => fromJulian(num), mjd: () => fromJulian(num + 2400000.5),
    filetime: () => fromFiletime(big()), ticks: () => fromTicks(big()), webkit: () => fromWebkit(big()), cocoa: () => num * 1000 + EPOCHS.cocoa,
    gps: () => (num - GPS_LEAP) * 1000 + EPOCHS.gps,
  };
  if (kind !== "auto" && kind !== "date") {
    if (!isNum) throw new Error("That format needs a number.");
    return inRange({ ms: byKind[kind](), kind });
  }
  if (isNum && kind === "auto") {
    const a = Math.abs(num);
    let k;
    if (a < 100000 && /\./.test(s)) k = "excel";
    else if (a >= 2400000 && a < 2600000) k = "jd";
    else if (a < 1e11) k = "unix";
    else if (a < 1e14) k = "unixms";
    else if (a < 1e16) k = "unixus";
    else if (a < 1.7e16) k = "webkit";
    else if (a >= 1.1e17 && a < 1.8e17) k = "filetime";
    else if (a >= 5e17 && a < 7e17) k = "ticks";
    else k = "unixns";
    return inRange({ ms: byKind[k](), kind: k });
  }
  let m = /^(\d{4})-?W(\d{2})-?([1-7])?$/i.exec(s);
  if (m) {
    const y = +m[1], wk = +m[2], d = +(m[3] || 1);
    const weeks = isoWeekDate(y, 12, 28).week; // 28 December is always in the year's last ISO week
    if (wk < 1 || wk > weeks) throw new Error(`${y} has weeks 01 to ${weeks}.`);
    const jan4 = Date.UTC(y, 0, 4), dow = (new Date(jan4).getUTCDay() + 6) % 7;
    return { ms: jan4 - dow * 86400000 + ((wk - 1) * 7 + d - 1) * 86400000, kind: "isoweek" };
  }
  m = /^(\d{4})-(\d{3})$/.exec(s);
  if (m) {
    const y = +m[1], days = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
    if (+m[2] < 1 || +m[2] > days) throw new Error(`${y} has days 001 to ${days}.`);
    return { ms: Date.UTC(y, 0, 1) + (+m[2] - 1) * 86400000, kind: "ordinal" };
  }
  m = /^\/Date\((-?\d+)([+-]\d{4})?\)\/$/.exec(s);
  if (m) return { ms: +m[1], kind: "dotnetjson" };
  const t = Date.parse(s.replace(/ UTC$/i, "Z"));
  if (!Number.isFinite(t)) throw new Error("Couldn't read that. Try 2026-12-31T23:59:00Z, a Unix time, a spreadsheet serial or 2026-W53-4.");
  return { ms: t, kind: "date" };
}
