// FreeBooks reading insights (StoryGraph / Kobo Reading Life / Kindle ideas,
// computed on this device): a year heatmap, goal pace, finish-date forecasts,
// your reading mix by mood, pace, format and language, achievements, and a
// per-book reading journal on the book page.
import { h, icon, toast, fmt } from "../core/core.js";
import { store, allStats, allProgress, getBook, highlightsFor } from "./store.js";
import { heatmapWeeks, goalPace, bookDailySec, forecastFinish, readingMix, achievements } from "./logic.js";
import { vocabList } from "./vocab.js";
import { plural, readHref, cover } from "./ui.js";

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: "short" }));
const dayLabel = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }); };

/* ------------------------------------------------------------- heatmap */
export function heatmapCard(stats, goalMin = 20, { weeks = 53, title = "Your reading year", perBook = null } = {}) {
  const src = perBook ? Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { sec: ((v.books || {})[perBook]) || 0 }])) : stats;
  const hm = heatmapWeeks(src, { weeks, goalMin });
  const grid = h("div.hm-grid", { style: { "--weeks": weeks }, role: "img", "aria-label": `${title}: read on ${hm.daysRead} days, ${fmt.duration(hm.total)} in total` },
    hm.weeks.map((col) => h("div.hm-col", col.map((c) => h("i.hm-c.l" + c.level + (c.future ? ".fut" : ""), { dataset: { k: c.key, s: c.sec }, title: c.future ? "" : `${dayLabel(c.key)}: ${c.sec ? fmt.duration(c.sec) : "no reading"}` })))));
  const months = h("div.hm-months", { style: { "--weeks": weeks } }, hm.weeks.map((col) => h("span", col[0].month != null ? MONTHS[col[0].month] : "")));
  grid.addEventListener("click", (e) => { const c = e.target.closest(".hm-c"); if (c && !c.classList.contains("fut")) toast(`${dayLabel(c.dataset.k)}: ${+c.dataset.s ? fmt.duration(+c.dataset.s) : "no reading"}`); });
  const scroller = h("div.hm-scroll", months, grid);
  setTimeout(() => { scroller.scrollLeft = scroller.scrollWidth; }, 0);
  return h("section.card.hm-card",
    h("div.row", h("h2.sm-h.grow", title), h("span.small.muted", `${plural(hm.daysRead, "day")} · ${fmt.duration(hm.total)}`)),
    scroller,
    h("div.row.hm-legend.small.muted", h("span", "Less"), [0, 1, 2, 3, 4].map((l) => h("i.hm-c.l" + l)), h("span", "More"), h("span.grow"), h("span", `Darkest = ${goalMin * 2}+ min (twice your daily goal)`)));
}

/* ---------------------------------------------------------- goal pace */
export function paceLine(books, g) {
  const year = new Date().getFullYear();
  const finished = books.filter((b) => b.status === "finished" && b.finishedAt && new Date(b.finishedAt).getFullYear() === year).length;
  const p = goalPace({ finished, goal: g.books });
  const weeksLeft = Math.max(1, Math.round((new Date(year + 1, 0, 1) - new Date()) / (7 * 86400000)));
  const need = weeksLeft <= 6 ? `${plural(p.left, "book")} to go in the last ${plural(weeksLeft, "week")} of the year` : `about ${p.perMonth} a month to reach ${g.books}`;
  const text = p.status === "done" ? `Goal reached: ${finished} of ${g.books} books this year.`
    : p.status === "ahead" ? `${plural(Math.floor(p.diff), "book")} ahead of schedule. Keep it up!`
    : p.status === "behind" ? `${plural(Math.ceil(-p.diff), "book")} behind schedule: ${need}.`
    : `On track for ${g.books} books this year.`;
  return h("p.pace-line.pace-" + p.status, h("span", { html: icon(p.status === "behind" ? "flag" : "check"), style: "display:contents" }), " " + text);
}

/* ---------------------------------------------------------- forecasts */
export function forecastFor(b, p, stats) {
  if (!b || !p) return null;
  const f = forecastFinish({ pct: p.pct || 0, readSec: b.readSec || 0, dailySec: bookDailySec(stats, b.id) });
  if (!f || !f.remainingSec) return null;
  const left = `about ${fmt.duration(f.remainingSec)} left`;
  if (!f.date) return left + " at your pace";
  const [y, m, d] = f.date.split("-").map(Number);
  const when = f.days <= 1 ? "tomorrow" : f.days <= 6 ? new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long" }) : new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${left} · finish ${f.days <= 6 ? "by " : "around "}${when} at your recent pace`;
}
export function forecastCard(books, prog, stats) {
  const reading = books.filter((b) => b.status === "reading" && prog[b.id]).sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0)).slice(0, 6);
  const rows = reading.map((b) => [b, forecastFor(b, prog[b.id], stats)]).filter(([, t]) => t);
  if (!rows.length) return null;
  return h("section",
    h("div.section", h("h2", "When you'll finish")),
    h("div.list.fc-list", rows.map(([b, t]) => h("a.item", { href: b.downloaded ? readHref(b.id) : "#/book/" + encodeURIComponent(b.id) },
      h("span.thumb.cv", cover(b, { size: "mini" })), h("span.meta", h("span.title", b.title), h("span.sub", `${Math.floor((prog[b.id].pct || 0) * 100)}% · ${t}`))))));
}

