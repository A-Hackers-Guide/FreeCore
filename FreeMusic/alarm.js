// Alarm clock: wakes you with a station, playlist or your liked songs at a
// set time, fading the volume in. Works while FreeMusic stays open (the
// screen is kept awake while an alarm is set, where the browser allows it).
import { h, icon, clear, toast, fmt, keepAwake, dialog } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile, favStations, liked, stationTrack, history as hist } from "./store.js";
import { playlists } from "./library.js";
import { btn, go } from "./ui.js";
import { cleanAlarm } from "./safety.js";

// store "alarm": { on, time: "07:00", days: [0-6] (empty = every day), source: "fav:<uuid>" | "pl:<id>" | "liked" | "resume", fade: seconds, lastFired,
//   snooze: minutes, snoozeUntil: ms (0 = not snoozed) }
// The stored alarm may come from a backup: checked (safety.js cleanAlarm) so a
// bad time or day list can't throw at start-up.
const get = () => cleanAlarm(store.get("alarm", {}));
const save = (a) => { store.set("alarm", a); emit("alarm", a); arm(); };

function nextFire(a, from = new Date()) {
  const [hh, mm] = a.time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(hh, mm, 0, 0);
    if (d <= from) continue;
    if (a.days.length && !a.days.includes(d.getDay())) continue;
    return d;
  }
  return null;
}

let timer = null;
export function arm() {
  clearInterval(timer);
  const a = get();
  keepAwake(a.on || !!a.snoozeUntil, "alarm");
  if (!a.on && !a.snoozeUntil) return;
  timer = setInterval(() => {
    const al = get();
    if (al.snoozeUntil && Date.now() >= al.snoozeUntil) { fire({ ...al, snoozeUntil: 0 }); return; }
    if (!al.on) { if (!al.snoozeUntil) clearInterval(timer); return; }
    keepAwake(true, "alarm"); // re-assert: other views may have released it
    const now = new Date();
    const [hh, mm] = al.time.split(":").map(Number);
    const due = new Date(now); due.setHours(hh, mm, 0, 0);
    const today = !al.days.length || al.days.includes(now.getDay());
    if (today && now >= due && now - due < 5 * 60e3 && (al.lastFired || 0) < due.getTime()) fire(al);
  }, 10000);
}

// The alarm that is ringing now (fade-in running, dialog open).
let ringing = null;
function stopFade() { if (ringing) { clearInterval(ringing.step); ringing.step = null; } }
export const isRinging = () => !!ringing;
export function stopAlarm() {
  if (!ringing) return false;
  const r = ringing; ringing = null;
  clearInterval(r.step); P.pause(); P.setVolume(r.target);
  if (r.closeDialog) r.closeDialog();
  return true;
}
export function snoozeAlarm() {
  const a = get();
  const r = ringing;
  if (r) { ringing = null; clearInterval(r.step); P.pause(); P.setVolume(r.target); if (r.closeDialog) r.closeDialog(); }
  const min = a.snooze || 9;
  save({ ...a, snoozeUntil: Date.now() + min * 60000 });
  toast(`Snoozed for ${min} minutes.`, { action: "Cancel", onAction: () => save({ ...get(), snoozeUntil: 0 }) });
}

async function fire(a) {
  const once = !a.days.length && a.once;
  save({ ...a, lastFired: Date.now(), snoozeUntil: 0, on: once ? false : a.on });
  if (ringing) stopFade();
  const target = ringing ? ringing.target : Math.max(0.3, P.player.volume || 0.8);
  P.setVolume(0.05);
  let tracks = null;
  if (a.source.startsWith("fav:")) { const s = favStations.all().find((x) => x.stationuuid === a.source.slice(4)); if (s) tracks = [stationTrack(s)]; }
  else if (a.source.startsWith("pl:")) { const p = await playlists.get(a.source.slice(3)); if (p && p.tracks.length) tracks = p.tracks; }
  else if (a.source === "liked" && liked.all().length) tracks = liked.all();
  if (tracks) P.setQueue(tracks, 0, { keepOrder: tracks[0].kind === "radio", shuffle: tracks[0].kind !== "radio" ? true : undefined });
  else if (P.player.current) P.play();
  else { const s = hist.stations()[0] || favStations.all()[0]; if (s) P.setQueue([stationTrack(s)], 0, { keepOrder: true }); }
  // Fade in over `fade` seconds. Touching the volume yourself (or pausing)
  // ends the fade, so it never fights you.
  const t0 = Date.now(), dur = (a.fade || 60) * 1000;
  let mine = 0.05;
  const r = ringing = { target, step: null, closeDialog: null };
  r.step = setInterval(() => {
    if (Math.abs(P.player.volume - mine) > 0.02 || (!P.player.playing && !P.player.buffering && Date.now() - t0 > 8000)) { stopFade(); return; }
    const k = Math.min(1, (Date.now() - t0) / dur);
    mine = 0.05 + (target - 0.05) * k;
    P.setVolume(mine);
    if (k >= 1) stopFade();
  }, 1000);
  go("#/now");
  const choice = await dialog({
    title: "Good morning!",
    body: h("p.alarm-ring", `It's ${fmt.clock(new Date())}. Your alarm is playing.`),
    actions: [{ label: `Snooze ${a.snooze || 9} min`, value: "snooze" }, { label: "Stop", value: "stop", primary: true }, { label: "Keep playing", value: "keep" }],
    sheet: false,
    onOpen: (_, close) => { r.closeDialog = () => close("closed"); },
  });
  if (ringing !== r) return; // handled elsewhere (command, another alarm)
  r.closeDialog = null;
  if (choice === "snooze") snoozeAlarm();
  else if (choice === "stop") stopAlarm();
  else { ringing = null; } // keep playing: the fade-in carries on to its end
}

