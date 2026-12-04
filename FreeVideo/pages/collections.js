// Collections (playlists), plus the small dialogs shared by the watch and
// details pages: save to collection, share at a timestamp (with QR code),
// download for offline, thumbs up/down.
import { h, fmt, toast, menu, dialog, promptDialog, confirmDialog, haptic, storageInfo, shareOrCopy, sendToMessenger, downloadBlob, pickFiles } from "../../core/core.js";
import { S, appURL, watchPath, watchHref, resumeKey, profiles } from "../ctx.js";
import { videoCard, sendCard, sendLabel } from "../cards.js";
import * as local from "../local.js";
import { smartCollections, exportCollections, parseCollectionsImport, mergeCollections } from "../extras.js";
import * as dl from "../downloads.js";
import { qrSVG } from "../qr.js";
import { kidsAllowed } from "../recs.js";
import { cssURL } from "../safe.js";
import { emptyBox, vi, vbtn, pageHead, SOURCES, tile } from "../ui.js";

/* --------------------------------------------------------------- ratings */

export function ratingButtons(key) {
  const wrap = h("div.rating", { role: "group", "aria-label": "Rate" });
  const draw = () => {
    const r = S.ratings.get(key);
    wrap.replaceChildren(
      h("button.btn.ghost.sm" + (r === 1 ? ".on" : ""), { type: "button", "aria-pressed": String(r === 1), title: "I like this (improves recommendations)", onclick: () => { const v = S.ratings.toggle(key, 1); haptic("select"); if (v === 1) toast("Thanks! You'll see more like this."); draw(); } }, vi("thumbUp")),
      h("button.btn.ghost.sm" + (r === -1 ? ".on" : ""), { type: "button", "aria-pressed": String(r === -1), title: "Not for me", onclick: () => { const v = S.ratings.toggle(key, -1); haptic("select"); if (v === -1) toast("Got it. You'll see less like this."); draw(); } }, vi("thumbDown")));
  };
  draw();
  return wrap;
}

/* ----------------------------------------------------------- collections */

// card: { source, id, ep?, title, poster, sub }
export function addToCollection(e, card) {
  const lists = S.playlists.list();
  menu(e, [
    ...lists.slice(0, 12).map((p) => ({ label: (S.playlists.has(p.id, card) ? "✓ " : "") + p.name, icon: "playlist", onclick: () => {
      if (S.playlists.has(p.id, card)) { const i = S.playlists.get(p.id).items.findIndex((x) => S.playlists.itemKey(x) === S.playlists.itemKey(card)); S.playlists.removeAt(p.id, i); toast(`Removed from “${p.name}”`); }
      else { S.playlists.add(p.id, card); toast(`Saved to “${p.name}”`); }
    } })),
    lists.length ? "-" : null,
    { label: "New collection…", icon: "playlistAdd", onclick: async () => {
      const name = await promptDialog("New collection", { label: "Name", placeholder: "Friday film night", okLabel: "Create" });
      if (name && name.trim()) { const p = S.playlists.create(name.trim(), []); S.playlists.add(p.id, card); toast(`Saved to “${p.name}”`); }
    } },
  ]);
}

/* ----------------------------------------------------- smart collections */

// Everything you've saved, added or started, with progress: the input of smartCollections().
export async function smartItems() {
  const resume = S.resume.all();
  const fin = S.finishedMap();
  const out = [];
  const push = (it) => {
    const key = it.key || resumeKey(it.source, it.id, it.ep);
    const r = resume[key];
    out.push({ ...it, key, pos: r ? r.pos : 0, dur: it.dur || (r && r.dur) || 0, at: r ? r.at : it.at || 0, finished: !!fin[key] });
  };
  try { for (const rec of await local.list()) push({ source: "local", id: rec.id, title: rec.title || rec.name, poster: local.thumbURL(rec), sub: rec.folder || "My videos", dur: rec.duration || 0, at: rec.added }); } catch {}
  for (const e of S.later.list()) push({ source: e.source, id: e.id, title: e.title, poster: e.poster, sub: e.sub, year: e.year, ratio: e.ratio, at: e.at });
  for (const p of S.playlists.list()) for (const it of p.items) push({ ...it });
  for (const r of Object.values(resume)) if (r.source && r.id) push({ key: r.key, source: r.source, id: r.id, title: r.title, poster: r.poster, sub: r.sub });
  return smartCollections(out);
}

