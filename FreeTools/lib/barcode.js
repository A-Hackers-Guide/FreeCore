// 1-D barcode encoders written for FreeTools: Code 128 (auto A/B/C), EAN-13,
// EAN-8, UPC-A, Code 39 (+ optional mod 43), ITF / ITF-14. Each encoder
// returns { modules: "1010…" (1 = bar), text, groups?, guards? } and
// barcodeSVG() draws it. Check digits are computed or validated.

export const C128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112").split(" ");
const widthsToModules = (w) => [...w].map((n, i) => (i % 2 ? "0" : "1").repeat(+n)).join("");

// Values for Code 128: returns array of symbol values (without checksum/stop).
export function code128Values(text) {
  const s = String(text);
  if (!s.length) throw new Error("Type something to encode.");
  for (const ch of s) if (ch.charCodeAt(0) > 127) throw new Error(`Code 128 can only hold ASCII characters ("${ch}" isn't).`);
  const isD = (i) => i < s.length && s[i] >= "0" && s[i] <= "9";
  const runAt = (i) => { let j = i; while (isD(j)) j++; return j - i; };
  const vals = [];
  let set = null, i = 0;
  const needA = (c) => c < 32;
  const want = (i) => { // B unless control char needs A
    const c = s.charCodeAt(i);
    if (needA(c)) return "A";
    if (c >= 96) return "B";
    if (set === "A" || set === "B") return set;
    for (let j = i + 1; j < s.length; j++) { const d = s.charCodeAt(j); if (d < 32) return "A"; if (d >= 96) return "B"; }
    return "B";
  };
  const switchTo = (t) => {
    if (set === t) return;
    if (set === null) vals.push({ A: 103, B: 104, C: 105 }[t]);
    else vals.push({ A: 101, B: 100, C: 99 }[t]);
    set = t;
  };
  while (i < s.length) {
    const d = runAt(i);
    const atEnd = i + d === s.length;
    if (d >= 2 && ((i === 0 && (d >= 4 || atEnd)) || d >= 6 || (atEnd && d >= 4) || (set === "C"))) {
      if (d % 2 && set !== "C") { switchTo(want(i)); vals.push(s.charCodeAt(i) - 32); i++; } // odd digit first in A/B
      const n = Math.floor(runAt(i) / 2) * 2;
      if (n >= 2) { switchTo("C"); for (let k = 0; k < n; k += 2) vals.push(+s.substr(i + k, 2)); i += n; continue; }
    }
    const t = want(i);
    switchTo(t);
    const c = s.charCodeAt(i);
    vals.push(t === "A" ? (c < 32 ? c + 64 : c - 32) : c - 32);
    i++;
  }
  return vals;
}
export function code128(text) {
  const vals = code128Values(text);
  const check = vals.reduce((a, v, i) => a + v * (i || 1), 0) % 103;
  const all = [...vals, check, 106];
  return { modules: all.map((v) => widthsToModules(C128[v])).join(""), text: String(text).replace(/[\x00-\x1f]/g, "·"), values: all, check };
}

/* ------------------------------------------------------------------ EAN/UPC */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).join(""));
const G = R.map((p) => [...p].reverse().join(""));
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
// GS1 mod-10 check digit for the digits given (without the check digit).
export function gs1Check(digits) {
  let sum = 0;
  const d = String(digits);
  for (let i = 0; i < d.length; i++) sum += +d[d.length - 1 - i] * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}
function withCheck(input, len, name) {
  const d = String(input).replace(/[\s-]/g, "");
  if (!/^\d+$/.test(d)) throw new Error(`${name} uses digits only.`);
  if (d.length === len - 1) return { digits: d + gs1Check(d), added: true };
  if (d.length !== len) throw new Error(`${name} needs ${len - 1} digits (the check digit is added) or ${len} with the check digit.`);
  const c = gs1Check(d.slice(0, -1));
  if (+d[len - 1] !== c) throw new Error(`The check digit should be ${c}, not ${d[len - 1]} (${d.slice(0, -1)}${c}).`);
  return { digits: d, added: false };
}
export function ean13(input) {
  const { digits, added } = withCheck(input, 13, "EAN-13");
  const par = PARITY[+digits[0]];
  let m = "101";
  for (let i = 1; i <= 6; i++) m += (par[i - 1] === "L" ? L : G)[+digits[i]];
  m += "01010";
  for (let i = 7; i <= 12; i++) m += R[+digits[i]];
  m += "101";
  return { modules: m, text: digits, added, guards: [[0, 3], [45, 5], [92, 3]], groups: [{ text: digits[0], at: -7 }, { text: digits.slice(1, 7), from: 3, to: 45 }, { text: digits.slice(7), from: 50, to: 92 }] };
}
export function upca(input) {
  const { digits, added } = withCheck(input, 12, "UPC-A");
  const e = ean13("0" + digits);
  return { ...e, text: digits, added, guards: [[0, 10], [45, 5], [85, 10]], groups: [{ text: digits[0], at: -7 }, { text: digits.slice(1, 6), from: 10, to: 45 }, { text: digits.slice(6, 11), from: 50, to: 85 }, { text: digits[11], at: 97 }] };
}
export function ean8(input) {
  const { digits, added } = withCheck(input, 8, "EAN-8");
  let m = "101";
  for (let i = 0; i < 4; i++) m += L[+digits[i]];
  m += "01010";
  for (let i = 4; i < 8; i++) m += R[+digits[i]];
  m += "101";
  return { modules: m, text: digits, added, guards: [[0, 3], [31, 5], [64, 3]], groups: [{ text: digits.slice(0, 4), from: 3, to: 31 }, { text: digits.slice(4), from: 36, to: 64 }] };
}

