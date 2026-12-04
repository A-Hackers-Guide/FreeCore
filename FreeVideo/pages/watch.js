// The watch page: player + info + episode list, for every source.
import { h, fmt, toast, uid, dialog, device, haptic, storageInfo, downloadBlob, pickFiles, syncIdFrom } from "../../core/core.js";
import { S, prefs, jf, jfInfo, archiveItem, nasaItem, commonsItem, peertubeItem, locItem, shareItem, watchHref, watchPath, resumeKey, nav, appURL, isKids, profiles } from "../ctx.js";
import * as streams from "../streams.js";
import { hasMSE, canNativeHls } from "../hlsplay.js";
import { chaptersFromText } from "../learn.js";
import { nowNext, streamKind, playableStreamURL } from "../m3u.js";
import { externalHref, routeHref } from "../safe.js";
import { guardPlayer, markAutoNext } from "../wbguard.js";
import { session as party, partyDialog, applySyncedStart } from "../party.js";
import { learnPanel } from "../learnpanel.js";
import { toolsDialog } from "../tools.js";
import { logDialog, logButton } from "./diary.js";
import { clipDialog } from "./studio.js";
import { registerPlayerCommands } from "../commands.js";
import { chooseQuality, fallbackQuality, MIN_RESUME } from "../state.js";
import { getText, htmlToText } from "../sources/net.js";
import { corsURL, thumbURL as archiveThumb } from "../sources/archive.js";
import { channelById, channelsFor, programAt, upNext, neighborChannel, channelNumber } from "../channels.js";
import { liveResync } from "../robust.js";
import { ratingAllowed } from "../recs.js";
import { parseEpisode, showKey, epCmp, epLabel } from "../ownmedia.js";
import { companionDialog } from "../companion.js";
import { buildMarksFile, parseMarksFile } from "../marks.js";
import * as local from "../local.js";
import * as dl from "../downloads.js";
import { termsOf, kidsAllowed } from "../recs.js";
import { parseTimeParam } from "../logic.js";
import { Player } from "../player.js";
import { queuedNext, queueHref } from "../queueui.js";
import { queueKey } from "../queue.js";
import { readEmbeddedChapters } from "../chapfile.js";
import { errorBox, emptyBox, vi, vbtn, paragraphs } from "../ui.js";
import { addToCollection, shareDialog, downloadDialog, ratingButtons } from "./collections.js";
import { syncedAt, videoCard, offerCard } from "../cards.js";
import { offerJoin } from "../livesync.js";

const prefOpts = () => ({ quality: prefs.get("quality"), dataSaver: prefs.get("dataSaver") || device.lowEnd });
const notFound = (msg) => { const e = new Error(msg); e.code = "notfound"; return e; };

// -> { media, info, list, next, prev, jfReport }
async function resolve(source, id, query) {
  if (source === "archive") return resolveArchive(id, query);
  if (source === "nasa") return resolveNasa(id);
  if (source === "commons") return resolveCommons(id);
  if (source === "peertube") return resolvePeertube(id);
  if (source === "local") return resolveLocal(id);
  if (source === "jellyfin") return resolveJellyfin(id);
  if (source === "loc") return resolveLoc(id);
  if (source === "stream") return resolveStream(id);
  if (source === "channel") return resolveChannel(id);
  throw notFound("Unknown source.");
}

// Puts a downloaded copy first (plays offline, CORS-clean for boost/screenshots).
async function withOffline(r) {
  const rec = await dl.get(r.media.key).catch(() => null);
  if (!rec) return r;
  const url = await dl.blobURL(r.media.key);
  if (!url) return r;
  r.media.qualities = [{ label: "Downloaded · " + (rec.label || "offline"), url, kind: "file", rank: -1, height: rec.height || 0, size: rec.size, offline: true }, ...r.media.qualities];
  r.media.qualityIndex = 0;
  r.media.cors = true;
  r.media.local = true; // thumbnails from the file itself
  const onErr = r.media.onError;
  r.media.onError = (qi, code, tried) => (onErr ? (() => { const x = onErr(qi - 1, code, new Set([...tried].map((t) => t - 1))); return x >= 0 ? x + 1 : -1; })() : -1);
  if (rec.subs && rec.subs.length && !(r.media.subs || []).length) r.media.subs = rec.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: async () => s.text }));
  r.info.offline = true;
  // Smart downloads : finishing a downloaded episode fetches the next one.
  if (prefs.get("smartDownloads") && r.next) r.offlineNext = () => smartNext(r, rec);
  return r;
}
async function smartNext(r, rec) {
  try {
    const m = r.next.href.match(/^#\/watch\/([^/]+)\/([^?]+)(?:\?(.*))?$/);
    if (!m) return;
    const q = Object.fromEntries(new URLSearchParams(m[3] || ""));
    const nr = await resolve(m[1], decodeURIComponent(m[2]), q);
    if (await dl.get(nr.media.key)) return;
    const qs = nr.media.qualities.filter((x) => x.kind === "file" && !x.transcode && x.url && !/\.m3u8/i.test(x.url));
    if (!qs.length) return;
    const want = rec.height || 480;
    const pick = qs.slice().sort((a, b) => Math.abs((a.height || want) - want) - Math.abs((b.height || want) - want))[0];
    const st = await storageInfo();
    if (pick.size && st.quota && st.used + pick.size > st.quota * 0.9) { toast("Smart downloads: not enough storage for the next episode."); return; }
    const info = nr.info;
    dl.start({ key: nr.media.key, source: info.source, id: info.id, ep: info.ep || "", title: info.title, sub: info.sub || "", poster: info.poster || "",
      href: watchHref(info.source, info.id, info.ep), itemHref: info.itemHref, terms: info.terms || [],
      quality: { url: pick.url, downloadUrl: pick.downloadUrl, label: pick.label, height: pick.height, size: pick.size, mime: pick.mime },
      subs: (nr.media.subs || []).filter((x) => x.url).slice(0, 6).map((x) => ({ label: x.label, lang: x.lang, url: x.url, name: x.name })),
      kids: kidsAllowed(info.kidsItem || {}) });
    toast("Smart downloads: getting the next episode", { action: "Downloads", onAction: () => { location.hash = "/downloads"; } });
    if (prefs.get("smartDelete")) { await dl.remove(r.media.key); toast("Smart downloads: removed the episode you finished."); }
  } catch {}
}
// No network and no metadata: play straight from the download.
async function resolveOfflineOnly(source, id, query) {
  const key = resumeKey(source, id, query.ep || "");
  const rec = await dl.get(key);
  if (!rec) return null;
  const url = await dl.blobURL(key);
  return {
    media: { key, title: rec.title, subtitle: rec.sub || "", poster: rec.poster || "", sourceLabel: "Downloaded", cors: true, local: true,
      qualities: [{ label: "Downloaded · " + (rec.label || ""), url, kind: "file", rank: 0 }], qualityIndex: 0,
      subs: (rec.subs || []).map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: async () => s.text })), duration: 0, hasNext: false, hasPrev: false },
    info: { source, id, ep: query.ep || "", title: rec.title, sub: rec.sub || "", poster: rec.poster || "", itemHref: rec.itemHref || "#/downloads",
      card: { source, id, title: rec.title, poster: rec.poster, sub: rec.sub }, meta: "Downloaded · plays offline", description: "", offline: true, terms: rec.terms || [] },
  };
}

