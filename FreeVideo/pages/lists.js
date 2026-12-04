import { h, fmt, confirmDialog, toast } from "../../core/core.js";
import { S } from "../ctx.js";
import * as local from "../local.js";
import { tile, emptyBox, vbtn, vi, pageHead, SOURCES } from "../ui.js";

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
            h("a.thumb.wide", { href: e.href, "aria-label": "Play " + e.title }, poster ? h("img", { src: poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[e.source]?.icon || "movie"), prog > 0.01 ? h("span.prog", { style: { width: prog * 100 + "%" } }) : null),
            h("a.meta", { href: e.href }, h("div.title", e.title), h("div.sub", [SOURCES[e.source]?.short, e.sub, fmt.clock(new Date(e.at)), r ? fmt.time(r.pos) + " / " + fmt.time(r.dur) : S.resume.watched(e.key) ? "Watched" : ""].filter(Boolean).join(" · "))),
            vbtn("close", "Remove from history", () => { S.history.remove(e.key); draw(); }));
        })))) : emptyBox("history", "No history yet", "Videos you watch show up here, so you can pick up where you left off. History is stored only on this device.",
          h("a.btn.primary", { href: "#/browse" }, "Browse"), h("a.btn.ghost", { href: "#/live" }, "Live TV")));
  };
  draw();
  return root;
}
