// Shared app state for FreeVideo pages: stores, profiles, the media server
// connection, cached source calls and helpers.
import { makeStore, uid, shareOrCopy, publishSummary, fmt } from "../core/core.js";
import { staleCached } from "./resilience.js";
import { makeState, scopedStore, MAIN_PROFILE } from "./state.js";
import { Jellyfin } from "./sources/jellyfin.js";
import { JF_SECRET_KEY, splitServerSecret, serverToken } from "./safe.js";
import * as archive from "./sources/archive.js";
import * as nasa from "./sources/nasa.js";
import * as commons from "./sources/commons.js";
import * as peertube from "./sources/peertube.js";
import * as loc from "./sources/loc.js";
import { kidsAllowed, kidsArchiveQuery, KIDS_PEERTUBE_CATEGORIES } from "./recs.js";
import { sourceAllowed } from "./allow.js";

export const store = makeStore("freevideo");

/* ------------------------------------------------------------- profiles */

// { id, name, color, kids, pin?, allowLocal? } — "main" uses the original keys.
const COLORS = ["#7a4dff", "#e0405e", "#0ea5e9", "#16a34a", "#f29d38", "#eab308", "#64748b"];
export const profiles = {
  list() { const l = store.get("profiles", null); return l && l.length ? l : [{ id: MAIN_PROFILE, name: "Me", color: COLORS[0], kids: false }]; },
  save(l) { store.set("profiles", l); },
  current() { const id = store.get("profile", MAIN_PROFILE); const l = profiles.list(); return l.find((p) => p.id === id) || l[0]; },
  add({ name, kids = false }) {
    const l = profiles.list();
    const p = { id: "u" + uid(), name: String(name || "Viewer").slice(0, 30), color: COLORS[l.length % COLORS.length], kids: !!kids };
    profiles.save([...l, p]);
    return p;
  },
  update(id, patch) { profiles.save(profiles.list().map((p) => (p.id === id ? { ...p, ...patch } : p))); if (id === profiles.current().id) bindProfile(); },
  remove(id) {
    if (id === MAIN_PROFILE) return;
    profiles.save(profiles.list().filter((p) => p.id !== id));
    try { Object.keys(localStorage).filter((k) => k.startsWith(`freevideo.p.${id}.`)).forEach((k) => localStorage.removeItem(k)); } catch {}
    if (store.get("profile", MAIN_PROFILE) === id) profiles.switchTo(MAIN_PROFILE);
  },
  // "fv:profile-leave" lets the app stop the player while the old profile is
  // still bound (so its progress is saved to the right profile).
  switchTo(id) { dispatchEvent(new CustomEvent("fv:profile-leave")); store.set("profile", id); bindProfile(); dispatchEvent(new CustomEvent("fv:profile", { detail: profiles.current() })); },
};
// A soft lock for leaving a Kids profile (not security: it keeps little hands out).
export const pinHash = (pin) => { let h = 5381; for (const c of String(pin)) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return "h" + (h >>> 0).toString(36); };

// S: the current profile's state. Mutated in place on profile switch so every
// module that imported it sees the new profile.
export const S = {};
function bindProfile() {
  Object.assign(S, makeState(scopedStore(store, profiles.current().id)));
  // Every saved position also refreshes the hub's Today summary (debounced).
  const save = S.resume.save, remove = S.resume.remove;
  S.resume.save = (...a) => { const r = save(...a); watchingSoon(); return r; };
  S.resume.remove = (...a) => { const r = remove(...a); watchingSoon(); return r; };
  watchingSoon();
}
// The hub's Today strip (core/intents.js publishSummary): the newest
// unfinished video of the current profile, as title + position. Text only.
let watchTimer = 0;
function watchingSoon() { clearTimeout(watchTimer); watchTimer = setTimeout(publishWatching, 4000); }
export function publishWatching() {
  try {
    const x = S.resume.list().find((e) => e && typeof e.title === "string" && e.title && typeof e.href === "string" && e.href.startsWith("#/") && e.pos > 0);
    publishSummary("video", x ? [{ title: x.title, sub: x.dur ? `${fmt.time(x.pos)} of ${fmt.time(x.dur)}` : fmt.time(x.pos) + " in", route: x.href }] : []);
  } catch {}
}
bindProfile();
export const prefs = S.prefs;
export const isKids = () => !!profiles.current().kids;
// Round 9: the sources this profile may use (profile.sources; all when unset).
export const sourceOK = (source) => sourceAllowed(profiles.current(), source);

export const deviceId = store.get("deviceId") || (() => { const id = "fv-" + uid() + uid(); store.set("deviceId", id); return id; })();

/* ----------------------------------------------------------- media server */

