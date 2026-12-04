// Security regression tests: hostile input to parsers, slow regexes, secrets kept on the device, encryption format.
// Anything that used to hang runs in a worker thread with a time limit, so a regression fails instead of freezing.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import nodeCrypto from "node:crypto";
import { Worker } from "node:worker_threads";

const LIB = new URL("../lib/", import.meta.url).href;
const ROOT = new URL("../", import.meta.url).href;
const src = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fnBody = (file, name) => { const s = src(file); const i = s.indexOf(`export function ${name}(`); assert.ok(i >= 0, name); const j = s.indexOf("\nexport function ", i + 10); return s.slice(i, j < 0 ? undefined : j); };

// Runs `body` (async function source; L = lib folder URL, R = app folder URL) in a worker; resolves
// { ok, v } / { ok: false, e, code } or { timeout: true } when it takes longer than `ms`.
function inWorker(ms, body) {
  return new Promise((resolve) => {
    const w = new Worker(`const { parentPort } = require("node:worker_threads"); const L = ${JSON.stringify(LIB)}, R = ${JSON.stringify(ROOT)};
(async () => { ${body} })().then((v) => parentPort.postMessage({ ok: true, v }), (e) => parentPort.postMessage({ ok: false, e: String((e && e.message) || e), code: e && e.code, name: e && e.name }));`, { eval: true });
    const t = setTimeout(() => { w.terminate(); resolve({ timeout: true }); }, ms);
    w.once("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
    w.once("error", (e) => { clearTimeout(t); resolve({ ok: false, e: String(e.message) }); });
  });
}
const quick = (r, what) => assert.ok(!r.timeout, `${what} took too long (hang / super-linear time)`);

/* ------------------------------------------------------------ prototype pollution */
test("TOML, INI and .env parsing never pollute Object.prototype", async () => {
  const r = await inWorker(8000, `
    const C = await import(L + "dev3.js"); const hits = [];
    const cases = [["toml", '[__proto__]\\npolluted = true'], ["toml", 'a.__proto__.polluted = true'], ["toml", '[a.__proto__]\\npolluted = true'],
      ["toml", '[[__proto__]]\\npolluted = 1'], ["toml", '"__proto__".polluted = true'], ["toml", 'x = { __proto__ = { polluted = true } }'],
      ["toml", 'constructor.prototype.polluted = true'], ["ini", '[__proto__]\\npolluted=1'], ["ini", '__proto__.polluted=1'],
      ["ini", '[constructor]\\nprototype=1'], ["env", '__proto__=1\\npolluted=1']];
    for (const [k, t] of cases) {
      let v; try { v = k === "toml" ? C.parseTOML(t) : k === "ini" ? C.parseINI(t) : C.parseEnv(t); } catch {}
      if (({}).polluted !== undefined || Object.prototype.hasOwnProperty.call(Object.prototype, "polluted")) { hits.push(k + ": " + t); delete Object.prototype.polluted; }
    }
    const t = C.parseTOML('[__proto__]\\nx = 1');
    return { hits, own: Object.prototype.hasOwnProperty.call(t, "__proto__"), protoOk: Object.getPrototypeOf(t) === Object.prototype };`);
  assert.equal(r.ok, true, r.e);
  assert.deepEqual(r.v.hits, []);
  assert.equal(r.v.own, true, "a [__proto__] table is kept as an ordinary key");
  assert.equal(r.v.protoOk, true);
});

test("JSON → CSV and schema generation keep a __proto__ key as data", async () => {
  const { jsonToCSV } = await import("../lib/text.js");
  const { generateSchema } = await import("../lib/jsontools.js");
  const csv = jsonToCSV(JSON.parse('[{"__proto__":"a","b":1}]'));
  assert.match(csv.split(/\r?\n/)[0], /__proto__/);
  const s = generateSchema(JSON.parse('{"__proto__":{"polluted":1},"b":2}'));
  assert.ok(Object.prototype.hasOwnProperty.call(s.properties, "__proto__"));
  assert.equal(Object.getPrototypeOf(s.properties), Object.prototype);
  assert.equal(({}).polluted, undefined);
});

/* ------------------------------------------------------------------------- YAML */
test("YAML: an alias bomb is refused quickly", async () => {
  const lines = ['a: &a ["x","x","x","x","x","x","x","x","x","x"]'];
  for (let i = 1; i < 10; i++) lines.push(`${String.fromCharCode(97 + i)}: &${String.fromCharCode(97 + i)} [${Array(10).fill("*" + String.fromCharCode(96 + i)).join(",")}]`);
  const r = await inWorker(8000, `const Y = await import(L + "yaml.js"); try { Y.parseYAML(${JSON.stringify(lines.join("\n"))}); return "parsed"; } catch (e) { return e.message; }`);
  quick(r, "alias bomb");
  assert.match(r.v, /expand to more than/);
});

test("YAML: anchors named like Object members are just names", async () => {
  const { parseYAML } = await import("../lib/yaml.js");
  assert.throws(() => parseYAML("a: *toString"), /alias|anchor|unknown/i);
  assert.throws(() => parseYAML("a: [*constructor]"), /alias|anchor|unknown/i);
  assert.deepEqual(parseYAML("- &__proto__ 1\n- *__proto__"), [1, 1]);
  assert.equal(({}).polluted, undefined);
});

test("YAML: absurd nesting gives a clean error, not a stack overflow", async () => {
  const { parseYAML, YAMLError } = await import("../lib/yaml.js");
  for (const t of ["[".repeat(50000), "{a: ".repeat(50000), Array.from({ length: 3000 }, (_, i) => " ".repeat(i) + "- ").join("\n") + "x"]) {
    assert.throws(() => parseYAML(t), (e) => e instanceof YAMLError, JSON.stringify(t.slice(0, 20)));
  }
  assert.deepEqual(parseYAML("a: [[1, {b: [2]}]]"), { a: [[1, { b: [2] }]] }); // ordinary nesting still works
});

/* -------------------------------------------------------------------------- ZIP */
async function bombZip() {
  const Z = await import("../lib/zip.js");
  const zip = await Z.makeZip([{ name: "big.txt", data: new Uint8Array(8 << 20) }]);
  const b = new Uint8Array(zip), dv = new DataView(b.buffer);
  // Claim the entry is 100 bytes, in the local header and the central directory.
  dv.setUint32(22, 100, true);
  for (let i = b.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x02014b50) { dv.setUint32(i + 24, 100, true); break; }
  return { Z, b };
}
test("ZIP: an entry that unpacks past its declared size is refused (zip bomb)", async () => {
  const { Z, b } = await bombZip();
  const [e] = Z.readZip(b);
  assert.equal(e.size, 100);
  await assert.rejects(Z.entryData(b, e), /zip bomb/);
});

test("ZIP: entry names can't climb out of the folder", async () => {
  const { safeEntryName, makeZip, readZip } = await import("../lib/zip.js");
  assert.equal(safeEntryName("../../evil.txt"), "evil.txt");
  assert.equal(safeEntryName("/etc/passwd"), "etc/passwd");
  assert.equal(safeEntryName("C:\\Windows\\..\\x.dll"), "Windows/x.dll");
  assert.equal(safeEntryName("a/./b\u0000/../c/"), "a/b/c/");
  assert.equal(safeEntryName("photos/2024/a.jpg"), "photos/2024/a.jpg");
  const z = await makeZip([{ name: "../up.txt", data: new Uint8Array([1]) }]);
  assert.equal(readZip(z)[0].name, "up.txt");
});

/* -------------------------------------------------------------------------- PDF */
test("PDF: a long run of digits or thousands of broken objects scan in linear time", async () => {
  for (const body of ['"1".repeat(400000)', '"1 0 obj [".repeat(60000)', '"1 0 obj <</Length 5>>stream\\n".repeat(40000)']) {
    const r = await inWorker(8000, `const { PDFDoc } = await import(L + "pdf.js"); const t = Date.now();
      try { await PDFDoc.load(new TextEncoder().encode("%PDF-1.4\\n" + ${body})); } catch {} return Date.now() - t;`);
    quick(r, body);
    assert.equal(r.ok, true, r.e);
  }
});

test("PDF: stream inflation is capped", async () => {
  const { inflate } = await import("../lib/pdf.js");
  const bomb = zlib.deflateSync(Buffer.alloc(4 << 20));
  await assert.rejects(inflate(new Uint8Array(bomb), 1 << 20), (e) => e.code === "TOO_BIG");
  assert.equal((await inflate(new Uint8Array(zlib.deflateSync(Buffer.from("hello"))))).length, 5);
});

/* ------------------------------------------------------------------------- EXIF */
test("EXIF: a TIFF with thousands of huge text tags reads quickly", async () => {
  const N = 6000, TEXT = 1 << 20, textAt = 8 + 2 + N * 12 + 4;
  const r = await inWorker(8000, `const { readExif } = await import(L + "exif.js");
    const N = ${N}, TEXT = ${TEXT}, ifd = 8, textAt = ${textAt}; const x = new Uint8Array(textAt + TEXT), dv = new DataView(x.buffer);
    x.set([0x49, 0x49, 42, 0]); dv.setUint32(4, ifd, true); dv.setUint16(ifd, N, true);
    for (let i = 0; i < N; i++) { const o = ifd + 2 + i * 12; dv.setUint16(o, 0x010e, true); dv.setUint16(o + 2, 2, true); dv.setUint32(o + 4, TEXT, true); dv.setUint32(o + 8, textAt, true); }
    x.fill(65, textAt); const e = readExif(x); return String(e.tags.ImageDescription || "").length;`);
  quick(r, "crafted TIFF");
  assert.equal(r.ok, true, r.e);
  assert.ok(r.v > 0 && r.v <= 8192, "text values are capped");
});

/* ------------------------------------------------------------------ share links */
test("share links: oversized values and giant payloads are dropped", async () => {
  const { decodeState, encodeState, MAX_VALUE } = await import("../ux4.js");
  const b64u = (buf) => Buffer.from(buf).toString("base64url");
  // A value far past MAX_VALUE is not put into the tool.
  const big = await decodeState("z" + b64u(zlib.deflateRawSync(JSON.stringify({ f: [["textarea|Text|0", "x".repeat(5 << 20)], ["input|a|0", "ok"]], g: [] }))));
  assert.ok(!big || big.f.every(([, v]) => typeof v !== "string" || v.length <= MAX_VALUE));
  // A payload that inflates to many megabytes is refused outright.
  const many = { f: Array.from({ length: 200000 }, (_, i) => ["input|f" + i + "|0", "v"]), g: [] };
  assert.equal(await decodeState("z" + b64u(zlib.deflateRawSync(JSON.stringify(many)))), null);
  // Ordinary links still round-trip.
  const st = { f: [["input|Name|0", "Ada"], ["input|On|0", true]], g: [1] };
  assert.deepEqual(await decodeState(await encodeState(st)), st);
});

test("recipe: Base64 gunzip / inflate output is capped", async () => {
  const { runRecipe } = await import("../lib/recipe.js");
  const gz = zlib.gzipSync(Buffer.alloc(80 << 20, 0x41)).toString("base64");
  const r = await runRecipe(gz, [{ op: "gunzip" }]);
  assert.equal(r.failed, 0);
  assert.match(r.steps[0].error, /too big/);
  const ok = await runRecipe(zlib.gzipSync(Buffer.from("hi")).toString("base64"), [{ op: "gunzip" }]);
  assert.equal(ok.output, "hi");
});

/* ------------------------------------------------------- slow built-in patterns */
test("built-in parsing stays fast on hostile text", async () => {
  const r = await inWorker(10000, `
    const { parseNum } = await import(L + "numparse.js"); const { countText } = await import(L + "text.js");
    const { csvToSql } = await import(L + "r6dev.js"); const { textToPDF } = await import(L + "pdf3.js");
    const t = {}; let s = Date.now();
    t.num = [parseNum("1".repeat(200000) + "x"), Date.now() - s]; s = Date.now();
    t.count = [countText("a" + "!".repeat(200000) + "x").sentences, Date.now() - s]; s = Date.now();
    t.sql = [csvToSql(Array(20000).fill("n").join(",") + "\\n" + Array(20000).fill("1").join(",")).length > 0, Date.now() - s]; s = Date.now();
    t.pdf = [(await textToPDF("W".repeat(200000))).length > 0, Date.now() - s];
    return t;`);
  quick(r, "built-in parsers");
  assert.equal(r.ok, true, r.e);
  assert.ok(Number.isNaN(r.v.num[0]));
  for (const k of ["num", "count", "sql", "pdf"]) assert.ok(r.v[k][1] < 5000, `${k}: ${r.v[k][1]} ms`);
});

test("randInt refuses impossible ranges instead of looping forever", async () => {
  const r = await inWorker(5000, `const { randInt } = await import(L + "secrets.js"); const out = [];
    for (const n of [NaN, 2 ** 40, Infinity]) { try { randInt(n); out.push("returned"); } catch (e) { out.push(e.name); } }
    out.push(randInt(6) >= 0 && randInt(6) < 6); return out;`);
  quick(r, "randInt");
  assert.deepEqual(r.v, ["RangeError", "RangeError", "RangeError", true]);
});

/* ----------------------------------------------------------------- user regexes */
test("offThread stops a catastrophic user regex and reports it", async () => {
  const { offThread, regexScan } = await import("../lib/guard.js");
  const t = Date.now();
  await assert.rejects(offThread("./guard.js", "regexScan", ["(a+)+$", "", "a".repeat(40) + "b"], { timeout: 500, key: "t1" }), (e) => e.code === "SLOW");
  assert.ok(Date.now() - t < 4000);
  const ok = await offThread("./guard.js", "regexScan", ["\\d+", "g", "a1b22", { rep: "#" }], { key: "t2" });
  assert.deepEqual(ok.matches.map((m) => m.m[0]), ["1", "22"]);
  assert.equal(ok.replaced, "a#b#");
  assert.deepEqual(regexScan("(?<y>\\d{4})", "", "in 2024").matches[0].g, { y: "2024" });
  await assert.rejects(offThread("../app.js", "x", []), /not allowed/i);
});

test("every tool that runs a user-written regex does it off the main thread", () => {
  const uses = { "tools/dev.js": "regexScan", "tools/text.js": "regexScan", "tools/web.js": "regexScan", "tools/code.js": "validateSchema", "tools/q5.js": "jsonPath", "tools/text3.js": "lineOp" };
  for (const [f, fn] of Object.entries(uses)) assert.match(src(f), new RegExp(`offThread\\([^)]*"${fn}"`), f);
  assert.match(src("tools/code.js"), /offThread\("\.\/recipe\.js", "runRecipe"/);
  // The worker and helper are cached for offline use.
  for (const f of ["lib/guard.js", "lib/offthread-worker.js"]) assert.ok(src("sw.js").includes(f), f);
});

/* ---------------------------------------------------------------------- privacy */
test("secret and personal tools stay out of links, history and localStorage", async () => {
  const { NO_STATE } = await import("../ux4.js");
  for (const id of ["password", "encrypt", "jwt", "jwtsign", "totp", "ciphers", "checkdigit", "secretsanta", "networth", "invoice", "resume"]) assert.ok(NO_STATE.has(id), id);
  const cd = fnBody("tools/r6dev.js", "checkdigit");
  assert.doesNotMatch(cd, /keep\(ctx, \{ c:/); assert.match(cd, /forgetPref\?\.\("c"\)/);
  const ci = fnBody("tools/lang4.js", "ciphers");
  assert.doesNotMatch(ci, /keep\(ctx, "text"/); assert.doesNotMatch(ci, /\["key", key\]/); assert.doesNotMatch(ci, /pref\("key"/);
  const jw = fnBody("tools/code.js", "jwtsign");
  assert.doesNotMatch(jw, /Pref\("pay"|pref\("pay"/);
  assert.match(src("app.js"), /forgetPref/);
});

/* -------------------------------------------------------------------- encryption */
test("encryption v2: header is authenticated, version byte 2, PBKDF2-SHA256 at 600,000 iterations", async () => {
  const R = await import("../lib/r7.js");
  assert.equal(R.DEFAULT_ITER, 600000);
  const salt = new Uint8Array(16).fill(1), iv = new Uint8Array(12).fill(2);
  const enc = await R.encryptBytes(new TextEncoder().encode("top secret"), "pw", { salt, iv, iterations: 1000 });
  assert.equal(enc[4], 2);
  const key = nodeCrypto.pbkdf2Sync(Buffer.from("pw"), salt, 1000, 32, "sha256");
  const d = nodeCrypto.createDecipheriv("aes-256-gcm", key, iv);
  d.setAAD(Buffer.from(enc.subarray(0, 37))); d.setAuthTag(Buffer.from(enc.subarray(enc.length - 16)));
  const plain = Buffer.concat([d.update(Buffer.from(enc.subarray(37, enc.length - 16))), d.final()]);
  assert.equal(plain.subarray(2).toString(), "top secret");
  // Changing any header byte (here the version) makes decryption fail with the one generic message.
  const bad = enc.slice(); bad[4] = 1;
  await assert.rejects(R.decryptBytes(bad, "pw"), /Wrong password, or the data was changed or damaged/);
  await assert.rejects(R.decryptBytes(enc, "nope"), /Wrong password, or the data was changed or damaged/);
});

test("encryption: random salt and IV each time; composed and decomposed accents give the same key", async () => {
  const R = await import("../lib/r7.js");
  const a = await R.encryptBytes(new Uint8Array([1]), "x", { iterations: 1000 }), b = await R.encryptBytes(new Uint8Array([1]), "x", { iterations: 1000 });
  assert.notDeepEqual(a.subarray(9, 37), b.subarray(9, 37));
  const enc = await R.encryptBytes(new TextEncoder().encode("hi"), "caf\u00e9", { iterations: 1000 });
  assert.equal(new TextDecoder().decode((await R.decryptBytes(enc, "cafe\u0301")).data), "hi");
});

test("encryption: iteration counts are bounded both ways", async () => {
  const R = await import("../lib/r7.js");
  await assert.rejects(R.encryptBytes(new Uint8Array([1]), "x", { iterations: 5e6 }), /Iterations/);
  await assert.rejects(R.encryptBytes(new Uint8Array([1]), "x", { iterations: 10 }), /Iterations/);
  // A crafted file asking for 3 million iterations is rejected before any key derivation.
  const enc = await R.encryptBytes(new Uint8Array([1]), "x", { iterations: 1000 });
  new DataView(enc.buffer, enc.byteOffset).setUint32(5, 3000000);
  const t = Date.now();
  await assert.rejects(R.decryptBytes(enc, "x"), /damaged/);
  assert.ok(Date.now() - t < 1000);
});

test("encryption: version 1 files (no additional data) still decrypt", async () => {
  const R = await import("../lib/r7.js");
  const salt = nodeCrypto.randomBytes(16), iv = nodeCrypto.randomBytes(12), name = Buffer.from("n.txt");
  const plain = Buffer.concat([Buffer.from([0, name.length]), name, Buffer.from("old file")]);
  const key = nodeCrypto.pbkdf2Sync(Buffer.from("pw"), salt, 1000, 32, "sha256");
  const c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(9); head.set([70, 84, 69, 49, 1]); head.writeUInt32BE(1000, 5);
  const out = await R.decryptBytes(new Uint8Array(Buffer.concat([head, salt, iv, ct])), "pw");
  assert.equal(out.name, "n.txt");
  assert.equal(new TextDecoder().decode(out.data), "old file");
});
