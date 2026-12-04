// FreeNotes: notes, to-dos, checklists and a calendar that stay on your
// device. Entry point: shell, routes, commands, shortcuts, settings, device
// adaptations (phone FAB, TV read mode, watch checklist) and OS integrations
// (share target, file handlers via launchQueue, app badge).
//
// Everything is stored on this device only (IndexedDB "freenotes" +
// "freenotes-files", localStorage "freenotes.*"). Nothing is uploaded.
import { h, shell, makeRouter, boot, shortcut, extraSettings, registerCommand, toast, confirmDialog, device, gamepadMap, storageInfo, fmt, persistStorage } from "../core/core.js";
import { state, prefs, load, on, newNote, saveNote, wipeAll, liveTasks, newTask } from "./store.js";
import { notesPage, notesView, notesMounted } from "./notes.js";
import { tasksPage, openTask, VIEWS } from "./tasks.js";
import { calendarPage, editEvent } from "./calendar.js";
import { journalPage, graphPage, searchPage, watchPage, openDaily, startReminders, askNotifications } from "./views.js";
import { currentEditor, openWiki } from "./editor.js";
import { importDialog, exportDialog, importFiles, exportICS } from "./io.js";
import { lockAll } from "./lock.js";
import { allTemplates, fill } from "./templates.js";
import { ico, go, emptyState, btn } from "./ui.js";
import { newEvent } from "./store.js";
import { todayYmd } from "./dates.js";

