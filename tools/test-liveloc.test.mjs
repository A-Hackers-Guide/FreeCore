// Live location over FreeMessenger (core/messenger.js: validateLoc, roundLoc,
// locGate, startLocShare / joinLocShare, validateRelayed).
//   1. Schema: hostile and fuzzed messages never get through validateLoc unless
//      they are exactly the schema (finite numbers, lat / lon on Earth,
//      accuracy bounds, an end time within 8 h, size, no other keys); what
//      comes out is fresh and rounded. The watch / listen rules are unchanged.
//   2. What may leave the device: rounding, the 5 s / 10 m / 1 min gate.
//   3. Two devices through a stand-in messenger relay (the INTEGRATION.md
//      rules, with 0–500 ms of random delay) on a virtual clock: the viewer
//      follows the sharer, never sends a position itself, stops when the
//      sharer stops and when the time runs out; a crafted position from
//      another chat member is dropped.
//   node --test tools/test-liveloc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

const M = await import("../core/messenger.js");
const { validateLoc, validateSync, validateRelay, validateRelayed, roundLoc, locGate, locDistance, startLocShare, joinLocShare, startSync,
  LOC_LIMITS, LOC_DURATIONS, LOC_TYPES, SYNC_LIMITS, SYNC_APPS, SYNC_TYPES } = M;

const NOW = 1_765_000_000_000;
const SID = "AbCdEfGhIjKlMnOpQrStUv";
const H1 = 3600e3;
const good = { v: 1, type: "loc", sid: SID, app: "maps", from: "peer_ABC123", seq: 7, at: NOW, host: true, lat: 51.500729, lon: -0.124626, acc: 12, until: NOW + H1 };

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------ 1. schema */

test("a valid loc, hello, join and leave pass, come back fresh, rounded", () => {
  const m = validateLoc(good, { now: NOW });
  assert.notEqual(m, good);
  assert.deepEqual(m, { ...good, lat: 51.50073, lon: -0.12463 });
  assert.deepEqual(validateLoc(JSON.stringify(good), { now: NOW }), m);
  assert.equal(validateLoc({ ...good, acc: 0.4 }).acc, LOC_LIMITS.accMin, "never finer than accMin");
  assert.equal(validateLoc({ ...good, acc: 12.1 }).acc, 13, "accuracy rounds up");
  assert.equal(Object.is(validateLoc({ ...good, lat: -0.000001 }).lat, -0), false, "no -0");
  for (const [lat, lon] of [[90, 180], [-90, -180], [0, 0]]) assert.ok(validateLoc({ ...good, lat, lon }), `${lat},${lon}`);
  const hello = { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 0, at: NOW, host: true, until: NOW + H1 };
  assert.deepEqual(validateLoc(hello), hello);
  assert.deepEqual(validateLoc({ ...hello, until: undefined, host: undefined }), { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 0, at: NOW, host: false });
  for (const type of ["join", "leave"]) assert.ok(validateLoc({ v: 1, type, sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW }));
  assert.deepEqual([...LOC_TYPES], ["hello", "join", "loc", "leave"]);
  assert.deepEqual(LOC_DURATIONS.map((x) => x / 60e3), [15, 60, 480]);
});

