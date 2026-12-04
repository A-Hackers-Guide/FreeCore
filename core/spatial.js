// Spatial navigation: drive any Free app with a TV remote, a game controller,
// a Quest controller or just the arrow keys.
//
// Turns on automatically on TVs, consoles and headsets, and on any device the
// moment a gamepad is used. Arrow keys / D-pad / left stick move focus to the
// nearest control in that direction; Enter / A activates; Back / Escape / B
// closes the top dialog or goes back. Elements can opt out with
// data-nav="off" (e.g. a map canvas that wants the arrow keys itself), and
// gamepad buttons can be mapped to app shortcuts with `gamepadMap`.

import { device, markGamepadInput } from "./device.js";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), video[controls], summary';
let forced = false;
const active = () => forced || device.form === "tv" || device.form === "vr" || device.input === "gamepad";

function visible(el) {
  if (el.closest('[hidden], [inert], [data-nav="off"]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
}
function scope() {
  // Dialogs / menus trap navigation; otherwise the whole page.
  const layers = document.querySelectorAll(".backdrop, .menu, [role=dialog][aria-modal=true]");
  return layers.length ? layers[layers.length - 1] : document.body;
}
function candidates() { return Array.from(scope().querySelectorAll(FOCUSABLE)).filter(visible); }

function center(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

export function move(dir) {
  const list = candidates();
  if (!list.length) return false;
  const cur = document.activeElement && list.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { focus(list[0]); return true; }
  const a = cur.getBoundingClientRect(), ca = center(a);
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect(), cb = center(b);
    const dx = cb.x - ca.x, dy = cb.y - ca.y;
    let main, cross, overlap;
    if (dir === "left" || dir === "right") {
      main = dir === "right" ? b.left - a.right : a.left - b.right;
      if ((dir === "right" ? dx : -dx) <= 4) continue;
      overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      cross = Math.abs(dy);
    } else {
      main = dir === "down" ? b.top - a.bottom : a.top - b.bottom;
      if ((dir === "down" ? dy : -dy) <= 4) continue;
      overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      cross = Math.abs(dx);
    }
    // Prefer things in the same row/column, then the closest.
    const score = Math.max(main, 0) + cross * (overlap > 0 ? 0.3 : 2.2);
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { focus(best); return true; }
  // Nothing that way: scroll the page/container a bit so more content appears.
  const sc = scrollParent(cur);
  const amt = 0.6 * (dir === "up" || dir === "down" ? sc.clientHeight : sc.clientWidth);
  sc.scrollBy({ top: dir === "down" ? amt : dir === "up" ? -amt : 0, left: dir === "right" ? amt : dir === "left" ? -amt : 0, behavior: "smooth" });
  return false;
}
function scrollParent(el) {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth)) return n;
  }
  return document.scrollingElement || document.documentElement;
}
function focus(el) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: device.lowEnd ? "auto" : "smooth" });
}

export function back() {
  // Let the app handle Back first (e.g. leave map-pan mode): window.addEventListener("fc:back", e => { ...; e.preventDefault(); })
  if (!dispatchEvent(new Event("fc:back", { cancelable: true }))) return;
  const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  // A view that owns the arrows (a video player) decides what Back means: it gets Escape.
  if (document.querySelector('[data-nav="capture"]')) { (document.activeElement || document.body).dispatchEvent(esc); return; }
  const layers = document.querySelectorAll(".backdrop, .menu");
  if (layers.length) { (document.activeElement || document.body).dispatchEvent(esc); return; }
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
  if (history.length > 1 && location.hash && location.hash !== "#/") history.back();
}

const DIRS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
addEventListener("keydown", (e) => {
  if (!active() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  const typing = t && (t.isContentEditable || /^(TEXTAREA)$/.test(t.tagName) || (t.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range)$/.test(t.type)));
  const dir = DIRS[e.key];
  if (dir) {
    if (t && t.closest && t.closest('[data-nav="off"]')) return;
    if (document.fullscreenElement) return;                              // fullscreen players own the arrows
    if (document.querySelector('[data-nav="capture"]')) return;          // an app view asked for raw arrows
    if (typing && (dir === "left" || dir === "right")) return;           // caret moves inside text
    if (t && t.type === "range" && (dir === "left" || dir === "right")) return; // sliders adjust
    if (t && t.tagName === "SELECT") return;
    if (t && t.tagName === "VIDEO") return;
    e.preventDefault();
    move(dir);
  } else if (e.key === "GoBack" || e.key === "BrowserBack" || (e.key === "Backspace" && !typing) || e.keyCode === 10009 /* Tizen back */ || e.keyCode === 461 /* webOS back */) {
    e.preventDefault();
    back();
  }
}, true);

/* --------------------------------------------------------------- gamepads */

// Buttons (standard mapping): 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3, 11 R3, 12-15 D-pad, 16 Home.
// Apps can map X/Y/LB/RB/LT/RT/View/Menu/L3/R3/Home to their own shortcuts:
//   gamepadMap[3] = () => player.toggle();
export const gamepadMap = {};
// Optional labels for the controller help overlay: gamepadHelp[3] = "Play / pause".
export const gamepadHelp = {};
let raf = 0;
const prev = new Map();
let repeatAt = 0, heldDir = null;

function key(k) { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); }
function activate() {
  const el = document.activeElement;
  if (el && el !== document.body) el.click(); else move("down");
}
function poll(t) {
  raf = 0;
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  if (!pads.length) return;
  for (const p of pads) {
    const was = prev.get(p.index) || [];
    const now = p.buttons.map((b) => b.pressed || b.value > 0.5);
    const pressed = (i) => now[i] && !was[i];
    if (now.some(Boolean)) markGamepadInput();
    if (pressed(0)) activate();
    if (pressed(1)) back();
    for (const i of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16]) {
      if (!pressed(i)) continue;
      if (gamepadMap[i]) gamepadMap[i]();
      // View with nothing mapped: show the keyboard / controller help overlay.
      else if (i === 8) dispatchEvent(new Event("fc:gamepadhelp"));
    }
    // Direction from D-pad or left stick, with key-repeat while held.
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const dir = now[12] || ay < -0.6 ? "up" : now[13] || ay > 0.6 ? "down" : now[14] || ax < -0.6 ? "left" : now[15] || ax > 0.6 ? "right" : null;
    if (dir && (dir !== heldDir || t > repeatAt)) {
      markGamepadInput();
      const k = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[dir];
      const el = document.activeElement;
      // Sliders and videos take left/right as adjustments; elements that opted
      // out of spatial nav (data-nav="off", e.g. a map) get raw arrow keys.
      if ((el && el.closest && el.closest('[data-nav="off"]')) || document.querySelector('[data-nav="capture"]')) key(k);
      else if (el && (el.type === "range" || el.tagName === "VIDEO") && (dir === "left" || dir === "right")) key(k); else move(dir);
      repeatAt = t + (dir === heldDir ? 120 : 380);
    }
    heldDir = dir;
    // Right stick scrolls.
    const ry = p.axes[3] || 0;
    if (Math.abs(ry) > 0.25) scrollParent(document.activeElement || document.body).scrollBy(0, ry * 22);
    prev.set(p.index, now);
  }
  raf = requestAnimationFrame(poll);
}
function startPolling() { if (!raf) raf = requestAnimationFrame(poll); }
addEventListener("gamepadconnected", startPolling);
// Some browsers only expose pads after a button press; poll on focus too.
addEventListener("focus", () => { if (navigator.getGamepads && Array.from(navigator.getGamepads()).some(Boolean)) startPolling(); });

export function enableSpatialNav(on = true) { forced = on; }
