// Sun & moon, computed on the device (after Vladimir Agafonkin's SunCalc, BSD):
// position, sunrise/sunset, golden and blue hour, moon phase, moonrise/set.
// #/sky?lat&lon&t draws the sun's path and directions on the map, with a time
// slider to see where the light comes from at any hour.
import { h, clear, fmt } from "../core/core.js";
import { formatLatLon, compassShort } from "./geo.js";
import { app, ico, ibtn, header } from "./ui.js";
import { latLon } from "./safe.js";
import { localTime } from "./travel.js";

const PI = Math.PI, rad = PI / 180, dayMs = 864e5, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397;
const toJulian = (d) => d.valueOf() / dayMs - 0.5 + J1970;
const fromJulian = (j) => new Date((j + 0.5 - J1970) * dayMs);
const toDays = (d) => toJulian(d) - J2000;
const rightAscension = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declination = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const azimuth = (H, phi, dec) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitude = (H, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const siderealTime = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;
const astroRefraction = (h0) => { const hh = h0 < 0 ? 0 : h0; return 0.0002967 / Math.tan(hh + 0.00312536 / (hh + 0.08901179)); };
const solarMeanAnomaly = (d) => rad * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (M) => M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + PI;
const sunCoords = (d) => { const L = eclipticLongitude(solarMeanAnomaly(d)); return { dec: declination(L, 0), ra: rightAscension(L, 0) }; };
const toCompass = (az) => ((az / rad + 180) % 360 + 360) % 360; // SunCalc azimuth is from south

// { azimuth (compass degrees), altitude (degrees) }
export function sunPosition(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date), c = sunCoords(d), H = siderealTime(d, lw) - c.ra;
  return { azimuth: toCompass(azimuth(H, phi, c.dec)), altitude: altitude(H, phi, c.dec) / rad };
}
const TIMES = [[-0.833, "sunrise", "sunset"], [-6, "dawn", "dusk"], [-4, "blueEnd", "blueStart"], [6, "goldenEnd", "goldenStart"], [-12, "nauticalDawn", "nauticalDusk"], [-18, "nightEnd", "night"]];
const J0 = 0.0009;
const julianCycle = (d, lw) => Math.round(d - J0 - lw / (2 * PI));
const approxTransit = (Ht, lw, n) => J0 + (Ht + lw) / (2 * PI) + n;
const solarTransitJ = (ds, M, L) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
const hourAngle = (h0, phi, d) => Math.acos((Math.sin(h0) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d)));
// All the day's sun events (Date or null when the sun never reaches that angle).
export function sunEvents(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date), n = julianCycle(d, lw), ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds), L = eclipticLongitude(M), dec = declination(L, 0), Jnoon = solarTransitJ(ds, M, L);
  const r = { noon: fromJulian(Jnoon) };
  for (const [ang, rise, set] of TIMES) {
    const w = hourAngle(ang * rad, phi, dec);
    if (isNaN(w)) { r[rise] = r[set] = null; continue; }
    const Jset = solarTransitJ(approxTransit(w, lw, n), M, L), Jrise = Jnoon - (Jset - Jnoon);
    r[rise] = fromJulian(Jrise); r[set] = fromJulian(Jset);
  }
  r.polar = r.sunrise ? null : sunPosition(r.noon, lat, lon).altitude > 0 ? "day" : "night";
  return r;
}
function moonCoords(d) {
  const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F), dt = 385001 - 20905 * Math.cos(M);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: dt };
}
export function moonPosition(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date), c = moonCoords(d), H = siderealTime(d, lw) - c.ra;
  let alt = altitude(H, phi, c.dec); alt += astroRefraction(alt);
  return { azimuth: toCompass(azimuth(H, phi, c.dec)), altitude: alt / rad, distance: c.dist };
}
export function moonIllumination(date) {
  const d = toDays(date), s = sunCoords(d), m = moonCoords(d), sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / PI };
}
const hoursLater = (d, hr) => new Date(d.valueOf() + hr * dayMs / 24);
export function moonTimes(date, lat, lon, midnight) {
  const t = midnight ? new Date(midnight) : new Date(date); if (!midnight) t.setHours(0, 0, 0, 0);
  const hc = 0.133 * rad;
  let h0 = moonPosition(t, lat, lon).altitude * rad - hc, rise, set, ye = 0;
  for (let i = 1; i <= 24; i += 2) {
    const h1 = moonPosition(hoursLater(t, i), lat, lon).altitude * rad - hc, h2 = moonPosition(hoursLater(t, i + 1), lat, lon).altitude * rad - hc;
    const a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a);
    ye = (a * xe + b) * xe + h1;
    const dd = b * b - 4 * a * h1;
    let roots = 0, x1 = 0, x2 = 0;
    if (dd >= 0) { const dx = Math.sqrt(dd) / (Math.abs(a) * 2); x1 = xe - dx; x2 = xe + dx; if (Math.abs(x1) <= 1) roots++; if (Math.abs(x2) <= 1) roots++; if (x1 < -1) x1 = x2; }
    if (roots === 1) { if (h0 < 0) rise = i + x1; else set = i + x1; }
    else if (roots === 2) { rise = i + (ye < 0 ? x2 : x1); set = i + (ye < 0 ? x1 : x2); }
    if (rise && set) break;
    h0 = h2;
  }
  const r = {};
  if (rise) r.rise = hoursLater(t, rise);
  if (set) r.set = hoursLater(t, set);
  if (!rise && !set) r[ye > 0 ? "alwaysUp" : "alwaysDown"] = true;
  return r;
}
const PHASES = [[0.0625, "New moon", "🌑"], [0.1875, "Waxing crescent", "🌒"], [0.3125, "First quarter", "🌓"], [0.4375, "Waxing gibbous", "🌔"], [0.5625, "Full moon", "🌕"],
  [0.6875, "Waning gibbous", "🌖"], [0.8125, "Last quarter", "🌗"], [0.9375, "Waning crescent", "🌘"], [1.01, "New moon", "🌑"]];
