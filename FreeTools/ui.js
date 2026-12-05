// Shared UI pieces for FreeTools' tools: form controls, result rows, copy /
// share, file drop zones and alarm sounds. Built on core's h() and tokens.
import { h, icon, toast, sendToMessenger, downloadBlob, pickFiles, haptic, rangeFill, registerCommand } from "../core/core.js";
import { isPicking } from "../core/messenger.js";
import { formatNumber } from "./lib/expr.js";
import { sendResult, sendLabel } from "./cards.js";

export const ic = (n) => h("span.ic", { html: icon(n), "aria-hidden": "true" });
// `attrs` (optional) adds e.g. { "aria-label": "Download page 3" } for buttons whose text is short.
export function btn(iconName, label, onclick, cls = "", attrs = {}) {
  return h("button.btn" + (cls ? "." + cls.split(" ").filter(Boolean).join(".") : ""), { type: "button", onclick, ...attrs }, iconName ? ic(iconName) : null, label);
}
export function field(label, control, hint) {
  return h("label.field", h("span", label), control, hint ? h("small.muted", hint) : null);
}
export function input(attrs = {}) { return h("input.input", { type: "text", autocomplete: "off", spellcheck: "false", ...attrs }); }
export function num(attrs = {}) { return h("input.input.num", { type: "text", inputmode: "decimal", autocomplete: "off", ...attrs }); }
// (A textarea ignores a value *attribute*, so the value is set as a property.)
export function textarea(attrs = {}) {
  const { value, ...rest } = attrs;
  const t = h("textarea.input.ta", { spellcheck: "false", rows: 6, ...rest });
  if (value != null) t.value = String(value);
  return t;
}
export function select(options, value, onchange, attrs = {}) {
  const s = h("select.input", { ...attrs, onchange: () => onchange && onchange(s.value) },
    options.map((o) => (Array.isArray(o) ? h("option", { value: String(o[0]), selected: String(o[0]) === String(value) }, o[1]) :
      h("optgroup", { label: o.group }, o.items.map(([v, l]) => h("option", { value: String(v), selected: String(v) === String(value) }, l))))));
  return s;
}
// Segmented control (chips). .value reads/writes the selection.
export function seg(options, value, onchange, label = "") {
  const wrap = h("div.chips.seg", { role: "radiogroup", "aria-label": label });
  const set = (v, fire) => {
    value = v;
    for (const b of wrap.children) { const on = b.dataset.v === String(v); b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
    if (fire && onchange) onchange(v);
  };
  for (const [v, l] of options) wrap.append(h("button.chip", { type: "button", role: "radio", dataset: { v: String(v) }, onclick: () => { haptic("select"); set(v, true); } }, l));
  // A radio group is one Tab stop; the arrow keys (and Home / End) move and select.
  wrap.addEventListener("keydown", (e) => {
    const bs = [...wrap.children], i = bs.indexOf(document.activeElement);
    const j = i < 0 ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % bs.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + bs.length - 1) % bs.length : e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); bs[j].focus(); haptic("select"); set(bs[j].dataset.v, true);
  });
  set(value, false);
  Object.defineProperty(wrap, "value", { get: () => value, set: (v) => set(v, false) });
  return wrap;
}
export function toggle(label, checked, onchange, sub) {
  const i = h("input", { type: "checkbox", checked, onchange: () => onchange(i.checked) });
  const el = h("label.setting.toggle", h("div.grow", h("div", label), sub ? h("div.muted.small", sub) : null), h("span.switch", i, h("i")));
  el.input = i;
  return el;
}
export function range(min, max, step, value, oninput, label) {
  const r = h("input.range", { type: "range", min, max, step, value, "aria-label": label || "", oninput: () => { rangeFill(r); oninput(Number(r.value)); } });
  requestAnimationFrame(() => rangeFill(r));
  return r;
}