// The server address / user name live in the app's data ("freevideo.jf", in
// backups); the session token is kept apart under JF_SECRET_KEY, which
// backups leave out (see safe.js). Older versions kept the token in
// "freevideo.jf": it is moved on first use.
let jfClient = null;
const secretGet = () => { try { return JSON.parse(localStorage.getItem(JF_SECRET_KEY) || "null"); } catch { return null; } };
const secretSet = (v) => { try { if (v) localStorage.setItem(JF_SECRET_KEY, JSON.stringify(v)); else localStorage.removeItem(JF_SECRET_KEY); } catch {} };
export function jf() {
  let c = store.get("jf", null);
  if (c && c.token) { const { pub, secret } = splitServerSecret(c); secretSet(secret); store.set("jf", pub); c = pub; }
  const token = serverToken(c, secretGet());
  if (!c || !c.server || !token) { jfClient = null; return null; }
  if (!jfClient || jfClient.server !== c.server || jfClient.token !== token) jfClient = new Jellyfin({ server: c.server, token, userId: c.userId, deviceId });
  return jfClient;
}
export const jfInfo = () => { const c = store.get("jf", null); if (!c) return null; const { token, ...pub } = c; return pub; };
export function jfSave(info) { const { pub, secret } = splitServerSecret(info); secretSet(secret); store.set("jf", pub); jfClient = null; }
export async function jfDisconnect() {
  const c = jf();
  if (c) await c.logout();
  secretSet(null);
  store.remove("jf");
  jfClient = null;
  try { Object.keys(sessionStorage).filter((k) => k.startsWith("fc.cache.jf.")).forEach((k) => sessionStorage.removeItem(k)); } catch {}
}
// Kids profiles only see the server when the parent allowed it.
export const jfVisible = () => !!jf() && (!isKids() || !!profiles.current().allowServer) && sourceOK("jellyfin");

/* -------------------------------------------------------- cached calls */

const MIN = 60 * 1000;
// Search results are kept for this browser session. Round 8: the same search
// running twice at once (two shelves, a quick re-render) shares one request,
// and when a host fails or rate-limits us the last good result (up to a day
// old, this session) is shown instead of an error.
const inflight = new Map();
const session = () => { try { return typeof sessionStorage !== "undefined" ? sessionStorage : null; } catch { return null; } };
function cached(key, ttl, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = staleCached(session(), "fc.cache." + key, ttl, fn).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
const kidsFilter = (res) => (isKids() && res && res.items ? { ...res, items: res.items.filter((c) => kidsAllowed(c)) } : res);
export const archiveSearch = (opts) => {
  const o = isKids() ? { ...opts, extra: [opts.extra, kidsArchiveQuery()].filter(Boolean).join(" AND ") } : opts;
  return cached("fv.ia." + JSON.stringify(o), 30 * MIN, () => archive.search(o)).then(kidsFilter);
};
export const nasaSearch = (opts) => cached("fv.nasa." + JSON.stringify(opts), 30 * MIN, () => nasa.search(opts));
export const commonsSearch = (opts) => cached("fv.wc." + JSON.stringify(opts), 30 * MIN, () => commons.search(opts)).then(kidsFilter);
// Library of Congress films: Kids profiles only get the animation topic.
export const locSearch = (opts) => cached("fv.loc." + JSON.stringify(opts), 30 * MIN, () => loc.search(opts)).then((res) => (isKids() ? { ...res, items: res.items.filter((c) => kidsAllowed({ source: "loc", title: c.title, subjects: c.subjects })) } : res));
export const peertubeSearch = (opts) => {
  const o = isKids() ? { ...opts, categories: KIDS_PEERTUBE_CATEGORIES } : opts;
  return cached("fv.pt." + JSON.stringify(o), 20 * MIN, () => peertube.search(o)).then(kidsFilter);
};
// Curated Archive rows keep their hand-picked order.
export const archiveCurated = (row, rows = 24) => (row.ids
  ? archiveSearch({ ids: row.ids, rows: row.ids.length }).then((r) => ({ ...r, items: archive.orderByIds(r.items, row.ids) }))
  : archiveSearch({ extra: row.query, collection: row.collection, rows }));

const itemCache = new Map();
const once = (k, fn) => {
  if (!itemCache.has(k)) itemCache.set(k, fn().catch((e) => { itemCache.delete(k); throw e; }));
  return itemCache.get(k);
};
export const archiveItem = (id) => once("a:" + id, () => archive.getItem(id));
export const nasaItem = (id) => once("n:" + id, () => nasa.getItem(id));
export const commonsItem = (id) => once("c:" + id, () => commons.getItem(id));
export const peertubeItem = (id) => once("p:" + id, () => peertube.getItem(id));
export const locItem = (id) => once("l:" + id, () => loc.getItem(id));

/* ------------------------------------------------------------- helpers */

export const appURL = (hashPath) => location.origin + location.pathname + "#" + hashPath;
export const watchPath = (source, id, ep, t) => `/watch/${source}/${encodeURIComponent(id)}` + ((ep || t) ? "?" + [ep ? "ep=" + encodeURIComponent(ep) : "", t ? "t=" + Math.floor(t) : ""].filter(Boolean).join("&") : "");
export function shareItem(source, id, title, ep, t) {
  return shareOrCopy({ title: title + " — FreeVideo", text: title + (t ? ` (from ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")})` : ""), url: appURL(watchPath(source, id, ep, t)) });
}
export const watchHref = (source, id, ep, extra = "") => `#/watch/${source}/${encodeURIComponent(id)}` + (ep || extra ? "?" + [ep ? "ep=" + encodeURIComponent(ep) : "", extra].filter(Boolean).join("&") : "");
export const resumeKey = (source, id, ep) => `${source}:${id}` + (ep ? "#" + ep : "");

// The page that was open before the player (for its Close button), the
// current player, and the mini-player state.
export const nav = { lastPage: "/", player: null, router: null, mini: null };
