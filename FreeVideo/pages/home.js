// Home: a hero banner, Continue watching, recommendations computed on this
// device, curated rows and the free sources. Profile-aware (Kids rows).
import { h, fmt, device, devicePrefs } from "../../core/core.js";
import { S, prefs, jf, jfInfo, jfVisible, isKids, profiles, archiveSearch, archiveCurated, archiveItem, nasaSearch, commonsSearch, peertubeSearch, watchHref } from "../ctx.js";
import { COLLECTIONS, CURATED } from "../sources/archive.js";
import { TOPICS as NASA_TOPICS } from "../sources/nasa.js";
import { TOPICS as WC_TOPICS } from "../sources/commons.js";
import { TOPICS as PT_TOPICS } from "../sources/peertube.js";
import { buildTaste, becauseSeed, rankCandidates, cardTerms, topTerms, publicHistory } from "../recs.js";
import { cssURL } from "../safe.js";
import { thumbURL } from "../thumbs.js";
// The live guide, your TV shows and the local library code load after the
// first paint (they are big and only fill shelves further down).
const localMod = () => import("../local.js");
import { vicon } from "../ui.js";
import { wbConfig, wellbeingCheck, limitState, dayKey as wbDay } from "../wellbeing.js";
import * as dl from "../downloads.js";
import { tile, shelf, vbtn, vi, itemHref } from "../ui.js";
import { queueHref } from "../queueui.js";

// Tiles for resume entries (Continue watching), each with a remove button.
export function resumeTiles(entries, localMap = new Map()) {
  return entries.map((e) => {
    const rec = e.source === "local" ? localMap.get(e.id) : null;
    const card = { source: e.source, id: e.id, title: e.title || "Untitled", poster: rec ? thumbURL(rec) : e.poster, sub: e.sub || "", ratio: "16/9" };
    const t = tile(card, { href: e.href, progress: e.dur ? e.pos / e.dur : 0, dur: 0, fit: e.source === "archive" ? "contain" : "cover",
      sub: [e.sub, e.dur ? fmt.time(Math.max(0, e.dur - e.pos)) + " left" : ""].filter(Boolean).join(" · ") });
    const x = vbtn("close", "Remove from Continue watching", (ev) => { ev.preventDefault(); ev.stopPropagation(); S.resume.remove(e.key); t.remove(); }, "tile-x");
    t.querySelector(".art").append(x);
    return t;
  });
}

const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>';

// Muted preview in the banner, only when it costs little:
// not with data saver / reduced data, low-end devices, reduced motion or TVs.
function previewAllowed() {
  const dp = devicePrefs() || {};
  const conn = navigator.connection || {};
  const reduce = (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) || dp.motion === "reduce";
  return prefs.get("heroPreview") && !prefs.get("dataSaver") && !device.lowEnd && !device.tenFoot && !reduce && dp.data !== "low" && !conn.saveData && !/(^|-)2g$/.test(conn.effectiveType || "");
}
function heroPreview(box, c) {
  if (!previewAllowed()) return;
  let v = null, io = null;
  const start = async () => {
    if (!box.isConnected || v) return;
    try {
      const { episodes } = await archiveItem(c.id);
      const ep = (episodes || [])[0];
      const q = ep && ep.qualities.filter((x) => x.rank <= 2 && /\.mp4$/i.test(x.name || x.url)).sort((a, b) => (a.height || 999) - (b.height || 999) || (a.size || 0) - (b.size || 0))[0];
      if (!q || !box.isConnected) return;
      v = h("video.feature-video", { muted: true, playsInline: true, preload: "auto", "aria-hidden": "true", tabindex: "-1" });
      v.muted = true; v.setAttribute("playsinline", "");
      v.src = q.url;
      v.addEventListener("loadedmetadata", () => { try { v.currentTime = Math.min(v.duration * 0.12, 90); } catch {} }, { once: true });
      v.addEventListener("playing", () => box.classList.add("previewing"), { once: true });
      v.addEventListener("error", () => { box.classList.remove("previewing"); v.remove(); });
      // Stop after 40 s: a taste, not a stream.
      v.addEventListener("timeupdate", () => { if (v.currentTime > Math.min(v.duration * 0.12, 90) + 40) { v.pause(); box.classList.remove("previewing"); } });
      const mute = h("button.icon-btn.feature-mute", { type: "button", "aria-label": "Unmute preview", title: "Unmute preview", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/></svg>',
        onclick: (e) => { e.preventDefault(); v.muted = !v.muted; mute.setAttribute("aria-label", v.muted ? "Unmute preview" : "Mute preview"); mute.classList.toggle("on", !v.muted); } });
      box.prepend(v);
      box.append(mute);
      io = new IntersectionObserver((es) => { for (const en of es) { if (en.isIntersecting && document.visibilityState === "visible") v.play().catch(() => {}); else v.pause(); } }, { threshold: 0.4 });
      io.observe(box);
      const stop = () => { if (!box.isConnected) { v.pause(); v.removeAttribute("src"); try { v.load(); } catch {} io && io.disconnect(); removeEventListener("hashchange", onHash); } };
      const onHash = () => setTimeout(stop, 150);
      addEventListener("hashchange", onHash);
    } catch {}
  };
  setTimeout(start, 2500);
}

