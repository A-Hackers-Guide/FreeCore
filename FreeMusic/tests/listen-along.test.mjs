// Listen along, live (msgcard.js listenTarget / listenCard / readListenRoute /
// listenItem; listenalong.js uses them with core's syncMedia).
//   - only online albums and radio stations can be listened along to
//   - cards validate, carry ?sync= in the route and data.sync for the messenger
//   - the receiving side reads the route back and refuses hostile ones
//   - an album session keeps track + position in step; a station session only
//     play / pause (fake player, virtual clock, relay with up to 500 ms delay)
// Run: node --test tests/listen-along.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCard, validateSync, startSync, joinSync, syncMedia } from "../../core/messenger.js";
import { listenTarget, listenCard, readListenRoute, listenItem, readMusicRoute } from "../msgcard.js";

const SID = "Qw3rTy_-uIoPaSdFgHjKlZ";
const NOW = 1_765_000_000_000;
const UUID = "96202f73-0601-11e8-ae97-52543be04c81";
const song = { kind: "archive", ident: "gd1977-05-08.sbd", file: "gd77-05-08d1t03.mp3", title: "Brown-Eyed Women", artist: "Grateful Dead", album: "Live at Barton Hall" };
const station = { kind: "radio", uuid: UUID.toUpperCase(), title: "Jazz Radio", station: { name: "Jazz Radio" } };

test("only online albums and stations", () => {
  assert.deepEqual(listenTarget(song), { kind: "album", id: "gd1977-05-08.sbd" });
  assert.deepEqual(listenTarget(station), { kind: "station", id: UUID });
  for (const t of [null, {}, { kind: "local", id: "x" }, { kind: "url", src: "https://x" }, { kind: "podcast", podId: "p" }, { kind: "book", ident: "x" },
    { kind: "archive", ident: "../etc" }, { kind: "archive", ident: "a b" }, { kind: "radio", uuid: "not-a-uuid" }]) assert.equal(listenTarget(t), null, JSON.stringify(t));
  assert.equal(listenCard({ kind: "local", title: "Mine" }, SID, 0), null);
});

test("cards validate and round-trip through the route", () => {
  const a = listenCard(song, SID, 2);
  assert.deepEqual(validateCard(a), a);
  assert.equal(a.kind, "listen");
  assert.equal(a.route, `#/album/gd1977-05-08.sbd?sync=${SID}&track=2`);
  assert.deepEqual(a.data, { sync: SID, live: true, track: 2 });
  assert.deepEqual(readMusicRoute(a.route), { page: "album", id: "gd1977-05-08.sbd" }, "FreeMusic's router opens the album page");
  assert.deepEqual(readListenRoute(a.route), { kind: "album", id: "gd1977-05-08.sbd", sid: SID, track: 2 });
  const s = listenCard(station, SID);
  assert.deepEqual(validateCard(s), s);
  assert.equal(s.route, `#/radio/station/${UUID}?sync=${SID}`);
  assert.deepEqual(readListenRoute(s.route), { kind: "station", id: UUID, sid: SID });
  assert.equal(listenCard(song, "bad id", 0), null);
  assert.equal(listenCard(song, SID, -1).data.track, 0);
  assert.equal(listenCard(song, SID, 1e6).data.track, 0);
});

test("hostile routes are refused on the receiving side", () => {
  for (const r of ["", "#/", `#/album/x?sync=short`, `#/album/a%20b?sync=${SID}`, `#/album/..%2Fx?sync=${SID}`, `#/radio/station/zzz?sync=${SID}`,
    `#/playlist/x?sync=${SID}`, `#/album/x?sync=${SID}%3Cscript`, `#/album/x`, null, 42])
    assert.equal(readListenRoute(r), null, String(r));
  assert.equal(readListenRoute(`#/album/x?sync=${SID}&track=99999`).track, 0);
  assert.equal(readListenRoute(`#/album/x?sync=${SID}&track=-1`).track, 0);
});

test("session item ids fit the sync schema", () => {
  for (const tg of [listenTarget(song), listenTarget(station)]) {
    const item = listenItem(tg);
    assert.ok(validateSync({ v: 1, type: "hello", sid: SID, app: "music", from: "abcdefgh", seq: 1, at: NOW, item }), item);
  }
  assert.equal(listenItem(null), "");
});

/* ------------------------------------------------ album + station sessions */

