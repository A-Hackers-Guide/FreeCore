// Page-level keyboard handling for screens that own keys outside the player
// (the video editor, the subtitle editor). Installed as a window capture
// listener when this module is first imported, i.e. before app.js's player-key
// guard, so these pages get their keys first. Typing in fields is left alone.
let current = null;

addEventListener("keydown", (e) => {
  if (!current) return;
  if (!current.el.isConnected) { current = null; return; }
  if (document.querySelector(".backdrop, .menu")) return;
  const t = e.target;
  const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  if (typing && e.key !== "Escape") return;
  if (current.handler(e) === true) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// handler(e) returns true when it used the key. Cleared automatically when `el` leaves the page.
export function setPageKeys(el, handler) { current = el && handler ? { el, handler } : null; }
export const comboOf = (e) => (e.ctrlKey || e.metaKey ? "ctrl+" : "") + (e.shiftKey && e.key.length > 1 ? "shift+" : "") + e.key.toLowerCase();
