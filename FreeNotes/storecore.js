// Pure pieces of the data layer (store.js), tested in Node.

// Version history: snapshots per note, coalesced while you type (the last one is
// updated if it is under 5 minutes old) — except a forced snapshot (Ctrl+S,
// "before restoring", "their version" from another tab), which is marked `keep`
// and never overwritten. Before round 5 the text saved right before a restore
// was replaced 30 s later by the restored text. Max 60 per note.
export function nextVersions(list, n, force = false, now = Date.now()) {
  list = list ? list.slice() : [];
  const last = list[list.length - 1];
  if (last && last.body === n.body && last.title === n.title) {
    if (force && !last.keep) list[list.length - 1] = { ...last, keep: true };
    return list;
  }
  if (!force && last && !last.keep && now - last.t < 5 * 60000) list[list.length - 1] = { ...last, body: n.body, title: n.title, t: now };
  else list.push(force ? { t: now, title: n.title, body: n.body, keep: true } : { t: now, title: n.title, body: n.body });
  while (list.length > 60) list.shift();
  return list;
}

// Version history from an export (round 6) merged with this device's: every
// snapshot kept once (same time + same text), oldest first, newest 60 kept,
// a `keep` mark survives from either side.
export function mergeVersionLists(local, incoming, max = 60) {
  const all = new Map();
  for (const v of [...(Array.isArray(local) ? local : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!v || typeof v.t !== "number" || typeof v.body !== "string") continue;
    const k = v.t + "\u0000" + v.body.length + "\u0000" + v.body.slice(0, 64);
    const had = all.get(k);
    all.set(k, had ? { ...had, keep: had.keep || v.keep || undefined } : { t: v.t, title: v.title || "", body: v.body, ...(v.keep ? { keep: true } : {}) });
  }
  const list = [...all.values()].sort((a, b) => a.t - b.t);
  for (const v of list) if (!v.keep) delete v.keep;
  return list.slice(-max);
}

// What to tell the user when an IndexedDB write fails.
export function writeErrorMessage(e) {
  const name = (e && (e.name || (e.inner && e.inner.name))) || "";
  const msg = String((e && e.message) || "");
  if (name === "QuotaExceededError" || /quota|disk|space/i.test(msg))
    return "Storage on this device is full, so the last change wasn't saved. Free space: empty the Trash, remove big images or voice memos, or export and delete old notes.";
  if (name === "InvalidStateError" || /closing|closed/i.test(msg)) return "FreeNotes lost its connection to on-device storage. Reload the page; your last change may not be saved.";
  return "Couldn't save on this device" + (msg ? ": " + msg : ".") + " Try again, or export your notes to be safe.";
}

// Replace the fields of `target` with those of `src`, keeping the object
// (open editors hold a reference to the note they edit).
export function assignInPlace(target, src) {
  for (const k of Object.keys(target)) if (!(k in src)) delete target[k];
  return Object.assign(target, src);
}

/* -------------------------------------------- attachment types (round 7) */
// Attachments keep their type only when it's an image or audio type; anything
// else (text/html, application/xhtml+xml, text/xml, an empty type…) becomes
// opaque bytes so a stored file can never be opened as a page of this site.
// A missing type is filled in from the file extension for the known kinds.
const SAFE_BASE = /^(image\/(png|jpeg|gif|webp|bmp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|heic|heif)|audio\/[a-z0-9.+-]+|video\/(webm|mp4|ogg|quicktime))$/;
const BY_EXT = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", avif: "image/avif", svg: "image/svg+xml",
  mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", webm: "audio/webm" };
export function safeAttachmentType(type, name = "") {
  const t = String(type || "").toLowerCase().trim();
  const base = t.split(";")[0].trim();
  if (base && SAFE_BASE.test(base)) return t;
  if (!base) { const ext = (/\.([a-z0-9]+)$/i.exec(String(name)) || [])[1]; const g = ext && BY_EXT[ext.toLowerCase()]; if (g) return g; }
  return "application/octet-stream";
}
// May this attachment be opened in its own tab? Only raster images and audio:
// an SVG opened as a page can run scripts as this site (shown in-app instead).
export const opensDirectly = (type) => /^(image\/(png|jpeg|gif|webp|bmp|avif)|audio\/)/i.test(String(type || ""));
