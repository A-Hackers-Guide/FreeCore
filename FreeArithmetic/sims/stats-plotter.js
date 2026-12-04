// FreeArithmetic simulation: Statistics plotter (dot plot, histogram, box plot; mean, median, modes, range, IQR, MAD, outliers).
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
   Quartiles use the "exclusive" method taught in most schools: Q1 is the median of the lower half and
   Q3 the median of the upper half, and when n is odd the overall median is left out of both halves. */
const tidy = (v) => { const x = Math.round(v * 1e9) / 1e9; return x === 0 ? 0 : x; };
const r2 = (v) => tidy(Math.round(v * 100) / 100);
const MAXN = 80, LIM = 9999;
const sortNum = (a) => a.slice().sort((x, y) => x - y);
export const model = {
  MAXN,
  PRESETS: {
    scores: { name: "Quiz scores (out of 10)", data: [6, 7, 7, 8, 8, 8, 9, 9, 10] },
    plants: { name: "Plant heights (cm)", data: [12, 15, 15, 17, 18, 20, 21, 21, 21, 23, 24, 26, 28, 30] },
    reading: { name: "Minutes of reading", data: [10, 15, 20, 20, 25, 30, 30, 30, 35, 40, 45, 120] },
    shoes: { name: "Shoe sizes", data: [4, 5, 5, 5, 6, 6, 7, 7, 7, 8, 9] },
    temps: { name: "Noon temperatures (°C)", data: [-3, -1, 0, 2, 2, 4, 5, 7, 8, 8, 10, 11, 13, 14] },
  },
  clean(v) { v = Number(v); return Number.isFinite(v) && Math.abs(v) <= LIM ? r2(v) : null; },
  parseList(text) { return String(text).split(/[\s,;]+/).filter(Boolean).map((t) => model.clean(t.replace(/[−–]/g, "-"))).filter((v) => v !== null); },
  sorted: sortNum,
  sum: (a) => tidy(a.reduce((s, x) => s + x, 0)),
  mean: (a) => (a.length ? tidy(model.sum(a) / a.length) : null),
  median(a) { if (!a.length) return null; const s = sortNum(a), m = s.length >> 1; return s.length % 2 ? s[m] : tidy((s[m - 1] + s[m]) / 2); },
  // every value with the highest count, only if that count is > 1 (otherwise there is no mode)
  modes(a) {
    const c = new Map(); for (const x of a) c.set(x, (c.get(x) || 0) + 1);
    const top = Math.max(0, ...c.values());
    if (top < 2) return [];
    return [...c].filter(([, n]) => n === top).map(([x]) => x).sort((x, y) => x - y);
  },
  range: (a) => (a.length ? tidy(Math.max(...a) - Math.min(...a)) : null),
  halves(a) { const s = sortNum(a), m = s.length >> 1; return { lower: s.slice(0, m), upper: s.slice(s.length % 2 ? m + 1 : m) }; },
  quartiles(a) {
    if (!a.length) return null;
    if (a.length === 1) return { q1: a[0], q2: a[0], q3: a[0] };
    const { lower, upper } = model.halves(a);
    return { q1: model.median(lower), q2: model.median(a), q3: model.median(upper) };
  },
  iqr(a) { const q = model.quartiles(a); return q ? tidy(q.q3 - q.q1) : null; },
  mad(a) { if (!a.length) return null; const m = model.mean(a); return tidy(a.reduce((s, x) => s + Math.abs(x - m), 0) / a.length); },
  fences(a) { const q = model.quartiles(a); if (!q) return null; const i = q.q3 - q.q1; return { lo: tidy(q.q1 - 1.5 * i), hi: tidy(q.q3 + 1.5 * i) }; },
  outliers(a) { if (a.length < 4) return []; const f = model.fences(a); return sortNum(a.filter((x) => x < f.lo || x > f.hi)); },
  // whisker ends: the most extreme values that are not outliers
  whiskers(a) { const o = new Set(model.outliers(a)), rest = sortNum(a.filter((x) => !o.has(x))); return rest.length ? { lo: rest[0], hi: rest[rest.length - 1] } : null; },
  // bins [lo, lo + w), [lo + w, lo + 2w) ... starting at a multiple of w; null when there would be too many bins
  histogram(a, w) {
    if (!a.length || !(w > 0)) return null;
    const start = tidy(Math.floor(Math.min(...a) / w) * w), nb = Math.floor(tidy((Math.max(...a) - start) / w)) + 1;
    if (nb > 60) return null;
    const bins = [];
    for (let i = 0; i < nb; i++) bins.push({ lo: tidy(start + i * w), hi: tidy(start + (i + 1) * w), count: 0 });
    for (const x of a) bins[Math.min(nb - 1, Math.floor(tidy((x - start) / w)))].count++;
    return bins;
  },
  BINS: [0.5, 1, 2, 5, 10, 20, 50],
  initial: () => ({ data: model.PRESETS.scores.data.slice(), view: "dot", bin: 1, preset: "scores" }),
  add(S, v) { v = model.clean(v); return v === null || S.data.length >= MAXN ? S : { ...S, data: [...S.data, v], preset: null }; },
  addMany(S, list) { return list.reduce((s, v) => model.add(s, v), S); },
  removeValue(S, v) { const i = S.data.lastIndexOf(model.clean(v)); if (i < 0) return S; const d = S.data.slice(); d.splice(i, 1); return { ...S, data: d, preset: null }; },
  undo: (S) => ({ ...S, data: S.data.slice(0, -1), preset: null }),
  clear: (S) => ({ ...S, data: [], preset: null }),
  load: (S, key) => (model.PRESETS[key] ? { ...S, data: model.PRESETS[key].data.slice(), preset: key } : S),
  setView: (S, view) => (["dot", "hist", "box"].includes(view) ? { ...S, view } : S),
  setBin: (S, bin) => (bin > 0 ? { ...S, bin: tidy(bin) } : S),
  snapshot(S) {
    const a = S.data, q = model.quartiles(a);
    return { data: a.slice(), sorted: sortNum(a), n: a.length, view: S.view, bin: S.bin, preset: S.preset,
      mean: model.mean(a), median: model.median(a), modes: model.modes(a), range: model.range(a),
      q1: q ? q.q1 : null, q3: q ? q.q3 : null, iqr: model.iqr(a), mad: model.mad(a), fences: model.fences(a), outliers: model.outliers(a),
      min: a.length ? Math.min(...a) : null, max: a.length ? Math.max(...a) : null, bins: model.histogram(a, S.bin) };
  },
  initialState: () => model.initial(),
};

