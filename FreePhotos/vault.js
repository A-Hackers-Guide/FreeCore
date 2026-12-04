// Encrypted Hidden album. When turned on, every hidden photo's file and
// thumbnails are encrypted on this device (vaultcrypto.js) and the plain
// copies are deleted. Hiding encrypts at once (public key, no passphrase
// needed); seeing, editing or unhiding needs the passphrase. Photos from linked
// folders stay where they are on disk, so they can only be hidden, not encrypted.
// File names, dates, places and edits stay readable in FreePhotos' index.
//
// Round 8 (security audit):
//  - the vault locks itself: 5 minutes without opening a hidden photo, 30 s
//    with the page hidden (checked again on return, because timers sleep in
//    background tabs) and at once on pagehide. Locking drops the private key,
//    every unwrapped photo key, every decrypted object URL (thumbnails here,
//    full-size originals in library.js) and decoded bitmaps (render.js), and
//    tells the viewer, slideshow, editor and Hidden page ("vaultlock") to let go
//    of what they show;
//  - unlocking an older vault re-encrypts its private key at 600 000 PBKDF2
//    iterations (vaultcrypto.openAndUpgrade; same key pair, old photos open);
//  - wrong passphrases slow down after a few tries (vaultcrypto.unlockDelay);
//  - plaintext copies left behind by an interrupted encryption are removed
//    (scrubPlain), and log lines never carry photo names.
import { h, toast, dialog, confirmDialog } from "../core/core.js";
import { files, store, emit } from "./store.js";
import { lib, setVaultHooks, updateItems, hiddenItems, dropURL, deleteForever } from "./library.js";
import * as vc from "./vaultcrypto.js";

let priv = null, pubKey = null;
const itemKeys = new Map();
const urls = new Map();
const LOCK_MS = 5 * 60000;
const HIDDEN_MS = 30000;
let failures = 0, nextTry = 0;

export const vaultRecord = () => store.get("vault", null);
export const vaultOn = () => !!vaultRecord();
export const encryptedItems = () => [...lib.items.values()].filter((i) => i.enc);
const auto = vc.makeAutoLock({ idleMs: LOCK_MS, hiddenMs: HIDDEN_MS, onLock: (why) => lockVault(why) });
export const vaultUnlocked = () => {
  if (priv && auto.expired()) { priv = null; queueMicrotask(() => lockVault("idle")); }
  return !!priv;
};
export const touchVault = () => { if (priv) auto.touch(); };
export function lockVault(why = "manual") {
  const was = !!priv;
  priv = null; auto.stop(); itemKeys.clear();
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear();
  // full-size originals the library keeps as object URLs (small LRU)
  for (const it of lib.items.values()) if (it.enc) dropURL(it.id);
  emit("vaultlock", { why, was });
}
// Milliseconds before another unlock attempt is allowed (after several wrong passphrases).
export const unlockWait = () => Math.max(0, nextTry - Date.now());
export async function unlockVault(pass) {
  const rec = vaultRecord();
  if (!rec || unlockWait() > 0) return false;
  const got = await vc.openAndUpgrade(rec, pass);
  if (!got) {
    failures++;
    nextTry = Date.now() + vc.unlockDelay(failures);
    return false;
  }
  failures = 0; nextTry = 0;
  if (got.upgraded) { try { store.set("vault", got.upgraded); } catch { /* the old record keeps working */ } }
  priv = got.priv; auto.start();
  scrubAll().catch(() => {});
  return true;
}
// What to tell someone whose unlock didn't work.
export const unlockFailMessage = () => { const w = unlockWait(); return w > 0 ? `Too many tries. Wait ${Math.ceil(w / 1000)} s and try again.` : "Wrong passphrase."; };

