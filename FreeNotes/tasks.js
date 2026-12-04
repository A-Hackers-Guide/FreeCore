// Tasks: natural-language quick add, Today / Upcoming / Overdue / All /
// Completed lists, lists (projects) and tags, subtasks, priorities, repeats,
// reminders, a Kanban board, drag + keyboard reordering, and stats/streaks.
import { h, toast, menu, dialog, confirmDialog, promptDialog, debounce, device, haptic, uid, sendToMessenger } from "../core/core.js";
import { state, prefs, on, newTask, saveTask, deleteTask, completeTask, liveTasks, streak, saveMeta } from "./store.js";
import { parseQuickAdd, describeParse } from "./nlp.js";
import { describeRule, PRESETS, presetRule, rulePreset, nextOccurrence } from "./recur.js";
import { instances, editEvent } from "./calendar.js";
import { startFocus } from "./pomodoro.js";
import { todayYmd, addDays, relDay, fmtTime, fmtDate, daysBetween, parseYmd } from "./dates.js";
import { ico, ibtn, btn, go, emptyState, swipeable, onContext, PRIORITY, plural } from "./ui.js";
// The matrix and day planner views load the first time they're opened.
const sub = { matrix: null, planner: null };
function subView(key, url, make) {
  if (sub[key]) return make(sub[key]);
  const slot = h("div.lazy-slot", { "aria-busy": "true" }, h("div.spinner"));
  import(url).then((m) => { sub[key] = m; if (slot.parentNode) slot.replaceWith(make(m)); }).catch((e) => { console.error(e); slot.replaceChildren(h("p.muted", "Couldn't load this view. Reload to try again.")); });
  return slot;
}

export const VIEWS = [
  { id: "today", label: "Today", icon: "today" },
  { id: "upcoming", label: "Upcoming", icon: "upcoming" },
  { id: "overdue", label: "Overdue", icon: "overdue" },
  { id: "all", label: "All tasks", icon: "inbox" },
  { id: "board", label: "Board", icon: "board" },
  { id: "matrix", label: "Matrix", icon: "matrix" },
  { id: "plan", label: "Plan day", icon: "week" },
  { id: "completed", label: "Completed", icon: "done" },
  { id: "stats", label: "Stats", icon: "stats" },
];
const fmtX = { day: (d) => relDay(d), time: fmtTime, recur: describeRule };
const dmy = () => { try { return new Intl.DateTimeFormat().formatToParts(new Date(2000, 10, 22)).findIndex((p) => p.type === "day") < new Intl.DateTimeFormat().formatToParts(new Date(2000, 10, 22)).findIndex((p) => p.type === "month"); } catch { return false; } };
export const parseOpts = () => ({ dmy: dmy(), weekStart: prefs.get("weekStart", 1) });

const isOverdue = (t, today = todayYmd()) => !t.done && t.due && (t.due < today || (t.due === today && t.time && t.time < new Date().toTimeString().slice(0, 5)));
const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (a.time || "99").localeCompare(b.time || "99") || b.priority - a.priority || byOrder(a, b);
function sorter() {
  const s = prefs.get("taskSort", "manual");
  return s === "due" ? byDue : s === "priority" ? (a, b) => b.priority - a.priority || byDue(a, b) : s === "title" ? (a, b) => a.title.localeCompare(b.title) : byOrder;
}

