// Derived weather insights, all computed on the device from the forecast and
// the 30-year history: precipitation type per hour, thunderstorm risk (CAPE),
// fog and frost risk, snow accumulation, "what to wear" / umbrella /
// sunscreen / allergy advice, the commute card, personality summaries
// (template text, no AI service), frost dates, growing degree days and
// "warmest December day since…" comparisons.
import { T, W, P, S, D, codeLabel, isSnowy, isStorm, tTime, tDay, tempVal, uvInfo, usAqi, pollenLevel, POLLEN, store, localHour } from "./wx.js";
import { hourIndex, dayIndex, nextHours, nowcast } from "./model.js";
import { offsetFn, localHourAt, localMidnight, atLocal } from "./tz.js";
import { hourKind } from "./precip.js";
import { windscreenFrost } from "./roads.js";

/* ------------------------------------------------------ precipitation type */
export const PTYPE = {
  none: { label: "Dry", color: "transparent" },
  rain: { label: "Rain", color: "#2f86e8" },
  snow: { label: "Snow", color: "#9fc8f2" },
  mix: { label: "Rain & snow", color: "#8b7cf0" },
  freezing: { label: "Freezing rain", color: "#d9489e" },
  thunder: { label: "Thunder", color: "#f2b705" },
};
// One source of truth for the type (precip.js, unit-tested).
export const ptype = (r) => hourKind(r);

/* -------------------------------------------------------- thunderstorm risk */
// CAPE (convective available potential energy, J/kg) says how much fuel the
// atmosphere has; storms also need a trigger, so it's paired with rain odds.
export function thunderRisk(fc, hours = 24) {
  const rows = nextHours(fc, hours);
  let worst = { level: 0, cape: 0, t: null };
  for (const r of rows) {
    const cape = r.cape ?? 0, pp = r.precipitation_probability ?? 0;
    let level = cape >= 2500 ? 4 : cape >= 1500 ? 3 : cape >= 500 ? 2 : cape >= 150 ? 1 : 0;
    if (pp < 15) level = Math.min(level, 1);
    if (isStorm(r.weather_code)) level = Math.max(level, 3);
    if (level > worst.level || (level === worst.level && cape > worst.cape)) worst = { level, cape, t: r.t };
  }
  const words = ["Very low", "Low", "Moderate", "High", "Very high"];
  return { ...worst, word: words[worst.level], color: ["#2fb344", "#7cc443", "#e6b800", "#ff8a00", "#e5383b"][worst.level] };
}

/* ------------------------------------------------------------- fog & frost */
export function fogRisk(fc, hours = 24) {
  const rows = nextHours(fc, hours);
  let best = { level: 0, t: null };
  for (const r of rows) {
    const spread = (r.temperature_2m ?? 10) - (r.dew_point_2m ?? 0), wind = r.wind_speed_10m ?? 20;
    let level = 0;
    if (r.visibility != null && r.visibility < 1000) level = 3;
    else if (spread <= 1 && wind < 10 && (r.relative_humidity_2m ?? 0) >= 95) level = 2;
    else if (spread <= 2.5 && wind < 15 && (r.relative_humidity_2m ?? 0) >= 90) level = 1;
    if ([45, 48].includes(r.weather_code)) level = 3;
    if (level > best.level) best = { level, t: r.t, vis: r.visibility };
  }
  return { ...best, word: ["Low", "Possible", "Likely", "Forecast"][best.level], color: ["#2fb344", "#e6b800", "#ff8a00", "#e5383b"][best.level] };
}
// Tonight's frost: air frost at ≤ 0 °C; ground frost likely at ≤ 3 °C under clear, calm skies.
export function frostRisk(fc) {
  const rows = nextHours(fc, 24);
  let min = Infinity, at = null, clear = 0, calm = 0;
  for (const r of rows) if (r.temperature_2m != null && r.temperature_2m < min) { min = r.temperature_2m; at = r.t; clear = r.cloud_cover ?? 50; calm = r.wind_speed_10m ?? 10; }
  if (!isFinite(min)) return { level: 0, word: "None", min: null };
  const level = min <= -2 ? 3 : min <= 0 ? 2 : min <= 3 && clear < 40 && calm < 12 ? 1 : 0;
  return { level, min, t: at, word: ["None", "Ground frost possible", "Frost", "Hard frost"][level], color: ["#2fb344", "#e6b800", "#ff8a00", "#7a4dff"][level] };
}
// Cumulative snowfall over the next hours (cm), for the accumulation graph.
export function snowAccum(fc, hours = 48) {
  const rows = nextHours(fc, hours);
  let acc = 0;
  return rows.map((r) => ({ t: r.t, v: (acc += r.snowfall ?? 0) }));
}

