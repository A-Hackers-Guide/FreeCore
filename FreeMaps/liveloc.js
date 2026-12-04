// Live location in a FreeMessenger chat (core/messenger.js startLocShare /
// joinLocShare, README "Messenger integration" section 6).
//
// Sharer: "Share live location in a chat" (main menu, place sheet, navigation
// menu, palette) -> pick 15 min / 1 h / 8 h -> a "Live location" card goes to
// a chat through the usual send flow (in pick mode straight back to the chat
// that asked, keeping this tab open). While the session lasts, this tab sends
// its position (rounded to about 1 m, at most every 5 s and only after moving
// more than 10 m, or once a minute standing still) on BroadcastChannel
// "fc-sync"; an open FreeMessenger tab passes it to that chat as an ephemeral
// message (never stored, never in the history). A bar says "Sharing live
// location" with a Stop button the whole time. It ends on Stop, when the time
// is up, or when this tab closes (pagehide).
//
// Viewer: the card opens "#/live?sync=<id>&until=<ms>", which asks first;
// only after "Show on map" does this tab join. The friend's marker, accuracy
// circle, "updated 12 s ago" and a straight-line distance / rough time from
// you (only if FreeMaps already knows where you are) live in memory for the
// session and are gone when it ends. Your own position is never sent.
import { h, toast, dialog, fmt, isPicking, returnCard, sendToMessenger, startLocShare, joinLocShare, syncBar, locGate, roundLoc, LOC_DURATIONS } from "../core/core.js";
import { app, ico, header, errorBox } from "./ui.js";
import { Loc } from "./location.js";
import { liveLocCard, readLiveRoute, liveSummary, durationLabel } from "./msgcard.js";

const STALE_MS = 120e3; // a friend's position older than this is drawn grey
let sharing = null;     // { session, bar, off }
let viewing = null;     // { session, bar, loc, centred, off }

export const shareSession = () => (sharing && !sharing.session.ended ? sharing.session : null);
export const viewSession = () => (viewing && !viewing.session.ended ? viewing.session : null);
const left = (until) => durationLabel(Math.max(1, Math.ceil((until - Date.now()) / 60e3)) * 60e3);

/* ================================================================ sharing */

export async function shareLiveDialog() {
  const cur = shareSession();
  if (cur) {
    const stop = await dialog({ title: "Sharing your live location",
      body: h("p.muted", `Your live location goes to the chat for ${left(cur.until)} more, while this tab stays open.`),
      actions: [{ label: "Keep sharing" }, { label: "Stop sharing", value: true, danger: true }] });
    if (stop) stopSharing();
    return null;
  }
  let closer = null;
  const choice = (ms) => h("button.btn" + (ms === LOC_DURATIONS[1] ? ".primary" : ""), { type: "button", dataset: { dur: String(ms) }, onclick: () => closer && closer(ms) },
    ico("timer"), h("span", durationLabel(ms)));
  const ms = await dialog({
    title: "Share live location in a chat",
    body: h("div.stack.fm-livepick",
      h("p", "People in the chat you choose see where you are on their map, live, until the time runs out or you tap Stop."),
      h("div.fm-actions.fm-livedur", { role: "group", "aria-label": "For how long" }, LOC_DURATIONS.map(choice)),
      h("p.muted.small", "Only while this tab stays open and FreeMessenger is open on that chat. Your position passes through the chat without being saved there or in its history, at most every 5 seconds and only when you move more than 10 m.")),
    actions: [{ label: "Cancel" }],
    onOpen: (_b, close) => { closer = close; },
  });
  return LOC_DURATIONS.includes(ms) ? startSharing(ms) : null;
}

export async function startSharing(durationMs) {
  if (shareSession()) { toast("You're already sharing your live location."); return null; }
  let first;
  try { first = await app.locate(); } catch { return null; }
  if (Loc.simulating) { toast("Stop the drive simulation first: it would be shared as your location."); return null; }
  const session = startLocShare({ durationMs });
  const card = liveLocCard({ sid: session.id, until: session.until, durationMs });
  if (!card) { session.end(); toast("Couldn't make the live location card."); return null; }
  bindShare(session, first);
  // In pick mode the card goes back to the chat that opened FreeMaps, and this
  // tab stays open to keep sending.
  if (isPicking()) { if (!returnCard(card, { stay: true })) { stopSharing("Couldn't hand this back to FreeMessenger."); return null; } }
  else await sendToMessenger({ card });
  return session;
}

