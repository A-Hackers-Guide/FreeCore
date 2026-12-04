// Extra free, keyless, CORS-enabled services used by FreeMaps:
//   Open-Meteo        weather, hourly rain, air quality (api.open-meteo.com)
//   Wikipedia / Commons / Wikidata   place summaries, nearby articles, photos (origin=*)
//   Panoramax         street-level photos (api.panoramax.xyz)
//   Transitous        public transport journeys, stops, departures (api.transitous.org, MOTIS)
// Results are cached in memory (and in sessionStorage via core `cached`).
import { fetchJSON, cached, settings } from "../core/core.js";
import { ApiError } from "./api.js";
import { decodePolyline, haversine, cumulative, bboxOf } from "./geo.js";
import { gtfsColor, text as str, httpUrl, wikiLang } from "./safe.js";

const offline = () => navigator.onLine === false;
function fail(e, what) {
  if (e && e.name === "AbortError") return e;
  if (e instanceof ApiError) return e;
  if (offline()) return new ApiError(`You're offline, so ${what} isn't available right now.`);
  const m = String(e && e.message || "");
  if (/429/.test(m)) return new ApiError(`The ${what} service is busy. Try again in a minute.`);
  return new ApiError(`Couldn't load ${what}. Check your connection and try again.`);
}
const lang = () => {
  const l = (navigator.language || "en").slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(l) ? l : "en";
};

/* ------------------------------------------------ Open-Meteo weather */

// WMO weather codes → label + emoji.
const WMO = {
  0: ["Clear", "☀️", "🌙"], 1: ["Mostly clear", "🌤️", "🌙"], 2: ["Partly cloudy", "⛅", "☁️"], 3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"], 48: ["Freezing fog", "🌫️"], 51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"],
  56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"], 61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"], 71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"], 77: ["Snow grains", "🌨️"],
  80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌧️"], 82: ["Violent showers", "⛈️"], 85: ["Snow showers", "🌨️"], 86: ["Snow showers", "❄️"],
  95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Thunderstorm, hail", "⛈️"],
};
export function wmo(code, isDay = 1) {
  const w = WMO[code] || ["Unknown", "🌡️"];
  return { label: w[0], emoji: !isDay && w[2] ? w[2] : w[1] };
}
const imperial = () => settings.get("units") === "imperial";
const unitParams = () => imperial() ? "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch" : "&wind_speed_unit=kmh";

