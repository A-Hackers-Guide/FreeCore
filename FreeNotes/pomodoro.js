// Focus timer (Pomodoro): work in focused blocks with short breaks, linked to
// a task. Finished focus blocks are logged on this device (state.pomo) and
// added to the task's "time spent"; #/focus shows reports per day and task.
// The running timer survives reloads (its end time is kept in prefs).
import { h, toast, haptic, dialog } from "../core/core.js";
import { state, prefs, saveMeta, saveTask, liveTasks } from "./store.js";
import { todayYmd, addDays, fmtDate, startOfWeek } from "./dates.js";
import { focusReport, fmtMins } from "./track.js";
import { ico, ibtn, btn, go, emptyState, plural } from "./ui.js";

const KEY = "focusTimer";
const get = () => prefs.get(KEY, null);
const set = (v) => { prefs.set(KEY, v); render(); };
const durations = () => ({ focus: prefs.get("focusMin", 25), short: prefs.get("breakMin", 5), long: prefs.get("longBreakMin", 15) });
let dockEl = null, tick = null;

export function startFocus(task = null, mins) {
  const d = durations();
  const m = mins || d.focus;
  set({ phase: "focus", mins: m, endAt: Date.now() + m * 60e3, startedAt: Date.now(), paused: null, taskId: task ? task.id : null, title: task ? task.title : "", list: task ? task.list || "" : "", count: (get() || {}).count || 0 });
  toast(task ? `Focus: “${task.title}” for ${m} min.` : `Focus for ${m} min.`);
  haptic("light");
}
export function stopFocus(logPartial = true) {
  const t = get();
  if (!t) return;
  if (logPartial && t.phase === "focus") {
    const done = Math.floor(((t.paused ? t.mins * 60e3 - t.paused : Date.now() - t.startedAt)) / 60e3);
    if (done >= 1) logSession(t, done);
  }
  set(null);
}
function pause() { const t = get(); if (!t || t.paused) return; set({ ...t, paused: Math.max(0, t.endAt - Date.now()) }); }
function resume() { const t = get(); if (!t || !t.paused) return; set({ ...t, endAt: Date.now() + t.paused, paused: null }); }

async function logSession(t, mins) {
  state.pomo = [...(state.pomo || []), { id: Math.random().toString(36).slice(2, 10), t: t.startedAt, d: todayYmd(), mins, taskId: t.taskId, title: t.title, list: t.list }];
  if (state.pomo.length > 20000) state.pomo = state.pomo.slice(-20000);
  await saveMeta("pomo");
  const task = t.taskId && state.tasks.get(t.taskId);
  if (task) { task.spent = (task.spent || 0) + mins; await saveTask(task, true); }
}
function chime() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach((at, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = [660, 880, 990][i];
      g.gain.setValueAtTime(0.0001, ac.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + 0.4);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + at); o.stop(ac.currentTime + at + 0.45);
    });
    setTimeout(() => ac.close(), 1500);
  } catch {}
}
function notify(text) {
  chime(); haptic("success");
  toast(text, { ms: 6000 });
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification("FreeNotes focus timer", { body: text, tag: "fn-focus", icon: "icon-192.png" }); } catch {}
}
async function finishPhase(t) {
  const d = durations();
  if (t.phase === "focus") {
    await logSession(t, t.mins);
    const count = (t.count || 0) + 1;
    const long = count % 4 === 0;
    const m = long ? d.long : d.short;
    notify(`Focus done${t.title ? ` on “${t.title}”` : ""}. Take a ${m}-minute break.`);
    set({ ...t, phase: "break", mins: m, endAt: Date.now() + m * 60e3, startedAt: Date.now(), paused: null, count });
  } else {
    notify("Break's over — ready for the next focus block?");
    set({ ...t, phase: "ready", endAt: null, paused: null });
  }
}

const left = (t) => (t.paused != null ? t.paused : Math.max(0, t.endAt - Date.now()));
const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

function render() {
  if (!dockEl) return;
  const t = get();
  clearInterval(tick); tick = null;
  if (!t) { dockEl.replaceChildren(); dockEl.hidden = true; document.title = document.title.replace(/^\(\d+:\d\d\) /, ""); return; }
  dockEl.hidden = false;
  const time = h("b.fd-time", { "aria-live": "off" });
  const ring = h("span.fd-ring");
  const update = () => {
    const cur = get();
    if (!cur) return render();
    if (cur.phase === "ready") { time.textContent = "Ready"; ring.style.setProperty("--p", 1); return; }
    const ms = left(cur);
    time.textContent = mmss(ms);
    ring.style.setProperty("--p", 1 - ms / (cur.mins * 60e3));
    document.title = `(${mmss(ms)}) ` + document.title.replace(/^\(\d+:\d\d\) /, "");
    if (ms <= 0 && cur.paused == null) { clearInterval(tick); finishPhase(cur); }
  };
  dockEl.replaceChildren(h("div.focus-dock", { class: "ph-" + t.phase, role: "timer", "aria-label": "Focus timer" },
    ring, h("span.fd-label.small", t.phase === "focus" ? "Focus" : t.phase === "break" ? "Break" : "Next?"), time,
    t.title ? h("a.fd-task.ellipsis.small", { href: "#/tasks/all", title: t.title }, t.title) : h("span.grow"),
    t.phase === "ready" ? btn("play", "Focus", () => startFocus(t.taskId ? state.tasks.get(t.taskId) : null), "primary sm") :
      t.paused != null ? ibtn("play", "Resume", resume) : ibtn("pause", "Pause", pause),
    t.phase === "break" ? ibtn("next", "Skip break", () => set({ ...t, phase: "ready", endAt: null, paused: null })) : null,
    ibtn("stats", "Focus report", () => go("#/focus")),
    ibtn("close", t.phase === "focus" ? "Stop (keeps the minutes done)" : "Close timer", () => stopFocus(true))));
  update();
  if (t.phase !== "ready" && t.paused == null) tick = setInterval(update, 1000);
}