function hostile() {
  return [
    null, undefined, 0, "", "null", "[]", [], "{", true, "x".repeat(10),
    { ...good, v: 2 }, { ...good, v: "1" },
    { ...good, type: "state" }, { ...good, type: "LOC" }, { ...good, type: "relay" }, { ...good, type: "position" },
    { ...good, app: "video" }, { ...good, app: "music" }, { ...good, app: "messenger" }, { ...good, app: ["maps"] }, { ...good, app: undefined },
    { ...good, sid: "short" }, { ...good, sid: SID + "x".repeat(20) }, { ...good, sid: "AbCdEfGh/jKlMnOpQrStUv" },
    { ...good, from: "a" }, { ...good, from: "has space1" }, { ...good, from: null },
    { ...good, seq: -1 }, { ...good, seq: 1.5 }, { ...good, seq: "7" }, { ...good, seq: 2 ** 53 },
    { ...good, at: NaN }, { ...good, at: "1765000000000" }, { ...good, at: 5 }, { ...good, at: 1e15 },
    { ...good, at: NOW - SYNC_LIMITS.skewMs - 1 }, { ...good, at: NOW + SYNC_LIMITS.skewMs + 1 },
    { ...good, host: "true" }, { ...good, host: 1 }, { ...good, host: false }, { ...good, host: undefined }, // only the sharer sends a position
    { ...good, lat: 90.0001 }, { ...good, lat: -90.0001 }, { ...good, lat: NaN }, { ...good, lat: Infinity }, { ...good, lat: "51.5" }, { ...good, lat: null }, { ...good, lat: [51] }, { ...good, lat: undefined },
    { ...good, lon: 180.0001 }, { ...good, lon: -181 }, { ...good, lon: -Infinity }, { ...good, lon: "0" }, { ...good, lon: {} },
    { ...good, acc: -1 }, { ...good, acc: LOC_LIMITS.accMax + 0.1 }, { ...good, acc: NaN }, { ...good, acc: "5" }, { ...good, acc: null }, { ...good, acc: undefined },
    { ...good, until: undefined }, { ...good, until: NOW }, { ...good, until: NOW - 1 }, { ...good, until: NOW + 0.5 }, { ...good, until: "x" },
    { ...good, until: NOW + LOC_LIMITS.maxMs + LOC_LIMITS.untilSlackMs + 1 }, { ...good, until: Infinity },
    { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, until: NOW - 5 },
    { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, item: "x" },
    { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, route: "#/live" },
    { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, lat: 1, lon: 1 }, // a position only in "loc"
    { v: 1, type: "join", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, lat: 1 },
    { v: 1, type: "leave", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, acc: 5 },
    { ...good, extra: 1 }, { ...good, constructor: 1 }, { ...good, toString: "x" }, { ...good, prototype: {} }, { ...good, name: "Ann" }, { ...good, speed: 3 }, { ...good, heading: 90 },
    { ...good, t: 1, playing: true, rate: 1 },
    JSON.parse('{"__proto__":{"polluted":1},"v":1,"type":"loc","sid":"' + SID + '","app":"maps","from":"peer_ABC123","seq":7,"at":' + NOW + ',"host":true,"lat":1,"lon":1,"acc":5,"until":' + (NOW + H1) + "}"),
    '{"__proto__":{"polluted":1},"v":1,"type":"leave","sid":"' + SID + '","app":"maps","from":"peer_ABC123","seq":7,"at":' + NOW + "}",
    { ...good, pad: "x".repeat(600) }, JSON.stringify(good) + " ".repeat(LOC_LIMITS.raw),
  ];
}

test("schema: every hostile variant is refused, never thrown", () => {
  for (const b of hostile()) assert.equal(validateLoc(b, { now: NOW }), null, JSON.stringify(b)?.slice(0, 160));
  const cyc = { ...good }; cyc.self = cyc;
  assert.equal(validateLoc(cyc), null);
  assert.equal(validateLoc({ ...good, lat: 10n }), null);
  assert.equal(validateLoc({ get v() { throw new Error("boom"); } }), null);
  assert.equal({}.polluted, undefined);
});

