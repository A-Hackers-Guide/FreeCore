// The photo library: importing (picker, drag-drop, folders, paste, file
// handlers, share target), thumbnails, favourites, albums (manual + smart),
// trash, search and linked folders. Everything happens on this device.
import { device, persistStorage, toast } from "../core/core.js";
import { db, files, emit, prefs, hashStr } from "./store.js";
import { fingerprint, legacyKey } from "./librarytools.js";
import { crc32 } from "./zip.js";
import { parseMeta, parseMoov, cameraName, sniff } from "./exif.js";
import { isRawName, rawImage } from "./raw.js";
import { parseSearchTokens, matchFilter, normLabel } from "./cullmath.js";
import { exifDateToMs, dateFromFilename, isScreenshotName, parseDateQuery, matchesDateQuery } from "./dates.js";
import { normalizeRecipe, isIdentity } from "./recipe.js";
import { analyzeImage, ANALYSIS_VERSION, isBlurry, colourScore, COLOURS } from "./analyze.js";
import { renderName, clampRating } from "./organize.js";
import { normalizeRules, filterByRules, orientationOf } from "./rules.js";
import { parseEventKey, eventTitle, daysSpanned } from "./events.js";
import { announceSaved } from "./tabsync.js";
import { safeObjectURL, revokeSafeURL } from "./safety.js";

export const lib = { items: new Map(), albums: new Map(), edits: new Map(), dirs: [], loaded: false, needsPermission: [] };

const IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|heic|heif|bmp|svg|tiff?|dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|orf|rw2|raf|pef|srw|3fr|erf|kdc|dcr|mrw|iiq|rwl|x3f)$/i;
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|ogv|3gp)$/i;
export const isMedia = (name, type = "") => /^(image|video)\//.test(type) || IMAGE_EXT.test(name) || VIDEO_EXT.test(name);
export const kindOf = (name, type = "") => (/^video\//.test(type) || VIDEO_EXT.test(name) ? "video" : "image");
const mimeFor = (name, type) => type || (/\.jpe?g$|\.jfif$/i.test(name) ? "image/jpeg" : /\.png$/i.test(name) ? "image/png" : /\.webp$/i.test(name) ? "image/webp" : /\.gif$/i.test(name) ? "image/gif" : /\.avif$/i.test(name) ? "image/avif" : /\.hei[cf]$/i.test(name) ? "image/heic" : /\.mov$/i.test(name) ? "video/quicktime" : /\.webm$/i.test(name) ? "video/webm" : /\.(mp4|m4v)$/i.test(name) ? "video/mp4" : /\.tiff?$/i.test(name) ? "image/tiff" : /\.dng$/i.test(name) ? "image/x-adobe-dng" : isRawName(name) ? "image/x-raw" : "");
export const THUMB = () => (device.lowEnd ? 220 : 420);

/* ------------------------------------------------------------------ load */

export async function loadLibrary() {
  const [items, albums, edits, dirs] = await Promise.all([db.all("items"), db.all("albums"), db.entries("edits"), files.all("dirs").catch(() => [])]);
  lib.items = new Map(items.map((i) => [i.id, i]));
  lib.albums = new Map(albums.map((a) => [a.id, a]));
  lib.edits = new Map(edits);
  lib.dirs = dirs;
  lib.loaded = true;
  purgeOldTrash();
  checkFolderPermissions();
  emit("library");
  scheduleAnalysis(4000);
}

// Hidden items (the locked "Hidden" album) stay out of the timeline, albums, search, memories and slideshows.
export const allItems = () => [...lib.items.values()].filter((i) => !i.trashed && !i.hidden);
export const hiddenItems = () => [...lib.items.values()].filter((i) => !i.trashed && i.hidden);
export const trashedItems = () => [...lib.items.values()].filter((i) => i.trashed).sort((a, b) => b.trashed - a.trashed);
export const byTaken = (list) => list.sort((a, b) => b.taken - a.taken);
export const getItem = (id) => lib.items.get(id);

async function saveItem(it) { lib.items.set(it.id, it); await db.put("items", it.id, it); }
async function saveItems(list) { for (const it of list) lib.items.set(it.id, it); await db.putMany("items", list.map((it) => [it.id, it])); }

/* --------------------------------------------------------------- import */

// Reads up to the first 256 KB for EXIF; videos: the moov box for date / GPS / duration.
async function readMeta(file, kind) {
  if (kind === "video") return readVideoMeta(file);
  try { return parseMeta(await file.slice(0, 262144).arrayBuffer()); } catch { return null; }
}
async function readVideoMeta(file) {
  try {
    let off = 0;
    for (let n = 0; n < 64 && off < file.size; n++) {
      const head = new Uint8Array(await file.slice(off, off + 16).arrayBuffer());
      if (head.length < 8) break;
      let size = ((head[0] << 24) >>> 0) + ((head[1] << 16) | (head[2] << 8) | head[3]);
      const type = String.fromCharCode(head[4], head[5], head[6], head[7]);
      if (size === 1) size = (((head[8] << 24) >>> 0) + ((head[9] << 16) | (head[10] << 8) | head[11])) * 4294967296 + (((head[12] << 24) >>> 0) + ((head[13] << 16) | (head[14] << 8) | head[15]));
      else if (size === 0) size = file.size - off;
      if (size < 8) break;
      if (type === "moov") {
        if (size > 32 * 1024 * 1024) break;
        const m = parseMoov(await file.slice(off, off + size).arrayBuffer());
        return { format: "video", width: 0, height: 0, gps: m.gps, date: "", created: m.created, duration: m.duration };
      }
      off += size;
    }
  } catch {}
  return null;
}

// RAW files (embedded preview or uncompressed DNG) and TIFFs the browser can't decode: raw.js.
async function decodeRaw(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const r = rawImage(bytes, { maxSide: 8000 });
  if (!r) return null;
  let src, o = r.orientation || 1;
  if (r.kind === "jpeg") {
    const own = parseMeta(r.jpeg.subarray(0, 131072)).orientation;
    if (own && own !== 1) o = 1; // the preview carries its own orientation: createImageBitmap applies it
    src = await createImageBitmap(new Blob([r.jpeg], { type: "image/jpeg" }), { imageOrientation: "from-image" });
  } else {
    src = canvasOf(r.width, r.height);
    src.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0);
  }
  if (o === 1) return typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap ? src : createImageBitmap(src);
  const sw = src.width, sh = src.height, swap = o >= 5;
  const c = canvasOf(swap ? sh : sw, swap ? sw : sh), x = c.getContext("2d");
  const T = { 2: [-1, 0, 0, 1, sw, 0], 3: [-1, 0, 0, -1, sw, sh], 4: [1, 0, 0, -1, 0, sh], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, sh, 0], 7: [0, -1, -1, 0, sh, sw], 8: [0, -1, 1, 0, 0, sw] }[o];
  x.setTransform(...T);
  x.drawImage(src, 0, 0);
  src.close && src.close();
  return createImageBitmap(c);
}
const rawLike = async (blob) => {
  if (isRawName(blob.name) || /tiff|raw|dng/.test(blob.type || "")) return true;
  try { const h = new Uint8Array(await blob.slice(0, 16).arrayBuffer()); return sniff(h) === "tiff" || String.fromCharCode(...h.subarray(0, 8)) === "FUJIFILM" || (h[0] === 0x49 && h[1] === 0x49 && (h[2] === 0x52 || h[2] === 0x55)); } catch { return false; }
};
async function decodeBitmap(blob) {
  if (isRawName(blob.name)) { try { const b = await decodeRaw(blob); if (b) return b; } catch (e) { console.warn("FreePhotos: RAW decode failed", e); } }
  try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
  catch {
    if (!isRawName(blob.name) && (await rawLike(blob))) { try { const b = await decodeRaw(blob); if (b) return b; } catch {} }
    // Some formats (HEIC on Safari, SVG) only decode through <img>.
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 800; c.height = img.naturalHeight || 600;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await createImageBitmap(c);
    } finally { URL.revokeObjectURL(url); }
  }
}
export { decodeBitmap };

