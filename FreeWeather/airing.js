// "Open the windows?" Hour by hour: when outdoor air will cool the house,
// when it's a good time to air the rooms, and when to keep windows shut (rain,
// heat, muggy air, poor air quality, high pollen, gales). Pure (unit-tested).
// The indoor temperature you aim for is saved on this device only
// (localStorage freeweather.indoor, °C).

// One hour → { mode: "cool" | "air" | "shut" | "neutral", why }.
// r: { temperature_2m, dew_point_2m, precipitation, precipitation_probability, wind_speed_10m, wind_gusts_10m }
// x: { indoor (°C), hotDay (today's max ≥ indoor + 2), aqi, pollen (level 0–4 or null), hour (local, optional) }
export function airingHour(r, x) {
  const t = r.temperature_2m ?? 15, dp = r.dew_point_2m ?? t - 5, indoor = x.indoor ?? 21;
  if ((r.precipitation ?? 0) >= 0.3 || (r.precipitation_probability ?? 0) >= 70) return { mode: "shut", why: "rain" };
  if (x.aqi != null && x.aqi > 100) return { mode: "shut", why: "poor air" };
  if (x.pollen != null && x.pollen >= 3) return { mode: "shut", why: "high pollen" };
  if ((r.wind_gusts_10m ?? 0) >= 60) return { mode: "shut", why: "gales" };
  if (t >= indoor + 1) return { mode: "shut", why: "hotter outside" };
  if (dp >= 18) return { mode: "shut", why: "muggy air" };
  if (x.hotDay && t <= indoor - 2) return { mode: "cool", why: "cooler outside" };
  // Airing the rooms is a waking-hours job (x.hour: local hour, when known).
  if (t >= 5 && t <= indoor + 0.5 && dp < 16 && (x.hour == null || (x.hour >= 8 && x.hour <= 21))) return { mode: "air", why: "fresh and dry" };
  if (t < 5) return { mode: "neutral", why: "cold: air in short bursts" };
  return { mode: "neutral", why: "" };
}
// rows: hours from now with { t, … }. extra(t) → { aqi, pollen } for that hour.
export function airingPlan(rows, { indoor = 21, todayMax = null, extra = () => ({}) } = {}) {
  const hotDay = todayMax != null ? todayMax >= indoor + 2 : rows.slice(0, 24).some((r) => (r.temperature_2m ?? 0) >= indoor + 2);
  const hours = rows.map((r) => ({ t: r.t, temp: r.temperature_2m, ...airingHour(r, { indoor, hotDay, ...extra(r.t) }) }));
  const runs = [];
  for (const hr of hours) {
    const last = runs[runs.length - 1];
    if (last && last.mode === hr.mode && last.why === hr.why) last.to = hr.t + 3600;
    else runs.push({ mode: hr.mode, why: hr.why, from: hr.t, to: hr.t + 3600 });
  }
  const now = hours[0] || null;
  const cool = runs.find((w) => w.mode === "cool" && w.to - w.from >= 2 * 3600) || runs.find((w) => w.mode === "cool") || null;
  const air = runs.find((w) => w.mode === "air") || null;
  return { hours, runs, now, cool, air, hotDay };
}
// A short sentence for the advice card.
export function airingLine(plan, fmtTime) {
  if (!plan.now) return "";
  const n = plan.now;
  if (n.mode === "cool") return `Open the windows now: it's cooler outside${plan.cool ? `, until about ${fmtTime(plan.cool.to)}` : ""}.`;
  if (n.mode === "air") return "A good time to air the rooms.";
  if (n.mode === "shut") {
    const next = plan.cool || plan.air;
    return `Keep windows shut for now (${n.why}).${next ? ` ${next.mode === "cool" ? "Open them to cool the house" : "Air the rooms"} from about ${fmtTime(next.from)}.` : ""}`;
  }
  const next = plan.cool || plan.air;
  return next ? `${next.mode === "cool" ? "Open windows to cool the house" : "Best time to air the rooms"} from about ${fmtTime(next.from)}.` : n.why ? n.why[0].toUpperCase() + n.why.slice(1) + "." : "";
}
