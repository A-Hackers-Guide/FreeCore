/* ---- sim kit: shared helpers, copied into every physics sim so each module stands alone.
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

// Canvas drawing helpers.
function arrow(g, x1, y1, x2, y2, color, width = 3, head = 10) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return;
  const ux = dx / L, uy = dy / L, hd = Math.min(head, L * 0.6);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width; g.lineCap = "round";
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * hd * 0.8, y2 - uy * hd * 0.8); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - ux * hd - uy * hd * 0.55, y2 - uy * hd + ux * hd * 0.55);
  g.lineTo(x2 - ux * hd + uy * hd * 0.55, y2 - uy * hd - ux * hd * 0.55); g.closePath(); g.fill();
}
function label(g, text, x, y, color, size = 13, align = "left", base = "alphabetic") {
  g.fillStyle = color; g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.textBaseline = base; g.fillText(text, x, y);
}
/* ---- end sim kit ---- */

/* =========================== ocean-acid: pure model =========================== */
// Simplified, calibrated models (not a full chemistry solver):
// * Clean rain is about pH 5.6 because CO2 dissolves to make weak carbonic acid.
// * SO2 and NOx add strong acid: [H+] = 10^-5.6 + kS·SO2 + kN·NOx (emission levels 0–100), calibrated so
//   full emissions give rain near pH 4. Scrubbers remove 95% of the SO2, catalytic converters 80% of the NOx.
// * Ocean surface pH = 8.18 − 0.7·log10(CO2 / 280 ppm): 280 → 8.18, 420 → about 8.06, 560 → about 7.97.
// * Aragonite saturation Ω = Ω0·(CO2 / 280)^−0.62 (Ω0 = 4.2 warm tropical reef water, 1.6 cold polar water);
//   shells and coral skeletons dissolve when Ω < 1.
const H_CLEAN = 10 ** -5.6;
const KS = 6.5e-7, KN = 3.25e-7, SCRUB = 0.95, CAT = 0.8;
const SPECIES = [["snails & clams", 6.0], ["mayflies", 5.5], ["smallmouth bass", 5.5], ["crayfish", 5.5], ["rainbow trout", 5.0], ["yellow perch", 4.5], ["frogs", 4.0]];
const OMEGA0 = { tropical: 4.2, polar: 1.6 };
const OM_EXP = 0.62, PH0 = 8.18, PH_SLOPE = 0.7;
const pHof = (H) => -Math.log10(H);

