// Checks for data FreeMusic didn't make itself on this device: a restored
// backup, an imported file, a feed or a directory answer. Pure (no DOM, no
// storage), so it runs and is tested in Node: tests/security.test.mjs.
//
// - Podcast subscriptions: http(s) feeds only, sane sizes, auto-download only
//   from the menu's own choices, and never for a subscription this device
//   hasn't seen on the Podcasts page (see planAutoDownloads).
// - Radio stations: text fields are text, addresses are http(s).
// - Stored player settings (speed, volume, limit, EQ, metronome, alarm):
//   clamped to what the controls can set, so a stored value can't stop
//   playback, hang a timer loop or lift the volume limit.
// - Remote text (feeds, transcripts) is read with a size cap.

/* ------------------------------------------------------------------ text */
// Plain text of at most `max` characters (objects and arrays become "").
export const text = (v, max = 300) => (typeof v === "string" ? v : typeof v === "number" && isFinite(v) ? String(v) : "").slice(0, max);
// An http(s) address (at most `max` characters), or "".
export function httpUrl(u, max = 2000) {
  if (typeof u !== "string") return "";
  const s = u.trim();
  if (s.length > max || !/^https?:\/\/[^\s/?#]+/i.test(s)) return "";
  try { const p = new URL(s); return p.protocol === "http:" || p.protocol === "https:" ? s : ""; } catch { return ""; }
}
const num = (v, lo, hi, def) => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? +v : NaN; return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };

/* ------------------------------------------------------------- podcasts */
export const MAX_SUBS = 500;            // subscriptions kept (an OPML / backup with more is cut)
export const AUTO_DL_CHOICES = [0, 1, 3, 5, 10]; // what the show settings offer
export const AUTO_DL_PER_REFRESH = 10;  // episodes one check may start downloading, all shows together
export const MAX_FEED_BYTES = 32e6;     // the biggest real feeds are ~20 MB
export const MAX_FEED_ITEMS = 500;
export const MAX_TRANSCRIPT_BYTES = 8e6;
export const MAX_OPML_BYTES = 5e6;

// A track kept in a subscription's "recent" list.
function cleanEpisodeTrack(t) {
  if (!t || typeof t !== "object" || Array.isArray(t)) return null;
  const src = httpUrl(t.src);
  if (!src || typeof t.id !== "string") return null;
  const o = { id: text(t.id, 120), kind: "podcast", podId: text(t.podId, 200), guid: text(t.guid, 600), title: text(t.title) || "Episode",
    artist: text(t.artist), album: text(t.album), art: httpUrl(t.art), src, duration: num(t.duration, 0, 1e6, 0), pubDate: num(t.pubDate, 0, 1e14, 0) };
  if (!o.art) delete o.art;
  if (t.chaptersUrl && httpUrl(t.chaptersUrl)) o.chaptersUrl = httpUrl(t.chaptersUrl);
  if (Array.isArray(t.chapters)) o.chapters = t.chapters.slice(0, 100).filter((c) => c && isFinite(+c.t)).map((c) => ({ t: num(c.t, 0, 1e6, 0), title: text(c.title, 120) }));
  if (t.transcript && typeof t.transcript === "object" && /^https:\/\//.test(httpUrl(t.transcript.url))) o.transcript = { url: httpUrl(t.transcript.url), type: text(t.transcript.type, 80) };
  return o;
}
// One subscription as stored ({ id, title, author, art, feed, added, lastSeen,
// latest, checked, newCount, recent, autoDl }), or null if it can't be one.
export function cleanSub(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  const id = text(s.id, 200);
  if (!id || !/^(\d{1,20}|f:[a-z0-9]{1,40}|y:\d{1,12})$/.test(id)) return null;
  const feed = httpUrl(s.feed);
  // Feed-only shows ("f:...") have nothing else to load from.
  if (id.startsWith("f:") && !feed) return null;
  const autoDl = AUTO_DL_CHOICES.includes(+s.autoDl) ? +s.autoDl : 0;
  const o = { id, title: text(s.title) || "Podcast", author: text(s.author), art: httpUrl(s.art), feed,
    added: num(s.added, 0, 1e14, 0), lastSeen: num(s.lastSeen, 0, 1e14, 0), latest: num(s.latest, 0, 1e14, 0), checked: num(s.checked, 0, 1e14, 0),
    newCount: Math.round(num(s.newCount, 0, 99, 0)), recent: (Array.isArray(s.recent) ? s.recent.slice(0, 3) : []).map(cleanEpisodeTrack).filter(Boolean) };
  if (autoDl) o.autoDl = autoDl;
  if (s.genre) o.genre = text(s.genre, 80);
  if (s.desc) o.desc = text(s.desc, 1500);
  if (s.via === "fyyd") o.via = "fyyd";
  return o;
}
export function cleanSubs(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const s of list) {
    const c = cleanSub(s);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id); out.push(c);
    if (out.length >= MAX_SUBS) break;
  }
  return out;
}
// What this device agreed to download automatically for a show. A restored
// backup or a new auto-download setting needs a fresh look at the Podcasts
// page (or the change made here) before episodes download by themselves.
export const autoDlKey = (s) => `${s.id}|${s.feed || ""}|${s.autoDl || 0}`;
export const autoDlKeys = (subs) => cleanSubs(subs).filter((s) => s.autoDl > 0).map(autoDlKey);
// rows: [{ sub, tracks }] (tracks = episodes worth downloading for that show,
// newest first). acked: the keys this device agreed to. Returns the tracks to
// queue: only acknowledged shows, at most sub.autoDl each (from the menu's
// choices), at most `cap` in all.
export function planAutoDownloads(rows, acked, cap = AUTO_DL_PER_REFRESH) {
  const ok = acked instanceof Set ? acked : new Set(acked || []);
  const out = [];
  for (const { sub, tracks } of rows || []) {
    const s = cleanSub(sub);
    if (!s || !s.autoDl || !ok.has(autoDlKey(s))) continue;
    for (const t of (tracks || []).slice(0, s.autoDl)) {
      if (out.length >= cap) return out;
      if (t && httpUrl(t.src)) out.push(t);
    }
  }
  return out;
}
// OPML outlines ([{ xmlUrl, title, text, itunesId }]) -> new subscriptions.
export function subsFromOutlines(outlines, { have = [], now = Date.now(), hash } = {}) {
  const known = new Set(have);
  const out = [];
  for (const o of (outlines || []).slice(0, MAX_SUBS * 4)) {
    const feed = httpUrl(o && o.xmlUrl);
    if (!feed || known.has(feed)) continue;
    known.add(feed);
    const it = text(o.itunesId, 20);
    const s = cleanSub({ id: /^\d{1,20}$/.test(it) ? it : "f:" + hash(feed), title: text(o.title) || text(o.text) || "Podcast", feed, added: now, lastSeen: now, latest: 0, checked: 0, newCount: 0, recent: [] });
    if (s) out.push(s);
    if (out.length >= MAX_SUBS) break;
  }
  return out;
}

