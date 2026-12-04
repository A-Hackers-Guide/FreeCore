// FreeBooks fixed-layout viewer: CBZ comics and PDF files.
//  - Comics: single page, two-page spread, fit width (scroll), webtoon (all pages in one
//    vertical strip) and guided "panel by panel" view. Panels are found on the device by
//    looking for the blank gutters between them. Manga (right-to-left) supported.
//  - PDF: the browser's own built-in PDF viewer in a frame (no PDF library is bundled).
//    FreeBooks can't see which page that viewer shows, so the page you're on is kept with
//    the page box / arrows here, and the viewer reopens at that page next time.
// Progress, bookmarks and reading time use the same stores as the text reader.
// Round 7: PDF colour modes (night, sepia, dimmed, high contrast; a filter on the
// frame, remembered per PDF) and page notes on bookmarks for PDFs and comics.
import { h, icon, iconBtn, toast, dialog, menu, shortcut, registerCommand, keepAwake, device, clamp, debounce, rangeFill, fmt, promptDialog } from "../core/core.js";
import { PDF_MODES, pdfFilter } from "./logic.js";
import { getBook, getFile, getProgress, saveProgress, patchBook, bookmarksFor, saveBookmark, deleteBookmark, addStats, flushStats, readerPrefs, store } from "./store.js";
import { openComic, pdfInfo } from "./formats-more.js";
import { go, bookHref, emptyState, btn } from "./ui.js";

let P = null; // open viewer state

export const pagesOpen = () => !!P;
export function pagesAction(name) { if (P && P.actions[name]) P.actions[name](); }

const MODES = [["page", "Single page"], ["spread", "Two pages"], ["width", "Fit width"], ["webtoon", "Webtoon (vertical strip)"], ["panel", "Panel by panel"]];

export function pagesView(id, query = {}) {
  closePages();
  const root = h("div.reader.pv", { role: "application", "aria-label": "Page viewer", dataset: { nav: "capture" } });
  const stage = h("div.pv-stage", { tabindex: "0" });
  const titleEl = h("div.rd-title.ellipsis", "");
  const info = h("span.rd-info", "");
  const status = h("div.rd-status", h("span.rd-ch.ellipsis", ""), info);
  const slider = h("input.range.rd-slider", { type: "range", min: "1", max: "1", value: "1", "aria-label": "Page" });
  const sliderLabel = h("span.small.rd-slabel", "");
  const bmBtn = iconBtn("bookmark", "Bookmark this page (B)", () => P && P.actions.bookmark());
  const top = h("div.rd-top",
    iconBtn("back", "Back to library", () => go("#/library")),
    titleEl,
    bmBtn,
    iconBtn("grid", "All pages (T)", () => P && P.actions.toc()),
    iconBtn("tune", "View options (M)", (e) => P && P.actions.options(e)),
    iconBtn("fullscreen", "Full screen (F)", () => P && P.actions.fullscreen()),
    iconBtn("more", "More", (e) => P && P.actions.more(e)));
  const bottom = h("div.rd-bottom",
    iconBtn("prev", "Previous page", () => P && P.actions.prev()),
    h("div.grow.rd-sl", slider, sliderLabel),
    iconBtn("next", "Next page", () => P && P.actions.next()));
  const loading = h("div.rd-loading", h("div.spinner"), h("p.muted", "Opening…"));
  root.append(stage, status, top, bottom, loading);
  const st = P = { id, root, stage, top, bottom, status, info, slider, sliderLabel, titleEl, bmBtn, loading, cleanup: [], offs: [], chrome: false, bm: [], urls: new Map(), lastActive: Date.now(), actions: {} };
  init(st, query).catch((e) => {
    console.error(e);
    loading.replaceWith(h("div.rd-loading", emptyState("warning", "Couldn't open this file", e.message || String(e), btn("", "back", "Back", () => history.back()))));
  });
  return root;
}

export function closePages() {
  const st = P;
  if (!st) return;
  try { st.save && st.save(); } catch {}
  P = null;
  st.cleanup.forEach((f) => { try { f(); } catch {} });
  st.offs.forEach((f) => f());
  for (const u of st.urls.values()) u.then((x) => x && URL.revokeObjectURL(x));
  if (st.pdfUrl) URL.revokeObjectURL(st.pdfUrl);
  keepAwake(false, "reader");
  flushStats();
  if (document.fullscreenElement === st.root) document.exitFullscreen().catch(() => {});
}

