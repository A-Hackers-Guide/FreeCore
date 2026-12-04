// Unit tests for the health & body, mountain, stargazing, solar/energy and
// surf / wind modules. Run: node --test FreeWeather/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { heatIndex, heatWord, windChill, frostbiteMinutes, coldWord, wbgt, wbgtRisk, solarEstimate, pressureSwing, pressureIndex, jointIndex, breathingIndex, hourlyBody } from "../wellness.js";
import { profile, atHeight, freezingLevel, heightTable, heightsBetween, levelKeys, cloudBase, cloudWord } from "../mountain.js";
import { darkness, seeing, transparency, hourScore, skyHours, bestRun } from "../sky.js";
import { toOmAzimuth, pvPower, pvDaily, sunnyWindows, degreeDays, costPerDegreeDay, energyCost, defaultTilt, defaultFacing } from "../energy.js";
import { angleDiff, windKind, surfScore, bestSessions, routeWind, rideWord, outAndBack, boatWarning } from "../surf.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} expected ${b} ± ${tol}, got ${a}`);

/* -------------------------------------------------------------- wellness */
test("heat index matches the NWS table", () => {
  near(heatIndex(32.2, 60), 37.8, 0.6, "90°F / 60% ≈ 100°F");   // NWS chart: 100 °F
  near(heatIndex(35, 70), 51.1, 1.5, "95°F / 70% ≈ 124°F");
  near(heatIndex(26.7, 40), 26.7, 1.2, "80°F / 40% ≈ 80°F");
  near(heatIndex(15, 50), 14, 2, "cool air stays near the temperature");
  assert.equal(heatWord(heatIndex(32.2, 60)).word, "Extreme caution");
  assert.equal(heatWord(heatIndex(35, 70)).word, "Danger");
  assert.equal(heatIndex(null, 50), null);
});
test("wind chill and frostbite follow Environment Canada", () => {
  near(windChill(-20, 30), -32.6, 0.3);
  assert.equal(windChill(15, 40), 15, "no wind chill above 10 °C");
  assert.equal(windChill(-5, 3), -5, "no wind chill in calm air");
  assert.deepEqual(frostbiteMinutes(-35), [10, 30]);
  assert.deepEqual(frostbiteMinutes(-50), [2, 5]);
  assert.equal(frostbiteMinutes(-20), null);
  assert.equal(coldWord(-42).level, 3);
});
test("WBGT estimate and ACSM flags", () => {
  const shade = wbgt({ tC: 30, rh: 50, kmh: 5, solar: 0 });
  near(shade, 28, 1.5, "30 °C / 50 % shade");
  const sun = wbgt({ tC: 30, rh: 50, kmh: 5, solar: 900 });
  assert.ok(sun > shade + 2, "sunshine raises WBGT");
  assert.ok(wbgt({ tC: 30, rh: 50, kmh: 30, solar: 900 }) < sun, "wind lowers it");
  assert.equal(wbgtRisk(33).flag, "black");
  assert.equal(wbgtRisk(25).flag, "yellow");
  assert.equal(wbgtRisk(10).level, 0);
});
test("solar estimate: zero at night, less under cloud", () => {
  assert.equal(solarEstimate(-5, 0), 0);
  const clear = solarEstimate(60, 0);
  near(clear, 758, 5);
  assert.ok(solarEstimate(60, 100) < clear * 0.3);
});
test("pressure swing, migraine, joint and breathing indices", () => {
  const p = Array.from({ length: 48 }, (_, i) => 1015 - (i < 24 ? i * 0.5 : 12)); // drops 12 hPa in a day
  const s = pressureSwing(p, 0, 48, 24);
  assert.ok(s.drop);
  near(s.swing, 12, 0.01);
  const mi = pressureIndex(p);
  assert.equal(mi.score, 100);
  assert.equal(pressureIndex(Array(48).fill(1013)).score, 0);
  const cold = jointIndex({ tC: -5, rh: 95, pressureDrop: 10, precipProb: 80 });
  const mild = jointIndex({ tC: 22, rh: 45, pressureDrop: 0, precipProb: 0 });
  assert.ok(cold.score > 80 && mild.score < 10);
  const smog = breathingIndex({ aqi: 180, pollen: 1, tC: 20, rh: 50 });
  assert.equal(smog.main, "air quality");
  assert.ok(smog.score >= 85);
  const storm = breathingIndex({ aqi: 30, pollen: 3, tC: 24, rh: 60, thunder: true });
  assert.equal(storm.main, "thunderstorms with pollen");
  const winter = breathingIndex({ aqi: 20, tC: -12, rh: 30 });
  assert.equal(winter.main, "cold air");
  assert.equal(breathingIndex({}), null);
});
test("hourlyBody gives heat, WBGT and wind chill per hour", () => {
  const hourly = { time: [0, 3600], temperature_2m: [33, -10], relative_humidity_2m: [55, 70], wind_speed_10m: [5, 25], cloud_cover: [0, 50] };
  const rows = hourlyBody(hourly, 0, 2, () => 50);
  assert.equal(rows.length, 2);
  assert.ok(rows[0].heat > 33 && rows[0].wbgt > 28);
  assert.ok(rows[1].chill < -15);
});

