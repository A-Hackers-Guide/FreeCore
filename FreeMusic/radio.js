// Radio pages: browse by genre / country / language, near me, favourites,
// recently played, search, and a page per station.
import { h, icon, iconBtn, dialog, debounce, clear, fmt, toast, menu, shareOrCopy, downloadBlob, pickFiles, registerCommand, isPicking } from "../core/core.js";
import * as P from "./player.js";
import { favStations, history, stationTrack, compactStation, onWhile, store, emit, hashStr, plural } from "./store.js";
import { searchStations, topStations, stationTags, stationCountries, stationLanguages, stationsByUuid, stationsNear, nearCountry, countryName, flag, GENRES, isInsecure } from "./sources.js";
import { stationList, stationRow, skeletonRows, emptyState, errorState, loadInto, section, btn, likeButton, artBox, friendly, go, sendCard, sendLabel } from "./ui.js";
import { stationCard } from "./msgcard.js";
import { parseM3U, parsePLS, toM3U } from "./library.js";
import { startRadio } from "./radiofrom.js";

const TABS = [["popular", "Popular"], ["near", "Near me"], ["favourites", "Your stations"], ["recent", "Recent"], ["countries", "Countries"], ["languages", "Languages"]];

function genreChips(active) {
  return h("div.chips.genre-chips", { role: "list" },
    GENRES.map((g) => h("a.chip" + (g === active ? ".on" : ""), { href: "#/radio/tag/" + encodeURIComponent(g), role: "listitem" }, g)),
    h("button.chip.more-chip", { type: "button", onclick: moreGenres }, "More genres…"));
}
async function moreGenres() {
  const body = h("div.stack", h("div.loading", h("div.spinner")));
  let close;
  dialog({ title: "All genres", body, wide: true, onOpen: (_, c) => { close = c; } });
  try {
    const tags = await stationTags();
    const filter = h("input.input", { type: "search", placeholder: "Filter genres", "aria-label": "Filter genres" });
    const box = h("div.chips.wrap.tag-cloud");
    const render = () => {
      const q = filter.value.trim().toLowerCase();
      clear(box).append(...tags.filter((t) => !q || t.name.includes(q)).slice(0, 250).map((t) =>
        h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(t.name), onclick: () => close() }, t.name, h("span.count", fmt.num(t.stationcount)))));
    };
    filter.addEventListener("input", render);
    render();
    clear(body).append(filter, box);
    filter.focus();
  } catch (e) { clear(body).append(errorState(e, null, "genres")); }
}

// A station list with "Load more" paging.
function pagedStations(fetchPage, { pageSize = 40, empty } = {}) {
  const wrap = h("div.stack");
  let offset = 0, all = [];
  const listBox = h("div");
  const more = h("button.btn.ghost.block", { type: "button" }, "Load more");
  const load = async () => {
    more.disabled = true; more.textContent = "Loading…";
    try {
      const { items, raw } = await fetchPage(offset, pageSize);
      offset += pageSize;
      all = all.concat(items.filter((s) => !all.some((x) => x.stationuuid === s.stationuuid)));
      clear(listBox).append(all.length ? stationList(all) : empty || emptyState("radio", "No stations found", "Try another genre, country or search."));
      more.hidden = raw < pageSize;
    } catch (e) {
      if (!all.length) clear(listBox).append(errorState(e, () => { clear(listBox).append(skeletonRows(8)); load(); }, "stations"));
      else toast("Couldn't load more: " + friendly(e));
    }
    more.disabled = false; more.textContent = "Load more";
  };
  more.addEventListener("click", load);
  listBox.append(skeletonRows(8));
  wrap.append(listBox, more);
  more.hidden = true;
  load();
  return wrap;
}

function stationSearchBox(initial = "") {
  const results = h("div.search-results");
  const input = h("input.input", { type: "search", value: initial, placeholder: "Search 50,000+ stations by name", "aria-label": "Search radio stations", autocomplete: "off" });
  const run = debounce(() => {
    const q = input.value.trim();
    if (q.length < 2) { clear(results); return; }
    clear(results).append(section(`Stations matching "${q}"`, null, pagedStations((offset, limit) => searchStations({ name: q }, { offset, limit }), { pageSize: 30 })));
  }, 350);
  input.addEventListener("input", run);
  if (initial) run();
  return { box: h("label.search", { html: icon("search") }, input), results, input };
}