async function init(st, query) {
  const record = await getBook(st.id);
  if (!record) throw new Error("That book isn't in your library any more.");
  const blob = await getFile(st.id);
  if (!blob) throw new Error("The file is missing from this device (the browser may have cleared storage). Import it again.");
  if (P !== st) return;
  st.record = record;
  st.titleEl.textContent = record.title;
  document.title = record.title + " - FreeBooks";
  st.bm = await bookmarksFor(st.id);
  const prog = await getProgress(st.id);
  patchBook(st.id, (b) => ({ lastOpened: Date.now(), status: b.status === "finished" ? "finished" : "reading" }));
  applyTheme(st);
  common(st);
  if (record.format === "pdf") await initPdf(st, blob, prog, query);
  else await initComic(st, blob, prog, query);
  st.loading.remove();
  if (!store.get("seenPagesHelp")) { store.set("seenPagesHelp", true); toast(record.format === "pdf" ? "Your browser's PDF viewer shows the file. Use the page box below to keep your place." : device.touch ? "Tap the sides to turn pages, the middle for menus. Double-tap to zoom." : "Arrow keys turn pages. Double-click to zoom, M for view options.", { ms: 6000 }); }
}

function applyTheme(st) {
  const p = readerPrefs();
  const app = document.documentElement.dataset.theme;
  const dark = p.theme === "dark" || p.theme === "black" || app === "dark" || app === "black" || (p.theme === "auto" && (!app || app === "auto") && matchMedia("(prefers-color-scheme: dark)").matches);
  st.root.dataset.rtheme = p.eink ? "eink" : app === "contrast" ? "contrast" : dark ? (p.theme === "black" || app === "black" ? "black" : "dark") : p.theme === "sepia" ? "sepia" : "light";
}

/* ---------------------------------------------------------------- shared */

function common(st) {
  const add = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); st.cleanup.push(() => t.removeEventListener(ev, fn, o)); };
  const when = () => P === st && st.root.dataset.nav === "capture";
  const sc = (k, d, f) => st.offs.push(shortcut(k, d, f, { when }));
  st.toggleChrome = (force) => {
    st.chrome = force == null ? !st.chrome : force;
    st.root.classList.toggle("chrome", st.chrome);
    const tv = device.form === "tv" || device.form === "vr" || device.input === "gamepad";
    if (st.chrome && tv) { delete st.root.dataset.nav; setTimeout(() => st.top.querySelector("button").focus(), 30); }
    else { st.root.dataset.nav = "capture"; if (!st.chrome) st.stage.focus({ preventScroll: true }); }
  };
  st.actions.fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else (st.root.requestFullscreen ? st.root.requestFullscreen({ navigationUI: "hide" }) : Promise.reject()).catch(() => toast("Full screen isn't available here."));
  };
  st.actions.more = (e) => menu(e, [
    { label: "About this book", icon: "info", onclick: () => go(bookHref(st.id)) },
    { label: st.record.status === "finished" ? "Marked as finished" : "Mark as finished", icon: "check", onclick: async () => { await patchBook(st.id, { status: "finished", finishedAt: Date.now() }); st.record.status = "finished"; toast(`Finished "${st.record.title}".`); } },
    { label: "Bookmarks & page notes", icon: "bookmark", onclick: () => bookmarksDialog(st) },
    { label: "Note on this page…", icon: "note", onclick: () => pageNote(st) },
  ]);
  add(window, "keydown", (e) => {
    if (document.querySelector(".backdrop")) return;
    st.lastActive = Date.now();
    if (e.key === "Escape") {
      e.preventDefault();
      if (st.chrome) st.toggleChrome(false);
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else go("#/library");
      return;
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || "")) return;
    if (st.root.dataset.nav === "capture" && e.key === "Enter" && !e.target.closest("button, a, input")) { e.preventDefault(); st.toggleChrome(); }
    if (e.key === "MediaTrackNext" || e.key === "ChannelUp") st.actions.next();
    if (e.key === "MediaTrackPrevious" || e.key === "ChannelDown") st.actions.prev();
  });
  add(window, "fc:back", (e) => { if (st.chrome && device.form === "tv") { e.preventDefault(); st.toggleChrome(false); } });
  sc("f", "Full screen", () => st.actions.fullscreen());
  sc("b", "Bookmark this page", () => st.actions.bookmark());
  sc("t", "All pages", () => st.actions.toc());
  sc("n", "Note on this page", () => pageNote(st));
  const cmd = (cid, label, ic, run, keywords = []) => st.offs.push(registerCommand({ id: "pages:" + cid, label, icon: ic, run, keywords: ["book", "comic", "pdf", ...keywords] }));
  cmd("toc", "Go to page…", "grid", () => st.actions.toc(), ["pages", "thumbnails"]);
  cmd("bookmark", "Bookmark this page", "bookmark", () => st.actions.bookmark());
  cmd("bookmarks", "Bookmarks & page notes in this book", "bookmark", () => bookmarksDialog(st));
  cmd("pagenote", "Write a note on this page", "note", () => pageNote(st), ["note", "annotate", "comment"]);
  cmd("fs", "Full screen", "fullscreen", () => st.actions.fullscreen());
  add(document, "visibilitychange", () => { if (document.hidden && st.save) st.save(); });
  const tick = setInterval(() => { if (P === st && !document.hidden && Date.now() - st.lastActive < 180000) addStats({ sec: 5, bookId: st.id }); }, 5000);
  st.cleanup.push(() => clearInterval(tick));
  if (readerPrefs().awake !== false) keepAwake(true, "reader");
  st.toggleChrome(false);
}

