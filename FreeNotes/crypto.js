// Per-note locking with the Web Crypto API: AES-GCM 256 with a key derived
// from the passcode by PBKDF2-SHA-256 (310,000 iterations, random 16-byte salt,
// fresh 12-byte IV on every save). Nothing about the passcode is stored, so a
// forgotten passcode cannot be recovered by anyone. Pure (works in Node too).
const subtle = () => globalThis.crypto.subtle;
const te = new TextEncoder(), td = new TextDecoder();
export const ITERATIONS = 310000;

export const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(passcode, salt, iterations = ITERATIONS) {
  const base = await subtle().importKey("raw", te.encode(passcode.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// A session "unlock": the derived key + its salt, so edits re-encrypt without asking again.
export async function unlockKey(passcode, box) {
  const salt = box ? unb64(box.salt) : randomBytes(16);
  const iter = box ? box.iter : ITERATIONS;
  return { key: await deriveKey(passcode, salt, iter), salt: b64(salt), iter };
}
export async function encryptWith(k, text) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: "AES-GCM", iv }, k.key, te.encode(String(text)));
  return { v: 1, alg: "AES-GCM-256", kdf: "PBKDF2-SHA256", iter: k.iter, salt: k.salt, iv: b64(iv), ct: b64(ct) };
}
export async function decryptWith(k, box) {
  const pt = await subtle().decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, k.key, unb64(box.ct));
  return td.decode(pt);
}
export async function encrypt(passcode, text) { return encryptWith(await unlockKey(passcode, null), text); }
// Throws (DOMException "OperationError") on a wrong passcode.
export async function decrypt(passcode, box) { return decryptWith(await unlockKey(passcode, box), box); }
