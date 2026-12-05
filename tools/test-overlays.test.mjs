// Bottom overlays: toasts must stack above the install / pick banners (which
// publish their reach as --fc-overlay-b), and the install banner must fit any
// screen >= 320 px wide. Both were seen broken on phones: "A new version is
// ready · Reload" printed over "Get <App> as an app", and the banner's How
// button and close x ran off the right edge (left: 50% + translateX(-50%) +
// 100vw, whose transform the slide-in animation replaced).
//   node --test tools/test-overlays.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../core/core.css", import.meta.url), "utf8");
const rule = (sel) => {
  const re = new RegExp("(^|\\n)" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}");
  const m = css.match(re);
  assert.ok(m, "rule " + sel);
  return m[2];
};

test("toasts sit above --fc-overlay-b (install / pick banners)", () => {
  const r = rule(".toasts");
  assert.match(r, /bottom:\s*max\([^;]*var\(--fc-overlay-b, 0px\)/);
  assert.ok(+rule(".toasts").match(/z-index:\s*(\d+)/)[1] > +rule(".install-banner").match(/z-index:\s*(\d+)/)[1]);
  // Inset from both edges: left: 50% + translate gave them only half the screen to lay out in.
  assert.ok(!/left:\s*50%/.test(r) && !/translateX/.test(r), r);
});

test("install banner fits the screen: inset both sides, no 100vw / translate, text column wraps", () => {
  const r = rule(".install-banner");
  assert.ok(!/100vw/.test(r), "no 100vw (counts a desktop scrollbar)");
  assert.ok(!/translateX/.test(r), "no translateX (the slide-in animation's transform replaced it)");
  assert.match(r, /left:\s*max\(10px/);
  assert.match(r, /right:\s*max\(10px/);
  assert.match(r, /max-width:\s*560px/);
  assert.match(rule(".install-banner > .grow"), /min-width:\s*0/);
  assert.match(rule(".install-banner > .grow"), /overflow-wrap:\s*anywhere/);
  assert.match(rule(".install-banner > .btn, .install-banner > .icon-btn"), /flex:\s*none/);
});

test("the install banner keeps --fc-overlay-b current while it is shown (re-wraps on resize)", () => {
  const js = readFileSync(new URL("../core/install.js", import.meta.url), "utf8");
  assert.match(js, /addEventListener\("resize", syncOverlayInset\)/);
  assert.match(js, /removeEventListener\("resize", syncOverlayInset\)/);
  const m = readFileSync(new URL("../core/messenger.js", import.meta.url), "utf8");
  assert.match(m, /querySelectorAll\("\.install-banner, \.fc-pick-banner"\)/);
  assert.match(m, /setProperty\("--fc-overlay-b"/);
});
