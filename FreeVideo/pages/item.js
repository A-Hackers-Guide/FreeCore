import { h, fmt, toast, pickFiles } from "../../core/core.js";
import { S, archiveItem, nasaItem, commonsItem, peertubeItem, locItem, watchHref, resumeKey, profiles } from "../ctx.js";
import { htmlToText } from "../sources/net.js";
import { externalHref } from "../safe.js";
import { collectionTitle } from "../sources/archive.js";
import * as local from "../local.js";
import { errorBox, emptyBox, vi, paragraphs, SOURCES } from "../ui.js";
import { itemMenu } from "./library.js";
import { addToCollection, shareDialog, downloadDialog, ratingButtons } from "./collections.js";
import { logButton } from "./diary.js";
import { addToQueue, canQueue } from "../queueui.js";
import { videoCard, sendCard, sendLabel, offerCard } from "../cards.js";
import { isPicking } from "../../core/messenger.js";

// Rate / Save to collection / Share (with QR) / Download for offline.
function moreActions(card, { download = true, ep = "" } = {}) {
  const info = { source: card.source, id: card.id, ep, title: card.title };
  return [
    canQueue(card) ? h("button.btn.ghost", { type: "button", title: "Plays after the video you're watching", onclick: () => addToQueue({ ...card, ep }, { next: true }) }, vi("next"), "Play next") : null,
    canQueue(card) ? h("button.btn.ghost", { type: "button", onclick: () => addToQueue({ ...card, ep }) }, vi("playlistAdd"), "Add to queue") : null,
    h("button.btn.ghost", { type: "button", onclick: (e) => addToCollection(e, { ...card, ep }) }, vi("playlistAdd"), "Save"),
    h("button.btn.ghost", { type: "button", onclick: () => shareDialog(info, 0) }, vi("share"), "Share"),
    sendButton(card),
    download ? h("button.btn.ghost", { type: "button", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { const { resolveMedia } = await import("./watch.js"); await downloadDialog(await resolveMedia(card.source, card.id, ep ? { ep } : {})); } catch (err) { toast(err.message || "Can't download this video."); } finally { b.disabled = false; }
    } }, vi("download"), "Download") : null,
    ratingButtons(resumeKey(card.source, card.id, ep)),
    logButton(card, ep),
  ];
}

// "Send in FreeMessenger" (a video card), or "Send to chat" while FreeMessenger
// is choosing. Hidden when the item can't be a card (cards.js cardBlocked).
function sendButton(card) {
  const make = () => videoCard(card, profiles.current());
  offerCard(make);
  if (!make()) return null;
  return h("button.btn" + (isPicking() ? ".primary" : ".ghost"), { type: "button", dataset: { card: "video" }, onclick: () => sendCard(make()) }, vi("chat"), sendLabel());
}

function laterButton(card) {
  const make = () => {
    const on = S.later.has(card.source, card.id);
    return h("button.btn.ghost", { type: "button", "aria-pressed": String(on), onclick: (e) => { const now = S.later.toggle(card); e.currentTarget.replaceWith(make()); toast(now ? "Added to Watch later" : "Removed from Watch later"); } },
      vi(on ? "check" : "watchLater"), on ? "In Watch later" : "Watch later");
  };
  return make();
}

function playButtons(source, id, ep) {
  const r = S.resume.get(resumeKey(source, id, ep));
  if (r && r.pos > 8) return [
    h("a.btn.primary", { href: watchHref(source, id, ep, "t=" + Math.floor(r.pos)) }, vi("play"), "Resume " + fmt.time(r.pos)),
    h("a.btn.ghost", { href: watchHref(source, id, ep, "t=0") }, vi("replay10"), "Start over"),
  ];
  return [h("a.btn.primary", { href: watchHref(source, id, ep) }, vi("play"), S.resume.watched(resumeKey(source, id, ep)) ? "Watch again" : "Play")];
}

function hero(item, { meta, actions, credit }) {
  const poster = h("div.poster.fit", { style: `--ratio:${item.ratio || "16/9"}` },
    item.poster ? [h("img.blur", { src: item.poster, alt: "", referrerpolicy: "no-referrer" }), h("img", { src: item.poster, alt: "", referrerpolicy: "no-referrer" })] : vi(SOURCES[item.source].icon));
  return h("div.hero", h("div.hero-in", poster, h("div.hero-text",
    h("span.badge", SOURCES[item.source].label),
    h("h1", item.title), meta ? h("div.muted", meta) : null, credit || null,
    h("div.row.wrap.actions", actions))));
}