/* ---------- view ---------- */
const ID = "stats-plotter";
const COL_DOT = "#8b5cf6", COL_MEAN = "#f59e0b", COL_MED = "#10b981", COL_OUT = "#ef4444";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-wrap button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-ctrls{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}
.sim-${ID}-grp{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-grp > b{flex:1 0 100%}
.sim-${ID}-grp button{background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-grp label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-grp input[type=number]{width:6em}
.sim-${ID}-grp input[type=text]{flex:1 1 150px;min-width:0}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block}
.sim-${ID}-svg text{fill:var(--text);font:600 15px system-ui,sans-serif}
.sim-${ID}-svg .m{fill:var(--muted);font-weight:500;font-size:13px}
.sim-${ID}-stats{display:grid;gap:6px;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
.sim-${ID}-stats > div{background:var(--panel-2);border-radius:10px;padding:6px 10px}
.sim-${ID}-stats b{display:block;font-size:1.25em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sim-${ID}-stats span{color:var(--muted);font-size:.9em}
.sim-${ID}-data{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6;overflow-wrap:anywhere}
`;
const fmt = (v) => (v == null ? "—" : String(r2(v)).replace(/^-/, "−"));

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  let next = 5;
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const summary = () => { const d = model.snapshot(S); return d.n ? `${d.n} values. Mean ${fmt(d.mean)}, median ${fmt(d.median)}, IQR ${fmt(d.iqr)}.` + (d.outliers.length ? ` Outliers: ${d.outliers.map(fmt).join(", ")}.` : "") : "No data."; };
  const set = (nxt, msg) => { S = nxt; draw(); if (msg) announce((typeof msg === "function" ? msg() : msg) + " " + summary()); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || null, onclick: fn }, label);

  const nextIn = h("input", { type: "number", class: "input", step: "any", value: next, "aria-label": "Value to add or remove", oninput: (e) => { const v = model.clean(e.target.value); if (v !== null) next = v; },
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); addNext(); } } });
  const step = (d) => { next = r2(next + d); nextIn.value = next; };
  const addNext = () => { if (S.data.length >= model.MAXN) { announce(`The plotter holds at most ${model.MAXN} values.`); return; } set(model.add(S, next), `Added ${fmt(next)}.`); };
  const listIn = h("input", { type: "text", class: "input", placeholder: "e.g. 3, 5, 5, 8, 12", "aria-label": "Type several values separated by commas or spaces",
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); addList(); } } });
  const addList = () => { const vals = model.parseList(listIn.value); if (!vals.length) { announce("No numbers found. Separate values with commas or spaces."); return; } listIn.value = ""; set(model.addMany(S, vals), `Added ${vals.length} value${vals.length === 1 ? "" : "s"}.`); };
  const presetSel = h("select", { class: "input", "aria-label": "Preset data set", onchange: (e) => { if (e.target.value) set(model.load(S, e.target.value), `Loaded ${model.PRESETS[e.target.value].name}.`); } },
    h("option", { value: "" }, "Choose a preset…"), ...Object.entries(model.PRESETS).map(([k, p]) => h("option", { value: k }, p.name)));
  const views = [["dot", "Dot plot"], ["hist", "Histogram"], ["box", "Box plot"]];
  const viewBtns = views.map(([v, l]) => h("button", { class: "btn sm", type: "button", onclick: () => set(model.setView(S, v), `${l} view.`) }, l));
  const binSel = h("select", { class: "input", onchange: (e) => set(model.setBin(S, +e.target.value), `Bin width ${e.target.value}.`) }, ...model.BINS.map((b) => h("option", { value: b }, String(b))));
  const binLab = h("label", {}, "Bin width", binSel);
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 640 300", role: "img", "aria-label": "Data plot" });
  const stats = h("div", { class: `sim-${ID}-stats` });
  const dataBox = h("div", { class: `sim-${ID}-data` });

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Plot type" }, viewBtns, binLab), svg, stats,
    h("div", { class: `sim-${ID}-ctrls` },
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "One value at a time"), B("−", () => step(-1), "Decrease value by 1"), nextIn, B("+", () => step(1), "Increase value by 1"),
        B("Add", addNext, "Add this value", "btn sm primary"), B("Remove", () => { const before = S.data.length; set(model.removeValue(S, next), () => (S.data.length < before ? `Removed one ${fmt(next)}.` : `${fmt(next)} is not in the data.`)); }, "Remove one copy of this value")),
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Type a list"), listIn, B("Add all", addList, "Add all typed values")),
      h("div", { class: `sim-${ID}-grp` }, h("b", {}, "Data set"), presetSel, B("Undo last", () => set(model.undo(S), "Removed the last value.")), B("Clear all", () => set(model.clear(S), "Data cleared.")))),
    dataBox, live));

  const X0 = 40, XW = 560;
  function axis(lo, hi) {
    if (lo === hi) { lo -= 1; hi += 1; }
    const raw = (hi - lo) / 8, p = Math.pow(10, Math.floor(Math.log10(raw))), stepV = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) || 10 * p;
    const a = Math.floor(lo / stepV) * stepV, b = Math.ceil(hi / stepV) * stepV;
    return { a, b, step: stepV, x: (v) => X0 + ((v - a) / (b - a)) * XW };
  }
  function drawAxis(ax, y) {
    svg.append(h("svg:line", { x1: X0 - 6, y1: y, x2: X0 + XW + 6, y2: y, stroke: "var(--text)", "stroke-width": 2 }));
    for (let v = ax.a; v <= ax.b + ax.step / 2; v += ax.step) {
      const vv = tidy(v), x = ax.x(vv);
      svg.append(h("svg:line", { x1: x, y1: y, x2: x, y2: y + 7, stroke: "var(--text)", "stroke-width": 1.5 }), h("svg:text", { class: "m", x, y: y + 24, "text-anchor": "middle" }, fmt(vv)));
    }
  }
  function draw() {
    const d = model.snapshot(S);
    viewBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(views[i][0] === S.view)));
    binLab.style.display = S.view === "hist" ? "" : "none"; binSel.value = S.bin;
    if (presetSel.value && S.preset !== presetSel.value) presetSel.value = "";
    svg.replaceChildren();
    let desc = "";
    if (!d.n) {
      svg.append(h("svg:text", { x: 320, y: 150, "text-anchor": "middle", class: "m" }, "Add some values to see a plot."));
      desc = "Empty plot: no data yet.";
    } else if (S.view === "dot") {
      const ax = axis(d.min, d.max), y0 = 240, counts = new Map();
      drawAxis(ax, y0);
      const maxStack = Math.max(...d.data.map((x) => d.data.filter((z) => z === x).length));
      const gap = Math.min(22, 200 / maxStack);
      for (const x of d.sorted) {
        const k = counts.get(x) || 0; counts.set(x, k + 1);
        svg.append(h("svg:circle", { cx: ax.x(x), cy: y0 - 12 - k * gap, r: Math.min(8, gap / 2 - 1), fill: d.outliers.includes(x) ? COL_OUT : COL_DOT }));
      }
      const xm = ax.x(d.mean), xd = ax.x(d.median);
      svg.append(h("svg:path", { d: `M${xm} ${y0 + 2} l-8 14 h16z`, fill: COL_MEAN }), h("svg:text", { x: xm, y: 290, "text-anchor": "middle", style: `fill:${COL_MEAN}` }, "mean"),
        h("svg:line", { x1: xd, y1: 20, x2: xd, y2: y0, stroke: COL_MED, "stroke-width": 2, "stroke-dasharray": "5 4" }), h("svg:text", { x: xd + 4, y: 18, style: `fill:${COL_MED}` }, "median"));
      desc = `Dot plot of ${d.n} values from ${fmt(d.min)} to ${fmt(d.max)}. Tallest stack has ${maxStack} dot${maxStack === 1 ? "" : "s"}${d.modes.length ? ` at ${d.modes.map(fmt).join(" and ")}` : ""}.`;
    } else if (S.view === "hist") {
      const bins = d.bins;
      if (!bins) {
        svg.append(h("svg:text", { x: 320, y: 150, "text-anchor": "middle", class: "m" }, "Too many bins: choose a wider bin width."));
        desc = "Histogram not shown: the bin width is too narrow for this data.";
      } else {
        const ax = axis(bins[0].lo, bins[bins.length - 1].hi), y0 = 250, top = Math.max(...bins.map((b) => b.count)), hy = 200 / Math.max(1, top);
        for (let c = 0; c <= top; c += Math.max(1, Math.ceil(top / 5))) svg.append(h("svg:line", { x1: X0, y1: y0 - c * hy, x2: X0 + XW, y2: y0 - c * hy, stroke: "var(--line)" }), h("svg:text", { class: "m", x: X0 - 8, y: y0 - c * hy + 4, "text-anchor": "end" }, String(c)));
        for (const b of bins) {
          const x1 = ax.x(b.lo), x2 = ax.x(b.hi);
          svg.append(h("svg:rect", { x: x1, y: y0 - b.count * hy, width: Math.max(1, x2 - x1), height: b.count * hy, fill: COL_DOT, "fill-opacity": 0.75, stroke: "var(--panel)", "stroke-width": 1.5 }));
          if (b.count) svg.append(h("svg:text", { x: (x1 + x2) / 2, y: y0 - b.count * hy - 6, "text-anchor": "middle" }, String(b.count)));
        }
        drawAxis(ax, y0);
        desc = `Histogram with bin width ${fmt(S.bin)}: ` + bins.map((b) => `${fmt(b.lo)} up to ${fmt(b.hi)}: ${b.count}`).join("; ") + ".";
      }
    } else {
      const f = d.fences, lo = Math.min(d.min, f.lo), hi = Math.max(d.max, f.hi), ax = axis(lo, hi), y0 = 230, yc = 130, w = model.whiskers(d.data);
      drawAxis(ax, y0);
      const X = ax.x;
      svg.append(h("svg:line", { x1: X(w.lo), y1: yc, x2: X(d.q1), y2: yc, stroke: "var(--text)", "stroke-width": 2.5 }), h("svg:line", { x1: X(d.q3), y1: yc, x2: X(w.hi), y2: yc, stroke: "var(--text)", "stroke-width": 2.5 }),
        h("svg:line", { x1: X(w.lo), y1: yc - 18, x2: X(w.lo), y2: yc + 18, stroke: "var(--text)", "stroke-width": 2.5 }), h("svg:line", { x1: X(w.hi), y1: yc - 18, x2: X(w.hi), y2: yc + 18, stroke: "var(--text)", "stroke-width": 2.5 }),
        h("svg:rect", { x: X(d.q1), y: yc - 40, width: Math.max(2, X(d.q3) - X(d.q1)), height: 80, fill: COL_DOT, "fill-opacity": 0.25, stroke: COL_DOT, "stroke-width": 2.5 }),
        h("svg:line", { x1: X(d.median), y1: yc - 40, x2: X(d.median), y2: yc + 40, stroke: COL_MED, "stroke-width": 4 }));
      for (const [v, t] of [[d.q1, "Q1"], [d.median, "median"], [d.q3, "Q3"]]) svg.append(h("svg:text", { x: X(v), y: yc - 50, "text-anchor": "middle", class: "m" }, t));
      for (const v of [f.lo, f.hi]) svg.append(h("svg:line", { x1: X(v), y1: 40, x2: X(v), y2: y0, stroke: COL_OUT, "stroke-width": 1.5, "stroke-dasharray": "4 5", opacity: 0.7 }));
      svg.append(h("svg:text", { x: X(f.hi), y: 34, "text-anchor": "middle", class: "m" }, "fence"));
      for (const o of d.outliers) svg.append(h("svg:circle", { cx: X(o), cy: yc, r: 7, fill: "none", stroke: COL_OUT, "stroke-width": 3 }));
      desc = `Box plot: minimum ${fmt(d.min)}, Q1 ${fmt(d.q1)}, median ${fmt(d.median)}, Q3 ${fmt(d.q3)}, maximum ${fmt(d.max)}. Whiskers reach ${fmt(w.lo)} and ${fmt(w.hi)}.` + (d.outliers.length ? ` Outliers marked: ${d.outliers.map(fmt).join(", ")}.` : " No outliers.");
    }
    svg.setAttribute("aria-label", desc);
    const cell = (label, v, note) => h("div", {}, h("span", {}, label), h("b", {}, v), note ? h("span", {}, note) : "");
    stats.replaceChildren(
      cell("Count n", String(d.n)), cell("Mean", fmt(d.mean)), cell("Median", fmt(d.median)),
      cell("Mode(s)", d.n ? (d.modes.length ? d.modes.map(fmt).join(", ") : "none") : "—"), cell("Range", fmt(d.range)),
      cell("Q1 · Q3", d.n ? `${fmt(d.q1)} · ${fmt(d.q3)}` : "—"), cell("IQR", fmt(d.iqr)), cell("MAD", fmt(d.mad), "mean absolute deviation"),
      cell("Outliers", d.n ? (d.outliers.length ? d.outliers.map(fmt).join(", ") : "none") : "—", d.fences && d.n >= 4 ? `outside ${fmt(d.fences.lo)} to ${fmt(d.fences.hi)}` : ""),
    );
    dataBox.replaceChildren(h("div", {}, h("b", {}, "Sorted data: "), d.n ? d.sorted.map(fmt).join(", ") : "none"),
      h("div", { class: "small muted" }, "Quartiles: Q1 is the median of the lower half and Q3 of the upper half; when n is odd the middle value is left out of both halves. Outliers: below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR (needs at least 4 values)."));
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
const list = (a) => a.join(", ");
function quiz(r) {
  const out = [];
  {
    // deviations from a whole-number mean m that sum to 0, so the mean is exactly m
    const n = r.pick([4, 5, 6]), m = r.int(6, 15);
    let dev = [];
    for (let t = 0; t < 40; t++) {
      dev = []; for (let i = 0; i < n - 1; i++) dev.push(r.int(-5, 5));
      const last = -dev.reduce((s, x) => s + x, 0);
      if (Math.abs(last) <= 5) { dev.push(last); break; }
    }
    if (dev.length !== n) dev = [-2, -1, 1, 2, 0, 0].slice(0, n);
    const a = dev.map((d) => m + d);
    const mean = model.mean(a);
    out.push({ q: `Find the mean of: $${list(a)}$`, a: { kind: "num", value: mean },
      hints: ["The mean is the sum divided by how many values there are.", `There are $${n}$ values.`],
      steps: [`Sum $= ${model.sum(a)}$`, `Mean $= ${model.sum(a)} \\div ${n} = ${mean}$`], data: { values: a } });
  }
  {
    const n = r.pick([7, 8, 9, 10]), a = []; for (let i = 0; i < n; i++) a.push(r.int(1, 30));
    const s = model.sorted(a), med = model.median(a), m = n >> 1;
    out.push({ q: `Find the median of: $${list(a)}$`, a: { kind: "num", value: med, tol: 1e-9 }, visual: { type: "lineplot", min: Math.min(...a), max: Math.max(...a), values: a },
      hints: ["Put the values in order first.", n % 2 ? "With an odd count, the median is the single middle value." : "With an even count, the median is halfway between the two middle values."],
      steps: [`In order: $${list(s)}$`, n % 2 ? `The middle (value number $${m + 1}$) is $${med}$.` : `The middle two are $${s[m - 1]}$ and $${s[m]}$, so the median is $${med}$.`], data: { values: a } });
  }
  {
    const n = r.pick([7, 8, 9, 11]), a = []; for (let i = 0; i < n; i++) a.push(r.int(2, 40));
    const s = model.sorted(a), { lower, upper } = model.halves(a), q = model.quartiles(a), iqr = model.iqr(a);
    out.push({ q: `Find the interquartile range (IQR) of: $${list(a)}$\n(Use the medians of the lower and upper halves; if there is an odd number of values, leave the median out of both halves.)`, a: { kind: "num", value: iqr, tol: 1e-9 },
      hints: ["Sort the data and split it into a lower half and an upper half.", "IQR = Q3 − Q1."],
      steps: [`In order: $${list(s)}$`, `Lower half $${list(lower)}$ so $Q_1 = ${q.q1}$; upper half $${list(upper)}$ so $Q_3 = ${q.q3}$.`, `IQR $= ${q.q3} - ${q.q1} = ${iqr}$`], data: { values: a } });
  }
  {
    const m = r.int(5, 20), dev = r.pick([[-3, -1, 1, 3], [-4, 0, 1, 3], [-2, -2, 1, 3], [-5, 1, 2, 2], [-6, -2, 3, 5]]), a = r.shuffle(dev.map((d) => m + d));
    const mad = model.mad(a);
    out.push({ q: `Find the mean absolute deviation (MAD) of: $${list(a)}$`, a: { kind: "num", value: mad, tol: 1e-9 },
      hints: [`First find the mean: it is $${m}$.`, "Find how far each value is from the mean (ignore signs), then average those distances."],
      steps: [`Mean $= ${model.sum(a)} \\div 4 = ${m}$`, `Distances: $${list(a.map((x) => Math.abs(x - m)))}$`, `MAD $= ${a.reduce((s, x) => s + Math.abs(x - m), 0)} \\div 4 = ${mad}$`], data: { values: a } });
  }
  {
    const base = r.pick([[4, 5, 5, 6, 7], [10, 11, 12, 12, 13], [20, 21, 23, 24, 24]]), big = base[4] * 10;
    out.push(mc(r, `The data $${list(base)}$ gets one new value, $${big}$. Which measure of centre changes the most?`, "the mean", ["the median", "the mode"],
      ["An outlier pulls on every calculation that uses the actual sizes of the values.", "The median only depends on the middle position."],
      [`Mean before $${model.mean(base)}$, after $${r2(model.mean([...base, big]))}$. Median before $${model.median(base)}$, after $${model.median([...base, big])}$.`, "So the mean changes the most: it is not resistant to outliers."], { base, big }));
  }
  return out;
}

export default {
  id: ID, title: "Statistics plotter", area: "math", category: "data",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"], icon: "📊",
  desc: "Type or tap in data and watch the mean, median, modes, range, IQR, MAD and 1.5 × IQR outliers update live on a dot plot, histogram or box plot.",
  lesson: `# Centre: mean, median, mode
The **mean** is the sum divided by the count, the balance point of the data. The **median** is the middle value once the data is sorted (the average of the two middle values when the count is even). A **mode** is a value that appears most often; a data set can have no mode, one mode or several.

# Spread: range, IQR, MAD
The **range** is maximum minus minimum. The **quartiles** split sorted data into quarters. Here $Q_1$ is the median of the lower half and $Q_3$ the median of the upper half, and when the count is odd the middle value is left out of both halves. The **interquartile range** is $Q_3 - Q_1$, the spread of the middle half. The **mean absolute deviation (MAD)** is the average distance of the values from the mean.

# Outliers
A common rule flags a value as an **outlier** if it is below $Q_1 - 1.5 \\times IQR$ or above $Q_3 + 1.5 \\times IQR$. Outliers drag the mean and range a lot, but the median and IQR hardly move, so they are called **resistant**.

# Three pictures
A **dot plot** shows every value. A **histogram** groups values into bins of equal width (try changing the width). A **box plot** shows the five-number summary: minimum, $Q_1$, median, $Q_3$ and maximum, with outliers drawn as circles. Load a preset or type your own data and experiment.`,
  topics: ["statistics", "mean", "median", "mode", "range", "interquartile range", "quartiles", "mean absolute deviation", "outliers", "dot plot", "histogram", "box plot", "five-number summary", "measures of center", "measures of spread"],
  mount,
  challenges: [
    { text: "Build a data set of at least **5** values whose **mean is exactly 10**.", check: (s) => s.n >= 5 && s.mean === 10, hint: "Clear the data, then add values that balance around 10, e.g. 8, 9, 10, 11, 12." },
    { text: "Make the **median 7** using an **even** number of values (at least 4).", check: (s) => s.n >= 4 && s.n % 2 === 0 && s.median === 7, hint: "With an even count the median is the average of the two middle values, e.g. 2, 6, 8, 20." },
    { text: "Make a data set with exactly **two modes**.", check: (s) => s.modes.length === 2, hint: "Two different values must tie for the most copies, e.g. 3, 3, 5, 8, 8." },
    { text: "Add an **outlier** that the 1.5 × IQR rule flags (at least 5 values).", check: (s) => s.n >= 5 && s.outliers.length >= 1, hint: "Add a value far above the others, such as 40 to the quiz scores." },
    { text: "Show a **histogram** with **bin width 2** of at least **10** values.", check: (s) => s.view === "hist" && s.bin === 2 && s.n >= 10, hint: "Load the plant heights, choose Histogram, then set bin width 2." },
    { text: "Make the **IQR 0** with at least 6 values that are **not all the same**.", check: (s) => s.n >= 6 && s.iqr === 0 && s.range > 0, hint: "If most values are equal, both halves can have the same median: try 5, 5, 5, 5, 5, 9." },
  ],
  quiz,
};
