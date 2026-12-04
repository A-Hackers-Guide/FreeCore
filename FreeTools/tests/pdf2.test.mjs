import test from "node:test";
import assert from "node:assert/strict";
import { PDFDoc, PDFWriter, buildPDF, Dict, Name, Stream, Str, overlayMatrix, visualSize, unpredictPNG, pdfString } from "../lib/pdf.js";
import { toWinAnsi, textWidth, textOps, fillTemplate, stdFont, imageXObject, imageInfo, decodeImage, listImages, readForm, fillForm } from "../lib/pdfx.js";
import { parseTime, formatTime, parseSubs, toSRT, toVTT, toText, shift, stretch, sync, tidy, stripTags } from "../lib/subs.js";

const N = (v) => new Name(v);
const enc = new TextEncoder();
const latin = (u8) => String.fromCharCode(...u8);

// A small PDF: page 1 plain, page 2 rotated 90°, a gray image, a form with a text field, checkbox and radio.
function samplePDF() {
  const w = new PDFWriter();
  const cat = w.alloc(), pages = w.alloc();
  const img = w.add(new Stream(new Dict([["Type", N("XObject")], ["Subtype", N("Image")], ["Width", 2], ["Height", 2], ["ColorSpace", N("DeviceGray")], ["BitsPerComponent", 8]]), new Uint8Array([0, 255, 128, 64])));
  const idx = w.add(new Stream(new Dict([["Type", N("XObject")], ["Subtype", N("Image")], ["Width", 2], ["Height", 1], ["ColorSpace", [N("Indexed"), N("DeviceRGB"), 1, new Str(new Uint8Array([255, 0, 0, 0, 0, 255]))]], ["BitsPerComponent", 1]]), new Uint8Array([0b01000000])));
  const font = w.add(stdFont("Helvetica"));
  const res = w.add(new Dict([["Font", new Dict([["F1", font]])], ["XObject", new Dict([["Im1", img], ["Im2", idx]])]]));
  const c1 = w.add(new Stream(new Dict(), enc.encode("BT /F1 12 Tf 72 720 Td (Hello) Tj ET /Im1 Do")));
  const p1 = w.alloc(), p2 = w.alloc();
  const on = w.add(new Stream(new Dict(), enc.encode(""))), off = w.add(new Stream(new Dict(), enc.encode("")));
  const tx = w.add(new Dict([["Type", N("Annot")], ["Subtype", N("Widget")], ["FT", N("Tx")], ["T", pdfString("name")], ["V", pdfString("old")], ["Rect", [10, 10, 100, 30]], ["P", p1], ["AP", new Dict([["N", on]])]]));
  const cb = w.add(new Dict([["Type", N("Annot")], ["Subtype", N("Widget")], ["FT", N("Btn")], ["T", pdfString("agree")], ["V", N("Off")], ["AS", N("Off")], ["Rect", [10, 40, 20, 50]], ["P", p1], ["AP", new Dict([["N", new Dict([["Yes", on], ["Off", off]])]])]]));
  const radio = w.alloc();
  const r1 = w.add(new Dict([["Type", N("Annot")], ["Subtype", N("Widget")], ["Parent", radio], ["Rect", [10, 60, 20, 70]], ["P", p1], ["AP", new Dict([["N", new Dict([["A", on], ["Off", off]])]])]]));
  const r2 = w.add(new Dict([["Type", N("Annot")], ["Subtype", N("Widget")], ["Parent", radio], ["Rect", [30, 60, 40, 70]], ["P", p1], ["AP", new Dict([["N", new Dict([["B", on], ["Off", off]])]])]]));
  w.set(radio, new Dict([["FT", N("Btn")], ["Ff", 1 << 15], ["T", pdfString("size")], ["Kids", [r1, r2]]]));
  w.set(p1, new Dict([["Type", N("Page")], ["Parent", pages], ["MediaBox", [0, 0, 612, 792]], ["Resources", res], ["Contents", c1], ["Annots", [tx, cb, r1, r2]]]));
  w.set(p2, new Dict([["Type", N("Page")], ["Parent", pages], ["MediaBox", [0, 0, 612, 792]], ["Rotate", 90], ["Resources", res], ["Contents", c1]]));
  w.set(pages, new Dict([["Type", N("Pages")], ["Kids", [p1, p2]], ["Count", 2]]));
  w.set(cat, new Dict([["Type", N("Catalog")], ["Pages", pages], ["AcroForm", new Dict([["Fields", [tx, cb, radio]]])]]));
  return w.build(cat);
}

