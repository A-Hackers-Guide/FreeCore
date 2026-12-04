// Emergency numbers by country (static, on-device, so the SOS screen works
// with no signal for data) and small pure helpers for the SOS screen.
// Numbers: national emergency services as published by governments / the EU
// (112 works in every EU/EEA country and on most GSM phones elsewhere).
// Row: general, police, ambulance, fire. Empty string = no separate number.
// Also the trip check-in message text (pure, tested).
import { formatLatLon } from "./geo.js";

const EU = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");

export const NUMBERS = {
  // Europe
  AT: ["112", "133", "144", "122"], BE: ["112", "101", "112", "112"], CH: ["112", "117", "144", "118"], CZ: ["112", "158", "155", "150"],
  DE: ["112", "110", "112", "112"], DK: ["112", "112", "112", "112"], ES: ["112", "091", "112", "112"], FI: ["112", "112", "112", "112"],
  FR: ["112", "17", "15", "18"], GB: ["999", "999", "999", "999"], GR: ["112", "100", "166", "199"], HR: ["112", "192", "194", "193"],
  HU: ["112", "107", "104", "105"], IE: ["112", "999", "999", "999"], IS: ["112", "112", "112", "112"], IT: ["112", "113", "118", "115"],
  NL: ["112", "112", "112", "112"], NO: ["112", "112", "113", "110"], PL: ["112", "997", "999", "998"], PT: ["112", "112", "112", "112"],
  RO: ["112", "112", "112", "112"], SE: ["112", "112", "112", "112"], SI: ["112", "113", "112", "112"], SK: ["112", "158", "155", "150"],
  LU: ["112", "113", "112", "112"], EE: ["112", "112", "112", "112"], LV: ["112", "112", "113", "112"], LT: ["112", "112", "112", "112"],
  BG: ["112", "112", "112", "112"], CY: ["112", "112", "112", "112"], MT: ["112", "112", "112", "112"], LI: ["112", "117", "144", "118"],
  TR: ["112", "112", "112", "112"], UA: ["112", "102", "103", "101"], RU: ["112", "102", "103", "101"], RS: ["", "192", "194", "193"],
  // Americas
  US: ["911", "911", "911", "911"], CA: ["911", "911", "911", "911"], MX: ["911", "911", "911", "911"], BR: ["", "190", "192", "193"],
  AR: ["911", "911", "107", "100"], CL: ["", "133", "131", "132"], CO: ["123", "123", "123", "123"], PE: ["", "105", "106", "116"],
  // Asia / Pacific
  AU: ["000", "000", "000", "000"], NZ: ["111", "111", "111", "111"], JP: ["", "110", "119", "119"], KR: ["", "112", "119", "119"],
  CN: ["", "110", "120", "119"], TW: ["", "110", "119", "119"], HK: ["999", "999", "999", "999"], SG: ["", "999", "995", "995"],
  IN: ["112", "100", "108", "101"], TH: ["", "191", "1669", "199"], VN: ["", "113", "115", "114"], PH: ["911", "911", "911", "911"],
  MY: ["999", "999", "999", "999"], ID: ["112", "110", "118", "113"], PK: ["", "15", "1122", "16"],
  // Middle East / Africa
  IL: ["", "100", "101", "102"], AE: ["", "999", "998", "997"], SA: ["911", "999", "997", "998"], EG: ["", "122", "123", "180"],
  ZA: ["112", "10111", "10177", "10177"], MA: ["", "19", "15", "15"], KE: ["999", "999", "999", "999"], NG: ["112", "112", "112", "112"],
};

// Numbers for an ISO country code, or a safe fallback when we don't know it.
export function emergencyNumbers(iso) {
  const code = String(iso || "").toUpperCase();
  const row = NUMBERS[code] || (EU.includes(code) ? ["112", "112", "112", "112"] : null);
  if (!row) return { known: false, general: "112", alt: "911", police: "", ambulance: "", fire: "", code };
  const [general, police, ambulance, fire] = row;
  return { known: true, general, police, ambulance, fire, code, eu: EU.includes(code) };
}

