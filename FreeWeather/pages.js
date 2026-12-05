// Secondary screens: places, charts, air & pollen, marine & surf, ski & snow,
// climate history, compare places, best time for activities, alerts.
import { h, icon, iconBtn, toast, debounce, dialog, confirmDialog, promptDialog, clear, haptic } from "../core/core.js";
import * as W from "./wx.js";
import { T, P, S, D, H, WAVE, codeLabel, tTime, tHour, tDay, tDate, tDayLong, usAqi, euAqi, uvInfo, pollenLevel, POLLEN, dirName, moon } from "./wx.js";
import { searchPlaces, briefMany, marine, climate, normalsFor, elevation } from "./api.js";
import { hourIndex, dayIndex, nextHours } from "./model.js";
import { chart, spark } from "./charts.js";
import { ACTIVITIES, allActivities, scores, bestWindows, scoreColor, scoreWord } from "./activities.js";
import { alertBanner, alertDetail, enableNotify, notifyOn } from "./alerts.js";
import { cleanIf } from "../core/clean.js";
import { wxIcon, tile, compass, empty, loading, pageHead, placeLine, seg, go, windArrow, staleNote } from "./ui.js";
import * as places from "./places.js";
import { store } from "./wx.js";
import { ruleAlerts, allRules } from "./rules-ui.js";


