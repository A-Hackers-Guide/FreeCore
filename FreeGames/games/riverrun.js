// Riverrun — backgammon rules on a river-stone board. vs computer or hot-seat,
// single games or matches, optional doubling cube.
import { BAR, OFF, newPosition, clonePos, sequences, nextMoves, remaining, applyMove, pips, winnerOf, resultKind, evaluate, chooseSequence, shouldDouble, shouldTake, ownAt } from "../logic/riverrun.js";
import { text, rr, fillRR, circle, shade, alpha, particles, focusRing, ease, lerp, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
// Canonical (landscape) board geometry. Portrait draws the same board rotated 90°.
const P = 70, BARW = 64, TRAY = 78, F = 18, D = 62, MID = 64;
const FIELDW = F * 2 + 12 * P + BARW, BW = FIELDW + TRAY, BH = 720;
const PL = (BH - 2 * F - MID) / 2;
const BARX = F + 6 * P + BARW / 2;
const STONE = [
  { name: "Pale", hi: "#fbf7ee", mid: "#e2d9c6", lo: "#a99d86", rim: "#7d725f", ink: "#5b4f3e" },
  { name: "Slate", hi: "#6f7f8c", mid: "#3c4852", lo: "#1b2227", rim: "#0d1114", ink: "#cfe3f0" },
];
const POINT_COL = [["#d79a55", "#a8682e"], ["#5aa58c", "#2f6f5c"]];

export default {
  size: (aspect) => (aspect >= 1.15 ? [1280, 780] : [760, Math.round(Math.min(1720, Math.max(1320, 760 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): checker counts drive the move generation.
  validate(s) {
    const pos = (p) => V.obj(p) && V.ints(p.pts, 24, -15, 15) && V.ints(p.bar, 2, 0, 15) && V.ints(p.off, 2, 0, 15);
    const m = s.match;
    return pos(s.pos) && (s.turnStart == null || pos(s.turnStart)) && V.int(s.turn, 0, 1) && (s.dice == null || (V.ints(s.dice, null, 1, 6) && s.dice.length <= 4))
      && V.obj(m) && V.int(m.target, 1, 99) && V.ints(m.score, 2, 0, 999) && V.arr(s.played ?? [], 0, 8) && V.arr(s.lastMoves ?? [], 0, 8)
      && (s.cube == null || (V.obj(s.cube) && V.int(s.cube.value, 1, 64) && V.int(s.cube.owner, -1, 1))) && V.int(s.firstMoves ?? 0, 0, 1e4);
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const ai = ctx.mode !== "pvp";
    const level = ctx.diff ?? 1;
    const cubeOn = String(ctx.opt("cube") ?? "off") === "on";
    const target = Math.max(1, Number(ctx.opt("match") ?? 1) || 1);
    const NAME = ai ? ["You", "Computer"] : ["Pale", "Slate"];
    const fx = particles(ctx.lowFx ? 60 : 260);

    // board placement
    const OX = wide ? 20 : Math.round((W - BH) / 2);
    const stripH = wide ? 0 : 128, btnH = wide ? 0 : 150;
    const OY = wide ? Math.round((H - BH) / 2) : Math.round(stripH + Math.max(6, (H - stripH - btnH - BW) / 2));
    const toScreen = (bx, by) => (wide ? [OX + bx, OY + by] : [OX + BH - by, OY + bx]);
    const toBoard = (sx, sy) => (wide ? [sx - OX, sy - OY] : [sy - OY, BH - (sx - OX)]);

    /* ------------------------------------------------------------ state */
    let match = { target, score: [0, 0], game: 1, crawford: false };
    let pos, turn, dice, phase, cube, turnStart, seqs, played, sel = null, lastMoves = [], offer = null, between = null;
    let rollAnim = null, anims = [], hint = true, msg = "", thinking = false, busy = false, firstMoves = 0, openDice = null;
    const cursor = { id: null, visible: false };

    function newGame() {
      pos = newPosition(); turn = 0; dice = null; cube = { value: 1, owner: -1 };
      turnStart = clonePos(pos); seqs = []; played = []; sel = null; lastMoves = []; offer = null; between = null;
      phase = "open"; openDice = null;
    }
    if (saved && saved.pos) {
      match = saved.match; pos = saved.pos; turn = saved.turn; dice = saved.dice; cube = saved.cube; turnStart = saved.turnStart || clonePos(pos);
      played = []; lastMoves = saved.lastMoves || []; offer = saved.offer || null; between = saved.between || null; phase = saved.phase; firstMoves = saved.firstMoves || 0;
      hint = firstMoves < 3;
      if (phase === "move" && dice) {
        pos = clonePos(turnStart); seqs = sequences(pos, turn, dice);
        for (const m of saved.played || []) { const nm = nextMoves(seqs, played).find((x) => x.from === m.from && x.to === m.to && x.die === m.die); if (!nm) break; played.push(nm); pos = applyMove(pos, turn, nm); }
      } else if (phase === "roll") phase = "pre";
      if (phase === "open") openDice = null;
    } else newGame();

    const human = (p) => !ai || p === 0;
    const maxLen = () => (seqs.length ? seqs[0].moves.length : 0);
    const turnDone = () => phase === "move" && played.length >= maxLen();
    const legalNow = () => (phase === "move" && human(turn) && !busy ? nextMoves(seqs, played) : []);
    const canDouble = (p) => cubeOn && !match.crawford && (cube.owner === -1 || cube.owner === p) && match.score[p] + cube.value < match.target + 32 && cube.value < 64;

    function hud() {
      const o = {};
      o.Turn = phase === "between" ? "—" : thinking ? "Thinking…" : NAME[turn];
      if (wide) o.Pips = `${pips(pos, 0)}–${pips(pos, 1)}`;
      if (match.target > 1) o.Match = `${match.score[0]}–${match.score[1]} / ${match.target}`;
      ctx.hud(o);
    }
    function save() { ctx.save(); }

    /* ------------------------------------------------------- geometry */
    const colOf = (i) => (i <= 11 ? 11 - i : i - 12);
    const colX = (c) => F + c * P + (c >= 6 ? BARW : 0);
    const isTop = (i) => i >= 12;
    function stackPos(i, k, n) {
      const sp = n <= 5 ? D : Math.max(18, (PL - D) / (n - 1));
      const cx = colX(colOf(i)) + P / 2;
      return isTop(i) ? [cx, F + D / 2 + k * sp] : [cx, BH - F - D / 2 - k * sp];
    }
    function barPos(p, k, n) {
      const room = BH / 2 - F - D * 0.75 - D / 2;
      const sp = n <= 1 ? D : Math.min(D, room / (n - 1));
      return p === 0 ? [BARX, BH / 2 - D * 0.75 - k * sp] : [BARX, BH / 2 + D * 0.75 + k * sp];
    }
    const offRect = (p, k) => [FIELDW + 9, p === 0 ? BH - F - (k + 1) * 17 : F + k * 17, TRAY - 18, 14];
    function locXY(p, loc, k) { // canonical centre of the k-th checker at a location
      if (loc === BAR) return barPos(p, k, k + 1);
      if (loc === OFF) { const r = offRect(p, k); return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }
      return stackPos(loc, k, Math.max(k + 1, 1));
    }
    function diceLayout() {
      if (!dice) return [];
      const vals = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : dice.slice();
      const used = played.map((m) => m.die);
      const flags = vals.map((v) => { const j = used.indexOf(v); if (j >= 0) { used.splice(j, 1); return true; } return false; });
      const cx = turn === 0 ? F + 6 * P + BARW + 3 * P : F + 3 * P, n = vals.length, s = n === 4 ? 50 : 60, gap = n === 4 ? 10 : 18;
      const total = n * s + (n - 1) * gap;
      return vals.map((v, k) => ({ v, used: flags[k], x: cx - total / 2 + k * (s + gap), y: BH / 2 - s / 2, s, k }));
    }
    function hitBoard(bx, by) {
      if (bx < 0 || by < 0 || bx > BW || by > BH) return null;
      for (const d of diceLayout()) if (bx >= d.x - 4 && bx <= d.x + d.s + 4 && by >= d.y - 4 && by <= d.y + d.s + 4) return { kind: "die", k: d.k };
      if (bx >= FIELDW) return { kind: "off" };
      if (bx >= F + 6 * P && bx <= F + 6 * P + BARW) return { kind: "bar" };
      let c = bx < F + 6 * P ? Math.floor((bx - F) / P) : 6 + Math.floor((bx - F - 6 * P - BARW) / P);
      c = Math.max(0, Math.min(11, c));
      return { kind: "pt", i: by < BH / 2 ? 12 + c : 11 - c };
    }

    /* ---------------------------------------------------------- buttons */
    function buttons() {
      const list = [];
      const pre = phase === "pre" && human(turn) && !busy;
      const mv = phase === "move" && human(turn) && !busy;
      if (offer && human(offer.to)) {
        list.push({ id: "take", label: "Take", primary: true }, { id: "pass", label: "Pass" });
      } else if (phase === "between") {
        list.push({ id: "next", label: between && between.final ? "See result" : "Next game", primary: true });
      } else {
        list.push({ id: "undo", label: "Undo", on: mv && played.length > 0 });
        if (pre) list.push({ id: "roll", label: "Roll", primary: true });
        else list.push({ id: "done", label: "Done", primary: true, on: mv && turnDone() });
        if (cubeOn) list.push({ id: "double", label: "Double", on: pre && canDouble(turn) });
      }
      // geometry
      if (wide) {
        const x = OX + BW + 22, w = W - x - 20;
        let y = H - 34 - list.length * 78;
        for (const b of list) { Object.assign(b, { x, y, w, h: 66 }); y += 78; }
      } else {
        const gap = 14, w = (W - 40 - gap * (list.length - 1)) / list.length, y = H - btnH + 34;
        list.forEach((b, k) => Object.assign(b, { x: 20 + k * (w + gap), y, w, h: 88 }));
      }
      for (const b of list) if (b.on === undefined) b.on = true;
      return list;
    }

    /* ------------------------------------------------------------ flow */
    function startTurn() {
      sel = null; played = []; dice = null; seqs = [];
      turnStart = clonePos(pos);
      phase = "pre";
      hud(); save();
      if (!human(turn)) aiPre();
      else if (!cubeOn || !canDouble(turn)) ctx.later(() => { if (phase === "pre" && !offer) roll(); }, 380);
      else if (cursor.visible) cursor.id = "btn:roll";
      ctx.dirty();
    }
    function roll() {
      if (phase !== "pre") return;
      const d = [1 + ctx.rng.int(6), 1 + ctx.rng.int(6)];
      phase = "roll";
      rollAnim = { t: 0, dur: 0.5, final: d, faces: [1, 1], who: turn };
      ctx.sfx("deal"); ctx.haptic("tap");
      hud();
    }
    function afterRoll(d) {
      dice = d; phase = "move"; played = []; sel = null;
      seqs = sequences(pos, turn, dice);
      ctx.sfx("thud", { pitch: 1.3 });
      save(); hud();
      if (!maxLen()) {
        msg = `${NAME[turn]}: no legal moves`;
        ctx.toast(human(turn) ? "No legal moves — turn passes" : `${NAME[turn]} can't move`);
        busy = true;
        ctx.later(() => { busy = false; msg = ""; endTurn(); }, 1300);
        return;
      }
      if (!human(turn)) aiMove();
      else if (cursor.visible) focusDefault();
    }
    function startOpening() {
      // each side rolls one die; higher starts and plays both numbers
      const a = 1 + ctx.rng.int(6), b = 1 + ctx.rng.int(6);
      openDice = { a, b, t: 0, dur: 0.7 };
      phase = "openroll";
      ctx.sfx("deal");
    }
    function openingDone() {
      const { a, b } = openDice;
      if (a === b) { msg = "Tie — roll again"; ctx.toast(`Both rolled ${a} — rolling again`); ctx.later(() => { if (phase === "openwait") startOpening(); }, 900); phase = "openwait"; return; }
      turn = a > b ? 0 : 1;
      msg = "";
      ctx.toast(`${NAME[turn]} ${ai && turn === 0 ? "start" : "starts"} with ${Math.max(a, b)}–${Math.min(a, b)}`);
      phase = "openwait";
      ctx.later(() => { openDice = null; turnStart = clonePos(pos); afterRoll([a, b]); }, 800);
    }
    function play(m, quiet) {
      if (phase !== "move") return;
      const fromXY = locXY(turn, m.from, Math.max(0, (m.from === BAR ? pos.bar[turn] : ownAt(pos, turn, m.from)) - 1));
      if (m.hit) {
        const hx = locXY(1 - turn, m.to, 0);
        const bk = pos.bar[1 - turn];
        anims.push({ p: 1 - turn, from: hx, to: barPos(1 - turn, bk, bk + 1), t: 0, dur: 0.42, loc: BAR, delay: 0.12 });
      }
      pos = applyMove(pos, turn, m);
      played.push(m);
      const destK = m.to === OFF ? pos.off[turn] - 1 : ownAt(pos, turn, m.to) - 1;
      anims.push({ p: turn, from: fromXY, to: locXY(turn, m.to, destK), t: 0, dur: 0.26, loc: m.to, lift: true });
      sel = null;
      if (m.hit) { ctx.sfx("hit"); ctx.haptic("heavy"); const [sx, sy] = toScreen(...locXY(turn, m.to, 0)); fx.burst(sx, sy, { n: ctx.lowFx ? 8 : 22, color: ["#bfe9ff", "#ffffff", "#7cc6e8"], speed: 220, life: 0.6, size: 4 }); }
      else if (m.to === OFF) { ctx.sfx("coin"); const r = offRect(turn, destK); const [sx, sy] = toScreen(r[0] + r[2] / 2, r[1]); fx.burst(sx, sy, { n: ctx.lowFx ? 5 : 14, color: ["#fff6c8", "#ffd36b"], speed: 140, life: 0.5 }); }
      else ctx.sfx("place");
      if (!quiet) ctx.haptic("tap");
      if (human(turn)) { firstMoves++; if (firstMoves >= 3) hint = false; }
      save(); hud();
      if (winnerOf(pos) >= 0) { busy = true; ctx.later(() => { busy = false; gameOver(winnerOf(pos)); }, 650); return; }
      if (cursor.visible && human(turn)) focusDefault();
    }
    function undo() {
      if (phase !== "move" || !played.length || !human(turn) || busy) return;
      played.pop();
      pos = clonePos(turnStart);
      for (const m of played) pos = applyMove(pos, turn, m);
      sel = null; anims = [];
      ctx.sfx("flip"); save(); hud();
      if (cursor.visible) focusDefault();
    }
    function endTurn() {
      if (phase !== "move" && phase !== "pre") return;
      lastMoves = played.map((m) => ({ ...m, p: turn }));
      turn = 1 - turn;
      startTurn();
    }
    function done() { if (turnDone() && human(turn) && !busy) { ctx.sfx("click"); endTurn(); } }

    /* ---------------------------------------------------------- cube */
    function offerDouble(p) {
      if (!canDouble(p) || phase !== "pre") return;
      offer = { from: p, to: 1 - p, value: cube.value * 2 };
      ctx.sfx("power");
      ctx.toast(`${NAME[p]} ${ai && p === 0 ? "double" : "doubles"} to ${offer.value}`);
      save(); hud();
      if (!human(offer.to)) {
        thinking = true; hud();
        ctx.later(() => {
          thinking = false;
          const take = shouldTake(pos, offer.to, level);
          answer(take);
        }, 700);
      } else if (cursor.visible) cursor.id = "btn:take";
    }
    function answer(take) {
      if (!offer) return;
      const o = offer; offer = null;
      if (take) {
        cube = { value: o.value, owner: o.to };
        ctx.toast(`${NAME[o.to]} ${ai && o.to === 0 ? "take" : "takes"} — cube at ${cube.value}`);
        ctx.sfx("select");
        hud(); save();
        if (human(o.from)) ctx.later(() => roll(), 300); else ctx.later(() => roll(), 450);
      } else {
        ctx.toast(`${NAME[o.to]} ${ai && o.to === 0 ? "pass" : "passes"}`);
        award(o.from, cube.value, 1, true);
      }
    }

    /* ------------------------------------------------------- game end */
    function gameOver(w) {
      const kind = resultKind(pos, w);
      award(w, cube.value * kind, kind, false);
    }
    function award(w, pts, kind, dropped) {
      const wasCrawford = match.crawford;
      match.score[w] += pts;
      const final = match.score[w] >= match.target;
      // Crawford rule: no doubling in the game right after someone reaches match point
      match.crawford = !final && !wasCrawford && cubeOn && match.score[w] === match.target - 1;
      between = { w, pts, kind, dropped, final };
      phase = "between"; offer = null; sel = null; dice = null;
      lastMoves = [];
      if (!dropped && kind >= 2 && ai && w === 0) ctx.badge("gammon");
      ctx.sfx(human(w) || !ai ? "win" : "lose");
      const [sx, sy] = toScreen(BW / 2, BH / 2);
      if (human(w) || !ai) fx.burst(sx, sy, { n: ctx.lowFx ? 20 : 70, color: ["#ffd36b", "#fff", "#8fe3c8", "#e9b98a"], speed: 380, life: 1.1, size: 5, gravity: 220 });
      hud(); save();
      if (cursor.visible) cursor.id = "btn:next";
    }
    function nextGame() {
      if (!between) return;
      if (between.final) return finishMatch();
      match.game++;
      newGame();
      hud(); save();
      ctx.later(startOpening, 300);
    }
    function finishMatch() {
      const w = between.w, kindName = ["", "", " with a gammon", " with a backgammon"][between.kind] || "";
      const sc = `${match.score[0]}–${match.score[1]}`;
      const detail = match.target > 1 ? `Match to ${match.target}: ${sc}` : `${between.dropped ? "Double declined" : "Single game" + kindName} · ${between.pts} point${between.pts === 1 ? "" : "s"}`;
      if (ai && w === 0) { if (match.target >= 5) ctx.badge("match5"); if (level >= 2) ctx.badge("hard"); }
      if (ai) ctx.end({ won: w === 0, title: w === 0 ? (match.target > 1 ? "You win the match!" : "You win!" ) : "The computer wins", detail });
      else ctx.end({ title: `${NAME[w]} wins${match.target > 1 ? " the match" : ""}!`, detail });
    }

    /* ------------------------------------------------------------- AI */
    function aiPre() {
      if (cubeOn && canDouble(turn) && shouldDouble(pos, turn, level)) { ctx.later(() => offerDouble(turn), 500); return; }
      ctx.later(() => roll(), 420);
    }
    function aiMove() {
      thinking = true; hud();
      ctx.later(() => {
        const q = chooseSequence(pos, turn, dice, level, ctx.rng, 220);
        thinking = false; hud();
        const ms = q.moves.slice();
        const step = () => {
          if (phase !== "move") return;
          if (!ms.length) { ctx.later(() => endTurn(), 380); return; }
          const m = ms.shift();
          const nm = nextMoves(seqs, played).find((x) => x.from === m.from && x.to === m.to && x.die === m.die);
          if (!nm) { ctx.later(() => endTurn(), 300); return; }
          play(nm, true);
          if (phase === "move") ctx.later(step, 340);
        };
        ctx.later(step, 200);
      }, 260);
    }

    /* ------------------------------------------------------ human input */
    // all destinations reachable by the selected checker, including chained moves
    function destinations(from) {
      const out = new Map();
      const walk = (loc, pref, path) => {
        for (const m of nextMoves(seqs, pref)) {
          if (m.from !== loc) continue;
          const p2 = path.concat([m]);
          const key = m.to;
          if (!out.has(key) || out.get(key).length > p2.length) out.set(key, p2);
          if (m.to !== OFF && !m.hit) walk(m.to, pref.concat([m]), p2);
        }
      };
      walk(from, played, []);
      return out;
    }
    const sourcesNow = () => new Set(legalNow().map((m) => m.from));
    function choose(loc) {
      if (phase !== "move" || !human(turn) || busy) return;
      if (sel !== null) {
        if (loc === sel) { sel = null; ctx.sfx("click"); return; }
        const dest = destinations(sel);
        if (dest.has(loc)) { playPath(dest.get(loc)); return; }
      }
      if (sourcesNow().has(loc)) {
        sel = loc; ctx.sfx("select");
        if (cursor.visible) { const d = [...destinations(sel).keys()]; if (d.length) cursor.id = d.map(locId).find(Boolean); }
        return;
      }
      if (sel !== null) { sel = null; ctx.sfx("click"); return; }
      const mine = loc === BAR ? pos.bar[turn] : loc === OFF ? 0 : ownAt(pos, turn, loc);
      if (mine) { ctx.sfx("error"); if (pos.bar[turn]) ctx.toast("Enter your stone from the river (bar) first"); else if (turnDone()) ctx.toast("All dice used — press Done"); }
    }
    function playPath(path) {
      sel = null;
      const [first, ...rest] = path;
      play(first);
      if (rest.length) ctx.later(() => { for (const m of rest) { const nm = nextMoves(seqs, played).find((x) => x.from === m.from && x.to === m.to && x.die === m.die); if (nm && phase === "move") play(nm); } }, 180);
    }
    // tap a die: move the selected stone by it, or let the helper pick a good move for that number
    function useDie(k) {
      if (phase !== "move" || !human(turn) || busy) return;
      const dl = diceLayout()[k];
      if (!dl || dl.used) { ctx.sfx("error"); return; }
      const cand = legalNow().filter((m) => m.die === dl.v);
      if (!cand.length) { ctx.sfx("error"); ctx.toast(`The ${dl.v} can't be played now`); return; }
      let pick = sel !== null ? cand.find((m) => m.from === sel) : null;
      if (sel !== null && !pick) { ctx.sfx("error"); return; }
      if (!pick) {
        let best = -Infinity;
        for (const m of cand) {
          for (const q of remaining(seqs, played.concat([m]))) { const v = evaluate(q.state, turn); if (v > best) { best = v; pick = m; } }
        }
      }
      play(pick);
    }
    function pressButton(id) {
      const b = buttons().find((x) => x.id === id);
      if (!b || !b.on) return;
      if (id === "roll") { ctx.sfx("click"); roll(); }
      else if (id === "done") done();
      else if (id === "undo") undo();
      else if (id === "double") offerDouble(turn);
      else if (id === "take") answer(true);
      else if (id === "pass") answer(false);
      else if (id === "next") { ctx.sfx("click"); nextGame(); }
    }

    /* ------------------------------------------------- cursor (keys / remote) */
    const locId = (loc) => (loc === BAR ? "bar" : loc === OFF ? "off" : "pt:" + loc);
    function targets() {
      const out = [];
      const ptAnchor = (i) => { const cx = colX(colOf(i)) + P / 2; return toScreen(cx, isTop(i) ? F + PL * 0.42 : BH - F - PL * 0.42); };
      for (let i = 0; i < 24; i++) { const [x, y] = ptAnchor(i); out.push({ id: "pt:" + i, x, y }); }
      { const [x, y] = toScreen(BARX, turn === 0 ? BH * 0.3 : BH * 0.7); out.push({ id: "bar", x, y }); }
      { const [x, y] = toScreen(FIELDW + TRAY / 2, turn === 0 ? BH * 0.75 : BH * 0.25); out.push({ id: "off", x, y }); }
      for (const d of diceLayout()) { const [x, y] = toScreen(d.x + d.s / 2, d.y + d.s / 2); out.push({ id: "die:" + d.k, x, y }); }
      for (const b of buttons()) if (b.on) out.push({ id: "btn:" + b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 });
      return out;
    }
    function focusDefault() {
      const bs = buttons();
      if (offer && human(offer.to)) { cursor.id = "btn:take"; return; }
      if (phase === "between") { cursor.id = "btn:next"; return; }
      if (phase === "pre" && bs.find((b) => b.id === "roll")) { cursor.id = "btn:roll"; return; }
      if (turnDone()) { cursor.id = "btn:done"; return; }
      const src = [...sourcesNow()];
      if (src.length && !src.map(locId).includes(cursor.id)) {
        // the stone the helper would move first
        let best = -Infinity, pick = src[0];
        for (const m of legalNow()) for (const q of remaining(seqs, played.concat([m]))) { const v = evaluate(q.state, turn); if (v > best) { best = v; pick = m.from; } }
        cursor.id = locId(pick);
      }
    }
    function moveCursor(dir) {
      const ts = targets();
      let cur = ts.find((t) => t.id === cursor.id);
      if (!cur) { focusDefault(); cur = ts.find((t) => t.id === cursor.id) || ts[0]; cursor.id = cur.id; return; }
      const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
      let best = null, bs = Infinity;
      for (const t of ts) {
        if (t.id === cur.id) continue;
        const vx = t.x - cur.x, vy = t.y - cur.y;
        const along = vx * dx + vy * dy;
        if (along <= 4) continue;
        const across = Math.abs(vx * dy - vy * dx);
        const sc = along + across * 2.2;
        if (sc < bs) { bs = sc; best = t; }
      }
      if (best) { cursor.id = best.id; ctx.sfx("move"); }
    }
    function activate(id) {
      if (!id) return;
      if (id.startsWith("btn:")) pressButton(id.slice(4));
      else if (id.startsWith("die:")) useDie(Number(id.slice(4)));
      else if (id === "bar") choose(BAR);
      else if (id === "off") choose(OFF);
      else if (id.startsWith("pt:")) choose(Number(id.slice(3)));
    }
    function primary() {
      const b = buttons().find((x) => x.primary && x.on);
      if (b) pressButton(b.id);
    }

    /* ------------------------------------------------------------ boot */
    hud();
    if (phase === "open") ctx.later(startOpening, 500);
    else if (phase === "pre") { if (offer) { if (!human(offer.to)) { const o = offer; offer = null; phase = "pre"; offerDouble(o.from); } } else startTurn(); }
    else if (phase === "move" && !human(turn)) aiMove();
    else if (phase === "move" && !maxLen()) ctx.later(() => endTurn(), 800);

    let downAt = null;
    return {
      get animating() { return !!rollAnim || !!openDice || anims.length > 0 || fx.list.length > 0 || cursor.visible || thinking || sel !== null || phase === "between" || (phase === "move" && human(turn) && turnDone()); },
      update(dt) {
        fx.update(dt);
        for (const a of anims) { if (a.delay > 0) a.delay -= dt; else a.t += dt / a.dur; }
        anims = anims.filter((a) => a.t < 1);
        if (rollAnim) {
          rollAnim.t += dt;
          if (Math.random() < 0.5) rollAnim.faces = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
          if (rollAnim.t >= rollAnim.dur) { const f = rollAnim.final; rollAnim = null; afterRoll(f); }
        }
        if (openDice && phase === "openroll") {
          openDice.t += dt;
          if (openDice.t >= openDice.dur) { phase = "openwait"; openingDone(); }
        }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) {
          if (!cursor.visible) { cursor.visible = true; focusDefault(); if (!cursor.id) cursor.id = targets()[0].id; }
          else moveCursor(b);
          return;
        }
        if (repeat) return;
        if (b === "a") { if (!cursor.visible) { cursor.visible = true; focusDefault(); return; } activate(cursor.id); }
        else if (b === "b") { if (sel !== null) { sel = null; ctx.sfx("click"); } else if (offer && human(offer.to)) answer(false); else undo(); }
        else if (b === "c") primary();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u") { undo(); return true; }
        if (k === "r") { pressButton("roll"); return true; }
        if (k === "o") { pressButton("double"); return true; }
        if (k === "n") { pressButton(phase === "between" ? "next" : "done"); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type === "move") return;
        if (type === "down") {
          cursor.visible = false;
          downAt = null;
          for (const b of buttons()) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { if (b.on) pressButton(b.id); return; }
          const h = hitBoard(...toBoard(x, y));
          if (!h) { if (sel !== null) { sel = null; ctx.dirty(); } return; }
          if (h.kind === "die") { useDie(h.k); return; }
          const loc = h.kind === "bar" ? BAR : h.kind === "off" ? OFF : h.i;
          const had = sel;
          choose(loc);
          downAt = sel !== null && sel !== had ? { loc: sel } : null;
          return;
        }
        if (type === "up" && downAt) {
          // drag-and-drop: release over a legal destination
          const h = hitBoard(...toBoard(x, y));
          const from = downAt.loc; downAt = null;
          if (!h || h.kind === "die" || sel !== from) return;
          const loc = h.kind === "bar" ? BAR : h.kind === "off" ? OFF : h.i;
          if (loc !== from) { const dest = destinations(from); if (dest.has(loc)) playPath(dest.get(loc)); }
        }
      },
      serialize: () => ({ match, pos: phase === "move" ? turnStart : pos, turnStart, turn, dice, cube, phase: phase === "openroll" || phase === "openwait" ? "open" : phase === "roll" ? "pre" : phase, played: played.slice(), lastMoves, offer, between, firstMoves }),
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ drawing */
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, W * 0.4, H);
      bg.addColorStop(0, "#123438"); bg.addColorStop(1, "#071619");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // soft caustic glow
      g.fillStyle = "rgba(120,220,210,.05)";
      for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(W * (0.15 + k * 0.2), H * (0.2 + (k % 2) * 0.55), W * 0.2, H * 0.08, 0.4, 0, TAU); g.fill(); }

      g.save();
      if (wide) g.translate(OX, OY); else { g.translate(OX + BH, OY); g.rotate(Math.PI / 2); }
      drawBoard(g, t);
      g.restore();
      drawNumbers(g);
      drawPanel(g, t);
      for (const b of buttons()) drawButton(g, b, t);
      if (cursor.visible && cursor.id) drawCursor(g, t);
      fx.draw(g);
      if (phase === "between" && between) drawBetween(g, t);
      else if (offer) drawOffer(g);
    }
    function drawBoard(g, t) {
      // frame: dark wet slate
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, 6, 10, BW, BH, 22).fill();
      const fr = g.createLinearGradient(0, 0, 0, BH);
      fr.addColorStop(0, "#3d4a50"); fr.addColorStop(1, "#232c31");
      g.fillStyle = fr; rr(g, 0, 0, BW, BH, 20).fill();
      g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 2; rr(g, 1, 1, BW - 2, BH - 2, 20).stroke();
      // the two river-bed halves
      for (const hx of [F, F + 6 * P + BARW]) {
        const bed = g.createLinearGradient(hx, F, hx + 6 * P, BH - F);
        bed.addColorStop(0, "#2a5f5c"); bed.addColorStop(0.5, "#1f4d4c"); bed.addColorStop(1, "#173d3d");
        g.fillStyle = bed; rr(g, hx, F, 6 * P, BH - 2 * F, 10).fill();
        g.fillStyle = "rgba(170,240,225,.05)";
        for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(hx + 60 + k * 100, BH / 2 + Math.sin(k * 2.1) * 120, 70, 26, k, 0, TAU); g.fill(); }
      }
      // points: long pebble-tipped triangles
      for (let i = 0; i < 24; i++) {
        const c = colOf(i), x = colX(c), top = isTop(i);
        const [c1, c2] = POINT_COL[(c + (top ? 1 : 0)) % 2];
        const y0 = top ? F : BH - F, tip = top ? F + PL - 6 : BH - F - PL + 6;
        const gr = g.createLinearGradient(0, y0, 0, tip);
        gr.addColorStop(0, c1); gr.addColorStop(1, c2);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x + 4, y0); g.lineTo(x + P - 4, y0);
        g.quadraticCurveTo(x + P / 2 + 8, lerp(y0, tip, 0.75), x + P / 2 + 2, tip);
        g.quadraticCurveTo(x + P / 2, tip + (top ? 6 : -6), x + P / 2 - 2, tip);
        g.quadraticCurveTo(x + P / 2 - 8, lerp(y0, tip, 0.75), x + 4, y0);
        g.fill();
        g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 1.5; g.stroke();
      }
      // last move markers
      for (const m of lastMoves) {
        if (m.from !== BAR) { const [x, y] = stackPos(m.from, ownAt(pos, m.p, m.from), 5); g.strokeStyle = alpha(m.p === 0 ? "#fff3d6" : "#bfe2ff", 0.35); g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.arc(x, y, D * 0.42, 0, TAU); g.stroke(); g.setLineDash([]); }
      }
      // the river (bar): flowing water
      const bx = F + 6 * P;
      const wv = g.createLinearGradient(bx, 0, bx + BARW, 0);
      wv.addColorStop(0, "#0e4f6e"); wv.addColorStop(0.5, "#1a7fa6"); wv.addColorStop(1, "#0e4f6e");
      g.fillStyle = wv; g.fillRect(bx, 0, BARW, BH);
      g.strokeStyle = "rgba(220,250,255,.22)"; g.lineWidth = 2;
      for (let k = 0; k < 9; k++) {
        const yy = ((k * 90 + t * 38) % (BH + 60)) - 30;
        g.beginPath(); g.moveTo(bx + 10, yy); g.quadraticCurveTo(bx + BARW / 2, yy - 10, bx + BARW - 10, yy); g.stroke();
      }
      // tray (bear-off) on the right
      g.fillStyle = "#1a2226"; rr(g, FIELDW + 4, F, TRAY - 8, BH - 2 * F, 10).fill();
      g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(FIELDW + 8, BH / 2 - 1, TRAY - 16, 2);
      // highlights for the human's legal moves
      const legal = legalNow();
      const srcs = new Set(legal.map((m) => m.from));
      const dests = sel !== null ? destinations(sel) : null;
      if (dests && dests.has(OFF)) {
        const pulse = 0.35 + Math.sin(t * 5) * 0.15;
        g.fillStyle = alpha(ctx.pal.good, pulse); rr(g, FIELDW + 4, turn === 0 ? BH / 2 + 4 : F, TRAY - 8, BH / 2 - F - 4, 10).fill();
      }
      // checkers
      const hidden = {}; // location → count of checkers still animating in
      for (const a of anims) { const k = a.p + ":" + a.loc; hidden[k] = (hidden[k] || 0) + 1; }
      for (let i = 0; i < 24; i++) {
        const v = pos.pts[i]; if (!v) continue;
        const p = v > 0 ? 0 : 1, n = Math.abs(v) - (hidden[p + ":" + i] || 0);
        for (let k = 0; k < n; k++) {
          const [x, y] = stackPos(i, k, Math.abs(v));
          const topOne = k === n - 1;
          const lifted = topOne && sel === i;
          stone(g, x, y - (lifted ? (isTop(i) ? -6 : 6) : 0), p, lifted, topOne && srcs.has(i) && sel === null, t);
        }
        if (Math.abs(v) > 5) { const [x, y] = stackPos(i, Math.abs(v) - 1, Math.abs(v)); text(g, String(Math.abs(v)), x, y + 1, { size: 20, color: STONE[p].ink, weight: 800 }); }
      }
      for (const p of [0, 1]) {
        const n = pos.bar[p] - (hidden[p + ":" + BAR] || 0);
        for (let k = 0; k < n; k++) { const [x, y] = barPos(p, k, pos.bar[p]); stone(g, x, y, p, sel === BAR && p === turn && k === n - 1, srcs.has(BAR) && p === turn && k === n - 1 && sel === null, t); }
        const no = pos.off[p] - (hidden[p + ":" + OFF] || 0);
        for (let k = 0; k < no; k++) slab(g, offRect(p, k), p);
      }
      if (dests) {
        for (const [loc, path] of dests) {
          if (loc === OFF) continue;
          let x, y;
          if (loc === BAR) continue;
          const n = Math.max(0, ownAt(pos, turn, loc));
          [x, y] = stackPos(loc, Math.min(n, 4), Math.max(n + 1, 1));
          const single = path.length === 1;
          const pulse = 0.55 + Math.sin(t * 6) * 0.2;
          g.fillStyle = alpha(ctx.pal.good, single ? pulse * 0.55 : pulse * 0.28);
          g.beginPath(); g.arc(x, y, D * 0.44, 0, TAU); g.fill();
          g.strokeStyle = alpha(ctx.pal.good, single ? 0.95 : 0.6); g.lineWidth = single ? 4 : 2.5;
          if (!single) g.setLineDash([7, 6]);
          g.beginPath(); g.arc(x, y, D * 0.44, 0, TAU); g.stroke(); g.setLineDash([]);
          if (ctx.pal.shapes) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
        }
      }
      // moving checkers on top
      for (const a of anims) {
        if (a.delay > 0) { stone(g, a.from[0], a.from[1], a.p, false, false, t); continue; }
        const e = ease.inOut(Math.min(1, a.t));
        const x = lerp(a.from[0], a.to[0], e), y = lerp(a.from[1], a.to[1], e) - Math.sin(e * Math.PI) * 26;
        if (a.loc === OFF && a.t > 0.7) { slab(g, [x - (TRAY - 18) / 2, y - 7, TRAY - 18, 14], a.p); continue; }
        g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(x + 6, lerp(a.from[1], a.to[1], e) + 10, D * 0.42, D * 0.3, 0, 0, TAU); g.fill();
        stone(g, x, y, a.p, false, false, t);
      }
      // dice
      if (openDice) {
        const sp = openDice.t < openDice.dur;
        const fa = sp ? 1 + Math.floor(Math.random() * 6) : openDice.a, fb = sp ? 1 + Math.floor(Math.random() * 6) : openDice.b;
        die(g, F + 6 * P + BARW + 3 * P - 32, BH / 2 - 32, 64, fa, 0, false, sp ? Math.sin(openDice.t * 30) * 0.3 : 0);
        die(g, F + 3 * P - 32, BH / 2 - 32, 64, fb, 1, false, sp ? Math.cos(openDice.t * 30) * 0.3 : 0);
      } else if (rollAnim) {
        const cx = rollAnim.who === 0 ? F + 6 * P + BARW + 3 * P : F + 3 * P;
        const k = rollAnim.t / rollAnim.dur;
        rollAnim.faces.forEach((f, j) => die(g, cx - 69 + j * 78 + Math.sin(k * 20 + j) * 8 * (1 - k), BH / 2 - 30 - Math.abs(Math.sin(k * 9 + j)) * 30 * (1 - k), 60, f, rollAnim.who, false, (1 - k) * Math.sin(k * 25 + j * 2) * 0.6));
      } else for (const d of diceLayout()) die(g, d.x, d.y, d.s, d.v, turn, d.used, 0);
    }
    function stone(g, x, y, p, lifted, movable, t) {
      const c = STONE[p], r = D / 2 - 1;
      if (movable) { g.fillStyle = alpha("#ffd36b", 0.25 + Math.sin(t * 5) * 0.12); g.beginPath(); g.arc(x, y, r + 7, 0, TAU); g.fill(); }
      if (lifted) { g.fillStyle = alpha(ctx.pal.good, 0.55); g.beginPath(); g.arc(x, y, r + 8, 0, TAU); g.fill(); }
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 2, y + 4, r, r * 0.92, 0, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gr.addColorStop(0, c.hi); gr.addColorStop(0.55, c.mid); gr.addColorStop(1, c.lo);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.94, 0.3, 0, TAU); g.fill();
      g.strokeStyle = c.rim; g.lineWidth = 2; g.stroke();
      // a polished band and speckles
      g.strokeStyle = alpha(p === 0 ? "#ffffff" : "#9fc4dc", 0.35); g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, r * 0.62, r * 0.56, 0.3, 0, TAU); g.stroke();
      if (ctx.pal.shapes) {
        g.fillStyle = c.ink;
        if (p === 0) { g.beginPath(); g.arc(x, y, r * 0.2, 0, TAU); g.fill(); }
        else { g.beginPath(); g.moveTo(x, y - r * 0.28); g.lineTo(x + r * 0.28, y); g.lineTo(x, y + r * 0.28); g.lineTo(x - r * 0.28, y); g.closePath(); g.fill(); }
      }
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.45, r * 0.28, r * 0.13, -0.5, 0, TAU); g.fill();
    }
    function slab(g, [x, y, w, h], p) {
      const c = STONE[p];
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, c.hi); gr.addColorStop(1, c.lo);
      g.fillStyle = gr; rr(g, x, y, w, h, 6).fill();
      g.strokeStyle = c.rim; g.lineWidth = 1.2; rr(g, x, y, w, h, 6).stroke();
    }
    function die(g, x, y, s, v, p, used, rot) {
      g.save();
      g.translate(x + s / 2, y + s / 2); g.rotate(rot);
      g.globalAlpha = used ? 0.32 : 1;
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, -s / 2 + 3, -s / 2 + 5, s, s, s * 0.2).fill();
      const gr = g.createLinearGradient(0, -s / 2, 0, s / 2);
      if (p === 0) { gr.addColorStop(0, "#fffaf0"); gr.addColorStop(1, "#d9cdb4"); } else { gr.addColorStop(0, "#5d6e7a"); gr.addColorStop(1, "#27323a"); }
      g.fillStyle = gr; rr(g, -s / 2, -s / 2, s, s, s * 0.2).fill();
      g.strokeStyle = p === 0 ? "#9b8e74" : "#10171c"; g.lineWidth = 2; rr(g, -s / 2, -s / 2, s, s, s * 0.2).stroke();
      const pip = p === 0 ? "#3a2e22" : "#e6f2fa", q = s * 0.26, pr = s * 0.085;
      const L = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v] || [];
      for (const [a, b] of L) circle(g, a * q, b * q, pr, pip);
      g.restore();
    }
    function drawNumbers(g) {
      const persp = ai ? 0 : turn;
      for (let i = 0; i < 24; i++) {
        const c = colOf(i), cx = colX(c) + P / 2, top = isTop(i);
        const [x, y] = toScreen(cx, top ? F / 2 : BH - F / 2);
        const n = persp === 0 ? i + 1 : 24 - i;
        text(g, String(n), x, y + 1, { size: wide ? 12 : 15, color: "rgba(220,235,235,.5)", weight: 600 });
      }
    }
    function card(g, x, y, w, h, p, t) {
      const active = phase !== "between" && turn === p && !phase.startsWith("open");
      fillRR(g, x, y, w, h, 16, active ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.25)");
      if (active) { g.strokeStyle = alpha("#ffd36b", 0.6 + Math.sin(t * 4) * 0.2); g.lineWidth = 3; rr(g, x, y, w, h, 16).stroke(); }
      const r = Math.min(22, h * 0.26);
      const sx = x + 14 + r, sy = y + h / 2;
      const c = STONE[p];
      const gr = g.createRadialGradient(sx - 6, sy - 7, 2, sx, sy, r);
      gr.addColorStop(0, c.hi); gr.addColorStop(1, c.lo);
      g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
      const tx = sx + r + 12;
      text(g, NAME[p] + (thinking && turn === p ? " …" : ""), tx, y + h * 0.33, { size: wide ? 22 : 27, align: "left", color: "#f2f6f5" });
      text(g, `${pips(pos, p)} pips · ${pos.off[p]} off`, tx, y + h * 0.7, { size: wide ? 16 : 20, align: "left", color: "rgba(220,235,235,.75)", weight: 600 });
      if (match.target > 1) { circle(g, sx - r * 0.8, sy - r * 0.8, 13, "#ffd36b"); text(g, String(match.score[p]), sx - r * 0.8, sy - r * 0.8 + 1, { size: 16, color: "#2b1a08", weight: 800 }); }
      if (cubeOn && cube.owner === p) cubeIcon(g, sx + r * 0.75, sy + r * 0.7, 13, cube.value);
    }
    function cubeIcon(g, x, y, s, v) {
      g.save(); g.translate(x, y);
      fillRR(g, -s, -s, s * 2, s * 2, 8, "#f3ead6");
      g.strokeStyle = "#6b5b3e"; g.lineWidth = 2; rr(g, -s, -s, s * 2, s * 2, 8).stroke();
      text(g, String(v), 0, 1, { size: s * (v >= 10 ? 0.9 : 1.1), color: "#3a2e22", weight: 800 });
      g.restore();
    }
    function drawPanel(g, t) {
      if (wide) {
        const x = OX + BW + 22, w = W - x - 20;
        card(g, x, OY, w, 92, 1, t);
        card(g, x, OY + 104, w, 92, 0, t);
        let y = OY + 214;
        if (match.target > 1) { text(g, `Match to ${match.target} · game ${match.game}${match.crawford ? " · Crawford" : ""}`, x + w / 2, y + 10, { size: 15, color: "rgba(220,235,235,.7)", weight: 600 }); y += 30; }
        if (cubeOn && cube.owner === -1) { cubeIcon(g, x + 30, y + 26, 22, cube.value); text(g, "Cube in the middle", x + 62, y + 26, { size: 15, align: "left", color: "rgba(220,235,235,.7)", weight: 600 }); y += 60; }
        const hintY = H - 34 - buttons().length * 78 - 20;
        statusText(g, x + w / 2, Math.max(y + 30, hintY - 70), w);
      } else {
        const mid = cubeOn && cube.owner === -1, w = (W - 40 - (mid ? 72 : 12)) / 2, cy = Math.max(14, OY - 124);
        card(g, 20, cy, w, 100, 0, t);
        card(g, W - 20 - w, cy, w, 100, 1, t);
        if (mid) cubeIcon(g, W / 2, cy + 50, 24, cube.value);
        statusText(g, W / 2, Math.min(H - btnH + 4, OY + BW + 28), W - 40);
      }
    }
    function statusText(g, x, y, w) {
      let s = "";
      if (phase === "open" || phase === "openroll" || phase === "openwait") s = msg || "Opening roll: high die starts";
      else if (offer) s = `${NAME[offer.from]} offered the cube at ${offer.value}`;
      else if (thinking) s = "Computer is thinking…";
      else if (phase === "move" && human(turn)) {
        if (!maxLen()) s = "No legal moves";
        else if (turnDone()) s = "All dice played — Done, or Undo";
        else if (hint) s = wide ? "Tap a glowing stone, then a green spot" : "Tap a glowing stone, then a green spot · tap a die to auto-move";
        else s = ai ? "Your move" : `${NAME[turn]} to move`;
      } else if (phase === "pre" && human(turn)) s = cubeOn && canDouble(turn) ? "Roll the dice, or offer the cube" : "Rolling…";
      else if (phase === "move" || phase === "roll" || phase === "pre") s = ai && turn === 0 ? "Your turn" : `${NAME[turn]} is playing`;
      if (!s) return;
      if (wide) {
        if (hint && phase === "move" && human(turn) && !turnDone()) s = "Tap a glowing stone, then a green spot. Or tap a die to auto-move it.";
        g.font = "600 16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
        const lines = [];
        let line = "";
        for (const word of s.split(" ")) { const tryL = line ? line + " " + word : word; if (g.measureText(tryL).width > w - 20 && line) { lines.push(line); line = word; } else line = tryL; }
        lines.push(line);
        lines.forEach((l, k) => text(g, l, x, y + (k - (lines.length - 1) / 2) * 22, { size: 16, color: "#e8f3f0", weight: 600 }));
        return;
      }
      text(g, s, x, y, { size: wide ? 15 : 22, color: "#e8f3f0", weight: 600 });
    }
    function drawButton(g, b, t) {
      const on = b.on;
      g.globalAlpha = on ? 1 : 0.38;
      g.fillStyle = "rgba(0,0,0,.3)"; rr(g, b.x + 2, b.y + 4, b.w, b.h, 16).fill();
      const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      if (b.primary) { gr.addColorStop(0, "#f2b45a"); gr.addColorStop(1, "#c27a26"); } else { gr.addColorStop(0, "#3a4a52"); gr.addColorStop(1, "#263238"); }
      g.fillStyle = gr; rr(g, b.x, b.y, b.w, b.h, 16).fill();
      if (b.primary && on && (b.id !== "done" || turnDone())) { g.strokeStyle = alpha("#fff4d6", 0.45 + Math.sin(t * 5) * 0.25); g.lineWidth = 3; rr(g, b.x, b.y, b.w, b.h, 16).stroke(); }
      text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: wide ? 24 : 28, color: b.primary ? "#2b1a08" : "#eef4f3", weight: 800 });
      g.globalAlpha = 1;
    }
    function drawCursor(g, t) {
      const id = cursor.id;
      if (id.startsWith("btn:")) { const b = buttons().find((x) => "btn:" + x.id === id); if (b) focusRing(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, "#fff", t, 18); return; }
      let rect; // canonical rect → screen rect
      if (id.startsWith("die:")) { const d = diceLayout()[Number(id.slice(4))]; if (!d) return; rect = [d.x - 5, d.y - 5, d.s + 10, d.s + 10]; }
      else if (id === "bar") rect = [F + 6 * P + 2, F, BARW - 4, BH - 2 * F];
      else if (id === "off") rect = [FIELDW + 2, turn === 0 ? BH / 2 : F, TRAY - 4, BH / 2 - F];
      else { const i = Number(id.slice(3)); rect = [colX(colOf(i)) + 2, isTop(i) ? F : BH - F - PL, P - 4, PL]; }
      const [ax, ay] = toScreen(rect[0], rect[1]), [bx, by] = toScreen(rect[0] + rect[2], rect[1] + rect[3]);
      focusRing(g, Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay), "#fff", t, 10);
    }
    function modal(g, lines, h) {
      const w = Math.min(W - 40, 560), x = (W - w) / 2;
      const bs = buttons();
      const y = wide ? (H - h) / 2 - 40 : Math.min((H - h) / 2, bs[0].y - h - 30);
      g.fillStyle = "rgba(4,14,16,.55)"; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(0,0,0,.4)"; rr(g, x + 4, y + 8, w, h, 22).fill();
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "#24474a"); gr.addColorStop(1, "#13292c");
      g.fillStyle = gr; rr(g, x, y, w, h, 22).fill();
      g.strokeStyle = "rgba(255,211,107,.5)"; g.lineWidth = 2; rr(g, x, y, w, h, 22).stroke();
      lines.forEach(([s, size, color], k) => text(g, s, W / 2, y + 48 + k * (size + 22), { size, color, weight: k === 0 ? 800 : 600 }));
      // redraw buttons above the dim layer
      for (const b of bs) drawButton(g, b, performance.now() / 1000);
      if (cursor.visible && cursor.id && cursor.id.startsWith("btn:")) drawCursor(g, performance.now() / 1000);
    }
    function drawBetween(g, t) {
      const b = between, kind = b.dropped ? "Double declined" : ["", "Single game", "Gammon!", "Backgammon!"][b.kind];
      const head = ai ? (b.w === 0 ? "You win the game" : "Computer wins the game") : `${NAME[b.w]} wins the game`;
      const lines = [[head, 32, "#ffd36b"], [`${kind} · +${b.pts} point${b.pts === 1 ? "" : "s"}`, 22, "#e8f3f0"]];
      if (match.target > 1) lines.push([`Match ${match.score[0]}–${match.score[1]} (to ${match.target})`, 22, "rgba(220,235,235,.8)"]);
      modal(g, lines, match.target > 1 ? 190 : 150);
    }
    function drawOffer(g) {
      if (!human(offer.to)) return;
      const lines = [[`${NAME[offer.from]} ${ai && offer.from === 0 ? "double" : "doubles"}!`, 30, "#ffd36b"], [`Take and play on for ${offer.value} points,`, 21, "#e8f3f0"], [`or pass and give up ${cube.value}.`, 21, "#e8f3f0"]];
      if (!ai) lines.push([`${NAME[offer.to]} decides`, 18, "rgba(220,235,235,.75)"]);
      modal(g, lines, ai ? 190 : 230);
    }
  },
};
