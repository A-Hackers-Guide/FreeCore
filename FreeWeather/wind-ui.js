// Wind for riding & sailing: headwind / crosswind on your route direction,
// "start into the wind" advice for out-and-back rides, the calmest hour to
// ride, and small-boat wind warnings (small craft advisory, gale, storm) for
// the next two days. Also the surf card for the Marine screen: a quality
// score from swell size, period and direction against the way your beach
// faces, and offshore / onshore wind. Route and beach directions are saved
// on this device only (localStorage freeweather.rideHeading,
// freeweather.beaches).
import { h, clear } from "../core/core.js";
import * as W from "./wx.js";
import { T, tTime, tDay, dirName, store, WAVE } from "./wx.js";
import { hourIndex } from "./model.js";
import { chart } from "./charts.js";
import { tile, loading, pageHead, placeLine, seg, windArrow } from "./ui.js";
import { routeWind, rideWord, outAndBack, boatWarning, surfScore, bestSessions, WIND_LABEL } from "./surf.js";

const DIRS8 = [["0", "N"], ["45", "NE"], ["90", "E"], ["135", "SE"], ["180", "S"], ["225", "SW"], ["270", "W"], ["315", "NW"]];
const BOAT_COLORS = ["#1fa463", "#7cc443", "#e6b800", "#ff8a00", "#e5383b"];
const kt = (kmh) => (kmh == null ? "–" : Math.round(kmh / 1.852) + " kt");

export function windPage(place, s) {
  if (!s) return loading();
  const page = h("div.page.wx-r4", pageHead("Wind: ride & sail"), placeLine(place));
  const body = h("div.stack");
  page.append(body);
  const draw = () => {
    const fc = s.fc, hr = fc.hourly, tz = fc.timezone, i = hourIndex(fc), c = fc.current;
    const heading = store.get("rideHeading", 0);
    const now = routeWind(c.wind_direction_10m, c.wind_speed_10m, heading);
    const oab = outAndBack(c.wind_direction_10m, c.wind_speed_10m, heading);
    const n = Math.min(48, hr.time.length - i);
    const idx = Array.from({ length: n }, (_, k) => i + k);
    const comp = idx.map((k) => routeWind(hr.wind_direction_10m[k], hr.wind_speed_10m[k], heading));
    // Calmest daylight hour for riding today: least headwind + crosswind, low rain chance.
    const today = idx.slice(0, 18).filter((k) => hr.is_day[k] && (hr.precipitation_probability[k] ?? 0) < 40);
    const cost = (k) => { const r = routeWind(hr.wind_direction_10m[k], hr.wind_speed_10m[k], heading); return Math.max(0, r.head) + r.cross * 0.4 + (hr.wind_gusts_10m[k] ?? 0) * 0.1; };
    const calm = today.length ? today.reduce((b, k) => (cost(k) < cost(b) ? k : b), today[0]) : null;
    const bw = boatWarning(c.wind_speed_10m, c.wind_gusts_10m);
    clear(body).append(
      h("section.card.stack", h("strong", "Which way are you riding?"), seg(DIRS8, String(heading), (v) => { store.set("rideHeading", +v); draw(); }),
        h("p.small.muted", "The direction you set off in. Wind is from the forecast at 10 m; it's usually lighter at handlebar height and in town.")),
      h("div.tiles",
        tile("On your route now", "navigation", h("p.big.small-big", rideWord(now?.head, now?.cross)),
          h("p.small.muted", now ? `${now.head >= 0 ? "Headwind" : "Tailwind"} ${W.W(Math.abs(now.head))}, crosswind ${W.W(now.cross)} · wind from the ${dirName(c.wind_direction_10m)}, gusts ${W.W(c.wind_gusts_10m)}` : "")),
        tile("Out and back", "route", h("p.big.small-big", oab ? (oab.reverse ? `Go ${DIRS8.find(([v]) => +v === (heading + 180) % 360)?.[1]} first` : oab.out.head > 3 ? "Into the wind first" : "Either way") : "–"),
          h("p.small.muted", oab ? (oab.reverse ? "The wind would push you out and fight you home; start the other way so it helps when you're tired." : oab.out.head > 3 ? "Good: the hard part is now, and the wind helps on the way home." : "The wind is light or across the route.") : "")),
        tile("Calmest hour today", "timer", h("p.big", calm != null ? tTime(hr.time[calm], tz) : "–"), h("p.small.muted", calm != null ? `${W.W(hr.wind_speed_10m[calm])} from the ${dirName(hr.wind_direction_10m[calm])}, ${hr.precipitation_probability[calm] ?? 0}% rain chance` : "No dry daylight hours left today.")),
        tile("Small boats", "warning", h("p.big.small-big", h("span.wx-dot", { style: { background: BOAT_COLORS[bw.level] } }), bw.word), h("p.small.muted", `${kt(c.wind_speed_10m)}, gusts ${kt(c.wind_gusts_10m)}. ${bw.advice}`))),
      h("section.card.wx-card", h("h2", "Headwind on your route, next 48 hours"), chart({ times: idx.map((k) => hr.time[k]), tz, height: 190, series: [
        { label: "Headwind (+) / tailwind (−)", values: comp.map((r) => (r ? W.windVal(r.head) : null)), color: "#e5484d", type: "area", fmt: (x) => Math.round(x) + " " + W.windUnit() },
        { label: "Crosswind", values: comp.map((r) => (r ? W.windVal(r.cross) : null)), color: "#8e9cab", dash: [4, 3], fmt: (x) => Math.round(x) + " " + W.windUnit() },
        { label: "Gusts", values: idx.map((k) => W.windVal(hr.wind_gusts_10m[k] ?? 0)), color: "#2f86e8", fmt: (x) => Math.round(x) + " " + W.windUnit() },
      ] })),
      boatTable(fc, i, tz));
  };
  draw();
  return page;
}

