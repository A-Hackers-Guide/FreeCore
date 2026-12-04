// Live sync over FreeMessenger (core/messenger.js: validateSync, seqGuard,
// syncDrift, startSync / joinSync, syncMedia).
//   1. Schema: hostile and fuzzed messages never get through validateSync
//      unless they are exactly the schema, and what comes out is fresh.
//   2. Drift: the pure decision (nudge the speed for small drift, seek for
//      large drift, play / pause) on fixed cases and random ones.
//   3. Two tabs: a host and a guest, each in its own BroadcastChannel group
//      (two devices), joined by a fake messenger relay with up to 500 ms of
//      random delay (so messages also arrive out of order), on a virtual
//      clock. A scripted session with seeks, pauses, speed changes and guest
//      requests must keep the two players within 0.5 s.
//   node --test tools/test-sync.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

const M = await import("../core/messenger.js");
const { validateSync, validateRelay, seqGuard, syncDrift, expectedSyncPos, startSync, joinSync, syncMedia, syncIdFrom, SYNC_LIMITS, SYNC_TUNING } = M;

const NOW = 1_765_000_000_000;
const SID = "AbCdEfGhIjKlMnOpQrStUv";
const good = { v: 1, type: "state", sid: SID, app: "video", from: "peer_ABC123", seq: 7, at: NOW, host: true, t: 12.5, playing: true, rate: 1 };

// Small seeded PRNG so failures can be replayed.
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------ 1. schema */

test("a valid state, hello, join and leave pass and come back fresh", () => {
  const m = validateSync(good, { now: NOW });
  assert.deepEqual(m, good);
  assert.notEqual(m, good);
  assert.deepEqual(validateSync(JSON.stringify(good), { now: NOW }), good);
  const hello = { v: 1, type: "hello", sid: SID, app: "music", from: "abcdefgh", seq: 0, at: NOW, item: "album/foo_bar", route: "#/album/foo_bar?sync=" + SID };
  assert.deepEqual(validateSync(hello), { ...hello, host: false });
  for (const type of ["join", "leave"]) assert.ok(validateSync({ v: 1, type, sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW }));
  assert.equal(validateSync({ ...good, track: 3 }).track, 3);
});

test("schema: every hostile variant is refused", () => {
  const bad = [
    null, undefined, 0, "", "null", "[]", [], "{", true,
    { ...good, v: 2 }, { ...good, v: "1" },
    { ...good, type: "relay" }, { ...good, type: "STATE" }, { ...good, type: "ping" },
    { ...good, sid: "short" }, { ...good, sid: SID + "x".repeat(20) }, { ...good, sid: "AbCdEfGh/jKlMnOpQrStUv" }, { ...good, sid: 12345678901234567 },
    { ...good, app: "messenger" }, { ...good, app: "maps" }, { ...good, app: ["video"] },
    { ...good, from: "a" }, { ...good, from: "has space1" }, { ...good, from: null },
    { ...good, seq: -1 }, { ...good, seq: 1.5 }, { ...good, seq: "7" }, { ...good, seq: 2 ** 53 }, { ...good, seq: NaN },
    { ...good, at: NaN }, { ...good, at: Infinity }, { ...good, at: "1765000000000" }, { ...good, at: 5 }, { ...good, at: 1e15 },
    { ...good, host: "true" }, { ...good, host: 1 },
    { ...good, t: -0.1 }, { ...good, t: 1e8 }, { ...good, t: NaN }, { ...good, t: "1" }, { ...good, t: null },
    { ...good, playing: "yes" }, { ...good, playing: 1 }, { ...good, playing: undefined },
    { ...good, rate: 0.2 }, { ...good, rate: 4.01 }, { ...good, rate: 0 }, { ...good, rate: -1 }, { ...good, rate: Infinity }, { ...good, rate: "1" },
    { ...good, track: -1 }, { ...good, track: 1.5 }, { ...good, track: 10000 }, { ...good, track: "2" },
    { ...good, extra: 1 }, { ...good, constructor: 1 }, { ...good, toString: "x" }, { ...good, prototype: {} },
    JSON.parse('{"__proto__":{"polluted":1},"v":1,"type":"state","sid":"' + SID + '","app":"video","from":"peer_ABC123","seq":7,"at":' + NOW + ',"t":1,"playing":true,"rate":1}'),
    '{"__proto__":{"polluted":1},"v":1,"type":"leave","sid":"' + SID + '","app":"video","from":"peer_ABC123","seq":7,"at":' + NOW + "}",
    { v: 1, type: "join", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW, t: 1 }, // state fields on a join
    { v: 1, type: "hello", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW, route: "javascript:alert(1)" },
    { v: 1, type: "hello", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW, route: "#//evil.example/" },
    { v: 1, type: "hello", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW, item: "<script>" },
    { v: 1, type: "hello", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW, item: "x".repeat(201) },
    { ...good, pad: "x".repeat(2000) }, JSON.stringify({ ...good }) + " ".repeat(SYNC_LIMITS.raw),
  ];
  for (const b of bad) assert.equal(validateSync(b, { now: NOW }), null, JSON.stringify(b)?.slice(0, 160));
  assert.equal({}.polluted, undefined);
  // Too old / too far in the future for our clock.
  assert.equal(validateSync({ ...good, at: NOW - SYNC_LIMITS.skewMs - 1 }, { now: NOW }), null);
  assert.equal(validateSync({ ...good, at: NOW + SYNC_LIMITS.skewMs + 1 }, { now: NOW }), null);
  // Cycles, getters that throw, BigInt: refused, never thrown.
  const cyc = { ...good }; cyc.self = cyc;
  assert.equal(validateSync(cyc), null);
  assert.equal(validateSync({ ...good, t: 10n }), null);
  assert.equal(validateSync({ get v() { throw new Error("boom"); } }), null);
});

