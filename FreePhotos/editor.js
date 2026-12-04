// The photo editor. Non-destructive: every change goes into a recipe that is
// stored next to the untouched original and rendered on demand (render.js).
// Tools: auto-enhance, crop / straighten / rotate / flip / perspective,
// adjustments, filters, curves, colour mixer (HSL), markup, text, stickers,
// privacy blur / pixelate, red-eye. Undo / redo, before / after, copy / paste edits.
import { h, icon, iconBtn, clear, toast, menu, confirmDialog, device, clamp, haptic } from "../core/core.js";
import { store } from "./store.js";
import { getEdit, saveEdit, clearEdit, thumbFrom, lib } from "./library.js";
import { loadBitmap, render, drawOverlays, hitOverlay, makeCanvas, FONTS, dropBitmaps } from "./render.js";
import { defaultRecipe, normalizeRecipe, ADJUST, FILTERS, HSL_BANDS, ASPECTS, fitAspect, clampCrop, rotatedSize, pickCopyable, pasteInto, autoEnhance, monotoneCurve, isIdentity, recipeSummary } from "./recipe.js";
import { histogram } from "./pixels.js";
import { slider, chipRow, swatches } from "./ui.js";
import { modes } from "./viewer.js";
import { exportDialog } from "./share.js";

const EMOJI = "😀 😂 🥰 😍 😎 🤩 🥳 😜 🤔 😴 😱 🤯 👍 👏 🙌 💪 🙏 👀 ❤️ 🧡 💛 💚 💙 💜 🖤 💯 ✨ ⭐ 🌟 🔥 💥 🎉 🎂 🎁 🎈 🌈 ☀️ 🌙 ⛄ 🌸 🌻 🍀 🍁 🌊 🐶 🐱 🦄 🐻 🐼 🦋 🍕 🍔 🍦 ☕ 🍾 ⚽ 🏀 🎮 🎵 📸 ✈️ 🚗 🏖️ 🏔️ 🗽 🕶️ 👑 💎 💋 👻 💀 🤖 👽 💬 ❗ ❓ ✅ ❌ ➡️ ⬆️".split(" ");

const TOOLS = [
  { id: "crop", label: "Crop", icon: "crop" },
  { id: "adjust", label: "Adjust", icon: "tune" },
  { id: "filters", label: "Filters", icon: "filter" },
  { id: "curves", label: "Curves", icon: "curves" },
  { id: "color", label: "Colour", icon: "palette" },
  { id: "markup", label: "Markup", icon: "brush" },
  { id: "text", label: "Text", icon: "text" },
  { id: "stickers", label: "Stickers", icon: "emoji" },
  { id: "privacy", label: "Blur", icon: "blurOn" },
  { id: "redeye", label: "Red-eye", icon: "eye" },
];
export const editorOpen = () => !!modes.editor;