export const model = {
  H_CLEAN, SPECIES, OMEGA0, CLEAN_RAIN_PH: 5.6,
  rainH(so2, nox, scrub, cat) { return H_CLEAN + KS * so2 * (scrub ? 1 - SCRUB : 1) + KN * nox * (cat ? 1 - CAT : 1); },
  rainPH(so2, nox, scrub, cat) { return pHof(model.rainH(so2, nox, scrub, cat)); },
  // A lake's pH: soft-water granite lakes have little buffer, limestone neutralises acid (CaCO3 + 2H+ → Ca2+ + H2O + CO2).
  lakePH(rainPH, rock) {
    const A = Math.max(0, 10 ** -rainPH - H_CLEAN), x = Math.log10(1 + A / 2e-6);
    return rock === "limestone" ? 8.0 - 0.15 * x : 6.8 - 1.4 * x;
  },
  survivors(lakePH) { return SPECIES.filter(([, t]) => lakePH >= t).map(([n]) => n); },
  // How much faster a marble or limestone statue dissolves than in clean rain (rate taken as proportional to [H+]).
  erosionFactor(rainPH) { return 10 ** -rainPH / H_CLEAN; },
  // ---- ocean ----
  oceanPH(co2) { return PH0 - PH_SLOPE * Math.log10(co2 / 280); },
  hRatio(pHfrom, pHto) { return 10 ** (pHfrom - pHto); },            // times more H+ after the pH falls
  omega(co2, region) { return OMEGA0[region] * (co2 / 280) ** -OM_EXP; },
  carbonatePct(co2) { return 100 * (co2 / 280) ** -OM_EXP; },
  dissolveCO2(region) { return 280 * OMEGA0[region] ** (1 / OM_EXP); },  // CO2 where Ω reaches 1
  shellStatus(om) { return om >= 3 ? "healthy growth" : om >= 2 ? "slower growth" : om >= 1 ? "struggling: shells cost more energy" : "dissolving!"; },
  initialState: () => ({ tab: "rain", so2: 10, nox: 10, scrub: false, cat: false, rock: "granite", madeAcid: false,
    co2: 350, region: "tropical", seen280: false, seen420: false, ratioSolved: false }),
  setRain(S, patch) {
    Object.assign(S, patch);
    if (model.rainPH(S.so2, S.nox, S.scrub, S.cat) < 4.5) S.madeAcid = true;
    return S;
  },
  setCO2(S, v) { S.co2 = v; if (v === 280) S.seen280 = true; if (v === 420) S.seen420 = true; return S; },
  // Learner's answer for "how many times more H+ than pre-industrial?" (within 3%).
  checkRatio(S, ans) {
    const want = model.hRatio(PH0, model.oceanPH(S.co2));
    const ok = S.co2 !== 280 && Number.isFinite(ans) && Math.abs(ans - want) <= 0.03 * want;
    if (ok) S.ratioSolved = true;
    return { ok, want };
  },
  snapshot(S) {
    const rainPH = model.rainPH(S.so2, S.nox, S.scrub, S.cat), lake = model.lakePH(rainPH, S.rock), oPH = model.oceanPH(S.co2), om = model.omega(S.co2, S.region);
    return { tab: S.tab, so2: S.so2, nox: S.nox, scrub: S.scrub, cat: S.cat, rock: S.rock, madeAcid: S.madeAcid,
      rainPH, lakePH: lake, survivors: model.survivors(lake), allSurvive: model.survivors(lake).length === SPECIES.length, erosion: model.erosionFactor(rainPH),
      co2: S.co2, region: S.region, oceanPH: oPH, dPH: PH0 - oPH, hIncreasePct: (model.hRatio(PH0, oPH) - 1) * 100, omega: om,
      carbonatePct: model.carbonatePct(S.co2), shell: model.shellStatus(om), dissolveAt: model.dissolveCO2(S.region),
      seen280: S.seen280, seen420: S.seen420, ratioSolved: S.ratioSolved };
  },
};

