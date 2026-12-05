// Extra sections for a place sheet: coordinates in every format (decimal,
// DMS, UTM, Plus Code), weather, Wikipedia summary, nearby articles,
// Wikimedia Commons photos, Panoramax street-level photos and live
// departures for transit stops. Everything loads lazily and is cached.
import { h, clear, fmt } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as svc from "./services.js";
import { formatLatLon, formatDMS, toUTM, olcEncode } from "./geo.js";
import { app, ico, ibtn, copyText, errorBox, loadingBox, distText, lineBadge } from "./ui.js";
import { weatherCard } from "./weather.js";
import { rainNote } from "./radar.js";
import { travelBox, isCityLike } from "./travel.js";
import { stopLinesBox } from "./stoplines.js";

const isStop = (p) => {
  const t = p.tags || {};
  return t.highway === "bus_stop" || /^(station|halt|tram_stop|subway_entrance)$/.test(t.railway || "") || /^(platform|station|stop_position)$/.test(t.public_transport || "") ||
    /bus stop|station|tram stop|halt/i.test(p.type || "") || t.amenity === "bus_station";
};

// Coordinates block with a copy button per format.
export function coordFormats(lat, lon) {
  const utm = toUTM(lat, lon);
  const rows = [
    ["Decimal", formatLatLon(lat, lon, 6)],
    ["Degrees, minutes, seconds", formatDMS(lat, lon)],
    ["Plus Code", olcEncode(lat, lon, 11)],
    utm ? ["UTM", utm.text] : null,
  ].filter(Boolean);
  return h("div.fm-coords", rows.map(([k, v]) => h("div.fm-coordrow", h("span.muted.small", k), h("span.mono.grow", v), ibtn("copy", "Copy " + k, () => copyText(v, k + " copied"), "sm"))));
}