test("schema fuzz: 20,000 random mutations of valid messages", () => {
  const r = rng(1234);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const junk = () => pick([undefined, null, NaN, -Infinity, Infinity, -1, 0, 0.1, 0.25, 4, 4.0001, 1e7, 1e7 + 1, 2 ** 53, -0, "", "x", "1", " 1", true, false, [], [1], {}, { a: 1 },
    "\u0000", "‮", "__proto__", "constructor", "x".repeat(300), SID, "abcdefgh", NOW, NOW + 1e9]);
  const keys = ["v", "type", "sid", "app", "from", "seq", "at", "host", "t", "playing", "rate", "track", "item", "route", "__proto__", "constructor", "x", "toString", "valueOf", "hasOwnProperty"];
  const bases = [good, { ...good, track: 2 }, { v: 1, type: "hello", sid: SID, app: "music", from: "abcdefgh", seq: 1, at: NOW, host: true, item: "album/x", route: "#/album/x" },
    { v: 1, type: "join", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW }, { v: 1, type: "leave", sid: SID, app: "music", from: "abcdefgh", seq: 9, at: NOW }];
  let passed = 0;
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
    assert.doesNotThrow(() => { m = validateSync(input, { now: NOW }); });
    if (!m) continue;
    passed++;
    // Whatever passes is exactly the schema.
    const allowed = { state: ["t", "playing", "rate", "track"], hello: ["item", "route"], join: [], leave: [] }[m.type];
    for (const k of Object.keys(m)) assert.ok(["v", "type", "sid", "app", "from", "seq", "at", "host", ...allowed].includes(k), k);
    assert.equal(Object.getPrototypeOf(m), Object.prototype);
    assert.equal(m.v, 1);
    assert.match(m.sid, /^[A-Za-z0-9_-]{16,32}$/);
    assert.ok(["video", "music"].includes(m.app));
    assert.ok(Number.isSafeInteger(m.seq) && m.seq >= 0);
    assert.ok(Number.isFinite(m.at) && Math.abs(m.at - NOW) <= SYNC_LIMITS.skewMs);
    assert.equal(typeof m.host, "boolean");
    if (m.type === "state") {
      assert.ok(Number.isFinite(m.t) && m.t >= 0 && m.t <= 1e7);
      assert.equal(typeof m.playing, "boolean");
      assert.ok(m.rate >= 0.25 && m.rate <= 4);
      if ("track" in m) assert.ok(Number.isInteger(m.track) && m.track >= 0 && m.track <= 9999);
    }
    assert.ok(JSON.stringify(m).length <= SYNC_LIMITS.raw);
  }
  assert.ok(passed > 200, `some mutations stay valid (${passed})`);
  assert.equal({}.polluted, undefined);
});

