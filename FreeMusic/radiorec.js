// Record live radio to this device, for personal listening only (like taping
// the radio). Only plain Icecast / Shoutcast streams whose station allows
// browsers to read them (CORS) can be recorded; the stream bytes are saved
// as they arrive (MP3 / AAC / Ogg frames concatenate cleanly), nothing is
// re-encoded and nothing leaves the device. HLS stations (.m3u8) can't be
// recorded. Recordings live in IndexedDB "freemusic-files" → "recordings",
// which backups leave out.
import { h, icon, iconBtn, clear, toast, fmt, confirmDialog, downloadBlob, dialog, uid } from "../core/core.js";
import * as P from "./player.js";
import { filesDb, emit, onWhile, plural } from "./store.js";
import { importFiles } from "./library.js";
import { pageHead, btn, emptyState, skeletonRows, go } from "./ui.js";

const MAX_BYTES = 600 * 1024 * 1024;
const EXT = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/aac": "aac", "audio/aacp": "aac", "audio/x-aac": "aac", "audio/ogg": "ogg", "application/ogg": "ogg", "audio/opus": "opus", "audio/flac": "flac", "audio/webm": "webm" };
let rec = null; // { id, station, title, started, bytes, chunks, type, ctrl, limitSec, timer, chip }

export const recording = () => (rec ? { title: rec.title, started: rec.started, bytes: rec.bytes, limitSec: rec.limitSec, uuid: rec.station.stationuuid } : null);
const urlOf = (t) => (t.station && (t.station.url_resolved || t.station.url)) || t.src || "";

// Asks how long, then starts. `t` is a radio track (stationTrack()).
export async function recordStation(t) {
  if (!t || t.kind !== "radio") return toast("Only live radio stations can be recorded.");
  if (rec) return stopRecording();
  const url = urlOf(t);
  if (/\.m3u8(\?|$)/i.test(url)) return toast("This station streams in short segments (HLS), which can't be recorded.");
  if (location.protocol === "https:" && url.startsWith("http:")) return toast("This station only streams over insecure HTTP, so the browser won't let FreeMusic record it.");
  const choice = await dialog({ title: "Record this station", body: h("div.stack",
    h("p", h("strong", t.title)),
    h("p.muted.small", "Recordings are for your personal use only, like taping the radio. They're saved on this device and never uploaded or shared by FreeMusic. Please respect the station's rights: don't redistribute what you record."),
    h("p.muted.small", "Recording downloads the stream a second time while you listen (about 1 MB per minute at 128 kbps).")),
    actions: [{ label: "Cancel", value: 0 }, { label: "15 min", value: 15 }, { label: "1 hour", value: 60 }, { label: "Until I stop", value: -1, primary: true }] });
  if (!choice) return;
  start(t, url, choice > 0 ? choice * 60 : 0);
}

async function start(t, url, limitSec) {
  const ctrl = new AbortController();
  let res;
  try {
    res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok || !res.body) throw new Error("HTTP " + res.status);
  } catch (e) {
    ctrl.abort();
    return toast(e && e.name === "TypeError" ? "This station doesn't allow recording from a browser." : `Couldn't start recording (${(e && e.message) || e}).`, { ms: 6000 });
  }
  const type = (res.headers.get("content-type") || "audio/mpeg").split(";")[0].trim().toLowerCase();
  if (/mpegurl|x-scpls|text\/html|xml/.test(type)) { ctrl.abort(); return toast("This station's link is a playlist page, not an audio stream, so it can't be recorded."); }
  rec = { id: "rec" + Date.now().toString(36) + uid().slice(0, 4), station: t.station || { name: t.title, stationuuid: t.uuid }, title: t.title, started: Date.now(), bytes: 0, chunks: [], type, ctrl, limitSec };
  showChip();
  emit("rec", recording());
  toast(`Recording “${t.title}”.`, { action: "Stop", onAction: stopRecording });
  const reader = res.body.getReader();
  const mine = rec;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done || rec !== mine) break;
      mine.chunks.push(value); mine.bytes += value.length;
      if (mine.bytes >= MAX_BYTES || (mine.limitSec && Date.now() - mine.started >= mine.limitSec * 1000)) break;
    }
  } catch { /* aborted or the stream dropped: keep what we have */ }
  if (rec === mine) await finish();
}

export function stopRecording() { if (rec) { const r = rec; try { r.ctrl.abort(); } catch {} finish(); } }

