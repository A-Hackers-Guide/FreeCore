// Route comparison panel for the directions sheet: the alternatives side by
// side (time, distance, arrival, climb, tolls / motorways / ferries /
// tunnels / unpaved roads, CO2) plus the same trip's CO2 by car, transit,
// bike and on foot, with the sources of the factors.
import { h, clear, toast, fmt } from "../core/core.js";
import * as api from "./api.js";
import { cumulative } from "./geo.js";
import { app, ico, distText, durText, etaText, eleText } from "./ui.js";
import { profileLocal } from "./terrain.js";
import { routeFlags, climbOf, compareRows, bestOf, co2ByMode, co2ForLegs, co2Text, CO2_FACTORS, CO2_SOURCES } from "./routeflags.js";

const LETTER = (i) => String.fromCharCode(65 + i);
const lenOf = (coords) => { const c = cumulative(coords); return c[c.length - 1] || 0; };
const DRIVE = /^(car|truck|scooter)$/;

// Elevation profiles are shared with the directions elevation box (D.elev).
async function profileFor(r, elev) {
  if (elev.has(r)) return elev.get(r);
  let prof = null;
  try { prof = await api.elevationProfile(r.coords); } catch (e) { prof = await profileLocal(r.coords).catch(() => null); if (!prof) throw e; }
  elev.set(r, prof);
  return prof;
}

