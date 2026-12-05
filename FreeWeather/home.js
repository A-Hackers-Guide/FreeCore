// Home: current conditions over an animated sky, alerts, the hourly strip,
// 15-minute precipitation, the 16-day list with temperature range bars and
// detail tiles (UV, sun, moon, wind, humidity, pressure, visibility, air...).
// Also the day detail page.
import { h, icon, iconBtn, fmt, toast, shareOrCopy, sendToMessenger, menu, clear, isPicking, returnCard, actionFor } from "../core/core.js";
import { weatherCard, outdoorPlanCard } from "./msgcard.js";
import * as W from "./wx.js";
import { codeLabel, T, P, PR, D, tTime, tHour, tDay, tDayLong, tDate, moon, moonSVG, uvInfo, usAqi, euAqi, dewComfort, visLabel, dirName, BFT, beaufort } from "./wx.js";
import { hourIndex, dayIndex, nextHours, summary, pressureTrend, daylight, dayRange, shareText, nowcast } from "./model.js";
import { makeScene, skyClass, applyInk } from "./scene.js";
import { alertBanner, alertDetail } from "./alerts.js";
import { chart } from "./charts.js";
import { wxIcon, tile, compass, sunArc, rangeBar, windArrow, updated, placeLine, go, empty, loading } from "./ui.js";
import * as places from "./places.js";
import { dialog } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { adviceCard, commuteCard, timelineCard, riskTiles, voiceEl, recordNotes } from "./cards.js";
import { a11yCard, fullSummary } from "./a11y.js";
import { sunFor } from "./tz.js";
import { moonTimes } from "./astro.js";
import { storyCard, changesCard } from "./story-ui.js";
import { plantsCard } from "./plants-ui.js";
import { feelsWhy } from "./story.js";
import { burnMinutes, burnText, skinById } from "./health.js";
import { wxFmt } from "./ui.js";
import { dayKind, hourChanceKind, kindWord } from "./precip.js";

/* ----------------------------------------------------------------- hero */
function hero(place, s, { onRefresh }) {
  const c = s.fc.current, d = dayIndex(s.fc), dl = s.fc.daily;
  const el = h("section.wx-hero." + skyClass(c.weather_code, c.is_day).split(" ").join("."), { "aria-label": `Now in ${place.name}` });
  applyInk(el, c.weather_code, !!c.is_day);
  const scene = makeScene(c.weather_code, !!c.is_day);
  const placeBtn = h("button.hero-place", { type: "button", title: "Switch place", onclick: (e) => placeMenu(e) },
    place.gps ? h("span", { html: icon("myLocation"), class: "pin" }) : null, h("span.ellipsis", place.name), h("span", { html: icon("chevron"), class: "chev" }));
  el.append(scene.el, h("div.hero-in",
    h("div.hero-top", placeBtn, h("span.grow"), iconBtn("chat", sendLabel("this forecast "), () => sendWeather(place, s), "hero-btn wx-send"), iconBtn("history", "Refresh", onRefresh, "hero-btn")),
    h("p.hero-sub", places.label(place)),
    h("div.hero-main",
      h("div.hero-temp", T(c.temperature_2m)),
      h("div.hero-cond", wxIcon(c.weather_code, !!c.is_day, "lg"), h("div", h("strong", codeLabel(c.weather_code)), h("span", `Feels like ${T(c.apparent_temperature)}`), h("span", `H ${T(dl.temperature_2m_max[d])} · L ${T(dl.temperature_2m_min[d])}`)))),
    h("p.hero-summary", summary(s.fc) || " "),
    voiceEl(s.fc),
    recordNotes(place, s.fc),
    h("p.hero-upd", updated(s.t, s), s.fc.currentFromHourly ? h("span.small", " · now from the saved hourly forecast") : null)));
  return el;
}

export function placeMenu(e) {
  const all = places.all(), cur = places.current();
  menu(e, [
    ...all.map((p) => ({ label: p.name + (cur && p.id === cur.id ? "  ✓" : ""), icon: p.gps ? "myLocation" : "place", onclick: () => places.select(p.id) })),
    "-",
    { label: "Use my location", icon: "myLocation", onclick: () => places.locate().catch((err) => toast(err.message)) },
    { label: "Add or manage places", icon: "edit", onclick: () => go("#/places") },
  ]);
}

