// Trip cost maths (pure, no DOM): fuel or energy for a distance and its price.
export const COST_UNITS = {
  l100: { label: "litres per 100 km", short: "L/100 km", energy: "L", def: 7 },
  mpg: { label: "miles per gallon (US)", short: "mpg", energy: "gal", def: 30 },
  mpgUK: { label: "miles per gallon (UK)", short: "mpg (UK)", energy: "gal", def: 40 },
  kwh100: { label: "kWh per 100 km (electric)", short: "kWh/100 km", energy: "kWh", def: 17 },
  kwhmi: { label: "kWh per mile (electric)", short: "kWh/mi", energy: "kWh", def: 0.28 },
};
const US_GAL = 3.785411784, UK_GAL = 4.54609, MILE = 1609.344;

// Amount of fuel / energy for a distance (metres), in the unit's own energy
// unit (L, US/UK gallons, kWh). null when the numbers don't make sense.
export function energyFor(meters, { unit = "l100", consumption } = {}) {
  const c = +consumption, km = meters / 1000, mi = meters / MILE;
  if (!(c > 0) || !(meters >= 0)) return null;
  switch (unit) {
    case "l100": case "kwh100": return (km * c) / 100;
    case "mpg": case "mpgUK": return mi / c;
    case "kwhmi": return mi * c;
    default: return null;
  }
}
// { amount, energyUnit, cost } — cost null without a price. Shared over riders when people > 1.
export function tripCost(meters, v = {}) {
  const amount = energyFor(meters, v);
  if (amount == null) return null;
  const price = +v.price;
  const cost = price > 0 ? amount * price : null;
  const people = Math.max(1, Math.round(+v.people || 1));
  return { amount, energyUnit: (COST_UNITS[v.unit] || COST_UNITS.l100).energy, cost, each: cost != null && people > 1 ? cost / people : null, people };
}
// "4.2 L · 7.35" style text; currency is just the symbol the user typed.
export function costText(c, currency = "") {
  if (!c) return "";
  const amt = c.amount < 10 ? c.amount.toFixed(1) : Math.round(c.amount).toLocaleString();
  const money = (x) => (currency ? currency + " " : "") + x.toFixed(2);
  return `${amt} ${c.energyUnit}` + (c.cost != null ? ` · ${money(c.cost)}` : "") + (c.each != null ? ` (${money(c.each)} each for ${c.people})` : "");
}
