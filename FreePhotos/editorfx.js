// Editor panels for round-4 tools: the "Effects" tab (white-balance eyedropper,
// noise reduction, sharpen radius / threshold, colour grading wheels, B&W mixer,
// colour replace, duotone, halation, light leaks, vignette shape) and the
// "Liquify" tab (push / bloat / pucker / twirl / restore). editor.js passes a
// small context object `E` with getters for the live recipe and its helpers.
import { h, toast, haptic, clamp, device } from "../core/core.js";
import { store } from "./store.js";
import { slider, chipRow } from "./ui.js";
import { render } from "./render.js";
import { MIX_BANDS, DUOTONES, wbFromSample, samplePatch, rgbHsl } from "./fx.js";
import { LIQUIFY_MODES } from "./liquify.js";

export const fxState = () => ({ pick: null, liq: { mode: store.get("liqMode", "push"), size: store.get("liqSize", 12), strength: store.get("liqStrength", 50), hover: null } });

const fxOf = (E) => { if (!E.r.fx || typeof E.r.fx !== "object") E.r.fx = {}; return E.r.fx; };
const group = (title, ...kids) => h("div.ed-group", h("h4", title), ...kids);
const pct = (v) => v + "%";

// A colour wheel: drag the dot (angle = hue, distance = strength 0..100).
function wheel(label, value, onInput, onChange) {
  const dot = h("span.fx-dot");
  const pad = h("div.fx-wheel", { role: "slider", tabindex: "0", "aria-label": label + " colour", "aria-valuetext": "" });
  pad.append(dot);
  const place = (v) => {
    const a = (v.h * Math.PI) / 180, rr = (v.s / 100) * 50;
    dot.style.left = 50 + Math.sin(a) * rr + "%"; dot.style.top = 50 - Math.cos(a) * rr + "%";
    pad.setAttribute("aria-valuetext", v.s ? `Hue ${Math.round(v.h)}°, strength ${v.s}` : "None");
  };
  const cur = { h: value.h || 0, s: value.s || 0 };
  place(cur);
  const fromEvent = (e) => {
    const b = pad.getBoundingClientRect();
    const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
    cur.h = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    cur.s = Math.round(clamp(Math.hypot(dx, dy) / (b.width / 2), 0, 1) * 100);
    place(cur); onInput({ ...cur });
  };
  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId); fromEvent(e);
    const mv = (ev) => fromEvent(ev);
    const up = () => { pad.removeEventListener("pointermove", mv); pad.removeEventListener("pointerup", up); pad.removeEventListener("pointercancel", up); onChange(); };
    pad.addEventListener("pointermove", mv); pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);
  });
  pad.addEventListener("dblclick", () => { cur.s = 0; place(cur); onInput({ ...cur }); onChange(); });
  pad.addEventListener("keydown", (e) => {
    const k = e.key;
    if (k === "ArrowLeft" || k === "ArrowRight") cur.h = (cur.h + (k === "ArrowRight" ? 10 : -10) + 360) % 360;
    else if (k === "ArrowUp" || k === "ArrowDown") cur.s = clamp(cur.s + (k === "ArrowUp" ? 5 : -5), 0, 100);
    else if (k === "Delete" || k === "Backspace") cur.s = 0;
    else return;
    e.preventDefault(); e.stopPropagation(); place(cur); onInput({ ...cur }); onChange();
  });
  return h("div.fx-wheel-box", pad, h("span.small", label));
}

