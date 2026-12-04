// Weather and conditions from Open-Meteo (free, keyless): a compact card for
// place sheets, a full view for any point (current, next 24 h of rain like a
// mini radar strip, 7 days, sunrise/sunset, air quality), and weather along a
// route at the time you'd pass each point.
import { h, clear, dialog, fmt, settings } from "../core/core.js";
import * as svc from "./services.js";
import { sunTimes, pointAlong, formatLatLon } from "./geo.js";
import { app, ico, header, errorBox, loadingBox, distText } from "./ui.js";
import { latLon, text } from "./safe.js";

const deg = () => (settings.get("units") === "imperial" ? "°F" : "°C");
const T = (v) => (v == null ? "–" : Math.round(v) + "°");
const hourLabel = (iso) => new Date(iso.length <= 16 ? iso + ":00" : iso).toLocaleTimeString([], { hour: "numeric" });
const unit = (u) => (u === "mp/h" ? "mph" : u || "");
const compass = (d) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((d % 360) + 360) % 360 / 45) % 8];

// Small card: emoji, temperature, condition, rain in the next hours. Tap → full view.
export function weatherCard(lat, lon, name) {
  const card = h("button.fm-wxcard", { type: "button", onclick: () => app.go(`/weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&name=${encodeURIComponent(name || "")}`) },
    h("span.spinner.sm"), h("span.muted.small", "Loading weather…"));
  svc.weather(lat, lon).then((w) => {
    const c = w.current, x = svc.wmo(c.weather_code, c.is_day);
    const rainSoon = w.hourly.precipitation_probability.slice(0, 6);
    const maxPop = Math.max(...rainSoon.filter((v) => v != null), 0);
    clear(card).append(h("span.fm-wxemoji", x.emoji), h("span.grow", h("b", `${T(c.temperature_2m)} ${x.label}`),
      h("span.muted.small.block", maxPop >= 30 ? `${maxPop}% chance of rain in the next 6 hours` : `Feels like ${T(c.apparent_temperature)} · wind ${Math.round(c.wind_speed_10m)} ${unit(w.current_units.wind_speed_10m)}`)),
    ico("back", "fm-chev"));
  }).catch(() => { clear(card).append(ico("cloud"), h("span.muted.small", "Weather unavailable right now")); });
  return card;
}

// Full weather view for a point: #/weather?lat=..&lon=..&name=..
export function weatherView(params, query, isCurrent) {
  app.view("weather", "half");
  app.setSearchText("");
  const ll = latLon(query.lat, query.lon); // a link's coordinates: finite and on Earth
  const lat = ll ? ll.lat : NaN, lon = ll ? ll.lon : NaN;
  if (!ll) {
    const [clon, clat] = app.map.getCenter();
    app.replace(`/weather?lat=${clat.toFixed(4)}&lon=${clon.toFixed(4)}`);
    return h("div");
  }
  const name = text(query.name, 200);
  const title = name || "Weather";
  const node = h("div.fm-weather", header(title, { sub: name ? formatLatLon(lat, lon, 4) : "At the map centre · " + formatLatLon(lat, lon, 3), onClose: app.back }), loadingBox("Loading the forecast…"));
  app.addViewMarker({ lon, lat, el: h("div.fm-dot.start", { title }) });
  if (!app.inView(lon, lat)) app.focus(lon, lat, Math.max(app.map.zoom, 11));
  const run = async () => {
    try {
      const [w, aq] = await Promise.all([svc.weather(lat, lon), svc.airQuality(lat, lon).catch(() => null)]);
      if (!isCurrent()) return;
      node.lastChild.replaceWith(render(w, aq, lat, lon));
    } catch (e) {
      if (!isCurrent()) return;
      node.lastChild.replaceWith(errorBox(e.message, () => { node.lastChild.replaceWith(loadingBox()); run(); }));
    }
  };
  run();
  return node;
}

