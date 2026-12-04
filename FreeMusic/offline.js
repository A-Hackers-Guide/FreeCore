// Offline downloads: Internet Archive songs, LibriVox chapters and podcast
// episodes saved as Blobs in IndexedDB ("dl" store), so they play with no
// connection. The player asks isDownloaded()/offlineURL() before streaming.
import { toast, persistStorage } from "../core/core.js";
import { db, emit, store, snapshot, isQuotaError, storageFullToast } from "./store.js";

let ids = new Set();
export const downloadsReady = db.keys("dl").then((k) => { ids = new Set(k); emit("downloads"); }).catch(() => {});
export const isDownloaded = (id) => ids.has(id);
// Things we can fetch as files: everything except live radio and your own files.
// Only web addresses: a src from a feed or a restored backup could be anything.
export const canDownload = (t) => !!t && (t.kind === "archive" || t.kind === "book" || t.kind === "podcast") && /^https?:\/\//i.test(String(t.src || ""));

// A fresh blob: URL for a downloaded track (the player revokes it when done).
export async function offlineURL(id) {
  const rec = await db.get("dl", id).catch(() => null);
  return rec && rec.blob ? URL.createObjectURL(rec.blob) : null;
}
export async function downloads() {
  const all = await db.all("dl").catch(() => []);
  return all.map((r) => ({ track: r.track, size: r.size, at: r.at })).sort((a, b) => b.at - a.at);
}

/* --------------------------------------------------------------- the queue */
const jobs = [];        // tracks waiting
const progress = new Map(); // id -> 0..1 while downloading
let running = false;
export const downloadProgress = (id) => progress.get(id);
export const isQueued = (id) => progress.has(id) || jobs.some((t) => t.id === id);

export async function download(tracks, { quiet = false } = {}) {
  tracks = tracks.filter((t) => canDownload(t) && !ids.has(t.id) && !isQueued(t.id));
  if (!tracks.length) { if (!quiet) toast("Already downloaded."); return; }
  // First download: ask the browser to keep our storage (no eviction).
  if (!store.get("persistAsked")) { store.set("persistAsked", true); persistStorage(); }
  jobs.push(...tracks);
  tracks.forEach((t) => progress.set(t.id, 0));
  emit("downloads");
  if (!quiet) toast(tracks.length === 1 ? `Downloading "${tracks[0].title}"…` : `Downloading ${tracks.length} items…`);
  if (!running) run();
}

async function run() {
  running = true;
  let ok = 0, failed = 0, cors = 0, full = false;
  while (jobs.length) {
    const t = jobs.shift();
    try {
      const blob = await fetchBlob(t);
      await db.put("dl", t.id, { blob, track: { ...snapshot(t), downloaded: true }, size: blob.size, at: Date.now() });
      ids.add(t.id);
      ok++;
    } catch (e) {
      failed++;
      if (e instanceof TypeError) cors++;
      if (isQuotaError(e)) { full = true; jobs.forEach((j) => progress.delete(j.id)); jobs.length = 0; }
    }
    progress.delete(t.id);
    emit("downloads");
  }
  running = false;
  if (full) storageFullToast(ok ? `Downloaded ${ok}, then storage ran out` : "Couldn't download");
  else if (failed && !navigator.onLine) toast(`You're offline: ${failed} download${failed === 1 ? "" : "s"} stopped. Try again when you're connected.`, { action: "Downloads", onAction: () => { location.hash = "#/downloads"; } });
  else if (failed && cors) toast(ok ? `Downloaded ${ok}; ${failed} couldn't be saved: the host doesn't allow downloads from web apps (you can still stream them).`
    : "Couldn't download: this host doesn't allow web apps to save its audio. You can still stream it.", { ms: 6000 });
  else if (failed) toast(`Downloaded ${ok}, ${failed} failed.`);
  else if (ok) toast(ok === 1 ? "Download finished. It plays offline now." : `${ok} downloads finished.`);
}

async function fetchBlob(t) {
  const r = await fetch(t.src, { mode: "cors" });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  const total = +r.headers.get("content-length") || 0;
  if (!r.body || !total) return r.blob();
  const reader = r.body.getReader();
  const parts = [];
  let got = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    const now = Date.now();
    if (now - last > 400) { last = now; progress.set(t.id, got / total); emit("dlprogress", { id: t.id, p: got / total }); }
  }
  return new Blob(parts, { type: r.headers.get("content-type") || "audio/mpeg" });
}

export async function removeDownloads(idList) {
  for (const id of idList) { await db.del("dl", id).catch(() => {}); ids.delete(id); }
  emit("downloads");
}
export const downloadedCount = () => ids.size;
