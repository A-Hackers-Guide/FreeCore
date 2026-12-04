// FreeTools storage. Everything worth keeping (favourites, recent tools,
// per-tool history, saved timers/countdowns/zones, cached rates) lives in
// IndexedDB "freetools", which the suite backup includes. Small UI
// preferences (angle mode, last unit...) use localStorage "freetools.*".
import { openDB, makeStore } from "../core/core.js";
import { rankUses } from "./lib/home.js";

export const db = openDB("freetools", ["favs", "recent", "history", "saved"]);
export const prefs = makeStore("freetools");

const mem = { favs: [], recent: [], pins: [], uses: {} };
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f(); } catch {} });
export const onData = (f) => { subs.add(f); return () => subs.delete(f); };

export async function initData() {
  try {
    mem.favs = (await db.get("favs", "list")) || [];
    mem.recent = (await db.get("recent", "list")) || [];
    mem.pins = (await db.get("favs", "pins")) || [];
    const u = await db.get("recent", "uses");
    mem.uses = u && typeof u === "object" && !Array.isArray(u) ? u : {};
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

// Tools pinned to the top of the home page (kept in the favs store, key "pins").
export const pins = () => mem.pins.slice();
export const isPinned = (id) => mem.pins.includes(id);
export async function togglePin(id) {
  mem.pins = isPinned(id) ? mem.pins.filter((x) => x !== id) : [...mem.pins, id];
  emit();
  try { await db.put("favs", "pins", mem.pins); } catch {}
  return isPinned(id);
}
export async function movePin(id, dir) {
  const i = mem.pins.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= mem.pins.length) return;
  [mem.pins[i], mem.pins[j]] = [mem.pins[j], mem.pins[i]];
  emit();
  try { await db.put("favs", "pins", mem.pins); } catch {}
}

// Recent inputs per tool (snapshots of form fields), key "inputs:<tool>" in the history store.
export const inputHistory = {
  async list(tool) { try { return (await db.get("history", "inputs:" + tool)) || []; } catch { return []; } },
  async add(tool, state, max = 10) {
    const list = await inputHistory.list(tool), key = JSON.stringify(state);
    const next = [{ at: Date.now(), state }, ...list.filter((x) => JSON.stringify(x.state) !== key)].slice(0, max);
    try { await db.put("history", "inputs:" + tool, next); } catch {}
  },
  async clear(tool) { try { await db.del("history", "inputs:" + tool); } catch {} },
};

export const recent = () => mem.recent.slice();
export async function touchRecent(id) {
  const now = Date.now();
  mem.recent = [{ id, at: now }, ...mem.recent.filter((r) => r.id !== id)].slice(0, 12);
  // How often each tool is opened, on this device only: [opens, last opened]. Kept to the 150 most recent tools.
  const u = mem.uses[id];
  mem.uses[id] = [Math.min(1e6, (Array.isArray(u) ? Number(u[0]) || 0 : 0) + 1), now];
  const ids = Object.keys(mem.uses);
  if (ids.length > 150) for (const k of ids.sort((a, b) => mem.uses[a][1] - mem.uses[b][1]).slice(0, ids.length - 150)) delete mem.uses[k];
  try { await db.put("recent", "list", mem.recent); await db.put("recent", "uses", mem.uses); } catch {}
}
export async function clearRecent() { mem.recent = []; mem.uses = {}; emit(); try { await db.put("recent", "list", []); await db.put("recent", "uses", {}); } catch {} }
// Most used tools on this device: opens, fading by half every 30 days unused. Only tools opened at least twice.
export function mostUsed(n = 8, now = Date.now()) { return rankUses(mem.uses, n, now); }
export const useCount = (id) => (Array.isArray(mem.uses[id]) ? mem.uses[id][0] : 0);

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
