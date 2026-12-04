// FreeTools round 5: pure helpers for the round-5 tools (feels-like weather maths,
// media bitrate and print size, weighted averages, loan comparison with true APR,
// a JSON path query engine, .ics event files, speed reading, password strength
// and speed / distance / time). No DOM here, so everything is unit-tested.

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/* ------------------------------------------------------------ feels like */
export const cToF = (c) => c * 9 / 5 + 32;
export const fToC = (f) => (f - 32) * 5 / 9;
// US National Weather Service heat index (Rothfusz regression with its adjustments). °F, RH %.
export function heatIndexF(t, rh) {
  if (!fin(t) || !fin(rh)) return NaN;
  rh = Math.min(100, Math.max(0, rh));
  // NWS: the simple formula (already the average of T and Steadman's estimate) is used below 80 °F;
  // it must not be averaged with T a second time.
  const simple = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  if (simple < 80) return simple;
  let hi = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t - 0.05481717 * rh * rh
    + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
  if (rh < 13 && t >= 80 && t <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
  else if (rh > 85 && t >= 80 && t <= 87) hi += ((rh - 85) / 10) * ((87 - t) / 5);
  return hi;
}
// NWS / Environment Canada wind chill (2001). °F and mph; defined for t ≤ 50 °F and wind ≥ 3 mph.
export function windChillF(t, mph) {
  if (!fin(t) || !fin(mph)) return NaN;
  if (t > 50 || mph < 3) return t;
  const v = Math.pow(mph, 0.16);
  return 35.74 + 0.6215 * t - 35.75 * v + 0.4275 * t * v;
}
// Dew point (Magnus formula, Alduchov & Eskridge constants). °C, RH %.
export function dewPointC(t, rh) {
  if (!fin(t) || !fin(rh) || rh <= 0) return NaN;
  const a = 17.625, b = 243.04, g = Math.log(Math.min(rh, 100) / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}
export function humidityFromDew(t, td) {
  if (!fin(t) || !fin(td)) return NaN;
  const a = 17.625, b = 243.04;
  return Math.min(100, 100 * Math.exp((a * td) / (b + td) - (a * t) / (b + t)));
}
// What it feels like: wind chill when cold and windy, heat index when hot, else the air temperature. °C and km/h in, °C out.
export function feelsLike({ tempC, rh, windKmh = 0 }) {
  if (!fin(tempC)) return null;
  const tf = cToF(tempC), mph = (fin(windKmh) ? windKmh : 0) / 1.609344;
  let kind = "air", f = tf;
  if (tf <= 50 && mph >= 3) { kind = "wind chill"; f = windChillF(tf, mph); }
  else if (tf >= 80 && fin(rh)) { kind = "heat index"; f = heatIndexF(tf, rh); }
  const dew = fin(rh) ? dewPointC(tempC, rh) : NaN;
  return { feelsC: fToC(f), feelsF: f, kind, dewC: dew, comfort: comfortFromDew(dew), risk: heatRisk(kind === "heat index" ? f : NaN, kind === "wind chill" ? f : NaN) };
}
export function comfortFromDew(td) {
  if (!fin(td)) return "";
  return td < 10 ? "Dry and comfortable" : td < 13 ? "Comfortable" : td < 16 ? "Pleasant" : td < 18 ? "A little humid" : td < 21 ? "Humid" : td < 24 ? "Very humid, uncomfortable" : "Oppressive";
}
// NWS heat categories (°F) and wind-chill frostbite guidance.
export function heatRisk(hiF, wcF) {
  if (fin(hiF)) return hiF >= 125 ? "Extreme danger" : hiF >= 103 ? "Danger" : hiF >= 90 ? "Extreme caution" : hiF >= 80 ? "Caution" : "";
  if (fin(wcF)) return wcF <= -50 ? "Frostbite in under 5 minutes" : wcF <= -35 ? "Frostbite in about 10 minutes" : wcF <= -18 ? "Frostbite in about 30 minutes" : "";
  return "";
}

/* -------------------------------------------------------- bitrate / size */
// kbps = 1000 bits per second (how encoders count). Bytes out.
export function mediaSize(kbps, seconds) {
  if (!fin(kbps) || !fin(seconds) || kbps < 0 || seconds < 0) return NaN;
  return (kbps * 1000 / 8) * seconds;
}
// Video bitrate that fits `bytes` in `seconds`, leaving room for audio and ~2% container overhead.
export function videoBitrateFor(bytes, seconds, audioKbps = 0, overhead = 0.02) {
  if (!fin(bytes) || !fin(seconds) || seconds <= 0 || bytes <= 0) return NaN;
  const total = (bytes * 8 * (1 - overhead)) / seconds / 1000;
  return total - (fin(audioKbps) ? audioKbps : 0);
}
// Seconds of recording that fit in `bytes` at `kbps`.
export function durationFor(bytes, kbps) {
  if (!fin(bytes) || !fin(kbps) || kbps <= 0 || bytes < 0) return NaN;
  return (bytes * 8) / (kbps * 1000);
}

/* ------------------------------------------------------------ print size */
export function printSize(wPx, hPx, dpi) {
  if (![wPx, hPx, dpi].every((x) => fin(x) && x > 0)) return null;
  const wi = wPx / dpi, hi = hPx / dpi;
  return { wIn: wi, hIn: hi, wCm: wi * 2.54, hCm: hi * 2.54, mp: (wPx * hPx) / 1e6, quality: printQuality(dpi) };
}
export function pixelsFor(wIn, hIn, dpi) {
  if (![wIn, hIn, dpi].every((x) => fin(x) && x > 0)) return null;
  const w = Math.max(1, Math.round(wIn * dpi)), h = Math.max(1, Math.round(hIn * dpi));
  return { w, h, mp: (w * h) / 1e6 };
}
export function printQuality(dpi) {
  return dpi >= 300 ? "Excellent (photo quality)" : dpi >= 200 ? "Good" : dpi >= 150 ? "Fair: fine for posters seen from a step back" : dpi >= 100 ? "Poor up close" : "Too low: will look blurry or blocky";
}

/* ------------------------------------------------- averages and % errors */
// Values and weights as arrays; weights ≤ 0 or non-numbers are skipped.
// If the plain sum overflows (values near 1e308), a running weighted mean (a convex blend) is used instead.
export function weightedMean(values, weights) {
  let sw = 0, s = 0, mean = 0, n = 0;
  const len = Math.min(values?.length || 0, weights?.length || 0);
  for (let i = 0; i < len; i++) {
    const v = values[i], w = weights[i];
    if (!fin(v) || !fin(w) || w <= 0) continue;
    s += v * w; sw += w; n++;
    if (!fin(sw)) return null;
    const k = w / sw;
    mean = mean * (1 - k) + v * k;
  }
  if (!(sw > 0)) return null;
  const m = fin(s) ? s / sw : mean;
  return fin(m) ? { mean: m, totalWeight: sw, count: n } : null;
}
export const percentError = (measured, actual) => (fin(measured) && fin(actual) && actual !== 0 ? (Math.abs(measured - actual) / Math.abs(actual)) * 100 : NaN);
export const percentDifference = (a, b) => (fin(a) && fin(b) && a + b !== 0 ? (Math.abs(a - b) / Math.abs((a + b) / 2)) * 100 : NaN);
export const percentChange = (from, to) => (fin(from) && fin(to) && from !== 0 ? ((to - from) / Math.abs(from)) * 100 : NaN);
// "85 x 2", "85, 2", "85 2", "85 @ 20%" → [value, weight] (weight defaults to 1).
export function parseWeightedLines(text) {
  const out = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = line.trim().match(/^([+-]?[\d.]+(?:e[+-]?\d+)?)\s*(?:[x×*@,;:\s]\s*([+-]?[\d.]+(?:e[+-]?\d+)?)\s*%?)?$/i);
    if (!m) continue;
    const v = Number(m[1]), w = m[2] == null ? 1 : Number(m[2]);
    if (fin(v) && fin(w)) out.push([v, w]);
  }
  return out;
}

/* --------------------------------------------------- loans and true APR */
// Monthly payment for an amortised loan (rate in % a year, n months).
export function payment(principal, annualPct, months) {
  if (![principal, annualPct, months].every(fin) || principal < 0 || months <= 0) return NaN;
  const r = annualPct / 1200;
  return r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
}
// APR including up-front fees: the yearly rate at which (principal − fees) repays with the
// same monthly payment. Solved by bisection on the monthly rate.
export function aprWithFees(principal, annualPct, months, fees = 0) {
  const pmt = payment(principal, annualPct, months);
  const net = principal - (fin(fees) ? fees : 0);
  if (!fin(pmt) || net <= 0) return NaN;
  const pv = (r) => (r === 0 ? pmt * months : (pmt * (1 - Math.pow(1 + r, -months))) / r);
  if (pv(0) <= net) return 0;
  let lo = 0, hi = 1;
  while (pv(hi) > net && hi < 1e6) hi *= 2;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (pv(mid) > net) lo = mid; else hi = mid; }
  return ((lo + hi) / 2) * 1200;
}
export function compareLoan({ amount, rate, months, fees = 0 }) {
  const pmt = payment(amount, rate, months);
  if (!fin(pmt)) return null;
  const f = fin(fees) && fees > 0 ? fees : 0;
  const interest = pmt * months - amount;
  return { payment: pmt, interest, fees: f, totalCost: interest + f, totalPaid: pmt * months + f, apr: aprWithFees(amount, rate, months, f) };
}

