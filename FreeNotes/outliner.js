// Outline mode for a note (Logseq / Workflowy style): every bullet is a block
// you can indent, outdent, move, collapse and reference. The note body stays
// plain Markdown ("- item" lines), so other views and exports keep working.
//
// Keys while editing a block: Enter new block · Shift+Enter new line ·
// Tab / Shift+Tab indent / outdent · Alt+↑/↓ move with children ·
// Ctrl+↑/↓ collapse / expand · Backspace on an empty block deletes it ·
// ↑/↓ at the first/last line go to the previous/next block · Esc stops editing ·
// Alt+→ zooms into a block (only it and its children show, with breadcrumbs) ·
// Alt+← zooms back out one level.
import { h, toast, menu } from "../core/core.js";
import { parseOutline, serializeOutline, indentItem, outdentItem, moveItem, subtreeEnd, hasChildren, withBlockId, blockIdOf, ancestorsOf, zoomedIndices } from "./outline.js";
import { ico } from "./ui.js";

export function outliner({ getBody, setBody, renderInline, note, hydrateLinks }) {
  let items = parseOutline(getBody());
  if (!items.length) items = [{ depth: 0, text: "" }];
  const folds = new Set(note.folds || []);
  let editing = -1;
  let zoom = -1; // index of the block we're zoomed into (-1 = whole note)
  const root = h("div.outliner", { role: "tree", "aria-label": "Outline" });
  const zoomDepth = () => (zoom >= 0 && items[zoom] ? items[zoom].depth + 1 : 0);
  const shown = () => zoomedIndices(items, zoom, collapsedSet());
  const ta = h("textarea.ol-input", { rows: 1, "aria-label": "Block text", spellcheck: "true" });

  const collapsedSet = () => new Set(items.map((it, i) => (folds.has(it.text) ? i : -1)).filter((i) => i >= 0));
  const commit = () => {
    setBody(serializeOutline(items));
    note.folds = [...folds].filter((t) => items.some((it) => it.text === t));
  };
  const grow = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };

  function draw(focusAt) {
    if (zoom >= items.length) zoom = -1;
    const vis = shown();
    const crumbs = zoom >= 0 ? h("nav.ol-crumbs", { "aria-label": "Zoomed into a block" },
      h("button.btn.ghost.sm", { type: "button", onclick: () => setZoom(-1) }, "Whole note"),
      ...ancestorsOf(items, zoom).map((k) => [h("span.muted", "›"), h("button.btn.ghost.sm", { type: "button", onclick: () => setZoom(k) }, plainLabel(items[k].text))]).flat(),
      h("span.muted", "›"), h("b.ol-zoomtitle", { html: renderInline(items[zoom].text.split("\n")[0]) || "Untitled block" })) : null;
    root.replaceChildren(...(crumbs ? [crumbs] : []), ...vis.map((i) => {
      const it = items[i];
      const kids = hasChildren(items, i);
      const closed = kids && folds.has(it.text);
      const bullet = h("button.ol-bullet", { type: "button", class: (kids ? "has-kids " : "") + (closed ? "closed" : ""), "aria-label": kids ? (closed ? "Expand" : "Collapse") : "Block menu", title: kids ? (closed ? "Expand (Ctrl+↓)" : "Collapse (Ctrl+↑)") : "Block options",
        onclick: (e) => { if (kids) toggleFold(i); else blockMenu(e, i); }, oncontextmenu: (e) => { e.preventDefault(); blockMenu(e, i); } });
      const row = h("div.ol-row", { role: "treeitem", "aria-level": String(it.depth + 1 - zoomDepth()), "aria-expanded": kids ? String(!closed) : null, dataset: { i: String(i) }, style: { "--d": it.depth - zoomDepth() } }, bullet);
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
    }), h("button.btn.ghost.sm.ol-add", { type: "button", onclick: () => {
      if (zoom >= 0) { const at = subtreeEnd(items, zoom); items.splice(at, 0, { depth: zoomDepth(), text: "" }); commit(); startEdit(at, 0); return; }
      items.push({ depth: 0, text: "" }); commit(); startEdit(items.length - 1, 0); } }, h("span", { html: ico("add"), style: "display:contents" }), "Add block"));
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
  const plainLabel = (t) => { const s = String(t || "").split("\n")[0].replace(/\s\^[a-z0-9-]+\s*$/i, "").replace(/[*_~=`#>\[\]]/g, "").trim(); return s.length > 28 ? s.slice(0, 27) + "…" : s || "Untitled"; };
  function setZoom(i) {
    saveEditing();
    zoom = i;
    if (zoom >= 0) { folds.delete(items[zoom].text); if (!hasChildren(items, zoom)) { items.splice(zoom + 1, 0, { depth: items[zoom].depth + 1, text: "" }); commit(); } }
    const first = shown()[0];
    editing = zoom >= 0 && first != null && !items[first].text ? first : -1;
    draw(editing >= 0 ? 0 : undefined);
    root.scrollIntoView?.({ block: "nearest" });
  }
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
      { label: "Zoom in (Alt+→)", icon: "zoomin", onclick: () => setZoom(i) },
      zoom >= 0 ? { label: "Zoom out (Alt+←)", icon: "zoomout", onclick: () => setZoom(ancestorsOf(items, zoom).pop() ?? -1) } : null,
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
    if (zoom >= 0 && (i === zoom || items[i].depth < zoomDepth())) return;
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
    if (e.isComposing || e.keyCode === 229) return; // IME candidate window owns the keys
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
    } else if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      if (e.key === "ArrowRight") setZoom(i); else if (zoom >= 0) setZoom(ancestorsOf(items, zoom).pop() ?? -1);
    } else if (e.key === "Tab") {
      e.preventDefault();
      saveEditing();
      if (e.shiftKey && zoom >= 0 && items[i].depth <= zoomDepth()) return;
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
        const vis = shown();
        const prev = [...vis].reverse().find((k) => k < i);
        editing = prev ?? (zoom >= 0 ? -1 : 0);
        commit(); draw("end");
      } else if (items[i].depth > zoomDepth()) { e.preventDefault(); saveEditing(); items = outdentItem(items, i); commit(); draw(0); }
      else if (i > 0 && !hasChildren(items, i)) {
        // merge into the previous visible block
        e.preventDefault();
        const vis = shown();
        const prev = [...vis].reverse().find((k) => k < i);
        if (prev == null) return;
        const at = items[prev].text.length;
        items[prev] = { ...items[prev], text: items[prev].text + v };
        items.splice(i, 1);
        editing = prev; commit(); draw(at);
      }
    } else if (e.key === "ArrowUp" && !v.slice(0, pos).includes("\n") && !e.shiftKey) {
      const vis = shown();
      const prev = [...vis].reverse().find((k) => k < i);
      if (prev != null) { e.preventDefault(); startEdit(prev, Math.min(pos, items[prev].text.length)); }
    } else if (e.key === "ArrowDown" && !v.slice(end).includes("\n") && !e.shiftKey) {
      const vis = shown();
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
    reload() { items = parseOutline(getBody()); if (!items.length) items = [{ depth: 0, text: "" }]; editing = -1; zoom = -1; draw(); },
    zoomOut() { if (zoom >= 0) { setZoom(-1); return true; } return false; },
    focusFirst() { startEdit(Math.max(0, items.length - 1), "end"); },
    flush: saveEditing,
    blockId: (i) => blockIdOf(items[i]?.text || ""),
  };
}
