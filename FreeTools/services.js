// Background services that keep running whichever tool is on screen:
// timers, the focus-timer cycle and alarms. State is saved in IndexedDB with
// absolute end times, so a reload (or a tab put to sleep) never loses time.
import { h, keepAwake, setBadge, dialog, closeTopDialog, haptic } from "../core/core.js";
import { saved, prefs } from "./data.js";
import { ring, audio } from "./ui.js";
import { clock } from "./lib/datemath.js";
import { cleanSessions, bumpSessions, sessionsOn } from "./lib/study5.js";

export const state = { timers: [], alarms: [], pomo: null };
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const emit = () => subs.forEach((f) => { try { f(); } catch {} });

export const POMO_DEFAULT = { focus: 25, short: 5, long: 15, every: 4, auto: true, sound: "bell", phase: "focus", round: 1, endAt: null, left: 25 * 60000, sessions: {} };

export async function initServices() {
  state.timers = await saved.get("timers", []);
  state.alarms = await saved.get("alarms", []);
  state.pomo = { ...POMO_DEFAULT, ...(await saved.get("pomodoro", {})) };
  state.pomo.sessions = cleanSessions(state.pomo.sessions); // finished focus sessions per day
  // Timers that finished while FreeTools was closed.
  const now = Date.now();
  const missed = state.timers.filter((t) => t.endAt && t.endAt <= now);
  for (const t of missed) { t.endAt = null; t.left = 0; t.done = true; }
  if (missed.length) { saveTimers(); setTimeout(() => missed.forEach((t) => notify(`Timer "${t.name}" finished`, `It ended at ${new Date(t.doneAt || now).toLocaleTimeString()} while FreeTools was closed.`, null)), 800); }
  setInterval(tick, 250);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
  updateAwake();
}

/* ------------------------------------------------------------------ timers */
export const saveTimers = () => { saved.set("timers", state.timers); updateAwake(); emit(); };
export function addTimer({ name, dur, sound = "chime", start = true }) {
  const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || "Timer", dur, left: dur, endAt: null, sound, done: false };
  state.timers.push(t);
  if (start) startTimer(t); else saveTimers();
  return t;
}
export function startTimer(t) { audio(); if (t.left <= 0) t.left = t.dur; t.endAt = Date.now() + t.left; t.done = false; saveTimers(); }
export function pauseTimer(t) { if (!t.endAt) return; t.left = Math.max(0, t.endAt - Date.now()); t.endAt = null; saveTimers(); }
export function resetTimer(t) { t.endAt = null; t.left = t.dur; t.done = false; saveTimers(); }
export function removeTimer(t) { state.timers = state.timers.filter((x) => x !== t); saveTimers(); }
export function addTime(t, ms) { if (t.endAt) t.endAt += ms; else t.left = Math.max(0, t.left + ms); t.done = false; saveTimers(); }
export const timeLeft = (t) => (t.endAt ? Math.max(0, t.endAt - Date.now()) : t.left);

/* ---------------------------------------------------------------- pomodoro */
export const savePomo = () => { saved.set("pomodoro", state.pomo); updateAwake(); emit(); };
const phaseLen = (p, phase = p.phase) => p[phase] * 60000;
export function pomoStart() { const p = state.pomo; audio(); if (p.left <= 0) p.left = phaseLen(p); p.endAt = Date.now() + p.left; savePomo(); }
export function pomoPause() { const p = state.pomo; if (!p.endAt) return; p.left = Math.max(0, p.endAt - Date.now()); p.endAt = null; savePomo(); }
export function pomoReset() { const p = state.pomo; p.phase = "focus"; p.round = 1; p.endAt = null; p.left = phaseLen(p); savePomo(); }
export function pomoSkip() { advancePomo(false); }
function advancePomo(rang) {
  const p = state.pomo;
  if (rang && p.phase === "focus") p.sessions = bumpSessions(p.sessions); // a focus session counts when it runs out, not when it is skipped
  if (p.phase === "focus") { p.phase = p.round % p.every === 0 ? "long" : "short"; }
  else { if (p.phase === "long" || p.phase === "short") p.round += 1; p.phase = "focus"; }
  p.left = phaseLen(p);
  p.endAt = rang && p.auto ? Date.now() + p.left : null;
  savePomo();
}
/** Focus sessions finished today (the count is kept per day). */
export const pomoToday = () => sessionsOn(state.pomo && state.pomo.sessions);
export const pomoLeft = () => { const p = state.pomo; return p.endAt ? Math.max(0, p.endAt - Date.now()) : p.left; };

