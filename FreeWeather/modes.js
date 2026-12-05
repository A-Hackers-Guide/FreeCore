// Screens for other devices: a 10-foot ambient TV dashboard with a clock,
// a watch face (current temperature only), big readable car mode and a
// widget-like compact view for small installed windows.
import { h, icon, keepAwake } from "../core/core.js";
import { T, codeLabel, tHour, tDay, tClock, tWeekdayDate, W as Wd, units, store } from "./wx.js";
import { dayIndex, nextHours, nowcast, summary } from "./model.js";
import { makeScene, skyClass, applyInk } from "./scene.js";
import { wxIcon, loading, go, rangeBar, updated } from "./ui.js";
import { dayRange } from "./model.js";
import * as places from "./places.js";
import { dayKind, kindLabel } from "./precip.js";
import { makeCycler } from "./tvcycle.js";
import { sendWeather, sendLabel } from "./home.js";
import { cleanIf } from "../core/clean.js";

function clockTicker(el, tz, withDate) {
  const tick = () => {
    if (!el.isConnected) { clearInterval(t); return; }
    el.querySelector(".clk").textContent = tClock(tz);
    if (withDate) el.querySelector(".clk-d").textContent = tWeekdayDate(tz);
  };
  const t = setInterval(tick, 10000);
  requestAnimationFrame(tick);
}
// Releases the wake lock when the view leaves the page.
function awakeWhileShown(el, owner) {
  keepAwake(true, owner);
  const mo = new MutationObserver(() => { if (!el.isConnected) { keepAwake(false, owner); mo.disconnect(); } });
  mo.observe(document.body, { childList: true, subtree: true });
}

/* ------------------------------------------------------------------- TV */
export function tvPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const el = h("div.tv." + skyClass(c.weather_code, c.is_day).split(" ").join("."));
  applyInk(el, c.weather_code, !!c.is_day, { ink: "light" }); // white text, scrim for AA contrast
  const scene = makeScene(c.weather_code, !!c.is_day);
  const al = (s.alerts || []).slice(0, 2);
  const { min, max } = dayRange(fc, 7);
  el.append(scene.el, h("div.tv-in",
    h("div.tv-top", h("div", h("div.clk"), h("div.clk-d")), h("div.tv-place", place.name, h("span", places.label(place)))),
    h("div.tv-main",
      h("div.tv-now", wxIcon(c.weather_code, !!c.is_day, "xl"), h("div", h("div.tv-temp", T(c.temperature_2m)), h("div.tv-cond", codeLabel(c.weather_code)),
        h("div.tv-sub", `Feels like ${T(c.apparent_temperature)} · H ${T(dl.temperature_2m_max[d0])} L ${T(dl.temperature_2m_min[d0])} · Wind ${Wd(c.wind_speed_10m)}`))),
      h("p.tv-sum", summary(fc)),
      al.length ? h("div.tv-alerts", { role: "status" }, al.map((a) => h("a.tv-alert." + a.level, { href: "#/alerts" }, h("span", { html: icon("warning"), style: "display:contents" }), h("strong", cleanIf(a.title)), " ", h("span", cleanIf(a.text))))) : null),
    h("div.tv-hours", nextHours(fc, 12).filter((_, i) => i % 2 === 0).map((r, i) => h("div", h("span", i ? tHour(r.t, tz) : "Now"), wxIcon(r.weather_code, !!r.is_day), h("strong", T(r.temperature_2m)), h("span.p", (r.precipitation_probability ?? 0) >= 20 ? r.precipitation_probability + "%" : "")))),
    h("div.tv-days", Array.from({ length: 7 }, (_, k) => d0 + k).filter((d) => d < dl.time.length).map((d, k) => h("a.tv-day", { href: "#/day/" + k, tabindex: "0" },
      h("span", k ? tDay(dl.time[d], tz) : "Today"), wxIcon(dl.weather_code[d], true), h("span.lo", T(dl.temperature_2m_min[d])), rangeBar(dl.temperature_2m_min[d], dl.temperature_2m_max[d], min, max), h("span.hi", T(dl.temperature_2m_max[d]))))),
    h("div.tv-actions", h("a.btn", { href: "#/full" }, "Full forecast"), h("a.btn", { href: "#/places" }, "Places"), h("a.btn", { href: "#/radar" }, "Radar"), h("a.btn", { href: "#/maps" }, "Wind map"), h("a.btn", { href: "#/ambient" }, "Ambient clock"), h("button.btn", { type: "button", onclick: () => places.step(1) }, "Next place"),
      // FreeMessenger card for this place ("Send to chat" when FreeMessenger is choosing).
      h("button.btn.wx-send", { type: "button", onclick: () => sendWeather(place, s) }, sendLabel("")),
      places.all().length > 1 ? toggleBtn("tvCycle", false, "Cycle places", () => tvCycle(el)) : null,
      toggleBtn("tvDim", true, "Dim at night", () => tvDim(el, tz))),
    h("p.tv-upd", updated(s.t, s))));
  clockTicker(el, tz, true);
  awakeWhileShown(el, "weather-tv");
  tvCare(el, tz);
  return el;
}