/* --------------------------------------------------------------- hourly */
// Arrow keys move along a strip/list with ONE tab stop (roving tabindex):
// Left/Right (Up/Down for vertical lists), Home/End. Enter follows links as usual.
export function rovingKeys(container, selector, { vertical = false } = {}) {
  const items = () => [...container.querySelectorAll(selector)];
  items().forEach((el, i) => el.setAttribute("tabindex", i ? "-1" : "0"));
  container.addEventListener("keydown", (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === (vertical ? "ArrowDown" : "ArrowRight")) j = Math.min(list.length - 1, i + 1);
    else if (e.key === (vertical ? "ArrowUp" : "ArrowLeft")) j = Math.max(0, i - 1);
    else if (e.key === "Home") j = 0; else if (e.key === "End") j = list.length - 1;
    if (j == null || j === i) return; // at the ends, let focus leave (TV remotes)
    e.preventDefault(); e.stopPropagation();
    list[i].setAttribute("tabindex", "-1"); list[j].setAttribute("tabindex", "0");
    list[j].focus();
    list[j].scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  return container;
}

function hourlyStrip(s) {
  const fc = s.fc, tz = fc.timezone, rows = nextHours(fc, 27);
  const dl = fc.daily, d0 = dayIndex(fc);
  const events = [];
  // Polar day / night: no sunrise or sunset to mark (Open-Meteo puts both at midnight).
  for (let d = d0; d < d0 + 2 && d < dl.time.length; d++) { const su = sunFor(dl, d); if (su.kind === "normal") { events.push({ t: su.rise, kind: "sunrise" }); events.push({ t: su.set, kind: "sunset" }); } }
  const strip = h("div.hourly", { role: "list", "aria-label": "Next 27 hours. Use the arrow keys to move hour by hour." });
  rows.forEach((r, i) => {
    const temp = i === 0 ? fc.current.temperature_2m : r.temperature_2m, pp = r.precipitation_probability ?? 0;
    const say = `${i === 0 ? "Now" : tDay(r.t, tz) + " " + tHour(r.t, tz)}: ${T(temp)}, ${codeLabel(r.weather_code).toLowerCase()}${pp >= 10 ? `, ${pp}% chance of ${kindWord(hourChanceKind(r))}` : ""}, wind ${W.W(r.wind_speed_10m)} from ${dirName(r.wind_direction_10m) || "–"}`;
    strip.append(h("div.hr", { role: "listitem", tabindex: "-1", "aria-label": say },
      h("span.hr-t", { "aria-hidden": "true" }, i === 0 ? "Now" : tHour(r.t, tz)),
      wxIcon(r.weather_code, !!r.is_day),
      h("strong.hr-temp", { "aria-hidden": "true" }, T(temp)),
      h("span.hr-p" + (pp >= 30 ? ".on" : ""), { "aria-hidden": "true" }, pp >= 10 ? (pp + "%") : " "),
      h("span.hr-w", { "aria-hidden": "true" }, windArrow(r.wind_direction_10m), Math.round(W.windVal(r.wind_speed_10m)))));
    const ev = events.find((e) => e.t > r.t && e.t <= r.t + 3600);
    if (ev && i < rows.length - 1) strip.append(h("div.hr.ev", { role: "listitem", tabindex: "-1", "aria-label": `${ev.kind === "sunrise" ? "Sunrise" : "Sunset"} at ${tTime(ev.t, tz)}` }, h("span.hr-t", { "aria-hidden": "true" }, tTime(ev.t, tz)), h("span.wxi", { html: icon(ev.kind === "sunrise" ? "sun" : "moon") }), h("strong.hr-temp.small", { "aria-hidden": "true" }, ev.kind === "sunrise" ? "Sunrise" : "Sunset"), h("span.hr-p", " "), h("span.hr-w", " ")));
  });
  rovingKeys(strip, ".hr");
  return h("section.card.wx-card", h("div.card-h", h("h2", "Hourly"), h("a.small", { href: "#/charts" }, "Graphs")), strip);
}

// 15-minute precipitation bars for the next 3 hours (only when something falls).
function minutely(s, place = null) {
  const m = s.fc.minutely_15;
  if (!m || !m.time) return null;
  const now = Date.now() / 1000;
  const rows = m.time.map((t, i) => ({ t, p: m.precipitation[i] || 0 })).filter((r) => r.t >= now - 900).slice(0, 12);
  if (!rows.some((r) => r.p >= 0.1)) return null;
  const max = Math.max(1, ...rows.map((r) => r.p));
  const radar = h("p.small.radar-line", { hidden: true, role: "status" });
  if (place) import("./nowcast-ui.js").then((m) => m.fillRadarLine(radar, place, s)).catch(() => {});
  return h("section.card.wx-card",
    h("div.card-h", h("h2", "Next 3 hours"), h("a.small", { href: "#/nowcast" }, "Next hour by radar")),
    h("p.small", nowcast(s.fc) || ""), radar,
    h("div.minutely", { "aria-hidden": "true" }, rows.map((r) => h("div.mb", { title: `${tTime(r.t, s.fc.timezone)}: ${P(r.p)}` }, h("i", { style: { height: Math.max(2, (r.p / max) * 100) + "%" } })))),
    h("p.sr-only", "Every 15 minutes: " + rows.map((r) => `${tTime(r.t, s.fc.timezone)} ${P(r.p)}`).join(", ") + "."),
    h("div.minutely-x.small.muted", h("span", "Now"), h("span", tTime(rows[Math.floor(rows.length / 2)].t, s.fc.timezone)), h("span", tTime(rows.at(-1).t, s.fc.timezone))));
}

/* ---------------------------------------------------------------- daily */
function dailyList(s, n = 16, place = null) {
  const fc = s.fc, tz = fc.timezone, dl = fc.daily, d0 = dayIndex(fc);
  const days = Math.min(n, dl.time.length - d0);
  const { min, max } = dayRange(fc, days);
  const list = h("div.daily", { role: "list", "aria-label": `${days} days. Up and down arrow keys move between days; Enter opens one.` });
  for (let k = 0; k < days; k++) {
    const d = d0 + k, pp = dl.precipitation_probability_max[d] ?? 0;
    const say = `${k === 0 ? "Today" : tDayLong(dl.time[d], tz)}: ${codeLabel(dl.weather_code[d]).toLowerCase()}, high ${T(dl.temperature_2m_max[d])}, low ${T(dl.temperature_2m_min[d])}${pp >= 10 ? `, ${pp}% chance of ${kindWord(dayKind(dl, d))}` : ""}`;
    list.append(h("a.dayrow", { href: "#/day/" + k, role: "listitem", "aria-label": say, dataset: { t: String(dl.time[d]) } },
      h("span.day-n", k === 0 ? "Today" : k === 1 && false ? "Tomorrow" : tDay(dl.time[d], tz), h("span.small.muted.day-date", tDate(dl.time[d], tz))),
      wxIcon(dl.weather_code[d], true),
      h("span.day-p" + (pp >= 30 ? ".on" : ""), pp >= 10 ? pp + "%" : ""),
      h("span.day-lo", T(dl.temperature_2m_min[d])),
      rangeBar(dl.temperature_2m_min[d], dl.temperature_2m_max[d], min, max, k === 0 ? fc.current.temperature_2m : null),
      h("span.day-hi", T(dl.temperature_2m_max[d]))));
  }
  rovingKeys(list, ".dayrow", { vertical: true });
  // "How sure?" dots fill in once the daily ensemble is known (cached 6 h).
  if (place) import("./confidence-ui.js").then((m) => m.decorateDays(place, fc, list)).catch(() => {});
  return h("section.card.wx-card", h("div.card-h", h("h2", `${days}-day forecast`), h("a.small", { href: "#/charts?range=16d" }, "Trend")), list,
    place ? h("p.small.muted.sure-key", h("span.sure.sure-high"), " very sure ", h("span.sure.sure-medium"), " fairly sure ", h("span.sure.sure-low"), " not very sure ", h("span.sure.sure-verylow"), " very uncertain · ", h("a", { href: "#/verify" }, "How good has it been?")) : null);
}

/* ---------------------------------------------------------------- tiles */
function tiles(s) {
  const fc = s.fc, c = fc.current, tz = fc.timezone, d = dayIndex(fc), dl = fc.daily, i = hourIndex(fc);
  const out = [];
  const uv = uvInfo(c.uv_index), uvMax = dl.uv_index_max[d];
  out.push(tile("UV index", "sun", h("p.big", Math.round(c.uv_index ?? 0), h("span.small", " " + uv.label)),
    h("div.scale.uv", h("b", { style: { left: Math.min(100, ((c.uv_index ?? 0) / 11) * 100) + "%" } })),
    h("p.small.muted", `Today's max ${Math.round(uvMax ?? 0)} (${uvInfo(uvMax).label.toLowerCase()}). ${uv.advice || ""}`),
    (() => { const sk = W.store.get("skin", null); if (!sk?.type || (c.uv_index ?? 0) < 1) return h("a.small", { href: "#/uv" }, "Sunburn time for your skin →"); return h("a.small", { href: "#/uv" }, `Burn time now (${skinById(sk.type).name}): ${burnText(burnMinutes(c.uv_index, sk.type))}`); })()));
  const dlt = daylight(fc), su = sunFor(dl, d);
  if (su.kind === "normal") out.push(tile("Sun", "sun", sunArc(dlt.sunrise, dlt.sunset),
    h("div.row.spread", h("span", h("span.small.muted", "Sunrise "), h("strong", tTime(dlt.sunrise, tz))), h("span", h("span.small.muted", "Sunset "), h("strong", tTime(dlt.sunset, tz)))),
    h("p.small.muted", `Daylight ${W.dur(dlt.length)}${dlt.change != null ? ` (${dlt.change >= 0 ? "+" : "−"}${Math.abs(Math.round(dlt.change / 60))} min ${Math.abs(dlt.change) < 60 ? Math.abs(Math.round(dlt.change)) + " s" : ""} vs yesterday)`.replace(/ \)/, ")") : ""}`)));
  else out.push(tile("Sun", "sun", h("p.big.polar", su.kind === "night" ? "Polar night" : su.kind === "day" ? "Midnight sun" : "–"),
    h("p.small", su.label || ""), polarNext(dl, d, tz)));
  const m = moon();
  out.push(tile("Moon", "moon", h("div.row", h("span", { html: moonSVG(m.phase, 56) }), h("div", h("strong", m.name), h("p.small.muted", `${Math.round(m.illum * 100)}% lit · day ${Math.round(m.age)}`))),
    (() => { const mt = moonTimes(dl.time[d], fc.latitude, fc.longitude); return h("p.small", mt.alwaysUp ? "Up all day" : mt.alwaysDown ? "Doesn't rise today" : [mt.rise ? "Rises " + tTime(mt.rise, tz) : "", mt.set ? "Sets " + tTime(mt.set, tz) : ""].filter(Boolean).join(" · ")); })(),
    h("p.small.muted", `Full moon ${tDate(m.nextFull, tz)} · New moon ${tDate(m.nextNew, tz)}`)));
  const bft = beaufort(c.wind_speed_10m);
  out.push(tile("Wind", "navigation", h("div.row.wind-row", compass(c.wind_direction_10m, c.wind_speed_10m, c.wind_gusts_10m, 112),
    h("div.stack.tight", h("span", h("span.small.muted", "From "), h("strong", dirName(c.wind_direction_10m) + " " + Math.round(c.wind_direction_10m ?? 0) + "°")),
      h("span", h("span.small.muted", "Gusts "), h("strong", W.W(c.wind_gusts_10m))), h("span.small.muted", `Force ${bft} · ${BFT[bft]}`)))));
  out.push(tile("Humidity", "tune", h("p.big", Math.round(c.relative_humidity_2m) + "%"),
    h("p.small.muted", `Dew point ${T(c.dew_point_2m)} · ${dewComfort(c.dew_point_2m)}`)));
  const pt = pressureTrend(fc);
  out.push(tile("Pressure", "speed", h("p.big", PR(c.pressure_msl).split(" ")[0], h("span.small", " " + PR(c.pressure_msl).split(" ")[1])),
    h("p.small", h("span", { html: icon(pt.trend === "rising" ? "add" : pt.trend === "falling" ? "remove" : "straighten"), class: "trend-ic" }), ` ${pt.trend[0].toUpperCase() + pt.trend.slice(1)}`, pt.trend !== "steady" ? ` (${W.dPress(pt.delta)} in 3 h)` : ""),
    h("p.small.muted", pt.trend === "falling" && pt.delta < -3 ? "Falling fast: unsettled weather is likely." : pt.trend === "rising" ? "Rising: weather tends to improve." : "")));
  out.push(tile("Visibility", "globe", h("p.big", D(c.visibility)), h("p.small.muted", visLabel(c.visibility))));
  const fw = feelsWhy(c, wxFmt(tz));
  out.push(tile("Feels like", "person", h("p.big", T(c.apparent_temperature)),
    h("p.small", fw.headline), fw.reasons.length ? h("p.small.muted", fw.reasons[0]) : null));
  const past24 = fc.hourly.precipitation.slice(Math.max(0, i - 23), i + 1).reduce((a, b) => a + (b || 0), 0);
  const next24 = fc.hourly.precipitation.slice(i + 1, i + 25).reduce((a, b) => a + (b || 0), 0);
  out.push(tile("Precipitation", "cloud", h("p.big", P(past24)), h("p.small.muted", "in the last 24 h"), h("p.small", `${P(next24)} expected in the next 24 h`)));
  const cc = c.cloud_cover;
  out.push(tile("Clouds", "cloud", h("p.big", Math.round(cc ?? 0) + "%"), h("p.small.muted", cc < 20 ? "Clear sky" : cc < 50 ? "Some clouds" : cc < 85 ? "Mostly cloudy" : "Overcast")));
  if (s.aq && s.aq.current) {
    const a = usAqi(s.aq.current.us_aqi), e = euAqi(s.aq.current.european_aqi);
    out.push(h("a.card.wx-tile.link", { href: "#/air" }, h("h3.tile-h", h("span", { html: icon("globe"), style: "display:contents" }), "Air quality"),
      h("p.big", s.aq.current.us_aqi ?? "–", h("span.small", " " + a.label)),
      h("div.scale.aqi", h("b", { style: { left: Math.min(100, ((s.aq.current.us_aqi || 0) / 300) * 100) + "%" } })),
      h("p.small.muted", `US AQI · European ${s.aq.current.european_aqi ?? "–"} (${e.label.toLowerCase()})`)));
  }
  out.push(...riskTiles(s));
  return h("div.tiles", out);
}

// In polar night / midnight sun: when does it end (within the forecast)?
function polarNext(dl, d, tz) {
  for (let k = d + 1; k < dl.time.length; k++) {
    const su = sunFor(dl, k);
    if (su.kind === "normal") return h("p.small.muted", `Next sunrise ${tDayLong(dl.time[k], tz)} at ${tTime(su.rise, tz)}.`);
  }
  return h("p.small.muted", `Lasts beyond the ${dl.time.length - d}-day forecast.`);
}

/* ----------------------------------------------------------------- page */
export function homePage(place, s, { onRefresh }) {
  if (!s) return loading();
  const fc = s.fc;
  const page = h("div.page.wx-home");
  page.append(hero(place, s, { onRefresh }));
  // The whole forecast in words, first thing for screen readers.
  page.append(h("section.sr-only", { "aria-label": "Forecast in words" }, h("h2", "Forecast summary"), h("p", fullSummary(place, s))));
  if (s.stale || s.fc.expired) page.append(staleBanner(s, onRefresh));
  if (place.temp) page.append(h("div.card.wx-save", h("span.grow", `${place.name} isn't in your places.`), h("button.btn.primary.sm", { type: "button", onclick: () => { places.add(place); toast(`Saved ${place.name}.`); } }, "Save place")));
  if (s.alerts && s.alerts.length) page.append(h("div.alerts", s.alerts.slice(0, 3).map((a) => alertBanner(a, { onOpen: () => dialog({ title: cleanIf(a.title), body: alertDetail(a, fc.timezone) }) })),
    s.alerts.length > 3 ? h("a.small", { href: "#/alerts" }, `All ${s.alerts.length} alerts`) : null));
  const mins = minutely(s, place);
  // "Why so warm / cold?" only from history already on the device (no request).
  const whySlot = h("div.why-slot", { hidden: true });
  import("./why-ui.js").then((m) => m.whyCardFromCache(place, s)).then((c) => { if (c) whySlot.replaceWith(c); }).catch(() => {});
  page.append(h("div.home-cols",
    h("div.col-a", hourlyStrip(s), storyCard(s), mins, timelineCard(s), dailyList(s, 16, place)),
    h("div.col-b", adviceCard(s), whySlot, plantsCard(s), changesCard(place, s), commuteCard(s, place), tiles(s),
      h("div.quick",
        h("a.card.q", { href: "#/radar" }, h("span", { html: icon("map") }), h("strong", "Rain radar"), h("span.small.muted", "Animated, last 2 hours")),
        h("a.card.q", { href: "#/activities" }, h("span", { html: icon("walk") }), h("strong", "Best time to…"), h("span.small.muted", "Run, cycle, BBQ, stars")),
        h("a.card.q", { href: "#/climate" }, h("span", { html: icon("history") }), h("strong", "This day in history"), h("span.small.muted", "Last year, normals, records")),
        h("a.card.q", { href: "#/air" }, h("span", { html: icon("globe") }), h("strong", "Air & pollen"), h("span.small.muted", "AQI, PM2.5, ozone, pollen")),
        h("a.card.q", { href: "#/maps" }, h("span", { html: icon("layers") }), h("strong", "Weather maps"), h("span.small.muted", "Wind, temperature, satellite")),
        h("a.card.q", { href: "#/astro" }, h("span", { html: icon("moon") }), h("strong", "Night sky"), h("span.small.muted", "Moon, meteors, aurora")),
        h("a.card.q", { href: "#/garden" }, h("span", { html: icon("sun") }), h("strong", "Garden"), h("span.small.muted", "Frost dates, degree days, soil")),
        h("a.card.q", { href: "#/records" }, h("span", { html: icon("equalizer") }), h("strong", "Records"), h("span.small.muted", "Month by month, this month vs normal")),
        h("a.card.q", { href: "#/models" }, h("span", { html: icon("listView") }), h("strong", "Models & confidence"), h("span.small.muted", "ECMWF, GFS, ICON… ensembles")),
        h("a.card.q", { href: "#/year" }, h("span", { html: icon("history") }), h("strong", "This year so far"), h("span.small.muted", "Rain to date, degree days")),
        h("a.card.q", { href: "#/uv" }, h("span", { html: icon("sun") }), h("strong", "Sun & skin"), h("span.small.muted", "Burn time, vitamin D")),
        h("a.card.q", { href: "#/trips" }, h("span", { html: icon("route") }), h("strong", "Trips & packing"), h("span.small.muted", "Weather for your travel dates")),
        h("a.card.q", { href: "#/light" }, h("span", { html: icon("photo") }), h("strong", "Photo light"), h("span.small.muted", "Golden & blue hour, rated")),
        h("a.card.q", { href: "#/plants" }, h("span", { html: icon("sun") }), h("strong", "My plants"), h("span.small.muted", "Frost cover, watering")),
        h("a.card.q", { href: "#/pollen" }, h("span", { html: icon("globe") }), h("strong", "Pollen calendar"), h("span.small.muted", "Your allergies, by month")),
        h("a.card.q", { href: "#/print" }, h("span", { html: icon("file") }), h("strong", "Print the week"), h("span.small.muted", "One clean page"))),
      h("div.row.wrap.share-row",
        h("button.btn.ghost.sm", { type: "button", onclick: () => share(place, s) }, h("span", { html: icon("share"), style: "display:contents" }), "Share forecast"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => import("./sharecard.js").then((m) => m.shareCardDialog(place, s)) }, h("span", { html: icon("photo"), style: "display:contents" }), "Share as image"),
        h("button.btn.ghost.sm.wx-send", { type: "button", onclick: () => sendWeather(place, s) }, h("span", { html: icon("chat"), style: "display:contents" }), isPicking() ? "Send to chat" : "Send in FreeMessenger"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => import("./export.js").then((m) => m.exportCSV(place, s)) }, h("span", { html: icon("download"), style: "display:contents" }), "Export CSV"),
        crossBtn(mapAction(place), "Open on map"), crossBtn(planAction(place, s, dayIndex(fc)), "Plan outdoor event")),
      a11yCard(place, s))));
  page.append(h("p.small.muted.credit", { html: 'Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)' + (s.official?.length ? ' · Alerts: <a href="https://www.weather.gov" target="_blank" rel="noopener">NWS</a>' : "") }));
  return page;
}

