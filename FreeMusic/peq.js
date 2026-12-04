// Parametric EQ + headphone correction: any number of peak / shelf / pass
// filters drawn on a live response graph (drag the dots), a preamp with a
// clipping guard, stereo width (mono ... extra wide), AutoEQ / Equalizer APO
// import and export, and named profiles that can follow your output device
// (headphones, car, speaker) when the browser tells us its name.
// Runs at the end of the effects chain, so it works wherever effects work
// (your library, free music, concerts, downloads; not radio streams).
import { h, icon, iconBtn, dialog, toast, pickFiles, promptDialog, confirmDialog, downloadBlob, uid, rangeFill, menu } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, isStream } from "./store.js";
import { addStage, rebuildFx } from "./effects.js";
import { btn } from "./ui.js";
import { FILTER_TYPES, parseAutoEQ, toAutoEQText, biquadCoeffs, responseDb, logFreqs, suggestPreamp, profileFor, widthGains, cleanFilter } from "./eqmath.js";

const PRESETS = {
  flat: { name: "Flat", preamp: 0, filters: [] },
  bass: { name: "Warm bass", preamp: -4.5, filters: [{ type: "lowshelf", f: 105, gain: 5, q: 0.7 }, { type: "peaking", f: 300, gain: -1, q: 1 }] },
  vocal: { name: "Vocal clarity", preamp: -3, filters: [{ type: "highpass", f: 70, gain: 0, q: 0.7 }, { type: "peaking", f: 250, gain: -2, q: 1.2 }, { type: "peaking", f: 3000, gain: 3, q: 1 }] },
  treble: { name: "Air & sparkle", preamp: -3, filters: [{ type: "highshelf", f: 9000, gain: 3, q: 0.7 }, { type: "peaking", f: 5500, gain: 1, q: 1.4 }] },
  loud: { name: "Late night (low volume)", preamp: -6, filters: [{ type: "lowshelf", f: 90, gain: 6, q: 0.7 }, { type: "highshelf", f: 10000, gain: 4, q: 0.7 }] },
  speech: { name: "Speech", preamp: -2, filters: [{ type: "highpass", f: 100, gain: 0, q: 0.7 }, { type: "peaking", f: 2500, gain: 3, q: 0.9 }, { type: "highshelf", f: 9000, gain: -2, q: 0.7 }] },
  sibilance: { name: "Tame harsh highs", preamp: 0, filters: [{ type: "peaking", f: 6500, gain: -4, q: 3 }, { type: "peaking", f: 8500, gain: -2, q: 2 }] },
};
const DEF = () => ({ enabled: false, active: "default", auto: true, profiles: { default: { id: "default", name: "Default", preamp: 0, filters: [], width: 1 } } });
let state = load();
function load() {
  const s = store.get("peq", null);
  if (!s || typeof s !== "object" || !s.profiles) return DEF();
  for (const p of Object.values(s.profiles)) { p.filters = (p.filters || []).map(cleanFilter); p.preamp = +p.preamp || 0; p.width = p.width == null ? 1 : +p.width; }
  if (!s.profiles[s.active]) s.active = Object.keys(s.profiles)[0];
  return s;
}
const save = () => { store.set("peq", state); emit("peq", state); };
export const peqEnabled = () => !!state.enabled;
export const activeProfile = () => state.profiles[state.active];
const profileUsed = (p) => p && (p.filters.some((f) => f.on !== false) || Math.abs(p.width - 1) > 0.01 || Math.abs(p.preamp) > 0.01);
export const peqActive = () => state.enabled && profileUsed(activeProfile());
export const peqSummary = () => (state.enabled ? `${activeProfile().name}${activeProfile().filters.length ? " · " + activeProfile().filters.length + " filters" : ""}` : "Off");

