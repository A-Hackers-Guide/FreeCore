import { h, fmt, confirmDialog, toast } from "../../core/core.js";
import { S } from "../ctx.js";
import * as local from "../local.js";
import { tile, emptyBox, vbtn, vi, pageHead, SOURCES } from "../ui.js";
import { routeHref } from "../safe.js";
import { queueHref } from "../queueui.js";
import { queueKey } from "../queue.js";
import { resumeTiles } from "./home.js";

export function laterPage() {
  const root = h("div.page");
  const draw = async () => {
    const l = S.later.list();
    const recs = l.some((x) => x.source === "local") ? new Map((await local.list()).map((r) => [r.id, r])) : new Map();
    root.replaceChildren(pageHead("Watch later", l.length ? h("span.muted", l.length + " saved") : null),
      l.length ? h("div.grid.vgrid", l.map((c) => {
        const rec = c.source === "local" ? recs.get(c.id) : null;
        const t = tile({ ...c, poster: rec ? local.thumbURL(rec) : c.poster, ratio: c.source === "jellyfin" ? c.ratio || "2/3" : "16/9" }, { ratio: "16/9", sub: [SOURCES[c.source]?.short, c.year].filter(Boolean).join(" · ") });
        t.querySelector(".art").append(vbtn("close", "Remove from Watch later", (e) => { e.preventDefault(); e.stopPropagation(); S.later.remove(c.source, c.id); draw(); }, "tile-x"));
        return t;
      })) : emptyBox("watchLater", "Nothing saved yet", "Use “Watch later” on any film, show or video to keep it here.", h("a.btn.primary", { href: "#/browse" }, "Browse")));
  };
  draw();
  return root;
}

