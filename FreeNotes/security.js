// Security check-up (round 7): one place that says how the notes on this
// device are protected, with the actions that change it. Everything is read
// from this device; nothing is sent anywhere.
import { h, dialog } from "../core/core.js";
import { state, prefs, unlocked } from "./store.js";
import { ITERATIONS } from "./crypto.js";
import { securityReport } from "./securecore.js";
import { runCodeAllowed, remoteImageMode } from "./trust.js";
import { lockAll, relockMinutes } from "./lock.js";
import { appLockOn, appLockSettings, lockNow } from "./applock.js";
import { ico } from "./ui.js";

const ICON = { ok: "check", warn: "info", info: "info" };

export async function securityCheckup() {
  const rows = securityReport({
    notes: [...state.notes.values()], iterations: ITERATIONS, appLock: appLockOn(), relockMins: relockMinutes(),
    runCode: runCodeAllowed(), remoteImages: remoteImageMode(), stun: !!prefs.get("syncStun", false), lastEncExport: +prefs.get("lastEncExport", 0) || 0,
  });
  const open = unlocked.size;
  const v = await dialog({ title: "Security check-up", wide: true, body: h("div.stack.sec-check",
    h("ul.sec-list", rows.map((r) => h("li.sec-row", { class: "sec-" + r.level }, h("span.sec-ic", { html: ico(ICON[r.level]), "aria-hidden": "true" }), h("span", r.text)))),
    open ? h("p.small", `${open} locked note${open === 1 ? " is" : "s are"} unlocked right now.`) : null,
    h("p.small.muted", "Locked notes are encrypted; their titles, folders and attachments are not. The app lock is a privacy screen, not encryption. Change how long unlocked notes stay open in Settings → FreeNotes.")),
    actions: [{ label: "Close", value: null }, { label: appLockOn() ? "App lock settings" : "Turn on app lock", value: "app" }, { label: "Encrypted export", value: "enc" },
      { label: appLockOn() ? "Lock everything now" : "Lock all notes now", value: "lock", primary: true }] });
  if (v === "app") appLockSettings();
  else if (v === "enc") (await import("./sync.js")).encryptedExport();
  else if (v === "lock") lockEverything();
}
// Lock every unlocked note (here and in other tabs) and, when it's on, the app.
export async function lockEverything() {
  const n = await lockAll();
  if (appLockOn()) lockNow();
  return n;
}