/* -------------------------------------------------------------- mountain */
function levelsHourly() {
  // A standard-ish atmosphere: 15 °C at sea level, −6.5 K/km.
  const z = { 1000: 110, 925: 760, 850: 1460, 700: 3010, 600: 4200, 500: 5570, 400: 7180, 300: 9160 };
  const hourly = { time: [0, 10800] };
  for (const k of levelKeys()) hourly[k] = [];
  for (const [p, h] of Object.entries(z)) {
    for (let i = 0; i < 2; i++) {
      hourly[`geopotential_height_${p}hPa`].push(h);
      hourly[`temperature_${p}hPa`].push(15 - 6.5 * h / 1000 + i);
      hourly[`relative_humidity_${p}hPa`].push(p == 700 ? 98 : 60);
      hourly[`wind_speed_${p}hPa`].push(10 + h / 100);
      hourly[`wind_direction_${p}hPa`].push(p == 850 ? 350 : p == 700 ? 10 : 270);
    }
  }
  return hourly;
}
test("profile, interpolation and freezing level from pressure levels", () => {
  const hy = levelsHourly();
  const prof = profile(hy, 0);
  assert.equal(prof.length, 8);
  assert.ok(prof[0].z < prof[7].z);
  const at = atHeight(prof, 2000);
  near(at.t, 2, 0.1, "2000 m");
  near(at.ws, 30, 0.5);
  // 350° and 10° average to north, not south.
  const mid = atHeight(prof, (1460 + 3010) / 2);
  assert.ok(angleDiff(mid.wd, 0) < 5, "vector wind direction " + mid.wd);
  near(freezingLevel(prof), 2308, 10);
  assert.ok(atHeight(prof, 0).extrapolated);
  near(atHeight(prof, 0).t, 15, 0.1, "standard lapse below the lowest level");
  assert.equal(profile(hy, 0, 2000).length, 5, "levels under the ground are dropped");
  assert.equal(cloudWord(atHeight(prof, 3010).rh), "In cloud");
  assert.equal(cloudBase(20, 12), 1000);
});
test("height table and the heights to show", () => {
  const hy = levelsHourly();
  const hs = heightsBetween(1000, 4000, 5);
  assert.equal(hs[0], 4000); assert.equal(hs.at(-1), 1000);
  assert.ok(hs.every((x, k) => k === 0 || x < hs[k - 1]), "high to low");
  const tab = heightTable(hy, hs, 0, 2, 1, { chill: (t, w) => t - w / 10 });
  assert.equal(tab.length, 2);
  assert.equal(tab[0].cells.length, hs.length);
  assert.ok(tab[1].cells[0].t > tab[0].cells[0].t, "second column is 1 °C warmer");
  assert.ok(tab[0].cells[0].chill < tab[0].cells[0].t);
});