/* -------------------------------------------------------------- quick add */
export function quickAdd({ defaults = {}, autofocus = false, onAdded } = {}) {
  const input = h("input.input.qa-input", { type: "text", placeholder: "Add a task — e.g. “call mom tomorrow 5pm !high #family”", "aria-label": "New task", autocomplete: "off", enterkeyhint: "done", id: "quick-add" });
  const hint = h("div.qa-hint.small", { "aria-live": "polite" });
  const update = () => {
    const v = input.value.trim();
    if (!v) { hint.replaceChildren(); return; }
    const p = parseQuickAdd(v, new Date(), parseOpts());
    const bits = describeParse(p, fmtX);
    hint.replaceChildren(...bits.map((b) => h("span.chip.small.on", b)), p.title ? null : h("span.muted", "Add a title"));
  };
  const add = async () => {
    const v = input.value.trim();
    if (!v) return;
    const p = parseQuickAdd(v, new Date(), parseOpts());
    const t = newTask({ ...defaults, title: p.title || v, due: p.due ?? defaults.due ?? null, time: p.time, priority: p.priority || defaults.priority || 0,
      tags: [...new Set([...(defaults.tags || []), ...p.tags])], list: p.list || defaults.list || "Inbox", recur: p.recur, remind: p.remind ?? (p.time ? 0 : null), est: p.est || defaults.est || null, order: Date.now() });
    await saveTask(t);
    haptic("success");
    input.value = ""; update();
    toast(`Added “${t.title}”${t.due ? " · " + relDay(t.due) + (t.time ? " " + fmtTime(t.time) : "") : ""}`, { action: "Undo", onAction: () => deleteTask(t), ms: 4000 });
    onAdded && onAdded(t);
  };
  input.addEventListener("input", update);
  input.addEventListener("keydown", (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") { input.value = ""; update(); input.blur(); } });
  if (autofocus) setTimeout(() => input.focus(), 50);
  return h("div.quick-add", h("div.row", h("span.qa-plus", { html: ico("add") }), input, h("button.btn.primary", { type: "button", onclick: add }, "Add")), hint);
}

/* --------------------------------------------------------------- task row */
function dueLabel(t) {
  if (!t.due) return null;
  const over = isOverdue(t);
  return h("span.t-due", { class: over ? "over" : t.due === todayYmd() ? "today" : "" }, h("span", { html: ico("calendar"), style: "display:contents" }), relDay(t.due) + (t.time ? " " + fmtTime(t.time) : ""));
}
export function taskRow(t, { draggable = true, showList = true, compact = false } = {}) {
  const pr = PRIORITY[t.priority || 0];
  const subs = t.subtasks || [];
  const subDone = subs.filter((s) => s.done).length;
  const check = h("button.t-check", { type: "button", role: "checkbox", "aria-checked": String(!!t.done), "aria-label": (t.done ? "Mark not done: " : "Complete: ") + t.title, style: { "--pc": pr.color },
    class: t.done ? "done" : "", html: ico("check"), onclick: (e) => { e.stopPropagation(); toggleDone(t, e.currentTarget); } });
  let expanded = prefs.get("open." + t.id, false);
  const subList = h("div.t-subs", { hidden: !expanded || !subs.length }, subs.map((s) => h("label.t-sub", h("input", { type: "checkbox", checked: s.done, onchange: async (e) => { s.done = e.target.checked; await saveTask(t); } }), h("span", { class: s.done ? "done" : "" }, s.title))));
  const row = h("div.task", { tabindex: "0", role: "listitem", dataset: { id: t.id }, class: (t.done ? "done " : "") + (isOverdue(t) ? "overdue" : ""), draggable: draggable && !device.touch ? "true" : null, "aria-label": t.title },
    draggable && !device.touch ? h("span.t-drag", { html: ico("drag"), "aria-hidden": "true", title: "Drag to reorder (or Alt+↑/↓)" }) : null,
    check,
    h("div.t-body", { onclick: () => openTask(t) },
      h("div.t-title", t.title, t.notes ? h("span.t-has-notes", { html: ico("note"), title: "Has notes" }) : null),
      compact ? null : h("div.t-meta.small",
        dueLabel(t),
        t.recur ? h("span.t-recur", { title: describeRule(t.recur), html: ico("repeat") }) : null,
        t.est ? h("span.t-est", { title: "Time needed" }, "~" + (t.est >= 60 ? +(t.est / 60).toFixed(1) + "h" : t.est + "m")) : null,
        t.remind != null && t.time ? h("span", { title: "Reminder", html: ico("bell") }) : null,
        subs.length ? h("button.t-subcount", { type: "button", title: "Show subtasks", onclick: (e) => { e.stopPropagation(); expanded = !expanded; prefs.set("open." + t.id, expanded); subList.hidden = !expanded; } }, h("span", { html: ico("subtask"), style: "display:contents" }), `${subDone}/${subs.length}`) : null,
        showList && t.list && t.list !== "Inbox" ? h("span.t-list", "@" + t.list) : null,
        (t.tags || []).map((x) => h("span.t-tag", "#" + x)),
        t.status === "doing" && !t.done ? h("span.badge", "In progress") : null)),
    ibtn("more", "Task actions", (e) => { e.stopPropagation(); taskMenu(e, t); }, "t-more"));
  const wrap = h("div.task-wrap", row, subList);
  onContext(row, (e) => taskMenu(e, t));
  row.addEventListener("keydown", (e) => {
    if (e.target !== row) return;
    if (e.key === " " || e.key === "x") { e.preventDefault(); e.stopPropagation(); toggleDone(t, check); }
    else if (e.key === "Enter" || e.key === "e") { e.preventDefault(); e.stopPropagation(); openTask(t); }
    else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); e.stopPropagation(); moveTask(t, e.key === "ArrowUp" ? -1 : 1, row); }
    else if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); e.stopPropagation(); focusSibling(row, 1); }
    else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); e.stopPropagation(); focusSibling(row, -1); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); focusSibling(row, 1) || focusSibling(row, -1); removeTask(t); }
    else if (/^[0-3]$/.test(e.key)) { e.stopPropagation(); t.priority = +e.key; saveTask(t); }
  });
  if (row.draggable) {
    row.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-freetask", t.id); e.dataTransfer.effectAllowed = "move"; row.classList.add("dragging"); });
    row.addEventListener("dragend", () => row.classList.remove("dragging"));
    row.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-freetask")) { e.preventDefault(); const r = row.getBoundingClientRect(); row.classList.toggle("drop-above", e.clientY < r.top + r.height / 2); row.classList.toggle("drop-below", e.clientY >= r.top + r.height / 2); } });
    row.addEventListener("dragleave", () => row.classList.remove("drop-above", "drop-below"));
    row.addEventListener("drop", async (e) => {
      e.preventDefault();
      const above = row.classList.contains("drop-above");
      row.classList.remove("drop-above", "drop-below");
      const moved = state.tasks.get(e.dataTransfer.getData("text/x-freetask"));
      if (!moved || moved === t) return;
      await placeTask(moved, row, above);
    });
  }
  if (t.done) return wrap;
  return swipeable(wrap, {
    right: { label: "Done", icon: "check", run: () => toggleDone(t, check) },
    left: { label: "Tomorrow", icon: "today", run: async () => { t.due = addDays(todayYmd(), 1); t.reminded = null; await saveTask(t); toast("Moved to tomorrow."); } },
  });
}
function focusSibling(row, d) {
  const all = [...row.closest(".page, .board, main").querySelectorAll(".task")];
  const n = all[all.indexOf(row) + d];
  if (n) { n.focus(); return true; }
  return false;
}
// Put `moved` just above/below the row's task, keeping the visible order.
async function placeTask(moved, row, above) {
  const rows = [...row.parentNode.closest(".task-group, .board-col, .page").querySelectorAll(".task")].map((r) => state.tasks.get(r.dataset.id)).filter((x) => x && x !== moved);
  const target = state.tasks.get(row.dataset.id);
  const i = rows.indexOf(target) + (above ? 0 : 1);
  rows.splice(i, 0, moved);
  // Renumber the group so the manual order is exactly what you see.
  const base = Math.min(...rows.map((r) => r.order || 0));
  rows.forEach((r, k) => { r.order = base + k; });
  const col = row.closest(".board-col");
  if (col && moved.status !== col.dataset.status) setStatus(moved, col.dataset.status, true);
  if (row.closest(".task-group") && row.closest(".task-group").dataset.date) moved.due = row.closest(".task-group").dataset.date;
  for (const r of rows) await saveTask(r, true);
  prefs.set("taskSort", "manual");
  emitTasks();
}
async function moveTask(t, d, row) {
  const rows = [...row.closest(".task-group, .board-col, .page").querySelectorAll(".task")];
  const i = rows.indexOf(row);
  const other = rows[i + d];
  if (!other) return;
  await placeTask(t, other, d < 0);
  setTimeout(() => { const r = document.querySelector(`.task[data-id="${t.id}"]`); r && r.focus(); }, 80);
}
const emitTasks = debounce(() => import("./store.js").then((s) => s.emit("tasks")), 30);

