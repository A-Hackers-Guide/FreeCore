// FreeArithmetic simulation: Geoboard (bands on a peg grid; area by shoelace, perimeter, angles, symmetry, Pick's theorem).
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
   Points are [x, y] lattice pegs (y up). A polygon is the band's vertex list in order. */
const N = 9; // pegs per side: coordinates 0..8
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function segsCross(p1, p2, p3, p4) {
  const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
export const model = {
  N,
  signedArea(p) { let s = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; } return s / 2; },
  area: (p) => (p.length < 3 ? 0 : Math.abs(model.signedArea(p))),
  sides: (p) => p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }),
  perimeter: (p) => (p.length < 2 ? 0 : r6(model.sides(p).reduce((s, x) => s + x, 0))),
  // interior angles in degrees (works for concave simple polygons)
  angles(p) {
    if (p.length < 3) return [];
    const ccw = model.signedArea(p) > 0;
    return p.map((b, i) => {
      const a = p[(i - 1 + p.length) % p.length], c = p[(i + 1) % p.length];
      const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
      let ang = Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]) * 180 / Math.PI; // from v1 to v2
      // for a ccw polygon the interior angle runs clockwise from (b->a) to (b->c)
      ang = ccw ? -ang : ang;
      if (ang < 0) ang += 360;
      return r6(ang);
    });
  },
  isSimple(p) {
    if (p.length < 3) return false;
    const key = new Set(p.map((q) => q.join(","))); if (key.size !== p.length) return false;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === p.length - 1)) continue;
      if (segsCross(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) return false;
    }
    return model.area(p) > 0;
  },
  // lattice points on the boundary and strictly inside (Pick: A = I + B/2 - 1)
  boundary: (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + gcd(b[0] - a[0], b[1] - a[1]); }, 0),
  interior: (p) => Math.round(model.area(p) - model.boundary(p) / 2 + 1),
  // lines of symmetry among vertical, horizontal and the two diagonal directions (all a geoboard can have... plus none)
  symmetryAxes(p) {
    if (p.length < 3) return [];
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
    const set = new Set(p.map((q) => q.map(r6).join(",")));
    const refl = {
      vertical: ([x, y]) => [2 * cx - x, y],
      horizontal: ([x, y]) => [x, 2 * cy - y],
      "diagonal /": ([x, y]) => [cx + (y - cy), cy + (x - cx)],
      "diagonal \\": ([x, y]) => [cx - (y - cy), cy - (x - cx)],
    };
    // the reflected vertex list must be the same polygon (same cyclic order, possibly reversed)
    const same = (q) => {
      const k = q.map((v) => v.map(r6).join(",")), base = p.map((v) => v.map(r6).join(","));
      if (!k.every((x) => set.has(x))) return false;
      const n = base.length, i0 = k.indexOf(base[0]);
      const fwd = base.every((v, i) => k[(i0 + i) % n] === v), back = base.every((v, i) => k[(i0 - i + n * 2) % n] === v);
      return fwd || back;
    };
    return Object.keys(refl).filter((name) => same(p.map(refl[name])));
  },
  isRectangle: (p) => p.length === 4 && model.isSimple(p) && model.angles(p).every((a) => Math.abs(a - 90) < 1e-6),
  isSquare(p) { if (!model.isRectangle(p)) return false; const s = model.sides(p); return s.every((x) => Math.abs(x - s[0]) < 1e-9); },
  describe(pts) {
    const p = pts.map((q) => q.slice());
    const ok = model.isSimple(p);
    return { points: p, n: p.length, simple: ok, area: ok ? model.area(p) : 0, perimeter: p.length >= 3 ? model.perimeter(p) : 0,
      angles: ok ? model.angles(p) : [], symmetry: ok ? model.symmetryAxes(p).length : 0, axes: ok ? model.symmetryAxes(p) : [],
      boundary: ok ? model.boundary(p) : 0, interior: ok ? model.interior(p) : 0, rectangle: ok && model.isRectangle(p), square: ok && model.isSquare(p),
      tilted: ok && p.some((a, i) => { const b = p[(i + 1) % p.length]; return a[0] !== b[0] && a[1] !== b[1]; }) };
  },
  initial: () => [],
  initialState: () => model.describe([]),
};