// Current conditions, the next 24 hours and 7 days for a point.
export async function weather(lat, lon, { signal } = {}) {
  const key = `wx:${lat.toFixed(2)},${lon.toFixed(2)}:${imperial() ? "i" : "m"}`;
  try {
    return await cached(key, 15 * 60e3, async () => {
      const u = "https://api.open-meteo.com/v1/forecast?latitude=" + lat.toFixed(4) + "&longitude=" + lon.toFixed(4) +
        "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation" +
        "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,uv_index_max" +
        "&timezone=auto&forecast_days=7&forecast_hours=24" + unitParams();
      return fetchJSON(u, { signal, timeout: 15000 });
    });
  } catch (e) { throw fail(e, "the weather"); }
}
export async function airQuality(lat, lon, { signal } = {}) {
  try {
    return await cached(`aq:${lat.toFixed(2)},${lon.toFixed(2)}`, 30 * 60e3, () =>
      fetchJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=european_aqi,us_aqi,pm2_5,pm10,ozone,uv_index&timezone=auto`, { signal, timeout: 15000 }));
  } catch (e) { throw fail(e, "air quality"); }
}
// European AQI bands.
export function aqiBand(v) {
  if (v == null) return { label: "Unknown", color: "#8a9099" };
  return v <= 20 ? { label: "Good", color: "#2a9d5c" } : v <= 40 ? { label: "Fair", color: "#7cb342" } : v <= 60 ? { label: "Moderate", color: "#e8a317" }
    : v <= 80 ? { label: "Poor", color: "#f06a00" } : v <= 100 ? { label: "Very poor", color: "#e0405e" } : { label: "Extremely poor", color: "#7a1f3d" };
}

// Weather at several points along a route at the time you'd get there.
// stops: [{ lat, lon, at: Date, label }] → [{ ...stop, temp, code, pop, precip, isDay }]
export async function weatherAlong(stops, { signal } = {}) {
  const u = "https://api.open-meteo.com/v1/forecast?latitude=" + stops.map((s) => s.lat.toFixed(3)).join(",") + "&longitude=" + stops.map((s) => s.lon.toFixed(3)).join(",") +
    "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day,wind_speed_10m&timezone=GMT&forecast_days=3" + unitParams();
  let j;
  try { j = await fetchJSON(u, { signal, timeout: 15000 }); } catch (e) { throw fail(e, "the weather"); }
  const arr = Array.isArray(j) ? j : [j];
  return stops.map((s, i) => {
    const hrs = arr[i].hourly, want = s.at.getTime();
    let k = 0, best = Infinity;
    hrs.time.forEach((t, n) => { const d = Math.abs(Date.parse(t + "Z") - want); if (d < best) { best = d; k = n; } });
    return { ...s, temp: hrs.temperature_2m[k], code: hrs.weather_code[k], pop: hrs.precipitation_probability[k], precip: hrs.precipitation[k],
      isDay: hrs.is_day[k], wind: hrs.wind_speed_10m[k], units: arr[i].hourly_units };
  });
}

/* ------------------------------------------------ Wikipedia / Wikidata / Commons */

// Articles near a point, with thumbnails: [{ title, lat, lon, dist, thumb, desc, url, lang }]
export async function wikiNearby(lat, lon, { radius = 1500, limit = 12, signal } = {}) {
  const L = lang();
  const run = async (l) => {
    const u = `https://${l}.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat.toFixed(5)}|${lon.toFixed(5)}&ggsradius=${radius}&ggslimit=${limit}` +
      "&prop=pageimages|description|coordinates&piprop=thumbnail&pithumbsize=160&format=json&origin=*";
    const j = await fetchJSON(u, { signal, timeout: 12000 });
    const pages = Object.values((j.query && j.query.pages) || {});
    return pages.map((p) => {
      const c = (p.coordinates || [])[0] || {};
      return { title: str(p.title, 300), lat: c.lat, lon: c.lon, dist: isFinite(c.lat) ? haversine([lon, lat], [c.lon, c.lat]) : null, thumb: httpUrl(p.thumbnail && p.thumbnail.source) || null,
        desc: str(p.description, 300), url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, lang: l };
    }).sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  };
  try {
    return await cached(`wn:${L}:${lat.toFixed(3)},${lon.toFixed(3)}`, 3600e3, async () => {
      let r = await run(L);
      if (!r.length && L !== "en") r = await run("en");
      return r;
    });
  } catch (e) { throw fail(e, "Wikipedia"); }
}
// Summary for "en:Title" (OSM wikipedia tag) or a Wikidata id ("Q64").
export async function wikiSummary({ wikipedia, wikidata }, { signal } = {}) {
  try {
    let l, title;
    // The language goes into the host name: only real language codes ("en", "zh-yue"), never
    // "evil.example/x?" (that tag used to make the app fetch from any server).
    if (typeof wikipedia === "string" && wikipedia.includes(":")) { [l, ...title] = wikipedia.split(":"); title = title.join(":").trim(); l = wikiLang(l.trim()); if (!l) title = ""; }
    if (!title && wikidata) {
      const L = lang();
      const j = await fetchJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(wikidata)}&props=sitelinks&sitefilter=${L}wiki|enwiki&format=json&origin=*`, { signal, timeout: 12000 });
      const sl = (j.entities && j.entities[wikidata] && j.entities[wikidata].sitelinks) || {};
      const link = sl[L + "wiki"] || sl.enwiki;
      if (!link) return null;
      l = wikiLang(String(link.site || "").replace(/wiki$/, "")); title = str(link.title, 300);
      if (!l) return null;
    }
    if (!title) return null;
    return await cached(`ws:${l}:${title}`, 86400e3, async () => {
      const j = await fetchJSON(`https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { signal, timeout: 12000 });
      return { title: str(j.title, 300), extract: str(j.extract, 5000), thumb: httpUrl(j.thumbnail && j.thumbnail.source) || null, url: httpUrl(j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page), lang: l };
    });
  } catch (e) { if (e.status === 404) return null; throw fail(e, "Wikipedia"); }
}
// Wikimedia Commons photos taken near a point.
export async function commonsNearby(lat, lon, { radius = 200, limit = 10, signal } = {}) {
  try {
    return await cached(`cm:${lat.toFixed(4)},${lon.toFixed(4)}:${radius}`, 3600e3, async () => {
      const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat.toFixed(5)}|${lon.toFixed(5)}&ggsradius=${radius}&ggsnamespace=6&ggslimit=${limit}` +
        "&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=360&iiextmetadatafilter=Artist|LicenseShortName&format=json&origin=*";
      const j = await fetchJSON(u, { signal, timeout: 12000 });
      return Object.values((j.query && j.query.pages) || {}).filter((p) => p.imageinfo && /\.(jpe?g|png|webp)$/i.test(p.title)).map((p) => {
        const ii = p.imageinfo[0], md = ii.extmetadata || {};
        return { title: str(p.title, 300).replace(/^File:/, ""), thumb: httpUrl(ii.thumburl), url: httpUrl(ii.descriptionurl), artist: md.Artist ? str(md.Artist.value, 2000).replace(/<[^<>]{0,500}>/g, "").trim().slice(0, 200) : "", license: md.LicenseShortName ? str(md.LicenseShortName.value, 100) : "" };
      });
    });
  } catch (e) { throw fail(e, "photos"); }
}

/* ------------------------------------------------ Panoramax street-level imagery */

export async function streetPhotos(lat, lon, { radius = 60, limit = 8, signal } = {}) {
  const dLat = radius / 111320, dLon = radius / (111320 * Math.cos(lat * Math.PI / 180));
  try {
    const u = `https://api.panoramax.xyz/api/search?bbox=${(lon - dLon).toFixed(6)},${(lat - dLat).toFixed(6)},${(lon + dLon).toFixed(6)},${(lat + dLat).toFixed(6)}&limit=${limit * 3}`;
    const j = await fetchJSON(u, { signal, timeout: 15000 });
    return (j.features || []).map((f) => {
      const [plon, plat] = f.geometry.coordinates, a = f.assets || {}, pr = f.properties || {};
      return { id: f.id, lat: plat, lon: plon, dist: haversine([lon, lat], [plon, plat]), thumb: httpUrl(a.thumb && a.thumb.href), sd: httpUrl(a.sd && a.sd.href),
        date: pr.datetime ? new Date(pr.datetime) : null, heading: pr["view:azimuth"], pano: (pr["pers:interior_orientation"] || {}).field_of_view === 360,
        url: `https://api.panoramax.xyz/#focus=pic&pic=${encodeURIComponent(f.id)}&map=19/${plat.toFixed(6)}/${plon.toFixed(6)}` };
    }).filter((p) => p.thumb).sort((a, b) => a.dist - b.dist).slice(0, limit);
  } catch (e) { throw fail(e, "street-level photos"); }
}

/* ------------------------------------------------ Transitous (MOTIS) public transport */

const MOTIS = "https://api.transitous.org/api";
const MODE_INFO = {
  WALK: ["Walk", "walk"], BIKE: ["Bike", "bike"], CAR: ["Car", "car"], BUS: ["Bus", "bus"], COACH: ["Coach", "bus"], TRAM: ["Tram", "train"], SUBWAY: ["Metro", "train"],
  RAIL: ["Train", "train"], REGIONAL_RAIL: ["Regional train", "train"], REGIONAL_FAST_RAIL: ["Regional express", "train"], HIGHSPEED_RAIL: ["High-speed train", "train"],
  LONG_DISTANCE: ["Intercity", "train"], NIGHT_RAIL: ["Night train", "train"], SUBURBAN: ["Suburban rail", "train"], METRO: ["Metro", "train"], FERRY: ["Ferry", "directions"],
  AIRPLANE: ["Flight", "rocket"], FUNICULAR: ["Funicular", "train"], AERIAL_LIFT: ["Cable car", "train"], CABLE_CAR: ["Cable car", "train"], OTHER: ["Transit", "bus"],
};
export const transitMode = (m) => { const x = MODE_INFO[m] || MODE_INFO.OTHER; return { label: x[0], icon: x[1] }; };

// Journeys from → to ([lon, lat]). opts.time: Date, opts.arriveBy.
export async function transitPlan(from, to, { time, arriveBy = false, signal } = {}) {
  const q = new URLSearchParams({ fromPlace: `${from[1].toFixed(6)},${from[0].toFixed(6)}`, toPlace: `${to[1].toFixed(6)},${to[0].toFixed(6)}` });
  if (time) q.set("time", time.toISOString());
  if (arriveBy) q.set("arriveBy", "true");
  let j;
  try { j = await fetchJSON(`${MOTIS}/v5/plan?${q}`, { signal, timeout: 25000, retries: 1 }); }
  catch (e) { throw fail(e, "public transport"); }
  const its = (j.itineraries || []).map((it) => {
    const legs = it.legs.map((l) => {
      const coords = l.legGeometry && l.legGeometry.points ? decodePolyline(l.legGeometry.points, l.legGeometry.precision || 6) : [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]];
      return {
        mode: l.mode, ...transitMode(l.mode), walk: l.mode === "WALK", from: str(l.from.name, 200), to: str(l.to.name, 200), fromTrack: str(l.from.track || l.from.scheduledTrack, 40),
        start: new Date(l.startTime), end: new Date(l.endTime), schedStart: l.scheduledStartTime ? new Date(l.scheduledStartTime) : null,
        realTime: !!l.realTime, duration: l.duration, distance: l.distance, line: str(l.routeShortName, 40) || str(l.displayName, 80), headsign: str(l.headsign, 200),
        agency: str(l.agencyName, 200), color: gtfsColor(l.routeColor), textColor: gtfsColor(l.routeTextColor),
        stops: (l.intermediateStops || []).length, cancelled: !!l.cancelled, coords,
      };
    });
    const coords = legs.flatMap((l) => l.coords);
    return { id: it.id, start: new Date(it.startTime), end: new Date(it.endTime), duration: it.duration, transfers: it.transfers, legs, bbox: bboxOf(coords), coords, cum: cumulative(coords) };
  });
  return { itineraries: its, direct: (j.direct || []).map((d) => ({ duration: d.duration, mode: (d.legs[0] || {}).mode })) };
}
// Stops inside a bbox [w, s, e, n].
export async function transitStops(bbox, { signal } = {}) {
  const [w, s, e, n] = bbox;
  try {
    const j = await fetchJSON(`${MOTIS}/v1/map/stops?min=${s.toFixed(5)},${w.toFixed(5)}&max=${n.toFixed(5)},${e.toFixed(5)}`, { signal, timeout: 15000 });
    // Collapse platforms of the same station.
    const seen = new Map();
    for (const st of j) {
      const key = st.parentId || st.stopId;
      if (!seen.has(key)) seen.set(key, { id: key, stopId: st.stopId, name: str(st.name, 200), lat: st.lat, lon: st.lon, modes: new Set(st.modes || []) });
      else (st.modes || []).forEach((m) => seen.get(key).modes.add(m));
    }
    return [...seen.values()].map((s) => ({ ...s, modes: [...s.modes] }));
  } catch (e) { throw fail(e, "transit stops"); }
}
// The nearest Transitous stop to a point (to show departures for an OSM stop).
export async function nearestStop(lat, lon, { signal } = {}) {
  const d = 0.0025;
  const list = await transitStops([lon - d * 1.6, lat - d, lon + d * 1.6, lat + d], { signal });
  list.forEach((s) => { s.dist = haversine([lon, lat], [s.lon, s.lat]); });
  list.sort((a, b) => a.dist - b.dist);
  return list[0] && list[0].dist < 300 ? list[0] : null;
}
// Next departures at a stop.
export async function departures(stopId, { n = 12, signal } = {}) {
  let j;
  try { j = await fetchJSON(`${MOTIS}/v5/stoptimes?stopId=${encodeURIComponent(stopId)}&n=${n}`, { signal, timeout: 15000 }); }
  catch (e) { throw fail(e, "departures"); }
  return (j.stopTimes || []).map((s) => ({
    ...transitMode(s.mode), mode: s.mode, line: str(s.routeShortName, 40) || str(s.displayName, 80), headsign: str(s.headsign, 200), time: new Date(s.place.departure || s.place.arrival),
    sched: new Date(s.place.scheduledDeparture || s.place.scheduledArrival), realTime: !!s.realTime, track: str(s.place.track || s.place.scheduledTrack, 40),
    color: gtfsColor(s.routeColor), textColor: gtfsColor(s.routeTextColor), cancelled: !!(s.cancelled || s.tripCancelled), agency: str(s.agencyName, 200),
  }));
}
