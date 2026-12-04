// FreeNotes service worker: the whole app works offline. Notes, tasks, events
// and attachments live in IndexedDB on this device and are never sent anywhere.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freenotes",
  version: 1,
  shell: ["./", "index.html", "style.css", "app.js", "store.js", "ui.js", "md.js", "nlp.js", "recur.js", "ics.js", "dates.js", "diff.js", "crypto.js",
    "lock.js", "editor.js", "notes.js", "tasks.js", "calendar.js", "views.js", "io.js", "media.js", "templates.js",
    "manifest.webmanifest", "icon.svg", "icons/note.svg", "icons/task.svg", "icons/today.svg", "icons/calendar.svg"],
});
