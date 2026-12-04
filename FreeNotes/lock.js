// Lock / unlock notes with a passcode (see crypto.js). Unlocked bodies stay in
// memory for this session only; "Lock all" forgets them.
import { h, dialog, toast } from "../core/core.js";
import { unlockKey, encryptWith, decryptWith } from "./crypto.js";
import { unlocked, saveNote, emit } from "./store.js";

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
      h("p.small.muted", "The title, folder and attached images/voice memos are not encrypted. Locked notes are left out of search and version history.")),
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
  toast("Note locked. It stays open until you lock it or close FreeNotes.");
  return true;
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
  try {
    const k = await unlockKey(passcode, note.locked);
    const body = await decryptWith(k, note.locked);
    unlocked.set(note.id, { key: k, body });
    emit("unlocked", note);
    return true;
  } catch {
    toast("Wrong passcode.");
    return false;
  }
}
export const bodyOf = (note) => (note.locked ? (unlocked.get(note.id) || {}).body ?? null : note.body);
// Saves can overlap (debounced save + flush on leaving): each encryption is
// numbered and only the newest one is written, so an older ciphertext that
// finishes last can't replace newer text.
export async function saveLockedBody(note, body) {
  const u = unlocked.get(note.id);
  if (!u) return;
  u.body = body;
  const seq = (u.seq = (u.seq || 0) + 1);
  const box = await encryptWith(u.key, body);
  if (seq !== u.seq || unlocked.get(note.id) !== u) return;
  note.locked = box;
  await saveNote(note);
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
export function lockAll() {
  const n = unlocked.size;
  unlocked.clear();
  emit("notes");
  emit("locked-all");
  return n;
}