export function historyPage() {
  const root = h("div.page");
  const draw = async () => {
    const l = S.history.list();
    const recs = l.some((x) => x.source === "local") ? new Map((await local.list()).map((r) => [r.id, r])) : new Map();
    const groups = new Map();
    for (const e of l) {
      const d = new Date(e.at);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const diff = Math.floor((today - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
      const label = diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : diff < 7 ? d.toLocaleDateString(undefined, { weekday: "long" }) : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(e);
    }
    root.replaceChildren(pageHead("History",
      l.length ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear history?", "Your watch history on this device will be deleted. Resume positions are kept (clear them in Settings).", "Clear", true)) { S.history.clear(); draw(); toast("History cleared"); } } }, vi("delete"), "Clear history") : null),
      l.length ? [...groups].map(([label, items]) => h("section",
        h("div.section", h("h2", label)),
        h("div.list", items.map((e) => {
          const rec = e.source === "local" ? recs.get(e.id) : null;
          const poster = rec ? local.thumbURL(rec) : e.poster;
          const r = S.resume.get(e.key);
          const prog = r && r.dur ? r.pos / r.dur : S.resume.watched(e.key) ? 1 : 0;
          return h("div.item.hist",
            h("a.thumb.wide", { href: routeHref(e.href), "aria-label": "Play " + e.title }, poster ? h("img", { src: poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[e.source]?.icon || "movie"), prog > 0.01 ? h("span.prog", { style: { width: prog * 100 + "%" } }) : null),
            h("a.meta", { href: routeHref(e.href) }, h("div.title", e.title), h("div.sub", [SOURCES[e.source]?.short, e.sub, fmt.clock(new Date(e.at)), r ? fmt.time(r.pos) + " / " + fmt.time(r.dur) : S.resume.watched(e.key) ? "Watched" : ""].filter(Boolean).join(" · "))),
            vbtn("close", "Remove from history", () => { S.history.remove(e.key); draw(); }));
        })))) : emptyBox("history", "No history yet", "Videos you watch show up here, so you can pick up where you left off. History is stored only on this device.",
          h("a.btn.primary", { href: "#/browse" }, "Browse"), h("a.btn.ghost", { href: "#/live" }, "Live TV")));
  };
  draw();
  return root;
}

/* ------------------------------------------------------- watch queue */

// The watch queue: what plays next when a video ends (before a series' own
// next episode). Reorder with the arrows, remove, or start it.
export function queuePage() {
  const root = h("div.page.queue-page");
  const draw = async () => {
    const l = S.queue.list();
    const recs = l.some((x) => x.source === "local") ? new Map((await local.list()).map((r) => [r.id, r])) : new Map();
    root.replaceChildren(pageHead("Queue",
      l.length ? h("a.btn.primary", { href: queueHref(l[0]) }, vi("play"), "Play queue") : null,
      l.length ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear the queue?", "Everything in your queue is removed. The videos themselves stay where they are.", "Clear", true)) { S.queue.clear(); draw(); toast("Queue cleared"); } } }, vi("delete"), "Clear") : null),
      h("p.muted.small", "When a video ends, the next one in your queue starts. Add videos with “Play next” or “Add to queue” (right-click or long-press a tile, or use the buttons on a video's page)."),
      l.length ? h("ol.list.queue-list", l.map((e, i) => {
        const rec = e.source === "local" ? recs.get(e.id) : null;
        const poster = rec ? local.thumbURL(rec) : e.poster;
        const prog = S.resume.progress(queueKey(e));
        return h("li.item.hist",
          h("span.ep-n", String(i + 1)),
          h("a.thumb.wide", { href: queueHref(e), "aria-label": "Play " + (e.title || "video") }, poster ? h("img", { src: poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[e.source]?.icon || "movie"), prog > 0.01 ? h("span.prog", { style: { width: prog * 100 + "%" } }) : null),
          h("a.meta", { href: queueHref(e) }, h("div.title", e.title || "Untitled"), h("div.sub", [...new Set([SOURCES[e.source]?.short, e.sub, prog > 0.01 ? Math.round(prog * 100) + "% watched" : ""].filter(Boolean))].join(" · "))),
          h("div.row.queue-btns",
            vbtn("arrowUp", "Move up", () => { S.queue.move(i, i - 1); draw(); }, i === 0 ? "dim" : ""),
            vbtn("arrowDown", "Move down", () => { S.queue.move(i, i + 1); draw(); }, i === l.length - 1 ? "dim" : ""),
            vbtn("close", "Remove from queue", () => { S.queue.removeAt(i); draw(); })));
      })) : emptyBox("playlist", "Your queue is empty", "Line up videos to watch one after another: right-click or long-press any tile and choose “Add to queue”.", h("a.btn.primary", { href: "#/browse" }, "Browse"), h("a.btn.ghost", { href: "#/library" }, "My videos")));
  };
  draw();
  return root;
}

/* -------------------------------------------------- continue watching */

// Everything you've started, across every source (Home shows the latest 20).
export function continuePage(_, query) {
  const root = h("div.page");
  let src = query.src || "";
  const draw = async () => {
    const all = S.resume.list();
    const recs = all.some((x) => x.source === "local") ? new Map((await local.list()).map((r) => [r.id, r])) : new Map();
    // Local files that were removed from the library can't be resumed.
    const usable = all.filter((e) => e.source !== "local" || recs.has(e.id));
    const sources = [...new Set(usable.map((e) => e.source))];
    const l = usable.filter((e) => !src || e.source === src);
    const left = l.reduce((s, e) => s + Math.max(0, (e.dur || 0) - (e.pos || 0)), 0);
    root.replaceChildren(pageHead("Continue watching", l.length ? h("span.muted", `${l.length} started · ${fmt.duration(left)} left`) : null),
      sources.length > 1 ? h("div.chips", [["", "All"], ...sources.map((k) => [k, SOURCES[k]?.short || k])].map(([k, label]) => h("button.chip" + (src === k ? ".on" : ""), { type: "button", "aria-pressed": String(src === k), onclick: () => { src = k; history.replaceState(null, "", "#/continue" + (k ? "?src=" + k : "")); draw(); } }, label))) : null,
      l.length ? h("div.grid.vgrid", resumeTiles(l, recs)) : emptyBox("history", "Nothing in progress", "Videos you stop part-way through show up here, on every screen of FreeVideo. Positions are kept only on this device.", h("a.btn.primary", { href: "#/browse" }, "Browse")),
      l.length ? h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: async () => {
        if (!(await confirmDialog("Clear these positions?", (src ? "Videos from " + (SOURCES[src]?.label || src) : "All videos") + " will start from the beginning next time.", "Clear", true))) return;
        for (const e of l) S.resume.remove(e.key);
        draw(); toast("Cleared");
      } }, vi("delete"), src ? "Clear these" : "Clear all")) : null);
  };
  draw();
  return root;
}
