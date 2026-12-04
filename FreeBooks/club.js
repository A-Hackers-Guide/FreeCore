// FreeBooks book clubs, with no server: a club (book, reading schedule and
// discussion questions) is packed into a share code that travels inside a
// link (#/club?c=FBC1...). Whoever opens it gets the same plan on their own
// device. Clubs, your notes and check-marks stay in localStorage "freebooks.clubs".
import { h, toast, dialog, confirmDialog, shareOrCopy, downloadBlob, plural, uid, onboarding, notify, debounce } from "../core/core.js";
import { store, getBook, allProgress } from "./store.js";
import { planClub, clubNow, clubPace, encodeClub, decodeClub, clubIcs, ymd } from "./logic.js";
import { chapterTitles } from "./study.js";
import { emptyState, btn, bookHref, readHref, go, backLink } from "./ui.js";
import { myBooks } from "./profiles.js";

export const clubs = () => store.get("clubs", []);
const saveClubs = (list) => store.set("clubs", list);
const getClub = (id) => clubs().find((c) => c.id === id);
function putClub(c) { const list = clubs(); const i = list.findIndex((x) => x.id === c.id); if (i >= 0) list[i] = c; else list.unshift(c); saveClubs(list); }
const linkFor = (c) => location.origin + location.pathname + "#/club?c=" + encodeClub(c);
const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const shareable = (key = "") => /^(g\d+|se:|ia:)/.test(key);

/* --------------------------------------------------------------- create */
export async function newClubDialog(bookId = "") {
  const books = (await myBooks()).sort((a, b) => (b.lastOpened || b.added || 0) - (a.lastOpened || a.added || 0));
  if (!books.length) { toast("Add a book to your library first."); return; }
  const sel = h("select.input", { "aria-label": "Book" }, books.map((b) => h("option", { value: b.id, selected: b.id === bookId }, b.title + (b.author ? " — " + b.author : ""))));
  const name = h("input.input", { placeholder: "e.g. Thursday readers" });
  const start = h("input.input", { type: "date", value: ymd(new Date(Date.now() + 7 * 864e5)) });
  const n = h("input.input", { type: "number", min: "1", max: "52", value: "4", style: "max-width:7em" });
  const every = h("select.input", [[7, "Every week"], [14, "Every 2 weeks"], [3, "Every 3 days"], [1, "Every day"], [30, "Every month"]].map(([v, l]) => h("option", { value: v }, l)));
  const qs = h("input", { type: "checkbox", checked: true });
  const body = h("div.stack",
    h("label.field", h("span", "Book"), sel), h("label.field", h("span", "Club name (optional)"), name),
    h("div.row.wrap", h("label.field", h("span", "First meeting"), start), h("label.field", h("span", "Meetings"), n), h("label.field", h("span", "How often"), every)),
    h("label.row", qs, h("span", "Add starter discussion questions (you can edit them)")),
    h("p.small.muted", "The chapters are split evenly between meetings. You'll get a link to send to the others; it holds the whole plan, so nothing is uploaded."));
  const ok = await dialog({ title: "New book club", wide: true, body, actions: [{ label: "Cancel" }, { label: "Create", primary: true, value: true }] });
  if (!ok) return;
  const rec = await getBook(sel.value);
  let titles = rec.downloaded ? await chapterTitles(rec.id) : [];
  if (!titles.length) titles = Array.from({ length: rec.chapters || 10 }, (_, i) => rec.chapters ? `Section ${i + 1}` : `Part ${i + 1} (${i * 10}–${(i + 1) * 10}%)`);
  const plan = planClub({ chapters: titles, sessions: +n.value || 4, start: start.value || ymd(), every: +every.value || 7, name: name.value.trim(), questions: qs.checked,
    book: { title: rec.title, author: rec.author || "", key: shareable(rec.id) ? rec.id : "", url: (rec.source && rec.source.url) || "" } });
  const club = { ...plan, id: uid(), bookId: rec.id, created: Date.now(), done: {}, notes: {}, owner: true };
  putClub(club);
  go("#/club?id=" + club.id);
}

