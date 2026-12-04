// Party queue: friends add songs to the host's queue from their own phones,
// with no server and no account. The host makes an invitation code, a guest
// pastes it and sends back an answer code (copy / paste, share sheet or
// FreeMessenger), and a WebRTC data channel connects the two. A public STUN
// server (stun.l.google.com) helps find a route between networks; "Same
// network only" uses none. Only references to free, legal music travel
// (Internet Archive songs, LibriVox, radio stations by id); the host rebuilds
// every address itself and never plays a URL sent by a guest. Audio never goes
// through the connection: the host's speakers play it.
import { h, icon, clear, toast, shareOrCopy, sendToMessenger, debounce } from "../core/core.js";
import * as P from "./player.js";
import { on, onWhile, emit, plural } from "./store.js";
import { archiveSearch, archiveText, archiveItem, searchStations } from "./sources.js";
import { shareRef, packShare, unpackShare } from "./formats.js";
import { resolveRefs } from "./share.js";
import { emptyState, btn, artBox, friendly, pageHead } from "./ui.js";

const STUN = [{ urls: "stun:stun.l.google.com:19302" }];
const PREFIX = "FMPARTY1.";
const slimSDP = (sdp = "") => String(sdp).split(/\r?\n/).filter((l) => l && !/^a=(extmap|rtcp-fb|ssrc|msid)/.test(l)).join("\r\n") + "\r\n";
async function pack(type, sdp) { return PREFIX + (await packShare({ type, sdp: slimSDP(sdp) })); }
async function unpack(code) {
  const c = String(code || "").trim().replace(/\s+/g, "");
  if (!c.startsWith(PREFIX)) throw new Error("That isn't a FreeMusic party code.");
  const o = await unpackShare(c.slice(PREFIX.length));
  if (!o || !/^(offer|answer)$/.test(o.type) || typeof o.sdp !== "string") throw new Error("That code is damaged or incomplete.");
  return o;
}
const gathered = (pc) => pc.iceGatheringState === "complete" ? Promise.resolve() : new Promise((res) => {
  const t = setTimeout(res, 5000);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
});

/* ----------------------------------------------------------------- state */
const party = { role: null, peers: [], pending: null, host: null, now: null, lan: false, added: 0 };
// peer: { pc, dc, state, name, adds: [timestamps] }
const changed = () => emit("party");
export const partyActive = () => party.peers.some((p) => p.state === "open") || !!party.pending;
export const isGuest = () => party.role === "guest" && party.peers.some((p) => p.state === "open");

function wirePeer(peer, dc) {
  peer.dc = dc;
  dc.onopen = () => { peer.state = "open"; changed(); toast(party.role === "host" ? "A guest joined the party." : "Connected to the party."); if (party.role === "host") sendNow(peer); };
  dc.onclose = () => { peer.state = "closed"; party.peers = party.peers.filter((p) => p !== peer); changed(); toast(party.role === "host" ? "A guest left the party." : "The party ended."); };
  dc.onmessage = (e) => { try { onMsg(peer, JSON.parse(e.data)); } catch {} };
}
const send = (peer, m) => { if (peer.dc && peer.dc.readyState === "open") peer.dc.send(JSON.stringify(m)); };

/* ------------------------------------------------------------------ host */
export async function hostInvite({ lan = false } = {}) {
  party.role = "host";
  party.lan = lan;
  const pc = new RTCPeerConnection({ iceServers: lan ? [] : STUN });
  const peer = { pc, dc: null, state: "inviting", adds: [] };
  wirePeer(peer, pc.createDataChannel("fm-party", { ordered: true }));
  pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") { toast("Party: a connection failed. Make a new invitation and try again."); peer.state = "closed"; party.peers = party.peers.filter((p) => p !== peer); changed(); } };
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  peer.code = await pack("offer", pc.localDescription.sdp);
  party.pending = peer;
  party.peers.push(peer);
  changed();
  return peer.code;
}
export async function hostAccept(code) {
  const sig = await unpack(code);
  if (sig.type !== "answer") throw new Error("That's an invitation. Paste the answer code your guest sent back.");
  const peer = party.pending;
  if (!peer) throw new Error("Make an invitation first.");
  await peer.pc.setRemoteDescription({ type: "answer", sdp: sig.sdp });
  peer.state = "connecting";
  party.pending = null;
  changed();
}
function nowInfo() {
  const t = P.player.current;
  const q = P.player.queue, i = P.player.index;
  return { type: "now", title: t ? t.title : "", artist: t ? t.artist || "" : "", art: t && /^https:\/\//.test(t.art || "") ? t.art : "",
    next: q.slice(i + 1, i + 11).map((x) => ({ title: x.title, artist: x.artist || "" })), playing: P.player.playing };
}
const sendNow = (peer) => send(peer, nowInfo());
const broadcast = debounce(() => { if (party.role === "host") for (const p of party.peers) sendNow(p); }, 400);
on("track", broadcast); on("queue", broadcast); on("state", broadcast);

