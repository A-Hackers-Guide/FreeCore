// The watch page: player + info + episode list, for every source.
import { h, fmt, toast, uid } from "../../core/core.js";
import { S, prefs, jf, jfInfo, archiveItem, nasaItem, shareItem, watchHref, resumeKey, nav } from "../ctx.js";
import { chooseQuality, fallbackQuality, MIN_RESUME } from "../state.js";
import { getText, htmlToText } from "../sources/net.js";
import * as local from "../local.js";
import { Player } from "../player.js";
import { errorBox, emptyBox, vi, paragraphs } from "../ui.js";

const prefOpts = () => ({ quality: prefs.get("quality"), dataSaver: prefs.get("dataSaver") });

// -> { media, info, list, next, prev, jfReport }
async function resolve(source, id, query) {
  if (source === "archive") return resolveArchive(id, query);
  if (source === "nasa") return resolveNasa(id);
  if (source === "local") return resolveLocal(id);
  if (source === "jellyfin") return resolveJellyfin(id);
  const e = new Error("Unknown source."); e.code = "notfound"; throw e;
}

async function resolveArchive(id, query) {
  const { item, episodes } = await archiveItem(id);
  if (!episodes.length) { const e = new Error("This item has no video your browser can play."); e.code = "notfound"; throw e; }
  let i = query.ep ? episodes.findIndex((e) => e.key === query.ep) : 0;
  if (i < 0) i = 0;
  const ep = episodes[i];
  const multi = episodes.length > 1;
  const key = resumeKey("archive", id, multi ? ep.key : "");
  const media = {
    key, title: multi ? ep.title : item.title, subtitle: multi ? item.title : [item.year, item.creator].filter(Boolean).join(" · "),
    poster: item.poster, sourceLabel: "Internet Archive",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file" })),
    qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, auto: s.auto, name: s.name, load: () => getText(s.url) })),
    duration: ep.duration || (multi ? 0 : item.runtime),
    hasNext: i < episodes.length - 1, hasPrev: i > 0,
    errorHint: "Some uploads use codecs browsers can't play.",
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
  };
  const href = (e) => watchHref("archive", id, multi ? e.key : "");
  return {
    media,
    info: { source: "archive", id, ep: multi ? ep.key : "", title: media.title, sub: multi ? item.title : media.subtitle, poster: item.poster, itemHref: `#/item/archive/${encodeURIComponent(id)}`,
      card: { source: "archive", id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, item.creator].filter(Boolean).join(" · "), ratio: "16/9" },
      meta: [item.year, ep.duration ? fmt.time(ep.duration) : "", item.license || "Public domain / open collection"].filter(Boolean).join(" · "),
      description: htmlToText(item.description), credit: h("a", { href: item.pageUrl, target: "_blank", rel: "noopener" }, "Internet Archive") },
    list: multi ? episodes.map((e, k) => ({ title: e.title, href: href(e), current: k === i, n: k + 1, sub: e.duration ? fmt.time(e.duration) : "", progress: S.resume.progress(resumeKey("archive", id, e.key)), watched: S.resume.watched(resumeKey("archive", id, e.key)) })) : null,
    listTitle: "Episodes",
    next: i < episodes.length - 1 ? { href: href(episodes[i + 1]), title: episodes[i + 1].title, poster: item.poster } : null,
    prev: i > 0 ? { href: href(episodes[i - 1]) } : null,
  };
}

