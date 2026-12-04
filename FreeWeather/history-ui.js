// "This year so far" (rain to date vs normal, heating / cooling degree days,
// month-by-month anomalies, the year's extremes and dry spells, how this year
// ranks) from the 30-year history FreeWeather already caches, and the river
// flow screen (GloFAS discharge vs what's normal for the season).
import { h, clear } from "../core/core.js";
import * as W from "./wx.js";
import { T, P, store } from "./wx.js";
import { climate, flood } from "./api.js";
import { yearToDate, yearsCompared, riverOutlook } from "./history.js";
import { chart } from "./charts.js";
import { pageHead, placeLine, loading, empty, tile, seg } from "./ui.js";

const mdLabel = (mmdd, opts = { month: "short", day: "numeric" }) => new Date(Date.UTC(2001, Math.floor(mmdd / 100) - 1, mmdd % 100)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
const mdTime = (year, mmdd) => Date.UTC(year, Math.floor(mmdd / 100) - 1, mmdd % 100, 12) / 1000;
const ord = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const dd = (x) => Math.round(W.units().temp === "f" ? x * 1.8 : x).toLocaleString();
const dT = (c) => (c >= 0 ? "+" : "−") + Math.abs(W.units().temp === "f" ? c * 1.8 : c).toFixed(1) + "°";

export async function yearPage(place, s) {
  const page = h("div.page.wx-year", pageHead("This year so far"), placeLine(place));
  const body = h("div.stack", loading("Reading 30 years of history…"));
  page.append(body);
  let clim;
  try { clim = (await climate(place)).v; } catch { clear(body).append(empty("wifiOff", "History isn't available", "This needs a connection the first time; it's saved afterwards.")); return page; }
  const tz = s?.fc?.timezone;
  const yr = +new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: tz || undefined }).format(new Date());
  let year = yr;
  let y = yearToDate(clim.rows, year);
  // Early January: show last year instead of a few days.
  if (!y || y.days < 14) { year = yr - 1; y = yearToDate(clim.rows, year); }
  if (!y) { clear(body).append(empty("info", "No history for this place", "")); return page; }
  const base = store.get("ddBase", 18);
  if (base !== 18) y = yearToDate(clim.rows, year, { base });
  const n = y.years + 1;
  const pctTxt = y.rainPct == null ? "" : Math.abs(y.rainPct - 1) < 0.1 ? "about normal" : y.rainPct > 1 ? `${Math.round((y.rainPct - 1) * 100)}% wetter than normal` : `${Math.round((1 - y.rainPct) * 100)}% drier than normal`;
  const warm = y.avgT - y.normalT;
  const rankWarm = n - y.warmRank, rankWet = n - y.rainRank;
  clear(body).append(
    h("section.card.clim-hero", h("h2", `${year}, up to ${mdLabel(y.last, { month: "long", day: "numeric" })}`),
      h("p", `${Math.abs(warm) < 0.3 ? "Temperatures about normal" : `${dT(warm)} ${warm > 0 ? "warmer" : "cooler"} than the ${y.years}-year average`} and ${pctTxt || "no rain data"}. `,
        rankWarm <= 3 ? `The ${rankWarm === 1 ? "warmest" : ord(rankWarm) + " warmest"} start to a year in ${n} years. ` : y.warmRank <= 2 ? `One of the coldest starts to a year in ${n} years. ` : "",
        rankWet <= 3 ? `The ${rankWet === 1 ? "wettest" : ord(rankWet) + " wettest"} in ${n} years.` : y.rainRank <= 2 ? `One of the driest in ${n} years.` : "")),
    h("div.tiles",
      tile("Rain to date", "cloud", h("p.big", P(y.rain)), h("p.small.muted", `Normal by now: ${P(y.normalRain)} · ${pctTxt}`)),
      tile("Wet days", "cloud", h("p.big", String(y.wetDays)), h("p.small.muted", `1 mm or more · normal ${Math.round(y.normalWetDays)}`)),
      tile("Longest dry spell", "sun", h("p.big", y.drySpell.n + " days"), h("p.small.muted", y.drySpell.end ? `Ended ${mdLabel(y.drySpell.end)}${y.currentDry >= 3 ? ` · ${y.currentDry} dry days now` : ""}` : "")),
      tile("Warmest day", "sun", h("p.big", T(y.warmest.v)), h("p.small.muted", mdLabel(y.warmest.mmdd, { month: "long", day: "numeric" }))),
      tile("Coldest night", "cloud", h("p.big", T(y.coldest.v)), h("p.small.muted", mdLabel(y.coldest.mmdd, { month: "long", day: "numeric" }))),
      tile("Wettest day", "cloud", h("p.big", P(y.wettest.v)), h("p.small.muted", mdLabel(y.wettest.mmdd, { month: "long", day: "numeric" }))),
      tile("Hot days (30°C / 86°F+)", "sun", h("p.big", String(y.hotDays)), h("p.small.muted", `Normal by now: ${Math.round(y.normalHotDays)}`)),
      tile("Frost nights", "cloud", h("p.big", String(y.frostNights)), h("p.small.muted", `Normal by now: ${Math.round(y.normalFrost)}`)),
      tile("Heating degree days", "home", h("p.big", dd(y.hdd)), h("p.small.muted", `Normal ${dd(y.normalHdd)} · ${y.hdd < y.normalHdd ? `${Math.round((1 - y.hdd / y.normalHdd) * 100)}% less heating needed` : `${Math.round((y.hdd / y.normalHdd - 1) * 100)}% more heating needed`}`)),
      tile("Cooling degree days", "sun", h("p.big", dd(y.cdd)), h("p.small.muted", y.normalCdd > 1 ? `Normal ${dd(y.normalCdd)} · ${y.cdd > y.normalCdd ? "more" : "less"} air-con weather` : "Hardly any air-con weather here"))));
  // Cumulative rain.
  body.append(h("section.card.wx-card", h("h2", "Rain through the year"), chart({ times: y.cum.map((c) => mdTime(year, c.mmdd)), tz: "UTC", step: "day", now: 0, height: 210,
    xLabel: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }), tipTitle: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "long", day: "numeric", timeZone: "UTC" }),
    series: [
      { label: String(year), values: y.cum.map((c) => W.precipVal(c.v)), color: "#0b8fd6", type: "area", min: 0, fmt: (x) => x.toFixed(W.units().precip === "in" ? 1 : 0) + " " + W.precipUnit() },
      { label: "Normal", values: y.cum.map((c) => W.precipVal(c.normal)), color: "#8e9cab", dash: [5, 4], width: 1.6, min: 0, fmt: (x) => x.toFixed(W.units().precip === "in" ? 1 : 0) + " " + W.precipUnit() },
    ] })));
  // Month by month anomalies.
  const ms = y.months;
  body.append(h("section.card.wx-card", h("h2", "Month by month"), chart({ times: ms.map((m) => mdTime(year, m.m * 100 + 15)), tz: "UTC", step: "day", now: 0, height: 200,
    xLabel: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }), tipTitle: (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" }),
    series: [
      { label: "Temperature vs normal", values: ms.map((m) => (m.anom == null ? null : W.units().temp === "f" ? m.anom * 1.8 : m.anom)), color: "#f08c2e", type: "bar", fmt: (x) => (x >= 0 ? "+" : "") + x.toFixed(1) + "°" },
      { label: "Rain (% of normal)", values: ms.map((m) => (m.normRain > 0.5 ? (m.rain / m.normRain) * 100 : null)), color: "#0b8fd6", axis: "right", min: 0, fmt: (x) => Math.round(x) + "%" },
    ] }),
    h("div.table-wrap", h("table.hours.recs", h("thead", h("tr", ["", "Avg high", "vs normal", "Avg low", "Rain", "Normal rain"].map((x) => h("th", x)))),
      h("tbody", ms.map((m) => h("tr", h("td", h("strong", new Date(Date.UTC(2001, m.m - 1, 15)).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })), m.days < 25 ? h("span.small.muted", ` (${m.days} d)`) : null),
        h("td", T(m.hi)), h("td", { class: m.anom > 0.5 ? "warm" : m.anom < -0.5 ? "cool" : "" }, m.anom == null ? "–" : dT(m.anom)), h("td", T(m.lo)), h("td", P(m.rain)), h("td.muted", P(m.normRain)))))))));
  // This year among the others.
  const yc = yearsCompared(clim.rows, y.last);
  if (yc.length > 5) body.append(h("section.card.wx-card", h("h2", `Jan 1 – ${mdLabel(y.last)} in every year`), chart({ times: yc.map((x) => Date.UTC(x.year, 6, 1) / 1000), tz: "UTC", step: "day", now: 0, height: 200,
    xLabel: (t) => String(new Date(t * 1000).getUTCFullYear()), tipTitle: (t) => String(new Date(t * 1000).getUTCFullYear()),
    series: [
      { label: "Rain", values: yc.map((x) => W.precipVal(x.rain)), color: "#0b8fd6", type: "bar", min: 0, fmt: (x) => x.toFixed(0) + " " + W.precipUnit() },
      { label: "Average temperature", values: yc.map((x) => W.tempVal(x.avgT)), color: "#f08c2e", axis: "right", fmt: (x) => x.toFixed(1) + "°" },
    ] })));
  body.append(h("div.card.stack",
    h("div.row.wrap", h("strong.grow", "Degree-day base"), seg([["15", W.units().temp === "f" ? "59°F" : "15°C"], ["18", W.units().temp === "f" ? "65°F (US / UK standard)" : "18°C (standard)"]], String(base), (v) => { store.set("ddBase", +v); location.hash = "#/year?b=" + v; })),
    h("p.small.muted", "Heating degree days add up how far each day's average temperature fell below the base: a rough measure of heating demand (and bills). Cooling degree days do the same above it for air conditioning.")));
  body.append(h("p.small.muted.credit", { html: 'History: <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener">Open-Meteo Historical Weather API</a> (ERA5 reanalysis at the model grid point, CC BY 4.0). It arrives about a week late; normals are the other years of the last 30.' }));
  return page;
}

