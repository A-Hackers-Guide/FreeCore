// Trackers: habits with streaks and a year heatmap, a mood journal and goals
// with milestones. All stored on this device in the "meta" store (so they're
// in backups and exports): state.habits, state.moods, state.goals.
import { h, toast, menu, dialog, confirmDialog, promptDialog, uid, haptic } from "../core/core.js";
import { state, prefs, saveMeta, on } from "./store.js";
import { todayYmd, addDays, fmtDate, parseYmd } from "./dates.js";
import { habitStreak, bestStreak, weekStreak, completionRate, heatmapWeeks, moodStats, goalProgress } from "./track.js";
import { openDaily } from "./views.js";
import { ico, ibtn, btn, go, emptyState, plural, EVENT_COLORS } from "./ui.js";

const MOODS = [["😞", "Awful"], ["🙁", "Bad"], ["😐", "Okay"], ["🙂", "Good"], ["😄", "Great"]];
const weekStart = () => prefs.get("weekStart", 1);
const saveHabits = () => saveMeta("habits");

export function trackersPage(params, query) {
  const tab = ["habits", "mood", "goals"].includes(query.tab) ? query.tab : prefs.get("trackTab", "habits");
  prefs.set("trackTab", tab);
  const body = h("div.track-body");
  const page = h("div.page.track-page",
    h("div.page-head", h("h1", "Trackers"), h("span.grow"),
      tab === "habits" ? btn("add", "Habit", () => editHabit(), "primary sm") : tab === "goals" ? btn("add", "Goal", () => editGoal(), "primary sm") : null),
    h("div.seg", { role: "tablist", "aria-label": "Tracker" }, [["habits", "Habits", "fire"], ["mood", "Mood", "mood"], ["goals", "Goals", "target"]].map(([v, l]) =>
      h("a", { href: "#/habits?tab=" + v, role: "tab", "aria-selected": String(v === tab), class: v === tab ? "on" : "" }, l))),
    body);
  const draw = () => {
    if (!page.isConnected && body.firstChild) return offs.forEach((f) => f());
    body.replaceChildren(tab === "habits" ? habitsView() : tab === "mood" ? moodView() : goalsView());
  };
  const offs = [on("meta:habits", draw), on("meta:moods", draw), on("meta:goals", draw)];
  draw();
  return page;
}

