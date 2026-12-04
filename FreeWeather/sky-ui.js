// "Clear Outside"-style hour-by-hour stargazing table for the Night sky
// screen: low / mid / high cloud, seeing, transparency, darkness and the
// moon for the next three nights, with the best window. One light request
// (cloud layers + jet-stream wind), cached for an hour.
import { h, clear } from "../core/core.js";
import { tTime, tDay, moon, sunAltitude } from "./wx.js";
import { skyLayers } from "./api.js";
import { moonPosition } from "./astro.js";
import { skyHours, bestRun, scoreBand, DARK_LABEL } from "./sky.js";

const BAND = { good: "#1fa463", fair: "#e6b800", poor: "#e5383b" };
const cloudCell = (v) => h("td.sk-c", { style: { background: v == null ? "transparent" : `rgba(128,138,150,${(v / 100) * 0.9})`, color: v != null && v > 55 ? "#fff" : "inherit" } }, v == null ? "–" : Math.round(v));
const stars = (n) => (n == null ? "–" : "★".repeat(n) + "☆".repeat(5 - n));

export function skyTable(place, fc) {
  const box = h("section.card.wx-card.sky-hours", h("h2", "Hour by hour"), h("div.spinner"));
  skyLayers(place).then((r) => {
    const hy = r.v.hourly, tz = r.v.timezone || fc.timezone, lat = fc.latitude, lon = fc.longitude;
    const now = Date.now() / 1000, from = Math.max(0, hy.time.findIndex((t) => t > now) - 1);
    const all = skyHours(hy, from, 72, (t) => sunAltitude((t + 1800) * 1000, lat, lon), (t) => ({ alt: moonPosition((t + 1800) * 1000, lat, lon).alt, illum: moon(t).illum }));
    const rows = all.filter((x) => x.dark !== "day");
    if (!rows.length) { clear(box).append(h("h2", "Hour by hour"), h("p.muted", "No dark hours in the next three days here (midnight sun).")); return; }
    const best = bestRun(rows, 60);
    const head = h("tr", h("th", ""), rows.map((x, k) => { const gap = k > 0 && x.t - rows[k - 1].t > 3600; return h("th" + (gap || k === 0 ? ".mt-day" : ""), gap || k === 0 ? h("span", tDay(x.t, tz), h("br")) : h("span", " ", h("br")), tTime(x.t, tz)); }));
    const row = (label, f, title) => h("tr", h("th", { title: title || "" }, label), rows.map(f));
    const table = h("table.hours.sky-table",
      h("thead", head),
      h("tbody",
        row("Score", (x) => h("td.sk-score", { style: { background: BAND[scoreBand(x.score)] }, title: `${x.score}/100` }, x.score)),
        row("Low cloud", (x) => cloudCell(x.low), "Below about 2 km: blocks the sky"),
        row("Mid cloud", (x) => cloudCell(x.mid), "About 2–6 km"),
        row("High cloud", (x) => cloudCell(x.high), "Thin cirrus above about 6 km: dims faint objects"),
        row("Seeing", (x) => h("td.sk-st", { title: x.see == null ? "" : `${x.see}/5` }, stars(x.see)), "Steadiness of the air (planets, double stars)"),
        row("Transparency", (x) => h("td.sk-st", { title: x.transp == null ? "" : `${x.transp}/5` }, stars(x.transp)), "Clarity: haze and humidity (galaxies, nebulae)"),
        row("Moon", (x) => h("td.small", { title: x.moonAlt > 0 ? `${Math.round(x.moonAlt)}° up, ${Math.round(x.moonIllum * 100)}% lit` : "Below the horizon" }, x.moonAlt > 0 ? Math.round(x.moonIllum * 100) + "%" : "–")),
        row("Darkness", (x) => h("td.sk-d." + x.dark, { title: DARK_LABEL[x.dark] }, x.dark === "dark" ? "●" : x.dark === "astro" ? "◕" : x.dark === "nautical" ? "◑" : "◔"))));
    clear(box).append(h("h2", "Hour by hour"),
      h("p", best ? [h("strong", "Best window: "), `${tDay(best.from, tz)} ${tTime(best.from, tz)}–${tTime(best.to, tz)} (score ${best.avg})`] : h("span.muted", "No clear, dark stretch of two hours or more in the next three nights.")),
      h("div.table-wrap", table),
      h("p.small.muted", "Cloud in % for each layer. Seeing is estimated from jet-stream winds at 250 hPa and surface wind; transparency from humidity and visibility (1–5 stars). Darkness: ● dark, ◕ astronomical, ◑ nautical, ◔ civil twilight. Moon = % lit when it's up."));
  }).catch(() => { clear(box).append(h("h2", "Hour by hour"), h("p.muted", "Cloud layers aren't available offline.")); });
  return box;
}
