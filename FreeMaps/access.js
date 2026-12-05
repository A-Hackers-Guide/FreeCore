// Accessibility helpers: a step-free check for walking routes (OpenStreetMap
// steps along the line, via Overpass), wheelchair notes, and spoken
// descriptions of places and the map centre (speechSynthesis) for people
// using a screen reader or who prefer listening.
import { h, clear, toast, fmt } from "../core/core.js";
import * as api from "./api.js";
import { haversine, bearing, compassName, sampleLine, isOpenNow } from "./geo.js";
import { app, ico, distText, durText } from "./ui.js";
import { Voice } from "./nav.js";
import { distinctType } from "./placename.js";

/* ------------------------------------------------ step-free check */
// Steps (highway=steps) within ~4 m of the route. → [{ lat, lon, count?, along }]
export async function stepsAlong(route, { signal } = {}) {
  const pts = sampleLine(route.coords, Math.min(120, Math.max(20, Math.round(route.distance / 40))), route.cum);
  const ll = pts.map((p) => `${p.point[1].toFixed(5)},${p.point[0].toFixed(5)}`).join(",");
  const j = await api.overpass(`[out:json][timeout:25];way(around:4,${ll})["highway"="steps"];out center tags 60;`, { signal });
  return (j.elements || []).map((w) => {
    const c = w.center || {};
    let best = Infinity, at = 0;
    for (const p of pts) { const d = haversine(p.point, [c.lon, c.lat]); if (d < best) { best = d; at = p.along; } }
    return { lat: c.lat, lon: c.lon, count: w.tags.step_count ? +w.tags.step_count : null, ramp: w.tags.ramp === "yes" || w.tags["ramp:wheelchair"] === "yes", along: at };
  }).sort((a, b) => a.along - b.along);
}
// Note box for walking / wheelchair routes in the directions panel.
export function stepFreeNote(route, mode) {
  const box = h("div.fm-stepnote", h("span.spinner.sm"), h("span.muted.small", "Checking for steps along the route…"));
  const ctl = new AbortController();
  stepsAlong(route, { signal: ctl.signal }).then((steps) => {
    if (!box.isConnected && !document.body.contains(box)) return;
    clear(box);
    const hard = steps.filter((s) => !s.ramp);
    if (!steps.length) {
      box.classList.add("ok");
      box.append(ico("accessible"), h("span.grow.small", mode === "wheelchair" ? "No steps mapped along this route. Slopes over 6% are avoided where known." : "No steps mapped along this route."));
      return;
    }
    box.classList.add("warn");
    box.append(ico("warning"), h("div.grow.small", h("b", `${hard.length || steps.length} set${(hard.length || steps.length) === 1 ? "" : "s"} of steps on this route`),
      h("div", hard.length < steps.length ? `${steps.length - hard.length} with a ramp. ` : "", mode === "wheelchair" ? "There may be no step-free way here, or the map data is incomplete." : "Try the Wheelchair mode for a step-free route."),
      h("div.fm-steplist", steps.slice(0, 6).map((s) => h("button.linkbtn", { type: "button", onclick: () => app.focus(s.lon, s.lat, 18) }, `${distText(s.along)} in${s.count ? ` (${s.count} steps)` : ""}${s.ramp ? " · ramp" : ""}`)))));
  }).catch(() => box.remove());
  return box;
}

/* ------------------------------------------------ spoken descriptions */
export function describePlace(p) {
  const t = p.tags || {};
  const parts = [];
  const name = p.pin ? (p.title || "A dropped pin") : p.name;
  const type = p.pin ? "" : distinctType(p);
  parts.push(type ? `${name}, ${type.toLowerCase()}.` : p.unnamed ? `${name}, with no name on the map.` : `${name}.`);
  if (p.address) parts.push(`Address: ${p.address}.`);
  const me = app.lastPos && app.lastPos();
  if (me) {
    const d = haversine([me.lon, me.lat], [p.lon, p.lat]);
    parts.push(d < 15 ? "You are here." : `${distText(d)} ${compassName(bearing([me.lon, me.lat], [p.lon, p.lat])).toLowerCase()} of you.`);
  }
  if (t.opening_hours) { const o = isOpenNow(t.opening_hours); if (o != null) parts.push(o ? "Open now." : "Closed now."); }
  if (t.wheelchair) parts.push({ yes: "Wheelchair accessible.", no: "Not wheelchair accessible.", limited: "Limited wheelchair access." }[t.wheelchair] || "");
  if (t["toilets:wheelchair"] === "yes") parts.push("Has wheelchair accessible toilets.");
  const phone = t.phone || t["contact:phone"];
  if (phone) parts.push(`Phone: ${phone.split(";")[0]}.`);
  if (t.cuisine) parts.push(`Cuisine: ${t.cuisine.replace(/[_;]/g, " ")}.`);
  return parts.filter(Boolean).join(" ");
}
export function speak(text) {
  if (!Voice.supported) { toast("Spoken descriptions aren't supported by this browser"); return; }
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
  Voice.speak(text, 2, true);
}
export const speakPlace = (p) => speak(describePlace(p));
// What's around the map centre, spoken (uses the address lookup).
export async function describeCentre() {
  const [lon, lat] = app.map.getCenter();
  try {
    const r = await api.reverse(lat, lon, { zoom: 17 });
    speak(r ? `The map is centered on ${r.name}${r.address ? ", " + r.address : ""}. Zoom level ${Math.round(app.map.zoom)}.` : "The map center has no address.");
  } catch (e) { toast(e.message); }
}
void fmt; void durText;