const { main, dock } = shell({
  app: "notes",
  nav: [
    { href: "#/notes", label: "Notes", icon: "note", tab: true },
    { href: "#/tasks/today", label: "Today", icon: "check", tab: true },
    { href: "#/calendar", label: "Calendar", icon: "history", tab: true, short: "Calendar" },
    { href: "#/journal", label: "Journal", icon: "book", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    "-",
    { label: "Tasks" },
    { href: "#/tasks/upcoming", label: "Upcoming", icon: "timer" },
    { href: "#/tasks/all", label: "All tasks", icon: "playlist" },
    { href: "#/tasks/board", label: "Board", icon: "grid" },
    { href: "#/tasks/stats", label: "Stats & streaks", icon: "equalizer" },
    "-",
    { href: "#/graph", label: "Graph", icon: "share" },
    { href: "#/notes?view=archive", label: "Archive", icon: "folder" },
    { href: "#/notes?view=trash", label: "Trash", icon: "delete" },
  ],
});
boot("notes");
// Our own icons in the shell nav where core has no good match.
for (const [href, name] of [["#/calendar", "calendar"], ["#/tasks/today", "today"], ["#/tasks/upcoming", "upcoming"], ["#/tasks/all", "inbox"], ["#/tasks/board", "board"], ["#/tasks/stats", "stats"], ["#/graph", "graph"], ["#/notes?view=archive", "archive"]]) {
  document.querySelectorAll(`a[href="${href}"] > span:first-child`).forEach((s) => { s.innerHTML = ico(name); });
}

/* ------------------------------------------------------------------ FAB */
const fab = h("button.fab", { type: "button", "aria-label": "Quick capture", title: "Quick capture", html: ico("add"), onclick: () => quickCapture() });
document.body.append(fab);
function quickCapture() {
  const r = route();
  if (r.startsWith("/tasks")) { const qa = document.getElementById("quick-add"); if (qa) { qa.focus(); return; } openTask(newTask({ due: todayYmd() }), { isNew: true }); return; }
  if (r.startsWith("/calendar")) { editEvent(newEvent({ start: new URLSearchParams(location.hash.split("?")[1] || "").get("d") || todayYmd() })); return; }
  if (r.startsWith("/journal")) { openDaily(); return; }
  newNoteNow();
}
const route = () => (location.hash.slice(1) || "/").split("?")[0];

async function newNoteNow(fields = {}) {
  if (!route().startsWith("/note")) go("#/notes");
  await new Promise((r) => setTimeout(r, 0));
  const v = notesView();
  if (v && notesMounted()) return v.createNote(fields);
  const n = newNote(fields);
  await saveNote(n);
  go("#/note/" + n.id);
}
async function fromTemplate() {
  if (!notesMounted()) { go("#/notes"); await new Promise((r) => setTimeout(r, 50)); }
  notesView()?.createFromTemplate();
}

/* ---------------------------------------------------------------- routes */
const notFound = () => h("div.page", emptyState("info", "Page not found", "That link doesn't lead anywhere in FreeNotes.", h("a.btn.primary", { href: "#/notes" }, "Go to notes")));
const router = makeRouter(main, { notFound });
const watch = () => device.form === "watch";
router
  .add("/", () => { if (watch()) return watchPage(); go(prefs.get("home", "#/notes")); })
  .add("/notes", (p, q) => notesPage({}, q))
  .add("/note/:id", (p, q) => notesPage(p, q))
  .add("/wiki/:title", (p) => { openWiki(p.title); })
  .add("/tasks", () => tasksPage({}))
  .add("/tasks/list/:name", (p) => tasksPage({ view: "list", name: p.name }))
  .add("/tasks/tag/:name", (p) => tasksPage({ view: "tag", name: p.name }))
  .add("/tasks/:view", (p) => tasksPage(p))
  .add("/calendar", (p, q) => calendarPage({}, q))
  .add("/calendar/:mode", (p, q) => calendarPage(p, q))
  .add("/journal", (p, q) => journalPage({}, q))
  .add("/journal/:date", (p) => journalPage(p, {}))
  .add("/graph", () => graphPage())
  .add("/search", (p, q) => searchPage(p, q))
  .add("/watch", () => watchPage());
router.onChange((path) => {
  const top = path.split("/")[1] || "home";
  document.documentElement.dataset.route = top;
  if (top !== "note" && top !== "notes" && currentEditor()) currentEditor().destroy();
  if (top === "notes" || top === "note" || top === "tasks" || top === "calendar" || top === "journal") prefs.set("home", "#/" + (top === "note" ? "notes" : path.slice(1).split("?")[0]));
  // Notes tab stays highlighted while a note is open.
  document.querySelectorAll('a[data-route="/notes"]').forEach((a) => a.classList.toggle("on", top === "note" || top === "notes"));
  document.querySelectorAll('a[data-route="/calendar"]').forEach((a) => a.classList.toggle("on", top === "calendar"));
});

/* --------------------------------------------------------------- startup */
main.append(h("div.loading-page", h("div.spinner")));
load().then(async () => {
  if (location.hash === "" || location.hash === "#" || location.hash === "#/") {
    if (watch()) router.render(); else go(prefs.get("home", "#/notes"));
  }
  router.render();
  await handleShared();
  startReminders();
  if (!prefs.get("welcomed", false) && state.notes.size === 0) welcome();
  if (device.standalone) persistStorage();
}).catch((e) => {
  console.error(e);
  main.replaceChildren(h("div.page", emptyState("warning", "Couldn't open your notes", "This browser blocked on-device storage (private mode?). " + e.message)));
});

async function welcome() {
  prefs.set("welcomed", true);
  const n = newNote({ title: "Welcome to FreeNotes", pinned: true, body:
`Everything you write here stays **on this device** — no account, no ads, no tracking. Works offline.

## Try it
- [ ] Check this box (click it in Read view, or Ctrl+Enter in Edit view)
- [ ] Press **N** for a new note, **T** for a template, **/** to search
- [ ] Link notes with [[Ideas]] — click it to create that note
- [ ] Add a task on the Today tab: \`call mom tomorrow 5pm !high #family\`
- [ ] Press **Ctrl+K** to find any action

## Markdown cheatsheet
| Type | To get |
|---|---|
| \`**bold**\` | **bold** |
| \`*italic*\` | *italic* |
| \`~~strike~~\` | ~~strike~~ |
| \`==highlight==\` | ==highlight== |
| \`- [ ] task\` | a checkbox |
| \`> quote\` | a quote |

> [!tip] Backups
> Settings → *Backup & move* saves every Free app's data in one file. Attachments (images, voice memos) stay on the device.

#welcome` });
  await saveNote(n);
  if (route() === "/notes") router.render();
}

/* ------------------------------------------------------ OS integrations */
// share_target: ?title=&text=&url= → a new note. ?new=note|task|event and ?today from shortcuts.
async function handleShared() {
  const sp = new URLSearchParams(location.search);
  const title = sp.get("title") || "", text = sp.get("text") || "", url = sp.get("url") || "";
  const action = sp.get("new");
  if (!title && !text && !url && !action) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (title || text || url) {
    const link = url || (text.match(/https?:\/\/\S+/) || [""])[0];
    let body = text.replace(link, "").trim();
    if (link) body += (body ? "\n\n" : "") + (title ? `[${title}](${link})` : link);
    const n = newNote({ title: title || (body ? "" : "Shared link"), body, manualTags: ["shared"] });
    await saveNote(n);
    go("#/note/" + n.id);
    toast("Saved what you shared as a new note.");
    return;
  }
  if (action === "note") newNoteNow();
  if (action === "task") { go("#/tasks/today"); setTimeout(() => document.getElementById("quick-add")?.focus(), 200); }
}
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const files = [];
    for (const fh of params.files) { try { files.push(await fh.getFile()); } catch {} }
    if (!files.length) return;
    if (!state.loaded) await new Promise((r) => on("loaded", r));
    const r = await importFiles(files);
    if (r.last) go("#/note/" + r.last.id); else if (files.some((f) => /\.ics$/i.test(f.name))) go("#/calendar");
  });
}

