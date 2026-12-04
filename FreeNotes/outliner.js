// Outline mode for a note (Logseq / Workflowy style): every bullet is a block
// you can indent, outdent, move, collapse and reference. The note body stays
// plain Markdown ("- item" lines), so other views and exports keep working.
//
// Keys while editing a block: Enter new block · Shift+Enter new line ·
// Tab / Shift+Tab indent / outdent · Alt+↑/↓ move with children ·
// Ctrl+↑/↓ collapse / expand · Backspace on an empty block deletes it ·
// ↑/↓ at the first/last line go to the previous/next block · Esc stops editing.
import { h, toast, menu } from "../core/core.js";
import { parseOutline, serializeOutline, indentItem, outdentItem, moveItem, subtreeEnd, hasChildren, visibleIndices, withBlockId, blockIdOf } from "./outline.js";
import { ico } from "./ui.js";

export function outliner({ getBody, setBody, renderInline, note, hydrateLinks }) {
  let items = parseOutline(getBody());
  if (!items.length) items = [{ depth: 0, text: "" }];
  const folds = new Set(note.folds || []);
  let editing = -1;
  const root = h("div.outliner", { role: "tree", "aria-label": "Outline" });
  const ta = h("textarea.ol-input", { rows: 1, "aria-label": "Block text", spellcheck: "true" });

  const collapsedSet = () => new Set(items.map((it, i) => (folds.has(it.text) ? i : -1)).filter((i) => i >= 0));
  const commit = () => {
    setBody(serializeOutline(items));
    note.folds = [...folds].filter((t) => items.some((it) => it.text === t));
  };
  const grow = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };

  function draw(focusAt) {
    const vis = visibleIndices(items, collapsedSet());
    root.replaceChildren(...vis.map((i) => {
      const it = items[i];
      const kids = hasChildren(items, i);
      const closed = kids && folds.has(it.text);
      const bullet = h("button.ol-bullet", { type: "button", class: (kids ? "has-kids " : "") + (closed ? "closed" : ""), "aria-label": kids ? (closed ? "Expand" : "Collapse") : "Block menu", title: kids ? (closed ? "Expand (Ctrl+↓)" : "Collapse (Ctrl+↑)") : "Block options",
        onclick: (e) => { if (kids) toggleFold(i); else blockMenu(e, i); }, oncontextmenu: (e) => { e.preventDefault(); blockMenu(e, i); } });
      const row = h("div.ol-row", { role: "treeitem", "aria-level": String(it.depth + 1), "aria-expanded": kids ? String(!closed) : null, dataset: { i: String(i) }, style: { "--d": it.depth } }, bullet);
      if (i === editing) {
        ta.value = it.text;
        row.append(ta);
      } else {
        const view = h("div.ol-text.md", { html: it.text.trim() ? renderInline(it.text) : '<span class="muted">Empty block — click to write</span>', tabindex: "0" });
        view.addEventListener("click", (e) => { if (e.target.closest("a, input, button")) return; startEdit(i, "end"); });
        view.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); startEdit(i, "end"); } });
        row.append(view);
        if (closed) row.append(h("span.ol-more.small.muted", `${subtreeEnd(items, i) - i - 1} hidden`));
      }
      return row;
    }), h("button.btn.ghost.sm.ol-add", { type: "button", onclick: () => { items.push({ depth: 0, text: "" }); commit(); startEdit(items.length - 1, 0); } }, h("span", { html: ico("add"), style: "display:contents" }), "Add block"));
    hydrateLinks && hydrateLinks(root);
    if (editing >= 0) {
      requestAnimationFrame(() => {
        grow();
        ta.focus();
        if (focusAt === "end") ta.setSelectionRange(ta.value.length, ta.value.length);
        else if (typeof focusAt === "number") ta.setSelectionRange(focusAt, focusAt);
      });
    }
  }
  function startEdit(i, at = "end") { saveEditing(); editing = i; draw(at); }
  function saveEditing() {
    if (editing < 0 || !items[editing]) return;
    if (items[editing].text !== ta.value) {
      const was = items[editing].text;
      items[editing] = { ...items[editing], text: ta.value };
      if (folds.has(was)) { folds.delete(was); folds.add(ta.value); }
      commit();
    }
  }
  function toggleFold(i, force) {
    saveEditing();
    const t = items[i].text;
    const close = force ?? !folds.has(t);
    if (close) folds.add(t); else folds.delete(t);
    // editing a hidden block? stop editing
    if (close && editing > i && editing < subtreeEnd(items, i)) editing = i;
    commit();
    draw(editing >= 0 ? "end" : undefined);
  }
  async function blockMenu(e, i) {
    saveEditing();
    menu(e, [
      { label: "Copy block reference", icon: "link", onclick: async () => {
        const r = withBlockId(items[i].text);
        if (r.text !== items[i].text) { items[i] = { ...items[i], text: r.text }; commit(); draw(); }
        try { await navigator.clipboard.writeText(`((${r.id}))`); toast(`Copied ((${r.id})) — paste it in any note.`); } catch { toast(`Reference: ((${r.id}))`, { ms: 8000 }); }
      } },
      hasChildren(items, i) ? { label: folds.has(items[i].text) ? "Expand" : "Collapse", icon: "chevron", onclick: () => toggleFold(i) } : null,
      { label: "Expand all", icon: "chevron", onclick: () => { folds.clear(); commit(); draw(); } },
      { label: "Collapse all", icon: "chevron", onclick: () => { items.forEach((it, k) => { if (hasChildren(items, k)) folds.add(it.text); }); editing = -1; commit(); draw(); } },
      "-",
      { label: "Make it a to-do", icon: "checkbox", onclick: () => { const t = items[i].text; items[i] = { ...items[i], text: /^\[[ xX]\]\s/.test(t) ? t.replace(/^\[[ xX]\]\s/, "") : "[ ] " + t }; commit(); draw(); } },
      { label: "Move up", icon: "chevron", onclick: () => move(i, -1) },
      { label: "Move down", icon: "chevron", onclick: () => move(i, 1) },
      { label: "Delete block and children", icon: "delete", danger: true, onclick: () => { items.splice(i, subtreeEnd(items, i) - i); if (!items.length) items.push({ depth: 0, text: "" }); editing = -1; commit(); draw(); } },
    ]);
  }
  function move(i, dir) {
    saveEditing();
    const r = moveItem(items, i, dir);
    if (r.items === items) return;
    items = r.items;
    if (editing === i) editing = r.index;
    commit();
    draw(editing >= 0 ? ta.selectionStart : undefined);
  }

  ta.addEventListener("input", () => { grow(); items[editing] = { ...items[editing], text: ta.value }; commit(); });
  ta.addEventListener("blur", () => setTimeout(() => {
    if (document.activeElement === ta || !root.isConnected) return;
    if (root.contains(document.activeElement) || document.querySelector(".menu")) return;
    saveEditing(); editing = -1; draw();
  }, 120));
  ta.addEventListener("keydown", (e) => {
    const i = editing;
    const pos = ta.selectionStart, end = ta.selectionEnd, v = ta.value;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Enter" && !e.shiftKey && !mod && !e.isComposing) {
      e.preventDefault();
      const before = v.slice(0, pos), after = v.slice(end);
      const depth = items[i].depth;
      items[i] = { ...items[i], text: before };
      // A to-do continues as a to-do.
      const task = /^\[[ xX]\]\s/.test(before) ? "[ ] " : "";
      const insertAt = folds.has(before) ? subtreeEnd(items, i) : i + 1;
      const childDepth = hasChildren(items, i) && !folds.has(before) ? depth + 1 : depth;
      items.splice(insertAt, 0, { depth: pos === 0 && before === "" ? depth : childDepth, text: (after ? "" : task) + after });
      editing = insertAt;
      commit();
      draw(task && !after ? task.length : 0);
    } else if (e.key === "Tab") {
      e.preventDefault();
      saveEditing();
      items = e.shiftKey ? outdentItem(items, i) : indentItem(items, i);
      commit(); draw(pos);
    } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault(); move(i, e.key === "ArrowUp" ? -1 : 1);
    } else if (mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault(); if (hasChildren(items, i)) toggleFold(i, e.key === "ArrowUp");
    } else if (e.key === "Backspace" && pos === 0 && end === 0) {
      if (v === "" && items.length > 1) {
        e.preventDefault();
        // children move up a level
        const stop = subtreeEnd(items, i);
        for (let k = i + 1; k < stop; k++) items[k] = { ...items[k], depth: Math.max(0, items[k].depth - 1) };
        items.splice(i, 1);
        const vis = visibleIndices(items, collapsedSet());
        const prev = [...vis].reverse().find((k) => k < i);
        editing = prev ?? 0;
        commit(); draw("end");
      } else if (items[i].depth > 0) { e.preventDefault(); saveEditing(); items = outdentItem(items, i); commit(); draw(0); }
      else if (i > 0 && !hasChildren(items, i)) {
        // merge into the previous visible block
        e.preventDefault();
        const vis = visibleIndices(items, collapsedSet());
        const prev = [...vis].reverse().find((k) => k < i);
        if (prev == null) return;
        const at = items[prev].text.length;
        items[prev] = { ...items[prev], text: items[prev].text + v };
        items.splice(i, 1);
        editing = prev; commit(); draw(at);
      }
    } else if (e.key === "ArrowUp" && !v.slice(0, pos).includes("\n") && !e.shiftKey) {
      const vis = visibleIndices(items, collapsedSet());
      const prev = [...vis].reverse().find((k) => k < i);
      if (prev != null) { e.preventDefault(); startEdit(prev, Math.min(pos, items[prev].text.length)); }
    } else if (e.key === "ArrowDown" && !v.slice(end).includes("\n") && !e.shiftKey) {
      const vis = visibleIndices(items, collapsedSet());
      const next = vis.find((k) => k > i);
      if (next != null) { e.preventDefault(); startEdit(next, Math.min(pos, items[next].text.length)); }
    } else if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation(); saveEditing(); const was = editing; editing = -1; draw();
      root.querySelector(`.ol-row[data-i="${was}"] .ol-text`)?.focus();
    } else if (mod && e.key === "Enter") {
      e.preventDefault();
      const t = ta.value;
      ta.value = /^\[ \]\s/.test(t) ? t.replace(/^\[ \]/, "[x]") : /^\[[xX]\]\s/.test(t) ? t.replace(/^\[[xX]\]\s/, "") : "[ ] " + t;
      saveEditing(); draw("end");
    }
  });
  // Clicking a rendered checkbox toggles it.
  root.addEventListener("change", (e) => {
    const cb = e.target.closest('input[type="checkbox"]');
    const row = cb && cb.closest(".ol-row");
    if (!row) return;
    const i = +row.dataset.i;
    const t = items[i].text;
    items[i] = { ...items[i], text: /^\[[ ]\]/.test(t) ? t.replace(/^\[ \]/, "[x]") : t.replace(/^\[[xX]\]/, "[ ]") };
    commit(); draw();
  });
  draw();
  return {
    el: root,
    reload() { items = parseOutline(getBody()); if (!items.length) items = [{ depth: 0, text: "" }]; editing = -1; draw(); },
    focusFirst() { startEdit(Math.max(0, items.length - 1), "end"); },
    flush: saveEditing,
    blockId: (i) => blockIdOf(items[i]?.text || ""),
  };
}