/* ------------------------------------------------------------------ advice */
// Daytime hours (7–21 local) left today, or tomorrow's if today is nearly over.
function dayHours(fc) {
  const off = offsetFn(fc);
  let rows = nextHours(fc, 18).filter((r) => { const hr = localHourAt(r.t, off); return hr >= 7 && hr <= 21; });
  if (rows.length < 3) rows = nextHours(fc, 36).filter((r) => { const hr = localHourAt(r.t, off); return hr >= 7 && hr <= 21; }).slice(-15);
  return rows;
}
export function wearAdvice(fc) {
  const rows = dayHours(fc);
  if (!rows.length) return null;
  const fl = rows.map((r) => r.apparent_temperature).filter((x) => x != null);
  const lo = Math.min(...fl), hi = Math.max(...fl);
  const wetLevel = umbrellaAdvice(fc)?.level ?? 0, wet = wetLevel >= 1;
  const snow = rows.some((r) => ["snow", "mix"].includes(ptype(r)));
  const windy = Math.max(...rows.map((r) => r.wind_gusts_10m ?? 0)) >= 45;
  const uv = Math.max(...rows.map((r) => r.uv_index ?? 0));
  const base = lo <= -10 ? "Heavy winter coat, thermal layers, hat, gloves and a scarf"
    : lo <= 0 ? "Winter coat, hat and gloves"
    : lo <= 8 ? "A warm coat or a jacket over a jumper"
    : lo <= 14 ? "A light jacket or a sweater"
    : lo <= 20 ? "Long sleeves or a light layer"
    : lo <= 26 ? "T-shirt weather" : "Shorts and light, breathable clothes";
  const extra = [];
  if (hi - lo >= 9) extra.push(`dress in layers (feels like ${T(lo)} to ${T(hi)})`);
  if (snow) extra.push("waterproof boots");
  else if (wet) extra.push(windy ? "a hooded waterproof (too windy for an umbrella)" : wetLevel >= 2 ? "a waterproof or umbrella" : "a compact umbrella, just in case");
  if (uv >= 6) extra.push("sunglasses and a hat");
  if (windy && !wet) extra.push("something windproof");
  return { text: base + (extra.length ? ", plus " + extra.join(", ") : "") + ".", lo, hi };
}
export function umbrellaAdvice(fc) {
  const rows = dayHours(fc);
  if (!rows.length) return null;
  const pp = Math.max(...rows.map((r) => r.precipitation_probability ?? 0));
  const sum = rows.reduce((a, r) => a + (r.precipitation ?? 0), 0);
  const first = rows.find((r) => (r.precipitation_probability ?? 0) >= 40 && (r.precipitation ?? 0) > 0);
  const gust = Math.max(...rows.map((r) => r.wind_gusts_10m ?? 0));
  const nc = nowcast(fc);
  if (pp >= 60 || sum >= 1) return { level: 2, word: "Yes", text: `${pp}% chance, about ${P(sum)}${first ? ` from around ${tTime(first.t, fc.timezone)}` : ""}.${gust >= 50 ? " Gusty: a sturdy one." : ""}${nc ? " " + nc : ""}` };
  if (pp >= 30) return { level: 1, word: "Maybe", text: `${pp}% chance of a shower${first ? ` around ${tTime(first.t, fc.timezone)}` : ""}. A compact one won't hurt.` };
  return { level: 0, word: "No", text: pp >= 10 ? `Only a ${pp}% chance of rain.` : "Dry all day." };
}
export function sunscreenAdvice(fc) {
  const d = dayIndex(fc), max = fc.daily.uv_index_max[d] ?? 0, tz = fc.timezone;
  const day0 = fc.daily.time[d], day1 = fc.daily.time[d + 1] || day0 + 86400;
  const hrs = fc.hourly.time.map((t, i) => [t, fc.hourly.uv_index[i]]).filter(([t, v]) => t >= day0 && t < day1 && v >= 3);
  const u = uvInfo(max);
  if (max < 3) return { level: 0, word: "Not needed", text: `UV peaks at ${Math.round(max)} (${u.label.toLowerCase()}).`, color: u.color };
  const win = hrs.length ? ` UV 3+ from ${tTime(hrs[0][0], tz)} to ${tTime(hrs.at(-1)[0] + 3600, tz)}.` : "";
  return { level: max >= 8 ? 2 : 1, word: max >= 8 ? "SPF 50+" : max >= 6 ? "SPF 30+" : "SPF 15+", text: `UV up to ${Math.round(max)} (${u.label.toLowerCase()}).${win} ${u.advice || ""}`, color: u.color };
}
export function allergyAdvice(aq) {
  if (!aq || !aq.current) return null;
  const c = aq.current;
  const keys = Object.keys(POLLEN).filter((k) => c[k] != null);
  const a = usAqi(c.us_aqi);
  if (!keys.length) return { level: a.level >= 3 ? 2 : 0, word: a.level >= 3 ? "Air: " + a.label : "Air " + a.label.toLowerCase(), text: `US AQI ${c.us_aqi ?? "–"}. Pollen forecasts cover Europe only.`, color: a.color };
  const lv = keys.map((k) => ({ k, ...pollenLevel(k, c[k]) })).sort((x, y) => y.level - x.level);
  const top = lv[0];
  const word = top.level >= 3 ? "High pollen" : top.level === 2 ? "Some pollen" : "Low pollen";
  const names = lv.filter((x) => x.level >= 2).map((x) => POLLEN[x.k][0].toLowerCase());
  return { level: top.level >= 3 ? 2 : top.level === 2 ? 1 : 0, word, color: top.color,
    text: (names.length ? `Mainly ${names.join(", ")}. ` : "") + (top.level >= 3 ? "Keep windows shut, shower after being outside, take antihistamines early. " : "") + `Air quality ${a.label.toLowerCase()} (AQI ${c.us_aqi ?? "–"}).` };
}

