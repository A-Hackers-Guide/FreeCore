import test from "node:test";
import assert from "node:assert/strict";
import { convert, convertAll, CATEGORIES, findUnit } from "../lib/units.js";
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("length, mass, volume", () => {
  near(convert(1, "length", "mi", "km"), 1.609344);
  near(convert(12, "length", "in", "ft"), 1);
  near(convert(1, "mass", "lb", "g"), 453.59237);
  near(convert(1, "volume", "usgal", "l"), 3.785411784);
  near(convert(1, "volume", "ukgal", "usgal"), 1.200949925);
});
test("temperature", () => {
  near(convert(100, "temperature", "c", "f"), 212);
  near(convert(-40, "temperature", "f", "c"), -40);
  near(convert(0, "temperature", "k", "c"), -273.15);
  near(convert(32, "temperature", "f", "k"), 273.15);
  near(convert(491.67, "temperature", "r", "c"), 0);
});
test("fuel economy is inverse", () => {
  near(convert(10, "fuel", "l100", "kmpl"), 10);
  near(convert(30, "fuel", "mpgus", "l100"), 7.84048610, 1e-6);
  near(convert(5, "fuel", "l100", "mpguk"), 56.4961872, 1e-6);
});
test("data, speed, pressure, area, energy", () => {
  assert.equal(convert(1, "data", "GiB", "MiB"), 1024);
  assert.equal(convert(8, "data", "bit", "B"), 1);
  near(convert(100, "speed", "kph", "mph"), 62.1371192);
  near(convert(1, "pressure", "atm", "psi"), 14.6959488);
  near(convert(1, "area", "ac", "m2"), 4046.8564224);
  near(convert(1, "energy", "kWh", "kcal"), 860.420650);
  near(convert(1, "cooking", "cup", "tbsp"), 16);
});
test("round trips for every unit", () => {
  for (const [cat, c] of Object.entries(CATEGORIES)) for (const u of Object.keys(c.units)) near(convert(convert(3.5, cat, u, c.base), cat, c.base, u), 3.5);
  assert.equal(convertAll(1, "length", "m").length, Object.keys(CATEGORIES.length.units).length);
  assert.deepEqual(findUnit("km"), { cat: "length", id: "km" });
});
