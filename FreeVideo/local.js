// "My videos": your own files, kept in IndexedDB.
// - Folders (Chromium: showDirectoryPicker): the directory handle is saved and
//   re-scanned; permission is re-requested after a reload.
// - Single files: file handles where the File System Access API exists;
//   otherwise small files (<= COPY_LIMIT) are copied into browser storage and
//   bigger ones are kept for this session and can be re-linked later.
// - Thumbnails come from an offscreen <video> seeked to ~10% and drawn to a canvas.
import { openDB, uid } from "../core/core.js";
import { toVtt, subInfoFromName } from "./subs.js";
import { posterFor, nfoFor, parseNFO, parseEpisode } from "./ownmedia.js";
import { isQuotaError } from "./robust.js";

export const db = openDB("freevideo", ["videos", "dirs"]);
const COPY_LIMIT = 300 * 1024 * 1024;
export const VIDEO_RE = /\.(mp4|m4v|webm|mkv|mov|ogv|ogg|avi|3gp|ts|m2ts|mpg|mpeg|wmv|flv)$/i;
export const SUB_RE = /\.(srt|vtt|ass|ssa)$/i;
const session = new Map();   // id -> File (this session only)
const urls = new Map();      // id -> object URL
const listeners = new Set();
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
// ids: the records that changed (undefined = could be anything).
const changed = (ids) => listeners.forEach((f) => { try { f(ids); } catch {} });

export const hasDirPicker = () => typeof window !== "undefined" && "showDirectoryPicker" in window;
export const hasFilePicker = () => typeof window !== "undefined" && "showOpenFilePicker" in window;
const baseName = (n) => n.replace(/\.[^.]+$/, "");
export const prettyTitle = (name) => baseName(name).replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();

export async function list() {
  const all = await db.all("videos");
  return all.filter(Boolean);
}
export const get = (id) => db.get("videos", id);
export const dirs = async () => (await db.all("dirs")).filter(Boolean);

/* ------------------------------------------------------------ importing */

// Pair subtitle files with videos by name: "Movie.mkv" + "Movie.srt" / "Movie.en.srt".
async function subsFor(videoName, subFiles) {
  const base = baseName(videoName).toLowerCase();
  const out = [];
  for (const s of subFiles) {
    const sb = baseName(s.name).toLowerCase();
    if (sb !== base && !sb.startsWith(base + ".") && !sb.startsWith(base + "_") && !sb.startsWith(base + "-")) continue;
    try {
      const file = s.getFile ? await s.getFile() : s;
      const vtt = toVtt(await file.text(), s.name);
      const info = subInfoFromName(s.name, baseName(videoName));
      out.push({ label: info.label, lang: info.lang, name: s.name, vtt });
    } catch {}
  }
  return out;
}

// Files from <input type=file> (or drag & drop). Returns the new records.
export async function importFiles(files, { folder = "", copy = false, title = "" } = {}) {
  const vids = files.filter((f) => VIDEO_RE.test(f.name) || (f.type || "").startsWith("video/"));
  const subs = files.filter((f) => SUB_RE.test(f.name));
  const existing = await list();
  // Re-link lookup by name + size (a Map: big libraries made this O(n) per file).
  const byKey = new Map();
  for (const r of existing) if (!r.handle) byKey.set(r.name + "" + r.size, r);
  const added = [];
  let noRoom = 0;
  // Save; if the browser is out of storage, keep the record without its copy
  // (it plays this session and can be re-linked later) instead of failing.
  const save = async (rec) => {
    try { await db.put("videos", rec.id, rec); }
    catch (e) {
      if (!isQuotaError(e) || !rec.blob || copy) throw e; // recordings have no file to re-link: report it
      delete rec.blob; rec.relink = true; noRoom++;
      await db.put("videos", rec.id, rec);
    }
  };
  for (const f of vids) {
    // Re-link: same name + size as a record whose file is gone.
    const old = byKey.get(f.name + "" + f.size);
    if (old) {
      session.set(old.id, f);
      if (!old.blob && f.size <= COPY_LIMIT) { old.blob = f; old.relink = false; await save(old); }
      added.push(old);
      continue;
    }
    const rec = {
      id: uid(), name: f.name, title: title || prettyTitle(f.name), size: f.size, type: f.type || "", lastModified: f.lastModified || 0,
      added: Date.now(), folder: folder || (f.webkitRelativePath ? f.webkitRelativePath.split("/").slice(0, -1).join("/") : ""),
      subs: await subsFor(f.name, subs), duration: 0, width: 0, height: 0, thumb: null,
    };
    if (f.size <= COPY_LIMIT || copy) rec.blob = f; // recordings / clips are always kept
    else rec.relink = true;
    session.set(rec.id, f);
    await save(rec);
    added.push(rec);
  }
  changed();
  queueThumbs(added);
  return { added, subsOnly: !vids.length && subs.length, noRoom };
}

