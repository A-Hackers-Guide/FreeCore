// Calendar: month / week / day / agenda views, events with colours and
// categories, repeating events, tasks with due dates, ICS import/export,
// drag to reschedule (mouse/pen) and move buttons (touch / TV remotes).
import { h, toast, menu, dialog, device, debounce, haptic, uid } from "../core/core.js";
import { state, prefs, on, newEvent, saveEvent, deleteEvent, liveTasks } from "./store.js";
import { occurrences, describeRule, PRESETS, presetRule, rulePreset } from "./recur.js";
import { todayYmd, addDays, addMonths, startOfWeek, startOfMonth, parseYmd, daysBetween, monthTitle, fmtDate, fmtTime, minutes, hhmm, relDay, pad } from "./dates.js";
import { ico, ibtn, btn, go, emptyState, EVENT_COLORS, PRIORITY } from "./ui.js";
import { customRule, openTask } from "./tasks.js";
import { importDialog, exportICS } from "./io.js";
import { parseQuickAdd } from "./nlp.js";
import { subEvents, manageSubscriptions, showSubEvent } from "./subs.js";
import { cleanIf } from "../core/clean.js";
import { freeSlots, slotText } from "./track.js";
import { tzOccurrence, detachOccurrence } from "./ics.js";
import { isPicking, returnCard, sendToMessenger, registerCommand, confirmDialog, actionsFor, publishSummary } from "../core/core.js";
import { eventCard, readInvite, inviteToEvent, whenText, eventActionCard, nextEventSummary } from "./msgcard.js";
import { appLockOn, isAppLocked, whenUnlocked } from "./applock.js";

/* ------------------------------------------------- FreeMessenger invites */
// An event goes out as a card (msgcard.js eventCard) whose link is
// #/calendar?add=…; opening it shows the event and saves nothing until
// "Add to my calendar". With the app lock on, nothing is offered for sending.
export const canSend = () => !appLockOn() && !isAppLocked();
export const sendLabel = (what = "") => (isPicking() ? `Send ${what}to chat` : `Send ${what}in FreeMessenger`);
export function sendCard(card) {
  if (!card || !canSend()) { if (!card) toast("This can't be sent."); return; }
  if (isPicking()) { if (!returnCard(card)) toast("Couldn't hand this back to FreeMessenger."); return; }
  sendToMessenger({ card });
}
// `e` may be an occurrence copy (instances()): its times are that occurrence's.
export const sendInvite = (e, occurrence) => sendCard(eventCard(e, { occurrence }));