async function resolveArchive(id, query) {
  const { item, episodes } = await archiveItem(id);
  if (!episodes.length) throw notFound("This item has no video your browser can play.");
  let i = query.ep ? episodes.findIndex((e) => e.key === query.ep) : 0;
  if (i < 0) i = 0;
  const ep = episodes[i];
  const multi = episodes.length > 1;
  const key = resumeKey("archive", id, multi ? ep.key : "");
  const media = {
    key, title: multi ? ep.title : item.title, subtitle: multi ? item.title : [item.year, item.creator].filter(Boolean).join(" · "),
    poster: item.poster, sourceLabel: "Internet Archive",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file", downloadUrl: corsURL(id, q.name) })),
    qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, auto: s.auto, name: s.name, url: s.url, load: () => getText(s.url) })),
    duration: ep.duration || (multi ? 0 : item.runtime),
    hasNext: i < episodes.length - 1, hasPrev: i > 0,
    errorHint: "Some uploads use codecs browsers can't play.",
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
    seriesKey: multi ? "archive:" + id : "", seriesLabel: item.title, downloadable: true,
  };
  const href = (e) => watchHref("archive", id, multi ? e.key : "");
  return {
    media,
    info: { source: "archive", id, ep: multi ? ep.key : "", title: media.title, sub: multi ? item.title : media.subtitle, poster: item.poster, itemHref: `#/item/archive/${encodeURIComponent(id)}`,
      card: { source: "archive", id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, item.creator].filter(Boolean).join(" · "), ratio: "16/9" },
      meta: [item.year, ep.duration ? fmt.time(ep.duration) : "", item.license || "Public domain / open collection"].filter(Boolean).join(" · "),
      description: htmlToText(item.description), credit: h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "Internet Archive"),
      terms: termsOf({ subjects: item.subjects, collections: item.collections, creator: item.creator }), kidsItem: { source: "archive", title: item.title, subjects: item.subjects, collections: item.collections } },
    list: multi ? episodes.map((e, k) => ({ title: e.title, href: href(e), current: k === i, n: k + 1, sub: e.duration ? fmt.time(e.duration) : "", progress: S.resume.progress(resumeKey("archive", id, e.key)), watched: S.resume.watched(resumeKey("archive", id, e.key)) })) : null,
    listTitle: "Episodes",
    next: i < episodes.length - 1 ? { href: href(episodes[i + 1]), title: episodes[i + 1].title, poster: item.poster } : null,
    prev: i > 0 ? { href: href(episodes[i - 1]) } : null,
  };
}

async function resolveNasa(id) {
  const { item, episodes } = await nasaItem(id);
  const ep = episodes[0];
  if (!ep.qualities.length) throw notFound("This NASA item has no MP4 file a browser can play.");
  const hint = "NASA's caption files can't be read by web pages (their server doesn't allow it). Download the file (link below the player) and use “Load subtitle file…”.";
  const media = {
    key: resumeKey("nasa", id), title: item.title, subtitle: ["NASA", item.center, item.year].filter(Boolean).join(" · "), poster: item.poster, sourceLabel: "NASA",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file" })), qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: () => getText(s.url), failHint: hint })),
    subNote: ep.subs.length ? hint : "", duration: 0, hasNext: false, hasPrev: false, cors: true, downloadable: true,
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
  };
  return {
    media,
    info: { source: "nasa", id, ep: "", title: item.title, sub: media.subtitle, poster: item.poster, itemHref: `#/item/nasa/${encodeURIComponent(id)}`,
      card: { source: "nasa", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9" },
      meta: [item.date ? new Date(item.date).toLocaleDateString() : "", "Public domain (NASA)"].filter(Boolean).join(" · "),
      description: htmlToText(item.description), credit: h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "NASA Image and Video Library"),
      captions: ep.subs, terms: termsOf({ keywords: item.keywords, creator: item.center }), kidsItem: { source: "nasa" } },
  };
}

async function resolveCommons(id) {
  const { item, episodes } = await commonsItem(id);
  const ep = episodes[0];
  if (!ep.qualities.length) throw notFound("This Commons file has no version your browser can play.");
  const media = {
    key: resumeKey("commons", id), title: item.title, subtitle: ["Wikimedia Commons", item.year, item.license].filter(Boolean).join(" · "), poster: item.poster, sourceLabel: "Wikimedia Commons",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file" })), qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, url: s.url, load: () => getText(s.url) })),
    duration: ep.duration, hasNext: false, hasPrev: false, cors: true, downloadable: true,
    errorHint: "Commons videos are WebM (VP9); some very old browsers can't play them.",
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
  };
  return {
    media,
    info: { source: "commons", id, ep: "", title: item.title, sub: media.subtitle, poster: item.poster, itemHref: `#/item/commons/${encodeURIComponent(id)}`,
      card: { source: "commons", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9" },
      meta: [item.year, ep.duration ? fmt.time(ep.duration) : "", item.license].filter(Boolean).join(" · "),
      description: item.description, credit: h("span", item.credit ? item.credit + " · " : "", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "Wikimedia Commons")),
      terms: termsOf({ subjects: item.categories }), kidsItem: { source: "commons", title: item.title, categories: item.categories } },
  };
}

async function resolvePeertube(id) {
  const { item, episodes } = await peertubeItem(id);
  const ep = episodes[0];
  if (!item.freeLicence) throw notFound(`This video's licence (${item.license}) isn't Creative Commons or public domain, so FreeVideo doesn't play it. You can watch it on ${item.host}.`);
  if (item.live) throw notFound("Live streams aren't supported yet. Watch it on " + item.host + ".");
  const qualities = ep.qualities.map((q) => ({ ...q, kind: "file" }));
  // HLS-only videos: hls.js (Media Source Extensions) or the browser's own HLS player.
  if (!qualities.length && ep.hls && (hasMSE() || canNativeHls())) qualities.push({ label: "Adaptive (HLS)", url: ep.hls, kind: "hls", rank: 0, height: 0, transcode: true });
  if (!qualities.length) throw notFound(`This video is only available as an adaptive stream your browser can't play directly. Watch it on ${item.host}.`);
  const media = {
    key: resumeKey("peertube", id), title: item.title, subtitle: [item.channel, item.host, item.license].filter(Boolean).join(" · "), poster: item.poster, sourceLabel: "PeerTube",
    qualities, qualityIndex: chooseQuality(qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, url: s.url, load: () => getText(s.url) })),
    duration: ep.duration, hasNext: false, hasPrev: false, cors: true, downloadable: !qualities[0].transcode,
    onError: (qi, code, tried) => fallbackQuality(qualities, tried, code),
  };
  return {
    media,
    info: { source: "peertube", id, ep: "", title: item.title, sub: media.subtitle, poster: item.poster, itemHref: `#/item/peertube/${encodeURIComponent(id)}`,
      card: { source: "peertube", id, title: item.title, poster: item.poster, year: item.year, sub: item.sub, ratio: "16/9" },
      meta: [item.year, ep.duration ? fmt.time(ep.duration) : "", item.license].filter(Boolean).join(" · "),
      description: item.description, credit: h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, item.host),
      terms: termsOf({ tags: item.tags, category: item.category != null ? String(item.category) : "" }), kidsItem: { source: "peertube", title: item.title, tags: item.tags, category: item.category, nsfw: item.nsfw } },
  };
}

