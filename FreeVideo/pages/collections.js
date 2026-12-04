// Collections (playlists), plus the small dialogs shared by the watch and
// details pages: save to collection, share at a timestamp (with QR code),
// download for offline, thumbs up/down.
import { h, fmt, toast, menu, dialog, promptDialog, confirmDialog, haptic, storageInfo, shareOrCopy } from "../../core/core.js";
import { S, appURL, watchPath, watchHref } from "../ctx.js";
import * as dl from "../downloads.js";
import { qrSVG } from "../qr.js";
import { kidsAllowed } from "../recs.js";
import { emptyBox, vi, vbtn, pageHead, SOURCES } from "../ui.js";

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

export function collectionsPage() {
  const root = h("div.page");
  const draw = () => {
    const l = S.playlists.list();
    root.replaceChildren(
      pageHead("Collections", h("button.btn.primary", { type: "button", onclick: async () => { const n = await promptDialog("New collection", { label: "Name", okLabel: "Create" }); if (n && n.trim()) { S.playlists.create(n.trim()); draw(); } } }, vi("playlistAdd"), "New collection")),
      l.length ? h("div.cats.collections", l.map((p) => {
        const first = p.items.find((x) => x.poster);
        return h("a.cat.lib", { href: `#/collection/${p.id}`, style: first ? `--img:url("${String(first.poster).replace(/"/g, "%22")}")` : "--c:#7a4dff" },
          h("span.cat-ic", vi("playlist")), h("strong", p.name), h("span", p.items.length + " video" + (p.items.length === 1 ? "" : "s")));
      })) : emptyBox("playlist", "No collections yet", "Make your own playlists: use “Save” on any video. Collections play in order, shuffled or on a loop."));
  };
  draw();
  return root;
}

export function collectionPage({ id }) {
  const root = h("div.page");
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
        h("button.btn.ghost", { type: "button", onclick: async () => { if (await confirmDialog("Delete collection?", `“${p.name}” will be deleted. The videos themselves aren't affected.`, "Delete", true)) { S.playlists.remove(p.id); location.hash = "/collections"; } } }, vi("delete"), "Delete")),
      h("div.gap"),
      p.items.length ? h("div.list.episodes", p.items.map((it, i) => h("div.item.ep",
        h("span.ep-n", String(i + 1)),
        h("a.thumb.wide", { href: "#", onclick: (e) => { e.preventDefault(); playAt(i); }, "aria-label": "Play " + it.title }, it.poster && it.source !== "local" ? h("img", { src: it.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[it.source]?.icon || "movie")),
        h("a.meta", { href: "#", onclick: (e) => { e.preventDefault(); playAt(i); } }, h("div.title", it.title), h("div.sub", [SOURCES[it.source]?.short, it.sub].filter(Boolean).join(" · "))),
        vbtn("arrowUp", "Move up", () => { S.playlists.move(p.id, i, i - 1); draw(); }),
        vbtn("arrowDown", "Move down", () => { S.playlists.move(p.id, i, i + 1); draw(); }),
        vbtn("close", "Remove", () => { S.playlists.removeAt(p.id, i); draw(); }))))
        : emptyBox("playlist", "Empty collection", "Use “Save” on any video to add it here."));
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

