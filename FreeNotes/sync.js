// Sync without a server.
//  1. Encrypted export / import: one file, AES-256-GCM with a key from your
//     passphrase (PBKDF2-SHA-256, 600k rounds since round 7; older files made
//     with 310k still open). Move it any way you like.
//  2. Merge from a file: bring another device's export in; for every note,
//     task and event the newer copy wins and nothing is deleted.
//  3. Direct device-to-device (WebRTC): copy a code from one device to the
//     other and back; the data goes straight between the two browsers,
//     encrypted by WebRTC (DTLS). No FreeCore server exists. By default no
//     outside server is contacted at all, which works when both devices are on
//     the same network. Optionally a public STUN server (Google's) helps find
//     a route across networks — it sees your IP address, never your data.
import { h, toast, dialog, downloadBlob, pickFiles, fmt } from "../core/core.js";
import { prefs, exportAll, mergeAll } from "./store.js";
import { encrypt, decrypt } from "./crypto.js";
import { btn, go, plural } from "./ui.js";
import { chunkFits } from "./securecore.js";

const STUN = [{ urls: "stun:stun.l.google.com:19302" }];
const MAX_BYTES = 150 * 1024 * 1024; // larger than this: skip and report
const CHUNK = 16 * 1024;

/* --------------------------------------------------- encrypted file */
async function askPass(title, confirm) {
  const p1 = h("input.input", { type: "password", autocomplete: "new-password", placeholder: "Passphrase", "aria-label": "Passphrase" });
  const p2 = confirm ? h("input.input", { type: "password", autocomplete: "new-password", placeholder: "Repeat passphrase", "aria-label": "Repeat passphrase" }) : null;
  const v = await dialog({ title, body: h("div.stack", p1, p2, h("p.small.muted", confirm ? "You'll need this to open the file. It can't be recovered — write it down somewhere safe." : "The passphrase used when the file was made.")),
    actions: [{ label: "Cancel", value: null }, { label: "OK", primary: true, value: () => p1.value }] });
  if (!v) return null;
  if (confirm && v !== p2.value) { toast("The passphrases don't match."); return null; }
  if (confirm && v.length < 6) { toast("Use at least 6 characters."); return null; }
  return v;
}
export async function encryptedExport({ versions = false } = {}) {
  const pass = await askPass("Encrypted export", true);
  if (!pass) return;
  toast("Encrypting…");
  const data = await exportAll({ versions });
  const box = await encrypt(pass, JSON.stringify(data));
  const blob = new Blob([JSON.stringify({ app: "FreeNotes", format: "encrypted", exported: new Date().toISOString(), box })], { type: "application/json" });
  downloadBlob(blob, `freenotes-encrypted-${new Date().toISOString().slice(0, 10)}.json`);
  prefs.set("lastEncExport", Date.now()); // for the security check-up (round 7)
  toast(`Saved an encrypted copy (${fmt.bytes(blob.size)}). Attachments (images, audio) aren't included.`, { ms: 6000 });
}
export const isEncryptedExport = (d) => d && d.app === "FreeNotes" && d.format === "encrypted" && d.box && d.box.ct;
// Decrypt an encrypted export → plain export object (or null).
export async function openEncrypted(d) {
  for (let tries = 0; tries < 3; tries++) {
    const pass = await askPass(tries ? "Wrong passphrase — try again" : "Open encrypted export", false);
    if (!pass) return null;
    try { return JSON.parse(await decrypt(pass, d.box)); } catch {}
  }
  toast("Couldn't open it — wrong passphrase.");
  return null;
}
const summary = (r) => `${plural(r.notes, "note")}, ${plural(r.tasks, "task")}, ${plural(r.events, "event")} updated${r.meta ? `, ${plural(r.meta, "list")} merged` : ""}${r.skipped ? ` · ${r.skipped} already up to date` : ""}.`;
// Import an encrypted export (from io.importFiles). Merge by default.
export async function importEncrypted(d) {
  const data = await openEncrypted(d);
  if (!data) return 0;
  const r = await mergeAll(data);
  toast("Merged: " + summary(r), { ms: 6000 });
  return r.notes + r.tasks + r.events;
}
export async function mergeFromFile() {
  const [f] = await pickFiles({ accept: ".json,application/json", multiple: false });
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch { toast("That isn't a FreeNotes export."); return; }
  if (isEncryptedExport(data)) data = await openEncrypted(data);
  if (!data) return;
  if (data.app !== "FreeNotes") { toast("That isn't a FreeNotes export."); return; }
  const r = await mergeAll(data);
  toast("Merged: " + summary(r), { ms: 6000 });
}

