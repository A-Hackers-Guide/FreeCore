// Organising notes: tag manager (rename / merge / delete across every note),
// smart folders (saved searches), duplicates finder, bulk tagging and a
// Kanban board of notes for any tag or folder.
import { h, toast, dialog, confirmDialog, promptDialog, menu, uid, debounce, device } from "../core/core.js";
import { state, on, saveNote, saveMeta, noteTitle, liveNotes, allTags, allFolders, trashNote } from "./store.js";
import { stripMarkdown, previewText } from "./md.js";
import { parseQuery, matchQuery, findDuplicates } from "./search.js";
import { ico, ibtn, btn, go, emptyState, plural, snippet } from "./ui.js";
import { plainOf, tasksOf } from "./notecache.js";

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ------------------------------------------------------------ search glue */
const helpers = { title: noteTitle, text: plainOf, tasks: tasksOf }; // cached per note (notecache.js)
export const queryMatcher = (q) => { const p = parseQuery(q); return (n) => matchQuery(n, p, helpers); };

/* ----------------------------------------------------------- smart folders */
export async function saveSmartFolder(q, name) {
  q = String(q || "").trim();
  if (!q) { toast("Type a search first."); return null; }
  name = (name ?? (await promptDialog("Save search as a smart folder", { label: "Name", value: q.slice(0, 40), okLabel: "Save" })) ?? "").trim();
  if (!name) return null;
  const sf = { id: uid(), name, q, created: Date.now(), updated: Date.now() };
  state.smart = [...state.smart, sf];
  await saveMeta("smart");
  toast(`Smart folder “${name}” saved. It updates itself as your notes change.`);
  return sf;
}
export async function editSmartFolder(sf) {
  const name = h("input.input", { value: sf.name, "aria-label": "Name" });
  const q = h("input.input", { value: sf.q, "aria-label": "Search", spellcheck: "false" });
  const v = await dialog({ title: "Smart folder", body: h("div.stack", h("label.field", h("span", "Name"), name), h("label.field", h("span", "Search"), q), searchHelp()),
    actions: [{ label: "Delete", value: "delete", danger: true }, { label: "Cancel", value: null }, { label: "Save", value: "save", primary: true }] });
  if (v === "delete") { state.smart = state.smart.filter((x) => x.id !== sf.id); await saveMeta("smart"); go("#/notes"); return; }
  if (v !== "save") return;
  Object.assign(sf, { name: name.value.trim() || sf.name, q: q.value.trim() || sf.q, updated: Date.now() });
  state.smart = [...state.smart];
  await saveMeta("smart");
}
export function searchHelp() {
  return h("details.small.search-help", h("summary", "Search tips"),
    h("ul",
      h("li", h("code", "tag:work"), " or ", h("code", "#work"), " · ", h("code", "-tag:done")),
      h("li", h("code", "folder:Projects"), " · ", h("code", "color:blue")),
      h("li", h("code", "is:pinned"), " ", h("code", "is:journal"), " ", h("code", "is:untagged"), " ", h("code", "is:locked")),
      h("li", h("code", "has:tasks"), " ", h("code", "has:open"), " ", h("code", "has:attachment"), " ", h("code", "has:links")),
      h("li", h("code", "after:2026-01-01"), " ", h("code", "before:7d"), " ", h("code", "created:30d")),
      h("li", h("code", '"exact phrase"'), " · ", h("code", "-exclude"), " · ", h("code", "title:word"))));
}

