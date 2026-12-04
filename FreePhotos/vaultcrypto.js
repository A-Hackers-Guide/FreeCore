// Encryption for the Hidden album (WebCrypto only; runs in browsers and node).
//
// A vault has an RSA-OAEP key pair. The public key is stored as is, so photos can
// be encrypted the moment they're hidden, without asking for the passphrase. The
// private key is encrypted with AES-GCM under a key derived from the passphrase
// (PBKDF2-SHA-256, random 16-byte salt). Each photo gets its own random
// AES-256-GCM key, wrapped with the public key; blobs are stored as IV ‖ ciphertext.
// Forgetting the passphrase means the photos can't be decrypted - by design.
//
// Round 8 (security audit): new vaults use 600 000 PBKDF2 iterations. The count
// is stored in the vault record (`iter`); records without one are the original
// 310 000-iteration vaults. Records are checked before use (iteration count in
// a sane range, salt and key box long enough), so a restored or tampered record
// can't make the app run 1 iteration or hang on billions. Old vaults open as
// before and are re-encrypted to the current count on unlock (openAndUpgrade):
// same key pair, so every photo encrypted earlier still opens. Photos themselves
// use random keys (no passphrase involved), so they never need re-encrypting.

const subtle = () => globalThis.crypto.subtle;
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const b64 = (u8) => { let s = ""; const a = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = new TextEncoder();
export const ITER = 600000;
export const LEGACY_ITER = 310000;
export const MIN_ITER = 100000;
export const MAX_ITER = 5000000;
const SALT_MIN = 16;

const iterOK = (n) => Number.isInteger(n) && n >= MIN_ITER && n <= MAX_ITER;
// Iteration count and salt of a stored vault record; throws when they're unsafe or broken.
export function checkRecord(record) {
  if (!record || typeof record !== "object") throw new Error("Unsupported vault settings");
  const iter = record.iter == null ? LEGACY_ITER : record.iter;
  if (!iterOK(iter)) throw new Error("Unsupported vault settings");
  let salt, priv;
  try { salt = unb64(String(record.salt)); priv = unb64(String(record.priv)); } catch { throw new Error("Unsupported vault settings"); }
  if (salt.length < SALT_MIN || priv.length < 12 + 16 + 64) throw new Error("Unsupported vault settings");
  return { iter, salt, priv };
}
export const needsUpgrade = (record) => { try { return checkRecord(record).iter < ITER; } catch { return false; } };

export async function passKey(pass, salt, iter = ITER) {
  if (!iterOK(iter)) throw new Error("Unsupported vault settings");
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
  if (u.length < 12 + 16) throw new Error("Encrypted data is too short");
  return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, key, u.subarray(12)));
}

// The private key (PKCS#8) sealed under a new salt at the current iteration count.
async function sealPriv(record, pass, pkcs8, iter) {
  const salt = rand(16), nk = await passKey(pass, salt, iter);
  const box = await aesEncrypt(nk, pkcs8);
  // read it back before anyone stores it
  const back = await aesDecrypt(nk, box);
  if (back.length !== pkcs8.length || back.some((v, i) => v !== pkcs8[i])) throw new Error("Encryption check failed");
  back.fill(0);
  return { ...record, salt: b64(salt), iter, priv: b64(box) };
}

// New vault → { record (to store), priv, pub } where record = { v, salt, iter, pub, priv } (all base64).
export async function createVault(pass, iter = ITER) {
  if (!iterOK(iter)) throw new Error("Unsupported vault settings");
  const pair = await subtle().generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["wrapKey", "unwrapKey"]);
  const pkcs8 = new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey));
  const spki = new Uint8Array(await subtle().exportKey("spki", pair.publicKey));
  try {
    const record = await sealPriv({ v: 1, kdf: "PBKDF2-SHA256", pub: b64(spki) }, pass, pkcs8, iter);
    return { record, pub: await importPub(record), priv: await importPriv(pkcs8) };
  } finally { pkcs8.fill(0); }
}
const importPriv = (pkcs8) => subtle().importKey("pkcs8", pkcs8, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["unwrapKey"]);
export const importPub = (record) => subtle().importKey("spki", unb64(record.pub), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["wrapKey"]);

