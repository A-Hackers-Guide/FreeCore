// Smart playlists: lists that fill themselves from rules (most played,
// recently added, never played, liked, genre, year...). Rules are saved in
// localStorage; the songs are worked out fresh every time you open one.
import { h, icon, iconBtn, clear, menu, dialog, confirmDialog, toast, uid } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile, liked, history as hist, norm, plural } from "./store.js";
import { libraryTracks, playlists, exportPlaylist } from "./library.js";
import { playCounts } from "./stats.js";
import { trackList, emptyState, skeletonRows, btn, totalTime, go } from "./ui.js";

export const RULES = [
  ["most", "Most played"],
  ["recentPlayed", "Recently played"],
  ["recentAdded", "Recently added to your library"],
  ["never", "Never played"],
  ["liked", "Liked songs"],
  ["genre", "Genre contains…"],
  ["artist", "Artist contains…"],
  ["year", "Year between…"],
  ["long", "Longer than (minutes)…"],
];
const BUILTIN = [
  { id: "most", name: "Most played", rule: "most", pool: "all", limit: 50, icon: "star" },
  { id: "recent", name: "Recently played", rule: "recentPlayed", pool: "all", limit: 50, icon: "history" },
  { id: "added", name: "Recently added", rule: "recentAdded", value: 30, pool: "library", limit: 100, icon: "add" },
  { id: "never", name: "Never played", rule: "never", pool: "library", limit: 100, icon: "music" },
];
export const smartLists = () => [...BUILTIN.map((b) => ({ ...b, builtin: true })), ...store.get("smart", [])];
export const smartGet = (id) => smartLists().find((s) => s.id === id);

// Songs for a rule set. Radio stations are never part of smart playlists.
export async function evaluate(def) {
  const lib = await libraryTracks();
  const counts = await playCounts();
  let pool = lib;
  if (def.pool === "all") {
    const m = new Map(lib.map((t) => [t.id, t]));
    for (const t of liked.all()) if (!m.has(t.id)) m.set(t.id, t);
    for (const [id, c] of counts) if (!m.has(id)) m.set(id, c.t);
    pool = [...m.values()];
  }
  pool = pool.filter((t) => t.kind !== "radio" && t.kind !== "url");
  const n = (t) => (counts.get(t.id) || { n: 0 }).n;
  const v = String(def.value || "").trim();
  let out;
  switch (def.rule) {
    case "most": out = pool.filter((t) => n(t) > 0).sort((a, b) => n(b) - n(a) || (counts.get(b.id).last - counts.get(a.id).last)); break;
    case "recentPlayed": {
      const seen = new Set(), list = [];
      for (const x of hist.tracks()) if (!seen.has(x.id) && x.kind !== "radio") { seen.add(x.id); list.push(x); }
      const ids = new Set(pool.map((t) => t.id));
      out = def.pool === "all" ? list : list.filter((t) => ids.has(t.id));
      break;
    }
    case "recentAdded": { const since = Date.now() - (+v || 30) * 86400e3; out = pool.filter((t) => (t.added || 0) >= since).sort((a, b) => b.added - a.added); break; }
    case "never": out = pool.filter((t) => n(t) === 0); break;
    case "liked": { const ids = new Set(liked.all().map((t) => t.id)); out = pool.filter((t) => ids.has(t.id)); break; }
    case "genre": out = pool.filter((t) => v && norm(t.genre).includes(norm(v))); break;
    case "artist": out = pool.filter((t) => v && norm(t.artist).includes(norm(v))); break;
    case "year": {
      const [a, b] = v.split(/[-–to ]+/).map((x) => parseInt(x, 10));
      out = pool.filter((t) => { const y = parseInt(t.year, 10); return y && y >= (a || 0) && y <= (b || a || 9999); });
      break;
    }
    case "long": out = pool.filter((t) => (t.duration || 0) >= (+v || 6) * 60); break;
    default: out = [];
  }
  return out.slice(0, def.limit || 100);
}

