// FreeTools round 3 (life3): pure helpers for running pace, heart-rate zones,
// calories burned, sleep cycles, size charts, home-project quantities,
// electricity cost, debt payoff, ROI/CAGR, margin/markup, budgets, group
// expense settle-up and habit streaks. Tested in tests/life3.test.mjs.

/* ------------------------------------------------------------------ time */
// "50:00" → 3000, "1:23:45" → 5025, "45" → 45 min? No: a bare number is minutes.
export function parseTime(s) {
  s = String(s ?? "").trim();
  if (!s) return NaN;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) * 60;
  const hms = /^(?:(\d+)h)?\s*(?:(\d+)m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)s)?$/i.exec(s);
  if (hms && (hms[1] || hms[2] || hms[3])) return (+hms[1] || 0) * 3600 + (+hms[2] || 0) * 60 + (+hms[3] || 0);
  const parts = s.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return NaN;
  return parts.reduce((a, p) => a * 60 + Number(p), 0);
}
export function fmtTime(sec, { forceHours = false } = {}) {
  if (!Number.isFinite(sec)) return "—";
  const neg = sec < 0;
  let t = Math.round(Math.abs(sec));
  const hh = Math.floor(t / 3600); t -= hh * 3600;
  const mm = Math.floor(t / 60), ss = t - mm * 60;
  const s2 = String(ss).padStart(2, "0");
  return (neg ? "−" : "") + (hh || forceHours ? `${hh}:${String(mm).padStart(2, "0")}:${s2}` : `${mm}:${s2}`);
}

/* ---------------------------------------------------------------- running */
export const KM_PER_MILE = 1.609344;
export const RACES = [["1 mile", KM_PER_MILE], ["5 km", 5], ["10 km", 10], ["15 km", 15], ["10 miles", 10 * KM_PER_MILE], ["Half marathon", 21.0975], ["Marathon", 42.195]];
// Any two of { km, sec, paceSec (per km) } → all three.
export function solvePace({ km, sec, paceSec }) {
  const ok = (x) => Number.isFinite(x) && x > 0;
  if (ok(km) && ok(sec)) return { km, sec, paceSec: sec / km };
  if (ok(km) && ok(paceSec)) return { km, sec: paceSec * km, paceSec };
  if (ok(sec) && ok(paceSec)) return { km: sec / paceSec, sec, paceSec };
  return null;
}
export const speedKmh = (paceSec) => 3600 / paceSec;
export const riegel = (t1, d1, d2, k = 1.06) => t1 * Math.pow(d2 / d1, k);
// Splits every `unit` km (1 or 1.609…) up to km: [{ at, sec }]; the last one may be partial.
export function splits(km, paceSec, unit = 1) {
  const out = [];
  for (let d = unit; d < km - 1e-9 && out.length < 500; d += unit) out.push({ at: d, sec: d * paceSec });
  out.push({ at: km, sec: km * paceSec });
  return out;
}

/* ------------------------------------------------------------- heart rate */
export const HR_METHODS = [["tanaka", "Tanaka: 208 − 0.7 × age"], ["fox", "Classic: 220 − age"], ["gulati", "Gulati (women): 206 − 0.88 × age"]];
export function hrMax(age, method = "tanaka") {
  if (method === "fox") return 220 - age;
  if (method === "gulati") return 206 - 0.88 * age;
  return 208 - 0.7 * age;
}
export const ZONES = [
  [1, "Very light", "Warm-up, recovery", 0.5, 0.6],
  [2, "Light", "Easy endurance, fat burning", 0.6, 0.7],
  [3, "Moderate", "Aerobic fitness", 0.7, 0.8],
  [4, "Hard", "Threshold, speed endurance", 0.8, 0.9],
  [5, "Maximum", "Short all-out efforts", 0.9, 1.0],
];
// Karvonen when resting HR is given: rest + pct × (max − rest); otherwise pct × max.
export const hrAt = (pct, max, rest) => (Number.isFinite(rest) && rest > 0 ? rest + pct * (max - rest) : pct * max);
export function hrZones(max, rest) {
  return ZONES.map(([n, name, use, lo, hi]) => ({ n, name, use, lo: Math.round(hrAt(lo, max, rest)), hi: Math.round(hrAt(hi, max, rest)) }));
}

