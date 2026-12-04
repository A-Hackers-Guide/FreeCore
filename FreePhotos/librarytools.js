// Library helpers for round 7 (pure, no DOM, tested in node):
//   similarTo        photos that look like one photo (perceptual hash + colours; no faces)
//   memoryReels      "memories" by month or by year, with highlight picks for an auto-slideshow
//   quickFilter      favourites / rating / pick chips
//   storageBreakdown space used per year, album or kind
//   cleanupBuckets   "free up space": large videos, screenshots, blurry photos (local sharpness)
//   trashDaysLeft    when a trashed item is removed for good
//   fingerprint      a content fingerprint of a file, to skip duplicates on import

/* ------------------------------------------------------------ similar */

const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
export function hamming(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  return pop((parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) >>> 0) + pop((parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16)) >>> 0);
}
// Colour make-up distance 0..1 from the analysis' main colours (an.c = [[name, share]...]) and brightness (an.l).
export function colourDistance(a, b) {
  if (!a || !b || !a.c || !b.c) return 0.5;
  const share = (an) => { const m = new Map(); for (const [k, s] of an.c) m.set(k, (m.get(k) || 0) + s); return m; };
  const A = share(a), B = share(b);
  let common = 0, total = 0;
  for (const k of new Set([...A.keys(), ...B.keys()])) { const x = A.get(k) || 0, y = B.get(k) || 0; common += Math.min(x, y); total += Math.max(x, y); }
  const hist = total ? 1 - common / total : 0.5;
  const lum = a.l != null && b.l != null ? Math.min(1, Math.abs(a.l - b.l) * 2.5) : 0.3;
  return hist * 0.7 + lum * 0.3;
}
// Photos that look like `target`, best first: [{ item, dist, score }]. Only uses the
// local thumbnail analysis (it.an.h dHash, it.an.c colours). Never compares faces.
export function similarTo(target, items, { maxDist = 20, limit = 60 } = {}) {
  const ta = target && target.an;
  if (!ta || !ta.h) return [];
  const out = [];
  for (const it of items) {
    if (!it || it.id === target.id || !it.an || !it.an.h) continue;
    const d = hamming(ta.h, it.an.h);
    if (d > maxDist) continue;
    const c = colourDistance(ta, it.an);
    const score = d / 64 * 0.7 + c * 0.3; // lower = more alike
    if (d > 10 && c > 0.6) continue;      // shape roughly alike but colours unrelated: not "similar"
    out.push({ item: it, dist: d, score });
  }
  return out.sort((a, b) => a.score - b.score || b.item.taken - a.item.taken).slice(0, limit);
}

/* ------------------------------------------------------------ memories */

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Highlight score: favourites, picks and stars first; sharp, edited photos next; rejects and screenshots last.
export function highlightScore(it) {
  return (it.fav ? 6 : 0) + (it.flag === "pick" ? 4 : 0) + (it.rating || 0) * 1.5 + (it.edited ? 0.5 : 0) +
    (it.an && it.an.s != null ? Math.min(1.5, it.an.s / 30) : 0.5) - (it.flag === "reject" ? 20 : 0) - (it.screenshot ? 8 : 0) - (it.an && it.an.k ? 3 : 0);
}
// Up to `count` highlights spread over the period (best of each slice), in date order.
export function pickHighlights(items, count = 30) {
  const list = items.filter((i) => i.flag !== "reject" && !i.screenshot).sort((a, b) => a.taken - b.taken);
  if (list.length <= count) return list;
  const out = [], step = list.length / count;
  for (let k = 0; k < count; k++) {
    const slice = list.slice(Math.floor(k * step), Math.max(Math.floor(k * step) + 1, Math.floor((k + 1) * step)));
    out.push(slice.reduce((best, it) => (highlightScore(it) > highlightScore(best) ? it : best), slice[0]));
  }
  return out;
}
// Memories by month or year: [{ key, label, sub, from, to, items, picks }], newest first.
// Periods with fewer than `min` photos are left out; the current month / year is included.
export function memoryReels(items, { by = "month", min = 6, picks = 30, now = Date.now() } = {}) {
  const groups = new Map();
  for (const it of items) {
    if (!it || !it.taken || it.taken > now + 86400000) continue;
    const d = new Date(it.taken);
    const key = by === "year" ? String(d.getFullYear()) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(it);
  }
  const yNow = new Date(now).getFullYear();
  return [...groups.entries()].filter(([, l]) => l.length >= min).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, list]) => {
    const [y, m] = key.split("-").map(Number);
    const from = by === "year" ? new Date(y, 0, 1).getTime() : new Date(y, m - 1, 1).getTime();
    const to = by === "year" ? new Date(y + 1, 0, 1).getTime() : new Date(y, m, 1).getTime();
    const label = by === "year" ? (y === yNow ? "This year" : String(y)) : `${MONTH_NAMES[m - 1]} ${y}`;
    const videos = list.filter((i) => i.kind === "video").length;
    return { key, by, label, from, to, items: list.sort((a, b) => a.taken - b.taken), picks: pickHighlights(list, picks), count: list.length, videos };
  });
}

/* ------------------------------------------------------------ quick filters */

