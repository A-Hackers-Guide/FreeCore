// Smart playlists: lists that fill themselves from rules. The rule editor
// builds nested "all of / any of" groups over title, artist, album artist,
// genre, year, length, play count, last played, date added, rating, tempo,
// liked and source (see rules.js). Older one-rule playlists still work and are
// converted when you edit them. Rules are saved in localStorage; the songs are
// worked out fresh every time you open one.
import { h, icon, iconBtn, clear, menu, dialog, confirmDialog, toast, uid } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile, liked, plural } from "./store.js";
import { libraryTracks, playlists, exportPlaylist } from "./library.js";
import { playCounts } from "./stats.js";
import { rating } from "./ratings.js";
import { skipMap } from "./skips.js";
import { trackList, emptyState, skeletonRows, btn, totalTime, go } from "./ui.js";
import { FIELDS, CMPS, SORTS, applyRules, fromLegacy, describe, forgottenFavourites } from "./rules.js";

export const RULES = [
  ["most", "Most played"], ["recentPlayed", "Recently played"], ["recentAdded", "Recently added to your library"], ["never", "Never played"],
  ["liked", "Liked songs"], ["genre", "Genre contains…"], ["artist", "Artist contains…"], ["year", "Year between…"], ["long", "Longer than (minutes)…"],
];
const BUILTIN = [
  { id: "most", name: "Most played", rule: "most", pool: "all", limit: 50, icon: "star" },
  { id: "recent", name: "Recently played", rule: "recentPlayed", pool: "all", limit: 50, icon: "history" },
  { id: "added", name: "Recently added", rule: "recentAdded", value: 30, pool: "library", limit: 100, icon: "add" },
  { id: "never", name: "Never played", rule: "never", pool: "library", limit: 100, icon: "music" },
  { id: "toprated", name: "Top rated", match: { op: "and", rules: [{ field: "rating", cmp: "gte", value: "4" }] }, sort: "rating", pool: "all", limit: 100, icon: "star" },
  { id: "skipped", name: "Often skipped", match: { op: "and", rules: [{ field: "skips", cmp: "gte", value: "2" }] }, sort: "skips", pool: "all", limit: 100, icon: "next", about: "Songs you skipped early at least twice. Good candidates to remove or to give another chance." },
  { id: "forgotten", name: "Forgotten favourites", special: "forgotten", pool: "all", limit: 50, icon: "heart", about: "Songs you liked, rated highly or played a lot, but not in the last two months." },
];
export const smartLists = () => [...BUILTIN.map((b) => ({ ...b, builtin: true })), ...store.get("smart", [])];
export const smartGet = (id) => smartLists().find((s) => s.id === id);

// The lookups rules need: play counts, last played, ratings, likes.
export async function ruleContext() {
  const counts = await playCounts();
  const likedIds = new Set(liked.all().map((t) => t.id));
  const sk = skipMap();
  return { counts, ctx: { plays: (id) => (counts.get(id) || { n: 0 }).n, last: (id) => (counts.get(id) || {}).last || 0, rating, liked: (id) => likedIds.has(id), skips: (id) => (sk[id] || {}).n || 0, now: Date.now() } };
}
// Songs for a smart playlist. Radio stations are never part of smart playlists.
export async function evaluate(def) {
  const lib = await libraryTracks();
  const { counts, ctx } = await ruleContext();
  let pool = lib;
  if (def.pool === "all") {
    const m = new Map(lib.map((t) => [t.id, t]));
    for (const t of liked.all()) if (!m.has(t.id)) m.set(t.id, t);
    for (const [id, c] of counts) if (!m.has(id)) m.set(id, c.t);
    for (const [id, s] of Object.entries(skipMap())) if (!m.has(id) && s && s.t) m.set(id, s.t);
    pool = [...m.values()];
  }
  pool = pool.filter((t) => t && t.kind !== "radio" && t.kind !== "url");
  if (def.special === "forgotten") return forgottenFavourites(pool, ctx, { limit: def.limit || 50 });
  return applyRules(fromLegacy(def), pool, ctx);
}

/* ---------------------------------------------------------- rule editor */
const blankRule = () => ({ field: "genre", cmp: "has", value: "" });
function groupEditor(group, depth, onRemove) {
  const box = h("div.rule-group" + (depth ? ".nested" : ""));
  const draw = () => {
    const op = h("select.input.sm", { "aria-label": "Match", onchange: () => { group.op = op.value; } },
      h("option", { value: "and", selected: group.op !== "or" }, "all of these"), h("option", { value: "or", selected: group.op === "or" }, "any of these"));
    clear(box).append(
      h("div.row.wrap.rule-head", h("span", depth ? "Match" : "Songs that match"), op,
        depth ? iconBtn("delete", "Remove this group", () => onRemove && onRemove()) : null),
      ...group.rules.map((r, i) => (r.rules ? groupEditor(r, depth + 1, () => { group.rules.splice(i, 1); draw(); }) : ruleRow(r, () => { group.rules.splice(i, 1); draw(); }))),
      h("div.row.wrap",
        btn("add", "Condition", () => { group.rules.push(blankRule()); draw(); }, "ghost sm"),
        depth < 3 ? btn("add", "Group", () => { group.rules.push({ op: group.op === "or" ? "and" : "or", rules: [blankRule()] }); draw(); }, "ghost sm") : null));
  };
  draw();
  return box;
}
function ruleRow(r, onRemove) {
  const row = h("div.rule-row");
  const draw = () => {
    const f = FIELDS[r.field] || FIELDS.genre;
    const field = h("select.input.sm", { "aria-label": "Field", onchange: () => { r.field = field.value; const nf = FIELDS[r.field]; r.cmp = CMPS[nf.type][0][0]; r.value = nf.type === "enum" ? nf.options[0][0] : ""; draw(); } },
      Object.entries(FIELDS).map(([k, x]) => h("option", { value: k, selected: k === r.field }, x.label)));
    const cmp = h("select.input.sm", { "aria-label": "Comparison", onchange: () => { r.cmp = cmp.value; draw(); } }, CMPS[f.type].map(([k, l]) => h("option", { value: k, selected: k === r.cmp }, l)));
    let val = null;
    if (f.type === "enum") val = h("select.input.sm", { "aria-label": "Value", onchange: () => { r.value = val.value; } }, f.options.map(([k, l]) => h("option", { value: k, selected: k === r.value }, l)));
    else if (f.type !== "bool" && r.cmp !== "empty" && r.cmp !== "never") {
      const ph = r.cmp === "between" ? (r.field === "year" ? "1980-1989" : "3-5") : f.type === "days" ? "days" : f.type === "num" ? "number" : "text";
      val = h("input.input.sm", { value: r.value || "", placeholder: ph, "aria-label": "Value", inputmode: f.type === "text" ? "text" : "numeric", oninput: () => { r.value = val.value; } });
    }
    clear(row).append(field, cmp, val || h("span"), iconBtn("close", "Remove condition", () => onRemove()));
  };
  draw();
  return row;
}