/* --------------------------------------------------------------- calories */
// MET values from the Compendium of Physical Activities (2011/2024), rounded.
export const ACTIVITIES = [
  ["Walking", [["Walking, slow (3 km/h, 2 mph)", 2.0], ["Walking, moderate (5 km/h, 3 mph)", 3.5], ["Walking, brisk (6.4 km/h, 4 mph)", 5.0], ["Walking uphill / hiking", 6.0], ["Hiking with a pack", 7.8], ["Nordic walking", 4.8], ["Stair climbing", 8.8], ["Walking the dog", 3.0]]],
  ["Running", [["Jogging, general", 7.0], ["Running 8 km/h (5 mph)", 8.3], ["Running 9.7 km/h (6 mph)", 9.8], ["Running 11.3 km/h (7 mph)", 11.0], ["Running 12.9 km/h (8 mph)", 11.8], ["Running 16 km/h (10 mph)", 14.5], ["Trail running", 9.0], ["Treadmill running, moderate", 9.0]]],
  ["Cycling", [["Cycling, leisurely (<16 km/h, <10 mph)", 4.0], ["Cycling, moderate (19-22 km/h)", 8.0], ["Cycling, fast (22-25 km/h)", 10.0], ["Cycling, racing (>32 km/h)", 15.8], ["Mountain biking", 8.5], ["Stationary bike, moderate", 6.8], ["Stationary bike, vigorous", 8.8], ["Indoor cycling class", 8.5]]],
  ["Swimming & water", [["Swimming, leisurely", 6.0], ["Swimming laps, freestyle, moderate", 5.8], ["Swimming laps, freestyle, fast", 9.8], ["Breaststroke", 5.3], ["Backstroke", 4.8], ["Water aerobics", 5.5], ["Kayaking / canoeing", 5.0], ["Rowing machine, moderate", 7.0], ["Stand-up paddleboarding", 6.0]]],
  ["Gym & fitness", [["Weight training, light", 3.5], ["Weight training, vigorous", 6.0], ["Circuit training", 8.0], ["HIIT", 8.0], ["Aerobics class", 7.3], ["Elliptical trainer", 5.0], ["Yoga, hatha", 2.5], ["Yoga, power", 4.0], ["Pilates", 3.0], ["Stretching", 2.3], ["Jumping rope", 11.8], ["Calisthenics (push-ups, sit-ups)", 3.8]]],
  ["Sports", [["Football / soccer, casual", 7.0], ["Basketball, game", 8.0], ["Tennis, singles", 8.0], ["Tennis, doubles", 6.0], ["Badminton", 5.5], ["Volleyball", 4.0], ["Golf, walking with clubs", 4.8], ["Table tennis", 4.0], ["Ice skating", 7.0], ["Skiing, downhill", 5.3], ["Cross-country skiing", 9.0], ["Martial arts", 10.3], ["Boxing, sparring", 7.8], ["Climbing / bouldering", 7.5], ["Dancing, general", 5.0], ["Squash", 7.3]]],
  ["Home & daily life", [["Housework, general", 3.3], ["Vacuuming", 3.3], ["Gardening", 3.8], ["Mowing the lawn (push mower)", 5.5], ["Shovelling snow", 5.3], ["Cooking", 2.0], ["Playing with children, active", 5.8], ["Carrying groceries upstairs", 7.5], ["Sitting, desk work", 1.5], ["Standing, light work", 2.3], ["Sleeping", 0.95]]],
];
export const kcalBurned = (met, kg, minutes) => met * kg * (minutes / 60);

