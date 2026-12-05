// Cross-app actions for the Free apps (see core/README.md, "Cross-app actions").
//
//   Routes    `routes.*` build a hash route inside one app (FreeWeather's
//             "#/?lat=..", FreeMaps' "#/search?q=..", FreeNotes' confirm
//             screens...). Every route is checked by `safeRoute` (the card
//             route check from messenger.js) and the page is always
//             <registered app path> + route, so nothing here can navigate off
//             the site or into another site's page.
//   openIn    openIn(appId, route): go there (same tab, like the palette's app
//             links), or null if the app or route isn't valid.
//   Registry  ACCEPTS: a static table of what each app can do with a card
//             (core/messenger.js validateCard format). Apps are never loaded
//             together, so it lives here, not in the apps.
//             actionsFor(card) lists the actions that apply.
//   Imports   noteImportRoute / readNoteImport: "Save to FreeNotes". Text
//             travels in the route (#/import?d=<base64url>) and FreeNotes shows
//             it and saves nothing until the user taps Save. Events use
//             FreeNotes' own #/calendar?add= (confirm) and ?new= (editor) routes.
//   Summaries publishSummary / readSummary: each app may publish a tiny,
//             text-only "what's next / continue" summary under
//             localStorage["fc-summary:<app>"] for the hub's Today strip.
//
// Pure: no DOM and no storage at import time, no network ever. Node tests:
//   node --test tools/test-intents.test.mjs
import { ALL_APPS } from "./apps.js";
import { validateCard, cleanRoute, cleanText, CARD_LIMITS, CARD_APPS } from "./messenger.js";

const appById = (id) => (typeof id === "string" && ALL_APPS.find((a) => a.id === id)) || null;
const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const enc = encodeURIComponent;

/* ----------------------------------------------------------------- routes */

// Longest route openIn accepts. Short routes go through the card check as they
// are; a longer one is only allowed as a short, checked head plus one
// base64url payload (the note import / event drafts), which can't contain
// anything but [A-Za-z0-9_-].
export const INTENT_ROUTE_MAX = 8192;
const B64_TAIL = /^(#\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]*=)([A-Za-z0-9_-]+)$/;
export function safeRoute(r) {
  if (typeof r !== "string" || r.length > INTENT_ROUTE_MAX) return null;
  if (r.length <= CARD_LIMITS.route) return cleanRoute(r);
  const m = B64_TAIL.exec(r);
  if (!m || m[1].length > 128 || !cleanRoute(m[1])) return null;
  return r;
}
// "/FreeCore/FreeWeather/#/?lat=.." or null. Only Free apps (not the hub or FreeMessenger).
export function intentUrl(appId, route) {
  if (!CARD_APPS.includes(appId) || appId === "hub") return null;
  const a = appById(appId), r = safeRoute(route);
  return a && r ? a.path + r : null;
}
// Opens the route in that app (same tab by default, like the palette's app
// links; `newTab: true` for a new one). Returns the page path, or null.
export function openIn(appId, route, { newTab = false, nav } = {}) {
  const url = intentUrl(appId, route);
  if (!url) return null;
  if (typeof nav === "function") nav(url);
  else if (typeof location !== "undefined") {
    if (newTab && typeof open === "function") { try { open(url, "_blank", "noopener"); } catch {} }
    else location.assign(url);
  }
  return url;
}

// A query value that survives the route check: as typed, then without ":" and
// "\" (a name like "Data: Bay" reads like an address to cleanRoute), then
// shortened until it fits. -> route or null.
function withParam(head, key, value, tail = "") {
  const full = cleanText(typeof value === "string" ? value : "", 200);
  if (!full) return null;
  for (const v of [full, full.replace(/[:\\]+/g, " ").replace(/\s+/g, " ").trim()]) {
    let cps = Array.from(v);
    while (cps.length) {
      const r = head + key + "=" + enc(cps.join("").trim()) + tail;
      if (cleanRoute(r)) return r;
      if (r.length <= CARD_LIMITS.route) break; // refused for its content, not its length
      cps = cps.slice(0, cps.length - Math.max(1, Math.ceil(cps.length / 8)));
    }
  }
  return null;
}

// Real coordinates or null (refused, never clamped onto a pole).
export function latLon(lat, lon) {
  const a = typeof lat === "string" && lat.trim() !== "" ? +lat : lat, o = typeof lon === "string" && lon.trim() !== "" ? +lon : lon;
  if (typeof a !== "number" || typeof o !== "number" || !Number.isFinite(a) || !Number.isFinite(o)) return null;
  if (a < -90 || a > 90 || o < -180 || o > 180) return null;
  return { lat: a, lon: o };
}
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
// A real calendar day "YYYY-MM-DD" or "".
export function ymd(v) {
  const m = typeof v === "string" ? YMD.exec(v.slice(0, 10)) : null;
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? m[0] : "";
}
const localYmd = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayDiff = (a, b) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))) / 864e5);
// FreeWeather's forecast reaches 16 days: today + 15.
export const WEATHER_DAYS = 16;
export function forecastDay(day, now = Date.now()) {
  const d = ymd(day);
  if (!d) return -1;
  const k = dayDiff(d, localYmd(now));
  return k >= 0 && k < WEATHER_DAYS ? k : -1;
}

