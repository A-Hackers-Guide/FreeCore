// FreeArithmetic simulation: Graph explorer (lines, parabolas, sine waves, exponentials with sliders).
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

/* ---------- model (pure) ---------- */
const P = (k, label, min, max, step, v) => ({ k, label, min, max, step, v });
const FAMILIES = {
  linear: { name: "Line", form: "y = mx + b", params: [P("m", "slope m", -5, 5, 0.5, 1), P("b", "y-intercept b", -8, 8, 1, 0)], f: (p, x) => p.m * x + p.b },
  quadratic: { name: "Parabola", form: "y = a(x − h)² + k", params: [P("a", "stretch a", -3, 3, 0.5, 1), P("h", "shift right h", -6, 6, 1, 0), P("k", "shift up k", -8, 8, 1, 0)], f: (p, x) => p.a * (x - p.h) ** 2 + p.k },
  sine: { name: "Sine wave", form: "y = a·sin(bx + c) + d", params: [P("a", "amplitude a", -5, 5, 0.5, 1), P("b", "frequency b", 0.5, 3, 0.5, 1), P("c", "phase c", -3, 3, 0.25, 0), P("d", "midline d", -5, 5, 1, 0)], f: (p, x) => p.a * Math.sin(p.b * x + p.c) + p.d },
  exponential: { name: "Exponential", form: "y = a·bˣ + k", params: [P("a", "start a", -4, 4, 0.5, 1), P("b", "base b", 0.25, 3, 0.25, 2), P("k", "asymptote k", -6, 6, 1, 0)], f: (p, x) => p.a * p.b ** x + p.k },
};
const round = (v, step) => +(Math.round(v / step) * step).toFixed(4);
const clampP = (spec, v) => Math.max(spec.min, Math.min(spec.max, round(v, spec.step)));
const num = (n) => String(+(+n).toFixed(3)).replace("-", "−");
const sgnTerm = (v, s = "") => (v === 0 ? "" : v > 0 ? ` + ${num(v)}${s}` : ` − ${num(-v)}${s}`);
const coef = (c, v) => (c === 1 ? v : c === -1 ? "−" + v : num(c) + v);