/* ---------------------------------------------------------------- places */
export function placesPage({ focusSearch = false } = {}) {
  const page = h("div.page.wx-places");
  const input = h("input.input.search", { type: "search", placeholder: "Search a city, town or postcode", "aria-label": "Search places", autocomplete: "off" });
  const results = h("div.list.results", { hidden: true });
  let ctl;
  const run = debounce(async () => {
    const q = input.value.trim();
    if (q.length < 2) { results.hidden = true; return; }
    ctl?.abort(); ctl = new AbortController();
    results.hidden = false; results.replaceChildren(h("div.item", h("div.spinner")));
    try {
      const r = await searchPlaces(q, ctl.signal);
      results.replaceChildren(...(r.length ? r.map((p) => h("div.item",
        h("span.thumb", { html: icon("place") }),
        h("button.meta.plain", { type: "button", onclick: () => { places.setTemp(p); go("#/"); } }, h("div.title", cleanIf(p.name)), h("div.sub", cleanIf([p.admin, p.country].filter(Boolean).join(", ")) + (p.pop ? ` · ${W.round1(p.pop / 1000).toLocaleString()}k people` : ""))),
        h("button.btn.sm.primary", { type: "button", onclick: () => { places.add(p); haptic("success"); toast(`Added ${p.name}.`); input.value = ""; results.hidden = true; draw(); } }, "Add"))) :
        [h("div.item", h("span.muted", `No places match "${q}".`))]));
    } catch (e) { if (e.name !== "AbortError") results.replaceChildren(h("div.item", h("span.muted", "Search isn't available offline."))); }
  }, 300);
  input.addEventListener("input", run);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
  const list = h("div.list.place-list");
  function draw() {
    const all = places.list(), g = places.gpsPlace(), cur = places.current();
    const slots = new Map();
    const row = (p, i) => {
      const temp = h("span.pl-temp"), ic = h("span.pl-ic");
      slots.set(p.id, { temp, ic });
      return h("div.item" + (cur && cur.id === p.id ? ".on" : ""), { draggable: !p.gps, dataset: { id: p.id } },
        p.gps ? h("span.thumb", { html: icon("myLocation") }) : h("span.thumb.drag", { html: icon("drag"), title: "Drag to reorder" }),
        h("button.meta.plain", { type: "button", onclick: () => { places.select(p.id); go("#/"); } }, h("div.title", p.name), h("div.sub", p.gps ? "My location" + (places.label(p) ? " · " + places.label(p) : "") : places.label(p))),
        ic, temp,
        !p.gps ? iconBtn("back", "Move up", () => { places.move(p.id, -1); draw(); }, "rot90") : null,
        !p.gps ? iconBtn("back", "Move down", () => { places.move(p.id, 1); draw(); }, "rot270") : null,
        !p.gps ? iconBtn("edit", "Rename", async () => { const n = await promptDialog("Rename place", { value: p.name }); if (n) { places.rename(p.id, n.trim()); draw(); } }) : null,
        iconBtn("delete", "Remove", async () => { if (await confirmDialog("Remove " + p.name + "?", "", "Remove", true)) { places.remove(p.id); draw(); } }));
    };
    const shown = [...(g && store.get("useGps", true) ? [g] : []), ...all];
    const rows = shown.map(row);
    list.replaceChildren(...(rows.length ? rows : [h("div.item.teach", h("span", { html: icon("place"), class: "thumb" }), h("div.meta", h("div.title", "No saved places yet"),
      h("div.sub", "Search above and press Add, or use your location. Save a few (home, work, family) and switch between them with [ and ] or a swipe on Today.")))]));
    // Current temperatures for every row in ONE request (places already
    // loaded recently cost nothing).
    if (shown.length) briefMany(shown).then((res) => {
      // Say why some rows have no temperature (offline / busy) and how old saved ones are.
      const missing = shown.filter((p) => !res.get(p.id)?.v?.current).length, stale = [...res.values()].filter((r) => r.stale);
      const note = list.parentNode?.querySelector(".pl-net-note");
      if (note) note.remove();
      if (missing || stale.length) {
        const off = navigator.onLine === false, busy = stale.some((r) => r.error?.status === 429);
        const txt = (off ? "You're offline. " : busy ? "The weather service is busy. " : missing ? "Couldn't reach the weather service. " : "")
          + (stale.length ? "Temperatures are from your last visit" + (missing ? "; " : ".") : "") + (missing ? (missing === 1 ? "one place has" : missing + " places have") + " no saved copy yet." : "");
        if (txt.trim()) list.after(h("p.small.wx-stale-note.pl-net-note", { role: "status" }, h("span", { html: icon("wifiOff"), style: "display:contents" }), " " + txt));
      }
      for (const p of shown) {
        const r = res.get(p.id), sl = slots.get(p.id);
        if (!r?.v?.current || !sl) continue;
        sl.temp.textContent = T(r.v.current.temperature_2m); sl.temp.title = codeLabel(r.v.current.weather_code) + (r.stale ? " (saved " + new Date(r.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ")" : "");
        sl.ic.replaceChildren(wxIcon(r.v.current.weather_code, !!r.v.current.is_day));
        sl.ic.setAttribute("aria-label", codeLabel(r.v.current.weather_code));
      }
    }).catch(() => {});
    // Drag to reorder (mouse / pen; touch uses the arrows).
    let dragId = null;
    list.querySelectorAll("[draggable=true]").forEach((el) => {
      el.addEventListener("dragstart", (e) => { dragId = el.dataset.id; e.dataTransfer.effectAllowed = "move"; el.classList.add("dragging"); });
      el.addEventListener("dragend", () => el.classList.remove("dragging"));
      el.addEventListener("dragover", (e) => { e.preventDefault(); });
      el.addEventListener("drop", (e) => {
        e.preventDefault(); if (!dragId || dragId === el.dataset.id) return;
        const ids = places.list().map((p) => p.id).filter((id) => id !== dragId);
        ids.splice(ids.indexOf(el.dataset.id), 0, dragId);
        places.reorder(ids); draw();
      });
    });
  }
  draw();
  page.append(pageHead("Places", h("button.btn.ghost.sm", { type: "button", onclick: () => places.locate().then(() => { draw(); go("#/"); }).catch((e) => toast(e.message)) }, h("span", { html: icon("myLocation"), style: "display:contents" }), "Use my location"),
    h("a.btn.ghost.sm", { href: "#/compare" }, h("span", { html: icon("listView"), style: "display:contents" }), "Compare")),
    input, results, h("div.section", h("h2", "Saved")), list,
    h("p.small.muted", "Places are saved on this device only. Drag or use the arrows to reorder; [ and ] switch places from the keyboard."));
  if (focusSearch) setTimeout(() => input.focus(), 50);
  return page;
}

/* ----------------------------------------------------------------- charts */
export function chartsPage(place, s, query = {}) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone;
  const page = h("div.page.wx-charts");
  const range = ["24h", "48h", "5d", "7d", "16d"].includes(query.range) ? query.range : store.get("chartRange", "48h");
  const box = h("div.stack");
  const draw = (r) => {
    store.set("chartRange", r);
    clear(box);
    const daily = r === "7d" || r === "16d";
    if (!daily) {
      const n = r === "24h" ? 24 : r === "48h" ? 48 : 120;
      const i0 = hourIndex(fc), rows = nextHours(fc, n, i0);
      const times = rows.map((x) => x.t), v = (k, f = (x) => x) => rows.map((x) => (x[k] == null ? null : f(x[k])));
      // Night shading; polar night shades the whole day, midnight sun none.
      const night = []; for (let d = 0; d < fc.daily.time.length - 1; d++) { const dl0 = fc.daily, len = dl0.daylight_duration?.[d]; if (len != null && len >= 86340) continue; if (len != null && len <= 60) { night.push([dl0.time[d], dl0.time[d + 1], "rgba(90,100,140,.10)"]); continue; } night.push([dl0.sunset[d], dl0.sunrise[d + 1], "rgba(90,100,140,.10)"]); }
      const tf = (x) => Math.round(x) + "°";
      box.append(
        h("section.card.wx-card", h("h2", "Temperature"), chart({ times, tz, bands: night, title: "Temperature, feels like and dew point", series: [
          { label: "Temperature", values: v("temperature_2m", W.tempVal), color: "#f08c2e", type: "area", fmt: tf },
          { label: "Feels like", values: v("apparent_temperature", W.tempVal), color: "#b46ae0", dash: [5, 4], fmt: tf },
          { label: "Dew point", values: v("dew_point_2m", W.tempVal), color: "#29a19c", dash: [2, 3], width: 1.5, fmt: tf },
        ] })),
        h("section.card.wx-card", h("h2", "Precipitation"), chart({ times, tz, bands: night, title: "Precipitation amount and chance", series: [
          { label: "Amount", values: v("precipitation", W.precipVal), color: "#2f86e8", type: "bar", min: 0, fmt: (x) => (W.units().precip === "in" ? x.toFixed(2) : x.toFixed(1)) + " " + W.precipUnit() },
          { label: "Chance", values: v("precipitation_probability"), color: "#7a4dff", axis: "right", min: 0, max: 100, fmt: (x) => Math.round(x) + "%" },
        ] })),
        h("section.card.wx-card", h("h2", "Wind"), chart({ times, tz, bands: night, title: "Wind and gusts", series: [
          { label: "Wind", values: v("wind_speed_10m", (x) => W.windVal(x)), color: "#0b8fd6", type: "area", min: 0, fmt: (x) => Math.round(x) + " " + W.windUnit() },
          { label: "Gusts", values: v("wind_gusts_10m", (x) => W.windVal(x)), color: "#e5484d", dash: [4, 3], fmt: (x) => Math.round(x) + " " + W.windUnit() },
        ] })),
        h("section.card.wx-card", h("h2", "Clouds, humidity & UV"), chart({ times, tz, bands: night, title: "Clouds, humidity and UV index", series: [
          { label: "Clouds", values: v("cloud_cover"), color: "#8e9cab", type: "area", min: 0, max: 100, fmt: (x) => Math.round(x) + "%" },
          { label: "Humidity", values: v("relative_humidity_2m"), color: "#29a19c", min: 0, max: 100, fmt: (x) => Math.round(x) + "%" },
          { label: "UV", values: v("uv_index"), color: "#f7b500", axis: "right", min: 0, fmt: (x) => x.toFixed(0) },
        ] })),
        h("section.card.wx-card", h("h2", `Pressure (${W.pressUnit()})`), chart({ times, tz, title: "Sea-level pressure", series: [
          { label: "Pressure", values: v("pressure_msl", (x) => W.pressVal(x)), color: "#5b6b7f", fmt: (x) => (W.units().pressure === "inhg" ? x.toFixed(2) : String(Math.round(x))), tip: (x) => (W.units().pressure === "inhg" ? x.toFixed(2) : Math.round(x)) + " " + W.pressUnit() },
        ] })));
    } else {
      const n = r === "7d" ? 7 : 16, d0 = dayIndex(fc), dl = fc.daily;
      const times = dl.time.slice(d0, d0 + n), sl = (k, f = (x) => x) => dl[k].slice(d0, d0 + n).map((x) => (x == null ? null : f(x)));
      const tf = (x) => Math.round(x) + "°";
      box.append(
        h("section.card.wx-card", h("h2", "Highs & lows"), chart({ times, tz, step: "day", now: 0, title: "Daily highs and lows", series: [
          { label: "High", values: sl("temperature_2m_max", W.tempVal), color: "#f08c2e", fmt: tf },
          { label: "Low", values: sl("temperature_2m_min", W.tempVal), color: "#2f86e8", fmt: tf },
          { label: "Feels like (high)", values: sl("apparent_temperature_max", W.tempVal), color: "#b46ae0", dash: [5, 4], width: 1.5, fmt: tf },
        ] })),
        h("section.card.wx-card", h("h2", "Rain & snow"), chart({ times, tz, step: "day", now: 0, title: "Daily rain, snow and chance of rain", series: [
          { label: "Precipitation", values: sl("precipitation_sum", W.precipVal), color: "#2f86e8", type: "bar", min: 0, fmt: (x) => x.toFixed(1) + " " + W.precipUnit() },
          { label: `Snow (${W.snowUnit()})`, values: sl("snowfall_sum", (x) => W.snowVal(x)), color: "#7fb6ef", type: "bar", min: 0, fmt: (x) => x.toFixed(1) + " " + W.snowUnit() },
          { label: "Chance", values: sl("precipitation_probability_max"), color: "#7a4dff", axis: "right", min: 0, max: 100, fmt: (x) => Math.round(x) + "%" },
        ] })),
        h("section.card.wx-card", h("h2", "Wind & sunshine"), chart({ times, tz, step: "day", now: 0, title: "Daily wind, gusts and sunshine hours", series: [
          { label: "Max wind", values: sl("wind_speed_10m_max", (x) => W.windVal(x)), color: "#0b8fd6", min: 0, fmt: (x) => Math.round(x) + " " + W.windUnit() },
          { label: "Gusts", values: sl("wind_gusts_10m_max", (x) => W.windVal(x)), color: "#e5484d", dash: [4, 3], fmt: (x) => Math.round(x) + " " + W.windUnit() },
          { label: "Sunshine", values: sl("sunshine_duration", (x) => x / 3600), color: "#f7b500", type: "bar", axis: "right", min: 0, fmt: (x) => x.toFixed(1) + " h" },
        ] })));
    }
  };
  page.append(pageHead("Graphs"), placeLine(place), seg([["24h", "24 hours"], ["48h", "48 hours"], ["5d", "5 days"], ["7d", "7 days"], ["16d", "16 days"]], range, draw), box,
    h("p.small.muted", "Tap or hover a graph to read values; arrow keys step through it."));
  draw(range);
  return page;
}