/* ---------------------------------------------------------------- radio */
// A station from the radio directory, an imported file or storage.
export function cleanStation(s) {
  s = s && typeof s === "object" && !Array.isArray(s) ? s : {};
  const url = httpUrl(s.url), res = httpUrl(s.url_resolved) || url;
  return {
    stationuuid: text(s.stationuuid, 80), name: text(s.name, 200).trim() || "Unnamed station", url_resolved: res, url,
    favicon: httpUrl(s.favicon), tags: text(s.tags, 500), country: text(s.country, 80), countrycode: text(s.countrycode, 4),
    language: text(s.language, 120), codec: text(s.codec, 20), bitrate: num(s.bitrate, 0, 1e5, 0), homepage: httpUrl(s.homepage),
    hls: s.hls ? 1 : 0, votes: num(s.votes, 0, 1e12, 0), clickcount: num(s.clickcount, 0, 1e12, 0), lastcheckok: s.lastcheckok === 0 || s.lastcheckok === false ? 0 : s.lastcheckok == null ? undefined : 1,
  };
}

// A web track from an imported FreeMusic JSON playlist: known kinds only,
// text fields as text, an http(s) stream (or a station to look up), http(s) art.
const WEB_KINDS = ["archive", "radio", "url", "book", "podcast"];
export function cleanImportedTrack(t) {
  if (!t || typeof t !== "object" || Array.isArray(t) || !WEB_KINDS.includes(t.kind)) return null;
  const id = text(t.id, 400), title = text(t.title);
  if (!id || !title) return null;
  const station = t.kind === "radio" && t.station && typeof t.station === "object" ? cleanStation(t.station) : null;
  const src = httpUrl(t.src) || (station ? station.url_resolved : "");
  if (!src) return null;
  const o = { id, kind: t.kind, title, artist: text(t.artist), album: text(t.album), duration: num(t.duration, 0, 1e6, 0), src };
  const art = httpUrl(t.art);
  if (art) o.art = art;
  for (const k of ["ident", "file", "uuid", "podId", "guid"]) if (t[k] != null && text(t[k], 600)) o[k] = text(t[k], 600);
  if (station) o.station = station;
  if (t.pubDate != null) o.pubDate = num(t.pubDate, 0, 1e14, 0);
  return o;
}

