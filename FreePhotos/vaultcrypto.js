// Encryption for the Hidden album (WebCrypto only; runs in browsers and node).
//
// A vault has an RSA-OAEP key pair. The public key is stored as is, so photos can
// be encrypted the moment they're hidden, without asking for the passphrase. The
// private key is encrypted with AES-GCM under a key derived from the passphrase
// (PBKDF2-SHA-256, 310 000 rounds, random salt). Each photo gets its own random
// AES-256-GCM key, wrapped with the public key; blobs are stored as IV ‖ ciphertext.
// Forgetting the passphrase means the photos can't be decrypted - by design.

const subtle = () => globalThis.crypto.subtle;
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const b64 = (u8) => { let s = ""; const a = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = new TextEncoder();
export const ITER = 310000;

export async function passKey(pass, salt, iter = ITER) {
  const base = await subtle().importKey("raw", enc.encode(String(pass)), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function aesEncrypt(key, bytes) {
  const iv = rand(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}
export async function aesDecrypt(key, data) {
  const u = data instanceof Uint8Array ? data : new Uint8Array(data);
  return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, key, u.subarray(12)));
}

// New vault → { record (to store), priv, pub } where record = { v, salt, iter, pub, priv } (all base64).
export async function createVault(pass, iter = ITER) {
  const pair = await subtle().generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["wrapKey", "unwrapKey"]);
  const salt = rand(16);
  const pk = await passKey(pass, salt, iter);
  const pkcs8 = new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey));
  const spki = new Uint8Array(await subtle().exportKey("spki", pair.publicKey));
  const record = { v: 1, salt: b64(salt), iter, pub: b64(spki), priv: b64(await aesEncrypt(pk, pkcs8)) };
  return { record, pub: pair.publicKey, priv: await importPriv(pkcs8) };
}
const importPriv = (pkcs8) => subtle().importKey("pkcs8", pkcs8, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["unwrapKey"]);
export const importPub = (record) => subtle().importKey("spki", unb64(record.pub), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["wrapKey"]);
// Passphrase → private key, or null if it's wrong.
export async function openVault(record, pass) {
  try {
    const pk = await passKey(pass, unb64(record.salt), record.iter || ITER);
    return await importPriv(await aesDecrypt(pk, unb64(record.priv)));
  } catch { return null; }
}
// Same key pair, new passphrase (photos don't need re-encrypting).
export async function changePassphrase(record, oldPass, newPass, iter = ITER) {
  const pk = await passKey(oldPass, unb64(record.salt), record.iter || ITER);
  let pkcs8;
  try { pkcs8 = await aesDecrypt(pk, unb64(record.priv)); } catch { return null; }
  const salt = rand(16), nk = await passKey(newPass, salt, iter);
  return { ...record, salt: b64(salt), iter, priv: b64(await aesEncrypt(nk, pkcs8)) };
}
// A fresh per-item key and its wrapped form (base64) for storing next to the item.
export async function newItemKey(pub) {
  const key = await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const wrapped = new Uint8Array(await subtle().wrapKey("raw", key, pub, { name: "RSA-OAEP" }));
  return { key, wrapped: b64(wrapped) };
}
export async function unwrapItemKey(priv, wrapped) {
  return subtle().unwrapKey("raw", unb64(wrapped), priv, { name: "RSA-OAEP" }, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// Passphrase strength hint (not a gate beyond the minimum length).
export function passphraseOK(p) { return typeof p === "string" && p.length >= 8 && !/^(.)\1+$/.test(p); }
