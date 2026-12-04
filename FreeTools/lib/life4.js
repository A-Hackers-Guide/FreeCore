// FreeTools round 4 (life4): pure helpers for productivity & home tools:
// meeting cost, agenda timing, decision matrix, pros & cons, teleprompter pace,
// recipe nutrition (approximate built-in food table), mortgage overpayments,
// carbon footprint (approximate factors), rent vs buy, tyre sizes, checklists.
// No DOM: tested in tests/life4.test.mjs.

/* ========================================================== meeting cost */
// people: [{ n, rate, per: "hour"|"year" }]; hoursPerYear converts salaries.
export function hourlyCost(people, hoursPerYear = 2080, overhead = 0) {
  return people.reduce((s, p) => s + (Number(p.n) || 0) * (p.per === "year" ? (Number(p.rate) || 0) / hoursPerYear : Number(p.rate) || 0), 0) * (1 + overhead / 100);
}
export const meetingCost = (perHour, ms) => (perHour * ms) / 3600000;

/* ================================================================ agenda */
// items: [{ title, min }], start: minutes since midnight. Returns start/end per item.
export function agendaPlan(items, start = 9 * 60) {
  let t = start;
  const rows = items.map((it) => { const s = t; t += Math.max(0, Number(it.min) || 0); return { ...it, start: s, end: t }; });
  return { rows, end: t, total: t - start };
}
export const hhmm = (mins) => { const m = ((Math.round(mins) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

/* ======================================================= decision matrix */
// scores[o][c] on any scale; weights per criterion. Returns ranked options.
export function decisionMatrix(options, criteria, scores) {
  const wsum = criteria.reduce((s, c) => s + Math.max(0, Number(c.weight) || 0), 0) || 1;
  const max = Math.max(1, ...scores.flat().map(Number).filter(Number.isFinite));
  const rows = options.map((o, i) => {
    const total = criteria.reduce((s, c, j) => s + (Number(scores[i]?.[j]) || 0) * Math.max(0, Number(c.weight) || 0), 0);
    return { option: o, index: i, total, pct: (total / (wsum * max)) * 100 };
  });
  const ranked = rows.slice().sort((a, b) => b.total - a.total);
  ranked.forEach((r, k) => { r.rank = k + 1; });
  return { rows, ranked, tie: ranked.length > 1 && Math.abs(ranked[0].total - ranked[1].total) < 1e-9 };
}

/* ============================================================ pros & cons */
export function prosCons(pros, cons) {
  const sum = (l) => l.reduce((s, x) => s + (Number(x.weight) || 0), 0);
  const p = sum(pros), c = sum(cons), total = p + c;
  const ratio = total ? p / total : 0.5;
  const verdict = !total ? "Add some pros and cons." : ratio >= 0.65 ? "Clearly worth it" : ratio >= 0.55 ? "Leaning yes" : ratio > 0.45 ? "Too close to call" : ratio > 0.35 ? "Leaning no" : "Probably not";
  return { pros: p, cons: c, net: p - c, ratio, verdict };
}

/* ========================================================= teleprompter */
export const speechSeconds = (words, wpm) => (wpm > 0 ? (words / wpm) * 60 : 0);
// Pixels per second so a script of `height` px scrolls in time for `wpm`.
export const scrollSpeed = (heightPx, words, wpm) => { const s = speechSeconds(words, wpm); return s > 0 ? heightPx / s : 0; };

/* ============================================================== nutrition */
// [name, aliases, kcal, protein g, carbs g, fat g, fibre g (all per 100 g), grams per cup, grams per piece]
// Approximate values from public food-composition tables (rounded).
export const FOODS = [
  ["flour", "all-purpose flour,plain flour,wheat flour", 364, 10.3, 76.3, 1, 2.7, 125, 0],
  ["wholemeal flour", "whole wheat flour,wholewheat flour", 340, 13.2, 72, 2.5, 10.7, 120, 0],
  ["sugar", "white sugar,caster sugar,granulated sugar", 387, 0, 100, 0, 0, 200, 4],
  ["brown sugar", "", 380, 0.1, 98, 0, 0, 220, 0],
  ["icing sugar", "powdered sugar,confectioners sugar", 389, 0, 100, 0, 0, 120, 0],
  ["butter", "", 717, 0.9, 0.1, 81, 0, 227, 14],
  ["egg", "eggs", 143, 12.6, 0.7, 9.5, 0, 243, 50],
  ["milk", "whole milk", 61, 3.2, 4.8, 3.3, 0, 244, 0],
  ["skim milk", "skimmed milk,semi-skimmed milk", 40, 3.4, 5, 1.2, 0, 245, 0],
  ["olive oil", "oil,vegetable oil,sunflower oil,canola oil,rapeseed oil", 884, 0, 0, 100, 0, 216, 0],
  ["white rice", "rice,basmati rice,jasmine rice", 365, 7.1, 80, 0.7, 1.3, 185, 0],
  ["cooked rice", "boiled rice", 130, 2.7, 28, 0.3, 0.4, 158, 0],
  ["pasta", "spaghetti,penne,macaroni,noodles", 371, 13, 75, 1.5, 3.2, 100, 0],
  ["cooked pasta", "boiled pasta", 158, 5.8, 31, 0.9, 1.8, 140, 0],
  ["oats", "rolled oats,porridge oats,oatmeal", 389, 16.9, 66, 6.9, 10.6, 81, 0],
  ["bread", "slice of bread,white bread", 265, 9, 49, 3.2, 2.7, 0, 30],
  ["tortilla", "wrap,flour tortilla", 304, 8, 50, 8, 3.5, 0, 45],
  ["chicken breast", "chicken", 120, 22.5, 0, 2.6, 0, 140, 174],
  ["ground beef", "minced beef,beef mince,beef", 254, 17.2, 0, 20, 0, 225, 0],
  ["pork", "pork loin,pork chop", 143, 21, 0, 6.3, 0, 0, 150],
  ["bacon", "rasher", 541, 37, 1.4, 42, 0, 0, 8],
  ["ham", "", 145, 21, 1.5, 5.5, 0, 0, 28],
  ["salmon", "", 208, 20, 0, 13, 0, 0, 170],
  ["tuna", "canned tuna,tinned tuna", 116, 26, 0, 0.8, 0, 0, 142],
  ["shrimp", "prawns,prawn", 99, 24, 0.2, 0.3, 0, 145, 6],
  ["tofu", "", 76, 8, 1.9, 4.8, 0.3, 248, 0],
  ["cheddar", "cheese,cheddar cheese", 403, 25, 1.3, 33, 0, 113, 28],
  ["mozzarella", "", 280, 28, 3.1, 17, 0, 112, 28],
  ["parmesan", "parmigiano", 431, 38, 4.1, 29, 0, 100, 0],
  ["cream cheese", "", 342, 6, 4, 34, 0, 232, 0],
  ["yogurt", "yoghurt,plain yogurt,natural yogurt", 61, 3.5, 4.7, 3.3, 0, 245, 0],
  ["cream", "double cream,heavy cream,whipping cream", 340, 2.8, 2.7, 36, 0, 238, 0],
  ["sour cream", "", 198, 2.4, 4.6, 19, 0, 230, 0],
  ["mayonnaise", "mayo", 680, 1, 0.6, 75, 0, 220, 0],
  ["potato", "potatoes", 77, 2, 17, 0.1, 2.2, 150, 213],
  ["sweet potato", "sweet potatoes", 86, 1.6, 20, 0.1, 3, 133, 130],
  ["onion", "onions", 40, 1.1, 9.3, 0.1, 1.7, 160, 110],
  ["garlic", "garlic clove,cloves garlic,clove", 149, 6.4, 33, 0.5, 2.1, 136, 3],
  ["tomato", "tomatoes", 18, 0.9, 3.9, 0.2, 1.2, 180, 123],
  ["canned tomatoes", "chopped tomatoes,tinned tomatoes", 32, 1.6, 7, 0.3, 1.9, 240, 400],
  ["carrot", "carrots", 41, 0.9, 9.6, 0.2, 2.8, 128, 61],
  ["broccoli", "", 34, 2.8, 6.6, 0.4, 2.6, 91, 0],
  ["spinach", "", 23, 2.9, 3.6, 0.4, 2.2, 30, 0],
  ["bell pepper", "pepper,peppers,capsicum", 31, 1, 6, 0.3, 2.1, 149, 119],
  ["mushroom", "mushrooms", 22, 3.1, 3.3, 0.3, 1, 70, 18],
  ["cucumber", "", 15, 0.7, 3.6, 0.1, 0.5, 119, 300],
  ["lettuce", "salad leaves", 15, 1.4, 2.9, 0.2, 1.3, 47, 0],
  ["zucchini", "courgette", 17, 1.2, 3.1, 0.3, 1, 124, 196],
  ["peas", "", 81, 5.4, 14.5, 0.4, 5.1, 145, 0],
  ["corn", "sweetcorn,maize", 86, 3.3, 19, 1.4, 2, 145, 0],
  ["apple", "apples", 52, 0.3, 14, 0.2, 2.4, 125, 182],
  ["banana", "bananas", 89, 1.1, 23, 0.3, 2.6, 150, 118],
  ["orange", "oranges", 47, 0.9, 12, 0.1, 2.4, 180, 131],
  ["lemon juice", "lemon,lime juice,lime", 22, 0.4, 6.9, 0.2, 0.3, 244, 48],
  ["strawberries", "strawberry", 32, 0.7, 7.7, 0.3, 2, 152, 12],
  ["blueberries", "blueberry", 57, 0.7, 14.5, 0.3, 2.4, 148, 0],
  ["raisins", "sultanas", 299, 3.1, 79, 0.5, 3.7, 145, 0],
  ["avocado", "", 160, 2, 8.5, 14.7, 6.7, 150, 150],
  ["black beans", "beans,kidney beans", 132, 8.9, 23.7, 0.5, 8.7, 172, 0],
  ["chickpeas", "garbanzo", 164, 8.9, 27.4, 2.6, 7.6, 164, 0],
  ["lentils", "", 116, 9, 20, 0.4, 7.9, 198, 0],
  ["quinoa", "cooked quinoa", 120, 4.4, 21.3, 1.9, 2.8, 185, 0],
  ["couscous", "", 112, 3.8, 23, 0.2, 1.4, 157, 0],
  ["peanut butter", "", 588, 25, 20, 50, 6, 258, 0],
  ["almonds", "almond", 579, 21, 22, 50, 12.5, 143, 1.2],
  ["walnuts", "walnut", 654, 15, 14, 65, 6.7, 117, 4],
  ["honey", "", 304, 0.3, 82, 0, 0.2, 339, 0],
  ["maple syrup", "syrup", 260, 0, 67, 0.1, 0, 315, 0],
  ["dark chocolate", "chocolate,chocolate chips", 598, 7.8, 46, 43, 11, 175, 0],
  ["cocoa powder", "cocoa", 228, 19.6, 58, 13.7, 37, 86, 0],
  ["coconut milk", "", 230, 2.3, 6, 24, 2.2, 240, 0],
  ["soy sauce", "", 53, 8, 4.9, 0.6, 0.8, 255, 0],
  ["ketchup", "tomato sauce", 101, 1, 27, 0.1, 0.3, 240, 0],
  ["water", "stock,broth,salt,pepper,baking powder,baking soda,vanilla,spices", 0, 0, 0, 0, 0, 240, 0],
];
const UNITS = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.3495, ounce: 28.3495, ounces: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592 };
const VOL = { cup: 1, cups: 1, c: 1, tbsp: 1 / 16, tablespoon: 1 / 16, tablespoons: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48, teaspoons: 1 / 48, ml: 1 / 240, l: 1000 / 240, litre: 1000 / 240, liter: 1000 / 240 };
const FRACS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
export function findFood(text) {
  const t = " " + String(text).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ") + " ";
  let best = null;
  for (const f of FOODS) for (const name of [f[0], ...f[1].split(",").filter(Boolean)]) {
    if (t.includes(" " + name + " ") && (!best || name.length > best.len)) best = { food: f, len: name.length };
  }
  return best && best.food;
}
// "2 cups flour", "1 1/2 tbsp butter", "200g chicken", "3 eggs" → grams + food.
export function parseIngredient(line) {
  let s = String(line).trim().toLowerCase();
  if (!s) return null;
  for (const [k, v] of Object.entries(FRACS)) s = s.replace(k, " " + v);
  s = s.replace(/(\d+)\s+(0\.\d+)/, (m, x, y) => String(Number(x) + Number(y))).trim();
  const m = /^(\d+(?:[.,]\d+)?)?(?:\s+(\d+)\/(\d+)|\/(\d+))?\s*([a-z]+)?\.?\s*(?:of\s+)?(.*)$/.exec(s.replace(/(\d)([a-z])/g, "$1 $2"));
  let qty = 1, unit = "", rest = s;
  if (m && (m[1] || m[2])) {
    qty = m[1] ? Number(m[1].replace(",", ".")) : 0;
    if (m[2]) qty += Number(m[2]) / Number(m[3]);
    if (m[4]) qty = Number(m[1]) / Number(m[4]);
    unit = m[5] || ""; rest = m[6] || "";
    if (!(unit in UNITS) && !(unit in VOL)) { rest = (unit + " " + rest).trim(); unit = ""; }
  }
  const food = findFood(rest || s);
  if (!food) return { line, qty, unit, food: null, grams: 0 };
  let grams;
  if (unit in UNITS) grams = qty * UNITS[unit];
  else if (unit in VOL) grams = qty * VOL[unit] * (food[7] || 240);
  else grams = qty * (food[8] || food[7] || 100);
  return { line, qty, unit, food, grams };
}
export function nutrition(lines, servings = 1) {
  const items = String(lines).split(/\r?\n/).map(parseIngredient).filter(Boolean);
  const tot = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, grams: 0 };
  for (const it of items) {
    if (!it.food) continue;
    const k = it.grams / 100, f = it.food;
    it.kcal = f[2] * k; it.protein = f[3] * k; it.carbs = f[4] * k; it.fat = f[5] * k; it.fibre = f[6] * k;
    tot.kcal += it.kcal; tot.protein += it.protein; tot.carbs += it.carbs; tot.fat += it.fat; tot.fibre += it.fibre; tot.grams += it.grams;
  }
  const s = Math.max(1, servings);
  const per = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, v / s]));
  return { items, total: tot, per, unknown: items.filter((i) => !i.food).length };
}

