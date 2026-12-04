// FreeArithmetic simulation: Ten-frame counting (count, number words, how many more to make 10, make-a-ten addition).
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
   cells: 20 slots (frame 1 = 0..9, frame 2 = 10..19; each frame is 2 rows of 5, filled left to right,
   top row first). A slot holds 0 (empty), 1 (first colour) or 2 (second colour). */
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const empty = () => Array(20).fill(0);
export const model = {
  WORDS,
  word: (n) => WORDS[n] ?? String(n),
  count: (cells, lo = 0, hi = 20) => cells.slice(lo, hi).filter(Boolean).length,
  toTen: (n) => Math.max(0, 10 - n),
  // a + b with a + b > 10: move (10 − a) from b to fill the ten, leaving the rest
  makeTenSplit(a, b) { const give = 10 - a; return { give, rest: b - give, ok: a >= 1 && a <= 10 && b >= 1 && b <= 10 && a + b > 10 }; },
  equation(a, b) { const { rest } = model.makeTenSplit(a, b); return `${a} + ${b} = 10 + ${rest}`; },
  initial: () => ({ frames: 1, cells: empty(), color: 1, sum: null, moved: false, made: [], last: [] }),
  setFrames(S, f) { f = f === 2 ? 2 : 1; const cells = S.cells.slice(); if (f === 1) for (let i = 10; i < 20; i++) cells[i] = 0; return { ...S, frames: f, cells, sum: null, moved: false, last: [] }; },
  setColor: (S, c) => ({ ...S, color: c === 2 ? 2 : 1 }),
  toggle(S, i) {
    if (i < 0 || i >= S.frames * 10) return S;
    const cells = S.cells.slice(); cells[i] = cells[i] ? 0 : S.color;
    return { ...S, cells, sum: null, moved: false, last: [] };
  },
  addOne(S) { const i = S.cells.findIndex((c, k) => !c && k < S.frames * 10); return i < 0 ? S : model.toggle(S, i); },
  removeOne(S) { let i = -1; S.cells.forEach((c, k) => { if (c && k < S.frames * 10) i = k; }); return i < 0 ? S : model.toggle(S, i); },
  clear: (S) => ({ ...S, cells: empty(), sum: null, moved: false, last: [] }),
  // show n counters in order (switches to two frames above 10)
  show(S, n) {
    n = clamp(Math.round(n), 0, 20);
    const cells = empty(); for (let i = 0; i < n; i++) cells[i] = 1;
    return { ...S, frames: n > 10 ? 2 : S.frames, cells, sum: null, moved: false, last: [] };
  },
  // a counters (colour 1) in frame 1 and b counters (colour 2) in frame 2
  setupSum(S, a, b) {
    a = clamp(Math.round(a), 1, 10); b = clamp(Math.round(b), 1, 10);
    const cells = empty(); for (let i = 0; i < a; i++) cells[i] = 1; for (let i = 0; i < b; i++) cells[10 + i] = 2;
    return { ...S, frames: 2, cells, sum: { a, b }, moved: false, last: [] };
  },
  // slide counters from frame 2 into frame 1 until frame 1 holds ten
  makeTen(S) {
    if (!S.sum || S.moved) return S;
    const { a, b } = S.sum, sp = model.makeTenSplit(a, b);
    if (!sp.ok) return S;
    const cells = empty(), last = [];
    for (let i = 0; i < a; i++) cells[i] = 1;
    for (let i = a; i < 10; i++) { cells[i] = 2; last.push(i); }
    for (let i = 0; i < sp.rest; i++) cells[10 + i] = 2;
    const eq = model.equation(a, b);
    return { ...S, cells, moved: true, made: S.made.includes(eq) ? S.made : [...S.made, eq], last };
  },
  snapshot(S) {
    const total = model.count(S.cells, 0, S.frames * 10), f1 = model.count(S.cells, 0, 10), f2 = model.count(S.cells, 10, 20);
    return { frames: S.frames, cells: S.cells.slice(), color: S.color, total, f1, f2, word: model.word(total), toTen: model.toTen(f1),
      sum: S.sum ? { ...S.sum } : null, moved: S.moved, made: S.made.slice(), equation: S.sum ? (S.moved ? model.equation(S.sum.a, S.sum.b) : `${S.sum.a} + ${S.sum.b}`) : null };
  },
  initialState: () => model.initial(),
};

