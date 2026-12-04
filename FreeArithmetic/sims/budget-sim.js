// FreeArithmetic simulation: Budget life (a 12-month budget game with needs, wants, savings, surprises and interest).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng } from "../engine/rng.js";

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
// The original "first apartment" scenario. Kept as RULES so older code and tests keep working.
const RULES = {
  income: 3200,                      // take-home pay each month
  bills: 300,                        // transport 150 + phone 50 + utilities/internet 100
  housing: { shared: 900, studio: 1150, apartment: 1450 },
  food: { cook: 300, mix: 450, takeout: 650 },
  saveAPR: 0.045, debtAPR: 0.22,     // yearly rates, charged/paid monthly (APR / 12)
  goal: 3000, months: 12, startCash: 400, startDebt: 1200,
};
// Surprises: negative amounts cost money, positive ones bring money in. Original list.
const EVENTS = [
  { text: "Your bike needs a new chain and tyres.", amt: -180 },
  { text: "The car battery died.", amt: -260 },
  { text: "A trip to the dentist.", amt: -320 },
  { text: "You cracked your phone screen.", amt: -150 },
  { text: "Your pet needs a vet visit.", amt: -240 },
  { text: "A friend's wedding gift and travel.", amt: -200 },
  { text: "The laptop charger broke.", amt: -60 },
  { text: "Extra shifts at work paid overtime.", amt: 220 },
  { text: "You sold an old guitar online.", amt: 120 },
  { text: "A birthday card with money inside.", amt: 50 },
];
// Life stages (original scenarios). "first" is the original game and stays the default.
const STAGES = {
  first: {
    name: "First apartment", who: "You just started your first full-time job and live on your own.",
    income: RULES.income, incomeText: "take-home pay from a full-time job",
    housingTitle: "Home (need)", housing: RULES.housing, housingLabels: { shared: "Shared flat", studio: "Studio", apartment: "Own apartment" },
    foodTitle: "Food (need)", food: RULES.food, foodLabels: { cook: "Cook at home", mix: "Mix", takeout: "Mostly takeout" },
    bills: RULES.bills, billsText: "transport, phone, utilities and internet",
    saveAPR: RULES.saveAPR, debtAPR: RULES.debtAPR, debtName: "credit card", goal: RULES.goal, goalText: "an emergency fund",
    startCash: RULES.startCash, startDebt: RULES.startDebt, events: EVENTS,
    defaults: { housing: "studio", food: "mix", fun: 300, save: 100, pay: 0 }, max: { fun: 800, save: 1500, pay: 1200 }, step: 50,
  },
  teen: {
    name: "Teen", who: "You are 16, get a weekly allowance and work a few hours a week at a part-time job.",
    income: 420, incomeText: "allowance ($100) plus part-time pay after (US) payroll taxes ($320)",
    housingTitle: "Getting around (need)", housing: { bike: 10, bus: 35, rides: 70 }, housingLabels: { bike: "Bike upkeep", bus: "Bus pass", rides: "Paying friends for rides" },
    foodTitle: "Lunch & snacks (need)", food: { pack: 30, mix: 60, buy: 110 }, foodLabels: { pack: "Pack lunch", mix: "Mix", buy: "Buy lunch daily" },
    bills: 25, billsText: "your share of the phone plan",
    saveAPR: 0.04, debtAPR: 0, debtName: "loan from a parent (no interest)", goal: 800, goalText: "a used laptop",
    startCash: 60, startDebt: 150,
    events: [
      { text: "Your bike tyre went flat.", amt: -15 },
      { text: "A school trip fee is due.", amt: -45 },
      { text: "Your earbuds broke.", amt: -30 },
      { text: "A friend's birthday present.", amt: -25 },
      { text: "The sports club charged its season fee.", amt: -50 },
      { text: "You babysat for the neighbours.", amt: 40 },
      { text: "Extra hours at your job this month.", amt: 60 },
      { text: "Birthday money from a grandparent.", amt: 30 },
    ],
    defaults: { housing: "bus", food: "mix", fun: 100, save: 20, pay: 0 }, max: { fun: 300, save: 400, pay: 150 }, step: 10,
  },
  family: {
    name: "Family", who: "Two working parents and two children share one household budget.",
    income: 6800, incomeText: "combined take-home pay of two jobs",
    housingTitle: "Home (need)", housing: { apt2: 1700, house: 2100, big: 2600 }, housingLabels: { apt2: "2-bedroom apartment", house: "Small house", big: "Bigger house" },
    foodTitle: "Groceries (need)", food: { cook: 900, mix: 1200, takeout: 1600 }, foodLabels: { cook: "Cook at home", mix: "Mix", takeout: "Lots of takeout" },
    bills: 800, billsText: "car and transport, phones, utilities and children's activities",
    saveAPR: 0.045, debtAPR: 0.22, debtName: "credit card", goal: 8000, goalText: "an emergency fund",
    startCash: 1000, startDebt: 4000,
    events: [
      { text: "The washing machine broke.", amt: -450 },
      { text: "A child needs new glasses.", amt: -220 },
      { text: "The car needed new brakes.", amt: -600 },
      { text: "School trip and supplies for both kids.", amt: -150 },
      { text: "An urgent-care visit (after insurance).", amt: -300 },
      { text: "A leak in the roof had to be fixed.", amt: -800 },
      { text: "A tax refund arrived (US: filed in spring).", amt: 700 },
      { text: "You sold outgrown toys and clothes.", amt: 150 },
      { text: "A bonus at work.", amt: 500 },
    ],
    defaults: { housing: "house", food: "mix", fun: 700, save: 200, pay: 0 }, max: { fun: 2000, save: 3000, pay: 2500 }, step: 50,
  },
};
const STAGE_IDS = ["teen", "first", "family"];
const stageOf = (s) => STAGES[(s && s.stage) || "first"] || STAGES.first;