export function fxPanel(E) {
  const st = E.state;
  const live = (fn) => (v) => { fn(fxOf(E), v); E.schedule(true); };
  const done = () => { E.commit(); E.schedule(); };
  const f = E.r.fx || {};
  const adj = E.r.adj;
  const sl = (label, key, min, max, def = 0, format = String) => slider({ label, min, max, value: f[key] == null ? def : f[key], format, reset: def, onInput: live((o, v) => { o[key] = v; }), onChange: done });
  const adjSl = (label, key, min, max) => slider({ label, min, max, value: adj[key] || 0, onInput: (v) => { if (v) E.r.adj[key] = v; else delete E.r.adj[key]; E.schedule(true); }, onChange: done });

  // white balance
  const pickBtn = (mode, text) => h("button.btn.sm" + (st.pick === mode ? ".primary" : ".ghost"), { type: "button", onclick: () => { st.pick = st.pick === mode ? null : mode; E.buildPanel(); if (st.pick) toast(mode === "wb" ? "Tap something that should be grey or white." : "Tap the colour you want to change.", { ms: 2200 }); } }, h("span", { html: E.icon("eyedrop"), style: "display:contents" }), st.pick === mode ? "Tap the photo…" : text);
  const wb = group("White balance",
    h("div.row.wrap", pickBtn("wb", "Pick neutral grey"),
      adj.temperature || adj.tint ? h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { delete E.r.adj.temperature; delete E.r.adj.tint; E.buildPanel(); }) }, "Reset") : null),
    h("p.small.muted", `Warmth ${adj.temperature || 0}, tint ${adj.tint || 0}. Fine-tune them in Adjust.`));

  // detail
  const detail = group("Noise & sharpening",
    sl("Noise reduction", "denoise", 0, 100),
    sl("Colour noise", "colorNoise", 0, 100),
    adjSl("Sharpen", "sharpen", 0, 100),
    sl("Sharpen radius", "sharpRadius", 5, 40, 10, (v) => (v / 10).toFixed(1) + " px"),
    sl("Masking (edges only)", "sharpThreshold", 0, 100));

  // colour grading
  const g = f.grade || {};
  const gw = (k, label) => {
    const v = g[k] || { h: 0, s: 0, l: 0 };
    return h("div.fx-grade-col",
      wheel(label, v, (nv) => { const o = fxOf(E); o.grade = o.grade || {}; o.grade[k] = { ...(o.grade[k] || { l: 0 }), h: nv.h, s: nv.s }; E.schedule(true); }, done),
      slider({ label: "Lum.", min: -100, max: 100, value: v.l || 0, onInput: live((o, val) => { o.grade = o.grade || {}; o.grade[k] = { ...(o.grade[k] || { h: 0, s: 0 }), l: val }; }), onChange: done }));
  };
  const grading = group("Colour grading",
    h("div.fx-grade", gw("sh", "Shadows"), gw("mid", "Midtones"), gw("hi", "Highlights")),
    slider({ label: "Balance", min: -100, max: 100, value: g.bal || 0, onInput: live((o, v) => { o.grade = o.grade || {}; o.grade.bal = v; }), onChange: done }),
    f.grade ? h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { delete fxOf(E).grade; E.buildPanel(); }) }, "Reset grading") : null,
    h("p.small.muted", "Drag a dot away from the centre to tint that range. Double-click a wheel to clear it."));

  // B&W mixer
  const bw = !!f.mixer;
  const mixer = group("Black & white mixer",
    h("label.setting", h("div.grow", "Black & white"), h("span.switch", h("input", { type: "checkbox", checked: bw, onchange: (e) => E.set(() => { const o = fxOf(E); if (e.target.checked) o.mixer = Object.fromEntries(MIX_BANDS.map((b) => [b.key, 0])); else delete o.mixer; E.buildPanel(); }) }), h("i"))),
    bw ? h("div.stack", MIX_BANDS.map((b) => slider({ label: b.label, min: -100, max: 100, value: f.mixer[b.key] || 0, onInput: live((o, v) => { o.mixer = o.mixer || {}; o.mixer[b.key] = v; }), onChange: done })),
      h("div.row.wrap", ...[["Red filter", { red: 40, yellow: 30, green: -10, aqua: -30, blue: -45, magenta: 10 }], ["Green filter", { red: -25, yellow: 20, green: 45, aqua: 10, blue: -20, magenta: -20 }], ["Blue filter", { red: -40, yellow: -30, green: -10, aqua: 20, blue: 45, magenta: 10 }]].map(([n, m]) =>
        h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { fxOf(E).mixer = { ...m }; E.buildPanel(); }) }, n)))) : h("p.small.muted", "Turn on to make the photo black & white and choose how bright each colour becomes, like coloured filters on film."));

  // colour replace
  const rp = f.replace;
  const hueTrack = (label, key, def) => slider({ label, min: 0, max: 359, value: rp ? rp[key] : def, format: (v) => v + "°", reset: def, onInput: live((o, v) => { o.replace = o.replace || { from: 0, range: 30, to: 0, sat: 0, light: 0 }; o.replace[key] = v; }), onChange: done });
  const replace = group("Colour replace",
    h("div.row.wrap", pickBtn("replace", "Pick a colour"), rp ? h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { delete fxOf(E).replace; E.buildPanel(); }) }, "Remove") : null),
    rp ? h("div.stack",
      h("div.fx-swatches", h("span.fx-sw", { style: { background: `hsl(${rp.from} 80% 50%)` }, title: "From" }), "→", h("span.fx-sw", { style: { background: `hsl(${rp.to} 80% 50%)` }, title: "To" })),
      hueTrack("From hue", "from", 0), sl2(E, "Range", "range", 5, 90, 30), hueTrack("To hue", "to", 0), sl2(E, "Saturation", "sat", -100, 100, 0), sl2(E, "Lightness", "light", -100, 100, 0)) : h("p.small.muted", "Change one colour into another: a red car to blue, autumn leaves to green."));

  // duotone
  const dt = f.duotone;
  const duo = group("Duotone",
    h("div.chips.wrap", h("button.chip" + (dt ? "" : ".on"), { type: "button", onclick: () => E.set(() => { delete fxOf(E).duotone; E.buildPanel(); }) }, "Off"),
      DUOTONES.map(([n, a, b]) => h("button.chip" + (dt && dt.dark === a && dt.light === b ? ".on" : ""), { type: "button", onclick: () => E.set(() => { fxOf(E).duotone = { dark: a, light: b, amount: dt ? dt.amount : 100 }; E.buildPanel(); }) },
        h("span.fx-duo", { style: { background: `linear-gradient(90deg, ${a}, ${b})` } }), n))),
    dt ? h("div.stack",
      h("div.row", h("label.field", h("span.small.muted", "Shadows"), h("input.input", { type: "color", value: dt.dark, oninput: (e) => { fxOf(E).duotone.dark = e.target.value; E.schedule(true); }, onchange: done })),
        h("label.field", h("span.small.muted", "Highlights"), h("input.input", { type: "color", value: dt.light, oninput: (e) => { fxOf(E).duotone.light = e.target.value; E.schedule(true); }, onchange: done }))),
      slider({ label: "Amount", min: 0, max: 100, value: dt.amount, format: pct, reset: 100, onInput: live((o, v) => { o.duotone.amount = v; }), onChange: done })) : null);

  // film
  const lk = f.leak;
  const film = group("Film",
    sl("Halation", "halation", 0, 100),
    slider({ label: "Light leak", min: 0, max: 100, value: lk ? lk.amount : 0, format: String, onInput: live((o, v) => { o.leak = { seed: (o.leak && o.leak.seed) || 1 + Math.floor(Math.random() * 9999), hue: (o.leak && o.leak.hue) != null ? o.leak.hue : 25, amount: v }; }), onChange: () => { done(); E.buildPanel(); } }),
    lk ? slider({ label: "Leak colour", min: 0, max: 359, value: lk.hue, format: (v) => v + "°", reset: 25, onInput: live((o, v) => { o.leak.hue = v; }), onChange: done }) : null,
    lk ? h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { fxOf(E).leak.seed = 1 + Math.floor(Math.random() * 99998); }) }, "Shuffle leak") : null,
    adjSl("Grain", "grain", 0, 100));

  // vignette
  const vig = group("Vignette",
    adjSl("Amount", "vignette", -100, 100),
    sl("Shape (round → square)", "vigShape", 0, 100),
    sl("Feather", "vigFeather", 0, 100, 50));

  return h("div.stack.ed-fx",
    wb, detail, grading, mixer, replace, duo, film, vig,
    E.r.fx ? h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { E.r.fx = null; E.buildPanel(); }) }, "Reset all effects") : null);
}
function sl2(E, label, key, min, max, def) {
  const rp = (E.r.fx && E.r.fx.replace) || {};
  return slider({ label, min, max, value: rp[key] == null ? def : rp[key], reset: def, format: (v) => (min < 0 && v > 0 ? "+" + v : String(v)), onInput: (v) => { const o = fxOf(E); o.replace = o.replace || { from: 0, range: 30, to: 0, sat: 0, light: 0 }; o.replace[key] = v; E.schedule(true); }, onChange: () => { E.commit(); E.schedule(); } });
}