/* ---------------------------------------------------------- air & pollen */
export function airPage(place, s) {
  if (!s) return loading();
  const page = h("div.page.wx-air", pageHead("Air quality & pollen"), placeLine(place));
  const aq = s.aq;
  if (!aq) {
    // Never spin forever: say when it failed (offline, service down) and offer a retry.
    if (s.aqStatus === "failed" || (s.aqStatus !== "loading" && !s.pending)) page.append(empty("wifiOff", "Air quality isn't available", navigator.onLine === false ? "You're offline and nothing was saved for this place yet. It loads when you're back online." : "The air quality service didn't answer. Try again in a moment.",
      h("button.btn.primary", { type: "button", onclick: () => import("./data.js").then((d) => d.load(place, { force: true })).catch(() => {}) }, "Try again")));
    else page.append(loading("Loading air quality…"));
    return page;
  }
  if (s.aqStatus === "stale" && s.aqT) page.append(staleNote({ stale: true, t: s.aqT, offline: navigator.onLine === false }));
  const c = aq.current, a = usAqi(c.us_aqi), e = euAqi(c.european_aqi);
  page.append(h("section.card.aqi-hero", { style: { "--aqi": a.color } },
    h("div.aqi-ring", { role: "img", "aria-label": `US AQI ${c.us_aqi ?? "unknown"}: ${a.label}` }, h("strong", c.us_aqi ?? "–"), h("span.small", "US AQI")),
    h("div", h("h2", a.label), h("p", a.advice || ""), h("p.small.muted", `European AQI ${c.european_aqi ?? "–"} · ${e.label}`))));
  const pol = [["pm2_5", "PM2.5", "µg/m³", [12, 35, 55, 150]], ["pm10", "PM10", "µg/m³", [54, 154, 254, 354]], ["ozone", "Ozone (O₃)", "µg/m³", [100, 140, 180, 240]],
    ["nitrogen_dioxide", "Nitrogen dioxide (NO₂)", "µg/m³", [40, 90, 120, 230]], ["sulphur_dioxide", "Sulphur dioxide (SO₂)", "µg/m³", [100, 200, 350, 500]], ["carbon_monoxide", "Carbon monoxide (CO)", "µg/m³", [4400, 9400, 12400, 15400]]];
  page.append(h("div.section", h("h2", "Pollutants")), h("div.tiles", pol.map(([k, name, unit, lim]) => {
    const v = c[k], lvl = v == null ? -1 : lim.findIndex((x) => v <= x);
    const col = ["#2fb344", "#e6b800", "#ff8a00", "#e5383b", "#8f3f97"][lvl < 0 ? 4 : lvl];
    // The level in words too: colour is never the only signal.
    const word = v == null ? "No data" : ["Good", "Moderate", "Unhealthy for some", "Unhealthy", "Very unhealthy"][lvl < 0 ? 4 : lvl];
    const hv = aq.hourly[k];
    return h("section.card.wx-tile", h("h3.tile-h", name), h("p.big", v == null ? "–" : Math.round(v), h("span.small", " " + unit)), h("p.small.lvl-word", h("i.lvl-dot", { style: { background: v == null ? "#8a93a0" : col }, "aria-hidden": "true" }), word), h("i.lvl", { style: { background: v == null ? "#8a93a0" : col }, "aria-hidden": "true" }),
      hv ? spark(hv.slice(0, 72), { color: col, fill: true, w: 160 }) : null);
  })));
  // AQI forecast chart.
  if (aq.hourly?.us_aqi) {
    const i0 = Math.max(0, aq.hourly.time.findIndex((t) => t >= Date.now() / 1000 - 3600));
    const times = aq.hourly.time.slice(i0, i0 + 96);
    page.append(h("section.card.wx-card", h("h2", "Forecast"), chart({ times, tz: aq.timezone, title: "US AQI and PM2.5 forecast", series: [
      { label: "US AQI", values: aq.hourly.us_aqi.slice(i0, i0 + 96), color: "#e5484d", type: "area", min: 0, fmt: (x) => Math.round(x) },
      { label: "PM2.5", values: aq.hourly.pm2_5.slice(i0, i0 + 96), color: "#7a4dff", axis: "right", min: 0, fmt: (x) => Math.round(x) + " µg/m³" },
    ] })));
  }
  // Pollen.
  const keys = Object.keys(POLLEN);
  const hasPollen = keys.some((k) => c[k] != null);
  page.append(h("div.section.row", h("h2.grow", "Pollen & allergies"), h("a.small", { href: "#/pollen" }, "Pollen calendar")));
  if (!hasPollen) page.append(h("div.card", h("p", "Pollen forecasts (CAMS) cover Europe only. There's no pollen data for this place."), h("p.small.muted", "Tip: the UV, humidity and wind graphs still help plan outdoor time.")));
  else {
    const worst = keys.map((k) => pollenLevel(k, c[k])).sort((x, y) => y.level - x.level)[0];
    page.append(h("p", "Overall: ", h("strong", { style: { color: worst.color } }, worst.label), worst.level >= 3 ? " — keep windows closed and consider antihistamines before going out." : ""));
    page.append(h("div.list.pollen", keys.map((k) => {
      const lv = pollenLevel(k, c[k]);
      const hv = aq.hourly[k];
      // Daily max over the next 4 days.
      const days = [];
      if (hv) for (let d = 0; d < 4; d++) { const sl = hv.slice(d * 24, d * 24 + 24).filter((x) => x != null); days.push(sl.length ? Math.max(...sl) : null); }
      return h("div.item", h("span.thumb", { style: { background: lv.color } }), h("div.meta", h("div.title", POLLEN[k][0]), h("div.sub", `${lv.label}${c[k] != null ? ` · ${Math.round(c[k])} grains/m³` : ""}`)),
        h("div.pdays", days.map((v, d) => { const l = pollenLevel(k, v), dn = d === 0 ? "Today" : tDay(aq.hourly.time[d * 24], aq.timezone); return h("span.pday", { title: `${dn}: ${l.label}`, "aria-label": `${dn}: ${l.label}`, role: "img" }, h("i", { style: { background: l.color } }, h("b.plv", { "aria-hidden": "true" }, ["–", "L", "M", "H", "VH"][l.level + 1] ?? "")), h("span.small", { "aria-hidden": "true" }, dn)); })));
    })));
  }
  page.append(h("p.small.muted.credit", { html: 'Air quality and pollen: <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noopener">Open-Meteo</a> using CAMS (Copernicus) data.' }));
  return page;
}

