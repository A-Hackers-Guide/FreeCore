// "Your recap": month / year listening summaries worked out on this device
// from the play log, plus the small geometry and colour helpers the recap
// screens and share cards use. Pure JS (no DOM), tested in Node.
// A play record is { at: ms, sec: seconds listened, t: track snapshot, cont?: bool }.

const MUSIC_KINDS = new Set(["local", "archive", "url"]);
const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const dayIndex = (ms) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400e3); };

// "2026" (a year), "2026-11" (a month) or "all".
export function parsePeriod(p, now = Date.now()) {
  const s = String(p || "");
  let m;
  if (s === "all") return { kind: "all", from: 0, to: Infinity, label: "All time" };
  if ((m = /^(\d{4})-(\d{1,2})$/.exec(s))) {
    const y = +m[1], mo = +m[2] - 1;
    const from = new Date(y, mo, 1).getTime(), to = new Date(y, mo + 1, 1).getTime();
    return { kind: "month", year: y, month: mo, from, to, label: new Date(y, mo, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }) };
  }
  const y = /^\d{4}$/.test(s) ? +s : new Date(now).getFullYear();
  return { kind: "year", year: y, from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime(), label: String(y) };
}
export const inPeriod = (plays, per) => plays.filter((p) => p.at >= per.from && p.at < per.to);
export const previousPeriod = (per) => per.kind === "month" ? parsePeriod(per.month === 0 ? `${per.year - 1}-12` : `${per.year}-${per.month}`) : per.kind === "year" ? parsePeriod(String(per.year - 1)) : null;

// Longest run of consecutive days with listening, and the run ending at `today`.
export function streaks(times, today = Date.now()) {
  const days = [...new Set(times.map(dayIndex))].sort((a, b) => a - b);
  let longest = 0, run = 0, prev = null, longestEnd = null;
  for (const d of days) {
    run = prev != null && d === prev + 1 ? run + 1 : 1;
    if (run > longest) { longest = run; longestEnd = d; }
    prev = d;
  }
  const set = new Set(days);
  let cur = 0, d = dayIndex(today);
  if (!set.has(d)) d -= 1; // yesterday still counts as "still going"
  while (set.has(d)) { cur++; d--; }
  return { longest, current: cur, days: days.length, longestEndDay: longestEnd };
}

export const splitGenres = (g) => String(g || "").split(/\s*[,;/|]\s*|\s+&\s+/).map((x) => x.trim()).filter((x) => x && x.length < 40 && !/^\(?\d+\)?$/.test(x));

function tally(list, keyFn, labelFn) {
  const m = new Map();
  for (const p of list) {
    const keys = keyFn(p);
    for (const k of Array.isArray(keys) ? keys : [keys]) {
      if (!k) continue;
      const x = m.get(k) || { key: k, label: labelFn(p, k), sec: 0, n: 0, t: p.t, first: p.at };
      x.sec += p.sec; if (!p.cont) x.n++; x.first = Math.min(x.first, p.at);
      m.set(k, x);
    }
  }
  return [...m.values()].sort((a, b) => b.sec - a.sec || b.n - a.n);
}

// The recap itself. `before` = plays before the period (for "new artists").
export function recap(plays, { before = [], today = Date.now(), smartSaved = 0 } = {}) {
  const music = plays.filter((p) => MUSIC_KINDS.has(p.t.kind));
  const artistKey = (p) => (MUSIC_KINDS.has(p.t.kind) && p.t.artist && !/^unknown/i.test(p.t.artist) ? p.t.artist.toLowerCase() : "");
  const hours = Array(24).fill(0), weekdays = Array(7).fill(0), months = Array(12).fill(0);
  for (const p of plays) { const d = new Date(p.at); hours[d.getHours()] += p.sec; weekdays[d.getDay()] += p.sec; months[d.getMonth()] += p.sec; }
  const artists = tally(music, artistKey, (p) => p.t.artist);
  const known = new Set(before.map(artistKey).filter(Boolean));
  const totalSec = plays.reduce((a, p) => a + p.sec, 0);
  const kinds = tally(plays, (p) => p.t.kind, (p) => p.t.kind);
  const kindSec = (k) => (kinds.find((x) => x.key === k) || { sec: 0 }).sec;
  const peakHour = hours.indexOf(Math.max(...hours));
  const st = streaks(plays.map((p) => p.at), today);
  const byDay = new Map();
  for (const p of plays) byDay.set(dayKey(p.at), (byDay.get(dayKey(p.at)) || 0) + p.sec);
  let bigDay = null;
  for (const [k, s] of byDay) if (!bigDay || s > bigDay.sec) bigDay = { day: k, sec: s };
  const r = {
    totalSec, minutes: Math.round(totalSec / 60), plays: plays.filter((p) => !p.cont).length,
    days: st.days, streak: st.longest, currentStreak: st.current,
    artists, tracks: tally(music, (p) => p.t.id, (p) => p.t.title),
    albums: tally(music, (p) => (p.t.album ? (p.t.albumArtist || p.t.artist || "").toLowerCase() + "|" + p.t.album.toLowerCase() : ""), (p) => p.t.album),
    genres: tally(music, (p) => splitGenres(p.t.genre).map((g) => g.toLowerCase()), (p, k) => splitGenres(p.t.genre).find((g) => g.toLowerCase() === k) || k),
    stations: tally(plays.filter((p) => p.t.kind === "radio"), (p) => p.t.id, (p) => p.t.title),
    podcasts: tally(plays.filter((p) => p.t.kind === "podcast"), (p) => p.t.podId || p.t.album, (p) => p.t.album || p.t.artist),
    newArtists: artists.filter((a) => !known.has(a.key)).length,
    hours, weekdays, months, peakHour, bigDay,
    share: { music: music.reduce((a, p) => a + p.sec, 0) / (totalSec || 1), radio: kindSec("radio") / (totalSec || 1), spoken: (kindSec("podcast") + kindSec("book")) / (totalSec || 1) },
    smartSaved,
  };
  r.personality = personality(r);
  return r;
}

