// Journal helpers, pure (no DOM): writing prompts, weather codes, streaks,
// year-in-review numbers, photos in an entry and slippy-map tile maths for the
// map of entries. Entry metadata lives on the daily note as
//   note.jmeta = { weather: { t, hi, lo, code, unit, src }, place: { lat, lon, name } }
// and the mood in state.moods[YYYY-MM-DD] (shared with the mood tracker).

export const PROMPTS = [
  "What made you smile today?", "What's one thing you learned this week?", "Describe a small moment you want to remember.",
  "What are you looking forward to?", "Who helped you recently, and how?", "What drained your energy today? What restored it?",
  "If today had a title, what would it be?", "What's something you're proud of, however small?", "What would you tell yourself a year ago?",
  "What's on your mind that you haven't said out loud?", "Describe where you are right now using all five senses.", "What's a habit you'd like to start, and why?",
  "What did you do today just for fun?", "Three things you're grateful for, and why each matters.", "What's a question you keep coming back to?",
  "What surprised you this week?", "What would make tomorrow great?", "Write about a place that feels like home.",
  "Which conversation from today is still in your head?", "What are you avoiding? What's the first tiny step?", "What does a perfect ordinary day look like for you?",
  "What did you notice outside today?", "Describe someone you admire in three sentences.", "What's one thing you'd like to let go of?",
  "What's the best thing you ate recently?", "What made today different from yesterday?", "What would you do with a free afternoon?",
  "What's a memory this season always brings back?", "What are you curious about lately?", "What advice would you give a friend in your situation?",
  "When did you last feel completely absorbed in something?", "What's something kind you did, or someone did for you?", "How are you, really?",
  "What are three words for this week?", "What's a book, song or film that stayed with you, and why?", "What change would make your days easier?",
  "What does rest look like for you right now?", "Write a letter to your future self.", "What is going well that you take for granted?",
  "What's a fear you've outgrown?", "What did you finish today?", "Describe your morning in detail.",
  "What's a small risk you could take this week?", "Who do you want to reconnect with?", "What made you laugh recently?",
  "What would you like more of in your life? Less of?", "What did today teach you about yourself?", "What are you working towards right now?",
  "Describe a recent challenge and how you handled it.", "What's something beautiful you saw today?", "What are your priorities for the next month?",
  "What does success mean to you this year?", "Write about a tradition that matters to you.", "What would you try if you knew you couldn't fail?",
  "What's one thing you can do tonight to look after yourself?", "What's a skill you'd love to have, and why?", "What's the story of your day in six words?",
  "Which part of your routine do you enjoy most?", "What would you like to remember about this year?", "What's changed in you over the last month?",
];
const dayNum = (ymd) => Math.floor(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 864e5);
// Same prompt all day; offset steps through the list ("another one").
export function promptFor(ymd, offset = 0) {
  const n = PROMPTS.length;
  return PROMPTS[(((dayNum(ymd) * 7 + offset) % n) + n) % n];
}

// WMO weather codes (Open-Meteo) → [emoji, label].
const WMO = {
  0: ["☀️", "Clear"], 1: ["🌤️", "Mostly clear"], 2: ["⛅", "Partly cloudy"], 3: ["☁️", "Overcast"], 45: ["🌫️", "Fog"], 48: ["🌫️", "Freezing fog"],
  51: ["🌦️", "Light drizzle"], 53: ["🌦️", "Drizzle"], 55: ["🌧️", "Heavy drizzle"], 56: ["🌧️", "Freezing drizzle"], 57: ["🌧️", "Freezing drizzle"],
  61: ["🌦️", "Light rain"], 63: ["🌧️", "Rain"], 65: ["🌧️", "Heavy rain"], 66: ["🌧️", "Freezing rain"], 67: ["🌧️", "Freezing rain"],
  71: ["🌨️", "Light snow"], 73: ["🌨️", "Snow"], 75: ["❄️", "Heavy snow"], 77: ["🌨️", "Snow grains"], 80: ["🌦️", "Showers"], 81: ["🌧️", "Showers"], 82: ["⛈️", "Violent showers"],
  85: ["🌨️", "Snow showers"], 86: ["❄️", "Snow showers"], 95: ["⛈️", "Thunderstorm"], 96: ["⛈️", "Thunderstorm with hail"], 99: ["⛈️", "Thunderstorm with hail"],
};
export const weatherInfo = (code) => WMO[code] || ["🌡️", "Weather"];
export function weatherText(w) {
  if (!w || w.code == null) return "";
  const [e, l] = weatherInfo(w.code);
  const u = w.unit || "°";
  const t = w.t != null ? `${Math.round(w.t)}${u}` : w.hi != null ? `${Math.round(w.hi)}${u} / ${Math.round(w.lo)}${u}` : "";
  return `${e} ${l}${t ? " · " + t : ""}`;
}
// Which Open-Meteo call fits an entry's date: current weather today, daily values for the last ~3 months, archive before that.
export function weatherUrl(lat, lon, ymd, today, imperial = false) {
  const q = `latitude=${(+lat).toFixed(3)}&longitude=${(+lon).toFixed(3)}&timezone=auto${imperial ? "&temperature_unit=fahrenheit" : ""}`;
  if (ymd === today) return `https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,weather_code`;
  if (ymd > today) return null;
  const host = dayNum(today) - dayNum(ymd) <= 85 ? "https://api.open-meteo.com/v1/forecast" : "https://archive-api.open-meteo.com/v1/archive";
  return `${host}?${q}&daily=weather_code,temperature_2m_max,temperature_2m_min&start_date=${ymd}&end_date=${ymd}`;
}
// Open-Meteo response → our weather record (or null).
export function parseWeather(j) {
  if (!j || typeof j !== "object") return null;
  if (j.current && j.current.weather_code != null) return { t: j.current.temperature_2m, code: j.current.weather_code, unit: (j.current_units && j.current_units.temperature_2m) || "°", src: "open-meteo" };
  const d = j.daily;
  if (d && Array.isArray(d.weather_code) && d.weather_code[0] != null) return { hi: d.temperature_2m_max[0], lo: d.temperature_2m_min[0], code: d.weather_code[0], unit: (j.daily_units && j.daily_units.temperature_2m_max) || "°", src: "open-meteo" };
  return null;
}

