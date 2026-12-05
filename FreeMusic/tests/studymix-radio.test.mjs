// Study Mix network backgrounds: station filtering / sorting, the fallback order and the Audius queue, on fixture JSON.
//   node --test FreeMusic/tests/studymix-radio.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { filterStations, loadStations, nextAfter, startStation, savedStation, audiusQueue, radioQuery, radioItem, audiusItem, RADIO_TAGS, AUDIUS_QUERIES } from "../studymix-radio.js";
import { parseAudius, audiusTrack } from "../extsources.js";
import { BED_KINDS } from "../studymix-logic.js";

const st = (o) => ({ stationuuid: o.id, name: o.name || o.id, url_resolved: "https://s.test/" + o.id, lastcheckok: 1, votes: 10, clickcount: 5, tags: "lofi,chill", hls: 0, countrycode: "DE", codec: "MP3", bitrate: 128, ...o });
const FIX = [
  st({ id: "a", name: "Lofi Girl Radio", votes: 900 }),
  st({ id: "b", name: "Calm Piano", votes: 500, tags: "piano,classical" }),
  st({ id: "c", name: "Plain Http", url_resolved: "http://s.test/c", votes: 9999 }),
  st({ id: "d", name: "Dead Stream", lastcheckok: 0, votes: 9999 }),
  st({ id: "e", name: "HLS Stream", hls: 1, votes: 9999 }),
  st({ id: "f", name: "Adult Chill", votes: 9999 }),
  st({ id: "g", name: "Fine Station", tags: "ambient,explicit", votes: 9999 }),
  st({ id: "h", name: "Tied B", votes: 300, clickcount: 7 }),
  st({ id: "i", name: "Tied A", votes: 300, clickcount: 7 }),
  st({ id: "j", name: "lofi girl radio", votes: 800, url_resolved: "https://s.test/j" }), // same name as a, fewer votes
  st({ id: "a", name: "Lofi Girl Radio again", votes: 1 }), // same uuid
  st({ id: "k", name: "Shared Url", url_resolved: "https://s.test/a", votes: 5 }),
  st({ id: "l", name: "  Nsfw Beats ", nsfw: true, votes: 9999 }),
  st({ id: "m", name: "String ok", lastcheckok: "1", votes: "250" }),
  st({ id: "n", name: "", votes: 9999 }),
  null, "junk",
];
test("filterStations: working https non-HLS non-adult only, deduplicated, most votes first", () => {
  const out = filterStations(FIX);
  assert.deepEqual(out.map((s) => s.uuid), ["a", "b", "i", "h", "m"], "ties: more clicks equal, then name (Tied A before Tied B)");
  assert.ok(out.every((s) => s.url.startsWith("https://")));
});
test("filterStations: ties by clicks then name, votes as strings are numbers, cap", () => {
  const out = filterStations([st({ id: "x", name: "Zed", votes: 5, clickcount: 1 }), st({ id: "y", name: "Alpha", votes: 5, clickcount: 1 }), st({ id: "z", name: "Top", votes: 5, clickcount: 9 })]);
  assert.deepEqual(out.map((s) => s.name), ["Top", "Alpha", "Zed"]);
  assert.equal(filterStations(FIX, { max: 2 }).length, 2);
  assert.equal(filterStations(null).length, 0);
});
test("filterStations: names go through cleanIf (profanity bleeped in Clean mode)", () => {
  const out = filterStations([st({ id: "q", name: "Shit Lofi" })]);
  assert.ok(out.length === 1 && !/shit/i.test(out[0].name), out[0].name);
});
test("loadStations: one search per tag with the right query, merged and sorted, tolerates a failing tag", async () => {
  const seen = [];
  const rb = async (path, p) => { seen.push([path, p]); if (p.tag === "sleep") throw new Error("boom"); return p.tag === "lofi" ? [st({ id: "a", votes: 5 })] : p.tag === "piano" ? [st({ id: "b", votes: 50 }), st({ id: "a", votes: 5 })] : []; };
  const out = await loadStations(rb);
  assert.equal(seen.length, RADIO_TAGS.length);
  assert.ok(seen.every(([path, p]) => path === "stations/search" && p.order === "votes" && p.reverse === "true" && p.lastcheckok === "1" && p.hidebroken === "true" && p.is_https === "true"));
  assert.deepEqual(seen.map(([, p]) => p.tag), RADIO_TAGS);
  assert.deepEqual(RADIO_TAGS, ["lofi", "chillout", "ambient", "study", "classical", "piano", "sleep"]);
  assert.deepEqual(out.map((s) => s.uuid), ["b", "a"]);
  await assert.rejects(loadStations(async () => { throw new Error("down"); }), /down/);
  assert.equal(radioQuery("lofi").tag, "lofi");
});
test("fallback order: next after the current in list order, wrapping, skipping failed ones", () => {
  const list = filterStations([st({ id: "a", votes: 40 }), st({ id: "b", votes: 30 }), st({ id: "c", votes: 20 }), st({ id: "d", votes: 10 })]);
  assert.deepEqual(list.map((s) => s.uuid), ["a", "b", "c", "d"]);
  const failed = new Set();
  let cur = "b", order = [];
  for (;;) { failed.add(cur); const n = nextAfter(list, cur, failed); if (!n) break; order.push(n.uuid); cur = n.uuid; }
  assert.deepEqual(order, ["c", "d", "a"], "b failed -> c -> d -> wraps to a -> nothing left");
  assert.equal(nextAfter(list, "a", new Set(["a", "b"]))?.uuid, "c", "failed ones are skipped");
  assert.equal(nextAfter(list, "zzz", new Set(["a"]))?.uuid, "b", "unknown current starts from the top");
  assert.equal(nextAfter([], "a"), null);
  assert.equal(nextAfter(list, "d", new Set(["a", "b", "c", "d"])), null);
});
test("startStation: remembered choice first, else the top station; a remembered one that is no longer listed still works", () => {
  const list = filterStations([st({ id: "a", votes: 40 }), st({ id: "b", votes: 30 })]);
  assert.equal(startStation(list, null).uuid, "a");
  assert.equal(startStation(list, savedStation(list[1])).uuid, "b");
  assert.equal(startStation(list, { uuid: "gone", name: "Old", url: "https://old.test/s" }).uuid, "gone");
  assert.equal(startStation(list, { uuid: "gone", name: "Old", url: "http://old.test/s" }).uuid, "a", "http memory is ignored");
  assert.equal(startStation(list, savedStation(list[0]), new Set(["a"])).uuid, "b");
  assert.equal(startStation([], null), null);
  assert.deepEqual(radioItem(list[0]), { url: list[0].url, title: list[0].name, live: true, id: "a" });
});
const au = (id, title, extra = {}) => ({ id, title, duration: 120, user: { name: "Artist " + id }, genre: "Lo-Fi", is_streamable: true, play_count: 1, permalink: "/x/" + id, ...extra });
test("Audius: explicit and adult-flagged tracks never queue; queue mixes the searches, dedupes, caps, keeps cleaned titles", () => {
  // mapped directly: parseAudius itself already hides these in Clean mode, the queue must hide them in any mode
  const a = [au("1", "Study One"), au("2", "Bad", { parental_warning_type: "explicit" }), au("3", "Tagged", { tags: "adult,chill" }), au("4", "Four")].map((r) => audiusTrack(r)).filter(Boolean);
  assert.ok(parseAudius({ data: [au("2", "Bad", { parental_warning_type: "explicit" })] }).length === 0);
  const b = parseAudius({ data: [au("5", "Study One"), au("6", "Six"), au("7", "Seven")] }); // "Study One" repeats under another artist id -> different artist, kept
  const c = parseAudius({ data: [au("8", "Eight")] });
  assert.ok(a.find((t) => t.id === "au:2").adult && a.find((t) => t.id === "au:3").adult);
  const q = audiusQueue([a, b, c], { n: 9 });
  assert.ok(!q.some((t) => t.adult || t.id === "au:2" || t.id === "au:3"));
  assert.deepEqual(q.map((t) => t.id).slice(0, 3), ["au:1", "au:5", "au:8"], "one from each search in turn");
  assert.equal(audiusQueue([a, b, c], { n: 3 }).length, 3);
  assert.deepEqual(audiusQueue(null), []);
  assert.equal(audiusItem(q[0]).live, false);
  assert.match(audiusItem(q[0]).title, /Study One · Artist 1/);
  assert.deepEqual(AUDIUS_QUERIES, ["lofi study", "ambient", "piano"]);
});
test("Study Mix background list has both new choices", () => {
  const ids = BED_KINDS.map((b) => b[0]);
  assert.ok(ids.includes("radio") && ids.includes("audius"));
  assert.equal(BED_KINDS.find((b) => b[0] === "radio")[1], "Lofi & ambient radio");
  assert.equal(BED_KINDS.find((b) => b[0] === "audius")[1], "Calm tracks from Audius");
});