/* ---------------------------------------------------------- reading mix */
const barList = (pairs, total, cls = "") => h("div.mix-bars" + cls, pairs.map(([k, n]) => h("div.mix-row", h("span.mix-k.ellipsis", k), h("span.mix-bar", h("i", { style: { width: Math.max(4, (n / total) * 100) + "%" } })), h("span.mix-n.small.muted", String(n)))));
const LANG_NAMES = (code) => { try { return new Intl.DisplayNames(undefined, { type: "language" }).of(code) || code; } catch { return code; } };
export function mixCard(books) {
  const m = readingMix(books);
  if (m.n < 2) return null;
  const blocks = [];
  if (m.moods.length) blocks.push(h("div.mix-block", h("h3", "Moods"), barList(m.moods.slice(0, 8), m.moods[0][1])));
  if (m.pace.length) blocks.push(h("div.mix-block", h("h3", "Pace"), barList(m.pace.map(([k, n]) => [k[0].toUpperCase() + k.slice(1), n]), Math.max(...m.pace.map((x) => x[1])))));
  if (m.langs.length > 1) blocks.push(h("div.mix-block", h("h3", "Languages"), barList(m.langs.map(([k, n]) => [LANG_NAMES(k), n]), m.langs[0][1])));
  if (m.formats.length > 1) blocks.push(h("div.mix-block", h("h3", "Formats"), barList(m.formats, m.formats[0][1])));
  if (m.authors.length > 1) blocks.push(h("div.mix-block", h("h3", "Most-read authors"), barList(m.authors.slice(0, 6), m.authors[0][1])));
  return h("section",
    h("div.section", h("h2", "Your reading mix")),
    h("p.small.muted", `${plural(m.n, "book")} you've read or are reading` + (m.avgRating ? ` · average rating ${m.avgRating} ★` : "") + (m.hours ? ` · ${m.hours} hours` : "") + ". Tag moods and pace on a book's page."),
    blocks.length ? h("div.mix-grid", blocks) : h("p.small.muted", "Add moods and pace to finished books to see your mix."));
}

/* ---------------------------------------------------------- achievements */
export function achievementsCard(books, stats, highlights) {
  const srs = store.get("srs", {});
  const reviewed = Object.values(srs).reduce((s, x) => s + (x.seen || 0), 0);
  const list = achievements({ stats, books, highlights, vocab: vocabList().length, reviewed });
  const got = list.filter((a) => a.got).length;
  // Toast newly unlocked ones (once each).
  const seen = new Set(store.get("badges", []));
  const fresh = list.filter((a) => a.got && !seen.has(a.id));
  if (fresh.length) { store.set("badges", [...seen, ...fresh.map((a) => a.id)]); if (seen.size) setTimeout(() => toast(`Achievement unlocked: ${fresh.map((a) => a.title).join(", ")}`), 400); }
  return h("section#achievements",
    h("div.section", h("h2", "Achievements"), h("span.small.muted", `${got} of ${list.length}`)),
    h("div.badge-grid", list.map((a) => h("div.ach" + (a.got ? ".got" : ""), { title: a.desc, "aria-label": `${a.title}: ${a.desc}${a.got ? " (unlocked)" : ` (${a.value} of ${a.target})`}` },
      h("span.ach-ic", { html: icon(a.icon) }),
      h("strong", a.title), h("span.small.muted", a.desc),
      a.got ? h("span.small.ach-ok", "Unlocked") : h("span.ach-bar", h("i", { style: { width: a.progress * 100 + "%" } }))))));
}

/* --------------------------------------------- per-book reading journal */
export async function bookJournalSection(id) {
  const [rec, stats, prog, hls] = await Promise.all([getBook(id), allStats(), allProgress(), highlightsFor(id)]);
  if (!rec) return null;
  const days = Object.keys(stats).filter((k) => ((stats[k].books || {})[id] || 0) >= 30).sort();
  if (!days.length && !rec.readSec) return null;
  const total = days.reduce((s, k) => s + stats[k].books[id], 0);
  const p = prog[id];
  const fc = rec.status !== "finished" ? forecastFor(rec, p, stats) : null;
  const facts = [
    days.length ? `Started ${dayLabel(days[0])}` : "",
    days.length > 1 ? `last read ${dayLabel(days[days.length - 1])}` : "",
    days.length ? `${plural(days.length, "day")} of reading` : "",
    total ? `${fmt.duration(total)} in total, about ${fmt.duration(total / Math.max(1, days.length))} a day` : rec.readSec ? `${fmt.duration(rec.readSec)} in total` : "",
    hls.length ? plural(hls.length, "highlight") : "",
    rec.status === "finished" && rec.finishedAt && days.length ? `finished in ${plural(Math.max(1, Math.round((rec.finishedAt - new Date(days[0]).getTime()) / 86400000) + 1), "day")}` : "",
  ].filter(Boolean);
  return h("section.book-journal",
    h("h2.sm-h", "Your reading journal"),
    h("p.small.muted", facts.join(" · ")),
    fc ? h("p.small", fc) : null,
    days.length ? heatmapCard(stats, 20, { weeks: 18, title: "Days you read this book", perBook: id }) : null);
}
