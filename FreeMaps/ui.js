// Shared UI context + small builders used by every FreeMaps view.
import { h, fmt, toast } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { mi } from "./icons.js";

// Runtime context, filled in by app.js at start-up (map, router helpers, sheet...).
export const app = {};

export const ico = (name, cls = "") => h("span.ico" + (cls ? "." + cls : ""), { html: mi(name), "aria-hidden": "true" });
export const ibtn = (name, label, onclick, cls = "") =>
  h("button.icon-btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", title: label, "aria-label": label, onclick, html: mi(name) });
export const btn = (label, iconName, onclick, cls = "") =>
  h("button.btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", onclick }, iconName ? ico(iconName) : null, h("span", label));

// Maneuver icon, rotated for slight/sharp variants.
export function maneuverIcon(step, cls = "") {
  const el = ico(step.icon || "straight", "man" + (cls ? "." + cls : ""));
  if (step.rot) el.style.transform = `rotate(${step.rot}deg)`;
  if (step.icon === "roundabout" && step.exit) el.append(h("b.exitno", String(step.exit)));
  return el;
}

// Panel header: title + optional subtitle + close button.
export function header(title, { sub, onClose, actions = [], back } = {}) {
  return h("header.fm-head.fm-drag",
    back ? ibtn("back", "Back", back) : null,
    h("div.grow", h("h2.ellipsis", title), sub ? h("div.muted.small.ellipsis", sub) : null),
    actions,
    onClose ? ibtn("close", "Close", onClose) : null);
}

export function errorBox(message, onRetry, extra) {
  return h("div.fm-error", { role: "alert" },
    ico("warning"),
    h("div.grow", h("div", message), extra || null),
    onRetry ? h("button.btn.sm", { type: "button", onclick: onRetry }, "Try again") : null);
}
export const loadingBox = (text = "Loading…") => h("div.fm-loading", { role: "status" }, h("div.spinner"), h("span.muted", text));

export const etaText = (sec) => fmt.clock(new Date(Date.now() + sec * 1000));
export const durText = (sec) => fmt.duration(sec);
export const distText = (m) => fmt.distance(m);
// Heights (elevation, climb) stay in feet or metres, never miles/km.
export const eleText = (m) => { const imp = fmt.distance(1609.344).endsWith("mi"); return imp ? Math.round(m * 3.28084).toLocaleString() + " ft" : Math.round(m).toLocaleString() + " m"; };

export async function copyText(text, what = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(what); }
  catch {
    const ta = h("textarea", { value: text, style: "position:fixed;opacity:0" });
    document.body.append(ta); ta.select();
    try { document.execCommand("copy"); toast(what); } catch { toast("Couldn't copy"); }
    ta.remove();
  }
}

// Map markers (0×0 anchors; the visible part is offset with CSS).
export function pinMarker(iconName = "place", { color, label, title } = {}) {
  const el = h("div.fm-pinwrap", { title: title || "" },
    h("div.fm-pin", { style: color ? { "--pin": color } : null, html: `<svg viewBox="0 0 24 24" class="fm-pin-bg" aria-hidden="true"><path d="M12 1.5C7.3 1.5 3.5 5.3 3.5 10c0 6.1 7.4 12 7.7 12.3.5.4 1.1.4 1.6 0 .3-.3 7.7-6.2 7.7-12.3 0-4.7-3.8-8.5-8.5-8.5z"/></svg>` },
      label ? h("b.fm-pin-label", label) : ico(iconName)));
  return el;
}
export function poiMarker(iconName, { title, onclick, color, small } = {}) {
  const b = h("button.fm-poi" + (small ? ".small" : ""), { type: "button", "aria-label": title || "Place", title: title || "", dataset: { interactive: "1" }, onclick },
    h("span.fm-poi-dot", { style: color ? { background: color } : null }, ico(iconName)));
  return b;
}
export function dotMarker(cls, title) { return h("div.fm-dot." + cls, { title: title || "" }); }

export const isMobile = () => matchMedia("(max-width: 760px)").matches;

// Small SVG line chart: pts = [[x, y], ...]. Returns a block with min/max labels.
export function lineChart(pts, { H = 80, label = "", yText = (v) => String(Math.round(v)), xText = (v) => String(v), minSpan = 10, color = "var(--accent)" } = {}) {
  if (!pts || pts.length < 2) return null;
  const W = 320;
  const x0 = pts[0][0], x1 = pts[pts.length - 1][0] || 1;
  // A loop, not Math.min(...list): spreading a long imported track throws RangeError.
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  if (hi - lo < minSpan) { const m = (hi + lo) / 2; hi = m + minSpan / 2; lo = m - minSpan / 2; }
  const step = Math.max(1, Math.floor(pts.length / 400));
  const path = pts.filter((_, i) => i % step === 0 || i === pts.length - 1)
    .map(([x, y], i) => `${i ? "L" : "M"}${((x - x0) / (x1 - x0 || 1) * W).toFixed(1)},${(H - (y - lo) / (hi - lo) * (H - 6) - 3).toFixed(1)}`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label} from ${yText(lo)} to ${yText(hi)}">
    <path d="${path}L${W},${H}L0,${H}Z" fill="${color}" fill-opacity=".16"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  return h("div.fm-elev", h("div.fm-elevsvg", { html: svg }), h("div.row.muted.small", h("span.grow", `${label}: ${yText(lo)} – ${yText(hi)}`), h("span", xText(x1 - x0))));
}
// Climb and descent from a height profile, ignoring noise under 3 m.
export function climb(heights) {
  let gain = 0, loss = 0, last = null;
  for (const v of heights) { if (v == null) continue; if (last == null) { last = v; continue; } const d = v - last; if (Math.abs(d) >= 3) { if (d > 0) gain += d; else loss -= d; last = v; } }
  return { gain, loss };
}
// Coloured line badge ("S3", "U2") for transit.
export function lineBadge(l) {
  return h("span.fm-line", { style: l.color ? { background: l.color, color: l.textColor || "#fff" } : null }, ico(l.icon), l.line ? h("b", cleanIf(l.line)) : null);
}
