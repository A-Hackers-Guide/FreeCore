// FreeArithmetic simulation: Savings growth (starting amount, monthly deposit, rate, years and compounding;
// simple vs compound interest, deposits vs interest earned, and the rule of 72 vs the exact doubling time).
// Educational model with a fixed rate; no products, providers or personal advice.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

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

/* ---------- model (pure) ----------
   Conventions: rate is a yearly percentage. Deposits are made at the END of each month.
   monthly compounding: each month balance = balance x (1 + r/12) + deposit.
   yearly compounding: interest is added once at the end of each year on the balance at the start of that year;
   the year's 12 deposits are added at the year end too (they earn interest from the next year on).
   simple interest: every dollar earns r per year on itself only (interest never earns interest), with the same
   deposit timing as the chosen compounding. */
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const grp = (x) => { const [i, f] = Math.abs(x).toFixed(2).split("."); return (x < 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + f; };
export const model = {
  r2, grp,
  periods: (comp) => (comp === "monthly" ? 12 : 1),
  // closed form: A = P(1 + r/n)^(nt)
  compound: (P, ratePct, n, t) => P * (1 + ratePct / 100 / n) ** (n * t),
  // future value of the plan from the closed-form formulas (lump sum + annuity of deposits)
  futureValue({ P, D, rate, years, comp }) {
    const r = rate / 100, t = years;
    if (comp === "monthly") {
      const i = r / 12, N = 12 * t;
      return P * (1 + i) ** N + (i === 0 ? D * N : D * (((1 + i) ** N - 1) / i));
    }
    return P * (1 + r) ** t + (r === 0 ? 12 * D * t : 12 * D * (((1 + r) ** t - 1) / r));
  },
  // simple interest uses the same deposit timing as the compounding choice: monthly deposits earn from the next
  // month (monthly) or the year's deposits earn from the next year (yearly), but interest never earns interest
  simpleValue({ P, D, rate, years, comp }) {
    const r = rate / 100;
    if (comp === "yearly") return P * (1 + r * years) + 12 * D * years + 12 * D * r * (years * (years - 1)) / 2;
    const N = 12 * years;
    return P * (1 + r * years) + D * N + (D * r / 12) * (N * (N - 1)) / 2;
  },
  deposits: ({ P, D, years }) => P + 12 * D * years,
  // month-by-month simulation; returns balances at the end of each year (index 0 = start)
  series({ P, D, rate, years, comp }) {
    const r = rate / 100, out = [{ year: 0, compound: P, simple: P, deposits: P }];
    let bal = P, pend = 0, sPrin = P, sInt = 0;
    for (let m = 1; m <= 12 * years; m++) {
      if (comp === "monthly") bal = bal * (1 + r / 12) + D;
      else { pend += D; if (m % 12 === 0) { bal = bal * (1 + r) + pend; pend = 0; } }
      if (comp === "monthly") { sInt += sPrin * (r / 12); sPrin += D; } else if (m % 12 === 0) { sInt += sPrin * r; sPrin += 12 * D; }
      if (m % 12 === 0) out.push({ year: m / 12, compound: bal, simple: sPrin + sInt, deposits: P + D * m });
    }
    return out;
  },
  rule72: (rate) => (rate > 0 ? 72 / rate : null),
  // exact years for a single amount to double: (1 + r/n)^(n t) = 2
  exactDouble: (rate, comp) => { const n = model.periods(comp), r = rate / 100; return rate > 0 ? Math.log(2) / (n * Math.log(1 + r / n)) : null; },
  initialState: () => ({ P: 1000, D: 50, rate: 5, years: 10, comp: "yearly" }),
  LIMITS: { P: [0, 20000, 100], D: [0, 1000, 10], rate: [0, 12, 0.5], years: [1, 50, 1] },
  set(s, key, v) {
    if (key === "comp") return { ...s, comp: v === "monthly" ? "monthly" : "yearly" };
    const L = model.LIMITS[key]; if (!L) return s;
    const x = Math.round(Math.max(L[0], Math.min(L[1], Number(v) || 0)) / L[2]) * L[2];
    return { ...s, [key]: +x.toFixed(2) };
  },
  snapshot(s) {
    const final = model.futureValue(s), dep = model.deposits(s), simple = model.simpleValue(s);
    const rule = model.rule72(s.rate), exact = model.exactDouble(s.rate, s.comp);
    return { P: s.P, D: s.D, rate: s.rate, years: s.years, comp: s.comp, final: r2(final), deposits: r2(dep), interest: r2(final - dep),
      simpleFinal: r2(simple), simpleInterest: r2(simple - dep), rule72: rule == null ? null : +rule.toFixed(3), exactDouble: exact == null ? null : +exact.toFixed(3),
      ruleError: rule == null ? null : +Math.abs(rule - exact).toFixed(3) };
  },
};

/* ---------- view ---------- */
const ID = "savings-growth";
const C_COMP = "var(--accent)", C_SIMPLE = "#f59e0b", C_DEP = "#10b981";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-ctl{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));background:var(--panel-2);border-radius:12px;padding:10px}
.sim-${ID}-sl{display:grid;gap:2px}
.sim-${ID}-sl input[type=range]{width:100%}
.sim-${ID}-sl b{color:var(--accent)}
.sim-${ID}-svg{width:100%;height:auto;display:block;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-svg text{font:600 12px system-ui,sans-serif;fill:var(--muted)}
.sim-${ID}-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}
.sim-${ID}-stats div{background:var(--panel-2);border-radius:10px;padding:8px;text-align:center}
.sim-${ID}-stats b{display:block;font-size:1.3em}
.sim-${ID}-key{display:inline-block;width:14px;height:4px;border-radius:2px;vertical-align:middle;margin-right:4px}
.sim-${ID}-bar{display:flex;height:22px;border-radius:8px;overflow:hidden;border:1px solid var(--line)}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:6px;line-height:1.5}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
`;
const money = (x) => "$" + grp(x);

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initialState(), sayTimer = 0;
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite" });
  // announce after the learner pauses on a slider (not on every pixel)
  const announce = () => { clearTimeout(sayTimer); sayTimer = setTimeout(() => { const d = model.snapshot(s); live.textContent = `After ${d.years} years: ${money(d.final)}, of which ${money(d.interest)} is interest.`; }, 600); };
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); announce(); };
  const sliders = {};
  const slider = (key, label, fmt) => {
    const [lo, hi, st] = model.LIMITS[key], out = h("b", {});
    const inp = h("input", { type: "range", min: lo, max: hi, step: st, value: s[key], "aria-label": label, id: `sim-${ID}-${key}` });
    inp.addEventListener("input", () => { s = model.set(s, key, +inp.value); changed(); });
    sliders[key] = { inp, out, fmt };
    return h("div", { class: `sim-${ID}-sl` }, h("label", { for: `sim-${ID}-${key}` }, label + ": ", out), inp);
  };
  const compSel = h("select", { class: "input sm", id: `sim-${ID}-comp`, "aria-label": "Compounding" }, h("option", { value: "yearly" }, "Yearly"), h("option", { value: "monthly" }, "Monthly"));
  compSel.addEventListener("change", () => { s = model.set(s, "comp", compSel.value); changed(); });
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 300", role: "img", "aria-label": "Savings chart" });
  const stats = h("div", { class: `sim-${ID}-stats` });
  const bar = h("div", { class: `sim-${ID}-bar`, "aria-hidden": "true" });
  const barTxt = h("div", { class: "small" });
  const ruleBox = h("div", { class: `sim-${ID}-box` });
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-ctl` },
      slider("P", "Starting amount", money), slider("D", "Monthly deposit", money), slider("rate", "Yearly interest rate", (v) => `${v}%`), slider("years", "Years", (v) => `${v}`),
      h("div", { class: `sim-${ID}-sl` }, h("label", { for: `sim-${ID}-comp` }, "Compounding"), compSel)),
    h("div", { class: "small" }, h("span", { class: `sim-${ID}-key`, style: `background:${C_COMP}` }), "Compound interest   ",
      h("span", { class: `sim-${ID}-key`, style: `background:${C_SIMPLE}` }), "Simple interest   ", h("span", { class: `sim-${ID}-key`, style: `background:${C_DEP}` }), "Money you put in"),
    svg, stats,
    h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Where the final amount comes from"), bar, barTxt),
    ruleBox,
    h("p", { class: "small muted" }, "This is a learning model with a fixed interest rate that never changes. Real savings and investment returns go up and down, can be lower or even negative, and may have fees and taxes. It is not financial advice."),
    live));

  function draw() {
    const d = model.snapshot(s), ser = model.series(s);
    for (const [k, o] of Object.entries(sliders)) { o.inp.value = String(s[k]); o.out.textContent = o.fmt(s[k]); o.inp.setAttribute("aria-valuetext", k === "rate" ? `${s[k]} percent` : k === "years" ? `${s[k]} years` : `${s[k]} dollars`); }
    compSel.value = s.comp;
    // chart
    const W = 520, H = 230, x0 = 64, y0 = 260, maxV = Math.max(1, ...ser.map((p) => Math.max(p.compound, p.simple)));
    const nice = (() => { const e = 10 ** Math.floor(Math.log10(maxV)), m = maxV / e; return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; })();
    const X = (yr) => x0 + (yr / s.years) * W, Y = (v) => y0 - (v / nice) * H;
    const kids = [];
    for (let k = 0; k <= 4; k++) {
      const v = (nice * k) / 4;
      kids.push(h("svg:line", { x1: x0, y1: Y(v), x2: x0 + W, y2: Y(v), stroke: "var(--line)" }), h("svg:text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, "$" + (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : Math.round(v))));
    }
    const tick = Math.max(1, Math.ceil(s.years / 10));
    for (let yr = 0; yr <= s.years; yr += tick) kids.push(h("svg:text", { x: X(yr), y: y0 + 18, "text-anchor": "middle" }, String(yr)));
    kids.push(h("svg:text", { x: x0 + W / 2, y: y0 + 36, "text-anchor": "middle" }, "years"));
    const pts = (key) => ser.map((p) => `${X(p.year).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(" ");
    kids.push(h("svg:polygon", { points: `${X(0)},${y0} ${pts("deposits")} ${X(s.years)},${y0}`, fill: C_DEP, opacity: 0.35 }));
    kids.push(h("svg:polyline", { points: pts("simple"), fill: "none", stroke: C_SIMPLE, "stroke-width": 3, "stroke-dasharray": "8 5" }));
    kids.push(h("svg:polyline", { points: pts("compound"), fill: "none", stroke: C_COMP, "stroke-width": 4 }));
    kids.push(h("svg:line", { x1: x0, y1: y0, x2: x0 + W, y2: y0, stroke: "var(--text)", "stroke-width": 2 }));
    svg.replaceChildren(...kids);
    svg.setAttribute("aria-label", `Line chart over ${d.years} years. Compound interest grows to ${money(d.final)}; simple interest grows to ${money(d.simpleFinal)}; the money put in totals ${money(d.deposits)}.`);
    const st = (label, v, col) => h("div", {}, h("b", { style: col ? `color:${col}` : null }, v), h("span", { class: "small muted" }, label));
    stats.replaceChildren(st(`after ${d.years} years (compound, ${s.comp})`, money(d.final), C_COMP), st("money put in", money(d.deposits), C_DEP),
      st("interest earned (compound)", money(d.interest)), st("with simple interest only", money(d.simpleFinal), C_SIMPLE));
    const tot = Math.max(0.01, d.final), pDep = Math.max(0, Math.min(100, (d.deposits / tot) * 100));
    bar.replaceChildren(h("span", { style: `width:${pDep}%;background:${C_DEP}` }), h("span", { style: `width:${100 - pDep}%;background:${C_COMP}` }));
    barTxt.textContent = `${money(d.deposits)} you put in (${pDep.toFixed(0)}%) + ${money(d.interest)} interest (${(100 - pDep).toFixed(0)}%). Compound interest earned ${money(d.interest - d.simpleInterest)} more than simple interest, because interest also earned interest.`;
    if (d.rule72 == null) ruleBox.replaceChildren(h("h4", {}, "Rule of 72"), h("div", {}, "At 0% interest, money never doubles on its own. Raise the rate to compare the rule of 72 with the exact answer."));
    else ruleBox.replaceChildren(h("h4", {}, "Rule of 72: how long to double?"),
      h("div", {}, `Estimate: 72 ÷ ${s.rate} = ${d.rule72.toFixed(1)} years.`),
      h("div", {}, `Exact with ${s.comp} compounding: ${d.exactDouble.toFixed(2)} years (solving (1 + r/n)^(n × t) = 2 for t).`),
      h("div", { class: "small muted" }, `The estimate is off by ${d.ruleError.toFixed(2)} years. The rule works best for rates near 8%. Doubling time does not depend on the starting amount.`));
  }
  draw();
  return { destroy() { clearTimeout(sayTimer); root.replaceChildren(); }, state: () => model.snapshot(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const M = (x) => `\\$${grp(x)}`;
  {
    const P = r.int(5, 50) * 100, rate = r.pick([2, 3, 4, 5, 6, 8]), t = r.int(2, 5), A = r2(model.compound(P, rate, 1, t));
    out.push({ q: `You save ${M(P)} at ${rate}% interest compounded **yearly** and add nothing more. How much is there after ${t} years? (Round to the cent.)`, a: { kind: "money", value: A },
      hints: [`Each year the amount is multiplied by $1 + ${rate / 100} = ${1 + rate / 100}$.`, `Use $A = P(1 + r)^{t}$ with $t = ${t}$.`],
      steps: [`$A = ${P} \\times ${1 + rate / 100}^{${t}}$`, `$A \\approx ${A.toFixed(2)}$, so about ${M(A)}.`], data: { P, rate, t } });
  }
  {
    const P = r.int(2, 40) * 100, rate = r.pick([2, 3, 4, 5, 6]), t = r.int(2, 10), I = r2((P * rate * t) / 100);
    out.push({ q: `How much **simple** interest does ${M(P)} earn in ${t} years at ${rate}% per year?`, a: { kind: "money", value: I },
      hints: ["Simple interest is earned only on the starting amount.", "Interest = principal × rate × time."],
      steps: [`$${P} \\times ${rate / 100} \\times ${t} = ${I}$`, `The interest is ${M(I)}.`], data: { P, rate, t } });
  }
  {
    const rate = r.pick([2, 3, 4, 6, 8, 9, 12]), est = 72 / rate;
    out.push({ q: `Use the **rule of 72** to estimate how many years it takes money to double at ${rate}% interest per year.`, a: { kind: "num", value: est }, unit: "years",
      hints: ["Divide 72 by the interest rate written as a whole number.", "This is an estimate, not the exact answer."],
      steps: [`$72 \\div ${rate} = ${est}$ years (estimate).`], data: { rate } });
  }
  {
    const P = r.int(1, 20) * 500, rate = r.pick([4, 5, 6, 7]), t = r.pick([20, 25, 30]);
    const yearly = r2(model.compound(P, rate, 1, t)), monthly = r2(model.compound(P, rate, 12, t)), simple = r2(P * (1 + (rate * t) / 100));
    out.push(mc(r, `${M(P)} is left for ${t} years at ${rate}% per year. Which option ends with the **most** money?`, "Compound interest, compounded monthly",
      ["Compound interest, compounded yearly", "Simple interest", "They all end the same"],
      ["Compound interest earns interest on earlier interest.", "Compounding more often adds that interest sooner."],
      [`Simple: ${M(simple)}. Yearly compounding: ${M(yearly)}. Monthly compounding: ${M(monthly)}.`, "Monthly compounding ends highest."], { P, rate, t }));
  }
  {
    const P = r.int(0, 20) * 100, D = r.int(1, 30) * 10, t = r.int(2, 15), dep = P + 12 * D * t;
    out.push({ q: `You start with ${M(P)} and deposit ${M(D)} every month for ${t} years. How much money did **you** put in altogether (not counting interest)?`, a: { kind: "money", value: dep },
      hints: [`There are $12 \\times ${t} = ${12 * t}$ monthly deposits.`, "Add the starting amount."],
      steps: [`$${D} \\times ${12 * t} = ${12 * D * t}$`, `$${12 * D * t} + ${P} = ${dep}$, so ${M(dep)}.`], data: { P, D, t } });
  }
  return out;
}

export default {
  id: ID, title: "Savings growth", area: "finlit", category: "saving",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "🌱",
  desc: "Set a starting amount, monthly deposit, interest rate, years and compounding, then compare simple and compound interest, deposits and interest earned, and test the rule of 72.",
  topics: ["saving", "compound interest", "simple interest", "interest rate", "rule of 72", "doubling time", "compounding", "exponential growth", "savings goals", "time value of money", "deposits", "future value"],
  lesson: `# Money that grows
When you keep money in a savings account, the bank may pay you **interest**: a percentage of your balance, usually quoted as a yearly rate. This lab is a simple model with a **fixed** rate. Real rates change over time, and investments can lose value.

# Simple vs compound interest
With **simple interest**, you earn interest only on the money you put in. With **compound interest**, interest is added to your balance, and then that interest earns interest too. For one amount the formula is $A = P(1 + \\frac{r}{n})^{nt}$, where $P$ is the starting amount, $r$ the yearly rate as a decimal, $n$ how many times a year interest is added and $t$ the number of years. For example, \\$1,000 at 5% compounded yearly for 10 years grows to about \\$1,628.89.

# Regular deposits
Adding a little every month makes a big difference, because each deposit starts earning interest too. Watch the green area (the money you put in) and the gap above it (interest). Over long times, the interest part can become bigger than everything you deposited.

# The rule of 72
To estimate how long it takes money to **double**, divide 72 by the interest rate: at 6% it takes about $72 \\div 6 = 12$ years. The exact answer solves $(1 + \\frac{r}{n})^{nt} = 2$. Compare the two and notice that the estimate is closest for rates near 8%.`,
  mount,
  challenges: [
    { text: "Make the **interest earned** bigger than all the money you put in.", check: (s) => s.interest > s.deposits, hint: "Interest needs time: try more years and a higher rate." },
    { text: "Find a rate where the **rule of 72** is within **0.1 year** of the exact doubling time.", check: (s) => s.ruleError != null && s.ruleError <= 0.1, hint: "The rule of 72 is most accurate near 8% with yearly compounding." },
    { text: "Over **30 years or more**, make compound interest earn at least **double** the simple interest.", check: (s) => s.years >= 30 && s.simpleInterest > 0 && s.interest >= 2 * s.simpleInterest, hint: "Set the years to 30 or more and the rate to 6% or higher." },
    { text: "Starting from **\\$0**, reach **\\$10,000** with monthly deposits and interest.", check: (s) => s.P === 0 && s.final >= 10000, hint: "Set the starting amount to 0, then raise the monthly deposit or the years." },
    { text: "Switch to **monthly** compounding and compare it with yearly.", check: (s) => s.comp === "monthly", hint: "Change the Compounding menu to Monthly and watch the final amount." },
  ],
  quiz,
};
