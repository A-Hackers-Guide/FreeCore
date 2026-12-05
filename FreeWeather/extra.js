// More screens: night sky & astronomy (moonrise/set, meteor showers, aurora,
// night-sky score), gardening (frost dates, growing degree days, soil),
// records & climate (month-by-month records, a calendar of this month vs
// normal, "warmest since…" notes) and tropical storms (GDACS).
import { h, icon, clear } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as W from "./wx.js";
import { T, P, tTime, tDay, tDate, tDayLong, moon, moonSVG, dirName, firstDay, codeLabel } from "./wx.js";
import { climate, garden, kpForecast, auroraAt, tropical, normalsFor } from "./api.js";
import { dayIndex } from "./model.js";
import { sunFor } from "./tz.js";
import { chart } from "./charts.js";
import { moonTimes, moonPosition, upcomingShowers, auroraOdds, kpWord, nightScores, geomagLat } from "./astro.js";
import { frostDates, growingDegreeDays, recordCompare, monthlyClimate } from "./insights.js";
import { scoreColor, scoreWord } from "./activities.js";
import { tile, empty, loading, pageHead, placeLine, seg, wxIcon } from "./ui.js";
import { store } from "./wx.js";
import { skyTable } from "./sky-ui.js";

const fmtMD = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/* ------------------------------------------------------------ night sky */
export function astroPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily, lat = fc.latitude, lon = fc.longitude;
  const page = h("div.page.wx-astro", pageHead("Night sky"), placeLine(place));
  const m = moon();
  const mt = moonTimes(dl.time[d0], lat, lon);
  const pos = moonPosition(Date.now(), lat, lon);
  const riseSet = mt.alwaysUp ? "Up all day" : mt.alwaysDown ? "Doesn't rise today" : `${mt.rise ? "Rises " + tTime(mt.rise, tz) + (mt.riseAz != null ? " in the " + dirName(mt.riseAz) : "") : "No moonrise"} · ${mt.set ? "Sets " + tTime(mt.set, tz) : "No moonset"}`;
  page.append(h("div.tiles",
    tile("Moon", "moon", h("div.row", h("span", { html: moonSVG(m.phase, 64) }), h("div", h("strong", m.name), h("p.small.muted", `${Math.round(m.illum * 100)}% lit · ${Math.round(m.age)} days old`))),
      h("p.small", riseSet), h("p.small.muted", pos.alt > 0 ? `Now ${Math.round(pos.alt)}° up in the ${dirName(pos.az)} · ${Math.round(pos.dist).toLocaleString()} km away` : `Below the horizon now · ${Math.round(pos.dist).toLocaleString()} km away`)),
    tile("Sun", "sun", h("p.big", (() => { const su = sunFor(dl, d0); return su.kind === "normal" ? tTime(su.rise, tz) + " – " + tTime(su.set, tz) : su.kind === "night" ? "Polar night" : su.kind === "day" ? "Midnight sun" : "–"; })()), h("p.small.muted", `Daylight ${W.dur(dl.daylight_duration[d0])}`),
      (() => { const dark = W.sunWindows(dl.time[d0] + 43200, dl.time[d0] + 86400 + 43200, lat, lon, -90, -18); return h("p.small.muted", dark.length ? `Astronomical darkness ${dark.map(([a, b]) => `${tTime(a, tz)}–${tTime(b, tz)}`).join(", ")}` : "It doesn't get fully dark tonight."); })())));
  // Night-sky score for the next 7 nights.
  const ns = nightScores(fc, 7);
  page.append(h("section.card.wx-card", h("h2", "Stargazing nights"),
    h("div.nights", ns.map((n, k) => h("div.night", { title: n.score == null ? "No full darkness" : `${scoreWord(n.score)} (${n.score})` },
      h("span.small", k === 0 ? "Tonight" : tDay(n.t, tz)), h("i.nscore", { style: { background: n.score == null ? "var(--panel-2)" : scoreColor(n.score) } }, n.score == null ? "–" : n.score),
      h("span.small.muted", n.cloud == null ? "" : `${n.cloud}% cloud`, h("br"), n.best ? "at " + tTime(n.best, tz) : ""), h("span", { html: moonSVG(moon(n.t + 6 * 3600).phase, 22) }),
      ))),
    h("p.small.muted", "The best two dark hours of each night, scored from cloud cover, moonlight (phase and height), haze, humidity and rain. 100 is a perfect dark, clear night.")));
  page.append(skyTable(place, fc));
  // Meteor showers.
  const sh = upcomingShowers(4);
  page.append(h("section.card.wx-card", h("h2", "Meteor showers"), h("div.list", sh.map((x) => {
    const inRange = x.t >= dl.time[d0] && x.t < dl.time[dl.time.length - 1];
    let cloud = null;
    if (inRange) { const night = ns.find((n) => Math.abs(n.t - x.t) < 86400); cloud = night?.cloud; }
    const moonBad = x.moon.illum > 0.6;
    return h("div.item", h("span.thumb", { html: icon("star") }),
      h("div.meta", h("div.title", `${x.name} · peak ${fmtMD(new Date(x.t * 1000))}`),
        h("div.sub", `Up to ${x.zhr} an hour in perfect skies · radiant in ${x.from} · moon ${Math.round(x.moon.illum * 100)}% lit${moonBad ? " (washes out faint ones)" : ""}${cloud != null ? ` · forecast ${cloud}% cloud` : ""}`),
        h("div.sub.muted", x.note)));
  }))));
  // Aurora.
  const au = h("section.card.wx-card.aurora", h("h2", "Aurora"), h("div.spinner"));
  page.append(au);
  Promise.allSettled([kpForecast(), auroraAt(place)]).then(([k, a]) => {
    const rows = k.status === "fulfilled" ? k.value.v : [];
    const now = Date.now() / 1000;
    const next = rows.filter((r) => r.t >= now - 3 * 3600 && r.t <= now + 72 * 3600);
    const maxKp = next.length ? Math.max(...next.map((r) => r.kp)) : null;
    const curKp = rows.filter((r) => r.t <= now).at(-1)?.kp ?? null;
    const odds = maxKp != null ? auroraOdds(lat, lon, maxKp) : null;
    const ov = a.status === "fulfilled" ? a.value.v : null;
    const gm = Math.abs(geomagLat(lat, lon));
    clear(au).append(h("h2", "Aurora"),
      h("div.tiles",
        tile("Chance here", "star", h("p.big", ov ? `${ov.here}%` : odds ? odds.word : "–"), h("p.small.muted", ov ? `Overhead now (NOAA OVATION) · ${ov.view}% somewhere in view toward the ${lat >= 0 ? "north" : "south"}` : "")),
        tile("Geomagnetic activity", "speed", h("p.big", curKp != null ? "Kp " + curKp.toFixed(1) : "–"), h("p.small.muted", curKp != null ? kpWord(curKp) : "No data")),
        tile("Next 3 days", "history", h("p.big", maxKp != null ? "Kp " + maxKp.toFixed(1) : "–"), h("p.small.muted", odds ? `${odds.word} at your geomagnetic latitude (${Math.round(gm)}°)` : ""))),
      next.length ? chart({ times: next.map((r) => r.t), tz, height: 140, series: [{ label: "Kp", values: next.map((r) => r.kp), color: "#1fa463", type: "bar", min: 0, max: 9, fmt: (x) => x.toFixed(1) }] }) : null,
      h("p.small.muted", "Kp 5+ is a geomagnetic storm. Best viewing: a dark, clear site, looking toward the pole, around local midnight. Data: NOAA Space Weather Prediction Center."));
  });
  return page;
}