/* ------------------------------------------------------------------ sky */
test("darkness, seeing, transparency and hour scores", () => {
  assert.equal(darkness(10), "day"); assert.equal(darkness(-3), "civil"); assert.equal(darkness(-10), "nautical");
  assert.equal(darkness(-15), "astro"); assert.equal(darkness(-25), "dark");
  assert.equal(seeing(40, 5), 5); assert.equal(seeing(220, 35), 1); assert.equal(seeing(null), null);
  assert.equal(transparency(40, 30000), 5); assert.ok(transparency(98, 4000) <= 2);
  const clear = hourScore({ low: 0, mid: 0, high: 0, dark: "dark", see: 5, transp: 5 });
  assert.equal(clear, 100);
  assert.ok(hourScore({ low: 0, mid: 0, high: 80, dark: "dark", see: 5, transp: 5 }) > hourScore({ low: 80, mid: 0, high: 0, dark: "dark", see: 5, transp: 5 }), "high cloud hurts less than low");
  assert.ok(hourScore({ dark: "dark", moonAlt: 40, moonIllum: 1, see: 5, transp: 5 }) <= 60, "full moon up");
  assert.equal(hourScore({ dark: "day" }), 0);
});
test("skyHours and bestRun", () => {
  const n = 8, hourly = { time: [], cloud_cover_low: [], cloud_cover_mid: [], cloud_cover_high: [], wind_speed_250hPa: [], wind_speed_10m: [], relative_humidity_2m: [] };
  for (let i = 0; i < n; i++) { hourly.time.push(i * 3600); hourly.cloud_cover_low.push(i >= 2 && i <= 5 ? 0 : 90); hourly.cloud_cover_mid.push(0); hourly.cloud_cover_high.push(0); hourly.wind_speed_250hPa.push(50); hourly.wind_speed_10m.push(5); hourly.relative_humidity_2m.push(60); }
  const rows = skyHours(hourly, 0, n, () => -30, () => ({ alt: -10, illum: 0 }));
  assert.equal(rows.length, n);
  const b = bestRun(rows, 60);
  assert.equal(b.from, 2 * 3600); assert.equal(b.to, 6 * 3600); assert.equal(b.len, 4);
  assert.equal(bestRun(rows.map((r) => ({ ...r, score: 10 }))), null);
});

/* --------------------------------------------------------------- energy */
test("panel azimuth, power and daily energy", () => {
  assert.equal(toOmAzimuth(180), 0); assert.equal(toOmAzimuth(90), -90); assert.equal(toOmAzimuth(270), 90); assert.equal(toOmAzimuth(0), 180);
  assert.equal(defaultFacing(-33), 0); assert.equal(defaultFacing(51), 180);
  assert.ok(defaultTilt(51) >= 35 && defaultTilt(51) <= 45);
  near(pvPower(1000, 0, 4, 0), 4 * (1 + -0.004 * (0 + 31.25 - 25)), 0.01, "cold sunny panel");
  assert.ok(pvPower(1000, 35, 4, 14) < pvPower(1000, 5, 4, 14), "heat costs output");
  assert.equal(pvPower(0, 20, 4), 0); assert.equal(pvPower(500, 20, 0), 0);
  const times = Array.from({ length: 48 }, (_, i) => i * 3600);
  const gti = times.map((t) => { const hr = (t / 3600) % 24; return hr >= 6 && hr <= 18 ? Math.sin(((hr - 6) / 12) * Math.PI) * 800 : 0; });
  const days = pvDaily(times, gti, times.map(() => 15), 5, 14, 0);
  assert.equal(days.length, 2);
  assert.ok(days[0].kwh > 15 && days[0].kwh < 30, "≈ 20 kWh for 5 kWp on a clear day: " + days[0].kwh);
  near(days[0].peakT, 12 * 3600, 0);
  const power = gti.map((g) => pvPower(g, 15, 5, 14));
  const w = sunnyWindows(times, power, 0.6, 2);
  assert.equal(w.length, 2);
  assert.ok(w[0].from >= 8 * 3600 && w[0].to <= 17 * 3600);
});
test("degree days and costs", () => {
  const dd = degreeDays([5, 10, 15.5, 20, 25], 15.5, 18);
  assert.equal(dd.hdd, 16); assert.equal(dd.cdd, 9);
  const per = costPerDegreeDay(120, 300);
  near(per, 0.4, 1e-9);
  assert.equal(energyCost(16, per), 6.4);
  assert.equal(costPerDegreeDay(0, 100), null);
  assert.equal(energyCost(10, null), null);
});

