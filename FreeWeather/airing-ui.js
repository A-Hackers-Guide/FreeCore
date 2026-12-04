// Windows & fresh air: hour by hour for the next day, when opening the
// windows cools the house, when to air the rooms, and when to keep them shut
// (rain, heat, muggy air, poor air, high pollen, gales). The indoor
// temperature you aim for is saved on this device only.
import { h, icon } from "../core/core.js";
import { T, tTime, tHour, tDay, store, units, tempUnit, pollenLevel, POLLEN } from "./wx.js";
import { nextHours, dayIndex } from "./model.js";
import { pageHead, placeLine, loading, tile } from "./ui.js";
import { airingPlan, airingLine } from "./airing.js";
import { offsetFn, localHourAt } from "./tz.js";

export const indoorC = () => { const v = store.get("indoor", 21); return isFinite(v) ? v : 21; };
const MODE = { cool: ["Open to cool", "#2f86e8"], air: ["Air the rooms", "#1fa463"], shut: ["Keep shut", "#e5484d"], neutral: ["Either way", "#9aa5b1"] };

// Air quality and the worst pollen level near an hour (from s.aq hourly).
function extraFor(aq) {
  if (!aq?.hourly?.time) return () => ({});
  const t = aq.hourly.time, keys = Object.keys(POLLEN).filter((k) => aq.hourly[k]);
  return (ts) => {
    const i = t.findIndex((x) => x >= ts);
    if (i < 0) return {};
    const pol = keys.length ? Math.max(-1, ...keys.map((k) => pollenLevel(k, aq.hourly[k][i]).level)) : null;
    return { aqi: aq.hourly.us_aqi?.[i] ?? null, pollen: pol != null && pol >= 0 ? pol : null };
  };
}
export function planFor(s, hours = 24) {
  const fc = s.fc, d = dayIndex(fc);
  const ex = extraFor(s.aq), off = offsetFn(fc);
  return airingPlan(nextHours(fc, hours), { indoor: indoorC(), todayMax: fc.daily.temperature_2m_max[d], extra: (t) => ({ ...ex(t), hour: localHourAt(t, off) }) });
}
// One line for the advice card.
export function airingAdvice(s) {
  try { return airingLine(planFor(s), (t) => tTime(t, s.fc.timezone)); } catch { return ""; }
}

export function windowsPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, u = units();
  const plan = planFor(s, 24);
  const toU = (c) => Math.round(u.temp === "f" ? c * 1.8 + 32 : c), fromU = (v) => (u.temp === "f" ? ((v - 32) * 5) / 9 : v);
  const inp = h("input.input.indoor-in", { type: "number", inputmode: "numeric", min: toU(10), max: toU(30), value: String(toU(indoorC())), "aria-label": `Indoor temperature you aim for (${tempUnit(u)})`,
    onchange: () => { const v = fromU(+inp.value); if (isFinite(v)) { store.set("indoor", Math.max(10, Math.min(30, Math.round(v * 2) / 2))); location.hash = "#/windows?v=" + Date.now().toString(36); } } });
  const page = h("div.page.wx-windows", pageHead("Windows & fresh air"), placeLine(place),
    h("section.card.stack", h("p.big.small-big", airingLine(plan, (t) => tTime(t, tz)) || "No strong reason either way."),
      h("label.row.wrap", h("span.grow", "Indoor temperature you aim for"), inp, h("span.small.muted", tempUnit(u)))));
  page.append(h("div.tiles",
    tile("Cool the house", "sleep", plan.cool ? h("p.big.small-big", `${tDay(plan.cool.from, tz)} ${tTime(plan.cool.from, tz)}–${tTime(plan.cool.to, tz)}`) : h("p.big", "–"), h("p.small.muted", plan.cool ? `Outside drops below ${T(indoorC() - 2)}. Open windows on opposite sides for a through-draught; close them and draw blinds when it warms up.` : plan.hotDay ? "It doesn't get cooler outside than inside in the next day." : "Not a hot day: no need to cool the house.")),
    tile("Air the rooms", "home", plan.air ? h("p.big.small-big", `${tDay(plan.air.from, tz)} ${tTime(plan.air.from, tz)}`) : h("p.big", "–"), h("p.small.muted", plan.air ? "Mild, dry air: 10 minutes with windows wide open swaps the air without cooling the walls." : "No mild, dry spell in the next day; in cold weather air in short bursts."))));
  const strip = h("div.air-strip", { role: "list", "aria-label": "Next 24 hours, window advice by hour" }, plan.hours.map((hr, i) => h("div" + (i % 3 ? ".minor" : ""), { role: "listitem", "aria-label": `${tHour(hr.t, tz)}: ${MODE[hr.mode][0]}${hr.why ? ", " + hr.why : ""}` },
    h("span.small", { "aria-hidden": "true" }, tHour(hr.t, tz)), h("i", { style: { background: MODE[hr.mode][1] }, "aria-hidden": "true", title: `${MODE[hr.mode][0]}${hr.why ? " · " + hr.why : ""}` }), h("span.small.muted", { "aria-hidden": "true" }, T(hr.temp)))));
  // "11:00 AM–2:00 PM", "for the next 24 hours", "Fri 9:00 PM–Sat 6:00 AM".
  const range = (r) => (r.to - r.from >= 23 * 3600 ? "Next 24 hours" : tDay(r.from, tz) === tDay(r.to, tz) ? `${tTime(r.from, tz)}–${tTime(r.to, tz)}` : `${tDay(r.from, tz)} ${tTime(r.from, tz)}–${tDay(r.to, tz)} ${tTime(r.to, tz)}`);
  page.append(h("section.card.wx-card", h("h2", "Next 24 hours"), strip,
    h("div.light-legend.small", Object.values(MODE).map(([l, c]) => h("span", h("i", { style: { background: c } }), l))),
    h("ul.air-runs.small", plan.runs.filter((r) => r.mode !== "neutral").slice(0, 6).map((r) => h("li", h("strong", `${range(r)}: `), MODE[r.mode][0].toLowerCase(), r.why ? ` (${r.why})` : "")))));
  page.append(h("p.small.muted", "Worked out on your device from the forecast temperature, dew point, rain and wind, plus air quality and pollen where available."),
    h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/air" }, h("span", { html: icon("globe"), style: "display:contents" }), "Air quality"), h("a.btn.ghost.sm", { href: "#/energy" }, h("span", { html: icon("sun"), style: "display:contents" }), "Heating & cooling")));
  return page;
}
