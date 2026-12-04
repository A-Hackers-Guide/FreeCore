// Device & audio tools: clipboard history, text snippets, screen colour
// picker, camera & mic tester, MIDI tester, typing test, audio trimmer and
// voice recorder. Everything stays on this device.
import { h, toast, haptic, downloadBlob, debounce, pickFiles, confirmDialog, promptDialog, dialog, fmt, icon } from "../../core/core.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, copyText, copyBtn, errorBox, card, emptyNote, ic, audio, dropZone, loadImage, makeCanvas, canvasToBlob, baseName } from "../ui.js";
import * as C from "../lib/color.js";
import { encodeWAV, processAudio, peaks, wavSize, fmtSec } from "../lib/wav.js";
import { decodeMidi, noteName, noteFreq, isRealtimeNoise, hexBytes } from "../lib/midi.js";
import { fillSnippet, askLabels, typingStats, COMMON_WORDS, PASSAGES } from "../lib/hwtext.js";

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const P_X = "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";
const P_UP = "M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z", P_DOWN = "M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z";
const P_PIN = "M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z";
const P_EDIT = "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z";
const P_COPY = "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z";
const icoBtn = (path, label, onclick, cls = "") => h("button.icon-btn.sm" + (cls ? "." + cls : ""), { type: "button", "aria-label": label, title: label, onclick, html: `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>` });
const mediaErr = (e, what) => (e && e.name === "NotAllowedError" ? `${what} permission was denied. Allow it in the browser's site settings, then try again.` : e && e.name === "NotFoundError" ? `No ${what.toLowerCase()} was found.` : e && e.name === "NotReadableError" ? `The ${what.toLowerCase()} is busy in another app.` : `Couldn't open the ${what.toLowerCase()}.`);
const hasMedia = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const stopStream = (s) => { if (s) s.getTracks().forEach((t) => t.stop()); };
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); };

// Level meter on a MediaStream; returns { stop }.
function levelMeter(stream, bar, ctx) {
  const c = audio();
  if (!c) return { stop() {} };
  let src, an;
  try { src = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.fftSize = 1024; src.connect(an); }
  catch { return { stop() {} }; }
  const buf = new Float32Array(an.fftSize);
  let on = true, raf = 0, peakHold = 0;
  const loop = () => {
    if (!on) return;
    an.getFloatTimeDomainData(buf);
    let pk = 0; for (const x of buf) { const v = Math.abs(x); if (v > pk) pk = v; }
    const db = 20 * Math.log10(Math.max(pk, 1e-5)), pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
    peakHold = Math.max(pct, peakHold - 0.8);
    bar.style.setProperty("--lvl", pct + "%"); bar.style.setProperty("--pk", peakHold + "%");
    bar.dataset.clip = pk > 0.98 ? "1" : "";
    raf = requestAnimationFrame(loop);
  };
  loop();
  const stop = () => { on = false; cancelAnimationFrame(raf); try { src.disconnect(); } catch {} bar.style.setProperty("--lvl", "0%"); bar.style.setProperty("--pk", "0%"); };
  ctx && ctx.cleanup(stop);
  return { stop };
}
const meterEl = () => h("div.hwx-meter", { role: "img", "aria-label": "Input level" }, h("span.hwx-meter-fill"), h("span.hwx-meter-peak"));

/* ========================================================= clipboard history */
export async function clipboard(ctx) {
  let keep = ctx.pref("keep", false), watch = ctx.pref("watch", false);
  let items = keep ? await ctx.saved.get("clipboard", []) : [];
  const save = () => { if (keep) ctx.saved.set("clipboard", items.slice(0, 200)); };
  const list = h("div.list.hwx-clips");
  const search = input({ type: "search", placeholder: "Search history", "aria-label": "Search clipboard history" });
  const manual = textarea({ rows: 2, placeholder: "Type or paste something to add it", "aria-label": "Add text" });
  const count = h("div.small.muted");
  const add = (text, from) => {
    text = String(text ?? "");
    if (!text.trim()) return;
    const old = items.find((x) => x.text === text);
    items = [{ id: old ? old.id : uid(), text, at: Date.now(), pin: old ? old.pin : false, from }, ...items.filter((x) => x !== old)].slice(0, 200);
    save(); render();
  };
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const shown = items.filter((x) => !q || x.text.toLowerCase().includes(q)).sort((a, b) => (b.pin - a.pin) || (b.at - a.at));
    count.textContent = items.length ? `${items.length} item${items.length > 1 ? "s" : ""}${keep ? " · kept on this device" : " · only until you leave this tool"}` : "";
    list.replaceChildren(...(shown.length ? shown.map((it) => h("div.item.hwx-clip" + (it.pin ? ".pinned" : ""),
      h("button.meta.hwx-clip-t", { type: "button", title: "Copy", onclick: () => { copyText(it.text); it.at = Date.now(); save(); render(); } },
        h("div.title", it.text.length > 600 ? it.text.slice(0, 600) + "…" : it.text),
        h("div.sub", `${ago(it.at)} · ${it.text.length} character${it.text.length === 1 ? "" : "s"}${it.from ? " · " + it.from : ""}`)),
      icoBtn(P_PIN, it.pin ? "Unpin" : "Pin", () => { it.pin = !it.pin; save(); render(); }, it.pin ? "on" : ""),
      icoBtn(P_X, "Delete", () => { items = items.filter((x) => x !== it); save(); render(); }))) :
      [emptyNote(items.length ? "Nothing matches your search." : "Nothing yet. Press Paste, or copy / paste text anywhere on this page while this tool is open.")]));
  };
  const readClip = async (quiet) => {
    if (!navigator.clipboard || !navigator.clipboard.readText) { if (!quiet) toast("This browser doesn't let web pages read the clipboard. Paste with Ctrl+V / long-press instead."); return; }
    try { const t = await navigator.clipboard.readText(); if (t) add(t, "pasted"); else if (!quiet) toast("The clipboard has no text."); }
    catch { if (!quiet) toast("Clipboard access was blocked. Paste with Ctrl+V (or long-press → Paste) instead."); }
  };
  ctx.on(document, "paste", (e) => {
    if (e.target === search) return;
    const t = e.clipboardData && e.clipboardData.getData("text/plain");
    if (t) { add(t, "pasted"); if (e.target === manual) { e.preventDefault(); manual.value = ""; } }
  });
  ctx.on(document, "copy", () => { const t = String(document.getSelection() || ""); if (t) setTimeout(() => add(t, "copied here"), 0); });
  ctx.on(document, "visibilitychange", () => { if (watch && document.visibilityState === "visible") readClip(true); });
  ctx.on(window, "focus", () => { if (watch) readClip(true); });
  search.oninput = debounce(render, 100);
  render();
  return h("div.stack.narrow",
    h("div.row.wrap", btn("download", "Paste", () => readClip(false), "primary"), btn("delete", "Clear all", async () => {
      if (!items.length) return;
      if (await confirmDialog("Clear clipboard history?", items.some((x) => x.pin) ? "Pinned items are kept." : "Everything in the list is removed.", "Clear", true)) { items = items.filter((x) => x.pin); save(); render(); }
    }, "ghost sm")),
    h("div.row.hwx-add", manual, btn("add", "Add", () => { add(manual.value, "typed"); manual.value = ""; }, "ghost sm")),
    search, count, list,
    card(
      toggle("Keep on this device", keep, async (v) => { keep = v; ctx.setPref("keep", v); if (v) save(); else await ctx.saved.set("clipboard", []); render(); }, "Off: the list disappears when you leave this tool. On: it's saved in this browser only."),
      toggle("Check the clipboard when I come back", watch, (v) => { watch = v; ctx.setPref("watch", v); if (v) readClip(false); }, "When you switch back to this tab, FreeTools reads the clipboard once (your browser may ask first).")),
    h("p.small.muted", "Browsers don't let web apps watch the system clipboard in the background, so this only collects text while FreeTools is open: what you paste here, copy on this page, or read with Paste. Nothing is uploaded."));
}

