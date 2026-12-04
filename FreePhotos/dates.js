// Dates for FreePhotos: EXIF / filename parsing, timeline grouping and
// "on this day" memories. Pure functions; times are local wall-clock times.

// "2023:05:01 12:34:56" (EXIF) → ms since epoch, local time. 0 if invalid.
export function exifDateToMs(s) {
  if (!s || typeof s !== "string") return 0;
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s.trim());
  if (!m) return 0;
  return validDate(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}

function validDate(y, mo, d, hh = 0, mi = 0, ss = 0) {
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59 || ss > 60) return 0;
  const t = new Date(y, mo - 1, d, hh, mi, Math.min(ss, 59));
  if (t.getMonth() !== mo - 1 || t.getDate() !== d) return 0;
  return t.getTime();
}

// Dates hidden in common camera / phone / app filenames:
//   IMG_20230501_123456.jpg, PXL_20230501_123456789.jpg, VID_20230501_123456.mp4,
//   Screenshot_20230501-123456.png, Screenshot 2023-05-01 at 12.34.56.png,
//   IMG-20230501-WA0001.jpg (WhatsApp), signal-2023-05-01-123456.jpg, 2023-05-01 12.34.56.jpg
export function dateFromFilename(name) {
  if (!name) return 0;
  const base = String(name).replace(/\.[^.]+$/, "");
  const re = /(?:^|[^\d])((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:(?:[ _T-]|\s*at\s*)+([01]\d|2[0-3])[-_.:h]?([0-5]\d)[-_.:m]?([0-5]\d)?)?/i;
  const m = re.exec(base);
  if (!m) {
    // Unix timestamps in ms (e.g. "1683000000000.jpg", "image_1683000000000")
    const t = /(?:^|[^\d])(1[3-9]\d{11})(?:[^\d]|$)/.exec(base);
    return t ? +t[1] : 0;
  }
  return validDate(+m[1], +m[2], +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
}

export const isScreenshotName = (name) => /screen ?shot|screen_?cap|bildschirmfoto|captura de pantalla|capture d.écran|schermata|スクリーンショット|截屏|截图/i.test(name || "");

const pad = (n) => String(n).padStart(2, "0");
export function dayKey(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function monthKey(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
export function yearKey(ms) { return String(new Date(ms).getFullYear()); }
export const keyFor = (ms, level) => (level === "year" ? yearKey(ms) : level === "month" ? monthKey(ms) : level === "day" ? dayKey(ms) : "all");

function startOfDay(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }

// Human label for a group key. `now` lets tests pin "today".
export function groupLabel(key, level, now = Date.now(), locale = undefined) {
  if (level === "all") return "All photos";
  if (level === "year") return key;
  const [y, m, d] = key.split("-").map(Number);
  const thisYear = new Date(now).getFullYear();
  if (level === "month") {
    const date = new Date(y, m - 1, 1);
    return date.toLocaleDateString(locale, y === thisYear ? { month: "long" } : { month: "long", year: "numeric" });
  }
  const date = new Date(y, m - 1, d);
  const days = Math.round((startOfDay(now) - date.getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return date.toLocaleDateString(locale, { weekday: "long" });
  return date.toLocaleDateString(locale, y === thisYear ? { weekday: "short", month: "short", day: "numeric" } : { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

// Groups items newest first. getTime(item) → ms.
//   → [{ key, label, items: [...] }]
export function groupItems(items, level = "day", { getTime = (i) => i.taken, now = Date.now(), locale, ascending = false } = {}) {
  const sorted = items.slice().sort((a, b) => (ascending ? getTime(a) - getTime(b) : getTime(b) - getTime(a)));
  if (level === "all") return sorted.length ? [{ key: "all", label: groupLabel("all", "all"), items: sorted }] : [];
  const groups = [];
  let cur = null;
  for (const it of sorted) {
    const k = keyFor(getTime(it), level);
    if (!cur || cur.key !== k) { cur = { key: k, label: groupLabel(k, level, now, locale), items: [] }; groups.push(cur); }
    cur.items.push(it);
  }
  return groups;
}

// Photos taken on today's month/day in earlier years ("Memories").
// `spread` widens the match to ±N days. → [{ yearsAgo, year, label, items }] newest first.
export function onThisDay(items, { now = Date.now(), getTime = (i) => i.taken, spread = 0 } = {}) {
  const today = new Date(now);
  const y0 = today.getFullYear();
  const byYear = new Map();
  for (const it of items) {
    const t = getTime(it);
    if (!t) continue;
    const d = new Date(t);
    const y = d.getFullYear();
    if (y >= y0) continue;
    // Compare against "today" moved into that year (handles Feb 29 → Feb 28/Mar 1).
    const anchor = new Date(y, today.getMonth(), today.getDate()).getTime();
    const diff = Math.abs(startOfDay(t) - anchor) / 86400000;
    if (diff <= spread + 0.01) {
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(it);
    }
  }
  return [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([year, list]) => {
    const yearsAgo = y0 - year;
    return { year, yearsAgo, label: yearsAgo === 1 ? "1 year ago" : `${yearsAgo} years ago`, items: list.sort((a, b) => getTime(a) - getTime(b)) };
  });
}

// Parses a free-text date query: "2023", "may 2023", "2023-05", "may", "2023-05-01", "last year", "today".
// → { from, to } (ms, inclusive/exclusive) or null.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function parseDateQuery(q, now = Date.now()) {
  const s = String(q || "").trim().toLowerCase();
  if (!s) return null;
  const n = new Date(now);
  const range = (a, b) => ({ from: a.getTime(), to: b.getTime() });
  if (s === "today") { const a = new Date(n.getFullYear(), n.getMonth(), n.getDate()); return range(a, new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1)); }
  if (s === "yesterday") { const a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1); return range(a, new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1)); }
  if (s === "this year") return range(new Date(n.getFullYear(), 0, 1), new Date(n.getFullYear() + 1, 0, 1));
  if (s === "last year") return range(new Date(n.getFullYear() - 1, 0, 1), new Date(n.getFullYear(), 0, 1));
  if (s === "this month") return range(new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 1));
  if (s === "last month") return range(new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 1));
  let m;
  if ((m = /^((?:19|20)\d{2})$/.exec(s))) return range(new Date(+m[1], 0, 1), new Date(+m[1] + 1, 0, 1));
  if ((m = /^((?:19|20)\d{2})-(\d{1,2})$/.exec(s)) && +m[2] >= 1 && +m[2] <= 12) return range(new Date(+m[1], m[2] - 1, 1), new Date(+m[1], +m[2], 1));
  if ((m = /^((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})$/.exec(s))) { const a = new Date(+m[1], m[2] - 1, +m[3]); return range(a, new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1)); }
  const words = s.split(/[\s,]+/);
  const mi = words.length <= 2 ? MONTHS.indexOf((words[0] || "").slice(0, 3)) : -1;
  if (mi >= 0 && /^[a-z]+$/.test(words[0]) && MONTHS[mi] === words[0].slice(0, 3)) {
    const y = words[1] && /^(19|20)\d{2}$/.test(words[1]) ? +words[1] : null;
    if (words[1] && y == null) return null;
    if (y != null) return range(new Date(y, mi, 1), new Date(y, mi + 1, 1));
    return { month: mi };
  }
  return null;
}
export function matchesDateQuery(ms, dq) {
  if (!dq || !ms) return false;
  if (dq.month != null) return new Date(ms).getMonth() === dq.month;
  return ms >= dq.from && ms < dq.to;
}
