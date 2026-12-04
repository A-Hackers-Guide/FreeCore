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
export const model = {
  RULES, EVENTS,
  monthlyRate: (apr) => apr / 12,
  interest: (balance, apr) => r2(balance * apr / 12),
  needsOf: (ch) => RULES.housing[ch.housing] + RULES.food[ch.food] + RULES.bills,
  minPayment: (debt) => r2(Math.min(debt, Math.max(25, debt * 0.03))),
  netWorth: (s) => r2(s.cash + s.savings - s.debt),
  // The same seed always gives the same surprise for a given month (whatever the learner chooses).
  eventFor(seed, month) {
    const r = makeRng(seed * 1009 + month * 7919 + 13);
    return r() < 0.35 ? EVENTS[Math.floor(r() * EVENTS.length)] : null;
  },
  // 50/30/20 guideline amounts
  split503020: (income) => ({ needs: r2(income * 0.5), wants: r2(income * 0.3), savings: r2(income * 0.2) }),
  plan(s) {
    const needs = model.needsOf(s.choices), wants = s.choices.fun;
    return { income: RULES.income, needs, wants, save: s.choices.save, pay: Math.max(s.choices.pay, model.minPayment(s.debt)) , left: r2(RULES.income - needs - wants - s.choices.save - Math.max(s.choices.pay, model.minPayment(s.debt))) };
  },
  // Play one month. Returns a NEW state with a history record whose parts add up:
  //   change in net worth = income - needs - wants + surprise + savings interest - debt interest
  step(s) {
    if (s.month >= RULES.months) return s;
    const n = JSON.parse(JSON.stringify(s));
    const month = n.month + 1;
    const rec = { month };
    rec.startCash = n.cash; rec.startSavings = n.savings; rec.startDebt = n.debt;
    rec.si = model.interest(n.savings, RULES.saveAPR); n.savings = r2(n.savings + rec.si);
    rec.di = model.interest(n.debt, RULES.debtAPR); n.debt = r2(n.debt + rec.di);
    rec.income = RULES.income; n.cash = r2(n.cash + rec.income);
    rec.needs = model.needsOf(n.choices); rec.wants = n.choices.fun;
    n.cash = r2(n.cash - rec.needs - rec.wants);
    const ev = model.eventFor(n.seed, month);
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
  initial: (seed = 1) => ({ seed, month: 0, cash: RULES.startCash, savings: 0, debt: RULES.startDebt, maxDebt: RULES.startDebt, borrowedEver: false,
    choices: { housing: "studio", food: "mix", fun: 300, save: 100, pay: 0 }, history: [] }),
  describe(s) {
    const p = model.plan(s);
    return { month: s.month, done: s.month >= RULES.months, cash: s.cash, savings: s.savings, debt: s.debt, netWorth: model.netWorth(s), goal: RULES.goal,
      income: RULES.income, needs: p.needs, wants: p.wants, choices: { ...s.choices }, left: p.left, borrowedEver: s.borrowedEver, seed: s.seed,
      history: s.history.map((h0) => ({ ...h0 })) };
  },
  initialState: () => model.describe(model.initial()),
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
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };

  const optGroup = (title, key, opts) => {
    const btns = opts.map(([v, label]) => h("button", { class: "btn sm", type: "button", onclick: () => { s.choices[key] = v; changed(); } }, label));
    return { btns, opts, key, el: h("div", { class: `sim-${ID}-box`, role: "group", "aria-label": title }, h("h4", {}, title), h("div", { class: `sim-${ID}-opts` }, ...btns)) };
  };
  const housing = optGroup("Home (need)", "housing", Object.entries(RULES.housing).map(([k, v]) => [k, `${{ shared: "Shared flat", studio: "Studio", apartment: "Own apartment" }[k]} ${money(v)}`]));
  const food = optGroup("Food (need)", "food", Object.entries(RULES.food).map(([k, v]) => [k, `${{ cook: "Cook at home", mix: "Mix", takeout: "Mostly takeout" }[k]} ${money(v)}`]));
  const sliders = [];
  const slider = (key, label, max, step) => {
    const out = h("span", {});
    const inp = h("input", { type: "range", min: 0, max, step, "aria-label": label });
    inp.addEventListener("input", () => { s.choices[key] = +inp.value; changed(); });
    const nudge = (k) => () => { s.choices[key] = Math.max(0, Math.min(max, s.choices[key] + k * step)); changed(); };
    sliders.push({ key, inp, out });
    return h("div", { class: `sim-${ID}-sl` }, h("label", {}, h("span", {}, label), out), inp,
      h("div", { class: `sim-${ID}-opts` }, h("button", { class: "btn sm", type: "button", "aria-label": label + " less", onclick: nudge(-1) }, "−"), h("button", { class: "btn sm", type: "button", "aria-label": label + " more", onclick: nudge(1) }, "+")));
  };
  const plan = h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Monthly plan"),
    slider("fun", "Wants: fun, clothes, games", 800, 50), slider("save", "Move to savings", 1500, 50), slider("pay", "Extra credit-card payment", 1200, 50));
  const split = h("div", {});
  const stats = h("div", { class: `sim-${ID}-stats` });
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 345", role: "img", "aria-label": "Savings, debt and net worth by month" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const log = h("ol", { class: `sim-${ID}-log` });
  const playBtn = h("button", { class: "btn sm primary", type: "button", onclick: () => { s = model.step(s); const rec = s.history[s.history.length - 1]; if (rec && rec.event) ctx.say && ctx.say(rec.event); changed(); } }, "Play next month");
  const newBtn = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(s.seed + 1); changed(); } }, "New game (new surprises)");
  const againBtn = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(s.seed); changed(); } }, "Replay same year");

  root.append(h("div", { class: `sim-${ID}-wrap` }, stats,
    h("div", { class: `sim-${ID}-main` },
      h("div", { style: "display:grid;gap:10px;align-content:start" }, housing.el, food.el, plan),
      h("div", { style: "display:grid;gap:10px;align-content:start" }, split, svg, read, h("div", { class: `sim-${ID}-box` }, h("h4", {}, "What happened"), log))),
    h("div", { class: `sim-${ID}-row` }, playBtn, againBtn, newBtn)));

  const stat = (label, v, col) => h("div", { class: `sim-${ID}-stat` }, h("b", { style: col ? `color:${col}` : null }, v), h("span", { class: "small muted" }, label));

  function chart() {
    svg.replaceChildren();
    const X0 = 70, X1 = 585, Y0 = 280, Y1 = 20;
    const pts = [{ month: 0, savings: s.history.length ? s.history[0].startSavings : s.savings, debt: s.history.length ? s.history[0].startDebt : s.debt, netWorth: s.history.length ? r2(s.history[0].startCash + s.history[0].startSavings - s.history[0].startDebt) : model.netWorth(s) }, ...s.history];
    const vals = pts.flatMap((p) => [p.savings, p.debt, p.netWorth]).concat([RULES.goal, 0]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = hi - lo || 1; lo -= span * 0.05; hi += span * 0.05;
    const X = (m) => X0 + (m / RULES.months) * (X1 - X0), Y = (v) => Y0 - ((v - lo) / (hi - lo)) * (Y0 - Y1);
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || 10 * mag;
    const kfmt = (v) => (v < 0 ? "−" : "") + "$" + (Math.abs(v) >= 1000 ? +(Math.abs(v) / 1000).toFixed(2) + "k" : Math.abs(v));
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
      svg.append(h("svg:line", { x1: X0, x2: X1, y1: Y(v), y2: Y(v), stroke: Math.abs(v) < 1e-9 ? "var(--muted)" : "var(--line)" }), h("svg:text", { x: X0 - 6, y: Y(v) + 6, "text-anchor": "end", style: "font-size:15px" }, kfmt(v)));
    }
    for (let m = 0; m <= RULES.months; m += 3) svg.append(h("svg:text", { x: X(m), y: Y0 + 24, "text-anchor": m === RULES.months ? "end" : m ? "middle" : "start" }, m ? "M" + m : "start"));
    svg.append(h("svg:line", { x1: X0, x2: X1, y1: Y(RULES.goal), y2: Y(RULES.goal), stroke: COL_SAV, "stroke-dasharray": "6 6", "stroke-width": 2 }),
      h("svg:text", { x: X1, y: Y(RULES.goal) - 6, "text-anchor": "end", style: `fill:${COL_SAV};font-size:15px` }, "savings goal"));
    const line = (key, col, label, i) => {
      const d = pts.map((p, j) => `${j ? "L" : "M"}${X(p.month).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(" ");
      svg.append(h("svg:path", { d, fill: "none", stroke: col, "stroke-width": 4, "stroke-linejoin": "round" }));
      for (const p of pts) svg.append(h("svg:circle", { cx: X(p.month), cy: Y(p[key]), r: 4, fill: col }));
      svg.append(h("svg:rect", { x: X0 + 10 + i * 160, y: 322, width: 16, height: 16, fill: col, rx: 3 }), h("svg:text", { x: X0 + 32 + i * 160, y: 337, style: "font-size:16px" }, label));
    };
    line("savings", COL_SAV, "Savings", 0); line("debt", COL_DEBT, "Debt", 1); line("netWorth", COL_NW, "Net worth", 2);
  }

  function draw() {
    const d = model.describe(s);
    for (const g of [housing, food]) g.btns.forEach((b, i) => b.setAttribute("aria-pressed", String(g.opts[i][0] === s.choices[g.key])));
    for (const sl of sliders) { sl.inp.value = s.choices[sl.key]; sl.out.textContent = money(s.choices[sl.key]); }
    stats.replaceChildren(stat("month", `${d.month} / ${RULES.months}`), stat("cash", money(d.cash)), stat("savings", money(d.savings), COL_SAV), stat("debt", money(d.debt), COL_DEBT), stat("net worth", money(d.netWorth), COL_NW));
    const p = model.plan(s), I = RULES.income;
    const pct = (x) => Math.max(0, Math.min(100, (100 * x) / I)).toFixed(1) + "%";
    const g = model.split503020(I);
    split.replaceChildren(h("div", { class: `sim-${ID}-box` }, h("h4", {}, `Where ${money(I)} of pay goes each month`),
      h("div", { class: `sim-${ID}-bar`, "aria-hidden": "true" }, h("span", { style: `width:${pct(p.needs)};background:${COL_NEED}` }), h("span", { style: `width:${pct(p.wants)};background:${COL_WANT}` }), h("span", { style: `width:${pct(p.save + p.pay)};background:${COL_SAV}` })),
      h("div", { class: "small" }, `Needs ${money(p.needs)} (${pct(p.needs)}, guide ≤ ${money(g.needs)}) · Wants ${money(p.wants)} (${pct(p.wants)}) · Savings + extra debt ${money(p.save + p.pay)} (${pct(p.save + p.pay)})`),
      h("div", { class: "small", style: p.left < 0 ? "color:#ef4444;font-weight:700" : "" }, p.left < 0 ? `Over budget by ${money(-p.left)}: savings or the credit card will cover it.` : `Left in cash after the plan: ${money(p.left)} (minimum card payment ${money(model.minPayment(s.debt))} is always paid).`)));
    chart();
    const last = s.history[s.history.length - 1];
    read.replaceChildren(
      d.done ? h("div", {}, h("b", {}, "Year over! "), `Net worth ${money(d.netWorth)}, savings ${money(d.savings)}${d.savings >= RULES.goal ? " — goal reached!" : ""}, debt ${money(d.debt)}.`)
        : h("div", {}, `Goal: build ${money(RULES.goal)} of savings by month ${RULES.months}. Savings earn ${RULES.saveAPR * 100}% a year; the credit card charges ${RULES.debtAPR * 100}% a year.`),
      last ? h("div", {}, `Month ${last.month}: savings earned ${money(last.si)} interest, the card charged ${money(last.di)} interest.${last.event ? " Surprise: " + last.event + " (" + (last.eventAmt > 0 ? "+" : "") + money(last.eventAmt) + ")" : ""}`) : "",
    );
    log.replaceChildren(...s.history.slice().reverse().map((r0) => h("li", { value: r0.month },
      `Pay ${money(r0.income)}, needs ${money(r0.needs)}, wants ${money(r0.wants)}, saved ${money(r0.saved)}, paid card ${money(r0.paid)}` +
      (r0.event ? `. ${r0.event} ${r0.eventAmt > 0 ? "+" : ""}${money(r0.eventAmt)}` : "") +
      (r0.withdrawn ? `. Took ${money(r0.withdrawn)} from savings` : "") + (r0.borrowed ? `. Borrowed ${money(r0.borrowed)} on the card` : ""))));
    if (!s.history.length) log.append(h("li", { style: "list-style:none" }, "Choose your plan, then press Play next month."));
    playBtn.disabled = d.done;
  }
  draw();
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
  desc: "Live a year on your first paycheck: pick needs and wants, save toward a goal, handle surprises and watch interest work for you or against you.",
  lesson: `# Your first year on your own
You take home **\\$3,200 a month**. You also start with a **\\$1,200 credit-card balance**. Each month you choose a home, a food style, how much to spend on wants, how much to move into savings and how much extra to pay on the card. Then press **Play next month**.

# Needs, wants and the 50/30/20 guide
**Needs** are the costs of living safely: a home, food, bills, getting to work. **Wants** are extras. A popular starting guide spends about **50%** of pay on needs, **30%** on wants and puts **20%** toward savings and paying off debt.

# Interest
Money in savings earns interest: **4.5% a year**, so each month you get $\\frac{4.5\\%}{12}$ of your balance. The credit card *charges* **22% a year**, about five times more, so paying debt off early saves real money.

# Surprises happen
Some months bring a surprise bill (or a bonus). If your cash runs out, the game takes money from savings first, then from the credit card. An **emergency fund** keeps surprises from turning into debt.`,
  mount,
  challenges: [
    { text: "Choose a home and food so your **needs fit the 50% guide** (\\$1,600 or less).", check: (s) => s.needs <= s.income * 0.5, hint: "Shared flat + cooking at home costs \\$900 + \\$300 + \\$300 of bills." },
    { text: "Set your monthly savings to **at least 20%** of your pay.", check: (s) => s.choices.save >= s.income * 0.2, hint: "20% of \\$3,200 is \\$640, so move the savings slider to \\$650 or more." },
    { text: "Pay off the **credit card completely**.", check: (s) => s.month > 0 && s.debt === 0, hint: "Raise the extra card payment for a month or two: card interest (22%) costs more than savings earn." },
    { text: "Reach the **\\$3,000 savings goal**.", check: (s) => s.savings >= s.goal, hint: "Cut wants or choose cheaper needs so more can go into savings each month." },
    { text: "Finish all 12 months **debt-free**, never borrowing for a surprise, with **net worth of at least \\$8,000**.", check: (s) => s.done && s.debt === 0 && !s.borrowedEver && s.netWorth >= 8000, hint: "Keep a cushion of savings for surprises, pay the card off early and keep needs low." },
  ],
  quiz,
};