export const moonPhaseName = (p) => { const x = PHASES.find((q) => p < q[0]); return { name: x[1], emoji: x[2] }; };

/* ------------------------------------------------ map overlay + view */
const S = { pt: null, t: null, zone: null };
// Times are shown in the place's own time zone (from Open-Meteo), so sunrise
// in Tokyo reads as a Tokyo time even when you're in New York.
const zoneParts = (t, zone) => {
  const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: zone || undefined, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(t)) o[p.type] = +p.value;
  return { y: o.year, mo: o.month, d: o.day, H: o.hour % 24, M: o.minute };
};
const zoneOffset = (t, zone) => { const p = zoneParts(t, zone); return Date.UTC(p.y, p.mo - 1, p.d, p.H, p.M) - Math.floor(t / 60000) * 60000; };
const zoneMidnight = (t) => { const p = zoneParts(t, S.zone); return fromZone(p.y, p.mo, p.d, 0, 0, S.zone); };
const fromZone = (y, mo, d, H, M, zone) => { const g = Date.UTC(y, mo - 1, d, H, M); let t = g - zoneOffset(g, zone); t = g - zoneOffset(t, zone); return new Date(t); };
function drawSky(ctx, m) {
  if (!S.pt) return;
  const [lon, lat] = S.pt, t = S.t || new Date();
  const [cx, cy] = m.project(lon, lat);
  const L = Math.min(m.W, m.H) * 0.3;
  const dir = (az, r) => { const a = (az - m.bearing) * rad; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
  // Horizon ring + compass ticks.
  ctx.beginPath(); ctx.arc(cx, cy, L, 0, PI * 2); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([]);
  const ev = sunEvents(t, lat, lon);
  const ray = (az, col, w, dash) => { const [x, y] = dir(az, L); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); return [x, y]; };
  const label = (txt, x, y, col) => { ctx.font = "700 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); };
  ctx.lineCap = "round";
  if (ev.sunrise) { const p = ray(sunPosition(ev.sunrise, lat, lon).azimuth, "#f0a020", 3); label("Sunrise " + clk(ev.sunrise), p[0], p[1] - 12, "#a35f00"); }
  if (ev.sunset) { const p = ray(sunPosition(ev.sunset, lat, lon).azimuth, "#e0405e", 3); label("Sunset " + clk(ev.sunset), p[0], p[1] - 12, "#a3203a"); }
  // The sun's path today on a sky dome (centre = overhead, ring = horizon).
  const day0 = zoneMidnight(t);
  ctx.beginPath(); let started = false;
  for (let k = 0; k <= 24 * 4; k++) {
    const p = sunPosition(new Date(day0.getTime() + k * 15 * 60e3), lat, lon);
    if (p.altitude < 0) { started = false; continue; }
    const [x, y] = dir(p.azimuth, L * (90 - p.altitude) / 90);
    started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
  }
  ctx.strokeStyle = "rgba(240,160,32,.9)"; ctx.lineWidth = 2.5; ctx.stroke();
  for (let hr = 0; hr < 24; hr++) {
    const p = sunPosition(new Date(day0.getTime() + hr * 36e5), lat, lon);
    if (p.altitude < 0) continue;
    const [x, y] = dir(p.azimuth, L * (90 - p.altitude) / 90);
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, PI * 2); ctx.fillStyle = "#a35f00"; ctx.fill();
    if (hr % 3 === 0) label(String(hr).padStart(2, "0"), x + 12, y, "#a35f00");
  }
  // Moon now.
  const mp = moonPosition(t, lat, lon);
  if (mp.altitude > 0) { const [x, y] = dir(mp.azimuth, L * (90 - mp.altitude) / 90); ray(mp.azimuth, "rgba(80,110,170,.75)", 2, [5, 5]); ctx.beginPath(); ctx.arc(x, y, 7, 0, PI * 2); ctx.fillStyle = "#cfd8e8"; ctx.fill(); ctx.strokeStyle = "#50648c"; ctx.lineWidth = 1.5; ctx.stroke(); }
  // Sun at the chosen time.
  const sp = sunPosition(t, lat, lon);
  if (sp.altitude > -1) {
    const [x, y] = dir(sp.azimuth, L * (90 - Math.max(0, sp.altitude)) / 90);
    ray(sp.azimuth, "rgba(232,163,23,.95)", 3.5);
    ctx.beginPath(); ctx.arc(x, y, 10, 0, PI * 2); ctx.fillStyle = "#ffcf33"; ctx.fill(); ctx.strokeStyle = "#a35f00"; ctx.lineWidth = 2; ctx.stroke();
    // Shadow direction (opposite the sun), length grows as the sun gets low.
    const len = Math.min(L, 18 / Math.tan(Math.max(3, sp.altitude) * rad));
    const [sx, sy] = dir(sp.azimuth + 180, len);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.strokeStyle = "rgba(20,22,28,.55)"; ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, PI * 2); ctx.fillStyle = "#111"; ctx.fill();
}

