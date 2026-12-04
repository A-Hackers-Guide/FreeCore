// QR Code encoder (ISO/IEC 18004), written from the spec for FreeTools.
// Versions 1-40, error correction L/M/Q/H, numeric/alphanumeric/byte (UTF-8)
// modes, automatic smallest version and best mask.
//   const qr = encodeQR("https://example.com", { ecl: "M" });
//   qr.size, qr.version, qr.mask, qr.get(x, y) → true for dark
//   toSVG(qr, { border: 4 })

export const ECL = { L: 0, M: 1, Q: 2, H: 3 };
const ECL_FORMAT = { L: 1, M: 0, Q: 3, H: 2 };
const ECC_PER_BLOCK = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const NUM_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];
const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

export function rawDataModules(ver) {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}
export function dataCodewords(ver, ecl) {
  const e = ECL[ecl];
  return Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[e][ver] * NUM_BLOCKS[e][ver];
}
export function alignmentPositions(ver) {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
  const step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

/* ------------------------------------------------------ Reed-Solomon GF(256) */
export function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
  return z & 255;
}
export function rsDivisor(degree) {
  const r = new Array(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { r[j] = gfMul(r[j], root); if (j + 1 < degree) r[j] ^= r[j + 1]; }
    root = gfMul(root, 2);
  }
  return r;
}
export function rsRemainder(data, divisor) {
  const r = new Array(divisor.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    divisor.forEach((c, i) => { r[i] ^= gfMul(c, f); });
  }
  return r;
}

/* ------------------------------------------------------------ data encoding */
export function chooseMode(text) {
  if (/^\d*$/.test(text)) return "numeric";
  if ([...text].every((c) => ALNUM.includes(c))) return "alnum";
  return "byte";
}
function countBits(mode, ver) {
  const i = ver <= 9 ? 0 : ver <= 26 ? 1 : 2;
  return { numeric: [10, 12, 14], alnum: [9, 11, 13], byte: [8, 16, 16] }[mode][i];
}
function segmentBits(text, mode) {
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  let count;
  if (mode === "numeric") {
    count = text.length;
    for (let i = 0; i < text.length; i += 3) { const g = text.slice(i, i + 3); put(parseInt(g, 10), g.length * 3 + 1); }
  } else if (mode === "alnum") {
    count = text.length;
    for (let i = 0; i < text.length; i += 2) {
      if (i + 1 < text.length) put(ALNUM.indexOf(text[i]) * 45 + ALNUM.indexOf(text[i + 1]), 11);
      else put(ALNUM.indexOf(text[i]), 6);
    }
  } else {
    const bytes = new TextEncoder().encode(text);
    count = bytes.length;
    for (const b of bytes) put(b, 8);
  }
  return { bits, count };
}

/* --------------------------------------------------------------- the matrix */
function makeMatrix(ver) {
  const size = ver * 4 + 17;
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const al = alignmentPositions(ver), n = al.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  drawFormat(mod, fn, "L", 0, set); // reserve; real bits drawn later
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = ((bits >>> i) & 1) === 1, a = size - 11 + (i % 3), c = Math.floor(i / 3);
      set(a, c, b); set(c, a, b);
    }
  }
  return { size, mod, fn, set };
}