// File System Access file handles (Chromium): persistent, no copy needed.
export async function importHandles(handles) {
  const subs = handles.filter((h) => SUB_RE.test(h.name));
  const added = [];
  for (const hd of handles.filter((h) => VIDEO_RE.test(h.name))) {
    const f = await hd.getFile();
    const rec = {
      id: uid(), name: f.name, title: prettyTitle(f.name), size: f.size, type: f.type || "", lastModified: f.lastModified,
      added: Date.now(), folder: "", handle: hd, subs: await subsFor(f.name, subs), duration: 0, width: 0, height: 0, thumb: null,
    };
    session.set(rec.id, f);
    await db.put("videos", rec.id, rec);
    added.push(rec);
  }
  changed();
  queueThumbs(added);
  return { added };
}

export async function pickAndImport() {
  if (hasFilePicker()) {
    let handles;
    try {
      handles = await window.showOpenFilePicker({ multiple: true, types: [{ description: "Videos and subtitles", accept: { "video/*": [".mp4", ".m4v", ".webm", ".mkv", ".mov", ".ogv", ".avi"], "text/plain": [".srt", ".vtt", ".ass", ".ssa"] } }], excludeAcceptAllOption: false });
    } catch (e) { if (e.name === "AbortError") return { added: [] }; throw e; }
    return importHandles(handles);
  }
  return null; // caller falls back to pickFiles()
}

export async function addFolder() {
  let handle;
  try { handle = await window.showDirectoryPicker({ id: "freevideo", mode: "read" }); }
  catch (e) { if (e.name === "AbortError") return null; throw e; }
  const all = await dirs();
  const same = await Promise.all(all.map((d) => d.handle.isSameEntry ? d.handle.isSameEntry(handle).catch(() => false) : false));
  const dir = all[same.indexOf(true)] || { id: uid(), name: handle.name, handle, added: Date.now() };
  dir.handle = handle;
  await db.put("dirs", dir.id, dir);
  return scanDir(dir);
}

export async function dirPermission(dir, request = false) {
  if (!dir.handle.queryPermission) return "granted";
  let p = await dir.handle.queryPermission({ mode: "read" });
  if (p !== "granted" && request) p = await dir.handle.requestPermission({ mode: "read" });
  return p;
}

async function* walk(dirHandle, path = "", depth = 0) {
  for await (const entry of dirHandle.values()) {
    if (entry.kind === "file") yield { entry, path: path ? path + "/" + entry.name : entry.name, dir: path };
    else if (entry.kind === "directory" && depth < 6 && !entry.name.startsWith(".")) yield* walk(entry, path ? path + "/" + entry.name : entry.name, depth + 1);
  }
}

