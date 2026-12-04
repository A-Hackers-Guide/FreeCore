// Commute: one-tap ETA to Home and Work from where you are, a "leave by"
// time for your usual arrival (route time + a weather allowance + buffer),
// and reminders shown while FreeMaps is open (no push servers, no tracking).
import { h, clear, toast, fmt } from "../core/core.js";
import * as api from "./api.js";
import * as svc from "./services.js";
import * as data from "./data.js";
import { haversine } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, durText } from "./ui.js";

// auto: work out travel times on the home screen by itself. Off unless you
// turn it on: each lookup sends your position and your Home or Work to the
// routing service, and opening the map shouldn't do that unasked.
const DEF = { mode: "car", work: "09:00", home: "", days: [1, 2, 3, 4, 5], buffer: 5, remind: false, before: 10, weather: true, auto: false };
const cfg = () => ({ ...DEF, ...app.store.get("commute", {}) });
const setCfg = (p) => app.store.set("commute", { ...cfg(), ...p });
const etaCache = new Map();
const MODES = ["car", "transit", "bike", "foot"];

// Travel time (s) from → to ([lon, lat]) for the commute mode, cached 5 minutes.
async function travelTime(from, to, mode) {
  const key = `${mode}|${from.map((x) => x.toFixed(3))}|${to.map((x) => x.toFixed(4))}`;
  const hit = etaCache.get(key);
  if (hit && Date.now() - hit.t < 5 * 60e3) return hit.v;
  let v;
  if (mode === "transit") { const r = await svc.transitPlan(from, to); const it = r.itineraries[0]; if (!it) throw new Error("No public transport connection found."); v = { duration: it.duration, distance: null }; }
  else { const [r] = await api.route(mode, [from, to], { alternatives: false, avoid: app.store.get("avoid", []).filter((a) => (api.MODES[mode].avoid || []).includes(a)) }); v = { duration: r.duration, distance: r.distance }; }
  etaCache.set(key, { t: Date.now(), v });
  return v;
}
// Next time you want to arrive ("HH:MM" on an enabled weekday) → Date or null.
function nextArrival(hhmm, days) {
  if (!hhmm) return null;
  const [H, M] = hhmm.split(":").map(Number);
  for (let k = 0; k < 8; k++) {
    const d = new Date(); d.setDate(d.getDate() + k); d.setHours(H, M, 0, 0);
    if (d > Date.now() - 5 * 60e3 && days.includes(d.getDay())) return d;
  }
  return null;
}
// Extra time for rain or snow around the departure hour.
async function weatherAllowance(lat, lon, at, mode) {
  try {
    const w = await svc.weather(lat, lon);
    const hr = w.hourly, k = hr.time.findIndex((t) => Math.abs(Date.parse(t.length <= 16 ? t + ":00" : t) - at) < 45 * 60e3 || Date.parse(t) > at);
    if (k < 0) return { factor: 1, why: "" };
    const code = hr.weather_code[k], pop = hr.precipitation_probability[k] || 0;
    const snow = code >= 71 && code <= 86, rain = pop >= 50 || (code >= 61 && code <= 67) || (code >= 80 && code <= 82);
    if (snow) return { factor: mode === "car" ? 1.3 : 1.2, why: "snow expected" };
    if (rain) return { factor: mode === "car" ? 1.12 : mode === "transit" ? 1.05 : 1.1, why: "rain expected" };
  } catch {}
  return { factor: 1, why: "" };
}
// { kind, place, duration, leaveBy, arrive, why, error }
export async function commuteInfo(kind) {
  const c = cfg();
  const place = await data.getKind(kind);
  if (!place) return { kind, place: null };
  const me = app.lastPos && app.lastPos();
  if (!me) return { kind, place, needLocation: true };
  if (haversine([me.lon, me.lat], [place.lon, place.lat]) < 150) return { kind, place, here: true };
  try {
    const tt = await travelTime([me.lon, me.lat], [place.lon, place.lat], c.mode);
    const arrive = nextArrival(kind === "work" ? c.work : c.home, c.days);
    let leaveBy = null, why = "", extra = 0;
    if (arrive) {
      const roughDepart = arrive.getTime() - tt.duration * 1000;
      const wa = c.weather ? await weatherAllowance(me.lat, me.lon, roughDepart, c.mode) : { factor: 1, why: "" };
      extra = Math.round(tt.duration * (wa.factor - 1)); why = wa.why;
      leaveBy = new Date(arrive.getTime() - (tt.duration + extra + c.buffer * 60) * 1000);
    }
    return { kind, place, duration: tt.duration, distance: tt.distance, arrive, leaveBy, why, extra };
  } catch (e) { return { kind, place, error: e.message }; }
}
const leaveText = (i) => {
  if (!i.leaveBy) return "";
  const mins = Math.round((i.leaveBy - Date.now()) / 60000);
  const day = i.leaveBy.toDateString() === new Date().toDateString() ? "" : i.leaveBy.toLocaleDateString([], { weekday: "short" }) + " ";
  return mins < -2 ? `leave now (you're ${-mins} min late for ${fmt.clock(i.arrive)})` : mins <= 1 ? `leave now to arrive by ${fmt.clock(i.arrive)}` : mins < 90 ? `leave in ${mins} min (${fmt.clock(i.leaveBy)})` : `leave by ${day}${fmt.clock(i.leaveBy)}`;
};

