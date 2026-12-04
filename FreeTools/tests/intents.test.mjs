// Maths tools -> "Practice this" in FreeArithmetic.   node --test FreeTools/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { practiceAction } from "../cards.js";
import { TOOLS } from "../registry.js";
import { TOOL_SKILLS } from "../../core/intents.js";

test("practiceAction: every mapped tool opens its skill; others get nothing", () => {
  for (const [tool, skill] of Object.entries(TOOL_SKILLS)) {
    assert.ok(TOOLS.some((t) => t.id === tool), tool);
    assert.equal(practiceAction(tool).url, "/FreeCore/FreeArithmetic/#/skill/" + skill + "?a=math");
  }
  for (const id of ["qr", "zip", "", "../x", "__proto__", "constructor", null, 5]) assert.equal(practiceAction(id), null, String(id));
});
