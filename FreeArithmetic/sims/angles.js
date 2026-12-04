// FreeArithmetic simulation: Angles (protractor & angle maker, angle pairs, triangle angle sum).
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
const mod = (x, m) => ((x % m) + m) % m;
const r1 = (x) => Math.round(x * 10) / 10;
export const model = {
  classify(d) {
    if (d === 0) return "zero";
    if (d < 90) return "acute";
    if (d === 90) return "right";
    if (d < 180) return "obtuse";
    if (d === 180) return "straight";
    if (d < 360) return "reflex";
    return "full turn";
  },
  complement: (d) => 90 - d,
  supplement: (d) => 180 - d,
  third: (a, b) => 180 - a - b,
  // direction of a vector in degrees counter-clockwise from the positive x-axis, 0..360
  direction: (x, y) => mod(Math.atan2(y, x) * 180 / Math.PI, 360),
  // counter-clockwise angle from ray direction a to ray direction b
  ccw: (a, b) => mod(b - a, 360),
  // interior angles of triangle with vertices A, B, C (degrees)
  triangleAngles(A, B, C) {
    const ang = (P, Q, R) => { const v1 = [Q[0] - P[0], Q[1] - P[1]], v2 = [R[0] - P[0], R[1] - P[1]];
      return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2))))) * 180 / Math.PI; };
    return [ang(A, B, C), ang(B, C, A), ang(C, A, B)];
  },
  describe(s) {
    const tri = model.triangleAngles(...s.tri).map(r1);
    return { mode: s.mode, deg: s.deg, type: model.classify(s.deg), pair: s.pair,
      partner: s.pair === "comp" ? (s.deg <= 90 ? model.complement(s.deg) : null) : (s.deg <= 180 ? model.supplement(s.deg) : null),
      tri, triSum: r1(tri[0] + tri[1] + tri[2]), triPts: s.tri.map((p) => p.slice()) };
  },
  initial: () => ({ mode: "maker", deg: 40, pair: "comp", tri: [[1, 1], [9, 1], [3, 6]] }),
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "angles";
const TYPE_COL = { zero: "#64748b", acute: "#10b981", right: "#3b82f6", obtuse: "#f59e0b", straight: "#8b5cf6", reflex: "#ec4899", "full turn": "#ef4444" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-tabs button[aria-pressed="true"],.sim-${ID}-pairs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:none;user-select:none}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-svg .big{font:800 26px system-ui,sans-serif}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.7}
.sim-${ID}-read strong{color:var(--accent)}
.sim-${ID}-range{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.sim-${ID}-range input{flex:1 1 100%;order:-1;min-height:32px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  let selV = 2;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const setDeg = (d) => { s.deg = Math.max(0, Math.min(360, Math.round(d))); changed(); };
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || label, onclick: fn }, label);

  const modes = [["maker", "Angle maker"], ["pairs", "Angle pairs"], ["triangle", "Triangle sum"]];
  const tabBtns = modes.map(([m, l]) => B(l, () => { s.mode = m; if (m === "pairs") s.deg = Math.min(s.deg, s.pair === "comp" ? 90 : 180); changed(); }));
  const pairBtns = [["comp", "Complementary (90°)"], ["supp", "Supplementary (180°)"]].map(([p, l]) => B(l, () => { s.pair = p; s.deg = Math.min(s.deg, p === "comp" ? 90 : 180); changed(); }));
  const range = h("input", { type: "range", min: "0", max: "360", step: "1", "aria-label": "Angle in degrees" });
  range.addEventListener("input", () => setDeg(+range.value));
  const degCtl = h("div", { class: `sim-${ID}-range` }, B("−10°", () => setDeg(s.deg - 10), "Minus ten degrees"), B("−1°", () => setDeg(s.deg - 1), "Minus one degree"), range,
    B("+1°", () => setDeg(s.deg + 1), "Plus one degree"), B("+10°", () => setDeg(s.deg + 10), "Plus ten degrees"));
  const triMove = (dx, dy) => { const p = s.tri[selV]; const nx = Math.max(0, Math.min(10, p[0] + dx)), ny = Math.max(0, Math.min(7, p[1] + dy)); s.tri[selV] = [nx, ny]; if (model.triangleAngles(...s.tri).some((a) => !Number.isFinite(a))) s.tri[selV] = p; changed(); };
  const triCtl = h("div", { class: `sim-${ID}-row` }, B("Next corner", () => { selV = (selV + 1) % 3; draw(); }), B("←", () => triMove(-1, 0), "Move corner left"), B("→", () => triMove(1, 0), "Move corner right"),
    B("↑", () => triMove(0, 1), "Move corner up"), B("↓", () => triMove(0, -1), "Move corner down"));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 380", role: "img" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = B("Reset", () => { s = model.initial(); selV = 2; changed(); });
  const pairRow = h("div", { class: `sim-${ID}-row sim-${ID}-pairs` }, pairBtns);
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row sim-${ID}-tabs` }, tabBtns, reset), pairRow, degCtl, triCtl, svg, read));

  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  const V = [300, 300], R = 230; // vertex & protractor radius
  const TS = 52, TO = [40, 350]; // triangle grid: unit px, origin (y up)
  const tpx = ([x, y]) => [TO[0] + x * TS, TO[1] - y * TS];
  let drag = false, lastRaw = null;
  svg.addEventListener("pointerdown", (e) => {
    const p = toSvg(e); if (!p) return;
    if (s.mode === "triangle") {
      const q = [Math.round((p.x - TO[0]) / TS), Math.round((TO[1] - p.y) / TS)];
      let best = 0, bd = 1e9; s.tri.forEach((v, i) => { const [X, Y] = tpx(v); const d = Math.hypot(X - p.x, Y - p.y); if (d < bd) { bd = d; best = i; } });
      selV = best; drag = true; moveTri(q);
    } else { drag = true; lastRaw = null; aimAt(p); }
    try { svg.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = toSvg(e); if (!p) return;
    if (s.mode === "triangle") moveTri([Math.round((p.x - TO[0]) / TS), Math.round((TO[1] - p.y) / TS)]);
    else aimAt(p);
  });
  const up = () => { if (drag) { drag = false; changed(); } };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  function aimAt(p) {
    let d = Math.round(model.direction(p.x - V[0], V[1] - p.y));
    // keep 360 reachable: when dragging past 0 from just below 360, stay at 360
    if (lastRaw != null && lastRaw > 300 && d < 60) d = 360;
    if (s.mode === "pairs") d = Math.min(d, s.pair === "comp" ? 90 : 180);
    lastRaw = d; s.deg = d; draw();
  }
  function moveTri(q) {
    q = [Math.max(0, Math.min(10, q[0])), Math.max(0, Math.min(7, q[1]))];
    const old = s.tri[selV]; s.tri[selV] = q;
    const a = model.triangleAngles(...s.tri);
    if (a.some((x) => !Number.isFinite(x) || x < 0.5)) s.tri[selV] = old;
    draw();
  }

  const P = (deg, r, c = V) => [c[0] + r * Math.cos(deg * Math.PI / 180), c[1] - r * Math.sin(deg * Math.PI / 180)];
  const arc = (a0, a1, r, c = V) => { const [x0, y0] = P(a0, r, c), [x1, y1] = P(a1, r, c); const sweep = a1 - a0;
    if (sweep >= 359.999) return `M ${c[0] + r} ${c[1]} a ${r} ${r} 0 1 0 ${-2 * r} 0 a ${r} ${r} 0 1 0 ${2 * r} 0`;
    return `M ${c[0]} ${c[1]} L ${x0} ${y0} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${x1} ${y1} Z`; };

  function protractor() {
    const g = h("svg:g", {});
    g.append(h("svg:path", { d: `M ${V[0] - R} ${V[1]} A ${R} ${R} 0 0 1 ${V[0] + R} ${V[1]} Z`, fill: "rgba(148,163,184,.12)", stroke: "var(--muted)", "stroke-width": 2 }));
    for (let a = 0; a <= 180; a += 5) {
      const big = a % 10 === 0, [x0, y0] = P(a, R - (big ? 18 : 10)), [x1, y1] = P(a, R);
      g.append(h("svg:line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: "var(--muted)", "stroke-width": big ? 2 : 1 }));
      if (a % 30 === 0) { const [tx, ty] = P(a, R - 38); g.append(h("svg:text", { x: tx, y: ty + 6, "text-anchor": "middle", style: "font-size:16px" }, String(a))); }
    }
    return g;
  }
  function draw() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(modes[i][0] === s.mode)));
    pairBtns.forEach((b, i) => b.setAttribute("aria-pressed", String((i ? "supp" : "comp") === s.pair)));
    pairRow.hidden = s.mode !== "pairs"; degCtl.hidden = s.mode === "triangle"; triCtl.hidden = s.mode !== "triangle";
    range.max = s.mode === "pairs" ? (s.pair === "comp" ? "90" : "180") : "360"; range.value = String(s.deg);
    svg.replaceChildren();
    const d = model.describe(s);
    if (s.mode !== "triangle") {
      const col = TYPE_COL[d.type];
      svg.append(protractor());
      if (s.deg > 0) svg.append(h("svg:path", { d: arc(0, s.deg, 70), fill: col, opacity: 0.35, stroke: col, "stroke-width": 2 }));
      if (s.mode === "pairs" && d.partner != null && d.partner > 0) {
        const total = s.pair === "comp" ? 90 : 180;
        svg.append(h("svg:path", { d: arc(s.deg, total, 90), fill: "#8b5cf6", opacity: 0.3, stroke: "#8b5cf6", "stroke-width": 2 }));
        const [px2, py2] = P(total, R); svg.append(h("svg:line", { x1: V[0], y1: V[1], x2: px2, y2: py2, stroke: "#8b5cf6", "stroke-width": 4, "stroke-dasharray": "10 6" }));
        const [lx, ly] = P((s.deg + total) / 2, 125); svg.append(h("svg:text", { x: lx, y: ly, "text-anchor": "middle" }, `${d.partner}°`));
      }
      if (s.deg === 90) svg.append(h("svg:rect", { x: V[0], y: V[1] - 26, width: 26, height: 26, fill: "none", stroke: col, "stroke-width": 3 }));
      const [ex, ey] = P(s.deg, R + 4);
      svg.append(h("svg:line", { x1: V[0], y1: V[1], x2: V[0] + R + 30, y2: V[1], stroke: "var(--text)", "stroke-width": 5, "stroke-linecap": "round" }),
        h("svg:line", { x1: V[0], y1: V[1], x2: ex, y2: ey, stroke: col, "stroke-width": 5, "stroke-linecap": "round" }),
        h("svg:circle", { cx: ex, cy: ey, r: 14, fill: col, stroke: "var(--panel)", "stroke-width": 3, style: "cursor:grab" }),
        h("svg:circle", { cx: V[0], cy: V[1], r: 6, fill: "var(--text)" }));
      const [lx, ly] = P(Math.max(s.deg / 2, 8), 40);
      svg.append(h("svg:text", { x: lx + 4, y: ly + 6 }, `${s.deg}°`), h("svg:text", { x: 16, y: 36, class: "big", style: `fill:${col}` }, `${s.deg}° ${d.type}`));
      svg.setAttribute("aria-label", `A ${s.deg} degree ${d.type} angle on a protractor. Drag the coloured dot to turn the ray.`);
    } else {
      const pts = s.tri.map(tpx);
      for (let x = 0; x <= 10; x++) for (let y = 0; y <= 7; y++) { const [X, Y] = tpx([x, y]); svg.append(h("svg:circle", { cx: X, cy: Y, r: 2.5, fill: "var(--muted)" })); }
      const cols = ["#f59e0b", "#10b981", "#3b82f6"];
      // angle wedges at each corner
      pts.forEach((p, i) => {
        const a = pts[(i + 1) % 3], b = pts[(i + 2) % 3];
        const da = Math.atan2(p[1] - a[1], a[0] - p[0]) * 180 / Math.PI, db = Math.atan2(p[1] - b[1], b[0] - p[0]) * 180 / Math.PI;
        let a0 = da, sw = mod(db - da, 360); if (sw > 180) { a0 = db; sw = 360 - sw; }
        svg.append(h("svg:path", { d: arc(a0, a0 + sw, 34, p), fill: cols[i], opacity: 0.5 }));
      });
      svg.append(h("svg:polygon", { points: pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: "var(--text)", "stroke-width": 4, "stroke-linejoin": "round" }));
      pts.forEach((p, i) => { svg.append(h("svg:circle", { cx: p[0], cy: p[1], r: i === selV ? 14 : 10, fill: cols[i], stroke: i === selV ? "var(--text)" : "var(--panel)", "stroke-width": 3, style: "cursor:grab" }));
        svg.append(h("svg:text", { x: p[0] + 14, y: p[1] - 14 }, `${"ABC"[i]} ${d.tri[i]}°`)); });
      // the three angles laid side by side on a straight line
      const c = [470, 120]; let a0 = 0;
      svg.append(h("svg:text", { x: 380, y: 30 }, "Torn corners:"));
      d.tri.forEach((t, i) => { svg.append(h("svg:path", { d: arc(a0, a0 + t, 80, c), fill: cols[i], opacity: 0.75, stroke: "var(--panel)", "stroke-width": 1 })); a0 += t; });
      svg.append(h("svg:line", { x1: c[0] - 100, y1: c[1], x2: c[0] + 100, y2: c[1], stroke: "var(--text)", "stroke-width": 3 }));
      svg.append(h("svg:text", { x: 395, y: 150 }, `sum = ${d.triSum}°`));
      svg.setAttribute("aria-label", `Triangle with angles ${d.tri.join(", ")} degrees adding to ${d.triSum}.`);
    }
    const lines = [];
    if (s.mode === "maker") {
      lines.push(h("div", {}, "This angle is ", h("strong", {}, `${s.deg}°`), `, ${/^[aeiou]/.test(d.type) ? "an" : "a"} ${d.type} angle.`));
      lines.push(h("div", { class: "small muted" }, "acute < 90° · right = 90° · obtuse 90°–180° · straight = 180° · reflex 180°–360°"));
    } else if (s.mode === "pairs") {
      const total = s.pair === "comp" ? 90 : 180;
      lines.push(h("div", {}, `${s.pair === "comp" ? "Complementary" : "Supplementary"} angles add to ${total}°.`));
      lines.push(h("div", {}, h("strong", {}, `${s.deg}° + ${d.partner}° = ${total}°`), `: the partner of ${s.deg}° is ${d.partner}°.`));
    } else {
      lines.push(h("div", {}, `A ${d.tri[0]}° + B ${d.tri[1]}° + C ${d.tri[2]}° = `, h("strong", {}, `${d.triSum}°`)));
      lines.push(h("div", { class: "small muted" }, "Drag a corner (or use the buttons). The shape changes but the three angles always line up to make a straight angle."));
    }
    read.replaceChildren(...lines);
  }
  draw();
  return { destroy() { drag = false; root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const d = r.int(5, 85), c = model.complement(d);
    out.push({ q: `What is the **complement** of a $${d}^{\\circ}$ angle?`, a: { kind: "num", value: c, unit: "°" }, unit: "°",
      hints: ["Complementary angles add up to $90^{\\circ}$.", `Work out $90 - ${d}$.`], steps: [`$90^{\\circ} - ${d}^{\\circ} = ${c}^{\\circ}$`], data: { d } });
  }
  {
    const d = r.int(10, 170), sp = model.supplement(d);
    out.push({ q: `Two angles are **supplementary**. One is $${d}^{\\circ}$. What is the other?`, a: { kind: "num", value: sp, unit: "°" }, unit: "°",
      visual: { type: "lines", kind: "linear-pair", angles: { a: `${d}°`, b: "x" } },
      hints: ["Supplementary angles add up to $180^{\\circ}$, a straight line.", `Work out $180 - ${d}$.`], steps: [`$180^{\\circ} - ${d}^{\\circ} = ${sp}^{\\circ}$`], data: { d } });
  }
  {
    const a = r.int(20, 100), b = r.int(20, 150 - a), c = model.third(a, b);
    out.push({ q: `A triangle has angles of $${a}^{\\circ}$ and $${b}^{\\circ}$. What is the third angle?`, a: { kind: "num", value: c, unit: "°" }, unit: "°",
      visual: { type: "polygon", points: [[0, 0], [6, 0], [2, 4]], angles: [`${a}°`, `${b}°`, "?"] },
      hints: ["The angles in any triangle add up to $180^{\\circ}$.", `First add $${a} + ${b} = ${a + b}$.`],
      steps: [`$${a} + ${b} = ${a + b}$`, `$180 - ${a + b} = ${c}$`, `The third angle is $${c}^{\\circ}$.`], data: { a, b } });
  }
  {
    const d = r.pick([r.int(10, 80), 90, r.int(95, 175), 180, r.int(190, 350)]), t = model.classify(d);
    out.push(mc(r, `What type of angle measures $${d}^{\\circ}$?`, t, ["acute", "right", "obtuse", "straight", "reflex"].filter((x) => x !== t).sort(() => 0).slice(0, 3),
      ["Compare it with $90^{\\circ}$ (a square corner) and $180^{\\circ}$ (a straight line).", "Acute < 90 < obtuse < 180 < reflex."],
      [`$${d}^{\\circ}$ is ${t === "acute" ? "less than 90°" : t === "right" ? "exactly 90°" : t === "obtuse" ? "between 90° and 180°" : t === "straight" ? "exactly 180°" : "between 180° and 360°"}, so it is ${t}.`], { d }));
  }
  {
    const d = r.int(2, 17) * 10;
    out.push({ q: "Use the protractor. How many degrees is this angle?", a: { kind: "num", value: d, unit: "°" }, unit: "°", visual: { type: "angle", deg: d, protractor: true },
      hints: ["Put the centre of the protractor on the corner and line the 0 up with one ray.", "Read the scale where the other ray crosses it."],
      steps: [`The second ray crosses the scale at $${d}$, so the angle is $${d}^{\\circ}$.`], data: { d } });
  }
  return out;
}

export default {
  id: ID, title: "Angle maker", area: "math", category: "geometry",
  grades: ["4", "5", "6", "7", "8"], icon: "📐",
  desc: "Turn a ray on a protractor, name angle types, find complementary and supplementary partners and see why triangles add to 180°.",
  lesson: `# Measuring a turn
