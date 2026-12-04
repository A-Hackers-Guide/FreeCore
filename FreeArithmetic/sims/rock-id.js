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

/* =========================== rock-id: pure model =========================== */
// H = Mohs hardness (rocks: typical value for the main minerals), streak, lustre, fizz in dilute acid,
// magnetic, look = what a hand lens shows (deliberately shared between some samples), brk = how it breaks.
const LOOK = {
  cr: "visible interlocking crystals", band: "crystals in light and dark bands", fine: "fine-grained (grains too small to see)",
  lay: "thin layers that split into sheets", glass: "glassy, no grains", holes: "full of holes (vesicles)",
  sand: "cemented sand-sized grains", peb: "cemented rounded pebbles", min: "one mineral (crystals or cleavage pieces)",
};
const ROCKBRK = "breaks unevenly around its grains";
const SAMPLES = {
  granite: { name: "granite", kind: "rock", group: "igneous-intrusive", H: 6.5, streak: "no clear streak", lustre: "glittery crystals", fizz: false, mag: false, look: "cr", brk: ROCKBRK,
    about: "Magma that cooled slowly underground, so its crystals had time to grow big." },
  basalt: { name: "basalt", kind: "rock", group: "igneous-extrusive", H: 6, streak: "no clear streak", lustre: "dull", fizz: false, mag: false, look: "fine", brk: ROCKBRK,
    about: "Lava that cooled quickly at the surface: tiny crystals, dark colour. Ocean floors are made of it." },
  obsidian: { name: "obsidian", kind: "rock", group: "igneous-extrusive", H: 5.5, streak: "no clear streak", lustre: "glassy", fizz: false, mag: false, look: "glass", brk: "curved, shell-like (conchoidal) fracture",
    about: "Lava that cooled so fast no crystals formed at all: natural volcanic glass." },
  pumice: { name: "pumice", kind: "rock", group: "igneous-extrusive", H: 6, streak: "white powder (it crumbles)", lustre: "dull", fizz: false, mag: false, look: "holes", brk: ROCKBRK,
    about: "Frothy lava full of gas bubbles that froze in place; light enough to float." },
  sandstone: { name: "sandstone", kind: "rock", group: "sedimentary", H: 6.5, streak: "gritty: sand grains rub off", lustre: "dull, sandy", fizz: false, mag: false, look: "sand", brk: ROCKBRK,
    about: "Sand grains (mostly quartz) pressed and cemented together." },
  limestone: { name: "limestone", kind: "rock", group: "sedimentary", H: 3, streak: "white", lustre: "dull", fizz: true, mag: false, look: "fine", brk: ROCKBRK,
    about: "Made of calcite, often from shells and skeletons of sea creatures; fossils are common." },
  shale: { name: "shale", kind: "rock", group: "sedimentary", H: 3, streak: "grey to brown", lustre: "dull", fizz: false, mag: false, look: "lay", brk: "crumbles into thin flaky layers",
    about: "Hardened mud and clay laid down in calm water." },
  conglomerate: { name: "conglomerate", kind: "rock", group: "sedimentary", H: 6.5, streak: "no clear streak", lustre: "dull", fizz: false, mag: false, look: "peb", brk: ROCKBRK,
    about: "Rounded pebbles cemented together; the rounding shows they were rolled by rivers or waves." },
  marble: { name: "marble", kind: "rock", group: "metamorphic-nonfoliated", H: 3, streak: "white", lustre: "sugary sparkle", fizz: true, mag: false, look: "cr", brk: ROCKBRK,
    about: "Limestone changed by heat and pressure into interlocking calcite crystals." },
  slate: { name: "slate", kind: "rock", group: "metamorphic-foliated", H: 4, streak: "grey", lustre: "dull to silky sheen", fizz: false, mag: false, look: "lay", brk: "splits into flat, smooth slabs",
    about: "Shale squeezed by pressure so that tiny minerals line up; it splits into roofing slabs." },
  gneiss: { name: "gneiss", kind: "rock", group: "metamorphic-foliated", H: 6.5, streak: "no clear streak", lustre: "glittery bands", fizz: false, mag: false, look: "band", brk: ROCKBRK,
    about: "Rock cooked and squeezed deep underground until its minerals separated into bands." },
  quartz: { name: "quartz", kind: "mineral", group: "mineral", H: 7, streak: "none (harder than the plate) or white", lustre: "glassy", fizz: false, mag: false, look: "min", brk: "no cleavage: curved, shell-like fracture",
    about: "Silicon dioxide; six-sided crystals. Hardness 7 on Mohs scale." },
  feldspar: { name: "feldspar (orthoclase)", kind: "mineral", group: "mineral", H: 6, streak: "white", lustre: "glassy", fizz: false, mag: false, look: "min", brk: "two flat cleavages at about 90°",
    about: "The most common mineral group in Earth's crust; orthoclase is 6 on Mohs scale." },
  calcite: { name: "calcite", kind: "mineral", group: "mineral", H: 3, streak: "white", lustre: "glassy", fizz: true, mag: false, look: "min", brk: "three cleavages: breaks into rhombs",
    about: "Calcium carbonate: fizzes in acid and is 3 on Mohs scale." },
  halite: { name: "halite", kind: "mineral", group: "mineral", H: 2.5, streak: "white", lustre: "glassy", fizz: false, mag: false, look: "min", brk: "three cleavages at 90°: breaks into cubes",
    about: "Rock salt (sodium chloride). Its cubes form as salty water evaporates." },
  gypsum: { name: "gypsum", kind: "mineral", group: "mineral", H: 2, streak: "white", lustre: "pearly to silky", fizz: false, mag: false, look: "min", brk: "one perfect cleavage into thin plates",
    about: "Soft enough to scratch with a fingernail (2 on Mohs scale); used for plaster." },
  magnetite: { name: "magnetite", kind: "mineral", group: "mineral", H: 6, streak: "black", lustre: "metallic", fizz: false, mag: true, look: "min", brk: "no cleavage: uneven fracture",
    about: "An iron oxide that is strongly magnetic." },
  pyrite: { name: "pyrite", kind: "mineral", group: "mineral", H: 6.5, streak: "greenish-black", lustre: "metallic (brassy)", fizz: false, mag: false, look: "min", brk: "no cleavage: uneven fracture",
    about: "'Fool's gold': iron sulfide. Real gold is soft and leaves a gold streak; pyrite is hard with a greenish-black streak." },
  hematite: { name: "hematite", kind: "mineral", group: "mineral", H: 6, streak: "red-brown", lustre: "metallic to dull earthy", fizz: false, mag: false, look: "min", brk: "no cleavage: uneven fracture",
    about: "An iron oxide; even silvery pieces leave a red-brown streak." },
  mica: { name: "mica (muscovite)", kind: "mineral", group: "mineral", H: 2.5, streak: "white", lustre: "pearly", fizz: false, mag: false, look: "min", brk: "one perfect cleavage into thin, flexible sheets",
    about: "Peels into sheets thinner than paper." },
  talc: { name: "talc", kind: "mineral", group: "mineral", H: 1, streak: "white", lustre: "pearly to greasy (feels soapy)", fizz: false, mag: false, look: "min", brk: "one cleavage into soft flakes",
    about: "The softest mineral, 1 on Mohs scale." },
};
const IDS_ALL = Object.keys(SAMPLES);
const MOHS = [["talc", 1], ["gypsum", 2], ["calcite", 3], ["fluorite", 4], ["apatite", 5], ["orthoclase feldspar", 6], ["quartz", 7], ["topaz", 8], ["corundum", 9], ["diamond", 10]];
const TOOLS = { nail: ["your fingernail", 2.5], coin: ["a copper coin", 3.5], steel: ["a steel nail", 5.5] };
const TESTS = {
  look: "Hand lens", brk: "Break it", nail: "Fingernail (2.5)", coin: "Copper coin (3.5)", steel: "Steel nail (5.5)",
  glass: "Scratch glass (5.5)", streak: "Streak plate", lustre: "Lustre", acid: "Acid drop", magnet: "Magnet",
};
const TRAYS = { all: "All samples", igneous: "Igneous rocks", sedimentary: "Sedimentary rocks", metamorphic: "Metamorphic rocks", mineral: "Minerals" };
const EQUAL = 0.25;

