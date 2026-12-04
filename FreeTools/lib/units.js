// Unit conversion tables. Each unit has a factor to the category's base unit
// (value_in_base = value * f), or to/from functions for non-linear scales.
//   convert(100, "temperature", "c", "f") → 212

const lin = (name, f, sym) => ({ name, f, sym });

export const CATEGORIES = {
  length: { name: "Length", base: "m", units: {
    mm: lin("Millimetre", 1e-3, "mm"), cm: lin("Centimetre", 1e-2, "cm"), m: lin("Metre", 1, "m"), km: lin("Kilometre", 1e3, "km"),
    in: lin("Inch", 0.0254, "in"), ft: lin("Foot", 0.3048, "ft"), yd: lin("Yard", 0.9144, "yd"), mi: lin("Mile", 1609.344, "mi"),
    nmi: lin("Nautical mile", 1852, "nmi"), um: lin("Micrometre", 1e-6, "µm"), nm: lin("Nanometre", 1e-9, "nm"),
    au: lin("Astronomical unit", 149597870700, "au"), ly: lin("Light year", 9460730472580800, "ly"), pt: lin("Point (typography)", 0.0254 / 72, "pt"),
  } },
  mass: { name: "Mass", base: "kg", units: {
    mg: lin("Milligram", 1e-6, "mg"), g: lin("Gram", 1e-3, "g"), kg: lin("Kilogram", 1, "kg"), t: lin("Tonne", 1000, "t"),
    oz: lin("Ounce", 0.028349523125, "oz"), lb: lin("Pound", 0.45359237, "lb"), st: lin("Stone", 6.35029318, "st"),
    ton: lin("US ton (short)", 907.18474, "ton"), lton: lin("UK ton (long)", 1016.0469088, "long ton"), ct: lin("Carat", 2e-4, "ct"), ug: lin("Microgram", 1e-9, "µg"),
  } },
  volume: { name: "Volume", base: "l", units: {
    ml: lin("Millilitre", 1e-3, "ml"), cl: lin("Centilitre", 1e-2, "cl"), dl: lin("Decilitre", 0.1, "dl"), l: lin("Litre", 1, "l"), m3: lin("Cubic metre", 1000, "m³"),
    cm3: lin("Cubic centimetre", 1e-3, "cm³"), in3: lin("Cubic inch", 0.016387064, "in³"), ft3: lin("Cubic foot", 28.316846592, "ft³"),
    usgal: lin("US gallon", 3.785411784, "gal (US)"), usqt: lin("US quart", 0.946352946, "qt (US)"), uspt: lin("US pint", 0.473176473, "pt (US)"),
    usfloz: lin("US fluid ounce", 0.0295735295625, "fl oz (US)"), ukgal: lin("UK gallon", 4.54609, "gal (UK)"), ukpt: lin("UK pint", 0.56826125, "pt (UK)"),
    ukfloz: lin("UK fluid ounce", 0.0284130625, "fl oz (UK)"), bbl: lin("Barrel (oil)", 158.987294928, "bbl"),
  } },
  cooking: { name: "Cooking", base: "ml", units: {
    tsp: lin("Teaspoon (US)", 4.92892159375, "tsp"), tbsp: lin("Tablespoon (US)", 14.78676478125, "tbsp"), cup: lin("Cup (US)", 236.5882365, "cup"),
    mcup: lin("Cup (metric)", 250, "cup (metric)"), mtsp: lin("Teaspoon (metric)", 5, "tsp (metric)"), mtbsp: lin("Tablespoon (metric)", 15, "tbsp (metric)"),
    ml: lin("Millilitre", 1, "ml"), l: lin("Litre", 1000, "l"), floz: lin("Fluid ounce (US)", 29.5735295625, "fl oz"),
    pint: lin("Pint (US)", 473.176473, "pt"), quart: lin("Quart (US)", 946.352946, "qt"), stick: lin("Stick of butter (113 g)", 118.29411825, "stick"),
  } },
  temperature: { name: "Temperature", base: "c", units: {
    c: { name: "Celsius", sym: "°C", to: (x) => x, from: (x) => x },
    f: { name: "Fahrenheit", sym: "°F", to: (x) => ((x - 32) * 5) / 9, from: (x) => (x * 9) / 5 + 32 },
    k: { name: "Kelvin", sym: "K", to: (x) => x - 273.15, from: (x) => x + 273.15 },
    r: { name: "Rankine", sym: "°R", to: (x) => ((x - 491.67) * 5) / 9, from: (x) => ((x + 273.15) * 9) / 5 },
  } },
  speed: { name: "Speed", base: "mps", units: {
    mps: lin("Metres per second", 1, "m/s"), kph: lin("Kilometres per hour", 1 / 3.6, "km/h"), mph: lin("Miles per hour", 0.44704, "mph"),
    kn: lin("Knot", 1852 / 3600, "kn"), fps: lin("Feet per second", 0.3048, "ft/s"), mach: lin("Mach (sea level)", 340.29, "Mach"), c: lin("Speed of light", 299792458, "c"),
  } },
  area: { name: "Area", base: "m2", units: {
    mm2: lin("Square millimetre", 1e-6, "mm²"), cm2: lin("Square centimetre", 1e-4, "cm²"), m2: lin("Square metre", 1, "m²"), ha: lin("Hectare", 1e4, "ha"),
    km2: lin("Square kilometre", 1e6, "km²"), in2: lin("Square inch", 0.00064516, "in²"), ft2: lin("Square foot", 0.09290304, "ft²"),
    yd2: lin("Square yard", 0.83612736, "yd²"), ac: lin("Acre", 4046.8564224, "ac"), mi2: lin("Square mile", 2589988.110336, "mi²"),
  } },
  data: { name: "Data", base: "B", units: {
    bit: lin("Bit", 1 / 8, "bit"), B: lin("Byte", 1, "B"), kB: lin("Kilobyte (1000)", 1e3, "kB"), MB: lin("Megabyte (1000²)", 1e6, "MB"),
    GB: lin("Gigabyte (1000³)", 1e9, "GB"), TB: lin("Terabyte (1000⁴)", 1e12, "TB"), PB: lin("Petabyte", 1e15, "PB"),
    KiB: lin("Kibibyte (1024)", 1024, "KiB"), MiB: lin("Mebibyte (1024²)", 1048576, "MiB"), GiB: lin("Gibibyte (1024³)", 1073741824, "GiB"),
    TiB: lin("Tebibyte (1024⁴)", 1099511627776, "TiB"), kbit: lin("Kilobit", 125, "kbit"), Mbit: lin("Megabit", 125000, "Mbit"), Gbit: lin("Gigabit", 1.25e8, "Gbit"),
  } },
  energy: { name: "Energy", base: "J", units: {
    J: lin("Joule", 1, "J"), kJ: lin("Kilojoule", 1e3, "kJ"), cal: lin("Calorie", 4.184, "cal"), kcal: lin("Kilocalorie (food)", 4184, "kcal"),
    Wh: lin("Watt hour", 3600, "Wh"), kWh: lin("Kilowatt hour", 3.6e6, "kWh"), BTU: lin("BTU", 1055.05585262, "BTU"), eV: lin("Electronvolt", 1.602176634e-19, "eV"),
    ftlb: lin("Foot-pound", 1.3558179483314, "ft·lb"), therm: lin("Therm (US)", 105480400, "thm"),
  } },
  power: { name: "Power", base: "W", units: {
    W: lin("Watt", 1, "W"), kW: lin("Kilowatt", 1e3, "kW"), MW: lin("Megawatt", 1e6, "MW"), hp: lin("Horsepower (mechanical)", 745.69987158227, "hp"),
    ps: lin("Horsepower (metric)", 735.49875, "PS"), btuh: lin("BTU per hour", 0.29307107, "BTU/h"),
  } },
  pressure: { name: "Pressure", base: "Pa", units: {
    Pa: lin("Pascal", 1, "Pa"), kPa: lin("Kilopascal", 1e3, "kPa"), MPa: lin("Megapascal", 1e6, "MPa"), bar: lin("Bar", 1e5, "bar"), mbar: lin("Millibar / hPa", 100, "mbar"),
    atm: lin("Atmosphere", 101325, "atm"), psi: lin("Pounds per sq inch", 6894.757293168, "psi"), mmHg: lin("mm of mercury", 133.322387415, "mmHg"),
    inHg: lin("Inches of mercury", 3386.389, "inHg"), torr: lin("Torr", 101325 / 760, "Torr"),
  } },
  time: { name: "Time", base: "s", units: {
    ms: lin("Millisecond", 1e-3, "ms"), s: lin("Second", 1, "s"), min: lin("Minute", 60, "min"), h: lin("Hour", 3600, "h"), d: lin("Day", 86400, "d"),
    wk: lin("Week", 604800, "wk"), mo: lin("Month (average)", 2629746, "mo"), yr: lin("Year (365.2425 d)", 31556952, "yr"), us: lin("Microsecond", 1e-6, "µs"),
  } },
  angle: { name: "Angle", base: "rad", units: {
    deg: lin("Degree", Math.PI / 180, "°"), rad: lin("Radian", 1, "rad"), grad: lin("Gradian", Math.PI / 200, "gon"), turn: lin("Turn", 2 * Math.PI, "turn"),
    arcmin: lin("Arcminute", Math.PI / 10800, "′"), arcsec: lin("Arcsecond", Math.PI / 648000, "″"),
  } },
  // Fuel economy: base is litres per 100 km; distance-per-volume units are inverse.
  fuel: { name: "Fuel economy", base: "l100", units: {
    l100: { name: "Litres per 100 km", sym: "L/100 km", to: (x) => x, from: (x) => x },
    kmpl: { name: "Kilometres per litre", sym: "km/L", to: (x) => 100 / x, from: (x) => 100 / x },
    mpgus: { name: "Miles per gallon (US)", sym: "mpg (US)", to: (x) => 235.214583 / x, from: (x) => 235.214583 / x },
    mpguk: { name: "Miles per gallon (UK)", sym: "mpg (UK)", to: (x) => 282.480936 / x, from: (x) => 282.480936 / x },
  } },
  frequency: { name: "Frequency", base: "Hz", units: {
    Hz: lin("Hertz", 1, "Hz"), kHz: lin("Kilohertz", 1e3, "kHz"), MHz: lin("Megahertz", 1e6, "MHz"), GHz: lin("Gigahertz", 1e9, "GHz"), rpm: lin("Revolutions per minute", 1 / 60, "rpm"),
  } },
};