/* ------------------------------------------------------------------ alarms */
export const saveAlarms = () => { saved.set("alarms", state.alarms); updateAwake(); emit(); };
const stamp = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}T${d.getHours()}:${d.getMinutes()}`;
export function nextAlarmTime(a, from = new Date()) {
  const [hh, mm] = a.time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, hh, mm);
    if (d <= from) continue;
    if (!a.days || !a.days.length || a.days.includes(d.getDay())) return d;
  }
  return null;
}

/* -------------------------------------------------------------- the ticker */
function tick() {
  const now = Date.now();
  let changed = false;
  for (const t of state.timers) {
    if (t.endAt && t.endAt <= now) {
      t.endAt = null; t.left = 0; t.done = true; t.doneAt = now; changed = true;
      alertRing(`⏲ ${t.name}`, `Your ${clock(t.dur)} timer is done.`, t.sound, [{ label: "+1 min", value: "plus" }], (v) => { if (v === "plus") { t.left = 60000; startTimer(t); } });
    }
  }
  if (changed) saveTimers();
  const p = state.pomo;
  if (p && p.endAt && p.endAt <= now) {
    const was = p.phase;
    advancePomo(true);
    alertRing(was === "focus" ? "🍅 Time for a break" : "🍅 Back to focus", was === "focus" ? `Round ${p.round} done. ${p.phase === "long" ? "Take a long break." : "Take a short break."}` : `Round ${p.round} starts${p.auto ? " now" : " when you're ready"}.`, p.sound, [], null, 12);
  }
  const d = new Date();
  for (const a of state.alarms) {
    const st = stamp(d);
    const due = a.on && a.lastRung !== st && ((a.snoozeUntil && now >= a.snoozeUntil) ||
      (!a.snoozeUntil && `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` === a.time && (!a.days || !a.days.length || a.days.includes(d.getDay()))));
    if (due) {
      a.lastRung = st; a.snoozeUntil = null;
      if (!a.days || !a.days.length) a.on = false; // one-off alarm
      saveAlarms();
      alertRing(`⏰ ${a.label || "Alarm"}`, `It's ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`, a.sound, [{ label: `Snooze ${a.snooze || 9} min`, value: "snooze" }], (v) => {
        if (v === "snooze") { a.on = true; a.snoozeUntil = Date.now() + (a.snooze || 9) * 60000; saveAlarms(); }
      }, 300);
    }
  }
  const running = state.timers.filter((t) => t.endAt).length + (p && p.endAt ? 1 : 0);
  if (running !== tick.lastBadge) { tick.lastBadge = running; setBadge(running); }
}

function updateAwake() {
  const busy = state.timers.some((t) => t.endAt) || (state.pomo && state.pomo.endAt);
  keepAwake(!!busy && prefs.get("awakeTimers", true), "timers");
  keepAwake(state.alarms.some((a) => a.on) && prefs.get("awakeAlarm", true), "alarm");
}

let ringing = 0;
function notify(title, body) {
  try {
    if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
      navigator.serviceWorker?.getRegistration().then((reg) => (reg ? reg.showNotification(title, { body, icon: "icon-192.png", tag: "freetools-" + title, renotify: true }) : new Notification(title, { body })))
        .catch(() => { try { new Notification(title, { body }); } catch {} });
    }
  } catch {}
}
function alertRing(title, text, sound, extra = [], onExtra, maxSec = 60) {
  notify(title, text);
  haptic("warn");
  const stop = ring(sound || "chime", { maxSec });
  ringing++;
  const prevTitle = document.title;
  document.title = "🔔 " + title.replace(/^\S+\s/, "");
  dialog({
    title, body: h("p.ring-text", text),
    actions: [...extra, { label: "Stop", value: "stop", primary: true }],
  }).then((v) => {
    stop(); ringing--;
    if (!ringing) document.title = prevTitle.startsWith("🔔") ? "FreeTools" : prevTitle;
    if (onExtra && v && v !== "stop") onExtra(v);
  });
}
export const dismissRinging = () => closeTopDialog();
export const isRinging = () => ringing > 0;
export async function askNotifications() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "default") return Notification.requestPermission();
  return Notification.permission;
}
