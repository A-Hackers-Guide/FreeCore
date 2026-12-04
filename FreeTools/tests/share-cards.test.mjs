// FreeMessenger "Send result" cards for FreeTools (cards.js): result cards
// pass core's validateCard, a route with inputs decodes back to the same
// inputs (ux4.js ?s= links), private tools never carry inputs, oversized
// inputs fall back to the bare tool route, and hostile input is refused.
// Run: node --test tests/share-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCard, cleanRoute, CARD_LIMITS } from "../../core/messenger.js";
import { resultCard, resultRoute, fitsCard, PRIVATE } from "../cards.js";
import { NO_STATE, encodeState, decodeState } from "../ux4.js";
import { TOOLS } from "../registry.js";

const parse = (route) => { const [path, qs = ""] = route.slice(1).split("?"); return { id: path.slice(1), q: Object.fromEntries(new URLSearchParams(qs)) }; };
const tip = { f: [["input|number|Bill#0", "84.50"], ["input|number|People#0", "3"]], g: [1] };

test("a result card with the tool's inputs round-trips", async () => {
  const code = await encodeState(tip);
  const c = resultCard("tip", "Tip & split bill", "Each pays 32.45 (total 97.35)", code);
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.app, "tools");
  assert.equal(c.kind, "result");
  assert.equal(c.title, "Each pays 32.45 (total 97.35)");
  assert.equal(c.subtitle, "Tip & split bill");
  assert.equal(cleanRoute(c.route), c.route);
  const { id, q } = parse(c.route);
  assert.equal(id, "tip");
  assert.ok(TOOLS.some((t) => t.id === id), "routes to a real tool");
  assert.deepEqual(await decodeState(q.s), tip, "inputs come back exactly");
  assert.deepEqual(c.data, { tool: "tip", inputs: true });
});

test("every tool id makes a valid card; private tools never carry inputs", async () => {
  const code = await encodeState(tip);
  for (const t of TOOLS) {
    const c = resultCard(t.id, t.name, "42", code);
    assert.ok(c, t.id);
    assert.deepEqual(validateCard(c), c, t.id);
    const { id, q } = parse(c.route);
    assert.equal(id, t.id);
    if (PRIVATE.has(t.id)) { assert.equal(q.s, undefined, t.id + " leaked inputs"); assert.equal(c.data.inputs, false); }
    else assert.equal(q.s, code, t.id);
  }
  for (const id of NO_STATE) assert.ok(PRIVATE.has(id), id);
  for (const id of ["checkdigit", "ciphers", "jwtsign", "encrypt", "password", "totp", "secretsanta", "secrets", "hash", "filehash", "gps"]) {
    assert.ok(PRIVATE.has(id), id);
    assert.equal(resultRoute(id, code), "#/" + id);
  }
});

test("inputs too long for a card route: the card opens the tool without them", async () => {
  const big = { f: Array.from({ length: 60 }, (_, i) => ["textarea||Text#" + i, Math.random().toString(36).repeat(8)]), g: [] };
  const code = await encodeState(big);
  assert.ok(("#/case?s=" + code).length > CARD_LIMITS.route);
  const c = resultCard("case", "Case converter", "HELLO", code);
  assert.equal(c.route, "#/case");
  assert.equal(c.data.inputs, false);
});

test("result text is plain, trimmed to the title limit; empty results make no card", () => {
  const c = resultCard("numwords", "Numbers to words", "<img src=x onerror=alert(1)>\n‮" + "seven ".repeat(100));
  assert.deepEqual(validateCard(c), c);
  assert.ok(Array.from(c.title).length <= CARD_LIMITS.title && !/[\n‮]/.test(c.title));
  assert.equal(resultCard("tip", "Tip", ""), null);
  assert.equal(resultCard("tip", "Tip", "  \n​ "), null);
  assert.equal(resultCard("tip", "Tip", 42), null);
  assert.ok(resultCard("tip", "Tip", "x".repeat(1e6)), "a huge result is cut before core's 4 KB raw limit");
  assert.ok(fitsCard("x".repeat(120)) && !fitsCard("x".repeat(121)));
  assert.equal(resultCard("tip", "", "1").subtitle, undefined);
});

test("hostile tool ids and state codes are refused", () => {
  for (const id of ["", "Tip", "../tip", "tip/x", "tip?s=1", "#/tip", "javascript:alert(1)", "__proto__", "a b", "x".repeat(41), null, 7, {}])
    assert.equal(resultCard(id, "x", "1", "zAAAA"), null, JSON.stringify(id));
  for (const s of ["", "x", "zAA=", "z%41", "z/../x", "zAA&evil=1", "zAA#x", "j javascript:alert(1)", "a" + "B".repeat(10), "z" + "A".repeat(700), null, 5, {}])
    assert.equal(resultRoute("tip", s), "#/tip", JSON.stringify(s));
});
