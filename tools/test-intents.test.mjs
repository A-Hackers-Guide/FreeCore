// Cross-app actions (core/intents.js): every route the registry builds is a
// checked #/ route inside a registered Free app, reads back to the same thing
// in the receiving app's own parser, and hostile cards / summaries can only
// ever produce a plain route of a Free app, or nothing.
//   node --test tools/test-intents.test.mjs
process.env.TZ = "Europe/London";
import test from "node:test";
import assert from "node:assert/strict";
import {
  safeRoute, intentUrl, openIn, routes, ACCEPTS, actionsFor, actionFor, coordsOf, readNoteImport, noteImportBody, noteImportRoute, cleanNoteImport,
  TOOL_SKILLS, GAME_SKILLS, TOOL_NAMES, GAME_NAMES, skillTool, skillGame, forecastDay, publishSummary, readSummary, cleanSummary, clearSummary,
  SUMMARY_PREFIX, SUMMARY_LIMITS, INTENT_ROUTE_MAX, NOTE_IMPORT,
} from "../core/intents.js";
import { cleanRoute, validateCard, CARD_LIMITS } from "../core/messenger.js";
import { ALL_APPS } from "../core/apps.js";
import { parseHashLaunch, launchDayIndex } from "../FreeWeather/safe.js";
import { placeFromLink } from "../FreeMaps/msgcard.js";
import { parseLatLon } from "../FreeMaps/geo.js";
import { readInvite } from "../FreeNotes/msgcard.js";
import { TOOLS } from "../FreeTools/registry.js";
import { byId as GAMES } from "../FreeGames/games/index.js";

const C = (...cps) => String.fromCharCode(...cps);
const pathOf = (id) => ALL_APPS.find((a) => a.id === id).path;
const q = (route) => Object.fromEntries(new URLSearchParams(route.split("?")[1] || ""));
const NOW = new Date(2026, 11, 4, 10, 0).getTime(); // Fri 4 Dec 2026, 10:00 local
const fakeStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };

/* ---------------------------------------------------------------- routes */

test("safeRoute: the card route check, plus long routes only as head + base64url", () => {
  for (const r of ["#/", "#/search?q=a%20b", "#/@51.5,-0.1,16z?q=Big%20Ben", "#/calendar?add=eyJ0Ijox"]) assert.equal(safeRoute(r), r);
  const long = "#/import?d=" + "A".repeat(5000);
  assert.equal(safeRoute(long), long);
  for (const r of ["", "/", "#", "#//evil.example", "javascript:alert(1)", "#/x?u=javascript:alert(1)", "#/x?u=java%0Ascript:alert(1)", "#/x?u=https://evil",
    "#/x?u=%E0%A4%A", "#/<img>", "#/x\\y", "#/" + C(0x202e), "#/a b", null, 5, {}, "#/import?d=" + "A".repeat(INTENT_ROUTE_MAX),
    "#/import?d=" + "A".repeat(600) + "%", "#/import?u=javascript:x&d=" + "A".repeat(600), "#//x=" + "A".repeat(600), "#/" + "x".repeat(200) + "=" + "A".repeat(600)])
    assert.equal(safeRoute(r), null, String(r).slice(0, 60));
});

test("intentUrl / openIn: only Free apps (not the hub or FreeMessenger), path + checked route", () => {
  assert.equal(intentUrl("weather", "#/radar"), "/FreeCore/FreeWeather/#/radar");
  for (const [app, r] of [["hub", "#/"], ["messenger", "#/"], ["evil", "#/"], ["__proto__", "#/"], ["constructor", "#/"], ["weather", "javascript:alert(1)"], ["weather", "#//evil"], [null, "#/"]])
    assert.equal(intentUrl(app, r), null, app + " " + r);
  const went = [];
  assert.equal(openIn("maps", "#/search?q=x", { nav: (u) => went.push(u) }), "/FreeCore/FreeMaps/#/search?q=x");
  assert.equal(openIn("maps", "#//evil.example", { nav: (u) => went.push(u) }), null);
  assert.deepEqual(went, ["/FreeCore/FreeMaps/#/search?q=x"]);
});