export async function joinDialog() {
  const input = h("textarea.input", { rows: 3, placeholder: "Paste the club link or code (FBC1.…)", "aria-label": "Club link or code" });
  const v = await dialog({ title: "Join a book club", body: h("div.stack", input), actions: [{ label: "Cancel" }, { label: "Continue", primary: true, value: () => input.value }] });
  if (!v) return;
  try { decodeClub(v); go("#/club?c=" + /FBC1\.[A-Za-z0-9_-]+/.exec(v)[0]); } catch (e) { toast(e.message); }
}

/* ----------------------------------------------------------------- pages */
export async function clubPage(q = {}) {
  if (q.c) return previewPage(q.c);
  if (q.id) { const c = getClub(q.id); if (c) return detailPage(c); }
  const page = h("div.page.club-page");
  const list = clubs();
  page.append(h("div.page-head", h("h1", "Book clubs"), btn("primary", "add", "New club", () => newClubDialog()), btn("ghost", "link", "Join with a link", () => joinDialog())));
  if (!list.length) {
    page.append(emptyState("chat", "Read together", "Make a reading schedule with discussion questions for any book, then send the link to friends, a class or a family. No accounts, no server: the link holds the plan.",
      btn("primary", "add", "New club", () => newClubDialog()), btn("", "link", "Join with a link", () => joinDialog())));
    return page;
  }
  const prog = await allProgress();
  page.append(h("div.list.club-list", list.map((c) => {
    const now = clubNow(c);
    const s = c.sessions[now.index];
    const pace = c.bookId && prog[c.bookId] ? clubPace(c, prog[c.bookId].ch || 0) : null;
    return h("a.item.club-item", { href: "#/club?id=" + c.id },
      h("span.club-dot", { "aria-hidden": "true" }, "📚"),
      h("span.meta", h("span.title", c.name), h("span.sub", [c.book.title, now.index < 0 ? "Finished" : now.today ? "Meeting today" : `Next: ${fmtDate(s.date)} · ${s.label}`, pace === "behind" ? "You're behind" : pace === "ahead" ? "You're ahead" : ""].filter(Boolean).join(" · "))));
  })));
  setTimeout(() => {
    if (!/^#\/club(\?|$)/.test(location.hash) || location.hash.includes("id=")) return;
    onboarding("books-club", [{ target: ".club-list .item", title: "Your clubs", text: "Open a club to see what to read before each meeting, the questions, and your notes." }]);
    // The tour is pinned to this page: leaving it skips the tour.
    addEventListener("hashchange", () => { const skip = document.querySelector(".fc-tour-layer .fc-tour .btn.ghost"); if (skip) skip.click(); }, { once: true });
  }, 400);
  return page;
}

function previewPage(code) {
  const page = h("div.page.club-page");
  let c;
  try { c = decodeClub(code); } catch (e) { page.append(backLink(), emptyState("warning", "Couldn't read this club", e.message, btn("", "link", "Paste another link", () => joinDialog()))); return page; }
  const existing = clubs().find((x) => x.code === code);
  page.append(backLink(), h("p.eyebrow", "Book club invitation"), h("h1", c.name),
    h("p", h("strong", c.book.title), c.book.author ? " by " + c.book.author : ""),
    h("p.small.muted", `${plural(c.sessions.length, "meeting")}, ${fmtDate(c.sessions[0].date)} to ${fmtDate(c.sessions[c.sessions.length - 1].date)}.`),
    sessionsList(c, { preview: true }),
    h("div.row.wrap",
      existing ? h("a.btn.primary", { href: "#/club?id=" + existing.id }, "Open your copy") : btn("primary", "check", "Join this club", async () => {
        const id = uid();
        const lib = c.book.key ? await getBook(c.book.key) : null;
        const mine = lib || (await myBooks()).find((b) => b.title.toLowerCase() === c.book.title.toLowerCase());
        putClub({ ...c, id, code, bookId: mine ? mine.id : "", created: Date.now(), done: {}, notes: {} });
        toast("Joined. It's saved on this device.");
        go("#/club?id=" + id);
      })));
  return page;
}

function sessionsList(c, { preview = false, ch = null, save = null } = {}) {
  const now = clubNow(c);
  return h("ol.club-sessions", c.sessions.map((s, i) => {
    const notes = h("textarea.input", { rows: 3, placeholder: "Your thoughts for the meeting…", "aria-label": "Notes for meeting " + (i + 1), oninput: debounce(() => { c.notes = { ...(c.notes || {}), [i]: notes.value }; save(); }, 400) }, (c.notes || {})[i] || "");
    const done = h("input", { type: "checkbox", checked: !!(c.done || {})[i], onchange: () => { c.done = { ...(c.done || {}), [i]: done.checked }; save(); } });
    const read = ch != null && ch > s.to;
    return h("li.card.club-session" + (i === now.index ? ".now" : "") + (read ? ".read" : ""),
      h("div.row", h("strong.grow", `${fmtDate(s.date)}${i === now.index ? (now.today ? " · today" : ` · in ${plural(now.days, "day")}`) : ""}`), preview ? null : h("label.row.small", done, "Met")),
      h("p", "Read: ", h("strong", s.label)),
      s.q && s.q.length ? h("ul.club-q", s.q.map((x) => h("li", x))) : null,
      preview ? null : h("div.row.wrap",
        c.bookId ? h("a.btn.ghost.sm", { href: readHref(c.bookId) + "?ch=" + s.from }, "Read this part") : null,
        h("button.btn.ghost.sm", { type: "button", onclick: async () => {
          const ta = h("textarea.input", { rows: 6, "aria-label": "Questions, one per line" }, (s.q || []).join("\n"));
          const v = await dialog({ title: "Discussion questions", body: h("div.stack", h("p.small.muted", "One question per line."), ta), actions: [{ label: "Cancel" }, { label: "Save", primary: true, value: () => ta.value }] });
          if (v == null) return;
          s.q = v.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12);
          save(true);
        } }, "Edit questions")),
      preview ? null : notes);
  }));
}

