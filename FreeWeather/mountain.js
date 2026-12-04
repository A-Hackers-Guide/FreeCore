// Mountain forecast: temperature, wind and cloud at any height from the
// model's pressure levels (1000–300 hPa: each level's geopotential height,
// temperature, humidity and wind), interpolated to the summit you choose,
// Mountain-Forecast style. Pure functions with no browser or suite imports
// (tested in tests/).

export const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300];
export const LEVEL_VARS = ["temperature", "geopotential_height", "relative_humidity", "wind_speed", "wind_direction"];
export const levelKeys = () => LEVELS.flatMap((p) => LEVEL_VARS.map((v) => `${v}_${p}hPa`));
const STD_LAPSE = 6.5; // K per km, the standard atmosphere

// The vertical profile for hour i: levels sorted from low to high, skipping
// any level without a height or temperature (e.g. under the ground at a
// high place, where models still report values; we drop levels below the
// ground elevation when it's given).
export function profile(hourly, i, ground = null) {
  const out = [];
  for (const p of LEVELS) {
    const z = hourly[`geopotential_height_${p}hPa`]?.[i], t = hourly[`temperature_${p}hPa`]?.[i];
    if (z == null || t == null) continue;
    if (ground != null && z < ground - 50) continue;
    out.push({ p, z, t, rh: hourly[`relative_humidity_${p}hPa`]?.[i] ?? null, ws: hourly[`wind_speed_${p}hPa`]?.[i] ?? null, wd: hourly[`wind_direction_${p}hPa`]?.[i] ?? null });
  }
  return out.sort((a, b) => a.z - b.z);
}

const lerp = (a, b, f) => (a == null || b == null ? (a ?? b) : a + (b - a) * f);
// Wind direction interpolated as a vector (so 350° and 10° average to 0°, not 180°).
function lerpDir(a, sa, b, sb, f) {
  if (a == null || b == null) return a ?? b;
  const r = Math.PI / 180;
  const u = lerp(Math.sin(a * r) * (sa || 1), Math.sin(b * r) * (sb || 1), f), v = lerp(Math.cos(a * r) * (sa || 1), Math.cos(b * r) * (sb || 1), f);
  return ((Math.atan2(u, v) / r) + 360) % 360;
}

// Conditions at height z (m) from a profile. Below the lowest level the
// temperature follows the standard lapse rate; above the top it's clamped.
export function atHeight(prof, z, surface = null) {
  if (!prof.length) return null;
  // A surface point (2 m temperature at the ground) anchors the bottom when given.
  const pts = surface && surface.z != null && surface.t != null && (!prof.length || surface.z < prof[0].z) ? [{ ...surface }, ...prof] : prof;
  if (z <= pts[0].z) {
    const b = pts[0];
    return { z, t: b.t + ((b.z - z) / 1000) * STD_LAPSE, rh: b.rh, ws: b.ws, wd: b.wd, extrapolated: z < b.z - 1 };
  }
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    if (z >= a.z && z <= b.z) {
      const f = (z - a.z) / (b.z - a.z || 1);
      return { z, t: lerp(a.t, b.t, f), rh: lerp(a.rh, b.rh, f), ws: lerp(a.ws, b.ws, f), wd: lerpDir(a.wd, a.ws, b.wd, b.ws, f), extrapolated: false };
    }
  }
  const top = pts[pts.length - 1];
  return { ...top, z, extrapolated: true };
}

// Height (m) where the temperature first crosses 0 °C going up, or null.
export function freezingLevel(prof, surface = null) {
  const pts = surface && surface.t != null && (!prof.length || surface.z < prof[0].z) ? [surface, ...prof] : prof;
  if (!pts.length) return null;
  if (pts[0].t <= 0) return pts[0].z; // already freezing at the bottom
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    if (a.t > 0 && b.t <= 0) return a.z + (b.z - a.z) * (a.t / (a.t - b.t));
  }
  return null;
}
// Relative humidity near saturation means you're probably inside cloud there.
export const inCloud = (rh) => rh != null && rh >= 95;
export const cloudWord = (rh) => (rh == null ? "" : rh >= 95 ? "In cloud" : rh >= 85 ? "Cloud nearby" : rh >= 70 ? "Hazy" : "Clear");
// Convective cloud base above ground (m): ~125 m per °C of dew point spread.
export const cloudBase = (tC, dewC) => (tC == null || dewC == null ? null : Math.max(0, (tC - dewC) * 125));

// Mountain-Forecast-style table: rows for each height, columns every `step`
// hours from `from` for `n` columns. Each cell { t, ws, wd, rh, chill }.
export function heightTable(hourly, heights, from, n, step = 3, { ground = null, surface = null, chill = null } = {}) {
  const cols = [];
  for (let c = 0; c < n; c++) {
    const i = from + c * step;
    if (i >= hourly.time.length) break;
    const prof = profile(hourly, i, ground);
    const sfc = surface ? surface(i) : null;
    cols.push({ t: hourly.time[i], cells: heights.map((z) => { const a = atHeight(prof, z, sfc); return a ? { ...a, chill: chill ? chill(a.t, a.ws) : null } : null; }), fz: freezingLevel(prof, sfc) });
  }
  return cols;
}
// Sensible heights to show: ground → summit in round steps (max ~6 rows).
export function heightsBetween(ground, summit, rows = 5) {
  const lo = Math.max(0, Math.round(ground)), hi = Math.max(lo + 100, Math.round(summit));
  const raw = (hi - lo) / Math.max(1, rows - 1);
  const step = [100, 200, 250, 500, 1000].find((s) => s >= raw) || 1000;
  const out = [hi];
  let z = Math.floor((hi - 1) / step) * step;
  while (z > lo + step * 0.4 && out.length < rows - 1) { out.push(z); z -= step; }
  out.push(lo);
  return out; // high → low, like a mountain
}
