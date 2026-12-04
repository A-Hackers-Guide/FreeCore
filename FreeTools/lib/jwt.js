// JSON Web Tokens signed with HMAC (HS256 / HS384 / HS512), on the device
// with WebCrypto. The secret never leaves this function.

const enc = new TextEncoder(), dec = new TextDecoder();
export function b64url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(s) {
  s = String(s).replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error("Not valid Base64URL");
  while (s.length % 4) s += "=";
  let bin;
  try { bin = atob(s); } catch { throw new Error("Not valid Base64URL"); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const ALGS = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" };
export function secretBytes(secret, { base64 = false } = {}) { return base64 ? b64urlDecode(secret) : enc.encode(secret); }
async function hmac(alg, key, data) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) throw new Error("This page can't use WebCrypto (it needs https or localhost).");
  const k = await subtle.importKey("raw", key, { name: "HMAC", hash: ALGS[alg] }, false, ["sign"]);
  return new Uint8Array(await subtle.sign("HMAC", k, enc.encode(data)));
}
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export async function signJWT(header, payload, key, alg = (header && header.alg) || "HS256") {
  if (!isObj(header)) throw new Error("The header must be a JSON object, like {\"typ\": \"JWT\"}.");
  if (!isObj(payload)) throw new Error("The payload must be a JSON object, like {\"sub\": \"123\"}.");
  if (!ALGS[alg]) throw new Error(`Only HS256, HS384 and HS512 can be signed here (not ${alg}).`);
  const h = { ...header, alg };
  const input = b64url(enc.encode(JSON.stringify(h))) + "." + b64url(enc.encode(JSON.stringify(payload)));
  return input + "." + b64url(await hmac(alg, key, input));
}
export function decodeParts(token) {
  const parts = String(token).trim().split(".");
  if (parts.length !== 3) throw new Error("A JWT has three parts separated by dots.");
  let header, payload;
  try { header = JSON.parse(dec.decode(b64urlDecode(parts[0]))); } catch { throw new Error("The header isn't valid Base64URL JSON."); }
  try { payload = JSON.parse(dec.decode(b64urlDecode(parts[1]))); } catch { throw new Error("The payload isn't valid Base64URL JSON."); }
  if (!isObj(header)) throw new Error("The header must be a JSON object.");
  if (!isObj(payload)) throw new Error("The payload must be a JSON object.");
  return { header, payload, parts };
}
// Constant-time compare of two strings.
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function verifyJWT(token, key, now = Date.now()) {
  const { header, payload, parts } = decodeParts(token);
  if (!ALGS[header.alg]) return { valid: false, header, payload, reason: `Algorithm ${header.alg} can't be checked here (HS256/384/512 only).` };
  const sig = b64url(await hmac(header.alg, key, parts[0] + "." + parts[1]));
  const valid = same(sig, parts[2]);
  const t = now / 1000;
  return { valid, header, payload, expired: typeof payload.exp === "number" ? payload.exp < t : null, notYet: typeof payload.nbf === "number" ? payload.nbf > t : false, reason: valid ? "" : "The signature doesn't match this secret." };
}