// Big featured banner , with a short muted preview where allowed.
function featured(root) {
  const box = h("section.feature", { "aria-label": "Featured" });
  const row = CURATED.find((r) => r.id === (isKids() ? "toons" : "blender")) || CURATED[0];
  archiveCurated(row).then((res) => {
    const items = (res.items || []).filter((c) => c.poster);
    if (!items.length) { box.remove(); return; }
    // A different pick each day, stable within the day.
    const c = items[Math.floor(Date.now() / 86400000) % items.length];
    box.style.setProperty("--img", cssURL(c.poster) || "none");
    box.replaceChildren(
      device.lowEnd ? null : h("div.feature-bg", { "aria-hidden": "true" }),
      h("div.feature-in",
        h("img.feature-art", { src: c.poster, alt: "", referrerpolicy: "no-referrer" }),
        h("div.feature-text",
          h("span.badge", row.title),
          h("h2", c.title),
          h("p.muted", [c.year, c.creator].filter(Boolean).join(" · ") || row.desc),
          h("div.row.wrap",
            h("a.btn.primary", { href: watchHref(c.source, c.id) }, vi("play"), "Play"),
            h("a.btn.ghost", { href: itemHref(c) }, vi("info"), "Details")))));
    heroPreview(box, c);
  }).catch(() => box.remove());
  root.append(box);
}