/* ======================================================= mortgage overpay */
export const payment = (P, annual, months) => { const r = annual / 1200; return r ? (P * r) / (1 - Math.pow(1 + r, -months)) : P / months; };
// Amortise with a regular extra payment and one-off lump sums [{ month, amount }].
// mode "term" keeps the payment (finish sooner); "payment" re-calculates it after each lump.
export function amortize(P, annual, months, { extra = 0, lumps = [], mode = "term" } = {}) {
  const r = annual / 1200;
  let bal = P, pay = payment(P, annual, months), interest = 0, m = 0;
  const rows = [];
  while (bal > 0.005 && m < months * 2) {
    m++;
    const i = bal * r;
    let princ = Math.min(bal, pay - i);
    let ex = Math.min(bal - princ, extra);
    const lump = lumps.filter((l) => Number(l.month) === m).reduce((s, l) => s + Number(l.amount || 0), 0);
    const lumpPaid = Math.min(bal - princ - ex, lump);
    bal -= princ + ex + lumpPaid;
    interest += i;
    rows.push({ month: m, payment: princ + i, interest: i, principal: princ, extra: ex + lumpPaid, balance: Math.max(0, bal) });
    if (mode === "payment" && lumpPaid > 0 && bal > 0.005 && m < months) pay = payment(bal, annual, months - m);
    if (m >= months && mode === "payment") break;
  }
  return { rows, months: m, interest, firstPayment: payment(P, annual, months), lastPayment: pay, totalPaid: P + interest };
}