/* ----------------------------------------------------------------- river */
const LV = { flood: ["Very high: flood risk", "#e5484d"], high: ["High", "#ff8a00"], above: ["Above normal", "#e6b800"], normal: ["Normal", "#1fa463"], low: ["Low", "#8e9cab"] };
const Q = (v) => (v == null ? "–" : v >= 100 ? Math.round(v).toLocaleString() : v >= 10 ? v.toFixed(0) : v.toFixed(1)) + " m³/s";

export async function riverPage(place, s) {
  const page = h("div.page.wx-river", pageHead("River levels"), placeLine(place));
  const body = h("div.stack", loading("Checking the nearest river…"));
  page.append(body);
  let r;
  try { r = (await flood(place)).v; } catch { clear(body).append(empty("wifiOff", "River data isn't available", "Check your connection and try again.")); return page; }
  const o = riverOutlook(r.daily);
  if (!o) { clear(body).append(empty("info", "No river here", `The flood model has no significant river at ${place.name}'s grid cell (about 5 km). Try a place on a larger river.`)); return page; }
  const [lbl, col] = LV[o.level], [plbl, pcol] = o.peak ? LV[o.peakLevel] : ["", ""];
  const tz = s?.fc?.timezone;
  clear(body).append(
    h("div.tiles",
      tile("Flow now", "straighten", h("p.big", Q(o.now)), h("p.small", h("i.conf-dot", { style: { background: col } }), " ", lbl), h("p.small.muted", `Normal for the season ${Q(o.typical)}`)),
      o.peak ? tile("Forecast peak", "warning", h("p.big", Q(o.peak.q)), h("p.small", h("i.conf-dot", { style: { background: pcol } }), " ", plbl), h("p.small.muted", new Date(o.peak.t * 1000).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }))) : null,
      tile("High-water mark", "flag", h("p.big", Q(o.high)), h("p.small.muted", "Typical yearly peak (about a 1-in-2-year flow) over the last 10 years"))),
    h("section.card.wx-card", h("h2", "Flow: last 3 months and next 3"), chart({ times: o.series.map((p) => p.t), tz: tz || "UTC", step: "day", height: 220, series: [
      { label: "Flow", values: o.series.map((p) => p.q), color: "#0b8fd6", type: "area", min: 0, fmt: Q },
      { label: "Forecast range (25–75%)", values: o.series.map((p) => (p.t > Date.now() / 1000 ? p.hi : null)), color: "#7aa7d9", dash: [3, 3], width: 1.2, min: 0, fmt: Q },
      { label: "Normal for the season", values: o.series.map(() => o.typical), color: "#1fa463", dash: [5, 4], width: 1.4, fmt: Q },
      { label: "High-water mark", values: o.series.map(() => o.high), color: "#e5484d", dash: [2, 4], width: 1.4, fmt: Q },
    ] })),
    h("p.small.muted", "Modelled daily river discharge at the nearest ~5 km river cell. It shows large rivers well and small streams poorly; it isn't a flood warning. Follow your local flood authority."));
  body.append(h("p.small.muted.credit", { html: 'River data: <a href="https://open-meteo.com/en/docs/flood-api" target="_blank" rel="noopener">Open-Meteo Flood API</a> using GloFAS (Copernicus Emergency Management Service), CC BY 4.0.' }));
  return page;
}
