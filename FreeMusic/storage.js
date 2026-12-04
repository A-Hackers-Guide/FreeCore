// Storage manager: what FreeMusic keeps on this device and how big it is, with
// a button to clear each part. Everything listed here lives only in this
// browser (IndexedDB "freemusic" and "freemusic-files").
import { h, clear, toast, confirmDialog, fmt, persistStorage, storageInfo } from "../core/core.js";
import { db, filesDb, plural } from "./store.js";
import { clearLibrary } from "./library.js";
import { clearAnalysis } from "./analysis.js";
import { studioSize, clearStudio } from "./studio.js";
import { recordingsSize, clearRecordings } from "./radiorec.js";
import { pageHead, btn, go, skeletonRows } from "./ui.js";

const sizeOf = (v) => {
  if (!v) return 0;
  if (v instanceof Blob) return v.size;
  if (v.blob instanceof Blob) return v.blob.size;
  if (v.byteLength) return v.byteLength;
  try { return JSON.stringify(v).length; } catch { return 0; }
};
async function measure(dbh, store) {
  try {
    const vals = await dbh.all(store);
    return { n: vals.length, bytes: vals.reduce((a, v) => a + sizeOf(v), 0), vals };
  } catch { return { n: 0, bytes: 0, vals: [] }; }
}
// The lyrics store also holds lyrics you timed yourself; clearing the cache keeps those.
export async function clearLyricsCache() {
  const all = await db.entries("lyrics").catch(() => []);
  const keep = all.filter(([, v]) => v && v.own);
  await db.clear("lyrics");
  if (keep.length) await db.putMany("lyrics", keep);
  return all.length - keep.length;
}

export function storagePage() {
  const body = h("div.stack", skeletonRows(6));
  const page = h("div.page.storage-page", pageHead("Storage"), body);
  const draw = async () => {
    const [info, files, tracks, art, dl, lyrics, analysis, studio, recs] = await Promise.all([
      storageInfo(), measure(db, "files"), measure(db, "tracks"), measure(db, "art"), measure(db, "dl"), measure(db, "lyrics"), measure(filesDb, "analysis"), studioSize(), recordingsSize(),
    ]);
    const own = lyrics.vals.filter((v) => v && v.own).length;
    const row = (title, sub, bytes, ...actions) => h("div.setting.storage-row",
      h("div.grow", h("div", title), h("div.muted.small", sub)), h("strong.storage-size", fmt.bytes(bytes)), ...actions);
    const total = files.bytes + art.bytes + dl.bytes + lyrics.bytes + analysis.bytes + studio + tracks.bytes + recs.bytes;
    const meter = info.quota ? h("div.storage-meter", { role: "img", "aria-label": `${fmt.bytes(info.used)} of ${fmt.bytes(info.quota)} used` },
      h("i", { style: { width: Math.min(100, (info.used / info.quota) * 100).toFixed(1) + "%" } })) : null;
    clear(body).append(
      h("section.card.stack",
        h("p", info.quota ? `This browser lets FreeCore use up to ${fmt.bytes(info.quota)}; ${fmt.bytes(info.used)} is in use (all FreeCore apps together). FreeMusic's own data below adds up to about ${fmt.bytes(total)}.` : `FreeMusic's data adds up to about ${fmt.bytes(total)}.`),
        meter,
        h("div.row.wrap", h("span.muted.small", info.persisted ? "Protected: the browser won't delete this data to free up space." : "Not protected: the browser may delete this data if the device runs low on space."),
          info.persisted ? null : btn("check", "Protect my data", async () => { toast((await persistStorage()) ? "Your data is protected." : "The browser said no. Installing the app usually helps."); draw(); }, "sm"))),
      h("div.stack",
        row("Songs copied into your library", `${plural(files.n, "file")} imported (linked folders aren't copied)`, files.bytes,
          btn("library", "Open", () => go("#/library"), "ghost sm"),
          files.n || tracks.n ? btn("delete", "Clear", async () => {
            if (await confirmDialog("Remove all your songs?", "Every song, folder link and cover in your FreeMusic library is removed from this browser. Your original files aren't touched.", "Remove everything", true)) { await clearLibrary(); draw(); }
          }, "danger sm") : null),
        row("Song details", `${plural(tracks.n, "song")} with tags, play counts and edits`, tracks.bytes),
        row("Cover art", `${plural(art.n, "image")} from your files, online lookups and your own covers`, art.bytes),
        row("Downloads", `${plural(dl.n, "episode or song")} saved for offline`, dl.bytes, btn("download", "Manage", () => go("#/downloads"), "ghost sm")),
        row("Lyrics", `${plural(lyrics.n - own, "cached lyric")}${own ? ` · ${plural(own, "song")} you timed yourself (kept)` : ""}`, lyrics.bytes,
          lyrics.n - own ? btn("delete", "Clear cache", async () => { const n = await clearLyricsCache(); toast(`Cleared ${plural(n, "lyric")}.`); draw(); }, "ghost sm") : null),
        row("Waveforms & loudness", `${plural(analysis.n, "song")} analysed (rebuilt when needed)`, analysis.bytes,
          analysis.n ? btn("delete", "Clear", async () => { await clearAnalysis(); toast("Analysis cleared."); draw(); }, "ghost sm") : null),
        row("Radio recordings", `${plural(recs.n, "recording")} of live radio (personal use)`, recs.bytes,
          btn("record", "Open", () => go("#/recordings"), "ghost sm"),
          recs.n ? btn("delete", "Delete all", async () => { if (await confirmDialog("Delete all radio recordings?", "Every recording is removed from this device. This can't be undone.", "Delete", true)) { await clearRecordings(); draw(); } }, "danger sm") : null),
        row("Studio project", "Recorder tracks", studio,
          btn("record", "Open", () => go("#/studio"), "ghost sm"),
          studio ? btn("delete", "Delete", async () => { if (await confirmDialog("Delete the studio project?", "All recorder tracks will be deleted. This can't be undone.", "Delete", true)) { await clearStudio(); draw(); } }, "danger sm") : null)),
      h("p.muted.small", "Settings, playlists, likes and history are small and stay until you clear them from Settings. Backups (Settings → Backup) include them but not songs, downloads or the studio."));
  };
  draw().catch(() => clear(body).append(h("p.muted", "Couldn't read the storage details.")));
  return page;
}