async function resolveLocal(id) {
  const rec = await local.get(id);
  if (!rec) throw notFound("This video isn't in your library any more.");
  const url = await local.urlFor(rec); // may throw { code: "permission" | "missing" }
  const all = await local.list();
  // TV episodes (S01E02 / 1x02 / "Season 1" folders): next / previous follow the show, across folders.
  const epi = parseEpisode(rec.name, rec.folder);
  const skey = epi ? showKey(epi.show) : "";
  let sib, show = null;
  if (epi) {
    const eps = all.map((r) => ({ r, e: parseEpisode(r.name, r.folder) })).filter((x) => x.e && showKey(x.e.show) === skey)
      .map((x) => ({ ...x.e, rec: x.r })).sort(epCmp);
    sib = eps.map((x) => x.rec);
    show = { name: epi.show, key: skey, eps: new Map(eps.map((x) => [x.rec.id, x])) };
  } else sib = all.filter((r) => (r.folder || "") === (rec.folder || "")).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const i = sib.findIndex((r) => r.id === id);
  const epTitle = (r) => { const x = show && show.eps.get(r.id); return x ? epLabel(x) + (x.title ? " · " + x.title : "") : r.title; };
  const href = (r) => watchHref("local", r.id);
  const media = {
    key: resumeKey("local", id), title: show ? epTitle(rec) : (rec.nfo && rec.nfo.title) || rec.title, subtitle: show ? show.name : rec.folder || "My videos", poster: local.thumbURL(rec), sourceLabel: "My videos", local: true, cors: true,
    qualities: [{ label: rec.height ? `${rec.height}p · original file` : "Original file", url, kind: "file", mime: rec.type }], qualityIndex: 0,
    subs: (rec.subs || []).map((s) => ({ label: s.label, lang: s.lang, name: s.name, load: async () => s.vtt })),
    duration: rec.duration || 0, hasNext: i >= 0 && i < sib.length - 1, hasPrev: i > 0,
    errorHint: "MP4 (H.264/AAC) and WebM play in every browser; MKV, HEVC, AVI or WMV files may not.",
    seriesKey: show ? "show:" + show.key : sib.length > 1 ? "local:" + (rec.folder || "") : "", seriesLabel: show ? show.name : rec.folder || "this folder",
    chapters: Array.isArray(rec.chapters) ? rec.chapters : [],
  };
  // Chapters inside the file (MP4 / MKV / WebM), read once on this device and kept with the video.
  if (!Array.isArray(rec.chapters)) media.readChapters = async () => { const ch = await readEmbeddedChapters(await local.fileFor(rec), rec.name || ""); local.update(id, { chapters: ch }).catch(() => {}); return ch; };
  return {
    media,
    info: { source: "local", id, ep: "", title: media.title, sub: show ? show.name : rec.folder || "", poster: "", itemHref: show ? `#/show/${encodeURIComponent(show.key)}` : `#/item/local/${encodeURIComponent(id)}`, card: { ...local.toCard(rec), poster: "" },
      rating: (rec.nfo && rec.nfo.rating) || "",
      meta: [rec.nfo && rec.nfo.year, rec.nfo && rec.nfo.rating, rec.duration ? fmt.time(rec.duration) : "", rec.width ? `${rec.width}×${rec.height}` : "", fmt.bytes(rec.size)].filter(Boolean).join(" · "), description: (rec.nfo && rec.nfo.plot) || "", credit: null, noShare: true,
      terms: termsOf({ subjects: rec.folder ? [rec.folder.split("/").pop()] : [] }), kidsItem: { source: "local" } },
    list: sib.length > 1 ? sib.slice(Math.max(0, i - 20), i + 30).map((r) => ({ title: epTitle(r), href: href(r), current: r.id === id, sub: r.duration ? fmt.time(r.duration) : "", thumb: local.thumbURL(r), progress: S.resume.progress(resumeKey("local", r.id)), watched: S.resume.watched(resumeKey("local", r.id)) })) : null,
    listTitle: show ? show.name : "In this folder",
    next: media.hasNext ? { href: href(sib[i + 1]), title: epTitle(sib[i + 1]), poster: local.thumbURL(sib[i + 1]) } : null,
    prev: media.hasPrev ? { href: href(sib[i - 1]) } : null,
    onSubFile: (file) => local.addSubtitle(id, file).catch(() => {}),
  };
}

async function resolveJellyfin(id) {
  const c = jf();
  if (!c) { const e = new Error("Connect your media server first."); e.code = "noserver"; throw e; }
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
    ? { label, kind: "file", nativeOnly: true, rank: 1, height: maxHeight, get url() { return c.hlsURL(it.id, opts(bitrate, maxHeight)); }, transcode: true }
    : { label, kind: "restart", rank: 1, height: maxHeight, url: "", restartAt: (t) => c.transcodeURL(it.id, { ...opts(bitrate, maxHeight), startSec: t }), transcode: true };
  const qualities = [
    { label: "Original" + (v && v.height ? ` · ${v.height}p` : "") + (ms.container ? ` · ${ms.container.toUpperCase()}` : ""), kind: "file", rank: 0, height: v ? v.height : 0, url: c.streamURL(it.id, { mediaSourceId: ms.id, playSessionId }), size: ms.size },
    tq("Converted · 1080p (20 Mbps)", 20e6, 1080),
    tq("Converted · 1080p (8 Mbps)", 8e6, 1080),
    tq("Converted · 720p (4 Mbps)", 4e6, 720),
    tq("Converted · 480p (1.5 Mbps)", 1.5e6, 480),
  ];
  const low = prefs.get("dataSaver") || prefs.get("quality") === "low" || device.lowEnd;
  const media = {
    key: resumeKey("jellyfin", id), title: it.title,
    subtitle: it.type === "Episode" ? `${it.seriesName} · ${it.epLabel}` : [it.year, it.official].filter(Boolean).join(" · "),
    poster: it.backdrop || it.poster, sourceLabel: (jfInfo() || {}).serverName || "My server",
    qualities, qualityIndex: low ? 4 : 0, duration: it.runtime, cors: true, chapters: it.chapters || [],
    seriesKey: it.seriesId ? "jellyfin:" + it.seriesId : "", seriesLabel: it.seriesName || "",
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
      card: { ...it }, rating: it.official || "", meta: [it.year, it.runtime ? fmt.duration(it.runtime) : "", it.official].filter(Boolean).join(" · "), description: it.description,
      credit: h("span", "Streaming from " + ((jfInfo() || {}).serverName || "your server")), noShare: true,
      terms: termsOf({ subjects: [...(it.genres || []), ...(it.tags || [])], creator: (it.studios || []).join(", ") }), kidsItem: { source: "jellyfin", official: it.official, title: it.title } },
    list, listTitle: "Episodes", next, prev,
  };
}