// #/calendar?add=<invite>: show it (text only), save only after the user says so.
let inviteShown = "";
export async function openInvite(code) {
  if (code === inviteShown) return;
  inviteShown = code;
  await whenUnlocked(); // never over the app-lock screen
  const inv = readInvite(code);
  const leave = (d) => { inviteShown = ""; location.replace(d ? `#/calendar/agenda?d=${d}` : "#/calendar"); };
  if (!inv) { toast("This invite link is damaged or incomplete."); leave(); return; }
  const ev = inviteToEvent(inv);
  const same = [...state.events.values()].some((x) => x.title === ev.title && x.start === ev.start && (x.startTime || null) === ev.startTime);
  const timeLine = ev.allDay ? "All day" : `${fmtTime(ev.startTime)} – ${fmtTime(ev.endTime)}`;
  const body = h("div.stack.invite-view",
    h("p.small.muted", "Someone sent you an event. Nothing is saved unless you add it."),
    h("h3.invite-title", cleanIf(ev.title)),
    h("p", fmtDate(ev.start, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + (ev.end !== ev.start ? " – " + fmtDate(ev.end, { weekday: "short", month: "short", day: "numeric" }) : "")),
    h("p", timeLine),
    ev.location ? h("p", h("span", { html: ico("place"), style: "display:contents" }), " ", cleanIf(ev.location)) : null,
    ev.notes ? h("p.small.muted", `Sent as ${whenText(inv)} (${inv.tz}); shown in your time.`) : null,
    same ? h("p.small.warn-text", "You already have an event with this title at this time.") : null);
  const ok = await confirmDialog("Add to my calendar?", body, "Add to my calendar");
  if (!ok) { leave(); return; }
  const e = newEvent(ev);
  await saveEvent(e);
  toast(`Added “${e.title}” · ${relDay(e.start)}${e.startTime && !e.allDay ? " " + fmtTime(e.startTime) : ""}`);
  leave(e.start);
}

// #/calendar?new=<invite>: an event another Free app prepared (FreeMaps "Add to
// calendar as location", FreeWeather "Plan outdoor event", core/intents.js).
// Same fields and checks as an invite (readInvite); it opens in the event
// editor and is saved only if the user taps Save.
let draftShown = "";
export async function openDraft(code) {
  if (code === draftShown) return;
  draftShown = code;
  await whenUnlocked();
  const inv = readInvite(code);
  location.replace("#/calendar" + (inv ? "/agenda?d=" + inv.start.slice(0, 10) : ""));
  draftShown = "";
  if (!inv) { toast("This event link is damaged or incomplete."); return; }
  const ev = inviteToEvent(inv);
  if (!ev) return;
  await editEvent(newEvent({ ...ev, startTime: ev.startTime || "09:00", endTime: ev.endTime || "10:00" }));
}

// Other Free apps for an event with a place: "Directions" (FreeMaps) and
// "Weather that day" (FreeWeather, only within its 16-day forecast).
export const eventActions = (e) => actionsFor(eventActionCard(e)).filter((a) => a.id === "maps:directions" || a.id === "weather:day");

// The hub's Today strip: the next event (title, day and time only), never
// with the app lock on. Published on load and whenever events change.
export function publishNextEvent() {
  if (appLockOn()) { publishSummary("notes", []); return; }
  const today = todayYmd();
  try { publishSummary("notes", nextEventSummary(instances(today, addDays(today, 30)))); } catch {}
}

const HOUR = 48; // px per hour in week/day views
const weekStart = () => prefs.get("weekStart", 1);
const colorOf = (e) => e.color || (e.category ? catColor(e.category) : "var(--accent)");
function catColor(c) { let x = 0; for (const ch of c) x = (x * 31 + ch.charCodeAt(0)) | 0; return EVENT_COLORS[Math.abs(x) % EVENT_COLORS.length]; }

const clearTz = (e) => { delete e.tz; delete e.tzTime; delete e.tzShift; delete e.tzDur; };
// All event instances overlapping [from, to].
export function instances(from, to) {
  const out = [];
  for (const e of [...state.events.values(), ...subEvents()]) {
    const span = Math.max(0, daysBetween(e.start, e.end || e.start));
    for (const d of occurrences(e.recur, e.start, addDays(from, -span), to, { exdates: e.exdates || [] })) {
      // Round 6: a repeating event imported with a time zone gets each occurrence's own
      // offset; `ev` is then a copy with that occurrence's times (`_src` = the real event).
      const z = e.tz && e.recur ? tzOccurrence(e, d) : null;
      if (z && (z.startTime !== e.startTime || z.date !== d)) {
        if (z.end < from || z.date > to) continue;
        out.push({ ev: { ...e, startTime: z.startTime, endTime: z.endTime, _src: e }, date: z.date, end: z.end, rdate: d });
      } else out.push({ ev: e, date: d, end: addDays(d, span) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (!!b.ev.allDay - !!a.ev.allDay) || (a.ev.startTime || "").localeCompare(b.ev.startTime || ""));
}
const tasksBetween = (from, to) => liveTasks().filter((t) => t.due && t.due >= from && t.due <= to && (!t.done || prefs.get("calDone", false)));

export function calendarPage(params, query) {
  const mode = ["month", "week", "day", "agenda"].includes(params.mode) ? params.mode : prefs.get("calMode", device.form === "phone" ? "agenda" : "month");
  prefs.set("calMode", mode);
  let date = query.d || todayYmd();
  const page = h("div.page.cal-page", { dataset: { mode } });
  const title = h("h1.cal-title");
  const body = h("div.cal-body");
  const nav = (d) => go(`#/calendar/${mode}?d=${d}`);
  const step = (n) => nav(mode === "month" ? addMonths(date, n) : mode === "week" ? addDays(date, 7 * n) : mode === "day" ? addDays(date, n) : addDays(date, 30 * n));
  const modes = h("div.seg.cal-modes", { role: "group", "aria-label": "Calendar view" }, [["month", "Month"], ["week", "Week"], ["day", "Day"], ["agenda", "Agenda"]].map(([m, l]) =>
    h("a", { href: `#/calendar/${m}?d=${date}`, "aria-pressed": String(m === mode), class: m === mode ? "on" : "" }, l)));
  page.append(
    h("div.page-head.cal-head",
      h("div.row", ibtn("chevron", "Previous", () => step(-1), "flip"), ibtn("chevron", "Next", () => step(1)), btn(null, "Today", () => nav(todayYmd()), "ghost sm")),
      title, h("span.grow"), modes,
      ibtn("more", "Calendar options", (e) => menu(e, [
        { label: "Import .ics file", icon: "upload", onclick: importDialog },
        { label: "Export calendar (.ics)", icon: "download", onclick: () => exportICS() },
        { label: (prefs.get("calDone", false) ? "✓ " : "   ") + "Show completed tasks", onclick: () => { prefs.set("calDone", !prefs.get("calDone", false)); draw(); } },
        { label: (prefs.get("calTasks", true) ? "✓ " : "   ") + "Show tasks", onclick: () => { prefs.set("calTasks", !prefs.get("calTasks", true)); draw(); } },
        { label: "Week starts on " + (weekStart() === 1 ? "Sunday" : "Monday"), onclick: () => { prefs.set("weekStart", weekStart() === 1 ? 0 : 1); draw(); } },
        "-",
        { label: "Subscriptions (.ics by URL)…", icon: "sync", onclick: manageSubscriptions },
        { label: "Find free time…", icon: "timer", onclick: () => availabilityDialog(date) },
        { label: "Second time zone…", icon: "history", onclick: async () => { if (await pickTz2()) draw(); } },
      ])),
      btn("add", "Event", () => editEvent(newEvent({ start: date, end: date })), "primary sm")),
    body);
  const draw = () => {
    if (!page.isConnected && body.firstChild) return off();
    if (mode === "month") { title.textContent = monthTitle(date); body.replaceChildren(monthView(date)); }
    else if (mode === "week") {
      const s = startOfWeek(date, weekStart()), e = addDays(s, 6);
      title.textContent = s.slice(0, 7) === e.slice(0, 7) ? monthTitle(s) : `${fmtDate(s, { month: "short", day: "numeric" })} – ${fmtDate(e, { month: "short", day: "numeric" })}`;
      body.replaceChildren(timeGrid([...Array(7)].map((_, i) => addDays(s, i))));
    } else if (mode === "day") { title.textContent = fmtDate(date, { weekday: "long", month: "long", day: "numeric" }); body.replaceChildren(timeGrid([date])); }
    else { title.textContent = "From " + fmtDate(date, { month: "short", day: "numeric" }); body.replaceChildren(agendaView(date)); }
  };
  const redraw = debounce(draw, 40);
  const offs = [on("events", redraw), on("tasks", redraw)];
  const off = () => offs.forEach((f) => f());
  draw();
  // Keyboard: ← → move, t today, m/w/d/a views
  page.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select")) return;
    if (e.key === "PageUp") { e.preventDefault(); step(-1); }
    if (e.key === "PageDown") { e.preventDefault(); step(1); }
  });
  page.calStep = step;
  return page;
}

/* ------------------------------------------------------------------ month */
function monthView(date) {
  const first = startOfMonth(date);
  const gridStart = startOfWeek(first, weekStart());
  const gridEnd = addDays(gridStart, 41);
  const inst = instances(gridStart, gridEnd);
  const tasks = prefs.get("calTasks", true) ? tasksBetween(gridStart, gridEnd) : [];
  const today = todayYmd();
  const names = [...Array(7)].map((_, i) => parseYmd(addDays(gridStart, i)).toLocaleDateString(undefined, { weekday: device.form === "phone" ? "narrow" : "short" }));
  const grid = h("div.month", { role: "grid", "aria-label": monthTitle(date) }, names.map((n) => h("div.dow", { role: "columnheader" }, n)));
  for (let i = 0; i < 42; i++) {
    const d = addDays(gridStart, i);
    const evs = inst.filter((x) => x.date <= d && x.end >= d);
    const ts = tasks.filter((t) => t.due === d);
    const items = [...evs.map((x) => evChip(x, d)), ...ts.map((t) => taskChip(t))];
    const max = device.form === "phone" ? 2 : 3;
    const cell = h("div.mday", { role: "gridcell", class: (d.slice(0, 7) !== first.slice(0, 7) ? "other " : "") + (d === today ? "today" : ""), dataset: { date: d } },
      h("button.mnum", { type: "button", "aria-label": fmtDate(d, { weekday: "long", month: "long", day: "numeric" }) + (items.length ? `, ${items.length} items` : ""), onclick: () => go(`#/calendar/day?d=${d}`) }, String(parseYmd(d).getDate())),
      h("div.mitems", items.slice(0, max), items.length > max ? h("button.more-chip.small", { type: "button", onclick: () => go(`#/calendar/day?d=${d}`) }, `+${items.length - max} more`) : null));
    cell.addEventListener("dblclick", (e) => { if (!e.target.closest(".chip-ev, .chip-task")) editEvent(newEvent({ start: d, end: d })); });
    dropTarget(cell, (moved) => moveInstance(moved, d, null));
    grid.append(cell);
  }
  return h("div.month-wrap", grid, device.touch ? h("p.small.muted", "Tap a day to see it, or use + Event.") : h("p.small.muted", "Double-click a day to add an event. Drag events and tasks to move them."));
}
function evChip(x, d) {
  const e = x.ev;
  const multi = x.date !== x.end;
  const c = h("button.chip-ev", { type: "button", style: { "--ec": colorOf(e) }, class: e.allDay || multi ? "allday" : "", title: cleanIf(e.title + (e.location ? " · " + e.location : "")), draggable: device.touch ? null : "true",
    onclick: (ev) => { ev.stopPropagation(); editEvent(e, x.date, x.rdate); } },
    !e.allDay && e.startTime && d === x.date ? h("span.ev-time", fmtTime(e.startTime)) : null, h("span.ellipsis", cleanIf(e.title) || "(No title)"), e.recur ? h("span.ev-rep", { html: ico("repeat") }) : null);
  c.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/x-freeevent", JSON.stringify({ id: e.id, date: x.date, rdate: x.rdate || x.date })); ev.dataTransfer.effectAllowed = "move"; });
  return c;
}
function taskChip(t) {
  const c = h("button.chip-task", { type: "button", class: t.done ? "done" : "", style: { "--pc": PRIORITY[t.priority || 0].color }, title: "Task: " + t.title, draggable: device.touch ? null : "true", onclick: (e) => { e.stopPropagation(); openTask(t); } },
    h("span.tc-box", { html: t.done ? ico("check") : "" }), t.time ? h("span.ev-time", fmtTime(t.time)) : null, h("span.ellipsis", t.title));
  c.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/x-freetask-cal", t.id); ev.dataTransfer.effectAllowed = "move"; });
  return c;
}
function dropTarget(el, onEvent, time) {
  el.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-freeevent") || e.dataTransfer.types.includes("text/x-freetask-cal")) { e.preventDefault(); el.classList.add("drop"); } });
  el.addEventListener("dragleave", () => el.classList.remove("drop"));
  el.addEventListener("drop", async (e) => {
    el.classList.remove("drop");
    const ev = e.dataTransfer.getData("text/x-freeevent");
    const tk = e.dataTransfer.getData("text/x-freetask-cal");
    if (ev) { e.preventDefault(); onEvent(JSON.parse(ev)); }
    else if (tk) {
      e.preventDefault();
      const t = state.tasks.get(tk);
      if (t) { const { saveTask } = await import("./store.js"); t.due = el.dataset.date; if (time) t.time = time; t.reminded = null; await saveTask(t); toast("Task moved to " + relDay(t.due) + "."); }
    }
  });
}
// Move one occurrence (or a whole single event) to a new date/time. `date` is
// the day the occurrence is shown on, `rdate` the day its rule gives (they
// differ for a time-zone event in a DST week; round 7).
async function moveInstance({ id, date, rdate }, toDate, toTime) {
  const e = state.events.get(id);
  if (!e) return;
  const delta = daysBetween(date, toDate);
  const dur = e.startTime && e.endTime ? (minutes(e.endTime) - minutes(e.startTime)) + daysBetween(e.start, e.end) * 1440 : 60;
  const apply = (target, base) => {
    target.start = addDays(base.start, delta);
    target.end = addDays(base.end || base.start, delta);
    if (toTime && !target.allDay) {
      target.startTime = toTime;
      const endM = minutes(toTime) + dur;
      target.end = addDays(target.start, Math.floor(endM / 1440));
      target.endTime = hhmm(endM);
    }
  };
  if (e.recur) {
    const which = await dialog({ title: "Move repeating event", body: "Move only this occurrence, or the whole series?", actions: [{ label: "Cancel", value: null }, { label: "Whole series", value: "all" }, { label: "Only this one", value: "one", primary: true }] });
    if (!which) return;
    if (which === "one") {
      const { exdate, single } = detachOccurrence(e, rdate || date, toDate, toTime);
      e.exdates = [...new Set([...(e.exdates || []), exdate])];
      await saveEvent(e);
      single.id = uid();
      await saveEvent(single);
      haptic("success");
      return;
    }
  }
  if (!delta && !toTime) return;
  if (toTime) clearTz(e);
  apply(e, { start: e.start, end: e.end });
  await saveEvent(e);
  haptic("success");
  toast(`Moved “${e.title}” to ${relDay(toDate)}${toTime ? " " + fmtTime(toTime) : ""}.`);
}

/* -------------------------------------------------------------- week / day */
function layoutColumns(items) {
  // items: [{ s, e }] minutes; assigns .col and .cols for side-by-side overlaps
  items.sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], end = -1;
  const flush = () => { const cols = []; for (const it of cluster) { let c = cols.findIndex((last) => last <= it.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = it.e; it.col = c; } for (const it of cluster) it.cols = cols.length; cluster = []; };
  for (const it of items) { if (it.s >= end) { flush(); end = it.e; } else end = Math.max(end, it.e); cluster.push(it); }
  flush();
  return items;
}
function timeGrid(days) {
  const from = days[0], to = days[days.length - 1];
  const tz2 = prefs.get("tz2", "");
  const inst = instances(from, to);
  const tasks = prefs.get("calTasks", true) ? tasksBetween(from, to) : [];
  const today = todayYmd();
  const allDay = h("div.allday-row", tz2 ? h("div.gutter") : null, h("div.gutter.small.muted", "all-day"), days.map((d) => {
    const cell = h("div.allday-cell", { dataset: { date: d } },
      inst.filter((x) => (x.ev.allDay || !x.ev.startTime || x.date !== x.end) && x.date <= d && x.end >= d).map((x) => evChip(x, d)),
      tasks.filter((t) => t.due === d && !t.time).map(taskChip));
    dropTarget(cell, (m) => moveInstance(m, d, null));
    return cell;
  }));
  const head = h("div.tg-head", tz2 ? h("div.gutter.small.muted.tz-label", { title: tz2 }, tzShort(tz2)) : null, h("div.gutter"), days.map((d) => h("a.tg-day", { href: `#/calendar/day?d=${d}`, class: d === today ? "today" : "" },
    h("span.small.muted", parseYmd(d).toLocaleDateString(undefined, { weekday: "short" })), h("b", String(parseYmd(d).getDate())))));
  const hours = h("div.tg-hours", [...Array(24)].map((_, i) => h("div.tg-hour", { style: { height: HOUR + "px" } }, h("span.small.muted", i ? new Date(2000, 0, 1, i).toLocaleTimeString(undefined, { hour: "numeric" }) : ""))));
  const hours2 = tz2 ? h("div.tg-hours.tg-hours2", { title: "Times in " + tz2 }, [...Array(24)].map((_, i) => h("div.tg-hour", { style: { height: HOUR + "px" } }, h("span.small.muted", tzHour(from, i, tz2))))) : null;
  const cols = days.map((d) => {
    const col = h("div.tg-col", { dataset: { date: d }, class: d === today ? "today" : "", style: { height: HOUR * 24 + "px" } });
    const timed = inst.filter((x) => !x.ev.allDay && x.ev.startTime && x.date === x.end && x.date === d).map((x) => ({ x, s: minutes(x.ev.startTime), e: Math.max(minutes(x.ev.endTime || hhmm(minutes(x.ev.startTime) + 60)), minutes(x.ev.startTime) + 20) }));
    for (const it of layoutColumns(timed)) {
      const e = it.x.ev;
      const block = h("button.tg-ev", { type: "button", style: { top: (it.s / 60) * HOUR + "px", height: Math.max(20, ((it.e - it.s) / 60) * HOUR - 2) + "px", left: `calc(${(it.col / it.cols) * 100}% + 2px)`, width: `calc(${100 / it.cols}% - 4px)`, "--ec": colorOf(e) },
        title: cleanIf(`${e.title} · ${fmtTime(e.startTime)}–${fmtTime(e.endTime)}`), onclick: (ev) => { if (block.dataset.dragged) { delete block.dataset.dragged; return; } ev.stopPropagation(); editEvent(e, it.x.date, it.x.rdate); } },
        h("b.ellipsis", cleanIf(e.title) || "(No title)"), h("span.small", `${fmtTime(e.startTime)} – ${fmtTime(e.endTime)}`), e.location ? h("span.small.ellipsis", cleanIf(e.location)) : null);
      if (!device.touch) dragBlock(block, it.x, it.s);
      col.append(block);
    }
    for (const t of tasks.filter((t) => t.due === d && t.time)) {
      const m = minutes(t.time);
      col.append(h("button.tg-task", { type: "button", style: { top: (m / 60) * HOUR + "px", "--pc": PRIORITY[t.priority || 0].color, ...(t.est ? { height: Math.max(20, (t.est / 60) * HOUR - 2) + "px" } : {}) }, class: t.done ? "done" : "", title: "Task: " + t.title, onclick: () => openTask(t) },
        h("span.tc-box", { html: t.done ? ico("check") : "" }), h("span.ellipsis", t.title)));
    }
    if (d === today) {
      const now = new Date();
      col.append(h("div.now-line", { style: { top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR + "px" } }));
    }
    // click an empty slot → new 1-hour event there; drag → event covering the dragged range
    dragCreate(col, d);
    dropTarget(col, (mv) => moveInstance(mv, d, null));
    return col;
  });
  const scroller = h("div.tg-scroll", h("div.tg-grid", hours2, hours, cols));
  requestAnimationFrame(() => { scroller.scrollTop = HOUR * 7.5; });
  return h("div.timegrid", { class: tz2 ? "has-tz2" : "", style: { "--days": days.length }, "data-nav": "" }, head, allDay, scroller,
    device.touch ? null : h("p.small.muted", "Click or drag across empty time to add an event; drag an event to move it (snaps to 15 minutes)."));
}
// Pointer-drag a timed event to another time/day (mouse & pen).
function dragBlock(block, x, startMin) {
  block.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const grid = block.closest(".tg-grid");
    const y0 = e.clientY, x0 = e.clientX;
    let moved = false, target = null, newMin = startMin;
    const move = (ev) => {
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dy) < 5 && Math.abs(ev.clientX - x0) < 5) return;
      moved = true;
      block.classList.add("dragging");
      newMin = Math.max(0, Math.min(1440 - 15, Math.round((startMin + (dy / HOUR) * 60) / 15) * 15));
      block.style.top = (newMin / 60) * HOUR + "px";
      const cols = [...grid.querySelectorAll(".tg-col")];
      target = cols.find((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX < r.right; }) || target;
      cols.forEach((c) => c.classList.toggle("drop", c === target));
      block.querySelector(".small").textContent = fmtTime(hhmm(newMin));
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      grid.querySelectorAll(".drop").forEach((c) => c.classList.remove("drop"));
      if (!moved) return;
      block.dataset.dragged = "1";
      moveInstance({ id: x.ev.id, date: x.date, rdate: x.rdate || x.date }, target ? target.dataset.date : x.date, hhmm(newMin));
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  });
}