async function resolveNasa(id) {
  const { item, episodes } = await nasaItem(id);
  const ep = episodes[0];
  if (!ep.qualities.length) { const e = new Error("This NASA item has no MP4 file a browser can play."); e.code = "notfound"; throw e; }
  const hint = "NASA's caption files can't be read by web pages (their server doesn't allow it). Download the file (link below the player) and use “Load subtitle file…”.";
  const media = {
    key: resumeKey("nasa", id), title: item.title, subtitle: ["NASA", item.center, item.year].filter(Boolean).join(" · "), poster: item.poster, sourceLabel: "NASA",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file" })), qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: () => getText(s.url), failHint: hint })),
    subNote: ep.subs.length ? hint : "", duration: 0, hasNext: false, hasPrev: false,
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
  };
  return {
    media,
    info: { source: "nasa", id, ep: "", title: item.title, sub: media.subtitle, poster: item.poster, itemHref: `#/item/nasa/${encodeURIComponent(id)}`,
      card: { source: "nasa", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9" },
      meta: [item.date ? new Date(item.date).toLocaleDateString() : "", "Public domain (NASA)"].filter(Boolean).join(" · "),
      description: htmlToText(item.description), credit: h("a", { href: item.pageUrl, target: "_blank", rel: "noopener" }, "NASA Image and Video Library"),
      captions: ep.subs },
  };
}

async function resolveLocal(id) {
  const rec = await local.get(id);
  if (!rec) { const e = new Error("This video isn't in your library any more."); e.code = "notfound"; throw e; }
  const url = await local.urlFor(rec); // may throw { code: "permission" | "missing" }
  const all = await local.list();
  const sib = all.filter((r) => (r.folder || "") === (rec.folder || "")).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const i = sib.findIndex((r) => r.id === id);
  const href = (r) => watchHref("local", r.id);
  const media = {
    key: resumeKey("local", id), title: rec.title, subtitle: rec.folder || "My videos", poster: local.thumbURL(rec), sourceLabel: "My videos", local: true,
    qualities: [{ label: rec.height ? `${rec.height}p · original file` : "Original file", url, kind: "file", mime: rec.type }], qualityIndex: 0,
    subs: (rec.subs || []).map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: async () => s.vtt })),
    duration: rec.duration || 0, hasNext: i >= 0 && i < sib.length - 1, hasPrev: i > 0,
    errorHint: "MP4 (H.264/AAC) and WebM play in every browser; MKV, HEVC, AVI or WMV files may not.",
  };
  return {
    media,
    info: { source: "local", id, ep: "", title: rec.title, sub: rec.folder || "", poster: "", itemHref: `#/item/local/${encodeURIComponent(id)}`, card: { ...local.toCard(rec), poster: "" },
      meta: [rec.duration ? fmt.time(rec.duration) : "", rec.width ? `${rec.width}×${rec.height}` : "", fmt.bytes(rec.size)].filter(Boolean).join(" · "), description: "", credit: null, noShare: true },
    list: sib.length > 1 ? sib.slice(Math.max(0, i - 20), i + 30).map((r) => ({ title: r.title, href: href(r), current: r.id === id, sub: r.duration ? fmt.time(r.duration) : "", thumb: local.thumbURL(r), progress: S.resume.progress(resumeKey("local", r.id)), watched: S.resume.watched(resumeKey("local", r.id)) })) : null,
    listTitle: "In this folder",
    next: media.hasNext ? { href: href(sib[i + 1]), title: sib[i + 1].title, poster: local.thumbURL(sib[i + 1]) } : null,
    prev: media.hasPrev ? { href: href(sib[i - 1]) } : null,
    onSubFile: (file) => local.addSubtitle(id, file).catch(() => {}),
  };
}