async function resolveLoc(id) {
  const { item, episodes } = await locItem(id);
  const ep = episodes[0];
  if (!ep || (!ep.qualities.length && !ep.hls)) throw notFound("This Library of Congress item has no video a browser can play.");
  const qualities = ep.qualities.map((q) => ({ ...q, kind: "file" }));
  // The adaptive stream starts faster on slow connections; the MP4 stays first (downloadable, seekable everywhere).
  if (ep.hls && (hasMSE() || canNativeHls())) qualities.push({ label: "Adaptive (HLS)", url: ep.hls, kind: "hls", rank: 1, height: 0, transcode: true });
  const low = prefs.get("dataSaver") || device.lowEnd;
  const media = {
    key: resumeKey("loc", id), title: item.title, subtitle: ["Library of Congress", item.year].filter(Boolean).join(" · "), poster: item.poster, sourceLabel: "Library of Congress",
    qualities, qualityIndex: low && qualities.length > 1 ? qualities.length - 1 : 0,
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, name: s.name, url: s.url, load: () => getText(s.url) })),
    duration: ep.duration || item.runtime || 0, hasNext: false, hasPrev: false, cors: true, downloadable: qualities.some((q) => q.kind === "file"),
    errorHint: "The Library of Congress servers can be slow; try again or pick “Adaptive (HLS)”.",
  };
  return {
    media,
    info: { source: "loc", id, ep: "", title: item.title, sub: media.subtitle, poster: item.poster, itemHref: `#/item/loc/${encodeURIComponent(id)}`,
      card: { source: "loc", id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, (item.genres || [])[0]].filter(Boolean).join(" · "), ratio: "4/3" },
      meta: [item.year, media.duration ? fmt.time(media.duration) : "", item.license].filter(Boolean).join(" · "),
      description: item.description, credit: h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "Library of Congress"),
      terms: termsOf({ subjects: [...(item.subjects || []), ...(item.genres || [])], creator: item.creator }), kidsItem: { source: "loc", title: item.title, subjects: [...(item.subjects || []), ...(item.genres || [])] } },
  };
}