function canvasOf(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
}
export async function canvasToBlob(c, type = "image/jpeg", quality = 0.85) {
  if (c.convertToBlob) {
    const b = await c.convertToBlob({ type, quality });
    if (b.type === type || type === "image/png") return b;
    return c.convertToBlob({ type: "image/jpeg", quality });
  }
  return new Promise((res) => c.toBlob((b) => res(b), type, quality));
}
let webpOK = null;
async function thumbType() {
  if (webpOK == null) { try { const b = await canvasToBlob(canvasOf(2, 2), "image/webp", 0.8); webpOK = b && b.type === "image/webp"; } catch { webpOK = false; } }
  return webpOK ? "image/webp" : "image/jpeg";
}

// Thumbnail from a bitmap / canvas: short edge THUMB px, long edge capped.
export async function thumbFrom(src, w, h) {
  const T = THUMB();
  const k = Math.min(1, T / Math.min(w, h), (T * 2.6) / Math.max(w, h));
  const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
  const c = canvasOf(tw, th);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, tw, th);
  return canvasToBlob(c, await thumbType(), 0.8);
}

function videoFrame(blob) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(blob);
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(t); v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); resolve(r); };
    const t = setTimeout(() => finish(null), 10000);
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.addEventListener("loadedmetadata", () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); }, { once: true });
    v.addEventListener("seeked", async () => {
      try {
        const w = v.videoWidth, h = v.videoHeight;
        if (!w) return finish({ duration: v.duration || 0 });
        finish({ thumb: await thumbFrom(v, w, h), w, h, duration: v.duration || 0 });
      } catch { finish(null); }
    }, { once: true });
    v.addEventListener("error", () => finish(null), { once: true });
    v.src = url;
  });
}

// Makes the thumbnail and learns the true (EXIF-rotated) size.
async function makeThumb(file, kind) {
  if (kind === "video") return videoFrame(file);
  try {
    const bmp = await decodeBitmap(file);
    const out = { w: bmp.width, h: bmp.height, thumb: await thumbFrom(bmp, bmp.width, bmp.height) };
    bmp.close && bmp.close();
    return out;
  } catch { return null; }
}

function itemId(file, path = "") { return "p" + hashStr([path || file.name, file.size, file.lastModified].join("|")); }

