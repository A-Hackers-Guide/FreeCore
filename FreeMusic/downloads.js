// Downloads page: everything saved for offline listening, storage used, and
// delete / play controls.
import { h, icon, iconBtn, clear, fmt, confirmDialog, toast, storageInfo, persistStorage, debounce } from "../core/core.js";
import * as P from "./player.js";
import { onWhile, plural } from "./store.js";
import { downloads, removeDownloads } from "./offline.js";
import { trackList, emptyState, skeletonRows, section, btn } from "./ui.js";

export function downloadsPage() {
  const page = h("div.page.downloads-page");
  const render = async () => {
    const list = await downloads();
    const info = await storageInfo();
    const total = list.reduce((a, d) => a + (d.size || 0), 0);
    const groups = [["Songs", (k) => k === "archive"], ["Podcast episodes", (k) => k === "podcast"], ["Audiobook chapters", (k) => k === "book"]];
    clear(page).append(
      h("div.page-head", h("h1", "Downloads"),
        list.length ? btn("delete", "Delete all", async () => {
          if (await confirmDialog("Delete all downloads?", `${plural(list.length, "item")} (${fmt.bytes(total)}) will be removed from this device. You can still stream them.`, "Delete all", true)) {
            await removeDownloads(list.map((d) => d.track.id)); toast("Downloads deleted.");
          }
        }, "ghost sm") : null),
      h("div.card.storage-card",
        h("div.row", h("span", { html: icon("download"), style: "display:contents" }), h("div.grow", h("strong", `${plural(list.length, "download")} · ${fmt.bytes(total)}`),
          h("div.muted.small", info.quota ? `This browser is using ${fmt.bytes(info.used)} of ${fmt.bytes(info.quota)} available on this device.` : ""))),
        info.quota ? h("div.mini-progress.storage-bar", h("i", { style: { width: Math.min(100, (info.used / info.quota) * 100) + "%" } })) : null,
        h("p.small.muted", info.persisted ? "Protected: the browser won't clear your downloads to free up space." : "The browser may clear downloads if the device runs low on space. ",
          info.persisted ? null : h("button.linkish", { type: "button", onclick: async () => { const ok = await persistStorage(); toast(ok ? "Downloads are now protected." : "The browser didn't allow it (installing FreeMusic usually helps)."); render(); } }, "Keep them safe"))));
    if (!list.length) {
      page.append(emptyState("download", "Nothing downloaded yet", "Use “Download for offline” on any free song, album, podcast episode or audiobook. Downloads play with no connection.",
        h("a.btn", { href: "#/podcasts" }, "Podcasts"), h("a.btn.ghost", { href: "#/books" }, "Audiobooks")));
      return;
    }
    for (const [label, test] of groups) {
      const items = list.filter((d) => test(d.track.kind));
      if (!items.length) continue;
      const tracks = items.map((d) => d.track);
      page.append(section(`${label} (${items.length})`, h("button.btn.ghost.sm", { type: "button", onclick: () => P.setQueue(tracks, 0, { keepOrder: true }) }, "Play all"),
        trackList(tracks, {
          onPlay: (t, i) => P.setQueue(tracks, i, { keepOrder: true }),
          sub: undefined,
          ctxFor: (t) => ({ extra: [{ label: "Delete download", icon: "delete", onclick: () => removeDownloads([t.id]) }], noRemove: true }),
        })));
    }
  };
  page.append(skeletonRows(6));
  render();
  onWhile(page, "downloads", debounce(render, 300));
  return page;
}