/* ------------------------------------------------------------- garden */
export async function gardenPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, lat = fc.latitude;
  const page = h("div.page.wx-garden", pageHead("Garden"), placeLine(place));
  const base = store.get("gddBase", 10);
  const top = h("div.tiles"), more = h("div.stack");
  page.append(top, more);
  // Soil from a light request.
  garden(place).then((r) => {
    const g = r.v, now = Date.now() / 1000;
    const i = Math.max(0, g.hourly.time.findIndex((t) => t > now) - 1);
    const st = g.hourly.soil_temperature_6cm[i], sm = g.hourly.soil_moisture_3_to_9cm[i];
    const d = g.daily, past = d.time.map((t, k) => [t, k]).filter(([t]) => t < now - 3600);
    const et7 = past.slice(-7).reduce((a, [, k]) => a + (d.et0_fao_evapotranspiration[k] || 0), 0), rain7 = past.slice(-7).reduce((a, [, k]) => a + (d.precipitation_sum[k] || 0), 0);
    const fut = d.time.map((t, k) => [t, k]).filter(([t]) => t >= now - 3600).slice(0, 7);
    const etF = fut.reduce((a, [, k]) => a + (d.et0_fao_evapotranspiration[k] || 0), 0), rainF = fut.reduce((a, [, k]) => a + (d.precipitation_sum[k] || 0), 0);
    const balance = rain7 - et7;
    top.prepend(
      tile("Soil (6 cm)", "straighten", h("p.big", T(st)), h("p.small.muted", st == null ? "" : st < 5 ? "Too cold for most seeds" : st < 10 ? "Cool: peas, lettuce, onions" : st < 16 ? "Most vegetables will germinate" : "Warm: beans, squash, tomatoes")),
      tile("Soil moisture", "cloud", h("p.big", sm == null ? "–" : Math.round(sm * 100) + "%"), h("p.small.muted", sm == null ? "" : sm < 0.15 ? "Dry: water deeply" : sm < 0.3 ? "Moist" : "Wet: hold off watering")),
      tile("Watering", "cloud", h("p.big", balance < -10 ? "Water" : balance < -3 ? "Maybe" : "Skip"), h("p.small.muted", `Last 7 days: ${P(rain7)} rain vs ${P(et7)} evaporated. Next 7: ${P(rainF)} rain, ${P(etF)} evaporation.`)));
  }).catch(() => {});
  more.append(loading("Reading 30 years of history…"));
  try {
    const clim = (await climate(place)).v;
    const fd = frostDates(clim, lat), gdd = growingDegreeDays(clim, fc, lat, base);
    clear(more);
    top.append(
      fd && !fd.none ? tile("Last spring frost", "star", h("p.big", fmtMD(fd.last.median)), h("p.small.muted", `Typical date. 1 year in 10 it's after ${fmtMD(fd.last.late)}.`)) :
        tile("Frost", "sun", h("p.big", fd?.none ? "Rare" : "–"), h("p.small.muted", fd?.none ? `Frost in only ${fd.frostYears} of the last ${fd.years} years.` : "Not enough history.")),
      fd && !fd.none ? tile("First autumn frost", "star", h("p.big", fmtMD(fd.first.median)), h("p.small.muted", `Typical date. 1 year in 10 it's before ${fmtMD(fd.first.early)}.`)) : null,
      fd && !fd.none ? tile("Growing season", "sun", h("p.big", fd.season + " days"), h("p.small.muted", `Frost-free days in a typical year (${fd.years} years of data).`)) : null,
      tile(`Growing degree days (base ${W.tempUnit() === "°F" ? Math.round(base * 9 / 5 + 32) + "°F" : base + "°C"})`, "sun",
        h("p.big", Math.round(W.units().temp === "f" ? gdd.thisYear * 1.8 : gdd.thisYear)),
        h("p.small.muted", gdd.normal != null ? `Since ${gdd.start}. ${Math.abs(gdd.thisYear - gdd.normal) < gdd.normal * 0.05 ? "About normal" : gdd.thisYear > gdd.normal ? `${Math.round((gdd.thisYear / gdd.normal - 1) * 100)}% ahead of normal` : `${Math.round((1 - gdd.thisYear / gdd.normal) * 100)}% behind normal`}; +${Math.round(W.units().temp === "f" ? gdd.ahead * 1.8 : gdd.ahead)} in the next week.` : "")));
    more.append(h("div.card.stack",
      h("div.row.wrap", h("strong.grow", "Degree-day base"), seg([["5", W.units().temp === "f" ? "41°F (cool crops)" : "5°C (cool crops)"], ["10", W.units().temp === "f" ? "50°F (most crops)" : "10°C (most crops)"]], String(base), (v) => { store.set("gddBase", +v); location.hash = "#/garden?b=" + v; })),
      h("p.small.muted", "Growing degree days add up the warmth plants and insects can use each day (the average temperature above the base, capped at 30 °C). Gardeners and farmers use them to time planting, flowering and pests. Frost dates count nights at or below 0 °C in 30 years of ERA5 history at the model grid point; sheltered or low-lying gardens can frost later in spring.")));
  } catch {
    clear(more).append(empty("wifiOff", "History isn't available", "Frost dates and degree days need the 30-year history once; it's saved afterwards."));
  }
  page.append(h("p.small.muted.credit", { html: 'Soil and history: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0, ERA5).' }));
  return page;
}

