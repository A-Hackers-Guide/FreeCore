// FreeBooks reading journal (StoryGraph / Goodreads ideas, all on this device):
// star ratings with halves, private reviews, mood and pace tags, "did not finish",
// series tracking, reading challenges, a shareable year-in-books card and a
// want-to-read shuffle.
import { h, icon, toast, dialog, menu, promptDialog, confirmDialog, fmt, clamp, hashColor, shuffleArray, downloadBlob, uid } from "../core/core.js";
import { store, getBook, patchBook, allStats, streakOf, on } from "./store.js";
import { addToLibrary } from "./books.js";
import { myBooks } from "./profiles.js";
import { tile, emptyState, btn, go, bookHref, readHref, cover, plural } from "./ui.js";

export const MOODS = ["adventurous", "challenging", "dark", "emotional", "funny", "hopeful", "informative", "inspiring", "lighthearted", "mysterious", "reflective", "relaxing", "sad", "tense"];
export const PACES = [["slow", "Slow"], ["medium", "Medium"], ["fast", "Fast"]];

/* ---------------------------------------------------------------- stars */

export function starsText(r) { if (!r) return ""; return "★".repeat(Math.floor(r)) + (r % 1 ? "½" : ""); }

// Five stars; tapping the current star again gives a half star, a third time clears.
export function starPicker(value, onChange, { size = "" } = {}) {
  let v = value || 0;
  const wrap = h("div.stars" + (size ? "." + size : ""), { role: "radiogroup", "aria-label": "Your rating" });
  const paint = () => {
    wrap.replaceChildren(...[1, 2, 3, 4, 5].map((k) => {
      const fill = v >= k ? "full" : v >= k - 0.5 ? "half" : "";
      return h("button.star" + (fill ? "." + fill : ""), { type: "button", role: "radio", "aria-checked": String(Math.ceil(v) === k), "aria-label": `${k} star${k > 1 ? "s" : ""}`, onclick: () => {
        v = v === k ? k - 0.5 : v === k - 0.5 ? 0 : k;
        paint(); onChange(v);
      }, onkeydown: (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); v = clamp(v + 0.5, 0, 5); paint(); onChange(v); wrap.querySelectorAll(".star")[Math.max(0, Math.ceil(v) - 1)].focus(); }
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); v = clamp(v - 0.5, 0, 5); paint(); onChange(v); wrap.querySelectorAll(".star")[Math.max(0, Math.ceil(v) - 1)].focus(); }
      } }, "★");
    }), h("span.small.muted.star-v", v ? `${v} / 5` : "Not rated"));
  };
  paint();
  return wrap;
}

/* ------------------------------------------------- review block (book page) */

export function reviewBlock(key, item) {
  const box = h("section.card.review-card");
  const ensure = async () => (await getBook(key)) || (await addToLibrary(item, null));
  const render = async () => {
    const r = (await getBook(key)) || {};
    const moods = new Set(r.moods || []);
    const ta = h("textarea.input.review-ta", { rows: 3, placeholder: "What did you think? (private, kept on this device)", "aria-label": "Your review" }, r.review || "");
    ta.addEventListener("change", async () => { await ensure(); await patchBook(key, { review: ta.value.trim(), reviewedAt: Date.now() }); toast("Review saved."); });
    box.replaceChildren(
      h("div.row.wrap", h("h2.sm-h.grow", "Your rating & review"), r.status === "dnf" ? h("span.badge", "Did not finish") : null),
      starPicker(r.rating, async (v) => { await ensure(); await patchBook(key, { rating: v || null }); }),
      h("div.small.muted.lbl", "Moods"),
      h("div.chips.wrap", MOODS.map((m) => h("button.chip" + (moods.has(m) ? ".on" : ""), { type: "button", "aria-pressed": String(moods.has(m)), onclick: async (e) => {
        await ensure();
        moods.has(m) ? moods.delete(m) : moods.add(m);
        e.currentTarget.classList.toggle("on"); e.currentTarget.setAttribute("aria-pressed", String(moods.has(m)));
        await patchBook(key, { moods: [...moods] });
      } }, m))),
      h("div.row.wrap.top",
        h("div.field", h("span.small.muted", "Pace"), h("div.seg", PACES.map(([v, l]) => h("button" + (r.pace === v ? ".on" : ""), { type: "button", onclick: async () => { await ensure(); await patchBook(key, { pace: r.pace === v ? null : v }); render(); } }, l)))),
        h("div.field.grow", h("span.small.muted", "Series"), seriesLine(key, r, ensure, render))),
      ta);
  };
  render();
  return box;
}

