// Per-note locking with the Web Crypto API: AES-GCM 256 with a key derived
// from the passcode by PBKDF2-SHA-256 (random 16-byte salt, fresh 12-byte IV
// on every save). Nothing about the passcode is stored, so a forgotten
// passcode cannot be recovered by anyone. Pure (works in Node too).
//
// Round 7 (security audit): new data uses 600,000 PBKDF2 iterations (the
// current recommendation for PBKDF2-HMAC-SHA-256); data made before used
// 310,000. Every box records its own count, so older notes, app-lock checks
// and encrypted exports still open, and lock.js / applock.js re-encrypt them
// with the new count the next time the right passcode is typed. Boxes read
// from files or other devices are checked first (iteration count, salt and IV
// sizes), so a damaged or hostile file can't make the browser spin on
// billions of iterations or use a short salt.
const subtle = () => globalThis.crypto.subtle;
const te = new TextEncoder(), td = new TextDecoder();
export const ITERATIONS = 600000;
export const LEGACY_ITERATIONS = 310000;
export const MIN_ITERATIONS = 100000;
export const MAX_ITERATIONS = 5000000;

export const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// Throws on a box we won't try to open (before any key derivation).
export function checkBox(box) {
  if (!box || typeof box !== "object" || typeof box.ct !== "string" || typeof box.iv !== "string" || typeof box.salt !== "string") throw new Error("Damaged encrypted data");
  const iter = box.iter == null ? LEGACY_ITERATIONS : box.iter;
  if (!Number.isInteger(iter) || iter < MIN_ITERATIONS || iter > MAX_ITERATIONS) throw new Error("Unsupported encryption settings");
  let salt, iv;
  try { salt = unb64(box.salt); iv = unb64(box.iv); } catch { throw new Error("Damaged encrypted data"); }
  if (salt.length < 16 || iv.length !== 12) throw new Error("Unsupported encryption settings");
  return { iter, salt, iv };
}
// True when the box was made with weaker settings than new data gets.
export const needsUpgrade = (box) => !!box && (box.iter == null ? LEGACY_ITERATIONS : box.iter) < ITERATIONS;

export async function deriveKey(passcode, salt, iterations = ITERATIONS) {
  const base = await subtle().importKey("raw", te.encode(String(passcode).normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// A session "unlock": the derived (non-extractable) key + its salt, so edits
// re-encrypt without asking again. box = null → a new random salt.
export async function unlockKey(passcode, box) {
  if (box) { const { iter, salt } = checkBox(box); return { key: await deriveKey(passcode, salt, iter), salt: box.salt, iter }; }
  const salt = randomBytes(16);
  return { key: await deriveKey(passcode, salt, ITERATIONS), salt: b64(salt), iter: ITERATIONS };
}
export async function encryptWith(k, text) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: "AES-GCM", iv }, k.key, te.encode(String(text)));
  return { v: 1, alg: "AES-GCM-256", kdf: "PBKDF2-SHA256", iter: k.iter, salt: k.salt, iv: b64(iv), ct: b64(ct) };
}
export async function decryptWith(k, box) {
  const { iv } = checkBox(box);
  const pt = await subtle().decrypt({ name: "AES-GCM", iv }, k.key, unb64(box.ct));
  return td.decode(pt);
}
export async function encrypt(passcode, text) { return encryptWith(await unlockKey(passcode, null), text); }
// Throws (DOMException "OperationError") on a wrong passcode.
export async function decrypt(passcode, box) { return decryptWith(await unlockKey(passcode, box), box); }
// Decrypt and, when the box uses old settings, re-encrypt the same text with
// the current ones (fresh salt + IV). → { text, key, box: newBox | null }
export async function openAndUpgrade(passcode, box) {
  const k = await unlockKey(passcode, box);
  const text = await decryptWith(k, box);
  if (!needsUpgrade(box)) return { text, key: k, box: null };
  const k2 = await unlockKey(passcode, null);
  return { text, key: k2, box: await encryptWith(k2, text) };
}
