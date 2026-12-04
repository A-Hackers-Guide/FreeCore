// Listen along, live, over a FreeMessenger chat. The host starts a session
// (core/messenger.js startSync) for an online album or a radio station and
// sends a "listen" card; FreeMessenger relays play / pause / seek / speed /
// track between the FreeMusic tabs while that chat is open. A friend's
// FreeMusic opens the card's route and joins only after they tap Join.
//   album    the same album on both sides: track + position stay in step
//   station  live radio: only "playing this station" and play / pause
// The host is the authority; friends can pause, play, seek and pick a track
// for everyone. Each side streams its own copy; your own files, web streams,
// podcasts and audiobooks can't be shared (msgcard.js listenTarget).
import { toast, dialog, h, isPicking, startSync, joinSync, syncMedia, syncBar, sendToMessenger } from "../core/core.js";
import * as P from "./player.js";
import { on, stationTrack } from "./store.js";
import { archiveItem, stationsByUuid } from "./sources.js";
import { listenTarget, listenItem, listenCard, readListenRoute } from "./msgcard.js";

let live = null; // { session, binding, bar, target, off }
export const listenSession = () => (live && !live.session.ended ? live.session : null);
export const canListenAlong = (t = P.player.current) => !!listenTarget(t);

// FreeMusic's player as syncMedia() sees it. `albumTracks` (in album order)
// gives the track index both sides agree on.
export function musicMedia(target, albumTracks = []) {
  const isLive = target.kind === "station";
  const el = () => P.activeElement();
  const albumIndex = (t) => (t && t.kind === "archive" && t.ident === target.id ? albumTracks.findIndex((x) => x.file === t.file) : -1);
  return {
    live: isLive,
    get() {
      const e = el();
      // The element itself: the player's "buffering" flag can stay set after a seek while paused.
      const o = { t: isLive ? 0 : P.times().time, playing: !!e && !e.paused && !e.ended, rate: e && e.playbackRate > 0 ? e.playbackRate : 1 };
      if (!isLive) { const i = albumIndex(P.player.current); if (i >= 0) o.track = i; }
      return o;
    },
    play: () => P.play(),
    pause: () => P.pause(),
    seek: (t) => { if (!isLive) P.seek(t); },
    // Speed nudges go to the element only (not the saved music speed).
    setRate: (r) => { const e = el(); if (e && !isLive) e.playbackRate = r; },
    setTrack(n, t = 0) {
      const want = albumTracks[n];
      if (!want) return;
      const q = P.player.queue;
      const i = q.findIndex((x) => x && x.kind === "archive" && x.ident === target.id && x.file === want.file);
      if (i >= 0) { P.jump(i); if (t > 0.5) P.seek(t); }
      else P.setQueue(albumTracks, n, { keepOrder: true, at: t });
    },
    duration: () => { const d = P.times().duration; return isFinite(d) ? d : Infinity; },
    onEvent(cb) {
      const offs = [on("state", () => cb("state")), on("track", () => cb("track"))];
      const els = P.mediaElements();
      const f = () => cb("seek");
      els.forEach((x) => x.addEventListener("seeking", f));
      return () => { offs.forEach((o) => o()); els.forEach((x) => x.removeEventListener("seeking", f)); };
    },
  };
}

function bind(session, target, albumTracks) {
  stopListening(false);
  const media = musicMedia(target, albumTracks);
  const binding = syncMedia(session, media);
  const bar = syncBar(session, { what: "listen along" });
  if (bar) document.body.append(bar);
  // The host moved on to something outside the album / station: the session ends.
  const offTrack = session.role === "host" ? on("track", () => {
    const t = P.player.current, tg = listenTarget(t);
    if (!tg || tg.kind !== target.kind || tg.id !== target.id) { toast("Listen along ended: you're playing something else now."); stopListening(false); }
  }) : () => {};
  const offStatus = session.onStatus((s) => { if (s === "ended" && live && live.session === session) { toast("Listen along ended."); cleanup(); } }, { now: false });
  live = { session, binding, bar, target, off: () => { offTrack(); offStatus(); } };
}
function cleanup() {
  if (!live) return;
  const l = live;
  live = null;
  try { l.binding.stop(); } catch {}
  try { l.off(); } catch {}
  if (l.bar) l.bar.remove();
}
export function stopListening(say = true) {
  if (!live) return;
  const s = live.session;
  cleanup();
  s.end();
  if (say) toast("Listen along ended.");
}

// Host: listen along to what's playing now, in a chat.
export async function startListenAlong() {
  const t = P.player.current;
  const target = listenTarget(t);
  if (!target) { toast("Listen along works with online albums and radio stations. Your own files stay on this device."); return null; }
  if (isPicking()) { toast("Open FreeMusic on its own to listen along: this window is choosing something for a chat."); return null; }
  let tracks = [], index = 0;
  if (target.kind === "album") {
    try { tracks = (await archiveItem(target.id)).tracks; } catch { toast("Couldn't load this album to listen along."); return null; }
    index = Math.max(0, tracks.findIndex((x) => x.file === t.file));
  }
  const route = target.kind === "album" ? "#/album/" + encodeURIComponent(target.id) : "#/radio/station/" + target.id;
  const session = startSync({ app: "music", item: listenItem(target), route });
  const card = listenCard(t, session.id, index);
  if (!card) { session.end(); toast("This can't be sent to a chat."); return null; }
  bind(session, target, tracks);
  sendToMessenger({ card });
  return session;
}

// Guest: a route with ?sync=<id>. Asks first; nothing plays or joins until Join.
const offered = new Set();
export async function offerFromRoute(hash = location.hash) {
  const r = readListenRoute(hash);
  if (!r || offered.has(r.sid)) return;
  offered.add(r.sid);
  const cur = listenSession();
  if (cur && cur.id === r.sid) return;
  const ok = await dialog({
    title: "Listen along, live",
    body: h("div.stack", h("p", r.kind === "station" ? "A friend invited you to listen to this station together through a FreeMessenger chat." : "A friend invited you to listen to this album together through a FreeMessenger chat."),
      h("p.muted.small", r.kind === "station" ? "Play and pause follow theirs, and you can pause for everyone." : "The song, play, pause, seeking and speed follow theirs, and you can pause, seek or pick a song for everyone.")),
    actions: [{ label: "Not now", value: false }, { label: "Join", value: true, primary: true }],
  });
  if (ok !== true) return;
  let tracks = [];
  try {
    if (r.kind === "album") {
      tracks = (await archiveItem(r.id)).tracks;
      if (!tracks.length) throw new Error("empty");
      P.setQueue(tracks, Math.min(r.track, tracks.length - 1), { keepOrder: true });
    } else {
      const list = await stationsByUuid([r.id]);
      if (!list || !list[0]) throw new Error("gone");
      P.setQueue([stationTrack(list[0])], 0, { keepOrder: true });
    }
  } catch { toast(r.kind === "station" ? "Couldn't find that station." : "Couldn't load that album."); return; }
  const session = joinSync(r.sid, { app: "music", item: listenItem(r) });
  if (!session) return;
  bind(session, r, tracks);
}
