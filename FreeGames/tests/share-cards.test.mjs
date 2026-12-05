// FreeMessenger cards from FreeGames (lib/cards.js; core/README.md "Messenger integration"):
// every card of every game is valid, challenge routes come back unchanged through lib/safe.js
// linkOpts() (what playPage() reads), the same seed builds the same game, hostile names and
// values can't break a card or a route, and routes stay under core's 512-character cap.
//   node --test tests/share-cards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom } from "../../tools/fake-dom.mjs";

installFakeDom({ url: "https://example.test/FreeCore/FreeGames/" });

/* ------------------------------------------------- a fake canvas for create() */
function fakeG() {
  const store = { canvas: { width: 640, height: 480 } };
  const fn = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : fn), apply: () => fn });
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "measureText") return (s) => ({ width: String(s).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (k === "getImageData" || k === "createImageData") return (a, b, w, h) => { const W = Math.max(1, Math.min(2048, (typeof a === "object" ? a.width : w) | 0)), H = Math.max(1, Math.min(2048, (typeof a === "object" ? a.height : h) | 0)); return { data: new Uint8ClampedArray(4 * W * H), width: W, height: H }; };
      if (k === "getLineDash") return () => [];
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; }, transformPoint: (p) => p });
      if (k === "isPointInPath" || k === "isPointInStroke") return () => false;
      if (k === "createLinearGradient" || k === "createRadialGradient" || k === "createConicGradient" || k === "createPattern") return () => ({ addColorStop() {} });
      if (k === "then") return undefined;
      return fn;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
const mkCanvas = () => ({ width: 300, height: 150, style: {}, getContext: () => fakeG(), toDataURL: () => "data:,", getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }), addEventListener() {}, removeEventListener() {} });
const origCreate = document.createElement;
document.createElement = (t) => (String(t).toLowerCase() === "canvas" ? mkCanvas() : origCreate(t));
globalThis.OffscreenCanvas = class { constructor(w, h) { Object.assign(this, mkCanvas(), { width: w, height: h }); } };
globalThis.Path2D = class { addPath() {} moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} roundRect() {} arcTo() {} };
globalThis.Image = class { constructor() { this.complete = true; this.width = 1; this.height = 1; } set src(v) { this._src = v; } get src() { return this._src; } addEventListener() {} decode() { return Promise.resolve(); } };
globalThis.performance ||= { now: () => Date.now() };

const { validateCard, cleanRoute, CARD_LIMITS } = await import("../../core/messenger.js");
const { linkOpts } = await import("../lib/safe.js");
const { mulberry32 } = await import("../lib/rng.js");
const { palette } = await import("../lib/palette.js");
const { GAMES, byId } = await import("../games/index.js");
const C = await import("../lib/cards.js");

const SCORE = { high: 12345, low: 42, time: 95 };
const singleModes = (g) => (g.modes ? g.modes.filter((m) => (m.players || 1) === 1) : [null]);
const modeArg = (g, m) => (m && g.modes?.length > 1 ? m.id : undefined);
// What core's router hands playPage(): the query of the hash route as a plain object.
const queryOf = (route) => Object.fromEntries(new URLSearchParams(route.split("?")[1] || ""));
const pathOf = (route) => route.split("?")[0];
const valid = (card, what) => {
  assert.ok(card, what + ": no card");
  const v = validateCard(card);
  assert.ok(v, what + ": validateCard refused " + JSON.stringify(card));
  assert.deepEqual(v, card, what + ": validateCard changed it");
  assert.equal(v.app, "games");
  assert.ok(cleanRoute(v.route), what + ": route");
  assert.ok(v.route.length <= CARD_LIMITS.route, what + ": route too long");
  return v;
};

/* ------------------------------------------------------------------ cards */
test("90 canvas games plus the 3 DOM-based flashcard games are registered", () => { assert.equal(GAMES.filter((g) => !g.dom).length, 90); assert.equal(GAMES.filter((g) => g.dom).length, 3); });

