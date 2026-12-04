// Projects and OKRs, pure (no DOM).
//
// project: { id, name, color, list (task list it owns), start, due (YYYY-MM-DD), status: active|paused|done,
//            goalId, noteId, milestones: [{ id, title, date, done }], created, updated }
// goal key result (goal.krs): { id, title, kind: manual|tasks|project|habit, target, current, unit,
//            list, tag (tasks), projectId (project), habitId + from (habit) }

const DAY = 864e5;
export const ymdDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; };
export const dayYmd = (d) => new Date(d * DAY).toISOString().slice(0, 10);
const live = (tasks) => (tasks || []).filter((t) => t && !t.trashed);

export const projectTasks = (p, tasks) => live(tasks).filter((t) => (t.list || "Inbox") === p.list);

// → { done, total, msDone, msTotal, pct (0-100), overdue, next (first open task by due/priority/order) }
export function projectStats(p, tasks, today) {
  const ts = projectTasks(p, tasks);
  const done = ts.filter((t) => t.done).length;
  const ms = p.milestones || [];
  const msDone = ms.filter((m) => m.done).length;
  const total = ts.length + ms.length;
  const open = ts.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0));
  const pct = p.status === "done" ? 100 : total ? Math.round(((done + msDone) / total) * 100) : 0;
  return { done, total: ts.length, msDone, msTotal: ms.length, pct, overdue: open.filter((t) => t.due && t.due < today).length, next: open[0] || null, open: open.length };
}
// on-track | at-risk | late | stalled (open but nothing to do next) | done | paused
export function projectHealth(p, st, today) {
  if (p.status === "done" || (st.pct >= 100 && st.total + st.msTotal > 0)) return "done";
  if (p.status === "paused") return "paused";
  const due = ymdDay(p.due), t = ymdDay(today), start = ymdDay(p.start) ?? (p.created ? Math.floor(p.created / DAY) : null);
  if (due != null && t > due) return "late";
  if (st.overdue > 0) return "at-risk";
  if (due != null && start != null && due > start) {
    const elapsed = (t - start) / (due - start);
    if (elapsed - st.pct / 100 > 0.25 && elapsed > 0.3) return "at-risk";
  }
  if (!st.next && st.total + st.msTotal > 0 && st.msDone < st.msTotal) return "stalled";
  return "on-track";
}
export const HEALTH = { "on-track": ["On track", "ok"], "at-risk": ["At risk", "warn"], late: ["Late", "bad"], stalled: ["No next step", "warn"], done: ["Done", "ok"], paused: ["Paused", "muted"] };

// Gantt rows for one project (or many): the project bar, its milestones and dated tasks.
export function ganttRows(projects, tasks, today, { withTasks = true } = {}) {
  const rows = [];
  for (const p of projects) {
    const st = projectStats(p, tasks, today);
    const ts = withTasks ? projectTasks(p, tasks).filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due)) : [];
    const dates = [ymdDay(p.start), ymdDay(p.due), ...(p.milestones || []).map((m) => ymdDay(m.date)), ...ts.map((t) => ymdDay(t.due))].filter((d) => d != null);
    if (!dates.length) continue;
    const s = ymdDay(p.start) ?? Math.min(...dates), e = ymdDay(p.due) ?? Math.max(...dates);
    rows.push({ name: p.name, start: Math.min(s, e), end: Math.max(s, e) + 1, done: p.status === "done", active: p.status === "active", crit: projectHealth(p, st, today) === "late", milestone: false, pct: st.pct / 100, projectId: p.id });
    for (const m of (p.milestones || []).filter((m) => m.date).sort((a, b) => a.date.localeCompare(b.date))) rows.push({ name: "◆ " + m.title, start: ymdDay(m.date), end: ymdDay(m.date), milestone: true, done: !!m.done, projectId: p.id });
    for (const t of ts) {
      const st0 = ymdDay(t.start) ?? ymdDay(t.due);
      rows.push({ name: "  " + (t.title || "Untitled task"), start: Math.min(st0, ymdDay(t.due)), end: ymdDay(t.due) + 1, done: !!t.done, crit: !t.done && t.due < today, milestone: false, taskId: t.id });
    }
  }
  return rows;
}

