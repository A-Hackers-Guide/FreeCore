// Trips & packing: add a destination and dates; FreeWeather shows each day's
// forecast while it reaches (16 days) and the 30-year normals after that, a
// packing list you can tick off, and trips with several stops. Saved in
// localStorage freeweather.trips (in suite backups).
import { h, icon, iconBtn, dialog, toast, confirmDialog, uid, debounce, haptic, clear } from "../core/core.js";
import { T, P, store, codeLabel } from "./wx.js";
import { searchPlaces, tripForecast, climate } from "./api.js";
import { daysBetween, tripDays, summarize, packingList, isoDay } from "./trips.js";
import { offsetFn } from "./tz.js";
import { pageHead, empty, wxIcon, loading, go } from "./ui.js";
import * as places from "./places.js";
import { cleanIf } from "../core/clean.js";

export const allTrips = () => (Array.isArray(store.get("trips", [])) ? store.get("trips", []) : []).filter((t) => t && t.place && t.start && t.end);
const saveTrips = (a) => store.set("trips", a.slice(0, 30));
const dLabel = (iso, o = { weekday: "short", month: "short", day: "numeric" }) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { ...o, timeZone: "UTC" });

function placePicker(initial) {
  let chosen = initial || null;
  const input = h("input.input.search", { type: "search", placeholder: "Search a city or town", "aria-label": "Destination", autocomplete: "off", value: initial ? initial.name : "" });
  const out = h("div.list.results", { hidden: true });
  const saved = h("div.chips", places.all().slice(0, 8).map((p) => h("button.chip", { type: "button", onclick: () => pick(p) }, p.name)));
  const pick = (p) => { chosen = { name: p.name, admin: p.admin || "", country: p.country || "", lat: +p.lat, lon: +p.lon }; input.value = p.name; out.hidden = true; };
  let ctl;
  input.addEventListener("input", debounce(async () => {
    const q = input.value.trim(); chosen = chosen && chosen.name === q ? chosen : null;
    if (q.length < 2) { out.hidden = true; return; }
    ctl?.abort(); ctl = new AbortController();
    try {
      const r = await searchPlaces(q, ctl.signal);
      out.hidden = false;
      out.replaceChildren(...(r.length ? r.slice(0, 6).map((p) => h("button.item.plain", { type: "button", onclick: () => pick(p) }, h("div.meta", h("div.title", cleanIf(p.name)), h("div.sub", cleanIf([p.admin, p.country].filter(Boolean).join(", ")))))) : [h("div.item.muted", "No matches")]));
    } catch (e) { if (e.name !== "AbortError") { out.hidden = false; out.replaceChildren(h("div.item.muted", "Search isn't available offline.")); } }
  }, 300));
  return { el: h("div.stack", input, out, places.all().length ? saved : null), get: () => chosen };
}

