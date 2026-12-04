// Library → Files: browse your music the way it sits in your folders (like
// a classic desktop player's folder browser), with breadcrumbs, folder play /
// shuffle / queue, and the songs of the current folder.
import { h, icon } from "../core/core.js";
import * as P from "./player.js";
import { plural, collator } from "./store.js";
import { byDiscTrack } from "./library.js";
import { trackList, emptyState, btn, totalTime, go } from "./ui.js";

const split = (p) => String(p || "").replace(/\\/g, "/").split("/").filter(Boolean);

// Folder tree from the songs' paths: { dirs: Map(name -> node), files: [] }.
export function folderTree(tracks) {
  const root = { dirs: new Map(), files: [], count: 0 };
  for (const t of tracks) {
    if (t.fileId) continue;
    const parts = split(t.path || t.name || t.title);
    let node = root;
    node.count++;
    for (const seg of parts.slice(0, -1)) {
      if (!node.dirs.has(seg)) node.dirs.set(seg, { dirs: new Map(), files: [], count: 0 });
      node = node.dirs.get(seg);
      node.count++;
    }
    node.files.push(t);
  }
  return root;
}
const allIn = (node) => [...node.files.slice().sort(byDiscTrack), ...[...node.dirs.keys()].sort(collator.compare).flatMap((k) => allIn(node.dirs.get(k)))];

export function filesView(tracks, path) {
  const root = folderTree(tracks);
  let parts = split(decodeURIComponent(path || ""));
  // Skip single-folder levels at the top ("Music/" with everything inside).
  let node = root;
  const walked = [];
  for (const seg of parts) { const n = node.dirs.get(seg); if (!n) break; node = n; walked.push(seg); }
  parts = walked;
  const href = (p) => "#/library/files?path=" + encodeURIComponent(p.join("/"));
  const crumbs = h("nav.crumbs", { "aria-label": "Folder" },
    h("a", { href: href([]) }, h("span", { html: icon("folder"), style: "display:contents" }), "All files"),
    ...parts.map((seg, i) => [h("span.muted", " / "), i === parts.length - 1 ? h("strong", seg) : h("a", { href: href(parts.slice(0, i + 1)) }, seg)]).flat());
  const dirs = [...node.dirs.entries()].sort((a, b) => collator.compare(a[0], b[0]));
  const songs = node.files.slice().sort(byDiscTrack);
  const everything = allIn(node);
  const out = h("div.files-view",
    crumbs,
    h("div.row.wrap.actions",
      btn("play", "Play folder", () => everything.length && P.setQueue(everything, 0, { shuffle: false }), "primary sm"),
      btn("shuffle", "Shuffle", () => everything.length && P.setQueue(everything, 0, { shuffle: true }), "sm"),
      btn("queue", "Add to queue", () => everything.length && P.addToQueue(everything), "ghost sm"),
      h("span.muted.small", `${plural(everything.length, "song")}${totalTime(everything) ? " · " + totalTime(everything) : ""}`)),
    parts.length ? h("button.item.folder-row.clickable", { type: "button", onclick: () => go(href(parts.slice(0, -1))) }, h("span.thumb", { html: icon("back") }), h("div.meta", h("div.title", ".."), h("div.sub", "Up one folder"))) : null,
    dirs.length ? h("div.list.folders", dirs.map(([name, n]) => h("a.item.folder-row.clickable", { href: href([...parts, name]) },
      h("span.thumb", { html: icon("folder") }), h("div.meta", h("div.title", name), h("div.sub", plural(n.count, "song")))))) : null,
    songs.length ? trackList(songs, { art: false }) : null,
    !dirs.length && !songs.length ? emptyState("folder", "Empty folder", "") : null);
  return out;
}