// files: File[]; opts: { handles: Map(file → FileSystemFileHandle), folder: dirId, paths: Map(file → path), taken, onProgress, quiet, name }
export async function importFiles(list, opts = {}) {
  const media = list.filter((f) => f && isMedia(f.name || "", f.type));
  if (!media.length) { if (!opts.quiet) toast(list.length ? "Those aren't photos or videos FreePhotos can show." : "Nothing to add."); return []; }
  persistStorage();
  const added = [];
  let dup = 0, failed = 0, i = 0;
  const progress = opts.quiet ? null : progressToast(media.length);
  // Duplicate skipping by content: the same photo from another folder, renamed or copied
  // twice is recognised by size + a checksum of its first and last 64 KB (librarytools.js).
  const dedupe = opts.skipDuplicates !== false && !opts.force && !opts.id && !opts.handles;
  let fpIndex = null, nameIndex = null;
  if (dedupe) {
    fpIndex = new Map(); nameIndex = new Map();
    for (const it of lib.items.values()) { if (it.missing) continue; if (it.fp) fpIndex.set(it.fp, it); nameIndex.set(legacyKey(it.name, it.size, it.lastModified), it); }
  }
  const work = async (file) => {
    const path = opts.paths ? opts.paths.get(file) || "" : "";
    const id = opts.id || itemId(file, path);
    let prev = lib.items.get(id);
    const handle = opts.handles ? opts.handles.get(file) : null;
    let fp = "";
    if (dedupe && !(prev && !prev.missing)) {
      try { fp = await fingerprint(file.size, async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer()), crc32); } catch { fp = ""; }
      const same = (fp && fpIndex.get(fp)) || nameIndex.get(legacyKey(file.name, file.size, file.lastModified));
      if (same && same.id !== id) prev = same;
      else if (fp) fpIndex.set(fp, { id, pending: true });
    }
    if (prev && prev.pending) { dup++; return; } // the same file twice in this batch
    if (prev && !prev.missing && !opts.force) {
      if (prev.trashed) { prev.trashed = 0; await saveItem(prev); added.push(prev); } else dup++;
      return;
    }
    try {
      const name = file.name || "photo";
      const kind = kindOf(name, file.type);
      const [meta, th] = await Promise.all([readMeta(file, kind), makeThumb(file, kind)]);
      const fromExif = meta ? exifDateToMs(meta.date) : 0;
      const fromName = dateFromFilename(name);
      const created = meta && meta.created ? meta.created : 0;
      let taken = opts.taken || fromExif || created || fromName || file.lastModified || Date.now();
      const takenSrc = opts.taken ? "copy" : fromExif ? "exif" : created ? "video" : fromName ? "name" : "file";
      let w = th && th.w ? th.w : meta ? meta.width : 0, hgt = th && th.h ? th.h : meta ? meta.height : 0;
      const it = Object.assign(prev || {}, {
        id, name, type: mimeFor(name, file.type), kind, size: file.size, lastModified: file.lastModified || 0,
        added: prev ? prev.added : Date.now(), taken, takenSrc, w, h: hgt,
        duration: th && th.duration ? Math.round(th.duration * 10) / 10 : meta && meta.duration ? Math.round(meta.duration) : 0,
        exif: meta ? meta.exif : null, gps: meta ? meta.gps : null, camera: meta ? cameraName(meta.exif) : "",
        fav: prev ? !!prev.fav : false, tags: prev ? prev.tags || [] : [], trashed: 0,
        src: handle ? "fs" : "idb", folder: opts.folder || (prev && prev.folder) || null, path,
        screenshot: isScreenshotName(name) || (meta && meta.format === "png" && !meta.exif && w && hgt && isScreenSize(w, hgt)),
        thumb: !!(th && th.thumb), missing: false, broken: !th && kind === "image",
      });
      if (opts.copyOf) it.copyOf = opts.copyOf;
      if (fp) it.fp = fp;
      if (handle) await files.put("handles", id, handle);
      else await files.put("blobs", id, file);
      if (th && th.thumb) await files.put("thumbs", id, th.thumb);
      dropURL(id);
      await saveItem(it);
      added.push(it);
    } catch (e) { failed++; console.warn("FreePhotos: couldn't add a file", e && e.name); }
    finally { i++; progress && progress(i); opts.onProgress && opts.onProgress(i, media.length); }
  };
  // a few at a time: decoding is the slow part
  const queue = media.slice();
  const lanes = device.lowEnd ? 1 : 3;
  await Promise.all(Array.from({ length: Math.min(lanes, queue.length) }, async () => { while (queue.length) await work(queue.shift()); }));
  progress && progress.done();
  if (!opts.quiet) {
    const parts = [];
    if (added.length) parts.push(`Added ${added.length} ${added.length === 1 ? (added[0].kind === "video" ? "video" : "photo") : "items"}`);
    if (dup) parts.push(`${dup} already in your library`);
    if (failed) parts.push(`${failed} couldn't be read`);
    const unshown = added.filter((it) => it.broken);
    if (unshown.length) parts.push(unshown.some((it) => /\.(heic|heif)$/i.test(it.name)) ? `${unshown.length} HEIC photo${unshown.length === 1 ? "" : "s"} this browser can't show (kept, they'll open in a browser that can)` : `${unshown.length} this browser can't show`);
    if (parts.length) toast(parts.join(" · ") + ".");
  }
  if (opts.stats) Object.assign(opts.stats, { added: added.length, dup, failed, total: media.length });
  emit("library");
  if (added.length) scheduleAnalysis();
  return added;
}
const isScreenSize = (w, h) => {
  const [a, b] = w > h ? [w, h] : [h, w];
  const r = a / b;
  return (r > 1.7 && r < 2.4 && b >= 640) || [[1920, 1080], [2560, 1440], [1366, 768], [1440, 900], [2880, 1800], [3840, 2160]].some(([x, y]) => x === a && y === b);
};

function progressToast(total) {
  if (total < 4) return null;
  const el = toast(`Adding ${total} items…`, { ms: 600000 });
  const span = el.querySelector("span");
  const f = (n) => { if (span) span.textContent = `Adding photos… ${n} of ${total}`; };
  f.done = () => el.remove();
  return f;
}

// One generated image (collage, edit export, GIF...) saved as a new library item.
export async function addGenerated(blob, name, { taken, copyOf } = {}) {
  const file = new File([blob], name, { type: blob.type, lastModified: Date.now() });
  const [it] = await importFiles([file], { quiet: true, taken, copyOf, id: "g" + hashStr(name + Date.now() + Math.random()) });
  return it;
}

/* ---------------------------------------------------------------- files */

const urls = new Map();         // thumb object URLs
const fullUrls = new Map();     // original object URLs (small LRU)
function dropURL(id) {
  for (const k of [id, "e:" + id]) { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } }
  const f = fullUrls.get(id); if (f) { revokeSafeURL(f); fullUrls.delete(id); }
}
export { dropURL };

