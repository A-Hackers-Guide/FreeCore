// FreeArithmetic simulation: Area & volume builder (unit squares and unit cubes).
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
const GW = 10, GH = 8; // 2-D grid size in unit squares
const key = (x, y) => x + "," + y;
export const model = {
  GW, GH,
  rectArea: (w, h) => w * h,
  rectPerimeter: (w, h) => 2 * (w + h),
  prismVolume: (l, w, h) => l * w * h,
  prismSurface: (l, w, h) => 2 * (l * w + l * h + w * h),
  rectCells(w, h, x0 = 0, y0 = 0) { const c = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.push([x0 + x, y0 + y]); return c; },
  // area & perimeter of any set of unit squares (perimeter = edges not shared with another square)
  cellsArea: (cells) => new Set(cells.map(([x, y]) => key(x, y))).size,
  cellsPerimeter(cells) {
    const set = new Set(cells.map(([x, y]) => key(x, y)));
    let p = 0;
    for (const k of set) { const [x, y] = k.split(",").map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!set.has(key(x + dx, y + dy))) p++; }
    return p;
  },
  // is the set of squares a filled rectangle? returns {w,h} or null
  asRect(cells) {
    if (!cells.length) return null;
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    return model.cellsArea(cells) === w * h ? { w, h } : null;
  },
  // all whole-number boxes with a given volume, with surface areas (smallest first)
  boxesWithVolume(V) {
    const out = [];
    for (let l = 1; l <= V; l++) if (V % l === 0) for (let w = l; w <= V / l; w++) if ((V / l) % w === 0) { const h = V / l / w; if (h >= w) out.push({ l, w, h, sa: model.prismSurface(l, w, h) }); }
    return out.sort((a, b) => a.sa - b.sa);
  },
  describe(s) {
    const rect = model.asRect(s.cells);
    return { mode: s.mode, cells: s.cells.map((c) => c.slice()), area: model.cellsArea(s.cells), perimeter: model.cellsPerimeter(s.cells), isRect: !!rect, rw: rect ? rect.w : 0, rh: rect ? rect.h : 0,
      l: s.l, w: s.w, h: s.h, volume: model.prismVolume(s.l, s.w, s.h), surface: model.prismSurface(s.l, s.w, s.h), layers: s.layers };
  },
  initial: () => ({ mode: "2d", cells: model.rectCells(3, 2, 1, 1), l: 2, w: 2, h: 1, layers: 1 }),
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "area-volume";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-tabs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-dims{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:6px}
.sim-${ID}-dim{display:flex;align-items:center;gap:6px;background:var(--panel-2);border-radius:10px;padding:4px 8px}
.sim-${ID}-dim .btn{background:var(--panel);border:1px solid var(--line);min-width:40px;padding:0}
.sim-${ID}-dim b{min-width:1.6em;text-align:center;font-size:1.2em}
.sim-${ID}-dim span{flex:1}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:none;user-select:none}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-svg .cell{cursor:pointer}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.7}
.sim-${ID}-read strong{color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  let cursor = [0, 0], anim = null;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || label, onclick: fn }, label);

  const tabBtns = [["2d", "Squares (area)"], ["3d", "Cubes (volume)"]].map(([m, l]) => B(l, () => { s.mode = m; stopAnim(); changed(); }));
  // 2-D: rectangle size + free painting
  let rw = 3, rh = 2;
  const dim = (label, get, setv, min, max) => {
    const b = h("b", { "aria-live": "polite" });
    const el = h("div", { class: `sim-${ID}-dim` }, h("span", {}, label), B("−", () => { setv(Math.max(min, get() - 1)); }, `${label} minus one`), b, B("+", () => { setv(Math.min(max, get() + 1)); }, `${label} plus one`));
    return { el, b, get };
  };
  const dW = dim("Width", () => rw, (v) => { rw = v; s.cells = model.rectCells(rw, rh, 0, 0); changed(); }, 1, GW);
  const dH = dim("Height", () => rh, (v) => { rh = v; s.cells = model.rectCells(rw, rh, 0, 0); changed(); }, 1, GH);
  const d2 = h("div", { class: `sim-${ID}-dims` }, dW.el, dH.el);
  const move = (dx, dy) => { cursor = [Math.max(0, Math.min(GW - 1, cursor[0] + dx)), Math.max(0, Math.min(GH - 1, cursor[1] + dy))]; draw(); };
  const paint = h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Paint squares with the cursor" },
    B("←", () => move(-1, 0), "Cursor left"), B("→", () => move(1, 0), "Cursor right"), B("↑", () => move(0, -1), "Cursor up"), B("↓", () => move(0, 1), "Cursor down"),
    B("Toggle square", () => toggle(cursor)), B("Clear", () => { s.cells = []; changed(); }));
  // 3-D
  const dL = dim("Length", () => s.l, (v) => { s.l = v; s.layers = Math.min(s.layers, s.h); changed(); }, 1, 6);
  const dWd = dim("Width", () => s.w, (v) => { s.w = v; changed(); }, 1, 6);
  const dHt = dim("Height", () => s.h, (v) => { s.h = v; s.layers = v; changed(); }, 1, 6);
  const fillBtn = B("Fill layer by layer", () => fillLayers());
  const d3 = h("div", {}, h("div", { class: `sim-${ID}-dims` }, dL.el, dWd.el, dHt.el), h("div", { class: `sim-${ID}-row`, style: "margin-top:6px" }, fillBtn));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 400", role: "img" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = B("Reset", () => { stopAnim(); s = model.initial(); rw = 3; rh = 2; changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row sim-${ID}-tabs` }, tabBtns, reset), d2, paint, d3, svg, read));

  function toggle([x, y]) {
    const i = s.cells.findIndex((c) => c[0] === x && c[1] === y);
    if (i >= 0) s.cells.splice(i, 1); else s.cells.push([x, y]);
    changed();
  }
  function stopAnim() { if (anim) { clearInterval(anim); anim = null; } }
  function fillLayers() {
    stopAnim();
    if (ctx.reducedMotion) { s.layers = s.h; changed(); return; }
    s.layers = 0; draw();
    anim = setInterval(() => { if (document.hidden) return; s.layers++; if (s.layers >= s.h) { s.layers = s.h; stopAnim(); changed(); } else draw(); }, 600);
  }

  const C = 44, OX = 80, OY = 30; // 2-D cell size and origin
  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  let painting = null;
  svg.addEventListener("pointerdown", (e) => {
    if (s.mode !== "2d") return; const p = toSvg(e); if (!p) return;
    const x = Math.floor((p.x - OX) / C), y = Math.floor((p.y - OY) / C);
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    cursor = [x, y];
    const has = s.cells.some((c) => c[0] === x && c[1] === y);
    painting = has ? "erase" : "add"; toggle([x, y]);
    try { svg.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    if (!painting) return; const p = toSvg(e); if (!p) return;
    const x = Math.floor((p.x - OX) / C), y = Math.floor((p.y - OY) / C);
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = s.cells.findIndex((c) => c[0] === x && c[1] === y);
    if (painting === "add" && i < 0) { s.cells.push([x, y]); cursor = [x, y]; changed(); }
    if (painting === "erase" && i >= 0) { s.cells.splice(i, 1); cursor = [x, y]; changed(); }
  });
  const up = () => { painting = null; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  // isometric cube drawing
  function cube(g, x, y, z, u, ox, oy, col) {
    const P = (a, b, c) => [ox + (a - b) * u * 0.87, oy + (a + b) * u * 0.5 - c * u];
    const face = (pts, fill) => g.append(h("svg:polygon", { points: pts.map((p) => p.join(",")).join(" "), fill, stroke: "rgba(0,0,0,.45)", "stroke-width": 1.2 }));
    face([P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], col[0]);
    face([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], col[1]);
    face([P(x + 1, y, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)], col[2]);
  }
  function draw() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String((i ? "3d" : "2d") === s.mode)));
    const is2 = s.mode === "2d";
    d2.hidden = !is2; paint.hidden = !is2; d3.hidden = is2;
    dW.b.textContent = rw; dH.b.textContent = rh; dL.b.textContent = s.l; dWd.b.textContent = s.w; dHt.b.textContent = s.h;
    svg.replaceChildren();
    const d = model.describe(s);
    if (is2) {
      const set = new Set(s.cells.map(([x, y]) => key(x, y)));
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const on = set.has(key(x, y));
        svg.append(h("svg:rect", { class: "cell", x: OX + x * C, y: OY + y * C, width: C, height: C, fill: on ? "#f59e0b" : "transparent", stroke: on ? "#92400e" : "var(--line)", "stroke-width": on ? 2 : 1 }));
      }
      // outline the perimeter edges
      for (const k of set) {
        const [x, y] = k.split(",").map(Number);
        const E = (x1, y1, x2, y2) => svg.append(h("svg:line", { x1: OX + x1 * C, y1: OY + y1 * C, x2: OX + x2 * C, y2: OY + y2 * C, stroke: "#3b82f6", "stroke-width": 5, "stroke-linecap": "round" }));
        if (!set.has(key(x, y - 1))) E(x, y, x + 1, y); if (!set.has(key(x, y + 1))) E(x, y + 1, x + 1, y + 1);
        if (!set.has(key(x - 1, y))) E(x, y, x, y + 1); if (!set.has(key(x + 1, y))) E(x + 1, y, x + 1, y + 1);
      }
      svg.append(h("svg:rect", { x: OX + cursor[0] * C + 3, y: OY + cursor[1] * C + 3, width: C - 6, height: C - 6, rx: 6, fill: "none", stroke: "var(--accent)", "stroke-width": 3, "stroke-dasharray": "5 4" }));
      svg.setAttribute("aria-label", `Grid with ${d.area} unit squares, perimeter ${d.perimeter} units. Tap squares to add or remove them.`);
    } else {
      const g = h("svg:g", {});
      const u = Math.min(40, 300 / (s.l + s.w + s.h));
      const ox = 300 - (s.l - s.w) * u * 0.43, oy = 200 - (s.l + s.w) * u * 0.25 + s.h * u * 0.5;
      const cols = [["#fbbf24", "#d97706", "#b45309"], ["#60a5fa", "#2563eb", "#1d4ed8"], ["#34d399", "#059669", "#047857"]];
      // outline of the full box
      for (let z = 0; z < s.layers; z++) for (let x = 0; x < s.l; x++) for (let y = 0; y < s.w; y++) cube(g, x, y, z, u, ox, oy, cols[z % 3]);
      svg.append(g);
      svg.append(h("svg:text", { x: 16, y: 32 }, `${s.l} × ${s.w} × ${s.h}`), h("svg:text", { x: 16, y: 58 }, `layers shown: ${s.layers} of ${s.h}`));
      svg.setAttribute("aria-label", `Box of unit cubes ${s.l} long, ${s.w} wide and ${s.h} tall.`);
    }
    const lines = [];
    if (is2) {
      lines.push(h("div", {}, "Area ", h("strong", {}, `${d.area} square units`), " (count the squares)"));
      lines.push(h("div", {}, "Perimeter ", h("strong", {}, `${d.perimeter} units`), " (count the blue edges)"));
      if (d.isRect) lines.push(h("div", {}, `Rectangle ${d.rw} × ${d.rh}: area = ${d.rw} × ${d.rh} = ${d.area}, perimeter = 2 × (${d.rw} + ${d.rh}) = ${d.perimeter}`));
      else if (d.area) lines.push(h("div", { class: "small muted" }, "Not a rectangle: count squares for area and outside edges for perimeter."));
    } else {
      lines.push(h("div", {}, "Volume ", h("strong", {}, `${d.volume} cubic units`), ` = ${s.l} × ${s.w} × ${s.h}  (one layer has ${s.l * s.w} cubes, and there are ${s.h} layers)`));
      lines.push(h("div", {}, "Surface area ", h("strong", {}, `${d.surface} square units`), ` = 2 × (${s.l}×${s.w} + ${s.l}×${s.h} + ${s.w}×${s.h})`));
    }
    read.replaceChildren(...lines);
  }
  draw();
  return { destroy() { stopAnim(); painting = null; root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const w = r.int(2, 12), hh = r.int(2, 9), ask = r.pick(["area", "perimeter"]);
    const v = ask === "area" ? model.rectArea(w, hh) : model.rectPerimeter(w, hh);
    out.push({ q: `A rectangle is $${w}$ cm long and $${hh}$ cm wide. What is its **${ask}**?`, a: { kind: "num", value: v, unit: ask === "area" ? "cm²" : "cm" }, unit: ask === "area" ? "cm²" : "cm",
      visual: { type: "rect", w, h: hh, labels: true, unit: "cm" },
      hints: [ask === "area" ? "Area counts the unit squares inside: rows × columns." : "Perimeter is the distance all the way around.", ask === "area" ? `Work out $${w} \\times ${hh}$.` : `Add $${w} + ${hh} + ${w} + ${hh}$.`],
      steps: [ask === "area" ? `$${w} \\times ${hh} = ${v}$ cm²` : `$2 \\times (${w} + ${hh}) = ${v}$ cm`], data: { w, h: hh, ask } });
  }
  {
    const l = r.int(2, 8), w = r.int(2, 6), hh = r.int(2, 6), v = model.prismVolume(l, w, hh);
    out.push({ q: `A box is built from unit cubes: $${l}$ long, $${w}$ wide and $${hh}$ tall. How many cubes is that (its volume)?`, a: { kind: "num", value: v, unit: "cubic units" }, unit: "cubic units",
      visual: { type: "solid", name: "prism", dims: { l, w, h: hh } },
      hints: [`One layer holds $${l} \\times ${w} = ${l * w}$ cubes.`, `There are $${hh}$ layers.`], steps: [`$${l} \\times ${w} \\times ${hh} = ${v}$ cubic units`], data: { l, w, h: hh } });
  }
  {
    const l = r.int(1, 6), w = r.int(1, 5), hh = r.int(1, 5), sa = model.prismSurface(l, w, hh);
    out.push({ q: `What is the **surface area** of a $${l} \\times ${w} \\times ${hh}$ box?`, a: { kind: "num", value: sa, unit: "square units" }, unit: "square units",
      visual: { type: "solid", name: "prism", dims: { l, w, h: hh } },
      hints: ["A box has 6 faces in 3 matching pairs.", `The pairs are $${l} \\times ${w}$, $${l} \\times ${hh}$ and $${w} \\times ${hh}$.`],
      steps: [`$${l * w} + ${l * hh} + ${w * hh} = ${l * w + l * hh + w * hh}$`, `$2 \\times ${l * w + l * hh + w * hh} = ${sa}$ square units`], data: { l, w, h: hh } });
  }
  {
    const w = r.int(2, 9), hh = r.int(2, 9), A = w * hh;
    out.push({ q: `A rectangle has area $${A}$ cm² and width $${w}$ cm. What is its length?`, a: { kind: "num", value: hh, unit: "cm" }, unit: "cm",
      hints: ["Area = length × width.", `Which number times $${w}$ makes $${A}$?`], steps: [`$${A} \\div ${w} = ${hh}$ cm`], data: { A, w } });
  }
  {
    const V = r.pick([8, 12, 18, 24, 27, 36]), best = model.boxesWithVolume(V)[0];
    const right = `${best.l} × ${best.w} × ${best.h}`;
    const wrongs = model.boxesWithVolume(V).slice(1).map((b) => `${b.l} × ${b.w} × ${b.h}`);
    out.push(mc(r, `Each box below holds $${V}$ unit cubes. Which one needs the **least wrapping paper** (smallest surface area)?`, right, wrongs,
      ["Work out the surface area of each box.", "Boxes closest to a cube have the smallest surface area for their volume."],
      [`${right}: surface area $= ${best.sa}$, the smallest.`], { V }));
  }
  return out;
}