async function onMsg(peer, m) {
  if (party.role === "host" && m.type === "add" && Array.isArray(m.refs)) {
    // Gentle rate limit: 30 songs a minute per guest.
    const now = Date.now();
    peer.adds = peer.adds.filter((t) => now - t < 60000);
    const room = Math.max(0, 30 - peer.adds.length);
    const refs = m.refs.slice(0, Math.min(20, room));
    if (!refs.length) { send(peer, { type: "info", text: "Slow down a little: try again in a minute." }); return; }
    const tracks = await resolveRefs(refs);
    if (!tracks.length) { send(peer, { type: "info", text: "Those couldn't be added." }); return; }
    peer.adds.push(...tracks.map(() => now));
    party.added += tracks.length;
    const who = String(m.name || "A guest").slice(0, 30);
    if (!P.player.queue.length) P.setQueue(tracks, 0, { keepOrder: true }); else P.addToQueue(tracks);
    toast(`${who} added ${tracks.length === 1 ? `"${tracks[0].title}"` : plural(tracks.length, "song")}.`);
    send(peer, { type: "info", text: tracks.length === 1 ? `Added "${tracks[0].title}".` : `Added ${tracks.length} songs.` });
    changed();
  } else if (party.role === "guest") {
    if (m.type === "now") { party.now = m; changed(); }
    else if (m.type === "info" && m.text) toast(String(m.text).slice(0, 120));
  }
}