// The saved copy is shown because the update failed: say why, how old it is, offer a retry.
function staleBanner(s, onRefresh) {
  const why = s.fc.expired ? "This saved forecast has run out of days." : s.offline || navigator.onLine === false ? "You're offline." : s.error?.status === 429 ? "The weather service is busy (too many requests)." : "The weather service didn't answer.";
  return h("div.card.wx-stale", { role: "status" }, h("span.stale-ic", { html: icon("wifiOff") }),
    h("span.grow", h("strong", why), " Showing the forecast saved ", fmt.ago(s.t), "."),
    navigator.onLine === false ? null : h("button.btn.sm", { type: "button", onclick: onRefresh }, "Try again"));
}

export function placeUrl(p) {
  const u = new URL(location.href.split("#")[0].split("?")[0]);
  u.searchParams.set("lat", (+p.lat).toFixed(4)); u.searchParams.set("lon", (+p.lon).toFixed(4)); u.searchParams.set("name", p.name);
  return u.toString();
}
// FreeMessenger card (msgcard.js): the place, now and today; it opens this
// forecast (#/?lat=&lon=&name=). In pick mode it goes back to the chat that asked.
export const sendLabel = (what = "") => (isPicking() ? `Send ${what}to chat` : `Send ${what}in FreeMessenger`);
export function weatherCardFor(place, s) {
  const c = s?.fc?.current, dl = s?.fc?.daily;
  if (!c) return weatherCard(place);
  const d = dayIndex(s.fc);
  const today = dl && dl.temperature_2m_max?.[d] != null ? `H ${T(dl.temperature_2m_max[d])} · L ${T(dl.temperature_2m_min[d])}` : "";
  return weatherCard(place, { temp: c.temperature_2m, code: c.weather_code, summary: [T(c.temperature_2m), codeLabel(c.weather_code), today].filter(Boolean).join(" · ") });
}
export function sendWeather(place, s) {
  const card = weatherCardFor(place, s);
  if (!card) { toast("This place can't be sent: its position isn't valid."); return; }
  if (isPicking()) { if (!returnCard(card)) toast("Couldn't hand this back to FreeMessenger."); return; }
  sendToMessenger({ card, text: shareText(place, s.fc), url: placeUrl(place) });
}
export function share(place, s) {
  shareOrCopy({ title: `Weather in ${place.name}`, text: shareText(place, s.fc), url: placeUrl(place) });
}