test("schema fuzz: 20,000 random mutations of valid messages", () => {
  const r = rng(4242);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const junk = () => pick([undefined, null, NaN, -Infinity, Infinity, -1, 0, -0, 0.1, 5, 89.99999, 90, 90.1, -180, 180.5, 4999, 5000, 5001, 2 ** 53, 1e300, -1e300,
    "", "x", "1", " 1", "51.5", true, false, [], [1], {}, { a: 1 }, "\u0000", "‮", "__proto__", "constructor", "x".repeat(300),
    SID, "abcdefgh", NOW, NOW + 1, NOW + H1, NOW + LOC_LIMITS.maxMs, NOW + LOC_LIMITS.maxMs * 2, NOW + 1e9, "maps", "video", "loc", "hello"]);
  const keys = ["v", "type", "sid", "app", "from", "seq", "at", "host", "lat", "lon", "acc", "until", "t", "playing", "rate", "item", "route", "__proto__", "constructor", "x", "toString", "valueOf"];
  const bases = [good, { ...good, lat: -33.86785, lon: 151.20732, acc: 3000 },
    { v: 1, type: "hello", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW, host: true, until: NOW + 15 * 60e3 },
    { v: 1, type: "join", sid: SID, app: "maps", from: "abcdefgh", seq: 1, at: NOW }, { v: 1, type: "leave", sid: SID, app: "maps", from: "abcdefgh", seq: 9, at: NOW }];
  let passed = 0, locs = 0;
  for (let i = 0; i < 20000; i++) {
    const o = JSON.parse(JSON.stringify(pick(bases)));
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const key = pick(keys);
      if (r() < 0.2) delete o[key];
      else if (key === "__proto__") Object.defineProperty(o, "__proto__", { value: junk(), enumerable: true, configurable: true, writable: true });
      else o[key] = junk();
    }
    const input = r() < 0.5 ? o : JSON.stringify(o);
    let m;
    assert.doesNotThrow(() => { m = validateLoc(input, { now: NOW }); });
    // The watch / listen validator never accepts a maps message, and vice versa.
    assert.equal(validateSync(input, { now: NOW })?.app === "maps", false);
    if (!m) continue;
    passed++;
    const allowed = { loc: ["lat", "lon", "acc", "until"], hello: ["until"], join: ["until"], leave: ["until"] }[m.type];
    for (const k of Object.keys(m)) assert.ok(["v", "type", "sid", "app", "from", "seq", "at", "host", ...allowed].includes(k), k);
    assert.equal(Object.getPrototypeOf(m), Object.prototype);
    assert.equal(m.v, 1);
    assert.equal(m.app, "maps");
    assert.match(m.sid, /^[A-Za-z0-9_-]{16,32}$/);
    assert.match(m.from, /^[A-Za-z0-9_-]{8,32}$/);
    assert.ok(Number.isSafeInteger(m.seq) && m.seq >= 0);
    assert.ok(Number.isFinite(m.at) && Math.abs(m.at - NOW) <= SYNC_LIMITS.skewMs);
    assert.equal(typeof m.host, "boolean");
    if ("until" in m) assert.ok(Number.isSafeInteger(m.until) && m.until > m.at && m.until <= m.at + LOC_LIMITS.maxMs + LOC_LIMITS.untilSlackMs);
    if (m.type === "loc") {
      locs++;
      assert.equal(m.host, true);
      assert.ok(Number.isFinite(m.lat) && m.lat >= -90 && m.lat <= 90);
      assert.ok(Number.isFinite(m.lon) && m.lon >= -180 && m.lon <= 180);
      assert.equal(m.lat, Math.round(m.lat * 1e5) / 1e5);
      assert.equal(m.lon, Math.round(m.lon * 1e5) / 1e5);
      assert.ok(Number.isInteger(m.acc) && m.acc >= LOC_LIMITS.accMin && m.acc <= LOC_LIMITS.accMax);
    } else assert.ok(!("lat" in m) && !("lon" in m) && !("acc" in m));
    assert.ok(JSON.stringify(m).length <= LOC_LIMITS.raw);
  }
  assert.ok(passed > 200 && locs > 50, `some mutations stay valid (${passed}, ${locs} positions)`);
  assert.equal({}.polluted, undefined);
});

test("the watch / listen rules are unchanged; validateRelayed takes both; relay answers for maps only where asked", () => {
  assert.deepEqual([...SYNC_APPS], ["video", "music"]);
  assert.deepEqual([...SYNC_TYPES], ["hello", "join", "state", "leave"]);
  assert.equal(validateSync({ ...good }), null);
  assert.throws(() => startSync({ app: "maps" }));
  const st = { v: 1, type: "state", sid: SID, app: "video", from: "peer_ABC123", seq: 7, at: NOW, host: true, t: 1, playing: true, rate: 1 };
  assert.deepEqual(validateRelayed(st, { now: NOW }), validateSync(st, { now: NOW }));
  assert.deepEqual(validateRelayed(good, { now: NOW }), validateLoc(good, { now: NOW }));
  assert.equal(validateRelayed({ ...st, app: "maps" }), null, "a state is never a maps message");
  for (const b of hostile()) assert.equal(validateRelayed(b, { now: NOW }), null);
  const relay = { v: 1, type: "relay", sid: SID, app: "maps", status: "ready" };
  assert.equal(validateRelay(relay), null, "the default answer set is unchanged");
  assert.deepEqual(validateRelay(relay, { apps: ["video", "music", "maps"] }), relay);
});

/* ------------------------------------------- 2. what may leave the device */