test("every card of every game passes validateCard", () => {
  let n = 0;
  for (const g of GAMES) {
    valid(C.pickCard(g), g.id + " pick"); n++;
    const pc = valid(C.playCard(g, { seed: 1234567, diff: g.diffs ? 0 : undefined }), g.id + " play"); n++;
    assert.equal(pathOf(pc.route), "#/play/" + g.id);
    const inv = C.inviteCard(g);
    if (C.localMode(g)) { valid(inv, g.id + " invite"); n++; assert.equal(queryOf(inv.route).mode, C.localMode(g).id); }
    else assert.equal(inv, null, g.id + ": no one-device mode, no invite");
    if (!g.score || g.score === "none") { assert.equal(C.challengeCard(g, { seed: 1, score: 5 }), null, g.id + ": no score, no challenge"); continue; }
    assert.ok(singleModes(g).length, g.id + ": a scored game needs a 1-player mode to challenge in");
    for (const m of singleModes(g)) {
      for (let d = 0; d < (g.diffs?.length || 1); d++) {
        for (const daily of [false, true]) {
          const o = { seed: 3000000000 + d, diff: g.diffs ? d : undefined, mode: modeArg(g, m), daily, score: SCORE[g.score], from: "Robin Example" };
          const c = valid(C.challengeCard(g, o), `${g.id} challenge ${m?.id} ${d} ${daily}`); n++;
          assert.equal(c.kind, "challenge");
          assert.equal(c.title, `Beat my ${g.name} ${g.score === "time" ? "time" : "score"}`);
          assert.ok(c.subtitle.startsWith(g.score === "time" ? "1:35" : g.score === "low" ? "42" : "12,345") || c.subtitle.startsWith("12"), c.subtitle);
          assert.deepEqual(c.data, { score: SCORE[g.score] });
          for (const beaten of [true, false]) {
            const r = valid(C.resultCard(g, { ...o, beat: SCORE[g.score] + 1, beaten }), `${g.id} result`); n++;
            assert.equal(r.kind, "result");
            assert.equal(r.data.beaten, beaten);
          }
          valid(C.resultCard(g, { ...o, score: null, beat: 7 }), `${g.id} result without a value`); n++;
        }
      }
    }
  }
  valid(C.partyCard(), "party"); n++;
  assert.equal(C.partyCard().route, "#/party");
  assert.ok(n > 900, "cards checked: " + n);
});

test("challenge and reply routes round-trip through linkOpts", () => {
  for (const g of GAMES) {
    if (!g.score || g.score === "none") continue;
    for (const m of singleModes(g)) {
      for (const daily of [false, true]) {
        const diff = g.diffs ? g.diffs.length - 1 : undefined, seed = 0xffffffff;
        const c = C.challengeCard(g, { seed, diff, mode: modeArg(g, m), daily, score: SCORE[g.score], from: "Robin Example" });
        assert.equal(pathOf(c.route), "#/play/" + g.id);
        const o = linkOpts(g, queryOf(c.route));
        assert.equal(o.seed, seed, g.id);
        assert.equal(o.diff, diff, g.id);
        assert.equal(o.mode, modeArg(g, m), g.id);
        assert.equal(o.beat, SCORE[g.score], g.id);
        assert.equal(o.from, "Robin", g.id + ": first name only");
        assert.equal(o.daily, daily || m?.id === "daily", g.id);
        assert.equal(o.resume, false);
        // the reply challenges back with my value, on the same game
        const r = C.resultCard(g, { seed, diff, mode: modeArg(g, m), daily, score: 77, beat: SCORE[g.score], beaten: false, from: "Player 2" });
        const ro = linkOpts(g, queryOf(r.route));
        assert.equal(ro.seed, seed); assert.equal(ro.beat, 77); assert.equal(ro.from, "A friend"); assert.equal(ro.diff, diff);
      }
    }
    const inv = C.inviteCard(g);
    if (inv) assert.equal(linkOpts(g, queryOf(inv.route)).mode, C.localMode(g).id);
  }
  // linkOpts keeps the decimals a card writes
  const g = byId.cascade;
  for (const v of [0, -5, 1.5, 0.1 + 0.2, 123456.654321, 1e12, -1e12]) {
    const c = C.challengeCard(g, { seed: 9, diff: 1, score: v, from: "Al" });
    assert.ok(c, String(v));
    assert.equal(linkOpts(g, queryOf(c.route)).beat, Math.round(v * 1e6) / 1e6, String(v));
  }
});

