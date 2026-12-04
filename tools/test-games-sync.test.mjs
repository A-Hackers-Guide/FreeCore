// Play together in a chat (core/messenger.js: validateGame, startGameSync /
// joinGameSync / resumeGameSync, validateRelayed; FreeGames/lib/together.js).
//   1. Schema: hostile and fuzzed messages never get through validateGame
//      unless they are exactly the schema (types, required keys, enums, sizes,
//      finite integers, no other keys, host-only "state", guest-only "sync");
//      what comes out is fresh. Watch / listen / live location are unchanged.
//   2. Sessions: one opponent per game, a guest hears only the host, pagehide
//      is quiet (a reload resumes with the same sender id).
//   3. Two devices through a stand-in messenger relay (the INTEGRATION.md
//      rules plus the games additions, 0–400 ms random delay) on a virtual
//      clock: a full game to the end, an illegal and an out-of-turn move
//      (refused, shown, board resent), a desync (hash mismatch -> resync from
//      the host), a lost move (sent again after the hello), a reload, resign,
//      rematch (the other side moves first), and End; a third chat member can't
//      move for either player.
//   node --test tools/test-games-sync.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

const M = await import("../core/messenger.js");
const { validateGame, validateSync, validateLoc, validateRelay, validateRelayed, startGameSync, joinGameSync, resumeGameSync, startSync,
  GAME_IDS, GAME_TYPES, GAME_ACTS, GAME_LIMITS, SYNC_LIMITS, SYNC_APPS, SYNC_TYPES, LOC_TYPES } = M;
const T = await import("../FreeGames/lib/together.js");
const { Match, RULES, playTogether, saveTogether, loadTogether, hash32 } = T;

const NOW = 1_765_000_000_000;
const SID = "AbCdEfGhIjKlMnOpQrStUv";
const base = { v: 1, sid: SID, app: "games", from: "peer_ABC123", seq: 7, at: NOW };
const good = {
  move: { ...base, type: "move", host: true, game: "fourup", r: 0, n: 3, mv: "3", h: "0a1b2c3d" },
  moveG: { ...base, type: "move", host: false, game: "checkers", r: 2, n: 11, mv: "41.32" },
  state: { ...base, type: "state", host: true, game: "flipside", r: 1, n: 9, st: "0".repeat(27) + "21" + "0".repeat(6) + "12" + "0".repeat(27) + ":0", h: "deadbeef", first: "guest" },
  stateR: { ...base, type: "state", host: true, game: "mancala", r: 0, n: 0, st: "4.4.4.4.4.4.0.4.4.4.4.4.4.0:0", h: "00000000", first: "host", resigned: "guest" },
  sync: { ...base, type: "sync", host: false, game: "fourup", r: 0, n: 4, h: "ffffffff" },
  ctl: { ...base, type: "ctl", host: false, game: "mancala", r: 0, act: "rematch" },
  hello: { ...base, type: "hello", host: true, game: "fourup", r: 0, n: 5, h: "12345678", first: "host" },
  join: { ...base, type: "join", host: false },
  leave: { ...base, type: "leave", host: false },
};

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------ 1. schema */

test("valid game messages pass and come back fresh with only their own keys", () => {
  for (const [k, m] of Object.entries(good)) {
    const v = validateGame(m, { now: NOW });
    assert.ok(v, k);
    assert.notEqual(v, m);
    assert.deepEqual(v, m, k);
    assert.deepEqual(validateGame(JSON.stringify(m), { now: NOW }), v);
    assert.deepEqual(validateRelayed(m, { now: NOW }), v, "the relay takes it");
  }
  assert.deepEqual(validateGame({ ...good.join, host: undefined }), { ...good.join, host: false });
  assert.deepEqual([...GAME_IDS], ["fourup", "flipside", "checkers", "mancala"]);
  assert.deepEqual([...GAME_TYPES], ["hello", "join", "move", "state", "sync", "ctl", "leave"]);
  assert.deepEqual([...GAME_ACTS], ["resign", "rematch", "accept", "decline"]);
  for (const act of GAME_ACTS) assert.ok(validateGame({ ...good.ctl, act }));
  for (const game of GAME_IDS) assert.ok(validateGame({ ...good.move, game }));
  assert.ok(validateGame({ ...good.move, mv: "1.22.333.4.5.6.7.8.9.10.11.12" }));
  assert.ok(validateGame({ ...good.move, r: GAME_LIMITS.round, n: GAME_LIMITS.moveNo }));
});