export function alarmPage() {
  const page = h("div.page.alarm-page");
  const render = async () => {
    const a = get();
    const pls = await playlists.all();
    const favs = favStations.all();
    const time = h("input.input.alarm-time", { type: "time", value: a.time, "aria-label": "Alarm time", onchange: (e) => save({ ...get(), time: e.target.value || "07:00", lastFired: 0 }) });
    const onSw = h("input", { type: "checkbox", checked: a.on, "aria-label": "Alarm on", onchange: (e) => save({ ...get(), on: e.target.checked, lastFired: 0 }) });
    const src = h("select.input", { "aria-label": "Wake up to", onchange: (e) => save({ ...get(), source: e.target.value }) },
      h("option", { value: "resume", selected: a.source === "resume" }, "Whatever was playing last"),
      h("option", { value: "liked", selected: a.source === "liked" }, "Liked songs (shuffled)"),
      favs.length ? h("optgroup", { label: "Your stations" }, favs.map((s) => h("option", { value: "fav:" + s.stationuuid, selected: a.source === "fav:" + s.stationuuid }, s.name))) : null,
      pls.length ? h("optgroup", { label: "Playlists" }, pls.map((p) => h("option", { value: "pl:" + p.id, selected: a.source === "pl:" + p.id }, p.name))) : null);
    const DAYS = [1, 2, 3, 4, 5, 6, 0];
    const dayName = (d) => new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: "short" });
    const days = h("div.chips.wrap", { role: "group", "aria-label": "Repeat on" }, DAYS.map((d) => h("button.chip" + (a.days.includes(d) ? ".on" : ""), {
      type: "button", "aria-pressed": String(a.days.includes(d)),
      onclick: () => { const cur = get(); const set = new Set(cur.days); set.has(d) ? set.delete(d) : set.add(d); save({ ...cur, days: [...set] }); },
    }, dayName(d))));
    const fade = h("select.input", { "aria-label": "Fade in", onchange: (e) => save({ ...get(), fade: +e.target.value }) },
      [[15, "15 seconds"], [30, "30 seconds"], [60, "1 minute"], [120, "2 minutes"], [300, "5 minutes"]].map(([v, l]) => h("option", { value: v, selected: a.fade === v }, l)));
    const snooze = h("select.input", { "aria-label": "Snooze length", onchange: (e) => save({ ...get(), snooze: +e.target.value }) },
      [5, 9, 10, 15, 20].map((v) => h("option", { value: v, selected: (a.snooze || 9) === v }, `${v} minutes`)));
    const nf = a.on && nextFire(a);
    clear(page).append(
      h("div.page-head", h("h1", "Alarm clock")),
      h("div.card.alarm-card",
        h("div.row", time, h("span.grow"), h("label.row", h("span", a.on ? "On" : "Off"), h("span.switch", onSw, h("i")))),
        h("p.muted", nf ? `Rings ${nf.toLocaleDateString(undefined, { weekday: "long" })} at ${fmt.clock(nf)}.` : "Off."),
        h("label.field", h("span", "Wake up to"), src),
        h("label.field", h("span", "Repeat on (none selected = every day)"), days),
        h("label.field", h("span", "Fade in"), fade),
        h("label.field", h("span", "Snooze"), snooze),
        a.snoozeUntil ? h("p.muted", `Snoozed until ${fmt.clock(new Date(a.snoozeUntil))}. `, h("button.linkish", { type: "button", onclick: () => save({ ...get(), snoozeUntil: 0 }) }, "Cancel snooze")) : null,
        h("div.row.wrap", btn("play", "Test it now", () => fire({ ...get(), lastFired: 0 }), "ghost sm"))),
      h("p.note.small", h("span", { html: icon("info") }), "Keep FreeMusic open with the device plugged in: web apps can't wake a sleeping device. While an alarm is set, FreeMusic keeps the screen on where your browser allows it."));
  };
  render();
  onWhile(page, "alarm", render);
  return page;
}