test("invites are only for turn-based one-device modes", () => {
  for (const g of GAMES) {
    const m = C.localMode(g);
    if (!m) continue;
    assert.ok(m.players > 1 && !m.split, g.id);
  }
  // split-screen realtime versus games get no invite card
  for (const id of ["glowworm", "rally", "paddle", "trails", "rink", "tanks"]) assert.equal(C.inviteCard(byId[id]), null, id);
  for (const id of ["chess", "go", "checkers", "letterdash", "doodle", "putt"]) assert.ok(C.inviteCard(byId[id]), id);
});

/* ------------------------------------------------------ same seed, same game */
// A few games with seeded set-ups: the runner gives create() ctx.rng = mulberry32(seed), so the
// friend opening the card's route starts from exactly the same position.
// (Games that start from fixed levels or keep their board out of serialize() aren't in the sample.)
const SAMPLE = ["sudoku", "sapper", "slider", "lumen", "klondike", "spider", "rungs", "thread", "temple", "pixel", "inkwell", "jigsaw", "bloom", "waterworks", "opencell", "delve"].filter((id) => byId[id]);
function makeCtx(meta, seed) {
  const mode = singleModes(meta)[0]?.id || "solo";
  const ctx = {
    meta, mode, modeDef: meta.modes?.find((m) => m.id === mode) || { id: mode, players: 1 }, players: 1,
    diff: meta.diffs ? 1 : 0, diffName: meta.diffs ? meta.diffs[1] : "", daily: false, seed, rng: mulberry32(seed), lowFx: true,
    colors: { bg: "#000000", panel: "#111111", panel2: "#222222", text: "#ffffff", muted: "#999999", line: "#333333", accent: "#e5484d" },
    time: 0, g: fakeG(), canvas: mkCanvas(), music: { start() {}, stop() {} },
    pal: palette("standard"), opt: (k) => { const d = (meta.settings || []).find((s) => s.id === k); return d ? (d.def !== undefined ? d.def : d.options?.[0]?.[0]) : undefined; },
    lefty: false, bigUI: false, tv: false, profile: "Player 1", beat: 100, names: ["A", "B", "C", "D", "E", "F"],
    celebrate() {}, announce() {}, reducedMotion: true, ghost: { load: async () => null, save: async () => {} },
    W: 480, H: 640, held: () => false, hud() {}, sfx() {}, haptic() {}, dirty() {}, save() {}, end() {}, badge: () => null, toast() {},
    later: () => 0, paused: () => false, over: () => false, restart() {}, resetClock() {},
  };
  return ctx;
}
async function initial(meta, seed) {
  const def = (await meta.load()).default;
  const ctx = makeCtx(meta, seed);
  const s = typeof def.size === "function" ? def.size(0.6, ctx) : def.size || [480, 640];
  ctx.W = s[0]; ctx.H = s[1];
  const inst = def.create(ctx, null);
  try { return typeof inst.serialize === "function" ? JSON.stringify(inst.serialize()) : null; } finally { try { inst.destroy && inst.destroy(); } catch {} }
}

test("the same seed gives the same starting game (sample of games)", async () => {
  let checked = 0;
  for (const id of SAMPLE) {
    const g = byId[id];
    const o = { seed: 2468013579, diff: g.diffs ? 1 : undefined, score: SCORE[g.score] || 1, from: "Al" };
    const route = (g.score && g.score !== "none" ? C.challengeCard(g, o) : C.playCard(g, o)).route;
    const seed = linkOpts(g, queryOf(route)).seed;
    assert.equal(seed, 2468013579);
    const a = await initial(g, seed), b = await initial(g, seed);
    if (a == null) continue;
    assert.equal(a, b, id + ": same seed, different start");
    const other = await initial(g, (seed + 7919) >>> 0);
    assert.notEqual(a, other, id + ": the seed should change the start");
    checked++;
  }
  assert.ok(checked >= 12, "games checked: " + checked);
});

