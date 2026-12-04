// Small guards for untrusted files and imports (pure; runs in the app and in node tests).
//
//  safeObjectURL(blob)   URL to show a file in <img>/<video> without ever giving it a
//                        same-origin document: blob: URLs inherit the app's origin, so
//                        an SVG (or HTML hiding behind an empty / odd type) opened in a
//                        new tab could run script with access to the library and vault.
//                        Photos and videos keep their type; SVG becomes a data: URL
//                        (opaque origin, and <img> never runs its scripts); anything
//                        else is served as application/octet-stream (downloads, never
//                        renders as a page). <img> and <video> sniff the bytes, so
//                        pictures still show.
//  parseJSONSafe(text, maxBytes)  JSON.parse with a size cap that drops "__proto__",
//                        "constructor" and "prototype" keys.

import { actionsFor } from "../core/intents.js";
const INLINE = /^(image\/(jpeg|pjpeg|jpg|png|apng|gif|webp|avif|bmp|x-ms-bmp|heic|heif|heic-sequence|heif-sequence|tiff|x-icon|vnd\.microsoft\.icon|jxl)|video\/[a-z0-9][a-z0-9.+-]*|audio\/[a-z0-9][a-z0-9.+-]*)$/;
const bare = (t) => String(t || "").toLowerCase().split(";")[0].trim();
export const isSvgType = (t) => bare(t) === "image/svg+xml";
// True when a blob of this type may sit behind a same-origin blob: URL.
export const inlineSafe = (t) => INLINE.test(bare(t));
// The same bytes with a type that can't become a script-running document.
export function inertBlob(blob) {
  if (inlineSafe(blob.type)) return blob;
  if (isSvgType(blob.type)) return blob.slice(0, blob.size, "image/svg+xml"); // only ever used as data: (below)
  return blob.slice(0, blob.size, "application/octet-stream");
}
const MAX_SVG_DATA_URL = 24 * 1048576;
function b64(buf) {
  const a = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
}
export async function safeObjectURL(blob) {
  if (isSvgType(blob.type)) {
    if (blob.size <= MAX_SVG_DATA_URL) return "data:image/svg+xml;base64," + b64(await blob.arrayBuffer());
    return URL.createObjectURL(blob.slice(0, blob.size, "application/octet-stream"));
  }
  return URL.createObjectURL(inertBlob(blob));
}
export const revokeSafeURL = (u) => { if (typeof u === "string" && u.startsWith("blob:")) URL.revokeObjectURL(u); };

const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export function parseJSONSafe(text, maxBytes = 1048576) {
  if (typeof text !== "string") return text;
  if (text.length > maxBytes) throw new Error("This file is too big.");
  return JSON.parse(text, (k, v) => (BAD_KEYS.has(k) ? undefined : v));
}

// "Send in FreeMessenger": only ordinary library photos. Vault (encrypted) and
// hidden photos are never offered or sent, even as a saved copy.
export const messengerAllowed = (it) => !!it && typeof it === "object" && !it.enc && !it.hidden;

// "Show on FreeMaps" (core/intents.js): the photo's coordinates only, in the
// address's #fragment, never the photo, its name or anything else. Not offered
// for vault (encrypted) or hidden photos, or without a usable location.
export function mapActionFor(it) {
  if (!it || typeof it !== "object" || it.enc || it.hidden || !it.gps || typeof it.gps !== "object") return null;
  const card = { v: 1, app: "photos", kind: "photo", title: "Photo location", route: "#/", data: { lat: Number(it.gps.lat), lon: Number(it.gps.lon) } };
  return actionsFor(card).find((a) => a.id === "maps:show") || null;
}