export const model = {
  SAMPLES, IDS: IDS_ALL, MOHS, TOOLS, TESTS, TRAYS, LOOK,
  // Does a tool of hardness T scratch a sample of hardness H?
  scratch(H, T) { return Math.abs(H - T) <= EQUAL ? "about the same hardness: a faint scratch, hard to tell" : H < T ? "scratched" : "not scratched"; },
  outcome(id, test) {
    const s = SAMPLES[id];
    switch (test) {
      case "look": return LOOK[s.look];
      case "brk": return s.brk;
      case "nail": case "coin": case "steel": return model.scratch(s.H, TOOLS[test][1]);
      case "glass": return Math.abs(s.H - 5.5) <= EQUAL ? "about the same as glass: hard to tell" : s.H > 5.5 ? "scratches the glass" : "does not scratch glass";
      case "streak": return s.streak;
      case "lustre": return s.lustre;
      case "acid": return s.fizz ? "fizzes! (bubbles of carbon dioxide)" : "no fizz";
      case "magnet": return s.mag ? "attracts the magnet" : "not magnetic";
      default: return "";
    }
  },
  // Every sample whose results match all the tests run so far (the key narrows the list).
  candidates(tests) { return IDS_ALL.filter((id) => Object.entries(tests).every(([t, o]) => model.outcome(id, t) === o)); },
  inTray(id, tray) {
    const g = SAMPLES[id].group;
    return tray === "all" || (tray === "mineral" ? g === "mineral" : g.startsWith(tray));
  },
  typeName(id) {
    return ({ "igneous-intrusive": "igneous (intrusive)", "igneous-extrusive": "igneous (extrusive)", sedimentary: "sedimentary", "metamorphic-foliated": "metamorphic (foliated)",
      "metamorphic-nonfoliated": "metamorphic (non-foliated)", mineral: "mineral" })[SAMPLES[id].group];
  },
  pickSample(tray, rnd, not) {
    const pool = IDS_ALL.filter((id) => model.inTray(id, tray) && id !== not);
    return pool[Math.floor(rnd() * pool.length) % pool.length];
  },
  runTest(S, test) { S.tests[test] = model.outcome(S.sample, test); return S.tests[test]; },
  identify(S, guess) {
    const ok = guess === S.sample;
    if (ok) S.solved.push({ id: S.sample, kind: SAMPLES[S.sample].kind, group: SAMPLES[S.sample].group, tests: Object.keys(S.tests), left: model.candidates(S.tests).length });
    else S.wrong++;
    return ok;
  },
  newSample(S, id) { S.sample = id; S.tests = {}; return S; },
  initialState: () => ({ tray: "all", sample: "granite", tests: {}, solved: [], wrong: 0 }),
  snapshot(S) {
    return { tray: S.tray, sample: S.sample, tests: { ...S.tests }, testsRun: Object.keys(S.tests), candidates: model.candidates(S.tests),
      solved: S.solved.map((x) => ({ ...x, tests: x.tests.slice() })), wrong: S.wrong };
  },
};