export function itemPage({ source, id }) {
  if (source === "jellyfin") { location.replace(`#/server/item/${encodeURIComponent(id)}`); return h("div"); }
  const root = h("div.page.detail", h("div.loading", h("div.spinner")));
  const load = async () => {
    root.replaceChildren(h("div.loading", h("div.spinner")));
    try {
      if (source === "archive") root.replaceChildren(...await archiveDetail(id));
      else if (source === "nasa") root.replaceChildren(...await nasaDetail(id));
      else if (source === "commons") root.replaceChildren(...await commonsDetail(id));
      else if (source === "peertube") root.replaceChildren(...await peertubeDetail(id));
      else if (source === "local") root.replaceChildren(...await localDetail(id, load));
      else if (source === "loc") root.replaceChildren(...await locDetail(id));
      else if (source === "stream") { location.replace("#/stream"); return; }
      else root.replaceChildren(emptyBox("warning", "Unknown source", ""));
    } catch (e) {
      if (e.code === "notfound") root.replaceChildren(emptyBox("warning", "Not available", e.message || "This video wasn't found.", h("a.btn.ghost", { href: "#/" }, "Home")));
      else root.replaceChildren(errorBox(e, load));
    }
  };
  load();
  return root;
}

async function archiveDetail(id) {
  const { item, episodes } = await archiveItem(id);
  const card = { source: "archive", id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, item.creator].filter(Boolean).join(" · "), ratio: "16/9", type: item.type };
  const meta = [item.year, item.runtime ? fmt.duration(item.runtime) : "", episodes.length > 1 ? episodes.length + " videos" : "", item.creator].filter(Boolean).join(" · ");
  const out = [];
  if (!episodes.length) {
    out.push(hero(item, { meta, actions: [laterButton(card)] }), h("div.card.notice", vi("warning"), h("span", "This item has no video your browser can play (only formats like MPEG-2 or Ogg). You can still open it on archive.org.")));
  } else {
    const firstEp = episodes.length > 1 ? (episodes.find((e) => S.resume.get(resumeKey("archive", id, e.key))) || episodes[0]).key : "";
    out.push(hero(item, {
      meta,
      actions: [...playButtons("archive", id, firstEp), laterButton(card), ...moreActions(card, { download: episodes.length === 1 })],
      credit: h("div.credit.small", "Internet Archive", item.license ? [" · ", item.licenseUrl ? h("a", { href: externalHref(item.licenseUrl) || null, target: "_blank", rel: "noopener" }, item.license) : item.license] : " · Public domain / open collection",
        " · ", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "View on archive.org")),
    }));
  }
  const desc = htmlToText(item.description);
  if (desc) out.push(paragraphs(desc));
  const tags = [...item.collections.filter((c) => !/^(movies|fav-|stream_only)/.test(c)).slice(0, 3).map((c) => ({ label: collectionTitle(c), href: `#/browse/${encodeURIComponent(c)}` })),
    ...item.subjects.slice(0, 6).map((s) => ({ label: s, href: `#/search?q=${encodeURIComponent(s)}&src=archive` }))];
  if (tags.length) out.push(h("div.chips.wrap.tags", tags.map((t) => h("a.chip", { href: t.href }, t.label))));
  if (episodes.length > 1) {
    out.push(h("div.section", h("h2", "Episodes"), h("span.muted.small", episodes.length + " videos")),
      h("div.list.episodes", episodes.map((e, i) => {
        const key = resumeKey("archive", id, e.key);
        const prog = S.resume.progress(key);
        const seen = S.resume.watched(key);
        return h("a.item.ep", { href: watchHref("archive", id, e.key) },
          h("span.ep-n", String(i + 1)),
          h("div.meta", h("div.title", e.title), h("div.sub", [e.duration ? fmt.time(e.duration) : "", e.qualities[0] && e.qualities[0].height ? e.qualities[0].height + "p" : "", e.subs.length ? "Subtitles" : "", seen ? "Watched" : prog ? Math.round(prog * 100) + "% watched" : ""].filter(Boolean).join(" · ")),
            prog > 0.01 ? h("div.ep-prog", h("span", { style: { width: prog * 100 + "%" } })) : null),
          h("span.ep-play", vi(seen ? "check" : "play")));
      })));
  }
  return out;
}

