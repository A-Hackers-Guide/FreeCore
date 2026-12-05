// FreeNotes: notes, to-dos, checklists and a calendar that stay on your
// device. Entry point: shell, routes, commands, shortcuts, settings, device
// adaptations (phone FAB, TV read mode, watch checklist) and OS integrations
// (share target, file handlers via launchQueue, app badge).
//
// Everything is stored on this device only (IndexedDB "freenotes" +
// "freenotes-files", localStorage "freenotes.*"). Nothing is uploaded.
import { h, shell, makeRouter, boot, shortcut, extraSettings, registerCommand, toast, confirmDialog, promptDialog, device, gamepadMap, storageInfo, fmt, persistStorage, openPalette } from "../core/core.js";
import { state, prefs, load, on, newNote, saveNote, wipeAll, newTask } from "./store.js";
import { notesPage, notesView, notesMounted } from "./notes.js";
import { tasksPage, openTask, VIEWS, deleteListDialog } from "./tasks.js";
import { calendarPage, editEvent, openInvite, openDraft, publishNextEvent } from "./calendar.js";
import { readNoteImport, noteImportBody } from "../core/intents.js";
import { cleanIf } from "../core/clean.js";
import { ALL_APPS as ALL_FREE_APPS } from "../core/core.js";
import { searchPage, watchPage, openDaily, startReminders, askNotifications, carryOverNow, rolloverSettings } from "./views.js";
import { comfortDialog, applyComfort } from "./comfort.js";
import { runCodeAllowed, setRunCode } from "./runner.js";
import { remoteImageMode, setRemoteImageMode, dropLegacyRunCode } from "./trust.js";
// Round 2: "allow running code" used to be a backed-up setting a restore could switch on; it is device-only now.
dropLegacyRunCode();
import { currentEditor, openWiki } from "./editor.js";
import { importDialog, exportDialog, importFiles, exportICS, importFolder, printNotesDialog } from "./io.js";
import { lockAll } from "./lock.js";
import { allTemplates, fillAsync } from "./templates.js";
import { ico, go, emptyState } from "./ui.js";
import { newEvent } from "./store.js";
import { todayYmd, minutes, hhmm } from "./dates.js";
import { tagsPage, kanbanPage, bulkTag, duplicatesDialog } from "./organize.js";
import { focusPage, focusPicker, mountFocusDock, stopFocus } from "./pomodoro.js";
import { initAppLock, whenUnlocked, appLockOn, appLockSettings, lockNow } from "./applock.js";
import { loadSubs, manageSubscriptions, addSubscription } from "./subs.js";
import { availabilityDialog } from "./calendar.js";
import { parseQuickAdd } from "./nlp.js";
import { parseOpts } from "./tasks.js";
import { saveTask, saveEvent } from "./store.js";
import { clipDialog, clipUrl } from "./clip.js";
import { isUrl } from "./clipcore.js";
import { onboardNotes, sampleNotebook, firstRun, removeSampleNotes, sampleNotes } from "./onboard.js";
import { installFocusTrap } from "./a11y.js";
installFocusTrap();

