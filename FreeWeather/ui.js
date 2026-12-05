// Small shared UI pieces for FreeWeather screens.
import { h, icon, iconBtn, fmt } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { sourceLabel } from "./providers.js";
import { iconSVG, dirName, W, tempColor, T, P, S, tTime, tDay, units } from "./wx.js";
import * as places from "./places.js";

export const wxIcon = (code, isDay = true, cls = "") => h("span.wxi" + (cls ? "." + cls : ""), { html: iconSVG(code, isDay), title: "" });
export const go = (hash) => { location.hash = hash; };

export function empty(ic, title, text, ...actions) {
  return h("div.empty", h("span", { html: icon(ic), style: "display:contents" }), h("h3", title), text ? h("p", text) : null, actions.length ? h("div.row.wrap.center", actions) : null);
}
export const loading = (msg = "Loading forecast…") => h("div.loading", h("div.stack.center", h("div.spinner"), h("p.muted.small", msg)));

export function pageHead(title, ...right) {
  return h("div.page-head", h("h1", title), ...right);
}
// "Paris · Île-de-France, France" line with a place switcher menu.
export function placeLine(place) {
  return h("p.muted.small.place-line", place.gps ? h("span", { html: icon("myLocation"), class: "pin" }) : null, place.name, places.label(place) ? " · " + places.label(place) : "");
}

export function tile(title, ic, ...body) {
  return h("section.card.wx-tile", h("h3.tile-h", h("span", { html: icon(ic), style: "display:contents" }), title), ...body);
}

// Wind compass: the arrow points where the wind blows TO; the label says where it comes FROM.
export function compass(deg, kmh, gust, size = 120) {
  const ticks = Array.from({ length: 36 }, (_, i) => { const a = i * 10 * Math.PI / 180, r1 = i % 9 === 0 ? 40 : 44; return `<line x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * 47}" y2="${50 - Math.cos(a) * 47}" stroke="currentColor" stroke-opacity="${i % 9 === 0 ? .7 : .3}" stroke-width="${i % 9 === 0 ? 2 : 1}"/>`; }).join("");
  const lbl = [["N", 50, 15], ["E", 86, 51], ["S", 50, 88], ["W", 14, 51]].map(([t, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="8" font-weight="700" fill="currentColor" opacity=".7">${t}</text>`).join("");
  const arrow = deg == null ? "" : `<g transform="rotate(${deg + 180} 50 50)"><path d="M50 18 L57 34 L51.5 31 L51.5 72 L48.5 72 L48.5 31 L43 34z" fill="var(--accent)"/><circle cx="50" cy="76" r="3.5" fill="none" stroke="var(--accent)" stroke-width="2"/></g>`;
  return h("div.compass", { style: { width: size + "px", height: size + "px" }, html: `<svg viewBox="0 0 100 100" aria-label="Wind from ${dirName(deg)}">${ticks}${lbl}${arrow}</svg>` },
    h("div.compass-c", h("strong", W(kmh).split(" ")[0]), h("span.small", W(kmh).split(" ")[1] || "")));
}

// Sun arc between sunrise and sunset with the current sun position.
export function sunArc(rise, set, now = Date.now() / 1000) {
  const f = Math.max(0, Math.min(1, (now - rise) / (set - rise)));
  const up = now >= rise && now <= set;
  const x = 10 + 80 * f, y = 50 - Math.sin(Math.PI * f) * 38;
  return h("div.sunarc", { html: `<svg viewBox="0 0 100 56" aria-hidden="true"><line x1="2" y1="50" x2="98" y2="50" stroke="currentColor" stroke-opacity=".25"/><path d="M10 50 Q50 -26 90 50" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="3 3"/>${up ? `<path d="M10 50 Q${10 + 40 * f} ${50 - 76 * f} ${x} ${y}" fill="none" stroke="#f7b500" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="5" fill="#ffc21a"/>` : ""}</svg>` });
}

// Temperature range bar for daily rows: [lo..hi] within [min..max] of the period.
export function rangeBar(lo, hi, min, max, now = null) {
  const span = max - min || 1;
  const a = ((lo - min) / span) * 100, b = ((hi - min) / span) * 100;
  const bar = h("span.rbar", h("i", { style: { left: a + "%", width: Math.max(4, b - a) + "%", background: `linear-gradient(90deg, ${tempColor(lo)}, ${tempColor(hi)})` } }));
  if (now != null) bar.append(h("b", { style: { left: ((now - min) / span) * 100 + "%" }, title: "Now " + T(now) }));
  return bar;
}

export const windArrow = (deg) => h("span.warrow", { style: { transform: `rotate(${(deg ?? 0) + 180}deg)` }, html: '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M12 3l6 14-6-3-6 3z" fill="currentColor"/></svg>', title: "From " + dirName(deg) });

// "Updated 5 min ago" / "Offline · saved 3 h ago" / "Couldn't update · saved 2 h ago".
// Second argument: the place state ({ stale, pending, offline, error }) or a boolean (stale).
export function updated(t, st) {
  const s = typeof st === "object" && st ? st : { stale: !!st };
  const off = s.offline || navigator.onLine === false;
  const label = s.stale ? (off ? "Offline · saved " : "Couldn't update · saved ") : s.pending ? (off ? "Offline · saved " : "Saved ") : "Updated ";
  return h("span.small.updated" + (s.stale ? ".is-stale" : ".muted"), label, fmt.ago(t), s.pending && !s.stale && !off ? " · updating…" : "",
    s.fc ? h("span.src", { title: s.fc.fellBackFrom?.length ? "The usual source didn't answer, so this one was used." : "Where this forecast comes from." }, " · ", cleanIf(sourceLabel(s.fc))) : null);
}
// A line for secondary screens that show a saved copy (rec from api.js load()).
export function staleNote(rec) {
  if (!rec || !rec.stale) return null;
  const off = rec.offline || navigator.onLine === false;
  return h("p.small.wx-stale-note", { role: "status" }, h("span", { html: icon("wifiOff"), style: "display:contents" }),
    off ? " Offline: showing data saved " : rec.error?.status === 429 ? " The service is busy: showing data saved " : " Couldn't update: showing data saved ", fmt.ago(rec.t), ".");
}

export function seg(options, value, onChange) {
  const el = h("div.chips.seg", { role: "tablist" });
  const draw = (v) => el.replaceChildren(...options.map(([k, l]) => h("button.chip" + (k === v ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === v), onclick: () => { draw(k); onChange(k); } }, l)));
  draw(value);
  return el;
}

// Formatters for the pure text modules (story.js, rules.js, trips.js…) in the
// user's units and the place's time zone.
export function wxFmt(tz) {
  return { T, P, W, S, dT: (c) => Math.round(Math.abs(units().temp === "f" ? c * 1.8 : c)) + "°", time: (t) => tTime(t, tz),
    day: (t) => new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: tz || undefined }).format(t * 1000) };
}

export { iconBtn };
