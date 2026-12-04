// Coordinate formats (pure, no DOM): decimal, DMS, DDM, UTM (both ways),
// MGRS / USNG (both ways), geohash, Maidenhead locator, Plus Codes (Open
// Location Code, from geo.js). All open, non-proprietary standards.
// parseAnyCoord() recognises any of them in typed or pasted text.
import { toUTM, formatDMS, olcEncode, parsePlusCode, parseLatLon } from "./geo.js";

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996;
const E2 = F * (2 - F), EP2 = E2 / (1 - E2);

export { formatDMS };

// 48°51.400′N 2°21.050′E
export function formatDDM(lat, lon, d = 3) {
  const one = (v, pos, neg) => { const a = Math.abs(v), deg = Math.floor(a), m = (a - deg) * 60; return `${deg}°${m.toFixed(d).padStart(d + 3, "0")}′${v >= 0 ? pos : neg}`; };
  return `${one(lat, "N", "S")} ${one(lon, "E", "W")}`;
}

/* ------------------------------------------------ UTM inverse */

// UTM → { lat, lon }. hemi: a latitude band letter (C–M south, N–X north, as
// FreeMaps writes UTM) or the words "north" / "south".
export function fromUTM(zone, hemi, easting, northing) {
  zone = +zone;
  if (!(zone >= 1 && zone <= 60) || !isFinite(easting) || !isFinite(northing)) return null;
  const h = String(hemi || "N").toUpperCase();
  const south = h === "SOUTH" || (h.length === 1 && h >= "C" && h <= "M");
  const x = easting - 500000, y = south ? northing - 1e7 : northing;
  const M = y / K0;
  const mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const s = Math.sin(phi1), c = Math.cos(phi1), t = Math.tan(phi1);
  const N1 = A / Math.sqrt(1 - E2 * s * s), T1 = t * t, C1 = EP2 * c * c, R1 = A * (1 - E2) / (1 - E2 * s * s) ** 1.5, D = x / (N1 * K0);
  const lat = phi1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon0 = ((zone - 1) * 6 - 180 + 3) * D2R;
  const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / c;
  return { lat: lat * R2D, lon: ((lon * R2D + 540) % 360) - 180 };
}

/* ------------------------------------------------ MGRS / USNG */

const COLS = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"];
const ROWS = "ABCDEFGHJKLMNPQRSTUV";
const BANDS = "CDEFGHJKLMNPQRSTUVWX";

// lat/lon → "31U DQ 48251 11932" (precision = digits per axis, 1..5). Polar areas (UPS) → null.
export function toMGRS(lat, lon, precision = 5) {
  const u = toUTM(lat, lon);
  if (!u) return null;
  const col = COLS[(u.zone - 1) % 3][Math.floor(u.easting / 1e5) - 1];
  const row = ROWS[(Math.floor(u.northing / 1e5) + (u.zone % 2 === 0 ? 5 : 0)) % 20];
  const div = 10 ** (5 - precision);
  const e = String(Math.floor((u.easting % 1e5) / div)).padStart(precision, "0");
  const n = String(Math.floor((u.northing % 1e5) / div)).padStart(precision, "0");
  return `${u.zone}${u.band} ${col}${row} ${e} ${n}`;
}
// "31U DQ 48251 11932", "31UDQ4825111932", "4QFJ 1234 5678" → { lat, lon, precisionM } (centre of the square)
export function fromMGRS(str) {
  const m = String(str).toUpperCase().replace(/\s+/g, "").match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d{0,10})$/);
  if (!m || m[5].length % 2) return null;
  const zone = +m[1], band = m[2], col = m[3], row = m[4], digits = m[5];
  if (zone < 1 || zone > 60) return null;
  const ci = COLS[(zone - 1) % 3].indexOf(col);
  let ri = ROWS.indexOf(row);
  if (ci < 0 || ri < 0) return null;
  ri = (ri - (zone % 2 === 0 ? 5 : 0) + 20) % 20;
  const half = digits.length / 2, unit = half ? 10 ** (5 - half) : 1e5;
  const e = (ci + 1) * 1e5 + (half ? +digits.slice(0, half) * unit : 0) + unit / 2;
  let n = ri * 1e5 + (half ? +digits.slice(half) * unit : 0) + unit / 2;
  // Add 2000 km cycles until we're inside the latitude band.
  const bi = BANDS.indexOf(band);
  const latLo = -80 + bi * 8;
  const lon0 = (zone - 1) * 6 - 180 + 3;
  const lowN = toUTM(Math.max(-79.99, latLo), lon0).northing;
  while (n < lowN - 1e5) n += 2e6;
  const ll = fromUTM(zone, band, e, n);
  if (!ll) return null;
  // sanity: the result must fall in (or right next to) the band
  if (ll.lat < latLo - 1 || ll.lat > latLo + (band === "X" ? 12 : 8) + 1) return null;
  return { ...ll, precisionM: unit };
}

