import test from "node:test";
import assert from "node:assert/strict";
import { floodFill, gridToSVG, resizeGrid, mirrorGridH, nearestEmoji, EMOJI_COLORS, FONT_STACKS, FONT_PAIRS, cssForPair, patternSVG, PATTERNS, svgDataUrl, initials, hueFor, avatarSVG, symmetryPoints, makePrompt, PROMPTS } from "../lib/make4.js";

test("pixel grid flood fill", () => {
  const g = ["", "", "#000", "", "#000", "#000", "", "", ""];
  assert.deepEqual(floodFill(g, 3, 3, 0, 0, "#f00"), ["#f00", "#f00", "#000", "#f00", "#000", "#000", "#f00", "#f00", "#f00"]);
  assert.deepEqual(floodFill(g, 3, 3, 1, 1, "#0f0"), ["", "", "#0f0", "", "#0f0", "#0f0", "", "", ""]);
  assert.deepEqual(floodFill(g, 3, 3, 2, 0, "#000"), g);
  assert.deepEqual(g[0], "");
});

test("grid to SVG runs, resize and mirror", () => {
  const svg = gridToSVG(["#f00", "#f00", "", "#00f"], 2, 2, 10);
  assert.ok(svg.includes('width="20" height="20"'));
  assert.ok(svg.includes('<rect x="0" y="0" width="2" height="1" fill="#f00"/>'));
  assert.ok(svg.includes('<rect x="1" y="1" width="1" height="1" fill="#00f"/>'));
  assert.equal((svg.match(/<rect/g) || []).length, 2);
  assert.deepEqual(resizeGrid(["a", "b", "c", "d"], 2, 2, 3, 1), ["a", "b", ""]);
  assert.deepEqual(mirrorGridH(["a", "b", "c", "d"], 2, 2), ["b", "a", "d", "c"]);
});

test("emoji colours", () => {
  assert.equal(nearestEmoji(221, 46, 68), "🟥");
  assert.equal(nearestEmoji(0, 0, 0), "⬛");
  assert.equal(nearestEmoji(255, 255, 255), "⬜");
  assert.ok(EMOJI_COLORS.length >= 50);
});

test("font pairs use known stacks", () => {
  for (const [h, b] of FONT_PAIRS) { assert.ok(FONT_STACKS[h], h); assert.ok(FONT_STACKS[b], b); }
  assert.ok(cssForPair("Didone", "Neo-grotesque").includes("Didot"));
});

test("patterns", () => {
  for (const p of PATTERNS) {
    const s = patternSVG(p, { size: 20 });
    assert.ok(s.startsWith("<svg") && s.endsWith("</svg>") && s.includes('width="20"'), p);
  }
  assert.ok(patternSVG("dots", { fg: "red;evil" }).includes('fill="redevil"'));
  assert.throws(() => patternSVG("nope"));
  assert.ok(svgDataUrl("<svg a=\"1\"/>").startsWith("data:image/svg+xml,"));
});

test("initials avatars", () => {
  assert.equal(initials("john ronald reuel tolkien"), "JT");
  assert.equal(initials("Ada Lovelace"), "AL");
  assert.equal(initials("madonna"), "M");
  assert.equal(initials("  "), "?");
  assert.equal(initials("émile zola"), "ÉZ");
  assert.equal(initials("jane.doe"), "JD");
  assert.equal(hueFor("abc"), hueFor("abc"));
  assert.ok(hueFor("abc") >= 0 && hueFor("abc") < 360);
  const svg = avatarSVG("Ada Lovelace", { size: 100, shape: "square" });
  assert.ok(svg.includes(">AL</text>") && svg.includes('rx="0"'));
});

test("symmetry points", () => {
  const p = symmetryPoints(10, 0, 0, 0, 4, false);
  assert.equal(p.length, 4);
  const r = p.map(([x, y]) => [Math.round(x) || 0, Math.round(y) || 0]);
  assert.deepEqual(r, [[10, 0], [0, 10], [-10, 0], [0, -10]]);
  assert.equal(symmetryPoints(1, 2, 0, 0, 6, true).length, 12);
});

test("writing prompts", () => {
  const p = makePrompt(() => 0);
  assert.equal(p.character, PROMPTS.character[0]);
  assert.equal(makePrompt(() => 0.9999).first, PROMPTS.first[PROMPTS.first.length - 1]);
});