// Encrypted Hidden items (vault.js) are read through these hooks; null while the vault is locked.
const hooks = {};
export const setVaultHooks = (o) => Object.assign(hooks, o);
export const updateItems = (list) => saveItems(list);

export async function thumbURL(it) {
  if (it && it.enc) return hooks.thumb ? hooks.thumb(it) : null;
  const key = it.edited ? "e:" + it.id : it.id;
  if (urls.has(key)) return urls.get(key);
  let b = await files.get("thumbs", key).catch(() => null);
  if (!b && it.edited) b = await files.get("thumbs", it.id).catch(() => null);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(key, u);
  return u;
}

// The original file (Blob). Null when it can't be reached (folder not connected, restored backup...).
export async function getFile(it, { ask = false } = {}) {
  if (!it) return null;
  if (it.enc) return hooks.file ? hooks.file(it) : null;
  if (it.src === "fs") {
    const h = await files.get("handles", it.id).catch(() => null);
    if (!h) return null;
    try {
      if (h.queryPermission && (await h.queryPermission({ mode: "read" })) !== "granted") {
        if (!ask || (await h.requestPermission({ mode: "read" })) !== "granted") return null;
      }
      return await h.getFile();
    } catch { return null; }
  }
  return (await files.get("blobs", it.id).catch(() => null)) || null;
}
export async function fullURL(it) {
  if (fullUrls.has(it.id)) { const u = fullUrls.get(it.id); fullUrls.delete(it.id); fullUrls.set(it.id, u); return u; }
  const f = await getFile(it, { ask: true });
  if (!f) return null;
  // Never a same-origin blob: URL for SVG / unknown types (a new tab would run their scripts as FreePhotos).
  const u = await safeObjectURL(f);
  fullUrls.set(it.id, u);
  while (fullUrls.size > 8) { const [k, v] = fullUrls.entries().next().value; revokeSafeURL(v); fullUrls.delete(k); }
  return u;
}

/* -------------------------------------------------------------- actions */

export async function setFav(ids, on) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) it.fav = on == null ? !it.fav : !!on;
  await saveItems(list);
  emit("library");
  return list.length === 1 ? list[0].fav : on;
}
export async function setRating(ids, n) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) it.rating = clampRating(n);
  await saveItems(list);
  emit("library");
}
export async function setFlag(ids, flag) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) it.flag = flag === "pick" || flag === "reject" ? flag : null;
  await saveItems(list);
  emit("library");
}
// Colour label (Lightroom-style: red, yellow, green, blue, purple) or null.
export async function setLabel(ids, label) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  const v = normLabel(label);
  for (const it of list) { if (v) it.label = v; else delete it.label; }
  await saveItems(list);
  emit("library");
}
export async function setHidden(ids, on) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  if (!on && hooks.beforeUnhide && !(await hooks.beforeUnhide(list))) return 0;
  for (const it of list) it.hidden = !!on;
  await saveItems(list);
  emit("library");
  if (hooks.hidden) hooks.hidden(list, !!on);
  return list.length;
}
// Bulk rename with a pattern ({name}, {n:3}, {date}...). Names only change inside FreePhotos.
export async function renameMany(items, pattern) {
  const list = items.map((it, i) => { it.name = renderName(pattern, it, i); return it; });
  await saveItems(list);
  emit("library");
  return list.length;
}
export async function setTags(id, tags) {
  const it = lib.items.get(id);
  if (!it) return;
  it.tags = [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 40);
  await saveItem(it);
  emit("library");
}
// Add and/or remove tags on many items at once.
export async function tagMany(ids, add = [], remove = []) {
  const clean = (l) => l.map((t) => String(t).trim()).filter(Boolean);
  const plus = clean(add), minus = new Set(clean(remove).map((t) => t.toLowerCase()));
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) {
    const next = (it.tags || []).filter((t) => !minus.has(t.toLowerCase()));
    for (const t of plus) if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
    it.tags = next.slice(0, 40);
  }
  if (list.length) { await saveItems(list); emit("library"); }
  return list.length;
}
export async function setTaken(id, ms) {
  const it = lib.items.get(id);
  if (!it || !ms) return;
  it.taken = ms; it.takenSrc = "manual";
  await saveItem(it);
  emit("library");
}
// Many dates at once (date shift): plan = [{ id, to }].
export async function setTakenMany(plan) {
  const list = [];
  for (const p of plan) { const it = lib.items.get(p.id); if (it && p.to > 0) { it.taken = p.to; it.takenSrc = "manual"; list.push(it); } }
  if (list.length) { await saveItems(list); emit("library"); }
  return list.length;
}
// Location set by hand (null removes it from FreePhotos' record; the original file is untouched).
export async function setLocation(ids, gps) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) { if (gps) { it.gps = { lat: +gps.lat, lon: +gps.lon, manual: true }; } else { it.gps = null; } }
  if (list.length) { await saveItems(list); emit("library"); }
  return list.length;
}
export async function rename(id, name) {
  const it = lib.items.get(id);
  if (!it || !name) return;
  it.name = name;
  await saveItem(it);
  emit("library");
}
export async function trash(ids) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  const t = Date.now();
  for (const it of list) it.trashed = t;
  await saveItems(list);
  emit("library");
  return list.length;
}
export async function restore(ids) {
  const list = ids.map((id) => lib.items.get(id)).filter(Boolean);
  for (const it of list) it.trashed = 0;
  await saveItems(list);
  emit("library");
  return list.length;
}
// Removes from FreePhotos for good. Files in linked folders stay on disk.
export async function deleteForever(ids) {
  const one = (id) => {
    lib.items.delete(id); lib.edits.delete(id); dropURL(id);
    return Promise.all([db.del("items", id), db.del("edits", id), files.del("blobs", id), files.del("thumbs", id), files.del("thumbs", "e:" + id), files.del("handles", id), files.del("blobs", "vx:" + id), files.del("thumbs", "vx:" + id), files.del("thumbs", "vx:e:" + id)]);
  };
  // a few dozen at a time: emptying a trash of thousands no longer waits on each item in turn
  for (let i = 0; i < ids.length; i += 24) await Promise.all(ids.slice(i, i + 24).map(one));
  const set = new Set(ids);
  for (const a of lib.albums.values()) {
    if (a.items.some((x) => set.has(x))) { a.items = a.items.filter((x) => !set.has(x)); if (set.has(a.cover)) a.cover = a.items[0] || null; await db.put("albums", a.id, a); }
  }
  emit("library");
}
export async function emptyTrash() { const ids = trashedItems().map((i) => i.id); await deleteForever(ids); return ids.length; }
export async function purgeOldTrash() {
  const limit = Date.now() - prefs.trashDays * 86400000;
  const old = trashedItems().filter((i) => i.trashed < limit).map((i) => i.id);
  if (old.length) await deleteForever(old);
}

