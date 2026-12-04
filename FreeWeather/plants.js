// Plant care from the forecast: frost and cold protection, bringing pots in,
// watering, heat and wind. Pure functions (unit-tested). Your plant list is
// kept on this device only (localStorage freeweather.plants) by plants-ui.js.
//
// Temperatures in °C. `cold` = the lowest air temperature a plant takes
// without damage (rough garden guidance). On clear, calm nights leaves and
// the ground run 2–3 °C colder than the air the forecast gives.

export const PLANT_TYPES = [
  { id: "houseplant", name: "Houseplants summering outside", cold: 10, heat: 32 },
  { id: "tomato", name: "Tomatoes, peppers, cucumbers", cold: 8, heat: 35 },
  { id: "tender", name: "Tender annuals (basil, dahlias, begonias)", cold: 5, heat: 34 },
  { id: "seedlings", name: "Seedlings & new plantings", cold: 4, heat: 30 },
  { id: "succulent", name: "Succulents & cacti", cold: 3, heat: 42 },
  { id: "citrus", name: "Citrus & potted Mediterranean plants", cold: 1, heat: 40 },
  { id: "halfhardy", name: "Half-hardy (geraniums, fuchsias)", cold: 0, heat: 34 },
  { id: "blossom", name: "Fruit-tree blossom", cold: -2, heat: 38 },
  { id: "pots", name: "Hardy plants in pots", cold: -5, heat: 34 },
  { id: "hardy", name: "Hardy shrubs & perennials", cold: -12, heat: 38 },
  { id: "lawn", name: "Lawn", cold: -20, heat: 35 },
];
export const typeById = (id) => PLANT_TYPES.find((t) => t.id === id) || PLANT_TYPES[2];
// A saved plant: { id, type, name?, cold?, pot? } → the thresholds to use.
export function plantSpec(p) {
  const t = typeById(p.type);
  return { ...t, ...p, name: p.name || t.name, cold: p.cold != null && isFinite(p.cold) ? +p.cold : t.cold, heat: t.heat, pot: !!p.pot || ["houseplant", "citrus", "pots", "succulent"].includes(t.id) };
}

// Leaf-level low for an hour: clear and calm → colder than the air.
export const leafTemp = (r) => (r.temperature_2m ?? 10) - ((r.cloud_cover ?? 50) < 30 && (r.wind_speed_10m ?? 10) < 10 ? 2.5 : (r.cloud_cover ?? 50) < 60 && (r.wind_speed_10m ?? 10) < 15 ? 1 : 0);

// rows: forecast hours from now ({ t, temperature_2m, cloud_cover,
// wind_speed_10m, wind_gusts_10m, precipitation }); returns one entry per
// plant with the actions that matter, most urgent first.
export function plantCare(rows, plants, { hours = 36 } = {}) {
  const win = rows.slice(0, hours);
  if (!win.length) return [];
  let low = null;
  for (const r of win) { const lt = leafTemp(r); if (!low || lt < low.v) low = { v: lt, t: r.t, air: r.temperature_2m }; }
  const hi = win.reduce((b, r) => (!b || (r.temperature_2m ?? -99) > b.v ? { v: r.temperature_2m ?? -99, t: r.t } : b), null);
  const gust = win.reduce((b, r) => (!b || (r.wind_gusts_10m ?? 0) > b.v ? { v: r.wind_gusts_10m ?? 0, t: r.t } : b), null);
  const rain24 = rows.slice(0, 24).reduce((a, r) => a + (r.precipitation ?? 0), 0);
  const rain48 = rows.slice(0, 48).reduce((a, r) => a + (r.precipitation ?? 0), 0);
  const hot = Math.max(...rows.slice(0, 48).map((r) => r.temperature_2m ?? -99));
  return plants.map((p0) => {
    const p = plantSpec(p0), acts = [];
    const margin = low.v - p.cold;
    if (margin < 0) acts.push({ kind: "cold", level: margin < -3 ? 3 : 2, t: low.t, low: low.v, text: p.pot ? "Bring it indoors or into a shed" : "Cover with fleece before dusk" });
    else if (margin < 2) acts.push({ kind: "cold", level: 1, t: low.t, low: low.v, text: p.pot ? "Move it next to the house, or bring it in" : "Have fleece ready: it'll be close" });
    if (hi.v >= p.heat) acts.push({ kind: "heat", level: 2, t: hi.t, high: hi.v, text: p.pot ? "Move it into shade; water early morning" : "Water deeply early in the day; shade if you can" });
    if (gust.v >= 60) acts.push({ kind: "wind", level: gust.v >= 80 ? 2 : 1, t: gust.t, gust: gust.v, text: p.pot ? "Move tall pots somewhere sheltered" : "Check stakes and ties" });
    // Watering (for everything except the lawn in cold weather).
    if (rain24 >= 5) acts.push({ kind: "water", level: 0, rain: rain24, text: "Skip watering: rain will do it" });
    else if (rain48 < 2 && hot >= 22 && p.id !== "lawn") acts.push({ kind: "water", level: hot >= 28 ? 1 : 0, rain: rain48, text: p.pot ? "Water today: pots dry out fast" : "Water in the evening or early morning" });
    acts.sort((a, b) => b.level - a.level);
    return { plant: p, actions: acts, low: low.v, lowT: low.t, worst: acts.length ? acts[0].level : 0 };
  }).sort((a, b) => b.worst - a.worst);
}
// Does anything need doing soon? (home screen card)
export const needsAction = (care) => care.some((c) => c.worst >= 1);