// Eyedropper tap on the photo (x, y normalised to the view). Returns true if it consumed the tap.
export function fxPick(E, x, y) {
  const st = E.state;
  if (!st.pick) return false;
  const mode = st.pick;
  try {
    if (mode === "wb") {
      // sample the photo without colour edits: tone curves are the same on R, G and B, so grey stays grey
      const base = render(E.draftSrc, { ...E.r, adj: {}, filter: null, curves: null, hsl: null, split: null, levels: null, lut: null, fx: null, local: [], overlays: [] }, { maxSide: 700, noPixels: true, noOverlays: true });
      const id = base.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, base.width, base.height);
      const [R, G, B] = samplePatch(id, Math.round(x * (base.width - 1)), Math.round(y * (base.height - 1)), 3);
      const { temperature, tint } = wbFromSample(R, G, B);
      E.set(() => { if (temperature) E.r.adj.temperature = temperature; else delete E.r.adj.temperature; if (tint) E.r.adj.tint = tint; else delete E.r.adj.tint; });
      toast(Math.abs(temperature) >= 99 || Math.abs(tint) >= 99 ? "That's a strong cast: white balance set as far as it goes." : "White balance set.", { ms: 1600 });
    } else if (mode === "replace") {
      const c = E.view.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, E.view.width, E.view.height);
      const [R, G, B] = samplePatch(c, Math.round(x * (E.view.width - 1)), Math.round(y * (E.view.height - 1)), 3);
      const [hue, s] = rgbHsl(R / 255, G / 255, B / 255);
      if (s < 0.08) toast("That's almost grey: pick something more colourful.");
      else E.set(() => { const o = fxOf(E); o.replace = { from: Math.round(hue), range: (o.replace && o.replace.range) || 30, to: Math.round((hue + 120) % 360), sat: 0, light: 0 }; });
    }
    haptic("select");
  } catch (e) { toast(e.message || "Couldn't read that spot."); }
  st.pick = null;
  E.buildPanel();
  return true;
}