function hostile() {
  const g = good;
  return [
    null, undefined, 0, "", "null", "[]", [], "{", true, "x".repeat(10),
    { ...g.move, v: 2 }, { ...g.move, v: "1" }, { ...g.move, v: undefined },
    { ...g.move, type: "MOVE" }, { ...g.move, type: "relay" }, { ...g.move, type: "loc" }, { ...g.move, type: "chat" }, { ...g.move, type: ["move"] },
    { ...g.move, app: "video" }, { ...g.move, app: "maps" }, { ...g.move, app: "Games" }, { ...g.move, app: undefined },
    { ...g.move, sid: "short" }, { ...g.move, sid: SID + "x".repeat(20) }, { ...g.move, sid: "AbCdEfGh/jKlMnOpQrStUv" },
    { ...g.move, from: "a" }, { ...g.move, from: "has space1" }, { ...g.move, from: null },
    { ...g.move, seq: -1 }, { ...g.move, seq: 1.5 }, { ...g.move, seq: "7" }, { ...g.move, seq: 2 ** 53 },
    { ...g.move, at: NaN }, { ...g.move, at: "1765000000000" }, { ...g.move, at: 5 }, { ...g.move, at: NOW - SYNC_LIMITS.skewMs - 1 },
    { ...g.move, host: "true" }, { ...g.move, host: 1 }, { ...g.move, host: null },
    // required keys
    { ...g.move, game: undefined }, { ...g.move, r: undefined }, { ...g.move, n: undefined }, { ...g.move, mv: undefined },
    { ...g.state, st: undefined }, { ...g.state, h: undefined }, { ...g.state, first: undefined }, { ...g.state, n: undefined },
    { ...g.sync, r: undefined }, { ...g.ctl, act: undefined }, { ...g.ctl, r: undefined },
    // who may send what
    { ...g.state, host: false }, { ...g.state, host: undefined }, { ...g.sync, host: true },
    // enums
    { ...g.move, game: "chess" }, { ...g.move, game: "FOURUP" }, { ...g.move, game: "__proto__" }, { ...g.move, game: 1 },
    { ...g.ctl, act: "draw" }, { ...g.ctl, act: "RESIGN" }, { ...g.ctl, act: "" }, { ...g.state, first: "me" }, { ...g.state, first: 0 },
    { ...g.stateR, resigned: "both" }, { ...g.stateR, resigned: true }, { ...g.stateR, resigned: null },
    // numbers
    { ...g.move, r: -1 }, { ...g.move, r: GAME_LIMITS.round + 1 }, { ...g.move, r: 1.5 }, { ...g.move, r: "0" }, { ...g.move, r: NaN }, { ...g.move, r: Infinity },
    { ...g.move, n: -1 }, { ...g.move, n: GAME_LIMITS.moveNo + 1 }, { ...g.move, n: 0.1 }, { ...g.move, n: null }, { ...g.move, n: [1] },
    // codes
    { ...g.move, mv: "" }, { ...g.move, mv: "A" }, { ...g.move, mv: "3 " }, { ...g.move, mv: "..1" }, { ...g.move, mv: "1." }, { ...g.move, mv: "1..2" },
    { ...g.move, mv: "1234" }, { ...g.move, mv: "1.2.3.4.5.6.7.8.9.10.11.12.13.14.15.16.17" }, { ...g.move, mv: "<b>" }, { ...g.move, mv: 3 }, { ...g.move, mv: "javascript:1" },
    { ...g.move, h: "0A1B2C3D" }, { ...g.move, h: "0a1b2c3" }, { ...g.move, h: "0a1b2c3dd" }, { ...g.move, h: 12345678 },
    { ...g.state, st: "" }, { ...g.state, st: "0".repeat(GAME_LIMITS.st + 1) }, { ...g.state, st: "ABC" }, { ...g.state, st: "1 2" }, { ...g.state, st: "<svg>" }, { ...g.state, st: ["0"] },
    // keys that don't belong
    { ...g.move, act: "resign" }, { ...g.move, st: "0" }, { ...g.move, first: "host" }, { ...g.ctl, mv: "1" }, { ...g.sync, st: "0" }, { ...g.join, r: 0 }, { ...g.leave, game: "fourup" },
    { ...g.hello, mv: "1" }, { ...g.hello, item: "x" }, { ...g.hello, until: NOW + 1 }, { ...g.move, t: 1, playing: true, rate: 1 }, { ...g.move, lat: 1, lon: 1, acc: 5 },
    { ...g.move, extra: 1 }, { ...g.move, constructor: 1 }, { ...g.move, toString: "x" }, { ...g.move, prototype: {} }, { ...g.move, name: "Ann" }, { ...g.move, text: "hi" },
    JSON.parse('{"__proto__":{"polluted":1},"v":1,"type":"move","sid":"' + SID + '","app":"games","from":"peer_ABC123","seq":7,"at":' + NOW + ',"game":"fourup","r":0,"n":0,"mv":"3"}'),
    '{"__proto__":{"polluted":1},"v":1,"type":"leave","sid":"' + SID + '","app":"games","from":"peer_ABC123","seq":7,"at":' + NOW + "}",
    { ...g.state, pad: "x".repeat(900) }, JSON.stringify(g.move) + " ".repeat(GAME_LIMITS.raw),
  ];
}

