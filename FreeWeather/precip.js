// What falls from the sky, in words. Pure functions (no browser or suite
// imports, unit-tested): the precipitation TYPE for one forecast hour or one
// day, so spoken and written summaries say "chance of snow" instead of
// "chance of rain" when it's snowing.
//
// Open-Meteo units: rain / precipitation in mm, snowfall in cm. 7 cm of fresh
// snow is about 10 mm of water (Open-Meteo's own rule of thumb).

const FREEZING = new Set([56, 57, 66, 67]);
const snowyCode = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
export const snowWater = (cm) => ((cm || 0) * 10) / 7;

// One hour (or the current block): rain | snow | mix | freezing | thunder | none.
export function hourKind(r) {
  const c = r?.weather_code, p = r?.precipitation ?? 0, t = r?.temperature_2m ?? 5;
  if (c >= 95) return "thunder";
  if (FREEZING.has(c)) return "freezing";
  if (snowyCode(c)) return (r.rain ?? 0) > 0.1 && (r.snowfall ?? 0) > 0 ? "mix" : "snow";
  if (c >= 51) return t <= 0.5 && (r.snowfall ?? 0) > 0 ? "mix" : "rain";
  if (p >= 0.1) return t <= 0 ? "snow" : t <= 2 ? "mix" : "rain";
  return "none";
}

// Hourly kind for "chance of …" wording when nothing is falling yet: the
// code and temperature still say what WOULD fall.
export function hourChanceKind(r) {
  const k = hourKind(r);
  if (k !== "none") return k;
  return (r?.temperature_2m ?? 5) <= 0 ? "snow" : (r?.temperature_2m ?? 5) <= 1.5 ? "mix" : "rain";
}

// One day from the daily block: amounts first, then the day's weather code,
// then the temperatures.
export function dayKind(dl, d) {
  const code = dl?.weather_code?.[d];
  if (FREEZING.has(code)) return "freezing";
  const snowMM = snowWater(dl?.snowfall_sum?.[d]);
  const total = dl?.precipitation_sum?.[d] ?? 0;
  const liquid = dl?.rain_sum?.[d] != null ? dl.rain_sum[d] + Math.max(0, total - dl.rain_sum[d] - snowMM) : Math.max(0, total - snowMM);
  if (snowMM > 0.1 || liquid > 0.1) {
    if (snowMM >= (snowMM + liquid) * 0.75) return "snow";
    if (liquid >= (snowMM + liquid) * 0.75 || snowMM <= 0.1) return code >= 95 ? "thunder" : "rain";
    return "mix";
  }
  if (snowyCode(code)) return "snow";
  if (code >= 95) return "thunder";
  const hi = dl?.temperature_2m_max?.[d];
  if (hi != null && hi <= 0) return "snow";
  if (hi != null && hi <= 2 && (dl?.temperature_2m_min?.[d] ?? 5) <= 0) return "mix";
  return "rain";
}

// "rain", "snow", "rain or snow", "freezing rain", "thunderstorms".
const WORD = { rain: "rain", snow: "snow", mix: "rain or snow", freezing: "freezing rain", thunder: "thunderstorms", none: "rain" };
export const kindWord = (k) => WORD[k] || "rain";
const LABEL = { rain: "Rain", snow: "Snow", mix: "Rain or snow", freezing: "Freezing rain", thunder: "Storms", none: "Rain" };
export const kindLabel = (k) => LABEL[k] || "Rain";
// "40 percent chance of snow" / "40% chance of snow".
export const chanceText = (pct, k, { percentWord = false } = {}) => `${Math.round(pct || 0)}${percentWord ? " percent" : "%"} chance of ${kindWord(k)}`;
