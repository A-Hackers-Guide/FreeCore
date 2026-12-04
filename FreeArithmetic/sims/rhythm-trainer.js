// FreeArithmetic simulation: Rhythm & notation trainer (arts / rhythm). Notation is drawn in SVG by this file.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 5)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;touch-action:none;user-select:none}
${p}view canvas{display:block;width:100%;height:100%}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  let colorCache = null, colorAt = 0;
  const K = {
    P, h,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    colors() {
      const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
      if (colorCache && now - colorAt < 800) return colorCache;
      const cs = getComputedStyle(root);
      const v = (n, d) => (cs.getPropertyValue(n) || "").trim() || d;
      colorCache = { text: v("--text", "#222"), muted: v("--muted", "#777"), panel: v("--panel", "#fff"), panel2: v("--panel-2", "#eee"),
        line: v("--line", "#ccc"), accent: v("--accent", "#2f6fed"), bg: v("--bg", v("--panel", "#fff")) };
      colorAt = now;
      return colorCache;
    },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    // Responsive DPR-aware canvas. aspect = height/width. draw(g, w, h) is called after each resize.
    canvas({ aspect = 0.6, minH = 220, maxH = 620, label = "simulation view", draw }) {
      const cv = h("canvas", { role: "img", "aria-label": label });
      const view = h("div", { class: P + "view" }, cv);
      const g = cv.getContext("2d");
      const C = { el: view, cv, g, w: 300, h: 200, draw };
      const resize = () => {
        const w = Math.max(200, view.clientWidth || 300);
        const hh = Math.round(clamp(w * aspect, minH, Math.max(minH, Math.min(maxH, (typeof innerHeight !== "undefined" ? innerHeight * 0.7 : maxH)))));
        const dpr = Math.min(3, (typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1) * (ctx.lowEnd ? 0.75 : 1);
        view.style.height = hh + "px";
        cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        C.w = w; C.h = hh;
        C.draw && C.draw(g, w, hh);
      };
      C.resize = resize;
      if (typeof ResizeObserver !== "undefined") {
        let last = -1;
        const ro = new ResizeObserver(() => { const w = view.clientWidth; if (w !== last) { last = w; resize(); } });
        ro.observe(view);
        cleanups.push(() => ro.disconnect());
      } else K.on(window, "resize", resize);
      requestAnimationFrame(resize);
      return C;
    },
    // Pointer helper: handlers get canvas-CSS-pixel coordinates.
    pointer(el, { down, move, up }) {
      const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      let active = false;
      K.on(el, "pointerdown", (e) => { const [x, y] = pos(e); if (down && down(x, y, e) !== false) { active = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } e.preventDefault(); } });
      K.on(el, "pointermove", (e) => { const [x, y] = pos(e); if (move) move(x, y, e, active); });
      const end = () => { if (active) { active = false; up && up(); } };
      K.on(el, "pointerup", end); K.on(el, "pointercancel", end);
    },
    // rAF loop with dt (s, capped). Pauses while the page is hidden.
    loop(tick) {
      let raf = 0, last = 0, running = false, hiddenPause = false;
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
        last = t;
        tick(dt);
      };
      const L = {
        get running() { return running; },
        start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); L.onstate && L.onstate(true); },
        stop() { if (!running) return; running = false; cancelAnimationFrame(raf); L.onstate && L.onstate(false); },
        toggle() { running ? L.stop() : L.start(); },
      };
      K.on(document, "visibilitychange", () => {
        if (document.hidden && running) { hiddenPause = true; running = false; cancelAnimationFrame(raf); }
        else if (!document.hidden && hiddenPause) { hiddenPause = false; L.start(); }
      });
      cleanups.push(() => { running = false; hiddenPause = false; cancelAnimationFrame(raf); });
      return L;
    },
    // Play/Pause + Step + Reset row bound to a loop.
    transport(loop, { onStep, onReset, playLabel = "Play", pauseLabel = "Pause" } = {}) {
      const play = K.button(playLabel, () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
      loop.onstate = (on) => { play.textContent = on ? pauseLabel : playLabel; play.setAttribute("aria-pressed", String(on)); };
      const kids = [play];
      if (onStep) kids.push(K.button("Step", () => { loop.stop(); onStep(); K.changed(); }));
      if (onReset) kids.push(K.button("Reset", () => { onReset(); K.changed(); }));
      return h("div", { class: P + "btns" }, kids);
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}
/* ---- end sim kit ---- */

/* =========================== rhythm-trainer: pure model =========================== */
// Note values measured in QUARTER NOTES (q). A dot adds half the value again.
const VALUES = {
  w: { name: "whole", q: 4 },
  h: { name: "half", q: 2 },
  q: { name: "quarter", q: 1 },
  e: { name: "eighth", q: 0.5 },
  s: { name: "sixteenth", q: 0.25 },
};
const VALUE_KEYS = ["w", "h", "q", "e", "s"];
// Time signatures: top = beats in a measure, bottom = the note that gets one beat (4 = quarter, 8 = eighth).
const SIGS = {
  "2/4": { top: 2, bottom: 4 },
  "3/4": { top: 3, bottom: 4 },
  "4/4": { top: 4, bottom: 4 },
  "6/8": { top: 6, bottom: 8, compound: true },
};
const SIG_KEYS = ["2/4", "3/4", "4/4", "6/8"];
const EPS = 1e-9;

function sixteenthsOf(n) { return Math.round(model.quarters(n) * 4); }

export const model = {
  VALUES, VALUE_KEYS, SIGS, SIG_KEYS,
  canDot: (v) => v !== "s",                       // a dotted sixteenth would need 32nd notes
  // Length of one note or rest in quarter notes.
  quarters(n) { const b = VALUES[n.v].q; return n.dot && model.canDot(n.v) ? b * 1.5 : b; },
  // Length of the note that gets one beat, in quarter notes (quarter = 1, eighth = 0.5).
  beatQuarters: (sig) => 4 / SIGS[sig].bottom,
  measureQuarters: (sig) => SIGS[sig].top * 4 / SIGS[sig].bottom,
  measureBeats: (sig) => SIGS[sig].top,
  // Beats a note lasts in a time signature. In 6/8 the beat is the eighth note, so a quarter = 2 beats.
  beatsOf: (n, sig) => model.quarters(n) / model.beatQuarters(sig),
  totalQuarters: (notes) => notes.reduce((s, n) => s + model.quarters(n), 0),
  totalBeats: (notes, sig) => notes.reduce((s, n) => s + model.beatsOf(n, sig), 0),
  status(notes, sig) {
    const d = model.totalQuarters(notes) - model.measureQuarters(sig);
    return d < -EPS ? "under" : d > EPS ? "over" : "exact";
  },
  remainingBeats: (notes, sig) => model.measureBeats(sig) - model.totalBeats(notes, sig),
  canAdd: (notes, n, sig) => model.totalQuarters(notes) + model.quarters(n) <= model.measureQuarters(sig) + EPS,
  noteName(n) { return (n.dot && model.canDot(n.v) ? "dotted " : "") + VALUES[n.v].name + (n.rest ? " rest" : " note"); },
  // Start of each note in quarter notes from the downbeat.
  starts(notes) { const out = []; let p = 0; for (const n of notes) { out.push(p); p += model.quarters(n); } return out; },
  // Is note i a fresh attack? Rests are silent, and a note tied FROM the previous note is held, not struck.
  isAttack(notes, i) {
    const n = notes[i];
    if (!n || n.rest) return false;
    const p = notes[i - 1];
    return !(p && p.tie && !p.rest);
  },
  // Attack times in milliseconds after the downbeat. bpm counts the signature's beat (eighths in 6/8).
  onsets(notes, sig, bpm) {
    const beatMs = 60000 / bpm, bq = model.beatQuarters(sig), st = model.starts(notes), out = [];
    notes.forEach((n, i) => { if (model.isAttack(notes, i)) out.push({ i, ms: (st[i] / bq) * beatMs }); });
    return out;
  },
  // How long a struck note sounds (a tie adds the tied note's length).
  soundingQuarters(notes, i) {
    let q = model.quarters(notes[i]), k = i;
    while (notes[k] && notes[k].tie && notes[k + 1] && !notes[k + 1].rest) { k++; q += model.quarters(notes[k]); }
    return q;
  },
  measureMs: (sig, bpm) => model.measureBeats(sig) * 60000 / bpm,
  // Match taps to expected onsets. Each onset takes the closest unused tap within tol ms.
  grade(expectedMs, taps, tol) {
    const used = new Array(taps.length).fill(false), offsets = [];
    let hits = 0;
    for (const e of expectedMs) {
      let best = -1, bd = Infinity;
      taps.forEach((t, j) => { const d = Math.abs(t - e); if (!used[j] && d <= tol && d < bd) { bd = d; best = j; } });
      if (best >= 0) { used[best] = true; hits++; offsets.push(taps[best] - e); } else offsets.push(null);
    }
    const extras = used.filter((u) => !u).length, misses = expectedMs.length - hits;
    const denom = expectedMs.length + extras;
    const hitOffs = offsets.filter((o) => o != null);
    return {
      hits, misses, extras, offsets,
      score: denom ? Math.round((100 * hits) / denom) : 0,
      meanAbs: hitOffs.length ? hitOffs.reduce((s, o) => s + Math.abs(o), 0) / hitOffs.length : null,
      early: hitOffs.filter((o) => o < 0).length, late: hitOffs.filter((o) => o > 0).length,
    };
  },
  // Counting syllables for every sixteenth of a measure: "1 e & a 2 e & a" in x/4, "1 & 2 & 3 &..." over eighths in 6/8.
  countGrid(sig) {
    const out = [];
    if (SIGS[sig].bottom === 8) for (let b = 1; b <= SIGS[sig].top; b++) out.push(String(b), "&");
    else for (let b = 1; b <= SIGS[sig].top; b++) out.push(String(b), "e", "&", "a");
    return out;
  },
  // The syllable on which note i starts.
  countOf(notes, sig, i) { return model.countGrid(sig)[Math.round(model.starts(notes)[i] * 4)]; },
  countLine(notes, sig) { return notes.map((n, i) => { const c = model.countOf(notes, sig, i); return n.rest ? `(${c})` : c; }); },
  // A random measure that fills the time signature exactly. level 1: whole/half/quarter (6/8: eighth, quarter,
  // dotted quarter, dotted half); level 2 adds eighths and rests; level 3 adds dotted notes, sixteenths and ties.
  randomMeasure(r, sig, level = 1) {
    const six = SIGS[sig].bottom === 8;
    const pool = six
      ? (level <= 1 ? [["q", 0], ["e", 0], ["q", 1], ["h", 1]] : level === 2 ? [["q", 0], ["e", 0], ["q", 1], ["h", 1], ["e", 0], ["q", 0]]
        : [["q", 0], ["e", 0], ["q", 1], ["s", 0], ["e", 1], ["s", 0], ["h", 1]])
      : (level <= 1 ? [["w", 0], ["h", 0], ["q", 0], ["q", 0]] : level === 2 ? [["h", 0], ["q", 0], ["q", 0], ["e", 0], ["e", 0], ["h", 1]]
        : [["h", 0], ["q", 0], ["e", 0], ["e", 0], ["s", 0], ["q", 1], ["e", 1], ["h", 1]]);
    const group = six ? 6 : 4, total = Math.round(model.measureQuarters(sig) * 4);
    for (let attempt = 0; attempt < 40; attempt++) {
      const notes = [];
      let pos = 0, guard = 0;
      while (pos < total && guard++ < 64) {
        const nextBoundary = (Math.floor(pos / group) + 1) * group;
        const cands = pool.filter(([v, d]) => {
          const len = sixteenthsOf({ v, dot: !!d });
          if (pos + len > total) return false;
          // stay readable: off the beat, a note must finish by the next beat
          return pos % group === 0 || pos + len <= nextBoundary;
        });
        if (!cands.length) break;
        const [v, d] = r.pick(cands);
        const n = { v, dot: !!d, rest: false, tie: false };
        if (level >= 2 && notes.length > 0 && r() < 0.18) n.rest = true;
        notes.push(n);
        pos += sixteenthsOf(n);
      }
      if (pos !== total) continue;
      if (level >= 3 && notes.length >= 3 && r() < 0.6) {
        const k = r.int(0, notes.length - 2);
        if (!notes[k].rest && !notes[k + 1].rest) notes[k].tie = true;
      }
      if (notes.filter((n, i) => model.isAttack(notes, i)).length >= 2 || attempt === 39) return notes;
    }
    return [{ v: "q", dot: false, rest: false, tie: false }];
  },
  initialState: () => ({ mode: "tap", sig: "4/4", bpm: 80, level: 1, tol: 120, notes: 0, buildStatus: "under", buildBeats: 0,
    tapRuns: 0, lastScore: null, bestScore: 0, bestBySig: {}, builds: [], countAsked: 0, countRight: 0, countStreak: 0, countBest: 0 }),
  snapshot(S) {
    return {
      mode: S.mode, sig: S.sig, bpm: S.bpm, level: S.level, tol: S.tol,
      notes: S.notes, buildStatus: S.buildStatus, buildBeats: S.buildBeats,
      tapRuns: S.tapRuns, lastScore: S.lastScore, bestScore: S.bestScore, bestBySig: { ...S.bestBySig },
      builds: S.builds.map((b) => ({ ...b })), countAsked: S.countAsked, countRight: S.countRight, countStreak: S.countStreak, countBest: S.countBest,
    };
  },
};

/* =========================== rhythm-trainer: notation drawing (SVG) =========================== */
const SVGNS = "http://www.w3.org/2000/svg";
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) e.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const beatsTxt = (x) => `${fracText(x)} beat${Math.abs(x - 1) < EPS ? "" : "s"}`;
const fracText = (x) => {
  const w = Math.floor(x + EPS), f = x - w;
  const fr = Math.abs(f - 0.5) < EPS ? "½" : Math.abs(f - 0.25) < EPS ? "¼" : Math.abs(f - 0.75) < EPS ? "¾" : f > EPS ? fmt(f, 3).replace(/^0/, "") : "";
  return (w || !fr ? String(w) : "") + fr;
};