test("schema: every hostile variant is refused, never thrown", () => {
  for (const b of hostile()) assert.equal(validateGame(b, { now: NOW }), null, JSON.stringify(b)?.slice(0, 160));
  for (const b of hostile()) assert.equal(validateRelayed(b, { now: NOW }), null, "nor by the relay: " + JSON.stringify(b)?.slice(0, 120));
  const cyc = { ...good.move }; cyc.self = cyc;
  assert.equal(validateGame(cyc), null);
  assert.equal(validateGame({ ...good.move, n: 10n }), null);
  assert.equal(validateGame({ get v() { throw new Error("boom"); } }), null);
  assert.equal({}.polluted, undefined);
});

test("schema fuzz: 20,000 random mutations of valid messages", () => {
  const r = rng(777);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const junk = () => pick([undefined, null, NaN, -Infinity, Infinity, -1, 0, -0, 0.5, 1, 7, 999, 1000, 9999, 10000, 2 ** 53, 1e300,
    "", "x", "1", "3", "41.32", "1.", "A", "host", "guest", "both", "resign", "rematch", "draw", "fourup", "chess", "deadbeef", "DEADBEEF", "0".repeat(700),
    true, false, [], [1], {}, { a: 1 }, "\u0000", "‮", "__proto__", "constructor", SID, "abcdefgh", NOW, "games", "video", "maps", "move", "state", "sync", "ctl", "loc"]);
  const keys = ["v", "type", "sid", "app", "from", "seq", "at", "host", "game", "r", "n", "mv", "h", "st", "first", "resigned", "act", "t", "item", "until", "lat", "__proto__", "constructor", "x"];
  const bases = Object.values(good);
  let passed = 0;
  const seen = new Set();
  for (let i = 0; i < 20000; i++) {
    const o = JSON.parse(JSON.stringify(pick(bases)));
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const key = pick(keys);
      if (r() < 0.25) delete o[key];
      else if (key === "__proto__") Object.defineProperty(o, "__proto__", { value: junk(), enumerable: true, configurable: true, writable: true });
      else o[key] = junk();
    }
    const input = r() < 0.5 ? o : JSON.stringify(o);
    let m;
    assert.doesNotThrow(() => { m = validateGame(input, { now: NOW }); });
    assert.equal(validateSync(input, { now: NOW })?.app === "games", false, "never a watch message");
    assert.equal(validateLoc(input, { now: NOW })?.app === "games", false, "never a location message");
    if (!m) continue;
    passed++; seen.add(m.type);
    const allowed = { hello: ["game", "first", "r", "n", "h"], join: ["game"], leave: [], move: ["game", "r", "n", "mv", "h"], state: ["game", "r", "n", "st", "h", "first", "resigned"], sync: ["game", "r", "n", "h"], ctl: ["game", "r", "act"] }[m.type];
    for (const k of Object.keys(m)) assert.ok(["v", "type", "sid", "app", "from", "seq", "at", "host", ...allowed].includes(k), k);
    assert.equal(Object.getPrototypeOf(m), Object.prototype);
    assert.equal(m.app, "games");
    assert.match(m.sid, /^[A-Za-z0-9_-]{16,32}$/);
    assert.ok(Number.isSafeInteger(m.seq) && m.seq >= 0);
    assert.equal(typeof m.host, "boolean");
    if ("game" in m) assert.ok(GAME_IDS.includes(m.game));
    if ("r" in m) assert.ok(Number.isInteger(m.r) && m.r >= 0 && m.r <= GAME_LIMITS.round);
    if ("n" in m) assert.ok(Number.isInteger(m.n) && m.n >= 0 && m.n <= GAME_LIMITS.moveNo);
    if ("h" in m) assert.match(m.h, /^[0-9a-f]{8}$/);
    if ("mv" in m) assert.ok(m.mv.length <= GAME_LIMITS.mv && /^[0-9a-z.]+$/.test(m.mv));
    if ("st" in m) assert.ok(m.st.length <= GAME_LIMITS.st && /^[0-9a-z,.:]+$/.test(m.st));
    if ("act" in m) assert.ok(GAME_ACTS.includes(m.act));
    if (m.type === "state") assert.equal(m.host, true);
    if (m.type === "sync") assert.equal(m.host, false);
    assert.ok(JSON.stringify(m).length <= GAME_LIMITS.raw);
  }
  assert.ok(passed > 1000 && seen.size === GAME_TYPES.length, `some mutations stay valid (${passed}; ${[...seen]})`);
  assert.equal({}.polluted, undefined);
});

