// FreeBooks scanning: pulls the page pictures out of a scanned PDF, on the device.
// No PDF library is bundled, so this doesn't draw PDFs: it finds the images a
// scanner stored (one big picture per page) and hands them back in file order.
//   JPEG (DCTDecode)                      -> the JPEG bytes as they are
//   Flate, 8-bit grey or RGB (+ PNG predictors), or 1-bit grey -> decoded with DecompressionStream
//   Everything else (JBIG2, CCITT fax, JPEG 2000) is reported as unsupported.
//
//   pdfPageImages(blob, { minSide }) -> { images: [{ kind: "jpeg", blob } | { kind: "raw", gray|rgb, width, height, channels }], skipped: { [filter]: n } }

const latin = (u8) => new TextDecoder("latin1").decode(u8);

function dictValue(dict, key) {
  const m = new RegExp("/" + key + "(?![A-Za-z])\\s*(\\d+\\s+\\d+\\s+R|/[A-Za-z0-9]+|\\[[^\\]]*\\]|-?\\d+(?:\\.\\d+)?|<<)").exec(dict);
  return m ? m[1] : null;
}

// Every "N G obj << … >> stream … endstream" in the file.
function findStreams(bytes, text) {
  const out = [];
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const dictStart = text.indexOf("<<", start);
    if (dictStart < 0 || dictStart - start > 40) continue;
    // Balanced << >> for the object's dictionary.
    let depth = 0, i = dictStart, end = -1;
    for (; i < text.length - 1 && i < dictStart + 20000; i++) {
      if (text[i] === "<" && text[i + 1] === "<") { depth++; i++; }
      else if (text[i] === ">" && text[i + 1] === ">") { depth--; i++; if (!depth) { end = i + 1; break; } }
    }
    if (end < 0) continue;
    const dict = text.slice(dictStart, end);
    const after = text.slice(end, end + 30);
    const sm = /^\s*stream\r?\n/.exec(after);
    if (!sm) continue;
    out.push({ num: +m[1], dict, dataStart: end + sm[0].length });
    re.lastIndex = end;
  }
  return out;
}

function objectInt(text, ref) {
  const [n, g] = ref.split(/\s+/);
  const m = new RegExp("(?:^|\\s)" + n + "\\s+" + g + "\\s+obj\\s+(\\d+)\\s+endobj").exec(text);
  return m ? +m[1] : null;
}

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// PNG-style row predictors (Predictor >= 10).
function unpredict(data, width, channels, bpc = 8) {
  const bpp = Math.max(1, (channels * bpc) >> 3), row = (width * channels * bpc + 7) >> 3;
  const rows = Math.floor(data.length / (row + 1));
  const out = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y++) {
    const f = data[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row;
    for (let x = 0; x < row; x++) {
      const raw = data[src + x], a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst - row + x] : 0, c = x >= bpp && y ? out[dst - row + x - bpp] : 0;
      let v = raw;
      if (f === 1) v = raw + a; else if (f === 2) v = raw + b; else if (f === 3) v = raw + ((a + b) >> 1);
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[dst + x] = v & 255;
    }
  }
  return out;
}

export async function pdfPageImages(blob, { minSide = 400, max = 500 } = {}) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = latin(bytes);
  if (!/^%PDF-/.test(text.slice(0, 1024))) throw new Error("This file isn't a valid PDF.");
  const images = [], skipped = {};
  const masks = new Set([...text.matchAll(/\/SMask\s+(\d+)\s+\d+\s+R/g), ...text.matchAll(/\/Mask\s+(\d+)\s+\d+\s+R/g)].map((m) => +m[1]));
  for (const s of findStreams(bytes, text)) {
    if (images.length >= max) break;
    if (!/\/Subtype\s*\/Image\b/.test(s.dict) || masks.has(s.num) || /\/ImageMask\s+true/.test(s.dict)) continue;
    const w = +(dictValue(s.dict, "Width") || 0), h = +(dictValue(s.dict, "Height") || 0);
    if (Math.max(w, h) < minSide) continue;
    let len = dictValue(s.dict, "Length");
    len = len && /R$/.test(len) ? objectInt(text, len) : +len;
    if (!len || s.dataStart + len > bytes.length) {
      const e = text.indexOf("endstream", s.dataStart);
      len = e > 0 ? e - s.dataStart : 0;
    }
    const data = bytes.subarray(s.dataStart, s.dataStart + len);
    const filt = (dictValue(s.dict, "Filter") || "").replace(/[[\]\s]+/g, " ").trim();
    const filters = filt.split(/\s*\/\s*|\s+/).filter(Boolean);
    const cs = dictValue(s.dict, "ColorSpace") || "";
    const bpc = +(dictValue(s.dict, "BitsPerComponent") || 8);
    try {
      if (filters.length === 1 && filters[0] === "DCTDecode") { images.push({ kind: "jpeg", blob: new Blob([data.slice()], { type: "image/jpeg" }), width: w, height: h }); continue; }
      if (filters.length === 1 && filters[0] === "FlateDecode" && bpc === 8 && /DeviceGray|DeviceRGB|CalGray|CalRGB/.test(cs)) {
        const channels = /Gray/.test(cs) ? 1 : 3;
        let raw = await inflate(data);
        const pred = /\/Predictor\s+(\d+)/.exec(s.dict);
        if (pred && +pred[1] >= 10) raw = unpredict(raw, w, channels);
        if (raw.length < w * h * channels) throw new Error("short image");
        images.push({ kind: "raw", data: raw, width: w, height: h, channels });
        continue;
      }
      if (filters.length === 1 && filters[0] === "FlateDecode" && bpc === 1 && /DeviceGray|CalGray/.test(cs)) {
        // Black-and-white scans: 1 bit per pixel, 0 = black (unless /Decode [1 0]).
        let raw = await inflate(data);
        const pred = /\/Predictor\s+(\d+)/.exec(s.dict);
        if (pred && +pred[1] >= 10) raw = unpredict(raw, w, 1, 1);
        const rb = (w + 7) >> 3;
        if (raw.length < rb * h) throw new Error("short image");
        const inv = /\/Decode\s*\[\s*1(?:\.0*)?\s+0/.test(s.dict);
        const out = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const bit = (raw[y * rb + (x >> 3)] >> (7 - (x & 7))) & 1; out[y * w + x] = (bit ^ (inv ? 1 : 0)) ? 255 : 0; }
        images.push({ kind: "raw", data: out, width: w, height: h, channels: 1 });
        continue;
      }
      const name = filters.join("+") || (bpc === 1 ? "1-bit" : "unknown");
      skipped[name] = (skipped[name] || 0) + 1;
    } catch { skipped.broken = (skipped.broken || 0) + 1; }
  }
  return { images, skipped };
}