/* -------------------------------------------------------------- commands */
const cmd = (id, label, icon, run, extra = {}) => registerCommand({ id: "notes:" + id, label, icon, run, ...extra });
cmd("new-note", "New note", "add", () => newNoteNow(), { key: "N", keywords: ["create", "write"] });
cmd("new-task", "New task", "check", () => { go("#/tasks/today"); setTimeout(() => document.getElementById("quick-add")?.focus(), 150); }, { key: "Shift+N", keywords: ["todo", "add"] });
cmd("new-event", "New event", "calendar", () => editEvent(newEvent()), { keywords: ["calendar", "appointment"] });
cmd("template", "New note from template", "note", fromTemplate, { key: "T" });
for (const t of allTemplates().filter((x) => x.id !== "b:blank")) cmd("tpl:" + t.id, "New " + t.name.toLowerCase(), "note", async () => { const x = fill(t); newNoteNow({ title: x.title, body: x.body, cursor: x.cursor }); }, { keywords: ["template"] });
cmd("journal", "Today's journal entry", "book", () => openDaily(), { key: "J", keywords: ["daily note", "diary"] });
cmd("search", "Search everything", "search", () => go("#/search"), { key: "/" });
cmd("notes", "All notes", "note", () => go("#/notes"), { key: "G N" });
cmd("pinned", "Pinned notes", "note", () => go("#/notes?view=pinned"));
cmd("archive", "Archive", "folder", () => go("#/notes?view=archive"));
cmd("trash", "Trash", "delete", () => go("#/notes?view=trash"));
cmd("graph", "Graph view", "share", () => go("#/graph"), { keywords: ["links", "backlinks", "map"] });
for (const v of VIEWS) cmd("tasks:" + v.id, "Tasks: " + v.label, "check", () => go("#/tasks/" + v.id), { keywords: ["todo"] });
cmd("today", "Today", "check", () => go("#/tasks/today"), { key: "G T" });
for (const m of ["month", "week", "day", "agenda"]) cmd("cal:" + m, "Calendar: " + m[0].toUpperCase() + m.slice(1), "history", () => go("#/calendar/" + m), { keywords: ["calendar", "schedule"] });
cmd("calendar", "Calendar", "history", () => go("#/calendar"), { key: "G C" });
cmd("import", "Import notes (.md, .txt, Google Keep, .json, .ics)", "upload", importDialog, { keywords: ["keep", "markdown", "ical"] });
cmd("export", "Export notes, tasks and calendar", "download", exportDialog, { keywords: ["markdown", "json", "ics", "backup"] });
cmd("export-ics", "Export calendar as .ics", "download", () => exportICS(), { keywords: ["ical", "google calendar", "outlook"] });
cmd("lock-all", "Lock all unlocked notes", "settings", () => toast(lockAll() ? "All notes locked." : "No notes were unlocked."), { keywords: ["passcode", "secure"] });
cmd("notify", "Turn on reminder notifications", "info", askNotifications, { keywords: ["notifications", "alerts", "reminders"] });
cmd("focus", "Focus mode (current note)", "edit", () => currentEditor()?.toggleFocus?.(), { keywords: ["zen", "distraction free", "typewriter"] });
cmd("read", "Read view (current note)", "edit", () => currentEditor()?.setMode?.("read"));
cmd("edit", "Edit view (current note)", "edit", () => currentEditor()?.setMode?.("edit"));
cmd("split", "Split view: edit + preview (current note)", "edit", () => currentEditor()?.setMode?.("split"));

