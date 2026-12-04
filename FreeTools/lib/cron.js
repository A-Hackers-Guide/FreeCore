// Cron expression explainer: 5 fields (minute hour day-of-month month day-of-week),
// optional 6th leading seconds field, @macros, names (JAN, MON), L for last day.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MACROS = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };
const FIELDS = [
  { name: "minute", min: 0, max: 59 }, { name: "hour", min: 0, max: 23 }, { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: MONTHS }, { name: "day of week", min: 0, max: 7, names: DAYS },
];

function parseField(s, f) {
  const set = new Set();
  let last = false;
  for (const part of s.toLowerCase().split(",")) {
    if (part === "l" && f.name === "day of month") { last = true; continue; }
    const m = /^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/.exec(part);
    if (!m) throw new Error(`Can't read "${part}" in the ${f.name} field`);
    const val = (x) => {
      if (f.names) { const i = f.names.indexOf(x.slice(0, 3)); if (i >= 0) return i + (f.name === "month" ? 1 : 0); }
      const n = Number(x);
      if (!Number.isInteger(n) || n < f.min || n > f.max) throw new Error(`${x} is out of range for the ${f.name} (${f.min}-${f.max})`);
      return n;
    };
    let lo = f.min, hi = f.max;
    if (m[1] !== "*") { const [a, b] = m[1].split("-"); lo = val(a); hi = b != null ? val(b) : m[2] ? f.max : lo; }
    if (lo > hi) throw new Error(`The range ${m[1]} in the ${f.name} field goes backwards`);
    const step = m[2] ? Number(m[2]) : 1;
    if (!step) throw new Error("Step can't be 0");
    for (let v = lo; v <= hi; v += step) set.add(f.name === "day of week" && v === 7 ? 0 : v);
  }
  // Like classic cron, a field starting with * (including */n) counts as "unrestricted"
  // for the day-of-month OR day-of-week rule.
  return { set, last, any: s[0] === "*" || s === "?" };
}

export function parseCron(expr) {
  let e = String(expr).trim().replace(/\s+/g, " ");
  if (MACROS[e.toLowerCase()]) e = MACROS[e.toLowerCase()];
  let parts = e.split(" ");
  let seconds = null;
  if (parts.length === 6) { seconds = parts[0]; parts = parts.slice(1); }
  if (parts.length !== 5) throw new Error("A cron line has 5 fields: minute hour day month weekday");
  const fields = parts.map((p, i) => parseField(p === "?" ? "*" : p, FIELDS[i]));
  return { parts, seconds, fields };
}

const list = (arr) => arr.length <= 1 ? arr.join("") : arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
const pad = (n) => String(n).padStart(2, "0");
function describeField(p, f, set, unit) {
  if (p === "*") return null;
  const sm = /^\*\/(\d+)$/.exec(p);
  if (sm) return `every ${sm[1]} ${unit}s`;
  const vals = [...set].sort((a, b) => a - b);
  return vals;
}

export function explainCron(expr) {
  const { parts, seconds, fields } = parseCron(expr);
  const [mi, hr, dom, mon, dow] = parts;
  const out = [];
  const minVals = [...fields[0].set].sort((a, b) => a - b), hrVals = [...fields[1].set].sort((a, b) => a - b);
  const stepMin = /^\*\/(\d+)$/.exec(mi), stepHr = /^\*\/(\d+)$/.exec(hr);
  if (mi === "*" && hr === "*") out.push("Every minute");
  else if (stepMin && hr === "*") out.push(`Every ${stepMin[1]} minutes`);
  else if (mi !== "*" && !stepMin && hr !== "*" && !stepHr && minVals.length * hrVals.length <= 6) out.push("At " + list(hrVals.flatMap((h) => minVals.map((m) => `${pad(h)}:${pad(m)}`))));
  else {
    out.push(mi === "*" ? "Every minute" : stepMin ? `Every ${stepMin[1]} minutes` : `At minute ${list(minVals.map(String))}`);
    if (hr !== "*") out.push(stepHr ? `every ${stepHr[1]} hours` : /^\d+-\d+$/.test(hr) ? `between ${pad(hrVals[0])}:00 and ${pad(hrVals[hrVals.length - 1])}:59` : `past hour ${list(hrVals.map(String))}`);
  }
  const domD = fields[2].last ? ["the last day of the month"] : describeField(dom, FIELDS[2], fields[2].set, "day");
  const dowD = describeField(dow, FIELDS[4], fields[4].set, "day");
  const monD = describeField(mon, FIELDS[3], fields[3].set, "month");
  const dayName = (v) => (Array.isArray(v) ? (/^\w+-\w+$/.test(dow) ? `${DAY_NAMES[v[0]]} through ${DAY_NAMES[v[v.length - 1]]}` : list(v.map((d) => DAY_NAMES[d]))) : v);
  if (domD && dowD && (fields[2].any || fields[4].any)) out.push(`${Array.isArray(domD) ? `on day ${list(domD.map(String))} of the month` : domD} if it's ${dayName(dowD)}`);
  else if (domD && dowD) out.push(`on day ${Array.isArray(domD) ? list(domD.map(String)) : domD} of the month or on ${dayName(dowD)}`);
  else if (domD) out.push(Array.isArray(domD) ? `on day ${list(domD.map(String))} of the month` : `on ${domD}`);
  else if (dowD) out.push("on " + dayName(dowD));
  if (monD) out.push(Array.isArray(monD) ? "in " + list(monD.map((m) => MONTH_NAMES[m - 1])) : monD);
  let text = out.join(", ");
  if (seconds && seconds !== "0") text = `At second ${seconds}, ` + text[0].toLowerCase() + text.slice(1);
  return text + ".";
}

// Next `n` run times after `from` (local time).
export function nextRuns(expr, n = 5, from = new Date()) {
  const { fields } = parseCron(expr);
  const [M, H, D, Mo, W] = fields;
  const res = [];
  const t = new Date(from.getTime());
  t.setSeconds(0, 0);
  t.setMinutes(t.getMinutes() + 1);
  const domRestricted = !D.any, dowRestricted = !W.any;
  const dayOk = (d) => {
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const domOk = D.set.has(d.getDate()) || (D.last && d.getDate() === lastDay);
    const dowOk = W.set.has(d.getDay());
    if (domRestricted && dowRestricted) return domOk || dowOk; // classic cron OR rule
    return domOk && dowOk;
  };
  let guard = 0;
  // Any valid schedule repeats within 28 years (the calendar cycle), so stop looking after 30.
  const endYear = t.getFullYear() + 30;
  while (res.length < n && guard++ < 600000 && t.getFullYear() <= endYear) {
    if (!Mo.set.has(t.getMonth() + 1)) { t.setMonth(t.getMonth() + 1, 1); t.setHours(0, 0); continue; }
    if (!dayOk(t)) { t.setDate(t.getDate() + 1); t.setHours(0, 0); continue; }
    if (!H.set.has(t.getHours())) { t.setHours(t.getHours() + 1, 0); continue; }
    if (!M.set.has(t.getMinutes())) { t.setMinutes(t.getMinutes() + 1); continue; }
    res.push(new Date(t.getTime()));
    t.setMinutes(t.getMinutes() + 1);
  }
  return res;
}