// base64url(UTF-8 JSON), as FreeNotes' invites and messenger.js' card param.
export function b64urlJSON(o) {
  let bin = "";
  for (const b of new TextEncoder().encode(JSON.stringify(o))) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function readB64urlJSON(s, max) {
  if (typeof s !== "string" || !s || s.length > max || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch { return null; }
}

/* ------------------------------------------------- event drafts (FreeNotes) */

// FreeNotes reads { title, start, end, allDay, where, tz } (its msgcard.js
// readInvite: real days, HH:MM times, text only). Same fields here, checked
// loosely; FreeNotes checks them again before showing anything.
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
function eventFields({ title, start, end, allDay, where, tz } = {}) {
  const s = typeof start === "string" ? start : "";
  const sd = ymd(s), st = s.length === 16 && s[10] === "T" && HM.test(s.slice(11)) ? s.slice(11) : "";
  if (!sd) return null;
  const e = typeof end === "string" ? end : "";
  const ed = ymd(e) && e.slice(0, 10) >= sd ? e.slice(0, 10) : sd, et = e.length === 16 && HM.test(e.slice(11)) ? e.slice(11) : "";
  const day = allDay === true || !st;
  const out = { title: cleanText(title, CARD_LIMITS.title) || "(No title)", start: day ? sd : sd + "T" + st, end: day ? ed : ed + "T" + (et || st), allDay: day,
    where: cleanText(where, 200), tz: typeof tz === "string" && /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/.test(tz) ? tz : deviceTz() };
  if (!out.where) delete out.where;
  return out;
}
const EVENT_MAX = 1200; // FreeNotes' INVITE_MAX
function eventRoute(head, ev) {
  let f = eventFields(ev);
  if (!f) return null;
  for (let i = 0; i < 40; i++) {
    const code = b64urlJSON(f);
    if (code.length <= EVENT_MAX) return safeRoute(head + code);
    const cut = (s) => { const a = Array.from(s); return a.slice(0, Math.max(0, a.length - Math.max(4, Math.ceil(a.length / 5)))).join("").trimEnd(); };
    f = f.where ? { ...f, where: cut(f.where) } : { ...f, title: cut(f.title) || "(No title)" };
    if (!f.where) delete f.where;
  }
  return null;
}

/* ------------------------------------------------ note imports (FreeNotes) */

export const NOTE_IMPORT = Object.freeze({ title: 120, text: 4000, source: 200, code: 7000 });
const NOTE_KINDS = ["text", "quote", "lyrics"];
// Control, invisible and direction-override characters out; newlines kept.
const BAD_RANGES = [[0, 8], [11, 31], [127, 159], [173, 173], [1564, 1564], [4447, 4448], [6158, 6158], [8203, 8204], [8206, 8207], [8232, 8238], [8288, 8303], [12644, 12644], [65024, 65038], [65279, 65279], [65520, 65531]];
const hex4 = (n) => String.fromCharCode(92) + "u" + n.toString(16).padStart(4, "0");
const BAD_CHARS = new RegExp("[" + BAD_RANGES.map(([a, b]) => hex4(a) + (b > a ? "-" + hex4(b) : "")).join("") + "]", "g");
export function cleanBlock(v, max) {
  if (typeof v !== "string") return "";
  let s = v.replace(/\r\n?/g, "\n").replace(/\t/g, "  ").replace(BAD_CHARS, "").replace(/[  ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const cps = Array.from(s);
  if (cps.length > max) s = cps.slice(0, Math.max(0, max - 1)).join("").trimEnd() + "…";
  return s;
}
// Anything -> { v: 1, kind, title, text, source, from } or null.
export function cleanNoteImport(o) {
  if (!isPlain(o) || !own(o, "v") || o.v !== 1) return null;
  const text = cleanBlock(own(o, "text") ? o.text : "", NOTE_IMPORT.text);
  if (!text) return null;
  const kind = NOTE_KINDS.includes(o.kind) ? o.kind : "text";
  const from = own(o, "from") && CARD_APPS.includes(o.from) && o.from !== "hub" ? o.from : "";
  return { v: 1, kind, title: cleanText(own(o, "title") ? o.title : "", NOTE_IMPORT.title), text, source: cleanText(own(o, "source") ? o.source : "", NOTE_IMPORT.source), from };
}
export function noteImportRoute(fields) {
  const c = cleanNoteImport({ v: 1, ...(isPlain(fields) ? fields : {}) });
  if (!c) return null;
  // Shorten long text until the code fits (a quote of 4000 characters fits; very non-Latin text may be cut).
  let t = c.text;
  for (let i = 0; i < 30; i++) {
    const code = b64urlJSON({ ...c, text: t });
    if (code.length <= NOTE_IMPORT.code) return safeRoute("#/import?d=" + code);
    const a = Array.from(t);
    t = a.slice(0, Math.floor(a.length * 0.8)).join("").trimEnd() + "…";
  }
  return null;
}
export const readNoteImport = (code) => cleanNoteImport(readB64urlJSON(code, NOTE_IMPORT.code));
// The note FreeNotes saves (Markdown). Imported text is quoted and can't pull
// in remote images or start a code block: image syntax and fences are escaped.
export function noteImportBody(imp) {
  const c = cleanNoteImport(imp);
  if (!c) return "";
  const safe = (s) => s.replace(/!\[/g, "!\\[").replace(/^(\s*)(`{3,}|~{3,})/gm, (_, sp, f) => sp + "\\" + f);
  const name = (appById(c.from) || {}).name || "";
  const src = [c.source, name ? "from " + name : ""].filter(Boolean).join(" · ");
  if (c.kind === "quote") return safe(c.text).split("\n").map((l) => "> " + l).join("\n") + (src ? "\n\n— " + safe(src) : "");
  return safe(c.text) + (src ? "\n\n— " + safe(src) : "");
}

/* --------------------------------------------- maths, tools and games links */

// FreeTools tool -> a FreeArithmetic maths skill to practise it ("Practice this").
export const TOOL_SKILLS = Object.freeze({
  fraction: "g5-frac-add-unlike", percent: "g6-percent-of", discount: "g7-discount", stats: "g6-mean", units: "un-metric-conversions",
  primes: "nt-prime-factorization", factortree: "nt-prime-factorization", graph: "g8-slope-graph", geometry: "g6-area-triangle",
  combinatorics: "g7-prob-compound", ratio: "g6-ratio-equivalent", timestables: "g3-mult-facts-mixed", longdiv: "g4-long-div",
  triangle: "g8-pythag-hyp", solver: "g7-two-step-eq", mathquiz: "mm-double-half",
});
// Display names (FreeTools registry.js / FreeGames games), for button labels.
export const TOOL_NAMES = Object.freeze({
  graph: "Graphing calculator", fraction: "Fraction calculator", percent: "Percentage calculator", discount: "Discount & tax", stats: "Statistics",
  units: "Unit converter", primes: "Primes, factors, GCD & LCM", factortree: "Factor tree", triangle: "Triangle solver", geometry: "Area & volume",
  combinatorics: "Probability & combinations", ratio: "Ratio & proportion", timestables: "Times tables trainer", longdiv: "Long division steps",
  solver: "Equation solver", mathquiz: "Mental maths trainer",
});
export const GAME_NAMES = Object.freeze({ crosssums: "Cross Sums", cages: "Cage Sums" });
// FreeArithmetic skill -> the FreeTools tool that helps with it. Checked in order.
const SKILL_TOOL_RULES = [
  [/slope|line-graph|y-intercept|linear-nonlinear|graph-line|function/, "graph"],
  [/frac/, "fraction"], [/discount|markup|tax|tip/, "discount"], [/percent/, "percent"],
  [/mean|median|mode-range|mad|boxplot|stat/, "stats"], [/convert|conversion|metric|customary/, "units"],
  [/prime|factor/, "primes"], [/pythag/, "triangle"], [/area|volume|perimeter|circle/, "geometry"],
  [/prob|combin|permut/, "combinatorics"], [/ratio|proportion/, "ratio"], [/mult-facts|div-facts/, "timestables"],
  [/long-div/, "longdiv"], [/one-step|two-step-eq|multi-step-eq|solve/, "solver"],
];
export function skillTool(skillId) {
  if (typeof skillId !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(skillId)) return null;
  for (const [re, tool] of SKILL_TOOL_RULES) if (re.test(skillId)) return tool;
  return null;
}
// FreeGames number games <-> FreeArithmetic practice.
export const GAME_SKILLS = Object.freeze({ crosssums: "g2-add-20-all", cages: "g3-mult-facts-mixed" });
export function skillGame(skillId) {
  if (typeof skillId !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(skillId)) return null;
  if (/^g[12]-(add|make-10|missing-addend|tens-add)/.test(skillId)) return "crosssums";
  if (/mult-facts|div-facts/.test(skillId)) return "cages";
  return null;
}
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/* ------------------------------------------------------------ route makers */

export const routes = Object.freeze({
  // FreeWeather: the forecast for a spot (its hash launch), optionally a day ("YYYY-MM-DD").
  weatherAt({ lat, lon, name, day } = {}) {
    const ll = latLon(lat, lon);
    if (!ll) return null;
    const d = ymd(day);
    const head = `#/?lat=${ll.lat.toFixed(4)}&lon=${ll.lon.toFixed(4)}`, tail = d ? "&day=" + d : "";
    return withParam(head + "&", "name", name || "", tail) || cleanRoute(head + tail);
  },
  // FreeWeather: look a place name up (FreeWeather searches it), optionally a day.
  weatherSearch({ q, day } = {}) {
    const d = ymd(day);
    return withParam("#/?", "q", q, d ? "&day=" + d : "");
  },
  // FreeMaps: the place sheet for a spot.
  mapsAt({ lat, lon, name, zoom = 16 } = {}) {
    const ll = latLon(lat, lon);
    if (!ll) return null;
    const z = Math.max(2, Math.min(19, Math.round(+zoom) || 16));
    const head = `#/@${ll.lat.toFixed(6)},${ll.lon.toFixed(6)},${z}z`;
    return withParam(head + "?", "q", name || "") || cleanRoute(head);
  },
  mapsSearch(q) { return withParam("#/search?", "q", q); },
  mapsDirections({ lat, lon, name } = {}) {
    const ll = latLon(lat, lon);
    if (!ll) return null;
    const head = `#/directions?to=${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`;
    return withParam(head + "&", "tn", name || "") || cleanRoute(head);
  },
  // FreeNotes: an event the user confirms ("Add to my calendar?"), or a draft
  // opened in the event editor (saved only with Save).
  notesInvite(ev) { return eventRoute("#/calendar?add=", ev); },
  notesEventDraft(ev) { return eventRoute("#/calendar?new=", ev); },
  notesImport(fields) { return noteImportRoute(fields); },
  musicSearch(q) { return withParam("#/search?", "q", q); },
  musicAudiobooks(q) { return withParam("#/books?", "q", q); },
  // FreeMusic's Study Mix with a FreeBooks book open and ready to play (the user taps play: browsers block autoplay).
  // `ch` is the 1-based chapter number (optional). The book id is passed as is; Study Mix looks it up on this device.
  studyMix(bookId, ch) {
    if (typeof bookId !== "string" || !bookId || bookId.length > 200) return null;
    const n = Number.isInteger(ch) && ch >= 1 && ch <= 9999 ? "&ch=" + ch : "";
    return cleanRoute("#/studymix?book=" + enc(bookId) + n);
  },
  videoSearch(q) { return withParam("#/search?", "q", q); },
  mathSkill(id) { return typeof id === "string" && ID.test(id) ? cleanRoute(`#/skill/${id}?a=math`) : null; },
  tool(id) { return typeof id === "string" && ID.test(id) ? cleanRoute("#/" + id) : null; },
  game(id) { return typeof id === "string" && ID.test(id) ? cleanRoute("#/game/" + id) : null; },
});

/* ---------------------------------------------------- card -> what's in it */

// Coordinates a card carries: data.lat/lon, or its own route (FreeWeather
// "#/?lat=..&lon=..", FreeMaps "#/@lat,lon,..").
export function coordsOf(card) {
  const c = validateCard(card);
  if (!c) return null;
  const d = c.data || {};
  const fromData = latLon(d.lat, d.lon);
  if (fromData) return fromData;
  if (c.app === "weather") {
    const m = /[?&]lat=(-?\d{1,2}(?:\.\d{1,8})?)&lon=(-?\d{1,3}(?:\.\d{1,8})?)(?:&|$)/.exec(c.route);
    if (m) return latLon(m[1], m[2]);
  }
  if (c.app === "maps") {
    const m = /^#\/@(-?\d{1,2}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)(?:[,?]|$)/.exec(c.route);
    if (m) return latLon(m[1], m[2]);
  }
  return null;
}
const str = (d, k, max = 200) => (d && typeof d[k] === "string" ? cleanText(d[k], max) : "");

/* --------------------------------------------------------------- registry */

// What each app accepts. Each entry: { id, label, icon, kinds, route(card, opts) -> route | null }.
// `route` returns null when the card lacks what the action needs, so the
// action isn't offered. Labels are plain text; icons are core icon names.
const A = (app, id, label, icon, kinds, route, labelFor) => Object.freeze({ id: app + ":" + id, app, label, icon, kinds: Object.freeze(kinds), route, labelFor });
export const ACCEPTS = Object.freeze({
  weather: Object.freeze([
    A("weather", "here", "Weather here", "cloud", ["place", "location", "photo"], (c) => {
      const p = coordsOf(c);
      return p && routes.weatherAt({ ...p, name: c.kind === "photo" ? "" : c.title });
    }),
    A("weather", "day", "Weather that day", "cloud", ["event"], (c, { now } = {}) => {
      const d = c.data || {}, day = ymd(str(d, "start", 16));
      if (forecastDay(day, now) < 0) return null; // past, or beyond the forecast
      const p = coordsOf(c), where = str(d, "where");
      return p ? routes.weatherAt({ ...p, name: where, day }) : where ? routes.weatherSearch({ q: where, day }) : null;
    }),
  ]),
  maps: Object.freeze([
    A("maps", "directions", "Directions", "directions", ["place", "location", "event"], (c) => {
      const p = coordsOf(c);
      if (p) return routes.mapsDirections({ ...p, name: c.kind === "event" ? str(c.data, "where") : c.title });
      const where = c.kind === "event" ? str(c.data, "where") : "";
      return where ? routes.mapsSearch(where) : null;
    }),
    A("maps", "show", "Show on map", "map", ["weather", "photo"], (c) => {
      const p = coordsOf(c);
      return p && routes.mapsAt({ ...p, name: c.kind === "photo" ? "Photo location" : c.title, zoom: c.kind === "photo" ? 16 : 11 });
    }),
  ]),
  notes: Object.freeze([
    A("notes", "event", "Add to calendar", "today", ["event"], (c) => {
      const d = c.data || {};
      return routes.notesInvite({ title: c.title, start: str(d, "start", 16), end: str(d, "end", 16), allDay: d.allDay === true, where: str(d, "where"), tz: str(d, "tz", 64) });
    }),
    A("notes", "place-event", "Add to calendar as location", "today", ["place", "location"], (c, { now = Date.now() } = {}) => {
      // A live location card carries no place (its title is just "Live location"): nothing to put in a calendar.
      if (c.data && c.data.live === true) return null;
      const where = [c.title, c.subtitle].filter(Boolean).join(", ");
      return routes.notesEventDraft({ title: c.title, start: localYmd(now + 864e5) + "T12:00", end: localYmd(now + 864e5) + "T13:00", where });
    }),
    A("notes", "plan", "Plan outdoor event", "today", ["weather"], (c, { now = Date.now() } = {}) => {
      const d = c.data || {}, day = ymd(str(d, "day", 10)) || localYmd(now);
      const hour = typeof d.hour === "number" && Number.isInteger(d.hour) && d.hour >= 0 && d.hour <= 22 ? d.hour : null;
      const hh = (n) => String(n).padStart(2, "0") + ":00";
      return routes.notesEventDraft({ title: "Outdoor plan", start: hour == null ? day : day + "T" + hh(hour), end: hour == null ? day : day + "T" + hh(hour + 1), allDay: hour == null, where: c.title });
    }),
    A("notes", "save", "Save to FreeNotes", "note", ["quote", "text", "lyrics", "song"], (c) => {
      const d = c.data || {};
      const kind = c.kind === "quote" ? "quote" : c.kind === "song" || c.kind === "lyrics" ? "lyrics" : "text";
      const text = str(d, "quote") || str(d, "text") || c.title;
      return routes.notesImport({ kind, title: c.kind === "quote" ? "" : c.title, text, source: c.subtitle || "", from: c.app });
    }),
  ]),
  music: Object.freeze([
    A("music", "play", "Play", "play", ["song", "listen", "station", "album", "playlist"], (c) => (c.app === "music" ? c.route : routes.musicSearch(c.title))),
    A("music", "audiobooks", "Audiobooks", "music", ["book", "author"], (c) => { const a = str(c.data, "author", 120) || (c.kind === "author" ? c.title : ""); return a ? routes.musicAudiobooks(a) : null; }),
  ]),
  video: Object.freeze([
    A("video", "search", "Films & readings", "movie", ["book", "author"], (c) => { const a = str(c.data, "author", 120) || (c.kind === "author" ? c.title : ""); return a ? routes.videoSearch(a) : null; }),
  ]),
  math: Object.freeze([
    A("math", "practice", "Practice this", "calc", ["tool", "game"], (c) => {
      const map = c.kind === "tool" ? TOOL_SKILLS : GAME_SKILLS, key = str(c.data, c.kind === "tool" ? "tool" : "game", 64);
      return own(map, key) ? routes.mathSkill(map[key]) : null;
    }),
  ]),
  tools: Object.freeze([
    A("tools", "tool", "Use the tool", "build", ["practice"], (c) => { const t = skillTool(str(c.data, "skill", 64)); return t ? routes.tool(t) : null; },
      (c) => TOOL_NAMES[skillTool(str(c.data, "skill", 64))] || ""),
  ]),
  games: Object.freeze([
    A("games", "play", "Play a number game", "gamepad", ["practice"], (c) => { const g = skillGame(str(c.data, "skill", 64)); return g ? routes.game(g) : null; },
      (c) => (GAME_NAMES[skillGame(str(c.data, "skill", 64))] ? "Play " + GAME_NAMES[skillGame(str(c.data, "skill", 64))] : "")),
  ]),
});

// The actions other apps offer for a card: [{ id, app, appName, label, icon, route, url, run() }].
// `from` (default: the card's own app) is left out: you're already there.
export function actionsFor(card, { from, now = Date.now(), nav } = {}) {
  const c = validateCard(card);
  if (!c) return [];
  const here = typeof from === "string" ? from : c.app;
  const out = [];
  for (const [app, list] of Object.entries(ACCEPTS)) {
    if (app === here || !appById(app)) continue;
    for (const a of list) {
      if (!a.kinds.includes(c.kind)) continue;
      let r = null;
      try { r = a.route(c, { now }); } catch { r = null; }
      const url = r && intentUrl(app, r);
      if (!url) continue;
      const route = safeRoute(r);
      let label = a.label;
      if (a.labelFor) { try { label = a.labelFor(c) || a.label; } catch {} }
      out.push({ id: a.id, app, appName: appById(app).name, label, icon: a.icon, route, url, run: () => openIn(app, route, { nav }) });
    }
  }
  return out;
}
// One action by id ("weather:here"), or null.
export const actionFor = (card, id, opts) => actionsFor(card, opts).find((a) => a.id === id) || null;

/* ---------------------------------------------------------------- summaries */

// localStorage["fc-summary:<app>"] = { v: 1, at, items: [{ title, sub?, route, until? }] }.
// Text only, at most 3 items; each route is that app's own checked hash route.
// Apps publish only what's safe to show on the hub: never note bodies, vault
// or locked content (an app that's locked publishes nothing).
export const SUMMARY_PREFIX = "fc-summary:";
export const SUMMARY_LIMITS = Object.freeze({ raw: 4096, items: 3, title: 80, sub: 80, maxAge: 7 * 864e5, future: 5 * 60e3 });
export const SUMMARY_APPS = Object.freeze(["notes", "weather", "video", "music", "books"]);
const storageOf = (s) => s || (typeof localStorage !== "undefined" ? localStorage : null);
function cleanItem(x, now) {
  if (!isPlain(x)) return null;
  const title = cleanText(own(x, "title") ? x.title : "", SUMMARY_LIMITS.title);
  const route = cleanRoute(own(x, "route") ? x.route : null);
  if (!title || !route) return null;
  const it = { title, route };
  const sub = cleanText(own(x, "sub") ? x.sub : "", SUMMARY_LIMITS.sub);
  if (sub) it.sub = sub;
  if (own(x, "until")) {
    const u = x.until;
    if (typeof u !== "number" || !Number.isFinite(u)) return null;
    if (u < now) return null; // over (an event that has ended)
    it.until = u;
  }
  return it;
}
// Anything -> { app, at, items } or null (wrong shape, too big, stale, from the future, empty).
export function cleanSummary(x, app, { now = Date.now(), maxAge = SUMMARY_LIMITS.maxAge } = {}) {
  if (!SUMMARY_APPS.includes(app)) return null;
  let o = x;
  if (typeof x === "string") {
    if (x.length > SUMMARY_LIMITS.raw) return null;
    try { o = JSON.parse(x); } catch { return null; }
  }
  if (!isPlain(o) || !own(o, "v") || o.v !== 1) return null;
  const at = own(o, "at") ? o.at : null;
  if (typeof at !== "number" || !Number.isFinite(at) || at > now + SUMMARY_LIMITS.future || now - at > maxAge) return null;
  const list = own(o, "items") && Array.isArray(o.items) ? o.items.slice(0, SUMMARY_LIMITS.items * 4) : [];
  const items = list.map((i) => cleanItem(i, now)).filter(Boolean).slice(0, SUMMARY_LIMITS.items);
  return items.length ? { app, at, items } : null;
}
// Publish (or, with no items, remove) this app's summary. Never throws.
export function publishSummary(app, items, { storage, now = Date.now() } = {}) {
  const ls = storageOf(storage);
  if (!ls || !SUMMARY_APPS.includes(app)) return false;
  try {
    const clean = (Array.isArray(items) ? items : []).map((i) => cleanItem(i, now)).filter(Boolean).slice(0, SUMMARY_LIMITS.items);
    if (!clean.length) { ls.removeItem(SUMMARY_PREFIX + app); return true; }
    const raw = JSON.stringify({ v: 1, at: now, items: clean });
    if (raw.length > SUMMARY_LIMITS.raw) return false;
    // Same items written less than an hour ago: leave it (players publish often).
    let prev = null;
    try { prev = JSON.parse(ls.getItem(SUMMARY_PREFIX + app)); } catch {}
    if (isPlain(prev) && typeof prev.at === "number" && now - prev.at >= 0 && now - prev.at < 3600e3 && JSON.stringify(prev.items) === JSON.stringify(clean)) return true;
    ls.setItem(SUMMARY_PREFIX + app, raw);
    return true;
  } catch { return false; }
}
export const clearSummary = (app, opts) => publishSummary(app, [], opts);
export function readSummary(app, { storage, now = Date.now(), maxAge } = {}) {
  const ls = storageOf(storage);
  if (!ls) return null;
  let raw = null;
  try { raw = ls.getItem(SUMMARY_PREFIX + app); } catch { return null; }
  if (typeof raw !== "string") return null;
  const s = cleanSummary(raw, app, { now, maxAge });
  if (!s) return null;
  const a = appById(app);
  return { ...s, items: s.items.map((i) => ({ ...i, url: a.path + i.route })) };
}
