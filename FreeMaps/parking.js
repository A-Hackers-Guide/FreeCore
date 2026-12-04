// "Where I parked", upgraded: a photo of the spot (level / pillar number), a
// note, and a parking-meter timer that reminds you before it runs out.
// The photo stays on this device (IndexedDB), never uploaded.
import { h, clear, toast, fmt, haptic, pickFiles } from "../core/core.js";
import * as data from "./data.js";
import { app, ico, ibtn } from "./ui.js";
import { Voice } from "./nav.js";
import { photoBlob } from "./safe.js";

const PHOTO = "parkingPhoto";
let timerT = 0, photoUrl = null;
const pickPhoto = () => pickFiles({ accept: "image/*", multiple: false, capture: "environment" }).then((f) => f[0] || null);
const car = () => app.store.get("parking", null);
const patchCar = (o) => { const c = car(); if (c) app.store.set("parking", { ...c, ...o }); };

export async function clearParkingExtras() {
  clearTimeout(timerT);
  try { await data.delState(PHOTO); } catch {}
  if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
}

// Shrinks a camera photo to ~1280 px JPEG so it doesn't eat storage.
export async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), "image/jpeg", 0.82));
  } catch { return file; }
}

function scheduleReminder() {
  clearTimeout(timerT);
  const c = car();
  if (!c || !c.meterUntil) return;
  const warnAt = c.meterUntil - 10 * 60e3;
  const fire = (final) => {
    const msg = final ? "Your parking time is up." : "Your parking time runs out in 10 minutes.";
    haptic("warn");
    toast(msg, { action: "Walk to car", onAction: () => app.walkToCar && app.walkToCar(), ms: 12000 });
    if (Voice.enabled) Voice.speak(msg, 2, true);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("FreeMaps", { body: msg, icon: "icon-192.png", tag: "parking" }); } catch {} // fixed text only
  };
  const now = Date.now();
  if (now < warnAt) timerT = setTimeout(() => { fire(false); scheduleReminder(); }, Math.min(warnAt - now, 2 ** 31 - 1));
  else if (now < c.meterUntil) timerT = setTimeout(() => fire(true), c.meterUntil - now);
}
export function initParking() { scheduleReminder(); }

// Section on the parked-car place sheet.
export function parkingBox() {
  const box = h("div.fm-parkbox");
  let tick = 0;
  const render = async () => {
    clearInterval(tick);
    const c = car();
    if (!c) { clear(box); return; }
    // Only a real picture Blob is shown (a restored or odd value used to throw here),
    // and its blob: URL never carries a type a browser would run as a page.
    const blob = photoBlob(await data.getState(PHOTO).catch(() => null));
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = blob ? URL.createObjectURL(blob) : null;
    const note = h("input.input", { type: "text", value: c.note || "", placeholder: "Level, row or bay (e.g. P2, blue zone, pillar 14)", "aria-label": "Parking note",
      onchange: (e) => { patchCar({ note: e.target.value.trim() }); toast("Note saved"); } });
    const left = h("b");
    const upd = () => {
      const cc = car();
      if (!cc || !cc.meterUntil) return;
      const ms = cc.meterUntil - Date.now();
      left.textContent = ms > 0 ? `${fmt.duration(ms / 1000)} left · until ${fmt.clock(new Date(cc.meterUntil))}` : "Time's up";
      left.className = ms <= 0 ? "danger-text" : ms < 15 * 60e3 ? "warn-text" : "";
    };
    const setMeter = async (min) => {
      patchCar({ meterUntil: min ? Date.now() + min * 60e3 : null });
      if (min && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch {} }
      scheduleReminder(); render();
      if (min) toast(`Reminder 10 minutes before ${fmt.clock(new Date(Date.now() + min * 60e3))}`);
    };
    const custom = h("input.input.sm", { type: "time", "aria-label": "Parking paid until", onchange: (e) => {
      const [hh, mm] = e.target.value.split(":").map(Number); if (!isFinite(hh)) return;
      const t = new Date(); t.setHours(hh, mm, 0, 0); if (t < Date.now()) t.setDate(t.getDate() + 1);
      setMeter(Math.round((t - Date.now()) / 60e3));
    } });
    clear(box).append(
      h("div.fm-sec", "Parking spot"),
      photoUrl ? h("div.fm-parkphoto", h("img", { src: photoUrl, alt: "Photo of where you parked" }),
        ibtn("delete", "Remove photo", async () => { await data.delState(PHOTO); render(); }, "sm")) : null,
      h("div.row.wrap.fm-gap",
        h("button.btn.sm", { type: "button", onclick: async () => {
          const f = await pickPhoto();
          if (!f) return;
          if (!/^image\//.test(f.type) || f.size > 50 * 1024 * 1024) { toast("That isn't a photo"); return; }
          await data.setState(PHOTO, await shrink(f)); patchCar({ photo: true }); toast("Photo saved on this device"); render();
        } }, ico("camera"), photoUrl ? "Retake photo" : "Add a photo")),
      note,
      h("div.fm-sec", "Parking meter"),
      c.meterUntil ? h("div.row.fm-meter", ico("timer"), h("span.grow", left), h("button.btn.ghost.sm", { type: "button", onclick: () => setMeter(0) }, "Stop")) : null,
      h("div.chips.wrap", [15, 30, 60, 120, 180].map((m) => h("button.chip", { type: "button", onclick: () => setMeter(m) }, m < 60 ? m + " min" : m / 60 + " h")), h("label.fm-timechip", h("span.small", "until"), custom)));
    upd();
    if (c.meterUntil) tick = setInterval(() => { if (!box.isConnected) { clearInterval(tick); return; } upd(); }, 15000);
  };
  render();
  return box;
}
