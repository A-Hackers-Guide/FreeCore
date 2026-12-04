// Import / export: Markdown (one file each or one combined file), plain text,
// JSON (full FreeNotes data), Google Keep Takeout JSON, iCalendar (.ics),
// print-to-PDF, Web Share and FreeMessenger.
import { h, toast, dialog, downloadBlob, pickFiles, sendToMessenger, sleep } from "../core/core.js";
import { state, prefs, noteTitle, newNote, saveNote, liveNotes, exportAll, importAll, newEvent, saveEvent, newTask, saveTask, liveTasks, emit, batch, putFile } from "./store.js";
import { stripMarkdown, guessTitle, render, extractTags } from "./md.js";
import { bodyOf } from "./lock.js";
import { parseICS, generateICS } from "./ics.js";
import { todayYmd } from "./dates.js";
// sync.js (encryption, peer-to-peer) and vault.js + zip.js load only when used.
const isZip = (f) => /\.zip$/i.test(f.name || "") || f.type === "application/zip" || f.type === "application/x-zip-compressed";
const encryptedExport = (...a) => import("./sync.js").then((m) => m.encryptedExport(...a));
const importEncrypted = (...a) => import("./sync.js").then((m) => m.importEncrypted(...a));
export const exportVault = (...a) => import("./vault.js").then((m) => m.exportVault(...a));
const importZip = (...a) => import("./vault.js").then((m) => m.importZip(...a));
import { parseFrontMatter } from "./frontmatter.js";
import { importKind } from "./securecore.js";
import { normalizeNote, normalizeEvent, normalizeTask, str, time, IMPORT_MAX } from "./notesafe.js";
import { remoteImagesFor } from "./trust.js";
export { parseFrontMatter };

const safeName = (s) => (String(s || "note").replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "note");
const yaml = (v) => /^[\w ./-]*$/.test(v) && v.trim() === v ? v : JSON.stringify(v);