async function finish() {
  const r = rec;
  if (!r) return;
  rec = null;
  try { r.ctrl.abort(); } catch {}
  clearInterval(r.timer); if (r.chip) r.chip.remove();
  emit("rec", null);
  if (r.bytes < 8192) { toast("Nothing was recorded (the stream didn't send any audio)."); return; }
  const sec = Math.round((Date.now() - r.started) / 1000);
  const blob = new Blob(r.chunks, { type: r.type });
  const d = new Date(r.started);
  const item = { id: r.id, title: `${r.title} · ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`,
    station: { name: r.station.name, stationuuid: r.station.stationuuid, favicon: r.station.favicon || "" }, at: r.started, sec, size: blob.size, type: r.type, blob };
  try {
    await filesDb.put("recordings", r.id, item);
    toast(`Saved a ${fmt.duration(sec)} recording.`, { action: "Open", onAction: () => go("#/recordings"), ms: 7000 });
    emit("recordings");
  } catch (e) {
    toast("Couldn't save the recording (storage full?). Downloading it instead.");
    downloadBlob(blob, fileName(item));
  }
}

function showChip() {
  const time = h("span.num", "0:00"), size = h("span.muted", "");
  const chip = h("div.rec-chip", { role: "status", "aria-live": "off" },
    h("span.rec-dot", { "aria-hidden": "true" }), h("strong", "REC"), h("span.ellipsis.rec-name", rec.title), time, size,
    h("button.btn.sm.danger", { type: "button", onclick: stopRecording }, "Stop"));
  document.body.append(chip);
  rec.chip = chip;
  const r = rec;
  r.timer = setInterval(() => {
    const s = (Date.now() - r.started) / 1000;
    time.textContent = fmt.time(s) + (r.limitSec ? " / " + fmt.time(r.limitSec) : "");
    size.textContent = fmt.bytes(r.bytes);
  }, 1000);
}

const fileName = (x) => `${x.title.replace(/[\\/:*?"<>|]+/g, "-")}.${EXT[x.type] || "mp3"}`;
// One blob: URL per recording for the whole session (not a new one per Play), freed on delete.
const recURLs = new Map();
const recURL = (x) => { if (!recURLs.has(x.id)) recURLs.set(x.id, URL.createObjectURL(x.blob)); return recURLs.get(x.id); };
const dropRecURL = (id) => { const u = recURLs.get(id); if (u && !(P.player.current && P.player.current.src === u)) { URL.revokeObjectURL(u); recURLs.delete(id); } };
const playable = (x) => ({ id: "rec:" + x.id, kind: "url", transient: true, title: x.title, artist: "Radio recording", art: x.station.favicon || "", src: recURL(x) });

/* --------------------------------------------------------------- the page */
export function recordingsPage() {
  const body = h("div.stack", skeletonRows(4));
  const page = h("div.page.recordings-page", pageHead("Radio recordings"), body);
  const draw = async () => {
    const list = (await filesDb.all("recordings").catch(() => [])).filter((x) => x && x.blob).sort((a, b) => b.at - a.at);
    const live = recording();
    clear(body).append(
      h("p.muted.small", "Recorded from live radio on this device, for your personal use only. Recordings aren't included in backups."),
      live ? h("div.card.row.wrap", h("span.rec-dot"), h("div.grow", h("strong", "Recording now: " + live.title), h("div.muted.small", fmt.bytes(live.bytes))), btn("stop", "Stop", stopRecording, "danger sm")) : null,
      list.length ? h("div.list", list.map((x) => h("div.item",
        h("span.thumb", { html: icon("radio") }),
        h("div.meta", h("div.title", x.title), h("div.sub", `${fmt.duration(x.sec)} · ${fmt.bytes(x.size)} · ${(EXT[x.type] || "audio").toUpperCase()}`)),
        btn("play", "Play", () => P.setQueue([playable(x)], 0, { keepOrder: true }), "ghost sm"),
        btn("download", "Save", () => downloadBlob(x.blob, fileName(x)), "ghost sm"),
        btn("library", "To library", async () => { await importFiles([new File([x.blob], fileName(x), { type: x.type })]); toast("Added to your library (you can seek and edit tags there)."); }, "ghost sm"),
        iconBtn("delete", "Delete recording", async () => { if (await confirmDialog("Delete this recording?", `“${x.title}” (${fmt.bytes(x.size)}) is removed from this device. This can't be undone.`, "Delete", true)) { await filesDb.del("recordings", x.id); dropRecURL(x.id); draw(); } }))))
        : emptyState("record", "No recordings yet", "Open a radio station and choose Record. Most stations allow it; a few don't let browsers read their stream.", btn("radio", "Find a station", () => go("#/radio"), "primary")),
      list.length ? h("p.muted.small", `${plural(list.length, "recording")} · ${fmt.bytes(list.reduce((a, x) => a + x.size, 0))}`) : null);
  };
  draw();
  onWhile(page, "recordings", draw);
  onWhile(page, "rec", draw);
  return page;
}
export async function recordingsSize() {
  const list = await filesDb.all("recordings").catch(() => []);
  return { n: list.length, bytes: list.reduce((a, x) => a + ((x && x.size) || 0), 0) };
}
export async function clearRecordings() { await filesDb.clear("recordings"); emit("recordings"); }