/* ---------------------------------------------------------------- commute */
// Commute settings: { on, out: "08:00", back: "17:30", days: [1..5], mode,
// from: place id | null (null = the place you're looking at), to: place id |
// null (no second place), dur: journey minutes }.
export const commute = () => ({ from: null, to: null, dur: 30, ...store.get("commute", { on: false, out: "08:00", back: "17:30", days: [1, 2, 3, 4, 5], mode: "walk" }) });
const hm = (s) => { const [a, b] = String(s || "0:0").split(":").map(Number); return (a || 0) * 3600 + (b || 0) * 60; };
// Next outbound / return trips with the weather then and a better leave time
// if one exists. With `work` (the second place's forecast) the trip out
// leaves from `fc` and arrives at `work` `dur` minutes later; the trip back
// leaves from `work`. Morning trips by car also get a windscreen frost check.
export function commutePlan(fc, c = commute(), { work = null } = {}) {
  if (!c.on) return [];
  const off = offsetFn(fc), now = Date.now() / 1000;
  const localMid = localMidnight(now, off); // place's local midnight (unix), DST-aware
  const trips = [];
  for (let k = 0; k < 3 && trips.length < 2; k++) {
    const mid = k ? localMidnight(localMid + k * 86400 + 7200, off) : localMid, dow = new Date((mid + off(mid) + 43200) * 1000).getUTCDay();
    if (!(c.days || []).includes(dow)) continue;
    for (const [kind, s] of [["out", c.out], ["back", c.back]]) {
      const t = atLocal(mid, hm(s) / 3600, off);
      if (t > now - 600 && trips.length < 2) trips.push({ kind, t });
    }
  }
  const dur = Math.max(5, Math.min(240, +c.dur || 30)) * 60;
  return trips.map((tr) => {
    const dep = tr.kind === "back" && work ? work : fc, arr = work ? (tr.kind === "out" ? work : fc) : null;
    const at = conditionsAt(dep, tr.t);
    // Look 60 min either side (15-minute steps) for a drier slot.
    let better = null;
    if (at.wet) {
      for (const dt of [-900, 900, -1800, 1800, -2700, 2700, -3600, 3600]) {
        const alt = conditionsAt(dep, tr.t + dt);
        if (!alt.wet && tr.t + dt > now) { better = { t: tr.t + dt, dt }; break; }
      }
    }
    const arrive = arr ? { t: tr.t + dur, ...conditionsAt(arr, tr.t + dur) } : null;
    // Frost on a parked car: the night before a morning trip.
    let screen = null;
    if (c.mode === "car") {
      const i1 = hourIndex(dep, tr.t), rows = [];
      for (let i = Math.max(0, i1 - 8); i <= i1; i++) rows.push({ t: dep.hourly.time[i], temperature_2m: dep.hourly.temperature_2m[i], dew_point_2m: dep.hourly.dew_point_2m?.[i], cloud_cover: dep.hourly.cloud_cover?.[i], wind_speed_10m: dep.hourly.wind_speed_10m?.[i] });
      const wf = windscreenFrost(rows);
      if (wf.level >= 2) screen = wf;
    }
    return { ...tr, ...at, better, arrive, screen };
  });
}
function conditionsAt(fc, t) {
  const m = fc.minutely_15;
  let p = null;
  if (m && m.time) { const i = m.time.findIndex((x) => x > t) - 1; if (i >= 0 && m.time[i] + 900 > t) p = m.precipitation[i]; }
  const i = hourIndex(fc, t), r = {}; for (const k in fc.hourly) r[k] = fc.hourly[k][i];
  const pp = r.precipitation_probability ?? 0;
  const amount = p != null ? p * 4 : r.precipitation ?? 0; // per hour
  return { temp: r.temperature_2m, feels: r.apparent_temperature, code: r.weather_code, isDay: !!r.is_day, pp, amount, wind: r.wind_speed_10m, gust: r.wind_gusts_10m, vis: r.visibility, type: ptype(r),
    wet: amount >= 0.2 || (p == null && pp >= 60 && (r.precipitation ?? 0) > 0.1) };
}