/* ------------------------------------------------------------------ sleep */
export const CYCLE_MIN = 90;
const wrap = (m) => ((Math.round(m) % 1440) + 1440) % 1440;
export const hhmm = (m) => { m = wrap(m); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export function parseHHMM(s) {
  const m = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?$/i.exec(String(s ?? "").trim());
  if (!m || (!m[2] && !m[3])) return NaN;
  let hh = +m[1]; const mm = m[2] ? +m[2] : 0;
  if (m[3]) { if (hh < 1 || hh > 12) return NaN; if (hh === 12) hh = 0; if (/^p/i.test(m[3])) hh += 12; }
  return hh < 24 && mm < 60 ? hh * 60 + mm : NaN;
}
// To wake at `wake` (minutes of day): bedtimes for 6,5,4,3 cycles.
export function bedtimes(wake, fall = 15, cycles = [6, 5, 4, 3]) {
  return cycles.map((c) => ({ cycles: c, hours: (c * CYCLE_MIN) / 60, at: wrap(wake - c * CYCLE_MIN - fall) }));
}
// Going to bed at `bed`: wake times after 3..6 cycles.
export function waketimes(bed, fall = 15, cycles = [3, 4, 5, 6]) {
  return cycles.map((c) => ({ cycles: c, hours: (c * CYCLE_MIN) / 60, at: wrap(bed + fall + c * CYCLE_MIN) }));
}

/* ------------------------------------------------------------ size charts */
const range = (a, b, s = 1) => { const r = []; for (let x = a; x <= b + 1e-9; x += s) r.push(+x.toFixed(2)); return r; };
// Each chart: { name, systems, rows } where rows[i] = one size in every system.
export const SIZE_CHARTS = {
  shoeMen: { name: "Shoes, men", systems: ["US", "UK", "EU", "cm / JP"], rows: [
    [6, 5, 38.5, 24], [6.5, 5.5, 39, 24.5], [7, 6, 40, 25], [7.5, 6.5, 40.5, 25.5], [8, 7, 41, 26], [8.5, 7.5, 42, 26.5], [9, 8, 42.5, 27], [9.5, 8.5, 43, 27.5],
    [10, 9, 44, 28], [10.5, 9.5, 44.5, 28.5], [11, 10, 45, 29], [11.5, 10.5, 45.5, 29.5], [12, 11, 46, 30], [13, 12, 47.5, 31], [14, 13, 48.5, 32], [15, 14, 49.5, 33]] },
  shoeWomen: { name: "Shoes, women", systems: ["US", "UK", "EU", "cm / JP"], rows: [
    [5, 2.5, 35.5, 22], [5.5, 3, 36, 22.5], [6, 3.5, 36.5, 23], [6.5, 4, 37.5, 23.5], [7, 4.5, 38, 24], [7.5, 5, 38.5, 24.5], [8, 5.5, 39, 25], [8.5, 6, 40, 25.5],
    [9, 6.5, 40.5, 26], [9.5, 7, 41, 26.5], [10, 7.5, 42, 27], [10.5, 8, 42.5, 27.5], [11, 8.5, 43, 28], [12, 9.5, 44.5, 29]] },
  shoeKids: { name: "Shoes, kids", systems: ["US", "UK", "EU", "cm / JP"], rows: [
    ["4C", "3", 19.5, 10], ["5C", "4", 21, 11], ["6C", "5", 22, 12], ["7C", "6", 23.5, 13], ["8C", "7", 25, 14], ["9C", "8", 26, 15], ["10C", "9.5", 27, 16.5], ["11C", "10.5", 28, 17], ["12C", "11.5", 29.5, 18],
    ["13C", "12.5", 31, 19], ["1Y", "13.5", 32, 20], ["2Y", "1.5", 33.5, 21], ["3Y", "2.5", 35, 22], ["4Y", "3.5", 36, 23], ["5Y", "4.5", 37.5, 23.5], ["6Y", "5.5", 38.5, 24], ["7Y", "6", 40, 25]] },
  womenClothes: { name: "Women's dresses & tops", systems: ["Letter", "US", "UK / AU", "EU / FR", "IT", "JP"], rows: [
    ["XXS", 0, 4, 32, 36, 3], ["XS", 2, 6, 34, 38, 5], ["S", 4, 8, 36, 40, 7], ["S", 6, 10, 38, 42, 9], ["M", 8, 12, 40, 44, 11], ["M", 10, 14, 42, 46, 13],
    ["L", 12, 16, 44, 48, 15], ["L", 14, 18, 46, 50, 17], ["XL", 16, 20, 48, 52, 19], ["XXL", 18, 22, 50, 54, 21], ["XXL", 20, 24, 52, 56, 23]] },
  menJackets: { name: "Men's suits & jackets", systems: ["Letter", "US / UK (chest in)", "EU / IT", "Chest cm"], rows: [
    ["XS", 34, 44, 86], ["S", 36, 46, 91], ["S", 38, 48, 97], ["M", 40, 50, 102], ["L", 42, 52, 107], ["L", 44, 54, 112], ["XL", 46, 56, 117], ["XXL", 48, 58, 122], ["XXL", 50, 60, 127], ["3XL", 52, 62, 132]] },
  menShirts: { name: "Men's shirts (collar)", systems: ["Letter", "US / UK (in)", "EU (cm)"], rows: [
    ["XS", 14, 36], ["S", 14.5, 37], ["S", 15, 38], ["M", 15.5, 39], ["M", 16, 41], ["L", 16.5, 42], ["L", 17, 43], ["XL", 17.5, 44], ["XL", 18, 46], ["XXL", 18.5, 47], ["XXL", 19, 48]] },
  rings: { name: "Rings", systems: ["US / CA", "UK / AU", "EU (circumference mm)", "Diameter mm"], rows:
    range(3, 13, 0.5).map((us, i) => {
      const uk = ["F", "G", "H", "I", "J½", "K½", "L½", "M½", "N½", "O½", "P½", "Q½", "R½", "S½", "T½", "U½", "V½", "W½", "X½", "Z", "Z+1"][i];
      const d = ringDiameter(us);
      return [us, uk, Math.round(d * Math.PI * 10) / 10, Math.round(d * 10) / 10];
    }) },
};
// US ring size → inside diameter in mm (standard: 11.63 + 0.8128 × size).
export function ringDiameter(us) { return 11.63 + 0.8128 * us; }
// Find the row where `sys` (index) has `value`: exact (as text) first, else nearest number.
export function findSize(chart, sys, value) {
  const v = String(value).trim().toUpperCase();
  let i = chart.rows.findIndex((r) => String(r[sys]).toUpperCase() === v);
  if (i < 0) {
    const n = Number(String(value).replace(",", "."));
    if (!Number.isFinite(n)) return -1;
    let best = Infinity;
    chart.rows.forEach((r, j) => { const x = Number(r[sys]); if (Number.isFinite(x) && Math.abs(x - n) < best) { best = Math.abs(x - n); i = j; } });
  }
  return i;
}

/* ---------------------------------------------------------- home projects */
// Metric (m, m², litres) or imperial (ft, ft², gallons) - the caller keeps units consistent.
export const OPENINGS = { metric: { door: 1.9, window: 1.5 }, imperial: { door: 21, window: 15 } };
export function paintNeeded({ length, width, height, doors = 0, windows = 0, coats = 2, coverage, ceiling = false, imperial = false, tin }) {
  const o = imperial ? OPENINGS.imperial : OPENINGS.metric;
  const walls = Math.max(0, 2 * (length + width) * height - doors * o.door - windows * o.window);
  const area = walls + (ceiling ? length * width : 0);
  const amount = (area * coats) / coverage;
  return { walls, area, amount, tins: tin > 0 ? Math.ceil(amount / tin - 1e-9) : null };
}
// tileW/tileH in the same unit as the area's length squared (e.g. area m², tiles in m).
export function tilesNeeded({ area, tileW, tileH, gap = 0, waste = 10, perBox = 0 }) {
  const per = (tileW + gap) * (tileH + gap);
  const tiles = Math.ceil((area / per) * (1 + waste / 100) - 1e-9);
  return { tiles, boxes: perBox > 0 ? Math.ceil(tiles / perBox) : null, withWaste: area * (1 + waste / 100) };
}
export function flooringNeeded({ area, waste = 10, boxCoverage }) {
  const need = area * (1 + waste / 100);
  return { need, boxes: boxCoverage > 0 ? Math.ceil(need / boxCoverage - 1e-9) : null };
}
// Standard roll 0.53 m × 10.05 m. Pattern repeat adds to each strip's length.
export function wallpaperRolls({ perimeter, height, rollWidth, rollLength, repeat = 0, openingsWidth = 0 }) {
  const stripLen = height + repeat;
  const perRoll = Math.floor(rollLength / stripLen + 1e-9);
  const strips = Math.ceil(Math.max(0, perimeter - openingsWidth) / rollWidth - 1e-9);
  return { strips, perRoll, rolls: perRoll > 0 ? Math.ceil(strips / perRoll) : Infinity };
}
// Concrete: metric (m, m³, bags of `bagKg`: ~0.0096 m³ per 20 kg ready-mix) or imperial (ft → yd³, 80 lb bag = 0.6 ft³).
export const BAG_YIELD = { metric: [[20, 0.0096], [25, 0.012], [40, 0.0192]], imperial: [[40, 0.3], [60, 0.45], [80, 0.6]] };
export function concreteNeeded({ length, width, depth, waste = 5, imperial = false, bag }) {
  const vol = length * width * depth * (1 + waste / 100); // m³ or ft³
  const y = (imperial ? BAG_YIELD.imperial : BAG_YIELD.metric).find(([w]) => w === bag);
  return { volume: vol, yd3: imperial ? vol / 27 : null, bags: y ? Math.ceil(vol / y[1] - 1e-9) : null };
}

/* ------------------------------------------------------------ electricity */
export const DAYS_PER_MONTH = 365.25 / 12;
export function applianceCost({ watts, hours, qty = 1, price }) {
  const kwhDay = (watts * hours * qty) / 1000;
  return { kwhDay, day: kwhDay * price, month: kwhDay * price * DAYS_PER_MONTH, year: kwhDay * price * 365.25, kwhYear: kwhDay * 365.25 };
}
export const APPLIANCES = [["Fridge-freezer", 150, 24, 0.35], ["LED bulb", 9, 5], ["TV (LED, 55\")", 100, 4], ["Laptop", 50, 6], ["Desktop PC (gaming)", 400, 3], ["Wi-Fi router", 10, 24],
  ["Washing machine", 500, 1], ["Tumble dryer", 2500, 0.7], ["Dishwasher", 1200, 1], ["Electric oven", 2000, 0.7], ["Microwave", 1000, 0.25], ["Kettle", 2200, 0.2],
  ["Air conditioner", 1500, 6], ["Electric heater", 2000, 4], ["Hair dryer", 1800, 0.2], ["Phone charger", 10, 3], ["Games console", 150, 2], ["EV charging (7 kW)", 7000, 1]];

/* ------------------------------------------------------------------- debt */
// debts: [{ name, balance, rate (yearly %), min }], budget per month.
// strategy: "snowball" (smallest balance first) | "avalanche" (highest rate first).
export function payoffPlan(debts, budget, strategy = "avalanche", maxMonths = 1200) {
  const ds = debts.filter((d) => d.balance > 0).map((d, i) => ({ ...d, i, bal: d.balance, interest: 0, paidMonth: null }));
  const minSum = ds.reduce((a, d) => a + Math.min(d.min, d.bal), 0);
  if (!ds.length) return { months: 0, totalInterest: 0, debts: [], schedule: [] };
  if (budget < minSum - 1e-9) return { error: "budget", minSum };
  const order = () => ds.filter((d) => d.bal > 0.005).sort((a, b) => (strategy === "snowball" ? a.bal - b.bal || b.rate - a.rate : b.rate - a.rate || a.bal - b.bal));
  let month = 0, totalInterest = 0, prevBal = ds.reduce((a, d) => a + d.bal, 0);
  const schedule = [];
  while (ds.some((d) => d.bal > 0.005)) {
    if (++month > maxMonths) return { never: true, months: Infinity, totalInterest: Infinity, debts: ds };
    let left = budget, monthInt = 0;
    for (const d of ds) if (d.bal > 0.005) { const it = (d.bal * d.rate) / 1200; d.bal += it; d.interest += it; monthInt += it; }
    for (const d of ds) if (d.bal > 0.005) { const p = Math.min(d.min, d.bal, left); d.bal -= p; left -= p; }
    for (const d of order()) { if (left <= 0.005) break; const p = Math.min(d.bal, left); d.bal -= p; left -= p; }
    totalInterest += monthInt;
    for (const d of ds) if (d.bal <= 0.005 && d.paidMonth == null) { d.bal = 0; d.paidMonth = month; }
    const bal = ds.reduce((a, d) => a + d.bal, 0);
    if (bal > 0.005 && bal >= prevBal - 1e-9) return { never: true, months: Infinity, totalInterest: Infinity, debts: ds };
    prevBal = bal;
    schedule.push({ month, balance: bal, interest: monthInt });
  }
  return { months: month, totalInterest, debts: ds, schedule };
}

/* -------------------------------------------------------------------- ROI */
export function investReturn(start, end, years) {
  const roi = ((end - start) / start) * 100;
  const cagr = years > 0 ? (Math.pow(end / start, 1 / years) - 1) * 100 : NaN;
  return { roi, gain: end - start, cagr, multiple: end / start };
}
export const doublingYears = (ratePct) => Math.log(2) / Math.log(1 + ratePct / 100);
export const rule72 = (ratePct) => 72 / ratePct;

/* ----------------------------------------------------------------- margin */
// Give any two of cost, price, margin (% of price), markup (% of cost).
export function solveMargin({ cost, price, margin, markup }) {
  const ok = Number.isFinite;
  if (ok(cost) && ok(price)) { /* direct */ }
  else if (ok(cost) && ok(margin)) price = cost / (1 - margin / 100);
  else if (ok(cost) && ok(markup)) price = cost * (1 + markup / 100);
  else if (ok(price) && ok(margin)) cost = price * (1 - margin / 100);
  else if (ok(price) && ok(markup)) cost = price / (1 + markup / 100);
  else if (ok(margin) || ok(markup)) {
    const m = ok(margin) ? margin : (markup / (100 + markup)) * 100;
    return { margin: m, markup: (m / (100 - m)) * 100, cost: NaN, price: NaN, profit: NaN };
  } else return null;
  const profit = price - cost;
  return { cost, price, profit, margin: (profit / price) * 100, markup: (profit / cost) * 100 };
}
export const marginToMarkup = (m) => (m / (100 - m)) * 100;
export const markupToMargin = (k) => (k / (100 + k)) * 100;
export function breakEven(fixed, price, unitCost) {
  const contribution = price - unitCost;
  if (!(contribution > 0)) return { units: Infinity, revenue: Infinity, contribution };
  const units = Math.ceil(fixed / contribution - 1e-9);
  return { units, revenue: units * price, contribution, ratio: (contribution / price) * 100 };
}

/* ----------------------------------------------------------------- budget */
export const BUCKETS = [["needs", "Needs", 50], ["wants", "Wants", 30], ["savings", "Savings & debt", 20]];
export function budgetSummary(income, lines) {
  const sums = { needs: 0, wants: 0, savings: 0 };
  for (const l of lines) if (Number.isFinite(l.amount) && sums[l.bucket] !== undefined) sums[l.bucket] += l.amount;
  const spent = sums.needs + sums.wants + sums.savings;
  return {
    sums, spent, left: income - spent,
    buckets: BUCKETS.map(([k, name, target]) => ({ key: k, name, target, amount: sums[k], pct: income > 0 ? (sums[k] / income) * 100 : NaN, targetAmount: (income * target) / 100 })),
  };
}

/* ---------------------------------------------------------- group expenses */
export const toCents = (x) => Math.round(Number(x) * 100);
// people: ["Ann", ...]; expenses: [{ payer, cents, among: [names] }] → { name: net cents (+ is owed) }
export function balances(people, expenses) {
  const bal = Object.fromEntries(people.map((p) => [p, 0]));
  for (const e of expenses) {
    const among = (e.among && e.among.length ? e.among : people).filter((p) => p in bal);
    if (!(e.payer in bal) || !among.length || !Number.isInteger(e.cents)) continue;
    bal[e.payer] += e.cents;
    const share = Math.floor(e.cents / among.length);
    let rem = e.cents - share * among.length;
    for (const p of among) { bal[p] -= share + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
  }
  return bal;
}
// Greedy: biggest debtor pays biggest creditor. Gives at most n-1 payments.
export function settleUp(bal) {
  const cred = [], debt = [];
  for (const [p, c] of Object.entries(bal)) { if (c > 0) cred.push([p, c]); else if (c < 0) debt.push([p, -c]); }
  const out = [];
  while (cred.length && debt.length) {
    cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
    const amt = Math.min(cred[0][1], debt[0][1]);
    out.push({ from: debt[0][0], to: cred[0][0], cents: amt });
    cred[0][1] -= amt; debt[0][1] -= amt;
    if (!cred[0][1]) cred.shift();
    if (!debt[0][1]) debt.shift();
  }
  return out;
}

/* ----------------------------------------------------------------- habits */
// Local date key "YYYY-MM-DD"; arithmetic is done in UTC on the key so DST can't skew it.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addDays(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
// done: array/Set of keys. Current streak counts back from today (or yesterday if today isn't ticked yet).
export function streaks(done, today) {
  const set = done instanceof Set ? done : new Set(done);
  let cur = 0, k = set.has(today) ? today : addDays(today, -1);
  while (set.has(k)) { cur++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null;
  for (const key of [...set].sort()) {
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    best = Math.max(best, run); prev = key;
  }
  return { current: cur, best, total: set.size };
}
