// The hub's Today weather card uses the same units as FreeWeather (and as its
// line in the Today strip): FreeWeather's own °C/°F choice, else the suite's
// Units setting. It used to print the forecast in the units it was saved in
// (°C), next to a strip line in °F.
//   node --test tools/test-hub-weather.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom, fakeIndexedDB } from "./fake-dom.mjs";

installFakeDom({ url: "https://example.test/FreeCore/" });
globalThis.indexedDB = fakeIndexedDB();
globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A saved Tokyo forecast exactly as FreeWeather keeps it (Open-Meteo, metric).
const today = new Date(); today.setHours(0, 0, 0, 0);
const rec = { t: Date.now() - 60e3, v: {
  current_units: { temperature_2m: "°C" }, current: { temperature_2m: 10.6, weather_code: 0 },
  daily_units: { temperature_2m_max: "°C" }, daily: { time: [today.getTime() / 1000], temperature_2m_max: [16.1], temperature_2m_min: [5.4] },
} };
localStorage.setItem("freeweather.places", JSON.stringify([{ id: "tokyo", name: "Tokyo", lat: 35.6895, lon: 139.6917 }]));
localStorage.setItem("freeweather.current", JSON.stringify("tokyo"));
localStorage.setItem("freeweather.units", JSON.stringify({ temp: "f" })); // set in FreeWeather
await new Promise((res, rej) => {
  const r = indexedDB.open("freeweather-offline", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("cache");
  r.onsuccess = () => { const db = r.result; const t = db.transaction("cache", "readwrite"); t.objectStore("cache").put(rec, "fc:35.690,139.692"); t.oncomplete = () => { db.close(); res(); }; t.onerror = rej; };
  r.onerror = rej;
});

let hub;
test("hub loads", async () => {
  hub = await import("../hub.js");
  await wait(150);
  assert.ok(document.body.querySelector("div.apps"));
});

test("weatherUnits: FreeWeather's choice wins, 'auto'/junk follow the suite setting", () => {
  assert.deepEqual(hub.weatherUnits("metric", { temp: "f" }), { temp: "f", wind: "kmh", precip: "mm" });
  assert.deepEqual(hub.weatherUnits("imperial", {}), { temp: "f", wind: "mph", precip: "in" });
  assert.deepEqual(hub.weatherUnits("imperial", { temp: "c", wind: "kn", precip: "auto" }), { temp: "c", wind: "kn", precip: "in" });
  assert.deepEqual(hub.weatherUnits("metric", { temp: "<b>", wind: 5, precip: null }), { temp: "c", wind: "kmh", precip: "mm" });
  assert.deepEqual(hub.weatherUnits(undefined, "junk"), { temp: "c", wind: "kmh", precip: "mm" });
});

test("recTempFn: converts from the saved unit once, rounds like FreeWeather", () => {
  const f = hub.recTempFn(rec.v, "f"), c = hub.recTempFn(rec.v, "c");
  assert.equal(f(10.6), "51"); assert.equal(f(16.1), "61"); assert.equal(f(5.4), "42");
  assert.equal(c(10.6), "11");
  // A forecast saved in °F is not converted again.
  const fv = { current_units: { temperature_2m: "°F" } };
  assert.equal(hub.recTempFn(fv, "f")(51), "51");
  assert.equal(hub.recTempFn(fv, "c")(50), "10");
  assert.equal(f("x"), "–");
});

test("Today weather card shows °F like the strip (51°F · High 61° · Low 42°)", async () => {
  let card = null;
  for (let i = 0; i < 40 && !card; i++) { card = document.body.querySelector("a.today-row.weather"); if (!card) await wait(25); }
  assert.ok(card, "weather card rendered");
  const text = card.textContent;
  assert.match(text, /51°F/);
  assert.match(text, /High 61° · Low 42°/);
  assert.ok(!/°C|11°|High 16°/.test(text), text);
});
