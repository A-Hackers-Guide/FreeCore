// Other screens: daily notes (ensureDaily / openDaily), global search across
// notes/tasks/events, the watch checklist, and reminders (Notification API
// while the app is open + missed ones on open). The graph is in graph.js.
import { h, toast, debounce, setBadge, haptic } from "../core/core.js";
import { state, prefs, newNote, saveNote, noteTitle, liveNotes, liveTasks, completeTask } from "./store.js";
import { todayYmd, addDays, parseYmd, fmtDate, fmtTime, relDay, at } from "./dates.js";
import { ico, go, emptyState, highlight, snippet, plural } from "./ui.js";
import { searchNotes, plainOf } from "./notecache.js";
import { allTemplates, fillAsync } from "./templates.js";
import { instances, editEvent } from "./calendar.js";
import { openTask, taskRow } from "./tasks.js";
import { unfinishedItems, addCarried, previousDaily } from "./rollover.js";

/* ---------------------------------------------------------------- journal */
// The journal entry for a day, made from the journal template if there isn't one yet.
export async function ensureDaily(d = todayYmd()) {
  let n = liveNotes().find((x) => x.daily === d);
  if (!n) {
    const tpl = allTemplates().find((t) => t.id === prefs.get("journalTpl", "b:journal")) || allTemplates().find((t) => t.id === "b:journal");
    const x = (await fillAsync(tpl, { date: parseYmd(d) })) || { title: "", body: "" };
    n = newNote({ title: x.title, body: x.body, daily: d, folder: "Journal" });
    // Round 6: carry unfinished to-dos from the latest earlier entry into today's
    let carried = 0, prev = null;
    if (prefs.get("rollover", true) && d === todayYmd()) {
      prev = previousDaily(liveNotes(), d);
      if (prev && !prev.locked) {
        const r = addCarried(n.body, unfinishedItems(prev.body), { from: noteTitle(prev) });
        if (r.added) { n.body = r.body; n.rolledFrom = prev.daily; carried = r.added; }
      }
    }
    await saveNote(n);
    if (carried) toast(`Carried ${plural(carried, "unfinished item")} over from ${fmtDate(prev.daily)}.`, { action: "Settings", onAction: () => rolloverSettings() });
  }
  return n;
}
// Carry unfinished items into today's entry by hand (also for an entry that already exists).
export async function carryOverNow() {
  const today = todayYmd();
  const prev = previousDaily(liveNotes(), today);
  if (!prev) { toast("There's no earlier journal entry to carry items from."); return; }
  if (prev.locked) { toast("The previous journal entry is locked."); return; }
  const items = unfinishedItems(prev.body);
  if (!items.length) { toast(`No unfinished items in ${fmtDate(prev.daily)}.`); return; }
  let n = liveNotes().find((x) => x.daily === today);
  if (!n) { n = await ensureDaily(today); if (n.rolledFrom) { go("#/note/" + n.id); return; } }
  if (n.locked) { toast("Today's journal entry is locked."); return; }
  const r = addCarried(n.body, items, { from: noteTitle(prev) });
  if (r.added) { n.body = r.body; n.rolledFrom = prev.daily; await saveNote(n); }
  toast(r.added ? `Carried ${plural(r.added, "unfinished item")} into today's entry.` : "Those items are already in today's entry.", { action: "Open", onAction: () => go("#/note/" + n.id) });
}
export async function rolloverSettings() {
  const on = !prefs.get("rollover", true);
  prefs.set("rollover", on);
  toast(on ? "Unfinished to-dos will carry over to each new journal entry." : "Unfinished to-dos stay where they are.");
}
export async function openDaily(d = todayYmd()) {
  const n = await ensureDaily(d);
  go("#/note/" + n.id);
}
// The journal page itself lives in journal.js.

// The graph screen lives in graph.js (loaded on demand).

