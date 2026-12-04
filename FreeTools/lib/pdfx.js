// PDF extras for FreeTools' PDF tools (built on lib/pdf.js): text and image
// overlays (page numbers, watermarks, signatures), decoding embedded images,
// listing images, and reading / filling AcroForm fields. Runs on the device.
import { Name, Ref, Str, Dict, Stream, pdfString } from "./pdf.js";

const N = (v) => new Name(v);

/* ---------------------------------------------------------------- text */
// Helvetica / Helvetica-Bold advance widths (1/1000 em) for ASCII 32-126 (AFM).
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HELVB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
// WinAnsiEncoding: Latin-1 plus these in 0x80-0x9F.
const WIN_EXTRA = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };
// Text → WinAnsi bytes; characters it can't hold become "?" (lossy = true).
export function toWinAnsi(text) {
  const out = [];
  let lossy = false;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) out.push(c);
    else if (WIN_EXTRA[ch]) out.push(WIN_EXTRA[ch]);
    else if (ch === "\t") out.push(32);
    else { out.push(63); lossy = true; }
  }
  return { bytes: new Uint8Array(out), lossy };
}
export function textWidth(text, size, bold = false) {
  const t = bold ? HELVB : HELV;
  let w = 0;
  for (const b of toWinAnsi(text).bytes) w += b >= 32 && b <= 126 ? t[b - 32] : 556;
  return (w * size) / 1000;
}
export const stdFont = (base) => new Dict([["Type", N("Font")], ["Subtype", N("Type1")], ["BaseFont", N(base)], ["Encoding", N("WinAnsiEncoding")]]);
export const opacityGS = (a) => new Dict([["Type", N("ExtGState")], ["ca", a], ["CA", a]]);
export function hexToRGB(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex).trim());
  return m ? [1, 2, 3].map((i) => parseInt(m[i], 16) / 255) : [0, 0, 0];
}
const f = (x) => String(+(+x).toFixed(3));
const hexStr = (bytes) => "<" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") + ">";
// Content-stream operators for one line of text. align: left | center | right (around x, along the baseline).
export function textOps({ text, x, y, size = 12, font = "FTH", bold = false, color = "#000000", angle = 0, align = "left", gs = null }) {
  const w = textWidth(text, size, bold);
  const a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const shift = align === "center" ? w / 2 : align === "right" ? w : 0;
  const tx = x - shift * cos, ty = y - shift * sin;
  const [r, g, b] = Array.isArray(color) ? color : hexToRGB(color);
  return `q ${gs ? `/${gs} gs ` : ""}BT /${font} ${f(size)} Tf ${f(r)} ${f(g)} ${f(b)} rg ${f(cos)} ${f(sin)} ${f(-sin)} ${f(cos)} ${f(tx)} ${f(ty)} Tm ${hexStr(toWinAnsi(text).bytes)} Tj ET Q`;
}
// "Page {n} of {total}" style templates.
export const fillTemplate = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

/* ------------------------------------------------------------ deflate */
async function pipe(bytes, stream) {
  const w = stream.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = stream.readable.getReader();
  const chunks = []; let total = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); total += value.length; }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
export const zlibDeflate = (b) => pipe(b, new CompressionStream("deflate"));

// RGBA pixels → an image XObject (RGB + soft mask when there's transparency).
export async function imageXObject(rgba, width, height) {
  const n = width * height, rgb = new Uint8Array(n * 3), alpha = new Uint8Array(n);
  let transparent = false;
  for (let i = 0; i < n; i++) { rgb[i * 3] = rgba[i * 4]; rgb[i * 3 + 1] = rgba[i * 4 + 1]; rgb[i * 3 + 2] = rgba[i * 4 + 2]; alpha[i] = rgba[i * 4 + 3]; if (alpha[i] < 255) transparent = true; }
  const d = new Dict([["Type", N("XObject")], ["Subtype", N("Image")], ["Width", width], ["Height", height], ["ColorSpace", N("DeviceRGB")], ["BitsPerComponent", 8], ["Filter", N("FlateDecode")]]);
  if (transparent) d.set("SMask", new Stream(new Dict([["Type", N("XObject")], ["Subtype", N("Image")], ["Width", width], ["Height", height], ["ColorSpace", N("DeviceGray")], ["BitsPerComponent", 8], ["Filter", N("FlateDecode")]]), await zlibDeflate(alpha)));
  return new Stream(d, await zlibDeflate(rgb));
}