/* ------------------------------------------------------- lazy modules */
// Screens and tools that most visits never open are fetched on first use
// (round 5: first load went from every module to the core set). The service
// worker still caches them all, so they open instantly offline too.
const mod = {
  journal: () => import("./journal.js"), projects: () => import("./projects.js"), reviewwiz: () => import("./reviewwiz.js"),
  books: () => import("./books.js"), collections: () => import("./collections.js"), canvas: () => import("./canvas.js"),
  habits: () => import("./habits.js"), review: () => import("./review.js"), sync: () => import("./sync.js"),
  cards: () => import("./flashcards.js"), memories: () => import("./memories.js"), vault: () => import("./vault.js"), graph: () => import("./graph.js"),
};
const lazy = (m, name) => (...a) => mod[m]().then((x) => x[name](...a), (e) => {
  console.error(e);
  toast("Couldn't load that part of FreeNotes. Check your connection and reload.", { id: "fn-lazy" });
  return h("div.page", emptyState("warning", "Couldn't load this screen", "Part of FreeNotes didn't download. Check your connection, then reload the page.", h("button.btn.primary", { type: "button", onclick: () => location.reload() }, "Reload")));
});
const journalPage = lazy("journal", "journalPage"), journalPrompt = lazy("journal", "journalPrompt"), addWeather = lazy("journal", "addWeather"), setPlace = lazy("journal", "setPlace"), addPhoto = lazy("journal", "addPhoto");
const projectsPage = lazy("projects", "projectsPage"), editProject = lazy("projects", "editProject");
const reviewWizard = lazy("reviewwiz", "reviewWizard"), importBookHighlights = lazy("books", "importBookHighlights");
const databasesPage = lazy("collections", "databasesPage"), databasePage = lazy("collections", "databasePage"), createDatabase = lazy("collections", "createDatabase"), importCSVDatabase = lazy("collections", "importCSVDatabase");
const canvasesPage = lazy("canvas", "canvasesPage"), canvasPage = lazy("canvas", "canvasPage"), newCanvas = lazy("canvas", "newCanvas"), importCanvasFile = lazy("canvas", "importCanvasFile");
const trackersPage = lazy("habits", "trackersPage"), editHabit = lazy("habits", "editHabit"), editGoal = lazy("habits", "editGoal"), habitCheckins = lazy("habits", "habitCheckins");
const reviewPage = lazy("review", "reviewPage");
const syncPage = lazy("sync", "syncPage"), encryptedExport = lazy("sync", "encryptedExport"), mergeFromFile = lazy("sync", "mergeFromFile");
const cardsPage = lazy("cards", "cardsPage"), onThisDay = lazy("memories", "onThisDay"), randomNote = lazy("memories", "randomNote");
const exportVault = lazy("vault", "exportVault"), graphPage = lazy("graph", "graphPage");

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
    { href: "#/tasks/plan", label: "Plan day", icon: "timer" },
    { href: "#/tasks/matrix", label: "Matrix", icon: "grid" },
    { href: "#/tasks/stats", label: "Stats & streaks", icon: "equalizer" },
    { href: "#/projects", label: "Projects", icon: "flag" },
    "-",
    { label: "Organise" },
    { href: "#/db", label: "Databases", icon: "grid" },
    { href: "#/canvas", label: "Canvases", icon: "grid" },
    { href: "#/kanban", label: "Notes board", icon: "grid" },
    { href: "#/tags", label: "Tags", icon: "bookmark" },
    { href: "#/graph", label: "Graph", icon: "share" },
    "-",
    { label: "Trackers" },
    { href: "#/habits", label: "Habits & mood", icon: "star" },
    { href: "#/focus", label: "Focus timer", icon: "timer" },
    { href: "#/review", label: "Weekly review", icon: "check" },
    { href: "#/cards", label: "Flashcards", icon: "book" },
    "-",
    { href: "#/sync", label: "Sync & move", icon: "backup" },
    { href: "#/notes?view=archive", label: "Archive", icon: "folder" },
    { href: "#/notes?view=trash", label: "Trash", icon: "delete" },
  ],
});
boot("notes");
// Our own icons in the shell nav where core has no good match.
for (const [href, name] of [["#/calendar", "calendar"], ["#/tasks/today", "today"], ["#/tasks/upcoming", "upcoming"], ["#/tasks/all", "inbox"], ["#/tasks/board", "board"], ["#/tasks/stats", "stats"], ["#/graph", "graph"], ["#/notes?view=archive", "archive"],
  ["#/db", "database"], ["#/canvas", "canvas"], ["#/kanban", "board"], ["#/tags", "tag"], ["#/habits", "fire"], ["#/focus", "timer"], ["#/review", "review"], ["#/sync", "sync"], ["#/tasks/plan", "week"], ["#/tasks/matrix", "matrix"], ["#/cards", "cards"], ["#/projects", "target"]]) {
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
// Watch: today's checklist plus one-tap habit check-ins.
async function watchHome() {
  const page = watchPage();
  const hs = await habitCheckins();
  if (hs.length) page.append(h("h2", "Habits"), h("div.watch-list", hs.map((x) => h("button.watch-item", { type: "button", class: x.done ? "done" : "", "aria-pressed": String(x.done),
    onclick: async (e) => { e.currentTarget.classList.toggle("done"); await x.toggle(); } }, h("span.t-check", { html: ico("check") }), h("span", (x.hb.icon ? x.hb.icon + " " : "") + x.hb.name)))));
  return page;
}
router
  .add("/", () => { if (watch()) return watchHome(); go(prefs.get("home", "#/notes")); })
  .add("/notes", (p, q) => notesPage({}, q))
  .add("/note/:id", (p, q) => notesPage(p, q))
  .add("/wiki/:title", (p) => { openWiki(p.title); })
  .add("/tasks", () => tasksPage({}))
  .add("/tasks/list/:name", (p) => tasksPage({ view: "list", name: p.name }))
  .add("/tasks/tag/:name", (p) => tasksPage({ view: "tag", name: p.name }))
  .add("/tasks/:view", (p) => tasksPage(p))
  // #/calendar?add=<invite> (a FreeMessenger event card): asks before saving anything.
  .add("/calendar", (p, q) => { if (q.add) openInvite(q.add); else if (q.new) openDraft(q.new); return calendarPage({}, q); })
  // #/import?d=<text> ("Save to FreeNotes" from another Free app, core/intents.js): asks before saving.
  .add("/import", (p, q) => { openImport(q.d); return notesPage({}, {}); })
  .add("/calendar/:mode", (p, q) => calendarPage(p, q))
  .add("/journal", (p, q) => journalPage({}, q))
  .add("/journal/:date", (p) => journalPage(p, {}))
  .add("/graph", () => graphPage())
  .add("/search", (p, q) => searchPage(p, q))
  .add("/watch", () => watchHome())
  .add("/db", () => databasesPage())
  .add("/db/:id", (p, q) => databasePage(p, q))
  .add("/canvas", () => canvasesPage())
  .add("/canvas/:id", (p) => canvasPage(p))
  .add("/tags", () => tagsPage())
  .add("/kanban", (p, q) => kanbanPage(q))
  .add("/habits", (p, q) => trackersPage(p, q))
  .add("/focus", (p, q) => focusPage(p, q))
  .add("/review", (p, q) => reviewPage(p, q))
  .add("/review/guided", () => reviewWizard())
  .add("/projects", (p, q) => projectsPage({}, q))
  .add("/projects/:id", (p, q) => projectsPage(p, q))
  .add("/sync", () => syncPage())
  .add("/cards", (p, q) => cardsPage(p, q));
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
initAppLock();
applyComfort();
mountFocusDock(dock);
load().then(async () => {
  await whenUnlocked();
  if (location.hash === "" || location.hash === "#" || location.hash === "#/") {
    if (watch()) router.render(); else go(prefs.get("home", "#/notes"));
  }
  router.render();
  await handleShared();
  publishNextEvent();
  on("events", debounceNext); on("remote", debounceNext);
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") publishNextEvent(); });
  startReminders();
  loadSubs();
  if (!prefs.get("welcomed", false) && state.notes.size === 0) welcome();
  if (device.standalone) persistStorage();
}).catch((e) => {
  console.error(e);
  main.replaceChildren(h("div.page", emptyState("warning", "Couldn't open your notes", "This browser blocked on-device storage (private mode?). " + e.message)));
});

// First run: the sample "Welcome" notebook (see onboard.js) and the tour.
async function welcome() {
  await firstRun();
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
    const n = newNote({ title: title || (body ? "" : "Shared link"), body, manualTags: ["shared"], mark: null }); // came from another app
    await saveNote(n);
    go("#/note/" + n.id);
    toast("Saved what you shared as a new note.");
    return;
  }
  if (action === "note") newNoteNow();
  if (action === "task") { go("#/tasks/today"); setTimeout(() => document.getElementById("quick-add")?.focus(), 200); }
}
// "Save to FreeNotes" from another Free app (a FreeBooks highlight, a song's
// lyrics...): the text is shown as text and only saved after "Save note".
// Imported text is quoted (noteImportBody) and can't pull in remote images.
let importShown = "";
async function openImport(code) {
  if (!code || code === importShown) return;
  importShown = code;
  await whenUnlocked(); // never over the app-lock screen
  const imp = readNoteImport(code);
  location.replace("#/notes");
  importShown = "";
  if (!imp) { toast("This link to save a note is damaged or incomplete."); return; }
  const from = (ALL_FREE_APPS.find((a) => a.id === imp.from) || {}).name || "another app";
  const body = h("div.stack.import-view",
    h("p.small.muted", `From ${from}. Nothing is saved unless you tap Save note.`),
    imp.title ? h("h3", cleanIf(imp.title)) : null,
    h("blockquote.import-text", { style: { whiteSpace: "pre-wrap", maxHeight: "40vh", overflow: "auto", margin: "0" } }, cleanIf(imp.text)),
    imp.source ? h("p.small.muted", "— " + cleanIf(imp.source)) : null);
  const ok = await confirmDialog("Save to FreeNotes?", body, "Save note");
  if (!ok) return;
  const n = newNote({ title: imp.title || (imp.kind === "quote" ? "Quote" + (imp.source ? " · " + imp.source : "") : "Saved text").slice(0, 120), body: noteImportBody(imp), manualTags: ["saved"], mark: null });
  await saveNote(n);
  go("#/note/" + n.id);
  toast("Saved as a new note.");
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

let nextTimer = 0;
function debounceNext() { clearTimeout(nextTimer); nextTimer = setTimeout(publishNextEvent, 800); }

/* -------------------------------------------------------------- commands */
const cmd = (id, label, icon, run, extra = {}) => registerCommand({ id: "notes:" + id, label, icon, run, ...extra });
cmd("new-note", "New note", "add", () => newNoteNow(), { key: "N", keywords: ["create", "write"] });
cmd("new-task", "New task", "check", () => { go("#/tasks/today"); setTimeout(() => document.getElementById("quick-add")?.focus(), 150); }, { key: "Shift+N", keywords: ["todo", "add"] });
cmd("new-event", "New event", "calendar", () => editEvent(newEvent()), { keywords: ["calendar", "appointment"] });
cmd("template", "New note from template", "note", fromTemplate, { key: "T" });
for (const t of allTemplates().filter((x) => x.id !== "b:blank")) cmd("tpl:" + t.id, "New " + t.name.toLowerCase(), "note", async () => { const x = await fillAsync(t); if (!x) return; newNoteNow({ title: x.title, body: x.body, cursor: x.cursor }); }, { keywords: ["template"] });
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
cmd("lock-all", "Lock all unlocked notes", "settings", async () => toast((await lockAll()) ? "All notes locked." : "No notes were unlocked."), { keywords: ["passcode", "secure"] });
cmd("notify", "Turn on reminder notifications", "info", askNotifications, { keywords: ["notifications", "alerts", "reminders"] });
cmd("focus", "Focus mode (current note)", "edit", () => currentEditor()?.toggleFocus?.(), { keywords: ["zen", "distraction free", "typewriter"] });
cmd("read", "Read view (current note)", "edit", () => currentEditor()?.setMode?.("read"));
cmd("edit", "Edit view (current note)", "edit", () => currentEditor()?.setMode?.("edit"));
cmd("split", "Split view: edit + preview (current note)", "edit", () => currentEditor()?.setMode?.("split"));
cmd("outline", "Outline view (current note)", "edit", () => currentEditor()?.setMode?.("outline"), { keywords: ["outliner", "bullets", "logseq", "workflowy"] });
cmd("find", "Find in note", "search", () => currentEditor()?.actions?.find?.(), { keywords: ["search"], when: () => !!currentEditor()?.actions });
cmd("replace", "Find & replace in note (regex)", "search", () => currentEditor()?.actions?.replace?.(), { keywords: ["regex", "substitute"], when: () => !!currentEditor()?.actions });
cmd("dictate", "Dictate into the note (voice)", "mic", () => currentEditor()?.actions?.dictate?.(), { keywords: ["voice", "speech", "microphone"], when: () => !!currentEditor()?.actions });
cmd("listen", "Listen to this note (read aloud)", "volume", () => currentEditor()?.study?.listen?.(), { keywords: ["read aloud", "speak", "tts", "voice", "audio"], when: () => !!currentEditor()?.study });
cmd("note-cards", "Flashcards from this note (Anki CSV)", "cards", () => currentEditor()?.study?.cards?.(), { keywords: ["study", "anki", "quiz", "flashcards"], when: () => !!currentEditor()?.study });
cmd("hide-answers", "Hide / show answers in this note (self-quiz)", "eye", () => currentEditor()?.study?.toggleHide?.(), { keywords: ["quiz", "study", "blur", "test myself"], when: () => !!currentEditor()?.study });
// New screens
cmd("databases", "Databases", "grid", () => go("#/db"), { keywords: ["notion", "table", "board", "gallery", "collection"] });
cmd("new-db", "New database", "add", () => createDatabase(), { keywords: ["notion", "table", "collection"] });
cmd("import-csv", "Import CSV as a database", "upload", importCSVDatabase, { keywords: ["spreadsheet", "excel"] });
cmd("canvases", "Canvases (whiteboards)", "grid", () => go("#/canvas"), { keywords: ["whiteboard", "mind map", "miro"] });
cmd("new-canvas", "New canvas", "add", () => newCanvas(), { keywords: ["whiteboard", "mind map"] });
cmd("tags", "Manage tags", "bookmark", () => go("#/tags"), { keywords: ["rename tag", "merge tags"] });
cmd("bulk-tag", "Tag many notes at once", "bookmark", () => bulkTag(), { keywords: ["bulk", "batch"] });
cmd("duplicates", "Find duplicate notes", "search", duplicatesDialog, { keywords: ["similar", "dedupe"] });
cmd("kanban", "Notes board (Kanban by tag or folder)", "grid", () => go("#/kanban"), { keywords: ["kanban", "board"] });
cmd("habits", "Habits", "star", () => go("#/habits?tab=habits"), { keywords: ["tracker", "streak", "heatmap"] });
cmd("new-habit", "New habit", "add", () => { go("#/habits?tab=habits"); editHabit(); }, { keywords: ["tracker"] });
cmd("mood", "Mood journal", "star", () => go("#/habits?tab=mood"), { keywords: ["feelings", "diary"] });
cmd("goals", "Goals & milestones", "star", () => go("#/habits?tab=goals"), { keywords: ["objectives", "okr"] });
cmd("new-goal", "New goal", "add", () => { go("#/habits?tab=goals"); editGoal(); });
cmd("focus-start", "Start a focus timer (Pomodoro)", "timer", focusPicker, { keywords: ["pomodoro", "timer", "work"] });
cmd("focus-stop", "Stop the focus timer", "stop", () => stopFocus(true), { keywords: ["pomodoro"], when: () => !!prefs.get("focusTimer", null) });
cmd("focus-report", "Focus report (time per task)", "timer", () => go("#/focus"), { keywords: ["pomodoro", "time tracking"] });
cmd("review", "Weekly review", "check", () => go("#/review"), { keywords: ["gtd", "reflect", "retro"] });
cmd("free-time", "Find free time (availability)", "timer", () => availabilityDialog(), { keywords: ["availability", "slots", "schedule meeting"] });
cmd("subs", "Calendar subscriptions (.ics URL)", "history", manageSubscriptions, { keywords: ["webcal", "holidays", "subscribe"] });
cmd("subscribe", "Subscribe to a calendar by URL", "add", addSubscription, { keywords: ["webcal", "ics"] });
cmd("sync", "Sync & move between devices", "backup", () => go("#/sync"), { keywords: ["p2p", "webrtc", "transfer", "merge"] });
cmd("enc-export", "Encrypted export", "download", encryptedExport, { keywords: ["password", "backup", "secure"] });
cmd("merge", "Merge from another device's export", "upload", mergeFromFile, { keywords: ["sync", "import"] });
cmd("app-lock", "App lock (passcode / fingerprint)", "settings", appLockSettings, { keywords: ["security", "pin", "biometric", "webauthn"] });
// Round 7
cmd("security", "Security check-up", "shield", () => import("./security.js").then((m) => m.securityCheckup()), { keywords: ["privacy", "encryption", "locked notes", "passcode", "audit"] });
cmd("lock-everything", "Lock everything now (notes + app lock)", "shield", () => import("./security.js").then((m) => m.lockEverything()).then((n) => toast(n ? "Everything locked." : "Locked.")), { keywords: ["panic", "hide", "privacy", "secure"] });
cmd("daily-words", "Set a daily writing goal", "edit", async () => {
  const v = await promptDialog("Daily writing goal", { label: "Words a day across all notes (0 = off)", value: String(prefs.get("dailyWords", 0) || 500), type: "number", okLabel: "Set goal" });
  if (v == null) return;
  const n = Math.max(0, Math.min(100000, Math.round(+v || 0)));
  prefs.set("dailyWords", n);
  toast(n ? `Daily goal: ${n} words. Progress shows under each note.` : "Daily writing goal off.");
}, { keywords: ["word count", "writing", "target", "streak"] });
cmd("lock-now", "Lock FreeNotes now", "settings", () => lockNow(), { when: appLockOn, keywords: ["app lock"] });
cmd("plan-day", "Plan your day (time-block tasks)", "timer", () => go("#/tasks/plan"), { key: "Shift+P", keywords: ["time blocking", "schedule", "timebox", "day planner", "agenda"] });
cmd("matrix", "Eisenhower matrix (urgent / important)", "grid", () => go("#/tasks/matrix"), { key: "Shift+M", keywords: ["priority", "quadrant", "prioritise"] });
cmd("cards", "Flashcards", "book", () => go("#/cards"), { keywords: ["anki", "spaced repetition", "study", "quiz", "learn"] });
cmd("cards-study", "Study due flashcards", "play", () => go("#/cards"), { key: "Shift+S", keywords: ["anki", "review", "spaced repetition"] });
cmd("clip", "Clip a web page (save a link as a note)", "link", () => clipDialog(), { key: "Shift+W", keywords: ["web clipper", "bookmark", "url", "read later", "save page"] });
cmd("on-this-day", "On this day (memories)", "history", onThisDay, { key: "Shift+O", keywords: ["memories", "anniversary", "throwback", "journal"] });
cmd("random", "Open a random note", "shuffle", randomNote, { keywords: ["serendipity", "surprise", "rediscover"] });
// Round 4
cmd("projects", "Projects", "flag", () => go("#/projects"), { keywords: ["gantt", "milestones", "project management", "timeline"] });
cmd("new-project", "New project", "add", async () => { const p = await editProject(); if (p) go("#/projects/" + p.id); }, { keywords: ["gantt", "milestones"] });
cmd("projects-timeline", "Projects timeline (Gantt)", "flag", () => go("#/projects?view=timeline"), { keywords: ["gantt", "roadmap", "schedule"] });
cmd("okr", "Goals & key results (OKRs)", "star", () => go("#/habits?tab=goals"), { keywords: ["okr", "key results", "objectives"] });
cmd("review-guided", "Guided weekly review (step by step)", "check", () => go("#/review/guided"), { keywords: ["gtd", "inbox zero", "wizard", "plan next week"] });
cmd("journal-year", "Journal: year in review", "book", () => go("#/journal?view=year"), { keywords: ["day one", "stats", "recap", "wrapped"] });
cmd("journal-map", "Journal: map of entries", "map", () => go("#/journal?view=map"), { keywords: ["places", "location", "day one"] });
cmd("journal-prompts", "Journal prompts", "book", () => go("#/journal?view=prompts"), { keywords: ["writing prompt", "ideas", "inspiration"] });
cmd("journal-prompt", "Random journal prompt", "shuffle", journalPrompt, { keywords: ["writing prompt", "inspiration"] });
cmd("journal-weather", "Add today's weather to the journal", "cloud", () => addWeather(), { keywords: ["day one", "temperature"] });
cmd("journal-place", "Add a place to today's journal entry", "map", () => setPlace(), { keywords: ["location", "where", "day one"] });
cmd("journal-photo", "Add a photo to today's journal entry", "photo", () => addPhoto(), { keywords: ["picture", "image", "day one"] });
cmd("books", "Import highlights from FreeBooks", "book", importBookHighlights, { keywords: ["kindle", "reading", "highlights", "book notes", "readwise"] });
cmd("comfort", "Reading & writing comfort (dyslexia-friendly)", "accessibility", comfortDialog, { keywords: ["dyslexia", "font", "spacing", "line height", "accessibility", "ruler", "tint"] });
cmd("import-canvas", "Import a .canvas file (Obsidian / JSON Canvas)", "upload", () => importCanvasFile(), { keywords: ["obsidian", "json canvas", "whiteboard"] });
cmd("run-code", "Allow running JavaScript code blocks", "play", () => setRunCode(true), { when: () => !runCodeAllowed(), keywords: ["sandbox", "javascript", "execute"] });
cmd("run-code-off", "Stop allowing code blocks to run", "stop", () => setRunCode(false), { when: runCodeAllowed, keywords: ["sandbox", "javascript"] });
cmd("export-zip", "Export Markdown + attachments (.zip)", "download", () => exportVault(), { keywords: ["obsidian", "vault", "markdown", "zip", "backup"] });
// Round 5: onboarding
cmd("tour", "Take the FreeNotes tour", "info", () => { go("#/notes"); setTimeout(() => onboardNotes(true), 300); }, { keywords: ["help", "onboarding", "getting started", "intro"] });
cmd("sample-notes", "Add the sample notes (Welcome notebook)", "note", () => sampleNotebook({ open: true }), { keywords: ["welcome", "example", "demo", "getting started"], when: () => !sampleNotes().length });
cmd("remove-samples", "Remove the sample notes", "delete", removeSampleNotes, { keywords: ["welcome", "example", "demo", "clean up"], when: () => sampleNotes().length > 0 });
// Round 6
const hasEditor = () => !!currentEditor()?.actions;
cmd("import-folder", "Import a folder of Markdown files", "upload", () => importFolder().then((r) => { if (r && r.last) go("#/note/" + r.last.id); }), { keywords: ["folder", "directory", "markdown", "vault", "md", "migrate"] });
cmd("print-many", "Print or save several notes as PDF", "file", printNotesDialog, { keywords: ["pdf", "print", "folder", "tag", "book", "booklet"] });
cmd("export-history", "Export everything with version history (.json)", "download", async () => { const { exportAll } = await import("./store.js"); const { downloadBlob } = await import("../core/core.js"); downloadBlob(new Blob([JSON.stringify(await exportAll({ versions: true }), null, 1)], { type: "application/json" }), `freenotes-${todayYmd()}-with-history.json`); }, { keywords: ["versions", "history", "backup", "json"] });
cmd("table", "Table editor (current note)", "grid", () => currentEditor()?.actions?.table?.(), { keywords: ["table", "grid", "spreadsheet", "columns", "rows"], when: hasEditor });
cmd("toc", "Insert table of contents (current note)", "playlist", () => currentEditor()?.actions?.toc?.(), { keywords: ["toc", "contents", "headings", "index"], when: hasEditor });
cmd("footnote", "Insert footnote (current note)", "edit", () => currentEditor()?.actions?.footnote?.(), { keywords: ["footnote", "citation", "reference"], when: hasEditor });
cmd("carry-over", "Carry unfinished to-dos to today's journal", "book", carryOverNow, { keywords: ["rollover", "daily note", "journal", "unfinished", "tasks", "migrate"] });
cmd("rollover-off", "Stop carrying unfinished to-dos to new journal entries", "book", rolloverSettings, { keywords: ["rollover", "daily note"], when: () => prefs.get("rollover", true) });
cmd("rollover-on", "Carry unfinished to-dos to each new journal entry", "book", rolloverSettings, { keywords: ["rollover", "daily note"], when: () => !prefs.get("rollover", true) });
cmd("delete-list", "Delete this task list…", "delete", () => { const m = /^\/tasks\/list\/(.+)$/.exec(route()); if (m) deleteListDialog(decodeURIComponent(m[1])); }, { keywords: ["remove list", "tasks"], when: () => /^\/tasks\/list\/(?!Inbox$)/.test(route()) });
// Commands that take what you type in the palette
registerCommand({ id: "notes:quick-note", input: true, icon: "add", label: (q) => `Quick note: “${q}”`, run: async (q) => { q = q.trim(); if (!q) return; const [first, ...rest] = q.split(/\s*\/\/\s*/); const n = newNote({ title: first.slice(0, 120), body: rest.join("\n") }); await saveNote(n); toast("Note saved.", { action: "Open", onAction: () => go("#/note/" + n.id) }); } });
registerCommand({ id: "notes:quick-task", input: true, icon: "check", label: (q) => `Add task: “${q}”`, run: async (q) => {
  const p = parseQuickAdd(q, new Date(), parseOpts());
  if (!p.title) return;
  const t = newTask({ title: p.title, due: p.due, time: p.time, priority: p.priority, tags: p.tags, list: p.list || "Inbox", recur: p.recur, remind: p.remind ?? (p.time ? 0 : null), est: p.est || null, order: Date.now() });
  await saveTask(t);
  toast(`Task added${p.due ? " · " + p.due : ""}${p.time ? " " + p.time : ""}.`);
} });
registerCommand({ id: "notes:quick-event", input: true, icon: "calendar", label: (q) => `Add event: “${q}”`, run: async (q) => {
  const p = parseQuickAdd(q, new Date(), parseOpts());
  if (!p.title) return;
  const d = p.due || todayYmd();
  const e = newEvent({ title: p.title, start: d, end: d, allDay: !p.time, startTime: p.time || null, endTime: p.time ? hhmm(Math.min(minutes(p.time) + 60, 1439)) : null, recur: p.recur, category: p.tags[0] ? p.tags[0][0].toUpperCase() + p.tags[0].slice(1) : "" });
  await saveEvent(e);
  toast(`Event added: ${e.title} · ${d}${p.time ? " " + p.time : ""}.`, { action: "Edit", onAction: () => editEvent(e) });
} });
registerCommand({ id: "notes:clip-url", input: true, icon: "link", label: (q) => isUrl(q.trim()) ? `Clip web page: ${q.trim()}` : `Clip a web page (type or paste a link)`, run: (q) => (isUrl(q.trim()) ? clipUrl(q.trim()) : clipDialog()) });
registerCommand({ id: "notes:search-for", input: true, icon: "search", label: (q) => `Search notes for “${q}”`, run: (q) => go("#/search?q=" + encodeURIComponent(q.trim())) });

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
shortcut("7", "Habits & mood", () => go("#/habits"));
shortcut("8", "Databases", () => go("#/db"));
shortcut("9", "Canvases", () => go("#/canvas"));
shortcut("shift+f", "Start a focus timer", focusPicker);
shortcut("shift+r", "Weekly review", () => go("#/review"));
shortcut("shift+p", "Plan your day", () => go("#/tasks/plan"));
shortcut("shift+m", "Eisenhower matrix", () => go("#/tasks/matrix"));
shortcut("shift+s", "Study flashcards", () => go("#/cards"));
shortcut("shift+w", "Clip a web page", () => clipDialog());
shortcut("shift+o", "On this day", onThisDay);
shortcut("shift+j", "Projects", () => go("#/projects"));
shortcut("ctrl+shift+l", "Lock FreeNotes (app lock)", () => lockNow(), { when: appLockOn });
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
gamepadMap[8] = () => go("#/habits");              // View/Back-select: trackers
gamepadMap[6] = () => go("#/tasks/plan");          // LT: plan the day
gamepadMap[7] = () => go("#/cards");               // RT: flashcards
gamepadMap[10] = () => openPalette();              // L3: command palette
gamepadMap[11] = () => { const ed = currentEditor(); if (ed && ed.setMode) ed.setMode(ed.getMode && ed.getMode() === "read" ? "edit" : "read"); }; // R3: read / edit
gamepadMap[16] = () => go(prefs.get("home", "#/notes")); // Home

/* -------------------------------------------------------------- settings */
extraSettings.notes = () => {
  const sel = (label, key, def, opts, conv = (v) => v) => {
    const s = h("select.input", { onchange: () => prefs.set(key, conv(s.value)) }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(prefs.get(key, def)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const deviceSel = (label, value, opts, onPick) => {
    const s = h("select.input", { onchange: () => onPick(s.value, s) }, opts.map(([v, l]) => h("option", { value: v, selected: v === value }, l)));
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
      sel("Spellcheck while writing", "spellcheck", true, [[true, "On"], [false, "Off"]], (v) => v === "true"),
      sel("Voice dictation", "cloudDictation", prefs.get("cloudDictation", "") === true ? "yes" : "", [["", "Ask first"], ["no", "On-device only (never online)"], ["yes", "Allow online recognition"]]),
      sel("Schedule on Today", "todayAgenda", true, [[true, "Show"], [false, "Hide"]], (v) => v === "true"),
      sel("Journal to-dos", "rollover", true, [[true, "Carry unfinished ones to the next entry"], [false, "Leave them where they are"]], (v) => v === "true"),
      sel("Daily writing goal", "dailyWords", 0, [[0, "Off"], [250, "250 words"], [500, "500 words"], [1000, "1,000 words"], [1667, "1,667 words (a novel in a month)"]], (v) => +v),
      sel("Unlocked notes lock again", "relockMins", 15, [[5, "After 5 minutes away"], [15, "After 15 minutes away"], [60, "After an hour away"], [0, "Only when I lock them"]], (v) => +v),
      // Round 2: these two are kept on this device only (backups can't change them); turning code on asks first.
      deviceSel("Run JavaScript code blocks", runCodeAllowed() ? "on" : "off", [["off", "Off"], ["on", "On (sandboxed, no network)"]], async (v, s) => { const ok = await setRunCode(v === "on"); s.value = ok ? "on" : "off"; }),
      deviceSel("Load web images in notes", remoteImageMode(), [["mine", "In notes written on this device"], ["always", "In every note"], ["never", "Only when I click"]], (v) => setRemoteImageMode(v)),
      sel("Transcribe voice memos", "voiceTranscribe", true, [[true, "When speech recognition is available"], [false, "Never"]], (v) => v === "true")),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: appLockSettings }, appLockOn() ? "App lock settings" : "Turn on app lock"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => import("./security.js").then((m) => m.securityCheckup()) }, "Security check-up"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => go("#/sync") }, "Sync & move"),
      h("button.btn.ghost.sm", { type: "button", onclick: encryptedExport }, "Encrypted export"),
      h("button.btn.ghost.sm", { type: "button", onclick: manageSubscriptions }, "Calendar subscriptions")),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: comfortDialog }, "Reading comfort"),
      h("button.btn.ghost.sm", { type: "button", onclick: importBookHighlights }, "FreeBooks highlights"),
      h("button.btn.ghost.sm", { type: "button", onclick: askNotifications }, "Reminder notifications"),
      h("button.btn.ghost.sm", { type: "button", onclick: importDialog }, "Import"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => importFolder() }, "Import a folder"),
      h("button.btn.ghost.sm", { type: "button", onclick: printNotesDialog }, "Print / PDF"),
      h("button.btn.ghost.sm", { type: "button", onclick: exportDialog }, "Export"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => exportVault() }, "Markdown .zip"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => toast((await lockAll()) ? "All notes locked." : "No notes were unlocked.") }, "Lock all notes"),
      h("button.btn.danger.sm", { type: "button", onclick: async () => {
        if (await confirmDialog("Erase all FreeNotes data?", "Every note, task, event, attachment and version on this device will be deleted. Export first if you want a copy. This can't be undone.", "Erase everything", true)) { await wipeAll(); toast("FreeNotes data erased."); go("#/notes"); }
      } }, "Erase FreeNotes data")),
    usage,
    h("p.small.muted", "Your notes never leave this device unless you export, share or back them up yourself. Reminders work while FreeNotes is open; missed ones show the next time you open it."));
};

/* ------------------------- in-note links: contents, footnotes (round 6) */
// [TOC] entries and footnote links point at ids inside the rendered note; the
// hash router would treat "#h-…" as a route, so scroll to the target instead.
addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[data-toc], a[data-fn], a[data-fnback]");
  if (!a) return;
  e.preventDefault();
  const id = a.dataset.toc || a.dataset.fn || a.dataset.fnback;
  const scope = a.closest(".md") || document;
  const el = scope.querySelector("#" + CSS.escape(id)) || document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  el.classList.add("blk-flash"); setTimeout(() => el.classList.remove("blk-flash"), 1600);
  if (a.dataset.fn) el.querySelector("a.fn-back")?.focus({ preventScroll: true });
}, true);

/* ------------------------------------------- paste a link → web clip */
addEventListener("paste", (e) => {
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.querySelector(".backdrop")) return;
  const text = (e.clipboardData && e.clipboardData.getData("text/plain") || "").trim();
  if (!isUrl(text)) return;
  e.preventDefault();
  clipUrl(text);
});

/* --------------------------------------------------------- device bits */
const applyForm = () => { document.documentElement.classList.toggle("fn-tv", device.form === "tv"); };
applyForm();
addEventListener("fc:device", applyForm);