export const model = {
  FAMILIES,
  defaults(family) { const o = {}; for (const s of FAMILIES[family].params) o[s.k] = s.v; return o; },
  evaluate: (family, p, x) => FAMILIES[family].f(p, x),
  setParam(family, p, k, v) { const spec = FAMILIES[family].params.find((s) => s.k === k); return { ...p, [k]: clampP(spec, v) }; },
  // two curves are the same if they agree at many sample points
  matches(f1, p1, f2, p2) {
    for (let x = -10; x <= 10; x += 0.5) {
      const a = model.evaluate(f1, p1, x), b = model.evaluate(f2, p2, x);
      if (!(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a)))) return false;
    }
    return true;
  },
  equation(family, p) {
    if (family === "linear") return p.m === 0 ? `y = ${num(p.b)}` : `y = ${coef(p.m, "x")}${sgnTerm(p.b)}`;
    if (family === "quadratic") {
      const inner = p.h === 0 ? "x²" : `(x ${p.h > 0 ? "−" : "+"} ${num(Math.abs(p.h))})²`;
      return p.a === 0 ? `y = ${num(p.k)}` : `y = ${coef(p.a, inner)}${sgnTerm(p.k)}`;
    }
    if (family === "sine") {
      const arg = `${coef(p.b, "x")}${sgnTerm(p.c)}`;
      return p.a === 0 ? `y = ${num(p.d)}` : `y = ${coef(p.a, `sin(${arg})`)}${sgnTerm(p.d)}`;
    }
    return p.a === 0 ? `y = ${num(p.k)}` : `y = ${coef(p.a, `·${num(p.b)}ˣ`).replace(/^·/, "").replace(/^−·/, "−")}${sgnTerm(p.k)}`;
  },
  features(family, p) {
    if (family === "linear") return { slope: p.m, yIntercept: p.b, xIntercept: p.m === 0 ? null : -p.b / p.m, rising: p.m > 0 };
    if (family === "quadratic") return { vertex: [p.h, p.k], opens: p.a > 0 ? "up" : p.a < 0 ? "down" : "flat", axis: p.h, yIntercept: p.a * p.h * p.h + p.k };
    if (family === "sine") return { amplitude: Math.abs(p.a), period: (2 * Math.PI) / p.b, midline: p.d, phaseShift: -p.c / p.b, max: p.d + Math.abs(p.a), min: p.d - Math.abs(p.a) };
    return { kind: p.a === 0 || p.b === 1 ? "constant" : (p.b > 1) === (p.a > 0) ? "increasing" : "decreasing", growth: p.b > 1 ? "growth" : p.b < 1 ? "decay" : "constant", asymptote: p.k, yIntercept: p.a + p.k };
  },
  // a random target on the slider grid that is not trivial (r = seeded rng)
  makeTarget(r, family) {
    const specs = FAMILIES[family].params;
    for (let t = 0; t < 50; t++) {
      const p = {};
      for (const s of specs) p[s.k] = round(s.min + s.step * r.int(0, Math.round((s.max - s.min) / s.step)), s.step);
      const bad = (family === "quadratic" && p.a === 0) || (family === "sine" && p.a === 0) || (family === "exponential" && (p.a === 0 || p.b === 1)) || model.matches(family, p, family, model.defaults(family))
        // keep the key features inside the visible window
        || (family === "linear" && Math.abs(p.b) > 6) || (family === "quadratic" && Math.abs(p.k) > 6)
        || (family === "sine" && Math.abs(p.d) + Math.abs(p.a) > 6.5) || (family === "exponential" && (Math.abs(p.k) > 5 || Math.abs(p.a + p.k) > 6.5));
      if (!bad) return { family, p };
    }
    return { family, p: { ...model.defaults(family), [specs[specs.length - 1].k]: specs[specs.length - 1].v + specs[specs.length - 1].step * 2 } };
  },
  initial: () => ({ family: "linear", p: model.defaults("linear"), target: null }),
  describe(s) {
    return { family: s.family, p: { ...s.p }, target: s.target ? { family: s.target.family, p: { ...s.target.p } } : null,
      matched: !!s.target && model.matches(s.family, s.p, s.target.family, s.target.p), equation: model.equation(s.family, s.p), features: model.features(s.family, s.p) };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "graph-explorer";
const XMIN = -10, XMAX = 10, YMIN = -7, YMAX = 7, W = 600, H = 420;
const sx = (x) => ((x - XMIN) / (XMAX - XMIN)) * W, sy = (y) => H - ((y - YMIN) / (YMAX - YMIN)) * H;
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
@media(min-width:900px){.sim-${ID}-wrap{grid-template-columns:minmax(0,3fr) minmax(260px,2fr);align-items:start}}
.sim-${ID}-tabs,.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-tabs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block}
.sim-${ID}-svg text{fill:var(--muted);font:600 18px system-ui,sans-serif}
.sim-${ID}-side{display:grid;gap:10px}
.sim-${ID}-eq{font:700 1.3em system-ui,sans-serif;color:#ec4899;background:var(--panel-2);border-radius:12px;padding:10px;text-align:center;overflow-wrap:anywhere}
.sim-${ID}-slider{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-slider label{font-weight:600}
.sim-${ID}-slider output{font-variant-numeric:tabular-nums;font-weight:700;color:var(--accent)}
.sim-${ID}-slider .sim-${ID}-sl{grid-column:1/-1;display:flex;gap:6px;align-items:center}
.sim-${ID}-sl input{flex:1;min-width:0;accent-color:var(--accent)}
.sim-${ID}-sl button{min-width:40px;background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read .ok{color:#10b981;font-weight:700}
.sim-${ID}-key{display:flex;flex-wrap:wrap;gap:12px;font-size:.9em;color:var(--muted)}
.sim-${ID}-key i{display:inline-block;width:22px;height:4px;vertical-align:middle;margin-right:4px;border-radius:2px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const rnd = { int: (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)) };
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };

  const famKeys = Object.keys(FAMILIES);
  const tabBtns = famKeys.map((f) => h("button", { class: "btn sm", type: "button", onclick: () => { s.family = f; s.p = model.defaults(f); if (s.target && s.target.family !== f) s.target = null; build(); changed(); } }, FAMILIES[f].name));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Graph" });
  const eq = h("div", { class: `sim-${ID}-eq`, "aria-live": "polite" });
  const sliders = h("div", { class: `sim-${ID}-side` });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const btnTarget = h("button", { class: "btn sm primary", type: "button", onclick: () => { s.target = model.makeTarget(rnd, s.family); changed(); } }, "New matching target");
  const btnClear = h("button", { class: "btn sm", type: "button", onclick: () => { s.target = null; changed(); } }, "Hide target");
  const btnReset = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(); build(); changed(); } }, "Reset");
  const key = h("div", { class: `sim-${ID}-key` }, h("span", {}, h("i", { style: "background:#ec4899" }), "your graph"),
    h("span", {}, h("i", { style: "background:var(--muted);opacity:.6" }), "parent graph"), h("span", {}, h("i", { style: "background:#0ea5e9" }), "target"));
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-side` }, h("div", { class: `sim-${ID}-tabs`, role: "group", "aria-label": "Function family" }, tabBtns), svg, key),
    h("div", { class: `sim-${ID}-side` }, eq, sliders, h("div", { class: `sim-${ID}-row` }, btnTarget, btnClear, btnReset), read)));

  let outs = {}, ranges = {};
  function build() {
    sliders.replaceChildren(); outs = {}; ranges = {};
    for (const spec of FAMILIES[s.family].params) {
      const idf = `sim-${ID}-${spec.k}-${Math.random().toString(36).slice(2, 7)}`;
      const out = h("output", { for: idf });
      const rg = h("input", { type: "range", id: idf, min: spec.min, max: spec.max, step: spec.step, value: s.p[spec.k], "data-nav": "off",
        oninput: (e) => { s.p = model.setParam(s.family, s.p, spec.k, +e.target.value); changed(); } });
      const bump = (d) => () => { s.p = model.setParam(s.family, s.p, spec.k, s.p[spec.k] + d * spec.step); changed(); };
      outs[spec.k] = out; ranges[spec.k] = rg;
      sliders.append(h("div", { class: `sim-${ID}-slider` }, h("label", { for: idf }, spec.label), out,
        h("div", { class: `sim-${ID}-sl` }, h("button", { class: "btn sm", type: "button", "aria-label": spec.label + " down", onclick: bump(-1) }, "−"), rg,
          h("button", { class: "btn sm", type: "button", "aria-label": spec.label + " up", onclick: bump(1) }, "+"))));
    }
  }
  function path(family, p) {
    let d = "", pen = false;
    for (let i = 0; i <= 400; i++) {
      const x = XMIN + ((XMAX - XMIN) * i) / 400, y = model.evaluate(family, p, x);
      if (!Number.isFinite(y) || Math.abs(y) > 60) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${sx(x).toFixed(1)} ${sy(y).toFixed(1)} `; pen = true;
    }
    return d || "M0 0";
  }
  function draw() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(famKeys[i] === s.family)));
    svg.replaceChildren(h("svg:defs", {}, h("svg:clipPath", { id: `sim-${ID}-clip` }, h("svg:rect", { x: 0, y: 0, width: W, height: H }))));
    const g = h("svg:g", { "clip-path": `url(#sim-${ID}-clip)` });
    for (let x = XMIN; x <= XMAX; x++) g.append(h("svg:line", { x1: sx(x), y1: 0, x2: sx(x), y2: H, stroke: "var(--line)", "stroke-width": x % 5 ? 1 : 2 }));
    for (let y = YMIN; y <= YMAX; y++) g.append(h("svg:line", { x1: 0, y1: sy(y), x2: W, y2: sy(y), stroke: "var(--line)", "stroke-width": y % 5 ? 1 : 2 }));
    g.append(h("svg:line", { x1: 0, y1: sy(0), x2: W, y2: sy(0), stroke: "var(--muted)", "stroke-width": 2 }), h("svg:line", { x1: sx(0), y1: 0, x2: sx(0), y2: H, stroke: "var(--muted)", "stroke-width": 2 }));
    for (const x of [-10, -5, 5, 10]) g.append(h("svg:text", { x: sx(x) + (x === 10 ? -24 : 3), y: sy(0) + 20 }, String(x)));
    for (const y of [-5, 5]) g.append(h("svg:text", { x: sx(0) + 5, y: sy(y) + 6 }, String(y)));
    g.append(h("svg:path", { d: path(s.family, model.defaults(s.family)), fill: "none", stroke: "var(--muted)", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: 0.6 }));
    if (s.target) g.append(h("svg:path", { d: path(s.target.family, s.target.p), fill: "none", stroke: "#0ea5e9", "stroke-width": 9, opacity: 0.45, "stroke-linecap": "round" }));
    g.append(h("svg:path", { d: path(s.family, s.p), fill: "none", stroke: "#ec4899", "stroke-width": 4, "stroke-linejoin": "round" }));
    const d = model.describe(s), f = d.features;
    if (s.family === "quadratic" && s.p.a !== 0) g.append(h("svg:circle", { cx: sx(s.p.h), cy: sy(s.p.k), r: 7, fill: "#f59e0b" }));
    if (s.family === "linear") g.append(h("svg:circle", { cx: sx(0), cy: sy(s.p.b), r: 7, fill: "#f59e0b" }));
    if (s.family === "exponential") g.append(h("svg:line", { x1: 0, y1: sy(s.p.k), x2: W, y2: sy(s.p.k), stroke: "#f59e0b", "stroke-width": 2, "stroke-dasharray": "10 6" }));
    if (s.family === "sine") g.append(h("svg:line", { x1: 0, y1: sy(s.p.d), x2: W, y2: sy(s.p.d), stroke: "#f59e0b", "stroke-width": 2, "stroke-dasharray": "10 6" }));
    svg.append(g);
    for (const spec of FAMILIES[s.family].params) { outs[spec.k].textContent = num(s.p[spec.k]); if (+ranges[spec.k].value !== s.p[spec.k]) ranges[spec.k].value = s.p[spec.k]; }
    eq.textContent = d.equation;
    const lines = [];
    if (s.family === "linear") lines.push(`Slope ${num(f.slope)}: for every 1 step right the line goes ${f.slope >= 0 ? "up" : "down"} ${num(Math.abs(f.slope))}.`, `Crosses the y-axis at (0, ${num(f.yIntercept)}).`, f.xIntercept == null ? "A flat line: it never crosses the x-axis unless b = 0." : `Crosses the x-axis at x = ${num(f.xIntercept)}.`);
    if (s.family === "quadratic") lines.push(`Vertex (${num(f.vertex[0])}, ${num(f.vertex[1])}), opens ${f.opens}.`, `Axis of symmetry x = ${num(f.axis)}.`, `|a| ${Math.abs(s.p.a) > 1 ? "> 1 makes it narrower" : Math.abs(s.p.a) < 1 ? "< 1 makes it wider" : "= 1: same width as y = x²"}.`);
    if (s.family === "sine") lines.push(`Amplitude ${num(f.amplitude)}, midline y = ${num(f.midline)}.`, `Period 2π ÷ ${num(s.p.b)} ≈ ${num(f.period)}.`, `Highest y = ${num(f.max)}, lowest y = ${num(f.min)}.`);
    if (s.family === "exponential") lines.push(`Base ${num(s.p.b)}: ${f.growth === "growth" ? "exponential growth (multiplies by more than 1 each step)" : f.growth === "decay" ? "exponential decay (multiplies by less than 1 each step)" : "base 1 never changes"}.`, `Horizontal asymptote y = ${num(f.asymptote)}.`, `Crosses the y-axis at (0, ${num(f.yIntercept)}).`);
    read.replaceChildren(...lines.map((t) => h("div", {}, t)),
      s.target ? h("div", { class: d.matched ? "ok" : "" }, d.matched ? "Target matched! Your graph lies right on the blue curve." : "Move the sliders until your pink graph covers the blue target.") : "");
  }
  build(); draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