/* ------------------------------------------------------------------ Code 39 */
export const C39_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";
const C39 = ("000110100 100100001 001100001 101100000 000110001 100110000 001110000 000100101 100100100 001100100 100001001 001001001 101001000 000011001 100011000 001011000 000001101 100001100 001001100 000011100 100000011 001000011 101000010 000010011 100010010 001010010 000000111 100000110 001000110 000010110 110000001 011000001 111000000 010010001 110010000 011010000 010000101 110000100 011000100 010101000 010100010 010001010 000101010").split(" ");
export const C39_STAR = "010010100";
export const code39Check = (s) => C39_CHARS[[...s].reduce((a, c) => a + C39_CHARS.indexOf(c), 0) % 43];
export function code39(input, { check = false, wide = 3 } = {}) {
  const s = String(input).toUpperCase();
  if (!s) throw new Error("Type something to encode.");
  const bad = [...s].find((c) => !C39_CHARS.includes(c));
  if (bad) throw new Error(`Code 39 can't hold "${bad}". It allows A-Z, 0-9, space and - . $ / + %`);
  const body = check ? s + code39Check(s) : s;
  const sym = (p) => [...p].map((b, i) => (i % 2 ? "0" : "1").repeat(b === "1" ? wide : 1)).join("");
  const m = [C39_STAR, ...[...body].map((c) => C39[C39_CHARS.indexOf(c)]), C39_STAR].map(sym).join("0");
  return { modules: m, text: "*" + body + "*" };
}

/* --------------------------------------------------------- ITF / ITF-14 */
const ITF = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];
export function itf(input, { wide = 3 } = {}) {
  const d = String(input).replace(/\s/g, "");
  if (!/^\d+$/.test(d)) throw new Error("Interleaved 2 of 5 uses digits only.");
  if (d.length % 2) throw new Error("Interleaved 2 of 5 needs an even number of digits (add a leading 0).");
  const w = (b) => (b === "1" ? wide : 1);
  let m = "1010";
  for (let i = 0; i < d.length; i += 2) {
    const a = ITF[+d[i]], b = ITF[+d[i + 1]];
    for (let k = 0; k < 5; k++) m += "1".repeat(w(a[k])) + "0".repeat(w(b[k]));
  }
  m += "1".repeat(wide) + "01";
  return { modules: m, text: d };
}
export function itf14(input, opts) {
  const { digits, added } = withCheck(input, 14, "ITF-14");
  return { ...itf(digits, opts), added, bearer: true };
}

export const SYMBOLOGIES = {
  code128: { name: "Code 128", fn: code128, sample: "FreeTools-2026" },
  ean13: { name: "EAN-13", fn: ean13, sample: "400638133393" },
  upca: { name: "UPC-A", fn: upca, sample: "03600029145" },
  ean8: { name: "EAN-8", fn: ean8, sample: "9638507" },
  code39: { name: "Code 39", fn: code39, sample: "CODE 39" },
  itf14: { name: "ITF-14", fn: itf14, sample: "1540014128876" },
  itf: { name: "Interleaved 2 of 5", fn: itf, sample: "12345670" },
};

// SVG drawing. x = module width in px, quiet = quiet zone in modules.
export function barcodeSVG(code, { x = 2, height = 80, quiet = 10, text = true, fontSize = 14, dark = "#000", light = "#fff" } = {}) {
  const n = code.modules.length;
  const textH = text ? fontSize + 4 : 0;
  const W = (n + quiet * 2) * x, H = height + textH + (code.bearer ? 8 : 0);
  const top = code.bearer ? 4 : 0;
  const guardExtra = code.groups && text ? fontSize * 0.6 : 0;
  const inGuard = (i) => (code.guards || []).some(([a, l]) => i >= a && i < a + l);
  let rects = "";
  for (let i = 0; i < n;) {
    if (code.modules[i] !== "1") { i++; continue; }
    let j = i; while (j < n && code.modules[j] === "1") j++;
    const g = code.groups && inGuard(i);
    const hh = code.groups ? (g ? height + guardExtra : height) : height;
    rects += `<rect x="${(quiet + i) * x}" y="${top}" width="${(j - i) * x}" height="${hh}"/>`;
    i = j;
  }
  if (code.bearer) rects += `<rect x="0" y="0" width="${W}" height="4"/><rect x="0" y="${top + height}" width="${W}" height="4"/>`;
  let t = "";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  if (text) {
    const y = top + height + (code.bearer ? 4 : 0) + fontSize;
    if (code.groups) for (const g of code.groups) {
      const cx = g.at != null ? (quiet + g.at + 3.5) * x : (quiet + (g.from + g.to) / 2) * x;
      t += `<text x="${cx}" y="${y}" text-anchor="middle"${g.from != null ? ` textLength="${(g.to - g.from - 4) * x}" lengthAdjust="spacingAndGlyphs"` : ""}>${esc(g.text)}</text>`;
    }
    else t += `<text x="${W / 2}" y="${y}" text-anchor="middle">${esc(code.text)}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="${light}"/><g fill="${dark}">${rects}</g>${t ? `<g fill="${dark}" font-family="monospace" font-size="${fontSize}">${t}</g>` : ""}</svg>`;
}