/* ----------------------------------------------------------------- guest */
export async function guestAnswer(code, { lan = false } = {}) {
  const sig = await unpack(code);
  if (sig.type !== "offer") throw new Error("That's an answer code. Paste the invitation from the host.");
  leave(true);
  party.role = "guest";
  const pc = new RTCPeerConnection({ iceServers: lan ? [] : STUN });
  const peer = { pc, dc: null, state: "connecting", adds: [] };
  pc.ondatachannel = (e) => wirePeer(peer, e.channel);
  pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") { toast("Party: the connection failed. Ask for a new invitation."); leave(); } };
  await pc.setRemoteDescription({ type: "offer", sdp: sig.sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  party.answer = await pack("answer", pc.localDescription.sdp);
  party.peers = [peer];
  changed();
  return party.answer;
}
export function guestAdd(tracks) {
  const refs = tracks.map(shareRef).filter((r) => r && r[0] !== "p").slice(0, 20);
  const peer = party.peers.find((p) => p.state === "open");
  if (!peer) { toast("You're not connected to a party."); return; }
  if (!refs.length) { toast("Only free music and radio stations can be added."); return; }
  send(peer, { type: "add", refs, name: localStorage.getItem("freemusic.partyName") || "" });
}
export function leave(quiet) {
  for (const p of party.peers) { try { p.dc && p.dc.close(); } catch {} try { p.pc.close(); } catch {} }
  party.peers = []; party.pending = null; party.now = null; party.role = null; party.added = 0; party.answer = "";
  changed();
  if (!quiet) toast("Left the party.");
}

/* ------------------------------------------------------------------ page */
export function partyPage() {
  const body = h("div");
  const page = h("div.page.party-page", pageHead("Party queue"), h("p.muted", "Let friends add songs to what's playing here, from their own phones. No account and no server: you swap two codes once."), body);
  const draw = () => {
    clear(body);
    if (!("RTCPeerConnection" in window)) { body.append(emptyState("warning", "Not available in this browser", "This browser can't make direct connections (WebRTC).")); return; }
    if (party.role === "host") return hostView(body);
    if (party.role === "guest") return guestView(body);
    body.append(h("div.grid.collections.party-choose",
      h("div.card.collection", h("span.disc-ic", { html: icon("devices") }), h("h3", "Host a party"), h("p.muted.small", "Music plays on this device. Guests add free songs and stations to your queue."),
        lanSwitch(), btn("add", "Start a party", async (e) => { e.target.disabled = true; try { await hostInvite({ lan: lanBox.checked }); } catch (er) { toast(friendly(er)); e.target.disabled = false; } }, "primary")),
      h("div.card.collection", h("span.disc-ic", { html: icon("chat") }), h("h3", "Join a party"), h("p.muted.small", "Paste the invitation code from the host, then send the answer back."),
        joinBox())));
  };
  let lanBox;
  const lanSwitch = () => { lanBox = h("input", { type: "checkbox", checked: party.lan }); return h("label.setting", h("div.grow", h("div", "Same network only"), h("div.muted.small", "Use no STUN server (everyone on the same Wi-Fi).")), h("span.switch", lanBox, h("i"))); };
  const codeBox = (code) => h("div.stack", h("textarea.input.code-box", { readonly: true, rows: 3, onfocus: (e) => e.target.select(), "aria-label": "Code" }, code),
    h("div.row.wrap", btn("share", "Share / copy", () => shareOrCopy({ title: "FreeMusic party", text: code }), "sm"), btn("chat", "Send in FreeMessenger", () => sendToMessenger({ text: code }), "ghost sm")));
  function joinBox() {
    const input = h("textarea.input.code-box", { rows: 3, placeholder: "FMPARTY1.…", "aria-label": "Invitation code" });
    const name = h("input.input", { placeholder: "Your name (shown to the host)", value: localStorage.getItem("freemusic.partyName") || "", "aria-label": "Your name", onchange: () => { try { localStorage.setItem("freemusic.partyName", name.value.trim().slice(0, 30)); } catch {} } });
    const out = h("div");
    return h("div.stack", name, input, btn("check", "Join", async () => {
      try {
        await guestAnswer(input.value);
        draw();
      } catch (e) { toast(e.message || friendly(e)); }
    }, "primary"), out);
  }
  function hostView(box) {
    const open = party.peers.filter((p) => p.state === "open").length;
    const pending = party.pending;
    const answer = h("textarea.input.code-box", { rows: 3, placeholder: "Paste the guest's answer code (FMPARTY1.…)", "aria-label": "Answer code" });
    box.append(
      h("div.card.party-status", h("strong", open ? `${plural(open, "guest")} connected` : "Waiting for guests"), h("span.muted.small", party.added ? ` · ${plural(party.added, "song")} added by guests` : "")),
      pending ? h("div.stack",
        h("h3", "1. Send this invitation to a guest"), codeBox(pending.code || ""),
        h("h3", "2. Paste their answer"), answer,
        btn("check", "Connect", async () => { try { await hostAccept(answer.value); } catch (e) { toast(e.message || friendly(e)); } }, "primary"))
        : btn("add", "Invite another guest", async () => { try { await hostInvite({ lan: party.lan }); } catch (e) { toast(friendly(e)); } }, "primary"),
      btn("close", "End the party", () => leave(), "ghost danger"));
  }
  function guestView(box) {
    const open = party.peers.some((p) => p.state === "open");
    if (!open) {
      box.append(h("div.stack", h("h3", "Send this answer back to the host"), party.answer ? codeBox(party.answer) : h("div.spinner"),
        h("p.muted.small", "When the host pastes it, you're connected."), btn("close", "Cancel", () => leave(), "ghost")));
      return;
    }
    const n = party.now;
    const results = h("div.list.party-results");
    const search = h("input.input", { type: "search", placeholder: "Search free music or stations to add", "aria-label": "Search" });
    const run = debounce(async () => {
      const qv = search.value.trim();
      if (qv.length < 2) { clear(results); return; }
      clear(results).append(h("div.spinner"));
      try {
        const [ia, st] = await Promise.all([archiveSearch(archiveText(qv), { rows: 8 }), searchStations({ name: qv }, { limit: 5 }).catch(() => ({ items: [] }))]);
        clear(results).append(
          ...st.items.map((s) => h("div.item", artBox({ title: s.name, art: s.favicon }), h("div.meta", h("div.title", s.name), h("div.sub", "Radio station")),
            btn("add", "Add", () => guestAdd([{ kind: "radio", uuid: s.stationuuid, title: s.name, art: s.favicon }]), "sm"))),
          ...ia.items.map((it) => h("div.item", artBox({ title: it.title, art: it.art }), h("div.meta", h("div.title", it.title), h("div.sub", it.creator || it.year || "")),
            btn("listView", "Songs", async (e) => {
              const row = e.target.closest(".item");
              try {
                const a = await archiveItem(it.id);
                row.after(h("div.list.party-tracks", a.tracks.slice(0, 40).map((t) => h("div.item", h("div.meta", h("div.title", t.title), h("div.sub", t.artist)), btn("add", "Add", () => guestAdd([t]), "ghost sm")))));
              } catch (er) { toast(friendly(er)); }
            }, "ghost sm"))));
        if (!results.children.length) results.append(h("p.muted.small", "Nothing found."));
      } catch (e) { clear(results).append(h("p.muted.small", friendly(e))); }
    }, 400);
    search.addEventListener("input", run);
    const mine = P.player.current && shareRef(P.player.current) && P.player.current.kind !== "podcast" ? P.player.current : null;
    box.append(
      h("div.card.party-now", n && n.title ? h("div.row", artBox({ title: n.title, art: n.art }, "thumb.lg"), h("div.meta.grow", h("p.eyebrow", n.playing ? "Playing at the party" : "Paused at the party"), h("h3", n.title), h("p.muted", n.artist))) : h("p.muted", "Nothing playing at the party yet."),
        n && n.next && n.next.length ? h("details", h("summary", `Up next (${n.next.length})`), h("ol.party-next", n.next.map((x) => h("li", `${x.title}${x.artist ? " · " + x.artist : ""}`)))) : null),
      mine ? btn("add", `Add "${mine.title}" (playing here)`, () => guestAdd([mine]), "ghost sm") : null,
      h("label.search", { html: icon("search") }, search), results,
      btn("close", "Leave the party", () => leave(), "ghost"));
  }
  draw();
  onWhile(page, "party", draw);
  return page;
}
