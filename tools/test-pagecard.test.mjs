// "Send this screen" in pick mode (core/messenger.js pageCard): a screen whose
// tab title is just the app's name uses its own heading, never on a home
// screen (a greeting) and never a heading in a sidebar or dialog.
//   node --test tools/test-pagecard.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

const heading = (text, { hidden = false, inSidebar = false } = {}) => ({
  textContent: text,
  closest: () => (inSidebar ? {} : null),
  getClientRects: () => (hidden ? [] : [{}]),
});
function page({ title, hash, heads = [] }) {
  globalThis.location = { hash, hostname: "a-hackers-guide.github.io", origin: "https://a-hackers-guide.github.io", href: "https://a-hackers-guide.github.io/FreeCore/FreeMaps/" + hash };
  globalThis.document = { title, documentElement: { dataset: { app: "maps" } }, querySelectorAll: () => heads };
}
const { pageCard } = await import("../core/messenger.js");

test("a screen titled only with the app name uses its heading", () => {
  page({ title: "FreeMaps", hash: "#/directions", heads: [heading("Directions")] });
  const c = pageCard("maps");
  assert.equal(c.title, "Directions");
  assert.equal(c.subtitle, "FreeMaps");
  assert.equal(c.route, "#/directions");
});

test("a real tab title wins; home screens keep the app name", () => {
  page({ title: "Big Ben · FreeMaps", hash: "#/place/x", heads: [heading("Other")] });
  assert.equal(pageCard("maps").title, "Big Ben");
  page({ title: "FreeMaps", hash: "#/", heads: [heading("Good afternoon")] });
  const home = pageCard("maps");
  assert.equal(home.title, "FreeMaps");
  assert.equal(home.subtitle, undefined);
});

test("hidden or sidebar headings are skipped; text is cleaned", () => {
  page({ title: "FreeMaps", hash: "#/saved", heads: [heading("Menu", { inSidebar: true }), heading("Gone", { hidden: true }), heading("Saved‮ places\n")] });
  const c = pageCard("maps");
  assert.equal(c.title, "Saved places");
  page({ title: "FreeMaps", hash: "#/saved", heads: [] });
  assert.equal(pageCard("maps").title, "FreeMaps");
});
