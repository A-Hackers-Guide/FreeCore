// Shared UI bits for FreeNotes: extra icons, small builders, swipe gestures.
import { h, icon as coreIcon, device, haptic } from "../core/core.js";

const P = {
  calendar: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z",
  today: "M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z",
  checkbox: "M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
  checkboxOff: "M19 5v14H5V5h14m0-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  unlock: "M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z",
  pin: "M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z",
  tag: "M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z",
  archive: "M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z",
  palette: "M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z",
  bold: "M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z",
  italic: "M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z",
  strike: "M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z",
  heading: "M5 4v3h5.5v12h3V7H19V4z",
  bullets: "M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z",
  numbers: "M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z",
  quote: "M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z",
  code: "M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z",
  table: "M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z",
  hr: "M4 11h16v2H4z",
  image: "M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z",
  brush: "M7 14c-1.66 0-3 1.34-3 3 0 1.31-1.16 2-2 2 .92 1.22 2.49 2 4 2 2.21 0 4-1.79 4-4 0-1.66-1.34-3-3-3zm13.71-9.37l-1.34-1.34a.996.996 0 0 0-1.41 0L9 12.25 11.75 15l8.96-8.96a.996.996 0 0 0 0-1.41z",
  eye: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
  split: "M3 15h8v-2H3v2zm0 4h8v-2H3v2zm0-8h8V9H3v2zm0-6v2h8V5H3zm10 0h8v14h-8V5z",
  graph: "M17 16l-4-4V8.82C14.16 8.4 15 7.3 15 6c0-1.66-1.34-3-3-3S9 4.34 9 6c0 1.3.84 2.4 2 2.82V12l-4 4H3v5h5v-3.05l4-4.2 4 4.2V21h5v-5h-4z",
  board: "M4 5v13h17V5H4zm10 2v9h-3V7h3zM6 7h3v9H6V7zm13 9h-3V7h3v9z",
  bell: "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
  print: "M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z",
  focus: "M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm-7 7H3v4c0 1.1.9 2 2 2h4v-2H5v-4zM5 5h4V3H5c-1.1 0-2 .9-2 2v4h2V5zm14-2h-4v2h4v4h2V5c0-1.1-.9-2-2-2zm0 16h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4z",
  template: "M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm15 0h-2v3h-3v2h3v3h2v-3h3v-2h-3z",
  stats: "M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z",
  undo: "M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z",
  redo: "M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16a8.002 8.002 0 0 1 7.6-5.5c1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z",
  eraser: "M16.24 3.56l4.95 4.94c.78.79.78 2.05 0 2.84L12 20.53a4.008 4.008 0 0 1-5.66 0L2.81 17c-.78-.79-.78-2.05 0-2.84l10.6-10.6c.79-.78 2.05-.78 2.83 0zM4.22 15.58l3.54 3.53c.78.79 2.04.79 2.83 0l3.53-3.53-4.95-4.95-4.95 4.95z",
  inbox: "M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z",
  copy: "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
  upcoming: "M16 1H8v2h8V1zm-5 13h2V8h-2v6zm8-6.6 1.4-1.4c-.4-.5-.9-1-1.4-1.4L17.6 6A9 9 0 1 0 21 13c0-2.1-.7-4.1-2-5.6zM12 20a7 7 0 1 1 0-14 7 7 0 0 1 0 14z",
  overdue: "M11 15h2v2h-2zm0-8h2v6h-2zm1-5C6.47 2 2 6.5 2 12a10 10 0 1 0 10-10zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16z",
  done: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
  subtask: "M19 15l-6 6-1.42-1.42L15.17 16H4V4h2v10h9.17l-3.59-3.58L13 9l6 6z",
  agenda: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  week: "M3 5v14h18V5H3zm4 12H5V7h2v10zm4 0H9V7h2v10zm4 0h-2V7h2v10zm4 0h-2V7h2v10z",
  day: "M3 5v14h18V5H3zm16 12H5V7h14v10z",
  month: "M3 3v18h18V3H3zm4 16H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm4 8H9v-2h2v2zm0-4H9v-2h2v2zm0-4H9V9h2v2zm4 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm4 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm0-4H5V5h14v2z",
};
// icon(name): FreeNotes' own icons first, then the shared FreeCore set.
export function ico(name) {
  if (P[name]) return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${P[name]}"/></svg>`;
  return coreIcon(name);
}
export const icn = (name) => h("span.icn", { html: ico(name) });
export const ibtn = (name, label, onclick, cls = "") =>
  h("button.icon-btn" + (cls ? "." + cls.split(" ").filter(Boolean).join(".") : ""), { type: "button", title: label, "aria-label": label, onclick, html: ico(name) });
export const btn = (name, label, onclick, cls = "") =>
  h("button.btn" + (cls ? "." + cls.split(" ").filter(Boolean).join(".") : ""), { type: "button", onclick }, name ? h("span", { html: ico(name), style: "display:contents" }) : null, label);
export const go = (hash) => { if (location.hash !== hash) location.hash = hash; };
export function emptyState(iconName, title, text, action) {
  return h("div.empty", h("span", { html: ico(iconName), style: "display:contents" }), h("h3", title), text ? h("p", text) : null, action || null);
}