/* ============================================================== text snippets */
const STARTER = [
  { title: "Email sign-off", key: "sig", text: "Kind regards,\n{ask:Your name}" },
  { title: "Today's date", key: "date", text: "{date}" },
  { title: "Meeting note", key: "meet", text: "Meeting on {weekday}, {datetime}\nWith: {ask:Who}\nNotes:\n- " },
  { title: "Running late", key: "late", text: "Sorry, I'm running about {ask:Minutes} minutes late. See you soon!" },
];
export async function snippets(ctx) {
  let items = await ctx.saved.get("snippets", null);
  if (!items) items = STARTER.map((s) => ({ id: uid(), ...s }));
  const save = () => ctx.saved.set("snippets", items);
  const list = h("div.list.hwx-snips"), editBox = h("div");
  const search = input({ type: "search", placeholder: "Search snippets or shortcut words", "aria-label": "Search snippets" });
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const shown = items.filter((s) => !q || s.key?.toLowerCase() === q || `${s.title} ${s.text} ${s.key || ""}`.toLowerCase().includes(q));
    list.replaceChildren(...(shown.length ? shown.map((s) => {
      const i = items.indexOf(s);
      return h("div.item.hwx-snip",
        h("button.meta", { type: "button", title: "Copy", onclick: () => use(s) },
          h("div.title", s.title || "Untitled", s.key ? h("span.hwx-key", s.key) : null),
          h("div.sub.hwx-snip-t", s.text.length > 160 ? s.text.slice(0, 160) + "…" : s.text)),
        icoBtn(P_UP, "Move up", () => { if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; save(); render(); } }, i ? "" : "hide"),
        icoBtn(P_DOWN, "Move down", () => { if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; save(); render(); } }, i < items.length - 1 ? "" : "hide"),
        icoBtn(P_EDIT, "Edit", () => edit(s)),
        icoBtn(P_X, "Delete", async () => { if (await confirmDialog(`Delete "${s.title}"?`, "", "Delete", true)) { items = items.filter((x) => x !== s); save(); render(); } }));
    }) : [emptyNote(items.length ? "No snippet matches." : "No snippets yet. Add one below.")]));
  };
  const use = async (s) => {
    const answers = {};
    const labels = askLabels(s.text);
    if (labels.length) {
      const ins = labels.map((l) => input({ "aria-label": l, placeholder: l }));
      const ok = await dialog({ title: s.title || "Fill in", body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } }, ...labels.map((l, i) => field(l, ins[i])), h("button", { type: "submit", hidden: true })),
        actions: [{ label: "Cancel", value: false }, { label: "Copy", value: true, primary: true }] });
      if (!ok) return;
      labels.forEach((l, i) => { answers[l] = ins[i].value; });
    }
    let clip = "";
    if (/\{clipboard\}/.test(s.text)) { try { clip = await navigator.clipboard.readText(); } catch { toast("Couldn't read the clipboard; {clipboard} was left empty."); } }
    copyText(fillSnippet(s.text, { answers, clipboard: clip }), `Copied "${s.title || "snippet"}"`);
  };
  const edit = (s) => {
    const isNew = !s;
    const t = input({ value: s?.title || "", placeholder: "Title", "aria-label": "Title" });
    const k = input({ value: s?.key || "", placeholder: "e.g. addr", "aria-label": "Shortcut word" });
    const body = textarea({ rows: 6, value: s?.text || "", "aria-label": "Snippet text", placeholder: "Text to copy. Use the buttons below to insert placeholders." });
    const insert = (tok) => { const a = body.selectionStart ?? body.value.length, b = body.selectionEnd ?? a; body.value = body.value.slice(0, a) + tok + body.value.slice(b); body.focus(); body.selectionStart = body.selectionEnd = a + tok.length; };
    editBox.replaceChildren(card(h("h3", isNew ? "New snippet" : "Edit snippet"),
      h("div.grid2", field("Title", t), field("Shortcut word (optional)", k)), body,
      h("div.chips.wrap-chips", ["{date}", "{time}", "{datetime}", "{weekday}", "{clipboard}", "{ask:Name}"].map((tok) => h("button.chip", { type: "button", onclick: () => insert(tok) }, tok))),
      h("p.small.muted", "{ask:Label} asks you to fill something in each time you copy."),
      h("div.row.wrap", btn("check", "Save", () => {
        if (!body.value.trim()) return toast("The snippet is empty.");
        const v = { title: t.value.trim() || body.value.trim().split("\n")[0].slice(0, 40), key: k.value.trim(), text: body.value };
        if (isNew) items.unshift({ id: uid(), ...v }); else Object.assign(s, v);
        save(); editBox.replaceChildren(); render(); toast("Saved", { ms: 1200 });
      }, "primary"), btn("close", "Cancel", () => editBox.replaceChildren(), "ghost sm"))));
    t.focus();
    editBox.scrollIntoView({ block: "nearest" });
  };
  const exportJSON = () => downloadBlob(new Blob([JSON.stringify({ app: "FreeTools snippets", version: 1, snippets: items.map(({ title, key, text }) => ({ title, key, text })) }, null, 2)], { type: "application/json" }), "snippets.json");
  const importJSON = async () => {
    const [f] = await pickFiles({ accept: ".json,application/json", multiple: false });
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const arr = (Array.isArray(d) ? d : d.snippets || []).filter((x) => x && typeof x.text === "string").map((x) => ({ id: uid(), title: String(x.title || "").slice(0, 200), key: String(x.key || "").slice(0, 40), text: x.text }));
      if (!arr.length) return toast("No snippets found in that file.");
      items = [...arr, ...items]; save(); render(); toast(`Imported ${arr.length} snippet${arr.length > 1 ? "s" : ""}.`);
    } catch { toast("That file isn't valid JSON."); }
  };
  search.oninput = debounce(render, 100);
  search.onkeydown = (e) => { if (e.key === "Enter") { const first = list.querySelector(".hwx-snip .meta"); if (first) first.click(); } };
  render();
  return h("div.stack.narrow",
    h("div.row.wrap", btn("add", "New snippet", () => edit(null), "primary"), btn("upload", "Import", importJSON, "ghost sm"), btn("download", "Export", exportJSON, "ghost sm")),
    editBox, search, list,
    h("p.small.muted", "Tap a snippet to copy it, then paste it anywhere. Type a shortcut word in the search box and press Enter to copy that snippet. Saved on this device."));
}

