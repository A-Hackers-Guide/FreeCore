// Number games -> "Practise sums" in FreeArithmetic.   node --test FreeGames/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { practiceAction } from "../lib/cards.js";
import { GAME_SKILLS } from "../../core/intents.js";

test("practiceAction: Cross Sums / Cage Sums open a skill; other games nothing", () => {
  assert.deepEqual(Object.keys(GAME_SKILLS).sort(), ["cages", "crosssums"]);
  for (const [g, skill] of Object.entries(GAME_SKILLS)) assert.equal(practiceAction(g).url, "/FreeCore/FreeArithmetic/#/skill/" + skill + "?a=math");
  for (const id of ["chess", "sudoku", "", "toString", "__proto__", "x/y", null]) assert.equal(practiceAction(id), null, String(id));
});