export function mountFocusDock(dock) {
  dockEl = h("div.focus-dock-wrap", { hidden: true });
  dock.append(dockEl);
  render();
  addEventListener("storage", (e) => { if (e.key && e.key.endsWith(KEY)) render(); });
  // A timer that ended while the app was closed: log it now.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
}

export async function focusPicker() {
  const open = liveTasks().filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const d = durations();
  const sel = h("select.input", { "aria-label": "Task" }, h("option", { value: "" }, "No task — just focus"), open.slice(0, 200).map((t) => h("option", { value: t.id }, t.title + (t.due ? " · " + t.due : ""))));
  const mins = h("input.input", { type: "number", min: 1, max: 180, value: d.focus, "aria-label": "Minutes" });
  const v = await dialog({ title: "Start a focus block", body: h("div.stack", h("label.field", h("span", "Task"), sel), h("label.field", h("span", "Minutes"), mins),
    h("p.small.muted", `${d.focus}-minute focus, ${d.short}-minute breaks, a ${d.long}-minute break every 4th. Change the lengths on the Focus report page.`)),
    actions: [{ label: "Cancel", value: null }, { label: "Start", primary: true, value: "go" }] });
  if (v !== "go") return;
  startFocus(sel.value ? state.tasks.get(sel.value) : null, Math.max(1, Math.min(180, +mins.value || d.focus)));
}

/* ----------------------------------------------------------- report page */
export function focusPage(params, query) {
  const today = todayYmd();
  const range = query.r || "week";
  const from = range === "today" ? today : range === "month" ? addDays(today, -29) : range === "year" ? addDays(today, -364) : startOfWeek(today, prefs.get("weekStart", 1));
  const rep = focusReport(state.pomo || [], from, today);
  const max = Math.max(1, ...rep.perDay.map(([, m]) => m));
  const showDays = rep.perDay.slice(-31);
  const d = durations();
  const num = (key, label, def) => h("label.field", h("span", label), h("input.input", { type: "number", min: 1, max: 180, value: prefs.get(key, def), onchange: (e) => prefs.set(key, Math.max(1, Math.min(180, +e.target.value || def))) }));
  return h("div.page.focus-page",
    h("div.page-head", h("h1", "Focus"), h("span.grow"), btn("play", "Start focus", focusPicker, "primary sm")),
    h("div.seg", { role: "group", "aria-label": "Range" }, [["today", "Today"], ["week", "This week"], ["month", "30 days"], ["year", "Year"]].map(([v, l]) => h("a", { href: "#/focus?r=" + v, class: v === range ? "on" : "", "aria-pressed": String(v === range) }, l))),
    h("div.stat-cards",
      h("div.card.stat", h("b", fmtMins(rep.total)), h("span.small.muted", "focused")),
      h("div.card.stat", h("b", String(rep.sessions)), h("span.small.muted", plural(rep.sessions, "session").replace(/^\d+ /, ""))),
      h("div.card.stat", h("b", rep.sessions ? fmtMins(rep.total / rep.sessions) : "—"), h("span.small.muted", "per session"))),
    rep.total ? h("div.card.focus-chart", { role: "img", "aria-label": "Minutes per day" }, showDays.map(([day, m]) => h("div.fc-col", { title: `${fmtDate(day)}: ${fmtMins(m)}` },
      h("span.fc-bar", { style: { height: Math.round((m / max) * 100) + "%" } }), h("span.fc-lbl.small.muted", showDays.length <= 7 ? fmtDate(day, { weekday: "short" }) : day.slice(8))))) :
      emptyState("timer", "No focus time yet", "Start a focus block from here, the command palette (Ctrl+K → “Focus”) or a task's menu."),
    rep.byTask.length ? h("section", h("h2.group-title", "By task"), h("div.list", rep.byTask.map((x) => h("div.item",
      h("div.meta", h("div.title", x.title), h("div.sub", plural(x.sessions, "session"))), h("b.small", fmtMins(x.mins)))))) : null,
    rep.byList.length ? h("section", h("h2.group-title", "By list"), h("div.list", rep.byList.map(([l, m]) => h("div.item", h("div.meta", h("div.title", "@" + l)), h("b.small", fmtMins(m)))))) : null,
    h("details.card", h("summary", "Timer lengths"), h("div.row.wrap", num("focusMin", "Focus (min)", 25), num("breakMin", "Short break", 5), num("longBreakMin", "Long break", 15))),
    h("p.small.muted", `Default: ${d.focus} / ${d.short} / ${d.long} minutes. Everything is logged on this device only.`));
}