export function homePage() {
  const kids = isKids();
  const prof = profiles.current();
  const root = h("div.page.home" + (kids ? ".kids" : ""));
  const top = h("div.home-hero",
    h("div", h("h1", kids ? `Hi, ${prof.name}!` : "Watch something good"),
      h("p.muted", kids ? "Cartoons, space and animals. Picked to be family-friendly." : "Classic films, open movies, NASA, Wikimedia Commons, PeerTube, your own videos and your own media server. Free, no account, no ads.")),
    h("form.search.home-search", { role: "search", onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); location.hash = "/search" + (q ? "?q=" + encodeURIComponent(q) : ""); } },
      h("span", { html: searchIcon, style: "display:contents" }),
      h("input.input", { name: "q", type: "search", placeholder: "Search films, NASA, your videos…", "aria-label": "Search" })));
  root.append(top);
  // Offline: one clear notice (instead of every shelf failing on its own),
  // pointing at what works without a connection. Shelves refill when online.
  const offNote = h("div.offline-note", { role: "status", hidden: navigator.onLine !== false },
    vi("wifiOff"), h("div", h("strong", "You're offline."), " Downloads, your own videos and your history still work; the rest comes back when you reconnect."),
    h("div.row.wrap", h("a.btn.sm.primary", { href: "#/downloads" }, "Downloads"), h("a.btn.sm.ghost", { href: "#/library" }, "My videos"), h("a.btn.sm.ghost", { href: "#/history" }, "History")));
  const onNet = () => { if (!offNote.isConnected) { removeEventListener("online", onNet); removeEventListener("offline", onNet); return; } offNote.hidden = navigator.onLine !== false; };
  addEventListener("online", onNet); addEventListener("offline", onNet);
  root.append(offNote);
  if (kids) root.append(kidsCorner(prof));
  featured(root);

  // Continue watching
  const cont = S.resume.list().slice(0, 20);
  if (cont.length) {
    const row = h("div.shelf");
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Continue watching"), h("a.small", { href: "#/continue" }, "See all")), row));
    const needLocal = cont.some((e) => e.source === "local");
    (needLocal ? localMod().then((m) => m.list()) : Promise.resolve([])).then((recs) => {
      row.replaceChildren(...resumeTiles(cont, new Map(recs.map((r) => [r.id, r]))));
    }).catch(() => row.replaceChildren(...resumeTiles(cont)));
  }
  // Your queue (what plays next)
  const queued = S.queue.list();
  if (queued.length) {
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Your queue"), h("a.small", { href: "#/queue" }, `Edit (${queued.length})`)),
      h("div.shelf", queued.slice(0, 20).map((it, i) => tile({ ...it, ratio: "16/9" }, { href: queueHref(it), sub: [i === 0 ? "Next" : "", it.sub].filter(Boolean).join(" · "), fit: it.source === "archive" ? "contain" : "cover" })))));
  }

  // Next episodes of your own TV shows.
  const nuSec = h("div");
  root.append(nuSec);
  import("./shows.js").then((m) => m.nextUpCards()).then((cards) => {
    if (!cards.length) return;
    nuSec.replaceWith(h("section.shelf-sec", h("div.section", h("h2", "Next up in your shows"), h("a.small", { href: "#/shows" }, "All shows")),
      h("div.shelf", cards.map((x) => tile(x.card, { href: x.href, progress: x.progress })))));
  }).catch(() => {});

  // Live channels, on right now.
  const liveSlot = h("div");
  root.append(liveSlot);
  import("./live.js").then((m) => { const ls = m.liveShelf(); if (ls && liveSlot.isConnected) liveSlot.replaceWith(ls); else liveSlot.remove(); }).catch(() => liveSlot.remove());

  // Top 10 on this device (your own watch time lately; nothing leaves the device).
  const top10 = S.plays.top(10);
  if (top10.length >= 3) {
    root.append(h("section.shelf-sec.top10", h("div.section", h("h2", "Top 10 on this device"), h("span.muted.small", "from this profile's viewing lately")),
      h("div.shelf.top10-row", top10.map((e, i) => {
        const t = tile({ source: e.source || "archive", id: e.id || e.key, title: e.title, poster: e.source === "local" ? "" : e.poster, sub: e.sub || "", ratio: "16/9" }, { href: e.href, fit: e.source === "archive" ? "contain" : "cover", sub: fmt.duration(Math.round(e.sec)) + " watched" });
        t.classList.add("ranked");
        t.prepend(h("span.rank", { "aria-hidden": "true" }, String(i + 1)));
        t.setAttribute("aria-label", `Number ${i + 1}: ${e.title}`);
        return t;
      }))));
  }

  // Recommendations (only once there is some history).
  const hist = S.history.list();
  const ratings = S.ratings.all();
  const seed = becauseSeed(hist, ratings);
  if (seed) {
    const taste = buildTaste(hist, ratings, S.finishedMap());
    const seen = new Set(hist.map((e) => e.key));
    const rank = (res) => rankCandidates(taste, (res.items || []).map((c) => ({ ...c, terms: cardTerms(c) })), seen).slice(0, 18);
    const s = seed.entry.source;
    const q = seed.subjects.slice(0, 2).join(" ");
    const load = s === "nasa" ? () => nasaSearch({ q: seed.subjects[0] || "space", pageSize: 30 })
      : s === "peertube" ? () => peertubeSearch({ q: q || "blender", count: 30 })
      : s === "commons" ? () => commonsSearch({ q: seed.subjects[0] || "animation", limit: 30 })
      : (seed.subjects.length || seed.creators.length) ? () => archiveSearch({ subjects: seed.subjects, creators: seed.creators, rows: 36 })
      : null;
    if (load) root.append(shelf({ title: `Because you watched “${seed.entry.title || "that"}”`, load: () => load().then((r) => ({ items: rank(r) })), tileW: "200px" }));
    // Search terms only from public sources (never your folder names or server tags).
    const plain = topTerms(buildTaste(publicHistory(hist), ratings, S.finishedMap()), 3, { plainOnly: true });
    if (plain.length && !(plain.length === seed.subjects.length && plain.every((t) => seed.subjects.includes(t))))
      root.append(shelf({ title: "Picked for you", href: "#/stats", more: "Why?", load: () => archiveSearch({ subjects: plain, rows: 36 }).then((r) => ({ items: rank(r) })), tileW: "200px" }));
  }

  // Watch later
  const later = S.later.list();
  if (later.length) {
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Watch later"), h("a.small", { href: "#/later" }, "See all")),
      h("div.shelf", later.slice(0, 20).map((c) => tile({ ...c, ratio: c.source === "jellyfin" ? c.ratio || "2/3" : "16/9" }, { fit: c.source === "archive" ? "contain" : "cover" })))));
  }

  // Downloads (play offline)
  const offSec = h("div");
  root.append(offSec);
  dl.list().then((all) => {
    const recs = kids ? all.filter((r) => r.kids) : all;
    if (!recs.length) return;
    offSec.replaceWith(h("section.shelf-sec", h("div.section", h("h2", "Downloaded"), h("a.small", { href: "#/downloads" }, "Manage")),
      h("div.shelf", recs.slice(0, 16).map((r) => tile({ source: r.source, id: r.id, title: r.title, poster: r.poster, sub: r.label }, { href: r.href, badge: "Offline" })))));
  }).catch(() => {});

  // Your server
  const c = jf();
  if (c && jfVisible()) {
    const info = jfInfo();
    root.append(shelf({ title: "Continue on " + (info.serverName || "your server"), href: "#/server", more: "Open server", load: () => c.resume(16), ratio: "16/9",
      tileOpts: (x) => ({ ratio: "16/9", sub: x.sub || x.year, href: `#/watch/jellyfin/${x.id}` }) }));
    if (!kids) root.append(shelf({ title: "Next up", href: "#/server", load: () => c.nextUp(16), ratio: "16/9", tileOpts: () => ({ ratio: "16/9" }) }));
  }

  // My videos
  if (!kids || prof.allowLocal) {
    localMod().then(async (local) => {
      const recs = await local.list();
      if (!recs.length) return;
      const recent = recs.sort((a, b) => b.added - a.added).slice(0, 16);
      const sec = h("section.shelf-sec", h("div.section", h("h2", "My videos"), h("a.small", { href: "#/library" }, "Library")),
        h("div.shelf", recent.map((r) => tile(local.toCard(r)))));
      const anchor = root.querySelector(".src-shelves");
      anchor ? anchor.before(sec) : root.append(sec);
    }).catch(() => {});
  }

  // Free sources: curated rows mixed with collections, NASA, Commons, PeerTube.
  const src = h("div.src-shelves");
  const W = "200px";
  const curated = (id) => { const r = CURATED.find((x) => x.id === id); return shelf({ title: r.title, href: `#/browse/curated/${r.id}`, load: () => archiveCurated(r, 18), tileW: W }); };
  const nasa = (id) => { const t = NASA_TOPICS.find((x) => x.id === id); return shelf({ title: "NASA: " + t.title, href: `#/browse/nasa/${t.id}`, load: () => nasaSearch({ q: t.q, pageSize: 18 }), tileW: W }); };
  const wc = (id) => { const t = WC_TOPICS.find((x) => x.id === id); return shelf({ title: t.title + " · Wikimedia Commons", href: `#/browse/commons/${t.id}`, load: () => commonsSearch({ q: t.q, limit: 18 }), tileW: W }); };
  const pt = (id) => { const t = PT_TOPICS.find((x) => x.id === id); return shelf({ title: t.title + " · PeerTube", href: `#/browse/peertube/${t.id}`, load: () => peertubeSearch({ q: t.q, categories: t.category ? [t.category] : null, count: 18 }), tileW: W }); };
  const col = (id) => { const t = COLLECTIONS.find((x) => x.id === id); return t ? shelf({ title: t.title, href: `#/browse/${t.id}`, load: () => archiveSearch({ collection: t.id, rows: 18 }), tileW: W }) : null; };
  const rows = kids
    ? [curated("toons"), col("animationandcartoons"), nasa("artemis"), pt("kids"), pt("animals"), wc("animation"), wc("nature"), nasa("mars"), col("vintage_cartoons")]
    : [curated("blender"), curated("essentials"), col("feature_films"), nasa("artemis"), pt("blender"), col("classic_tv"), curated("noir"), wc("space"), curated("scifi"),
      col("silent_films"), pt("science"), curated("docs"), nasa("mars"), wc("history"), curated("toons"), col("animationandcartoons"), wc("nature")];
  src.append(...rows.filter(Boolean));
  root.append(src);
  root.append(h("p.muted.small.credits", "Films and TV from the Internet Archive (public domain and openly licensed collections), space videos from the NASA Image and Video Library, freely licensed videos from Wikimedia Commons, and Creative Commons videos from PeerTube (found with SepiaSearch). FreeVideo isn't affiliated with any of them."));
  return root;
}

