// Solar & energy screen: expected output of your solar panels for 16 days
// (irradiance on the panel's own tilt and direction from Open-Meteo, with a
// temperature loss), the sunniest hours to run the dishwasher or charge the
// car, and heating / cooling degree days for the week with an optional cost
// estimate. Your system details are saved on this device only
// (localStorage freeweather.solar).
import { h, clear, dialog } from "../core/core.js";
import * as W from "./wx.js";
import { T, tTime, tDay, store } from "./wx.js";
import { solarPlane, peek, normalsFor } from "./api.js";
import { chart } from "./charts.js";
import { tile, empty, loading, pageHead, placeLine, seg } from "./ui.js";
import { offsetFn, localStampAt } from "./tz.js";
import { toOmAzimuth, defaultFacing, defaultTilt, pvPower, pvDaily, sunnyWindows, typicalYield, degreeDays, energyCost } from "./energy.js";

const FACINGS = [["90", "E"], ["135", "SE"], ["180", "S"], ["225", "SW"], ["270", "W"], ["315", "NW"], ["0", "N"], ["45", "NE"]];
function prefs(lat) {
  const p = store.get("solar", null) || {};
  return { kWp: p.kWp ?? 4, tilt: p.tilt ?? defaultTilt(lat), facing: p.facing ?? defaultFacing(lat), loss: p.loss ?? 14, price: p.price ?? null, perHdd: p.perHdd ?? null, perCdd: p.perCdd ?? null, set: !!store.get("solar", null) };
}
const num = (v, d = 1) => (v == null || !isFinite(v) ? "–" : (+v).toLocaleString(undefined, { maximumFractionDigits: d }));
const money = (v) => (v == null ? null : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

async function setupDialog(lat) {
  const p = prefs(lat);
  const f = (label, key, attrs, hint) => h("label.field", h("span", label), h("input.input", { name: key, type: "number", inputmode: "decimal", value: p[key] ?? "", ...attrs }), hint ? h("span.small.muted", hint) : null);
  let facing = String(p.facing);
  const form = h("form.stack", { onsubmit: (e) => e.preventDefault() },
    f("System size (kWp)", "kWp", { min: "0.1", max: "1000", step: "0.1" }, "On the inverter or installer's paperwork, e.g. 4.2"),
    f("Panel tilt (°)", "tilt", { min: "0", max: "90", step: "1" }, "0 = flat, 90 = on a wall. Typical roofs are 30–45°."),
    h("div.field", h("span", "Panels face"), seg(FACINGS, facing, (v) => { facing = v; })),
    f("Other losses (%)", "loss", { min: "0", max: "50", step: "1" }, "Inverter, wiring, dirt, shade. 14% is a common default."),
    f("Electricity price per kWh (optional)", "price", { min: "0", step: "0.01" }, "To show what the sunshine saves you, in your currency."),
    f("Heating cost per degree day (optional)", "perHdd", { min: "0", step: "0.01" }, "Last heating bill ÷ that period's heating degree days (base 15.5 °C)."),
    f("Cooling cost per degree day (optional)", "perCdd", { min: "0", step: "0.01" }, "Last cooling bill ÷ that period's cooling degree days (base 18 °C)."));
  const ok = await dialog({ title: "Your solar panels", body: form, actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (!ok) return false;
  const v = (k) => { const x = form.elements[k].value.trim(); return x === "" ? null : +x; };
  const clampN = (x, a, b, d) => (x == null || !isFinite(x) ? d : Math.max(a, Math.min(b, x)));
  store.set("solar", { kWp: clampN(v("kWp"), 0.1, 1000, 4), tilt: clampN(v("tilt"), 0, 90, defaultTilt(lat)), facing: +facing, loss: clampN(v("loss"), 0, 50, 14),
    price: v("price") != null && v("price") >= 0 ? v("price") : null, perHdd: v("perHdd") > 0 ? v("perHdd") : null, perCdd: v("perCdd") > 0 ? v("perCdd") : null });
  return true;
}

export async function energyPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, lat = fc.latitude;
  const page = h("div.page.wx-r4", pageHead("Solar & energy", h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await setupDialog(lat)) location.hash = "#/energy?v=" + Date.now().toString(36); } }, "Set up panels")), placeLine(place));
  const p = prefs(lat);
  const solarBox = h("div.stack", loading("Working out the sunshine on your panels…"));
  page.append(solarBox);
  // Heating & cooling (from the main forecast: no extra request).
  page.append(heatingCard(place, s, p));
  try {
    const r = (await solarPlane(place, p.tilt, toOmAzimuth(p.facing))).v;
    const hy = r.hourly, off = offsetFn(r); // DST-aware local days (tz.js)
    const power = hy.time.map((t, k) => pvPower(hy.global_tilted_irradiance[k], hy.temperature_2m[k], p.kWp, p.loss));
    const days = pvDaily(hy.time, hy.global_tilted_irradiance, hy.temperature_2m, p.kWp, p.loss, off);
    const now = Date.now() / 1000, d0 = Math.max(0, days.findLastIndex((d) => d.day <= now)); // days can be 23 or 25 h long
    const today = days[d0], tomorrow = days[d0 + 1];
    const clearDay = Math.max(...days.map((d) => d.kwh));
    const typical = typicalYield(lat) * p.kWp / 365;
    const i0 = Math.max(0, hy.time.findIndex((t) => t > now) - 1);
    const windows = sunnyWindows(hy.time.slice(i0, i0 + 72), power.slice(i0, i0 + 72), 0.6, 2, off);
    const week = days.slice(d0, d0 + 7).reduce((a, d) => a + d.kwh, 0);
    clear(solarBox).append(
      !p.set ? h("p.card.small", h("strong", "Using a typical 4 kWp roof facing the equator. "), h("button.btn.sm.primary", { type: "button", onclick: async () => { if (await setupDialog(lat)) location.hash = "#/energy?v=" + Date.now().toString(36); } }, "Enter your panels")) : null,
      h("div.tiles",
        tile("Today", "sun", h("p.big", num(today?.kwh), h("span.small", " kWh")), h("p.small.muted", today?.peakT ? `Peak ${num(today.peak)} kW around ${tTime(today.peakT, tz)}` : "No sun expected"), p.price != null && today ? h("p.small", `Worth about ${money(today.kwh * p.price)}`) : null),
        tile("Tomorrow", "sun", h("p.big", num(tomorrow?.kwh), h("span.small", " kWh")), h("p.small.muted", tomorrow ? (tomorrow.kwh >= typical * 1.2 ? "Better than a typical day" : tomorrow.kwh <= typical * 0.5 ? "A dull day" : "About typical") : "")),
        tile("Next 7 days", "equalizer", h("p.big", num(week, 0), h("span.small", " kWh")), h("p.small.muted", `A typical day here makes about ${num(typical)} kWh for this system.`), p.price != null ? h("p.small", `Worth about ${money(week * p.price)}`) : null),
        tile("Your system", "tune", h("p.big.small-big", `${num(p.kWp)} kWp`), h("p.small.muted", `Tilt ${p.tilt}°, facing ${FACINGS.find(([v]) => +v === p.facing)?.[1] || p.facing + "°"}, ${p.loss}% losses`))),
      h("section.card.wx-card", h("h2", "Best times to use power"),
        windows.length ? h("div.chips", windows.slice(0, 6).map((w) => h("span.chip", `${tDay(w.from, tz)} ${tTime(w.from, tz)}–${tTime(w.to, tz)} · up to ${num(w.kw)} kW`))) : h("p.muted", "Not much sun in the next three days."),
        h("p.small.muted", "When your panels should make at least 60% of the day's peak: run the washing machine, dishwasher or charge the car then.")),
      h("section.card.wx-card", h("h2", "Output, next 3 days"), chart({ times: hy.time.slice(i0, i0 + 72), tz, height: 190, series: [
        { label: "Solar output", values: power.slice(i0, i0 + 72), color: "#f2a900", type: "area", min: 0, fmt: (x) => x.toFixed(2) + " kW" },
        { label: "Sunshine on panels", values: hy.global_tilted_irradiance.slice(i0, i0 + 72), color: "#f08c2e", axis: "right", dash: [4, 3], min: 0, fmt: (x) => Math.round(x) + " W/m²" },
      ] })),
      h("section.card.wx-card", h("h2", "16 days"), chart({ times: days.slice(d0).map((d) => d.day), tz, step: "day", now: 0, height: 170, series: [
        { label: "Energy", values: days.slice(d0).map((d) => d.kwh), color: "#f2a900", type: "bar", min: 0, fmt: (x) => x.toFixed(1) + " kWh" },
      ] }), h("p.small.muted", `Best day: ${num(clearDay)} kWh. Estimates from forecast irradiance on a ${p.tilt}° plane with a cell-temperature loss; shading, snow on the panels and inverter limits aren't known here.`)),
      h("p.small.muted.credit", { html: 'Irradiance: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> global tilted irradiance (CC BY 4.0).' }));
  } catch {
    clear(solarBox).append(empty("wifiOff", "Solar forecast isn't available", "It needs a connection; it's saved for an hour afterwards."));
  }
  return page;
}

