// Live rain radar (RainViewer, free + keyless, CORS) as an animated overlay
// with a timeline scrubber, plus a short-term "rain soon?" note from
// Open-Meteo's 15-minute forecast for place sheets and routes.
// RainViewer's free tiles stop at zoom 7, so closer in the radar is scaled up.
import { h, clear, fetchJSON, cached, toast, fmt, device } from "../core/core.js";
import { app, ico, ibtn } from "./ui.js";

const API = "https://api.rainviewer.com/public/weather-maps.json";
const CREDIT = 'Radar © <a href="https://www.rainviewer.com" target="_blank" rel="noopener">RainViewer</a>';
const R = { on: false, frames: [], host: "", idx: 0, playing: false, timer: 0, refreshT: 0, opacity: 0.7, bar: null, loading: false };
export const radarOn = () => R.on;

async function loadFrames() {
  const j = await fetchJSON(API, { timeout: 12000, retries: 1 });
  R.host = j.host || "https://tilecache.rainviewer.com";
  const past = (j.radar && j.radar.past) || [], now = (j.radar && j.radar.nowcast) || [];
  R.frames = [...past.map((f) => ({ ...f, fc: false })), ...now.map((f) => ({ ...f, fc: true }))];
  if (R.idx >= R.frames.length || !R.playing) R.idx = Math.max(0, past.length - 1);
}
// Tile layer for one frame (colour scheme 2 = universal blue, smoothed, snow shown).
// 512 px tiles one zoom level up keep requests low: RainViewer allows about
// 500 tile requests a minute per address, and every frame is a full set.
const frameLayer = (f, opacity, credit) => ({
  id: "rv:" + f.time, url: `${R.host}${f.path}/512/{z}/{x}/{y}/2/1_1.png`, maxZoom: 7, zoomOffset: -1, opacity, overlay: true, credit: credit ? CREDIT : "",
});
function apply() {
  // Tiles marked `under` (the imagery time machine) belong to another screen: keep them.
  const keep = app.map.extraTiles.filter((t) => t.under);
  if (!R.on || !R.frames.length) { app.map.setExtraTiles(keep); return; }
  const f = R.frames[R.idx];
  const list = [frameLayer(f, R.opacity, true)];
  // Preload the next frames invisibly so the animation doesn't flicker.
  const ahead = device.lowEnd ? 1 : 2;
  for (let k = 1; k <= ahead; k++) { const n = R.frames[(R.idx + k) % R.frames.length]; if (n !== f) list.push(frameLayer(n, 0, false)); }
  app.map.setExtraTiles([...keep, ...list]);
  renderBar();
}
const frameLabel = (f) => {
  const d = new Date(f.time * 1000), mins = Math.round((f.time * 1000 - Date.now()) / 60000);
  return `${fmt.clock(d)} · ${Math.abs(mins) < 6 ? "now" : mins < 0 ? -mins + " min ago" : "in " + mins + " min"}`;
};

function renderBar() {
  if (!R.on) { R.bar && R.bar.remove(); R.bar = null; return; }
  if (!R.bar) {
    R.bar = h("div.fm-radarbar", { role: "group", "aria-label": "Rain radar timeline" });
    app.root.append(R.bar);
  }
  const f = R.frames[R.idx];
  const slider = h("input.range.fm-radarrange", { type: "range", min: 0, max: Math.max(0, R.frames.length - 1), step: 1, value: R.idx, "aria-label": "Radar time",
    "aria-valuetext": f ? frameLabel(f) : "", oninput: (e) => { stop(); R.idx = +e.target.value; apply(); } });
  clear(R.bar).append(
    ibtn(R.playing ? "pause" : "play", R.playing ? "Pause radar" : "Play radar", () => (R.playing ? stop() : play()), "sm fm-radarplay"),
    h("div.fm-radarmid", h("div.fm-radarlabel", ico("radar"), h("b", "Rain radar"), h("span.muted", f ? frameLabel(f) : R.loading ? "Loading…" : "No data")), slider,
      h("div.fm-radarlegend", { "aria-hidden": "true" }, h("span", "light"), h("i"), h("span", "heavy"))),
    ibtn("close", "Turn off rain radar", () => setRadar(false), "sm"));
  if (document.activeElement && document.activeElement.classList.contains("fm-radarrange")) slider.focus();
}
function play() {
  if (!R.frames.length) return;
  R.playing = true; clearTimeout(R.timer);
  const tick = () => {
    if (!R.playing) return;
    const last = R.idx >= R.frames.length - 1;
    R.idx = last ? 0 : R.idx + 1;
    apply();
    R.timer = setTimeout(tick, R.idx === R.frames.length - 1 ? 1800 : device.lowEnd ? 900 : 550);
  };
  R.timer = setTimeout(tick, 200);
  renderBar();
}
function stop() { R.playing = false; clearTimeout(R.timer); renderBar(); }

