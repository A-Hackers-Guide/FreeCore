// First-run tour of FreeMusic's main tabs (core onboarding(): shown once,
// Esc skips, arrow keys step). Targets are whichever copy of a nav link is
// visible: bottom tabs on phones, the side nav on bigger screens.
import { onboarding, resetOnboarding } from "../core/core.js";

// Only the app's own navigation (bottom tabs or side nav), never a link inside a page.
const visible = (sel) => [...document.querySelectorAll(`.tabbar ${sel}, .nav ${sel}, .topbar ${sel}, ${sel}.top-more`)]
  .find((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== "hidden"; }) || null;
const ID = "music";

export function startTour(force = false) {
  // Not over a shared link, a dialog or the player: it waits for the next visit then.
  const busy = () => !!document.querySelector(".dialog, .fc-tour-layer, .karaoke, .ambient") || !["", "#", "#/"].includes(location.hash);
  if (!force) {
    try { if (localStorage.getItem("freecore.tour." + ID)) return Promise.resolve("seen"); } catch {}
    if (busy()) return Promise.resolve("later");
  } else resetOnboarding(ID);
  const steps = [
    { title: "Welcome to FreeMusic", text: "Live radio, podcasts, free legal music and your own songs. No account, no ads, nothing leaves this device. Here's a 20-second tour." },
    { target: visible('a[href="#/radio"]'), title: "Radio", text: "50,000 live stations. Browse by genre, country or the radio map, and keep favourites with the heart." },
    { target: visible('a[href="#/podcasts"]'), title: "Podcasts", text: "Subscribe without an account. Chapters, transcripts, smart speed and downloads for offline listening." },
    { target: visible('a[href="#/search"]'), title: "Search", text: "One box for stations, free Internet Archive music, podcasts, audiobooks and your library. Press / to jump here." },
    { target: visible('a[href="#/library"]'), title: "Your library", text: "Add files or link a whole folder. Tags, covers and lyrics are read on this device and everything plays offline." },
    { target: document.querySelector(".top-more:not([hidden])") && document.querySelector(".top-more").getClientRects().length ? document.querySelector(".top-more") : visible('a[href="#/discover"]'), title: "Lots more", text: "Discover, Studio, car mode, a music quiz, recap and more live here. Ctrl+K (or Settings → Search actions) finds any screen or action." },
  ];
  return onboarding(ID, steps, { force });
}