export async function openEditor(item, opts = {}) {
  if (modes.editor) return;
  if (item.kind !== "image") { toast("Only photos can be edited."); return; }
  const loading = h("div.editor.loading-ed", h("div.spinner"));
  document.body.append(loading);
  let proxy, draftSrc;
  try {
    proxy = await loadBitmap(item, { maxSide: device.lowEnd ? 1400 : 2400 });
    const k = Math.min(1, 900 / Math.max(proxy.width, proxy.height));
    draftSrc = makeCanvas(proxy.width * k, proxy.height * k);
    draftSrc.getContext("2d").drawImage(proxy, 0, 0, draftSrc.width, draftSrc.height);
  } catch (e) { loading.remove(); toast(e.message || "Couldn't open this photo."); return; }
  loading.remove();

  let r = normalizeRecipe(getEdit(item.id) || defaultRecipe());
  const initial = JSON.stringify(r);
  let hist = [initial], hpos = 0;
  let tool = opts.tool || store.get("lastTool", "adjust");
  let comparing = false, draft = false, queued = false;
  let selected = null;
  let base = null, baseKey = "";
  const live = !device.lowEnd; // low-end: render when a slider is released

  /* ---------- DOM ---------- */
  const undoB = iconBtn("undo", "Undo (Ctrl+Z)", () => undo());
  const redoB = iconBtn("redo", "Redo (Ctrl+Shift+Z)", () => redo());
  const cmpB = iconBtn("compare", "Hold to see the original (\\)", null);
  const saveB = h("button.btn.primary.sm", { type: "button", onclick: () => save() }, "Save");
  const top = h("div.ed-top",
    iconBtn("close", "Close (Esc)", () => close()),
    h("div.ed-title.ellipsis", item.name),
    h("div.grow"),
    iconBtn("wand", "Auto-enhance", () => autoFix(), "accent"),
    undoB, redoB, cmpB,
    iconBtn("more", "More", (e) => more(e)),
    saveB);
  const view = h("canvas.ed-canvas");
  const ol = h("div.ed-ol");
  const stage = h("div.ed-stage", { "data-nav": "off" }, view, ol);
  const tabs = h("div.ed-tabs", { role: "tablist" }, TOOLS.map((t) => h("button.ed-tab", { type: "button", role: "tab", dataset: { t: t.id }, onclick: () => setTool(t.id) }, h("span", { html: icon(t.icon), style: "display:contents" }), h("span", t.label))));
  const panel = h("div.ed-panel");
  const side = h("div.ed-side", tabs, panel);
  const root = h("div.editor", { role: "dialog", "aria-modal": "true", "aria-label": "Edit photo", dataset: { nav: "capture" }, tabindex: "-1" }, top, h("div.ed-main", stage, side));
  document.body.append(root);
  root.focus();
  history.pushState({ fpEditor: 1 }, "");

  /* ---------- rendering ---------- */
  const stageMax = () => { const rc = stage.getBoundingClientRect(); return Math.max(320, Math.round(Math.max(rc.width, rc.height) * Math.min(2, devicePixelRatio || 1))); };
  function schedule(isDraft = false) { draft = isDraft && live; if (!queued) { queued = true; requestAnimationFrame(paint); } }
  function paint() {
    queued = false;
    const src = draft ? draftSrc : proxy;
    const rr = comparing ? defaultRecipe() : r;
    const cropMode = tool === "crop" && !comparing;
    const redeyes = rr.overlays.filter((o) => o.type === "redeye");
    const key = JSON.stringify([{ ...rr, overlays: redeyes, crop: cropMode ? null : rr.crop }, cropMode, draft, comparing, stageMax()]);
    if (key !== baseKey || !base) {
      base = render(src, { ...rr, overlays: redeyes }, { maxSide: stageMax(), uncropped: cropMode, noOverlays: true });
      baseKey = key;
    }
    if (view.width !== base.width || view.height !== base.height) { view.width = base.width; view.height = base.height; }
    const ctx = view.getContext("2d");
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(base, 0, 0);
    if (!cropMode && !comparing) drawOverlays(view, rr.overlays.filter((o) => o.type !== "redeye"), { selected });
    if (!comparing && tool === "redeye") for (const o of redeyes) { ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(o.x * view.width, o.y * view.height, o.r * Math.min(view.width, view.height), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    root.classList.toggle("comparing", comparing);
    if (cropMode) placeCrop(); else ol.replaceChildren();
    if (!draft && tool === "curves" && curvePaint) curvePaint();
  }
  addEventListener("resize", onResize);
  function onResize() { if (root.isConnected) schedule(); }

  /* ---------- history ---------- */
  function commit() {
    const s = JSON.stringify(r);
    if (s === hist[hpos]) return;
    hist = hist.slice(0, hpos + 1); hist.push(s); hpos = hist.length - 1;
    if (hist.length > 150) { hist.shift(); hpos--; }
    updButtons();
  }
  function updButtons() { undoB.disabled = hpos <= 0; redoB.disabled = hpos >= hist.length - 1; saveB.textContent = isIdentity(r) && getEdit(item.id) ? "Save (revert)" : "Save"; }
  function undo() { if (hpos <= 0) return; hpos--; r = normalizeRecipe(JSON.parse(hist[hpos])); selected = null; buildPanel(); schedule(); updButtons(); }
  function redo() { if (hpos >= hist.length - 1) return; hpos++; r = normalizeRecipe(JSON.parse(hist[hpos])); selected = null; buildPanel(); schedule(); updButtons(); }
  const set = (fn, { isDraft = false, doCommit = true } = {}) => { fn(); if (doCommit) commit(); schedule(isDraft); };

  /* ---------- compare ---------- */
  const cmpOn = () => { comparing = true; schedule(); };
  const cmpOff = () => { if (comparing) { comparing = false; schedule(); } };
  cmpB.addEventListener("pointerdown", cmpOn);
  cmpB.addEventListener("pointerup", cmpOff);
  cmpB.addEventListener("pointerleave", cmpOff);
  cmpB.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); cmpOn(); } });
  cmpB.addEventListener("keyup", cmpOff);

  /* ---------- tools ---------- */
  function setTool(t) {
    tool = t; store.set("lastTool", t); selected = null;
    for (const b of tabs.children) { b.classList.toggle("on", b.dataset.t === t); b.setAttribute("aria-selected", String(b.dataset.t === t)); }
    root.dataset.tool = t;
    buildPanel(); schedule();
    const on = tabs.querySelector(".on"); on && on.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  let curvePaint = null;
  function buildPanel() {
    curvePaint = null;
    clear(panel).append(({ crop: cropPanel, adjust: adjustPanel, filters: filtersPanel, curves: curvesPanel, color: colorPanel, markup: markupPanel, text: textPanel, stickers: stickerPanel, privacy: privacyPanel, redeye: redeyePanel })[tool]());
  }

  /* crop */
  const frameDims = () => rotatedSize(proxy.width, proxy.height, r.rotate);
  const ratioOf = (id) => { const a = ASPECTS.find((x) => x.id === id) || ASPECTS[0]; if (a.ratio === -1) { const f = rotatedSize(proxy.width, proxy.height, 0); return f.w / f.h; } return a.ratio; };
  function cropPanel() {
    const aspects = chipRow(ASPECTS.map((a) => [a.id, a.label]), r.aspect || "free", (id) => set(() => { r.aspect = id; const f = frameDims(); r.crop = ratioOf(id) ? fitAspect(r.crop, ratioOf(id), f.w, f.h) : r.crop; }), "wrap");
    const st = slider({ label: "Straighten", min: -45, max: 45, step: 0.5, value: r.straighten, format: (v) => (v > 0 ? "+" : "") + v + "°", onInput: (v) => { r.straighten = v; schedule(true); }, onChange: () => { commit(); schedule(); } });
    const pv = slider({ label: "Vertical perspective", value: r.perspective.v, onInput: (v) => { r.perspective.v = v; schedule(true); }, onChange: () => { commit(); schedule(); } });
    const ph = slider({ label: "Horizontal perspective", value: r.perspective.h, onInput: (v) => { r.perspective.h = v; schedule(true); }, onChange: () => { commit(); schedule(); } });
    const rot = (d) => set(() => { r.rotate = (r.rotate + d + 360) % 360; const f = frameDims(); r.crop = ratioOf(r.aspect) ? fitAspect(null, ratioOf(r.aspect), f.w, f.h) : null; });
    return h("div.stack",
      h("div.row.wrap.ed-btns",
        btnI("rotateLeft", "Rotate left", () => rot(-90)),
        btnI("rotateRight", "Rotate right", () => rot(90)),
        btnI("flip", "Flip", () => set(() => { r.flipH = !r.flipH; })),
        btnI("flip", "Flip vertical", () => set(() => { r.flipV = !r.flipV; }), "vflip"),
        btnI("history", "Reset", () => set(() => { r.crop = null; r.straighten = 0; r.rotate = 0; r.flipH = r.flipV = false; r.perspective = { h: 0, v: 0 }; r.aspect = "free"; buildPanel(); }))),
      h("div.field", h("span.small.muted", "Aspect ratio"), aspects),
      st, pv, ph,
      h("p.small.muted", "Drag the corners or edges; drag inside to move. Arrow keys nudge."));
  }
  function placeCrop() {
    const vr = view.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const c = r.crop || { x: 0, y: 0, w: 1, h: 1 };
    const box = h("div.crop-box", { style: { left: vr.left - sr.left + c.x * vr.width + "px", top: vr.top - sr.top + c.y * vr.height + "px", width: c.w * vr.width + "px", height: c.h * vr.height + "px" }, dataset: { m: "move" }, tabindex: "0", "aria-label": "Crop area" },
      h("i.g1"), h("i.g2"), h("i.g3"), h("i.g4"),
      ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((m) => h("span.ch.ch-" + m, { dataset: { m } })));
    box.addEventListener("keydown", (e) => {
      const d = e.shiftKey ? 0.05 : 0.01;
      const k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      const cc = r.crop || { x: 0, y: 0, w: 1, h: 1 };
      r.crop = clampCrop({ ...cc, x: cc.x + k[0], y: cc.y + k[1] }); commit(); schedule();
      requestAnimationFrame(() => { const b = ol.querySelector(".crop-box"); b && b.focus(); });
    });
    ol.replaceChildren(box);
  }
  function cropDrag(e) {
    const m = e.target.dataset && e.target.dataset.m;
    if (!m) return false;
    const vr = view.getBoundingClientRect();
    const start = { ...(r.crop || { x: 0, y: 0, w: 1, h: 1 }) };
    const sx = e.clientX, sy = e.clientY;
    const ratio = ratioOf(r.aspect);
    const f = frameDims();
    const nr = ratio ? ratio * f.h / f.w : 0; // normalized w/h
    const mv = (ev) => {
      const dx = (ev.clientX - sx) / vr.width, dy = (ev.clientY - sy) / vr.height;
      let { x, y, w, h: hh } = start;
      if (m === "move") { x += dx; y += dy; r.crop = clampCrop({ x, y, w, h: hh }); }
      else {
        if (m.includes("w")) { x = start.x + dx; w = start.w - dx; }
        if (m.includes("e")) w = start.w + dx;
        if (m.includes("n")) { y = start.y + dy; hh = start.h - dy; }
        if (m.includes("s")) hh = start.h + dy;
        const min = 0.04;
        if (w < min) { if (m.includes("w")) x -= min - w; w = min; }
        if (hh < min) { if (m.includes("n")) y -= min - hh; hh = min; }
        if (nr) {
          if (m === "n" || m === "s") { const nw = hh * nr; x = start.x + (start.w - nw) / 2; w = nw; }
          else if (m === "e" || m === "w") { const nh = w / nr; y = start.y + (start.h - nh) / 2; hh = nh; }
          else { const nh = w / nr; if (m.includes("n")) y = start.y + start.h - nh; hh = nh; }
        }
        // keep inside the frame
        if (x < 0) { w += x; x = 0; if (nr) hh = w / nr; }
        if (y < 0) { hh += y; y = 0; if (nr) w = hh * nr; }
        if (x + w > 1) { w = 1 - x; if (nr) { hh = w / nr; if (m.includes("n")) y = start.y + start.h - hh; } }
        if (y + hh > 1) { hh = 1 - y; if (nr) { w = hh * nr; if (m.includes("w")) x = start.x + start.w - w; } }
        r.crop = clampCrop({ x, y, w, h: hh }, 0.02);
      }
      placeCrop();
    };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); commit(); schedule(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
    return true;
  }

  /* adjust */
  function adjustPanel() {
    const groups = [["light", "Light"], ["color", "Colour"], ["detail", "Detail"], ["effects", "Effects"]];
    return h("div.stack.ed-adjust",
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => autoFix() }, h("span", { html: icon("wand"), style: "display:contents" }), "Auto"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.adj = {}; buildPanel(); }) }, "Reset sliders")),
      groups.map(([g, label]) => h("div.ed-group", h("h4", label), ADJUST.filter((a) => a.group === g).map((a) => slider({
        label: a.label, min: a.min, max: a.max, value: r.adj[a.key] || 0,
        onInput: (v) => { if (v) r.adj[a.key] = v; else delete r.adj[a.key]; schedule(true); },
        onChange: () => { commit(); schedule(); },
      })))));
  }
  function autoFix() {
    const g = render(draftSrc, { ...r, adj: {}, filter: null, curves: null, hsl: null, overlays: [] }, { maxSide: 500, noPixels: true, noOverlays: true });
    const d = g.getContext("2d").getImageData(0, 0, g.width, g.height).data;
    const a = autoEnhance(histogram(d, 2));
    set(() => {
      const keep = {};
      for (const k of ["sharpen", "clarity", "blur", "vignette", "grain", "fade"]) if (r.adj[k]) keep[k] = r.adj[k];
      r.adj = { ...keep, ...a };
      if (tool === "adjust") buildPanel();
    });
    toast("Auto-enhanced. Undo if you prefer the original.", { ms: 2000 });
    haptic("success");
  }

  /* filters */
  function filtersPanel() {
    let thumbSrc = null;
    if (!device.lowEnd) {
      const geo = render(draftSrc, { ...r, adj: {}, filter: null, curves: null, hsl: null, overlays: [] }, { maxSide: 150, noPixels: true, noOverlays: true });
      thumbSrc = geo;
    }
    const amount = slider({ label: "Strength", min: 0, max: 100, value: r.filter ? r.filter.amount : 100, format: (v) => v + "%", reset: 100,
      onInput: (v) => { if (r.filter) { r.filter.amount = v; schedule(true); } }, onChange: () => { commit(); schedule(); } });
    amount.hidden = !r.filter;
    const strip = h("div.ed-filters");
    const mk = (id, name) => {
      const b = h("button.ed-filter", { type: "button", dataset: { id }, onclick: () => { set(() => { r.filter = id === "none" ? null : { id, amount: r.filter && r.filter.id === id ? r.filter.amount : 100 }; }); mark(); amount.hidden = !r.filter; if (r.filter) amount.set(r.filter.amount); } });
      let art;
      if (thumbSrc) {
        const c = render(thumbSrc, id === "none" ? { adj: r.adj } : { adj: r.adj, filter: { id, amount: 100 } }, { maxSide: 150 });
        c.className = "ed-fart"; art = c;
      } else art = h("span.ed-fart.sw", { style: { background: `hsl(${(name.charCodeAt(0) * 47) % 360} 45% 50%)` } });
      b.append(art, h("span", name));
      return b;
    };
    strip.append(mk("none", "Original"), ...FILTERS.map((f) => mk(f.id, f.name)));
    const mark = () => { for (const b of strip.children) b.classList.toggle("on", (r.filter ? r.filter.id : "none") === b.dataset.id); };
    mark();
    return h("div.stack", strip, amount, h("p.small.muted", "Filters stack on your adjustments. Batch-apply one from the Photos grid: select photos → Apply filter."));
  }

  /* curves */
  function curvesPanel() {
    let ch = "rgb";
    const S = 256;
    const cv = h("canvas.ed-curve", { width: S, height: S, "aria-label": "Tone curve. Click to add a point, drag to move, double-click to remove." });
    const pts = () => { if (!r.curves) r.curves = { rgb: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }; return r.curves[ch]; };
    let hist = null;
    try { const d = base.getContext("2d").getImageData(0, 0, base.width, base.height).data; hist = histogram(d, 3); } catch {}
    const paintCurve = () => {
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, S, S);
      ctx.fillStyle = getComputedStyle(root).getPropertyValue("--panel-2") || "#222"; ctx.fillRect(0, 0, S, S);
      if (hist) {
        const arr = ch === "rgb" ? hist.l : hist[ch];
        const max = Math.max(...arr.slice(2, 254)) || 1;
        ctx.fillStyle = "rgba(128,128,128,.35)";
        for (let i = 0; i < 256; i++) { const v = Math.min(1, arr[i] / max) * S; ctx.fillRect(i * S / 256, S - v, S / 256 + 0.5, v); }
      }
      ctx.strokeStyle = "rgba(128,128,128,.4)"; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * S / 4, 0); ctx.lineTo(i * S / 4, S); ctx.moveTo(0, i * S / 4); ctx.lineTo(S, i * S / 4); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0, S); ctx.lineTo(S, 0); ctx.stroke();
      const p = r.curves ? r.curves[ch] : [[0, 0], [1, 1]];
      const f = monotoneCurve(p);
      ctx.strokeStyle = { rgb: "#ddd", r: "#ff4d4d", g: "#4dd96a", b: "#4d8dff" }[ch]; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= S; x++) { const y = (1 - f(x / S)) * S; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      ctx.fillStyle = "#fff";
      for (const [x, y] of p) { ctx.beginPath(); ctx.arc(x * S, (1 - y) * S, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    };
    curvePaint = paintCurve;
    let drag = -1;
    const pos = (e) => { const b = cv.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width, 0, 1), clamp(1 - (e.clientY - b.top) / b.height, 0, 1), (e.clientY - b.top) / b.height]; };
    cv.addEventListener("pointerdown", (e) => {
      cv.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      const p = pts();
      drag = p.findIndex(([px, py]) => Math.hypot((px - x) * 256, (py - y) * 256) < 14);
      if (drag < 0) { p.push([x, y]); p.sort((a, b) => a[0] - b[0]); drag = p.findIndex((q) => q[0] === x && q[1] === y); }
      schedule(true); paintCurve();
    });
    cv.addEventListener("pointermove", (e) => {
      if (drag < 0) return;
      const [x, y, raw] = pos(e);
      const p = pts();
      const lo = drag > 0 ? p[drag - 1][0] + 0.01 : 0, hi = drag < p.length - 1 ? p[drag + 1][0] - 0.01 : 1;
      p[drag] = [drag === 0 ? 0 : drag === p.length - 1 ? 1 : clamp(x, lo, hi), y];
      if ((raw < -0.15 || raw > 1.15) && drag > 0 && drag < p.length - 1) { p.splice(drag, 1); drag = -1; }
      schedule(true); paintCurve();
    });
    const up = () => { if (drag >= -1) { drag = -1; r = normalizeRecipe(r); commit(); schedule(); paintCurve(); } };
    cv.addEventListener("pointerup", up);
    cv.addEventListener("dblclick", (e) => {
      const [x, y] = pos(e); const p = pts();
      const i = p.findIndex(([px, py]) => Math.hypot((px - x) * 256, (py - y) * 256) < 14);
      if (i > 0 && i < p.length - 1) { p.splice(i, 1); r = normalizeRecipe(r); commit(); schedule(); paintCurve(); }
    });
    const chans = chipRow([["rgb", "RGB"], ["r", "Red"], ["g", "Green"], ["b", "Blue"]], ch, (v) => { ch = v; paintCurve(); });
    const presets = h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = { rgb: [[0, 0], [0.25, 0.2], [0.75, 0.82], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }; paintCurve(); }) }, "S-curve"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = { rgb: [[0, 0.1], [0.5, 0.52], [1, 0.95]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }; paintCurve(); }) }, "Matte"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = null; paintCurve(); }) }, "Reset"));
    setTimeout(paintCurve);
    return h("div.stack", chans, cv, presets, h("p.small.muted", "Click to add a point, drag to shape, double-click or drag a point off the graph to remove it."));
  }

  /* colour mixer */
  function colorPanel() {
    let band = store.get("hslBand", "red");
    const get = () => (r.hsl && r.hsl[band]) || { h: 0, s: 0, l: 0 };
    const put = (k, v) => { if (!r.hsl) r.hsl = {}; r.hsl[band] = { ...get(), [k]: v }; };
    const sl = ["h", "s", "l"].map((k) => slider({ label: { h: "Hue", s: "Saturation", l: "Luminance" }[k], value: get()[k], onInput: (v) => { put(k, v); schedule(true); }, onChange: () => { r = normalizeRecipe(r); commit(); schedule(); } }));
    const chips = h("div.hsl-chips", HSL_BANDS.map((b) => h("button.hsl-chip", { type: "button", title: b.label, "aria-label": b.label, dataset: { b: b.key }, style: { background: b.color }, onclick: () => { band = b.key; store.set("hslBand", band); mark(); const g = get(); sl[0].set(g.h); sl[1].set(g.s); sl[2].set(g.l); } })));
    const mark = () => { for (const c of chips.children) c.classList.toggle("on", c.dataset.b === band); };
    mark();
    return h("div.stack", chips, ...sl, h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.hsl = null; buildPanel(); }) }, "Reset all colours"), h("p.small.muted", "Shift one colour without touching the others: bluer skies, greener leaves, softer skin."));
  }

  /* markup */
  const pen = { tool: store.get("penTool", "pen"), color: store.get("penColor", "#ff3b30"), width: store.get("penWidth", 1.2) };
  function markupPanel() {
    const tools = chipRow([["pen", "Pen"], ["marker", "Marker"], ["highlight", "Highlighter"], ["neon", "Neon"], ["arrow", "Arrow"], ["line", "Line"], ["rect", "Box"], ["ellipse", "Circle"], ["move", "Move"]], pen.tool, (v) => { pen.tool = v; store.set("penTool", v); }, "wrap");
    return h("div.stack", tools,
      swatches(pen.color, (c) => { pen.color = c; store.set("penColor", c); if (selected && "color" in selected) set(() => { selected.color = c; }); }),
      slider({ label: "Size", min: 0.2, max: 6, step: 0.1, value: pen.width, format: (v) => v.toFixed(1), reset: 1.2, onInput: (v) => { pen.width = v; store.set("penWidth", v); } }),
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => delSelected() }, "Delete selected"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.overlays = r.overlays.filter((o) => o.type !== "draw" && o.type !== "shape"); selected = null; }) }, "Clear drawings")),
      h("p.small.muted", "Draw on the photo. Use Move to drag or delete a drawing, text or sticker."));
  }

  /* text */
  function textPanel() {
    const t = selected && selected.type === "text" ? selected : null;
    const add = h("button.btn.primary.sm", { type: "button", onclick: () => { const o = { type: "text", text: "Your text", x: 0.5, y: 0.5, size: 0.09, color: "#ffffff", font: store.get("font", "sans"), outline: true, align: "center" }; set(() => { r.overlays.push(o); selected = o; }); buildPanel(); setTimeout(() => { const ta = panel.querySelector("textarea"); ta && (ta.focus(), ta.select()); }, 30); } }, "Add text");
    if (!t) return h("div.stack", add, h("p.small.muted", "Add text, then drag it into place. Tap existing text to change it."));
    const upd = (fn, d = false) => { fn(t); if (!d) commit(); schedule(d); };
    const ta = h("textarea.input", { rows: 2, value: t.text, "aria-label": "Text", oninput: () => upd((o) => { o.text = ta.value; }, true), onchange: () => commit() });
    return h("div.stack", h("div.row.wrap", add, h("button.btn.ghost.sm", { type: "button", onclick: () => delSelected() }, "Delete")), ta,
      chipRow(FONTS.map((f) => [f.id, f.label]), t.font || "sans", (v) => { store.set("font", v); upd((o) => { o.font = v; }); }, "wrap"),
      swatches(t.color, (c) => upd((o) => { o.color = c; })),
      slider({ label: "Size", min: 2, max: 40, step: 0.5, value: Math.round(t.size * 200) / 2, format: (v) => String(v), reset: 9, onInput: (v) => upd((o) => { o.size = v / 100; }, true), onChange: () => commit() }),
      slider({ label: "Rotate", min: -180, max: 180, value: t.rot || 0, format: (v) => v + "°", onInput: (v) => upd((o) => { o.rot = v; }, true), onChange: () => commit() }),
      h("div.row.wrap",
        toggleChip("Outline", t.outline, (v) => upd((o) => { o.outline = v; })),
        toggleChip("Background", !!t.bg, (v) => upd((o) => { o.bg = v ? (o.color === "#000000" ? "rgba(255,255,255,.85)" : "rgba(0,0,0,.55)") : null; })),
        toggleChip("Shadow", !!t.shadow, (v) => upd((o) => { o.shadow = v; })),
        toggleChip("Bold", t.bold !== false, (v) => upd((o) => { o.bold = v; }))),
      chipRow([["left", "Left"], ["center", "Centre"], ["right", "Right"]], t.align || "center", (v) => upd((o) => { o.align = v; })));
  }
  function toggleChip(label, on, fn) {
    const b = h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick: () => { const v = !b.classList.contains("on"); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); fn(v); } }, label);
    return b;
  }

  /* stickers */
  function stickerPanel() {
    const s = selected && selected.type === "sticker" ? selected : null;
    const grid = h("div.emoji-grid", EMOJI.map((em) => h("button.emoji", { type: "button", "aria-label": "Sticker " + em, onclick: () => { const o = { type: "sticker", emoji: em, x: 0.5, y: 0.5, size: 0.18, rot: 0 }; set(() => { r.overlays.push(o); selected = o; }); buildPanel(); } }, em)));
    return h("div.stack",
      s ? h("div.stack",
        slider({ label: "Size", min: 3, max: 80, value: Math.round(s.size * 100), format: (v) => String(v), reset: 18, onInput: (v) => { s.size = v / 100; schedule(true); }, onChange: () => { commit(); schedule(); } }),
        slider({ label: "Rotate", min: -180, max: 180, value: s.rot || 0, format: (v) => v + "°", onInput: (v) => { s.rot = v; schedule(true); }, onChange: () => { commit(); schedule(); } }),
        h("button.btn.ghost.sm", { type: "button", onclick: () => delSelected() }, "Delete sticker")) : h("p.small.muted", "Tap a sticker to add it, then drag it into place."),
      grid);
  }

  /* privacy */
  const priv = { mode: store.get("privMode", "blur"), shape: store.get("privShape", "brush"), size: store.get("privSize", 6), strength: store.get("privStrength", 1) };
  function privacyPanel() {
    return h("div.stack",
      chipRow([["blur", "Blur"], ["pixelate", "Pixelate"]], priv.mode, (v) => { priv.mode = v; store.set("privMode", v); }),
      chipRow([["brush", "Brush"], ["box", "Box"]], priv.shape, (v) => { priv.shape = v; store.set("privShape", v); }),
      slider({ label: "Brush size", min: 1, max: 20, step: 0.5, value: priv.size, format: (v) => String(v), reset: 6, onInput: (v) => { priv.size = v; store.set("privSize", v); } }),
      slider({ label: "Strength", min: 0.5, max: 3, step: 0.1, value: priv.strength, format: (v) => v.toFixed(1) + "×", reset: 1, onInput: (v) => { priv.strength = v; store.set("privStrength", v); } }),
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.overlays = r.overlays.filter((o) => o.type !== "mask"); }) }, "Remove all blur"),
      h("p.small.muted", "Hide faces, number plates, addresses and screens before sharing. The original keeps the details; exports and shares don't."));
  }

  /* red-eye */
  let eyeSize = store.get("eyeSize", 2.5);
  function redeyePanel() {
    const n = r.overlays.filter((o) => o.type === "redeye").length;
    return h("div.stack",
      h("p", "Tap each red eye."),
      slider({ label: "Size", min: 0.5, max: 8, step: 0.1, value: eyeSize, format: (v) => v.toFixed(1), reset: 2.5, onInput: (v) => { eyeSize = v; store.set("eyeSize", v); } }),
      n ? h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.overlays = r.overlays.filter((o) => o.type !== "redeye"); buildPanel(); }) }, `Undo all (${n})`) : null);
  }

  function delSelected() {
    if (!selected) { toast("Select something first (Move tool or tap it)."); return; }
    const o = selected;
    set(() => { r.overlays = r.overlays.filter((x) => x !== o); selected = null; });
    buildPanel();
  }

  /* ---------- stage interactions ---------- */
  const norm = (e) => { const b = view.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  stage.addEventListener("pointerdown", (e) => {
    if (comparing) return;
    if (tool === "crop") { if (cropDrag(e)) e.preventDefault(); return; }
    const [x, y] = norm(e);
    if (x < -0.05 || y < -0.05 || x > 1.05 || y > 1.05) return;
    stage.setPointerCapture(e.pointerId);
    const W = view.width, H = view.height, M = Math.min(W, H);
    const movable = tool === "text" || tool === "stickers" || (tool === "markup" && pen.tool === "move");
    if (movable || tool === "markup") {
      const hit = hitOverlay(r.overlays.filter((o) => o.type !== "redeye" && o.type !== "mask"), x * W, y * H, W, H);
      if (hit && (movable || ((hit.type === "text" || hit.type === "sticker") && tool === "markup"))) {
        selected = hit;
        if (hit.type === "text" && tool !== "text") setTool("text");
        else if (hit.type === "sticker" && tool !== "stickers") setTool("stickers");
        selected = hit;
        buildPanel();
        dragOverlay(e, hit, x, y);
        return;
      }
      if (movable) { selected = null; buildPanel(); schedule(); return; }
    }
    if (tool === "markup") {
      if (["arrow", "line", "rect", "ellipse"].includes(pen.tool)) {
        const o = { type: "shape", shape: pen.tool, color: pen.color, width: pen.width / 100 * 0.8, x1: x, y1: y, x2: x, y2: y };
        r.overlays.push(o);
        trackPointer(e, (nx, ny) => { o.x2 = nx; o.y2 = ny; schedule(true); }, () => { if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 0.01) r.overlays = r.overlays.filter((q) => q !== o); commit(); schedule(); });
      } else {
        const o = { type: "draw", tool: pen.tool, color: pen.color, width: pen.width / 100, points: [[x, y]] };
        r.overlays.push(o);
        trackPointer(e, (nx, ny) => { const l = o.points[o.points.length - 1]; if (Math.hypot((nx - l[0]) * W, (ny - l[1]) * H) > 2) { o.points.push([+nx.toFixed(4), +ny.toFixed(4)]); schedule(true); } }, () => { commit(); schedule(); });
      }
    } else if (tool === "privacy") {
      if (priv.shape === "box") {
        const o = { type: "mask", mode: priv.mode, strength: priv.strength, rect: { x, y, w: 0, h: 0 } };
        r.overlays.push(o);
        trackPointer(e, (nx, ny) => { o.rect = { x: Math.min(x, nx), y: Math.min(y, ny), w: Math.abs(nx - x), h: Math.abs(ny - y) }; schedule(true); }, () => { if (o.rect.w < 0.01 || o.rect.h < 0.01) r.overlays = r.overlays.filter((q) => q !== o); commit(); schedule(); });
      } else {
        const o = { type: "mask", mode: priv.mode, strength: priv.strength, width: priv.size / 100, points: [[x, y]] };
        r.overlays.push(o);
        trackPointer(e, (nx, ny) => { const l = o.points[o.points.length - 1]; if (Math.hypot((nx - l[0]) * W, (ny - l[1]) * H) > M * 0.006) { o.points.push([+nx.toFixed(4), +ny.toFixed(4)]); schedule(true); } }, () => { commit(); schedule(); });
      }
    } else if (tool === "redeye") {
      set(() => { r.overlays.push({ type: "redeye", x: +x.toFixed(4), y: +y.toFixed(4), r: eyeSize / 100 }); });
      buildPanel();
    }
  });
  function trackPointer(e, move, done) {
    const mv = (ev) => { const [x, y] = norm(ev); move(clamp(x, 0, 1), clamp(y, 0, 1)); };
    const up = () => { stage.removeEventListener("pointermove", mv); stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up); done(); };
    stage.addEventListener("pointermove", mv); stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  }
  function dragOverlay(e, o, x0, y0) {
    const snap = JSON.stringify(o);
    trackPointer(e, (x, y) => {
      const dx = x - x0, dy = y - y0, s = JSON.parse(snap);
      if ("x" in s && "y" in s) { o.x = clamp(s.x + dx, 0, 1); o.y = clamp(s.y + dy, 0, 1); }
      if ("x1" in s) { o.x1 = s.x1 + dx; o.y1 = s.y1 + dy; o.x2 = s.x2 + dx; o.y2 = s.y2 + dy; }
      if (s.points) o.points = s.points.map(([px, py]) => [px + dx, py + dy]);
      schedule(true);
    }, () => { commit(); schedule(); });
  }
  // wheel over the stage resizes the selected text / sticker
  stage.addEventListener("wheel", (e) => {
    if (!selected || !("size" in selected)) return;
    e.preventDefault();
    selected.size = clamp(selected.size * Math.exp(-e.deltaY * 0.0015), 0.01, 0.9);
    schedule(true);
    clearTimeout(stage._wt); stage._wt = setTimeout(() => { commit(); schedule(); }, 300);
  }, { passive: false });

  /* ---------- menu, save, close ---------- */
  function more(e) {
    menu(e, [
      { label: "Copy edits", icon: "copy", onclick: () => { store.set("clipboard", pickCopyable(r)); toast("Edits copied. Paste them on other photos (also in bulk from the grid)."); } },
      store.get("clipboard", null) ? { label: "Paste edits", icon: "paste", onclick: () => { set(() => { r = pasteInto(r, store.get("clipboard")); }); buildPanel(); } } : null,
      "-",
      { label: "Save as a copy", icon: "add", onclick: () => saveCopy() },
      { label: "Export (format, size, privacy)…", icon: "download", onclick: () => exportDialog(item, r) },
      "-",
      { label: "Reset all edits", icon: "history", onclick: () => { set(() => { r = defaultRecipe(); selected = null; }); buildPanel(); } },
    ]);
  }
  async function makeThumb() { const c = render(proxy, r, { maxSide: 700 }); return thumbFrom(c, c.width, c.height); }
  async function save() {
    saveB.disabled = true;
    try {
      if (isIdentity(r)) await clearEdit(item.id);
      else await saveEdit(item.id, r, await makeThumb());
      toast(isIdentity(r) ? "Back to the original." : "Saved. The original is kept: revert any time.");
      close(true);
    } catch (e) { toast(e.message || "Couldn't save."); saveB.disabled = false; }
  }
  async function saveCopy() {
    const { exportItem, baseName, extFor } = await import("./render.js");
    const { addGenerated } = await import("./library.js");
    const t = toast("Saving a copy…", { ms: 60000 });
    try {
      const type = item.type === "image/png" ? "image/png" : "image/jpeg";
      const blob = await exportItem(item, r, { format: type, quality: 95, metadata: "nogps" });
      await addGenerated(blob, baseName(item.name) + "-edited." + extFor(type), { taken: item.taken, copyOf: item.id });
      toast("Saved a copy in your library.");
    } catch (e) { toast(e.message || "Couldn't save the copy."); }
    finally { t.remove(); }
  }
  async function close(force = false, fromPop = false) {
    if (modes.editor !== api) return;
    if (!force && JSON.stringify(r) !== initial) {
      const what = await (await import("../core/core.js")).dialog({ title: "Save your edits?", body: recipeSummary(r).join(", ") || "You changed this photo.", actions: [{ label: "Keep editing", value: null }, { label: "Discard", value: "discard", danger: true }, { label: "Save", value: "save", primary: true }] });
      if (!what) { if (fromPop) history.pushState({ fpEditor: 1 }, ""); return; }
      if (what === "save") { await save(); return; }
    }
    modes.editor = null;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKeyUp);
    removeEventListener("resize", onResize);
    removeEventListener("popstate", onPop);
    removeEventListener("fc:back", onBack);
    root.remove();
    if (!fromPop && history.state && history.state.fpEditor) history.back();
    if (proxy !== draftSrc) dropBitmaps(item.id);
  }
  const onPop = () => { if (modes.editor === api && !(history.state && history.state.fpEditor)) close(false, true); };
  addEventListener("popstate", onPop);
  const onBack = (e) => { if (modes.editor === api && !document.querySelector(".backdrop, .menu")) { e.preventDefault(); close(); } };
  addEventListener("fc:back", onBack);
  const onKey = (e) => {
    if (document.querySelector(".backdrop")) return;
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === "escape") { e.preventDefault(); e.stopPropagation(); if (document.querySelector(".menu")) return; if (selected) { selected = null; buildPanel(); schedule(); } else close(); return; }
    if (typing) return;
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((mod && k === "z" && e.shiftKey) || (mod && k === "y")) { e.preventDefault(); redo(); }
    else if (mod && k === "s") { e.preventDefault(); save(); }
    else if (mod && k === "c") { e.preventDefault(); store.set("clipboard", pickCopyable(r)); toast("Edits copied."); }
    else if (mod && k === "v") { e.preventDefault(); const c = store.get("clipboard", null); if (c) { set(() => { r = pasteInto(r, c); }); buildPanel(); } }
    else if (k === "\\") { e.preventDefault(); if (!comparing) cmpOn(); }
    else if ((k === "delete" || k === "backspace") && selected) { e.preventDefault(); delSelected(); }
    else if (selected && k.startsWith("arrow") && "x" in selected) {
      e.preventDefault();
      const d = e.shiftKey ? 0.02 : 0.004;
      if (k === "arrowleft") selected.x -= d; if (k === "arrowright") selected.x += d; if (k === "arrowup") selected.y -= d; if (k === "arrowdown") selected.y += d;
      commit(); schedule();
    } else if (/^[1-9]$/.test(k) && !mod) { const t2 = TOOLS[+k - 1]; if (t2) { e.preventDefault(); setTool(t2.id); } }
    else if (k === "0" && !mod) { e.preventDefault(); setTool(TOOLS[9].id); }
    else if (k === "a" && !mod) { e.preventDefault(); autoFix(); }
    else return;
    e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, true);
  const onKeyUp = (e) => { if (e.key === "\\") cmpOff(); };
  document.addEventListener("keyup", onKeyUp);

  function btnI(ic, label, fn, cls = "") { return h("button.btn.ghost.sm" + (cls ? "." + cls : ""), { type: "button", onclick: fn }, h("span", { html: icon(ic), style: "display:contents" }), label); }

  const api = { close, save, undo, redo, setTool, recipe: () => r, item, render: () => paint() };
  modes.editor = api;
  setTool(TOOLS.some((t) => t.id === tool) ? tool : "adjust");
  updButtons();
  requestAnimationFrame(() => schedule());
  void lib;
  return api;
}
