// Round 9: smart groups for your own videos (by folder, year or length) with
// "next up" per group, so a folder of lectures or home movies plays like a
// series. Pure (no DOM), unit-tested in tests/v9.test.mjs.
//   rec: a My videos record { id, name, title, folder, duration, lastModified, added, nfo? }

export const GROUP_BY = { folder: "Folder", year: "Year", length: "Length" };

// The year a video is "from": its .nfo year, a year in the file or folder
// name ("Trip (1998)", "2019-07-04 beach.mp4"), else the file's date.
// -> { year, from: "nfo" | "name" | "file" } or null
export function yearOf(rec = {}, nowYear = new Date().getFullYear()) {
  const ok = (y) => y >= 1880 && y <= nowYear + 1;
  const n = parseInt(String((rec.nfo && rec.nfo.year) || "").slice(0, 4), 10);
  if (ok(n)) return { year: n, from: "nfo" };
  for (const s of [rec.name, rec.title, String(rec.folder || "").split("/").pop()]) {
    for (const m of String(s || "").slice(0, 300).matchAll(/(?:^|[^\d])((?:18[89]|19\d|20\d)\d)(?!\d)/g)) if (ok(+m[1])) return { year: +m[1], from: "name" };
  }
  if (rec.lastModified > 0) { const y = new Date(rec.lastModified).getFullYear(); if (ok(y)) return { year: y, from: "file" }; }
  return null;
}

export const LENGTH_BANDS = [
  { id: "clip", title: "Clips", desc: "Under 5 minutes", max: 5 * 60 },
  { id: "short", title: "Short", desc: "5 to 20 minutes", max: 20 * 60 },
  { id: "episode", title: "Episode length", desc: "20 to 60 minutes", max: 60 * 60 },
  { id: "film", title: "Feature length", desc: "1 to 2½ hours", max: 150 * 60 },
  { id: "epic", title: "Very long", desc: "Over 2½ hours", max: Infinity },
];
export function lengthBand(sec) {
  if (!(sec > 0)) return null;
  return LENGTH_BANDS.find((b) => sec < b.max) || LENGTH_BANDS[LENGTH_BANDS.length - 1];
}

const natural = (a, b) => String(a.name || a.title || "").localeCompare(String(b.name || b.title || ""), undefined, { numeric: true, sensitivity: "base" });

// -> [{ id, title, desc, items (natural order), total (sec) }]
export function groupLocal(recs = [], by = "folder", { nowYear } = {}) {
  const map = new Map();
  const put = (id, title, desc, r, order) => {
    if (!map.has(id)) map.set(id, { id, title, desc, items: [], total: 0, order });
    const g = map.get(id);
    g.items.push(r);
    g.total += r.duration > 0 ? r.duration : 0;
  };
  for (const r of recs) {
    if (!r || !r.id) continue;
    if (by === "year") {
      const y = yearOf(r, nowYear);
      if (y) put("y" + y.year, String(y.year), "", r, -y.year);
      else put("y?", "Unknown year", "", r, 1e9);
    } else if (by === "length") {
      const b = lengthBand(r.duration);
      if (b) put(b.id, b.title, b.desc, r, LENGTH_BANDS.indexOf(b));
      else put("unknown", "Length not known yet", "Play once or wait for the thumbnail scan", r, 99);
    } else {
      const f = String(r.folder || "").trim();
      put("f:" + f, f ? f.split("/").pop() : "Not in a folder", f.includes("/") ? f : "", r, f ? 0 : 1);
    }
  }
  const out = [...map.values()];
  for (const g of out) g.items.sort(natural);
  if (by === "folder") out.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" }));
  else out.sort((a, b) => a.order - b.order);
  return out.map(({ order, ...g }) => g);
}

// Next up in a group, like a series: the one you're in the middle of (most
// recent), else the first unwatched one after the last watched, else the
// first unwatched. state(rec) -> { watched, pos, at }.
// -> { rec, index, resume } or null when everything is watched.
export function groupNextUp(items = [], state = () => ({})) {
  let inProg = null, lastWatched = -1;
  items.forEach((r, i) => {
    const s = state(r) || {};
    if (s.watched) lastWatched = i;
    else if (s.pos > 0 && (!inProg || (s.at || 0) > (inProg.at || 0))) inProg = { rec: r, index: i, resume: true, at: s.at || 0 };
  });
  if (inProg) return { rec: inProg.rec, index: inProg.index, resume: true };
  for (let i = lastWatched + 1; i < items.length; i++) if (!(state(items[i]) || {}).watched) return { rec: items[i], index: i, resume: false };
  const i = items.findIndex((r) => !(state(r) || {}).watched);
  return i >= 0 ? { rec: items[i], index: i, resume: false } : null;
}

// Watched / total for a progress line.
export function groupProgress(items = [], state = () => ({})) {
  const watched = items.filter((r) => (state(r) || {}).watched).length;
  return { watched, total: items.length, done: items.length > 0 && watched === items.length };
}