/* ------------------------------------------------------------- shortcuts */
const noDialog = () => !document.querySelector(".backdrop");
shortcut("n", "New note", () => newNoteNow());
shortcut("shift+n", "New task", () => { go("#/tasks/today"); setTimeout(() => document.getElementById("quick-add")?.focus(), 150); });
shortcut("t", "New note from template", fromTemplate);
shortcut("j", "Today's journal entry", () => openDaily(), { when: () => !route().startsWith("/tasks") });
shortcut("/", "Search", () => {
  if (route() === "/notes" || route().startsWith("/note/")) { notesView()?.focusSearch(); return; }
  go("#/search");
});
shortcut("e", "Edit the open note", () => currentEditor()?.focusBody?.(), { when: () => !!currentEditor() && !route().startsWith("/tasks") });
shortcut("f", "Focus mode", () => currentEditor()?.toggleFocus?.(), { when: () => !!currentEditor() });
shortcut("1", "Notes", () => go("#/notes"));
shortcut("2", "Today's tasks", () => go("#/tasks/today"));
shortcut("3", "Upcoming tasks", () => go("#/tasks/upcoming"));
shortcut("4", "Calendar", () => go("#/calendar"));
shortcut("5", "Journal", () => go("#/journal"));
shortcut("6", "Board", () => go("#/tasks/board"));
shortcut("g", "Graph", () => go("#/graph"));
shortcut("c", "New calendar event", () => editEvent(newEvent({ start: new URLSearchParams(location.hash.split("?")[1] || "").get("d") || todayYmd() })), { when: () => route().startsWith("/calendar") });
shortcut("arrowleft", "Calendar: previous", () => document.querySelector(".cal-page")?.calStep(-1), { when: () => route().startsWith("/calendar") && noDialog() });
shortcut("arrowright", "Calendar: next", () => document.querySelector(".cal-page")?.calStep(1), { when: () => route().startsWith("/calendar") && noDialog() });
for (const [k, m] of [["m", "month"], ["w", "week"], ["d", "day"], ["a", "agenda"]]) shortcut(k, "Calendar: " + m + " view", () => go("#/calendar/" + m), { when: () => route().startsWith("/calendar") });
shortcut("escape", "Back to the list", () => { if (route().startsWith("/note/") && !document.querySelector(".backdrop, .menu")) go("#/notes"); }, { when: () => route().startsWith("/note/") && !document.activeElement?.closest?.("textarea, input") });

/* ------------------------------------------------- TV remotes & gamepads */
gamepadMap[2] = () => quickCapture();              // X: quick capture
gamepadMap[3] = () => go("#/search");              // Y: search
gamepadMap[4] = () => document.querySelector(".cal-page")?.calStep(-1); // LB
gamepadMap[5] = () => document.querySelector(".cal-page")?.calStep(1);  // RB
gamepadMap[9] = () => go("#/tasks/today");         // Menu: today

/* -------------------------------------------------------------- settings */
extraSettings.notes = () => {
  const sel = (label, key, def, opts, conv = (v) => v) => {
    const s = h("select.input", { onchange: () => prefs.set(key, conv(s.value)) }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(prefs.get(key, def)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const usage = h("span.small.muted", "");
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Storage used on this device: ${fmt.bytes(s.used || s.usage || 0)} of ${fmt.bytes(s.quota)}${s.persisted ? " (protected from clean-up)" : ""}.`; });
  return h("div.stack.notes-settings",
    h("h3.settings-h", "FreeNotes"),
    h("div.row.wrap",
      sel("Notes open in", "mode", "edit", [["edit", "Edit view"], ["split", "Split view"], ["read", "Read view"]]),
      sel("Week starts on", "weekStart", 1, [[1, "Monday"], [0, "Sunday"], [6, "Saturday"]], Number),
      sel("Journal template", "journalTpl", "b:journal", allTemplates().map((t) => [t.id, t.name]))),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: askNotifications }, "Reminder notifications"),
      h("button.btn.ghost.sm", { type: "button", onclick: importDialog }, "Import"),
      h("button.btn.ghost.sm", { type: "button", onclick: exportDialog }, "Export"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => toast(lockAll() ? "All notes locked." : "No notes were unlocked.") }, "Lock all notes"),
      h("button.btn.danger.sm", { type: "button", onclick: async () => {
        if (await confirmDialog("Erase all FreeNotes data?", "Every note, task, event, attachment and version on this device will be deleted. Export first if you want a copy. This can't be undone.", "Erase everything", true)) { await wipeAll(); toast("FreeNotes data erased."); go("#/notes"); }
      } }, "Erase FreeNotes data")),
    usage,
    h("p.small.muted", "Your notes never leave this device unless you export, share or back them up yourself. Reminders work while FreeNotes is open; missed ones show the next time you open it."));
};

/* --------------------------------------------------------- device bits */
const applyForm = () => { document.documentElement.classList.toggle("fn-tv", device.form === "tv"); };
applyForm();
addEventListener("fc:device", applyForm);
