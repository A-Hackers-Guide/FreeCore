// Windows .ico files with PNG images inside (supported by every modern
// browser and Windows Vista+). entries: [{ size, png: Uint8Array }] (size ≤ 256).
export function makeICO(entries) {
  const list = entries.slice().sort((a, b) => a.size - b.size);
  const head = 6 + list.length * 16;
  const total = head + list.reduce((a, e) => a + e.png.length, 0);
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true); dv.setUint16(2, 1, true); dv.setUint16(4, list.length, true);
  let off = head;
  list.forEach((e, i) => {
    if (e.size > 256 || e.size < 1) throw new Error("ICO images must be 1-256 px");
    const p = 6 + i * 16;
    out[p] = e.size >= 256 ? 0 : e.size; out[p + 1] = e.size >= 256 ? 0 : e.size;
    out[p + 2] = 0; out[p + 3] = 0;
    dv.setUint16(p + 4, 1, true); dv.setUint16(p + 6, 32, true);
    dv.setUint32(p + 8, e.png.length, true); dv.setUint32(p + 12, off, true);
    out.set(e.png, off); off += e.png.length;
  });
  return out;
}
// Read back the directory (for checks): [{ size, bytes, offset }]
export function readICO(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint16(0, true) !== 0 || dv.getUint16(2, true) !== 1) throw new Error("Not an ICO file");
  const n = dv.getUint16(4, true), out = [];
  for (let i = 0; i < n; i++) { const p = 6 + i * 16; out.push({ size: b[p] || 256, bytes: dv.getUint32(p + 8, true), offset: dv.getUint32(p + 12, true) }); }
  return out;
}
