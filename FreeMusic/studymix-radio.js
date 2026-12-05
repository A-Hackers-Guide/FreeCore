// Study Mix backgrounds from the network, the pure parts (no DOM, no audio, no fetch of its own):
//   * "Lofi & ambient radio": live stations from Radio Browser (tags lofi, chillout, ambient, study, classical,
//     piano, sleep), sorted by votes, only stations the directory last saw working, https streams only.
//   * "Calm tracks from Audius": a few tracks from three searches.
// The fetching is passed in (`rb` from sources.js, `search` = audiusSearch), so node tests run on fixture JSON.
// Tested in FreeMusic/tests/studymix-radio.test.mjs.
import { cleanIf, isAdult } from "../core/clean.js";
import { mergeTracks } from "./extsources.js";

export const RADIO_TAGS = ["lofi", "chillout", "ambient", "study", "classical", "piano", "sleep"];
export const AUDIUS_QUERIES = ["lofi study", "ambient", "piano"];

/** Radio Browser search parameters for one tag: best voted first, working only, https only. */
export const radioQuery = (tag, limit = 25) => ({ tag, tagExact: "true", order: "votes", reverse: "true", hidebroken: "true", lastcheckok: "1", is_https: "true", limit });

const streamUrl = (s) => String((s && (s.url_resolved || s.url)) || "").trim();
export const isHttpsUrl = (u) => /^https:\/\/[^\s/]+/i.test(String(u || ""));
const isHls = (s, u) => s.hls === 1 || s.hls === true || s.hls === "1" || /\.m3u8(\?|#|$)/i.test(u);
const working = (s) => s.lastcheckok === 1 || s.lastcheckok === true || s.lastcheckok === "1";
const ADULT_NAME = /\b(?:adult|xxx|porn\w*|erotic\w*|nsfw|sex\w*|18\+)\b/i;
/** Explicit or adult-flagged station: a flag, an adult tag, or an adult word in the name. Hidden always, whatever Clean mode says. */
export const stationAdult = (s) => isAdult({ nsfw: s.nsfw, explicit: s.explicit, adult: s.adult, tags: s.tags, genre: s.genre }) || ADULT_NAME.test(String(s.name || ""));

/**
 * Raw Radio Browser rows (any number of lists) -> clean station list: working, https, not HLS, not adult,
 * no duplicates (same uuid, stream or name), most votes first, name through cleanIf.
 */
export function filterStations(rows, { max = 40 } = {}) {
  const seenId = new Set(), seenUrl = new Set(), seenName = new Set(), out = [];
  for (const s of (Array.isArray(rows) ? rows : []).flat()) {
    if (!s || typeof s !== "object") continue;
    const url = streamUrl(s), name = cleanIf(String(s.name || "").replace(/\s+/g, " ").trim());
    if (!name || !isHttpsUrl(url) || isHls(s, url) || !working(s) || stationAdult(s)) continue;
    const id = String(s.stationuuid || url), nk = name.toLowerCase();
    if (seenId.has(id) || seenUrl.has(url) || seenName.has(nk)) continue;
    seenId.add(id); seenUrl.add(url); seenName.add(nk);
    out.push({
      uuid: id, name, url, votes: +s.votes || 0, clicks: +s.clickcount || 0,
      tags: String(s.tags || "").split(",").map((t) => t.trim()).filter(Boolean).slice(0, 4), country: String(s.countrycode || s.country || ""),
      codec: String(s.codec || ""), bitrate: +s.bitrate || 0,
    });
  }
  out.sort((a, b) => b.votes - a.votes || b.clicks - a.clicks || a.name.localeCompare(b.name));
  return out.slice(0, max);
}

/**
 * Load the station list: one search per tag through `rb(path, params)`, failures of single tags tolerated,
 * everything merged, filtered and sorted. Throws only when every search failed.
 */
export async function loadStations(rb, { tags = RADIO_TAGS, perTag = 25, max = 40 } = {}) {
  const res = await Promise.allSettled(tags.map((t) => rb("stations/search", radioQuery(t, perTag))));
  const ok = res.filter((r) => r.status === "fulfilled").map((r) => r.value);
  if (!ok.length) throw (res[0] && res[0].reason) || new Error("No radio server reachable");
  return filterStations(ok, { max });
}

/**
 * Fallback order: the item after `currentId` in list order (wrapping round), skipping the ones that failed.
 * Unknown / null `currentId` starts from the top. null when nothing is left.
 */
export function nextAfter(list, currentId, failed = new Set(), idOf = (x) => x.uuid) {
  const n = list.length;
  if (!n) return null;
  const at = list.findIndex((x) => idOf(x) === currentId);
  for (let k = 1; k <= n; k++) {
    const x = list[(at + k + n) % n];
    if (!failed.has(idOf(x)) && idOf(x) !== currentId) return x;
    if (at < 0 && !failed.has(idOf(x))) return x;
  }
  return null;
}
/** Where to begin: the remembered station when it is still listed (and not failed), else the first working one. */
export function startStation(list, saved, failed = new Set()) {
  if (saved && saved.uuid) {
    const hit = list.find((s) => s.uuid === saved.uuid);
    if (hit && !failed.has(hit.uuid)) return hit;
    if (!hit && isHttpsUrl(saved.url) && !failed.has(saved.uuid)) return { uuid: saved.uuid, name: cleanIf(String(saved.name || "Station")), url: saved.url, votes: 0, clicks: 0, tags: [], country: "", codec: "", bitrate: 0 };
  }
  return list.find((s) => !failed.has(s.uuid)) || null;
}
/** What gets remembered about the chosen station. */
export const savedStation = (s) => ({ uuid: s.uuid, name: s.name, url: s.url });

/**
 * Audius: results of several searches -> a short queue. Tracks flagged explicit/adult are never queued (whatever Clean
 * mode says), titles are already through cleanIf (extsources). Takes the searches in turn so the queue mixes them.
 */
export function audiusQueue(lists, { n = 9 } = {}) {
  const ls = (Array.isArray(lists) ? lists : []).map((l) => (Array.isArray(l) ? l.filter((t) => t && t.src && !t.adult) : []));
  const mixed = [];
  for (let i = 0; mixed.length < ls.reduce((a, l) => a + l.length, 0); i++) for (const l of ls) if (i < l.length) mixed.push(l[i]);
  return mergeTracks(mixed).slice(0, n);
}
/** A queue item the audio engine plays. */
export const radioItem = (s) => ({ url: s.url, title: s.name, live: true, id: s.uuid });
export const audiusItem = (t) => ({ url: t.src, title: `${t.title} · ${t.artist}`, live: false, id: t.id });