// Strip for the home screen: ETA + leave-by for Home and Work.
export function commuteStrip() {
  const el = h("div.fm-commute");
  (async () => {
    const [home, work] = await Promise.all([data.getKind("home"), data.getKind("work")]);
    if (!home && !work) { el.remove(); return; }
    const c = cfg();
    const row = (kind) => {
      const r = h("button.fm-commrow", { type: "button", onclick: () => app.go("/commute") }, h("span.fm-qic", ico(kind)), h("span.meta", h("span.title", kind === "home" ? "Home" : "Work"), h("span.sub", c.auto ? "Checking traffic-free travel time…" : "Tap for travel time")));
      if (!c.auto) return r;
      commuteInfo(kind).then((i) => {
        const sub = r.querySelector(".sub");
        if (i.here) sub.textContent = "You're here";
        else if (i.needLocation) sub.textContent = "Turn on location for travel time";
        else if (i.error) sub.textContent = "Travel time unavailable";
        else sub.textContent = `${durText(i.duration)} by ${api.MODES[c.mode].label.toLowerCase()}${i.leaveBy ? " · " + leaveText(i) : ""}${i.why ? " · " + i.why : ""}`;
      }).catch(() => { const sub = r.querySelector(".sub"); if (sub) sub.textContent = "Travel time unavailable"; });
      return r;
    };
    el.append(h("div.fm-sec.row", h("span.grow", "Commute"), h("button.linkbtn", { type: "button", onclick: () => app.go("/commute") }, "Settings")), ...[home && "home", work && "work"].filter(Boolean).map(row));
  })();
  return el;
}

