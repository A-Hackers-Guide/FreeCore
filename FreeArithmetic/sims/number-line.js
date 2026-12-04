// FreeArithmetic simulation: Number line hopper (integers, decimals, fractions; jumps, absolute value, comparing).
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
   Positions are whole numbers of "ticks" (k) so there is no floating-point drift:
   integers: 1 tick = 1, decimals: 1 tick = 0.1, fractions: 1 tick = 1/den. */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const MODES = { integers: { range: 10 }, decimals: { range: 20 }, fractions: { range: 2 } };
export const model = {
  gcd,
  unitsPerOne: (mode, den = 4) => (mode === "integers" ? 1 : mode === "decimals" ? 10 : den),
  range: (mode, den = 4) => (mode === "fractions" ? 2 * den : MODES[mode].range), // ticks each side of 0
  value: (k, mode, den = 4) => k / model.unitsPerOne(mode, den),
  label(k, mode, den = 4) {
    const neg = k < 0 ? "−" : "", a = Math.abs(k);
    if (mode === "integers") return neg + a;
    if (mode === "decimals") return neg + (a / 10).toFixed(1).replace(/\.0$/, "");
    if (a === 0) return "0";
    const g = gcd(a, den), n = a / g, d = den / g;
    return d === 1 ? neg + n : neg + `${n}/${d}`;
  },
  land: (start, jumps) => jumps.reduce((p, j) => p + j, start),
  abs: (k) => Math.abs(k),
  compare: (a, b) => (a < b ? "<" : a > b ? ">" : "="),
  // the expression the hops model, e.g. "−3 + 5 − 2 = 0"
  expression(start, jumps, mode, den = 4) {
    let s = model.label(start, mode, den);
    for (const j of jumps) s += (j >= 0 ? " + " : " − ") + model.label(Math.abs(j), mode, den);
    return s + " = " + model.label(model.land(start, jumps), mode, den);
  },
  initial: () => ({ mode: "integers", den: 4, start: 0, jumps: [], size: 1, b: 2 }),
  describe(s) {
    const pos = model.land(s.start, s.jumps);
    return { mode: s.mode, den: s.den, start: s.start, jumps: s.jumps.slice(), size: s.size, b: s.b, pos, value: model.value(pos, s.mode, s.den),
      bValue: model.value(s.b, s.mode, s.den), abs: model.value(Math.abs(pos), s.mode, s.den), cmp: model.compare(pos, s.b), expression: model.expression(s.start, s.jumps, s.mode, s.den) };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "number-line";
const COL_HOP = "#f59e0b", COL_B = "#3b82f6", COL_ABS = "#10b981";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-grp{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-grp > span{font-weight:600;min-width:6.5em}
.sim-${ID}-grp button{background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-grp output{font-weight:700;min-width:3em;text-align:center;font-variant-numeric:tabular-nums}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block;touch-action:none}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-eq{font:700 1.4em system-ui,sans-serif;text-align:center;color:${COL_HOP};overflow-wrap:anywhere}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-ctrls{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const R = () => model.range(s.mode, s.den);
  const clampK = (k) => Math.max(-R(), Math.min(R(), k));

  const modes = [["integers", "Integers"], ["decimals", "Decimals"], ["fractions", "Fractions"]];
  const modeBtns = modes.map(([m, l]) => h("button", { class: "btn sm", type: "button", onclick: () => { s = { ...model.initial(), mode: m, den: s.den, b: m === "integers" ? 2 : Math.round(model.unitsPerOne(m, s.den) / 2) }; changed(); } }, l));
  const denSel = h("select", { class: "input", "aria-label": "Fraction pieces per whole", onchange: (e) => { s = { ...model.initial(), mode: "fractions", den: +e.target.value, b: 1 }; changed(); } },
    ...[2, 3, 4, 5, 6, 8, 10].map((d) => h("option", { value: d }, `${d} pieces per whole`)));
  const out = () => h("output", {});
  const startOut = out(), sizeOut = out(), bOut = out();
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || label, onclick: fn }, label);
  const startGrp = h("div", { class: `sim-${ID}-grp` }, h("span", {}, "Start at"), B("−", () => { s.start = clampK(s.start - 1); s.jumps = []; changed(); }, "Start left"), startOut, B("+", () => { s.start = clampK(s.start + 1); s.jumps = []; changed(); }, "Start right"));
  const sizeGrp = h("div", { class: `sim-${ID}-grp` }, h("span", {}, "Jump size"), B("−", () => { s.size = Math.max(1, s.size - 1); changed(); }, "Smaller jump"), sizeOut, B("+", () => { s.size = Math.min(2 * R(), s.size + 1); changed(); }, "Bigger jump"));
  const hopGrp = h("div", { class: `sim-${ID}-grp` }, h("span", {}, "Hop"), B("◀ jump left (−)", () => hop(-1)), B("jump right (+) ▶", () => hop(1)), B("Undo", () => { s.jumps.pop(); changed(); }), B("Clear hops", () => { s.jumps = []; changed(); }));
  const bGrp = h("div", { class: `sim-${ID}-grp` }, h("span", { style: `color:${COL_B}` }, "Point B"), B("−", () => { s.b = clampK(s.b - 1); changed(); }, "Move B left"), bOut, B("+", () => { s.b = clampK(s.b + 1); changed(); }, "Move B right"), h("small", { class: "muted" }, "or drag B"));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 640 230", role: "img", "aria-label": "Number line", "data-nav": "off" });
  const eq = h("div", { class: `sim-${ID}-eq`, "aria-live": "polite" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = B("Reset", () => { s = model.initial(); changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row` }, modeBtns, denSel), svg, eq,
    h("div", { class: `sim-${ID}-ctrls` }, startGrp, sizeGrp, hopGrp, bGrp), h("div", { class: `sim-${ID}-row` }, reset), read));

  function hop(dir) {
    const pos = model.land(s.start, s.jumps), to = clampK(pos + dir * s.size);
    if (to === pos) return;
    s.jumps.push(to - pos); changed();
  }
  const X0 = 30, XW = 580, xOf = (k) => X0 + ((k + R()) / (2 * R())) * XW;
  // drag point B (pointer); buttons above do the same thing
  let dragging = false;
  const toK = (e) => {
    const m = svg.getScreenCTM(); if (!m) return s.b;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return clampK(Math.round(((p.x - X0) / XW) * 2 * R() - R()));
  };
  svg.addEventListener("pointerdown", (e) => { dragging = true; svg.setPointerCapture && svg.setPointerCapture(e.pointerId); const k = toK(e); if (k !== s.b) { s.b = k; changed(); } });
  svg.addEventListener("pointermove", (e) => { if (!dragging) return; const k = toK(e); if (k !== s.b) { s.b = k; changed(); } });
  const up = () => { dragging = false; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  function draw() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(modes[i][0] === s.mode)));
    denSel.style.display = s.mode === "fractions" ? "" : "none"; denSel.value = s.den;
    const L = (k) => model.label(k, s.mode, s.den);
    startOut.textContent = L(s.start); sizeOut.textContent = L(s.size); bOut.textContent = L(s.b);
    const d = model.describe(s), y = 150, per = model.unitsPerOne(s.mode, s.den);
    svg.replaceChildren();
    // absolute value bar
    svg.append(h("svg:line", { x1: xOf(0), y1: y + 52, x2: xOf(d.pos), y2: y + 52, stroke: COL_ABS, "stroke-width": 6, "stroke-linecap": "round", opacity: d.pos ? 1 : 0 }));
    svg.append(h("svg:line", { x1: X0 - 12, y1: y, x2: X0 + XW + 12, y2: y, stroke: "var(--text)", "stroke-width": 3 }));
    const labelEvery = s.mode === "integers" ? (R() > 10 ? 2 : 1) : s.mode === "decimals" ? 5 : per;
    for (let k = -R(); k <= R(); k++) {
      const big = k % per === 0, x = xOf(k);
      svg.append(h("svg:line", { x1: x, y1: y - (big ? 12 : 7), x2: x, y2: y + (big ? 12 : 7), stroke: "var(--text)", "stroke-width": big ? 2.5 : 1.2 }));
      if (k % labelEvery === 0 || (s.mode === "fractions" && per <= 4)) {
        const lab = L(k);
        svg.append(h("svg:text", { x, y: y + 34, "text-anchor": "middle", style: s.mode === "fractions" && !big ? "font-size:14px;fill:var(--muted)" : "" }, lab));
      }
    }
    // hops
    let p = s.start;
    s.jumps.forEach((j, i) => {
      const x1 = xOf(p), x2 = xOf(p + j), hgt = Math.min(90, 24 + Math.abs(x2 - x1) * 0.35), mid = (x1 + x2) / 2;
      svg.append(h("svg:path", { d: `M${x1} ${y - 4} Q${mid} ${y - 4 - hgt * 2} ${x2} ${y - 4}`, fill: "none", stroke: COL_HOP, "stroke-width": 3.5 }));
      svg.append(h("svg:path", { d: `M${x2} ${y - 4} l${j > 0 ? -10 : 10} -9 l${j > 0 ? -2 : 2} 10z`, fill: COL_HOP }));
      if (i === s.jumps.length - 1 || s.jumps.length < 5) svg.append(h("svg:text", { x: mid, y: y - 10 - hgt, "text-anchor": "middle", style: `fill:${COL_HOP}` }, (j > 0 ? "+" : "−") + L(Math.abs(j))));
      p += j;
    });
    svg.append(h("svg:circle", { cx: xOf(s.start), cy: y, r: 6, fill: "var(--panel)", stroke: COL_HOP, "stroke-width": 3 }));
    // B and the hopper
    svg.append(h("svg:path", { d: `M${xOf(s.b)} ${y + 6} l-11 22 h22z`, fill: COL_B }), h("svg:text", { x: xOf(s.b), y: y + 78, "text-anchor": "middle", style: `fill:${COL_B}` }, "B"));
    svg.append(h("svg:circle", { cx: xOf(d.pos), cy: y - 14, r: 12, fill: COL_HOP, stroke: "var(--panel)", "stroke-width": 3 }), h("svg:text", { x: xOf(d.pos), y: y - 32, "text-anchor": "middle" }, "A"));
    eq.textContent = s.jumps.length ? d.expression : `Start at ${L(s.start)}. Pick a jump size and hop!`;
    read.replaceChildren(
      h("div", {}, `A lands on ${L(d.pos)}. Absolute value |${L(d.pos)}| = ${L(Math.abs(d.pos))} (green bar: distance from 0).`),
      h("div", {}, `Compare: A ${d.cmp} B, because ${L(d.pos)} is ${d.cmp === "=" ? "at the same spot as" : d.cmp === "<" ? "to the left of" : "to the right of"} ${L(s.b)}.`),
      d.pos !== 0 && s.b === -d.pos ? h("div", {}, `A and B are opposites: same distance from 0, opposite sides.`) : "",
    );
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
const tn = (n) => String(n);
function quiz(r) {
  const out = [];
  {
    const a = r.int(-8, 8), b = r.nz(-9, 9), sum = a + b;
    const op = b > 0 ? `${a} + ${b}` : `${a} - ${-b}`;
    out.push({ q: `Use the number line: $${op} = $ ___`, a: { kind: "num", value: sum },
      visual: { type: "numberline", min: -10, max: 10, step: 1, labelEvery: 2, points: [{ x: a, label: "start" }] },
      hints: [`Start at $${a}$.`, `${b > 0 ? "Adding" : "Subtracting"} $${Math.abs(b)}$ means ${Math.abs(b)} jumps to the ${b > 0 ? "right" : "left"}.`],
      steps: [`Start at $${a}$ and hop $${Math.abs(b)}$ to the ${b > 0 ? "right" : "left"}.`, `You land on $${sum}$.`], data: { a, b } });
  }
  {
    const a = r.int(-12, -1) * (r.chance(0.7) ? 1 : -1);
    out.push({ q: `What is $|${a}|$?`, a: { kind: "num", value: Math.abs(a) },
      hints: ["Absolute value is the distance from 0.", "Distance is never negative."],
      steps: [`$${a}$ is $${Math.abs(a)}$ steps from $0$.`, `$|${a}| = ${Math.abs(a)}$`], data: { a } });
  }
  {
    let a = r.int(-9, 9), b = r.int(-9, 9); if (a === b && r.chance(0.7)) b = -a || 3;
    const c = model.compare(a, b);
    out.push({ q: `Compare: $${a}$ ___ $${b}$`, a: { kind: "compare", value: c }, keypad: "compare",
      hints: ["On a number line, numbers get bigger as you go right.", "A negative number is less than any positive number."],
      steps: [`$${a}$ is ${c === "=" ? "the same as" : c === "<" ? "to the left of" : "to the right of"} $${b}$.`, `So $${a} ${c} ${b}$.`], data: { a, b } });
  }
  {
    const k0 = r.int(-15, 15), j = r.nz(-12, 12), k1 = k0 + j;
    const f = (k) => (k / 10).toFixed(1);
    out.push({ q: `Start at $${f(k0)}$ and jump $${j > 0 ? "+" : "-"}${f(Math.abs(j))}$. Where do you land?`, a: { kind: "num", value: k1 / 10, tol: 1e-9, frac: false },
      hints: ["Count in tenths: each small tick is 0.1.", `That jump is ${Math.abs(j)} tenths to the ${j > 0 ? "right" : "left"}.`],
      steps: [`$${f(k0)} ${j > 0 ? "+" : "-"} ${f(Math.abs(j))} = ${f(k1)}$`], data: { k0, j } });
  }
  {
    const d = r.pick([3, 4, 5, 6, 8]), a = r.int(1, d - 1), b = r.int(1, d), g = gcd(a + b, d);
    out.push({ q: `On a number line marked in ${d}ths, start at $\\frac{${a}}{${d}}$ and hop $\\frac{${b}}{${d}}$ to the right. Where do you land?`,
      a: { kind: "frac", n: (a + b) / g, d: d / g, mixed: a + b > d }, visual: { type: "numberline", min: 0, max: 2, fractions: d, jumps: [{ from: a / d, to: (a + b) / d }] },
      hints: ["The pieces are all the same size, so count hops of one piece.", `${a} pieces plus ${b} pieces.`],
      steps: [`$\\frac{${a}}{${d}} + \\frac{${b}}{${d}} = \\frac{${a + b}}{${d}}$`, g > 1 ? `$= \\frac{${(a + b) / g}}{${d / g}}$` : `You land on $\\frac{${a + b}}{${d}}$.`], data: { a, b, d } });
  }
  return out;
}

export default {
  id: ID, title: "Number line hopper", area: "math", category: "integers",
  grades: ["1", "2", "3", "4", "5", "6", "7"], icon: "🐸",
  desc: "Hop along a number line to add and subtract integers, decimals and fractions, and to see absolute value and comparisons.",
  lesson: `# Hop to add and subtract
Think of a number line as a road. **Adding** a positive number hops **right**; **subtracting** hops **left**. Pick a starting spot, choose a jump size, and hop. The line under the picture writes the matching number sentence for you.

# Below zero
Numbers left of 0 are **negative**. $-3 + 5$ starts 3 steps left of zero and hops 5 right, landing on $2$. Subtracting more than you have takes you past zero: $5 - 8 = -3$.

# Distance from zero
The **absolute value** $|n|$ is how far a number is from 0, so $|-4| = 4$ and $|4| = 4$. Two numbers the same distance from 0 on opposite sides are **opposites**.

# Comparing
Further right is always greater: $-2 > -7$ even though 7 looks bigger, because $-2$ is to the right. Switch to **decimals** or **fractions** to hop in tenths or in equal pieces of a whole.`,
  mount,
  challenges: [
    { text: "In **Integers**, start at $-3$ and hop until you land on $4$.", check: (s) => s.mode === "integers" && s.start === -3 && s.jumps.length > 0 && s.pos === 4, hint: "Set Start to −3, then jump right. One jump of 7 or several smaller ones both work." },
    { text: "Model $5 - 8$: start at 5 and make **one** jump left of 8.", check: (s) => s.mode === "integers" && s.start === 5 && s.jumps.length === 1 && s.jumps[0] === -8, hint: "Start at 5, set jump size 8, then press jump left." },
    { text: "In **Decimals**, start at $0.5$ and land exactly on $1.3$.", check: (s) => s.mode === "decimals" && s.start === 5 && s.jumps.length > 0 && s.pos === 13, hint: "1.3 − 0.5 = 0.8, so you need to hop 0.8 to the right in total." },
    { text: "In **Fractions** (4 pieces per whole), show $\\frac{3}{4} + \\frac{2}{4}$.", check: (s) => s.mode === "fractions" && s.den === 4 && s.start === 3 && s.jumps.length === 1 && s.jumps[0] === 2, hint: "Start at 3/4, set jump size to 2/4, then jump right once." },
    { text: "Move A and B so they are **opposites** (same absolute value, not zero).", check: (s) => s.pos !== 0 && s.b === -s.pos, hint: "If A is on 3, put B on −3." },
  ],
  quiz,
};