/* --------------------------------------------------------------- marine */
export async function marinePage(place, s) {
  const page = h("div.page.wx-marine", pageHead("Marine & surf"), placeLine(place));
  let m, rec;
  try { rec = await marine(place); m = rec.v; } catch { page.append(empty("wifiOff", "Marine forecast isn't available", navigator.onLine === false ? "You're offline and there's no saved marine forecast for this place yet." : "Check your connection and try again.")); return page; }
  page.append(staleNote(rec) || "");
  const c = m.current || {};
  if (c.wave_height == null && !(m.hourly?.wave_height || []).some((x) => x != null)) {
    page.append(empty("info", "No sea here", `${place.name} is too far from the sea for a wave forecast. Pick a coastal place to see waves, swell, sea temperature and tides.`, h("a.btn.primary", { href: "#/places" }, "Choose a place")));
    return page;
  }
  page.append(h("div.tiles",
    tile("Waves", "straighten", h("p.big", WAVE(c.wave_height)), h("p.small.muted", `Period ${c.wave_period?.toFixed(1) ?? "–"} s · from ${dirName(c.wave_direction)}`)),
    tile("Swell", "straighten", h("p.big", WAVE(c.swell_wave_height)), h("p.small.muted", `Period ${c.swell_wave_period?.toFixed(1) ?? "–"} s · from ${dirName(c.swell_wave_direction)}`)),
    tile("Sea temperature", "globe", h("p.big", T(c.sea_surface_temperature)), h("p.small.muted", c.sea_surface_temperature == null ? "" : c.sea_surface_temperature < 15 ? "Wetsuit weather" : c.sea_surface_temperature < 20 ? "Refreshing" : c.sea_surface_temperature < 25 ? "Pleasant" : "Warm")),
    c.ocean_current_velocity != null ? tile("Current", "navigation", h("p.big", W.W(c.ocean_current_velocity)), h("p.small.muted", "Towards " + dirName(c.ocean_current_direction))) : null));
  try { page.append((await import("./wind-ui.js")).surfCard(place, s, m)); } catch {}
  const i0 = Math.max(0, m.hourly.time.findIndex((t) => t >= Date.now() / 1000 - 3600)), N = 120;
  const times = m.hourly.time.slice(i0, i0 + N), sl = (k) => (m.hourly[k] || []).slice(i0, i0 + N);
  const wf = (x) => (W.units().dist === "mi" ? (x * 3.28084).toFixed(1) + " ft" : x.toFixed(1) + " m");
  page.append(h("section.card.wx-card", h("h2", "Waves & swell"), chart({ times, tz: m.timezone, title: "Waves, swell and wave period", series: [
    { label: "Waves", values: sl("wave_height"), color: "#0b8fd6", type: "area", min: 0, fmt: wf },
    { label: "Swell", values: sl("swell_wave_height"), color: "#29a19c", min: 0, fmt: wf },
    { label: "Wind waves", values: sl("wind_wave_height"), color: "#8e9cab", dash: [4, 3], min: 0, fmt: wf },
    { label: "Period", values: sl("wave_period"), color: "#f08c2e", axis: "right", min: 0, fmt: (x) => x.toFixed(0) + " s" },
  ] })));
  if (sl("sea_level_height_msl").some((x) => x != null)) {
    const tide = sl("sea_level_height_msl");
    // High / low tides: local extrema.
    const ex = [];
    for (let i = 1; i < tide.length - 1; i++) { if (tide[i] == null) continue; if (tide[i] > tide[i - 1] && tide[i] >= tide[i + 1]) ex.push(["High", i]); else if (tide[i] < tide[i - 1] && tide[i] <= tide[i + 1]) ex.push(["Low", i]); }
    page.append(h("section.card.wx-card", h("h2", "Tides"), chart({ times, tz: m.timezone, title: "Modelled sea level (tides)", series: [{ label: "Sea level", values: tide, color: "#2f6fed", type: "area", fmt: wf }] }),
      h("div.chips.tides", ex.slice(0, 10).map(([k, i]) => h("span.chip", `${k} ${tDay(times[i], m.timezone)} ${tTime(times[i], m.timezone)} · ${wf(tide[i])}`))),
      h("p.small.muted", "Modelled sea level including tides (not for navigation).")));
  }
  page.append(h("p.small.muted.credit", { html: 'Marine data: <a href="https://open-meteo.com/en/docs/marine-weather-api" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0). Not for navigation.' }));
  return page;
}