/* ----------------------------------------------------------------- search */
export function searchPage(params, query) {
  const input = h("input.input", { type: "search", placeholder: "Search notes, tasks and events", value: query.q || "", "aria-label": "Search everything", id: "global-search", autocomplete: "off" });
  const out = h("div.search-results");
  const run = () => {
    const q = input.value.trim();
    history.replaceState(null, "", "#/search" + (q ? "?q=" + encodeURIComponent(q) : ""));
    if (!q) { out.replaceChildren(h("p.muted", "Type to search. Tips: #tag finds tagged notes; all words must match.")); return; }
    const all = searchNotes(liveNotes(), q), notes = all.slice(0, 50);
    const words = q.toLowerCase().split(/\s+/);
    const tasks = liveTasks().filter((t) => words.every((w) => (t.title + " " + (t.notes || "") + " " + (t.tags || []).map((x) => "#" + x).join(" ") + " @" + t.list).toLowerCase().includes(w))).slice(0, 50);
    const events = [...state.events.values()].filter((e) => words.every((w) => (e.title + " " + (e.notes || "") + " " + (e.location || "") + " " + (e.category || "")).toLowerCase().includes(w))).slice(0, 50);
    const locked = liveNotes().filter((n) => n.locked).length;
    out.setAttribute("aria-busy", "false");
    status.textContent = `${plural(all.length, "note")}, ${plural(tasks.length, "task")}, ${plural(events.length, "event")} found.`;
    out.replaceChildren(
      notes.length ? h("section", h("h2.group-title", "Notes ", h("span.small.muted", all.length > notes.length ? `50 of ${all.length}` : String(notes.length))), h("div.list", notes.map((n) => h("a.item", { href: "#/note/" + n.id },
        h("div.meta", h("div.title", highlight(noteTitle(n), q)), h("div.sub", n.locked ? "Locked" : highlight(snippet(plainOf(n), q, 160), q))),
        n.archived ? h("span.badge", "Archived") : null)))) : null,
      tasks.length ? h("section", h("h2.group-title", "Tasks ", h("span.small.muted", String(tasks.length))), h("div.task-list", tasks.map((t) => taskRow(t, { draggable: false })))) : null,
      events.length ? h("section", h("h2.group-title", "Events ", h("span.small.muted", String(events.length))), h("div.list", events.map((e) => h("button.item", { type: "button", onclick: () => editEvent(e) },
        h("div.meta", h("div.title", highlight(e.title, q)), h("div.sub", fmtDate(e.start) + (e.startTime && !e.allDay ? " " + fmtTime(e.startTime) : "") + (e.location ? " · " + e.location : ""))))))) : null,
      !notes.length && !tasks.length && !events.length ? emptyState("search", "No results", `Nothing matches “${q}”.`) : null,
      locked ? h("p.small.muted", `${plural(locked, "locked note")} not searched.`) : null);
  };
  // results count for screen readers (the results list itself isn't a live region)
  const status = h("p.sr-only", { role: "status", "aria-live": "polite" });
  input.addEventListener("input", debounce(run, 120));
  run();
  setTimeout(() => input.focus(), 50);
  return h("div.page.search-page", h("div.page-head", h("h1", "Search")), h("div.search", h("span", { html: ico("search"), style: "display:contents" }), input), status, out);
}

/* ------------------------------------------------------------------ watch */
// Watches get a single big checklist: today's (and overdue) open tasks.
export function watchPage() {
  const today = todayYmd();
  const tasks = liveTasks().filter((t) => !t.done && t.due && t.due <= today).sort((a, b) => (a.time || "99").localeCompare(b.time || "99") || b.priority - a.priority);
  const list = h("div.watch-list", tasks.map((t) => h("button.watch-item", { type: "button", onclick: async (e) => { e.currentTarget.classList.add("done"); haptic("success"); await completeTask(t, true); } },
    h("span.t-check", { html: ico("check") }), h("span", t.title))));
  return h("div.page.watch-page", h("h1", "Today"), tasks.length ? list : h("p.center.muted", "All done ✓"));
}

