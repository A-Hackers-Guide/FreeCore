// Accessibility helpers for FreeNotes (round 5).
//  - announce(msg): a polite screen-reader announcement (one shared live region)
//  - a Tab focus trap for the core dialogs (core restores focus on close but
//    lets Tab wander into the page behind the dialog)
//  - savedAnnouncer(): "Saved" for screen readers once per writing burst, not on every keystroke
import { h } from "../core/core.js";

let live = null;
export function announce(msg) {
  if (!live) { live = h("div.sr-only", { role: "status", "aria-live": "polite", "aria-atomic": "true" }); document.body.append(live); }
  live.textContent = "";
  // a fresh text node after a tick makes screen readers repeat identical messages
  setTimeout(() => { live.textContent = msg; }, 30);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
export const focusables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length && !el.closest("[hidden], [inert]"));

export function installFocusTrap(doc = document) {
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.defaultPrevented) return;
    const dialogs = doc.querySelectorAll(".backdrop .dialog");
    const box = dialogs[dialogs.length - 1];
    if (!box) return;
    const list = focusables(box);
    if (!list.length) { e.preventDefault(); box.setAttribute("tabindex", "-1"); box.focus(); return; }
    const first = list[0], last = list[list.length - 1], cur = doc.activeElement;
    if (!box.contains(cur)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  }, true);
}

// Call after each save; speaks "Saved" when typing has paused, at most every 20 s.
export function savedAnnouncer(msg = "Note saved") {
  let t = 0, lastSaid = 0;
  return {
    saved() { clearTimeout(t); t = setTimeout(() => { if (Date.now() - lastSaid > 20000) { lastSaid = Date.now(); announce(msg); } }, 2500); },
    typing() { clearTimeout(t); },
    stop() { clearTimeout(t); },
  };
}
