// Extra cards for the home screen: personal advice (what to wear, umbrella,
// sunscreen, allergies), the commute card, the next-24-hours "feels like" +
// precipitation-type timeline with snow accumulation, storm / fog / frost
// risks, the personality line and "warmest December day since…" notes.
import { h, icon } from "../core/core.js";
import * as W from "./wx.js";
import { T, P, S, tTime, tHour, tDay, codeLabel } from "./wx.js";
import { nextHours } from "./model.js";
import { chart } from "./charts.js";
import { wxIcon } from "./ui.js";
import { PTYPE, ptype, thunderRisk, fogRisk, frostRisk, snowAccum, wearAdvice, umbrellaAdvice, sunscreenAdvice, allergyAdvice, commutePlan, commute, voiceLine, recordCompare } from "./insights.js";
import { peek } from "./api.js";
import * as places from "./places.js";
import { airingAdvice } from "./airing-ui.js";
import { windscreenFrost, blackIce } from "./roads.js";

const ic = (n) => h("span.adv-ic", { html: icon(n) });

/* ----------------------------------------------------------------- advice */
export function adviceCard(s) {
  const fc = s.fc;
  const wear = wearAdvice(fc), umb = umbrellaAdvice(fc), sun = sunscreenAdvice(fc), alg = allergyAdvice(s.aq), win = airingAdvice(s);
  const col = (lvl) => ["#1fa463", "#e6b800", "#e5484d"][lvl] || "var(--muted)";
  const items = [
    wear && h("div.adv", ic("person"), h("div", h("h3", "What to wear"), h("p.small", wear.text))),
    umb && h("div.adv", ic("cloud"), h("div", h("h3", "Umbrella? ", h("strong", { style: { color: col(umb.level) } }, umb.word)), h("p.small", umb.text))),
    sun && h("div.adv", ic("sun"), h("div", h("h3", "Sunscreen: ", h("strong", { style: { color: sun.color } }, sun.word)), h("p.small", sun.text))),
    alg && h("div.adv", ic("globe"), h("div", h("h3", "Allergies: ", h("strong", { style: { color: alg.color } }, alg.word)), h("p.small", alg.text), h("a.small", { href: "#/pollen" }, "Pollen calendar"))),
    win && h("div.adv", ic("home"), h("div", h("h3", "Windows"), h("p.small", win), h("a.small", { href: "#/windows" }, "Hour by hour"))),
  ].filter(Boolean);
  if (!items.length) return null;
  return h("section.card.wx-card.advice-card", h("div.card-h", h("h2", "Today's advice"), h("a.small", { href: "#/activities" }, "Best times")), h("div.advice", items));
}