/* ------------------------------------------------ geohash */

const GH = "0123456789bcdefghjkmnpqrstuvwxyz";
export function geohashEncode(lat, lon, len = 9) {
  let latR = [-90, 90], lonR = [-180, 180], even = true, bit = 0, ch = 0, out = "";
  while (out.length < len) {
    const r = even ? lonR : latR, v = even ? lon : lat, mid = (r[0] + r[1]) / 2;
    if (v >= mid) { ch = (ch << 1) | 1; r[0] = mid; } else { ch <<= 1; r[1] = mid; }
    even = !even;
    if (++bit === 5) { out += GH[ch]; bit = 0; ch = 0; }
  }
  return out;
}
export function geohashDecode(hash) {
  let latR = [-90, 90], lonR = [-180, 180], even = true;
  for (const c of String(hash).toLowerCase()) {
    const v = GH.indexOf(c);
    if (v < 0) return null;
    for (let b = 4; b >= 0; b--) {
      const r = even ? lonR : latR, mid = (r[0] + r[1]) / 2;
      if ((v >> b) & 1) r[0] = mid; else r[1] = mid;
      even = !even;
    }
  }
  return { lat: (latR[0] + latR[1]) / 2, lon: (lonR[0] + lonR[1]) / 2, latErr: (latR[1] - latR[0]) / 2, lonErr: (lonR[1] - lonR[0]) / 2 };
}

/* ------------------------------------------------ Maidenhead (amateur radio grid locator) */

export function maidenheadEncode(lat, lon, pairs = 3) {
  let x = Math.min(359.9999999, Math.max(0, lon + 180)), y = Math.min(179.9999999, Math.max(0, lat + 90));
  let out = String.fromCharCode(65 + Math.floor(x / 20), 65 + Math.floor(y / 10));
  x %= 20; y %= 10;
  if (pairs >= 2) { out += Math.floor(x / 2) + "" + Math.floor(y); x %= 2; y %= 1; }
  if (pairs >= 3) out += String.fromCharCode(97 + Math.floor(x * 12), 97 + Math.floor(y * 24));
  return out;
}
export function maidenheadDecode(loc) {
  const s = String(loc).trim();
  const m = s.match(/^([A-R]{2})(\d{2})?([A-X]{2})?$/i);
  if (!m) return null;
  let lon = (s.toUpperCase().charCodeAt(0) - 65) * 20 - 180, lat = (s.toUpperCase().charCodeAt(1) - 65) * 10 - 90, w = 20, hgt = 10;
  if (m[2]) { lon += +m[2][0] * 2; lat += +m[2][1]; w = 2; hgt = 1; }
  if (m[3]) { const t = m[3].toLowerCase(); lon += (t.charCodeAt(0) - 97) / 12; lat += (t.charCodeAt(1) - 97) / 24; w = 1 / 12; hgt = 1 / 24; }
  return { lat: lat + hgt / 2, lon: lon + w / 2 };
}

/* ------------------------------------------------ DMS / DDM / hemisphere text */

