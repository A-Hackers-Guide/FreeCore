// Round 9: watch insights — when you watch, how long you sit, what you finish
// and rewatch. Worked out on this device from this profile's stats
// (insights.js); nothing leaves the device.
import { h, fmt } from "../../core/core.js";
import { S, profiles } from "../ctx.js";
import { insights, WEEKDAYS } from "../insights.js";
import { emptyBox, vi, pageHead, SOURCES } from "../ui.js";

const hm = (sec) => { const m = Math.round(sec / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; };

function bars(values, labels, { title, every = 1, cls = "" } = {}) {
  const max = Math.max(1, ...values);
  return h("div.bars.ins-bars" + cls, { role: "img", "aria-label": title + ": " + values.map((v, i) => `${labels[i]} ${hm(v)}`).filter((_, i) => values[i] > 0).join(", ") },
    values.map((v, i) => h("div.bar", { title: `${labels[i]}: ${hm(v)}` },
      h("i", { style: { height: Math.max(2, (v / max) * 100) + "%" } }),
      h("span", i % every === 0 ? labels[i] : ""))));
}

export function insightsPage() {
  const raw = S.stats.raw();
  const ins = insights(raw, { plays: Object.values(S.plays.all()) });
  const root = h("div.page.insights");
  root.append(pageHead("Watch insights", h("a.btn.ghost.sm", { href: "#/stats" }, vi("timer"), "Your stats")),
    h("p.muted", "Worked out on this device for the “" + profiles.current().name + "” profile. Nothing is sent anywhere."));
  if (!(ins.total > 0)) {
    root.append(emptyBox("today", "No viewing counted yet", "Watch something and come back: insights appear after a little viewing.", h("a.btn.primary", { href: "#/tonight" }, vi("shuffle"), "Pick something for tonight")));
    return root;
  }
  const card = (label, value, sub) => h("div.card.stat", h("div.muted.small", label), h("div.stat-v", value), sub ? h("div.muted.small", sub) : null);
  root.append(
    ins.lines.length ? h("ul.ins-lines", ins.lines.map((l) => h("li", l))) : null,
    h("div.stat-grid",
      card("Average viewing day", hm(ins.avgDay), `${ins.activeDays} day${ins.activeDays === 1 ? "" : "s"} with viewing`),
      card("Typical sitting", ins.sessions ? hm(ins.avgSession) : "—", ins.sessions ? `${ins.sessions} video${ins.sessions === 1 ? "" : "s"} started` : "Counted from now on"),
      card("Finished", ins.sessions ? Math.round(ins.completion * 100) + "%" : String(ins.finished), `${ins.finished} watched to the end`),
      card("Longest streak", ins.longest + " day" + (ins.longest === 1 ? "" : "s"), "in a row")));
  if (ins.hasHours) {
    const hours = Array.from({ length: 24 }, (_, i) => new Date(2000, 0, 1, i).toLocaleTimeString(undefined, { hour: "numeric" }));
    root.append(
      h("div.section", h("h2", "Time of day")),
      bars(ins.hours, hours, { title: "Viewing by hour", every: 3, cls: ".ins-hours" }),
      h("div.section", h("h2", "Day of the week")),
      bars(ins.wdays, WEEKDAYS.map((d) => d.slice(0, 3)), { title: "Viewing by weekday" }));
  } else root.append(h("p.muted.small", "Time-of-day and weekday charts fill in as you watch from now on (they weren't counted before this version)."));
  if (ins.sources.length) {
    const top = ins.sources[0][1];
    root.append(h("div.section", h("h2", "Where your viewing comes from")),
      h("div.list", ins.sources.map(([k, v]) => h("div.item", h("div.thumb", vi(SOURCES[k]?.icon || "movie")),
        h("div.meta", h("div.title", SOURCES[k]?.label || k), h("div.sub", `${hm(v)} · ${Math.round((v / ins.total) * 100)}%`)),
        h("div.meter.grow-meter", h("i", { style: { width: (v / top) * 100 + "%" } }))))));
  }
  root.append(h("p.muted.small", "Reset these with the Reset button on Your stats. Total counted: " + fmt.duration(ins.total) + "."));
  return root;
}