async function toggleBookmark(st, page, label) {
  const here = st.bm.filter((m) => m.ch === page);
  if (here.length) {
    for (const m of here) await deleteBookmark(m.id);
    st.bm = st.bm.filter((m) => m.ch !== page);
    toast("Bookmark removed.");
  } else {
    st.bm.push(await saveBookmark({ bookId: st.id, ch: page, off: 0, pct: st.pct(), text: label, chTitle: label }));
    toast("Page bookmarked.");
  }
  st.update();
}

function bookmarksDialog(st) {
  let close;
  const body = h("div");
  const render = () => {
    const items = [...st.bm].sort((a, b) => a.ch - b.ch);
    body.replaceChildren(items.length ? h("div.list", items.map((m) => h("div.item",
      h("span.thumb", { html: icon(m.note ? "note" : "bookmark") }),
      h("button.meta", { type: "button", onclick: () => { close(); st.goTo(m.ch); } }, h("span.title", m.chTitle || `Page ${m.ch + 1}`), m.note ? h("span.sub.pv-note", m.note) : null),
      iconBtn("edit", "Edit note", async () => { await pageNote(st, m.ch); render(); }),
      iconBtn("delete", "Delete bookmark", async () => { await deleteBookmark(m.id); st.bm = st.bm.filter((x) => x.id !== m.id); st.update(); render(); }))))
      : emptyState("bookmark", "No bookmarks", "Press B or the bookmark button to mark a page, or N to write a note on it."));
  };
  render();
  dialog({ title: "Bookmarks & page notes", wide: true, body, actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; } });
}

// A note on a page: kept on that page's bookmark (made if there isn't one).
async function pageNote(st, page = st.page) {
  const cur = st.bm.find((m) => m.ch === page);
  const label = `Page ${page + 1}`;
  const v = await promptDialog(`Note on ${label.toLowerCase()}`, { value: (cur && cur.note) || "", placeholder: "What's on this page, what to remember…", okLabel: "Save note" });
  if (v == null) return;
  const note = v.trim().slice(0, 2000);
  if (cur) { cur.note = note; await saveBookmark(cur); }
  else st.bm.push(await saveBookmark({ bookId: st.id, ch: page, off: 0, pct: st.pct(), text: label, chTitle: label, note }));
  st.update();
  toast(note ? "Note saved on " + label.toLowerCase() + "." : "Note removed.");
}

/* ------------------------------------------------------------------ PDF */

