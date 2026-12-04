// Health & body screen: heat stress for exercise (heat index and estimated
// WBGT with sports flags), cold exposure (wind chill and frostbite time) and
// the "how might the weather feel" indices people ask for: pressure change
// (migraine), joint pain (arthritis) and breathing (asthma: air quality,
// pollen, cold air, thunderstorms). Computed on the device from the forecast
// FreeWeather already has; nothing extra is downloaded.
import { h } from "../core/core.js";
import * as W from "./wx.js";
import { T, tTime, tDay, sunAltitude, POLLEN, pollenLevel } from "./wx.js";
import { hourIndex } from "./model.js";
import { chart } from "./charts.js";
import { tile, loading, pageHead, placeLine } from "./ui.js";
import { heatIndex, heatWord, windChill, frostbiteMinutes, coldWord, wbgt, wbgtRisk, solarEstimate, pressureIndex, jointIndex, breathingIndex, hourlyBody } from "./wellness.js";

const LEVEL_COLORS = ["#1fa463", "#7cc443", "#e6b800", "#ff8a00", "#e5383b"];
const scoreColor = (s) => LEVEL_COLORS[s >= 80 ? 4 : s >= 60 ? 3 : s >= 35 ? 2 : s >= 15 ? 1 : 0];
const FLAG_COLORS = { white: "#c9cfd6", green: "#1fa463", yellow: "#e6b800", red: "#e5383b", black: "#222" };

function meter(score) {
  return h("div.wx-meter", { role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(score) }, h("i", { style: { width: score + "%", background: scoreColor(score) } }));
}
// Worst pollen level (0–4) in the air-quality data for hour index k.
function pollenAt(aq, t) {
  if (!aq?.hourly?.time) return null;
  const k = aq.hourly.time.findIndex((x) => x >= t - 1800);
  if (k < 0) return null;
  let worst = null;
  for (const key of Object.keys(POLLEN)) { const v = aq.hourly[key]?.[k]; if (v != null) worst = Math.max(worst ?? 0, pollenLevel(key, v).level); }
  return worst;
}
const aqiAt = (aq, t) => { if (!aq?.hourly?.time) return null; const k = aq.hourly.time.findIndex((x) => x >= t - 1800); return k < 0 ? null : aq.hourly.us_aqi?.[k] ?? null; };

