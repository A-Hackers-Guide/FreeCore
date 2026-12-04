// Watch together in a chat, live (livesync.js, cards.js liveWatchCard /
// liveItem): only public catalogue videos the profile may use become live
// cards, the card's route carries a valid session id that the watch page
// reads back, item ids fit the sync schema, and the player adapter keeps two
// players in step through core's syncMedia (fake relay, virtual clock).
// Run: node --test tests/livesync.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { installFakeDom } from "../../tools/fake-dom.mjs";
installFakeDom({ url: "https://a-hackers-guide.github.io/FreeCore/FreeVideo/" });
const { validateCard, validateSync, syncIdFrom, startSync, joinSync, syncMedia } = await import("../../core/messenger.js");
const { liveWatchCard, liveItem, CARD_SOURCES } = await import("../cards.js");
const { routeSource } = await import("../allow.js");
const { videoMedia } = await import("../livesync.js");

const SID = "Zx9_-aBcDeFgHiJkLmNoPq";
const NOW = 1_765_000_000_000;
const info = { source: "archive", id: "night_of_the_living_dead", title: "Night of the Living Dead", sub: "1968" };

test("a live card: valid, kind watch, ?sync= and ?t= in the route, data.sync for the messenger", () => {
  const c = liveWatchCard(info, SID, 754.6);
  assert.ok(c);
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.kind, "watch");
  assert.equal(c.route, `#/watch/archive/night_of_the_living_dead?t=754&sync=${SID}`);
  assert.deepEqual(c.data, { sync: SID, live: true });
  assert.equal(syncIdFrom(c.route), SID);
  assert.equal(routeSource(c.route), "archive");
  const ep = liveWatchCard({ ...info, ep: "part 2/ep&1" }, SID, 0);
  assert.match(ep.route, /\?ep=part%202%2Fep%261&t=0&sync=/);
  for (const source of CARD_SOURCES) assert.ok(liveWatchCard({ ...info, source }, SID, 0), source);
});

test("never for files on this device, the media server, pasted links or live channels; profile limits respected", () => {
  for (const source of ["local", "jellyfin", "stream", "channel", "", "javascript"]) assert.equal(liveWatchCard({ ...info, source }, SID, 0), null, source);
  assert.equal(liveWatchCard(info, SID, 0, { sources: ["nasa"] }), null, "a profile limited to NASA can't share the Archive");
  assert.ok(liveWatchCard({ ...info, source: "nasa" }, SID, 0, { sources: ["nasa"] }));
  for (const bad of ["", "short", SID + "!", "x".repeat(40), null, 5]) assert.equal(liveWatchCard(info, bad, 0), null);
});

test("item ids are stable, fit the sync schema, and long ids fold into a hash", () => {
  const a = liveItem(info);
  assert.equal(a, "archive/night_of_the_living_dead");
  assert.equal(liveItem({ ...info }), a);
  assert.notEqual(liveItem({ ...info, ep: "2" }), a);
  const long = liveItem({ ...info, id: "ü".repeat(150) });
  assert.ok(long.length <= 200 && /^archive\/h[0-9a-z]+-\d+$/.test(long), long);
  assert.notEqual(long, liveItem({ ...info, id: "ü".repeat(149) + "x" }));
  assert.equal(liveItem({ ...info, source: "local" }), "");
  for (const it of [a, long, liveItem({ ...info, id: "Ünïcödé 東京 😀.ogv", source: "commons" })]) {
    const s = startSync({ app: "video", item: it }, { channel: () => ({ postMessage() {}, close() {} }), clock: { now: () => NOW, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {} } });
    assert.ok(validateSync({ v: 1, type: "hello", sid: s.id, app: "video", from: "abcdefgh", seq: 1, at: NOW, item: it }), it);
    s.end();
  }
});

