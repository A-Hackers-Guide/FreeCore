// Play together in a chat, FreeGames side (lib/together.js, lib/together-ui.js, lib/cards.js):
// every game's adapter plays legal games to the end with positions that encode / decode
// exactly; hostile positions and moves are refused; the invite card is valid and its route is
// what the page reads; the page asks before joining and draws a board; sw.js precaches it.
// The protocol between two devices is in tools/test-games-sync.test.mjs.
//   node --test tests/together.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installFakeDom } from "../../tools/fake-dom.mjs";

installFakeDom({ url: "https://example.test/FreeCore/FreeGames/" });
const { RULES, TOGETHER_GAMES, Match, hash32 } = await import("../lib/together.js");
const { togetherCard } = await import("../lib/cards.js");
const { validateCard, GAME_IDS, GAME_LIMITS } = await import("../../core/messenger.js");
const { GAMES, byId } = await import("../games/index.js");

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("the games: the same list in core and FreeGames, all turn-based two-player board games", () => {
  assert.deepEqual([...TOGETHER_GAMES], [...GAME_IDS]);
  for (const id of TOGETHER_GAMES) {
    const g = byId[id];
    assert.ok(g, id);
    assert.equal(g.cat, "board");
    assert.ok(g.modes.some((m) => m.id === "pvp" && m.players === 2 && !m.split), id + " has a one-device two-player mode");
  }
});

for (const id of TOGETHER_GAMES) {
  test(`${RULES[id].name}: 200 random games to the end; every position round-trips and fits a message`, () => {
    const R = RULES[id], r = rng(id.length * 7);
    const results = { 0: 0, 1: 0, draw: 0 };
    for (let g = 0; g < 200; g++) {
      let s = R.init(), n = 0;
      assert.equal(R.turn(s), 0, "the first side moves first");
      while (!R.result(s)) {
        const ms = R.moves(s);
        assert.ok(ms.length, "a side to move always has a move");
        for (const mv of ms) assert.match(mv, /^[0-9a-z]{1,3}(\.[0-9a-z]{1,3}){0,15}$/);
        const mv = ms[Math.floor(r() * ms.length)];
        const next = R.play(s, mv);
        assert.ok(next, mv);
        assert.notEqual(next, s);
        s = next; n++;
        const e = R.encode(s);
        assert.ok(e.length <= GAME_LIMITS.st && /^[0-9a-z,.:]+$/.test(e), e);
        assert.equal(R.encode(R.decode(e)), e);
        assert.ok(n < 1000);
      }
      const res = R.result(s);
      assert.deepEqual(R.moves(s), [], "no moves once it's over");
      assert.equal(R.play(s, R.moves(R.init())[0]), null);
      results[res.winner == null ? "draw" : res.winner]++;
      assert.equal(typeof res.text, "string");
    }
    assert.ok(results[0] > 0 && results[1] > 0, JSON.stringify(results));
  });
}

test("hostile moves and positions are refused, never thrown", () => {
  const bad = ["", "-1", "64", "99", "x", "1.1", "3 ", " 3", "0x1", "1e1", "__proto__", "constructor", "1.2.3", "07.0", "63.63", "0.0.0.0.0.0.0.0.0.0.0.0.0.0", null, undefined, 3, {}, [], "9".repeat(50)];
  for (const id of TOGETHER_GAMES) {
    const R = RULES[id], s = R.init();
    const legal = new Set(R.moves(s));
    for (const mv of bad) if (!legal.has(mv)) assert.doesNotThrow(() => assert.equal(R.play(s, mv), null, `${id} ${mv}`));
    for (const st of [null, "", "x", R.encode(s) + "0", R.encode(s).replace(/:(\d)(:|$)/, ":2$2"), R.encode(s).replace(/\d/, "9"), "0".repeat(700), "__proto__", 42, {}])
      assert.doesNotThrow(() => assert.equal(R.decode(st), null, `${id} ${String(st).slice(0, 40)}`));
  }
  // Positions that look right but can't happen.
  assert.equal(RULES.fourup.decode("1" + "0".repeat(41) + ":0"), null, "Violet one ahead, but Violet to move");
  assert.equal(RULES.fourup.decode("01" + "0".repeat(40) + ":1"), null, "a floating token");
  assert.equal(RULES.checkers.decode("1" + "0".repeat(63) + ":0:0"), null, "a piece on a light square");
  assert.equal(RULES.checkers.decode("0" + "1" + "0".repeat(62) + ":0:0"), null, "an uncrowned man on the far row");
  assert.equal(RULES.checkers.decode(RULES.checkers.encode(RULES.checkers.init()).replace(/:0$/, ":81")), null);
  assert.equal(RULES.mancala.decode("5.4.4.4.4.4.0.4.4.4.4.4.4.0:0"), null, "49 seeds");
  assert.equal(RULES.flipside.decode("0".repeat(64) + ":0"), null, "an empty board");
});