test("relay status messages are local-only and strict", () => {
  assert.deepEqual(validateRelay({ v: 1, type: "relay", sid: SID, app: "video", status: "ready" }), { v: 1, type: "relay", sid: SID, app: "video", status: "ready" });
  for (const b of [{ v: 1, type: "relay", sid: SID, app: "video", status: "open" }, { v: 1, type: "relay", sid: SID, app: "video", status: "ready", x: 1 },
    { v: 1, type: "state", sid: SID, app: "video", status: "ready" }, { v: 1, type: "relay", sid: "x", app: "video", status: "ready" }]) assert.equal(validateRelay(b), null);
  // A relay message is never a sync message (the messenger never forwards it).
  assert.equal(validateSync({ v: 1, type: "relay", sid: SID, app: "video", from: "abcdefgh", seq: 1, at: NOW }), null);
});

test("seq is monotonic per sender; the number of senders is capped", () => {
  const g = seqGuard(3);
  const m = (from, seq) => ({ from, seq });
  assert.equal(g(m("aaaaaaaa", 5)), true);
  assert.equal(g(m("aaaaaaaa", 5)), false, "replay");
  assert.equal(g(m("aaaaaaaa", 4)), false, "older");
  assert.equal(g(m("aaaaaaaa", 6)), true);
  assert.equal(g(m("bbbbbbbb", 1)), true, "other sender, own counter");
  assert.equal(g(m("cccccccc", 0)), true);
  assert.equal(g(m("dddddddd", 0)), false, "a 4th sender is refused");
  assert.equal(g(m("aaaaaaaa", 7)), true);
  assert.equal(g(null), false);
  assert.equal(g(m("aaaaaaaa", NaN)), false);
});

test("syncIdFrom reads only a well-formed ?sync=", () => {
  assert.equal(syncIdFrom("#/watch/archive/x?t=3&sync=" + SID), SID);
  assert.equal(syncIdFrom("sync=" + SID), SID);
  assert.equal(syncIdFrom("#/watch/archive/x?sync=bad"), "");
  assert.equal(syncIdFrom("#/watch/archive/x?sync=" + SID + "%3Cx"), "");
  assert.equal(syncIdFrom(null), "");
});

/* ------------------------------------------------------------- 2. drift */

test("drift: small -> speed nudge, large -> seek, play/pause follows the host", () => {
  const host = { t: 100, at: NOW, playing: true, rate: 1 };
  // In step: exactly the host's speed.
  assert.deepEqual(syncDrift({ t: 100, playing: true, rate: 1 }, host, NOW), { want: 100, drift: 0, play: null, seek: null, rate: null });
  // 0.3 s ahead: a bit slower; 0.3 s behind: a bit faster. No seek.
  const ahead = syncDrift({ t: 100.3, playing: true, rate: 1 }, host, NOW);
  assert.equal(ahead.seek, null); assert.ok(ahead.rate < 1 && ahead.rate >= 0.9, String(ahead.rate));
  const behind = syncDrift({ t: 99.7, playing: true, rate: 1 }, host, NOW);
  assert.equal(behind.seek, null); assert.ok(behind.rate > 1 && behind.rate <= 1.1, String(behind.rate));
  // The nudge is capped at ±10 %.
  assert.equal(syncDrift({ t: 100.95, playing: true, rate: 1 }, host, NOW).rate, 0.9);
  assert.equal(syncDrift({ t: 99.05, playing: true, rate: 2 }, host, NOW).rate, 1.1);
  // Already nudged by the right amount: nothing to change.
  const n = syncDrift({ t: 100.3, playing: true, rate: ahead.rate }, host, NOW);
  assert.equal(n.rate, null);
  // Large drift: seek to where the host is now (its clock moved on 2 s at 1.5x).
  const far = syncDrift({ t: 50, playing: true, rate: 1 }, { ...host, rate: 1.5 }, NOW + 2000);
  assert.equal(far.seek, 103); assert.equal(far.rate, 1.5);
  // Host paused: pause here, and line up when more than the tolerance apart.
  const p = syncDrift({ t: 100.5, playing: true, rate: 1 }, { ...host, playing: false }, NOW + 5000);
  assert.equal(p.play, false); assert.equal(p.seek, 100);
  assert.equal(syncDrift({ t: 100.1, playing: false, rate: 1 }, { ...host, playing: false }, NOW).seek, null);
  // Host playing, we're paused.
  assert.equal(syncDrift({ t: 100, playing: false, rate: 1 }, host, NOW).play, true);
  // Live station: only play / pause.
  assert.deepEqual(syncDrift({ t: 5, playing: true, rate: 1 }, { t: 0, at: NOW, playing: false, rate: 1 }, NOW, { live: true }), { want: 0, drift: 0, play: false, seek: null, rate: null });
  // Never past the end.
  assert.equal(syncDrift({ t: 10, playing: true, rate: 1 }, host, NOW, { duration: 60 }).seek, 59.75);
  // Hostile numbers don't leak through.
  const h = syncDrift({ t: NaN, playing: true, rate: -3 }, { t: 1, at: NOW, playing: true, rate: 99 }, NOW);
  assert.ok(h.rate == null || (h.rate >= 0.25 && h.rate <= 4));
  assert.ok(Number.isFinite(h.want));
});

