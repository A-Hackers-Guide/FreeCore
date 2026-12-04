// Guided weekly review (GTD): a step-by-step wizard — empty the inbox, deal
// with overdue tasks, check every project has a next step, look at goals, pick
// next week's priorities, then reflect and save the review as a note.
// Everything happens on this device; it only edits tasks you act on.
import { h, toast, celebrate } from "../core/core.js";
import { state, prefs, liveTasks, saveTask, newTask, completeTask, deleteTask, newNote, saveNote, on } from "./store.js";
import { todayYmd, addDays, fmtDate, startOfWeek } from "./dates.js";
import { instances } from "./calendar.js";
import { focusReport, fmtMins } from "./track.js";
import { projectStats, projectHealth, HEALTH } from "./projcore.js";
import { okrProgress } from "./projcore.js";
import { btn, go, plural, emptyState } from "./ui.js";

const STEPS = [
  ["inbox", "Clear the inbox", "Give every Inbox task a date, a list — or let it go."],
  ["overdue", "Overdue tasks", "Reschedule, finish or drop what slipped."],
  ["projects", "Projects", "Every active project should have a next step."],
  ["goals", "Goals", "How are your goals and key results doing?"],
  ["plan", "Next week", "What's coming, and your top three priorities."],
  ["reflect", "Reflect", "A few lines on the week, saved as a note."],
];
let draft = { step: 0, priorities: ["", "", ""], well: "", better: "", notes: "" };

export function reviewWizard() {
  const page = h("div.page.rvw-page");
  const draw = () => {
    if (!page.isConnected && page.firstChild) { offs.forEach((f) => f()); return; }
    const i = Math.max(0, Math.min(STEPS.length - 1, draft.step));
    const [id, title, sub] = STEPS[i];
    const go2 = (n) => { draft.step = n; draw(); page.scrollIntoView({ block: "start" }); };
    page.replaceChildren(
      h("div.page-head", h("h1", "Weekly review"), h("span.grow"), h("a.btn.ghost.sm", { href: "#/review" }, "Summary view")),
      h("ol.rvw-steps", { "aria-label": "Steps" }, STEPS.map(([sid, st], k) => h("li", { class: (k === i ? "on " : "") + (k < i ? "done" : "") },
        h("button", { type: "button", onclick: () => go2(k), "aria-current": k === i ? "step" : null }, h("span.rvw-n", String(k + 1)), h("span.rvw-l", st))))),
      h("section.card.rvw-card", h("h2", title), h("p.small.muted", sub), STEP[id](draw)),
      h("div.row.rvw-nav", i > 0 ? btn("chevron", "Back", () => go2(i - 1), "ghost flip") : h("span"), h("span.grow"),
        i < STEPS.length - 1 ? btn(null, "Next: " + STEPS[i + 1][1], () => go2(i + 1), "primary") : null));
  };
  const offs = [on("tasks", () => draw()), on("meta:projects", () => draw()), on("meta:goals", () => draw())];
  draw();
  return page;
}

const today = () => todayYmd();
const nextMonday = () => addDays(startOfWeek(today(), 1), 7);
async function setDue(t, d) { t.due = d; t.reminded = null; await saveTask(t); }
function taskCard(t, actions) {
  return h("div.rvw-task", h("div.grow", h("b", t.title || "Untitled task"), h("div.small.muted", [t.due ? "due " + fmtDate(t.due) : "", t.list && t.list !== "Inbox" ? "@" + t.list : "", (t.tags || []).map((x) => "#" + x).join(" ")].filter(Boolean).join(" · "))),
    h("div.row.wrap.rvw-acts", actions.map(([label, fn, cls]) => h("button.btn.sm." + (cls || "ghost"), { type: "button", onclick: fn }, label))));
}

