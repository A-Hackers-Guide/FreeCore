// FreeArithmetic simulation: Sorting algorithm lab (watch bubble, selection, insertion, merge and quicksort step
// by step with counters, then "be the computer" and choose the swaps yourself).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng } from "../engine/rng.js";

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

/* ---------- algorithms (pure): each returns a list of steps plus counts ----------
   step = { t: "cmp", i, j } compare positions i and j
        | { t: "swap", i, j } exchange positions i and j
        | { t: "set", i, v } write value v at position i (merge sort copies values back from a helper list)
   Variants: bubble = classic (every pass runs to the unsorted end, no early exit): n(n-1)/2 comparisons always.
   selection = swap only when the minimum is not already in place. insertion = adjacent swaps, stops at the first
   element that is not bigger. merge = top-down, middle = floor((lo+hi)/2). quick = Lomuto partition, last element pivot. */
function bubble(a) {
  const st = [], n = a.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1 - i; j++) { st.push({ t: "cmp", i: j, j: j + 1 }); if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; st.push({ t: "swap", i: j, j: j + 1 }); } }
  return st;
}
function selection(a) {
  const st = [], n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) { st.push({ t: "cmp", i: m, j }); if (a[j] < a[m]) m = j; }
    if (m !== i) { [a[i], a[m]] = [a[m], a[i]]; st.push({ t: "swap", i, j: m }); }
  }
  return st;
}
function insertion(a) {
  const st = [], n = a.length;
  for (let i = 1; i < n; i++) for (let j = i; j > 0; j--) {
    st.push({ t: "cmp", i: j - 1, j });
    if (a[j - 1] > a[j]) { [a[j - 1], a[j]] = [a[j], a[j - 1]]; st.push({ t: "swap", i: j - 1, j }); } else break;
  }
  return st;
}
function merge(a) {
  const st = [];
  (function ms(lo, hi) {
    if (hi <= lo) return;
    const mid = Math.floor((lo + hi) / 2);
    ms(lo, mid); ms(mid + 1, hi);
    const L = a.slice(lo, mid + 1), R = a.slice(mid + 1, hi + 1);
    let i = 0, j = 0, k = lo;
    while (i < L.length && j < R.length) {
      st.push({ t: "cmp", i: k, j: mid + 1 + j });
      const v = L[i] <= R[j] ? L[i++] : R[j++];
      a[k] = v; st.push({ t: "set", i: k, v }); k++;
    }
    while (i < L.length) { a[k] = L[i++]; st.push({ t: "set", i: k, v: a[k] }); k++; }
    while (j < R.length) { a[k] = R[j++]; st.push({ t: "set", i: k, v: a[k] }); k++; }
  })(0, a.length - 1);
  return st;
}
function quick(a) {
  const st = [];
  (function qs(lo, hi) {
    if (lo >= hi) return;
    const p = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      st.push({ t: "cmp", i: j, j: hi });
      if (a[j] < p) { if (i !== j) { [a[i], a[j]] = [a[j], a[i]]; st.push({ t: "swap", i, j }); } i++; }
    }
    if (i !== hi) { [a[i], a[hi]] = [a[hi], a[i]]; st.push({ t: "swap", i, j: hi }); }
    qs(lo, i - 1); qs(i + 1, hi);
  })(0, a.length - 1);
  return st;
}
const ALGS = {
  bubble: { name: "Bubble sort", fn: bubble, best: "O(n²) in this classic version (O(n) if it stops after a pass with no swaps)", avg: "O(n²)", worst: "O(n²)", extra: "O(1)" },
  selection: { name: "Selection sort", fn: selection, best: "O(n²)", avg: "O(n²)", worst: "O(n²)", extra: "O(1)" },
  insertion: { name: "Insertion sort", fn: insertion, best: "O(n)", avg: "O(n²)", worst: "O(n²)", extra: "O(1)" },
  merge: { name: "Merge sort", fn: merge, best: "O(n log n)", avg: "O(n log n)", worst: "O(n log n)", extra: "O(n)" },
  quick: { name: "Quicksort", fn: quick, best: "O(n log n)", avg: "O(n log n)", worst: "O(n²) (e.g. already sorted, with a last-element pivot)", extra: "O(log n) stack" },
};
const KINDS = { random: "Random", nearly: "Nearly sorted", reversed: "Reversed" };