/* ---------------------------------------------------------- records */
export async function recordsPage(place, s) {
  const page = h("div.page.wx-records", pageHead("Records & climate"), placeLine(place));
  const body = h("div.stack", loading("Reading 30 years of history…"));
  page.append(body);
  try {
    const clim = (await climate(place)).v, tz = s?.fc?.timezone;
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, month: "numeric", day: "numeric", year: "numeric" }).formatToParts(new Date());
    const mo = +p.find((x) => x.type === "month").value, da = +p.find((x) => x.type === "day").value, yr = +p.find((x) => x.type === "year").value;
    clear(body);
    if (s) {
      const notes = recordCompare(clim, s.fc, mo, da);
      body.append(h("section.card.wx-card", h("h2", "Today in context"),
        notes.length ? h("div.rec-notes", notes.map((n) => h("span.rec-note." + n.kind + (n.strong ? ".strong" : ""), h("span", { html: icon(n.kind === "warm" ? "sun" : "cloud"), style: "display:contents" }), n.text))) :
          h("p.muted", "Nothing unusual: today's forecast is well within the range of the last 30 years for this time of year.")));
    }
    // This month as a calendar: highs coloured by how far from normal.
    const monthName = new Date(Date.UTC(yr, mo - 1, 1)).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
    const nDays = new Date(Date.UTC(yr, mo, 0)).getUTCDate(), first = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay(), fd = firstDay();
    const fcHi = new Map();
    if (s) s.fc.daily.time.forEach((t, k) => { const q = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, month: "numeric", day: "numeric" }).formatToParts(new Date((t + 43200) * 1000)); if (+q.find((x) => x.type === "month").value === mo) fcHi.set(+q.find((x) => x.type === "day").value, s.fc.daily.temperature_2m_max[k]); });
    const cells = [];
    for (let k = 0; k < (first - fd + 7) % 7; k++) cells.push(h("div.cal-c.pad"));
    for (let dd = 1; dd <= nDays; dd++) {
      const obs = clim.rows.find((r) => r[1] === yr && r[0] === mo * 100 + dd);
      const v = obs ? obs[2] : fcHi.get(dd);
      const n = normalsFor(clim, mo, dd);
      const an = v != null && n ? v - n.hi : null;
      const bg = an == null ? "var(--panel-2)" : an > 0 ? `rgba(240,120,40,${Math.min(0.85, an / 8)})` : `rgba(47,134,232,${Math.min(0.85, -an / 8)})`;
      cells.push(h("div.cal-c" + (dd === da ? ".today" : ""), { style: { background: bg }, title: v == null ? "No data yet" : `${dd}: high ${T(v)}${n ? ` (normal ${T(n.hi)})` : ""}${obs ? "" : " · forecast"}` },
        h("span.small", dd), h("strong.small", v == null ? "" : T(v)), !obs && v != null ? h("i.fcdot", { title: "Forecast" }) : null));
    }
    const wd = Array.from({ length: 7 }, (_, k) => new Date(Date.UTC(2023, 0, 1 + ((k + fd) % 7))).toLocaleDateString(undefined, { weekday: "narrow", timeZone: "UTC" }));
    body.append(h("section.card.wx-card", h("h2", monthName), h("div.cal", wd.map((w) => h("div.cal-h.small.muted", w)), cells),
      h("p.small.muted", "Daily highs: orange is warmer than the 30-year normal, blue is cooler. Dotted days are forecasts; history arrives about a week late.")));
    // Month by month.
    const mc = monthlyClimate(clim);
    const mnames = mc.map((x) => new Date(Date.UTC(2001, x.m - 1, 15)).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }));
    const times = mc.map((x) => Date.UTC(2001, x.m - 1, 15) / 1000);
    body.append(h("section.card.wx-card", h("h2", "Month by month"), chart({ times, tz: "UTC", step: "day", now: 0, height: 220, xLabel: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }), tipTitle: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" }), series: [
      { label: "Record high", values: mc.map((x) => (x.rec ? W.tempVal(x.rec.v) : null)), color: "#e5484d", dash: [4, 3], fmt: (x) => Math.round(x) + "°" },
      { label: "Average high", values: mc.map((x) => W.tempVal(x.hi)), color: "#f08c2e", fmt: (x) => Math.round(x) + "°" },
      { label: "Average low", values: mc.map((x) => W.tempVal(x.lo)), color: "#2f86e8", fmt: (x) => Math.round(x) + "°" },
      { label: "Record low", values: mc.map((x) => (x.recLo ? W.tempVal(x.recLo.v) : null)), color: "#7a4dff", dash: [4, 3], fmt: (x) => Math.round(x) + "°" },
      { label: "Rain", values: mc.map((x) => W.precipVal(x.rain)), color: "#2f86e8", type: "bar", axis: "right", min: 0, fmt: (x) => x.toFixed(W.units().precip === "in" ? 1 : 0) + " " + W.precipUnit() },
    ] }),
    h("div.table-wrap", h("table.hours.recs", h("thead", h("tr", ["", "Avg high", "Avg low", "Record high", "Record low", "Rain"].map((x) => h("th", x)))),
      h("tbody", mc.map((x, k) => h("tr" + (x.m === mo ? ".on" : ""), h("td", h("strong", mnames[k])), h("td", T(x.hi)), h("td", T(x.lo)),
        h("td", x.rec ? `${T(x.rec.v)} (${x.rec.y})` : "–"), h("td", x.recLo ? `${T(x.recLo.v)} (${x.recLo.y})` : "–"), h("td", P(x.rain)))))))));
    body.append(h("p.small.muted.credit", { html: 'History: <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener">Open-Meteo Historical Weather API</a> (ERA5 reanalysis at the model grid point, CC BY 4.0). Records here are reanalysis values, not official station records.' }));
  } catch {
    clear(body).append(empty("wifiOff", "History isn't available", "This needs a connection the first time; it's saved afterwards."));
  }
  return page;
}