async function resolveJellyfin(id) {
  const c = jf();
  if (!c) { const e = new Error("Connect your Jellyfin server first."); e.code = "noserver"; throw e; }
  const it = await c.item(id);
  if (!it.playable) { location.replace(`#/server/item/${id}`); const e = new Error("redirect"); e.code = "redirect"; throw e; }
  const ms = (it.mediaSources && it.mediaSources[0]) || { id: it.id, streams: [], container: "" };
  const playSessionId = uid() + uid();
  const audio = ms.streams.filter((s) => s.type === "Audio");
  let audioIdx = (audio.find((s) => s.isDefault) || audio[0] || {}).index;
  const nativeHls = !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl");
  const v = ms.streams.find((s) => s.type === "Video");
  const opts = (bitrate, maxHeight) => ({ mediaSourceId: ms.id, playSessionId, bitrate, maxHeight, audioStreamIndex: audioIdx });
  const tq = (label, bitrate, maxHeight) => nativeHls
    ? { label, kind: "file", rank: 1, height: maxHeight, get url() { return c.hlsURL(it.id, opts(bitrate, maxHeight)); }, transcode: true }
    : { label, kind: "restart", rank: 1, height: maxHeight, url: "", restartAt: (t) => c.transcodeURL(it.id, { ...opts(bitrate, maxHeight), startSec: t }), transcode: true };
  const qualities = [
    { label: "Original" + (v && v.height ? ` · ${v.height}p` : "") + (ms.container ? ` · ${ms.container.toUpperCase()}` : ""), kind: "file", rank: 0, height: v ? v.height : 0, url: c.streamURL(it.id, { mediaSourceId: ms.id, playSessionId }), size: ms.size },
    tq("Converted · 1080p (20 Mbps)", 20e6, 1080),
    tq("Converted · 1080p (8 Mbps)", 8e6, 1080),
    tq("Converted · 720p (4 Mbps)", 4e6, 720),
    tq("Converted · 480p (1.5 Mbps)", 1.5e6, 480),
  ];
  const low = prefs.get("dataSaver") || prefs.get("quality") === "low";
  const media = {
    key: resumeKey("jellyfin", id), title: it.type === "Episode" ? it.title : it.title,
    subtitle: it.type === "Episode" ? `${it.seriesName} · ${it.epLabel}` : [it.year, it.official].filter(Boolean).join(" · "),
    poster: it.backdrop || it.poster, sourceLabel: (jfInfo() || {}).serverName || "My server",
    qualities, qualityIndex: low ? 4 : 0, duration: it.runtime,
    subs: ms.streams.filter((s) => s.type === "Subtitle" && s.isText).map((s) => ({ label: s.title, lang: s.lang, name: s.title + ".vtt", load: () => getText(c.subtitleURL(it.id, ms.id, s.index)) })),
    errorHint: "The server can convert it for your browser; pick a “Converted” quality.",
    // direct play failed -> fall back to the server converting it
    onError: (qi, code, tried) => { for (const k of [2, 3, 4, 1]) if (!tried.has(k)) return k; return -1; },
    audioNote: audio.length <= 1 ? "This video has a single audio track." : "",
  };
  if (audio.length > 1) {
    media.audio = audio.map((s) => ({ label: s.title, index: s.index, on: s.index === audioIdx, select: () => {
      audioIdx = s.index;
      media.audio.forEach((a) => { a.on = a.index === audioIdx; });
      const p = nav.player;
      if (!p) return;
      // The browser can't switch tracks inside a direct stream; the server converts with the chosen track.
      p.setSource(p.qi === 0 ? 2 : p.qi, p.time, true);
      p.flash("audiotrack", s.title, 1800);
    } }));
  }
  let list = null, next = null, prev = null;
  if (it.type === "Episode" && it.seriesId) {
    try {
      const eps = await c.episodes(it.seriesId);
      const i = eps.findIndex((e) => e.id === it.id);
      if (i >= 0) {
        if (i < eps.length - 1) next = { href: watchHref("jellyfin", eps[i + 1].id), title: `${eps[i + 1].epLabel} · ${eps[i + 1].title}`, poster: eps[i + 1].poster };
        if (i > 0) prev = { href: watchHref("jellyfin", eps[i - 1].id) };
        list = eps.filter((e) => e.seasonId === it.seasonId).map((e) => ({ title: `${e.index ?? ""}. ${e.title}`, href: watchHref("jellyfin", e.id), current: e.id === it.id, sub: e.runtime ? fmt.duration(e.runtime) : "", thumb: e.poster, progress: Math.max(e.progress || 0, S.resume.progress(resumeKey("jellyfin", e.id))), watched: e.played }));
      }
    } catch {}
  }
  media.hasNext = !!next; media.hasPrev = !!prev;
  // Progress reporting back to the server.
  let lastReport = 0, started = false;
  const base = () => ({ itemId: it.id, mediaSourceId: ms.id, playSessionId, audioStreamIndex: audioIdx, method: nav.player && nav.player.qi > 0 ? "Transcode" : "DirectPlay" });
  const jfReport = {
    start(pos) { started = true; c.reportStart({ ...base(), positionSec: pos }).catch(() => {}); },
    progress(pos, paused, force) {
      if (!started) return;
      const now = Date.now();
      if (!force && now - lastReport < 10000) return;
      lastReport = now;
      c.reportProgress({ ...base(), positionSec: pos, paused, event: paused ? "Pause" : "TimeUpdate" }).catch(() => {});
    },
    stop(pos) { if (!started) return; started = false; c.reportStopped({ ...base(), positionSec: pos }).catch(() => {}); },
  };
  return {
    media, jfReport, serverPos: it.position || 0,
    info: { source: "jellyfin", id, ep: "", title: it.title, sub: media.subtitle, poster: it.poster, itemHref: `#/server/item/${id}`,
      card: { ...it }, meta: [it.year, it.runtime ? fmt.duration(it.runtime) : "", it.official].filter(Boolean).join(" · "), description: it.description,
      credit: h("span", "Streaming from " + ((jfInfo() || {}).serverName || "your server")), noShare: true },
    list, listTitle: "Episodes", next, prev,
  };
}

