// Lyrics from .lrc files that sit next to your songs ("01 Song.flac" +
// "01 Song.lrc"). Picked up when a linked folder is scanned, when files or a
// folder are added (drag & drop too), or with "Load .lrc lyric files" for
// loose files. They are stored with FreeMusic's lyrics on this device, shown
// synced in Now playing, and never replace lyrics you timed yourself.
import { toast, pickFiles } from "../core/core.js";
import { db, emit, norm } from "./store.js";
import { parseLRC } from "./formats.js";
import { matchSidecars } from "./playmath.js";

export const SOURCE = "LRC file next to the song";
export const isLrcName = (n) => /\.lrc$/i.test(n || "");
const keyOf = (t) => norm(t.artist) + "|" + norm(t.title);

// Saves one track's lyrics from LRC text. Returns true when stored.
async function store1(t, text, mtime = 0) {
  const key = keyOf(t);
  const old = await db.get("lyrics", key).catch(() => null);
  if (old && old.own && old.v && old.v.source !== SOURCE) return false; // your own timing wins
  if (old && old.v && old.v.source === SOURCE && mtime && old.mtime === mtime) return false; // unchanged
  const synced = parseLRC(text);
  const plain = synced.length ? synced.map((l) => l.text).join("\n") : String(text || "").replace(/^\[[a-z]+:[^\]]*\]\s*$/gim, "").trim();
  if (!synced.length && !plain) return false;
  await db.put("lyrics", key, { t: Date.now(), own: true, mtime, v: { synced: synced.length ? synced : null, plain, instrumental: false, source: SOURCE } });
  return true;
}

// lrcs: [{ path, text() → Promise<string>, mtime }]; tracks: library records.
async function attach(tracks, lrcs) {
  if (!lrcs.length || !tracks.length) return 0;
  const byPath = new Map(lrcs.map((l) => [l.path, l]));
  const hits = matchSidecars(tracks, lrcs.map((l) => l.path));
  let n = 0;
  for (const t of tracks) {
    const p = hits.get(t.id);
    if (!p) continue;
    const l = byPath.get(p);
    try { if (await store1(t, await l.text(), l.mtime)) n++; } catch {}
  }
  if (n) emit("lyrics");
  return n;
}

// After a linked folder scan: walk it again for .lrc files only.
async function* walkLrc(dir, prefix) {
  for await (const entry of dir.values()) {
    if (entry.kind === "directory") { if (!entry.name.startsWith(".")) yield* walkLrc(entry, prefix + entry.name + "/"); }
    else if (isLrcName(entry.name)) yield { path: prefix + entry.name, handle: entry };
  }
}
export async function sidecarsForFolder(d, tracks, { quiet = true } = {}) {
  const lrcs = [];
  try {
    for await (const { path, handle } of walkLrc(d.handle, d.name + "/")) {
      let f = null;
      try { f = await handle.getFile(); } catch { continue; }
      if (f.size > 512 * 1024) continue;
      lrcs.push({ path, mtime: f.lastModified, text: () => f.text() });
    }
  } catch { return 0; }
  const n = await attach(tracks.filter((t) => t.dirId === d.id), lrcs);
  if (n && !quiet) toast(`Synced lyrics found for ${n} song${n === 1 ? "" : "s"} (.lrc files).`);
  return n;
}
// Plain File objects (picker, folder input, drag & drop).
export async function sidecarsFromFiles(files, tracks, { quiet = false } = {}) {
  const lrcs = files.filter((f) => isLrcName(f.name) && f.size <= 512 * 1024).map((f) => ({ path: f.webkitRelativePath || f.name, mtime: f.lastModified, text: () => f.text() }));
  const n = await attach(tracks.filter((t) => t.kind === "local"), lrcs);
  if (!quiet) toast(n ? `Synced lyrics added for ${n} song${n === 1 ? "" : "s"}.` : lrcs.length ? "No songs in your library match those .lrc file names." : "No .lrc files there.");
  return n;
}
export async function loadLrcFiles() {
  const files = await pickFiles({ accept: ".lrc,text/plain", multiple: true });
  if (!files.length) return;
  const { libraryTracks } = await import("./library.js");
  return sidecarsFromFiles(files, await libraryTracks());
}