async function initPdf(st, blob, prog, query) {
  const info = await pdfInfo(blob).catch(() => ({ pages: st.record.pages || 0 }));
  const total = info.pages || st.record.pages || 0;
  st.total = total;
  st.page = clamp(query.page != null ? +query.page - 1 : prog ? prog.ch || 0 : 0, 0, Math.max(0, (total || 9999) - 1));
  st.pdfUrl = URL.createObjectURL(blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" }));
  const inline = navigator.pdfViewerEnabled !== false && !(device.platform === "android" || device.platform === "ios");
  const box = h("div.pv-pdf");
  st.stage.append(box);
  st.root.classList.add("pv-pdfmode", "chrome");
  const pageIn = h("input.input.pv-pagein", { type: "number", min: "1", max: total ? String(total) : null, value: String(st.page + 1), "aria-label": "Page you're on", onchange: () => st.goTo(+pageIn.value - 1) });
  const show = () => {
    if (!inline) return;
    box.replaceChildren(h("iframe.pv-frame", { src: `${st.pdfUrl}#page=${st.page + 1}`, title: st.record.title }));
    applyPdfMode();
  };
  const pdfMode = () => store.get("pdfMode:" + st.id, store.get("pdfMode", "normal"));
  const applyPdfMode = () => { const m = pdfMode(); box.style.filter = pdfFilter(m) === "none" ? "" : pdfFilter(m); box.dataset.mode = m; };
  const setPdfMode = (m) => { store.set("pdfMode:" + st.id, m); store.set("pdfMode", m); applyPdfMode(); toast("PDF colours: " + (PDF_MODES.find((x) => x[0] === m) || PDF_MODES[0])[1] + "."); };
  st.actions.colors = () => { const order = PDF_MODES.map((x) => x[0]); setPdfMode(order[(order.indexOf(pdfMode()) + 1) % order.length]); };
  st.offs.push(registerCommand({ id: "pages:pdfcolors", label: "PDF colours: night, sepia, dimmed, high contrast", icon: "contrast", run: () => st.actions.colors(), keywords: ["pdf", "night", "dark", "invert", "sepia", "contrast"] }));
  st.offs.push(shortcut("c", "PDF colours (night, sepia…)", () => st.actions.colors(), { when: () => P === st }));
  if (!inline) {
    box.append(h("div.pv-pdf-out", emptyState("file", "Open the PDF with your device", "This browser can't show PDFs inside an app. Open it in your device's PDF viewer; FreeBooks keeps your page number and bookmarks here.",
      h("a.btn.primary", { href: st.pdfUrl, target: "_blank", rel: "noopener", download: (st.record.fileName || st.record.title + ".pdf") }, "Open PDF"))));
  }
  st.pct = () => total ? clamp((st.page + 1) / total, 0, 1) : 0;
  st.update = () => {
    pageIn.value = String(st.page + 1);
    st.info.textContent = total ? `Page ${st.page + 1} of ${total} · ${Math.floor(st.pct() * 100)}%` : `Page ${st.page + 1}`;
    st.slider.max = String(Math.max(1, total)); st.slider.value = String(st.page + 1); rangeFill(st.slider);
    st.sliderLabel.textContent = st.info.textContent;
    const here = st.bm.some((m) => m.ch === st.page);
    st.bmBtn.classList.toggle("on", here);
    saveSoon();
  };
  st.save = () => saveProgress(st.id, { ch: st.page, off: 0, pct: st.pct(), chapters: total || 1, chTitle: `Page ${st.page + 1}` });
  const saveSoon = debounce(() => P === st && st.save(), 600);
  st.goTo = (p) => { st.page = clamp(p, 0, total ? total - 1 : 99999); show(); st.update(); st.lastActive = Date.now(); addStats({ pages: 1 }); };
  st.actions.next = () => st.goTo(st.page + 1);
  st.actions.prev = () => st.goTo(st.page - 1);
  st.actions.bookmark = () => toggleBookmark(st, st.page, `Page ${st.page + 1}`);
  st.actions.toc = async () => { const v = await import("../core/core.js").then((m) => m.promptDialog("Go to page", { type: "number", value: String(st.page + 1), okLabel: "Go" })); if (v) st.goTo(+v - 1); };
  st.actions.options = (e) => menu(e, [
    ...PDF_MODES.map(([m, l]) => ({ label: (pdfMode() === m ? "✓ " : "") + "Colours: " + l, icon: "contrast", onclick: () => setPdfMode(m) })),
    "-",
    { label: "Note on this page…", icon: "note", onclick: () => pageNote(st) },
    { label: "Open in a new tab", icon: "link", onclick: () => window.open(st.pdfUrl, "_blank", "noopener") },
    { label: "Reload at page " + (st.page + 1), icon: "history", onclick: show },
  ]);
  st.slider.addEventListener("input", () => { rangeFill(st.slider); st.sliderLabel.textContent = `Page ${st.slider.value}`; });
  st.slider.addEventListener("change", () => st.goTo(+st.slider.value - 1));
  st.bottom.insertBefore(h("label.pv-pagebox", h("span.small", "Page"), pageIn, total ? h("span.small", "of " + total) : null), st.bottom.lastChild);
  show();
  st.update();
}

/* --------------------------------------------------------------- comics */

async function initComic(st, blob, prog, query) {
  const book = await openComic(blob, st.record.title);
  if (P !== st) return;
  st.book = book;
  const n = book.pages.length;
  st.total = n;
  const prefs = store.get("comic", {});
  st.mode = prefs.mode || (device.form === "phone" ? "page" : "page");
  st.rtl = st.record.rtl != null ? !!st.record.rtl : !!book.meta.rtl;
  st.page = clamp(query.page != null ? +query.page - 1 : prog ? prog.ch || 0 : 0, 0, n - 1);
  st.zoom = { z: 1, x: 0, y: 0 };
  st.panels = null; st.panel = 0;
  st.root.classList.add("pv-comic");
  st.root.dataset.rtl = st.rtl ? "1" : "";

  const url = (i) => {
    if (i < 0 || i >= n) return Promise.resolve(null);
    if (!st.urls.has(i)) st.urls.set(i, book.page(i).then((b) => URL.createObjectURL(b)).catch(() => null));
    // Keep memory in check: drop object URLs far from where we are.
    if (st.urls.size > 24) for (const [k, u] of st.urls) if (Math.abs(k - st.page) > 8 && st.mode !== "webtoon") { u.then((x) => x && URL.revokeObjectURL(x)); st.urls.delete(k); }
    return st.urls.get(i);
  };
  const spreadStart = (p) => (p === 0 ? 0 : p % 2 === 1 ? p : p - 1); // cover alone, then pairs 1-2, 3-4…
  const step = () => (st.mode === "spread" && device.form !== "phone" ? 2 : 1);

  st.pct = () => clamp((st.page + 1) / n, 0, 1);
  st.save = () => saveProgress(st.id, { ch: st.page, off: 0, pct: st.pct(), chapters: n, chTitle: `Page ${st.page + 1}` });
  const saveSoon = debounce(() => P === st && st.save(), 600);
  st.update = () => {
    st.info.textContent = `${st.page + 1} / ${n}` + (st.mode === "panel" && st.panels ? ` · panel ${st.panel + 1}/${st.panels.length}` : "") + ` · ${Math.floor(st.pct() * 100)}%`;
    st.slider.max = String(n); st.slider.value = String(st.page + 1); rangeFill(st.slider);
    st.sliderLabel.textContent = `Page ${st.page + 1} of ${n}`;
    st.bmBtn.classList.toggle("on", st.bm.some((m) => m.ch === st.page));
    st.status.querySelector(".rd-ch").textContent = st.record.title;
    saveSoon();
  };

  /* --- rendering */
  const applyZoom = (el) => { const z = st.zoom; el.style.transform = z.z > 1 ? `translate(${z.x}px, ${z.y}px) scale(${z.z})` : ""; el.classList.toggle("zoomed", z.z > 1); };
  const render = async (dir = 0) => {
    const my = st.renderToken = (st.renderToken || 0) + 1;
    st.zoom = { z: 1, x: 0, y: 0 };
    st.root.dataset.mode = st.mode;
    if (st.mode === "webtoon") return renderStrip();
    const pages = st.mode === "spread" && device.form !== "phone" ? [spreadStart(st.page), spreadStart(st.page) + (st.page === 0 ? 0 : 1)].filter((x, i, a) => x < n && a.indexOf(x) === i) : [st.page];
    if (st.mode === "spread") st.page = pages[0];
    const srcs = await Promise.all(pages.map(url));
    if (my !== st.renderToken || P !== st) return;
    const imgs = srcs.map((s, i) => h("img.pv-img", { src: s || "", alt: `Page ${pages[i] + 1}`, draggable: false }));
    if (st.rtl) imgs.reverse();
    const wrap = h("div.pv-pages" + (imgs.length > 1 ? ".two" : ""), imgs);
    st.stage.replaceChildren(wrap);
    st.stage.scrollTop = 0;
    if (st.mode === "panel") {
      await imgs[0].decode().catch(() => {});
      if (my !== st.renderToken) return;
      st.panels = await findPanels(imgs[0], st.rtl);
      st.panel = dir < 0 ? st.panels.length - 1 : 0;
      showPanel(false);
    } else turnFx(wrap, dir);
    for (const k of [1, 2, -1]) url(st.page + k * step());
    st.update();
  };
  const turnFx = (el, dir) => {
    const p = readerPrefs();
    if (!dir || p.eink || p.anim === "none" || device.lowEnd || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const d = (st.rtl ? -dir : dir) * 40;
    try { el.animate([{ transform: `translateX(${d}px)`, opacity: 0.3 }, { transform: "none", opacity: 1 }], { duration: 180, easing: "cubic-bezier(.2,.7,.3,1)" }); } catch {}
  };
  const showPanel = (animate = true) => {
    const img = st.stage.querySelector(".pv-img");
    if (!img || !st.panels) return;
    const r = st.panels[st.panel] || { x: 0, y: 0, w: 1, h: 1 };
    const W = st.stage.clientWidth, H = st.stage.clientHeight;
    const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
    // Scale so the panel (plus a small margin) fills the screen.
    const pw = r.w * iw, ph = r.h * ih;
    const s = Math.min(W / (pw * 1.04), H / (ph * 1.04));
    img.classList.add("panel");
    img.style.width = iw * s + "px"; img.style.height = ih * s + "px";
    const tx = W / 2 - (r.x * iw + pw / 2) * s, ty = H / 2 - (r.y * ih + ph / 2) * s;
    const reduce = !animate || readerPrefs().eink || matchMedia("(prefers-reduced-motion: reduce)").matches;
    img.style.transition = reduce ? "none" : "transform .35s cubic-bezier(.3,.7,.3,1), width .35s, height .35s";
    img.style.transform = `translate(${tx}px, ${ty}px)`;
    st.update();
  };
  let io = null;
  const renderStrip = async () => {
    const strip = h("div.pv-strip");
    const imgs = [];
    for (let i = 0; i < n; i++) { const im = h("img.pv-img", { alt: `Page ${i + 1}`, draggable: false, dataset: { i: String(i) }, style: { aspectRatio: "2 / 3" } }); imgs.push(im); strip.append(im); }
    st.stage.replaceChildren(strip);
    if (io) io.disconnect();
    io = new IntersectionObserver((es) => {
      for (const e of es) {
        const i = +e.target.dataset.i;
        if (e.isIntersecting && !e.target.src) url(i).then((s) => { if (s) { e.target.src = s; e.target.style.aspectRatio = ""; } });
      }
    }, { root: st.stage, rootMargin: "1200px 0px" });
    imgs.forEach((im) => io.observe(im));
    const onScroll = debounce(() => {
      const mid = st.stage.getBoundingClientRect().top + st.stage.clientHeight / 3;
      const cur = imgs.find((im) => im.getBoundingClientRect().bottom > mid);
      if (cur) { st.page = +cur.dataset.i; st.update(); st.lastActive = Date.now(); }
    }, 120);
    st.stage.onscroll = onScroll;
    await url(st.page).then((s) => { imgs[st.page].src = s; imgs[st.page].style.aspectRatio = ""; });
    requestAnimationFrame(() => imgs[st.page].scrollIntoView({ block: "start" }));
    st.update();
  };
  st.cleanup.push(() => io && io.disconnect());

  /* --- navigation */
  st.goTo = (p, dir = 0) => { st.page = clamp(p, 0, n - 1); if (st.mode === "webtoon") { const im = st.stage.querySelectorAll(".pv-img")[st.page]; im && im.scrollIntoView({ block: "start" }); st.update(); } else render(dir); };
  const next = () => {
    st.lastActive = Date.now();
    if (st.mode === "panel" && st.panels && st.panel < st.panels.length - 1) { st.panel++; showPanel(); return; }
    if (st.mode === "width" || st.mode === "webtoon") {
      const s = st.stage;
      if (s.scrollTop + s.clientHeight < s.scrollHeight - 4) { s.scrollBy({ top: s.clientHeight * 0.85, behavior: readerPrefs().eink ? "auto" : "smooth" }); return; }
      if (st.mode === "webtoon") return finished();
    }
    const nx = st.mode === "spread" && device.form !== "phone" ? spreadStart(st.page) + (st.page === 0 ? 1 : 2) : st.page + 1;
    if (nx >= n) return finished();
    addStats({ pages: 1 });
    st.goTo(nx, 1);
  };
  const prev = () => {
    st.lastActive = Date.now();
    if (st.mode === "panel" && st.panels && st.panel > 0) { st.panel--; showPanel(); return; }
    if (st.mode === "width" || st.mode === "webtoon") {
      const s = st.stage;
      if (s.scrollTop > 2) { s.scrollBy({ top: -s.clientHeight * 0.85, behavior: readerPrefs().eink ? "auto" : "smooth" }); return; }
      if (st.mode === "webtoon") return;
    }
    const pv = st.mode === "spread" && device.form !== "phone" ? Math.max(0, spreadStart(st.page) - 2 + (spreadStart(st.page) === 1 ? 1 : 0)) : st.page - 1;
    if (pv < 0) return;
    st.goTo(st.mode === "spread" ? spreadStart(pv) : pv, -1);
  };
  const finished = () => {
    if (st.record.status === "finished") { toast("That's the last page."); return; }
    dialog({ title: "The end", body: h("p", `You reached the last page of "${st.record.title}".`), actions: [{ label: "Stay here" }, { label: "Mark as finished", value: "f", primary: true }] })
      .then(async (v) => { if (v === "f") { await patchBook(st.id, { status: "finished", finishedAt: Date.now() }); st.record.status = "finished"; toast("Marked as finished."); } });
  };
  st.actions.next = next;
  st.actions.prev = prev;
  st.actions.bookmark = () => toggleBookmark(st, st.page, `Page ${st.page + 1}`);
  st.actions.toc = () => thumbsDialog(st, url);
  const setMode = (m) => { st.mode = m; store.update("comic", {}, (o) => ({ ...o, mode: m })); render(); toast(MODES.find((x) => x[0] === m)[1]); };
  st.actions.mode = () => { const order = MODES.map((m) => m[0]); setMode(order[(order.indexOf(st.mode) + 1) % order.length]); };
  st.actions.options = (e) => menu(e, [
    ...MODES.map(([m, l]) => ({ label: (st.mode === m ? "✓ " : "") + l, icon: m === "panel" ? "fullscreen" : m === "webtoon" ? "sort" : "book", onclick: () => setMode(m) })),
    "-",
    { label: (st.rtl ? "✓ " : "") + "Right to left (manga)", icon: "back", onclick: async () => { st.rtl = !st.rtl; st.root.dataset.rtl = st.rtl ? "1" : ""; await patchBook(st.id, { rtl: st.rtl }); st.record.rtl = st.rtl; render(); } },
  ]);

  /* --- input */
  const add = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); st.cleanup.push(() => t.removeEventListener(ev, fn, o)); };
  const when = () => P === st && st.root.dataset.nav === "capture";
  const sc = (k, d, f) => st.offs.push(shortcut(k, d, f, { when }));
  const fwd = () => (st.rtl ? prev() : next());
  const back = () => (st.rtl ? next() : prev());
  sc("arrowright", "Next page (left in manga mode)", fwd);
  sc("arrowleft", "Previous page", back);
  sc("arrowdown", "Next page / scroll", () => (st.mode === "width" || st.mode === "webtoon" ? st.stage.scrollBy({ top: 80 }) : next()));
  sc("arrowup", "Previous page / scroll", () => (device.form === "tv" ? st.toggleChrome(true) : st.mode === "width" || st.mode === "webtoon" ? st.stage.scrollBy({ top: -80 }) : prev()));
  sc(" ", "Next page", next);
  sc("pagedown", "Next page", next);
  sc("pageup", "Previous page", prev);
  sc("home", "First page", () => st.goTo(0));
  sc("end", "Last page", () => st.goTo(n - 1));
  sc("m", "Change view (page, spread, width, webtoon, panels)", () => st.actions.mode());
  sc("+", "Zoom in", () => zoomBy(1.4));
  sc("=", "Zoom in", () => zoomBy(1.4));
  sc("-", "Zoom out", () => zoomBy(1 / 1.4));
  const zoomBy = (f, cx, cy) => {
    const wrap = st.stage.querySelector(".pv-pages");
    if (!wrap || st.mode === "panel") return;
    const z = st.zoom;
    const nz = clamp(z.z * f, 1, 5);
    const r = st.stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2;
    z.x = nz === 1 ? 0 : px - ((px - z.x) * nz) / z.z; z.y = nz === 1 ? 0 : py - ((py - z.y) * nz) / z.z; z.z = nz;
    applyZoom(wrap);
  };
  let down = null, lastTap = 0, pinch = null;
  const pts = new Map();
  add(st.stage, "pointerdown", (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: st.zoom.z }; down = null; return; }
    down = { x: e.clientX, y: e.clientY, t: Date.now(), zx: st.zoom.x, zy: st.zoom.y, moved: false, type: e.pointerType };
    st.lastActive = Date.now();
  });
  add(st.stage, "pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const want = clamp(pinch.z * d / pinch.d, 1, 5); zoomBy(want / st.zoom.z, (a.x + b.x) / 2, (a.y + b.y) / 2); return; }
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) down.moved = true;
    if (st.zoom.z > 1 && down.moved) { st.zoom.x = down.zx + dx; st.zoom.y = down.zy + dy; const w = st.stage.querySelector(".pv-pages"); w && applyZoom(w); }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!down) return;
    const d = down; down = null;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (st.zoom.z > 1 && d.moved) return;
    if (d.type !== "mouse" && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && st.mode !== "webtoon" && st.mode !== "width") { (dx < 0) === !st.rtl ? next() : prev(); return; }
    if (d.moved) return;
    const now = Date.now();
    if (now - lastTap < 300) { lastTap = 0; clearTimeout(st.tapTimer); if (st.zoom.z > 1) { st.zoom = { z: 1, x: 0, y: 0 }; const w = st.stage.querySelector(".pv-pages"); w && applyZoom(w); } else zoomBy(2.2, e.clientX, e.clientY); return; }
    lastTap = now;
    const r = st.stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    clearTimeout(st.tapTimer);
    st.tapTimer = setTimeout(() => {
      if (st.zoom.z > 1) return;
      if (x < 0.3) back(); else if (x > 0.7) fwd(); else st.toggleChrome();
    }, st.mode === "panel" || st.mode === "webtoon" ? 0 : 230);
  };
  add(st.stage, "pointerup", up);
  add(st.stage, "pointercancel", (e) => { pts.delete(e.pointerId); down = null; pinch = null; });
  add(st.stage, "wheel", (e) => {
    if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); return; }
    if (st.mode === "width" || st.mode === "webtoon" || st.zoom.z > 1) return;
    e.preventDefault();
    const now = Date.now();
    if (now - (st.lastWheel || 0) < 320 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 6) return;
    st.lastWheel = now;
    if (e.deltaY + e.deltaX > 0) next(); else prev();
  }, { passive: false });
  const relayout = debounce(() => { if (P === st && st.mode === "panel") showPanel(false); }, 150);
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(relayout); ro.observe(st.stage); st.cleanup.push(() => ro.disconnect()); }
  st.slider.addEventListener("input", () => { rangeFill(st.slider); st.sliderLabel.textContent = `Page ${st.slider.value} of ${n}`; });
  st.slider.addEventListener("change", () => st.goTo(+st.slider.value - 1));
  st.offs.push(registerCommand({ id: "pages:mode", label: "Comic view: page, spread, width, webtoon or panels", icon: "tune", run: () => st.actions.mode(), keywords: ["comic", "manga", "panel", "webtoon"] }));
  await render();
}