/* -------------------------------------------------------------- liquify */

export function liquifyPanel(E) {
  const L = E.state.liq;
  const n = (E.r.liquify || []).length;
  return h("div.stack",
    chipRow(LIQUIFY_MODES, L.mode, (v) => { L.mode = v; store.set("liqMode", v); }),
    slider({ label: "Brush size", min: 2, max: 40, value: L.size, format: pct, reset: 12, onInput: (v) => { L.size = v; store.set("liqSize", v); E.schedule(); } }),
    slider({ label: "Strength", min: 5, max: 100, value: L.strength, format: pct, reset: 50, onInput: (v) => { L.strength = v; store.set("liqStrength", v); } }),
    n ? h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { E.r.liquify = (E.r.liquify || []).slice(0, -1); if (!E.r.liquify.length) E.r.liquify = null; E.buildPanel(); }) }, "Undo last stroke"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => E.set(() => { E.r.liquify = null; E.buildPanel(); }) }, `Reset (${n})`)) : null,
    h("p.small.muted", "Push drags pixels along your stroke; Bloat enlarges and Pucker shrinks while you hold; Twirl swirls; Restore paints the original back. [ and ] change the size. A stylus pushes harder with more pressure."));
}

export function liquifyPointer(E, e, x, y) {
  const L = E.state.liq;
  const pressure = (ev) => (ev.pointerType === "pen" && ev.pressure > 0 ? 0.3 + ev.pressure * 0.9 : 1);
  const [fx, fy] = E.toFrame(x, y);
  const s = { m: L.mode, r: L.size / 100, s: clamp((L.strength / 100) * pressure(e), 0.02, 1), pts: [[+fx.toFixed(4), +fy.toFixed(4)]] };
  if (!Array.isArray(E.r.liquify)) E.r.liquify = [];
  E.r.liquify.push(s);
  let last = [x, y];
  // bloat / pucker / twirl / restore keep working while the pointer is held still
  const hold = s.m === "push" ? 0 : setInterval(() => { if (s.pts.length < 1500) { s.pts.push(s.pts[s.pts.length - 1].slice()); E.schedule(true); } }, device.lowEnd ? 120 : 70);
  E.schedule(true);
  E.trackPointer(e, (nx, ny, ev) => {
    L.hover = [nx, ny];
    if (Math.hypot((nx - last[0]) * E.view.width, (ny - last[1]) * E.view.height) < 3) return;
    last = [nx, ny];
    const [a, b] = E.toFrame(nx, ny);
    s.pts.push([+a.toFixed(4), +b.toFixed(4)]);
    if (ev && ev.pointerType === "pen") s.s = clamp((L.strength / 100) * pressure(ev), 0.02, 1);
    E.schedule(true);
  }, () => { clearInterval(hold); E.commit(); E.schedule(); E.buildPanel(); });
}

export function paintLiquify(E, ctx) {
  const L = E.state.liq;
  if (!L.hover) return;
  const { FW, FH } = E.frameScale();
  const R = (L.size / 100) * Math.min(FW, FH);
  ctx.save();
  ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 3;
  ctx.beginPath(); ctx.arc(L.hover[0] * E.view.width, L.hover[1] * E.view.height, R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(L.hover[0] * E.view.width, L.hover[1] * E.view.height, R * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
