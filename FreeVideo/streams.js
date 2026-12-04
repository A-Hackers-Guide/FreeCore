// Your own network streams: links you paste, M3U playlists you open (file or
// URL) and XMLTV guides you point at. Kept on this device: list metadata in
// localStorage (so it's in Backup & move), playlist / guide text in IndexedDB.
// Nothing is bundled and nothing is sent anywhere except to the URLs you enter.
import { openDB, uid } from "../core/core.js";
import { store } from "./ctx.js";
import { parseM3U, parseXMLTV, matchEpgChannel, looksLikePlaylist, streamKind, readTextCapped, MAX_TEXT } from "./m3u.js";
import { b64urlEncode, b64urlDecode } from "./extras.js";

const db = openDB("freevideo-streams", ["lists", "epg"]);

/* --------------------------------------------------------------- ids */

// Direct links get an id that carries the URL: "u." + base64url(url).
export const urlId = (url) => "u." + b64urlEncode(new TextEncoder().encode(url));
export const urlFromId = (id) => { try { return id.startsWith("u.") ? new TextDecoder().decode(b64urlDecode(id.slice(2))) : ""; } catch { return ""; } };
export const channelId = (listId, chId) => listId + "~" + chId;
export const splitChannelId = (id) => { const i = id.indexOf("~"); return i > 0 ? [id.slice(0, i), id.slice(i + 1)] : [null, null]; };

/* ------------------------------------------------------------- recent */

export const recent = () => store.get("recentStreams", []);
export function addRecent(url, title = "") {
  const l = recent().filter((r) => r.url !== url);
  l.unshift({ url, title: String(title || "").slice(0, 120), at: Date.now(), kind: streamKind(url) });
  store.set("recentStreams", l.slice(0, 20));
}
export const removeRecent = (url) => store.set("recentStreams", recent().filter((r) => r.url !== url));
export const clearRecent = () => store.set("recentStreams", []);

/* -------------------------------------------------------------- lists */

// list meta: { id, name, url?, epgUrl?, count, groups, added, updated, fromFile }
export const lists = () => store.get("streamLists", []);
export const getList = (id) => lists().find((l) => l.id === id) || null;
const saveLists = (l) => store.set("streamLists", l);
export function updateList(id, patch) { saveLists(lists().map((l) => (l.id === id ? { ...l, ...patch } : l))); }
export async function removeList(id) {
  saveLists(lists().filter((l) => l.id !== id));
  parsed.delete(id); guides.delete(id);
  await db.del("lists", id).catch(() => {});
  await db.del("epg", id).catch(() => {});
}

// Fetches text (handles .gz guides with DecompressionStream).
export async function fetchText(url, { timeout = 45000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  let r;
  try { r = await fetch(url, { signal: ctl.signal, credentials: "omit" }); }
  catch (e) {
    clearTimeout(t);
    throw new Error(ctl.signal.aborted ? "The server took too long to answer." : "Couldn't load it. The server may not allow web pages to read it (CORS), or the link is wrong.");
  }
  try {
    if (!r.ok) throw new Error("The server answered " + r.status + ".");
    const gz = /\.gz(\?|$)/i.test(url) || /gzip|x-gzip/i.test(r.headers.get("content-type") || "");
    if (gz && typeof DecompressionStream === "function") {
      const len = +r.headers.get("content-length") || 0;
      if (len > MAX_TEXT) throw new Error("That file is too big (" + Math.round(len / 1048576) + " MB).");
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > MAX_TEXT) throw new Error("That file is too big (" + Math.round(buf.length / 1048576) + " MB).");
      // Unpacked size is capped too (a small .gz can unpack to gigabytes).
      if (buf[0] === 0x1f && buf[1] === 0x8b) return await readTextCapped(new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))), 4 * MAX_TEXT);
      return new TextDecoder().decode(buf);
    }
    // Read in chunks with a cap, also when the server sends no Content-Length.
    return await readTextCapped(r, MAX_TEXT);
  } finally { clearTimeout(t); }
}

const parsed = new Map(); // id -> parse result
function nameFrom(url, fallback = "My playlist") {
  try { const u = new URL(url); return decodeURIComponent(u.pathname.split("/").pop() || u.hostname).replace(/\.(m3u8?|txt)$/i, "") || u.hostname; } catch { return fallback; }
}