async function nasaDetail(id) {
  const { item, episodes } = await nasaItem(id);
  const card = { source: "nasa", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9", type: "video" };
  const date = item.date ? new Date(item.date).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "";
  const ep = episodes[0];
  const out = [hero(item, {
    meta: [date, item.center ? "NASA " + item.center : ""].filter(Boolean).join(" · "),
    actions: ep.qualities.length ? [...playButtons("nasa", id, ""), laterButton(card), ...moreActions(card)] : [laterButton(card)],
    credit: h("div.credit.small", "NASA Image and Video Library", item.credit ? " · Credit: " + item.credit : "", " · ", h("a", { href: externalHref(item.licenseUrl) || null, target: "_blank", rel: "noopener" }, "Usage guidelines"), " · ",
      h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "View on images.nasa.gov")),
  })];
  if (!ep.qualities.length) out.push(h("div.card.notice", vi("warning"), h("span", "This NASA item has no MP4 file a browser can play.")));
  const desc = htmlToText(item.description);
  if (desc) out.push(paragraphs(desc));
  if (ep.subs.length) out.push(h("p.muted.small", "Captions: ", ...ep.subs.map((s, i) => [i ? ", " : "", h("a", { href: externalHref(s.url) || null, target: "_blank", rel: "noopener", download: s.name }, s.name)])));
  if (item.keywords.length) out.push(h("div.chips.wrap.tags", item.keywords.map((k) => h("a.chip", { href: `#/search?q=${encodeURIComponent(k)}&src=nasa` }, k))));
  return out;
}

async function locDetail(id) {
  const { item, episodes } = await locItem(id);
  const ep = episodes[0];
  const playable = !!(ep && (ep.qualities.length || ep.hls));
  const card = { source: "loc", id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, (item.genres || [])[0]].filter(Boolean).join(" · "), ratio: "4/3", type: "movie" };
  const out = [hero(item, {
    meta: [item.year, item.runtime ? fmt.time(item.runtime) : "", item.creator, item.medium].filter(Boolean).join(" · "),
    actions: playable ? [...playButtons("loc", id, ""), laterButton(card), ...moreActions(card, { download: ep.qualities.length > 0 })] : [laterButton(card)],
    credit: h("div.credit.small", "Library of Congress, National Screening Room · ", item.license, " · ", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "View on loc.gov")),
  })];
  if (!playable) out.push(h("div.card.notice", vi("warning"), h("span", "This item has no video file a browser can play.")));
  if (item.description) out.push(paragraphs(item.description));
  if (item.rights) out.push(h("p.muted.small", "Rights: " + item.rights.slice(0, 600)));
  const tags = [...new Set([...(item.genres || []), ...(item.subjects || [])])].slice(0, 12);
  if (tags.length) out.push(h("div.chips.wrap.tags", tags.map((k) => h("a.chip", { href: `#/search?q=${encodeURIComponent(k)}&src=loc` }, k))));
  return out;
}

async function commonsDetail(id) {
  const { item, episodes } = await commonsItem(id);
  const ep = episodes[0];
  const card = { source: "commons", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9", type: "video" };
  const out = [hero({ ...item, ratio: item.width && item.height ? `${item.width}/${item.height}` : "16/9" }, {
    meta: [item.year, ep.duration ? fmt.time(ep.duration) : "", item.width ? `${item.width}×${item.height}` : ""].filter(Boolean).join(" · "),
    actions: ep.qualities.length ? [...playButtons("commons", id, ""), laterButton(card), ...moreActions(card)] : [laterButton(card)],
    credit: h("div.credit.small", "Wikimedia Commons · ", item.licenseUrl ? h("a", { href: externalHref(item.licenseUrl) || null, target: "_blank", rel: "noopener" }, item.license) : item.license,
      item.credit ? " · " + item.credit : "", " · ", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "View on Commons")),
  })];
  if (!ep.qualities.length) out.push(h("div.card.notice", vi("warning"), h("span", "This file has no version your browser can play.")));
  if (item.description) out.push(paragraphs(item.description));
  if (item.attribution) out.push(h("p.muted.small", "Attribution: " + item.attribution));
  if (ep.subs.length) out.push(h("p.muted.small", "Subtitles: " + ep.subs.map((s) => s.label).join(", ")));
  if (item.categories && item.categories.length) out.push(h("div.chips.wrap.tags", item.categories.slice(0, 8).map((k) => h("a.chip", { href: `#/search?q=${encodeURIComponent(k)}&src=commons` }, k))));
  return out;
}