/* ------------------------------------------------ import / export (JSON) */

export function exportAllCollections() {
  const data = exportCollections(S.playlists.list());
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `FreeVideo collections ${new Date().toISOString().slice(0, 10)}.json`);
}
export async function importCollectionsFile() {
  const [f] = await pickFiles({ accept: ".json,application/json", multiple: false });
  if (!f) return false;
  const res = parseCollectionsImport(await f.text());
  if (res.errors.length) { toast(res.errors[0]); return false; }
  const m = mergeCollections(S.playlists.list(), res.collections);
  S.playlists.save(m.list);
  toast(`Imported: ${m.added} new, ${m.merged} merged` + (res.skipped ? `, ${res.skipped} skipped` : ""));
  return true;
}
const listText = (p) => p.name + "\n" + p.items.filter((it) => it.source !== "local" && it.source !== "jellyfin" && it.source !== "stream").slice(0, 40).map((it, i) => `${i + 1}. ${it.title} ${appURL(watchPath(it.source, it.id, it.ep))}`).join("\n");

export function collectionsPage() {
  const root = h("div.page");
  const smartBox = h("div.smart-box");
  smartItems().then((smart) => {
    if (!smart.length) return;
    smartBox.replaceChildren(h("div.section", h("h2", "Smart collections"), h("span.muted.small", "Made automatically from what you've saved and started")),
      h("div.cats.collections.smart", smart.map((c) => {
        const first = c.items.find((x) => x.poster && x.source !== "local");
        return h("a.cat.lib", { href: `#/collection/smart:${c.id}`, style: first && cssURL(first.poster) ? `--img:${cssURL(first.poster)}` : "--c:#0f766e" },
          h("span.cat-ic", vi(c.id === "in-progress" ? "history" : c.id === "short" ? "timer" : c.id === "unwatched" ? "watchLater" : "movie")), h("strong", c.title), h("span", c.items.length + " · " + c.desc));
      })));
  });
  const draw = () => {
    const l = S.playlists.list();
    root.replaceChildren(
      pageHead("Collections",
        h("button.btn.primary", { type: "button", onclick: async () => { const n = await promptDialog("New collection", { label: "Name", okLabel: "Create" }); if (n && n.trim()) { S.playlists.create(n.trim()); draw(); } } }, vi("playlistAdd"), "New collection"),
        h("button.icon-btn", { type: "button", "aria-label": "Import or export collections", title: "Import / export", onclick: (e) => menu(e.currentTarget, [
          { label: "Import collections (JSON)…", icon: "upload", onclick: async () => { if (await importCollectionsFile()) draw(); } },
          l.length ? { label: "Export all collections (JSON)", icon: "download", onclick: exportAllCollections } : null,
        ].filter(Boolean)) }, vi("more"))),
      smartBox,
      l.length ? h("div.section", h("h2", "Your collections")) : null,
      l.length ? h("div.cats.collections", l.map((p) => {
        const first = p.items.find((x) => x.poster);
        return h("a.cat.lib", { href: `#/collection/${p.id}`, style: first && cssURL(first.poster) ? `--img:${cssURL(first.poster)}` : "--c:#7a4dff" },
          h("span.cat-ic", vi("playlist")), h("strong", p.name), h("span", p.items.length + " video" + (p.items.length === 1 ? "" : "s")));
      })) : emptyBox("playlist", "No collections yet", "Make your own playlists: use “Save” on any video, or bring in an M3U playlist of your files. Collections play in order, shuffled or on a loop.",
        h("a.btn.primary", { href: "#/browse" }, vi("search"), "Find something to save"), h("a.btn.ghost", { href: "#/library" }, vi("folder"), "My videos")));
  };
  draw();
  return root;
}