async function toggleDone(t, el) {
  const wasDone = t.done;
  if (!wasDone) { el && el.classList.add("pop"); haptic("success"); }
  const r = await completeTask(t, !wasDone);
  if (!wasDone) {
    if (r.next) toast(`Done! Next: ${relDay(r.next)}`, { ms: 2500 });
    else toast(`Completed “${t.title}”`, { action: "Undo", onAction: () => completeTask(t, false), ms: 4000 });
  }
}
async function removeTask(t) {
  await deleteTask(t);
  toast(`Deleted “${t.title}”`, { action: "Undo", onAction: () => saveTask(t), ms: 5000 });
}
function setStatus(t, status, quiet) {
  if (status === "done") { if (!t.done) return completeTask(t, true); return; }
  if (t.done) { t.done = false; t.completedAt = null; }
  t.status = status;
  return quiet ? null : saveTask(t);
}
function taskMenu(e, t) {
  const today = todayYmd();
  menu(e, [
    { label: t.done ? "Mark not done" : "Complete", icon: "check", onclick: () => toggleDone(t) },
    { label: "Edit…", icon: "edit", onclick: () => openTask(t) },
    "-",
    { label: "Due today", icon: "today", onclick: async () => { t.due = today; t.reminded = null; await saveTask(t); } },
    { label: "Due tomorrow", icon: "calendar", onclick: async () => { t.due = addDays(today, 1); t.reminded = null; await saveTask(t); } },
    { label: "Next week", icon: "calendar", onclick: async () => { t.due = addDays(today, 7 - ((parseYmd(today).getDay() + 6) % 7)); t.reminded = null; await saveTask(t); } },
    { label: "No date", icon: "close", onclick: async () => { t.due = null; t.time = null; await saveTask(t); } },
    "-",
    ...PRIORITY.slice().reverse().map((p) => ({ label: (t.priority === p.v ? "✓ " : "   ") + p.label + " priority", icon: "flag", onclick: async () => { t.priority = p.v; await saveTask(t); } })),
    "-",
    t.status !== "doing" && !t.done ? { label: "Start (in progress)", icon: "play", onclick: () => setStatus(t, "doing") } : null,
    !t.done ? { label: "Focus on this (Pomodoro)", icon: "timer", onclick: () => startFocus(t) } : null,
    t.recur && t.due ? { label: "Skip this occurrence", icon: "repeat", onclick: () => skipOccurrence(t) } : null,
    t.recur ? { label: "Stop repeating after this", icon: "repeat", onclick: async () => { t.recur = null; delete t.recurStart; await saveTask(t); toast("No longer repeats."); } } : null,
    { label: "Send in FreeMessenger", icon: "chat", onclick: () => sendToMessenger({ text: "☐ " + t.title + (t.due ? " — " + relDay(t.due) + (t.time ? " " + fmtTime(t.time) : "") : "") + (t.notes ? "\n" + t.notes : "") + ((t.subtasks || []).length ? "\n" + t.subtasks.map((s) => (s.done ? "☑ " : "☐ ") + s.title).join("\n") : "") }) },
    { label: "Duplicate", icon: "copy", onclick: async () => { await saveTask(newTask({ ...t, id: uid(), done: false, completedAt: null, status: "todo", order: (t.order || 0) + 0.5, created: Date.now() })); toast("Duplicated."); } },
    { label: "Delete", icon: "delete", danger: true, onclick: () => removeTask(t) },
  ]);
}

// Repeating tasks: move to the next date without counting it as done.
export async function skipOccurrence(t) {
  const next = nextOccurrence(t.recur, t.recurStart || t.due, t.due);
  if (!next) { toast("That was the last occurrence."); return; }
  const was = t.due;
  t.recurStart = t.recurStart || t.due;
  t.due = next; t.reminded = null;
  await saveTask(t);
  toast(`Skipped ${relDay(was)} — next: ${relDay(next)}.`, { action: "Undo", onAction: async () => { t.due = was; await saveTask(t); } });
}