test("watch / listen / live location are unchanged; the relay answers games only where asked", () => {
  assert.deepEqual([...SYNC_APPS], ["video", "music"]);
  assert.deepEqual([...SYNC_TYPES], ["hello", "join", "state", "leave"]);
  assert.deepEqual([...LOC_TYPES], ["hello", "join", "loc", "leave"]);
  assert.equal(validateSync(good.move), null);
  assert.equal(validateLoc(good.move), null);
  assert.equal(validateGame({ ...good.move, app: "video" }), null);
  assert.throws(() => startSync({ app: "games" }));
  assert.throws(() => startGameSync({ game: "chess" }));
  assert.throws(() => startGameSync({}));
  const relay = { v: 1, type: "relay", sid: SID, app: "games", status: "ready" };
  assert.equal(validateRelay(relay), null, "the default answer set is unchanged");
  assert.deepEqual(validateRelay(relay, { apps: ["video", "music", "maps", "games"] }), relay);
});

/* --------------------------------------------- 2/3. devices and a relay */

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
// A stand-in FreeMessenger tab on one device: the INTEGRATION.md fc-sync rules
// with the games changes (see the report / core/README.md section 7):
// validateRelayed on everything, relay only bound sessions, answer hello / join
// with a relay status, host: true only from the card's sender, never host: true
// from the app tab on a guest's device, and (games, host's device) game
// messages without host: true only from the one member who joined.
function fakeMessenger(clock, channel, { name, delay, log }) {
  const bc = channel("fc-sync");
  const bound = new Map(); // sid -> { role, hostMember, guestMember }
  const relay = {
    name, peers: [], dropped: 0, dropNext: 0, cut: false,
    bind(sid, role = "host", hostMember = "") { bound.set(sid, { role, hostMember, guestMember: "" }); },
    unbind(sid) { bound.delete(sid); },
    fromChat(sender, p) {
      const b = bound.get(p.sid);
      const v = validateRelayed(p.m, { now: clock.now() });
      if (relay.cut || !b || !v || v.sid !== p.sid || v.app !== p.app) { relay.dropped++; return; }
      if (v.host && (b.role !== "guest" || sender !== b.hostMember)) { relay.dropped++; return; }
      if (v.app === "games" && !v.host) {
        if (b.role !== "host") { relay.dropped++; return; } // a guest hears only the host
        if (!b.guestMember && v.type !== "leave") b.guestMember = sender;
        if (sender !== b.guestMember) { relay.dropped++; return; }
      }
      bc.postMessage(v);
    },
    send(m) {
      const out = { kind: "fc-sync", app: m.app, sid: m.sid, m };
      if (log) log.push({ from: name, ...structuredClone(out) });
      if (relay.cut) return;
      if (relay.dropNext > 0 && m.type === "move") { relay.dropNext--; return; } // a lost message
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
function world({ seed = 3, jitter = 400 } = {}) {
  const clock = virtualClock(NOW);
  const r = rng(seed);
  const delay = () => Math.floor(r() * jitter);
  const A = channelGroup(clock), B = channelGroup(clock), C = channelGroup(clock);
  const log = [];
  const ma = fakeMessenger(clock, A, { name: "ann", delay, log }), mb = fakeMessenger(clock, B, { name: "bob", delay, log }), mc = fakeMessenger(clock, C, { name: "eve", delay, log });
  ma.peers = [mb, mc]; mb.peers = [ma, mc]; mc.peers = [ma, mb];
  return { clock, A, B, C, ma, mb, mc, log, r };
}
function memStorage() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
// One player's device: a session + a match, wired as lib/together-ui.js does.
function device(session, matchOpts, clock) {
  const events = [];
  const match = new Match({ ...matchOpts, now: () => clock.now(), onEvent: (k, info) => events.push({ k, ...info }) });
  const off = playTogether(session, match);
  return { session, match, events, off };
}
const settle = (clock, ms = 6000) => clock.advance(ms);

test("sessions: one opponent per game, a guest hears only the host, a quiet pagehide, a resumed id", () => {
  const { clock, A } = world();
  const host = startGameSync({ game: "fourup" }, { channel: A, clock });
  assert.equal(host.app, "games");
  assert.ok(host.seq >= NOW - 1, "a game's seq starts at the clock (a resumed tab keeps growing)");
  assert.equal(host.send({ t: 1, playing: true, rate: 1 }), false, "no media state in a game");
  assert.equal(host.sendGame("state", { r: 0, n: 0, st: "X!", h: "00000000", first: "host" }), false, "invalid: refused");
  assert.equal(host.sendGame("sync", { r: 0, n: 0 }), false, "the host never asks for a sync");
  assert.equal(host.sendGame("chat", { text: "hi" }), false);
  const got = [];
  host.on((m) => got.push(m));
  const tap = A("fc-sync");
  const post = (m) => tap.postMessage({ v: 1, sid: host.id, app: "games", at: clock.now(), host: false, ...m });
  post({ type: "join", from: "guest_one1", seq: 1 });
  post({ type: "move", from: "guest_two2", seq: 1, game: "fourup", r: 0, n: 0, mv: "3" });
  post({ type: "move", from: "guest_one1", seq: 2, game: "fourup", r: 0, n: 0, mv: "3" });
  clock.advance(10);
  assert.deepEqual(got.map((m) => [m.type, m.from]), [["join", "guest_one1"], ["move", "guest_one1"]], "the second guest is ignored");
  assert.equal(host.peerFrom, "guest_one1");
  // After the first opponent has been silent for 30 s, a new tab of theirs may take over (with a join).
  clock.advance(SYNC_LIMITS.silenceMs + 10);
  post({ type: "move", from: "guest_two2", seq: 2, game: "fourup", r: 0, n: 1, mv: "3" });
  post({ type: "join", from: "guest_two2", seq: 3 });
  clock.advance(10);
  assert.equal(host.peerFrom, "guest_two2");
  // A guest ignores other guests.
  const guest = joinGameSync(host.id, { game: "fourup" }, { channel: A, clock });
  const ggot = [];
  guest.on((m) => ggot.push(m));
  post({ type: "move", from: "guest_one1", seq: 9, game: "fourup", r: 0, n: 0, mv: "3" });
  clock.advance(10);
  assert.equal(ggot.filter((m) => !m.host).length, 0);
  // pagehide: no leave, the session closes quietly; resume keeps the id.
  const before = got.length;
  guest.hidden = true; guest.end({ remote: true });
  clock.advance(10);
  assert.equal(got.slice(before).filter((m) => m.type === "leave").length, 0);
  assert.equal(resumeGameSync({ sid: host.id, role: "guest", game: "fourup", from: "bad id!" }, { channel: A, clock }), null);
  assert.equal(joinGameSync(host.id, { game: "chess" }, { channel: A, clock }), null);
  const again = resumeGameSync({ sid: host.id, role: "guest", game: "fourup", from: guest.from }, { channel: A, clock });
  assert.equal(again.from, guest.from);
  assert.ok(again.seq > guest.seq);
  again.end(); host.end();
});

// Play `id` to the end: whoever's turn it is picks a move with `choose`.
function playOut(clock, devs, choose, { maxPlies = 400, step = 700 } = {}) {
  for (let i = 0; i < maxPlies; i++) {
    const d = devs.find((x) => x.match.myTurn && !x.match.pendingSync);
    if (!d) {
      if (devs.every((x) => x.match.over)) return i;
      clock.advance(step); continue;
    }
    const moves = d.match.myMoves();
    const r = d.match.move(choose(moves, d));
    assert.ok(r.ok, r.error);
    clock.advance(step);
  }
  return maxPlies;
}
function pair(id, { seed = 7, first = "host", jitter = 400 } = {}) {
  const w = world({ seed, jitter });
  const hs = startGameSync({ game: id }, { channel: w.A, clock: w.clock });
  w.ma.bind(hs.id, "host");
  const host = device(hs, { game: id, role: "host", first }, w.clock);
  const gs = joinGameSync(hs.id, { game: id }, { channel: w.B, clock: w.clock });
  w.mb.bind(hs.id, "guest", "ann");
  const guest = device(gs, { game: id, role: "guest", first }, w.clock);
  settle(w.clock);
  return { ...w, host, guest };
}

for (const id of ["fourup", "flipside", "checkers", "mancala"]) {
  test(`two devices play ${RULES[id].name} to the end; both see the same board and the same result`, () => {
    const { clock, host, guest, log } = pair(id, { seed: id.length * 31, first: id === "checkers" ? "guest" : "host" });
    assert.equal(host.session.status, "live");
    assert.equal(guest.session.status, "live");
    const r = rng(id.length);
    const plies = playOut(clock, [host, guest], (moves) => moves[Math.floor(r() * moves.length)]);
    settle(clock);
    assert.ok(host.match.over && guest.match.over, `finished after ${plies}`);
    assert.equal(host.match.hash, guest.match.hash);
    assert.equal(host.match.n, guest.match.n);
    assert.deepEqual(host.match.result, guest.match.result);
    assert.ok(host.match.iWon === null ? guest.match.iWon === null : host.match.iWon === !guest.match.iWon, "one wins, one loses (or both draw)");
    // Both sent moves; the guest's never carry host: true; nothing was refused.
    const moves = log.filter((x) => x.m.type === "move");
    assert.ok(moves.some((x) => x.from === "ann" && x.m.host === true) && moves.some((x) => x.from === "bob" && x.m.host === false));
    assert.equal(log.filter((x) => x.from === "bob" && x.m.host).length, 0);
    assert.equal(host.events.filter((e) => e.k === "rejected").length + guest.events.filter((e) => e.k === "rejected").length, 0);
    for (const x of log) assert.ok(JSON.stringify(x).length < 1536, "fits the messenger's payload limit");
    host.session.end();
    clock.advance(1000);
    assert.equal(guest.session.ended, true, "End on one side ends both");
  });
}

test("an illegal and an out-of-turn move are refused, shown, and the host's board wins", () => {
  const { clock, host, guest } = pair("fourup", { seed: 5, jitter: 300 });
  assert.equal(host.match.move("3").ok, true);
  settle(clock, 2000);
  assert.equal(guest.match.myTurn, true);
  // A tampered guest tab: a move into a column that doesn't exist, then one out of turn.
  guest.session.sendGame("move", { r: 0, n: 1, mv: "9" });
  settle(clock, 2000);
  const rej = host.events.filter((e) => e.k === "rejected");
  assert.equal(rej.length, 1);
  assert.match(rej[0].reason, /isn't allowed/);
  assert.equal(host.match.n, 1, "nothing applied");
  assert.equal(guest.match.n, 1);
  guest.match.move("2");
  settle(clock, 2000);
  assert.equal(host.match.n, 2);
  guest.session.sendGame("move", { r: 0, n: 2, mv: "4" }); // the host's turn, not the guest's
  settle(clock, 2000);
  assert.equal(host.events.filter((e) => e.k === "rejected").at(-1).reason, "it wasn't their turn");
  assert.equal(host.match.n, 2);
  // The guest's own Match refuses the same mistakes locally.
  assert.equal(guest.match.move("4").ok, false);
  assert.equal(host.match.move("7").ok, false);
  assert.equal(host.match.hash, guest.match.hash);
  // A refused move from the host side: the guest asks the host for the board.
  host.session.sendGame("move", { r: 0, n: 2, mv: "6", h: "00000000" }); // legal, but a wrong hash: a desync on the guest
  settle(clock, 3000);
  assert.ok(guest.events.some((e) => e.k === "desync"));
  assert.ok(guest.events.some((e) => e.k === "resync"), "the host's state arrived");
  host.session.end();
});

test("desync: a corrupted board on one side is noticed by the hash and repaired from the host", () => {
  const { clock, host, guest } = pair("flipside", { seed: 21, jitter: 400 });
  host.match.move(host.match.myMoves()[0]);
  settle(clock, 2000);
  guest.match.move(guest.match.myMoves()[0]);
  settle(clock, 2000);
  // Something on the guest's device goes wrong: one disc flips colour.
  const st = guest.match.state;
  const i = st.board.findIndex((v) => v === 1);
  st.board[i] = 2;
  assert.notEqual(guest.match.hash, host.match.hash);
  // The host's next move carries the hash of its board: the guest sees the mismatch and asks.
  host.match.move(host.match.myMoves()[0]);
  settle(clock, 3000);
  // (by the hash, or because the host's move doesn't even fit the broken board)
  assert.ok(guest.events.some((e) => e.k === "desync"));
  assert.ok(guest.events.some((e) => e.k === "resync"));
  assert.equal(guest.match.hash, host.match.hash, "same board again");
  // Without any move: the 5 s hello notices too.
  guest.match.state.board[guest.match.state.board.findIndex((v) => v === 2)] = 1;
  settle(clock, 12000);
  assert.equal(guest.match.hash, host.match.hash, "the heartbeat repaired it");
  // A corrupted host can't be "repaired" by the guest: the host is the referee.
  host.session.end();
});

test("a lost move is sent again after the other side's hello; a reload resumes the game", () => {
  const { clock, host, guest, ma, mb, A, B } = pair("mancala", { seed: 4, jitter: 200 });
  mb.dropNext = 1; // the guest's next move never reaches the chat
  host.match.move(host.match.myMoves()[0]);
  settle(clock, 1500);
  if (guest.match.myTurn) guest.match.move(guest.match.myMoves()[0]);
  else { // mancala: a seed in the store means "go again"
    while (host.match.myTurn) { host.match.move(host.match.myMoves()[0]); settle(clock, 1500); }
    guest.match.move(guest.match.myMoves()[0]);
  }
  const want = guest.match.hash;
  assert.notEqual(host.match.hash, want, "the host hasn't got it");
  settle(clock, 12000);
  assert.equal(host.match.hash, want, "sent again and applied once");
  // The guest reloads: pagehide closes quietly, the page resumes from sessionStorage.
  const store = memStorage();
  saveTogether(store, guest.session, guest.match, clock.now());
  guest.off(); guest.session.hidden = true; guest.session.end({ remote: true });
  settle(clock, 3000);
  assert.equal(host.session.ended, false, "a reload doesn't end the game");
  const rec = loadTogether(store, clock.now());
  assert.ok(rec);
  assert.equal(rec.from, guest.session.from);
  const gs2 = resumeGameSync(rec, { channel: B, clock });
  const g2 = device(gs2, { game: rec.game, role: rec.role, first: rec.first, round: rec.round, n: rec.n, st: rec.st, resigned: rec.resigned }, clock);
  settle(clock);
  assert.equal(gs2.status, "live");
  assert.equal(g2.match.hash, host.match.hash);
  // Keep playing to the end.
  const r = rng(9);
  playOut(clock, [host, g2], (moves) => moves[Math.floor(r() * moves.length)]);
  settle(clock);
  assert.ok(host.match.over && g2.match.over);
  assert.equal(host.match.hash, g2.match.hash);
  void ma; void A;
  host.session.end();
});

test("resign, then rematch (the other side moves first), resign the other way, decline; disconnect and End", () => {
  const { clock, host, guest, ma, mb } = pair("checkers", { seed: 12, jitter: 400 });
  host.match.move(host.match.myMoves()[0]);
  settle(clock, 2000);
  assert.equal(guest.match.resign(), true);
  settle(clock, 2000);
  assert.ok(host.match.over && guest.match.over);
  assert.equal(host.match.iWon, true);
  assert.equal(guest.match.iWon, false);
  assert.equal(host.match.result.resigned, "guest");
  assert.equal(host.match.move("1.2").ok, false, "no moves after the end");
  // Rematch: the host asks, the guest accepts; the guest moves first now.
  assert.equal(host.match.offerRematch(), true);
  settle(clock, 2000);
  assert.ok(guest.events.some((e) => e.k === "rematch-offer"));
  assert.equal(guest.match.acceptRematch(), true);
  settle(clock, 2000);
  for (const d of [host, guest]) { assert.equal(d.match.round, 1); assert.equal(d.match.first, "guest"); assert.equal(d.match.n, 0); assert.equal(d.match.over, false); }
  assert.equal(guest.match.myTurn, true);
  assert.equal(host.match.hash, guest.match.hash);
  // A stale move from round 0 is ignored.
  host.session.sendGame("move", { r: 0, n: 1, mv: "40.33" });
  settle(clock, 1000);
  assert.equal(guest.match.n, 0);
  guest.match.move(guest.match.myMoves()[0]);
  settle(clock, 2000);
  host.match.resign();
  settle(clock, 2000);
  assert.equal(guest.match.iWon, true);
  // Both ask at once: that's a yes.
  host.match.offerRematch(); guest.match.offerRematch();
  settle(clock, 3000);
  for (const d of [host, guest]) { assert.equal(d.match.round, 2); assert.equal(d.match.first, "host"); }
  // Round 2: resign, then the guest says no to a rematch.
  host.match.resign();
  settle(clock, 2000);
  host.match.offerRematch();
  settle(clock, 2000);
  guest.match.declineRematch();
  settle(clock, 2000);
  assert.ok(host.events.some((e) => e.k === "rematch-declined"));
  assert.equal(host.match.round, 2);
  // The chat closes on the guest's side: both wait ("lost"), nothing ends by itself.
  ma.cut = true; mb.cut = true;
  settle(clock, SYNC_LIMITS.silenceMs + 6000);
  assert.equal(host.session.status, "lost");
  assert.equal(guest.session.status, "lost");
  ma.cut = false; mb.cut = false;
  settle(clock, 7000);
  assert.equal(host.session.status, "live");
  assert.equal(guest.session.status, "live");
  guest.session.end();
  settle(clock, 1500);
  assert.equal(host.session.ended, true, "the opponent's End ends the host's game too");
});

test("a third chat member can't move for either player, even with a crafted message", () => {
  const { clock, host, guest, mc, mb, ma } = pair("fourup", { seed: 8, jitter: 100 });
  host.match.move("3");
  settle(clock, 1500);
  const before = [ma.dropped, mb.dropped];
  // Eve sends a move as the host (host: true) and as the guest (host: false).
  mc.send({ v: 1, type: "move", sid: host.session.id, app: "games", from: host.session.from, seq: 1e15, at: clock.now(), host: true, game: "fourup", r: 0, n: 1, mv: "0" });
  mc.send({ v: 1, type: "move", sid: host.session.id, app: "games", from: guest.session.from, seq: 1e15, at: clock.now(), host: false, game: "fourup", r: 0, n: 1, mv: "0" });
  mc.send({ v: 1, type: "ctl", sid: host.session.id, app: "games", from: "eve_0000001", seq: 1, at: clock.now(), host: false, game: "fourup", r: 0, act: "resign" });
  settle(clock, 1500);
  assert.equal(host.match.n, 1);
  assert.equal(guest.match.n, 1);
  assert.equal(host.match.over, false);
  assert.ok(ma.dropped >= before[0] + 2 && mb.dropped >= before[1] + 1, "the relays dropped them");
  assert.equal(guest.match.move("0").ok, true, "the real guest still can");
  settle(clock, 1500);
  assert.equal(host.match.hash, guest.match.hash);
  host.session.end();
});

test("hashes and the saved session: stable, strict and small", () => {
  assert.equal(hash32(""), "811c9dc5");
  assert.equal(hash32("abc"), hash32("abc"));
  assert.notEqual(hash32("abc"), hash32("abd"));
  const store = memStorage();
  const { clock, host } = pair("checkers", { seed: 1, jitter: 50 });
  saveTogether(store, host.session, host.match, clock.now());
  const raw = store.getItem(T.STORE_KEY);
  assert.ok(raw.length < 400, raw.length);
  const rec = loadTogether(store, clock.now());
  assert.equal(rec.role, "host");
  assert.equal(rec.peerFrom, host.session.peerFrom);
  assert.equal(loadTogether(store, clock.now() + T.TOGETHER_LIMITS.storeMaxMs + 1), null, "too old");
  const o = JSON.parse(raw);
  for (const bad of [{ ...o, v: 2 }, { ...o, sid: "x" }, { ...o, role: "admin" }, { ...o, game: "chess" }, { ...o, st: o.st.replace(/^./, "5") }, { ...o, n: -1 }, { ...o, round: 1e9 },
    { ...o, from: "<b>" }, { ...o, peerFrom: 5 }, { ...o, resigned: "x" }, { ...o, extra: 1 }, { ...o, at: "now" }, { ...o, first: "me" }]) {
    store.setItem(T.STORE_KEY, JSON.stringify(bad));
    assert.equal(loadTogether(store, clock.now()), null, JSON.stringify(bad).slice(0, 80));
  }
  store.setItem(T.STORE_KEY, '{"__proto__":{"polluted":1},' + raw.slice(1));
  assert.equal(loadTogether(store, clock.now()), null);
  store.setItem(T.STORE_KEY, "x".repeat(5000));
  assert.equal(loadTogether(store, clock.now()), null);
  assert.equal({}.polluted, undefined);
  host.session.end();
});