/* =========================== rock-id: sim =========================== */
const ID = "rock-id";
// small seeded generator for drawing textures
function srng(str) { let a = 0; for (const ch of str) a = (a * 31 + ch.charCodeAt(0)) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const STREAK_COL = { white: "#ffffff", black: "#111111", "greenish-black": "#1f3326", "red-brown": "#8a3324", "grey": "#6b7280", "grey to brown": "#78716c" };

export default {
  id: ID,
  title: "Rock & mineral identification",
  area: "science",
  category: "earth",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10"],
  icon: "🔍",
  desc: "Run real field tests (hardness, streak, lustre, acid, magnet, hand lens) on a mystery sample and use the narrowing key to identify 21 rocks and minerals.",
  topics: ["rocks", "minerals", "rock identification", "mineral identification", "mohs hardness", "streak test", "lustre", "igneous rocks", "sedimentary rocks", "metamorphic rocks", "dichotomous key"],
  lesson: `# What to try
You get a **mystery sample**. Run tests on it like a geologist, one at a time. After each test the **key** crosses out every rock or mineral that would have given a different result. When you think you know, choose a name and press **Identify**. Use the tray menu to practise just igneous, sedimentary or metamorphic rocks, or minerals.

# The tests
**Hardness** uses the Mohs scale from 1 (talc) to 10 (diamond): gypsum 2, calcite 3, fluorite 4, apatite 5, orthoclase feldspar 6, quartz 7. Something can only be scratched by something harder. A fingernail is about 2.5, a copper coin about 3.5, a steel nail and window glass about 5.5. So if a sample scratches glass, it is harder than 5.5.

**Streak** is the colour of the powder left when you rub a mineral on a rough white tile. It is often different from the colour of the lump: shiny grey hematite leaves a red-brown streak, brassy pyrite a greenish-black one, magnetite a black one.

**Lustre** is how the surface reflects light: metallic, glassy, pearly, dull... **Acid** (a drop of dilute acid) makes calcite fizz, so limestone and marble fizz too. Only **magnetite** pulls on a magnet. **Breaking** shows cleavage: mica peels into sheets, halite breaks into cubes, quartz breaks with curved surfaces.

# Rock families
**Igneous** rocks cool from melted rock. Slow cooling underground gives big crystals (granite); fast cooling of lava gives tiny crystals (basalt), glass (obsidian) or a froth of holes (pumice). **Sedimentary** rocks are cemented grains or shells: sandstone, conglomerate, shale, limestone. **Metamorphic** rocks are changed by heat and pressure: shale becomes **slate**, which splits into flat sheets, and deeper still minerals separate into the bands of **gneiss** (these lined-up textures are called foliated); limestone becomes **marble**.`,

  mount(root, ctx) {
    const P = `.sim-${ID}-`;
    const extra = `${P}res{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:.88em}
${P}res li{background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:5px 8px}
${P}res b{color:var(--accent)}
${P}cands{display:flex;flex-wrap:wrap;gap:4px;font-size:.82em}
${P}cands span{border:1px solid var(--line);border-radius:999px;padding:2px 8px}
${P}cands span${P}out{opacity:.4;text-decoration:line-through}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    model.newSample(S, model.pickSample("all", Math.random));
    let fizzT = 0;

    const view = K.canvas({ aspect: 0.62, minH: 230, maxH: 460, label: "The mystery sample", draw: () => draw() });

    function blob(g, cx, cy, R, rnd) {
      const n = 14, pts = [];
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = R * (0.75 + 0.3 * rnd()); pts.push([cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 0.85]); }
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    }
    function poly(g, pts, fill, stroke) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } }
    function speck(g, rnd, cx, cy, R, n, cols, size) {
      for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(rnd() * cols.length)]; const x = cx + (rnd() * 2 - 1) * R * 1.3, y = cy + (rnd() * 2 - 1) * R, s = size * (0.5 + rnd()); g.fillRect(x, y, s, s * (0.6 + rnd() * 0.8)); }
    }

    function drawRock(g, id, cx, cy, R) {
      const rnd = srng(id), shape = srng(id + "shape");
      g.save(); blob(g, cx, cy, R, shape); g.clip();
      const fillAll = (c) => { g.fillStyle = c; g.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4); };
      switch (id) {
        case "granite": fillAll("#d9c5b9"); speck(g, rnd, cx, cy, R, 260, ["#e8a0a0", "#f5f1ea", "#9ca3af", "#1f2937", "#d98c7a"], R * 0.09); break;
        case "marble": fillAll("#f3f4f6"); speck(g, rnd, cx, cy, R, 220, ["#ffffff", "#e5e7eb", "#f9fafb"], R * 0.07);
          g.strokeStyle = "rgba(100,116,139,.45)"; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - R * 1.4, cy - R + rnd() * R * 2); g.bezierCurveTo(cx - R * 0.3, cy - R * rnd(), cx + R * 0.3, cy + R * rnd(), cx + R * 1.4, cy - R + rnd() * R * 2); g.stroke(); } break;
        case "gneiss": for (let k = -8; k < 8; k++) { g.fillStyle = k % 2 ? "#374151" : "#ece3d8"; g.beginPath(); for (let x = -1.5; x <= 1.5; x += 0.1) g.lineTo(cx + x * R, cy + (k * 0.16 + 0.07 * Math.sin(x * 4 + k)) * R); for (let x = 1.5; x >= -1.5; x -= 0.1) g.lineTo(cx + x * R, cy + ((k + 1) * 0.16 + 0.07 * Math.sin(x * 4 + k + 1)) * R); g.fill(); }
          speck(g, rnd, cx, cy, R, 90, ["#f0c0b0", "#111827"], R * 0.06); break;
        case "basalt": fillAll("#3a4250"); speck(g, rnd, cx, cy, R, 300, ["#4b5563", "#2d333d"], R * 0.03); g.fillStyle = "#1f242c"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(cx + (rnd() * 2 - 1) * R, cy + (rnd() * 2 - 1) * R * 0.7, R * 0.03 + rnd() * R * 0.03, 0, 7); g.fill(); } break;
        case "limestone": fillAll("#d4d6d9"); speck(g, rnd, cx, cy, R, 300, ["#c4c7cc", "#e3e5e8"], R * 0.03);
          g.strokeStyle = "#8b8f96"; g.lineWidth = 1.5; for (let k = 0; k < 2; k++) { const x = cx + (rnd() - 0.5) * R, y = cy + (rnd() - 0.5) * R * 0.8; for (let j = 0; j < 6; j++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(-0.5 - j * 0.42) * R * 0.25, y + Math.sin(-0.5 - j * 0.42) * R * 0.25); g.stroke(); } g.beginPath(); g.arc(x, y, R * 0.25, Math.PI * 1.15, Math.PI * 1.85 + 0.2); g.stroke(); } break;
        case "shale": for (let k = -12; k < 12; k++) { g.fillStyle = k % 2 ? "#4b5563" : "#565f6d"; g.fillRect(cx - R * 2, cy + k * R * 0.08, R * 4, R * 0.08); } g.strokeStyle = "rgba(0,0,0,.3)"; for (let k = -12; k < 12; k += 3) { g.beginPath(); g.moveTo(cx - R * 2, cy + k * R * 0.08); g.lineTo(cx + R * 2, cy + k * R * 0.08); g.stroke(); } break;
        case "slate": fillAll("#334155"); g.strokeStyle = "rgba(148,163,184,.35)"; g.lineWidth = 1; for (let k = -20; k < 20; k++) { g.beginPath(); g.moveTo(cx - R * 2, cy + k * R * 0.1 - R * 0.3); g.lineTo(cx + R * 2, cy + k * R * 0.1 + R * 0.3); g.stroke(); } break;
        case "obsidian": { fillAll("#0d0d12"); const gr = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, "rgba(255,255,255,.35)"); gr.addColorStop(0.4, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
          g.strokeStyle = "rgba(148,163,184,.5)"; g.lineWidth = 1.5; for (let k = 1; k < 5; k++) { g.beginPath(); g.arc(cx + R * 0.6, cy + R * 0.2, R * 0.18 * k, Math.PI * 0.6, Math.PI * 1.3); g.stroke(); } break; }
        case "pumice": fillAll("#e5e7eb"); speck(g, rnd, cx, cy, R, 120, ["#d1d5db"], R * 0.05); for (let k = 0; k < 90; k++) { g.fillStyle = "#9ca3af"; g.beginPath(); g.ellipse(cx + (rnd() * 2 - 1) * R * 1.3, cy + (rnd() * 2 - 1) * R, R * (0.02 + rnd() * 0.05), R * (0.015 + rnd() * 0.03), 0.3, 0, 7); g.fill(); } break;
        case "sandstone": fillAll("#d9b38c"); speck(g, rnd, cx, cy, R, 600, ["#c2955e", "#f1d7b4", "#b07f4f"], R * 0.035); break;
        case "conglomerate": fillAll("#b8a48a"); speck(g, rnd, cx, cy, R, 200, ["#a08c72", "#cdbba3"], R * 0.03); for (let k = 0; k < 16; k++) { g.fillStyle = ["#6b7280", "#e5e7eb", "#a16207", "#7f1d1d", "#d6d3d1"][k % 5]; g.strokeStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(cx + (rnd() * 2 - 1) * R * 1.2, cy + (rnd() * 2 - 1) * R * 0.8, R * (0.08 + rnd() * 0.12), R * (0.06 + rnd() * 0.08), rnd() * 3, 0, 7); g.fill(); g.stroke(); } break;
        case "talc": fillAll("#e4f1d8"); speck(g, rnd, cx, cy, R, 120, ["#d6e8c4", "#f4faee"], R * 0.08); break;
        case "hematite": fillAll("#57403c"); for (let k = 0; k < 22; k++) { const x = cx + (rnd() * 2 - 1) * R, y = cy + (rnd() * 2 - 1) * R * 0.7, r = R * (0.15 + rnd() * 0.15); const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); gr.addColorStop(0, "#b8b2b0"); gr.addColorStop(1, "#5b2b26"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } break;
        default: fillAll("#999");
      }
      g.restore();
      g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 2; blob(g, cx, cy, R, srng(id + "shape")); g.stroke();
    }

    function drawMineral(g, id, cx, cy, R) {
      const ol = "rgba(0,0,0,.55)";
      if (id === "quartz") { for (const [dx, s] of [[-0.35, 0.8], [0.15, 1], [0.55, 0.7]]) { const x = cx + dx * R, w = R * 0.22 * s, top = cy - R * 0.9 * s, bot = cy + R * 0.7; poly(g, [[x - w, bot], [x - w, top + w], [x, top - w * 0.6], [x + w, top + w], [x + w, bot]], "rgba(224,242,254,.85)", ol); g.strokeStyle = ol; g.beginPath(); g.moveTo(x, top - w * 0.6); g.lineTo(x, bot); g.stroke(); } }
      else if (id === "feldspar") { poly(g, [[cx - R, cy - R * 0.2], [cx - R * 0.6, cy - R * 0.6], [cx + R * 0.9, cy - R * 0.6], [cx + R * 0.9, cy + R * 0.5], [cx - R, cy + R * 0.5]], "#f2a99f", ol); poly(g, [[cx - R, cy - R * 0.2], [cx - R * 0.6, cy - R * 0.6], [cx + R * 0.9, cy - R * 0.6], [cx + R * 0.5, cy - R * 0.2]], "#f7c4bc", ol); }
      else if (id === "calcite") { poly(g, [[cx - R * 0.9, cy + R * 0.5], [cx - R * 0.4, cy - R * 0.6], [cx + R * 0.9, cy - R * 0.6], [cx + R * 0.4, cy + R * 0.5]], "rgba(254,249,195,.9)", ol); poly(g, [[cx - R * 0.4, cy - R * 0.6], [cx - R * 0.1, cy - R * 0.85], [cx + R * 1.15, cy - R * 0.85], [cx + R * 0.9, cy - R * 0.6]], "rgba(254,252,232,.95)", ol); }
      else if (id === "halite" || id === "pyrite") {
        const col = id === "halite" ? ["#f8fafc", "#e2e8f0", "#cbd5e1"] : ["#d4b13a", "#b8962a", "#9c7d1e"], s = R * 0.75;
        poly(g, [[cx - s, cy - s * 0.3], [cx, cy - s * 0.8], [cx + s, cy - s * 0.3], [cx, cy + s * 0.2]], col[0], ol);
        poly(g, [[cx - s, cy - s * 0.3], [cx, cy + s * 0.2], [cx, cy + s * 1.1], [cx - s, cy + s * 0.6]], col[1], ol);
        poly(g, [[cx + s, cy - s * 0.3], [cx, cy + s * 0.2], [cx, cy + s * 1.1], [cx + s, cy + s * 0.6]], col[2], ol);
        if (id === "pyrite") { g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 1; for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(cx - s + k * s / 7, cy - s * 0.3 + k * s * 0.07); g.lineTo(cx - s + k * s / 7, cy + s * 0.6 + k * s * 0.07); g.stroke(); } }
      }
      else if (id === "gypsum") { for (let k = -3; k <= 3; k++) poly(g, [[cx + k * R * 0.22 - R * 0.12, cy + R * 0.7], [cx + k * R * 0.18, cy - R * 0.85 + Math.abs(k) * R * 0.1], [cx + k * R * 0.22 + R * 0.12, cy + R * 0.7]], k % 2 ? "#f5f5f4" : "#e7e5e4", ol); }
      else if (id === "magnetite") { const s = R * 0.85; poly(g, [[cx, cy - s], [cx - s * 0.8, cy], [cx, cy + s], [cx + s * 0.8, cy]], "#16181d", ol); poly(g, [[cx, cy - s], [cx - s * 0.8, cy], [cx + s * 0.15, cy + s * 0.1]], "#3a3f48", null); g.strokeStyle = "rgba(255,255,255,.4)"; g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s * 0.15, cy + s * 0.1); g.lineTo(cx, cy + s); g.stroke(); }
      else if (id === "mica") { for (let k = 6; k >= 0; k--) { const y = cy + k * R * 0.07 - R * 0.2; poly(g, [[cx - R * 0.9, y], [cx - R * 0.45, y - R * 0.5], [cx + R * 0.45, y - R * 0.5], [cx + R * 0.9, y], [cx + R * 0.45, y + R * 0.4], [cx - R * 0.45, y + R * 0.4]], k ? "#bfb8ae" : "rgba(231,229,228,.9)", ol); } }
      else drawRock(g, id, cx, cy, R);
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), s = SAMPLES[S.sample];
      g.clearRect(0, 0, w, hh);
      const R = Math.min(w * 0.26, hh * 0.36), cx = w * 0.4, cy = hh * 0.48;
      if (s.kind === "rock" || S.sample === "talc" || S.sample === "hematite") drawRock(g, S.sample, cx, cy, R); else drawMineral(g, S.sample, cx, cy, R);
      label(g, "Mystery sample", 10, 20, c.muted, 13);
      // streak plate
      if (S.tests.streak) {
        const px = w * 0.74, py = hh * 0.62, pw = Math.min(140, w * 0.22), ph = 50;
        g.fillStyle = "#eef0f2"; g.strokeStyle = "#9ca3af"; g.lineWidth = 1; g.fillRect(px, py, pw, ph); g.strokeRect(px, py, pw, ph);
        const key = Object.keys(STREAK_COL).find((k) => s.streak.startsWith(k));
        if (key) { g.strokeStyle = STREAK_COL[key]; g.lineWidth = 9; g.lineCap = "round"; g.beginPath(); g.moveTo(px + 14, py + ph * 0.6); g.lineTo(px + pw - 14, py + ph * 0.4); g.stroke(); if (key === "white") { g.strokeStyle = "rgba(0,0,0,.15)"; g.lineWidth = 1; g.stroke(); } }
        label(g, "streak plate", px + pw / 2, py + ph + 14, c.muted, 11, "center");
      }
      if (S.tests.acid && s.fizz) {
        g.strokeStyle = "#38bdf8"; g.lineWidth = 1.5;
        for (let k = 0; k < 14; k++) { const a = k * 2.4, rr = R * 0.25 * ((k * 37) % 10) / 10, yy = cy - R * 0.5 - ((fizzT * 40 + k * 13) % (R * 0.8)); g.beginPath(); g.arc(cx + Math.cos(a) * rr, yy, 3 + (k % 3), 0, 7); g.stroke(); }
      }
      if (S.tests.magnet) label(g, s.mag ? "🧲 snaps to the magnet!" : "🧲 no pull", w * 0.74, hh * 0.25, s.mag ? "#ef4444" : c.muted, 14, "left");
    }

    const resList = h("ul", { class: K.P + "res", "aria-live": "polite" });
    const candBox = h("div", { class: K.P + "cands" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const tally = h("p", { class: K.P + "note" });
    function update() {
      const st = model.snapshot(S);
      resList.replaceChildren(...(st.testsRun.length ? st.testsRun.map((t) => h("li", null, h("b", { text: TESTS[t] + ": " }), S.tests[t])) : [h("li", { text: "No tests yet. Pick a test below." })]));
      const live = new Set(st.candidates);
      candBox.replaceChildren(...IDS_ALL.map((id) => h("span", { class: live.has(id) ? null : K.P + "out", text: SAMPLES[id].name })));
      candCount.textContent = `Key: ${st.candidates.length} of ${IDS_ALL.length} still possible`;
      tally.textContent = `Identified: ${S.solved.length} · wrong guesses: ${S.wrong}`;
      for (const [t, b] of Object.entries(testBtns)) b.setAttribute("aria-pressed", String(t in S.tests));
    }
    const candCount = h("div", { class: K.P + "h" });
    const redraw = () => { draw(); update(); };

    let fizzLoop = null, fizzTimer = 0;
    K.cleanup(() => clearTimeout(fizzTimer));
    const testBtns = {};
    for (const t of Object.keys(TESTS)) {
      testBtns[t] = K.button(TESTS[t], () => {
        const o = model.runTest(S, t);
        msg.textContent = `${TESTS[t]}: ${o}`;
        if (t === "acid" && SAMPLES[S.sample].fizz && !K.reduced && fizzLoop) { fizzT = 0; fizzLoop.start(); clearTimeout(fizzTimer); fizzTimer = setTimeout(() => { if (fizzLoop) { fizzLoop.stop(); draw(); } }, 2500); }
        redraw(); K.changed();
      }, { "aria-pressed": "false" });
    }
    fizzLoop = K.loop((dt) => { fizzT += dt; draw(); });
    const guessSel = K.select({ label: "My identification", options: IDS_ALL.slice().sort().map((id) => [id, SAMPLES[id].name]), value: "basalt", onChange: () => {} });
    const idBtn = K.button("✅ Identify", () => {
      const g = guessSel.get();
      if (model.identify(S, g)) {
        const s = SAMPLES[S.sample];
        msg.textContent = `Correct! It is ${s.name}: ${model.typeName(S.sample)}. ${s.about}`; K.say("Correct!");
      } else {
        const left = model.candidates(S.tests);
        msg.textContent = left.includes(g) ? `Not ${SAMPLES[g].name}. Your tests still allow it, so run another test to tell them apart.` : `Not ${SAMPLES[g].name}: one of your test results rules it out. Check the key.`;
      }
      redraw(); K.changed();
    });
    const nextBtn = K.button("🪨 New sample", () => { model.newSample(S, model.pickSample(S.tray, Math.random, S.sample)); msg.textContent = "A new mystery sample."; redraw(); K.changed(); });
    const traySel = K.select({ label: "Sample tray", options: Object.entries(TRAYS), value: S.tray, onChange: (v) => { S.tray = v; model.newSample(S, model.pickSample(v, Math.random, S.sample)); msg.textContent = `New sample from: ${TRAYS[v]}.`; redraw(); } });

    K.layout([view.el, h("div", { class: K.P + "btns" }, Object.values(testBtns)), msg, resList],
      [K.heading("Sample"), traySel.el, nextBtn, candCount, candBox, K.heading("Your answer"), guessSel.el, idBtn, tally,
        h("p", { class: K.P + "note", text: "Real field kit: a hand lens, steel nail, copper coin, glass plate, unglazed tile, magnet and dilute acid (wear goggles; never taste samples in a lab)." })]);
    redraw();
    return { destroy() { if (fizzLoop) fizzLoop.stop(); fizzLoop = null; K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Correctly identify an **igneous extrusive** rock (one that cooled from lava at the surface).",
      check: (s) => s.solved.some((x) => x.group === "igneous-extrusive"),
      hint: "Choose the 'Igneous rocks' tray. Extrusive rocks cool fast: tiny crystals (basalt), glass (obsidian) or holes (pumice)." },
    { text: "Use the **acid test** on a sample that fizzes, then identify it.",
      check: (s) => s.solved.some((x) => SAMPLES[x.id].fizz && x.tests.includes("acid")),
      hint: "Calcite fizzes, and so do limestone and marble, which are made of calcite. Hardness and the hand lens tell them apart." },
    { text: "Identify a **mineral** after using the **streak plate**.",
      check: (s) => s.solved.some((x) => x.kind === "mineral" && x.tests.includes("streak")),
      hint: "Try the Minerals tray. Red-brown streak means hematite, greenish-black pyrite, black magnetite." },
    { text: "Identify a **foliated metamorphic** rock.",
      check: (s) => s.solved.some((x) => x.group === "metamorphic-foliated"),
      hint: "Foliated means minerals lined up in layers or bands: slate splits into flat slabs, gneiss has light and dark bands." },
    { text: "Narrow the key down to **just one** possibility before you identify a sample.",
      check: (s) => s.solved.some((x) => x.left === 1),
      hint: "Keep running different tests until only one name is left in the key, then press Identify." },
  ],

  quiz(r) {
    const out = [];
    // 1. hardness window
    const win = r.int(0, 3);
    const W = [
      { q: "is scratched by your fingernail (about 2.5)", ok: ["talc", "gypsum"], bad: ["calcite", "fluorite", "quartz", "orthoclase feldspar", "topaz"] },
      { q: "is NOT scratched by your fingernail (2.5) but IS scratched by a copper coin (3.5)", ok: ["calcite"], bad: ["talc", "quartz", "apatite", "orthoclase feldspar", "diamond"] },
      { q: "is NOT scratched by a copper coin (3.5) but IS scratched by a steel nail (5.5)", ok: ["fluorite", "apatite"], bad: ["talc", "gypsum", "quartz", "topaz", "corundum"] },
      { q: "scratches glass (about 5.5)", ok: ["quartz", "topaz", "orthoclase feldspar"], bad: ["talc", "gypsum", "calcite", "fluorite"] },
    ][win];
    const pick1 = r.pick(W.ok), mh = (n) => MOHS.find((m) => m[0] === n)[1];
    out.push(choiceP(r, { q: `A mineral ${W.q}. Which of these could it be?`, correct: `${pick1} (${mh(pick1)})`, wrong: W.bad.map((b) => `${b} (${mh(b)})`),
      hints: ["A tool scratches a mineral only if the tool is harder. Compare each Mohs number with the tools."],
      steps: [`${pick1} has Mohs hardness ${mh(pick1)}, which fits: it ${W.q}.`], data: { window: win, answer: pick1 } }));
    // 2. streak
    const sk = r.pick([["red-brown", "hematite"], ["greenish-black", "pyrite"], ["black, and it pulls on a magnet", "magnetite"]]);
    out.push(choiceP(r, { q: `A metallic-looking mineral leaves a **${sk[0]}** streak. Which mineral is it?`, correct: sk[1], wrong: ["hematite", "pyrite", "magnetite", "quartz", "talc"],
      hints: ["The streak is the colour of the mineral's powder on a white tile."], steps: [`${sk[1][0].toUpperCase() + sk[1].slice(1)} leaves a ${sk[0].split(",")[0]} streak.`], data: { streak: sk[0], answer: sk[1] } }));
    // 3. acid
    const fz = r.pick(["limestone", "marble", "calcite"]);
    out.push(choiceP(r, { q: "A drop of dilute acid on which of these samples will fizz?", correct: fz, wrong: ["granite", "quartz", "basalt", "sandstone", "obsidian"],
      hints: ["Acid reacts with calcium carbonate (calcite) and gives off carbon dioxide."], steps: [`${fz[0].toUpperCase() + fz.slice(1)} is (or is made of) calcite, so it fizzes.`], data: { answer: fz } }));
    // 4. rock family
    const rocks = IDS_ALL.filter((id) => SAMPLES[id].kind === "rock"), rk = r.pick(rocks), fam = SAMPLES[rk].group.split("-")[0];
    out.push(choiceP(r, { q: `${SAMPLES[rk].about} Which rock family does ${SAMPLES[rk].name} belong to?`, correct: fam, wrong: ["igneous", "sedimentary", "metamorphic"],
      hints: ["Igneous: cooled from melted rock. Sedimentary: cemented grains, mud or shells. Metamorphic: changed by heat and pressure."],
      steps: [`${SAMPLES[rk].name[0].toUpperCase() + SAMPLES[rk].name.slice(1)} is ${model.typeName(rk)}.`], data: { rock: rk, family: fam } }));
    // 5. Mohs number
    const [mn, mv] = r.pick(MOHS);
    out.push(numP({ q: `On the Mohs hardness scale (1 to 10), what number is **${mn}**?`, value: mv, tol: 0,
      hints: ["The scale: talc, gypsum, calcite, fluorite, apatite, orthoclase, quartz, topaz, corundum, diamond."], steps: [`${mn[0].toUpperCase() + mn.slice(1)} is ${mv} on the Mohs scale.`], data: { mineral: mn } }));
    return out;
  },
};