test("drift: random cases always converge and stay in range", () => {
  const r = rng(99);
  for (let i = 0; i < 5000; i++) {
    const rate = [0.5, 0.75, 1, 1.25, 1.5, 2][Math.floor(r() * 6)];
    const remote = { t: r() * 1000, at: NOW, playing: r() < 0.7, rate };
    const want = expectedSyncPos(remote, NOW);
    const local = { t: Math.max(0, want + (r() - 0.5) * 6), playing: r() < 0.5, rate: rate * (0.85 + r() * 0.3) };
    const d = syncDrift(local, remote, NOW);
    const off = local.t - want;
    if (d.rate != null) assert.ok(d.rate >= 0.25 && d.rate <= 4);
    if (remote.playing && Math.abs(off) > SYNC_TUNING.seekAbove) assert.equal(d.seek, want);
    if (remote.playing && Math.abs(off) <= SYNC_TUNING.seekAbove) {
      assert.equal(d.seek, null);
      const eff = d.rate ?? local.rate;
      // The speed always moves us towards the host (or matches it inside the deadband).
      if (Math.abs(off) > SYNC_TUNING.deadband) assert.ok(off > 0 ? eff < rate : eff > rate, JSON.stringify({ off, eff, rate }));
      else assert.ok(Math.abs(eff - rate) < 0.001);
    }
    if (!remote.playing && Math.abs(off) > SYNC_TUNING.pausedTolerance) assert.equal(d.seek, want);
    assert.equal(d.play, local.playing !== remote.playing ? remote.playing : null);
  }
});

/* -------------------------------------------- 3. two tabs, fake relay */

// A virtual clock: timers run in order when time is advanced.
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
// BroadcastChannel groups: one per device (same-origin tabs on that device).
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
// A stand-in for the FreeMessenger tab on one device: listens on "fc-sync",
// relays valid messages of bound sessions to the chat (the other device's
// relay) with random delay, and answers every hello with a relay status.
function fakeMessenger(clock, channel, { delay, log }) {
  const bc = channel("fc-sync");
  const bound = new Set();
  const lastFromApp = new Map();
  const relay = {
    peer: null, sent: 0, dropped: 0,
    bind(sid) { bound.add(sid); },
    fromChat(m) { // an ephemeral { kind: "fc-sync", app, sid, m } from the chat
      const v = validateSync(m.m, { now: clock.now() });
      if (!v || !bound.has(m.sid) || v.sid !== m.sid || v.app !== m.app) { relay.dropped++; return; }
      bc.postMessage(v);
    },
  };
  bc.onmessage = (e) => {
    const v = validateSync(e.data, { now: clock.now() });
    if (!v) return;
    if (v.type === "hello" || v.type === "join") bc.postMessage({ v: 1, type: "relay", sid: v.sid, app: v.app, status: bound.has(v.sid) ? "ready" : "waiting" });
    if (!bound.has(v.sid)) return;
    lastFromApp.set(v.sid, clock.now());
    relay.sent++;
    const out = { kind: "fc-sync", app: v.app, sid: v.sid, m: v };
    if (log) log.push(out);
    clock.setTimeout(() => relay.peer && relay.peer.fromChat(structuredClone(out)), delay());
  };
  return relay;
}
// A media element: plays at its own (slightly wrong) clock speed, takes a
// moment to start after a seek, and reports where it is.
function fakeMedia(clock, { clockError = 0, seekLatency = 0.12, duration = 600 } = {}) {
  let base = 0, anchor = clock.now(), playing = false, rate = 1, stallUntil = 0;
  const events = new Set();
  const pos = () => {
    if (!playing) return base;
    const from = Math.max(anchor, stallUntil);
    return Math.min(duration, base + Math.max(0, clock.now() - from) / 1000 * rate * (1 + clockError));
  };
  const rebase = () => { base = pos(); anchor = Math.max(clock.now(), stallUntil); };
  const fire = (k) => clock.setTimeout(() => { for (const f of events) f(k); }, 0);
  const m = {
    get: () => ({ t: pos(), playing, rate }),
    play() { if (playing) return; rebase(); playing = true; anchor = clock.now(); fire("play"); },
    pause() { if (!playing) return; base = pos(); playing = false; fire("pause"); },
    seek(t) { base = Math.max(0, Math.min(duration, t)); anchor = clock.now(); stallUntil = clock.now() + seekLatency * 1000; fire("seek"); },
    setRate(r) { rebase(); rate = r; fire("rate"); },
    duration: () => duration,
    onEvent(cb) { events.add(cb); return () => events.delete(cb); },
  };
  return m;
}