function boatTable(fc, i, tz) {
  const hr = fc.hourly, cols = [];
  for (let k = i; k < Math.min(hr.time.length, i + 48); k += 3) cols.push(k);
  return h("section.card.wx-card", h("h2", "Boating & paddling, next 48 hours"),
    h("div.table-wrap", h("table.hours.boat-table",
      h("thead", h("tr", h("th", ""), cols.map((k, n) => h("th", n === 0 || tDay(hr.time[k], tz) !== tDay(hr.time[cols[n - 1]], tz) ? [tDay(hr.time[k], tz), h("br")] : [" ", h("br")], tTime(hr.time[k], tz))))),
      h("tbody",
        h("tr", h("th", "Wind"), cols.map((k) => h("td", windArrow(hr.wind_direction_10m[k]), " ", kt(hr.wind_speed_10m[k])))),
        h("tr", h("th", "Gusts"), cols.map((k) => h("td", kt(hr.wind_gusts_10m[k])))),
        h("tr", h("th", "Warning"), cols.map((k) => { const b = boatWarning(hr.wind_speed_10m[k], hr.wind_gusts_10m[k]); return h("td.boat-w", { style: { background: BOAT_COLORS[b.level] + "33" }, title: b.advice || b.word }, h("span.wx-dot", { style: { background: BOAT_COLORS[b.level] } }), b.level ? b.word.replace("Small craft advisory", "Small craft") : "OK"); })))),
    ),
    h("p.small.muted", "Small craft advisory ≈ 22–33 knots sustained (US NWS convention); gale 34+; storm 48+. Gusts count too. Wind at sea and on lakes is often stronger than over land. Not for navigation: check your marine forecast."));
}

/* ---------------------------------------------------------------- surf */
const pkey = (p) => `${(+p.lat).toFixed(3)},${(+p.lon).toFixed(3)}`;
export function surfCard(place, s, m) {
  const card = h("section.card.wx-card.surf");
  const draw = () => {
    const facing = store.get("beaches", {})[pkey(place)] ?? null;
    const fc = s?.fc, mh = m.hourly, tz = m.timezone;
    const windAt = new Map();
    if (fc) fc.hourly.time.forEach((t, k) => windAt.set(t, [fc.hourly.wind_direction_10m[k], fc.hourly.wind_speed_10m[k], fc.hourly.is_day[k]]));
    const now = Date.now() / 1000, i0 = Math.max(0, mh.time.findIndex((t) => t > now) - 1);
    const hours = [];
    for (let k = i0; k < Math.min(mh.time.length, i0 + 72); k++) {
      const [wd, ws, day] = windAt.get(mh.time[k]) || [null, null, 1];
      const sc = surfScore({ height: mh.swell_wave_height?.[k] ?? mh.wave_height?.[k], period: mh.swell_wave_period?.[k] ?? mh.wave_period?.[k], swellDir: mh.swell_wave_direction?.[k] ?? mh.wave_direction?.[k], windFrom: wd, windKmh: ws, facing });
      hours.push({ t: mh.time[k], score: sc?.score ?? null, day: !!day, sc });
    }
    const cur = hours[0]?.sc;
    const sessions = bestSessions(hours, 45).slice(0, 4);
    clear(card).append(h("h2", "Surf"),
      h("div.stack.tight", h("span.small", h("strong", "Your beach faces"), facing == null ? h("span.muted", " (not set: the score can't judge offshore wind or swell direction)") : ""),
        seg(DIRS8, facing == null ? "" : String(facing), (v) => { const all = store.get("beaches", {}); all[pkey(place)] = +v; store.set("beaches", all); draw(); })),
      cur ? h("div.tiles",
        tile("Surf now", "star", h("p.big", cur.word, h("span.small", ` ${cur.score}`)), h("div.scale.score", h("b", { style: { left: cur.score + "%" } })),
          h("p.small.muted", `${WAVE(mh.swell_wave_height?.[i0] ?? mh.wave_height?.[i0])} at ${Math.round(mh.swell_wave_period?.[i0] ?? mh.wave_period?.[i0] ?? 0)} s from the ${dirName(mh.swell_wave_direction?.[i0] ?? mh.wave_direction?.[i0])}`)),
        tile("Wind", "navigation", h("p.big.small-big", WIND_LABEL[cur.windKind] || (fc ? W.W(fc.current.wind_speed_10m) : "–")), h("p.small.muted", fc ? `${W.W(fc.current.wind_speed_10m)} from the ${dirName(fc.current.wind_direction_10m)}` : "")),
        tile("Best sessions", "timer", sessions.length ? h("div.stack.tight", sessions.map((x) => h("span.small", h("strong", `${tDay(x.from, tz)} ${tTime(x.from, tz)}–${tTime(x.to, tz)}`), ` · ${x.best}`))) : h("p.small.muted", "Nothing good in daylight in the next 3 days."))) : null,
      h("div", chart({ times: hours.map((x) => x.t), tz, height: 150, series: [{ label: "Surf score", values: hours.map((x) => x.score), color: "#29a19c", type: "area", min: 0, max: 100, fmt: (x) => Math.round(x) + "/100" }] })),
      h("p.small.muted", "Score from swell height and period, how directly the swell hits your beach and whether the wind is offshore (clean) or onshore (choppy). Reefs, sandbanks and tides matter too; a rough guide only."));
  };
  draw();
  return card;
}
