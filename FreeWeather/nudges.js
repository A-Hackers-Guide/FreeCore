// While FreeWeather is open: a nudge when rain / snow is about to start at the
// selected place, and a daily morning summary at the chosen time. Uses the
// Notification API when allowed, otherwise an in-app toast. Nothing is sent
// anywhere; there's no push server, so a closed app can't be woken.
import { toast, devicePrefs } from "../core/core.js";
import { store } from "./wx.js";
import { nowcast, shareText } from "./model.js";
import { voiceLine } from "./insights.js";

export async function askNotify() {
  if (!("Notification" in window)) { toast("This browser can't show notifications; FreeWeather will use in-app messages."); return false; }
  if (Notification.permission === "granted") return true;
  const p = await Notification.requestPermission();
  if (p !== "granted") toast("Notifications weren't allowed; FreeWeather will use in-app messages instead.");
  return p === "granted";
}
// A distinct buzz for "rain soon" (phones; off with freeweather.nudgeHaptic = false
// or the suite haptics setting).
const RAIN_BUZZ = [120, 80, 120, 80, 320];
function notify(title, body, tag, hash = "#/", buzz = false) {
  if (buzz && store.get("nudgeHaptic", true)) { try { if (devicePrefs().haptics !== false && navigator.vibrate && document.visibilityState === "visible") navigator.vibrate(RAIN_BUZZ); } catch {} }
  if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
    try { const n = new Notification(title, { body, icon: "icon-192.png", badge: "icon-192.png", tag, ...(buzz && store.get("nudgeHaptic", true) ? { vibrate: RAIN_BUZZ } : {}) }); n.onclick = () => { window.focus(); location.hash = hash; n.close(); }; return; } catch {}
  }
  toast(`${title}: ${body}`, { ms: 9000, action: "Open", onAction: () => { location.hash = hash; } });
}
const localHM = (tz) => { try { return new Intl.DateTimeFormat("en-GB", { timeZone: tz || undefined, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()); } catch { return new Date().toTimeString().slice(0, 5); } };
const localDate = (tz) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };

// getState() → { place, s } for the current place (s may be null).
export function startNudges(getState) {
  const check = () => {
    const { place, s } = getState();
    if (!place || !s || !s.fc) return;
    const fc = s.fc;
    // Rain soon: the 15-minute nowcast says it starts within ~45 minutes.
    if (store.get("nudgeRain", false)) {
      const nc = nowcast(fc);
      const m = nc.match(/starting in about (\d+) min/);
      if (m && +m[1] <= 45) {
        const last = store.get("nudged", {});
        const key = place.id;
        if (!last[key] || Date.now() - last[key] > 2 * 3600e3) {
          notify(`${place.name}`, nc, "wx-rain-" + key, "#/radar", true);
          last[key] = Date.now(); store.set("nudged", last);
        }
      }
    }
    // Morning summary once a day, at or after the chosen local time (within 3 hours).
    const at = store.get("morning", null);
    if (at) {
      const now = localHM(fc.timezone), today = localDate(fc.timezone);
      const mins = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5);
      if (store.get("morningDone", "") !== today && mins(now) >= mins(at) && mins(now) - mins(at) <= 180) {
        store.set("morningDone", today);
        const line = voiceLine(fc);
        notify(`Good morning · ${place.name}`, (line ? line + " " : "") + shareText(place, fc), "wx-morning", "#/");
      }
    }
  };
  setTimeout(check, 8000);
  setInterval(check, 60e3);
}
