// Festival picks: curated programmes with our own write-ups (see sources/festival.js).
import { h } from "../../core/core.js";
import { isKids, archiveCurated } from "../ctx.js";
import { PROGRAMMES, programmeById, programmesFor } from "../sources/festival.js";
import { shelf, emptyBox, pageHead, vi, tile, skeletonTiles, errorBox } from "../ui.js";

export function festivalPage() {
  const list = programmesFor({ kids: isKids() });
  return h("div.page.festival",
    pageHead("Festival picks", h("a.btn.ghost.sm", { href: "#/browse" }, vi("movie"), "Browse")),
    h("p.muted", "Hand-picked programmes of free, legal films, each with a short introduction. Like a film festival, but on your sofa."),
    ...list.map((p) => h("section.fest-prog",
      h("div.section", h("h2", h("a", { href: `#/festival/${p.id}` }, p.title)), h("a.small", { href: `#/festival/${p.id}` }, "Programme notes")),
      h("p.fest-blurb", p.blurb),
      shelf({ title: "", load: () => archiveCurated({ ids: p.ids }), ratio: "16/9" }))));
}

export function programmePage({ id }) {
  const p = programmeById(id);
  if (!p || (isKids() && !p.kids)) return h("div.page", emptyBox("warning", "Programme not found", "", h("a.btn.primary", { href: "#/festival" }, "All programmes")));
  const list = h("div.fest-notes", ...skeletonTiles(4, "16/9"));
  const load = () => archiveCurated({ ids: p.ids }).then((r) => {
    const byId = new Map((r.items || []).map((c) => [c.id, c]));
    list.replaceChildren(...p.ids.map((iid, i) => {
      const c = byId.get(iid);
      if (!c) return null;
      return h("article.fest-film", tile(c, { ratio: "16/9" }), h("div.stack", h("h3", `${i + 1}. ${c.title}`), c.year ? h("div.muted.small", String(c.year)) : null, h("p", p.notes[iid] || "")));
    }).filter(Boolean));
    if (!list.children.length) list.replaceChildren(emptyBox("warning", "Nothing to show", "These films couldn't be loaded right now. The archive that hosts them may be busy; try again in a minute, or pick another programme.", h("button.btn.primary", { type: "button", onclick: load }, "Try again"), h("a.btn.ghost", { href: "#/festival" }, "All programmes")));
  }).catch((e) => list.replaceChildren(errorBox(e, load)));
  load();
  return h("div.page.festival",
    h("div.page-head", h("a.icon-btn", { href: "#/festival", "aria-label": "All programmes", title: "All programmes" }, vi("back")), h("h1", p.title)),
    h("p.fest-blurb.lead", p.blurb), list,
    h("p.muted.small", `Programme notes written for FreeVideo. Films from the Internet Archive (public domain or Creative Commons). ${PROGRAMMES.length} programmes in all.`));
}