// Kids profiles: big, bright buttons to the best places, and how much watching is left today.
export function kidsCorner(prof) {
  const cfg = wbConfig(prof);
  const used = S.wb.today();
  const lim = limitState({ usedSec: used, limitMin: cfg.limitMin, warnMin: cfg.warnMin, extraMin: S.wb.extra(wbDay()) });
  const chk = wellbeingCheck({ now: new Date(), usedSec: used, cfg, extraMin: S.wb.extra(wbDay()), bedOkUntil: S.wb.bedOkUntil() });
  const left = chk.block === "bedtime" ? "It's bedtime: videos are sleeping too." : chk.block === "limit" ? "That's all the watching for today. See you tomorrow!"
    : lim.state !== "off" ? `${Math.max(1, Math.round(lim.leftSec / 60))} minutes of watching left today` + (cfg.bedFrom ? ` · bedtime ${cfg.bedFrom}` : "") : cfg.bedFrom ? `Bedtime at ${cfg.bedFrom}` : "";
  const cont = S.resume.list()[0];
  const big = (href, label, iconName, color) => h("a.kid-tile", { href, style: `--c:${color}` }, h("span.kid-ic", { html: vicon(iconName) }), h("span", label));
  return h("section.kids-corner", { "aria-label": "Kids corner" },
    left ? h("div.kid-left" + (chk.block ? ".over" : ""), { html: vicon(chk.block === "bedtime" ? "sleep" : "timer") }, h("span", left)) : null,
    h("div.kid-grid",
      cont ? big(cont.href || "#/history", "Keep watching", "play", "#16a34a") : null,
      big("#/browse/curated/toons", "Cartoons", "movie", "#ea580c"),
      big("#/watch/channel/toons", "Cartoon TV", "tv", "#e0405e"),
      big("#/browse/nasa/artemis", "Space", "rocket", "#2563eb"),
      big("#/browse/peertube/animals", "Animals", "globe", "#15803d"),
      big("#/festival/ink-and-rubber", "Old cartoons", "star", "#a16207")));
}