if (typeof document !== "undefined" && typeof addEventListener === "function") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") auto.hidden(); else auto.visible(); });
  addEventListener("pagehide", () => auto.pagehide());
  // "Idle" means nobody touched the app: any tap or key while unlocked keeps it open.
  const active = () => { if (priv) auto.touch(); };
  for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, active, { capture: true, passive: true });
  setInterval(() => auto.tick(), 5000);
}
const pub = async () => pubKey || (pubKey = await vc.importPub(vaultRecord()));
async function keyFor(it) {
  if (!vaultUnlocked() || !it.enc) return null;
  if (itemKeys.has(it.id)) return itemKeys.get(it.id);
  const k = await vc.unwrapItemKey(priv, it.enc.k);
  itemKeys.set(it.id, k);
  return k;
}
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

/* ------------------------------------------------------- encrypt/decrypt */

// Plain → encrypted. The plain copies are deleted only after the encrypted ones read back correctly.
export async function encryptItem(it) {
  if (!vaultOn() || it.enc || it.src === "fs") return false;
  const plain = await files.get("blobs", it.id).catch(() => null);
  if (!plain) return false;
  const { key, wrapped } = await vc.newItemKey(await pub());
  const seal = async (store, from, blob) => {
    const bytes = await bytesOf(blob);
    const ct = await vc.aesEncrypt(key, bytes);
    if (!same(await vc.aesDecrypt(key, ct), bytes)) throw new Error("Encryption check failed");
    await files.put(store, "vx:" + from, new Blob([ct], { type: "application/octet-stream" }));
  };
  await seal("blobs", it.id, plain);
  const thumbs = [];
  for (const k of [it.id, "e:" + it.id]) { const t = await files.get("thumbs", k).catch(() => null); if (t) { await seal("thumbs", k, t); thumbs.push(k); } }
  it.enc = { v: 1, k: wrapped, type: plain.type || it.type || "image/jpeg", thumbs, at: Date.now() };
  await updateItems([it]);
  await files.del("blobs", it.id);
  for (const k of thumbs) await files.del("thumbs", k);
  dropURL(it.id);
  return true;
}
export async function decryptItem(it) {
  if (!it.enc) return true;
  const key = await keyFor(it);
  if (!key) return false;
  touchVault();
  const ct = await files.get("blobs", "vx:" + it.id).catch(() => null);
  if (!ct) return false;
  const bytes = await vc.aesDecrypt(key, await bytesOf(ct));
  await files.put("blobs", it.id, new Blob([bytes], { type: it.enc.type }));
  for (const k of it.enc.thumbs || []) {
    const t = await files.get("thumbs", "vx:" + k).catch(() => null);
    if (t) await files.put("thumbs", k, new Blob([await vc.aesDecrypt(key, await bytesOf(t))], { type: "image/jpeg" }));
  }
  const thumbs = it.enc.thumbs || [];
  delete it.enc;
  await updateItems([it]);
  await files.del("blobs", "vx:" + it.id);
  for (const k of thumbs) await files.del("thumbs", "vx:" + k);
  dropThumb(it.id); itemKeys.delete(it.id);
  return true;
}
// An encrypted item must have no plaintext copy. If encryption was interrupted after the
// item was marked encrypted but before the plain copies were deleted (tab closed, crash),
// they're removed here - only when the encrypted copy is really there. A plain thumbnail
// without an encrypted twin is sealed when the vault is unlocked.
async function scrubPlain(it) {
  if (!it.enc) return 0;
  let n = 0;
  const has = async (store, k) => !!(await files.get(store, k).catch(() => null));
  if ((await has("blobs", it.id)) && (await has("blobs", "vx:" + it.id))) { await files.del("blobs", it.id); n++; }
  for (const k of [it.id, "e:" + it.id]) {
    const plain = await files.get("thumbs", k).catch(() => null);
    if (!plain) continue;
    if (await has("thumbs", "vx:" + k)) { await files.del("thumbs", k); n++; }
    else if (vaultUnlocked()) { await putThumb(it, k, plain); n++; }
  }
  if (n) dropURL(it.id);
  return n;
}
async function scrubAll() {
  let n = 0;
  for (const it of encryptedItems()) { try { n += await scrubPlain(it); } catch { /* try again next time */ } }
  return n;
}
let queue = Promise.resolve();
// Encrypts every hidden item that isn't yet (runs in the background, one at a time).
export function encryptPending({ quiet = false } = {}) {
  queue = queue.then(async () => {
    if (!vaultOn()) return 0;
    const todo = hiddenItems().filter((i) => !i.enc && i.src !== "fs" && !i.missing);
    if (!todo.length) return 0;
    const t = quiet || todo.length < 3 ? null : toast(`Encrypting ${todo.length} hidden photos…`, { ms: 600000 });
    let n = 0;
    for (const it of todo) { try { if (await encryptItem(it)) n++; } catch (e) { console.warn("FreePhotos vault: couldn't encrypt a photo", e && e.name); } }
    t && t.remove();
    if (n) emit("library");
    return n;
  }).catch(() => 0);
  return queue;
}

