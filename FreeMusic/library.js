// Your own music: importing files/folders, the IndexedDB library, cover art,
// folder handles with re-scan, playlists (M3U / M3U8 / PLS / XSPF / JSON import
// + export), CUE sheets (one file, many tracks), your own cover art, and
// compilation albums (many artists, no album artist) kept together.
import { uid, toast, pickFiles, downloadBlob, h, dialog } from "../core/core.js";
import { db, dbBatch, emit, hashStr, snapshot, collator, norm, liked, on, isQuotaError, storageFullToast } from "./store.js";
import { parseTags, guessFromPath, isAudioFile } from "./tags.js";
import { toXSPF, parseXSPF, parseCUE, cueTracks, parseM3U, parsePLS, MAX_PLAYLIST_BYTES, MAX_PLAYLIST_ENTRIES } from "./formats.js";
import { cleanImportedTrack } from "./safety.js";
// The text parsers live in formats.js (pure, tested in Node); radio.js imports them from here.
export { parseM3U, parsePLS };

/* ------------------------------------------------------------ the library */
let lib = null; // Map id -> track
let libP = null;
export function loadLibrary() {
  if (lib) return Promise.resolve(lib);
  return libP || (libP = db.all("tracks").then((all) => { lib = new Map(all.map((t) => [t.id, t])); findComps(); return lib; })
    .catch(() => { lib = new Map(); return lib; }));
}
export const libraryTracks = async () => [...(await loadLibrary()).values()];
export const libraryTrack = async (id) => (await loadLibrary()).get(id);
export const libraryLoaded = () => lib;

// Compilations: an album in one folder with 3+ different artists and no album
// artist tag is shown once, under "Various artists".
let comps = new Set();
const dirOf = (t) => String(t.path || "").replace(/[^/]*$/, "");
const compKey = (t) => (t.dirId || "") + "\u0001" + dirOf(t) + "\u0001" + norm(t.album);
function findComps() {
  const m = new Map();
  if (lib) for (const t of lib.values()) {
    if (t.albumArtist || !t.album || t.fileId) continue;
    const k = compKey(t);
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(norm(t.artist));
  }
  comps = new Set([...m].filter(([, a]) => a.size >= 3).map(([k]) => k));
  compVer++;
}
on("library", findComps);
// Album grouping runs over the whole library (20,000 songs) on several screens;
// each track's compilation flag and album key are worked out once per
// library change (records are replaced, not mutated, when tags change).
let compVer = 0;
const albumMemo = new WeakMap(); // track -> { v, comp, artist, key }
function albumInfo(t) {
  let m = albumMemo.get(t);
  if (m && m.v === compVer) return m;
  const comp = /^various( artists)?$/i.test(t.albumArtist || "") || (!t.albumArtist && !!t.album && comps.has(compKey(t)));
  const artist = t.albumArtist || (comp ? "Various artists" : t.artist) || "Unknown artist";
  m = { v: compVer, comp, artist, key: encodeURIComponent(artist + "\u0001" + (t.album || "Unknown album")) };
  albumMemo.set(t, m);
  return m;
}
export const isCompilation = (t) => !!t && albumInfo(t).comp;
export const albumArtistOf = (t) => albumInfo(t).artist;
export const albumKey = (t) => albumInfo(t).key;
export function albumsOf(tracks) {
  const m = new Map();
  for (const t of tracks) {
    const k = albumKey(t);
    let a = m.get(k);
    if (!a) m.set(k, a = { key: k, title: t.album || "Unknown album", artist: albumArtistOf(t), compilation: isCompilation(t), tracks: [], year: "", artId: null, added: 0 });
    a.tracks.push(t);
    if (!a.artId && t.artId) a.artId = t.artId;
    if (!a.year && t.year) a.year = t.year;
    a.added = Math.max(a.added, t.added || 0);
  }
  for (const a of m.values()) a.tracks.sort(byDiscTrack);
  return [...m.values()];
}
export function artistsOf(tracks) {
  const m = new Map();
  for (const t of tracks) {
    const name = t.artist || "Unknown artist";
    const k = norm(name);
    let a = m.get(k);
    if (!a) m.set(k, a = { name, tracks: [], albums: new Set(), artId: null });
    a.tracks.push(t);
    if (t.album) a.albums.add(t.album);
    if (!a.artId && t.artId) a.artId = t.artId;
  }
  return [...m.values()];
}
export const byDiscTrack = (a, b) => (a.disc || 0) - (b.disc || 0) || (a.track || 0) - (b.track || 0) || collator.compare(a.path || a.title, b.path || b.title);