export default {
  id: ID, title: "Area & volume builder", area: "math", category: "measurement",
  grades: ["3", "4", "5", "6", "7"], icon: "🧊",
  desc: "Build rectangles from unit squares and boxes from unit cubes; see area, perimeter, volume and surface area update.",
  lesson: `# Covering: area
**Area** is how many unit squares cover a flat shape. Tap squares (or move the dashed cursor and press **Toggle square**) to build any shape, or set a width and height to make a rectangle. For a rectangle you don't have to count one by one: rows × columns.

# Going around: perimeter
**Perimeter** is the length of the outside edge, shown in blue. Two shapes can have the same area and very different perimeters: a long thin strip has more edge than a compact square.

# Filling: volume
Switch to **Cubes**. **Volume** is how many unit cubes fill a box. One layer holds length × width cubes; stack height layers, so $V = l \\times w \\times h$. Press **Fill layer by layer** to watch.

# Wrapping: surface area
**Surface area** is the total area of the six faces: $2(lw + lh + wh)$. Boxes with the same volume can need different amounts of wrapping.`,
  mount,
  challenges: [
    { text: "Make a **rectangle with area 12** and **perimeter 14**.", check: (s) => s.mode === "2d" && s.isRect && s.area === 12 && s.perimeter === 14, hint: "Try the factor pairs of 12: 1×12, 2×6, 3×4. Which has a perimeter of 14?" },
    { text: "Make any shape with **area 6** and **perimeter 14**.", check: (s) => s.mode === "2d" && s.area === 6 && s.perimeter === 14, hint: "A long thin shape has more edge: try a 1 × 6 strip, or an L shape." },
    { text: "Build a box with **volume 24** cubic units.", check: (s) => s.mode === "3d" && s.volume === 24, hint: "Find three numbers that multiply to 24, like 2 × 3 × 4." },
    { text: "Build a **cube** with **surface area 54**.", check: (s) => s.mode === "3d" && s.l === s.w && s.w === s.h && s.surface === 54, hint: "A cube has 6 equal square faces: 54 ÷ 6 = 9, so each face is 3 × 3." },
    { text: "Build a box with **volume 12** using the **least surface area**.", check: (s) => s.mode === "3d" && s.volume === 12 && s.surface === 32, hint: "Make the box as close to a cube as you can: try 2 × 2 × 3." },
  ],
  quiz,
};