/* ========================================================= screen colour picker */
export async function eyedropper(ctx) {
  let hist = await ctx.saved.get("picked", []);
  let cur = hist[0] ? C.parseColor(hist[0]) : null;
  const swatch = h("div.hwx-swatch"), rows = h("div.kvs"), histEl = h("div.hwx-hist");
  const show = () => {
    if (!cur) { swatch.textContent = "No colour yet"; swatch.style.background = ""; rows.replaceChildren(); return; }
    const f = C.formats(cur);
    swatch.style.background = f.hex; swatch.style.color = C.contrast(cur, { r: 255, g: 255, b: 255 }) > 4.5 ? "#fff" : "#000"; swatch.textContent = f.hex;
    rows.replaceChildren(kv("HEX", f.hex, { mono: true }), kv("RGB", f.rgb, { mono: true }), kv("HSL", f.hsl, { mono: true }), kv("OKLCH", f.oklch, { mono: true }));
  };
  const renderHist = () => histEl.replaceChildren(...hist.map((x) => h("button.hwx-chip", { type: "button", style: { background: x }, title: x, "aria-label": x, onclick: () => { cur = C.parseColor(x); show(); } })));
  const pick = (hex) => { cur = C.parseColor(hex); hist = [C.toHex(cur), ...hist.filter((x) => x !== C.toHex(cur))].slice(0, 40); ctx.saved.set("picked", hist); show(); renderHist(); haptic("success"); };
  const native = "EyeDropper" in window;
  const pickScreen = async () => { try { const r = await new window.EyeDropper().open(); pick(r.sRGBHex); } catch { /* cancelled */ } };
  // Fallback: pick from an image.
  const cv = h("canvas.hwx-pickcv", { "aria-label": "Image: tap to pick a colour", tabindex: "0" });
  const loupe = h("canvas.hwx-loupe", { width: 132, height: 132, hidden: true, "aria-hidden": "true" });
  const imgWrap = h("div.hwx-pickwrap", { hidden: true }, cv, loupe);
  let g = null;
  const loadImg = async (file) => {
    try {
      const bmp = await loadImage(file);
      const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
      g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0, cv.width, cv.height);
      bmp.close && bmp.close();
      imgWrap.hidden = false;
    } catch { toast("Couldn't open that image."); }
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return { x: Math.floor(((e.clientX - r.left) / r.width) * cv.width), y: Math.floor(((e.clientY - r.top) / r.height) * cv.height), cx: e.clientX - r.left, cy: e.clientY - r.top }; };
  const sample = (x, y) => { const d = g.getImageData(Math.max(0, Math.min(cv.width - 1, x)), Math.max(0, Math.min(cv.height - 1, y)), 1, 1).data; return C.toHex({ r: d[0], g: d[1], b: d[2] }); };
  const drawLoupe = (p) => {
    const lg = loupe.getContext("2d"); lg.imageSmoothingEnabled = false;
    lg.fillStyle = "#808080"; lg.fillRect(0, 0, 132, 132);
    lg.drawImage(cv, p.x - 5, p.y - 5, 11, 11, 0, 0, 132, 132);
    lg.strokeStyle = "#fff"; lg.lineWidth = 2; lg.strokeRect(60, 60, 12, 12); lg.strokeStyle = "#000"; lg.lineWidth = 1; lg.strokeRect(59, 59, 14, 14);
    loupe.hidden = false;
    const flip = p.cy < 150;
    loupe.style.left = Math.max(0, Math.min((cv.clientWidth || 0) - 138, p.cx - 66)) + "px"; loupe.style.top = (flip ? p.cy + 30 : p.cy - 162) + "px";
  };
  cv.addEventListener("pointermove", (e) => { if (!g) return; const p = at(e); drawLoupe(p); });
  cv.addEventListener("pointerdown", (e) => { if (!g) return; try { cv.setPointerCapture(e.pointerId); } catch {}; drawLoupe(at(e)); });
  cv.addEventListener("pointerup", (e) => { if (!g) return; const p = at(e); pick(sample(p.x, p.y)); if (e.pointerType !== "mouse") loupe.hidden = true; });
  cv.addEventListener("pointerleave", () => { loupe.hidden = true; });
  ctx.on(document, "paste", (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type)); if (f) loadImg(f); });
  show(); renderHist();
  return h("div.stack.narrow",
    native ? btn("place", "Pick a colour from the screen", pickScreen, "primary lg-btn")
      : card(h("p", "Picking from anywhere on the screen needs the EyeDropper feature (available in some desktop browsers). You can still pick colours from a picture or screenshot below.")),
    h("div.hwx-pickrow", swatch, h("div.grow.stack", rows,
      h("div.row.wrap", btn("check", "Open in Colour tool", () => { if (cur) ctx.open("color", { text: C.toHex(cur) }); else toast("Pick a colour first."); }, "ghost sm")))),
    h("h3", "Pick from a picture"),
    dropZone({ accept: "image/*", multiple: false, onFiles: (f) => loadImg(f[0]), label: "Open an image", hint: "or drop / paste a screenshot here" }),
    imgWrap,
    h("div.row", h("h3.grow", "Recent colours"), btn("delete", "Clear", () => { hist = []; ctx.saved.set("picked", hist); renderHist(); }, "ghost sm")),
    histEl, h("p.small.muted", "Tap a recent colour to see its values. Tap any value to copy it."));
}

