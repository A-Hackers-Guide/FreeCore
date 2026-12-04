// Pure helpers for round-3 features: picture presets, remappable player keys,
// smart collections, collections import/export, and watch-together sync.
// No DOM; unit-tested in node (tests/v3.test.mjs).

/* -------------------------------------------------------- picture presets */

// "Video equalizer" presets over the player's picture adjustments.
export const EQ_PRESETS = [
  { id: "normal", label: "Normal", adj: { brightness: 1, contrast: 1, saturate: 1, hue: 0, warmth: 0 } },
  { id: "vivid", label: "Vivid", adj: { brightness: 1.03, contrast: 1.15, saturate: 1.4, hue: 0, warmth: 0 } },
  { id: "cinema", label: "Cinema", adj: { brightness: 0.95, contrast: 1.12, saturate: 0.9, hue: 0, warmth: 0.12 } },
  { id: "night", label: "Night", adj: { brightness: 0.8, contrast: 0.95, saturate: 0.85, hue: 0, warmth: 0.35 } },
  { id: "bw", label: "Black & white boost", adj: { brightness: 1, contrast: 1.25, saturate: 0, hue: 0, warmth: 0 } },
];
export function presetOf(adj = {}) {
  const near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.011;
  const p = EQ_PRESETS.find((x) => Object.entries(x.adj).every(([k, v]) => near(adj[k] ?? (k === "hue" || k === "warmth" ? 0 : 1), v)));
  return p ? p.id : "custom";
}

/* ------------------------------------------------------------ player keys */

// Combo strings use core shortcut()'s format: "ctrl+", "alt+", "shift+" (only
// for named keys) + key in lower case. Space is " ".
export function comboFromEvent(e) {
  const key = String(e.key || "");
  if (!key || ["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape"].includes(key)) return "";
  return (e.ctrlKey || e.metaKey ? "ctrl+" : "") + (e.altKey ? "alt+" : "") + (e.shiftKey && key.length > 1 ? "shift+" : "") + key.toLowerCase();
}
export function prettyCombo(c) {
  if (c === " ") return "Space";
  const cap = (p) => p[0].toUpperCase() + p.slice(1);
  return (c.match(/\+$|[^+]+/g) || [c]).map((p) => p === " " ? "Space" : p.length === 1 ? p.toUpperCase() : /^arrow./.test(p) ? "Arrow " + cap(p.slice(5)) : cap(p)).join(" + ");
}
// Keys the app uses for other things and that can't be given to player actions.
export const RESERVED_KEYS = new Set(["?", "/", "escape", "tab", "enter", "ctrl+k"]);

// defaults: { actionId: combo }, overrides: { actionId: combo | "" (unbound) }
export function mergeKeymap(defaults = {}, overrides = {}) {
  const out = { ...defaults };
  for (const [id, c] of Object.entries(overrides || {})) if (id in defaults && typeof c === "string" && !RESERVED_KEYS.has(c)) out[id] = c;
  return out;
}
// Combos bound to more than one action: { combo: [ids] }
export function keyConflicts(map = {}) {
  const by = {};
  for (const [id, c] of Object.entries(map)) if (c) (by[c] = by[c] || []).push(id);
  return Object.fromEntries(Object.entries(by).filter(([, ids]) => ids.length > 1));
}
// Binding `combo` to `id`: whoever had it loses it (returns the new overrides).
export function rebind(defaults, overrides, id, combo) {
  const cur = mergeKeymap(defaults, overrides);
  const next = { ...overrides, [id]: combo };
  for (const [other, c] of Object.entries(cur)) if (other !== id && c && c === combo) next[other] = "";
  // Drop overrides that equal the default.
  for (const k of Object.keys(next)) if (next[k] === defaults[k]) delete next[k];
  return next;
}

/* ------------------------------------------------------- smart collections */

