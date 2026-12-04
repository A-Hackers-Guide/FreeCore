// FreeBooks highlights review (on this device): a short daily
// review of your highlights with spaced repetition, a highlight of the day,
// CSV export, and quotes as shareable image cards (drawn on a canvas here).
import { h, icon, toast, dialog, fmt, clamp, downloadBlob, sendToMessenger, hashColor } from "../core/core.js";
import { store, allHighlights, allBooks, saveHighlight, today } from "./store.js";
import { visible } from "./profiles.js";
import { emptyState, btn, go, bookHref, cover, plural } from "./ui.js";
import { quoteCard as chatQuoteCard, sendCard, sendLabel } from "./cards.js";

const STEPS = [1, 3, 7, 14, 30, 60, 120, 240]; // days until the next showing
const srsAll = () => store.get("srs", {});
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };

export async function myHighlights() {
  const [hls, books] = await Promise.all([allHighlights(), allBooks()]);
  const bk = Object.fromEntries(books.map((b) => [b.id, b]));
  return hls.filter((x) => !bk[x.bookId] || visible(bk[x.bookId])).map((x) => ({ ...x, book: bk[x.bookId] || { id: x.bookId, title: "Removed book", author: "" } }));
}

// Today's review set: highlights that are due, then a few never-seen ones.
export async function dueToday() {
  const all = await myHighlights();
  const srs = srsAll();
  const t = today();
  const done = store.get("reviewDone", {});
  const doneIds = done.date === t ? new Set(done.ids) : new Set();
  const per = store.get("reviewCount", 5);
  const due = all.filter((x) => srs[x.id] && srs[x.id].due <= t && !doneIds.has(x.id)).sort((a, b) => srs[a.id].due.localeCompare(srs[b.id].due));
  // Fresh highlights: stable "random" order for the day.
  const seed = (s) => { let x = 0; for (const c of s + t) x = (x * 31 + c.charCodeAt(0)) | 0; return x; };
  const fresh = all.filter((x) => !srs[x.id] && !doneIds.has(x.id)).sort((a, b) => seed(a.id) - seed(b.id));
  const left = Math.max(0, per - doneIds.size);
  return { items: [...due, ...fresh].slice(0, left), total: all.length, doneToday: doneIds.size, per };
}

function grade(id, how) {
  const srs = srsAll();
  const cur = srs[id] || { step: -1 };
  const step = how === "again" ? 0 : how === "easy" ? Math.min(STEPS.length - 1, cur.step + 2) : Math.min(STEPS.length - 1, cur.step + 1);
  srs[id] = { ...cur, step, due: addDays(how === "again" ? 1 : STEPS[step]), seen: (cur.seen || 0) + 1 };
  store.set("srs", srs);
  const t = today();
  store.update("reviewDone", {}, (d) => (d.date === t ? { date: t, ids: [...new Set([...d.ids, id])] } : { date: t, ids: [id] }));
  // Review streak
  const rs = store.get("reviewStreak", { last: "", n: 0 });
  if (rs.last !== t) store.set("reviewStreak", { last: t, n: rs.last === addDays(-1) ? rs.n + 1 : 1 });
}
export const reviewStreak = () => { const rs = store.get("reviewStreak", { last: "", n: 0 }); return rs.last === today() || rs.last === addDays(-1) ? rs.n : 0; };

