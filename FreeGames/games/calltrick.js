// Call & Trick — a trick-taking card game with calls: say how many tricks you'll take, then take
// exactly that many. You against three computer players, over a match of rounds of different sizes.
import { newMatch, deal, bidOptions, bid, legal, play, finishRound, matchOver, leaders, aiBid, aiPlay, validMatch, validRound, sameCard, PLAYERS } from "../logic/calltrick.js";
import { drawCard, drawFelt, suitPath } from "../logic/cards.js";
import { text, fillRR, rr, clamp } from "../lib/draw.js";

const NAMES = ["You", "Maple", "Otto", "Ivy"];
const SUIT_WORD = ["spades", "hearts", "diamonds", "clubs"];
const SUIT_CH = ["♠", "♥", "♦", "♣"];
const RANK_WORD = ["", "ace", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king"];
const say = (c) => `${RANK_WORD[c.r]} of ${SUIT_WORD[c.s]}`;
const face = (c) => ({ s: c.s, r: c.r, up: true });

export default {
  size: (aspect) => (aspect >= 1 ? [1200, clamp(Math.round(1200 / aspect), 660, 900)] : [720, clamp(Math.round(720 / aspect), 1060, 1500)]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const roundSeed = (k) => (ctx.seed ^ Math.imul(k + 1, 2654435761)) >>> 0;
    let m, r, summary = null;
    if (saved) {
      if (!validMatch(saved.m) || (!saved.summary && !validRound(saved.r))) throw new Error("calltrick: bad save");
      m = saved.m; r = saved.r; summary = saved.summary || null;
    } else {
      m = newMatch(String(ctx.opt("length") || "short"));
      m.dealer = 3; // you call first in the first round
      r = deal(m, mulberryFor(0));
    }
    function mulberryFor(k) { let a = roundSeed(k); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    /* ---------------------------------------------------------- layout */
    const ch = wide ? clamp(H * 0.24, 120, 170) : clamp(W * 0.27, 130, 190), cw = ch / 1.4;
    const handY = H - ch - (wide ? 24 : 40);
    const seat = wide
      ? [[W / 2, handY - 10], [150, H * 0.42], [W / 2, 90], [W - 150, H * 0.42]]
      : [[W / 2, handY - 10], [100, H * 0.36], [W / 2, 120], [W - 100, H * 0.36]];
    const mid = [W / 2, wide ? H * 0.42 : H * 0.4];
    const trickPos = (p) => { const d = wide ? [[0, ch * 0.42], [-cw * 1.15, 0], [0, -ch * 0.42], [cw * 1.15, 0]][p] : [[0, ch * 0.5], [-cw * 0.9, 0], [0, -ch * 0.5], [cw * 0.9, 0]][p]; return [mid[0] + d[0] - cw / 2, mid[1] + d[1] - ch / 2]; };
    function handLayout() {
      const h = r.hands[0], n = h.length, out = [];
      if (!n) return out;
      const avail = W - 40 - cw, step = n > 1 ? Math.min(cw * 0.9, avail / (n - 1)) : 0;
      const x0 = (W - (cw + step * (n - 1))) / 2;
      const ok = myTurn() && r.phase === "play" ? legal(r, 0) : [];
      for (let i = 0; i < n; i++) {
        const isLegal = ok.some((c) => sameCard(c, h[i]));
        out.push({ c: h[i], i, x: x0 + i * step, y: handY - (i === sel && myTurn() && r.phase === "play" ? 26 : isLegal ? 10 : 0), w: i === n - 1 ? cw : step, legal: isLegal });
      }
      return out;
    }
    function bidButtons() {
      if (r.phase !== "bid" || r.turn !== 0 || summary) return [];
      const opts = Array.from({ length: r.size + 1 }, (_, b) => b), allowed = bidOptions(r);
      const bw = Math.min(84, (W - 40) / opts.length - 8), y = handY - (wide ? 110 : 130);
      const x0 = (W - opts.length * (bw + 8) + 8) / 2;
      return opts.map((b, k) => ({ b, x: x0 + k * (bw + 8), y, w: bw, h: 64, on: allowed.includes(b) }));
    }
    const nextBtn = () => (summary ? { x: W / 2 - 150, y: mid[1] + (wide ? 150 : 230), w: 300, h: 70 } : null);

    /* ------------------------------------------------------------ state */
    let sel = 0, bidSel = 0, busy = false, gone = false, hold = 0, shown = null, cursorOn = !!ctx.tv, streak = 0;
    const myTurn = () => !summary && !busy && hold <= 0 && r.turn === 0 && r.phase !== "done";
    function hud() { ctx.hud({ Round: `${Math.min(m.round + 1, m.rounds.length)}/${m.rounds.length}`, Trumps: SUIT_CH[r.trump], You: m.scores[0], Call: r.bids[0] == null ? "—" : `${r.won[0]}/${r.bids[0]}` }); }
    function situation() {
      if (summary) return summaryText();
      const h = r.hands[0].map(say).join(", ");
      const calls = r.bids.map((b, p) => (b == null ? null : `${NAMES[p]} ${b}${r.phase === "play" ? ` (has ${r.won[p]})` : ""}`)).filter(Boolean).join(", ");
      const trick = r.trick.map((x) => `${NAMES[x.p]} played ${say(x.c)}`).join(", ");
      return `Round ${m.round + 1} of ${m.rounds.length}, ${r.size} cards. Trumps are ${SUIT_WORD[r.trump]}. Your hand: ${h || "empty"}. ${calls ? "Calls: " + calls + "." : ""} ${trick ? "This trick: " + trick + "." : ""} ${myTurn() ? (r.phase === "bid" ? "Your call." : "Your turn to play.") : NAMES[r.turn] + " to " + (r.phase === "bid" ? "call." : "play.")}`;
    }
    const summaryText = () => `Round over. ${summary.rows.map((x) => `${NAMES[x.p]}: called ${x.bid}, took ${x.won}, ${x.pts ? "plus " + x.pts : "no points"}`).join(". ")}. Totals: ${m.scores.map((s, p) => NAMES[p] + " " + s).join(", ")}.`;

    function afterAction() { hud(); ctx.save(); ctx.dirty(); step(); }
    function doBid(b) {
      if (!myTurn() || r.phase !== "bid") return;
      if (!bidOptions(r).includes(b)) { ctx.sfx("error"); ctx.announce(b > r.size ? `You can call at most ${r.size}.` : `As the dealer you can't call ${b}: the calls would add up to ${r.size}.`); return; }
      bid(r, b); ctx.sfx("select");
      ctx.announce(`You call ${b}.${r.phase === "play" ? " " + (r.turn === 0 ? "You lead." : NAMES[r.turn] + " leads.") : ""}`);
      sel = 0; afterAction();
    }
    function doPlay(i) {
      if (!myTurn() || r.phase !== "play") return;
      const c = r.hands[0][i];
      if (!c) return;
      if (!legal(r, 0).some((x) => sameCard(x, c))) { ctx.sfx("error"); ctx.announce(`You must follow ${SUIT_WORD[r.trick[0].c.s]}.`); return; }
      playCard(c);
    }
    function playCard(c) {
      const p = r.turn, res = play(r, c);
      if (!res.ok) return;
      ctx.sfx("card"); if (p === 0) ctx.haptic("tap");
      let line = `${NAMES[p]} ${p === 0 ? "play" : "plays"} the ${say(c)}`;
      if (res.trickDone) {
        shown = r.last.trick; hold = ctx.reducedMotion ? 1 : 1.3;
        line += `. ${NAMES[res.winner]} ${res.winner === 0 ? "take" : "takes"} the trick${res.winner === 0 ? ` (${r.won[0]} of ${r.bids[0]})` : ""}.`;
        if (res.winner === 0) ctx.sfx("coin");
      }
      ctx.announce(line);
      sel = Math.min(sel, Math.max(0, r.hands[0].length - 1));
      afterAction();
    }
    function step() {
      if (gone || summary || busy || hold > 0) return;
      if (r.phase === "done") { endRound(); return; }
      if (r.turn === 0) {
        if (r.phase === "bid") { const o = bidOptions(r); bidSel = o.includes(bidSel) ? bidSel : o[0]; ctx.announce(`Your call. You hold ${r.hands[0].map(say).join(", ")}. Trumps are ${SUIT_WORD[r.trump]}.`); }
        else { const ok = legal(r, 0); const k = r.hands[0].findIndex((c) => ok.some((x) => sameCard(x, c))); if (k >= 0 && !ok.some((x) => sameCard(x, r.hands[0][sel]))) sel = k; }
        hud(); ctx.dirty();
        return;
      }
      busy = true;
      ctx.later(() => {
        busy = false;
        if (gone || summary) return;
        const rng = ctx.rng;
        if (r.phase === "bid") { const b = aiBid(r, ctx.diff, rng), p = r.turn; bid(r, b); ctx.sfx("click"); ctx.announce(`${NAMES[p]} calls ${b}.`); afterAction(); }
        else if (r.phase === "play") playCard(aiPlay(r, ctx.diff, rng));
      }, r.phase === "bid" ? 550 : ctx.diff === 0 ? 750 : 600);
    }
    function endRound() {
      const myHit = r.bids[0] === r.won[0];
      const pts = finishRound(m, r);
      summary = { rows: r.bids.map((b, p) => ({ p, bid: b, won: r.won[p], pts: pts[p] })) };
      streak = myHit ? streak + 1 : 0;
      if (myHit && r.bids[0] >= 4) ctx.badge("bold");
      if (streak >= 4) ctx.badge("streak");
      ctx.sfx(myHit ? "win" : "lose");
      ctx.announce(summaryText() + (matchOver(m) ? " That was the last round." : " Press OK for the next round."), { assertive: true });
      hud(); ctx.save(); ctx.dirty();
    }
    function nextRound() {
      if (!summary) return;
      if (matchOver(m)) { finishMatch(); return; }
      summary = null; shown = null;
      r = deal(m, mulberryFor(m.round));
      sel = 0;
      ctx.sfx("deal");
      ctx.announce(`Round ${m.round + 1}: ${r.size} card${r.size === 1 ? "" : "s"} each. The turned-up card is the ${say(r.turnup)}: ${SUIT_WORD[r.trump]} are trumps.`);
      afterAction();
    }
    let ended = false;
    function finishMatch() {
      if (ended) return;
      ended = true;
      const top = leaders(m), won = top.includes(0);
      if (won) { ctx.badge("win"); if (ctx.diff === 2) ctx.badge("sharp"); }
      const detail = m.scores.map((s, p) => `${NAMES[p]} ${s}`).join(" · ");
      ctx.end({ won, score: m.scores[0], title: won ? (top.length > 1 ? "Shared first place!" : "You win the match!") : `${NAMES[top[0]]} wins the match`, detail });
    }

    hud();
    if (!saved) ctx.announce(`Call and Trick. Round 1: ${r.size} cards each. The turned-up card is the ${say(r.turnup)}: ${SUIT_WORD[r.trump]} are trumps.`);
    step();

    return {
      get animating() { return true; },
      update(dt) {
        if (hold > 0) { hold -= dt; if (hold <= 0) { shown = null; hold = 0; hud(); ctx.dirty(); step(); } }
      },
      button(b, p, repeat) {
        if (summary) { if (b === "a" && !repeat) nextRound(); else if (b === "c" && !repeat) ctx.announce(summaryText()); return; }
        if (b === "c" && !repeat) { ctx.announce(situation()); return; }
        if (!myTurn()) return;
        cursorOn = true;
        if (r.phase === "bid") {
          const o = bidOptions(r);
          if (b === "left" || b === "down") { bidSel = o[Math.max(0, o.indexOf(bidSel) - 1)] ?? o[0]; ctx.sfx("move"); ctx.announce(`Call ${bidSel}`); }
          else if (b === "right" || b === "up") { bidSel = o[Math.min(o.length - 1, o.indexOf(bidSel) + 1)] ?? o[0]; ctx.sfx("move"); ctx.announce(`Call ${bidSel}`); }
          else if (b === "a" && !repeat) doBid(bidSel);
          ctx.dirty();
          return;
        }
        const n = r.hands[0].length;
        if (b === "left" || b === "right") {
          sel = (sel + (b === "left" ? -1 : 1) + n) % n;
          const c = r.hands[0][sel], ok = legal(r, 0).some((x) => sameCard(x, c));
          ctx.sfx("move"); ctx.announce(`${say(c)}${ok ? "" : ", can't play this now"}`); ctx.dirty();
        } else if (b === "a" && !repeat) doPlay(sel);
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "i") { ctx.announce(situation(), { assertive: true }); return true; }
        if (/^[0-9]$/.test(k) && myTurn() && r.phase === "bid") { doBid(Number(k)); return true; }
        return false;
      },
      pointer(type, x, y, e) {
        if (type !== "down") return;
        const nb = nextBtn();
        if (nb) { if (x >= nb.x && x <= nb.x + nb.w && y >= nb.y && y <= nb.y + nb.h) nextRound(); return; }
        for (const bt of bidButtons()) if (x >= bt.x && x <= bt.x + bt.w && y >= bt.y && y <= bt.y + bt.h) { cursorOn = false; doBid(bt.b); return; }
        const cards = handLayout();
        for (let k = cards.length - 1; k >= 0; k--) {
          const c = cards[k];
          if (x >= c.x && x <= c.x + (k === cards.length - 1 ? cw : c.w) && y >= c.y && y <= c.y + ch) {
            cursorOn = false;
            const touch = e && (e.pointerType === "touch" || e.pointerType === "pen");
            if (touch && sel !== c.i) { sel = c.i; ctx.sfx("select"); ctx.announce(`${say(c.c)}. Tap again to play.`); ctx.dirty(); return; }
            sel = c.i; doPlay(c.i);
            return;
          }
        }
      },
      serialize: () => (ended ? null : { m, r, summary }),
      destroy() { gone = true; },
      get debug() { return { m, r, summary, busy, hold, sel, bidSel, my: myTurn(), cards: handLayout().map(({ i, x, y, w, legal: lg }) => ({ i, x, y, w, legal: lg })), bids: bidButtons(), next: nextBtn(), cw, ch, ended }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function seatPanel(g, p) {
      const [x, y] = seat[p];
      const w = wide ? 200 : 180, h = 74;
      const bx = p === 0 ? (wide ? 40 : W / 2 - w / 2) : x - w / 2, by = p === 0 ? (wide ? handY - 100 : handY - 300) : y - h / 2;
      const act = !summary && r.turn === p && r.phase !== "done" && hold <= 0;
      fillRR(g, bx, by, w, h, 14, act ? "rgba(255,255,255,.28)" : "rgba(0,0,0,.35)");
      if (act) { g.strokeStyle = ctx.pal.warn; g.lineWidth = 3; rr(g, bx, by, w, h, 14).stroke(); }
      text(g, NAMES[p], bx + 14, by + 22, { size: 19, color: "#fff", align: "left", weight: 800 });
      text(g, `${m.scores[p]} pts`, bx + w - 14, by + 22, { size: 17, color: "#e8f5ec", align: "right" });
      const callTxt = r.bids[p] == null ? (r.phase === "bid" ? "calling…" : "") : `call ${r.bids[p]} · took ${r.won[p]}`;
      const hit = r.bids[p] != null && r.won[p] === r.bids[p], over = r.bids[p] != null && r.won[p] > r.bids[p];
      text(g, callTxt, bx + 14, by + 52, { size: 16, color: over ? "#ffc0b0" : hit ? "#c8ffd8" : "#e8f5ec", align: "left" });
      if (hit && ctx.pal.shapes) text(g, "✓", bx + w - 18, by + 52, { size: 18, color: "#c8ffd8" });
      if (over && ctx.pal.shapes) text(g, "▲", bx + w - 18, by + 52, { size: 15, color: "#ffc0b0" });
      if (p !== 0) { const n = r.hands[p].length; for (let k = 0; k < Math.min(n, 8); k++) drawCard(g, null, bx + 14 + k * 12, by + h + 6, 26, 36, { back: "#2a5f9e" }); }
    }
    function drawAll(g) {
      drawFelt(g, W, H, "#1d5f6b");
      // trumps
      const tw = wide ? 90 : 80, th = tw * 1.4, tx = wide ? 30 : 20, ty = wide ? 24 : 24;
      drawCard(g, face(r.turnup), tx, ty, tw, th);
      text(g, "Trumps", tx + tw + 14, ty + 24, { size: 17, color: "#e8f5ec", align: "left" });
      g.fillStyle = r.trump === 1 || r.trump === 2 ? "#ff8a8a" : "#ffffff"; suitPath(g, r.trump, tx + tw + 34, ty + 62, 34); g.fill();
      text(g, SUIT_WORD[r.trump], tx + tw + 58, ty + 62, { size: 17, color: "#e8f5ec", align: "left" });
      text(g, `Round ${Math.min(m.round + 1, m.rounds.length)} / ${m.rounds.length}`, W - 24, 34, { size: 18, color: "#e8f5ec", align: "right" });
      for (let p = 1; p < PLAYERS; p++) seatPanel(g, p);
      seatPanel(g, 0);
      // trick in the middle
      const plays = shown || r.trick;
      for (const x of plays) { const [px, py] = trickPos(x.p); drawCard(g, face(x.c), px, py, cw, ch); }
      if (shown && r.last) { const [px, py] = trickPos(r.last.winner); g.strokeStyle = ctx.pal.good; g.lineWidth = 5; rr(g, px - 4, py - 4, cw + 8, ch + 8, 12).stroke(); }
      // your hand
      for (const c of handLayout()) {
        drawCard(g, face(c.c), c.x, c.y, cw, ch);
        if (myTurn() && r.phase === "play" && !c.legal) { g.fillStyle = "rgba(0,0,0,.38)"; rr(g, c.x, c.y, c.i === r.hands[0].length - 1 ? cw : c.w, ch, 8).fill(); }
        if (c.i === sel && myTurn() && r.phase === "play" && (cursorOn || ctx.tv)) { g.strokeStyle = "#ffd23f"; g.lineWidth = 4; rr(g, c.x - 3, c.y - 3, cw + 6, ch + 6, 10).stroke(); }
      }
      // calling
      const bb = bidButtons();
      if (bb.length) {
        text(g, "How many tricks will you take?", W / 2, bb[0].y - 26, { size: 22, color: "#fff", weight: 800 });
        for (const bt of bb) {
          const focus = bt.b === bidSel;
          fillRR(g, bt.x, bt.y, bt.w, bt.h, 14, !bt.on ? "rgba(0,0,0,.35)" : focus ? "#ffd23f" : "rgba(255,255,255,.88)");
          text(g, String(bt.b), bt.x + bt.w / 2, bt.y + bt.h / 2, { size: 28, color: !bt.on ? "rgba(255,255,255,.35)" : "#1d2b30", weight: 800 });
          if (!bt.on) { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(bt.x + 10, bt.y + bt.h - 10); g.lineTo(bt.x + bt.w - 10, bt.y + 10); g.stroke(); }
        }
        if (r.turn === r.dealer) text(g, "You're the dealer: the calls can't add up to the number of tricks.", W / 2, bb[0].y + 88, { size: 15, color: "#e8f5ec" });
      } else if (!summary && r.turn !== 0 && hold <= 0) text(g, `${NAMES[r.turn]} is ${r.phase === "bid" ? "calling" : "playing"}…`, mid[0], mid[1] + (wide ? ch * 0.95 : ch * 1.1), { size: 18, color: "#e8f5ec" });
      // round summary
      if (summary) {
        const w = Math.min(W - 40, 560), h = wide ? 330 : 400, x = (W - w) / 2, y = mid[1] - h / 2 - 10;
        fillRR(g, x, y, w, h, 20, "rgba(8,30,34,.92)");
        text(g, matchOver(m) ? "Final round over" : "Round over", W / 2, y + 40, { size: 26, color: "#fff", weight: 800 });
        summary.rows.forEach((row, k) => {
          const yy = y + 90 + k * (wide ? 44 : 56);
          text(g, NAMES[row.p], x + 30, yy, { size: 20, color: "#fff", align: "left", weight: 700 });
          text(g, `called ${row.bid} · took ${row.won}`, x + w * 0.38, yy, { size: 18, color: "#d8eee8", align: "left" });
          text(g, row.pts ? `+${row.pts}` : "+0", x + w - 120, yy, { size: 20, color: row.pts ? "#c8ffd8" : "#ffc0b0", align: "right", weight: 800 });
          text(g, String(m.scores[row.p]), x + w - 30, yy, { size: 20, color: "#fff", align: "right" });
        });
        const nb = nextBtn();
        fillRR(g, nb.x, nb.y, nb.w, nb.h, 16, "#ffd23f");
        text(g, matchOver(m) ? "See the result" : "Next round", nb.x + nb.w / 2, nb.y + nb.h / 2, { size: 22, color: "#1d2b30", weight: 800 });
      }
    }
  },
};