/* ---------- view ---------- */
const ID = "geo-board";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;align-items:start}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;max-width:520px;justify-self:center;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:none;user-select:none}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-pad{display:grid;grid-template-columns:repeat(3,48px);gap:4px;justify-content:start}
.sim-${ID}-pad .btn{padding:0}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.7}
.sim-${ID}-read strong{color:var(--accent)}
.sim-${ID}-warn{color:#dc2626;font-weight:700}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let pts = model.initial();
  let cursor = [4, 4], sel = -1;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const S = 56, O = 32; // px per unit, margin (viewBox 0..512)
  const px = ([x, y]) => [O + x * S, O + (N - 1 - y) * S];

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 512 512", role: "img", "aria-label": "Geoboard. Tap pegs to stretch the band; drag a corner to move it." });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || label, onclick: fn }, label);
  const move = (dx, dy) => {
    const tgt = sel >= 0 ? pts[sel] : cursor;
    const nx = Math.max(0, Math.min(N - 1, tgt[0] + dx)), ny = Math.max(0, Math.min(N - 1, tgt[1] + dy));
    if (sel >= 0) { if (!pts.some((q, i) => i !== sel && q[0] === nx && q[1] === ny)) { pts[sel] = [nx, ny]; cursor = [nx, ny]; changed(); } }
    else { cursor = [nx, ny]; draw(); }
  };
  const pad = h("div", { class: `sim-${ID}-pad`, role: "group", "aria-label": "Move cursor or selected corner" },
    h("span"), B("↑", () => move(0, 1), "Up"), h("span"), B("←", () => move(-1, 0), "Left"), B("●", () => togglePeg(cursor), "Add or remove corner at cursor"), B("→", () => move(1, 0), "Right"),
    h("span"), B("↓", () => move(0, -1), "Down"), h("span"));
  const selBtn = B("Select next corner", () => { if (!pts.length) return; sel = (sel + 1) % (pts.length + 1); if (sel === pts.length) sel = -1; if (sel >= 0) cursor = pts[sel].slice(); draw(); });
  const presets = {
    "Square": [[2, 2], [5, 2], [5, 5], [2, 5]], "Right triangle": [[1, 1], [5, 1], [1, 4]], "Tilted square": [[3, 1], [5, 2], [4, 4], [2, 3]], "Arrow": [[1, 3], [4, 3], [4, 1], [7, 4], [4, 7], [4, 5], [1, 5]],
  };
  const presetBtns = Object.entries(presets).map(([k, v]) => B(k, () => { pts = v.map((q) => q.slice()); sel = -1; changed(); }));
  const undo = B("Undo corner", () => { pts.pop(); sel = -1; changed(); });
  const clear = B("Clear", () => { pts = []; sel = -1; changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-main` }, svg,
    h("div", { style: "display:grid;gap:10px" }, h("div", { class: "small muted" }, "Arrow keys move the cursor (or the selected corner). ● adds or removes a corner."), pad,
      h("div", { class: `sim-${ID}-row` }, selBtn, undo, clear), h("div", { class: `sim-${ID}-row` }, presetBtns), read))));

  function togglePeg(q) {
    const i = pts.findIndex((p) => p[0] === q[0] && p[1] === q[1]);
    if (i >= 0) { pts.splice(i, 1); sel = -1; }
    else if (pts.length < 12) pts.push(q.slice());
    changed();
  }
  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  const pegAt = (p) => [Math.max(0, Math.min(N - 1, Math.round((p.x - O) / S))), Math.max(0, Math.min(N - 1, N - 1 - Math.round((p.y - O) / S)))];
  let drag = null;
  svg.addEventListener("pointerdown", (e) => {
    const p = toSvg(e); if (!p) return;
    const q = pegAt(p); cursor = q;
    const i = pts.findIndex((v) => v[0] === q[0] && v[1] === q[1]);
    drag = { i, moved: false, start: q };
    try { svg.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || drag.i < 0) return; const p = toSvg(e); if (!p) return;
    const q = pegAt(p);
    if ((q[0] !== pts[drag.i][0] || q[1] !== pts[drag.i][1]) && !pts.some((v) => v[0] === q[0] && v[1] === q[1])) { pts[drag.i] = q; drag.moved = true; cursor = q; draw(); }
  });
  const up = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.i >= 0 && d.moved) changed();
    else togglePeg(d.start);
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", () => { drag = null; draw(); });

  const fmt = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
  function draw() {
    svg.replaceChildren();
    const d = model.describe(pts);
    if (pts.length >= 2) {
      const ptsStr = pts.map((q) => px(q).join(",")).join(" ");
      svg.append(h("svg:polygon", { points: ptsStr, fill: d.simple ? "rgba(59,130,246,.25)" : "rgba(239,68,68,.15)", stroke: d.simple ? "#3b82f6" : "#ef4444", "stroke-width": 5, "stroke-linejoin": "round" }));
    }
    // symmetry lines
    if (d.simple && d.axes.length) {
      const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      const dirs = { vertical: [0, 1], horizontal: [1, 0], "diagonal /": [1, 1], "diagonal \\": [1, -1] };
      for (const a of d.axes) { const [dx, dy] = dirs[a]; const A = px([cx - dx * 9, cy - dy * 9]), Bp = px([cx + dx * 9, cy + dy * 9]);
        svg.append(h("svg:line", { x1: A[0], y1: A[1], x2: Bp[0], y2: Bp[1], stroke: "#10b981", "stroke-width": 2.5, "stroke-dasharray": "8 6" })); }
    }
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const [X, Y] = px([x, y]); svg.append(h("svg:circle", { cx: X, cy: Y, r: 5, fill: "var(--muted)" })); }
    pts.forEach((q, i) => { const [X, Y] = px(q); svg.append(h("svg:circle", { cx: X, cy: Y, r: i === sel ? 13 : 10, fill: i === sel ? "#ec4899" : "#f59e0b", stroke: "var(--panel)", "stroke-width": 3 })); });
    if (d.simple) d.angles.forEach((a, i) => { const [X, Y] = px(pts[i]); svg.append(h("svg:text", { x: X + 12, y: Y - 12 }, `${Math.round(a * 10) / 10}°`)); });
    const [cX, cY] = px(cursor);
    svg.append(h("svg:rect", { x: cX - 16, y: cY - 16, width: 32, height: 32, rx: 6, fill: "none", stroke: "var(--accent)", "stroke-width": 3 }));
    const lines = [];
    lines.push(h("div", {}, `Corners: ${pts.length}`, d.square ? " (a square)" : d.rectangle ? " (a rectangle)" : ""));
    if (pts.length >= 3 && !d.simple) lines.push(h("div", { class: `sim-${ID}-warn` }, "The band crosses itself. Move a corner so the sides don't cross."));
    if (d.simple) {
      lines.push(h("div", {}, "Area ", h("strong", {}, `${fmt(d.area)} square units`), " (shoelace formula)"));
      lines.push(h("div", {}, "Perimeter ", h("strong", {}, `${fmt(d.perimeter)} units`), `  sides: ${model.sides(pts).map(fmt).join(", ")}`));
      lines.push(h("div", {}, `Angles add to ${Math.round(d.angles.reduce((s, a) => s + a, 0))}° = (${pts.length} − 2) × 180°`));
      lines.push(h("div", {}, `Lines of symmetry: ${d.symmetry}${d.axes.length ? " (" + d.axes.join(", ") + ")" : ""}`));
      lines.push(h("div", { class: "small muted" }, `Pick's theorem: ${d.interior} pegs inside + ${d.boundary} on the band ÷ 2 − 1 = ${fmt(d.interior + d.boundary / 2 - 1)}`));
    } else if (pts.length < 3) lines.push(h("div", { class: "muted" }, "Tap at least 3 pegs to make a shape."));
    read.replaceChildren(...lines);
  }
  draw();
  return { destroy() { drag = null; root.replaceChildren(); }, state: () => model.describe(pts) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const w = r.int(2, 6), hgt = r.int(2, 5), x = r.int(0, 8 - w), y = r.int(0, 8 - hgt);
    const p = [[x, y], [x + w, y], [x + w, y + hgt], [x, y + hgt]];
    out.push({ q: `A band is stretched around the pegs $(${p.map((q) => q.join(",")).join("), (")})$. What is its **area**?`, a: { kind: "num", value: model.area(p), unit: "square units" }, unit: "square units",
      visual: { type: "plane", xmin: 0, xmax: 8, ymin: 0, ymax: 8, grid: true, polygons: [p] },
      hints: ["The shape is a rectangle. Find its width and height.", `Width $${w}$, height $${hgt}$.`],
      steps: [`Area $= ${w} \\times ${hgt} = ${w * hgt}$ square units.`], data: { p } });
  }
  {
    const b = r.int(2, 7), hgt = r.int(2, 7), x = r.int(0, 8 - b), y = r.int(0, 8 - hgt), off = r.int(0, b);
    const p = [[x, y], [x + b, y], [x + off, y + hgt]], A = model.area(p);
    out.push({ q: `What is the area of the triangle with corners $(${p.map((q) => q.join(",")).join("), (")})$?`, a: { kind: "num", value: A, unit: "square units" }, unit: "square units",
      visual: { type: "plane", xmin: 0, xmax: 8, ymin: 0, ymax: 8, grid: true, polygons: [p] },
      hints: ["Triangle area is half of base times height.", `The base is $${b}$ and the height is $${hgt}$.`],
      steps: [`Area $= \\frac{1}{2} \\times ${b} \\times ${hgt} = ${A}$ square units.`], data: { p } });
  }
  {
    const a = r.int(1, 3), c = r.int(1, 3), x = r.int(0, 2), y = r.int(0, 2) + c;
    const p = [[x, y], [x + a, y - c], [x + a + c, y - c + a], [x + c, y + a]], A = model.area(p);
    out.push({ q: `A tilted square has corners $(${p.map((q) => q.join(",")).join("), (")})$. What is its area?`, a: { kind: "num", value: A, unit: "square units" }, unit: "square units",
      visual: { type: "plane", xmin: 0, xmax: 8, ymin: 0, ymax: 8, grid: true, polygons: [p] },
      hints: ["Draw a big upright square around it, then subtract the four corner triangles.", `Each side goes $${a}$ across and $${c}$ up, so the side squared is $${a}^2 + ${c}^2$.`],
      steps: [`Outer square: $(${a} + ${c})^2 = ${(a + c) ** 2}$`, `Four triangles: $4 \\times \\frac{1}{2} \\times ${a} \\times ${c} = ${2 * a * c}$`, `Area $= ${(a + c) ** 2} - ${2 * a * c} = ${A}$`], data: { p } });
  }
  {
    const w = r.int(1, 6), hgt = r.int(1, 6), sq = w === hgt;
    const p = [[0, 0], [w, 0], [w, hgt], [0, hgt]], n = model.symmetryAxes(p).length;
    out.push(mc(r, `How many lines of symmetry does a $${w} \\times ${hgt}$ ${sq ? "square" : "rectangle"} on the geoboard have?`, String(n), ["0", "1", "2", "4"],
      ["A line of symmetry folds the shape onto itself.", sq ? "A square can fold across the middle both ways and along both diagonals." : "A rectangle that isn't a square cannot fold along a diagonal."],
      [`${sq ? "Square" : "Rectangle"}: ${n} lines of symmetry.`], { w, h: hgt }));
  }
  return out;
}