// Streaks over a set of YYYY-MM-DD days: current (today or yesterday counts) and best ever.
const addDay = (ymd, n) => new Date((dayNum(ymd) + n) * 864e5).toISOString().slice(0, 10);
export function streaks(days, today) {
  const set = new Set(days);
  let current = 0, d = set.has(today) ? today : addDay(today, -1);
  while (set.has(d)) { current++; d = addDay(d, -1); }
  const sorted = [...set].sort();
  let best = 0, run = 0, prev = null;
  for (const x of sorted) { run = prev && dayNum(x) - dayNum(prev) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  return { current, best };
}

// Image attachments in a Markdown body: ![alt](att:ID)
export const photosIn = (body) => [...String(body || "").matchAll(/!\[[^\]]*\]\(att:([\w-]+)\)/g)].map((m) => m[1]);
const words = (s) => (String(s || "").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/[#>*_`~=[\]()!-]/g, " ").match(/[\p{L}\p{N}']+/gu) || []).length;

// Year in review: entries = [{ id, daily, body, jmeta, tags }], moods = { ymd: { m } }.
export function yearStats(entries, moods, year) {
  const y = String(year);
  const list = entries.filter((e) => e.daily && e.daily.startsWith(y + "-"));
  const months = Array(12).fill(0), moodSum = Array(12).fill(0), moodN = Array(12).fill(0);
  let totalWords = 0, photos = 0, longest = null;
  const tagCount = new Map(), places = new Map(), weather = new Map();
  for (const e of list) {
    const mo = +e.daily.slice(5, 7) - 1;
    months[mo]++;
    const w = words(e.body);
    totalWords += w;
    if (!longest || w > longest.words) longest = { id: e.id, daily: e.daily, words: w };
    photos += photosIn(e.body).length;
    for (const t of e.tags || []) if (t !== "journal" && t !== "daily") tagCount.set(t, (tagCount.get(t) || 0) + 1);
    const p = e.jmeta && e.jmeta.place;
    if (p && p.lat != null) { const k = p.name || `${(+p.lat).toFixed(2)}, ${(+p.lon).toFixed(2)}`; places.set(k, (places.get(k) || 0) + 1); }
    const wx = e.jmeta && e.jmeta.weather;
    if (wx && wx.code != null) { const l = weatherInfo(wx.code)[1]; weather.set(l, (weather.get(l) || 0) + 1); }
  }
  const moodCounts = [0, 0, 0, 0, 0];
  for (const [d, v] of Object.entries(moods || {})) {
    if (!d.startsWith(y + "-") || !v || !v.m) continue;
    const mo = +d.slice(5, 7) - 1;
    moodSum[mo] += v.m; moodN[mo]++; moodCounts[v.m - 1]++;
  }
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
  const st = streaks(list.map((e) => e.daily), `${y}-12-31`);
  return {
    year: +y, entries: list.length, words: totalWords, photos, months, longest,
    bestStreak: st.best, avgWords: list.length ? Math.round(totalWords / list.length) : 0,
    moodByMonth: moodSum.map((s, i) => (moodN[i] ? Math.round((s / moodN[i]) * 10) / 10 : null)), moodCounts,
    topTags: top(tagCount, 8), places: top(places, 8), weather: top(weather, 5),
    busiestMonth: months.some(Boolean) ? months.indexOf(Math.max(...months)) : null,
  };
}

/* --------------------------------------------------------------- map tiles */
export const lon2x = (lon, z) => ((+lon + 180) / 360) * 2 ** z * 256;
export function lat2y(lat, z) {
  const r = (Math.max(-85.0511, Math.min(85.0511, +lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z * 256;
}
// Largest zoom (≤ maxZ) where all points fit in w×h pixels with padding; centre in world pixels at that zoom.
export function fitView(points, w, h, { maxZ = 15, pad = 40 } = {}) {
  if (!points.length) return { z: 2, cx: lon2x(0, 2), cy: lat2y(20, 2) };
  for (let z = maxZ; z >= 1; z--) {
    const xs = points.map((p) => lon2x(p.lon, z)), ys = points.map((p) => lat2y(p.lat, z));
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    if (maxX - minX <= w - pad * 2 && maxY - minY <= h - pad * 2) return { z, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  const z = 1;
  return { z, cx: lon2x(0, z), cy: lat2y(0, z) };
}
// Tiles covering a w×h view centred on (cx, cy) at zoom z: [{ x, y, z, left, top }] (x wrapped around the world).
export function tilesFor(cx, cy, z, w, h) {
  const n = 2 ** z, out = [];
  const x0 = Math.floor((cx - w / 2) / 256), x1 = Math.floor((cx + w / 2) / 256);
  const y0 = Math.max(0, Math.floor((cy - h / 2) / 256)), y1 = Math.min(n - 1, Math.floor((cy + h / 2) / 256));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    out.push({ x: ((tx % n) + n) % n, y: ty, z, left: Math.round(tx * 256 - (cx - w / 2)), top: Math.round(ty * 256 - (cy - h / 2)) });
  }
  return out;
}
