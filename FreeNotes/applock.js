// Whole-app lock: a passcode (and optionally this device's fingerprint / face
// / PIN via WebAuthn) before FreeNotes shows anything, plus auto-lock after
// being idle or hidden. It's a privacy screen against people using your
// unlocked device — it does NOT encrypt what's stored. For that, lock
// individual notes (AES-256) or use an encrypted export.
//
// The passcode itself is never stored: we keep an AES-GCM box of a fixed
// text encrypted with a PBKDF2 key from it, and check by decrypting. Round 7:
// a box made with the old key-derivation settings is replaced with one using
// the current settings after the next correct passcode (crypto.js).
import { h, toast, dialog } from "../core/core.js";
import { prefs } from "./store.js";
import { encrypt, decrypt, b64, unb64, randomBytes, openAndUpgrade } from "./crypto.js";
import { lockAll } from "./lock.js";
import { ico } from "./ui.js";

const KEY = "appLock";
const MAGIC = "freenotes-app-lock-v1";
const cfg = () => prefs.get(KEY, null);
let inited = false, locked = false, waiters = [], idleTimer = null, hiddenAt = 0, overlay = null;

export const appLockOn = () => !!(cfg() && cfg().box);
export const isAppLocked = () => locked;
export const canBiometric = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);

// Resolves once the app is unlocked (immediately when no lock is set).
export function whenUnlocked() { return locked ? new Promise((r) => waiters.push(r)) : Promise.resolve(); }

export function initAppLock() {
  if (!appLockOn()) return;
  lockNow(false);
  if (inited) return;
  inited = true;
  const bump = () => { if (locked) return; clearTimeout(idleTimer); const m = cfg()?.idle || 0; if (m) idleTimer = setTimeout(() => lockNow(), m * 60e3); };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) => addEventListener(ev, bump, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => {
    const c = cfg();
    if (!c || !c.box) return;
    if (document.hidden) hiddenAt = Date.now();
    else if (c.hidden != null && c.hidden >= 0 && hiddenAt && Date.now() - hiddenAt >= c.hidden * 60e3) lockNow();
  });
  bump();
}

export function lockNow(clearNotes = true) {
  if (!appLockOn() || locked) return;
  locked = true;
  if (clearNotes) lockAll();
  const shell = document.querySelector(".shell");
  if (shell) shell.inert = true;
  document.querySelector(".fab")?.setAttribute("inert", "");
  document.querySelectorAll(".backdrop, .menu").forEach((x) => x.remove());
  showOverlay();
}

function unlocked() {
  locked = false;
  overlay?.remove(); overlay = null;
  const shell = document.querySelector(".shell");
  if (shell) shell.inert = false;
  document.querySelector(".fab")?.removeAttribute("inert");
  const w = waiters; waiters = [];
  w.forEach((r) => r());
}

function showOverlay() {
  const c = cfg();
  const input = h("input.input", { type: "password", autocomplete: "current-password", placeholder: "Passcode", "aria-label": "Passcode" });
  const msg = h("p.small.muted", { role: "status" }, "FreeNotes is locked.");
  const tryPass = async (e) => {
    e && e.preventDefault();
    if (!input.value) return;
    try {
      const r = await openAndUpgrade(input.value, cfg().box);
      if (r.text === MAGIC) {
        if (r.box) prefs.set(KEY, { ...cfg(), box: r.box });
        input.value = "";
        unlocked();
        return;
      }
    } catch {}
    msg.textContent = "Wrong passcode."; input.select();
  };
  const bio = c.cred && canBiometric() ? h("button.btn.ghost", { type: "button", onclick: () => tryBio(msg) }, h("span", { html: ico("shield"), style: "display:contents" }), "Use this device's unlock") : null;
  overlay = h("div.applock", { role: "dialog", "aria-modal": "true", "aria-label": "FreeNotes is locked" },
    h("form.applock-box.stack", { onsubmit: tryPass },
      h("span.applock-ic", { html: ico("lock") }), h("h2", "FreeNotes is locked"), input, h("button.btn.primary", { type: "submit" }, "Unlock"), bio, msg,
      h("p.small.muted", "Forgot it? The app lock can't be recovered — but your notes are still on this device. Clearing this site's data in the browser removes the lock and everything else.")));
  document.body.append(overlay);
  setTimeout(() => { input.focus(); if (bio && c.bioAuto !== false && !document.hidden) tryBio(msg); }, 50);
}