/* ================================================================ carbon */
// kg CO2e per unit (approximate, rounded from public UK/EU/US factor sets).
export const CARBON = {
  petrolKm: 0.17, dieselKm: 0.17, hybridKm: 0.12, evKm: 0.05, busKm: 0.1, trainKm: 0.035, shortFlightKm: 0.15, longFlightKm: 0.15,
  electricityKWh: 0.4, gasKWh: 0.18, oilLitre: 2.54,
  diet: { meat: 3300, average: 2500, lowmeat: 1900, pescatarian: 1700, vegetarian: 1700, vegan: 1500 },
};
export function footprint({ petrolKm = 0, dieselKm = 0, hybridKm = 0, evKm = 0, busKm = 0, trainKm = 0, flightsShort = 0, flightsLong = 0, kwh = 0, gasKwh = 0, oilL = 0, people = 1, diet = "average", greenPower = false }) {
  const C = CARBON;
  const travel = (petrolKm * C.petrolKm + dieselKm * C.dieselKm + hybridKm * C.hybridKm + evKm * C.evKm * (greenPower ? 0.2 : 1) + busKm * C.busKm + trainKm * C.trainKm) * 52;
  const flights = flightsShort * 2 * 1100 * C.shortFlightKm + flightsLong * 2 * 6500 * C.longFlightKm; // return trips
  const home = ((kwh * 12) * C.electricityKWh * (greenPower ? 0.1 : 1) + gasKwh * 12 * C.gasKWh + oilL * 12 * C.oilLitre) / Math.max(1, people);
  const food = C.diet[diet] || C.diet.average;
  const total = travel + flights + home + food;
  return { travel, flights, home, food, total, tonnes: total / 1000 };
}

