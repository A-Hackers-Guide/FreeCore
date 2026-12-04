// Switch Eights — a crazy-eights style shedding game on a felt table.
// vs 1–3 computer players, or pass-and-play for 2–4 with a cover screen between turns.
import * as E from "../logic/eights.js";
import { drawCard, drawFelt, suitPath, cardName, makeFlyer, RANKS } from "../logic/cards.js";
import { text, rr, fillRR, circle, alpha, particles, ease, clamp, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const AI_NAMES = ["Juniper", "Basil", "Clove"];
const SUIT_COL = ["#1e2430", "#c8323c", "#c8323c", "#1e2430"];
const SUIT_CH = ["♠", "♥", "♦", "♣"];
const label = (c) => RANKS[c.r] + SUIT_CH[c.s];

export default {
  size: (aspect) => (aspect >= 1 ? [1200, clamp(Math.round(1200 / aspect), 640, 900)] : [720, clamp(Math.round(720 / aspect), 1040, 1500)]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): hand / stock sizes and the draw-two stack drive loops.
  validate(s) {
    const st = s.st, card = (c) => V.obj(c) && V.int(c.s, 0, 3) && V.int(c.r, 1, 13), cards = (a, max) => V.arr(a, 0, max) && a.every(card);
    return V.obj(st) && V.int(st.n, 2, 6) && V.arr(st.hands, st.n, st.n) && st.hands.every((h) => cards(h, 110)) && cards(st.stock, 110) && cards(st.discard, 110)
      && V.int(st.turn, 0, st.n - 1) && V.int(st.pending ?? 0, 0, 60) && (s.round == null || V.int(s.round, 0, 1e5));
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const pass = ctx.mode !== "ai";
    const n = pass ? ctx.players : 1 + clamp(Number(ctx.opt("opps")) || 2, 1, 3);
    const to100 = String(ctx.opt("length")) === "100";
    const rules = { twos: ctx.opt("twos") !== "off", queens: ctx.opt("queens") !== "off", aces: ctx.opt("aces") === "on" };
    const names = pass ? ctx.names.slice(0, n) : ["You", ...AI_NAMES.slice(0, n - 1)];
    const isAI = (p) => !pass && p > 0;
    const pcol = (p) => ctx.pal.players[p % 4];
    const F = wide ? 22 : 28; // base font
    const roundSeed = (r) => (ctx.seed ^ Math.imul(r + 1, 2654435761)) >>> 0;

    let st, scores, round = 1, summary = null;
    let shown = pass ? -1 : 0; // whose hand is face up (pass mode: set when the cover is dismissed)
    let lastShown = 0;
    let cover = false;        // pass mode "Pass to …" screen
    let thinking = false, picker = null, msg = "", msgT = 0, hover = -1, curOn = false;
    let focus = { zone: "hand", i: 0 }, pickI = 0;
    let anims = [], dealt = null, discardHide = 0;
    const handHide = new Set(), seatHide = new Array(4).fill(0);
    const flyer = makeFlyer(0.2), parts = particles(ctx.lowFx ? 50 : 220);
    const scale = () => ctx.canvas.width / W;

    if (saved && saved.st) { ({ st, scores, round, summary } = saved); cover = pass && !st.over && !summary; lastShown = st.turn; }
    else { st = E.newRound(n, roundSeed(round), rules, 0); scores = new Array(n).fill(0); }

    /* --------------------------------------------------------- layout */
    const oppH = wide ? 124 : 178;
    const ch = wide ? clamp(H * 0.36 - 80, 150, 220) : clamp((H - 180) * 0.22, 160, 240), cw = ch / 1.4;
    const handH = wide ? ch + 70 : ch * 1.6 + 70;
    const A = { x: 16, y: H - handH - 8, w: W - 32, h: handH };
    const T = { y0: oppH + 16, y1: A.y - 10 }; // table band
    const midY = (T.y0 + T.y1) / 2;
    const deckR = { x: W / 2 - cw - (wide ? 40 : 26), y: midY - ch / 2 - (wide ? 6 : 30), w: cw, h: ch };
    const discR = { x: W / 2 + (wide ? 40 : 26), y: deckR.y, w: cw, h: ch };
    const passR = wide ? { x: deckR.x - 200, y: deckR.y + ch / 2 - 34, w: 170, h: 68 } : { x: W / 2 - 120, y: deckR.y + ch + 98, w: 240, h: 72 };
    const persp = () => (pass ? (shown >= 0 ? shown : lastShown) : 0);
    const others = () => { const o = [], v = persp(); for (let k = 1; k < n; k++) o.push((v + k) % n); return o; };
    const oppRect = (p) => { const o = others(), k = o.indexOf(p), w = (W - 24) / o.length; return { x: 12 + k * w + 5, y: 10, w: w - 10, h: oppH }; };
    const humanTurn = () => !st.over && !summary && !cover && !thinking && !anims.length && !dealt && !isAI(st.turn) && (!pass || shown === st.turn);

    function handLayout() {
      const p = persp(), hand = st.hands[p], N = hand.length, out = [];
      if (!N) return out;
      const top = A.y + 46;
      let rows = 1, per = N, step = N > 1 ? Math.min(cw + 10, (A.w - cw) / (N - 1)) : 0;
      if (N > 1 && step < cw * 0.42 && A.h >= ch * 1.5 + 46) { rows = 2; per = Math.ceil(N / 2); step = per > 1 ? Math.min(cw + 10, (A.w - cw) / (per - 1)) : 0; }
      const legal = humanTurn() ? E.legalPlays(st) : [];
      for (let i = 0; i < N; i++) {
        const row = rows === 2 && i >= per ? 1 : 0, j = row ? i - per : i, cnt = row ? N - per : Math.min(N, per);
        const x0 = A.x + (A.w - (cw + step * (cnt - 1))) / 2;
        const lift = legal.includes(i) ? 16 : 0;
        out.push({ c: hand[i], i, x: x0 + j * step, y: top + row * ch * 0.6 - lift + (rows === 1 ? 12 : 0), w: row ? cw : j === cnt - 1 ? cw : step, legal: legal.includes(i) });
      }
      return out;
    }
    const seatPos = (p) => { if (p === persp()) return [W / 2 - cw / 2, A.y + 50]; const r = oppRect(p); return [r.x + r.w / 2 - cw / 2, r.y + r.h / 2 - ch / 2]; };

    /* ------------------------------------------------------ animation */
    function fly(c, from, to, { delay = 0, dur = 0.3, up = true, done } = {}) { anims.push({ c, x0: from[0], y0: from[1], x1: to[0], y1: to[1], t: -delay, dur, up, done }); }
    function startDeal() {
      dealt = new Array(n).fill(0);
      const k = E.handSize(n);
      let d = 0;
      for (let r = 0; r < k; r++) for (let q = 0; q < n; q++) {
        const p = (st.turn + q) % n;
        fly(null, [deckR.x, deckR.y], seatPos(p), { delay: d, dur: 0.26, up: false, done: () => { dealt[p]++; ctx.sfx("card", { pitch: 0.9 + Math.random() * 0.2 }); } });
        d += 0.055;
      }
      discardHide = 1;
      fly(E.top(st), [deckR.x, deckR.y], [discR.x, discR.y], { delay: d + 0.05, dur: 0.3, done: () => { discardHide = 0; dealt = null; ctx.sfx("flip"); step(); } });
      ctx.sfx("deal");
    }

    /* ---------------------------------------------------------- flow */
    function say(m) { msg = m; msgT = performance.now(); if (ctx.announce) ctx.announce(m); }
    function hud() {
      const o = { Turn: st.over ? "—" : thinking ? names[st.turn] + "…" : names[st.turn], Deck: E.stockLeft(st) };
      if (to100) { o.Round = round; names.forEach((nm, p) => { o[nm] = scores[p]; }); }
      ctx.hud(o);
    }
    function save() { ctx.save(); }
    function step() {
      hud(); ctx.dirty();
      if (anims.length || dealt) return;
      if (st.over) return roundOver();
      if (isAI(st.turn)) return think();
      if (pass && shown !== st.turn) { if (shown >= 0) lastShown = shown; shown = -1; cover = true; ctx.dirty(); return; }
      if (focus.zone === "hand") focus.i = clamp(focus.i, 0, Math.max(0, st.hands[st.turn].length - 1));
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => {
        thinking = false;
        const m = E.chooseMove(st, ctx.diff, ctx.rng);
        doMove(m);
      }, (st.drew ? 420 : 650 + ctx.rng() * 300) * (ctx.tv ? 1.15 : 1));
    }
    // Apply a move for the current player with its animation, then continue.
    function doMove(m) {
      const p = st.turn, me = !isAI(p) && p === persp();
      const before = me ? handLayout() : null;
      if (me) flyer.snap(before.map((q) => ({ c: q.c, x: q.x, y: q.y })));
      if (m.type === "play") {
        const c = st.hands[p][m.idx], wasPending = st.pending;
        const from = me ? [before[m.idx].x, before[m.idx].y] : seatPos(p);
        const r = E.play(st, m.idx, m.suit);
        if (!r) { ctx.sfx("error"); return; }
        if (me && c.r === 2 && wasPending) ctx.badge("stack");
        discardHide = 1;
        fly(c, from, [discR.x, discR.y], { dur: 0.3, done: () => {
          discardHide = 0;
          ctx.sfx(c.r === 8 ? "power" : r.effect ? "whoosh" : "card");
          parts.burst(discR.x + cw / 2, discR.y + ch / 2, { n: r.effect || c.r === 8 ? 26 : 8, color: c.r === 8 ? ["#ffd43b", "#fff", "#ff8a3d"] : ["#fff", "#cfe"], speed: 220, life: 0.6, size: 5 });
          step();
        } });
        let t = `${names[p]} played ${label(c)}`;
        if (c.r === 8) t += ` — suit is now ${E.SUIT_NAMES[m.suit]}`;
        else if (r.effect === "draw2") t += ` — ${names[st.turn]} must draw ${st.pending} or play a 2`;
        else if (r.effect === "skip") t += ` — ${names[E.nextSeat(st, -1)]} is skipped`;
        else if (r.effect === "reverse") t += n > 2 ? " — direction reversed" : ` — ${names[p]} goes again`;
        say(t);
        if (r.out && !isAI(p) && c.r === 8) ctx.badge("eightout");
      } else if (m.type === "draw") {
        const pend = st.pending;
        const r = E.draw(st);
        if (!r) { ctx.sfx("error"); return; }
        const after = me ? handLayout() : null;
        r.cards.forEach((c, k) => {
          const q = after && after.find((a) => a.c === c), dest = q ? [q.x, q.y] : seatPos(p);
          if (me) handHide.add(cardName(c)); else seatHide[p]++;
          fly(me ? c : null, [deckR.x, deckR.y], dest, { delay: k * 0.09, dur: 0.3, up: me, done: () => { if (me) handHide.delete(cardName(c)); else seatHide[p]--; ctx.sfx("card", { pitch: 1.1 }); if (k === r.cards.length - 1) step(); } });
        });
        say(pend ? `${names[p]} drew ${r.cards.length} cards` : r.ended ? `${names[p]} drew a card and passes` : isAI(p) ? `${names[p]} drew a card` : "You drew a card that fits: play it or pass");
        if (!r.cards.length) step();
      } else {
        E.pass(st);
        say(`${names[p]} passes`);
        ctx.sfx("tick");
      }
      if (me) flyer.start(handLayout().map((q) => ({ c: q.c, x: q.x, y: q.y })));
      // pass mode: the next human gets a cover once the animation settles (see step)
      save();
      if (!anims.length) step();
      else { hud(); ctx.dirty(); }
    }
    function roundOver() {
      if (summary) return;
      const w = st.winner, pts = E.roundPoints(st);
      ctx.sfx(isAI(w) ? "lose" : "win");
      if (!isAI(w)) for (let k = 0; k < (ctx.lowFx ? 1 : 3); k++) parts.burst(W / 2, midY, { n: 30, color: [pcol(w), "#ffd43b", "#fff"], speed: 360, life: 1, size: 6, gravity: 300 });
      if (!to100) {
        save();
        return ctx.later(() => finishGame(w, `${names[w]} ${st.blocked ? "had the fewest points when play was blocked" : "went out first"}. Cards left in the other hands: ${pts} points.`), 1100);
      }
      scores[w] += pts;
      summary = { w, pts, blocked: !!st.blocked };
      save(); hud(); ctx.dirty();
    }
    function nextRound() {
      const top = Math.max(...scores);
      if (top >= 100) { const w = scores.indexOf(top); return finishGame(w, names.map((nm, p) => `${nm} ${scores[p]}`).join(" · ")); }
      summary = null; round++;
      st = E.newRound(n, roundSeed(round), rules, (round - 1) % n);
      handHide.clear(); seatHide.fill(0);
      if (pass && shown >= 0) lastShown = shown;
      shown = pass ? -1 : 0; cover = false;
      startDeal(); save(); hud();
    }
    function finishGame(w, detail) {
      if (!pass) {
        const won = w === 0;
        if (won) { ctx.badge("win"); if (n === 4) ctx.badge("full"); }
        ctx.end({ won, title: won ? "You win!" : `${names[w]} wins`, detail });
      } else ctx.end({ title: `${names[w]} wins!`, detail });
    }

    /* --------------------------------------------------------- actions */
    function tryPlay(i) {
      if (!humanTurn()) return;
      const legal = E.legalPlays(st);
      const c = st.hands[st.turn][i];
      if (!c) return;
      if (!legal.includes(i)) { ctx.sfx("error"); ctx.haptic("warn"); say(st.pending ? `Play a 2 or draw ${st.pending}` : st.drew ? "Only the card you drew can be played now" : `Match ${E.SUIT_NAMES[st.suit]} or a ${RANKS[E.top(st).r]}, or play an eight`); return; }
      if (c.r === 8) { picker = { idx: i }; pickI = E.bestSuit(st.hands[st.turn], i); ctx.sfx("select"); ctx.dirty(); return; }
      doMove({ type: "play", idx: i });
    }
    function tryDraw() { if (!humanTurn()) return; if (E.canDraw(st)) doMove({ type: "draw" }); else if (E.canPass(st)) doMove({ type: "pass" }); else { ctx.sfx("error"); say("The deck is empty — play a card"); } }
    function tryPass() { if (humanTurn() && E.canPass(st)) doMove({ type: "pass" }); }
    function choose(s) { const i = picker.idx; picker = null; doMove({ type: "play", idx: i, suit: s }); }
    function reveal() { cover = false; shown = st.turn; focus = { zone: "hand", i: 0 }; ctx.sfx("flip"); step(); }

    /* -------------------------------------------------------- geometry */
    const pickRects = () => { const bw = wide ? 150 : 150, gap = 16, tot = bw * 4 + gap * 3; return [0, 1, 2, 3].map((s) => ({ x: W / 2 - tot / 2 + s * (bw + gap), y: midY - bw / 2 + 20, w: bw, h: bw })); };
    const inR = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const coverBtn = { x: W / 2 - (wide ? 200 : 260), y: H / 2 + 40, w: wide ? 400 : 520, h: wide ? 84 : 100 };
    function handHit(x, y) { const L = handLayout(); for (let k = L.length - 1; k >= 0; k--) { const q = L[k]; if (x >= q.x && x <= q.x + Math.max(q.w, 1) && y >= q.y && y <= q.y + ch) return q.i; } return -1; }

    hud();
    if (!saved) startDeal(); else step();

    return {
      get animating() { return anims.length > 0 || parts.list.length > 0 || flyer.active || performance.now() - msgT < 400 || curOn || picker != null || cover || humanTurn(); },
      update(dt) {
        if (!anims.length && !parts.list.length && !flyer.active) return;
        for (const a of anims.slice()) { a.t += dt; if (a.t >= a.dur) { anims.splice(anims.indexOf(a), 1); a.done && a.done(); } }
        parts.update(dt); flyer.update(dt); ctx.dirty();
      },
      button(b, p, repeat) {
        if (summary) { if (b === "a" && !repeat) nextRound(); return; }
        if (cover) { if (b === "a" && !repeat) reveal(); return; }
        if (picker) {
          if (b === "left") pickI = (pickI + 3) % 4; else if (b === "right") pickI = (pickI + 1) % 4;
          else if (b === "a" && !repeat) choose(pickI); else if (b === "b") picker = null;
          ctx.sfx("move"); return;
        }
        curOn = true;
        const N = st.hands[persp()].length;
        if (b === "left" || b === "right") {
          const d = b === "left" ? -1 : 1;
          if (focus.zone === "hand") focus.i = clamp(focus.i + d, 0, Math.max(0, N - 1));
          else focus.zone = d > 0 && E.canPass(st) ? "pass" : "deck";
          ctx.sfx("move");
        } else if (b === "up") { if (focus.zone === "hand") { focus.zone = "deck"; ctx.sfx("move"); } }
        else if (b === "down") { if (focus.zone !== "hand") { focus.zone = "hand"; ctx.sfx("move"); } }
        else if (repeat) return;
        else if (b === "a") { if (focus.zone === "hand") tryPlay(focus.i); else if (focus.zone === "deck") tryDraw(); else tryPass(); }
        else if (b === "c") tryDraw();
        else if (b === "b") { focus.zone = "hand"; }
        if (focus.zone === "pass" && !E.canPass(st)) focus.zone = "deck";
      },
      pointer(type, x, y) {
        if (type === "move" || type === "down") { const h = humanTurn() && !picker ? handHit(x, y) : -1; if (h !== hover) { hover = h; ctx.dirty(); } if (type === "down") curOn = false; return; }
        if (type !== "up") return;
        if (summary) return nextRound();
        if (cover) return reveal();
        if (picker) { const k = pickRects().findIndex((r) => inR(r, x, y)); if (k >= 0) choose(k); else { picker = null; ctx.dirty(); } return; }
        if (!humanTurn()) return;
        if (inR(deckR, x, y)) return tryDraw();
        if (E.canPass(st) && inR(passR, x, y)) return tryPass();
        const i = handHit(x, y);
        if (i >= 0) { focus = { zone: "hand", i }; tryPlay(i); }
      },
      serialize: () => ({ st, scores, round, summary }),
      draw(g) {
        const now = performance.now(), sc = scale(), t = now / 1000;
        drawFelt(g, W, H, "#1d6b45");
        // table rim
        g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 3;
        g.beginPath(); g.ellipse(W / 2, midY, W * 0.44, (T.y1 - T.y0) * 0.5, 0, 0, TAU); g.stroke();
        // direction arrows
        if (n > 2) {
          g.save(); g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 6; g.lineCap = "round";
          const rx = W * 0.4, ry = (T.y1 - T.y0) * 0.42;
          for (const a0 of [0.15, Math.PI + 0.15]) {
            g.beginPath(); g.ellipse(W / 2, midY, rx, ry, 0, a0, a0 + 0.9, false); g.stroke();
            const a = st.dir > 0 ? a0 + 0.9 : a0, ex = W / 2 + Math.cos(a) * rx, ey = midY + Math.sin(a) * ry, tg = a + (st.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
            g.beginPath(); g.moveTo(ex + Math.cos(tg + 2.6) * 18, ey + Math.sin(tg + 2.6) * 18); g.lineTo(ex, ey); g.lineTo(ex + Math.cos(tg - 2.6) * 18, ey + Math.sin(tg - 2.6) * 18); g.stroke();
          }
          g.restore();
        }
        // opponents
        for (const p of others()) {
          const r = oppRect(p), active = st.turn === p && !st.over;
          fillRR(g, r.x, r.y, r.w, r.h, 18, active ? "rgba(0,0,0,.38)" : "rgba(0,0,0,.24)");
          if (active) { g.strokeStyle = pcol(p); g.lineWidth = 4 + Math.sin(t * 5) * 1.5; rr(g, r.x, r.y, r.w, r.h, 18).stroke(); }
          circle(g, r.x + 26, r.y + 30, 11, pcol(p));
          const cnt = st.hands[p].length - seatHide[p], shownCnt = dealt ? Math.min(dealt[p], cnt) : cnt;
          text(g, names[p], r.x + 46, r.y + 30, { size: F, align: "left", color: "#fff" });
          text(g, `${shownCnt} card${shownCnt === 1 ? "" : "s"}${thinking && active ? " · thinking…" : ""}${to100 ? " · " + scores[p] + " pts" : ""}`, r.x + 18, r.y + 62, { size: F * 0.72, align: "left", color: "rgba(255,255,255,.75)", weight: 600 });
          const bw = wide ? 50 : 46, bh = bw * 1.4, bx0 = wide ? r.x + Math.min(240, r.w * 0.42) : r.x + 18, by0 = wide ? r.y + (r.h - bh) / 2 : r.y + r.h - bh - 10;
          const show = Math.min(shownCnt, 14), room = r.x + r.w - 18 - bw - bx0, stp = show > 1 ? Math.min(bw * 0.6, room / (show - 1)) : 0;
          for (let k = 0; k < show; k++) drawCard(g, null, bx0 + k * stp, by0, bw, bh, { scale: sc, back: "#9c2a22" });
          if (shownCnt === 1 && !st.over) text(g, "Last card!", r.x + r.w - 16, wide ? r.y + r.h - 18 : r.y + 30, { size: F * 0.7, align: "right", color: "#ffd43b" });
        }
        // deck
        const left = E.stockLeft(st), canD = humanTurn() && E.canDraw(st);
        for (let k = Math.min(4, Math.ceil(st.stock.length / 8)); k >= 0; k--) if (st.stock.length || k === 0) {
          if (!st.stock.length) { g.strokeStyle = "rgba(255,255,255,.25)"; g.setLineDash([8, 6]); g.lineWidth = 3; rr(g, deckR.x, deckR.y, cw, ch, 10).stroke(); g.setLineDash([]); break; }
          drawCard(g, null, deckR.x - k * 1.5, deckR.y - k * 1.5, cw, ch, { scale: sc, back: "#9c2a22" });
        }
        if (canD) { g.strokeStyle = "rgba(255,230,120,.9)"; g.lineWidth = 4 + Math.sin(t * 5) * 1.5; rr(g, deckR.x - 8, deckR.y - 8, cw + 10, ch + 10, 12).stroke(); }
        if (curOn && humanTurn() && focus.zone === "deck") { g.strokeStyle = "#fff"; g.lineWidth = 5; rr(g, deckR.x - 13, deckR.y - 13, cw + 20, ch + 20, 14).stroke(); }
        { const lt = st.pending && humanTurn() ? `Draw ${st.pending}` : left ? `Deck ${left}` : "Empty", lw = Math.max(90, lt.length * F * 0.5);
          fillRR(g, deckR.x + cw / 2 - lw / 2, deckR.y + ch - 22, lw, 40, 20, st.pending && humanTurn() ? "#e5484d" : "rgba(0,0,0,.6)");
          text(g, lt, deckR.x + cw / 2, deckR.y + ch - 1, { size: F * 0.78, color: "#fff" }); }
        // discard pile
        const vis = st.discard.length - discardHide;
        for (let k = Math.max(0, vis - 3); k < vis; k++) {
          const c = st.discard[k], rot = (((c.s * 13 + c.r) * 37) % 17 - 8) * 0.012;
          g.save(); g.translate(discR.x + cw / 2, discR.y + ch / 2); g.rotate(rot);
          drawCard(g, { ...c, up: true }, -cw / 2, -ch / 2, cw, ch, { scale: sc }); g.restore();
        }
        // current suit badge
        const topC = E.top(st), sx = discR.x + cw + (wide ? 70 : 52), sy = discR.y + ch * 0.32, R = wide ? 40 : 44;
        if (!(discardHide && vis <= 0)) {
          circle(g, sx, sy, R + 4, topC && topC.r === 8 ? "#ffd43b" : "rgba(255,255,255,.35)");
          circle(g, sx, sy, R, "#fffdf8");
          g.fillStyle = SUIT_COL[st.suit]; suitPath(g, st.suit, sx, sy, R * 1.1); g.fill();
          if (ctx.pal.shapes || wide) text(g, E.SUIT_NAMES[st.suit], sx, sy + R + 22, { size: F * 0.72, color: "rgba(255,255,255,.85)" });
        }
        if (st.pending) { fillRR(g, discR.x + cw - 34, discR.y - 22, 76, 50, 25, "#e5484d"); text(g, "+" + st.pending, discR.x + cw + 4, discR.y + 4, { size: F * 1.1, color: "#fff" }); }
        // pass button
        if (humanTurn() && E.canPass(st)) {
          fillRR(g, passR.x, passR.y, passR.w, passR.h, 18, "#f2b705");
          text(g, st.drew ? "Pass" : "Pass (stuck)", passR.x + passR.w / 2, passR.y + passR.h / 2 + 1, { size: F * 1.05, color: "#2a1d00" });
          if (curOn && focus.zone === "pass") { g.strokeStyle = "#fff"; g.lineWidth = 5; rr(g, passR.x - 6, passR.y - 6, passR.w + 12, passR.h + 12, 22).stroke(); }
        }
        // message line
        const msgY = deckR.y + ch + (wide ? 50 : 72);
        const who = st.over ? "" : thinking ? `${names[st.turn]} is thinking…` : humanTurn() ? (pass ? `${names[st.turn]}, your turn` : "Your turn") : "";
        if (msg) text(g, msg, W / 2, msgY - (who ? F * 1.1 : 0), { size: F * 0.8, color: "rgba(255,255,255,.9)", weight: 600 });
        if (who) text(g, who, W / 2, msgY + 4, { size: F * 0.9, color: "#ffe9a0" });
        // my hand
        const me = persp();
        if (!cover) {
          if (!pass || shown >= 0) {
            const L = handLayout();
            text(g, pass ? `${names[me]}'s hand` : "Your hand", A.x + 6, A.y + 18, { size: F * 0.8, align: "left", color: pcol(me) });
            if (to100) text(g, `${scores[me]} pts`, A.x + A.w - 6, A.y + 18, { size: F * 0.8, align: "right", color: "rgba(255,255,255,.8)" });
            const lim = dealt ? dealt[me] : L.length;
            L.forEach((q, k) => {
              if (k >= lim || handHide.has(cardName(q.c))) return;
              let [x, y] = flyer.at(q.c, q.x, q.y);
              if (hover === q.i && q.legal) y -= 8;
              drawCard(g, q.c, x, y, cw, ch, { scale: sc });
              if (humanTurn() && !q.legal) { g.fillStyle = "rgba(10,25,18,.42)"; rr(g, x, y, cw, ch, cw * 0.09).fill(); }
              if (curOn && humanTurn() && focus.zone === "hand" && focus.i === q.i) { g.strokeStyle = "#fff"; g.lineWidth = 5 + Math.sin(t * 6); rr(g, x - 5, y - 5, cw + 10, ch + 10, 12).stroke(); }
            });
          }
        }
        // flying cards
        for (const a of anims) {
          if (a.t < 0) continue;
          const k = ease.inOut(clamp(a.t / a.dur, 0, 1)), x = a.x0 + (a.x1 - a.x0) * k, y = a.y0 + (a.y1 - a.y0) * k - Math.sin(k * Math.PI) * 30;
          g.save(); g.translate(x + cw / 2, y + ch / 2); g.rotate((1 - k) * 0.4);
          g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 14; g.shadowOffsetY = 6;
          drawCard(g, a.up && a.c ? { ...a.c, up: true } : null, -cw / 2, -ch / 2, cw, ch, { scale: sc, back: "#9c2a22" });
          g.restore();
        }
        parts.draw(g);
        // suit picker
        if (picker) {
          g.fillStyle = "rgba(5,20,12,.72)"; g.fillRect(0, 0, W, H);
          text(g, "Choose the new suit", W / 2, midY - 120, { size: F * 1.3, color: "#fff" });
          pickRects().forEach((r, s) => {
            fillRR(g, r.x, r.y, r.w, r.h, 22, "#fffdf8");
            if (s === pickI) { g.strokeStyle = "#ffd43b"; g.lineWidth = 7; rr(g, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 26).stroke(); }
            g.fillStyle = SUIT_COL[s]; suitPath(g, s, r.x + r.w / 2, r.y + r.h * 0.44, r.w * 0.55); g.fill();
            text(g, E.SUIT_NAMES[s], r.x + r.w / 2, r.y + r.h - 20, { size: F * 0.75, color: SUIT_COL[s] });
          });
          text(g, "Tap outside (or X) to cancel", W / 2, midY + 150, { size: F * 0.7, color: "rgba(255,255,255,.7)", weight: 500 });
        }
        // pass-and-play cover
        if (cover) {
          const p = st.turn;
          const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, "#0c2f20"); grd.addColorStop(1, "#04140c");
          g.fillStyle = grd; g.fillRect(0, 0, W, H);
          for (let k = 0; k < 3; k++) { g.save(); g.translate(W / 2 + (k - 1) * 70, H / 2 - 190); g.rotate((k - 1) * 0.25); drawCard(g, null, -55, -77, 110, 154, { scale: sc, back: "#9c2a22" }); g.restore(); }
          text(g, `Pass to ${names[p]}`, W / 2, H / 2 - 50, { size: F * 1.8, color: pcol(p) });
          text(g, msg || "Hands stay hidden until you're ready.", W / 2, H / 2 - 4, { size: F * 0.75, color: "rgba(255,255,255,.75)", weight: 500 });
          fillRR(g, coverBtn.x, coverBtn.y, coverBtn.w, coverBtn.h, 24, pcol(p));
          text(g, `I'm ${names[p]} — show my cards`, W / 2, coverBtn.y + coverBtn.h / 2 + 1, { size: F * 0.95, color: "#fff", shadow: "rgba(0,0,0,.35)" });
        }
        // round summary
        if (summary) {
          g.fillStyle = "rgba(4,16,10,.82)"; g.fillRect(0, 0, W, H);
          const bw = Math.min(W - 40, 620), bh = 170 + n * 54, bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
          fillRR(g, bx, by, bw, bh, 26, "#123f2b");
          text(g, `Round ${round}: ${names[summary.w]} ${summary.blocked ? "wins a blocked round" : "went out"}`, W / 2, by + 44, { size: F, color: "#fff" });
          text(g, `+${summary.pts} points`, W / 2, by + 82, { size: F * 0.85, color: "#ffd43b" });
          names.forEach((nm, p) => {
            const y = by + 126 + p * 54;
            circle(g, bx + 40, y, 10, pcol(p));
            text(g, nm, bx + 62, y, { size: F * 0.9, align: "left", color: "#fff", weight: p === summary.w ? 800 : 600 });
            text(g, String(scores[p]), bx + bw - 40, y, { size: F * 0.95, align: "right", color: "#fff" });
          });
          text(g, Math.max(...scores) >= 100 ? "Tap to see the result" : "Tap (or A) for the next round · first to 100 wins", W / 2, by + bh - 28, { size: F * 0.7, color: "rgba(255,255,255,.75)", weight: 500 });
        }
      },
    };
  },
};