/* ------------------------------------------------------------ ski & snow */
export async function skiPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, i = hourIndex(fc), d0 = dayIndex(fc), dl = fc.daily;
  const page = h("div.page.wx-ski", pageHead("Ski & snow"), placeLine(place));
  const depth = fc.hourly.snow_depth[i];
  const fresh24 = fc.hourly.snowfall.slice(Math.max(0, i - 23), i + 1).reduce((a, b) => a + (b || 0), 0);
  const next7 = dl.snowfall_sum.slice(d0, d0 + 7).reduce((a, b) => a + (b || 0), 0);
  const fz = fc.hourly.freezing_level_height[i];
  const elev = h("span", "…");
  elevation(place).then((r) => { elev.textContent = H(r.v); }).catch(() => { elev.textContent = H(fc.elevation); });
  page.append(h("div.tiles",
    tile("Snow depth", "straighten", h("p.big", depth == null ? "–" : S(depth * 100)), h("p.small.muted", "Modelled, at the forecast grid point")),
    tile("Fresh snow", "cloud", h("p.big", S(fresh24)), h("p.small.muted", "Last 24 hours")),
    tile("Next 7 days", "cloud", h("p.big", S(next7)), h("p.small.muted", "Total snowfall expected")),
    tile("Freezing level", "straighten", h("p.big", H(fz)), h("p.small.muted", "Elevation here: ", elev, ` · model grid ${H(fc.elevation)}`)),
    tile("On the slopes now", "person", h("p.big", T(fc.current.temperature_2m)), h("p.small.muted", `Feels like ${T(fc.current.apparent_temperature)} · gusts ${W.W(fc.current.wind_gusts_10m)} · visibility ${D(fc.current.visibility)}`))));
  const times = dl.time.slice(d0, d0 + 14);
  page.append(h("section.card.wx-card", h("h2", "Snowfall & temperatures"), chart({ times, tz, step: "day", now: 0, series: [
    { label: "Snowfall", values: dl.snowfall_sum.slice(d0, d0 + 14).map((x) => W.snowVal(x)), color: "#7fb6ef", type: "bar", min: 0, fmt: (x) => x.toFixed(1) + " " + W.snowUnit() },
    { label: "High", values: dl.temperature_2m_max.slice(d0, d0 + 14).map((x) => W.tempVal(x)), color: "#f08c2e", axis: "right", fmt: (x) => Math.round(x) + "°" },
    { label: "Low", values: dl.temperature_2m_min.slice(d0, d0 + 14).map((x) => W.tempVal(x)), color: "#2f86e8", axis: "right", fmt: (x) => Math.round(x) + "°" },
  ] })));
  // Powder days.
  const powder = times.map((t, k) => ({ t, v: dl.snowfall_sum[d0 + k] || 0, wind: dl.wind_gusts_10m_max[d0 + k] })).filter((x) => x.v >= 10);
  page.append(h("div.card", h("h3", "Powder days"), powder.length ? h("ul", powder.map((p) => h("li", `${tDayLong(p.t, tz)}: ${S(p.v)}${p.wind >= 60 ? ` (gusts ${W.W(p.wind)}, lifts may close)` : ""}`))) : h("p.muted", "No big snowfalls (10 cm+) in the next two weeks.")));
  return page;
}

