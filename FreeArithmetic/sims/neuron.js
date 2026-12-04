// Nervous system lab: step a signal through a reflex arc, stimulate a neuron and graph its action
// potential (threshold, all-or-none, refractory period, temporal summation), and measure your own
// reaction time with a falling ruler (d = ½gt²).
const ID = "neuron";
const P = "sim-neuron-";

/* ------------------------------------------------------------------ model (pure) */
const REST = -70, THRESH = -55, PEAK = 35, HYPER = -80; // mV (typical textbook-style round values)
const ABS_REF = 2, REL_REF = 5;                          // ms after a spike starts
const G = 9.81;                                          // m/s²
const GRADED_TAU = 1.5;                                  // ms: how fast a sub-threshold bump fades
const REFLEX = [
  { id: "receptor", name: "Receptor", desc: "Heat sensors in the skin of the fingertip detect the hot pan and start an electrical signal." },
  { id: "sensory", name: "Sensory neuron", desc: "The signal races along a sensory neuron from the finger to the spinal cord." },
  { id: "relay", name: "Relay neuron (spinal cord)", desc: "Inside the spinal cord a relay neuron (interneuron) passes the signal straight across, without waiting for the brain." },
  { id: "motor", name: "Motor neuron", desc: "A motor neuron carries the command out from the spinal cord to the arm." },
  { id: "effector", name: "Effector (muscle)", desc: "The biceps muscle contracts and pulls the hand away. Only now does a message reaching the brain make you feel the pain." },
];
const reflexOrder = () => REFLEX.map((x) => x.id);
const fires = (stim) => REST + stim >= THRESH;                 // all-or-none: reach threshold or nothing
const peakOf = (stim) => (fires(stim) ? PEAK : REST + stim);    // spike height does not depend on stimulus size
// Threshold a new stimulus must reach dt ms after a spike began (absolute, then relative refractory).
function thresholdAfter(dt) { if (dt < ABS_REF) return Infinity; if (dt < REL_REF) return THRESH + (25 * (REL_REF - dt)) / (REL_REF - ABS_REF); return THRESH; }
const canFire = (dt, stim) => REST + stim >= thresholdAfter(dt);
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// Voltage u ms after a spike begins (starting from v0 = the voltage the stimulus produced).
function spikeShape(u, v0 = THRESH) {
  if (u < 0) return REST;
  if (u < 0.8) return v0 + (PEAK - v0) * smooth(u / 0.8);                  // depolarisation (Na⁺ rushes in)
  if (u < 1.8) return PEAK + (HYPER - PEAK) * smooth((u - 0.8) / 1.0);      // repolarisation (K⁺ flows out)
  if (u < 6) return REST + (HYPER - REST) * Math.exp(-(u - 1.8) / 1.0);     // hyperpolarisation, recovering
  return REST;
}
// Work out which stimuli fire. stims = [{ t (ms), mv }] in time order. Returns spikes and the stimuli.
function simulate(stims) {
  const out = [], spikes = [];
  for (const s of stims) {
    const last = spikes[spikes.length - 1];
    // leftover depolarisation from earlier stimuli that did not fire (temporal summation)
    let residual = 0; for (const o of out) if (!o.fired && !o.blocked && o.t < s.t && (!last || o.t > last.t)) residual += o.mv * Math.exp(-(s.t - o.t) / GRADED_TAU);
    const total = s.mv + residual;
    let fired, blocked = false;
    if (last) { fired = canFire(s.t - last.t, total); blocked = !fired && fires(total); }
    else fired = fires(total);
    const rec = { t: s.t, mv: s.mv, total, fired, blocked, summed: fired && !fires(s.mv) };
    out.push(rec); if (fired) spikes.push({ t: s.t, v0: Math.min(PEAK, REST + total) });
  }
  return { stims: out, spikes };
}
function membrane(t, stims) {
  const { stims: res, spikes } = simulate(stims);
  let v = REST;
  const sp = spikes.filter((s) => s.t <= t).pop();
  if (sp && t - sp.t < 6) v = spikeShape(t - sp.t, sp.v0);
  for (const r of res) if (!r.fired && t >= r.t) v += r.mv * Math.exp(-(t - r.t) / GRADED_TAU);
  return v;
}
function phaseAt(t, stims) {
  const { spikes } = simulate(stims), sp = spikes.filter((s) => s.t <= t).pop();
  if (!sp) return "resting";
  const u = t - sp.t; return u < 0.8 ? "depolarisation" : u < 1.8 ? "repolarisation" : u < 6 ? "hyperpolarisation" : "resting";
}
const reactionTime = (dCm) => Math.sqrt((2 * (dCm / 100)) / G);  // seconds, from d = ½gt²
const dropDistance = (tSec) => 0.5 * G * tSec * tSec * 100;       // cm fallen in t seconds
const reflexTime = (pathM, speedMs, synapses = 2, delayMs = 0.5) => pathM / speedMs + (synapses * delayMs) / 1000; // s
export const model = { REST, THRESH, PEAK, HYPER, ABS_REF, REL_REF, G, REFLEX, reflexOrder, fires, peakOf, thresholdAfter, canFire, spikeShape, simulate, membrane, phaseAt, reactionTime, dropDistance, reflexTime };

