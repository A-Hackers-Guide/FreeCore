// "How sure is this forecast?" on Today's day list (a small dot per day) and
// on each day page (a sentence). One daily-ensemble request per place every
// 6 hours (api.js ensembleDaily); home only sends it after the page has
// settled, never with data saver on, and fills the dots in place (no redraw).
import { h, dataSaver } from "../core/core.js";
import { ensembleDaily, peek } from "./api.js";
import { ensembleDays, sureness, sureText, SURE_WORDS, leadNote, byDate, dateKey } from "./confidence.js";
import { offsetFn } from "./tz.js";
import { wxFmt } from "./ui.js";

const idle = (f) => ("requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));

// Map of forecast date → ensemble day, from cache only (no request).
async function cachedDays(place) {
  const r = await peek("ensd", place);
  return r?.v ? byDate(ensembleDays(r.v), offsetFn(r.v)) : null;
}
async function freshDays(place) {
  const r = await ensembleDaily(place);
  return { map: byDate(ensembleDays(r.v), offsetFn(r.v)), stale: !!r.stale, t: r.t };
}

// Fill the home day list: each .dayrow[data-key] gets a dot and words.
export function decorateDays(place, fc, list) {
  const off = offsetFn(fc);
  const fill = (map) => {
    if (!map) return;
    for (const row of list.querySelectorAll(".dayrow[data-key]")) {
      const d = map.get(row.dataset.key), s = d && sureness(d);
      if (!s || row.querySelector(".sure")) continue;
      const word = SURE_WORDS[s.level];
      row.querySelector(".day-n")?.append(h("span.sure.sure-" + s.level, { title: `${word} (${s.score}/100)` }, h("span.sr-only", ` ${word}.`)));
      row.setAttribute("aria-label", row.getAttribute("aria-label") + `. Forecast confidence: ${word.toLowerCase()}.`);
    }
    list.closest(".wx-card")?.classList.add("has-sure");
  };
  for (const row of list.querySelectorAll(".dayrow")) { const t = +row.dataset.t; if (t) row.dataset.key = dateKey(t, off); }
  cachedDays(place).then((m) => {
    if (m) { fill(m); return; }
    if (dataSaver() || navigator.onLine === false) return;
    idle(() => { if (list.isConnected) freshDays(place).then((r) => fill(r.map)).catch(() => {}); });
  }).catch(() => {});
}

// The day page section.
export function sureSection(place, fc, k, dayTs) {
  const box = h("section.card.wx-card.sure-card", h("h2", "How sure is this forecast?"), h("p.small.muted", "Checking how much the forecast runs agree…"));
  const f = wxFmt(fc.timezone);
  const draw = (map, stale) => {
    const d = map?.get(dateKey(dayTs, offsetFn(fc)));
    const s = d && sureness(d);
    if (!s) { box.replaceChildren(h("h2", "How sure is this forecast?"), h("p.small.muted", k > 14 ? "The ensemble only reaches about 15 days ahead." : "No ensemble for this day.")); return; }
    box.replaceChildren(
      h("h2", "How sure is this forecast?"),
      h("p.sure-head", h("span.sure.sure-" + s.level), h("strong", SURE_WORDS[s.level])),
      h("p", sureText(d, { dT: f.dT, P: f.P })),
      leadNote(k) ? h("p.small.muted", leadNote(k)) : null,
      h("p.small.muted", `From ${d.n} runs of the ECMWF ensemble: the same model started ${d.n} times with slightly different conditions. When they agree, the forecast is solid; when they spread out, expect changes.${stale ? " (Saved copy.)" : ""}`),
      h("a.small", { href: "#/models" }, "Compare models and see the full ensemble"));
  };
  cachedDays(place).then((m) => {
    if (m && m.get(dateKey(dayTs, offsetFn(fc)))) { draw(m); return; }
    if (navigator.onLine === false) { box.replaceChildren(h("h2", "How sure is this forecast?"), h("p.small.muted", "Needs a connection the first time.")); return; }
    freshDays(place).then((r) => draw(r.map, r.stale)).catch(() => box.replaceChildren(h("h2", "How sure is this forecast?"), h("p.small.muted", "The ensemble service didn't answer.")));
  });
  return box;
}