/* ------------------------------------------------------------- task editor */
export async function openTask(t, { isNew = false } = {}) {
  const f = (label, el) => h("label.field", h("span", label), el);
  const title = h("input.input", { value: t.title, "aria-label": "Title", placeholder: "Task" });
  const notes = h("textarea.input", { rows: 3, placeholder: "Notes", "aria-label": "Notes" });
  notes.value = t.notes || "";
  const due = h("input.input", { type: "date", value: t.due || "" });
  const time = h("input.input", { type: "time", value: t.time || "" });
  const pri = h("select.input", PRIORITY.map((p) => h("option", { value: p.v, selected: p.v === (t.priority || 0) }, p.label)));
  const lists = [...new Set([...state.lists, t.list || "Inbox"])];
  const list = h("select.input", lists.map((l) => h("option", { value: l, selected: l === (t.list || "Inbox") }, l)), h("option", { value: "\u0000" }, "New list…"));
  const tags = h("input.input", { value: (t.tags || []).map((x) => "#" + x).join(" "), placeholder: "#home #errands" });
  const status = h("select.input", [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]].map(([v, l]) => h("option", { value: v, selected: (t.done ? "done" : t.status || "todo") === v }, l)));
  const preset = rulePreset(t.recur);
  const rep = h("select.input", PRESETS.map(([v, l]) => h("option", { value: v, selected: v === preset }, l)));
  let rule = t.recur ? { ...t.recur } : null;
  const ruleInfo = h("span.small.muted", rule ? describeRule(rule) : "");
  rep.addEventListener("change", async () => {
    if (rep.value === "custom") { const r = await customRule(rule, due.value || todayYmd()); if (r) rule = r; else rep.value = rulePreset(rule); }
    else rule = presetRule(rep.value, due.value || todayYmd());
    ruleInfo.textContent = rule ? describeRule(rule) : "";
    if (rule && !due.value) due.value = todayYmd();
  });
  const EST = [["", "No estimate"], ["5", "5 min"], ["10", "10 min"], ["15", "15 min"], ["30", "30 min"], ["45", "45 min"], ["60", "1 hour"], ["90", "1½ hours"], ["120", "2 hours"], ["180", "3 hours"], ["240", "4 hours"]];
  if (t.est && !EST.some(([v]) => +v === t.est)) EST.push([String(t.est), t.est + " min"]);
  const est = h("select.input", EST.map(([v, l]) => h("option", { value: v, selected: String(t.est || "") === v }, l)));
  const remind = h("select.input", [["", "No reminder"], ["0", "At the due time"], ["5", "5 minutes before"], ["10", "10 minutes before"], ["15", "15 minutes before"], ["30", "30 minutes before"], ["60", "1 hour before"], ["1440", "1 day before"]]
    .map(([v, l]) => h("option", { value: v, selected: String(t.remind ?? "") === v }, l)));
  const subs = (t.subtasks || []).map((s) => ({ ...s }));
  const subBox = h("div.sub-edit");
  const drawSubs = () => subBox.replaceChildren(...subs.map((s, i) => h("div.row.sub-row",
    h("input", { type: "checkbox", checked: s.done, "aria-label": "Done", onchange: (e) => { s.done = e.target.checked; } }),
    h("input.input.grow", { value: s.title, "aria-label": "Subtask", oninput: (e) => { s.title = e.target.value; } }),
    ibtn("close", "Remove subtask", () => { subs.splice(i, 1); drawSubs(); }, "sm"))),
    h("form.row", { onsubmit: (e) => { e.preventDefault(); const v = e.target.elements[0].value.trim(); if (v) { subs.push({ id: Math.random().toString(36).slice(2, 9), title: v, done: false }); drawSubs(); subBox.querySelector("form input").focus(); } } },
      h("input.input.grow", { placeholder: "Add a subtask, press Enter", "aria-label": "New subtask" }), h("button.btn.ghost.sm", { type: "submit" }, "Add")));
  drawSubs();
  const body = h("div.stack.task-form",
    title,
    h("div.grid2", f("Due date", due), f("Time", time), f("Priority", pri), f("List", list), f("Repeat", h("div.stack", rep, ruleInfo)), f("Reminder", remind), f("Status", status), f("Tags", tags), f("Time needed", est)),
    f("Subtasks", subBox),
    f("Notes", notes),
    !isNew && t.created ? h("p.small.muted", "Created " + new Date(t.created).toLocaleString() + (t.completedAt ? " · completed " + new Date(t.completedAt).toLocaleString() : "")) : null);
  const v = await dialog({ title: isNew ? "New task" : "Edit task", body, wide: true, actions: [
    isNew ? null : { label: "Delete", value: "delete", danger: true },
    { label: "Cancel", value: null }, { label: "Save", value: "save", primary: true }].filter(Boolean) });
  if (v === "delete") { removeTask(t); return; }
  if (v !== "save") return;
  // Editing one occurrence of a repeating task: this one only, or the whole series?
  if (!isNew && t.recur && t.due && rule) {
    const changed = title.value.trim() !== t.title || (due.value || null) !== t.due || (time.value || null) !== (t.time || null) || +pri.value !== (t.priority || 0) || notes.value !== (t.notes || "");
    if (changed) {
      const which = await dialog({ title: "Change a repeating task", body: `“${t.title}” repeats ${describeRule(t.recur)}. Change only the ${relDay(t.due)} occurrence, or every occurrence?`,
        actions: [{ label: "Cancel", value: null }, { label: "All occurrences", value: "all" }, { label: "Only this one", value: "one", primary: true }] });
      if (!which) return;
      if (which === "one") {
        const single = newTask({ ...t, id: uid(), recur: null, recurStart: undefined, title: title.value.trim() || t.title, notes: notes.value, due: due.value || t.due, time: time.value || null, priority: +pri.value, subtasks: subs.filter((s) => s.title.trim()), reminded: null, created: Date.now() });
        delete single.recurStart;
        await saveTask(single, true);
        await skipOccurrence(t);
        return;
      }
    }
  }
  let l = list.value;
  if (l === "\u0000") { l = ((await promptDialog("New list", { okLabel: "Create" })) || "").trim() || "Inbox"; }
  Object.assign(t, { title: title.value.trim() || t.title || "Untitled task", notes: notes.value, due: due.value || null, time: time.value || null, priority: +pri.value, list: l,
    tags: [...new Set(tags.value.split(/[\s,]+/).map((x) => x.replace(/^#/, "").toLowerCase()).filter(Boolean))], recur: rule, remind: remind.value === "" ? null : +remind.value, est: est.value ? +est.value : null,
    subtasks: subs.filter((s) => s.title.trim()), reminded: null });
  if (rule && !t.due) t.due = todayYmd();
  if (!rule) delete t.recurStart; else t.recurStart = t.due;
  if (status.value === "done" && !t.done) await completeTask(t, true);
  else { if (status.value !== "done" && t.done) { t.done = false; t.completedAt = null; } t.status = status.value; await saveTask(t); }
}
export async function customRule(rule, start) {
  rule = rule || { freq: "weekly", interval: 1, byday: [parseYmd(start).getDay()] };
  const interval = h("input.input", { type: "number", min: "1", max: "99", value: String(rule.interval || 1), style: { width: "80px" } });
  const freq = h("select.input", [["daily", "day(s)"], ["weekly", "week(s)"], ["monthly", "month(s)"], ["yearly", "year(s)"]].map(([v, l]) => h("option", { value: v, selected: rule.freq === v }, l)));
  const days = h("div.row.wrap.daypick", ["S", "M", "T", "W", "T", "F", "S"].map((d, i) => h("label.daybox", h("input", { type: "checkbox", value: i, checked: (rule.byday || []).includes(i) }), h("span", d))));
  const monthly = h("select.input", [["day", `On day ${parseYmd(start).getDate()}`], ["nth", "On the same weekday (e.g. 2nd Tuesday)"], ["last", "On the last same weekday"]].map(([v, l]) => h("option", { value: v, selected: (rule.nth === -1 ? "last" : rule.nth ? "nth" : "day") === v }, l)));
  const endSel = h("select.input", [["never", "Never ends"], ["count", "After a number of times"], ["until", "On a date"]].map(([v, l]) => h("option", { value: v, selected: (rule.count ? "count" : rule.until ? "until" : "never") === v }, l)));
  const count = h("input.input", { type: "number", min: "1", value: String(rule.count || 10), style: { width: "90px" } });
  const until = h("input.input", { type: "date", value: rule.until || addDays(start, 90) });
  const sync = () => { days.hidden = freq.value !== "weekly"; monthly.hidden = freq.value !== "monthly"; count.hidden = endSel.value !== "count"; until.hidden = endSel.value !== "until"; };
  freq.onchange = endSel.onchange = sync;
  sync();
  const ok = await dialog({ title: "Custom repeat", body: h("div.stack", h("div.row", h("span", "Every"), interval, freq), days, monthly, h("div.row.wrap", endSel, count, until)),
    actions: [{ label: "Cancel", value: false }, { label: "Done", value: true, primary: true }] });
  if (!ok) return null;
  const r = { freq: freq.value, interval: Math.max(1, +interval.value || 1) };
  if (r.freq === "weekly") { const b = [...days.querySelectorAll("input:checked")].map((x) => +x.value); r.byday = b.length ? b : [parseYmd(start).getDay()]; }
  if (r.freq === "monthly") {
    const d = parseYmd(start);
    if (monthly.value === "nth") { r.nth = Math.ceil(d.getDate() / 7); r.byday = [d.getDay()]; }
    else if (monthly.value === "last") { r.nth = -1; r.byday = [d.getDay()]; }
  }
  if (endSel.value === "count") r.count = Math.max(1, +count.value || 1);
  if (endSel.value === "until" && until.value) r.until = until.value;
  return r;
}

/* ------------------------------------------------------------------ pages */
function group(title, tasks, opts = {}) {
  if (!tasks.length && !opts.keepEmpty) return null;
  return h("section.task-group", { dataset: opts.date ? { date: opts.date } : {} },
    title ? h("h2.group-title", title, h("span.small.muted", " " + tasks.length)) : null,
    h("div.task-list", { role: "list" }, tasks.map((t) => taskRow(t, opts))),
    opts.after || null);
}
function tasksNav(view, extra) {
  const lists = [...new Set([...state.lists, ...liveTasks().map((t) => t.list || "Inbox")])];
  return h("div.chips.task-chips", { role: "tablist" },
    VIEWS.map((v) => h("a.chip", { href: "#/tasks/" + v.id, class: view === v.id ? "on" : "", role: "tab", "aria-selected": String(view === v.id) }, v.label, v.id === "overdue" ? countBadge(liveTasks().filter((t) => isOverdue(t)).length) : null)),
    h("span.chip-sep"),
    lists.map((l) => h("a.chip", { href: "#/tasks/list/" + encodeURIComponent(l), class: extra === "list:" + l ? "on" : "" }, "@" + l)));
}
const countBadge = (n) => n ? h("span.chip-count", String(n)) : null;

// Delete a task list (round 6): choose where its tasks go; projects that owned
// the list follow them (see deleteListRefs in projcore.js).
export async function deleteListDialog(name) {
  const { deleteListRefs } = await import("./projcore.js");
  const others = [...new Set([...state.lists, ...liveTasks().map((t) => t.list || "Inbox")])].filter((l) => l && l !== name && l !== "Inbox").sort((a, b) => a.localeCompare(b));
  const count = [...state.tasks.values()].filter((t) => (t.list || "Inbox") === name && !t.trashed).length;
  const projs = (state.projects || []).filter((p) => p.list === name);
  const sel = h("select.input", { "aria-label": "Move its tasks to" }, h("option", { value: "Inbox" }, "Inbox"), others.map((l) => h("option", { value: l }, "@" + l)));
  const note = h("p.small.muted", { "aria-live": "polite" });
  const say = () => {
    if (!projs.length) { note.textContent = ""; return; }
    const names = projs.map((p) => "“" + p.name + "”").join(", ");
    note.textContent = sel.value === "Inbox"
      ? `${names} ${projs.length === 1 ? "uses" : "use"} this list. With the Inbox, ${projs.length === 1 ? "it is" : "they are"} left without a task list — pick another list here to keep ${projs.length === 1 ? "its" : "their"} tasks counted, or choose one later on the project page.`
      : `${names} will follow ${projs.length === 1 ? "its" : "their"} tasks to @${sel.value}.`;
  };
  sel.addEventListener("change", say);
  // A project that owns the list: default to keeping its tasks together elsewhere if there is a list to go to.
  if (projs.length && others.length) sel.value = others[0];
  say();
  const target = await dialog({ title: `Delete @${name}?`,
    body: h("div.stack", h("p", `${plural(count, "task")} in this list will move to:`), sel, note),
    actions: [{ label: "Cancel", value: null }, { label: "Delete list", danger: true, primary: true, value: () => sel.value }] });
  if (!target) return;
  const ch = deleteListRefs({ lists: state.lists, tasks: [...state.tasks.values()], projects: state.projects || [], goals: state.goals || [] }, name, target);
  await saveMeta("lists");
  for (const t of ch.tasks) await saveTask(t, true);
  if (ch.projects.length) await saveMeta("projects");
  if (ch.krs) await saveMeta("goals");
  emitTasks();
  toast(`Deleted @${name}. ${plural(ch.tasks.length, "task")} moved to ${target === "Inbox" ? "the Inbox" : "@" + target}${ch.unlinked.length ? ` · ${plural(ch.unlinked.length, "project")} need${ch.unlinked.length === 1 ? "s" : ""} a new list` : ""}.`, { ms: 5000 });
  go(target === "Inbox" ? "#/tasks/all" : "#/tasks/list/" + encodeURIComponent(target));
}

export function tasksPage(params) {
  const view = params.view || prefs.get("taskView", "today");
  if (VIEWS.some((v) => v.id === view)) prefs.set("taskView", view);
  const page = h("div.page.tasks-page", { dataset: { view } });
  const body = h("div.tasks-body");
  const titleOf = { today: "Today", upcoming: "Upcoming", overdue: "Overdue", all: "All tasks", board: "Board", completed: "Completed", stats: "Productivity", matrix: "Eisenhower matrix", plan: "Plan your day", list: "@" + (params.name || ""), tag: "#" + (params.name || "") };
  const sortBtn = ibtn("sort", "Sort", (e) => menu(e, [["manual", "Manual (drag to reorder)"], ["due", "Due date"], ["priority", "Priority"], ["title", "Title"]].map(([v, l]) =>
    ({ label: (prefs.get("taskSort", "manual") === v ? "✓ " : "   ") + l, onclick: () => { prefs.set("taskSort", v); draw(); } }))));
  const listMenu = view === "list" && params.name !== "Inbox" ? ibtn("more", "List actions", (e) => menu(e, [
    { label: "Rename list", icon: "edit", onclick: async () => {
      const to = ((await promptDialog("Rename list", { value: params.name })) || "").trim();
      if (!to || to === params.name) return;
      // tasks (also trashed ones), projects and goal key results follow the new name
      const { renameListRefs } = await import("./projcore.js");
      const ch = renameListRefs({ lists: state.lists, tasks: [...state.tasks.values()], projects: state.projects, goals: state.goals }, params.name, to);
      if (ch.lists) await saveMeta("lists");
      for (const t of ch.tasks) await saveTask(t, true);
      if (ch.projects.length) await saveMeta("projects");
      if (ch.krs) await saveMeta("goals");
      emitTasks();
      go("#/tasks/list/" + encodeURIComponent(to));
    } },
    { label: "Delete list…", icon: "delete", danger: true, onclick: () => deleteListDialog(params.name) },
  ])) : null;
  page.append(
    h("div.page-head", h("h1", titleOf[view] || "Tasks"), view === "today" ? h("span.muted", fmtDate(todayYmd(), { weekday: "long", month: "long", day: "numeric" })) : null, h("span.grow"),
      view !== "stats" && view !== "completed" ? sortBtn : null, listMenu,
      ibtn("add", "New task with all details", () => { const t = newTask({ due: view === "today" ? todayYmd() : null, list: view === "list" ? params.name : "Inbox" }); openTask(t, { isNew: true }); })),
    view === "stats" || view === "completed" ? null : quickAdd({ defaults: { due: view === "today" || view === "overdue" ? todayYmd() : null, list: view === "list" ? params.name : undefined, tags: view === "tag" ? [params.name] : [] } }),
    tasksNav(view, view === "list" ? "list:" + params.name : ""),
    body);
  const draw = () => {
    if (!page.isConnected && body.firstChild) return off();
    const today = todayYmd();
    const all = liveTasks();
    const open = all.filter((t) => !t.done);
    const s = sorter();
    let content = [];
    if (view === "today") {
      const over = open.filter((t) => t.due && t.due < today).sort(s);
      const tod = open.filter((t) => t.due === today).sort(prefs.get("taskSort", "manual") === "manual" ? (a, b) => byOrder(a, b) : s);
      const doneToday = all.filter((t) => t.done && t.completedAt && new Date(t.completedAt).toDateString() === new Date().toDateString());
      content = [
        streakBanner(),
        todaySchedule(),
        group("Overdue", over, { after: over.length > 1 ? h("button.btn.ghost.sm.reschedule", { type: "button", onclick: async () => { for (const t of over) { t.due = today; t.reminded = null; await saveTask(t, true); } emitTasks(); toast("Moved to today."); } }, "Move all to today") : null }),
        group(over.length ? "Today" : "", tod, { date: today, keepEmpty: !over.length }),
        doneToday.length ? h("details.done-today", h("summary", `Completed today (${doneToday.length})`), h("div.task-list", doneToday.map((t) => taskRow(t, { draggable: false })))) : null,
      ];
      if (!over.length && !tod.length) content.push(emptyState("done", "All clear for today", "Add something above, or enjoy the free time."));
    } else if (view === "upcoming") {
      const days = prefs.get("upcomingDays", 14);
      for (let i = 0; i < days; i++) {
        const d = addDays(today, i);
        const list = open.filter((t) => t.due === d).sort(s);
        content.push(group(relDay(d) + (i > 1 ? " · " + fmtDate(d, { month: "short", day: "numeric" }) : ""), list, { date: d, keepEmpty: i < 7 }));
      }
      const later = open.filter((t) => t.due && t.due >= addDays(today, days)).sort(byDue);
      content.push(group("Later", later));
      const none = open.filter((t) => !t.due).sort(s);
      content.push(group("No date", none));
    } else if (view === "overdue") {
      const over = open.filter((t) => isOverdue(t, today)).sort(byDue);
      content = [over.length ? group("", over) : emptyState("done", "Nothing overdue", "You're on top of things.")];
    } else if (view === "all" || view === "list" || view === "tag") {
      let pool = open;
      if (view === "list") pool = open.filter((t) => (t.list || "Inbox") === params.name);
      if (view === "tag") pool = open.filter((t) => (t.tags || []).includes(params.name));
      if (view === "all") {
        const lists = [...new Set(pool.map((t) => t.list || "Inbox"))].sort((a, b) => a === "Inbox" ? -1 : b === "Inbox" ? 1 : a.localeCompare(b));
        content = lists.map((l) => group("@" + l, pool.filter((t) => (t.list || "Inbox") === l).sort(s), { showList: false }));
      } else content = [group("", pool.sort(s), { showList: view !== "list", keepEmpty: true })];
      if (!pool.length) content.push(emptyState("check", "No open tasks", "Add one above."));
      const done = all.filter((t) => t.done && (view !== "list" || t.list === params.name) && (view !== "tag" || (t.tags || []).includes(params.name))).length;
      if (done) content.push(h("a.small.muted.show-done", { href: "#/tasks/completed" }, `${done} completed`));
    } else if (view === "completed") {
      const done = all.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      const byDay = new Map();
      for (const t of done) { const d = t.completedAt ? new Date(t.completedAt).toDateString() : "Earlier"; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(t); }
      content = [...byDay.entries()].slice(0, 60).map(([d, list]) => group(d === new Date().toDateString() ? "Today" : d, list, { draggable: false }));
      if (!done.length) content = [emptyState("done", "Nothing completed yet", "Finished tasks show up here.")];
      else content.unshift(h("div.row", h("span.grow"), btn("delete", "Clear completed", async () => {
        if (!(await confirmDialog("Clear completed tasks?", `${plural(done.length, "completed task")} will be deleted. Your stats and streaks are kept.`, "Clear", true))) return;
        for (const t of done) await deleteTask(t);
      }, "ghost sm")));
    } else if (view === "board") content = [board(open.concat(all.filter((t) => t.done && t.completedAt > Date.now() - 7 * 86400000)))];
    else if (view === "stats") content = [statsView()];
    else if (view === "matrix") content = [subView("matrix", "./matrix.js", (m) => m.matrixView(open))];
    else if (view === "plan") content = [subView("planner", "./planner.js", (m) => m.planView())];
    body.replaceChildren(...content.filter(Boolean));
  };
  const off = on("tasks", debounce(draw, 40));
  draw();
  return page;
}
// Agenda widget: today's (and early tomorrow's) events above the Today list.
function todaySchedule() {
  if (!prefs.get("todayAgenda", true)) return null;
  const today = todayYmd(), tom = addDays(today, 1);
  const now = new Date().toTimeString().slice(0, 5);
  const items = instances(today, tom).filter((x) => x.date <= tom && x.end >= today)
    .filter((x) => !(x.date === today && x.end === today && x.ev.endTime && !x.ev.allDay && x.ev.endTime < now))
    .slice(0, 6);
  if (!items.length) return null;
  return h("section.today-agenda", { "aria-label": "Schedule" },
    h("div.row", h("h2.group-title.grow", "Schedule"), h("a.small", { href: "#/calendar/day" }, "Calendar"), ibtn("close", "Hide schedule here", () => { prefs.set("todayAgenda", false); document.querySelector(".today-agenda")?.remove(); toast("Hidden — turn it back on in Settings."); }, "sm")),
    h("div.ta-list", items.map((x) => {
      const e = x.ev;
      const when = (x.date > today ? "Tomorrow " : "") + (e.allDay || !e.startTime ? "All day" : fmtTime(e.startTime) + (e.endTime ? "–" + fmtTime(e.endTime) : ""));
      return h("button.ta-item", { type: "button", style: { "--ec": e.color || "var(--accent)" }, onclick: () => editEvent(e, x.date) },
        h("span.ta-time.small", when), h("span.ellipsis", e.title || "(No title)"), e.subName ? h("span.small.muted", e.subName) : null);
    })));
}
function streakBanner() {
  const s = streak();
  const today = state.log.filter((x) => x.d === todayYmd()).length;
  if (!s && !today) return null;
  return h("div.streak", h("span.streak-flame", "🔥"), h("span", h("b", plural(s, "day")), " streak"), h("span.muted", ` · ${today} done today`));
}

/* ------------------------------------------------------------------ board */
const COLS = [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]];
function board(tasks) {
  const listFilter = prefs.get("boardList", "");
  const pool = listFilter ? tasks.filter((t) => (t.list || "Inbox") === listFilter) : tasks;
  const lists = [...new Set(tasks.map((t) => t.list || "Inbox"))];
  const card = (t, status) => {
    const row = taskRow(t, { showList: !listFilter });
    const idx = COLS.findIndex((c) => c[0] === status);
    const moveBtns = h("div.card-move",
      idx > 0 ? h("button.btn.ghost.sm", { type: "button", "aria-label": "Move to " + COLS[idx - 1][1], onclick: () => setStatus(t, COLS[idx - 1][0]) }, "← " + COLS[idx - 1][1]) : null,
      idx < 2 ? h("button.btn.ghost.sm", { type: "button", "aria-label": "Move to " + COLS[idx + 1][1], onclick: () => setStatus(t, COLS[idx + 1][0]) }, COLS[idx + 1][1] + " →") : null);
    return h("div.board-card", row, moveBtns);
  };
  const cols = COLS.map(([status, label]) => {
    const list = pool.filter((t) => (t.done ? "done" : t.status === "doing" ? "doing" : "todo") === status).sort(status === "done" ? (a, b) => (b.completedAt || 0) - (a.completedAt || 0) : byOrder);
    const col = h("section.board-col", { dataset: { status }, "aria-label": label },
      h("h2.group-title", label, h("span.small.muted", " " + list.length)),
      h("div.board-cards", list.map((t) => card(t, status)), list.length ? null : h("p.small.muted.board-empty", status === "doing" ? "Drag a task here (or use its → button) when you start it." : "Nothing here.")));
    col.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-freetask")) { e.preventDefault(); col.classList.add("drop"); } });
    col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drop"); });
    col.addEventListener("drop", async (e) => {
      col.classList.remove("drop");
      if (e.defaultPrevented) return;
      e.preventDefault();
      const t = state.tasks.get(e.dataTransfer.getData("text/x-freetask"));
      if (t) await setStatus(t, status);
    });
    return col;
  });
  return h("div.board-wrap",
    h("div.chips", h("button.chip", { type: "button", class: !listFilter ? "on" : "", onclick: () => { prefs.set("boardList", ""); import("./store.js").then((s) => s.emit("tasks")); } }, "All lists"),
      lists.map((l) => h("button.chip", { type: "button", class: listFilter === l ? "on" : "", onclick: () => { prefs.set("boardList", l); import("./store.js").then((s) => s.emit("tasks")); } }, "@" + l))),
    h("div.board", cols));
}

/* ------------------------------------------------------------------ stats */
function statsView() {
  const today = todayYmd();
  const log = state.log;
  const days = 28;
  const counts = [];
  for (let i = days - 1; i >= 0; i--) { const d = addDays(today, -i); counts.push([d, log.filter((x) => x.d === d).length]); }
  const max = Math.max(1, ...counts.map((c) => c[1]));
  const week = counts.slice(-7).reduce((a, c) => a + c[1], 0);
  const prevWeek = counts.slice(-14, -7).reduce((a, c) => a + c[1], 0);
  // best streak
  const set = new Set(log.map((x) => x.d));
  let best = 0, run = 0, prev = null;
  for (const d of [...set].sort()) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const open = liveTasks().filter((t) => !t.done);
  const over = open.filter((t) => isOverdue(t)).length;
  const byList = new Map();
  for (const x of log.filter((x) => x.d >= addDays(today, -29))) { const t = state.tasks.get(x.id); const l = (t && t.list) || "Inbox"; byList.set(l, (byList.get(l) || 0) + 1); }
  const wd = [0, 0, 0, 0, 0, 0, 0];
  for (const x of log) wd[parseYmd(x.d).getDay()]++;
  const bestDay = wd.indexOf(Math.max(...wd));
  const tile = (n, label, sub) => h("div.stat", h("div.stat-n", String(n)), h("div.stat-l", label), sub ? h("div.small.muted", sub) : null);
  return h("div.stack.stats",
    h("div.stat-grid",
      tile(streak(), "day streak", best ? `Best: ${best}` : null),
      tile(counts[counts.length - 1][1], "done today"),
      tile(week, "this week", prevWeek ? (week >= prevWeek ? "▲ " : "▼ ") + `${prevWeek} last week` : null),
      tile(open.length, "open tasks", over ? `${over} overdue` : "none overdue"),
      tile(log.length, "completed in total", log.length ? `Most on ${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][bestDay]}` : null)),
    h("section.card",
      h("h2.group-title", "Last 4 weeks"),
      h("div.bars", { role: "img", "aria-label": "Tasks completed per day over the last 28 days" }, counts.map(([d, n]) =>
        h("div.bar", { title: `${fmtDate(d)}: ${plural(n, "task")}`, style: { "--v": n / max }, class: d === today ? "today" : "" }, h("i"), h("span.small", parseYmd(d).getDate() === 1 || d === counts[0][0] ? fmtDate(d, { month: "short", day: "numeric" }) : ""))))),
    byList.size ? h("section.card", h("h2.group-title", "By list (30 days)"),
      h("div.stack", [...byList.entries()].sort((a, b) => b[1] - a[1]).map(([l, n]) => h("div.list-bar", h("span.ellipsis", "@" + l), h("div.meter", h("i", { style: { width: (n / Math.max(...byList.values())) * 100 + "%" } })), h("span.small", String(n)))))) : null);
}
