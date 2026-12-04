// FreeArithmetic simulation: Colour mixer (arts). Light (RGB, additive) vs paint (RYB, subtractive)
// mixing, and harmonies on a 12-colour wheel. Pure at import time (no DOM) so node tests can import `model`.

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
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
// RYB cube corners -> RGB (0..1), a common approximation of how paints mix.
const CUBE = { "000": [1, 1, 1], "100": [1, 0, 0], "010": [1, 1, 0], "001": [0.163, 0.373, 0.6],
  "110": [1, 0.5, 0], "101": [0.5, 0, 0.5], "011": [0, 0.66, 0.2], "111": [0.2, 0.094, 0] };
const WHEEL = ["red", "red-orange", "orange", "yellow-orange", "yellow", "yellow-green", "green", "blue-green", "blue", "blue-violet", "violet", "red-violet"];
const WHEEL_RYB = [[1, 0, 0], [1, 0.5, 0], [1, 1, 0], [0.5, 1, 0], [0, 1, 0], [0, 1, 0.5], [0, 1, 1], [0, 0.5, 1], [0, 0, 1], [0.5, 0, 1], [1, 0, 1], [1, 0, 0.5]];
const HARMONY = { complementary: [0, 6], analogous: [-1, 0, 1], triadic: [0, 4, 8], "split-complementary": [0, 5, 7], tetradic: [0, 3, 6, 9] };
// Additive light table: which primaries are on -> name.
const LIGHT_TABLE = { "": "black", r: "red", g: "green", b: "blue", rg: "yellow", gb: "cyan", rb: "magenta", rgb: "white" };
// Subtractive paint table (equal parts of primaries).
const PAINT_TABLE = { red: "red", yellow: "yellow", blue: "blue", "red+yellow": "orange", "yellow+blue": "green", "red+blue": "violet", "red+yellow+blue": "brown" };
const mod12 = (i) => ((i % 12) + 12) % 12;
const lerp = (a, b, t) => a + (b - a) * t;
const hex2 = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");

export const model = {
  WHEEL, HARMONY, LIGHT_TABLE, PAINT_TABLE,
  hex: ([r, g, b]) => "#" + hex2(r) + hex2(g) + hex2(b),
  // Additive mixing: add channel by channel, capped at 255.
  addLight(...cols) { return [0, 1, 2].map((i) => Math.min(255, cols.reduce((s, c) => s + c[i], 0))); },
  lightName(r, g, b) { return LIGHT_TABLE[(r >= 128 ? "r" : "") + (g >= 128 ? "g" : "") + (b >= 128 ? "b" : "")]; },
  // RYB (0..1 each) -> RGB (0..255) by trilinear interpolation of the cube corners.
  rybToRgb(R, Y, B) {
    const out = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const c = (r, y, b) => CUBE[`${r}${y}${b}`][i];
      const x0 = lerp(c(0, 0, 0), c(1, 0, 0), R), x1 = lerp(c(0, 0, 1), c(1, 0, 1), R), x2 = lerp(c(0, 1, 0), c(1, 1, 0), R), x3 = lerp(c(0, 1, 1), c(1, 1, 1), R);
      out[i] = Math.round(255 * lerp(lerp(x0, x2, Y), lerp(x1, x3, Y), B));
    }
    return out;
  },
  // Mix paint drops { red, yellow, blue, white, black } -> RGB.
  mixPaint(d) {
    const r = d.red || 0, y = d.yellow || 0, b = d.blue || 0, w = d.white || 0, k = d.black || 0, col = r + y + b, all = col + w + k;
    if (!all) return [255, 255, 255];
    const mx = Math.max(r, y, b) || 1;
    const base = col ? model.rybToRgb(r / mx, y / mx, b / mx) : [128, 128, 128];
    const wf = w / all, kf = k / all, cf = col / all;
    if (!col) return [0, 1, 2].map(() => Math.round(255 * w / (w + k)));
    return base.map((v) => Math.round(v * cf + 255 * wf + 0 * kf));
  },
  // Name of a paint mix from the drop counts.
  paintName(d) {
    const r = d.red || 0, y = d.yellow || 0, b = d.blue || 0, w = d.white || 0, k = d.black || 0;
    let name;
    const present = [["red", r], ["yellow", y], ["blue", b]].filter((p) => p[1] > 0);
    if (!present.length) return w && k ? "grey" : w ? "white" : k ? "black" : "empty";
    if (present.length === 1) name = present[0][0];
    else if (present.length === 3) name = "brown";
    else {
      const [[n1, a], [n2, c]] = present, key = n1 + "+" + n2;
      const sec = PAINT_TABLE[key];
      name = a >= 2 * c ? (n1 === "red" && n2 === "blue" ? "red-violet" : n1 + "-" + sec) : c >= 2 * a ? (n1 === "red" && n2 === "blue" ? "blue-violet" : n2 === "blue" ? "blue-" + sec : n2 + "-" + sec) : sec;
    }
    return w && k ? "greyish " + name : w ? "light " + name : k ? "dark " + name : name;
  },
  harmony(base, kind) { return HARMONY[kind].map((o) => mod12(base + o)); },
  complement: (i) => mod12(i + 6),
  wheelRgb: (i) => model.rybToRgb(...WHEEL_RYB[mod12(i)]),
  initialState() { return model.describe({ mode: "light", light: { r: 0, g: 0, b: 0 }, drops: { red: 0, yellow: 0, blue: 0, white: 0, black: 0 }, base: 0, harmony: "complementary" }); },
  describe(s) {
    const { r, g, b } = s.light, pr = model.mixPaint(s.drops), hs = model.harmony(s.base, s.harmony);
    return { mode: s.mode, light: { r, g, b }, lightName: model.lightName(r, g, b), lightHex: model.hex([r, g, b]),
      drops: { ...s.drops }, paintName: model.paintName(s.drops), paintHex: model.hex(pr),
      base: s.base, baseName: WHEEL[s.base], harmony: s.harmony, harmonyIdx: hs, harmonyNames: hs.map((i) => WHEEL[i]) };
  },
};