function world({ seed = 7, jitter = 500 } = {}) {
  const clock = virtualClock(NOW);
  const r = rng(seed);
  const delay = () => Math.floor(r() * jitter);
  const A = channelGroup(clock), B = channelGroup(clock);
  const log = [];
  const ma = fakeMessenger(clock, A, { delay, log }), mb = fakeMessenger(clock, B, { delay, log });
  ma.peer = mb; mb.peer = ma;
  return { clock, A, B, ma, mb, log };
}

test("two tabs through a jittery relay stay within 0.5 s (seeks, pauses, speed, guest requests)", () => {
  const { clock, A, B, ma, mb, log } = world({ seed: 7, jitter: 500 });
  const hostMedia = fakeMedia(clock, { clockError: +0.002 });
  const guestMedia = fakeMedia(clock, { clockError: -0.004 });

  // Host starts a session and sends the card; its messenger binds the sid to the chat.
  const host = startSync({ app: "video", item: "archive/fc_test", route: "#/watch/archive/fc_test" }, { channel: A, clock });
  ma.bind(host.id);
  const hb = syncMedia(host, hostMedia, { clock });
  clock.advance(2000);
  assert.equal(host.status, "live");
  hostMedia.seek(30); hostMedia.play();

  // The friend sees the card, taps Join (their messenger binds the sid), FreeVideo joins.
  clock.advance(4000);
  const sid = syncIdFrom("#/watch/archive/fc_test?sync=" + host.id);
  mb.bind(sid);
  const guest = joinSync(sid, { app: "video", item: "archive/fc_test" }, { channel: B, clock });
  const gb = syncMedia(guest, guestMedia, { clock });

  const actions = [];
  const at = (sec, what, f) => actions.push({ at: NOW + sec * 1000, what, f });
  at(12, "host pause", () => hostMedia.pause());
  at(15, "host play", () => hostMedia.play());
  at(20, "host seek 120", () => hostMedia.seek(120));
  at(27, "host 1.5x", () => hostMedia.setRate(1.5));
  at(35, "guest pause (request)", () => guestMedia.pause());
  at(40, "guest play (request)", () => guestMedia.play());
  at(46, "guest seek 300 (request)", () => guestMedia.seek(300));
  at(52, "host 0.75x", () => hostMedia.setRate(0.75));
  at(58, "host seek 10", () => hostMedia.seek(10));
  at(63, "host 2x", () => hostMedia.setRate(2));
  at(70, "host pause", () => hostMedia.pause());
  at(74, "guest play (request)", () => guestMedia.play());
  at(80, "host 1x", () => hostMedia.setRate(1));
  const END = NOW + 90000;

  const SETTLE = 3000; // after a discrete action the relay delay (≤ 0.5 s each way) plus one correction
  let maxSteady = 0, maxAny = 0, samples = 0, playMismatch = 0, checks = 0;
  let lastAction = NOW;
  while (clock.now() < END) {
    while (actions.length && actions[0].at <= clock.now()) { const a = actions.shift(); a.f(); lastAction = clock.now(); }
    clock.advance(100);
    const h = hostMedia.get(), g = guestMedia.get();
    const d = Math.abs(h.t - g.t);
    if (clock.now() > NOW + 10000) maxAny = Math.max(maxAny, d);
    const sec = (clock.now() - NOW) / 1000;
    // The guest's requests were carried out by the host (the authority).
    if (sec === 38) { assert.equal(h.playing, false, "guest's pause request paused the host"); checks++; }
    if (sec === 43) { assert.equal(h.playing, true, "guest's play request"); checks++; }
    if (sec === 50) { assert.ok(h.t > 300 && h.t < 306, `guest's seek request moved the host to ${h.t}`); checks++; }
    if (sec === 77) { assert.equal(h.playing, true, "guest's play request after a host pause"); checks++; }
    if (sec === 31) { assert.equal(g.rate !== 1 && Math.abs(g.rate - 1.5) <= 0.15, true, `guest follows 1.5x (${g.rate})`); checks++; }
    if (clock.now() - lastAction >= SETTLE && clock.now() > NOW + 10000) {
      samples++;
      maxSteady = Math.max(maxSteady, d);
      if (h.playing !== g.playing) playMismatch++;
      assert.ok(d <= 0.5, `out of sync by ${d.toFixed(3)} s at ${(clock.now() - NOW) / 1000} s (host ${h.t.toFixed(2)} ${h.playing ? "playing" : "paused"} ${h.rate}x, guest ${g.t.toFixed(2)} ${g.playing ? "playing" : "paused"} ${g.rate}x)`);
    }
  }
  assert.ok(samples > 300, "enough steady-state samples");
  assert.equal(checks, 5, "every checkpoint ran");
  assert.equal(playMismatch, 0);
  // Guest requests went through the host: the host ended where the guest asked.
  assert.equal(guest.status, "live");
  assert.ok(log.some((x) => !x.m.host && x.m.type === "state"), "guest sent requests");
  // Relay traffic stayed small (well under the 30/s the messenger allows).
  const perSec = log.length / 90;
  assert.ok(perSec < 5, `messages per second through the chat: ${perSec.toFixed(2)}`);
  console.log(`  steady-state max drift ${maxSteady.toFixed(3)} s over ${samples} samples; worst transient ${maxAny.toFixed(2)} s; ${log.length} relayed messages; jitter ≤ 500 ms`);

  // The host leaving ends the guest's session.
  host.end();
  clock.advance(2000);
  assert.equal(guest.status, "ended");
  hb.stop(); gb.stop();
});

