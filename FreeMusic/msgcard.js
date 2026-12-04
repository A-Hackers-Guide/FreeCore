// FreeMessenger share cards for FreeMusic (core/messenger.js, README "Messenger
// integration"). Pure: no DOM, so tests/share-cards.test.mjs runs it in node.
//   stationCard   a radio station:  kind "station", route "#/radio/station/<uuid>"
//   albumCard     an online album (Internet Archive): kind "song", route "#/album/<id>"
//   trackCard     what's playing: a station, an album song, an audiobook or a
//                 podcast; null for your own files and plain web streams
//                 (they only exist on this device)
//   playlistCard  a playlist in the link itself (the existing share packing,
//                 formats.js packShare): kind "playlist", route "#/shared?d=<packed>".
//                 A card's route is at most 512 characters, so only as many
//                 songs as fit go in; the result says how many.
//   readMusicRoute  what FreeMusic's router makes of a card's route (tests).
//   listenCard    listen along, live: kind "listen", route "#/album/<id>?sync=<sid>&track=<n>"
//                 or "#/radio/station/<uuid>?sync=<sid>", data { sync, live }
import { makeCard, cleanText, CARD_LIMITS } from "../core/messenger.js";
import { routes } from "../core/intents.js";
import { text } from "./safety.js";
import { shareRef, packShare } from "./formats.js";

const enc = encodeURIComponent;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENT = /^[A-Za-z0-9._-]{1,120}$/; // an Internet Archive / LibriVox identifier (formats.js)
const card = (o) => { try { return makeCard(o); } catch { return null; } };
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const join = (...parts) => parts.map((p) => text(p, 200).trim()).filter(Boolean).join(" · ");

// A station from the radio directory (or a stored copy of one): { stationuuid, name, country, tags }.
export function stationCard(s) {
  if (!s || typeof s !== "object") return null;
  const id = typeof s.stationuuid === "string" ? s.stationuuid : "";
  if (!UUID.test(id)) return null;
  const tags = text(s.tags, 1000).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3).join(", ");
  return card({ app: "music", kind: "station", title: cleanText(text(s.name, 400), CARD_LIMITS.title) || "Radio station",
    subtitle: join(s.country || s.countrycode, tags) || "Live radio", route: "#/radio/station/" + id.toLowerCase() });
}

// An online album page: { id, title, creator, year }.
export function albumCard(a) {
  if (!a || typeof a !== "object" || typeof a.id !== "string" || !IDENT.test(a.id)) return null;
  return card({ app: "music", kind: "song", title: cleanText(text(a.title, 400), CARD_LIMITS.title) || a.id,
    subtitle: join(a.creator, a.year), route: "#/album/" + enc(a.id) });
}

// What's playing (a player track) → a card, or null when it can't be shared.
export function trackCard(t) {
  if (!t || typeof t !== "object") return null;
  const title = cleanText(text(t.title, 400), CARD_LIMITS.title);
  if (t.kind === "radio") {
    const s = t.station && typeof t.station === "object" ? t.station : { stationuuid: t.uuid, name: t.title };
    return stationCard({ ...s, stationuuid: t.uuid || s.stationuuid, name: s.name || t.title });
  }
  if (t.kind === "archive" && typeof t.ident === "string" && IDENT.test(t.ident))
    return card({ app: "music", kind: "song", title: title || t.ident, subtitle: join(t.artist, t.album), route: "#/album/" + enc(t.ident) });
  if (t.kind === "book" && typeof t.ident === "string" && IDENT.test(t.ident))
    return card({ app: "music", kind: "book", title: title || "Audiobook", subtitle: join(t.album !== t.title ? t.album : "", t.artist), route: "#/book/" + enc(t.ident) });
  if (t.kind === "podcast" && typeof t.podId === "string" && t.podId && t.podId.length <= 200)
    return card({ app: "music", kind: "listen", title: title || "Podcast episode", subtitle: text(t.album || t.artist, 200), route: "#/podcast/" + enc(t.podId) });
  return null; // local files, web streams: they stay on this device
}

