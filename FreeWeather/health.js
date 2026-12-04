// Sun & skin: minutes until sunburn by Fitzpatrick skin type and sunscreen,
// a rough vitamin D estimate, and the low-risk hours of the day. Pure
// functions (tested in tests/). The burn model is the standard one: a UV
// index of 1 is 0.025 W/m² of sunburn-weighted UV, and each skin type burns
// after a typical dose (its minimal erythemal dose, MED). Real skin varies,
// so screens round and say so.

export const SKIN = [
  { id: 1, name: "Type I", desc: "Very fair; always burns, never tans", med: 200, color: "#f6dfcf" },
  { id: 2, name: "Type II", desc: "Fair; usually burns, tans with difficulty", med: 250, color: "#eecdb0" },
  { id: 3, name: "Type III", desc: "Medium; sometimes burns, tans gradually", med: 350, color: "#d9a87f" },
  { id: 4, name: "Type IV", desc: "Olive; rarely burns, tans easily", med: 450, color: "#b78058" },
  { id: 5, name: "Type V", desc: "Brown; very rarely burns", med: 600, color: "#8a5a3b" },
  { id: 6, name: "Type VI", desc: "Dark brown or black; almost never burns", med: 1000, color: "#5a3a26" },
];
export const skinById = (id) => SKIN.find((s) => s.id === +id) || SKIN[1];

// Most people apply a third to half the tested amount, so the label SPF
// overstates real protection; use a conservative effective factor.
export const effectiveSpf = (spf) => (!spf || spf <= 1 ? 1 : 1 + (spf - 1) / 3);

// Minutes of unprotected (or SPF-protected) exposure until a just-visible burn.
export function burnMinutes(uv, skin = 2, spf = 1) {
  if (uv == null || uv <= 0.05) return Infinity;
  const med = skinById(skin).med;
  return (med * effectiveSpf(spf)) / (uv * 0.025 * 60);
}
// Over a changing UV curve: minutes from now until the accumulated dose
// reaches one MED, within today's daylight. `start` indexes hourly UV values
// and `frac` is how far into that hour we are; UV is interpolated between
// hours minute by minute. Infinity when it never gets there before sunset.
export function burnFrom(uvHours, start, skin = 2, spf = 1, frac = 0) {
  const med = skinById(skin).med * effectiveSpf(spf);
  let dose = 0;
  for (let m = 0; m < 24 * 60; m++) {
    const x = start + frac + m / 60, a = Math.floor(x);
    if (a + 1 >= uvHours.length) break;
    const u0 = uvHours[a] ?? 0, u1 = uvHours[a + 1] ?? 0, uv = u0 + (u1 - u0) * (x - a);
    if (m > 0 && uv <= 0.05) break; // sunset: tomorrow's sun starts a new day
    dose += Math.max(0, uv) * 0.025 * 60; // J/m² per minute
    if (dose >= med) return m + 1;
  }
  return Infinity;
}
export function burnText(min) {
  if (!isFinite(min) || min > 300) return "Unlikely";
  if (min >= 120) return `${Math.round(min / 60)} h+`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${Math.round((min % 60) / 5) * 5} min`;
  return `${Math.max(5, Math.round(min / 5) * 5)} min`;
}
// Vitamin D: with face, arms and hands uncovered (~25% of skin), about a
// quarter of the time to burn makes a typical daily amount (~1000 IU). Below
// UV 3 the skin makes very little.
export function vitaminDMinutes(uv, skin = 2) {
  if (uv == null || uv < 3) return null;
  return burnMinutes(uv, skin) / 4;
}
// Hours (rows of { t, uv }) when burning would take longer than `minutes`.
export function lowRiskWindows(rows, skin = 2, minutes = 60) {
  const out = []; let cur = null;
  for (const r of rows) {
    const ok = burnMinutes(r.uv, skin) >= minutes;
    if (ok && !cur) cur = { from: r.t, to: r.t + 3600 };
    else if (ok) cur.to = r.t + 3600;
    else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}
export function sunAdvice(uvMax, skin = 2) {
  const m = burnMinutes(uvMax, skin);
  if ((uvMax ?? 0) < 3 || m > 180) return "No sunscreen needed for everyday time outside.";
  if (m > 60) return "Sunscreen for long stretches outdoors, especially at midday.";
  if (m > 25) return "SPF 30+, sunglasses and a hat around midday; seek shade when you can.";
  return "Burns come fast today: SPF 50+, cover up and avoid the midday sun.";
}