test("roundLoc: about 1 m, never finer than 5 m accuracy, nothing off the Earth or too vague", () => {
  assert.deepEqual(roundLoc({ lat: 51.5007294, lon: -0.1246251, accuracy: 3.2 }), { lat: 51.50073, lon: -0.12463, acc: 5 });
  assert.deepEqual(roundLoc({ lat: 1, lon: 2, acc: 40.01 }), { lat: 1, lon: 2, acc: 41 });
  for (const bad of [null, {}, { lat: 1, lon: 2 }, { lat: "1", lon: 2, acc: 5 }, { lat: 91, lon: 0, acc: 5 }, { lat: 0, lon: 181, acc: 5 }, { lat: NaN, lon: 0, acc: 5 },
    { lat: 0, lon: 0, acc: 5001 }, { lat: 0, lon: 0, acc: -1 }, { lat: 0, lon: 0, accuracy: null }]) assert.equal(roundLoc(bad), null, JSON.stringify(bad));
});

test("locGate: first fix; then ≥ 5 s apart and > 10 m moved, or a 1 min refresh standing still", () => {
  const a = { lat: 51.5, lon: -0.12, accuracy: 8 };
  const north = (m) => ({ ...a, lat: a.lat + m / 111195 });
  assert.equal(locGate(null, a, NOW), true);
  const last = { ...roundLoc(a), at: NOW };
  assert.equal(locGate(last, north(50), NOW + 4999), false, "too soon, however far");
  assert.equal(locGate(last, north(9), NOW + 6000), false, "moved too little");
  assert.equal(locGate(last, north(12), NOW + 6000), true);
  assert.equal(locGate(last, a, NOW + 59e3), false);
  assert.equal(locGate(last, a, NOW + 60e3), true, "refresh once a minute");
  assert.equal(locGate(last, { lat: 99, lon: 0, accuracy: 5 }, NOW + 1e6), false, "invalid fix never");
  assert.ok(Math.abs(locDistance({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) - 111195) < 5);
});

/* -------------------------------------------- 3. two devices, a fake relay */

function virtualClock(start) {
  let now = start, id = 0;
  const timers = new Map();
  const add = (f, ms, every) => { const k = ++id; timers.set(k, { f, at: now + Math.max(0, ms | 0), every }); return k; };
  return {
    now: () => now,
    setTimeout: (f, ms) => add(f, ms, 0), clearTimeout: (k) => timers.delete(k),
    setInterval: (f, ms) => add(f, ms, Math.max(1, ms | 0)), clearInterval: (k) => timers.delete(k),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [k, t] of timers) if (t.at <= end && (!next || t.at < next[1].at || (t.at === next[1].at && k < next[0]))) next = [k, t];
        if (!next) break;
        const [k, t] = next;
        now = t.at;
        if (t.every) t.at += t.every; else timers.delete(k);
        t.f();
      }
      now = end;
    },
  };
}
function channelGroup(clock) {
  const chans = new Set();
  class BC {
    constructor(name) { this.name = name; this.onmessage = null; chans.add(this); }
    postMessage(d) {
      const data = structuredClone(d);
      for (const c of chans) if (c !== this && c.name === this.name) clock.setTimeout(() => { if (chans.has(c) && c.onmessage) c.onmessage({ data: structuredClone(data) }); }, 0);
    }
    close() { chans.delete(this); }
  }
  return (name) => new BC(name);
}
// A stand-in FreeMessenger tab on one device, following INTEGRATION.md for
// live location: validateRelayed on everything, relays only bound sessions,
// answers hello / join with a relay status, and (receiving side) accepts
// host: true only from the member who sent the card.
function fakeMessenger(clock, channel, { name, delay, log }) {
  const bc = channel("fc-sync");
  const bound = new Map(); // sid -> { role, hostMember }
  const relay = {
    name, peers: [], dropped: 0,
    bind(sid, role = "host", hostMember = "") { bound.set(sid, { role, hostMember }); },
    fromChat(sender, p) {
      const b = bound.get(p.sid);
      const v = validateRelayed(p.m, { now: clock.now() });
      if (!b || !v || v.sid !== p.sid || v.app !== p.app) { relay.dropped++; return; }
      if (v.host && (b.role !== "guest" || sender !== b.hostMember)) { relay.dropped++; return; }
      bc.postMessage(v);
    },
    send(m) { // as a chat member: straight into the others' relays
      const out = { kind: "fc-sync", app: m.app, sid: m.sid, m };
      if (log) log.push({ from: name, ...structuredClone(out) });
      for (const p of relay.peers) clock.setTimeout(() => p.fromChat(name, structuredClone(out)), delay());
    },
  };
  bc.onmessage = (e) => {
    const v = validateRelayed(e.data, { now: clock.now() });
    if (!v) return;
    const b = bound.get(v.sid);
    if (v.type === "hello" || v.type === "join") bc.postMessage({ v: 1, type: "relay", sid: v.sid, app: v.app, status: b ? "ready" : "waiting" });
    if (!b || (b.role === "guest" && v.host)) return;
    relay.send(v);
  };
  return relay;
}

