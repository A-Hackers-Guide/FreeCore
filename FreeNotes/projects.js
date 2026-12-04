// Projects: a task list with dates, milestones, a health check, a project note
// and a Gantt timeline (one project, or all of them). Projects live in the
// "meta" store (state.projects) so backups, exports and sync include them.
// A project owns a task list, so tasks added anywhere with @ListName count.
import { h, toast, dialog, confirmDialog, menu, uid, celebrate } from "../core/core.js";
import { state, saveMeta, liveTasks, newNote, saveNote, noteTitle, on } from "./store.js";
import { todayYmd, fmtDate } from "./dates.js";
import { ibtn, btn, go, emptyState, plural, EVENT_COLORS, ico } from "./ui.js";
import { taskRow, quickAdd, openTask } from "./tasks.js";
import { projectStats, projectHealth, HEALTH, ganttRows, projectTasks } from "./projcore.js";
import { ganttSVG } from "./charts.js";

const findProject = (id) => (state.projects || []).find((p) => p.id === id);
async function saveProjects() { await saveMeta("projects"); }

export async function editProject(p) {
  const isNew = !p;
  p = p || { id: uid(), name: "", color: EVENT_COLORS[(state.projects || []).length % EVENT_COLORS.length], list: "", start: todayYmd(), due: "", status: "active", goalId: "", milestones: [], created: Date.now() };
  const name = h("input.input", { value: p.name, placeholder: "e.g. Kitchen renovation", "aria-label": "Project name", required: true });
  const lists = [...new Set([...state.lists, ...liveTasks().map((t) => t.list || "Inbox")])].filter((l) => l !== "Inbox");
  const list = h("select.input", { "aria-label": "Task list" }, h("option", { value: "" }, "A new list named after the project"), lists.map((l) => h("option", { value: l, selected: l === p.list }, "@" + l)));
  const start = h("input.input", { type: "date", value: p.start || "", "aria-label": "Start" });
  const due = h("input.input", { type: "date", value: p.due || "", "aria-label": "Deadline" });
  const goal = h("select.input", { "aria-label": "Goal" }, h("option", { value: "" }, "No goal"), (state.goals || []).filter((g) => !g.archived).map((g) => h("option", { value: g.id, selected: g.id === p.goalId }, g.name)));
  const status = h("select.input", { "aria-label": "Status" }, [["active", "Active"], ["paused", "Paused"], ["done", "Done"]].map(([v, l]) => h("option", { value: v, selected: v === p.status }, l)));
  const ms = h("textarea.input", { rows: 4, placeholder: "Milestones, one per line. Add a date: “Plans approved 2026-03-01”", "aria-label": "Milestones" });
  ms.value = (p.milestones || []).map((m) => m.title + (m.date ? " " + m.date : "")).join("\n");
  const v = await dialog({ title: isNew ? "New project" : "Edit project", wide: true, body: h("div.stack", name,
    h("div.row.wrap", h("label.field.grow", h("span", "Start"), start), h("label.field.grow", h("span", "Deadline"), due), h("label.field.grow", h("span", "Status"), status)),
    h("div.row.wrap", h("label.field.grow", h("span", "Tasks come from"), list), h("label.field.grow", h("span", "Counts towards"), goal)),
    h("label.field", h("span", "Milestones"), ms)),
    actions: [{ label: "Cancel", value: null }, { label: isNew ? "Create" : "Save", primary: true, value: "save" }] });
  if (v !== "save" || !name.value.trim()) return null;
  const old = new Map((p.milestones || []).map((m) => [m.title, m]));
  p.milestones = ms.value.split("\n").map((s) => s.trim()).filter(Boolean).map((line) => {
    const m = /^(.*?)\s+(\d{4}-\d{2}-\d{2})$/.exec(line);
    const title = m ? m[1].trim() : line, date = m ? m[2] : "";
    const was = old.get(title);
    return was ? { ...was, date } : { id: uid(), title, date, done: false };
  });
  const nm = name.value.trim().slice(0, 120);
  // Picked list, else (new project) a list named after it; editing keeps the current list.
  p.list = list.value || (isNew || !p.list ? nm.replace(/[@#]/g, "").trim() : p.list) || nm;
  if (!state.lists.includes(p.list)) { state.lists.push(p.list); saveMeta("lists"); }
  Object.assign(p, { name: nm, start: start.value || "", due: due.value || "", goalId: goal.value || "", status: status.value, updated: Date.now() });
  if (isNew) state.projects = [...(state.projects || []), p];
  await saveProjects();
  return p;
}

export function projectsPage(params, query) {
  if (params.id) return projectPage(params.id);
  const page = h("div.page.projects-page");
  const draw = () => {
    const today = todayYmd();
    const all = state.projects || [];
    const showDone = query.done === "1";
    const list = all.filter((p) => showDone || p.status !== "done").sort((a, b) => (a.status === "done") - (b.status === "done") || (a.due || "9999").localeCompare(b.due || "9999"));
    const timeline = query.view === "timeline";
    page.replaceChildren(
      h("div.page-head", h("h1", "Projects"), h("span.grow"),
        h("a.btn.ghost.sm", { href: timeline ? "#/projects" : "#/projects?view=timeline" }, timeline ? "Cards" : "Timeline"),
        btn("add", "New project", async () => { const p = await editProject(); if (p) go("#/projects/" + p.id); }, "primary sm")),
      h("p.small.muted", "A project is a task list with dates and milestones. Tasks added anywhere with @ListName count towards it."),
      !all.length ? emptyState("target", "No projects yet", "Group tasks into a project with a deadline, milestones and a timeline.", btn("add", "New project", async () => { const p = await editProject(); if (p) go("#/projects/" + p.id); }, "primary")) :
        timeline ? timelineView(list, today) :
          h("div.proj-cards", list.map((p) => projectCard(p, today))),
      all.some((p) => p.status === "done") ? h("a.small", { href: showDone ? "#/projects" : "#/projects?done=1" }, showDone ? "Hide finished projects" : `Show finished projects (${all.filter((p) => p.status === "done").length})`) : null);
  };
  draw();
  const offs = [on("tasks", () => page.isConnected ? draw() : offs.forEach((f) => f())), on("meta:projects", () => page.isConnected ? draw() : offs.forEach((f) => f()))];
  return page;
}
function healthBadge(p, st, today) {
  const hl = projectHealth(p, st, today);
  const [label, cls] = HEALTH[hl];
  return h("span.badge.health." + cls, label);
}
function projectCard(p, today) {
  const st = projectStats(p, liveTasks(), today);
  return h("a.card.proj-card", { href: "#/projects/" + p.id, style: { "--pc": p.color || "var(--accent)" } },
    h("div.row", h("b.grow", p.name), healthBadge(p, st, today)),
    h("div.meter", { role: "progressbar", "aria-valuenow": String(st.pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": p.name + " progress" }, h("span", { style: { width: st.pct + "%" } })),
    h("div.small.muted", [`${st.pct}%`, `${st.done}/${st.total} tasks`, st.msTotal ? `${st.msDone}/${st.msTotal} milestones` : "", p.due ? "due " + fmtDate(p.due, { month: "short", day: "numeric" }) : ""].filter(Boolean).join(" · ")),
    st.next ? h("div.small.proj-next", "Next: " + st.next.title) : null);
}
function timelineView(list, today) {
  const rows = ganttRows(list, liveTasks(), today, { withTasks: false });
  if (!rows.length) return emptyState("calendar", "Nothing to show yet", "Give your projects a start date and a deadline to see them on a timeline.");
  const wrap = h("div.diagram.proj-gantt", { html: ganttSVG(rows, { today }) });
  wrap.addEventListener("click", (e) => { const r = e.target.closest("rect, path"); if (!r) return; const i = [...wrap.querySelectorAll(".gt-bar, .gt-ms")].indexOf(r); const row = rows[i]; if (row && row.projectId) go("#/projects/" + row.projectId); });
  return h("div.stack", wrap, h("p.small.muted", "Bars run from start to deadline; the thin line shows progress, ◆ are milestones and the red line is today."));
}

function projectPage(id) {
  const page = h("div.page.project-page");
  const draw = () => {
    const p = findProject(id);
    if (!p) { page.replaceChildren(emptyState("target", "Project not found", "It may have been deleted.", h("a.btn.primary", { href: "#/projects" }, "All projects"))); return; }
    const today = todayYmd();
    const tasks = liveTasks();
    const st = projectStats(p, tasks, today);
    const ts = projectTasks(p, tasks);
    const open = ts.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (b.priority || 0) - (a.priority || 0));
    const done = ts.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    const goal = p.goalId && (state.goals || []).find((g) => g.id === p.goalId);
    const rows = ganttRows([p], tasks, today);
    const note = p.noteId && state.notes.get(p.noteId);
    page.replaceChildren(
      h("div.page-head", h("a.icon-btn", { href: "#/projects", "aria-label": "All projects", title: "All projects", html: ico("back") }), h("h1.grow", p.name), healthBadge(p, st, today),
        ibtn("more", "Project options", (e) => menu(e, [
          { label: "Edit project", icon: "edit", onclick: () => editProject(p) },
          { label: p.status === "done" ? "Reopen" : "Mark as done", icon: "check", onclick: async () => { p.status = p.status === "done" ? "active" : "done"; p.updated = Date.now(); await saveProjects(); if (p.status === "done") celebrate("Project done: " + p.name); } },
          p.list ? { label: "Open task list", icon: "playlist", onclick: () => go("#/tasks/list/" + encodeURIComponent(p.list)) } : null,
          { label: "Delete project (keeps its tasks)", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete project?", `“${p.name}” will be deleted. ${p.list ? "Its tasks stay in @" + p.list + "." : ""}`, "Delete", true)) { state.projects = state.projects.filter((x) => x.id !== p.id); await saveProjects(); go("#/projects"); } } },
        ].filter(Boolean)))),
      h("div.row.wrap.small.muted.proj-meta",
        h("span", p.start ? "Started " + fmtDate(p.start) : "No start date"), h("span", p.due ? "Due " + fmtDate(p.due) : "No deadline"),
        p.list ? h("a", { href: "#/tasks/list/" + encodeURIComponent(p.list) }, "@" + p.list) : h("span", "No task list"), goal ? h("a", { href: "#/habits?tab=goals" }, "Goal: " + goal.name) : null),
      h("div.meter", { role: "progressbar", "aria-valuenow": String(st.pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "Progress" }, h("span", { style: { width: st.pct + "%" } })),
      h("p.small", `${st.pct}% · ${plural(st.done, "task")} done, ${st.open} open${st.overdue ? `, ${st.overdue} overdue` : ""}${st.msTotal ? ` · ${st.msDone}/${st.msTotal} milestones` : ""}`),
      h("div.proj-grid",
        h("section.stack",
          h("h2.group-title", "Tasks"),
          // its list was deleted (round 6): pick a new one before adding tasks
          p.list ? quickAdd({ defaults: { list: p.list } }) : h("div.stack", h("p.small.muted", "This project has no task list (it was deleted). Choose one to count its tasks again."), btn("playlist", "Choose a task list", () => editProject(p), "primary sm")),
          open.length ? h("div.task-list", open.map((t) => taskRow(t, { showList: false, draggable: false }))) : h("p.small.muted", "No open tasks. Add the next step above."),
          done.length ? h("details", h("summary.small.muted", `Done (${done.length})`), h("div.task-list", done.slice(0, 50).map((t) => taskRow(t, { showList: false, draggable: false })))) : null),
        h("section.stack",
          h("h2.group-title", "Milestones"),
          (p.milestones || []).length ? h("div.milestones", p.milestones.map((m) => h("label.row.ms", { class: m.done ? "done" : "" },
            h("input", { type: "checkbox", checked: !!m.done, onchange: async (e) => { m.done = e.target.checked; m.doneAt = m.done ? Date.now() : null; p.updated = Date.now(); await saveProjects(); if (m.done) toast("Milestone reached: " + m.title); } }),
            h("span.grow", m.title), m.date ? h("span.small.muted", { class: !m.done && m.date < today ? "late" : "" }, fmtDate(m.date, { month: "short", day: "numeric" })) : null))) : h("p.small.muted", "No milestones yet."),
          h("form.row.ms-add", { onsubmit: async (e) => {
            e.preventDefault();
            const [t, d] = e.target.elements;
            if (!t.value.trim()) return;
            p.milestones = [...(p.milestones || []), { id: uid(), title: t.value.trim(), date: d.value || "", done: false }];
            p.updated = Date.now(); await saveProjects();
          } }, h("input.input.grow", { placeholder: "Add a milestone", "aria-label": "New milestone" }), h("input.input", { type: "date", "aria-label": "Milestone date" }), h("button.btn.ghost.sm", { type: "submit" }, "Add")),
          h("h2.group-title", "Project note"),
          note ? h("a.card.proj-note", { href: "#/note/" + note.id }, h("b", noteTitle(note)), h("div.small.muted", "Open the project's note")) :
            btn("note", "Create a project note", async () => {
              const n = newNote({ title: p.name, body: `## Goal\n${goal ? "Counts towards: " + goal.name + "\n" : ""}\n## Open tasks\n\`\`\`tasks\nlist:${p.list} done:no sort:due\n\`\`\`\n\n## Notes\n- \n`, manualTags: ["project"] });
              await saveNote(n);
              p.noteId = n.id; p.updated = Date.now(); await saveProjects();
              go("#/note/" + n.id);
            }, "ghost sm"))),
      h("h2.group-title", "Timeline"),
      rows.length ? h("div.diagram.proj-gantt", { html: ganttSVG(rows, { today }) }) : h("p.small.muted", "Add a start date, a deadline, dated milestones or tasks with due dates to see a Gantt chart."));
  };
  draw();
  const offs = [on("tasks", () => page.isConnected ? draw() : offs.forEach((f) => f())), on("meta:projects", () => page.isConnected ? draw() : offs.forEach((f) => f()))];
  return page;
}
export { openTask };