/* ========================================================== rent vs buy */
export function rentVsBuy({ price, down, rate, years = 25, horizon = 10, taxPct = 1, maintPct = 1, insurance = 0, growth = 3, buyCostPct = 3, sellCostPct = 5, rent, rentGrowth = 3, invest = 5 }) {
  horizon = Math.min(100, Math.max(1, Math.round(Number(horizon) || 1)));
  const loan = price - down, months = Math.max(1, Math.round(years * 12)), pay = payment(loan, rate, months);
  let bal = loan, value = price, r = rent, pot = down + price * (buyCostPct / 100); // renter invests what the buyer spent upfront
  let buyerSpent = down + price * (buyCostPct / 100), renterSpent = 0;
  const yearly = [];
  for (let m = 1; m <= horizon * 12; m++) {
    const i = bal * (rate / 1200);
    const mp = m <= months ? Math.min(pay, bal + i) : 0;
    bal = Math.max(0, bal + i - mp);
    const own = mp + (value * (taxPct + maintPct)) / 1200 + insurance / 12;
    buyerSpent += own; renterSpent += r;
    pot = pot * (1 + invest / 1200) + (own - r);
    value *= 1 + growth / 1200;
    if (m % 12 === 0) { r *= 1 + rentGrowth / 100; yearly.push({ year: m / 12, buyerWorth: value * (1 - sellCostPct / 100) - bal, renterWorth: pot, value, balance: bal }); }
  }
  const last = yearly[yearly.length - 1];
  return { payment: pay, yearly, buyerWorth: last.buyerWorth, renterWorth: last.renterWorth, better: last.buyerWorth >= last.renterWorth ? "buy" : "rent", breakEven: (yearly.find((y) => y.buyerWorth >= y.renterWorth) || {}).year || null, buyerSpent, renterSpent };
}

