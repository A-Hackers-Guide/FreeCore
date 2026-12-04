// Library power tools: watched folders (quiet re-scan of linked folders with
// saved File System Access handles), duplicate finder, tag editor (edits live
// in FreeMusic's database and survive re-scans), multi-select with checkboxes
// and keyboard, and a filter + sort bar used by Liked songs and playlists.
import { h, icon, clear, toast, dialog, confirmDialog, fmt, debounce, shortcut, menu, sendToMessenger } from "../core/core.js";
import * as P from "./player.js";
import { store, db, emit, on, onWhile, norm, collator, plural, liked } from "./store.js";
import { loadLibrary, libraryTracks, folders, rescanFolder, ensurePermission, removeTracks, byDiscTrack, localFile, playlists } from "./library.js";
import { retagMP3, isMP3Name } from "./id3write.js";
import { trackList, emptyState, btn, artBox, addToPlaylist, pageHead, totalTime } from "./ui.js";
import { playCounts } from "./stats.js";
import { matches } from "./libindex.js";
import { coverForAlbum } from "./info.js";

/* ------------------------------------------------------- watched folders */
// Linked folders whose permission is still granted are re-scanned quietly on
// start and every 30 minutes while FreeMusic is open (no permission prompts).
let watching = false;
export async function rescanWatched({ force = false } = {}) {
  if (watching || !store.get("watchFolders", true) && !force) return;
  watching = true;
  try {
    for (const d of await folders()) {
      if (!force && d.scanned && Date.now() - d.scanned < 25 * 60e3) continue;
      if (!(await ensurePermission(d.handle, false))) continue;
      await rescanFolder(d.id, { quiet: true });
    }
  } finally { watching = false; }
}
export function startWatching() {
  setTimeout(() => rescanWatched(), 20000);
  setInterval(() => { if (document.visibilityState === "visible") rescanWatched(); }, 30 * 60e3);
}
export async function rescanAll() {
  const dirs = await folders();
  if (!dirs.length) return toast("No linked folders yet.");
  for (const d of dirs) await rescanFolder(d.id);
}

/* ------------------------------------------------------------ duplicates */
// Same artist + title (ignoring case, accents and "(remastered)"-style
// suffixes) and lengths within 3 seconds.
const cleanT = (s) => norm(s).replace(/\s*[([].*?[)\]]\s*/g, " ").replace(/\s+/g, " ").trim();
export function findDuplicates(tracks) {
  const groups = new Map();
  for (const t of tracks) {
    const k = cleanT(t.artist) + "|" + cleanT(t.title);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    // Split by length so different versions (live vs studio) aren't flagged.
    list.sort((a, b) => (a.duration || 0) - (b.duration || 0));
    let cur = [list[0]];
    for (let i = 1; i < list.length; i++) {
      const a = cur[cur.length - 1], b = list[i];
      if (!a.duration || !b.duration || Math.abs(a.duration - b.duration) <= 3) cur.push(b);
      else { if (cur.length > 1) out.push(cur); cur = [b]; }
    }
    if (cur.length > 1) out.push(cur);
  }
  return out;
}
const fmtExt = (t) => ((t.name || t.path || "").match(/\.([a-z0-9]+)$/i) || ["", ""])[1].toUpperCase();
const quality = (t) => (/flac|wav/i.test(fmtExt(t)) ? 3e9 : 0) + (t.size || 0) + (t.artId ? 1e6 : 0);