/* ------------------------------------------------------------ surf, wind */
test("angles and offshore / onshore wind", () => {
  assert.equal(angleDiff(350, 10), 20); assert.equal(angleDiff(0, 180), 180); assert.equal(angleDiff(90, 90), 0);
  // A west-facing beach (looks out to 270): wind from the east (90) is offshore.
  assert.equal(windKind(90, 20, 270), "offshore");
  assert.equal(windKind(270, 20, 270), "onshore");
  assert.equal(windKind(0, 20, 270), "cross-shore");
  assert.equal(windKind(270, 4, 270), "glassy");
});
test("surf score rewards clean groundswell aimed at the beach", () => {
  const good = surfScore({ height: 1.5, period: 13, swellDir: 270, windFrom: 90, windKmh: 12, facing: 270 });
  const onshore = surfScore({ height: 1.5, period: 13, swellDir: 270, windFrom: 270, windKmh: 30, facing: 270 });
  const blocked = surfScore({ height: 1.5, period: 13, swellDir: 90, windFrom: 90, windKmh: 12, facing: 270 });
  const flat = surfScore({ height: 0.1, period: 6, swellDir: 270, windFrom: 90, windKmh: 5, facing: 270 });
  assert.ok(good.score >= 75, "good " + good.score);
  assert.ok(onshore.score < good.score / 2);
  assert.ok(blocked.score < 10);
  assert.ok(flat.score < 10);
  assert.equal(surfScore({ height: null }), null);
  const unknownBeach = surfScore({ height: 1.5, period: 13, swellDir: 270, windFrom: 90, windKmh: 12 });
  assert.ok(unknownBeach.score > 40, "still scores without a beach direction");
  const ses = bestSessions([{ t: 0, score: 60, day: true }, { t: 3600, score: 70, day: true }, { t: 7200, score: 20, day: true }, { t: 10800, score: 80, day: false }, { t: 14400, score: 80, day: false }]);
  assert.equal(ses.length, 1); assert.equal(ses[0].best, 70); assert.equal(ses[0].to, 7200);
});
test("route wind, out-and-back advice and boat warnings", () => {
  const head = routeWind(0, 20, 0); // riding north into a north wind
  near(head.head, 20, 1e-9); near(head.cross, 0, 1e-9);
  const tail = routeWind(180, 20, 0);
  near(tail.head, -20, 1e-9);
  near(routeWind(90, 20, 0).cross, 20, 1e-9);
  assert.equal(rideWord(30, 0), "Hard headwind"); assert.equal(rideWord(-15, 0), "Tailwind"); assert.equal(rideWord(0, 35), "Strong crosswind");
  assert.equal(outAndBack(180, 20, 0).reverse, true, "tailwind out: go the other way first");
  assert.equal(outAndBack(0, 20, 0).reverse, false);
  assert.equal(boatWarning(10, 15).level, 0);
  assert.equal(boatWarning(45, 55).level, 2);
  assert.equal(boatWarning(70, 80).level, 3);
  assert.equal(boatWarning(95, 110).level, 4);
  assert.equal(boatWarning(15, 32).level, 1, "gusty");
});
test("cold air: heat index and WBGT never read warmer than the air", () => {
  assert.equal(heatIndex(1, 80), 1);
  assert.ok(wbgt({ tC: 1, rh: 80, kmh: 5, solar: 0 }) <= 1);
});
