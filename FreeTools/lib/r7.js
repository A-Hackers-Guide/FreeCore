// FreeTools round 7 (pure, unit-tested in tests/r7-new.test.mjs): password encryption for text and
// files (Web Crypto: PBKDF2-SHA-256 + AES-256-GCM), paper / envelope / photo sizes, and a net worth
// tally with dated snapshots. No DOM and no network here.
import { parseNum } from "./numparse.js";

/* ============================================================ encryption */
// Format (all big-endian): "FTE1" magic, 1-byte version, uint32 PBKDF2 iterations, 16-byte salt,
// 12-byte IV, then AES-GCM ciphertext + 16-byte tag. The plaintext starts with a uint16 name length and
// the UTF-8 file name (empty for text), so a decrypted file gets its own name back.
// Version 2 (written now) also authenticates the 37-byte header as AES-GCM additional data, and turns the
// password into Unicode NFC first, so "é" typed as one character or as e + accent gives the same key.
// Version 1 files (no additional data, password as typed) still decrypt.
const MAGIC = [70, 84, 69, 49]; // "FTE1"
export const DEFAULT_ITER = 600000, VERSION = 2;
// Iterations a file may ask for: fewer than MIN_ITER is refused (the file is damaged or not ours) and so is
// more than MAX_ITER, so a crafted file can't keep the page busy deriving a key for minutes.
export const MIN_ITER = 1000, MAX_ITER = 2000000;
const HEADER = 37;
const subtle = () => { const s = globalThis.crypto && globalThis.crypto.subtle; if (!s) throw new Error("This browser can't encrypt (it needs a secure https page)."); return s; };
async function keyFrom(password, salt, iterations, version = VERSION) {
  const pw = version >= 2 ? String(password).normalize("NFC") : String(password);
  const base = await subtle().importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptBytes(data, password, { name = "", iterations = DEFAULT_ITER, salt, iv } = {}) {
  if (!String(password || "")) throw new Error("Type a password first.");
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const nm = new TextEncoder().encode(String(name || "").slice(0, 255));
  const plain = new Uint8Array(2 + nm.length + bytes.length);
  plain[0] = nm.length >> 8; plain[1] = nm.length & 255; plain.set(nm, 2); plain.set(bytes, 2 + nm.length);
  salt = salt || crypto.getRandomValues(new Uint8Array(16)); iv = iv || crypto.getRandomValues(new Uint8Array(12));
  if (!(Number.isInteger(iterations) && iterations >= MIN_ITER && iterations <= MAX_ITER)) throw new Error(`Iterations must be a whole number from ${MIN_ITER} to ${MAX_ITER}.`);
  const head = new Uint8Array(HEADER);
  head.set(MAGIC, 0); head[4] = VERSION; new DataView(head.buffer).setUint32(5, iterations); head.set(salt, 9); head.set(iv, 25);
  const key = await keyFrom(password, salt, iterations, VERSION);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: head }, key, plain));
  const out = new Uint8Array(HEADER + ct.length);
  out.set(head, 0); out.set(ct, HEADER);
  return out;
}
export const isEncrypted = (b) => !!b && b.length >= HEADER + 16 && MAGIC.every((m, i) => b[i] === m) && (b[4] === 1 || b[4] === 2);
export async function decryptBytes(data, password) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!isEncrypted(b)) throw new Error("This isn't something this tool encrypted (or it's incomplete).");
  const version = b[4];
  const iterations = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(5);
  if (iterations < MIN_ITER || iterations > MAX_ITER) throw new Error("The encrypted data is damaged.");
  const key = await keyFrom(password, b.slice(9, 25), iterations, version);
  const params = { name: "AES-GCM", iv: b.slice(25, HEADER) };
  if (version >= 2) params.additionalData = b.slice(0, HEADER);
  let plain;
  // One message for every failure, whatever the cause: a wrong password and a changed byte look the same.
  try { plain = new Uint8Array(await subtle().decrypt(params, key, b.slice(HEADER))); }
  catch { throw new Error("Wrong password, or the data was changed or damaged."); }
  if (plain.length < 2) throw new Error("The encrypted data is damaged.");
  const n = (plain[0] << 8) | plain[1];
  return { name: new TextDecoder().decode(plain.slice(2, 2 + n)), data: plain.slice(2 + n) };
}
// Text: the same bytes as base64 with line breaks every 76 characters, so it survives email and chat.
const toB64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => { const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
export async function encryptText(text, password, opts) {
  const b64 = toB64(await encryptBytes(new TextEncoder().encode(String(text ?? "")), password, opts));
  return b64.replace(/.{1,76}/g, "$&\n").trim();
}
export async function decryptText(armored, password) {
  const clean = String(armored ?? "").replace(/-----[^-]*-----/g, "").replace(/\s+/g, "");
  if (!clean) throw new Error("Paste the encrypted text first.");
  let bytes;
  try { bytes = fromB64(clean.replace(/-/g, "+").replace(/_/g, "/")); } catch { throw new Error("That isn't encrypted text from this tool (it should be letters, digits, + and /)."); }
  const r = await decryptBytes(bytes, password);
  return new TextDecoder().decode(r.data);
}

/* =========================================================== paper sizes */
// Sizes in millimetres (width × height, portrait). ISO A/B/C are made by halving the size above, rounding
// down (ISO 216 / 269); US sizes are defined in inches and converted exactly (25.4 mm an inch).
const IN = 25.4;
function isoSeries(letter, w0, h0) {
  const out = [];
  let w = w0, h = h0;
  for (let i = 0; i <= 10; i++) { out.push({ name: letter + i, w, h, group: "ISO " + letter }); [w, h] = [Math.floor(h / 2), w]; }
  return out;
}
const mmOf = (x) => Math.round(x * IN * 1e6) / 1e6;
const inch = (name, w, h, group, note = "") => ({ name, w: mmOf(w), h: mmOf(h), group, note, inches: true });
export const PAPER = [
  ...isoSeries("A", 841, 1189), ...isoSeries("B", 1000, 1414), ...isoSeries("C", 917, 1297),
  inch("Letter", 8.5, 11, "North America"), inch("Legal", 8.5, 14, "North America"), inch("Tabloid / Ledger", 11, 17, "North America"),
  inch("Executive", 7.25, 10.5, "North America"), inch("Half letter (Statement)", 5.5, 8.5, "North America"), inch("Junior legal", 5, 8, "North America"),
  inch("ANSI C", 17, 22, "North America"), inch("ANSI D", 22, 34, "North America"), inch("ANSI E", 34, 44, "North America"),
  inch("Arch A", 9, 12, "Architectural"), inch("Arch B", 12, 18, "Architectural"), inch("Arch C", 18, 24, "Architectural"), inch("Arch D", 24, 36, "Architectural"), inch("Arch E", 36, 48, "Architectural"),
  { name: "DL envelope", w: 110, h: 220, group: "Envelopes", note: "A4 folded in three" }, { name: "C6 envelope", w: 114, h: 162, group: "Envelopes", note: "A4 folded in four" },
  { name: "C5 envelope", w: 162, h: 229, group: "Envelopes", note: "A4 folded once" }, { name: "C4 envelope", w: 229, h: 324, group: "Envelopes", note: "A4 flat" },
  inch("No. 10 envelope", 4.125, 9.5, "Envelopes", "Letter folded in three"), inch("No. 9 envelope", 3.875, 8.875, "Envelopes", "Return envelope that fits in a No. 10"),
  inch("A7 envelope", 5.25, 7.25, "Envelopes", "5 × 7 invitations"), inch("A2 envelope", 4.375, 5.75, "Envelopes", "Folded note cards"), inch("Monarch envelope", 3.875, 7.5, "Envelopes"),
  inch("4 × 6 photo", 4, 6, "Photos", "Also called 10 × 15 cm"), inch("5 × 7 photo", 5, 7, "Photos"), inch("8 × 10 photo", 8, 10, "Photos"), inch("3.5 × 5 photo", 3.5, 5, "Photos"),
  inch("Wallet photo", 2.5, 3.5, "Photos"), { name: "13 × 18 cm photo", w: 130, h: 180, group: "Photos" }, { name: "Passport photo (most countries)", w: 35, h: 45, group: "Photos" },
  inch("Passport photo (US)", 2, 2, "Photos"),
  inch("Business card (US)", 2, 3.5, "Cards"), { name: "Business card (Europe)", w: 55, h: 85, group: "Cards" }, { name: "Bank card (ID-1)", w: 53.98, h: 85.6, group: "Cards" },
  inch("Index card 3 × 5", 3, 5, "Cards"), inch("Index card 4 × 6", 4, 6, "Cards"), { name: "Postcard (A6)", w: 105, h: 148, group: "Cards" },
];
// One size in every unit; `dpi` for pixels. landscape swaps width and height.
export function paperIn(p, { dpi = 300, landscape = false } = {}) {
  const w = landscape ? Math.max(p.w, p.h) : Math.min(p.w, p.h), h = landscape ? Math.min(p.w, p.h) : Math.max(p.w, p.h);
  const d = Number.isFinite(dpi) && dpi > 0 ? Math.min(dpi, 2400) : 300;
  return { mm: [w, h], cm: [w / 10, h / 10], in: [w / IN, h / IN], pt: [(w / IN) * 72, (h / IN) * 72], px: [Math.round((w / IN) * d), Math.round((h / IN) * d)], dpi: d, ratio: h / w };
}
export function findPaper(q) {
  const s = String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!s) return PAPER;
  return PAPER.filter((p) => `${p.name} ${p.group} ${p.note || ""}`.toLowerCase().includes(s));
}
// Closest standard size to w × h mm (either orientation), with how far off it is.
export function nearestPaper(wMm, hMm) {
  if (!(wMm > 0 && hMm > 0)) return null;
  const a = Math.min(wMm, hMm), b = Math.max(wMm, hMm);
  let best = null;
  for (const p of PAPER) { const pa = Math.min(p.w, p.h), pb = Math.max(p.w, p.h), d = Math.hypot(pa - a, pb - b); if (!best || d < best.off) best = { paper: p, off: d }; }
  return best;
}

