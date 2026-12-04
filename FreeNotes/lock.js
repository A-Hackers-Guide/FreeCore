// Lock / unlock notes with a passcode (see crypto.js). Unlocked bodies stay in
// memory for this session only; "Lock all" forgets them.
//
// Round 7 (security audit):
//  - Locking a note also deletes its version history: the earlier versions
//    were plain text in IndexedDB and stayed readable after locking.
//  - "Lock all" (and the app lock) first lets open editors save, then forgets
//    every key and body, closes the open note, and tells the other tabs to do
//    the same. Before, the open note stayed on screen and in other tabs, and
//    typing into it after "Lock all" was silently lost.
//  - Unlocked notes lock again by themselves after FreeNotes has been in the
//    background for a while (Settings → FreeNotes, default 15 minutes).
//  - A note saved with the old key-derivation settings is re-encrypted with the
//    current ones (crypto.js) the next time it's unlocked with its passcode.
import { h, dialog, toast } from "../core/core.js";
import { unlockKey, encryptWith, decryptWith, openAndUpgrade } from "./crypto.js";
import { unlocked, saveNote, emit, db, announce, prefs } from "./store.js";
import { dueToRelock } from "./securecore.js";
export { dueToRelock };

const pw = (label, auto) => h("input.input", { type: "password", autocomplete: auto || "off", placeholder: label, "aria-label": label, spellcheck: "false" });

export async function setLock(note, msg = "") {
  const a = pw("Passcode", "new-password"), b = pw("Repeat passcode", "new-password");
  const err = h("p.small.danger-text", { hidden: !msg }, msg);
  const ok = await dialog({
    title: "Lock this note",
    body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } },
      h("div.callout.callout-warning", h("div.callout-title", "There is no way to recover a forgotten passcode"),
        h("p.small", "The note is encrypted on this device with AES-256 (Web Crypto). FreeNotes never stores your passcode, so if you forget it, nobody — not even the developers — can open the note again.")),
      a, b, err,
      h("p.small.muted", "The title, folder and attached images/voice memos are not encrypted. Locked notes are left out of search, and their version history is deleted.")),
    actions: [{ label: "Cancel", value: false }, { label: "Lock note", primary: true, value: () => [a.value, b.value] }],
  });
  if (!ok) return false;
  if (ok[0].length < 4) return setLock(note, "Use at least 4 characters.");
  if (ok[0] !== ok[1]) return setLock(note, "The passcodes don't match.");
  const k = await unlockKey(ok[0], null);
  note.locked = await encryptWith(k, note.body || "");
  unlocked.set(note.id, { key: k, body: note.body || "" });
  note.body = "";
  note.tags = note.manualTags || [];
  note.links = []; note.atts = note.atts || [];
  await saveNote(note);
  await forgetHistory(note.id);
  toast("Note locked. It stays open until you lock it or leave FreeNotes for a while.");
  return true;
}
// Plain-text versions of a locked note must not outlive the lock.
export async function forgetHistory(id) {
  try { await db.del("versions", id); } catch {}
}