export const model = {
  RULES, EVENTS, STAGES, STAGE_IDS,
  monthlyRate: (apr) => apr / 12,
  interest: (balance, apr) => r2(balance * apr / 12),
  needsOf: (ch, stage = "first") => { const T = STAGES[stage] || STAGES.first; return T.housing[ch.housing] + T.food[ch.food] + T.bills; },
  minPayment: (debt) => r2(Math.min(debt, Math.max(25, debt * 0.03))),
  netWorth: (s) => r2(s.cash + s.savings - s.debt),
  // The same seed always gives the same surprise for a given month (whatever the learner chooses).
  eventFor(seed, month, stage = "first") {
    const list = (STAGES[stage] || STAGES.first).events;
    const r = makeRng(seed * 1009 + month * 7919 + 13);
    return r() < 0.35 ? list[Math.floor(r() * list.length)] : null;
  },
  // 50/30/20 guideline amounts
  split503020: (income) => ({ needs: r2(income * 0.5), wants: r2(income * 0.3), savings: r2(income * 0.2) }),
  // Your plan beside the guideline: one row per bucket with dollars and percent of income.
  compare503020(income, needs, wants, savings) {
    const g = model.split503020(income), pct = (x) => (income > 0 ? r2((100 * x) / income) : 0);
    return [["needs", needs, g.needs, 50], ["wants", wants, g.wants, 30], ["savings", savings, g.savings, 20]]
      .map(([key, yours, guide, gp]) => ({ key, yours: r2(yours), guide, pct: pct(yours), guidePct: gp, diff: r2(yours - guide) }));
  },
  // Months of needs an emergency fund covers (a common target is 3 to 6 months).
  emergencyMonths: (savings, monthlyNeeds) => (monthlyNeeds > 0 ? savings / monthlyNeeds : 0),
  plan(s) {
    const T = stageOf(s);
    const needs = model.needsOf(s.choices, s.stage || "first"), wants = s.choices.fun;
    const pay = Math.max(s.choices.pay, model.minPayment(s.debt));
    return { income: T.income, needs, wants, save: s.choices.save, pay, left: r2(T.income - needs - wants - s.choices.save - pay) };
  },
  // Play one month. Returns a NEW state with a history record whose parts add up:
  //   change in net worth = income - needs - wants + surprise + savings interest - debt interest
  step(s) {
    if (s.month >= RULES.months) return s;
    const n = JSON.parse(JSON.stringify(s));
    const T = stageOf(n), stage = n.stage || "first";
    const month = n.month + 1;
    const rec = { month };
    rec.startCash = n.cash; rec.startSavings = n.savings; rec.startDebt = n.debt;
    rec.si = model.interest(n.savings, T.saveAPR); n.savings = r2(n.savings + rec.si);
    rec.di = model.interest(n.debt, T.debtAPR); n.debt = r2(n.debt + rec.di);
    rec.income = T.income; n.cash = r2(n.cash + rec.income);
    rec.needs = model.needsOf(n.choices, stage); rec.wants = n.choices.fun;
    n.cash = r2(n.cash - rec.needs - rec.wants);
    const ev = model.eventFor(n.seed, month, stage);
    rec.event = ev ? ev.text : ""; rec.eventAmt = ev ? ev.amt : 0;
    n.cash = r2(n.cash + rec.eventAmt);
    rec.saved = r2(Math.min(n.choices.save, Math.max(0, n.cash))); n.cash = r2(n.cash - rec.saved); n.savings = r2(n.savings + rec.saved);
    rec.paid = r2(Math.min(Math.max(n.choices.pay, model.minPayment(n.debt)), n.debt, Math.max(0, n.cash))); n.cash = r2(n.cash - rec.paid); n.debt = r2(n.debt - rec.paid);
    rec.withdrawn = 0; rec.borrowed = 0;
    if (n.cash < 0) {                       // short of cash: use savings first, then the credit card
      rec.withdrawn = r2(Math.min(n.savings, -n.cash)); n.savings = r2(n.savings - rec.withdrawn); n.cash = r2(n.cash + rec.withdrawn);
      if (n.cash < 0) { rec.borrowed = r2(-n.cash); n.debt = r2(n.debt + rec.borrowed); n.cash = 0; }
    }
    rec.cash = n.cash; rec.savings = n.savings; rec.debt = n.debt; rec.netWorth = model.netWorth(n);
    n.month = month;
    n.history.push(rec);
    n.maxDebt = Math.max(n.maxDebt, n.debt);
    if (rec.borrowed > 0) n.borrowedEver = true;
    return n;
  },
  initial(seed = 1, stage = "first") {
    const T = STAGES[stage] || STAGES.first;
    return { seed, stage: STAGES[stage] ? stage : "first", month: 0, cash: T.startCash, savings: 0, debt: T.startDebt, maxDebt: T.startDebt, borrowedEver: false,
      choices: { ...T.defaults }, history: [] };
  },
  describe(s) {
    const T = stageOf(s), p = model.plan(s);
    const ef = model.emergencyMonths(s.savings, p.needs);
    return { stage: s.stage || "first", stageName: T.name, month: s.month, done: s.month >= RULES.months, cash: s.cash, savings: s.savings, debt: s.debt, netWorth: model.netWorth(s), goal: T.goal,
      income: T.income, needs: p.needs, wants: p.wants, choices: { ...s.choices }, left: p.left, borrowedEver: s.borrowedEver, seed: s.seed,
      efMonths: Math.round(ef * 100) / 100, history: s.history.map((h0) => ({ ...h0 })) };
  },
  initialState: () => model.describe(model.initial()),

  // ---- debt payoff mini-tool (amortisation) ----
  // Months to clear one balance with a fixed monthly payment (interest added monthly at apr/12 before paying).
  // Infinity when the payment never beats the interest.
  amortMonths(balance, apr, payment) {
    if (balance <= 0) return 0;
    const r = apr / 12;
    if (payment <= 0) return Infinity;
    if (r === 0) return Math.ceil(balance / payment - 1e-9);
    if (payment <= balance * r) return Infinity;
    return Math.ceil(-Math.log(1 - (r * balance) / payment) / Math.log(1 + r) - 1e-9);
  },
  // Pay several debts with one monthly budget. Every month: add interest, pay each minimum, then send everything
  // left to one target debt: "avalanche" = highest rate first, "snowball" = smallest balance first.
  // Freed-up minimums roll into the next target automatically because the budget stays the same.
  payoff(debts, budget, method = "avalanche", maxMonths = 600) {
    const ds = debts.map((d, i) => ({ i, name: d.name || "Debt " + (i + 1), bal: Math.max(0, d.balance), apr: d.apr, min: Math.max(0, d.min) }));
    const minSum = ds.reduce((s, d) => s + (d.bal > 0 ? d.min : 0), 0);
    if (budget + 1e-9 < minSum) return { feasible: false, reason: "budget", minSum: r2(minSum) };
    let months = 0, interest = 0, paid = 0;
    const order = [], payoffMonth = ds.map(() => (0));
    const live = () => ds.filter((d) => d.bal > 1e-9);
    while (live().length) {
      if (months >= maxMonths) return { feasible: false, reason: "never", minSum: r2(minSum) };
      months++;
      for (const d of live()) { const it = d.bal * d.apr / 12; d.bal += it; interest += it; }
      let avail = budget;
      for (const d of live()) { const p = Math.min(d.min, d.bal); d.bal -= p; avail -= p; paid += p; }
      while (avail > 1e-9 && live().length) {
        const L = live().sort(method === "snowball" ? (a, b) => a.bal - b.bal || b.apr - a.apr || a.i - b.i : (a, b) => b.apr - a.apr || a.bal - b.bal || a.i - b.i);
        const t = L[0], p = Math.min(avail, t.bal);
        t.bal -= p; avail -= p; paid += p;
      }
      for (const d of ds) if (d.bal <= 1e-9 && !payoffMonth[d.i]) { d.bal = 0; payoffMonth[d.i] = months; order.push(d.name); }
    }
    return { feasible: true, months, interest: r2(interest), totalPaid: r2(paid), order, payoffMonth, minSum: r2(minSum) };
  },
  DEFAULT_DEBTS: [
    { name: "Credit card", balance: 2400, apr: 0.24, min: 72 },
    { name: "Store card", balance: 600, apr: 0.18, min: 25 },
    { name: "Car loan", balance: 5200, apr: 0.07, min: 160 },
  ],
};

