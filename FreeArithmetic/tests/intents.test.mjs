// Maths skills -> the matching FreeTools tool and, for facts, a FreeGames game.
//   node --test FreeArithmetic/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { skillActions } from "../ui/cards.js";
import { loadArea, skill } from "../engine/curriculum.js";
import { TOOL_SKILLS, GAME_SKILLS } from "../../core/intents.js";

test("skillActions: tool and game links for real maths skills", async () => {
  await loadArea("math");
  for (const id of [...new Set([...Object.values(TOOL_SKILLS), ...Object.values(GAME_SKILLS)])]) assert.ok(skill(id), "skill exists: " + id);
  const slope = skillActions(skill("g8-slope-graph"));
  assert.deepEqual(slope.map((a) => a.id), ["tools:tool"]);
  assert.equal(slope[0].url, "/FreeCore/FreeTools/#/graph");
  assert.equal(slope[0].label, "Graphing calculator");
  const add = skillActions(skill("g2-add-20-all"));
  assert.ok(add.some((a) => a.id === "games:play" && a.url === "/FreeCore/FreeGames/#/game/crosssums"));
  for (const bad of [null, {}, { area: "ela", id: "g8-slope-graph" }, { area: "math", id: "../x" }, { area: "math", id: "" }]) assert.deepEqual(skillActions(bad), []);
});
