// Dialogs, sheets and menus app-wide (round 6):
// - Tab / Shift+Tab stay inside the topmost dialog or sheet (focus trap),
//   and focus moves into a dialog that opened without taking it.
// - Leaving a screen closes the dialogs and menus that belonged to it
//   (they used to stay open over the next page).
// - The player's settings panel keeps Tab inside itself too.
import { closeTopDialog } from "../core/core.js";
import { trapIndex } from "./robust.js";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
export const focusables = (box) => [...box.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest("[hidden], [inert]") && visible(el));

const topDialog = () => { const all = document.querySelectorAll(".backdrop .dialog"); return all[all.length - 1] || null; };

export function installOverlayGuards(router) {
  addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    const box = topDialog() || (() => { const p = document.querySelector(".vp:not(.mini) .vp-panel:not([hidden])"); return p && p.contains(document.activeElement) ? p : null; })();
    if (!box) return;
    const list = focusables(box);
    if (!list.length) { e.preventDefault(); return; }
    const cur = list.indexOf(document.activeElement);
    // Only step in when focus would leave the box (or is already outside it).
    const leaving = cur < 0 || (e.shiftKey ? cur === 0 : cur === list.length - 1);
    if (!leaving) return;
    e.preventDefault();
    list[trapIndex(list.length, cur, e.shiftKey)].focus();
  }, true);

  // A dialog that opened without focusing anything gets focus (screen readers announce it).
  new MutationObserver((muts) => {
    // Round 8: a dialog closed and the button that opened it is gone (the
    // screen changed, a list re-rendered, the player was replaced): focus
    // used to fall back to <body>, so keyboard and screen reader users lost
    // their place. Send it to the player, else the page heading.
    for (const m of muts) for (const n of m.removedNodes) {
      if (!(n instanceof HTMLElement) || !n.classList.contains("backdrop")) continue;
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (document.querySelector(".backdrop") || (a && a !== document.body && a.isConnected)) return;
        const target = document.querySelector(".vp:not(.mini)") || document.querySelector("main h1, .page h1, main");
        if (!target) return;
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      });
    }
    for (const m of muts) for (const n of m.addedNodes) {
      if (!(n instanceof HTMLElement) || !n.classList.contains("backdrop")) continue;
      requestAnimationFrame(() => {
        const box = n.querySelector(".dialog");
        if (!box || box.contains(document.activeElement)) return;
        if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
        (focusables(box)[0] || box).focus({ preventScroll: true });
      });
    }
  }).observe(document.body, { childList: true, subtree: true });

  // Close what belongs to the old screen when the screen (path) changes.
  let lastPath = (location.hash.slice(1) || "/").split("?")[0];
  router.onChange((path) => {
    if (path === lastPath) return;
    lastPath = path;
    for (let i = 0; i < 12 && document.querySelector(".backdrop") && closeTopDialog(); i++);
    document.querySelectorAll(".menu").forEach((m) => m.remove());
  });
}
