// Watch together in a chat (live). The host starts a session (core/messenger.js
// startSync), sends a "watch" card with the session id in its route through
// FreeMessenger, and keeps FreeMessenger open on that chat: the messenger relays
// play / pause / seek / speed between the FreeVideo tabs as ephemeral chat
// messages. The friend's FreeVideo opens the card's route and joins only after
// they tap Join. The host is the authority; friends can pause, play and seek
// for everyone (their player asks the host). Each side streams its own copy.
//
// Only public catalogue videos (cards.js CARD_SOURCES), never files on this
// device, the media server or pasted links, and only sources the profile may
// use (allow.js).
import { h, toast, isPicking, startSync, joinSync, syncMedia, syncBar } from "../core/core.js";
import { profiles } from "./ctx.js";
import { liveWatchCard, liveItem, cardBlocked, sendCard } from "./cards.js";
import { vi } from "./ui.js";

let live = null; // { session, binding, player, bar, off }
export const liveSession = () => (live && !live.session.ended ? live.session : null);

// The player as syncMedia() sees it.
export function videoMedia(player) {
  const v = player.v;
  return {
    get: () => ({ t: player.time, playing: !v.paused && !v.ended, rate: v.playbackRate || 1 }),
    play: () => player.play(),
    pause: () => player.pause(),
    seek: (t) => player.seekTo(t),
    // Speed nudges go straight to the element (not the saved per-video speed).
    setRate: (r) => { v.playbackRate = r; },
    duration: () => player.duration,
    onEvent(cb) {
      const map = { play: "play", pause: "pause", seeking: "seek", ratechange: "rate" };
      const f = (e) => cb(map[e.type] || e.type);
      Object.keys(map).forEach((k) => v.addEventListener(k, f));
      return () => Object.keys(map).forEach((k) => v.removeEventListener(k, f));
    },
  };
}

function bind(session, player) {
  stopLive(false);
  const binding = syncMedia(session, videoMedia(player));
  const bar = syncBar(session, { what: "watch together" });
  if (bar) document.body.append(bar);
  const onDestroy = (e) => { if (e.detail === player) stopLive(); };
  addEventListener("fv:player-destroy", onDestroy);
  const offStatus = session.onStatus((s) => {
    document.documentElement.classList.toggle("party-on", s === "live");
    if (s === "ended") { if (live && live.session === session) { toast("Watch together ended."); cleanup(); } }
  }, { now: true });
  live = { session, binding, player, bar, off: () => { removeEventListener("fv:player-destroy", onDestroy); offStatus(); } };
}
function cleanup() {
  if (!live) return;
  const l = live;
  live = null;
  try { l.binding.stop(); } catch {}
  try { l.off(); } catch {}
  if (l.bar) l.bar.remove();
  document.documentElement.classList.remove("party-on");
}
export function stopLive(say = true) {
  if (!live) return;
  const s = live.session;
  cleanup();
  s.end();
  if (say) toast("Watch together ended.");
}

// Host: start a live session for what's playing and send its card.
export async function startLive(info, player) {
  const why = cardBlocked(info, profiles.current());
  if (why) { toast(why); return null; }
  if (isPicking()) { toast("Open FreeVideo on its own to watch together live: this window is choosing something for a chat."); return null; }
  const session = startSync({ app: "video", item: liveItem(info), route: `#/watch/${info.source}/${encodeURIComponent(info.id)}` });
  const card = liveWatchCard(info, session.id, player ? player.time : 0, profiles.current());
  if (!card) { session.end(); toast("This video can't be sent to a chat."); return null; }
  bind(session, player);
  await sendCard(card);
  return session;
}

// Guest: the watch page found ?sync=<id> in its route. Nothing is joined until
// the viewer taps Join.
export function offerJoin(player, info, sid) {
  const why = cardBlocked(info, profiles.current());
  if (why) { toast("Can't watch together: " + why); return; }
  const cur = liveSession();
  if (cur && cur.id === sid) return;
  const join = () => {
    player.hideOverlayIf("sync");
    const session = joinSync(sid, { app: "video", item: liveItem(info) });
    if (!session) { toast("That watch-together link is damaged."); return; }
    bind(session, player);
    player.play(); // inside the tap, so the browser lets it play; the host's state takes over at once
  };
  const show = () => player.showOverlay("sync", vi("devices"), h("h3", "Watch together, live"),
    h("p.muted", "A friend invited you to watch this in sync through a FreeMessenger chat. Play, pause, seeking and speed follow theirs, and you can pause or seek for everyone."),
    h("div.row.wrap.center",
      h("button.btn.primary", { type: "button", dataset: { act: "sync-join" }, onclick: join }, vi("devices"), "Join"),
      h("button.btn.ghost", { type: "button", onclick: () => player.hideOverlayIf("sync") }, "Not now")));
  if (player.v.readyState >= 1) show(); else player.v.addEventListener("loadedmetadata", show, { once: true });
}

// The "Watch together in a chat" part of the Watch together dialog.
export function liveSection(info, player, close) {
  const box = h("div.stack.live-sync");
  const draw = () => {
    const s = liveSession();
    if (s) {
      box.replaceChildren(h("h3", "Watch together in a chat"),
        h("div.party-status.on", vi("devices"), h("div", h("strong", s.status === "live" ? "Live" : "Starting…"),
          h("div.muted.small", s.role === "host" ? "You're the host: play, pause, seeking and speed go to everyone in the chat." : "Following your friend. Pausing or seeking here does it for everyone."))),
        h("div.row.wrap", h("button.btn.ghost", { type: "button", onclick: () => { stopLive(); draw(); } }, vi("close"), "End live session")));
      return;
    }
    const why = cardBlocked(info, profiles.current());
    box.replaceChildren(h("h3", "Watch together in a chat"),
      why ? h("p.muted.small", why) : h("p.muted.small", "Stay in sync live through a FreeMessenger chat: play, pause, seeking and speed. Keep FreeMessenger open on that chat while you watch."),
      why ? null : h("div.row.wrap", h("button.btn.primary", { type: "button", dataset: { act: "sync-start" }, onclick: async () => { const s = await startLive(info, player); if (s) { if (close) close(); } } }, vi("chat"), "Watch together in a chat")));
  };
  draw();
  return box;
}