export const SHORT_FILM_SEC = 20 * 60;
// items: [{ key, source, id, title, poster, sub, year?, dur?, pos?, at?, finished? }]
// (merged from your videos, Watch later, collections, history and resume data).
// -> [{ id, title, desc, items }] (only non-empty ones; decades newest first).
export function smartCollections(items = []) {
  const uniq = new Map();
  for (const it of items) if (it && it.key && !uniq.has(it.key)) uniq.set(it.key, it);
  const all = [...uniq.values()];
  const inProg = all.filter((x) => !x.finished && x.pos > 0 && x.dur > 0 && x.pos < x.dur).sort((a, b) => (b.at || 0) - (a.at || 0));
  const unwatched = all.filter((x) => !x.finished && !(x.pos > 0));
  const short = all.filter((x) => x.dur > 0 && x.dur < SHORT_FILM_SEC);
  const out = [
    { id: "in-progress", title: "In progress", desc: "Started but not finished", items: inProg },
    { id: "unwatched", title: "Unwatched", desc: "Saved or added, not started yet", items: unwatched },
    { id: "short", title: "Short films", desc: "Under 20 minutes", items: short },
  ];
  const decades = new Map();
  for (const x of all) {
    const y = parseInt(String(x.year || "").slice(0, 4), 10);
    if (!(y >= 1880 && y <= 2100)) continue;
    const d = Math.floor(y / 10) * 10;
    if (!decades.has(d)) decades.set(d, []);
    decades.get(d).push(x);
  }
  for (const d of [...decades.keys()].sort((a, b) => b - a)) out.push({ id: "decade-" + d, title: d + "s", desc: "From the " + d + "s", items: decades.get(d) });
  return out.filter((c) => c.items.length);
}

/* ------------------------------------------------ collections import/export */