function seriesLine(key, r, ensure, rerender) {
  const s = r.series;
  return h("div.row.wrap",
    s ? h("a.chip", { href: "#/series?name=" + encodeURIComponent(s.name) }, `${s.name}${s.n ? " #" + s.n : ""}`) : h("span.small.muted", "Not part of a series"),
    h("button.btn.ghost.sm", { type: "button", onclick: async () => {
      const all = await seriesNames();
      const name = await promptDialog("Series name", { value: s ? s.name : "", placeholder: all[0] || "e.g. Sherlock Holmes", okLabel: "Next" });
      if (name == null) return;
      if (!name.trim()) { await patchBook(key, { series: null }); rerender(); return; }
      const n = await promptDialog("Number in the series", { type: "number", value: s && s.n ? String(s.n) : "1", okLabel: "Save" });
      await ensure();
      await patchBook(key, { series: { name: name.trim(), n: n ? parseFloat(n) : null } });
      rerender();
    } }, s ? "Edit" : "Add to a series"));
}
async function seriesNames() { return [...new Set((await myBooks()).filter((b) => b.series).map((b) => b.series.name))].sort(); }

/* --------------------------------------------------------------- series */

export async function seriesPage(q = {}) {
  const page = h("div.page");
  const books = (await myBooks()).filter((b) => b.series && b.series.name);
  const groups = new Map();
  for (const b of books) { const k = b.series.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  page.append(h("div.page-head", h("h1", "Series")));
  if (!groups.size) {
    page.append(emptyState("library", "No series yet", "Open a book's details and use \"Add to a series\". FreeBooks then keeps the books in order and shows what to read next."));
    return page;
  }
  const only = q.name ? [[q.name, groups.get(q.name) || []]] : [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [name, list] of only) {
    list.sort((a, b) => (a.series.n ?? 999) - (b.series.n ?? 999));
    const done = list.filter((b) => b.status === "finished").length;
    const nextUp = list.find((b) => b.status !== "finished");
    page.append(h("section.card.series-card",
      h("div.row.wrap", h("h2.grow", name), h("span.small.muted", `${done} of ${list.length} read`)),
      h("div.bar", h("i", { style: { width: (done / Math.max(1, list.length)) * 100 + "%" } })),
      nextUp ? h("p.small", "Next up: ", h("a", { href: nextUp.downloaded ? readHref(nextUp.id) : bookHref(nextUp.id) }, `${nextUp.series.n ? "#" + nextUp.series.n + " " : ""}${nextUp.title}`)) : h("p.small", "Series complete!"),
      h("div.shelf.books", list.map((b) => tile(b, { href: b.downloaded ? readHref(b.id) : bookHref(b.id), badge: b.series.n ? "#" + b.series.n : null, sub: b.status === "finished" ? "Finished" : b.author })))));
  }
  return page;
}

/* ----------------------------------------------------------- TBR shuffle */

export async function tbrShuffle() {
  const want = (await myBooks()).filter((b) => b.status === "want");
  if (!want.length) { toast("Your want-to-read list is empty. Tap \"Want to read\" on any book first."); return; }
  const box = h("div.tbr");
  let pick = null, close;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-eink");
  const roll = () => {
    const order = shuffleArray([...want]);
    let i = 0;
    const steps = reduce || want.length < 2 ? 1 : 10;
    const tick = () => {
      pick = order[i % order.length];
      box.replaceChildren(h("div.tbr-cover", cover(pick, { size: "big" })), h("h3", pick.title), h("p.small.muted", pick.author || ""));
      if (++i < steps) setTimeout(tick, 60 + i * 18);
    };
    tick();
  };
  roll();
  dialog({ title: "What to read next?", body: box, actions: [{ label: "Shuffle again", value: "again" }, { label: "Read this", value: "read", primary: true }],
    onOpen: (_b, c) => { close = c; } }).then((v) => {
    if (v === "again") tbrShuffle();
    else if (v === "read" && pick) go(pick.downloaded ? readHref(pick.id) : bookHref(pick.id));
  });
  return close;
}

/* ------------------------------------------------------------ challenges */
// { id, kind: "subject"|"lang"|"authors"|"mood"|"long"|"series"|"custom", n, value, label, year, count (custom) }
export const CHALLENGE_KINDS = [
  ["subject", "Books about a subject", "e.g. 5 mystery books"],
  ["mood", "Books with a mood", "e.g. 3 funny books"],
  ["authors", "Different authors", "e.g. 10 different authors"],
  ["lang", "Books in another language", "anything not in English"],
  ["long", "Long books", "10+ hours of reading each"],
  ["series", "Books in a series", ""],
  ["custom", "Your own (count by hand)", "e.g. read 4 books aloud"],
];
export const challenges = () => store.get("challenges", []);
const saveChallenges = (l) => store.set("challenges", l);

export function challengeProgress(c, books) {
  const year = c.year || new Date().getFullYear();
  const done = books.filter((b) => b.status === "finished" && b.finishedAt && new Date(b.finishedAt).getFullYear() === year);
  const re = c.value ? new RegExp(c.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  let got = 0;
  if (c.kind === "subject") got = done.filter((b) => re && (b.subjects || []).some((s) => re.test(s))).length;
  else if (c.kind === "mood") got = done.filter((b) => (b.moods || []).includes(c.value)).length;
  else if (c.kind === "authors") got = new Set(done.map((b) => (b.author || "").toLowerCase()).filter(Boolean)).size;
  else if (c.kind === "lang") got = done.filter((b) => b.lang && !/^en/i.test(b.lang)).length;
  else if (c.kind === "long") got = done.filter((b) => (b.readSec || 0) >= 36000).length;
  else if (c.kind === "series") got = done.filter((b) => b.series).length;
  else got = c.count || 0;
  return { got, n: c.n || 1 };
}

export function challengesSection(books, refresh) {
  const list = challenges().filter((c) => (c.year || new Date().getFullYear()) === new Date().getFullYear());
  return h("section",
    h("div.section", h("h2", "Reading challenges"), btn("ghost.sm", "add", "New challenge", () => addChallenge().then(refresh))),
    list.length ? h("div.stat-grid.challenges", list.map((c) => {
      const p = challengeProgress(c, books);
      return h("div.card.challenge" + (p.got >= p.n ? ".done" : ""),
        h("div.row", h("strong.grow", c.label), h("button.icon-btn", { type: "button", "aria-label": "Challenge options", html: icon("more"), onclick: (e) => menu(e, [
          c.kind === "custom" ? { label: "Add one", icon: "add", onclick: () => { saveChallenges(challenges().map((x) => (x.id === c.id ? { ...x, count: (x.count || 0) + 1 } : x))); refresh(); } } : null,
          c.kind === "custom" ? { label: "Take one away", icon: "remove", onclick: () => { saveChallenges(challenges().map((x) => (x.id === c.id ? { ...x, count: Math.max(0, (x.count || 0) - 1) } : x))); refresh(); } } : null,
          { label: "Delete challenge", icon: "delete", danger: true, onclick: () => { saveChallenges(challenges().filter((x) => x.id !== c.id)); refresh(); } },
        ]) })),
        h("div.bar", h("i", { style: { width: clamp(p.got / p.n, 0, 1) * 100 + "%" } })),
        h("div.small.muted", p.got >= p.n ? `Done! ${p.got} of ${p.n}` : `${p.got} of ${p.n}`));
    })) : h("p.small.muted", "Set yourself a challenge for the year, like \"5 mystery books\" or \"books by 10 different authors\". Finished books count automatically."));
}

async function addChallenge() {
  const kindSel = h("select.input", { "aria-label": "Kind" }, CHALLENGE_KINDS.map(([v, l, hint]) => h("option", { value: v }, l + (hint ? " — " + hint : ""))));
  const n = h("input.input", { type: "number", min: "1", max: "500", value: "5", "aria-label": "How many" });
  const valIn = h("input.input", { placeholder: "e.g. mystery, poetry, science fiction", "aria-label": "Subject" });
  const moodSel = h("select.input", { "aria-label": "Mood" }, MOODS.map((m) => h("option", { value: m }, m)));
  const labelIn = h("input.input", { placeholder: "Name (optional)", "aria-label": "Challenge name" });
  const valField = h("label.field", h("span", "Subject"), valIn);
  const moodField = h("label.field", h("span", "Mood"), moodSel);
  const sync = () => { valField.hidden = kindSel.value !== "subject"; moodField.hidden = kindSel.value !== "mood"; };
  kindSel.addEventListener("change", sync); sync();
  const v = await dialog({ title: "New reading challenge", body: h("div.stack", h("label.field", h("span", "Kind"), kindSel), h("label.field", h("span", "How many books"), n), valField, moodField, h("label.field", h("span", "Name"), labelIn)),
    actions: [{ label: "Cancel", value: null }, { label: "Create", primary: true, value: () => true }] });
  if (!v) return;
  const kind = kindSel.value, count = clamp(+n.value || 1, 1, 500);
  const value = kind === "subject" ? valIn.value.trim() : kind === "mood" ? moodSel.value : "";
  if (kind === "subject" && !value) { toast("Type a subject first."); return; }
  const auto = { subject: `${count} ${value} books`, mood: `${count} ${value} books`, authors: `${count} different authors`, lang: `${plural(count, "book")} in another language`, long: `${plural(count, "long book")}`, series: `${plural(count, "book")} in a series`, custom: `Read ${count}` }[kind];
  saveChallenges([...challenges(), { id: uid(), kind, n: count, value, label: labelIn.value.trim() || auto, year: new Date().getFullYear(), count: 0 }]);
  toast("Challenge added.");
}

/* ------------------------------------------------------- year in books */
// A shareable image (canvas, made on the device): books finished, time read,
// longest streak, favourite book, top authors and moods, as a little bookshelf.

export async function yearData(year = new Date().getFullYear()) {
  const [books, stats] = await Promise.all([myBooks(), allStats()]);
  const done = books.filter((b) => b.status === "finished" && b.finishedAt && new Date(b.finishedAt).getFullYear() === year).sort((a, b) => a.finishedAt - b.finishedAt);
  const days = Object.keys(stats).filter((d) => d.startsWith(String(year))).sort();
  const sec = days.reduce((s, d) => s + (stats[d].sec || 0), 0);
  const pages = days.reduce((s, d) => s + (stats[d].pages || 0), 0);
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    if ((stats[d].sec || 0) < 60) { run = 0; prev = d; continue; }
    run = prev && Math.round((new Date(d) - new Date(prev)) / 864e5) === 1 && run ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  const count = (arr) => Object.entries(arr.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  const rated = done.filter((b) => b.rating);
  const fav = rated.sort((a, b) => b.rating - a.rating || (b.readSec || 0) - (a.readSec || 0))[0] || done[done.length - 1] || null;
  const busiest = days.reduce((m, d) => ((stats[d].sec || 0) > (m ? stats[m].sec : 0) ? d : m), null);
  return {
    year, done, sec, pages, best, days: days.filter((d) => stats[d].sec >= 60).length,
    authors: count(done.map((b) => b.author).filter(Boolean)).slice(0, 3),
    moods: count(done.flatMap((b) => b.moods || [])).slice(0, 3),
    avg: rated.length ? rated.reduce((s, b) => s + b.rating, 0) / rated.length : 0,
    fav, busiest, streakNow: streakOf(stats),
  };
}

export async function wrapCard(year = new Date().getFullYear()) {
  const d = await yearData(year);
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#2b1d12"); grad.addColorStop(1, "#6b3f1d");
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const serif = 'Georgia, "Iowan Old Style", "Times New Roman", serif';
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  g.fillStyle = "#f4e3c8";
  g.font = `600 34px ${sans}`; g.fillText("MY YEAR IN BOOKS", 80, 120);
  g.font = `700 150px ${serif}`; g.fillText(String(d.year), 72, 270);
  // Big numbers
  const stat = (x, y, big, small) => { g.fillStyle = "#fff"; g.font = `700 96px ${serif}`; g.fillText(big, x, y); g.fillStyle = "#e6c79c"; g.font = `500 30px ${sans}`; g.fillText(small, x, y + 44); };
  stat(80, 440, String(d.done.length), d.done.length === 1 ? "book finished" : "books finished");
  d.sec < 5400 ? stat(560, 440, String(Math.round(d.sec / 60)), Math.round(d.sec / 60) === 1 ? "minute reading" : "minutes reading") : stat(560, 440, String(Math.round(d.sec / 3600)), "hours reading");
  stat(80, 620, String(d.pages), d.pages === 1 ? "page turned" : "pages turned");
  stat(560, 620, String(d.best), d.best === 1 ? "day best streak" : "days best streak");
  // Bookshelf of finished books
  const shelfY = 1000, maxW = W - 160;
  const spines = d.done.slice(-28);
  let x = 80;
  const sw = spines.length ? Math.min(64, maxW / spines.length - 4) : 0;
  for (const b of spines) {
    const hgt = 170 + ((b.title.length * 7) % 70);
    g.fillStyle = hashColor(b.title + (b.author || ""));
    g.fillRect(x, shelfY - hgt, sw, hgt);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x + 4, shelfY - hgt + 14, sw - 8, 4);
    if (sw >= 30) {
      g.save(); g.translate(x + sw / 2 + 9, shelfY - 18); g.rotate(-Math.PI / 2);
      g.fillStyle = "rgba(255,255,255,.92)"; g.font = `600 ${Math.min(24, sw * 0.5)}px ${sans}`;
      let t = b.title; while (g.measureText(t).width > hgt - 36 && t.length > 4) t = t.slice(0, -2);
      g.fillText(t === b.title ? t : t + "…", 0, 0); g.restore();
    }
    x += sw + 4;
  }
  g.fillStyle = "#3a2513"; g.fillRect(60, shelfY, W - 120, 18);
  if (!spines.length) { g.fillStyle = "#e6c79c"; g.font = `500 34px ${sans}`; g.fillText("Your finished books will line up here.", 80, shelfY - 60); }
  // Highlights
  g.fillStyle = "#f4e3c8"; g.font = `500 32px ${sans}`;
  const lines = [];
  if (d.fav) lines.push(`Favourite: ${d.fav.title}${d.fav.rating ? " " + starsText(d.fav.rating) : ""}`);
  if (d.authors.length) lines.push("Most read: " + d.authors.map((a) => a[0]).join(", "));
  if (d.moods.length) lines.push("Moods: " + d.moods.map((m) => m[0]).join(", "));
  else if (d.avg) lines.push(`Average rating: ${d.avg.toFixed(1)} / 5`);
  let y = 720;
  for (let l of lines) { while (g.measureText(l).width > W - 160 && l.length > 8) l = l.slice(0, -2); g.fillText(l, 80, y); y += 50; }
  g.fillStyle = "#c9a57a"; g.font = `500 28px ${sans}`; g.fillText("FreeBooks · free classic books, no account", 80, H - 80);
  return { canvas: c, data: d };
}

export async function wrapDialog(year = new Date().getFullYear()) {
  const { canvas, data } = await wrapCard(year);
  canvas.className = "wrap-canvas";
  const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
  const name = `freebooks-${year}-in-books.png`;
  dialog({ title: `Your ${year} in books`, wide: true, body: h("div.stack", canvas,
    h("p.small.muted", `${plural(data.done.length, "book")} finished · ${fmt.duration(data.sec)} reading · ${plural(data.days, "day")} with reading. Made on this device; nothing is uploaded.`)),
  actions: [{ label: "Close" },
    { label: "Save image", value: "save" },
    { label: "Share", value: "share", primary: true }] }).then(async (v) => {
    if (v === "save") downloadBlob(await blob(), name);
    if (v === "share") {
      const f = new File([await blob()], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: `My ${year} in books` }).catch(() => {});
      else { downloadBlob(f, name); toast("Saved the image. Sharing files isn't supported in this browser."); }
    }
  });
}

/* ----------------------------------------------------- book page helpers */
export function statusLabel(s) { return { want: "Want to read", reading: "Reading", finished: "Finished", dnf: "Did not finish" }[s] || ""; }
export const watchRatings = (fn) => on("books", fn);