export function toBase(v, cat, unit) {
  const u = CATEGORIES[cat].units[unit];
  if (!u) throw new Error("Unknown unit " + unit);
  return u.to ? u.to(v) : v * u.f;
}
export function fromBase(v, cat, unit) {
  const u = CATEGORIES[cat].units[unit];
  if (!u) throw new Error("Unknown unit " + unit);
  return u.from ? u.from(v) : v / u.f;
}
export function convert(v, cat, from, to) {
  if (!CATEGORIES[cat]) throw new Error("Unknown category " + cat);
  return fromBase(toBase(Number(v), cat, from), cat, to);
}
// Every unit of a category for one value (for the "all units" table).
export function convertAll(v, cat, from) {
  const base = toBase(Number(v), cat, from);
  return Object.entries(CATEGORIES[cat].units).map(([id, u]) => ({ id, name: u.name, sym: u.sym, value: fromBase(base, cat, id) }));
}
// Find a unit id by a typed symbol or name ("km", "kilometres", "°f", "feet", "ms").
// Exact (case-sensitive) symbols win first, so "ms" is milliseconds, "mm" millimetres,
// "MB" megabytes and "Mbit" megabits; then case-insensitive names, then plurals and
// US spellings ("meters", "liters").
const ALIASES = { feet: "foot", inches: "inch", metres: "metre", meters: "metre", meter: "metre", liter: "litre", liters: "litre", litres: "litre",
  kilometer: "kilometre", kilometers: "kilometre", centimeter: "centimetre", centimeters: "centimetre", millimeter: "millimetre", millimeters: "millimetre",
  milliliter: "millilitre", milliliters: "millilitre", pounds: "pound", lbs: "lb", kilos: "kg", kilo: "kg", secs: "s", sec: "s", seconds: "second", mins: "min",
  minutes: "minute", hours: "hour", hrs: "h", hr: "h", days: "day", weeks: "week", years: "year", celsius: "c", fahrenheit: "f", kelvin: "k",
  "°c": "c", "°f": "f", "ºc": "c", "ºf": "f", mph: "mph", kmh: "kph", "km/h": "kph", kph: "kph", gallons: "us gallon", gallon: "us gallon", gal: "us gallon",
  ounces: "ounce", tons: "tonne", tonnes: "tonne", acres: "acre", hectares: "hectare", miles: "mile", yards: "yard", grams: "gram", kilograms: "kilogram",
  cups: "cup (us)", teaspoons: "teaspoon (us)", tablespoons: "tablespoon (us)", degrees: "degree", radians: "radian" };
export function findUnit(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const entries = Object.entries(CATEGORIES).flatMap(([cat, c]) => Object.entries(c.units).map(([id, u]) => ({ cat, id, u })));
  // 1. exact id or symbol, case-sensitive
  for (const e of entries) if (e.id === raw || e.u.sym === raw) return { cat: e.cat, id: e.id };
  const lower = raw.toLowerCase();
  const tries = [lower, ALIASES[lower], lower.replace(/es$/, ""), lower.replace(/s$/, "")].filter(Boolean);
  for (const t of tries) {
    for (const e of entries) {
      const name = e.u.name.toLowerCase();
      if (e.id.toLowerCase() === t || e.u.sym.toLowerCase() === t || name === t || name.replace(/ \(.*\)/, "") === t) return { cat: e.cat, id: e.id };
    }
  }
  return null;
}