/* ------------------------------------------------------------ hostile input */
const BS = String.fromCharCode(92);
const HOSTILE_NAMES = [
  "<img src=x onerror=alert(1)>", "javascript:alert(1)", "JaVa\tScRiPt:alert(1)", "data:text/html,<b>x</b>", "vbscript:x", "file:///etc/passwd",
  "https://evil.example/", "//evil.example", BS + BS + "evil" + BS + "x", "a\u202eevil\u202c", "\u200b\u200d\u2060\ufeff", "\u0000\u0007\n\r\t", "%00%0a%E0%A4%A",
  "&beat=1&seed=2", "?daily=1#/x", "x".repeat(5000), "\ud83d\ude00".repeat(40), "\ud83d" + "abc" + "\ude00", "Ab\ud83d", "\u540d\u524d".repeat(30), "  ", "", "../../FreeMessenger/",
  "constructor", "__proto__", 42, null, undefined, {}, ["a"],
];
test("hostile names can't break a card, its route or the banner text", () => {
  const g = byId.cascade;
  for (const from of HOSTILE_NAMES) {
    const c = C.challengeCard(g, { seed: 77, diff: 1, score: 500, from });
    const v = valid(c, "from " + JSON.stringify(String(from)).slice(0, 40));
    const q = queryOf(v.route);
    assert.deepEqual(Object.keys(q).sort(), ["beat", "diff", "from", "seed"], "no extra parameters from a name");
    const o = linkOpts(g, q);
    assert.equal(o.seed, 77); assert.equal(o.beat, 500); assert.equal(o.diff, 1);
    assert.ok(typeof o.from === "string" && o.from.length > 0 && Array.from(o.from).length <= C.FROM_MAX, "from capped");
    assert.doesNotMatch(o.from, /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff:]/);
    assert.ok(!o.from.includes(BS));
    assert.equal(o.from.isWellFormed ? o.from.isWellFormed() : true, true, "no half emoji");
    // the reply card too
    valid(C.resultCard(g, { seed: 77, diff: 1, score: 600, beat: 500, beaten: true, from }), "reply from " + String(from).slice(0, 20));
  }
  // what the receiving side shows comes from linkOpts() + cleanFrom(): text only, ≤ 24 characters
  for (const from of HOSTILE_NAMES) {
    if (typeof from !== "string") continue;
    const shown = C.cleanFrom(linkOpts(g, { beat: "10", from }).from || "");
    assert.ok(Array.from(shown).length <= 24);
    assert.doesNotMatch(shown, /[\u0000-\u001f\u202a-\u202e:]/);
  }
  assert.equal(C.friendName("Player 3"), "A friend");
  assert.equal(C.friendName("  ada   lovelace "), "ada");
  assert.equal(C.friendName(""), "A friend");
  assert.equal(C.friendName(null), "A friend");
});

test("hostile scores give no card; hostile beat / from in a link are dropped", () => {
  const g = byId.cascade;
  for (const score of [NaN, Infinity, -Infinity, 1e13, -1e13, 1e21, "123", null, undefined, {}, [5], true])
    assert.equal(C.challengeCard(g, { seed: 1, diff: 1, score, from: "Al" }), null, String(score));
  for (const seed of [-1, 2 ** 32, 1.5, "7", null, NaN]) assert.equal(C.challengeCard(g, { seed, diff: 1, score: 5 }), null, "seed " + seed);
  assert.equal(C.challengeCard(byId.chess, { seed: 1, score: 5 }), null, "no challenge for an unscored game");
  // a tiny value rounds to 0 rather than writing "1e-7"
  assert.equal(linkOpts(g, queryOf(C.challengeCard(g, { seed: 1, diff: 1, score: 1e-7 }).route)).beat, 0);
  // incoming links with hostile beat values: no beat, and then no "from" either
  for (const beat of ["1e5", "0x10", "12abc", " 12", "Infinity", "NaN", "1".repeat(16), "1.1234567", "--1", "1e400", ""]) {
    const o = linkOpts(g, { seed: "5", beat, from: "Mallory" });
    assert.equal(o.beat, undefined, beat);
    assert.equal(o.from, undefined, beat);
  }
  // diff / seed / mode outside the game are dropped
  const o = linkOpts(g, { seed: "99999999999", diff: "7", mode: "evil", beat: "5", from: "x" });
  assert.equal(o.seed, undefined); assert.equal(o.diff, undefined); assert.equal(o.mode, undefined); assert.equal(o.beat, 5);
});

