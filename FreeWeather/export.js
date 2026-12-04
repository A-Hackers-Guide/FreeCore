// Download the forecast as CSV (hourly for 16 days, or daily) in the user's
// units and the place's local time, for spreadsheets.
import { h, dialog, downloadBlob, toast } from "../core/core.js";
import * as W from "./wx.js";
import { table, localStamp, safeName } from "./csv.js";
import { codeLabel } from "./wx.js";
import { offsetFn, sunFor } from "./tz.js";

export async function exportCSV(place, s) {
  if (!s?.fc) { toast("No forecast loaded yet."); return; }
  const kind = await dialog({ title: "Export forecast as CSV", body: h("div.stack",
    h("p", `Forecast for ${place.name} in your units (${W.tempUnit()}, ${W.precipUnit()}, ${W.windUnit()}), local time at the place.`),
    h("p.small.muted", "Opens in Excel, LibreOffice, Numbers or Google Sheets. Data: Open-Meteo.com (CC BY 4.0).")),
  actions: [{ label: "Cancel", value: false }, { label: "Daily (16 days)", value: "daily" }, { label: "Hourly", value: "hourly", primary: true }] });
  if (!kind) return;
  const fc = s.fc, off = offsetFn(fc), u = W.units();
  const t = (c) => (c == null ? null : W.tempVal(c, u)), w = (k) => (k == null ? null : W.windVal(k, u)), p = (mm) => (mm == null ? null : W.precipVal(mm, u));
  const tu = W.tempUnit(u), wu = W.windUnit(u), pu = W.precipUnit(u);
  let csv;
  if (kind === "hourly") {
    const hr = fc.hourly, X = (k) => (i) => hr[k]?.[i];
    csv = table([
      { h: "Local time", get: (i) => localStamp(hr.time[i], off) },
      { h: `Temperature (${tu})`, get: (i) => t(hr.temperature_2m[i]) },
      { h: `Feels like (${tu})`, get: (i) => t(hr.apparent_temperature[i]) },
      { h: `Dew point (${tu})`, get: (i) => t(hr.dew_point_2m?.[i]) },
      { h: "Humidity (%)", get: X("relative_humidity_2m") },
      { h: "Rain chance (%)", get: X("precipitation_probability") },
      { h: `Precipitation (${pu})`, get: (i) => p(hr.precipitation[i]) },
      { h: `Snowfall (${u.precip === "in" ? "in" : "cm"})`, get: (i) => (hr.snowfall?.[i] == null ? null : u.precip === "in" ? hr.snowfall[i] / 2.54 : hr.snowfall[i]) },
      { h: "Conditions", get: (i) => codeLabel(hr.weather_code[i]) },
      { h: "Cloud cover (%)", get: X("cloud_cover") },
      { h: `Wind (${wu})`, get: (i) => w(hr.wind_speed_10m[i]) },
      { h: `Gusts (${wu})`, get: (i) => w(hr.wind_gusts_10m[i]) },
      { h: "Wind from (°)", get: X("wind_direction_10m") },
      { h: `Pressure (${W.pressUnit(u)})`, get: (i) => W.pressVal(hr.pressure_msl?.[i], u) },
      { h: "UV index", get: X("uv_index") },
      { h: "Visibility (m)", get: X("visibility") },
    ], hr.time.length);
  } else {
    const d = fc.daily, X = (k) => (i) => d[k]?.[i];
    csv = table([
      { h: "Date", get: (i) => localStamp(d.time[i], off, false) },
      { h: "Conditions", get: (i) => codeLabel(d.weather_code[i]) },
      { h: `High (${tu})`, get: (i) => t(d.temperature_2m_max[i]) },
      { h: `Low (${tu})`, get: (i) => t(d.temperature_2m_min[i]) },
      { h: `Feels like high (${tu})`, get: (i) => t(d.apparent_temperature_max[i]) },
      { h: `Feels like low (${tu})`, get: (i) => t(d.apparent_temperature_min[i]) },
      { h: "Rain chance (%)", get: X("precipitation_probability_max") },
      { h: `Precipitation (${pu})`, get: (i) => p(d.precipitation_sum[i]) },
      { h: "Precipitation hours", get: X("precipitation_hours") },
      { h: `Max wind (${wu})`, get: (i) => w(d.wind_speed_10m_max[i]) },
      { h: `Max gusts (${wu})`, get: (i) => w(d.wind_gusts_10m_max[i]) },
      { h: "UV index max", get: X("uv_index_max") },
      { h: "Sunrise", get: (i) => { const su = sunFor(d, i); return su.kind === "normal" ? localStamp(su.rise, off).slice(11) : su.kind === "night" ? "polar night" : su.kind === "day" ? "midnight sun" : ""; } },
      { h: "Sunset", get: (i) => { const su = sunFor(d, i); return su.kind === "normal" ? localStamp(su.set, off).slice(11) : su.kind === "night" ? "polar night" : su.kind === "day" ? "midnight sun" : ""; } },
      { h: "Sunshine (h)", get: (i) => (d.sunshine_duration?.[i] == null ? null : d.sunshine_duration[i] / 3600) },
    ], d.time.length);
  }
  // A BOM so Excel reads the degree signs correctly.
  downloadBlob(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }), `FreeWeather-${safeName(place.name)}-${kind}-${new Date().toISOString().slice(0, 10)}.csv`);
  toast("Forecast exported.");
}
