// Round 7 security audit: small pure decisions behind the fixes, kept apart
// so they're tested in Node (tests/round7.test.mjs). No DOM, no storage.

// Unlocked notes lock again after FreeNotes has been in the background for
// `mins` minutes (0 = only when asked). `since` = when it was hidden.
export const dueToRelock = (since, mins, now = Date.now()) => !!(mins > 0 && since && now - since >= mins * 60e3);

// What a .json file is. An encrypted export is only "encrypted" — it used to
// be treated as a plain backup as well after it had been merged.
export function importKind(data) {
  if (!data || typeof data !== "object") return null;
  if (data.app === "FreeNotes" && data.format === "encrypted") return data.box && data.box.ct ? "encrypted" : null;
  if (data.app === "FreeNotes") return "backup";
  const keep = (o) => o && typeof o === "object" && ("textContent" in o || "listContent" in o) && ("userEditedTimestampUsec" in o || "isTrashed" in o || "isPinned" in o);
  if (keep(data)) return "keep";
  if (Array.isArray(data) && data.some(keep)) return "keep-list";
  return null;
}

// Ids of locked notes that still have (plain-text) version history.
export const lockedWithHistory = (notes, versionIds) => {
  const have = new Set(versionIds);
  return [...notes].filter((n) => n && n.locked && have.has(n.id)).map((n) => n.id);
};

// Only web addresses become links in canvases (data can come from other devices).
export const isWebUrl = (u) => /^https?:\/\/\S+$/i.test(String(u ?? ""));

// Direct sync: accept the next chunk only while it stays within what the other
// device announced (capped), so a bad peer can't fill this tab's memory.
export const chunkFits = (got, size, expect, max, chunk = 16384) => got + size <= Math.max(Math.min(+expect || 0, max), chunk);

// Security check-up (round 7): what protects the notes on this device, as a
// list of { level: "ok" | "warn" | "info", text }. Pure; security.js shows it.
export function securityReport({ notes = [], iterations = 600000, appLock = false, relockMins = 15, runCode = false, remoteImages = "mine", stun = false, lastEncExport = 0, now = Date.now() } = {}) {
  const out = [];
  const locked = notes.filter((n) => n && n.locked && !n.trashed);
  const old = locked.filter((n) => (n.locked.iter == null ? 310000 : n.locked.iter) < iterations);
  out.push(locked.length
    ? { level: "ok", text: `${locked.length} locked note${locked.length === 1 ? " is" : "s are"} encrypted with AES-256 on this device.` }
    : { level: "info", text: "No notes are locked. Lock a note (lock button in the note) to encrypt its text with a passcode." });
  if (old.length) out.push({ level: "warn", text: `${old.length} locked note${old.length === 1 ? " uses" : "s use"} older, weaker key settings. ${old.length === 1 ? "It is" : "They are"} upgraded automatically the next time you unlock ${old.length === 1 ? "it" : "them"}.` });
  out.push(appLock ? { level: "ok", text: "App lock is on: FreeNotes asks for a passcode when it opens." }
    : { level: "info", text: "App lock is off. Anyone using this device unlocked can open FreeNotes." });
  out.push(relockMins > 0 ? { level: "ok", text: `Unlocked notes lock again after ${relockMins} minutes away.` }
    : { level: "warn", text: "Unlocked notes stay open until you lock them or close FreeNotes." });
  if (runCode) out.push({ level: "info", text: "Code blocks can run (in a sandbox with no network and no access to your notes)." });
  if (remoteImages === "always") out.push({ level: "info", text: "Web images load in every note, including imported and restored ones. Those sites can see when a note is opened." });
  if (stun) out.push({ level: "info", text: "Direct sync may ask a public STUN server for a route; it sees your IP address, never your notes." });
  const days = lastEncExport ? Math.floor((now - lastEncExport) / 864e5) : null;
  out.push(days == null ? { level: "info", text: "No encrypted export made on this device yet. It's the safest way to keep a copy elsewhere." }
    : days > 30 ? { level: "warn", text: `Your last encrypted export was ${days} days ago.` }
    : { level: "ok", text: `Last encrypted export: ${days === 0 ? "today" : days === 1 ? "yesterday" : days + " days ago"}.` });
  return out;
}