export function duplicatesPage() {
  const page = h("div.page.dupes-page",
    h("a.back-link", { href: "#/library/songs" }, h("span", { html: icon("back"), style: "display:contents" }), "Library"),
    pageHead("Duplicate songs"));
  const body = h("div", h("p.muted", "Looking…"));
  page.append(body);
  const render = async () => {
    const groups = findDuplicates(await libraryTracks());
    if (!groups.length) return clear(body).append(emptyState("check", "No duplicates", "Every song in your library is there once."));
    const remove = new Set();
    // Suggest keeping the best copy (lossless / biggest / with cover) of each group.
    for (const g of groups) { const best = g.slice().sort((a, b) => quality(b) - quality(a))[0]; g.forEach((t) => { if (t !== best) remove.add(t.id); }); }
    const count = h("strong");
    const sync = () => { count.textContent = plural(remove.size, "copy", "copies") + " selected"; };
    const rows = groups.map((g) => h("div.card.dupe-group",
      h("div.row", artBox(g[0]), h("div.meta.grow", h("div.title", g[0].title), h("div.sub.muted", g[0].artist))),
      h("div.list", g.map((t) => {
        const cb = h("input", { type: "checkbox", checked: remove.has(t.id), "aria-label": "Remove this copy", onchange: () => { cb.checked ? remove.add(t.id) : remove.delete(t.id); sync(); } });
        return h("label.item.dupe", cb, h("div.meta", h("div.title.small", t.path || t.name || t.title),
          h("div.sub", [fmtExt(t), t.size ? fmt.bytes(t.size) : "", t.duration ? fmt.time(t.duration) : "", t.album, t.source === "file" ? "copied into FreeMusic" : "linked folder"].filter(Boolean).join(" · "))),
          h("button.icon-btn", { type: "button", "aria-label": "Play this copy", html: icon("play"), onclick: (e) => { e.preventDefault(); P.setQueue([t], 0); } }));
      }))));
    clear(body).append(
      h("p.muted", `${plural(groups.length, "song")} ${groups.length === 1 ? "appears" : "appear"} more than once. The best copy of each (lossless, biggest file, with a cover) is left unticked. Removing only takes songs out of FreeMusic: files on your device aren't touched.`),
      h("div.row.wrap.toolbar", count, h("span.grow"), btn("delete", "Remove selected copies", async () => {
        if (!remove.size) return;
        if (await confirmDialog("Remove duplicates?", `Remove ${plural(remove.size, "copy", "copies")} from your FreeMusic library?`, "Remove", true)) { await removeTracks([...remove]); render(); }
      }, "danger sm")),
      ...rows);
    sync();
  };
  render();
  return page;
}

