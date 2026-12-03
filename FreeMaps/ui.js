// Shared UI context + small builders used by every FreeMaps view.
import { h, fmt, toast } from "../core/core.js";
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