An **angle** measures how far one ray has turned from another, in **degrees**. A full turn is $360^{\\circ}$, a half turn (a straight line) is $180^{\\circ}$ and a quarter turn (a square corner) is $90^{\\circ}$.

Drag the coloured dot, use the slider or the ±1° / ±10° buttons, and watch the name change: **acute** (less than 90°), **right** (90°), **obtuse** (between 90° and 180°), **straight** (180°) and **reflex** (more than 180°).

# Partners
Two angles that add to $90^{\\circ}$ are **complementary**; two that add to $180^{\\circ}$ are **supplementary**. In **Angle pairs**, the purple angle is the partner that fills the rest of the corner or straight line.

# The triangle rule
Drag the corners of the triangle. The angles change, but if you could tear off the three corners and put them side by side they would always make a straight line: the angles of every triangle add to $180^{\\circ}$.`,
  mount,
  challenges: [
    { text: "Make an **obtuse** angle.", check: (s) => s.type === "obtuse", hint: "Turn the ray past the 90° mark but not all the way to 180°." },
    { text: "Make exactly a **right angle**.", check: (s) => s.deg === 90, hint: "A square corner: 90°. Use the ±1° buttons to land on it." },
    { text: "Make a **reflex** angle.", check: (s) => s.type === "reflex", hint: "Turn the ray past the straight line (180°) into the bottom half." },
    { text: "In **Angle pairs**, show the **complement of 35°**.", check: (s) => s.mode === "pairs" && s.pair === "comp" && s.deg === 35, hint: "Choose Complementary, then set the angle to 35°. The purple partner is the answer." },
    { text: "In **Triangle sum**, make a triangle with a **right angle**.", check: (s) => s.mode === "triangle" && s.tri.some((a) => Math.abs(a - 90) < 0.05), hint: "Put one corner straight above another so two sides meet at a square corner." },
  ],
  quiz,
};
