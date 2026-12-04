// FreeTools storage. Everything worth keeping (favourites, recent tools,
// per-tool history, saved timers/countdowns/zones, cached rates) lives in
// IndexedDB "freetools", which the suite backup includes. Small UI
// preferences (angle mode, last unit...) use localStorage "freetools.*".
import { openDB, makeStore } from "../core/core.js";

export const db = openDB("freetools", ["favs", "recent", "history", "saved"]);
export const prefs = makeStore("freetools");

const mem = { favs: [], recent: [] };
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f(); } catch {} });
export const onData = (f) => { subs.add(f); return () => subs.delete(f); };

export async function initData() {
  try {
    mem.favs = (await db.get("favs", "list")) || [];
    mem.recent = (await db.get("recent", "list")) || [];
  } catch { /* private mode / blocked: work in memory */ }
}

export const favs = () => mem.favs.slice();
export const isFav = (id) => mem.favs.includes(id);
export async function toggleFav(id) {
  mem.favs = isFav(id) ? mem.favs.filter((x) => x !== id) : [...mem.favs, id];
  emit();
  try { await db.put("favs", "list", mem.favs); } catch {}
  return isFav(id);
}
export async function moveFav(id, dir) {
  const i = mem.favs.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= mem.favs.length) return;
  [mem.favs[i], mem.favs[j]] = [mem.favs[j], mem.favs[i]];
  emit();
  try { await db.put("favs", "list", mem.favs); } catch {}
}

export const recent = () => mem.recent.slice();
export async function touchRecent(id) {
  mem.recent = [{ id, at: Date.now() }, ...mem.recent.filter((r) => r.id !== id)].slice(0, 12);
  try { await db.put("recent", "list", mem.recent); } catch {}
}
export async function clearRecent() { mem.recent = []; emit(); try { await db.put("recent", "list", []); } catch {} }

// Per-tool history (calculator results, generated passwords are NOT stored, etc.)
export const history = {
  async list(tool) { try { return (await db.get("history", tool)) || []; } catch { return []; } },
  async add(tool, entry, max = 50) {
    const list = await history.list(tool);
    const e = { at: Date.now(), ...entry };
    const next = [e, ...list.filter((x) => x.text !== e.text)].slice(0, max);
    try { await db.put("history", tool, next); } catch {}
    return next;
  },
  async clear(tool) { try { await db.del("history", tool); } catch {} },
};

// Saved items: one record per key ("timers", "countdowns", "zones", "rates"...).
export const saved = {
  async get(key, def) { try { const v = await db.get("saved", key); return v === undefined ? def : v; } catch { return def; } },
  async set(key, v) { try { await db.put("saved", key, v); } catch {} },
};