const ITEM_KEYS = ["source", "id", "ep", "title", "poster", "sub"];
const SOURCES_OK = new Set(["archive", "nasa", "commons", "peertube", "local", "jellyfin", "loc", "stream"]);
export function exportCollections(playlists = [], now = Date.now()) {
  return { app: "FreeVideo", kind: "collections", version: 1, exported: new Date(now).toISOString(),
    collections: playlists.map((p) => ({ id: p.id, name: p.name, items: (p.items || []).map((it) => Object.fromEntries(ITEM_KEYS.map((k) => [k, it[k] || ""]))) })) };
}
// -> { collections: [{ id, name, items }], errors: [text], skipped: n }
export function parseCollectionsImport(data) {
  const errors = [];
  let list = data;
  if (typeof data === "string") { try { list = JSON.parse(data); } catch { return { collections: [], errors: ["That file isn't valid JSON."], skipped: 0 }; } }
  if (list && !Array.isArray(list)) list = list.collections || list.playlists;
  if (!Array.isArray(list)) return { collections: [], errors: ["No collections found in that file."], skipped: 0 };
  let skipped = 0;
  const out = [];
  for (const c of list.slice(0, 500)) {
    if (!c || typeof c !== "object") { skipped++; continue; }
    const name = String(c.name || "").trim().slice(0, 80) || "Imported collection";
    const items = (Array.isArray(c.items) ? c.items : []).filter((it) => {
      const ok = it && SOURCES_OK.has(it.source) && it.id != null && String(it.id).length < 2000;
      if (!ok) skipped++;
      return ok;
    }).slice(0, 2000).map((it) => ({ source: it.source, id: String(it.id), ep: String(it.ep || ""), title: String(it.title || "Untitled").slice(0, 200), poster: /^https:\/\//.test(it.poster || "") ? String(it.poster) : "", sub: String(it.sub || "").slice(0, 200) }));
    out.push({ id: typeof c.id === "string" ? c.id.slice(0, 40) : "", name, items });
  }
  if (!out.length) errors.push("No collections found in that file.");
  return { collections: out, errors, skipped };
}
// Merge imported collections: same id -> items appended (deduped); same name
// (different id) -> merged too; otherwise added. Returns the new list.
export function mergeCollections(existing = [], incoming = [], { now = Date.now(), newId = () => "pl" + Math.random().toString(36).slice(2, 10) } = {}) {
  const key = (it) => `${it.source}:${it.id}${it.ep ? "#" + it.ep : ""}`;
  const list = existing.map((p) => ({ ...p, items: [...p.items] }));
  let added = 0, merged = 0;
  for (const c of incoming) {
    const target = list.find((p) => (c.id && p.id === c.id) || p.name.toLowerCase() === c.name.toLowerCase());
    if (target) {
      const have = new Set(target.items.map(key));
      for (const it of c.items) if (!have.has(key(it))) { target.items.push(it); have.add(key(it)); }
      target.updated = now; merged++;
    } else {
      list.push({ id: c.id && !list.some((p) => p.id === c.id) ? c.id : newId(), name: c.name, items: c.items, at: now, updated: now }); added++;
    }
  }
  return { list, added, merged };
}

/* ------------------------------------------------------ watch together sync */

// Where the other side's video should be now. st: { playing, t, rate, at } (at = sender's clock, ms)
export function expectedPos(st, now = Date.now(), skew = 0) {
  if (!st) return 0;
  const dt = st.playing ? Math.max(0, (now - (st.at + skew)) / 1000) * (st.rate || 1) : 0;
  return st.t + dt;
}
// What to do locally to match a remote state. local: { playing, t, rate }
// -> { seek: number | null, play: bool | null, rate: number | null }
export function syncDecision(local, remote, now = Date.now(), { tolerance = 1.2, skew = 0 } = {}) {
  const want = expectedPos(remote, now, skew);
  const out = { seek: null, play: null, rate: null };
  if (Math.abs((local.t || 0) - want) > tolerance) out.seek = Math.max(0, want);
  if (!!local.playing !== !!remote.playing) out.play = !!remote.playing;
  if (remote.rate && Math.abs((local.rate || 1) - remote.rate) > 0.01) out.rate = remote.rate;
  return out;
}
// Clock offset from a ping/pong: we sent at t0, they answered with their clock tr, we got it at t1.
export const clockSkew = (t0, tr, t1) => tr - (t0 + t1) / 2;

// A "synced start" link: everyone who opens it joins at the same position,
// computed from a shared wall-clock start time (clocks are usually NTP-synced).
export function syncedStartPos(startEpochMs, now = Date.now(), rate = 1) {
  return Math.max(0, ((now - startEpochMs) / 1000) * rate);
}

// Copy/paste signalling codes for the manual WebRTC session: "FV1." + base64url(text).
export function b64urlEncode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return (typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const b = String(str).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(str).length + 3) % 4);
  const bin = typeof atob === "function" ? atob(b) : Buffer.from(b, "base64").toString("binary");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const SIGNAL_PREFIX = "FV1.";
export const SIGNAL_PREFIX_Z = "FV1Z.";
// Strips the SDP down to what a data-channel connection needs (smaller codes).
export function slimSDP(sdp = "") {
  return String(sdp).split(/\r?\n/).filter((l) => l && !/^a=(extmap|rtcp-fb|ssrc|msid)/.test(l)).join("\r\n") + "\r\n";
}
export function packSignal(obj) {
  return SIGNAL_PREFIX + b64urlEncode(new TextEncoder().encode(JSON.stringify(obj)));
}
export function unpackSignal(code) {
  const c = String(code || "").trim().replace(/\s+/g, "");
  if (!c.startsWith(SIGNAL_PREFIX)) throw new Error("That isn't a FreeVideo watch-together code.");
  const obj = JSON.parse(new TextDecoder().decode(b64urlDecode(c.slice(SIGNAL_PREFIX.length))));
  if (!obj || !obj.sdp || !/^(offer|answer)$/.test(obj.type)) throw new Error("That code is damaged or incomplete.");
  return obj;
}
