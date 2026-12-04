// Round 9: every bookmark in one place. Bookmarks (with thumbnails) are saved
// per video by the player (state.js marks); this gathers them across videos
// and names each video from what the app already knows on this device
// (history, Continue watching, Top 10). Pure, unit-tested in tests/v9.test.mjs.

// "source:id#ep" -> { source, id, ep } or null
export function splitKey(key) {
  const m = /^([a-z]+):([^#]+)(?:#(.*))?$/.exec(String(key || ""));
  return m ? { source: m[1], id: m[2], ep: m[3] || "" } : null;
}

// The watch route for a bookmark (an app route; ids are encoded).
export function bookmarkPath(key, start) {
  const k = splitKey(key);
  if (!k) return "";
  const q = [k.ep ? "ep=" + encodeURIComponent(k.ep) : "", "t=" + Math.max(0, Math.floor(+start || 0))].filter(Boolean).join("&");
  return `#/watch/${k.source}/${encodeURIComponent(k.id)}?${q}`;
}

// markers: { key: [{ start, title, thumb? }] } ; known: [{ key, title, sub, at }]
// (history, resume, plays — first one wins for the title, latest `at` wins).
// -> [{ key, source, title, sub, at, marks: [{ start, title, thumb, href }] }]
// newest video first. Every marker counts: bookmarks (X, with or without a
// picture: some hosts don't share pixels) and markers you named yourself.
export function collectBookmarks(markers = {}, known = [], { q = "", allowed = () => true } = {}) {
  const info = new Map();
  for (const e of known) {
    if (!e || !e.key) continue;
    const cur = info.get(e.key);
    if (!cur) info.set(e.key, { title: e.title || "", sub: e.sub || "", at: e.at || 0 });
    else { if (!cur.title && e.title) cur.title = e.title; cur.at = Math.max(cur.at, e.at || 0); }
  }
  const needle = String(q || "").trim().toLowerCase();
  const out = [];
  for (const [key, list] of Object.entries(markers || {})) {
    const k = splitKey(key);
    if (!k || !Array.isArray(list) || !allowed(k.source)) continue;
    const meta = info.get(key) || { title: "", sub: "", at: 0 };
    const marks = list.filter((m) => m && Number.isFinite(+m.start) && +m.start >= 0).slice(0, 200)
      .map((m) => ({ start: +m.start, title: String(m.title || ""), thumb: typeof m.thumb === "string" && m.thumb.length < 16000 && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(m.thumb) ? m.thumb : "", href: bookmarkPath(key, m.start) }))
      .filter((m) => !needle || m.title.toLowerCase().includes(needle) || meta.title.toLowerCase().includes(needle));
    if (!marks.length) continue;
    out.push({ key, source: k.source, title: meta.title || "Untitled video", sub: meta.sub, at: meta.at, marks });
  }
  return out.sort((a, b) => b.at - a.at || a.title.localeCompare(b.title));
}

export const bookmarkCount = (groups = []) => groups.reduce((s, g) => s + g.marks.length, 0);