/* -------------------------------------------------------- personality text */
// Optional voices for the summary. All local templates, picked by the facts.
export const VOICES = [["plain", "Plain"], ["friendly", "Friendly"], ["snarky", "Snarky"], ["formal", "Formal"]];
const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];
export function voiceLine(fc, voice = store.get("voice", "plain")) {
  if (voice === "plain") return "";
  const c = fc.current, d = dayIndex(fc), dl = fc.daily;
  const t = tempVal(c.temperature_2m) ?? 0, tc = c.temperature_2m ?? 0, hi = dl.temperature_2m_max[d], lo = dl.temperature_2m_min[d];
  const pp = dl.precipitation_probability_max[d] ?? 0, gust = dl.wind_gusts_10m_max[d] ?? 0, uv = dl.uv_index_max[d] ?? 0;
  const cond = codeLabel(c.weather_code).toLowerCase(), snow = nextHours(fc, 18).reduce((a, r) => a + (r.snowfall ?? 0), 0) > 0.5, storm = nextHours(fc, 18).some((r) => isStorm(r.weather_code));
  const seed = Math.floor(Date.now() / 3.6e6) + Math.round(t);
  const ww = (dl.snowfall_sum[d] ?? 0) > 0.2 && (dl.rain_sum?.[d] ?? 0) < (dl.snowfall_sum[d] ?? 0) / 7 ? "snow" : "rain";
  const mood = storm ? "storm" : snow ? "snow" : pp >= 60 ? "wet" : gust >= 60 ? "windy" : tc >= 30 ? "hot" : tc <= -5 ? "frigid" : tc <= 5 ? "cold" : (c.weather_code <= 1 && tc >= 15) ? "lovely" : "meh";
  const L = {
    friendly: {
      storm: ["Thunderstorms about today, so keep an eye on the sky and head inside if you hear rumbles.", "Stormy one! A good day for a cosy indoor plan."],
      snow: ["Snow on the way! Wrap up warm and take it slow out there.", "It's a snowy day: boots on, and maybe a snowman later?"],
      wet: [`Looks like a wet one, so grab your ${ww === "snow" ? "boots" : "umbrella"} on the way out.`, `${ww === "snow" ? "Snow" : "Rain"}'s in the mix today. Pack a waterproof and you'll be fine.`],
      windy: ["Hold on to your hat: it's a blustery day.", "Pretty windy today, so maybe skip the umbrella and grab a hood."],
      hot: ["It's a hot one! Drink plenty of water and find some shade.", "Scorcher alert: sunscreen, water and a shady spot."],
      frigid: ["Bitterly cold out there. Every layer you own is welcome today.", "Brrr! Cover up and keep trips outside short."],
      cold: ["Chilly today, so a warm coat is a good idea.", "A crisp, cold day. Gloves wouldn't go amiss."],
      lovely: ["What a lovely day. Get outside if you can!", "Gorgeous out there. Perfect for a walk."],
      meh: [`A fairly ordinary ${cond} day. Nothing to worry about.`, `Calm and ${cond}. A good day to get things done.`],
    },
    snarky: {
      storm: ["The sky is throwing a tantrum today. Thunder means indoors, not 'one more lap'.", "Storms incoming. Nature's way of telling you to stay on the sofa."],
      snow: ["Snow. Prepare for everyone to forget how driving works.", "It's snowing. Yes, again. Yes, you need the boots."],
      wet: [`${pp}% chance of ${ww}, which in practice means you'll get caught the moment you forget the ${ww === "snow" ? "boots" : "umbrella"}.`, "Wet. Very wet. Your hair has been warned."],
      windy: ["Umbrellas will be turned inside out today. Don't bother.", "It's windy enough to style your hair for you. Badly."],
      hot: ["It's hot enough to cook on the pavement. Please don't.", "Hot. Sweaty. Glorious if you like that sort of thing. Drink water."],
      frigid: ["It's so cold your breath has its own weather system.", "Frigid. Lick a lamppost and you'll be there till spring."],
      cold: ["Cold. Not 'refreshing'. Cold. Wear a coat.", "Chilly enough that 'just popping out' needs a coat."],
      lovely: ["Annoyingly perfect weather. No excuses today.", "Sunny and pleasant. Try not to waste it scrolling."],
      meh: [`Peak mediocrity: ${cond}, ${T(hi)} max. Thrilling.`, `${cond[0].toUpperCase() + cond.slice(1)}. The weather equivalent of beige.`],
    },
    formal: {
      storm: ["Thunderstorms are expected. Seek shelter indoors when thunder is heard."],
      snow: [`Snowfall is forecast in the coming hours. Travel conditions may be affected; allow additional time.`],
      wet: [`Precipitation is likely today (probability ${pp}%). Waterproof clothing is advised.`],
      windy: [`Strong winds are expected, with gusts to ${W(gust)}. Secure loose items.`],
      hot: [`High temperatures are forecast (maximum ${T(hi)}). Maintain hydration and limit exposure at midday.`],
      frigid: [`Very low temperatures are forecast (minimum ${T(lo)}). Limit time outdoors and protect exposed skin.`],
      cold: [`Cold conditions are expected, ranging from ${T(lo)} to ${T(hi)}.`],
      lovely: [`Fair conditions are expected, with a maximum of ${T(hi)}${uv >= 6 ? " and a high UV index" : ""}.`],
      meh: [`Conditions: ${cond}. Maximum ${T(hi)}, minimum ${T(lo)}.`],
    },
  };
  return pick((L[voice] || L.friendly)[mood], seed);
}

