import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldKey, encodeState, decodeState, summarize, sameState, NO_STATE } from "../ux4.js";

test("fieldKey combines tag, type and label", () => {
  assert.equal(fieldKey({ tag: "input", type: "text", label: "Name" }), "input|text|Name");
  assert.equal(fieldKey({ tag: "textarea", type: "", label: "" }), "textarea||");
  assert.equal(fieldKey({ tag: "select", type: "select-one", label: "x".repeat(80) }), "select|select-one|" + "x".repeat(60));
});

test("state round-trips through the URL encoding", async () => {
  const st = { f: [["input|text|Dividend#0", "1234"], ["textarea||Text#0", "héllo ✓ wörld\nline 2"], ["input|checkbox|Grid#0", true]], g: [1, 0, -1] };
  const code = await encodeState(st);
  assert.match(code, /^[zj][A-Za-z0-9_-]+$/); // URL-safe, no padding
  assert.deepEqual(await decodeState(code), st);
});

test("compression keeps long repetitive input short", async () => {
  const st = { f: [["textarea||Text#0", "the same words again ".repeat(200)]], g: [] };
  const code = await encodeState(st);
  assert.equal(code[0], "z");
  assert.ok(code.length < 300, `length ${code.length}`);
});

test("plain (j) encoding decodes too", async () => {
  const json = JSON.stringify({ f: [["a#0", "1"]], g: [2] });
  const code = "j" + Buffer.from(json).toString("base64url");
  assert.deepEqual(await decodeState(code), { f: [["a#0", "1"]], g: [2] });
});

test("bad or hostile input decodes to null or is filtered", async () => {
  assert.equal(await decodeState(""), null);
  assert.equal(await decodeState("x123"), null);
  assert.equal(await decodeState("z!!!!"), null);
  assert.equal(await decodeState("j" + Buffer.from('{"f":5}').toString("base64url")), null);
  const weird = "j" + Buffer.from(JSON.stringify({ f: [["ok#0", "v"], ["obj#0", { x: 1 }], [1, "n"], ["a#0"]], g: [1, "2", 1.5] })).toString("base64url");
  assert.deepEqual(await decodeState(weird), { f: [["ok#0", "v"]], g: [1] });
});

test("summarize shows the text values briefly", () => {
  assert.equal(summarize({ f: [["a#0", "1234"], ["b#0", "  7 "], ["c#0", true]] }), "1234 · 7");
  assert.equal(summarize({ f: [["c#0", false]] }), "(no text)");
  const long = summarize({ f: [["a#0", "x".repeat(100)]] });
  assert.equal(long, "x".repeat(40) + "…");
});

test("sameState and secret tools", () => {
  assert.ok(sameState({ f: [["a", "1"]], g: [] }, { f: [["a", "1"]], g: [] }));
  assert.ok(!sameState({ f: [["a", "1"]], g: [] }, { f: [["a", "2"]], g: [] }));
  for (const id of ["password", "totp", "jwtsign", "clipboard", "snippets"]) assert.ok(NO_STATE.has(id), id);
});