/* ------------------------------------------------------------- images */
const nameOf = (v) => (v instanceof Name ? v.v : null);
function filtersOf(doc, d) {
  let fl = doc.resolve(d.get("Filter"));
  if (!fl) return [];
  if (!Array.isArray(fl)) fl = [fl];
  return fl.map((x) => nameOf(doc.resolve(x))).filter(Boolean);
}
// Describe a colour space: { kind: rgb|gray|cmyk|indexed|other, comps, base?, hival?, lookup? }
export async function colorSpace(doc, cs) {
  cs = doc.resolve(cs);
  const nm = nameOf(cs);
  if (nm) return nm === "DeviceRGB" || nm === "CalRGB" ? { kind: "rgb", comps: 3 } : nm === "DeviceGray" || nm === "CalGray" ? { kind: "gray", comps: 1 } : nm === "DeviceCMYK" ? { kind: "cmyk", comps: 4 } : { kind: "other", comps: 0, name: nm };
  if (Array.isArray(cs) && cs.length) {
    const t = nameOf(doc.resolve(cs[0]));
    if (t === "ICCBased") {
      const st = doc.resolve(cs[1]);
      const n = st instanceof Stream ? doc.resolve(st.dict.get("N")) : 3;
      return n === 1 ? { kind: "gray", comps: 1, icc: true } : n === 4 ? { kind: "cmyk", comps: 4, icc: true } : { kind: "rgb", comps: 3, icc: true };
    }
    if (t === "CalRGB" || t === "Lab") return t === "Lab" ? { kind: "other", comps: 3, name: t } : { kind: "rgb", comps: 3 };
    if (t === "CalGray") return { kind: "gray", comps: 1 };
    if (t === "Indexed" || t === "I") {
      const base = await colorSpace(doc, cs[1]);
      let lk = doc.resolve(cs[3]);
      const lookup = lk instanceof Str ? lk.bytes : lk instanceof Stream ? await doc.streamData(lk) : new Uint8Array(0);
      return { kind: "indexed", comps: 1, base, hival: Number(doc.resolve(cs[2])) || 0, lookup };
    }
    return { kind: "other", comps: 0, name: t || "?" };
  }
  return { kind: "other", comps: 0, name: "none" };
}
// Summary of an image stream: how it can be handled.
export async function imageInfo(doc, st) {
  const d = st.dict, fl = filtersOf(doc, d);
  const info = { width: Number(doc.resolve(d.get("Width"))) || 0, height: Number(doc.resolve(d.get("Height"))) || 0, bpc: Number(doc.resolve(d.get("BitsPerComponent"))) || 8, filters: fl, bytes: st.data.length,
    mask: !!d.get("ImageMask"), smask: !!d.get("SMask"), decode: !!doc.resolve(d.get("Decode")), colorKey: Array.isArray(doc.resolve(d.get("Mask"))) };
  try { info.cs = await colorSpace(doc, d.get("ColorSpace")); } catch { info.cs = { kind: "other", comps: 0, name: "?" }; }
  const last = fl[fl.length - 1];
  if (info.mask) { info.kind = "unsupported"; info.reason = "stencil mask"; }
  else if (last === "DCTDecode" && fl.length === 1) info.kind = "jpeg";
  else if (last === "JPXDecode" && fl.length === 1) info.kind = "jpx";
  else if (fl.length === 0 || (fl.length === 1 && fl[0] === "FlateDecode")) {
    if (info.cs.kind === "other") { info.kind = "unsupported"; info.reason = `${info.cs.name} colours`; }
    else if (![1, 2, 4, 8, 16].includes(info.bpc)) { info.kind = "unsupported"; info.reason = `${info.bpc}-bit`; }
    else info.kind = "raw";
  } else { info.kind = "unsupported"; info.reason = fl.join(" + ").replace(/Decode/g, ""); }
  return info;
}
// Decode a raw (unfiltered or Flate) image to RGBA pixels. Applies Decode [1 0] for gray, Indexed palettes and soft masks.
export async function decodeImage(doc, st, info) {
  info = info || (await imageInfo(doc, st));
  if (info.kind !== "raw") throw new Error(info.reason || "Not a raw image");
  const { width: w, height: h, bpc, cs } = info;
  const data = await doc.streamData(st);
  const comps = cs.comps, rowBytes = Math.ceil((w * comps * bpc) / 8);
  if (data.length < rowBytes * h) throw new Error("Image data is short");
  const max = (1 << Math.min(bpc, 8)) - 1;
  const sample = (row, i) => {
    if (bpc === 8) return data[row + i];
    if (bpc === 16) return data[row + i * 2];
    const bit = i * bpc, byte = data[row + (bit >> 3)];
    return (byte >> (8 - bpc - (bit & 7))) & max;
  };
  const decode = doc.resolve(st.dict.get("Decode"));
  const invert = Array.isArray(decode) && Number(doc.resolve(decode[0])) === 1 && Number(doc.resolve(decode[1])) === 0;
  const scale = (v) => (bpc === 16 || bpc === 8 ? v : Math.round((v * 255) / max));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = y * rowBytes;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      let r, g, b;
      if (cs.kind === "indexed") {
        const idx = Math.min(sample(row, x), cs.hival), bc = cs.base.comps || 3, p = idx * bc, L = cs.lookup;
        if (cs.base.kind === "gray") r = g = b = L[p] || 0;
        else if (cs.base.kind === "cmyk") { const k = 1 - (L[p + 3] || 0) / 255; r = 255 * (1 - (L[p] || 0) / 255) * k; g = 255 * (1 - (L[p + 1] || 0) / 255) * k; b = 255 * (1 - (L[p + 2] || 0) / 255) * k; }
        else { r = L[p] || 0; g = L[p + 1] || 0; b = L[p + 2] || 0; }
      } else if (comps === 1) { let v = scale(sample(row, x)); if (invert) v = 255 - v; r = g = b = v; }
      else if (comps === 3) { r = scale(sample(row, x * 3)); g = scale(sample(row, x * 3 + 1)); b = scale(sample(row, x * 3 + 2)); }
      else { const c = scale(sample(row, x * 4)) / 255, m = scale(sample(row, x * 4 + 1)) / 255, yy = scale(sample(row, x * 4 + 2)) / 255, k = 1 - scale(sample(row, x * 4 + 3)) / 255; r = 255 * (1 - c) * k; g = 255 * (1 - m) * k; b = 255 * (1 - yy) * k; }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
    }
  }
  const sm = doc.resolve(st.dict.get("SMask"));
  if (sm instanceof Stream) {
    try {
      const mi = await imageInfo(doc, sm);
      if (mi.kind === "raw" && mi.cs.comps === 1) {
        const m = await decodeImage(doc, sm, mi);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const mx = Math.min(mi.width - 1, Math.floor((x * mi.width) / w)), my = Math.min(mi.height - 1, Math.floor((y * mi.height) / h));
          out[(y * w + x) * 4 + 3] = m.rgba[(my * mi.width + mx) * 4];
        }
      }
    } catch { /* keep it opaque */ }
  }
  return { width: w, height: h, rgba: out };
}
// Every image XObject in the document, with the pages that use it (1-based).
export async function listImages(doc) {
  const used = new Map();
  const walkRes = (res, page, seen) => {
    res = doc.resolve(res);
    if (!(res instanceof Dict)) return;
    const xo = doc.resolve(res.get("XObject"));
    if (!(xo instanceof Dict)) return;
    for (const [, ref] of xo.m) {
      if (!(ref instanceof Ref) || seen.has(ref.n)) continue;
      seen.add(ref.n);
      const o = doc.resolve(ref);
      if (!(o instanceof Stream)) continue;
      const st = nameOf(doc.resolve(o.dict.get("Subtype")));
      if (st === "Image") { if (!used.has(ref.n)) used.set(ref.n, new Set()); used.get(ref.n).add(page); }
      else if (st === "Form") walkRes(o.dict.get("Resources"), page, seen);
    }
  };
  doc.pages.forEach((p, i) => walkRes(p.dict.get("Resources") || p.inherited.Resources, i + 1, new Set()));
  const out = [];
  const masks = new Set();
  for (const [, o] of doc.objects) if (o instanceof Stream) { const s = o.dict.get("SMask"); if (s instanceof Ref) masks.add(s.n); }
  for (const [num, o] of doc.objects) {
    if (!(o instanceof Stream) || nameOf(doc.resolve(o.dict.get("Subtype"))) !== "Image" || masks.has(num)) continue;
    out.push({ num, stream: o, info: await imageInfo(doc, o), pages: [...(used.get(num) || [])].sort((a, b) => a - b) });
  }
  out.sort((a, b) => (a.pages[0] || 1e9) - (b.pages[0] || 1e9) || a.num - b.num);
  return out;
}