async function peertubeDetail(id) {
  const { item, episodes } = await peertubeItem(id);
  const ep = episodes[0];
  const card = { source: "peertube", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9", type: "video" };
  const playable = item.freeLicence && !item.live && (ep.qualities.length || ep.hls);
  const out = [hero(item, {
    meta: [item.channel, item.year, ep.duration ? fmt.time(ep.duration) : ""].filter(Boolean).join(" · "),
    actions: playable ? [...playButtons("peertube", id, ""), laterButton(card), ...moreActions(card, { download: ep.qualities.length > 0 })] : [laterButton(card)],
    credit: h("div.credit.small", "PeerTube · ", item.license, " · ", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "View on " + item.host)),
  })];
  if (!item.freeLicence) out.push(h("div.card.notice", vi("warning"), h("span", `This video isn't under a Creative Commons or public-domain licence, so FreeVideo doesn't play it. You can watch it on ${item.host}.`)));
  else if (item.live) out.push(h("div.card.notice", vi("warning"), h("span", "Live streams aren't supported yet.")));
  if (item.description) out.push(paragraphs(item.description));
  if (item.tags && item.tags.length) out.push(h("div.chips.wrap.tags", item.tags.slice(0, 10).map((k) => h("a.chip", { href: `#/search?q=${encodeURIComponent(k)}&src=peertube` }, k))));
  return out;
}

async function localDetail(id, reload) {
  const r = await local.get(id);
  if (!r) { const e = new Error("This video isn't in your library any more."); e.code = "notfound"; throw e; }
  const card = local.toCard(r);
  const avail = local.isAvailable(r);
  const meta = [r.duration ? fmt.time(r.duration) : "", r.width ? `${r.width}×${r.height}` : "", fmt.bytes(r.size)].filter(Boolean).join(" · ");
  const out = [hero({ ...card, ratio: "16/9" }, {
    meta,
    actions: [...(avail ? playButtons("local", id, "") : []),
      h("button.btn.ghost", { type: "button", onclick: (e) => addToCollection(e, { ...card, poster: "" }) }, vi("playlistAdd"), "Save"),
      h("button.btn.ghost", { type: "button", onclick: (e) => itemMenu(e, r, (gone) => gone ? (location.hash = "/library") : reload()) }, vi("more"), "More")],
    credit: h("div.credit.small", r.folder ? "Folder: " + r.folder + " · " : "", "Added " + fmt.ago(r.added), " · stays on this device"),
  })];
  if (!avail) out.push(h("div.card.notice", vi("link"), h("span", "This file isn't linked any more (it was too large to keep a copy). Use More → Re-link file to pick it again.")));
  else if (r.playable === false) out.push(h("div.card.notice", vi("warning"), h("span", "Your browser couldn't read this file's video format, so it may not play here. MP4 (H.264) and WebM play everywhere; MKV and HEVC depend on the browser.")));
  const subs = r.subs || [];
  out.push(h("div.section", h("h2", "Subtitles")),
    subs.length ? h("div.list", subs.map((s) => h("div.item", h("div.thumb", vi("subtitles")), h("div.meta", h("div.title", s.label), h("div.sub", s.name)),
      h("button.btn.sm.ghost", { type: "button", onclick: async () => { await local.update(id, { subs: subs.filter((x) => x !== s) }); reload(); } }, "Remove"))))
      : h("p.muted", "None yet. Files with the same name as the video (.srt, .vtt, .ass) are added automatically."),
    h("div.row", h("button.btn.ghost", { type: "button", onclick: async () => { const [f] = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa", multiple: false }); if (f) { await local.addSubtitle(id, f); toast("Subtitles added."); reload(); } } }, vi("add"), "Add subtitle file")));
  return out;
}