/* ----------------------------------------------------------------- habits */
function habitsView() {
  const today = todayYmd();
  const habits = state.habits.filter((x) => !x.archived);
  if (!habits.length) return emptyState("fire", "No habits yet", "Track something you want to do daily or a few times a week — water, reading, a walk.", btn("add", "Add a habit", () => editHabit(), "primary"));
  // Week strip: last 7 days, tap to toggle.
  const week = [...Array(7)].map((_, i) => addDays(today, i - 6));
  return h("div.stack",
    h("div.habit-list", habits.map((hb) => {
      const days = hb.days || {};
      const daily = (hb.target || 7) >= 7;
      const cur = daily ? habitStreak(days, today) : weekStreak(days, today, hb.target, weekStart());
      return h("div.card.habit", { style: { "--hc": hb.color || "var(--accent)" } },
        h("div.row.habit-head",
          h("span.habit-ic", hb.icon || "•"),
          h("div.grow", h("b", hb.name), h("div.small.muted", daily ? "Every day" : `${hb.target}× a week`)),
          h("span.streak", { title: daily ? "Current streak (days)" : "Current streak (weeks meeting the target)" }, h("span", { html: ico("fire") }), `${cur}${daily ? "d" : "w"}`),
          ibtn("more", "Habit options", (e) => menu(e, [
            { label: "Edit", icon: "edit", onclick: () => editHabit(hb) },
            { label: "Archive", icon: "folder", onclick: async () => { hb.archived = true; hb.updated = Date.now(); await saveHabits(); } },
            { label: "Delete", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete habit?", `“${hb.name}” and its history will be deleted.`, "Delete", true)) { state.habits = state.habits.filter((x) => x !== hb); await saveHabits(); } } },
          ]))),
        h("div.week-strip", week.map((d) => h("button.ws-day", { type: "button", class: (days[d] ? "on " : "") + (d === today ? "today" : ""), "aria-pressed": String(!!days[d]), "aria-label": `${hb.name} ${fmtDate(d)}`, onclick: () => toggleDay(hb, d) },
          h("span.small", fmtDate(d, { weekday: "narrow" })), h("span.ws-dot", { html: days[d] ? ico("check") : "" })))),
        heatmap(days, today),
        h("div.small.muted.habit-stats", `Best streak ${bestStreak(days)}d · last 30 days ${Math.round(completionRate(days, today, 30) * 100)}% · ${plural(Object.values(days).filter(Boolean).length, "check-in")}`));
    })),
    state.habits.some((x) => x.archived) ? h("details", h("summary.small.muted", "Archived habits"), h("div.list", state.habits.filter((x) => x.archived).map((hb) =>
      h("div.item", h("div.meta", h("div.title", hb.name)), btn(null, "Restore", async () => { hb.archived = false; hb.updated = Date.now(); await saveHabits(); }, "ghost sm"))))) : null);
}
async function toggleDay(hb, d) {
  hb.days = { ...(hb.days || {}) };
  if (hb.days[d]) delete hb.days[d]; else { hb.days[d] = true; haptic("light"); }
  hb.updated = Date.now();
  await saveHabits();
}
function heatmap(days, today, weeks = 26) {
  const cols = heatmapWeeks(today, weeks, weekStart());
  return h("div.heatmap", { role: "img", "aria-label": `Last ${weeks} weeks: ${Object.keys(days).filter((d) => days[d] && d >= cols[0][0]).length} days done` },
    cols.map((col) => h("div.hm-col", col.map((d) => h("span.hm-cell", { class: (d > today ? "future " : "") + (days[d] ? "on" : ""), title: fmtDate(d) + (days[d] ? " ✓" : "") })))));
}
export async function editHabit(hb) {
  const isNew = !hb;
  hb = hb || { id: uid(), name: "", icon: "💧", target: 7, color: EVENT_COLORS[state.habits.length % EVENT_COLORS.length], days: {}, created: Date.now() };
  const name = h("input.input", { value: hb.name, placeholder: "e.g. Drink water", "aria-label": "Name" });
  const icon = h("input.input.icon-input", { value: hb.icon || "", maxlength: 4, "aria-label": "Emoji" });
  const target = h("select.input", { "aria-label": "How often" }, [[7, "Every day"], [6, "6× a week"], [5, "5× a week"], [4, "4× a week"], [3, "3× a week"], [2, "2× a week"], [1, "Once a week"]].map(([v, l]) => h("option", { value: v, selected: v === (hb.target || 7) }, l)));
  let color = hb.color;
  const dots = h("div.color-dots", EVENT_COLORS.map((c) => h("button.color-dot", { type: "button", "aria-label": "Colour " + c, style: { background: c }, class: c === color ? "on" : "", onclick: (e) => { color = c; dots.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); e.currentTarget.classList.add("on"); } })));
  const v = await dialog({ title: isNew ? "New habit" : "Edit habit", body: h("div.stack", h("div.row", icon, name), h("label.field", h("span", "How often"), target), h("label.field", h("span", "Colour"), dots)),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: "save" }] });
  if (v !== "save" || !name.value.trim()) return;
  Object.assign(hb, { name: name.value.trim(), icon: icon.value.trim(), target: +target.value, color, updated: Date.now() });
  if (isNew) state.habits = [...state.habits, hb];
  await saveHabits();
}