// Leaner references for a card (the receiver looks station art up again and
// shows songs without the album name), so more songs fit in 512 characters.
const lean = (r) => (r[0] === "r" ? [r[0], r[1], r[2], ""] : r[0] === "a" || r[0] === "b" ? [...r.slice(0, 5), "", r[6]] : r);
const ROUTE_HEAD = "#/shared?d=";
const CODE_RE = /^[zj][A-Za-z0-9_-]+$/;

// playlistCard(name, tracks) → Promise<{ card, shared, total, skipped }>.
//   card     null when nothing shareable fits (or the list has only your own files)
//   shared   songs in the card; total = songs in the list; skipped = your own files
export async function playlistCard(name, tracks, { pack = packShare } = {}) {
  const list = Array.isArray(tracks) ? tracks : [];
  const refs = list.map((t) => { try { return shareRef(t); } catch { return null; } }).filter(Boolean).map(lean);
  const out = { card: null, shared: 0, total: list.length, skipped: list.length - refs.length };
  if (!refs.length) return out;
  const title = cleanText(text(name, 400), CARD_LIMITS.title) || "Playlist";
  const tryPack = async (n, k) => { const code = await pack({ v: 1, n, t: refs.slice(0, k) }); return typeof code === "string" && CODE_RE.test(code) && ROUTE_HEAD.length + code.length <= CARD_LIMITS.route ? code : null; };
  // A long name is shortened inside the link if even one song wouldn't fit with it.
  let n = Array.from(title).slice(0, 120).join("");
  while (!(await tryPack(n, 1)) && Array.from(n).length > 12) n = Array.from(n).slice(0, Math.floor(Array.from(n).length / 2)).join("").trim();
  if (!(await tryPack(n, 1))) return out;
  // The most songs that fit (binary search; deflate size grows with the list).
  let lo = 1, hi = refs.length, best = await tryPack(n, 1);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const code = await tryPack(n, mid);
    if (code) { lo = mid; best = code; } else hi = mid - 1;
  }
  out.shared = lo;
  const what = refs.every((r) => r[0] === "a") ? "song" : "item";
  const sub = lo < refs.length ? `First ${lo} of ${plural(refs.length, what)}` : plural(lo, what);
  out.card = card({ app: "music", kind: "playlist", title, subtitle: sub, route: ROUTE_HEAD + best, data: { songs: lo } });
  if (!out.card) out.shared = 0;
  return out;
}

// A card route as FreeMusic's router sees it (app.js routes), for the round-trip tests.
export function readMusicRoute(route) {
  if (typeof route !== "string" || !route.startsWith("#/")) return null;
  const [path, qs] = route.slice(1).split("?");
  const q = Object.fromEntries(new URLSearchParams(qs || ""));
  const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  let m;
  if ((m = /^\/radio\/station\/([^/]+)\/?$/.exec(path))) return { page: "station", id: dec(m[1]) };
  if ((m = /^\/album\/([^/]+)\/?$/.exec(path))) return { page: "album", id: dec(m[1]) };
  if ((m = /^\/book\/([^/]+)\/?$/.exec(path))) return { page: "book", id: dec(m[1]) };
  if ((m = /^\/podcast\/([^/]+)\/?$/.exec(path))) return { page: "podcast", id: dec(m[1]) };
  if (/^\/shared\/?$/.test(path)) return { page: "shared", d: q.d || "" };
  return null;
}

/* --------------------------------------- listen along, live (listenalong.js) */

