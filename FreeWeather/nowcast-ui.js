// Rain in the next hour from radar (#/nowcast) plus the radar line on the
// home screen's "Next 3 hours" card and the storm-nearby note. The radar
// work (nowcast.js) needs the radar frame list and 3 radar images of 1–4
// tiles each; the result is cached 5 minutes per place, and home only asks
// when the forecast already expects rain or thunder within 2 hours.
import { h, clear, dataSaver } from "../core/core.js";
import { tTime, W, D } from "./wx.js";
import { pageHead, placeLine, empty, loading } from "./ui.js";
import { radarIndex, radarPixels, radarNowcast } from "./api.js";
import { Z, NO_ECHO, tilesFor, decode, velocity, extrapolate, kmPerPx, stormCells, nowcastWords, stormWords, intensity, compassWord } from "./nowcast.js";
import { nowcast as modelNowcast } from "./model.js";
import { isSnowy, isStorm } from "./wx.js";

const MAX_LAT = 82; // no weather radar this close to the poles

async function compute(place) {
  const lat = +place.lat, lon = +place.lon;
  if (Math.abs(lat) > MAX_LAT) return { far: true };
  const idx = await radarIndex();
  const past = idx.frames.filter((f) => f.kind === "past").slice(-3);
  if (past.length < 2) return { none: true };
  const T = tilesFor(lat, lon);
  const frames = [];
  for (const fr of past) {
    const f = new Float32Array(T.w * T.h).fill(NO_ECHO);
    const parts = await Promise.all(T.tiles.map((t) => radarPixels(idx.host, fr.path, Z, t.x, t.y).then((px) => ({ t, px }))));
    for (const { t, px } of parts) {
      const d = decode(px, 256, 256);
      for (let y = 0; y < 256; y++) f.set(d.subarray(y * 256, y * 256 + 256), (t.oy + y) * T.w + t.ox);
    }
    frames.push({ t: fr.time, f });
  }
  const latest = frames.at(-1), km = kmPerPx(lat);
  const v = velocity(frames, T.w, T.h, { cx: T.px, cy: T.py });
  const age = Math.max(0, Math.round((Date.now() / 1000 - latest.t) / 60));
  const series = extrapolate(latest.f, T.w, T.h, T.px, T.py, v, 60 + age).slice(age).map((r, m) => ({ m, mmh: r.mmh == null ? null : Math.round(r.mmh * 100) / 100 }));
  let echoes = 0;
  for (let y = Math.max(0, Math.round(T.py - 40)); y < Math.min(T.h, Math.round(T.py + 40)); y++) for (let x = Math.max(0, Math.round(T.px - 40)); x < Math.min(T.w, Math.round(T.px + 40)); x++) if (latest.f[y * T.w + x] >= 12) echoes++;
  const speed = Math.hypot(v.vx, v.vy) * km * 60;
  // Motion is where the rain goes TO: screen y points south.
  const toward = (Math.atan2(v.vx, -v.vy) * 180) / Math.PI;
  return { frameT: latest.t, age, series, echoes, moving: v.ok ? { kmh: Math.round(speed), toward: compassWord(toward) } : null,
    storm: stormCells(latest.f, T.w, T.h, T.px, T.py, { km, v }), tiles: T.tiles.length };
}
export async function radarNowcastFor(place, opts) { return radarNowcast(place, () => compute(place), opts); }

// Does the forecast expect rain or thunder soon? (Home only asks the radar then.)
export function wetSoon(fc, hours = 2) {
  const now = Date.now() / 1000, h = fc?.hourly;
  if (!h?.time) return false;
  if ((fc.current?.precipitation ?? 0) > 0) return true;
  for (let i = 0; i < h.time.length; i++) {
    if (h.time[i] < now - 3600) continue;
    if (h.time[i] > now + hours * 3600) break;
    if ((h.precipitation?.[i] ?? 0) >= 0.1 || (h.precipitation_probability?.[i] ?? 0) >= 50 || isStorm(h.weather_code?.[i]) || (h.cape?.[i] ?? 0) >= 1500) return true;
  }
  return false;
}
const snowNow = (fc) => isSnowy(fc?.current?.weather_code) || (fc?.current?.temperature_2m ?? 5) <= 0.5;
const D_km = (km) => D(km * 1000);

// The radar line under the home screen's 15-minute bars: `el` is an empty
// placeholder home.js made; it stays hidden unless there's something to say.
export function fillRadarLine(el, place, s) {
  if (!s?.fc || dataSaver() || navigator.onLine === false || !wetSoon(s.fc)) return;
  el.hidden = false;
  el.replaceChildren(h("span.muted", "Checking the radar…"));
  radarNowcastFor(place).then((r) => {
    const n = r.v;
    if (n.far || n.none) { el.hidden = true; return; }
    const words = nowcastWords(n.series, { what: snowNow(s.fc) ? "Snow" : "Rain" });
    el.replaceChildren(h("strong", "Radar: "), words || "no rain nearby.", " ", h("a", { href: "#/nowcast" }, "Next hour"));
    if (n.storm) el.append(h("span.warn.storm-line", " " + stormWords(n.storm, { D: D_km })));
  }).catch(() => { el.hidden = true; });
}

