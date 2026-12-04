// Graph of notes and the links between them (lazy-loaded: only fetched when
// the Graph screen opens). Round 5: big collections no longer freeze it.
//   - a node limit (most-linked notes first) with a visible control,
//   - repulsion on a spatial grid instead of every pair (O(n) per tick, not O(n²)),
//   - the animation stops once the layout settles (and while the tab is hidden),
//   - a list view of the same nodes for keyboards and screen readers.
import { h, device } from "../core/core.js";
import { prefs, liveNotes, noteTitle } from "./store.js";
import { go, emptyState, plural } from "./ui.js";
import { buildGraph, LIMITS } from "./graphcore.js";

export function graphPage() {
  const notes = liveNotes().filter((n) => !n.archived && !n.coll);
  const showTags = prefs.get("graphTags", false), orphans = prefs.get("graphOrphans", true);
  const limit = prefs.get("graphLimit", 400);
  const asList = prefs.get("graphList", false);
  const g = buildGraph(notes, { titleOf: noteTitle, showTags, orphans, limit });
  const { nodes, edges, total } = g;
  const rerender = () => page.replaceWith(graphPage());
  const sw = (label, key, def) => h("label.row.small", h("span.switch", h("input", { type: "checkbox", checked: prefs.get(key, def), onchange: (e) => { prefs.set(key, e.target.checked); rerender(); } }), h("i")), label);
  const limitSel = h("select.input.sm", { "aria-label": "How many notes to show", onchange: () => { prefs.set("graphLimit", +limitSel.value); rerender(); } },
    LIMITS.map(([v, l]) => h("option", { value: String(v), selected: v === limit }, l)));
  const noteCount = nodes.filter((x) => !x.tag).length;
  const info = h("p.small.muted", { role: "status" },
    (noteCount < total ? `Showing the ${plural(noteCount, "most linked note")} of ${total}` : plural(noteCount, "note")) + `, ${plural(edges.length, "link")}. ` +
    (asList ? "" : "Drag to pan, scroll or pinch to zoom, click a note to open it. Arrow keys pan, + and − zoom."));
  const listBtn = h("button.btn.ghost.sm", { type: "button", "aria-pressed": String(asList), onclick: () => { prefs.set("graphList", !asList); rerender(); } }, asList ? "Show graph" : "Show as list");
  const page = h("div.page.graph-page", h("div.page-head", h("h1", "Graph"), h("span.grow"),
    sw("Show tags", "graphTags", false), sw("Unlinked notes", "graphOrphans", true), h("label.row.small", h("span", "Show"), limitSel), listBtn), info);
  if (!notes.length) { page.append(emptyState("graph", "No notes yet", "Link notes with [[Note title]] and they'll appear connected here.")); return page; }
  if (asList) { page.append(graphList(g)); return page; }

  const canvas = h("canvas.graph-canvas", { "aria-label": `Graph of ${plural(noteCount, "note")} and ${plural(edges.length, "link")}. Use "Show as list" for a readable version.`, role: "img", "data-nav": "off", tabindex: "0" });
  page.append(canvas);
  let scale = nodes.length > 600 ? 0.5 : 1, ox = 0, oy = 0, hover = null, raf = 0, alpha = 1, dirty = true;
  const cs = getComputedStyle(document.documentElement);
  const col = (v, d) => cs.getPropertyValue(v).trim() || d;
  const C = { line: col("--muted", "#888"), accent: col("--accent", "#e08a00"), text: col("--text", "#333"), muted: col("--muted", "#888") };
  const ctx = canvas.getContext("2d");
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); canvas.width = r.width * dpr; canvas.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true; kick(0); };
  const draw = () => {
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.save();
    ctx.translate(r.width / 2 + ox, r.height / 2 + oy);
    ctx.scale(scale, scale);
    ctx.lineWidth = 1 / scale;
    const hl = hover ? new Set([hover, ...hover.nb]) : null;
    ctx.strokeStyle = C.line; ctx.globalAlpha = hl ? 0.15 : 0.7;
    ctx.beginPath();
    for (const [a, b] of edges) { if (hl && hl.has(a) && hl.has(b)) continue; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    if (hl) { ctx.strokeStyle = C.accent; ctx.globalAlpha = 0.95; ctx.beginPath(); for (const [a, b] of edges) if (hl.has(a) && hl.has(b)) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } ctx.stroke(); }
    const labels = scale > 0.6 || nodes.length < 150;
    const fs = 12 / Math.max(scale, 0.7);
    ctx.font = `${fs}px system-ui, sans-serif`; ctx.textAlign = "center";
    for (const a of nodes) {
      const rad = 4 + Math.min(10, Math.sqrt(a.deg) * 2.2);
      ctx.globalAlpha = hl && !hl.has(a) ? 0.25 : 1;
      ctx.fillStyle = a.tag ? C.muted : a === hover || a.n.pinned ? C.accent : C.text;
      ctx.beginPath(); ctx.arc(a.x, a.y, rad, 0, Math.PI * 2); ctx.fill();
      if (labels || a === hover || a.deg > 4) { ctx.fillStyle = C.text; ctx.fillText(a.label, a.x, a.y + rad + 13 / Math.max(scale, 0.7)); }
    }
    ctx.restore();
    dirty = false;
  };
  const loop = () => {
    raf = 0;
    if (!canvas.isConnected) { ro.disconnect(); document.removeEventListener("visibilitychange", onVis); return; }
    if (document.hidden) return;
    if (alpha > 0.02) { g.tick(alpha); alpha *= 0.97; dirty = true; }
    if (dirty) draw();
    if (alpha > 0.02 || drag) raf = requestAnimationFrame(loop); // settled: stop until something moves
  };
  const kick = (a = 0.3) => { alpha = Math.max(alpha, a); dirty = true; if (!raf) raf = requestAnimationFrame(loop); };
  const onVis = () => { if (!document.hidden) kick(0); };
  document.addEventListener("visibilitychange", onVis);
  if (device.lowEnd || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducemotion != null) {
    for (let i = 0; i < 200 && alpha > 0.02; i++) { g.tick(alpha); alpha *= 0.97; }
    alpha = 0;
  }
  const toWorld = (cx, cy) => { const r = canvas.getBoundingClientRect(); return { x: (cx - r.left - r.width / 2 - ox) / scale, y: (cy - r.top - r.height / 2 - oy) / scale }; };
  const hit = (cx, cy) => { const p = toWorld(cx, cy); let best = null, bd = 400 / (scale * scale); for (const a of nodes) { const d = (a.x - p.x) ** 2 + (a.y - p.y) ** 2; if (d < bd) { bd = d; best = a; } } return best; };
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const n = hit(e.clientX, e.clientY);
    drag = { n, x: e.clientX, y: e.clientY, ox, oy, moved: false };
    if (n) { n.fixed = true; kick(0.3); } else kick(0);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) { const n = hit(e.clientX, e.clientY); if (n !== hover) { hover = n; canvas.style.cursor = n ? "pointer" : "grab"; kick(0); } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.n) { const p = toWorld(e.clientX, e.clientY); drag.n.x = p.x; drag.n.y = p.y; kick(0.2); }
    else { ox = drag.ox + dx; oy = drag.oy + dy; kick(0); }
  });
  canvas.addEventListener("pointerup", () => {
    if (drag && drag.n) { drag.n.fixed = false; if (!drag.moved) { if (drag.n.tag) go("#/notes?tag=" + encodeURIComponent(drag.n.tag)); else go("#/note/" + drag.n.id); } }
    drag = null;
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); scale = Math.max(0.1, Math.min(4, scale * (e.deltaY < 0 ? 1.1 : 0.9))); kick(0); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "+" || e.key === "=") scale = Math.min(4, scale * 1.2);
    else if (e.key === "-") scale = Math.max(0.1, scale / 1.2);
    else if (e.key === "ArrowLeft") ox += 40; else if (e.key === "ArrowRight") ox -= 40; else if (e.key === "ArrowUp") oy += 40; else if (e.key === "ArrowDown") oy -= 40;
    else return;
    e.preventDefault(); kick(0);
  });
  const ro = new ResizeObserver(() => size());
  requestAnimationFrame(() => { ro.observe(canvas); size(); });
  return page;
}

// The same graph as a list: each note with what it links to.
function graphList(g) {
  const items = g.nodes.filter((x) => !x.tag).sort((a, b) => b.deg - a.deg || a.label.localeCompare(b.label));
  return h("ul.graph-list", { "aria-label": "Notes and their links" }, items.slice(0, 2000).map((a) => h("li",
    h("a", { href: "#/note/" + a.id }, a.label), h("span.small.muted", " · " + plural(a.deg, "link")),
    a.nb.length ? h("div.small.graph-nb", a.nb.slice(0, 12).map((b) => b.tag ? h("a.chip.small", { href: "#/notes?tag=" + encodeURIComponent(b.tag) }, "#" + b.tag) : h("a.chip.small", { href: "#/note/" + b.id }, b.label))) : null)));
}