export function bodyPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, hr = fc.hourly, tz = fc.timezone, i = hourIndex(fc), c = fc.current, lat = fc.latitude, lon = fc.longitude;
  const page = h("div.page.wx-r4", pageHead("Health & body"), placeLine(place));
  const sunAlt = (t) => sunAltitude(t * 1000, lat, lon);
  // Now.
  const solarNow = solarEstimate(sunAlt(Date.now() / 1000), c.cloud_cover ?? 0);
  const hiNow = heatIndex(c.temperature_2m, c.relative_humidity_2m), hw = heatWord(hiNow);
  const wbNow = wbgt({ tC: c.temperature_2m, rh: c.relative_humidity_2m, kmh: c.wind_speed_10m, solar: solarNow }), wr = wbgtRisk(wbNow);
  const wcNow = windChill(c.temperature_2m, c.wind_speed_10m), cw = coldWord(wcNow), fb = frostbiteMinutes(wcNow);
  // Indices for today (next 24 h worst case).
  const pi = pressureIndex(hr.pressure_msl, i);
  const day = Array.from({ length: 24 }, (_, k) => i + k).filter((k) => k < hr.time.length);
  const dropNext = (() => { let d = 0; for (const k of day) { const a = hr.pressure_msl[k], b = hr.pressure_msl[Math.min(hr.time.length - 1, k + 12)]; if (a != null && b != null) d = Math.max(d, a - b); } return d; })();
  const coldest = day.reduce((b, k) => (hr.temperature_2m[k] < hr.temperature_2m[b] ? k : b), day[0]);
  const ji = jointIndex({ tC: hr.temperature_2m[coldest], rh: hr.relative_humidity_2m[coldest], pressureDrop: dropNext, precipProb: Math.max(...day.map((k) => hr.precipitation_probability[k] ?? 0)) });
  const thunder = day.some((k) => (hr.cape?.[k] ?? 0) >= 800 && (hr.precipitation_probability[k] ?? 0) >= 30);
  const bi = (() => {
    let worst = null;
    for (const k of day.filter((_, n) => n % 3 === 0)) {
      const t = hr.time[k];
      const b = breathingIndex({ aqi: aqiAt(s.aq, t), pollen: pollenAt(s.aq, t), tC: hr.temperature_2m[k], rh: hr.relative_humidity_2m[k], thunder });
      if (b && (!worst || b.score > worst.score)) worst = { ...b, t };
    }
    return worst;
  })();

  const isHot = (c.temperature_2m ?? 0) >= 20, isCold = (wcNow ?? 99) <= 5;
  const heatTile = tile("Exercise heat (WBGT)", "sun",
    h("p.big", wbNow == null ? "–" : (W.units().temp === "f" ? Math.round(wbNow * 1.8 + 32) + "°F" : wbNow.toFixed(1) + "°C")),
    h("p.small.wx-flagline", h("span.wx-flag", { style: { background: FLAG_COLORS[wr.flag] || "#c9cfd6" }, "aria-hidden": "true" }), h("strong", wr.word), h("span.muted", ` · ${wr.flag} flag`)),
    h("p.small.muted", wr.advice));
  const hiTile = tile("Heat index", "sun", h("p.big", T(hiNow)), h("p.small", h("strong", hw.word)), h("p.small.muted", hw.advice || "Feels close to the air temperature."));
  const coldTile = tile("Cold exposure", "cloud", h("p.big", T(wcNow)), h("p.small", h("strong", cw.word), wcNow < (c.temperature_2m ?? 0) - 1 ? h("span.muted", " · wind chill") : null),
    h("p.small.muted", fb ? `Frostbite on exposed skin in ${fb[0] ? fb[0] + "–" : "under "}${fb[1]} minutes. ${cw.advice}` : cw.advice || "No frostbite risk."));
  page.append(h("div.tiles", ...(isCold && !isHot ? [coldTile, heatTile, hiTile] : [heatTile, hiTile, coldTile])));

  // Sensitivity indices.
  const idx = (title, ic, r, sub) => tile(title, ic, h("p.big", r ? r.word : "–"), r ? meter(r.score) : null, h("p.small.muted", sub));
  page.append(h("section.card.wx-card", h("h2", "How the weather may feel today"),
    h("div.tiles",
      idx("Pressure change (migraine)", "speed", pi, pi ? `${pi.drop ? "Falling" : "Rising"} ${W.PR(pi.swing)} within a day, around ${tDay(hr.time[pi.at], tz)} ${tTime(hr.time[pi.at], tz)}. Swings of 5 hPa or more are a commonly reported trigger.` : "No pressure data."),
      idx("Joints (arthritis)", "person", ji, ji ? [ji.parts.cold >= 15 ? "cold" : null, ji.parts.damp >= 10 ? "damp air" : null, ji.parts.drop >= 10 ? "falling pressure" : null, ji.parts.rain >= 6 ? "rain" : null].filter(Boolean).join(", ").replace(/^./, (x) => x.toUpperCase()) || "Mild, dry and steady: a kind day for joints." : ""),
      idx("Breathing (asthma)", "globe", bi, bi ? (bi.main ? `Main factor: ${bi.main}${bi.t ? " around " + tTime(bi.t, tz) : ""}.` : "Air quality, pollen and temperature all look easy on the lungs.") + (thunder && pollenAt(s.aq, hr.time[i]) >= 2 ? " Thunderstorms during pollen season can trigger sudden asthma." : "") : "Waiting for air quality and pollen…")),
    h("p.small.muted", "Population-level guides from what people commonly report, not a diagnosis. Everyone's triggers differ; keep your own diary and follow your doctor's advice.")));

  // Next 48 hours: heat index, WBGT and wind chill.
  const rows = hourlyBody(hr, i, 48, sunAlt);
  const tv = (x) => (x == null ? null : W.tempVal(x));
  page.append(h("section.card.wx-card", h("h2", "Next 48 hours"), chart({ times: rows.map((r) => r.t), tz, height: 210, series: [
    { label: "Temperature", values: rows.map((r) => tv(r.temp)), color: "#8e9cab", dash: [4, 3], fmt: (x) => Math.round(x) + "°" },
    { label: "WBGT (estimate)", values: rows.map((r) => tv(r.wbgt)), color: "#e5484d", fmt: (x) => Math.round(x) + "°" },
    { label: "Heat index", values: rows.map((r) => tv(r.heat)), color: "#f08c2e", fmt: (x) => Math.round(x) + "°" },
    { label: "Wind chill", values: rows.map((r) => tv(r.chill)), color: "#2f86e8", fmt: (x) => Math.round(x) + "°" },
  ] }), (() => {
    // Best hours for a hard workout today: lowest WBGT in daylight, not too cold.
    const ok = rows.slice(0, 24).filter((r) => sunAlt(r.t + 1800) > -3 && r.wbgt != null && (r.chill ?? 0) > -15);
    if (!ok.length) return null;
    const best = ok.reduce((b, r) => (Math.abs(r.wbgt - 12) < Math.abs(b.wbgt - 12) ? r : b));
    const risky = ok.filter((r) => r.wbgt >= 28);
    return h("p.small", h("strong", "Best time for a hard workout: "), `${tTime(best.t, tz)} (WBGT ${T(best.wbgt)}, ${wbgtRisk(best.wbgt).word.toLowerCase()} heat stress).`,
      risky.length ? h("span", ` Avoid ${tTime(risky[0].t, tz)}–${tTime(risky.at(-1).t + 3600, tz)} if you can.`) : null);
  })(),
  h("p.small.muted", "WBGT is estimated from temperature, humidity, wind and sunshine (forecast cloud and sun angle), not measured; real values in full sun on asphalt can be higher. Heat index is the NWS formula (shade). Wind chill is the North American formula; frostbite times from Environment Canada.")));

  // Daily outlook of the three indices.
  const days = [];
  for (let d = 0; d < 5; d++) {
    const from = fc.daily.time.findIndex((t) => t > Date.now() / 1000 - 86400) + d;
    if (from < 0 || from >= fc.daily.time.length) break;
    const t0 = fc.daily.time[from], ks = hr.time.map((t, k) => [t, k]).filter(([t]) => t >= t0 && t < t0 + 86400).map(([, k]) => k);
    if (!ks.length) continue;
    const p = pressureIndex(hr.pressure_msl, ks[0]);
    const cold = ks.reduce((b, k) => (hr.temperature_2m[k] < hr.temperature_2m[b] ? k : b), ks[0]);
    const drop = Math.max(0, ...ks.map((k) => (hr.pressure_msl[k] ?? 0) - (hr.pressure_msl[Math.min(hr.time.length - 1, k + 12)] ?? 0)));
    const j = jointIndex({ tC: hr.temperature_2m[cold], rh: hr.relative_humidity_2m[cold], pressureDrop: drop, precipProb: Math.max(...ks.map((k) => hr.precipitation_probability[k] ?? 0)) });
    const hot = ks.reduce((b, k) => (hr.temperature_2m[k] > hr.temperature_2m[b] ? k : b), ks[0]);
    const wb = wbgt({ tC: hr.temperature_2m[hot], rh: hr.relative_humidity_2m[hot], kmh: hr.wind_speed_10m[hot], solar: solarEstimate(sunAlt(hr.time[hot] + 1800), hr.cloud_cover[hot] ?? 0) });
    days.push({ t: t0, p, j, wb });
  }
  const cell = (r) => (r ? h("td", h("span.wx-dot", { style: { background: scoreColor(r.score) } }), r.word) : h("td", "–"));
  page.append(h("section.card.wx-card", h("h2", "Next days"), h("div.table-wrap", h("table.hours",
    h("thead", h("tr", h("th", ""), h("th", "Pressure"), h("th", "Joints"), h("th", "Peak WBGT"))),
    h("tbody", days.map((d, k) => h("tr", h("td", h("strong", k === 0 ? "Today" : tDay(d.t + 43200, tz))), cell(d.p), cell(d.j),
      h("td", h("span.wx-dot", { style: { background: FLAG_COLORS[wbgtRisk(d.wb).flag] } }), `${T(d.wb)} ${wbgtRisk(d.wb).word.toLowerCase()}`))))))));
  return page;
}