/* ------------------------------------------------------------------ OKRs */
// Progress of one key result, 0..1. ctx = { tasks, projects, habits, today }
export function krProgress(kr, ctx = {}) {
  const clamp = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
  switch (kr.kind) {
    case "tasks": {
      const tag = String(kr.tag || "").replace(/^#/, "").toLowerCase();
      const ts = live(ctx.tasks).filter((t) => (kr.list ? (t.list || "Inbox") === kr.list : true) && (tag ? (t.tags || []).map((x) => String(x).toLowerCase()).includes(tag) : true));
      if (!kr.list && !tag) return 0;
      return ts.length ? clamp(ts.filter((t) => t.done).length / ts.length) : 0;
    }
    case "project": {
      const p = (ctx.projects || []).find((x) => x.id === kr.projectId);
      return p ? clamp(projectStats(p, ctx.tasks, ctx.today || "").pct / 100) : 0;
    }
    case "habit": {
      const hb = (ctx.habits || []).find((x) => x.id === kr.habitId);
      if (!hb) return 0;
      const from = kr.from || "0000-00-00";
      const n = Object.entries(hb.days || {}).filter(([d, v]) => v && d >= from && (!ctx.today || d <= ctx.today)).length;
      return clamp(n / Math.max(1, +kr.target || 1));
    }
    default: {
      const target = +kr.target, cur = +kr.current || 0, base = +kr.start || 0;
      if (!Number.isFinite(target) || target === base) return cur >= target ? 1 : 0;
      return clamp((cur - base) / (target - base));
    }
  }
}
// Goal progress 0-100: key results averaged when there are any, else milestones, else the manual slider.
export function okrProgress(g, ctx = {}) {
  const krs = g.krs || [];
  if (krs.length) return Math.round((krs.reduce((a, k) => a + krProgress(k, ctx), 0) / krs.length) * 100);
  const ms = g.milestones || [];
  if (ms.length) return Math.round((ms.filter((m) => m.done).length / ms.length) * 100);
  return Math.max(0, Math.min(100, Math.round(g.progress || 0)));
}
// A short "3 / 10 tasks", "40 / 100 km" style label for a key result.
export function krLabel(kr, ctx = {}) {
  if (kr.kind === "tasks") {
    const tag = String(kr.tag || "").replace(/^#/, "").toLowerCase();
    const ts = live(ctx.tasks).filter((t) => (kr.list ? (t.list || "Inbox") === kr.list : true) && (tag ? (t.tags || []).map((x) => String(x).toLowerCase()).includes(tag) : true));
    return `${ts.filter((t) => t.done).length} / ${ts.length} tasks`;
  }
  if (kr.kind === "project") return Math.round(krProgress(kr, ctx) * 100) + "% of the project";
  if (kr.kind === "habit") { const p = krProgress(kr, ctx); return `${Math.round(p * (+kr.target || 1))} / ${+kr.target || 1} check-ins`; }
  return `${+kr.current || 0} / ${+kr.target || 0}${kr.unit ? " " + kr.unit : ""}`;
}

// Deleting a task list (round 6): its tasks (also trashed ones) and goal key
// results move to `target`; projects that owned the list follow them to
// `target`, except to the Inbox — a project can't own the whole Inbox, so it is
// left without a list (`list: ""`) until you pick one. Before round 6 the tasks
// went to the Inbox and projects kept pointing at the deleted list.
// Mutates and returns { tasks, projects, unlinked, krs }.
export function deleteListRefs(data, name, target = "Inbox") {
  const out = { tasks: [], projects: [], unlinked: [], krs: 0 };
  if (!name || name === "Inbox" || name === target) return out;
  if (Array.isArray(data.lists)) {
    const next = data.lists.filter((l) => l !== name);
    if (target !== "Inbox" && !next.includes(target)) next.push(target);
    data.lists.splice(0, data.lists.length, ...next);
  }
  for (const t of data.tasks || []) if ((t.list || "Inbox") === name) { t.list = target; out.tasks.push(t); }
  for (const p of data.projects || []) if (p.list === name) {
    if (target === "Inbox") { p.list = ""; out.unlinked.push(p); } else p.list = target;
    out.projects.push(p);
  }
  for (const g of data.goals || []) for (const kr of g.krs || []) if (kr.list === name) { kr.list = target === "Inbox" ? "" : target; out.krs++; }
  return out;
}

// Renaming a task list must follow everything that points at it by name:
// tasks (including ones in the trash), projects (p.list) and goal key results
// (kr.list). Before round 5 projects and KRs kept the old name and lost their
// tasks. Merging into an existing list name is allowed (no duplicate lists).
// Mutates and returns { lists, tasks, projects, krs } = what changed.
export function renameListRefs(data, from, to) {
  const out = { lists: false, tasks: [], projects: [], krs: 0 };
  if (!from || !to || from === to) return out;
  if (Array.isArray(data.lists)) {
    const next = [];
    for (const l of data.lists) { const v = l === from ? to : l; if (!next.includes(v)) next.push(v); }
    if (next.join("\u0000") !== data.lists.join("\u0000")) { data.lists.splice(0, data.lists.length, ...next); out.lists = true; }
  }
  for (const t of data.tasks || []) if ((t.list || "Inbox") === from) { t.list = to; out.tasks.push(t); }
  for (const p of data.projects || []) if (p.list === from) { p.list = to; out.projects.push(p); }
  for (const g of data.goals || []) for (const kr of g.krs || []) if (kr.list === from) { kr.list = to; out.krs++; }
  return out;
}
