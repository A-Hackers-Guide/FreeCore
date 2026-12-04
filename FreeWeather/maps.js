// Weather maps: a Windy-style animated wind particle layer and coloured
// temperature / rain / cloud / UV / air-quality fields, drawn on canvases
// over the FreeWeather tile map from Open-Meteo forecasts sampled on a coarse
// grid (≤ 64 points per view, cached), with a 48-hour time slider. Also NASA
// GIBS satellite imagery (VIIRS true colour, yesterday's global mosaic) and
// GDACS tropical cyclones as markers.
import { h, icon, iconBtn, device, toast } from "../core/core.js";
import { TileMap } from "./radar.js";
import { grid, tropical } from "./api.js";
import * as W from "./wx.js";
import { tTime, tDay, store } from "./wx.js";
import { lonInto, lonCovers } from "./tz.js";

const OSM = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const D2R = Math.PI / 180;
const unproject = (x, y) => ({ lon: x * 360 - 180, lat: (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 2 - Math.PI / 2) / D2R });
const gibsDate = () => { const d = new Date(Date.now() - (new Date().getUTCHours() < 14 ? 2 : 1) * 86400e3); return d.toISOString().slice(0, 10); };
export const GIBS_TILE = /^https:\/\/gibs\.earthdata\.nasa\.gov\//;

// Colour scales: [value, [r,g,b,a]] stops in the data's own unit.
const SCALES = {
  temperature_2m: [[-30, [120, 60, 200, 0.75]], [-15, [70, 100, 230, 0.7]], [0, [70, 180, 230, 0.6]], [10, [90, 200, 120, 0.55]], [20, [240, 210, 60, 0.6]], [30, [245, 120, 40, 0.65]], [42, [200, 30, 60, 0.75]]],
  precipitation: [[0.05, [120, 200, 255, 0]], [0.2, [110, 190, 255, 0.55]], [1, [40, 130, 240, 0.7]], [3, [30, 90, 200, 0.8]], [6, [250, 200, 40, 0.85]], [12, [240, 80, 40, 0.9]], [25, [200, 40, 200, 0.9]]],
  cloud_cover: [[5, [255, 255, 255, 0]], [40, [235, 240, 245, 0.35]], [80, [210, 218, 226, 0.6]], [100, [180, 190, 200, 0.75]]],
  uv_index: [[0, [80, 180, 80, 0]], [1, [80, 180, 80, 0.35]], [3, [230, 200, 0, 0.55]], [6, [255, 138, 0, 0.6]], [8, [229, 56, 59, 0.65]], [11, [143, 63, 151, 0.7]]],
  us_aqi: [[0, [47, 179, 68, 0.45]], [50, [47, 179, 68, 0.5]], [100, [230, 184, 0, 0.55]], [150, [255, 138, 0, 0.6]], [200, [229, 56, 59, 0.65]], [300, [143, 63, 151, 0.7]], [400, [126, 0, 35, 0.75]]],
  wind_speed_10m: [[0, [40, 80, 160, 0.35]], [10, [40, 140, 190, 0.4]], [20, [60, 180, 120, 0.45]], [35, [230, 200, 50, 0.5]], [55, [240, 110, 40, 0.55]], [80, [200, 40, 90, 0.6]], [110, [140, 40, 160, 0.65]]],
};
function colorAt(stops, v) {
  if (v == null || isNaN(v)) return null;
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (v - a) / (b - a);
    return ca.map((x, k) => x + (cb[k] - x) * f);
  }
  return stops.at(-1)[1];
}
const LAYERS = [
  ["wind", "Wind", "navigation"], ["temp", "Temperature", "sun"], ["rain", "Rain & snow", "cloud"], ["clouds", "Clouds", "cloud"],
  ["uv", "UV", "sun"], ["air", "Air quality", "globe"], ["sat", "Satellite", "photo"],
];
const VAR = { wind: "wind_speed_10m", temp: "temperature_2m", rain: "precipitation", clouds: "cloud_cover", uv: "uv_index", air: "us_aqi" };
const LEGEND = {
  wind: () => ({ stops: SCALES.wind_speed_10m, label: (v) => Math.round(W.windVal(v)) + " " + W.windUnit() }),
  temp: () => ({ stops: SCALES.temperature_2m, label: (v) => W.T(v) }),
  rain: () => ({ stops: SCALES.precipitation.slice(1), label: (v) => (W.units().precip === "in" ? (v / 25.4).toFixed(2) : v) + (W.units().precip === "in" ? " in/h" : " mm/h") }),
  clouds: () => ({ stops: SCALES.cloud_cover, label: (v) => v + "%" }),
  uv: () => ({ stops: SCALES.uv_index, label: (v) => "UV " + v }),
  air: () => ({ stops: SCALES.us_aqi, label: (v) => "AQI " + v }),
};

