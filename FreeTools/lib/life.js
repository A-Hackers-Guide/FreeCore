// Everyday formulas for FreeTools' money, health and home tools. Pure
// functions, no DOM: health estimates, pregnancy dates, fuel, unit prices,
// pay, tax, savings, retirement, inflation, grades, time cards, recipes and
// cooking conversions. All values are estimates; the tools say so.

const DAY = 86400000;
export const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

/* ----------------------------------------------------------------- health */
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export function bmiCategory(b) {
  if (!Number.isFinite(b)) return "";
  return b < 16 ? "Severely underweight" : b < 18.5 ? "Underweight" : b < 25 ? "Healthy weight" : b < 30 ? "Overweight" : b < 35 ? "Obese (class 1)" : b < 40 ? "Obese (class 2)" : "Obese (class 3)";
}
export const bmrMifflin = ({ sex, kg, cm, age }) => 10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161);
export const bmrHarris = ({ sex, kg, cm, age }) => sex === "male" ? 88.362 + 13.397 * kg + 4.799 * cm - 5.677 * age : 447.593 + 9.247 * kg + 3.098 * cm - 4.33 * age;
export const ACTIVITY = [
  [1.2, "Little or no exercise"], [1.375, "Light: 1-3 days a week"], [1.55, "Moderate: 3-5 days a week"],
  [1.725, "Hard: 6-7 days a week"], [1.9, "Very hard: physical job or twice a day"],
];
// US Navy method, all lengths in cm.
export function navyBodyFat({ sex, cm, neck, waist, hip = 0 }) {
  const v = sex === "male"
    ? 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(cm)) - 450
    : 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(cm)) - 450;
  return Number.isFinite(v) ? v : NaN;
}
export function idealWeights(cm, sex) {
  const inch = Math.max(0, cm / 2.54 - 60), m = sex === "male";
  return {
    Devine: (m ? 50 : 45.5) + 2.3 * inch,
    Robinson: (m ? 52 : 49) + (m ? 1.9 : 1.7) * inch,
    Miller: (m ? 56.2 : 53.1) + (m ? 1.41 : 1.36) * inch,
    Hamwi: (m ? 48 : 45.5) + (m ? 2.7 : 2.2) * inch,
    bmiLow: 18.5 * (cm / 100) ** 2, bmiHigh: 24.9 * (cm / 100) ** 2,
  };
}
export const waterLitres = (kg, activeMinutes = 0) => kg * 0.033 + (activeMinutes / 30) * 0.35;

/* -------------------------------------------------------------- pregnancy */
// Dates are UTC-midnight millisecond values (see datemath.parseDate).
export const addDays = (t, n) => t + n * DAY;
export function dueFromLMP(lmp, cycle = 28) { return addDays(lmp, 280 + (cycle - 28)); }
export function dueFromConception(c) { return addDays(c, 266); }
export function dueFromIVF(transfer, embryoDay = 5) { return addDays(transfer, 266 - embryoDay); }
// Gestational age (from the equivalent last period) on a day.
export function gestation(due, on) {
  const days = Math.round((on - addDays(due, -280)) / DAY);
  return { days, weeks: Math.floor(days / 7), rem: ((days % 7) + 7) % 7, trimester: days < 0 ? 0 : days < 98 ? 1 : days < 196 ? 2 : 3, left: Math.round((due - on) / DAY) };
}
export const MILESTONES = [
  [4, "Positive home test is possible"], [6, "Heartbeat may show on an early scan"], [10, "Embryo is now called a fetus"],
  [12, "End of the first trimester (week 13); dating scan around now"], [20, "Halfway; anatomy scan is usually 18-22 weeks"],
  [24, "Often considered the edge of viability"], [28, "Third trimester begins"], [37, "Full term begins (37 weeks)"], [40, "Due date"], [42, "Post-term"],
];
export function ovulationCycles(lmp, cycle = 28, count = 6, luteal = 14) {
  return Array.from({ length: count }, (_, k) => {
    const start = addDays(lmp, k * cycle), ov = addDays(start, cycle - luteal);
    return { start, ovulation: ov, fertileStart: addDays(ov, -5), fertileEnd: addDays(ov, 1), nextPeriod: addDays(start, cycle) };
  });
}

