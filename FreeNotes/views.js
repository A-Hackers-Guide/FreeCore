// Other screens: journal (daily notes + calendar picker), graph of linked
// notes, global search across notes/tasks/events, the watch checklist, and
// reminders (Notification API while the app is open + missed ones on open).
import { h, toast, debounce, device, setBadge, haptic } from "../core/core.js";
import { state, prefs, on, newNote, saveNote, noteTitle, liveNotes, liveTasks, completeTask, findNoteByTitle } from "./store.js";
import { stripMarkdown } from "./md.js";
import { todayYmd, addDays, addMonths, startOfMonth, startOfWeek, parseYmd, monthTitle, fmtDate, fmtTime, relDay, at, minutes } from "./dates.js";
import { ico, ibtn, btn, go, emptyState, highlight, snippet, plural } from "./ui.js";
import { searchScore } from "./notes.js";
import { allTemplates, fillAsync } from "./templates.js";
import { instances, editEvent } from "./calendar.js";
import { openTask, taskRow } from "./tasks.js";

/* ---------------------------------------------------------------- journal */
export async function openDaily(d = todayYmd()) {
  let n = liveNotes().find((x) => x.daily === d);
  if (!n) {
    const tpl = allTemplates().find((t) => t.id === prefs.get("journalTpl", "b:journal")) || allTemplates().find((t) => t.id === "b:journal");
    const x = (await fillAsync(tpl, { date: parseYmd(d) })) || { title: "", body: "" };
    n = newNote({ title: x.title, body: x.body, daily: d, folder: "Journal" });
    await saveNote(n);
  }
  go("#/note/" + n.id);
}
export function journalPage(params, query) {
  if (params.date) { openDaily(params.date); return h("div.page"); }
  const month = query.m ? query.m + "-01" : startOfMonth(todayYmd());
  const entries = new Map(liveNotes().filter((n) => n.daily).map((n) => [n.daily, n]));
  const ws = prefs.get("weekStart", 1);
  const gs = startOfWeek(month, ws);
  const today = todayYmd();
  const cal = h("div.jcal", { role: "grid", "aria-label": monthTitle(month) },
    [...Array(7)].map((_, i) => h("div.dow", parseYmd(addDays(gs, i)).toLocaleDateString(undefined, { weekday: "narrow" }))),
    [...Array(42)].map((_, i) => {
      const d = addDays(gs, i);
      const has = entries.has(d);
      return h("button.jday", { type: "button", class: (d.slice(0, 7) !== month.slice(0, 7) ? "other " : "") + (d === today ? "today " : "") + (has ? "has" : ""),
        "aria-label": fmtDate(d, { weekday: "long", month: "long", day: "numeric" }) + (has ? " — has an entry" : ""), onclick: () => openDaily(d) }, String(parseYmd(d).getDate()));
    }));
  const list = [...entries.values()].sort((a, b) => b.daily.localeCompare(a.daily));
  // streak of consecutive journal days
  let jstreak = 0, d = entries.has(today) ? today : addDays(today, -1);
  while (entries.has(d)) { jstreak++; d = addDays(d, -1); }
  return h("div.page.journal-page",
    h("div.page-head", h("h1", "Journal"), h("span.grow"), btn("book", "Today's entry", () => openDaily(), "primary")),
    h("div.journal-grid",
      h("section.card.jcal-card",
        h("div.row", ibtn("chevron", "Previous month", () => go("#/journal?m=" + addMonths(month, -1).slice(0, 7)), "flip"), h("h2.grow.center", monthTitle(month)), ibtn("chevron", "Next month", () => go("#/journal?m=" + addMonths(month, 1).slice(0, 7)))),
        cal,
        h("p.small.muted", jstreak ? `${plural(jstreak, "day")} in a row. ` : "", `${plural(list.length, "entry", "entries")} in total. Days with a dot have an entry.`)),
      h("section.journal-list",
        list.length ? h("div.list", list.slice(0, 100).map((n) => h("a.item", { href: "#/note/" + n.id },
          h("div.jdate", h("b", String(parseYmd(n.daily).getDate())), h("span.small", parseYmd(n.daily).toLocaleDateString(undefined, { month: "short" }))),
          h("div.meta", h("div.title", relDay(n.daily) === fmtDate(n.daily, { month: "short", day: "numeric" }) ? fmtDate(n.daily, { weekday: "long", month: "long", day: "numeric" }) : relDay(n.daily)),
            h("div.sub", n.locked ? "Locked" : snippet(stripMarkdown(n.body), "", 110)))))) :
          emptyState("book", "Start your journal", "One note per day, made from the Journal template. Pick any day on the calendar.", btn("book", "Write today's entry", () => openDaily(), "primary")))));
}