// box: an element to fill; ctx: { routes, its, mode, sel, elev (Map), onSelect(i), isCurrent() }
export function compareBox(ctx) {
  const box = h("div.fm-compare");
  const S = { occupants: Math.max(1, Math.min(9, +app.store.get("occupants", 1) || 1)), elevBusy: false, elevErr: null, surfBusy: false, surfErr: null };
  const render = () => {
    if (!ctx.isCurrent()) return;
    clear(box);
    if (ctx.its && ctx.its.length) return renderTransit();
    const routes = ctx.routes || [];
    if (!routes.length) return;
    const rows = compareRows(routes, { mode: ctx.mode, occupants: S.occupants, elev: (r) => ctx.elev.get(r) || null });
    const best = bestOf(rows);
    const cell = (i, content, isBest) => h("td" + (i === ctx.sel ? ".sel" : "") + (isBest ? ".best" : ""), content);
    const flagCell = (m, has) => m > 0 ? h("span.fm-cmpflag.yes", ico(has), distText(m)) : h("span.fm-cmpflag.no", "None");
    const tr = (label, fn, sub) => h("tr", h("th", { scope: "row" }, label, sub ? h("span.muted.small.block", sub) : null), rows.map((r, i) => fn(r, i)));
    const anyGain = rows.some((r) => r.gain != null);
    const anyUnp = routes.some((r) => r.unpaved != null);
    const table = h("table.fm-cmptable", { "aria-label": "Route comparison" },
      h("thead", h("tr", h("td"), rows.map((r, i) => h("th" + (i === ctx.sel ? ".sel" : ""), { scope: "col" },
        h("button.fm-cmppick", { type: "button", "aria-pressed": String(i === ctx.sel), onclick: () => ctx.onSelect(i), title: r.summary ? "via " + r.summary : "" },
          `Route ${LETTER(i)}`, r.summary ? h("span.small.muted.block.ellipsis", r.summary) : null))))),
      h("tbody",
        tr("Time", (r, i) => cell(i, durText(r.duration), best.duration === i && rows.length > 1)),
        tr("Distance", (r, i) => cell(i, distText(r.distance), best.distance === i && rows.length > 1)),
        tr("Arrive", (r, i) => cell(i, etaText(r.duration))),
        tr("Climb", (r, i) => cell(i, r.gain != null ? "↑ " + eleText(r.gain) : S.elevBusy ? h("span.spinner.sm", { "aria-label": "Loading" }) : "–", anyGain && best.gain === i && rows.length > 1)),
        tr("Tolls", (r, i) => cell(i, flagCell(r.flags.toll, "atm"))),
        tr("Motorway", (r, i) => cell(i, flagCell(r.flags.motorway, "car"))),
        tr("Ferry", (r, i) => cell(i, flagCell(r.flags.ferry, "directions"))),
        tr("Tunnels", (r, i) => cell(i, r.flags.tunnel > 0 ? distText(r.flags.tunnel) : "None")),
        tr("Unpaved", (r, i) => cell(i, routes[i].unpaved != null ? (routes[i].unpaved > 0 ? h("span.fm-cmpflag.yes", ico("terrain"), distText(routes[i].unpaved)) : h("span.fm-cmpflag.no", "None")) : S.surfBusy ? h("span.spinner.sm", { "aria-label": "Checking" }) : "?")),
        tr("CO₂", (r, i) => cell(i, co2Text(r.co2), best.co2 === i && rows.length > 1), DRIVE.test(ctx.mode) && S.occupants > 1 ? `per person (${S.occupants} in the vehicle)` : "per person")));
    const routesFallback = routes.some((r) => r.fallback);
    box.append(
      h("div.fm-cmpwrap", table),
      h("div.row.wrap.fm-cmpbar",
        !anyGain ? h("button.btn.ghost.sm", { type: "button", disabled: S.elevBusy, onclick: loadElev }, ico("terrain"), S.elevBusy ? "Loading heights…" : "Compare climb") : null,
        !anyUnp && !routesFallback ? h("button.btn.ghost.sm", { type: "button", disabled: S.surfBusy, onclick: checkSurfaces }, ico("terrain"), S.surfBusy ? "Checking surfaces…" : "Check for unpaved roads") : null,
        DRIVE.test(ctx.mode) ? h("label.fm-cmpocc.small", "People in the vehicle ", occSelect()) : null),
      S.elevErr ? h("p.muted.small.fm-hint", "Heights: " + S.elevErr) : null,
      S.surfErr ? h("p.muted.small.fm-hint", "Surfaces: " + S.surfErr) : null,
      h("p.muted.small.fm-hint", "Tolls, motorways, ferries and tunnels come from the router's road classes (approximate lengths). Unpaved roads are checked against OpenStreetMap surface tags on request."),
      otherModes(routes[ctx.sel] ? routes[ctx.sel].distance : routes[0].distance),
      sources());
  };
  const occSelect = () => {
    const s = h("select.input.sm", { "aria-label": "People in the vehicle", onchange: () => { S.occupants = +s.value; app.store.set("occupants", S.occupants); render(); } },
      [1, 2, 3, 4, 5].map((n) => h("option", { value: n, selected: n === S.occupants }, String(n))));
    return s;
  };
  const otherModes = (metres) => {
    const list = co2ByMode(metres, { occupants: DRIVE.test(ctx.mode) ? S.occupants : 1, transitG: ctx.transitG != null ? ctx.transitG : null });
    const names = { car: ["car", "Car"], transit: ["bus", "Transit"], bike: ["bike", "Bike"], foot: ["walk", "Walk"] };
    const max = Math.max(1, ...list.map((x) => x.g || 0));
    return h("div.fm-cmpmodes",
      h("div.fm-sec", `Same trip, other ways (${distText(metres)})`),
      h("ul.fm-co2list", { "aria-label": "CO2 by travel mode" }, list.map((x) => h("li",
        h("span.fm-co2name", ico(names[x.mode][0]), names[x.mode][1]),
        h("span.fm-co2bar", { "aria-hidden": "true" }, h("i", { style: { width: Math.round(((x.g || 0) / max) * 100) + "%" } })),
        h("b.fm-co2val", co2Text(x.g)),
        x.note ? h("span.muted.small.fm-co2note", x.note) : null))));
  };
  const sources = () => h("p.muted.small.fm-credit",
    "CO₂ factors: ", h("a", { href: CO2_SOURCES.desnz.url, target: "_blank", rel: "noopener" }, CO2_SOURCES.desnz.name),
    ` (car ${CO2_FACTORS.car.g} g/km, bus ${CO2_FACTORS.bus.g}, rail ${CO2_FACTORS.rail.g}, tram ${CO2_FACTORS.tram.g} g per passenger-km); cycling life cycle: `,
    h("a", { href: CO2_SOURCES.ecf.url, target: "_blank", rel: "noopener" }, "European Cyclists' Federation"),
    ". Rounded estimates; real emissions depend on the vehicle, how full it is and the electricity mix.");

  const loadElev = async () => {
    S.elevBusy = true; S.elevErr = null; render();
    for (const r of ctx.routes) {
      try { await profileFor(r, ctx.elev); } catch (e) { S.elevErr = e.message || "unavailable"; }
      if (!ctx.isCurrent()) return;
      render();
    }
    S.elevBusy = false; render();
  };
  const checkSurfaces = async () => {
    S.surfBusy = true; S.surfErr = null; render();
    for (const r of ctx.routes) {
      try { await api.unpavedAlong(r); } catch (e) { S.surfErr = e.message || "unavailable"; break; }
      if (!ctx.isCurrent()) return;
      render();
    }
    S.surfBusy = false; render();
  };

  const renderTransit = () => {
    const its = ctx.its;
    const rows = its.map((it) => ({ it, g: co2ForLegs(it.legs, lenOf), walk: it.legs.filter((l) => l.walk).reduce((a, l) => a + (l.duration || 0), 0) }));
    const minG = Math.min(...rows.map((r) => r.g));
    const minT = Math.min(...its.map((it) => it.duration));
    box.append(h("div.fm-cmpwrap", h("table.fm-cmptable", { "aria-label": "Connection comparison" },
      h("thead", h("tr", h("td"), rows.map((r, i) => h("th" + (i === ctx.sel ? ".sel" : ""), { scope: "col" }, h("button.fm-cmppick", { type: "button", "aria-pressed": String(i === ctx.sel), onclick: () => ctx.onSelect(i) }, LETTER(i)))))),
      h("tbody",
        its.some((it) => it.start) ? h("tr", h("th", { scope: "row" }, "Leaves"), rows.map((r, i) => h("td" + (i === ctx.sel ? ".sel" : ""), r.it.start ? fmt.clock(r.it.start) : "–"))) : null,
        h("tr", h("th", { scope: "row" }, "Time"), rows.map((r, i) => h("td" + (i === ctx.sel ? ".sel" : "") + (r.it.duration === minT && rows.length > 1 ? ".best" : ""), durText(r.it.duration)))),
        h("tr", h("th", { scope: "row" }, "Changes"), rows.map((r, i) => h("td" + (i === ctx.sel ? ".sel" : ""), String(r.it.transfers || 0)))),
        h("tr", h("th", { scope: "row" }, "Walking"), rows.map((r, i) => h("td" + (i === ctx.sel ? ".sel" : ""), durText(r.walk)))),
        h("tr", h("th", { scope: "row" }, "CO₂"), rows.map((r, i) => h("td" + (i === ctx.sel ? ".sel" : "") + (r.g === minG && rows.length > 1 ? ".best" : ""), co2Text(r.g))))))),
    otherModes(lenOf(its[ctx.sel].coords)), sources());
  };
  ctx.transitG = ctx.its && ctx.its.length ? co2ForLegs(ctx.its[ctx.sel].legs, lenOf) : null;
  render();
  box.refresh = render;
  return box;
}
void routeFlags; void climbOf; void toast;
