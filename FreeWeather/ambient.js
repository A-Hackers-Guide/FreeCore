// Ambient "lock screen" for TVs, tablets on a stand and always-on displays:
// a huge clock and temperature over a slowly drifting generated background
// (no photos: soft light blobs coloured by the weather and time of day), with
// burn-in protection. Plus "Glance": a board of widget-style cards.
import { h, icon, keepAwake, device } from "../core/core.js";
import { T, codeLabel, codeKind, tClock, tWeekdayDate, tHour, tDay, tTime, P } from "./wx.js";
import { dayIndex, nextHours, nowcast, summary } from "./model.js";
import { wxIcon, loading } from "./ui.js";
import { umbrellaAdvice, wearAdvice, sunscreenAdvice } from "./insights.js";
import { moon } from "./wx.js";
import * as places from "./places.js";
import { sunFor } from "./tz.js";

const PAL = {
  clear: [[255, 190, 90], [80, 160, 255], [255, 120, 160]], mostly: [[255, 200, 120], [90, 150, 230], [160, 200, 255]],
  partly: [[140, 180, 230], [255, 210, 150], [90, 130, 200]], cloudy: [[120, 135, 160], [170, 180, 200], [90, 100, 130]],
  fog: [[160, 170, 180], [200, 205, 210], [120, 130, 145]], drizzle: [[70, 110, 160], [110, 140, 180], [60, 80, 120]],
  rain: [[50, 90, 150], [90, 120, 170], [40, 60, 100]], showers: [[60, 110, 170], [255, 200, 130], [50, 80, 130]],
  heavyrain: [[40, 70, 120], [70, 90, 140], [30, 40, 80]], sleet: [[120, 150, 190], [180, 200, 230], [90, 110, 150]],
  snow: [[200, 220, 245], [150, 180, 220], [230, 235, 250]], thunder: [[90, 70, 140], [255, 200, 80], [40, 40, 80]],
};
function background(canvas, kind, night) {
  const g = canvas.getContext("2d");
  const pal = (PAL[kind] || PAL.cloudy).map((c) => (night ? c.map((v) => Math.round(v * 0.45)) : c));
  const blobs = Array.from({ length: 6 }, (_, i) => ({ c: pal[i % pal.length], x: Math.random(), y: Math.random(), r: 0.35 + Math.random() * 0.35, vx: (Math.random() - 0.5) * 0.00012, vy: (Math.random() - 0.5) * 0.00012 }));
  const still = device.lowEnd || document.documentElement.hasAttribute("data-reducemotion");
  let raf = 0, last = 0;
  const draw = (ts) => {
    if (!canvas.isConnected) { cancelAnimationFrame(raf); return; }
    raf = requestAnimationFrame(draw);
    if (ts - last < 66) return; // ~15 fps is plenty and kind to batteries
    last = ts;
    const w = (canvas.width = canvas.clientWidth / 3 | 0) || 1, hh = (canvas.height = canvas.clientHeight / 3 | 0) || 1;
    g.fillStyle = night ? "#05070d" : "#1b2433"; g.fillRect(0, 0, w, hh);
    g.globalCompositeOperation = "lighter";
    for (const b of blobs) {
      if (!still) { b.x += b.vx * 66; b.y += b.vy * 66; if (b.x < -0.2 || b.x > 1.2) b.vx *= -1; if (b.y < -0.2 || b.y > 1.2) b.vy *= -1; }
      const R = b.r * Math.max(w, hh), rg = g.createRadialGradient(b.x * w, b.y * hh, 0, b.x * w, b.y * hh, R);
      rg.addColorStop(0, `rgba(${b.c},${night ? 0.55 : 0.6})`); rg.addColorStop(1, `rgba(${b.c},0)`);
      g.fillStyle = rg; g.fillRect(0, 0, w, hh);
    }
    g.globalCompositeOperation = "source-over";
    if (still) cancelAnimationFrame(raf);
  };
  raf = requestAnimationFrame(draw);
}