export function formatBits(ecl, mask) {
  const data = (ECL_FORMAT[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}
function drawFormat(mod, fn, ecl, mask, set) {
  const size = mod.length, bits = formatBits(ecl, mask);
  const bit = (i) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true); // the dark module
}
// Read the format bits back from a finished matrix (both copies) — used by tests.
export function readFormat(qr) {
  const g = (x, y) => (qr.get(x, y) ? 1 : 0), s = qr.size;
  let a = 0, b = 0;
  for (let i = 0; i <= 5; i++) a |= g(8, i) << i;
  a |= g(8, 7) << 6; a |= g(8, 8) << 7; a |= g(7, 8) << 8;
  for (let i = 9; i < 15; i++) a |= g(14 - i, 8) << i;
  for (let i = 0; i < 8; i++) b |= g(s - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) b |= g(8, s - 15 + i) << i;
  return [a, b];
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function penalty(mod) {
  const n = mod.length;
  let p = 0, dark = 0;
  const lineScore = (get) => {
    for (let i = 0; i < n; i++) {
      let run = 1;
      for (let j = 1; j <= n; j++) {
        if (j < n && get(i, j) === get(i, j - 1)) run++;
        else { if (run >= 5) p += 3 + run - 5; run = 1; }
      }
      for (let j = 0; j + 11 <= n; j++) {
        const s = Array.from({ length: 11 }, (_, k) => (get(i, j + k) ? 1 : 0)).join("");
        if (s === "10111010000" || s === "00001011101") p += 40;
      }
    }
  };
  lineScore((i, j) => mod[i][j]);
  lineScore((i, j) => mod[j][i]);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = mod[y][x];
    if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
  }
  for (const row of mod) for (const c of row) if (c) dark++;
  const total = n * n;
  p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return p;
}

export function encodeQR(text, { ecl = "M", minVersion = 1, maxVersion = 40, mask = -1, boostEcl = true } = {}) {
  text = String(text);
  const mode = chooseMode(text);
  const seg = segmentBits(text, mode);
  let ver, used;
  for (ver = minVersion; ver <= maxVersion; ver++) {
    used = 4 + countBits(mode, ver) + seg.bits.length;
    if (seg.count < 1 << countBits(mode, ver) && used <= dataCodewords(ver, ecl) * 8) break;
  }
  if (ver > maxVersion) throw new Error("Too much data for a QR code (max about 2,900 bytes).");
  // Use a stronger error correction level for free when it still fits this version.
  if (boostEcl) for (const e of ["M", "Q", "H"]) if (ECL[e] > ECL[ecl] && used <= dataCodewords(ver, e) * 8) ecl = e;

  const cap = dataCodewords(ver, ecl) * 8;
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put({ numeric: 1, alnum: 2, byte: 4 }[mode], 4);
  put(seg.count, countBits(mode, ver));
  bits.push(...seg.bits);
  for (let i = 0; i < 4 && bits.length < cap; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < cap / 8; pad ^= 0xec ^ 0x11) data.push(pad);

  const codewords = addEcc(data, ver, ecl);
  const m = makeMatrix(ver);
  // Zig-zag placement of the codeword bits.
  let i = 0;
  const size = m.size;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!m.fn[y][x] && i < codewords.length * 8) { m.mod[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
  const apply = (k) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!m.fn[y][x] && MASKS[k](x, y)) m.mod[y][x] = !m.mod[y][x]; };
  if (mask < 0) {
    let best = Infinity;
    for (let k = 0; k < 8; k++) {
      apply(k); drawFormat(m.mod, m.fn, ecl, k, m.set);
      const p = penalty(m.mod);
      if (p < best) { best = p; mask = k; }
      apply(k); // undo (XOR)
    }
  }
  apply(mask);
  drawFormat(m.mod, m.fn, ecl, mask, m.set);
  const mod = m.mod;
  return { version: ver, size, ecl, mask, mode, modules: mod, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x] };
}

export function addEcc(data, ver, ecl) {
  const e = ECL[ecl], nb = NUM_BLOCKS[e][ver], eccLen = ECC_PER_BLOCK[e][ver];
  const raw = Math.floor(rawDataModules(ver) / 8);
  const nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const div = rsDivisor(eccLen);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const out = [];
  for (let i = 0; i < blocks[0].length; i++) for (let j = 0; j < blocks.length; j++) if (i !== shortLen - eccLen || j >= nShort) out.push(blocks[j][i]);
  return out;
}

export function toSVG(qr, { border = 4, dark = "#000", light = "#fff" } = {}) {
  const n = qr.size + border * 2;
  let d = "";
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.get(x, y)) d += `M${x + border},${y + border}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}

/* ------------------------------------------------- payload helpers (Wi-Fi etc) */
const esc = (s) => String(s || "").replace(/([\\;,:"])/g, "\\$1");
export function wifiPayload({ ssid, password = "", security = "WPA", hidden = false }) {
  return `WIFI:T:${security === "nopass" ? "nopass" : security};S:${esc(ssid)};${security === "nopass" ? "" : `P:${esc(password)};`}${hidden ? "H:true;" : ""};`;
}
const vesc = (s) => String(s || "").replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
export function vcardPayload({ first = "", last = "", org = "", title = "", phone = "", email = "", url = "", address = "", note = "" }) {
  return ["BEGIN:VCARD", "VERSION:3.0", `N:${vesc(last)};${vesc(first)};;;`, `FN:${vesc([first, last].filter(Boolean).join(" "))}`,
    org && `ORG:${vesc(org)}`, title && `TITLE:${vesc(title)}`, phone && `TEL;TYPE=CELL:${vesc(phone)}`, email && `EMAIL:${vesc(email)}`,
    url && `URL:${vesc(url)}`, address && `ADR:;;${vesc(address)};;;;`, note && `NOTE:${vesc(note)}`, "END:VCARD"].filter(Boolean).join("\r\n");
}
