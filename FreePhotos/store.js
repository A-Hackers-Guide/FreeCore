// Shared state for FreePhotos.
//   localStorage  "freephotos.*"        small preferences (density, grouping, export options...)
//   IndexedDB     "freephotos"          metadata: items, albums, edits (included in the suite backup)
//   IndexedDB     "freephotos-files"    image/video Blobs, thumbnails, folder & file handles (not backed up)
import { makeStore, openDB, toast } from "../core/core.js";

export const store = makeStore("freephotos");

/* ------------------------------------------------- storage full (quota) */
// Every IndexedDB write goes through guard(): when the browser's storage quota
// is used up, the write still fails (callers keep their own error handling) but
// the person also gets one clear toast with a way to free space, instead of a
// silent "couldn't be read" or a vague failure.
export const isQuotaError = (e) => !!e && (e.name === "QuotaExceededError" || e.code === 22 || e.code === 1014 || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || /quota/i.test(String(e.message || "")));
let lastQuotaToast = 0;
export function quotaToast() {
  if (Date.now() - lastQuotaToast < 8000) return;
  lastQuotaToast = Date.now();
  toast("Storage is full: this browser won't let FreePhotos save more on this device. Empty the trash, remove copied-in videos, or link a folder instead of copying.", { ms: 9000, action: "Free up space", onAction: () => { location.hash = "#/library"; } });
}
function guard(dbh) {
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { if (isQuotaError(e)) quotaToast(); throw e; } };
  return { ...dbh, put: wrap(dbh.put), putMany: wrap(dbh.putMany) };
}
// items: one record per photo/video   albums: manual albums   edits: recipes by item id   meta: misc
export const db = guard(openDB("freephotos", ["items", "albums", "edits", "meta"]));
// blobs: original files copied in    thumbs: grid thumbnails ("id" and "e:id" for edited)
// handles: FileSystemFileHandle per item (folder sources)   dirs: linked folder handles
export const files = guard(openDB("freephotos-files", ["blobs", "thumbs", "handles", "dirs"]));

/* ---------------------------------------------------------------- events */
const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export function on(type, fn) {
  const f = (e) => fn(e.detail);
  bus.addEventListener(type, f);
  return () => bus.removeEventListener(type, f);
}
// Listener that unsubscribes itself once `node` has left the document.
export function onWhile(node, type, fn) {
  let seen = false;
  const off = on(type, (d) => {
    if (node.isConnected) { seen = true; fn(d); }
    else if (seen) off();
  });
  setTimeout(() => { if (!seen && !node.isConnected) off(); }, 30000);
  return off;
}

/* ------------------------------------------------------------ preferences */
export const prefs = {
  get density() { return store.get("density", 3); },
  get group() { return store.get("group", "day"); },
  get exportFormat() { return store.get("exportFormat", "image/jpeg"); },
  get exportQuality() { return store.get("exportQuality", 90); },
  get metadata() { return store.get("metadata", "strip"); },        // strip | nogps | keep
  get slideDelay() { return store.get("slideDelay", 5); },
  get slideTransition() { return store.get("slideTransition", "kenburns"); },
  get mapPreviews() { return store.get("mapPreviews", true); },
  get screensaver() { return store.get("screensaver", null); },     // null = auto (on for TVs)
  get trashDays() { return store.get("trashDays", 30); },
  get copyOnFolder() { return store.get("copyOnFolder", false); },
  get autoAnalyze() { return store.get("autoAnalyze", true); },
  get sort() { return store.get("sort", "taken-desc"); },
};

// 32-bit FNV-1a → base36. Ids for files are stable across imports.
export function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
