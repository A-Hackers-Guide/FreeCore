// First-run tour of FreeVideo's main tabs (core onboarding(): shown once per
// device, Esc skips, Enter / → next). Steps whose target isn't on screen in
// this layout (phone tabs vs desktop side bar) are left out.
import { onboarding, resetOnboarding, device } from "../core/core.js";

const ID = "video";
const shown = (el) => !!el && el.getClientRects().length > 0;
const pick = (sel) => [...document.querySelectorAll(sel)].find(shown) || null;

export function tourSteps({ touch = device.touch, tv = device.tenFoot } = {}) {
  const route = (r) => pick(`[data-route="${r}"]`);
  return [
    { title: "Welcome to FreeVideo", text: "Free films and TV, live channels, NASA, Wikimedia Commons, PeerTube and your own videos. No account, no ads, and what you watch stays on this device. Here's a quick look around." + (tv ? " Press OK for the next tip." : "") },
    { target: route("/"), title: "Home", text: "Continue watching, picks based on what you've watched (worked out on this device), what's on the live channels and hand-picked rows." },
    { target: route("/browse"), title: "Browse", text: "Classic films and TV, documentaries, cartoons and space videos, by collection, decade and genre." },
    { target: route("/live"), title: "Live TV", text: "Channels that are always on, with a programme guide. Number keys tune like a TV remote." },
    { target: route("/search"), title: "Search", text: "One search across every free source and your own videos." + (touch ? "" : " Press / from anywhere.") },
    { target: route("/library"), title: "My videos", text: "Add video files or whole folders from this device. Nothing is uploaded, and subtitle files next to a video are picked up." },
    { target: pick(".avatar-btn"), title: "Profiles", text: "Everyone gets their own history and lists. Kids profiles have big buttons, screen-time limits and a bedtime." },
    touch || tv ? null : { title: "Everything from the keyboard", text: "Press Ctrl+K (⌘K on a Mac) to jump to any screen or action, and ? for the player's keyboard shortcuts." },
  ].filter((s) => s && (!("target" in s) || s.target));
}

export function startTour({ force = false } = {}) {
  if (document.querySelector(".backdrop, .fc-tour-layer")) return Promise.resolve("skipped");
  return onboarding(ID, tourSteps(), { force });
}
export const resetTour = () => resetOnboarding(ID);