/* --------------------------------------------------------------- climate */
export async function climatePage(place, s) {
  const page = h("div.page.wx-climate", pageHead("This day in history"), placeLine(place));
  const body = h("div", loading("Reading 30 years of weather history…"));
  page.append(body);
  try {
    const clim = (await climate(place)).v;
    const tz = s?.fc?.timezone;
    const now = new Date(), md = (dt) => {
      const p = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, month: "numeric", day: "numeric" }).formatToParts(dt);
      return [+p.find((x) => x.type === "month").value, +p.find((x) => x.type === "day").value];
    };
    const [mo, da] = md(now);
    const dateName = new Date(Date.UTC(2001, mo - 1, da, 12)).toLocaleDateString(undefined, { month: "long", day: "numeric", timeZone: "UTC" });
    const n = normalsFor(clim, mo, da);
    clear(body);
    if (!n) { body.append(empty("info", "No history for this place", "")); return page; }
    const d0 = s ? dayIndex(s.fc) : 0, today = s?.fc.daily;
    const diff = today ? W.tempVal(today.temperature_2m_max[d0]) - W.tempVal(n.hi) : null;
    const wu = await import("./why-ui.js");
    body.append(
      today ? (wu.whyBlock(place, s.fc, clim) || h("section.card.clim-hero", h("h2", Math.abs(diff) < 1.5 ? "About normal today" : `${Math.abs(Math.round(diff))}° ${diff > 0 ? "warmer" : "cooler"} than normal`),
        h("p", `Today's forecast high is ${T(today.temperature_2m_max[d0])}; the 30-year normal for ${dateName} is ${T(n.hi)}.`))) : null,
      h("div.tiles",
        tile("Normal high / low", "sun", h("p.big", `${T(n.hi)} / ${T(n.lo)}`), h("p.small.muted", `Average of ${n.years} years, ±3 days`)),
        tile("Record high", "sun", h("p.big", n.recHi ? T(n.recHi.v) : "–"), h("p.small.muted", n.recHi ? `Set in ${n.recHi.y}` : "")),
        tile("Record low", "cloud", h("p.big", n.recLo ? T(n.recLo.v) : "–"), h("p.small.muted", n.recLo ? `Set in ${n.recLo.y}` : "")),
        tile("Wet days", "cloud", h("p.big", Math.round(n.wetDays * 100) + "%"), h("p.small.muted", `Chance of 1 mm+ on this date · ${P(n.precip)} average`)),
        n.lastYear ? tile("This day last year", "history", h("div.row", wxIcon(n.lastYear[5], true), h("p.big", `${T(n.lastYear[2])} / ${T(n.lastYear[3])}`)), h("p.small.muted", `${codeLabel(n.lastYear[5])}${n.lastYear[4] ? " · " + P(n.lastYear[4]) : ""}`)) : null));
    body.append(wu.onThisDayCard(clim, mo, da, dateName) || "",
      h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/outlook" }, "Season ahead"), h("a.btn.ghost.sm", { href: "#/verify" }, "How good was the forecast?"), h("a.btn.ghost.sm", { href: "#/records" }, "Records & this month")));
    // Next 14 days vs normal.
    if (s) {
      const fc = s.fc, dl = fc.daily, times = dl.time.slice(d0, d0 + 14);
      const norm = times.map((t) => { const dt = new Date(t * 1000 + 12 * 3600e3); const [m2, d2] = md(dt); return normalsFor(clim, m2, d2); });
      body.append(h("section.card.wx-card", h("h2", "Forecast vs normal"), chart({ times, tz, step: "day", now: 0, series: [
        { label: "Forecast high", values: dl.temperature_2m_max.slice(d0, d0 + 14).map((x) => W.tempVal(x)), color: "#f08c2e", fmt: (x) => Math.round(x) + "°" },
        { label: "Normal high", values: norm.map((x) => (x ? W.tempVal(x.hi) : null)), color: "#f08c2e", dash: [4, 4], width: 1.5, fmt: (x) => Math.round(x) + "°" },
        { label: "Forecast low", values: dl.temperature_2m_min.slice(d0, d0 + 14).map((x) => W.tempVal(x)), color: "#2f86e8", fmt: (x) => Math.round(x) + "°" },
        { label: "Normal low", values: norm.map((x) => (x ? W.tempVal(x.lo) : null)), color: "#2f86e8", dash: [4, 4], width: 1.5, fmt: (x) => Math.round(x) + "°" },
      ] })));
    }
    // Same day over the years.
    const md0 = mo * 100 + da, yrs = clim.rows.filter((r) => r[0] === md0);
    if (yrs.length) body.append(h("section.card.wx-card", h("h2", `${dateName} over ${yrs.length} years`),
      chart({ times: yrs.map((r) => Date.UTC(r[1], mo - 1, da) / 1000), tz: "UTC", step: "day", now: 0, xLabel: (t) => new Date(t * 1000).getUTCFullYear(), tipTitle: (t) => String(new Date(t * 1000).getUTCFullYear()), series: [
        { label: "High", values: yrs.map((r) => W.tempVal(r[2])), color: "#f08c2e", type: "area", fmt: (x) => Math.round(x) + "°", tip: (x) => Math.round(x) + "°" },
        { label: "Low", values: yrs.map((r) => W.tempVal(r[3])), color: "#2f86e8", fmt: (x) => Math.round(x) + "°" },
      ] }), h("p.small.muted", "Hover or tap to see each year.")));
    body.append(h("p.small.muted.credit", { html: 'History: <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener">Open-Meteo Historical Weather API</a> (ERA5 reanalysis, CC BY 4.0).' }));
  } catch (e) {
    clear(body).append(empty("wifiOff", "History isn't available", navigator.onLine === false ? "You're offline. History needs a connection the first time; it's saved on this device afterwards."
      : e?.status === 429 ? "The history service is busy (too many requests). Try again in a few minutes; once loaded it's saved for weeks." : "This needs a connection the first time; it's saved afterwards."));
  }
  return page;
}

