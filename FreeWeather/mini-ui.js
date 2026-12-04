// Mini: a widget-sized page for a home-screen shortcut or a small pinned
// window. #/mini shows the current place; #/mini?place=<id> always shows that
// saved place (so each place can have its own shortcut). Big tap targets, no
// app chrome, refreshes itself every 15 minutes while it's visible.
import { h, icon, shareOrCopy } from "../core/core.js";
import { T, codeLabel, tHour, tDay, tTime } from "./wx.js";
import { dayIndex, nextHours, nowcast } from "./model.js";
import { wxIcon, loading, updated } from "./ui.js";
import { skyClass, applyInk } from "./scene.js";
import { hourChanceKind, kindWord } from "./precip.js";
import * as places from "./places.js";

// "Snow from about 15:00" / "Dry for the next 12 hours".
export function nextWet(fc, tz) {
  const nc = nowcast(fc);
  if (nc) return nc;
  const rows = nextHours(fc, 12);
  const wet = rows.find((r) => (r.precipitation_probability ?? 0) >= 50);
  if (wet) return `${kindWord(hourChanceKind(wet))[0].toUpperCase() + kindWord(hourChanceKind(wet)).slice(1)} likely from about ${tTime(wet.t, tz)}.`;
  return rows.every((r) => (r.precipitation_probability ?? 0) < 25) ? "Dry for the next 12 hours." : "A small chance of a shower.";
}

export function miniPage(place, s, { pinned = false } = {}) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const el = h("div.mini." + skyClass(c.weather_code, c.is_day).split(" ").join("."), { role: "region", "aria-label": `Weather in ${place.name}` });
  applyInk(el, c.weather_code, !!c.is_day, { scene: false });
  const link = () => { const u = new URL(location.href.split("#")[0]); return u + "#/mini?place=" + encodeURIComponent(place.id); };
  el.append(
    h("div.mini-top",
      pinned ? h("span.mini-place.ellipsis", place.name) : h("button.mini-place", { type: "button", onclick: () => places.step(1), title: "Next place" }, h("span.ellipsis", place.name), h("span", { html: icon("chevron") })),
      h("a.mini-open", { href: "#/full", title: "Open the full forecast", "aria-label": "Open the full forecast", html: icon("fullscreen") })),
    h("div.mini-now", wxIcon(c.weather_code, !!c.is_day, "lg"), h("div.mini-temp", T(c.temperature_2m)),
      h("div.mini-meta", h("strong", codeLabel(c.weather_code)), h("span", `Feels ${T(c.apparent_temperature)}`), h("span", `H ${T(dl.temperature_2m_max[d0])} · L ${T(dl.temperature_2m_min[d0])}`))),
    h("p.mini-wet", nextWet(fc, tz)),
    h("div.mini-hours", nextHours(fc, 13).filter((_, i) => i % 3 === 0).slice(1, 5).map((r) => h("div", h("span", tHour(r.t, tz)), wxIcon(r.weather_code, !!r.is_day, "sm"), h("strong", T(r.temperature_2m))))),
    h("div.mini-days", [1, 2, 3].map((k) => d0 + k).filter((d) => d < dl.time.length).map((d) => h("div", h("span", tDay(dl.time[d], tz)), wxIcon(dl.weather_code[d], true, "sm"), h("span", `${T(dl.temperature_2m_max[d])} ${T(dl.temperature_2m_min[d])}`)))),
    h("div.mini-foot", updated(s.t, s),
      place.id !== "temp" && !place.temp ? h("button.linkish.mini-pin", { type: "button", onclick: () => shareOrCopy({ title: `FreeWeather mini: ${place.name}`, url: link() }) }, pinned ? "Share this mini page" : "Link for this place") : null));
  return el;
}