/* ---------------------------------------------------------------- commute */
const MODES = { walk: "Walk", bike: "Cycle", car: "Drive", transit: "Bus / train" };
// Two places: the forecasts for the "from" / "to" places come from memory or
// the offline cache first, then the network (api.js: cached 10 min, polite
// retries), and the card fills in when they arrive.
async function fcFor(place, cur, s) {
  if (!place || (cur && place.id === cur.id)) return s.fc;
  const mem = (await import("./data.js")).get(place);
  if (mem?.fc) return mem.fc;
  const { forecast } = await import("./api.js");
  return (await forecast(place)).v;
}
function tripWarnings(t, c) {
  const warn = [];
  if (t.wet) warn.push(`${PTYPE[t.type === "none" ? "rain" : t.type].label} expected${t.pp >= 20 ? ` (${t.pp}% chance)` : ""}`);
  if ((t.gust ?? 0) >= 50) warn.push(`gusts ${W.W(t.gust)}`);
  if (c.mode === "bike" && (t.wind ?? 0) >= 25) warn.push("a tough headwind is possible");
  if ((c.mode === "car" || c.mode === "bike") && t.vis != null && t.vis < 1000) warn.push(`fog (visibility ${W.D(t.vis)})`);
  if ((c.mode === "car" || c.mode === "bike") && (t.temp ?? 5) <= 1 && t.type !== "none") warn.push("icy patches");
  return warn;
}
// " (local time)" when a trip's clock differs from the one around it.
function zoneTag(a, b) {
  if (!a || !b || a === b) return "";
  try {
    const f = (z) => new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", minute: "numeric", hourCycle: "h23" }).format(new Date());
    return f(a) === f(b) ? "" : " local time";
  } catch { return ""; }
}
export function commuteCard(s, place = null) {
  const c = commute();
  if (!c.on) return null;
  const fc = s.fc, tz = fc.timezone;
  const box = h("div.trips");
  const card = h("section.card.wx-card.commute",
    h("div.card-h", h("h2", "Commute"), h("button.small.linkish", { type: "button", onclick: () => import("./settings-ui.js").then((m) => m.commuteDialog()) }, "Edit")), box);
  const draw = (trips, from, to) => {
    if (!trips.length) { card.hidden = true; return; }
    card.hidden = false;
    box.replaceChildren(...trips.map((t) => {
      const warn = tripWarnings(t, c), dep = t.kind === "out" ? from : to, arr = t.kind === "out" ? to : from;
      const aw = t.arrive ? tripWarnings(t.arrive, c) : [];
      return h("div.trip",
        h("div.trip-h", h("strong", t.kind === "out" ? "Leaving" : "Heading home"), h("span.small.muted", ` ${tDay(t.t, t.tz || tz)} ${tTime(t.t, t.tz || tz)}${zoneTag(t.tz, tz)} · ${MODES[c.mode] || ""}${dep && arr ? ` · ${dep.name} → ${arr.name}` : ""}`)),
        h("div.row", wxIcon(t.code, t.isDay, "sm"), h("strong", T(t.temp)), h("span.small.muted", `feels ${T(t.feels)} · ${codeLabel(t.code).toLowerCase()}${dep && arr ? " at " + dep.name : ""}`)),
        warn.length ? h("p.small.warn", warn.join(", ") + ".") : h("p.small.ok", "Looks fine."),
        t.screen ? h("p.small.warn", `Frost on the windscreen ${t.screen.level >= 3 ? "is likely" : "is possible"}: allow 10 minutes to clear it.`) : null,
        t.arrive && arr ? h("p.small", h("strong", `Arriving at ${arr.name} ~${tTime(t.arrive.t, t.arriveTz || tz)}${zoneTag(t.arriveTz, t.tz || tz)}: `), `${T(t.arrive.temp)}, ${codeLabel(t.arrive.code).toLowerCase()}`, aw.length ? h("span.warn", ` · ${aw.join(", ")}`) : "") : null,
        t.better ? h("p.small", h("strong", t.better.dt < 0 ? "Leave earlier: " : "Leave later: "), `around ${tTime(t.better.t, t.tz || tz)} should be dry.`) : null);
    }));
  };
  const cur = place;
  const from = c.from ? places.byId(c.from) : null, to = c.to ? places.byId(c.to) : null;
  if (!to && !from) draw(commutePlan(fc, c), null, null);
  else {
    box.append(h("p.small.muted", "Getting the forecast for both places…"));
    const home = from || cur;
    Promise.all([fcFor(home, cur, s), to ? fcFor(to, cur, s) : null])
      .then(([fh, fw]) => draw(commutePlan(fh, c, { work: fw }), home, to))
      .catch(() => draw(commutePlan(fc, c), null, null));
  }
  return card;
}

/* -------------------------------------------------------------- timeline */
export function timelineCard(s) {
  const fc = s.fc, tz = fc.timezone, rows = nextHours(fc, 24);
  if (rows.length < 4) return null;
  const types = rows.map(ptype);
  const used = [...new Set(types.filter((t) => t !== "none"))];
  const acc = snowAccum(fc, 48);
  const snowTotal = acc.at(-1)?.v || 0;
  const tf = (x) => Math.round(x) + "°";
  const strip = h("div.ptype", { role: "img", "aria-label": used.length ? "Precipitation type by hour: " + rows.map((r, i) => types[i] !== "none" ? `${tHour(r.t, tz)} ${PTYPE[types[i]].label}` : "").filter(Boolean).join(", ") : "No precipitation in the next 24 hours" },
    rows.map((r, i) => h("i", { style: { background: types[i] === "none" ? "var(--panel-2)" : PTYPE[types[i]].color, opacity: types[i] === "none" ? 1 : Math.max(0.45, Math.min(1, (r.precipitation_probability ?? 50) / 80)) }, title: `${tHour(r.t, tz)}: ${PTYPE[types[i]].label}${r.precipitation ? " · " + P(r.precipitation) : ""} · ${r.precipitation_probability ?? 0}%` })));
  return h("section.card.wx-card.timeline",
    h("div.card-h", h("h2", "Next 24 hours"), h("a.small", { href: "#/charts?range=24h" }, "More graphs")),
    chart({ times: rows.map((r) => r.t), tz, height: 150, series: [
      { label: "Temperature", values: rows.map((r) => W.tempVal(r.temperature_2m)), color: "#f08c2e", type: "area", fmt: tf },
      { label: "Feels like", values: rows.map((r) => W.tempVal(r.apparent_temperature)), color: "#b46ae0", dash: [5, 4], fmt: tf },
    ] }),
    h("div.ptype-row", h("span.small.muted", "Precipitation"), strip),
    h("div.ptype-legend.small", used.length ? used.map((t) => h("span", h("i", { style: { background: PTYPE[t].color } }), PTYPE[t].label)) : h("span.muted", "Dry for the next 24 hours")),
    snowTotal >= 0.5 ? h("div.snowacc",
      h("p.small", h("strong", `${S(snowTotal)} of snow`), " expected in the next 48 hours"),
      chart({ times: acc.map((x) => x.t), tz, height: 110, series: [{ label: "Snow on the ground (new)", values: acc.map((x) => (W.units().precip === "in" ? x.v / 2.54 : x.v)), color: "#7fb6ef", type: "area", min: 0, fmt: (x) => x.toFixed(1) + (W.units().precip === "in" ? " in" : " cm") }] })) : null);
}