export function ambientPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const cv = h("canvas.amb-bg", { "aria-hidden": "true" });
  const clk = h("div.amb-clock"), date = h("div.amb-date");
  const nc = nowcast(fc);
  const inner = h("div.amb-in",
    clk, date,
    h("div.amb-now", wxIcon(c.weather_code, !!c.is_day, "lg"), h("span.amb-temp", T(c.temperature_2m)),
      h("div.amb-meta", h("strong", codeLabel(c.weather_code)), h("span", `H ${T(dl.temperature_2m_max[d0])} · L ${T(dl.temperature_2m_min[d0])}`), h("span", place.name))),
    h("p.amb-line", nc || summary(fc).split(". ")[0] + "."));
  const el = h("div.ambient", { tabindex: "0", role: "region", "aria-label": `Ambient clock. ${place.name}, ${T(c.temperature_2m)}, ${codeLabel(c.weather_code)}. Press Enter or tap to leave.`, onclick: () => history.length > 1 ? history.back() : (location.hash = "#/"),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); } } }, cv, inner, h("span.amb-hint.small", "Tap or press Enter to exit"));
  background(cv, codeKind(c.weather_code), !c.is_day);
  let n = 0;
  const tick = () => {
    if (!el.isConnected) { clearInterval(t); keepAwake(false, "weather-ambient"); return; }
    clk.textContent = tClock(tz); date.textContent = tWeekdayDate(tz);
    // Burn-in protection: drift the content a little every minute.
    if (n++ % 6 === 0) inner.style.transform = `translate(${Math.round(Math.sin(n / 7) * 24)}px, ${Math.round(Math.cos(n / 5) * 18)}px)`;
  };
  const t = setInterval(tick, 10000);
  requestAnimationFrame(() => { tick(); el.focus(); });
  keepAwake(true, "weather-ambient");
  return el;
}

/* ---------------------------------------------------------------- glance */
const card = (cls, href, ...kids) => h("a.card.gl." + cls, { href }, ...kids);
export function glancePage(place, s) {
  if (!s) return loading();
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const umb = umbrellaAdvice(fc), wear = wearAdvice(fc), sun = sunscreenAdvice(fc), m = moon();
  const nc = nowcast(fc);
  const all = places.all().slice(0, 6);
  const el = h("div.page.glance",
    h("div.page-head", h("h1", "Glance"), h("a.btn.ghost.sm", { href: "#/ambient" }, h("span", { html: icon("sleep"), style: "display:contents" }), "Ambient clock")),
    h("div.gl-grid",
      card("gl-now", "#/", h("div.row.spread", h("strong.ellipsis", place.name), wxIcon(c.weather_code, !!c.is_day)), h("div.gl-big", T(c.temperature_2m)), h("div.small", codeLabel(c.weather_code)), h("div.small.muted", `H ${T(dl.temperature_2m_max[d0])} L ${T(dl.temperature_2m_min[d0])}`)),
      card("gl-rain", "#/radar", h("strong", "Rain"), h("div.gl-mid", umb ? umb.word : "–"), h("div.small.muted", nc || (umb ? umb.text : ""))),
      card("gl-hours", "#/charts?range=24h", h("strong", "Next hours"), h("div.gl-hrs", nextHours(fc, 9).filter((_, i) => i % 2 === 0).map((r, i) => h("div", h("span.small.muted", i ? tHour(r.t, tz) : "Now"), wxIcon(r.weather_code, !!r.is_day, "sm"), h("strong.small", T(r.temperature_2m)))))),
      card("gl-week", "#/full", h("strong", "Week"), h("div.gl-hrs", [1, 2, 3, 4, 5].map((k) => d0 + k).filter((d) => d < dl.time.length).map((d) => h("div", h("span.small.muted", tDay(dl.time[d], tz)), wxIcon(dl.weather_code[d], true, "sm"), h("strong.small", T(dl.temperature_2m_max[d])))))),
      wear ? card("gl-wear", "#/full", h("strong", "Wear"), h("div.small", wear.text)) : null,
      card("gl-sun", "#/astro", h("strong", "Sun & moon"), h("div.small", (() => { const su = sunFor(dl, d0); return su.kind === "normal" ? `Sunrise ${tTime(su.rise, tz)} · Sunset ${tTime(su.set, tz)}` : su.kind === "night" ? "Polar night" : su.kind === "day" ? "Midnight sun" : ""; })()), h("div.small.muted", `${m.name}, ${Math.round(m.illum * 100)}% lit`), sun ? h("div.small.muted", "Sunscreen: " + sun.word) : null),
      all.length > 1 ? card("gl-places", "#/places", h("strong", "Places"), h("div.gl-pl", all.map((p) => h("span.small", p.name)))) : null),
    h("p.small.muted", "A widget-style board. Install FreeWeather and open Glance for a home-screen feel; on a TV or tablet stand, try the ambient clock."));
  return el;
}
export { P };
