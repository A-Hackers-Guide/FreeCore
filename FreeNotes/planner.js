// Plan your day (time-blocking): tasks on the left, the day's timeline on the
// right with your events. Drag a task onto a time (mouse, pen or finger), or
// pick it and then pick a slot (keyboard, TV remote, gamepad). Drag a block to
// move it, its bottom edge to change how long it takes, or back to the list to
// unschedule it. "Auto-plan" fills the free time by due date and priority.
import { h, toast, haptic, device, menu } from "../core/core.js";
import { state, prefs, liveTasks, saveTask, completeTask } from "./store.js";
import { instances, editEvent } from "./calendar.js";
import { openTask } from "./tasks.js";
import { autoSchedule, blockOf, estOf, fmtEst, minuteAt, planOrder } from "./plancore.js";
import { todayYmd, addDays, relDay, fmtDate, fmtTime, minutes, hhmm } from "./dates.js";
import { ico, ibtn, btn, PRIORITY, plural } from "./ui.js";

let planDate = null; // the day being planned (kept while you stay in the app)
let armed = null;    // task id picked for "tap a slot" placement
const PX = 1.2;      // px per minute (72 px per hour)
const emit = () => import("./store.js").then((s) => s.emit("tasks"));

async function place(t, date, min) {
  t.due = date; t.time = hhmm(min); t.reminded = null;
  if (t.status === "done") t.status = "todo";
  armed = null;
  await saveTask(t);
  haptic("select");
}
async function unschedule(t) { t.time = null; t.reminded = null; armed = null; await saveTask(t); }