// "48°51′24″N 2°21′03″E", "48 51 24.5 N, 2 21 3 E", "N 48° 51.400' E 002° 21.050'", "48.8566N 2.3522E"
export function parseDMS(str) {
  const s = String(str).trim().toUpperCase().replace(/[′’']/g, "'").replace(/[″”"]|''/g, '"').replace(/º/g, "°").replace(/,/g, " ").replace(/\s+/g, " ");
  const num = String.raw`(-?\d+(?:\.\d+)?)(?:\s*[°D ]\s*(\d+(?:\.\d+)?)(?:\s*['M ]\s*(\d+(?:\.\d+)?)\s*"?)?'?)?°?`;
  // Hemisphere letters either all in front ("N 48 51.4 E 2 21.05") or all behind ("48 51 24 N 2 21 3 E").
  let m = s.match(new RegExp(String.raw`^([NSEW])\s*${num}\s+([NSEW])\s*${num}$`));
  if (m) m = [m[0], m[1], m[2], m[3], m[4], undefined, m[5], m[6], m[7], m[8], undefined];
  else {
    m = s.match(new RegExp(String.raw`^${num}\s*([NSEW])?\s+${num}\s*([NSEW])?$`));
    if (m) m = [m[0], undefined, m[1], m[2], m[3], m[4], undefined, m[5], m[6], m[7], m[8]];
  }
  if (!m) return null;
  const val = (h1, d, mm, ss, h2) => {
    const hem = h1 || h2;
    let v = Math.abs(+d) + (mm ? +mm / 60 : 0) + (ss ? +ss / 3600 : 0);
    if (mm && +mm >= 60) return null;
    if (ss && +ss >= 60) return null;
    if (String(d).startsWith("-") || hem === "S" || hem === "W") v = -v;
    return { v, hem };
  };
  const a = val(m[1], m[2], m[3], m[4], m[5]), b = val(m[6], m[7], m[8], m[9], m[10]);
  if (!a || !b) return null;
  // Need at least one hemisphere letter or minutes, else it's plain decimal (handled elsewhere).
  if (!a.hem && !b.hem && !m[3] && !m[8]) return null;
  let lat = a.v, lon = b.v;
  if ((a.hem === "E" || a.hem === "W") && (!b.hem || b.hem === "N" || b.hem === "S")) [lat, lon] = [lon, lat];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/* ------------------------------------------------ everything */

// Text in any supported format → { lat, lon, format, code? } or null. ref = [lon, lat] for short plus codes.
export function parseAnyCoord(str, ref) {
  const s = String(str || "").trim();
  if (!s) return null;
  const dms = parseDMS(s);
  if (dms) return { ...dms, format: "DMS" };
  const plain = parseLatLon(s);
  if (plain) return { ...plain, format: "Decimal" };
  const pc = parsePlusCode(s, ref);
  if (pc) return { lat: pc.lat, lon: pc.lon, format: "Plus Code", code: pc.code };
  const compact = s.toUpperCase().replace(/\s+/g, "");
  if (/^\d{1,2}[C-HJ-NP-X][A-HJ-NP-Z][A-HJ-NP-V]\d{0,10}$/.test(compact)) { const r = fromMGRS(compact); if (r) return { ...r, format: "MGRS" }; }
  const u = s.toUpperCase().match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{3,7}(?:\.\d+)?)\s*(?:M?E)?[\s,]+(\d{4,8}(?:\.\d+)?)\s*(?:M?N)?$/);
  if (u) { const r = fromUTM(+u[1], u[2], +u[3], +u[4]); if (r) return { ...r, format: "UTM" }; }
  const mh = s.match(/^[A-R]{2}\d{2}(?:[A-X]{2})?$/i);
  if (mh && /\d/.test(s)) { const r = maidenheadDecode(s); if (r) return { ...r, format: "Maidenhead" }; }
  const gh = s.match(/^(?:geohash:|gh:)?([0-9bcdefghjkmnpqrstuvwxyz]{5,12})$/);
  if (gh && /\d/.test(gh[1]) && /[a-z]/.test(gh[1]) && (s.includes(":") || gh[1].length >= 7)) { const r = geohashDecode(gh[1]); if (r) return { lat: r.lat, lon: r.lon, format: "Geohash" }; }
  return null;
}

// Every format for one point (for the converter and place sheets).
export function allFormats(lat, lon) {
  const u = toUTM(lat, lon);
  return [
    ["Decimal degrees", `${lat.toFixed(6)}, ${lon.toFixed(6)}`],
    ["Degrees, minutes, seconds", formatDMS(lat, lon)],
    ["Degrees, decimal minutes", formatDDM(lat, lon)],
    ["Plus Code", olcEncode(lat, lon, 11)],
    u ? ["UTM", u.text] : null,
    u ? ["MGRS / USNG", toMGRS(lat, lon)] : null,
    ["Geohash", geohashEncode(lat, lon, 9)],
    ["Maidenhead locator", maidenheadEncode(lat, lon, 3)],
  ].filter(Boolean);
}
