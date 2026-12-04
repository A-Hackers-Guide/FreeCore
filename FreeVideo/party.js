// Watch together.
//  1. A link with a shared start time, sent through FreeMessenger (or copied):
//     everyone who opens it starts at the same moment (clocks are NTP-synced).
//  2. Live in a chat (livesync.js): play / pause / seek / speed relayed by
//     FreeMessenger between the tabs, for public catalogue videos.
//  3. A live sync session over WebRTC, set up by copy/paste (or QR) of an
//     offer and an answer code: no server, no account. A data channel keeps
//     play / pause / seek / speed in sync both ways. A public STUN server
//     (stun.l.google.com) helps find a route between networks; choose
//     "Same network only" to use none. Video never goes through the
//     connection: each side plays its own copy.
import { h, toast, dialog, fmt, sendToMessenger, shareOrCopy } from "../core/core.js";
import { appURL, watchPath, nav, profiles } from "./ctx.js";
import { watchCard, sendCard, sendLabel } from "./cards.js";
import { syncDecision, clockSkew, syncedStartPos, packSignal, unpackSignal, slimSDP } from "./extras.js";
import { qrSVG } from "./qr.js";
import { peerMessage, rateLimiter } from "./safe.js";
import { vi } from "./ui.js";
import { liveSection } from "./livesync.js";

const STUN = [{ urls: "stun:stun.l.google.com:19302" }];

/* --------------------------------------------------------- synced link */

// ?t=<pos>&at=<epoch ms>: the position t is reached at wall-clock `at`.
export function partyLink(info, t, startAt) {
  return appURL(watchPath(info.source, info.id, info.ep, 0)).replace(/\?.*$/, "") + `?${info.ep ? "ep=" + encodeURIComponent(info.ep) + "&" : ""}t=${Math.floor(t)}&at=${startAt}`;
}
// Called by the watch page when a link has ?at=: waits (paused, with a
// countdown) for a start time in the future, or jumps ahead for a past one.
export function applySyncedStart(player, t0, at) {
  const now = Date.now();
  if (!(at > 0) || Math.abs(now - at) > 6 * 3600000) return false;
  if (at <= now) { player.seekTo(t0 + syncedStartPos(at, now, player.v.playbackRate || 1)); player.play(); return true; }
  player.pause();
  player.seekTo(t0);
  const sec = h("strong.party-count");
  const tick = () => {
    const left = Math.ceil((at - Date.now()) / 1000);
    if (player.destroyed) return clearInterval(iv);
    if (left <= 0) { clearInterval(iv); player.hideOverlayIf("party"); player.seekTo(t0 + syncedStartPos(at, Date.now(), 1)); player.play(); return; }
    sec.textContent = left >= 60 ? fmt.time(left) : left + " s";
  };
  const iv = setInterval(tick, 250);
  tick();
  player.showOverlay("party", vi("devices"), h("h3", "Watching together"), h("p.muted", "Starting for everyone in ", sec),
    h("div.row.wrap.center", h("button.btn.ghost", { type: "button", onclick: () => { clearInterval(iv); player.hideOverlay(); player.play(); } }, "Start now (just me)")));
  return true;
}

/* -------------------------------------------------------- live session */

class Session {
  constructor() { this.pc = null; this.dc = null; this.player = null; this.state = "idle"; this.skew = 0; this.mute = 0; this.listeners = new Set(); this.unbind = null; this.peerTitle = ""; }
  get connected() { return this.state === "connected"; }
  emit() { for (const f of this.listeners) try { f(this.state); } catch {} updateBadge(); }
  setState(s) { this.state = s; this.emit(); }