export async function reviewPage() {
  const page = h("div.page.review-page");
  const { items, total, doneToday, per } = await dueToday();
  const fav = srsAll();
  page.append(h("div.page-head", h("h1", "Daily review"),
    h("select.input.sm-select", { "aria-label": "Highlights per day", onchange: (e) => { store.set("reviewCount", +e.target.value); dispatchEvent(new HashChangeEvent("hashchange")); } },
      [3, 5, 10, 15, 20].map((n) => h("option", { value: String(n), selected: n === per }, `${n} a day`)))));
  if (!total) {
    page.append(emptyState("note", "Nothing to review yet", "Highlight passages while you read. Each day FreeBooks brings a few back, spaced out so the ones you want to remember stick.", h("a.btn.primary", { href: "#/library" }, "Your library")));
    return page;
  }
  const box = h("div.review-box");
  page.append(h("p.small.muted", `Spaced repetition: highlights you mark "Good" come back after longer and longer gaps. ${reviewStreak() ? `Review streak: ${plural(reviewStreak(), "day")}.` : ""}`), box);
  let i = 0;
  const show = () => {
    const x = items[i];
    if (!x) {
      box.replaceChildren(h("div.card.review-done", h("span", { html: icon("check"), style: "display:contents" }), h("h2", "All done for today"),
        h("p.muted", `You reviewed ${plural(doneToday + i, "highlight")}. Come back tomorrow for more.`),
        h("div.row.wrap.center", h("a.btn", { href: "#/notes" }, "All highlights"), btn("ghost", "add", "Review 5 more", () => { store.set("reviewCount", per + 5); dispatchEvent(new HashChangeEvent("hashchange")); }))));
      return;
    }
    const isFav = !!(fav[x.id] && fav[x.id].fav);
    box.replaceChildren(h("article.card.review-card",
      h("div.small.muted", `${i + 1 + doneToday} of ${per} today`),
      h("blockquote.review-q", x.text),
      x.note ? h("p.nt", x.note) : null,
      h("div.row.review-src", h("div.rv-cover", cover(x.book, { size: "mini" })), h("div.grow", h("strong", x.book.title), h("div.small.muted", [x.book.author, x.chTitle].filter(Boolean).join(" · ")))),
      h("div.row.wrap.review-actions",
        btn("", "replay10", "Again", () => { grade(x.id, "again"); i++; show(); }, { title: "Show again tomorrow" }),
        btn("primary", "check", "Good", () => { grade(x.id, "good"); i++; show(); }, { title: "Show again later" }),
        btn("", "forward10", "Easy", () => { grade(x.id, "easy"); i++; show(); }, { title: "Show again much later" })),
      h("div.row.wrap.review-more",
        btn("ghost.sm", isFav ? "heart" : "heart", isFav ? "Favourite ✓" : "Favourite", () => { const s = srsAll(); s[x.id] = { ...(s[x.id] || { step: -1, due: today() }), fav: !isFav }; store.set("srs", s); fav[x.id] = s[x.id]; show(); }),
        btn("ghost.sm", "photo", "Image card", () => quoteCardDialog(x.text, x.book, x.note)),
        x.book.downloaded ? h("a.btn.ghost.sm", { href: `#/read/${encodeURIComponent(x.bookId)}?ch=${x.ch}&off=${x.start}` }, "Open in book") : h("a.btn.ghost.sm", { href: bookHref(x.bookId) }, "Book details"))));
  };
  show();
  return page;
}

// Highlight of the day for the home page (same one all day).
export async function highlightOfTheDay() {
  const all = await myHighlights();
  if (!all.length) return null;
  const favs = srsAll();
  const pool = all.filter((x) => favs[x.id] && favs[x.id].fav);
  const list = pool.length >= 3 ? pool : all;
  let x = 0; for (const c of today()) x = (x * 31 + c.charCodeAt(0)) | 0;
  return list[Math.abs(x) % list.length];
}