// What a live "listen along" session can be about: an online album (track +
// position stay in step) or a radio station (live: just "now playing this
// station", playing or paused). Your own files, web streams, podcasts and
// audiobooks can't (null).
export function listenTarget(t) {
  if (!t || typeof t !== "object") return null;
  if (t.kind === "archive" && typeof t.ident === "string" && IDENT.test(t.ident)) return { kind: "album", id: t.ident };
  if (t.kind === "radio" && typeof t.uuid === "string" && UUID.test(t.uuid)) return { kind: "station", id: t.uuid.toLowerCase() };
  return null;
}
// The session's item id (core sync schema: ≤ 200 route characters).
export const listenItem = (target) => (target ? (target.kind === "album" ? "album/" + enc(target.id) : "station/" + target.id) : "");
const SYNC_ID = /^[A-Za-z0-9_-]{16,32}$/;
// listenCard(track, sid, trackIndex) -> a "listen" card whose route opens the
// album / station with ?sync=<sid>; data.sync tells FreeMessenger which session it is.
export function listenCard(t, sid, trackIndex = 0) {
  const target = listenTarget(t);
  if (!target || typeof sid !== "string" || !SYNC_ID.test(sid)) return null;
  if (target.kind === "station") {
    const name = cleanText(text(t.station && t.station.name || t.title, 400), 90) || "a radio station";
    return card({ app: "music", kind: "listen", title: `Listen along: ${name}`, subtitle: "Live radio · tap Join to listen together", route: `#/radio/station/${target.id}?sync=${sid}`, data: { sync: sid, live: true } });
  }
  const n = Number.isInteger(trackIndex) && trackIndex >= 0 && trackIndex <= 9999 ? trackIndex : 0;
  const title = cleanText(text(t.title, 400), 90) || "an album";
  return card({ app: "music", kind: "listen", title: `Listen along: “${title}”`, subtitle: join(t.artist, t.album) || "Live · tap Join to listen together",
    route: `#/album/${enc(target.id)}?sync=${sid}&track=${n}`, data: { sync: sid, live: true, track: n } });
}
// A card route (or location.hash) -> { kind: "album" | "station", id, sid, track } or null.
export function readListenRoute(route) {
  const r = readMusicRoute(typeof route === "string" ? route : "");
  if (!r || (r.page !== "album" && r.page !== "station")) return null;
  const q = Object.fromEntries(new URLSearchParams(route.split("?")[1] || ""));
  const sid = typeof q.sync === "string" && SYNC_ID.test(q.sync) ? q.sync : "";
  if (!sid) return null;
  if (r.page === "station") return UUID.test(r.id) ? { kind: "station", id: r.id.toLowerCase(), sid } : null;
  if (!IDENT.test(r.id)) return null;
  const tr = /^\d{1,4}$/.test(q.track || "") ? +q.track : 0;
  return { kind: "album", id: r.id, sid, track: tr };
}

/* ------------------------------------------- cross-app (core/intents.js) */

// "Lyrics & notes to FreeNotes": what's playing as text only (title, artist,
// album, your own note on the song and the lyrics already on this device;
// nothing is looked up for it). FreeNotes shows it and saves nothing until the
// user taps "Save note". null for live radio and web streams.
export function lyricsPlain(v) {
  if (!v || typeof v !== "object") return "";
  if (typeof v.plain === "string" && v.plain.trim()) return v.plain;
  if (Array.isArray(v.synced)) return v.synced.map((l) => (l && typeof l.text === "string" ? l.text : "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return "";
}
export function toNotesRoute(t, { lyrics = "", note = "" } = {}) {
  if (!t || typeof t !== "object" || t.kind === "radio" || t.kind === "url") return null;
  const title = text(t.title, 200);
  if (!title) return null;
  const head = join(t.artist, t.album);
  const parts = [head, note ? "My note: " + String(note).trim() : "", typeof lyrics === "string" && lyrics.trim() ? lyrics.trim() : ""].filter(Boolean);
  return routes.notesImport({ kind: "lyrics", title: [title, text(t.artist, 120)].filter(Boolean).join(" · "), text: parts.join("\n\n") || title, source: "", from: "music" });
}