// Distinct numbers to show as buttons: [{ number, label }].
export function numberButtons(n) {
  const out = [];
  const add = (number, label) => {
    if (!number) return;
    const hit = out.find((o) => o.number === number);
    if (hit) { if (!hit.labels.includes(label)) hit.labels.push(label); } else out.push({ number, labels: [label] });
  };
  add(n.general, "Emergency");
  add(n.police, "Police");
  add(n.ambulance, "Ambulance");
  add(n.fire, "Fire");
  if (!n.known && n.alt) add(n.alt, "Emergency (Americas)");
  return out.map((o) => ({ number: o.number, label: o.labels.length >= 3 ? "All emergencies" : o.labels.join(" & ") }));
}

// Coordinates written out for reading to a dispatcher:
// "48.85660 north, 2.35220 east".
export function spokenCoords(lat, lon, d = 5) {
  return `${Math.abs(lat).toFixed(d)} ${lat >= 0 ? "north" : "south"}, ${Math.abs(lon).toFixed(d)} ${lon >= 0 ? "east" : "west"}`;
}

// Same, digit by digit for text-to-speech ("4 8 point 8 5 …").
export function digitsAloud(s) {
  return String(s).replace(/\d/g, (d) => d + " ").replace(/\./g, "point ").replace(/\s+/g, " ").trim();
}

const KINDS = {
  hospital: (t) => t.amenity === "hospital" || t.healthcare === "hospital",
  police: (t) => t.amenity === "police",
  fire: (t) => t.amenity === "fire_station",
  aed: (t) => t.emergency === "defibrillator",
  pharmacy: (t) => t.amenity === "pharmacy",
};
export const KIND_LIST = Object.keys(KINDS);

// Sorts Overpass elements into the SOS kinds, nearest first, at most `n` each.
// `dist(lon, lat)` returns metres from the person. Hospitals with an emergency
// department (emergency=yes) come before ones known not to have one.
export function groupNearest(elements, dist, n = 3) {
  const out = Object.fromEntries(KIND_LIST.map((k) => [k, []]));
  for (const el of elements || []) {
    const t = el.tags || {};
    const lat = el.lat ?? (el.center && el.center.lat), lon = el.lon ?? (el.center && el.center.lon);
    if (!isFinite(lat) || !isFinite(lon)) continue;
    for (const k of KIND_LIST) if (KINDS[k](t)) out[k].push({ el, lat, lon, tags: t, dist: dist(lon, lat), er: t.emergency === "yes" ? 1 : t.emergency === "no" ? -1 : 0 });
  }
  for (const k of KIND_LIST) {
    const l = out[k];
    l.sort((a, b) => (k === "hospital" ? (b.er < 0 ? 0 : 1) - (a.er < 0 ? 0 : 1) : 0) || a.dist - b.dist);
    out[k] = l.slice(0, n);
  }
  return out;
}

/* ------------------------------------------------ trip check-in (pure) */

export const INTERVALS = [15, 30, 60, 120];
const defClock = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// The message text. kind: start | ok | arrived | help.
export function checkinMessage({ kind = "ok", lat, lon, acc, dest, eta, remaining, battery, note, clock = defClock, now = new Date() } = {}) {
  const head = { start: "Starting my trip.", ok: "Check-in: I'm OK.", arrived: "I've arrived safely.", help: "I need help!" }[kind] || "Check-in.";
  const lines = [head + " (" + clock(now) + ")"];
  if (isFinite(lat) && isFinite(lon)) {
    lines.push(`Location: ${formatLatLon(lat, lon, 5)}${acc ? ` (±${Math.round(acc)} m)` : ""}`);
    lines.push(`Map: https://www.openstreetmap.org/?mlat=${(+lat).toFixed(5)}&mlon=${(+lon).toFixed(5)}#map=16/${(+lat).toFixed(5)}/${(+lon).toFixed(5)}`);
  } else lines.push("Location: not available right now.");
  if (kind !== "arrived" && dest) lines.push(`Heading to ${dest}${eta ? `, ETA ${clock(eta)}` : ""}${remaining ? ` (${remaining} to go)` : ""}.`);
  if (battery != null && isFinite(battery)) lines.push(`Phone battery: ${Math.round(battery * 100)}%`);
  if (note && kind !== "arrived") lines.push(note);
  return lines.join("\n");
}

// Next reminder time: one interval after the last check-in (or the start).
export function nextDue(state) {
  if (!state || !state.on) return null;
  const base = Math.max(state.started || 0, state.lastSent || 0);
  return base + state.every * 60000;
}

