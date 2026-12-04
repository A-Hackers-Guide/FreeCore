// FreeArithmetic simulation: Transformation studio (translate, reflect, rotate, dilate on the coordinate plane).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng, randomSeed } from "../engine/rng.js";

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
   Every transformation is an affine map [a, b, c, d, e, f]:  x' = a·x + b·y + e,  y' = c·x + d·y + f.
   A list of operations composes into one map, which gives the coordinate rule text. */
const MINUS = "−";
const tidy = (v) => { const x = Math.round(v * 1e9) / 1e9; return x === 0 ? 0 : x; };
const num = (v) => { v = tidy(v); return v < 0 ? MINUS + String(-v) : String(v); };
const OPS = {
  T: (op) => [1, 0, 0, 1, op.dx, op.dy],
  Rx: () => [1, 0, 0, -1, 0, 0], // reflect across the x-axis
  Ry: () => [-1, 0, 0, 1, 0, 0], // reflect across the y-axis
  Ryx: () => [0, 1, 1, 0, 0, 0], // reflect across y = x
  R90: () => [0, -1, 1, 0, 0, 0], // rotate 90° counter-clockwise about the origin
  R180: () => [-1, 0, 0, -1, 0, 0],
  R270: () => [0, 1, -1, 0, 0, 0],
  D: (op) => [op.k, 0, 0, op.k, 0, 0], // dilate by k about the origin
};
const ID_MAP = [1, 0, 0, 1, 0, 0];
const SHAPES = {
  tri: { name: "triangle", pts: [[1, 1], [4, 1], [1, 3]] },
  quad: { name: "quadrilateral", pts: [[1, 1], [4, 1], [3, 3], [1, 4]] },
  flag: { name: "flag", pts: [[2, 1], [2, 5], [5, 4], [2, 3]] },
};
const LETTERS = ["A", "B", "C", "D", "E"];
export const model = {
  OPS: Object.keys(OPS),
  SHAPES,
  LETTERS,
  affine(op) { return OPS[op.t](op).map(tidy); },
  // apply `first`, then `then`
  compose(first, then) {
    const [a, b, c, d, e, f] = first, [A, B, C, D, E, F] = then;
    return [A * a + B * c, A * b + B * d, C * a + D * c, C * b + D * d, A * e + B * f + E, C * e + D * f + F].map(tidy);
  },
  composeAll: (ops) => ops.reduce((m, op) => model.compose(m, model.affine(op)), ID_MAP),
  applyMap: (m, [x, y]) => [tidy(m[0] * x + m[1] * y + m[4]), tidy(m[2] * x + m[3] * y + m[5])],
  applyOps: (ops, p) => model.applyMap(model.composeAll(ops), p),
  // "2x − y + 3"
  linear(cx, cy, k) {
    const terms = [];
    const coef = (c, v) => { c = tidy(c); if (!c) return; const a = Math.abs(c); terms.push([c < 0, (a === 1 ? "" : String(a)) + v]); };
    coef(cx, "x"); coef(cy, "y");
    k = tidy(k); if (k) terms.push([k < 0, String(Math.abs(k))]);
    if (!terms.length) return "0";
    return terms.map(([neg, t], i) => (i === 0 ? (neg ? MINUS : "") + t : (neg ? ` ${MINUS} ` : " + ") + t)).join("");
  },
  ruleText(m) { return `(x, y) → (${model.linear(m[0], m[1], m[4])}, ${model.linear(m[2], m[3], m[5])})`; },
  opRule: (op) => model.ruleText(model.affine(op)),
  opText(op) {
    switch (op.t) {
      case "T": return `translate by (${num(op.dx)}, ${num(op.dy)})`;
      case "Rx": return "reflect across the x-axis";
      case "Ry": return "reflect across the y-axis";
      case "Ryx": return "reflect across the line y = x";
      case "R90": return "rotate 90° counter-clockwise about the origin";
      case "R180": return "rotate 180° about the origin";
      case "R270": return "rotate 270° counter-clockwise (90° clockwise) about the origin";
      case "D": return `dilate by scale factor ${num(op.k)} about the origin`;
    }
    return "";
  },
  pointText: ([x, y]) => `(${num(x)}, ${num(y)})`,
  num,
  samePts: (p, q) => p.length === q.length && p.every((pt, i) => tidy(pt[0] - q[i][0]) === 0 && tidy(pt[1] - q[i][1]) === 0),
  // mystery targets: op lists that keep every shape inside the −10..10 grid
  TARGETS: [[{ t: "R90" }], [{ t: "Ry" }], [{ t: "Rx" }], [{ t: "T", dx: -6, dy: 2 }], [{ t: "R180" }], [{ t: "Ryx" }], [{ t: "D", k: 2 }],
    [{ t: "Ry" }, { t: "T", dx: 0, dy: -5 }], [{ t: "R270" }, { t: "T", dx: 2, dy: 0 }], [{ t: "Rx" }, { t: "T", dx: -3, dy: 0 }]],
  targetPts: (shape, i) => SHAPES[shape].pts.map((p) => model.applyOps(model.TARGETS[i], p)),
  initial: () => ({ shape: "tri", ops: [], target: null, matched: 0, last: null }),
  image: (S) => SHAPES[S.shape].pts.map((p) => model.applyOps(S.ops, p)),
  // add an operation (consecutive translations merge into one); a match with the mystery target scores
  apply(S, op) {
    const ops = S.ops.slice(), prev = ops[ops.length - 1];
    if (op.t === "T" && prev && prev.t === "T") {
      const m = { t: "T", dx: tidy(prev.dx + op.dx), dy: tidy(prev.dy + op.dy) };
      ops.pop(); if (m.dx || m.dy) ops.push(m);
    } else if (!(op.t === "T" && !op.dx && !op.dy) && !(op.t === "D" && op.k === 1)) ops.push({ ...op });
    const next = { ...S, ops, last: null };
    if (S.target != null && model.samePts(model.image(next), model.targetPts(S.shape, S.target))) return { ...next, target: null, matched: S.matched + 1, last: "match" };
    return next;
  },
  undo: (S) => ({ ...S, ops: S.ops.slice(0, -1), last: null }),
  clear: (S) => ({ ...S, ops: [], last: null }),
  setShape: (S, shape) => (SHAPES[shape] ? { ...S, shape, ops: [], target: null, last: null } : S),
  newTarget(S, r) {
    let i = r.int(0, model.TARGETS.length - 1);
    if (i === S.target) i = (i + 1) % model.TARGETS.length;
    return { ...S, ops: [], target: i, last: null };
  },
  snapshot(S) {
    const m = model.composeAll(S.ops), img = model.image(S);
    return { shape: S.shape, ops: S.ops.map((o) => ({ ...o })), kinds: S.ops.map((o) => o.t), nOps: S.ops.length, pre: SHAPES[S.shape].pts.map((p) => p.slice()), img,
      imgA: img[0], map: m, rule: model.ruleText(m), onlyTranslations: S.ops.length > 0 && S.ops.every((o) => o.t === "T"),
      target: S.target, targetPts: S.target == null ? null : model.targetPts(S.shape, S.target), matched: S.matched, last: S.last };
  },
  initialState: () => model.initial(),
};