/* ------------------------------------------------- other Free apps */
// core/intents.js: "Open on map" (FreeMaps, the place only) and "Plan outdoor
// event" (a FreeNotes event draft for that day at its driest, mildest daytime
// hour; FreeNotes opens it in its editor and saves only on Save).
export const mapAction = (place) => actionFor(weatherCard(place), "maps:show");
export const planAction = (place, s, d) => (s && s.fc ? actionFor(outdoorPlanCard(place, s.fc, d), "notes:plan") : null);
function crossBtn(act, label) {
  if (!act) return null;
  return h("button.btn.ghost.sm.wx-cross", { type: "button", title: `Opens ${act.appName}`, dataset: { action: act.id }, onclick: () => act.run() },
    h("span", { html: icon(act.icon), style: "display:contents" }), label || act.label);
}

/* ------------------------------------------------------------ day detail */
export function dayPage(place, s, k) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, dl = fc.daily, d = dayIndex(fc) + k;
  if (d >= dl.time.length) return h("div.page", empty("info", "No forecast for that day", "", h("a.btn.primary", { href: "#/" }, "Back")));
  const start = dl.time[d], end = dl.time[d + 1] || start + 86400;
  const idx = fc.hourly.time.map((t, i) => [t, i]).filter(([t]) => t >= start && t < end).map(([, i]) => i);
  const hv = (key) => idx.map((i) => fc.hourly[key][i]);
  const times = idx.map((i) => fc.hourly.time[i]);
  const u = W.units();
  const prev = k > 0 ? h("a.btn.ghost.sm", { href: "#/day/" + (k - 1) }, "‹ " + tDay(dl.time[d - 1], tz)) : null;
  const next = d + 1 < dl.time.length ? h("a.btn.ghost.sm", { href: "#/day/" + (k + 1) }, tDay(dl.time[d + 1], tz) + " ›") : null;
  const sd = sunFor(dl, d);
  const sureSlot = h("div.sure-slot");
  import("./confidence-ui.js").then((m) => sureSlot.replaceWith(m.sureSection(place, fc, k, start))).catch(() => sureSlot.remove());
  const night = sd.kind === "normal" ? [[start, sd.rise], [sd.set, end]].map(([a, b]) => [a, b, "rgba(90,100,140,.10)"]) : sd.kind === "night" ? [[start, end, "rgba(90,100,140,.10)"]] : [];
  const page = h("div.page.wx-day",
    h("div.page-head", h("a.icon-btn", { href: "#/", title: "Back", html: icon("back") }), h("h1", k === 0 ? "Today" : tDayLong(start, tz)), prev, next),
    h("div.row.wrap.wx-cross-row", crossBtn(planAction(place, s, d), "Plan outdoor event"), crossBtn(mapAction(place), "Open on map")),
    placeLine(place),
    h("section.card.day-sum", wxIcon(dl.weather_code[d], true, "xl"),
      h("div", h("h2", codeLabel(dl.weather_code[d])), h("p.big", `${T(dl.temperature_2m_max[d])} / ${T(dl.temperature_2m_min[d])}`),
        h("p.small.muted", `Feels like ${T(dl.apparent_temperature_max[d])} / ${T(dl.apparent_temperature_min[d])}`)),
      h("dl.facts",
        h("dt", "Chance of " + kindWord(dayKind(dl, d))), h("dd", (dl.precipitation_probability_max[d] ?? 0) + "%"),
        h("dt", "Precipitation"), h("dd", P(dl.precipitation_sum[d]) + (dl.precipitation_hours[d] ? ` over ${Math.round(dl.precipitation_hours[d])} h` : "")),
        dl.snowfall_sum[d] ? [h("dt", "Snow"), h("dd", W.S(dl.snowfall_sum[d]))] : null,
        h("dt", "Wind"), h("dd", `${W.W(dl.wind_speed_10m_max[d])} from ${dirName(dl.wind_direction_10m_dominant[d])}, gusts ${W.W(dl.wind_gusts_10m_max[d])}`),
        h("dt", "UV max"), h("dd", `${Math.round(dl.uv_index_max[d] ?? 0)} · ${uvInfo(dl.uv_index_max[d]).label}`),
        h("dt", "Sun"), h("dd", sd.kind === "normal" ? `${tTime(sd.rise, tz)} – ${tTime(sd.set, tz)} (${W.dur(dl.daylight_duration[d])}, ${Math.round((dl.sunshine_duration[d] || 0) / 3600)} h sunshine)` : sd.kind === "day" ? `Midnight sun: up all day (${Math.round((dl.sunshine_duration[d] || 0) / 3600)} h sunshine)` : sd.kind === "night" ? "Polar night: the sun stays below the horizon" : "–"))),
    sureSlot,
    times.length > 1 ? h("section.card.wx-card", h("h2", "Temperature & rain"), chart({ times, tz, step: "hour", bands: night, title: "Temperature and rain chance by hour", series: [
      { label: "Temperature", values: hv("temperature_2m").map((v) => W.tempVal(v)), color: "#f08c2e", type: "area", fmt: (v) => Math.round(v) + "°" },
      { label: "Feels like", values: hv("apparent_temperature").map((v) => W.tempVal(v)), color: "#b46ae0", dash: [4, 4], fmt: (v) => Math.round(v) + "°" },
      { label: "Rain chance", values: hv("precipitation_probability"), color: "#2f86e8", axis: "right", type: "bar", min: 0, max: 100, fmt: (v) => Math.round(v) + "%" },
    ] })) : null,
    h("section.card.wx-card", h("h2", "Hour by hour"), h("div.table-wrap", { tabindex: "0", role: "region", "aria-label": "Hour by hour table (scrolls sideways)" }, h("table.hours",
      h("thead", h("tr", ["Time", "Sky", "Temp", "Feels", "Rain", "Amount", "Wind", "Gusts", "Humidity", "UV", "Clouds"].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", idx.map((i) => { const r = (k2) => fc.hourly[k2][i]; return h("tr",
        h("th", { scope: "row" }, tTime(r("time"), tz)), h("td", wxIcon(r("weather_code"), !!r("is_day"), "sm"), h("span.sr-only", codeLabel(r("weather_code")))), h("td", h("strong", T(r("temperature_2m")))), h("td", T(r("apparent_temperature"))),
        h("td", (r("precipitation_probability") ?? 0) + "%"), h("td", r("precipitation") ? P(r("precipitation")) : "–"),
        h("td", windArrow(r("wind_direction_10m")), " ", W.W(r("wind_speed_10m"))), h("td", W.W(r("wind_gusts_10m"))), h("td", r("relative_humidity_2m") + "%"),
        h("td", Math.round(r("uv_index") ?? 0)), h("td", r("cloud_cover") + "%")); }))))));
  return page;
}
