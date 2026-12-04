// Canvas: an infinite whiteboard (like Obsidian Canvas / Miro, all on this
// device). Text cards, sticky notes, note cards that open a real note, and
// arrows between them. Pan by dragging the background (or arrow keys), zoom
// with the wheel / pinch / + −, double-click to add a card, drag the dot on a
// card's edge onto another card to connect them. Round 4: groups (frames that
// move their cards along), link cards, JSON Canvas (.canvas, Obsidian's open
// format) import/export and export as an SVG or PNG picture.
import { h, toast, menu, uid, confirmDialog, promptDialog, dialog, device, debounce, pickFiles, downloadBlob } from "../core/core.js";
import { groupMembers, boundsOf, toJSONCanvas, fromJSONCanvas, canvasSVG, safeColor } from "./canvascore.js";
import { state, saveMeta, noteTitle, liveNotes, newNote, saveNote, on } from "./store.js";
import { stripMarkdown } from "./md.js";
import { isWebUrl } from "./securecore.js";
import { renderNote } from "./editor.js";
import { isMine, markFor, remoteImagesFor } from "./trust.js";
import { ico, ibtn, btn, go, emptyState, plural } from "./ui.js";

const STICKY = ["#fff3a3", "#ffd6a5", "#caffbf", "#9bf6ff", "#bdb2ff", "#ffc6ff", "#fdffb6"];
const findCanvas = (id) => state.canvases.find((c) => c.id === id);
async function saveCanvas(c) { c.updated = Date.now(); state.canvases = state.canvases.map((x) => (x.id === c.id ? c : x)); await saveMeta("canvases"); }

export async function newCanvas(name) {
  name = name ?? (await promptDialog("New canvas", { label: "Name", value: "Untitled canvas", okLabel: "Create" }));
  if (name == null) return;
  const id = uid();
  const c = { id, mark: markFor(id), name: name.trim() || "Untitled canvas", items: [
    { id: uid(), type: "card", x: -150, y: -60, w: 300, h: 120, text: "## Welcome to your canvas\nDouble-click empty space to add a card. Drag the dot on a card's edge to another card to connect them." },
  ], edges: [], view: { x: 0, y: 0, z: 1 }, created: Date.now(), updated: Date.now() };
  state.canvases = [...state.canvases, c];
  await saveMeta("canvases");
  go("#/canvas/" + c.id);
}
// Import an Obsidian / JSON Canvas file as a new canvas. Notes are matched by title (file name).
export async function importCanvasFile(file) {
  if (!file) { const [f] = await pickFiles({ accept: ".canvas,.json,application/json", multiple: false }); if (!f) return; file = f; }
  if (file.size > 20 * 1024 * 1024) { toast("That canvas file is too big (over 20 MB)."); return; } // round 2
  let r;
  try {
    const byTitle = new Map(liveNotes().map((n) => [noteTitle(n).toLowerCase(), n.id]));
    r = fromJSONCanvas(await file.text(), { newId: uid, findNote: (path) => byTitle.get(path.split("/").pop().replace(/\.md$/i, "").toLowerCase()) || null });
  } catch (e) { toast("Couldn't read that canvas: " + e.message); return; }
  const c = { id: uid(), name: file.name.replace(/\.(canvas|json)$/i, "") || "Imported canvas", items: r.items, edges: r.edges, view: { x: 0, y: 0, z: 1 }, created: Date.now(), updated: Date.now() };
  state.canvases = [...state.canvases, c];
  await saveMeta("canvases");
  toast(`Imported ${plural(r.items.length, "card")}${r.missing.length ? ` · ${plural(r.missing.length, "file")} not found here (kept as links)` : ""}.`);
  go("#/canvas/" + c.id);
}
export function canvasesPage() {
  return h("div.page.canvas-list",
    h("div.page-head", h("h1", "Canvases"), h("span.grow"), btn("upload", "Import .canvas", () => importCanvasFile(), "ghost sm"), btn("add", "New canvas", () => newCanvas(), "primary sm")),
    h("p.small.muted", "Spread out ideas, notes and sticky notes on an endless board and connect them with arrows. Saved on this device."),
    state.canvases.length ? h("div.db-cards", state.canvases.map((c) => h("a.card.db-card", { href: "#/canvas/" + c.id },
      h("span.db-ic", { html: ico("canvas") }), h("div", h("b", c.name), h("div.small.muted", `${plural(c.items.length, "card")} · ${plural(c.edges.length, "arrow")}`))))) :
      emptyState("canvas", "No canvases yet", "Start a board for a project, a mind map or a mood board.", btn("add", "New canvas", () => newCanvas(), "primary")));
}