/* ------------------------------------------------------------------- fuel */
export const ECONOMY = {
  l100: { name: "L/100 km", toL100: (x) => x, fromL100: (x) => x },
  mpgus: { name: "mpg (US)", toL100: (x) => 235.214583 / x, fromL100: (x) => 235.214583 / x },
  mpguk: { name: "mpg (UK)", toL100: (x) => 282.480936 / x, fromL100: (x) => 282.480936 / x },
  kml: { name: "km/L", toL100: (x) => 100 / x, fromL100: (x) => 100 / x },
};
export const convertEconomy = (v, from, to) => ECONOMY[to].fromL100(ECONOMY[from].toL100(v));
export const VOL_L = { l: 1, galus: 3.785411784, galuk: 4.54609 };
export const DIST_KM = { km: 1, mi: 1.609344 };
// Trip: distance + unit, economy + unit, price per volume unit → litres and cost.
export function tripCost({ distance, distUnit = "km", economy, ecoUnit = "l100", price, priceUnit = "l" }) {
  const km = distance * DIST_KM[distUnit];
  const litres = (km * ECONOMY[ecoUnit].toL100(economy)) / 100;
  const cost = (litres / VOL_L[priceUnit]) * price;
  return { km, litres, cost, perKm: km ? cost / km : 0, perMile: km ? cost / (km / 1.609344) : 0 };
}
// Fill-up: distance driven and fuel added → economy in L/100 km.
export const fillUpL100 = (distance, distUnit, amount, volUnit) => ((amount * VOL_L[volUnit]) / (distance * DIST_KM[distUnit])) * 100;

/* ------------------------------------------------------------- unit price */
export const QTY_UNITS = {
  g: ["mass", 1, "g"], kg: ["mass", 1000, "kg"], oz: ["mass", 28.349523125, "oz"], lb: ["mass", 453.59237, "lb"],
  ml: ["volume", 1, "ml"], l: ["volume", 1000, "L"], floz: ["volume", 29.5735295625, "fl oz (US)"], cup: ["volume", 236.5882365, "cup (US)"],
  pint: ["volume", 473.176473, "pint (US)"], quart: ["volume", 946.352946, "quart (US)"], gal: ["volume", 3785.411784, "gallon (US)"],
  ct: ["count", 1, "item"], dozen: ["count", 12, "dozen"],
  m: ["length", 1, "m"], cm: ["length", 0.01, "cm"], ft: ["length", 0.3048, "ft"], yd: ["length", 0.9144, "yd"],
  m2: ["area", 1, "m²"], ft2: ["area", 0.09290304, "ft²"],
};
// items: [{ price, qty, unit }] → each with dim, perUnit (price per `per[dim]` unit), best flag and % over the best.
export function compareUnitPrices(items, per = { mass: "kg", volume: "l", count: "ct", length: "m", area: "m2" }) {
  const out = items.map((it) => {
    const u = QTY_UNITS[it.unit];
    if (!u || !(it.price >= 0) || !(it.qty > 0)) return { ...it, dim: u ? u[0] : null, perUnit: NaN };
    const base = it.qty * u[1];
    const pu = QTY_UNITS[per[u[0]]] || [u[0], 1];
    return { ...it, dim: u[0], perUnit: (it.price / base) * pu[1] };
  });
  const dims = new Set(out.filter((x) => Number.isFinite(x.perUnit)).map((x) => x.dim));
  for (const d of dims) {
    const group = out.filter((x) => x.dim === d && Number.isFinite(x.perUnit));
    const best = Math.min(...group.map((x) => x.perUnit));
    for (const x of group) { x.best = x.perUnit === best; x.over = best > 0 ? (x.perUnit / best - 1) * 100 : 0; }
  }
  return { items: out, mixed: dims.size > 1 };
}

/* ----------------------------------------------------------------- salary */
export const PAY_PERIODS = [["hourly", "Hourly"], ["daily", "Daily"], ["weekly", "Weekly"], ["biweekly", "Every 2 weeks"], ["semimonthly", "Twice a month"], ["monthly", "Monthly"], ["yearly", "Yearly"]];
export function perYear(period, { hoursPerDay = 8, daysPerWeek = 5, weeksPerYear = 52 } = {}) {
  return { hourly: hoursPerDay * daysPerWeek * weeksPerYear, daily: daysPerWeek * weeksPerYear, weekly: weeksPerYear, biweekly: weeksPerYear / 2, semimonthly: 24, monthly: 12, yearly: 1 }[period];
}
export function convertPay(amount, from, opts) {
  const yearly = amount * perYear(from, opts);
  return Object.fromEntries(PAY_PERIODS.map(([p]) => [p, yearly / perYear(p, opts)]));
}
export const raise = (old, { pct, amount }) => (pct != null ? old * (1 + pct / 100) : old + amount);