test("overlay matrix maps visual corners onto the page", () => {
  const box = [0, 0, 612, 792];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  // rot 90: visual is 792 wide x 612 tall; visual top-left (0, 612) shows user (0, 0)
  assert.deepEqual(visualSize(90, box), [792, 612]);
  assert.deepEqual(apply(overlayMatrix(90, box), 0, 612), [0, 0]);
  assert.deepEqual(apply(overlayMatrix(90, box), 0, 0), [612, 0]);
  assert.deepEqual(apply(overlayMatrix(180, box), 0, 0), [612, 792]);
  assert.deepEqual(apply(overlayMatrix(270, box), 0, 0), [0, 792]);
  assert.deepEqual(apply(overlayMatrix(270, box), 792, 612), [612, 0]);
  assert.deepEqual(apply(overlayMatrix(0, [10, 20, 100, 200]), 5, 5), [15, 25]);
});
test("WinAnsi text and Helvetica widths", () => {
  assert.deepEqual([...toWinAnsi("A€é").bytes], [65, 0x80, 0xe9]);
  assert.equal(toWinAnsi("日本").lossy, true);
  assert.equal(textWidth("Hello", 10), (722 + 556 + 222 + 222 + 556) / 100);
  assert.ok(textWidth("Hello", 10, true) > textWidth("Hello", 10));
  assert.match(textOps({ text: "Hi", x: 100, y: 50, size: 10, align: "center" }), /Tm <4869> Tj/);
  assert.equal(fillTemplate("Page {n} of {total}", { n: 3, total: 9 }), "Page 3 of 9");
});
test("PNG predictor with several bytes per pixel", () => {
  // 2 RGB pixels, filter 1 (Sub): second pixel stored as difference
  const data = new Uint8Array([1, 10, 20, 30, 5, 5, 5]);
  assert.deepEqual([...unpredictPNG(data, 2, 3, 8)], [10, 20, 30, 15, 25, 35]);
});
test("stamp overlays survive a round trip", async () => {
  const doc = await PDFDoc.load(samplePDF());
  assert.equal(doc.pages.length, 2);
  const shared = new Stream(new Dict([["Subtype", N("Image")]]), new Uint8Array(3));
  const out = buildPDF(doc.pages.map((_, i) => ({ doc, index: i, overlay: ({ width, height }) => ({ ops: textOps({ text: `Page ${i + 1}`, x: width / 2, y: 20, size: 10, align: "center" }) + `/FTIm Do`, resources: { Font: { FTH: stdFont("Helvetica") }, XObject: { FTIm: shared } } }) })), { title: "T", author: "Ada" });
  const s = latin(out);
  assert.match(s, /\/Author/);
  assert.equal((s.match(/\/BaseFont \/Helvetica/g) || []).length >= 2, true);
  assert.match(s, /q 0 1 -1 0 612 0 cm/); // rotated page 2
  const again = await PDFDoc.load(out);
  assert.equal(again.pages.length, 2);
  const c = again.resolve(again.pages[1].dict.get("Contents"));
  assert.ok(Array.isArray(c) && c.length === 3);
  // the image XObject is shared, not duplicated
  assert.equal((s.match(/\/Subtype \/Image/g) || []).length, 3);
});
test("image xobject with alpha", async () => {
  const st = await imageXObject(new Uint8Array([255, 0, 0, 255, 0, 0, 255, 0]), 2, 1);
  assert.ok(st.dict.get("SMask") instanceof Stream);
  const opaque = await imageXObject(new Uint8Array([1, 2, 3, 255]), 1, 1);
  assert.equal(opaque.dict.get("SMask"), undefined);
});
test("decode and list images", async () => {
  const doc = await PDFDoc.load(samplePDF());
  const imgs = await listImages(doc);
  assert.equal(imgs.length, 2);
  assert.deepEqual(imgs[0].pages, [1, 2]);
  const g = await decodeImage(doc, imgs.find((x) => x.info.cs.kind === "gray").stream);
  assert.deepEqual([...g.rgba.slice(0, 8)], [0, 0, 0, 255, 255, 255, 255, 255]);
  const ix = imgs.find((x) => x.info.cs.kind === "indexed");
  const d = await decodeImage(doc, ix.stream, ix.info);
  assert.deepEqual([...d.rgba], [255, 0, 0, 255, 0, 0, 255, 255]);
  assert.equal((await imageInfo(doc, new Stream(new Dict([["Filter", N("CCITTFaxDecode")], ["ColorSpace", N("DeviceGray")]]), new Uint8Array(0)))).kind, "unsupported");
});
test("fill a form", async () => {
  const doc = await PDFDoc.load(samplePDF());
  const form = readForm(doc);
  assert.deepEqual(form.fields.map((f) => [f.name, f.type]), [["name", "text"], ["agree", "checkbox"], ["size", "radio"]]);
  assert.deepEqual(form.fields[2].onStates, ["A", "B"]);
  const af = fillForm(doc, form, { name: "Grace Hopper", agree: true, size: "B" });
  const out = buildPDF(doc.pages.map((_, i) => ({ doc, index: i })), { acroForm: { doc, value: af } });
  const d2 = await PDFDoc.load(out);
  const f2 = readForm(d2);
  assert.equal(f2.fields[0].value, "Grace Hopper");
  assert.equal(f2.fields[1].value, "Yes");
  assert.equal(f2.fields[2].value, "B");
  assert.equal(f2.acroForm.get("NeedAppearances"), true);
  assert.equal(f2.fields[0].dict.get("AP"), undefined);
  assert.equal(f2.fields[2].widgets[1].get("AS").v, "B");
  assert.equal(f2.fields[2].widgets[0].get("AS").v, "Off");
});

