// Severe-weather explainers: one card per hazard (what it is, how it forms,
// the signs, do / don't, and the threshold FreeWeather's own alerts use).
// Cards for the alerts showing now come first. #/explain/<id> opens one.
import { h, icon } from "../core/core.js";
import { T, W, P, S } from "./wx.js";
import { pageHead, placeLine } from "./ui.js";
import { EXPLAINERS, explainer, relevant, ruleText } from "./severe.js";

const F = { T: (c) => T(c), W: (k) => W(k), P: (m) => P(m), S: (c) => S(c) };

export function explainCard(e, { open = false } = {}) {
  return h("details.card.explain" + (open ? ".on" : ""), { open, id: "x-" + e.id },
    h("summary", h("span.adv-ic", { html: icon(e.icon) }), h("strong.grow", e.title), h("span", { html: icon("chevron"), class: "chev" })),
    h("div.stack",
      h("p", e.what),
      h("p.small", h("strong", "How it happens. "), e.how),
      h("div.explain-cols",
        h("div", h("h3", "Signs"), h("ul", e.signs.map((x) => h("li", x)))),
        h("div", h("h3", "Do"), h("ul.do", e.do.map((x) => h("li", x)))),
        h("div", h("h3", "Don't"), h("ul.dont", e.dont.map((x) => h("li", x))))),
      h("p.small.muted", ruleText(e, F))));
}

export function explainPage(place, s, id = null) {
  const now = relevant(s?.alerts || []);
  const pick = id ? explainer(id) : null;
  const order = [...(pick ? [pick] : []), ...now.filter((e) => e !== pick), ...EXPLAINERS.filter((e) => e !== pick && !now.includes(e))];
  const page = h("div.page.wx-explain", pageHead("Severe weather explained"), place ? placeLine(place) : null,
    h("p.small.muted", "What each warning means and what to do. FreeWeather's own alerts are computed hints from the forecast; always follow your national weather service."),
    now.length ? h("p.small", h("strong", "Showing now: "), now.map((e) => e.title).join(", ")) : null,
    h("div.explain-list", order.map((e) => explainCard(e, { open: e === pick || (!pick && now[0] === e) }))));
  if (pick) requestAnimationFrame(() => page.querySelector("#x-" + pick.id)?.scrollIntoView({ block: "start" }));
  return page;
}