export function planView() {
  const today = todayYmd();
  if (!planDate || planDate < addDays(today, -30)) planDate = today;
  const date = planDate;
  const start = prefs.get("planStart", 7) * 60, end = prefs.get("planEnd", 22) * 60;
  const open = liveTasks().filter((t) => !t.done);
  const timed = open.filter((t) => t.due === date && t.time).concat(liveTasks().filter((t) => t.done && t.due === date && t.time));
  const toPlan = open.filter((t) => !t.time && t.due && (t.due === date || (date === today && t.due < today))).sort(planOrder);
  const undated = open.filter((t) => !t.due).sort(planOrder);
  const evs = instances(date, date).filter((x) => x.date === date && !x.ev.allDay && x.ev.startTime && x.end === date);
  const allDay = instances(date, date).filter((x) => x.ev.allDay || !x.ev.startTime || x.end !== x.date);
  const busy = evs.map((x) => ({ s: minutes(x.ev.startTime), e: minutes(x.ev.endTime || hhmm(minutes(x.ev.startTime) + 60)) }));

  /* ---- header */
  const go = (d) => { planDate = d; armed = null; emit(); };
  const plannedMins = timed.filter((t) => !t.done).reduce((s, t) => s + estOf(t), 0);
  const head = h("div.plan-head.row.wrap",
    ibtn("chevron", "Previous day", () => go(addDays(date, -1)), "flip"),
    h("h2.plan-date", relDay(date) === fmtDate(date, { month: "short", day: "numeric" }) ? fmtDate(date, { weekday: "long", month: "long", day: "numeric" }) : relDay(date) + " · " + fmtDate(date, { weekday: "short", month: "short", day: "numeric" })),
    ibtn("chevron", "Next day", () => go(addDays(date, 1))),
    date !== today ? btn(null, "Today", () => go(today), "ghost sm") : null,
    h("span.grow"),
    h("span.small.muted", plannedMins ? `${fmtEst(plannedMins)} planned` : ""),
    btn("timer", "Auto-plan", async () => {
      const pool = [...toPlan, ...(prefs.get("planUndated", false) ? undated : [])];
      if (!pool.length) { toast("Nothing left to plan for this day."); return; }
      const now = new Date();
      const earliest = date === today ? now.getHours() * 60 + now.getMinutes() + 5 : 0;
      const taken = [...busy, ...timed.filter((t) => !t.done).map(blockOf)];
      const plan = autoSchedule(pool, taken, { dayStart: Math.max(start, prefs.get("workStart", 9) * 60), dayEnd: Math.min(end, prefs.get("workEnd", 18) * 60), earliest });
      for (const p of plan) { const t = state.tasks.get(p.id); if (t) { t.due = date; t.time = p.time; t.reminded = null; await saveTask(t, true); } }
      emit();
      const left = pool.length - plan.length;
      toast(plan.length ? `Planned ${plural(plan.length, "task")}` + (left ? ` · ${left} didn't fit` : "") + "." : "No free time left in your working hours.", { action: plan.length ? "Undo" : null, onAction: async () => { for (const p of plan) { const t = state.tasks.get(p.id); if (t) { t.time = null; await saveTask(t, true); } } emit(); } });
    }, "primary sm"),
    ibtn("more", "Planner options", (e) => menu(e, [
      { label: (prefs.get("planUndated", false) ? "✓ " : "   ") + "Auto-plan tasks without a date too", onclick: () => { prefs.set("planUndated", !prefs.get("planUndated", false)); emit(); } },
      ...[[8, 17], [9, 17], [9, 18], [10, 19], [7, 15]].map(([a, b]) => ({ label: (prefs.get("workStart", 9) === a && prefs.get("workEnd", 18) === b ? "✓ " : "   ") + `Working hours ${a}:00–${b}:00`, onclick: () => { prefs.set("workStart", a); prefs.set("workEnd", b); emit(); } })),
      "-",
      { label: "Unschedule everything on this day", icon: "close", onclick: async () => { const list = timed.filter((t) => !t.done); for (const t of list) { t.time = null; await saveTask(t, true); } emit(); toast(`Cleared ${plural(list.length, "block")}.`); } },
    ])));

  /* ---- task list (left) */
  const chip = (t) => {
    const c = h("div.plan-chip", { tabindex: "0", role: "button", dataset: { id: t.id }, class: armed === t.id ? "armed" : "", style: { "--pc": PRIORITY[t.priority || 0].color },
      "aria-pressed": String(armed === t.id), "aria-label": `${t.title}, ${fmtEst(estOf(t))}. ${armed === t.id ? "Picked — now choose a time." : "Pick to schedule."}` },
      h("span.plan-grip", { html: ico("drag"), "aria-hidden": "true" }),
      h("span.plan-chip-t.ellipsis", t.title),
      t.due && t.due < date ? h("span.badge.over", relDay(t.due)) : null,
      h("button.plan-est", { type: "button", title: "Time needed (click to change)", "aria-label": "Time needed: " + fmtEst(estOf(t)), onclick: (e) => { e.stopPropagation(); estMenu(e, t); } }, fmtEst(estOf(t))));
    const pick = () => { if (c.dataset.dragged) return; armed = armed === t.id ? null : t.id; emit(); if (armed) toast("Now pick a time on the right.", { id: "plan-pick", ms: 2000 }); };
    c.addEventListener("click", pick);
    c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    dragSource(c, t, null);
    return c;
  };
  const list = h("section.plan-list", { "aria-label": "Tasks to schedule" },
    h("h3.group-title", "To schedule", h("span.small.muted", " " + toPlan.length)),
    toPlan.length ? h("div.plan-chips", toPlan.map(chip)) : h("p.small.muted", date === today ? "Everything due today has a time. 🎉" : "No unscheduled tasks due this day."),
    undated.length ? h("details.plan-undated", { open: prefs.get("planUndOpen", false), ontoggle: (e) => prefs.set("planUndOpen", e.target.open) },
      h("summary.small", `No date (${undated.length})`), h("div.plan-chips", undated.slice(0, 60).map(chip))) : null,
    allDay.length ? h("div.plan-allday.small", h("b", "All day: "), allDay.map((x) => x.ev.title || "(No title)").join(" · ")) : null,
    h("p.small.muted.plan-tip", device.touch ? "Drag a task by its grip onto a time, or tap it and then tap a time." : "Drag a task onto a time, or press Enter on it and then on a time. Drag a block's bottom edge to resize it."));

  /* ---- timeline (right) */
  const tl = h("div.plan-tl", { style: { height: (end - start) * PX + "px" } });
  for (let m = start; m < end; m += 60) tl.append(h("div.plan-hour", { style: { top: (m - start) * PX + "px" } }, h("span.small.muted", fmtTime(hhmm(m)))));
  for (let m = start; m < end; m += 30) tl.append(h("button.plan-slot", { type: "button", style: { top: (m - start) * PX + "px", height: 30 * PX + "px" }, "aria-label": "Schedule at " + fmtTime(hhmm(m)),
    onclick: () => { const t = armed && state.tasks.get(armed); if (t) place(t, date, m); else toast("Pick a task on the left first.", { id: "plan-pick", ms: 1800 }); } }));
  for (const x of evs) {
    const s = minutes(x.ev.startTime), e = minutes(x.ev.endTime || hhmm(s + 60));
    if (e <= start || s >= end) continue;
    tl.append(h("button.plan-ev", { type: "button", style: { top: (Math.max(s, start) - start) * PX + "px", height: Math.max(18, (Math.min(e, end) - Math.max(s, start)) * PX - 2) + "px", "--ec": x.ev.color || "var(--muted)" },
      title: x.ev.title, onclick: () => editEvent(x.ev, x.date) }, h("b.ellipsis", x.ev.title || "(No title)"), h("span.small", fmtTime(x.ev.startTime) + "–" + fmtTime(x.ev.endTime || hhmm(e)))));
  }
  for (const t of timed) {
    const { s, e } = blockOf(t);
    if (e <= start || s >= end) continue;
    const b = h("div.plan-block", { tabindex: "0", dataset: { id: t.id }, class: t.done ? "done" : "", style: { top: (Math.max(s, start) - start) * PX + "px", height: Math.max(22, (Math.min(e, end) - Math.max(s, start)) * PX - 2) + "px", "--pc": PRIORITY[t.priority || 0].color }, "aria-label": `${t.title}, ${fmtTime(t.time)}, ${fmtEst(estOf(t))}` },
      h("button.plan-done", { type: "button", "aria-label": (t.done ? "Mark not done: " : "Complete: ") + t.title, html: t.done ? ico("check") : "", onclick: (ev) => { ev.stopPropagation(); completeTask(t, !t.done); } }),
      h("div.plan-block-t", h("b.ellipsis", t.title), h("span.small", fmtTime(t.time) + "–" + fmtTime(hhmm(e)) + " · " + fmtEst(estOf(t)))),
      h("button.plan-x", { type: "button", title: "Unschedule", "aria-label": "Unschedule " + t.title, html: ico("close"), onclick: (ev) => { ev.stopPropagation(); unschedule(t); } }),
      t.done ? null : h("div.plan-resize", { "aria-hidden": "true", title: "Drag to change how long it takes" }));
    b.addEventListener("click", (ev) => { if (b.dataset.dragged) { delete b.dataset.dragged; return; } if (!ev.target.closest("button")) openTask(t); });
    b.addEventListener("keydown", async (ev) => {
      if (ev.target !== b) return;
      if (ev.key === "Enter") { ev.preventDefault(); openTask(t); }
      else if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); ev.stopPropagation(); await place(t, date, Math.max(0, Math.min(1425, s + (ev.key === "ArrowUp" ? -15 : 15)))); setTimeout(() => document.querySelector(`.plan-block[data-id="${t.id}"]`)?.focus(), 80); }
      else if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); unschedule(t); }
    });
    if (!t.done) { dragSource(b, t, { s }); resizeHandle(b.querySelector(".plan-resize"), t, b); }
    tl.append(b);
  }
  if (date === today) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); if (m >= start && m <= end) tl.append(h("div.now-line", { style: { top: (m - start) * PX + "px" } })); }
  const tlWrap = h("section.plan-tl-wrap", { "aria-label": "Timeline" }, tl);
  tl._plan = { date, start };
  // scroll near the current hour (or the first block) once shown
  requestAnimationFrame(() => { const first = date === today ? (new Date().getHours() * 60 - 60) : (timed[0] ? minutes(timed[0].time) - 60 : prefs.get("workStart", 9) * 60 - 30); tlWrap.scrollTop = Math.max(0, (first - start) * PX); });
  return h("div.plan-wrap", head, h("div.plan-grid", list, tlWrap));
}

