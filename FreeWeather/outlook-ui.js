// Season ahead (#/outlook): the next weeks and months compared with usual,
// from Open-Meteo's seasonal API (one small request, cached a day).
import { h, clear } from "../core/core.js";
import { units } from "./wx.js";
import { pageHead, placeLine, empty, loading, staleNote } from "./ui.js";
import { seasonal } from "./api.js";
import { outlookRows, outlookSummary } from "./outlook.js";

const dT = (k) => { const v = units().temp === "f" ? k * 1.8 : k; return (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v).toFixed(1) + "°"; };
const monthName = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
const weekName = (iso) => "Week of " + new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const pct = (x) => (x == null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.round(Math.abs(x) * 100) + "%");
const tone = (a) => (a >= 0.5 ? ".warm" : a <= -0.5 ? ".cool" : "");

function table(rows, label) {
  return h("div.table-wrap", { tabindex: "0", role: "region", "aria-label": label }, h("table.hours.outlook",
    h("thead", h("tr", ["", "Temperature", "vs usual", "Rain & snow", "vs usual"].map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", rows.map((r) => h("tr",
      h("th", { scope: "row" }, r.name),
      h("td", r.temp), h("td" + tone(r.tAnom), dT(r.tAnom)),
      h("td", r.rain || "–"), h("td", pct(r.rainShare)))))));
}

export function outlookPage(place) {
  const page = h("div.page.wx-outlook", pageHead("Season ahead"), placeLine(place),
    h("p.small.muted", "Will the coming weeks and months be warmer, colder, wetter or drier than usual? Long-range outlooks can't tell you about a given day, only the leaning of a whole week or month."));
  const body = h("div", loading("Getting the long-range outlook…"));
  page.append(body);
  (async () => {
    let rec;
    try { rec = await seasonal(place); }
    catch (e) {
      clear(body).append(empty("wifiOff", "The outlook isn't available", navigator.onLine === false ? "You're offline. It loads the first time you open it online and is saved for a day." : "The outlook service didn't answer. Try again later."));
      return;
    }
    const j = rec.v, months = outlookRows(j.monthly).map((r) => ({ ...r, name: monthName(r.start) })), weeks = outlookRows(j.weekly).map((r) => ({ ...r, name: weekName(r.start) }));
    clear(body);
    if (!months.length && !weeks.length) { body.append(empty("info", "No outlook for this spot", "The seasonal model has no data here.")); return; }
    body.append(staleNote(rec) || "",
      months.length ? h("section.card.wx-card.outlook-hero", h("h2", "Next three months"), h("p", outlookSummary(months, { monthName, dT }))) : null,
      weeks.length ? h("section.card.wx-card", h("h2", "Week by week"), table(weeks, "Weekly outlook table (scrolls sideways)")) : null,
      months.length ? h("section.card.wx-card", h("h2", "Month by month"), table(months, "Monthly outlook table (scrolls sideways)")) : null,
      h("p.small.muted", "\"Usual\" is the model's own long-term average for the time of year. Differences under half a degree, or under 10% of the usual rain, are within the noise."),
      h("p.small.muted.credit", { html: 'Outlook: <a href="https://open-meteo.com/en/docs/seasonal-forecast-api" target="_blank" rel="noopener">Open-Meteo seasonal forecast</a> (ECMWF ensembles), CC BY 4.0.' }));
  })();
  return page;
}
