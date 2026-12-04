// The hub's Today strip reads ONLY the small fc-summary:<app> records the apps
// publish. Anything on the origin (or a restored backup) can write those, so
// hostile values must render as text, link only inside their own app, and be
// skipped when stale, from the future or malformed.
//   node --test tools/test-hub-today.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom, fakeIndexedDB } from "./fake-dom.mjs";

installFakeDom({ url: "https://example.test/FreeCore/" });
globalThis.indexedDB = fakeIndexedDB();
globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const evil = '<img src=x onerror="alert(1)">';
const now = Date.now();
const put = (app, v) => localStorage.setItem("fc-summary:" + app, typeof v === "string" ? v : JSON.stringify(v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const scripted = () => document.documentElement.all().filter((el) => el.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*javascript:/i.test(value)));

// Normal records for two apps, hostile ones for the rest.
put("notes", { v: 1, at: now - 60e3, items: [{ title: "Dentist", sub: "Today · 15:00", route: "#/calendar/agenda?d=2026-12-04", until: now + 3600e3 }] });
put("music", { v: 1, at: now - 60e3, items: [{ title: "Song " + evil, sub: "Artist", route: "#/now" }] });
put("weather", { v: 1, at: now, items: [{ title: "x", route: "javascript:alert(1)" }] });
put("video", { v: 1, at: now - 30 * 864e5, items: [{ title: "Old film", route: "#/" }] }); // stale
put("books", { v: 1, at: now + 864e5, items: [{ title: "Future book", route: "#/" }] }); // from the future
put("hub", { v: 1, at: now, items: [{ title: "Hub", route: "#/" }] }); // not a summary app
put("messenger", { v: 1, at: now, items: [{ title: "Private chat", route: "#/" }] });

let hub;
test("hub loads with hostile summaries", async () => {
  hub = await import("../hub.js");
  await wait(80);
  assert.ok(document.body.querySelector("div.apps"));
});

test("strip: normal summaries render as links into their own app, hostile ones are skipped", async () => {
  const strip = hub.todayStrip({ now });
  assert.ok(strip, "strip rendered");
  const rows = strip.querySelectorAll("a.today-row");
  assert.deepEqual(rows.map((r) => r.dataset.app), ["notes", "music"]);
  assert.equal(rows[0].getAttribute("href"), "/FreeCore/FreeNotes/#/calendar/agenda?d=2026-12-04");
  assert.equal(rows[1].getAttribute("href"), "/FreeCore/FreeMusic/#/now");
  assert.match(rows[0].textContent, /Dentist/);
  assert.match(rows[1].textContent, /Song <img src=x/, "markup shows as text");
  assert.ok(!rows[1].querySelectorAll("img").length);
  assert.ok(!strip.textContent.includes("Old film") && !strip.textContent.includes("Future book") && !strip.textContent.includes("Private chat"));
  // In the page too, once Today renders.
  await wait(30);
  assert.ok(document.body.querySelector("nav.today-strip"), "strip in the Today section");
  assert.deepEqual(scripted().map((el) => el.outerHTML.slice(0, 120)), []);
});

test("strip: an ended event drops out; nothing valid -> no strip at all", () => {
  assert.deepEqual(hub.todayStrip({ now: now + 7200e3 }).querySelectorAll("a.today-row").map((r) => r.dataset.app), ["music"]);
  for (const v of ["not json", "null", "[]", '{"v":1}', JSON.stringify({ v: 1, at: now, items: [{ title: { html: evil }, route: "#/" }] }),
    JSON.stringify({ v: 1, at: now, items: [{ title: "x", route: "#//evil.example" }] })]) { put("notes", v); put("music", v); }
  assert.equal(hub.todayStrip({ now }), null);
  const realGet = localStorage.getItem;
  localStorage.getItem = () => { throw new Error("denied"); };
  try { assert.equal(hub.todayStrip({ now }), null); } finally { localStorage.getItem = realGet; }
});