test("several jitter seeds, a second guest, and a crafted 'host' from a third member", () => {
  for (const seed of [1, 2, 3]) {
    const { clock, A, B, ma, mb } = world({ seed, jitter: 500 });
    const C = channelGroup(clock);
    const mc = fakeMessenger(clock, C, { delay: () => 250 });
    // A three-way chat: each relay fans out to both others.
    const fan = (self, others) => { const orig = self.peer; self.peer = { fromChat: (m) => others.forEach((o) => o.fromChat(structuredClone(m))) }; return orig; };
    fan(ma, [mb, mc]); fan(mb, [ma, mc]); fan(mc, [ma, mb]);
    const hm = fakeMedia(clock, { clockError: 0.003 }), g1 = fakeMedia(clock, { clockError: -0.003 }), g2 = fakeMedia(clock, { clockError: 0.001 });
    const host = startSync({ app: "music", item: "album/x" }, { channel: A, clock });
    [ma, mb, mc].forEach((m) => m.bind(host.id));
    syncMedia(host, hm, { clock });
    hm.play();
    const s1 = joinSync(host.id, { app: "music", item: "album/x" }, { channel: B, clock });
    const s2 = joinSync(host.id, { app: "music", item: "album/x" }, { channel: C, clock });
    syncMedia(s1, g1, { clock }); syncMedia(s2, g2, { clock });
    clock.advance(8000);
    // A third member's tab claims to be the host: guests already follow the real one.
    mc.fromChat({ kind: "fc-sync", app: "music", sid: host.id, m: { v: 1, type: "state", sid: host.id, app: "music", from: "intruder1", seq: 1, at: clock.now(), host: true, t: 999, playing: false, rate: 4 } });
    hm.seek(200);
    clock.advance(6000);
    for (const g of [g1, g2]) assert.ok(Math.abs(g.get().t - hm.get().t) <= 0.5, `seed ${seed}: ${g.get().t} vs ${hm.get().t}`);
    assert.ok(host.peerCount >= 2);
    assert.equal(g1.get().playing, true);
  }
});