/* -------------------------------------------------------------- cover art */
const artUrls = new Map();
export async function artURL(artId) {
  if (!artId) return null;
  if (artUrls.has(artId)) return artUrls.get(artId);
  const p = db.get("art", artId).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null);
  artUrls.set(artId, p);
  return p;
}
async function saveArt(pic) {
  if (!pic || !pic.data || pic.data.length < 32) return null;
  const d = pic.data;
  let sample = d.length + ":";
  const step = Math.max(1, Math.floor(d.length / 512));
  for (let i = 0; i < d.length; i += step) sample += String.fromCharCode(d[i]);
  const id = "art" + hashStr(sample);
  const exists = await db.get("art", id).catch(() => null);
  if (!exists) await db.put("art", id, new Blob([d], { type: pic.mime || "image/jpeg" }));
  return id;
}

/* ----------------------------------------------------------------- import */
const toInt = (v) => { const n = parseInt(String(v || "").split("/")[0], 10); return isNaN(n) ? null : n; };
async function buildRecord(file, { id, path, dirId, source }) {
  const tags = await parseTags(file);
  const guess = guessFromPath(path || file.name);
  const art = await saveArt(tags.picture).catch(() => null);
  return {
    id, kind: "local", source, dirId: dirId || null, path: path || file.name, name: file.name,
    title: tags.title || guess.title || file.name, artist: tags.artist || guess.artist || "Unknown artist",
    album: tags.album || guess.album || "", albumArtist: tags.albumArtist || "", genre: tags.genre || "",
    year: tags.year || "", track: toInt(tags.track || guess.track), disc: toInt(tags.disc),
    duration: tags.duration || 0, lyrics: tags.lyrics ? tags.lyrics.slice(0, 20000) : "", artId: art,
    size: file.size, mtime: file.lastModified || 0, type: file.type || "", added: Date.now(),
    ...(tags.rgTrack != null ? { rgTrack: tags.rgTrack } : {}), ...(tags.rgAlbum != null ? { rgAlbum: tags.rgAlbum } : {}),
  };
}

// A progress sheet for long imports. Returns { set(done, total, label), close() }.
function progressSheet(title) {
  const bar = h("progress", { max: 1, value: 0, style: "width:100%" });
  const label = h("p.muted.small", "Starting…");
  let closer, cancelled = false;
  // Only show the sheet when the work takes a moment.
  const timer = setTimeout(() => {
    dialog({ title, body: h("div.stack", bar, label), actions: [{ label: "Run in background", value: undefined }], onOpen: (_, c) => { closer = c; } })
      .then(() => { cancelled = true; });
  }, 700);
  return {
    set(done, total, text) { bar.max = total || 1; bar.value = done; label.textContent = text || `${done} of ${total}`; },
    close() { clearTimeout(timer); if (!cancelled && closer) closer(); },
  };
}

async function persistStorage() { try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {} }

