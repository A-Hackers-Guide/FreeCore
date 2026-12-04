// FreeBooks reading streak calendar (round 7): a month at a time, with each
// streak drawn as a joined chain of days, optional rest days that keep a streak
// going, what you read on any day, and the next milestone. Computed on this
// device from the reading stats; options in localStorage "freebooks.streakOpts".
import { h, icon, fmt, plural } from "../core/core.js";
import { store, allStats, allBooks, goal } from "./store.js";
import { streakCalendar } from "./logic.js";
import { backLink, bookHref } from "./ui.js";

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000];
const opts = () => ({ rest: 0, min: 60, ...store.get("streakOpts", {}) });

function weekStartDay() {
  try { const wi = new Intl.Locale(navigator.language || "en").weekInfo || new Intl.Locale(navigator.language || "en").getWeekInfo?.(); if (wi && wi.firstDay) return wi.firstDay % 7; } catch {}
  return 1;
}

export async function streakPage(q = {}) {
  const page = h("div.page.streak-page");
  const [stats, books] = await Promise.all([allStats(), allBooks()]);
  const titles = new Map(books.map((b) => [b.id, b.title]));
  const now = new Date();
  let year = now.getFullYear(), month = now.getMonth();
  if (/^\d{4}-\d{2}$/.test(q.m || "")) { year = +q.m.slice(0, 4); month = +q.m.slice(5, 7) - 1; }
  const ws = weekStartDay();
  const summary = h("div.stat-grid.sc-summary");
  const head = h("div.row.sc-nav");
  const cal = h("div.streak-cal", { role: "grid", "aria-label": "Reading calendar" });
  const detail = h("div.card.sc-detail", { "aria-live": "polite" }, h("p.muted.small", "Pick a day to see what you read."));
  const optRow = h("div.row.wrap.sc-opts");

  const tile = (label, value, sub) => h("div.card.stat", h("div.small.muted", label), h("div.stat-v", value), sub ? h("div.small.muted", sub) : null);
  const showDay = (c) => {
    const st = stats[c.key] || {};
    const date = new Date(c.key + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const per = Object.entries(st.books || {}).sort((a, b) => b[1] - a[1]);
    detail.replaceChildren(h("h3", date),
      c.read ? h("p", `${fmt.duration(st.sec || 0)} read${st.pages ? ` · ${plural(st.pages, "page")} turned` : ""}${c.run ? ` · day ${c.run} of a streak` : ""}`)
        : c.rest ? h("p", "Rest day: the streak carried on.") : c.future ? h("p.muted", "Still to come.") : c.today ? h("p.muted", "Nothing read yet today. There's still time.") : h("p.muted", st.sec ? `${fmt.duration(st.sec)} read (under the ${Math.round(opts().min / 60)} min that counts as a day).` : "No reading this day."),
      per.length ? h("ul.sc-books", per.map(([id, sec]) => h("li", titles.has(id) ? h("a", { href: bookHref(id) }, titles.get(id)) : h("span.muted", "A removed book"), h("span.small.muted", " · " + fmt.duration(sec))))) : null);
  };

  const render = () => {
    const o = opts();
    const c = streakCalendar(stats, { year, month, today: now, min: o.min, rest: o.rest, weekStart: ws });
    const next = MILESTONES.find((m) => m > c.current);
    const monthName = new Date(year, month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    summary.replaceChildren(
      tile("Current streak", plural(c.current, "day"), c.current && next ? `${plural(next - c.current, "day")} to ${next}` : c.current ? "Legendary" : "Read today to start one"),
      tile("Best streak", plural(c.best, "day")),
      tile(new Date(year, month, 1).toLocaleDateString(undefined, { month: "long" }), plural(c.daysRead, "day"), fmt.duration(c.monthSec)),
      tile("Daily goal", `${goal().minutes} min`, "set on the stats page"));
    const atNow = year === now.getFullYear() && month === now.getMonth();
    head.replaceChildren(
      h("button.icon-btn", { type: "button", "aria-label": "Previous month", html: icon("prev"), onclick: () => { month--; if (month < 0) { month = 11; year--; } render(); } }),
      h("h2.grow.sc-month", monthName),
      atNow ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => { year = now.getFullYear(); month = now.getMonth(); render(); } }, "This month"),
      h("button.icon-btn", { type: "button", "aria-label": "Next month", html: icon("next"), disabled: atNow, onclick: () => { month++; if (month > 11) { month = 0; year++; } render(); } }));
    const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((ws + i) % 7)).toLocaleDateString(undefined, { weekday: "narrow" }));
    const longNames = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((ws + i) % 7)).toLocaleDateString(undefined, { weekday: "long" }));
    cal.replaceChildren(h("div.sc-row.sc-head", { role: "row" }, names.map((n, i) => h("span.sc-wd", { role: "columnheader", title: longNames[i] }, n))),
      ...c.weeks.map((w) => h("div.sc-row", { role: "row" }, w.map((d) => {
        const cls = ["sc-day", d.inMonth ? "" : "out", d.read ? "read" : "", d.rest ? "rest" : "", d.today ? "today" : "", d.future ? "future" : "", d.joinNext ? "join" : ""].filter(Boolean).join(".");
        const label = `${new Date(d.key + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long" })}: ${d.read ? fmt.duration(d.sec) + " read" : d.rest ? "rest day" : "not read"}`;
        return h("button." + cls, { type: "button", role: "gridcell", "aria-label": label, title: label, onclick: (e) => { cal.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); e.currentTarget.classList.add("sel"); showDay(d); } },
          h("span.sc-n", String(d.day)), d.read ? h("span.sc-dot", { "aria-hidden": "true" }, d.sec >= goal().minutes * 60 ? "★" : "•") : d.rest ? h("span.sc-dot", { "aria-hidden": "true" }, "–") : null);
      }))));
    const restSel = h("select.input", { "aria-label": "Rest days a week", onchange: () => { store.set("streakOpts", { ...opts(), rest: +restSel.value }); render(); } },
      [[0, "No rest days"], [1, "1 rest day a week"], [2, "2 rest days a week"]].map(([v, l]) => h("option", { value: v, selected: o.rest === v }, l)));
    const minSel = h("select.input", { "aria-label": "A day counts after", onchange: () => { store.set("streakOpts", { ...opts(), min: +minSel.value }); render(); } },
      [[60, "1 minute"], [300, "5 minutes"], [600, "10 minutes"], [900, "15 minutes"], [goal().minutes * 60, `Daily goal (${goal().minutes} min)`]].filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i)
        .map(([v, l]) => h("option", { value: v, selected: o.min === v }, l)));
    optRow.replaceChildren(h("label.field", h("span", "Rest days"), restSel), h("label.field", h("span", "A day counts after"), minSel));
  };
  render();
  page.append(backLink("Stats"), h("div.page-head", h("h1", "Reading streak")), summary, head, cal,
    h("p.small.muted.sc-legend", h("span.sc-key.read"), " read  ", h("span.sc-key.rest"), " rest day  ★ daily goal met"),
    detail, optRow,
    h("p.small.muted", "Rest days let you skip a day or two a week without losing your streak; they don't add to its length. Everything is worked out on this device."));
  return page;
}
