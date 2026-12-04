// The photo editor. Non-destructive: every change goes into a recipe that is
// stored next to the untouched original and rendered on demand (render.js).
// Tools: auto-enhance, crop / straighten / rotate / flip / perspective,
// adjustments, filters, curves, colour mixer (HSL), markup, text, stickers,
// privacy blur / pixelate, red-eye. Undo / redo, before / after, copy / paste edits.
// Round 6: lens corrections (chromatic aberration, defringe, lens vignetting),
// brightness / colour range masks with hue shift, a healing brush, zoom to 100 %
// rendered from the full-resolution original in a worker, a live histogram with
// clipping warnings, side-by-side compare, "paste some edits", two-tab safety.
import { h, icon, iconBtn, clear, toast, menu, confirmDialog, promptDialog, device, clamp, haptic, pickFiles, downloadBlob, fmt } from "../core/core.js";
import { store, db, on } from "./store.js";
import { getEdit, saveEdit, clearEdit, thumbFrom, lib } from "./library.js";
import { loadBitmap, render, renderAsync, releaseCanvas, drawOverlays, hitOverlay, makeCanvas, FONTS, dropBitmaps, outputSize, cpuPreviewWork } from "./render.js";
import { cancelLane, workersAvailable } from "./pixjob.js";
import { makeProgressive, lowSize, sameShape } from "./progressive.js";
import { announceOpen } from "./tabsync.js";
import { defaultRecipe, normalizeRecipe, ADJUST, FILTERS, HSL_BANDS, ASPECTS, fitAspect, clampCrop, rotatedSize, pasteInto, autoEnhance, monotoneCurve, isIdentity, recipeSummary, LOCAL_ADJ, LOCAL_POSITIVE, makePreset, parsePreset, presetToCode, presetFromCode, MAX_PRESET_BYTES, levelsLUT, autoLevels, IDENTITY_LEVELS, copyForClipboard, pasteParts, croppedSize } from "./recipe.js";
import { loadLuts, lutList, importCubeFile, deleteLutFile, downloadLook } from "./luts.js";
import { histogram, maskWeights, autoHealSource, autoStrokeSource, clipStats, rgbToHsl } from "./pixels.js";
import { estimateHorizon } from "./analyze.js";
import { STICKERS, stickerSVG } from "./stickers.js";
import { glAvailable } from "./glpipe.js";
import { slider, chipRow, swatches } from "./ui.js";
import { modes } from "./viewer.js";
import { exportDialog } from "./share.js";
import { choosePartsDialog } from "./batch.js";
import { fxState, fxPanel, fxPick, liquifyPanel, liquifyPointer, paintLiquify } from "./editorfx.js";

const EMOJI = "😀 😂 🥰 😍 😎 🤩 🥳 😜 🤔 😴 😱 🤯 👍 👏 🙌 💪 🙏 👀 ❤️ 🧡 💛 💚 💙 💜 🖤 💯 ✨ ⭐ 🌟 🔥 💥 🎉 🎂 🎁 🎈 🌈 ☀️ 🌙 ⛄ 🌸 🌻 🍀 🍁 🌊 🐶 🐱 🦄 🐻 🐼 🦋 🍕 🍔 🍦 ☕ 🍾 ⚽ 🏀 🎮 🎵 📸 ✈️ 🚗 🏖️ 🏔️ 🗽 🕶️ 👑 💎 💋 👻 💀 🤖 👽 💬 ❗ ❓ ✅ ❌ ➡️ ⬆️".split(" ");

