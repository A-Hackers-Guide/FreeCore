// Round 9: every bookmark you've made (X in the player saves the moment with
// a thumbnail), across all videos, in one place: jump straight back to the
// moment, rename or delete. Titles come from what this device already knows
// (history, Continue watching, Top 10). Logic in bookmarks.js.
import { h, fmt, toast, promptDialog, confirmDialog, debounce } from "../../core/core.js";
import { S, sourceOK } from "../ctx.js";
import { collectBookmarks, bookmarkCount } from "../bookmarks.js";
import { emptyBox, vi, vbtn, pageHead, SOURCES } from "../ui.js";
import { routeHref } from "../safe.js";

const known = () => [
  ...S.history.list().map((e) => ({ key: e.key, title: e.title, sub: e.sub, at: e.at })),
  ...S.resume.list().map((e) => ({ key: e.key, title: e.title, sub: e.sub, at: e.at })),
  ...Object.values(S.plays.all()).map((e) => ({ key: e.key, title: e.title, sub: e.sub, at: e.at })),
];

export function bookmarksPage() {
  const root = h("div.page.bookmarks");
  let q = "";
  const input = h("input.input", { type: "search", placeholder: "Filter by bookmark or video name", "aria-label": "Filter bookmarks", oninput: debounce(() => { q = input.value; draw(); }, 200) });
  const count = h("span.muted");
  const body = h("div.bm-body");
  root.append(pageHead("Bookmarks", count), h("p.muted", "Press X (or Bookmark in the player's tools) to save a moment with a picture. They stay on this device."), h("div.bm-tools", input), body);

  function draw(focusSel) {
    const groups = collectBookmarks(S.marks.allMarkers(), known(), { q, allowed: sourceOK });
    const n = bookmarkCount(groups);
    count.textContent = n ? n + " bookmark" + (n === 1 ? "" : "s") : "";
    if (!groups.length) {
      body.replaceChildren(q ? emptyBox("search", "No bookmarks match “" + q + "”", "Try another word.")
        : emptyBox("bookmark", "No bookmarks yet", "While a video plays, press X (or open Tools → Bookmark) to keep that moment with a thumbnail. They all show up here.", h("a.btn.primary", { href: "#/continue" }, vi("play"), "Continue watching")));
      return;
    }
    body.replaceChildren(...groups.map((g) => h("section.bm-group",
      h("div.section", h("h2", g.title), h("span.muted.small", [SOURCES[g.source]?.short, g.sub, g.at ? "watched " + fmt.ago(g.at) : ""].filter(Boolean).join(" · "))),
      h("div.bm-grid", g.marks.map((m) => h("div.bm-card", { dataset: { k: g.key + "@" + m.start } },
        h("a.bm-shot", { href: routeHref(m.href), "aria-label": `Play ${g.title} from ${fmt.time(m.start)}` + (m.title ? `: ${m.title}` : "") },
          m.thumb ? h("img", { src: m.thumb, alt: "", loading: "lazy" }) : vi("bookmark"), h("span.dur", fmt.time(m.start))),
        h("div.bm-meta", h("span.bm-title", m.title || "Bookmark at " + fmt.time(m.start)),
          h("div.row.bm-acts",
            vbtn("edit", "Rename bookmark", async () => { const t = await promptDialog("Rename bookmark", { label: "Name", value: m.title, okLabel: "Save" }); if (t != null) { S.marks.renameMarker(g.key, m.start, t.trim()); draw(`[data-k="${CSS.escape(g.key + "@" + m.start)}"] a`); } }),
            vbtn("delete", "Delete bookmark", async () => { if (await confirmDialog("Delete bookmark?", `The bookmark at ${fmt.time(m.start)} in “${g.title}” will be removed.`, "Delete", true)) { S.marks.removeMarker(g.key, m.start); toast("Bookmark deleted"); draw(); } })))))))));
    if (focusSel) { const el = body.querySelector(focusSel); el && el.focus({ preventScroll: true }); }
  }
  draw();
  return root;
}
