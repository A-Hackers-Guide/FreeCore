// Alerts-lite: warnings computed on the device from forecast thresholds (heat,
// cold, frost, storms, gusts, heavy rain/snow, fog, UV, poor air), merged with
// official NWS alerts for US places. Optional browser notifications while the
// app is open (each alert is notified once).
import { h, icon, toast, notify, closeTopDialog } from "../core/core.js";
import { T, W, P, S, D, tDay, tTime, store, usAqi, isStorm } from "./wx.js";
import { dayIndex, hourIndex, nextHours } from "./model.js";
import { dedupeAlerts } from "./dedupe.js";
import { explainerFor } from "./severe.js";
import { cleanIf } from "../core/clean.js";

const LEVEL = { advisory: 1, warning: 2, severe: 3 };

export function computeAlerts(fc, aq) {
  const out = [], tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  let day = null; // set while walking the days: lets dedupe.js merge a multi-day spell into one card
  const add = (id, level, title, text, start, ic = "warning") => out.push({ id, level, title, text, start, icon: ic, day });
  for (let d = d0; d < Math.min(dl.time.length, d0 + 3); d++) {
    day = d === d0 ? "today" : d === d0 + 1 ? "tomorrow" : tDay(dl.time[d], tz);
    const amax = dl.apparent_temperature_max[d], tmin = dl.temperature_2m_min[d], amin = dl.apparent_temperature_min[d];
    if (amax >= 40) add(`heat3:${d}`, "severe", "Extreme heat", `Feels like ${T(amax)} ${day}. Avoid the sun, drink water, check on older neighbours.`, dl.time[d], "sun");
    else if (amax >= 35) add(`heat2:${d}`, "warning", "Heat warning", `Feels like up to ${T(amax)} ${day}. Limit strenuous activity at midday.`, dl.time[d], "sun");
    else if (amax >= 32) add(`heat1:${d}`, "advisory", "Hot", `Feels like up to ${T(amax)} ${day}. Stay hydrated.`, dl.time[d], "sun");
    if (amin <= -25) add(`cold2:${d}`, "severe", "Dangerous cold", `Wind chill down to ${T(amin)} ${day}. Frostbite can happen in minutes.`, dl.time[d], "cloud");
    else if (amin <= -15) add(`cold1:${d}`, "warning", "Extreme cold", `Feels like ${T(amin)} ${day}. Dress in layers and cover skin.`, dl.time[d], "cloud");
    else if (tmin <= 0 && tmin > -15 && d <= d0 + 1) add(`frost:${d}`, "advisory", "Frost", `Low of ${T(tmin)} ${day}. Protect plants, watch for icy roads.`, dl.time[d], "cloud");
    const g = dl.wind_gusts_10m_max[d];
    if (g >= 90) add(`gust2:${d}`, "severe", "Damaging winds", `Gusts up to ${W(g)} ${day}. Secure loose objects; avoid travel if you can.`, dl.time[d], "navigation");
    else if (g >= 62) add(`gust1:${d}`, "warning", "Strong winds", `Gusts up to ${W(g)} ${day}.`, dl.time[d], "navigation");
    const rain = dl.precipitation_sum[d], snow = dl.snowfall_sum[d];
    if (snow >= 15) add(`snow2:${d}`, "warning", "Heavy snow", `${S(snow)} of snow expected ${day}. Travel may be difficult.`, dl.time[d], "cloud");
    else if (snow >= 5) add(`snow1:${d}`, "advisory", "Snow", `${S(snow)} of snow expected ${day}.`, dl.time[d], "cloud");
    if (rain - (snow || 0) / 1.4 >= 50) add(`rain2:${d}`, "warning", "Heavy rain", `${P(rain)} of rain ${day}. Flooding is possible in low-lying areas.`, dl.time[d], "cloud");
    else if (rain - (snow || 0) / 1.4 >= 25) add(`rain1:${d}`, "advisory", "Heavy rain", `${P(rain)} of rain expected ${day}.`, dl.time[d], "cloud");
    if (dl.uv_index_max[d] >= 8 && d <= d0 + 1) add(`uv:${d}`, dl.uv_index_max[d] >= 11 ? "warning" : "advisory", "High UV", `UV index up to ${Math.round(dl.uv_index_max[d])} ${day}. Sunscreen, hat, shade at midday.`, dl.time[d], "sun");
  }
  day = null;
  // Next 48 h hourly signals.
  const next = nextHours(fc, 48);
  const storm = next.find((r) => isStorm(r.weather_code));
  if (storm) add(`storm:${storm.t}`, storm.weather_code >= 96 ? "warning" : "advisory", storm.weather_code >= 96 ? "Thunderstorms with hail" : "Thunderstorms", `Expected from around ${tDay(storm.t, tz)} ${tTime(storm.t, tz)}. Head indoors when you hear thunder.`, storm.t, "warning");
  const burst = next.find((r) => r.precipitation >= 10);
  if (burst) add(`burst:${burst.t}`, "warning", "Downpour", `${P(burst.precipitation)} in an hour around ${tDay(burst.t, tz)} ${tTime(burst.t, tz)}. Watch for flash flooding.`, burst.t, "cloud");
  const fog = next.slice(0, 18).find((r) => r.visibility != null && r.visibility < 500);
  if (fog) add(`fog:${fog.t}`, "advisory", "Dense fog", `Visibility down to ${D(fog.visibility)} around ${tTime(fog.t, tz)}. Drive slowly with low beams.`, fog.t, "cloud");
  const ice = next.slice(0, 24).find((r) => [56, 57, 66, 67].includes(r.weather_code));
  if (ice) add(`ice:${ice.t}`, "warning", "Freezing rain", `Icy surfaces likely around ${tDay(ice.t, tz)} ${tTime(ice.t, tz)}.`, ice.t, "warning");
  if (aq && aq.current && aq.current.us_aqi > 100) {
    const a = usAqi(aq.current.us_aqi);
    add(`aqi:${a.level}`, aq.current.us_aqi > 150 ? "warning" : "advisory", "Air quality: " + a.label.toLowerCase(), `US AQI ${aq.current.us_aqi}. ${a.advice}`, Date.now() / 1000, "warning");
  }
  return dedupeAlerts(out);
}