const STEP = {
  inbox() {
    const tasks = liveTasks().filter((t) => !t.done && (t.list || "Inbox") === "Inbox" && !t.due).sort((a, b) => (a.created || 0) - (b.created || 0));
    if (!tasks.length) return emptyState("inbox", "Inbox zero 🎉", "Nothing undated is waiting in your Inbox.");
    const lists = state.lists.filter((l) => l !== "Inbox");
    return h("div.stack", h("p", plural(tasks.length, "task") + " to sort."), tasks.slice(0, 25).map((t) => taskCard(t, [
      ["Today", () => setDue(t, today())], ["Tomorrow", () => setDue(t, addDays(today(), 1))], ["Next week", () => setDue(t, nextMonday())],
      ...lists.slice(0, 4).map((l) => ["@" + l, async () => { t.list = l; await saveTask(t); }]),
      ["Done", () => completeTask(t, true), "primary"], ["Delete", async () => { await deleteTask(t); toast("Task deleted."); }, "danger"],
    ])), tasks.length > 25 ? h("p.small.muted", `…and ${tasks.length - 25} more.`) : null);
  },
  overdue() {
    const tasks = liveTasks().filter((t) => !t.done && t.due && t.due < today()).sort((a, b) => a.due.localeCompare(b.due));
    if (!tasks.length) return emptyState("check", "Nothing overdue", "You're on top of things.");
    return h("div.stack",
      h("div.row.wrap", h("p.grow", plural(tasks.length, "overdue task")), btn(null, "Move all to today", async () => { for (const t of tasks) await setDue(t, today()); toast("Moved to today."); }, "ghost sm")),
      tasks.slice(0, 30).map((t) => taskCard(t, [["Today", () => setDue(t, today())], ["Tomorrow", () => setDue(t, addDays(today(), 1))], ["Next week", () => setDue(t, nextMonday())],
        ["No date", () => setDue(t, null)], ["Done", () => completeTask(t, true), "primary"]])));
  },
  projects() {
    const ps = (state.projects || []).filter((p) => p.status === "active");
    if (!ps.length) return emptyState("target", "No active projects", "Projects group tasks with dates and milestones.", h("a.btn.ghost", { href: "#/projects" }, "Open Projects"));
    const tasks = liveTasks();
    return h("div.stack", ps.map((p) => {
      const st = projectStats(p, tasks, today());
      const hl = projectHealth(p, st, today());
      const input = h("input.input.grow", { placeholder: "Add a next step…", "aria-label": "Next step for " + p.name });
      return h("div.rvw-proj",
        h("div.row", h("a.grow", { href: "#/projects/" + p.id }, h("b", p.name)), h("span.badge.health." + HEALTH[hl][1], HEALTH[hl][0]), h("span.small.muted", st.pct + "%")),
        h("div.small.muted", st.next ? "Next: " + st.next.title : "No next step yet."),
        h("form.row", { onsubmit: async (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; await saveTask(newTask({ title: v, list: p.list, order: Date.now() })); input.value = ""; toast("Added to @" + p.list); } }, input, h("button.btn.ghost.sm", { type: "submit" }, "Add")));
    }));
  },
  goals() {
    const gs = (state.goals || []).filter((g) => !g.archived);
    if (!gs.length) return emptyState("target", "No goals", "Goals with key results show their progress here.", h("a.btn.ghost", { href: "#/habits?tab=goals" }, "Set a goal"));
    const ctx = { tasks: liveTasks(), projects: state.projects || [], habits: state.habits || [], today: today() };
    return h("div.stack", gs.map((g) => { const p = okrProgress(g, ctx); return h("a.rvw-goal", { href: "#/habits?tab=goals" }, h("div.row", h("b.grow", g.name), h("span", p + "%")), h("div.meter", h("span", { style: { width: p + "%" } })), g.due ? h("div.small.muted", "Deadline " + fmtDate(g.due)) : null); }));
  },
  plan(redraw) {
    const from = nextMonday(), to = addDays(from, 6);
    const evs = instances(from, to).slice(0, 20);
    const due = liveTasks().filter((t) => !t.done && t.due && t.due >= from && t.due <= to);
    const inputs = draft.priorities.map((v, i) => h("input.input", { value: v, placeholder: `Priority ${i + 1}`, "aria-label": `Priority ${i + 1}`, oninput: (e) => { draft.priorities[i] = e.target.value; } }));
    return h("div.stack",
      h("p.small", `${fmtDate(from, { month: "short", day: "numeric" })} – ${fmtDate(to, { month: "short", day: "numeric" })}: ${plural(evs.length, "event")}, ${plural(due.length, "task")} due.`),
      evs.length ? h("ul.rvw-evs", evs.map((x) => h("li", `${fmtDate(x.date)}${x.ev.startTime && !x.ev.allDay ? " " + x.ev.startTime : ""} · ${x.ev.title}`))) : null,
      h("h3", "Top 3 for next week"), ...inputs,
      btn("add", "Add them as tasks for Monday", async () => {
        const ps = draft.priorities.map((s) => s.trim()).filter(Boolean);
        if (!ps.length) { toast("Write at least one priority."); return; }
        for (const title of ps) await saveTask(newTask({ title, due: from, priority: 3, tags: ["focus"], order: Date.now() }));
        toast(plural(ps.length, "priority", "priorities") + " added for " + fmtDate(from) + ".");
        draft.priorities = ["", "", ""]; redraw();
      }, "ghost sm"));
  },
  reflect() {
    const ws = prefs.get("weekStart", 1);
    const from = startOfWeek(today(), ws), to = addDays(from, 6);
    const done = state.log.filter((x) => x.d >= from && x.d <= to);
    const focus = focusReport(state.pomo || [], from, to);
    const ta = (k, label) => { const el = h("textarea.input", { rows: 3, placeholder: label, "aria-label": label, oninput: (e) => { draft[k] = e.target.value; } }); el.value = draft[k]; return h("label.field", h("span", label), el); };
    return h("div.stack",
      h("div.stat-grid", h("div.card.stat", h("b", String(done.length)), h("span.small.muted", "tasks done")), h("div.card.stat", h("b", fmtMins(focus.total)), h("span.small.muted", "focused"))),
      ta("well", "What went well?"), ta("better", "What could be better?"), ta("notes", "Anything else?"),
      btn("check", "Finish & save the review", async () => {
        const body = `# Weekly review · ${fmtDate(from, { month: "short", day: "numeric" })} – ${fmtDate(to, { month: "short", day: "numeric", year: "numeric" })}\n\n` +
          `- ${plural(done.length, "task")} done · ${fmtMins(focus.total)} focused\n\n## Went well\n${draft.well.trim() || "-"}\n\n## Could be better\n${draft.better.trim() || "-"}\n\n## Notes\n${draft.notes.trim() || "-"}\n\n## Done this week\n${done.slice(-30).map((x) => "- [x] " + x.title).join("\n") || "-"}\n\n#review`;
        const n = newNote({ title: `Weekly review ${from}`, body, folder: "Reviews" });
        await saveNote(n);
        prefs.set("lastReview", today());
        draft = { step: 0, priorities: ["", "", ""], well: "", better: "", notes: "" };
        celebrate("Weekly review done!");
        go("#/note/" + n.id);
      }, "primary"));
  },
};