/* ---------- model (pure) ---------- */
const isSorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);
const applyStep = (arr, st) => {
  if (st.t === "swap") [arr[st.i], arr[st.j]] = [arr[st.j], arr[st.i]];
  else if (st.t === "set") arr[st.i] = st.v;
};
export const model = {
  ALGS, KINDS, isSorted,
  trace(alg, input) {
    const a = input.slice(), steps = ALGS[alg].fn(a);
    return { steps, out: a, comparisons: steps.filter((x) => x.t === "cmp").length, swaps: steps.filter((x) => x.t === "swap" || x.t === "set").length };
  },
  // distinct values 1..n scaled, arranged by kind
  makeArray(kind, n, seed) {
    const r = makeRng(seed), base = Array.from({ length: n }, (_, i) => (i + 1) * 5);
    if (kind === "reversed") return base.reverse();
    if (kind === "nearly") {
      const a = base.slice(), k = Math.max(1, Math.round(n / 8));
      for (let t = 0; t < k; t++) { const i = r.int(0, n - 2); [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
      if (isSorted(a)) [a[0], a[1]] = [a[1], a[0]];
      return a;
    }
    const a = r.shuffle(base.slice());
    if (isSorted(a)) [a[0], a[n - 1]] = [a[n - 1], a[0]];
    return a;
  },
  bubblePass(a) { const b = a.slice(); for (let j = 0; j < b.length - 1; j++) if (b[j] > b[j + 1]) [b[j], b[j + 1]] = [b[j + 1], b[j]]; return b; },
  initialState: () => model.load({ alg: "bubble", kind: "random", n: 10, seed: 1, finished: [], finishedBig: [], mode: "watch", you: null, youPerfect: [], youDone: [] }),
  load(s) {
    const initial = model.makeArray(s.kind, s.n, s.seed);
    return { ...s, initial, arr: initial.slice(), steps: model.trace(s.alg, initial).steps, pos: 0, comps: 0, swaps: 0, hi: null };
  },
  set: (s, patch) => model.load({ ...s, ...patch }),
  step(s, k = 1) {
    if (s.pos >= s.steps.length) return s;
    const arr = s.arr.slice();
    let { pos, comps, swaps, hi } = s;
    for (let t = 0; t < k && pos < s.steps.length; t++) {
      const st = s.steps[pos++];
      applyStep(arr, st);
      if (st.t === "cmp") comps++; else swaps++;
      hi = st;
    }
    const n = { ...s, arr, pos, comps, swaps, hi };
    if (pos >= s.steps.length) {
      const key = `${s.alg}:${s.kind}`;
      if (!n.finished.includes(key)) n.finished = [...n.finished, key];
      if (s.n >= 16 && !n.finishedBig.includes(s.alg)) n.finishedBig = [...n.finishedBig, s.alg];
      n.hi = null;
    }
    return n;
  },
  finish: (s) => model.step(s, Infinity),
  // "you be the computer" (bubble: decide swap or keep for each pair; selection: pick the smallest remaining bar)
  startYou(s, alg, seed = s.seed) {
    const arr = model.makeArray(s.kind === "nearly" ? "random" : s.kind, Math.min(s.n, 8), seed);
    return { ...s, mode: "you", you: { alg, arr, i: 0, j: 0, mistakes: 0, correct: 0, done: false, last: null } };
  },
  youNeed(y) { // the correct next move
    if (y.alg === "bubble") return y.arr[y.j] > y.arr[y.j + 1] ? "swap" : "keep";
    let m = y.i; for (let k = y.i + 1; k < y.arr.length; k++) if (y.arr[k] < y.arr[m]) m = k; return m;
  },
  youMove(s, move) {
    const y = s.you; if (!y || y.done) return s;
    const need = model.youNeed(y), arr = y.arr.slice(), n = arr.length;
    if (move !== need) return { ...s, you: { ...y, mistakes: y.mistakes + 1, last: "wrong" } };
    let { i, j } = y;
    if (y.alg === "bubble") {
      if (move === "swap") [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
      j++; if (j >= n - 1 - i) { i++; j = 0; }
    } else { [arr[i], arr[move]] = [arr[move], arr[i]]; i++; }
    const done = i >= n - 1;
    const ns = { ...s, you: { ...y, arr, i, j, correct: y.correct + 1, done, last: "right" } };
    if (done) {
      if (!ns.youDone.includes(y.alg)) ns.youDone = [...ns.youDone, y.alg];
      if (y.mistakes === 0 && !ns.youPerfect.includes(y.alg)) ns.youPerfect = [...ns.youPerfect, y.alg];
    }
    return ns;
  },
  snapshot(s) {
    const y = s.you;
    return { alg: s.alg, kind: s.kind, n: s.n, pos: s.pos, total: s.steps.length, done: s.pos >= s.steps.length, sorted: isSorted(s.arr), comps: s.comps, swaps: s.swaps,
      finished: s.finished.slice(), finishedBig: s.finishedBig.slice(), mode: s.mode,
      you: y ? { alg: y.alg, i: y.i, j: y.j, done: y.done, mistakes: y.mistakes, correct: y.correct, arr: y.arr.slice() } : null,
      youPerfect: s.youPerfect.slice(), youDone: s.youDone.slice() };
  },
};

/* ---------- view ---------- */
const ID = "sort-lab";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-svg{width:100%;height:auto;display:block;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-svg rect{transition:height .15s,y .15s}
.sim-${ID}-svg.still rect{transition:none}
.sim-${ID}-svg text{font:600 12px system-ui,sans-serif;fill:var(--text)}
.sim-${ID}-ctl{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));background:var(--panel-2);border-radius:12px;padding:10px}
.sim-${ID}-ctl label{display:grid;gap:2px}
.sim-${ID}-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}
.sim-${ID}-stats div{background:var(--panel-2);border-radius:10px;padding:8px;text-align:center}
.sim-${ID}-stats b{display:block;font-size:1.4em;color:var(--accent)}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-picks{display:flex;flex-wrap:wrap;gap:4px}
.sim-${ID}-picks button{min-width:44px}
.sim-${ID}-tbl{border-collapse:collapse;width:100%;font-size:.9em}
.sim-${ID}-tbl th,.sim-${ID}-tbl td{border-bottom:1px solid var(--line);padding:4px;text-align:left}
.sim-${ID}-scroll{overflow-x:auto}
.sim-${ID}-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
`;
const C_BAR = "var(--accent)", C_CMP = "#f59e0b", C_SWAP = "#ef4444", C_DONE = "#10b981";

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const reduced = !!ctx.reducedMotion;
  let s = model.set(model.initialState(), { seed: (Math.random() * 1e9) >>> 0 });
  let timer = 0, speed = 250;
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite" });
  const say = (t) => { live.textContent = t; };
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const stop = () => { if (timer) clearInterval(timer); timer = 0; };
  const sel = (label, opts, val, fn) => { const e = h("select", { class: "input sm", "aria-label": label }, Object.entries(opts).map(([k, v]) => h("option", { value: k }, typeof v === "string" ? v : v.name))); e.value = val; e.addEventListener("change", () => fn(e.value)); return h("label", {}, label, e); };
  const algSel = sel("Algorithm", ALGS, s.alg, (v) => { stop(); s = model.set(s, { alg: v, mode: "watch" }); changed(); say(`${ALGS[v].name} loaded.`); });
  const kindSel = sel("Starting order", KINDS, s.kind, (v) => { stop(); s = model.set(s, { kind: v }); changed(); });
  const nIn = h("input", { type: "range", min: 5, max: 30, step: 1, value: s.n, "aria-label": "Number of bars" });
  const nOut = h("span", {}, String(s.n));
  nIn.addEventListener("input", () => { stop(); s = model.set(s, { n: +nIn.value }); nOut.textContent = nIn.value; changed(); });
  const spIn = h("input", { type: "range", min: 30, max: 800, step: 10, value: 800 - speed + 30, "aria-label": "Playback speed" });
  spIn.addEventListener("input", () => { speed = 830 - +spIn.value; if (timer) { stop(); play(); } });
  const svg = h("svg:svg", { class: `sim-${ID}-svg${reduced ? " still" : ""}`, viewBox: "0 0 600 230", role: "img", "aria-label": "Bars" });
  const stats = h("div", { class: `sim-${ID}-stats` });
  const msg = h("div", { class: `sim-${ID}-box` });
  const playBtn = B(reduced ? "Run to the end" : "▶ Play", () => {
    if (reduced) { s = model.finish(s); changed(); say(`Finished: ${s.comps} comparisons, ${s.swaps} swaps or writes.`); return; }
    if (timer) { stop(); draw(); } else play();
  }, null, "btn sm primary");
  function play() {
    if (s.pos >= s.steps.length) return;
    timer = setInterval(() => {
      s = model.step(s);
      if (s.pos >= s.steps.length) { stop(); changed(); say(`Finished: ${s.comps} comparisons, ${s.swaps} swaps or writes.`); } else draw();
    }, speed);
    draw();
  }
  const stepBtn = B("Step", () => { stop(); s = model.step(s); changed(); describeStep(); });
  const resetBtn = B("Reset", () => { stop(); s = model.set(s, {}); changed(); say("Reset to the starting bars."); });
  const shuffleBtn = B("New bars", () => { stop(); s = model.set(s, { seed: (Math.random() * 1e9) >>> 0 }); changed(); say("New bars."); });
  const youBox = h("div", { class: `sim-${ID}-box` });
  const watchBox = h("div", { class: `sim-${ID}-row` }, stepBtn, playBtn, resetBtn, shuffleBtn, reduced ? null : h("label", {}, "Speed ", spIn));
  const modeBtns = [B("Watch the algorithm", () => { stop(); s = { ...s, mode: "watch" }; changed(); }), B("You be the computer: bubble", () => { stop(); s = model.startYou(s, "bubble", (Math.random() * 1e9) >>> 0); changed(); say("Bubble sort: decide swap or keep for each highlighted pair."); }),
    B("You be the computer: selection", () => { stop(); s = model.startYou(s, "selection", (Math.random() * 1e9) >>> 0); changed(); say("Selection sort: pick the smallest bar in the unsorted part."); })];
  const bigO = h("table", { class: `sim-${ID}-tbl` }, h("thead", {}, h("tr", {}, h("th", {}, "Algorithm"), h("th", {}, "Best"), h("th", {}, "Average"), h("th", {}, "Worst"), h("th", {}, "Extra memory"))),
    h("tbody", {}, Object.values(ALGS).map((a) => h("tr", {}, h("th", {}, a.name), h("td", {}, a.best), h("td", {}, a.avg), h("td", {}, a.worst), h("td", {}, a.extra)))));
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Mode" }, modeBtns),
    h("div", { class: `sim-${ID}-ctl` }, algSel, kindSel, h("label", {}, h("span", {}, "Bars: ", nOut), nIn)),
    svg, stats, watchBox, youBox, msg,
    h("details", {}, h("summary", {}, "Big-O cheat sheet"), h("div", { class: `sim-${ID}-scroll` }, bigO)),
    live));

  function describeStep() {
    const st = s.hi;
    if (!st) { if (s.pos >= s.steps.length) say("Sorted!"); return; }
    if (st.t === "cmp") say(`Compare ${s.arr[st.i]} and ${s.arr[st.j]}.`);
    else if (st.t === "swap") say(`Swap: now ${s.arr[st.i]} and ${s.arr[st.j]}.`);
    else say(`Write ${st.v} at position ${st.i + 1}.`);
  }
  function bars(arr, colorOf) {
    const n = arr.length, w = 580 / n, max = Math.max(...arr), kids = [];
    arr.forEach((v, i) => {
      const bh = (v / max) * 180, x = 10 + i * w;
      kids.push(h("svg:rect", { x: x + 1, y: 200 - bh, width: Math.max(2, w - 2), height: bh, rx: 2, fill: colorOf(i) }));
      if (n <= 16) kids.push(h("svg:text", { x: x + w / 2, y: 218, "text-anchor": "middle" }, String(v)));
    });
    return kids;
  }
  function draw() {
    const d = model.snapshot(s), you = s.mode === "you" && s.you;
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === 0 ? s.mode === "watch" : you && s.you.alg === (i === 1 ? "bubble" : "selection"))));
    watchBox.style.display = you ? "none" : "";
    youBox.style.display = you ? "" : "none";
    playBtn.textContent = reduced ? "Run to the end" : timer ? "⏸ Pause" : "▶ Play";
    if (!you) {
      const st = s.hi, done = d.done;
      svg.replaceChildren(...bars(s.arr, (i) => done ? C_DONE : st && (st.i === i || st.j === i) ? (st.t === "cmp" ? C_CMP : C_SWAP) : C_BAR));
      const what = st ? (st.t === "cmp" ? `Comparing positions ${st.i + 1} and ${st.j + 1}.` : st.t === "swap" ? `Swapped positions ${st.i + 1} and ${st.j + 1}.` : `Wrote ${st.v} at position ${st.i + 1}.`) : "";
      svg.setAttribute("aria-label", `${ALGS[s.alg].name}, ${KINDS[s.kind].toLowerCase()} start. Bars: ${s.arr.join(", ")}. ${done ? "Sorted." : what}`);
      stats.replaceChildren(h("div", {}, h("b", {}, d.comps), "comparisons"), h("div", {}, h("b", {}, d.swaps), s.alg === "merge" ? "writes" : "swaps"),
        h("div", {}, h("b", {}, `${d.pos}/${d.total}`), "steps"), h("div", {}, h("b", {}, d.n), "bars"));
      const A = ALGS[s.alg];
      msg.replaceChildren(h("h4", {}, A.name), h("div", { class: "small" }, `Best ${A.best}; average ${A.avg}; worst ${A.worst}.`),
        h("div", {}, done ? `Sorted in ${d.comps} comparisons and ${d.swaps} ${s.alg === "merge" ? "writes" : "swaps"}. Try another starting order to compare.` : "Orange bars are being compared; red bars were just swapped or written."));
    } else {
      const y = s.you, need = model.youNeed(y);
      svg.replaceChildren(...bars(y.arr, (i) => y.done ? C_DONE : y.alg === "bubble" ? (i === y.j || i === y.j + 1 ? C_CMP : i >= y.arr.length - y.i ? C_DONE : C_BAR) : (i < y.i ? C_DONE : C_BAR)));
      svg.setAttribute("aria-label", `You are sorting with ${ALGS[y.alg].name}. Bars: ${y.arr.join(", ")}. ${y.done ? "Sorted." : y.alg === "bubble" ? `Compare ${y.arr[y.j]} and ${y.arr[y.j + 1]}.` : `Sorted part: first ${y.i} bars.`}`);
      stats.replaceChildren(h("div", {}, h("b", {}, y.correct), "right moves"), h("div", {}, h("b", {}, y.mistakes), "mistakes"), h("div", {}, h("b", {}, y.alg === "bubble" ? y.i + 1 : y.i + 1), y.alg === "bubble" ? "pass" : "position to fill"));
      const K = [h("h4", {}, `You be the computer: ${ALGS[y.alg].name}`)];
      if (y.done) K.push(h("div", {}, y.mistakes ? `Sorted with ${y.mistakes} mistake${y.mistakes > 1 ? "s" : ""}. Try again for a perfect run!` : "Perfect run: you followed the algorithm exactly!"),
        B("Again", () => { s = model.startYou(s, y.alg, (Math.random() * 1e9) >>> 0); changed(); }, null, "btn sm primary"));
      else if (y.alg === "bubble") {
        K.push(h("div", {}, `Is ${y.arr[y.j]} bigger than ${y.arr[y.j + 1]}? Swap the pair if the left bar is bigger, otherwise keep it.`),
          h("div", { class: `sim-${ID}-row` }, B("Swap", () => mv("swap"), `Swap ${y.arr[y.j]} and ${y.arr[y.j + 1]}`, "btn sm primary"), B("Keep", () => mv("keep"), `Keep ${y.arr[y.j]} before ${y.arr[y.j + 1]}`)));
      } else {
        K.push(h("div", {}, `Pick the smallest bar in the unsorted part (positions ${y.i + 1} to ${y.arr.length}); it will swap into position ${y.i + 1}.`),
          h("div", { class: `sim-${ID}-picks`, role: "group", "aria-label": "Unsorted bars" }, y.arr.map((v, k) => k >= y.i ? B(String(v), () => mv(k), `Pick bar ${v} at position ${k + 1}`) : null)));
      }
      if (y.last === "wrong" && !y.done) K.push(h("div", { style: "color:#ef4444;font-weight:700" }, y.alg === "bubble" ? `Not this time: the right move was to ${need}.` : "Not the smallest one: look again."));
      youBox.replaceChildren(...K);
      msg.replaceChildren(h("div", { class: "small" }, y.alg === "bubble" ? "Each pass bubbles the biggest remaining bar to the end (green)." : "Each turn finds the smallest remaining bar and swaps it to the front of the unsorted part."));
    }
  }
  function mv(m) {
    const before = s.you.mistakes; s = model.youMove(s, m); changed();
    say(s.you.done ? "Sorted!" : s.you.mistakes > before ? "Not quite, try again." : "Right.");
  }
  draw();
  return { destroy() { stop(); root.replaceChildren(); }, state: () => model.snapshot(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const n = r.int(4, 12), c = (n * (n - 1)) / 2;
    out.push({ q: `The classic bubble sort (no early stop) sorts a list of ${n} items. How many comparisons does it make?`, a: { kind: "num", value: c }, unit: "comparisons",
      hints: [`Pass 1 compares ${n - 1} pairs, pass 2 compares ${n - 2}, and so on down to 1.`, "Add them: $1 + 2 + \\ldots + (n-1) = \\frac{n(n-1)}{2}$."],
      steps: [`$\\frac{${n} \\times ${n - 1}}{2} = ${c}$ comparisons.`], data: { n } });
  }
  {
    const facts = [
      ["Which algorithm has a **worst case** of $O(n \\log n)$?", "Merge sort", ["Bubble sort", "Insertion sort", "Selection sort"], "Merge sort always splits in half and merges in linear time."],
      ["Which algorithm is fastest, $O(n)$, on a list that is **already sorted**?", "Insertion sort", ["Selection sort", "Classic bubble sort", "Quicksort with a last-element pivot"], "Insertion sort makes one comparison per item when nothing needs to move."],
      ["Which algorithm can slow down to $O(n^2)$ on an already sorted list when it always picks the last element as the pivot?", "Quicksort", ["Merge sort", "Insertion sort", "Selection sort"], "Each partition then removes only one item, so the work is like $n + (n-1) + \\ldots$."],
      ["Which algorithm needs an extra helper list about as long as the input?", "Merge sort", ["Selection sort", "Bubble sort", "Insertion sort"], "Merging two sorted halves copies values into a helper list."],
    ];
    const [q, right, wrongs, why] = r.pick(facts);
    out.push(mc(r, q, right, wrongs, ["Think about what each algorithm does on every pass.", "Look at the Big-O cheat sheet in the lab."], [why, `Answer: ${right}.`], { q }));
  }
  {
    let a; do { a = r.sample([3, 5, 8, 11, 14, 17, 20, 23], 5); } while (isSorted(a));
    const pass = model.bubblePass(a), sorted = a.slice().sort((x, y) => x - y);
    const sel = a.slice(); { let m = 0; for (let k = 1; k < 5; k++) if (sel[k] < sel[m]) m = k; [sel[0], sel[m]] = [sel[m], sel[0]]; }
    const L = (x) => x.join(", ");
    out.push(mc(r, `After **one pass** of bubble sort (compare each neighbouring pair left to right, swapping if the left is bigger), what does ${L(a)} become?`, L(pass), [L(sorted), L(a), L(sel), L(a.slice().reverse())],
      ["Walk left to right comparing neighbours.", "The biggest value always ends up at the far right after one pass."], [`One pass gives ${L(pass)}.`, `The biggest value, ${Math.max(...a)}, is now last.`], { a }));
  }
  {
    const n = r.int(5, 20);
    out.push({ q: `Insertion sort (adjacent swaps) is given a list of ${n} items that is **already sorted**. How many comparisons does it make?`, a: { kind: "num", value: n - 1 }, unit: "comparisons",
      hints: ["Each new item is compared with the one before it.", "If it is not smaller, insertion sort stops at once and moves to the next item."],
      steps: [`Items 2 to ${n} each need one comparison: ${n - 1} comparisons.`, "That is why insertion sort is $O(n)$ on sorted input."], data: { n } });
  }
  return out;
}

export default {
  id: ID, title: "Sorting algorithm lab", area: "cs", category: "algorithms",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"], icon: "📊",
  desc: "Watch bubble, selection, insertion, merge and quicksort sort bars step by step with comparison and swap counters, then be the computer and choose the swaps yourself.",
  topics: ["sorting algorithms", "bubble sort", "selection sort", "insertion sort", "merge sort", "quicksort", "big o notation", "time complexity", "algorithm efficiency", "comparisons and swaps", "divide and conquer", "algorithms"],
  lesson: `# Putting things in order
A **sorting algorithm** is a step-by-step method for arranging items from smallest to largest. Computers can only compare two items at a time, so we measure an algorithm by counting **comparisons** and **swaps** (or writes).

# Five ways to sort
- **Bubble sort** compares neighbours and swaps them if they are out of order; each pass bubbles the biggest remaining item to the end. This lab uses the classic version, which always makes $\\frac{n(n-1)}{2}$ comparisons.
- **Selection sort** finds the smallest remaining item and swaps it to the front.
- **Insertion sort** takes each item and slides it left until it fits, like sorting playing cards in your hand. It is very fast on nearly sorted lists.
- **Merge sort** splits the list in half again and again, then **merges** sorted halves together (divide and conquer).
- **Quicksort** picks a **pivot**, moves smaller items before it and bigger ones after it, then sorts each side.

# Big-O notation
Big-O describes how the work grows as the list gets longer. $O(n^2)$ means doubling the list makes about four times the work; $O(n \\log n)$ grows much more slowly. Bubble, selection and insertion sort are $O(n^2)$ on average; merge sort and quicksort are $O(n \\log n)$ on average. Try 30 bars and compare the counters!

# Be the computer
In **You be the computer** mode you make each decision yourself: swap or keep for bubble sort, or pick the smallest bar for selection sort.`,
  mount,
  challenges: [
    { text: "Run **bubble sort** to the end on a **reversed** list.", check: (s) => s.finished.includes("bubble:reversed"), hint: "Choose Bubble sort and Reversed, then Play (or Run to the end)." },
    { text: "Run **insertion sort** on a **nearly sorted** list and see how few comparisons it needs.", check: (s) => s.finished.includes("insertion:nearly"), hint: "Pick Insertion sort and Nearly sorted, then play it to the end." },
    { text: "With **16 or more bars**, finish both **merge sort** and **quicksort**.", check: (s) => s.finishedBig.includes("merge") && s.finishedBig.includes("quick"), hint: "Set Bars to 16 or more, then run each algorithm to the end." },
    { text: "Be the computer: finish a **bubble sort** with **no mistakes**.", check: (s) => s.youPerfect.includes("bubble"), hint: "Swap only when the left bar of the orange pair is bigger." },
    { text: "Be the computer: finish a **selection sort**.", check: (s) => s.youDone.includes("selection"), hint: "Each turn, pick the smallest bar that is not green yet." },
  ],
  quiz,
};