function render(w, aq, lat, lon) {
  const c = w.current, x = svc.wmo(c.weather_code, c.is_day), u = w.current_units;
  const hr = w.hourly, dl = w.daily;
  // Rain strip: next 24 hours of precipitation, like a tiny radar timeline.
  const maxP = Math.max(0.5, ...hr.precipitation.map((v) => v || 0));
  const strip = h("div.fm-rain", { role: "img", "aria-label": "Rain over the next 24 hours" }, hr.time.map((t, i) => h("div.fm-rainbar", { title: `${hourLabel(t)}: ${hr.precipitation[i]} ${w.hourly_units.precipitation}, ${hr.precipitation_probability[i] ?? "–"}%` },
    h("i", { style: { height: Math.max(2, (hr.precipitation[i] || 0) / maxP * 100) + "%", opacity: 0.35 + (hr.precipitation_probability[i] || 0) / 160 } }),
    i % 3 === 0 ? h("span", hourLabel(t)) : null)));
  const hours = h("div.fm-hours-row", hr.time.map((t, i) => {
    const hx = svc.wmo(hr.weather_code[i], hr.is_day[i]);
    return h("div.fm-hour", h("span.muted.small", i ? hourLabel(t) : "Now"), h("span.fm-wxemoji.sm", { title: hx.label }, hx.emoji), h("b", T(hr.temperature_2m[i])),
      hr.precipitation_probability[i] >= 20 ? h("span.small.fm-pop", hr.precipitation_probability[i] + "%") : h("span.small", " "));
  }));
  const days = h("div.list.fm-days", dl.time.map((d, i) => {
    const dx = svc.wmo(dl.weather_code[i], 1);
    const name = i === 0 ? "Today" : new Date(d + "T12:00").toLocaleDateString([], { weekday: "long" });
    return h("div.item", h("span.fm-wxemoji.sm", dx.emoji), h("span.meta", h("span.title", name), h("span.sub", dx.label + (dl.precipitation_probability_max[i] >= 20 ? ` · ${dl.precipitation_probability_max[i]}% rain` : ""))),
      h("span.fm-dayt", h("b", T(dl.temperature_2m_max[i])), h("span.muted", " " + T(dl.temperature_2m_min[i]))));
  }));
  // Sunrise / sunset: from the forecast, or computed on the device.
  const st = sunTimes(new Date(), lat, lon);
  const sr = dl.sunrise && dl.sunrise[0] ? dl.sunrise[0].slice(11) : st.sunrise ? fmt.clock(st.sunrise) : "–";
  const ss = dl.sunset && dl.sunset[0] ? dl.sunset[0].slice(11) : st.sunset ? fmt.clock(st.sunset) : "–";
  const band = aq && aq.current ? svc.aqiBand(aq.current.european_aqi) : null;
  return h("div",
    h("div.fm-wxnow", h("span.fm-wxemoji.lg", x.emoji), h("div.grow", h("div.fm-wxtemp", c.temperature_2m == null ? "–" : String(Math.round(c.temperature_2m)), h("small", deg())), h("div", x.label),
      h("div.muted.small", `Feels like ${T(c.apparent_temperature)} · humidity ${c.relative_humidity_2m}%`))),
    h("div.fm-stats",
      h("div.fm-stat", h("span", "Wind"), h("b", `${Math.round(c.wind_speed_10m)} ${unit(u.wind_speed_10m)} ${compass(c.wind_direction_10m)}`)),
      h("div.fm-stat", h("span", "Gusts"), h("b", `${Math.round(c.wind_gusts_10m)} ${unit(u.wind_gusts_10m)}`)),
      h("div.fm-stat", h("span", "Sunrise"), h("b", sr)),
      h("div.fm-stat", h("span", "Sunset"), h("b", ss)),
      dl.uv_index_max ? h("div.fm-stat", h("span", "UV today"), h("b", String(Math.round(dl.uv_index_max[0] ?? 0)))) : null,
      band ? h("div.fm-stat", h("span", "Air quality"), h("b", { style: { color: band.color } }, `${band.label} (${aq.current.european_aqi})`)) : null,
      aq && aq.current && aq.current.pm2_5 != null ? h("div.fm-stat", h("span", "PM2.5"), h("b", `${Math.round(aq.current.pm2_5)} µg/m³`)) : null),
    h("div.fm-sec", "Rain, next 24 hours"), strip,
    h("div.fm-sec", "Hourly"), hours,
    h("div.fm-sec", "7 days"), days,
    h("p.muted.small.fm-credit", "Weather data by ", h("a", { href: "https://open-meteo.com", target: "_blank", rel: "noopener" }, "Open-Meteo.com"), " (CC-BY 4.0)"));
}

// Weather at start, along the way and at the destination, at your ETA.
export async function weatherAlongDialog(route, depart = new Date()) {
  const fracs = route.distance > 30000 ? [0, 0.25, 0.5, 0.75, 1] : [0, 1];
  const total = route.cum[route.cum.length - 1] || 1;
  const stops = fracs.map((f) => {
    const at = pointAlong(route.coords, route.cum, total * f);
    return { lat: at.point[1], lon: at.point[0], at: new Date(depart.getTime() + route.duration * f * 1000), f, label: f === 0 ? "Start" : f === 1 ? "Destination" : `${distText(total * f)} along` };
  });
  const body = h("div", loadingBox("Checking the weather along your route…"));
  dialog({ title: "Weather along the route", body });
  try {
    const res = await svc.weatherAlong(stops);
    clear(body).append(h("div.list", res.map((s) => {
      const x = svc.wmo(s.code, s.isDay);
      return h("div.item", h("span.fm-wxemoji.sm", x.emoji), h("span.meta", h("span.title", s.label), h("span.sub", `${fmt.clock(s.at)} · ${x.label}${s.pop >= 20 ? ` · ${s.pop}% rain` : ""}`)),
        h("b", T(s.temp)));
    })), h("p.muted.small", "Forecast for when you'd pass each point if you left now. Data: Open-Meteo.com"));
  } catch (e) { clear(body).append(errorBox(e.message)); }
}