function virtualClock(start) {
  let now = start, id = 0;
  const timers = new Map();
  const add = (f, ms, every) => { const k = ++id; timers.set(k, { f, at: now + Math.max(0, ms | 0), every }); return k; };
  return {
    now: () => now, setTimeout: (f, ms) => add(f, ms, 0), clearTimeout: (k) => timers.delete(k),
    setInterval: (f, ms) => add(f, ms, Math.max(1, ms | 0)), clearInterval: (k) => timers.delete(k),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [k, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [k, t];
        if (!next) break;
        const [k, t] = next; now = t.at;
        if (t.every) t.at += t.every; else timers.delete(k);
        t.f();
      }
      now = end;
    },
  };
}
function relayPair(clock, jitter = 500) {
  const mk = () => { const set = new Set(); return (name) => { const c = { name, onmessage: null, postMessage(d) { for (const o of set) if (o !== c && o.name === name) clock.setTimeout(() => o.onmessage && o.onmessage({ data: structuredClone(d) }), 0); }, close() { set.delete(c); } }; set.add(c); return c; }; };
  const A = mk(), B = mk();
  let r = 7;
  const delay = () => { r = (r * 1103515245 + 12345) % 2147483648; return r % jitter; };
  const relay = (from, to) => { const bc = from("fc-sync"), out = to("fc-sync"); bc.onmessage = (e) => { const m = validateSync(e.data, { now: clock.now() }); if (!m) return; if (m.type !== "state") bc.postMessage({ v: 1, type: "relay", sid: m.sid, app: m.app, status: "ready" }); clock.setTimeout(() => out.postMessage(m), delay()); }; };
  relay(A, B); relay(B, A);
  return { A, B };
}
// An album player: a track index, a position in that track, play / pause, speed.
function albumPlayer(clock, lengths, err = 0) {
  let track = 0, base = 0, anchor = clock.now(), playing = false, rate = 1;
  const listeners = new Set();
  const pos = () => (playing ? Math.min(lengths[track], base + (clock.now() - anchor) / 1000 * rate * (1 + err)) : base);
  const fire = (k) => clock.setTimeout(() => listeners.forEach((f) => f(k)), 0);
  return {
    get: () => ({ t: pos(), playing, rate, track }),
    play() { if (!playing) { base = pos(); anchor = clock.now(); playing = true; fire("state"); } },
    pause() { if (playing) { base = pos(); playing = false; fire("state"); } },
    seek(t) { base = t; anchor = clock.now() + 150; fire("seek"); },
    setRate(r) { base = pos(); anchor = clock.now(); rate = r; },
    setTrack(n, t = 0) { track = n; base = t; anchor = clock.now() + 300; fire("track"); },
    duration: () => lengths[track],
    onEvent(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };
}

test("album: track and position stay in step (host changes track, guest picks one, seeks, speed)", () => {
  const clock = virtualClock(NOW);
  const { A, B } = relayPair(clock, 500);
  const lengths = [200, 240, 180, 300];
  const hm = albumPlayer(clock, lengths, 0.002), gm = albumPlayer(clock, lengths, -0.003);
  const item = listenItem(listenTarget(song));
  const host = startSync({ app: "music", item, route: "#/album/gd1977-05-08.sbd" }, { channel: A, clock });
  syncMedia(host, hm, { clock });
  hm.setTrack(1, 10); hm.play();
  clock.advance(2000);
  const guest = joinSync(host.id, { app: "music", item }, { channel: B, clock });
  syncMedia(guest, gm, { clock });
  const steps = [[8, () => hm.setTrack(2, 0)], [14, () => hm.seek(120)], [20, () => hm.setRate(1.5)], [26, () => gm.setTrack(3, 0)], [33, () => gm.pause()], [37, () => gm.play()], [42, () => hm.setRate(1)]];
  let last = NOW;
  while (clock.now() < NOW + 52000) {
    while (steps.length && NOW + steps[0][0] * 1000 <= clock.now()) { steps.shift()[1](); last = clock.now(); }
    clock.advance(100);
    if (clock.now() - last >= 3000 && clock.now() > NOW + 6000) {
      const h = hm.get(), g = gm.get();
      assert.equal(g.track, h.track, `same track at ${(clock.now() - NOW) / 1000} s`);
      assert.ok(Math.abs(h.t - g.t) <= 0.5, `${Math.abs(h.t - g.t).toFixed(3)} s apart at ${(clock.now() - NOW) / 1000} s`);
      assert.equal(h.playing, g.playing);
    }
  }
  assert.equal(hm.get().track, 3, "the guest's track pick went to the host");
});

test("station: live, so only play / pause follow", () => {
  const clock = virtualClock(NOW);
  const { A, B } = relayPair(clock, 500);
  const mk = () => { let playing = false; const ls = new Set(); return { live: true, get: () => ({ t: 0, playing, rate: 1 }), play() { playing = true; ls.forEach((f) => f("state")); }, pause() { playing = false; ls.forEach((f) => f("state")); }, seek() { throw new Error("no seeking a live station"); }, setRate() { throw new Error("no speed on a live station"); }, onEvent(cb) { ls.add(cb); return () => ls.delete(cb); } }; };
  const hm = mk(), gm = mk();
  const item = listenItem(listenTarget(station));
  const host = startSync({ app: "music", item }, { channel: A, clock });
  syncMedia(host, hm, { clock, live: true });
  hm.play();
  const guest = joinSync(host.id, { app: "music", item }, { channel: B, clock });
  syncMedia(guest, gm, { clock, live: true });
  clock.advance(3000);
  assert.equal(gm.get().playing, true);
  hm.pause(); clock.advance(3000);
  assert.equal(gm.get().playing, false);
  gm.play(); clock.advance(3000);
  assert.equal(hm.get().playing, true, "the guest's play request reached the host");
  assert.equal(gm.get().playing, true);
});
