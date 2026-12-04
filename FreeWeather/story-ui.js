// Home-screen cards for the weather story: the next 24 hours told period by
// period with turning points and the week ahead, and "forecast changes"
// (what moved since yesterday's model run, from Open-Meteo previous runs).
import { h, icon } from "../core/core.js";
import { T, P, tDay, store } from "./wx.js";
import { weatherStory, weekAhead } from "./story.js";
import { forecastChanges } from "./models.js";
import { previousRuns } from "./api.js";
import { wxFmt } from "./ui.js";

const ICON = { storm: "warning", snow: "cloud", ice: "warning", rain: "cloud", drizzle: "cloud" };

export function storyCard(s) {
  const fc = s.fc, f = wxFmt(fc.timezone);
  let st, wk;
  try { st = weatherStory(fc, f); wk = weekAhead(fc, f); } catch { return null; }
  if (!st.periods.length) return null;
  const open = store.get("storyOpen", true);
  const body = h("div.story-body",
    h("ol.story", st.periods.map((p) => h("li.story-p", h("span.story-ic", { html: icon(p.precip ? ICON[p.precip] : p.sky.includes("sun") || p.sky.includes("clear") ? "sun" : "cloud") }),
      h("div", h("strong", p.name), h("p", p.text))))),
    st.changes.length ? h("ul.story-changes", st.changes.map((c) => h("li.small", h("span", { html: icon(c.kind === "drop" ? "remove" : c.kind === "start" ? "cloud" : "sun"), class: "sc-ic" }), c.text))) : null,
    wk.text ? h("p.story-week", h("strong", "Week ahead: "), wk.text) : null);
  const det = h("details.card.wx-card.story-card", { open, ontoggle: () => store.set("storyOpen", det.open) },
    h("summary.card-h", h("h2", "The day ahead"), h("span.small.muted.grow.story-head", st.headline)), body);
  return det;
}

// "Since yesterday's forecast: Saturday's high +3°, rain chance 20% → 70%."
export function changesCard(place, s) {
  const box = h("div.changes-slot");
  previousRuns(place).then((r) => {
    const days = forecastChanges(r.v).filter((d) => d.offset >= 0);
    if (!days.length || !box.isConnected) return;
    const tz = s.fc.timezone, f = wxFmt(tz);
    const name = (d) => (d.offset === 0 ? "Today" : d.offset === 1 ? "Tomorrow" : tDay(d.t + 43200, tz));
    const moved = days.filter((d) => !d.steady);
    const line = (it) => it.kind === "hi" ? `high ${it.delta > 0 ? "up" : "down"} ${f.dT(it.delta)} (now ${T(it.to)})`
      : it.kind === "lo" ? `low ${it.delta > 0 ? "up" : "down"} ${f.dT(it.delta)} (now ${T(it.to)})`
      : it.kind === "pop" ? `rain chance ${Math.round(it.from)}% → ${Math.round(it.to)}%`
      : `rain ${P(it.from)} → ${P(it.to)}`;
    box.replaceChildren(h("a.card.wx-card.changes-card", { href: "#/models" },
      h("div.card-h", h("h2", "Forecast changes"), h("span.small.muted", "vs. yesterday's forecast")),
      moved.length ? h("ul.changes", moved.map((d) => h("li", h("strong", name(d) + ": "), d.items.map(line).join(", ") + ".")))
        : h("p.small", "Steady: the next few days look the same as in yesterday's forecast, which is a good sign of confidence."),
      h("span.small.muted", "Compare weather models →")));
  }).catch(() => {});
  return box;
}
