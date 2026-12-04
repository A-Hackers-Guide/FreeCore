// MediaRecorder writes WebM files without a duration (it doesn't know it
// while recording), so players show no length and can't seek well. This adds
// the Duration element to the file's Segment > Info header. Pure (no DOM).

// EBML variable-length integers.
export function readVint(b, i, keepMarker = false) {
  const first = b[i];
  if (first === undefined) return null;
  let len = 1, mask = 0x80;
  while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 8 || i + len > b.length) return null;
  let v = keepMarker ? first : first & (mask - 1);
  let allOnes = (first & (mask - 1)) === mask - 1;
  for (let k = 1; k < len; k++) { v = v * 256 + b[i + k]; if (b[i + k] !== 0xff) allOnes = false; }
  return { value: v, len, unknown: !keepMarker && allOnes };
}
export function writeVint(value, len) {
  if (value >= Math.pow(2, 7 * len) - 1) return null;
  const out = new Uint8Array(len);
  let v = value;
  for (let k = len - 1; k >= 0; k--) { out[k] = v % 256; v = Math.floor(v / 256); }
  out[0] |= 0x80 >> (len - 1);
  return out;
}

const ID_SEGMENT = 0x18538067, ID_INFO = 0x1549a966, ID_DURATION = 0x4489, ID_TIMECODESCALE = 0x2ad7b1;

// head: the first bytes of the file (64 KB is plenty). -> { head: Uint8Array, added } or null
// when the layout isn't recognised (or a duration is already there).
export function fixWebmDuration(head, durationMs) {
  const b = head;
  let i = 0;
  // EBML header
  const id0 = readVint(b, 0, true);
  if (!id0 || id0.value !== 0x1a45dfa3) return null;
  const s0 = readVint(b, id0.len);
  i = id0.len + s0.len + s0.value;
  // Segment
  const segId = readVint(b, i, true);
  if (!segId || segId.value !== ID_SEGMENT) return null;
  const segSizePos = i + segId.len;
  const segSize = readVint(b, segSizePos);
  let p = segSizePos + segSize.len;
  // Walk the Segment's children to find Info.
  while (p < b.length - 8) {
    const id = readVint(b, p, true);
    if (!id) return null;
    const size = readVint(b, p + id.len);
    if (!size) return null;
    if (id.value === ID_INFO) {
      const infoSizePos = p + id.len;
      const bodyStart = infoSizePos + size.len;
      const bodyEnd = bodyStart + size.value;
      if (bodyEnd > b.length) return null;
      // Already has a duration? Look for the timecode scale while at it.
      let q = bodyStart, scale = 1000000;
      while (q < bodyEnd) {
        const cid = readVint(b, q, true), cs = readVint(b, q + cid.len);
        if (!cid || !cs) return null;
        if (cid.value === ID_DURATION) return null;
        if (cid.value === ID_TIMECODESCALE) { let v = 0; for (let k = 0; k < cs.value; k++) v = v * 256 + b[q + cid.len + cs.len + k]; scale = v || scale; }
        q += cid.len + cs.len + cs.value;
      }
      // Duration (float64, in timecode-scale units).
      const el = new Uint8Array(11);
      el[0] = 0x44; el[1] = 0x89; el[2] = 0x88;
      new DataView(el.buffer).setFloat64(3, (durationMs * 1e6) / scale);
      const newInfoSize = writeVint(size.value + 11, size.len);
      if (!newInfoSize) return null;
      const parts = [b.subarray(0, infoSizePos), newInfoSize, b.subarray(bodyStart, bodyEnd), el, b.subarray(bodyEnd)];
      // A known Segment size grows too (MediaRecorder uses "unknown").
      if (!segSize.unknown) {
        const ns = writeVint(segSize.value + 11, segSize.len);
        if (!ns) return null;
        parts[0] = concat([b.subarray(0, segSizePos), ns, b.subarray(segSizePos + segSize.len, infoSizePos)]);
      }
      return { head: concat(parts), added: 11 };
    }
    if (size.unknown) return null;
    p += id.len + size.len + size.value;
  }
  return null;
}
function concat(arrs) {
  const n = arrs.reduce((a, x) => a + x.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}

// Blob helper (browser): returns a new Blob with the duration, or the original.
export async function withWebmDuration(blob, durationMs) {
  try {
    if (!/webm/i.test(blob.type || "") || !(durationMs > 0)) return blob;
    const n = Math.min(blob.size, 65536);
    const head = new Uint8Array(await blob.slice(0, n).arrayBuffer());
    const r = fixWebmDuration(head, durationMs);
    return r ? new Blob([r.head, blob.slice(n)], { type: blob.type }) : blob;
  } catch { return blob; }
}
