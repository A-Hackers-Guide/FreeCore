// Small editors: the commute, the custom-activity thresholds editor and the
// FreeWeather rows added to the suite Settings dialog (voice, clock, week,
// nudges, morning summary). Everything is saved in localStorage (freeweather.*).
import { h, icon, dialog, toast, confirmDialog, uid, haptic } from "../core/core.js";
import { store, units, tempVal, windVal, windUnit, tempUnit, windFromUser } from "./wx.js";
import { commute } from "./insights.js";
import * as places from "./places.js";
import { customDefs, saveCustomDefs } from "./activities.js";

const field = (label, input, hint) => h("label.field", h("span", label), input, hint ? h("span.small.muted", hint) : null);

/* ---------------------------------------------------------------- commute */
export async function commuteDialog() {
  const c = commute();
  const on = h("input", { type: "checkbox", checked: c.on });
  const out = h("input.input", { type: "time", value: c.out, "aria-label": "Leave home at" });
  const back = h("input.input", { type: "time", value: c.back, "aria-label": "Head home at" });
  const mode = h("select.input", { "aria-label": "How you travel" }, [["walk", "Walk"], ["bike", "Cycle"], ["car", "Drive"], ["transit", "Bus / train"]].map(([v, l]) => h("option", { value: v, selected: c.mode === v }, l)));
  const names = Array.from({ length: 7 }, (_, d) => new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })); // 2023-01-01 was a Sunday
  const days = new Set(c.days || []);
  const saved = places.all();
  const placeSel = (val, none, label) => h("select.input", { "aria-label": label }, [["", none], ...saved.map((p) => [p.id, p.name])].map(([v, l]) => h("option", { value: v, selected: (val || "") === v }, l)));
  const from = placeSel(c.from, "The place I'm viewing", "Leave from"), to = placeSel(c.to, "Same place (one forecast)", "Going to");
  const dur = h("input.input", { type: "number", min: "5", max: "240", step: "5", inputmode: "numeric", value: String(c.dur || 30), "aria-label": "Journey time in minutes" });
  const dayBox = h("div.chips", names.map((n, d) => { const b = h("button.chip" + (days.has(d) ? ".on" : ""), { type: "button", "aria-pressed": String(days.has(d)), onclick: () => { days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle("on", days.has(d)); b.setAttribute("aria-pressed", String(days.has(d))); } }, n); return b; }));
  const body = h("div.stack",
    h("label.row", h("span.grow", h("strong", "Show my commute on the home screen")), h("span.switch", on, h("i"))),
    h("div.row.wrap", field("Leave at", out), field("Head home at", back), field("Travel by", mode)),
    h("div.field", h("span", "Days"), dayBox),
    h("div.row.wrap", field("From (home)", from), field("To (work, school…)", to), field("Journey (min)", dur)),
    h("p.small.muted", "FreeWeather checks the forecast for those times (at both places if you pick two) and suggests a drier time to leave when rain is due. Saved on this device only."));
  const ok = await dialog({ title: "Commute", body, actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (!ok) return false;
  store.set("commute", { on: on.checked, out: out.value || "08:00", back: back.value || "17:30", mode: mode.value, days: [...days].sort(),
    from: from.value || null, to: to.value || null, dur: Math.max(5, Math.min(240, Math.round(+dur.value || 30))) });
  toast(on.checked ? "Commute saved." : "Commute card hidden.");
  location.hash.startsWith("#/") && window.dispatchEvent(new Event("hashchange"));
  return true;
}

/* -------------------------------------------------------- custom activity */
const ICONS = ["star", "walk", "bike", "sun", "moon", "home", "photo", "music", "car", "heart", "flag", "camera"].filter((n) => n !== "camera");
export async function activityDialog(def = null) {
  const u = units();
  const p = { id: uid(), name: "", icon: "star", tMin: 10, tMax: 25, windMax: 25, rainMax: 30, dry: true, light: "day", uvMax: 11, from: 0, to: 24, aqiMax: 500, min: 1, ...(def || {}) };
  const tv = (c) => Math.round(tempVal(c, u)), tc = (v) => (u.temp === "f" ? ((+v - 32) * 5) / 9 : +v);
  const wv = (k) => Math.round(windVal(k, u)), wk = (v) => windFromUser(v, u);
  const num = (v, a = {}) => h("input.input", { type: "number", value: String(v), inputmode: "numeric", ...a });
  const name = h("input.input", { value: p.name, placeholder: "e.g. Kite flying, Tennis, Painting the fence", maxlength: 40 });
  const tMin = num(tv(p.tMin)), tMax = num(tv(p.tMax)), wind = num(wv(p.windMax), { min: 0 }), rain = num(p.rainMax, { min: 0, max: 100 });
  const uv = num(p.uvMax, { min: 0, max: 12 }), from = num(p.from, { min: 0, max: 23 }), to = num(p.to, { min: 1, max: 24 }), minH = num(p.min, { min: 1, max: 12 }), aqi = num(p.aqiMax, { min: 0, max: 500 });
  const dry = h("input", { type: "checkbox", checked: p.dry });
  const light = h("select.input", ["day", "night", "any"].map((v) => h("option", { value: v, selected: p.light === v }, { day: "Daylight only", night: "After dark only", any: "Any time" }[v])));
  let ic = p.icon;
  const icBox = h("div.chips.ic-pick", ICONS.map((n) => { const b = h("button.chip" + (n === ic ? ".on" : ""), { type: "button", title: n, "aria-label": n, html: icon(n), onclick: () => { ic = n; icBox.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b)); } }); return b; }));
  const body = h("div.stack.act-edit",
    field("Name", name), h("div.field", h("span", "Icon"), icBox),
    h("div.row.wrap", field(`Feels like from (${tempUnit(u)})`, tMin), field(`to (${tempUnit(u)})`, tMax)),
    h("div.row.wrap", field(`Max wind (${windUnit(u)})`, wind), field("Max rain chance (%)", rain)),
    h("div.row.wrap", field("When", light), field("Max UV", uv), field("Max AQI", aqi)),
    h("div.row.wrap", field("From hour", from), field("To hour", to), field("At least (hours)", minH)),
    h("label.row", h("span.grow", "Must be dry (no rain falling)"), h("span.switch", dry, h("i"))));
  const ok = await dialog({ title: def ? "Edit activity" : "New activity", body, wide: true, actions: [
    ...(def ? [{ label: "Delete", value: "delete", danger: true }] : []), { label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  const all = customDefs();
  if (ok === "delete") {
    if (await confirmDialog(`Delete ${p.name}?`, "", "Delete", true)) { saveCustomDefs(all.filter((x) => x.id !== p.id)); toast("Activity deleted."); return true; }
    return false;
  }
  if (!ok) return false;
  const rec = { id: p.id, name: name.value.trim() || "My activity", icon: ic, tMin: Math.round(tc(tMin.value) * 10) / 10, tMax: Math.round(tc(tMax.value) * 10) / 10,
    windMax: Math.round(wk(+wind.value || 0)), rainMax: +rain.value || 0, dry: dry.checked, light: light.value, uvMax: +uv.value || 0,
    from: Math.max(0, Math.min(23, +from.value | 0)), to: Math.max(1, Math.min(24, +to.value | 0)), aqiMax: +aqi.value || 500, min: Math.max(1, +minH.value | 0) };
  if (rec.tMin > rec.tMax) [rec.tMin, rec.tMax] = [rec.tMax, rec.tMin];
  const i = all.findIndex((x) => x.id === rec.id);
  if (i >= 0) all[i] = rec; else all.push(rec);
  saveCustomDefs(all.slice(0, 30));
  haptic("success");
  toast(`Saved ${rec.name}.`);
  return true;
}

/* ------------------------------------------------- settings dialog rows */
export function weatherPrefRows(rerender) {
  const sel = (key, label, opts, def) => h("label.field.grow", h("span", label), h("select.input", { onchange: (e) => { store.set(key, e.target.value); rerender(); } },
    opts.map(([v, l]) => h("option", { value: v, selected: store.get(key, def) === v }, l))));
  const days = Array.from({ length: 7 }, (_, d) => [String(d), new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" })]);
  const nudge = h("input", { type: "checkbox", checked: store.get("nudgeRain", false), onchange: async () => { if (nudge.checked) { const { askNotify } = await import("./nudges.js"); await askNotify(); } store.set("nudgeRain", nudge.checked); } });
  const morning = h("input", { type: "checkbox", checked: !!store.get("morning", null), onchange: async () => { if (morning.checked) { const { askNotify } = await import("./nudges.js"); await askNotify(); store.set("morning", mTime.value || "07:30"); } else store.set("morning", null); } });
  const mTime = h("input.input", { type: "time", value: store.get("morning", null) || "07:30", "aria-label": "Morning summary time", onchange: () => { if (morning.checked) store.set("morning", mTime.value); } });
  return [
    h("div.row.wrap",
      sel("voice", "Summary personality", [["plain", "Plain"], ["friendly", "Friendly"], ["snarky", "Snarky"], ["formal", "Formal"]], "plain"),
      sel("clock", "Clock", [["auto", "Automatic"], ["12", "12-hour"], ["24", "24-hour"]], "auto"),
      sel("week", "Week starts on", [["auto", "Automatic"], ...days], "auto")),
    h("label.row", h("span.grow", "Rain-soon nudges", h("br"), h("span.small.muted", "A heads-up when rain or snow is about to start where you are.")), h("span.switch", nudge, h("i"))),
    h("div.row.wrap", h("label.row.grow", h("span.grow", "Morning summary", h("br"), h("span.small.muted", "A short forecast at this time each day.")), h("span.switch", morning, h("i"))), mTime),
    h("p.small.muted", "Honest note: nudges and the morning summary only arrive while FreeWeather is open (a tab, or the installed app running in the background). Waking a closed web app needs a push server, and FreeWeather doesn't run one, so nothing about you leaves this device."),
    h("button.btn.ghost.sm", { type: "button", onclick: () => commuteDialog() }, h("span", { html: icon("car"), style: "display:contents" }), "Commute times…"),
  ];
}