const t = (n) => String(+(+n).toFixed(3));
const tsg = (v) => (v === 0 ? "" : v > 0 ? ` + ${t(v)}` : ` - ${t(-v)}`);
const tco = (c, v) => (c === 1 ? v : c === -1 ? "-" + v : t(c) + v);
function quiz(r) {
  const out = [];
  {
    const m = r.nz(-5, 5), b = r.int(-9, 9), x = r.nz(-5, 5), y = m * x + b;
    out.push({ q: `For $y = ${tco(m, "x")}${tsg(b)}$, what is $y$ when $x = ${x}$?`, a: { kind: "num", value: y }, prompt: "y =",
      hints: ["Replace $x$ with the number and work it out.", `Work out $${m} \\times (${x})$ first.`],
      steps: [`$y = ${m} \\times (${x})${tsg(b)}$`, `$y = ${m * x}${tsg(b)} = ${y}$`], data: { m, b, x } });
  }
  {
    const a = r.pick([-3, -2, -1, 1, 2, 3]), hh = r.int(-6, 6), k = r.int(-8, 8);
    const inner = hh === 0 ? "x^2" : `(x ${hh > 0 ? "-" : "+"} ${Math.abs(hh)})^2`;
    out.push({ q: `What is the vertex of $y = ${tco(a, inner)}${tsg(k)}$?`, a: { kind: "tuple", items: [{ kind: "num", value: hh }, { kind: "num", value: k }] }, keypad: "point",
      hints: ["In $y = a(x - h)^2 + k$ the vertex is $(h, k)$.", `Careful with the sign inside the brackets: $x ${hh >= 0 ? "-" : "+"} ${Math.abs(hh)}$ means $h = ${hh}$.`],
      steps: [`Match the form $a(x - h)^2 + k$: $h = ${hh}$, $k = ${k}$.`, `The vertex is $(${hh}, ${k})$.`], data: { a, h: hh, k } });
  }
  {
    const a = r.pick([-4, -3, -2, -0.5, 0.5, 2, 3, 4, 5]), b = r.pick([1, 2, 3]), d = r.int(-5, 5);
    out.push({ q: `What is the amplitude of $y = ${tco(a, `\\sin(${tco(b, "x")})`)}${tsg(d)}$?`, a: { kind: "num", value: Math.abs(a) },
      hints: ["The amplitude is how far the wave rises above its midline.", "It is the size of the number in front of sin (always positive)."],
      steps: [`The number in front of sin is $${t(a)}$.`, `Amplitude $= |${t(a)}| = ${t(Math.abs(a))}$.`], data: { a, b, d } });
  }
  {
    const a = r.int(1, 5), b = r.pick([0.25, 0.5, 0.8, 1.5, 2, 3]), k = r.int(-3, 3);
    const right = b > 1 ? "Exponential growth" : "Exponential decay";
    out.push(mc(r, `Is $y = ${a === 1 ? "" : a + " \\cdot "}${t(b)}^{x}${tsg(k)}$ exponential growth or decay?`, right, ["Exponential growth", "Exponential decay", "A straight line", "Neither: it stays constant"],
      ["Look at the base, the number being raised to the power $x$.", "A base bigger than 1 grows; a base between 0 and 1 shrinks."],
      [`The base is $${t(b)}$, which is ${b > 1 ? "greater than 1" : "between 0 and 1"}.`, `So it is ${right.toLowerCase()}.`], { a, b, k }));
  }
  {
    const m = r.nz(-4, 4), b1 = r.int(-6, 6); let b2 = r.int(-6, 6); if (b2 === b1) b2 = b1 + 3;
    const dlt = b2 - b1, right = `It moves ${dlt > 0 ? "up" : "down"} ${Math.abs(dlt)} units`;
    out.push(mc(r, `The line $y = ${tco(m, "x")}${tsg(b1)}$ changes to $y = ${tco(m, "x")}${tsg(b2)}$. What happens to the graph?`, right,
      [`It moves ${dlt > 0 ? "down" : "up"} ${Math.abs(dlt)} units`, "It gets steeper", `It moves ${dlt > 0 ? "right" : "left"} ${Math.abs(dlt)} units`, "It flips upside down"],
      ["Only the number added on the end changed. The slope stayed the same.", "Changing $b$ slides the line along the y-axis."],
      [`The y-intercept goes from $${b1}$ to $${b2}$, a change of $${dlt}$.`, `${right}, keeping the same slope.`], { m, b1, b2 }));
  }
  return out;
}

