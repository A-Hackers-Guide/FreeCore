// FreeNotes service worker: the whole app works offline. Notes, tasks, events
// and attachments live in IndexedDB on this device and are never sent anywhere.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freenotes",
  version: 18,
  shell: ["./", "index.html", "style.css", "msgcard.js", "app.js", "store.js", "ui.js", "md.js", "nlp.js", "recur.js", "ics.js", "dates.js", "diff.js", "crypto.js",
    "lock.js", "editor.js", "notes.js", "tasks.js", "calendar.js", "views.js", "io.js", "media.js", "templates.js",
    "highlight.js", "diagram.js", "math.js", "outline.js", "dbcore.js", "search.js", "writing.js", "track.js", "merge.js",
    "slash.js", "outliner.js", "edtools.js", "organize.js", "collections.js", "canvas.js", "habits.js", "pomodoro.js",
    "review.js", "subs.js", "applock.js", "sync.js",
    "zip.js", "vault.js", "cards.js", "flashcards.js", "plancore.js", "matrix.js", "planner.js", "tplvars.js", "clipcore.js", "clip.js",
    "querycore.js", "queries.js", "ocr.js", "memories.js",
    "charts.js", "canvascore.js", "journalcore.js", "journal.js", "projcore.js", "projects.js", "bookscore.js", "books.js", "runner.js", "reviewwiz.js", "comfort.js",
    "graph.js", "graphcore.js", "notecache.js", "frontmatter.js", "onboard.js", "a11y.js", "storecore.js", "samples.js",
    "linkcore.js", "tablecore.js", "tableedit.js", "rollover.js", "foldercore.js", "securecore.js", "security.js",
    "notesafe.js", "trust.js", "runner.html", "sandbox.js", "titlecore.js", "studycore.js", "study.js", "../FreeBooks/flash-logic.js",
    "manifest.webmanifest", "icon.svg", "icons/note.svg", "icons/task.svg", "icons/today.svg", "icons/calendar.svg"],
});