export async function editSmart(def) {
  const isNew = !def;
  def = def ? JSON.parse(JSON.stringify(fromLegacy(def))) : { id: "s" + uid(), name: "", match: { op: "and", rules: [blankRule()] }, sort: "none", pool: "all", limit: 50 };
  delete def.rule; delete def.value;
  if (!def.match.rules.length) def.match.rules.push(blankRule());
  const name = h("input.input", { value: def.name, placeholder: "My smart playlist", "aria-label": "Name" });
  const pool = h("select.input", { "aria-label": "Songs from" }, [["all", "Everything you've played or liked"], ["library", "Only your library"]].map(([k, l]) => h("option", { value: k, selected: def.pool === k }, l)));
  const sort = h("select.input", { "aria-label": "Order" }, SORTS.map(([k, l]) => h("option", { value: k, selected: (def.sort || "none") === k }, l)));
  const limit = h("select.input", { "aria-label": "Limit" }, [25, 50, 100, 250, 500, 1000].map((x) => h("option", { value: x, selected: +def.limit === x }, `Up to ${x} songs`)));
  const preview = h("p.muted.small", "");
  const count = async () => { const n = (await evaluate({ ...def, limit: 1000 })).length; preview.textContent = `${n >= 1000 ? "1000+" : n} song${n === 1 ? "" : "s"} match right now.`; };
  const body = h("div.stack.smart-editor",
    h("label.field", h("span", "Name"), name),
    groupEditor(def.match, 0),
    h("div.row.wrap", h("label.field.grow", h("span", "Songs from"), pool), h("label.field.grow", h("span", "Order"), sort), h("label.field.grow", h("span", "Size"), limit)),
    h("div.row", btn("search", "How many match?", () => { def.pool = pool.value; count(); }, "ghost sm"), preview));
  const ok = await dialog({ title: isNew ? "New smart playlist" : "Edit smart playlist", body, wide: true, actions: [{ label: "Cancel", value: false }, { label: "Save", primary: true, value: true }] });
  if (!ok) return null;
  const out = { ...def, name: name.value.trim() || describe(def.match).slice(0, 60), pool: pool.value, sort: sort.value, limit: +limit.value };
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
      { label: "Export as XSPF", icon: "download", onclick: () => exportPlaylist(def.name, tracks, "xspf") },
      { label: "Share as a link", icon: "share", onclick: () => import("./share.js").then((m) => m.sharePlaylist(def.name, tracks)) },
      def.builtin ? null : "-",
      def.builtin ? null : { label: "Edit rules", icon: "edit", onclick: () => editSmart(def) },
      def.builtin ? null : { label: "Delete", icon: "delete", danger: true, onclick: async () => {
        if (await confirmDialog(`Delete "${def.name}"?`, "Only the rules are deleted, not the songs.", "Delete", true)) { store.update("smart", [], (l) => l.filter((x) => x.id !== def.id)); emit("smart"); go("#/playlists"); }
      } },
    ]));
    const rule = def.about || (def.special ? "" : describe(fromLegacy(def).match));
    clear(page).append(
      h("a.back-link", { href: "#/playlists" }, h("span", { html: icon("back"), style: "display:contents" }), "Playlists"),
      h("div.hero",
        smartArt(def, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Smart playlist"),
          h("h1", def.name),
          h("p.muted", [rule, plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).join(" · ")),
          h("div.row.wrap.actions",
            btn("play", "Play", () => tracks.length && P.setQueue(tracks, 0, { shuffle: false }), "primary"),
            btn("shuffle", "Shuffle", () => tracks.length && P.setQueue(tracks, 0, { shuffle: true })),
            more))),
      tracks.length ? trackList(tracks) : emptyState("playlist", "No songs match yet", def.rule === "most" || def.rule === "recentPlayed" || def.special ? "Listen to some music and this fills up by itself." : def.id === "toprated" ? "Rate songs with the stars in Now playing or the song menu." : "Add music to your library or change the rules."));
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "smart", render);
  return page;
}

export function smartArt(def, cls = "art") {
  return h("div." + cls + ".artbox.smart-art", { "aria-hidden": "true", html: icon(def.icon || "tune") });
}