/* -------------------------------------------------------------- reminders */
const NOTIF_TAG = "freenotes-";
// Only one tab checks reminders (see startReminders); it tells the other open
// tabs too, so the in-app reminder shows wherever you are looking.
const remindBC = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("freenotes-remind") : null;
const openTarget = (to) => { if (!to) return; if (to.task) { const t = state.tasks.get(to.task); if (t) openTask(t); } else if (to.hash) go(to.hash); };
if (remindBC) remindBC.onmessage = ({ data }) => {
  if (!data || !data.title) return;
  toast(`🔔 ${data.title}${data.body ? " — " + data.body : ""}`, { id: "fn-remind-" + data.tag, ms: 10000, action: "Open", onAction: () => openTarget(data.to) });
};
function notify(title, body, tag, onClick, to) {
  toast(`🔔 ${title}${body ? " — " + body : ""}`, { id: "fn-remind-" + tag, ms: 10000, action: "Open", onAction: onClick });
  try { remindBC && remindBC.postMessage({ title, body, tag, to }); } catch {}
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, { body, tag: NOTIF_TAG + tag, icon: "icon-192.png", badge: "icon-192.png" });
    n.onclick = () => { focus(); onClick && onClick(); n.close(); };
  } catch {
    navigator.serviceWorker?.ready.then((reg) => reg.showNotification(title, { body, tag: NOTIF_TAG + tag, icon: "icon-192.png" })).catch(() => {});
  }
}
export async function askNotifications() {
  if (!("Notification" in window)) { toast("This browser can't show notifications. Reminders appear inside FreeNotes instead."); return; }
  if (Notification.permission === "granted") { toast("Notifications are on."); return; }
  const r = await Notification.requestPermission();
  toast(r === "granted" ? "Reminders will pop up while FreeNotes is open." : "Notifications are off. Reminders still appear inside FreeNotes.");
}
function dueTasks(now) {
  const out = [];
  for (const t of liveTasks()) {
    if (t.done || !t.due || t.remind == null) continue;
    const when = at(t.due, t.time || "09:00").getTime() - (t.remind || 0) * 60000;
    if (when <= now && t.reminded !== t.due + (t.time || "")) out.push({ t, when });
  }
  return out;
}
function dueEvents(now) {
  const out = [];
  // look as far ahead as the longest reminder lead time (was always just tomorrow)
  let lead = 0;
  for (const e of state.events.values()) if (e.remind > lead) lead = e.remind;
  const today = todayYmd(), until = addDays(today, 1 + Math.min(31, Math.ceil(lead / 1440)));
  for (const x of instances(addDays(today, -1), until)) {
    const e = x.ev;
    if (e.remind == null) continue;
    const when = at(x.date, e.allDay ? "09:00" : e.startTime || "09:00").getTime() - (e.remind || 0) * 60000;
    const key = x.date + (e.startTime || "");
    if (when <= now && when > now - 36 * 3600000 && !(e.reminded || []).includes(key)) out.push({ e, key, when, date: x.date });
  }
  return out;
}
let started = false;
// With FreeNotes open in two tabs (or the app + a tab) each reminder used to
// fire twice. Only the tab holding the "freenotes-reminders" Web Lock checks;
// when it closes, another open tab takes over.
export function startReminders() {
  if (started) return;
  started = true;
  if (navigator.locks && navigator.locks.request) {
    navigator.locks.request("freenotes-reminders", () => new Promise(() => runReminders())).catch(() => runReminders());
  } else runReminders();
}
let reminderTimer = 0;
function runReminders() {
  if (reminderTimer) return;
  let busy = false;
  const check = async (first) => {
    if (busy) return;
    busy = true;
    try { await checkOnce(first); } catch (e) { console.error(e); } finally { busy = false; }
  };
  const checkOnce = async (first) => {
    const now = Date.now();
    const { saveTask, saveEvent } = await import("./store.js");
    const tasks = dueTasks(now), events = dueEvents(now);
    const missed = first ? [...tasks.filter((x) => x.when < now - 120000), ...events.filter((x) => x.when < now - 120000)] : [];
    if (first && missed.length > 1) {
      notify(`${plural(missed.length, "missed reminder")}`, missed.slice(0, 3).map((x) => (x.t || x.e).title).join(", "), "missed", () => go("#/tasks/today"), { hash: "#/tasks/today" });
    }
    for (const x of tasks) {
      if (!(first && missed.length > 1)) notify(x.t.title, (x.t.time ? fmtTime(x.t.time) + " · " : "") + relDay(x.t.due) + (first && x.when < now - 120000 ? " (missed)" : ""), x.t.id, () => openTask(x.t), { task: x.t.id });
      x.t.reminded = x.t.due + (x.t.time || "");
      await saveTask(x.t, true);
    }
    for (const x of events) {
      if (!(first && missed.length > 1)) notify(x.e.title, (x.e.allDay ? "All day" : fmtTime(x.e.startTime)) + " · " + relDay(x.date) + (x.e.location ? " · " + x.e.location : ""), x.e.id + x.key, () => go(`#/calendar/day?d=${x.date}`), { hash: `#/calendar/day?d=${x.date}` });
      x.e.reminded = [...(x.e.reminded || []).slice(-20), x.key];
      await saveEvent(x.e);
    }
    // Badge: open tasks due today or overdue.
    const today = todayYmd();
    setBadge(liveTasks().filter((t) => !t.done && t.due && t.due <= today).length);
  };
  check(true);
  reminderTimer = setInterval(() => check(false), 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(false); });
}