/* ================================================================== tyres */
export function parseTyre(s) {
  const m = /(\d{3})\s*\/\s*(\d{2,3})\s*[A-Z]*\s*R?\s*(\d{2}(?:\.\d)?)/i.exec(String(s));
  if (!m) throw new Error("Write it like 205/55 R16.");
  const width = +m[1], aspect = +m[2], rim = +m[3];
  const sidewall = (width * aspect) / 100, diameter = rim * 25.4 + 2 * sidewall, circ = Math.PI * diameter;
  return { width, aspect, rim, sidewall, diameter, circumference: circ, revsPerKm: 1e6 / circ };
}
export function compareTyres(a, b) {
  const A = parseTyre(a), B = parseTyre(b);
  const diff = (B.diameter - A.diameter) / A.diameter;
  return { a: A, b: B, diffPct: diff * 100, speedoAt100: 100 * (1 + diff) };
}

/* ============================================================= checklists */
export const CHECKLISTS = {
  moving: ["8 weeks before: book movers or van hire", "Declutter: sell, donate or recycle", "Collect boxes, tape and markers", "Tell your landlord / start the sale paperwork", "4 weeks before: change your address with the bank, employer and doctor", "Redirect your post", "Arrange meter readings for moving day", "Set up internet at the new place", "Transfer or cancel insurance, energy and water", "Pack a first-night box: kettle, chargers, toiletries, bedding", "Label boxes by room", "Defrost the freezer the day before", "Moving day: take photos of meter readings", "Check every room, cupboard and the loft before leaving", "Hand over keys", "Update your address on driving licence and voter registration"],
  travel: ["Passport / ID (check expiry)", "Tickets and booking references", "Travel insurance", "Bank cards and some local cash", "Phone, charger and plug adapter", "Medication and prescriptions", "Toiletries (liquids under 100 ml for carry-on)", "Clothes for each day + one spare", "Comfortable shoes", "Sunglasses / sun cream", "Headphones", "Reusable water bottle", "Tell your bank you're travelling", "Check in online", "Water plants, take out rubbish, lock windows"],
  camping: ["Tent, pegs and mallet", "Sleeping bag and mat", "Pillow", "Head torch and spare batteries", "Stove, fuel and lighter", "Pan, mug, cutlery", "Water bottles / container", "Food and snacks", "First-aid kit", "Rain jacket and warm layers", "Sun cream and insect repellent", "Bin bags", "Toilet paper and trowel", "Map and charged phone", "Pocket knife"],
  newjob: ["Confirm start date, time and where to go", "Send ID and bank details for payroll", "Plan the commute and do a test run", "Prepare clothes for the first week", "Read the company website and recent news", "Prepare a short introduction about yourself", "Write questions for your manager", "Set up email, calendar and passwords on day one", "Learn names: write them down", "Book a 30/60/90-day check-in"],
  baby: ["Car seat (fitted and checked)", "Cot or Moses basket with a firm mattress", "Nappies and wipes", "Baby clothes (newborn and 0-3 months)", "Muslin cloths", "Feeding: bottles or breastfeeding supplies", "Hospital bag packed", "Baby monitor", "Room thermometer", "Register the birth", "Add baby to health insurance / GP"],
  party: ["Set date, time and guest list", "Book the venue", "Send invitations", "Plan food and drink (note allergies)", "Order cake", "Decorations", "Music playlist", "Plates, cups, napkins", "Games or activities", "Bin bags for clean-up", "Thank-you messages afterwards"],
};
export const CHECKLIST_NAMES = { moving: "Moving house", travel: "Travel packing", camping: "Camping", newjob: "Starting a new job", baby: "New baby", party: "Party planning" };
export const progress = (items) => { const done = items.filter((i) => i.done).length; return { done, total: items.length, pct: items.length ? (done / items.length) * 100 : 0 }; };
