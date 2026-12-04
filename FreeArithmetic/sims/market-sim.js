// FreeArithmetic simulation: Market lab (supply & demand, equilibrium, shortage and surplus).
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
   Demand:  Qd = a - b*P   (buyers want less when the price is higher)
   Supply:  Qs = c + d*P   (sellers offer more when the price is higher)            */
const r2 = (x) => Math.round(x * 100) / 100;
const EFFECTS = ["Price rises, quantity rises", "Price rises, quantity falls", "Price falls, quantity rises", "Price falls, quantity falls"];
export const model = {
  demandQ: (p, D) => Math.max(0, D.a - D.b * p),
  supplyQ: (p, S) => Math.max(0, S.c + S.d * p),
  // Solve a - bP = c + dP  ->  P* = (a - c) / (b + d)
  equilibrium(D, S) {
    const p = (D.a - S.c) / (D.b + S.d);
    return { p, q: D.a - D.b * p };
  },
  atPrice(p, D, S) {
    const qd = model.demandQ(p, D), qs = model.supplyQ(p, S);
    const gap = Math.abs(qd - qs);
    const status = gap < 1e-9 ? "equilibrium" : qd > qs ? "shortage" : "surplus";
    return { qd, qs, gap, status, sold: Math.min(qd, qs) };
  },
  // Effect on equilibrium of shifting one curve (which = "demand"|"supply", dir = +1 more / -1 less).
  shiftEffect(D, S, which, dir, by = 20) {
    const e0 = model.equilibrium(D, S);
    const D2 = which === "demand" ? { ...D, a: D.a + dir * by } : D;
    const S2 = which === "supply" ? { ...S, c: S.c + dir * by } : S;
    const e1 = model.equilibrium(D2, S2);
    return { price: Math.sign(r2(e1.p - e0.p)), qty: Math.sign(r2(e1.q - e0.q)), before: e0, after: e1 };
  },
  effectText: (e) => EFFECTS[(e.price > 0 ? 0 : 2) + (e.qty > 0 ? 0 : 1)],
  EFFECTS,
  initial: () => ({ D: { a: 100, b: 2 }, S: { c: 10, d: 1 }, price: 20 }),
  describe(s) {
    const eq = model.equilibrium(s.D, s.S), at = model.atPrice(s.price, s.D, s.S);
    return { D: { ...s.D }, S: { ...s.S }, price: s.price, eqPrice: r2(eq.p), eqQty: r2(eq.q), qd: r2(at.qd), qs: r2(at.qs), gap: r2(at.gap), status: at.status, revenue: r2(s.price * at.sold) };
  },
  initialState: () => model.describe(model.initial()),
};

const SCENARIOS = [
  { label: "Heat wave: everyone wants lemonade", which: "demand", dir: 1, say: "Demand rose: the demand line moved right." },
  { label: "Rainy week: fewer buyers", which: "demand", dir: -1, say: "Demand fell: the demand line moved left." },
  { label: "Lemons get cheaper", which: "supply", dir: 1, say: "Supply rose: the supply line moved right." },
  { label: "Lemon crop fails", which: "supply", dir: -1, say: "Supply fell: the supply line moved left." },
];