/* --------------------------------------------------------------- the chain */
addStage({
  active: peqActive,
  build(ctx, at, keep) {
    const p = activeProfile();
    if (p.preamp) { const g = keep(ctx.createGain()); g.gain.value = Math.pow(10, p.preamp / 20); at.connect(g); at = g; }
    for (const f0 of p.filters) {
      if (f0.on === false) continue;
      const f = cleanFilter(f0);
      let n;
      if (ctx.createIIRFilter) {
        // Exact cookbook coefficients (shelves keep their Q, unlike BiquadFilterNode).
        const c = biquadCoeffs(f.type, f.f, f.gain, f.q, ctx.sampleRate);
        n = ctx.createIIRFilter([c.b0, c.b1, c.b2], [1, c.a1, c.a2]);
      } else {
        n = ctx.createBiquadFilter(); n.type = f.type; n.frequency.value = f.f; n.gain.value = f.gain; n.Q.value = f.q;
      }
      keep(n); at.connect(n); at = n;
    }
    if (Math.abs(p.width - 1) > 0.01) {
      const { a, b } = widthGains(p.width);
      const split = keep(ctx.createChannelSplitter(2)), merge = keep(ctx.createChannelMerger(2));
      const ll = keep(ctx.createGain()), lr = keep(ctx.createGain()), rl = keep(ctx.createGain()), rr = keep(ctx.createGain());
      ll.gain.value = a; rr.gain.value = a; lr.gain.value = b; rl.gain.value = b;
      at.connect(split);
      split.connect(ll, 0); split.connect(lr, 0); split.connect(rl, 1); split.connect(rr, 1);
      ll.connect(merge, 0, 0); rl.connect(merge, 0, 0); lr.connect(merge, 0, 1); rr.connect(merge, 0, 1);
      at = merge;
    }
    return at;
  },
});
let rebuildT = 0;
const apply = () => { clearTimeout(rebuildT); rebuildT = setTimeout(rebuildFx, 40); };
export function setPeq(patch) { state = { ...state, ...patch }; save(); apply(); }
function setProfile(patch) { Object.assign(activeProfile(), patch); save(); apply(); }
export function useProfile(id, quiet) {
  if (!state.profiles[id]) return;
  state.active = id; state.enabled = true; save(); apply();
  if (!quiet) toast(`EQ profile: ${state.profiles[id].name}.`);
}

/* ------------------------------------------------------ output devices */
async function outputs() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput"); } catch { return []; }
}
// The device the browser plays to now ("default", or the only one).
export async function currentOutput() {
  const list = await outputs();
  const d = list.find((x) => x.deviceId === "default") || list[0];
  if (!d) return null;
  // Chrome labels the default as "Default - Headphones (Sony ...)": keep the real name.
  return { id: d.groupId || d.deviceId, label: (d.label || "").replace(/^default\s*-\s*/i, "") };
}
let lastDevice = "";
async function followDevice() {
  if (!state.auto) return;
  const d = await currentOutput();
  if (!d || !d.label || d.label === lastDevice) return;
  lastDevice = d.label;
  const p = profileFor(state.profiles, d);
  if (p && p.id !== state.active) useProfile(p.id, true), toast(`Switched EQ to “${p.name}” for ${d.label}.`);
}
try { navigator.mediaDevices && navigator.mediaDevices.addEventListener && navigator.mediaDevices.addEventListener("devicechange", followDevice); } catch {}
setTimeout(followDevice, 3000);