// Draws one measure. opts: { active (index), counts (array of labels or null), marks (array of "hit"/"miss" per note) }
function drawMeasure(svgEl, notes, sig, opts = {}) {
  while (svgEl.firstChild) svgEl.firstChild.remove();
  const ink = "var(--text)", acc = "var(--accent)";
  const top = 40, gap = 10, mid = top + 2 * gap;            // staff lines at 40..80, notes on the middle line
  const widths = notes.map((n) => 30 + 16 * Math.pow(sixteenthsOf(n), 0.62));
  const x0 = 78, inner = Math.max(240, widths.reduce((s, w) => s + w, 0) + 20);
  const W = x0 + inner + 16, H = 128;
  svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
  for (let i = 0; i < 5; i++) svgEl.append(sv("line", { x1: 8, x2: W - 8, y1: top + i * gap, y2: top + i * gap, stroke: "var(--muted)", "stroke-width": 1 }));
  // percussion clef + time signature
  svgEl.append(sv("rect", { x: 16, y: mid - 10, width: 4, height: 20, fill: ink }), sv("rect", { x: 24, y: mid - 10, width: 4, height: 20, fill: ink }));
  const [tp, bt] = sig.split("/");
  svgEl.append(sv("text", { x: 50, y: mid - 2, "text-anchor": "middle", "font-size": 22, "font-weight": 800, fill: ink, "font-family": "Georgia, serif" }, tp),
    sv("text", { x: 50, y: mid + 19, "text-anchor": "middle", "font-size": 22, "font-weight": 800, fill: ink, "font-family": "Georgia, serif" }, bt));
  // bar lines (end: double bar)
  svgEl.append(sv("line", { x1: W - 16, x2: W - 16, y1: top, y2: top + 4 * gap, stroke: ink, "stroke-width": 1.5 }),
    sv("line", { x1: W - 10, x2: W - 10, y1: top, y2: top + 4 * gap, stroke: ink, "stroke-width": 4 }));
  // x positions
  const xs = []; let x = x0 + 14;
  widths.forEach((w) => { xs.push(x); x += w; });
  const starts = model.starts(notes).map((q) => Math.round(q * 4));
  const group = SIGS[sig].bottom === 8 ? 6 : 4;
  const flagged = (n) => !n.rest && (n.v === "e" || n.v === "s");
  // beam groups: consecutive flagged notes inside the same beat group
  const beamOf = new Array(notes.length).fill(-1);
  let gid = 0;
  for (let i = 0; i < notes.length; i++) {
    if (!flagged(notes[i])) continue;
    let j = i;
    const g = Math.floor(starts[i] / group);
    while (j + 1 < notes.length && flagged(notes[j + 1]) && Math.floor(starts[j + 1] / group) === g) j++;
    if (j > i) { for (let k = i; k <= j; k++) beamOf[k] = gid; gid++; }
    i = j;
  }
  const stemTop = mid - 36;
  notes.forEach((n, i) => {
    const cx = xs[i], col = opts.active === i ? acc : opts.marks && opts.marks[i] === "miss" ? "#dc2626" : ink;
    const g = sv("g", { "data-i": i });
    if (n.rest) {
      if (n.v === "w") g.append(sv("rect", { x: cx - 8, y: top + gap, width: 16, height: 6, fill: col }));
      else if (n.v === "h") g.append(sv("rect", { x: cx - 8, y: mid - 6, width: 16, height: 6, fill: col }));
      else if (n.v === "q") g.append(sv("path", { d: `M${cx - 3},${mid - 16} l7,8 l-6,7 l7,8 c-6,-3 -10,0 -5,6 c-8,-4 -7,-12 1,-9 l-6,-7 l5,-6 z`, fill: col, stroke: col, "stroke-width": 1.2, "stroke-linejoin": "round" }));
      else {
        const two = n.v === "s";
        g.append(sv("circle", { cx: cx - 3, cy: mid - 6, r: 3, fill: col }), sv("line", { x1: cx + 5, y1: mid - 8, x2: cx - 2, y2: mid + (two ? 16 : 10), stroke: col, "stroke-width": 2.2 }),
          sv("path", { d: `M${cx - 3},${mid - 4} q5,1 8,-4`, fill: "none", stroke: col, "stroke-width": 2 }));
        if (two) g.append(sv("circle", { cx: cx - 5, cy: mid + 3, r: 3, fill: col }), sv("path", { d: `M${cx - 5},${mid + 5} q5,1 8,-4`, fill: "none", stroke: col, "stroke-width": 2 }));
      }
      if (n.dot) g.append(sv("circle", { cx: cx + 12, cy: mid - 5, r: 2.4, fill: col }));
    } else {
      const hollow = n.v === "w" || n.v === "h";
      g.append(sv("ellipse", { cx, cy: mid, rx: n.v === "w" ? 8 : 6.6, ry: 4.8, transform: n.v === "w" ? null : `rotate(-20 ${cx} ${mid})`, fill: hollow ? "none" : col, stroke: col, "stroke-width": hollow ? 2.2 : 1 }));
      if (n.v !== "w") g.append(sv("line", { x1: cx + 6, x2: cx + 6, y1: mid - 1, y2: stemTop, stroke: col, "stroke-width": 1.8 }));
      if (flagged(n) && beamOf[i] < 0) {
        g.append(sv("path", { d: `M${cx + 6},${stemTop} c2,8 12,10 8,22`, fill: "none", stroke: col, "stroke-width": 2.4 }));
        if (n.v === "s") g.append(sv("path", { d: `M${cx + 6},${stemTop + 10} c2,8 12,10 8,22`, fill: "none", stroke: col, "stroke-width": 2.4 }));
      }
      if (n.dot) g.append(sv("circle", { cx: cx + 12, cy: mid - 5, r: 2.4, fill: col }));
    }
    svgEl.append(g);
  });
  // beams
  for (let b = 0; b < gid; b++) {
    const idx = notes.map((_, i) => i).filter((i) => beamOf[i] === b);
    const a = idx[0], z = idx[idx.length - 1];
    svgEl.append(sv("rect", { x: xs[a] + 5.1, y: stemTop, width: xs[z] - xs[a] + 1.8, height: 5, fill: ink }));
    // second beam for sixteenths (stub toward the neighbour when alone)
    idx.forEach((i, k) => {
      if (notes[i].v !== "s") return;
      const nb = idx[k + 1] != null && notes[idx[k + 1]].v === "s" ? idx[k + 1] : null;
      if (nb != null) svgEl.append(sv("rect", { x: xs[i] + 5.1, y: stemTop + 8, width: xs[nb] - xs[i] + 1.8, height: 5, fill: ink }));
      else if (!(k > 0 && notes[idx[k - 1]].v === "s")) {
        const toLeft = k > 0, len = 10;
        svgEl.append(sv("rect", { x: toLeft ? xs[i] + 6.9 - len : xs[i] + 5.1, y: stemTop + 8, width: len, height: 5, fill: ink }));
      }
    });
  }
  // ties
  notes.forEach((n, i) => {
    if (n.tie && !n.rest && notes[i + 1] && !notes[i + 1].rest) {
      const a = xs[i] + 6, b = xs[i + 1] - 6;
      svgEl.append(sv("path", { d: `M${a},${mid + 8} Q${(a + b) / 2},${mid + 20} ${b},${mid + 8}`, fill: "none", stroke: ink, "stroke-width": 2 }));
    }
  });
  // count labels / marks
  if (opts.counts) notes.forEach((n, i) => {
    const t = opts.counts[i];
    if (t != null) svgEl.append(sv("text", { x: xs[i], y: H - 10, "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: opts.active === i ? acc : "var(--muted)", "font-family": "system-ui, sans-serif" }, t));
  });
  if (opts.marks) notes.forEach((n, i) => {
    const m = opts.marks[i];
    if (m) svgEl.append(sv("text", { x: xs[i], y: 22, "text-anchor": "middle", "font-size": 15, "font-weight": 800, fill: m === "hit" ? "#16a34a" : "#dc2626", "font-family": "system-ui, sans-serif" }, m === "hit" ? "✓" : "✗"));
  });
  if (opts.playhead != null) {
    const totalQ = model.measureQuarters(sig), px = x0 + 14 + ((x - (x0 + 14)) * opts.playhead) / totalQ;
    svgEl.append(sv("line", { x1: px - 8, x2: px - 8, y1: top - 8, y2: top + 4 * gap + 8, stroke: acc, "stroke-width": 3, opacity: 0.7 }));
  }
  if (!notes.length) svgEl.append(sv("text", { x: x0 + 20, y: mid + 34, "font-size": 14, fill: "var(--muted)", "font-family": "system-ui, sans-serif" }, "Empty measure: add notes from the palette."));
  return xs;
}

/* =========================== rhythm-trainer: sim =========================== */
const ID = "rhythm-trainer";
export default {
  id: ID,
  title: "Rhythm & notation trainer",
  area: "arts",
  category: "rhythm",
  grades: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🎼",
  desc: "Read rhythms written in real notation, tap them in time with a metronome, build measures that add up, and count them out loud with 1 e & a.",
  topics: ["rhythm", "note values", "time signature", "beats", "whole note", "half note", "quarter note", "eighth note", "sixteenth note", "dotted notes", "rests", "ties", "counting rhythms", "compound meter", "metronome", "tempo"],
  lesson: `# What to try
**Tap it:** choose a time signature, a level and a tempo, then press **Start**. You hear (and see) one measure of count-in clicks, then the measure begins. Tap **TAP** or the **space bar** exactly when each note starts. Rests are silent, and a note joined to the one before it by a **tie** is held, not tapped again. Your score shows how many attacks you hit within the timing window.

**Build it:** pick note values from the palette until the measure is full. The meter tells you how many beats are left, and a note that would overflow the measure is refused.

**Count it:** say the beats aloud. One highlighted note at a time, choose the syllable it starts on.

# Note values
In 4/4 a **whole** note lasts 4 beats, a **half** note 2, a **quarter** note 1, an **eighth** note half a beat and a **sixteenth** note a quarter of a beat. A **dot** adds half of the note's value again: a dotted half note is 2 + 1 = 3 beats, a dotted quarter is 1 + ½ = 1½ beats. **Rests** have the same lengths but are silent. A **tie** joins two notes of the same pitch into one longer sound.

# Time signatures
The top number says how many beats are in each measure; the bottom number says which note gets one beat (4 = quarter note, 8 = eighth note). So 2/4, 3/4 and 4/4 hold 2, 3 and 4 quarter-note beats.

**6/8 is a compound meter.** Here we count the six eighth notes, 1 2 3 4 5 6, so a quarter note lasts 2 beats and a dotted quarter lasts 3. Musicians usually *feel* 6/8 as two big beats, each a dotted quarter split into three eighths, which gives it a lilting, rocking swing.

# Counting
In 4/4 say **1 e & a 2 e & a 3 e & a 4 e & a**: the number is the beat, "&" is the half-way point (the second eighth note) and "e" and "a" are the sixteenth notes in between. In 6/8 say **1 2 3 4 5 6**, adding "&" for sixteenth notes between them.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-staff{width:100%;height:auto;display:block;background:var(--panel-2);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-lamps{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;min-height:30px}
.sim-${ID}-lamp{width:26px;height:26px;border-radius:50%;border:2px solid var(--line);background:var(--panel);display:flex;align-items:center;justify-content:center;font-size:.8em;font-weight:700;color:var(--muted)}
.sim-${ID}-lamp.on{background:var(--accent);border-color:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-lamp.down.on{background:#f59e0b;border-color:#f59e0b;color:#111}
.sim-${ID}-tap{min-height:72px !important;min-width:160px;font-size:1.25em !important;font-weight:800}
.sim-${ID}-meter{height:14px;border-radius:7px;background:var(--panel-2);border:1px solid var(--line);overflow:hidden}
.sim-${ID}-meter span{display:block;height:100%;background:var(--accent)}
.sim-${ID}-grid{display:flex;flex-wrap:wrap;gap:4px}
.sim-${ID}-grid .sim-${ID}-btn{min-width:42px;padding:8px 8px}
.sim-${ID}-sect{display:flex;flex-direction:column;gap:8px}
.sim-${ID}-sect[hidden]{display:none}
.sim-${ID}-big{font-size:1.05em;font-weight:600}
`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    const rngSeed = { v: (Date.now() % 100000) + 7 };
    // tiny local rng for new measures (the model takes any r with pick/int)
    const rnd = () => { rngSeed.v = (rngSeed.v * 1103515245 + 12345) % 2147483648; return rngSeed.v / 2147483648; };
    rnd.pick = (a) => a[Math.floor(rnd() * a.length)];
    rnd.int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

    let tapNotes = model.randomMeasure(rnd, S.sig, S.level);
    let buildNotes = [];
    let countNotes = model.randomMeasure(rnd, S.sig, S.level), countIdx = 0, countRevealed = [];
    let marks = null, active = null, playhead = null;
    let run = null;                 // { kind: "tap"|"listen", t0, end, taps, onsets }
    let raf = 0;

    /* ---- audio (optional) ---- */
    let ac = null;
    function audio() {
      if ((ctx && ctx.soundOn && !ctx.soundOn())) return null; // app-wide mute
      if (ac) return ac;
      try {
        const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        ac = new AC();
      } catch (e) { ac = null; }
      return ac;
    }
    function beep(at, freq, dur, vol) {
      if (!ac) return;
      try {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "square"; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + dur + 0.02);
      } catch (e) { /* ignore */ }
    }
    function tone(at, dur) {
      if (!ac) return;
      try {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "triangle"; o.frequency.value = 523.25;
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.18, at + 0.01); g.gain.setValueAtTime(0.18, at + Math.max(0.02, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + dur + 0.02);
      } catch (e) { /* ignore */ }
    }
    K.cleanup(() => { try { if (ac && ac.close) Promise.resolve(ac.close()).catch(() => {}); } catch (e) { /* ok */ } ac = null; });

    /* ---- shared controls ---- */
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const staff = sv("svg", { class: K.P + "staff", role: "img", "aria-label": "One measure of rhythm notation" });
    const lamps = h("div", { class: K.P + "lamps", "aria-hidden": "true" });
    const modeSel = K.select({ label: "Mode", value: S.mode, options: [["tap", "Tap the rhythm"], ["build", "Build a measure"], ["count", "Count it (1 e & a)"]], onChange: (v) => { stopRun(); S.mode = v; marks = null; showMode(); } });
    const sigSel = K.select({ label: "Time signature", value: S.sig, options: SIG_KEYS.map((k) => [k, k + (k === "6/8" ? " (compound: count 6 eighths)" : "")]), onChange: (v) => { stopRun(); S.sig = v; buildNotes = []; newMeasure(); } });
    const lvlSel = K.select({ label: "Level", value: String(S.level), options: [["1", "1: whole, half, quarter"], ["2", "2: + eighths and rests"], ["3", "3: + dotted, sixteenths, ties"]], onChange: (v) => { stopRun(); S.level = Number(v); newMeasure(); } });
    const bpmS = K.slider({ label: "Tempo (beats per minute)", min: 40, max: 140, step: 5, value: S.bpm, fmt: (v) => v + " BPM", onInput: (v) => { S.bpm = v; } });
    const tolSel = K.select({ label: "Timing window", value: String(S.tol), options: [["180", "Relaxed (±180 ms)"], ["120", "Normal (±120 ms)"], ["70", "Strict (±70 ms)"]], onChange: (v) => { S.tol = Number(v); } });

    function newMeasure() {
      tapNotes = model.randomMeasure(rnd, S.sig, S.level);
      countNotes = model.randomMeasure(rnd, S.sig, S.level); countIdx = 0; countRevealed = [];
      marks = null; msg.textContent = "";
      refresh(); K.changed();
    }

    /* ---- tap mode ---- */
    const tapBtn = K.button("TAP", null, { class: K.P + "btn " + K.P + "tap", "aria-label": "Tap (or press the space bar)" });
    const startBtn = K.button("▶ Start", () => startRun("tap"));
    const listenBtn = K.button("🔊 Listen", () => startRun("listen"));
    const newBtn = K.button("New rhythm", () => { stopRun(); newMeasure(); });
    const hearT = K.toggle({ label: "Play the rhythm while I tap (easier)", checked: false });
    const tapOut = K.readouts([["score", "Last score"], ["best", "Best score"], ["hits", "Hits / notes"], ["off", "Average timing"]]);
    const tapSect = h("div", { class: K.P + "sect" },
      h("div", { class: K.P + "btns" }, startBtn, listenBtn, newBtn), h("div", { class: K.P + "btns" }, tapBtn), hearT.el, tapOut.el);

    function recordTap() {
      if (!run || run.kind !== "tap") return;
      const now = performance.now();
      run.taps.push(now - run.t0);
      if (!ac) { /* visual feedback only */ }
      else beep(ac.currentTime, 1200, 0.03, 0.08);
      tapBtn.setAttribute("aria-pressed", "true");
      setTimeout(() => tapBtn.setAttribute("aria-pressed", "false"), 90);
    }
    K.on(tapBtn, "pointerdown", (e) => { e.preventDefault(); recordTap(); });
    K.on(tapBtn, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) recordTap(); } });
    K.on(document, "keydown", (e) => {
      if (e.key !== " " || e.repeat || !run || run.kind !== "tap") return;
      const t = e.target && e.target.tagName;
      if (t === "INPUT" || t === "SELECT" || t === "TEXTAREA" || e.target === tapBtn) return;
      e.preventDefault(); recordTap();
    });

    function startRun(kind) {
      stopRun();
      const notes = S.mode === "build" ? buildNotes : tapNotes;
      if (!notes.length) { msg.textContent = "Add some notes first."; return; }
      const A = audio();
      try { if (A && A.resume) Promise.resolve(A.resume()).catch(() => {}); } catch (e) { /* ok */ }
      const beatMs = 60000 / S.bpm, beats = model.measureBeats(S.sig);
      const countIn = kind === "tap" ? beats : 0;
      const lead = 250;
      const t0 = performance.now() + lead + countIn * beatMs;
      const onsets = model.onsets(notes, S.sig, S.bpm);
      run = { kind, notes, t0, end: model.measureMs(S.sig, S.bpm), taps: [], onsets, countIn, beatMs, lastBeat: -99 };
      marks = null;
      if (A) {
        const a0 = A.currentTime + (t0 - performance.now()) / 1000;
        for (let b = -countIn; b < beats; b++) beep(a0 + (b * beatMs) / 1000, b % beats === 0 || b === -countIn ? 1760 : 880, 0.05, kind === "tap" || b >= 0 ? 0.12 : 0.12);
        if (kind === "listen" || hearT.get()) {
          const bq = model.beatQuarters(S.sig);
          for (const o of onsets) tone(a0 + o.ms / 1000, Math.max(0.06, ((model.soundingQuarters(notes, o.i) / bq) * beatMs) / 1000 * 0.85));
        }
      } else if (kind === "listen") msg.textContent = "Sound is not available here: watch the highlighted notes and the beat lights.";
      if (kind === "tap") { msg.textContent = `Count-in: ${countIn} clicks, then tap each note.`; try { tapBtn.focus({ preventScroll: true }); } catch (e) { /* ok */ } }
      startBtn.disabled = true; listenBtn.disabled = true;
      raf = requestAnimationFrame(frame);
    }
    function stopRun() {
      cancelAnimationFrame(raf); raf = 0;
      run = null; active = null; playhead = null;
      startBtn.disabled = false; listenBtn.disabled = false;
      setLamp(-1);
      refresh();
    }
    K.cleanup(() => { cancelAnimationFrame(raf); run = null; });

    function frame() {
      if (!run) return;
      raf = requestAnimationFrame(frame);
      const t = performance.now() - run.t0;
      const beat = Math.floor(t / run.beatMs);
      if (beat !== run.lastBeat) { run.lastBeat = beat; setLamp(t < 0 ? (beat + run.countIn) : beat, t < 0); }
      if (t >= 0 && t <= run.end) {
        const q = (t / run.beatMs) * model.beatQuarters(S.sig);
        const st = model.starts(run.notes);
        let ai = null; st.forEach((s0, i) => { if (q >= s0 - EPS) ai = i; });
        const np = K.reduced ? null : q;
        if (ai !== active || (np != null && Math.abs((playhead || 0) - np) > 0.05)) { active = ai; playhead = np; refresh(); }
      }
      if (t > run.end + Math.max(S.tol, 150) + 80) finishRun();
    }
    function finishRun() {
      const r0 = run;
      cancelAnimationFrame(raf); raf = 0; run = null; active = null; playhead = null;
      startBtn.disabled = false; listenBtn.disabled = false; setLamp(-1);
      if (r0.kind === "tap") {
        const g = model.grade(r0.onsets.map((o) => o.ms), r0.taps, S.tol);
        marks = new Array(r0.notes.length).fill(null);
        r0.onsets.forEach((o, k) => { marks[o.i] = g.offsets[k] == null ? "miss" : "hit"; });
        S.tapRuns++; S.lastScore = g.score; S.bestScore = Math.max(S.bestScore, g.score);
        S.bestBySig[S.sig] = Math.max(S.bestBySig[S.sig] || 0, g.score);
        tapOut.set("score", g.score + "%"); tapOut.set("best", S.bestScore + "%"); tapOut.set("hits", `${g.hits} / ${r0.onsets.length}`);
        tapOut.set("off", g.meanAbs == null ? "—" : `${fmt(g.meanAbs, 0)} ms`);
        const tip = g.extras ? ` ${g.extras} extra tap${g.extras > 1 ? "s" : ""} (rests and tied notes are not tapped).` : "";
        const lean = g.early > g.late + 1 ? " You were mostly early: relax and wait for the beat." : g.late > g.early + 1 ? " You were mostly late: count ahead in your head." : "";
        msg.textContent = `Score ${g.score}%: ${g.hits} of ${r0.onsets.length} notes on time.${tip}${lean}`;
        K.say(`Score ${g.score} percent`);
        K.changed();
      }
      refresh();
    }
    function setLamp(i, countIn) {
      const beats = model.measureBeats(S.sig);
      if (lamps.childElementCount !== beats) {
        lamps.replaceChildren(...Array.from({ length: beats }, (_, k) => h("div", { class: K.P + "lamp" + (k === 0 || (SIGS[S.sig].bottom === 8 && k === 3) ? " down" : ""), text: String(k + 1) })));
      }
      [...lamps.children].forEach((el, k) => el.classList.toggle("on", k === i));
      lamps.style.opacity = countIn ? "0.65" : "1";
    }

    /* ---- build mode ---- */
    const dotT = K.toggle({ label: "Dotted (adds half the value)", checked: false });
    const restT = K.toggle({ label: "Rest instead of note", checked: false });
    const tieT = K.toggle({ label: "Tie to the next note", checked: false });
    const meter = h("div", { class: K.P + "meter", role: "progressbar", "aria-valuemin": "0" }, h("span"));
    const meterTxt = h("div", { class: K.P + "big", "aria-live": "polite" });
    const palette = h("div", { class: K.P + "btns" }, VALUE_KEYS.map((v) => K.button(VALUES[v].name, () => addNote(v))));
    const buildSect = h("div", { class: K.P + "sect" },
      h("div", { class: K.P + "note", text: "Tap a value to add it to the measure." }), palette, h("div", { class: K.P + "btns" }, dotT.el, restT.el, tieT.el),
      meter, meterTxt,
      h("div", { class: K.P + "btns" }, K.button("Undo", () => { buildNotes.pop(); afterBuild(); }), K.button("Clear", () => { buildNotes = []; afterBuild(); }),
        K.button("🔊 Play it", () => startRun("listen"))));
    function addNote(v) {
      const n = { v, dot: dotT.get() && model.canDot(v), rest: restT.get(), tie: tieT.get() && !restT.get() };
      if (dotT.get() && !model.canDot(v)) { msg.textContent = "This trainer has no dotted sixteenths (they need 32nd notes)."; return; }
      if (!model.canAdd(buildNotes, n, S.sig)) {
        msg.textContent = `A ${model.noteName(n)} is ${fracText(model.beatsOf(n, S.sig))} beats, but only ${fracText(model.remainingBeats(buildNotes, S.sig))} beat${model.remainingBeats(buildNotes, S.sig) === 1 ? "" : "s"} are left.`;
        return;
      }
      buildNotes.push(n);
      tieT.set(false);
      afterBuild();
    }
    function afterBuild() {
      // a tie on the last note has nothing to join
      const st = model.status(buildNotes, S.sig);
      if (st === "exact") {
        const last = buildNotes[buildNotes.length - 1];
        if (last && last.tie) last.tie = false;
        const rec = { sig: S.sig, dotted: buildNotes.some((n) => n.dot), tie: buildNotes.some((n, i) => n.tie && buildNotes[i + 1] && !buildNotes[i + 1].rest && !n.rest), rest: buildNotes.some((n) => n.rest), n: buildNotes.length };
        S.builds.push(rec);
        if (S.builds.length > 40) S.builds.shift();
        msg.textContent = `Complete! ${model.measureBeats(S.sig)} beats exactly. Counts: ${model.countLine(buildNotes, S.sig).join(" ")}`;
        K.say("Measure complete");
      } else msg.textContent = "";
      refresh(); K.changed();
    }

    /* ---- count mode ---- */
    const countAsk = h("div", { class: K.P + "big", "aria-live": "polite" });
    const countGrid = h("div", { class: K.P + "grid", role: "group", "aria-label": "Counting syllables" });
    const countOut = K.readouts([["right", "Correct"], ["streak", "Streak"], ["best", "Best streak"]]);
    const countSect = h("div", { class: K.P + "sect" }, countAsk, countGrid,
      h("div", { class: K.P + "btns" }, K.button("New measure", () => { stopRun(); newMeasure(); }), K.button("🔊 Listen", () => { const keep = tapNotes; tapNotes = countNotes; startRun("listen"); tapNotes = keep; })), countOut.el);
    function nextCountTarget() {
      // skip ahead to the next note not yet answered
      while (countIdx < countNotes.length && countRevealed[countIdx] != null) countIdx++;
      if (countIdx >= countNotes.length) { countNotes = model.randomMeasure(rnd, S.sig, S.level); countIdx = 0; countRevealed = []; }
    }
    function answerCount(label) {
      const want = model.countOf(countNotes, S.sig, countIdx);
      S.countAsked++;
      if (label === want) {
        S.countRight++; S.countStreak++; S.countBest = Math.max(S.countBest, S.countStreak);
        countRevealed[countIdx] = countNotes[countIdx].rest ? `(${want})` : want;
        msg.textContent = `Yes: that ${model.noteName(countNotes[countIdx])} starts on "${want}".`;
        countIdx++;
        if (countIdx >= countNotes.length || countRevealed.filter((x) => x != null).length === countNotes.length) msg.textContent += ` Whole measure: ${model.countLine(countNotes, S.sig).join(" ")}. Press New measure or keep going.`;
        nextCountTarget();
      } else {
        S.countStreak = 0;
        msg.textContent = `Not quite. Add up the lengths of the notes before it: it starts ${fracText(model.starts(countNotes)[countIdx] / model.beatQuarters(S.sig))} beats into the measure.`;
      }
      refresh(); K.changed();
    }

    /* ---- refresh ---- */
    function showMode() {
      tapSect.hidden = S.mode !== "tap"; buildSect.hidden = S.mode !== "build"; countSect.hidden = S.mode !== "count";
      msg.textContent = "";
      refresh(); K.changed();
    }
    function refresh() {
      S.notes = (S.mode === "build" ? buildNotes : S.mode === "count" ? countNotes : tapNotes).length;
      S.buildStatus = model.status(buildNotes, S.sig); S.buildBeats = model.totalBeats(buildNotes, S.sig);
      const runNotes = run ? run.notes : null;
      if (S.mode === "build") {
        drawMeasure(staff, runNotes || buildNotes, S.sig, { active, playhead, counts: model.status(buildNotes, S.sig) === "exact" ? model.countLine(buildNotes, S.sig) : null });
        const used = model.totalBeats(buildNotes, S.sig), tot = model.measureBeats(S.sig);
        meter.firstChild.style.width = Math.min(100, (100 * used) / tot) + "%";
        meter.setAttribute("aria-valuemax", String(tot)); meter.setAttribute("aria-valuenow", String(used));
        meterTxt.textContent = `Beats used: ${fracText(used)} of ${tot}` + (SIGS[S.sig].bottom === 8 ? " (eighth-note beats)" : "");
      } else if (S.mode === "count") {
        if (!run) nextCountTarget();
        drawMeasure(staff, countNotes, S.sig, { active: run ? active : countIdx, counts: countNotes.map((_, i) => countRevealed[i] != null ? countRevealed[i] : i === countIdx ? "?" : null) });
        countAsk.textContent = `Which count does note ${countIdx + 1} (${model.noteName(countNotes[countIdx])}) start on?`;
        const grid = model.countGrid(S.sig);
        if (countGrid.dataset.sig !== S.sig) {
          countGrid.dataset.sig = S.sig;
          countGrid.replaceChildren(...grid.map((lab, k) => K.button(lab, () => answerCount(lab), { "aria-label": `${lab} (sixteenth ${k + 1})` })));
        }
        countOut.set("right", `${S.countRight} / ${S.countAsked}`); countOut.set("streak", String(S.countStreak)); countOut.set("best", String(S.countBest));
      } else {
        drawMeasure(staff, tapNotes, S.sig, { active, playhead, marks });
      }
      staff.setAttribute("aria-label", `Measure in ${S.sig}: ` + (S.mode === "build" ? buildNotes : S.mode === "count" ? countNotes : tapNotes).map((n) => model.noteName(n)).join(", "));
      if (!run) setLamp(-1);
    }

    K.layout(
      [staff, lamps, msg],
      [modeSel.el, sigSel.el, lvlSel.el, bpmS.el, tolSel.el, tapSect, buildSect, countSect,
        h("p", { class: K.P + "note", text: "No sound? The beat lights flash with every click, and the playing note turns blue." })]
    );
    showMode();

    return {
      destroy() { stopRun(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Tap a rhythm along with the metronome and score **at least 80%**.",
      check: (s) => s.bestScore >= 80,
      hint: "Start at level 1 and a slow tempo (60 BPM). Count the clicks in your head and tap exactly as each note begins." },
    { text: "In **Build** mode, fill a **4/4** measure exactly, using at least one **dotted** note.",
      check: (s) => s.builds.some((b) => b.sig === "4/4" && b.dotted),
      hint: "A dotted half note is 3 beats, so a dotted half + a quarter fills 4/4. Turn on Dotted before choosing the value." },
    { text: "Build complete measures in both **3/4** and **6/8**.",
      check: (s) => s.builds.some((b) => b.sig === "3/4") && s.builds.some((b) => b.sig === "6/8"),
      hint: "3/4 holds 3 quarter-note beats. 6/8 holds 6 eighth notes: two dotted quarters fill it." },
    { text: "In **Count it** mode, name the starting count of **5 notes in a row** correctly.",
      check: (s) => s.countBest >= 5,
      hint: "Add up the lengths before the note. In 4/4 each beat is 1 e & a; an eighth note moves you half a beat (from 1 to &)." },
    { text: "Tap a rhythm in **6/8** with a score of **at least 70%**.",
      check: (s) => (s.bestBySig["6/8"] || 0) >= 70,
      hint: "In 6/8 the clicks are eighth notes. Feel them in two groups of three: ONE two three FOUR five six." },
  ],

  quiz(r) {
    const out = [];
    // 1. beats of a (dotted) note in a x/4 signature
    const v1 = r.pick(["w", "h", "q", "e"]), dot1 = v1 !== "w" && r() < 0.5;
    const n1 = { v: v1, dot: dot1 }, b1 = model.beatsOf(n1, "4/4");
    out.push(numP({
      q: `In **4/4** time, how many beats does a **${model.noteName(n1)}** last?`, value: b1, tol: 1e-9, unit: "beats",
      hints: ["In 4/4 the quarter note gets one beat: whole = 4, half = 2, quarter = 1, eighth = ½.", dot1 ? "A dot adds half of the note's value again." : "No dot here, so use the plain value."],
      steps: dot1 ? [`Plain ${VALUES[v1].name} note: ${fracText(VALUES[v1].q)} beat${VALUES[v1].q === 1 ? "" : "s"}.`, `The dot adds half of that: ${fracText(VALUES[v1].q)} + ${fracText(VALUES[v1].q / 2)} = ${fracText(b1)} beats.`]
        : [`A ${VALUES[v1].name} note lasts ${fracText(b1)} beat${b1 === 1 ? "" : "s"} in 4/4.`],
      data: { v: v1, dot: dot1, sig: "4/4" },
    }));
    // 2. 6/8 compound meter
    const v2 = r.pick([["q", true], ["h", true], ["q", false], ["e", false]]);
    const n2 = { v: v2[0], dot: v2[1] }, b2 = model.beatsOf(n2, "6/8");
    out.push(numP({
      q: `In **6/8** time we count six eighth-note beats in each measure. How many of those beats does a **${model.noteName(n2)}** last?`, value: b2, tol: 1e-9, unit: "beats",
      hints: ["In 6/8 the eighth note gets one beat, so a quarter note gets 2.", "A dot adds half the value again."],
      steps: [`In eighth notes: ${model.noteName(n2)} = ${fracText(b2)} eighth notes.`, `So it lasts ${fracText(b2)} beats in 6/8.`],
      data: { v: n2.v, dot: n2.dot, sig: "6/8" },
    }));
    // 3. complete the measure
    const sig3 = r.pick(["2/4", "3/4", "4/4"]);
    const opts3 = { "2/4": [[{ v: "q" }, { v: "q" }], [{ v: "q", dot: true }, { v: "e" }], [{ v: "e" }, { v: "e" }, { v: "q" }]],
      "3/4": [[{ v: "h" }, { v: "q" }], [{ v: "q" }, { v: "q" }, { v: "q" }], [{ v: "q", dot: true }, { v: "e" }, { v: "q" }], [{ v: "e" }, { v: "e" }, { v: "h" }]],
      "4/4": [[{ v: "h", dot: true }, { v: "q" }], [{ v: "h" }, { v: "h" }], [{ v: "q", dot: true }, { v: "e" }, { v: "h" }], [{ v: "q" }, { v: "q" }, { v: "h" }], [{ v: "e" }, { v: "e" }, { v: "q" }, { v: "h" }]] }[sig3];
    const full = r.pick(opts3), missing = full[full.length - 1], given = full.slice(0, -1);
    const nm = (n) => model.noteName({ ...n, dot: !!n.dot });
    out.push(choiceP(r, {
      q: `A measure of **${sig3}** starts with: ${given.map(nm).join(", ")}. Which **one** note completes the measure?`,
      correct: nm(missing),
      wrong: ["whole note", "half note", "quarter note", "eighth note", "dotted half note", "dotted quarter note", "sixteenth note"].filter((x) => x !== nm(missing)),
      hints: [`${sig3} holds ${sig3[0]} quarter-note beats.`, `The notes so far add up to ${fracText(model.totalBeats(given.map((n) => ({ ...n, dot: !!n.dot })), sig3))} beats.`],
      steps: [`So far: ${beatsTxt(model.totalBeats(given.map((n) => ({ ...n, dot: !!n.dot })), sig3))}.`, `${sig3[0]} − ${fracText(model.totalBeats(given.map((n) => ({ ...n, dot: !!n.dot })), sig3))} = ${fracText(model.beatsOf({ ...missing, dot: !!missing.dot }, sig3))} left: a ${nm(missing)}.`],
      data: { sig: sig3, given, missing },
    }));
    // 4. counting: which syllable does a note start on (4/4)
    const m4 = model.randomMeasure(r, "4/4", 2);
    const idxs = m4.map((_, i) => i).filter((i) => i > 0);
    const k4 = idxs.length ? r.pick(idxs) : 0, want4 = model.countOf(m4, "4/4", k4);
    const grid = model.countGrid("4/4");
    const pos4 = Math.round(model.starts(m4)[k4] * 4);
    const label4 = (p) => { const beat = Math.floor(p / 4) + 1, sub = p % 4; return sub === 0 ? `beat ${beat}` : `the "${grid[p]}" of beat ${beat}`; };
    const wrong4 = []; for (const d of [2, -2, 4, -4, 1, -1, 6]) { const p = pos4 + d; if (p >= 0 && p < 16) wrong4.push(label4(p)); }
    out.push(choiceP(r, {
      q: `This 4/4 measure is counted 1 e & a 2 e & a 3 e & a 4 e & a. It holds: ${m4.map((n) => model.noteName(n)).join(", ")}. On which count does note ${k4 + 1} (${model.noteName(m4[k4])}) start?`,
      correct: label4(pos4), wrong: wrong4,
      hints: ["Add up the lengths of the notes and rests before it.", "Each beat is 1 e & a: an eighth note is half a beat (to the &), a sixteenth is a quarter of a beat."],
      steps: [`The notes before it last ${fracText(model.starts(m4)[k4])} beats.`, `So it starts on ${label4(pos4)} ("${want4}").`],
      data: { notes: m4, index: k4, sig: "4/4" },
    }));
    // 5. total beats of a short pattern
    const sig5 = r.pick(["3/4", "4/4", "6/8"]);
    const m5 = model.randomMeasure(r, sig5, 3);
    const tot5 = model.totalBeats(m5, sig5);
    out.push(numP({
      q: `In **${sig5}**, add up the beats in this rhythm: ${m5.map((n) => model.noteName(n)).join(", ")}. How many beats is that?`, value: tot5, tol: 1e-9, unit: "beats",
      hints: [sig5 === "6/8" ? "In 6/8 count eighth notes: eighth = 1, quarter = 2, dotted quarter = 3, sixteenth = ½." : "In x/4 count quarter notes: quarter = 1, eighth = ½, sixteenth = ¼, half = 2."],
      steps: [m5.map((n) => fracText(model.beatsOf(n, sig5))).join(" + ") + ` = ${fracText(tot5)} beats (one full measure of ${sig5}).`],
      data: { notes: m5, sig: sig5 },
    }));
    return out;
  },
};
