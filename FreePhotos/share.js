// Sharing, downloading and exporting. Location and camera details are removed
// before anything leaves the app unless the user chooses otherwise. Nothing
// is ever uploaded: sharing hands files to the system share sheet; downloads
// save to this device.
import { h, toast, dialog, downloadBlob, sendToMessenger, fmt } from "../core/core.js";
import { store, prefs } from "./store.js";
import { getEdit, getFile, addGenerated } from "./library.js";
import { exportItem, originalForSharing, FORMATS, canEncode, extFor, baseName, loadBitmap } from "./render.js";
import { normalizeRecipe, rotatedSize, resizeTo, croppedSize } from "./recipe.js";
import { chipRow, slider } from "./ui.js";
import { albumHtml } from "./organize.js";
import { messengerAllowed } from "./safety.js";

const META_OPTS = [["strip", "Remove all (safest)"], ["nogps", "Keep camera info, remove location"], ["keep", "Keep everything"]];

// File ready to leave the app: the edited version if there is one, else the original.
async function fileFor(item, { metadata = prefs.metadata } = {}) {
  const r = getEdit(item.id);
  if (r && item.kind === "image") {
    const type = item.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await exportItem(item, r, { format: type, quality: 92, metadata });
    return new File([blob], baseName(item.name) + "-edited." + extFor(type), { type: blob.type });
  }
  const blob = await originalForSharing(item, metadata);
  if (!blob) return null;
  const sameType = blob.type === item.type || !blob.type;
  const name = sameType ? item.name : baseName(item.name) + "." + extFor(blob.type);
  return new File([blob], name, { type: blob.type || item.type });
}

// Files for a list of items; items whose info can't be removed are left out (and counted).
async function filesFor(items, opts) {
  const list = []; let left = 0;
  for (const it of items) { try { const f = await fileFor(it, opts); if (f) list.push(f); } catch { left++; } }
  if (left) toast(`${left} file${left === 1 ? "" : "s"} left out: the location and camera info couldn't be removed in this browser.`, { ms: 6000 });
  return list;
}

