// Share a playlist without a server: the songs travel inside the link itself
// (compressed, after the #, so no server ever sees them). Only free, legal
// sources can be shared: Internet Archive songs, LibriVox chapters, radio
// stations (looked up again by id on the receiving side) and podcast
// episodes. Songs from your own files stay private and are left out.
import { h, icon, clear, toast, shareOrCopy, sendToMessenger, dialog } from "../core/core.js";
import * as P from "./player.js";
import { plural, stationTrack } from "./store.js";
import { stationsByUuid } from "./sources.js";
import { playlists, exportPlaylist } from "./library.js";
import { shareRef, fromShareRef, packShare, unpackShare } from "./formats.js";
import { trackList, emptyState, skeletonRows, btn, go, totalTime, sendPlaylist } from "./ui.js";

const MAX = 400;
export const appBase = () => location.origin + location.pathname;

export async function shareLink(name, tracks) {
  const refs = tracks.map(shareRef).filter(Boolean).slice(0, MAX);
  if (!refs.length) return null;
  const code = await packShare({ v: 1, n: String(name || "Playlist").slice(0, 120), t: refs });
  return { url: appBase() + "#/shared?d=" + code, shared: refs.length, skipped: tracks.length - refs.length };
}

export async function sharePlaylist(name, tracks) {
  const r = await shareLink(name, tracks);
  if (!r) { toast("Nothing to share: songs from your own files can't be shared, only free music, stations and podcasts."); return; }
  const note = r.skipped ? `${plural(r.skipped, "song")} from your own files ${r.skipped === 1 ? "isn't" : "aren't"} included.` : "";
  const v = await dialog({
    title: "Share “" + name + "”",
    body: h("div.stack",
      h("p", `${plural(r.shared, "item")} in one link. Anyone who opens it can play the list or save it; nothing is uploaded.`),
      note ? h("p.muted.small", note) : null,
      h("input.input", { value: r.url, readonly: true, "aria-label": "Link", onfocus: (e) => e.target.select() }),
      h("p.muted.small", `Link length: ${r.url.length.toLocaleString()} characters${r.url.length > 8000 ? " (long: some chat apps may cut it; use a file instead)" : ""}.`)),
    actions: [{ label: "Close" }, { label: "Save as file", value: "file" }, { label: "FreeMessenger", value: "fm" }, { label: "Share / copy", value: "share", primary: true }],
  });
  if (v === "share") shareOrCopy({ title: name, text: `Playlist “${name}” on FreeMusic`, url: r.url });
  if (v === "fm") sendPlaylist(name, tracks); // a FreeMessenger card (ui.js): as many songs as fit, or the whole link as text
  if (v === "file") exportPlaylist(name, tracks.filter((t) => shareRef(t)), "json");
}

// Turns references back into playable tracks; stations get their stream
// address from Radio Browser, never from the link.
export async function resolveRefs(refs) {
  const tracks = refs.map(fromShareRef).filter(Boolean);
  const uuids = tracks.filter((t) => t.needsLookup).map((t) => t.uuid);
  if (uuids.length) {
    const found = new Map();
    for (let i = 0; i < uuids.length; i += 50) {
      try { for (const s of await stationsByUuid(uuids.slice(i, i + 50))) found.set(s.stationuuid, s); } catch {}
    }
    return tracks.map((t) => (t.needsLookup ? (found.has(t.uuid) ? stationTrack(found.get(t.uuid)) : null) : t)).filter(Boolean);
  }
  return tracks;
}

export function sharedPage(query) {
  const page = h("div.page.shared-page");
  page.append(skeletonRows(6));
  (async () => {
    let data;
    try { data = await unpackShare(query.d || ""); }
    catch (e) { clear(page).append(emptyState("warning", "This link doesn't work", e.message || "It may have been cut short when it was sent.", h("a.btn", { href: "#/" }, "Home"))); return; }
    const name = String(data.n || "Shared playlist").slice(0, 120);
    const tracks = await resolveRefs(Array.isArray(data.t) ? data.t.slice(0, MAX) : []);
    if (!tracks.length) { clear(page).append(emptyState("playlist", "Nothing playable in this link", "", h("a.btn", { href: "#/" }, "Home"))); return; }
    clear(page).append(
      h("div.hero", h("div.hero-art.artbox.pl-icon", { "aria-hidden": "true", html: icon("share") }),
        h("div.hero-meta", h("p.eyebrow", "Shared playlist"), h("h1", name), h("p.muted", [plural(tracks.length, "item"), totalTime(tracks)].filter(Boolean).join(" · ")),
          h("div.row.wrap.actions",
            btn("play", "Play", () => P.setQueue(tracks, 0, { keepOrder: true }), "primary"),
            btn("shuffle", "Shuffle", () => P.setQueue(tracks, 0, { shuffle: true })),
            btn("playlistAdd", "Save to my playlists", async () => { const p = await playlists.create(name, tracks); toast(`Saved "${p.name}".`, { action: "Open", onAction: () => go("#/playlist/" + p.id) }); })))),
      h("p.muted.small", "Shared through a link: the list lives in the link itself, nothing was uploaded."),
      trackList(tracks));
  })();
  return page;
}