function world({ seed = 3, jitter = 500 } = {}) {
  const clock = virtualClock(NOW);
  const r = rng(seed);
  const delay = () => Math.floor(r() * jitter);
  const A = channelGroup(clock), B = channelGroup(clock), C = channelGroup(clock);
  const log = [];
  const ma = fakeMessenger(clock, A, { name: "ann", delay, log }), mb = fakeMessenger(clock, B, { name: "bob", delay, log }), mc = fakeMessenger(clock, C, { name: "eve", delay, log });
  ma.peers = [mb, mc]; mb.peers = [ma, mc]; mc.peers = [ma, mb];
  return { clock, A, B, C, ma, mb, mc, log };
}

test("sessions: bad durations / end times refused; positions only from the sharer, ≤ 1 per 5 s, newest kept", () => {
  const clock = virtualClock(NOW);
  const A = channelGroup(clock);
  for (const d of [undefined, 0, 59e3, LOC_LIMITS.maxMs + 1, NaN, Infinity, "3600000"]) assert.throws(() => startLocShare({ durationMs: d }, { channel: A, clock }), String(d));
  for (const u of [undefined, NOW, NOW - 1, NOW + 0.5, NOW + LOC_LIMITS.maxMs + SYNC_LIMITS.skewMs + 1, "x"]) assert.equal(joinLocShare(SID, { until: u }, { channel: A, clock }), null, String(u));
  assert.equal(joinLocShare("nope", { until: NOW + H1 }, { channel: A, clock }), null);
  const tap = A("fc-sync");
  const got = [];
  tap.onmessage = (e) => got.push(e.data);
  const s = startLocShare({ durationMs: H1 }, { channel: A, clock });
  assert.equal(s.until, NOW + H1);
  assert.equal(s.send({ lat: 95, lon: 0, accuracy: 5 }), false);
  assert.equal(s.send({ lat: 0, lon: 0, accuracy: 9999 }), false);
  for (let i = 0; i < 20; i++) { assert.equal(s.send({ lat: 10 + i / 1000, lon: 20, accuracy: 4 }), true); clock.advance(100); }
  clock.advance(10000);
  const locs = got.filter((m) => m.type === "loc");
  assert.equal(locs.length, 2, "the first, then the newest after 5 s");
  assert.equal(locs[1].lat, 10.019);
  assert.ok(locs[1].at - locs[0].at >= LOC_LIMITS.minIntervalMs);
  for (const m of got) assert.ok(validateLoc(m, { now: clock.now() }), "every message validates");
  for (const m of got.filter((x) => x.type === "hello")) assert.deepEqual(Object.keys(m).sort(), ["app", "at", "from", "host", "seq", "sid", "type", "until", "v"]);
  const g = joinLocShare(SID, { until: NOW + H1 }, { channel: A, clock });
  assert.equal(g.send({ lat: 1, lon: 1, accuracy: 5 }), false, "a viewer never sends a position");
  g.end(); s.end();
});

