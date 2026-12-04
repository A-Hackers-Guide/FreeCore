// FreeBooks: windowed rendering for big libraries (grid of covers or a list).
// Only the rows on screen (plus a few above/below) exist in the page, so a
// library of 3,000+ books opens, filters and scrolls like one of 30. Nodes are
// reused while they stay in range, so a focused tile keeps focus, and arrow
// keys / TV remotes move through the whole list (rendering more as needed).
import { h } from "../core/core.js";
import { gridWindow } from "./logic.js";

export const VIRTUAL_MIN = 120;

// container: the element that gets the "grid"/"list" class (e.g. "div.grid.books").
// Returns the wrapper to insert; call .destroy() when done (also automatic once it leaves the page).
export function virtualGrid(container, items, render, { label = "", list = false, overscan = 3 } = {}) {
  const wrap = h("div.vgrid", { role: "region", "aria-label": label || null });
  const pad = h("div.vpad", { "aria-hidden": "true" });
  wrap.append(pad, container);
  container.classList.add("vinner");
  const nodes = new Map();
  let start = 0, end = 0, cols = 1, rowH = 0, lastRowH = 0, lastCols = 0, scroller = null, raf = 0, attached = false, ro = null;

  const nodeFor = (i) => {
    let n = nodes.get(i);
    if (!n) {
      n = render(items[i], i);
      n.dataset.vi = String(i);
      nodes.set(i, n);
    }
    return n;
  };
  const findScroller = () => {
    for (let e = wrap.parentElement; e; e = e.parentElement) {
      const o = getComputedStyle(e).overflowY;
      if (o === "auto" || o === "scroll") return e;
    }
    return document.getElementById("main") || document.scrollingElement;
  };
  // Columns and row height come from the real CSS grid, measured with one rendered row.
  const measure = () => {
    if (rowH) return true;
    if (!container.firstElementChild) container.append(nodeFor(0));
    const first = [...container.children].find((c) => !c.classList.contains("v-away")) || container.firstElementChild;
    const r = first.getBoundingClientRect();
    if (!r.height) return false;
    if (list) cols = 1;
    else {
      const tpl = getComputedStyle(container).gridTemplateColumns;
      cols = Math.max(1, tpl && tpl !== "none" ? tpl.split(" ").filter(Boolean).length : 1);
    }
    const gap = list ? 0 : parseFloat(getComputedStyle(container).rowGap) || 0;
    rowH = r.height + gap;
    return true;
  };
  const update = () => {
    raf = 0;
    if (!wrap.isConnected) { if (attached) destroy(); return; }
    if (!scroller) scroller = findScroller();
    if (!measure()) return;
    const sRect = scroller === document.scrollingElement ? { top: 0, height: innerHeight } : scroller.getBoundingClientRect();
    const top = wrap.getBoundingClientRect().top - sRect.top + scroller.scrollTop;
    const w = gridWindow({ scrollTop: scroller.scrollTop, viewH: sRect.height || innerHeight, top, rowH, cols, count: items.length, overscan });
    // Nothing to do when the window and the geometry are unchanged. (Comparing the
    // row height and columns too: after a resize or rotation the same tiles can be
    // in range while the spacer and total height must still follow the new rows.)
    if (w.start === start && w.end === end && rowH === lastRowH && cols === lastCols && container.childElementCount) return;
    start = w.start; end = w.end; lastRowH = rowH; lastCols = cols;
    const keep = document.activeElement && container.contains(document.activeElement) ? document.activeElement.closest("[data-vi]") : null;
    for (const [i, n] of nodes) if (i < start || i >= end) { if (n === keep) continue; n.remove(); nodes.delete(i); }
    const away = keep && (+keep.dataset.vi < start || +keep.dataset.vi >= end) ? keep : null;
    let ref = container.firstElementChild;
    for (let i = start; i < end; i++) {
      if (ref && ref === away) ref = ref.nextElementSibling;
      const n = nodeFor(i);
      if (n === ref) ref = ref.nextElementSibling;
      else container.insertBefore(n, ref);
    }
    // A focused tile scrolled far away stays (focus isn't lost) but leaves the flow.
    if (keep) keep.classList.toggle("v-away", !!away);
    pad.style.height = w.firstRow * rowH + "px";
    wrap.style.minHeight = w.rows * rowH + "px";
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
  const remeasure = () => { rowH = 0; schedule(); };
  function attach() {
    if (attached) return;
    attached = true;
    scroller = findScroller();
    (scroller === document.scrollingElement ? window : scroller).addEventListener("scroll", schedule, { passive: true });
    if ("ResizeObserver" in window) { ro = new ResizeObserver(remeasure); ro.observe(wrap); } else addEventListener("resize", remeasure);
  }
  function destroy() {
    attached = false;
    if (scroller) (scroller === document.scrollingElement ? window : scroller).removeEventListener("scroll", schedule);
    if (ro) ro.disconnect(); else removeEventListener("resize", remeasure);
    cancelAnimationFrame(raf); raf = 0;
  }
  // Keyboard: arrows move by one tile / one row, Home/End jump, Page keys move a screen.
  container.addEventListener("keydown", (e) => {
    const el = e.target.closest && e.target.closest("[data-vi]");
    if (!el || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("button, input, select")) return;
    let i = +el.dataset.vi;
    const page = Math.max(1, Math.floor(((scroller && scroller.clientHeight) || 600) / (rowH || 300))) * cols;
    const dir = getComputedStyle(container).direction === "rtl" ? -1 : 1;
    if (e.key === "ArrowDown") i += cols; else if (e.key === "ArrowUp") i -= cols;
    else if (e.key === "ArrowRight" && !list) i += dir; else if (e.key === "ArrowLeft" && !list) i -= dir;
    else if (e.key === "Home") i = 0; else if (e.key === "End") i = items.length - 1;
    else if (e.key === "PageDown") i += page; else if (e.key === "PageUp") i -= page;
    else return;
    i = Math.max(0, Math.min(items.length - 1, i));
    e.preventDefault(); e.stopPropagation();
    focusIndex(i);
  });
  function focusIndex(i) {
    if (!scroller) scroller = findScroller();
    if (rowH && scroller) {
      const sRect = scroller === document.scrollingElement ? { top: 0, height: innerHeight } : scroller.getBoundingClientRect();
      const top = wrap.getBoundingClientRect().top - sRect.top + scroller.scrollTop;
      const y = top + Math.floor(i / cols) * rowH;
      if (y < scroller.scrollTop || y + rowH > scroller.scrollTop + sRect.height) scroller.scrollTop = y - sRect.height / 2 + rowH / 2;
    }
    update();
    const n = nodes.get(i);
    if (n) { const f = n.matches("a, button, [tabindex]") ? n : n.querySelector("a, button"); f && f.focus({ preventScroll: true }); }
  }
  // Start once the wrapper is in the page.
  const start0 = () => { if (wrap.isConnected) { attach(); update(); } else requestAnimationFrame(start0); };
  requestAnimationFrame(start0);
  wrap.destroy = destroy;
  wrap.refresh = remeasure;
  wrap.nodeAt = (i) => nodes.get(i);
  return wrap;
}