function thumbsDialog(st, url) {
  let close;
  const made = [];
  const grid = h("div.pv-thumbs", Array.from({ length: st.total }, (_, i) => {
    const img = h("img", { alt: "", loading: "lazy", draggable: false });
    const b = h("button.pv-thumb" + (i === st.page ? ".on" : ""), { type: "button", "aria-label": `Page ${i + 1}`, onclick: () => { close(); st.goTo(i); } }, img, h("span", String(i + 1)));
    made.push([i, img]);
    return b;
  }));
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const [i, img] = made.find((m) => m[1].parentNode === e.target) || [];
    if (img && !img.src) url(i).then((s) => { if (s) img.src = s; });
    io.unobserve(e.target);
  }), { rootMargin: "400px" });
  dialog({ title: `${st.total} pages`, wide: true, body: grid, actions: [{ label: "Close" }], onOpen: (_b, c) => {
    close = () => { io.disconnect(); c(); };
    grid.querySelectorAll(".pv-thumb").forEach((t) => io.observe(t));
    const cur = grid.querySelector(".on"); if (cur) { cur.scrollIntoView({ block: "center" }); cur.focus(); }
  } });
}

/* ------------------------------------------------------ panel detection */
// Draws the page small, finds the background colour from the corners, then
// looks for horizontal gutters (rows that are almost all background) to cut
// the page into tiers, and vertical gutters inside each tier to cut panels.
// Pages with no clear gutters (splash pages) become a single panel.
export async function findPanels(img, rtl = false) {
  const full = [{ x: 0, y: 0, w: 1, h: 1 }];
  try {
    const W = 220, H = Math.max(40, Math.round(W * (img.naturalHeight / Math.max(1, img.naturalWidth))));
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const lum = (x, y) => { const i = (y * W + x) * 4; return 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; };
    const corners = [lum(1, 1), lum(W - 2, 1), lum(1, H - 2), lum(W - 2, H - 2)].sort((a, b) => a - b);
    const bg = (corners[1] + corners[2]) / 2;
    const isBg = (x, y) => Math.abs(lum(x, y) - bg) < 28;
    const gaps = (len, other, test, from, to) => {
      // returns [start,end) runs of content along an axis
      const runs = [];
      let s = -1;
      for (let i = 0; i < len; i++) {
        let bgCount = 0;
        for (let j = from; j < to; j++) if (test(i, j)) bgCount++;
        const blank = bgCount >= (to - from) * 0.97;
        if (!blank && s < 0) s = i;
        if (blank && s >= 0) { runs.push([s, i]); s = -1; }
      }
      if (s >= 0) runs.push([s, len]);
      return runs.filter((r) => r[1] - r[0] >= len * 0.06);
    };
    const tiers = gaps(H, W, (y, x) => isBg(x, y), 0, W);
    if (!tiers.length) return full;
    const out = [];
    for (const [y0, y1] of tiers) {
      let cols = gaps(W, H, (x, y) => isBg(x, y), y0, y1);
      if (!cols.length) cols = [[0, W]];
      if (rtl) cols.reverse();
      for (const [x0, x1] of cols) out.push({ x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H });
    }
    if (out.length <= 1 || out.length > 16) return full;
    return out;
  } catch { return full; }
}
