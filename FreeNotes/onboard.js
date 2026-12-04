// First run: a small "Welcome" notebook of sample notes the user can delete in
// one go, and the core onboarding() tour. Everything is created on this device.
import { h, toast, confirmDialog, onboarding, device } from "../core/core.js";
import { state, prefs, newNote, saveNote, saveMeta, liveNotes, trashNote, restoreNote, batch } from "./store.js";
import { sampleNotebookData, SAMPLE_FOLDER } from "./samples.js";
export { SAMPLE_FOLDER };

export const sampleNotes = () => liveNotes().filter((n) => n.sample);

// Create the sample notebook (skips notes that are already there).
export async function sampleNotebook({ open = false } = {}) {
  const have = new Set(sampleNotes().map((n) => n.sampleKey));
  let first = null;
  await batch(async () => {
    if (!state.folders.includes(SAMPLE_FOLDER)) { state.folders.push(SAMPLE_FOLDER); await saveMeta("folders"); }
    const now = Date.now();
    for (const [i, x] of sampleNotebookData().entries()) {
      if (have.has(x.key)) continue;
      // newest first in the list: Welcome on top
      const n = newNote({ title: x.title, body: x.body, folder: SAMPLE_FOLDER, pinned: !!x.pinned, sample: true, sampleKey: x.key, created: now - i * 1000, updated: now - i * 1000 });
      await saveNote(n, { touch: false });
      if (x.key === "welcome") first = n;
    }
  });
  if (open && first) location.hash = "#/note/" + first.id;
  return first;
}

export async function removeSampleNotes() {
  const list = sampleNotes();
  if (!list.length) { toast("There are no sample notes."); return; }
  if (!(await confirmDialog("Remove the sample notes?", `${list.length} sample note${list.length === 1 ? "" : "s"} in “${SAMPLE_FOLDER}” move to the Trash (you can restore them for 30 days). Your own notes stay.`, "Remove", true))) return;
  for (const n of list) await trashNote(n);
  if (!liveNotes().some((n) => n.folder === SAMPLE_FOLDER)) { state.folders = state.folders.filter((f) => f !== SAMPLE_FOLDER); await saveMeta("folders"); }
  toast("Sample notes moved to the Trash.", { action: "Undo", onAction: async () => { for (const n of list) await restoreNote(n); if (!state.folders.includes(SAMPLE_FOLDER)) { state.folders.push(SAMPLE_FOLDER); await saveMeta("folders"); } } });
  if (location.hash.startsWith("#/note/")) location.hash = "#/notes";
}

// The first-run tour (core onboarding: shown once, Esc skips, arrows move).
export function onboardNotes(force = false) {
  const phone = device.form === "phone" || matchMedia("(max-width: 760px)").matches;
  return onboarding("notes", [
    { title: "Welcome to FreeNotes", text: "Notes, tasks, a calendar and a journal that stay on this device. No account, nothing uploaded. Here's a 20-second tour." },
    { target: phone ? ".fab" : ".new-note", title: phone ? "Quick capture" : "New note", text: phone ? "Tap + to add a note, task or event — whatever screen you're on." : "Start a note here, or press N anywhere. T starts one from a template." },
    { target: "#notes-search", title: "Search", text: "Search titles, text and #tags. Try operators like tag:work is:pinned before:2026-01-01." },
    { target: 'a[href="#/tasks/today"]', title: "Today", text: "Tasks in plain words: “call mom tomorrow 5pm !high”. Plan your day, see streaks and reminders." },
    { target: 'a[href="#/calendar"]', title: "Calendar", text: "Events, repeating events and imported .ics calendars. Drag tasks onto days." },
    { title: "Find anything", text: "Press Ctrl+K (or ⌘K) for every action, ? for keyboard shortcuts. The sample notes in “Welcome” show the rest — remove them any time." },
  ], { force });
}

// First run: sample notebook + tour (once).
export async function firstRun() {
  prefs.set("welcomed", true);
  const n = await sampleNotebook();
  setTimeout(() => onboardNotes(), 600);
  return n;
}

export const emptyTips = () => h("ul.empty-tips.small",
  h("li", "Press ", h("kbd", "N"), " for a new note, ", h("kbd", "T"), " for a template."),
  h("li", "Link notes with ", h("code", "[[Title]]"), " and group them with ", h("code", "#tags"), "."),
  h("li", "Drop .md, .txt, Google Keep or .zip files here to import them."));
