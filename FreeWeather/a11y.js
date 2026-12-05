// Accessibility helpers: a complete plain-language forecast for screen
// readers (and "Read aloud" with the browser's own speech synthesis), and a
// sonified temperature graph: Web Audio plays the next hours as rising and
// falling pitch, with soft clicks for rain, so blind users can hear the trend.
import { h, icon, toast } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { T, P, S, W, codeLabel, tHour, tDay, tTime, tDayLong, uvInfo, usAqi, dirName } from "./wx.js";
import { dayIndex, nextHours, summary } from "./model.js";
import { wearAdvice, umbrellaAdvice } from "./insights.js";
import { sunFor } from "./tz.js";
import { dayKind, hourChanceKind, kindWord } from "./precip.js";

function sunLine(dl, d, tz) {
  const su = sunFor(dl, d);
  return su.kind === "normal" ? `Sunrise ${tTime(su.rise, tz)}, sunset ${tTime(su.set, tz)}.` : su.label ? su.label + "." : "";
}
export function fullSummary(place, s) {
  const fc = s.fc, c = fc.current, tz = fc.timezone, d = dayIndex(fc), dl = fc.daily;
  const parts = [
    `Weather for ${place.name}.`,
    `Now ${T(c.temperature_2m)} and ${codeLabel(c.weather_code).toLowerCase()}, feels like ${T(c.apparent_temperature)}. Wind ${W(c.wind_speed_10m)} from the ${dirName(c.wind_direction_10m) || "north"}, gusting ${W(c.wind_gusts_10m)}. Humidity ${Math.round(c.relative_humidity_2m)} percent.`,
    summary(fc),
    `Today: high ${T(dl.temperature_2m_max[d])}, low ${T(dl.temperature_2m_min[d])}, ${dl.precipitation_probability_max[d] ?? 0} percent chance of ${kindWord(dayKind(dl, d))}${dl.precipitation_sum[d] ? ", about " + (dayKind(dl, d) === "snow" && dl.snowfall_sum?.[d] ? S(dl.snowfall_sum[d]) + " of snow" : P(dl.precipitation_sum[d])) : ""}. UV up to ${Math.round(dl.uv_index_max[d] ?? 0)}, ${uvInfo(dl.uv_index_max[d]).label.toLowerCase()}. ${sunLine(dl, d, tz)}`,
  ];
  const wear = wearAdvice(fc), umb = umbrellaAdvice(fc);
  if (wear) parts.push("What to wear: " + wear.text);
  if (umb) parts.push(`Umbrella: ${umb.word}. ${umb.text}`);
  if (s.aq?.current?.us_aqi != null) parts.push(`Air quality ${usAqi(s.aq.current.us_aqi).label.toLowerCase()}, index ${s.aq.current.us_aqi}.`);
  if (s.alerts?.length) parts.push(`${s.alerts.length} alert${s.alerts.length > 1 ? "s" : ""}: ` + s.alerts.slice(0, 3).map((a) => cleanIf(a.title)).join(", ") + ".");
  const nh = nextHours(fc, 13).filter((_, i) => i && i % 3 === 0);
  parts.push("Coming hours: " + nh.map((r) => `${tHour(r.t, tz)} ${T(r.temperature_2m)} ${codeLabel(r.weather_code).toLowerCase()}${(r.precipitation_probability ?? 0) >= 30 ? `, ${r.precipitation_probability} percent chance of ${kindWord(hourChanceKind(r))}` : ""}`).join("; ") + ".");
  const days = [];
  for (let k = 1; k <= 6 && d + k < dl.time.length; k++) days.push(`${tDay(dl.time[d + k], tz)} ${codeLabel(dl.weather_code[d + k]).toLowerCase()}, ${T(dl.temperature_2m_max[d + k])} and ${T(dl.temperature_2m_min[d + k])}`);
  parts.push("Next days: " + days.join("; ") + ".");
  return parts.filter(Boolean).join(" ");
}