/* --------------------------------------------------------------- compare */
export function comparePage() {
  const page = h("div.page.wx-compare", pageHead("Compare places", h("a.btn.ghost.sm", { href: "#/places" }, "Edit places")));
  const all = places.all();
  if (all.length < 2) { page.append(empty("listView", all.length ? "Add one more place" : "Add two places", "Compare puts places side by side: now, today's high and low, rain, wind, UV, sunrise and the week's highs on one graph. Handy for trips, family far away or choosing where to go this weekend.", h("a.btn.primary", { href: "#/places?search=1" }, "Add a place"))); return page; }
  let sel = store.get("compare", all.slice(0, 4).map((p) => p.id)).filter((id) => places.byId(id));
  if (sel.length < 2) sel = all.slice(0, 4).map((p) => p.id);
  const picks = h("div.chips");
  const grid = h("div.cmp");
  const chartBox = h("div");
  const draw = async () => {
    store.set("compare", sel);
    picks.replaceChildren(...all.map((p) => h("button.chip" + (sel.includes(p.id) ? ".on" : ""), { type: "button", onclick: () => { sel = sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id].slice(-4); draw(); } }, p.name)));
    const ps = sel.map((id) => places.byId(id)).filter(Boolean);
    grid.style.setProperty("--n", ps.length);
    grid.replaceChildren(...ps.map(() => h("div.cmp-col", h("div.spinner"))));
    const res = await briefMany(ps).catch(() => new Map());
    const data = ps.map((p) => res.get(p.id)?.v || null);
    const rows = [
      ["", (p, b) => h("div.cmp-head", h("strong", p.name), h("span.small.muted", b ? W.tClock(b.timezone) + " local" : ""))],
      ["Now", (p, b) => h("div.cmp-now", wxIcon(b.current.weather_code, !!b.current.is_day), h("span.big", T(b.current.temperature_2m)))],
      ["Condition", (p, b) => codeLabel(b.current.weather_code)],
      ["Feels like", (p, b) => T(b.current.apparent_temperature)],
      ["High / low", (p, b) => `${T(b.daily.temperature_2m_max[0])} / ${T(b.daily.temperature_2m_min[0])}`],
      ["Rain today", (p, b) => `${b.daily.precipitation_probability_max[0] ?? 0}% · ${P(b.daily.precipitation_sum[0])}`],
      ["Wind", (p, b) => `${W.W(b.current.wind_speed_10m)} ${dirName(b.current.wind_direction_10m)}`],
      ["Humidity", (p, b) => b.current.relative_humidity_2m + "%"],
      ["UV max", (p, b) => `${Math.round(b.daily.uv_index_max[0] ?? 0)} · ${uvInfo(b.daily.uv_index_max[0]).label}`],
      ["Sunrise / set", (p, b) => `${tTime(b.daily.sunrise[0], b.timezone)} / ${tTime(b.daily.sunset[0], b.timezone)}`],
      ["Next 7 days", (p, b) => h("div.cmp-week", b.daily.time.map((t, k) => h("span", { title: tDay(t, b.timezone) }, wxIcon(b.daily.weather_code[k], true, "sm"), h("span.small", T(b.daily.temperature_2m_max[k])))))],
    ];
    grid.replaceChildren(...rows.map(([label, f]) => h("div.cmp-row", h("div.cmp-l.small.muted", label), ...ps.map((p, k) => h("div.cmp-c", data[k] ? f(p, data[k]) : "–")))));
    const ok = data.map((b, k) => [ps[k], b]).filter(([, b]) => b);
    if (ok.length) {
      const colors = ["#f08c2e", "#0b8fd6", "#1fa463", "#b46ae0"];
      clear(chartBox).append(h("section.card.wx-card", h("h2", "Highs this week"), chart({ times: ok[0][1].daily.time, tz: ok[0][1].timezone, step: "day", now: 0,
        series: ok.map(([p, b], k) => ({ label: p.name, values: b.daily.temperature_2m_max.map((x) => W.tempVal(x)), color: colors[k], fmt: (x) => Math.round(x) + "°" })) })));
    }
  };
  page.append(picks, h("div.table-wrap", grid), chartBox);
  draw();
  return page;
}