// Press on empty time and drag down (or up) to draw a new event (15-minute steps).
// A plain click/tap creates a one-hour event at the half hour.
function dragCreate(col, d) {
  col.addEventListener("pointerdown", (e) => {
    if (e.target !== col || e.button !== 0) return;
    const r = col.getBoundingClientRect();
    const minAt = (y) => Math.max(0, Math.min(1440, Math.round((((y - r.top) / HOUR) * 60) / 15) * 15));
    const m0 = minAt(e.clientY);
    const y0 = e.clientY;
    let ghost = null, a = m0, b = m0;
    const draw = () => { const s = Math.min(a, b), en = Math.max(a, b); Object.assign(ghost.style, { top: (s / 60) * HOUR + "px", height: Math.max(12, ((en - s) / 60) * HOUR) + "px" }); ghost.textContent = fmtTime(hhmm(s)) + " – " + fmtTime(hhmm(Math.min(en, 1439))); };
    const move = (ev) => {
      if (!ghost) { if (Math.abs(ev.clientY - y0) < 8) return; ghost = h("div.tg-ghost"); col.append(ghost); }
      if (ev.cancelable) ev.preventDefault();
      b = minAt(ev.clientY); draw();
    };
    const up = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel);
      if (ghost) {
        ghost.remove();
        const s = Math.min(a, b), en = Math.max(a, b);
        if (en - s >= 15) { editEvent(newEvent({ start: d, end: d, startTime: hhmm(s), endTime: hhmm(Math.min(en, 1439)) })); return; }
      }
      const m = Math.floor((m0 / 60) * 2) * 30;
      editEvent(newEvent({ start: d, end: d, startTime: hhmm(Math.min(m, 1380)), endTime: hhmm(Math.min(m + 60, 1439)) }));
    };
    const cancel = () => { ghost && ghost.remove(); ghost = null; removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); };
    addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
  });
}