export async function copyText(text, msg = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(msg, { ms: 1500 }); haptic("success"); return true; }
  catch {
    const t = h("textarea", { style: "position:fixed;opacity:0" }, text);
    document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    t.remove();
    toast(ok ? msg : "Couldn't copy: select the text and copy it yourself.");
    return ok;
  }
}
export const copyBtn = (get, label = "Copy", cls = "ghost sm") => btn("check", label, () => { const t = typeof get === "function" ? get() : get; if (t != null && t !== "") copyText(String(t)); }, cls);
// Copy · Share · FreeMessenger for a text result.
export function shareRow(get, { title = "FreeTools" } = {}) {
  const text = () => String(typeof get === "function" ? get() : get || "");
  // "Send result" (cards.js): a result card for a short result, with the tool's
  // inputs when that tool allows share links; "Send to chat" in pick mode.
  const send = btn("chat", sendLabel(), (e) => sendResult(e.currentTarget, text()), (isPicking() ? "primary" : "ghost") + " sm", { "data-card": "result" });
  const row = h("div.row.wrap.share-row",
    copyBtn(text),
    navigator.share ? btn("share", "Share", async () => { try { await navigator.share({ title, text: text() }); } catch {} }, "ghost sm") : null,
    send);
  registerCommand({ id: "tools:card", icon: "chat", keywords: ["result", "message", "chat", "friend", "send", "share", "pick"],
    label: () => (isPicking() ? "Send this result to chat" : "Send this result in FreeMessenger"), when: () => row.isConnected && !!text(), run: () => sendResult(send, text()) });
  return row;
}
// A result line: label, big value, copy on click.
export function kv(label, value, { big = false, mono = false, copy = true } = {}) {
  const v = h("div.kv-v" + (big ? ".big" : "") + (mono ? ".mono" : ""), value);
  const row = h("div.kv", copy ? { role: "button", tabindex: "0", title: "Copy", onclick: () => copyText(v.textContent), onkeydown: (e) => { if (e.key === "Enter") copyText(v.textContent); } } : {}, h("div.kv-l", label), v);
  row.set = (x) => { v.textContent = x; };
  return row;
}
export const kvList = (rows) => h("div.kvs", rows);

// Numbers: locale grouping with up to `sig` significant digits.
export function fmtN(x, { sig = 10, min = 0, max } = {}) {
  // Not-a-number and infinite results never reach the screen as "NaN" / "∞".
  // Not-a-number and infinite results never reach the screen as "NaN" or "∞".
  if (typeof x !== "number" || !Number.isFinite(x)) return "—";
  if (Math.abs(x) >= 1e15 || (x !== 0 && Math.abs(x) < 1e-6)) return formatNumber(x, sig);
  const opts = max != null ? { minimumFractionDigits: min, maximumFractionDigits: max } : { maximumSignificantDigits: sig };
  return new Intl.NumberFormat(undefined, opts).format(x);
}
export const money = (x, cur) => {
  if (!Number.isFinite(x)) return "—";
  try { return new Intl.NumberFormat(undefined, cur ? { style: "currency", currency: cur } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x); }
  catch { return x.toFixed(2); }
};
// Parse a number typed the way people type them ("1,234.5", "1 234,5", "0.125", "12k"): see lib/numparse.js.
export { parseNum } from "./lib/numparse.js";

/* ------------------------------------------------------------------ files */
export async function readBytes(file) { return new Uint8Array(await file.arrayBuffer()); }
export function dropZone({ accept = "", multiple = true, onFiles, label = "Choose files", hint = "or drop them here" }) {
  const z = h("div.drop", { tabindex: "0", role: "button", "aria-label": label },
    ic("upload"), h("div", h("strong", label)), h("div.muted.small", hint));
  const pick = async () => { const f = await pickFiles({ accept, multiple }); if (f.length) onFiles(f); };
  z.addEventListener("click", pick);
  z.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
  z.addEventListener("dragover", (e) => { e.preventDefault(); z.classList.add("over"); });
  z.addEventListener("dragleave", () => z.classList.remove("over"));
  z.addEventListener("drop", (e) => { e.preventDefault(); z.classList.remove("over"); const f = [...(e.dataTransfer?.files || [])]; if (f.length) onFiles(multiple ? f : f.slice(0, 1)); });
  return z;
}
// Several downloads without a zip: one after another, with a short gap so browsers allow them.
export async function downloadAll(items) {
  for (let i = 0; i < items.length; i++) {
    downloadBlob(items[i].blob, items[i].name);
    if (i < items.length - 1) await new Promise((r) => setTimeout(r, 450));
  }
  if (items.length > 1) toast(`${items.length} files downloaded. If only one arrived, allow multiple downloads for this site.`, { ms: 6000 });
}
export const baseName = (n) => String(n).replace(/\.[^.]+$/, "");