let speaking = false;
export function speak(text) {
  if (!("speechSynthesis" in window)) { toast("This browser can't read aloud."); return; }
  if (speaking) { speechSynthesis.cancel(); speaking = false; return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = navigator.language || "en";
  u.onend = u.onerror = () => { speaking = false; };
  speaking = true;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

// Plays values as pitch (low = cold, high = warm), ~0.18 s per hour.
let actx = null, playing = null;
export function sonify(fc, hours = 24, { onStep } = {}) {
  if (playing) { playing.stop(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { toast("This browser can't play sound."); return; }
  actx = actx || new AC();
  if (actx.state === "suspended") actx.resume();
  const rows = nextHours(fc, hours);
  const temps = rows.map((r) => r.temperature_2m ?? 0);
  const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(4, hi - lo);
  const step = 0.18, t0 = actx.currentTime + 0.08;
  const osc = actx.createOscillator(), gain = actx.createGain(), pan = actx.createStereoPanner ? actx.createStereoPanner() : null;
  osc.type = "triangle";
  osc.connect(gain); (pan ? gain.connect(pan).connect(actx.destination) : gain.connect(actx.destination));
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.18, t0 + 0.05);
  rows.forEach((r, i) => {
    const f = 220 * 2 ** (((temps[i] - lo) / span) * 2); // two octaves across the range
    osc.frequency.setValueAtTime(f, t0 + i * step);
    if (pan) pan.pan.setValueAtTime(-1 + (2 * i) / Math.max(1, rows.length - 1), t0 + i * step);
    // Rain: a short noise tick, louder for higher chances.
    const pp = r.precipitation_probability ?? 0;
    if (pp >= 30) {
      const buf = actx.createBuffer(1, 2205, 44100), ch = buf.getChannelData(0);
      for (let k = 0; k < ch.length; k++) ch[k] = (Math.random() * 2 - 1) * (1 - k / ch.length);
      const src = actx.createBufferSource(), g = actx.createGain();
      src.buffer = buf; g.gain.value = 0.05 + (pp / 100) * 0.15;
      src.connect(g).connect(actx.destination); src.start(t0 + i * step + step / 2);
    }
    // Day boundaries: a low blip at local midnight.
  });
  const end = t0 + rows.length * step;
  gain.gain.setValueAtTime(0.18, end - 0.05);
  gain.gain.linearRampToValueAtTime(0, end);
  osc.start(t0); osc.stop(end + 0.05);
  let raf = 0;
  const tick = () => { const i = Math.floor((actx.currentTime - t0) / step); if (i >= 0 && i < rows.length) onStep && onStep(i, rows[i]); if (actx.currentTime < end) raf = requestAnimationFrame(tick); };
  if (onStep) raf = requestAnimationFrame(tick);
  playing = { stop: () => { try { osc.stop(); } catch {} cancelAnimationFrame(raf); playing = null; } };
  osc.onended = () => { cancelAnimationFrame(raf); playing = null; onStep && onStep(-1); };
  return { lo, hi };
}

// Card with "Read forecast aloud" and "Listen to the temperature graph".
export function a11yCard(place, s) {
  const fc = s.fc, tz = fc.timezone;
  const live = h("p.small.muted.son-live", { "aria-live": "polite" });
  return h("section.card.wx-card.a11y-card",
    h("div.card-h", h("h2", "Listen")),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => speak(fullSummary(place, s)) }, h("span", { html: icon("volume"), style: "display:contents" }), "Read forecast aloud"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { const r = sonify(fc, 24, { onStep: (i, row) => { live.textContent = i < 0 ? "" : `${tHour(row.t, tz)} ${T(row.temperature_2m)}`; } }); if (r) live.textContent = `Playing 24 hours: low pitch ${T(r.lo)}, high pitch ${T(r.hi)}. Clicks mean rain.`; } },
        h("span", { html: icon("music"), style: "display:contents" }), "Hear the temperature graph")),
    live);
}
export { tDayLong };