test("route makers read back in the receiving apps' own parsers", () => {
  // FreeWeather (safe.js parseHashLaunch is what app.js handleLaunch runs)
  const w = routes.weatherAt({ lat: 51.50735, lon: -0.12776, name: "London", day: "2026-12-06" });
  assert.deepEqual(parseHashLaunch(w), { place: { lat: 51.5074, lon: -0.1278, name: "London" }, day: "2026-12-06" });
  assert.equal(launchDayIndex("2026-12-06", new Date(NOW)), 2);
  assert.deepEqual(parseHashLaunch(routes.weatherAt({ lat: 1, lon: 2 })), { place: { lat: 1, lon: 2, name: "" } });
  assert.deepEqual(parseHashLaunch(routes.weatherSearch({ q: "Hyde Park, London", day: "2026-12-05" })), { search: "Hyde Park, London", day: "2026-12-05" });
  assert.deepEqual(parseHashLaunch(routes.weatherAt({ lat: 1, lon: 2, name: "Data: Bay" })).place.name, "Data Bay", "a name that reads like a scheme is simplified");
  assert.equal(routes.weatherAt({ lat: 1, lon: 2, day: "2026-02-30" }), "#/?lat=1.0000&lon=2.0000", "a day that doesn't exist is dropped");
  // FreeMaps (msgcard.js placeFromLink is what atView runs; the search view reads ?q=; directions reads to=lat,lon via geo.js parseLatLon)
  const m = routes.mapsAt({ lat: 51.50073, lon: -0.12463, name: "Big Ben" });
  const p = placeFromLink(m.slice(2).split("?")[0], q(m));
  assert.equal(p.lat, 51.50073); assert.equal(p.lon, -0.12463); assert.equal(p.q, "Big Ben");
  assert.equal(q(routes.mapsSearch("Café Müller, Berlin")).q, "Café Müller, Berlin");
  const d = q(routes.mapsDirections({ lat: 48.85837, lon: 2.294481, name: "Tour Eiffel" }));
  assert.deepEqual(parseLatLon(d.to), { lat: 48.85837, lon: 2.294481 });
  assert.equal(d.tn, "Tour Eiffel");
  // FreeNotes (msgcard.js readInvite is what ?add= and ?new= run)
  const ev = { title: "Picnic", start: "2026-12-06T12:00", end: "2026-12-06T14:00", where: "Hyde Park", tz: "Europe/London" };
  for (const [r, head] of [[routes.notesInvite(ev), "#/calendar?add="], [routes.notesEventDraft(ev), "#/calendar?new="]]) {
    assert.ok(r.startsWith(head));
    assert.deepEqual(readInvite(r.slice(head.length)), { title: "Picnic", start: "2026-12-06T12:00", end: "2026-12-06T14:00", allDay: false, where: "Hyde Park", tz: "Europe/London" });
  }
  assert.deepEqual(readInvite(routes.notesEventDraft({ title: "Day out", start: "2026-12-06" }).split("=")[1]).allDay, true);
  const imp = routes.notesImport({ kind: "quote", text: "It is a truth\nuniversally acknowledged", source: "Pride and Prejudice · Jane Austen", from: "books" });
  assert.deepEqual(readNoteImport(q(imp).d), { v: 1, kind: "quote", title: "", text: "It is a truth\nuniversally acknowledged", source: "Pride and Prejudice · Jane Austen", from: "books" });
  // FreeMusic / FreeVideo search, FreeArithmetic skill, FreeTools tool, FreeGames game
  assert.equal(q(routes.musicAudiobooks("Jane Austen")).q, "Jane Austen");
  assert.ok(routes.musicAudiobooks("x").startsWith("#/books?q="));
  assert.equal(q(routes.videoSearch("Mark Twain")).q, "Mark Twain");
  assert.equal(routes.mathSkill("g8-slope-graph"), "#/skill/g8-slope-graph?a=math");
  assert.equal(routes.tool("graph"), "#/graph");
  assert.equal(routes.game("crosssums"), "#/game/crosssums");
  for (const bad of ["../x", "a/b", "A", "", "x".repeat(65), "javascript:x", null]) {
    assert.equal(routes.mathSkill(bad), null); assert.equal(routes.tool(bad), null); assert.equal(routes.game(bad), null);
  }
  for (const [lat, lon] of [[91, 0], [0, 181], [NaN, 0], ["1e2", 0], [null, null], [{}, 1], ["", ""]]) {
    assert.equal(routes.weatherAt({ lat, lon }), null); assert.equal(routes.mapsAt({ lat, lon }), null); assert.equal(routes.mapsDirections({ lat, lon }), null);
  }
});

