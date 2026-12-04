// Your film diary (Letterboxd / Trakt style): every viewing with its date,
// half-star ratings, private reviews, likes, rewatches and tags; yearly stats;
// a shareable review card image; Letterboxd-compatible CSV export / import.
// Private to this profile on this device (S.diary, freevideo[.p.<id>].diary).
import { h, fmt, toast, dialog, confirmDialog, downloadBlob, pickFiles, canShareFiles, plural, celebrate } from "../../core/core.js";
import { S, profiles, watchHref, nav } from "../ctx.js";
import * as D from "../diary.js";
import { emptyBox, vi, pageHead, SOURCES } from "../ui.js";

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString(undefined, { month: "short" }));
const DAYS = Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 5 + i).toLocaleDateString(undefined, { weekday: "short" }));
const monthTitle = (m) => new Date(m + "-15T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });
const hrefOf = (e) => (e.source && e.vid && e.source !== "import" ? (e.source === "channel" ? watchHref(e.source, e.vid) : `#/item/${e.source}/${encodeURIComponent(e.vid)}`) : "");
const keyOf = (card, ep = "") => `${card.source}:${card.id}${ep ? "#" + ep : ""}`;

/* ------------------------------------------------------------ rating UI */

// Five stars, half steps: click a star's left half for ½. Arrow keys work too.
export function starInput(value = 0, onchange) {
  let v = value;
  const out = h("span.muted.small.star-val");
  const wrap = h("div.star-input", { role: "slider", tabindex: "0", "aria-label": "Rating", "aria-valuemin": "0", "aria-valuemax": "5" });
  const stars = [0, 1, 2, 3, 4].map((i) => h("span.star", { "data-i": String(i) }));
  const paint = () => {
    stars.forEach((s, i) => { s.className = "star" + (v >= (i + 1) * 2 ? " full" : v === i * 2 + 1 ? " half" : ""); });
    out.textContent = v ? D.ratingLabel(v) : "Not rated";
    wrap.setAttribute("aria-valuenow", String(v / 2));
    wrap.setAttribute("aria-valuetext", v ? (v / 2) + " stars" : "not rated");
  };
  const setV = (x) => { v = Math.max(0, Math.min(10, x)); paint(); onchange && onchange(v); };
  wrap.addEventListener("click", (e) => {
    const s = e.target.closest(".star"); if (!s) return;
    const i = +s.dataset.i, r = s.getBoundingClientRect();
    const nv = i * 2 + (e.clientX - r.left < r.width / 2 ? 1 : 2);
    setV(nv === v ? 0 : nv);
  });
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { setV(v + 1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setV(v - 1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "0" || e.key === "Delete") { setV(0); e.preventDefault(); }
    else if (/^[1-5]$/.test(e.key)) { setV(+e.key * 2); e.preventDefault(); }
  });
  wrap.append(...stars);
  paint();
  return { el: h("div.row.star-row", wrap, out), get value() { return v; } };
}

/* ----------------------------------------------------------- log dialog */

// Log a viewing (or edit an entry). card: { source, id, title, poster, year }.
export async function logDialog(card, { ep = "", entry = null } = {}) {
  const e0 = entry || { date: D.dateKey(), rating: 0, review: "", liked: false, tags: [], rewatch: null };
  const key = entry ? entry.key : keyOf(card, ep);
  // Finishing a video already logged it today (auto entry, no rating): fill that one in.
  const fill = entry ? null : S.diary.forKey(key).find((x) => x.auto && x.date === D.dateKey() && !x.rating && !x.review) || null;
  const n = S.diary.count(key) - (fill ? 1 : 0);
  const rating = starInput(e0.rating || 0);
  const date = h("input.input", { type: "date", value: e0.date, max: D.dateKey(), "aria-label": "Watched on" });
  const liked = h("input", { type: "checkbox", checked: !!e0.liked });
  const rewatch = h("input", { type: "checkbox", checked: entry ? !!entry.rewatch : fill ? !!fill.rewatch : n > 0 });
  const tags = h("input.input", { value: (e0.tags || []).join(", "), placeholder: "e.g. noir, with friends", "aria-label": "Tags" });
  const review = h("textarea.input", { rows: 5, value: e0.review || "", placeholder: "What did you think? (private: only on this device)", "aria-label": "Review" });
  const title = entry ? entry.title : card.title;
  const body = h("div.stack.log-box",
    h("div.muted.small", [card && card.year || entry && entry.year, entry ? D.watchedTimes(n) : n ? D.watchedTimes(n) + " before" : "First time watching"].filter(Boolean).join(" · ")),
    h("label.field", h("span", "Watched on"), date),
    h("div.field", h("span", "Rating"), rating.el),
    h("div.row.wrap",
      h("label.row.setting", h("span", "♥ Liked it"), h("span.switch", liked, h("i"))),
      h("label.row.setting", h("span", "Rewatch"), h("span.switch", rewatch, h("i")))),
    h("label.field", h("span", "Review"), review),
    h("label.field", h("span", "Tags"), tags));
  const actions = [{ label: "Cancel", value: null }];
  if (entry) actions.unshift({ label: "Delete", danger: true, value: "delete" });
  actions.push({ label: entry ? "Save" : "Log it", primary: true, value: "save" });
  const v = await dialog({ title: (entry ? "Edit: " : "Log: ") + title, body, actions, wide: true });
  if (v === "delete") { if (await confirmDialog("Delete this diary entry?", "This can't be undone.", "Delete", true)) { S.diary.remove(entry.id); toast("Entry deleted"); return "deleted"; } return null; }
  if (v !== "save") return null;
  const data = { date: date.value, rating: rating.value, review: review.value, liked: liked.checked, rewatch: rewatch.checked, tags: tags.value };
  if (entry) { const r = S.diary.update(entry.id, data); toast("Diary updated"); return r; }
  const r = fill ? S.diary.update(fill.id, data) : S.diary.add({ ...data, key, source: card.source, vid: card.id, ep, title: card.title, poster: card.poster, year: card.year });
  const total = S.diary.list().length;
  if ([10, 25, 50, 100, 250, 500, 1000].includes(total)) celebrate(`${plural(total, "film")} in your diary!`);
  else toast("Logged" + (r.rating ? " · " + D.stars(r.rating) : ""), { action: "Diary", onAction: () => { location.hash = "/diary"; } });
  return r;
}

// "Log" button + "Watched N times" for item and watch pages.
export function logButton(card, ep = "") {
  const key = keyOf(card, ep);
  const make = () => {
    const n = S.diary.count(key);
    const last = S.diary.last(key);
    return h("button.btn.ghost", { type: "button", title: n ? `${D.watchedTimes(n)} · last on ${last.date}` : "Add to your diary", onclick: async (e) => { const b = e.currentTarget; await logDialog(card, { ep }); b.replaceWith(make()); } },
      vi("today"), n ? `${D.watchedTimes(n)}${last && last.rating ? " · " + D.stars(last.rating) : ""}` : "Log");
  };
  return make();
}

/* --------------------------------------------------------- review card */

function loadImg(src) {
  return new Promise((res) => {
    if (!src || src.startsWith("blob:")) { res(null); return; }
    const i = new Image(); i.crossOrigin = "anonymous"; i.referrerPolicy = "no-referrer";
    const to = setTimeout(() => res(null), 6000);
    i.onload = () => { clearTimeout(to); res(i); }; i.onerror = () => { clearTimeout(to); res(null); };
    i.src = src;
  });
}
function wrap(g, text, maxW, maxLines) {
  const out = []; let line = "";
  for (const w of String(text).replace(/\s+/g, " ").trim().split(" ")) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) { out.push(line); line = w; if (out.length === maxLines) break; } else line = t;
  }
  if (out.length < maxLines && line) out.push(line);
  else if (line && out.length === maxLines) out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  return out;
}
// 1080×1350 PNG of a diary entry (poster when its host allows it, stars, review).
export async function reviewCard(e) {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7a4dff";
  const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, "#111018"); grad.addColorStop(1, accent);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const img = await loadImg(e.poster);
  let y = 110;
  if (img) {
    const ph = 560, pw = Math.min(W - 160, ph * (img.width / img.height || 16 / 9));
    try { g.save(); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 40; g.drawImage(img, (W - pw) / 2, y, pw, ph); g.restore(); y += ph + 70; } catch { y = 160; }
  } else y = 220;
  const font = (px, w = 700) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = font(64, 800);
  for (const l of wrap(g, e.title, W - 140, 2)) { g.fillText(l, W / 2, y); y += 74; }
  g.font = font(34, 500); g.globalAlpha = 0.8;
  g.fillText([e.year, new Date(e.date + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), e.rewatch ? "rewatch" : ""].filter(Boolean).join(" · "), W / 2, y + 6);
  g.globalAlpha = 1; y += 90;
  if (e.rating) { g.font = font(84, 400); g.fillStyle = "#ffd54a"; g.fillText(D.stars(e.rating) + (e.liked ? "  ♥" : ""), W / 2, y); y += 70; }
  else if (e.liked) { g.font = font(70, 400); g.fillStyle = "#ff6b8b"; g.fillText("♥", W / 2, y); y += 60; }
  if (e.review && e.review.trim()) {
    g.fillStyle = "#fff"; g.font = font(36, 400); g.textAlign = "left";
    const lines = wrap(g, "“" + e.review.trim() + "”", W - 180, Math.max(2, Math.floor((H - 110 - y) / 50)));
    for (const l of lines) { g.fillText(l, 90, y + 20); y += 50; }
  }
  g.textAlign = "center"; g.globalAlpha = 0.7; g.font = font(28, 600); g.fillStyle = "#fff";
  g.fillText("My film diary · FreeVideo", W / 2, H - 50);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't draw the card."))), "image/png"));
}
async function shareCard(e) {
  try {
    const blob = await reviewCard(e);
    const file = new File([blob], `${e.title.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 60)} review.png`, { type: "image/png" });
    if (canShareFiles && canShareFiles([file]) && navigator.share) { try { await navigator.share({ files: [file], title: e.title }); return; } catch (er) { if (er && er.name === "AbortError") return; } }
    downloadBlob(blob, file.name);
    toast("Review card saved");
  } catch (er) { toast("Couldn't make the card: " + (er.message || er)); }
}