/* ------------------------------------------------------- player settings */
export const cleanRate = (r) => Math.round(num(r, 0.5, 3, 1) * 100) / 100;
export const cleanVolume = (v, def = 0.9) => num(v, 0, 1, def);
// The volume limit: a number in (0, 1), or 1 (no limit).
export const cleanCap = (c) => { const n = num(c, 0, 1, 1); return n > 0 && n < 1 ? Math.round(n * 100) / 100 : 1; };
export const EQ_RANGE = 12; // dB, what the sliders reach
export function cleanEq(eq, presets = {}, bands = 10) {
  const e = eq && typeof eq === "object" && !Array.isArray(eq) ? eq : {};
  const preset = typeof e.preset === "string" && (e.preset === "custom" || Object.prototype.hasOwnProperty.call(presets, e.preset)) ? e.preset : "flat";
  const gains = Array.from({ length: bands }, (_, i) => (Array.isArray(e.gains) ? num(e.gains[i], -EQ_RANGE, EQ_RANGE, 0) : 0));
  const out = { enabled: e.enabled === true, preset, gains, auto: e.auto === true };
  if (e.manual && typeof e.manual === "object") { const m = cleanEq(e.manual, presets, bands); out.manual = { enabled: m.enabled, preset: m.preset, gains: m.gains }; }
  return out;
}
export const METRONOME = { bpm: [30, 300], subs: [1, 2, 3, 4], sigs: ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "9/8", "12/8"] };
export function cleanMetronome(m = {}) {
  return {
    bpm: Math.round(num(m.bpm, METRONOME.bpm[0], METRONOME.bpm[1], 100)),
    sig: METRONOME.sigs.includes(m.sig) ? m.sig : "4/4",
    sub: METRONOME.subs.includes(+m.sub) ? +m.sub : 1,
    vol: num(m.vol, 0, 1, 0.8),
    accent: m.accent !== false,
  };
}
export function cleanAlarm(a) {
  a = a && typeof a === "object" && !Array.isArray(a) ? a : {};
  const time = typeof a.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) ? a.time : "07:00";
  const days = Array.isArray(a.days) ? [...new Set(a.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
  const source = typeof a.source === "string" && /^(resume|liked|fav:[\w-]{1,80}|pl:[\w-]{1,80})$/.test(a.source) ? a.source : "resume";
  const out = { on: a.on === true, time, days, source, fade: Math.round(num(a.fade, 0, 600, 60)), snooze: Math.round(num(a.snooze, 1, 60, 9)), snoozeUntil: num(a.snoozeUntil, 0, 1e14, 0) };
  if (a.once === true) out.once = true;
  if (a.lastFired != null) out.lastFired = num(a.lastFired, 0, 1e14, 0);
  return out;
}

/* ----------------------------------------------------------- remote text */
// Reads a fetch Response as text, giving up past `max` bytes (a feed or
// transcript that never ends, or one far bigger than any real one).
export async function readTextCapped(res, max) {
  const len = +(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
  if (len > max) throw Object.assign(new Error("That file is too big."), { tooBig: true });
  if (!res.body || !res.body.getReader) { const t = await res.text(); if (t.length > max) throw Object.assign(new Error("That file is too big."), { tooBig: true }); return t; }
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > max) { try { await reader.cancel(); } catch {} throw Object.assign(new Error("That file is too big."), { tooBig: true }); }
    parts.push(value);
  }
  const all = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return new TextDecoder().decode(all);
}