/* -------------------------------------------------------------- registry */

const SAMPLES = [
  { v: 1, app: "maps", kind: "place", title: "Big Ben", subtitle: "Westminster, London", route: "#/@51.50073,-0.12463,17?q=Big%20Ben", data: { lat: 51.50073, lon: -0.12463 } },
  { v: 1, app: "maps", kind: "place", title: "Meet here", route: "#/@1.5,2.5,15z?q=Meet%20here" },
  { v: 1, app: "notes", kind: "event", title: "Picnic", route: "#/calendar", data: { start: "2026-12-06T12:00", allDay: false, where: "Hyde Park, London" } },
  { v: 1, app: "notes", kind: "event", title: "Far away", route: "#/calendar", data: { start: "2027-06-01", where: "Rome" } },
  { v: 1, app: "weather", kind: "weather", title: "London", route: "#/?lat=51.5085&lon=-0.1257&name=London", data: { day: "2026-12-05", hour: 14 } },
  { v: 1, app: "photos", kind: "photo", title: "Photo location", route: "#/", data: { lat: 40.6892, lon: -74.0445 } },
  { v: 1, app: "books", kind: "quote", title: "“It is a truth”", subtitle: "Pride and Prejudice · Jane Austen", route: "#/book/g1342", data: { quote: "It is a truth universally acknowledged" } },
  { v: 1, app: "books", kind: "book", title: "Emma", route: "#/book/g158", data: { author: "Jane Austen" } },
  { v: 1, app: "music", kind: "song", title: "Blue Danube", route: "#/album/blue_danube", data: {} },
  { v: 1, app: "tools", kind: "tool", title: "Fractions", route: "#/fraction", data: { tool: "fraction" } },
  { v: 1, app: "games", kind: "game", title: "Cross Sums", route: "#/game/crosssums", data: { game: "crosssums" } },
  { v: 1, app: "math", kind: "practice", title: "Slope", route: "#/skill/g8-slope-graph", data: { skill: "g8-slope-graph" } },
];

