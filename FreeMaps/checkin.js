// Trip check-in (#/checkin): there's no server, so FreeMaps can't share your
// live location. Instead it reminds you at the interval you pick, and each
// reminder opens FreeMessenger with a ready message (where you are, your ETA
// when navigating, battery) for you to send to the person you chose.
// Nothing is ever sent without you pressing Send. Settings stay on this device.
import { h, clear, toast, fmt, notify, askNotify, haptic, sendToMessenger } from "../core/core.js";
import { Loc } from "./location.js";
import { plainText } from "./safe.js";
import { navState } from "./navui.js";
import { app, ico, header, distText } from "./ui.js";

import { INTERVALS, checkinMessage, nextDue } from "./emergency.js";
export { INTERVALS, checkinMessage, nextDue };
const defClock = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const intervalText = (m) => (m < 60 ? m + " min" : m / 60 + (m === 60 ? " hour" : " hours"));

/* ------------------------------------------------ state + reminders */

const KEY = "checkin";
const DEF = { on: false, every: 30, started: 0, lastSent: 0, contact: "", note: "", battery: true, nags: 0 };
const get = () => ({ ...DEF, ...(app.store.get(KEY, null) || {}) });
const put = (patch) => { const s = { ...get(), ...patch }; app.store.set(KEY, s); schedule(); return s; };
export const checkinActive = () => get().on;
let timer = 0;

function schedule() {
  clearTimeout(timer);
  const s = get();
  if (!s.on) return;
  const due = nextDue(s);
  // Reminders repeat every 5 minutes (3 times) until you check in.
  const at = s.nags ? Math.max(Date.now() + 1000, due + s.nags * 5 * 60000) : due;
  timer = setTimeout(remind, Math.max(1000, Math.min(at - Date.now(), 2 ** 31 - 1)));
}

function remind() {
  const s = get();
  if (!s.on) return;
  const who = plainText(s.contact, 80) ? ` with ${plainText(s.contact, 80)}` : "";
  haptic("warn");
  notify("Time to check in", { body: `Tap to send your location${who}.`, tag: "freemaps-checkin", requireInteraction: true, onclick: () => { window.focus(); compose("ok"); } });
  toast(`Time to check in${who}`, { action: "Check in", onAction: () => compose("ok"), ms: 30000, id: "checkin" });
  app.store.set(KEY, { ...s, nags: Math.min(3, s.nags + 1) });
  if (s.nags + 1 < 3) schedule();
}

async function battery() {
  try { if (navigator.getBattery) { const b = await navigator.getBattery(); return b.level; } } catch {}
  return null;
}

// Builds the message and opens FreeMessenger with it (you pick the chat and press Send).
export async function compose(kind = "ok") {
  const s = get();
  let p = Loc.last && (Date.now() - Loc.last.timestamp < 120000 || Loc.last.simulated) ? Loc.last : null;
  if (!p) { try { p = await app.locate({ quiet: true }); } catch { p = Loc.last; } }
  const nav = navState && navState();
  const st = nav && nav.state;
  const text = checkinMessage({
    kind, lat: p && p.lat, lon: p && p.lon, acc: p && p.accuracy,
    dest: nav ? nav.destName || "my destination" : "", eta: st && st.eta ? new Date(st.eta) : null, remaining: st && st.remainingDist ? distText(st.remainingDist) : "",
    battery: s.battery ? await battery() : null, note: s.note,
  });
  sendToMessenger({ text });
  if (kind === "arrived") { put({ on: false, nags: 0 }); toast("Check-ins stopped. Glad you made it!"); }
  else if (s.on) put({ lastSent: Date.now(), nags: 0 });
  if (kind === "help") app.go("/sos");
  else if (location.hash.startsWith("#/checkin")) app.router.render();
}

export function initCheckin() {
  schedule();
  // Background tabs throttle timers: check again when the app comes back.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const s = get();
    if (s.on && Date.now() >= nextDue(s) && !s.nags) remind(); else schedule();
  });
}

/* ------------------------------------------------ view */