/* ---------- view ---------- */
const ID = "color-mixer";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-tabs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));align-items:start}
.sim-${ID}-svg{width:100%;height:auto;max-height:46vh;border-radius:12px;border:1px solid var(--line);background:var(--panel)}
.sim-${ID}-svg text{font:600 20px system-ui,sans-serif;fill:var(--text)}
.sim-${ID}-ctl{display:grid;gap:8px;background:var(--panel-2);border-radius:12px;padding:10px}
.sim-${ID}-ctl label{display:grid;grid-template-columns:4.5em 1fr 3em;gap:8px;align-items:center}
.sim-${ID}-ctl input[type=range]{width:100%;accent-color:var(--c)}
.sim-${ID}-ctl .btn{background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-sw{display:flex;gap:10px;align-items:center}
.sim-${ID}-sw i{display:inline-block;width:56px;height:56px;border-radius:12px;border:2px solid var(--line);flex:none}
.sim-${ID}-drop{display:grid;grid-template-columns:5.5em auto auto 2em;gap:6px;align-items:center}
.sim-${ID}-drop b::before{content:"";display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:6px;vertical-align:-2px;background:var(--c);border:1px solid var(--line)}
.sim-${ID}-svg .seg{cursor:pointer}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const fresh = () => ({ mode: "light", light: { r: 0, g: 0, b: 0 }, drops: { red: 0, yellow: 0, blue: 0, white: 0, black: 0 }, base: 0, harmony: "complementary" });
  let s = fresh();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const btn = (label, fn, extra = {}) => h("button", { class: "btn sm", type: "button", onclick: fn, ...extra }, label);

  const modes = [["light", "Light (RGB)"], ["paint", "Paint (RYB)"], ["wheel", "Colour wheel"]];
  const tabBtns = modes.map(([m, l]) => btn(l, () => { s.mode = m; changed(); }));
  const panels = {};

  // light panel
  const lsvg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 300 260", role: "img", "aria-label": "Three overlapping spotlights" });
  const sliders = {};
  const lctl = h("div", { class: `sim-${ID}-ctl` });
  for (const [k, name, col] of [["r", "Red", "#ef4444"], ["g", "Green", "#22c55e"], ["b", "Blue", "#3b82f6"]]) {
    const inp = h("input", { type: "range", min: 0, max: 255, step: 1, value: 0, style: `--c:${col}`, "aria-label": `${name} light brightness`, oninput: (e) => { s.light[k] = +e.target.value; changed(); } });
    const out = h("span", {});
    sliders[k] = { inp, out };
    lctl.append(h("label", {}, name, inp, out));
  }
  const lsw = h("div", { class: `sim-${ID}-sw`, "aria-live": "polite" });
  lctl.append(h("div", { class: `sim-${ID}-row` },
    ...[["r", "Red"], ["g", "Green"], ["b", "Blue"]].map(([k, n]) => btn(`${n} on/off`, () => { s.light[k] = s.light[k] >= 128 ? 0 : 255; changed(); })),
    btn("All off", () => { s.light = { r: 0, g: 0, b: 0 }; changed(); })), lsw);
  panels.light = h("div", { class: `sim-${ID}-grid` }, lsvg, lctl);

  // paint panel
  const psvg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 300 220", role: "img", "aria-label": "Paint pot" });
  const pctl = h("div", { class: `sim-${ID}-ctl` });
  const counts = {};
  for (const [k, col] of [["red", "#e11d2e"], ["yellow", "#facc15"], ["blue", "#2563eb"], ["white", "#ffffff"], ["black", "#111111"]]) {
    counts[k] = h("span", {});
    pctl.append(h("div", { class: `sim-${ID}-drop` }, h("b", { style: `--c:${col}` }, k),
      btn("−", () => { s.drops[k] = Math.max(0, s.drops[k] - 1); changed(); }, { "aria-label": `Remove a ${k} drop` }),
      btn("+ drop", () => { s.drops[k] = Math.min(20, s.drops[k] + 1); changed(); }, { "aria-label": `Add a ${k} drop` }), counts[k]));
  }
  const psw = h("div", { class: `sim-${ID}-sw`, "aria-live": "polite" });
  pctl.append(h("div", { class: `sim-${ID}-row` }, btn("Empty the pot", () => { s.drops = fresh().drops; changed(); })), psw);
  panels.paint = h("div", { class: `sim-${ID}-grid` }, psvg, pctl);

  // wheel panel
  const wsvg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "-150 -150 300 300", role: "group", "aria-label": "Colour wheel" });
  const harmBtns = Object.keys(HARMONY).map((k) => btn(k, () => { s.harmony = k; changed(); }));
  const wread = h("div", { "aria-live": "polite" });
  const wctl = h("div", { class: `sim-${ID}-ctl` },
    h("div", { class: `sim-${ID}-row` }, btn("◀", () => { s.base = mod12(s.base - 1); changed(); }, { "aria-label": "Previous colour" }), h("strong", {}, "Base colour"),
      btn("▶", () => { s.base = mod12(s.base + 1); changed(); }, { "aria-label": "Next colour" })),
    h("div", { class: `sim-${ID}-row sim-${ID}-tabs`, role: "group", "aria-label": "Harmony" }, ...harmBtns), wread);
  panels.wheel = h("div", { class: `sim-${ID}-grid` }, wsvg, wctl);

  const reset = btn("Reset", () => { s = fresh(); changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row sim-${ID}-tabs`, role: "group", "aria-label": "Mode" }, ...tabBtns, reset), panels.light, panels.paint, panels.wheel));

  const swatch = (el, hexv, lines) => el.replaceChildren(h("i", { style: `background:${hexv}` }), h("div", {}, ...lines.map((l) => h("div", {}, l))));
  function draw() {
    const st = model.describe(s);
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(modes[i][0] === s.mode)));
    for (const [m, p] of Object.entries(panels)) p.hidden = m !== s.mode;
    if (s.mode === "light") {
      for (const k of ["r", "g", "b"]) { sliders[k].inp.value = s.light[k]; sliders[k].out.textContent = s.light[k]; }
      const { r, g, b } = s.light;
      lsvg.replaceChildren(h("svg:rect", { x: 0, y: 0, width: 300, height: 260, fill: "#000" }),
        h("svg:g", { style: "isolation:isolate" },
          h("svg:circle", { cx: 150, cy: 95, r: 72, fill: `rgb(${r},0,0)`, style: "mix-blend-mode:screen", stroke: "#555", "stroke-width": 1.5 }),
          h("svg:circle", { cx: 105, cy: 170, r: 72, fill: `rgb(0,${g},0)`, style: "mix-blend-mode:screen", stroke: "#555", "stroke-width": 1.5 }),
          h("svg:circle", { cx: 195, cy: 170, r: 72, fill: `rgb(0,0,${b})`, style: "mix-blend-mode:screen", stroke: "#555", "stroke-width": 1.5 })));
      swatch(lsw, st.lightHex, [`All three together: ${st.lightName}`, `${st.lightHex}  = rgb(${r}, ${g}, ${b})`]);
    } else if (s.mode === "paint") {
      for (const k in counts) counts[k].textContent = s.drops[k];
      const total = Object.values(s.drops).reduce((a, b) => a + b, 0);
      psvg.replaceChildren(
        h("svg:path", { d: "M 60 70 L 240 70 L 220 200 L 80 200 Z", fill: "var(--panel-2)", stroke: "var(--text)", "stroke-width": 3 }),
        h("svg:ellipse", { cx: 150, cy: 72, rx: 88, ry: 18, fill: total ? st.paintHex : "var(--panel)", stroke: "var(--text)", "stroke-width": 3 }),
        h("svg:path", { d: "M 64 90 L 236 90 L 220 200 L 80 200 Z", fill: total ? st.paintHex : "transparent", opacity: total ? 1 : 0 }),
        h("svg:text", { x: 150, y: 40, "text-anchor": "middle" }, total ? st.paintName : "Add some drops"));
      const used = Object.entries(s.drops).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(" + ");
      swatch(psw, total ? st.paintHex : "transparent", [`Mix: ${st.paintName}`, used || "The pot is empty."]);
    } else {
      wsvg.replaceChildren();
      const hs = st.harmonyIdx;
      for (let i = 0; i < 12; i++) {
        const a0 = ((i - 0.5) / 12) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 0.5) / 12) * 2 * Math.PI - Math.PI / 2, R = 130, r0 = 62;
        const p = `M ${r0 * Math.cos(a0)} ${r0 * Math.sin(a0)} L ${R * Math.cos(a0)} ${R * Math.sin(a0)} A ${R} ${R} 0 0 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} L ${r0 * Math.cos(a1)} ${r0 * Math.sin(a1)} A ${r0} ${r0} 0 0 0 ${r0 * Math.cos(a0)} ${r0 * Math.sin(a0)} Z`;
        const seg = h("svg:path", { class: "seg", d: p, fill: model.hex(model.wheelRgb(i)), stroke: hs.includes(i) ? "var(--text)" : "var(--panel)", "stroke-width": hs.includes(i) ? 5 : 2,
          role: "button", tabindex: 0, "aria-label": `${WHEEL[i]}${i === s.base ? ", base colour" : ""}` });
        const pick = () => { s.base = i; changed(); };
        seg.addEventListener("click", pick);
        seg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
        wsvg.append(seg);
      }
      const pts = hs.map((i) => { const a = (i / 12) * 2 * Math.PI - Math.PI / 2; return [96 * Math.cos(a), 96 * Math.sin(a)]; });
      if (pts.length > 1) wsvg.append(h("svg:polygon", { points: pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: "var(--text)", "stroke-width": 3, "stroke-dasharray": "6 4" }));
      for (const [x, y] of pts) wsvg.append(h("svg:circle", { cx: x, cy: y, r: 8, fill: "var(--panel)", stroke: "var(--text)", "stroke-width": 3 }));
      wsvg.append(h("svg:text", { x: 0, y: 7, "text-anchor": "middle" }, WHEEL[s.base]));
      harmBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(HARMONY)[i] === s.harmony)));
      wread.replaceChildren(h("div", {}, `${s.harmony[0].toUpperCase() + s.harmony.slice(1)} colours for ${st.baseName}:`), h("strong", {}, st.harmonyNames.join(", ")));
    }
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const lightNames = Object.values(LIGHT_TABLE).filter((x) => x !== "black");
  // 1 light
  {
    const combos = ["rg", "gb", "rb", "rgb"], c = r.pick(combos), nm = { r: "red", g: "green", b: "blue" };
    const ans = LIGHT_TABLE[c];
    out.push(mc(r, `You shine ${[...c].map((k) => nm[k] + " light").join(" and ")} on the same spot. What colour do you see?`, ans, r.shuffle(lightNames.filter((x) => x !== ans).concat(["brown"])),
      ["Light mixing is **additive**: each light adds more brightness.", "Red + green = yellow, green + blue = cyan, red + blue = magenta, all three = white."],
      [`${[...c].map((k) => nm[k]).join(" + ")} light = ${ans}.`], { combo: c }));
  }
  // 2 paint
  {
    const pairs = [["red", "yellow"], ["yellow", "blue"], ["red", "blue"]], [p1, p2] = r.pick(pairs);
    const d = { red: 0, yellow: 0, blue: 0 }; d[p1] = 1; d[p2] = 1;
    const ans = model.paintName(d);
    out.push(mc(r, `What colour do you get when you mix equal amounts of **${p1}** and **${p2}** paint?`, ans, r.shuffle(["orange", "green", "violet", "brown", "white", "cyan"].filter((x) => x !== ans)),
      ["Paint mixing is **subtractive**: each paint soaks up some light.", "The three secondary colours in paint are orange, green and violet."],
      [`${p1} + ${p2} = ${ans}.`], { drops: d }));
  }
  // 3 complement
  {
    const i = r.int(0, 11), ans = WHEEL[model.complement(i)];
    out.push(mc(r, `On the 12-colour wheel, what is the **complementary** colour of **${WHEEL[i]}**?`, ans, r.shuffle(WHEEL.filter((x) => x !== ans)).slice(0, 5),
      ["Complementary colours sit directly opposite each other on the wheel.", "Opposite means 6 steps away on a 12-colour wheel."],
      [`Six steps from ${WHEEL[i]} is ${ans}.`], { base: i }));
  }
  // 4 triad
  {
    const i = r.int(0, 11), tri = model.harmony(i, "triadic").slice(1).map((k) => WHEEL[k]).join(" and ");
    const wrong = [model.harmony(i, "split-complementary"), model.harmony(i, "analogous").filter((k) => k !== i), [mod12(i + 3), mod12(i + 9)], [mod12(i + 2), mod12(i + 6)]]
      .map((a) => a.filter((k) => k !== i).slice(0, 2).map((k) => WHEEL[k]).join(" and "));
    out.push(mc(r, `Which two colours make a **triadic** harmony with **${WHEEL[i]}**?`, tri, wrong,
      ["A triad is three colours evenly spaced around the wheel, like the points of a triangle.", "On a 12-colour wheel they are 4 steps apart."],
      [`4 and 8 steps from ${WHEEL[i]}: ${tri}.`], { base: i }));
  }
  return out;
}

export default {
  id: ID, title: "Colour mixer", area: "arts", category: "color",
  grades: ["k", "1", "2", "3", "4", "5", "6", "7", "8"], icon: "🎨",
  desc: "Mix coloured light and paint side by side, and find complementary, analogous and triadic harmonies on the colour wheel.",
  lesson: `# Two kinds of mixing
**Light adds.** Screens and stage lights start from darkness and add red, green and blue light (RGB). Red and green light together look yellow, and all three make white. This is **additive** mixing.

**Paint takes away.** Each paint absorbs some colours of light and reflects the rest. Artists often use red, yellow and blue (RYB) as primaries: yellow + blue makes green, red + yellow makes orange, red + blue makes violet. Mix all three and you get a muddy brown. This is **subtractive** mixing. Adding white makes a **tint** (lighter); adding black makes a **shade** (darker).

# The colour wheel
The 12-colour wheel holds the primaries, the secondaries between them, and the **tertiaries** (like red-orange) in between those. **Complementary** colours sit opposite each other and look bold side by side. **Analogous** colours are neighbours and feel calm. A **triad** is three colours evenly spaced, like a triangle.`,
  mount,
  challenges: [
    { text: "Make **yellow light** using the spotlights.", check: (s) => s.lightName === "yellow", hint: "Turn red and green all the way up and keep blue off." },
    { text: "Make **white light**.", check: (s) => s.lightName === "white", hint: "All three primaries of light, full brightness." },
    { text: "Mix **green paint**.", check: (s) => s.paintName === "green", hint: "Use the same number of yellow and blue drops." },
    { text: "Make a **tint**: any colour plus white (no black).", check: (s) => s.drops.white > 0 && s.drops.black === 0 && s.drops.red + s.drops.yellow + s.drops.blue > 0, hint: "Try one red drop and one white drop for pink." },
    { text: "Show the **complementary** pair **blue and orange** on the wheel.", check: (s) => s.harmony === "complementary" && s.harmonyNames.includes("blue") && s.harmonyNames.includes("orange"), hint: "Choose blue (or orange) as the base and pick the complementary harmony." },
  ],
  quiz,
};