function estMenu(e, t) {
  menu(e, [15, 30, 45, 60, 90, 120, 180].map((m) => ({ label: (estOf(t) === m ? "✓ " : "   ") + fmtEst(m), onclick: async () => { t.est = m; await saveTask(t); } })));
}

// Pointer drag (mouse, pen and touch) of a chip or block onto the timeline.
function dragSource(el, t, from) {
  const grip = from ? el : el.querySelector(".plan-grip") && device.touch ? el.querySelector(".plan-grip") : el;
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    const sx = e.clientX, sy = e.clientY;
    let ghost = null, moved = false;
    const tl = document.querySelector(".plan-tl");
    const list = document.querySelector(".plan-list");
    if (!tl) return;
    const { date, start } = tl._plan;
    const len = estOf(t);
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      if (!moved) {
        moved = true;
        try { grip.setPointerCapture(e.pointerId); } catch {}
        ghost = h("div.plan-ghost", { style: { height: len * PX + "px" } }, t.title);
        el.classList.add("dragging");
      }
      ev.preventDefault();
      const r = tl.getBoundingClientRect();
      const over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 20 && ev.clientY <= r.bottom;
      if (over) {
        const m = minuteAt(ev.clientY - r.top - (from ? 0 : 8), start, PX);
        ghost.style.top = (m - start) * PX + "px";
        ghost.dataset.m = m;
        ghost.textContent = fmtTime(hhmm(m)) + " · " + t.title;
        if (ghost.parentNode !== tl) tl.append(ghost);
      } else if (ghost.parentNode) { ghost.remove(); delete ghost.dataset.m; }
      list && list.classList.toggle("drop", !over && from && list.contains(document.elementFromPoint(ev.clientX, ev.clientY)));
      // auto-scroll the timeline near its edges
      const wrap = tl.parentNode, wr = wrap.getBoundingClientRect();
      if (ev.clientY > wr.bottom - 30) wrap.scrollTop += 12; else if (ev.clientY < wr.top + 30 && ev.clientY > wr.top - 40) wrap.scrollTop -= 12;
    };
    const up = async (ev) => {
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      el.classList.remove("dragging");
      list && list.classList.remove("drop");
      if (!moved) return;
      el.dataset.dragged = "1";
      setTimeout(() => { delete el.dataset.dragged; }, 400);
      const m = ghost && ghost.dataset.m;
      ghost && ghost.remove();
      if (m != null) await place(t, date, +m);
      else if (from && list && list.contains(document.elementFromPoint(ev.clientX, ev.clientY))) await unschedule(t);
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  });
  if (device.touch && !from) el.querySelector(".plan-grip").style.touchAction = "none";
  if (from) el.style.touchAction = "none";
}
function resizeHandle(handle, t, block) {
  if (!handle) return;
  handle.style.touchAction = "none";
  handle.addEventListener("pointerdown", (e) => {
    e.stopPropagation(); e.preventDefault();
    const y0 = e.clientY, h0 = block.offsetHeight, est0 = estOf(t);
    try { handle.setPointerCapture(e.pointerId); } catch {}
    const move = (ev) => { const mins = Math.max(15, Math.round((est0 + (ev.clientY - y0) / PX) / 15) * 15); block.style.height = mins * PX - 2 + "px"; block.dataset.est = mins; };
    const up = async () => {
      handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
      block.dataset.dragged = "1";
      if (block.dataset.est && +block.dataset.est !== est0) { t.est = +block.dataset.est; await saveTask(t); } else block.style.height = h0 + "px";
    };
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
  });
}