/* ---------- view ---------- */
const ID = "transformations";
const COL_PRE = "#3b82f6", COL_IMG = "#f59e0b", COL_T = "#ef4444";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.sim-${ID}-stage{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));align-items:start}
.sim-${ID}-svg{width:100%;max-width:560px;justify-self:center;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block}
.sim-${ID}-svg text{fill:var(--text);font:700 15px system-ui,sans-serif}
.sim-${ID}-svg .m{fill:var(--muted);font-weight:500;font-size:12px}
.sim-${ID}-side{display:grid;gap:8px}
.sim-${ID}-grp{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-grp > b{flex:1 0 100%}
.sim-${ID}-grp button{background:var(--panel);border:1px solid var(--line);white-space:normal}
.sim-${ID}-grp label{display:flex;gap:4px;align-items:center}
.sim-${ID}-grp input[type=number]{width:4.5em}
.sim-${ID}-rule{font:700 1.25em system-ui,sans-serif;text-align:center;color:${COL_IMG};overflow-wrap:anywhere}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6;overflow-x:auto}
.sim-${ID}-read table{border-collapse:collapse;margin-top:4px}
.sim-${ID}-read td,.sim-${ID}-read th{padding:2px 10px;border-bottom:1px solid var(--line);text-align:left;font-variant-numeric:tabular-nums}
.sim-${ID}-read ol{margin:4px 0;padding-left:1.4em}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const rnd = makeRng(randomSeed());
  let S = model.initialState();
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const set = (next, msg) => { S = next; draw(); if (msg) announce(typeof msg === "function" ? msg() : msg); ctx.onChange && ctx.onChange(); };
  const doOp = (op) => set(model.apply(S, op), () => {
    const d = model.snapshot(S);
    return `${model.opText(op)}. Rule ${d.rule.replace("→", "maps to")}. A prime is at ${model.pointText(d.imgA)}.` + (S.last === "match" ? " You matched the mystery target!" : "");
  });
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || null, onclick: fn }, label);
  const numIn = (label, v) => h("input", { type: "number", class: "input", min: -10, max: 10, step: 1, value: v, "aria-label": label });
  const dxIn = numIn("Translate dx (horizontal)", 3), dyIn = numIn("Translate dy (vertical)", -2);
  const intOf = (el) => { const v = Math.round(+el.value); return Number.isFinite(v) ? Math.max(-20, Math.min(20, v)) : 0; };
  const kSel = h("select", { class: "input", "aria-label": "Scale factor k" }, ...[["2", "2"], ["3", "3"], ["0.5", "½"], ["-1", "−1"]].map(([v, t]) => h("option", { value: v }, `k = ${t}`)));
  const shapeSel = h("select", { class: "input", "aria-label": "Pre-image shape", onchange: (e) => set(model.setShape(S, e.target.value), () => `New ${SHAPES[S.shape].name}.`) },
    ...Object.entries(SHAPES).map(([k, v]) => h("option", { value: k }, v.name)));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 440 440", role: "img", tabindex: 0, "aria-label": "Coordinate grid", "data-nav": "off" });
  const rule = h("div", { class: `sim-${ID}-rule` });
  const read = h("div", { class: `sim-${ID}-read` });
  const tgt = h("div", { class: "small" });

  const side = h("div", { class: `sim-${ID}-side` },
    h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Translate"), h("label", {}, "dx", dxIn), h("label", {}, "dy", dyIn), B("Translate", () => doOp({ t: "T", dx: intOf(dxIn), dy: intOf(dyIn) }))),
    h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Reflect across"), B("x-axis", () => doOp({ t: "Rx" }), "Reflect across the x-axis"), B("y-axis", () => doOp({ t: "Ry" }), "Reflect across the y-axis"), B("line y = x", () => doOp({ t: "Ryx" }), "Reflect across the line y equals x")),
    h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Rotate about the origin (counter-clockwise)"), B("90°", () => doOp({ t: "R90" }), "Rotate 90 degrees"), B("180°", () => doOp({ t: "R180" }), "Rotate 180 degrees"), B("270°", () => doOp({ t: "R270" }), "Rotate 270 degrees")),
    h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Dilate about the origin"), kSel, B("Dilate", () => doOp({ t: "D", k: +kSel.value }))),
    h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Studio"), shapeSel, B("Undo", () => set(model.undo(S), "Last step undone.")), B("Clear steps", () => set(model.clear(S), "All steps cleared."))),
    h("div", { class: `sim-${ID}-grp` }, h("b", { style: `color:${COL_T}` }, "Mystery target"), tgt,
      B("New target", () => set(model.newTarget(S, rnd), "A dashed red mystery image appeared. Transform your shape onto it, matching the letters.")),
      B("Show the steps", () => { if (S.target == null) { announce("No target yet."); return; } announce("One way: " + model.TARGETS[S.target].map(model.opText).join(", then ") + "."); })));
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-stage` }, h("div", { style: "display:grid;gap:8px" }, svg, rule,
    h("p", { class: "small muted" }, "Focus the grid and use the arrow keys to translate one unit at a time.")), side), read, live));

  svg.addEventListener("keydown", (e) => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!m) return;
    e.preventDefault(); doOp({ t: "T", dx: m[0], dy: m[1] });
  });

  const C = 220, U = 20, P = ([x, y]) => [C + x * U, C - y * U];
  function poly(pts, attrs) { return h("svg:polygon", { points: pts.map((p) => P(p).join(",")).join(" "), ...attrs }); }
  function labels(pts, prime, col) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return pts.map((p, i) => {
      const [sx, sy] = P(p), dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
      return [h("svg:circle", { cx: sx, cy: sy, r: 4, fill: col }), h("svg:text", { x: sx + (dx / len) * 14, y: sy - (dy / len) * 14 + 5, "text-anchor": "middle", style: `fill:${col}` }, LETTERS[i] + prime)];
    });
  }
  function draw() {
    const d = model.snapshot(S);
    shapeSel.value = S.shape;
    svg.replaceChildren();
    for (let i = -10; i <= 10; i++) {
      const [x] = P([i, 0]), [, y] = P([0, i]);
      svg.append(h("svg:line", { x1: x, y1: 20, x2: x, y2: 420, stroke: "var(--line)", "stroke-width": i % 5 === 0 ? 1.4 : 0.7 }),
        h("svg:line", { x1: 20, y1: y, x2: 420, y2: y, stroke: "var(--line)", "stroke-width": i % 5 === 0 ? 1.4 : 0.7 }));
      if (i && i % 2 === 0) svg.append(h("svg:text", { class: "m", x, y: C + 15, "text-anchor": "middle" }, num(i)), h("svg:text", { class: "m", x: C - 6, y: y + 4, "text-anchor": "end" }, num(i)));
    }
    svg.append(h("svg:line", { x1: 20, y1: 420, x2: 420, y2: 20, stroke: "var(--muted)", "stroke-width": 1, "stroke-dasharray": "4 5" }), h("svg:text", { class: "m", x: 392, y: 54 }, "y = x"));
    svg.append(h("svg:line", { x1: 14, y1: C, x2: 426, y2: C, stroke: "var(--text)", "stroke-width": 2 }), h("svg:line", { x1: C, y1: 14, x2: C, y2: 426, stroke: "var(--text)", "stroke-width": 2 }),
      h("svg:text", { x: 428, y: C - 6, "text-anchor": "end" }, "x"), h("svg:text", { x: C + 8, y: 26 }, "y"));
    if (d.targetPts) svg.append(poly(d.targetPts, { fill: "none", stroke: COL_T, "stroke-width": 3, "stroke-dasharray": "8 5" }),
      ...d.targetPts.map((p, i) => { const [sx, sy] = P(p); return h("svg:text", { x: sx + 8, y: sy + 16, style: `fill:${COL_T};font-size:12px` }, LETTERS[i] + "*"); }));
    svg.append(poly(d.pre, { fill: COL_PRE, "fill-opacity": 0.25, stroke: COL_PRE, "stroke-width": 2.5 }), ...labels(d.pre, "", COL_PRE).flat());
    if (d.nOps) svg.append(poly(d.img, { fill: COL_IMG, "fill-opacity": 0.3, stroke: COL_IMG, "stroke-width": 3 }), ...labels(d.img, "′", COL_IMG).flat());

    rule.textContent = d.nOps ? d.rule : "Pick a transformation";
    const pts = (arr, prime) => arr.map((p, i) => `${LETTERS[i]}${prime} ${model.pointText(p)}`).join(", ");
    svg.setAttribute("aria-label", `Coordinate grid from −10 to 10. Pre-image ${SHAPES[S.shape].name}: ${pts(d.pre, "")}. ` +
      (d.nOps ? `Image after ${d.ops.map(model.opText).join(", then ")}: ${pts(d.img, " prime")}. Rule ${d.rule.replace("→", "maps to")}. ` : "No transformation yet. ") +
      (d.targetPts ? `Mystery target: ${pts(d.targetPts, " star")}.` : ""));
    tgt.textContent = (d.target != null ? "Move your shape onto the dashed red image (A on A*, B on B*...). " : "Press New target for a puzzle. ") + `Matched: ${d.matched}.` + (S.last === "match" ? " Matched!" : "");
    read.replaceChildren(
      h("div", {}, h("b", {}, "Steps: "), d.nOps ? h("ol", {}, ...d.ops.map((o) => h("li", {}, `${model.opText(o)}: ${model.opRule(o)}`))) : "none yet (image = pre-image)."),
      h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Pre-image"), h("th", { scope: "col" }, "Image"))),
        h("tbody", {}, ...d.pre.map((p, i) => h("tr", {}, h("td", {}, `${LETTERS[i]} ${model.pointText(p)}`), h("td", {}, `${LETTERS[i]}′ ${model.pointText(d.img[i])}`))))),
    );
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
const pt = (x, y) => `(${x}, ${y})`;
const tup = (p) => ({ kind: "tuple", items: p.map((v) => ({ kind: "num", value: v })), display: pt(p[0], p[1]) });
const texRule = { Rx: "(x, -y)", Ry: "(-x, y)", Ryx: "(y, x)", R90: "(-y, x)", R180: "(-x, -y)", R270: "(y, -x)" };
function quiz(r) {
  const out = [];
  const P = () => [r.nz(-6, 6), r.nz(-6, 6)];
  {
    const t = r.pick(["R90", "R180", "R270"]), p = P(), q = model.applyOps([{ t }], p), deg = t.slice(1);
    out.push({ q: `Rotate the point $${pt(p[0], p[1])}$ by $${deg}^{\\circ}$ counter-clockwise about the origin. Where does it land?`, a: tup(q), keypad: "point",
      hints: [`A $${deg}^{\\circ}$ rotation about the origin uses the rule $(x, y) \\to ${texRule[t]}$.`, "Swap or change signs as the rule says."],
      steps: [`Rule: $(x, y) \\to ${texRule[t]}$`, `$${pt(p[0], p[1])} \\to ${pt(q[0], q[1])}$`], data: { t, p } });
  }
  {
    const t = r.pick(["Rx", "Ry", "Ryx"]), p = P(), q = model.applyOps([{ t }], p);
    const name = { Rx: "the $x$-axis", Ry: "the $y$-axis", Ryx: "the line $y = x$" }[t];
    out.push({ q: `Reflect the point $${pt(p[0], p[1])}$ across ${name}. What are the coordinates of the image?`, a: tup(q), keypad: "point",
      hints: ["A reflection makes a mirror image: the image is the same distance from the mirror line.", `Rule: $(x, y) \\to ${texRule[t]}$`],
      steps: [`Reflecting across ${name} uses $(x, y) \\to ${texRule[t]}$.`, `$${pt(p[0], p[1])} \\to ${pt(q[0], q[1])}$`], data: { t, p } });
  }
  {
    const p = P(), dx = r.nz(-5, 5), dy = r.nz(-5, 5), q = [p[0] + dx, p[1] + dy];
    const sg = (v) => (v < 0 ? `- ${-v}` : `+ ${v}`);
    out.push({ q: `Translate $A${pt(p[0], p[1])}$ using the rule $(x, y) \\to (x ${sg(dx)}, y ${sg(dy)})$. Find $A'$.`, a: tup(q), keypad: "point",
      hints: ["A translation slides every point the same way.", `Add $${dx}$ to $x$ and $${dy}$ to $y$.`],
      steps: [`$x' = ${p[0]} ${sg(dx)} = ${q[0]}$, $y' = ${p[1]} ${sg(dy)} = ${q[1]}$`, `$A' = ${pt(q[0], q[1])}$`], data: { p, dx, dy } });
  }
  {
    const k = r.pick([2, 3]), p = [r.nz(-4, 4), r.nz(-4, 4)], q = p.map((v) => v * k);
    out.push({ q: `Dilate $B${pt(p[0], p[1])}$ by a scale factor of $${k}$ about the origin. Find $B'$.`, a: tup(q), keypad: "point",
      hints: ["A dilation about the origin multiplies both coordinates by the scale factor.", `Rule: $(x, y) \\to (${k}x, ${k}y)$`],
      steps: [`$(${k} \\cdot ${p[0]}, ${k} \\cdot ${p[1]}) = ${pt(q[0], q[1])}$`], data: { k, p } });
  }
  {
    const t = r.pick(["Rx", "Ry", "Ryx", "R90", "R180", "R270"]);
    const rules = { Rx: "(x, y) → (x, −y)", Ry: "(x, y) → (−x, y)", Ryx: "(x, y) → (y, x)", R90: "(x, y) → (−y, x)", R180: "(x, y) → (−x, −y)", R270: "(x, y) → (y, −x)" };
    const right = rules[t], wrongs = r.shuffle(Object.keys(rules).filter((k) => k !== t)).map((k) => rules[k]);
    out.push(mc(r, `Which coordinate rule describes this transformation: ${model.opText({ t })}?`, right, wrongs,
      ["Try a sample point such as $(2, 1)$ and see where it should go.", "Reflections change one sign or swap; rotations by 90° swap and change a sign."],
      [`Test $(2, 1)$: it goes to ${model.pointText(model.applyOps([{ t }], [2, 1]))}.`, `So the rule is ${right}.`], { t }));
  }
  return out;
}