/* ----------------------------------------------------------------- hooks */

function dropThumb(id) { for (const k of [id, "e:" + id]) { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } } }
async function thumb(it) {
  const key = await keyFor(it);
  if (!key) return null;
  const pref = it.edited && (it.enc.thumbs || []).includes("e:" + it.id) ? "e:" + it.id : it.id;
  if (urls.has(pref)) return urls.get(pref);
  const ct = await files.get("thumbs", "vx:" + pref).catch(() => null);
  if (!ct) return null;
  const u = URL.createObjectURL(new Blob([await vc.aesDecrypt(key, await bytesOf(ct))], { type: "image/jpeg" }));
  if (!vaultUnlocked()) { URL.revokeObjectURL(u); return null; } // locked while decrypting
  touchVault();
  urls.set(pref, u);
  return u;
}
async function file(it) {
  const key = await keyFor(it);
  if (!key) return null;
  const ct = await files.get("blobs", "vx:" + it.id).catch(() => null);
  if (!ct) return null;
  touchVault();
  return new Blob([await vc.aesDecrypt(key, await bytesOf(ct))], { type: it.enc.type });
}
async function putThumb(it, k, blob) {
  const key = await keyFor(it);
  if (!key) return;
  await files.put("thumbs", "vx:" + k, new Blob([await vc.aesEncrypt(key, await bytesOf(blob))], { type: "application/octet-stream" }));
  await files.del("thumbs", k);
  if (!it.enc.thumbs.includes(k)) { it.enc.thumbs.push(k); await updateItems([it]); }
}
async function beforeUnhide(list) {
  const encs = list.filter((i) => i.enc);
  if (!encs.length) return true;
  if (!vaultUnlocked() && !(await askPassphrase("Unhiding decrypts these photos."))) return false;
  const t = encs.length > 2 ? toast(`Decrypting ${encs.length}…`, { ms: 600000 }) : null;
  let ok = true;
  for (const it of encs) { try { if (!(await decryptItem(it))) ok = false; } catch (e) { ok = false; console.warn("FreePhotos vault: couldn't decrypt a photo", e && e.name); } }
  t && t.remove();
  if (!ok) toast("Some photos couldn't be decrypted, so they stay hidden.");
  return ok;
}
setVaultHooks({
  thumb, file, putThumb, dropThumb, beforeUnhide,
  hidden: (list, on) => { if (on && vaultOn()) encryptPending(); },
});

/* -------------------------------------------------------------------- UI */

