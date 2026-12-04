// Things this device agreed to, kept where backups don't reach: the
// "freemusic-files" database, which backups leave out and "clear app data"
// removes. A restored backup can bring podcast subscriptions with automatic
// downloads, or a scrobbling token, but it can't bring this device's consent
// to them: that comes from using them here (opening the Podcasts page,
// connecting the account in Settings).
//   await acks.ready; acks.has("lb", hash); acks.set("pod", [keys]);
// acks.legacy is true for the first run of this version on a device that used
// FreeMusic before (its settings predate the acks and count as agreed).
import { filesDb } from "./store.js";

const KEY = "device-acks"; // in the "studio" store, next to the one studio project
let map = {};
// Did this device have FreeMusic's local-only database before this run?
const hadFiles = (async () => {
  try { return typeof indexedDB.databases === "function" && (await indexedDB.databases()).some((d) => d.name === "freemusic-files"); } catch { return false; }
})();
const save = () => filesDb.put("studio", KEY, map).catch(() => {});
export const acks = {
  legacy: false,
  ready: hadFiles.then((had) => filesDb.get("studio", KEY).catch(() => null).then((v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) map = v;
    if (!map.v) { acks.legacy = had; map = { ...map, v: 1 }; return save(); }
  })).catch(() => {}),
  // Is `value` one of the values agreed to under `group`?
  has(group, value) { const l = map[group]; return Array.isArray(l) && l.includes(value); },
  list(group) { return Array.isArray(map[group]) ? map[group].slice() : []; },
  // Replaces the agreed values of `group` (at most 1000).
  async set(group, values) {
    await acks.ready;
    map = { ...map, [group]: [...new Set(values)].slice(0, 1000) };
    await save();
  },
  async add(group, value) { await acks.ready; if (!acks.has(group, value)) await acks.set(group, [...acks.list(group), value]); },
};