  newPC(lanOnly) {
    this.close(true);
    const pc = new RTCPeerConnection({ iceServers: lanOnly ? [] : STUN });
    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const s = pc.connectionState;
      if (s === "failed") { toast("Watch together: the connection failed. Try again, or use “Same network only” on the same Wi-Fi."); this.close(); }
      else if (s === "disconnected") { this.setState("reconnecting"); clearTimeout(this._dt); this._dt = setTimeout(() => { if (pc === this.pc && pc.connectionState !== "connected") { toast("Watch together ended (the other side left)."); this.close(); } }, 8000); }
      else if (s === "connected" && this.dc && this.dc.readyState === "open") this.setState("connected");
    };
    return pc;
  }
  async gathered(pc) {
    if (pc.iceGatheringState === "complete") return;
    await new Promise((res) => {
      const t = setTimeout(res, 5000);
      pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
    });
  }
  // Host side: -> offer code
  async createOffer({ lanOnly = false } = {}) {
    const pc = this.newPC(lanOnly);
    this.wire(pc.createDataChannel("fv-sync", { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await this.gathered(pc);
    this.setState("offering");
    return packSignal({ type: "offer", sdp: slimSDP(pc.localDescription.sdp) });
  }
  async acceptAnswer(code) {
    const sig = unpackSignal(code);
    if (sig.type !== "answer") throw new Error("That's an invitation code. Paste the answer code your friend sent back.");
    if (!this.pc || this.state !== "offering") throw new Error("Start a new session first.");
    await this.pc.setRemoteDescription({ type: "answer", sdp: sig.sdp });
    this.setState("connecting");
  }
  // Guest side: offer code -> answer code
  async answer(code, { lanOnly = false } = {}) {
    const sig = unpackSignal(code);
    if (sig.type !== "offer") throw new Error("That's an answer code. Paste the invitation code instead.");
    const pc = this.newPC(lanOnly);
    pc.ondatachannel = (e) => this.wire(e.channel);
    await pc.setRemoteDescription({ type: "offer", sdp: sig.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await this.gathered(pc);
    this.setState("connecting");
    return packSignal({ type: "answer", sdp: slimSDP(pc.localDescription.sdp) });
  }
  wire(dc) {
    this.dc = dc;
    dc.onopen = () => {
      this.setState("connected");
      toast("Watch together: connected");
      this.send({ type: "hello", path: nav.mini ? nav.mini.href : "", title: document.title.replace(/ — FreeVideo$/, "") });
      this.ping();
      clearInterval(this._pi);
      this._pi = setInterval(() => { this.ping(); this.sendState(true); }, 5000);
    };
    dc.onclose = () => { if (dc === this.dc) { toast("Watch together ended."); this.close(); } };
    // Every message is untrusted: size-capped, validated and rebuilt by
    // peerMessage(), rate limited, and only known watch routes can be opened.
    const allow = rateLimiter(40, 1000);
    dc.onmessage = (e) => { if (!allow()) return; const m = peerMessage(e.data); if (m) try { this.onMsg(m); } catch {} };
  }
  send(m) { if (this.dc && this.dc.readyState === "open") this.dc.send(JSON.stringify(m)); }
  ping() { this.send({ type: "ping", t0: Date.now() }); }
  onMsg(m) {
    const p = this.player;
    switch (m.type) {
      case "ping": this.send({ type: "pong", t0: m.t0, tr: Date.now() }); break;
      case "pong": { const t1 = Date.now(); if (t1 - m.t0 < 3000) this.skew = this.skew ? this.skew * 0.7 + clockSkew(m.t0, m.tr, t1) * 0.3 : clockSkew(m.t0, m.tr, t1); break; }
      case "hello":
        this.peerTitle = m.title || "";
        this.emit();
        // The one who isn't watching anything follows the other.
        if (m.path && !nav.player) location.hash = m.path;
        else if (m.refused && !nav.player) toast("Watch together: your friend is playing a link. Paste the same link to follow along.");
        break;
      case "open":
        if (m.path && (!nav.mini || nav.mini.path !== m.path.split("?")[0])) { toast("Watch together: " + (m.title || "opening the next video")); location.hash = m.path; }
        else if (m.refused) toast("Watch together: your friend opened a link. Paste the same link to follow along.");
        break;
      case "state": {
        if (!p || p.destroyed || !p.media || m.key !== p.media.key) return;
        const local = { playing: !p.v.paused && !p.v.ended, t: p.time, rate: p.v.playbackRate };
        // Remote clock -> ours: their `at` + skew.
        const d = syncDecision(local, m, Date.now(), { tolerance: m.periodic ? 1.5 : 0.5, skew: -this.skew });
        if (d.seek == null && d.play == null && d.rate == null) return;
        this.mute = Date.now() + 800;
        if (d.rate != null) p.v.playbackRate = d.rate;
        if (d.seek != null) p.seekTo(d.seek);
        if (d.play === true) p.play(); else if (d.play === false) p.pause();
        if (!m.periodic) p.flash(m.playing ? "play" : "pause", "Friend: " + (m.playing ? "play" : "pause") + " · " + fmt.time(m.t), 1200);
        break;
      }
    }
  }
  sendState(periodic = false) {
    const p = this.player;
    if (!p || p.destroyed || !p.media || !this.connected) return;
    if (!periodic && Date.now() < this.mute) return;
    if (periodic && p.v.paused) return;
    this.send({ type: "state", key: p.media.key, playing: !p.v.paused && !p.v.ended, t: p.time, rate: p.v.playbackRate, at: Date.now(), periodic });
  }
  // Called by the watch page for every new player.
  bind(player, r) {
    if (this.unbind) this.unbind();
    this.player = player;
    const v = player.v;
    const send = () => this.sendState(false);
    const evs = ["play", "pause", "seeked", "ratechange"];
    evs.forEach((e) => v.addEventListener(e, send));
    const onDestroy = (e) => { if (e.detail === player && this.unbind) this.unbind(); };
    addEventListener("fv:player-destroy", onDestroy);
    this.unbind = () => { evs.forEach((e) => v.removeEventListener(e, send)); removeEventListener("fv:player-destroy", onDestroy); if (this.player === player) this.player = null; this.unbind = null; };
    if (this.connected && r) this.send({ type: "open", path: nav.mini ? nav.mini.href : "", title: r.info.title });
  }
  close(silent = false) {
    clearInterval(this._pi); clearTimeout(this._dt);
    try { this.dc && this.dc.close(); } catch {}
    try { this.pc && this.pc.close(); } catch {}
    this.dc = null; this.pc = null; this.skew = 0; this.peerTitle = "";
    if (!silent) this.setState("idle"); else this.state = "idle";
  }
}
export const session = new Session();

function updateBadge() {
  document.documentElement.classList.toggle("party-on", session.connected);
  const p = session.player;
  if (p && p.el) p.el.classList.toggle("party-on", session.connected);
}

/* --------------------------------------------------------------- dialog */

const codeBox = (code) => {
  const ta = h("textarea.input.code", { readonly: true, rows: 4, "aria-label": "Code", onfocus: (e) => e.target.select() });
  ta.value = code;
  let qr = null;
  try { qr = h("div.qr", { html: qrSVG(code, { ecl: "L" }) }); } catch { qr = h("p.muted.small", "Too long for a QR code: copy and paste it instead."); }
  return h("div.stack", ta, h("div.row.wrap",
    h("button.btn.primary.sm", { type: "button", onclick: () => navigator.clipboard.writeText(code).then(() => toast("Code copied")).catch(() => { ta.select(); toast("Select and copy the code"); }) }, vi("link"), "Copy code"),
    navigator.share ? h("button.btn.ghost.sm", { type: "button", onclick: () => navigator.share({ text: code }).catch(() => {}) }, vi("share"), "Share…") : null,
    h("button.btn.ghost.sm", { type: "button", onclick: () => sendToMessenger({ text: code }) }, vi("chat"), "Send in FreeMessenger")), qr);
};

// The "Watch together" dialog from the player menu / command palette.
export function partyDialog(info, player) {
  const body = h("div.stack.party");
  let close = null;
  const t = player ? player.time : 0;
  const lan = h("input", { type: "checkbox" });
  const lanRow = h("label.row.setting", h("div.grow", h("div", "Same network only"), h("div.muted.small", "Don't use the public STUN server. Works on the same Wi-Fi / LAN.")), h("span.switch", lan, h("i")));
  const paste = (placeholder) => h("textarea.input.code", { rows: 3, placeholder, "aria-label": placeholder, onkeydown: (e) => e.stopPropagation() });

  function main() {
    if (session.connected || session.state === "reconnecting") {
      body.replaceChildren(
        h("div.party-status.on", vi("devices"), h("div", h("strong", session.state === "reconnecting" ? "Reconnecting…" : "Connected"), h("div.muted.small", session.peerTitle ? "Friend is on: " + session.peerTitle : "Play, pause, seeking and speed stay in sync both ways."))),
        h("div.row.wrap", h("button.btn.ghost", { type: "button", onclick: () => { session.close(); main(); } }, vi("close"), "End session")));
      return;
    }
    const delays = [[0, "Now"], [30, "In 30 s"], [60, "In 1 min"], [120, "In 2 min"], [300, "In 5 min"]];
    let delay = 60;
    const chips = h("div.row.wrap", delays.map(([s, l]) => h("button.chip" + (s === delay ? ".on" : ""), { type: "button", onclick: (e) => { delay = s; chips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); } }, l)));
    const startLink = () => { const at = Date.now() + delay * 1000; return { at, url: partyLink(info, t, at) }; };
    const goSelf = (at) => { if (player && delay > 0) applySyncedStart(player, t, at); };
    body.replaceChildren(
      // Live over a FreeMessenger chat (livesync.js); public catalogue videos only.
      info ? liveSection(info, player, () => close && close()) : null,
      info ? h("hr") : null,
      info && !info.noShare ? h("div.stack",
        h("h3", "Send a “start together” link"),
        h("p.muted.small", `Everyone who opens it starts at ${fmt.time(t)}, at the same moment.`), chips,
        h("div.row.wrap",
          h("button.btn.primary", { type: "button", dataset: { card: "watch" }, onclick: () => {
            const { at, url } = startLink();
            // A "watch" card (cards.js); plain text + link where a card can't go (e.g. live channels).
            const card = watchCard(info, t, at, profiles.current());
            if (card) sendCard(card);
            else if (sendLabel() === "Send to chat") { toast("This video can't be sent to a chat."); return; }
            else sendToMessenger({ text: `Watch “${info.title}” with me (starts ${delay ? "in " + (delay >= 60 ? delay / 60 + " min" : delay + " s") : "now"}):`, url });
            goSelf(at); close && close();
          } }, vi("chat"), sendLabel()),
          h("button.btn.ghost", { type: "button", onclick: () => { const { at, url } = startLink(); shareOrCopy({ title: info.title, text: "Watch with me:", url }); goSelf(at); } }, vi("share"), "Share / copy link"))) :
        h("p.muted.small", "This video is on your device or server, so friends can't open a link to it. A live session still works if they have the same video."),
      h("hr"),
      h("h3", "Live sync session"),
      h("p.muted.small", "Keeps play, pause and seeking in sync while you're both watching (each of you streams your own copy). Set up by swapping two codes, by chat or QR."),
      "RTCPeerConnection" in window ? h("div.row.wrap",
        h("button.btn.ghost", { type: "button", onclick: host }, vi("add"), "Start a session"),
        h("button.btn.ghost", { type: "button", onclick: join }, vi("link"), "Join with a code")) : h("p.muted.small", "This browser doesn't support WebRTC."),
      lanRow);
  }
  async function host() {
    body.replaceChildren(h("div.center", h("span.spinner"), h("p.muted.small", "Preparing an invitation…")));
    try {
      const code = await session.createOffer({ lanOnly: lan.checked });
      const ans = paste("Paste your friend's answer code (FV1.…)");
      body.replaceChildren(h("h3", "1. Send this invitation"), codeBox(code), h("h3", "2. Paste their answer"), ans,
        h("div.row.wrap", h("button.btn.primary", { type: "button", onclick: async () => {
          try { await session.acceptAnswer(ans.value); waitConnected(); } catch (e) { toast(e.message || String(e)); }
        } }, "Connect"), h("button.btn.ghost", { type: "button", onclick: () => { session.close(); main(); } }, "Cancel")));
    } catch (e) { toast("Couldn't start: " + (e.message || e)); main(); }
  }
  function join() {
    const inv = paste("Paste the invitation code (FV1.…)");
    body.replaceChildren(h("h3", "1. Paste the invitation"), inv, lanRow,
      h("div.row.wrap", h("button.btn.primary", { type: "button", onclick: async () => {
        try {
          body.replaceChildren(h("div.center", h("span.spinner")));
          const code = await session.answer(inv.value, { lanOnly: lan.checked });
          body.replaceChildren(h("h3", "2. Send this answer back"), codeBox(code), h("p.muted.small", "You're connected as soon as they paste it."), h("div.party-status", h("span.spinner.sm"), "Waiting for your friend…"));
          waitConnected();
        } catch (e) { toast(e.message || String(e)); join(); }
      } }, "Make my answer"), h("button.btn.ghost", { type: "button", onclick: main }, "Back")));
  }
  function waitConnected() {
    const f = (s) => { if (s === "connected") { session.listeners.delete(f); main(); } else if (s === "idle") { session.listeners.delete(f); main(); } };
    session.listeners.add(f);
    if (session.connected) f("connected");
  }
  main();
  dialog({ title: "Watch together", body, wide: true, onOpen: (_, c) => { close = c; } });
}