export function commuteView(params, query, isCurrent) {
  app.view("commute", "half");
  app.setSearchText("");
  const out = h("div.fm-commout");
  const form = h("div.stack.fm-commform");
  const node = h("div.fm-commuteview", header("Commute", { sub: "Travel time, leave-by times and reminders", onClose: app.back }), out, h("div.fm-sec", "Settings"), form);
  const renderForm = () => {
    const c = cfg();
    const sel = h("select.input", { "aria-label": "Travel mode", onchange: () => { setCfg({ mode: sel.value }); refresh(); } }, MODES.map((m) => h("option", { value: m, selected: c.mode === m }, api.MODES[m].label)));
    const work = h("input.input", { type: "time", value: c.work, "aria-label": "Arrive at work by", onchange: () => { setCfg({ work: work.value }); refresh(); } });
    const home = h("input.input", { type: "time", value: c.home, "aria-label": "Arrive home by", onchange: () => { setCfg({ home: home.value }); refresh(); } });
    const buf = h("select.input", { "aria-label": "Buffer", onchange: () => { setCfg({ buffer: +buf.value }); refresh(); } }, [0, 5, 10, 15, 20, 30].map((v) => h("option", { value: v, selected: c.buffer === v }, v ? `${v} min spare` : "No spare time")));
    const dayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const days = h("div.chips.wrap", { role: "group", "aria-label": "Days" }, [1, 2, 3, 4, 5, 6, 0].map((d) => h("button.chip.sm" + (c.days.includes(d) ? ".on" : ""), { type: "button", "aria-pressed": String(c.days.includes(d)),
      onclick: () => { const cur = cfg().days; setCfg({ days: cur.includes(d) ? cur.filter((x) => x !== d) : cur.concat(d) }); renderForm(); refresh(); } }, dayNames[d])));
    const sw = (key, label, sub, onchange) => { const i = h("input", { type: "checkbox", checked: !!c[key], onchange: () => { setCfg({ [key]: i.checked }); onchange && onchange(i.checked); refresh(); } }); return h("label.fm-switchrow", h("span.grow", h("span", label), sub ? h("span.muted.small.block", sub) : null), h("span.switch", i, h("i"))); };
    clear(form).append(
      h("label.field", h("span", "Travel by"), sel),
      h("div.row.wrap.fm-gap", h("label.field.grow", h("span", "Arrive at work by"), work), h("label.field.grow", h("span", "Arrive home by (optional)"), home)),
      h("div.field", h("span", "On"), days),
      h("label.field", h("span", "Spare time"), buf),
      sw("weather", "Allow extra time for rain and snow", "Uses the Open-Meteo forecast where you are"),
      sw("auto", "Show travel times on the home screen", "Each time the map opens, your position and Home/Work are sent to the routing service"),
      sw("remind", "Remind me when it's time to leave", "Only while FreeMaps is open — there are no background notifications. Checks your route to Work with the routing service", async (on) => {
        if (on && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch {} }
      }),
      h("p.muted.small", "Travel times are typical times without live traffic. Set Home and Work from any place's Save button."));
  };
  const refresh = async () => {
    clear(out).append(loadingBox("Working out travel times…"));
    if (!(app.lastPos && app.lastPos())) { try { await app.locate({ quiet: true }); } catch {} }
    const infos = await Promise.all(["home", "work"].map(commuteInfo));
    if (!isCurrent()) return;
    clear(out);
    if (!infos.some((i) => i.place)) { out.append(h("div.empty", ico("work"), h("h3", "Set Home and Work"), h("p", "Open a place, tap Save and choose “Set as Home” or “Set as Work”."))); return; }
    for (const i of infos) {
      if (!i.place) continue;
      const label = i.kind === "home" ? "Home" : "Work";
      const sub = i.here ? "You're here" : i.needLocation ? "Location is off — turn it on for travel times" : i.error ? i.error : `${durText(i.duration)}${i.extra ? ` (+${Math.round(i.extra / 60)} min, ${i.why})` : ""}${i.leaveBy ? " · " + leaveText(i) : ""}`;
      out.append(h("div.fm-commcard", h("span.fm-qic", ico(i.kind)), h("div.grow", h("b", label), h("div.small", sub), h("div.muted.small.ellipsis", i.place.address || i.place.name)),
        ibtn("directions", `Directions to ${label}`, () => app.setDirections({ to: { ...i.place, name: label }, mode: cfg().mode }), "accent")));
    }
  };
  renderForm();
  refresh();
  return node;
}

// Reminder loop: checks every 30 s while the app is open.
let lastNotified = "";
export function initCommute() {
  const tick = async () => {
    const c = cfg();
    if (!c.remind || document.visibilityState !== "visible") return;
    const arrive = nextArrival(c.work, c.days);
    if (!arrive || arrive - Date.now() > 3 * 3600e3) return; // only in the 3 hours before
    const i = await commuteInfo("work");
    if (!i.leaveBy || i.here) return;
    const mins = (i.leaveBy - Date.now()) / 60000, key = arrive.toDateString() + c.work;
    if (mins <= c.before && mins > -15 && lastNotified !== key) {
      lastNotified = key;
      const msg = `Time to leave for work: ${durText(i.duration)} by ${api.MODES[c.mode].label.toLowerCase()} to arrive by ${fmt.clock(arrive)}${i.why ? ` (${i.why})` : ""}.`;
      toast(msg, { ms: 15000, action: "Directions", onAction: () => app.setDirections({ to: { ...i.place, name: "Work" }, mode: c.mode }) });
      try { if ("Notification" in window && Notification.permission === "granted") new Notification("FreeMaps", { body: msg, icon: "icon-192.png", tag: "commute" }); } catch {}
    }
  };
  setInterval(tick, 30e3);
  setTimeout(tick, 5000);
}
void errorBox;
