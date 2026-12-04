// Weekly review (Getting-Things-Done style): what you finished, what slipped,
// what's coming, notes you touched, habits, focus time and mood — then save
// your reflections as a note. Everything is computed on this device.
import { h, toast } from "../core/core.js";
import { state, prefs, liveNotes, liveTasks, noteTitle, newNote, saveNote, saveTask } from "./store.js";
import { todayYmd, addDays, fmtDate, startOfWeek } from "./dates.js";
import { instances } from "./calendar.js";
import { focusReport, fmtMins, moodStats, goalProgress } from "./track.js";
import { openTask } from "./tasks.js";
import { ibtn, btn, go, emptyState, plural } from "./ui.js";

export function reviewPage(params, query) {
  const today = todayYmd();
  const ws = prefs.get("weekStart", 1);
  const offset = +(query.w || 0);
  const from = addDays(startOfWeek(today, ws), offset * 7);
  const to = addDays(from, 6);
  const next = [addDays(to, 1), addDays(to, 7)];
  const inRange = (ms) => { const d = new Date(ms); const y = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return y >= from && y <= to; };
  const done = state.log.filter((x) => x.d >= from && x.d <= to);
  const open = liveTasks().filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due));
  const noDate = open.filter((t) => !t.due).slice(0, 15);
  const upcomingTasks = open.filter((t) => t.due && t.due >= next[0] && t.due <= next[1]).sort((a, b) => a.due.localeCompare(b.due));
  const upcomingEvents = instances(next[0], next[1]);
  const created = liveNotes().filter((n) => !n.coll && inRange(n.created));
  const edited = liveNotes().filter((n) => !n.coll && !inRange(n.created) && inRange(n.updated));
  const focus = focusReport(state.pomo || [], from, to);
  const mood = moodStats(state.moods || {}, to, 7);
  const habitRows = state.habits.filter((x) => !x.archived).map((hb) => { let c = 0; for (let i = 0; i < 7; i++) if ((hb.days || {})[addDays(from, i)]) c++; return [hb, c]; });
  const goals = state.goals.filter((g) => !g.archived);

  const section = (title, count, kids) => h("section.card.rv-sec", h("h2", title, count != null ? h("span.small.muted", " " + count) : null), kids);
  const taskLine = (t) => h("button.item", { type: "button", onclick: () => openTask(t) }, h("div.meta", h("div.title", t.title), h("div.sub", [t.due ? fmtDate(t.due) : "No date", t.list && t.list !== "Inbox" ? "@" + t.list : ""].filter(Boolean).join(" · "))));
  const noteLine = (n) => h("a.item", { href: "#/note/" + n.id }, h("div.meta", h("div.title", noteTitle(n)), h("div.sub", new Date(n.updated).toLocaleDateString())));

  const writeNote = async () => {
    const body = `# Weekly review · ${fmtDate(from, { month: "short", day: "numeric" })} – ${fmtDate(to, { month: "short", day: "numeric", year: "numeric" })}

## Done (${done.length})
${done.slice(-30).map((x) => "- [x] " + x.title).join("\n") || "- "}

## Still open / slipped
${overdue.slice(0, 20).map((t) => `- [ ] ${t.title} (due ${t.due})`).join("\n") || "- Nothing overdue"}

## Coming up
${upcomingEvents.slice(0, 15).map((x) => `- ${x.date}${x.ev.startTime && !x.ev.allDay ? " " + x.ev.startTime : ""} ${x.ev.title}`).join("\n") || "- "}

## Numbers
- Focus: ${fmtMins(focus.total)} in ${plural(focus.sessions, "session")}
- Notes: ${created.length} new, ${edited.length} edited
${mood.avg != null ? `- Mood average: ${mood.avg} / 5\n` : ""}${habitRows.map(([hb, c]) => `- ${hb.name}: ${c}/7`).join("\n")}

## What went well?
-

## What could be better?
-

## Focus for next week
- [ ]

#review`;
    const n = newNote({ title: `Weekly review ${from}`, body });
    await saveNote(n);
    go("#/note/" + n.id);
  };
  const moveOverdue = async () => { for (const t of overdue) { t.due = today; t.reminded = null; await saveTask(t, true); } toast(`Moved ${plural(overdue.length, "task")} to today.`); go("#/review?w=" + offset + "&r=" + Date.now()); };

  return h("div.page.review-page",
    h("div.page-head",
      h("div.row", ibtn("chevron", "Previous week", () => go("#/review?w=" + (offset - 1)), "flip"), ibtn("chevron", "Next week", () => go("#/review?w=" + (offset + 1)))),
      h("h1", "Weekly review"), h("span.muted", `${fmtDate(from, { month: "short", day: "numeric" })} – ${fmtDate(to, { month: "short", day: "numeric" })}`), h("span.grow"),
      h("a.btn.ghost.sm", { href: "#/review/guided" }, "Guided review"),
      btn("note", "Write review note", writeNote, "primary sm")),
    h("div.stat-cards",
      h("div.card.stat", h("b", String(done.length)), h("span.small.muted", "tasks done")),
      h("div.card.stat", h("b", fmtMins(focus.total)), h("span.small.muted", "focused")),
      h("div.card.stat", h("b", String(created.length + edited.length)), h("span.small.muted", "notes touched")),
      h("div.card.stat", h("b", mood.avg != null ? String(mood.avg) : "—"), h("span.small.muted", "mood (of 5)"))),
    h("div.rv-grid",
      section("1 · Done this week", done.length, done.length ? h("ul.rv-done", done.slice(-40).reverse().map((x) => h("li", x.title, h("span.small.muted", " " + fmtDate(x.d, { weekday: "short" }))))) : h("p.muted", "Nothing logged as done this week.")),
      section("2 · Overdue — reschedule or drop", overdue.length, overdue.length ? [h("div.list", overdue.slice(0, 20).map(taskLine)), overdue.length > 1 ? btn(null, "Move all to today", moveOverdue, "ghost sm") : null] : h("p.muted", "Nothing overdue. 🎉")),
      section("3 · Inbox — no date yet", noDate.length, noDate.length ? h("div.list", noDate.map(taskLine)) : h("p.muted", "Every open task has a date.")),
      section("4 · Next 7 days", upcomingTasks.length + upcomingEvents.length, upcomingTasks.length || upcomingEvents.length ? h("div.list",
        upcomingEvents.slice(0, 20).map((x) => h("div.item", h("div.meta", h("div.title", x.ev.title || "(No title)"), h("div.sub", fmtDate(x.date) + (x.ev.startTime && !x.ev.allDay ? " · " + x.ev.startTime : "") + (x.ev.subName ? " · " + x.ev.subName : ""))))),
        upcomingTasks.slice(0, 20).map(taskLine)) : h("p.muted", "A quiet week ahead.")),
      section("5 · Notes", created.length + edited.length, created.length || edited.length ? h("div.list", [...created, ...edited].sort((a, b) => b.updated - a.updated).slice(0, 20).map(noteLine)) : h("p.muted", "No notes written this week.")),
      habitRows.length ? section("6 · Habits", null, h("div.list", habitRows.map(([hb, c]) => h("div.item", h("span", hb.icon || "•"), h("div.meta", h("div.title", hb.name)), h("b.small", `${c}/7`))))) : null,
      goals.length ? section("7 · Goals", goals.length, h("div.list", goals.map((g) => h("a.item", { href: "#/habits?tab=goals" }, h("div.meta", h("div.title", g.name), h("div.sub", g.due ? "Due " + fmtDate(g.due) : "")), h("b.small", goalProgress(g) + "%"))))) : null),
    !done.length && !overdue.length && !created.length && !upcomingEvents.length ? emptyState("review", "A blank week", "Add tasks, events and notes and your review fills itself in.") : null);
}
