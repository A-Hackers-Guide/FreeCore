// The hub reads what every app saved (Today view, pins, news, changelog). A
// restored backup can put anything there, so it must render as text and never
// stop the hub loading. Runs hub.js in the small fake DOM.
//   node --test tools/test-hub-security.test.mjs
// FC_ROOT=/old/checkout runs it against older files (see test-security.test.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { installFakeDom, fakeIndexedDB } from "./fake-dom.mjs";

const ROOT = process.env.FC_ROOT ? pathToFileURL(process.env.FC_ROOT.replace(/[\\/]?$/, "/")) : new URL("../", import.meta.url);
installFakeDom({ url: "https://example.test/FreeCore/" });
globalThis.indexedDB = fakeIndexedDB();
const evil = '<img src=x onerror="alert(1)">';
// Hostile values exactly as a restored backup would leave them.
localStorage.setItem("freevideo.resume", JSON.stringify({ a: { title: { html: evil }, pos: 50, dur: 100, at: 2, href: "javascript:alert(2)" }, b: { title: "Plain film", pos: 10, dur: 100, at: 1 } }));
localStorage.setItem("freemusic.session", JSON.stringify({ queue: [{ title: { html: evil }, artist: { onmouseover: "alert(3)" } }], index: 0 }));
localStorage.setItem("freeweather.places", JSON.stringify([{ id: "p", name: { html: evil }, lat: 1, lon: 2 }]));
localStorage.setItem("freeweather.current", '"p"');
localStorage.setItem("freecore.hub.pinned", '"music"');
localStorage.setItem("freecore.hub.order", '{"length":2}');
localStorage.setItem("freecore.hub.newsSeen", "5");
localStorage.setItem("freecore.installBanner", "null");
indexedDB._seed("freenotes", 1, { tasks: [[1, { title: { html: evil }, due: "2000-01-01" }]] });
indexedDB._seed("freeweather-offline", 1, { cache: [["fc:1.000,2.000", { t: Date.now(), v: { current: { temperature_2m: 5, weather_code: 0 } } }]] });
globalThis.fetch = async () => ({ ok: true, json: async () => ({ generated: { html: evil }, entries: [
  { app: "music", date: "2026-12-01", text: { html: evil } },
  { app: "__proto__", date: "2026-12-01", text: "x" },
  { app: "music", date: "2026-12-01", text: "A real change", round: 3 }] }) });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const scripted = () => document.documentElement.all().filter((el) => el.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*javascript:/i.test(value)));

test("hub loads with hostile shared settings and stored records", async () => {
  await import(new URL("hub.js", ROOT)); // must not throw
  await wait(80);
  assert.ok(document.body.querySelector("div.apps"), "app grid rendered");
});

test("Today shows stored titles as text only (no markup, no script links)", async () => {
  await wait(50);
  assert.deepEqual(scripted().map((el) => el.outerHTML.slice(0, 120)), []);
  const today = document.body.querySelector("div.today-grid");
  assert.ok(today && today.textContent.includes("Plain film"), "ordinary records still show");
  assert.ok(!document.body.querySelectorAll("img").some((i) => i.getAttribute("src") === "x"));
});

test("changelog entries are text and only for known apps", async () => {
  location.hash = "#/changelog";
  dispatchHash();
  await wait(80);
  const box = document.body.querySelector("ol.changelog");
  assert.ok(box, "changelog rendered");
  assert.equal(box.children.length, 1);
  assert.match(box.textContent, /A real change/);
  assert.deepEqual(scripted().map((el) => el.outerHTML.slice(0, 120)), []);
});

function dispatchHash() { for (const f of (globalThis.__fakeDom.listeners.hashchange || [])) f({ type: "hashchange" }); }