test("no messenger tab -> 'no-messenger'; an unbound chat -> 'waiting'; relay 'ended' ends it", () => {
  const clock = virtualClock(NOW);
  const A = channelGroup(clock);
  const s = startSync({ app: "video" }, { channel: A, clock });
  const seen = [];
  s.onStatus((x) => seen.push(x));
  clock.advance(2500);
  assert.equal(s.status, "no-messenger");
  const m = fakeMessenger(clock, A, { delay: () => 0 });
  clock.advance(5200); // next hello gets an answer
  assert.equal(s.status, "waiting");
  m.bind(s.id);
  clock.advance(5200);
  assert.equal(s.status, "live");
  const bc = A("fc-sync");
  bc.postMessage({ v: 1, type: "relay", sid: s.id, app: "video", status: "ended" });
  clock.advance(10);
  assert.equal(s.status, "ended");
  assert.deepEqual(seen, ["connecting", "no-messenger", "waiting", "live", "ended"]);
});

test("session: sends only valid messages, coalesces bursts, ignores its own echo, other sids and floods", () => {
  const clock = virtualClock(NOW);
  const A = channelGroup(clock);
  const tap = A("fc-sync");
  const got = [];
  tap.onmessage = (e) => got.push(e.data);
  const s = startSync({ app: "video", item: "archive/x" }, { channel: A, clock });
  assert.throws(() => startSync({ app: "maps" }));
  assert.throws(() => startSync({ app: "video", route: "javascript:alert(1)" }));
  assert.equal(joinSync("nope", { app: "video" }), null);
  assert.equal(s.send({ t: -1, playing: true, rate: 1 }), false);
  assert.equal(s.send({ t: 1, playing: true, rate: 9 }), false);
  for (let i = 0; i < 50; i++) s.send({ t: i, playing: true, rate: 1 });
  clock.advance(1);
  const states = got.filter((m) => m.type === "state");
  assert.ok(states.length <= SYNC_LIMITS.outPerSec, `burst capped (${states.length})`);
  clock.advance(1500);
  const after = got.filter((m) => m.type === "state");
  assert.equal(after[after.length - 1].t, 49, "the newest state is sent once there's room");
  for (const m of got) assert.ok(validateSync(m, { now: clock.now() }), "every message on the channel validates");
  const seqs = got.map((m) => m.seq);
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
  assert.equal(new Set(seqs).size, seqs.length);
  // Inbound: a flood from one peer is cut at 30/s; other sids and replays are dropped.
  const heard = [];
  s.on((m) => heard.push(m));
  for (let i = 1; i <= 100; i++) tap.postMessage({ v: 1, type: "state", sid: s.id, app: "video", from: "guest_0001", seq: i, at: clock.now(), t: i, playing: true, rate: 1 });
  tap.postMessage({ v: 1, type: "state", sid: "ZZZZZZZZZZZZZZZZZZZZZZ", app: "video", from: "guest_0002", seq: 1, at: clock.now(), t: 1, playing: true, rate: 1 });
  clock.advance(5);
  assert.equal(heard.length, SYNC_LIMITS.inPerSec);
  clock.advance(1100);
  tap.postMessage({ v: 1, type: "state", sid: s.id, app: "video", from: "guest_0001", seq: 5, at: clock.now(), t: 1, playing: true, rate: 1 });
  clock.advance(5);
  assert.equal(heard.length, SYNC_LIMITS.inPerSec, "an old seq is dropped");
  s.end();
  clock.advance(5);
  assert.equal(got[got.length - 1].type, "leave");
});

test("a guest's request isn't undone by a host state sent before the host saw it", () => {
  // Fixed 400 ms relay delay each way. The guest pauses at T; at T+50 ms the
  // host (still playing, not yet aware) seeks, which sends a newer "playing"
  // state. The guest must stay paused until the host's answer arrives.
  const clock = virtualClock(NOW);
  const A = channelGroup(clock), B = channelGroup(clock);
  const ma = fakeMessenger(clock, A, { delay: () => 400 }), mb = fakeMessenger(clock, B, { delay: () => 400 });
  ma.peer = mb; mb.peer = ma;
  const hm = fakeMedia(clock), gm = fakeMedia(clock);
  const host = startSync({ app: "video" }, { channel: A, clock });
  ma.bind(host.id); mb.bind(host.id);
  syncMedia(host, hm, { clock });
  hm.seek(20); hm.play();
  const guest = joinSync(host.id, { app: "video" }, { channel: B, clock });
  syncMedia(guest, gm, { clock });
  clock.advance(6000);
  assert.equal(gm.get().playing, true);
  gm.pause();
  clock.advance(50);
  hm.seek(hm.get().t + 0.6); // a host action crossing the guest's request
  for (let i = 0; i < 30; i++) {
    clock.advance(100);
    assert.equal(gm.get().playing, false, `guest resumed at +${(i + 1) * 100 + 50} ms`);
  }
  assert.equal(hm.get().playing, false, "the host carried out the pause");
  assert.ok(Math.abs(hm.get().t - gm.get().t) <= SYNC_TUNING.pausedTolerance + 0.01);
});