/* ---------- view ---------- */
const ID = "budget-sim";
const money = (x) => (x < 0 ? "−$" : "$") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const COL_SAV = "#10b981", COL_DEBT = "#ef4444", COL_NW = "#3b82f6", COL_NEED = "#f59e0b", COL_WANT = "#8b5cf6";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-main{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.sim-${ID}-main{grid-template-columns:minmax(280px,2fr) minmax(0,3fr)}}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}
.sim-${ID}-box h4{margin:0;font-size:1em}
.sim-${ID}-opts{display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-opts .btn{background:var(--panel);border:1px solid var(--line);white-space:normal;flex:1 1 90px;text-align:center}
.sim-${ID}-opts .btn[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-sl label{display:flex;justify-content:space-between;gap:8px;font-weight:600}
.sim-${ID}-sl input{width:100%}
.sim-${ID}-sl .sim-${ID}-opts .btn{flex:0 0 48px}
.sim-${ID}-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}
.sim-${ID}-stat{background:var(--panel-2);border-radius:12px;padding:8px;text-align:center}
.sim-${ID}-stat b{display:block;font-size:1.35em}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-bar{display:flex;height:26px;border-radius:8px;overflow:hidden;background:var(--panel)}
.sim-${ID}-bar span{display:block;height:100%}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-row .btn{white-space:normal;text-align:center;flex:1 1 140px}
.sim-${ID}-log{max-height:220px;overflow:auto;margin:0;padding-left:1.2em;line-height:1.5}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-meter{position:relative;height:22px;border-radius:11px;background:var(--panel);border:1px solid var(--line);overflow:hidden}
.sim-${ID}-meter span{display:block;height:100%;background:${COL_SAV}}
.sim-${ID}-ticks{display:flex;justify-content:space-between;font-size:.78em;color:var(--muted)}
.sim-${ID}-debt{display:grid;gap:6px}
.sim-${ID}-drow{display:grid;grid-template-columns:minmax(90px,1.3fr) repeat(3,minmax(64px,1fr));gap:6px;align-items:end}
.sim-${ID}-drow label{display:grid;gap:2px;font-size:.8em;color:var(--muted)}
.sim-${ID}-drow input{width:100%;box-sizing:border-box;font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px;min-height:36px}
.sim-${ID}-tbl{width:100%;border-collapse:collapse;font-size:.92em}
.sim-${ID}-tbl th,.sim-${ID}-tbl td{border-bottom:1px solid var(--line);padding:6px 4px;text-align:left;vertical-align:top}
.sim-${ID}-stage .btn{flex:1 1 120px}
.sim-${ID}-box details summary{cursor:pointer;font-weight:700;min-height:32px;display:flex;align-items:center}
@media (max-width:420px){.sim-${ID}-drow{grid-template-columns:1fr 1fr}}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const T = () => STAGES[s.stage];
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };

  // life stage picker
  const stageBtns = STAGE_IDS.map((id) => h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(s.seed, id); buildGroups(); changed(); } }, STAGES[id].name));
  const stageWho = h("div", { class: "small" });
  const stageBox = h("div", { class: `sim-${ID}-box`, role: "group", "aria-label": "Life stage" }, h("h4", {}, "Life stage"), h("div", { class: `sim-${ID}-opts sim-${ID}-stage` }, ...stageBtns), stageWho);

  let groups = [];
  const groupHost = h("div", { style: "display:grid;gap:10px" });
  const optGroup = (title, key, opts) => {
    const btns = opts.map(([v, label]) => h("button", { class: "btn sm", type: "button", onclick: () => { s.choices[key] = v; changed(); } }, label));
    return { btns, opts, key, el: h("div", { class: `sim-${ID}-box`, role: "group", "aria-label": title }, h("h4", {}, title), h("div", { class: `sim-${ID}-opts` }, ...btns)) };
  };
  function buildGroups() {
    const st = T();
    groups = [
      optGroup(st.housingTitle, "housing", Object.entries(st.housing).map(([k, v]) => [k, `${st.housingLabels[k]} ${money(v)}`])),
      optGroup(st.foodTitle, "food", Object.entries(st.food).map(([k, v]) => [k, `${st.foodLabels[k]} ${money(v)}`])),
    ];
    groupHost.replaceChildren(...groups.map((g) => g.el));
    for (const sl of sliders) { sl.inp.max = st.max[sl.key]; sl.inp.step = st.step; }
  }
  const sliders = [];
  const slider = (key, label) => {
    const out = h("span", {});
    const inp = h("input", { type: "range", min: 0, max: T().max[key], step: T().step, "aria-label": label });
    inp.addEventListener("input", () => { s.choices[key] = +inp.value; changed(); });
    const nudge = (k) => () => { s.choices[key] = Math.max(0, Math.min(T().max[key], s.choices[key] + k * T().step)); changed(); };
    sliders.push({ key, inp, out });
    return h("div", { class: `sim-${ID}-sl` }, h("label", {}, h("span", {}, label), out), inp,
      h("div", { class: `sim-${ID}-opts` }, h("button", { class: "btn sm", type: "button", "aria-label": label + " less", onclick: nudge(-1) }, "−"), h("button", { class: "btn sm", type: "button", "aria-label": label + " more", onclick: nudge(1) }, "+")));
  };
  const payLabel = h("span", {});
  const plan = h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Monthly plan"),
    slider("fun", "Wants: fun, clothes, games"), slider("save", "Move to savings"), slider("pay", "Extra debt payment"), h("div", { class: "small muted" }, payLabel));
  const split = h("div", {});
  const cmpSvg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 250", role: "img", "aria-label": "Your plan compared with the 50/30/20 guideline" });
  const efBox = h("div", { class: `sim-${ID}-box` });
  const stats = h("div", { class: `sim-${ID}-stats` });
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 345", role: "img", "aria-label": "Savings, debt and net worth by month" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const log = h("ol", { class: `sim-${ID}-log` });
  const playBtn = h("button", { class: "btn sm primary", type: "button", onclick: () => { s = model.step(s); const rec = s.history[s.history.length - 1]; if (rec && rec.event) ctx.say && ctx.say(rec.event); changed(); } }, "Play next month");
  const newBtn = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(s.seed + 1, s.stage); changed(); } }, "New game (new surprises)");
  const againBtn = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(s.seed, s.stage); changed(); } }, "Replay same year");

  // debt payoff tool (independent of the game)
  const debts = model.DEFAULT_DEBTS.map((d) => ({ ...d }));
  let budget = 450;
  const num = (label, value, step, onInput) => { const inp = h("input", { type: "number", inputmode: "decimal", min: 0, step, value }); inp.addEventListener("input", () => { const v = Number(inp.value); if (Number.isFinite(v) && v >= 0) { onInput(v); drawDebt(); } }); return h("label", {}, label, inp); };
  const debtRows = debts.map((d) => h("div", { class: `sim-${ID}-drow` },
    h("b", { style: "align-self:center" }, d.name),
    num("Balance \u0024", d.balance, 50, (v) => { d.balance = v; }),
    num("Rate % / yr", +(d.apr * 100).toFixed(2), 0.5, (v) => { d.apr = v / 100; }),
    num("Minimum \u0024", d.min, 5, (v) => { d.min = v; })));
  const debtOut = h("div", { "aria-live": "polite" });
  const debtBox = h("div", { class: `sim-${ID}-box` }, h("details", {},
    h("summary", {}, "Debt payoff tool: avalanche vs snowball"),
    h("div", { class: `sim-${ID}-debt` },
      h("div", { class: "small" }, "Enter some debts and one monthly amount for all of them. Each month interest is added, every minimum is paid, and the rest goes to one target debt."),
      ...debtRows,
      h("div", { class: `sim-${ID}-drow` }, h("b", { style: "align-self:center" }, "Monthly budget"), num("Total \u0024 / month", budget, 10, (v) => { budget = v; })),
      debtOut)));
  function drawDebt() {
    const av = model.payoff(debts, budget, "avalanche"), sn = model.payoff(debts, budget, "snowball");
    if (!av.feasible || !sn.feasible) {
      debtOut.replaceChildren(h("div", { style: "color:#ef4444;font-weight:700" }, av.reason === "budget"
        ? `The budget must cover all the minimum payments (${money(av.minSum)} a month).` : "At this budget the debts never get paid off: the interest grows faster than the payments."));
      return;
    }
    const yrs = (m) => (m >= 12 ? ` (${Math.floor(m / 12)} yr ${m % 12} mo)` : "");
    const row = (name, r) => h("tr", {}, h("th", {}, name), h("td", {}, `${r.months} months${yrs(r.months)}`), h("td", {}, money(r.interest)), h("td", {}, r.order.join(" → ")));
    const diff = r2(sn.interest - av.interest);
    debtOut.replaceChildren(h("table", { class: `sim-${ID}-tbl` },
      h("thead", {}, h("tr", {}, h("th", {}, "Method"), h("th", {}, "Debt-free in"), h("th", {}, "Total interest"), h("th", {}, "Paid off in order"))),
      h("tbody", {}, row("Avalanche (highest rate first)", av), row("Snowball (smallest balance first)", sn))),
      h("div", { class: "small" }, diff > 0.004 ? `Avalanche saves ${money(diff)} of interest. Snowball clears its first debt in month ${Math.min(...sn.payoffMonth)} (avalanche: month ${Math.min(...av.payoffMonth)}), and that quick win keeps some people motivated.`
        : "Here both methods cost the same interest: the order of payoff is the only difference."));
  }

  root.append(h("div", { class: `sim-${ID}-wrap` }, stageBox, stats,
    h("div", { class: `sim-${ID}-main` },
      h("div", { style: "display:grid;gap:10px;align-content:start" }, groupHost, plan, efBox),
      h("div", { style: "display:grid;gap:10px;align-content:start" }, split, cmpSvg, svg, read, h("div", { class: `sim-${ID}-box` }, h("h4", {}, "What happened"), log))),
    h("div", { class: `sim-${ID}-row` }, playBtn, againBtn, newBtn), debtBox,
    h("p", { class: "small muted" }, "A learning game with made-up prices, not personal financial advice. Items marked (US) work differently in other countries.")));

  const stat = (label, v, col) => h("div", { class: `sim-${ID}-stat` }, h("b", { style: col ? `color:${col}` : null }, v), h("span", { class: "small muted" }, label));

  function chart() {
    svg.replaceChildren();
    const X0 = 70, X1 = 585, Y0 = 280, Y1 = 20, goal = T().goal;
    const pts = [{ month: 0, savings: s.history.length ? s.history[0].startSavings : s.savings, debt: s.history.length ? s.history[0].startDebt : s.debt, netWorth: s.history.length ? r2(s.history[0].startCash + s.history[0].startSavings - s.history[0].startDebt) : model.netWorth(s) }, ...s.history];
    const vals = pts.flatMap((p) => [p.savings, p.debt, p.netWorth]).concat([goal, 0]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = hi - lo || 1; lo -= span * 0.05; hi += span * 0.05;
    const X = (m) => X0 + (m / RULES.months) * (X1 - X0), Y = (v) => Y0 - ((v - lo) / (hi - lo)) * (Y0 - Y1);
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || 10 * mag;
    const kfmt = (v) => (v < 0 ? "−" : "") + "$" + (Math.abs(v) >= 1000 ? +(Math.abs(v) / 1000).toFixed(2) + "k" : +Math.abs(v).toFixed(2));
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
      svg.append(h("svg:line", { x1: X0, x2: X1, y1: Y(v), y2: Y(v), stroke: Math.abs(v) < 1e-9 ? "var(--muted)" : "var(--line)" }), h("svg:text", { x: X0 - 6, y: Y(v) + 6, "text-anchor": "end", style: "font-size:15px" }, kfmt(v)));
    }
    for (let m = 0; m <= RULES.months; m += 3) svg.append(h("svg:text", { x: X(m), y: Y0 + 24, "text-anchor": m === RULES.months ? "end" : m ? "middle" : "start" }, m ? "M" + m : "start"));
    svg.append(h("svg:line", { x1: X0, x2: X1, y1: Y(goal), y2: Y(goal), stroke: COL_SAV, "stroke-dasharray": "6 6", "stroke-width": 2 }),
      h("svg:text", { x: X1, y: Y(goal) - 6, "text-anchor": "end", style: `fill:${COL_SAV};font-size:15px` }, "savings goal"));
    const line = (key, col, label, i) => {
      const d = pts.map((p, j) => `${j ? "L" : "M"}${X(p.month).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(" ");
      svg.append(h("svg:path", { d, fill: "none", stroke: col, "stroke-width": 4, "stroke-linejoin": "round" }));
      for (const p of pts) svg.append(h("svg:circle", { cx: X(p.month), cy: Y(p[key]), r: 4, fill: col }));
      svg.append(h("svg:rect", { x: X0 + 10 + i * 160, y: 322, width: 16, height: 16, fill: col, rx: 3 }), h("svg:text", { x: X0 + 32 + i * 160, y: 337, style: "font-size:16px" }, label));
    };
    line("savings", COL_SAV, "Savings", 0); line("debt", COL_DEBT, "Debt", 1); line("netWorth", COL_NW, "Net worth", 2);
  }

  // 50/30/20: guideline bar (outlined) next to your bar (filled) for each bucket
  function compareChart(p) {
    cmpSvg.replaceChildren();
    const rows = model.compare503020(T().income, p.needs, p.wants, p.save + p.pay);
    const cols = { needs: COL_NEED, wants: COL_WANT, savings: COL_SAV }, names = { needs: "Needs", wants: "Wants", savings: "Savings + debt" };
    const top = Math.max(60, ...rows.map((r) => Math.max(r.pct, r.guidePct))) * 1.1;
    const X0 = 60, Y0 = 200, Y1 = 30, Y = (v) => Y0 - (v / top) * (Y0 - Y1);
    for (const v of [0, 25, 50, 75, 100]) if (v <= top) cmpSvg.append(h("svg:line", { x1: X0, x2: 590, y1: Y(v), y2: Y(v), stroke: v ? "var(--line)" : "var(--muted)" }), h("svg:text", { x: X0 - 6, y: Y(v) + 6, "text-anchor": "end", style: "font-size:14px" }, v + "%"));
    rows.forEach((r, i) => {
      const cx = X0 + 30 + i * 175, bw = 52;
      cmpSvg.append(h("svg:rect", { x: cx, y: Y(r.guidePct), width: bw, height: Y0 - Y(r.guidePct), fill: "none", stroke: cols[r.key], "stroke-width": 3, "stroke-dasharray": "6 4" }),
        h("svg:rect", { x: cx + bw + 8, y: Y(Math.min(r.pct, top)), width: bw, height: Y0 - Y(Math.min(r.pct, top)), fill: cols[r.key], rx: 3 }),
        h("svg:text", { x: cx + bw / 2, y: Y(r.guidePct) - 6, "text-anchor": "middle", style: "font-size:14px" }, r.guidePct + "%"),
        h("svg:text", { x: cx + bw * 1.5 + 8, y: Y(Math.min(r.pct, top)) - 6, "text-anchor": "middle", style: "font-size:14px" }, Math.round(r.pct) + "%"),
        h("svg:text", { x: cx + bw + 4, y: Y0 + 22, "text-anchor": "middle", style: "font-size:15px" }, names[r.key]));
    });
    cmpSvg.append(h("svg:rect", { x: 70, y: 232, width: 16, height: 12, fill: "none", stroke: "var(--muted)", "stroke-width": 2, "stroke-dasharray": "4 3" }), h("svg:text", { x: 92, y: 244, style: "font-size:14px" }, "50/30/20 guide"),
      h("svg:rect", { x: 260, y: 232, width: 16, height: 12, fill: "var(--muted)" }), h("svg:text", { x: 282, y: 244, style: "font-size:14px" }, "your plan"));
  }

  function drawEf(d, p) {
    const months = model.emergencyMonths(d.savings, p.needs), pct = Math.min(100, (months / 6) * 100);
    efBox.replaceChildren(h("h4", {}, "Emergency fund meter"),
      h("div", { class: `sim-${ID}-meter`, role: "meter", "aria-valuemin": "0", "aria-valuemax": "6", "aria-valuenow": months.toFixed(1), "aria-label": "Months of needs covered by savings" }, h("span", { style: `width:${pct}%` })),
      h("div", { class: `sim-${ID}-ticks`, "aria-hidden": "true" }, ...["0", "1", "2", "3", "4", "5", "6 months"].map((t) => h("span", {}, t))),
      h("div", { class: "small" }, `Savings of ${money(d.savings)} would cover ${months.toFixed(1)} month${Math.abs(months - 1) < 0.05 ? "" : "s"} of needs (${money(p.needs)} a month). ` +
        (months >= 6 ? "That is a full 6-month cushion." : months >= 3 ? "You are inside the common 3 to 6 month target." : `A common target is 3 to 6 months: ${money(3 * p.needs)} to ${money(6 * p.needs)}.`)));
  }

  function draw() {
    const d = model.describe(s), st = T();
    stageBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(STAGE_IDS[i] === s.stage)));
    stageWho.textContent = `${st.who} Income: ${money(st.income)} a month (${st.incomeText}). Bills: ${money(st.bills)} (${st.billsText}). Debt: ${money(st.startDebt)} ${st.debtName}. Goal: ${money(st.goal)} for ${st.goalText}.`;
    for (const g of groups) g.btns.forEach((b, i) => b.setAttribute("aria-pressed", String(g.opts[i][0] === s.choices[g.key])));
    for (const sl of sliders) { sl.inp.value = s.choices[sl.key]; sl.out.textContent = money(s.choices[sl.key]); }
    payLabel.textContent = `Extra payments go to your ${st.debtName}.`;
    stats.replaceChildren(stat("month", `${d.month} / ${RULES.months}`), stat("cash", money(d.cash)), stat("savings", money(d.savings), COL_SAV), stat("debt", money(d.debt), COL_DEBT), stat("net worth", money(d.netWorth), COL_NW));
    const p = model.plan(s), I = st.income;
    const pct = (x) => Math.max(0, Math.min(100, (100 * x) / I)).toFixed(1) + "%";
    const g = model.split503020(I);
    split.replaceChildren(h("div", { class: `sim-${ID}-box` }, h("h4", {}, `Where ${money(I)} of income goes each month`),
      h("div", { class: `sim-${ID}-bar`, "aria-hidden": "true" }, h("span", { style: `width:${pct(p.needs)};background:${COL_NEED}` }), h("span", { style: `width:${pct(p.wants)};background:${COL_WANT}` }), h("span", { style: `width:${pct(p.save + p.pay)};background:${COL_SAV}` })),
      h("div", { class: "small" }, `Needs ${money(p.needs)} (${pct(p.needs)}, guide ≤ ${money(g.needs)}) · Wants ${money(p.wants)} (${pct(p.wants)}, guide ${money(g.wants)}) · Savings + extra debt ${money(p.save + p.pay)} (${pct(p.save + p.pay)}, guide ${money(g.savings)})`),
      h("div", { class: "small", style: p.left < 0 ? "color:#ef4444;font-weight:700" : "" }, p.left < 0 ? `Over budget by ${money(-p.left)}: savings or the ${st.debtName} will cover it.` : `Left in cash after the plan: ${money(p.left)} (minimum debt payment ${money(model.minPayment(s.debt))} is always paid).`)));
    compareChart(p);
    drawEf(d, p);
    chart();
    const last = s.history[s.history.length - 1];
    read.replaceChildren(
      d.done ? h("div", {}, h("b", {}, "Year over! "), `Net worth ${money(d.netWorth)}, savings ${money(d.savings)}${d.savings >= st.goal ? " — goal reached!" : ""}, debt ${money(d.debt)}.`)
        : h("div", {}, `Goal: build ${money(st.goal)} of savings by month ${RULES.months}. Savings earn ${+(st.saveAPR * 100).toFixed(2)}% a year; the ${st.debtName} charges ${+(st.debtAPR * 100).toFixed(2)}% a year.`),
      last ? h("div", {}, `Month ${last.month}: savings earned ${money(last.si)} interest, the ${st.debtName} charged ${money(last.di)} interest.${last.event ? " Surprise: " + last.event + " (" + (last.eventAmt > 0 ? "+" : "") + money(last.eventAmt) + ")" : ""}`) : "",
    );
    log.replaceChildren(...s.history.slice().reverse().map((r0) => h("li", { value: r0.month },
      `Income ${money(r0.income)}, needs ${money(r0.needs)}, wants ${money(r0.wants)}, saved ${money(r0.saved)}, paid debt ${money(r0.paid)}` +
      (r0.event ? `. ${r0.event} ${r0.eventAmt > 0 ? "+" : ""}${money(r0.eventAmt)}` : "") +
      (r0.withdrawn ? `. Took ${money(r0.withdrawn)} from savings` : "") + (r0.borrowed ? `. Borrowed ${money(r0.borrowed)}` : ""))));
    if (!s.history.length) log.append(h("li", { style: "list-style:none" }, "Choose your plan, then press Play next month."));
    playBtn.disabled = d.done;
  }
  buildGroups();
  draw();
  drawDebt();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(JSON.parse(JSON.stringify(s))) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const income = r.int(16, 48) * 100, which = r.pick(["needs", "wants", "savings"]), pct = { needs: 50, wants: 30, savings: 20 }[which];
    const v = model.split503020(income)[which];
    out.push({ q: `The **50/30/20** guideline splits take-home pay into needs, wants and savings. With \\$${income.toLocaleString("en-US")} a month, how much goes to **${which}**?`,
      a: { kind: "money", value: v }, hints: ["50% needs, 30% wants, 20% savings.", `Find ${pct}% of \\$${income}.`],
      steps: [`${pct}% $= ${pct / 100}$`, `$${pct / 100} \\times ${income} = ${v}$`, `\\$${v} for ${which}.`], data: { income, which } });
  }
  {
    const bal = r.int(5, 40) * 120, apr = r.pick([3, 4, 5, 6]);
    const kind = r.pick(["savings", "debt"]), rate = kind === "debt" ? r.pick([18, 21, 24]) : apr;
    const i = model.interest(bal, rate / 100);
    out.push({ q: kind === "savings" ? `A savings account pays **${rate}% a year**, added monthly (${rate}% ÷ 12 each month). How much interest does a \\$${bal.toLocaleString("en-US")} balance earn in one month?`
      : `A credit card charges **${rate}% a year**, added monthly (${rate}% ÷ 12 each month). How much interest is added to a \\$${bal.toLocaleString("en-US")} balance in one month?`,
      a: { kind: "money", value: i }, hints: ["Monthly rate = yearly rate ÷ 12.", `$${rate}\\% \\div 12 = ${r2(rate / 12)}\\%$ of \\$${bal}.`],
      steps: [`$${bal} \\times ${rate / 100} = ${r2(bal * rate / 100)}$ per year`, `$${r2(bal * rate / 100)} \\div 12 = ${i}$`, `\\$${i} in one month.`], data: { bal, rate, kind } });
  }
  {
    const rent = r.int(6, 12) * 100, food = r.int(25, 50) * 10, bills = r.int(15, 40) * 10, fun = r.int(5, 30) * 10;
    const income = Math.ceil((rent + food + bills + fun + r.int(1, 16) * 50) / 100) * 100;
    const left = income - rent - food - bills - fun;
    out.push({ q: `Pay: \$${income}. Rent \$${rent}, food \$${food}, bills \$${bills}, fun \$${fun}. How much is left over to save?`,
      a: { kind: "money", value: left }, hints: ["Add up all the spending first.", `Spending: $${rent} + ${food} + ${bills} + ${fun} = ${rent + food + bills + fun}$`],
      steps: [`$${rent} + ${food} + ${bills} + ${fun} = ${rent + food + bills + fun}$`, `$${income} - ${rent + food + bills + fun} = ${left}$`], data: { income, rent, food, bills, fun } });
  }
  {
    const save = r.pick([150, 200, 250, 300, 400, 500]), goal = r.int(6, 40) * 100, months = Math.ceil(goal / save);
    out.push({ q: `You save \\$${save} every month toward a \\$${goal.toLocaleString("en-US")} emergency fund. How many months until you reach the goal?`,
      a: { kind: "num", value: months }, unit: "months", hints: [`Divide the goal by the monthly amount.`, `$${goal} \\div ${save} = ${r2(goal / save)}$. A part-month still needs a whole month.`],
      steps: [`$${goal} \\div ${save} = ${r2(goal / save)}$`, `Round up: ${months} months.`], data: { save, goal } });
  }
  {
    const pick = r.pick([["rent", "need"], ["groceries", "need"], ["electricity bill", "need"], ["bus pass to work", "need"], ["concert tickets", "want"], ["new video game", "want"], ["designer trainers", "want"], ["streaming subscription", "want"]]);
    out.push(mc(r, `Is a **${pick[0]}** usually a need or a want?`, pick[1] === "need" ? "A need" : "A want", ["A need", "A want"],
      ["A need is something you must pay for to live safely, stay healthy and get to work or school.", "Could you skip it this month without harm?"],
      [`${pick[0][0].toUpperCase() + pick[0].slice(1)} is ${pick[1] === "need" ? "a need: you cannot easily go without it" : "a want: nice to have, but you could skip it"}.`], { item: pick[0], kind: pick[1] }));
  }
  return out.slice(0, 5);
}

export default {
  id: ID, title: "Budget life", area: "finlit", category: "saving",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "💰",
  desc: "Live a year on a teen, first-apartment or family budget: pick needs and wants, compare with 50/30/20, build an emergency fund, handle surprises and plan a debt payoff.",
  topics: ["budget", "budgeting", "needs and wants", "50/30/20 rule", "saving", "emergency fund", "interest", "credit card debt", "debt payoff", "avalanche method", "snowball method", "net worth", "income and expenses"],
  lesson: `# Your first year on your own
You take home **\\$3,200 a month**. You also start with a **\\$1,200 credit-card balance**. Each month you choose a home, a food style, how much to spend on wants, how much to move into savings and how much extra to pay on the card. Then press **Play next month**.

# Needs, wants and the 50/30/20 guide
**Needs** are the costs of living safely: a home, food, bills, getting to work. **Wants** are extras. A popular starting guide spends about **50%** of pay on needs, **30%** on wants and puts **20%** toward savings and paying off debt.

# Interest
Money in savings earns interest: **4.5% a year**, so each month you get $\\frac{4.5\\%}{12}$ of your balance. The credit card *charges* **22% a year**, about five times more, so paying debt off early saves real money.

# Surprises happen
Some months bring a surprise bill (or a bonus). If your cash runs out, the game takes money from savings first, then from the credit card. An **emergency fund** keeps surprises from turning into debt. The **emergency fund meter** shows how many months of needs your savings would cover; a common target is **3 to 6 months**.

# Life stages
Pick a **life stage** to change the whole budget. As a **teen** your income is an allowance plus a part-time job, your needs are small (getting around, lunches, a phone share) and your debt is an interest-free loan from a parent. In your **first apartment** rent is the biggest bill. A **family** earns more but also spends far more on housing, groceries and children's activities. The same habits work at every stage: needs first, savings next, wants with what is left.

# Take-home pay
Every income in this game is **take-home pay**: what reaches your account after deductions. In the US those deductions usually include federal and state income tax, Social Security and Medicare (US) and, for many workers, a 401(k) retirement contribution (US). Other countries have their own taxes and pension schemes.

# Paying off several debts
Open the **debt payoff tool**. Each month interest is added to every balance, all the minimums are paid, and whatever is left of your budget goes to one target. The **avalanche** method targets the highest interest rate first and always pays the least interest. The **snowball** method targets the smallest balance first: it costs a little more, but the first debt disappears sooner, which keeps some people going. The months and interest come from working through the loan month by month (amortisation).

*This is a learning game with invented prices, not personal financial advice.*`,
  mount,
  challenges: [
    { text: "Choose a home and food so your **needs fit the 50% guide** (\\$1,600 or less).", check: (s) => s.needs <= s.income * 0.5, hint: "Shared flat + cooking at home costs \\$900 + \\$300 + \\$300 of bills." },
    { text: "Set your monthly savings to **at least 20%** of your pay.", check: (s) => s.choices.save >= s.income * 0.2, hint: "20% of \\$3,200 is \\$640, so move the savings slider to \\$650 or more." },
    { text: "Pay off the **credit card completely**.", check: (s) => s.month > 0 && s.debt === 0, hint: "Raise the extra card payment for a month or two: card interest (22%) costs more than savings earn." },
    { text: "Reach the **\\$3,000 savings goal**.", check: (s) => s.savings >= s.goal, hint: "Cut wants or choose cheaper needs so more can go into savings each month." },
    { text: "Finish all 12 months **debt-free**, never borrowing for a surprise, with **net worth of at least \\$8,000**.", check: (s) => s.done && s.debt === 0 && !s.borrowedEver && s.netWorth >= 8000, hint: "Keep a cushion of savings for surprises, pay the card off early and keep needs low." },
    { text: "Finish a year in **any life stage** with an emergency fund that covers **at least 3 months** of needs.", check: (s) => !!s.done && s.efMonths >= 3, hint: "Watch the emergency fund meter. Lower your needs (it also shrinks the target) and move more into savings each month. The teen stage is a good place to start." },
  ],
  quiz,
};