/* ------------------------------------------------------------ tag editor */
const FIELDS = [["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["albumArtist", "Album artist"], ["genre", "Genre"], ["year", "Year"], ["track", "Track #"], ["disc", "Disc #"]];
export async function editTags(tracks) {
  tracks = tracks.filter((t) => t.kind === "local");
  if (!tracks.length) return toast("Only songs in your own library can be edited.");
  const L = await loadLibrary();
  const recs = tracks.map((t) => L.get(t.id)).filter(Boolean);
  const many = recs.length > 1;
  const mp3s = recs.filter((r) => isMP3Name(r.name || r.path, r.type) && r.start == null);
  const writeBox = h("input", { type: "checkbox", checked: store.get("writeID3", false), "aria-label": "Write tags into the MP3 file", onchange: () => store.set("writeID3", writeBox.checked) });
  const same = (k) => recs.every((r) => String(r[k] ?? "") === String(recs[0][k] ?? ""));
  const inputs = {};
  const body = h("form.stack.tag-editor", { onsubmit: (e) => e.preventDefault() },
    many ? h("p.muted.small", `Editing ${plural(recs.length, "song")}. Fields left as “(various)” keep each song's own value.`) : h("p.muted.small", recs[0].path || recs[0].name || ""),
    h("div.tag-grid", FIELDS.filter(([k]) => !many || k !== "title").map(([k, label]) => {
      const v = same(k) ? String(recs[0][k] ?? "") : "";
      const i = h("input.input", { value: v, placeholder: same(k) ? "" : "(various)", "aria-label": label, type: k === "year" || k === "track" || k === "disc" ? "text" : "text", inputmode: k === "track" || k === "disc" || k === "year" ? "numeric" : undefined });
      inputs[k] = { i, orig: v, mixed: !same(k) };
      return h("label.field", h("span", label), i);
    })),
    !many ? h("label.field", h("span", "Lyrics"), (inputs.lyrics = { i: Object.assign(h("textarea.input", { rows: 5, "aria-label": "Lyrics" }), { value: recs[0].lyrics || "" }), orig: recs[0].lyrics || "" }).i) : null,
    h("p.muted.tiny", "Changes are saved in FreeMusic on this device and survive folder re-scans."),
    mp3s.length ? h("label.setting", h("div.grow", h("div", mp3s.length === recs.length ? "Also write the tags into the MP3 file" + (many ? "s" : "") : `Also write the tags into the ${plural(mp3s.length, "MP3 file")}`),
      h("div.muted.small", "Writes standard ID3v2.3 tags other apps can read. Songs copied into FreeMusic are updated in place; for linked folders the browser asks for permission to save, otherwise you get a tagged copy to download.")),
      h("span.switch", writeBox, h("i"))) : null);
  const ok = await dialog({ title: many ? "Edit songs" : "Edit song", body, wide: true, actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (!ok) return;
  const patch = {};
  for (const [k, { i, orig, mixed }] of Object.entries(inputs)) {
    const v = i.value.trim();
    if (mixed ? v === "" : v === orig) continue;
    patch[k] = k === "track" || k === "disc" ? (parseInt(v, 10) || null) : v;
  }
  const writeFiles = mp3s.length && writeBox.checked;
  if (!Object.keys(patch).length && !writeFiles) return;
  const updated = [], writes = [];
  for (const r of recs) {
    const nr = Object.keys(patch).length ? { ...r, ...patch, tagEdits: { ...(r.tagEdits || {}), ...patch } } : r;
    L.set(r.id, nr);
    if (nr !== r) writes.push([r.id, nr]);
    updated.push(nr);
  }
  // Editing the tags of thousands of songs: one transaction, not thousands.
  if (writes.length) await db.putMany("tracks", writes);
  if (writeFiles) {
    const ids = new Set(mp3s.map((r) => r.id));
    const res = { inPlace: 0, copies: 0, failed: 0 };
    for (const r of updated.filter((x) => ids.has(x.id))) { const how = await writeTagsToFile(r).catch(() => "failed"); res[how === "copy" ? "copies" : how === "failed" ? "failed" : "inPlace"]++; }
    toast([res.inPlace && `Tags written into ${plural(res.inPlace, "file")}.`, res.copies && `${plural(res.copies, "tagged copy", "tagged copies")} downloaded.`, res.failed && `${plural(res.failed, "file")} couldn't be written.`].filter(Boolean).join(" "), { ms: 6000 });
  }
  // Liked songs / playlists keep snapshots; refresh the liked copies too.
  const ids = new Set(recs.map((r) => r.id));
  if (liked.all().some((t) => ids.has(t.id))) liked.set(liked.all().map((t) => (ids.has(t.id) ? { ...t, ...patch } : t)));
  // Playlists keep snapshots too: without this they showed the old titles.
  if (Object.keys(patch).length) await refreshPlaylistSnapshots(ids, patch);
  emit("library");
  toast(many ? `Updated ${plural(recs.length, "song")}.` : "Song updated.");
}

async function refreshPlaylistSnapshots(ids, patch) {
  const keep = ["title", "artist", "album", "albumArtist", "genre", "year", "track", "disc"];
  const p2 = Object.fromEntries(Object.entries(patch).filter(([k]) => keep.includes(k)));
  if (!Object.keys(p2).length) return;
  for (const p of await playlists.all().catch(() => [])) {
    if (!p.tracks || !p.tracks.some((t) => ids.has(t.id))) continue;
    p.tracks = p.tracks.map((t) => (ids.has(t.id) ? { ...t, ...p2 } : t));
    await playlists.save(p).catch(() => {});
  }
}

// Writes a library record's tags into its MP3: in place for copies stored in
// FreeMusic and for linked files we may write; otherwise downloads a copy.
// Returns "inplace" | "copy".
export async function writeTagsToFile(rec) {
  const file = await localFile(rec, true);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const out = retagMP3(bytes, { title: rec.title, artist: rec.artist, album: rec.album, albumArtist: rec.albumArtist, genre: rec.genre, year: rec.year,
    track: rec.track || "", disc: rec.disc || "", lyrics: rec.lyrics || "" });
  const blob = new Blob([out], { type: "audio/mpeg" });
  const f = await db.get("files", rec.id);
  if (f && f.blob) {
    await db.put("files", rec.id, { ...f, blob });
    const L = await loadLibrary(), nr = { ...L.get(rec.id), size: blob.size };
    L.set(rec.id, nr); await db.put("tracks", rec.id, nr);
    return "inplace";
  }
  if (f && f.handle && f.handle.createWritable) {
    try {
      const o = { mode: "readwrite" };
      const ok = (await f.handle.queryPermission(o)) === "granted" || (await f.handle.requestPermission(o)) === "granted";
      if (ok) {
        const w = await f.handle.createWritable();
        await w.write(blob); await w.close();
        const L = await loadLibrary(), nr = { ...L.get(rec.id), size: blob.size, mtime: Date.now() };
        L.set(rec.id, nr); await db.put("tracks", rec.id, nr);
        return "inplace";
      }
    } catch { /* fall through to a download */ }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = rec.name || (rec.title + ".mp3");
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return "copy";
}

/* ------------------------------------------------------------- selection */
// Multi-select for a track list: click / Enter / Space toggles, Shift extends
// a range, Ctrl+A selects everything shown, Escape leaves. Returns helpers the
// list uses for onPlay and the action bar.
export function selection(getShown, onChange) {
  const sel = new Set();
  let anchor = -1, shift = false;
  const keyFlag = (e) => { shift = e.shiftKey; };
  addEventListener("pointerdown", keyFlag, true);
  addEventListener("keydown", keyFlag, true);
  const api = {
    active: false, sel,
    toggle(t, i) {
      const shown = getShown();
      if (shift && anchor >= 0) {
        const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
        for (let k = a; k <= b; k++) sel.add(shown[k].id);
      } else if (sel.has(t.id)) sel.delete(t.id); else sel.add(t.id);
      anchor = i;
      onChange();
    },
    all() { getShown().forEach((t) => sel.add(t.id)); onChange(); },
    none() { sel.clear(); anchor = -1; onChange(); },
    tracks() { return getShown().filter((t) => sel.has(t.id)); },
    destroy() { removeEventListener("pointerdown", keyFlag, true); removeEventListener("keydown", keyFlag, true); },
  };
  return api;
}
export function selectionBar(api, { onExit, onRemoved } = {}) {
  const label = h("strong.grow");
  const bar = h("div.select-bar.card", { role: "toolbar", "aria-label": "Selected songs" },
    label,
    btn("play", "Play", () => { const t = api.tracks(); if (t.length) P.setQueue(t, 0, { shuffle: false }); }, "primary sm"),
    btn("queue", "Queue", () => { const t = api.tracks(); if (t.length) P.addToQueue(t); }, "sm"),
    btn("playlistAdd", "Playlist", () => addToPlaylist(api.tracks()), "sm"),
    btn("edit", "Edit tags", () => editTags(api.tracks()), "sm"),
    btn("more", "More", (e) => menu(e, [
      { label: "Like all", icon: "heart", onclick: () => { const have = new Set(liked.all().map((t) => t.id)); const add = api.tracks().filter((t) => !have.has(t.id)); liked.set([...add.map((t) => ({ ...t, likedAt: Date.now() })), ...liked.all()]); toast(`Liked ${plural(add.length, "song")}.`); } },
      { label: "Find album covers", icon: "album", onclick: async () => { const byAlbum = new Map(); api.tracks().forEach((t) => byAlbum.set(t.album + "|" + t.artist, t)); for (const t of byAlbum.values()) { const all = (await libraryTracks()).filter((x) => x.album === t.album && (x.albumArtist || x.artist) === (t.albumArtist || t.artist)); await coverForAlbum(all); } } },
      { label: "Send list in FreeMessenger", icon: "chat", onclick: () => sendToMessenger({ text: api.tracks().slice(0, 40).map((t) => `${t.title} · ${t.artist}`).join("\n") }) },
      "-",
      { label: "Select all", icon: "check", onclick: () => api.all() },
      { label: "Select none", icon: "close", onclick: () => api.none() },
      "-",
      { label: "Remove from library…", icon: "delete", danger: true, onclick: async () => { const t = api.tracks(); if (t.length && await confirmDialog("Remove songs?", `Remove ${plural(t.length, "song")} from FreeMusic? Files on your device aren't touched.`, "Remove", true)) { await removeTracks(t.map((x) => x.id)); api.none(); onRemoved && onRemoved(); } } },
    ]), "ghost sm"),
    btn("close", "Done", () => onExit && onExit(), "ghost sm"));
  const sync = () => { label.textContent = api.sel.size ? `${plural(api.sel.size, "song")} selected` : "Tap songs to select them"; };
  sync();
  return { el: bar, sync };
}

/* ------------------------------------------------------- filter + sort */
export const TRACK_SORTS = [["default", "Custom order"], ["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["year", "Year"], ["added", "Recently added"], ["duration", "Duration"], ["plays", "Most played"]];
const CMP = {
  title: (a, b) => collator.compare(a.title || "", b.title || ""),
  artist: (a, b) => collator.compare(a.artist || "", b.artist || "") || collator.compare(a.album || "", b.album || "") || byDiscTrack(a, b),
  album: (a, b) => collator.compare(a.album || "", b.album || "") || byDiscTrack(a, b),
  year: (a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0),
  added: (a, b) => (b.likedAt || b.added || 0) - (a.likedAt || a.added || 0),
  duration: (a, b) => (b.duration || 0) - (a.duration || 0),
};
let countsP = null;
on("playcounts", () => { countsP = null; });
export async function sortTracks(list, key) {
  if (!key || key === "default") return list;
  if (key === "plays") {
    const m = await (countsP || (countsP = playCounts().finally(() => setTimeout(() => { countsP = null; }, 60000))));
    // Look each count up once (not twice per comparison), then sort numbers.
    return list.map((t, i) => ({ t, i, n: (m.get(t.id) || {}).n || 0 })).sort((a, b) => b.n - a.n || a.i - b.i).map((d) => d.t);
  }
  return CMP[key] ? list.slice().sort(CMP[key]) : list;
}
export const matchTrack = (q, t) => !q || matches(t, String(q).split(/\s+/).filter(Boolean));
// A filter box + sort menu remembered per list (`key`). onChange() re-renders.
export function filterSortBar(key, onChange, { sorts = TRACK_SORTS } = {}) {
  const filter = h("input.input", { type: "search", placeholder: "Filter", "aria-label": "Filter songs", value: "" });
  const sort = h("select.input.sort", { "aria-label": "Sort by" }, sorts.map(([v, l]) => h("option", { value: v, selected: store.get("sort." + key, sorts[0][0]) === v }, l)));
  filter.addEventListener("input", debounce(onChange, 150));
  sort.addEventListener("change", () => { store.set("sort." + key, sort.value); onChange(); });
  return {
    el: h("div.controls", h("label.search.grow", { html: icon("search") }, filter), sort),
    get q() { return norm(filter.value); },
    get sort() { return sort.value; },
    async apply(list) { return sortTracks(list.filter((t) => matchTrack(norm(filter.value), t)), sort.value); },
  };
}