const passField = (label) => h("input.input", { type: "password", autocomplete: "off", placeholder: label, "aria-label": label });
export async function askPassphrase(why = "") {
  const p = passField("Passphrase");
  let ok = false;
  const res = await dialog({ title: "Unlock Hidden", body: h("div.stack", why ? h("p.small.muted", why) : null, p), actions: [{ label: "Cancel", value: false }, { label: "Unlock", primary: true, value: true }],
    onOpen: () => { setTimeout(() => p.focus(), 50); p.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); p.closest(".dialog").querySelector(".btn.primary").click(); } }); } });
  if (res) ok = await unlockVault(p.value);
  if (res && !ok) toast(unlockFailMessage());
  return ok;
}
export async function enableVaultDialog() {
  const a = passField("Passphrase (8+ characters)"), b = passField("Repeat it");
  const understand = h("input", { type: "checkbox" });
  const res = await dialog({ title: "Encrypt hidden photos", body: h("div.stack",
    h("p.small", "Hidden photos are encrypted on this device with a passphrase only you know. Hiding a photo encrypts it right away; seeing or unhiding needs the passphrase."),
    h("p.small.muted", "Photos from linked folders can't be encrypted (they stay in their folder). File names, dates, places and edits stay readable in FreePhotos' index. Backups don't include photo files."),
    a, b,
    h("label.row", understand, h("span.small", "I understand: if I forget the passphrase, my hidden photos can't be recovered by anyone."))),
    actions: [{ label: "Cancel", value: false }, { label: "Encrypt", primary: true, value: true }], onOpen: () => setTimeout(() => a.focus(), 50) });
  if (!res) return false;
  if (!vc.passphraseOK(a.value)) { toast("Use at least 8 characters."); return false; }
  if (a.value !== b.value) { toast("The passphrases don't match."); return false; }
  if (!understand.checked) { toast("Please tick the box to confirm you understand."); return false; }
  const t = toast("Setting up encryption…", { ms: 60000 });
  try {
    const v = await vc.createVault(a.value);
    store.set("vault", v.record);
    pubKey = v.pub; priv = v.priv; auto.start();
    store.remove("lock"); // the passphrase replaces the PIN
  } finally { t.remove(); }
  const n = await encryptPending();
  toast(n ? `Encryption is on. ${n} photo${n === 1 ? "" : "s"} encrypted.` : "Encryption is on.");
  return true;
}
export async function changePassphraseDialog() {
  const o = passField("Current passphrase"), a = passField("New passphrase (8+ characters)"), b = passField("Repeat the new one");
  const res = await dialog({ title: "Change passphrase", body: h("div.stack", o, a, b), actions: [{ label: "Cancel", value: false }, { label: "Change", primary: true, value: true }], onOpen: () => setTimeout(() => o.focus(), 50) });
  if (!res) return;
  if (!vc.passphraseOK(a.value) || a.value !== b.value) { toast(a.value !== b.value ? "The new passphrases don't match." : "Use at least 8 characters."); return; }
  if (unlockWait() > 0) { toast(unlockFailMessage()); return; }
  const rec = await vc.changePassphrase(vaultRecord(), o.value, a.value);
  if (!rec) { failures++; nextTry = Date.now() + vc.unlockDelay(failures); toast(unlockWait() > 0 ? unlockFailMessage() : "The current passphrase is wrong."); return; }
  failures = 0; nextTry = 0;
  store.set("vault", rec);
  toast("Passphrase changed.");
}
export async function turnOffVault() {
  if (!vaultUnlocked() && !(await askPassphrase("Turning encryption off decrypts every hidden photo."))) return false;
  if (!(await confirmDialog("Turn off encryption?", "Hidden photos are decrypted and stay hidden behind the Hidden page only.", "Turn off"))) return false;
  const encs = encryptedItems();
  const t = toast(`Decrypting ${encs.length}…`, { ms: 600000 });
  let bad = 0;
  for (const it of encs) { try { if (!(await decryptItem(it))) bad++; } catch { bad++; } }
  t.remove();
  if (bad) { toast(`${bad} couldn't be decrypted; encryption stays on.`); return false; }
  store.remove("vault"); lockVault(); pubKey = null;
  emit("library");
  toast("Encryption is off.");
  return true;
}
// Forgotten passphrase: the encrypted photos are gone for good; everything else is kept.
export async function resetVault() {
  const encs = encryptedItems();
  if (!(await confirmDialog("Forgot the passphrase?", `Without it, ${encs.length} encrypted photo${encs.length === 1 ? "" : "s"} can't be opened by anyone. Resetting deletes them permanently and turns encryption off. Other hidden photos go back to your library.`, `Delete ${encs.length} and reset`, true))) return false;
  await deleteForever(encs.map((i) => i.id));
  store.remove("vault"); lockVault(); pubKey = null;
  emit("library");
  toast("Encryption reset.");
  return true;
}
// Encrypt anything hidden while the app was closed / before the vault existed.
if (vaultOn()) setTimeout(() => { if (lib.loaded) { encryptPending({ quiet: true }); scrubAll().catch(() => {}); } }, 6000);