/* ---------- view ---------- */
const ID = "market-sim";
const COL_D = "#3b82f6", COL_S = "#f59e0b", COL_E = "#10b981", COL_GAP = "#ef4444";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-main{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.sim-${ID}-main{grid-template-columns:minmax(0,3fr) minmax(260px,2fr)}}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:none;cursor:ns-resize}
.sim-${ID}-svg text{fill:var(--text);font:600 21px system-ui,sans-serif}
.sim-${ID}-panel{display:grid;gap:10px;align-content:start}
.sim-${ID}-ctl{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:8px 10px;display:grid;gap:4px}
.sim-${ID}-ctl label{display:flex;justify-content:space-between;gap:8px;font-weight:600}
.sim-${ID}-ctl input{width:100%}
.sim-${ID}-ctl .sim-${ID}-btns{display:flex;gap:6px}
.sim-${ID}-ctl .btn{background:var(--panel);border:1px solid var(--line);flex:1}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-row .btn{white-space:normal;text-align:center;flex:1 1 150px}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read strong{color:var(--accent)}
.sim-${ID}-tag{display:inline-block;padding:2px 10px;border-radius:999px;color:#fff;font-weight:700}
`;
let clipN = 0;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const clipId = `sim-${ID}-clip-${++clipN}`;

  const sliders = {};
  const slider = (key, label, min, max, step, get, set, fmtv = (v) => v) => {
    const out = h("span", {});
    const inp = h("input", { type: "range", min, max, step, "aria-label": label });
    inp.addEventListener("input", () => { set(+inp.value); changed(); });
    const nudge = (k) => () => { set(Math.max(min, Math.min(max, r2(get() + k * step)))); changed(); };
    sliders[key] = { inp, out, get, fmtv };
    return h("div", { class: `sim-${ID}-ctl` }, h("label", {}, h("span", {}, label), out), inp,
      h("div", { class: `sim-${ID}-btns` }, h("button", { class: "btn sm", type: "button", "aria-label": label + " down", onclick: nudge(-1) }, "−"), h("button", { class: "btn sm", type: "button", "aria-label": label + " up", onclick: nudge(1) }, "+")));
  };
  const price = slider("price", "Price ($ per cup)", 0, 50, 1, () => s.price, (v) => { s.price = v; }, (v) => "$" + v);
  const da = slider("a", "Demand: buyers at $0", 40, 160, 5, () => s.D.a, (v) => { s.D.a = v; });
  const db = slider("b", "Demand: cups lost per $1", 1, 4, 0.5, () => s.D.b, (v) => { s.D.b = v; });
  const sc = slider("c", "Supply: cups offered at $0", -20, 40, 5, () => s.S.c, (v) => { s.S.c = v; });
  const sd = slider("d", "Supply: extra cups per $1", 0.5, 4, 0.5, () => s.S.d, (v) => { s.S.d = v; });

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 420", role: "img", "aria-label": "Supply and demand graph. Drag up or down to change the price." });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const toEq = h("button", { class: "btn sm", type: "button", onclick: () => { s.price = Math.round(model.equilibrium(s.D, s.S).p); changed(); } }, "Set price near equilibrium");
  const reset = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(); changed(); } }, "Reset");
  const scen = SCENARIOS.map((sc0) => h("button", { class: "btn sm", type: "button", onclick: () => {
    if (sc0.which === "demand") s.D.a = Math.max(40, Math.min(160, s.D.a + sc0.dir * 20)); else s.S.c = Math.max(-20, Math.min(40, s.S.c + sc0.dir * 15));
    ctx.say && ctx.say(sc0.say); changed();
  } }, sc0.label));

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-main` },
      h("div", { style: "display:grid;gap:10px" }, svg, read),
      h("div", { class: `sim-${ID}-panel` }, price, da, db, sc, sd)),
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "News events" }, ...scen),
    h("div", { class: `sim-${ID}-row` }, toEq, reset)));

  // plot area: Q 0..160 on x, P 0..60 on y
  const X0 = 70, X1 = 580, Y0 = 360, Y1 = 20, QMAX = 160, PMAX = 60;
  const X = (q) => X0 + (q / QMAX) * (X1 - X0), Y = (p) => Y0 - (p / PMAX) * (Y0 - Y1);
  const toPrice = (e) => {
    const m = svg.getScreenCTM && svg.getScreenCTM();
    if (!m) return;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    s.price = Math.max(0, Math.min(50, Math.round(((Y0 - p.y) / (Y0 - Y1)) * PMAX)));
    changed();
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => { dragging = true; svg.setPointerCapture && svg.setPointerCapture(e.pointerId); toPrice(e); });
  svg.addEventListener("pointermove", (e) => { if (dragging) toPrice(e); });
  const up = () => { dragging = false; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  function draw() {
    for (const k in sliders) { const sl = sliders[k]; sl.inp.value = sl.get(); sl.out.textContent = sl.fmtv(sl.get()); }
    const d = model.describe(s);
    svg.replaceChildren();
    svg.append(h("svg:defs", {}, h("svg:clipPath", { id: clipId }, h("svg:rect", { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1 }))));
    for (let p = 0; p <= PMAX; p += 10) {
      svg.append(h("svg:line", { x1: X0, x2: X1, y1: Y(p), y2: Y(p), stroke: "var(--line)" }), h("svg:text", { x: X0 - 8, y: Y(p) + 6, "text-anchor": "end" }, "$" + p));
    }
    for (let q = 0; q <= QMAX; q += 40) svg.append(h("svg:text", { x: X(q), y: Y0 + 24, "text-anchor": "middle" }, String(q)));
    svg.append(h("svg:text", { x: (X0 + X1) / 2, y: 412, "text-anchor": "middle" }, "Quantity (cups)"));
    svg.append(h("svg:line", { x1: X0, y1: Y0, x2: X1, y2: Y0, stroke: "var(--text)", "stroke-width": 2 }), h("svg:line", { x1: X0, y1: Y0, x2: X0, y2: Y1, stroke: "var(--text)", "stroke-width": 2 }));
    const g = h("svg:g", { "clip-path": `url(#${clipId})` });
    // curves as P(Q): demand P = (a - Q)/b, supply P = (Q - c)/d
    const dl = (q) => (s.D.a - q) / s.D.b, sl = (q) => (q - s.S.c) / s.S.d;
    g.append(h("svg:line", { x1: X(0), y1: Y(dl(0)), x2: X(QMAX), y2: Y(dl(QMAX)), stroke: COL_D, "stroke-width": 5 }));
    g.append(h("svg:line", { x1: X(Math.max(0, s.S.c)), y1: Y(sl(Math.max(0, s.S.c))), x2: X(QMAX), y2: Y(sl(QMAX)), stroke: COL_S, "stroke-width": 5 }));
    // price line and the gap between quantity demanded and supplied
    g.append(h("svg:line", { x1: X0, x2: X1, y1: Y(s.price), y2: Y(s.price), stroke: "var(--muted)", "stroke-width": 2, "stroke-dasharray": "8 6" }));
    if (d.status !== "equilibrium") g.append(h("svg:line", { x1: X(d.qd), x2: X(d.qs), y1: Y(s.price), y2: Y(s.price), stroke: COL_GAP, "stroke-width": 9, "stroke-linecap": "round", opacity: 0.85 }));
    if (d.eqQty >= 0 && d.eqPrice >= 0) g.append(h("svg:circle", { cx: X(d.eqQty), cy: Y(d.eqPrice), r: 9, fill: COL_E, stroke: "var(--panel)", "stroke-width": 3 }));
    svg.append(g);
    svg.append(h("svg:text", { x: X1 - 4, y: Math.max(Y1 + 20, Math.min(Y0 - 8, Y(dl(QMAX)) - 8)), "text-anchor": "end", fill: COL_D, style: `fill:${COL_D}` }, "Demand"));
    svg.append(h("svg:text", { x: X1 - 4, y: Math.max(Y1 + 20, Math.min(Y0 - 8, Y(sl(QMAX)) + 26)), "text-anchor": "end", style: `fill:${COL_S}` }, "Supply"));

    const tagCol = d.status === "equilibrium" ? COL_E : COL_GAP;
    read.replaceChildren(
      h("div", {}, `At $${s.price}: buyers want `, h("strong", {}, d.qd), " cups, sellers offer ", h("strong", {}, d.qs), " cups."),
      h("div", {}, h("span", { class: `sim-${ID}-tag`, style: `background:${tagCol}` },
        d.status === "equilibrium" ? "Equilibrium" : `${d.status === "shortage" ? "Shortage" : "Surplus"} of ${d.gap}`),
        d.status === "shortage" ? " Too few cups: sellers could raise the price." : d.status === "surplus" ? " Cups left over: sellers will cut the price." : " Every cup offered is bought."),
      h("div", {}, `Equilibrium: price $${d.eqPrice}, quantity ${d.eqQty} cups.  Money taken in at this price: $${d.revenue}.`),
    );
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(JSON.parse(JSON.stringify(s))) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const P = r.int(4, 20), b = r.int(1, 4), dd = r.int(1, 3), c = r.int(0, 20), a = c + (b + dd) * P;
  const D = { a, b }, S = { c, d: dd }, eq = model.equilibrium(D, S);
  const curves = `Demand: $Q_d = ${a} - ${b === 1 ? "" : b}P$.  Supply: $Q_s = ${c ? c + " + " : ""}${dd === 1 ? "" : dd}P$.`;
  out.push({ q: `${curves}\n\nWhat is the **equilibrium price**?`, a: { kind: "money", value: r2(eq.p) }, prompt: "P =",
    hints: ["At equilibrium the quantity demanded equals the quantity supplied.", `Set $${a} - ${b}P = ${c} + ${dd}P$ and solve for $P$.`],
    steps: [`$${a} - ${c} = ${b}P + ${dd}P$`, `$${a - c} = ${b + dd}P$`, `$P = ${a - c} \\div ${b + dd} = ${eq.p}$, so the price is \\$${eq.p}.`], data: { D, S } });
  out.push({ q: `${curves}\n\nThe equilibrium price is \\$${eq.p}. What is the **equilibrium quantity**?`, a: { kind: "num", value: r2(eq.q) }, unit: "units",
    hints: ["Put the equilibrium price into either equation.", `$Q_d = ${a} - ${b} \\times ${eq.p}$`],
    steps: [`$Q_d = ${a} - ${b * eq.p} = ${eq.q}$`, `Check: $Q_s = ${c} + ${dd * eq.p} = ${c + dd * eq.p}$. Both are ${eq.q}.`], data: { D, S, p: eq.p } });
  {
    let p = eq.p + r.nz(-3, 3) * r.int(1, 2);
    if (p < 0 || a - b * p < 0) p = eq.p - 2;
    const at = model.atPrice(p, D, S), g = at.gap;
    const right = at.status === "shortage" ? `A shortage of ${g} units` : `A surplus of ${g} units`;
    const other = at.status === "shortage" ? "surplus" : "shortage";
    out.push(mc(r, `${curves}\n\nIf the price is set at \\$${p}, what happens?`, right,
      [`A ${other} of ${g} units`, "No shortage or surplus", `A ${at.status} of ${g * 2} units`, `A ${other} of ${g + b} units`],
      ["Work out the quantity demanded and the quantity supplied at this price.", `$Q_d = ${a} - ${b} \\times ${p}$ and $Q_s = ${c} + ${dd} \\times ${p}$.`],
      [`$Q_d = ${at.qd}$, $Q_s = ${at.qs}$`, `${at.status === "shortage" ? "Buyers want more than sellers offer" : "Sellers offer more than buyers want"}: ${right.toLowerCase()}.`], { D, S, p }));
  }
  {
    const sc = r.pick(SCENARIOS), e = model.shiftEffect(D, S, sc.which, sc.dir);
    const right = model.effectText(e);
    out.push(mc(r, `A lemonade stand market is at equilibrium. **${sc.label}.** What happens to the equilibrium price and quantity?`, right, r.shuffle(EFFECTS.slice()),
      [`Decide which curve moves: this news changes ${sc.which === "demand" ? "how much buyers want" : "how much sellers can offer"}.`, `${sc.say} Follow the new crossing point.`],
      [sc.say, `The crossing point moves: ${right.toLowerCase()}.`], { which: sc.which, dir: sc.dir, D, S }));
  }
  return out;
}

export default {
  id: ID, title: "Market lab: supply & demand", area: "social", category: "economics",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"], icon: "🍋",
  desc: "Move supply and demand for a lemonade stand, find the equilibrium price and quantity, and see shortages and surpluses appear.",
  lesson: `# Two sides of every market
**Demand** is how much buyers want at each price. When lemonade costs more, people buy fewer cups, so the demand line slopes **down**.

**Supply** is how much sellers will offer at each price. A higher price makes it worth making more cups, so the supply line slopes **up**.

# Where they cross
The crossing point is the **equilibrium**: the price where the cups buyers want equal the cups sellers offer. Drag the graph (or use the price slider) to try other prices.

- Price **too high**: sellers offer more than buyers want, a **surplus**. Unsold cups push the price down.
- Price **too low**: buyers want more than there is, a **shortage**. Queues push the price up.

# When news arrives
A heat wave makes buyers want more at every price, so the whole demand line shifts right. Cheaper lemons let sellers offer more at every price, so supply shifts right. Try the news buttons and watch the equilibrium move.`,
  mount,
  challenges: [
    { text: "Set the price so the market is at **equilibrium**: no shortage and no surplus.", check: (s) => s.status === "equilibrium", hint: "Move the price until the red gap disappears, or set it to the equilibrium price shown below the graph." },
    { text: "Set a price that creates a **surplus of at least 20 cups**.", check: (s) => s.status === "surplus" && s.gap >= 20, hint: "A surplus happens when the price is above equilibrium. Raise the price." },
    { text: "Shift **demand** so the equilibrium price rises above **\\$35**.", check: (s) => s.eqPrice > 35, hint: "More buyers at every price (bigger 'buyers at \\$0', or the heat wave button) push the price up." },
    { text: "Keep demand at its starting values and change **supply** so the equilibrium price falls below **\\$25**.", check: (s) => s.D.a === 100 && s.D.b === 2 && s.eqPrice < 25, hint: "More supply at every price pushes the price down. Try 'Lemons get cheaper'." },
    { text: "Create a **shortage of at least 30 cups** while the equilibrium price is above \\$30.", check: (s) => s.status === "shortage" && s.gap >= 30 && s.eqPrice > 30, hint: "First raise demand so equilibrium is above \\$30, then set the price well below it." },
  ],
  quiz,
};