/* ======================================================= camera & mic tester */
export function camtest(ctx) {
  if (!hasMedia()) return h("div.stack.narrow", card(h("h3", "No camera access here"), h("p", "This browser doesn't offer camera or microphone access to web pages. Pages must also be opened over https.")));
  let vStream = null, aStream = null, meter = null, rec = null, recUrl = null;
  const st = ctx.pref("st", { mirror: true, bright: 100, contrast: 100, zoom: 1 });
  const saveSt = () => ctx.setPref("st", st);
  const video = h("video.hwx-video", { playsinline: true, muted: true, autoplay: true });
  const stage = h("div.hwx-stage", { hidden: true }, video);
  const info = h("div.kvs"), vErr = errorBox(), aErr = errorBox();
  const camSel = h("select.input", { "aria-label": "Camera" }), micSel = h("select.input", { "aria-label": "Microphone" });
  const bar = meterEl(), aInfo = h("div.small.muted"), player = h("audio.hwx-play", { controls: true, hidden: true });
  const applyLook = () => { video.style.transform = `${st.mirror ? "scaleX(-1) " : ""}scale(${st.zoom})`; video.style.filter = `brightness(${st.bright}%) contrast(${st.contrast}%)`; };
  const fillDevices = async () => {
    try {
      const ds = await navigator.mediaDevices.enumerateDevices();
      const fill = (sel, kind, label, track) => {
        const list = ds.filter((d) => d.kind === kind);
        const curId = track?.getSettings?.().deviceId || sel.value;
        sel.replaceChildren(...(list.length ? list.map((d, i) => h("option", { value: d.deviceId, selected: d.deviceId === curId }, d.label || `${label} ${i + 1}`)) : [h("option", { value: "" }, `No ${label.toLowerCase()} found`)]));
      };
      fill(camSel, "videoinput", "Camera", vStream?.getVideoTracks()[0]);
      fill(micSel, "audioinput", "Microphone", aStream?.getAudioTracks()[0]);
    } catch {}
  };
  const showInfo = () => {
    const t = vStream?.getVideoTracks()[0];
    if (!t) { info.replaceChildren(); return; }
    const s = t.getSettings ? t.getSettings() : {};
    const caps = t.getCapabilities ? t.getCapabilities() : {};
    info.replaceChildren(
      kv("Camera", t.label || "Camera"),
      kv("Resolution", `${video.videoWidth || s.width || "?"} × ${video.videoHeight || s.height || "?"}`),
      kv("Frame rate", s.frameRate ? `${Math.round(s.frameRate)} fps` : "unknown"),
      s.facingMode ? kv("Facing", s.facingMode === "user" ? "front (selfie)" : s.facingMode === "environment" ? "back" : s.facingMode) : null,
      caps.width ? kv("Maximum", `${caps.width.max} × ${caps.height?.max ?? "?"}${caps.frameRate?.max ? ` @ ${Math.round(caps.frameRate.max)} fps` : ""}`) : null);
  };
  const stopCam = () => { stopStream(vStream); vStream = null; video.srcObject = null; stage.hidden = true; camBtn.replaceChildren(ic("photo"), "Start camera"); showInfo(); };
  const startCam = async () => {
    if (vStream && !camSel.dataset.switching) return stopCam();
    stopStream(vStream); vStream = null;
    const quality = qSel.value;
    const size = quality === "1080" ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : quality === "720" ? { width: { ideal: 1280 }, height: { ideal: 720 } } : quality === "max" ? { width: { ideal: 4096 }, height: { ideal: 2160 } } : {};
    try {
      vStream = await navigator.mediaDevices.getUserMedia({ video: { ...(camSel.value ? { deviceId: { exact: camSel.value } } : {}), ...size }, audio: false });
      video.srcObject = vStream; stage.hidden = false; vErr.show("");
      await video.play().catch(() => {});
      camBtn.replaceChildren(ic("stop"), "Stop camera");
      await fillDevices(); applyLook(); showInfo();
      video.onloadedmetadata = video.onresize = showInfo;
    } catch (e) { vStream = null; vErr.show(mediaErr(e, "Camera")); }
    delete camSel.dataset.switching;
  };
  camSel.onchange = () => { if (vStream) { camSel.dataset.switching = "1"; startCam(); } };
  const qSel = select([["auto", "Default quality"], ["720", "HD 720p"], ["1080", "Full HD 1080p"], ["max", "Highest available"]], "auto", () => { if (vStream) { camSel.dataset.switching = "1"; startCam(); } }, { "aria-label": "Quality" });
  const camBtn = btn("photo", "Start camera", startCam, "primary");
  const snap = async () => {
    if (!vStream || !video.videoWidth) return toast("Start the camera first.");
    const c = makeCanvas(video.videoWidth, video.videoHeight), g = c.getContext("2d");
    g.filter = `brightness(${st.bright}%) contrast(${st.contrast}%)`;
    if (st.mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    const z = st.zoom, sw = c.width / z, sh = c.height / z;
    g.drawImage(video, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    const b = await canvasToBlob(c, "image/png");
    if (b) { downloadBlob(b, `snapshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`); haptic("success"); }
  };
  const full = async () => { if (!vStream) return toast("Start the camera first."); try { await stage.requestFullscreen(); } catch { toast("Full screen isn't available here."); } };
  ctx.on(stage, "dblclick", full);
  // Microphone
  const stopMic = () => { meter && meter.stop(); meter = null; if (rec && rec.state !== "inactive") { try { rec.stop(); } catch {} } stopStream(aStream); aStream = null; micBtn.replaceChildren(ic("mic"), "Start microphone"); aInfo.textContent = ""; };
  const startMic = async () => {
    if (aStream && !micSel.dataset.switching) return stopMic();
    meter && meter.stop(); stopStream(aStream); aStream = null;
    try {
      aStream = await navigator.mediaDevices.getUserMedia({ audio: { ...(micSel.value ? { deviceId: { exact: micSel.value } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
      aErr.show(""); meter = levelMeter(aStream, bar);
      micBtn.replaceChildren(ic("stop"), "Stop microphone");
      await fillDevices();
      const s = aStream.getAudioTracks()[0].getSettings?.() || {};
      aInfo.textContent = [aStream.getAudioTracks()[0].label, s.sampleRate ? `${s.sampleRate} Hz` : "", s.channelCount ? `${s.channelCount} channel${s.channelCount > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
    } catch (e) { aStream = null; aErr.show(mediaErr(e, "Microphone")); }
    delete micSel.dataset.switching;
  };
  micSel.onchange = () => { if (aStream) { micSel.dataset.switching = "1"; startMic(); } };
  const micBtn = btn("mic", "Start microphone", startMic, "primary");
  const canRec = typeof MediaRecorder !== "undefined";
  const record = async () => {
    if (!aStream) await startMic();
    if (!aStream) return;
    if (rec && rec.state === "recording") return;
    const chunks = [];
    try { rec = new MediaRecorder(aStream); } catch { rec = null; aErr.show("This browser couldn't start recording."); return; }
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      if (recUrl) URL.revokeObjectURL(recUrl);
      recUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      player.src = recUrl; player.hidden = false; player.play().catch(() => {});
      recBtn.disabled = false; recBtn.replaceChildren(ic("record"), "Record 5 seconds");
    };
    try { rec.start(); } catch { rec = null; aErr.show("This browser couldn't start recording."); return; }
    recBtn.disabled = true;
    let left = 5;
    recBtn.replaceChildren(ic("record"), `Recording… ${left}`);
    const t = setInterval(() => { left--; if (left > 0) recBtn.replaceChildren(ic("record"), `Recording… ${left}`); else { clearInterval(t); if (rec.state !== "inactive") rec.stop(); } }, 1000);
    ctx.cleanup(() => clearInterval(t));
  };
  const recBtn = btn("record", "Record 5 seconds", record, "ghost");
  ctx.cleanup(() => { stopCam(); stopMic(); if (recUrl) URL.revokeObjectURL(recUrl); });
  if (navigator.mediaDevices.addEventListener) ctx.on(navigator.mediaDevices, "devicechange", fillDevices);
  fillDevices();
  applyLook();
  const look = card(h("h3", "Mirror & picture"),
    toggle("Mirror (like a real mirror)", st.mirror, (v) => { st.mirror = v; saveSt(); applyLook(); }),
    field("Brightness", range(50, 200, 1, st.bright, (v) => { st.bright = v; saveSt(); applyLook(); }, "Brightness")),
    field("Contrast", range(50, 200, 1, st.contrast, (v) => { st.contrast = v; saveSt(); applyLook(); }, "Contrast")),
    field("Zoom", range(1, 4, 0.1, st.zoom, (v) => { st.zoom = v; saveSt(); applyLook(); }, "Zoom")),
    btn("sort", "Reset", () => { Object.assign(st, { mirror: true, bright: 100, contrast: 100, zoom: 1 }); saveSt(); applyLook(); toast("Reset. Reopen the tool to move the sliders back.", { ms: 2500 }); }, "ghost sm"));
  return h("div.stack",
    card(h("h3", "Camera"), h("div.grid2", field("Camera", camSel), field("Quality", qSel)),
      h("div.row.wrap", camBtn, btn("photo", "Snapshot", snap, "ghost"), btn("fullscreen", "Full-screen mirror", full, "ghost")),
      vErr, stage, info),
    look,
    card(h("h3", "Microphone"), field("Microphone", micSel), h("div.row.wrap", micBtn, canRec ? recBtn : null), aErr, bar, aInfo, player,
      canRec ? h("p.small.muted", "Record 5 seconds and play it back to hear how you sound. Turn the volume down or use headphones to avoid feedback.") : h("p.small.muted", "This browser can't record audio.")),
    h("p.small.muted", "Video and sound stay on this device; nothing is recorded unless you press Snapshot or Record, and nothing is uploaded."));
}

/* ================================================================ MIDI tester */
export function midi(ctx) {
  if (!navigator.requestMIDIAccess) return h("div.stack.narrow", card(h("h3", "This browser can't use MIDI devices"),
    h("p", "Web MIDI works in most desktop browsers and on many phones (some ask permission first). A few browsers, including all browsers on some tablets and phones, don't support it yet."),
    h("p.muted.small", "Connect a USB or Bluetooth MIDI keyboard, then open this tool in a supported browser.")));
  let access = null, hideNoise = true, paused = false, playSound = ctx.pref("sound", true);
  const active = new Map(); // note → velocity
  const ports = h("div.stack"), log = h("div.hwx-log.mono"), status = h("div.small.muted"), err = errorBox();
  const outSel = h("select.input", { "aria-label": "Output" });
  const LO = 36, HI = 96; // C2..C7
  const piano = h("div.hwx-piano", { "aria-label": "Piano keyboard" });
  const keys = new Map();
  const blackIdx = [1, 3, 6, 8, 10];
  let white = 0;
  for (let n = LO; n <= HI; n++) {
    const black = blackIdx.includes(n % 12);
    const k = h("button.hwx-k" + (black ? ".b" : ".w"), { type: "button", tabindex: "-1", "aria-label": noteName(n), dataset: { n: String(n) }, style: black ? { left: `calc(${white} * var(--kw) - var(--kw) * 0.3)` } : {} }, !black && n % 12 === 0 ? h("span", noteName(n)) : null);
    if (!black) white++;
    keys.set(n, k); piano.append(k);
  }
  piano.style.setProperty("--whites", white);
  const voices = new Map();
  const tone = (n, on, vel = 100) => {
    if (!playSound) return;
    const c = audio(); if (!c) return;
    if (on) {
      if (voices.has(n)) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = "triangle"; o.frequency.value = noteFreq(n);
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.15 * (vel / 127) + 0.01, c.currentTime + 0.01);
      o.connect(g); g.connect(c.destination); o.start();
      voices.set(n, { o, g });
    } else {
      const v = voices.get(n); if (!v) return;
      v.g.gain.cancelScheduledValues(c.currentTime); v.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.05); v.o.stop(c.currentTime + 0.3);
      voices.delete(n);
    }
  };
  const light = (n, vel) => { const k = keys.get(n); if (k) k.classList.toggle("on", vel > 0); if (vel > 0) active.set(n, vel); else active.delete(n); };
  const addLog = (port, data) => {
    const m = decodeMidi(data);
    if (m.kind === "noteon") { light(m.note, m.velocity); tone(m.note, true, m.velocity); }
    else if (m.kind === "noteoff") { light(m.note, 0); tone(m.note, false); }
    else if (m.kind === "cc" && (m.cc === 123 || m.cc === 120)) { for (const n of [...active.keys()]) { light(n, 0); tone(n, false); } }
    if ((hideNoise && isRealtimeNoise(m)) || paused) return;
    const row = h("div.hwx-lr", h("span.hwx-lt", new Date().toLocaleTimeString([], { hour12: false }) + "." + String(Date.now() % 1000).padStart(3, "0")),
      h("span.hwx-lc", m.channel ? "ch " + m.channel : ""), h("span.hwx-lm", m.text), h("span.hwx-lh.muted", hexBytes(data)), h("span.hwx-lp.muted", port));
    log.prepend(row);
    while (log.childElementCount > 300) log.lastChild.remove();
  };
  const renderPorts = () => {
    if (!access) return;
    const ins = [...access.inputs.values()], outs = [...access.outputs.values()];
    for (const i of ins) i.onmidimessage = (e) => addLog(i.name || "input", e.data);
    const row = (p) => h("div.item", h("div.meta", h("div.title", p.name || "Unnamed port"), h("div.sub", [p.manufacturer, p.state, p.connection].filter(Boolean).join(" · "))));
    ports.replaceChildren(
      h("h3", `Inputs (${ins.length})`), ins.length ? h("div.list", ins.map(row)) : emptyNote("No MIDI inputs. Plug in a keyboard or controller; it appears here automatically."),
      h("h3", `Outputs (${outs.length})`), outs.length ? h("div.list", outs.map(row)) : emptyNote("No MIDI outputs."));
    const was = outSel.value;
    outSel.replaceChildren(...(outs.length ? outs.map((o) => h("option", { value: o.id, selected: o.id === was }, o.name || o.id)) : [h("option", { value: "" }, "No outputs")]));
    status.textContent = `${ins.length} input${ins.length === 1 ? "" : "s"}, ${outs.length} output${outs.length === 1 ? "" : "s"}`;
  };
  const connect = async () => {
    try {
      access = await navigator.requestMIDIAccess({ sysex: false });
      access.onstatechange = (e) => { renderPorts(); if (e.port) toast(`${e.port.name || "MIDI device"} ${e.port.state}`, { ms: 1800 }); };
      err.show(""); renderPorts(); connectBtn.hidden = true;
    } catch (e) { err.show(e && e.name === "SecurityError" || e?.name === "NotAllowedError" ? "MIDI access was blocked. Allow it in the browser's site settings." : "Couldn't open MIDI: " + (e?.message || e)); }
  };
  const connectBtn = btn("keyboard", "Connect MIDI devices", connect, "primary");
  const out = () => access && outSel.value ? access.outputs.get(outSel.value) : null;
  const send = (bytes) => { const o = out(); if (o) { try { o.send(bytes); } catch (e) { toast("Couldn't send: " + e.message); } } };
  // On-screen keys: play locally and send to the output.
  let down = null;
  const keyOn = (n) => { light(n, 100); tone(n, true); send([0x90, n, 100]); };
  const keyOff = (n) => { light(n, 0); tone(n, false); send([0x80, n, 0]); };
  piano.addEventListener("pointerdown", (e) => { const k = e.target.closest(".hwx-k"); if (!k) return; e.preventDefault(); audio(); down = +k.dataset.n; keyOn(down); try { piano.setPointerCapture(e.pointerId); } catch {}; });
  piano.addEventListener("pointermove", (e) => { if (down == null) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".hwx-k"); if (el && +el.dataset.n !== down) { keyOff(down); down = +el.dataset.n; keyOn(down); } });
  const up = () => { if (down != null) { keyOff(down); down = null; } };
  piano.addEventListener("pointerup", up); piano.addEventListener("pointercancel", up);
  const ccNum = num({ value: "1", "aria-label": "CC number", style: "max-width:80px" }), ccVal = num({ value: "64", "aria-label": "CC value", style: "max-width:80px" });
  const chan = select(Array.from({ length: 16 }, (_, i) => [i, `Channel ${i + 1}`]), 0, null, { "aria-label": "Channel" });
  ctx.cleanup(() => {
    if (access) { access.onstatechange = null; for (const i of access.inputs.values()) i.onmidimessage = null; }
    for (const n of [...voices.keys()]) tone(n, false);
  });
  connect();
  return h("div.stack",
    h("div.row.wrap", connectBtn, status), err,
    h("div.hwx-pianowrap", piano),
    h("div.row.wrap", toggle("Play sound", playSound, (v) => { playSound = v; ctx.setPref("sound", v); }), toggle("Hide clock & active sensing", hideNoise, (v) => { hideNoise = v; }),
      toggle("Pause log", paused, (v) => { paused = v; }), btn("delete", "Clear log", () => log.replaceChildren(), "ghost sm")),
    h("div.hwx-logwrap", log),
    h("div.grid2", h("div", ports),
      card(h("h3", "Send to a device"), field("Output", outSel), field("Channel", chan),
        h("div.row.wrap", btn("music", "Test note (middle C)", () => { if (!out()) return toast("No output selected."); const c = +chan.value; send([0x90 | c, 60, 100]); setTimeout(() => send([0x80 | c, 60, 0]), 500); }, "ghost sm"),
          btn("stop", "All notes off", () => { const c = +chan.value; send([0xb0 | c, 123, 0]); }, "ghost sm")),
        h("div.row.wrap", h("span.small", "CC"), ccNum, h("span.small", "value"), ccVal, btn("check", "Send CC", () => { if (!out()) return toast("No output selected."); send([0xb0 | +chan.value, Math.max(0, Math.min(127, parseInt(ccNum.value) || 0)), Math.max(0, Math.min(127, parseInt(ccVal.value) || 0))]); }, "ghost sm")),
        h("p.small.muted", "The on-screen keys also play to the selected output."))),
    h("p.small.muted", "Middle C (note 60) is shown as C4. Messages are read on this device only."));
}

/* ========================================================== typing speed test */
export function typing(ctx) {
  let mode = ctx.pref("mode", "t30");
  const best = ctx.pref("best", {});
  const MODES = [["t15", "15 s"], ["t30", "30 s"], ["t60", "60 s"], ["t120", "2 min"], ["w25", "25 words"], ["w50", "50 words"], ["w100", "100 words"], ["p", "Passage"]];
  const label = (m) => MODES.find((x) => x[0] === m)[1];
  let target = "", startAt = 0, done = false, timer = null, lastLen = 0;
  const box = h("div.hwx-type", { "aria-hidden": "true" });
  const inp = h("input.hwx-tin", { type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": "Type the text shown here", enterkeyhint: "done" });
  const area = h("div.hwx-typearea", { onclick: () => inp.focus() }, box, inp);
  const live = h("div.hwx-live"), result = h("div");
  const words = (n) => Array.from({ length: n }, () => COMMON_WORDS[Math.floor(Math.random() * COMMON_WORDS.length)]).join(" ");
  const limit = () => (mode[0] === "t" ? +mode.slice(1) * 1000 : 0);
  const reset = () => {
    clearInterval(timer); timer = null; startAt = 0; done = false; lastLen = 0;
    target = mode === "p" ? PASSAGES[Math.floor(Math.random() * PASSAGES.length)] : mode[0] === "w" ? words(+mode.slice(1)) : words(150);
    box.replaceChildren(...[...target].map((ch) => h("span", ch)));
    inp.value = ""; inp.disabled = false; result.replaceChildren();
    paint(); stats();
    setTimeout(() => inp.focus({ preventScroll: true }), 30);
  };
  const paint = () => {
    const t = inp.value, spans = box.children;
    const from = Math.max(0, Math.min(lastLen, t.length) - 1);
    for (let i = from; i < spans.length; i++) {
      const s = spans[i];
      s.className = i < t.length ? (t[i] === target[i] ? "ok" : "bad") : i === t.length ? "cur" : "";
      if (i > t.length + 1 && i > lastLen + 1) break;
    }
    lastLen = t.length;
    const cur = spans[Math.min(t.length, spans.length - 1)];
    if (cur) { const lh = cur.offsetHeight || 32; const top = cur.offsetTop - lh; box.style.transform = `translateY(${-Math.max(0, top)}px)`; }
  };
  const elapsed = () => (startAt ? Math.min(Date.now() - startAt, limit() || Infinity) : 0);
  const stats = () => {
    const s = typingStats(inp.value, target, elapsed());
    const left = limit() ? Math.max(0, limit() - elapsed()) : null;
    live.replaceChildren(
      h("div", h("b", left != null ? Math.ceil(left / 1000) + "s" : `${inp.value.split(" ").filter(Boolean).length}/${target.split(" ").length}`), h("span", left != null ? "left" : "words")),
      h("div", h("b", String(Math.round(s.wpm))), h("span", "WPM")), h("div", h("b", s.accuracy + "%"), h("span", "accuracy")), h("div", h("b", String(s.errors)), h("span", "errors")));
    return s;
  };
  const finish = () => {
    if (done) return;
    done = true; clearInterval(timer); timer = null; inp.disabled = true;
    const ms = mode[0] === "t" ? limit() : Date.now() - startAt;
    const s = typingStats(inp.value, target, ms);
    const key = mode, pb = best[key];
    const isBest = s.wpm > 0 && (!pb || s.wpm > pb.wpm);
    if (isBest) { best[key] = { wpm: s.wpm, acc: s.accuracy, at: Date.now() }; ctx.setPref("best", best); }
    const line = `${Math.round(s.wpm)} WPM · ${s.accuracy}% accuracy · ${label(mode)}`;
    result.replaceChildren(card(h("div.hwx-res", h("div", h("b", String(Math.round(s.wpm))), h("span", "WPM")), h("div", h("b", String(Math.round(s.raw))), h("span", "raw WPM")), h("div", h("b", s.accuracy + "%"), h("span", "accuracy")), h("div", h("b", `${s.correct}/${s.typed}`), h("span", "characters"))),
      h("p", isBest ? "🏆 New personal best for " + label(mode) + "!" : pb ? `Your best for ${label(mode)}: ${Math.round(pb.wpm)} WPM.` : ""),
      h("div.row.wrap", btn("shuffle", "Try again", reset, "primary"), btn("history", "Save result", () => { ctx.remember(line, new Date().toLocaleString()); toast("Saved to this tool's history"); }, "ghost sm"), copyBtn(line, "Copy result"))));
    haptic("success");
  };
  inp.addEventListener("input", () => {
    if (done) return;
    if (inp.value.length > target.length) inp.value = inp.value.slice(0, target.length);
    if (!startAt && inp.value) { startAt = Date.now(); timer = setInterval(() => { stats(); if (limit() && elapsed() >= limit()) finish(); }, 100); }
    paint(); stats();
    if (mode[0] === "t" && inp.value.length >= target.length - 40) { const more = " " + words(50); target += more; box.append(...[...more].map((ch) => h("span", ch))); }
    if (mode[0] !== "t" && inp.value.length >= target.length) finish();
  });
  inp.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); reset(); } if (e.key === "Enter") e.preventDefault(); });
  ctx.cleanup(() => clearInterval(timer));
  reset();
  const restart = btn("shuffle", "Restart", reset, "ghost sm");
  return h("div.stack.hwx-typing",
    seg(MODES, mode, (m) => { mode = m; ctx.setPref("mode", m); reset(); }, "Test length"),
    live, area, h("div.row.wrap", restart, h("span.small.muted", "Esc restarts · Tab then Enter also works")),
    result,
    Object.keys(best).length ? h("details.card", h("summary", "Personal bests"), h("div.kvs", MODES.filter(([m]) => best[m]).map(([m, l]) => kv(l, `${Math.round(best[m].wpm)} WPM · ${best[m].acc}%`, { copy: false })))) : null,
    h("p.small.muted", "WPM counts correct characters ÷ 5 per minute. Results stay on this device."));
}

/* ============================================================ audio trimmer */
async function decodeFile(file) {
  const c = audio();
  if (!c) throw new Error("This browser can't process audio.");
  const ab = await file.arrayBuffer();
  return await new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, () => rej(new Error("Couldn't decode this file. Try WAV, MP3, AAC/M4A, OGG or WebM."))); if (p && p.catch) p.catch(() => {}); });
}
const channelsOf = (buf) => Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
async function resample(chs, rate, outRate) {
  if (rate === outRate) return chs;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const len = chs[0].length;
  const src = new OAC(chs.length, len, rate).createBuffer(chs.length, len, rate);
  chs.forEach((d, i) => src.copyToChannel ? src.copyToChannel(d, i) : src.getChannelData(i).set(d));
  const off = new OAC(chs.length, Math.max(1, Math.ceil((len * outRate) / rate)), outRate);
  const s = off.createBufferSource(); s.buffer = src; s.connect(off.destination); s.start();
  return channelsOf(await off.startRendering());
}
const bestAudioMime = () => typeof MediaRecorder === "undefined" ? "" : ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";

export function audiotrim(ctx) {
  const o = ctx.pref("o", { fadeIn: 0, fadeOut: 0, gain: 0, normalize: false, mono: false, rate: 0, fmt: "wav16" });
  const save = () => ctx.setPref("o", o);
  let buf = null, file = null, chs = null, sel = [0, 0], view = [0, 0], src = null, playStart = 0, playFrom = 0, playTo = 0, pks = null, pksKey = "";
  const cv = h("canvas.hwx-wave", { "aria-label": "Waveform: drag the handles to choose what to keep", tabindex: "0" });
  const editor = h("div.stack", { hidden: true });
  const info = h("div.small.muted"), out = h("div.small.muted"), err = errorBox(), prog = h("div.small.muted");
  const sIn = num({ "aria-label": "Start (seconds)" }), eIn = num({ "aria-label": "End (seconds)" });
  const dur = () => (buf ? buf.duration : 0);
  const playing = () => !!src;
  const css = (n, d) => getComputedStyle(cv).getPropertyValue(n).trim() || d;
  const draw = () => {
    if (!buf) return;
    const dpr = window.devicePixelRatio || 1, w = Math.max(200, cv.clientWidth), hh = cv.clientHeight || 160;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const [v0, v1] = view, span = v1 - v0, x = (t) => ((t - v0) / span) * w;
    const key = `${v0}|${v1}|${w}`;
    if (key !== pksKey) {
      const a = Math.floor(v0 * buf.sampleRate), b = Math.ceil(v1 * buf.sampleRate);
      const mix = chs.length === 1 ? chs[0].subarray(a, b) : (() => { const m = new Float32Array(b - a); for (const c of chs) { const s = c.subarray(a, b); for (let i = 0; i < m.length; i++) if (Math.abs(s[i]) > Math.abs(m[i])) m[i] = s[i]; } return m; })();
      pks = peaks(mix, Math.round(w)); pksKey = key;
    }
    const acc = css("--accent", "#5b6b7f"), mid = hh / 2;
    g.fillStyle = css("--panel-2", "rgba(127,127,127,.08)"); g.fillRect(0, 0, w, hh);
    const sx = x(sel[0]), ex = x(sel[1]);
    g.fillStyle = acc; g.globalAlpha = 0.14; g.fillRect(sx, 0, ex - sx, hh); g.globalAlpha = 1;
    for (let i = 0; i < pks.length / 2; i++) {
      const t = v0 + (i / (pks.length / 2)) * span;
      g.fillStyle = t >= sel[0] && t <= sel[1] ? acc : css("--muted", "#888");
      const y1 = mid - pks[i * 2 + 1] * mid * 0.95, y2 = mid - pks[i * 2] * mid * 0.95;
      g.fillRect(i, y1, 1, Math.max(1, y2 - y1));
    }
    g.fillStyle = acc;
    for (const hx of [sx, ex]) { g.fillRect(hx - 1, 0, 2, hh); g.beginPath(); g.arc(hx, 10, 7, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(hx, hh - 10, 7, 0, Math.PI * 2); g.fill(); }
    if (playing()) { const t = playFrom + (audio().currentTime - playStart); g.fillStyle = css("--text", "#000"); g.fillRect(x(t), 0, 2, hh); }
  };
  const update = () => {
    sel = [Math.max(0, Math.min(sel[0], dur())), Math.max(0, Math.min(sel[1], dur()))];
    if (sel[1] < sel[0]) sel.reverse();
    if (document.activeElement !== sIn) sIn.value = sel[0].toFixed(2);
    if (document.activeElement !== eIn) eIn.value = sel[1].toFixed(2);
    const len = sel[1] - sel[0], rate = o.rate || buf.sampleRate, nch = o.mono ? 1 : buf.numberOfChannels;
    const frames = Math.round(len * rate);
    const bits = { wav8: 8, wav16: 16, wav24: 24, wav32: 32 }[o.fmt];
    out.textContent = `Keeping ${fmtSec(len)} of ${fmtSec(dur())} · ${rate} Hz · ${nch === 1 ? "mono" : nch + " channels"}` + (bits ? ` · about ${fmt.bytes(wavSize(frames, nch, bits))}` : " · size depends on the encoder");
    draw();
  };
  const load = async (files) => {
    const f = files[0]; if (!f) return;
    stop(); err.show(""); info.textContent = `Reading ${f.name}…`;
    try {
      buf = await decodeFile(f); file = f; chs = channelsOf(buf);
      sel = [0, buf.duration]; view = [0, buf.duration]; pksKey = "";
      info.textContent = `${f.name} · ${fmtSec(buf.duration)} · decoded at ${buf.sampleRate} Hz · ${buf.numberOfChannels === 1 ? "mono" : buf.numberOfChannels + " channels"} · ${fmt.bytes(f.size)}`;
      editor.hidden = false; requestAnimationFrame(update);
    } catch (e) { info.textContent = ""; err.show(e.message); }
  };
  // Drag handles / make a selection.
  let drag = null;
  const tAt = (e) => { const r = cv.getBoundingClientRect(); return view[0] + ((e.clientX - r.left) / r.width) * (view[1] - view[0]); };
  cv.addEventListener("pointerdown", (e) => {
    if (!buf) return;
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, toX = (t) => ((t - view[0]) / (view[1] - view[0])) * r.width;
    const ds = Math.abs(px - toX(sel[0])), de = Math.abs(px - toX(sel[1])), tol = e.pointerType === "mouse" ? 10 : 22;
    if (Math.min(ds, de) <= tol) drag = ds <= de ? 0 : 1;
    else { const t = tAt(e); sel = [t, t]; drag = 1; drag = { anchor: t }; }
    try { cv.setPointerCapture(e.pointerId); } catch {}; e.preventDefault();
  });
  cv.addEventListener("pointermove", (e) => {
    if (drag == null) { if (buf) { const r = cv.getBoundingClientRect(), px = e.clientX - r.left, toX = (t) => ((t - view[0]) / (view[1] - view[0])) * r.width; cv.style.cursor = Math.min(Math.abs(px - toX(sel[0])), Math.abs(px - toX(sel[1]))) <= 10 ? "ew-resize" : "crosshair"; } return; }
    const t = Math.max(0, Math.min(dur(), tAt(e)));
    if (typeof drag === "object") sel = [Math.min(drag.anchor, t), Math.max(drag.anchor, t)];
    else { sel[drag] = t; if (sel[0] > sel[1]) { sel.reverse(); drag = 1 - drag; } }
    update();
  });
  const endDrag = () => { if (drag && typeof drag === "object" && sel[1] - sel[0] < 0.01) sel = [0, dur()]; drag = null; update(); };
  cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener("keydown", (e) => {
    if (!buf) return;
    const step = e.shiftKey ? 1 : 0.1;
    if (e.key === "ArrowLeft") { sel[e.altKey ? 1 : 0] -= step; update(); e.preventDefault(); }
    if (e.key === "ArrowRight") { sel[e.altKey ? 1 : 0] += step; update(); e.preventDefault(); }
    if (e.key === " ") { e.preventDefault(); playing() ? stop() : play(); }
  });
  sIn.oninput = () => { const v = parseFloat(sIn.value); if (Number.isFinite(v)) { sel[0] = v; update(); } };
  eIn.oninput = () => { const v = parseFloat(eIn.value); if (Number.isFinite(v)) { sel[1] = v; update(); } };
  const zoom = (f) => {
    if (!buf) return;
    const span = Math.max(0.05, Math.min(dur(), (view[1] - view[0]) * f));
    const c = f < 1 ? (sel[0] + sel[1]) / 2 : (view[0] + view[1]) / 2;
    let a = c - span / 2; a = Math.max(0, Math.min(dur() - span, a));
    view = [a, a + span]; update();
  };
  ctx.on(window, "resize", debounce(() => { pksKey = ""; draw(); }, 150));
  const processed = () => processAudio(chs, buf.sampleRate, { start: sel[0], end: sel[1], fadeIn: o.fadeIn, fadeOut: o.fadeOut, gain: o.gain, normalize: o.normalize, mono: o.mono });
  const stop = () => { if (src) { try { src.onended = null; src.stop(); } catch {} src = null; } playBtn.replaceChildren(ic("play"), "Play selection"); draw(); };
  const play = () => {
    if (!buf) return;
    stop();
    const c = audio(), p = processed();
    if (!c) return toast("This browser can't play audio.");
    if (!p[0].length) return toast("The selection is empty.");
    const b = c.createBuffer(p.length, p[0].length, buf.sampleRate);
    p.forEach((d, i) => b.getChannelData(i).set(d));
    src = c.createBufferSource(); src.buffer = b; src.connect(c.destination);
    src.onended = () => { src = null; playBtn.replaceChildren(ic("play"), "Play selection"); draw(); };
    playStart = c.currentTime; playFrom = sel[0]; playTo = sel[1];
    src.start();
    playBtn.replaceChildren(ic("stop"), "Stop");
  };
  ctx.raf(() => { if (playing()) draw(); });
  const playBtn = btn("play", "Play selection", () => (playing() ? stop() : play()), "primary");
  let cancelEnc = null;
  const exportIt = async () => {
    if (!buf) return;
    exportBtn.disabled = true; err.show("");
    try {
      let p = processed();
      if (!p[0].length) throw new Error("The selection is empty.");
      const rate = o.rate || buf.sampleRate;
      prog.textContent = "Processing…";
      p = await resample(p, buf.sampleRate, rate);
      const base = baseName(file.name) + "-trimmed";
      if (o.fmt.startsWith("wav")) {
        const bits = { wav8: 8, wav16: 16, wav24: 24, wav32: 32 }[o.fmt];
        const wav = encodeWAV(p, rate, { bits });
        downloadBlob(new Blob([wav], { type: "audio/wav" }), base + ".wav");
        prog.textContent = `Saved ${base}.wav (${fmt.bytes(wav.length)}).`;
      } else {
        const mime = bestAudioMime();
        const c = audio(), b = c.createBuffer(p.length, p[0].length, rate);
        p.forEach((d, i) => b.getChannelData(i).set(d));
        const dest = c.createMediaStreamDestination(), s = c.createBufferSource();
        s.buffer = b; s.connect(dest);
        const chunks = [], rec = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: 128000 });
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        const doneP = new Promise((res) => { rec.onstop = res; });
        rec.start(); s.start();
        const t0 = Date.now(), total = b.duration;
        const tick = setInterval(() => { prog.textContent = `Encoding in real time… ${fmtSec((Date.now() - t0) / 1000, false)} of ${fmtSec(total, false)}`; }, 250);
        let cancelled = false;
        cancelEnc = () => { cancelled = true; try { s.stop(); } catch {} };
        s.onended = () => { if (rec.state !== "inactive") rec.stop(); };
        await doneP; clearInterval(tick); cancelEnc = null;
        if (cancelled) { prog.textContent = "Cancelled."; return; }
        const ext = /ogg/.test(mime) ? "ogg" : /mp4/.test(mime) ? "m4a" : "webm";
        const blob = new Blob(chunks, { type: mime.split(";")[0] });
        downloadBlob(blob, `${base}.${ext}`);
        prog.textContent = `Saved ${base}.${ext} (${fmt.bytes(blob.size)}).`;
      }
      haptic("success");
    } catch (e) { err.show("Couldn't export: " + e.message); prog.textContent = ""; }
    finally { exportBtn.disabled = false; }
  };
  const exportBtn = btn("download", "Export", exportIt, "primary");
  ctx.cleanup(() => { stop(); if (cancelEnc) cancelEnc(); });
  const mime = bestAudioMime();
  const fmts = [["wav16", "WAV 16-bit (standard)"], ["wav24", "WAV 24-bit"], ["wav32", "WAV 32-bit float"], ["wav8", "WAV 8-bit (small, low quality)"], ...(mime ? [["comp", `${/ogg/.test(mime) ? "Ogg" : /mp4/.test(mime) ? "M4A/AAC" : "WebM"} Opus (small; encodes in real time)`]] : [])];
  if (!fmts.some(([v]) => v === o.fmt)) o.fmt = "wav16";
  const fadeIn = num({ value: String(o.fadeIn), "aria-label": "Fade in seconds" }), fadeOut = num({ value: String(o.fadeOut), "aria-label": "Fade out seconds" });
  fadeIn.oninput = () => { o.fadeIn = Math.max(0, parseFloat(fadeIn.value) || 0); save(); update(); };
  fadeOut.oninput = () => { o.fadeOut = Math.max(0, parseFloat(fadeOut.value) || 0); save(); update(); };
  const gainL = h("span", `Volume: ${o.gain > 0 ? "+" : ""}${o.gain} dB`);
  editor.append(
    h("div.hwx-wavewrap", cv),
    h("div.row.wrap", playBtn, btn("add", "Zoom in", () => zoom(0.5), "ghost sm"), btn("remove", "Zoom out", () => zoom(2), "ghost sm"), btn("sort", "Show all", () => { view = [0, dur()]; update(); }, "ghost sm"), btn("check", "Select all", () => { sel = [0, dur()]; update(); }, "ghost sm")),
    h("div.grid2", field("Start (s)", sIn), field("End (s)", eIn)),
    out,
    card(h("h3", "Adjust"),
      h("div.grid2", field("Fade in (s)", fadeIn), field("Fade out (s)", fadeOut)),
      h("label.field", gainL, range(-20, 20, 0.5, o.gain, (v) => { o.gain = v; gainL.textContent = `Volume: ${v > 0 ? "+" : ""}${v} dB`; save(); }, "Volume")),
      h("div.row.wrap", toggle("Normalise (as loud as possible without clipping)", o.normalize, (v) => { o.normalize = v; save(); }), toggle("Mono", o.mono, (v) => { o.mono = v; save(); update(); }))),
    card(h("h3", "Export"),
      h("div.grid2",
        field("Format", select(fmts, o.fmt, (v) => { o.fmt = v; save(); update(); })),
        field("Sample rate", select([[0, "Keep original"], [8000, "8000 Hz (phone)"], [16000, "16000 Hz (speech)"], [22050, "22050 Hz"], [32000, "32000 Hz"], [44100, "44100 Hz (CD)"], [48000, "48000 Hz (video)"]], o.rate, (v) => { o.rate = Number(v); save(); update(); }))),
      h("div.row.wrap", exportBtn, btn("stop", "Cancel", () => cancelEnc && cancelEnc(), "ghost sm")), prog));
  return h("div.stack", dropZone({ accept: "audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm", multiple: false, onFiles: load, label: "Open an audio file", hint: "MP3, WAV, M4A, OGG, FLAC, WebM… (or a video's soundtrack)" }),
    info, err, editor,
    h("p.small.muted", "Drag the round handles (or drag across the waveform) to choose the part to keep. Arrow keys nudge the start (Alt+arrows: the end). Everything is processed on this device."));
}

/* ============================================================= voice recorder */
export function recorder(ctx) {
  if (!hasMedia() || typeof MediaRecorder === "undefined") return h("div.stack.narrow", card(h("h3", "This browser can't record audio"), h("p", "Recording needs microphone access and MediaRecorder, available in all current major browsers over https.")));
  let stream = null, rec = null, meter = null, chunks = [], t0 = 0, acc = 0, n = 0;
  const items = [];
  const micSel = h("select.input", { "aria-label": "Microphone" });
  const clock = h("div.digits.hwx-rclock", "0:00.0"), bar = meterEl(), err = errorBox(), list = h("div.stack");
  const mime = bestAudioMime();
  const elapsed = () => acc + (t0 ? Date.now() - t0 : 0);
  const fillMics = async () => {
    try {
      const ds = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
      const cur = stream?.getAudioTracks()[0]?.getSettings?.().deviceId || micSel.value || ctx.pref("mic", "");
      micSel.replaceChildren(...(ds.length ? ds.map((d, i) => h("option", { value: d.deviceId, selected: d.deviceId === cur }, d.label || `Microphone ${i + 1}`)) : [h("option", { value: "" }, "Default microphone")]));
    } catch {}
  };
  micSel.onchange = () => ctx.setPref("mic", micSel.value);
  const release = () => { meter && meter.stop(); meter = null; stopStream(stream); stream = null; };
  const start = async () => {
    err.show("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: micSel.value ? { deviceId: { exact: micSel.value } } : true });
    } catch (e) { err.show(mediaErr(e, "Microphone")); return; }
    fillMics();
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
    catch { try { rec = new MediaRecorder(stream); } catch { rec = null; release(); err.show("This browser couldn't start recording."); return; } }
    meter = levelMeter(stream, bar);
    chunks = []; acc = 0; t0 = Date.now();
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const type = rec.mimeType || mime || "audio/webm";
      const blob = new Blob(chunks, { type: type.split(";")[0] });
      const it = { id: uid(), name: `Recording ${++n}`, blob, url: URL.createObjectURL(blob), dur: elapsed() / 1000, at: new Date(), saved: false };
      t0 = 0; items.unshift(it); release(); render(); setUI("idle"); haptic("success");
    };
    try { rec.start(1000); } catch { rec.onstop = null; rec = null; release(); t0 = 0; err.show("This browser couldn't start recording."); return; }
    setUI("rec");
  };
  const pause = () => {
    if (!rec) return;
    if (rec.state === "recording") { rec.pause(); acc += Date.now() - t0; t0 = 0; setUI("paused"); }
    else if (rec.state === "paused") { rec.resume(); t0 = Date.now(); setUI("rec"); }
  };
  const stop = () => { if (rec && rec.state !== "inactive") { if (t0) { acc += Date.now() - t0; t0 = Date.now(); } rec.stop(); } };
  const recBtn = btn("record", "Record", start, "primary lg-btn rec");
  const pauseBtn = btn("pause", "Pause", pause, "ghost");
  const stopBtn = btn("stop", "Stop & keep", stop, "ghost");
  const setUI = (s) => {
    recBtn.hidden = s !== "idle"; pauseBtn.hidden = stopBtn.hidden = s === "idle";
    pauseBtn.replaceChildren(ic(s === "paused" ? "record" : "pause"), s === "paused" ? "Resume" : "Pause");
    micSel.disabled = s !== "idle";
    clock.dataset.state = s;
    if (s === "idle") clock.textContent = "0:00.0";
  };
  ctx.every(100, () => { if (rec && rec.state !== "inactive") clock.textContent = fmtSec(elapsed() / 1000); });
  const toWav = async (it) => {
    try {
      const b = await decodeFile(it.blob);
      const wav = encodeWAV(channelsOf(b), b.sampleRate, { bits: 16 });
      downloadBlob(new Blob([wav], { type: "audio/wav" }), it.name.replace(/[\\/:*?"<>|]+/g, "_") + ".wav");
      it.saved = true; render();
    } catch (e) { toast("Couldn't convert to WAV: " + e.message); }
  };
  const ext = (t) => (/ogg/.test(t) ? "ogg" : /mp4|aac/.test(t) ? "m4a" : /wav/.test(t) ? "wav" : "webm");
  const render = () => {
    list.replaceChildren(...(items.length ? [h("h3", "Recordings"), ...items.map((it) => card(
      h("div.row", h("div.grow", h("div.hwx-rname", it.name), h("div.small.muted", `${fmtSec(it.dur)} · ${fmt.bytes(it.blob.size)} · ${it.at.toLocaleTimeString()}${it.saved ? " · downloaded" : ""}`)),
        icoBtn(P_EDIT, "Rename", async () => { const v = await promptDialog("Rename recording", { value: it.name, label: "Name" }); if (v && v.trim()) { it.name = v.trim().slice(0, 100); render(); } }),
        icoBtn(P_X, "Delete", async () => { if (it.saved || (await confirmDialog(`Delete "${it.name}"?`, "It hasn't been downloaded, so it will be lost.", "Delete", true))) { URL.revokeObjectURL(it.url); items.splice(items.indexOf(it), 1); render(); } })),
      h("audio.hwx-play", { controls: true, src: it.url, preload: "metadata" }),
      h("div.row.wrap",
        btn("download", `Download .${ext(it.blob.type)}`, () => { downloadBlob(it.blob, it.name.replace(/[\\/:*?"<>|]+/g, "_") + "." + ext(it.blob.type)); it.saved = true; render(); }, "ghost sm"),
        btn("download", "Download WAV", () => toWav(it), "ghost sm"))))] : []));
  };
  ctx.on(window, "beforeunload", (e) => { if (items.some((x) => !x.saved) || (rec && rec.state !== "inactive")) { e.preventDefault(); e.returnValue = ""; } });
  ctx.cleanup(() => { if (rec && rec.state !== "inactive") { rec.onstop = null; try { rec.stop(); } catch {} } release(); items.forEach((it) => URL.revokeObjectURL(it.url)); });
  fillMics(); setUI("idle");
  return h("div.stack.narrow",
    field("Microphone", micSel),
    h("div.hwx-rec", clock, bar, h("div.row.wrap.hwx-rbtns", recBtn, pauseBtn, stopBtn)),
    err,
    h("p.warn-text.small", "Recordings are kept only while this tool is open. Download the ones you want to keep: they're gone when you leave or reload."),
    list,
    h("p.small.muted", `Records as ${mime ? mime.split(";")[0].replace("audio/", "").toUpperCase() : "the browser's default format"}; Download WAV converts on this device. Nothing is uploaded.`));
}
