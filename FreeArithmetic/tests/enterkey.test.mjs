// Pressing Enter on a wrong typed answer used to submit AND dismiss the
// explanation in one go: the answer box's keydown submitted, then the same event
// bubbled to the session's document handler, which saw "answered" and pressed
// Got it (focus only moves to Got it 50 ms later). One Enter = submit; a second,
// separate press = Got it; a held key's auto-repeat does neither.
//   node --test FreeArithmetic/tests/enterkey.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answerBoxEnter, sessionEnter } from "../ui/enterkey.js";

const key = (k, o = {}) => ({ key: k, repeat: false, isComposing: false, keyCode: k === "Enter" ? 13 : 0, timeStamp: 1000, ...o });

test("answer box: Enter submits once, repeats and IME Enter don't, answered box leaves it to the session", () => {
  assert.equal(answerBoxEnter(key("Enter"), false), "submit");
  assert.equal(answerBoxEnter(key("Enter", { repeat: true }), false), "swallow");
  assert.equal(answerBoxEnter(key("Enter", { isComposing: true }), false), "pass");
  assert.equal(answerBoxEnter(key("Enter", { keyCode: 229 }), false), "pass");
  assert.equal(answerBoxEnter(key("Enter"), true), "pass");
  assert.equal(answerBoxEnter(key("a"), false), "pass");
});

test("session: the Enter that submitted does not also press Got it", () => {
  // The submit happened while handling this very event (answeredAt is after its timeStamp).
  assert.equal(sessionEnter(key("Enter", { timeStamp: 1000 }), { answered: true, answeredAt: 1000.4 }), "pass");
  assert.equal(sessionEnter(key("Enter", { timeStamp: 1000 }), { answered: true, answeredAt: 1000 }), "pass");
});

test("session: a second, separate Enter presses Got it; a held key's repeat never does", () => {
  assert.equal(sessionEnter(key("Enter", { timeStamp: 2400 }), { answered: true, answeredAt: 1000.4 }), "advance");
  assert.equal(sessionEnter(key("Enter", { timeStamp: 2400, repeat: true }), { answered: true, answeredAt: 1000.4 }), "swallow");
  // focus already on Got it / Next: its own native activation handles the press
  assert.equal(sessionEnter(key("Enter", { timeStamp: 2400 }), { answered: true, answeredAt: 1000.4, onButton: true }), "pass");
  assert.equal(sessionEnter(key("Enter", { timeStamp: 2400, repeat: true }), { answered: true, answeredAt: 1000.4, onButton: true }), "swallow");
});

test("session: nothing to do before the question is answered or for other keys", () => {
  assert.equal(sessionEnter(key("Enter"), { answered: false }), "pass");
  assert.equal(sessionEnter(key("1"), { answered: true, answeredAt: 1 }), "pass");
});

test("the session and the answer box use these rules and stamp the answer time", () => {
  const sess = readFileSync(new URL("../ui/session.js", import.meta.url), "utf8");
  const q = readFileSync(new URL("../ui/question.js", import.meta.url), "utf8");
  assert.match(sess, /cur\.answered = true;[\s\S]{0,300}cur\.answeredAt = performance\.now\(\)/);
  assert.match(sess, /sessionEnter\(e, \{ answered:/);
  assert.match(q, /answerBoxEnter\(e, input\.readOnly\)/);
  assert.ok(!/onkeydown: \(e\) => \{ if \(e\.key === "Enter"\) \{ e\.preventDefault\(\); submit\(\); \} \}/.test(q), "old unconditional submit is gone");
  assert.ok(readFileSync(new URL("../sw.js", import.meta.url), "utf8").includes('"ui/enterkey.js"'));
});

test("US English: the subject is 'math', not 'maths', in user-facing text", () => {
  const prof = readFileSync(new URL("../ui/profiles.js", import.meta.url), "utf8");
  assert.match(prof, /Pre-K to college: math, science/);
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.ok(app.includes('"Math tools"') && !/\bmaths\b/i.test(app));
  assert.ok(app.includes('boot("math")'), "app id / routes keep `math`");
});