/* ----------------------------------------------------------------- sounds */
let actx = null;
export function audio() {
  if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
  if (actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
export const SOUNDS = { chime: "Chime", beep: "Beeps", bell: "Bell", digital: "Digital", soft: "Soft" };
function playOnce(kind, vol = 0.6) {
  const c = audio();
  if (!c) return 1;
  const t0 = c.currentTime + 0.02;
  const g = c.createGain();
  g.gain.value = vol;
  g.connect(c.destination);
  const tone = (f, start, dur, type = "sine", v = 1) => {
    const o = c.createOscillator(), e = c.createGain();
    o.type = type; o.frequency.value = f;
    e.gain.setValueAtTime(0.0001, t0 + start);
    e.gain.exponentialRampToValueAtTime(v, t0 + start + 0.01);
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
    o.connect(e); e.connect(g); o.start(t0 + start); o.stop(t0 + start + dur + 0.05);
  };
  if (kind === "beep") { for (let i = 0; i < 4; i++) tone(1000, i * 0.18, 0.1, "square", 0.35); return 1.1; }
  if (kind === "digital") { for (let i = 0; i < 3; i++) { tone(2000, i * 0.25, 0.08, "square", 0.3); tone(2000, i * 0.25 + 0.1, 0.08, "square", 0.3); } return 1.2; }
  if (kind === "bell") { [523.25, 1046.5, 1568, 2093].forEach((f, i) => tone(f, 0, 2.2 - i * 0.4, "sine", 0.6 / (i + 1))); return 2.4; }
  if (kind === "soft") { tone(440, 0, 0.9, "sine", 0.4); tone(554.37, 0.35, 0.9, "sine", 0.35); return 1.6; }
  [659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.16, 0.9, "triangle", 0.5)); // chime
  return 1.4;
}
export function playSound(kind = "chime") { playOnce(kind); }
// Ring until stop() (or `maxSec`). Also vibrates where possible.
export function ring(kind = "chime", { maxSec = 60 } = {}) {
  let stopped = false, timer;
  const start = Date.now();
  const loop = () => {
    if (stopped || Date.now() - start > maxSec * 1000) return;
    const d = playOnce(kind);
    try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch {}
    timer = setTimeout(loop, (d + 0.6) * 1000);
  };
  loop();
  return () => { stopped = true; clearTimeout(timer); try { navigator.vibrate && navigator.vibrate(0); } catch {} };
}

// Big monospace digits for clocks and timers.
export const digits = (text = "") => h("div.digits", text);
export function emptyNote(text) { return h("p.muted.small.empty-note", text); }
export function errorBox() { const e = h("div.err", { role: "alert", hidden: true }); e.show = (msg) => { e.textContent = msg || ""; e.hidden = !msg; }; return e; }
export function card(...kids) { return h("section.card.tcard", ...kids); }
export function tabs(options, value, onchange) { return seg(options, value, onchange, "Mode"); }

/* ----------------------------------------------------------- images, etc. */
// Decode an image File/Blob (EXIF orientation applied where supported).
export async function loadImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error("Can't read this image")); img.src = URL.createObjectURL(file); });
  }
}
// Rejects with a readable message when the browser can't encode the canvas (too big, unsupported type).
export const canvasToBlob = (canvas, type = "image/png", q) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("This picture is too big, or this browser can't save that format."))), type, q));
// Browsers refuse canvases over 16384 px a side or about 268 M px: scale down to fit, keeping the shape.
export const MAX_SIDE = 16384, MAX_AREA = 16384 * 4096;
export function fitSize(w, hh) {
  w = Number.isFinite(w) && w > 0 ? w : 1; hh = Number.isFinite(hh) && hh > 0 ? hh : 1;
  const k = Math.min(1, MAX_SIDE / w, MAX_SIDE / hh, Math.sqrt(MAX_AREA / (w * hh)));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(hh * k)), scaled: k < 1 };
}
export function makeCanvas(w, hh) { const f = fitSize(w, hh); const c = document.createElement("canvas"); c.width = f.w; c.height = f.h; return c; }
// A small table: rows of cells (strings/nodes); first row is the header.
export function table(rows, { cls = "" } = {}) {
  const [head, ...body] = rows;
  return h("div.table-wrap", h("table.tbl" + (cls ? "." + cls : ""), head ? h("thead", h("tr", head.map((c) => h("th", c)))) : null, h("tbody", body.map((r) => h("tr", r.map((c) => h("td", c)))))));
}
// Disclaimer line for health/finance estimates.
export const disclaimer = (text) => h("p.small.muted.disclaimer", ic("info"), " ", text);

/* -------------------------------------------- printable documents (round 6) */
// A sandboxed preview of a generated HTML document (no scripts; its own CSP blocks network loads).
export function docFrame(label = "Preview") {
  const f = h("iframe.r6-doc", { title: label, sandbox: "allow-same-origin", tabindex: "0", loading: "lazy" });
  f.set = (html) => { f.srcdoc = html; };
  return f;
}
// Print a generated HTML document through a hidden sandboxed frame, so only the document prints.
export function printHTML(html) {
  const f = h("iframe", { title: "Print", sandbox: "allow-modals allow-same-origin", "aria-hidden": "true", tabindex: "-1", style: "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0" });
  let done = false;
  const cleanup = () => { if (!done) { done = true; setTimeout(() => f.remove(), 1000); } };
  f.onload = () => {
    try { f.contentWindow.addEventListener("afterprint", cleanup); f.contentWindow.focus(); f.contentWindow.print(); }
    catch { toast("Printing isn't available here. Download the HTML and print it from there."); }
    setTimeout(cleanup, 120000);
  };
  f.srcdoc = html;
  document.body.append(f);
}