/* =========================== ocean-acid: sim =========================== */
const ID = "ocean-acid";
const phColor = (p) => { const t = clamp((p - 4) / 4.4, 0, 1); return `hsl(${Math.round(t * 200)},80%,50%)`; };
export default {
  id: ID,
  title: "Acid rain & ocean acidification",
  area: "science",
  category: "environment",
  grades: ["6", "7", "8", "9", "10", "11", "12"],
  icon: "🌧️",
  desc: "Control power-plant and traffic emissions to make or prevent acid rain and see lakes, fish and statues respond, then raise atmospheric CO2 and watch ocean pH and shell-building fall.",
  topics: ["acid rain", "ocean acidification", "ph scale", "carbon dioxide", "sulfur dioxide", "nitrogen oxides", "pollution", "coral reefs", "carbonate", "buffering", "climate change", "human impact"],
  lesson: `# Acid rain
Even clean rain is slightly acidic, about **pH 5.6**, because carbon dioxide dissolves in raindrops and forms weak carbonic acid. Burning coal releases **sulfur dioxide** (SO₂), and hot car engines and power plants make **nitrogen oxides** (NOₓ). In the air these turn into sulfuric and nitric acid, and rain below pH 5.6 is called **acid rain**.

Raise the emission sliders and watch the rain pH fall. **Scrubbers** spray a wet limestone slurry through the smokestack gas and remove most of the SO₂; **catalytic converters** clean car exhaust. Lakes on **granite** have little to neutralise acid, so their pH drops and animals disappear: as a rough guide, snails and clams struggle below about pH 6, many fish below 5, and below about 4.5 only a few hardy animals such as some frogs remain. Lakes on **limestone** are protected because calcium carbonate neutralises the acid. The same reaction slowly dissolves **marble and limestone statues**.

# Ocean acidification
The ocean absorbs about a quarter of the CO₂ we release. CO₂ + water makes carbonic acid, which lowers pH and uses up **carbonate ions** that corals, clams and snails need for their shells. Surface ocean pH was about **8.2** before industry (280 ppm CO₂) and is about **8.1** today (about 420 ppm). That sounds tiny, but pH is a **logarithmic** scale: each drop of 1 means **10 times** more hydrogen ions. A drop of 0.1 means $10^{0.1} \\approx 1.26$ times as many, about **26% more** H⁺.

The **aragonite saturation** $\\Omega$ tells whether seawater makes shell-building easy ($\\Omega > 3$), harder (between 1 and 3) or makes shells dissolve ($\\Omega < 1$). Cold polar water starts closer to 1, so it is affected first. This lab uses simplified, calibrated formulas (pH $\\approx 8.18 - 0.7\\log(\\text{CO}_2/280)$), so the numbers are approximations of real ocean chemistry.`,

  mount(root, ctx) {
    const P = `.sim-${ID}-`;
    const extra = `${P}tabs{display:flex;gap:6px;flex-wrap:wrap}${P}grp{display:flex;flex-direction:column;gap:10px}${P}grp[hidden]{display:none}
${P}ratio{display:flex;gap:6px;flex-wrap:wrap;align-items:center}${P}ratio input{font:inherit;width:7em;min-height:38px;padding:4px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel-2);color:var(--text)}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let tAnim = 0, grow = 1;
    const drops = Array.from({ length: K.lowEnd ? 30 : 70 }, (_, i) => ({ x: ((i * 0.6180339) % 1), y: ((i * 0.381966) % 1) }));
    const view = K.canvas({ aspect: 0.6, minH: 240, maxH: 520, label: "Acid rain scene or ocean scene", draw: () => draw() });

    function drawRain(g, w, hh, c, st) {
      const sky = g.createLinearGradient(0, 0, 0, hh * 0.7);
      sky.addColorStop(0, st.rainPH < 5 ? "#8b8f7a" : "#7fb3e6"); sky.addColorStop(1, "#cfe3f3");
      g.fillStyle = sky; g.fillRect(0, 0, w, hh * 0.7);
      g.fillStyle = "#6b8f4e"; g.fillRect(0, hh * 0.7, w, hh * 0.3);
      // clouds
      g.fillStyle = "rgba(90,95,105,.85)";
      for (let k = 0; k < 4; k++) { const x = w * (0.2 + k * 0.2); for (const [dx, r] of [[-25, 22], [0, 30], [28, 22]]) { g.beginPath(); g.arc(x + dx, hh * 0.12, r * w / 700 + 8, 0, 7); g.fill(); } }
      // rain coloured by pH
      g.strokeStyle = phColor(st.rainPH); g.lineWidth = 2;
      for (const d of drops) { const x = d.x * w, y = hh * 0.17 + ((d.y + (K.reduced ? 0 : tAnim * 0.5)) % 1) * hh * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 9); g.stroke(); }
      // power plant
      const px = w * 0.08, base = hh * 0.7;
      g.fillStyle = "#57534e"; g.fillRect(px, base - hh * 0.12, w * 0.12, hh * 0.12); g.fillRect(px + w * 0.08, base - hh * 0.3, w * 0.025, hh * 0.3);
      const smoke = st.so2 * (st.scrub ? 0.05 : 1) / 100;
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(60,60,60,${0.15 + 0.6 * smoke})`; g.beginPath(); g.arc(px + w * 0.095 + k * 12 + (K.reduced ? 0 : Math.sin(tAnim + k) * 3), base - hh * 0.32 - k * 10, 5 + k * 3 * (0.3 + smoke), 0, 7); g.fill(); }
      if (st.scrub) label(g, "scrubber on", px, base + 14, "#fff", 11);
      // road with cars
      g.fillStyle = "#3f3f46"; g.fillRect(w * 0.24, base + hh * 0.08, w * 0.3, hh * 0.05);
      const cars = Math.round(st.nox / 20);
      for (let k = 0; k < cars; k++) { g.fillStyle = ["#ef4444", "#3b82f6", "#f59e0b", "#a855f7", "#10b981"][k % 5]; const x = w * 0.25 + ((k * 0.19 + (K.reduced ? 0 : tAnim * 0.05)) % 1) * w * 0.27; g.fillRect(x, base + hh * 0.085, w * 0.03, hh * 0.025); }
      // statue
      const sx = w * 0.6, sy = base + hh * 0.2, er = clamp(Math.log10(st.erosion) / 1.6, 0, 1);
      g.fillStyle = "#a8a29e"; g.fillRect(sx - 16, sy - 10, 32, 10);
      g.fillStyle = `rgb(${235 - 40 * er},${232 - 40 * er},${225 - 40 * er})`;
      g.beginPath(); g.arc(sx, sy - 52, 9 - 3 * er, 0, 7); g.fill(); g.fillRect(sx - 8, sy - 42, 16, 32);
      if (er < 0.5) { g.fillRect(sx - 16, sy - 40, 8, 4); g.fillRect(sx + 8, sy - 40, 8, 4); }
      label(g, "marble statue", sx, sy + 12, "#fff", 11, "center");
      // lake + bedrock
      const lx = w * 0.7, lw = w * 0.28, ly = base + hh * 0.05, lh = hh * 0.17;
      g.fillStyle = st.rock === "limestone" ? "#d6d3d1" : "#c9a0a0"; g.fillRect(lx - 6, ly + lh * 0.55, lw + 12, lh * 0.75);
      g.fillStyle = phColor(st.lakePH); g.globalAlpha = 0.85; g.beginPath(); g.ellipse(lx + lw / 2, ly + lh * 0.45, lw / 2, lh * 0.45, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      const n = st.survivors.length;
      for (let k = 0; k < n; k++) { const fx = lx + lw * (0.18 + 0.64 * ((k * 0.37) % 1)), fy = ly + lh * (0.3 + 0.3 * ((k * 0.61) % 1)); g.fillStyle = "#1e293b"; g.beginPath(); g.ellipse(fx, fy, 7, 3.5, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(fx - 6, fy); g.lineTo(fx - 11, fy - 4); g.lineTo(fx - 11, fy + 4); g.fill(); }
      label(g, `lake on ${st.rock}: pH ${fmt(st.lakePH, 1)}`, lx + lw / 2, ly - 6, "#fff", 12, "center");
      label(g, `Rain pH ${fmt(st.rainPH, 2)}`, w - 10, 22, "#111", 15, "right");
    }

    function drawOcean(g, w, hh, c, st) {
      g.fillStyle = "#cfe8f7"; g.fillRect(0, 0, w, hh * 0.25);
      const sea = g.createLinearGradient(0, hh * 0.25, 0, hh);
      sea.addColorStop(0, "#1e88c8"); sea.addColorStop(1, "#0b3d66"); g.fillStyle = sea; g.fillRect(0, hh * 0.25, w, hh * 0.75);
      // CO2 molecules in the air
      const n = Math.round(st.co2 / 40);
      for (let k = 0; k < n; k++) { const x = ((k * 0.6180339 + (K.reduced ? 0 : tAnim * 0.02)) % 1) * w, y = hh * (0.04 + 0.17 * ((k * 0.4142) % 1));
        g.fillStyle = "#111827"; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = "#ef4444"; g.beginPath(); g.arc(x - 7, y, 3.2, 0, 7); g.arc(x + 7, y, 3.2, 0, 7); g.fill(); }
      label(g, `CO₂ ${st.co2} ppm`, 10, hh * 0.25 - 8, "#111", 13);
      // seabed + shell / coral
      g.fillStyle = "#d6c49a"; g.fillRect(0, hh * 0.9, w, hh * 0.1);
      const cx = w * 0.42, cy = hh * 0.88, s = clamp(grow, 0.3, 1.25) * Math.min(w, hh) * 0.2;
      // coral branches
      g.strokeStyle = st.omega < 1 ? "#e7e5e4" : st.omega < 2 ? "#f9a8d4" : "#fb7185"; g.lineCap = "round"; g.lineWidth = Math.max(4, s * 0.1);
      const br = (x, y, a, L, d) => { if (d === 0 || L < 4) return; const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); br(x2, y2, a - 0.45, L * 0.7, d - 1); br(x2, y2, a + 0.4, L * 0.7, d - 1); };
      br(cx, cy, -Math.PI / 2, s * 0.55, 4);
      // clam shell
      const qx = w * 0.72, qy = hh * 0.86, qs = s * 0.55;
      g.fillStyle = st.omega < 1 ? "#d6d3d1" : "#fde68a"; g.beginPath(); g.moveTo(qx - qs, qy); g.quadraticCurveTo(qx, qy - qs * 1.4, qx + qs, qy); g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1.2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + k * qs * 0.4, qy - qs * 0.65); g.stroke(); }
      if (st.omega < 1) { g.fillStyle = "#0b3d66"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(qx - qs * 0.6 + k * qs * 0.24, qy - qs * 0.25 - (k % 2) * qs * 0.15, qs * 0.06, 0, 7); g.fill(); } }
      label(g, `pH ${fmt(st.oceanPH, 2)} · Ω = ${fmt(st.omega, 2)}: ${st.shell}`, w / 2, hh * 0.33, "#fff", 14, "center");
      // pH bar
      const bx = 14, bw = w - 28, by = hh * 0.4, sc = (p) => bx + bw * clamp((p - 7.5) / 0.8, 0, 1);
      const gr = g.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, "#f59e0b"); gr.addColorStop(1, "#22c55e"); g.fillStyle = gr; g.fillRect(bx, by, bw, 8);
      for (const p of [7.6, 7.8, 8.0, 8.2]) label(g, String(p), sc(p), by + 22, "#e0f2fe", 11, "center");
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(sc(st.oceanPH), by - 2); g.lineTo(sc(st.oceanPH) - 6, by - 11); g.lineTo(sc(st.oceanPH) + 6, by - 11); g.fill();
      g.fillStyle = "#e0f2fe"; g.fillRect(sc(8.18) - 1, by - 3, 2, 14); label(g, "pre-industrial", sc(8.18), by - 14, "#e0f2fe", 10, "right");
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), st = model.snapshot(S);
      g.clearRect(0, 0, w, hh);
      if (S.tab === "rain") drawRain(g, w, hh, c, st); else drawOcean(g, w, hh, c, st);
    }

    const outR = K.readouts([["ph", "Rain pH"], ["hx", "H⁺ vs clean rain"], ["lake", "Lake pH"], ["sp", "Lake animals surviving"], ["er", "Statue wear"]]);
    const outO = K.readouts([["ph", "Ocean pH"], ["d", "Drop since 1750"], ["hp", "Extra H⁺"], ["om", "Aragonite Ω"], ["co3", "Carbonate ions"], ["sh", "Shell building"]]);
    const lost = h("p", { class: K.P + "note", "aria-live": "polite" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const ratioQ = h("div");
    function update() {
      const st = model.snapshot(S);
      outR.set("ph", fmt(st.rainPH, 2)); outR.set("hx", "× " + fmt(10 ** -st.rainPH / H_CLEAN, 1)); outR.set("lake", fmt(st.lakePH, 2));
      outR.set("sp", `${st.survivors.length} of ${SPECIES.length}`); outR.set("er", "× " + fmt(st.erosion, 1) + " faster");
      const gone = SPECIES.filter(([n]) => !st.survivors.includes(n)).map(([n, t]) => `${n} (below ~${t})`);
      lost.textContent = gone.length ? "Gone from the lake: " + gone.join(", ") + ". Thresholds are approximate." : "All the lake animals in this lab can live here.";
      outO.set("ph", fmt(st.oceanPH, 3)); outO.set("d", fmt(st.dPH, 3)); outO.set("hp", "+" + fmt(st.hIncreasePct, 0) + "%");
      outO.set("om", fmt(st.omega, 2)); outO.set("co3", fmt(st.carbonatePct, 0) + "% of 1750"); outO.set("sh", st.shell);
      ratioQ.textContent = S.co2 === 280 ? "Move CO₂ away from 280 ppm, then work out how many times more H⁺ there is than before industry."
        : `pH has gone from 8.18 to ${fmt(st.oceanPH, 2)}. How many times more H⁺ ions is that? (Use the unrounded pH ${fmt(st.oceanPH, 3)}.)`;
    }
    const redraw = () => { draw(); update(); };

    // rain controls
    const so2S = K.slider({ label: "Coal power plant (SO₂)", min: 0, max: 100, step: 5, value: S.so2, fmt: (v) => v + "%", onInput: (v) => { model.setRain(S, { so2: v }); redraw(); } });
    const noxS = K.slider({ label: "Car and truck traffic (NOₓ)", min: 0, max: 100, step: 5, value: S.nox, fmt: (v) => v + "%", onInput: (v) => { model.setRain(S, { nox: v }); redraw(); } });
    const scrT = K.toggle({ label: "Scrubbers in the smokestack (−95% SO₂)", checked: S.scrub, onChange: (v) => { model.setRain(S, { scrub: v }); redraw(); } });
    const catT = K.toggle({ label: "Catalytic converters on cars (−80% NOₓ)", checked: S.cat, onChange: (v) => { model.setRain(S, { cat: v }); redraw(); } });
    const rockSel = K.select({ label: "Rock under the lake", options: [["granite", "Granite (little buffering)"], ["limestone", "Limestone (neutralises acid)"]], value: S.rock, onChange: (v) => { S.rock = v; redraw(); } });
    // ocean controls
    const co2S = K.slider({ label: "Atmospheric CO₂", min: 200, max: 1000, step: 10, value: S.co2, fmt: (v) => v + " ppm", onInput: (v) => { model.setCO2(S, v); redraw(); } });
    const preset = (v, t) => K.button(t, () => { model.setCO2(S, v); co2S.set(v); redraw(); K.changed(); });
    const regSel = K.select({ label: "Ocean water", options: [["tropical", "Warm tropical reef"], ["polar", "Cold polar sea"]], value: S.region, onChange: (v) => { S.region = v; redraw(); } });
    const ansIn = h("input", { type: "number", step: "any", inputmode: "decimal", "aria-label": "times more H+" });
    const chk = K.button("Check", () => {
      const res = model.checkRatio(S, Number(ansIn.value));
      msg.textContent = res.ok ? `Yes! 10^(8.18 − ${fmt(model.oceanPH(S.co2), 3)}) ≈ ${fmt(res.want, 2)} times as many H⁺ ions.` : S.co2 === 280 ? "At 280 ppm nothing has changed yet: try another CO₂ level." : "Not quite. Use: ratio = 10 to the power of (old pH − new pH).";
      redraw(); K.changed();
    });

    const grpRain = h("div", { class: K.P + "grp" }, K.heading("Emissions"), so2S.el, noxS.el, scrT.el, catT.el, rockSel.el, outR.el, lost);
    const grpOcean = h("div", { class: K.P + "grp" }, K.heading("Atmosphere"), co2S.el, h("div", { class: K.P + "btns" }, preset(280, "1750: 280"), preset(420, "Today: 420"), preset(560, "Doubled: 560"), preset(1000, "High: 1000")),
      regSel.el, outO.el, K.heading("H⁺ ratio"), ratioQ, h("div", { class: K.P + "ratio" }, ansIn, h("span", { text: "times" }), chk));
    const tabBtn = (t, txt) => K.button(txt, () => { S.tab = t; syncTab(); redraw(); K.changed(); }, { "aria-pressed": String(S.tab === t) });
    const tRain = tabBtn("rain", "🌧️ Acid rain"), tOcean = tabBtn("ocean", "🌊 Ocean");
    function syncTab() { grpRain.hidden = S.tab !== "rain"; grpOcean.hidden = S.tab !== "ocean"; tRain.setAttribute("aria-pressed", String(S.tab === "rain")); tOcean.setAttribute("aria-pressed", String(S.tab === "ocean")); }

    K.layout([h("div", { class: K.P + "tabs" }, tRain, tOcean), view.el, msg], [grpRain, grpOcean,
      h("p", { class: K.P + "note", text: "Simplified, calibrated models: real rain, lakes and oceans vary from place to place." })]);
    syncTab(); redraw();
    const loop = K.loop((dt) => {
      tAnim += dt;
      const target = S.tab === "ocean" ? clamp(0.55 + 0.15 * model.omega(S.co2, S.region), 0.35, 1.2) : grow;
      grow += (target - grow) * Math.min(1, dt * 1.5);
      draw();
    });
    if (!K.reduced) loop.start(); else { grow = clamp(0.55 + 0.15 * model.omega(S.co2, S.region), 0.35, 1.2); }
    // reduced motion: snap the shell size whenever something changes
    const snap = () => { if (K.reduced) { grow = clamp(0.55 + 0.15 * model.omega(S.co2, S.region), 0.35, 1.2); draw(); } };
    K.on(root, "input", snap); K.on(root, "change", snap); K.on(root, "click", snap);
    return { destroy() { loop.stop(); K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Make **acid rain below pH 4.5**, then switch on the **scrubbers** and bring the rain back up to **pH 5.0 or higher**.",
      check: (s) => s.madeAcid && s.scrub && s.rainPH >= 5.0,
      hint: "Push both emission sliders up first. Then turn scrubbers on; car exhaust still adds acid, so add catalytic converters or cut traffic too." },
    { text: "With rain below **pH 4.5**, keep **every** animal in the lake alive.",
      check: (s) => s.rainPH < 4.5 && s.allSurvive,
      hint: "Change the rock under the lake: limestone (calcium carbonate) neutralises the acid." },
    { text: "Show the change from **280 ppm** (before industry) to **420 ppm** (today) on the ocean tab.",
      check: (s) => s.seen280 && s.seen420 && s.co2 === 420,
      hint: "Press the 1750 button, read the pH, then press Today. pH falls from about 8.18 to about 8.06." },
    { text: "In **cold polar water**, find the CO₂ level where shells **start to dissolve** ($\\Omega$ just below 1).",
      check: (s) => s.region === "polar" && s.omega < 1 && s.co2 <= s.dissolveAt + 50,
      hint: "Choose the cold polar sea and raise CO₂ slowly until shell building says 'dissolving'. Stop as soon as it does (around 600 ppm in this model)." },
    { text: "Use the **H⁺ ratio** box to work out how many times more hydrogen ions the ocean has at a CO₂ level of your choice.",
      check: (s) => s.ratioSolved,
      hint: "Ratio $= 10^{(\\text{old pH} - \\text{new pH})}$. For a drop of 0.1: $10^{0.1} \\approx 1.26$." },
  ],

  quiz(r) {
    const out = [];
    // 1. H+ ratio for a pH drop
    const d = r.pick([0.1, 0.2, 0.3, 0.5, 1, 2]), p1 = r.pick([8.2, 7.5, 6.5, 5.6]), ratio = 10 ** d;
    out.push(numP({ q: `A water sample's pH falls from ${p1} to ${fmt(p1 - d, 1)}. How many times more hydrogen ions (H⁺) does it have now? Round to 2 decimal places.`,
      value: round(ratio, 2), tol: Math.max(0.01, round(ratio * 0.01, 2)), hints: ["pH is logarithmic: each 1 unit is a factor of 10.", "Ratio $= 10^{\\text{drop}}$."],
      steps: [`$10^{${d}} \\approx ${fmt(ratio, 2)}$`], data: { from: p1, drop: d } }));
    // 2. percent increase
    const d2 = r.pick([0.05, 0.1, 0.2]), pct = (10 ** d2 - 1) * 100;
    out.push(numP({ q: `Ocean pH drops by ${d2} (for example from 8.${d2 === 0.05 ? "15 to 8.10" : d2 === 0.1 ? "1 to 8.0" : "2 to 8.0"}). By about what percent does the hydrogen-ion concentration increase? Answer to the nearest whole percent.`,
      value: Math.round(pct), tol: 1, unit: "%", hints: ["Find $10^{\\text{drop}}$, then subtract 1 and turn it into a percent."],
      steps: [`$10^{${d2}} \\approx ${fmt(10 ** d2, 3)}$, so H⁺ rises by about ${Math.round(pct)}%.`], data: { drop: d2 } }));
    // 3. clean rain
    out.push(choiceP(r, { q: "Why is even clean, unpolluted rain slightly acidic (about pH 5.6)?",
      correct: "carbon dioxide from the air dissolves in it and forms weak carbonic acid",
      wrong: ["sulfur dioxide from volcanoes is always in it", "rain water is pure H⁺ ions", "clouds contain vinegar", "oxygen makes all water acidic"],
      hints: ["Which gas is in all air and reacts with water?"], steps: ["CO₂ + H₂O → H₂CO₃ (carbonic acid), a weak acid, giving rain a pH near 5.6."], data: { variant: "clean" } }));
    // 4. buffering
    out.push(choiceP(r, { q: "Two lakes get the same acid rain. Which lake's pH will change the least?",
      correct: "a lake sitting on limestone", wrong: ["a lake sitting on granite", "a lake with the most fish", "a lake high in the mountains on bare granite"],
      hints: ["Which rock reacts with acid and neutralises it?"], steps: ["Limestone is calcium carbonate, which neutralises acid (CaCO₃ + 2H⁺ → Ca²⁺ + H₂O + CO₂), so it buffers the lake."], data: { variant: "buffer" } }));
    // 5. acid rain vs clean rain
    const pr = r.pick([3.6, 4.1, 4.6, 5.1]), x = 10 ** (5.6 - pr);
    out.push(numP({ q: `Acid rain has pH ${pr}. Clean rain has pH 5.6. How many times more H⁺ does the acid rain contain? Round to 1 decimal place.`,
      value: round(x, 1), tol: Math.max(0.1, round(x * 0.01, 1)), hints: ["Ratio $= 10^{(5.6 - \\text{pH})}$."],
      steps: [`$10^{5.6 - ${pr}} = 10^{${fmt(5.6 - pr, 1)}} \\approx ${fmt(x, 1)}$`], data: { pH: pr } }));
    return out;
  },
};