/* --------------------------------------------------------------- forms */
const fieldStr = (doc, v) => { v = doc.resolve(v); return v instanceof Str ? v.text() : v instanceof Name ? v.v : v == null ? "" : String(v); };
// Read AcroForm fields: [{ name, type: text|checkbox|radio|choice|button|signature, value, options, onStates, multiline, combo, readOnly, dict, widgets }]
export function readForm(doc) {
  const root = doc.resolve(doc.trailer.get("Root"));
  const af = root instanceof Dict ? doc.resolve(root.get("AcroForm")) : null;
  if (!(af instanceof Dict)) return { acroForm: null, fields: [] };
  const fields = [];
  const seen = new Set();
  const walk = (ref, parentName, inh) => {
    const d = doc.resolve(ref);
    if (!(d instanceof Dict)) return;
    if (ref instanceof Ref) { if (seen.has(ref.n)) return; seen.add(ref.n); }
    const t = d.get("T") != null ? fieldStr(doc, d.get("T")) : null;
    const name = t == null ? parentName : parentName ? parentName + "." + t : t;
    const my = { FT: d.get("FT") != null ? nameOf(doc.resolve(d.get("FT"))) : inh.FT, Ff: d.get("Ff") != null ? Number(doc.resolve(d.get("Ff"))) || 0 : inh.Ff, V: d.has("V") ? d.get("V") : inh.V, Opt: d.get("Opt") || inh.Opt };
    const kids = doc.resolve(d.get("Kids"));
    const fieldKids = Array.isArray(kids) ? kids.filter((k) => { const kd = doc.resolve(k); return kd instanceof Dict && kd.has("T"); }) : [];
    if (fieldKids.length) { for (const k of fieldKids) walk(k, name, my); return; }
    if (t == null && parentName == null) return;
    const widgets = Array.isArray(kids) && kids.length ? kids.map((k) => doc.resolve(k)).filter((k) => k instanceof Dict) : [d];
    const ff = my.Ff || 0;
    let type = my.FT === "Tx" ? "text" : my.FT === "Ch" ? "choice" : my.FT === "Sig" ? "signature" : my.FT === "Btn" ? (ff & (1 << 16) ? "button" : ff & (1 << 15) ? "radio" : "checkbox") : "unknown";
    const onStates = [];
    if (type === "checkbox" || type === "radio") for (const wd of widgets) {
      const ap = doc.resolve(wd.get("AP")), n = ap instanceof Dict ? doc.resolve(ap.get("N")) : null;
      if (n instanceof Dict) for (const k of n.m.keys()) if (k !== "Off" && !onStates.includes(k)) onStates.push(k);
    }
    const opt = doc.resolve(my.Opt);
    const options = Array.isArray(opt) ? opt.map((o) => { o = doc.resolve(o); return Array.isArray(o) ? { value: fieldStr(doc, o[0]), label: fieldStr(doc, o[1]) } : { value: fieldStr(doc, o), label: fieldStr(doc, o) }; }) : [];
    fields.push({ name: name || "(unnamed)", type, value: fieldStr(doc, my.V), options, onStates: onStates.length ? onStates : ["Yes"], multiline: !!(ff & (1 << 12)), combo: !!(ff & (1 << 17)), readOnly: !!(ff & 1),
      maxLen: Number(doc.resolve(d.get("MaxLen"))) || 0, dict: d, widgets });
  };
  const list = doc.resolve(af.get("Fields"));
  if (Array.isArray(list)) for (const r of list) walk(r, null, {});
  return { acroForm: af, fields };
}
// Write new values (Map/obj name → value; checkbox: true/false; radio: on-state name) into the field dicts.
// Returns a copy of the AcroForm dict with NeedAppearances on, ready for buildPDF({ acroForm }).
export function fillForm(doc, form, values) {
  const get = (k) => (values instanceof Map ? values.get(k) : values[k]);
  for (const fd of form.fields) {
    const v = get(fd.name);
    if (v === undefined || fd.readOnly || fd.type === "button" || fd.type === "signature" || fd.type === "unknown") continue;
    if (fd.type === "text" || fd.type === "choice") {
      const s = String(v);
      if (s === fd.value) continue;
      fd.dict.set("V", pdfString(s));
      for (const wd of fd.widgets) wd.delete("AP");
    } else if (fd.type === "checkbox") {
      const on = fd.onStates[0];
      const state = v ? on : "Off";
      fd.dict.set("V", N(state));
      for (const wd of fd.widgets) { const ap = doc.resolve(wd.get("AP")), n = ap instanceof Dict ? doc.resolve(ap.get("N")) : null; const mine = n instanceof Dict ? [...n.m.keys()].find((k) => k !== "Off") : on; wd.set("AS", N(v ? mine || on : "Off")); }
    } else if (fd.type === "radio") {
      const state = v ? String(v) : "Off";
      fd.dict.set("V", N(state));
      for (const wd of fd.widgets) { const ap = doc.resolve(wd.get("AP")), n = ap instanceof Dict ? doc.resolve(ap.get("N")) : null; wd.set("AS", N(n instanceof Dict && n.has(state) ? state : "Off")); }
    }
  }
  const af = new Dict(form.acroForm.m);
  af.set("NeedAppearances", true);
  af.delete("XFA"); // XFA forms would ignore our values
  return af;
}
