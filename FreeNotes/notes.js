// Notes screen: folders | list | editor (three panes on wide screens, two on
// tablets, one at a time on phones). The view stays mounted while you move
// between notes so lists keep their scroll position.
import { h, toast, menu, confirmDialog, promptDialog, debounce, device, fmt } from "../core/core.js";
import { state, prefs, on, newNote, saveNote, noteTitle, liveNotes, trashNote, restoreNote, deleteNoteForever, allTags, allFolders, saveMeta, unlocked } from "./store.js";
import { noteEditor, currentEditor, moveToFolder } from "./editor.js";
import { ico, ibtn, btn, go, emptyState, swipeable, onContext, highlight, snippet, COLORS, plural } from "./ui.js";
import { pickTemplate, fillAsync } from "./templates.js";
import { importDialog, exportDialog, exportNoteMd } from "./io.js";
import { todayYmd } from "./dates.js";
import { parseQuery, hasOperators } from "./search.js";
import { queryMatcher, saveSmartFolder, editSmartFolder, bulkTag, duplicatesDialog, searchHelp } from "./organize.js";
import { previewOf, plainOf, tasksOf, searchScore as cachedScore, searchNotes } from "./notecache.js";
import { sampleNotes, sampleNotebook, removeSampleNotes, emptyTips } from "./onboard.js";

let V = null; // the mounted view

const SORTS = [["updated", "Last edited"], ["created", "Date created"], ["title", "Title (A–Z)"]];
export const filterLabel = (f) => f.smart ? "★ " + ((state.smart.find((s) => s.id === f.smart) || {}).name || "Smart folder") : f.view === "archive" ? "Archive" : f.view === "trash" ? "Trash" : f.view === "pinned" ? "Pinned" :
  f.view === "journal" ? "Journal" : f.folder ? f.folder.split("/").pop() : f.tag ? "#" + f.tag : f.color ? (COLORS.find((c) => c[0] === f.color) || ["", "Colour"])[1] + " notes" : "All notes";

function matches(n, f) {
  if (f.view === "trash") return !!n.trashed;
  if (n.trashed) return false;
  // database rows live in their database (they still show up in searches)
  if (n.coll && !f.q && !f.smart) return false;
  if (f.smart) { const sf = state.smart.find((s) => s.id === f.smart); if (sf && !(f._sm || (f._sm = queryMatcher(sf.q)))(n)) return false; }
  if (f.view === "archive") { if (!n.archived) return false; }
  else if (n.archived) return false;
  if (f.view === "pinned" && !n.pinned) return false;
  if (f.view === "journal" && !n.daily) return false;
  if (f.folder && !(n.folder === f.folder || (n.folder || "").startsWith(f.folder + "/"))) return false;
  if (f.tag && !(n.tags || []).some((t) => t === f.tag || t.startsWith(f.tag + "/"))) return false;
  if (f.color && n.color !== f.color) return false;
  if (f.has === "tasks" && !tasksOf(n).total) return false;
  if (f.has === "open" && !(tasksOf(n).total > tasksOf(n).done)) return false;
  if (f.has === "att" && !(n.atts || []).length) return false;
  if (f.has === "locked" && !n.locked) return false;
  return true;
}
// Full-text search over title, tags and (unlocked) text; all words must match.
// (Cached per note since round 5, see notecache.js.)
export const searchScore = cachedScore;
export function sortNotes(list, sort) {
  const by = { updated: (a, b) => b.updated - a.updated, created: (a, b) => b.created - a.created, title: (a, b) => noteTitle(a).localeCompare(noteTitle(b), undefined, { numeric: true }) }[sort] || ((a, b) => b.updated - a.updated);
  return list.sort((a, b) => (b.pinned - a.pinned) || by(a, b));
}

export function notesPage(params, query) {
  const f = {
    view: query.view || "", folder: query.folder || "", tag: query.tag || "", color: query.color || "", has: query.has || "", smart: query.smart || "",
    q: query.q || "",
  };
  const id = params.id || null;
  if (V && V.root.isConnected) { V.update(f, id, query); return; }
  if (V) V.destroy();
  V = build(f, id);
  return V.root;
}
export const notesMounted = () => V && V.root.isConnected;