function bindShare(session, first) {
  let last = null; // { lat, lon, at } of the last position sent
  const push = (p, force = false) => {
    if (!p || session.ended || p.simulated) return;
    const now = Date.now();
    if (now - (p.timestamp || 0) > STALE_MS) return; // an old fix isn't "live"
    const fix = { lat: p.lat, lon: p.lon, accuracy: p.accuracy };
    if (!force && !locGate(last, fix, now)) return;
    const r = roundLoc(fix);
    if (r && session.send(fix)) last = { ...r, at: now };
  };
  const offPos = Loc.on("position", (p) => push(p));
  // Standing still sends nothing new, so look again now and then (refresh once a minute).
  const timer = setInterval(() => push(Loc.last), 5000);
  // Someone opened it: send where we are now (the session still keeps to 1 per 5 s).
  const offMsg = session.on((m) => { if (m.type === "join") push(Loc.last, true); });
  // Stop on the bar ends the session; the status listener below cleans up.
  const bar = syncBar(session, { what: "share your live location", endLabel: "Stop",
    text: (s, ss) => {
      const t = `Sharing live location · ${left(ss.until)} left`;
      if (s === "live") { const n = ss.peerCount; return n ? `${t} · seen by ${n}` : t; }
      if (s === "waiting") return `${t} · keep that chat open in FreeMessenger`;
      if (s === "connecting") return `${t} · looking for FreeMessenger…`;
      return null; // no-messenger: "Open FreeMessenger to …" + its button
    } });
  if (bar) { bar.classList.add("fm-livebar"); bar.dataset.role = "share"; document.body.append(bar); }
  const offStatus = session.onStatus((s) => {
    if (s !== "ended" || !sharing || sharing.session !== session) return;
    const expired = session.until && Date.now() >= session.until;
    cleanupShare();
    toast(expired ? "Your live location share has ended (time's up)." : "You're no longer sharing your live location.");
  }, { now: false });
  sharing = { session, bar, off: () => { offPos(); clearInterval(timer); offMsg(); offStatus(); } };
  push(first, true);
}
function cleanupShare() {
  if (!sharing) return;
  const s = sharing;
  sharing = null;
  try { s.off(); } catch {}
  if (s.bar) s.bar.remove();
}
export function stopSharing(msg = "You stopped sharing your live location.") {
  if (!sharing) return;
  const s = sharing.session;
  cleanupShare();
  s.end();
  if (msg) toast(msg);
}

/* ================================================================ viewing */

