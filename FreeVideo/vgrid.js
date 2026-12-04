// A windowed version of the responsive tile grid (.grid.vgrid) for big lists
// (thousands of your own videos): only the rows near the viewport exist in
// the DOM, so building, filtering and scrolling stay fast and thumbnails load
// only for what's visible. Small lists render normally.
//
//   const g = virtualGrid({ render: (item) => Node, key: (item) => id });
//   g.set(items);   // replace the list (keeps scroll position where it can)
//   g.refresh();    // re-render the visible rows (e.g. progress changed)
//   g.el            // put it in the page
//
// Keyboard and remote users: rows just beyond the viewport are rendered, so
// Tab / arrow keys move into them and the browser scrolls them into view,
// which renders the next ones.
import { h } from "../core/core.js";
import { gridWindow } from "./robust.js";

const THRESHOLD = 120;   // below this many items: no windowing

function scrollerOf(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") return p;
  }
  return null; // the window
}

export function virtualGrid({ render, key = (x) => x.id, className = "grid vgrid", overscan = 3, label = "" } = {}) {
  // Tiles are links: they keep their link role (no list/listitem override).
  const grid = h("div", { class: className });
  const el = h("div.vgrid-wrap", { role: label ? "region" : null, "aria-label": label || null }, grid);
  let items = [], cache = new Map(), rowH = 0, cols = 1, scroller = null, raf = 0, ro = null, attached = false, range = [-1, -1];

  // Put exactly `want` in the grid, in order, moving as few nodes as possible
  // (a node that stays isn't detached, so a focused tile keeps focus).
  const reconcile = (want) => {
    const keep = new Set(want);
    for (const c of [...grid.children]) if (!keep.has(c)) c.remove();
    let ref = grid.firstChild;
    for (const n of want) { if (n === ref) { ref = ref.nextSibling; continue; } grid.insertBefore(n, ref); }
  };
  const node = (it) => {
    const k = key(it);
    let n = cache.get(k);
    if (!n || n._item !== it) { n = render(it); n._item = it; cache.set(k, n); }
    return n;
  };
  const measure = () => {
    const cs = getComputedStyle(grid);
    cols = Math.max(1, cs.gridTemplateColumns.split(" ").filter(Boolean).length);
    const gap = parseFloat(cs.rowGap) || 0;
    const first = grid.firstElementChild;
    if (first) rowH = first.getBoundingClientRect().height + gap;
  };
  const viewport = () => {
    const r = el.getBoundingClientRect();
    if (!scroller) return { top: -r.top, h: innerHeight };
    const s = scroller.getBoundingClientRect();
    return { top: s.top - r.top, h: s.height };
  };
  function draw(force = false) {
    raf = 0;
    if (!el.isConnected) { detach(); return; }
    if (items.length <= THRESHOLD) {
      if (force || range[0] !== 0 || range[1] !== items.length) { reconcile(items.map(node)); grid.style.transform = ""; el.style.height = ""; range = [0, items.length]; }
      return;
    }
    if (!rowH) { grid.replaceChildren(...items.slice(0, 1).map(node)); measure(); if (!rowH) return; }
    const v = viewport();
    const w = gridWindow({ count: items.length, cols, rowH, viewTop: v.top, viewH: v.h, overscan });
    el.style.height = w.total + "px";
    if (!force && w.start === range[0] && w.end === range[1]) return;
    range = [w.start, w.end];
    // Cached nodes are re-used, so a focused tile that's still in range keeps focus.
    reconcile(items.slice(w.start, w.end).map(node));
    grid.style.transform = `translateY(${w.padTop}px)`;
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => draw()); };
  function attach() {
    if (attached || !el.isConnected) return;
    attached = true;
    scroller = scrollerOf(el);
    (scroller || window).addEventListener("scroll", schedule, { passive: true });
    if ("ResizeObserver" in window) {
      let lastW = 0;
      ro = new ResizeObserver((es) => { const wNow = es[0].contentRect.width; if (Math.abs(wNow - lastW) > 1) { lastW = wNow; rowH = 0; measure(); draw(true); } });
      ro.observe(el);
    } else addEventListener("resize", onResize);
  }
  function onResize() { rowH = 0; draw(true); }
  function detach() {
    if (!attached) return;
    attached = false;
    (scroller || window).removeEventListener("scroll", schedule);
    if (ro) { ro.disconnect(); ro = null; }
    removeEventListener("resize", onResize);
  }
  // Start once the grid is in the page.
  const start = () => { if (el.isConnected) { attach(); rowH = 0; draw(true); } else requestAnimationFrame(start); };
  // Focus moving past the rendered rows (Tab / arrows): render around it.
  el.addEventListener("focusin", schedule);

  return {
    el,
    set(next) {
      items = next || [];
      // Drop cached nodes that aren't in the new list (bounded memory).
      if (cache.size > items.length * 2 + 400) { const keep = new Set(items.map(key)); for (const k of cache.keys()) if (!keep.has(k)) cache.delete(k); }
      range = [-1, -1];
      if (attached) draw(true); else start();
    },
    refresh() { cache.clear(); range = [-1, -1]; if (attached) draw(true); },
    invalidate(k) { cache.delete(k); range = [-1, -1]; schedule(); },
    get count() { return items.length; },
    get rendered() { return grid.children.length; },
    destroy: detach,
  };
}

// Thumbnails for tiles in a big grid, made only for tiles that stay on screen
// for a moment: creating an object URL per IndexedDB image is slow (several
// ms each), so a fast scroll past thousands of tiles mustn't make them all.
//   lazyArt(tileEl, () => url)
let artIO = null;
const SETTLE_MS = 120;
export function lazyArt(tileEl, getURL) {
  const art = tileEl.querySelector(".art");
  if (!art) return tileEl;
  art._getURL = getURL;
  if (!("IntersectionObserver" in window)) { load(art); return tileEl; }
  if (!artIO) artIO = new IntersectionObserver((es) => {
    for (const e of es) {
      const a = e.target;
      clearTimeout(a._artT);
      if (!e.isIntersecting) continue;
      a._artT = setTimeout(() => { if (a.isConnected) { artIO.unobserve(a); load(a); } }, SETTLE_MS);
    }
  }, { rootMargin: "200px 0px" });
  artIO.observe(art);
  return tileEl;
}
function load(art) {
  const url = art._getURL && art._getURL();
  art._getURL = null;
  if (!url) return;
  const img = h("img", { alt: "", decoding: "async" });
  img.addEventListener("load", () => { const ic = art.querySelector(":scope > svg"); if (ic) ic.remove(); }, { once: true });
  img.addEventListener("error", () => img.remove(), { once: true });
  img.src = url;
  art.prepend(img);
}