/* ------------------------------------------------- codes (offer / answer) */
async function pack(obj) {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream === "function") {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
    let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return "FN1z" + btoa(s);
  }
  return "FN1j" + btoa(unescape(encodeURIComponent(json)));
}
async function unpack(code) {
  code = String(code || "").replace(/\s+/g, "");
  if (code.startsWith("FN1z")) {
    const u = Uint8Array.from(atob(code.slice(4)), (c) => c.charCodeAt(0));
    return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
  }
  if (code.startsWith("FN1j")) return JSON.parse(decodeURIComponent(escape(atob(code.slice(4)))));
  throw new Error("That isn't a FreeNotes connection code.");
}
const gathered = (pc) => new Promise((res) => {
  if (pc.iceGatheringState === "complete") return res();
  const t = setTimeout(res, 6000);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
});

/* ---------------------------------------------------------- sync page */
export function syncPage() {
  const status = h("p.sync-status", { role: "status", "aria-live": "polite" }, "Not connected.");
  const area = h("div.stack.sync-area");
  const useStun = h("input", { type: "checkbox", checked: prefs.get("syncStun", false), onchange: (e) => prefs.set("syncStun", e.target.checked) });
  let pc = null, ch = null;
  const say = (t) => { status.textContent = t; };
  const close = () => { try { ch && ch.close(); pc && pc.close(); } catch {} pc = ch = null; };
  const newPc = () => {
    close();
    pc = new RTCPeerConnection({ iceServers: useStun.checked ? STUN : [] });
    pc.addEventListener("connectionstatechange", () => { if (pc && (pc.connectionState === "failed" || pc.connectionState === "disconnected")) say("Connection " + pc.connectionState + ". If the devices are on different networks, tick “Use a public STUN server” and start again."); });
    return pc;
  };
  const codeBox = (code, label) => {
    const ta = h("textarea.input.code-box", { rows: 4, readonly: true, "aria-label": label });
    ta.value = code;
    return h("div.stack", h("b", label), ta, h("div.row.wrap",
      btn("copy", "Copy code", async () => { try { await navigator.clipboard.writeText(code); toast("Copied."); } catch { ta.select(); toast("Select the code and copy it."); } }, "ghost sm"),
      navigator.share ? btn("share", "Share…", () => navigator.share({ text: code }).catch(() => {}), "ghost sm") : null,
      h("span.small.muted", `${code.length} characters`)));
  };
  const pasteBox = (label, onOk) => {
    const ta = h("textarea.input.code-box", { rows: 4, placeholder: "Paste the code here", "aria-label": label });
    return h("form.stack", { onsubmit: async (e) => { e.preventDefault(); try { await onOk(await unpack(ta.value)); } catch (err) { say("That code didn't work: " + err.message); } } },
      h("b", label), ta, h("button.btn.primary.sm", { type: "submit" }, "Connect"));
  };
  const wire = (channel) => {
    ch = channel;
    ch.binaryType = "arraybuffer";
    let incoming = [], expect = 0, got = 0, theirDone = false, mineSent = false;
    const finish = () => { if (theirDone && mineSent) { say("Sync finished. You can close this page on both devices."); setTimeout(close, 1500); } };
    ch.addEventListener("open", async () => {
      say("Connected. Exchanging…");
      const data = await exportAll();
      const json = new TextEncoder().encode(JSON.stringify(data));
      if (json.length > MAX_BYTES) { ch.send(JSON.stringify({ t: "skip", size: json.length })); say(`Skipped: your data is ${fmt.bytes(json.length)}, more than the ${fmt.bytes(MAX_BYTES)} limit for direct sync. Use an export file instead.`); mineSent = true; return; }
      ch.send(JSON.stringify({ t: "start", size: json.length }));
      for (let i = 0; i < json.length; i += CHUNK) {
        while (ch.bufferedAmount > 4 * 1024 * 1024) await new Promise((r) => setTimeout(r, 30));
        ch.send(json.subarray(i, i + CHUNK));
      }
      ch.send(JSON.stringify({ t: "end" }));
      mineSent = true;
      finish();
    });
    ch.addEventListener("message", async (e) => {
      if (typeof e.data === "string") {
        const m = JSON.parse(e.data);
        if (m.t === "start") { expect = Math.min(+m.size || 0, MAX_BYTES); incoming = []; got = 0; }
        else if (m.t === "skip") { theirDone = true; say(`The other device's data (${fmt.bytes(m.size)}) is too big for direct sync — skipped. Use an export file.`); finish(); }
        else if (m.t === "end") {
          const all = new Uint8Array(got); let o = 0; for (const c of incoming) { all.set(new Uint8Array(c), o); o += c.byteLength; }
          try {
            const data = JSON.parse(new TextDecoder().decode(all));
            if (data.app !== "FreeNotes") throw new Error("not FreeNotes data");
            const r = await mergeAll(data);
            say("Received and merged: " + summary(r));
          } catch (err) { say("Couldn't merge what arrived: " + err.message); }
          theirDone = true; finish();
        }
      } else {
        // Round 7: never buffer more than the announced size (capped), so a bad peer can't fill memory
        if (!chunkFits(got, e.data.byteLength, expect, MAX_BYTES, CHUNK)) { say("The other device sent more than it announced — stopped."); incoming = []; got = 0; close(); return; }
        incoming.push(e.data); got += e.data.byteLength; if (expect) say(`Receiving… ${Math.round((got / expect) * 100)}%`);
      }
    });
  };
  const startHost = async () => {
    if (!("RTCPeerConnection" in window)) { say("This browser can't make direct connections. Use an export file instead."); return; }
    const p = newPc();
    wire(p.createDataChannel("freenotes", { ordered: true }));
    await p.setLocalDescription(await p.createOffer());
    say("Making a code…");
    await gathered(p);
    const offer = await pack({ v: 1, sdp: p.localDescription.sdp });
    area.replaceChildren(codeBox(offer, "1 · Copy this code to the other device"),
      pasteBox("3 · Paste the code the other device shows", async (ans) => { await p.setRemoteDescription({ type: "answer", sdp: ans.sdp }); say("Connecting…"); }));
    say("Waiting for the other device's code.");
  };
  const startJoin = () => {
    if (!("RTCPeerConnection" in window)) { say("This browser can't make direct connections. Use an export file instead."); return; }
    area.replaceChildren(pasteBox("1 · Paste the code from the first device", async (off) => {
      const p = newPc();
      p.addEventListener("datachannel", (e) => wire(e.channel));
      await p.setRemoteDescription({ type: "offer", sdp: off.sdp });
      await p.setLocalDescription(await p.createAnswer());
      say("Making a reply code…");
      await gathered(p);
      area.replaceChildren(codeBox(await pack({ v: 1, sdp: p.localDescription.sdp }), "2 · Copy this code back to the first device"));
      say("Waiting for the first device to connect.");
    }));
  };
  const page = h("div.page.sync-page",
    h("div.page-head", h("h1", "Sync & move"), h("span.grow")),
    h("section.card.stack",
      h("h2", "Files"),
      h("p.small.muted", "Works everywhere. Carry the file by USB stick, email to yourself, a cloud drive — your choice."),
      h("div.row.wrap",
        btn("lock", "Encrypted export", encryptedExport, "primary sm"),
        btn("upload", "Merge from a file…", mergeFromFile, "ghost sm")),
      h("p.small.muted", "Merging keeps the newer copy of each note, task and event and never deletes anything. Encrypted files ask for their passphrase. Attachments (images, audio) stay on the device they were added on.")),
    h("section.card.stack",
      h("h2", "Directly between two devices"),
      h("p.small.muted", "Open this page on both devices. Codes go from one to the other by copy & paste (a chat with yourself, a QR app, typing…). Then both devices send their notes straight to each other and merge — no FreeCore server is involved."),
      h("label.row", h("span.switch", useStun, h("i")), h("span", "Use a public STUN server (Google) to connect across different networks. ", h("span.small.muted", "It learns your IP address, never your notes. Off: works only on the same network, and nothing outside is contacted."))),
      h("div.row.wrap", btn("share", "Start on this device", startHost, "primary sm"), btn("link", "I have a code", startJoin, "ghost sm"), btn("close", "Cancel", () => { close(); area.replaceChildren(); say("Not connected."); }, "ghost sm")),
      area, status));
  addEventListener("hashchange", function off() { setTimeout(() => { if (!page.isConnected) { close(); removeEventListener("hashchange", off); } }, 0); });
  return page;
}
