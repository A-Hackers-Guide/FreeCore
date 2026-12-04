// Photo light: a week of golden and blue hours as day-long timelines (night,
// twilights, blue hour, golden hour, daylight), each window rated from the
// forecast cloud, rain and visibility, and the next good one picked out.
import { h, icon } from "../core/core.js";
import { tTime, tDay, tDayLong } from "./wx.js";
import { dayIndex } from "./model.js";
import { pageHead, placeLine, loading, tile } from "./ui.js";
import { PHASES, timeline, photoWindows, photoScore, photoWord } from "./light.js";

const phase = (id) => PHASES.find((p) => p.id === id);
const scoreColor = (s) => (s == null ? "var(--muted)" : s >= 75 ? "#1fa463" : s >= 55 ? "#7cc443" : s >= 35 ? "#e6b800" : "#f08c2e");

export function lightPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, dl = fc.daily, d0 = dayIndex(fc), lat = fc.latitude, lon = fc.longitude, now = Date.now() / 1000;
  const rows = fc.hourly.time.map((t, i) => ({ t, cloud_cover: fc.hourly.cloud_cover[i], precipitation: fc.hourly.precipitation[i], precipitation_probability: fc.hourly.precipitation_probability[i], visibility: fc.hourly.visibility?.[i] }));
  const days = [];
  for (let k = 0; k < 7 && d0 + k < dl.time.length; k++) {
    const from = dl.time[d0 + k], to = dl.time[d0 + k + 1] || from + 86400;
    const segs = timeline(from, to, lat, lon);
    const wins = photoWindows(segs, lat, lon).map((w) => ({ ...w, score: w.to > now ? photoScore(w, rows) : null }));
    days.push({ k, from, to, segs, wins });
  }
  const upcoming = days.flatMap((d) => d.wins).filter((w) => w.to > now && w.score != null);
  const next = upcoming[0] || null;
  const best = upcoming.filter((w) => w.kind === "golden").sort((a, b) => b.score - a.score)[0] || null;
  const page = h("div.page.wx-light", pageHead("Photo light"), placeLine(place),
    h("p.small.muted", "Golden hour (sun from 4° below to 6° above the horizon) gives warm, soft light; blue hour (4° to 6° below) the deep blue sky after sunset and before sunrise. Some cloud catches the colour; a grey lid of cloud kills it."));
  page.append(h("div.tiles",
    tile("Next", "photo", next ? h("p.big.small-big", `${next.kind === "golden" ? "Golden" : "Blue"} hour`) : h("p.big", "–"),
      next ? h("p.small", `${tDay(next.from, tz)} ${tTime(next.from, tz)}–${tTime(next.to, tz)} · ${next.part}`) : h("p.small.muted", "No golden or blue hour in the next week (polar day or night)."),
      next ? h("p.small", { style: { color: scoreColor(next.score) } }, `${photoWord(next.score)} light expected (${next.score})`) : null),
    tile("Best golden hour this week", "star", best ? h("p.big.small-big", tDay(best.from, tz) + " " + best.part) : h("p.big", "–"),
      best ? h("p.small", `${tTime(best.from, tz)}–${tTime(best.to, tz)} · ${photoWord(best.score)} (${best.score})`) : h("p.small.muted", "Nothing rated yet."))));
  const legend = h("div.light-legend.small", PHASES.map((p) => h("span", h("i", { style: { background: p.color } }), p.label)));
  const list = h("div.light-days", days.map((d) => {
    const span = d.to - d.from;
    const bar = h("div.light-bar", { role: "img", "aria-label": `${d.k ? tDayLong(d.from, tz) : "Today"}: ` + d.wins.map((w) => `${w.part} ${w.kind} hour ${tTime(w.from, tz)} to ${tTime(w.to, tz)}`).join(", ") },
      d.segs.map((sg) => h("i", { style: { left: ((sg.from - d.from) / span) * 100 + "%", width: ((sg.to - sg.from) / span) * 100 + "%", background: phase(sg.phase).color }, title: `${phase(sg.phase).label} ${tTime(sg.from, tz)}–${tTime(sg.to, tz)}` })),
      now >= d.from && now < d.to ? h("b.light-now", { style: { left: ((now - d.from) / span) * 100 + "%" }, title: "Now" }) : null);
    return h("section.card.light-day",
      h("div.light-h", h("strong", d.k ? tDayLong(d.from, tz) : "Today")),
      bar,
      h("div.light-x.small.muted", { "aria-hidden": "true" }, ["00", "06", "12", "18", "24"].map((x) => h("span", x))),
      d.wins.length ? h("ul.light-wins", d.wins.map((w) => h("li",
        h("i.light-dot", { style: { background: phase(w.kind).color }, "aria-hidden": "true" }),
        h("span", `${w.part[0].toUpperCase() + w.part.slice(1)} ${w.kind} hour `, h("strong", `${tTime(w.from, tz)}–${tTime(w.to, tz)}`)),
        w.score != null ? h("span.small", { style: { color: scoreColor(w.score) } }, ` · ${photoWord(w.score)}`) : h("span.small.muted", w.to <= now ? " · past" : "")))) : h("p.small.muted", "No golden or blue hour today."));
  }));
  page.append(legend, list,
    h("p.small.muted", "Times are worked out on your device from the sun's position; ratings use the forecast cloud cover, rain chance and visibility for those hours. Low cloud at the horizon can still block the sun."),
    h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/activities" }, h("span", { html: icon("walk"), style: "display:contents" }), "Best time to…"), h("a.btn.ghost.sm", { href: "#/astro" }, h("span", { html: icon("moon"), style: "display:contents" }), "Night sky")));
  return page;
}