/* --------------------------------------------------------------- page */

export function diaryPage(_, query) {
  const view = query.view || "diary";
  const all = S.diary.list();
  const root = h("div.page.diary");
  const tabs = h("div.chips.diary-tabs", [["diary", "Diary"], ["stats", "Stats"], ["reviews", "Reviews"]].map(([id, l]) => h("a.chip" + (view === id ? ".on" : ""), { href: `#/diary?view=${id}`, "aria-current": view === id ? "page" : null }, l)));
  root.append(pageHead("Diary",
    h("a.btn.ghost.sm", { href: "#/later" }, vi("watchLater"), "Watchlist"),
    h("a.btn.ghost.sm", { href: "#/collections" }, vi("playlist"), "Lists"),
    h("button.icon-btn", { type: "button", "aria-label": "Import / export", title: "Import / export", onclick: () => ioDialog() }, vi("more"))),
    h("p.muted.small", `Private to the “${profiles.current().name}” profile on this device. Finishing a video logs it automatically` + (S.prefs.get("diaryAuto") ? "" : " (off)") + "; add a rating or review any time."),
    tabs);
  if (!all.length) {
    root.append(emptyBox("today", "Your diary is empty", "Watch something to the end, or press “Log” on any film's page. Rate it with half stars, write a private review and see your year in numbers.", h("a.btn.primary", { href: "#/browse" }, "Find a film")));
    return root;
  }
  if (view === "stats") root.append(statsView(all, +query.year || D.yearsOf(all)[0] || new Date().getFullYear()));
  else if (view === "reviews") root.append(reviewsView(all));
  else root.append(diaryView(all));
  return root;
}

