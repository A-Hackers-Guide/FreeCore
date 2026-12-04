// Live blocks in rendered notes: ```query (matching notes), ```tasks
// (matching tasks, tick them right there) and ![[Note]] / ![[Note#Heading]]
// embeds (transclusion). Called every time a preview is rendered.
import { h } from "../core/core.js";
import { RUNNABLE, addRunButton } from "./runner.js";
import { liveNotes, liveTasks, noteTitle, findNoteByTitle, completeTask } from "./store.js";
import { parseQuery, matchQuery } from "./search.js";
import { stripMarkdown } from "./md.js";
import { splitOptions, runTaskQuery, sectionOf } from "./querycore.js";
import { todayYmd, relDay, fmtTime } from "./dates.js";
import { ico, plural } from "./ui.js";
import { tasksOf } from "./notecache.js";

const helpers = { title: noteTitle, text: (n) => (n.locked ? "" : n.body || ""), tasks: tasksOf }; // tasksOf: cached, 0 for locked notes
export function runNoteQuery(text, selfId) {
  const { opts, rest } = splitOptions(String(text || "").replace(/\n/g, " "));
  const p = parseQuery(rest);
  let list = liveNotes().filter((n) => n.id !== selfId && !n.archived && matchQuery(n, p, helpers));
  const s = opts.sort || "updated";
  const key = s === "title" ? (n) => noteTitle(n).toLowerCase() : s === "created" ? (n) => n.created || 0 : (n) => n.updated || 0;
  list.sort((a, b) => { const x = key(a), y = key(b); const c = x < y ? -1 : x > y ? 1 : 0; return s === "title" || !opts.desc ? c : -c; });
  const total = list.length;
  if (opts.limit) list = list.slice(0, opts.limit);
  return { list, total, opts };
}

function noteQueryBlock(src, selfId) {
  const { list, total, opts } = runNoteQuery(src, selfId);
  const head = h("div.qb-head.small", h("span", { html: ico("search") }), h("code", src.trim().replace(/\s+/g, " ")), h("span.grow"), h("span.muted", plural(total, "note")));
  let body;
  if (!list.length) body = h("p.small.muted", "No notes match.");
  else if (opts.view === "table") body = h("table.qb-table", h("thead", h("tr", h("th", "Note"), h("th", "Folder"), h("th", "Tags"), h("th", "Updated"))),
    h("tbody", list.map((n) => h("tr", h("td", h("a", { href: "#/note/" + n.id }, noteTitle(n))), h("td", n.folder || ""), h("td", (n.tags || []).map((t) => "#" + t).join(" ")), h("td", new Date(n.updated).toLocaleDateString())))));
  else if (opts.view === "cards") body = h("div.qb-cards", list.map((n) => h("a.qb-card", { href: "#/note/" + n.id }, h("b.ellipsis", noteTitle(n)), h("span.small.muted", n.locked ? "Locked" : stripMarkdown(n.body || "").slice(0, 110)))));
  else body = h("ul.qb-list", list.map((n) => h("li", h("a", { href: "#/note/" + n.id }, noteTitle(n)), n.folder ? h("span.small.muted", " · " + n.folder) : null)));
  return h("div.query-block", { dataset: { live: "query" } }, head, body);
}

function taskQueryBlock(src) {
  const today = todayYmd();
  const { list, total } = runTaskQuery(liveTasks(), src, today);
  const head = h("div.qb-head.small", h("span", { html: ico("check") }), h("code", src.trim().replace(/\s+/g, " ")), h("span.grow"), h("span.muted", plural(total, "task")));
  const row = (t) => {
    const cb = h("input", { type: "checkbox", checked: !!t.done, "aria-label": (t.done ? "Mark not done: " : "Complete: ") + t.title,
      onchange: async (e) => { e.stopPropagation(); await completeTask(t, e.target.checked); li.classList.toggle("done", !!t.done); if (t.recur && e.target.checked) { e.target.checked = false; due.textContent = t.due ? relDay(t.due) : ""; } } });
    const due = h("span.small.muted", t.due ? relDay(t.due) + (t.time ? " " + fmtTime(t.time) : "") : "");
    const li = h("li", { class: t.done ? "done" : "" }, h("label.qb-task", cb, h("span.qb-title", t.title)), due,
      h("button.qb-open", { type: "button", title: "Open task", "aria-label": "Open task " + t.title, html: ico("edit"), onclick: async () => { const { openTask } = await import("./tasks.js"); openTask(t); } }));
    return li;
  };
  return h("div.query-block", { dataset: { live: "tasks" } }, head, list.length ? h("ul.qb-tasks", list.map(row)) : h("p.small.muted", "No tasks match."));
}

async function embedBlock(p, depth) {
  const a = p.querySelector("a.wiki");
  const title = a.dataset.wiki;
  const label = a.textContent || "";
  const heading = label.includes(" › ") ? label.split(" › ").slice(1).join(" › ") : "";
  const n = findNoteByTitle(title);
  const box = h("div.note-embed", { dataset: { ln: p.dataset.ln || "" } });
  const head = h("div.ne-head.small", h("span", { html: ico("link") }), n ? h("a", { href: "#/note/" + n.id }, noteTitle(n) + (heading ? " › " + heading : "")) : h("span.muted", `“${title}” doesn't exist yet`));
  box.append(head);
  if (!n) { p.replaceWith(box); return; }
  if (n.locked) { box.append(h("p.small.muted", "🔒 This note is locked.")); p.replaceWith(box); return; }
  const src = heading ? sectionOf(n.body, heading) : n.body;
  if (src == null) { box.append(h("p.small.muted", `No heading “${heading}” in that note.`)); p.replaceWith(box); return; }
  const { renderNote, hydrateAtts } = await import("./editor.js");
  const inner = h("div.md.ne-body", { html: renderNote(src, { readOnly: true, lines: false, note: n }).html });
  inner.querySelectorAll("input[type=checkbox]").forEach((c) => { c.disabled = true; });
  box.append(inner);
  p.replaceWith(box);
  if (depth < 2) hydrateAtts(inner);
}

// Replace live blocks inside a rendered preview.
export function hydrateLive(root) {
  if (!root || !root.querySelectorAll) return;
  const depth = (el) => { let d = 0; for (let x = el.parentElement; x; x = x.parentElement) if (x.classList && x.classList.contains("note-embed")) d++; return d; };
  const selfId = (location.hash.match(/^#\/note\/([^?]+)/) || [])[1];
  root.querySelectorAll(".code-block").forEach((cb) => {
    const code = cb.querySelector("code[class^=lang-]");
    if (!code) return;
    const lang = code.className.replace(/^lang-/, "").toLowerCase();
    if (RUNNABLE.has(lang)) { if (!cb.closest(".note-embed, .cv-item")) addRunButton(cb, code); return; }
    if (lang !== "query" && lang !== "tasks" && lang !== "todo") return;
    if (depth(cb) > 1) return;
    try {
      const block = lang === "query" ? noteQueryBlock(code.textContent, selfId) : taskQueryBlock(code.textContent);
      if (cb.dataset.ln) block.dataset.ln = cb.dataset.ln;
      cb.replaceWith(block);
    } catch (e) { console.warn("query block", e); }
  });
  root.querySelectorAll("p").forEach((p) => {
    if (p.childNodes.length !== 2) return;
    const [t, a] = p.childNodes;
    if (t.nodeType !== 3 || t.nodeValue.trim() !== "!" || !a.matches || !a.matches("a.wiki")) return;
    if (depth(p) > 1) return;
    embedBlock(p, depth(p));
  });
}