/* ------------------------------------------------------------------ graph */
export function graphPage() {
  const notes = liveNotes().filter((n) => !n.archived);
  const byTitle = new Map(notes.map((n) => [noteTitle(n).toLowerCase(), n]));
  const nodes = notes.map((n, i) => ({ n, id: n.id, x: Math.cos(i * 2.4) * (50 + i * 6), y: Math.sin(i * 2.4) * (50 + i * 6), vx: 0, vy: 0, deg: 0 }));
  const idx = new Map(nodes.map((x, i) => [x.id, i]));
  const edges = [];
  for (const a of nodes) for (const l of a.n.links || []) { const b = byTitle.get(l.toLowerCase()); if (b && b.id !== a.id) { edges.push([idx.get(a.id), idx.get(b.id)]); a.deg++; nodes[idx.get(b.id)].deg++; } }
  // tags as hub nodes (optional)
  const showTags = prefs.get("graphTags", false);
  if (showTags) {
    const tagNodes = new Map();
    for (const a of nodes.slice()) for (const t of a.n.tags || []) {
      if (!tagNodes.has(t)) { const tn = { tag: t, id: "tag:" + t, x: Math.random() * 200 - 100, y: Math.random() * 200 - 100, vx: 0, vy: 0, deg: 0 }; tagNodes.set(t, nodes.length); nodes.push(tn); }
      edges.push([idx.get(a.id), tagNodes.get(t)]); a.deg++; nodes[tagNodes.get(t)].deg++;
    }
  }
  const canvas = h("canvas.graph-canvas", { "aria-label": "Graph of notes and the links between them", "data-nav": "off", tabindex: "0" });
  const info = h("p.small.muted", `${plural(notes.length, "note")}, ${plural(edges.length, "link")}. Drag to pan, scroll or pinch to zoom, click a note to open it.`);
  const page = h("div.page.graph-page", h("div.page-head", h("h1", "Graph"), h("span.grow"),
    h("label.row.small", h("span.switch", h("input", { type: "checkbox", checked: showTags, onchange: (e) => { prefs.set("graphTags", e.target.checked); page.replaceWith(graphPage()); } }), h("i")), "Show tags"),
    h("label.row.small", h("span.switch", h("input", { type: "checkbox", checked: prefs.get("graphOrphans", true), onchange: (e) => { prefs.set("graphOrphans", e.target.checked); page.replaceWith(graphPage()); } }), h("i")), "Unlinked notes")),
    info, canvas);
  if (!notes.length) { canvas.replaceWith(emptyState("graph", "No notes yet", "Link notes with [[Note title]] and they'll appear connected here.")); return page; }
  const visible = prefs.get("graphOrphans", true) ? nodes : nodes.filter((x) => x.deg > 0);
  let scale = 1, ox = 0, oy = 0, hover = null, raf = 0, alpha = 1;
  const cs = getComputedStyle(document.documentElement);
  const col = (v, d) => cs.getPropertyValue(v).trim() || d;
  const ctx = canvas.getContext("2d");
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); canvas.width = r.width * dpr; canvas.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const tick = () => {
    // simple force layout: repulsion, springs, centering
    const N = visible.length;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = visible[i], b = visible[j];
      let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 0.01;
      if (d2 > 160000) continue;
      const f = 900 / d2;
      dx *= f; dy *= f; a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
    }
    for (const [i, j] of edges) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 70) * 0.01;
      a.vx += dx / d * f * d * 0.05; a.vy += dy / d * f * d * 0.05; b.vx -= dx / d * f * d * 0.05; b.vy -= dy / d * f * d * 0.05;
    }
    for (const a of visible) { if (a.fixed) { a.vx = a.vy = 0; continue; } a.vx -= a.x * 0.002; a.vy -= a.y * 0.002; a.x += a.vx * alpha; a.y += a.vy * alpha; a.vx *= 0.6; a.vy *= 0.6; }
    alpha *= 0.985;
  };
  const draw = () => {
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.save();
    ctx.translate(r.width / 2 + ox, r.height / 2 + oy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = col("--line", "#ccc");
    ctx.lineWidth = 1 / scale;
    const hl = hover ? new Set(edges.filter(([i, j]) => nodes[i] === hover || nodes[j] === hover).flatMap(([i, j]) => [nodes[i], nodes[j]])) : null;
    for (const [i, j] of edges) {
      const a = nodes[i], b = nodes[j];
      ctx.globalAlpha = hl && !(hl.has(a) && hl.has(b)) ? 0.15 : 0.9;
      ctx.strokeStyle = hl && hl.has(a) && hl.has(b) ? col("--accent", "#e08a00") : col("--muted", "#888");
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const a of visible) {
      const rad = 4 + Math.min(10, Math.sqrt(a.deg) * 2.2);
      ctx.globalAlpha = hl && !hl.has(a) ? 0.25 : 1;
      ctx.fillStyle = a.tag ? col("--muted", "#888") : a === hover ? col("--accent", "#e08a00") : a.n.pinned ? col("--accent", "#e08a00") : col("--text", "#333");
      ctx.beginPath(); ctx.arc(a.x, a.y, rad, 0, Math.PI * 2); ctx.fill();
      if (scale > 0.6 || a === hover || a.deg > 2) {
        ctx.fillStyle = col("--text", "#333");
        ctx.font = `${12 / Math.max(scale, 0.7)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText((a.tag ? "#" + a.tag : noteTitle(a.n)).slice(0, 32), a.x, a.y + rad + 13 / Math.max(scale, 0.7));
      }
    }
    ctx.restore();
  };
  const loop = () => {
    if (!canvas.isConnected) { cancelAnimationFrame(raf); return; }
    if (alpha > 0.02) tick();
    draw();
    raf = requestAnimationFrame(loop);
  };
  if (device.lowEnd || matchMedia("(prefers-reduced-motion: reduce)").matches) { for (let i = 0; i < 300; i++) tick(); alpha = 0; }
  const toWorld = (cx, cy) => { const r = canvas.getBoundingClientRect(); return { x: (cx - r.left - r.width / 2 - ox) / scale, y: (cy - r.top - r.height / 2 - oy) / scale }; };
  const hit = (cx, cy) => { const p = toWorld(cx, cy); let best = null, bd = 400 / (scale * scale); for (const a of visible) { const d = (a.x - p.x) ** 2 + (a.y - p.y) ** 2; if (d < bd) { bd = d; best = a; } } return best; };
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const n = hit(e.clientX, e.clientY);
    drag = { n, x: e.clientX, y: e.clientY, ox, oy, moved: false };
    if (n) { n.fixed = true; alpha = Math.max(alpha, 0.3); }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) { const n = hit(e.clientX, e.clientY); if (n !== hover) { hover = n; canvas.style.cursor = n ? "pointer" : "grab"; } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.n) { const p = toWorld(e.clientX, e.clientY); drag.n.x = p.x; drag.n.y = p.y; alpha = Math.max(alpha, 0.2); }
    else { ox = drag.ox + dx; oy = drag.oy + dy; }
  });
  canvas.addEventListener("pointerup", () => {
    if (drag && drag.n) { drag.n.fixed = false; if (!drag.moved) { if (drag.n.tag) go("#/notes?tag=" + encodeURIComponent(drag.n.tag)); else go("#/note/" + drag.n.id); } }
    drag = null;
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); scale = Math.max(0.2, Math.min(4, scale * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "+" || e.key === "=") scale = Math.min(4, scale * 1.2);
    else if (e.key === "-") scale = Math.max(0.2, scale / 1.2);
    else if (e.key === "ArrowLeft") ox += 40; else if (e.key === "ArrowRight") ox -= 40; else if (e.key === "ArrowUp") oy += 40; else if (e.key === "ArrowDown") oy -= 40;
    else return;
    e.preventDefault();
  });
  requestAnimationFrame(() => { size(); loop(); });
  const ro = new ResizeObserver(() => size());
  ro.observe(canvas);
  return page;
}

/* ----------------------------------------------------------------- search */
export function searchPage(params, query) {
  const input = h("input.input", { type: "search", placeholder: "Search notes, tasks and events", value: query.q || "", "aria-label": "Search everything", id: "global-search", autocomplete: "off" });
  const out = h("div.search-results");
  const run = () => {
    const q = input.value.trim();
    history.replaceState(null, "", "#/search" + (q ? "?q=" + encodeURIComponent(q) : ""));
    if (!q) { out.replaceChildren(h("p.muted", "Type to search. Tips: #tag finds tagged notes; all words must match.")); return; }
    const notes = liveNotes().map((n) => [n, searchScore(n, q)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 50).map((x) => x[0]);
    const words = q.toLowerCase().split(/\s+/);
    const tasks = liveTasks().filter((t) => words.every((w) => (t.title + " " + (t.notes || "") + " " + (t.tags || []).map((x) => "#" + x).join(" ") + " @" + t.list).toLowerCase().includes(w))).slice(0, 50);
    const events = [...state.events.values()].filter((e) => words.every((w) => (e.title + " " + (e.notes || "") + " " + (e.location || "") + " " + (e.category || "")).toLowerCase().includes(w))).slice(0, 50);
    const locked = liveNotes().filter((n) => n.locked).length;
    out.replaceChildren(
      notes.length ? h("section", h("h2.group-title", "Notes ", h("span.small.muted", String(notes.length))), h("div.list", notes.map((n) => h("a.item", { href: "#/note/" + n.id },
        h("div.meta", h("div.title", highlight(noteTitle(n), q)), h("div.sub", n.locked ? "Locked" : highlight(snippet(stripMarkdown(n.body), q, 160), q))),
        n.archived ? h("span.badge", "Archived") : null)))) : null,
      tasks.length ? h("section", h("h2.group-title", "Tasks ", h("span.small.muted", String(tasks.length))), h("div.task-list", tasks.map((t) => taskRow(t, { draggable: false })))) : null,
      events.length ? h("section", h("h2.group-title", "Events ", h("span.small.muted", String(events.length))), h("div.list", events.map((e) => h("button.item", { type: "button", onclick: () => editEvent(e) },
        h("div.meta", h("div.title", highlight(e.title, q)), h("div.sub", fmtDate(e.start) + (e.startTime && !e.allDay ? " " + fmtTime(e.startTime) : "") + (e.location ? " · " + e.location : ""))))))) : null,
      !notes.length && !tasks.length && !events.length ? emptyState("search", "No results", `Nothing matches “${q}”.`) : null,
      locked ? h("p.small.muted", `${plural(locked, "locked note")} not searched.`) : null);
  };
  input.addEventListener("input", debounce(run, 120));
  run();
  setTimeout(() => input.focus(), 50);
  return h("div.page.search-page", h("div.page-head", h("h1", "Search")), h("div.search", h("span", { html: ico("search"), style: "display:contents" }), input), out);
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
function notify(title, body, tag, onClick) {
  toast(`🔔 ${title}${body ? " — " + body : ""}`, { ms: 10000, action: "Open", onAction: onClick });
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
  const today = todayYmd(), tomorrow = addDays(today, 1);
  for (const x of instances(addDays(today, -1), tomorrow)) {
    const e = x.ev;
    if (e.remind == null) continue;
    const when = at(x.date, e.allDay ? "09:00" : e.startTime || "09:00").getTime() - (e.remind || 0) * 60000;
    const key = x.date + (e.startTime || "");
    if (when <= now && when > now - 36 * 3600000 && !(e.reminded || []).includes(key)) out.push({ e, key, when, date: x.date });
  }
  return out;
}
let started = false;
export function startReminders() {
  if (started) return;
  started = true;
  const check = async (first) => {
    const now = Date.now();
    const { saveTask, saveEvent } = await import("./store.js");
    const tasks = dueTasks(now), events = dueEvents(now);
    const missed = first ? [...tasks.filter((x) => x.when < now - 120000), ...events.filter((x) => x.when < now - 120000)] : [];
    if (first && missed.length > 1) {
      notify(`${plural(missed.length, "missed reminder")}`, missed.slice(0, 3).map((x) => (x.t || x.e).title).join(", "), "missed", () => go("#/tasks/today"));
    }
    for (const x of tasks) {
      if (!(first && missed.length > 1)) notify(x.t.title, (x.t.time ? fmtTime(x.t.time) + " · " : "") + relDay(x.t.due) + (first && x.when < now - 120000 ? " (missed)" : ""), x.t.id, () => openTask(x.t));
      x.t.reminded = x.t.due + (x.t.time || "");
      await saveTask(x.t, true);
    }
    for (const x of events) {
      if (!(first && missed.length > 1)) notify(x.e.title, (x.e.allDay ? "All day" : fmtTime(x.e.startTime)) + " · " + relDay(x.date) + (x.e.location ? " · " + x.e.location : ""), x.e.id + x.key, () => go(`#/calendar/day?d=${x.date}`));
      x.e.reminded = [...(x.e.reminded || []).slice(-20), x.key];
      await saveEvent(x.e);
    }
    // Badge: open tasks due today or overdue.
    const today = todayYmd();
    setBadge(liveTasks().filter((t) => !t.done && t.due && t.due <= today).length);
  };
  check(true);
  setInterval(() => check(false), 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(false); });
}
