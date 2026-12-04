// Pollen calendar: the pollens you react to (picked here, saved on this
// device only), the forecast for the next days per pollen where the forecast
// covers (Europe), and a 12-month calendar of when each usually flies at this
// latitude, with this month marked.
import { h, icon } from "../core/core.js";
import { tDay, store, pollenLevel } from "./wx.js";
import { pageHead, placeLine, loading } from "./ui.js";
import { offsetFn } from "./tz.js";
import { seasonCalendar, inSeason, dailyPollen, worstFor, SEASONS, POLLEN_KEYS } from "./pollen.js";

export const allergies = () => store.get("allergies", []);
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(Date.UTC(2001, m, 15)).toLocaleDateString(undefined, { month: "narrow", timeZone: "UTC" }));
const MONTH_LONG = (m) => new Date(Date.UTC(2001, m, 15)).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
const SEASON_WORD = ["", "low", "moderate", "peak"];
const SEASON_BG = ["transparent", "#cfe8a9", "#f3c94b", "#ef7f3a"];

export function pollenPage(place, s) {
  if (!s) return loading();
  const lat = s.fc.latitude, tz = s.fc.timezone, mine = allergies();
  const nowMonth = +new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, month: "numeric" }).format(new Date()) - 1;
  const cal = seasonCalendar(lat);
  const page = h("div.page.wx-pollen", pageHead("Pollen calendar"), placeLine(place));
  // Your allergies.
  const chips = h("div.chips", { role: "group", "aria-label": "Pollens you react to" }, POLLEN_KEYS.map((k) => {
    const on = mine.includes(k);
    return h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), onclick: () => { const a = allergies(); store.set("allergies", a.includes(k) ? a.filter((x) => x !== k) : [...a, k]); location.hash = "#/pollen?v=" + Date.now().toString(36); } }, SEASONS[k].name);
  }));
  page.append(h("section.card.stack", h("h2", "I react to"), chips, h("p.small.muted", mine.length ? "Your picks are highlighted below and used for the summary. Saved on this device only." : "Pick the pollens that bother you (or leave empty for all).")));
  // Forecast.
  const hourly = s.aq?.hourly;
  const days = hourly ? dailyPollen(hourly, offsetFn(s.aq)).slice(0, 5) : [];
  const hasData = days.some((d) => Object.values(d.values).some((v) => v != null));
  const keysShown = (mine.length ? mine : POLLEN_KEYS);
  if (hasData) {
    const today = worstFor(days[0].values, mine, pollenLevel);
    page.append(h("section.card.wx-card",
      h("h2", "Next days"),
      today && today.level >= 1 ? h("p", "Today: ", h("strong", `${pollenLevel(today.key, today.value).label.toLowerCase()} ${SEASONS[today.key].name.toLowerCase()} pollen`), today.level >= 3 ? ". Keep windows shut, change clothes after being out, take medicine early." : ".")
        : today ? h("p", `Today: hardly any ${mine.length ? "pollen from your picks" : "pollen"}.`) : null,
      h("div.table-wrap", { tabindex: "0", role: "region", "aria-label": "Pollen forecast table" }, h("table.pollen-grid",
        h("thead", h("tr", h("th", { scope: "col" }, "Pollen"), days.map((d, i) => h("th", { scope: "col" }, i ? tDay(d.day + 43200, tz) : "Today")))),
        h("tbody", keysShown.map((k) => h("tr" + (mine.includes(k) ? ".mine" : ""), h("th", { scope: "row" }, SEASONS[k].name),
          days.map((d) => { const l = pollenLevel(k, d.values[k]); return h("td", h("span.plv-cell", { style: { background: l.color } }, l.label)); }))))))));
  } else {
    page.append(h("div.card", h("p", cal.tropics ? "There's no pollen forecast here, and the tropics don't have these seasons: grass and some trees can flower all year." : "There's no pollen forecast for this place (forecasts cover Europe only). The calendar below shows when each pollen usually flies at this latitude.")));
  }
  // Calendar.
  const soon = inSeason(cal, nowMonth).filter((k) => !mine.length || mine.includes(k));
  page.append(h("section.card.wx-card",
    h("h2", "Typical season"),
    h("p.small", soon.length ? `Usually in season in ${MONTH_LONG(nowMonth)}: ${soon.map((k) => SEASONS[k].name).join(", ")}.` : `Usually a quiet month for ${mine.length ? "your" : "these"} pollens.`),
    h("div.table-wrap", { tabindex: "0", role: "region", "aria-label": "Typical pollen season by month" }, h("table.pollen-cal",
      h("thead", h("tr", h("th", { scope: "col" }, ""), MONTHS.map((m, i) => h("th", { scope: "col", class: i === nowMonth ? "now" : "", title: MONTH_LONG(i) }, m)))),
      h("tbody", cal.rows.map((r) => h("tr" + (mine.includes(r.key) ? ".mine" : ""), h("th", { scope: "row" }, r.name, h("span.small.muted", " " + r.group)),
        r.months.map((v, i) => h("td", { class: i === nowMonth ? "now" : "", title: `${MONTH_LONG(i)}: ${SEASON_WORD[v] || "none"}`, "aria-label": `${MONTH_LONG(i)}: ${SEASON_WORD[v] || "none"}` }, h("i", { style: { background: SEASON_BG[v] } })))))))),
    h("div.light-legend.small", [1, 2, 3].map((v) => h("span", h("i", { style: { background: SEASON_BG[v] } }), SEASON_WORD[v]))),
    h("p.small.muted", `Typical temperate ${cal.south ? "southern" : "northern"}-hemisphere seasons; a warm spring brings them forward, a cold one holds them back. ${cal.tropics ? "Treat this as a rough guide only in the tropics." : ""}`)));
  page.append(h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/air" }, h("span", { html: icon("globe"), style: "display:contents" }), "Air quality"), h("a.btn.ghost.sm", { href: "#/health" }, h("span", { html: icon("heart"), style: "display:contents" }), "Breathing index")));
  return page;
}