/* ============================================================= net worth */
// rows: [{ name, amount }] with amounts as typed ("12,500.50", "12.500,50"). Totals in cents, exact.
const cents = (v) => { const n = typeof v === "number" ? v : parseNum(v); return Number.isFinite(n) ? Math.round(Number((n * 100).toPrecision(15))) : NaN; };
export function netWorth(assets = [], debts = []) {
  const sum = (rows) => {
    let t = 0; const bad = [];
    for (const [i, r] of (rows || []).entries()) {
      if (!r || (!String(r.name ?? "").trim() && !String(r.amount ?? "").trim())) continue;
      const c = cents(r.amount);
      if (!Number.isFinite(c) || Math.abs(c) > 1e15) { bad.push(i); continue; }
      t += Math.abs(c);
    }
    return { t, bad };
  };
  const A = sum(assets), D = sum(debts);
  return { assets: A.t, debts: D.t, net: A.t - D.t, debtRatio: A.t > 0 ? D.t / A.t : null, badAssets: A.bad, badDebts: D.bad };
}
// Change between the two latest snapshots [{ date: "YYYY-MM-DD", net }] (cents), and over the whole list.
export function netTrend(snaps) {
  const list = (snaps || []).filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Number.isFinite(s.net)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (list.length < 2) return { list, last: null, total: null };
  const a = list[list.length - 2], b = list[list.length - 1], f = list[0];
  const days = (x, y) => Math.round((Date.parse(y) - Date.parse(x)) / 86400000);
  return { list, last: { change: b.net - a.net, days: days(a.date, b.date) }, total: { change: b.net - f.net, days: days(f.date, b.date) } };
}
