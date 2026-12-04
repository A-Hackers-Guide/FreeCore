// Share your skip-intro / recap marks, chapter markers and subtitle offset for
// a video as a small JSON file (send it to a friend, keep it with the film).
// Pure parts are unit-tested in node; the dialog lives in the watch page.

export function buildMarksFile({ title = "", key = "", seriesKey = "", intro = null, markers = [], subDelay = 0 } = {}, now = Date.now()) {
  return {
    app: "FreeVideo", kind: "marks", version: 1, exported: new Date(now).toISOString(), title: String(title).slice(0, 200), key, seriesKey,
    intro: intro && (intro.start > 0 || intro.end > 0) ? { start: +intro.start || 0, end: +intro.end || 0, ...(intro.recapEnd > 0 ? { recapEnd: +intro.recapEnd } : {}) } : null,
    markers: (markers || []).filter((m) => isFinite(m.start) && m.start >= 0).map((m) => ({ start: Math.round(m.start * 10) / 10, title: String(m.title || "").slice(0, 80) })),
    subDelay: Math.round((+subDelay || 0) * 10) / 10,
  };
}

// -> { title, key, seriesKey, intro, markers, subDelay } ; throws on anything else.
export function parseMarksFile(data) {
  if (typeof data === "string") { try { data = JSON.parse(data); } catch { throw new Error("That isn't a FreeVideo marks file."); } }
  if (!data || data.app !== "FreeVideo" || data.kind !== "marks") throw new Error("That isn't a FreeVideo marks file.");
  const num = (x, max = 1e6) => { const n = +x; return isFinite(n) && n >= 0 && n <= max ? n : 0; };
  const intro = data.intro && typeof data.intro === "object" ? { start: num(data.intro.start), end: num(data.intro.end) } : null;
  return {
    title: String(data.title || "").slice(0, 200), key: String(data.key || ""), seriesKey: String(data.seriesKey || ""),
    intro: intro && (intro.start > 0 || intro.end > 0) && (!intro.end || intro.end > intro.start) ? intro : null,
    markers: Array.isArray(data.markers) ? data.markers.slice(0, 500).filter((m) => m && isFinite(+m.start) && +m.start >= 0).map((m) => ({ start: Math.round(+m.start * 10) / 10, title: String(m.title || "").slice(0, 80) })) : [],
    subDelay: Math.max(-600, Math.min(600, Math.round((+data.subDelay || 0) * 10) / 10)),
  };
}