// Scans a saved folder: adds new videos, drops ones that disappeared.
export async function scanDir(dir, onProgress) {
  if ((await dirPermission(dir, true)) !== "granted") { const e = new Error(`Permission to read "${dir.name}" was not granted.`); e.code = "permission"; throw e; }
  const files = [];
  for await (const f of walk(dir.handle)) files.push(f);
  const subsByDir = new Map();
  for (const f of files) if (SUB_RE.test(f.entry.name)) { if (!subsByDir.has(f.dir)) subsByDir.set(f.dir, []); subsByDir.get(f.dir).push(f.entry); }
  // Sidecar files (Kodi / Plex / Jellyfin style): posters and .nfo metadata.
  const sideByDir = new Map();
  for (const f of files) if (/\.(jpe?g|png|webp|nfo)$/i.test(f.entry.name)) { if (!sideByDir.has(f.dir)) sideByDir.set(f.dir, []); sideByDir.get(f.dir).push(f.entry); }
  const existing = (await list()).filter((r) => r.dirId === dir.id);
  const byPath = new Map(existing.map((r) => [r.path, r]));
  const seen = new Set();
  const added = [];
  const vids = files.filter((f) => VIDEO_RE.test(f.entry.name));
  let i = 0;
  for (const f of vids) {
    onProgress && onProgress(++i, vids.length);
    seen.add(f.path);
    const old = byPath.get(f.path);
    let file;
    try { file = await f.entry.getFile(); } catch { continue; }
    if (old && old.size === file.size && old.lastModified === file.lastModified) {
      let dirty = false;
      if (!old.subs || !old.subs.length) {
        const subs = await subsFor(file.name, subsByDir.get(f.dir) || []);
        if (subs.length) { old.subs = subs; dirty = true; }
      }
      if (old.sideSig !== sideSig(sideByDir.get(f.dir))) { Object.assign(old, await sidecarsFor(file.name, f.dir, sideByDir.get(f.dir) || [])); dirty = true; }
      if (dirty) await db.put("videos", old.id, old);
      session.set(old.id, file);
      continue;
    }
    const rec = {
      ...(old || {}), id: old ? old.id : dir.id + ":" + uid(), name: file.name, title: old ? old.title : prettyTitle(file.name), size: file.size,
      type: file.type || "", lastModified: file.lastModified, added: old ? old.added : Date.now(), folder: dir.name + (f.dir ? "/" + f.dir : ""),
      dirId: dir.id, path: f.path, handle: f.entry, subs: await subsFor(file.name, subsByDir.get(f.dir) || []),
      duration: 0, width: 0, height: 0, thumb: null,
      ...(await sidecarsFor(file.name, f.dir, sideByDir.get(f.dir) || [])),
    };
    session.set(rec.id, file);
    await db.put("videos", rec.id, rec);
    added.push(rec);
  }
  for (const r of existing) if (!seen.has(r.path)) { await db.del("videos", r.id); revoke(r.id); }
  dir.scanned = Date.now();
  dir.count = vids.length;
  await db.put("dirs", dir.id, dir);
  changed();
  queueThumbs(added);
  return { added, total: vids.length, dir };
}

// Poster image and .nfo for a video from the files next to it.
const sideSig = (entries = []) => entries.map((e) => e.name).sort().join("|");
async function sidecarsFor(videoName, dirPath, entries) {
  const names = entries.map((e) => e.name);
  const out = { sideSig: sideSig(entries), art: null, nfo: null };
  const ep = parseEpisode(videoName, dirPath);
  const img = posterFor(videoName, names, { season: ep ? ep.season : null });
  if (img) {
    try { const f = await entries.find((e) => e.name === img).getFile(); if (f.size < 4e6) out.art = f.slice(0, f.size, f.type || "image/jpeg"); } catch {}
  }
  const nfo = nfoFor(videoName, names);
  if (nfo) {
    try { const f = await entries.find((e) => e.name === nfo).getFile(); if (f.size < 2e5) out.nfo = parseNFO(await f.text()); } catch {}
  }
  return out;
}

