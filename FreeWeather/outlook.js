// Season ahead: the long-range outlook from Open-Meteo's seasonal API
// (ECMWF seasonal and sub-seasonal ensembles), as anomalies: how much warmer
// or wetter than usual the coming weeks and months look, against the
// model's own long-term average. Skill is modest, so the words stay modest.
// Pure functions (tested in tests/round7.test.mjs); outlook-ui.js draws.

// Temperature anomaly (°C / K) → words.
export function tempWords(a) {
  if (a == null || !isFinite(a)) return "";
  const x = Math.abs(a);
  if (x < 0.5) return "near normal";
  return [x < 1.5 ? "a little" : x < 3 ? "" : "much", a > 0 ? "warmer" : "colder", "than usual"].filter(Boolean).join(" ");
}
// Precipitation anomaly as a share of normal (anomaly / normal mean).
export function rainShare(anom, mean) {
  if (anom == null || mean == null || !isFinite(anom) || !isFinite(mean)) return null;
  const normal = mean - anom;
  return normal > 0.5 ? anom / normal : null;
}
export function rainWords(share) {
  if (share == null) return "";
  const x = Math.abs(share);
  if (x < 0.1) return "normal rain and snow";
  return `${x < 0.3 ? "a little " : ""}${share > 0 ? "wetter" : "drier"} than usual`;
}

// monthly / weekly blocks → rows the page can show.
// j: { monthly: { time, temperature_2m_mean, temperature_2m_anomaly, precipitation_mean, precipitation_anomaly }, weekly: {...} }
export function outlookRows(block, { maxRows = 6 } = {}) {
  if (!block?.time) return [];
  const rows = [];
  for (let i = 0; i < block.time.length && rows.length < maxRows; i++) {
    const ta = block.temperature_2m_anomaly?.[i];
    if (ta == null) continue;
    const share = rainShare(block.precipitation_anomaly?.[i], block.precipitation_mean?.[i]);
    rows.push({ start: block.time[i], tMean: block.temperature_2m_mean?.[i] ?? null, tAnom: ta, rainShare: share, temp: tempWords(ta), rain: rainWords(share) });
  }
  return rows;
}

// One-paragraph summary of the next three months.
export function outlookSummary(monthly, { monthName = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en", { month: "long", timeZone: "UTC" }), dT = (x) => (x > 0 ? "+" : "") + x.toFixed(1) + "°" } = {}) {
  const rows = monthly.slice(0, 3);
  if (!rows.length) return "";
  const avg = rows.reduce((s, r) => s + r.tAnom, 0) / rows.length;
  const shares = rows.map((r) => r.rainShare).filter((x) => x != null);
  const rs = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
  const span = rows.length > 1 ? `${monthName(rows[0].start)} to ${monthName(rows.at(-1).start)}` : monthName(rows[0].start);
  const t = tempWords(avg), r = rainWords(rs);
  return `${span}: ${t === "near normal" ? "temperatures near normal" : t} (${dT(avg)} on average)${r ? ", " + r : ""}. Long-range outlooks show tendencies, not day-to-day weather.`;
}
