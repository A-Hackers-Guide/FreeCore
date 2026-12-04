// Pollen calendar: when each pollen usually flies where you are (a typical
// season by hemisphere and climate band), plus the next days' forecast per
// pollen type grouped by the place's local days. Pure functions
// (unit-tested). Your allergy picks live on this device only
// (localStorage freeweather.allergies).
//
// The typical seasons are broad guidance for temperate climates (Europe,
// North America, temperate Asia and Oceania). Forecast pollen (Open-Meteo /
// CAMS) covers Europe only.

import { localDayNum, localMidnight } from "./tz.js";

// Month intensity 0–3 for the northern temperate zone, January first.
export const SEASONS = {
  alder_pollen: { name: "Alder", group: "Trees", months: [2, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 1] },
  birch_pollen: { name: "Birch", group: "Trees", months: [0, 0, 1, 3, 2, 0, 0, 0, 0, 0, 0, 0] },
  olive_pollen: { name: "Olive", group: "Trees", months: [0, 0, 0, 1, 3, 2, 0, 0, 0, 0, 0, 0], warm: true },
  grass_pollen: { name: "Grass", group: "Grasses", months: [0, 0, 0, 1, 2, 3, 3, 2, 1, 0, 0, 0] },
  mugwort_pollen: { name: "Mugwort", group: "Weeds", months: [0, 0, 0, 0, 0, 0, 2, 3, 1, 0, 0, 0] },
  ragweed_pollen: { name: "Ragweed", group: "Weeds", months: [0, 0, 0, 0, 0, 0, 0, 2, 3, 1, 0, 0] },
};
export const POLLEN_KEYS = Object.keys(SEASONS);

// Calendar for a latitude: southern hemisphere shifted six months; the
// tropics (|lat| < 23.5) don't have these seasons, so it says so.
export function seasonCalendar(lat) {
  const tropics = Math.abs(lat) < 23.5, south = lat < 0;
  const rows = POLLEN_KEYS.map((k) => {
    const s = SEASONS[k];
    const m = south ? [...s.months.slice(6), ...s.months.slice(0, 6)] : [...s.months];
    // Warm-climate pollen (olive) barely flies far from mild winters.
    const scale = s.warm && Math.abs(lat) > 48 ? 0 : 1;
    return { key: k, name: s.name, group: s.group, months: m.map((v) => v * scale) };
  }).filter((r) => r.months.some((v) => v > 0));
  return { rows, tropics, south };
}
// Which pollens are usually in season in a month (0–11).
export const inSeason = (cal, month) => cal.rows.filter((r) => r.months[month] >= 2).map((r) => r.key);

// Daily maximum per pollen type from Open-Meteo air-quality hourly data,
// split at the place's local midnights (`off`: tz.js offset function or
// seconds). → [{ day (unix local midnight), values: { key: max|null } }]
export function dailyPollen(hourly, off = 0, keys = POLLEN_KEYS) {
  if (!hourly?.time?.length) return [];
  const days = new Map();
  hourly.time.forEach((t, i) => {
    const d = localDayNum(t, off);
    let rec = days.get(d);
    if (!rec) days.set(d, (rec = { day: localMidnight(t, off), values: {} }));
    for (const k of keys) {
      const v = hourly[k]?.[i];
      if (v == null) continue;
      rec.values[k] = rec.values[k] == null ? v : Math.max(rec.values[k], v);
    }
  });
  return [...days.values()].map((r) => ({ day: r.day, values: Object.fromEntries(keys.map((k) => [k, r.values[k] ?? null])) }));
}
// The worst of the pollens you're allergic to on a day, given a level
// function (wx.js pollenLevel). → { key, level } or null.
export function worstFor(dayValues, allergies, levelOf) {
  let best = null;
  for (const k of allergies.length ? allergies : POLLEN_KEYS) {
    const v = dayValues[k];
    if (v == null) continue;
    const l = levelOf(k, v).level;
    if (!best || l > best.level) best = { key: k, level: l, value: v };
  }
  return best;
}