// A friendly one-line "listening personality" from the recap numbers.
export function personality(r) {
  if (!r.totalSec) return { id: "new", name: "Just getting started", text: "Play a few things and your recap fills in." };
  const top = r.artists[0];
  const loyal = top && r.share.music > 0.2 && top.sec / Math.max(1, r.artists.reduce((a, x) => a + x.sec, 0)) > 0.3;
  const night = r.hours.slice(22).concat(r.hours.slice(0, 4)).reduce((a, b) => a + b, 0) / r.totalSec;
  const morning = r.hours.slice(5, 10).reduce((a, b) => a + b, 0) / r.totalSec;
  if (r.share.spoken > 0.5) return { id: "talk", name: "The Curious Listener", text: "Podcasts and audiobooks are most of your listening. You like to learn while you listen." };
  if (r.share.radio > 0.5) return { id: "radio", name: "The Radio Regular", text: "Live radio is your thing: real voices, real time, from anywhere." };
  if (night > 0.35) return { id: "owl", name: "The Night Owl", text: "Your music comes alive after 10 pm." };
  if (morning > 0.4) return { id: "bird", name: "The Early Bird", text: "You start the day with sound: most of your listening is before 10 am." };
  if (loyal) return { id: "loyal", name: "The Superfan", text: `${top.label} owns your ears. Loyalty like that is rare.` };
  if (r.artists.length >= 25 && r.newArtists / Math.max(1, r.artists.length) > 0.5) return { id: "explorer", name: "The Explorer", text: "Always hunting for something new: most of your artists were new to you." };
  if (r.genres.length >= 6) return { id: "eclectic", name: "The Genre Hopper", text: "No single sound can hold you. Your taste spans many genres." };
  return { id: "steady", name: "The Steady Groove", text: "A trusted rotation you keep coming back to." };
}

/* --------------------------------------------------------------- geometry */
// Listening clock: one wedge per hour, radius from r0 to r0 + (r1 - r0)·value/max.
// Returns SVG path strings (midnight at the top, clockwise).
export function clockWedges(hours, cx, cy, r0, r1) {
  const max = Math.max(1, ...hours);
  return hours.map((v, i) => {
    const a0 = ((i / 24) * 2 - 0.5) * Math.PI + 0.012, a1 = (((i + 1) / 24) * 2 - 0.5) * Math.PI - 0.012;
    const r = r0 + (r1 - r0) * (v / max);
    const p = (a, rr) => `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
    return { hour: i, value: v, d: `M${p(a0, r0)}L${p(a0, r)}A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${p(a1, r)}L${p(a1, r0)}A${r0} ${r0} 0 0 0 ${p(a0, r0)}Z` };
  });
}

/* ---------------------------------------------------------------- colours */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
// mulberry32: small, fast, good enough for art.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// A harmonious 4-colour palette (HSL strings) from a seed.
export function paletteFor(seed) {
  const rnd = seededRandom(seed);
  const base = Math.floor(rnd() * 360);
  const scheme = [[0, 30, 180, 210], [0, 120, 240, 60], [0, 25, 50, 200], [0, 150, 30, 330]][Math.floor(rnd() * 4)];
  return scheme.map((off, i) => `hsl(${(base + off) % 360} ${55 + Math.floor(rnd() * 30)}% ${i === 0 ? 22 + Math.floor(rnd() * 12) : 48 + Math.floor(rnd() * 20)}%)`);
}

/* ---------------------------------------------------------- library views */
export const decadeOf = (year) => { const y = parseInt(year, 10); return y >= 1900 && y <= 2100 ? Math.floor(y / 10) * 10 : null; };
export function groupBy(tracks, keysFn) {
  const m = new Map();
  for (const t of tracks) for (const k of keysFn(t)) { if (k == null || k === "") continue; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return m;
}
export const genreGroups = (tracks) => groupBy(tracks, (t) => splitGenres(t.genre).map((g) => g.replace(/\b\w/g, (c) => c.toUpperCase())));
export const decadeGroups = (tracks) => groupBy(tracks, (t) => [decadeOf(t.year)]);
// Album shuffle: albums in random order, each album's songs kept in order.
export function albumShuffle(albums, rnd = Math.random) {
  const a = albums.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.flatMap((x) => x.tracks);
}
