// Round 9: smart groups of your own videos — by folder, by year or by length —
// each with "next up" (like a series), Play all and Shuffle. Everything is
// worked out on this device from the My videos library (groups.js).
import { h, fmt, toast, shuffleArray } from "../../core/core.js";
import { S, isKids, profiles, watchHref, resumeKey } from "../ctx.js";
import * as local from "../local.js";
import { GROUP_BY, groupLocal, groupNextUp, groupProgress } from "../groups.js";
import { emptyBox, vi, pageHead } from "../ui.js";
import { toQueueItem } from "../queueui.js";

const SHOW_MAX = 200;
const stateOf = (r) => { const k = resumeKey("local", r.id); const e = S.resume.get(k); return { watched: S.resume.watched(k), pos: e ? e.pos : 0, at: e ? e.at : 0 }; };
const item = (r) => toQueueItem({ source: "local", id: r.id, title: (r.nfo && r.nfo.title) || r.title || r.name, sub: r.folder || "My videos" });

export function groupsPage(_, query = {}) {
  let by = GROUP_BY[query.by] ? query.by : "folder";
  const open = new Set();
  const root = h("div.page.groups");
  const chips = h("div.chips", { role: "tablist", "aria-label": "Group by" });
  const body = h("div.groups-body", h("div.center", h("span.spinner")));
  root.append(pageHead("Smart groups", h("a.btn.ghost.sm", { href: "#/library" }, vi("folder"), "My videos")),
    h("p.muted", "Your own videos, grouped automatically. Each group remembers where you are, like a series."), chips, body);
  if (isKids() && !profiles.current().allowLocal) {
    body.replaceChildren(emptyBox("lock", "Not in this Kids profile", "“My videos” is turned off for this profile."));
    return root;
  }
  let recs = [];
  const drawChips = () => chips.replaceChildren(...Object.entries(GROUP_BY).map(([k, l]) =>
    h("button.chip" + (by === k ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(by === k), onclick: () => { by = k; open.clear(); history.replaceState(null, "", "#/groups?by=" + k); drawChips(); draw(); } }, l)));

  const play = (g, { shuffle = false } = {}) => {
    let list = g.items;
    if (shuffle) list = shuffleArray(list.slice());
    else { const nu = groupNextUp(list, stateOf); if (nu) list = list.slice(nu.index); }
    if (!list.length) return;
    S.queue.clear();
    S.queue.addMany(list.slice(1, 201).map(item));
    toast(shuffle ? `Shuffling ${list.length} videos` : `Playing ${list.length} video${list.length === 1 ? "" : "s"} in order`, { id: "fv-queue" });
    location.hash = watchHref("local", list[0].id).slice(1);
  };

  function card(g) {
    const nu = groupNextUp(g.items, stateOf);
    const pr = groupProgress(g.items, stateOf);
    const isOpen = open.has(g.id);
    const thumb = nu ? local.thumbURL(nu.rec) : local.thumbURL(g.items[0]);
    const label = (r) => (r.nfo && r.nfo.title) || r.title || r.name;
    return h("section.card.grp", { dataset: { g: g.id } },
      h("div.grp-head",
        h("div.grp-art", thumb ? h("img", { src: thumb, alt: "", loading: "lazy" }) : vi(by === "year" ? "today" : by === "length" ? "timer" : "folder")),
        h("div.grp-meta", h("h2", g.title), g.desc ? h("div.muted.small", g.desc) : null,
          h("div.muted.small", [g.items.length + " video" + (g.items.length === 1 ? "" : "s"), g.total ? fmt.duration(g.total) : "", pr.watched ? `${pr.watched} watched` : ""].filter(Boolean).join(" · ")),
          h("div.meter.sm", h("i", { style: { width: (pr.total ? (pr.watched / pr.total) * 100 : 0) + "%" } })))),
      h("div.row.wrap.grp-acts",
        nu ? h("a.btn.primary.sm", { href: watchHref("local", nu.rec.id) }, vi("play"), (nu.resume ? "Resume: " : pr.watched ? "Next: " : "Start: ") + String(label(nu.rec)).slice(0, 60)) : h("span.badge", vi("check"), "All watched"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => play(g) }, vi("playlist"), "Play all"),
        g.items.length > 1 ? h("button.btn.ghost.sm", { type: "button", onclick: () => play(g, { shuffle: true }) }, vi("shuffle"), "Shuffle") : null,
        h("button.btn.ghost.sm", { type: "button", "aria-expanded": String(isOpen), onclick: () => { if (isOpen) open.delete(g.id); else open.add(g.id); draw(g.id); } }, vi(isOpen ? "close" : "listView"), isOpen ? "Hide videos" : "Show videos")),
      isOpen ? h("ol.list.grp-list", g.items.slice(0, SHOW_MAX).map((r) => {
        const st = stateOf(r);
        return h("li.item", h("a.meta", { href: watchHref("local", r.id) }, h("div.title", String(label(r))),
          h("div.sub", [r.duration ? fmt.time(r.duration) : "", st.watched ? "Watched" : st.pos > 0 && r.duration ? Math.round((st.pos / r.duration) * 100) + "%" : "", nu && nu.rec === r ? "Next up" : ""].filter(Boolean).join(" · "))));
      }), g.items.length > SHOW_MAX ? h("li.muted.small", `…and ${g.items.length - SHOW_MAX} more`) : null) : null);
  }

  function draw(focusGroup) {
    const groups = groupLocal(recs, by);
    if (!recs.length) {
      body.replaceChildren(emptyBox("folder", "No videos of your own yet", "Add video files or a folder in My videos; they're grouped here automatically.", h("a.btn.primary", { href: "#/library" }, "Open My videos")));
      return;
    }
    body.replaceChildren(h("div.grp-grid", groups.map(card)));
    if (focusGroup) { const b = body.querySelector(`[data-g="${CSS.escape(focusGroup)}"] [aria-expanded]`); b && b.focus({ preventScroll: true }); }
  }
  drawChips();
  local.list().then((l) => { recs = l; draw(); }).catch((e) => body.replaceChildren(emptyBox("warning", "Couldn't read your videos", e.message || String(e))));
  return root;
}