export async function editSmart(def) {
  const isNew = !def;
  def = def ? { ...def } : { id: "s" + uid(), name: "", rule: "most", pool: "all", limit: 50, value: "" };
  const name = h("input.input", { value: def.name, placeholder: "My smart playlist", "aria-label": "Name" });
  const rule = h("select.input", { "aria-label": "Rule" }, RULES.map(([k, l]) => h("option", { value: k, selected: def.rule === k }, l)));
  const value = h("input.input", { value: def.value || "", "aria-label": "Value" });
  const valueRow = h("label.field", h("span", "Value"), value);
  const pool = h("select.input", { "aria-label": "Songs from" }, [["all", "Everything you've played or liked"], ["library", "Only your library"]].map(([k, l]) => h("option", { value: k, selected: def.pool === k }, l)));
  const limit = h("select.input", { "aria-label": "Limit" }, [25, 50, 100, 250, 500].map((x) => h("option", { value: x, selected: +def.limit === x }, `Up to ${x} songs`)));
  const hint = { genre: "e.g. jazz", artist: "e.g. Beatles", year: "e.g. 1980-1989", recentAdded: "days, e.g. 30", long: "minutes, e.g. 8" };
  const sync = () => { valueRow.hidden = !hint[rule.value]; value.placeholder = hint[rule.value] || ""; };
  rule.addEventListener("change", sync); sync();
  const body = h("div.stack", h("label.field", h("span", "Name"), name), h("label.field", h("span", "Rule"), rule), valueRow,
    h("label.field", h("span", "Songs from"), pool), h("label.field", h("span", "Size"), limit));
  const ok = await dialog({ title: isNew ? "New smart playlist" : "Edit smart playlist", body, actions: [{ label: "Cancel", value: false }, { label: "Save", primary: true, value: true }] });
  if (!ok) return null;
  const out = { ...def, name: name.value.trim() || RULES.find(([k]) => k === rule.value)[1], rule: rule.value, value: value.value.trim(), pool: pool.value, limit: +limit.value };
  store.update("smart", [], (l) => [out, ...l.filter((x) => x.id !== out.id)]);
  emit("smart");
  return out;
}

export function smartPage({ id }) {
  const page = h("div.page");
  const render = async () => {
    const def = smartGet(id);
    if (!def) { clear(page).append(emptyState("playlist", "Smart playlist not found", "", h("a.btn", { href: "#/playlists" }, "All playlists"))); return; }
    const tracks = await evaluate(def);
    const more = iconBtn("more", "Smart playlist options", (e) => menu(e, [
      { label: "Save as a regular playlist", icon: "playlistAdd", onclick: async () => { if (!tracks.length) return; const p = await playlists.create(def.name, tracks); toast(`Saved "${p.name}".`, { action: "Open", onAction: () => go("#/playlist/" + p.id) }); } },
      { label: "Add to queue", icon: "queue", onclick: () => tracks.length && P.addToQueue(tracks) },
      { label: "Export as M3U", icon: "download", onclick: () => exportPlaylist(def.name, tracks, "m3u") },
      { label: "Export as PLS", icon: "download", onclick: () => exportPlaylist(def.name, tracks, "pls") },
      def.builtin ? null : "-",
      def.builtin ? null : { label: "Edit rules", icon: "edit", onclick: () => editSmart(def) },
      def.builtin ? null : { label: "Delete", icon: "delete", danger: true, onclick: async () => {
        if (await confirmDialog(`Delete "${def.name}"?`, "Only the rules are deleted, not the songs.", "Delete", true)) { store.update("smart", [], (l) => l.filter((x) => x.id !== def.id)); emit("smart"); go("#/playlists"); }
      } },
    ]));
    const rule = RULES.find(([k]) => k === def.rule);
    clear(page).append(
      h("a.back-link", { href: "#/playlists" }, h("span", { html: icon("back"), style: "display:contents" }), "Playlists"),
      h("div.hero",
        smartArt(def, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Smart playlist"),
          h("h1", def.name),
          h("p.muted", [rule ? rule[1].replace("…", def.value ? ": " + def.value : "") : "", plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).join(" · ")),
          h("div.row.wrap.actions",
            btn("play", "Play", () => tracks.length && P.setQueue(tracks, 0, { shuffle: false }), "primary"),
            btn("shuffle", "Shuffle", () => tracks.length && P.setQueue(tracks, 0, { shuffle: true })),
            more))),
      tracks.length ? trackList(tracks) : emptyState("playlist", "No songs match yet", def.rule === "most" || def.rule === "recentPlayed" ? "Listen to some music and this fills up by itself." : "Add music to your library or change the rules."));
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "smart", render);
  return page;
}

export function smartArt(def, cls = "art") {
  return h("div." + cls + ".artbox.smart-art", { "aria-hidden": "true", html: icon(def.icon || "tune") });
}