// Folder watch: rescan saved folders that already have permission (no prompt)
// when they haven't been scanned for a while, and when the browser can tell us
// something changed (FileSystemObserver, Chromium).
export async function autoRescan({ maxAgeMin = 30 } = {}) {
  let n = 0;
  for (const d of await dirs()) {
    if (Date.now() - (d.scanned || 0) < maxAgeMin * 60000) continue;
    if ((await dirPermission(d).catch(() => "denied")) !== "granted") continue;
    try { const r = await scanDir(d); n += r.added.length; } catch {}
  }
  return n;
}
const observers = new Map();
export async function watchDirs(onRescan) {
  if (typeof window === "undefined" || !("FileSystemObserver" in window)) return false;
  for (const d of await dirs()) {
    if (observers.has(d.id)) continue;
    if ((await dirPermission(d).catch(() => "denied")) !== "granted") continue;
    let t = 0;
    try {
      // eslint-disable-next-line no-undef
      const obs = new FileSystemObserver(() => { clearTimeout(t); t = setTimeout(async () => { try { const r = await scanDir(d); if (onRescan) onRescan(d, r); } catch {} }, 4000); });
      await obs.observe(d.handle, { recursive: true });
      observers.set(d.id, obs);
    } catch {}
  }
  return true;
}

export async function removeDir(id) {
  for (const r of (await list()).filter((r) => r.dirId === id)) { await db.del("videos", r.id); revoke(r.id); }
  await db.del("dirs", id);
  changed();
}
export async function remove(id) { await db.del("videos", id); session.delete(id); revoke(id); changed(); }
export async function update(id, patch) { const r = await get(id); if (!r) return; Object.assign(r, patch); await db.put("videos", id, r); changed([id]); return r; }
export async function addSubtitle(id, file) {
  const r = await get(id);
  if (!r) return;
  const vtt = toVtt(await file.text(), file.name);
  const info = subInfoFromName(file.name, baseName(r.name));
  r.subs = [...(r.subs || []).filter((s) => s.name !== file.name), { label: info.lang ? info.label : baseName(file.name), lang: info.lang, name: file.name, vtt }];
  await db.put("videos", id, r);
  changed();
  return r;
}

/* -------------------------------------------------------- file access */

// -> File, or throws { code: "permission", dir } / { code: "missing" }
export async function fileFor(rec) {
  if (session.has(rec.id)) return session.get(rec.id);
  if (rec.handle) {
    if (rec.dirId) {
      const dir = await db.get("dirs", rec.dirId);
      if (dir && (await dirPermission(dir)) !== "granted") { const e = new Error(`Allow access to the folder "${dir.name}" to play this.`); e.code = "permission"; e.dir = dir; throw e; }
    } else if (rec.handle.queryPermission && (await rec.handle.queryPermission({ mode: "read" })) !== "granted") {
      if ((await rec.handle.requestPermission({ mode: "read" }).catch(() => "denied")) !== "granted") { const e = new Error("Allow access to this file to play it."); e.code = "permission-file"; throw e; }
    }
    try { const f = await rec.handle.getFile(); session.set(rec.id, f); return f; }
    catch { const e = new Error("The file was moved or deleted. Re-scan the folder or import it again."); e.code = "missing"; throw e; }
  }
  if (rec.blob) return rec.blob;
  const e = new Error("This video was too large to keep a copy of. Pick the file again to re-link it."); e.code = "missing"; throw e;
}
export async function urlFor(rec) {
  if (urls.has(rec.id)) return urls.get(rec.id);
  const f = await fileFor(rec);
  const u = URL.createObjectURL(f);
  urls.set(rec.id, u);
  return u;
}
function revoke(id) { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } revokeThumb(id); }
export const isAvailable = (rec) => session.has(rec.id) || !!rec.blob || !!rec.handle;

/* ----------------------------------------------------------- thumbnails */