test("actionsFor: the expected actions, each a checked route in its own app", () => {
  const ids = (c, o) => actionsFor(c, { now: NOW, ...o }).map((a) => a.id);
  assert.deepEqual(ids(SAMPLES[0]), ["weather:here", "notes:place-event"]);
  assert.deepEqual(ids(SAMPLES[0], { from: "notes" }), ["weather:here", "maps:directions"]);
  assert.deepEqual(ids(SAMPLES[2]), ["weather:day", "maps:directions"]);
  assert.deepEqual(ids(SAMPLES[3]), ["maps:directions"], "no weather beyond the 16-day forecast");
  assert.deepEqual(ids(SAMPLES[4]), ["maps:show", "notes:plan"]);
  assert.deepEqual(ids(SAMPLES[5]), ["weather:here", "maps:show"]);
  assert.deepEqual(ids(SAMPLES[6]), ["notes:save"]);
  assert.deepEqual(ids(SAMPLES[7]), ["music:audiobooks", "video:search"]);
  assert.deepEqual(ids(SAMPLES[8]), ["notes:save"], "a song from FreeMusic itself isn't sent back to FreeMusic");
  assert.deepEqual(ids({ ...SAMPLES[8], app: "video" }), ["notes:save", "music:play"]);
  assert.deepEqual(ids(SAMPLES[9]), ["math:practice"]);
  assert.deepEqual(ids(SAMPLES[10]), ["math:practice"]);
  assert.deepEqual(ids(SAMPLES[11]), ["tools:tool"]);
  assert.equal(actionFor(SAMPLES[11], "tools:tool").label, "Graphing calculator");
  assert.equal(actionFor({ ...SAMPLES[11], data: { skill: "g2-add-20-all" } }, "games:play").label, "Play Cross Sums");
  for (const c of SAMPLES) for (const a of actionsFor(c, { now: NOW, from: "none" })) {
    assert.equal(safeRoute(a.route), a.route, a.id);
    assert.equal(a.url, pathOf(a.app) + a.route, a.id);
    assert.ok(!a.url.includes("://") && a.url.startsWith("/FreeCore/Free"), a.url);
    assert.ok(a.label && a.appName.startsWith("Free"));
  }
  // Each event action lands where it says.
  const wd = actionFor(SAMPLES[2], "weather:day", { now: NOW });
  assert.equal(wd.url.split("#")[0], "/FreeCore/FreeWeather/");
  assert.deepEqual(parseHashLaunch(wd.route), { search: "Hyde Park, London", day: "2026-12-06" });
  assert.equal(q(actionFor(SAMPLES[2], "maps:directions").route).q, "Hyde Park, London");
  const plan = actionFor(SAMPLES[4], "notes:plan");
  assert.deepEqual(readInvite(q(plan.route).new), { title: "Outdoor plan", start: "2026-12-05T14:00", end: "2026-12-05T15:00", allDay: false, where: "London", tz: readInvite(q(plan.route).new).tz });
  assert.equal(readInvite(q(actionFor(SAMPLES[0], "notes:place-event", { now: NOW }).route).new).where, "Big Ben, Westminster, London");
  assert.deepEqual(coordsOf(SAMPLES[4]), { lat: 51.5085, lon: -0.1257 });
  assert.deepEqual(coordsOf(SAMPLES[1]), { lat: 1.5, lon: 2.5 });
  const photo = actionFor(SAMPLES[5], "maps:show");
  assert.equal(photo.route, "#/@40.689200,-74.044500,16z?q=Photo%20location", "a photo sends coordinates only");
  let ran = null;
  assert.equal(actionFor(SAMPLES[9], "math:practice", { nav: (u) => { ran = u; } }).run(), "/FreeCore/FreeArithmetic/#/skill/g5-frac-add-unlike?a=math");
  assert.equal(ran, "/FreeCore/FreeArithmetic/#/skill/g5-frac-add-unlike?a=math");
});

