import test from "node:test";
import assert from "node:assert/strict";
import { PDFDoc, Dict, Name } from "../lib/pdf.js";
import { textToPDF, extractText, pageText, imposeLayout, imposePDF, bookletOrder, cropBoxFor, cropPDF, pageBox, withMetadata, pdfDetails, parseToUnicode, paperName, parsePdfDate, mmul, minv, wrapLine, contentOps, glyphToChar } from "../lib/pdf3.js";
import { detectType, hexRow, parseHexBytes, parseOffset, findBytes, interpret, partName, splitPlan, sortParts, joinedName, joinBytes, bytesToBase64, base64ToBytes, guessEncoding, isUtf8, lineEndings, convertEOL, encodeText, buildTree, byExtension, sameSizeGroups, groupByHash, extMatches } from "../lib/files3.js";

const A = (s) => [...s].map((c) => c.charCodeAt(0));
const pad = (arr, n = 64) => { const u = new Uint8Array(Math.max(n, arr.length)); u.set(arr); return u; };

test("text to PDF round-trips through text extraction", async () => {
  const text = "Hello PDF world\nSecond line with café\n\nThird paragraph";
  const { bytes, pages } = await textToPDF(text, { title: "T" });
  assert.equal(pages, 1);
  const doc = await PDFDoc.load(bytes);
  assert.equal(doc.pages.length, 1);
  assert.equal(doc.info().Title, "T");
  const t = await pageText(doc, 0);
  assert.match(t, /Hello PDF world\nSecond line with café/);
  assert.match(t, /Third paragraph/);
  assert.doesNotMatch(t, /1 \/ 1\n?Hello/);
});
test("text to PDF paginates and wraps", async () => {
  const long = Array.from({ length: 200 }, (_, i) => "Line " + (i + 1)).join("\n");
  const { bytes, pages } = await textToPDF(long, { size: 11 });
  assert.ok(pages >= 3);
  const doc = await PDFDoc.load(bytes);
  assert.equal(doc.pages.length, pages);
  const all = (await extractText(doc)).join("\n");
  assert.match(all, /Line 200/);
  const w = wrapLine("the quick brown fox jumps over the lazy dog", 60, "Helvetica", 12);
  assert.ok(w.length > 2);
  assert.equal(w.join(" ").replace(/\s+/g, " "), "the quick brown fox jumps over the lazy dog");
  assert.ok(wrapLine("x".repeat(100), 50, "Courier", 10).every((l) => l.length <= 8));
});
test("booklet order", () => {
  assert.deepEqual(bookletOrder(8), [8, 1, 2, 7, 6, 3, 4, 5]);
  assert.deepEqual(bookletOrder(4), [4, 1, 2, 3]);
  assert.deepEqual(bookletOrder(5), [0, 1, 2, 0, 0, 3, 4, 5]);
});
test("N-up, booklet and fit layouts build valid PDFs", async () => {
  const { bytes } = await textToPDF(Array.from({ length: 5 }, (_, i) => "Page " + (i + 1)).join("\f"));
  const doc = await PDFDoc.load(bytes);
  assert.equal(doc.pages.length, 5);
  const two = imposeLayout(doc, { mode: "nup", perSheet: 2, paper: "a4" });
  assert.equal(two.length, 3);
  assert.ok(two[0].size[0] > two[0].size[1], "2-up of portrait pages is landscape");
  assert.equal(two[2].cells[1].index, -1);
  const out = await PDFDoc.load(await imposePDF(doc, two));
  assert.equal(out.pages.length, 3);
  const t = await pageText(out, 0);
  assert.match(t, /Page 1/); assert.match(t, /Page 2/);
  assert.equal(imposeLayout(doc, { mode: "nup", perSheet: 4 }).length, 2);
  const book = imposeLayout(doc, { mode: "booklet" });
  assert.equal(book.length, 4);
  assert.deepEqual(book.flatMap((s) => s.cells.map((c) => c.index + 1)), [0, 1, 2, 0, 0, 3, 4, 5]);
  const fit = imposeLayout(doc, { mode: "fit", paper: "letter" });
  assert.equal(fit.length, 5);
  assert.deepEqual(fit[0].size, [612, 792]);
  const fitDoc = await PDFDoc.load(await imposePDF(doc, fit));
  assert.equal(Math.round(fitDoc.pageInfo(0).width), 612);
});
test("matrices", () => {
  const m = [0, 1, -1, 0, 100, 5];
  const r = mmul(m, minv(m));
  [1, 0, 0, 1, 0, 0].forEach((v, i) => assert.ok(Math.abs(r[i] - v) < 1e-9));
});
test("crop sets CropBox and TrimBox", async () => {
  const { bytes } = await textToPDF("a\fb", { paper: "letter" });
  const doc = await PDFDoc.load(bytes);
  assert.deepEqual(cropBoxFor(doc, 0, { top: 10, right: 20, bottom: 30, left: 40 }), [40, 30, 592, 782]);
  assert.equal(cropBoxFor(doc, 0, { top: 400, bottom: 400 }), null);
  const orig = doc.pages.map((_, i) => pageBox(doc, i));
  const out = await PDFDoc.load(cropPDF(doc, { top: 72, right: 0, bottom: 0, left: 0 }, [1], { origBoxes: orig }));
  assert.equal(out.pageInfo(0).height, 792);
  assert.equal(out.pageInfo(1).height, 720);
  const tb = out.resolve(out.pages[1].dict.get("TrimBox"));
  assert.deepEqual(tb, [0, 0, 612, 720]);
  // Rotated page: the visual top is the user-space left edge... after a 90° turn, top → user right? check mapping
  doc.pages[0].dict.set("Rotate", 90);
  assert.deepEqual(cropBoxFor(doc, 0, { top: 10, right: 0, bottom: 0, left: 0 }, [0, 0, 612, 792]), [10, 0, 612, 792]);
});
test("metadata edit and details", async () => {
  const { bytes } = await textToPDF("x", { title: "Old" });
  const doc = await PDFDoc.load(bytes);
  const d = pdfDetails(doc);
  assert.equal(d.pages.length, 1); assert.equal(d.pages[0].name, "A4");
  assert.equal(d.fonts[0].name, "Helvetica"); assert.equal(d.fonts[0].embedded, false);
  assert.equal(d.version, "1.7");
  const out = await PDFDoc.load(withMetadata(doc, { title: "New title", author: "Ann", subject: "", keywords: "a, b" }));
  const inf = out.info();
  assert.equal(inf.Title, "New title"); assert.equal(inf.Author, "Ann"); assert.equal(inf.Keywords, "a, b"); assert.equal(inf.Subject, undefined);
  assert.equal(paperName(612, 792), "Letter"); assert.equal(paperName(842, 595), "A4 landscape"); assert.equal(paperName(100, 100), "");
  assert.equal(parsePdfDate("D:20240131120000+01'00'").toISOString(), "2024-01-31T11:00:00.000Z");
  assert.equal(parsePdfDate("D:2023").getUTCFullYear(), 2023);
});
test("ToUnicode CMap parsing", () => {
  const cmap = `/CIDInit /ProcSet findresource begin
1 begincodespacerange <0000> <FFFF> endcodespacerange
2 beginbfchar <0003> <0020> <0024> <0041> endbfchar
2 beginbfrange <0044> <0046> <0061> <0050> <0051> [<00660069> <0042>] endbfrange
endcmap`;
  const { map, codeLen } = parseToUnicode(cmap);
  assert.equal(codeLen, 2);
  assert.equal(map.get(3), " "); assert.equal(map.get(0x24), "A");
  assert.equal(map.get(0x45), "b"); assert.equal(map.get(0x46), "c");
  assert.equal(map.get(0x50), "fi"); assert.equal(map.get(0x51), "B");
  assert.equal(glyphToChar("uni00E9"), "é"); assert.equal(glyphToChar("fi"), "fi"); assert.equal(glyphToChar("g"), "g");
});
test("content stream tokenizer", () => {
  const ops = [...contentOps(new TextEncoder().encode("BT /F1 12 Tf [(Hi) -250 <0041>] TJ (a\\)b) Tj ET BI /W 1 ID xyz EI q Q"))];
  assert.deepEqual(ops.map((o) => o.op), ["BT", "Tf", "TJ", "Tj", "ET", "q", "Q"]);
  assert.equal(ops[1].args[0].name, "F1");
  assert.equal(ops[2].args[0][1], -250);
  assert.deepEqual([...ops[3].args[0].str], A("a)b"));
});
test("file type detection", () => {
  assert.equal(detectType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), null, "a.png").ext, "png");
  assert.equal(detectType(pad([0xff, 0xd8, 0xff, 0xe0]), null, "a.png").match, false);
  assert.equal(detectType(pad([0xff, 0xd8, 0xff, 0xe0]), null, "a.jpeg").match, true);
  assert.equal(detectType(pad(A("%PDF-1.4\n"))).ext, "pdf");
  assert.equal(detectType(pad(A("PK\x03\x04....readme.txt"))).ext, "zip");
  assert.equal(detectType(pad(A("PK\x03\x04....[Content_Types].xml")), pad(A("PK\x01\x02word/document.xml"))).ext, "docx");
  assert.equal(detectType(pad(A("PK\x03\x04....mimetypeapplication/epub+zip"))).ext, "epub");
  assert.equal(detectType(pad(A("GIF89a"))).ext, "gif");
  assert.equal(detectType(pad(A("RIFF\0\0\0\0WEBPVP8 "))).ext, "webp");
  assert.equal(detectType(pad(A("RIFF\0\0\0\0WAVEfmt "))).ext, "wav");
  assert.equal(detectType(pad(A("ID3\x04\0\0"))).ext, "mp3");
  assert.equal(detectType(pad(A("\0\0\0\x18ftypisom"))).ext, "mp4");
  assert.equal(detectType(pad(A("\0\0\0\x18ftypheic"))).ext, "heic");
  assert.equal(detectType(pad(A("\0\0\0\x18ftypM4A "))).ext, "m4a");
  assert.equal(detectType(pad(A("SQLite format 3\0"))).ext, "sqlite");
  assert.equal(detectType(pad(A("MZ\x90\0"))).ext, "exe");
  assert.equal(detectType(new TextEncoder().encode('{"a": 1}')).ext, "json");
  assert.equal(detectType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")).ext, "svg");
  assert.equal(detectType(new TextEncoder().encode("just some words\n")).ext, "txt");
  assert.equal(detectType(new Uint8Array([1, 2, 3, 0, 0, 7, 200, 9])).name, "Unknown");
  assert.equal(extMatches("txt", "md"), true); assert.equal(extMatches("png", "jpg"), false);
});
test("hex helpers", () => {
  const r = hexRow(new Uint8Array(A("Hi!\n")), 26, 8);
  assert.equal(r.off, "0000001A");
  assert.deepEqual(r.hex, ["48", "69", "21", "0A", "  ", "  ", "  ", "  "]);
  assert.equal(r.ascii, "Hi!.    ");
  assert.deepEqual([...parseHexBytes("48 65 6c")], [0x48, 0x65, 0x6c]);
  assert.deepEqual([...parseHexBytes("0x48,0x65")], [0x48, 0x65]);
  assert.equal(parseHexBytes("4"), null); assert.equal(parseHexBytes("zz"), null);
  assert.equal(parseOffset("0x1A0"), 416); assert.equal(parseOffset("1A0h"), 416); assert.equal(parseOffset("416"), 416); assert.ok(Number.isNaN(parseOffset("q")));
  const hay = new Uint8Array(A("abcABCabc"));
  assert.equal(findBytes(hay, A("ABC")), 3); assert.equal(findBytes(hay, A("abc"), 1), 6); assert.equal(findBytes(hay, A("abc"), 1, true), 3); assert.equal(findBytes(hay, A("x")), -1);
  const iv = interpret(new Uint8Array([0x00, 0x00, 0x80, 0x3f, 0, 0, 0, 0]));
  const f32 = iv.find((x) => x[0] === "float32");
  assert.equal(f32[1], "1");
  assert.equal(iv.find((x) => x[0] === "uint16")[1], "0");
  assert.equal(interpret(new Uint8Array([0xff]))[0][2], "-1");
});
test("split and join", () => {
  assert.equal(partName("movie.mp4", 0), "movie.mp4.001");
  assert.equal(partName("a", 11, 12), "a.012");
  const plan = splitPlan(10, 4);
  assert.deepEqual(plan, [{ start: 0, end: 4 }, { start: 4, end: 8 }, { start: 8, end: 10 }]);
  assert.throws(() => splitPlan(10, 0));
  assert.deepEqual(sortParts(["a.zip.010", "a.zip.002", "a.zip.001"]), ["a.zip.001", "a.zip.002", "a.zip.010"]);
  assert.equal(joinedName("a.zip.001"), "a.zip");
  const data = new Uint8Array(Array.from({ length: 10 }, (_, i) => i * 7));
  const parts = plan.map((p) => data.slice(p.start, p.end));
  assert.deepEqual([...joinBytes(parts)], [...data]);
});
test("base64", () => {
  const b = new Uint8Array([0, 1, 2, 250, 251, 255]);
  const s = bytesToBase64(b);
  assert.equal(s, "AAEC+vv/");
  assert.deepEqual([...base64ToBytes(s).bytes], [...b]);
  assert.deepEqual([...base64ToBytes("AAEC-vv_").bytes], [...b]);
  const d = base64ToBytes("data:image/png;base64,iVBORw0KGgo=");
  assert.equal(d.mime, "image/png"); assert.equal(d.bytes[1], 0x50);
  assert.equal(new TextDecoder().decode(base64ToBytes("data:text/plain,hi%20there").bytes), "hi there");
  assert.throws(() => base64ToBytes("not base64!"));
  assert.equal(bytesToBase64(new Uint8Array(60), 76).split("\n").length, 2);
});
test("encodings and line endings", () => {
  assert.equal(guessEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 65])).encoding, "utf-8");
  assert.equal(guessEncoding(new Uint8Array([0xff, 0xfe, 65, 0])).encoding, "utf-16le");
  assert.equal(guessEncoding(new TextEncoder().encode("héllo")).encoding, "utf-8");
  assert.equal(guessEncoding(new Uint8Array([104, 0xe9, 108, 108, 111])).encoding, "windows-1252");
  assert.equal(guessEncoding(new Uint8Array([104, 0, 105, 0, 33, 0, 32, 0])).encoding, "utf-16le");
  assert.equal(isUtf8(new Uint8Array([0xc3])), false); assert.equal(isUtf8(new Uint8Array([0xc3]), true), true); assert.equal(isUtf8(new Uint8Array([0xc0, 0x80])), false);
  assert.equal(lineEndings("a\r\nb\r\n").label, "CRLF");
  assert.equal(lineEndings("a\nb\r\nc").label, "Mixed (CRLF, LF)");
  assert.equal(convertEOL("a\r\nb\nc\rd", "crlf"), "a\r\nb\r\nc\r\nd");
  assert.equal(convertEOL("a\r\nb", "lf"), "a\nb");
  assert.deepEqual([...encodeText("é", "utf-8", true)], [0xef, 0xbb, 0xbf, 0xc3, 0xa9]);
  assert.deepEqual([...encodeText("A", "utf-16le", true)], [0xff, 0xfe, 65, 0]);
});
test("folder tree and duplicates", () => {
  const files = [{ path: "top/a.txt", size: 10 }, { path: "top/sub/b.jpg", size: 100 }, { path: "top/sub/c.JPG", size: 50 }, { path: "top/d", size: 1 }];
  const t = buildTree(files);
  assert.equal(t.name, "top"); assert.equal(t.size, 161); assert.equal(t.count, 4);
  assert.equal(t.dirs.get("sub").size, 150); assert.equal(t.files.length, 2);
  const e = byExtension(files);
  assert.deepEqual(e[0], { ext: "jpg", size: 150, count: 2 });
  assert.ok(e.some((x) => x.ext === "(none)"));
  assert.deepEqual(sameSizeGroups([5, 3, 5, 0, 0, 3, 9]), [[0, 2], [1, 5]]);
  assert.deepEqual(groupByHash([[0, "x"], [2, "y"], [1, "x"]]), [[0, 1]]);
});