// Note colours (work in light and dark themes via CSS: [data-color=...]).
export const COLORS = [
  ["", "Default"], ["red", "Red"], ["orange", "Orange"], ["yellow", "Yellow"], ["green", "Green"],
  ["teal", "Teal"], ["blue", "Blue"], ["purple", "Purple"], ["pink", "Pink"], ["brown", "Brown"], ["gray", "Gray"],
];
export const EVENT_COLORS = ["#e08a00", "#2f6fed", "#1f9d6b", "#d63031", "#7a4dff", "#00a3a3", "#e0405e", "#6c7a89"];
export const PRIORITY = [
  { v: 0, label: "None", color: "var(--muted)" },
  { v: 1, label: "Low", color: "#2f6fed" },
  { v: 2, label: "Medium", color: "#e08a00" },
  { v: 3, label: "High", color: "#d63031" },
];
export function colorDots(current, onPick, list = COLORS) {
  return h("div.color-dots", { role: "radiogroup", "aria-label": "Colour" }, list.map(([v, label]) =>
    h("button.color-dot", { type: "button", role: "radio", "aria-checked": String(v === current), title: label, "aria-label": label, dataset: { color: v || "none" },
      class: v === current ? "on" : "", onclick: (e) => { e.currentTarget.parentNode.querySelectorAll(".on").forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); }); e.currentTarget.classList.add("on"); e.currentTarget.setAttribute("aria-checked", "true"); onPick(v); } })));
}

// Swipe a row left/right on touch screens (buttons do the same everywhere).
// actions: { left: { label, icon, run, cls }, right: {...} }
export function swipeable(row, { left, right }) {
  if (!device.touch) return row;
  let x0 = 0, y0 = 0, dx = 0, active = false, decided = false;
  row.classList.add("swipe-row");
  const bgL = right ? h("div.swipe-bg.swipe-right", { html: ico(right.icon) + `<span>${right.label}</span>` }) : null;
  const bgR = left ? h("div.swipe-bg.swipe-left", { html: `<span>${left.label}</span>` + ico(left.icon) }) : null;
  const wrap = h("div.swipe-wrap", bgL, bgR);
  row.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; active = true; decided = false;
  }, { passive: true });
  row.addEventListener("touchmove", (e) => {
    if (!active) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!decided) { if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; decided = true; if (Math.abs(my) > Math.abs(mx)) { active = false; return; } }
    dx = mx;
    if ((dx > 0 && !right) || (dx < 0 && !left)) dx = 0;
    row.style.transform = `translateX(${dx}px)`;
    wrap.dataset.dir = dx > 0 ? "right" : "left";
    wrap.classList.toggle("armed", Math.abs(dx) > 90);
  }, { passive: true });
  const end = () => {
    if (!active) return;
    active = false;
    row.style.transition = "transform .18s";
    const fire = Math.abs(dx) > 90 ? (dx > 0 ? right : left) : null;
    row.style.transform = "";
    setTimeout(() => { row.style.transition = ""; }, 200);
    if (fire) { haptic("select"); fire.run(); }
    wrap.classList.remove("armed");
  };
  row.addEventListener("touchend", end);
  row.addEventListener("touchcancel", end);
  wrap.append(row);
  return wrap;
}

// A long-press (touch) / right-click (mouse) context menu on an element.
export function onContext(el, fn) {
  el.addEventListener("contextmenu", (e) => { e.preventDefault(); fn(e); });
  let t;
  el.addEventListener("touchstart", (e) => { t = setTimeout(() => { haptic("select"); fn(e.touches[0] ? { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY, currentTarget: el } : el); }, 550); }, { passive: true });
  ["touchend", "touchmove", "touchcancel"].forEach((ev) => el.addEventListener(ev, () => clearTimeout(t), { passive: true }));
}

export function highlight(text, q) {
  const frag = document.createDocumentFragment();
  if (!q) { frag.append(text); return frag; }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) { frag.append(text); return frag; }
  const re = new RegExp("(" + words.join("|") + ")", "gi");
  let last = 0;
  String(text).replace(re, (m, _g, i) => { frag.append(text.slice(last, i), h("mark", m)); last = i + m.length; return m; });
  frag.append(text.slice(last));
  return frag;
}
// "…words around the first match…"
export function snippet(text, q, len = 140) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!q) return t.slice(0, len);
  const w = q.toLowerCase().split(/\s+/).filter(Boolean)[0];
  const i = w ? t.toLowerCase().indexOf(w) : -1;
  if (i < 0) return t.slice(0, len);
  const s = Math.max(0, i - 40);
  return (s ? "…" : "") + t.slice(s, s + len) + (s + len < t.length ? "…" : "");
}
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// A small floating panel anchored to a button (closes on outside click / Escape).
export function popover(anchor, content) {
  document.querySelectorAll(".popover").forEach((p) => p.remove());
  const el = anchor.currentTarget || anchor.target || anchor;
  const p = h("div.popover.menu", content);
  document.body.append(p);
  const r = el.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.right - p.offsetWidth)) + "px";
  p.style.top = (r.bottom + p.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - p.offsetHeight - 6) : r.bottom + 6) + "px";
  const close = () => { p.remove(); document.removeEventListener("mousedown", away, true); document.removeEventListener("keydown", esc, true); };
  const away = (e) => { if (!p.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); el.focus && el.focus(); } };
  setTimeout(() => { document.addEventListener("mousedown", away, true); document.addEventListener("keydown", esc, true); });
  const f = p.querySelector("button, input, select"); f && f.focus();
  return { el: p, close };
}