/* ------------------------------------------------------------------- mood */
function moodView() {
  const today = todayYmd();
  const moods = state.moods || {};
  const cur = moods[today];
  const st = moodStats(moods, today, 30);
  const note = h("textarea.input", { rows: 2, placeholder: "What's on your mind? (optional)", "aria-label": "Mood note" });
  note.value = cur?.note || "";
  const save = async (m) => {
    state.moods = { ...state.moods, [today]: { m: m ?? cur?.m ?? 0, note: note.value.trim(), updated: Date.now() } };
    if (!state.moods[today].m && !state.moods[today].note) delete state.moods[today];
    await saveMeta("moods");
    if (m) { haptic("light"); toast("Mood saved for today."); }
  };
  note.addEventListener("change", () => save());
  const cols = heatmapWeeks(today, 26, weekStart());
  const wdNames = [0, 1, 2, 3, 4, 5, 6].map((i) => parseYmd(addDays("2024-01-07", i)).toLocaleDateString(undefined, { weekday: "short" }));
  return h("div.stack",
    h("div.card.mood-today", h("h2", "How are you today?"),
      h("div.mood-pick", { role: "radiogroup", "aria-label": "Mood" }, MOODS.map(([e, l], i) => h("button.mood-btn", { type: "button", role: "radio", "aria-checked": String(cur?.m === i + 1), class: cur?.m === i + 1 ? "on" : "", title: l, onclick: () => save(i + 1) },
        h("span.mood-e", e), h("span.small", l)))),
      note,
      h("div.row", h("span.grow"), btn("book", "Write in today's journal", () => openDaily(), "ghost sm"))),
    h("div.stat-cards",
      h("div.card.stat", h("b", st.avg != null ? MOODS[Math.round(st.avg) - 1][0] + " " + st.avg : "—"), h("span.small.muted", "30-day average")),
      h("div.card.stat", h("b", String(st.logged)), h("span.small.muted", "days logged"))),
    h("div.card", h("h3", "Last 26 weeks"), h("div.heatmap.mood-map", cols.map((col) => h("div.hm-col", col.map((d) => {
      const m = moods[d]?.m;
      return h("span.hm-cell", { class: (d > today ? "future " : "") + (m ? "m" + m : ""), title: fmtDate(d) + (m ? " · " + MOODS[m - 1][1] : "") + (moods[d]?.note ? " — " + moods[d].note : "") });
    }))))),
    st.logged ? h("div.card", h("h3", "By weekday (30 days)"), h("div.mood-wd", st.byWeekday.map((v, i) => h("div.mwd", h("span.mwd-bar", { style: { height: (v ? (v / 5) * 100 : 0) + "%" }, class: v ? "m" + Math.round(v) : "" }), h("span.small.muted", wdNames[i]))))) : null,
    recentMoods(moods));
}
function recentMoods(moods) {
  const list = Object.entries(moods).filter(([, e]) => e && (e.m || e.note)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  if (!list.length) return null;
  return h("section", h("h2.group-title", "Recent"), h("div.list", list.map(([d, e]) => h("div.item",
    h("span.mood-e", e.m ? MOODS[e.m - 1][0] : "·"), h("div.meta", h("div.title", fmtDate(d, { weekday: "long", month: "short", day: "numeric" })), e.note ? h("div.sub", e.note) : null)))));
}

/* ------------------------------------------------------------------ goals */
function goalsView() {
  const goals = state.goals.filter((g) => !g.archived);
  if (!goals.length) return emptyState("target", "No goals yet", "Set a goal, break it into milestones and tick them off.", btn("add", "Add a goal", () => editGoal(), "primary"));
  const today = todayYmd();
  return h("div.goal-list", goals.map((g) => {
    const p = goalProgress(g);
    const daysLeft = g.due ? Math.round((parseYmd(g.due) - parseYmd(today)) / 864e5) : null;
    return h("div.card.goal", { class: p >= 100 ? "complete" : "" },
      h("div.row", h("div.grow", h("b", g.name), h("div.small.muted", (g.due ? (daysLeft >= 0 ? `${plural(daysLeft, "day")} left · ${fmtDate(g.due)}` : `Was due ${fmtDate(g.due)}`) : "No deadline") + (g.why ? " · " + g.why : ""))),
        h("b.goal-pct", p + "%"),
        ibtn("more", "Goal options", (e) => menu(e, [
          { label: "Edit", icon: "edit", onclick: () => editGoal(g) },
          { label: p >= 100 ? "Archive" : "Mark complete & archive", icon: "check", onclick: async () => { g.archived = true; g.updated = Date.now(); await saveMeta("goals"); toast("Goal archived. Well done!"); } },
          { label: "Delete", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete goal?", `“${g.name}” will be deleted.`, "Delete", true)) { state.goals = state.goals.filter((x) => x !== g); await saveMeta("goals"); } } },
        ]))),
      h("div.meter", { role: "progressbar", "aria-valuenow": String(p), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": g.name + " progress" }, h("span", { style: { width: p + "%" } })),
      (g.milestones || []).length ? h("div.milestones", g.milestones.map((m) => h("label.row.ms", { class: m.done ? "done" : "" },
        h("input", { type: "checkbox", checked: !!m.done, onchange: async (e) => { m.done = e.target.checked; m.doneAt = m.done ? Date.now() : null; g.updated = Date.now(); await saveMeta("goals"); if (goalProgress(g) >= 100) toast("Goal reached! 🎉"); } }),
        h("span.grow", m.title), m.due ? h("span.small.muted", fmtDate(m.due)) : null))) :
        h("div.row", h("input.range", { type: "range", min: 0, max: 100, step: 5, value: g.progress || 0, "aria-label": "Progress", onchange: async (e) => { g.progress = +e.target.value; g.updated = Date.now(); await saveMeta("goals"); } })),
      h("form.row.ms-add", { onsubmit: async (e) => { e.preventDefault(); const v = e.target.elements[0].value.trim(); if (!v) return; g.milestones = [...(g.milestones || []), { id: uid(), title: v, done: false }]; g.updated = Date.now(); await saveMeta("goals"); } },
        h("input.input.grow", { placeholder: "Add a milestone", "aria-label": "New milestone" }), h("button.btn.ghost.sm", { type: "submit" }, "Add")));
  }), state.goals.some((g) => g.archived) ? h("details", h("summary.small.muted", `Archived goals (${state.goals.filter((g) => g.archived).length})`), h("div.list", state.goals.filter((g) => g.archived).map((g) =>
    h("div.item", h("div.meta", h("div.title", g.name), h("div.sub", goalProgress(g) + "%")), btn(null, "Restore", async () => { g.archived = false; g.updated = Date.now(); await saveMeta("goals"); }, "ghost sm"))))) : null);
}
export async function editGoal(g) {
  const isNew = !g;
  g = g || { id: uid(), name: "", why: "", due: "", milestones: [], progress: 0, created: Date.now() };
  const name = h("input.input", { value: g.name, placeholder: "e.g. Run a 10k", "aria-label": "Goal" });
  const why = h("input.input", { value: g.why || "", placeholder: "Why it matters (optional)", "aria-label": "Why" });
  const due = h("input.input", { type: "date", value: g.due || "", "aria-label": "Deadline" });
  const ms = h("textarea.input", { rows: 4, placeholder: "Milestones, one per line (optional)", "aria-label": "Milestones" });
  ms.value = (g.milestones || []).map((m) => m.title).join("\n");
  const v = await dialog({ title: isNew ? "New goal" : "Edit goal", body: h("div.stack", name, why, h("label.field", h("span", "Deadline"), due), h("label.field", h("span", "Milestones"), ms)),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: "save" }] });
  if (v !== "save" || !name.value.trim()) return;
  const old = new Map((g.milestones || []).map((m) => [m.title, m]));
  g.milestones = ms.value.split("\n").map((s) => s.trim()).filter(Boolean).map((t) => old.get(t) || { id: uid(), title: t, done: false });
  Object.assign(g, { name: name.value.trim(), why: why.value.trim(), due: due.value || "", updated: Date.now() });
  if (isNew) state.goals = [...state.goals, g];
  await saveMeta("goals");
}

// Quick check-in for the command palette / watch: today's habits.
export function habitCheckins() {
  const today = todayYmd();
  return state.habits.filter((x) => !x.archived).map((hb) => ({ hb, done: !!(hb.days || {})[today], toggle: () => toggleDay(hb, today) }));
}