export const QUICK = [["all", "All"], ["fav", "Favourites"], ["r3", "3+ stars"], ["r4", "4+ stars"], ["r5", "5 stars"], ["pick", "Picks"], ["unrated", "Unrated"]];
export function quickFilter(items, f) {
  switch (f) {
    case "fav": return items.filter((i) => i.fav);
    case "r3": return items.filter((i) => (i.rating || 0) >= 3);
    case "r4": return items.filter((i) => (i.rating || 0) >= 4);
    case "r5": return items.filter((i) => (i.rating || 0) >= 5);
    case "pick": return items.filter((i) => i.flag === "pick");
    case "unrated": return items.filter((i) => !(i.rating > 0) && !i.fav && i.flag !== "pick");
    default: return items;
  }
}
// How many items each chip would show (one pass), for chip counts.
export function quickCounts(items) {
  const n = { all: items.length, fav: 0, r3: 0, r4: 0, r5: 0, pick: 0, unrated: 0 };
  for (const i of items) {
    const r = i.rating || 0;
    if (i.fav) n.fav++;
    if (r >= 3) n.r3++;
    if (r >= 4) n.r4++;
    if (r >= 5) n.r5++;
    if (i.flag === "pick") n.pick++;
    if (!(r > 0) && !i.fav && i.flag !== "pick") n.unrated++;
  }
  return n;
}

/* ------------------------------------------------------------ storage */

// Bytes copied into FreePhotos (linked-folder files cost nothing here).
export const storedBytes = (it) => (it && it.src !== "fs" ? it.size || 0 : 0);
// by: "year" | "album" | "kind" → [{ key, label, count, bytes, linked }] biggest first.
// albums: [{ id, name, items: [ids] }] (an item can be in several albums; "Not in an album" collects the rest).
export function storageBreakdown(items, { by = "year", albums = [] } = {}) {
  const rows = new Map();
  const add = (key, label, it) => {
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { key, label, count: 0, bytes: 0, linked: 0 }));
    r.count++; r.bytes += storedBytes(it); if (it.src === "fs") r.linked++;
  };
  if (by === "album") {
    const byId = new Map(items.map((i) => [i.id, i]));
    const seen = new Set();
    for (const a of albums) for (const id of new Set(a.items || [])) { const it = byId.get(id); if (it) { add(a.id, a.name, it); seen.add(id); } }
    for (const it of items) if (!seen.has(it.id)) add("none", "Not in an album", it);
  } else if (by === "kind") {
    for (const it of items) add(it.kind === "video" ? "video" : it.screenshot ? "shot" : "photo", it.kind === "video" ? "Videos" : it.screenshot ? "Screenshots" : "Photos", it);
  } else {
    for (const it of items) { const y = it.taken ? new Date(it.taken).getFullYear() : 0; add(String(y || "unknown"), y ? String(y) : "Unknown date", it); }
  }
  return [...rows.values()].sort((a, b) => b.bytes - a.bytes || b.count - a.count);
}

/* ------------------------------------------------------------ free up space */

export const BLURRY = (an) => !!an && an.d > 0.004 && an.s < 14;
// { videos, screenshots, blurry } each { items (biggest / blurriest first), bytes }.
// Favourites, picks and 4-5 star photos are never suggested.
export function cleanupBuckets(items, { bigVideo = 50 * 1048576 } = {}) {
  const keep = (i) => i.fav || i.flag === "pick" || (i.rating || 0) >= 4;
  const sum = (l) => l.reduce((s, i) => s + storedBytes(i), 0);
  const videos = items.filter((i) => i.kind === "video" && !keep(i) && (i.size || 0) >= bigVideo).sort((a, b) => (b.size || 0) - (a.size || 0));
  const screenshots = items.filter((i) => i.screenshot && !keep(i)).sort((a, b) => (b.size || 0) - (a.size || 0));
  const blurry = items.filter((i) => i.kind === "image" && !keep(i) && BLURRY(i.an)).sort((a, b) => a.an.s - b.an.s);
  return { videos: { items: videos, bytes: sum(videos) }, screenshots: { items: screenshots, bytes: sum(screenshots) }, blurry: { items: blurry, bytes: sum(blurry) } };
}
// Sharpness score as words (it.an.s: 99.5th percentile of the Laplacian on a ~256 px thumbnail).
export const sharpLabel = (s) => (s == null ? "Not checked" : s < 8 ? "Very blurry" : s < 14 ? "Blurry" : s < 24 ? "Soft" : "Sharp");

/* ------------------------------------------------------------ trash */

export function trashDaysLeft(trashedAt, days = 30, now = Date.now()) {
  if (!trashedAt) return days;
  return Math.max(0, Math.ceil((trashedAt + days * 86400000 - now) / 86400000));
}

/* ------------------------------------------------------------ duplicates on import */

// "size:crc(first 64 KB + last 64 KB)" → the same photo copied to another folder or renamed
// is recognised without reading whole files. `read(start, end)` → Promise<Uint8Array>.
export async function fingerprint(size, read, crc32) {
  const N = 65536;
  const head = await read(0, Math.min(size, N));
  const tail = size > N ? await read(Math.max(N, size - N), size) : new Uint8Array(0);
  return size + ":" + crc32(tail, crc32(head)).toString(36);
}
export const legacyKey = (name, size, lastModified) => `${String(name || "").toLowerCase()}|${size || 0}|${lastModified || 0}`;