/* ----------------------------------------- TV care: cycle, dim, burn-in */
// A remote-friendly on/off button for a TV preference (aria-pressed).
function toggleBtn(key, def, label, after) {
  const b = h("button.btn.tv-toggle", { type: "button", "aria-pressed": String(store.get(key, def)), onclick: () => { const v = !store.get(key, def); store.set(key, v); b.setAttribute("aria-pressed", String(v)); b.textContent = `${label}: ${v ? "on" : "off"}`; after(); } }, `${label}: ${store.get(key, def) ? "on" : "off"}`);
  return b;
}
// Next saved place every minute (if on and there's more than one). One
// deadline per place survives redraws (tvcycle.js); hidden at the deadline →
// moves on when the screen is visible again.
let tvEl = null;
const cycler = makeCycler({
  visible: () => document.visibilityState === "visible",
  onVisible: (f) => document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") f(); }),
  step: () => { if (tvEl?.isConnected) places.step(1); },
});
export function tvCycle(el) {
  tvEl = el;
  cycler.sync(store.get("tvCycle", false) && places.all().length >= 2, places.current()?.id);
}
// Dim between 23:00 and 06:00 at the place (easier on the eyes and the panel).
export const nightHour = (hr) => hr >= 23 || hr < 6;
function tvDim(el, tz) {
  const hr = +new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, hour: "numeric", hourCycle: "h23" }).format(new Date());
  el.classList.toggle("tv-dim", store.get("tvDim", true) && nightHour(hr));
}
// Burn-in protection: nudge everything a few pixels every 2 minutes.
function tvCare(el, tz) {
  tvCycle(el); tvDim(el, tz);
  const inner = el.querySelector(".tv-in");
  const t = setInterval(() => {
    if (!el.isConnected) { clearInterval(t); if (tvEl === el) { tvEl = null; cycler.stop(); } return; }
    tvDim(el, tz);
    if (inner) inner.style.transform = `translate(${Math.round(Math.random() * 12 - 6)}px, ${Math.round(Math.random() * 12 - 6)}px)`;
  }, 120e3);
}

/* ---------------------------------------------------------------- watch */
export function watchPage(place, s) {
  if (!s) return loading();
  const c = s.fc.current, d0 = dayIndex(s.fc), dl = s.fc.daily;
  return h("button.watch", { type: "button", onclick: () => places.step(1), title: "Next place" },
    wxIcon(c.weather_code, !!c.is_day), h("div.w-temp", T(c.temperature_2m)), h("div.w-hl", `${T(dl.temperature_2m_max[d0])} / ${T(dl.temperature_2m_min[d0])}`), h("div.w-place", place.name));
}

/* ------------------------------------------------------------------ car */
export function carPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const nc = nowcast(fc);
  const el = h("div.car",
    h("div.car-top", h("a.car-exit", { href: "#/" }, h("span", { html: icon("back"), style: "display:contents" }), "Exit"), h("div.clk.car-clock"), h("button.car-exit", { type: "button", onclick: () => places.step(1) }, "Next place")),
    h("div.car-main", wxIcon(c.weather_code, !!c.is_day, "xl"), h("div", h("div.car-temp", T(c.temperature_2m)), h("div.car-cond", codeLabel(c.weather_code)), h("div.car-place", place.name))),
    h("div.car-facts",
      h("div", h("span", kindLabel(dayKind(dl, d0))), h("strong", (dl.precipitation_probability_max[d0] ?? 0) + "%")),
      h("div", h("span", "Wind"), h("strong", Wd(c.wind_speed_10m))),
      h("div", h("span", "High / low"), h("strong", `${T(dl.temperature_2m_max[d0])} / ${T(dl.temperature_2m_min[d0])}`)),
      h("div", h("span", "Visibility"), h("strong", c.visibility >= 10000 ? "Good" : c.visibility >= 1000 ? Math.round(c.visibility / 100) / 10 + (units().dist === "mi" ? "" : " km") : "Fog"))),
    nc ? h("div.car-nc", nc) : null);
  if (units().dist === "mi") { const v = el.querySelectorAll(".car-facts strong")[3]; if (c.visibility < 10000 && c.visibility >= 1000) v.textContent = (c.visibility / 1609.344).toFixed(1) + " mi"; }
  clockTicker(el, tz, false);
  awakeWhileShown(el, "weather-car");
  return el;
}

/* -------------------------------------------------------------- compact */
export function compactPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const el = h("div.compact." + skyClass(c.weather_code, c.is_day).split(" ").join("."));
  applyInk(el, c.weather_code, !!c.is_day, { scene: false });
  el.append(h("button.cp-head", { type: "button", onclick: () => places.step(1), title: "Next place" }, h("span.ellipsis", place.name), h("span", { html: icon("chevron") })),
    h("div.cp-now", wxIcon(c.weather_code, !!c.is_day, "lg"), h("div.cp-temp", T(c.temperature_2m)), h("div.cp-meta", h("strong", codeLabel(c.weather_code)), h("span", `H ${T(dl.temperature_2m_max[d0])} L ${T(dl.temperature_2m_min[d0])}`))),
    h("div.cp-hours", nextHours(fc, 6).map((r, i) => h("div", h("span", i ? tHour(r.t, tz) : "Now"), wxIcon(r.weather_code, !!r.is_day, "sm"), h("strong", T(r.temperature_2m))))),
    h("div.cp-days", [1, 2, 3].map((k) => d0 + k).filter((d) => d < dl.time.length).map((d) => h("div", h("span", tDay(dl.time[d], tz)), wxIcon(dl.weather_code[d], true, "sm"), h("span", `${T(dl.temperature_2m_max[d])} ${T(dl.temperature_2m_min[d])}`)))),
    h("a.cp-open.small", { href: "#/full" }, "Open full forecast"));
  return el;
}