/* ---------- view ---------- */
const ID = "ten-frames";
const COL = { 1: "#ef4444", 2: "#3b82f6" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:4px solid var(--accent);outline-offset:3px}
.sim-${ID}-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.sim-${ID}-big{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;justify-content:center;text-align:center}
.sim-${ID}-big b{font:800 3.2em system-ui,sans-serif;font-variant-numeric:tabular-nums}
.sim-${ID}-big span{font:700 1.6em system-ui,sans-serif}
.sim-${ID}-more{text-align:center;font:700 1.25em system-ui,sans-serif;color:var(--muted)}
.sim-${ID}-eq{text-align:center;font:800 1.7em system-ui,sans-serif;color:var(--accent);overflow-wrap:anywhere}
.sim-${ID}-frames{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));justify-items:center}
.sim-${ID}-frame{display:grid;grid-template-columns:repeat(5,1fr);gap:0;border:4px solid var(--text);border-radius:10px;overflow:hidden;background:var(--panel);width:100%}
.sim-${ID}-cell{aspect-ratio:1;min-width:44px;min-height:44px;border:2px solid var(--line);background:var(--panel);display:grid;place-items:center;padding:0;cursor:pointer;border-radius:0}
.sim-${ID}-cell:hover{background:var(--panel-2)}
.sim-${ID}-dot{width:74%;height:74%;border-radius:50%;box-shadow:inset 0 -4px 0 rgba(0,0,0,.25)}
.sim-${ID}-new .sim-${ID}-dot{animation:sim-${ID}-pop .45s ease-out}
@keyframes sim-${ID}-pop{from{transform:translateX(120%) scale(.6);opacity:.2}to{transform:none;opacity:1}}
@media (prefers-reduced-motion: reduce){.sim-${ID}-new .sim-${ID}-dot{animation:none}}
.sim-${ID}-flab{font-weight:700;text-align:center;margin-bottom:4px}
.sim-${ID}-ctrls{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.sim-${ID}-grp{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:var(--panel-2);border-radius:12px;padding:10px}
.sim-${ID}-grp > b{flex:1 0 100%}
.sim-${ID}-grp button{background:var(--panel);border:1px solid var(--line);min-height:48px;min-width:48px;font-size:1.05em}
.sim-${ID}-wrap button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-grp select{min-height:44px;font-size:1.05em}
.sim-${ID}-grp label{display:flex;gap:6px;align-items:center}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite", role: "status" });
  const readBox = h("input", { type: "checkbox" });
  const speak = (t) => { try { ctx.say && ctx.say(t); } catch (e) { /* speech is optional */ } };
  const tell = () => {
    const d = model.snapshot(S);
    if (d.sum && d.moved) return `${d.equation.replace(/\+/g, "plus").replace("=", "equals")}.`;
    return `${d.total}, ${d.word}.` + (d.f1 < 10 ? ` ${d.toTen} more to make ten.` : d.total > 10 ? ` Ten and ${d.total - 10} more.` : " A full ten!");
  };
  const set = (next, msg) => {
    S = next; draw();
    const t = msg || tell();
    live.textContent = ""; live.textContent = t;
    if (readBox.checked) speak(t);
    ctx.onChange && ctx.onChange();
  };
  const B = (label, fn, aria) => h("button", { class: "btn", type: "button", "aria-label": aria || null, onclick: fn }, label);

  const cells = [];
  const frameEls = [0, 1].map((f) => {
    const grid = h("div", { class: `sim-${ID}-frame`, role: "group" });
    for (let i = 0; i < 10; i++) {
      const k = f * 10 + i;
      const b = h("button", { class: `sim-${ID}-cell`, type: "button", onclick: () => set(model.toggle(S, k)) });
      cells[k] = b; grid.append(b);
    }
    const lab = h("div", { class: `sim-${ID}-flab`, "aria-hidden": "true" });
    return { box: h("div", { style: "width:min(100%,330px)" }, lab, grid), grid, lab };
  });
  const bigNum = h("b", {}), bigWord = h("span", {}), more = h("div", { class: `sim-${ID}-more` }), eq = h("div", { class: `sim-${ID}-eq` });
  const frameBtns = [1, 2].map((f) => h("button", { class: "btn", type: "button", onclick: () => set(model.setFrames(S, f)) }, f === 1 ? "One ten-frame" : "Two ten-frames"));
  const colBtns = [1, 2].map((c) => h("button", { class: "btn", type: "button", style: `border:3px solid ${COL[c]}`, onclick: () => set(model.setColor(S, c), `${c === 1 ? "Red" : "Blue"} counters.`) }, c === 1 ? "🔴 Red" : "🔵 Blue"));
  const opt = (v) => h("option", { value: v }, String(v));
  const aSel = h("select", { class: "input", "aria-label": "First number" }, ...[6, 7, 8, 9].map(opt));
  const bSel = h("select", { class: "input", "aria-label": "Second number" }, ...[2, 3, 4, 5, 6, 7, 8, 9].map(opt));
  aSel.value = 8; bSel.value = 5;
  const makeBtn = B("Make a ten ➜", () => {
    const base = S.sum && !S.moved ? S : model.setupSum(S, +aSel.value, +bSel.value);
    if (base.sum.a + base.sum.b <= 10) { set(base, `${base.sum.a} + ${base.sum.b} is 10 or less, so there is nothing to move.`); return; }
    set(model.makeTen(base));
  });

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-big` }, bigNum, bigWord), more, eq,
    h("div", { class: `sim-${ID}-frames` }, frameEls[0].box, frameEls[1].box),
    h("div", { class: `sim-${ID}-ctrls` },
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Count"), B("+ 1", () => set(model.addOne(S)), "Add one counter"), B("− 1", () => set(model.removeOne(S)), "Take away one counter"), B("Clear", () => set(model.clear(S), "All counters cleared."))),
      h("div", { class: `sim-${ID}-grp`, role: "group", "aria-label": "Frames and colour" }, h("b", {}, "Frames and colour"), frameBtns, colBtns),
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Make a ten"), aSel, h("span", { "aria-hidden": "true" }, "+"), bSel,
        B("Show", () => set(model.setupSum(S, +aSel.value, +bSel.value)), "Show this addition on two ten-frames"), makeBtn),
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Listen"), h("label", {}, readBox, "Read aloud"), B("🔊 Say it", () => speak(tell()), "Say the number aloud"))),
    live));

  function draw() {
    const d = model.snapshot(S);
    frameBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(S.frames === i + 1)));
    colBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(S.color === i + 1)));
    frameEls[1].box.style.display = S.frames === 2 ? "" : "none";
    const anim = !ctx.reducedMotion;
    for (let k = 0; k < 20; k++) {
      const c = S.cells[k], f = k < 10 ? 1 : 2, i = k % 10, b = cells[k];
      b.replaceChildren(c ? h("span", { class: `sim-${ID}-dot`, style: `background:${COL[c]}`, "aria-hidden": "true" }) : "");
      b.classList.toggle(`sim-${ID}-new`, anim && S.last.includes(k));
      b.setAttribute("aria-pressed", String(!!c));
      b.setAttribute("aria-label", `Frame ${f}, ${i < 5 ? "top" : "bottom"} row, box ${(i % 5) + 1}: ${c ? (c === 1 ? "red counter" : "blue counter") : "empty"}`);
    }
    frameEls.forEach((fe, f) => {
      const n = f ? d.f2 : d.f1;
      fe.lab.textContent = `Frame ${f + 1}: ${n}`;
      fe.grid.setAttribute("aria-label", `Ten-frame ${f + 1} has ${n} counter${n === 1 ? "" : "s"}, ${model.toTen(n)} empty`);
    });
    bigNum.textContent = String(d.total); bigWord.textContent = d.word;
    more.textContent = d.f1 < 10 ? `${d.toTen} more to make 10` : d.total > 10 ? `10 and ${d.total - 10} more` : "A full ten!";
    eq.textContent = d.sum ? (d.moved ? d.equation : `${d.equation} = ?  Press Make a ten`) : "";
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const n = r.int(1, 10);
    out.push({ q: "How many counters are on the ten-frame?", a: { kind: "num", value: n }, visual: { type: "tenframe", n },
      hints: ["The top row holds 5.", n > 5 ? "Count 5 for the full top row, then count on." : "Count each counter once."],
      steps: [n > 5 ? `5 on top and ${n - 5} below.` : `${n} on the top row.`, `There are ${n}.`], data: { n } });
  }
  {
    const n = r.int(1, 9);
    out.push({ q: "How many more counters are needed to make 10?", a: { kind: "num", value: 10 - n }, visual: { type: "tenframe", n },
      hints: ["A full ten-frame has 10 boxes.", "Count the empty boxes."],
      steps: [`There are ${n} counters and ${10 - n} empty boxes.`, `${n} + ${10 - n} = 10`], data: { n } });
  }
  {
    const a = r.int(6, 9), b = r.int(11 - a, 9), { give, rest } = model.makeTenSplit(a, b);
    out.push({ q: `Make a ten: $${a} + ${b} = 10 + $ ___`, a: { kind: "num", value: rest }, visual: { type: "tenframe", n: a, n2: b },
      hints: [`$${a}$ needs $${give}$ more to make 10.`, `Take $${give}$ from the $${b}$.`],
      steps: [`$${b} = ${give} + ${rest}$`, `$${a} + ${give} = 10$, so $${a} + ${b} = 10 + ${rest} = ${a + b}$`], data: { a, b } });
  }
  {
    const k = r.int(1, 9);
    out.push({ q: "How many counters in all?", a: { kind: "num", value: 10 + k }, visual: { type: "tenframe", n: 10, n2: k },
      hints: ["One frame is full: that is 10.", `Count on from 10.`],
      steps: [`10 and ${k} more.`, `10 + ${k} = ${10 + k}`], data: { k } });
  }
  {
    const n = r.int(1, 10);
    out.push(mc(r, "Which word names the number of counters?", model.word(n), [model.word(n === 10 ? 9 : n + 1), model.word(n - 1 || 2), model.word(n > 7 ? n - 3 : n + 3)],
      ["Count the counters first.", "Then find the word for that number."],
      [`There are ${n} counters.`, `${n} is written "${model.word(n)}".`], { n }, { visual: { type: "tenframe", n } }));
  }
  return out;
}

export default {
  id: ID, title: "Ten-frame counting", area: "math", category: "counting",
  grades: ["prek", "k", "1"], icon: "🔟",
  desc: "Tap big boxes to fill one or two ten-frames, see the number and its word, find how many more make 10 and slide counters to make a ten (8 + 5 = 10 + 3).",
  lesson: `# A ten-frame
A ten-frame is a box with **2 rows of 5**. Fill it from the left, top row first. Because the rows hold 5, you can see a number without counting one by one: a full top row and 2 more is **7**.

# Make 10
Look at the empty boxes. They tell you **how many more make 10**. If 6 boxes are full, 4 are empty, so $6 + 4 = 10$.

# Teen numbers
Use two ten-frames. Fill the first one (that is **ten**) and put the rest in the second. Ten and 4 more is **fourteen**.

# Make a ten to add
To add $8 + 5$, slide 2 counters from the 5 into the 8 to fill the ten. Now there are 10 and 3 more: $8 + 5 = 10 + 3 = 13$. Press **Make a ten** to watch it happen. Turn on **Read aloud** to hear each number.`,
  topics: ["ten frames", "counting", "counting to 10", "counting to 20", "number words", "make 10", "making ten", "teen numbers", "subitizing", "addition within 20", "number bonds"],
  mount,
  challenges: [
    { text: "Show **7** on one ten-frame.", check: (s) => s.frames === 1 && s.total === 7, hint: "Fill the top row (5), then 2 more." },
    { text: "Fill one whole ten-frame to make **10**.", check: (s) => s.frames === 1 && s.total === 10, hint: "Every box needs a counter." },
    { text: "Show **6** as 5 and 1 more: the full top row and the first box below it.", check: (s) => s.total === 6 && s.cells.slice(0, 6).every(Boolean), hint: "Fill the 5 top boxes, then the bottom-left box." },
    { text: "Use two ten-frames to show **14**: a full ten and 4 more.", check: (s) => s.frames === 2 && s.total === 14 && s.f1 === 10, hint: "Fill frame 1, then put 4 counters in frame 2." },
    { text: "Use **Make a ten** to solve $9 + 4$.", check: (s) => s.made.includes("9 + 4 = 10 + 3"), hint: "Choose 9 and 4, press Show, then press Make a ten." },
  ],
  quiz,
};