/* -------------------------------------------------------------- the graph */
const F_LO = 20, F_HI = 20000, DB = 18;
function graph(onPick) {
  const cv = h("canvas.peq-graph", { width: 720, height: 260, "aria-label": "Equalizer response curve. Drag a dot to move a filter.", role: "img", "data-nav": "off" });
  let sel = -1, drag = -1;
  const W = () => cv.width, H = () => cv.height;
  const xOf = (f) => (Math.log(f / F_LO) / Math.log(F_HI / F_LO)) * W();
  const fOf = (x) => F_LO * Math.pow(F_HI / F_LO, Math.min(1, Math.max(0, x / W())));
  const yOf = (db) => H() / 2 - (db / DB) * (H() / 2 - 12);
  const dbOf = (y) => ((H() / 2 - y) / (H() / 2 - 12)) * DB;
  const draw = () => {
    const c = cv.getContext("2d"), p = activeProfile(), cs = getComputedStyle(cv);
    const fg = cs.color || "#888", accent = cs.getPropertyValue("--accent").trim() || "#e0405e";
    c.clearRect(0, 0, W(), H());
    c.font = "15px system-ui, sans-serif"; c.lineWidth = 1;
    c.globalAlpha = 0.18; c.strokeStyle = fg;
    for (const f of [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) { c.beginPath(); c.moveTo(xOf(f) + 0.5, 0); c.lineTo(xOf(f) + 0.5, H()); c.stroke(); }
    for (const db of [-12, -6, 6, 12]) { c.beginPath(); c.moveTo(0, yOf(db) + 0.5); c.lineTo(W(), yOf(db) + 0.5); c.stroke(); }
    c.globalAlpha = 0.45; c.beginPath(); c.moveTo(0, yOf(0) + 0.5); c.lineTo(W(), yOf(0) + 0.5); c.stroke();
    c.globalAlpha = 0.7; c.fillStyle = fg;
    for (const [f, l] of [[31, "31"], [125, "125"], [500, "500"], [2000, "2k"], [8000, "8k"]]) c.fillText(l, xOf(f) + 3, H() - 4);
    for (const db of [-12, 12]) c.fillText((db > 0 ? "+" : "") + db, 3, yOf(db) - 3);
    const freqs = logFreqs(240, F_LO, F_HI), resp = responseDb(p.filters, p.preamp, freqs, 48000);
    c.globalAlpha = 1; c.strokeStyle = accent; c.lineWidth = 2.5; c.beginPath();
    freqs.forEach((f, i) => { const x = xOf(f), y = yOf(Math.max(-DB, Math.min(DB, resp[i]))); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
    const peak = Math.max(...resp);
    if (peak > 0.3) { c.fillStyle = "#e5484d"; c.textAlign = "right"; c.fillText(`Peaks at +${peak.toFixed(1)} dB: lower the preamp (Auto preamp)`, W() - 8, 18); c.textAlign = "left"; }
    p.filters.forEach((f, i) => {
      const x = xOf(f.f), y = yOf(f.type === "lowpass" || f.type === "highpass" || f.type === "notch" ? 0 : Math.max(-DB, Math.min(DB, f.gain)));
      c.beginPath(); c.arc(x, y, i === sel ? 9 : 7, 0, Math.PI * 2);
      c.fillStyle = f.on === false ? "rgba(128,128,128,.5)" : accent; c.globalAlpha = i === sel ? 1 : 0.75; c.fill();
      c.globalAlpha = 1; c.fillStyle = "#fff"; c.font = "bold 11px system-ui"; c.fillText(String(i + 1), x - 3.5, y + 4); c.font = "15px system-ui, sans-serif";
    });
  };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W(), y: ((e.clientY - r.top) / r.height) * H() }; };
  const hit = (e) => { const { x, y } = pos(e); let best = -1, bd = 400; activeProfile().filters.forEach((f, i) => { const d = (xOf(f.f) - x) ** 2 + (yOf(f.gain) - y) ** 2; if (d < bd) { bd = d; best = i; } }); return best; };
  cv.addEventListener("pointerdown", (e) => { drag = hit(e); if (drag >= 0) { sel = drag; cv.setPointerCapture(e.pointerId); onPick(sel); draw(); e.preventDefault(); } });
  cv.addEventListener("pointermove", (e) => {
    if (drag < 0) return;
    const { x, y } = pos(e), f = activeProfile().filters[drag];
    f.f = Math.round(fOf(x));
    if (!(f.type === "lowpass" || f.type === "highpass" || f.type === "notch")) f.gain = Math.round(Math.max(-DB, Math.min(DB, dbOf(y))) * 10) / 10;
    save(); apply(); draw(); onPick(drag, true);
  });
  const end = () => { drag = -1; };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  cv.addEventListener("wheel", (e) => {
    const i = hit(e); if (i < 0) return;
    e.preventDefault();
    const f = activeProfile().filters[i];
    f.q = Math.round(Math.max(0.1, Math.min(20, f.q * (e.deltaY < 0 ? 1.1 : 1 / 1.1))) * 100) / 100;
    save(); apply(); draw(); onPick(i, true);
  }, { passive: false });
  return { el: cv, draw, select: (i) => { sel = i; draw(); } };
}

/* -------------------------------------------------------------- the sheet */
export function openPEQ() {
  let close;
  const body = h("div.stack.peq-sheet");
  const render = () => {
    const p = activeProfile();
    const g = graph((i, live) => { if (!live) renderRows(i); else syncRow(i); });
    const rows = h("div.peq-rows");
    const enabled = h("input", { type: "checkbox", checked: state.enabled, "aria-label": "Parametric EQ on", onchange: () => setPeq({ enabled: enabled.checked }) });
    const profSel = h("select.input", { "aria-label": "Profile", onchange: () => { useProfile(profSel.value, true); enabled.checked = true; render(); } },
      Object.values(state.profiles).map((x) => h("option", { value: x.id, selected: x.id === state.active }, x.name + (x.deviceLabel ? " · " + x.deviceLabel : ""))));
    const pre = h("input.input.peq-num", { type: "number", step: 0.1, min: -30, max: 12, value: p.preamp, "aria-label": "Preamp (dB)", onchange: () => { setProfile({ preamp: +pre.value || 0 }); g.draw(); } });
    const width = h("input.range", { type: "range", min: 0, max: 2, step: 0.05, value: p.width, "aria-label": "Stereo width" });
    const wVal = h("span.fx-val");
    const wText = (v) => (v < 0.03 ? "Mono" : Math.abs(v - 1) < 0.03 ? "Normal" : Math.round(v * 100) + "%");
    wVal.textContent = wText(p.width);
    rangeFill(width);
    width.addEventListener("input", () => { wVal.textContent = wText(+width.value); setProfile({ width: +width.value }); });
    const syncRow = (i) => {
      const r = rows.children[i]; if (!r) return;
      const f = activeProfile().filters[i];
      const [fIn, gIn, qIn] = r.querySelectorAll("input[type=number]");
      fIn.value = f.f; gIn.value = f.gain; qIn.value = f.q;
    };
    const renderRows = (selIdx = -1) => {
      rows.replaceChildren(...activeProfile().filters.map((f, i) => {
        const upd = (patch) => { Object.assign(activeProfile().filters[i], patch); save(); apply(); g.draw(); };
        const type = h("select.input.sm", { "aria-label": `Filter ${i + 1} type`, onchange: () => upd({ type: type.value }) }, Object.entries(FILTER_TYPES).map(([k, l]) => h("option", { value: k, selected: f.type === k }, l)));
        const num = (key, label, step, min, max) => h("label.peq-field", h("span", label), h("input.input.peq-num", { type: "number", step, min, max, value: f[key], "aria-label": `Filter ${i + 1} ${label}`, onchange: (e) => upd({ [key]: Math.max(min, Math.min(max, +e.target.value || 0)) }) }));
        const on = h("input", { type: "checkbox", checked: f.on !== false, "aria-label": `Filter ${i + 1} on`, onchange: () => upd({ on: on.checked }) });
        return h("div.peq-row" + (i === selIdx ? ".sel" : ""), { onfocusin: () => g.select(i) },
          h("span.peq-n", String(i + 1)), h("span.switch.sm", on, h("i")), type,
          num("f", "Hz", 1, 10, 22000), num("gain", "dB", 0.1, -30, 30), num("q", "Q", 0.01, 0.05, 30),
          iconBtn("delete", `Remove filter ${i + 1}`, () => { activeProfile().filters.splice(i, 1); save(); apply(); g.draw(); renderRows(); }));
      }));
      if (!activeProfile().filters.length) rows.append(h("p.muted.small", "No filters yet. Add one, pick a starting point, or import a headphone correction file."));
      g.select(selIdx);
    };
    body.replaceChildren(
      h("div.row.wrap", h("label.row.grow", h("span.switch", enabled, h("i")), h("span", "Parametric EQ")), profSel,
        btn("more", "Profile", (e) => menu(e, [
          { label: "New profile…", icon: "add", onclick: async () => { const name = await promptDialog("New EQ profile", { label: "Name", value: "Headphones", okLabel: "Create" }); if (!name) return; const id = "p" + uid(); state.profiles[id] = { id, name: name.slice(0, 40), preamp: 0, filters: [], width: 1 }; useProfile(id, true); render(); } },
          { label: "Duplicate", icon: "layers", onclick: () => { const id = "p" + uid(); state.profiles[id] = { ...JSON.parse(JSON.stringify(activeProfile())), id, name: activeProfile().name + " copy", deviceId: "", deviceLabel: "" }; useProfile(id, true); render(); } },
          { label: "Rename…", icon: "edit", onclick: async () => { const name = await promptDialog("Rename profile", { label: "Name", value: activeProfile().name, okLabel: "Rename" }); if (name) { setProfile({ name: name.slice(0, 40) }); render(); } } },
          { label: "Use for this output device", icon: "devices", onclick: async () => { const d = await currentOutput(); if (!d || !d.label) return toast("The browser didn't say which device is playing. (Names are shared after the microphone was allowed once, e.g. by the tuner.)", { ms: 7000 }); setProfile({ deviceId: d.id, deviceLabel: d.label }); lastDevice = d.label; toast(`“${activeProfile().name}” will switch on for ${d.label}.`); render(); } },
          activeProfile().deviceLabel ? { label: "Unlink from " + activeProfile().deviceLabel, icon: "close", onclick: () => { setProfile({ deviceId: "", deviceLabel: "" }); render(); } } : null,
          Object.keys(state.profiles).length > 1 ? { label: "Delete profile", icon: "delete", danger: true, onclick: async () => { if (!(await confirmDialog("Delete this EQ profile?", `“${activeProfile().name}” and its filters are removed.`, "Delete", true))) return; delete state.profiles[state.active]; state.active = Object.keys(state.profiles)[0]; save(); apply(); render(); } } : null,
        ]), "ghost sm")),
      g.el,
      h("div.row.wrap.peq-top",
        h("label.peq-field", h("span", "Preamp dB"), pre),
        btn("shield", "Auto preamp", () => { const v = suggestPreamp(activeProfile().filters); pre.value = v; setProfile({ preamp: v }); g.draw(); toast(v ? `Preamp ${v} dB: no clipping.` : "No boost above 0 dB, preamp 0."); }, "ghost sm"),
        h("div.fx-slider.grow", h("div.row", h("span.grow", "Stereo width"), wVal), width)),
      rows,
      h("div.row.wrap",
        btn("add", "Add filter", () => { activeProfile().filters.push(cleanFilter({ type: "peaking", f: 1000, gain: 0, q: 1 })); state.enabled = true; enabled.checked = true; save(); apply(); renderRows(activeProfile().filters.length - 1); }, "sm"),
        btn("star", "Starting points", (e) => menu(e, Object.values(PRESETS).map((x) => ({ label: x.name, onclick: () => { setProfile({ preamp: x.preamp, filters: x.filters.map(cleanFilter) }); state.enabled = true; save(); apply(); render(); } }))), "ghost sm"),
        btn("upload", "Import AutoEQ", () => importDialog(render), "ghost sm"),
        btn("download", "Export", () => { const p2 = activeProfile(); downloadBlob(new Blob([toAutoEQText(p2.preamp, p2.filters, p2.name)], { type: "text/plain" }), (p2.name || "eq").replace(/[^\w -]+/g, "") + " ParametricEQ.txt"); }, "ghost sm")),
      h("label.setting", h("div.grow", h("div", "Switch profile with the output device"), h("div.muted.small", "When the browser shares device names, a profile linked to your headphones turns on when you plug them in.")),
        h("span.switch", h("input", { type: "checkbox", checked: state.auto, onchange: (e) => setPeq({ auto: e.target.checked }) }), h("i"))),
      h("p.muted.small", "Drag a dot to move a filter, scroll over it to change its width (Q). Shelves keep their Q, exactly as parametric EQ text files expect, so imported headphone profiles sound as intended."),
      (() => { const t = P.player.current; return t && isStream(t) ? h("p.note.small", h("span", { html: icon("info") }), "Radio stations don't allow browsers to process their audio, so the EQ doesn't apply to them.") : null; })());
    renderRows();
    requestAnimationFrame(() => g.draw());
  };
  render();
  dialog({ title: "Parametric EQ", body, wide: true, onOpen: (_, c) => { close = c; } });
  return close;
}

// AutoEQ import: a file the user has (from the AutoEQ project, Equalizer APO,
// Wavelet...) or pasted text. Nothing is downloaded by FreeMusic.
async function importDialog(after) {
  const ta = h("textarea.input", { rows: 7, placeholder: "Preamp: -6.2 dB\nFilter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70\nFilter 2: ON PK Fc 2400 Hz Gain -3.1 dB Q 1.41\n…", "aria-label": "Equalizer APO / AutoEQ text" });
  const nameIn = h("input.input", { placeholder: "Profile name (e.g. your headphone model)", "aria-label": "Profile name" });
  const pick = btn("upload", "Choose a .txt file", async () => {
    const [f] = await pickFiles({ accept: ".txt,text/plain" });
    if (!f) return;
    ta.value = (await f.text()).slice(0, 200000);
    if (!nameIn.value) nameIn.value = f.name.replace(/\.txt$/i, "").replace(/\s*(parametric|graphic)eq$/i, "").trim().slice(0, 40);
  }, "sm");
  const ok = await dialog({ title: "Import headphone correction", wide: true,
    body: h("div.stack", h("p.muted.small", "Use a ParametricEQ.txt or GraphicEQ.txt file for your headphones (the AutoEQ project publishes them for thousands of models), or paste the text."), pick, ta, nameIn),
    actions: [{ label: "Cancel", value: false }, { label: "Import as new profile", value: true, primary: true }] });
  if (!ok) return;
  try {
    const r = parseAutoEQ(ta.value);
    const id = "p" + uid();
    state.profiles[id] = { id, name: (nameIn.value || "Imported").slice(0, 40), preamp: r.preamp, filters: r.filters, width: 1 };
    useProfile(id, true);
    toast(`Imported ${r.filters.length} filters${r.format === "graphic" ? " (fitted from a graphic EQ curve)" : ""}, preamp ${r.preamp} dB.`);
    after && after();
  } catch (e) { toast(e.message || String(e), { ms: 6000 }); }
}