test("two devices: the viewer follows the sharer; nothing from the viewer carries a position; Stop ends both", () => {
  const { clock, A, B, C, ma, mb, mc, log } = world({ seed: 11, jitter: 500 });
  const host = startLocShare({ durationMs: H1 }, { channel: A, clock });
  ma.bind(host.id, "host");
  // Bob joins from the card; Eve is in the chat too but never joined (her relay doesn't bind).
  const guest = joinLocShare(host.id, { until: host.until }, { channel: B, clock });
  mb.bind(host.id, "guest", "ann");
  const seen = [];
  guest.on((m) => { if (m.type === "loc") seen.push({ lat: m.lat, lon: m.lon, at: clock.now() }); });
  clock.advance(6000);
  assert.equal(host.status, "live");
  assert.equal(guest.status, "live");
  assert.equal(host.peerCount, 1);
  // Ann walks north 2 m/s for 2 minutes, a fix every second, through the gate.
  let last = null, sent = 0;
  for (let t = 0; t < 120; t++) {
    const fix = { lat: 51.5 + (t * 2) / 111195, lon: -0.12, accuracy: 6 };
    if (locGate(last, fix, clock.now())) { host.send(fix); last = { ...roundLoc(fix), at: clock.now() }; sent++; }
    clock.advance(1000);
  }
  clock.advance(1000);
  assert.ok(sent >= 20 && sent <= 25, `about one every 5–6 s (${sent})`);
  assert.ok(seen.length >= sent - 1, `the viewer got them (${seen.length}/${sent})`);
  const lastSeen = seen[seen.length - 1];
  assert.ok(Math.abs(lastSeen.lat - last.lat) < 1e-9, "the viewer ends where the sharer is");
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].lat >= seen[i - 1].lat, "in order (seq guard)");
  // Nothing Bob's device sent to the chat has a position in it; Eve's got nothing to her app.
  for (const e of log.filter((x) => x.from === "bob")) { assert.ok(["hello", "join", "leave"].includes(e.m.type)); assert.ok(!("lat" in e.m)); }
  assert.ok(mc.dropped > 0, "an unbound member's relay drops it all");
  // Ann taps Stop.
  host.end();
  clock.advance(1500);
  assert.equal(guest.status, "ended", "the sharer's leave ends the viewer");
  void C;
});

test("the time runs out on both sides, even if the sharer's tab says nothing more", () => {
  const { clock, A, B, ma, mb } = world({ seed: 5, jitter: 300 });
  const host = startLocShare({ durationMs: 15 * 60e3 }, { channel: A, clock });
  ma.bind(host.id, "host");
  // The card claims longer than the session: the sharer's hello shortens it.
  const guest = joinLocShare(host.id, { until: host.until + 30 * 60e3 }, { channel: B, clock });
  mb.bind(host.id, "guest", "ann");
  host.send({ lat: 48.85837, lon: 2.29448, accuracy: 15 });
  clock.advance(8000);
  assert.equal(guest.until, host.until, "until only ever shrinks to the sharer's");
  const statuses = [];
  guest.onStatus((s) => statuses.push(s), { now: false });
  clock.advance(15 * 60e3);
  assert.equal(host.ended, true);
  assert.equal(guest.ended, true);
  assert.ok(statuses.includes("ended"));
  // A guest on its own (the sharer's messages lost) still stops at its until.
  const lone = joinLocShare(SID, { until: clock.now() + 60e3 }, { channel: B, clock });
  clock.advance(61e3);
  assert.equal(lone.ended, true);
});

test("a crafted position from another chat member, or with host: false, never reaches the viewer", () => {
  const { clock, A, B, ma, mb, mc } = world({ seed: 9, jitter: 100 });
  const host = startLocShare({ durationMs: H1 }, { channel: A, clock });
  ma.bind(host.id, "host");
  const guest = joinLocShare(host.id, { until: host.until }, { channel: B, clock });
  mb.bind(host.id, "guest", "ann");
  const seen = [];
  guest.on((m) => { if (m.type === "loc") seen.push(m); });
  host.send({ lat: 40.68925, lon: -74.0445, accuracy: 10 });
  clock.advance(3000);
  assert.equal(seen.length, 1);
  const before = mb.dropped;
  // Eve's device sends a fake position for Ann's session to the chat.
  mc.send({ v: 1, type: "loc", sid: host.id, app: "maps", from: "eve_00000001", seq: 99, at: clock.now(), host: true, lat: 0, lon: 0, acc: 5, until: host.until });
  mc.send({ v: 1, type: "loc", sid: host.id, app: "maps", from: "eve_00000001", seq: 100, at: clock.now(), host: false, lat: 0, lon: 0, acc: 5, until: host.until });
  clock.advance(1000);
  assert.equal(seen.length, 1, "nothing new on the map");
  assert.ok(mb.dropped >= before + 2);
  // Even past the relay, a second "host" is ignored by the session itself.
  const bc = B("fc-sync");
  bc.postMessage({ v: 1, type: "loc", sid: host.id, app: "maps", from: "eve_00000001", seq: 101, at: clock.now(), host: true, lat: 1, lon: 1, acc: 5, until: host.until });
  clock.advance(10);
  assert.equal(seen.length, 1);
  host.end(); guest.end();
});
