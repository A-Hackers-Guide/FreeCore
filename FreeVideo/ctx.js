// Shared app state for FreeVideo pages: stores, the Jellyfin connection, helpers.
import { makeStore, uid, cached, shareOrCopy } from "../core/core.js";
import { makeState } from "./state.js";
import { Jellyfin } from "./sources/jellyfin.js";
import * as archive from "./sources/archive.js";
import * as nasa from "./sources/nasa.js";

export const store = makeStore("freevideo");
export const S = makeState(store);
export const prefs = S.prefs;

export const deviceId = store.get("deviceId") || (() => { const id = "fv-" + uid() + uid(); store.set("deviceId", id); return id; })();

/* ----------------------------------------------------------- Jellyfin */

let jfClient = null;
export function jf() {
  const c = store.get("jf", null);
  if (!c || !c.server || !c.token) { jfClient = null; return null; }
  if (!jfClient || jfClient.server !== c.server || jfClient.token !== c.token) jfClient = new Jellyfin({ server: c.server, token: c.token, userId: c.userId, deviceId });
  return jfClient;
}
export const jfInfo = () => store.get("jf", null);
export function jfSave(info) { store.set("jf", info); jfClient = null; }
export async function jfDisconnect() {
  const c = jf();
  if (c) await c.logout();
  store.remove("jf");
  jfClient = null;
  try { Object.keys(sessionStorage).filter((k) => k.startsWith("fc.cache.jf.")).forEach((k) => sessionStorage.removeItem(k)); } catch {}
}

/* -------------------------------------------------------- cached calls */

const MIN = 60 * 1000;
export const archiveSearch = (opts) => cached("fv.ia." + JSON.stringify(opts), 30 * MIN, () => archive.search(opts));
export const nasaSearch = (opts) => cached("fv.nasa." + JSON.stringify(opts), 30 * MIN, () => nasa.search(opts));
const itemCache = new Map();
export function archiveItem(id) {
  if (!itemCache.has("a:" + id)) itemCache.set("a:" + id, archive.getItem(id).catch((e) => { itemCache.delete("a:" + id); throw e; }));
  return itemCache.get("a:" + id);
}
export function nasaItem(id) {
  if (!itemCache.has("n:" + id)) itemCache.set("n:" + id, nasa.getItem(id).catch((e) => { itemCache.delete("n:" + id); throw e; }));
  return itemCache.get("n:" + id);
}

/* ------------------------------------------------------------- helpers */

export const appURL = (hashPath) => location.origin + location.pathname + "#" + hashPath;
export function shareItem(source, id, title, ep) {
  const path = `/watch/${source}/${encodeURIComponent(id)}` + (ep ? "?ep=" + encodeURIComponent(ep) : "");
  return shareOrCopy({ title: title + " — FreeVideo", text: title, url: appURL(path) });
}
export const watchHref = (source, id, ep, extra = "") => `#/watch/${source}/${encodeURIComponent(id)}` + (ep || extra ? "?" + [ep ? "ep=" + encodeURIComponent(ep) : "", extra].filter(Boolean).join("&") : "");
export const resumeKey = (source, id, ep) => `${source}:${id}` + (ep ? "#" + ep : "");

// The page that was open before the player (for its Close button).
export const nav = { lastPage: "/", player: null, router: null };
