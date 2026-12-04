// Shared state: settings store, IndexedDB, an event bus and small track
// helpers used by every FreeMusic module.
import { makeStore, openDB, toast } from "../core/core.js";
import { isQuotaError } from "./playlogic.js";
export { isQuotaError };

export const store = makeStore("freemusic");
// tracks: local library records    files: { blob } or { handle } per local track
// art: cover Blobs by hash          dirs: folder handles    playlists    lyrics cache
// dl: offline downloads { blob, track, size, at }    plays: listening log for stats
export const db = openDB("freemusic", ["tracks", "files", "art", "dirs", "playlists", "lyrics", "dl", "plays"], 2);
// Big or rebuildable data that backups leave out: analysis (waveform peaks +
// loudness per track, recomputable) and studio (recorded / imported clips and projects).
export const filesDb = openDB("freemusic-files", ["analysis", "studio", "recordings"], 2);

// Many writes / deletes in ONE IndexedDB transaction (the core helper has
// putMany but no batched delete, and one transaction per record is what made
// removing or re-scanning thousands of songs slow). ops: [store, "put" | "del", key, value?].
// Chunked so a huge batch doesn't hold one giant transaction open.
const MUSIC_STORES = ["tracks", "files", "art", "dirs", "playlists", "lyrics", "dl", "plays"];
let rawP = null;
const rawDB = () => rawP || (rawP = new Promise((res, rej) => {
  const r = indexedDB.open("freemusic", 2);
  r.onupgradeneeded = () => { for (const s of MUSIC_STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); rawP = null; }; res(r.result); };
  r.onerror = () => { rawP = null; rej(r.error); };
}));
export async function dbBatch(ops, { chunk = 2000 } = {}) {
  if (!ops.length) return 0;
  const d = await rawDB();
  for (let i = 0; i < ops.length; i += chunk) {
    const part = ops.slice(i, i + chunk);
    const names = [...new Set(part.map((o) => o[0]))];
    await new Promise((res, rej) => {
      const tx = d.transaction(names, "readwrite");
      for (const [st, op, key, val] of part) { const os = tx.objectStore(st); if (op === "del") os.delete(key); else os.put(val, key); }
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  }
  return ops.length;
}

// "Storage full" with a way out: the Storage screen lists what takes space.
export function storageFullToast(what = "That couldn't be saved") {
  toast(`${what}: this browser's storage for FreeMusic is full. Free up space (downloads, recordings, copied songs) and try again.`,
    { action: "Manage storage", onAction: () => { location.hash = "#/storage"; }, ms: 12000, id: "storage-full" });
}
// Any save that fails because the disk is full and nobody handled it still tells you.
addEventListener("unhandledrejection", (e) => { if (isQuotaError(e.reason)) { e.preventDefault(); storageFullToast(); } });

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
  setTimeout(() => { if (!seen && !node.isConnected) off(); }, 20000);
  return off;
}

/* ------------------------------------------------------------ preferences */
export const prefs = {
  get quality() { return store.get("quality", "high"); },
  get autoSkip() { return store.get("autoSkip", true); },
  get fade() { return store.get("fade", 0); },
  get showInsecure() { return store.get("showInsecure", location.protocol !== "https:"); },
  get normalize() { return store.get("normalize", false); },
  get smartShuffle() { return store.get("smartShuffle", true); },
};

/* ----------------------------------------------------------------- tracks */
// Every playable thing is a plain "track" object:
//   { id, kind: "local" | "archive" | "radio" | "url" | "podcast" | "book", title, artist, album, duration, art?, artId?, ... }
// podcast: { podId, guid, pubDate, feed }   book: an Internet Archive LibriVox chapter (ident/file like "archive")
const KEEP = ["id", "kind", "title", "artist", "album", "albumArtist", "duration", "art", "artId", "src", "ident", "file",
  "uuid", "station", "path", "name", "track", "disc", "year", "dirId", "genre", "podId", "guid", "pubDate", "transient", "chapters", "chaptersUrl",
  // CUE sheet tracks are slices of one file: fileId (the library song holding the audio), start / end seconds.
  "fileId", "start", "end", "transcript"];
export function snapshot(t) {
  const o = {};
  for (const k of KEEP) if (t[k] != null && t[k] !== "") o[k] = t[k];
  return o;
}
// Web URLs are treated as live streams (no seeking, played without Web Audio),
// except blob: URLs (files opened from the OS, radio recordings): those are
// ordinary finite files on this device and seek, crossfade and EQ like songs.
export const isStream = (t) => !!t && (t.kind === "radio" || (t.kind === "url" && !/^blob:/.test(t.src || "")));
// Spoken word: podcasts and audiobooks get their own speed, resume and skip buttons.
export const isSpoken = (t) => !!t && (t.kind === "podcast" || t.kind === "book");
// Where a track's "album" lives inside FreeMusic (also used for share links).
export const hrefFor = (t) => !t ? "#/now" : t.kind === "archive" && t.ident ? "#/album/" + encodeURIComponent(t.ident)
  : t.kind === "book" && t.ident ? "#/book/" + encodeURIComponent(t.ident)
  : t.kind === "podcast" && t.podId ? "#/podcast/" + encodeURIComponent(t.podId)
  : t.kind === "radio" ? "#/radio/station/" + encodeURIComponent(t.uuid) : null;
export const trackSub = (t) => t.kind === "radio" ? t.artist || "Live radio" : [t.artist, t.album].filter(Boolean).join(" · ");

export function compactStation(s) {
  return {
    stationuuid: s.stationuuid, name: (s.name || "").trim() || "Unnamed station", url_resolved: s.url_resolved || s.url, url: s.url,
    favicon: s.favicon || "", tags: s.tags || "", country: s.country || "", countrycode: s.countrycode || "",
    language: s.language || "", codec: s.codec || "", bitrate: s.bitrate || 0, homepage: s.homepage || "",
    hls: s.hls || 0, votes: s.votes || 0, clickcount: s.clickcount || 0, lastcheckok: s.lastcheckok,
  };
}
export function stationTrack(s) {
  s = compactStation(s);
  const firstTags = s.tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 2).join(", ");
  return {
    id: "r:" + s.stationuuid, kind: "radio", uuid: s.stationuuid, title: s.name,
    artist: [s.country, firstTags].filter(Boolean).join(" · ") || "Live radio",
    art: s.favicon || "", src: s.url_resolved, station: s,
  };
}