export function mergeAlerts(computed, official) {
  // An official alert of the same kind beats ours; one card per hazard.
  return dedupeAlerts([...(official || []), ...computed]);
}

export const levelWord = (l) => (l === "severe" ? "Severe" : l === "warning" ? "Warning" : "Advisory");
export function alertBanner(a, { onOpen } = {}) {
  // The level is written out (and has its own icon shape), not only coloured.
  return h("button.wx-alert." + a.level, { type: "button", onclick: onOpen },
    h("span.ai", { html: icon(a.mine ? "flag" : a.level === "advisory" ? (a.icon || "info") : "warning") }),
    h("span.meta", h("strong", h("span.lvl-tag." + a.level, a.mine ? "My alert" : levelWord(a.level)), " ", cleanIf(a.title), a.official ? h("span.badge", "Official") : null), h("span.small", cleanIf(a.text))),
    h("span", { html: icon("chevron"), class: "chev" }));
}

export function alertDetail(a, tz) {
  return h("div.stack",
    h("p", h("span.badge." + a.level, a.level === "severe" ? "Severe" : a.level === "warning" ? "Warning" : "Advisory"), " ", a.official ? `Issued by ${a.source}` : "Computed by FreeWeather from the forecast"),
    a.area ? h("p.small.muted", cleanIf(a.area)) : null,
    h("p", cleanIf(a.text)),
    a.detail ? h("p.prewrap", cleanIf(a.detail)) : null,
    a.end ? h("p.small.muted", `Until ${tDay(a.end, tz)} ${tTime(a.end, tz)}`) : null,
    !a.official ? h("p.small.muted", "These are automatic hints from forecast thresholds, not official warnings. Always follow your national weather service.") : null,
    (() => { const e = explainerFor(a); return e ? h("a.btn.ghost.sm.explain-link", { href: "#/explain/" + e.id, onclick: () => closeTopDialog() }, h("span", { html: icon("info"), style: "display:contents" }), `${e.title}: what it means and what to do`) : null; })());
}

/* -------------------------------------------------------- notifications */
export const notifyOn = () => store.get("notify", false) && "Notification" in window && Notification.permission === "granted";
export async function enableNotify() {
  if (!("Notification" in window)) { toast("This browser can't show notifications."); return false; }
  const p = await Notification.requestPermission();
  store.set("notify", p === "granted");
  if (p !== "granted") toast("Notifications weren't allowed.");
  return p === "granted";
}
// Run fn while holding a lock shared by every FreeWeather tab, so two open
// tabs (or a tab and the installed app) never notify the same thing twice.
// Inside, re-read what was already sent: the other tab may have just done it.
export function withTabLock(name, fn) {
  try { if (navigator.locks?.request) return navigator.locks.request("freeweather:" + name, () => fn()); } catch {}
  return Promise.resolve().then(fn);
}
export function notifyNew(place, alerts) {
  if (!notifyOn()) return;
  return withTabLock("notify", async () => {
    const seen = new Set(store.get("notified", []));
    const fresh = alerts.filter((a) => LEVEL[a.level] >= 2 && !seen.has(place.id + "|" + a.id));
    if (!fresh.length) return;
    for (const a of fresh.slice(0, 3)) seen.add(place.id + "|" + a.id);
    store.set("notified", [...seen].slice(-200)); // claim them before showing anything
    const url = location.href.split("#")[0] + "#/alerts";
    for (const a of fresh.slice(0, 3)) {
      // Through the service worker where there is one (Android needs it).
      try { await notify(cleanIf(`${a.title} · ${place.name}`), { body: cleanIf(a.text), tag: place.id + "|" + a.id, url, fallback: false }); } catch {}
    }
  });
}
export { hourIndex };