const SRT = "1\n00:00:01,000 --> 00:00:02,500\n<i>Hello</i>\n\n2\n00:00:03,000 --> 00:00:05,000\nWorld\nline two\n";
test("subtitle times", () => {
  assert.equal(parseTime("01:02:03,456"), 3723456);
  assert.equal(parseTime("02:03.5"), 123500);
  assert.equal(parseTime("83.25"), 83250);
  assert.equal(formatTime(3723456), "01:02:03,456");
  assert.equal(formatTime(1500, { sep: "." }), "00:00:01.500");
});
test("SRT ⇄ VTT", () => {
  const p = parseSubs(SRT);
  assert.equal(p.format, "srt"); assert.equal(p.cues.length, 2);
  assert.equal(p.cues[1].text, "World\nline two");
  const vtt = toVTT(p.cues);
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.000 --> 00:00:02\.500\n<i>Hello<\/i>/);
  const back = parseSubs(vtt);
  assert.equal(back.format, "vtt");
  assert.equal(toSRT(back.cues), SRT);
  assert.equal(toText(p.cues), "Hello\nWorld line two\n");
  const v2 = parseSubs("WEBVTT\n\nNOTE hi\n\nintro\n00:01.000 --> 00:02.000 align:start\n<v Bob>Hey</v>\n");
  assert.equal(v2.cues[0].id, "intro"); assert.equal(v2.cues[0].settings, "align:start");
  assert.equal(toSRT(v2.cues), "1\n00:00:01,000 --> 00:00:02,000\nHey\n");
});
test("shift, stretch, sync, tidy", () => {
  const c = parseSubs(SRT).cues;
  assert.equal(shift(c, -1500)[0].start, 0);
  assert.equal(shift(c, 500)[1].end, 5500);
  assert.equal(stretch(c, 2)[1].start, 6000);
  const s = sync(c, 1000, 2000, 3000, 6000);
  assert.equal(s[0].start, 2000); assert.equal(s[1].start, 6000); assert.equal(s[1].end, 10000);
  const t = tidy([{ start: 5000, end: 9000, text: "b" }, { start: 1000, end: 6000, text: "a" }, { start: 7000, end: 8000, text: " " }]);
  assert.deepEqual(t.map((x) => [x.start, x.end]), [[1000, 4999], [5000, 9000]]);
  assert.equal(stripTags("<b>x</b>{\\an8}y"), "xy");
});