/* ------------------------------------------------------------------ UI kit (DOM only inside mount) */
let UID = 0;
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
function themeColors(el) {
  const cs = getComputedStyle(el); const g = (n, f) => cs.getPropertyValue(n).trim() || f;
  return { text: g("--text", "#1f2937"), muted: g("--muted", "#6b7280"), panel: g("--panel", "#ffffff"), panel2: g("--panel-2", "#f1f5f9"), line: g("--line", "#cbd5e1"), accent: g("--accent", "#0284c7") };
}
function makeCanvas(parent, heightFor, label) {
  const c = h("canvas", { role: "img", "aria-label": label }); parent.append(c);
  const s = { c, g: c.getContext("2d"), w: 0, h: 0, draw: null, ro: null, pend: 0 };
  s.fit = () => {
    const w = Math.round(c.clientWidth || parent.clientWidth || 320); if (!w) return;
    const hh = Math.round(heightFor(w)); const d = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === s.w && hh === s.h && c.width === Math.round(w * d)) return;
    s.w = w; s.h = hh; c.style.height = hh + "px"; c.width = Math.round(w * d); c.height = Math.round(hh * d);
    if (s.g) s.g.setTransform(d, 0, 0, d, 0, 0);
    if (s.draw) s.draw();
  };
  // refit only when the width changes, one frame later (avoids ResizeObserver feedback loops)
  if (typeof ResizeObserver !== "undefined") { s.ro = new ResizeObserver(() => { if (Math.round(c.clientWidth || parent.clientWidth) !== s.w && !s.pend) { s.pend = requestAnimationFrame(() => { s.pend = 0; s.fit(); }); } }); s.ro.observe(parent); }
  s.fit();
  s.destroy = () => { if (s.ro) s.ro.disconnect(); if (s.pend) cancelAnimationFrame(s.pend); s.pend = 0; };
  // pointer position in CSS pixels
  s.pt = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return s;
}
function makeLoop(tick) {
  let raf = 0, last = 0, on = false;
  const frame = (t) => { raf = 0; if (!on) return; const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; tick(dt); if (on && !document.hidden) raf = requestAnimationFrame(frame); };
  const vis = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", vis);
  return {
    start() { if (on) return; on = true; last = 0; if (!document.hidden) raf = requestAnimationFrame(frame); },
    stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    get running() { return on; },
    destroy() { this.stop(); document.removeEventListener("visibilitychange", vis); },
  };
}
function btn(text, onclick, attrs = {}) { return h("button", { type: "button", class: P + "btn", onclick, ...attrs }, text); }
function seg(label, opts, value, onchange) {
  const bs = opts.map((o) => h("button", { type: "button", class: P + "btn", "aria-pressed": String(o.v === value), onclick: () => { set(o.v); onchange(o.v); } }, o.t));
  function set(v) { bs.forEach((b, i) => b.setAttribute("aria-pressed", String(opts[i].v === v))); }
  return { el: h("div", { class: P + "seg", role: "group", "aria-label": label }, h("span", { class: P + "lab" }, label), h("div", { class: P + "btns" }, bs)), set };
}
function slider(label, min, max, step, value, fmt, oninput) {
  const id = P + "r" + (++UID);
  const out = h("output", { class: P + "val", for: id });
  const inp = h("input", { type: "range", id, min, max, step, value });
  const set = (v) => { inp.value = v; out.textContent = fmt(+inp.value); };
  inp.addEventListener("input", () => { out.textContent = fmt(+inp.value); oninput(+inp.value); });
  set(value);
  return { el: h("div", { class: P + "field" }, h("label", { for: id, class: P + "lab" }, label), out, inp), inp, set };
}
function toggle(label, value, onchange) {
  const b = h("button", { type: "button", class: P + "btn", "aria-pressed": String(!!value), onclick: () => { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); onchange(v); } }, label);
  return { el: b, set: (v) => b.setAttribute("aria-pressed", String(!!v)) };
}
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); }
function stat(label) { const b = h("b", null, "–"); return { el: h("div", { class: P + "stat" }, h("span", null, label), b), set: (t) => { b.textContent = t; } }; }
function label(g, t, x, y, color = "#fff", align = "center", size = 12) { g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); g.lineWidth = 1; }
const BASE_CSS = `
.${P}wrap{display:grid;gap:12px;color:var(--text);max-width:1200px;margin:0 auto;min-width:0}
.${P}stage{position:relative;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;min-width:0}
.${P}stage canvas{display:block;width:100%;touch-action:none}
.${P}controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 16px;align-items:end}
.${P}field{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.9rem}
.${P}field input[type=range]{grid-column:1/-1;width:100%;min-height:34px;accent-color:var(--accent);margin:0}
.${P}val{font-variant-numeric:tabular-nums;font-weight:600}
.${P}lab{font-size:.85rem;color:var(--muted)}
.${P}seg{display:grid;gap:4px}
.${P}btns{display:flex;flex-wrap:wrap;gap:6px}
.${P}btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;font-size:.92rem;cursor:pointer}
.${P}btn:hover{border-color:var(--accent)}
.${P}btn:disabled{opacity:.5;cursor:default}
.${P}btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.${P}btn:focus-visible,.${P}wrap input:focus-visible,.${P}wrap canvas:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}read{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}
.${P}stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
.${P}stat span{display:block;font-size:.75rem;color:var(--muted)}
.${P}stat b{font-size:1.02rem;font-variant-numeric:tabular-nums}
.${P}card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;line-height:1.45;min-width:0}
.${P}card h3{margin:0 0 4px;font-size:1.05rem}
.${P}card p{margin:4px 0}
.${P}note{font-size:.82rem;color:var(--muted);margin:0}
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr)}}
@media (min-width:1500px){.${P}wrap{font-size:1.08rem}}
`;
function mc(r, q, right, wrongs, hints, steps, data) {
  const opts = [right]; for (const w of wrongs) if (!opts.includes(w) && opts.length < 4) opts.push(w);
  const order = r.shuffle(opts.map((_, i) => i));
  return { q, a: { kind: "choice", index: order.indexOf(0) }, choices: order.map((i) => opts[i]), hints, steps, data };
}
function orderProb(r, q, items, hints, steps, data) {
  // items are in the correct order; choices are shuffled; a.order lists choice indices in correct order
  let idx = items.map((_, i) => i);
  for (let k = 0; k < 5; k++) { r.shuffle(idx); if (idx.some((v, i) => v !== i)) break; }
  const choices = idx.map((i) => items[i]);
  return { q, a: { kind: "order", order: items.map((_, i) => idx.indexOf(i)) }, choices, hints, steps, data };
}
const fmt = (n, d = 2) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : (+n.toFixed(d)).toString());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ------------------------------------------------------------------ simulation */
const CSS = BASE_CSS + `
.${P}panel[hidden]{display:none}
.${P}big{font-size:1.25rem;font-weight:700;font-variant-numeric:tabular-nums}
.${P}catch{font-size:1.15rem;min-height:56px;min-width:150px}
`;
const T_GRAPH = 12;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { mode: "reflex", rStep: -1, rProg: 0, rDone: false, stim: 10, stim2: 30, second: false, delay: 1.5, apRuns: 0, apT: 0, apStims: null, res: null, sawBlocked: false, sawSummed: false,
    rt: { phase: "idle", t0: 0, drop: 0, tries: [], early: false, missed: false }, convD: 15, playing: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  let timer = 0;

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const cv = makeCanvas(stage, (w) => clamp(w * 0.6, 240, 500), "Nervous system diagram");
  cv.c.tabIndex = 0;
  const modeSeg = seg("Part of the lab", [{ v: "reflex", t: "Reflex arc" }, { v: "ap", t: "Action potential" }, { v: "rt", t: "Reaction-time ruler" }], S.mode, (v) => { S.mode = v; showPanels(); refresh(); changed(); });

  // --- reflex panel
  const touchBtn = btn("Touch the hot pan 🔥", () => { S.rStep = 0; S.rProg = 0; S.rDone = false; if (!ctx.reducedMotion) { S.playing = true; loop.start(); } refresh(); changed(); });
  const nextBtn = btn("Next step ▶", () => { if (S.rStep < 0) S.rStep = 0; else if (S.rStep < REFLEX.length - 1) S.rStep++; else S.rDone = true; S.rProg = 1; S.playing = false; if (S.rStep === REFLEX.length - 1) S.rDone = true; refresh(); changed(); });
  const reflexPanel = h("div", { class: P + "panel" }, h("div", { class: P + "btns" }, touchBtn, nextBtn),
    h("p", { class: P + "note" }, "A reflex is fast and automatic: the spinal cord answers before the brain even knows. Signals travel along nerve fibres at up to about 100 m/s."));

  // --- action potential panel
  const stimSl = slider("Stimulus strength (raises the voltage by)", 0, 40, 1, S.stim, (v) => v + " mV", (v) => { S.stim = v; });
  const secT = toggle("Add a second stimulus", false, (v) => { S.second = v; });
  const delaySl = slider("Second stimulus comes after", 0.5, 8, 0.5, S.delay, (v) => v.toFixed(1) + " ms", (v) => { S.delay = v; });
  const stim2Sl = slider("Second stimulus strength", 0, 40, 1, S.stim2, (v) => v + " mV", (v) => { S.stim2 = v; });
  const fireBtn = btn("Stimulate ⚡", () => {
    const stims = [{ t: 1, mv: S.stim }]; if (S.second) stims.push({ t: 1 + S.delay, mv: S.stim2 });
    S.apStims = stims; S.res = simulate(stims); S.apRuns++; S.apT = ctx.reducedMotion ? T_GRAPH : 0;
    const r2 = S.res.stims[1]; if (r2 && r2.blocked) S.sawBlocked = true; if (S.res.stims.some((x) => x.summed)) S.sawSummed = true;
    if (!ctx.reducedMotion) loop.start(); refresh(); changed();
  });
  const apPanel = h("div", { class: P + "panel" }, h("div", { class: P + "controls" }, stimSl.el, h("div", { class: P + "btns" }, fireBtn, secT.el)), h("div", { class: P + "controls" }, delaySl.el, stim2Sl.el));

  // --- reaction-time panel
  const readyBtn = btn("Get ready", () => startTry());
  const catchBtn = btn("Catch! ✋", () => catchIt(), { class: P + "btn " + P + "catch" });
  const convSl = slider("Or: where you caught a real ruler (dropped by a friend)", 0, 40, 0.5, S.convD, (v) => v.toFixed(1) + " cm", (v) => { S.convD = v; refresh(); changed(); });
  const convOut = h("div", { class: P + "card", "aria-live": "polite" });
  const rtPanel = h("div", { class: P + "panel" }, h("div", { class: P + "btns" }, readyBtn, catchBtn), h("p", { class: P + "note" }, "Press Get ready, then press Catch (or Space on the focused diagram) the moment the ruler starts to fall. The distance it falls gives your reaction time: d = ½gt², so t = √(2d/g)."), convSl.el, convOut);

  const panels = { reflex: reflexPanel, ap: apPanel, rt: rtPanel };
  function showPanels() { for (const k in panels) panels[k].hidden = k !== S.mode; cv.c.setAttribute("aria-label", S.mode === "reflex" ? "Reflex arc from fingertip to spinal cord to arm muscle" : S.mode === "ap" ? "Graph of membrane voltage against time" : "A ruler held above two fingers"); }

  wrap.append(modeSeg.el, h("div", { class: P + "cols" }, stage, info), reflexPanel, apPanel, rtPanel,
    h("p", { class: P + "note" }, "Simplified: real neurons vary (resting potentials from about −60 to −80 mV, peaks around +30 to +40 mV), and real reflexes involve many neurons working together."));
  root.append(wrap);

  function startTry() {
    const R = S.rt; clearTimeout(timer); R.phase = "waiting"; R.early = false; R.missed = false; R.drop = 0;
    const wait = 1200 + ((R.tries.length * 733 + 417) % 2000);
    timer = setTimeout(() => { R.phase = "falling"; R.t0 = performance.now(); loop.start(); refresh(); }, wait);
    refresh(); changed();
  }
  function catchIt() {
    const R = S.rt;
    if (R.phase === "waiting") { clearTimeout(timer); R.phase = "idle"; R.early = true; refresh(); changed(); return; }
    if (R.phase !== "falling") return;
    const t = (performance.now() - R.t0) / 1000, d = dropDistance(t);
    if (t < 0.08) { R.phase = "idle"; R.early = true; } // faster than nerves can manage: a lucky guess
    else if (d > 30) { R.phase = "idle"; R.missed = true; R.drop = 30; }
    else { R.phase = "caught"; R.drop = d; R.tries.push(t); }
    refresh(); changed();
  }
  const onKey = (e) => { if (S.mode === "rt" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (S.rt.phase === "falling" || S.rt.phase === "waiting") catchIt(); else startTry(); } };
  cv.c.addEventListener("keydown", onKey);

  function refresh() {
    const kids = [];
    if (S.mode === "reflex") {
      if (S.rStep < 0) kids.push(h("h3", null, "Reflex arc"), h("p", null, "Touch the hot pan and follow the signal, or press Next step to go one stage at a time."));
      else { const r = REFLEX[S.rStep]; kids.push(h("h3", null, `${S.rStep + 1}. ${r.name}`), h("p", null, r.desc)); }
      kids.push(h("p", { class: P + "note" }, "Receptor → sensory neuron → relay neuron → motor neuron → effector."));
      if (S.rDone) kids.push(h("p", null, `Hand pulled away! With about 1.6 m of nerve at 80 m/s and two synapses, the whole reflex takes roughly ${Math.round(reflexTime(1.6, 80) * 1000)} ms.`));
    } else if (S.mode === "ap") {
      kids.push(h("h3", null, "Action potential"));
      if (!S.res) kids.push(h("p", null, `A resting neuron sits at about ${REST} mV. Choose a stimulus strength and press Stimulate. It must lift the voltage to the threshold (${THRESH} mV), a rise of ${THRESH - REST} mV.`));
      else {
        const a = S.res.stims[0];
        kids.push(h("p", null, a.fired ? `Spike! The voltage shot up to about +${PEAK} mV. A stronger stimulus would give exactly the same height: all or none.` : `No spike: ${S.stim} mV only reached ${REST + S.stim} mV, below the ${THRESH} mV threshold, and faded away.`));
        const b = S.res.stims[1];
        if (b) kids.push(h("p", null, b.fired ? (b.summed ? "Second stimulus: fired, because it arrived while the first bump had not faded (summation)." : "Second stimulus: fired a second spike. Its height is the same as any other spike.") : b.blocked ? `Second stimulus: blocked! It came ${S.delay} ms after the first spike, during the refractory period, when the neuron cannot fire (or needs a much bigger push).` : "Second stimulus: too weak to reach threshold."));
      }
    } else {
      const R = S.rt, n = R.tries.length, avg = n ? R.tries.reduce((a, b) => a + b, 0) / n : 0;
      kids.push(h("h3", null, "Reaction-time ruler"));
      kids.push(h("p", null, R.phase === "waiting" ? "Watch the ruler… (don't press yet)" : R.phase === "falling" ? "FALLING! Catch it!" : R.early ? "Too early (or a lucky guess)! Wait until it moves. Press Get ready to try again." : R.missed ? "Missed: it fell past your fingers (more than 30 cm). Try again." : R.phase === "caught" ? `Caught after ${R.drop.toFixed(1)} cm, so your reaction time was ${(R.tries[n - 1] * 1000).toFixed(0)} ms.` : "Press Get ready."));
      if (n) kids.push(h("p", { class: P + "note" }, `Attempts: ${n}. Average ${(avg * 1000).toFixed(0)} ms, best ${(Math.min(...R.tries) * 1000).toFixed(0)} ms. Typical people take about 150–300 ms; this test includes the delay of your screen and keyboard.`));
      fill(convOut, h("div", null, `A ruler that falls ${S.convD.toFixed(1)} cm before you catch it means `, h("span", { class: P + "big" }, `t = ${(reactionTime(S.convD) * 1000).toFixed(0)} ms`)), h("p", { class: P + "note" }, `t = √(2 × ${(S.convD / 100).toFixed(3)} m ÷ ${G} m/s²) = ${reactionTime(S.convD).toFixed(3)} s`));
    }
    fill(info, kids);
    draw();
  }

  // --- drawing
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W || !g) return;
    g.clearRect(0, 0, W, H);
    if (S.mode === "reflex") drawReflex(g, W, H); else if (S.mode === "ap") drawAP(g, W, H); else drawRuler(g, W, H);
  }
  const NEUR = { sensory: [[13, 46], [30, 40], [50, 30], [68, 25]], relay: [[71, 27], [77, 32], [74, 37]], motor: [[70, 38], [56, 40], [44, 33], [36, 26]] };
  function along(pts, f) { const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; } let s = f * tot; for (let i = 0; i < L.length; i++) { if (s <= L[i]) { const t = s / L[i]; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; } s -= L[i]; } return pts[pts.length - 1]; }
  function drawReflex(g, W, H) {
    const th = themeColors(root), sc = Math.min(W / 100, H / 60), ox = (W - 100 * sc) / 2, oy = (H - 60 * sc) / 2, X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
    const pulled = S.rDone || (S.rStep === 4 && S.rProg >= 0.6);
    // arm: upper arm from shoulder (52,14) to elbow (30,30) ... forearm to hand
    const hand = pulled ? [16, 30] : [12, 46];
    g.strokeStyle = "#e7b48f"; g.lineCap = "round"; g.lineWidth = 9 * sc;
    g.beginPath(); g.moveTo(X(50), Y(12)); g.lineTo(X(32), Y(30)); g.lineTo(X(hand[0] + 4), Y(hand[1] - 2)); g.stroke();
    g.fillStyle = "#e7b48f"; g.beginPath(); g.arc(X(hand[0]), Y(hand[1]), 4.5 * sc, 0, Math.PI * 2); g.fill(); g.lineWidth = 1;
    // biceps
    const bOn = S.rStep === 4 || S.rDone; g.fillStyle = bOn ? "#ef4444" : "#d97777"; g.beginPath(); g.ellipse(X(40), Y(21), 7 * sc * (bOn ? 1.15 : 1), 3 * sc * (bOn ? 1.3 : 1), -0.78, 0, Math.PI * 2); g.fill();
    label(g, "biceps (effector)", X(42), Y(14), "#fff");
    // pan
    g.fillStyle = "#374151"; g.fillRect(X(2), Y(50), 22 * sc, 3 * sc); g.fillRect(X(24), Y(50.8), 10 * sc, 1.2 * sc);
    g.strokeStyle = "rgba(239,68,68,.7)"; for (let i = 0; i < 3; i++) { g.beginPath(); const x = 6 + i * 6; g.moveTo(X(x), Y(49)); g.bezierCurveTo(X(x - 1.5), Y(46), X(x + 1.5), Y(45), X(x), Y(42)); g.stroke(); }
    label(g, "hot pan", X(12), Y(58), "#fecaca");
    // spinal cord cross-section
    g.fillStyle = "#e5e7eb"; g.beginPath(); g.arc(X(76), Y(31), 10 * sc, 0, Math.PI * 2); g.fill(); g.strokeStyle = th.line; g.stroke();
    g.fillStyle = "#9ca3af"; g.beginPath(); g.ellipse(X(73), Y(31), 2.5 * sc, 6 * sc, 0.3, 0, Math.PI * 2); g.ellipse(X(79), Y(31), 2.5 * sc, 6 * sc, -0.3, 0, Math.PI * 2); g.fill();
    label(g, "spinal cord", X(76), Y(46), "#fff");
    g.strokeStyle = "rgba(167,139,250,.6)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(76), Y(21)); g.lineTo(X(76), Y(4)); g.stroke(); g.setLineDash([]);
    label(g, "to the brain (pain felt later)", X(76), Y(3.5), "#ddd6fe", "center", 11);
    // neurons
    const ids = ["sensory", "relay", "motor"];
    ids.forEach((id, k) => { const active = S.rStep === k + 1; const pts = id === "motor" && pulled ? NEUR.motor : NEUR[id]; g.strokeStyle = active ? "#facc15" : ["#38bdf8", "#a78bfa", "#34d399"][k]; g.lineWidth = active ? 4 : 2.5; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); g.lineWidth = 1; });
    label(g, "sensory neuron", X(36), Y(41), "#bae6fd"); label(g, "relay", X(84), Y(38), "#ddd6fe", "left"); label(g, "motor neuron", X(56), Y(45), "#a7f3d0");
    // receptor
    g.fillStyle = S.rStep === 0 ? "#facc15" : "#38bdf8"; g.beginPath(); g.arc(X(13), Y(46), 1.8 * sc, 0, Math.PI * 2); g.fill();
    label(g, "receptor", X(4), Y(38), "#fff", "left");
    // impulse
    if (S.rStep >= 1 && S.rStep <= 3 && !S.rDone) { const p = along(NEUR[ids[S.rStep - 1]], S.rProg); g.fillStyle = "#fde047"; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 2.2 * sc, 0, Math.PI * 2); g.fill(); }
    if (S.rDone) label(g, "Ouch! Hand pulled away", X(50), Y(56), "#fde68a", "center", 14);
  }
  function drawAP(g, W, H) {
    const th = themeColors(root), L = 52, R = 12, T = 14, B = 30, vMin = -90, vMax = 50;
    const X = (t) => L + (t / T_GRAPH) * (W - L - R), Y = (v) => T + ((vMax - v) / (vMax - vMin)) * (H - T - B);
    g.strokeStyle = th.line; g.fillStyle = th.muted; g.font = "11px system-ui, sans-serif";
    g.textAlign = "right"; for (let v = -80; v <= 40; v += 20) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); g.fillText(v + " mV", L - 4, Y(v) + 4); }
    g.textAlign = "center"; for (let t = 0; t <= T_GRAPH; t += 2) { g.fillText(t + " ms", X(t), H - 10); }
    g.setLineDash([6, 5]); g.strokeStyle = "#f59e0b"; g.beginPath(); g.moveTo(L, Y(THRESH)); g.lineTo(W - R, Y(THRESH)); g.stroke();
    g.strokeStyle = "#60a5fa"; g.beginPath(); g.moveTo(L, Y(REST)); g.lineTo(W - R, Y(REST)); g.stroke(); g.setLineDash([]);
    label(g, `threshold ${THRESH} mV`, W - R - 4, Y(THRESH) - 5, "#fde68a", "right", 11); label(g, `resting ${REST} mV`, W - R - 4, Y(REST) + 14, "#bfdbfe", "right", 11);
    if (!S.apStims) { g.fillStyle = th.muted; g.textAlign = "center"; g.fillText("Press Stimulate to record the membrane voltage", (L + W) / 2, Y(0)); return; }
    // stimulus markers
    for (const s of S.apStims) { g.fillStyle = "#a78bfa"; g.beginPath(); g.moveTo(X(s.t), Y(vMin) + 2); g.lineTo(X(s.t) - 5, Y(vMin) + 12); g.lineTo(X(s.t) + 5, Y(vMin) + 12); g.fill(); }
    g.strokeStyle = th.accent; g.lineWidth = 2.5; g.beginPath();
    const tEnd = Math.min(S.apT, T_GRAPH);
    for (let t = 0; t <= tEnd + 1e-9; t += 0.02) { const x = X(t), y = Y(membrane(t, S.apStims)); t ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); g.lineWidth = 1;
    const sp = S.res.spikes[0];
    if (sp && tEnd > sp.t + 3) { label(g, "depolarisation", X(sp.t + 0.4) - 6, Y(0), "#fff", "right", 11); label(g, "repolarisation", X(sp.t + 1.3) + 6, Y(0), "#fff", "left", 11); label(g, "hyperpolarisation", X(sp.t + 2.6), Y(HYPER) + 16, "#fff", "left", 11); label(g, `peak +${PEAK} mV`, X(sp.t + 0.8), Y(PEAK) - 6, "#fff", "center", 11); }
    if (sp && tEnd > sp.t + ABS_REF) { g.fillStyle = "rgba(239,68,68,.12)"; g.fillRect(X(sp.t), T, X(sp.t + ABS_REF) - X(sp.t), H - T - B); g.fillStyle = "rgba(245,158,11,.10)"; g.fillRect(X(sp.t + ABS_REF), T, X(sp.t + REL_REF) - X(sp.t + ABS_REF), H - T - B); label(g, "refractory", X(sp.t + REL_REF / 2), T + 12, "#fecaca", "center", 11); }
  }
  function drawRuler(g, W, H) {
    const th = themeColors(root), R = S.rt, pxPerCm = (H - 60) / 40, x0 = W / 2 - 18, top0 = 14;
    const drop = R.phase === "falling" ? Math.min(32, dropDistance((performance.now() - R.t0) / 1000)) : R.phase === "caught" || R.missed ? R.drop : 0;
    const top = top0 + drop * pxPerCm;
    g.fillStyle = "#fde68a"; g.fillRect(x0, top, 36, 30 * pxPerCm); g.strokeStyle = "#92400e"; g.strokeRect(x0, top, 36, 30 * pxPerCm);
    g.fillStyle = "#78350f"; g.font = "10px system-ui, sans-serif"; g.textAlign = "left";
    for (let c = 0; c <= 30; c++) { const y = top + c * pxPerCm; g.fillRect(x0, y, c % 5 ? 6 : 12, 1); if (c % 5 === 0) g.fillText(String(c), x0 + 14, y + 4); }
    // fingers at the 0 cm mark of the starting ruler position
    const fy = top0; g.fillStyle = "#e7b48f";
    g.beginPath(); g.ellipse(x0 - 16, fy + 4, 16, 7, 0, 0, Math.PI * 2); g.ellipse(x0 + 52, fy + 4, 16, 7, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = th.muted; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x0 - 40, fy + 4); g.lineTo(x0 + 80, fy + 4); g.stroke(); g.setLineDash([]);
    label(g, R.phase === "falling" ? "FALLING!" : R.phase === "waiting" ? "ready…" : R.phase === "caught" ? `caught at ${R.drop.toFixed(1)} cm` : "", W / 2, H - 14, "#fff", "center", 14);
  }

  const loop = makeLoop((dt) => {
    let more = false;
    if (S.mode === "reflex" && S.playing && S.rStep >= 0 && !S.rDone) { S.rProg += dt * 1.1; if (S.rProg >= 1) { if (S.rStep < REFLEX.length - 1) { S.rStep++; S.rProg = 0; refresh(); } else { S.rDone = true; S.playing = false; refresh(); changed(); } } more = !S.rDone; }
    if (S.apStims && S.apT < T_GRAPH) { S.apT = Math.min(T_GRAPH, S.apT + dt * 6); more = more || S.apT < T_GRAPH; }
    if (S.rt.phase === "falling") { more = true; if (dropDistance((performance.now() - S.rt.t0) / 1000) > 32) { S.rt.phase = "idle"; S.rt.missed = true; S.rt.drop = 30; refresh(); changed(); } }
    draw(); if (!more) loop.stop();
  });
  cv.draw = draw;
  showPanels(); refresh();
  return {
    destroy() { clearTimeout(timer); loop.destroy(); cv.destroy(); cv.c.removeEventListener("keydown", onKey); wrap.remove(); },
    state() {
      const a = S.res ? S.res.stims[0] : null, R = S.rt;
      return { mode: S.mode, reflexStep: S.rStep, reflexDone: S.rDone, apRuns: S.apRuns, lastStim: a ? a.mv : null, fired: a ? a.fired : false, peak: a ? peakOf(a.total) : null, secondBlocked: S.sawBlocked, summed: S.sawSummed,
        attempts: R.tries.length, best: R.tries.length ? Math.min(...R.tries) : null, convD: S.convD };
    },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => orderProb(r, "You touch a sharp pin and pull your hand away. Put the parts of the reflex arc in order.", REFLEX.map((x) => x.name),
      ["The signal starts where the stimulus is detected.", "It goes in to the spinal cord, across, then out to a muscle."], [REFLEX.map((x) => x.name).join(" → ")], { order: reflexOrder() }),
    () => { const d = r.int(5, 25), t = Math.sqrt((2 * d / 100) / 9.8);
      return { q: `A ruler falls **${d} cm** before a student catches it. Using $d = \\frac{1}{2} g t^2$ with $g = 9.8$ m/s², what is the reaction time in seconds? (3 decimal places)`, a: { kind: "num", value: +t.toFixed(3), tol: 0.0021, unit: "s" }, unit: "s", data: { d, g: 9.8 },
        hints: ["Change cm to metres first.", "Rearrange: $t = \\sqrt{2d / g}$."], steps: [`$d = ${d}$ cm $= ${fmt(d / 100, 2)}$ m`, `$t = \\sqrt{2 \\times ${fmt(d / 100, 2)} \\div 9.8} = \\sqrt{${fmt(2 * d / 100 / 9.8, 5)}} \\approx ${t.toFixed(3)}$ s`] }; },
    () => { const t = r.pick([0.15, 0.16, 0.18, 0.2, 0.22, 0.25]), d = 0.5 * 9.8 * t * t * 100;
      return { q: `If your reaction time is **${t} s**, how far (in cm) does a dropped ruler fall before you catch it? Use $g = 9.8$ m/s².`, a: { kind: "num", value: +d.toFixed(2), tol: 0.06, unit: "cm" }, unit: "cm", data: { t, g: 9.8 },
        hints: ["Use $d = \\frac{1}{2} g t^2$.", "The answer comes out in metres; multiply by 100 for cm."], steps: [`$d = 0.5 \\times 9.8 \\times ${t}^2 = ${fmt(d / 100, 4)}$ m`, `$= ${fmt(d, 2)}$ cm`] }; },
    () => { const mv = r.int(3, 13), v = REST + mv;
      return mc(r, `A stimulus raises a neuron's membrane from ${REST} mV to ${v} mV. The threshold is ${THRESH} mV. What happens?`, "Nothing: the bump fades and no action potential is sent",
        ["A small action potential is sent", "A full-size action potential is sent", "The neuron sends a signal backwards"],
        ["Compare the new voltage with the threshold.", `${v} mV is below ${THRESH} mV.`], [`${v} mV never reaches the ${THRESH} mV threshold, so no spike fires; the small change just dies away. Neurons are all-or-none.`], { mv }); },
    () => mc(r, "A stimulus that is already strong enough to fire a neuron is made twice as strong. What happens to the height of the action potential?", "It stays the same height (all-or-none)",
      ["It doubles", "It halves", "It becomes a little taller"],
      ["Once threshold is reached, the spike runs its full course.", "Strength is coded in another way."], [`Every action potential peaks at about the same voltage (around +${PEAK} mV here). A stronger stimulus makes spikes come more often, not taller.`], { topic: "allornone" }),
    () => mc(r, "What does the refractory period do?", "It stops a neuron firing again straight away, so signals travel one way and stay separate",
      ["It makes the action potential taller", "It lets the neuron rest for several minutes", "It reverses the direction of the signal"],
      ["Think about what happens just after a spike.", "The part of the axon that just fired can't fire again for a moment."], ["Just after a spike the neuron cannot fire (absolute refractory period) and then needs a bigger push (relative refractory period). This keeps impulses separate and stops them running backwards."], { topic: "refractory" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Nerves, reflexes & reaction time", area: "science", category: "body",
  grades: ["6", "7", "8", "9", "10", "11", "12"], icon: "🧠",
  desc: "Step through a reflex arc, fire a neuron and graph its action potential, and measure your reaction time with a falling ruler.",
  topics: ["nervous system", "neurons", "reflexes", "reflex arc", "action potential", "reaction time", "brain", "spinal cord", "senses", "human body"],
  lesson: `# Fast messages

Your **nervous system** carries messages as electrical impulses along nerve cells (**neurons**). A **reflex** is an automatic, very fast response that protects you. In a **reflex arc** the signal goes: **receptor → sensory neuron → relay neuron in the spinal cord → motor neuron → effector** (a muscle or gland). The spinal cord responds before the brain is even told, which is why you pull away from a hot pan before you feel the pain.

# The action potential
A resting neuron is slightly negative inside, about **−70 mV**. A stimulus nudges the voltage up. If it reaches the **threshold** (about **−55 mV**), sodium channels fly open and the voltage shoots up to about **+30 to +40 mV** (**depolarisation**). Potassium then flows out and the voltage falls (**repolarisation**), briefly overshooting below resting (**hyperpolarisation**).

- **All-or-none:** below threshold, nothing is sent; above it, every spike is the same height.
- **Refractory period:** just after a spike the neuron cannot fire again, then needs a bigger push. That keeps signals one-way and separate.

# Reaction time
A dropped ruler falls according to $d = \\frac{1}{2} g t^2$. Measure how far it falls before you catch it and work back to the time: $t = \\sqrt{2d/g}$. A 15 cm drop means about 0.17 s.

**What to try:** step through the reflex. Fire the neuron with weak and strong stimuli. Add a second stimulus soon after the first to find the refractory period, or two weak ones close together to see them add up. Then test your reactions.`,
  mount,
  challenges: [
    { text: "Follow a signal through **every stage** of the reflex arc.", check: (s) => s.reflexDone, hint: "Touch the hot pan, or press Next step until the hand pulls away." },
    { text: "Give a stimulus that is **too weak** to fire the neuron.", check: (s) => s.apRuns > 0 && s.lastStim > 0 && !s.fired, hint: "The voltage must rise 15 mV to reach threshold. Try 10 mV." },
    { text: "Fire a full **action potential**.", check: (s) => s.fired, hint: "Use a stimulus of 15 mV or more." },
    { text: "Show the **refractory period**: a strong second stimulus that is ignored.", check: (s) => s.secondBlocked, hint: "Fire a spike, add a strong second stimulus and set it to come only 1–2 ms later." },
    { text: "Make two **weak** stimuli add up to a spike (summation).", check: (s) => s.summed, hint: "First stimulus about 10 mV (no spike), second about 10 mV, only 0.5–1 ms later." },
    { text: "Catch the falling ruler **3 times**.", check: (s) => s.attempts >= 3, hint: "Switch to the reaction-time ruler, press Get ready and catch as soon as it moves." },
  ],
  quiz,
};