async function detailPage(c) {
  const page = h("div.page.club-page");
  const prog = c.bookId ? (await allProgress())[c.bookId] : null;
  const rec = c.bookId ? await getBook(c.bookId) : null;
  const rerender = () => dispatchEvent(new HashChangeEvent("hashchange"));
  const save = (full) => { putClub(c); if (full) rerender(); };
  const pace = prog ? clubPace(c, prog.ch || 0) : null;
  const paceText = { on: "You're on track.", ahead: "You're ahead of the schedule.", behind: "You're behind: catch up before the next meeting.", done: "This club has finished." }[pace] || "";
  page.append(h("a.back-link", { href: "#/club" }, "‹ Book clubs"),
    h("div.page-head", h("h1", c.name)),
    h("p", h("strong", c.book.title), c.book.author ? " by " + c.book.author : ""),
    paceText ? h("p.club-pace." + pace, paceText) : null,
    h("div.row.wrap.club-actions",
      rec && rec.downloaded ? h("a.btn.primary", { href: readHref(rec.id) }, "Read") : rec ? h("a.btn.primary", { href: bookHref(rec.id) }, "Get the book") : c.book.key ? h("a.btn.primary", { href: bookHref(c.book.key) }, "Get the book") : btn("primary", "search", "Find a free copy", () => go("#/search?q=" + encodeURIComponent(c.book.title))),
      btn("ghost", "share", "Invite (share link)", () => shareOrCopy({ title: c.name, text: `Join my book club "${c.name}" for ${c.book.title} in FreeBooks`, url: linkFor(c) })),
      btn("ghost", "today", "Add to calendar", () => { downloadBlob(new Blob([clubIcs(c)], { type: "text/calendar" }), (c.name || "book-club").replace(/[^\w-]+/g, "-").toLowerCase() + ".ics"); }),
      btn("ghost", "delete", "Leave / delete", async () => { if (await confirmDialog("Delete this club?", "Your notes for it are removed from this device. Others keep their copies.", "Delete", true)) { saveClubs(clubs().filter((x) => x.id !== c.id)); go("#/club"); } })),
    sessionsList(c, { ch: prog ? prog.ch || 0 : null, save }));
  return page;
}

/* ---------------------------------------------- meeting-day reminder (once a day) */
export function clubReminder() {
  const today = ymd();
  if (store.get("clubNotified", "") === today) return;
  const c = clubs().find((x) => clubNow(x).today);
  if (!c) return;
  store.set("clubNotified", today);
  const s = c.sessions[clubNow(c).index];
  notify(`Book club today: ${c.name}`, { body: `Read: ${s.label}`, tag: "freebooks-club", url: location.pathname + "#/club?id=" + c.id });
}
