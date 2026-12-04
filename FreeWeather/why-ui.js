// "Why is it so warm / cold today?" card and "on this day" highlights.
// Home shows the card only when the 30-year history is already saved on the
// device (no request) and today is at least 3° off normal; the climate
// screen (#/climate) always shows it.
import { h, icon, formatList } from "../core/core.js";
import { T, P, codeLabel } from "./wx.js";
import { peek, normalsFor } from "./api.js";
import { whyToday, onThisDay } from "./why.js";
import { dayIndex } from "./model.js";
import { wxFmt } from "./ui.js";

// Month and day at the place for a unix time.
export function placeMD(ts, tz) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, month: "numeric", day: "numeric" }).formatToParts(ts * 1000);
  return [+p.find((x) => x.type === "month").value, +p.find((x) => x.type === "day").value];
}

export function whyBlock(place, fc, clim, { compact = false } = {}) {
  const d = dayIndex(fc), [month, day] = placeMD(fc.daily.time[d] + 43200, fc.timezone), f = wxFmt(fc.timezone);
  const w = whyToday(fc, clim, d, { n: normalsFor(clim, month, day), month, day, lat: +place.lat, T: f.T, dT: f.dT });
  if (!w) return null;
  if (compact && !w.big) return null;
  const warm = w.diff > 0;
  return h("section.card.wx-card.why-card" + (warm ? ".warm" : ".cool"),
    h("div.card-h", h("h2", compact ? `Why so ${w.big ? (warm ? "warm" : "cold") : "normal"} today?` : w.title), compact ? h("a.small", { href: "#/climate" }, "History") : null),
    compact ? h("p.why-title", h("strong", w.title)) : null,
    h("p.small", w.text, w.record === "hi" ? " That would beat the record high for the date." : w.record === "lo" ? " That's as cold as the record low for the date." : ""),
    w.reasons.length ? h("ul.why-list", w.reasons.map((r) => h("li", r.text))) : w.big ? h("p.small.muted", "No single obvious cause in the forecast: the air mass over the region is simply unusual for the date.") : null);
}

// Home: from the saved history only.
export async function whyCardFromCache(place, s) {
  const rec = await peek("climate", place);
  if (!rec?.v?.rows) return null;
  return whyBlock(place, s.fc, rec.v, { compact: true });
}

export function onThisDayCard(clim, month, day, dateName) {
  const o = onThisDay(clim, month, day);
  if (!o) return null;
  const items = [
    `Warmest: ${T(o.warmest.v)} in ${o.warmest.y}. Coldest night: ${T(o.coldest.v)} in ${o.coldest.y}.`,
    `It rained or snowed (1 mm or more) on ${o.wetYears} of ${o.years} ${dateName}s since ${o.first}.`,
    o.wettest ? `Wettest: ${P(o.wettest.mm)} in ${o.wettest.y}.` : null,
    o.snowYears.length ? `Snow fell on this date in ${formatList(o.snowYears.slice(-6).map(String))}${o.snowYears.length > 6 ? ` and ${o.snowYears.length - 6} more years` : ""}.` : null,
    o.tenAgo ? `Ten years ago: ${T(o.tenAgo[2])} / ${T(o.tenAgo[3])}, ${codeLabel(o.tenAgo[5]).toLowerCase()}${o.tenAgo[4] >= 0.1 ? `, ${P(o.tenAgo[4])}` : ""}.` : null,
  ].filter(Boolean);
  return h("section.card.wx-card.otd", h("h2", h("span", { html: icon("history"), style: "display:contents" }), ` On ${dateName} through the years`), h("ul", items.map((x) => h("li", x))));
}