/* -------------------------------------------------------------------- tax */
export const addTax = (net, rate) => ({ net, tax: (net * rate) / 100, gross: net * (1 + rate / 100) });
export const removeTax = (gross, rate) => { const net = gross / (1 + rate / 100); return { net, tax: gross - net, gross }; };
// Lines: [{ name, price, qty, rate }]; prices are net unless `inclusive`.
export function taxLines(lines, { inclusive = false } = {}) {
  const byRate = new Map();
  let net = 0, tax = 0;
  for (const l of lines) {
    const amt = (Number(l.price) || 0) * (Number(l.qty) || 0), r = Number(l.rate) || 0;
    const t = inclusive ? removeTax(amt, r) : addTax(amt, r);
    net += t.net; tax += t.tax;
    const e = byRate.get(r) || { rate: r, net: 0, tax: 0 };
    e.net += t.net; e.tax += t.tax; byRate.set(r, e);
  }
  return { net, tax, gross: net + tax, byRate: [...byRate.values()].sort((a, b) => a.rate - b.rate) };
}

/* ---------------------------------------------------------------- savings */
// Monthly compounding; deposits at the end of each month.
export function futureValue(start, monthly, ratePct, months) {
  const i = ratePct / 100 / 12;
  if (!i) return start + monthly * months;
  const g = (1 + i) ** months;
  return start * g + monthly * ((g - 1) / i);
}
export function monthlyNeeded(goal, start, ratePct, months) {
  if (months <= 0) return NaN;
  const i = ratePct / 100 / 12, g = (1 + i) ** months;
  const need = goal - start * g;
  if (need <= 0) return 0;
  return i ? need / ((g - 1) / i) : need / months;
}
export function monthsToGoal(goal, start, monthly, ratePct, max = 1200) {
  let b = start; const i = ratePct / 100 / 12;
  if (b >= goal) return 0;
  for (let m = 1; m <= max; m++) { b = b * (1 + i) + monthly; if (b >= goal) return m; }
  return Infinity;
}
export function savingsTable(start, monthly, ratePct, months) {
  const rows = [], i = ratePct / 100 / 12;
  let b = start, dep = start;
  for (let m = 1; m <= months; m++) {
    b = b * (1 + i) + monthly; dep += monthly;
    if (m % 12 === 0 || m === months) rows.push({ month: m, balance: b, deposited: dep, interest: b - dep });
  }
  return rows;
}

/* ------------------------------------------------------------- retirement */
export function retirement({ age, retireAge, savings = 0, monthly = 0, raisePct = 0, returnPre = 6, returnPost = 4, inflation = 2.5, withdrawPct = 4, income = 0, endAge = 100 }) {
  const rows = [];
  let bal = savings, contrib = monthly;
  const ip = returnPre / 100 / 12, iq = returnPost / 100 / 12;
  const years = Math.max(0, Math.round(retireAge - age));
  for (let y = 0; y < years; y++) {
    for (let m = 0; m < 12; m++) bal = bal * (1 + ip) + contrib;
    rows.push({ age: age + y + 1, balance: bal, real: bal / (1 + inflation / 100) ** (y + 1), phase: "save" });
    contrib *= 1 + raisePct / 100;
  }
  const atRetire = bal, infl = (1 + inflation / 100) ** years;
  const realAtRetire = atRetire / infl;
  const sustainableMonthly = (atRetire * withdrawPct) / 100 / 12;
  // Spend `income` (today's money, rising with inflation) or the withdrawal-rate amount.
  let draw = income > 0 ? income * infl : sustainableMonthly;
  let lastsYears = Infinity;
  for (let y = 0; retireAge + y < endAge; y++) {
    for (let m = 0; m < 12; m++) {
      bal = bal * (1 + iq) - draw;
      if (bal <= 0) { lastsYears = y + (m + 1) / 12; bal = 0; break; }
    }
    rows.push({ age: retireAge + y + 1, balance: bal, real: bal / (1 + inflation / 100) ** (years + y + 1), phase: "draw" });
    if (bal <= 0) break;
    draw *= 1 + inflation / 100;
  }
  return { atRetire, realAtRetire, sustainableMonthly, sustainableReal: sustainableMonthly / infl, firstDraw: income > 0 ? income * infl : sustainableMonthly, lastsYears, rows };
}