export default {
  id: ID, title: "Transformation studio", area: "math", category: "geometry",
  grades: ["6", "7", "8", "9", "10"], icon: "🔄",
  desc: "Translate, reflect, rotate and dilate shapes on a coordinate grid, see A become A′, read the coordinate rule and match mystery target images.",
  lesson: `# Moving shapes with rules
A **transformation** moves every point of a shape, the **pre-image**, to a new place, the **image**. Each point gets a prime mark: $A$ goes to $A'$. On a coordinate grid each move can be written as a rule such as $(x, y) \\to (x + 3, y - 2)$.

# Rigid moves
- **Translation**: slide by $(dx, dy)$, rule $(x + dx, y + dy)$.
- **Reflection** across the $x$-axis $(x, -y)$, the $y$-axis $(-x, y)$, or the line $y = x$: $(y, x)$.
- **Rotation** about the origin, counter-clockwise: $90^{\\circ}$ gives $(-y, x)$, $180^{\\circ}$ gives $(-x, -y)$, $270^{\\circ}$ gives $(y, -x)$.
These keep lengths and angles, so the image is **congruent** to the pre-image.

# Dilations
A **dilation** by scale factor $k$ about the origin multiplies both coordinates: $(kx, ky)$. Sides grow when $k > 1$ and shrink when $0 < k < 1$, but angles stay the same, so the image is **similar**.

# Combining moves
Do several steps in a row and the studio writes one rule for the whole sequence. Notice that reflecting across the $x$-axis and then the $y$-axis gives the same rule as a $180^{\\circ}$ rotation. Try the **mystery target** puzzles and match each lettered vertex.`,
  topics: ["transformations", "translations", "reflections", "rotations", "dilations", "coordinate plane", "rigid motions", "congruence", "similarity", "scale factor", "coordinate rules", "image and pre-image"],
  mount,
  challenges: [
    { text: "Reflect the shape across the **y-axis** so the rule reads (x, y) → (−x, y).", check: (s) => s.rule === "(x, y) → (−x, y)", hint: "Clear the steps, then press Reflect across y-axis." },
    { text: "Rotate the shape $90^{\\circ}$ counter-clockwise about the origin.", check: (s) => s.rule === "(x, y) → (−y, x)", hint: "Clear the steps and press Rotate 90°. The rule should be (−y, x)." },
    { text: "Using **translations only**, move the triangle's vertex A to A′(−3, 2).", check: (s) => s.shape === "tri" && s.onlyTranslations && s.imgA[0] === -3 && s.imgA[1] === 2, hint: "A starts at (1, 1). You need dx = −4 and dy = 1." },
    { text: "Dilate by a scale factor of 2 so the rule is (x, y) → (2x, 2y).", check: (s) => s.rule === "(x, y) → (2x, 2y)", hint: "Clear the steps, choose k = 2 and press Dilate." },
    { text: "Get the same image as a $180^{\\circ}$ rotation using **two reflections** and no rotate buttons.", check: (s) => s.nOps >= 2 && s.rule === "(x, y) → (−x, −y)" && !s.kinds.some((k) => k === "R90" || k === "R180" || k === "R270"), hint: "Reflect across the x-axis, then across the y-axis." },
    { text: "Match **2** mystery targets.", check: (s) => s.matched >= 2, hint: "Press New target. Look at where A* is compared with A, then pick the move. Show the steps tells you one answer." },
  ],
  quiz,
};