/* -------------------------------------------------- climate-derived stats */
// Climate rows are [mmdd, year, max, min, precip, code].
const DOY0 = Date.UTC(2001, 0, 1);
export const doyOf = (mmdd) => Math.round((Date.UTC(2001, Math.floor(mmdd / 100) - 1, mmdd % 100) - DOY0) / 86400e3); // 0..364 (Feb 29 → Mar 1)
export const dateOfDoy = (doy) => new Date(DOY0 + (((Math.round(doy) % 365) + 365) % 365) * 86400e3);
const pct = (arr, q) => { const a = [...arr].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))] : null; };

// First / last frost dates (≤ 0 °C) from 30 years of daily lows.
export function frostDates(clim, lat, threshold = 0) {
  const pivot = lat >= 0 ? 196 : 15; // mid-July north, mid-January south: the warm middle of the year
  const seasons = new Map();
  const years = new Set(clim.rows.map((r) => r[1]));
  for (const r of clim.rows) {
    const doy = doyOf(r[0]);
    const sy = doy >= pivot ? r[1] : r[1] - 1; // season-year starts at the pivot
    const s = (doy - pivot + 365) % 365;
    let rec = seasons.get(sy); if (!rec) seasons.set(sy, (rec = { first: null, last: null, n: 0 }));
    rec.n++;
    if (r[3] != null && r[3] <= threshold) { if (rec.first == null || s < rec.first) rec.first = s; if (rec.last == null || s > rec.last) rec.last = s; }
  }
  const full = [...seasons.entries()].filter(([, v]) => v.n >= 360).map(([, v]) => v);
  if (!full.length) return null;
  const withFrost = full.filter((v) => v.first != null);
  const back = (s) => dateOfDoy(s + pivot);
  if (withFrost.length < full.length * 0.2) return { none: true, years: full.length, frostYears: withFrost.length };
  const firsts = withFrost.map((v) => v.first), lasts = withFrost.map((v) => v.last);
  return {
    years: full.length, frostYears: withFrost.length,
    first: { median: back(pct(firsts, 0.5)), early: back(pct(firsts, 0.1)), late: back(pct(firsts, 0.9)) },
    last: { median: back(pct(lasts, 0.5)), early: back(pct(lasts, 0.1)), late: back(pct(lasts, 0.9)) },
    // Frost-free days between the last spring frost and the first autumn frost.
    season: Math.round(365 - (pct(lasts, 0.5) - pct(firsts, 0.5))),
  };
}