/* --------------------------------------------------------------- albums */

const albumId = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export async function createAlbum(name, ids = []) {
  const a = { id: albumId(), name: name || "New album", items: [...new Set(ids)], cover: ids[0] || null, created: Date.now(), updated: Date.now() };
  lib.albums.set(a.id, a);
  await db.put("albums", a.id, a);
  emit("library");
  return a;
}
// Smart album that fills itself from rules (rules.js). Stored with the albums, so it's in backups.
export async function createRuleAlbum(name, rules) {
  const r = normalizeRules(rules);
  if (!r) return null;
  const a = { id: albumId(), name: name || "Smart album", items: [], rules: r, cover: null, created: Date.now(), updated: Date.now() };
  lib.albums.set(a.id, a);
  await db.put("albums", a.id, a);
  emit("library");
  return a;
}
export const manualAlbums = () => [...lib.albums.values()].filter((a) => !a.rules);
export const ruleAlbums = () => [...lib.albums.values()].filter((a) => a.rules);
// Ids of items that are in at least one manual album.
export function inAlbumSet() {
  const s = new Set();
  for (const a of lib.albums.values()) if (!a.rules) for (const id of a.items) s.add(id);
  return s;
}
export const ruleItems = (a) => filterByRules(allItems(), a.rules, { inAlbum: inAlbumSet() });
export async function addToAlbum(id, ids) {
  const a = lib.albums.get(id);
  if (!a || a.rules) return 0;
  const before = a.items.length;
  a.items = [...new Set([...a.items, ...ids])];
  if (!a.cover) a.cover = a.items[0] || null;
  a.updated = Date.now();
  await db.put("albums", a.id, a);
  emit("library");
  return a.items.length - before;
}
export async function removeFromAlbum(id, ids) {
  const a = lib.albums.get(id);
  if (!a) return;
  const set = new Set(ids);
  a.items = a.items.filter((x) => !set.has(x));
  if (set.has(a.cover)) a.cover = a.items[0] || null;
  a.updated = Date.now();
  await db.put("albums", a.id, a);
  emit("library");
}
export async function updateAlbum(id, patch) {
  const a = lib.albums.get(id);
  if (!a) return;
  Object.assign(a, patch, { updated: Date.now() });
  await db.put("albums", a.id, a);
  emit("library");
}
export async function deleteAlbum(id) { lib.albums.delete(id); await db.del("albums", id); emit("library"); }
export const albumsOf = (itemId) => [...lib.albums.values()].filter((a) => a.items.includes(itemId));