/* -------------------------------------------------------------- inflation */
export const inflateFuture = (amount, ratePct, years) => amount * (1 + ratePct / 100) ** years;
export const purchasingPower = (ratePct, years) => 1 / (1 + ratePct / 100) ** years;
export const doublingYears = (ratePct) => ({ rule72: 72 / ratePct, exact: Math.log(2) / Math.log(1 + ratePct / 100) });

/* ------------------------------------------------------------ GPA, grades */
export const LETTERS = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F"];
export const GPA_SCALES = {
  simple: { name: "4.0 (A-F, no +/−)", pts: { "A+": 4, A: 4, "A-": 4, "B+": 3, B: 3, "B-": 3, "C+": 2, C: 2, "C-": 2, "D+": 1, D: 1, "D-": 1, F: 0 } },
  plusminus: { name: "4.0 with +/−", pts: { "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": 0.7, F: 0 } },
  four3: { name: "4.3 (A+ = 4.3)", pts: { "A+": 4.3, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": 0.7, F: 0 } },
};
export const DEFAULT_CUTOFFS = { "A+": 97, A: 93, "A-": 90, "B+": 87, B: 83, "B-": 80, "C+": 77, C: 73, "C-": 70, "D+": 67, D: 63, "D-": 60, F: 0 };
export function letterFor(pct, cutoffs = DEFAULT_CUTOFFS) {
  for (const l of LETTERS) if (pct >= (cutoffs[l] ?? 0)) return l;
  return "F";
}
// courses: [{ credits, grade: letter or number (%), level: "regular"|"honors"|"ap" }]
export function gpa(courses, scale = "plusminus", cutoffs = DEFAULT_CUTOFFS) {
  const pts = GPA_SCALES[scale].pts;
  let credits = 0, points = 0, weighted = 0;
  for (const c of courses) {
    const cr = Number(c.credits);
    if (!(cr > 0) || c.grade === "" || c.grade == null) continue;
    const letter = typeof c.grade === "number" || /^\d+(\.\d+)?$/.test(c.grade) ? letterFor(Number(c.grade), cutoffs) : String(c.grade).toUpperCase();
    if (!(letter in pts)) continue;
    const p = pts[letter], bonus = letter === "F" ? 0 : c.level === "honors" ? 0.5 : c.level === "ap" ? 1 : 0;
    credits += cr; points += p * cr; weighted += (p + bonus) * cr;
  }
  return { credits, points, gpa: credits ? points / credits : NaN, weighted: credits ? weighted / credits : NaN };
}
export const cumulativeGpa = (prevGpa, prevCredits, cur) => {
  const c = (prevCredits || 0) + cur.credits;
  return c ? ((prevGpa || 0) * (prevCredits || 0) + cur.points) / c : NaN;
};
// categories: [{ weight, score }] (percent); empty scores are skipped.
export function weightedGrade(cats) {
  let w = 0, s = 0;
  for (const c of cats) { const wt = Number(c.weight), sc = c.score === "" || c.score == null ? NaN : Number(c.score); if (wt > 0 && Number.isFinite(sc)) { w += wt; s += wt * sc; } }
  return { grade: w ? s / w : NaN, weight: w };
}
export const neededOnFinal = (current, finalWeightPct, target) => { const f = finalWeightPct / 100; return (target - current * (1 - f)) / f; };

/* --------------------------------------------------------------- time card */
// "9", "9:30", "0930", "9:30 pm", "21.5" → minutes after midnight (or NaN).
export function parseClock(s) {
  s = String(s || "").trim().toLowerCase();
  if (!s) return NaN;
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(am|pm|a|p)?$/.exec(s);
  if (!m) return NaN;
  let hh = +m[1]; const mm = m[2] ? +m[2] : 0;
  if (m[3]) { if (hh < 1 || hh > 12) return NaN; if (hh === 12) hh = 0; if (m[3][0] === "p") hh += 12; }
  if (hh > 24 || mm > 59 || (hh === 24 && mm > 0)) return NaN;
  return hh * 60 + mm;
}
export function periodMinutes(inS, outS) {
  const a = parseClock(inS), b = parseClock(outS);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return b >= a ? b - a : b + 1440 - a; // past midnight
}
// days: [{ periods: [[in, out], ...], breakMin }]
export function timecard(days, { dailyOT = 0, weeklyOT = 40, rate = 0, otMult = 1.5 } = {}) {
  const perDay = days.map((d) => Math.max(0, (d.periods || []).reduce((a, [i, o]) => a + periodMinutes(i, o), 0) - (Number(d.breakMin) || 0)));
  let regular = 0, ot = 0;
  for (const m of perDay) {
    const dOT = dailyOT > 0 ? Math.max(0, m - dailyOT * 60) : 0;
    ot += dOT; regular += m - dOT;
  }
  if (weeklyOT > 0 && regular > weeklyOT * 60) { ot += regular - weeklyOT * 60; regular = weeklyOT * 60; }
  const total = regular + ot;
  return { perDay, total, regular, ot, pay: (regular / 60) * rate + (ot / 60) * rate * otMult };
}
export const hmm = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

/* ---------------------------------------------------------- recipe scaler */
const UNI = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅖": 0.4, "⅗": 0.6, "⅘": 0.8, "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
const UNI_RE = Object.keys(UNI).join("");
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[${UNI_RE}]|\\d+\\/\\d+|\\d*\\.\\d+|\\d+|[${UNI_RE}])`;
export function parseQty(s) {
  s = String(s).trim();
  let m;
  if ((m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s))) return +m[1] + m[2] / m[3];
  if ((m = new RegExp(`^(\\d+)\\s*([${UNI_RE}])$`).exec(s))) return +m[1] + UNI[m[2]];
  if ((m = /^(\d+)\/(\d+)$/.exec(s))) return m[1] / m[2];
  if (UNI[s] != null) return UNI[s];
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
// Kitchen-friendly: whole + nearest of eighths/thirds when close, else 2 decimals.
export function formatQty(x) {
  if (!Number.isFinite(x)) return "";
  if (x >= 20) return String(Math.round(x));
  const whole = Math.floor(x + 1e-9), frac = x - whole;
  const opts = [[0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"], [1, ""]];
  let best = opts[0];
  for (const o of opts) if (Math.abs(frac - o[0]) < Math.abs(frac - best[0])) best = o;
  if (Math.abs(frac - best[0]) > 0.04 && x < 10) return String(round(x, 2));
  const w = best[0] === 1 ? whole + 1 : whole;
  if (!best[1]) return String(w || (x > 0 && x < 0.0625 ? round(x, 3) : 0));
  return w ? `${w} ${best[1]}` : best[1];
}
const METRIC = { // US unit → [factor, metric unit] (volume to ml, weight to g)
  cup: [236.588, "ml"], cups: [236.588, "ml"], c: [236.588, "ml"], tbsp: [14.787, "ml"], tablespoon: [14.787, "ml"], tablespoons: [14.787, "ml"], T: [14.787, "ml"],
  tsp: [4.929, "ml"], teaspoon: [4.929, "ml"], teaspoons: [4.929, "ml"], t: [4.929, "ml"], "fl oz": [29.574, "ml"], quart: [946.35, "ml"], quarts: [946.35, "ml"], pint: [473.18, "ml"], pints: [473.18, "ml"],
  oz: [28.35, "g"], ounce: [28.35, "g"], ounces: [28.35, "g"], lb: [453.6, "g"], lbs: [453.6, "g"], pound: [453.6, "g"], pounds: [453.6, "g"],
};
const metricOut = (v, unit) => {
  if (unit === "ml" && v >= 1000) return [round(v / 1000, 2), "l"];
  if (unit === "g" && v >= 1000) return [round(v / 1000, 2), "kg"];
  return [v < 10 ? round(v, 1) : Math.round(v / (v < 100 ? 1 : 5)) * (v < 100 ? 1 : 5), unit];
};
export function scaleLine(line, factor, { metric = false } = {}) {
  const re = new RegExp(`^(\\s*[-*•]?\\s*)(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?(\\s*)(fl oz|[A-Za-z]+\\.?)?`);
  const m = re.exec(line);
  if (!m) {
    if (metric) return line.replace(/(\d+)\s*°\s*F\b/g, (_, f) => `${Math.round(((f - 32) * 5) / 9 / 5) * 5}°C`);
    return line;
  }
  const a = parseQty(m[2]) * factor, b = m[3] ? parseQty(m[3]) * factor : null;
  let unit = m[5] ? m[5].replace(/\.$/, "") : "";
  const rest = line.slice(m[0].length);
  const conv = metric && unit && METRIC[unit] ? METRIC[unit] : null;
  if (conv) {
    const [va, ua] = metricOut(a * conv[0], conv[1]);
    const vb = b != null ? metricOut(b * conv[0], conv[1])[0] : null;
    return `${m[1]}${va}${vb != null ? "–" + vb : ""} ${ua}${rest}`;
  }
  return `${m[1]}${formatQty(a)}${b != null ? "–" + formatQty(b) : ""}${m[4]}${m[5] || ""}${rest}`;
}
export const scaleRecipe = (text, factor, opts) => String(text).split("\n").map((l) => scaleLine(l, factor, opts)).join("\n");

/* ---------------------------------------------------------------- cooking */
export const COOK_VOL = { // ml
  tsp: ["teaspoon", 4.92892], tbsp: ["tablespoon", 14.7868], cup: ["cup (US)", 236.588], mcup: ["cup (metric)", 250], ukcup: ["cup (UK)", 284.131],
  floz: ["fl oz (US)", 29.5735], ukfloz: ["fl oz (UK)", 28.4131], ml: ["millilitre", 1], l: ["litre", 1000], pint: ["pint (US)", 473.176], ukpint: ["pint (UK)", 568.261],
};
export const COOK_WT = { g: ["gram", 1], kg: ["kilogram", 1000], oz: ["ounce", 28.3495], lb: ["pound", 453.592] };
// grams per US cup
export const DENSITY = {
  water: ["Water", 236.6], milk: ["Milk", 245], cream: ["Heavy cream", 238], oil: ["Vegetable oil", 218], butter: ["Butter", 227],
  flour: ["Flour, all-purpose", 125], bread: ["Flour, bread", 130], cake: ["Flour, cake", 114], wholewheat: ["Flour, whole wheat", 120],
  sugar: ["Sugar, white", 200], brown: ["Sugar, brown (packed)", 220], icing: ["Sugar, icing / powdered", 120],
  honey: ["Honey", 340], maple: ["Maple syrup", 315], rice: ["Rice, uncooked", 185], oats: ["Rolled oats", 90],
  salt: ["Salt, table", 292], kosherd: ["Salt, kosher (light, flaky)", 135], koshm: ["Salt, kosher (coarse, dense)", 240],
  cocoa: ["Cocoa powder", 85], cornstarch: ["Cornstarch", 128], yogurt: ["Yogurt", 245], nuts: ["Nuts, chopped", 120],
  chips: ["Chocolate chips", 170], pb: ["Peanut butter", 258], parm: ["Parmesan, grated", 100], cornmeal: ["Cornmeal", 150],
};
export function cookConvert(value, from, to, ingredient = "water") {
  const g = (DENSITY[ingredient] || DENSITY.water)[1] / 236.588; // grams per ml
  const fromVol = COOK_VOL[from], fromWt = COOK_WT[from], toVol = COOK_VOL[to], toWt = COOK_WT[to];
  if (!(fromVol || fromWt) || !(toVol || toWt)) return NaN;
  const grams = fromWt ? value * fromWt[1] : value * fromVol[1] * g;
  return toWt ? grams / toWt[1] : grams / g / toVol[1];
}
export const OVEN = [[1, 140, 275], [2, 150, 300], [3, 170, 325], [4, 180, 350], [5, 190, 375], [6, 200, 400], [7, 220, 425], [8, 230, 450], [9, 240, 475]];
export const cToF = (c) => (c * 9) / 5 + 32;
export const fToC = (f) => ((f - 32) * 5) / 9;
// shape: round (d), square (s), rect (w,l) — any consistent length unit.
export function panArea({ shape, a, b }) { return shape === "round" ? Math.PI * (a / 2) ** 2 : shape === "square" ? a * a : a * b; }
