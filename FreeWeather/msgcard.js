// FreeMessenger share card for FreeWeather (core/messenger.js, README
// "Messenger integration"). Pure: no DOM, so tests/share-cards.test.mjs runs it.
//   weatherCard  { kind: "weather", title: place name, subtitle: now + today,
//                  route: "#/?lat=..&lon=..&name=..", data: { temp, code } }
//   The route is read back by safe.js parseHashLaunch (app.js handleLaunch),
//   so opening a card shows the forecast for that spot.
// temp is °C as the forecast gives it (the receiver shows its own units);
// code is the WMO weather code.
import { makeCard, cleanRoute, cleanText, CARD_LIMITS } from "../core/messenger.js";
import { text, latLon, num } from "./safe.js";

const enc = encodeURIComponent;
const at4 = (v) => (+v).toFixed(4);

// "#/?lat=..&lon=..&name=.." or null. A name that can't travel in a route as
// it is (":" in "Data: Bay" reads like an address to the route check, a very
// long name doesn't fit) is simplified, then shortened; without one it's left out.
export function weatherRoute({ lat, lon, name } = {}) {
  const ll = latLon(lat, lon);
  if (!ll) return null;
  const head = `#/?lat=${at4(ll.lat)}&lon=${at4(ll.lon)}`;
  const full = cleanText(text(name, 400), CARD_LIMITS.title);
  for (const n of [full, full.replace(/[:\\]+/g, " ").replace(/\s+/g, " ").trim()]) {
    let cps = Array.from(n);
    while (cps.length) {
      const r = head + "&name=" + enc(cps.join("").trim());
      if (cleanRoute(r)) return r;
      if (r.length <= CARD_LIMITS.route) break; // refused for its content, not its length
      cps = cps.slice(0, cps.length - Math.max(1, Math.ceil(cps.length / 8)));
    }
  }
  return cleanRoute(head);
}

// place: { name, lat, lon }; now: { temp, code, summary } (summary: a ready-made line of text).
export function weatherCard(place, now = {}) {
  if (!place || typeof place !== "object") return null;
  const ll = latLon(place.lat, place.lon);
  if (!ll) return null;
  const route = weatherRoute({ lat: ll.lat, lon: ll.lon, name: place.name });
  if (!route) return null;
  const data = {};
  const temp = num(now.temp, -100, 70);
  const code = num(now.code, 0, 99);
  if (temp != null) data.temp = Math.round(temp * 10) / 10;
  if (code != null) data.code = Math.round(code);
  try {
    return makeCard({ app: "weather", kind: "weather", title: cleanText(text(place.name, 400), CARD_LIMITS.title) || `${ll.lat.toFixed(2)}, ${ll.lon.toFixed(2)}`,
      subtitle: text(now.summary, 400), route, data: Object.keys(data).length ? data : undefined });
  } catch { return null; }
}