export function mapsPage(place, query = {}, { onPick, tz } = {}) {
  const box = h("div.radar.wx-maps");
  const mapEl = h("div.radar-map");
  box.append(mapEl);
  const map = new TileMap(mapEl, { lat: place.lat, lon: place.lon, zoom: 5, minZoom: 2, maxZoom: 10 });
  map.addLayer({ id: "base", url: OSM, maxZoom: 19, className: "base", cors: true });
  const field = h("canvas.wx-field"), parts = h("canvas.wx-parts");
  mapEl.insertBefore(field, map.markerEl); mapEl.insertBefore(parts, map.markerEl);
  const pin = h("div.radar-pin", { html: icon("place"), title: place.name });
  map.addMarker(place.lat, place.lon, pin);

  let layer = LAYERS.some((l) => l[0] === query.layer) ? query.layer : store.get("mapLayer", "wind");
  let showStorms = query.layer === "storms" || store.get("mapStorms", false);
  if (query.layer === "storms") layer = store.get("mapLayer", "wind");
  let data = null, aq = null, ti = 0, playing = false, timer = 0, sat = null, loadingNow = false, lastFetch = 0, stormMarkers = [];
  // Reduced motion (or a slow device): static wind arrows instead of moving particles.
  const isStill = () => device.lowEnd || document.documentElement.hasAttribute("data-reducemotion");
  let still = isStill();

  // UI.
  const status = h("span.small.muted.map-status");
  const chips = h("div.tmap-ui.map-layers.chips", { role: "tablist", "aria-label": "Map layer" });
  const drawChips = () => chips.replaceChildren(...LAYERS.map(([id, label, ic]) => h("button.chip" + (id === layer ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(id === layer), onclick: () => setLayer(id) }, h("span", { html: icon(ic), style: "display:contents" }), label)),
    h("button.chip" + (showStorms ? ".on" : ""), { type: "button", "aria-pressed": String(showStorms), onclick: () => { showStorms = !showStorms; store.set("mapStorms", showStorms); drawChips(); storms(); } }, h("span", { html: icon("warning"), style: "display:contents" }), "Storms"));
  drawChips();
  const time = h("strong.radar-time", "Loading…");
  const slider = h("input.range", { type: "range", min: "0", max: "47", value: "0", "aria-label": "Forecast hour", oninput: () => { ti = +slider.value; paint(); } });
  const playBtn = iconBtn("play", "Play", () => toggle(), "fill");
  // Text alternative: the value at the place's pin for the hour shown.
  const readout = h("p.tmap-ui.map-readout.small", { role: "status", "aria-live": "polite" });
  const bar = h("div.tmap-ui.radar-bar", playBtn, h("div.radar-tl", time, slider), status);
  const zoom = h("div.tmap-ui.radar-zoom", iconBtn("add", "Zoom in", () => map.zoomBy(1)), iconBtn("remove", "Zoom out", () => map.zoomBy(-1)), iconBtn("myLocation", "Back to " + place.name, () => map.setView(place.lat, place.lon, 5)));
  const legend = h("div.tmap-ui.map-legend");
  const credit = h("div.tmap-ui.radar-credit");
  box.append(chips, zoom, legend, readout, bar, credit);

  function setLayer(id) {
    layer = id; store.set("mapLayer", id); drawChips();
    if (sat) { map.removeLayer(sat); sat = null; }
    if (id === "sat") {
      const date = gibsDate();
      sat = map.addLayer({ id: "sat", url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`, maxZoom: 9, className: "sat", cors: true });
    }
    bar.hidden = id === "sat";
    updateCredit();
    drawLegend();
    ensureData(true);
    resetParticles();
    paint();
  }
  function updateCredit() {
    const id = layer;
    credit.innerHTML = id === "sat" ? `Imagery <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a> (VIIRS NOAA-20, ${gibsDate()}) · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM</a>`
      : `Forecast <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>${id === "air" ? " (CAMS)" : ""} · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM</a>`;
    if (showStorms) credit.insertAdjacentHTML("beforeend", ' · Storms <a href="https://www.gdacs.org" target="_blank" rel="noopener">GDACS</a>');
  }
  function drawLegend() {
    if (layer === "sat") { legend.replaceChildren(h("span.small", "True colour, yesterday (clouds as seen from space)")); return; }
    const L = LEGEND[layer](), st = L.stops;
    const grad = st.map(([v, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0.5, c[3])}) ${((v - st[0][0]) / (st.at(-1)[0] - st[0][0])) * 100}%`).join(",");
    legend.replaceChildren(h("span.small", L.label(st[0][0])), h("i", { style: { background: `linear-gradient(90deg, ${grad})` } }), h("span.small", L.label(st.at(-1)[0])));
  }

  /* ---------- data ---------- */
  function viewBox() {
    const w = mapEl.clientWidth, hh = mapEl.clientHeight;
    if (!w || !hh) return null;
    const ws = 256 * 2 ** map.z, left = map.x * ws - w / 2, top = map.y * ws - hh / 2;
    const a = unproject(left / ws, top / ws), b = unproject((left + w) / ws, (top + hh) / ws);
    return { lat0: b.lat, lat1: a.lat, lon0: a.lon, lon1: b.lon, w, hh };
  }
  function inside(v, d) {
    if (!d) return false;
    const B = d.box, sv = Math.min(360, v.lon1 - v.lon0), sb = B.lon1 - B.lon0;
    // Longitudes may be unwrapped (a view across the ±180° meridian runs 170…190).
    return v.lat0 >= B.lat0 - 0.01 && v.lat1 <= B.lat1 + 0.01 && lonCovers(B, v) && (sb >= 359 || sv / sb > 0.35);
  }
  let fetchT = 0;
  function ensureData(now = false) {
    clearTimeout(fetchT);
    fetchT = setTimeout(load, now ? 0 : 700);
  }
  async function load() {
    if (layer === "sat" || !box.isConnected) return;
    const v = viewBox(); if (!v) return;
    const wantAq = layer === "air";
    if (inside(v, wantAq ? aq : data)) { paint(); return; }
    // Gentle on the free service: at most one grid request every 3 seconds.
    const wait = 3000 - (Date.now() - lastFetch);
    if (wait > 0) { fetchT = setTimeout(load, wait); return; }
    const pad = 0.25, dLat = v.lat1 - v.lat0, dLon = v.lon1 - v.lon0;
    const snap = (x, s) => Math.round(x / s) * s, st = dLon > 60 ? 2 : dLon > 15 ? 0.5 : 0.1;
    const b = { lat0: Math.max(-84, snap(v.lat0 - dLat * pad, st)), lat1: Math.min(84, snap(v.lat1 + dLat * pad, st)), lon0: snap(v.lon0 - dLon * pad, st), lon1: snap(v.lon1 + dLon * pad, st) };
    if (b.lon1 - b.lon0 >= 360) { b.lon0 = -180; b.lon1 = 180; }
    const aspect = (b.lon1 - b.lon0) / Math.max(1, b.lat1 - b.lat0);
    b.nx = Math.max(4, Math.min(12, Math.round(Math.sqrt(64 * aspect)))); b.ny = Math.max(4, Math.min(12, Math.floor(64 / b.nx)));
    loadingNow = true; lastFetch = Date.now(); status.textContent = "Loading…";
    try {
      const g = await grid(b, wantAq ? "aq" : "wx");
      if (wantAq) aq = g; else data = g;
      status.textContent = "";
      prepWind(); resetParticles(); paint();
    } catch (e) {
      status.textContent = navigator.onLine === false ? "Offline: map data needs a connection" : e?.status === 429 ? "Busy, retrying soon…" : "Map data unavailable";
      if (e?.status === 429 && box.isConnected) ensureData(false);
    } finally { loadingNow = false; }
  }

  /* ---------- sampling ---------- */
  const cur = () => (layer === "air" ? aq : data);
  function sampler(d, name, t) {
    if (!d || !d.v[name]) return null;
    const { box: B, time } = d, n = B.nx * B.ny, arr = d.v[name], off = Math.min(t, time.length - 1) * n;
    const full = B.lon1 - B.lon0 >= 359.9;
    return (lat, lon) => {
      lon = lonInto(lon, B.lon0, B.lon1);
      let gx = ((lon - B.lon0) / (B.lon1 - B.lon0)) * (B.nx - 1);
      if (full) gx = Math.max(0, Math.min(B.nx - 1, gx));
      const gy = ((lat - B.lat0) / (B.lat1 - B.lat0)) * (B.ny - 1);
      if (gx < 0 || gy < 0 || gx > B.nx - 1 || gy > B.ny - 1) return NaN;
      const i = Math.min(B.nx - 2, Math.floor(gx)), j = Math.min(B.ny - 2, Math.floor(gy)), fx = gx - i, fy = gy - j;
      const a = arr[off + j * B.nx + i], b = arr[off + j * B.nx + i + 1], c = arr[off + (j + 1) * B.nx + i], e = arr[off + (j + 1) * B.nx + i + 1];
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
    };
  }
  // u/v (km/h, east / north) per grid point for the current hour, interleaved.
  let U = null, V = null, UV = null, prepKey = "";
  function prepWind() {
    if (!data) return;
    const n = data.box.nx * data.box.ny, t = Math.min(ti, data.time.length - 1), off = t * n;
    const k = t + "|" + data.time[0] + "|" + n + "|" + data.box.lon0 + "|" + data.box.lat0;
    if (k === prepKey && UV) return;
    prepKey = k;
    U = { ...data, v: { u: new Float32Array(n) } }; V = { ...data, v: { v: new Float32Array(n) } };
    U.time = V.time = [0];
    UV = new Float32Array(n * 2);
    for (let p = 0; p < n; p++) {
      const s = data.v.wind_speed_10m[off + p], d = data.v.wind_direction_10m[off + p] * D2R;
      U.v.u[p] = UV[p * 2] = -s * Math.sin(d); V.v.v[p] = UV[p * 2 + 1] = -s * Math.cos(d);
    }
  }

  /* ---------- painting ---------- */
  function paint() {
    const d = cur();
    if (d) {
      const t = Math.min(ti, d.time.length - 1);
      time.textContent = `${tDay(d.time[t], tz)} ${tTime(d.time[t], tz)}${t === 0 ? " · now" : ` · +${t} h`}`;
      slider.max = String(d.time.length - 1);
    }
    paintField();
    if (layer === "wind") { prepWind(); if (still) paintArrows(); } else clearParts();
    readPlace(d);
    kick();
  }
  // "Wind at Paris: 24 km/h from the SW" for screen readers and anyone who
  // can't tell the colours apart.
  function readPlace(d) {
    if (layer === "sat" || !d) { readout.textContent = layer === "sat" ? "Satellite picture: true colour, from yesterday." : ""; return; }
    const name = VAR[layer], f = sampler(d, name, ti), v = f ? f(place.lat, place.lon) : NaN;
    if (isNaN(v)) { readout.textContent = ""; return; }
    const t = Math.min(ti, d.time.length - 1), when = `${tDay(d.time[t], tz)} ${tTime(d.time[t], tz)}`;
    let txt;
    if (layer === "wind") {
      const fu = sampler(U, "u", 0), fv = sampler(V, "v", 0), u = fu ? fu(place.lat, place.lon) : 0, w = fv ? fv(place.lat, place.lon) : 0;
      txt = `Wind at ${place.name}: ${W.W(v)} from the ${W.dirName((Math.atan2(-u, -w) / D2R + 360) % 360)}`;
    } else txt = `${LAYERS.find((x) => x[0] === layer)[1]} at ${place.name}: ${LEGEND[layer]().label(Math.round(v * 10) / 10)}`;
    readout.textContent = `${txt} · ${when}`;
  }
  function paintField() {
    const w = mapEl.clientWidth, hh = mapEl.clientHeight, d = cur();
    const g = field.getContext("2d");
    if (!w || !hh || layer === "sat" || !d) { field.width = 1; field.height = 1; g.clearRect(0, 0, 1, 1); return; }
    const sc = 6, cw = Math.ceil(w / sc), ch = Math.ceil(hh / sc);
    field.width = cw; field.height = ch;
    const name = VAR[layer], f = sampler(d, name, ti), stops = SCALES[name];
    if (!f) return;
    const ws = 256 * 2 ** map.z, left = map.x * ws - w / 2, top = map.y * ws - hh / 2;
    const img = g.createImageData(cw, ch), px = img.data;
    const lons = Array.from({ length: cw }, (_, i) => unproject((left + i * sc + sc / 2) / ws, 0).lon);
    for (let j = 0; j < ch; j++) {
      const lat = unproject(0, (top + j * sc + sc / 2) / ws).lat;
      for (let i = 0; i < cw; i++) {
        const c = colorAt(stops, f(lat, lons[i]));
        if (!c) continue;
        const k = (j * cw + i) * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = c[3] * 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  /* ---------- wind particles ---------- */
  // Particles live in typed arrays (x, y, age) and the per-pixel-row latitude
  // is a lookup table rebuilt on move/resize, so a frame does no trig and
  // allocates nothing: ~3× less main-thread time on a throttled phone.
  let PX = new Float32Array(0), PY = new Float32Array(0), PA = new Uint8Array(0), NP = 0, raf = 0, rowLat = new Float32Array(0), viewKey = "";
  const pctx = parts.getContext("2d");
  function resetParticles() {
    still = isStill();
    const w = mapEl.clientWidth, hh = mapEl.clientHeight;
    parts.width = w; parts.height = hh;
    NP = layer === "wind" && !still ? Math.round(Math.min(device.lowEnd ? 500 : 1600, (w * hh) / 500)) : 0;
    PX = new Float32Array(NP); PY = new Float32Array(NP); PA = new Uint8Array(NP);
    for (let i = 0; i < NP; i++) { PX[i] = Math.random() * w; PY[i] = Math.random() * hh; PA[i] = (Math.random() * 80) | 0; }
    viewKey = "";
    kick();
  }
  // The particle loop only runs while it has something to animate (wind layer,
  // motion allowed, data loaded, tab visible); otherwise it stops and is
  // restarted by kick() instead of spinning 60 times a second for nothing.
  function kick() { if (!raf && box.isConnected) raf = requestAnimationFrame(frame); }
  const onVis = () => { if (!box.isConnected) { document.removeEventListener("visibilitychange", onVis); return; } if (!document.hidden) kick(); };
  document.addEventListener("visibilitychange", onVis);
  function viewLUT(w, hh, ws, top) {
    const k = w + "|" + hh + "|" + ws + "|" + top;
    if (k === viewKey) return;
    viewKey = k;
    rowLat = new Float32Array(hh + 1);
    for (let y = 0; y <= hh; y++) rowLat[y] = unproject(0, (top + y) / ws).lat;
  }
  function clearParts() { pctx.clearRect(0, 0, parts.width, parts.height); }
  function windAt(x, y, ws, left, top, fu, fv) {
    const ll = unproject((left + x) / ws, (top + y) / ws);
    return [fu(ll.lat, ll.lon), fv(ll.lat, ll.lon)];
  }
  function frame() {
    if (!box.isConnected) { cancelAnimationFrame(raf); clearInterval(timer); ro.disconnect(); return; }
    if (layer !== "wind" || still || !UV || !NP || document.hidden) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const w = parts.width, hh = parts.height, ws = 256 * 2 ** map.z, left = map.x * ws - w / 2, top = map.y * ws - hh / 2;
    viewLUT(w, hh, ws, top);
    const B = data.box, nx = B.nx, ny = B.ny, spanLon = B.lon1 - B.lon0, spanLat = B.lat1 - B.lat0, full = spanLon >= 359.9;
    const kx = (nx - 1) / spanLon, ky = (ny - 1) / spanLat, lonPerPx = 360 / ws, lon0 = (left / ws) * 360 - 180;
    pctx.globalCompositeOperation = "destination-in"; pctx.fillStyle = "rgba(0,0,0,.92)"; pctx.fillRect(0, 0, w, hh);
    pctx.globalCompositeOperation = "source-over";
    pctx.strokeStyle = "rgba(255,255,255,.9)"; pctx.lineWidth = 1.4; pctx.beginPath();
    for (let i = 0; i < NP; i++) {
      const x = PX[i], y = PY[i];
      let lon = lon0 + x * lonPerPx;
      if (lon < B.lon0) lon += 360; else if (lon > B.lon1) lon -= 360;
      let gx = (lon - B.lon0) * kx;
      if (full) gx = gx < 0 ? 0 : gx > nx - 1 ? nx - 1 : gx;
      const gy = (rowLat[y | 0] - B.lat0) * ky;
      if (!(gx >= 0 && gy >= 0 && gx <= nx - 1 && gy <= ny - 1) || PA[i]++ > 90) { PX[i] = Math.random() * w; PY[i] = Math.random() * hh; PA[i] = 0; continue; }
      const ix = gx < nx - 1 ? gx | 0 : nx - 2, iy = gy < ny - 1 ? gy | 0 : ny - 2, fx = gx - ix, fy = gy - iy;
      const a = (iy * nx + ix) * 2, c = a + nx * 2;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const u = UV[a] * w00 + UV[a + 2] * w10 + UV[c] * w01 + UV[c + 2] * w11;
      const v = UV[a + 1] * w00 + UV[a + 3] * w10 + UV[c + 1] * w01 + UV[c + 3] * w11;
      if (u !== u) { PX[i] = Math.random() * w; PY[i] = Math.random() * hh; PA[i] = 0; continue; } // NaN: no data there
      const nxp = x + u * 0.045, nyp = y - v * 0.045;
      pctx.moveTo(x, y); pctx.lineTo(nxp, nyp);
      if (nxp < 0 || nyp < 0 || nxp >= w || nyp >= hh) { PX[i] = Math.random() * w; PY[i] = Math.random() * hh; PA[i] = 0; }
      else { PX[i] = nxp; PY[i] = nyp; }
    }
    pctx.stroke();
  }
  // Reduced motion: a static grid of arrows instead of moving particles.
  function paintArrows() {
    const w = mapEl.clientWidth, hh = mapEl.clientHeight;
    parts.width = w; parts.height = hh; clearParts();
    if (!U) return;
    const ws = 256 * 2 ** map.z, left = map.x * ws - w / 2, top = map.y * ws - hh / 2, fu = sampler(U, "u", 0), fv = sampler(V, "v", 0);
    pctx.strokeStyle = "rgba(20,30,40,.75)"; pctx.fillStyle = pctx.strokeStyle; pctx.lineWidth = 1.6;
    for (let y = 30; y < hh; y += 56) for (let x = 30; x < w; x += 56) {
      const [u, v] = windAt(x, y, ws, left, top, fu, fv); if (isNaN(u)) continue;
      const s = Math.hypot(u, v), a = Math.atan2(-v, u), L = 8 + Math.min(18, s / 3);
      pctx.save(); pctx.translate(x, y); pctx.rotate(a);
      pctx.beginPath(); pctx.moveTo(-L / 2, 0); pctx.lineTo(L / 2, 0); pctx.stroke();
      pctx.beginPath(); pctx.moveTo(L / 2 + 2, 0); pctx.lineTo(L / 2 - 5, -4); pctx.lineTo(L / 2 - 5, 4); pctx.fill();
      pctx.restore();
    }
  }

  /* ---------- storms ---------- */
  function storms() {
    stormMarkers.forEach((m) => map.removeMarker(m)); stormMarkers = [];
    updateCredit();
    if (!showStorms) return;
    tropical().then((r) => {
      if (!showStorms) return;
      const act = r.v.filter((x) => x.current);
      if (!act.length) toast("No active tropical cyclones right now.");
      stormMarkers = act.map((x) => map.addMarker(x.lat, x.lon, h("div.storm-pin." + (x.level || "green"), { title: `${x.name} (${x.level || "green"} alert)` }, h("span", { html: icon("warning") }), h("b", x.name))));
    }).catch(() => toast("Couldn't load tropical storms (GDACS)."));
  }

  /* ---------- time ---------- */
  function toggle(on = !playing) {
    playing = on; clearInterval(timer);
    playBtn.innerHTML = icon(playing ? "pause" : "play"); playBtn.title = playing ? "Pause" : "Play";
    if (playing) timer = setInterval(() => { const d = cur(); if (!d || !box.isConnected) return toggle(false); ti = (ti + 1) % d.time.length; slider.value = String(ti); paint(); }, 750);
  }

  map.on("move", () => { clearParts(); paintField(); if (layer === "wind") { resetParticles(); if (still) paintArrows(); } ensureData(); });
  map.on("click", (ll) => {
    const d = cur(); const name = VAR[layer];
    const f = layer === "sat" ? null : sampler(d, name, ti);
    const v = f ? f(ll.lat, ll.lon) : NaN;
    const L = LEGEND[layer];
    const txt = isNaN(v) ? `${ll.lat.toFixed(2)}, ${ll.lon.toFixed(2)}` : `${LAYERS.find((x) => x[0] === layer)[1]}: ${layer === "wind" ? W.W(v) : L().label(Math.round(v * 10) / 10)}`;
    toast(txt, { action: "Forecast here", onAction: () => onPick && onPick(ll.lat, ll.lon) });
  });
  let roSeen = false;
  const ro = new ResizeObserver(() => { if (!box.isConnected) { if (roSeen) ro.disconnect(); return; } roSeen = true; paintField(); resetParticles(); if (still && layer === "wind") paintArrows(); });
  ro.observe(mapEl);
  box.map = map; box.toggle = toggle; box.step = (dlt) => { const d = cur(); if (!d) return; ti = (ti + dlt + d.time.length) % d.time.length; slider.value = String(ti); paint(); };
  setLayer(layer);
  storms();
  kick();
  return box;
}