// Growing degree days (base °C, capped at 30 °C) since the season start
// (1 January north, 1 July south): this year vs the 30-year average, plus the forecast.
export function growingDegreeDays(clim, fc, lat, base = 10) {
  const gdd = (mx, mn) => (mx == null || mn == null ? 0 : Math.max(0, (Math.min(mx, 30) + Math.max(Math.min(mn, 30), base)) / 2 - base));
  const startDoy = lat >= 0 ? 0 : 181;
  const now = new Date(), y = now.getUTCFullYear();
  const todayDoy = doyOf((now.getUTCMonth() + 1) * 100 + now.getUTCDate());
  const seasonYear = lat >= 0 || todayDoy >= startDoy ? y : y - 1;
  const inSeason = (r) => { const doy = doyOf(r[0]); const sy = lat >= 0 ? r[1] : doy >= startDoy ? r[1] : r[1] - 1; return sy; };
  const span = (todayDoy - startDoy + 365) % 365;
  // Per season-year accumulation up to today's position.
  const acc = new Map(), byDoy = new Map();
  let lastRow = null;
  for (const r of clim.rows) {
    const sy = inSeason(r), pos = (doyOf(r[0]) - startDoy + 365) % 365, g = gdd(r[2], r[3]);
    if (!byDoy.has(pos)) byDoy.set(pos, []);
    if (sy !== seasonYear) byDoy.get(pos).push(g);
    if (pos <= span) acc.set(sy, (acc.get(sy) || 0) + g);
    if (sy === seasonYear) lastRow = pos;
  }
  const past = [...acc.entries()].filter(([sy]) => sy !== seasonYear && sy >= seasonYear - 30).map(([, v]) => v);
  const normal = past.length ? past.reduce((a, b) => a + b, 0) / past.length : null;
  let thisYear = acc.get(seasonYear) || 0;
  // Fill the archive's last few days (it lags ~6 days) with normals.
  const avgAt = (pos) => { const a = byDoy.get(pos) || []; return a.length ? a.reduce((x, z) => x + z, 0) / a.length : 0; };
  if (lastRow != null) for (let p = lastRow + 1; p <= span; p++) thisYear += avgAt(p);
  // Next 7 days from the forecast.
  const d0 = dayIndex(fc), dl = fc.daily;
  let ahead = 0; for (let d = d0 + 1; d < Math.min(dl.time.length, d0 + 8); d++) ahead += gdd(dl.temperature_2m_max[d], dl.temperature_2m_min[d]);
  return { base, thisYear, normal, ahead, start: lat >= 0 ? "1 January" : "1 July", days: span };
}