/* ---------------------------------------------------------------- page */

export function watchPage({ source, id }, query, isCurrent) {
  const stage = h("div.watch-stage", h("div.vp.vp-loading", h("div.spinner")));
  const infoBox = h("div.watch-info");
  const side = h("aside.watch-side");
  const root = h("div.watch-page", h("div.watch-main", stage, infoBox), side);
  document.documentElement.classList.toggle("theater", !!prefs.get("theater"));

  const fail = (e) => {
    if (e.code === "redirect") return;
    let box;
    if (e.code === "permission" && e.dir) {
      box = emptyBox("lock", "Allow access to your folder", `The browser needs your permission again to read “${e.dir.name}”.`,
        h("button.btn.primary", { type: "button", onclick: async () => { try { if ((await local.dirPermission(e.dir, true)) === "granted") { local.refreshMissingThumbs(); start(); } } catch (er) { toast(er.message); } } }, vi("lock"), "Allow access"));
    } else if (e.code === "permission-file") {
      box = emptyBox("lock", "Allow access to this file", e.message, h("button.btn.primary", { type: "button", onclick: () => start() }, "Allow access"));
    } else if (e.code === "missing") {
      box = emptyBox("link", "File not available", e.message, h("a.btn.primary", { href: `#/item/local/${encodeURIComponent(id)}` }, "Open details"));
    } else if (e.code === "noserver") {
      box = emptyBox("server", "No server connected", e.message, h("a.btn.primary", { href: "#/server" }, "Connect a server"));
    } else if (e.code === "notfound") {
      box = emptyBox("warning", "Can't play this", e.message, h("a.btn.ghost", { href: "#/" }, "Home"));
    } else {
      box = errorBox(e, () => start());
    }
    stage.replaceChildren(h("div.watch-msg", box));
  };

  async function start() {
    stage.replaceChildren(h("div.vp.vp-loading", h("div.spinner")));
    let r;
    try { r = await resolve(source, id, query); }
    catch (e) { if (isCurrent()) fail(e); return; }
    if (!isCurrent()) return;
    mount(r);
  }

  function mount(r) {
    const { media, info } = r;
    let started = false;
    const saveInfo = { source: info.source, id: info.id, title: info.title, sub: info.sub, poster: info.source === "local" ? "" : info.poster, href: watchHref(info.source, info.id, info.ep), itemHref: info.itemHref };
    const player = new Player({
      prefs,
      onProgress: (t, d, force, final) => {
        if (!started) return;
        S.resume.save(media.key, t, d, saveInfo);
        if (r.jfReport) { if (final) r.jfReport.stop(t); else r.jfReport.progress(t, player.v.paused, force); }
      },
      onEnded: () => {
        S.resume.save(media.key, player.duration, player.duration, saveInfo);
        if (r.jfReport) r.jfReport.stop(player.duration);
        if (player.v.loop) return;
        if (r.next) player.showUpNext(r.next, prefs.get("autoplayNext") ? 5 : 0, () => location.replace(r.next.href), () => { player.seekTo(0); player.play(); });
        else player.showEnded(() => { player.seekTo(0); player.play(); });
      },
      onClose: () => { location.hash = nav.lastPage && !nav.lastPage.startsWith("/watch") ? nav.lastPage : info.itemHref.slice(1); },
      onNext: () => r.next && location.replace(r.next.href),
      onPrev: () => r.prev && location.replace(r.prev.href),
      onTheater: (on) => document.documentElement.classList.toggle("theater", on),
      onSubFile: r.onSubFile,
    });
    nav.player = player;
    document.title = info.title + " — FreeVideo";
    player.v.addEventListener("playing", () => {
      if (!started) {
        started = true;
        S.history.add({ key: media.key, ...saveInfo });
        if (r.jfReport) r.jfReport.start(player.time);
      }
    });
    stage.replaceChildren(player.el);

    // Resume: explicit ?t= wins, then the saved local position, then the server's.
    const entry = S.resume.get(media.key);
    let askResume = 0, startAt = 0;
    if (query.t != null && query.t !== "") startAt = Math.max(0, +query.t || 0);
    else if (entry && entry.pos > MIN_RESUME) askResume = Math.max(entry.pos, r.serverPos || 0);
    else if (r.serverPos > MIN_RESUME) askResume = r.serverPos;
    player.load(media, { startAt, askResume, autoplay: true });
    if (startAt === 0 && query.t != null) S.resume.remove(media.key);

    drawInfo(r);
    drawSide(r);
    player.el.focus({ preventScroll: true });
  }

  function drawInfo(r) {
    const { info } = r;
    const laterOn = () => S.later.has(info.card.source, info.card.id);
    const laterBtn = h("button.btn.ghost.sm", { type: "button", onclick: () => { const on = S.later.toggle(info.card); laterBtn.replaceChildren(vi(on ? "check" : "watchLater"), on ? "In Watch later" : "Watch later"); toast(on ? "Added to Watch later" : "Removed from Watch later"); } },
      vi(laterOn() ? "check" : "watchLater"), laterOn() ? "In Watch later" : "Watch later");
    const desc = info.description ? paragraphs(info.description, "desc clamp") : null;
    if (desc) desc.addEventListener("click", () => desc.classList.toggle("clamp"));
    infoBox.replaceChildren(
      h("h1.watch-title", info.title),
      h("div.watch-meta.muted", [...new Set([info.sub, info.meta].filter(Boolean).join(" · ").split(" · "))].join(" · ")),
      h("div.row.wrap.watch-actions",
        laterBtn,
        info.noShare ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => shareItem(info.source, info.id, info.title, info.ep) }, vi("share"), "Share"),
        h("a.btn.ghost.sm", { href: info.itemHref }, vi("info"), "Details"),
        info.credit ? h("span.muted.small.watch-credit", "Source: ", info.credit) : null),
      info.captions && info.captions.length ? h("p.muted.small", "Caption file" + (info.captions.length > 1 ? "s" : "") + ": ",
        ...info.captions.map((s, k) => [k ? ", " : "", h("a", { href: s.url, target: "_blank", rel: "noopener", download: s.name }, s.name)]), " — download, then use Subtitles → Load subtitle file…") : null,
      desc);
  }

  function drawSide(r) {
    if (!r.list || !r.list.length) {
      side.hidden = true;
      root.classList.add("no-side");
      return;
    }
    side.hidden = false;
    const cur = h("div.list.episodes.compact", r.list.map((e) => h("a.item.ep" + (e.current ? ".on" : ""), { href: e.href, "aria-current": e.current ? "true" : null, onclick: (ev) => { ev.preventDefault(); location.replace(e.href); } },
      e.thumb ? h("div.thumb.wide", h("img", { src: e.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), e.progress > 0.01 ? h("span.prog", { style: { width: e.progress * 100 + "%" } }) : null) : h("span.ep-n", String(e.n || "")),
      h("div.meta", h("div.title", e.title), h("div.sub", [e.current ? "Now playing" : "", e.sub, e.watched ? "Watched" : e.progress > 0.01 ? Math.round(e.progress * 100) + "%" : ""].filter(Boolean).join(" · "))))));
    side.replaceChildren(h("div.section", h("h2", r.listTitle || "Up next"), r.next ? h("span.muted.small", prefs.get("autoplayNext") ? "Autoplay on" : "Autoplay off") : null), cur);
    const on = cur.querySelector(".on");
    if (on) requestAnimationFrame(() => { cur.scrollTop = on.offsetTop - cur.offsetTop - 40; });
  }

  start();
  return root;
}
