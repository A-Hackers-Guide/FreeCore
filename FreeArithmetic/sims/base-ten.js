// FreeArithmetic simulation: Base-ten blocks (place value, regrouping, standard/expanded/word form).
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
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const MAXC = 19; // most blocks allowed in one column (so learners can see "too many" before regrouping)

export const model = {
  value: (b) => 100 * b.h + 10 * b.t + b.o,
  decompose(n) { n = Math.floor(n); return { h: Math.floor(n / 100), t: Math.floor((n % 100) / 10), o: n % 10 }; },
  // Trade 10 ones for a ten and 10 tens for a hundred until every column is 0-9 (hundreds may exceed 9).
  regroup(b) { let { h, t, o } = b; t += Math.floor(o / 10); o %= 10; h += Math.floor(t / 10); t %= 10; return { h, t, o }; },
  tradeUp(b, col) { // one trade: 10 of col -> 1 of the next column; null if impossible
    if (col === "o" && b.o >= 10) return { ...b, o: b.o - 10, t: b.t + 1 };
    if (col === "t" && b.t >= 10) return { ...b, t: b.t - 10, h: b.h + 1 };
    return null;
  },
  breakDown(b, col) { // 1 of col -> 10 of the next lower column; null if impossible
    if (col === "h" && b.h > 0) return { ...b, h: b.h - 1, t: b.t + 10 };
    if (col === "t" && b.t > 0) return { ...b, t: b.t - 1, o: b.o + 10 };
    return null;
  },
  isStandard: (b) => b.o <= 9 && b.t <= 9,
  expanded(n) {
    const d = model.decompose(n), parts = [];
    if (d.h) parts.push(String(d.h * 100)); if (d.t) parts.push(String(d.t * 10)); if (d.o) parts.push(String(d.o));
    return parts.length ? parts.join(" + ") : "0";
  },
  words(n) {
    n = Math.floor(n);
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
    if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + model.words(n % 100) : "");
    return model.words(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + model.words(n % 1000) : "");
  },
  describe(b) {
    const n = model.value(b);
    return { h: b.h, t: b.t, o: b.o, value: n, standard: model.isStandard(b), expanded: model.expanded(n), words: model.words(n) };
  },
  initial: () => ({ h: 1, t: 2, o: 3 }),
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "base-ten";
const COLS = [["h", "Hundreds", "#3b82f6"], ["t", "Tens", "#10b981"], ["o", "Ones", "#f59e0b"]];
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.sim-${ID}-col{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:6px;display:grid;gap:6px;justify-items:center;align-content:start}
.sim-${ID}-col.drop{outline:3px dashed var(--accent)}
.sim-${ID}-col h4{margin:0;font-size:.95em}
.sim-${ID}-count{font-size:1.6em;font-weight:800}
.sim-${ID}-col .btn{background:var(--panel);border:1px solid var(--line);min-width:40px;padding:0 8px;white-space:normal}
.sim-${ID}-btns{display:flex;flex-wrap:wrap;gap:4px;justify-content:center}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:none;user-select:none}
.sim-${ID}-svg text{fill:var(--text);font:600 20px system-ui,sans-serif}
.sim-${ID}-svg .blk{cursor:grab}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.7}
.sim-${ID}-read strong{color:var(--accent);font-size:1.15em}
.sim-${ID}-warn{color:#dc2626;font-weight:700}
.sim-${ID}-target{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-target input{width:6em;min-height:36px;padding:0 8px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--text);font-size:1em}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let b = model.initial();
  let msg = "";
  const changed = (m = "") => { msg = m; draw(); ctx.onChange && ctx.onChange(); };
  const set = (nb, m) => { if (nb) { b = nb; changed(m); } else changed(m || "That trade is not possible right now."); };

  const colEls = {};
  const colsWrap = h("div", { class: `sim-${ID}-cols` });
  for (const [k, name, col] of COLS) {
    const count = h("div", { class: `sim-${ID}-count`, style: `color:${col}`, "aria-live": "polite" });
    const add = h("button", { class: "btn sm", type: "button", "aria-label": `Add one ${name.toLowerCase().slice(0, -1)}`, onclick: () => { if (b[k] < MAXC) set({ ...b, [k]: b[k] + 1 }); } }, "+");
    const rem = h("button", { class: "btn sm", type: "button", "aria-label": `Remove one ${name.toLowerCase().slice(0, -1)}`, onclick: () => { if (b[k] > 0) set({ ...b, [k]: b[k] - 1 }); } }, "−");
    const extra = [];
    if (k !== "o") extra.push(h("button", { class: "btn sm", type: "button", title: "Break one into ten smaller blocks", onclick: () => set(model.breakDown(b, k), k === "h" ? "1 hundred became 10 tens." : "1 ten became 10 ones.") }, "Break 1"));
    if (k !== "h") extra.push(h("button", { class: "btn sm", type: "button", title: "Trade ten blocks for one bigger block", onclick: () => set(model.tradeUp(b, k), k === "o" ? "10 ones became 1 ten." : "10 tens became 1 hundred.") }, "Trade 10"));
    const el = h("div", { class: `sim-${ID}-col`, "data-col": k }, h("h4", {}, name), count, h("div", { class: `sim-${ID}-btns` }, rem, add), h("div", { class: `sim-${ID}-btns` }, extra));
    colEls[k] = { el, count };
    colsWrap.append(el);
  }

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 330", role: "img", "aria-label": "Place value mat with blocks. Drag a block to another column to trade." });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const input = h("input", { type: "number", min: "0", max: "999", value: "", "aria-label": "Number to build", inputmode: "numeric" });
  const build = h("button", { class: "btn sm", type: "button", onclick: () => { const n = Math.max(0, Math.min(999, Math.floor(+input.value || 0))); set(model.decompose(n), `Built ${n}.`); } }, "Build it");
  const regroupAll = h("button", { class: "btn sm", type: "button", onclick: () => set(model.regroup(b), "Regrouped: every column now has 9 or fewer.") }, "Regroup all");
  const clearBtn = h("button", { class: "btn sm", type: "button", onclick: () => set({ h: 0, t: 0, o: 0 }) }, "Clear");
  const reset = h("button", { class: "btn sm", type: "button", onclick: () => set(model.initial()) }, "Reset");
  root.append(h("div", { class: `sim-${ID}-wrap` }, colsWrap, svg,
    h("div", { class: `sim-${ID}-row` }, h("label", { class: `sim-${ID}-target` }, "Number:", input), build, regroupAll, clearBtn, reset), read));

  // geometry of the mat
  const X = { h: 0, t: 200, o: 400 }, W = 200;
  const colAt = (x) => (x < 200 ? "h" : x < 400 ? "t" : "o");
  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  let drag = null;
  function startDrag(e, col) {
    const p = toSvg(e); if (!p) return;
    drag = { col, x0: p.x, y0: p.y, node: e.currentTarget, id: e.pointerId };
    try { svg.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  }
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = toSvg(e); if (!p) return;
    drag.node.setAttribute("transform", `translate(${p.x - drag.x0} ${p.y - drag.y0})`);
    for (const k in colEls) colEls[k].el.classList.toggle("drop", k === colAt(p.x) && k !== drag.col);
  });
  const endDrag = (e) => {
    if (!drag) return; const p = toSvg(e); const from = drag.col; drag = null;
    for (const k in colEls) colEls[k].el.classList.remove("drop");
    if (!p) return draw();
    const to = colAt(p.x), order = ["h", "t", "o"];
    const d = order.indexOf(to) - order.indexOf(from);
    if (d === 1) set(model.breakDown(b, from), from === "h" ? "1 hundred became 10 tens." : "1 ten became 10 ones.");
    else if (d === -1) set(model.tradeUp(b, from), from === "o" ? "10 ones became 1 ten." : "10 tens became 1 hundred.");
    else if (d === 0) draw();
    else changed("Trade one column at a time.");
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", () => { drag = null; draw(); });

  function draw() {
    for (const [k] of COLS) colEls[k].count.textContent = b[k];
    svg.replaceChildren();
    for (const [k, name, col] of COLS) {
      svg.append(h("svg:rect", { x: X[k] + 2, y: 2, width: W - 4, height: 326, rx: 10, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": "6 5" }));
      svg.append(h("svg:text", { x: X[k] + 10, y: 26 }, name));
    }
    const blk = (k, attrs, kids = []) => {
      const g = h("svg:g", { class: "blk" }, h("svg:rect", attrs), kids);
      g.addEventListener("pointerdown", (e) => startDrag(e, k));
      return g;
    };
    // hundreds: 10x10 flats (stacked offset)
    for (let i = 0; i < b.h; i++) {
      const x = X.h + 12 + (i % 2) * 88, y = 40 + Math.floor(i / 2) * 28;
      const kids = [];
      for (let g = 1; g < 10; g++) kids.push(h("svg:line", { x1: x + g * 7.6, y1: y, x2: x + g * 7.6, y2: y + 76, stroke: "rgba(0,0,0,.25)" }), h("svg:line", { x1: x, y1: y + g * 7.6, x2: x + 76, y2: y + g * 7.6, stroke: "rgba(0,0,0,.25)" }));
      svg.append(blk("h", { x, y, width: 76, height: 76, fill: "#3b82f6", stroke: "#1e3a8a", "stroke-width": 1.5 }, kids));
    }
    // tens: rods 10 units tall
    for (let i = 0; i < b.t; i++) {
      const x = X.t + 12 + (i % 10) * 18, y = 40 + Math.floor(i / 10) * 140;
      const kids = [];
      for (let g = 1; g < 10; g++) kids.push(h("svg:line", { x1: x, y1: y + g * 12.4, x2: x + 14, y2: y + g * 12.4, stroke: "rgba(0,0,0,.25)" }));
      svg.append(blk("t", { x, y, width: 14, height: 124, fill: "#10b981", stroke: "#065f46", "stroke-width": 1.5 }, kids));
    }
    // ones: unit cubes in rows of 5
    for (let i = 0; i < b.o; i++) {
      const x = X.o + 16 + (i % 5) * 34, y = 44 + Math.floor(i / 5) * 34;
      svg.append(blk("o", { x, y, width: 26, height: 26, rx: 3, fill: "#f59e0b", stroke: "#92400e", "stroke-width": 1.5 }));
    }
    const d = model.describe(b);
    read.replaceChildren(
      h("div", {}, "Standard form: ", h("strong", {}, String(d.value))),
      h("div", {}, `Expanded form: ${d.expanded}`),
      h("div", {}, `Word form: ${d.words}`),
      h("div", {}, `Blocks: ${b.h} hundreds + ${b.t} tens + ${b.o} ones = ${b.h * 100} + ${b.t * 10} + ${b.o} = ${d.value}`),
      d.standard ? "" : h("div", { class: `sim-${ID}-warn` }, "A column has 10 or more blocks: trade 10 for 1 bigger block to regroup."),
      msg ? h("div", { class: "small muted" }, msg) : "",
    );
  }
  draw();
  return { destroy() { drag = null; root.replaceChildren(); }, state: () => model.describe(b) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const n = r.int(101, 999), d = model.decompose(n), place = r.pick(["hundreds", "tens", "ones"]);
    const digit = place === "hundreds" ? d.h : place === "tens" ? d.t : d.o, mult = place === "hundreds" ? 100 : place === "tens" ? 10 : 1;
    out.push({ q: `What is the **value** of the digit in the ${place} place of $${n}$?`, a: { kind: "num", value: digit * mult },
      visual: { type: "base10", hundreds: d.h, tens: d.t, ones: d.o },
      hints: [`The digit in the ${place} place is $${digit}$.`, `Each ${place.slice(0, -1)} is worth $${mult}$.`],
      steps: [`$${n} = ${model.expanded(n)}$`, `The ${place} digit $${digit}$ is worth $${digit} \\times ${mult} = ${digit * mult}$.`], data: { n, place } });
  }
  {
    const n = r.int(100, 999), d = model.decompose(n);
    out.push({ q: `Write in standard form: $${d.h * 100} + ${d.t * 10} + ${d.o}$`, a: { kind: "num", value: n },
      hints: ["Put each part in its own place: hundreds, tens, ones.", `$${d.h}$ hundreds, $${d.t}$ tens, $${d.o}$ ones.`],
      steps: [`$${d.h * 100} + ${d.t * 10} + ${d.o} = ${n}$`], data: { h: d.h, t: d.t, o: d.o } });
  }
  {
    const h = r.int(1, 6), t = r.int(10, 18), o = r.int(10, 19), v = model.value({ h, t, o }), g = model.regroup({ h, t, o });
    out.push({ q: `What number is shown by **${h} hundreds, ${t} tens and ${o} ones**?`, a: { kind: "num", value: v },
      hints: [`Trade 10 ones for 1 ten: ${o} ones = ${Math.floor(o / 10)} ten and ${o % 10} ones.`, "Then trade 10 tens for 1 hundred if you can."],
      steps: [`$${h} \\times 100 + ${t} \\times 10 + ${o} = ${h * 100} + ${t * 10} + ${o}$`, `After regrouping: ${g.h} hundreds, ${g.t} tens, ${g.o} ones $= ${v}$.`], data: { h, t, o } });
  }
  {
    const n = r.int(101, 999), right = model.words(n);
    const d = model.decompose(n);
    const swapped = d.t !== d.o ? model.words(d.h * 100 + d.o * 10 + d.t) : model.words(n + 10 > 999 ? n - 10 : n + 10);
    const wrongs = [swapped, model.words(n + 1 > 999 ? n - 2 : n + 1), model.words(n >= 200 ? n - 100 : n + 100), model.words(n + 20 > 999 ? n - 20 : n + 20)];
    out.push(mc(r, `Which is the word form of $${n}$?`, right, wrongs,
      ["Read the hundreds first, then the last two digits together.", `$${n} = ${model.expanded(n)}$`],
      [`$${n}$ is read "${right}".`], { n }));
  }
  return out;
}

export default {
  id: ID, title: "Base-ten blocks", area: "math", category: "number",
  grades: ["k", "1", "2", "3", "4"], icon: "🧱",
  desc: "Build numbers with hundreds, tens and ones blocks, trade ten for one, and read standard, expanded and word form.",
  lesson: `# Ten makes the next place
Our number system groups things in **tens**. Ten **ones** cubes join to make one **ten** rod. Ten rods join to make one **hundred** flat. That is why each place is worth ten times the place to its right.

Use + and − in each column (or type a number and press **Build it**). Drag a block into the next column, or use **Trade 10** and **Break 1**, to regroup.

# Three ways to write a number
- **Standard form:** $345$
- **Expanded form:** $300 + 40 + 5$
- **Word form:** three hundred forty-five

# Regrouping
If a column holds 10 or more blocks, the number is still correct, but it is not written in standard form yet. Trade ten blocks for one bigger block until every column has 9 or fewer. Breaking a ten into ten ones is how we "borrow" when subtracting.`,
  mount,
  challenges: [
    { text: "Build **345** with exactly 3 hundreds, 4 tens and 5 ones.", check: (s) => s.h === 3 && s.t === 4 && s.o === 5, hint: "Use + in each column until the counts read 3, 4 and 5." },
    { text: "Show **25** using **15 ones**.", check: (s) => s.value === 25 && s.o === 15, hint: "Start with 2 tens and 5 ones, then break one ten into ten ones." },
    { text: "Show **100** using only **tens** rods (no hundreds flat).", check: (s) => s.value === 100 && s.h === 0 && s.t === 10 && s.o === 0, hint: "Build 100, then press Break 1 in the hundreds column." },
    { text: "Build **407**: a number with a zero in the tens place.", check: (s) => s.h === 4 && s.t === 0 && s.o === 7, hint: "Four hundreds, no tens, seven ones." },
    { text: "Build the number whose word form is **six hundred twelve**.", check: (s) => s.value === 612, hint: "Six hundreds, one ten and two ones." },
  ],
  quiz,
};
