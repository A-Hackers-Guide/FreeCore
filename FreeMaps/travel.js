// Travel guide: Wikivoyage summaries for cities and regions (MediaWiki API,
// origin=*), local time and time zone at a place (from Open-Meteo's
// timezone=auto answer), and country facts (currency, languages, driving
// side, calling code) from a small on-device table built from Wikidata.
import { h, clear, fetchJSON, cached, fmt } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as api from "./api.js";
import * as svc from "./services.js";
import { haversine, formatLatLon } from "./geo.js";
import { text as str, httpUrl, latLon } from "./safe.js";

import { app, ico, header, errorBox, loadingBox } from "./ui.js";
// The country table (~24 KB) is only loaded when a country card is shown.
const countries = () => import("./countries.js").then((m) => m.COUNTRIES);

const lang = () => { const l = (navigator.language || "en").slice(0, 2).toLowerCase(); return /^[a-z]{2}$/.test(l) ? l : "en"; };
const VOY_LANGS = ["en", "de", "fr", "it", "es", "nl", "pl", "pt", "ru", "sv", "zh", "fi", "he", "ja", "uk", "vi", "fa", "el", "eo", "tr", "bn", "hi", "ps", "shn"];
export const countryByCode = async (code) => { const r = (await countries()).find((c) => c[0] === code); return r && { code: r[0], name: r[1], capital: r[2], capLat: r[3], capLon: r[4], population: r[5],
  currency: r[6], currencyName: r[7], calling: r[8], drive: r[9], languages: r[10], continent: r[11], area: r[12] }; };
export const flag = (code) => (code && code.length === 2 ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "");

const CITY_TYPES = /^(city|town|village|hamlet|suburb|borough|quarter|neighbourhood|county|state|province|region|country|island|archipelago|municipality|area|administrative|national park|park|nature reserve)$/i;
export function isCityLike(p) {
  const t = p.tags || {};
  return !!(t.place || t.boundary === "administrative" || t.boundary === "national_park" || CITY_TYPES.test(p.type || ""));
}

/* ------------------------------------------------ Wikivoyage */
async function voyQuery(l, params, signal) {
  const u = `https://${l}.wikivoyage.org/w/api.php?format=json&formatversion=2&origin=*&` + new URLSearchParams(params);
  return fetchJSON(u, { signal, timeout: 12000 });
}
// { title, extract, url, lang } or null. Checks the article is really near the place.
export async function wikivoyage(name, lat, lon, { signal } = {}) {
  const langs = [...new Set([lang(), "en"])].filter((l) => VOY_LANGS.includes(l));
  return cached(`voy:${langs.join(",")}:${name}:${lat.toFixed(1)},${lon.toFixed(1)}`, 86400e3, async () => {
    for (const l of langs) {
      const props = { action: "query", prop: "extracts|coordinates|info", exintro: 1, explaintext: 1, exsentences: 6, inprop: "url", redirects: 1 };
      let page = null;
      if (name) {
        const j = await voyQuery(l, { ...props, titles: name.split(",")[0].trim() }, signal);
        page = (j.query && j.query.pages || []).find((p) => !p.missing && p.extract);
        if (page && page.coordinates && page.coordinates[0] && haversine([lon, lat], [page.coordinates[0].lon, page.coordinates[0].lat]) > 80000) page = null;
        if (page && /may refer to|disambiguation/i.test(page.extract.slice(0, 200))) page = null;
      }
      if (!page) {
        const g = await voyQuery(l, { action: "query", list: "geosearch", gscoord: `${lat.toFixed(5)}|${lon.toFixed(5)}`, gsradius: 10000, gslimit: 5 }, signal);
        const hit = (g.query && g.query.geosearch || [])[0];
        if (hit) { const j = await voyQuery(l, { ...props, pageids: hit.pageid }, signal); page = (j.query && j.query.pages || [])[0]; }
      }
      if (page && typeof page.extract === "string" && typeof page.title === "string") return { title: str(page.title, 300), extract: str(page.extract, 20000), url: httpUrl(page.fullurl) || `https://${l}.wikivoyage.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`, lang: l };
    }
    return null;
  });
}

