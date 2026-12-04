// Podcast chapter + timestamp parsing, pure JS (no DOM), tested in Node.
//   parseChaptersJSON(json)   Podcasting 2.0 JSON chapters (podcast:chapters)
//   findTimestamps(text)      "12:34", "1:02:03", "[05:10]" inside show notes
//   chaptersFromNotes(text)   a show-notes timeline ("00:00 Intro ...") as chapters

const clean = (s, n = 120) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
const safeUrl = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : undefined);

export function parseChaptersJSON(j) {
  if (typeof j === "string") { try { j = JSON.parse(j); } catch { return []; } }
  const list = j && Array.isArray(j.chapters) ? j.chapters : [];
  const out = [];
  for (const c of list) {
    if (!c || c.toc === false) continue;
    const t = +c.startTime;
    const title = clean(c.title);
    if (!isFinite(t) || t < 0 || !title) continue;
    const x = { t, title };
    if (isFinite(+c.endTime) && +c.endTime > t) x.end = +c.endTime;
    const img = safeUrl(c.img), url = safeUrl(c.url);
    if (img) x.img = img;
    if (url) x.url = url;
    out.push(x);
    if (out.length >= 300) break;
  }
  out.sort((a, b) => a.t - b.t);
  // Drop exact duplicates of the same start time.
  return out.filter((c, i) => !i || c.t !== out[i - 1].t || c.title !== out[i - 1].title);
}

// Seconds from "h:mm:ss", "mm:ss" or "m:ss" (no range check on hours).
export function timeToSec(s) {
  const p = String(s).split(":").map((x) => parseInt(x, 10));
  if (p.some((x) => isNaN(x))) return NaN;
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 60 + p[1];
  return NaN;
}

// Every timestamp in free text: { index, length, sec, text }. Clock times
// ("at 10:30 am", "7:00pm") are skipped; ratios like "16:9" never match
// (seconds need two digits).
const TS = /(^|[^\d:.])(\(|\[)?((?:\d{1,2}:)?\d{1,2}:\d{2})(\)|\])?(?![\d:])/g;
export function findTimestamps(text, { max = Infinity } = {}) {
  const s = String(text || "");
  const out = [];
  let m;
  TS.lastIndex = 0;
  while ((m = TS.exec(s))) {
    const core = m[3];
    const parts = core.split(":");
    const secPart = +parts[parts.length - 1], minPart = +parts[parts.length - 2];
    if (secPart > 59 || (parts.length === 3 && minPart > 59)) continue;
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 4);
    if (/^\s?(am|pm|a\.m|p\.m|uhr|h\b)/i.test(after)) continue;
    const sec = timeToSec(core);
    if (!isFinite(sec) || sec > 24 * 3600) continue;
    const start = m.index + m[1].length;
    const text0 = (m[2] || "") + core + (m[4] || "");
    out.push({ index: start, length: text0.length, sec, text: text0 });
    if (out.length >= max) break;
  }
  return out;
}

// Show notes with a timeline become chapters: at least 3 timestamps that go
// up, the first one in the first 10 minutes. Titles are the text after each
// timestamp, up to the next one or the end of the line.
export function chaptersFromNotes(text) {
  const s = String(text || "");
  const ts = findTimestamps(s, { max: 400 });
  if (ts.length < 3) return [];
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const a = ts[i], next = ts[i + 1];
    const from = a.index + a.length;
    let to = next ? next.index : s.length;
    const nl = s.indexOf("\n", from);
    if (nl >= 0 && nl < to) to = nl;
    let title = s.slice(from, to).replace(/^[\s\-–—:|.)\]]+/, "").replace(/[\s\-–—|,;(\[]+$/, "");
    if (!title) {
      // "Intro - 00:00" style: the text before the timestamp on its line.
      const ls = s.lastIndexOf("\n", a.index - 1) + 1;
      const prevEnd = i ? ts[i - 1].index + ts[i - 1].length : 0;
      title = s.slice(Math.max(ls, prevEnd), a.index).replace(/^[\s\-–—:|.]+/, "").replace(/[\s\-–—:|(\[]+$/, "");
    }
    out.push({ t: a.sec, title: clean(title) || "Chapter " + (out.length + 1) });
  }
  // Must be a real timeline: increasing, starting early.
  const inc = out.every((c, i) => !i || c.t > out[i - 1].t);
  if (!inc || out[0].t > 600) return [];
  return out;
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
}