// Passphrase → PKCS#8 bytes of the private key, or null (wrong passphrase / unusable record).
async function openPkcs8(record, pass) {
  let c;
  try { c = checkRecord(record); } catch { return null; }
  try { return await aesDecrypt(await passKey(pass, c.salt, c.iter), c.priv); } catch { return null; }
}
// Passphrase → private key, or null if it's wrong.
export async function openVault(record, pass) {
  const pkcs8 = await openPkcs8(record, pass);
  if (!pkcs8) return null;
  try { return await importPriv(pkcs8); } catch { return null; } finally { pkcs8.fill(0); }
}
// Unlock and, for an older record, re-encrypt the private key at the current
// iteration count. → { priv, upgraded: newRecord | null } or null (wrong passphrase).
// The caller stores `upgraded` (same key pair: nothing else changes).
export async function openAndUpgrade(record, pass) {
  const pkcs8 = await openPkcs8(record, pass);
  if (!pkcs8) return null;
  try {
    const priv = await importPriv(pkcs8);
    let upgraded = null;
    if (needsUpgrade(record)) { try { upgraded = await sealPriv(record, pass, pkcs8, ITER); } catch { upgraded = null; } }
    return { priv, upgraded };
  } catch { return null; } finally { pkcs8.fill(0); }
}
// Same key pair, new passphrase (photos don't need re-encrypting).
export async function changePassphrase(record, oldPass, newPass, iter = ITER) {
  if (!iterOK(iter)) throw new Error("Unsupported vault settings");
  const pkcs8 = await openPkcs8(record, oldPass);
  if (!pkcs8) return null;
  try { return await sealPriv(record, newPass, pkcs8, iter); } finally { pkcs8.fill(0); }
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

// Wait before the next unlock attempt after `failures` wrong passphrases in a row:
// free for the first few typos, then 1 s, 2 s, 4 s … up to a minute.
export function unlockDelay(failures) {
  const f = Math.max(0, Math.floor(+failures || 0));
  return f < 5 ? 0 : Math.min(60000, 1000 * 2 ** Math.min(16, f - 5));
}

// Auto-lock bookkeeping (pure; vault.js feeds it events and a timer).
//   start()/stop()    unlocked / locked
//   touch()           activity that keeps it open (opening a photo)
//   hidden()/visible() page visibility; hidden for `hiddenMs` locks (checked by tick() and on return,
//                      because timers may be frozen while hidden)
//   pagehide()        locks at once
//   tick()            called every few seconds: locks after `idleMs` without touch()
export function makeAutoLock({ idleMs = 5 * 60000, hiddenMs = 30000, now = Date.now, onLock = () => {} } = {}) {
  let active = false, until = 0, hiddenAt = 0;
  const fire = (why) => { if (!active) return; active = false; until = 0; hiddenAt = 0; onLock(why); };
  return {
    get active() { return active; },
    get until() { return until; },
    start() { active = true; until = now() + idleMs; hiddenAt = 0; },
    stop() { active = false; until = 0; hiddenAt = 0; },
    touch() { if (active) until = now() + idleMs; },
    expired() { return !active || now() >= until; },
    hidden() { if (active && !hiddenAt) hiddenAt = now(); },
    visible() { if (active && hiddenAt && now() - hiddenAt >= hiddenMs) return fire("hidden"); hiddenAt = 0; if (active && now() >= until) fire("idle"); },
    pagehide() { fire("pagehide"); },
    tick() {
      if (!active) return;
      if (hiddenAt && now() - hiddenAt >= hiddenMs) fire("hidden");
      else if (now() >= until) fire("idle");
    },
  };
}