export async function tripDialog(trip = null) {
  const today = isoDay(Date.now());
  const t = trip || { id: uid(), name: "", start: isoDay(Date.now() + 7 * 86400e3), end: isoDay(Date.now() + 11 * 86400e3), place: null, packed: {} };
  const pp = placePicker(t.place);
  const start = h("input.input", { type: "date", value: t.start, min: trip ? undefined : today, "aria-label": "From" });
  const end = h("input.input", { type: "date", value: t.end, "aria-label": "To" });
  const name = h("input.input", { value: t.name, placeholder: "Optional, e.g. Lisbon with Sam", maxlength: 60 });
  const body = h("div.stack.trip-edit", h("label.field", h("span", "Where"), pp.el), h("div.row.wrap", h("label.field.grow", h("span", "From"), start), h("label.field.grow", h("span", "To"), end)), h("label.field", h("span", "Name"), name),
    h("p.small.muted", "Within 16 days you get the forecast; further out, what's normal for those dates from 30 years of history."));
  const ok = await dialog({ title: trip ? "Edit trip" : "New trip", body, wide: true, actions: [...(trip ? [{ label: "Delete", value: "delete", danger: true }] : []), { label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  const list = allTrips();
  if (ok === "delete") { if (await confirmDialog("Delete this trip?", "", "Delete", true)) { saveTrips(list.filter((x) => x.id !== t.id)); toast("Trip deleted."); return true; } return false; }
  if (!ok) return false;
  const place = pp.get();
  if (!place) { toast("Pick a destination from the list."); return false; }
  let s = start.value || today, e = end.value || s;
  if (e < s) [s, e] = [e, s];
  if (daysBetween(s, e, 400).length > 60) { toast("Trips can be up to 60 days."); return false; }
  const rec = { ...t, name: name.value.trim(), place, start: s, end: e };
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) list[i] = rec; else list.push(rec);
  saveTrips(list.sort((a, b) => a.start.localeCompare(b.start)));
  haptic("success");
  return true;
}

function tripCard(trip, onChange) {
  const box = h("section.card.trip", h("div.trip-h",
    h("span.trip-ic", { html: icon("route") }),
    h("div.grow", h("h3", trip.name || trip.place.name), h("p.small.muted", `${trip.name ? trip.place.name + " · " : ""}${dLabel(trip.start)} – ${dLabel(trip.end)}`)),
    iconBtn("place", "Open forecast for " + trip.place.name, () => { places.setTemp(trip.place); go("#/"); }),
    iconBtn("edit", "Edit trip", () => tripDialog(trip).then((ok) => ok && onChange()))), loading("Getting the weather for your dates…"));
  (async () => {
    const dates = daysBetween(trip.start, trip.end);
    const fc = await tripForecast(trip.place).then((r) => r.v).catch(() => null);
    const needNormals = dates.some((d) => !fc || !fc.daily.time.some((t) => isoDay((t + offsetFn(fc)(t)) * 1000) === d));
    const rows = needNormals ? await climate(trip.place).then((r) => r.v.rows).catch(() => null) : null;
    const days = tripDays(dates, fc, rows);
    const sum = summarize(days);
    box.lastChild.remove();
    if (!sum) { box.append(h("p.muted", "Weather for these dates isn't available offline yet.")); return; }
    const past = trip.end < isoDay(Date.now());
    const strip = h("div.trip-days", days.map((d) => h("div.td" + (d.source === "normal" ? ".normal" : ""), { title: d.source === "normal" ? `Typical for ${dLabel(d.date)} (${d.years} years)` : d.source === "forecast" ? `${dLabel(d.date)}: ${codeLabel(d.code)}` : "No data" },
      h("span.small.muted", dLabel(d.date, { weekday: "short", day: "numeric" })),
      d.source === "forecast" ? wxIcon(d.code, true, "sm") : h("span.td-norm.small", d.source === "normal" ? "typ." : "–"),
      d.source !== "none" ? h("strong.small", T(d.hi)) : null, d.source !== "none" ? h("span.small.muted", T(d.lo)) : null,
      d.source !== "none" && d.pop != null ? h("span.small" + (d.pop >= 40 ? ".wet" : ".muted"), d.pop + "%") : null)));
    const f = { T, P };
    const items = packingList(sum, f);
    const packed = trip.packed || {};
    const done = items.filter((x) => packed[x.id]).length;
    const list = h("ul.pack", items.map((it) => {
      const cb = h("input", { type: "checkbox", checked: !!packed[it.id], onchange: () => { const all = allTrips(); const tr = all.find((x) => x.id === trip.id); if (!tr) return; tr.packed = { ...(tr.packed || {}), [it.id]: cb.checked }; saveTrips(all); trip.packed = tr.packed; prog.textContent = `${items.filter((x) => tr.packed[x.id]).length}/${items.length} packed`; } });
      return h("li", h("label.row", cb, h("span.grow", h("strong", it.label), h("br"), h("span.small.muted", it.why))));
    }));
    const prog = h("span.small.muted", `${done}/${items.length} packed`);
    const range = sum.hiMax - sum.hiMin < 2 ? `around ${T(sum.hiMax)}` : `${T(sum.hiMin)} to ${T(sum.hiMax)}`;
    box.append(
      h("p", `Highs ${range}, lows down to ${T(sum.loMin)}. ${sum.wetDays < 0.5 ? "Mostly dry." : `About ${Math.round(sum.wetDays)} wet day${Math.round(sum.wetDays) === 1 ? "" : "s"}${sum.rainTotal >= 1 ? ` (${P(sum.rainTotal)} in total)` : ""}.`}`,
        sum.forecastDays < sum.n ? h("span.small.muted", ` ${sum.forecastDays ? `${sum.forecastDays} of ${sum.n} days forecast; the rest are` : "These are"} typical conditions from 30 years of history.`) : null),
      h("div.table-wrap", strip),
      past ? null : h("details.pack-box", { open: true }, h("summary", h("strong", "Packing list "), prog), list));
  })();
  return box;
}

export function tripsPage() {
  const page = h("div.page.wx-trips");
  const list = h("div.stack");
  const draw = () => {
    const trips = allTrips(), today = isoDay(Date.now());
    const upcoming = trips.filter((t) => t.end >= today), past = trips.filter((t) => t.end < today);
    clear(list).append(...(upcoming.length ? upcoming.map((t) => tripCard(t, draw)) : [empty("route", "No trips planned", "Add where you're going and when: FreeWeather shows the weather for your dates and what to pack.", h("button.btn.primary", { type: "button", onclick: add }, "Plan a trip"))]),
      past.length ? h("details.card", h("summary", `Past trips (${past.length})`), h("div.stack", past.map((t) => h("div.row", h("span.grow", `${t.name || t.place.name} · ${dLabel(t.start)} – ${dLabel(t.end)}`), iconBtn("delete", "Delete", async () => { if (await confirmDialog("Delete this trip?", "", "Delete", true)) { saveTrips(allTrips().filter((x) => x.id !== t.id)); draw(); } }))))) : null);
  };
  const add = () => tripDialog().then((ok) => ok && draw());
  page.append(pageHead("Trips & packing", h("button.btn.primary.sm", { type: "button", onclick: add }, h("span", { html: icon("add"), style: "display:contents" }), "New trip")), list,
    h("p.small.muted", "Trips are saved on this device only. Forecasts and history: Open-Meteo (CC BY 4.0)."));
  draw();
  return page;
}