test("routes stay under 512 characters at their longest", () => {
  const longest = (a) => a.reduce((x, y) => (Array.from(y).length > Array.from(x).length ? y : x), "");
  const names = ["\ud83d\udc69\u200d\ud83d\udc69\u200d\ud83d\udc67".repeat(10), "\u{10ffff}".repeat(40), "\u540d".repeat(60), "%".repeat(60), "+&=?/#".repeat(10)];
  let max = 0;
  for (const g of GAMES) {
    if (!g.score || g.score === "none") continue;
    const modeId = longest((g.modes || []).filter((m) => (m.players || 1) === 1).map((m) => m.id));
    for (const from of names) {
      const o = { seed: 0xffffffff, diff: g.diffs ? g.diffs.length - 1 : undefined, mode: modeId || undefined, daily: true, score: -999999999999.999, beat: -999999999999.999, from };
      for (const c of [C.challengeCard(g, o), C.resultCard(g, { ...o, beaten: true })]) {
        valid(c, g.id + " long");
        max = Math.max(max, c.route.length);
        assert.ok(JSON.stringify(c).length <= CARD_LIMITS.json);
      }
    }
  }
  assert.ok(max <= 512 && max > 100, "longest route " + max);
});

/* -------------------------------------------------------------- pick mode */
test("pick mode: sendCard hands the card back to FreeMessenger (and only with a valid pid)", async () => {
  const fd = globalThis.__fakeDom;
  const got = [];
  const RealBC = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class { constructor(name) { this.name = name; } postMessage(m) { if (this.name === "fc-pick") got.push(structuredClone(m)); } close() {} };
  // core needs a 16–64 character pid: a short one doesn't enter pick mode
  history.replaceState(null, "", "/FreeCore/FreeGames/?pick=1&return=messenger&pid=test123#/");
  assert.equal(C.picking(), false);
  assert.equal(C.sendLabel("Challenge a friend"), "Challenge a friend");
  history.replaceState(null, "", "/FreeCore/FreeGames/?pick=1&return=messenger&pid=test123test123ab#/");
  assert.equal(C.picking(), true);
  assert.equal(fd.location.search, "", "pick parameters are removed from the address");
  assert.equal(C.sendLabel("Challenge a friend"), "Send to chat");
  assert.equal(C.sendCard(null), false);
  const card = C.pickCard(byId.go);
  assert.equal(card.title, "Let's play Go");
  assert.equal(C.sendCard(card), true);
  globalThis.BroadcastChannel = RealBC;
  assert.equal(got.length, 1);
  assert.equal(got[0].type, "fc-pick");
  assert.equal(got[0].id, "test123test123ab");
  assert.deepEqual(got[0].card, card);
  assert.equal(C.picking(), false, "pick mode ends after one card");
  await new Promise((r) => setTimeout(r, 450)); // core's fallback navigation timer
});

test("the runner and app wire the cards in", async () => {
  const { readFileSync } = await import("node:fs");
  const runner = readFileSync(new URL("../lib/runner.js", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const pages = readFileSync(new URL("../pages.js", import.meta.url), "utf8");
  for (const s of ['"Challenge a friend"', '"Send result back"', '"Invite to play"', "challengeCard(", "resultCard(", "Can you beat it?"]) assert.ok(runner.includes(s), "runner: " + s);
  for (const s of ["pickCard(", '"Send to chat"', "games:party-invite", "games:send-game", "games:invite", "dailySeed(id)"]) assert.ok(app.includes(s), "app: " + s);
  assert.ok(pages.includes("partyCard()"));
  // the banner is plain text (h() children), never html
  const banner = runner.slice(runner.indexOf("const challengeText"), runner.indexOf("stage.append(banner)"));
  assert.doesNotMatch(banner.replace(/html: icon\("close"\)/, ""), /html:|innerHTML/);
});