export async function setRadar(on) {
  R.on = on;
  app.store.set("radarOn", on);
  clearInterval(R.refreshT);
  if (!on) { stop(); apply(); renderBar(); app.root.classList.remove("radar"); return; }
  app.root.classList.add("radar");
  R.loading = true; renderBar();
  try { await loadFrames(); }
  catch { R.loading = false; toast("Couldn't load the rain radar. Try again later."); setRadar(false); return; }
  R.loading = false;
  if (!R.on) return;
  if (app.map.zoom > 9) toast("Radar detail is limited when zoomed in close", { ms: 3000 });
  apply();
  if (!device.lowEnd) play();
  // New radar frames arrive every 10 minutes.
  R.refreshT = setInterval(() => { if (R.on && document.visibilityState === "visible") loadFrames().then(apply).catch(() => {}); }, 5 * 60e3);
}
export const toggleRadar = () => setRadar(!R.on);
export function initRadar() {
  if (app.store.get("radarOn", false)) setRadar(true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && R.playing) stop(); });
}

/* ------------------------------------------------ rain soon (Open-Meteo 15-minute forecast) */

// { now: bool, startIn: minutes|null, stopIn: minutes|null, text, steps: [{ t: Date, mm }] }
export async function rainSoon(lat, lon, { signal } = {}) {
  const j = await cached(`rs:${lat.toFixed(2)},${lon.toFixed(2)}`, 10 * 60e3, () =>
    fetchJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&minutely_15=precipitation&forecast_minutely_15=9&past_minutely_15=1&timezone=GMT`, { signal, timeout: 12000 }));
  const m = j.minutely_15 || {};
  const steps = (m.time || []).map((t, i) => ({ t: new Date(t + "Z"), mm: m.precipitation[i] || 0 }));
  const nowMs = Date.now();
  const cur = steps.filter((s) => s.t.getTime() <= nowMs).pop() || steps[0];
  const future = steps.filter((s) => s.t.getTime() > nowMs);
  const wet = (s) => s && s.mm >= 0.1;
  const minsTo = (s) => Math.max(5, Math.round((s.t.getTime() - nowMs) / 60000 / 5) * 5);
  let text, startIn = null, stopIn = null;
  const now = wet(cur);
  if (now) {
    const dry = future.find((s) => !wet(s));
    stopIn = dry ? minsTo(dry) : null;
    text = dry ? `Raining now, easing in about ${stopIn} min` : "Raining now, for at least the next 2 hours";
  } else {
    const first = future.find(wet);
    startIn = first ? minsTo(first) : null;
    text = first ? `Rain likely in about ${startIn} min` : "No rain expected in the next 2 hours";
  }
  return { now, startIn, stopIn, text, steps };
}
// Small note row: umbrella text + tap to show the radar here.
export function rainNote(lat, lon, { arriveIn } = {}) {
  const el = h("div.fm-rainnote", { hidden: true });
  rainSoon(lat, lon).then((r) => {
    let text = r.text, wet = r.now || r.startIn != null;
    if (arriveIn != null) {
      // Route: is it wet around the arrival time (within the next 2 h)?
      const at = Date.now() + arriveIn * 1000;
      if (arriveIn > 2.25 * 3600) { el.remove(); return; }
      const s = r.steps.reduce((b, x) => (Math.abs(x.t - at) < Math.abs(b.t - at) ? x : b), r.steps[0]);
      wet = s && s.mm >= 0.1;
      text = wet ? `Rain likely when you arrive (${fmt.clock(new Date(at))})` : r.now ? "Raining at the destination now, dry by the time you arrive" : "Dry when you arrive";
      if (!wet && !r.now) { el.remove(); return; }
    }
    el.hidden = false;
    el.classList.toggle("wet", !!wet);
    clear(el).append(ico(wet ? "cloud" : "sun"), h("span.grow", text),
      h("button.linkbtn", { type: "button", onclick: () => { app.focus(lon, lat, Math.min(8, app.map.zoom)); if (!R.on) setRadar(true); } }, "Radar"));
  }).catch(() => el.remove());
  return el;
}
