// Settings that a restored backup must not be able to switch on, and the
// "written on this device" mark (security round 2).
//
// The suite's "Backup & move" file holds every localStorage key matching
// /^freenotes\b/ ("freenotes.runCode", "freenotes.mode"…) and puts them back on
// restore. "_" is a word character, so "freenotes_device.*" keys are left out
// of backups, while "Clear this app's data" still removes them (it takes every
// key that starts with "freenotes" followed by a non-alphanumeric character).
// tests/security2.test.mjs checks both rules against core's own code.
//
//   freenotes_device.key           random key behind the per-note mark (never exported)
//   freenotes_device.runCode       "allow running code" (asked in the app, never restored)
//   freenotes_device.remoteImages  "mine" | "always" | "never"
//
// No DOM: only localStorage, so Node tests can run it with a fake storage.
import { markOf, hasMark, remoteImagesAllowed } from "./notesafe.js";

export const DEVICE_PREFIX = "freenotes_device.";
const LEGACY_RUN_CODE = "freenotes.runCode";
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const get = (k, def) => { try { const v = ls()?.getItem(DEVICE_PREFIX + k); return v == null ? def : JSON.parse(v); } catch { return def; } };
const set = (k, v) => { try { ls()?.setItem(DEVICE_PREFIX + k, JSON.stringify(v)); } catch {} };

/* ----------------------------------------------------- the device key */
let key = null;
export function deviceKey({ create = true } = {}) {
  if (key) return key;
  const have = get("key", null);
  if (typeof have === "string" && /^[0-9a-f]{32}$/.test(have)) return (key = have);
  if (!create) return null;
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  key = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  set("key", key);
  return key;
}
export const hadDeviceKey = () => deviceKey({ create: false }) != null;
// The mark for a record with this id (notes, canvases) made on this device.
export const markFor = (id) => markOf(deviceKey(), String(id));
export const isMine = (rec) => hasMark(deviceKey(), rec);
// For tests: forget the cached key.
export const _resetKey = () => { key = null; };

/* ------------------------------------------------ running code (opt-in) */
// The old setting lived in "freenotes.runCode", which a restored backup could
// switch on; it is ignored (and removed) now, so the app asks again.
export function runCodeAllowed() { return get("runCode", false) === true; }
export function setRunCodeAllowed(v) { set("runCode", !!v); }
export function dropLegacyRunCode() { try { const s = ls(); if (s && s.getItem(LEGACY_RUN_CODE) != null) { s.removeItem(LEGACY_RUN_CODE); return true; } } catch {} return false; }

/* ------------------------------------------- remote images in notes */
export const IMAGE_MODES = ["mine", "always", "never"];
export const remoteImageMode = () => { const m = get("remoteImages", "mine"); return IMAGE_MODES.includes(m) ? m : "mine"; };
export const setRemoteImageMode = (m) => set("remoteImages", IMAGE_MODES.includes(m) ? m : "mine");
// May images from other sites load in this note (or canvas)? null = no record.
export const remoteImagesFor = (rec) => remoteImagesAllowed(remoteImageMode(), deviceKey(), rec);