/* ------------------------------------------------------------------ risks */
export function riskTiles(s) {
  const fc = s.fc, tz = fc.timezone;
  const th = thunderRisk(fc), fog = fogRisk(fc), fr = frostRisk(fc);
  const lvl = (word, color) => h("p.big", { style: { color } }, word);
  return [
    h("section.card.wx-tile", h("h3.tile-h", h("span", { html: icon("warning"), style: "display:contents" }), "Thunderstorm risk"), lvl(th.word, th.color),
      h("p.small.muted", th.level >= 2 && th.t ? `Highest around ${tDay(th.t, tz)} ${tTime(th.t, tz)} · CAPE ${Math.round(th.cape)} J/kg` : `Atmospheric energy (CAPE) up to ${Math.round(th.cape)} J/kg in the next 24 h.`)),
    h("section.card.wx-tile", h("h3.tile-h", h("span", { html: icon("cloud"), style: "display:contents" }), "Fog risk"), lvl(fog.word, fog.color),
      h("p.small.muted", fog.level && fog.t ? `From around ${tTime(fog.t, tz)}${fog.vis != null && fog.vis < 5000 ? ` · visibility ${W.D(fog.vis)}` : ""}. Air close to its dew point with light winds.` : "Air stays well above its dew point.")),
    h("section.card.wx-tile", h("h3.tile-h", h("span", { html: icon("star"), style: "display:contents" }), "Frost tonight"), lvl(fr.word, fr.color),
      h("p.small.muted", fr.min != null ? `Low of ${T(fr.min)}${fr.t ? " around " + tTime(fr.t, tz) : ""}.${fr.level ? " Cover tender plants, check the car windscreen." : ""}` : ""), h("a.small", { href: "#/plants" }, "My plants")),
    roadsTile(fc, tz),
  ];
}

// Icy roads and frost on the windscreen over the next 24 hours.
function roadsTile(fc, tz) {
  const rows = nextHours(fc, 24), ice = blackIce(rows), scr = windscreenFrost(rows);
  const lvl = Math.max(ice.level, scr.level >= 2 ? 1 : 0);
  const color = ["#2fb344", "#e6b800", "#ff8a00", "#e5383b"][lvl];
  return h("section.card.wx-tile", h("h3.tile-h", h("span", { html: icon("car"), style: "display:contents" }), "Icy roads"), h("p.big", { style: { color } }, ice.word),
    h("p.small.muted", ice.level ? `${ice.why[0].toUpperCase() + ice.why.slice(1)} around ${tDay(ice.t, tz)} ${tTime(ice.t, tz)}.` : "No ice expected on roads."),
    h("p.small", `Windscreen frost: ${scr.word.toLowerCase()}${scr.level && scr.t ? ` (${tTime(scr.t, tz)})` : ""}.`), ice.level ? h("a.small", { href: "#/explain/ice" }, "What to do") : null);
}

/* ------------------------------------------------- personality & records */
export function voiceEl(fc) {
  const line = voiceLine(fc);
  return line ? h("p.hero-voice", line) : null;
}
// Notes like "Warmest December day since 2015", only if the 30-year history
// is already saved on the device (opening "This day in history" fetches it).
export function recordNotes(place, fc) {
  const box = h("div.rec-notes");
  peek("climate", place).then((r) => {
    if (!r || !r.v || !box.isConnected) return;
    const p = new Intl.DateTimeFormat("en-US", { timeZone: fc.timezone || undefined, month: "numeric", day: "numeric" }).formatToParts(new Date());
    const mo = +p.find((x) => x.type === "month").value, da = +p.find((x) => x.type === "day").value;
    const notes = recordCompare(r.v, fc, mo, da).slice(0, 2);
    box.replaceChildren(...notes.map((n) => h("a.rec-note." + n.kind + (n.strong ? ".strong" : ""), { href: "#/records" }, h("span", { html: icon(n.kind === "warm" ? "sun" : "cloud"), style: "display:contents" }), n.text)));
  }).catch(() => {});
  return box;
}