// Rounded GPS cell (~11 km) used for "by place" albums.
export const placeKey = (g) => (g ? `${(Math.round(g.lat * 10) / 10).toFixed(1)},${(Math.round(g.lon * 10) / 10).toFixed(1)}` : "");
export function placeLabel(key) {
  const [lat, lon] = key.split(",").map(Number);
  return `Near ${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;
}

// Smart albums are computed from metadata every time.
export function smartAlbums() {
  const all = allItems();
  const recentCut = Date.now() - 30 * 86400000;
  const out = [
    { id: "smart:favourites", name: "Favourites", icon: "heart", items: all.filter((i) => i.fav) },
    { id: "smart:videos", name: "Videos", icon: "movie", items: all.filter((i) => i.kind === "video") },
    { id: "smart:screenshots", name: "Screenshots", icon: "phone", items: all.filter((i) => i.screenshot) },
    { id: "smart:edited", name: "Edited", icon: "tune", items: all.filter((i) => i.edited || i.copyOf) },
    { id: "smart:recent", name: "Recently added", icon: "history", items: all.filter((i) => i.added > recentCut).sort((a, b) => b.added - a.added), keepOrder: true },
    { id: "smart:located", name: "With location", icon: "place", items: all.filter((i) => i.gps) },
    { id: "smart:picks", name: "Picks", icon: "flag", items: all.filter((i) => i.flag === "pick") },
    { id: "smart:toprated", name: "Top rated", icon: "star", items: all.filter((i) => (i.rating || 0) >= 4).sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.taken - a.taken), keepOrder: true },
    { id: "smart:documents", name: "Documents & receipts", icon: "docScan", items: all.filter((i) => i.an && i.an.k) },
    { id: "smart:blurry", name: "Blurry", icon: "blurOn", items: all.filter((i) => i.kind === "image" && isBlurry(i.an)) },
    { id: "smart:rejected", name: "Rejected", icon: "reject", items: all.filter((i) => i.flag === "reject") },
    { id: "smart:panoramas", name: "Panoramas", icon: "aspect", items: all.filter((i) => i.kind === "image" && orientationOf(i) === "panorama") },
    { id: "smart:unfiled", name: "Not in an album", icon: "album", items: (() => { const s = inAlbumSet(); return all.filter((i) => !s.has(i.id)); })() },
  ];
  return out;
}
export function cameraAlbums() {
  const m = new Map();
  for (const it of allItems()) if (it.camera) { if (!m.has(it.camera)) m.set(it.camera, []); m.get(it.camera).push(it); }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([name, items]) => ({ id: "smart:camera:" + name, name, icon: "camera", items }));
}
export function placeAlbums() {
  const m = new Map();
  for (const it of allItems()) { const k = placeKey(it.gps); if (k) { if (!m.has(k)) m.set(k, []); m.get(k).push(it); } }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, items]) => ({ id: "smart:place:" + k, name: placeLabel(k), icon: "place", items, gps: { lat: +k.split(",")[0], lon: +k.split(",")[1] } }));
}
export function albumById(id) {
  if (id.startsWith("smart:camera:")) { const name = id.slice(13); return { id, name, icon: "camera", smart: true, items: allItems().filter((i) => i.camera === name) }; }
  if (id.startsWith("smart:colour:")) { const c = id.slice(13); const col = COLOURS.find((x) => x.id === c); return { id, name: "Mostly " + (col ? col.label.toLowerCase() : c), icon: "palette", smart: true, keepOrder: true, items: byColour(c) }; }
  if (id.startsWith("smart:place:")) { const k = id.slice(12); return { id, name: placeLabel(k), icon: "place", smart: true, items: allItems().filter((i) => placeKey(i.gps) === k) }; }
  if (id.startsWith("smart:event:")) { const k = parseEventKey(id.slice(12)); if (!k) return null; const items = allItems().filter((i) => i.taken >= k.start && i.taken <= k.end); return { id, name: eventTitle({ ...k, days: daysSpanned(k.start, k.end) }), icon: "calendar", smart: true, event: k, items }; }
  if (id.startsWith("smart:")) { const s = smartAlbums().find((a) => a.id === id); return s ? { ...s, smart: true } : null; }
  const a = lib.albums.get(id);
  if (!a) return null;
  if (a.rules) return { ...a, icon: "filter", smart: true, ruled: true, items: ruleItems(a) };
  return { ...a, items: a.items.map((x) => lib.items.get(x)).filter((i) => i && !i.trashed), manual: true };
}

/* --------------------------------------------------------------- search */

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Photos where colour `c` covers a good part of the picture, strongest first.
export function byColour(c, min = 0.25) {
  return allItems().map((i) => [i, colourScore(i.an, c)]).filter(([, s]) => s >= min).sort((a, b) => b[1] - a[1]).map(([i]) => i);
}
export function search(q) {
  let query = norm(q).trim();
  if (!query) return [];
  // structured tokens: iso:100-800 f<2.8 mm:35 lens:… camera:… label:red rating>=3 flag:pick from:2024-05 to:… keyword:…
  const { filters: sf, rest } = parseSearchTokens(query);
  if (sf.length) query = rest;
  const sfOK = (i) => sf.every((f) => matchFilter(i, f));
  let minStars = 0;
  query = query.replace(/(\d)\s*(?:stars?|★)|★{1,5}/g, (m, d) => { minStars = d ? +d : m.length; return " "; }).replace(/\bmostly\b|\bcolou?r\b/g, " ").trim();
  const starsOK = (i) => !minStars || (i.rating || 0) >= minStars;
  const all = allItems().filter((i) => starsOK(i) && sfOK(i));
  if (!query) return byTaken(all.filter((i) => minStars ? (i.rating || 0) >= minStars : true));
  const whole = parseDateQuery(query);
  if (whole) return byTaken(all.filter((i) => matchesDateQuery(i.taken, whole)));
  const albumsBy = new Map();
  for (const a of lib.albums.values()) for (const id of a.items) { if (!albumsBy.has(id)) albumsBy.set(id, []); albumsBy.get(id).push(norm(a.name)); }
  const words = query.split(/\s+/).filter(Boolean);
  const KEY = {
    video: (i) => i.kind === "video", videos: (i) => i.kind === "video", photo: (i) => i.kind === "image", photos: (i) => i.kind === "image",
    favourite: (i) => i.fav, favorite: (i) => i.fav, favourites: (i) => i.fav, favorites: (i) => i.fav, fav: (i) => i.fav,
    screenshot: (i) => i.screenshot, screenshots: (i) => i.screenshot, edited: (i) => i.edited || !!i.copyOf,
    gps: (i) => !!i.gps, location: (i) => !!i.gps, place: (i) => !!i.gps,
    pick: (i) => i.flag === "pick", picks: (i) => i.flag === "pick", picked: (i) => i.flag === "pick", rejected: (i) => i.flag === "reject", reject: (i) => i.flag === "reject",
    rated: (i) => (i.rating || 0) > 0, document: (i) => !!(i.an && i.an.k), documents: (i) => !!(i.an && i.an.k), receipt: (i) => !!(i.an && i.an.k === "receipt"), receipts: (i) => !!(i.an && i.an.k === "receipt"),
    blurry: (i) => isBlurry(i.an), blurred: (i) => isBlurry(i.an), dark: (i) => !!(i.an && i.an.l < 0.25), bright: (i) => !!(i.an && i.an.l > 0.7),
  };
  for (const c of COLOURS) { const f = (i) => colourScore(i.an, c.id) >= 0.25; KEY[c.id] = f; if (c.id === "grey") KEY.gray = f; }
  return byTaken(all.filter((it) => {
    const hay = norm([it.name, it.camera, it.exif && it.exif.lens, it.exif && it.exif.make, (it.tags || []).join(" "), (albumsBy.get(it.id) || []).join(" "), it.path, it.exif && it.exif.description].join(" "));
    return words.every((w) => {
      if (KEY[w] && KEY[w](it)) return true;
      if (/^(19|20)\d{2}$/.test(w)) return new Date(it.taken).getFullYear() === +w;
      const dq = parseDateQuery(w);
      if (dq && dq.month != null && matchesDateQuery(it.taken, dq)) return true;
      if (/^iso\d+$/.test(w)) return it.exif && String(it.exif.iso) === w.slice(3);
      return hay.includes(w);
    });
  }));
}
export function allTags() {
  const m = new Map();
  for (const it of allItems()) for (const t of it.tags || []) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

/* ---------------------------------------------------------------- edits */

export const getEdit = (id) => (lib.edits.has(id) ? normalizeRecipe(lib.edits.get(id)) : null);
export async function saveEdit(id, recipe, thumbBlob) {
  const it = lib.items.get(id);
  if (!it) return;
  if (!recipe || isIdentity(recipe)) return clearEdit(id);
  const r = normalizeRecipe(recipe);
  lib.edits.set(id, r);
  await db.put("edits", id, r);
  if (thumbBlob) { if (it.enc && hooks.putThumb) await hooks.putThumb(it, "e:" + id, thumbBlob); else await files.put("thumbs", "e:" + id, thumbBlob); }
  dropURL(id);
  if (hooks.dropThumb) hooks.dropThumb(id);
  it.edited = Date.now();
  await saveItem(it);
  announceSaved(id, r);
  emit("library"); emit("item", id);
}
export async function clearEdit(id) {
  const it = lib.items.get(id);
  lib.edits.delete(id);
  await db.del("edits", id);
  await files.del("thumbs", "e:" + id); await files.del("thumbs", "vx:e:" + id);
  dropURL(id);
  if (hooks.dropThumb) hooks.dropThumb(id);
  if (it) { it.edited = 0; await saveItem(it); }
  announceSaved(id, null);
  emit("library"); emit("item", id);
}
// Another tab saved (recipe) or reverted (null) this photo's edit: it already
// wrote IndexedDB, so only this tab's in-memory copy and cached thumbnail change.
export function applyRemoteEdit(id, recipe) {
  const it = lib.items.get(id);
  if (recipe) lib.edits.set(id, normalizeRecipe(recipe)); else lib.edits.delete(id);
  dropURL(id);
  if (hooks.dropThumb) hooks.dropThumb(id);
  if (it) it.edited = recipe ? Date.now() : 0;
  emit("library"); emit("item", id);
}

/* --------------------------------------------------------------- folders */

export const canLinkFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

async function walk(dir, prefix = "", out = [], depth = 0) {
  if (depth > 8 || out.length > 20000) return out;
  for await (const [name, h] of dir.entries()) {
    if (name.startsWith(".") || name === "@eaDir" || name === "$RECYCLE.BIN") continue;
    if (h.kind === "directory") await walk(h, prefix + name + "/", out, depth + 1);
    else if (isMedia(name)) out.push({ path: prefix + name, handle: h });
  }
  return out;
}

export async function linkFolder() {
  if (!canLinkFolder()) return null;
  let handle;
  try { handle = await window.showDirectoryPicker({ id: "freephotos", mode: "read" }); }
  catch { return null; }
  persistStorage();
  for (const d of lib.dirs) {
    try { if (await d.handle.isSameEntry(handle)) { toast(`"${handle.name}" is already linked. Checking for new photos…`); await rescanFolder(d.id); return d; } } catch {}
  }
  const d = { id: "d" + Date.now().toString(36), name: handle.name, handle, added: Date.now(), scanned: 0, count: 0 };
  await files.put("dirs", d.id, d);
  lib.dirs.push(d);
  await rescanFolder(d.id);
  return d;
}

export async function rescanFolder(dirId) {
  const d = lib.dirs.find((x) => x.id === dirId);
  if (!d) return;
  if (!(await ensurePermission(d.handle))) { toast(`FreePhotos needs permission to read "${d.name}".`); return; }
  const found = await walk(d.handle);
  const known = new Map([...lib.items.values()].filter((i) => i.folder === d.id).map((i) => [i.path, i]));
  const fresh = [], handles = new Map(), paths = new Map();
  for (const f of found) {
    const prev = known.get(f.path);
    known.delete(f.path);
    if (prev && !prev.missing) continue;
    try {
      const file = await f.handle.getFile();
      fresh.push(file);
      if (!prefs.copyOnFolder) handles.set(file, f.handle);
      paths.set(file, f.path);
    } catch {}
  }
  if (fresh.length) await importFiles(fresh, { handles, paths, folder: d.id });
  // files that disappeared from the folder leave the library (nothing is deleted on disk)
  const gone = [...known.values()].filter((i) => i.src === "fs").map((i) => i.id);
  if (gone.length) await deleteForever(gone);
  d.scanned = Date.now();
  d.count = found.length;
  await files.put("dirs", d.id, d);
  lib.needsPermission = lib.needsPermission.filter((x) => x.id !== d.id);
  emit("library");
  if (!fresh.length) toast(`"${d.name}" is up to date${gone.length ? ` · ${gone.length} removed` : ""}.`);
}
export async function unlinkFolder(dirId, { keepItems = false } = {}) {
  const d = lib.dirs.find((x) => x.id === dirId);
  if (!d) return;
  if (!keepItems) await deleteForever([...lib.items.values()].filter((i) => i.folder === dirId && i.src === "fs").map((i) => i.id));
  lib.dirs = lib.dirs.filter((x) => x.id !== dirId);
  await files.del("dirs", dirId);
  emit("library");
}
async function ensurePermission(h) {
  if (!h || !h.queryPermission) return true;
  if ((await h.queryPermission({ mode: "read" })) === "granted") return true;
  try { return (await h.requestPermission({ mode: "read" })) === "granted"; } catch { return false; }
}
async function checkFolderPermissions() {
  const need = [];
  for (const d of lib.dirs) { try { if (d.handle.queryPermission && (await d.handle.queryPermission({ mode: "read" })) !== "granted") need.push(d); } catch {} }
  lib.needsPermission = need;
  if (need.length) emit("library");
}
export async function reconnectFolders() {
  for (const d of lib.needsPermission.slice()) if (await ensurePermission(d.handle)) lib.needsPermission = lib.needsPermission.filter((x) => x !== d);
  emit("library");
  return !lib.needsPermission.length;
}

// Folder picked through <input webkitdirectory> (no File System Access): copies in.
export async function importFolderFiles(list, opts = {}) {
  const paths = new Map(list.map((f) => [f, f.webkitRelativePath || f.name]));
  return importFiles(list, { ...opts, paths });
}

// Drag-and-drop: files, and whole folders (handles where possible, else entries).
export async function filesFromDrop(dt) {
  const items = [...(dt.items || [])].filter((i) => i.kind === "file");
  const out = [];
  if (items.length && items[0].getAsFileSystemHandle && canLinkFolder()) {
    const handles = await Promise.all(items.map((i) => i.getAsFileSystemHandle().catch(() => null)));
    const dirs = handles.filter((h) => h && h.kind === "directory");
    if (dirs.length) return { files: [...dt.files].filter((f) => f.type || /\.\w+$/.test(f.name)), dirs };
  }
  const entries = items.map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (entries.some((e) => e.isDirectory)) {
    const readAll = async (entry, prefix) => {
      if (entry.isFile) { const f = await new Promise((res) => entry.file(res, () => res(null))); if (f) out.push(f); return; }
      const reader = entry.createReader();
      let batch;
      do {
        batch = await new Promise((res) => reader.readEntries(res, () => res([])));
        for (const e of batch) await readAll(e, prefix + entry.name + "/");
      } while (batch.length);
    };
    for (const e of entries) await readAll(e, "");
    return { files: out, dirs: [] };
  }
  return { files: [...(dt.files || [])], dirs: [] };
}
// A folder dropped as a handle becomes a linked folder.
export async function linkDroppedFolder(handle) {
  const d = { id: "d" + Date.now().toString(36), name: handle.name, handle, added: Date.now(), scanned: 0, count: 0 };
  await files.put("dirs", d.id, d);
  lib.dirs.push(d);
  await rescanFolder(d.id);
}

/* ------------------------------------------------------------ statistics */

export function libraryStats() {
  const all = allItems();
  return {
    photos: all.filter((i) => i.kind === "image").length,
    videos: all.filter((i) => i.kind === "video").length,
    bytes: all.filter((i) => i.src === "idb").reduce((s, i) => s + (i.size || 0), 0),
    linked: all.filter((i) => i.src === "fs").length,
    trash: trashedItems().length,
    missing: all.filter((i) => i.missing).length,
  };
}

// After restoring a backup on a new device, records exist but the files don't.
export async function markMissing() {
  const blobKeys = new Set(await files.keys("blobs"));
  const handleKeys = new Set(await files.keys("handles"));
  const changed = [];
  for (const it of lib.items.values()) {
    const has = it.src === "fs" ? handleKeys.has(it.id) : blobKeys.has(it.enc ? "vx:" + it.id : it.id);
    if (!has && !it.missing) { it.missing = true; changed.push(it); }
    else if (has && it.missing) { it.missing = false; changed.push(it); }
  }
  if (changed.length) { await saveItems(changed); emit("library"); }
  return changed.length;
}

/* ------------------------------------------------------------- analysis */

// Perceptual hash, blur, colours and document heuristics from each photo's
// thumbnail (fast, on this device). Stored on the item as `an`.
let analysing = null;
export const analysisState = { running: false, done: 0, total: 0 };
export function needsAnalysis() { return [...lib.items.values()].filter((i) => !i.trashed && !i.enc && i.thumb && (!i.an || i.an.v !== ANALYSIS_VERSION)); }
export function analyzeLibrary({ onProgress } = {}) {
  if (analysing) return analysing;
  analysing = (async () => {
    const todo = needsAnalysis();
    analysisState.running = true; analysisState.done = 0; analysisState.total = todo.length;
    const batch = [];
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    for (const it of todo) {
      try {
        const blob = await files.get("thumbs", it.id).catch(() => null);
        if (!blob) continue;
        const bmp = await createImageBitmap(blob);
        const k = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
        c.width = Math.max(8, Math.round(bmp.width * k)); c.height = Math.max(8, Math.round(bmp.height * k));
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close && bmp.close();
        it.an = analyzeImage(ctx.getImageData(0, 0, c.width, c.height), { w: it.w, h: it.h });
        batch.push(it);
      } catch {}
      analysisState.done++;
      onProgress && onProgress(analysisState.done, analysisState.total);
      if (batch.length >= 40) { await saveItems(batch.splice(0)); emit("analysis", analysisState); await new Promise((r) => setTimeout(r, 0)); }
    }
    if (batch.length) await saveItems(batch);
    analysisState.running = false;
    emit("analysis", analysisState);
    if (todo.length) emit("library");
    return todo.length;
  })().finally(() => { analysing = null; });
  return analysing;
}
let analysisTimer = 0;
export function scheduleAnalysis(ms = 2500) {
  clearTimeout(analysisTimer);
  if (prefs.autoAnalyze === false) return;
  analysisTimer = setTimeout(() => { if (needsAnalysis().length) (window.requestIdleCallback || setTimeout)(() => analyzeLibrary(), { timeout: 4000 }); }, ms);
}
