// Forecast check screen (#/verify): yesterday's forecast against what
// happened, and how close the 1-, 2- and 3-day-ahead forecasts were over the
// last week. Two requests (previous runs + ERA5), cached for hours.
import { h, clear } from "../core/core.js";
import { tDay, tDate } from "./wx.js";
import { pageHead, placeLine, empty, loading, staleNote, wxFmt } from "./ui.js";
import { verifyRuns, recentArchive, peek } from "./api.js";
import { verifyDays, verifyScore, yesterdayLine, missWords, rainWords } from "./verify.js";
import { chart } from "./charts.js";
import * as W from "./wx.js";

// The last 10 days of the saved 30-year history as an archive-style object.
async function archFromClimate(place) {
  const c = await peek("climate", place);
  const rows = c?.v?.rows;
  if (!rows?.length || Date.now() - c.t > 3 * 86400e3) return null;
  const from = Date.now() / 1000 - 11 * 86400, daily = { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [] };
  for (let i = rows.length - 1; i >= 0 && i >= rows.length - 15; i--) {
    const r = rows[i], t = Date.UTC(r[1], Math.floor(r[0] / 100) - 1, r[0] % 100) / 1000;
    if (t < from) break;
    daily.time.unshift(t); daily.temperature_2m_max.unshift(r[2]); daily.temperature_2m_min.unshift(r[3]); daily.precipitation_sum.unshift(r[4]);
  }
  return daily.time.length ? { timezone: "GMT", utc_offset_seconds: 0, daily } : null;
}

export function verifyPage(place, s) {
  const tz = s?.fc?.timezone;
  const f = wxFmt(tz);
  const page = h("div.page.wx-verify", pageHead("Forecast check"), placeLine(place),
    h("p.small.muted", "How good has the forecast been here lately? Each day of the last week as it was forecast 1, 2 and 3 days ahead, next to what happened."));
  const body = h("div", loading("Comparing last week's forecasts…"));
  page.append(body);
  (async () => {
    let prev, arch = null;
    try { prev = await verifyRuns(place); }
    catch (e) {
      clear(body).append(empty("wifiOff", "The forecast check isn't available", navigator.onLine === false ? "You're offline. It loads the first time you open it online and is saved for a few hours." : e?.status === 429 ? "The weather service is busy; try again in a minute." : "The weather service didn't answer. Try again later."));
      return;
    }
    // ERA5 for the older days: from the 30-year history if it's already on
    // the device (no request), else one small archive request.
    arch = await archFromClimate(place);
    if (!arch) try { arch = (await recentArchive(place)).v; } catch {}
    const days = verifyDays(prev.v, arch);
    clear(body);
    if (!days.length) { body.append(empty("info", "No past forecasts for this place yet", "The model archive doesn't cover this spot.")); return; }
    const score = verifyScore(days);
    const deg = (c) => f.dT(c);
    body.append(staleNote(prev) || "",
      h("section.card.wx-card.verify-hero", h("h2", "Yesterday"), h("p", yesterdayLine(days, { T: f.T, dT: deg, P: f.P }) || "Yesterday's forecast isn't in the archive yet.")),
      h("section.card.wx-card", h("h2", "How close it has been"),
        h("div.tiles.verify-tiles", [1, 2, 3].filter((n) => score[n]).map((n) => h("div.verify-tile",
          h("strong", n === 1 ? "1 day ahead" : `${n} days ahead`),
          h("p.big", score[n].hi == null ? "–" : `±${deg(score[n].hi)}`),
          h("p.small.muted", `Highs, on average over ${score[n].days} days`),
          score[n].rainDays ? h("p.small", `Rain or dry right on ${score[n].rainRight} of ${score[n].rainDays} days`) : null,
          score[n].bias != null && Math.abs(score[n].bias) >= 1 ? h("p.small.muted", `Tends to run ${deg(score[n].bias)} ${score[n].bias > 0 ? "warm" : "cold"} here`) : null))),
        h("p.small.muted", "Forecasts usually get less exact the further ahead they look; a miss of 1–2° a day ahead is normal.")));
    // Chart: actual highs vs the 1- and 3-day-ahead forecasts.
    const asc = [...days].reverse();
    body.append(h("section.card.wx-card", h("h2", "Highs: forecast vs what happened"), chart({ times: asc.map((d) => d.t), tz, step: "day", now: 0, title: "Daily highs as forecast and as happened", series: [
      { label: "Happened", values: asc.map((d) => W.tempVal(d.actual.hi)), color: "#1fa463", width: 2.4, fmt: (x) => Math.round(x) + "°" },
      { label: "1 day ahead", values: asc.map((d) => (d.lead[1] ? W.tempVal(d.lead[1].hi) : null)), color: "#f08c2e", fmt: (x) => Math.round(x) + "°" },
      { label: "3 days ahead", values: asc.map((d) => (d.lead[3] ? W.tempVal(d.lead[3].hi) : null)), color: "#2f86e8", dash: [5, 4], fmt: (x) => Math.round(x) + "°" },
    ] })));
    body.append(h("section.card.wx-card", h("h2", "Day by day"), h("div.table-wrap", { tabindex: "0", role: "region", "aria-label": "Forecast check table (scrolls sideways)" }, h("table.hours",
      h("thead", h("tr", ["Day", "High", "Forecast 1 day ahead", "Low", "Rain", "Forecast rain", "Source"].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", days.map((d) => { const l = d.lead[1]; return h("tr",
        h("th", { scope: "row" }, d.day === -1 ? "Yesterday" : `${tDay(d.t + 43200, tz)} ${tDate(d.t + 43200, tz)}`),
        h("td", h("strong", f.T(d.actual.hi))), h("td", l ? `${f.T(l.hi)} · ${missWords(l.hi, d.actual.hi, { deg })}` : "–"),
        h("td", f.T(d.actual.lo)), h("td", d.actual.rain != null ? f.P(d.actual.rain) : "–"), h("td", l?.rain != null ? `${f.P(l.rain)} · ${rainWords(l.rain, d.actual.rain, { P: f.P })}` : "–"),
        h("td.small.muted", d.actual.src === "era5" ? "reanalysis" : "model analysis")); }))))));
    body.append(h("p.small.muted", "What happened: ERA5 reanalysis (built from observations, about 5 days behind) where it's ready; for the latest days, the newest model run's first hours, which is a best estimate, not a measurement. Your own thermometer can differ, especially in towns, valleys and near the sea."),
      h("p.small.muted.credit", { html: 'Data: <a href="https://open-meteo.com/en/docs/previous-runs-api" target="_blank" rel="noopener">Open-Meteo previous runs</a> and <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener">historical weather (ERA5)</a>, CC BY 4.0.' }));
  })();
  return page;
}
