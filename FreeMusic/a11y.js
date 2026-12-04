// Keyboard and screen-reader polish for pop-up menus (the shared menu()
// helper): arrow keys / Home / End move between items (as role="menu"
// promises), and when a menu closes without choosing anything (Escape, a
// click elsewhere) focus goes back to the button that opened it instead of
// being lost at the top of the page.
let lastFocus = null;
document.addEventListener("focusin", (e) => {
  const t = e.target;
  if (t && t.closest && !t.closest(".menu")) lastFocus = t;
}, true);

document.addEventListener("keydown", (e) => {
  const m = e.target && e.target.closest && e.target.closest(".menu[role=menu]");
  if (!m || e.altKey || e.ctrlKey || e.metaKey) return;
  const items = [...m.querySelectorAll("[role=menuitem]:not([disabled])")];
  if (!items.length) return;
  let i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") i = (i + 1) % items.length;
  else if (e.key === "ArrowUp") i = (i - 1 + items.length) % items.length;
  else if (e.key === "Home") i = 0;
  else if (e.key === "End") i = items.length - 1;
  else return;
  e.preventDefault(); e.stopPropagation();
  items[i].focus();
}, true);

new MutationObserver((recs) => {
  for (const r of recs) for (const n of r.removedNodes) {
    if (!(n instanceof HTMLElement) || !n.matches(".menu")) continue;
    // Give a chosen item's action the chance to move focus first (a dialog, a new page).
    setTimeout(() => {
      const a = document.activeElement;
      if ((!a || a === document.body || !a.isConnected) && lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
    }, 0);
  }
}).observe(document.body, { childList: true }); // menus are added straight to <body>