// Import plain File objects (from a file picker, folder input or drag & drop).
// The audio data is copied into IndexedDB so it survives reloads and works offline.
export async function importFiles(files) {
  const lrcs = files.filter((f) => /\.lrc$/i.test(f.name));
  files = files.filter((f) => isAudioFile(f.name, f.type));
  if (!files.length && lrcs.length) { const { sidecarsFromFiles } = await import("./sidecar.js"); await sidecarsFromFiles(lrcs, await libraryTracks()); return 0; }
  if (!files.length) { toast("No audio files found there."); return 0; }
  await persistStorage();
  const L = await loadLibrary();
  const ui = progressSheet(`Importing ${files.length} file${files.length === 1 ? "" : "s"}`);
  let added = 0, failed = 0, batch = [], full = false;
  const flush = async () => {
    if (!batch.length) return;
    // Audio first: a song record never points at audio that didn't fit.
    await db.putMany("files", batch.map((r) => [r.id, { blob: r._file }]));
    await db.putMany("tracks", batch.map((r) => [r.id, r]));
    for (const r of batch) { delete r._file; L.set(r.id, r); }
    batch = [];
    emit("library");
  };
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const path = f.webkitRelativePath || f.name;
    const id = "l:" + hashStr(path + "|" + f.size + "|" + f.lastModified);
    ui.set(i, files.length, `Reading ${f.name}`);
    if (L.has(id)) continue;
    try {
      const rec = await buildRecord(f, { id, path, source: "file" });
      rec._file = f;
      batch.push(rec);
      added++;
      if (batch.length >= 20) await flush();
    } catch (e) {
      if (isQuotaError(e)) { full = true; added -= batch.length; batch = []; break; }
      failed++;
    }
  }
  if (!full) {
    try { await flush(); }
    catch (e) { if (isQuotaError(e)) { full = true; added -= batch.length; } else toast("Couldn't save to the library: " + (e && e.message || e)); batch = []; }
  }
  ui.close();
  if (full) {
    storageFullToast(added > 0 ? `Added ${added} song${added === 1 ? "" : "s"}, then storage ran out` : "Songs couldn't be copied");
    if (canPickFolder()) setTimeout(() => toast("Tip: “Add a folder” links your music instead of copying it, so it takes almost no space.", { ms: 9000 }), 1200);
  } else toast(added ? `Added ${added} song${added === 1 ? "" : "s"} to your library${failed ? ` (${failed} couldn't be read)` : ""}.` : failed ? `${failed} file${failed === 1 ? "" : "s"} couldn't be read.` : "Those songs are already in your library.");
  backfillDurations();
  // .lrc lyric files picked or dropped together with the songs.
  if (lrcs.length) import("./sidecar.js").then(async (m) => m.sidecarsFromFiles(lrcs, [...L.values()], { quiet: false })).catch(() => {});
  return added;
}

export const canPickFolder = () => "showDirectoryPicker" in window;

// Folder via the File System Access API: we keep the folder handle (not a
// copy of the files) and can re-scan it later.
export async function addFolder() {
  if (!canPickFolder()) {
    const files = await pickFiles({ directory: true, multiple: true });
    if (files.length) await importFiles(files);
    return;
  }
  let handle;
  try { handle = await window.showDirectoryPicker({ id: "freemusic", mode: "read" }); }
  catch (e) { if (e.name !== "AbortError") toast("Couldn't open that folder."); return; }
  const dirs = await db.all("dirs");
  for (const d of dirs) {
    try { if (await d.handle.isSameEntry(handle)) { toast(`"${d.name}" is already in your library. Re-scanning it.`); return rescanFolder(d.id); } } catch {}
  }
  const rec = { id: "d" + uid(), name: handle.name, handle, added: Date.now() };
  await db.put("dirs", rec.id, rec);
  await persistStorage();
  emit("dirs");
  return rescanFolder(rec.id);
}
export const folders = () => db.all("dirs").catch(() => []);

export async function ensurePermission(handle, ask = true) {
  if (!handle || !handle.queryPermission) return true;
  const o = { mode: "read" };
  if ((await handle.queryPermission(o)) === "granted") return true;
  if (!ask) return false;
  try { return (await handle.requestPermission(o)) === "granted"; } catch { return false; }
}

async function* walk(dir, prefix = "") {
  for await (const entry of dir.values()) {
    if (entry.kind === "directory") { if (!entry.name.startsWith(".")) yield* walk(entry, prefix + entry.name + "/"); }
    else if (isAudioFile(entry.name)) yield { path: prefix + entry.name, handle: entry };
  }
}

// quiet: background re-scan of a watched folder (no prompt, no progress sheet,
// a toast only when something changed).
export async function rescanFolder(dirId, { quiet = false } = {}) {
  const d = await db.get("dirs", dirId);
  if (!d) return;
  if (!(await ensurePermission(d.handle, !quiet))) { if (!quiet) toast(`FreeMusic needs permission to read "${d.name}".`); return; }
  const L = await loadLibrary();
  const ui = quiet ? { set() {}, close() {} } : progressSheet(`Scanning "${d.name}"`);
  const seen = new Set();
  let added = 0, updated = 0, n = 0, batch = [];
  const flush = async () => {
    if (!batch.length) return;
    await db.putMany("tracks", batch.map((r) => [r.id, r]));
    await db.putMany("files", batch.map((r) => [r.id, { handle: r._handle }]));
    for (const r of batch) { delete r._handle; L.set(r.id, r); }
    batch = [];
    emit("library");
  };
  try {
    for await (const { path, handle } of walk(d.handle, d.name + "/")) {
      const id = "l:" + hashStr(dirId + "/" + path);
      seen.add(id);
      ui.set(++n, n + 1, `Found ${n} songs… ${path}`);
      let file;
      try { file = await handle.getFile(); } catch { continue; }
      const old = L.get(id);
      if (old && old.size === file.size && old.mtime === file.lastModified) continue;
      try {
        const rec = await buildRecord(file, { id, path, dirId, source: "handle" });
        if (old) {
          rec.added = old.added; updated++;
          // Keep what the user edited in the tag editor, the found cover and the measured BPM.
          if (old.tagEdits) Object.assign(rec, old.tagEdits, { tagEdits: old.tagEdits });
          if (!rec.artId && old.artId) rec.artId = old.artId;
          if (old.bpm) rec.bpm = old.bpm;
        } else added++;
        rec._handle = handle;
        batch.push(rec);
        if (batch.length >= 200) await flush(); // fewer, bigger transactions (and fewer list redraws)
      } catch {}
    }
    await flush();
  } catch (e) {
    toast("Scanning stopped: " + (e && e.message || e));
  }
  const gone = [...L.values()].filter((t) => t.dirId === dirId && !seen.has(t.id)).map((t) => t.id);
  if (gone.length) await removeTracks(gone, { quiet: true });
  await db.put("dirs", dirId, { ...d, scanned: Date.now(), count: seen.size });
  ui.close();
  emit("dirs");
  if (!quiet || added || updated || gone.length) toast(`"${d.name}": ${added} new, ${updated} updated${gone.length ? `, ${gone.length} removed` : ""}. ${seen.size} songs in total.`);
  backfillDurations();
  // Synced lyrics from .lrc files next to the songs.
  import("./sidecar.js").then((m) => m.sidecarsForFolder(d, [...L.values()], { quiet })).catch(() => {});
}

export async function removeFolder(dirId) {
  const L = await loadLibrary();
  const ids = [...L.values()].filter((t) => t.dirId === dirId).map((t) => t.id);
  await removeTracks(ids, { quiet: true });
  await db.del("dirs", dirId);
  emit("dirs");
}

export async function removeTracks(ids, { quiet } = {}) {
  const L = await loadLibrary();
  // One transaction per 1000 songs instead of two per song.
  await dbBatch(ids.flatMap((id) => [["tracks", "del", id], ["files", "del", id]]));
  for (const id of ids) L.delete(id);
  await pruneArt();
  emit("library");
  if (!quiet) toast(`Removed ${ids.length} song${ids.length === 1 ? "" : "s"} from your library.`);
}
async function pruneArt() {
  const used = new Set([...(await loadLibrary()).values()].map((t) => t.artId).filter(Boolean));
  const gone = (await db.keys("art")).filter((k) => !used.has(k));
  await dbBatch(gone.map((k) => ["art", "del", k]));
  for (const k of gone) dropArtURL(k);
}
// Cover URLs are cached per art id; free the Blob URL when the cover goes.
function dropArtURL(k) {
  const p = artUrls.get(k);
  artUrls.delete(k);
  if (p) p.then((u) => { if (u) URL.revokeObjectURL(u); });
}
export async function clearLibrary() {
  for (const s of ["tracks", "files", "art", "dirs"]) await db.clear(s);
  lib = new Map();
  for (const k of [...artUrls.keys()]) dropArtURL(k);
  emit("library"); emit("dirs");
}

// Get a playable File for a local track (asks for folder permission again
// after a reload when needed; that needs a user gesture, so callers pass `ask`).
export async function localFile(t, ask = true) {
  const rec = await db.get("files", t.fileId || t.id); // CUE slices point at the song holding the audio
  if (!rec) throw Object.assign(new Error("This song is no longer in your library."), { code: "missing" });
  if (rec.blob) return rec.blob;
  if (rec.handle) {
    if (!(await ensurePermission(rec.handle, false))) {
      const d = t.dirId && (await db.get("dirs", t.dirId));
      const ok = ask && (await ensurePermission(d ? d.handle : rec.handle, true));
      if (!ok) throw Object.assign(new Error(`Allow FreeMusic to read "${d ? d.name : "your music folder"}" to play this.`), { code: "permission" });
    }
    try { return await rec.handle.getFile(); }
    catch { throw Object.assign(new Error("The file was moved or deleted. Re-scan the folder."), { code: "missing" }); }
  }
  throw Object.assign(new Error("No audio data for this song."), { code: "missing" });
}

// Fill in missing durations by reading metadata in the background.
let backfilling = false;
export async function backfillDurations() {
  if (backfilling) return;
  backfilling = true;
  try {
    const L = await loadLibrary();
    const todo = [...L.values()].filter((t) => !t.duration && !t.noDuration).slice(0, 400);
    // Written 50 at a time (one transaction each), not one transaction per song.
    let pending = [];
    const flush = async () => { if (pending.length) { const p = pending; pending = []; await db.putMany("tracks", p).catch(() => {}); } };
    for (const t of todo) {
      let url;
      try {
        const f = await localFile(t, false);
        url = URL.createObjectURL(f);
        const d = await new Promise((res) => {
          const a = new Audio();
          const done = (v) => { a.removeAttribute("src"); a.load(); res(v); };
          a.preload = "metadata";
          a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0);
          a.onerror = () => done(0);
          setTimeout(() => done(0), 8000);
          a.src = url;
        });
        const rec = { ...t, duration: d, noDuration: !d };
        L.set(t.id, rec);
        pending.push([t.id, rec]);
        if (pending.length >= 50) await flush();
      } catch { /* permission or missing: try again another time */ }
      finally { if (url) URL.revokeObjectURL(url); }
    }
    await flush();
    if (todo.length) emit("library");
  } finally { backfilling = false; }
}

// The player reports the real length once it knows it; keep the library in sync.
export async function fixDuration(id, d) {
  const L = await loadLibrary();
  const t = L.get(id);
  if (!t || !isFinite(d) || d <= 0 || Math.abs((t.duration || 0) - d) < 2) return;
  const rec = { ...t, duration: d, noDuration: false };
  L.set(id, rec);
  await db.put("tracks", id, rec).catch(() => {});
}

export async function storageInfo() {
  try {
    const e = await navigator.storage.estimate();
    return { usage: e.usage || 0, quota: e.quota || 0 };
  } catch { return null; }
}

/* -------------------------------------------------------------- playlists */
export const playlists = {
  async all() { return (await db.all("playlists").catch(() => [])).sort((a, b) => (b.updated || 0) - (a.updated || 0)); },
  get: (id) => db.get("playlists", id),
  async create(name, tracks = []) {
    const p = { id: "p" + uid(), name: name.trim() || "New playlist", tracks: tracks.map(snapshot), created: Date.now(), updated: Date.now() };
    await db.put("playlists", p.id, p);
    emit("playlists");
    return p;
  },
  async save(p) { p.updated = Date.now(); await db.put("playlists", p.id, p); emit("playlists", p.id); return p; },
  async rename(id, name) { const p = await db.get("playlists", id); if (p) { p.name = name.trim() || p.name; await playlists.save(p); } },
  async remove(id) { await db.del("playlists", id); emit("playlists"); },
  async add(id, tracks) {
    const p = await db.get("playlists", id);
    if (!p) return 0;
    const have = new Set(p.tracks.map((t) => t.id));
    const fresh = tracks.filter((t) => !have.has(t.id)).map(snapshot);
    p.tracks.push(...fresh);
    await playlists.save(p);
    return fresh.length;
  },
  async removeAt(id, index) { const p = await db.get("playlists", id); if (p) { p.tracks.splice(index, 1); await playlists.save(p); } },
  async move(id, from, to) {
    const p = await db.get("playlists", id);
    if (!p) return;
    const [t] = p.tracks.splice(from, 1);
    p.tracks.splice(to, 0, t);
    await playlists.save(p);
  },
};

const safeName = (s) => String(s || "playlist").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
function trackLocation(t) {
  if (t.kind === "local") return t.path || t.name || t.title;
  return t.src || (t.station && t.station.url_resolved) || "";
}
export function toM3U(name, tracks) {
  const lines = ["#EXTM3U", "#PLAYLIST:" + name];
  for (const t of tracks) {
    lines.push(`#EXTINF:${Math.round(t.duration || -1)},${t.kind === "radio" ? t.title : (t.artist ? t.artist + " - " : "") + t.title}`);
    lines.push(trackLocation(t));
  }
  return lines.join("\n") + "\n";
}
// PLS (classic desktop player / internet radio playlists), the other format radio sites hand out.
export function toPLS(tracks) {
  const lines = ["[playlist]"];
  tracks.forEach((t, i) => {
    const n = i + 1;
    lines.push(`File${n}=${trackLocation(t)}`, `Title${n}=${t.kind === "radio" ? t.title : (t.artist ? t.artist + " - " : "") + t.title}`, `Length${n}=${t.duration ? Math.round(t.duration) : -1}`);
  });
  lines.push(`NumberOfEntries=${tracks.length}`, "Version=2");
  return lines.join("\n") + "\n";
}
export function exportPlaylist(name, tracks, format) {
  if (format === "pls") { downloadBlob(new Blob([toPLS(tracks)], { type: "audio/x-scpls" }), safeName(name) + ".pls"); return; }
  if (format === "xspf") {
    const items = tracks.map((t) => ({ location: trackLocation(t), title: t.title, creator: t.kind === "radio" ? "" : t.artist, album: t.album, duration: t.duration, image: /^https:/.test(t.art || "") ? t.art : "" }));
    downloadBlob(new Blob([toXSPF(name, items)], { type: "application/xspf+xml" }), safeName(name) + ".xspf");
    return;
  }
  if (format === "json") {
    const data = { format: "freemusic-playlist", version: 1, name, exported: new Date().toISOString(), tracks: tracks.map(snapshot) };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), safeName(name) + ".json");
  } else {
    downloadBlob(new Blob([toM3U(name, tracks)], { type: "audio/x-mpegurl" }), safeName(name) + ".m3u8");
  }
}

