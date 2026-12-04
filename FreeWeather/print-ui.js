// Printable weekly forecast: one clean page (7 or 14 days) with the outlook
// in words, a day-by-day table and sun times. The print stylesheet hides the
// app chrome; nothing leaves the device (the browser's own print dialog,
// which can also save a PDF).
import { h, icon } from "../core/core.js";
import { T, P, S, W, codeLabel, tDay, tDate, tTime, tDayLong, uvInfo, dirName, iconSVG } from "./wx.js";
import { dayIndex } from "./model.js";
import { loading, wxFmt } from "./ui.js";
import { weekAhead } from "./story.js";
import { sunFor } from "./tz.js";
import { dayKind, kindLabel } from "./precip.js";
import * as places from "./places.js";

export function printPage(place, s, query = {}) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, dl = fc.daily, d0 = dayIndex(fc);
  const n = Math.min(query.days === "14" ? 14 : 7, dl.time.length - d0);
  const idx = Array.from({ length: n }, (_, k) => d0 + k);
  let outlook = "";
  try { outlook = weekAhead(fc, wxFmt(tz)).text; } catch {}
  const printed = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date());
  const table = h("table.print-table",
    h("caption.sr-only", `${n}-day forecast for ${place.name}`),
    h("thead", h("tr", ["Day", "", "Weather", "High", "Low", "Feels", "Precipitation", "Wind", "UV", "Sun"].map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", idx.map((d) => {
      const su = sunFor(dl, d), kind = dayKind(dl, d), pp = dl.precipitation_probability_max[d] ?? 0;
      const amount = kind === "snow" && dl.snowfall_sum?.[d] ? S(dl.snowfall_sum[d]) : dl.precipitation_sum[d] ? P(dl.precipitation_sum[d]) : "";
      return h("tr",
        h("th", { scope: "row" }, h("strong", d === d0 ? "Today" : tDay(dl.time[d], tz)), h("br"), h("span.small", tDate(dl.time[d], tz))),
        h("td.print-ic", { html: iconSVG(dl.weather_code[d], true) }),
        h("td", codeLabel(dl.weather_code[d])),
        h("td", h("strong", T(dl.temperature_2m_max[d]))),
        h("td", T(dl.temperature_2m_min[d])),
        h("td", `${T(dl.apparent_temperature_max[d])} / ${T(dl.apparent_temperature_min[d])}`),
        h("td", pp >= 10 || amount ? `${kindLabel(kind)} ${pp}%${amount ? ", " + amount : ""}` : "Dry"),
        h("td", `${W(dl.wind_speed_10m_max[d])} ${dirName(dl.wind_direction_10m_dominant[d])}, gusts ${W(dl.wind_gusts_10m_max[d])}`),
        h("td", `${Math.round(dl.uv_index_max[d] ?? 0)} ${uvInfo(dl.uv_index_max[d]).label.toLowerCase()}`),
        h("td", su.kind === "normal" ? `${tTime(su.rise, tz)} – ${tTime(su.set, tz)}` : su.kind === "day" ? "Up all day" : su.kind === "night" ? "Polar night" : "–"));
    })));
  const page = h("div.page.wx-print",
    h("div.print-tools.no-print",
      h("div.print-title", h("a.icon-btn", { href: "#/", title: "Back", "aria-label": "Back", html: icon("back") }), h("h1", "Printable forecast")),
      h("div.chips.seg", [["7", "7 days"], ["14", "14 days"]].map(([v, l]) => h("a.chip" + ((query.days === "14" ? "14" : "7") === v ? ".on" : ""), { href: "#/print?days=" + v, "aria-current": (query.days === "14" ? "14" : "7") === v ? "page" : null }, l))),
      h("button.btn.primary", { type: "button", onclick: () => window.print() }, h("span", { html: icon("file"), style: "display:contents" }), "Print")),
    h("header.print-head",
      h("h2", `${place.name}${places.label(place) ? ", " + places.label(place) : ""}`),
      h("p.small", `${tDayLong(dl.time[d0], tz)} – ${tDayLong(dl.time[d0 + n - 1], tz)} · ${(+place.lat).toFixed(2)}°, ${(+place.lon).toFixed(2)}° · Printed ${printed}`)),
    outlook ? h("p.print-outlook", outlook) : null,
    table,
    h("p.small.muted.print-foot", "FreeWeather · Weather data by Open-Meteo.com (CC BY 4.0). Forecasts change; check again before you rely on one."));
  return page;
}