/* ------------------------------------------------------------------ CSV */
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function highlightsCsv(list) {
  const rows = [["Book", "Author", "Chapter", "Highlight", "Note", "Colour", "Created"]];
  for (const x of list) rows.push([x.book ? x.book.title : x.bookTitle || "", x.book ? x.book.author : "", x.chTitle || "", x.text, x.note || "", x.color || "", new Date(x.created || 0).toISOString()]);
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
export async function exportCsv(list) {
  list = list || (await myHighlights());
  if (!list.length) { toast("No highlights to export yet."); return; }
  downloadBlob(new Blob([highlightsCsv(list)], { type: "text/csv;charset=utf-8" }), `freebooks-highlights-${today()}.csv`);
}

/* ---------------------------------------------------------- quote cards */
const CARD_THEMES = {
  paper: { bg: "#fbf7ef", fg: "#2a2420", muted: "#7a6a58", accent: "#a4652a" },
  night: { bg: "#17181c", fg: "#ece6dc", muted: "#9b958b", accent: "#e0a463" },
  sepia: { bg: "#f1e4c8", fg: "#4b3a2a", muted: "#8b7558", accent: "#8a4f1c" },
  colour: null, // from the book's colour
};

export function quoteCard(text, book = {}, { theme = "paper", note = "" } = {}) {
  const S = 1080;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const g = c.getContext("2d");
  const t = CARD_THEMES[theme] || { bg: hashColor((book.title || "") + (book.author || "")), fg: "#fff", muted: "rgba(255,255,255,.75)", accent: "rgba(255,255,255,.9)" };
  g.fillStyle = t.bg; g.fillRect(0, 0, S, S);
  const serif = 'Georgia, "Iowan Old Style", "Palatino Linotype", serif';
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  g.fillStyle = t.accent; g.font = `700 220px ${serif}`; g.fillText("“", 70, 250);
  // Fit the quote: shrink the font until it fits the box.
  const quote = text.replace(/\s+/g, " ").trim();
  const maxW = S - 200;
  let size = 64, lines = [];
  const wrapLines = (sz) => {
    g.font = `400 ${sz}px ${serif}`;
    const out = []; let line = "";
    for (const w of quote.split(" ")) {
      const test = line ? line + " " + w : w;
      if (g.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
    }
    if (line) out.push(line);
    return out;
  };
  for (; size >= 26; size -= 3) { lines = wrapLines(size); if (lines.length * size * 1.4 < 600) break; }
  if (lines.length * size * 1.4 >= 600) { const keep = Math.floor(600 / (size * 1.4)); lines = lines.slice(0, keep); lines[keep - 1] += "…"; }
  g.fillStyle = t.fg; g.font = `400 ${size}px ${serif}`;
  let y = 300 + (600 - lines.length * size * 1.4) / 2 + size;
  for (const l of lines) { g.fillText(l, 100, y); y += size * 1.4; }
  g.fillStyle = t.accent; g.fillRect(100, 900, 80, 5);
  g.fillStyle = t.fg; g.font = `700 36px ${sans}`;
  let title = book.title || ""; while (g.measureText(title).width > maxW && title.length > 6) title = title.slice(0, -2);
  g.fillText(title === book.title ? title : title + "…", 100, 960);
  g.fillStyle = t.muted; g.font = `400 30px ${sans}`;
  g.fillText([book.author, note ? "" : null].filter(Boolean).join(""), 100, 1004);
  g.font = `500 22px ${sans}`; g.textAlign = "right"; g.fillText("FreeBooks", S - 80, 1004);
  return c;
}

export function quoteCardDialog(text, book = {}, note = "") {
  let theme = store.get("cardTheme", "paper");
  const holder = h("div.card-preview");
  const draw = () => { const c = quoteCard(text, book, { theme, note }); c.className = "quote-canvas"; holder.replaceChildren(c); return c; };
  let canvas = draw();
  const seg = h("div.seg", Object.keys(CARD_THEMES).map((k) => h("button" + (k === theme ? ".on" : ""), { type: "button", onclick: (e) => {
    theme = k; store.set("cardTheme", k); canvas = draw();
    seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget));
  } }, k[0].toUpperCase() + k.slice(1))));
  const name = `quote-${(book.title || "book").replace(/[^\w-]+/g, "-").slice(0, 40)}.png`;
  const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
  const qText = `"${text}"\n— ${book.title || ""}${book.author ? ", " + book.author : ""}`;
  dialog({ title: "Quote card", wide: true, body: h("div.stack", holder, seg, h("p.small.muted", "Made on this device. FreeMessenger gets the quote as text; use Share or Save to send the image.")),
    actions: [{ label: "Close" }, { label: sendLabel(), value: "msg" }, { label: "Save", value: "save" }, { label: "Share", value: "share", primary: true }] }).then(async (v) => {
    if (v === "save") downloadBlob(await blob(), name);
    else if (v === "msg") sendCard(chatQuoteCard(text, book), qText); // a quote card for catalogue books (cards.js), else text
    else if (v === "share") {
      const f = new File([await blob()], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: qText }).catch(() => {});
      else { downloadBlob(f, name); toast("Image saved (this browser can't share files)."); }
    }
  });
}
