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

/* ------------------------------------------- cross-app (core/intents.js) */

// "YYYY-MM-DD" and the hour (0-23) of a unix time in the forecast's zone.
export function localParts(t, tz) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24 };
  } catch { return null; }
}
// The nicest daytime hour (09:00-20:00) of forecast day `d` (an index into
// fc.daily) for being outside: least chance of rain, then dry weather, then
// closest to 20 °C. -> { day, hour } or null.
export function bestOutdoorHour(fc, d) {
  const dl = fc && fc.daily, hr = fc && fc.hourly;
  if (!dl || !hr || !Array.isArray(dl.time) || !Array.isArray(hr.time) || !(d >= 0 && d < dl.time.length)) return null;
  const start = dl.time[d], end = dl.time[d + 1] || start + 86400, now = Date.now() / 1000;
  const day = localParts(start + 43200, fc.timezone);
  if (!day) return null;
  let best = null;
  hr.time.forEach((t, i) => {
    if (t < start || t >= end || t < now - 3600) return;
    const lp = localParts(t, fc.timezone);
    if (!lp || lp.hour < 9 || lp.hour > 20) return;
    const pp = num(hr.precipitation_probability?.[i], 0, 100, 0), code = num(hr.weather_code?.[i], 0, 99, 0), temp = num(hr.temperature_2m?.[i], -100, 70, 15);
    const score = pp * 3 + (code >= 51 ? 60 : 0) + Math.abs(temp - 20);
    if (!best || score < best.score) best = { score, hour: lp.hour };
  });
  return { day: day.day, hour: best ? best.hour : null };
}
// The card "Plan outdoor event" (FreeNotes) and "Open on map" (FreeMaps) read:
// the place and, for a plan, that day and its best hour. Text and numbers only.
export function outdoorPlanCard(place, fc, d) {
  const c = weatherCard(place);
  const when = bestOutdoorHour(fc, d);
  if (!c || !when) return null;
  try { return makeCard({ ...c, data: { day: when.day, ...(when.hour != null ? { hour: when.hour } : {}) } }); } catch { return null; }
}
