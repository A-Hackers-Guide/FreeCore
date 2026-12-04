// Import / export: Markdown (one file each or one combined file), plain text,
// JSON (full FreeNotes data), Google Keep Takeout JSON, iCalendar (.ics),
// print-to-PDF, Web Share and FreeMessenger.
import { h, toast, dialog, downloadBlob, pickFiles, sendToMessenger, sleep } from "../core/core.js";
import { state, noteTitle, newNote, saveNote, liveNotes, exportAll, importAll, newEvent, saveEvent, newTask, saveTask, liveTasks, emit, batch } from "./store.js";
import { stripMarkdown, guessTitle, render, extractTags } from "./md.js";
import { bodyOf } from "./lock.js";
import { parseICS, generateICS } from "./ics.js";
import { todayYmd } from "./dates.js";
// sync.js (encryption, peer-to-peer) and vault.js + zip.js load only when used.
const isEncryptedExport = (d) => d && d.app === "FreeNotes" && d.format === "encrypted" && d.box && d.box.ct;
const isZip = (f) => /\.zip$/i.test(f.name || "") || f.type === "application/zip" || f.type === "application/x-zip-compressed";
const encryptedExport = (...a) => import("./sync.js").then((m) => m.encryptedExport(...a));
const importEncrypted = (...a) => import("./sync.js").then((m) => m.importEncrypted(...a));
export const exportVault = (...a) => import("./vault.js").then((m) => m.exportVault(...a));
const importZip = (...a) => import("./vault.js").then((m) => m.importZip(...a));
import { parseFrontMatter } from "./frontmatter.js";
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
  document.getElementById("print-root")?.remove();
  const md = h("div.md", { html: render(body, { readOnly: true }).html });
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
  const v = await dialog({
    title: "Export",
    body: h("div.stack",
      h("p.muted", `${notes.length} notes, ${liveTasks().length} tasks, ${state.events.size} events on this device.`),
      h("p.small.muted", "The Markdown zip includes attachments (images, sketches, voice memos), your open tasks and an .ics calendar — open it in Obsidian or any Markdown app. The other files leave attachments out. Locked notes are exported only while unlocked.")),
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
  if (v === "json") downloadBlob(new Blob([JSON.stringify(await exportAll(), null, 1)], { type: "application/json" }), `freenotes-${date}.json`);
  else if (v === "md") {
    const text = notes.sort((a, b) => b.updated - a.updated).map((n) => noteToMarkdown(n, { frontMatter: false }) + "\n").join("\n---\n\n");
    downloadBlob(new Blob([text], { type: "text/markdown;charset=utf-8" }), `freenotes-${date}.md`);
  } else if (v === "each") {
    toast(`Downloading ${notes.length} files… your browser may ask to allow multiple downloads.`);
    for (const n of notes) { exportNoteMd(n); await sleep(250); }
  } else if (v === "ics") exportICS();
  else if (v === "enc") encryptedExport();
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
  const n = newNote({ title, body, folder: meta.folder || "", manualTags: fmTags.filter((t) => !inBody.has(t)),
    pinned: meta.pinned === "true", archived: meta.archived === "true", color: meta.color || "", daily: meta.journal || null, locked });
  if (locked) n.tags = n.manualTags;
  if (meta.created && !isNaN(Date.parse(meta.created))) n.created = Date.parse(meta.created);
  await saveNote(n, { quiet: true });
  if (meta.updated && !isNaN(Date.parse(meta.updated))) { n.updated = Date.parse(meta.updated); await saveNote(n, { touch: false, quiet: true }); }
  return n;
}
const KEEP_COLORS = { RED: "red", ORANGE: "orange", YELLOW: "yellow", GREEN: "green", TEAL: "teal", BLUE: "blue", CERULEAN: "blue", PURPLE: "purple", PINK: "pink", BROWN: "brown", GRAY: "gray", GREY: "gray" };
export const isKeepNote = (o) => o && typeof o === "object" && ("textContent" in o || "listContent" in o) && ("userEditedTimestampUsec" in o || "isTrashed" in o || "isPinned" in o);
export async function importKeep(o) {
  let body = o.textContent || "";
  if (Array.isArray(o.listContent)) body = (body ? body + "\n\n" : "") + o.listContent.map((i) => `- [${i.isChecked ? "x" : " "}] ${i.text || ""}`).join("\n");
  if (Array.isArray(o.attachments) && o.attachments.length) body += `\n\n_${o.attachments.length} attachment(s) from Google Keep weren't imported._`;
  const n = newNote({ title: o.title || "", body, pinned: !!o.isPinned, archived: !!o.isArchived, trashed: o.isTrashed ? Date.now() : null,
    color: KEEP_COLORS[String(o.color || "").toUpperCase()] || "", manualTags: (o.labels || []).map((l) => String(l.name || "").toLowerCase()).filter(Boolean) });
  if (o.createdTimestampUsec) n.created = Math.round(o.createdTimestampUsec / 1000);
  await saveNote(n, { quiet: true });
  if (o.userEditedTimestampUsec) { n.updated = Math.round(o.userEditedTimestampUsec / 1000); await saveNote(n, { touch: false, quiet: true }); }
  return n;
}
export async function importICS(text) {
  const { events, todos } = parseICS(text);
  const have = new Set([...state.events.values()].map((e) => e.uid).filter(Boolean));
  let ne = 0, nt = 0;
  for (const e of events) {
    if (e.uid && have.has(e.uid)) continue;
    await saveEvent(newEvent({ ...e, color: /^#[0-9a-f]{6}$/i.test(e.color || "") ? e.color : "" }));
    ne++;
  }
  for (const t of todos) {
    await saveTask(newTask({ title: t.title, notes: t.notes, due: t.due, time: t.time, priority: t.priority, tags: t.tags, recur: t.recur, done: t.done, status: t.done ? "done" : "todo", completedAt: t.done ? Date.now() : null }), true);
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
      const text = await f.text();
      if (/\.ics$/i.test(name) || /^BEGIN:VCALENDAR/m.test(text.slice(0, 200))) {
        const r = await importICS(text);
        msgs.push(`${r.events} events${r.todos ? `, ${r.todos} tasks` : ""} from ${name || "calendar"}`);
        other += r.events + r.todos;
      } else if (/\.json$/i.test(name) || /^\s*[[{]/.test(text)) {
        const data = JSON.parse(text);
        if (isEncryptedExport(data)) { other += await importEncrypted(data); msgs.push("encrypted FreeNotes export"); }
        if (data && data.app === "FreeNotes") { other += await importAll(data); msgs.push("FreeNotes backup"); }
        else if (isKeepNote(data)) { last = await importKeep(data); notes++; }
        else if (Array.isArray(data) && data.some(isKeepNote)) { for (const o of data.filter(isKeepNote)) { last = await importKeep(o); notes++; } }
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
export async function importDialog() {
  const files = await pickFiles({ accept: ".md,.markdown,.txt,.json,.ics,.zip,application/zip,text/markdown,text/plain,application/json,text/calendar", multiple: true });
  if (files.length) return importFiles(files);
}