/* ------------------------------------------------------------ JSON path */
// A practical JSONPath subset: $, .key, ['key'], [0], [-1], [*], .*, ..key, ..*, [a,b],
// [start:end:step] and filters [?(@.price < 10)], [?(@.tag == 'x')], [?(@.isbn)].
// Returns [{ path, value }]. Throws Error with a readable message on bad syntax.
export function jsonPath(data, expr) {
  const src = String(expr ?? "").trim();
  if (!src || src === "$") return [{ path: "$", value: data }];
  if (src.length > 2000) throw new Error("That path is too long.");
  const tokens = tokenizePath(src.startsWith("$") ? src.slice(1) : src.startsWith(".") || src.startsWith("[") ? src : "." + src);
  let nodes = [{ path: "$", value: data }];
  for (const tk of tokens) {
    const next = [];
    for (const n of nodes) applyToken(tk, n, next);
    nodes = next;
    if (nodes.length > 100000) throw new Error("Too many matches (over 100,000). Make the path more specific.");
  }
  return nodes;
}
const keyPath = (p, k) => (typeof k === "number" ? `${p}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `${p}.${k}` : `${p}['${String(k).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}']`);
function children(n) {
  const v = n.value;
  if (Array.isArray(v)) return v.map((x, i) => ({ path: keyPath(n.path, i), value: x }));
  if (v && typeof v === "object") return Object.keys(v).map((k) => ({ path: keyPath(n.path, k), value: v[k] }));
  return [];
}
function descendants(n, out = [], depth = 0) {
  if (depth > 200) return out;
  out.push(n);
  for (const c of children(n)) descendants(c, out, depth + 1);
  return out;
}
function tokenizePath(s) {
  const out = [];
  let i = 0;
  const err = (m) => { throw new Error(`${m} (at character ${i + 1}).`); };
  while (i < s.length) {
    if (s.startsWith("..", i)) {
      i += 2;
      if (s[i] === "[") { const b = readBracket(); out.push({ t: "desc" }, b); continue; }
      const m = /^(\*|[^.[\s]+)/.exec(s.slice(i)); if (!m) err("Expected a name after ..");
      i += m[0].length; out.push({ t: "desc" }, m[0] === "*" ? { t: "wild" } : { t: "keys", keys: [m[0]] }); continue;
    }
    if (s[i] === ".") {
      i++;
      const m = /^(\*|[^.[\s]+)/.exec(s.slice(i)); if (!m) err("Expected a name after .");
      i += m[0].length; out.push(m[0] === "*" ? { t: "wild" } : { t: "keys", keys: [m[0]] }); continue;
    }
    if (s[i] === "[") { out.push(readBracket()); continue; }
    if (/\s/.test(s[i])) { i++; continue; }
    err("Unexpected “" + s[i] + "”");
  }
  return out;
  function readBracket() {
    let depth = 0, j = i, q = null;
    for (; j < s.length; j++) {
      const c = s[j];
      if (q) { if (c === "\\") j++; else if (c === q) q = null; continue; }
      if (c === "'" || c === '"') q = c; else if (c === "[") depth++; else if (c === "]" && --depth === 0) break;
    }
    if (j >= s.length) err("Missing ]");
    const inner = s.slice(i + 1, j).trim();
    i = j + 1;
    if (inner === "*") return { t: "wild" };
    if (/^\?\s*\(/.test(inner)) return { t: "filter", test: compileFilter(inner.replace(/^\?\s*\(/, "").replace(/\)\s*$/, "")) };
    if (/^-?\d*\s*:\s*-?\d*(\s*:\s*-?\d*)?$/.test(inner)) { const [a, b, c] = inner.split(":").map((x) => (x.trim() === "" ? null : Number(x))); return { t: "slice", a, b, c: c ?? 1 }; }
    const parts = splitTop(inner).map((p) => p.trim());
    const keys = parts.map((p) => {
      if (/^-?\d+$/.test(p)) return Number(p);
      const m = /^(['"])([\s\S]*)\1$/.exec(p);
      if (m) return m[2].replace(/\\(.)/g, "$1");
      err("Can't read [" + inner + "]");
    });
    return { t: "keys", keys };
  }
}
function splitTop(s) {
  const out = []; let cur = "", q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\") { cur += s[++i] ?? ""; } else if (c === q) q = null; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; } else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}
function applyToken(tk, n, out) {
  const v = n.value;
  switch (tk.t) {
    case "desc": descendants(n, out); return;
    case "wild": for (const c of children(n)) out.push(c); return; // (no spread: huge arrays overflow the call stack)
    case "keys":
      for (const k of tk.keys) {
        if (Array.isArray(v) && typeof k === "number") { const i = k < 0 ? v.length + k : k; if (i >= 0 && i < v.length) out.push({ path: keyPath(n.path, i), value: v[i] }); }
        else if (v && typeof v === "object" && !Array.isArray(v) && Object.prototype.hasOwnProperty.call(v, String(k))) out.push({ path: keyPath(n.path, String(k)), value: v[String(k)] });
      }
      return;
    case "slice": {
      if (!Array.isArray(v)) return;
      // Python / RFC 9535 slice rules: step 0 selects nothing; with a negative step, out-of-range
      // bounds clamp to len − 1 and −1 (so [1:-10:-1] gives items 1 and 0, [-10::-1] gives nothing).
      const len = v.length, step = tk.c == null ? 1 : tk.c;
      if (!fin(step) || step === 0 || (tk.a != null && !fin(tk.a)) || (tk.b != null && !fin(tk.b))) return;
      const rel = (x) => (x < 0 ? len + x : x);
      if (step > 0) {
        const lo = tk.a == null ? 0 : Math.min(len, Math.max(0, rel(tk.a))), hi = tk.b == null ? len : Math.min(len, Math.max(0, rel(tk.b)));
        for (let i = lo; i < hi; i += step) out.push({ path: keyPath(n.path, i), value: v[i] });
      } else {
        const hi = tk.a == null ? len - 1 : Math.min(len - 1, Math.max(-1, rel(tk.a))), lo = tk.b == null ? -1 : Math.min(len - 1, Math.max(-1, rel(tk.b)));
        for (let i = hi; i > lo; i += step) out.push({ path: keyPath(n.path, i), value: v[i] });
      }
      return;
    }
    case "filter":
      for (const c of children(n)) { let ok = false; try { ok = tk.test(c.value); } catch {} if (ok) out.push(c); }
  }
}
// Filter: @.a.b op literal, joined by && or ||; or just @.a for "exists".
function compileFilter(src) {
  const ors = splitOutsideQuotes(src, "||").map((part) => splitOutsideQuotes(part, "&&").map(compileCond));
  return (x) => ors.some((ands) => ands.every((f) => f(x)));
}
// Split on && or || but not inside 'text', "text" or /regex/, so [?(@.t == 'a && b')] works.
function splitOutsideQuotes(s, sep) {
  const out = []; let cur = "", q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\" && i + 1 < s.length) cur += s[++i]; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || (c === "/" && /=~\s*$/.test(cur))) { q = c; cur += c; continue; }
    if (s.startsWith(sep, i)) { out.push(cur); cur = ""; i += sep.length - 1; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}
function compileCond(c) {
  const m = /^(!?)\s*@((?:\.[\w$-]+|\[(?:\d+|'[^']*'|"[^"]*")\])*)\s*(?:(==|!=|<=|>=|<|>|=~)\s*([\s\S]+))?$/.exec(c.trim());
  if (!m) throw new Error("Can't read the filter “" + c + "”. Try ?(@.price < 10).");
  const path = [...m[2].matchAll(/\.([\w$-]+)|\[(\d+)\]|\['([^']*)'\]|\["([^"]*)"\]/g)].map((x) => x[1] ?? (x[2] != null ? Number(x[2]) : x[3] ?? x[4]));
  // Own properties only, so @.constructor or @.length don't "exist" on every object / array.
  const get = (x) => { for (const k of path) { if (x == null || typeof x !== "object" || (Array.isArray(x) && !/^\d+$/.test(String(k))) || !Object.prototype.hasOwnProperty.call(x, k)) return undefined; x = x[k]; } return x; };
  if (!m[3]) return m[1] ? (x) => get(x) === undefined : (x) => get(x) !== undefined;
  const op = m[3], raw = m[4].trim();
  let lit;
  if (op === "=~") { const r = /^\/(.*)\/([a-z]*)$/.exec(raw); if (!r) throw new Error("Use =~ /pattern/i"); lit = new RegExp(r[1], r[2].replace(/[^imsu]/g, "")); return (x) => typeof get(x) === "string" && lit.test(get(x)); }
  if (/^(['"]).*\1$/.test(raw)) lit = raw.slice(1, -1);
  else if (raw === "true" || raw === "false") lit = raw === "true";
  else if (raw === "null") lit = null;
  else if (fin(Number(raw))) lit = Number(raw);
  else throw new Error("Can't read the value “" + raw + "” in the filter. Put text in quotes.");
  return (x) => {
    const v = get(x);
    if (op === "==") return v === lit;
    if (op === "!=") return v !== lit;
    // < <= > >= only compare like with like (number with number, text with text): "9" < 10 is not true.
    if (typeof v !== typeof lit || (typeof v !== "number" && typeof v !== "string")) return false;
    switch (op) { case "<": return v < lit; case "<=": return v <= lit; case ">": return v > lit; case ">=": return v >= lit; }
    return false;
  };
}

/* ------------------------------------------------------------- .ics file */
const icsEsc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Fold lines longer than 75 octets (RFC 5545 §3.1), never splitting a UTF-8 character.
export function foldLine(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = "", n = 0, limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > limit) { out.push(cur); cur = ""; n = 0; limit = 74; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const pad = (n, w = 2) => String(n).padStart(w, "0");
export const icsUTC = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const icsDate = (y, m, d) => `${pad(y, 4)}${pad(m)}${pad(d)}`;
// ev: { title, start: Date, end: Date, allDay, startDate:"YYYY-MM-DD", endDate (inclusive), location, description, url, alarmMin,
//       repeat: ""|"DAILY"|"WEEKLY"|"MONTHLY"|"YEARLY", count, uid, now,
//       tz: IANA zone, startLocal / endLocal: { y, m, d, hh, mm } wall-clock times in tz (used when start/end are not given) }
// One-off events are written in UTC (right in every calendar). Repeating events with a time zone are written
// in that zone with a VTIMEZONE, so a weekly 10:00 meeting stays at 10:00 after daylight-saving changes.
export function buildICS(ev) {
  const title = String(ev.title || "").trim() || "Event";
  const now = ev.now instanceof Date ? ev.now : new Date();
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FreeTools//Event maker//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  const E = ["BEGIN:VEVENT", "UID:" + (ev.uid || Math.random().toString(36).slice(2) + Date.now().toString(36) + "@freetools"), "DTSTAMP:" + icsUTC(now)];
  const repeats = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(ev.repeat);
  if (ev.allDay) {
    const s = parseYMD(ev.startDate), e = parseYMD(ev.endDate || ev.startDate);
    if (!s || !e) throw new Error("Pick a start date.");
    const endEx = new Date(Date.UTC(e.y, e.m - 1, e.d + 1));
    if (Date.UTC(e.y, e.m - 1, e.d) < Date.UTC(s.y, s.m - 1, s.d)) throw new Error("The end date is before the start date.");
    E.push("DTSTART;VALUE=DATE:" + icsDate(s.y, s.m, s.d), "DTEND;VALUE=DATE:" + icsDate(endEx.getUTCFullYear(), endEx.getUTCMonth() + 1, endEx.getUTCDate()));
  } else {
    const tz = ev.tz && validZone(ev.tz) ? ev.tz : null;
    if (ev.tz && !tz) throw new Error("Unknown time zone: " + ev.tz);
    let start = ev.start, end = ev.end;
    if (!(start instanceof Date) && ev.startLocal && tz) start = new Date(zonedToUTC(ev.startLocal, tz));
    if (!(end instanceof Date) && ev.endLocal && tz) end = new Date(zonedToUTC(ev.endLocal, tz));
    if (!(start instanceof Date) || isNaN(start)) throw new Error("Pick a start date and time.");
    if (!(end instanceof Date) || isNaN(end)) end = new Date(start.getTime() + 3600000);
    if (end < start) throw new Error("The end is before the start.");
    if (tz && repeats) {
      L.push(...vtimezone(tz, zonedParts(start.getTime(), tz).y));
      E.push(`DTSTART;TZID=${tz}:${icsLocal(start, tz)}`, `DTEND;TZID=${tz}:${icsLocal(end, tz)}`);
    } else E.push("DTSTART:" + icsUTC(start), "DTEND:" + icsUTC(end));
  }
  E.push("SUMMARY:" + icsEsc(title));
  if (ev.location) E.push("LOCATION:" + icsEsc(ev.location));
  if (ev.description) E.push("DESCRIPTION:" + icsEsc(ev.description));
  if (ev.url && /^https?:\/\/\S+$/i.test(ev.url)) E.push("URL:" + ev.url);
  if (repeats) E.push("RRULE:FREQ=" + ev.repeat + (Number.isInteger(ev.count) && ev.count > 0 ? ";COUNT=" + Math.min(ev.count, 1000) : ""));
  if (fin(ev.alarmMin) && ev.alarmMin >= 0) E.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(title), "TRIGGER:-PT" + Math.round(ev.alarmMin) + "M", "END:VALARM");
  E.push("END:VEVENT");
  return [...L, ...E, "END:VCALENDAR"].map(foldLine).join("\r\n") + "\r\n";
}
function parseYMD(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? { y, m: mo, d } : null;
}

/* ------------------------------------------------------------ time zones */
const dtfCache = new Map();
function zoneFmt(zone) {
  let f = dtfCache.get(zone);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); dtfCache.set(zone, f); }
  return f;
}
export function validZone(zone) { try { zoneFmt(String(zone)); return true; } catch { return false; } }
// Wall-clock parts of an instant in a zone.
export function zonedParts(ms, zone) {
  const p = {};
  for (const x of zoneFmt(zone).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour % 24, mm: +p.minute, ss: +p.second };
}
// Offset of `zone` from UTC at an instant, in minutes (east of UTC positive).
export function tzOffset(zone, ms) {
  const t = Math.floor(ms / 1000) * 1000, p = zonedParts(t, zone);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - t) / 60000);
}
// A wall-clock time in `zone` → UTC milliseconds. A time repeated when clocks go back is the first one;
// a time skipped when clocks go forward moves forward by the gap (02:30 → 03:30), as calendars do.
export function zonedToUTC({ y, m, d, hh = 0, mm = 0 }, zone) {
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  if (!Number.isFinite(wall)) return NaN;
  const before = tzOffset(zone, wall - 86400000), after = tzOffset(zone, wall + 86400000);
  const cands = [...new Set([wall - before * 60000, wall - after * 60000])].sort((a, b) => a - b);
  for (const c of cands) if (c + tzOffset(zone, c) * 60000 === wall) return c;
  return wall - before * 60000;
}
const icsLocal = (d, zone) => { const p = zonedParts(d.getTime(), zone); return `${pad(p.y, 4)}${pad(p.m)}${pad(p.d)}T${pad(p.hh)}${pad(p.mm)}${pad(p.ss)}`; };
const fmtOff = (min) => (min < 0 ? "-" : "+") + pad(Math.floor(Math.abs(min) / 60)) + pad(Math.abs(min) % 60);
// Clock changes in [from, to): [{ at (UTC ms of the first minute on the new offset), from, to (offset minutes) }].
export function tzTransitions(zone, from, to) {
  const out = [];
  let t = from, o = tzOffset(zone, t);
  const step = 86400000 * 7;
  while (t < to && out.length < 200) {
    const n = Math.min(t + step, to), on = tzOffset(zone, n);
    if (on !== o) {
      let lo = t, hi = n; // offset(lo) = o, offset(hi) ≠ o
      while (hi - lo > 60000) { const mid = lo + Math.max(1, Math.floor((hi - lo) / 120000)) * 60000; if (tzOffset(zone, mid) === o) lo = mid; else hi = mid; }
      const to2 = tzOffset(zone, hi);
      out.push({ at: hi, from: o, to: to2 });
      o = to2; t = hi;
      continue;
    }
    t = n;
  }
  return out;
}
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
// "2nd Sunday of March" style rule for a transition, from its local (old offset) wall time.
function ruleOf(tr) {
  const w = new Date(tr.at + tr.from * 60000), d = w.getUTCDate(), mon = w.getUTCMonth();
  const last = new Date(Date.UTC(w.getUTCFullYear(), mon + 1, 0)).getUTCDate();
  const nth = d + 7 > last ? -1 : Math.ceil(d / 7);
  return { mon: mon + 1, nth, wd: w.getUTCDay(), hh: w.getUTCHours(), mm: w.getUTCMinutes() };
}
function ruleDate(r, year) {
  if (r.nth > 0) { const first = new Date(Date.UTC(year, r.mon - 1, 1)).getUTCDay(); return 1 + ((r.wd - first + 7) % 7) + (r.nth - 1) * 7; }
  const lastD = new Date(Date.UTC(year, r.mon, 0)), ld = lastD.getUTCDate(), lw = lastD.getUTCDay();
  return ld - ((lw - r.wd + 7) % 7);
}
// VTIMEZONE lines for `zone`, valid from the year before `year`. Uses yearly weekday rules when they
// reproduce the zone's real clock changes for 13 years; otherwise lists each change for 30 years.
export function vtimezone(zone, year) {
  const Y0 = year - 1, start = Date.UTC(Y0, 0, 1);
  const L = ["BEGIN:VTIMEZONE", "TZID:" + zone];
  const local = (tr) => { const w = new Date(tr.at + tr.from * 60000); return `${pad(w.getUTCFullYear(), 4)}${pad(w.getUTCMonth() + 1)}${pad(w.getUTCDate())}T${pad(w.getUTCHours())}${pad(w.getUTCMinutes())}00`; };
  const kind = (tr) => (tr.to > tr.from ? "DAYLIGHT" : "STANDARD");
  const block = (tr, extra) => [`BEGIN:${kind(tr)}`, "DTSTART:" + local(tr), "TZOFFSETFROM:" + fmtOff(tr.from), "TZOFFSETTO:" + fmtOff(tr.to), ...(extra ? [extra] : []), `END:${kind(tr)}`];
  const o0 = tzOffset(zone, start);
  // Offset in force at the start, so times before the first change are defined too.
  const first = tzTransitions(zone, start, Date.UTC(Y0 + 1, 0, 1));
  const k0 = first.length && o0 > Math.min(...first.map((t) => Math.min(t.from, t.to))) ? "DAYLIGHT" : "STANDARD";
  L.push("BEGIN:" + k0, `DTSTART:${pad(Y0, 4)}0101T000000`, "TZOFFSETFROM:" + fmtOff(o0), "TZOFFSETTO:" + fmtOff(o0), "END:" + k0);
  if (first.length) {
    const rules = first.map((tr) => ({ tr, r: ruleOf(tr) }));
    const all = tzTransitions(zone, start, Date.UTC(Y0 + 13, 0, 1));
    const fits = all.length === first.length * 13 && all.every((tr, i) => {
      const { tr: t0, r } = rules[i % rules.length], y = new Date(tr.at + tr.from * 60000).getUTCFullYear();
      return tr.from === t0.from && tr.to === t0.to && Date.UTC(y, r.mon - 1, ruleDate(r, y), r.hh, r.mm) - tr.from * 60000 === tr.at;
    });
    if (fits) { for (const { tr, r } of rules) L.push(...block(tr, `RRULE:FREQ=YEARLY;BYMONTH=${r.mon};BYDAY=${r.nth}${DAYS[r.wd]}`)); return [...L, "END:VTIMEZONE"]; }
  }
  for (const tr of tzTransitions(zone, start, Date.UTC(Y0 + 31, 0, 1))) L.push(...block(tr));
  return [...L, "END:VTIMEZONE"];
}

/* ---------------------------------------------------------- speed reader */
// Optimal recognition point: the letter the eye should land on.
export function orp(word) {
  const n = [...String(word).replace(/[^\p{L}\p{N}]/gu, "")].length;
  return n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4;
}
// Words with a display-time multiplier: longer after sentence ends, commas and long words.
export function rsvpTokens(text, max = 200000) {
  const words = String(text ?? "").slice(0, max * 12).split(/\s+/).filter(Boolean).slice(0, max);
  return words.map((w) => {
    let mult = 1;
    if (/[.!?…]["'”’)\]]*$/.test(w)) mult = 2.2;
    else if (/[,;:—–]["'”’)\]]*$/.test(w)) mult = 1.5;
    if ([...w].length > 8) mult += 0.3;
    return { w, orp: orp(w), mult };
  });
}
export const msPerWord = (wpm) => 60000 / Math.min(2000, Math.max(30, fin(wpm) ? wpm : 300));
export function readingTimeMs(tokens, wpm) { return tokens.reduce((s, t) => s + t.mult, 0) * msPerWord(wpm); }
// Split a word into [before, focus letter, after] for display.
export function splitAtOrp(word) {
  const chars = [...String(word)];
  let seen = -1, idx = 0;
  const target = orp(word);
  for (let i = 0; i < chars.length; i++) { if (/[\p{L}\p{N}]/u.test(chars[i])) { seen++; if (seen === target) { idx = i; break; } } }
  return [chars.slice(0, idx).join(""), chars[idx] ?? "", chars.slice(idx + 1).join("")];
}

/* -------------------------------------------------------- password check */
const COMMON = new Set(("123456 password 12345678 qwerty 123456789 12345 1234 111111 1234567 dragon 123123 baseball abc123 football monkey letmein 696969 shadow master 666666 qwertyuiop 123321 mustang 1234567890 michael 654321 superman 1qaz2wsx 7777777 121212 000000 qazwsx 123qwe killer trustno1 jordan jennifer zxcvbnm asdfgh hunter buster soccer harley batman andrew tigger sunshine iloveyou 2000 charlie robert thomas hockey ranger daniel starwars klaster 112233 george computer michelle jessica pepper 1111 zxcvbn 555555 11111111 131313 freedom 777777 pass maggie 159753 aaaaaa ginger princess joshua cheese amanda summer love ashley nicole chelsea biteme matthew access yankees 987654321 dallas austin thunder taylor matrix welcome admin passw0rd password1 password123 qwerty123 iloveyou1 abcdef abcd1234 changeme secret login hello").split(" "));
const SEQS = ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm", "1qaz2wsx3edc"];
// A conservative estimate: charset entropy, minus what common patterns give away.
export function passwordStrength(pw) {
  const s = String(pw ?? "");
  if (!s) return { score: 0, bits: 0, label: "Empty", tips: ["Type a password to check it."], guesses: 0 };
  const chars = [...s], len = chars.length, tips = [];
  let pool = 0;
  if (/[a-z]/.test(s)) pool += 26;
  if (/[A-Z]/.test(s)) pool += 26;
  if (/\d/.test(s)) pool += 10;
  if (/[^A-Za-z0-9]/.test(s)) pool += /[^\x20-\x7e]/.test(s) ? 100 : 33;
  // Effective length: runs of the same character and keyboard / alphabet sequences count little.
  const low = s.toLowerCase();
  let eff = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i].toLowerCase(), p = (chars[i - 1] || "").toLowerCase();
    if (c === p) { eff += 0.25; continue; }
    if (p && SEQS.some((q) => q.includes(p + c) || q.split("").reverse().join("").includes(p + c))) { eff += 0.35; continue; }
    eff += 1;
  }
  let bits = eff * Math.log2(Math.max(pool, 2));
  const base = low.replace(/[^a-z0-9]/g, "");
  const leet = low.replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/7/g, "t").replace(/[^a-z]/g, "");
  const common = COMMON.has(low) || COMMON.has(base) || COMMON.has(leet) || COMMON.has(low.replace(/\d+$/, "")) || COMMON.has(leet.replace(/\d+$/, ""));
  if (common) { bits = Math.min(bits, 10); tips.push("This is one of the most common passwords: it would be guessed first."); }
  if (/^(19|20)\d\d$/.test(s.slice(-4)) && len <= 12) { bits -= 6; tips.push("A year at the end is easy to guess."); }
  if (/(.)\1{2,}/.test(s)) tips.push("Avoid repeated characters (aaa, 111).");
  if (SEQS.some((q) => { for (let i = 0; i + 4 <= low.length; i++) { const sub = low.slice(i, i + 4); if (q.includes(sub) || q.split("").reverse().join("").includes(sub)) return true; } return false; })) tips.push("Avoid sequences like abcd, 1234 or keyboard rows.");
  if (len < 12) tips.push("Use at least 12 characters; a few random words work well.");
  if (pool <= 26 && len < 16) tips.push("Mix in capitals, digits or symbols, or make it much longer.");
  bits = Math.max(0, bits);
  const score = bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { score, bits, label: ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score], tips, guesses: Math.pow(2, bits), common };
}
// Rough time to try half the guesses at a given speed (guesses per second).
export function crackTime(guesses, perSecond) {
  if (!fin(perSecond) || perSecond <= 0) return "—";
  // 2^bits overflows to Infinity past ~1024 bits (a long random password): that's "forever", not unknown.
  if (guesses === Infinity) return "millions of years or more";
  if (!fin(guesses)) return "—";
  const s = guesses / 2 / perSecond;
  if (s < 1) return "instantly";
  const units = [["year", 31557600], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
  if (s >= 31557600 * 1e6) return "millions of years or more";
  for (const [u, n] of units) if (s >= n) { const v = Math.round(s / n); return `about ${v.toLocaleString("en")} ${u}${v === 1 ? "" : "s"}`; }
  return "instantly";
}

/* ------------------------------------------------- speed, distance, time */
export const DIST = { km: ["kilometres", 1000], mi: ["miles", 1609.344], m: ["metres", 1], nmi: ["nautical miles", 1852], ft: ["feet", 0.3048] };
export const SPEED = { kmh: ["km/h", 1000 / 3600], mph: ["mph", 1609.344 / 3600], ms: ["m/s", 1], kn: ["knots", 1852 / 3600], fts: ["ft/s", 0.3048] };
// "1:30" (h:mm), "1:30:15", "90m", "1h 20m", "45s", "2.5" (hours) → seconds; NaN if unreadable.
export function parseHMS(s) {
  s = String(s ?? "").trim().toLowerCase();
  if (!s) return NaN;
  let m = /^(\d+(?:\.\d+)?):([0-5]?\d)(?::([0-5]?\d(?:\.\d+)?))?$/.exec(s);
  if (m) return +m[1] * 3600 + +m[2] * 60 + (m[3] ? +m[3] : 0);
  if (/^\d+(\.\d+)?$/.test(s)) return +s * 3600;
  let total = 0, any = false;
  // (?![a-z]) rather than \b, so run-together forms like "1h20m" and "2m30s" read too.
  const re = /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/g;
  let rest = s;
  for (const x of s.matchAll(re)) { any = true; const v = +x[1], u = x[2][0]; total += v * (u === "d" ? 86400 : u === "h" ? 3600 : u === "m" ? 60 : 1); rest = rest.replace(x[0], ""); }
  return any && !rest.trim() ? total : NaN;
}
export function fmtHMS(sec) {
  if (!fin(sec) || sec < 0) return "—";
  // Past a million days (~2,700 years) h:mm:ss means nothing; show years (never "1.2e+295d").
  if (sec >= 86400 * 1e6) { const y = sec / 31557600; return y >= 1e9 ? "over a billion years" : `about ${Math.round(y).toLocaleString("en")} years`; }
  const t = Math.round(sec), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (d ? d + "d " : "") + `${d ? pad(h) : h}:${pad(m)}:${pad(s)}`;
}
// Give any two of distance (in dUnit), speed (in sUnit), time (seconds); the third is solved.
export function solveSDT({ distance, dUnit = "km", speed, sUnit = "kmh", time }) {
  const D = DIST[dUnit]?.[1], S = SPEED[sUnit]?.[1];
  if (!D || !S) return null;
  const has = (x) => fin(x) && x > 0;
  if (has(distance) && has(speed)) return { distance, speed, time: (distance * D) / (speed * S), solved: "time" };
  if (has(distance) && has(time)) return { distance, speed: (distance * D) / time / S, time, solved: "speed" };
  if (has(speed) && has(time)) return { distance: (speed * S * time) / D, speed, time, solved: "distance" };
  return null;
}