/* ------------------------------------------------------------ activities */
export function activitiesPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, from = hourIndex(fc);
  const page = h("div.page.wx-acts", pageHead("Best time to…"), placeLine(place), h("p.small.muted", "Every hour of the next 3 days scored for each activity. Green is great."));
  const edit = (def) => import("./settings-ui.js").then((m) => m.activityDialog(def)).then((ok) => { if (ok) { const n = activitiesPage(place, s); page.replaceWith(n); } });
  const cards = allActivities().map((act) => {
    const sc = scores(fc, act, { from, n: 72, aq: s.aq });
    const best = bestWindows(sc, act, { threshold: 60 });
    const nowS = sc[0]?.s ?? 0;
    const strip = h("div.ascore", sc.map((p, k) => h("i", { style: { background: scoreColor(p.s) }, title: `${tDay(p.t, tz)} ${tHour(p.t, tz)}: ${p.s} (${scoreWord(p.s)})`, class: W.localHour(p.t, fc) === 0 && k ? "mid" : "", "aria-hidden": "true" })));
    const labels = h("div.ascore-x.small.muted", [0, 24, 48].map((k) => h("span", sc[k] ? tDay(sc[k].t, tz) : "")));
    return h("section.card.act",
      h("div.act-h", h("span.act-ic", { html: icon(act.icon) }), h("div.grow", h("h3", act.name, act.custom ? h("span.badge", "Yours") : null), h("p.small.muted", act.desc)), h("span.act-now", { style: { background: scoreColor(nowS) } }, "Now: " + scoreWord(nowS)),
        act.custom ? iconBtn("edit", "Edit " + act.name, () => edit(act.def)) : null),
      best.length ? h("ul.best", best.map((b) => h("li", h("strong", `${tDay(b.start, tz)} ${tTime(b.start, tz)} – ${tTime(b.end, tz)}`), h("span.small.muted", ` · ${scoreWord(b.score)} (${b.score})`)))) : h("p.small.muted", "No good window in the next 3 days."),
      strip, labels, h("p.sr-only", best.length ? `Best: ${best.map((b) => `${tDay(b.start, tz)} ${tTime(b.start, tz)} to ${tTime(b.end, tz)}, ${scoreWord(b.score)}`).join("; ")}.` : "No good window in the next 3 days."));
  });
  // Golden / blue hour times today.
  const d0 = dayIndex(fc), lat = fc.latitude, lon = fc.longitude;
  const golden = W.sunWindows(fc.daily.time[d0], fc.daily.time[d0] + 86400, lat, lon, -4, 6);
  const blue = W.sunWindows(fc.daily.time[d0], fc.daily.time[d0] + 86400, lat, lon, -6, -4);
  const dark = W.sunWindows(fc.daily.time[d0] + 43200, fc.daily.time[d0] + 86400 + 43200, lat, lon, -90, -18);
  const mn = moon();
  page.append(h("div.card.sunwins", h("div.row", h("h3.grow", "Light today"), h("a.small", { href: "#/light" }, "Week of photo light")),
    h("p", h("strong", "Golden hour: "), golden.map(([a, b]) => `${tTime(a, tz)}–${tTime(b, tz)}`).join(", ") || "none"),
    h("p", h("strong", "Blue hour: "), blue.map(([a, b]) => `${tTime(a, tz)}–${tTime(b, tz)}`).join(", ") || "none"),
    h("p", h("strong", "Astronomical darkness: "), dark.length ? dark.map(([a, b]) => `${tTime(a, tz)}–${tTime(b, tz)}`).join(", ") : "none tonight (it never gets fully dark)", ` · Moon ${Math.round(mn.illum * 100)}% lit`)));
  page.append(h("div.acts", cards));
  page.append(h("div.card.row.wrap.act-add", h("div.grow", h("strong", "Your own activities"), h("p.small.muted", "Tennis, kite flying, painting the fence… set the temperatures, wind, rain and hours that suit you and FreeWeather finds the best times.")),
    h("button.btn.primary.sm", { type: "button", onclick: () => edit(null) }, h("span", { html: icon("add"), style: "display:contents" }), "New activity")));
  return page;
}

/* ---------------------------------------------------------------- alerts */
export function alertsPage(place, s) {
  if (!s) return loading();
  const page = h("div.page.wx-alerts", pageHead("Alerts"), placeLine(place));
  const al = [...(s.alerts || []), ...ruleAlerts(place, s)];
  page.append(al.length ? h("div.alerts", al.map((a) => alertBanner(a, { onOpen: () => dialog({ title: cleanIf(a.title), body: alertDetail(a, s.fc.timezone) }) }))) :
    empty("check", "No alerts", "Nothing notable in the next few days. FreeWeather checks heat, frost, wind, heavy rain and snow, storms, fog, UV and air quality whenever the forecast updates. Want a heads-up for something of your own, like frost on the tomatoes?", h("a.btn.primary", { href: "#/rules" }, "Make my own alert")));
  const sw = h("input", { type: "checkbox", checked: notifyOn(), onchange: async () => { if (sw.checked) sw.checked = await enableNotify(); else store.set("notify", false); } });
  page.append(h("div.card.stack",
    h("a.row.rules-link", { href: "#/explain" }, h("span", { html: icon("info"), style: "display:contents" }), h("span.grow", h("strong", "Severe weather explained"), h("br"), h("span.small.muted", "What each warning means, the signs, and what to do")), h("span", { html: icon("chevron"), style: "display:contents" })),
    h("a.row.rules-link", { href: "#/rules" }, h("span", { html: icon("flag"), style: "display:contents" }), h("span.grow", h("strong", "My alerts"), h("br"), h("span.small.muted", allRules().length ? `${allRules().length} rule${allRules().length === 1 ? "" : "s"}: frost, rain, wind, UV… your own thresholds` : "Set your own: frost tonight, rain in the next hour, strong gusts…")), h("span", { html: icon("chevron"), style: "display:contents" })),
    h("label.row", h("span.grow", h("strong", "Notify me"), h("br"), h("span.small.muted", "Show a notification for new warnings while FreeWeather is open (or installed and running).")), h("span.switch", sw, h("i"))),
    h("p.small.muted", "FreeWeather computes alerts from forecast thresholds: extreme heat and cold, frost, damaging winds, heavy rain and snow, thunderstorms, freezing rain, dense fog, high UV and poor air. In the United States it also shows official National Weather Service alerts. Always follow your national weather service's warnings.")));
  return page;
}