export default {
  id: ID, title: "Geoboard", area: "math", category: "geometry",
  grades: ["2", "3", "4", "5", "6", "7", "8"], icon: "📌",
  desc: "Stretch a band around pegs to make polygons and watch area, perimeter, angles and lines of symmetry update.",
  lesson: `# Shapes on pegs
Tap pegs (or move the square cursor with the arrow buttons and press ●) to stretch the band from corner to corner. Drag a corner, or select it and use the arrows, to reshape. The pegs are 1 unit apart.

# Area and perimeter
**Area** is how many unit squares fit inside. For any band shape the lab uses the **shoelace formula**: multiply the coordinates of each corner crosswise with the next one, add, halve and take the size: $A = \\frac{1}{2}|x_1y_2 - x_2y_1 + x_2y_3 - \\ldots|$. **Perimeter** is the distance around: slanted sides are longer than 1 per peg (use $a^2 + b^2 = c^2$).

# Angles and symmetry
The interior angles of an $n$-sided polygon always add to $(n - 2) \\times 180^{\\circ}$. A **line of symmetry** folds a shape exactly onto itself; dashed green lines show any the lab finds.

# A surprise: Pick's theorem
On a peg grid, area = pegs inside + pegs on the band ÷ 2 − 1. Try it on a tilted square!`,
  mount,
  challenges: [
    { text: "Make a **rectangle with area 6** square units.", check: (s) => s.rectangle && s.area === 6, hint: "Try 3 pegs across and 2 pegs up from the starting corner (or 6 by 1)." },
    { text: "Make a **triangle with area 3**.", check: (s) => s.n === 3 && s.simple && Math.abs(s.area - 3) < 1e-9, hint: "Half of base × height: a base of 3 and a height of 2 works." },
    { text: "Make a **square with perimeter 16**.", check: (s) => s.square && Math.abs(s.perimeter - 16) < 1e-9, hint: "Each side must be 4 units long." },
    { text: "Make a **pentagon** with at least **one line of symmetry**.", check: (s) => s.n === 5 && s.simple && s.symmetry >= 1, hint: "Think of a house: a square with a pointed roof centred on top." },
    { text: "Make a **tilted square** (no side along the grid lines).", check: (s) => s.square && s.tilted, hint: "From one corner go 2 right and 1 up, then 1 left and 2 up, and so on." },
  ],
  quiz,
};