export async function shareItems(items) {
  if (!items.length) return;
  const t = toast(items.length > 1 ? `Preparing ${items.length} files…` : "Preparing…", { ms: 60000 });
  let list = [];
  // The "…and when sharing" setting (Settings → FreePhotos), "Remove all" unless changed.
  const metadata = prefs.shareMetadata;
  try {
    list = await filesFor(items, { metadata: prefs.shareMetadata });
  } finally { t.remove(); }
  if (!list.length) { toast("The files aren't available on this device."); return; }
  if (metadata === "keep" && items.some((i) => i.gps)) toast("Sharing with location included (Settings → FreePhotos → when sharing).", { ms: 5000 });
  if (navigator.canShare && navigator.canShare({ files: list })) {
    try { await navigator.share({ files: list, title: list.length === 1 ? list[0].name : `${list.length} photos` }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const ok = await dialog({ title: "Share", body: "This browser can't hand photos to other apps directly. Save them to this device instead, then send them from there.", actions: [{ label: "Cancel", value: false }, { label: list.length > 1 ? `Save ${list.length} files` : "Save file", primary: true, value: true }] });
  if (ok) await saveFiles(list);
}

async function saveFiles(list) {
  for (let i = 0; i < list.length; i++) {
    downloadBlob(list[i], list[i].name);
    if (list.length > 1) await new Promise((r) => setTimeout(r, 350)); // browsers throttle bursts of downloads
  }
  if (list.length > 3) toast(`Saved ${list.length} files. If some are missing, allow multiple downloads for this site.`, { ms: 6000 });
}

export async function downloadItems(items, { original = false } = {}) {
  const list = [];
  const t = items.length > 1 ? toast(`Preparing ${items.length} files…`, { ms: 60000 }) : null;
  try {
    for (const it of items) {
      if (original) { const f = await getFile(it, { ask: true }); if (f) list.push(new File([f], it.name, { type: f.type })); }
      else { try { const f = await fileFor(it); if (f) list.push(f); } catch (e) { toast(e.message, { ms: 6000 }); } }
    }
  } finally { t && t.remove(); }
  if (!list.length) { toast("The files aren't available on this device."); return; }
  await saveFiles(list);
}

export async function messengerItem(item) {
  if (!messengerAllowed(item)) { toast("Hidden and vault photos stay in FreePhotos."); return; }
  // FreeMessenger links carry text only: save the photo, then open a chat ready to attach it.
  let f = null;
  try { f = await fileFor(item, { metadata: prefs.shareMetadata }); } catch (e) { toast(e.message, { ms: 6000 }); return; }
  if (f) downloadBlob(f, f.name);
  // The link carries text only and no file name (it's a URL: it can end up in history and server logs).
  sendToMessenger({ text: "A photo (saved on my device, attaching it here)" });
  toast("Photo saved. Attach it in FreeMessenger.", { ms: 6000 });
}

export async function shareBlob(blob, name, title = name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return true; } catch (e) { if (e.name === "AbortError") return false; }
  }
  downloadBlob(file, name);
  toast("Saved to this device.");
  return true;
}

// Output bar used by the editor export and the Create tools.
export function outputActions({ getBlob, name, taken, copyOf, title }) {
  const run = async (what) => {
    const t = toast("Rendering…", { ms: 60000 });
    let blob;
    try { blob = await getBlob(); } catch (e) { t.remove(); toast(e.message || "Couldn't create the image."); return; }
    t.remove();
    if (!blob) return;
    const file = name() + (blob.type === "image/gif" ? ".gif" : blob.type === "video/webm" ? ".webm" : "." + extFor(blob.type));
    if (what === "download") { downloadBlob(blob, file); toast(`Saved ${file} (${fmt.bytes(blob.size)}).`); }
    else if (what === "share") shareBlob(blob, file, title);
    else if (what === "library") { await addGenerated(blob, file, { taken, copyOf }); toast("Saved to your library."); }
  };
  return h("div.row.wrap.out-actions",
    h("button.btn.primary", { type: "button", onclick: () => run("download") }, "Download"),
    h("button.btn", { type: "button", onclick: () => run("library") }, "Save to library"),
    h("button.btn.ghost", { type: "button", onclick: () => run("share") }, "Share"));
}

/* ----------------------------------------------------------- export dialog */

export async function exportDialog(item, recipe, { action = "download" } = {}) {
  const r = normalizeRecipe(recipe || getEdit(item.id) || {});
  let src;
  try { src = await loadBitmap(item); } catch (e) { toast(e.message); return; }
  const full = croppedSize(src.width, src.height, r);
  const formats = [];
  for (const f of FORMATS) if (await canEncode(f.type)) formats.push(f);
  let format = formats.some((f) => f.type === prefs.exportFormat) ? prefs.exportFormat : "image/jpeg";
  let quality = prefs.exportQuality, metadata = action === "share" ? (store.get("shareMetadata", "strip")) : prefs.metadata;
  let resize = { mode: "original" };
  const sizeInfo = h("span.muted.small");
  const updSize = () => { const s = resizeTo(full.w, full.h, resize); sizeInfo.textContent = `${s.w} × ${s.h} px · ${((s.w * s.h) / 1e6).toFixed(1)} MP`; };
  const q = slider({ label: "Quality", min: 40, max: 100, value: quality, format: (v) => v + "%", reset: 90, onInput: (v) => { quality = v; } });
  const qWrap = h("div", q);
  const showQ = () => { qWrap.hidden = !(FORMATS.find((f) => f.type === format) || {}).lossy; };
  const longIn = h("input.input", { type: "number", min: "16", max: "16384", value: "2048", "aria-label": "Long edge in pixels", oninput: () => { resize = { mode: "long", long: +longIn.value }; updSize(); } });
  const wIn = h("input.input", { type: "number", min: "1", placeholder: String(full.w), "aria-label": "Width", oninput: () => { resize = { mode: "exact", w: +wIn.value || 0, h: 0 }; hIn.value = wIn.value ? Math.round(full.h * wIn.value / full.w) : ""; updSize(); } });
  const hIn = h("input.input", { type: "number", min: "1", placeholder: String(full.h), "aria-label": "Height", oninput: () => { resize = { mode: "exact", h: +hIn.value || 0, w: 0 }; wIn.value = hIn.value ? Math.round(full.w * hIn.value / full.h) : ""; updSize(); } });
  const custom = h("div.row", wIn, h("span", "×"), hIn);
  custom.hidden = true;
  const longRow = h("div.row", longIn, h("span.muted.small", "px long edge"));
  longRow.hidden = true;
  const sizes = chipRow([["original", "Original"], ["4096", "4K"], ["2048", "2048"], ["1080", "1080"], ["720", "720"], ["long", "Long edge…"], ["exact", "Exact…"]], "original", (v) => {
    custom.hidden = v !== "exact"; longRow.hidden = v !== "long";
    resize = v === "original" ? { mode: "original" } : v === "exact" ? { mode: "exact", w: +wIn.value || full.w } : v === "long" ? { mode: "long", long: +longIn.value } : { mode: "long", long: +v };
    updSize();
  }, "wrap");
  const fmtRow = chipRow(formats.map((f) => [f.type, f.label]), format, (v) => { format = v; showQ(); showT(); });
  // Output sharpening for the final size, and an optional file-size limit (lossy formats).
  let outSharpen = store.get("outSharpen", "off"), target = store.get("exportTarget", 0);
  const sharpRow = chipRow([["off", "Off"], ["low", "Low"], ["std", "Standard"], ["high", "High"]], outSharpen, (v) => { outSharpen = v; });
  const tIn = h("input.input", { type: "number", min: "20", max: "50000", step: "10", value: String(target > 0 && ![200, 500, 1000, 2000, 5000].includes(target) ? target : 300), "aria-label": "Maximum file size in KB", oninput: () => { target = Math.max(20, +tIn.value || 0); } });
  const tCustom = h("div.row", tIn, h("span.muted.small", "KB at most"));
  tCustom.hidden = !(target > 0 && ![200, 500, 1000, 2000, 5000].includes(target));
  const tRow = chipRow([["0", "No limit"], ["200", "200 KB"], ["500", "500 KB"], ["1000", "1 MB"], ["2000", "2 MB"], ["5000", "5 MB"], ["custom", "Other…"]], tCustom.hidden ? String(target) : "custom", (v) => { tCustom.hidden = v !== "custom"; target = v === "custom" ? Math.max(20, +tIn.value || 300) : +v; });
  const tWrap = h("label.field", h("span", "File size"), tRow, tCustom, h("span.small.muted", "Picks the best quality that still fits, for sites and forms with an upload limit."));
  const showT = () => { tWrap.hidden = !(FORMATS.find((f) => f.type === format) || {}).lossy; };
  showT();
  const metaSel = h("select.input", { onchange: () => { metadata = metaSel.value; } }, META_OPTS.map(([v, l]) => h("option", { value: v, selected: v === metadata }, l)));
  showQ(); updSize();
  const body = h("div.stack",
    h("label.field", h("span", "Format"), fmtRow),
    qWrap,
    h("label.field", h("span", "Size"), sizes, longRow, custom, sizeInfo),
    tWrap,
    h("label.field", h("span", "Output sharpening"), sharpRow, h("span.small.muted", "A little crispness back after making the photo smaller.")),
    h("label.field", h("span", "Location & camera details"), metaSel),
    item.gps ? h("p.small.muted", "This photo has a location. \"Remove all\" keeps where it was taken private.") : null,
    h("p.small.muted", "Your original stays untouched. The new file is made on this device."));
  const how = await dialog({ title: "Export", body, actions: [{ label: "Cancel", value: null }, { label: "Save as copy in library", value: "library" }, { label: action === "share" ? "Share" : "Download", primary: true, value: action }] });
  if (!how) return;
  store.set("exportFormat", format); store.set("exportQuality", quality); store.set("outSharpen", outSharpen); store.set("exportTarget", target);
  if (how === "share") store.set("shareMetadata", metadata); else store.set("metadata", metadata);
  const t = toast("Exporting…", { ms: 120000 });
  try {
    let note = "";
    const lossy = (FORMATS.find((f) => f.type === format) || {}).lossy;
    const blob = await exportItem(item, r, { format, quality, resize, metadata, outSharpen,
      targetBytes: lossy && target > 0 ? target * 1000 : 0,
      onTarget: (g) => { note = g.fits ? ` at quality ${g.quality}` : `: even at the lowest quality it's bigger than ${fmt.bytes(target * 1000)}, try a smaller size`; },
      onLimit: (w, h2) => toast(`This device can't make an image that big: exporting at ${w} × ${h2}.`, { ms: 4000 }) });
    const name = baseName(item.name) + "-edited." + extFor(blob.type);
    if (how === "library") { await addGenerated(blob, name, { taken: item.taken, copyOf: item.id }); toast("Saved a copy in your library."); }
    else if (how === "share") await shareBlob(blob, name);
    else { downloadBlob(blob, name); toast(`Saved ${name} (${fmt.bytes(blob.size)})${note}.`, { ms: note ? 5000 : 3000 }); }
  } catch (e) { toast(e.message || "Export failed."); }
  finally { t.remove(); }
}
void rotatedSize;

/* ------------------------------------------------------- album as a file */

// One self-contained .html file with the photos inside (re-encoded JPEGs, so
// no location or camera data), a grid and a lightbox. Works offline; nothing
// is uploaded - the file is saved here or handed to the share sheet.
export async function shareAlbumHtml(items, title = "Photos", { maxSide = 1600, quality = 0.85 } = {}) {
  const imgs = items.filter((i) => i.kind === "image" && !i.missing).slice(0, 300);
  if (!imgs.length) { toast("Choose some photos first."); return; }
  const t = toast(`Packing 0 of ${imgs.length}…`, { ms: 600000 });
  const span = t.querySelector("span");
  const photos = [];
  try {
    for (const it of imgs) {
      try {
        const bmp = await loadBitmap(it, { maxSide: Math.max(maxSide, 1600) });
        const { render } = await import("./render.js");
        const r = getEdit(it.id);
        const src = r ? render(bmp, r, { maxSide }) : bmp;
        const k = Math.min(1, maxSide / Math.max(src.width, src.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
        photos.push({ src: c.toDataURL("image/jpeg", quality), w: c.width, h: c.height, caption: it.caption || "" });
      } catch {}
      if (span) span.textContent = `Packing ${photos.length} of ${imgs.length}…`;
    }
  } finally { t.remove(); }
  if (!photos.length) { toast("Couldn't read those photos."); return; }
  const html = albumHtml(title, photos, { note: new Date().toLocaleDateString() });
  const blob = new Blob([html], { type: "text/html" });
  const name = (title.replace(/[\/:*?"<>|]+/g, "_").trim() || "album") + ".html";
  const choice = await dialog({ title: "Album file ready", body: h("p", `${photos.length} photos in one ${fmt.bytes(blob.size)} file. Anyone can open it in a browser, even offline. Location and camera details are not included.`), actions: [{ label: "Cancel", value: null }, { label: "Share", value: "share" }, { label: "Download", primary: true, value: "download" }] });
  if (choice === "share") return shareBlob(blob, name, title);
  if (choice === "download") { downloadBlob(blob, name); toast(`Saved ${name}.`); }
  return blob;
}

// Several photos to FreeMessenger: save them here, then open a chat ready to attach them.
export async function messengerItems(items) {
  if (items.some((it) => !messengerAllowed(it))) { toast("Hidden and vault photos stay in FreePhotos."); return; }
  if (items.length === 1) return messengerItem(items[0]);
  const list = [];
  for (const it of items.slice(0, 30)) { try { const f = await fileFor(it, { metadata: prefs.shareMetadata }); if (f) list.push(f); } catch {} }
  if (!list.length) { toast("The files aren't available on this device."); return; }
  for (const f of list) downloadBlob(f, f.name);
  sendToMessenger({ text: `${list.length} photos (saved on my device, attaching them here)` });
  toast(`${list.length} photos saved. Attach them in FreeMessenger.`, { ms: 6000 });
}