function entryRow(e) {
  const href = hrefOf(e);
  const d = new Date(e.date + "T12:00:00");
  return h("div.item.diary-row",
    h("div.diary-day", h("b", String(d.getDate())), h("span", d.toLocaleDateString(undefined, { weekday: "short" }))),
    e.poster ? h("div.thumb", h("img", { src: e.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" })) : h("div.thumb", vi(SOURCES[e.source]?.icon || "movie")),
    h(href ? "a.meta" : "div.meta", href ? { href } : {},
      h("div.title", e.title, e.year ? h("span.muted", " " + e.year) : null),
      h("div.sub", h("span.diary-stars", D.stars(e.rating)), e.liked ? h("span.diary-like", { title: "Liked" }, " ♥") : null, e.rewatch ? h("span", { title: "Rewatch" }, " ↻") : null,
        ((txt) => (txt ? (e.rating || e.liked || e.rewatch ? " · " : "") + txt : ""))([e.review ? e.review.slice(0, 90) + (e.review.length > 90 ? "…" : "") : "", e.tags && e.tags.length ? e.tags.map((t) => "#" + t).join(" ") : "", e.auto && !e.rating ? "tap ✎ to rate" : ""].filter(Boolean).join(" · ")))),
    h("button.icon-btn", { type: "button", "aria-label": "Share a review card for " + e.title, title: "Share card", onclick: () => shareCard(e) }, vi("share")),
    h("button.icon-btn", { type: "button", "aria-label": "Edit entry for " + e.title, title: "Edit", onclick: async () => { const r = await logDialog(null, { entry: e }); if (r && nav.router) nav.router.render(); } }, vi("edit")));
}

function diaryView(all) {
  const box = h("div.stack");
  const PAGE = 150;
  let shown = 0;
  const more = h("button.btn.ghost", { type: "button", onclick: () => draw() }, "Show more");
  const draw = () => {
    const slice = all.slice(shown, shown + PAGE);
    shown += slice.length;
    for (const m of D.byMonth(slice)) {
      const last = box.querySelector(`[data-month="${m.month}"] .list`);
      if (last) last.append(...m.entries.map(entryRow));
      else box.append(h("section", { "data-month": m.month }, h("div.section", h("h2", monthTitle(m.month)), h("span.muted.small", plural(all.filter((e) => e.date.startsWith(m.month)).length, "film"))), h("div.list.diary-list", m.entries.map(entryRow))));
    }
    more.hidden = shown >= all.length;
  };
  draw();
  return h("div", box, more);
}

function reviewsView(all) {
  const l = all.filter((e) => e.review && e.review.trim());
  if (!l.length) return emptyBox("edit", "No reviews yet", "Write one when you log a film. Reviews stay private on this device unless you share a review card.");
  return h("div.stack.reviews", l.map((e) => h("article.card.review",
    h("div.row", h("div.grow", h("h3", e.title, e.year ? h("span.muted", " " + e.year) : null), h("div.muted.small", [D.stars(e.rating), e.liked ? "♥" : "", e.date, e.rewatch ? "rewatch" : ""].filter(Boolean).join(" · "))),
      h("button.icon-btn", { type: "button", "aria-label": "Share card", title: "Share card", onclick: () => shareCard(e) }, vi("share"))),
    h("p.review-text", e.review))));
}

function statsView(all, year) {
  const years = D.yearsOf(all);
  const s = D.diaryStats(all, year);
  const bars = (vals, labels, cls = "") => { const max = Math.max(1, ...vals); return h("div.bars.diary-bars" + cls, { style: `--n:${vals.length}` }, vals.map((v, i) => h("div.bar", { title: `${labels[i]}: ${v}` }, h("i", { style: { height: Math.max(2, (v / max) * 100) + "%" } }), h("span", labels[i])))); };
  const card = (label, value, sub) => h("div.card.stat", h("div.muted.small", label), h("div.stat-v", value), sub ? h("div.muted.small", sub) : null);
  const lst = (items, sub) => h("ol.list.top-list", items.map((x) => { const href = hrefOf({ source: x.source, vid: x.vid }); return h("li.item", h(href ? "a.meta" : "div.meta", href ? { href } : {}, h("div.title", x.title), h("div.sub", sub(x)))); }));
  const decades = Object.entries(s.byDecade).sort((a, b) => a[0] - b[0]);
  const srcs = Object.entries(s.bySource).sort((a, b) => b[1] - a[1]);
  return h("div.stack.diary-stats",
    h("div.chips", years.map((y) => h("a.chip" + (y === year ? ".on" : ""), { href: `#/diary?view=stats&year=${y}` }, String(y))), h("a.chip" + (!year ? ".on" : ""), { href: "#/diary?view=stats&year=0" }, "All time")),
    h("div.stat-grid",
      card(year ? `Logged in ${year}` : "Logged", String(s.count), `${plural(s.titles, "title")} · ${plural(s.rewatches, "rewatch", "rewatches")}`),
      card("Average rating", s.avg ? D.stars(Math.round(s.avg)) : "—", s.rated ? `${(s.avg / 2).toFixed(1)}/5 from ${plural(s.rated, "rating")}` : "rate films to see this"),
      card("Longest streak", plural(s.longestStreak, "day"), `${plural(s.days, "day")} with a film`),
      card("Liked & reviewed", `${s.liked} ♥`, plural(s.reviews, "review"))),
    h("div.section", h("h2", "By month"), s.busiestMonth >= 0 ? h("span.muted.small", "Busiest: " + MONTHS[s.busiestMonth]) : null),
    bars(s.byMonth, MONTHS),
    h("div.section", h("h2", "By day of the week")), bars(s.byWeekday, DAYS),
    s.rated ? [h("div.section", h("h2", "Ratings")), bars(s.hist, ["½", "★", "★½", "★★", "★★½", "★★★", "★★★½", "★★★★", "★★★★½", "★★★★★"], ".hist")] : null,
    s.topRated.length ? [h("div.section", h("h2", "Highest rated")), lst(s.topRated, (x) => D.stars(x.best) + (x.n > 1 ? ` · watched ${x.n}×` : ""))] : null,
    s.mostWatched.length ? [h("div.section", h("h2", "Watched most")), lst(s.mostWatched, (x) => D.watchedTimes(x.n))] : null,
    decades.length ? [h("div.section", h("h2", "Films by decade")), bars(decades.map((d) => d[1]), decades.map((d) => d[0] + "s"))] : null,
    srcs.length ? [h("div.section", h("h2", "Where you watched")), h("div.chips.wrap", srcs.map(([k, v]) => h("span.chip", (SOURCES[k]?.label || k) + " · " + v)))] : null,
    s.topTags.length ? [h("div.section", h("h2", "Top tags")), h("div.chips.wrap", s.topTags.map(([t, n]) => h("span.chip", `#${t} · ${n}`)))] : null);
}

async function ioDialog() {
  const v = await dialog({ title: "Diary: import & export", body: h("div.stack",
    h("p.muted.small", "Export uses Letterboxd's import format (Title, Year, Rating, WatchedDate, Rewatch, Tags, Review), so it can go to Letterboxd or a spreadsheet. Import reads that format and Letterboxd's own diary.csv."),
    h("label.row.setting", h("span.grow", "Log videos automatically when I finish them"), h("span.switch", h("input", { type: "checkbox", checked: !!S.prefs.get("diaryAuto"), onchange: (e) => S.prefs.set("diaryAuto", e.target.checked) }), h("i")))),
  actions: [{ label: "Import CSV…", value: "import" }, { label: "Export CSV", value: "export", primary: true }, { label: "Close", value: null }] });
  if (v === "export") downloadBlob(new Blob([D.toCSV(S.diary.list())], { type: "text/csv" }), `freevideo-diary-${D.dateKey()}.csv`);
  if (v === "import") {
    const f = await pickFiles({ accept: ".csv,text/csv" });
    if (!f || !f[0]) return;
    const list = D.fromCSV(await f[0].text());
    if (!list.length) { toast("No diary rows found in that file."); return; }
    const n = S.diary.merge(list);
    toast(`Imported ${plural(n, "entry", "entries")}` + (list.length > n ? ` (${list.length - n} already there)` : ""));
    if (location.hash === "#/diary" && nav.router) nav.router.render(); else location.hash = "/diary";
  }
}