/* ------------------------------------------------------------ tag manager */
function renameTagInBody(body, from, to) {
  // #from and #from/sub… (not inside words or URLs)
  const re = new RegExp("(^|[\\s(])#" + reEsc(from) + "(?=[/\\s).,;:!?]|$)", "gimu");
  return body.replace(re, (_, pre) => pre + (to ? "#" + to : from));
}
export async function renameTag(from, to) {
  to = String(to || "").replace(/^#/, "").trim().toLowerCase().replace(/\s+/g, "-");
  let n = 0;
  for (const note of liveNotes()) {
    if (!(note.tags || []).some((t) => t === from || t.startsWith(from + "/"))) continue;
    if (note.locked) { note.manualTags = (note.manualTags || []).map((t) => (t === from ? to : t.startsWith(from + "/") ? to + t.slice(from.length) : t)).filter(Boolean); note.tags = note.manualTags; }
    else {
      note.body = renameTagInBody(note.body || "", from, to);
      note.manualTags = (note.manualTags || []).map((t) => (t === from ? to : t.startsWith(from + "/") && to ? to + t.slice(from.length) : t)).filter(Boolean);
    }
    await saveNote(note, { touch: false, quiet: true });
    n++;
  }
  const { emit } = await import("./store.js");
  emit("notes");
  return n;
}
export function tagsPage() {
  const page = h("div.page.tags-page");
  const q = h("input.input", { type: "search", placeholder: "Filter tags", "aria-label": "Filter tags" });
  const list = h("div.tag-tree");
  const draw = () => {
    if (!page.isConnected && list.firstChild) return off();
    const tags = allTags();
    const f = q.value.trim().toLowerCase().replace(/^#/, "");
    const shown = tags.filter(([t]) => !f || t.includes(f));
    list.replaceChildren(...(shown.length ? shown.map(([t, n]) => {
      const depth = t.split("/").length - 1;
      return h("div.tag-row", { style: { paddingLeft: 8 + depth * 18 + "px" } },
        h("a.chip", { href: "#/notes?tag=" + encodeURIComponent(t) }, "#" + (depth ? t.split("/").pop() : t)),
        h("span.small.muted.grow", plural(n, "note")),
        btn(null, "Board", () => go("#/kanban?tag=" + encodeURIComponent(t)), "ghost sm"),
        ibtn("edit", "Rename or merge #" + t, async () => {
          const to = await promptDialog("Rename tag", { label: `New name for #${t} (an existing tag merges them)`, value: t, okLabel: "Rename" });
          if (to == null || !to.trim() || to.trim().replace(/^#/, "") === t) return;
          const c = await renameTag(t, to);
          toast(`Updated ${plural(c, "note")}.`);
        }, "sm"),
        ibtn("delete", "Remove #" + t + " from every note", async () => {
          if (!(await confirmDialog(`Remove #${t}?`, `The tag is removed from ${plural(n, "note")} (the word stays in the text, without the #). Notes aren't deleted.`, "Remove tag", true))) return;
          const c = await renameTag(t, "");
          toast(`Removed from ${plural(c, "note")}.`);
        }, "sm"));
    }) : [emptyState("tag", tags.length ? "No tags match" : "No tags yet", "Type #tag anywhere in a note, or use a note's ⋯ → Tags.")]));
  };
  q.addEventListener("input", debounce(draw, 100));
  const off = on("notes", debounce(draw, 80));
  page.append(h("div.page-head", h("h1", "Tags"), h("span.grow"), btn("tag", "Tag many notes…", () => bulkTag(), "ghost sm")),
    h("p.small.muted", "Rename a tag to merge it into another. Nested tags use a slash: #work/clients."), q, list);
  draw();
  return page;
}
// Add (or remove) a tag on every note matching a search.
export async function bulkTag(initialQuery = "") {
  const q = h("input.input", { value: initialQuery, placeholder: "Search, e.g. folder:Work has:tasks", "aria-label": "Notes to change", spellcheck: "false" });
  const tag = h("input.input", { placeholder: "#tag", "aria-label": "Tag" });
  const mode = h("select.input", { "aria-label": "Action" }, h("option", { value: "add" }, "Add tag"), h("option", { value: "remove" }, "Remove tag"));
  const count = h("p.small.muted");
  const upd = () => { const m = q.value.trim() ? queryMatcher(q.value) : () => true; count.textContent = plural(liveNotes().filter((n) => !n.coll && m(n)).length, "note") + " will change."; };
  q.addEventListener("input", debounce(upd, 120));
  upd();
  const v = await dialog({ title: "Tag many notes", body: h("div.stack", h("label.field", h("span", "Notes matching"), q), h("div.row", mode, tag), count, searchHelp()),
    actions: [{ label: "Cancel", value: null }, { label: "Apply", value: true, primary: true }] });
  if (!v) return;
  const t = tag.value.replace(/^#/, "").trim().toLowerCase();
  if (!t) { toast("Enter a tag."); return; }
  const m = q.value.trim() ? queryMatcher(q.value) : () => true;
  let c = 0;
  for (const n of liveNotes().filter((x) => !x.coll && m(x))) {
    const mt = new Set(n.manualTags || []);
    if (mode.value === "add") { if (mt.has(t)) continue; mt.add(t); }
    else { if (!mt.has(t) && !(n.tags || []).includes(t)) continue; mt.delete(t); if (!n.locked) n.body = renameTagInBody(n.body || "", t, ""); }
    n.manualTags = [...mt];
    if (n.locked) n.tags = n.manualTags;
    await saveNote(n, { touch: false, quiet: true });
    c++;
  }
  (await import("./store.js")).emit("notes");
  toast(`${mode.value === "add" ? "Tagged" : "Untagged"} ${plural(c, "note")}.`);
}

/* ----------------------------------------------------------- duplicates */
export async function duplicatesDialog() {
  const notes = liveNotes().filter((n) => !n.locked);
  const groups = findDuplicates(notes.map((n) => ({ id: n.id, title: noteTitle(n), text: stripMarkdown(n.body || "") })));
  const body = h("div.stack.dupes");
  const draw = () => body.replaceChildren(...(groups.length ? groups.map((g) => h("section.card.dupe-group",
    g.map((id) => state.notes.get(id)).filter((n) => n && !n.trashed).map((n) => h("div.row.dupe-row",
      h("a.grow", { href: "#/note/" + n.id, onclick: () => document.querySelector(".backdrop .btn.ghost")?.click() },
        h("b", noteTitle(n)), h("div.small.muted", `${fmtShort(n.updated)} · ${snippet(previewText(n.body || ""), "", 90)}`)),
      btn("delete", "Trash", async (e) => { await trashNote(n); e.currentTarget.closest(".dupe-row").remove(); toast("Moved to trash."); }, "ghost sm"))))) :
    [emptyState("done", "No duplicates found", "No notes share a title or have nearly the same text.")]));
  draw();
  await dialog({ title: `Possible duplicates (${groups.length})`, body, wide: true });
}
const fmtShort = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/* ----------------------------------------------------------- notes board */
// A Kanban board of notes for one tag or folder; each note's column is kept on the note (note.kb[boardKey]).
export function kanbanPage(query) {
  const key = query.tag ? "tag:" + query.tag : query.folder ? "folder:" + query.folder : query.smart ? "smart:" + query.smart : "all";
  const label = query.tag ? "#" + query.tag : query.folder ? query.folder : query.smart ? (state.smart.find((s) => s.id === query.smart) || {}).name || "Smart folder" : "All notes";
  const page = h("div.page.kanban-page");
  const body = h("div.kb-body");
  const cols = () => state.boards[key] || ["To do", "Doing", "Done"];
  const setCols = async (c) => { state.boards = { ...state.boards, [key]: c }; await saveMeta("boards"); };
  const inBoard = () => {
    let list = liveNotes().filter((n) => !n.archived && !n.coll);
    if (query.tag) list = list.filter((n) => (n.tags || []).some((t) => t === query.tag || t.startsWith(query.tag + "/")));
    else if (query.folder) list = list.filter((n) => n.folder === query.folder || (n.folder || "").startsWith(query.folder + "/"));
    else if (query.smart) { const sf = state.smart.find((s) => s.id === query.smart); if (sf) list = list.filter(queryMatcher(sf.q)); }
    return list.sort((a, b) => ((a.kbo || {})[key] ?? a.created) - ((b.kbo || {})[key] ?? b.created));
  };
  const colOf = (n) => { const c = (n.kb || {})[key]; return cols().includes(c) ? c : cols()[0]; };
  const setCol = async (n, c, order) => { n.kb = { ...(n.kb || {}), [key]: c }; if (order != null) n.kbo = { ...(n.kbo || {}), [key]: order }; await saveNote(n, { touch: false }); };
  const draw = () => {
    if (!page.isConnected && body.firstChild) return off();
    const notes = inBoard();
    const cs = cols();
    body.replaceChildren(h("div.kb-board", cs.map((c, ci) => {
      const mine = notes.filter((n) => colOf(n) === c);
      const col = h("section.kb-col", { dataset: { col: c }, "aria-label": c },
        h("div.kb-col-head", h("h2.group-title.grow", c, h("span.small.muted", " " + mine.length)),
          ibtn("more", "Column options", (e) => menu(e, [
            { label: "Rename column", icon: "edit", onclick: async () => { const to = ((await promptDialog("Rename column", { value: c })) || "").trim(); if (!to || cs.includes(to)) return; for (const n of notes) if (colOf(n) === c) await setCol(n, to); await setCols(cs.map((x) => (x === c ? to : x))); draw(); } },
            ci > 0 ? { label: "Move left", icon: "chevron", onclick: async () => { const a = cs.slice(); [a[ci - 1], a[ci]] = [a[ci], a[ci - 1]]; await setCols(a); draw(); } } : null,
            ci < cs.length - 1 ? { label: "Move right", icon: "chevron", onclick: async () => { const a = cs.slice(); [a[ci + 1], a[ci]] = [a[ci], a[ci + 1]]; await setCols(a); draw(); } } : null,
            cs.length > 1 ? { label: "Delete column (notes move to the first)", icon: "delete", danger: true, onclick: async () => { const rest = cs.filter((x) => x !== c); for (const n of notes) if (colOf(n) === c) await setCol(n, rest[0]); await setCols(rest); draw(); } } : null,
          ]), "sm")),
        h("div.kb-cards", mine.map((n) => {
          const card = h("article.kb-card", { draggable: device.touch ? null : "true", tabindex: "0", dataset: { id: n.id, color: n.color || "" } },
            h("a.kb-title", { href: "#/note/" + n.id }, noteTitle(n)),
            n.locked ? null : h("p.small.muted.kb-snip", snippet(previewText(n.body || "").replace(noteTitle(n), ""), "", 90)),
            h("div.kb-move", ci > 0 ? h("button.btn.ghost.sm", { type: "button", "aria-label": "Move to " + cs[ci - 1], onclick: () => setCol(n, cs[ci - 1]).then(draw) }, "←") : null,
              ci < cs.length - 1 ? h("button.btn.ghost.sm", { type: "button", "aria-label": "Move to " + cs[ci + 1], onclick: () => setCol(n, cs[ci + 1]).then(draw) }, "→") : null));
          card.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-fn-kb", n.id); e.dataTransfer.effectAllowed = "move"; });
          card.addEventListener("keydown", (e) => {
            if (e.key === "Enter") go("#/note/" + n.id);
            else if (e.key === "ArrowRight" && e.shiftKey && ci < cs.length - 1) { e.preventDefault(); setCol(n, cs[ci + 1]).then(draw); }
            else if (e.key === "ArrowLeft" && e.shiftKey && ci > 0) { e.preventDefault(); setCol(n, cs[ci - 1]).then(draw); }
          });
          return card;
        }), mine.length ? null : h("p.small.muted.board-empty", "Drag notes here.")),
        h("button.btn.ghost.sm.kb-add", { type: "button", onclick: async () => {
          const title = ((await promptDialog("New note in " + c, { okLabel: "Add" })) || "").trim();
          if (!title) return;
          const { newNote } = await import("./store.js");
          const n = newNote({ title, folder: query.folder || "", manualTags: query.tag ? [query.tag] : [] });
          n.kb = { [key]: c };
          await saveNote(n);
        } }, h("span", { html: ico("add"), style: "display:contents" }), "Add note"));
      col.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-fn-kb")) { e.preventDefault(); col.classList.add("drop"); } });
      col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drop"); });
      col.addEventListener("drop", async (e) => {
        col.classList.remove("drop");
        const n = state.notes.get(e.dataTransfer.getData("text/x-fn-kb"));
        if (!n) return;
        e.preventDefault();
        // drop position → order between neighbours
        const cards = [...col.querySelectorAll(".kb-card")].filter((x) => x.dataset.id !== n.id);
        const after = cards.find((x) => e.clientY < x.getBoundingClientRect().top + x.offsetHeight / 2);
        const ord = (el) => { const m = state.notes.get(el.dataset.id); return (m.kbo || {})[key] ?? m.created; };
        let order;
        if (!after) order = cards.length ? ord(cards[cards.length - 1]) + 1000 : Date.now();
        else { const i = cards.indexOf(after); order = i > 0 ? (ord(cards[i - 1]) + ord(after)) / 2 : ord(after) - 1000; }
        await setCol(n, c, order);
        draw();
      });
      return col;
    }), h("button.kb-newcol.btn.ghost", { type: "button", onclick: async () => { const name = ((await promptDialog("New column", { okLabel: "Add" })) || "").trim(); if (name && !cs.includes(name)) { await setCols([...cs, name]); draw(); } } }, "+ Column")));
  };
  const off = on("notes", debounce(draw, 60));
  const pick = h("select.input.kb-pick", { "aria-label": "Board for", onchange: (e) => go("#/kanban?" + e.target.value) },
    h("option", { value: "", selected: key === "all" }, "All notes"),
    allTags().map(([t]) => h("option", { value: "tag=" + encodeURIComponent(t), selected: key === "tag:" + t }, "#" + t)),
    allFolders().map((f) => h("option", { value: "folder=" + encodeURIComponent(f), selected: key === "folder:" + f }, "📁 " + f)),
    state.smart.map((s) => h("option", { value: "smart=" + s.id, selected: key === "smart:" + s.id }, "★ " + s.name)));
  page.append(h("div.page-head", h("h1", "Board"), h("span.muted", label), h("span.grow"), pick), body);
  draw();
  return page;
}