export default {
  id: ID, title: "Graph explorer", area: "math", category: "algebra",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "📈",
  desc: "Drag sliders to reshape lines, parabolas, sine waves and exponentials, and match target curves.",
  lesson: `# One family, many graphs
Each button picks a **family** of functions. Every graph in a family has the same basic shape; the **parameters** (the letters you control with the sliders) stretch, flip and slide it. The dashed grey curve is the **parent graph**, the simplest member of the family.

# What each slider does
- **Lines** $y = mx + b$: $m$ is the slope (steepness, and uphill or downhill); $b$ is where the line meets the y-axis.
- **Parabolas** $y = a(x - h)^2 + k$: the vertex sits at $(h, k)$. A negative $a$ flips it upside down; a bigger $|a|$ makes it narrower.
- **Sine waves** $y = a\\sin(bx + c) + d$: $|a|$ is the amplitude, $b$ squeezes the waves together (period $2\\pi \\div b$), $c$ slides the wave sideways and $d$ moves the midline.
- **Exponentials** $y = a \\cdot b^{x} + k$: a base $b$ above 1 means growth, between 0 and 1 means decay; the curve hugs the line $y = k$ (the asymptote).

# Match it
Press **New matching target** for a mystery blue curve. Read its key points (intercepts, vertex, midline) and set the sliders to land exactly on it.`,
  mount,
  challenges: [
    { text: "Make the line with slope $2$ that crosses the y-axis at $-3$.", check: (s) => s.family === "linear" && s.p.m === 2 && s.p.b === -3, hint: "Set m to 2 and b to −3." },
    { text: "Make a parabola that **opens downward** with its vertex at $(2, 3)$.", check: (s) => s.family === "quadratic" && s.p.a < 0 && s.p.h === 2 && s.p.k === 3, hint: "Choose Parabola, make a negative, h = 2 and k = 3." },
    { text: "Make a sine wave with **amplitude 3** and **midline** $y = 1$.", check: (s) => s.family === "sine" && Math.abs(s.p.a) === 3 && s.p.d === 1, hint: "The amplitude is |a| and the midline is d." },
    { text: "Show **exponential decay** that starts above the asymptote.", check: (s) => s.family === "exponential" && s.p.a > 0 && s.p.b < 1, hint: "Keep a positive and make the base b less than 1." },
    { text: "Press **New matching target** and match the blue curve exactly.", check: (s) => !!s.target && s.matched === true, hint: "Read where the target crosses the y-axis or where its vertex or midline is, then set those sliders first." },
  ],
  quiz,
};