export { isStop };
export function placeExtras(p) {
  const el = h("div.fm-extras");
  const wikiBox = h("div");
  const depBox = h("div");
  const linesBox = h("div");
  let wikiKey = null, depLoaded = false;
  const details = (title, iconName, load) => {
    const d = h("details.fm-more", h("summary", ico(iconName), h("span", title)));
    const box = h("div.fm-morebody");
    d.append(box);
    d.addEventListener("toggle", () => { if (d.open && !box.dataset.loaded) { box.dataset.loaded = "1"; load(box); } });
    return d;
  };
  el.append(
    h("div.fm-sec", "Weather"), weatherCard(p.lat, p.lon, p.pin ? "" : p.name), rainNote(p.lat, p.lon),
    depBox, linesBox, wikiBox,
    isCityLike(p) ? travelBox(p) : details("Local time and country", "guide", (box) => box.append(travelBox(p))),
    details("Photos nearby", "camera", (box) => photos(box, p)),
    details("Street-level imagery", "visibility", (box) => street(box, p)),
    details("Nearby on Wikipedia", "article", (box) => nearbyWiki(box, p)),
    details("Coordinates and Plus Code", "myLocation", (box) => box.append(coordFormats(p.lat, p.lon))));
  const update = () => {
    const t = p.tags || {};
    const key = t.wikipedia || t.wikidata || null;
    if (key && key !== wikiKey) {
      wikiKey = key;
      clear(wikiBox).append(loadingBox("Loading from Wikipedia…"));
      svc.wikiSummary({ wikipedia: t.wikipedia, wikidata: t.wikidata }).then((s) => {
        clear(wikiBox);
        if (!s || !s.extract) return;
        wikiBox.append(h("div.fm-sec", "About"), h("div.fm-wiki", s.thumb ? h("img", { src: s.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : null,
          h("p", cleanIf(s.extract.length > 420 ? s.extract.slice(0, 400).replace(/\s\S*$/, "") + "…" : s.extract)),
          s.url ? h("a.small", { href: s.url, target: "_blank", rel: "noopener" }, "Read more on Wikipedia") : null));
      }).catch(() => clear(wikiBox));
    }
    if (!depLoaded && isStop(p)) { depLoaded = true; departuresBox(depBox, p.lat, p.lon, p.name); linesBox.append(stopLinesBox(p)); }
  };
  update();
  return { el, update };
}

// Live departures for the nearest Transitous stop.
export async function departuresBox(box, lat, lon, name, stopId) {
  clear(box).append(h("div.fm-sec", "Departures"), loadingBox("Loading departures…"));
  try {
    let id = stopId;
    if (!id) { const st = await svc.nearestStop(lat, lon); if (!st) { clear(box); return; } id = st.stopId; }
    const deps = await svc.departures(id, { n: 14 });
    clear(box).append(h("div.fm-sec.row", h("span.grow", "Departures"), ibtn("history", "Refresh", () => departuresBox(box, lat, lon, name, id), "sm")));
    if (!deps.length) { box.append(h("p.muted.small.fm-hint", "No departures found in the next hours.")); return; }
    box.append(h("div.list.fm-deps", deps.map((d) => {
      const mins = Math.round((d.time - Date.now()) / 60000);
      const late = Math.round((d.time - d.sched) / 60000);
      return h("div.item" + (d.cancelled ? ".cancelled" : ""), lineBadge(d),
        h("span.meta", h("span.title", cleanIf(d.headsign || d.label)), h("span.sub", [d.track ? "Platform " + cleanIf(String(d.track)) : null, d.realTime ? (late > 0 ? `${late} min late` : "on time") : "scheduled", d.cancelled ? "cancelled" : null].filter(Boolean).join(" · "))),
        h("span.fm-depmin", mins <= 0 ? "now" : mins < 60 ? mins + " min" : fmt.clock(d.time)));
    })), h("p.muted.small.fm-credit", "Live data from ", h("a", { href: "https://transitous.org", target: "_blank", rel: "noopener" }, "Transitous"), " where available."));
  } catch (e) { clear(box).append(h("div.fm-sec", "Departures"), errorBox(e.message, () => departuresBox(box, lat, lon, name, stopId))); }
}

async function photos(box, p) {
  box.append(loadingBox("Looking for photos…"));
  try {
    const list = await svc.commonsNearby(p.lat, p.lon, { radius: p.osm ? 150 : 250 });
    clear(box);
    if (!list.length) { box.append(h("p.muted.small", "No freely licensed photos taken here yet.")); return; }
    box.append(h("div.fm-photos", list.filter((ph) => ph.url && ph.thumb).map((ph) => h("a.fm-photo", { href: ph.url, target: "_blank", rel: "noopener", title: cleanIf(`${ph.title}${ph.artist ? " · " + ph.artist : ""}${ph.license ? " · " + ph.license : ""}`) },
      h("img", { src: ph.thumb, alt: cleanIf(ph.title), loading: "lazy", referrerpolicy: "no-referrer" })))),
    h("p.muted.small", "Photos from Wikimedia Commons. Tap one for the author and license."));
  } catch (e) { clear(box).append(errorBox(e.message, () => { clear(box); photos(box, p); })); }
}

async function street(box, p) {
  box.append(loadingBox("Looking for street-level photos…"));
  try {
    let list = await svc.streetPhotos(p.lat, p.lon, { radius: 60 });
    if (!list.length) list = await svc.streetPhotos(p.lat, p.lon, { radius: 250 });
    clear(box);
    if (!list.length) { box.append(h("p.muted.small", "No street-level photos here yet. Anyone can add some on Panoramax.")); return; }
    box.append(h("div.fm-photos", list.map((ph) => h("a.fm-photo", { href: ph.url, target: "_blank", rel: "noopener", title: `${distText(ph.dist)} away${ph.date ? " · " + ph.date.toLocaleDateString() : ""}` },
      h("img", { src: ph.thumb, alt: "Street-level photo", loading: "lazy", referrerpolicy: "no-referrer" }), h("span.fm-photodist", distText(ph.dist))))),
    h("p.muted.small", "Street-level photos from ", h("a", { href: "https://panoramax.fr", target: "_blank", rel: "noopener" }, "Panoramax"), ", the open alternative to Street View."));
  } catch (e) { clear(box).append(errorBox(e.message, () => { clear(box); street(box, p); })); }
}

async function nearbyWiki(box, p) {
  box.append(loadingBox("Searching Wikipedia…"));
  try {
    const list = await svc.wikiNearby(p.lat, p.lon);
    clear(box);
    if (!list.length) { box.append(h("p.muted.small", "No Wikipedia articles about places nearby.")); return; }
    box.append(h("div.list", list.map((w) => h("button.item", { type: "button", onclick: () => {
      if (isFinite(w.lat)) app.openPlace({ id: `pt:${w.lat.toFixed(6)},${w.lon.toFixed(6)}`, name: w.title, lat: w.lat, lon: w.lon, address: w.desc, type: "Wikipedia", icon: "article", tags: { wikipedia: `${w.lang}:${w.title}` } });
      else window.open(w.url, "_blank", "noopener");
    } },
      w.thumb ? h("span.thumb", h("img", { src: w.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" })) : h("span.thumb", ico("article")),
      h("span.meta", h("span.title", cleanIf(w.title)), h("span.sub", cleanIf([w.desc, w.dist != null ? distText(w.dist) : null].filter(Boolean).join(" · "))))))));
  } catch (e) { clear(box).append(errorBox(e.message, () => { clear(box); nearbyWiki(box, p); })); }
}
