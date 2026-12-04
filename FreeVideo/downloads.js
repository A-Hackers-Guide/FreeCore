// Offline downloads: Internet Archive, NASA, Wikimedia Commons and PeerTube
// files saved into IndexedDB (they all allow cross-origin downloads; Archive
// files are fetched through its /cors/ path). Played back from a Blob URL.
import { openDB, persistStorage, toast } from "../core/core.js";
import { isQuotaError, storageErrorText } from "./robust.js";
import { objectURL, webURL } from "./safe.js"; // a server-chosen Content-Type can't make the copy an HTML page
import { makeDlQueue, clampParallel } from "./dlqueue.js";

const db = openDB("freevideo-offline", ["meta", "blobs"]);
const urls = new Map();        // key -> object URL
const active = new Map();      // key -> { got, total, abort }
const listeners = new Set();
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
const changed = (key) => listeners.forEach((f) => { try { f(key); } catch {} });

export const list = async () => (await db.all("meta")).filter(Boolean).sort((a, b) => b.at - a.at);
export const get = (key) => db.get("meta", key);
export const progress = (key) => active.get(key) || null;
export const activeKeys = () => [...active.keys()];

export async function blobURL(key) {
  if (urls.has(key)) return urls.get(key);
  const blob = await db.get("blobs", key);
  if (!blob) return "";
  const u = objectURL(blob);
  urls.set(key, u);
  return u;
}

/* ------------------------------------------------- round 9: the queue */
// At most `parallel` downloads run at once; the rest wait here in order. The
// waiting list is kept on this device so it survives a reload, and comes back
// paused (nothing downloads until you press Resume), so an old list, or one
// in a restored backup, never starts fetching by itself.
const QKEY = "freevideo.dlQueue", PKEY = "freevideo.dlParallel";
const queue = makeDlQueue();
const ls = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
export const parallel = () => clampParallel(+(ls() && ls().getItem(PKEY)) || 2);
export function setParallel(n) { try { ls().setItem(PKEY, String(clampParallel(n))); } catch {} pump(); changed(""); }
export const waiting = () => queue.list().map(({ key, title, size }) => ({ key, title, size }));
export const isPaused = () => queue.paused();
export function setPaused(v) { queue.setPaused(v); saveQueue(); pump(); changed(""); }
export function moveWaiting(key, dir) { if (queue.move(key, dir)) { saveQueue(); changed(key); } }
export function removeWaiting(key) { if (queue.remove(key)) { saveQueue(); changed(key); } }
export function startNow(key) { const it = queue.list().find((x) => x.key === key); if (!it) return; queue.remove(key); saveQueue(); run(it.rec); }
function saveQueue() {
  try { const l = queue.list().map((x) => x.rec); if (l.length) ls().setItem(QKEY, JSON.stringify({ paused: queue.paused(), l })); else ls().removeItem(QKEY); } catch {}
}
(function loadQueue() {
  let d = null;
  try { d = JSON.parse((ls() && ls().getItem(QKEY)) || "null"); } catch {}
  const l = d && Array.isArray(d.l) ? d.l : [];
  for (const r of l.slice(0, 200)) {
    if (!r || typeof r.key !== "string" || !r.quality || !webURL(r.quality.downloadUrl || r.quality.url)) continue;
    queue.add({ ...r, subs: Array.isArray(r.subs) ? r.subs.filter((x) => x && webURL(x.url)) : [] });
  }
  if (queue.size()) queue.setPaused(true);
})();
function pump() {
  for (const rec of queue.take(active.size, parallel())) run(rec);
  saveQueue();
}

// rec: { key, source, id, ep, title, sub, poster, href, itemHref, quality: { url, label, height, size, mime }, subs: [{ label, lang, url }], terms }
// Starts now when there's a free slot, otherwise waits in the queue.
export async function start(rec) {
  if (!rec || active.has(rec.key) || queue.has(rec.key)) return;
  if (active.size >= parallel() || queue.paused() || queue.size()) {
    queue.add(rec);
    saveQueue();
    changed(rec.key);
    toast(queue.paused() ? `“${rec.title}” is waiting (downloads are paused).` : `Queued “${rec.title}” (${queue.size()} waiting).`, { id: "fv-dlq", action: "Downloads", onAction: () => { location.hash = "/downloads"; } });
    pump();
    return;
  }
  return run(rec);
}
async function run(rec) {
  if (active.has(rec.key)) return;
  const st = { got: 0, total: rec.quality.size || 0, ctl: new AbortController() };
  active.set(rec.key, st);
  changed(rec.key);
  try {
    // The first download asks the browser to keep our storage.
    if (!localStorage.getItem("freevideo.persistAsked")) { localStorage.setItem("freevideo.persistAsked", "1"); persistStorage(); }
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("You're offline. Connect to the internet to download.");
    // Known size and clearly not enough room: say so before downloading it all.
    try {
      const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
      if (est && est.quota && st.total && est.quota - (est.usage || 0) < st.total * 1.05) throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
    } catch (e) { if (isQuotaError(e)) throw e; }
    const r = await fetch(rec.quality.downloadUrl || rec.quality.url, { signal: st.ctl.signal, mode: "cors" });
    if (!r.ok) throw new Error("The server answered " + r.status + ".");
    st.total = +r.headers.get("content-length") || st.total;
    const chunks = [];
    if (r.body && r.body.getReader) {
      const reader = r.body.getReader();
      let last = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        st.got += value.length;
        const now = Date.now();
        if (now - last > 400) { last = now; changed(rec.key); }
      }
    } else chunks.push(new Uint8Array(await r.arrayBuffer()));
    const blob = new Blob(chunks, { type: rec.quality.mime || r.headers.get("content-type") || "video/mp4" });
    // Subtitles are small: keep their text too (best effort).
    const subs = [];
    for (const s of rec.subs || []) {
      try { const t = await (await fetch(s.url, { signal: st.ctl.signal })).text(); if (t && t.length < 3e6) subs.push({ label: s.label, lang: s.lang, name: s.name || "", text: t }); } catch {}
    }
    await db.put("blobs", rec.key, blob);
    const { quality, ...rest } = rec;
    try { await db.put("meta", rec.key, { ...rest, subs, size: blob.size, label: quality.label, height: quality.height || 0, mime: blob.type, at: Date.now() }); }
    catch (e) { await db.del("blobs", rec.key).catch(() => {}); throw e; } // no orphaned video without its details
    toast(`Downloaded “${rec.title}”.`);
  } catch (e) {
    if (e.name === "AbortError") return;
    const net = e instanceof TypeError && !isQuotaError(e);
    toast("Download failed: " + (net ? (navigator.onLine === false ? "you're offline." : "couldn't reach the server (network or CORS).") : storageErrorText(e, "this download")));
  } finally {
    active.delete(rec.key);
    changed(rec.key);
    pump();
  }
}
export function cancel(key) { const st = active.get(key); if (st) st.ctl.abort(); removeWaiting(key); }

export async function remove(key) {
  cancel(key);
  await db.del("blobs", key);
  await db.del("meta", key);
  const u = urls.get(key);
  if (u) { URL.revokeObjectURL(u); urls.delete(key); }
  changed(key);
}

export async function totalSize() { return (await list()).reduce((s, r) => s + (r.size || 0), 0); }
