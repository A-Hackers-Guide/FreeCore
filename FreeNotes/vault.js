// Markdown "vault" export/import as one .zip, built and read in the browser:
//   export → Notes/<folder>/<Title>.md (front matter + Markdown), attachments/
//            (images, sketches, voice memos, links rewritten to them),
//            Tasks.md (open tasks as a checklist) and calendar.ics.
//   import → any zip of .md/.txt (Obsidian, Bear, Joplin, Logseq, Notion's
//            Markdown export…), with images/audio inside the zip attached and
//            links fixed, folders kept; .json (FreeNotes / Google Keep Takeout)
//            and .ics inside the zip go through the normal importer.
import { toast, downloadBlob } from "../core/core.js";
import { state, liveNotes, liveTasks, noteTitle, getFile, putFile, saveNote, emit } from "./store.js";
import { makeZip, readZip, dirname, basename, resolvePath, upTo, uniquePath, commonRoot } from "./zip.js";
import { noteToMarkdown, importMarkdown, importFiles } from "./io.js";
import { generateICS } from "./ics.js";
import { todayYmd } from "./dates.js";

const safe = (s) => (String(s || "note").replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "note");
const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/svg+xml": ".svg", "audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/mpeg": ".mp3", "audio/wav": ".wav" };
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif",
  webm: "audio/webm", ogg: "audio/ogg", oga: "audio/ogg", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", opus: "audio/ogg" };
const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name || "") || [])[1]?.toLowerCase() || "";

export async function exportVault(opts = {}) {
  toast("Building the zip…", { id: "vault" });
  const { zip, notes, atts } = await buildVaultZip(opts);
  downloadBlob(new Blob([zip], { type: "application/zip" }), `freenotes-markdown-${todayYmd()}.zip`);
  toast(`Exported ${notes} notes${atts ? ` and ${atts} attachments` : ""} as a zip.`, { id: "vault" });
}
// → { zip: Uint8Array, notes, atts }
export async function buildVaultZip({ archived = true } = {}) {
  const files = [], taken = new Set(), attPaths = new Map();
  const notes = liveNotes().filter((n) => archived || !n.archived);
  let locked = 0;
  for (const n of notes) {
    const dir = "Notes/" + (n.folder ? n.folder.split("/").map(safe).join("/") + "/" : n.daily ? "Journal/" : "");
    const path = uniquePath(dir + safe(noteTitle(n)) + ".md", taken);
    let md = noteToMarkdown(n);
    if (n.locked) locked++;
    // attachments: att:ID → relative path into attachments/
    for (const id of n.atts || []) {
      if (!attPaths.has(id)) {
        const rec = await getFile(id).catch(() => null);
        if (!rec || !rec.blob) { attPaths.set(id, null); continue; }
        const ext = EXT[rec.type] || (rec.name && /\.[a-z0-9]+$/i.test(rec.name) ? "." + extOf(rec.name) : rec.type.startsWith("audio/") ? ".webm" : ".png");
        const p = uniquePath("attachments/" + safe((rec.name || "file").replace(/\.[a-z0-9]+$/i, "")) + "-" + id.slice(0, 6) + ext, taken);
        attPaths.set(id, p);
        files.push({ name: p, data: new Uint8Array(await rec.blob.arrayBuffer()), date: rec.t });
      }
      const p = attPaths.get(id);
      if (p) md = md.split("(att:" + id + ")").join("(" + encodeURI(upTo(path) + p) + ")");
    }
    files.push({ name: path, data: md, date: n.updated });
  }
  const open = liveTasks().filter((t) => !t.done);
  if (open.length) {
    const byList = new Map();
    for (const t of open) { const l = t.list || "Inbox"; if (!byList.has(l)) byList.set(l, []); byList.get(l).push(t); }
    const lines = ["# Tasks", "", `Exported from FreeNotes on ${todayYmd()}.`, ""];
    for (const [l, ts] of byList) {
      lines.push("## " + l, "");
      for (const t of ts) {
        lines.push(`- [ ] ${t.title}${t.due ? " 📅 " + t.due + (t.time ? " " + t.time : "") : ""}${t.priority ? " " + "!".repeat(t.priority) : ""}${(t.tags || []).map((x) => " #" + x).join("")}`);
        for (const s of t.subtasks || []) lines.push(`    - [${s.done ? "x" : " "}] ${s.title}`);
      }
      lines.push("");
    }
    files.push({ name: "Tasks.md", data: lines.join("\n") });
  }
  if (state.events.size || open.length) files.push({ name: "calendar.ics", data: generateICS({ events: [...state.events.values()], todos: liveTasks() }) });
  files.push({ name: "README.txt", data: `FreeNotes export — ${new Date().toLocaleString()}\r\n\r\nNotes are Markdown files with YAML front matter (title, dates, tags, folder).\r\nOpen this folder in any Markdown app (e.g. Obsidian), or import the zip back into FreeNotes.\r\n${locked ? `\r\n${locked} locked note(s) are included encrypted (import the zip back into FreeNotes and unlock them with the same passcode).\r\n` : ""}` });
  return { zip: await makeZip(files), notes: notes.length, atts: [...attPaths.values()].filter(Boolean).length };
}