function heatingCard(place, s, p) {
  const fc = s.fc, dl = fc.daily, tz = fc.timezone, now = Date.now() / 1000;
  const d0 = Math.max(0, dl.time.findIndex((t) => t + 86400 > now));
  const idx = Array.from({ length: 7 }, (_, k) => d0 + k).filter((k) => k < dl.time.length);
  const means = idx.map((k) => (dl.temperature_2m_max[k] != null && dl.temperature_2m_min[k] != null ? (dl.temperature_2m_max[k] + dl.temperature_2m_min[k]) / 2 : null));
  const dd = degreeDays(means);
  const card = h("section.card.wx-card", h("h2", "Heating & cooling this week"));
  const normalLine = h("p.small.muted");
  // Normal degree days for these dates, only if the 30-year history is already saved.
  peek("climate", place).then((c) => {
    if (!c?.v?.rows) { normalLine.textContent = "Open Records & climate once to compare with a normal week."; return; }
    const ofs = offsetFn(fc);
    const nm = idx.map((k) => { const [, mo, da] = localStampAt(dl.time[k] + 43200, ofs, false).split("-").map(Number); const n = normalsFor(c.v, mo, da); return n ? (n.hi + n.lo) / 2 : null; });
    const nd = degreeDays(nm);
    const cmp = (a, b, word) => (b < 1 ? "" : Math.abs(a - b) / b < 0.1 ? `about normal ${word}` : a > b ? `${Math.round((a / b - 1) * 100)}% more ${word} than normal` : `${Math.round((1 - a / b) * 100)}% less ${word} than normal`);
    normalLine.textContent = [cmp(dd.hdd, nd.hdd, "heating"), cmp(dd.cdd, nd.cdd, "cooling")].filter(Boolean).join(" · ").replace(/^./, (x) => x.toUpperCase()) || "A mild week either way.";
  }).catch(() => {});
  const hc = energyCost(dd.hdd, p.perHdd), cc = energyCost(dd.cdd, p.perCdd);
  card.append(h("div.tiles",
    tile("Heating degree days", "fire", h("p.big", num(dd.hdd, 0)), h("p.small.muted", hc != null ? `About ${money(hc)} to heat this week` : "Base 15.5 °C. Add your cost per degree day in Set up panels for a cost.")),
    tile("Cooling degree days", "sun", h("p.big", num(dd.cdd, 0)), h("p.small.muted", cc != null ? `About ${money(cc)} to cool this week` : "Base 18 °C."))),
    h("div.wx-dd", idx.map((k, n) => h("div.wx-ddd", h("span.small.muted", n === 0 ? "Today" : tDay(dl.time[k] + 43200, tz)), h("strong", T(means[n])),
      h("span.small", dd.days[n].hdd >= 0.5 ? `${num(dd.days[n].hdd, 0)} HDD` : dd.days[n].cdd >= 0.5 ? `${num(dd.days[n].cdd, 0)} CDD` : "–")))),
    normalLine,
    h("p.small.muted", "Degree days measure how far the day's average temperature is below (heating) or above (cooling) a comfortable base; energy use for heating and cooling scales roughly with them."));
  return card;
}