function smartCollectionPage(sid) {
  const root = h("div.page", h("div.loading", h("div.spinner")));
  smartItems().then((all) => {
    const c = all.find((x) => x.id === sid);
    const back = h("a.icon-btn", { href: "#/collections", "aria-label": "Back to collections", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>' });
    if (!c) { root.replaceChildren(h("div.page-head", back, h("h1", "Smart collection")), emptyBox("playlist", "Nothing here right now", "This smart collection fills itself as you save and watch videos.")); return; }
    root.replaceChildren(
      h("div.page-head", back, h("h1", c.title), h("span.muted", c.items.length + " videos")),
      h("p.muted.small", c.desc + " · updates automatically"),
      h("div.row.wrap",
        h("button.btn.ghost", { type: "button", onclick: () => { const p = S.playlists.create(c.title, c.items.map((it) => ({ source: it.source, id: it.id, ep: it.ep || "", title: it.title || "", poster: it.source === "local" ? "" : it.poster || "", sub: it.sub || "" }))); toast(`Saved as “${p.name}”`); location.hash = `/collection/${p.id}`; } }, vi("playlistAdd"), "Save as a collection")),
      h("div.gap"),
      h("div.grid.vgrid", c.items.map((it) => tile({ ...it, ratio: it.ratio || "16/9" }, { progress: it.dur ? Math.min(1, (it.pos || 0) / it.dur) : 0 }))));
  });
  return root;
}

export function collectionPage({ id }) {
  if (String(id).startsWith("smart:")) return smartCollectionPage(String(id).slice(6));
  const root = h("div.page");
  const sel = new Set();
  let selecting = false;
  const draw = () => {
    const p = S.playlists.get(id);
    if (!p) { root.replaceChildren(emptyBox("playlist", "Collection not found", "It may have been deleted.", h("a.btn.primary", { href: "#/collections" }, "Collections"))); return; }
    const playAt = (i, shuffle) => {
      if (!p.items.length) return;
      if (shuffle != null) S.prefs.set("plShuffle", shuffle);
      const k = shuffle ? Math.floor(Math.random() * p.items.length) : i;
      const it = p.items[k];
      location.hash = watchHref(it.source, it.id, it.ep, `list=${encodeURIComponent(p.id)}&i=${k}`).slice(1);
    };
    root.replaceChildren(
      h("div.page-head", h("a.icon-btn", { href: "#/collections", "aria-label": "Back to collections", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>' }), h("h1", p.name),
        h("span.muted", p.items.length + " videos")),
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", disabled: !p.items.length, onclick: () => playAt(0, false) }, vi("play"), "Play all"),
        h("button.btn.ghost", { type: "button", disabled: !p.items.length, onclick: () => playAt(0, true) }, vi("shuffle"), "Shuffle"),
        h("button.btn.ghost", { type: "button", onclick: async () => { const n = await promptDialog("Rename collection", { value: p.name, label: "Name" }); if (n && n.trim()) { S.playlists.rename(p.id, n.trim()); draw(); } } }, vi("edit"), "Rename"),
        h("button.btn.ghost", { type: "button", onclick: async () => { if (await confirmDialog("Delete collection?", `“${p.name}” will be deleted. The videos themselves aren't affected.`, "Delete", true)) { S.playlists.remove(p.id); location.hash = "/collections"; } } }, vi("delete"), "Delete"),
        p.items.length ? h("button.btn.ghost" + (selecting ? ".on" : ""), { type: "button", "aria-pressed": String(selecting), onclick: () => { selecting = !selecting; sel.clear(); draw(); } }, vi("doneAll"), selecting ? "Done" : "Select") : null,
        h("button.icon-btn", { type: "button", "aria-label": "More", onclick: (e) => menu(e.currentTarget, [
          { label: "Send in FreeMessenger", icon: "chat", onclick: () => sendToMessenger({ text: "My FreeVideo collection: " + listText(p) }) },
          { label: "Share list…", icon: "share", onclick: () => shareOrCopy({ title: p.name, text: listText(p), url: "" }) },
          { label: "Export (JSON)", icon: "download", onclick: () => downloadBlob(new Blob([JSON.stringify(exportCollections([p]), null, 2)], { type: "application/json" }), p.name.replace(/[\\/:*?"<>|]+/g, " ") + ".json") },
        ]) }, vi("more"))),
      selecting ? h("div.bulk-bar", { role: "toolbar" },
        h("strong", sel.size ? `${sel.size} selected` : "Tick videos to select them"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { if (sel.size === p.items.length) sel.clear(); else p.items.forEach((_, i) => sel.add(i)); draw(); } }, sel.size === p.items.length ? "Select none" : "Select all"),
        h("button.btn.ghost.sm", { type: "button", disabled: !sel.size, onclick: (e) => menu(e.currentTarget, [
          ...S.playlists.list().filter((x) => x.id !== p.id).slice(0, 12).map((x) => ({ label: x.name, icon: "playlist", onclick: () => { [...sel].forEach((i) => S.playlists.add(x.id, p.items[i])); toast(`Copied ${sel.size} to “${x.name}”`); } })),
          { label: "New collection…", icon: "playlistAdd", onclick: async () => { const n = await promptDialog("New collection", { label: "Name", okLabel: "Create" }); if (n && n.trim()) { const x = S.playlists.create(n.trim(), []); [...sel].forEach((i) => S.playlists.add(x.id, p.items[i])); toast(`Copied to “${x.name}”`); } } },
        ]) }, vi("playlistAdd"), "Copy to…"),
        h("button.btn.ghost.sm", { type: "button", disabled: !sel.size, onclick: () => { let n = 0; [...sel].forEach((i) => { const it = p.items[i]; if (it.source !== "local" && !S.later.has(it.source, it.id)) { S.later.toggle(it); n++; } }); toast(`${n} added to Watch later`); } }, vi("watchLater"), "Watch later"),
        h("button.btn.ghost.sm.danger", { type: "button", disabled: !sel.size, onclick: () => { S.playlists.update(p.id, (x) => { x.items = x.items.filter((_, i) => !sel.has(i)); }); toast(`Removed ${sel.size}`); sel.clear(); draw(); } }, vi("delete"), "Remove")) : null,
      h("div.gap"),
      p.items.length ? h("div.list.episodes", p.items.map((it, i) => h("div.item.ep" + (selecting && sel.has(i) ? ".on" : ""),
        selecting ? h("input.sel-check", { type: "checkbox", checked: sel.has(i), "aria-label": "Select " + it.title, onchange: (e) => { if (e.target.checked) sel.add(i); else sel.delete(i); draw(); } }) : h("span.ep-n", String(i + 1)),
        h("a.thumb.wide", { href: "#", onclick: (e) => { e.preventDefault(); playAt(i); }, "aria-label": "Play " + it.title }, it.poster && it.source !== "local" ? h("img", { src: it.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[it.source]?.icon || "movie")),
        h("a.meta", { href: "#", onclick: (e) => { e.preventDefault(); playAt(i); } }, h("div.title", it.title), h("div.sub", [SOURCES[it.source]?.short, it.sub].filter(Boolean).join(" · "))),
        vbtn("arrowUp", "Move up", () => { S.playlists.move(p.id, i, i - 1); draw(); }),
        vbtn("arrowDown", "Move down", () => { S.playlists.move(p.id, i, i + 1); draw(); }),
        vbtn("close", "Remove", () => { S.playlists.removeAt(p.id, i); draw(); }))))
        : emptyBox("playlist", "Empty collection", "Use “Save” on any video to add it here.", h("a.btn.ghost", { href: "#/browse" }, "Browse")));
  };
  draw();
  return root;
}

/* ----------------------------------------------------------------- share */

// Share at a timestamp, with a QR code to open it on another device (made on
// this device, no external service).
export function shareDialog(info, t = 0) {
  const withTime = h("input", { type: "checkbox", checked: t > 5 });
  const link = h("input.input", { readonly: true, "aria-label": "Link" });
  const qr = h("div.qr");
  const update = () => {
    const url = appURL(watchPath(info.source, info.id, info.ep, withTime.checked ? t : 0));
    link.value = url;
    try { qr.innerHTML = qrSVG(url); } catch { qr.textContent = "Link too long for a QR code."; }
  };
  withTime.addEventListener("change", update);
  update();
  dialog({
    title: "Share",
    body: h("div.stack.share-box",
      h("p.muted.small", info.title),
      t > 5 ? h("label.row.setting", h("span.grow", "Start at " + fmt.time(t)), h("span.switch", withTime, h("i"))) : null,
      link, qr, h("p.muted.small.center", "Scan with a phone to keep watching there (same spot, if “Start at” is on).")),
    actions: [
      { label: sendLabel() === "Send to chat" ? "Send to chat" : "FreeMessenger", value: () => {
        // A video card (item page, or the player at "Start at"); text + link for what can't be a card.
        const card = videoCard(info, profiles.current(), withTime.checked && t > 5 ? t : 0);
        if (card) sendCard(card);
        else if (sendLabel() === "Send to chat") toast("This video can't be sent to a chat.");
        else sendToMessenger({ text: info.title + (withTime.checked && t > 5 ? ` (from ${fmt.time(t)})` : ""), url: link.value });
      } },
      { label: "Copy link", value: () => { navigator.clipboard && navigator.clipboard.writeText(link.value).then(() => toast("Link copied")).catch(() => toast("Couldn't copy")); } },
      { label: "Share…", primary: true, value: () => shareOrCopy({ title: info.title + " — FreeVideo", text: info.title, url: link.value }) },
    ],
  });
}

/* -------------------------------------------------------------- download */

export async function downloadDialog(r) {
  const { media, info } = r;
  const qs = media.qualities.filter((q) => q.kind === "file" && !q.transcode && !q.offline && q.url && !/\.m3u8/i.test(q.url));
  if (!qs.length) { toast("This video can't be downloaded."); return; }
  const st = await storageInfo();
  let pick = Math.max(0, qs.findIndex((q) => (q.height || 0) <= 480));
  const rows = h("div.list", qs.map((q, i) => h("label.item.dl-q", h("input", { type: "radio", name: "dlq", checked: i === pick, onchange: () => { pick = i; } }),
    h("div.meta", h("div.title", q.label), h("div.sub", q.size ? fmt.bytes(q.size) : "Size unknown")))));
  const ok = await dialog({
    title: "Download for offline",
    body: h("div.stack", h("p.muted.small", info.title), rows,
      h("p.muted.small", `Saved inside this browser on this device. Storage used: ${fmt.bytes(st.used)}${st.quota ? " of " + fmt.bytes(st.quota) : ""}${st.persisted ? " (protected from clean-up)" : ""}.`)),
    actions: [{ label: "Cancel", value: false }, { label: "Download", primary: true, value: true }],
  });
  if (!ok) return;
  const q = qs[pick];
  if (q.size && st.quota && st.used + q.size > st.quota * 0.95) { toast("Not enough browser storage for this file. Pick a smaller version or delete downloads."); return; }
  toast("Downloading… (see Downloads)", { action: "Open", onAction: () => { location.hash = "/downloads"; } });
  dl.start({
    key: media.key, source: info.source, id: info.id, ep: info.ep || "", title: info.title, sub: info.sub || "", poster: info.poster || "",
    href: watchHref(info.source, info.id, info.ep), itemHref: info.itemHref, terms: info.terms || [],
    quality: { url: q.url, downloadUrl: q.downloadUrl, label: q.label, height: q.height, size: q.size, mime: q.mime },
    subs: (media.subs || []).filter((s) => s.url).slice(0, 6).map((s) => ({ label: s.label, lang: s.lang, url: s.url, name: s.name })),
    kids: kidsAllowed(info.kidsItem || {}),
  });
}