export const isZip = (f) => /\.zip$/i.test(f.name || "") || f.type === "application/zip" || f.type === "application/x-zip-compressed";

export async function importZip(file) {
  toast("Reading " + (file.name || "zip") + "…", { id: "vault" });
  const entries = (await readZip(new Uint8Array(await file.arrayBuffer())))
    .filter((e) => !/(^|\/)(__MACOSX|\.obsidian|\.trash|\.git)\//.test(e.name) && !/(^|\/)\.[^/]*$/.test(e.name));
  const root = commonRoot(entries.map((e) => e.name));
  const rel = (name) => (root ? name.slice(root.length + 1) : name);
  const byPath = new Map(entries.map((e) => [rel(e.name), e]));
  const byBase = new Map();
  for (const e of entries) { const b = basename(e.name).toLowerCase(); if (!byBase.has(b)) byBase.set(b, e); }
  const attIds = new Map(); // entry name → att id
  const attach = async (e) => {
    if (attIds.has(e.name)) return attIds.get(e.name);
    const type = MIME[extOf(e.name)];
    if (!type || e.data.length > 25 * 1024 * 1024) return null;
    const id = await putFile(new Blob([e.data], { type }), basename(e.name));
    attIds.set(e.name, id);
    return id;
  };
  const td = new TextDecoder();
  let notes = 0, last = null;
  const other = [];
  for (const e of entries) {
    const p = rel(e.name), ext = extOf(p);
    if (ext === "md" || ext === "markdown" || ext === "txt") {
      let text = td.decode(e.data);
      const dir = dirname(p);
      // ![alt](relative/path.png) → attachment
      const links = [...text.matchAll(/!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)];
      for (const m of links) {
        if (/^[a-z]+:/i.test(m[2])) continue;
        const target = byPath.get(resolvePath(dir, m[2])) || byBase.get(basename(resolvePath("", m[2])).toLowerCase());
        if (!target) continue;
        const id = await attach(target);
        if (id) text = text.split(m[0]).join(`![${m[1] || basename(target.name)}](att:${id})`);
      }
      // Obsidian embeds ![[image.png]] / ![[image.png|300]]
      for (const m of [...text.matchAll(/!\[\[([^\]|]+\.(?:png|jpe?g|gif|webp|svg|bmp|avif|mp3|m4a|ogg|webm|wav))(?:\|[^\]]*)?\]\]/gi)]) {
        const target = byPath.get(resolvePath(dir, m[1])) || byBase.get(basename(m[1]).toLowerCase());
        if (!target) continue;
        const id = await attach(target);
        if (id) text = text.split(m[0]).join(`![${basename(m[1])}](att:${id})`);
      }
      const n = await importMarkdown(text, basename(p));
      const folder = dir.replace(/^Notes(\/|$)/, "");
      if (!n.folder && folder) { n.folder = folder; await saveNote(n, { touch: false, quiet: true }); }
      notes++; last = n;
    } else if (ext === "json" || ext === "ics" || ext === "enex") {
      other.push(new File([e.data], basename(p), { type: ext === "json" ? "application/json" : "text/calendar" }));
    }
  }
  emit("notes");
  toast(`Imported ${notes} note${notes === 1 ? "" : "s"}${attIds.size ? ` with ${attIds.size} attachment${attIds.size === 1 ? "" : "s"}` : ""} from ${file.name || "the zip"}.`, { id: "vault", ms: 5000 });
  if (other.length) { const r = await importFiles(other); if (!last && r.last) last = r.last; }
  return { notes, last };
}