// Ask for the passcode; resolves true when unlocked.
export async function unlockNote(note, passcode) {
  if (unlocked.has(note.id)) return true;
  if (passcode == null) {
    const input = pw("Passcode", "current-password");
    passcode = await dialog({ title: "Unlock note", body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } }, input),
      actions: [{ label: "Cancel", value: null }, { label: "Unlock", primary: true, value: () => input.value }] });
    if (passcode == null) return false;
  }
  let r;
  try { r = await openAndUpgrade(passcode, note.locked); }
  catch (e) { toast(e && e.name === "OperationError" ? "Wrong passcode." : "Couldn't open this note: " + ((e && e.message) || "damaged data") + "."); return false; }
  unlocked.set(note.id, { key: r.key, body: r.text });
  if (r.box) { note.locked = r.box; await saveNote(note, { touch: false, quiet: true }).catch(() => {}); }
  armRelock();
  emit("unlocked", note);
  return true;
}
export const bodyOf = (note) => (note.locked ? (unlocked.get(note.id) || {}).body ?? null : note.body);
// Saves can overlap (debounced save + flush on leaving): each encryption is
// numbered and only the newest one is written, so an older ciphertext that
// finishes last can't replace newer text.
export async function saveLockedBody(note, body) {
  const u = unlocked.get(note.id);
  if (!u) return false;
  u.body = body;
  const seq = (u.seq = (u.seq || 0) + 1);
  const box = await encryptWith(u.key, body);
  if (seq !== u.seq || unlocked.get(note.id) !== u) return true;
  note.locked = box;
  await saveNote(note);
  return true;
}
// Round 7: change a locked note's passcode (new salt, new key, same text).
export async function changePasscode(note, msg = "") {
  if (!note.locked || !(await unlockNote(note))) return false;
  const a = pw("New passcode", "new-password"), b = pw("Repeat new passcode", "new-password");
  const err = h("p.small.danger-text", { hidden: !msg }, msg);
  const ok = await dialog({ title: "Change passcode",
    body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } }, a, b, err,
      h("p.small.muted", "The note is encrypted again with the new passcode. The old one stops working. There's no way to recover a forgotten passcode.")),
    actions: [{ label: "Cancel", value: false }, { label: "Change passcode", primary: true, value: () => [a.value, b.value] }] });
  if (!ok) return false;
  if (ok[0].length < 4) return changePasscode(note, "Use at least 4 characters.");
  if (ok[0] !== ok[1]) return changePasscode(note, "The passcodes don't match.");
  const u = unlocked.get(note.id);
  if (!u) return false;
  const k = await unlockKey(ok[0], null);
  const box = await encryptWith(k, u.body ?? "");
  u.seq = (u.seq || 0) + 1; // any save still encrypting with the old key is dropped
  unlocked.set(note.id, { key: k, body: u.body ?? "" });
  note.locked = box;
  await saveNote(note, { touch: false });
  toast("Passcode changed.");
  return true;
}
export async function removeLock(note) {
  if (!(await unlockNote(note))) return false;
  note.body = unlocked.get(note.id).body;
  note.locked = null;
  unlocked.delete(note.id);
  await saveNote(note);
  toast("Lock removed.");
  return true;
}

/* ------------------------------------------------------------ lock all */
// Open editors register a flush, so "Lock all" saves what was typed first.
const flushers = new Set();
export function beforeLockAll(fn) { flushers.add(fn); return () => flushers.delete(fn); }
// Forget every unlocked note (here and, unless `remote`, in the other tabs).
export async function lockAll({ remote = false } = {}) {
  if (!remote && flushers.size) await Promise.allSettled([...flushers].map((f) => { try { return f(); } catch (e) { return Promise.reject(e); } }));
  const n = unlocked.size;
  forgetUnlocked();
  if (!remote) announce("lock");
  return n;
}
// Synchronous part (also used by store.js when another tab locks).
export function forgetUnlocked() {
  for (const u of unlocked.values()) { u.body = null; u.key = null; }
  unlocked.clear();
  clearTimeout(relockTimer); relockTimer = null;
  emit("notes");
  emit("locked-all");
}

/* ----------------------------------------------- lock again when away */
export const RELOCK_DEFAULT = 15; // minutes in the background; 0 = only when asked
export const relockMinutes = () => { const v = +prefs.get("relockMins", RELOCK_DEFAULT); return Number.isFinite(v) && v >= 0 ? v : RELOCK_DEFAULT; };
let relockTimer = null, hiddenAt = 0, relockInit = false;
function armRelock() {
  if (relockInit || typeof document === "undefined") return;
  relockInit = true;
  document.addEventListener("visibilitychange", () => {
    clearTimeout(relockTimer); relockTimer = null;
    if (!unlocked.size) return;
    const mins = relockMinutes();
    if (document.hidden) {
      hiddenAt = Date.now();
      // timers may be throttled in the background; the check on return covers that
      if (mins > 0) relockTimer = setTimeout(() => { if (document.hidden && unlocked.size) lockAll(); }, mins * 60e3);
    } else if (dueToRelock(hiddenAt, mins)) lockAll().then((n) => { if (n) toast(`Locked ${n === 1 ? "the unlocked note" : n + " unlocked notes"} again after you were away.`); });
  });
}