async function tryBio(msg) {
  const c = cfg();
  try {
    const got = await navigator.credentials.get({ publicKey: { challenge: randomBytes(32), allowCredentials: [{ type: "public-key", id: unb64(c.cred) }], userVerification: "required", timeout: 60000 } });
    if (got && b64(got.rawId) === c.cred) unlocked();
  } catch (e) { if (msg) msg.textContent = e.name === "NotAllowedError" ? "Cancelled — use your passcode." : "Device unlock didn't work: " + e.message; }
}

/* ------------------------------------------------------------- settings */
export async function appLockSettings() {
  const c = cfg() || {};
  if (!c.box) {
    const p1 = h("input.input", { type: "password", autocomplete: "new-password", placeholder: "New passcode (4+ characters)", "aria-label": "New passcode" });
    const p2 = h("input.input", { type: "password", autocomplete: "new-password", placeholder: "Repeat it", "aria-label": "Repeat passcode" });
    const v = await dialog({ title: "Lock FreeNotes", body: h("div.stack", p1, p2,
      h("p.small.muted", "Asks for this passcode whenever FreeNotes opens. It's a privacy screen: what's stored on the device isn't encrypted by it (lock single notes or use an encrypted export for that). There's no recovery if you forget it.")),
      actions: [{ label: "Cancel", value: null }, { label: "Turn on", primary: true, value: "go" }] });
    if (v !== "go") return;
    if (p1.value.length < 4) { toast("Use at least 4 characters."); return; }
    if (p1.value !== p2.value) { toast("The passcodes don't match."); return; }
    prefs.set(KEY, { box: await encrypt(p1.value, MAGIC), idle: 0, hidden: 5, cred: null });
    toast("App lock is on. It locks when you leave FreeNotes for 5 minutes.");
    initAppLock(); unlocked();
    return;
  }
  const idle = h("select.input", { "aria-label": "Lock when idle" }, [[0, "Never"], [1, "1 minute"], [5, "5 minutes"], [15, "15 minutes"], [60, "1 hour"]].map(([v, l]) => h("option", { value: v, selected: v === (c.idle || 0) }, l)));
  const hid = h("select.input", { "aria-label": "Lock after leaving" }, [[0, "Immediately"], [1, "1 minute"], [5, "5 minutes"], [30, "30 minutes"], [-1, "Never"]].map(([v, l]) => h("option", { value: v, selected: v === (c.hidden ?? 5) }, l)));
  const bioRow = canBiometric() ? h("div.row.wrap",
    c.cred ? h("span.badge", "Device unlock is set up") : null,
    h("button.btn.ghost.sm", { type: "button", onclick: async (e) => {
      if (c.cred) { prefs.set(KEY, { ...cfg(), cred: null }); toast("Device unlock removed."); e.target.closest(".dialog")?.querySelector(".btn.ghost")?.click(); return; }
      try {
        const cred = await navigator.credentials.create({ publicKey: {
          challenge: randomBytes(32), rp: { name: "FreeNotes" }, user: { id: randomBytes(16), name: "FreeNotes app lock", displayName: "FreeNotes" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000, attestation: "none" } });
        prefs.set(KEY, { ...cfg(), cred: b64(cred.rawId) });
        toast("Device unlock set up.");
      } catch (err) { toast(err.name === "NotAllowedError" ? "Cancelled." : "This device can't do that: " + err.message); }
    } }, c.cred ? "Remove device unlock" : "Also allow fingerprint / face / device PIN")) : h("p.small.muted", "Fingerprint / face unlock needs a secure (https) page and a device that supports it.");
  const v = await dialog({ title: "App lock", body: h("div.stack",
    h("label.field", h("span", "Lock after no activity for"), idle),
    h("label.field", h("span", "Lock after switching away for"), hid),
    bioRow,
    h("p.small.muted", "Device unlock (WebAuthn) stays on this device; nothing is sent anywhere. It only opens the lock screen — your passcode still works.")),
    actions: [{ label: "Turn off app lock", value: "off", danger: true }, { label: "Lock now", value: "lock" }, { label: "Save", primary: true, value: "save" }] });
  if (v === "save") { prefs.set(KEY, { ...cfg(), idle: +idle.value, hidden: +hid.value }); toast("Saved."); }
  if (v === "lock") lockNow();
  if (v === "off") {
    const p = h("input.input", { type: "password", placeholder: "Current passcode", "aria-label": "Current passcode" });
    const ok = await dialog({ title: "Turn off app lock", body: p, actions: [{ label: "Cancel", value: null }, { label: "Turn off", danger: true, value: () => p.value }] });
    if (!ok) return;
    try { if ((await decrypt(ok, cfg().box)) !== MAGIC) throw 0; } catch { toast("Wrong passcode."); return; }
    prefs.set(KEY, null);
    toast("App lock turned off.");
  }
}