function build(filter, openId) {
  let f = filter, curId = openId, lastQuery = {};
  const root = h("div.notes-layout", { dataset: { pane: curId ? "editor" : "list" } });
  const folders = h("nav.folder-pane", { "aria-label": "Folders and tags" });
  const listPane = h("section.list-pane", { "aria-label": "Notes" });
  const edPane = h("section.editor-pane", { "aria-label": "Editor" });
  root.append(folders, listPane, edPane);

  /* ---------------- folders pane */
  const drawFolders = () => {
    const all = liveNotes();
    // one pass over the notes for every count (was one filter per folder / view)
    const c = { all: 0, pinned: 0, daily: 0, archived: 0, trashed: 0, folders: new Map() };
    for (const n of state.notes.values()) {
      if (n.trashed) { c.trashed++; continue; }
      if (n.daily) c.daily++;
      if (n.archived) { c.archived++; continue; }
      c.all++;
      if (n.pinned) c.pinned++;
      if (n.folder) { const parts = n.folder.split("/"); for (let i = 1; i <= parts.length; i++) { const k = parts.slice(0, i).join("/"); c.folders.set(k, (c.folders.get(k) || 0) + 1); } }
    }
    const link = (href, iconName, label, n, on, opts = {}) => {
      const a = h("a.fp-item", { href, class: on ? "on" : "", title: label }, h("span", { html: ico(iconName), style: "display:contents" }), h("span.grow.ellipsis", label), n != null ? h("span.fp-count", String(n)) : null);
      if (opts.menu) onContext(a, opts.menu);
      return a;
    };
    const isAll = !f.view && !f.folder && !f.tag && !f.color && !f.has && !f.smart;
    const tree = allFolders();
    const tags = allTags();
    folders.replaceChildren(
      link("#/notes", "note", "All notes", c.all, isAll),
      link("#/notes?view=pinned", "pin", "Pinned", c.pinned, f.view === "pinned"),
      link("#/journal", "book", "Journal", c.daily, f.view === "journal"),
      h("div.fp-head", h("span.grow", "Folders"), ibtn("add", "New folder", newFolder, "sm")),
      ...(tree.length ? tree.map((name) => {
        const depth = name.split("/").length - 1;
        const a = link("#/notes?folder=" + encodeURIComponent(name), "folder", name.split("/").pop(), c.folders.get(name) || 0, f.folder === name,
          { menu: (e) => menu(e, [
            { label: "Rename folder", icon: "edit", onclick: () => renameFolder(name) },
            { label: "New subfolder", icon: "add", onclick: () => newFolder(name + "/") },
            { label: "Delete folder (keeps notes)", icon: "delete", danger: true, onclick: () => deleteFolder(name) },
          ]) });
        a.style.paddingLeft = 12 + depth * 14 + "px";
        a.dataset.folder = name;
        a.addEventListener("dragover", (e) => { e.preventDefault(); a.classList.add("drop"); });
        a.addEventListener("dragleave", () => a.classList.remove("drop"));
        a.addEventListener("drop", async (e) => {
          e.preventDefault(); a.classList.remove("drop");
          const nid = e.dataTransfer.getData("text/x-freenote");
          const n = state.notes.get(nid);
          if (n) { n.folder = name; await saveNote(n, { touch: false }); toast(`Moved to ${name}.`); }
        });
        return a;
      }) : [h("p.small.muted.fp-empty", "No folders yet.")]),
      h("div.fp-head", h("span.grow", "Smart folders"), ibtn("add", "New smart folder (saved search)", () => saveSmartFolder(f.q || search.value).then((sf) => sf && go("#/notes?smart=" + sf.id)), "sm")),
      ...(state.smart.length ? state.smart.map((sf) => {
        const fn = queryMatcher(sf.q);
        return link("#/notes?smart=" + sf.id, "smart", sf.name, all.filter((n) => fn(n)).length, f.smart === sf.id, { menu: (e) => menu(e, [
          { label: "Edit smart folder", icon: "edit", onclick: () => editSmartFolder(sf) },
          { label: "Open as board", icon: "board", onclick: () => go("#/kanban?smart=" + sf.id) },
        ]) });
      }) : [h("p.small.muted.fp-empty", "Search, then save it here.")]),
      tags.length ? h("div.fp-head", h("span.grow", "Tags"), h("a.small.fp-more", { href: "#/tags" }, "Manage")) : null,
      tags.length ? h("div.fp-tags", tags.map(([t, n]) => h("a.chip.small", { href: "#/notes?tag=" + encodeURIComponent(t), class: f.tag === t ? "on" : "", title: plural(n, "note") }, "#" + t))) : null,
      h("div.fp-head", h("span.grow", "Colours")),
      h("div.fp-colors", COLORS.slice(1).map(([c, label]) => h("a.color-dot", { href: f.color === c ? "#/notes" : "#/notes?color=" + c, title: label, "aria-label": label + " notes", dataset: { color: c }, class: f.color === c ? "on" : "" }))),
      h("div.fp-sep"),
      link("#/db", "database", "Databases", state.collections.length || null, false),
      link("#/canvas", "canvas", "Canvases", state.canvases.length || null, false),
      link("#/kanban" + (f.tag ? "?tag=" + encodeURIComponent(f.tag) : f.folder ? "?folder=" + encodeURIComponent(f.folder) : ""), "board", "Notes board", null, false),
      h("div.fp-sep"),
      link("#/habits", "fire", "Habits & mood", null, false),
      link("#/focus", "timer", "Focus timer", null, false),
      link("#/review", "review", "Weekly review", null, false),
      link("#/cards", "cards", "Flashcards", null, false),
      link("#/sync", "sync", "Sync & move", null, false),
      h("div.fp-sep"),
      link("#/notes?view=archive", "archive", "Archive", c.archived, f.view === "archive"),
      link("#/notes?view=trash", "delete", "Trash", c.trashed, f.view === "trash"),
    );
  };

  /* ---------------- list pane */
  const search = h("input.input", { type: "search", placeholder: "Search notes", "aria-label": "Search notes", value: f.q, id: "notes-search", autocomplete: "off" });
  // A list of links (role=list), the open note marked aria-current; ↑/↓ (or j/k), Home/End move between notes.
  const listEl = h("div.note-list", { role: "list", "aria-label": "Notes" });
  const titleEl = h("h1.list-title.ellipsis");
  const countEl = h("span.small.muted");
  const sortBtn = ibtn("sort", "Sort & filter", (e) => menu(e, [
    ...SORTS.map(([v, l]) => ({ label: (prefs.get("sort", "updated") === v ? "✓ " : "   ") + l, onclick: () => { prefs.set("sort", v); drawList(); } })),
    "-",
    ...[["", "All notes"], ["tasks", "With checklists"], ["open", "With unchecked items"], ["att", "With attachments"], ["locked", "Locked"]].map(([v, l]) =>
      ({ label: (f.has === v ? "✓ " : "   ") + l, onclick: () => { f.has = v; drawList(); } })),
    "-",
    { label: (prefs.get("cards", false) ? "✓ " : "   ") + "Card grid", onclick: () => { prefs.set("cards", !prefs.get("cards", false)); drawList(); } },
  ]));
  const newBtn = h("button.btn.primary.sm.new-note", { type: "button", onclick: () => createNote(), title: "New note (N)" }, h("span", { html: ico("add"), style: "display:contents" }), "New");
  const tplBtn = ibtn("template", "New from template (T)", () => createFromTemplate());
  const folderToggle = ibtn("folder", "Folders & tags", () => root.classList.toggle("show-folders"), "folder-toggle");
  const saveSearchBtn = ibtn("smart", "Save this search as a smart folder", () => saveSmartFolder(search.value).then((sf) => sf && go("#/notes?smart=" + sf.id)), "save-search");
  saveSearchBtn.hidden = !f.q;
  const moreBtn = ibtn("more", "More", (e) => menu(e, [
    { label: "Board view of these notes", icon: "board", onclick: () => go("#/kanban" + (f.tag ? "?tag=" + encodeURIComponent(f.tag) : f.folder ? "?folder=" + encodeURIComponent(f.folder) : f.smart ? "?smart=" + f.smart : "")) },
    { label: "Tag many notes…", icon: "tag", onclick: () => bulkTag(f.q || (f.folder ? "folder:" + JSON.stringify(f.folder) : f.tag ? "tag:" + f.tag : f.smart ? (state.smart.find((s) => s.id === f.smart) || {}).q || "" : "")) },
    { label: "Find duplicates", icon: "copy", onclick: duplicatesDialog },
    { label: "Manage tags", icon: "tag", onclick: () => go("#/tags") },
    f.smart ? { label: "Edit smart folder", icon: "smart", onclick: () => editSmartFolder(state.smart.find((s) => s.id === f.smart)) } : null,
    "-",
    { label: "Import notes (.md, .txt, Keep, .json, .ics)", icon: "upload", onclick: importDialog },
    { label: "Import a folder of Markdown files…", icon: "folder", onclick: () => import("./io.js").then((m) => m.importFolder()) },
    { label: "Print / save these notes as PDF…", icon: "print", onclick: () => import("./io.js").then((m) => m.printNotes(lastList || [], { title: titleEl.textContent || "Notes" })) },
    { label: "Export…", icon: "download", onclick: exportDialog },
    f.view === "trash" ? { label: "Empty trash", icon: "delete", danger: true, onclick: emptyTrash } : null,
    sampleNotes().length ? { label: "Remove sample notes", icon: "delete", onclick: removeSampleNotes } : { label: "Add sample notes", icon: "note", onclick: () => sampleNotebook({ open: true }) },
  ]));
  listPane.append(
    h("div.list-head", folderToggle, titleEl, countEl, h("span.grow"), sortBtn, moreBtn, tplBtn, newBtn),
    h("div.search.list-search", h("span", { html: ico("search"), style: "display:contents" }), search, saveSearchBtn),
    listEl);
  search.addEventListener("input", debounce(() => { f.q = search.value; saveSearchBtn.hidden = !f.q.trim(); drawList(); }, 120));
  search.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowDown") { e.preventDefault(); const first = listEl.querySelector(".note-item"); first && first.focus(); }
    if (e.key === "Enter") { const first = listEl.querySelector(".note-item"); if (first) go("#/note/" + first.dataset.id); }
    if (e.key === "Escape" && search.value) { e.stopPropagation(); search.value = ""; f.q = ""; drawList(); }
  });
  listEl.addEventListener("keydown", (e) => {
    const items = [...listEl.querySelectorAll(".note-item")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); e.stopPropagation(); if (!items[i + 1] && more()) { drawMore(); listEl.querySelectorAll(".note-item")[i + 1]?.focus(); return; } (items[i + 1] || items[0])?.focus(); }
    else if (e.key === "Home" && i >= 0) { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End" && i >= 0) { e.preventDefault(); while (more()) drawMore(); const all = listEl.querySelectorAll(".note-item"); all[all.length - 1]?.focus(); }
    else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); e.stopPropagation(); if (i <= 0) search.focus(); else items[i - 1].focus(); }
    else if (e.key === "Delete" && i >= 0) { e.stopPropagation(); const n = state.notes.get(items[i].dataset.id); if (n && !n.trashed) { trash(n); (items[i + 1] || items[i - 1])?.focus(); } }
  });

  const noteItem = (n) => {
    const plain = n.locked ? "" : previewOf(n);
    const ts = n.locked ? { total: 0 } : tasksOf(n);
    const cards = prefs.get("cards", false);
    const el = h("a.note-item", { href: "#/note/" + n.id, role: "listitem", "aria-current": n.id === curId ? "page" : null, class: n.id === curId ? "on" : "", dataset: { id: n.id, color: n.color || "" }, draggable: "true" },
      h("div.ni-top", n.pinned ? h("span.ni-pin", { html: ico("pin"), title: "Pinned" }) : null, n.locked ? h("span.ni-lock", { html: ico(unlocked.has(n.id) ? "unlock" : "lock"), title: "Locked" }) : null,
        h("span.ni-title.ellipsis", highlight(noteTitle(n), f.q)), h("span.ni-date.small.muted", fmt.ago(n.updated))),
      h("div.ni-snippet.small", n.locked ? h("em.muted", "Locked") : highlight(snippet(plain.replace(noteTitle(n), "").trim() || plain, f.q, cards ? 260 : 120), f.q)),
      (ts.total || (n.tags || []).length || n.folder || (n.atts || []).length) ? h("div.ni-meta.small",
        ts.total ? h("span.ni-tasks", { class: ts.done === ts.total ? "all" : "" }, h("span", { html: ico("checkbox"), style: "display:contents" }), `${ts.done}/${ts.total}`) : null,
        (n.atts || []).length ? h("span", { html: ico("image"), title: plural(n.atts.length, "attachment") }) : null,
        n.folder && !f.folder ? h("span.ni-folder.ellipsis", n.folder) : null,
        (n.tags || []).slice(0, 3).map((t) => h("span.ni-tag", "#" + t))) : null);
    el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-freenote", n.id); e.dataTransfer.effectAllowed = "move"; });
    el.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); go("#/note/" + n.id); });
    onContext(el, (e) => noteMenu(e, n));
    if (n.trashed) return el;
    return swipeable(el, {
      right: { label: n.pinned ? "Unpin" : "Pin", icon: "pin", run: async () => { n.pinned = !n.pinned; await saveNote(n, { touch: false }); } },
      left: { label: "Trash", icon: "delete", run: () => trash(n) },
    });
  };
  const drawList = () => {
    let list = liveNotes().concat(f.view === "trash" ? [...state.notes.values()].filter((n) => n.trashed) : []).filter((n) => matches(n, f));
    if (f.q && hasOperators(parseQuery(f.q))) {
      // search language: tag: folder: is: has: before: "phrase" -word …
      const m = queryMatcher(f.q), words = parseQuery(f.q).words.join(" ");
      list = list.filter(m).map((n) => [n, words ? searchScore(n, words) || 1 : 1]).sort((a, b) => b[1] - a[1] || b[0].updated - a[0].updated).map((x) => x[0]);
    } else if (f.q) list = searchNotes(list, f.q.replace(/\btag:/g, "#"));
    else if (f.view === "trash") list.sort((a, b) => b.trashed - a.trashed);
    else if (f.view === "journal") list.sort((a, b) => (b.daily || "").localeCompare(a.daily || ""));
    else sortNotes(list, prefs.get("sort", "updated"));
    titleEl.textContent = filterLabel(f) + (f.has ? " · filtered" : "");
    countEl.textContent = String(list.length);
    listEl.classList.toggle("cards", prefs.get("cards", false));
    // Render a first page and add more as the list scrolls (5,000 notes used to
    // build 600 rows on every save; now ~60, and every note is reachable).
    const keep = listEl.childElementCount && lastList ? shown : 0;
    lastList = list;
    shown = Math.min(list.length, Math.max(PAGE, keep));
    const nodes = list.slice(0, shown).map(noteItem);
    if (!list.length) {
      nodes.push(f.q ? emptyState("search", "No matches", `Nothing found for “${f.q}”.`, searchHelp()) :
        f.view === "trash" ? emptyState("delete", "Trash is empty", "Deleted notes stay here for 30 days.") :
        f.view === "archive" ? emptyState("archive", "Nothing archived", "Archive notes you want to keep but not see every day.") :
        f.folder || f.tag || f.color || f.smart || f.view ? emptyState("note", "No notes here yet", f.smart ? "Nothing matches this smart folder's search yet." : "Notes you add here show up in this list.", btn("add", "New note", () => createNote(), "primary")) :
        emptyState("note", "Your notes live here", "Write something — it stays on this device, works offline and is never uploaded.",
          h("div.stack.center", h("div.row.wrap.center", btn("add", "New note", () => createNote(), "primary"), btn("template", "From a template", () => createFromTemplate(), "ghost"),
            btn("upload", "Import", importDialog, "ghost"), !sampleNotes().length ? btn("note", "Add sample notes", () => sampleNotebook({ open: true }), "ghost") : null), emptyTips())));
    }
    if (f.view === "trash" && list.length) nodes.unshift(h("div.trash-note.small.muted", "Notes in the trash are deleted for good after 30 days.", h("button.btn.ghost.sm", { type: "button", onclick: emptyTrash }, "Empty trash")));
    const top = listEl.scrollTop;
    listEl.replaceChildren(...nodes, sentinel);
    if (top) listEl.scrollTop = top;
    sentinel.hidden = !more();
  };
  const PAGE = 60;
  let shown = 0, lastList = null;
  const more = () => !!lastList && shown < lastList.length;
  const drawMore = () => {
    if (!more()) return;
    const next = lastList.slice(shown, shown + PAGE);
    shown += next.length;
    sentinel.before(...next.map(noteItem));
    sentinel.hidden = !more();
  };
  const sentinel = h("div.list-more", { "aria-hidden": "true" });
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) drawMore(); }, { root: null, rootMargin: "800px" }) : null;
  if (io) io.observe(sentinel); else sentinel.append(h("button.btn.ghost.sm", { type: "button", onclick: drawMore }, "Show more"));

  /* ---------------- editor pane */
  const drawEditor = () => {
    const n = curId && state.notes.get(curId);
    if (!n) {
      if (currentEditor()) currentEditor().destroy();
      edPane.replaceChildren(h("div.editor-empty", emptyState("edit", "Pick a note or start a new one", "Press N for a new note, / to search, T for templates.",
        h("div.row.wrap.center", btn("add", "New note", () => createNote(), "primary"), btn("template", "From template", () => createFromTemplate(), "ghost"), btn("book", "Today's journal", () => go("#/journal/" + todayYmd()), "ghost")))));
      return;
    }
    const narrow = matchMedia("(max-width: 760px)").matches;
    edPane.replaceChildren(noteEditor(n, { onBack: narrow || device.form === "tv" ? () => go(backHref()) : null }));
  };
  const backHref = () => {
    const q = new URLSearchParams();
    for (const k of ["view", "folder", "tag", "color", "smart"]) if (f[k]) q.set(k, f[k]);
    if (f.view === "journal") return "#/journal";
    return "#/notes" + (q.toString() ? "?" + q : "");
  };

  /* ---------------- actions */
  async function createNote(fields = {}) {
    const n = newNote({ folder: f.folder || "", manualTags: f.tag ? [f.tag] : [], color: f.color || "", ...fields });
    await saveNote(n);
    go("#/note/" + n.id);
    setTimeout(() => { const ed = currentEditor(); if (ed && ed.note === n) { if (fields.cursor != null) ed.focusBody(fields.cursor); else ed.focus(); } }, 60);
    return n;
  }
  async function createFromTemplate() {
    const t = await pickTemplate();
    if (!t) return;
    const x = await fillAsync(t);
    if (!x) return;
    createNote({ title: x.title, body: x.body, cursor: x.cursor });
  }
  async function trash(n) {
    await trashNote(n);
    if (n.id === curId) go(backHref());
    toast("Moved to trash.", { action: "Undo", onAction: () => restoreNote(n) });
  }
  function noteMenu(e, n) {
    if (n.trashed) return menu(e, [
      { label: "Restore", icon: "history", onclick: () => restoreNote(n).then(() => toast("Restored.")) },
      { label: "Delete forever", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete forever?", `"${noteTitle(n)}" and its attachments will be gone for good.`, "Delete", true)) { await deleteNoteForever(n); if (n.id === curId) go(backHref()); } } },
    ]);
    menu(e, [
      { label: n.pinned ? "Unpin" : "Pin", icon: "pin", onclick: async () => { n.pinned = !n.pinned; await saveNote(n, { touch: false }); } },
      { label: "Move to folder…", icon: "folder", onclick: () => moveToFolder(n) },
      { label: n.archived ? "Unarchive" : "Archive", icon: "archive", onclick: async () => { n.archived = !n.archived; await saveNote(n, { touch: false }); } },
      { label: "Download .md", icon: "download", onclick: () => exportNoteMd(n) },
      "-",
      { label: "Move to trash", icon: "delete", danger: true, onclick: () => trash(n) },
    ]);
  }
  async function newFolder(prefix = "") {
    const name = (await promptDialog("New folder", { label: "Name (use / for subfolders)", value: typeof prefix === "string" ? prefix : "", okLabel: "Create" }) || "").trim().replace(/\/+$/, "");
    if (!name) return;
    if (!state.folders.includes(name)) { state.folders.push(name); await saveMeta("folders"); }
    go("#/notes?folder=" + encodeURIComponent(name));
  }
  async function renameFolder(name) {
    const to = (await promptDialog("Rename folder", { value: name, okLabel: "Rename" }) || "").trim();
    if (!to || to === name) return;
    state.folders = state.folders.map((x) => x === name ? to : x.startsWith(name + "/") ? to + x.slice(name.length) : x);
    await saveMeta("folders");
    for (const n of state.notes.values()) if (n.folder === name || (n.folder || "").startsWith(name + "/")) { n.folder = to + n.folder.slice(name.length); await saveNote(n, { touch: false, quiet: true }); }
    go("#/notes?folder=" + encodeURIComponent(to));
    refresh();
  }
  async function deleteFolder(name) {
    if (!(await confirmDialog("Delete folder?", `The folder "${name}" is removed. Its notes stay, without a folder.`, "Delete folder", true))) return;
    state.folders = state.folders.filter((x) => x !== name && !x.startsWith(name + "/"));
    await saveMeta("folders");
    for (const n of state.notes.values()) if (n.folder === name || (n.folder || "").startsWith(name + "/")) { n.folder = ""; await saveNote(n, { touch: false, quiet: true }); }
    go("#/notes");
    refresh();
  }
  async function emptyTrash() {
    const t = [...state.notes.values()].filter((n) => n.trashed);
    if (!t.length) return;
    if (!(await confirmDialog("Empty trash?", `${plural(t.length, "note")} will be deleted for good.`, "Empty trash", true))) return;
    for (const n of t) await deleteNoteForever(n);
    toast("Trash emptied.");
  }

  const refresh = debounce(() => { if (!root.isConnected) return; drawFolders(); drawList(); }, 60);
  const offs = [on("notes", refresh), on("unlocked", refresh), on("meta:smart", () => { f._sm = null; refresh(); })];
  const mq = matchMedia("(max-width: 760px)");
  const onMq = () => drawEditor();
  mq.addEventListener("change", onMq);

  const view = {
    root, createNote, createFromTemplate, focusSearch: () => { root.dataset.pane = "list"; search.focus(); search.select(); },
    update(nf, id, query) {
      const filterChanged = JSON.stringify(nf) !== JSON.stringify(lastQuery);
      // Opening a note keeps the current list filter.
      if (id == null || filterChanged && Object.values(nf).some(Boolean)) { f = { ...nf, has: f.has && !filterChanged ? f.has : nf.has }; search.value = f.q; saveSearchBtn.hidden = !f.q; }
      lastQuery = nf;
      const idChanged = id !== curId;
      curId = id;
      root.dataset.pane = curId ? "editor" : "list";
      root.classList.remove("show-folders");
      drawFolders(); drawList();
      if (idChanged || !edPane.firstChild) drawEditor();
      if (!id && currentEditor()) { currentEditor().destroy(); drawEditor(); }
    },
    destroy() { offs.forEach((x) => x()); mq.removeEventListener("change", onMq); io && io.disconnect(); },
  };
  lastQuery = filter;
  drawFolders(); drawList(); drawEditor();
  return view;
}
export const notesView = () => V;