export function checkinView(params, query, isCurrent) {
  app.view("checkin", "half");
  app.setSearchText("");
  const node = h("div.fm-checkin");
  let tick = 0;
  app.onLeave(() => clearInterval(tick));
  const render = () => {
    const s = get();
    clear(node).append(header("Trip check-in", { sub: s.on ? "On · reminders every " + intervalText(s.every) : "Let someone know you're OK", onClose: app.back }));
    if (s.on) {
      const due = nextDue(s);
      const left = due - Date.now();
      const nav = navState && navState();
      node.append(
        h("div.fm-checkcard", { "aria-live": "polite" },
          h("div.fm-checkbig", left > 0 ? "Next check-in in " + fmt.duration(Math.ceil(left / 60000) * 60) : "Check-in due now"),
          h("div.muted.small", [`at ${defClock(new Date(due))}`, s.contact ? "with " + s.contact : null, s.lastSent ? "last sent " + fmt.ago(s.lastSent) : "started " + fmt.ago(s.started)].filter(Boolean).join(" · ")),
          nav && nav.state ? h("div.small", ico("directions"), ` Navigating to ${nav.destName || "your destination"}: ETA ${defClock(new Date(nav.state.eta))}`) : null),
        h("div.fm-actions.wrap",
          h("button.btn.primary", { type: "button", onclick: () => compose("ok") }, ico("check"), h("span", "Check in now")),
          h("button.btn", { type: "button", onclick: () => compose("arrived") }, ico("flag"), h("span", "I've arrived")),
          h("button.btn.danger", { type: "button", onclick: () => compose("help") }, ico("sos"), h("span", "I need help"))),
        h("div.row.wrap.fm-gap",
          h("span.muted.small.grow", "Change interval:"),
          ...INTERVALS.map((m) => h("button.chip.sm" + (m === s.every ? ".on" : ""), { type: "button", onclick: () => { put({ every: m, nags: 0 }); render(); } }, intervalText(m)))),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { put({ on: false, nags: 0 }); toast("Check-ins stopped"); render(); } }, ico("stop"), "Stop check-ins"));
    } else {
      let every = s.every;
      const contact = h("input.input", { type: "text", value: s.contact, placeholder: "e.g. Sam, Mum, the hut warden", maxlength: 60, "aria-label": "Who you check in with" });
      const note = h("textarea.input", { rows: 2, value: s.note, maxlength: 300, placeholder: "Optional: your plan, e.g. “Hiking the ridge trail, back by 6 pm.”", "aria-label": "Note added to every message" });
      const bat = h("input", { type: "checkbox", checked: s.battery });
      const chips = h("div.chips.wrap", { role: "radiogroup", "aria-label": "Remind me every" });
      const drawChips = () => chips.replaceChildren(...INTERVALS.map((m) => h("button.chip" + (m === every ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(m === every), onclick: () => { every = m; drawChips(); } }, intervalText(m))));
      drawChips();
      const start = async (sendNow) => {
        await askNotify({ why: "to remind you when it's time to check in, even when FreeMaps is in the background" });
        put({ on: true, every, started: Date.now(), lastSent: 0, nags: 0, contact: contact.value.trim(), note: note.value.trim(), battery: bat.checked });
        haptic("success");
        if (sendNow) await compose("start");
        else toast(`Check-in reminders every ${intervalText(every)}`);
        render();
      };
      node.append(
        h("p.small", "FreeMaps can't share your location live (there's no server), so it ", h("b", "reminds you"), " at the interval you choose. Each reminder opens FreeMessenger with your position and ETA ready; you pick the chat and press Send."),
        h("label.field", h("span", "Who you check in with"), contact),
        h("div.field", h("span", "Remind me every"), chips),
        h("label.field", h("span", "Note"), note),
        h("label.fm-switchrow", h("span.grow", "Include battery level"), h("span.switch", bat, h("i"))),
        h("div.fm-actions.wrap",
          h("button.btn.primary", { type: "button", onclick: () => start(true) }, ico("chat"), h("span", "Start & send first message")),
          h("button.btn", { type: "button", onclick: () => start(false) }, ico("bell"), h("span", "Start reminders only"))),
        h("p.muted.small", "Reminders work while FreeMaps is open or in the background; a phone may delay them when the browser is closed. Keep the app open on long trips."));
    }
  };
  render();
  tick = setInterval(() => { if (isCurrent() && get().on) render(); }, 30000);
  return node;
}