/* ------------------------------------------------------------ storms */
const km = (a, b) => { const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLon = (b.lon - a.lon) * Math.PI / 180; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
export async function stormsPage(place) {
  const page = h("div.page.wx-storms", pageHead("Tropical storms", h("a.btn.ghost.sm", { href: "#/maps?layer=storms" }, h("span", { html: icon("layers"), style: "display:contents" }), "On the map")));
  const body = h("div.stack", loading("Checking tropical cyclones worldwide…"));
  page.append(body);
  try {
    const r = await tropical();
    const list = r.v.filter((x) => x.current).sort((a, b) => km(place, a) - km(place, b));
    clear(body);
    if (r.stale) body.append(h("p.small.muted", "Offline: showing the last saved list."));
    if (!list.length) body.append(empty("check", "No active tropical cyclones", "GDACS isn't tracking any hurricanes, typhoons or cyclones right now."));
    else body.append(h("div.list", list.map((x) => {
      const dist = km(place, x);
      return h("div.item.storm." + (x.level || "green"), h("span.thumb", { html: icon("warning") }),
        h("div.meta", h("div.title", cleanIf(x.name), " ", h("span.badge." + (x.level === "red" ? "severe" : x.level === "orange" ? "warning" : "advisory"), (x.level || "green") + " alert")),
          h("div.sub", [x.sev, x.countries.slice(0, 4).join(", ")].filter(Boolean).join(" · ")),
          h("div.sub.muted", `${W.D(dist * 1000)} from ${place.name}${isFinite(x.to) ? " · updated " + tDate(x.to) : ""}`)),
        x.link ? h("a.btn.ghost.sm", { href: x.link, target: "_blank", rel: "noopener" }, "Details") : null);
    })));
    body.append(h("p.small.muted.credit", { html: 'Tropical cyclones: <a href="https://www.gdacs.org/" target="_blank" rel="noopener">GDACS</a> (Global Disaster Alert and Coordination System, EC JRC / UN OCHA). Alert colours reflect expected humanitarian impact. Follow your national hurricane or typhoon centre for warnings.' }));
  } catch {
    clear(body).append(empty("wifiOff", "Storm list isn't available", "GDACS didn't answer. Try again later."));
  }
  return page;
}
export { codeLabel, tDayLong, wxIcon };
