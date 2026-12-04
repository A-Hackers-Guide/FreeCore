// MD5 (RFC 1321). WebCrypto has no MD5, so here's a compact implementation
// for checksums. Input: Uint8Array or string (UTF-8). Output: hex string.
// Not for security: MD5 is broken for that; use SHA-256.

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = new Int32Array(64);
for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0;

// Incremental: const h = md5Stream(); h.update(chunk); ...; h.digest()
export function md5Stream() {
  let a0 = 0x67452301 | 0, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476 | 0;
  const buf = new Uint8Array(64);
  const M = new Int32Array(16);
  let bufLen = 0, total = 0;
  const block = (bytes, off) => {
    for (let i = 0; i < 16; i++) { const j = off + i * 4; M[i] = bytes[j] | (bytes[j + 1] << 8) | (bytes[j + 2] << 16) | (bytes[j + 3] << 24); }
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) | 0;
      A = D; D = C; C = B;
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  };
  return {
    update(data) {
      const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
      total += bytes.length;
      let i = 0;
      if (bufLen) {
        while (bufLen < 64 && i < bytes.length) buf[bufLen++] = bytes[i++];
        if (bufLen === 64) { block(buf, 0); bufLen = 0; }
      }
      for (; i + 64 <= bytes.length; i += 64) block(bytes, i);
      while (i < bytes.length) buf[bufLen++] = bytes[i++];
      return this;
    },
    digest() {
      const bits = total * 8;
      const pad = new Uint8Array(((bufLen < 56 ? 56 : 120) - bufLen) + 8);
      pad[0] = 0x80;
      const lo = bits >>> 0, hi = Math.floor(bits / 2 ** 32) >>> 0;
      const p = pad.length - 8;
      for (let i = 0; i < 4; i++) { pad[p + i] = (lo >>> (8 * i)) & 255; pad[p + 4 + i] = (hi >>> (8 * i)) & 255; }
      this.update(pad);
      let hex = "";
      for (const w of [a0, b0, c0, d0]) for (let i = 0; i < 4; i++) hex += ((w >>> (8 * i)) & 255).toString(16).padStart(2, "0");
      return hex;
    },
  };
}
export const md5 = (data) => md5Stream().update(data).digest();