// Adds a playlist from text (file) or URL. -> meta
export async function addList({ text = null, url = "", name = "", epgUrl = "" } = {}) {
  let src = text;
  if (src != null && src.length > MAX_TEXT) throw new Error("That file is too big (" + Math.round(src.length / 1048576) + " MB).");
  if (src == null) src = await fetchText(url);
  if (!/#EXTINF|^https?:\/\//im.test(src)) throw new Error("That doesn't look like an M3U playlist.");
  const res = parseM3U(src, url || "");
  if (!res.channels.length) throw new Error("No streams found in that playlist.");
  const id = "l" + uid();
  const meta = { id, name: String(name || nameFrom(url)).slice(0, 80), url: url || "", epgUrl: epgUrl || res.epgUrl || "", count: res.channels.length, groups: res.groups.length, added: Date.now(), updated: Date.now(), fromFile: text != null };
  await db.put("lists", id, { text: src.length <= MAX_TEXT ? src : "" });
  saveLists([meta, ...lists()]);
  parsed.set(id, res);
  return meta;
}
export async function refreshList(id) {
  const meta = getList(id);
  if (!meta || !meta.url) throw new Error("This playlist came from a file. Open the file again to update it.");
  const text = await fetchText(meta.url);
  const res = parseM3U(text, meta.url);
  if (!res.channels.length) throw new Error("No streams found in that playlist.");
  await db.put("lists", id, { text });
  parsed.set(id, res);
  updateList(id, { count: res.channels.length, groups: res.groups.length, updated: Date.now(), epgUrl: meta.epgUrl || res.epgUrl || "" });
  return res;
}
// -> parse result { channels, groups, epgUrl }
export async function loadList(id) {
  if (parsed.has(id)) return parsed.get(id);
  const meta = getList(id);
  if (!meta) { const e = new Error("That playlist isn't saved on this device any more."); e.code = "notfound"; throw e; }
  const rec = await db.get("lists", id).catch(() => null);
  let text = rec && rec.text;
  if (!text && meta.url) { text = await fetchText(meta.url); await db.put("lists", id, { text }); }
  if (!text) { const e = new Error("The playlist text is missing. Open the file again."); e.code = "notfound"; throw e; }
  const res = parseM3U(text, meta.url || "");
  parsed.set(id, res);
  return res;
}

/* --------------------------------------------------------------- guide */

const guides = new Map(); // id -> { at, byChannel: Map(chId -> progs) }
const GUIDE_TTL = 6 * 3600000;
// Loads (and caches for 6 h) the XMLTV guide of a list, matched to its channels.
// -> { at, byChannel: Map(channelId -> [{ start, stop, title, desc, cat }]), matched, icons: Map }
export async function loadGuide(id, { force = false } = {}) {
  const meta = getList(id);
  if (!meta || !meta.epgUrl) return null;
  const now = Date.now();
  if (!force && guides.has(id) && now - guides.get(id).at < GUIDE_TTL) return guides.get(id);
  if (!force) {
    const saved = await db.get("epg", id).catch(() => null);
    if (saved && saved.url === meta.epgUrl && now - saved.at < GUIDE_TTL) {
      const g = { at: saved.at, byChannel: new Map(saved.rows), matched: saved.rows.length, icons: new Map(saved.icons || []) };
      guides.set(id, g);
      return g;
    }
  }
  const { channels } = await loadList(id);
  const text = await fetchText(meta.epgUrl, { timeout: 90000 });
  const epg = parseXMLTV(text, { from: now - 3 * 3600000, to: now + 24 * 3600000 });
  if (!epg.channels.size && !epg.programmes.size) throw new Error("That guide has no channels (is it an XMLTV file?).");
  const rows = [], icons = [];
  for (const ch of channels) {
    const eid = matchEpgChannel(ch, epg.channels);
    if (!eid) continue;
    const progs = epg.programmes.get(eid);
    if (progs && progs.length) rows.push([ch.id, progs]);
    const ic = epg.channels.get(eid).icon;
    if (ic && !ch.logo) icons.push([ch.id, ic]);
  }
  const g = { at: now, byChannel: new Map(rows), matched: rows.length, icons: new Map(icons) };
  guides.set(id, g);
  await db.put("epg", id, { url: meta.epgUrl, at: now, rows, icons }).catch(() => {});
  updateList(id, { epgMatched: rows.length, epgAt: now });
  return g;
}
export const cachedGuide = (id) => guides.get(id) || null;

// Is this text a channel playlist (vs. a single HLS stream)?
export { looksLikePlaylist };