/* ---------------------------------------- the player adapter, end to end */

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
// A FreeVideo Player look-alike around a fake <video> (EventTarget).
function fakePlayer(clock, err = 0) {
  const ls = new Map();
  const v = { addEventListener: (t, f) => (ls.get(t) || ls.set(t, new Set()).get(t)).add(f), removeEventListener: (t, f) => ls.get(t) && ls.get(t).delete(f) };
  let base = 0, anchor = clock.now(), rate = 1;
  v.paused = true; v.ended = false; v.readyState = 4; v.duration = 900;
  const pos = () => (v.paused ? base : base + (clock.now() - anchor) / 1000 * rate * (1 + err));
  const fire = (type) => clock.setTimeout(() => { for (const f of ls.get(type) || []) f({ type }); }, 0);
  Object.defineProperty(v, "currentTime", { get: pos, set: (t) => { base = t; anchor = clock.now(); fire("seeking"); } });
  Object.defineProperty(v, "playbackRate", { get: () => rate, set: (r) => { base = pos(); anchor = clock.now(); rate = r; fire("ratechange"); } });
  return {
    v, get time() { return v.currentTime; }, get duration() { return v.duration; },
    play() { if (!v.paused) return Promise.resolve(); base = pos(); anchor = clock.now(); v.paused = false; fire("play"); return Promise.resolve(); },
    pause() { if (v.paused) return; base = pos(); v.paused = true; fire("pause"); },
    seekTo(t) { v.currentTime = Math.max(0, Math.min(t, v.duration - 0.25)); },
  };
}
function groups(clock, jitter) {
  const mk = () => { const set = new Set(); return (name) => { const c = { name, onmessage: null, postMessage(d) { for (const o of set) if (o !== c && o.name === name) clock.setTimeout(() => o.onmessage && o.onmessage({ data: structuredClone(d) }), 0); }, close() { set.delete(c); } }; set.add(c); return c; }; };
  const A = mk(), B = mk();
  // The two messenger tabs: answer hellos, relay everything both ways with delay.
  let r = 42;
  const delay = () => { r = (r * 1103515245 + 12345) % 2147483648; return r % jitter; };
  const relay = (from, to) => { const bc = from("fc-sync"), out = to("fc-sync"); bc.onmessage = (e) => { const m = validateSync(e.data, { now: clock.now() }); if (!m) return; if (m.type === "hello" || m.type === "join") bc.postMessage({ v: 1, type: "relay", sid: m.sid, app: m.app, status: "ready" }); clock.setTimeout(() => out.postMessage(m), delay()); }; };
  relay(A, B); relay(B, A);
  return { A, B };
}

test("videoMedia + syncMedia: two players stay within 0.5 s through play, pause, seek and speed", () => {
  const clock = virtualClock(NOW);
  const { A, B } = groups(clock, 500);
  const hp = fakePlayer(clock, 0.002), gp = fakePlayer(clock, -0.003);
  const host = startSync({ app: "video", item: liveItem(info) }, { channel: A, clock });
  syncMedia(host, videoMedia(hp), { clock });
  hp.seekTo(100); hp.play();
  clock.advance(3000);
  const guest = joinSync(host.id, { app: "video", item: liveItem(info) }, { channel: B, clock });
  syncMedia(guest, videoMedia(gp), { clock });
  const steps = [[8, () => hp.pause()], [11, () => hp.play()], [15, () => hp.seekTo(400)], [20, () => { hp.v.playbackRate = 1.25; }], [27, () => gp.pause()], [31, () => gp.play()], [36, () => { gp.v.currentTime = 50; }], [44, () => { hp.v.playbackRate = 1; }]];
  let last = NOW, worst = 0;
  while (clock.now() < NOW + 55000) {
    while (steps.length && NOW + steps[0][0] * 1000 <= clock.now()) { steps.shift()[1](); last = clock.now(); }
    clock.advance(100);
    if (clock.now() - last >= 3000 && clock.now() > NOW + 8000) {
      const d = Math.abs(hp.time - gp.time);
      worst = Math.max(worst, d);
      assert.ok(d <= 0.5, `${d.toFixed(3)} s apart at ${(clock.now() - NOW) / 1000} s`);
      assert.equal(hp.v.paused, gp.v.paused);
    }
  }
  assert.ok(hp.time > 68 && hp.time < 74, `the guest's seek request moved the host (${hp.time.toFixed(1)})`);
  assert.equal(guest.status, "live");
  console.log(`  worst steady-state gap ${worst.toFixed(3)} s`);
});