function bindView(session) {
  stopViewing(false);
  const v = { session, bar: null, loc: null, centred: false, off: null };
  const offMsg = session.on((m) => {
    if (m.type !== "loc" || !m.host) return;
    v.loc = { lat: m.lat, lon: m.lon, acc: m.acc, got: Date.now() };
    if (!v.centred && app.focus) { v.centred = true; app.focus(m.lon, m.lat, Math.max(app.map.zoom, 15)); }
    app.map.redraw();
    if (app.onLiveUpdate) app.onLiveUpdate();
  });
  const bar = syncBar(session, { what: "see the live location", endLabel: "Stop",
    text: (s) => {
      if (s !== "live" && s !== "lost") return null;
      if (!v.loc) return "Live location · waiting for the first position…";
      const sum = liveSummary(v.loc, app.lastPos(), Date.now());
      return `Live location · updated ${agoText(sum.ago)}${sum.dist != null ? " · " + fmt.distance(sum.dist) + " away" : ""}`;
    } });
  if (bar) { bar.classList.add("fm-livebar"); bar.dataset.role = "view"; document.body.append(bar); }
  const offStatus = session.onStatus((s) => {
    if (s === "ended" && viewing && viewing.session === session) {
      const expired = session.until && Date.now() >= session.until;
      cleanupView();
      toast(expired ? "The live location share has ended (time's up)." : "Live location ended.");
      if (app.onLiveUpdate) app.onLiveUpdate();
    }
  }, { now: false });
  v.bar = bar;
  v.off = () => { offMsg(); offStatus(); };
  viewing = v;
  app.map.redraw();
}
function cleanupView() {
  if (!viewing) return;
  const v = viewing;
  viewing = null;
  v.loc = null; // nothing about the other person outlives the session
  try { v.off(); } catch {}
  if (v.bar) v.bar.remove();
  app.map.redraw();
}
export function stopViewing(say = false) {
  if (!viewing) return;
  const s = viewing.session;
  cleanupView();
  s.end();
  if (say) toast("Stopped showing the live location.");
  if (app.onLiveUpdate) app.onLiveUpdate();
}
const agoText = (s) => (s < 5 ? "just now" : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`);

// The friend's marker: accuracy circle, an orange dot, grey when stale.
export function initLiveLayer() {
  app.map.addLayer({
    id: "liveloc", z: 99,
    draw(ctx, m) {
      const loc = viewing && viewing.loc;
      if (!loc) return;
      const [x, y] = m.project(loc.lon, loc.lat);
      const stale = Date.now() - loc.got > STALE_MS || (viewing.session.status === "lost");
      const col = stale ? "#8a9099" : "#f06a1d";
      const r = loc.acc / m.metersPerPixel();
      if (r > 10) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = stale ? "rgba(138,144,153,.14)" : "rgba(240,106,29,.14)"; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = stale ? "rgba(138,144,153,.45)" : "rgba(240,106,29,.45)"; ctx.stroke();
      }
      ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.strokeText("Friend", x, y + 14);
      ctx.fillStyle = "#222"; ctx.fillText("Friend", x, y + 14);
    },
  });
  // A redraw a second keeps "stale" honest even when nothing moves.
  setInterval(() => { if (viewing && viewing.loc) app.map.redraw(); }, 1000);
}

// #/live?sync=<id>&until=<ms>: asks first, then shows the friend's position.
export function liveView(_params, query, isCurrent) {
  app.view("live", "half");
  const r = readLiveRoute(query);
  const head = header("Live location", { onClose: app.back });
  if (!r) return h("div.fm-live", head, errorBox("This live location link is damaged."));
  const mine = shareSession();
  if (mine && mine.id === r.sid) {
    return h("div.fm-live", head, h("p.fm-livep", "This is your own live location."),
      h("div.fm-actions", h("button.btn", { type: "button", onclick: () => stopSharing() }, ico("close"), h("span", "Stop sharing"))));
  }
  const cur = viewSession();
  if (cur && cur.id === r.sid) return statusPanel(head, isCurrent);
  if (r.until <= Date.now()) return h("div.fm-live", head, h("p.fm-livep.muted", "This live location share has ended."));
  return h("div.fm-live", head,
    h("p.fm-livep", `Someone in your chat is sharing their live location until ${fmt.clock(new Date(r.until))}.`),
    h("p.fm-livep.muted.small", "Show it on your map? It updates while this tab and that chat in FreeMessenger are open. Your own location isn't shared, and nothing about theirs is saved."),
    h("div.fm-actions",
      h("button.btn.primary", { type: "button", dataset: { act: "live-join" }, onclick: () => {
        const s = joinLocShare(r.sid, { until: r.until });
        if (!s) { toast("This live location share has ended."); app.back(); return; }
        bindView(s);
        app.router.render();
      } }, ico("myLocation"), h("span", "Show on map")),
      h("button.btn", { type: "button", onclick: app.back }, h("span", "Not now"))));
}

function statusPanel(head, isCurrent) {
  const info = h("div.fm-livestatus", { role: "status", "aria-live": "polite" });
  const acts = h("div.fm-actions",
    h("button.btn.primary", { type: "button", onclick: () => { const v = viewing; if (v && v.loc) app.focus(v.loc.lon, v.loc.lat, Math.max(app.map.zoom, 15)); } }, ico("place"), h("span", "Show on map")),
    h("button.btn", { type: "button", dataset: { act: "live-stop" }, onclick: () => { stopViewing(true); app.back(); } }, ico("close"), h("span", "Stop")));
  const draw = () => {
    const v = viewing;
    acts.hidden = !v;
    if (!v) { info.replaceChildren(h("p.fm-livep.muted", "The live location share has ended.")); return; }
    const s = v.session;
    const rows = [];
    if (!v.loc) rows.push(h("p.fm-livep.muted", s.status === "no-messenger" ? "Open FreeMessenger on that chat to see the live location." : "Waiting for the first position… keep that chat open in FreeMessenger."));
    else {
      const sum = liveSummary(v.loc, app.lastPos(), Date.now());
      rows.push(h("p.fm-livep", h("b", `Updated ${agoText(sum.ago)}`), ` · ±${v.loc.acc} m`));
      if (sum.dist != null) rows.push(h("p.fm-livep", `${fmt.distance(sum.dist)} away in a straight line` + (sum.etaMin ? ` · about ${fmt.duration(sum.etaMin * 60)} ${sum.mode === "foot" ? "on foot" : "by car"}` : "")));
      else rows.push(h("p.fm-livep.muted.small", "Turn on your location to see how far away they are."));
      if (s.status === "lost") rows.push(h("p.fm-livep.muted.small", "No word from them for a while: the position may be out of date."));
    }
    rows.push(h("p.fm-livep.muted.small", `Shared until ${fmt.clock(new Date(s.until))}.`));
    info.replaceChildren(...rows);
  };
  draw();
  const timer = setInterval(() => { if (!info.isConnected && !isCurrent()) { clearInterval(timer); return; } draw(); }, 1000);
  app.onLeave(() => clearInterval(timer));
  app.onLiveUpdate = draw;
  app.onLeave(() => { if (app.onLiveUpdate === draw) app.onLiveUpdate = null; });
  return h("div.fm-live", head, info, acts);
}