const dur = (ms) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
const clk = (d) => (d ? (S.zone ? new Date(d).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: S.zone }) : fmt.clock(d)) : "–");
export function skyView(params, query, isCurrent) {
  app.view("sky", "half");
  app.setSearchText("");
  const ll = latLon(query.lat, query.lon); // a link's coordinates: finite and on Earth
  let lat = ll ? ll.lat : NaN, lon = ll ? ll.lon : NaN;
  if (!ll) [lon, lat] = app.map.getCenter();
  S.pt = [lon, lat];
  S.t = query.t && isFinite(new Date(+query.t)) ? new Date(+query.t) : null;
  const marker = app.addViewMarker({ lon, lat, el: h("div.fm-dot.start", { title: "Sun & moon point" }) });
  if (!app.inView(lon, lat)) app.focus(lon, lat, Math.max(app.map.zoom, 13));
  app.map.addLayer({ id: "sky", z: 13, draw: drawSky });
  let picking = false, liveT = null;
  const sub = h("span");
  const body = h("div");
  const dateIn = h("input.input.sm", { type: "date", "aria-label": "Date" });
  const slider = h("input.range", { type: "range", min: 0, max: 1439, step: 5, "aria-label": "Time of day" });
  const timeLbl = h("b.fm-skytime");
  const node = h("div.fm-sky", header("Sun & moon", { sub, onClose: app.back }),
    h("div.fm-skyctl", h("div.row", dateIn, timeLbl, h("button.btn.sm", { type: "button", onclick: () => { S.t = null; sync(); } }, "Now")), slider),
    h("div.fm-actions", h("button.btn.sm", { type: "button", onclick: () => { picking = true; app.root.classList.add("picking"); if (matchMedia("(max-width: 760px)").matches) app.sheet.set("peek", { peek: 150 }); } }, ico("place"), "Choose another point")),
    body);
  app.onMapClick = (ev) => {
    if (!picking) return false;
    picking = false; app.root.classList.remove("picking"); app.sheet.set("half");
    [lon, lat] = ev.lngLat; S.pt = [lon, lat]; marker.setLngLat(lon, lat); sync(); loadZone();
    return true;
  };
  dateIn.addEventListener("change", () => { const [y, mo, d] = dateIn.value.split("-").map(Number); if (!y) return; const p = zoneParts(S.t || Date.now(), S.zone); S.t = fromZone(y, mo, d, p.H, p.M, S.zone); sync(); });
  slider.addEventListener("input", () => { const p = zoneParts(S.t || Date.now(), S.zone); S.t = fromZone(p.y, p.mo, p.d, Math.floor(+slider.value / 60), +slider.value % 60, S.zone); sync(false); });
  const zoneNote = h("span");
  const loadZone = () => {
    S.zone = null; zoneNote.textContent = "";
    localTime(lat, lon).then((z) => {
      if (!isCurrent() || !z.zone) return;
      const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
      let ok = true; try { new Intl.DateTimeFormat("en", { timeZone: z.zone }); } catch { ok = false; }
      if (ok && z.zone !== mine && Math.abs(z.diffH) > 0.01) { S.zone = z.zone; zoneNote.textContent = ` · times in ${z.zone.replace(/_/g, " ")}`; sync(); }
    }).catch(() => {});
  };
  const sync = (full = true) => {
    const t = S.t || new Date();
    app.setHash(`/sky?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}${S.t ? "&t=" + S.t.getTime() : ""}`);
    clear(sub).append(formatLatLon(lat, lon, 4) + (S.t ? "" : " · now"), zoneNote);
    const zp = zoneParts(t, S.zone);
    dateIn.value = `${zp.y}-${String(zp.mo).padStart(2, "0")}-${String(zp.d).padStart(2, "0")}`;
    slider.value = zp.H * 60 + zp.M;
    timeLbl.textContent = clk(t);
    slider.setAttribute("aria-valuetext", clk(t));
    app.map.redraw();
    if (full || true) renderInfo(t);
  };
  const renderInfo = (t) => {
    const ev = sunEvents(t, lat, lon), sp = sunPosition(t, lat, lon), mp = moonPosition(t, lat, lon), mi = moonIllumination(t), ph = moonPhaseName(mi.phase), mt = moonTimes(t, lat, lon, zoneMidnight(t));
    const dayLen = ev.sunrise && ev.sunset ? dur(ev.sunset - ev.sunrise) : ev.polar === "day" ? "24 h (midnight sun)" : ev.polar === "night" ? "0 h (polar night)" : "–";
    clear(body).append(
      h("div.fm-stats",
        h("div.fm-stat", h("span", "Sun"), h("b", sp.altitude > 0 ? `${Math.round(sp.altitude)}° up, ${compassShort(sp.azimuth)}` : `below horizon (${Math.round(sp.altitude)}°)`)),
        h("div.fm-stat", h("span", "Sunrise"), h("b", clk(ev.sunrise))),
        h("div.fm-stat", h("span", "Sunset"), h("b", clk(ev.sunset))),
        h("div.fm-stat", h("span", "Daylight"), h("b", dayLen)),
        h("div.fm-stat", h("span", "Solar noon"), h("b", `${clk(ev.noon)} · ${Math.round(sunPosition(ev.noon, lat, lon).altitude)}°`))),
      h("div.fm-sec", "Light for photos"),
      h("div.list.fm-skylist",
        skyRow("☀️", "Golden hour (morning)", ev.blueEnd && ev.goldenEnd ? `${clk(ev.blueEnd)} – ${clk(ev.goldenEnd)}` : "–"),
        skyRow("🌅", "Golden hour (evening)", ev.goldenStart && ev.blueStart ? `${clk(ev.goldenStart)} – ${clk(ev.blueStart)}` : "–"),
        skyRow("🔵", "Blue hour", ev.dawn && ev.blueEnd ? `${clk(ev.dawn)} – ${clk(ev.blueEnd)} and ${clk(ev.blueStart)} – ${clk(ev.dusk)}` : "–"),
        skyRow("🌆", "Civil twilight", ev.dawn ? `dawn ${clk(ev.dawn)} · dusk ${clk(ev.dusk)}` : "–")),
      h("div.fm-sec", "Moon"),
      h("div.fm-moon", h("span.fm-moonemoji", ph.emoji), h("div.grow", h("b", ph.name), h("div.muted.small", `${Math.round(mi.fraction * 100)}% lit · ${mp.altitude > 0 ? `${Math.round(mp.altitude)}° up, ${compassShort(mp.azimuth)}` : "below the horizon"}`),
        h("div.muted.small", mt.alwaysUp ? "Up all day" : mt.alwaysDown ? "Down all day" : `Rises ${clk(mt.rise)} · sets ${clk(mt.set)}`))),
      h("p.muted.small.fm-hint", "Yellow: the sun's path today (hours marked) and where it is now; dark line: shadow direction; orange/red: sunrise and sunset directions. Calculated on your device."));
  };
  const skyRow = (emoji, title, sub2) => h("div.item", h("span.fm-wxemoji.sm", emoji), h("span.meta", h("span.title", title), h("span.sub", sub2)));
  liveT = setInterval(() => { if (!S.t && isCurrent()) sync(); }, 60e3);
  app.onLeave(() => { clearInterval(liveT); S.pt = null; S.zone = null; app.map.removeLayer("sky"); app.root.classList.remove("picking"); });
  sync();
  loadZone();
  void ibtn;
  return node;
}