export function nowcastPage(place, s) {
  const fc = s?.fc, tz = fc?.timezone;
  const page = h("div.page.wx-nowcast", pageHead("Rain in the next hour"), placeLine(place));
  const body = h("div", loading("Reading the latest radar images…"));
  page.append(body);
  const limits = h("details.card.nowcast-limits", h("summary", h("strong", "What this can and can't do")),
    h("ul.small",
      h("li", "It takes the last three radar images (10 minutes apart), works out which way the rain is moving, and slides the newest image along that path."),
      h("li", "Good for the next 30 minutes; after that it's a rough guide. It can't see showers that haven't formed yet, or rain that grows or dies out."),
      h("li", "Radar images are already a few minutes old when they arrive, and each pixel is about 2 km wide, so small showers can slip past."),
      h("li", "Some places have no weather radar (much of the ocean, Africa, parts of Asia and South America, the polar regions). Where the radar shows nothing but the forecast says it's raining, trust the forecast."),
      h("li", "Strong cells are radar echoes of 45 dBZ or more: heavy showers and thunderstorms. This is not a lightning detector.")));
  (async () => {
    let r;
    try { r = await radarNowcastFor(place); }
    catch (e) {
      clear(body).append(empty("wifiOff", "The radar isn't available", navigator.onLine === false ? "You're offline. The radar nowcast needs a connection (it's only useful live)." : e?.status === 429 ? "The radar service is busy; try again in a minute." : "The radar service didn't answer. Try again in a moment."), limits);
      return;
    }
    const n = r.v;
    clear(body);
    if (n.far) { body.append(empty("info", "No radar this close to the pole", "Weather radars don't reach this far north or south. The 15-minute forecast on Today still works."), limits); return; }
    if (n.none) { body.append(empty("info", "No radar images right now", "The radar service has no recent images. Try again in a few minutes."), limits); return; }
    const what = snowNow(fc) ? "Snow" : "Rain";
    const words = nowcastWords(n.series, { what });
    const max = Math.max(1, ...n.series.map((x) => x.mmh || 0));
    const startT = Date.now() / 1000;
    const model = fc ? modelNowcast(fc) : "";
    const disagree = fc && (fc.current?.precipitation ?? 0) >= 0.3 && n.echoes === 0;
    body.append(
      r.stale ? h("p.small.wx-stale-note", "Showing the radar check from a few minutes ago.") : "",
      h("section.card.wx-card.nowcast-hero", h("h2", words || `No ${what.toLowerCase()} expected in the next hour.`),
        h("p.small.muted", `From radar images ${n.age <= 1 ? "just now" : n.age + " min old"} (${tTime(n.frameT, tz)}).${n.moving && n.moving.kmh >= 5 ? ` Rain areas are moving toward the ${n.moving.toward} at about ${W(n.moving.kmh)}.` : n.echoes ? " Rain areas are barely moving." : ""}`),
        !n.echoes && !disagree ? h("p.small.muted", `Nothing on the radar within about ${D(40 * kmPerPx(+place.lat) * 1000)}. Some places have no radar coverage at all; there, the 15-minute forecast on Today is the better guide.`) : null,
        disagree ? h("p.small.warn", "The forecast says it's raining here but the radar shows nothing: this spot may be outside radar coverage.") : null),
      h("section.card.wx-card", h("h2", "Minute by minute"),
        h("div.minutely.nc-bars", { "aria-hidden": "true" }, n.series.map((x) => h("div.mb" + (x.mmh >= 10 ? ".hv" : ""), { title: `${tTime(startT + x.m * 60, tz)}: ${x.mmh == null ? "no data" : intensity(x.mmh)}` }, h("i", { style: { height: Math.max(x.mmh ? 3 : 0, ((x.mmh || 0) / max) * 100) + "%" } })))),
        h("div.minutely-x.small.muted", h("span", "Now"), h("span", "+30 min"), h("span", "+60 min")),
        h("p.sr-only", "Every 10 minutes: " + n.series.filter((x) => x.m % 10 === 0).map((x) => `in ${x.m} minutes ${x.mmh == null ? "no data" : intensity(x.mmh)}`).join(", ") + "."),
        h("p.small.muted", "Bar height is how hard it falls (rain rate). Light under 2.5 mm/h, heavy over 10 mm/h.")),
      n.storm ? h("section.card.wx-card.storm-card", h("h2", "Storms nearby"), h("p", stormWords(n.storm, { D: D_km })),
        h("p.small.muted", `${n.storm.cells > 40 ? "A large area" : "A small area"} of very heavy echoes (up to ${n.storm.dbz} dBZ). If you hear thunder, you're close enough to be struck: go indoors.`)) : null,
      model ? h("p.small", h("strong", "The forecast model says: "), model) : null,
      limits,
      h("p.small.muted.credit", { html: 'Radar: <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> composite. Motion and next-hour estimate worked out on this device.' }),
      h("a.btn", { href: "#/radar" }, "Open the radar map"));
  })();
  return page;
}