/* --------------------------------------------------------- time zones */
// The hour label for local hour `i` on day `d` as shown in another time zone.
function tzHour(d, i, tz) {
  try {
    const dt = parseYmd(d); dt.setHours(i, 0, 0, 0);
    return dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz }).replace(/:00(?=\s|$)/, "");
  } catch { return ""; }
}
function tzShort(tz) {
  try { return new Intl.DateTimeFormat(undefined, { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value || tz; } catch { return tz; }
}
async function pickTz2() {
  let zones = [];
  try { zones = Intl.supportedValuesOf("timeZone"); } catch { zones = ["UTC", "Europe/London", "Europe/Paris", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Tokyo", "Asia/Kolkata", "Australia/Sydney"]; }
  const inp = h("input.input", { list: "fn-tzs", value: prefs.get("tz2", ""), placeholder: "e.g. Europe/London — empty to turn off", "aria-label": "Time zone" });
  const v = await dialog({ title: "Second time zone", body: h("div.stack", h("p.small.muted", "Shown as an extra column of hours in Week and Day views. Your device's own zone: " + Intl.DateTimeFormat().resolvedOptions().timeZone + "."), inp, h("datalist#fn-tzs", zones.map((z) => h("option", { value: z })))),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: () => inp.value.trim() || "-" }] });
  if (v == null) return false;
  if (v === "-") { prefs.set("tz2", ""); return true; }
  try { new Intl.DateTimeFormat(undefined, { timeZone: v }); } catch { toast("Unknown time zone: " + v); return false; }
  prefs.set("tz2", v);
  return true;
}

/* ------------------------------------------------------------ availability */
// Free time in working hours for the next days, from your events (and
// subscribed calendars). Copy it into a message to propose times.
export async function availabilityDialog(from = todayYmd()) {
  const start = h("input.input", { type: "time", value: prefs.get("workStart", "09:00"), "aria-label": "Day starts" });
  const end = h("input.input", { type: "time", value: prefs.get("workEnd", "17:00"), "aria-label": "Day ends" });
  const len = h("select.input", { "aria-label": "Shortest slot" }, [[30, "30 min"], [60, "1 hour"], [90, "1½ hours"], [120, "2 hours"]].map(([v, l]) => h("option", { value: v, selected: v === prefs.get("slotLen", 30) }, l)));
  const days = h("select.input", { "aria-label": "Days" }, [[5, "Next 5 days"], [7, "Next 7 days"], [14, "Next 14 days"]].map(([v, l]) => h("option", { value: v, selected: v === 7 }, l)));
  const weekends = h("input", { type: "checkbox", checked: prefs.get("slotWeekends", false) });
  const out = h("div.avail-list");
  let text = "";
  const calc = () => {
    prefs.set("workStart", start.value); prefs.set("workEnd", end.value); prefs.set("slotLen", +len.value); prefs.set("slotWeekends", weekends.checked);
    const n = +days.value, to = addDays(from, n - 1);
    const inst = instances(from, to);
    const lines = [];
    const rows = [];
    for (let i = 0; i < n; i++) {
      const d = addDays(from, i), wd = parseYmd(d).getDay();
      if (!weekends.checked && (wd === 0 || wd === 6)) continue;
      const busy = [];
      for (const x of inst) {
        if (x.date > d || x.end < d) continue;
        const e = x.ev;
        if (e.allDay || !e.startTime) { if (e.busy !== false && !e.readOnly) busy.push({ s: 0, e: 1440 }); continue; }
        const s = x.date === d ? minutes(e.startTime) : 0;
        const en = x.end === d ? minutes(e.endTime || hhmm(minutes(e.startTime) + 60)) : 1440;
        busy.push({ s, e: en });
      }
      let slots = freeSlots(busy, start.value || "09:00", end.value || "17:00", +len.value);
      if (d === todayYmd()) { const now = new Date(); const nm = now.getHours() * 60 + now.getMinutes(); slots = slots.map((x) => ({ s: Math.max(x.s, Math.ceil(nm / 15) * 15), e: x.e })).filter((x) => x.e - x.s >= +len.value); }
      const label = fmtDate(d, { weekday: "short", month: "short", day: "numeric" });
      rows.push(h("div.avail-day", h("b", label), slots.length ? h("div.row.wrap", slots.map((x) => h("button.chip", { type: "button", title: "Add an event here", onclick: () => editEvent(newEvent({ start: d, end: d, startTime: hhmm(x.s), endTime: hhmm(Math.min(x.e, x.s + 60)) })) }, slotText(x)))) : h("span.small.muted", "Busy")));
      if (slots.length) lines.push(`${label}: ${slots.map(slotText).join(", ")}`);
    }
    text = lines.join("\n");
    out.replaceChildren(...rows);
  };
  [start, end, len, days, weekends].forEach((x) => x.addEventListener("change", calc));
  calc();
  const v = await dialog({ title: "Find free time", wide: true, body: h("div.stack",
    h("div.row.wrap", h("label.field", h("span", "From"), start), h("label.field", h("span", "To"), end), h("label.field", h("span", "At least"), len), h("label.field", h("span", "Look at"), days)),
    h("label.row", h("span.switch", weekends, h("i")), "Include weekends"),
    out, h("p.small.muted", "Uses your events and subscribed calendars on this device. All-day events from subscriptions (holidays…) don't block time.")),
    actions: [{ label: "Close", value: null }, { label: "Copy as text", primary: true, value: "copy" }] });
  if (v === "copy") { try { await navigator.clipboard.writeText(text || "No free time found."); toast("Copied your free times."); } catch { toast("Couldn't copy — select the times and copy them yourself."); } }
}

/* ----------------------------------------------------------------- agenda */
function agendaView(from) {
  const to = addDays(from, 60);
  const inst = instances(from, to);
  const tasks = prefs.get("calTasks", true) ? tasksBetween(from, to) : [];
  const out = [];
  for (let i = 0; i <= 60; i++) {
    const d = addDays(from, i);
    const evs = inst.filter((x) => x.date <= d && x.end >= d);
    const ts = tasks.filter((t) => t.due === d);
    if (!evs.length && !ts.length) continue;
    out.push(h("section.ag-day", { class: d === todayYmd() ? "today" : "" },
      h("h2.group-title", relDay(d), h("span.small.muted", " " + fmtDate(d, { weekday: "short", month: "short", day: "numeric" }))),
      h("div.list", evs.map((x) => {
        const e = x.ev;
        const row = h("button.item.ag-item", { type: "button", onclick: () => editEvent(e, x.date, x.rdate), style: { "--ec": colorOf(e) } },
          h("span.ag-bar"),
          h("div.meta", h("div.title", cleanIf(e.title) || "(No title)"), h("div.sub", (e.allDay || !e.startTime ? "All day" : `${fmtTime(e.startTime)} – ${fmtTime(e.endTime)}`) + (e.location ? " · " + cleanIf(e.location) : "") + (e.recur ? " · " + describeRule(e.recur) : ""))),
          h("span.small.muted", e.category || ""));
        // "Send invite": this occurrence as a FreeMessenger card (not with the app lock on).
        return canSend() ? h("div.ag-row", row, ibtn("chat", sendLabel("invite for “" + (e.title || "event") + "” "), () => sendInvite(e, x.date), "ag-send")) : row;
      }), ts.map((t) => h("button.item.ag-item", { type: "button", onclick: () => openTask(t) },
        h("span.tc-box", { style: { "--pc": PRIORITY[t.priority || 0].color }, html: t.done ? ico("check") : "" }),
        h("div.meta", h("div.title", { class: t.done ? "done" : "" }, t.title), h("div.sub", "Task" + (t.time ? " · " + fmtTime(t.time) : "") + (t.list && t.list !== "Inbox" ? " · @" + t.list : ""))))))));
  }
  if (!out.length) out.push(emptyState("calendar", "Nothing in the next 60 days", "Add an event, import an .ics file, or give tasks a due date.", btn("add", "New event", () => editEvent(newEvent({ start: from, end: from })), "primary")));
  return h("div.agenda", out);
}

/* ------------------------------------------------------------ event editor */
// `occurrence` = the day shown, `rdate` = the rule's day for it (EXDATE; round 7).
export async function editEvent(e, occurrence, rdate) {
  if (e && e._src) e = e._src; // an occurrence copy (see instances)
  if (e.readOnly) return showSubEvent(e);
  const isNew = !state.events.has(e.id);
  const f = (label, el) => h("label.field", h("span", label), el);
  const title = h("input.input", { value: e.title, placeholder: "Title — try “Lunch with Sam fri 1pm”", "aria-label": "Title" });
  const allDay = h("input", { type: "checkbox", checked: !!e.allDay });
  const sd = h("input.input", { type: "date", value: e.start }), ed = h("input.input", { type: "date", value: e.end || e.start });
  const st = h("input.input", { type: "time", value: e.startTime || "09:00" }), et = h("input.input", { type: "time", value: e.endTime || "10:00" });
  const loc = h("input.input", { value: e.location || "", placeholder: "Location" });
  const notes = h("textarea.input", { rows: 3, placeholder: "Notes" }); notes.value = e.notes || "";
  const cats = [...new Set(["Work", "Personal", "Family", "Health", "Social", "Travel", ...state.categories, e.category].filter(Boolean))];
  const cat = h("input.input", { value: e.category || "", list: "fn-cats", placeholder: "Category" });
  const dl = h("datalist#fn-cats", cats.map((c) => h("option", { value: c })));
  let color = e.color || "";
  const colors = h("div.color-dots", h("button.color-dot", { type: "button", title: "Category colour", "aria-label": "Category colour", class: !color ? "on" : "", dataset: { color: "none" }, onclick: (ev) => pick(ev, "") }),
    EVENT_COLORS.map((c) => h("button.color-dot", { type: "button", title: c, "aria-label": "Colour " + c, style: { background: c }, class: color === c ? "on" : "", onclick: (ev) => pick(ev, c) })));
  function pick(ev, c) { color = c; colors.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); ev.currentTarget.classList.add("on"); }
  let rule = e.recur ? { ...e.recur } : null;
  const rep = h("select.input", PRESETS.map(([v, l]) => h("option", { value: v, selected: v === rulePreset(rule) }, l)));
  const ruleInfo = h("span.small.muted", rule ? describeRule(rule) : "");
  rep.addEventListener("change", async () => {
    if (rep.value === "custom") { const r = await customRule(rule, sd.value); if (r) rule = r; else rep.value = rulePreset(rule); }
    else rule = presetRule(rep.value, sd.value);
    ruleInfo.textContent = rule ? describeRule(rule) : "";
  });
  const remind = h("select.input", [["", "No reminder"], ["0", "At start"], ["5", "5 min before"], ["10", "10 min before"], ["15", "15 min before"], ["30", "30 min before"], ["60", "1 hour before"], ["1440", "1 day before"]]
    .map(([v, l]) => h("option", { value: v, selected: String(e.remind ?? "") === v }, l)));
  const times = h("div.grid2", f("Starts", h("div.row", sd, st)), f("Ends", h("div.row", ed, et)));
  const syncAllDay = () => { st.hidden = et.hidden = allDay.checked; };
  allDay.onchange = syncAllDay; syncAllDay();
  sd.addEventListener("change", () => { if (ed.value < sd.value) ed.value = sd.value; });
  st.addEventListener("change", () => { if (sd.value === ed.value && et.value <= st.value) et.value = hhmm(minutes(st.value) + 60); });
  // Natural language in the title for new events: "dentist tue 3pm"
  if (isNew) title.addEventListener("change", () => {
    const p = parseQuickAdd(title.value, new Date());
    if (p.due || p.time) {
      if (p.due) { sd.value = p.due; if (ed.value < p.due) ed.value = p.due; }
      if (p.time) { st.value = p.time; et.value = hhmm(minutes(p.time) + 60); allDay.checked = false; syncAllDay(); }
      if (p.recur) { rule = p.recur; rep.value = rulePreset(rule); ruleInfo.textContent = describeRule(rule); }
      title.value = p.title;
    }
  });
  // Touch / TV: move without dragging
  const shift = (n) => { sd.value = addDays(sd.value, n); ed.value = addDays(ed.value, n); };
  const moveRow = h("div.row.wrap.move-row", h("span.small.muted", "Move:"), btn(null, "−1 day", () => shift(-1), "ghost sm"), btn(null, "+1 day", () => shift(1), "ghost sm"), btn(null, "+1 week", () => shift(7), "ghost sm"),
    btn(null, "−1 h", () => { st.value = hhmm(minutes(st.value) - 60); et.value = hhmm(minutes(et.value) - 60); }, "ghost sm"), btn(null, "+1 h", () => { st.value = hhmm(minutes(st.value) + 60); et.value = hhmm(minutes(et.value) + 60); }, "ghost sm"));
  // "Send invite": what the form shows now, as a FreeMessenger card (hidden with the app lock on).
  const formEvent = () => ({ title: title.value.trim() || e.title, start: sd.value, end: ed.value || sd.value, allDay: allDay.checked, startTime: st.value, endTime: et.value, location: loc.value.trim() });
  const inviteRow = canSend() ? h("div.row.wrap.invite-row", btn("chat", isPicking() ? "Send invite to chat" : "Send invite", () => sendInvite(formEvent(), occurrence), "ghost sm"),
    h("span.small.muted", "Sends the title, time and place, not your notes.")) : null;
  // Directions / weather for the place, from what the form shows now (opens the other app; nothing is saved here).
  const goRow = h("div.row.wrap.event-go");
  const paintGo = () => {
    const acts = loc.value.trim() ? eventActions(formEvent()) : [];
    goRow.hidden = !acts.length;
    goRow.replaceChildren(...acts.map((a) => btn(a.icon, a.label, () => { closeEditor(); a.run(); }, "ghost sm")));
  };
  loc.addEventListener("change", paintGo); sd.addEventListener("change", paintGo);
  let closeEditor = () => {};
  const body = h("div.stack.event-form", title, h("label.row", h("span.switch", allDay, h("i")), "All day"), times, moveRow, inviteRow, goRow,
    h("div.grid2", f("Repeat", h("div.stack", rep, ruleInfo)), f("Reminder", remind), f("Category", h("div", cat, dl)), f("Location", loc)),
    f("Colour", colors), f("Notes", notes),
    occurrence && e.recur ? h("p.small.muted", `This is the ${fmtDate(occurrence)} occurrence of a repeating event. Changes apply to the whole series.`) : null);
  paintGo();
  const offGo = [["maps:directions", "Directions to this event's place (FreeMaps)", "directions"], ["weather:day", "Weather that day at this event's place (FreeWeather)", "cloud"]].map(([id, label, icon]) =>
    registerCommand({ id: "notes:" + id, label, icon, keywords: ["event", "location", "place"], when: () => body.isConnected && eventActions(formEvent()).some((a) => a.id === id),
      run: () => { const a = eventActions(formEvent()).find((x) => x.id === id); if (a) { closeEditor(); a.run(); } } }));
  const offCmd = canSend() ? registerCommand({ id: "notes:send-invite", label: () => sendLabel("invite "), icon: "chat", keywords: ["messenger", "invite", "event", "share", "chat"], when: () => body.isConnected, run: () => sendInvite(formEvent(), occurrence) }) : () => {};
  const v = await dialog({ title: isNew ? "New event" : "Edit event", body, wide: true, actions: [
    isNew ? null : { label: "Delete", value: "delete", danger: true }, { label: "Cancel", value: null }, { label: "Save", value: "save", primary: true }].filter(Boolean),
    onOpen: (_box, close) => { closeEditor = () => close(null); } });
  offCmd(); offGo.forEach((f) => f());
  if (v === "delete") {
    if (e.recur && occurrence) {
      const which = await dialog({ title: "Delete repeating event", body: "Delete only this occurrence, or every occurrence?", actions: [{ label: "Cancel", value: null }, { label: "All", value: "all", danger: true }, { label: "Only this one", value: "one", primary: true }] });
      if (!which) return;
      if (which === "one") { e.exdates = [...new Set([...(e.exdates || []), rdate || occurrence])]; await saveEvent(e); toast("Occurrence deleted."); return; }
    }
    await deleteEvent(e);
    toast(`Deleted “${e.title}”`, { action: "Undo", onAction: () => saveEvent(e) });
    return;
  }
  if (v !== "save") return;
  const startT = allDay.checked ? null : st.value || "09:00";
  let endD = ed.value || sd.value, endT = allDay.checked ? null : et.value || hhmm(minutes(startT) + 60);
  if (endD < sd.value) endD = sd.value;
  if (!allDay.checked && endD === sd.value && endT <= startT) endT = hhmm(Math.min(minutes(startT) + 60, 1439));
  // Changed times turn an imported time-zone event into a plain local one (round 6).
  if (e.tz && (startT !== e.startTime || endT !== e.endTime || sd.value !== e.start || allDay.checked !== !!e.allDay || JSON.stringify(rule) !== JSON.stringify(e.recur))) clearTz(e);
  Object.assign(e, { title: title.value.trim() || "(No title)", allDay: allDay.checked, start: sd.value || todayYmd(), end: endD, startTime: startT, endTime: endT,
    location: loc.value.trim(), notes: notes.value, category: cat.value.trim(), color, recur: rule, remind: remind.value === "" ? null : +remind.value, reminded: null });
  await saveEvent(e);
  if (isNew) toast(`Added “${e.title}” · ${relDay(e.start)}${e.startTime && !e.allDay ? " " + fmtTime(e.startTime) : ""}`);
}
export { pad };