export function noteToMarkdown(n, { frontMatter = true } = {}) {
  const body = bodyOf(n) ?? "(This note is locked. Unlock it to export its text.)";
  const t = noteTitle(n);
  let fm = "";
  if (frontMatter) {
    const lines = [`title: ${yaml(t)}`, `created: ${new Date(n.created).toISOString()}`, `updated: ${new Date(n.updated).toISOString()}`];
    if (n.folder) lines.push(`folder: ${yaml(n.folder)}`);
    if (n.tags && n.tags.length) lines.push(`tags: [${n.tags.map(yaml).join(", ")}]`);
    if (n.pinned) lines.push("pinned: true");
    if (n.archived) lines.push("archived: true");
    // A locked note keeps its encrypted text (round 5: a zip / Markdown round trip used to replace it with a placeholder).
    if (n.locked && bodyOf(n) == null) lines.push(`locked: ${JSON.stringify(n.locked)}`);
    if (n.color) lines.push(`color: ${n.color}`);
    if (n.daily) lines.push(`journal: ${n.daily}`);
    fm = "---\n" + lines.join("\n") + "\n---\n\n";
  }
  const heading = n.title && !/^#\s/.test(body.trim()) ? `# ${n.title}\n\n` : "";
  return fm + heading + body;
}
export function exportNoteMd(n) { downloadBlob(new Blob([noteToMarkdown(n)], { type: "text/markdown;charset=utf-8" }), safeName(noteTitle(n)) + ".md"); }
export function exportNoteTxt(n) {
  const b = bodyOf(n);
  downloadBlob(new Blob([noteTitle(n) + "\n\n" + (b == null ? "(locked)" : stripMarkdown(b))], { type: "text/plain;charset=utf-8" }), safeName(noteTitle(n)) + ".txt");
}
export async function shareNote(n) {
  const text = noteToMarkdown(n, { frontMatter: false });
  // Round 7: a locked note's text never goes into a link (it would stay in the
  // browser history); share sheet or clipboard only.
  if (n.locked) {
    if (navigator.share) { try { await navigator.share({ title: noteTitle(n), text }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); toast("Copied the note."); } catch { toast("Couldn't copy."); }
    return;
  }
  if (navigator.share) {
    try { await navigator.share({ title: noteTitle(n), text }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); toast("Copied the note.", { action: "Send in FreeMessenger", onAction: () => sendToMessenger({ text: text.slice(0, 6000) }) }); }
  catch { sendToMessenger({ text: text.slice(0, 6000) }); }
}

// Print just this note (the browser's print dialog can save it as a PDF).
export async function printNote(n) {
  const { hydrate } = await import("./editor.js");
  const body = bodyOf(n);
  if (body == null) { toast("Unlock the note first."); return; }
  await (await import("./md.js")).loadRenderers().catch(() => {}); // maths / diagrams print rendered
  document.getElementById("print-root")?.remove();
  const md = h("div.md", { html: render(body, { readOnly: true, remoteImages: remoteImagesFor(n) }).html });
  const root = h("div#print-root", h("h1.print-title", noteTitle(n)), h("p.print-meta", new Date(n.updated).toLocaleString() + (n.folder ? " · " + n.folder : "")), md);
  document.body.append(root);
  hydrate(md, n, { readOnly: true });
  await sleep(350); // let attachments load
  document.documentElement.classList.add("printing");
  const done = () => { document.documentElement.classList.remove("printing"); root.remove(); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  window.print();
  setTimeout(() => { if (document.documentElement.classList.contains("printing") && !matchMedia("print").matches) done(); }, 60000);
}

/* -------------------------------------------------------------- export all */
export async function exportDialog() {
  const notes = liveNotes().filter((n) => !n.archived || true);
  // Round 6: version history can go into the .json exports (it can be big)
  const withHist = h("input", { type: "checkbox", checked: !!prefs.get("exportVersions", false), onchange: (e) => prefs.set("exportVersions", e.target.checked) });
  const v = await dialog({
    title: "Export",
    body: h("div.stack",
      h("p.muted", `${notes.length} notes, ${liveTasks().length} tasks, ${state.events.size} events on this device.`),
      h("p.small.muted", "The Markdown zip includes attachments (images, sketches, voice memos), your open tasks and an .ics calendar — open it in Obsidian or any Markdown app. The other files leave attachments out. Locked notes are exported only while unlocked."),
      h("label.row.small", h("span.switch", withHist, h("i")), "Include version history in the .json exports (bigger file; locked notes have none)")),
    actions: [
      { label: "Cancel", value: null },
      { label: "Encrypted (.json)", value: "enc" },
      { label: "Calendar (.ics)", value: "ics" },
      { label: "Each note as .md", value: "each" },
      { label: "Markdown + attachments (.zip)", value: "zip" },
      { label: "One combined .md", value: "md" },
      { label: "Everything (.json)", value: "json", primary: true },
    ],
  });
  if (!v) return;
  const date = todayYmd();
  const versions = withHist.checked;
  if (v === "json") downloadBlob(new Blob([JSON.stringify(await exportAll({ versions }), null, 1)], { type: "application/json" }), `freenotes-${date}${versions ? "-with-history" : ""}.json`);
  else if (v === "md") {
    const text = notes.sort((a, b) => b.updated - a.updated).map((n) => noteToMarkdown(n, { frontMatter: false }) + "\n").join("\n---\n\n");
    downloadBlob(new Blob([text], { type: "text/markdown;charset=utf-8" }), `freenotes-${date}.md`);
  } else if (v === "each") {
    toast(`Downloading ${notes.length} files… your browser may ask to allow multiple downloads.`);
    for (const n of notes) { exportNoteMd(n); await sleep(250); }
  } else if (v === "ics") exportICS();
  else if (v === "enc") encryptedExport({ versions });
  else if (v === "zip") exportVault();
}
export function exportICS(events = [...state.events.values()], todos = liveTasks()) {
  const text = generateICS({ events, todos });
  downloadBlob(new Blob([text], { type: "text/calendar;charset=utf-8" }), `freenotes-calendar-${todayYmd()}.ics`);
}

/* ------------------------------------------------------------------ import */
export async function importMarkdown(text, filename = "") {
  const { meta, body: raw } = parseFrontMatter(String(text).replace(/^﻿/, ""));
  let body = raw;
  let title = meta.title || "";
  const h1 = /^\s*#\s+(.+)\n?/.exec(body);
  if (h1 && (!title || h1[1].trim() === title)) { title = h1[1].trim(); body = body.slice(h1[0].length).replace(/^\n+/, ""); }
  if (!title) title = filename.replace(/\.(md|markdown|txt)$/i, "") || guessTitle(body);
  const locked = meta.locked && typeof meta.locked === "object" && meta.locked.ct && meta.locked.iv ? meta.locked : null;
  if (locked) body = "";
  // Tags that are already #tags in the text stay "from the text" (not manual), so
  // deleting the #tag later still removes the tag; the export lists both kinds.
  const fmTags = (Array.isArray(meta.tags) ? meta.tags : meta.tags ? String(meta.tags).split(/[\s,]+/) : []).map((t) => String(t).replace(/^#/, "").toLowerCase()).filter(Boolean);
  const inBody = new Set(extractTags(body));
  // round 2: front matter values can be lists or objects; the note is normalised like a stored one
  const n = normalizeNote(newNote({ title: str(title), body, folder: str(meta.folder), manualTags: fmTags.filter((t) => !inBody.has(t)),
    pinned: meta.pinned === "true", archived: meta.archived === "true", color: str(meta.color), daily: meta.journal || null, locked, mark: null }));
  if (locked) n.tags = n.manualTags;
  const created = time(Date.parse(str(meta.created))), updated = time(Date.parse(str(meta.updated)));
  if (created != null) n.created = created;
  await saveNote(n, { quiet: true });
  if (updated != null) { n.updated = updated; await saveNote(n, { touch: false, quiet: true }); }
  return n;
}
const KEEP_COLORS = { RED: "red", ORANGE: "orange", YELLOW: "yellow", GREEN: "green", TEAL: "teal", BLUE: "blue", CERULEAN: "blue", PURPLE: "purple", PINK: "pink", BROWN: "brown", GRAY: "gray", GREY: "gray" };
export const isKeepNote = (o) => o && typeof o === "object" && ("textContent" in o || "listContent" in o) && ("userEditedTimestampUsec" in o || "isTrashed" in o || "isPinned" in o);
export async function importKeep(o) {
  // round 2: every field is checked (a Takeout file is just JSON from somewhere)
  let body = str(o.textContent);
  if (Array.isArray(o.listContent)) body = (body ? body + "\n\n" : "") + o.listContent.slice(0, 10000).map((i) => `- [${i && i.isChecked ? "x" : " "}] ${str(i && i.text)}`).join("\n");
  if (Array.isArray(o.attachments) && o.attachments.length) body += `\n\n_${o.attachments.length} attachment(s) from Google Keep weren't imported._`;
  const n = normalizeNote(newNote({ title: str(o.title), body, pinned: !!o.isPinned, archived: !!o.isArchived, trashed: o.isTrashed ? Date.now() : null,
    color: KEEP_COLORS[str(o.color).toUpperCase()] || "", manualTags: (Array.isArray(o.labels) ? o.labels.slice(0, 1000) : []).map((l) => str(l && l.name).toLowerCase()).filter(Boolean), mark: null }));
  const created = time(Math.round(Number(o.createdTimestampUsec) / 1000)), edited = time(Math.round(Number(o.userEditedTimestampUsec) / 1000));
  if (o.createdTimestampUsec && created != null) n.created = created;
  await saveNote(n, { quiet: true });
  if (o.userEditedTimestampUsec && edited != null) { n.updated = edited; await saveNote(n, { touch: false, quiet: true }); }
  return n;
}
export async function importICS(text) {
  const { events, todos } = parseICS(text);
  const have = new Set([...state.events.values()].map((e) => e.uid).filter(Boolean));
  let ne = 0, nt = 0;
  // round 2: capped, and each item normalised like a stored one (a "20261399" date is dropped)
  for (const e of events.slice(0, IMPORT_MAX.icsItems)) {
    if (e.uid && have.has(e.uid)) continue;
    const ev = normalizeEvent(newEvent({ ...e, color: /^#[0-9a-f]{6}$/i.test(e.color || "") ? e.color : "" }));
    if (!ev) continue;
    await saveEvent(ev);
    ne++;
  }
  for (const t of todos.slice(0, IMPORT_MAX.icsItems)) {
    const task = normalizeTask(newTask({ title: t.title, notes: t.notes, due: t.due, time: t.time, priority: t.priority, tags: t.tags, recur: t.recur, done: t.done, status: t.done ? "done" : "todo", completedAt: t.done ? Date.now() : null }));
    if (!task) continue;
    await saveTask(task, true);
    nt++;
  }
  emit("tasks");
  return { events: ne, todos: nt };
}

// Import any mix of .md / .txt / .json (FreeNotes or Google Keep) / .ics files.
// Many notes at once: other tabs get one "reload everything" instead of a message per note.
export const importFiles = (files) => batch(() => importFilesInner(files));
async function importFilesInner(files) {
  let notes = 0, other = 0, last = null;
  const msgs = [];
  for (const f of files) {
    const name = f.name || "";
    try {
      if (isZip(f)) { const r = await importZip(f); notes += r.notes; if (r.last) last = r.last; continue; }
      // round 2: size caps before a file is read into memory
      const json = /\.json$/i.test(name);
      const cap = json ? IMPORT_MAX.json : IMPORT_MAX.text;
      if (f.size > cap) { msgs.push(`${name}: too big (over ${Math.round(cap / 1048576)} MB)`); continue; }
      const text = await f.text();
      if (/\.ics$/i.test(name) || /^BEGIN:VCALENDAR/m.test(text.slice(0, 200))) {
        const r = await importICS(text);
        msgs.push(`${r.events} events${r.todos ? `, ${r.todos} tasks` : ""} from ${name || "calendar"}`);
        other += r.events + r.todos;
      } else if (json || /^\s*[[{]/.test(text.slice(0, 200))) {
        const data = JSON.parse(text);
        // Round 7: an encrypted export is only merged (it used to fall through to importAll too)
        const kind = importKind(data);
        if (kind === "encrypted") { other += await importEncrypted(data); msgs.push("encrypted FreeNotes export"); }
        else if (kind === "backup") { other += await importAll(data); msgs.push("FreeNotes backup"); }
        else if (kind === "keep") { last = await importKeep(data); notes++; }
        else if (kind === "keep-list") { for (const o of data.filter(isKeepNote).slice(0, IMPORT_MAX.keepNotes)) { last = await importKeep(o); notes++; } }
        else msgs.push(`${name}: not a FreeNotes or Google Keep file`);
      } else {
        last = await importMarkdown(text, name);
        notes++;
      }
    } catch (e) {
      msgs.push(`${name}: couldn't read (${e.message})`);
    }
  }
  emit("notes");
  const summary = [notes ? `${notes} note${notes === 1 ? "" : "s"}` : "", ...msgs].filter(Boolean).join(" · ");
  toast(summary ? "Imported: " + summary : "Nothing to import.", { ms: 5000 });
  return { notes, other, last };
}
/* --------------------------------------------- import a folder (round 6) */
// A whole folder of .md / .txt files: sub-folders become note folders, and
// images the notes link to (![](img/a.png), ![[a.png]]) are stored on this
// device as attachments. Nothing leaves the device.
export async function importFolder() {
  const files = await pickFiles({ directory: true, multiple: true });
  if (!files.length) return;
  const { isNoteFile, isImageFile, folderFor, skipPath, localImageRefs, rewriteImages, resolvePath } = await import("./foldercore.js");
  const rel = (f) => f.webkitRelativePath || f.name;
  const usable = files.filter((f) => !skipPath(rel(f)));
  const notes = usable.filter((f) => isNoteFile(f.name));
  if (!notes.length) { toast("No .md or .txt files in that folder."); return; }
  const byPath = new Map(usable.filter((f) => isImageFile(f.name)).map((f) => [rel(f), f]));
  const byName = new Map();
  for (const [p, f] of byPath) if (!byName.has(f.name.toLowerCase())) byName.set(f.name.toLowerCase(), p);
  const stored = new Map(); // path → attachment id
  toast(`Importing ${notes.length} file${notes.length === 1 ? "" : "s"}…`, { id: "fn-folder-import" });
  let count = 0, images = 0, last = null;
  const folders = new Set();
  await batch(async () => {
    for (const f of notes) {
      try {
        const path = rel(f);
        if (f.size > IMPORT_MAX.text) continue; // round 2: too big for one note
        let text = await f.text();
        // store the images this note uses (once per file)
        for (const r of localImageRefs(text)) {
          const p = r.kind === "md" ? resolvePath(path, r.ref) : (byPath.has(resolvePath(path, r.ref)) ? resolvePath(path, r.ref) : byName.get(r.ref.split("/").pop().toLowerCase()));
          const img = p && byPath.get(p);
          if (!img || stored.has(p) || img.size > 25 * 1024 * 1024) continue;
          stored.set(p, await putFile(img, img.name));
          images++;
        }
        text = rewriteImages(text, path, (p, name) => stored.get(p) || stored.get(byName.get(String(name || "").toLowerCase())) || null);
        const n = await importMarkdown(text, f.name);
        const folder = folderFor(path);
        if (folder && !n.folder) { n.folder = folder; await saveNote(n, { touch: false, quiet: true }); }
        if (n.folder) folders.add(n.folder);
        last = n; count++;
      } catch (e) { console.error(e); }
    }
    const add = [...folders].filter((x) => !state.folders.includes(x));
    if (add.length) { state.folders.push(...add); const { saveMeta } = await import("./store.js"); await saveMeta("folders"); }
  });
  emit("notes");
  toast(`Imported ${count} note${count === 1 ? "" : "s"}${images ? ` and ${images} image${images === 1 ? "" : "s"}` : ""}${folders.size ? ` into ${folders.size} folder${folders.size === 1 ? "" : "s"}` : ""}.`, { id: "fn-folder-import", ms: 6000 });
  return { notes: count, images, last };
}

/* ------------------------------------- print several notes (round 6) */
// One printable document (save it as a PDF from the print dialog): a cover
// with the contents, then each note starting on a new page.
export async function printNotes(list, { title = "FreeNotes", toc = true } = {}) {
  const { hydrate } = await import("./editor.js");
  const { loadRenderers } = await import("./md.js");
  await loadRenderers().catch(() => {});
  const notes = list.filter((n) => bodyOf(n) != null);
  const locked = list.length - notes.length;
  if (!notes.length) { toast(locked ? "Those notes are locked. Unlock them first." : "No notes to print."); return; }
  document.getElementById("print-root")?.remove();
  const root = h("div#print-root.print-many");
  root.append(h("section.print-cover", h("h1.print-title", title), h("p.print-meta", `${notes.length} note${notes.length === 1 ? "" : "s"} · ${new Date().toLocaleDateString()}`),
    toc ? h("ol.print-toc", notes.map((n, i) => h("li", h("a", { href: "#pn-" + i }, noteTitle(n))))) : null));
  notes.forEach((n, i) => {
    const md = h("div.md", { html: render(bodyOf(n), { readOnly: true, idPrefix: "pn" + i + "-", remoteImages: remoteImagesFor(n) }).html });
    root.append(h("section.print-note", { id: "pn-" + i }, h("h1.print-title", noteTitle(n)), h("p.print-meta", new Date(n.updated).toLocaleString() + (n.folder ? " · " + n.folder : "") + (n.tags && n.tags.length ? " · " + n.tags.map((t) => "#" + t).join(" ") : "")), md));
    hydrate(md, n, { readOnly: true });
  });
  document.body.append(root);
  await sleep(500); // let attachments load
  document.documentElement.classList.add("printing");
  const done = () => { document.documentElement.classList.remove("printing"); root.remove(); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  if (locked) toast(`${locked} locked note${locked === 1 ? " was" : "s were"} left out.`);
  window.print();
  setTimeout(() => { if (document.documentElement.classList.contains("printing") && !matchMedia("print").matches) done(); }, 60000);
}
// Pick which notes to print: a folder, a tag, pinned notes or everything.
export async function printNotesDialog() {
  const live = liveNotes().filter((n) => !n.archived);
  const folders = [...new Set(live.map((n) => n.folder).filter(Boolean))].sort();
  const tags = [...new Set(live.flatMap((n) => n.tags || []))].sort();
  const sel = h("select.input", { "aria-label": "Notes to print" },
    h("option", { value: "all" }, `All notes (${live.length})`),
    h("option", { value: "pinned" }, `Pinned notes (${live.filter((n) => n.pinned).length})`),
    folders.length ? h("optgroup", { label: "Folder" }, folders.map((f) => h("option", { value: "f:" + f }, f))) : null,
    tags.length ? h("optgroup", { label: "Tag" }, tags.map((t) => h("option", { value: "t:" + t }, "#" + t))) : null);
  const order = h("select.input", { "aria-label": "Order" }, h("option", { value: "title" }, "By title"), h("option", { value: "updated" }, "Recently edited first"), h("option", { value: "created" }, "Oldest first"));
  const toc = h("input", { type: "checkbox", checked: true });
  const v = await dialog({ title: "Print or save as PDF",
    body: h("div.stack", h("label.field", h("span", "Notes"), sel), h("label.field", h("span", "Order"), order),
      h("label.row.small", h("span.switch", toc, h("i")), "Start with a contents page"),
      h("p.small.muted", "Each note starts on a new page. In the print dialog choose “Save as PDF” to keep a file.")),
    actions: [{ label: "Cancel", value: null }, { label: "Print…", primary: true, value: () => sel.value }] });
  if (!v) return;
  let list = v === "all" ? live : v === "pinned" ? live.filter((n) => n.pinned) : v.startsWith("f:") ? live.filter((n) => n.folder === v.slice(2) || (n.folder || "").startsWith(v.slice(2) + "/")) : live.filter((n) => (n.tags || []).includes(v.slice(2)));
  list = list.slice().sort(order.value === "updated" ? (a, b) => b.updated - a.updated : order.value === "created" ? (a, b) => a.created - b.created : (a, b) => noteTitle(a).localeCompare(noteTitle(b)));
  const title = v === "all" ? "All notes" : v === "pinned" ? "Pinned notes" : v.startsWith("f:") ? v.slice(2) : "#" + v.slice(2);
  return printNotes(list, { title, toc: toc.checked });
}

export async function importDialog() {
  const files = await pickFiles({ accept: ".md,.markdown,.txt,.json,.ics,.zip,application/zip,text/markdown,text/plain,application/json,text/calendar", multiple: true });
  if (files.length) return importFiles(files);
}