test("after a guest's play request, players that start asynchronously line up within 3 s", () => {
  // A real <audio>/<video> starts a moment after play(); with the request's round
  // trip that left the guest ~0.5-1 s ahead, closed only slowly by the speed nudge.
  const lagMedia = (clock, lag) => { const m = fakeMedia(clock); const p = m.play.bind(m); m.play = () => { clock.setTimeout(p, lag); }; return m; };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const { clock, A, B, ma, mb } = world({ seed, jitter: 500 });
    const hm = lagMedia(clock, 300), gm = lagMedia(clock, 300);
    const host = startSync({ app: "music", item: "x/y", route: "#/album/y" }, { channel: A, clock });
    ma.bind(host.id);
    syncMedia(host, hm, { clock });
    clock.advance(2000); hm.play(); clock.advance(4000);
    mb.bind(host.id);
    const guest = joinSync(host.id, { app: "music", item: "x/y" }, { channel: B, clock });
    syncMedia(guest, gm, { clock });
    clock.advance(6000); hm.pause(); clock.advance(5000);
    gm.play();
    clock.advance(3000);
    for (let i = 0; i < 50; i++) {
      clock.advance(100);
      const gap = Math.abs(hm.get().t - gm.get().t);
      assert.ok(gap <= 0.15, `seed ${seed}: ${gap.toFixed(3)} s apart ${3 + (i + 1) / 10} s after the request`);
    }
    assert.equal(hm.get().playing, true);
  }
});

test("a player that reports synchronously from inside play() / setTrack() doesn't make the binder recurse", () => {
  // FreeMusic's player emits its "state" event from inside play(), before the
  // element has actually started; re-entering the tick there recursed without end.
  for (const role of ["guest", "host"]) {
    const { clock, A, B, ma, mb } = world({ seed: 3, jitter: 200 });
    const mk = () => {
      const m = fakeMedia(clock); const events = new Set(); let depth = 0, maxDepth = 0, calls = 0;
      const p = m.play.bind(m), s = m.seek.bind(m);
      const report = (k) => { depth++; maxDepth = Math.max(maxDepth, depth); for (const f of [...events]) f(k); depth--; };
      m.onEvent = (cb) => { events.add(cb); return () => events.delete(cb); };
      m.play = () => { calls++; if (calls > 500) throw new Error("play() called without end"); report("state"); clock.setTimeout(p, 300); };
      m.seek = (t) => { s(t); report("seek"); };
      m.setTrack = (i) => { m.track = i; report("track"); };
      const g = m.get; m.get = () => ({ ...g(), track: m.track || 0 });
      m.stats = () => ({ maxDepth, calls });
      return m;
    };
    const hm = mk(), gm = mk();
    const host = startSync({ app: "music", item: "x/y", route: "#/album/y" }, { channel: A, clock });
    ma.bind(host.id);
    syncMedia(host, hm, { clock });
    clock.advance(1000);
    mb.bind(host.id);
    const guest = joinSync(host.id, { app: "music", item: "x/y" }, { channel: B, clock });
    syncMedia(guest, gm, { clock });
    clock.advance(2000);
    (role === "host" ? hm : gm).play(); // the guest's play becomes a request the host carries out
    clock.advance(4000);
    hm.setTrack(2); clock.advance(4000);
    assert.equal(hm.get().playing, true, role);
    assert.equal(gm.get().playing, true, role);
    assert.equal(gm.get().track, 2, role);
    assert.ok(gm.stats().maxDepth <= 1 && hm.stats().maxDepth <= 1, `${role}: nested reports ${gm.stats().maxDepth}/${hm.stats().maxDepth}`);
    assert.ok(gm.stats().calls < 10 && hm.stats().calls < 10, `${role}: play() calls ${gm.stats().calls}/${hm.stats().calls}`);
  }
});