export function canvasPage(params) {
  const c = findCanvas(params.id);
  if (!c) return h("div.page", emptyState("canvas", "Canvas not found", "It may have been deleted.", h("a.btn.primary", { href: "#/canvas" }, "All canvases")));
  let { x: vx, y: vy, z: vz } = c.view || { x: 0, y: 0, z: 1 };
  let selected = null; // { kind: "item"|"edge", id }
  let editing = null;
  const vp = h("div.cv-viewport", { tabindex: "0", "data-nav": "off", "aria-label": "Canvas. Arrow keys pan, + and − zoom, N adds a card, Delete removes the selection." });
  const world = h("div.cv-world");
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "cv-edges");
  svg.innerHTML = `<defs><marker id="cv-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>`;
  const ghost = document.createElementNS(svgNS, "path");
  ghost.setAttribute("class", "cv-ghost");
  world.append(svg);
  vp.append(world);
  const zoomLbl = h("span.small.cv-zoom", "100%");
  const persist = debounce(() => saveCanvas(c), 400);
  const persistView = debounce(() => { c.view = { x: vx, y: vy, z: vz }; saveCanvas(c); }, 800);
  const applyView = () => { world.style.transform = `translate(${vx}px, ${vy}px) scale(${vz})`; zoomLbl.textContent = Math.round(vz * 100) + "%"; vp.style.setProperty("--z", vz); };
  const toWorld = (cx, cy) => { const r = vp.getBoundingClientRect(); return { x: (cx - r.left - vx) / vz, y: (cy - r.top - vy) / vz }; };
  const zoomAt = (f, cx, cy) => {
    const r = vp.getBoundingClientRect();
    cx = cx ?? r.left + r.width / 2; cy = cy ?? r.top + r.height / 2;
    const nz = Math.max(0.15, Math.min(3, vz * f));
    const px = cx - r.left, py = cy - r.top;
    vx = px - (px - vx) * (nz / vz); vy = py - (py - vy) * (nz / vz); vz = nz;
    applyView(); persistView();
  };
  const fit = () => {
    if (!c.items.length) { vx = vp.clientWidth / 2; vy = vp.clientHeight / 2; vz = 1; applyView(); return; }
    const minX = Math.min(...c.items.map((i) => i.x)), minY = Math.min(...c.items.map((i) => i.y));
    const maxX = Math.max(...c.items.map((i) => i.x + i.w)), maxY = Math.max(...c.items.map((i) => i.y + i.h));
    const W = vp.clientWidth || 800, H = vp.clientHeight || 600;
    vz = Math.max(0.15, Math.min(1.5, Math.min((W - 60) / (maxX - minX || 1), (H - 60) / (maxY - minY || 1))));
    vx = W / 2 - ((minX + maxX) / 2) * vz; vy = H / 2 - ((minY + maxY) / 2) * vz;
    applyView(); persistView();
  };

  /* ---- items */
  const els = new Map();
  const itemText = (it) => {
    if (it.type === "note") {
      const n = state.notes.get(it.noteId);
      if (!n) return '<p class="muted">Note not found (deleted?)</p>';
      return `<h3>${escape(noteTitle(n))}</h3>` + (n.locked ? '<p class="muted">Locked</p>' : renderNote((n.body || "").slice(0, 1500), { readOnly: true, lines: false, note: n }).html);
    }
    if (it.type === "group") return "";
    if (it.type === "link") {
      if (!it.url) return '<p class="muted">Double-click to add a link</p>';
      let host = it.url; try { host = new URL(it.url).hostname.replace(/^www\./, ""); } catch {}
      // Round 7: canvases also arrive from backups / other devices; only web links become links
      if (!isWebUrl(it.url)) return `<p>${escape(it.title || it.url)}</p>`;
      return `<p class="cv-linkhost">${escape(host)}</p><p><a href="${escape(it.url)}" target="_blank" rel="noopener noreferrer">${escape(it.title || it.url)}</a></p>`;
    }
    return it.text ? renderNote(it.text, { readOnly: true, lines: false, remoteImages: remoteImagesFor(c) }).html : '<p class="muted">Double-click to write</p>';
  };
  const drawItem = (it) => {
    let el = els.get(it.id);
    if (!el) {
      el = h("div.cv-item", { tabindex: "-1", dataset: { id: it.id } },
        h("div.cv-body.md"),
        h("span.cv-handle", { title: "Drag onto another card to connect", "aria-hidden": "true" }),
        h("span.cv-resize", { "aria-hidden": "true" }));
      world.append(el);
      els.set(it.id, el);
    }
    el.className = "cv-item cv-" + it.type + (selected && selected.kind === "item" && selected.id === it.id ? " sel" : "");
    const col = safeColor(it.color);
    Object.assign(el.style, { left: it.x + "px", top: it.y + "px", width: it.w + "px", height: it.h + "px", background: it.type === "sticky" ? col || STICKY[0] : it.type === "group" ? "" : col || "", zIndex: it.type === "group" ? "0" : "" });
    el.style.setProperty("--gcol", it.type === "group" && col ? col : "");
    if (it.type === "group") {
      let lab = el.querySelector(".cv-glabel");
      if (!lab) { lab = h("div.cv-glabel", { title: "Double-click to rename the group" }); el.prepend(lab); }
      lab.textContent = it.label || "Group";
    }
    if (editing !== it.id) el.querySelector(".cv-body").innerHTML = itemText(it);
    return el;
  };
  const anchor = (a, b) => {
    // point on a's border toward b's centre
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const dx = bx - ax, dy = by - ay;
    if (!dx && !dy) return [ax, ay];
    const t = Math.min((a.w / 2) / Math.abs(dx || 1e-9), (a.h / 2) / Math.abs(dy || 1e-9));
    return [ax + dx * t, ay + dy * t];
  };
  const drawEdges = () => {
    [...svg.querySelectorAll("g.cv-edge")].forEach((g) => g.remove());
    const byId = new Map(c.items.map((i) => [i.id, i]));
    for (const e of c.edges) {
      const a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b) continue;
      const [x1, y1] = anchor(a, b), [x2, y2] = anchor(b, a);
      const g = document.createElementNS(svgNS, "g");
      g.setAttribute("class", "cv-edge" + (selected && selected.kind === "edge" && selected.id === e.id ? " sel" : ""));
      g.dataset.id = e.id;
      const hit = document.createElementNS(svgNS, "path");
      hit.setAttribute("d", `M${x1} ${y1} L${x2} ${y2}`);
      hit.setAttribute("class", "cv-hit");
      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", `M${x1} ${y1} L${x2} ${y2}`);
      p.setAttribute("marker-end", "url(#cv-arrow)");
      g.append(hit, p);
      if (e.label) {
        const t = document.createElementNS(svgNS, "text");
        t.setAttribute("x", (x1 + x2) / 2); t.setAttribute("y", (y1 + y2) / 2 - 6);
        t.textContent = e.label;
        g.append(t);
      }
      svg.append(g);
    }
    svg.append(ghost);
  };
  const drawAll = () => {
    const ids = new Set(c.items.map((i) => i.id));
    for (const [id, el] of els) if (!ids.has(id)) { el.remove(); els.delete(id); }
    c.items.forEach(drawItem);
    drawEdges();
  };
  const select = (sel) => { selected = sel; drawAll(); };
  const addItem = (type, at, extra = {}) => {
    const p = at || toWorld(vp.getBoundingClientRect().left + vp.clientWidth / 2, vp.getBoundingClientRect().top + vp.clientHeight / 2);
    const size = type === "sticky" ? [180, 160] : type === "note" ? [280, 220] : type === "group" ? [520, 360] : type === "link" ? [260, 100] : [260, 110];
    let x = Math.round(p.x - size[0] / 2), y = Math.round(p.y - size[1] / 2);
    // don't stack exactly on top of another card
    for (let i = 0; i < 40 && c.items.some((o) => Math.abs(o.x - x) < 24 && Math.abs(o.y - y) < 24); i++) { x += 30; y += 30; }
    const it = { id: uid(), type, x, y, w: size[0], h: size[1], text: "", ...(type === "sticky" ? { color: STICKY[c.items.filter((i) => i.type === "sticky").length % STICKY.length] } : {}), ...extra };
    c.items.push(it);
    persist();
    select({ kind: "item", id: it.id });
    if (type !== "note" && type !== "group") startEdit(it);
    return it;
  };
  // A group around the selected card (or an empty one in the middle of the view).
  const addGroup = async (at) => {
    const sel = selected && selected.kind === "item" ? c.items.find((i) => i.id === selected.id) : null;
    const label = await promptDialog("New group", { label: "Name", value: "Group", okLabel: "Create" });
    if (label == null) return;
    if (sel && sel.type !== "group") {
      const g = { id: uid(), type: "group", text: "", label: label.trim() || "Group", ...boundsOf([sel], 30) };
      c.items.unshift(g); persist(); select({ kind: "item", id: g.id });
    } else addItem("group", at, { label: label.trim() || "Group" });
  };
  const addNoteCard = async (at) => {
    const notes = liveNotes().filter((n) => !n.coll).sort((a, b) => b.updated - a.updated);
    const q = h("input.input", { type: "search", placeholder: "Find a note", "aria-label": "Find a note" });
    const list = h("div.list.cv-pick");
    let pick = null;
    const draw = () => { const v = q.value.toLowerCase(); list.replaceChildren(...notes.filter((n) => noteTitle(n).toLowerCase().includes(v)).slice(0, 40).map((n) => h("button.item", { type: "button", onclick: (e) => { pick = n; e.currentTarget.closest(".dialog").querySelector(".btn.primary").click(); } }, h("div.meta", h("div.title", noteTitle(n)), h("div.sub", n.locked ? "Locked" : stripMarkdown(n.body || "").slice(0, 80)))))); };
    q.addEventListener("input", draw);
    draw();
    const ok = await dialog({ title: "Add a note to the canvas", body: h("div.stack", q, list), actions: [{ label: "Cancel", value: null }, { label: "New note", value: "new" }, { label: "Add", primary: true, value: () => (pick ? "pick" : null) }] });
    if (ok === "new") { const n = newNote({ title: "New note" }); await saveNote(n); addItem("note", at, { noteId: n.id }); return; }
    if (ok === "pick" && pick) addItem("note", at, { noteId: pick.id });
  };
  const removeSelected = async () => {
    if (!selected) return;
    if (selected.kind === "edge") c.edges = c.edges.filter((e) => e.id !== selected.id);
    else { c.items = c.items.filter((i) => i.id !== selected.id); c.edges = c.edges.filter((e) => e.from !== selected.id && e.to !== selected.id); }
    selected = null;
    persist(); drawAll();
  };
  async function startEdit(it) {
    if (it.type === "note") { go("#/note/" + it.noteId); return; }
    if (it.type === "group") {
      const v = await promptDialog("Rename group", { label: "Name", value: it.label || "Group", okLabel: "Save" });
      if (v != null) { it.label = v.trim() || "Group"; persist(); drawItem(it); }
      return;
    }
    if (it.type === "link") {
      const v = await promptDialog("Link card", { label: "Web address (https://…)", value: it.url || "https://", okLabel: "Save" });
      if (v == null) return;
      const url = v.trim();
      if (url && !/^https?:\/\/\S+$/i.test(url)) { toast("Use a web address that starts with https://"); return; }
      it.url = url; persist(); drawItem(it);
      return;
    }
    const el = els.get(it.id) || drawItem(it);
    editing = it.id;
    const ta = h("textarea.cv-edit", { "aria-label": "Card text", placeholder: "Write… (Markdown works)" });
    ta.value = it.text || "";
    const body = el.querySelector(".cv-body");
    body.replaceChildren(ta);
    ta.focus();
    const done = () => { if (editing !== it.id) return; it.text = ta.value; editing = null; persist(); drawItem(it); vp.focus({ preventScroll: true }); };
    ta.addEventListener("blur", done);
    ta.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); } });
    ta.addEventListener("pointerdown", (e) => e.stopPropagation());
  }

  /* ---- pointer handling: pan, drag, resize, connect, pinch */
  const pointers = new Map();
  let act = null;
  vp.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".cv-edit, a, .cv-toolbar")) return;
    vp.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { vp.setPointerCapture(e.pointerId); } catch {}
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; act = { kind: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), z: vz }; return; }
    const itemEl = e.target.closest(".cv-item");
    const edgeEl = e.target.closest("g.cv-edge");
    const p = toWorld(e.clientX, e.clientY);
    if (itemEl) {
      const it = c.items.find((i) => i.id === itemEl.dataset.id);
      if (editing === it.id) return;
      if (e.target.classList.contains("cv-handle")) { act = { kind: "connect", it }; return; }
      if (e.target.classList.contains("cv-resize")) { act = { kind: "resize", it, sx: e.clientX, sy: e.clientY, w: it.w, h: it.h }; return; }
      if (!selected || selected.id !== it.id) select({ kind: "item", id: it.id });
      const kids = it.type === "group" ? groupMembers(c.items, it).map((m) => ({ m, x: m.x - it.x, y: m.y - it.y })) : [];
      act = { kind: "move", it, ox: p.x - it.x, oy: p.y - it.y, moved: false, kids };
    } else if (edgeEl) { select({ kind: "edge", id: edgeEl.dataset.id }); act = null; }
    else { if (selected) select(null); act = { kind: "pan", sx: e.clientX, sy: e.clientY, vx, vy }; vp.classList.add("panning"); }
  });
  vp.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!act) return;
    if (act.kind === "pinch" && pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt((act.z * (d / act.d)) / vz, (a.x + b.x) / 2, (a.y + b.y) / 2); return; }
    const p = toWorld(e.clientX, e.clientY);
    if (act.kind === "pan") { vx = act.vx + e.clientX - act.sx; vy = act.vy + e.clientY - act.sy; applyView(); }
    else if (act.kind === "move") {
      act.it.x = Math.round((p.x - act.ox) / 10) * 10; act.it.y = Math.round((p.y - act.oy) / 10) * 10; act.moved = true; drawItem(act.it);
      for (const k of act.kids) { k.m.x = act.it.x + k.x; k.m.y = act.it.y + k.y; drawItem(k.m); }
      drawEdges();
    }
    else if (act.kind === "resize") { act.it.w = Math.max(120, Math.round((act.w + (e.clientX - act.sx) / vz) / 10) * 10); act.it.h = Math.max(60, Math.round((act.h + (e.clientY - act.sy) / vz) / 10) * 10); drawItem(act.it); drawEdges(); }
    else if (act.kind === "connect") { const a = act.it; ghost.setAttribute("d", `M${a.x + a.w / 2} ${a.y + a.h / 2} L${p.x} ${p.y}`); }
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (!act) return;
    vp.classList.remove("panning");
    if (act.kind === "pan") persistView();
    if (act.kind === "move" && act.moved || act.kind === "resize") persist();
    if (act.kind === "connect") {
      ghost.setAttribute("d", "");
      const p = toWorld(e.clientX, e.clientY);
      const target = c.items.find((i) => i !== act.it && p.x >= i.x && p.x <= i.x + i.w && p.y >= i.y && p.y <= i.y + i.h);
      if (target && !c.edges.some((x) => x.from === act.it.id && x.to === target.id)) { c.edges.push({ id: uid(), from: act.it.id, to: target.id, label: "" }); persist(); drawEdges(); }
    }
    if (act.kind === "pinch") persistView();
    act = null;
  };
  vp.addEventListener("pointerup", up);
  vp.addEventListener("pointercancel", up);
  vp.addEventListener("dblclick", (e) => {
    const itemEl = e.target.closest(".cv-item");
    if (itemEl) {
      const it = c.items.find((i) => i.id === itemEl.dataset.id);
      if (it && it.type === "group" && !e.target.closest(".cv-glabel")) { addItem("card", toWorld(e.clientX, e.clientY)); return; }
      if (it && editing !== it.id) startEdit(it);
      return;
    }
    const edgeEl = e.target.closest("g.cv-edge");
    if (edgeEl) { editEdge(c.edges.find((x) => x.id === edgeEl.dataset.id)); return; }
    addItem("card", toWorld(e.clientX, e.clientY));
  });
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || !e.deltaX && Math.abs(e.deltaY) >= 50 && !e.shiftKey) zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
    else { vx -= e.deltaX || (e.shiftKey ? e.deltaY : 0); vy -= e.shiftKey ? 0 : e.deltaY; applyView(); persistView(); }
  }, { passive: false });
  vp.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const itemEl = e.target.closest(".cv-item");
    const at = toWorld(e.clientX, e.clientY);
    if (itemEl) {
      const it = c.items.find((i) => i.id === itemEl.dataset.id);
      select({ kind: "item", id: it.id });
      menu(e, [
        it.type !== "note" ? { label: "Edit text", icon: "edit", onclick: () => startEdit(it) } : { label: "Open note", icon: "note", onclick: () => go("#/note/" + it.noteId) },
        it.type !== "group" ? { label: "Put in a new group", icon: "canvas", onclick: () => addGroup() } : { label: "Select cards inside", icon: "canvas", onclick: () => toast(plural(groupMembers(c.items, it).length, "card") + " inside. Drag the group to move them together.") },
        it.type === "card" || it.type === "sticky" ? { label: "Turn into a note", icon: "note", onclick: async () => { const n = newNote({ body: it.text || "" }); await saveNote(n); Object.assign(it, { type: "note", noteId: n.id, text: "" }); persist(); drawAll(); toast("Saved as a note."); } } : null,
        { label: "Colour…", icon: "palette", onclick: () => menu(e, [{ label: "Default", onclick: () => { it.color = ""; persist(); drawItem(it); } }, ...STICKY.map((col, i) => ({ label: ["Yellow", "Orange", "Green", "Blue", "Purple", "Pink", "Lime"][i], onclick: () => { it.color = col; persist(); drawItem(it); } }))]) },
        { label: "Duplicate", icon: "copy", onclick: () => { const d = { ...it, id: uid(), x: it.x + 30, y: it.y + 30 }; c.items.push(d); persist(); drawAll(); } },
        { label: "Delete", icon: "delete", danger: true, onclick: removeSelected },
      ]);
    } else menu(e, [
      { label: "Add card", icon: "note", onclick: () => addItem("card", at) },
      { label: "Add sticky note", icon: "sticky", onclick: () => addItem("sticky", at) },
      { label: "Add a note…", icon: "note", onclick: () => addNoteCard(at) },
      { label: "Add a link card", icon: "link", onclick: () => addItem("link", at) },
      { label: "Add a group", icon: "canvas", onclick: () => addGroup(at) },
      "-", { label: "Zoom to fit", icon: "fit", onclick: fit },
    ]);
  });
  async function editEdge(e) {
    if (!e) return;
    const v = await promptDialog("Arrow label", { value: e.label || "", okLabel: "Save" });
    if (v == null) return;
    e.label = v.trim(); persist(); drawEdges();
  }
  vp.addEventListener("keydown", (e) => {
    if (e.target !== vp) return;
    const step = e.shiftKey ? 100 : 40;
    const it = selected && selected.kind === "item" ? c.items.find((i) => i.id === selected.id) : null;
    const k = e.key;
    if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      const dx = k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : 0, dy = k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : 0;
      if (it && !e.altKey) { it.x += dx * (e.shiftKey ? 50 : 10); it.y += dy * (e.shiftKey ? 50 : 10); drawItem(it); drawEdges(); persist(); }
      else { vx -= dx * step; vy -= dy * step; applyView(); persistView(); }
    } else if (k === "+" || k === "=") zoomAt(1.2);
    else if (k === "-") zoomAt(1 / 1.2);
    else if (k === "0") fit();
    else if (k === "Delete" || k === "Backspace") { e.preventDefault(); removeSelected(); }
    else if (k === "Enter" && it) { e.preventDefault(); startEdit(it); }
    else if (k === "Tab" && c.items.length) {
      e.preventDefault();
      const i = it ? c.items.indexOf(it) : -1;
      const nx = c.items[(i + (e.shiftKey ? -1 : 1) + c.items.length) % c.items.length];
      select({ kind: "item", id: nx.id });
      // bring it into view
      const W = vp.clientWidth, H = vp.clientHeight;
      const sx = nx.x * vz + vx, sy = nx.y * vz + vy;
      if (sx < 0 || sy < 0 || sx > W - 50 || sy > H - 50) { vx = W / 2 - (nx.x + nx.w / 2) * vz; vy = H / 2 - (nx.y + nx.h / 2) * vz; applyView(); }
    } else if (k === "n" || k === "N") { e.preventDefault(); addItem(e.shiftKey ? "sticky" : "card"); }
    else if (k === "g" || k === "G") { e.preventDefault(); addGroup(); }
    else if (k === "l" || k === "L") { e.preventDefault(); addItem("link"); }
    else if (k === "Escape" && selected) { e.preventDefault(); e.stopPropagation(); select(null); }
  });

  const name = h("input.db-name", { value: c.name, "aria-label": "Canvas name", onchange: (e) => { c.name = e.target.value.trim() || "Untitled canvas"; saveCanvas(c); } });
  const toolbar = h("div.cv-toolbar.row.wrap",
    btn("note", "Card", () => addItem("card"), "ghost sm"), btn("sticky", "Sticky", () => addItem("sticky"), "ghost sm"), btn("link", "Note", () => addNoteCard(), "ghost sm"), btn("canvas", "Group", () => addGroup(), "ghost sm"), btn("link", "Link", () => addItem("link"), "ghost sm"),
    h("span.grow"),
    ibtn("zoomout", "Zoom out (−)", () => zoomAt(1 / 1.2)), zoomLbl, ibtn("zoomin", "Zoom in (+)", () => zoomAt(1.2)), ibtn("fit", "Zoom to fit (0)", fit),
    ibtn("more", "Canvas options", (e) => menu(e, [
      { label: "Rename", icon: "edit", onclick: () => name.focus() },
      { label: "Export as Markdown note", icon: "note", onclick: async () => {
        const body = c.items.map((i) => (i.type === "note" ? `- [[${noteTitle(state.notes.get(i.noteId) || { title: "?" })}]]` : "- " + (i.text || "").replace(/\n/g, "\n  "))).join("\n") +
          (c.edges.length ? "\n\n## Connections\n" + c.edges.map((e) => { const t = (id) => { const i = c.items.find((x) => x.id === id); return i ? (i.type === "note" ? noteTitle(state.notes.get(i.noteId) || { title: "?" }) : (i.text || "").split("\n")[0].replace(/^#+\s*/, "").slice(0, 40)) : "?"; }; return `- ${t(e.from)} → ${t(e.to)}${e.label ? ` (${e.label})` : ""}`; }).join("\n") : "");
        const n = newNote({ title: c.name, body, mark: isMine(c) ? undefined : null });
        await saveNote(n);
        go("#/note/" + n.id);
      } },
      "-",
      { label: "Export as JSON Canvas (.canvas)", icon: "download", onclick: () => exportJSONCanvas(c) },
      { label: "Export as picture (PNG)", icon: "image", onclick: () => exportPicture(c, "png") },
      { label: "Export as picture (SVG)", icon: "image", onclick: () => exportPicture(c, "svg") },
      { label: "Import a .canvas file as a new canvas", icon: "upload", onclick: () => importCanvasFile() },
      "-",
      { label: "Delete canvas", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete canvas?", `“${c.name}” will be deleted. Notes on it are kept.`, "Delete", true)) { state.canvases = state.canvases.filter((x) => x.id !== c.id); await saveMeta("canvases"); go("#/canvas"); } } },
    ])));
  const page = h("div.canvas-page", h("div.cv-head", h("a.icon-btn", { href: "#/canvas", "aria-label": "All canvases", title: "All canvases", html: ico("back") }), name, toolbar), vp,
    h("p.small.muted.cv-help", device.touch ? "Drag to pan · pinch to zoom · double-tap to add · long-press for options" : "Drag background to pan · wheel/pinch to zoom · double-click to add · drag a card's dot to connect · right-click for options"));
  const offN = on("notes", debounce(() => { if (!page.isConnected) return offN(); c.items.filter((i) => i.type === "note").forEach(drawItem); }, 300));
  requestAnimationFrame(() => { if (!c.view || (c.view.x === 0 && c.view.y === 0 && c.view.z === 1)) fit(); else applyView(); drawAll(); vp.focus({ preventScroll: true }); });
  applyView();
  return page;
}
const escape = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const fileName = (s) => String(s || "canvas").replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 80) || "canvas";
// Obsidian-compatible: note cards become file nodes named after the note title.
function exportJSONCanvas(c) {
  const json = toJSONCanvas(c, { notePath: (id) => { const n = state.notes.get(id); return n ? (n.folder ? n.folder + "/" : "") + fileName(noteTitle(n)) + ".md" : null; } });
  downloadBlob(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }), fileName(c.name) + ".canvas");
  toast("Saved " + fileName(c.name) + ".canvas — opens in Obsidian and other JSON Canvas apps.");
}
const plainOf = (it) => {
  if (it.type === "note") { const n = state.notes.get(it.noteId); return !n ? "" : n.locked ? "Locked note" : stripMarkdown(n.body || "").slice(0, 600); }
  if (it.type === "link") return it.url || "";
  return stripMarkdown(it.text || "");
};
export function canvasPicture(c) {
  const dark = document.documentElement.matches("[data-theme=dark], [data-theme=black]") || (!document.documentElement.matches("[data-theme=light]") && matchMedia("(prefers-color-scheme: dark)").matches && document.documentElement.dataset.theme !== "contrast");
  return canvasSVG(c, { textOf: plainOf, titleOf: (it) => (it.type === "note" ? noteTitle(state.notes.get(it.noteId) || { title: "Missing note" }) : null), dark });
}
async function exportPicture(c, kind) {
  if (!c.items.length) { toast("The canvas is empty."); return; }
  const svg = canvasPicture(c);
  if (kind === "svg") { downloadBlob(new Blob([svg], { type: "image/svg+xml" }), fileName(c.name) + ".svg"); return; }
  const m = /width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/.exec(svg);
  const w = +m[1], hh = +m[2];
  const scale = Math.max(0.25, Math.min(2, 8000 / Math.max(w, hh)));
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error("image")); img.src = url; });
    const cv = document.createElement("canvas");
    cv.width = Math.round(w * scale); cv.height = Math.round(hh * scale);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
    if (!blob) throw new Error("toBlob");
    downloadBlob(blob, fileName(c.name) + ".png");
  } catch { toast("This browser couldn't make a PNG; saving an SVG picture instead."); downloadBlob(new Blob([svg], { type: "image/svg+xml" }), fileName(c.name) + ".svg"); }
  finally { URL.revokeObjectURL(url); }
}