/* ------------------------------------------------ local time */
// { zone, abbr, offset (s), local: Date-like text, diffH } from the cached forecast.
export async function localTime(lat, lon) {
  const w = await svc.weather(lat, lon);
  const offset = w.utc_offset_seconds || 0;
  const diffH = (offset / 60 + new Date().getTimezoneOffset()) / 60;
  return { zone: w.timezone, abbr: w.timezone_abbreviation, offset, diffH };
}
const localClock = (offset) => new Date(Date.now() + offset * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const offText = (s) => { const m = Math.round(s / 60), sign = m < 0 ? "−" : "+", a = Math.abs(m); return `UTC${sign}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`; };
const diffText = (d) => Math.abs(d) < 0.01 ? "same time as you" : `${Math.abs(d) % 1 ? Math.abs(d).toFixed(1) : Math.abs(d)} h ${d > 0 ? "ahead of" : "behind"} you`;

/* ------------------------------------------------ the box used on place sheets and #/guide */
export function travelBox(p, { open = false } = {}) {
  const el = h("div.fm-travel");
  const timeRow = h("div.fm-row", ico("timer"), h("div.grow.muted.small", "Checking local time…"));
  const countryEl = h("div");
  const voyEl = h("div");
  let timer = 0;
  const fill = () => {
    localTime(p.lat, p.lon).then((t) => {
      const draw = () => { if (!timeRow.isConnected && timer) { clearInterval(timer); return; } clear(timeRow).append(ico("timer"), h("div.grow", h("b", `${localClock(t.offset)} local time`), h("div.muted.small", `${t.zone} (${t.abbr && !/^[+-]/.test(t.abbr) ? t.abbr + ", " : ""}${offText(t.offset)}) · ${diffText(t.diffH)}`))); };
      draw(); timer = setInterval(draw, 30e3);
    }).catch(() => timeRow.remove());
    api.countryAt(p.lat, p.lon).then(async (c) => {
      const info = c && await countryByCode(c.code);
      if (!info) { if (c && c.name) countryEl.append(h("div.fm-row", h("span.fm-flag", flag(c.code)), h("div.grow", h("b", cleanIf(c.name))))); return; }
      countryEl.append(countryCard(info));
    }).catch(() => {});
    if (isCityLike(p) || open) {
      voyEl.append(loadingBox("Looking for a travel guide…"));
      wikivoyage(p.name, p.lat, p.lon).then((v) => {
        clear(voyEl);
        if (!v) return;
        voyEl.append(h("div.fm-sec", "Travel guide"), h("div.fm-wiki", h("p", cleanIf(v.extract.length > 600 ? v.extract.slice(0, 580).replace(/\s\S*$/, "") + "…" : v.extract)),
          h("a.small", { href: v.url, target: "_blank", rel: "noopener" }, `Read “${cleanIf(v.title)}” on Wikivoyage`)));
      }).catch(() => clear(voyEl));
    }
  };
  el.append(voyEl, h("div.fm-rows", timeRow), countryEl);
  fill();
  return el;
}
export function countryCard(c) {
  return h("div.fm-country",
    h("div.fm-countryhead", h("span.fm-flag", flag(c.code)), h("div.grow", h("b", cleanIf(c.name)), h("div.muted.small", `${c.continent}${c.capital ? " · capital " + c.capital : ""}`))),
    h("div.fm-stats",
      c.currency ? h("div.fm-stat", h("span", "Currency"), h("b", `${c.currency}`), h("span", c.currencyName)) : null,
      h("div.fm-stat", h("span", "Drive on the"), h("b", c.drive === "L" ? "Left" : "Right")),
      c.calling ? h("div.fm-stat", h("span", "Calling code"), h("b", c.calling)) : null,
      c.population ? h("div.fm-stat", h("span", "Population"), h("b", fmtPop(c.population))) : null),
    c.languages ? h("p.muted.small.fm-hint", "Languages: " + c.languages) : null);
}
const fmtPop = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " billion" : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " million" : n >= 1e3 ? Math.round(n / 1e3) + " thousand" : String(n);

// #/guide?lat&lon&name — travel guide for any point.
export function guideView(params, query, isCurrent) {
  app.view("guide", "half");
  app.setSearchText("");
  const ll = latLon(query.lat, query.lon); // a link's coordinates: finite and on Earth
  let lat = ll ? ll.lat : NaN, lon = ll ? ll.lon : NaN;
  if (!ll) [lon, lat] = app.map.getCenter();
  query = { ...query, name: str(query.name, 200) };
  const node = h("div.fm-guide", header(cleanIf(query.name) || "Travel guide", { sub: query.name ? "Travel guide" : formatLatLon(lat, lon, 3), onClose: app.back }));
  app.addViewMarker({ lon, lat, el: h("div.fm-dot.start", { title: query.name || "Here" }) });
  if (!app.inView(lon, lat)) app.focus(lon, lat, Math.max(app.map.zoom, 10));
  const p = { name: query.name || "", lat, lon, tags: {}, type: "" };
  if (!query.name) {
    const box = h("div", loadingBox("Finding the nearest town…"));
    node.append(box);
    api.reverse(lat, lon, { zoom: 10 }).then((r) => {
      if (!isCurrent()) return;
      p.name = r ? r.name : "";
      node.querySelector(".fm-head h2").textContent = cleanIf(p.name) || "Travel guide";
      box.replaceWith(travelBox(p, { open: true }));
    }).catch((e) => { if (isCurrent()) box.replaceWith(errorBox(e.message)); });
  } else node.append(travelBox(p, { open: true }));
  node.append(h("p.muted.small.fm-credit", "Guides from ", h("a", { href: "https://www.wikivoyage.org", target: "_blank", rel: "noopener" }, "Wikivoyage"), " (CC BY-SA) · country facts from Wikidata · time zones via Open-Meteo."));
  void fmt;
  return node;
}