/* ------------------------------------------------------------ liked songs */
let likedCache = null;
const likedList = () => likedCache || (likedCache = store.get("liked", []));
export const liked = {
  all: () => likedList(),
  has: (id) => likedList().some((t) => t.id === id),
  toggle(t) {
    const list = likedList().slice();
    const i = list.findIndex((x) => x.id === t.id);
    if (i >= 0) list.splice(i, 1); else list.unshift({ ...snapshot(t), likedAt: Date.now() });
    likedCache = list; store.set("liked", list); emit("liked", t.id);
    return i < 0;
  },
  set(list) { likedCache = list; store.set("liked", list); emit("liked"); },
};
store.on("liked", (v) => { likedCache = v || []; });

/* ------------------------------------------------------ favourite stations */
export const favStations = {
  all: () => store.get("favStations", []),
  has: (uuid) => store.get("favStations", []).some((s) => s.stationuuid === uuid),
  toggle(s) {
    s = compactStation(s);
    const list = favStations.all();
    const i = list.findIndex((x) => x.stationuuid === s.stationuuid);
    if (i >= 0) list.splice(i, 1); else list.unshift(s);
    store.set("favStations", list); emit("favs");
    return i < 0;
  },
};

/* ------------------------------------------------- resume positions */
// Podcasts and audiobooks remember where you stopped: { id: { p: seconds, d: duration, at, done } }
const POS_MAX = 600;
export const positions = {
  get: (id) => (store.get("positions", {})[id] || null),
  set(id, p, d) {
    store.update("positions", {}, (m) => {
      const done = d > 0 && (p >= d - 30 || p / d > 0.97);
      m[id] = { p: Math.round(p), d: Math.round(d || 0), at: Date.now(), done: done || (m[id] && m[id].done) || false };
      const keys = Object.keys(m);
      if (keys.length > POS_MAX) keys.sort((a, b) => m[a].at - m[b].at).slice(0, keys.length - POS_MAX).forEach((k) => delete m[k]);
      return m;
    });
  },
  markDone(id, done = true) { store.update("positions", {}, (m) => { m[id] = { ...(m[id] || { p: 0, d: 0 }), done, p: done ? 0 : (m[id] || {}).p || 0, at: Date.now() }; return m; }); emit("positions", id); },
  // A position worth resuming from (not at the very start or end).
  resumeAt(id) { const x = positions.get(id); return x && !x.done && x.p > 10 && (!x.d || x.p < x.d - 15) ? x.p : 0; },
};
// Per-podcast playback preferences: { intro: seconds to skip, outro: seconds to skip }
export const podPrefs = {
  get: (podId) => ({ intro: 0, outro: 0, ...(store.get("podPrefs", {})[podId] || {}) }),
  set(podId, patch) { store.update("podPrefs", {}, (m) => { m[podId] = { ...podPrefs.get(podId), ...patch }; return m; }); },
};

/* ---------------------------------------------------------------- history */
export const history = {
  tracks: () => store.get("history", []),
  stations: () => store.get("radioHistory", []),
  add(t) {
    if (t.kind === "radio") {
      store.update("radioHistory", [], (l) => [{ ...t.station, playedAt: Date.now() }, ...l.filter((s) => s.stationuuid !== t.uuid)].slice(0, 50));
    } else {
      store.update("history", [], (l) => [{ ...snapshot(t), playedAt: Date.now() }, ...l.filter((x) => x.id !== t.id)].slice(0, 100));
    }
    emit("history");
  },
  clear() { store.set("history", []); store.set("radioHistory", []); store.set("searches", []); emit("history"); },
};

/* ------------------------------------------------------------- misc utils */
export function hashStr(s) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
export const pageIsHttps = () => location.protocol === "https:";
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
