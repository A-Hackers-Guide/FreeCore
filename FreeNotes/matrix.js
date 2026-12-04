// Eisenhower matrix: open tasks sorted into Do first / Schedule / Delegate /
// Don't do by priority (important) and due date (urgent). Drag a task to
// another square (or use its buttons on touch screens and TV remotes) and
// FreeNotes changes its priority / date to match.
import { h, toast, haptic } from "../core/core.js";
import { state, prefs, saveTask, newTask } from "./store.js";
import { QUADRANTS, quadrantOf, moveToQuadrant } from "./plancore.js";
import { todayYmd } from "./dates.js";
import { taskRow } from "./tasks.js";
import { plural } from "./ui.js";

const urgentDays = () => prefs.get("urgentDays", 2);
export async function moveTask(t, q) {
  const ch = moveToQuadrant(t, q, todayYmd(), urgentDays());
  if (!Object.keys(ch).length) return;
  Object.assign(t, ch);
  if ("due" in ch) t.reminded = null;
  await saveTask(t);
  haptic("select");
  toast(`Moved to “${QUADRANTS.find((x) => x.id === q).title}”.`);
}

export function matrixView(open) {
  const today = todayYmd(), ud = urgentDays();
  const by = Object.fromEntries(QUADRANTS.map((q) => [q.id, []]));
  for (const t of open) by[quadrantOf(t, today, ud)].push(t);
  const order = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0);
  const squares = QUADRANTS.map((q) => {
    const list = by[q.id].sort(order);
    const add = h("form.mx-add", { onsubmit: async (e) => {
      e.preventDefault();
      const v = e.target.elements[0].value.trim();
      if (!v) return;
      const t = newTask({ title: v, order: Date.now() });
      Object.assign(t, moveToQuadrant(t, q.id, today, ud));
      await saveTask(t);
      e.target.reset();
    } }, h("input.input.sm", { placeholder: "Add here…", "aria-label": "Add a task to " + q.title }));
    const sq = h("section.mx-square", { dataset: { q: q.id }, "aria-label": q.title },
      h("div.mx-head", h("h2", q.title), h("span.small.muted", q.sub), h("span.grow"), h("span.badge", String(list.length))),
      h("div.task-list.mx-list", { role: "list" }, list.map((t) => h("div.board-card", taskRow(t, { showList: true }),
        h("div.card-move", QUADRANTS.filter((o) => o.id !== q.id).map((o) => h("button.btn.ghost.sm", { type: "button", "aria-label": `Move “${t.title}” to ${o.title}`, onclick: () => moveTask(t, o.id) }, "→ " + o.title)))))),
      list.length ? null : h("p.small.muted.board-empty", q.id === "do" ? "Nothing urgent and important. 🎉" : "Drag tasks here."),
      add);
    sq.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-freetask")) { e.preventDefault(); sq.classList.add("drop"); } });
    sq.addEventListener("dragleave", (e) => { if (!sq.contains(e.relatedTarget)) sq.classList.remove("drop"); });
    // capture phase: change the quadrant even when dropped onto another task row
    sq.addEventListener("drop", (e) => {
      sq.classList.remove("drop");
      const t = state.tasks.get(e.dataTransfer.getData("text/x-freetask"));
      if (!t) return;
      e.preventDefault();
      if (quadrantOf(t, today, ud) !== q.id) moveTask(t, q.id);
    }, true);
    return sq;
  });
  const days = h("select.input.sm", { "aria-label": "Urgent means due within", onchange: () => { prefs.set("urgentDays", +days.value); import("./store.js").then((s) => s.emit("tasks")); } },
    [[0, "today"], [1, "1 day"], [2, "2 days"], [3, "3 days"], [7, "a week"]].map(([v, l]) => h("option", { value: v, selected: v === ud }, l)));
  return h("div.matrix-wrap",
    h("div.row.wrap.small.muted", h("span", `${plural(open.length, "open task")}. Important = Medium/High priority or #important. Urgent = due within`), days, h("span", "or #urgent.")),
    h("div.matrix", squares));
}