test("every registry action round-trips for every kind it accepts (fuzzed values)", () => {
  const names = ["Big Ben", "Café Müller", "東京タワー", "Data: Bay", "a&lat=0&lon=0", "100% %zz", "x".repeat(500), "<b>x</b>", "javascript:alert(1)", "http://evil.example/"];
  let n = 0;
  for (const [app, list] of Object.entries(ACCEPTS)) for (const a of list) for (const kind of a.kinds) for (const name of names) {
    const card = validateCard({ v: 1, app: app === "maps" ? "weather" : "maps", kind, title: name, subtitle: name, route: "#/",
      data: { lat: 45.5, lon: -73.6, start: "2026-12-06T09:30", where: name, quote: name, author: name, tool: "graph", game: "cages", skill: "g6-percent-of", day: "2026-12-05", hour: 9 } });
    for (const x of actionsFor(card, { now: NOW, from: "none" })) {
      n++;
      assert.equal(safeRoute(x.route), x.route);
      assert.ok(x.url.startsWith(pathOf(x.app) + "#/"));
      assert.ok(!/^#\/\//.test(x.route));
      const dec = decodeURIComponent(x.route.replace(/=[A-Za-z0-9_-]{40,}$/, "="));
      assert.ok(!/javascript:|:\/\//i.test(dec), x.route);
    }
  }
  assert.ok(n > 200, "fuzz ran " + n);
});

test("hostile cards: nothing, never a throw, never another site", () => {
  const evil = [null, undefined, 5, "x", [], { v: 2 }, { v: 1, app: "messenger", kind: "place", title: "x", route: "#/" },
    { v: 1, app: "maps", kind: "place", title: "x", route: "javascript:alert(1)", data: { lat: 1, lon: 2 } },
    { v: 1, app: "maps", kind: "place", title: "x", route: "#/", data: { lat: 1e9, lon: 2 } },
    { v: 1, app: "maps", kind: "place", title: "x", route: "#/", data: { lat: "51.5", lon: "x" } },
    JSON.parse('{"v":1,"app":"maps","kind":"place","title":"x","route":"#/","data":{"__proto__":{"lat":1,"lon":2}}}'),
    { v: 1, app: "tools", kind: "tool", title: "x", route: "#/", data: { tool: "constructor" } },
    { v: 1, app: "tools", kind: "tool", title: "x", route: "#/", data: { tool: "__proto__" } },
    { v: 1, app: "games", kind: "game", title: "x", route: "#/", data: { game: "toString" } },
    { v: 1, app: "math", kind: "practice", title: "x", route: "#/", data: { skill: "../../x" } },
    { v: 1, app: "notes", kind: "event", title: "x", route: "#/", data: { start: "2026-13-45", where: "x" } },
    { v: 1, app: "weather", kind: "weather", title: "x", route: "#/?lat=91&lon=0" },
    { v: 1, app: "maps", kind: "place", title: "x".repeat(10000), route: "#/" }];
  for (const c of evil) {
    const acts = actionsFor(c, { now: NOW });
    for (const a of acts) assert.ok(a.url.startsWith(pathOf(a.app) + "#/") && safeRoute(a.route));
    const ids = acts.map((a) => a.id);
    assert.ok(!ids.includes("weather:here") || coordsOf(c), JSON.stringify(c)?.slice(0, 80));
    assert.ok(!ids.includes("math:practice") && !ids.includes("tools:tool"), JSON.stringify(c)?.slice(0, 80));
  }
  assert.deepEqual(actionsFor({ v: 1, app: "maps", kind: "place", title: "x", route: "#/", data: { lat: 1e9, lon: 2 } }, { now: NOW }).map((a) => a.id), ["notes:place-event"]);
});

test("maths links: every tool, skill and game id exists in its app", async () => {
  const toolIds = new Set(TOOLS.map((t) => t.id));
  for (const [tool, sk] of Object.entries(TOOL_SKILLS)) { assert.ok(toolIds.has(tool), tool); assert.ok(TOOL_NAMES[tool], tool); assert.match(sk, /^[a-z0-9-]+$/); }
  for (const g of Object.keys(GAME_SKILLS)) { assert.ok(GAMES[g], g); assert.ok(GAME_NAMES[g]); }
  const { loadArea, skill } = await import("../FreeArithmetic/engine/curriculum.js");
  await loadArea("math");
  for (const sk of [...Object.values(TOOL_SKILLS), ...Object.values(GAME_SKILLS)]) assert.ok(skill(sk) && skill(sk).area === "math", "skill " + sk);
  // Every mapped maths skill points at a real tool / game.
  let mapped = 0;
  const { allSkills } = await import("../FreeArithmetic/engine/curriculum.js");
  for (const s of allSkills().filter((x) => x.area === "math")) {
    const t = skillTool(s.id), g = skillGame(s.id);
    if (t) { mapped++; assert.ok(toolIds.has(t), s.id + " -> " + t); }
    if (g) assert.ok(GAMES[g], s.id + " -> " + g);
  }
  assert.ok(mapped > 50, "many maths skills have a tool: " + mapped);
  assert.equal(skillTool("g8-slope-graph"), "graph");
  assert.equal(skillTool("g5-frac-add-unlike"), "fraction");
  assert.equal(skillGame("g2-add-20-all"), "crosssums");
  assert.equal(skillTool("<x>"), null);
});

/* --------------------------------------------------------------- imports */

test("note imports: text only, capped, and the saved Markdown can't load images or run code", () => {
  const evilText = "Hi ![t](https://evil.example/p.png)\n```run\nalert(1)\n```\n<img src=x onerror=alert(1)>" + C(0x202e) + C(0) + "\r\nend";
  const r = noteImportRoute({ kind: "text", title: "T" + C(0x200b), text: evilText, source: "S\nX", from: "books" });
  const imp = readNoteImport(q(r).d);
  assert.equal(imp.title, "T");
  assert.ok(!imp.text.includes(C(0x202e)) && !imp.text.includes(C(0)) && !imp.text.includes("\r"));
  assert.equal(imp.source, "S X");
  const md = noteImportBody(imp);
  assert.ok(!md.includes("![t]") && md.includes("!\\[t]"), "image syntax escaped");
  assert.ok(!/^```/m.test(md), "no code fence survives");
  assert.match(noteImportBody({ v: 1, kind: "quote", text: "a\nb", source: "Book", from: "books" }), /^> a\n> b\n\n— Book · from FreeBooks$/);
  // Long text is shortened to fit; anything broken reads as nothing.
  const long = noteImportRoute({ text: "word ".repeat(5000) });
  assert.ok(long && long.length <= INTENT_ROUTE_MAX && readNoteImport(q(long).d).text.length <= NOTE_IMPORT.text);
  const wide = noteImportRoute({ text: "東".repeat(4000) });
  assert.ok(wide && readNoteImport(q(wide).d).text.endsWith("…"));
  for (const bad of ["", "!!", "A".repeat(NOTE_IMPORT.code + 1), Buffer.from("not json").toString("base64url"), Buffer.from('{"v":2,"text":"x"}').toString("base64url"),
    Buffer.from('{"v":1,"text":""}').toString("base64url"), Buffer.from([0xff, 0xfe]).toString("base64url"), null, 7])
    assert.equal(readNoteImport(bad), null, String(bad).slice(0, 30));
  assert.equal(cleanNoteImport({ v: 1, text: "x", from: "messenger" }).from, "");
  assert.equal(cleanNoteImport({ v: 1, text: "x", kind: "html" }).kind, "text");
  assert.equal(cleanNoteImport(JSON.parse('{"v":1,"text":{"toString":"x"}}')), null);
});

/* ------------------------------------------------------------- summaries */

test("summaries: publish, read, stale / future / hostile data is skipped", () => {
  const ls = fakeStorage();
  assert.ok(publishSummary("music", [{ title: "Song", sub: "Artist", route: "#/now" }], { storage: ls, now: NOW }));
  assert.deepEqual(readSummary("music", { storage: ls, now: NOW + 1000 }), { app: "music", at: NOW, items: [{ title: "Song", sub: "Artist", route: "#/now", url: "/FreeCore/FreeMusic/#/now" }] });
  assert.equal(readSummary("music", { storage: ls, now: NOW + SUMMARY_LIMITS.maxAge + 1 }), null, "stale");
  assert.equal(readSummary("music", { storage: ls, now: NOW + 7200e3, maxAge: 3600e3 }), null, "per-reader max age");
  assert.equal(readSummary("music", { storage: ls, now: NOW - 3600e3 }), null, "from the future");
  // Same items again within the hour: not rewritten.
  publishSummary("music", [{ title: "Song", sub: "Artist", route: "#/now" }], { storage: ls, now: NOW + 60e3 });
  assert.equal(JSON.parse(ls.getItem(SUMMARY_PREFIX + "music")).at, NOW);
  // An event that has ended drops out.
  publishSummary("notes", [{ title: "Dentist", sub: "Today · 15:00", route: "#/calendar/agenda?d=2026-12-04", until: NOW + 3600e3 }], { storage: ls, now: NOW });
  assert.equal(readSummary("notes", { storage: ls, now: NOW + 1800e3 }).items.length, 1);
  assert.equal(readSummary("notes", { storage: ls, now: NOW + 7200e3 }), null);
  // Empty -> removed; unknown apps refused.
  publishSummary("music", [], { storage: ls, now: NOW });
  assert.equal(ls.getItem(SUMMARY_PREFIX + "music"), null);
  assert.equal(publishSummary("messenger", [{ title: "x", route: "#/" }], { storage: ls }), false);
  assert.equal(publishSummary("__proto__", [{ title: "x", route: "#/" }], { storage: ls }), false);
  clearSummary("notes", { storage: ls });
  assert.equal(ls.getItem(SUMMARY_PREFIX + "notes"), null);
  // Hostile raw values, as anything on the origin (or a restored backup) could write them.
  const evil = '<img src=x onerror="alert(1)">';
  const raw = (o) => (typeof o === "string" ? o : JSON.stringify(o));
  const cases = [
    "not json", "null", "[]", raw({ v: 2, at: NOW, items: [{ title: "x", route: "#/" }] }), raw({ v: 1, at: "now", items: [{ title: "x", route: "#/" }] }),
    raw({ v: 1, at: NOW, items: [{ title: { html: evil }, route: "#/" }] }), raw({ v: 1, at: NOW, items: [{ title: "x", route: "javascript:alert(1)" }] }),
    raw({ v: 1, at: NOW, items: [{ title: "x", route: "#//evil.example" }] }), raw({ v: 1, at: NOW, items: [{ title: "x", route: "https://evil.example/" }] }),
    raw({ v: 1, at: NOW, items: [{ title: "x", route: "#/", until: "soon" }] }), raw({ v: 1, at: NOW, items: "x" }),
    raw({ v: 1, at: NOW, items: [{ title: "x".repeat(5000), route: "#/" }] }), raw({ v: 1, at: Infinity, items: [{ title: "x", route: "#/" }] }),
  ];
  for (const c of cases) { ls.setItem(SUMMARY_PREFIX + "video", c); assert.equal(readSummary("video", { storage: ls, now: NOW }), null, c.slice(0, 60)); }
  ls.setItem(SUMMARY_PREFIX + "video", raw({ v: 1, at: NOW, items: [{ title: "A" + C(0x202e) + "B\nC" + evil, sub: { x: 1 }, route: "#/watch/archive/x?t=5", extra: "dropped" }, 1, null, { title: "2", route: "#/" }, { title: "3", route: "#/" }, { title: "4", route: "#/" }] }));
  const s = readSummary("video", { storage: ls, now: NOW });
  assert.equal(s.items.length, 3, "at most 3 items");
  assert.deepEqual(s.items[0], { title: "AB C" + evil, route: "#/watch/archive/x?t=5", url: "/FreeCore/FreeVideo/#/watch/archive/x?t=5" });
  assert.equal(cleanSummary(raw({ v: 1, at: NOW, items: [{ title: "x", route: "#/" }] }), "hub", { now: NOW }), null);
  const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("full"); }, removeItem() { throw new Error("denied"); } };
  assert.equal(readSummary("music", { storage: throwing }), null);
  assert.equal(publishSummary("music", [{ title: "x", route: "#/" }], { storage: throwing }), false);
});

test("forecastDay: today to 15 days ahead, on this device's calendar", () => {
  assert.equal(forecastDay("2026-12-04", NOW), 0);
  assert.equal(forecastDay("2026-12-19", NOW), 15);
  assert.equal(forecastDay("2026-12-20", NOW), -1);
  assert.equal(forecastDay("2026-12-03", NOW), -1);
  assert.equal(forecastDay("2026-02-30", NOW), -1);
  assert.equal(forecastDay("x", NOW), -1);
  assert.ok(CARD_LIMITS.route === 512 && cleanRoute("#/"));
});

test("a live location card offers no calendar event (it carries no place)", () => {
  const until = Date.now() + 3600e3;
  const live = { v: 1, app: "maps", kind: "location", title: "Live location", route: "#/live?sync=abcdefghijklmnop1234&until=" + until, data: { sync: "abcdefghijklmnop1234", live: true, until } };
  assert.equal(actionsFor(live).some((a) => a.id === "notes:place-event"), false);
  const place = { v: 1, app: "maps", kind: "place", title: "Big Ben", route: "#/@51.5,-0.12,17z" };
  assert.ok(actionsFor(place).some((a) => a.id === "notes:place-event"));
});

test("routes.studyMix: Study Mix deep link for a book, optional 1-based chapter", () => {
  assert.equal(routes.studyMix("scan-abc123"), "#/studymix?book=scan-abc123");
  assert.equal(routes.studyMix("scan-abc123", 3), "#/studymix?book=scan-abc123&ch=3");
  assert.equal(routes.studyMix("local:my book/1"), "#/studymix?book=local%3Amy%20book%2F1", "id is %-encoded");
  assert.equal(routes.studyMix("x", 0), "#/studymix?book=x", "chapter numbers start at 1");
  assert.equal(routes.studyMix("x", 2.5), "#/studymix?book=x");
  for (const bad of ["", null, undefined, 5, "a".repeat(201), "javascript://x"]) assert.equal(routes.studyMix(bad), null, String(bad));
  assert.equal(intentUrl("music", routes.studyMix("scan-1")), "/FreeCore/FreeMusic/#/studymix?book=scan-1");
});