// Library lookups for a playlist import, built once per file (a 10,000-line
// playlist against a big library used to scan the whole library per line).
function libraryIndex(L) {
  const byPath = new Map(), bySuffix = new Map(), byName = new Map(), byTitle = new Map();
  for (const t of L.values()) {
    const tp = norm(t.path);
    if (tp && !byPath.has(tp)) byPath.set(tp, t);
    // Every tail of the path ("b/c.mp3", "c.mp3"): the playlist may name less of it.
    const segs = tp.split("/");
    for (let i = 1; i < segs.length; i++) { const k = segs.slice(i).join("/"); if (!bySuffix.has(k)) bySuffix.set(k, t); }
    const nm = norm(t.name);
    if (nm && !byName.has(nm)) byName.set(nm, t);
    const tt = norm(t.title);
    if (tt) { if (!byTitle.has(tt)) byTitle.set(tt, []); byTitle.get(tt).push(t); }
  }
  return { byPath, bySuffix, byName, byTitle };
}
// Resolve one M3U entry to a track: archive.org downloads, other web streams,
// or a song from the local library matched by path / file name.
async function resolveEntry(loc, info, idx) {
  let title = info.title || "", artist = info.artist || "";
  const ia = /^https?:\/\/(?:www\.)?archive\.org\/download\/([^/]+)\/([^?#]+)$/i.exec(loc);
  if (ia) {
    let ident, file;
    try { ident = decodeURIComponent(ia[1]); file = ia[2].split("/").map(decodeURIComponent).join("/"); } catch { return null; } // broken %-escapes
    return { id: "a:" + ident + "/" + file, kind: "archive", ident, file, title: title || file.replace(/\.[^.]+$/, ""), artist, album: ident,
      duration: info.duration > 0 ? info.duration : 0, art: `https://archive.org/services/img/${encodeURIComponent(ident)}`, src: loc };
  }
  if (/^https?:\/\//i.test(loc)) {
    let host = "";
    try { host = new URL(loc).hostname; } catch { return null; } // "http://[" and other broken addresses
    return { id: "u:" + hashStr(loc), kind: "url", title: title || loc.split("/").pop() || loc, artist: artist || host, src: loc, duration: info.duration > 0 ? info.duration : 0 };
  }
  if (!idx) idx = libraryIndex(await loadLibrary());
  const p = norm(loc.replace(/\\/g, "/").replace(/^file:\/\/\/?/i, ""));
  const segs = p.split("/");
  const base = segs[segs.length - 1];
  // Same path, the library path ends with the playlist's, or the playlist's ends with the library's.
  let best = idx.byPath.get(p) || idx.bySuffix.get(p) || null;
  for (let i = 1; !best && i < segs.length; i++) best = idx.byPath.get(segs.slice(i).join("/")) || null;
  if (!best) best = idx.byName.get(base) || null;
  if (!best && title) best = (idx.byTitle.get(norm(title)) || []).find((t) => !artist || norm(t.artist) === norm(artist)) || null;
  return best ? snapshot(best) : null;
}
// Import a playlist file: picked by the user, or handed over by the OS
// (file handlers / share target) as `file`.
export async function importPlaylistFile(file) {
  if (!file) [file] = await pickFiles({ accept: ".m3u,.m3u8,.pls,.xspf,.cue,.json,audio/x-mpegurl,audio/x-scpls,application/xspf+xml,application/json", multiple: false });
  if (!file) return null;
  if (/\.cue$/i.test(file.name)) return importCue(file);
  // Real playlists are kilobytes; the parsers read at most MAX_PLAYLIST_BYTES anyway.
  if (file.size > MAX_PLAYLIST_BYTES * 4) { toast("That file is too big to be a playlist."); return null; }
  const text = await file.text();
  const base = file.name.replace(/\.[^.]+$/, "");
  let name = base, tracks = [], skipped = 0;
  if (/\.json$/i.test(file.name) || text.trim().startsWith("{")) {
    let j;
    try { j = JSON.parse(text); } catch { toast("That file isn't valid JSON."); return null; }
    const list = Array.isArray(j) ? j : j && j.tracks;
    if (!Array.isArray(list)) { toast("That JSON file isn't a FreeMusic playlist."); return null; }
    name = (j && typeof j.name === "string" && j.name.slice(0, 200)) || base;
    const L = await loadLibrary();
    const idx = libraryIndex(L);
    for (const t of list.slice(0, MAX_PLAYLIST_ENTRIES)) {
      if (!t || typeof t !== "object" || !t.id || !t.kind || !t.title) { skipped++; continue; }
      if (t.kind === "local") {
        const hit = (typeof t.id === "string" && L.get(t.id)) || (idx.byTitle.get(norm(String(t.title))) || []).find((x) => norm(x.artist) === norm(String(t.artist || "")));
        if (hit) tracks.push(snapshot(hit)); else skipped++;
      } else {
        const c = cleanImportedTrack(t);
        if (c) tracks.push(snapshot(c)); else skipped++;
      }
    }
  } else {
    // Sniff the format from the start of the file only (a regex over all of it can crawl).
    const head = text.slice(0, 4096);
    const m = /\.xspf$/i.test(file.name) || /<playlist[\s>][\s\S]*xspf/i.test(head) ? parseXSPF(text) : /\.pls$/i.test(file.name) || /^\s*\[playlist\]/i.test(head) ? parsePLS(text) : parseM3U(text);
    if (m.name) name = m.name;
    const idx = libraryIndex(await loadLibrary());
    for (const e of m.entries) {
      const t = await resolveEntry(e.loc, e.info, idx);
      if (t) tracks.push(t); else skipped++;
    }
  }
  if (!tracks.length) { toast(skipped ? `None of the ${skipped} songs could be found. Local songs must be in your library first.` : "That playlist is empty."); return null; }
  const p = await playlists.create(name, tracks);
  toast(`Imported "${p.name}": ${tracks.length} song${tracks.length === 1 ? "" : "s"}${skipped ? `, ${skipped} not found` : ""}.`);
  return p;
}

/* -------------------------------------------------------------- CUE sheets */
// A .cue describes several tracks inside one big audio file. The file must be
// in your library (or you pick it now); the tracks become a playlist whose
// entries play just their slice of the file.
export async function importCue(file) {
  if (!file) [file] = await pickFiles({ accept: ".cue", multiple: false });
  if (!file) return null;
  const cue = parseCUE(await file.text());
  if (!cue.files.length || !cue.files.some((f) => f.tracks.length)) { toast("That CUE sheet has no tracks."); return null; }
  const L = await loadLibrary();
  const base = (n) => norm(String(n || "").replace(/\\/g, "/").split("/").pop().replace(/\.[^.]+$/, ""));
  const out = [];
  for (let fi = 0; fi < cue.files.length; fi++) {
    const f = cue.files[fi];
    if (!f.tracks.length) continue;
    let parent = [...L.values()].find((t) => !t.fileId && base(t.name || t.path) === base(f.name));
    if (!parent) {
      const ok = await dialog({ title: "Where is the audio?", body: h("p", `The CUE sheet needs "${f.name}". Pick that file (FLAC, WAV, MP3…) to add it to your library.`), actions: [{ label: "Cancel", value: false }, { label: "Pick the file", primary: true, value: true }] });
      if (!ok) return null;
      const [audio] = await pickFiles({ accept: "audio/*,.flac,.wav,.ape,.mp3,.ogg,.m4a", multiple: false });
      if (!audio) return null;
      await importFiles([audio]);
      parent = [...(await loadLibrary()).values()].find((t) => !t.fileId && t.name === audio.name && t.size === audio.size);
      if (!parent) return null;
    }
    for (const c of cueTracks(cue, fi, parent.duration || 0)) {
      out.push({ id: "c:" + hashStr(parent.id + "|" + fi + "|" + c.n), kind: "local", fileId: parent.id, dirId: parent.dirId, path: parent.path, name: parent.name,
        title: c.title, artist: c.artist || parent.artist, album: c.album || parent.album, albumArtist: cue.performer || parent.albumArtist || "", genre: cue.genre || parent.genre || "",
        year: cue.date || parent.year || "", track: c.n, start: c.start, ...(c.end != null ? { end: c.end } : {}), duration: c.duration || 0, artId: parent.artId || null });
    }
  }
  if (!out.length) return null;
  const p = await playlists.create(cue.title || file.name.replace(/\.cue$/i, ""), out);
  toast(`"${p.name}": ${out.length} tracks from the CUE sheet.`);
  return p;
}

/* ------------------------------------------------------------- cover art */
// Your own cover for library songs (stored here; the files aren't changed).
// Survives re-scans like tag edits do.
export async function setCover(tracks, file) {
  if (!file) [file] = await pickFiles({ accept: "image/*", multiple: false });
  if (!file) return false;
  const blob = await squareImage(file, 800).catch(() => null);
  if (!blob) { toast("That image couldn't be read."); return false; }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const artId = await saveArt({ mime: "image/jpeg", data: bytes });
  await patchTracks(tracks, { artId });
  toast(tracks.length === 1 ? "Cover changed." : `Cover changed for ${tracks.length} songs.`);
  return true;
}
export async function removeCover(tracks) { await patchTracks(tracks, { artId: null }); await pruneArt(); toast("Cover removed."); }
async function patchTracks(tracks, patch) {
  const L = await loadLibrary();
  const recs = [];
  for (const t of tracks) {
    const old = L.get(t.id);
    if (!old) continue;
    const rec = { ...old, ...patch, tagEdits: { ...(old.tagEdits || {}), ...patch } };
    L.set(t.id, rec); recs.push([t.id, rec]);
  }
  if (recs.length) await db.putMany("tracks", recs);
  emit("library");
}
function squareImage(file, size) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const out = Math.min(size, s);
      const c = document.createElement("canvas");
      c.width = c.height = out;
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, out, out);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.88);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("image")); };
    img.src = url;
  });
}

// Keep Liked songs / playlists from pointing at deleted local songs.
export async function exists(t) {
  if (t.kind !== "local") return true;
  return (await loadLibrary()).has(t.fileId || t.id);
}
export { liked };