test("Match: alone it refuses out-of-turn and illegal moves and counts", () => {
  const sent = [];
  const m = new Match({ game: "fourup", role: "guest", first: "host", send: (t, f) => sent.push([t, f]) });
  assert.equal(m.mySide, 1);
  assert.equal(m.myTurn, false);
  assert.equal(m.move("3").ok, false);
  const h = new Match({ game: "fourup", role: "host", first: "host", send: (t, f) => sent.push([t, f]) });
  assert.equal(h.move("9").ok, false);
  assert.equal(h.move("3").ok, true);
  assert.deepEqual(sent.at(-1), ["move", { r: 0, n: 0, mv: "3", h: h.hash }]);
  assert.equal(h.n, 1);
  assert.equal(h.myTurn, false);
  assert.throws(() => new Match({ game: "chess", role: "host" }));
  assert.throws(() => new Match({ game: "fourup", role: "referee" }));
  assert.throws(() => new Match({ game: "fourup", role: "host", st: "junk", n: 3 }));
  assert.match(hash32("x"), /^[0-9a-f]{8}$/);
});

test("the invite card: valid, live, and its route is the together page", () => {
  const sid = "AbCdEfGhIjKlMnOpQrStUv";
  for (const id of TOGETHER_GAMES) for (const first of ["host", "guest"]) {
    const c = togetherCard(byId[id], { sid, first });
    assert.deepEqual(validateCard(c), c);
    assert.equal(c.kind, "play");
    assert.equal(c.route, `#/together/${id}?sync=${sid}&first=${first}`);
    assert.deepEqual(c.data, { sync: sid, live: true, game: id, first });
  }
  for (const bad of [{ sid: "short" }, { sid: "AbCdEfGh/jKlMnOpQrStUv" }, { sid, first: "both" }, {}]) assert.equal(togetherCard(byId.fourup, bad), null);
  assert.equal(togetherCard(null, { sid }), null);
});

test("the page: a friend's card asks before joining; Join draws the board; End ends it", async () => {
  const ui = await import("../lib/together-ui.js");
  const meta = byId.fourup;
  assert.equal(ui.canPlayTogether(meta), true);
  assert.equal(ui.canPlayTogether(byId.chess), false);
  const sid = "AbCdEfGhIjKlMnOpQrStUv";
  const bad = ui.togetherPage(meta, { sync: "nope" });
  assert.match(bad.textContent, /doesn't work/);
  const page = ui.togetherPage(meta, { sync: sid, first: "guest" });
  document.body.append(page);
  assert.match(page.textContent, /Play Four Up with your friend\?/);
  assert.match(page.textContent, /You move first/);
  assert.equal(ui.activeTogether(), null, "nothing joined before Join");
  const join = page.querySelector(".fg-tg-joinbtn");
  join.click();
  const a = ui.activeTogether();
  assert.ok(a);
  assert.equal(a.session.role, "guest");
  assert.equal(a.session.id, sid);
  const board = document.querySelector(".fg-tg-board.fg-tg-fourup");
  assert.ok(board, "the board is drawn");
  assert.equal(board.children.length, 7);
  assert.ok(sessionStorage.getItem("freegames.together"), "kept for a reload of this tab");
  assert.ok(document.querySelector(".fg-tg-bar"), "the status bar is up");
  a.session.end();
  assert.equal(ui.activeTogether(), null);
  assert.equal(sessionStorage.getItem("freegames.together"), null, "End forgets it");
  assert.equal(document.querySelector(".fg-tg-bar"), null);
});

test("sw.js precaches the new files", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["lib/together.js", "lib/together-ui.js"]) assert.ok(sw.includes(`"${f}"`), f);
  assert.ok(Number(sw.match(/version:\s*(\d+)/)[1]) >= 12);
  void GAMES;
});
