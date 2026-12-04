// First-run tour (core onboarding): shown once on the first visit, again from
// the menu ("Quick tour") or the command palette. Loaded only when needed.
import { onboarding, device } from "../core/core.js";

export const TOUR_ID = "maps";
export const tourPending = () => { try { return !localStorage.getItem("freecore.tour." + TOUR_ID); } catch { return false; } };

export function tourSteps() {
  const tv = device.form === "tv", touch = device.touch;
  return [
    { target: ".fm-search .fm-input", title: "Search anything",
      text: "Places, addresses, coordinates or plus codes. Suggestions appear as you type; what you've searched stays on this device." },
    { target: ".fm-locate", title: "Your location",
      text: "Show where you are, then press again to follow your heading. Your position is only sent when you ask for something, such as a route." },
    { target: 'button[aria-label="Map layers"]', title: "Map styles and layers",
      text: "Satellite, terrain, cycling, transit, a high-contrast map for low vision, plus overlays such as rain radar and hiking trails." },
    { target: ".fm-search .icon-btn", title: "Everything else",
      text: "Directions with voice guidance, saved places, trip recording, offline areas, compass, emergency help and more." },
    { title: "Lists as well as maps",
      text: (tv ? "Use the arrows to move and OK to open. " : "") +
        "Routes have a Steps list, searches a results list, and Menu → List what's on the map reads out the pins and trails on screen, so nothing needs the map. " +
        (touch && !tv ? "Turn-by-turn prompts are spoken and shown in large text." : "Press Ctrl+K (or ⌘K) to find any screen or action, or ? for shortcuts.") },
  ];
}

let running = false;
export function startTour({ force = false } = {}) {
  if (running || (!force && !tourPending())) return Promise.resolve("seen");
  running = true;
  return onboarding(TOUR_ID, tourSteps(), { force }).finally(() => { running = false; });
}
