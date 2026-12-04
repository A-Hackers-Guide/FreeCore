// "What's playing on this station": many Icecast servers publish the current
// song at /status-json.xsl with CORS allowed, so the page can read it (the
// in-stream ICY metadata itself can't be read: browsers hide it and most
// servers refuse the header cross-origin). In a test of 60 popular stations
// about a quarter answered. Songs seen are kept in a "Heard on radio" log
// (localStorage "freemusic.heard", newest first) with quick links to find them
// as free music, lyrics or in your library.
import { h, icon, iconBtn, clear, toast, fmt, fetchJSON, shareOrCopy, confirmDialog } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, on, onWhile } from "./store.js";
import { icecastStatusURL, icecastTitle, splitOnAir } from "./formats.js";
import { emptyState, pageHead, btn, go } from "./ui.js";

const POLL = 20000;
const unsupported = new Set(); // status URLs that never answered (this session)
const worked = new Set();      // status URLs that answered at least once
const fails = new Map();       // status URL -> failures in a row
let timer = null, curTitle = "", curUuid = "";

export const onAir = () => (curUuid && P.player.current && P.player.current.uuid === curUuid ? curTitle : "");

async function poll() {
  clearTimeout(timer);
  const t = P.player.current;
  if (!t || t.kind !== "radio" || !P.player.playing || document.visibilityState === "hidden" && !("mediaSession" in navigator)) { timer = setTimeout(poll, POLL); return; }
  const stream = t.src || (t.station && (t.station.url_resolved || t.station.url)) || "";
  const url = icecastStatusURL(stream.replace(/^http:/i, "https:"));
  if (!url || unsupported.has(url)) { set(t, ""); return; }
  // Offline: wait for the connection instead of giving up on the station.
  if (navigator.onLine === false) { timer = setTimeout(poll, POLL); return; }
  try {
    const j = await fetchJSON(url, { timeout: 8000, retries: 0 });
    const title = icecastTitle(j, stream);
    worked.add(url); fails.delete(url);
    if (P.player.current !== t) return poll();
    set(t, title);
  } catch {
    // One failure can be a hiccup: a server that answered before keeps its
    // last title and is asked again later (slower); one that never answered
    // gets a second chance before it's left alone for this session.
    const n = (fails.get(url) || 0) + 1;
    fails.set(url, n);
    if (P.player.current !== t) return;
    if (!worked.has(url) && n >= 2) { unsupported.add(url); set(t, ""); return; }
    timer = setTimeout(poll, POLL * Math.min(4, n + 1));
    return;
  }
  timer = setTimeout(poll, POLL);
}
function set(t, title) {
  const changed = title !== curTitle || t.uuid !== curUuid;
  curTitle = title; curUuid = t.uuid;
  if (!changed) return;
  emit("onair", { uuid: t.uuid, title });
  if (title) {
    logHeard(title, t);
    // Lock screens / car displays show the song, with the station as the artist.
    try { if ("mediaSession" in navigator && navigator.mediaSession.metadata) { const md = navigator.mediaSession.metadata; md.title = title; md.artist = t.title; } } catch {}
  }
}
on("track", (t) => { curTitle = ""; curUuid = t && t.uuid || ""; emit("onair", { uuid: curUuid, title: "" }); clearTimeout(timer); if (t && t.kind === "radio") timer = setTimeout(poll, 3000); });
on("state", (s) => { const t = P.player.current; if (s.playing && t && t.kind === "radio" && !timer) timer = setTimeout(poll, 1500); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && P.player.current && P.player.current.kind === "radio") poll(); });

/* ------------------------------------------------------------ the log */
const MAX = 300;
function logHeard(title, t) {
  store.update("heard", [], (l) => {
    if (l[0] && l[0].title === title && l[0].uuid === t.uuid) return l;
    return [{ title, station: t.title, uuid: t.uuid, at: Date.now() }, ...l].slice(0, MAX);
  });
  emit("heard");
}
export const heardList = () => store.get("heard", []);

export function heardPage() {
  const list = h("div");
  const page = h("div.page.heard-page",
    pageHead("Heard on radio", btn("delete", "Clear", async () => {
      if (await confirmDialog("Clear the list?", "Songs heard on radio are forgotten.", "Clear", true)) { store.set("heard", []); emit("heard"); }
    }, "ghost sm")),
    h("p.muted", "Songs that stations announced while you listened. Not every station shares this: it works with stations whose server publishes what's on air."),
    list);
  const draw = () => {
    const items = heardList();
    if (!items.length) { clear(list).append(emptyState("radio", "Nothing yet", "Play a radio station: when it says what song is on, it shows up here.", h("a.btn.primary", { href: "#/radio" }, "Radio"))); return; }
    clear(list).append(h("div.list", items.map((x) => {
      const { artist, title } = splitOnAir(x.title);
      const q = encodeURIComponent([artist, title].filter(Boolean).join(" "));
      return h("div.item.heard",
        h("span.thumb.heard-ic", { html: icon("radio") }),
        h("div.meta", h("div.title", x.title), h("div.sub", [x.station, fmt.ago ? fmt.ago(x.at) : new Date(x.at).toLocaleString()].filter(Boolean).join(" · "))),
        iconBtn("search", "Find it in FreeMusic", () => go("#/search?q=" + q)),
        iconBtn("more", "More", (e) => import("../core/core.js").then(({ menu }) => menu(e, [
          { label: "Search free music", icon: "search", onclick: () => go("#/search?in=archive&q=" + q) },
          { label: "Search your library", icon: "library", onclick: () => go("#/search?in=library&q=" + q) },
          { label: "Play the station again", icon: "radio", onclick: () => go("#/radio/station/" + encodeURIComponent(x.uuid)) },
          { label: "Copy", icon: "link", onclick: () => shareOrCopy({ text: x.title }) },
          { label: "Remove", icon: "delete", onclick: () => { store.update("heard", [], (l) => l.filter((y) => !(y.at === x.at && y.title === x.title))); emit("heard"); } },
        ]))));
    })));
  };
  draw();
  onWhile(page, "heard", draw);
  return page;
}
// A small line for Now playing / the mini player: "On air: Artist - Title".
export function onAirLine() {
  const el = h("p.onair", { "aria-live": "polite", hidden: true });
  const sync = () => {
    const title = onAir();
    el.hidden = !title;
    clear(el);
    if (title) el.append(h("span.onair-dot", { "aria-hidden": "true" }), h("span.muted.small", "On air: "), h("button.linkish", { type: "button", title: "Find this song", onclick: () => go("#/search?q=" + encodeURIComponent(title)) }, title));
  };
  sync();
  onWhile(el, "onair", sync);
  onWhile(el, "track", sync);
  return el;
}