// "Warmest December day since 2015" style comparisons for today's forecast.
export function recordCompare(clim, fc, month, day) {
  const d = dayIndex(fc), hi = fc.daily.temperature_2m_max[d], lo = fc.daily.temperature_2m_min[d];
  if (hi == null) return [];
  const y = new Date().getUTCFullYear(), monthName = new Date(Date.UTC(2001, month - 1, 15)).toLocaleDateString(undefined, { month: "long" });
  const rows = clim.rows.filter((r) => Math.floor(r[0] / 100) === month);
  const years = new Set(clim.rows.map((r) => r[1])).size;
  const out = [];
  const since = (test) => { const ys = rows.filter(test).map((r) => r[1]); return ys.length ? Math.max(...ys) : null; };
  const warm = since((r) => r[2] >= hi), cold = since((r) => r[3] <= lo), coolDay = since((r) => r[2] <= hi);
  if (warm == null) out.push({ kind: "warm", text: `Warmest ${monthName} day in at least ${years} years of records`, strong: true });
  else if (y - warm >= 3) out.push({ kind: "warm", text: `Warmest ${monthName} day since ${warm}`, strong: y - warm >= 8 });
  if (cold == null) out.push({ kind: "cold", text: `Coldest ${monthName} night in at least ${years} years of records`, strong: true });
  else if (y - cold >= 3) out.push({ kind: "cold", text: `Coldest ${monthName} night since ${cold}`, strong: y - cold >= 8 });
  if (coolDay == null) out.push({ kind: "cold", text: `Coldest ${monthName} afternoon in at least ${years} years`, strong: true });
  else if (y - coolDay >= 3) out.push({ kind: "cold", text: `Chilliest ${monthName} afternoon since ${coolDay}`, strong: false });
  // Date record.
  const exact = clim.rows.filter((r) => r[0] === month * 100 + day);
  if (exact.length >= 10) {
    const rh = Math.max(...exact.map((r) => r[2])), rl = Math.min(...exact.map((r) => r[3]));
    if (hi > rh) out.unshift({ kind: "warm", text: `Record high for the date (old record ${T(rh)})`, strong: true });
    if (lo < rl) out.unshift({ kind: "cold", text: `Record low for the date (old record ${T(rl)})`, strong: true });
  }
  return out;
}

// Month-by-month climate: average and record highs / lows and rainfall.
export function monthlyClimate(clim) {
  const out = Array.from({ length: 12 }, (_, m) => ({ m: m + 1, hi: [], lo: [], rec: null, recLo: null, wet: new Map(), n: new Map() }));
  for (const r of clim.rows) {
    const o = out[Math.floor(r[0] / 100) - 1];
    if (r[2] != null) { o.hi.push(r[2]); if (!o.rec || r[2] > o.rec.v) o.rec = { v: r[2], y: r[1], md: r[0] }; }
    if (r[3] != null) { o.lo.push(r[3]); if (!o.recLo || r[3] < o.recLo.v) o.recLo = { v: r[3], y: r[1], md: r[0] }; }
    o.wet.set(r[1], (o.wet.get(r[1]) || 0) + (r[4] || 0));
    o.n.set(r[1], (o.n.get(r[1]) || 0) + 1);
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return out.map((o) => ({ m: o.m, hi: avg(o.hi), lo: avg(o.lo), rec: o.rec, recLo: o.recLo, rain: avg([...o.wet.entries()].filter(([yr]) => o.n.get(yr) >= 28).map(([, v]) => v)) }));
}

export { S, D, tDay };