// Your own network streams: a pasted link ("u.<base64url>") or a channel of a saved playlist ("<list>~<channel>").
async function resolveStream(id) {
  if (isKids()) { const e = new Error("Network streams are off in Kids profiles."); e.code = "kids"; throw e; }
  const direct = streams.urlFromId(id);
  const qOf = (url, kind) => {
    if (kind === "unsupported" || kind === "dash") throw notFound(kind === "dash" ? "DASH (.mpd) streams aren't supported. Use an HLS (.m3u8) or MP4 link." : "Browsers can't play this kind of link (rtmp, rtsp, udp…).");
    // Links in shared / old addresses and playlists: http(s) only (never javascript:, data:, blob:, file:).
    if (!playableStreamURL(url)) throw notFound("Only http:// and https:// links can be played.");
    return [{ label: kind === "hls" ? "Adaptive (HLS)" : "Direct", url, kind: kind === "hls" ? "hls" : "file", rank: 0, height: 0, transcode: kind === "hls" }];
  };
  const base = { subs: [], hasNext: false, hasPrev: false, cors: false, sourceLabel: "Network stream", errorHint: "Check the link. Streams only play in a browser when their server allows web pages to load them (CORS) and they use H.264/AAC (or VP9/Opus).", qualityIndex: 0 };
  if (direct) {
    const kind = streamKind(direct);
    const rec = streams.recent().find((x) => x.url === direct);
    let host = direct; try { host = new URL(direct).hostname; } catch {}
    let title = (rec && rec.title) || "";
    if (!title) { try { title = decodeURIComponent(direct.split(/[?#]/)[0].split("/").pop() || host) || host; } catch { title = host; } }
    const media = { ...base, key: resumeKey("stream", id), title, subtitle: host, poster: "", qualities: qOf(direct, kind), duration: 0 };
    return { media, info: { source: "stream", id, ep: "", title, sub: host, poster: "", itemHref: "#/stream", card: { source: "stream", id, title, sub: host, poster: "" }, meta: "Network stream · " + host, description: "", credit: null, noShare: true, terms: [], kidsItem: { source: "stream" } } };
  }
  const [listId, chId] = streams.splitChannelId(id);
  if (!listId) throw notFound("That stream link is incomplete.");
  const meta = streams.getList(listId);
  if (!meta) throw notFound("That playlist isn't saved on this device any more.");
  const { channels } = await streams.loadList(listId);
  const i = channels.findIndex((c) => c.id === chId);
  if (i < 0) throw notFound("That stream isn't in the playlist any more (it may have been updated).");
  const ch = channels[i];
  const group = channels.filter((c) => (c.group || "") === (ch.group || ""));
  const gi = group.indexOf(ch);
  const hrefOf = (c) => watchHref("stream", streams.channelId(listId, c.id));
  const guide = streams.cachedGuide(listId);
  const progs = guide && guide.byChannel.get(ch.id);
  const nn = progs ? nowNext(progs, Date.now()) : null;
  const logo = ch.logo || (guide && guide.icons.get(ch.id)) || "";
  // "-1" in an M3U only means "unknown length": hls.js / the browser tell whether it's really live.
  const live = !(ch.duration > 0);
  const media = { ...base, key: resumeKey("stream", id), title: ch.name, subtitle: [meta.name, ch.group].filter(Boolean).join(" · "), poster: logo, qualities: qOf(ch.url, ch.kind === "unknown" && /\.m3u8/i.test(ch.url) ? "hls" : ch.kind), duration: ch.duration > 0 ? ch.duration : 0,
    hasNext: gi < group.length - 1, hasPrev: gi > 0 };
  const near = group.slice(Math.max(0, gi - 25), gi + 40);
  return {
    media,
    info: { source: "stream", id, ep: "", title: ch.name, sub: media.subtitle, poster: logo, itemHref: `#/stream/list/${listId}`, card: { source: "stream", id, title: ch.name, sub: media.subtitle, poster: logo },
      meta: [live ? "Stream" : fmt.time(ch.duration), nn && nn.now ? `Now: ${nn.now.title}` : "", nn && nn.next ? `Next ${new Date(nn.next.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: ${nn.next.title}` : ""].filter(Boolean).join(" · "),
      description: nn && nn.now && nn.now.desc ? nn.now.desc : "", credit: h("a", { href: `#/stream/list/${listId}` }, meta.name), noShare: true, terms: [], kidsItem: { source: "stream" } },
    list: near.map((c) => ({ title: c.name, href: hrefOf(c), current: c === ch, sub: c.group || "", thumb: "" })),
    listTitle: ch.group || meta.name,
    next: media.hasNext ? { href: hrefOf(group[gi + 1]), title: group[gi + 1].name, poster: group[gi + 1].logo } : null,
    prev: media.hasPrev ? { href: hrefOf(group[gi - 1]) } : null,
  };
}

// Live channels: what's on now (from the clock), played from the right moment.
async function resolveChannel(id) {
  const list = channelsFor({ kids: isKids() });
  const ch = channelById(id);
  if (!ch) throw notFound("That channel doesn't exist (any more).");
  if (isKids() && !ch.kids) { const e = new Error("This channel isn't part of the Kids profile."); e.code = "kids"; throw e; }
  let p = programAt(ch, Date.now());
  // Within the last few seconds of a programme: tune straight into the next one.
  if (p.stop - Date.now() < 5000) p = programAt(ch, p.stop + 1);
  const { item, episodes } = await archiveItem(p.item.id);
  const ep = (p.item.ep && episodes.find((e) => e.key === p.item.ep)) || episodes[0];
  if (!ep) throw notFound("This programme has no playable video right now. Try another channel.");
  const num = channelNumber(list, ch.id);
  const nxt = upNext(ch, Date.now(), 3);
  const up = neighborChannel(list, ch.id, 1), down = neighborChannel(list, ch.id, -1);
  const href = (c) => watchHref("channel", c.id);
  const media = {
    key: "channel:" + ch.id, title: p.title, subtitle: `${num} · ${ch.name}`, poster: item.poster, sourceLabel: "Live channel",
    qualities: ep.qualities.map((q) => ({ ...q, kind: "file" })), qualityIndex: chooseQuality(ep.qualities, prefOpts()),
    subs: ep.subs.map((s) => ({ label: s.label, lang: s.lang, auto: s.auto, name: s.name, url: s.url, load: () => getText(s.url) })),
    duration: ep.duration || p.item.dur, live: true, channel: { id: ch.id, num, name: ch.name, start: p.start, stop: p.stop },
    liveEdge: () => (Date.now() - p.start) / 1000,
    hasNext: list.length > 1, hasPrev: list.length > 1,
    errorHint: "This programme's file can't be played here; surf to another channel.",
    onError: (qi, code, tried) => fallbackQuality(ep.qualities, tried, code),
  };
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return {
    media,
    info: { source: "channel", id: ch.id, ep: "", title: p.title, sub: `${num} ${ch.name}`, poster: item.poster, itemHref: "#/live", kidsOk: true,
      card: { source: "archive", id: item.id, title: item.title, poster: item.poster, year: item.year, sub: [item.year, item.creator].filter(Boolean).join(" · "), ratio: "16/9" },
      meta: [`Live · ${hhmm(p.start)}–${hhmm(p.stop)}`, nxt[0] ? `Next ${hhmm(nxt[0].start)}: ${nxt[0].title}` : ""].filter(Boolean).join(" · "),
      description: ch.desc + "\n" + htmlToText(item.description || ""), credit: h("span", h("a", { href: externalHref(item.pageUrl) || null, target: "_blank", rel: "noopener" }, "Internet Archive"), " · ", h("a", { href: watchHref("archive", item.id, p.item.ep || "") }, "watch from the start")),
      terms: termsOf({ subjects: item.subjects, collections: item.collections, creator: item.creator }), noHistory: true },
    list: list.map((c) => { const q = programAt(c); return { title: `${channelNumber(list, c.id)} ${c.name}`, href: href(c), current: c.id === ch.id, sub: q.title, thumb: archiveThumb(q.item.id), progress: (Date.now() - q.start) / (q.stop - q.start) }; }),
    listTitle: "Channels",
    next: up && up.id !== ch.id ? { href: href(up), title: up.name } : null,
    prev: down && down.id !== ch.id ? { href: href(down) } : null,
    channel: ch,
  };
}

/* ---------------------------------------------------------- marks files */

// Export / import skip-intro marks, chapter markers and the subtitle offset.
async function marksDialog(player, media, info) {
  const v = await dialog({
    title: "Markers & intro file",
    body: h("div.stack", h("p.muted.small", "Save this video's skip-intro marks, your chapter markers and the subtitle offset to a small file, or load one someone shared with you (it's added to this video).")),
    actions: [{ label: "Cancel", value: null }, { label: "Load a file…", value: "import" }, { label: "Save file", primary: true, value: "export" }],
  });
  if (v === "export") {
    const data = buildMarksFile({ title: info.title, key: media.key, seriesKey: media.seriesKey || "", intro: media.seriesKey ? S.marks.intro(media.seriesKey) : null, markers: S.marks.markers(media.key), subDelay: S.marks.subDelay(media.key) });
    downloadBlob(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), (info.title || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) + ".freevideo-marks.json");
    toast("Saved");
  } else if (v === "import") {
    const f = (await pickFiles({ accept: ".json,application/json", multiple: false }))[0];
    if (!f) return;
    try {
      const m = parseMarksFile(await f.text());
      if (m.intro && media.seriesKey) S.marks.setIntro(media.seriesKey, m.intro);
      for (const x of m.markers) S.marks.addMarker(media.key, x.start, x.title);
      if (m.subDelay) player.setSubDelay(m.subDelay);
      player.drawTicks();
      toast(`Loaded ${m.markers.length} marker${m.markers.length === 1 ? "" : "s"}` + (m.intro && media.seriesKey ? " and the intro marks" : "") + (m.title && m.title !== info.title ? ` (from “${m.title}”)` : ""));
    } catch (e) { toast(e.message || "Couldn't read that file."); }
  }
}

/* ------------------------------------------------------------ playlists */

// Watching from a collection (?list=<id>&i=<n>): next/previous follow it.
function applyPlaylist(r, query) {
  const pl = query.list && S.playlists.get(query.list);
  if (!pl || !pl.items.length) return;
  const i = Math.min(pl.items.length - 1, Math.max(0, +query.i || 0));
  const shuffle = !!prefs.get("plShuffle"), loop = !!prefs.get("plLoop");
  const hrefAt = (k) => { const it = pl.items[k]; return watchHref(it.source, it.id, it.ep, `list=${encodeURIComponent(pl.id)}&i=${k}`); };
  let n = -1;
  if (shuffle && pl.items.length > 1) { do n = Math.floor(Math.random() * pl.items.length); while (n === i); }
  else if (i + 1 < pl.items.length) n = i + 1;
  else if (loop) n = 0;
  const p = i > 0 ? i - 1 : loop ? pl.items.length - 1 : -1;
  r.next = n >= 0 ? { href: hrefAt(n), title: pl.items[n].title, poster: pl.items[n].poster } : null;
  r.prev = p >= 0 && p !== i ? { href: hrefAt(p) } : null;
  r.media.hasNext = !!r.next; r.media.hasPrev = !!r.prev;
  r.list = pl.items.map((it, k) => ({ title: it.title, href: hrefAt(k), current: k === i, n: k + 1, sub: it.sub || "", thumb: it.source === "local" ? "" : it.poster, progress: S.resume.progress(resumeKey(it.source, it.id, it.ep)) }));
  r.listTitle = pl.name;
  r.playlist = { pl, i };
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
    } else if (e.code === "kids") {
      box = emptyBox("kids", "Not in the Kids profile", e.message, h("a.btn.primary", { href: "#/" }, "Home"));
    } else if (e.code === "notfound") {
      box = emptyBox("warning", "Can't play this", e.message, h("a.btn.ghost", { href: "#/" }, "Home"));
    } else {
      box = errorBox(e, () => start());
    }
    stage.replaceChildren(h("div.watch-msg", box));
    document.title = "FreeVideo";
  };

  // Each start() (first open, "Try again", "Allow access", a live channel
  // retuning) gets a number; only the latest one may mount a player. Two quick
  // presses of "Try again" used to mount two players, one of them orphaned
  // but still playing sound.
  let gen = 0;
  async function start() {
    const my = ++gen;
    const live = () => my === gen && isCurrent();
    stage.replaceChildren(h("div.vp.vp-loading", h("div.spinner")));
    let r;
    try {
      try { r = await resolve(source, id, query); }
      catch (e) {
        // Offline (or the source is down) but we have a download: play that.
        if (e.code === "notfound" || e.code === "noserver" || e.code === "redirect" || e.code === "permission" || e.code === "missing") throw e;
        r = await resolveOfflineOnly(source, id, query);
        if (!r) throw e;
      }
      if (["archive", "nasa", "commons", "peertube", "loc"].includes(source) && !r.info.offline) r = await withOffline(r);
      if (isKids()) {
        const p = profiles.current();
        const ok = r.info.kidsOk || (source === "local" ? !!p.allowLocal : source === "jellyfin" ? !!p.allowServer && kidsAllowed(r.info.kidsItem || {}) : kidsAllowed(r.info.kidsItem || {}));
        if (!ok) { const e = new Error("This video isn't available in a Kids profile. Switch profile to watch it."); e.code = "kids"; throw e; }
      }
      // Maturity limit (profile setting), where the video carries a rating.
      const maxR = profiles.current().maxRating;
      if (maxR && r.info.rating && !ratingAllowed(r.info.rating, maxR)) { const e = new Error(`This video is rated ${r.info.rating}, above this profile's limit (${maxR}).`); e.code = "kids"; throw e; }
      applyPlaylist(r, query);
    } catch (e) { if (live()) fail(e); return; }
    if (!live()) return;
    mount(r);
  }

  function mount(r) {
    const { media, info } = r;
    // Never two players: one left over from this page (a retry) goes first.
    if (nav.player && nav.closeMini) nav.closeMini();
    let started = false;
    const saveInfo = { source: info.source, id: info.id, title: info.title, sub: info.sub, poster: info.source === "local" ? "" : info.poster, href: watchHref(info.source, info.id, info.ep), itemHref: info.itemHref };
    media.castUrl = (t) => appURL(watchPath(info.source, info.id, info.ep, t));
    const player = new Player({
      prefs, marks: S.marks,
      onProgress: (t, d, force, final) => {
        if (!started) return;
        // Live streams have no position worth resuming.
        if (!(media.live || player.isLive())) S.resume.save(media.key, t, d, saveInfo);
        if (r.jfReport) { if (final) r.jfReport.stop(t); else r.jfReport.progress(t, player.v.paused, force); }
      },
      onEnded: () => {
        const was = S.resume.watched(media.key);
        S.resume.save(media.key, player.duration, player.duration, saveInfo);
        if (!was) S.stats.addFinished();
        // Diary: finishing a film / episode logs it (once a day, without a rating).
        if (!r.channel && prefs.get("diaryAuto") && !(media.live || player.isLive())) {
          const card = info.card || {};
          const e = S.diary.autoLog({ key: media.key, source: info.source, vid: info.id, ep: info.ep || "", title: info.title, poster: info.source === "local" ? "" : (card.poster || info.poster || ""), year: card.year || "" });
          if (e) toast("Logged in your diary", { action: "Rate it", onAction: () => logDialog(card, { entry: e }), ms: 6000 });
        }
        if (r.jfReport) r.jfReport.stop(player.duration);
        if (player.v.loop) return;
        if (r.channel) { retune(); return; }
        if (r.offlineNext) r.offlineNext();
        // Your queue comes first, then the series' / collection's own next video.
        const nx = queuedNext(media.key, resumeKey(info.source, info.id, info.ep)) || r.next;
        // In the mini-player (you're browsing another screen) the next video is
        // offered, not opened: the countdown used to pull you off the page you were on.
        const goNext = () => {
          if (player.destroyed || nav.player !== player) return;
          if (player.mini) { toast(`Finished. Up next: ${nx.title || "the next video"}`, { action: "Play", onAction: () => { markAutoNext(); location.hash = nx.href.replace(/^#/, ""); }, ms: 9000, id: "fv-upnext" }); return; }
          markAutoNext(); location.replace(nx.href);
        };
        if (nx) player.showUpNext(nx, prefs.get("autoplayNext") ? 5 : 0, goNext, () => { player.seekTo(0); player.play(); });
        else player.showEnded(() => { player.seekTo(0); player.play(); });
      },
      speedFor: (m) => S.speeds.get(m.key, m.seriesKey || ""),
      onSpeed: (m, rate, def) => S.speeds.set(m.key, m.seriesKey || "", rate, def),
      onQueueNext: () => { const q = queuedNext(media.key, resumeKey(info.source, info.id, info.ep)); if (q) location.replace(q.href); else toast("Your queue is empty."); },
      onWatch: (sec) => { S.stats.addWatch(info.source, sec); if (!r.channel) S.plays.add(media.key, sec, { ...saveInfo, ep: info.ep || "" }); },
      onHeat: r.channel ? null : (bins) => S.heat.merge(media.key, bins),
      heat: () => (r.channel ? null : S.heat.get(media.key)),
      onRetune: r.channel ? () => retune() : null,
      onCompanion: () => companionDialog(player),
      onMarksFile: () => marksDialog(player, media, info),
      onClose: () => { location.hash = nav.lastPage && !nav.lastPage.startsWith("/watch") ? nav.lastPage : routeHref(info.itemHref).slice(1); },
      onNext: () => r.next && location.replace(r.next.href),
      onPrev: () => r.prev && location.replace(r.prev.href),
      onTheater: (on) => document.documentElement.classList.toggle("theater", on),
      onSubFile: r.onSubFile,
      onShare: info.noShare ? null : (t) => shareDialog(info, t),
      onDownload: media.downloadable ? () => downloadDialog(r) : null,
      onExpand: () => { if (nav.mini) location.hash = nav.mini.href; },
      onMiniClose: () => { if (nav.closeMini) nav.closeMini(); },
      onParty: () => partyDialog(info, player),
      onNotes: () => { const lp = nav.mini && nav.mini.learn; if (lp) lp.open("notes"); },
      onClip: (t) => clipDialog(player, r, t),
      onTools: () => toolsDialog(player, r),
      onLog: r.channel ? null : () => logDialog({ ...info.card, poster: info.source === "local" ? "" : info.card.poster }, { ep: info.ep || "" }),
      onKeys: nav.keysDialog ? () => nav.keysDialog() : null,
    });
    player.el.dataset.nav = "capture"; // the player owns the arrow keys (TV / remote)
    nav.player = player;
    nav.mini = { href: location.hash.slice(1), path: location.hash.slice(1).split("?")[0], ep: query.ep || "", r, info };
    document.title = info.title + " — FreeVideo";
    player.v.addEventListener("playing", () => {
      if (!started) {
        started = true;
        if (!info.noHistory) S.history.add({ key: media.key, ...saveInfo, terms: info.terms || [] });
        // Started from the queue (or queued and opened directly): it leaves the queue.
        if (S.queue.started(resumeKey(info.source, info.id, info.ep))) drawSide(r);
        if (!r.channel) S.plays.started(media.key);
        S.stats.addSession();
        if (r.jfReport) r.jfReport.start(player.time);
      }
    });
    stage.replaceChildren(player.el);
    // First pause ever: a four-step tour of the player (shown once per device).
    player.v.addEventListener("pause", function tourOnPause() {
      if (player.v.ended || !started) return;
      player.v.removeEventListener("pause", tourOnPause);
      setTimeout(() => { if (player.v.paused && !player.destroyed && !player.mini && player.overlay.hidden && nav.player === player) import("../tour.js").then((m) => m.startPlayerTour(player)).catch(() => {}); }, 600);
    });

    // Resume: explicit ?t= wins, then the saved local position, then the server's.
    const entry = S.resume.get(media.key);
    let askResume = 0, startAt = 0;
    const qt = parseTimeParam(query.t);
    if (r.channel) startAt = Math.max(0, media.liveEdge());
    else if (query.t != null && query.t !== "") startAt = isFinite(qt) ? Math.max(0, qt) : 0;
    else if (entry && entry.pos > MIN_RESUME) askResume = Math.max(entry.pos, r.serverPos || 0);
    else if (r.serverPos > MIN_RESUME) askResume = r.serverPos;
    // Chapters written in the description ("0:00 Intro") when the source has none.
    if (!(media.chapters && media.chapters.length) && info.description) { const ch = chaptersFromText(info.description); if (ch.length) media.chapters = ch; }
    // "Start together" links (?at=, cards.js syncedAt): a plain epoch-ms time no
    // more than an hour ahead or six hours behind; anything else is ignored.
    const at = r.channel ? 0 : syncedAt(query.at);
    if (!at && !r.channel && query.at != null && query.at !== "") toast("That “start together” time is out of date, so the video starts on its own.");
    // Channels: the start point is taken from the clock when the file is ready
    // (liveTune), not now, so slow loading doesn't leave the viewer behind.
    // Live watch together in a chat (?sync=<id>, livesync.js): nothing plays or
    // joins until the viewer taps Join.
    const syncId = r.channel ? "" : syncIdFrom(location.hash);
    player.load(media, { startAt, askResume, autoplay: !at && !syncId, liveTune: !!r.channel });
    if (media.readChapters) media.readChapters().then((ch) => { if (ch.length && !player.destroyed && player.media === media) { media.chapters = ch; player.drawTicks(); player.flash("bookmark", `${ch.length} chapters`, 1400); } }).catch(() => {});
    if (startAt === 0 && query.t != null) S.resume.remove(media.key);
    // "Start together" links: wait for (or catch up with) the shared start time.
    if (at) player.v.addEventListener("loadedmetadata", () => applySyncedStart(player, startAt, at), { once: true });
    if (query.clip) player.v.addEventListener("loadedmetadata", () => setTimeout(() => { if (player.canClip()) clipDialog(player, r, player.time); else toast("This video can't be clipped (its server doesn't share the pixels with web pages)."); }, 300), { once: true });
    const guard = guardPlayer(player);
    addEventListener("fv:player-destroy", function off(e) { if (e.detail === player) { removeEventListener("fv:player-destroy", off); guard.stop(); } });
    party.bind(player, r);
    if (syncId) offerJoin(player, info, syncId);
    registerPlayerCommands(player);

    drawInfo(r);
    drawSide(r);
    player.el.focus({ preventScroll: true });
    if (r.channel) {
      const c = media.channel;
      player.v.addEventListener("loadedmetadata", () => player.flash("tv", `${c.num} · ${c.name}`, 2600), { once: true });
      // Stay in step with the schedule: once the programme should be over, tune to what's on now.
      // Pausing is time-shifting on purpose: don't snap back after that.
      player.v.addEventListener("pause", () => { if (!player.v.ended && player.v.readyState > 2) player._userShift = true; });
      const tick = setInterval(() => {
        if (player.destroyed || nav.player !== player) { clearInterval(tick); return; }
        if (Date.now() > c.stop + 15000 && !player.v.paused) { clearInterval(tick); retune(); return; }
        // Drift: long stalls leave the picture behind the schedule. Jump back
        // in step (only when the viewer hasn't paused or seeked themselves).
        const v = player.v, d = v.duration;
        if (v.readyState < 3 || v.seeking) return;
        let edge = media.liveEdge();
        if (isFinite(d) && d > 0) edge = Math.min(edge, d - 1);
        if (liveResync({ edge, current: v.currentTime, paused: v.paused, userShifted: player._userShift })) {
          v.currentTime = Math.max(0, edge);
          player.flash("tv", "Back in step with the schedule", 1800);
        }
      }, 5000);
    }
  }

  // Live channels: the programme ended (or the schedule moved on) -> what's on now.
  function retune() {
    if (!isCurrent()) return;
    if (nav.player && nav.closeMini) nav.closeMini();
    start();
  }

  // Back from the mini-player: adopt the running player instead of reloading.
  function adopt() {
    const m = nav.mini, player = nav.player;
    // Move only once this page is in the document, so the <video> never leaves it (that would pause it).
    const move = () => {
      if (!root.isConnected) { requestAnimationFrame(move); return; }
      stage.replaceChildren(player.el);
      player.setMini(false);
      if (nav.onAdopt) nav.onAdopt();
      player.el.focus({ preventScroll: true });
    };
    requestAnimationFrame(move);
    document.title = m.info.title + " — FreeVideo";
    drawInfo(m.r);
    drawSide(m.r);
  }

  function drawInfo(r) {
    const { info } = r;
    // Palette "Send this video in FreeMessenger" (cards.js); null for local / server / stream items.
    offerCard(() => (info.noShare ? null : videoCard({ ...info.card, ep: info.ep }, profiles.current(), nav.player ? nav.player.time : 0)));
    const laterOn = () => S.later.has(info.card.source, info.card.id);
    const laterBtn = h("button.btn.ghost.sm", { type: "button", onclick: () => { const on = S.later.toggle(info.card); laterBtn.replaceChildren(vi(on ? "check" : "watchLater"), on ? "In Watch later" : "Watch later"); toast(on ? "Added to Watch later" : "Removed from Watch later"); haptic("select"); } },
      vi(laterOn() ? "check" : "watchLater"), laterOn() ? "In Watch later" : "Watch later");
    const desc = info.description ? paragraphs(info.description, "desc clamp") : null;
    if (desc) desc.addEventListener("click", () => desc.classList.toggle("clamp"));
    const card = { ...info.card, ep: info.ep };
    const player = nav.player;
    let lp = nav.mini && nav.mini.learn;
    if (player && (!lp || lp.player !== player)) { lp = learnPanel(player, r); lp.player = player; if (nav.mini) nav.mini.learn = lp; }
    infoBox.replaceChildren(
      h("h1.watch-title", info.title),
      h("div.watch-meta.muted", [...new Set([info.sub, info.meta].filter(Boolean).join(" · ").split(" · "))].join(" · "), info.offline ? h("span.badge.offline-badge", vi("offline"), "Offline copy") : null),
      h("div.row.wrap.watch-actions",
        ratingButtons(resumeKey(info.source, info.id)),
        laterBtn,
        r.channel ? null : (() => { const b = logButton({ ...info.card, poster: info.source === "local" ? "" : info.card.poster }, info.ep || ""); b.classList.add("sm"); return b; })(),
        h("button.btn.ghost.sm", { type: "button", onclick: (e) => addToCollection(e, card) }, vi("playlistAdd"), "Save"),
        info.noShare ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => shareDialog(info, nav.player ? nav.player.time : 0) }, vi("share"), "Share"),
        r.media.downloadable && !info.offline ? h("button.btn.ghost.sm", { type: "button", onclick: () => downloadDialog(r) }, vi("download"), "Download") : null,
        h("a.btn.ghost.sm", { href: routeHref(info.itemHref) }, vi("info"), "Details"),
        info.credit ? h("span.muted.small.watch-credit", "Source: ", info.credit) : null),
      info.captions && info.captions.length ? h("p.muted.small", "Caption file" + (info.captions.length > 1 ? "s" : "") + ": ",
        ...info.captions.map((s, k) => [k ? ", " : "", h("a", { href: externalHref(s.url) || null, target: "_blank", rel: "noopener", download: s.name }, s.name)]), " — download, then use Subtitles → Load subtitle file…") : null,
      desc,
      lp ? lp.el : null);
  }

  // The watch queue under the episode list (or on its own when there's none).
  function queueBox(r) {
    const here = new Set([r.media.key, resumeKey(r.info.source, r.info.id, r.info.ep)]);
    const q = S.queue.list().filter((it) => !here.has(queueKey(it)));
    if (!q.length) return null;
    return h("div.watch-queue",
      h("div.section", h("h2", "Your queue"), h("a.small", { href: "#/queue" }, "Edit")),
      h("div.list.episodes.compact", q.slice(0, 10).map((it, i) => h("div.item.ep",
        h("a.meta", { href: queueHref(it), onclick: (ev) => { ev.preventDefault(); location.replace(queueHref(it)); } }, h("div.title", (i + 1) + ". " + (it.title || "Untitled")), it.sub ? h("div.sub", it.sub) : null),
        vbtn("close", "Remove from queue", () => { S.queue.remove(queueKey(it)); drawSide(r); })))),
      q.length > 10 ? h("p.muted.small", `and ${q.length - 10} more`) : null);
  }
  function drawSide(r) {
    const qb = queueBox(r);
    if (!r.list || !r.list.length) {
      side.hidden = !qb;
      root.classList.toggle("no-side", !qb);
      side.replaceChildren(...(qb ? [qb] : []));
      return;
    }
    side.hidden = false;
    root.classList.remove("no-side");
    const cur = h("div.list.episodes.compact", r.list.map((e) => h("a.item.ep" + (e.current ? ".on" : ""), { href: routeHref(e.href), "aria-current": e.current ? "true" : null, onclick: (ev) => { ev.preventDefault(); location.replace(e.href); } },
      e.thumb ? h("div.thumb.wide", h("img", { src: e.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), e.progress > 0.01 ? h("span.prog", { style: { width: e.progress * 100 + "%" } }) : null) : h("span.ep-n", String(e.n || "")),
      h("div.meta", h("div.title", e.title), h("div.sub", [e.current ? "Now playing" : "", e.sub, e.watched ? "Watched" : e.progress > 0.01 ? Math.round(e.progress * 100) + "%" : ""].filter(Boolean).join(" · "))))));
    const plTools = r.playlist ? h("div.row.pl-tools",
      h("button.chip" + (prefs.get("plShuffle") ? ".on" : ""), { type: "button", onclick: (e) => { prefs.set("plShuffle", !prefs.get("plShuffle")); e.currentTarget.classList.toggle("on"); applyPlaylist(r, query); } }, vi("shuffle"), "Shuffle"),
      h("button.chip" + (prefs.get("plLoop") ? ".on" : ""), { type: "button", onclick: (e) => { prefs.set("plLoop", !prefs.get("plLoop")); e.currentTarget.classList.toggle("on"); applyPlaylist(r, query); } }, vi("repeat"), "Loop")) : null;
    side.replaceChildren(h("div.section", h("h2", r.listTitle || "Up next"), r.next ? h("span.muted.small", prefs.get("autoplayNext") ? "Autoplay on" : "Autoplay off") : null), plTools, cur, qb);
    const on = cur.querySelector(".on");
    if (on) requestAnimationFrame(() => { cur.scrollTop = on.offsetTop - cur.offsetTop - 40; });
  }

  const here = location.hash.slice(1).split("?")[0];
  if (nav.player && nav.player.mini && nav.mini && nav.mini.path === here && (nav.mini.ep || "") === (query.ep || "") && query.t == null) adopt();
  else { if (nav.player && nav.closeMini) nav.closeMini(); start(); }
  return root;
}
export { resolve as resolveMedia };