const TOOLS = [
  { id: "crop", label: "Crop", icon: "crop" },
  { id: "adjust", label: "Adjust", icon: "tune" },
  { id: "filters", label: "Filters", icon: "filter" },
  { id: "curves", label: "Curves", icon: "curves" },
  { id: "color", label: "Colour", icon: "palette" },
  { id: "masks", label: "Masks", icon: "blurOn" },
  { id: "heal", label: "Heal", icon: "healing" },
  { id: "markup", label: "Markup", icon: "brush" },
  { id: "text", label: "Text", icon: "text" },
  { id: "stickers", label: "Stickers", icon: "emoji" },
  { id: "privacy", label: "Blur", icon: "blurOn" },
  { id: "redeye", label: "Red-eye", icon: "eye" },
  { id: "fx", label: "Effects", icon: "sparkle" },
  { id: "liquify", label: "Liquify", icon: "hand" },
  { id: "layers", label: "Layers", icon: "layers" },
  { id: "history", label: "History", icon: "history" },
];
const OPTICS = [["ca", "Chromatic aberration: red / cyan", -100, 100], ["cab", "Chromatic aberration: blue / yellow", -100, 100], ["defringe", "Defringe (purple / green edges)", 0, 100], ["vig", "Lens vignetting", 0, 100]];
const PASSIVE_TOOLS = new Set(["adjust", "filters", "curves", "color", "fx", "history", "layers", "heal"]);
const BLENDS = [["normal", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["soft-light", "Soft light"], ["hard-light", "Hard light"], ["darken", "Darken"], ["lighten", "Lighten"], ["color-dodge", "Colour dodge"], ["difference", "Difference"], ["luminosity", "Luminosity"]];
const LOCAL_LABEL = { exposure: "Exposure", contrast: "Contrast", highlights: "Highlights", shadows: "Shadows", saturation: "Saturation", hue: "Hue", temperature: "Warmth", tint: "Tint", dehaze: "Dehaze", bokeh: "Lens blur", smooth: "Smooth skin", whiten: "Whiten teeth" };
export const editorOpen = () => !!modes.editor;

export async function openEditor(item, opts = {}) {
  if (modes.editor) return;
  if (item.kind !== "image") { toast("Only photos can be edited."); return; }
  const loading = h("div.editor.loading-ed", h("div.spinner"));
  document.body.append(loading);
  let proxy, draftSrc;
  try {
    await loadLuts();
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
  let useGL = store.get("gpu", true) && glAvailable();
  let splitMode = 0, splitX = 0.5, orig = null, origKey = ""; // 0 off, 1 split, 2 side by side
  // zoom: 0 = fit, 1 = 100 %, 2 = 200 %; zc = centre (output 0..1); detail = full-resolution render
  let zoom = 0, zc = [0.5, 0.5], detail = null, detailKey = "", detailBusy = false, detailTimer = 0;
  const DETAIL_MAX = device.lowEnd ? 3000 : 6000;
  let histOn = store.get("histo", device.form !== "phone"), clipOn = false, histTimer = 0;
  let remoteRecipe = undefined; // set when another tab saves this photo while it's open here
  let picking = null;           // "range": the next tap picks a colour / brightness for the mask range
  let quadMode = false;
  let maskSel = null, maskShow = store.get("maskShow", true);
  const brush = { size: store.get("maskBrush", 8), flow: 1, erase: false, feather: 60 };
  const heal = { mode: "spot", size: store.get("healSize", 3) };
  let cloneSrc = null, settingSrc = false;
  const fxs = fxState();

  /* ---------- DOM ---------- */
  const undoB = iconBtn("undo", "Undo (Ctrl+Z)", () => undo());
  const redoB = iconBtn("redo", "Redo (Ctrl+Shift+Z)", () => redo());
  const cmpB = iconBtn("compare", "Hold to see the original (\\)", null);
  const splitB = iconBtn("aspect", "Before / after split (Y)", () => toggleSplit());
  const saveB = h("button.btn.primary.sm", { type: "button", onclick: () => save() }, "Save");
  const top = h("div.ed-top",
    iconBtn("close", "Close (Esc)", () => close()),
    h("div.ed-title.ellipsis", item.name),
    h("div.grow"),
    iconBtn("wand", "Auto-enhance", () => autoFix(), "accent"),
    undoB, redoB, cmpB, splitB,
    iconBtn("more", "More", (e) => more(e)),
    saveB);
  const view = h("canvas.ed-canvas");
  const ol = h("div.ed-ol");
  const histoCv = h("canvas.ed-histo-cv", { width: 256, height: 64, "aria-hidden": "true" });
  const histoTxt = h("span.ed-histo-txt");
  const histo = h("div.ed-histo", { hidden: true, title: "Histogram. ▲ highlights and ▼ shadows clipped." }, histoCv, histoTxt);
  const zoomB = iconBtn("zoomIn", "Zoom to 100 % (Z)", () => cycleZoom());
  const histB = iconBtn("equalizer", "Histogram (I)", () => toggleHisto());
  const clipB = iconBtn("contrast", "Clipping warnings (J)", () => toggleClip());
  const zoomLab = h("span.ed-zoomlab", { "aria-live": "polite" });
  const floatBar = h("div.ed-float", zoomLab, clipB, histB, zoomB);
  const stage = h("div.ed-stage", { "data-nav": "off" }, view, ol, histo, floatBar);
  const tabs = h("div.ed-tabs", { role: "tablist" }, TOOLS.map((t) => h("button.ed-tab", { type: "button", role: "tab", dataset: { t: t.id }, onclick: () => setTool(t.id) }, h("span", { html: icon(t.icon), style: "display:contents" }), h("span", t.label))));
  const panel = h("div.ed-panel");
  const side = h("div.ed-side", tabs, panel);
  const root = h("div.editor", { role: "dialog", "aria-modal": "true", "aria-label": "Edit photo", dataset: { nav: "capture" }, tabindex: "-1" }, top, h("div.ed-main", stage, side));
  document.body.append(root);
  root.focus();
  history.pushState({ fpEditor: 1 }, "");

  /* ---------- rendering ---------- */
  const stageMax = () => { const rc = stage.getBoundingClientRect(); return Math.max(320, Math.round(Math.max(rc.width, rc.height) * Math.min(2, devicePixelRatio || 1))); };
  // Progressive preview in the pixel worker (progressive.js): low-res first, then full.
  const PROGRESSIVE_MIN = 360000; // smaller previews are quick enough on the main thread
  const prog = makeProgressive({
    low: async (job) => {
      const L = lowSize(job.dims.w, job.dims.h);
      const c = await renderAsync(draftSrc, job.recipe, { ...job.ropts, maxSide: Math.max(L.w, L.h), lane: "preview" });
      if (!root.isConnected) { releaseCanvas(c); return null; }
      const up = makeCanvas(job.dims.w, job.dims.h), x = up.getContext("2d");
      x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, up.width, up.height);
      releaseCanvas(c);
      return up;
    },
    full: (job) => renderAsync(proxy, job.recipe, { ...job.ropts, lane: "preview" }),
    show: (c, job, stage) => {
      if (!c) return;
      if (!root.isConnected || job.key !== baseKey) { releaseCanvas(c); return; }
      const old = base; base = c; if (old && old !== c) releaseCanvas(old);
      previewStage = stage;
      schedule(job.draft);
    },
    cancel: () => cancelLane("preview"),
    drop: (c) => c && releaseCanvas(c),
    onError: (e) => { console.warn("FreePhotos: preview worker failed", e); },
  });
  let previewStage = "";
  function schedule(isDraft = false) { draft = isDraft && live; if (!queued) { queued = true; requestAnimationFrame(paint); } }
  function paint() {
    queued = false;
    const src = draft ? draftSrc : proxy;
    const rr = comparing ? defaultRecipe() : r;
    const cropMode = tool === "crop" && !comparing;
    const quadView = cropMode && quadMode;
    const redeyes = rr.overlays.filter((o) => o.type === "redeye");
    const pixOv = rr.overlays.filter((o) => o.type === "redeye" || o.type === "heal" || o.type === "clone");
    const geo = quadView ? { ...rr, warp: null } : rr;
    const key = JSON.stringify([{ ...geo, overlays: pixOv, crop: cropMode ? null : rr.crop }, cropMode, quadView, draft, comparing, stageMax(), useGL]);
    if (key !== baseKey || !base) {
      const pr = { ...geo, overlays: pixOv };
      const ropts = { maxSide: stageMax(), uncropped: cropMode, noOverlays: true };
      const dims = outputSize(proxy, pr, ropts);
      if (workersAvailable() && dims.w * dims.h > PROGRESSIVE_MIN && cpuPreviewWork(pr, useGL)) {
        // Slow CPU stage (detail, effects, masks, retouching): render in the pixel worker,
        // a quick low-resolution pass first, then the full preview. Meanwhile the last
        // frame stays up (or the bare geometry, the first time / when the shape changed).
        if (!base || !sameShape({ w: base.width, h: base.height }, dims) || base.width !== dims.w) {
          const old = base;
          base = render(proxy, pr, { ...ropts, noPixels: true });
          releaseCanvas(old);
          prog.forget();
        }
        baseKey = key;
        prog.request({ key, lowKey: JSON.stringify([pr, cropMode, quadView, ropts.maxSide]), wantFull: !draft, recipe: pr, ropts, dims, draft });
      } else {
        try { base = render(src, { ...geo, overlays: pixOv }, { maxSide: stageMax(), uncropped: cropMode, noOverlays: true, gl: useGL }); }
        catch (e) { if (!useGL) throw e; useGL = false; base = render(src, { ...geo, overlays: pixOv }, { maxSide: stageMax(), uncropped: cropMode, noOverlays: true }); }
        baseKey = key; previewStage = "sync";
        prog.forget();
      }
    }
    if (view.width !== base.width || view.height !== base.height) { view.width = base.width; view.height = base.height; }
    const ctx = view.getContext("2d");
    ctx.clearRect(0, 0, view.width, view.height);
    const zoomed = zoom && !cropMode;
    const sbs = splitMode === 2 && !cropMode && !comparing && !zoomed;
    if (zoomed) paintZoom(ctx);
    else if (sbs) paintSideBySide(ctx, src, rr);
    else ctx.drawImage(base, 0, 0);
    if (clipOn && !cropMode && !comparing) paintClipping(ctx);
    const plain = !cropMode && !comparing && !zoomed && !sbs; // tool overlays only make sense on the plain, fitted view
    if (splitMode === 1 && plain) paintSplit(ctx, src, rr);
    if (plain) drawOverlays(view, rr.overlays.filter((o) => o.type !== "redeye" && o.type !== "heal" && o.type !== "clone"), { selected });
    if (plain && tool === "masks") paintMasks(ctx);
    if (plain && tool === "heal") paintHeals(ctx);
    if (plain && tool === "liquify") paintLiquify(E, ctx);
    root.classList.toggle("zoomed", !!zoomed);
    if (!draft) { if (histOn) { clearTimeout(histTimer); histTimer = setTimeout(updateHisto, 60); } if (zoomed) requestDetail(); }
    updZoomLabel();
    if (!comparing && tool === "redeye") for (const o of redeyes) { ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(o.x * view.width, o.y * view.height, o.r * Math.min(view.width, view.height), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    root.classList.toggle("comparing", comparing);
    if (cropMode) (quadMode ? placeQuad() : placeCrop()); else ol.replaceChildren();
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
    clear(panel).append(({ crop: cropPanel, adjust: adjustPanel, filters: filtersPanel, curves: curvesPanel, color: colorPanel, masks: masksPanel, heal: healPanel, markup: markupPanel, text: textPanel, stickers: stickerPanel, privacy: privacyPanel, redeye: redeyePanel, layers: layersPanel, history: historyPanel, fx: () => fxPanel(E), liquify: () => liquifyPanel(E) })[tool]());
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
        btnI("history", "Reset", () => set(() => { r.crop = null; r.straighten = 0; r.rotate = 0; r.flipH = r.flipV = false; r.perspective = { h: 0, v: 0 }; r.aspect = "free"; r.warp = null; r.lens = 0; quadMode = false; buildPanel(); })),
        btnI("straighten", "Auto straighten", () => autoStraighten())),
      h("div.field", h("span.small.muted", "Aspect ratio"), aspects),
      st, pv, ph,
      slider({ label: "Lens distortion", value: r.lens || 0, onInput: (v) => { r.lens = v; schedule(true); }, onChange: () => { commit(); schedule(); } }),
      h("div.row.wrap",
        h("button.btn.sm" + (quadMode ? ".primary" : ".ghost"), { type: "button", "aria-pressed": String(quadMode), onclick: () => { quadMode = !quadMode; if (quadMode && !r.warp) r.warp = [[0, 0], [1, 0], [1, 1], [0, 1]]; if (!quadMode) { r = normalizeRecipe(r); commit(); } buildPanel(); schedule(); } }, h("span", { html: icon("perspective"), style: "display:contents" }), quadMode ? "Done with 4 corners" : "4-corner perspective"),
        r.warp ? h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.warp = null; quadMode = false; buildPanel(); }) }, "Reset perspective") : null),
      h("p.small.muted", quadMode ? "Drag the 4 corners onto something that should be rectangular (a building, a sign, a document). It will be squared up." : "Drag the corners or edges; drag inside to move. Arrow keys nudge."));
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
      })))),
      lensGroup());
  }
  // Lens corrections on pixels (optics.js). Best judged zoomed in: Z.
  function lensGroup() {
    return h("div.ed-group.ed-lens", h("h4", "Lens corrections"),
      OPTICS.map(([k, label, min, max]) => slider({ label, min, max, value: (r.optics && r.optics[k]) || 0, format: min < 0 ? undefined : String,
        onInput: (v) => { r.optics = { ...(r.optics || {}), [k]: v }; schedule(true); },
        onChange: () => { r = normalizeRecipe(r); commit(); schedule(); } })),
      h("p.small.muted", "Colour edges along high-contrast lines, mostly in the corners: zoom to 100 % (Z) to see them while you fix them."));
  }
  function autoFix() {
    const g = render(draftSrc, { ...r, adj: {}, filter: null, curves: null, hsl: null, overlays: [] }, { maxSide: 500, noPixels: true, noOverlays: true });
    const d = g.getContext("2d").getImageData(0, 0, g.width, g.height).data;
    const a = autoEnhance(histogram(d, 2));
    set(() => {
      const keep = {};
      for (const k of ["sharpen", "clarity", "blur", "vignette", "grain", "fade", "dehaze"]) if (r.adj[k]) keep[k] = r.adj[k];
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
    return h("div.stack", strip, amount, lutBox(), presetsBox(), h("p.small.muted", "Filters stack on your adjustments. Batch-apply one from the Photos grid: select photos → Apply filter or preset."));
  }

  /* LUTs (.cube) */
  function lutBox() {
    const box = h("div.ed-group.luts");
    const draw = () => {
      const luts = lutList();
      const amt = slider({ label: "LUT strength", min: 0, max: 100, value: r.lut ? r.lut.amount : 100, format: (v) => v + "%", reset: 100,
        onInput: (v) => { if (r.lut) { r.lut.amount = Math.max(1, v); schedule(true); } }, onChange: () => { commit(); schedule(); } });
      amt.hidden = !r.lut;
      clear(box).append(h("h4", "LUTs (.cube)"),
        luts.length ? h("div.chips.wrap", luts.map((l) => h("span.preset-chip",
          h("button.chip" + (r.lut && r.lut.id === l.id ? ".on" : ""), { type: "button", title: `${l.name} (${l.kind === "1d" ? "1D" : l.size + "³"})`, onclick: () => { set(() => { r.lut = r.lut && r.lut.id === l.id ? null : { id: l.id, amount: 100, name: l.name }; }); draw(); } }, l.name),
          h("button.preset-x", { type: "button", "aria-label": "Delete LUT " + l.name, onclick: async () => { if (await confirmDialog(`Delete the LUT "${l.name}"?`, "Photos that use it will show without it.", "Delete")) { await deleteLutFile(l.id); if (r.lut && r.lut.id === l.id) set(() => { r.lut = null; }); else schedule(); draw(); } } }, "×")))) : h("p.small.muted", "Import colour grading LUTs (.cube) from film emulations, Resolve or your camera maker. They stay on this device."),
        amt,
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: async () => {
            const fl = await pickFiles({ accept: ".cube,text/plain", multiple: true });
            let last = null;
            for (const f of fl) { try { last = await importCubeFile(f); } catch (e) { toast(`${f.name}: ${e.message}`, { ms: 4000 }); } }
            if (last) { set(() => { r.lut = { id: last.id, amount: 100, name: last.name }; }); toast(`Added ${last.name}.`); }
            draw();
          } }, "Import .cube…"),
          h("button.btn.ghost.sm", { type: "button", title: "Your colour edits as a LUT for Lightroom, Photoshop, Resolve…", onclick: () => downloadLook(r, (item.name || "look").replace(/\.[^.]+$/, "") + "-look") }, "Export look as .cube")));
    };
    draw();
    return box;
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
    const chans = chipRow([["rgb", "RGB"], ["r", "Red"], ["g", "Green"], ["b", "Blue"]], ch, (v) => { ch = v; paintCurve(); drawLevels(); });
    // Levels (per channel, shares the channel chips): input black / gamma / input white, output black / white.
    const lv = () => (r.levels && r.levels[ch]) || IDENTITY_LEVELS();
    const putLv = (i, v) => { if (!r.levels) r.levels = { rgb: IDENTITY_LEVELS(), r: IDENTITY_LEVELS(), g: IDENTITY_LEVELS(), b: IDENTITY_LEVELS() }; const l = lv().slice(); l[i] = v; r.levels[ch] = l; };
    const lvBox = h("div.ed-group.levels");
    const lvDone = () => { r = normalizeRecipe(r); commit(); schedule(); };
    const drawLevels = () => {
      const l = lv();
      const bar = h("canvas.ed-levels", { width: 256, height: 14, "aria-hidden": "true" });
      const lut = levelsLUT(l), bx = bar.getContext("2d");
      for (let i = 0; i < 256; i++) { const v = lut[i]; bx.fillStyle = ch === "rgb" ? `rgb(${v},${v},${v})` : ch === "r" ? `rgb(${v},0,0)` : ch === "g" ? `rgb(0,${v},0)` : `rgb(0,0,${v})`; bx.fillRect(i, 0, 1, 14); }
      const mk = (i, label, min, max, step, reset, fmt2 = String) => slider({ label, min, max, step, value: l[i], reset, format: fmt2, onInput: (v) => { putLv(i, v); schedule(true); }, onChange: lvDone });
      clear(lvBox).append(h("h4", "Levels" + (ch === "rgb" ? "" : " · " + { r: "Red", g: "Green", b: "Blue" }[ch])), bar,
        mk(0, "Input black", 0, 250, 1, 0), mk(1, "Midtones (gamma)", 0.1, 4, 0.01, 1, (v) => (+v).toFixed(2)), mk(2, "Input white", 5, 255, 1, 255),
        mk(3, "Output black", 0, 255, 1, 0), mk(4, "Output white", 0, 255, 1, 255),
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: () => { if (!hist) return; const al = autoLevels(hist); if (!al) { toast("This photo already uses the full range.", { ms: 1800 }); return; } set(() => { r.levels = al; }); drawLevels(); toast("Auto levels: each colour channel stretched to its full range.", { ms: 1800 }); } }, "Auto levels"),
          h("button.btn.ghost.sm", { type: "button", onclick: () => { set(() => { r.levels = null; r = normalizeRecipe(r); }); drawLevels(); } }, "Reset levels")));
    };
    drawLevels();
    const presets = h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = { rgb: [[0, 0], [0.25, 0.2], [0.75, 0.82], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }; paintCurve(); }) }, "S-curve"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = { rgb: [[0, 0.1], [0.5, 0.52], [1, 0.95]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }; paintCurve(); }) }, "Matte"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.curves = null; paintCurve(); }) }, "Reset"));
    setTimeout(paintCurve);
    return h("div.stack", chans, cv, presets, h("p.small.muted", "Click to add a point, drag to shape, double-click or drag a point off the graph to remove it."), lvBox);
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
    const sp = () => r.split || { sh: 220, ss: 0, hi: 40, hs: 0, bal: 0 };
    const putS = (k, v) => { r.split = { ...sp(), [k]: v }; };
    const hueBg = "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)";
    const hs = (k, label) => { const x = slider({ label, min: 0, max: 360, value: sp()[k], format: (v) => v + "°", reset: k === "sh" ? 220 : 40, onInput: (v) => { putS(k, v); schedule(true); }, onChange: () => { r = normalizeRecipe(r); commit(); schedule(); } }); x.input.style.background = hueBg; x.classList.add("hue-sl"); return x; };
    const ss = (k, label) => slider({ label, min: 0, max: 100, value: sp()[k], format: String, onInput: (v) => { putS(k, v); schedule(true); }, onChange: () => { r = normalizeRecipe(r); commit(); schedule(); } });
    return h("div.stack", chips, ...sl, h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.hsl = null; buildPanel(); }) }, "Reset all colours"), h("p.small.muted", "Shift one colour without touching the others: bluer skies, greener leaves, softer skin."),
      h("div.ed-group", h("h4", "Split toning"),
        hs("hi", "Highlights hue"), ss("hs", "Highlights amount"), hs("sh", "Shadows hue"), ss("ss", "Shadows amount"),
        slider({ label: "Balance", value: sp().bal, onInput: (v) => { putS("bal", v); schedule(true); }, onChange: () => { r = normalizeRecipe(r); commit(); schedule(); } }),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.split = null; buildPanel(); }) }, "Reset split toning")));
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
        toggleChip("Bold", t.bold !== false, (v) => upd((o) => { o.bold = v; })),
        toggleChip("Italic", !!t.italic, (v) => upd((o) => { o.italic = v; }))),
      t.outline ? h("div.field", h("span.small.muted", "Outline colour"), swatches(t.outlineColor || "#000000", (c) => upd((o) => { o.outlineColor = c; }))) : null,
      slider({ label: "Curve", value: t.curve || 0, format: (v) => (v > 0 ? "+" : "") + v, onInput: (v) => upd((o) => { o.curve = v; }, true), onChange: () => commit() }),
      slider({ label: "Letter spacing", min: -10, max: 60, value: t.spacing || 0, format: String, onInput: (v) => upd((o) => { o.spacing = v; }, true), onChange: () => commit() }),
      slider({ label: "Opacity", min: 5, max: 100, value: Math.round((t.opacity == null ? 1 : t.opacity) * 100), format: (v) => v + "%", reset: 100, onInput: (v) => upd((o) => { o.opacity = v / 100; }, true), onChange: () => commit() }),
      chipRow([["left", "Left"], ["center", "Centre"], ["right", "Right"]], t.align || "center", (v) => upd((o) => { o.align = v; })));
  }
  function toggleChip(label, on, fn) {
    const b = h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick: () => { const v = !b.classList.contains("on"); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); fn(v); } }, label);
    return b;
  }

  /* stickers */
  function stickerPanel() {
    const s = selected && selected.type === "sticker" ? selected : null;
    const vec = h("div.vec-grid", STICKERS.map((st) => h("button.vec", { type: "button", title: st.name, "aria-label": "Sticker " + st.name, html: stickerSVG(st.id, store.get("stickerColor", "#ff2d55")), onclick: () => { const o = { type: "sticker", svg: st.id, color: store.get("stickerColor", "#ff2d55"), x: 0.5, y: 0.5, size: 0.22, rot: 0 }; set(() => { r.overlays.push(o); selected = o; }); buildPanel(); } })));
    const grid = h("div.emoji-grid", EMOJI.map((em) => h("button.emoji", { type: "button", "aria-label": "Sticker " + em, onclick: () => { const o = { type: "sticker", emoji: em, x: 0.5, y: 0.5, size: 0.18, rot: 0 }; set(() => { r.overlays.push(o); selected = o; }); buildPanel(); } }, em)));
    return h("div.stack",
      s ? h("div.stack",
        slider({ label: "Size", min: 3, max: 80, value: Math.round(s.size * 100), format: (v) => String(v), reset: 18, onInput: (v) => { s.size = v / 100; schedule(true); }, onChange: () => { commit(); schedule(); } }),
        slider({ label: "Rotate", min: -180, max: 180, value: s.rot || 0, format: (v) => v + "°", onInput: (v) => { s.rot = v; schedule(true); }, onChange: () => { commit(); schedule(); } }),
        s.svg ? swatches(s.color || "#ff2d55", (c) => { store.set("stickerColor", c); set(() => { s.color = c; }); }) : null,
        s.svg ? h("div.row.wrap", toggleChip("White outline", s.outline !== false, (v) => set(() => { s.outline = v; })), toggleChip("Shadow", !!s.shadow, (v) => set(() => { s.shadow = v; })), toggleChip("Mirror", !!s.flip, (v) => set(() => { s.flip = v; }))) : null,
        h("button.btn.ghost.sm", { type: "button", onclick: () => delSelected() }, "Delete sticker")) : h("p.small.muted", "Tap a sticker to add it, then drag it into place."),
      h("h4.ed-sub", "Shapes & badges"), vec, h("h4.ed-sub", "Emoji"), grid);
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

  /* ---------- frame coordinates (masks and retouching survive later crops) ---------- */
  const cropOf = () => (tool === "crop" ? { x: 0, y: 0, w: 1, h: 1 } : r.crop || { x: 0, y: 0, w: 1, h: 1 });
  const toFrame = (x, y) => { const c = cropOf(); return [c.x + x * c.w, c.y + y * c.h]; };
  const fromFrame = (fx, fy) => { const c = cropOf(); return [(fx - c.x) / c.w, (fy - c.y) / c.h]; };
  const frameScale = () => { const c = cropOf(); return { FW: view.width / c.w, FH: view.height / c.h }; };

  /* ---------- before / after split ---------- */
  function toggleSplit(v) {
    splitMode = v == null ? (splitMode + 1) % 3 : typeof v === "number" ? v : v ? 1 : 0;
    splitB.classList.toggle("on", !!splitMode); root.classList.toggle("splitting", splitMode === 1); root.classList.toggle("sidebyside", splitMode === 2);
    if (v == null) toast(["Before / after off", "Before / after: drag the line", "Before / after: side by side"][splitMode], { ms: 1300 });
    schedule();
  }
  function origCanvas(src, rr) {
    const g = { rotate: rr.rotate, flipH: rr.flipH, flipV: rr.flipV, straighten: rr.straighten, perspective: rr.perspective, warp: rr.warp, lens: rr.lens, crop: rr.crop };
    const k = JSON.stringify([g, src === draftSrc, stageMax()]);
    if (k !== origKey || !orig) { releaseCanvas(orig); orig = render(src, g, { maxSide: stageMax(), noPixels: true, noOverlays: true }); origKey = k; }
    return orig;
  }
  function paintSideBySide(ctx, src, rr) {
    const o = origCanvas(src, rr), W = view.width, H = view.height, gap = Math.max(4, Math.round(W * 0.01));
    const half = (W - gap) / 2, k = Math.min(half / base.width, H / base.height);
    const w = base.width * k, hh = base.height * k, y = (H - hh) / 2;
    ctx.fillStyle = "#111215"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(o, (half - w) / 2, y, w, hh);
    ctx.drawImage(base, half + gap + (half - w) / 2, y, w, hh);
    const lab = (t, x) => { ctx.font = "600 13px system-ui"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; const tw = ctx.measureText(t).width + 14; ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(x, y + 8, tw, 22); ctx.fillStyle = "#fff"; ctx.fillText(t, x + 7, y + 19); };
    lab("Before", (half - w) / 2 + 8); lab("After", half + gap + (half - w) / 2 + 8);
  }
  function paintSplit(ctx, src, rr) {
    origCanvas(src, rr);
    const X = Math.round(view.width * splitX);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, X, view.height); ctx.clip(); ctx.drawImage(orig, 0, 0, view.width, view.height); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.fillRect(X - 1, 0, 2, view.height);
    ctx.beginPath(); ctx.arc(X, view.height / 2, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c026d3"; ctx.font = "700 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⇆", X, view.height / 2 + 1);
    const lab = (t, x, al) => { ctx.font = "600 13px system-ui"; ctx.textAlign = al; ctx.fillStyle = "rgba(0,0,0,.55)"; const w = ctx.measureText(t).width + 14; ctx.fillRect(al === "left" ? x : x - w, 10, w, 22); ctx.fillStyle = "#fff"; ctx.fillText(t, al === "left" ? x + 7 : x - 7, 21); };
    lab("Before", 10, "left"); lab("After", view.width - 10, "right");
  }

  /* ---------- auto straighten ---------- */
  function autoStraighten() {
    const g = render(draftSrc, { rotate: r.rotate, flipH: r.flipH, flipV: r.flipV }, { maxSide: 420, noPixels: true, noOverlays: true });
    const est = estimateHorizon(g.getContext("2d").getImageData(0, 0, g.width, g.height));
    if (est.confidence < 0.12 || !est.angle) { toast(est.angle ? "No clear horizon or straight lines found." : "Already straight."); return; }
    set(() => { r.straighten = clamp(est.angle, -45, 45); buildPanel(); });
    toast(`Straightened by ${est.angle > 0 ? "+" : ""}${est.angle}°. Undo if it's not right.`, { ms: 2200 });
  }

  /* ---------- 4-corner perspective ---------- */
  function placeQuad() {
    const vr = view.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const q = r.warp || [[0, 0], [1, 0], [1, 1], [0, 1]];
    const L = vr.left - sr.left, T = vr.top - sr.top;
    const svg = `<svg class="quad-svg" width="${sr.width}" height="${sr.height}"><polygon points="${q.map(([x, y]) => `${L + x * vr.width},${T + y * vr.height}`).join(" ")}"/></svg>`;
    const wrap = h("div.quad-wrap", { html: svg });
    q.forEach(([x, y], i) => {
      const hd = h("span.qh", { tabindex: "0", "aria-label": ["Top left", "Top right", "Bottom right", "Bottom left"][i] + " corner", dataset: { q: String(i) }, style: { left: L + x * vr.width + "px", top: T + y * vr.height + "px" } });
      hd.addEventListener("keydown", (e) => {
        const d = e.shiftKey ? 0.02 : 0.004;
        const k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
        if (!k) return;
        e.preventDefault(); e.stopPropagation();
        r.warp[i] = [clamp(r.warp[i][0] + k[0], -0.5, 1.5), clamp(r.warp[i][1] + k[1], -0.5, 1.5)];
        commit(); schedule();
        requestAnimationFrame(() => { const b = ol.querySelector(`[data-q="${i}"]`); b && b.focus(); });
      });
      wrap.append(hd);
    });
    ol.replaceChildren(wrap);
  }
  function quadDrag(e) {
    const i = e.target.dataset && e.target.dataset.q;
    if (i == null) return false;
    const vr = view.getBoundingClientRect();
    const mv = (ev) => { r.warp[+i] = [clamp((ev.clientX - vr.left) / vr.width, -0.5, 1.5), clamp((ev.clientY - vr.top) / vr.height, -0.5, 1.5)]; placeQuad(); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); commit(); schedule(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
    return true;
  }

  /* ---------- presets ---------- */
  const presets = () => store.get("presets", []);
  function presetsBox() {
    const box = h("div.ed-group.presets");
    const draw = () => {
      const list = presets();
      clear(box).append(h("h4", "My presets"),
        list.length ? h("div.chips.wrap", list.map((p) => h("span.preset-chip", h("button.chip", { type: "button", title: "Apply " + p.name, onclick: () => { set(() => { r = pasteInto(r, p.look); }); buildPanel(); toast(`Applied "${p.name}".`, { ms: 1400 }); } }, p.name),
          h("button.preset-x", { type: "button", "aria-label": "Delete preset " + p.name, onclick: async () => { if (await confirmDialog(`Delete "${p.name}"?`, "Photos that used it keep their edits.", "Delete")) { store.set("presets", presets().filter((x) => x.id !== p.id)); draw(); } } }, "×")))) : h("p.small.muted", "Save the current look (adjustments, filter, curves, colour, split toning) to reuse it on other photos."),
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: async () => { const n = await promptDialog("Name this preset", { value: "My look", okLabel: "Save" }); if (n) { store.set("presets", [...presets(), makePreset(n, r)]); draw(); toast("Preset saved."); } } }, "Save current look"),
          h("button.btn.ghost.sm", { type: "button", onclick: async () => { const [f] = await pickFiles({ accept: ".json,.fpreset,application/json", multiple: false }); if (!f) return; if (f.size > MAX_PRESET_BYTES) { toast("That preset file is too big."); return; } const got = parsePreset(await f.text()); if (!got) { toast("That isn't a FreePhotos preset file."); return; } const have = new Set(presets().map((p) => p.id)); store.set("presets", [...presets(), ...got.filter((p) => !have.has(p.id))]); draw(); toast(`Added ${got.length} preset${got.length === 1 ? "" : "s"}.`); } }, "Import…"),
          h("button.btn.ghost.sm", { type: "button", title: "Add a preset someone sent you as a FP1 code", onclick: async () => { const c = await promptDialog("Paste a preset code", { placeholder: "FP1.…", okLabel: "Add" }); if (!c) return; const p = presetFromCode(c); if (!p) { toast("That isn't a FreePhotos preset code."); return; } store.set("presets", [...presets(), p]); set(() => { r = pasteInto(r, p.look); }); draw(); buildPanel(); toast(`Added and applied "${p.name}".`); } }, "Paste code…"),
          list.length ? h("button.btn.ghost.sm", { type: "button", title: "Copy a preset as a short text code to send in a chat", onclick: (e) => menu(e, list.map((p) => ({ label: p.name, icon: "copy", onclick: async () => { const code = presetToCode(p); try { await navigator.clipboard.writeText(code); toast(`Copied the code for "${p.name}". Paste it in FreeMessenger or anywhere.`, { ms: 3000 }); } catch { promptDialog("Preset code", { value: code, okLabel: "Done" }); } } }))) }, "Copy as code") : null,
          list.length ? h("button.btn.ghost.sm", { type: "button", onclick: () => { downloadBlob(new Blob([JSON.stringify({ type: "freephotos-presets", presets: list }, null, 1)], { type: "application/json" }), "freephotos-presets.fpreset.json"); } }, "Share / export") : null));
    };
    draw();
    return box;
  }

  /* ---------- masks (selective adjustments) ---------- */
  const curMask = () => r.local.find((L) => L.id === maskSel) || null;
  const newId = () => Math.random().toString(36).slice(2, 8);
  function addMask(kind) {
    const { FW, FH } = frameScale();
    const c = cropOf();
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    const L = kind === "radial" ? { id: newId(), kind, cx, cy, rx: c.w * 0.25, ry: (c.w * 0.25 * FW) / FH, feather: 60, adj: { exposure: 25 }, invert: false }
      : kind === "linear" ? { id: newId(), kind, x1: cx, y1: c.y + c.h * 0.05, x2: cx, y2: c.y + c.h * 0.5, feather: 50, adj: { exposure: -30, dehaze: 15 }, invert: false }
      : kind === "bgblur" ? { id: newId(), kind: "brush", strokes: [], feather: 70, adj: { bokeh: 60 }, invert: true }
      : kind === "tiltshift" ? { id: newId(), kind: "radial", cx, cy, rx: c.w * 1.2, ry: (c.w * 0.13 * FW) / FH, feather: 85, adj: { bokeh: 55, saturation: 15 }, invert: true }
      : kind === "skin" ? { id: newId(), kind: "brush", strokes: [], feather: 80, adj: { smooth: 65 }, invert: false }
      : kind === "teeth" ? { id: newId(), kind: "brush", strokes: [], feather: 60, adj: { whiten: 60 }, invert: false }
      : kind === "eyes" ? { id: newId(), kind: "brush", strokes: [], feather: 70, adj: { exposure: 22, contrast: 15, saturation: 10 }, invert: false }
      : kind === "colorrange" ? { id: newId(), kind: "full", feather: 0, adj: { saturation: 30 }, invert: false, range: { mode: "color", hue: 210, width: 25, soft: 40 } }
      : kind === "lumrange" ? { id: newId(), kind: "full", feather: 0, adj: { exposure: 20 }, invert: false, range: { mode: "lum", lo: 0, hi: 30, soft: 40 } }
      : { id: newId(), kind: "brush", strokes: [], feather: brush.feather, adj: { exposure: 30 }, invert: false };
    L.name = { radial: "Radial", linear: "Gradient", brush: "Brush", bgblur: "Background blur", tiltshift: "Tilt-shift", skin: "Smooth skin", teeth: "Whiten teeth", eyes: "Brighten eyes", colorrange: "Colour range", lumrange: "Brightness range" }[kind] + " " + (r.local.length + 1);
    set(() => { r.local.push(L); maskSel = L.id; });
    buildPanel();
    if (kind === "brush") toast("Paint over the area to adjust. A stylus paints lighter with less pressure.", { ms: 2600 });
    if (kind === "skin" || kind === "teeth" || kind === "eyes") { maskShow = true; brush.erase = false; brush.size = kind === "skin" ? 10 : 3; toast(kind === "skin" ? "Paint over skin (avoid eyes, lips and hair). Fine texture is kept." : kind === "teeth" ? "Zoom in and paint over the teeth." : "Paint over the irises and the whites of the eyes.", { ms: 3200 }); }
    if (kind === "bgblur") { maskShow = true; brush.erase = false; toast("Paint over your subject to keep it sharp. Everything else is blurred. Use Erase to fix edges.", { ms: 3600 }); }
    if (kind === "tiltshift") toast("Drag to move the sharp band, drag its edge to widen it, change the angle below.", { ms: 3000 });
    if (kind === "colorrange") { maskShow = true; picking = "range"; buildPanel(); toast("Tap the colour you want to change.", { ms: 2600 }); }
    if (kind === "lumrange") { maskShow = true; toast("Set which brightnesses to change, or tap a spot to pick them.", { ms: 2600 }); }
  }
  function masksPanel() {
    const L = curMask();
    const list = h("div.mask-list", r.local.map((m) => h("button.chip" + (m.id === maskSel ? ".on" : ""), { type: "button", onclick: () => { maskSel = m.id; buildPanel(); schedule(); } }, m.name || m.kind)));
    const add = h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => addMask("radial") }, h("span", { html: icon("circle"), style: "display:contents" }), "Radial"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => addMask("linear") }, h("span", { html: icon("line"), style: "display:contents" }), "Gradient"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => addMask("brush") }, h("span", { html: icon("brush"), style: "display:contents" }), "Brush"),
      h("button.btn.ghost.sm", { type: "button", title: "Paint over your subject; everything else gets a soft lens blur", onclick: () => addMask("bgblur") }, h("span", { html: icon("blurOn"), style: "display:contents" }), "Blur background"),
      h("button.btn.ghost.sm", { type: "button", title: "Miniature look: a sharp band, blurred above and below", onclick: () => addMask("tiltshift") }, h("span", { html: icon("blurOn"), style: "display:contents" }), "Tilt-shift"),
      h("button.btn.ghost.sm", { type: "button", title: "Change one colour anywhere in the photo (selective colour)", onclick: () => addMask("colorrange") }, h("span", { html: icon("palette"), style: "display:contents" }), "Colour range"),
      h("button.btn.ghost.sm", { type: "button", title: "Change only the darkest or brightest parts", onclick: () => addMask("lumrange") }, h("span", { html: icon("contrast"), style: "display:contents" }), "Brightness range"));
    const retouch = h("div.row.wrap.ed-retouch", h("span.small.muted", "Retouch:"),
      h("button.btn.ghost.sm", { type: "button", title: "Frequency-separation skin smoothing that keeps pores", onclick: () => addMask("skin") }, h("span", { html: icon("face"), style: "display:contents" }), "Smooth skin"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => addMask("teeth") }, h("span", { html: icon("sparkle"), style: "display:contents" }), "Whiten teeth"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => addMask("eyes") }, h("span", { html: icon("eye"), style: "display:contents" }), "Brighten eyes"));
    if (!L) return h("div.stack", add, retouch, r.local.length ? list : null, h("p.small.muted", "Masks change only part of the photo: brighten a face with a radial, darken a sky with a gradient, or paint exactly where you want it."));
    const upd = (fn, d = false) => { fn(); if (!d) { r = normalizeRecipe(r); commit(); } schedule(d); };
    return h("div.stack", add, retouch, list,
      h("div.row.wrap",
        toggleChip("Invert", L.invert, (v) => upd(() => { curMask().invert = v; })),
        toggleChip("Show mask", maskShow, (v) => { maskShow = v; store.set("maskShow", v); schedule(); }),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { const id = maskSel; set(() => { r.local = r.local.filter((m) => m.id !== id); maskSel = r.local.length ? r.local[r.local.length - 1].id : null; }); buildPanel(); } }, "Delete mask"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { const c = JSON.parse(JSON.stringify(L)); c.id = newId(); c.name = (L.name || "Mask") + " copy"; set(() => { r.local.push(c); maskSel = c.id; }); buildPanel(); } }, "Duplicate")),
      L.kind === "brush" ? h("div.ed-group", h("h4", "Brush"),
        chipRow([["paint", "Paint"], ["erase", "Erase"]], brush.erase ? "erase" : "paint", (v) => { brush.erase = v === "erase"; }),
        slider({ label: "Size", min: 1, max: 40, step: 0.5, value: brush.size, format: String, reset: 8, onInput: (v) => { brush.size = v; store.set("maskBrush", v); } }),
        slider({ label: "Flow", min: 5, max: 100, value: Math.round(brush.flow * 100), format: (v) => v + "%", reset: 100, onInput: (v) => { brush.flow = v / 100; } })) : null,
      slider({ label: "Feather", min: 0, max: 100, value: L.feather, format: String, reset: 50, onInput: (v) => upd(() => { curMask().feather = v; }, true), onChange: () => upd(() => {}) }),
      L.kind === "radial" ? slider({ label: "Angle", min: -90, max: 90, value: Math.round(L.rot || 0), format: (v) => v + "°", onInput: (v) => upd(() => { curMask().rot = v; }, true), onChange: () => upd(() => {}) }) : null,
      rangeBox(L, upd),
      h("div.ed-group", h("h4", "Adjust inside the mask"), LOCAL_ADJ.map((k) => slider({ label: LOCAL_LABEL[k], value: L.adj[k] || 0, ...(LOCAL_POSITIVE.has(k) ? { min: 0, max: 100, format: String } : {}),
        onInput: (v) => { const m = curMask(); if (v) m.adj[k] = v; else delete m.adj[k]; schedule(true); }, onChange: () => upd(() => {}) }))),
      h("p.small.muted", L.kind === "radial" ? "Drag inside to move, drag the edge to resize." : L.kind === "linear" ? "Drag the ends: full effect at the first line, none past the second." : L.kind === "full" ? "The whole photo, narrowed down by the range below." : "Paint on the photo. [ and ] change the brush size."));
  }
  // Range refinement: keep the mask only on some brightnesses or one colour.
  function rangeBox(L, upd) {
    const g = L.range || null;
    const mode = g ? g.mode : "none";
    const put = (patch, d = false) => upd(() => { const m = curMask(); m.range = { ...(m.range || {}), ...patch }; }, d);
    const pickB = h("button.btn.sm" + (picking === "range" ? ".primary" : ".ghost"), { type: "button", onclick: () => { picking = picking === "range" ? null : "range"; buildPanel(); } }, h("span", { html: icon("eyedrop"), style: "display:contents" }), picking === "range" ? "Tap the photo…" : "Pick from photo");
    const box = h("div.ed-group.ed-range", h("h4", "Refine by range"),
      chipRow([["none", L.kind === "full" ? "Off" : "Everything"], ["lum", "Brightness"], ["color", "Colour"]], mode, (v) => {
        upd(() => { const m = curMask(); m.range = v === "none" ? null : v === "lum" ? { mode: "lum", lo: 0, hi: 50, soft: 30 } : { mode: "color", hue: 210, width: 25, soft: 40 }; });
        buildPanel();
      }));
    if (g && g.mode === "lum") box.append(
      slider({ label: "From (darkest kept)", min: 0, max: 100, value: g.lo, format: String, reset: 0, onInput: (v) => put({ lo: v }, true), onChange: () => put({}) }),
      slider({ label: "To (brightest kept)", min: 0, max: 100, value: g.hi, format: String, reset: 100, onInput: (v) => put({ hi: v }, true), onChange: () => put({}) }));
    if (g && g.mode === "color") {
      const hueS = slider({ label: "Colour", min: 0, max: 359, value: g.hue, format: (v) => v + "°", reset: 210, onInput: (v) => put({ hue: v }, true), onChange: () => put({}) });
      hueS.input.style.background = "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"; hueS.classList.add("hue-sl");
      box.append(hueS, slider({ label: "Range", min: 5, max: 90, value: g.width, format: (v) => "±" + v + "°", reset: 25, onInput: (v) => put({ width: v }, true), onChange: () => put({}) }));
    }
    if (g) box.append(slider({ label: "Softness", min: 0, max: 100, value: g.soft == null ? 30 : g.soft, format: String, reset: 30, onInput: (v) => put({ soft: v }, true), onChange: () => put({}) }), h("div.row.wrap", pickB));
    return box;
  }
  // Sets the current mask's range from the pixel under (x, y) (view coords 0..1).
  function pickRange(x, y) {
    const L = curMask();
    picking = null;
    if (!L || !base) { buildPanel(); return; }
    const px = base.getContext("2d").getImageData(clamp(Math.floor(x * base.width), 0, base.width - 1), clamp(Math.floor(y * base.height), 0, base.height - 1), 1, 1).data;
    const g = L.range && L.range.mode === "lum" ? "lum" : "color";
    const [hh, s, l] = rgbToHsl(px[0] / 255, px[1] / 255, px[2] / 255);
    if (g === "color" && s < 0.08) toast("That spot is almost grey: picked its brightness instead.", { ms: 2200 });
    set(() => {
      if (g === "color" && s >= 0.08) L.range = { mode: "color", hue: Math.round(hh), width: (L.range && L.range.width) || 25, soft: L.range && L.range.soft != null ? L.range.soft : 40 };
      else { const Lm = Math.round((0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 2.55); L.range = { mode: "lum", lo: clamp(Lm - 15, 0, 100), hi: clamp(Lm + 15, 0, 100), soft: 30 }; }
      r = normalizeRecipe(r);
    });
    void l;
    buildPanel();
    haptic("select");
  }
  function paintMasks(ctx) {
    const L = curMask();
    if (!L) return;
    const W = view.width, H = view.height;
    if (maskShow || L.kind === "brush") {
      const m = maskWeights(L, base.getContext("2d").getImageData(0, 0, W, H), cropOf());
      const t = makeCanvas(W, H), tx = t.getContext("2d");
      const id = tx.createImageData(W, H);
      for (let i = 0, j = 0; j < m.length; i += 4, j++) { id.data[i] = 255; id.data[i + 1] = 40; id.data[i + 2] = 80; id.data[i + 3] = m[j] * 110; }
      tx.putImageData(id, 0, 0);
      ctx.drawImage(t, 0, 0);
    }
    const { FW, FH } = frameScale(), c = cropOf();
    const P = (fx, fy) => [(fx - c.x) * FW, (fy - c.y) * FH];
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 3;
    if (L.kind === "radial") {
      const [x, y] = P(L.cx, L.cy);
      ctx.beginPath(); ctx.ellipse(x, y, L.rx * FW, L.ry * FH, ((L.rot || 0) * Math.PI) / 180, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.ellipse(x, y, L.rx * FW * (1 - L.feather / 100), L.ry * FH * (1 - L.feather / 100), ((L.rot || 0) * Math.PI) / 180, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
    } else if (L.kind === "linear") {
      const [x1, y1] = P(L.x1, L.y1), [x2, y2] = P(L.x2, L.y2);
      const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2, len = Math.hypot(W, H);
      for (const [x, y, dash] of [[x1, y1, false], [x2, y2, true]]) { ctx.setLineDash(dash ? [6, 6] : []); ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke(); }
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillStyle = "#fff"; for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }
  function maskPointer(e, x, y) {
    const L = curMask();
    if (!L) { toast("Add a radial, gradient or brush mask first."); return; }
    if (picking === "range") { pickRange(x, y); return; }
    if (L.kind === "full") { toast("This mask covers the whole photo: narrow it with the range, or tap Pick from photo.", { ms: 2400 }); return; }
    const { FW, FH } = frameScale();
    const [fx, fy] = toFrame(x, y);
    const pressure = (ev) => (ev.pointerType === "pen" && ev.pressure > 0 ? ev.pressure : 1);
    if (L.kind === "brush") {
      const s = { size: brush.size / 100, flow: brush.flow, erase: brush.erase, points: [[+fx.toFixed(4), +fy.toFixed(4), +pressure(e).toFixed(2)]] };
      L.strokes.push(s);
      let last = [x, y];
      trackPointer(e, (nx, ny, ev) => { if (Math.hypot((nx - last[0]) * view.width, (ny - last[1]) * view.height) < 3) return; last = [nx, ny]; const [a, b] = toFrame(nx, ny); s.points.push([+a.toFixed(4), +b.toFixed(4), +pressure(ev).toFixed(2)]); schedule(true); }, () => { r = normalizeRecipe(r); commit(); schedule(); });
      return;
    }
    if (L.kind === "radial") {
      const dx = (fx - L.cx) * FW, dy = (fy - L.cy) * FH, a = (-(L.rot || 0) * Math.PI) / 180;
      const u = (dx * Math.cos(a) - dy * Math.sin(a)) / (L.rx * FW), v = (dx * Math.sin(a) + dy * Math.cos(a)) / (L.ry * FH);
      const dd = Math.hypot(u, v);
      const s0 = { ...L };
      if (Math.abs(dd - 1) < 0.18 && dd > 0.3) trackPointer(e, (nx, ny) => { const [a2, b2] = toFrame(nx, ny); const d2 = Math.hypot((a2 - s0.cx) * FW, (b2 - s0.cy) * FH) / Math.max(1, Math.hypot(dx, dy)); L.rx = clamp(s0.rx * d2, 0.01, 2); L.ry = clamp(s0.ry * d2, 0.01, 2); schedule(true); }, () => { commit(); schedule(); });
      else trackPointer(e, (nx, ny) => { const [a2, b2] = toFrame(nx, ny); L.cx = s0.cx + (a2 - fx); L.cy = s0.cy + (b2 - fy); schedule(true); }, () => { commit(); schedule(); });
      return;
    }
    const d1 = Math.hypot((fx - L.x1) * FW, (fy - L.y1) * FH), d2 = Math.hypot((fx - L.x2) * FW, (fy - L.y2) * FH);
    const s0 = { ...L }, near = 26 * (view.width / view.getBoundingClientRect().width);
    trackPointer(e, (nx, ny) => {
      const [a2, b2] = toFrame(nx, ny);
      if (d1 < near && d1 <= d2) { L.x1 = a2; L.y1 = b2; }
      else if (d2 < near) { L.x2 = a2; L.y2 = b2; }
      else { const ddx = a2 - fx, ddy = b2 - fy; L.x1 = s0.x1 + ddx; L.y1 = s0.y1 + ddy; L.x2 = s0.x2 + ddx; L.y2 = s0.y2 + ddy; }
      schedule(true);
    }, () => { commit(); schedule(); });
  }

  /* ---------- heal / clone ---------- */
  function healPanel() {
    const n = r.overlays.filter((o) => o.type === "heal" || o.type === "clone").length;
    return h("div.stack",
      chipRow([["spot", "Spot heal"], ["brush", "Healing brush"], ["clone", "Clone stamp"]], heal.mode, (v) => { heal.mode = v; buildPanel(); schedule(); }),
      slider({ label: "Brush size", min: 0.5, max: 15, step: 0.25, value: heal.size, format: String, reset: 3, onInput: (v) => { heal.size = v; store.set("healSize", v); schedule(); } }),
      heal.mode === "clone" ? h("div.row.wrap", h("button.btn.sm" + (settingSrc ? ".primary" : ".ghost"), { type: "button", onclick: () => { settingSrc = !settingSrc; buildPanel(); } }, settingSrc ? "Tap the source…" : "Set source"), cloneSrc ? h("span.small.muted", "Source set") : null) : null,
      n ? h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { const i = r.overlays.map((o) => o.type).lastIndexOf(r.overlays.filter((o) => o.type === "heal" || o.type === "clone").pop().type); r.overlays.splice(i, 1); buildPanel(); }) }, "Undo last"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(() => { r.overlays = r.overlays.filter((o) => o.type !== "heal" && o.type !== "clone"); buildPanel(); }) }, `Remove all (${n})`)) : null,
      h("p.small.muted", heal.mode === "spot" ? "Tap a spot, blemish or speck of dust: it's replaced with a matching patch nearby. Drag the solid circle to pick a different source." : heal.mode === "brush" ? "Paint over a wire, scratch or stray hair: it's filled from a matching area nearby and blended into its surroundings. Drag the solid outline to pick a different source." : "Set the source (or Alt+click), then paint to copy it. [ and ] change the size."));
  }
  function paintHeals(ctx) {
    const { FW, FH } = frameScale(), c = cropOf(), M = Math.min(FW, FH);
    const P = (fx, fy) => [(fx - c.x) * FW, (fy - c.y) * FH];
    ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 3;
    for (const o of r.overlays) {
      if (o.type !== "heal") continue;
      const [x, y] = P(o.x, o.y), [sx, sy] = P(o.sx, o.sy), R = o.r * M;
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(sx, sy, R, 0, 7); ctx.stroke();
      ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(sx, sy); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const o of r.overlays) {
      if (o.type !== "clone" || !o.heal || !o.points || !o.points.length) continue;
      const R = (o.width * M) / 2;
      ctx.lineWidth = Math.max(1.5, R * 2); ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const [dash, ox, oy, col] of [[false, o.dx, o.dy, "rgba(255,255,255,.35)"], [true, 0, 0, "rgba(255,255,255,.18)"]]) {
        ctx.setLineDash(dash ? [6, 6] : []); ctx.strokeStyle = col; ctx.beginPath();
        o.points.forEach(([fx, fy], i) => { const [x, y] = P(fx + ox, fy + oy); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        if (o.points.length === 1) { const [x, y] = P(o.points[0][0] + ox, o.points[0][1] + oy); ctx.lineTo(x + 0.1, y); }
        ctx.stroke();
      }
      ctx.setLineDash([]); ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff";
    }
    if (heal.mode === "clone" && cloneSrc) { const [x, y] = P(cloneSrc[0], cloneSrc[1]); ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke(); }
    ctx.restore();
  }
  function healPointer(e, x, y) {
    const { FW, FH } = frameScale(), M = Math.min(FW, FH);
    const [fx, fy] = toFrame(x, y);
    const Rv = (heal.size / 100) * Math.min(view.width, view.height);
    // drag an existing healing-brush source?
    for (const o of r.overlays) {
      if (o.type !== "clone" || !o.heal) continue;
      const R = (o.width * M) / 2;
      if (o.points.some(([px, py]) => Math.hypot((fx - px - o.dx) * FW, (fy - py - o.dy) * FH) < Math.max(R, 6))) {
        const s0 = { dx: o.dx, dy: o.dy };
        trackPointer(e, (nx, ny) => { const [a, b] = toFrame(nx, ny); o.dx = s0.dx + (a - fx); o.dy = s0.dy + (b - fy); schedule(true); }, () => { commit(); schedule(); });
        return;
      }
    }
    if (heal.mode === "brush") {
      const o = { type: "clone", heal: true, width: +((Rv * 2) / M).toFixed(5), dx: 0, dy: 0, points: [[+fx.toFixed(5), +fy.toFixed(5)]] };
      o.pending = true; // no source yet: shown as painted, healed on release
      r.overlays.push(o);
      trackPointer(e, (nx, ny) => { const [a, b] = toFrame(nx, ny); const l = o.points[o.points.length - 1]; if (Math.hypot((a - l[0]) * FW, (b - l[1]) * FH) > Rv * 0.3) { o.points.push([+a.toFixed(5), +b.toFixed(5)]); schedule(true); } }, () => {
        delete o.pending;
        try {
          const c = cropOf(), bw = base.width / c.w, bh = base.height / c.h;
          const img = base.getContext("2d").getImageData(0, 0, base.width, base.height);
          const pts = o.points.map(([px, py]) => [(px - c.x) * bw, (py - c.y) * bh]);
          const [ox, oy] = autoStrokeSource(img, pts, Rv * (base.width / view.width));
          o.dx = +(ox / bw).toFixed(5); o.dy = +(oy / bh).toFixed(5);
        } catch { o.dx = +((Rv * 3) / FW).toFixed(5); }
        commit(); schedule(); buildPanel(); haptic("tap");
      });
      return;
    }
    if (heal.mode === "spot") {
      // drag an existing source circle?
      for (const o of r.overlays) {
        if (o.type !== "heal") continue;
        if (Math.hypot((fx - o.sx) * FW, (fy - o.sy) * FH) < o.r * M) {
          const s0 = { sx: o.sx, sy: o.sy };
          trackPointer(e, (nx, ny) => { const [a, b] = toFrame(nx, ny); o.sx = s0.sx + (a - fx); o.sy = s0.sy + (b - fy); schedule(true); }, () => { commit(); schedule(); });
          return;
        }
      }
      let src;
      try { const img = base.getContext("2d").getImageData(0, 0, base.width, base.height); src = autoHealSource(img, x * base.width, y * base.height, Rv * (base.width / view.width)); }
      catch { src = [x * base.width + Rv * 2.5, y * base.height]; }
      const [sfx, sfy] = toFrame(src[0] / base.width, src[1] / base.height);
      set(() => { r.overlays.push({ type: "heal", mode: "heal", x: +fx.toFixed(5), y: +fy.toFixed(5), r: +(Rv / M).toFixed(5), sx: +sfx.toFixed(5), sy: +sfy.toFixed(5) }); });
      buildPanel();
      haptic("tap");
      return;
    }
    if (settingSrc || e.altKey || !cloneSrc) { cloneSrc = [fx, fy]; settingSrc = false; buildPanel(); schedule(); if (!e.altKey) toast("Source set. Now paint where it should be copied.", { ms: 1800 }); return; }
    const o = { type: "clone", width: +((Rv * 2) / M).toFixed(5), dx: cloneSrc[0] - fx, dy: cloneSrc[1] - fy, points: [[+fx.toFixed(5), +fy.toFixed(5)]] };
    r.overlays.push(o);
    trackPointer(e, (nx, ny) => { const [a, b] = toFrame(nx, ny); const l = o.points[o.points.length - 1]; if (Math.hypot((a - l[0]) * FW, (b - l[1]) * FH) > Rv * 0.25) { o.points.push([+a.toFixed(5), +b.toFixed(5)]); schedule(true); } }, () => { cloneSrc = [o.points[o.points.length - 1][0] + o.dx, o.points[o.points.length - 1][1] + o.dy]; commit(); schedule(); });
  }

  /* ---------- layers ---------- */
  const LAYER_TYPES = new Set(["text", "sticker", "shape", "draw", "mask"]);
  const layerName = (o) => o.type === "text" ? "Text: " + String(o.text || "").slice(0, 18) : o.type === "sticker" ? (o.svg ? "Sticker: " + o.svg : "Emoji " + (o.emoji || "")) : o.type === "shape" ? "Shape: " + o.shape : o.type === "draw" ? "Drawing (" + (o.tool || "pen") + ")" : "Blur / pixelate";
  function layersPanel() {
    const list = r.overlays.map((o, i) => [o, i]).filter(([o]) => LAYER_TYPES.has(o.type)).reverse();
    if (!list.length) return h("div.stack", h("p.small.muted", "Text, stickers, shapes, drawings and blurs you add show up here as layers: reorder them, change opacity and blend modes, or hide them."));
    const move = (o, d) => set(() => { const i = r.overlays.indexOf(o); const j = clamp(i + d, 0, r.overlays.length - 1); r.overlays.splice(i, 1); r.overlays.splice(j, 0, o); buildPanel(); });
    const rows = h("div.layer-list", list.map(([o]) => h("div.layer-row" + (o === selected ? ".on" : ""),
      h("button.layer-name", { type: "button", onclick: () => { selected = o; buildPanel(); schedule(); } }, layerName(o)),
      iconBtn(o.hidden ? "visibilityOff" : "eye", o.hidden ? "Show" : "Hide", () => set(() => { o.hidden = !o.hidden; buildPanel(); }), "sm"),
      iconBtn("up", "Move up", () => move(o, 1), "sm"),
      iconBtn("down", "Move down", () => move(o, -1), "sm"),
      iconBtn("delete", "Delete layer", () => set(() => { r.overlays = r.overlays.filter((x) => x !== o); if (selected === o) selected = null; buildPanel(); }), "sm"))));
    const s = selected && LAYER_TYPES.has(selected.type) ? selected : null;
    return h("div.stack", rows,
      s ? h("div.ed-group", h("h4", layerName(s)),
        slider({ label: "Opacity", min: 0, max: 100, value: Math.round((s.opacity == null ? 1 : s.opacity) * 100), format: (v) => v + "%", reset: 100, onInput: (v) => { s.opacity = v / 100; schedule(true); }, onChange: () => { commit(); schedule(); } }),
        h("label.field", h("span.small.muted", "Blend mode"), (() => { const sel = h("select.input", { onchange: () => set(() => { s.blend = sel.value; }) }, BLENDS.map(([v, l]) => h("option", { value: v, selected: (s.blend || "normal") === v }, l))); return sel; })()),
        h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => { const c = JSON.parse(JSON.stringify(s)); if ("x" in c) { c.x = clamp(c.x + 0.03, 0, 1); c.y = clamp(c.y + 0.03, 0, 1); } set(() => { r.overlays.push(c); selected = c; buildPanel(); }); } }, "Duplicate"),
          h("button.btn.ghost.sm", { type: "button", onclick: () => setTool(s.type === "text" ? "text" : s.type === "sticker" ? "stickers" : s.type === "mask" ? "privacy" : "markup") }, "Edit"))) : h("p.small.muted", "Select a layer to change its opacity or blend mode."));
  }

  /* ---------- history & snapshots ---------- */
  const KEY_LABEL = { crop: "Crop", rotate: "Rotate", flipH: "Flip", flipV: "Flip", straighten: "Straighten", perspective: "Perspective", warp: "4-corner perspective", lens: "Lens correction", aspect: "Aspect ratio", filter: "Filter", curves: "Curves", hsl: "Colour mix", split: "Split toning", local: "Mask", overlays: "Markup / retouch", fx: "Effects", liquify: "Liquify" };
  function describe(a, b) {
    try {
      const A = JSON.parse(a), B = JSON.parse(b), out = [];
      for (const k of Object.keys(KEY_LABEL)) if (JSON.stringify(A[k]) !== JSON.stringify(B[k]) && !out.includes(KEY_LABEL[k])) out.push(KEY_LABEL[k]);
      const ak = new Set([...Object.keys(A.adj || {}), ...Object.keys(B.adj || {})]);
      for (const k of ak) if ((A.adj || {})[k] !== (B.adj || {})[k]) { const d = ADJUST.find((x) => x.key === k); out.push(d ? d.label : k); }
      return out.slice(0, 3).join(", ") || "Change";
    } catch { return "Change"; }
  }
  function historyPanel() {
    const steps = h("div.hist-list");
    for (let i = hist.length - 1; i >= 0; i--) {
      steps.append(h("button.hist-row" + (i === hpos ? ".on" : "") + (i > hpos ? ".future" : ""), { type: "button", onclick: () => { hpos = i; r = normalizeRecipe(JSON.parse(hist[i])); selected = null; buildPanel(); schedule(); updButtons(); } },
        h("span.hist-n", String(i)), h("span", i === 0 ? "Opened" : describe(hist[i - 1], hist[i]))));
    }
    const snapBox = h("div.stack");
    const key = "snaps:" + item.id;
    const drawSnaps = async () => {
      const list = (await db.get("meta", key).catch(() => null)) || [];
      clear(snapBox).append(h("h4.ed-sub", "Snapshots"),
        list.length ? h("div.list", list.map((sn, i) => h("div.item",
          h("span.meta", h("span.title", sn.name), h("span.sub", fmt.ago(sn.at))),
          h("button.btn.ghost.sm", { type: "button", onclick: () => { set(() => { r = normalizeRecipe(sn.recipe); selected = null; }); buildPanel(); toast(`Restored "${sn.name}".`, { ms: 1400 }); } }, "Restore"),
          iconBtn("delete", "Delete snapshot", async () => { list.splice(i, 1); await db.put("meta", key, list); drawSnaps(); }, "sm")))) : h("p.small.muted", "A snapshot saves this version of your edit so you can come back to it, even after closing the editor."),
        h("button.btn.ghost.sm", { type: "button", onclick: async () => { const n = await promptDialog("Snapshot name", { value: "Version " + (list.length + 1), okLabel: "Save" }); if (!n) return; list.unshift({ name: n.slice(0, 60), at: Date.now(), recipe: normalizeRecipe(r) }); await db.put("meta", key, list.slice(0, 30)); drawSnaps(); } }, "Save snapshot"));
    };
    drawSnaps();
    return h("div.stack", h("h4.ed-sub", "Steps (tap to go back)"), steps, snapBox);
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
    if (tool === "crop") { if (quadMode ? quadDrag(e) : cropDrag(e)) e.preventDefault(); return; }
    if (zoom) { stage.setPointerCapture(e.pointerId); panZoom(e); return; }
    if (splitMode === 2) return;
    const [x, y] = norm(e);
    if (splitMode === 1) {
      stage.setPointerCapture(e.pointerId);
      trackPointer(e, (nx) => { splitX = nx; schedule(); }, () => {});
      splitX = clamp(x, 0, 1); schedule();
      return;
    }
    if (x < -0.05 || y < -0.05 || x > 1.05 || y > 1.05) return;
    stage.setPointerCapture(e.pointerId);
    if (tool === "fx" && fxs.pick) { fxPick(E, clamp(x, 0, 1), clamp(y, 0, 1)); return; }
    if (tool === "liquify") { liquifyPointer(E, e, clamp(x, 0, 1), clamp(y, 0, 1)); return; }
    if (tool === "masks") { maskPointer(e, clamp(x, 0, 1), clamp(y, 0, 1)); return; }
    if (tool === "heal") { if (x >= 0 && y >= 0 && x <= 1 && y <= 1) healPointer(e, x, y); return; }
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
  stage.addEventListener("pointermove", (e) => { if (tool === "liquify" && e.pointerType !== "touch") { fxs.liq.hover = norm(e); schedule(); } });
  stage.addEventListener("pointerleave", () => { if (fxs.liq.hover) { fxs.liq.hover = null; schedule(); } });
  function trackPointer(e, move, done) {
    const mv = (ev) => { const [x, y] = norm(ev); move(clamp(x, 0, 1), clamp(y, 0, 1), ev); };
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
  // double-click / double-tap: zoom to 100 % there, or back to fit
  stage.addEventListener("dblclick", (e) => {
    if (tool === "crop" || comparing || splitMode === 2) return;
    if (zoom) { setZoom(0); return; }
    if (!PASSIVE_TOOLS.has(tool)) return;
    const [x, y] = norm(e);
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    zc = [x, y]; setZoom(1);
  });
  // wheel over the stage resizes the selected text / sticker (pans when zoomed)
  stage.addEventListener("wheel", (e) => {
    if (zoom && tool !== "crop") { e.preventDefault(); const D = detailDims(), k = view.width / view.getBoundingClientRect().width; zc = [clamp(zc[0] + (e.shiftKey ? e.deltaY : e.deltaX) * k / (zoom * D.w), 0, 1), clamp(zc[1] + (e.shiftKey ? 0 : e.deltaY) * k / (zoom * D.h), 0, 1)]; schedule(); return; }
    if (!selected || !("size" in selected)) return;
    e.preventDefault();
    selected.size = clamp(selected.size * Math.exp(-e.deltaY * 0.0015), 0.01, 0.9);
    schedule(true);
    clearTimeout(stage._wt); stage._wt = setTimeout(() => { commit(); schedule(); }, 300);
  }, { passive: false });

  /* ---------- menu, save, close ---------- */
  function more(e) {
    menu(e, [
      { label: "Copy edits", icon: "copy", onclick: () => { store.set("clipboard", copyForClipboard(r)); toast("Edits copied. Paste them on other photos (also in bulk from the grid)."); } },
      store.get("clipboard", null) ? { label: "Paste edits", icon: "paste", onclick: () => { set(() => { r = pasteInto(r, store.get("clipboard")); }); buildPanel(); } } : null,
      store.get("clipboard", null) ? { label: "Paste some edits…", icon: "paste", onclick: () => pasteSome() } : null,
      "-",
      { label: "Save as a copy", icon: "add", onclick: () => saveCopy() },
      { label: "Export (format, size, privacy)…", icon: "download", onclick: () => exportDialog(item, r) },
      "-",
      { label: "Reset all edits", icon: "history", onclick: () => { set(() => { r = defaultRecipe(); selected = null; }); buildPanel(); } },
    ]);
  }
  async function pasteSome() {
    const c = store.get("clipboard", null);
    if (!c) { toast("Copy edits from a photo first."); return; }
    const parts = await choosePartsDialog(c);
    if (!parts) return;
    set(() => { r = pasteParts(r, c, parts); }); buildPanel();
    toast(`Pasted ${parts.length} part${parts.length === 1 ? "" : "s"}.`, { ms: 1400 });
  }
  async function makeThumb() { const c = render(proxy, r, { maxSide: 700 }); return thumbFrom(c, c.width, c.height); }
  async function save() {
    if (remoteRecipe !== undefined && JSON.stringify(normalizeRecipe(remoteRecipe || defaultRecipe())) !== JSON.stringify(normalizeRecipe(r))) {
      const ok = await confirmDialog("Replace the newer edits?", "This photo was saved in another tab after you opened it here. Saving replaces those edits with yours.", "Save mine");
      if (!ok) return;
    }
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
    offLock();
    sync.close();
    clearTimeout(detailTimer); clearTimeout(histTimer);
    cancelLane("detail");
    prog.close();
    root.remove();
    // give the pixel memory back now (phones run out long before the garbage collector runs)
    for (const c of [base, orig, detail, view]) releaseCanvas(c);
    if (draftSrc !== proxy) releaseCanvas(draftSrc);
    base = orig = detail = null;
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
    if (k === "escape") { e.preventDefault(); e.stopPropagation(); if (document.querySelector(".menu")) return; if (picking) { picking = null; buildPanel(); } else if (zoom) setZoom(0); else if (selected) { selected = null; buildPanel(); schedule(); } else close(); return; }
    if (typing) return;
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((mod && k === "z" && e.shiftKey) || (mod && k === "y")) { e.preventDefault(); redo(); }
    else if (mod && k === "s") { e.preventDefault(); save(); }
    else if (mod && k === "c") { e.preventDefault(); store.set("clipboard", copyForClipboard(r)); toast("Edits copied."); }
    else if (mod && k === "v" && e.shiftKey) { e.preventDefault(); pasteSome(); }
    else if (mod && k === "v") { e.preventDefault(); const c = store.get("clipboard", null); if (c) { set(() => { r = pasteInto(r, c); }); buildPanel(); } }
    else if (k === "z" && !mod) { e.preventDefault(); cycleZoom(); }
    else if (k === "i" && !mod) { e.preventDefault(); toggleHisto(); }
    else if (k === "j" && !mod) { e.preventDefault(); toggleClip(); }
    else if (zoom && k.startsWith("arrow") && !selected) { e.preventDefault(); const D = detailDims(), st = (e.shiftKey ? 200 : 60) / zoom; if (k === "arrowleft") zc[0] -= st / D.w; if (k === "arrowright") zc[0] += st / D.w; if (k === "arrowup") zc[1] -= st / D.h; if (k === "arrowdown") zc[1] += st / D.h; zc = [clamp(zc[0], 0, 1), clamp(zc[1], 0, 1)]; schedule(); }
    else if (k === "\\") { e.preventDefault(); if (!comparing) cmpOn(); }
    else if (k === "y" && !mod) { e.preventDefault(); toggleSplit(); }
    else if (k === "r" && !mod) { e.preventDefault(); setTool("crop"); }
    else if (k === "q" && !mod) { e.preventDefault(); setTool("heal"); }
    else if (k === "m" && !mod) { e.preventDefault(); setTool("masks"); }
    else if (k === "h" && !mod) { e.preventDefault(); setTool("history"); }
    else if (k === "l" && !mod) { e.preventDefault(); setTool("liquify"); }
    else if (k === "g" && !mod) { e.preventDefault(); setTool("fx"); }
    else if ((k === "[" || k === "]") && tool === "liquify") { e.preventDefault(); fxs.liq.size = clamp(Math.round(fxs.liq.size * (k === "]" ? 1.15 : 1 / 1.15)), 2, 40); store.set("liqSize", fxs.liq.size); buildPanel(); schedule(); }
    else if ((k === "[" || k === "]") && (tool === "heal" || tool === "masks")) { e.preventDefault(); const d = k === "]" ? 1.15 : 1 / 1.15; if (tool === "heal") { heal.size = clamp(heal.size * d, 0.5, 15); store.set("healSize", heal.size); } else { brush.size = clamp(brush.size * d, 1, 40); store.set("maskBrush", brush.size); } buildPanel(); schedule(); }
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

  // context for the round-4 panels (editorfx.js)
  const E = {
    get r() { return r; }, set r(v) { r = v; },
    set, schedule, commit, buildPanel, trackPointer, toFrame, frameScale, view, draftSrc, icon, state: fxs,
  };
  /* ---------- zoom to 100 % (full-resolution detail, rendered in a worker) ---------- */
  // Size of the full-resolution render of the current framing (capped for memory).
  function detailDims() {
    const fw = item.w || proxy.width, fh = item.h || proxy.height;
    const c = croppedSize(fw, fh, r);
    const k = Math.min(1, DETAIL_MAX / Math.max(c.w, c.h));
    return { w: Math.max(1, Math.round(c.w * k)), h: Math.max(1, Math.round(c.h * k)), full: c };
  }
  function setZoom(z) {
    zoom = z;
    zoomB.classList.toggle("on", !!zoom);
    zoomB.innerHTML = icon(zoom === 2 ? "zoomOut" : "zoomIn");
    zoomB.setAttribute("aria-label", zoom === 0 ? "Zoom to 100 % (Z)" : zoom === 1 ? "Zoom to 200 % (Z)" : "Fit to screen (Z)");
    if (!zoom) { clearTimeout(detailTimer); cancelLane("detail"); detailBusy = false; detailWant = ""; }
    schedule();
  }
  function cycleZoom() {
    if (tool === "crop") { toast("Finish cropping first."); return; }
    if (!zoom) zc = [0.5, 0.5];
    setZoom((zoom + 1) % 3);
  }
  function paintZoom(ctx) {
    const D = detailDims(), W = view.width, H = view.height;
    const ready = detail && detailKey === JSON.stringify(r);
    const S = ready ? detail : base;
    const fwN = Math.min(1, W / (zoom * D.w)), fhN = Math.min(1, H / (zoom * D.h));
    const x0 = clamp(zc[0] - fwN / 2, 0, 1 - fwN), y0 = clamp(zc[1] - fhN / 2, 0, 1 - fhN);
    zc = [x0 + fwN / 2, y0 + fhN / 2];
    const dw = fwN * D.w * zoom, dh = fhN * D.h * zoom;
    ctx.fillStyle = "#111215"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = !(ready && zoom >= 2);
    ctx.drawImage(S, x0 * S.width, y0 * S.height, fwN * S.width, fhN * S.height, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = true;
  }
  let detailWant = ""; // the recipe the worker is rendering right now (repaints must not restart it)
  function requestDetail() {
    const key = JSON.stringify(r);
    if (detail && detailKey === key) { detailBusy = false; return; }
    if (detailWant === key) return;
    clearTimeout(detailTimer);
    detailTimer = setTimeout(async () => {
      if (!zoom || !root.isConnected) return;
      const k2 = JSON.stringify(r);
      if (detailWant === k2) return;
      cancelLane("detail");
      detailWant = k2; detailBusy = true; updZoomLabel();
      try {
        const full = await loadBitmap(item, { maxSide: Math.max(DETAIL_MAX, Math.max(proxy.width, proxy.height)) });
        const c = await renderAsync(full, JSON.parse(k2), { maxSide: DETAIL_MAX, noOverlays: true, lane: "detail" });
        if (detailWant === k2) detailWant = "";
        if (!root.isConnected || k2 !== JSON.stringify(r)) { releaseCanvas(c); if (root.isConnected && zoom) requestDetail(); return; } // edited meanwhile
        releaseCanvas(detail); detail = c; detailKey = k2; detailBusy = false;
        schedule();
      } catch (e) {
        if (detailWant === k2) detailWant = "";
        detailBusy = false;
        if (!(e && e.cancelled)) { toast(e.message || "Couldn't render full detail.", { ms: 3000 }); }
        updZoomLabel();
      }
    }, 280);
  }
  function updZoomLabel() {
    if (!zoom || tool === "crop") { zoomLab.textContent = ""; zoomLab.hidden = true; return; }
    const D = detailDims(), pct = Math.round(zoom * 100 * D.w / D.full.w);
    zoomLab.hidden = false;
    zoomLab.textContent = (detailBusy || !(detail && detailKey === JSON.stringify(r)) ? "Rendering full detail… " : "") + pct + " %";
  }
  function panZoom(e) {
    const D = detailDims(), k = view.width / view.getBoundingClientRect().width;
    let lx = e.clientX, ly = e.clientY;
    const mv = (ev) => { zc = [clamp(zc[0] - (ev.clientX - lx) * k / (zoom * D.w), 0, 1), clamp(zc[1] - (ev.clientY - ly) * k / (zoom * D.h), 0, 1)]; lx = ev.clientX; ly = ev.clientY; schedule(); };
    const up = () => { stage.removeEventListener("pointermove", mv); stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up); };
    stage.addEventListener("pointermove", mv); stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  }

  /* ---------- histogram and clipping warnings ---------- */
  function toggleHisto(v) { histOn = v == null ? !histOn : !!v; store.set("histo", histOn); histB.classList.toggle("on", histOn); histo.hidden = !histOn; if (histOn) updateHisto(); }
  function toggleClip(v) { clipOn = v == null ? !clipOn : !!v; clipB.classList.toggle("on", clipOn); if (v == null) toast(clipOn ? "Clipping warnings on: red = pure white, blue = pure black." : "Clipping warnings off.", { ms: 1600 }); schedule(); }
  function updateHisto() {
    if (!histOn || !base || !root.isConnected) return;
    let d;
    try { d = base.getContext("2d").getImageData(0, 0, base.width, base.height).data; } catch { return; }
    const step = Math.max(1, Math.floor(d.length / 4 / 250000));
    const hs = histogram(d, step), cs = clipStats(d, step);
    const x = histoCv.getContext("2d"), W = histoCv.width, H = histoCv.height;
    x.clearRect(0, 0, W, H);
    // square-root scale: one huge spike (a white sky) no longer flattens everything else
    const max = Math.sqrt(Math.max(1, ...[hs.r, hs.g, hs.b].map((a) => Math.max(...a.slice(1, 255)))));
    x.globalCompositeOperation = "lighter";
    for (const [arr, col] of [[hs.r, "rgba(255,70,70,.75)"], [hs.g, "rgba(70,220,100,.75)"], [hs.b, "rgba(80,140,255,.75)"]]) {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i < 256; i++) x.lineTo(i * W / 255, H - Math.min(1, Math.sqrt(arr[i]) / max) * (H - 2));
      x.lineTo(W, H); x.closePath(); x.fill();
    }
    x.globalCompositeOperation = "source-over";
    const pc = (v) => (v >= 0.1 ? v.toFixed(1) : v > 0 ? "<0.1" : "0") + "%";
    histoTxt.textContent = `▼ ${pc(cs.lo * 100)}   ▲ ${pc(cs.hi * 100)}`;
    histo.classList.toggle("warn", cs.hi > 0.005 || cs.lo > 0.005);
  }
  function paintClipping(ctx) {
    const W = view.width, H = view.height;
    let img;
    try { img = ctx.getImageData(0, 0, W, H); } catch { return; }
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
      if (r0 >= 254 || g0 >= 254 || b0 >= 254) { d[i] = 255; d[i + 1] = 0; d[i + 2] = 40; }
      else if (r0 <= 1 && g0 <= 1 && b0 <= 1 && d[i + 3]) { d[i] = 0; d[i + 1] = 90; d[i + 2] = 255; }
    }
    ctx.putImageData(img, 0, 0);
  }

  // The Hidden vault locked while an encrypted photo is open: keep the edit (the recipe, as
  // for every hidden photo; no thumbnail without the key) and let go of the decrypted pixels.
  const offLock = item.enc ? on("vaultlock", () => {
    if (modes.editor !== api) return;
    if (JSON.stringify(r) !== initial) saveEdit(item.id, r).catch(() => {});
    close(true);
    toast("Hidden locked. Your edits were kept.");
  }) : () => {};
  // Another tab: warn when the same photo is open there, offer its newer save.
  const sync = announceOpen(item.id, {
    onBusy: () => toast("This photo is also open in the editor in another tab. Whichever tab saves last wins.", { ms: 6000 }),
    onRemoteSave: (rec) => {
      remoteRecipe = rec;
      toast("This photo was just saved in another tab.", { ms: 9000, action: "Load it", onAction: () => { set(() => { r = normalizeRecipe(rec || defaultRecipe()); selected = null; }); buildPanel(); remoteRecipe = undefined; } });
    },
  });

  const api = { close, save, undo, redo, setTool, toggleSplit, recipe: () => r, item, render: () => paint(), gpu: () => useGL,
    cycleZoom, setZoom, zoom: () => zoom, previewState: () => (prog.busy() ? "rendering " + (prog.stage() || "queued") : previewStage || "sync"), toggleHisto, toggleClip, pasteSome, lens: () => { setTool("adjust"); requestAnimationFrame(() => { const g = panel.querySelector(".ed-lens"); g && g.scrollIntoView({ block: "start" }); }); },
    healBrush: () => { heal.mode = "brush"; setTool("heal"); }, colourRange: () => { setTool("masks"); addMask("colorrange"); } };
  modes.editor = api;
  histB.classList.toggle("on", histOn); histo.hidden = !histOn;
  setTool(TOOLS.some((t) => t.id === tool) ? tool : "adjust");
  updButtons();
  requestAnimationFrame(() => schedule());
  void lib;
  return api;
}