// Reads duration/size and grabs a frame at ~10%. Resolves even on failure.
// Recorder WebM files may report an infinite duration: store 0 instead.
const fin = (d) => (isFinite(d) && d > 0 ? d : 0);
export function probe(file, { width = 480 } = {}) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (out) => {
      if (done) return; done = true;
      clearTimeout(timer);
      v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url);
      resolve(out);
    };
    const timer = setTimeout(() => finish({ duration: fin(v.duration), width: v.videoWidth, height: v.videoHeight, thumb: null, playable: !!v.videoWidth }), 15000);
    v.muted = true; v.preload = "auto"; v.playsInline = true;
    v.addEventListener("error", () => finish({ duration: 0, width: 0, height: 0, thumb: null, playable: false }));
    // Recorder WebM (screen recordings, editor exports) has no duration in its
    // header: seeking far past the end makes the browser work it out.
    let measuring = false;
    const toThumb = () => {
      const d = fin(v.duration);
      try { v.currentTime = d ? Math.min(d * 0.1, 600) : 1; } catch { finish({ duration: d, width: v.videoWidth, height: v.videoHeight, thumb: null, playable: true }); }
    };
    v.addEventListener("loadedmetadata", () => {
      const d = isFinite(v.duration) ? v.duration : 0;
      if (!v.videoWidth) { finish({ duration: d, width: 0, height: 0, thumb: null, playable: d > 0 ? "audio" : false }); return; }
      if (v.duration === Infinity) { measuring = true; try { v.currentTime = 1e9; return; } catch { measuring = false; } }
      toThumb();
    });
    v.addEventListener("seeked", () => {
      if (done) return;
      if (measuring) { measuring = false; toThumb(); return; }
      const c = document.createElement("canvas");
      const ar = v.videoWidth / v.videoHeight;
      c.width = Math.min(width, v.videoWidth); c.height = Math.round(c.width / ar);
      try {
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => finish({ duration: fin(v.duration), width: v.videoWidth, height: v.videoHeight, thumb: b, playable: true }), "image/jpeg", 0.8);
      } catch { finish({ duration: fin(v.duration), width: v.videoWidth, height: v.videoHeight, thumb: null, playable: true }); }
    });
    v.src = url;
  });
}

const queue = [];
let running = false;
export const thumbsPending = () => queue.length + (running ? 1 : 0);
export function queueThumbs(recs) {
  for (const r of recs) if (!r.thumb && !queue.includes(r.id)) queue.push(r.id);
  runQueue();
}
async function runQueue() {
  if (running) return;
  running = true;
  while (queue.length) {
    const id = queue.shift();
    try {
      const r = await get(id);
      if (!r || r.thumb) continue;
      let f;
      try { f = await fileFor(r); } catch { continue; }
      const p = await probe(f);
      const cur = await get(id);
      if (!cur) continue;
      Object.assign(cur, { duration: p.duration || cur.duration, width: p.width, height: p.height, thumb: p.thumb, playable: p.playable, probed: true });
      await db.put("videos", id, cur);
      changed([id]);
    } catch {}
  }
  running = false;
}

// Re-probe anything without metadata (e.g. after permission was granted).
export async function refreshMissingThumbs() {
  const all = await list();
  queueThumbs(all.filter((r) => !r.probed && isAvailable(r)));
}

// id -> { k, url }: one object URL per video, revoked when the picture
// changes or the video is removed (they used to pile up for the session).
const thumbURLs = new Map();
export function thumbURL(rec) {
  const img = rec.art || rec.thumb; // a sidecar poster wins over the generated frame
  if (!img) return "";
  const k = (rec.art ? "a" : "t") + img.size;
  const cur = thumbURLs.get(rec.id);
  if (cur && cur.k === k) return cur.url;
  if (cur) URL.revokeObjectURL(cur.url);
  const url = URL.createObjectURL(img);
  thumbURLs.set(rec.id, { k, url });
  return url;
}
function revokeThumb(id) { const cur = thumbURLs.get(id); if (cur) { URL.revokeObjectURL(cur.url); thumbURLs.delete(id); } }

// noPoster: leave the picture out (big grids add it lazily, see vgrid.js lazyArt).
export function toCard(rec, { noPoster = false } = {}) {
  return {
    source: "local", id: rec.id, title: (rec.nfo && rec.nfo.title) || rec.title || rec.name, poster: noPoster ? "" : thumbURL(rec), ratio: "16/9", runtime: rec.duration || 0,
    sub: [rec.nfo && rec.nfo.year, rec.nfo && rec.nfo.rating, rec.height ? rec.height + "p" : "", rec.folder].filter(Boolean).join(" · "), year: (rec.nfo && rec.nfo.year) || "",
    type: "video", description: (rec.nfo && rec.nfo.plot) || "", rating: (rec.nfo && rec.nfo.rating) || "",
  };
}

// Ask the browser not to evict our stored copies.
export async function persist() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch { return false; } }