export function radioPage(query) {
  const tab = TABS.some(([k]) => k === query.tab) ? query.tab : "popular";
  const s = stationSearchBox(query.q || "");
  const body = h("div");
  const tabs = h("div.chips.tabs", { role: "tablist", "aria-label": "Radio sections" }, TABS.map(([k, l]) =>
    h("a.chip" + (k === tab ? ".on" : ""), { href: "#/radio" + (k === "popular" ? "" : "?tab=" + k), role: "tab", "aria-selected": k === tab ? "true" : "false" }, l)));
  const page = h("div.page.radio-page",
    h("div.page-head", h("h1", "Radio"), h("a.btn.ghost.sm", { href: "#/alarm" }, h("span", { html: icon("timer"), style: "display:contents" }), "Alarm clock")),
    s.box, s.results,
    h("div.section", h("h2", "Genres")), genreChips(),
    h("div.tabs-wrap", tabs),
    body);
  const views = {
    popular: () => pagedStations((offset, limit) => topStations({ offset, limit })),
    near: nearView,
    favourites: favouritesView,
    recent: recentView,
    countries: countriesView,
    languages: languagesView,
  };
  body.append(views[tab]());
  return page;
}

function nearView() {
  const code = store.get("country", "") || nearCountry();
  const wrap = h("div.stack");
  const change = btn("place", code ? "Change country" : "Choose your country", () => chooseCountry().then((c) => { if (c) { store.set("country", c); go("#/radio?tab=near&c=" + c); } }), "ghost sm");
  if (!code) {
    wrap.append(emptyState("place", "Where are you?", "Your browser didn't say which country you're in. Pick one to see local stations.", change));
    return wrap;
  }
  const geoBox = h("div");
  const useGeo = btn("myLocation", "Stations near my location", () => geoStations(geoBox, useGeo), "ghost sm");
  if (!("geolocation" in navigator)) useGeo.hidden = true;
  wrap.append(h("div.row.wrap", h("h2.grow", flag(code) + " Stations in " + countryName(code)), useGeo, change), geoBox,
    pagedStations((offset, limit) => searchStations({ countrycode: code }, { offset, limit })));
  return wrap;
}
// Precise "near me": the browser's location (asked once, never stored or sent
// anywhere except as rounded coordinates to Radio Browser's search).
function geoStations(box, button) {
  button.disabled = true;
  clear(box).append(h("div.loading", h("div.spinner"), h("p.muted.small", "Finding your location…")));
  navigator.geolocation.getCurrentPosition((pos) => {
    const { latitude: lat, longitude: lon } = pos.coords;
    button.hidden = true;
    clear(box).append(section("Within 150 km of you", null,
      pagedStations((offset, limit) => stationsNear(lat, lon, { km: 150, offset, limit }), { empty: emptyState("place", "No stations nearby", "No stations within 150 km list their location. Try the country list below.") })));
  }, (err) => {
    button.disabled = false;
    clear(box).append(h("p.note.small", h("span", { html: icon("warning") }), err.code === 1 ? "Location access was blocked. You can still browse by country." : "Couldn't get your location."));
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
}
async function chooseCountry() {
  let resolve;
  const p = new Promise((r) => { resolve = r; });
  const body = h("div.stack", h("div.loading", h("div.spinner")));
  let close;
  dialog({ title: "Choose a country", body, onOpen: (_, c) => { close = c; } }).then(() => resolve(null));
  try {
    const list = await stationCountries();
    const filter = h("input.input", { type: "search", placeholder: "Filter countries", "aria-label": "Filter countries" });
    const box = h("div.list.pick.scroll");
    const render = () => {
      const q = filter.value.trim().toLowerCase();
      clear(box).append(...list.filter((c) => !q || countryName(c.iso_3166_1, c.name).toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).map((c) =>
        h("button.item", { type: "button", onclick: () => { resolve(c.iso_3166_1); close(); } }, h("span.flag", flag(c.iso_3166_1)), h("div.meta", h("div.title", countryName(c.iso_3166_1, c.name))), h("span.muted.small", fmt.num(c.stationcount)))));
    };
    filter.addEventListener("input", render);
    render();
    clear(body).append(filter, box);
    filter.focus();
  } catch (e) { clear(body).append(errorState(e, null, "countries")); }
  return p;
}

function favouritesView() {
  const wrap = h("div");
  const render = () => {
    const favs = favStations.all();
    const io = iconBtn("more", "Import or export stations", (e) => menu(e, [
      { label: "Export stations (JSON)", icon: "download", onclick: () => exportStations("json") },
      { label: "Export stations (M3U playlist)", icon: "download", onclick: () => exportStations("m3u") },
      { label: "Import stations…", icon: "upload", onclick: importStations },
    ]));
    clear(wrap).append(favs.length ? h("div.stack", h("div.row", h("p.muted.grow", `${favs.length} saved station${favs.length === 1 ? "" : "s"}`),
      btn("play", "Play all", () => P.setQueue(favs.map(stationTrack), 0, { keepOrder: true }), "sm"), io), stationList(favs))
      : emptyState("heart", "No saved stations yet", "Tap the heart next to a station to keep it here, and on the home page.", btn("upload", "Import stations", importStations, "ghost sm")));
  };
  render();
  onWhile(wrap, "favs", render);
  return wrap;
}
// Station favourites as a file: FreeMusic JSON (full details) or M3U (any player).
function exportStations(fmtName) {
  const favs = favStations.all();
  if (!favs.length) return toast("No saved stations to export.");
  if (fmtName === "json") downloadBlob(new Blob([JSON.stringify({ format: "freemusic-stations", version: 1, exported: new Date().toISOString(), stations: favs }, null, 2)], { type: "application/json" }), "freemusic-stations.json");
  else downloadBlob(new Blob([toM3U("FreeMusic stations", favs.map(stationTrack))], { type: "audio/x-mpegurl" }), "freemusic-stations.m3u8");
}
export async function importStations(file) {
  if (!(file instanceof Blob)) [file] = await pickFiles({ accept: ".json,.m3u,.m3u8,.pls,application/json,audio/x-mpegurl,audio/x-scpls", multiple: false });
  if (!file) return;
  if (file.size > 20e6) return toast("That file is too big to be a station list.");
  const text = await file.text();
  let list = [];
  try {
    if (text.trim().startsWith("{") || text.trim().startsWith("[")) {
      const j = JSON.parse(text);
      list = (Array.isArray(j) ? j : j.stations || []).filter((s) => s && (s.url_resolved || s.url) && s.name);
    } else {
      const m = /^\s*\[playlist\]/i.test(text) ? parsePLS(text) : parseM3U(text);
      list = m.entries.filter((e) => /^https?:\/\//i.test(e.loc)).map((e) => ({ stationuuid: "u" + hashStr(e.loc), name: e.info.title || e.loc.split("/")[2], url_resolved: e.loc, url: e.loc }));
    }
  } catch { return toast("That file couldn't be read."); }
  const have = new Set(favStations.all().map((s) => s.stationuuid));
  // Web streams only (compactStation drops other addresses), a sane number of them.
  const add = list.slice(0, 5000).map(compactStation).filter((s) => s.stationuuid && s.url_resolved && !have.has(s.stationuuid) && have.add(s.stationuuid));
  store.set("favStations", [...favStations.all(), ...add]);
  emit("favs");
  toast(add.length ? `Imported ${plural(add.length, "station")}.` : "No new stations in that file.");
}
function recentView() {
  const wrap = h("div");
  const render = () => {
    const list = history.stations();
    clear(wrap).append(list.length ? stationList(list) : emptyState("history", "Nothing played yet", "Stations you listen to show up here, so your regulars are one tap away. Try a genre to start.", h("a.btn", { href: "#/radio/tag/jazz" }, "Jazz"), h("a.btn", { href: "#/radio/tag/news" }, "News"), h("a.btn", { href: "#/radio/map" }, "Radio map")));
  };
  render();
  onWhile(wrap, "history", render);
  return wrap;
}
function countriesView() {
  const wrap = h("div");
  loadInto(wrap, skeletonRows(10), async () => {
    const list = await stationCountries();
    const near = nearCountry();
    const filter = h("input.input.filter", { type: "search", placeholder: "Filter countries", "aria-label": "Filter countries" });
    const grid = h("div.country-grid");
    const render = () => {
      const q = filter.value.trim().toLowerCase();
      clear(grid).append(...list.filter((c) => !q || countryName(c.iso_3166_1, c.name).toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
        .sort((a, b) => (b.iso_3166_1 === near) - (a.iso_3166_1 === near) || b.stationcount - a.stationcount)
        .map((c) => h("a.country", { href: "#/radio/country/" + c.iso_3166_1 }, h("span.flag", flag(c.iso_3166_1)), h("span.ellipsis.grow", countryName(c.iso_3166_1, c.name)), h("span.muted.small", fmt.num(c.stationcount)))));
    };
    filter.addEventListener("input", render);
    render();
    return h("div.stack", filter, grid);
  }, "countries");
  return wrap;
}
function languagesView() {
  const wrap = h("div");
  loadInto(wrap, skeletonRows(10), async () => {
    const list = await stationLanguages();
    const filter = h("input.input.filter", { type: "search", placeholder: "Filter languages", "aria-label": "Filter languages" });
    const grid = h("div.country-grid");
    const render = () => {
      const q = filter.value.trim().toLowerCase();
      clear(grid).append(...list.filter((l) => !q || l.name.includes(q)).map((l) =>
        h("a.country", { href: "#/radio/language/" + encodeURIComponent(l.name) }, h("span.ellipsis.grow.cap", l.name), h("span.muted.small", fmt.num(l.stationcount)))));
    };
    filter.addEventListener("input", render);
    render();
    return h("div.stack", filter, grid);
  }, "languages");
  return wrap;
}

function listPage(title, sub, params, extra) {
  return h("div.page",
    h("a.back-link", { href: "#/radio" }, h("span", { html: icon("back"), style: "display:contents" }), "Radio"),
    h("div.page-head", h("h1.cap", title), extra || null),
    sub ? h("p.muted", sub) : null,
    pagedStations((offset, limit) => searchStations(params, { offset, limit })));
}
export function radioTagPage({ tag }) {
  return h("div", listPage(tag, "Stations tagged “" + tag + "”, most popular first.", { tag, tagExact: "true" }), h("div.page.pt0", genreChips(tag)));
}
export function radioCountryPage({ code }) {
  code = code.toUpperCase();
  return listPage(flag(code) + " " + countryName(code), "The most popular stations in " + countryName(code) + ".", { countrycode: code });
}
export function radioLanguagePage({ lang }) {
  return listPage(lang, `Stations broadcasting in ${lang}.`, { language: lang, languageExact: "true" });
}

export function stationPage({ id }) {
  const page = h("div.page");
  loadInto(page, skeletonRows(3), async () => {
    let s = favStations.all().find((x) => x.stationuuid === id) || history.stations().find((x) => x.stationuuid === id);
    try { const r = await stationsByUuid([id]); if (r && r[0]) s = r[0]; } catch (e) { if (!s) throw e; }
    if (!s) throw Object.assign(new Error("Station not found"), { status: 404 });
    s = compactStation(s);
    const t = stationTrack(s);
    const tags = s.tags.split(",").map((x) => x.trim()).filter(Boolean);
    const similar = h("div");
    // FreeMessenger card for this station (palette too, while this page is open).
    const card = stationCard(s);
    if (card) registerCommand({ id: "music:send-station", label: () => sendLabel("this station "), icon: "chat", keywords: ["messenger", "message", "chat", "share", "radio"], when: () => page.isConnected, run: () => sendCard(card) });
    if (tags[0]) loadInto(similar, skeletonRows(5), async () => {
      const { items } = await searchStations({ tag: tags[0], tagExact: "true" }, { limit: 16 });
      const list = items.filter((x) => x.stationuuid !== s.stationuuid).slice(0, 12);
      return list.length ? section(`More ${tags[0]} stations`, "#/radio/tag/" + encodeURIComponent(tags[0]), stationList(list)) : null;
    }, "similar stations");
    return h("div",
      h("a.back-link", { href: "#/radio" }, h("span", { html: icon("back"), style: "display:contents" }), "Radio"),
      h("div.hero",
        artBox({ title: s.name, art: s.favicon }, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Live radio"),
          h("h1", s.name),
          h("p.muted", [flag(s.countrycode) + " " + (s.countrycode ? countryName(s.countrycode, s.country) : s.country), s.language, [s.codec, s.bitrate ? s.bitrate + " kbps" : ""].filter(Boolean).join(" ")].filter((x) => x && x.trim()).join(" · ")),
          h("div.row.wrap.actions",
            btn("play", "Listen", () => P.setQueue([t], 0, { keepOrder: true }), "primary"),
            likeButton(t),
            btn("radio", "Station radio", () => startRadio(t), "ghost"),
            btn("record", "Record", () => import("./radiorec.js").then((m) => m.recordStation(t)), "ghost"),
            card ? btn("chat", isPicking() ? "Send to chat" : "Send in FreeMessenger", () => sendCard(card), isPicking() ? "primary msg-send" : "ghost msg-send") : null,
            iconBtn("share", "Share station", () => shareOrCopy({ title: s.name, text: `${s.name} (live radio)`, url: location.origin + location.pathname + "#/radio/station/" + encodeURIComponent(s.stationuuid) })),
            s.homepage ? h("a.btn.ghost", { href: s.homepage, target: "_blank", rel: "noopener noreferrer" }, h("span", { html: icon("link"), style: "display:contents" }), "Website") : null),
          isInsecure(s) ? h("p.note.small", h("span", { html: icon("warning") }), "Streams over plain HTTP only; it may be blocked on secure pages.") : null)),
      tags.length ? h("div.chips.wrap", tags.slice(0, 20).map((tg) => h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(tg) }, tg))) : null,
      similar);
  }, "this station");
  return page;
}
export { stationRow };
