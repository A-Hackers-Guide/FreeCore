// Fish Pond — ask the other players for sea creatures, go fishing, make sets of four.
import { NAMES, PLURAL, KINDS, newGame, ask, fish, kindsIn, count, targets, aiAsk, winners, totalSets, cleanState } from "../logic/fishpond.js";
import { text, fillRR, rr, circle, particles, shade, alpha, focusRing, TAU } from "../lib/draw.js";

const BUDDIES = ["Coral", "Finn", "Pearl"];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default {
  size: (aspect) => (aspect >= 1.15 ? [1120, 700] : [680, Math.round(Math.min(1320, Math.max(1000, 680 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const N = 1 + (Math.min(3, Math.max(1, Number(String(ctx.mode).slice(1)) || 1)));
    const level = ctx.diff ?? 1;
    const labelsOpt = ["both", "pics", "nums"].includes(ctx.opt("labels")) ? ctx.opt("labels") : "both";
    let showNums = labelsOpt === "nums";
    const calm = () => ctx.reducedMotion;
    const name = (p) => (p === 0 ? "You" : BUDDIES[p - 1]);
    // The computers play a little quicker than the player's own turns (with three of them, waiting for
    // your turn took half a minute); more computers = quicker still.
    const pace = (p, ms) => (p === 0 ? ms : Math.round(ms * (N > 2 ? 0.6 : 0.75)));
    const fx = particles(ctx.lowFx ? 60 : 200);

    let s = cleanState(saved?.s, N) || newGame(ctx.rng, N);
    let busy = false, over = false, sel = 0, target = 1, bubbles = [], flying = [], msg = "", turnSets = 0, pulse = 0, gone = false;
    if (!targets(s, 0).includes(target)) target = targets(s, 0)[0] ?? 1;

    /* ---------------------------------------------------------------- layout */
    const opps = Array.from({ length: N - 1 }, (_, i) => i + 1);
    const oppY = 16, oppH = wide ? 132 : 158;
    const oppW = (W - 40 - (opps.length - 1) * 14) / opps.length;
    const oppRect = (p) => ({ x: 20 + (p - 1) * (oppW + 14), y: oppY, w: oppW, h: oppH });
    function handLayout() {
      const ks = kindsIn(s.hands[0]), per = wide ? 9 : 5, rows = Math.max(1, Math.ceil(ks.length / per));
      const inRow = Math.min(Math.max(1, ks.length), per);
      const cw = Math.min(wide ? 112 : 118, (W - 40) / inRow - 10), ch = cw * 1.36;
      const top = H - 18 - rows * (ch + 16);
      const cards = ks.map((k, i) => {
        const r = Math.floor(i / per), c = i % per, n = Math.min(per, ks.length - r * per);
        const x = W / 2 - (n * (cw + 10) - 10) / 2 + c * (cw + 10);
        return { k, x, y: top + 10 + r * (ch + 16), w: cw, h: ch };
      });
      return { cards, top, cw, ch };
    }
    const midY = () => (oppY + oppH + handLayout().top - 50) / 2;
    const pondPos = () => ({ x: wide ? 150 : 110, y: midY() });
    const askBtn = () => { const w = wide ? 380 : 420; return { x: W / 2 - w / 2 + (wide ? 60 : 50), y: midY() + (wide ? 50 : 70), w, h: 70 }; };

    /* ------------------------------------------------------------------ flow */
    const hand = () => kindsIn(s.hands[0]);
    function hud() { ctx.hud({ Turn: over ? "—" : s.turn === 0 ? "You" : name(s.turn), "Your sets": s.sets[0].length, Pond: s.pond.length }); }
    const say = (p, t) => { bubbles = bubbles.filter((b) => b.p !== p).concat({ p, t, a: 0 }).slice(-2); ctx.dirty(); };
    function fly(k, from, to) {
      if (calm()) return;
      flying.push({ k, x0: from.x, y0: from.y, x1: to.x, y1: to.y, t: 0 });
    }
    const seat = (p) => { if (p === 0) return { x: W / 2, y: handLayout().top + 60 }; const r = oppRect(p); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

    function humanAsk() {
      if (busy || over || s.turn !== 0) return;
      const ks = hand();
      if (!ks.length) return;
      const k = ks[Math.min(sel, ks.length - 1)];
      if (!targets(s, 0).includes(target)) { target = targets(s, 0)[0]; if (target == null) return; }
      doAsk(0, target, k);
    }
    function doAsk(p, to, k) {
      busy = true;
      bubbles = [];
      say(p, p === 0 ? `${name(to)}, do you have any ${PLURAL[k]}?` : to === 0 ? `Do you have any ${PLURAL[k]}?` : `${name(to)}, any ${PLURAL[k]}?`);
      ctx.announce(p === 0 ? `You ask ${name(to)} for ${PLURAL[k]}.` : `${name(p)} asks ${to === 0 ? "you" : name(to)} for ${PLURAL[k]}.`);
      ctx.sfx("select");
      ctx.later(() => resolve(p, to, k), pace(p, calm() ? 600 : 1000));
    }
    function resolve(p, to, k) {
      const r = ask(s, p, to, k);
      if (!r.ok) { busy = false; return continueTurn(); }
      if (r.got) {
        say(to, to === 0 ? `Here you go: ${r.got} ${r.got === 1 ? NAMES[k] : PLURAL[k]}.` : "Yes! Here you go.");
        for (let i = 0; i < r.got; i++) fly(k, seat(to), seat(p));
        ctx.sfx("card"); ctx.haptic("tap");
        ctx.announce(`${to === 0 ? "You give" : name(to) + " gives"} ${p === 0 ? "you" : name(p)} ${r.got} ${r.got === 1 ? NAMES[k] : PLURAL[k]}. ${p === 0 ? "Go again!" : name(p) + " goes again."}`);
      } else {
        say(to, "No. Go fishing!");
        ctx.sfx("whoosh");
        ctx.announce(`${to === 0 ? "You don't" : name(to) + " doesn't"} have any. Go fishing!`);
      }
      ctx.later(() => afterFish(p, k, r), pace(p, r.got ? 700 : calm() ? 700 : 1100));
    }
    function afterFish(p, k, r) {
      if (r.drew != null) {
        fly(p === 0 ? r.drew : -1, pondPos(), seat(p));
        ctx.sfx("deal");
        if (p === 0) { msg = r.lucky ? `You caught a ${NAMES[k]}! Go again!` : `You caught a ${NAMES[r.drew]}.`; ctx.announce(msg); }
        else { msg = r.lucky ? `${name(p)} caught the ${NAMES[k]} and goes again!` : `${name(p)} goes fishing.`; ctx.announce(msg); }
        if (r.lucky) ctx.sfx("coin");
      } else if (!r.got) { msg = "The pond is empty."; ctx.announce(msg); }
      else msg = "";
      reportSets(p, r.sets);
      reportRefills(r.refills);
      ctx.later(() => { busy = false; continueTurn(); }, pace(p, r.drew != null ? (calm() ? 600 : 900) : 300));
    }
    function reportSets(p, sets) {
      if (!sets || !sets.length) return;
      for (const k of sets) {
        ctx.announce(`${p === 0 ? "You make" : name(p) + " makes"} a set of ${PLURAL[k]}!`);
        if (p === 0) { turnSets++; if (!ctx.lowFx) { const c = seat(0); fx.burst(c.x, c.y - 80, { n: 16, color: [ctx.pal.series[k % 8], "#ffd23f", "#fff"], speed: 160, life: 0.8 }); } }
      }
      ctx.sfx(p === 0 ? "combo" : "match");
      if (p === 0 && turnSets >= 3) ctx.badge("run");
    }
    function reportRefills(list) {
      for (const f of list || []) {
        ctx.announce(f.p === 0 ? `Your hand was empty, so you take a ${NAMES[f.card]} from the pond.` : `${name(f.p)}'s hand was empty, so ${name(f.p)} takes a card from the pond.`);
        reportSets(f.p, f.sets);
      }
    }
    function continueTurn() {
      if (gone) return;
      hud(); ctx.save();
      if (s.over || totalSets(s) === KINDS) return finish();
      const p = s.turn;
      if (p !== 0) turnSets = 0;
      if (!targets(s, p).length) {
        // nobody else holds cards: just go fishing
        busy = true;
        ctx.later(() => {
          const r = fish(s, p);
          if (r.ok) { fly(p === 0 ? r.drew : -1, pondPos(), seat(p)); msg = p === 0 ? `Nobody else has cards. You catch a ${NAMES[r.drew]}.` : `${name(p)} goes fishing.`; ctx.announce(msg); ctx.sfx("deal"); reportSets(p, r.sets); reportRefills(r.refills); }
          ctx.later(() => { busy = false; continueTurn(); }, 700);
        }, 700);
        return;
      }
      if (p === 0) {
        bubbles = bubbles.filter((b) => b.p !== 0);
        const ks = hand(); sel = Math.min(sel, Math.max(0, ks.length - 1));
        if (!targets(s, 0).includes(target)) target = targets(s, 0)[0];
        ctx.announce("Your turn. Pick a creature and who to ask.");
        return;
      }
      busy = true;
      ctx.later(() => {
        if (gone || s.turn !== p || over) { busy = false; return; }
        const a = aiAsk(s, p, level, ctx.rng);
        if (!a) { busy = false; return continueTurn(); }
        doAsk(p, a.to, a.k);
      }, pace(p, calm() ? 600 : 1000));
    }
    function finish() {
      over = true; busy = true; hud();
      const w = winners(s), mine = s.sets[0].length;
      const tie = w.length > 1 && w.includes(0), won = w.length === 1 && w[0] === 0;
      const tally = s.sets.map((x, i) => `${name(i)} ${x.length}`).join(" · ");
      if (won) { ctx.badge("win"); if (level >= 2) ctx.badge("sharp"); if (mine >= 7) ctx.badge("sweep"); }
      ctx.later(() => {
        if (tie) ctx.end({ score: mine, title: "It's a tie!", detail: tally });
        else ctx.end({ won, score: mine, title: won ? "You win the pond!" : `${name(w[0])} wins this time!`, detail: tally + (won ? "" : " · Great fishing!") });
      }, 1200);
    }

    hud();
    ctx.later(() => continueTurn(), 400);

    /* ----------------------------------------------------------------- input */
    function chooseTarget(p) { if (targets(s, 0).includes(p)) { target = p; ctx.sfx("move"); return true; } ctx.sfx("error"); return false; }
    return {
      get animating() { return true; },
      update(dt) {
        pulse += dt; fx.update(dt);
        for (const b of bubbles) b.a = Math.min(1, b.a + dt * 5);
        for (let i = flying.length - 1; i >= 0; i--) { flying[i].t += dt / 0.45; if (flying[i].t >= 1) flying.splice(i, 1); }
      },
      button(b, p, repeat) {
        if (over) return;
        const ks = hand();
        if (b === "left") { sel = (sel - 1 + ks.length) % Math.max(1, ks.length); ctx.sfx("move"); sayKind(); }
        else if (b === "right") { sel = (sel + 1) % Math.max(1, ks.length); ctx.sfx("move"); sayKind(); }
        else if (b === "up" || b === "down") {
          const t = targets(s, 0); if (!t.length) return;
          const i = t.indexOf(target); target = t[(i + (b === "down" ? 1 : -1) + t.length) % t.length];
          ctx.sfx("move"); ctx.announce("Ask " + name(target) + ", who has " + s.hands[target].length + " cards");
        } else if (b === "a" && !repeat) humanAsk();
      },
      key(e) { if (e.key === "n" || e.key === "N") { showNums = !showNums; ctx.toast(showNums ? "Numbers on" : "Numbers off"); return true; } return false; },
      pointer(type, x, y) {
        if (type !== "down" || over) return;
        const L = handLayout();
        const ci = L.cards.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y - 18 && y <= c.y + c.h);
        if (ci >= 0) {
          if (ci === sel && s.turn === 0 && !busy && targets(s, 0).length === 1) { humanAsk(); return; }
          sel = ci; ctx.sfx("select"); ctx.haptic("select"); sayKind(); return;
        }
        for (const p of opps) { const r = oppRect(p); if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { if (chooseTarget(p) && s.turn === 0 && !busy) humanAsk(); return; } }
        const ab = askBtn();
        if (x >= ab.x && x <= ab.x + ab.w && y >= ab.y && y <= ab.y + ab.h) humanAsk();
      },
      serialize: () => (over ? null : { s: JSON.parse(JSON.stringify(s)) }),
      destroy() { gone = true; },
      get debug() { return { s, busy, sel, target, over, cards: handLayout().cards, opps: opps.map(oppRect), ask: askBtn() }; },
      draw(g) { drawAll(g); },
    };
    function sayKind() { const k = hand()[sel]; if (k != null) ctx.announce(`${cap(PLURAL[k])}, you have ${count(s.hands[0], k)}`); }

    /* -------------------------------------------------------------- drawing */
    function kindCol(k) { const c = ctx.pal.series[k % 8]; return k >= 8 ? shade(c, -0.28) : c; }
    function creature(g, k, x, y, S) {
      const c = kindCol(k), d = shade(c, -0.45), r = S * 0.4;
      g.save(); g.translate(x, y);
      g.fillStyle = c; g.strokeStyle = d; g.lineWidth = Math.max(1.5, S * 0.035); g.lineJoin = "round"; g.lineCap = "round";
      const eye = (ex, ey, er = r * 0.12) => { circle(g, ex, ey, er, "#fff"); circle(g, ex, ey, er * 0.55, "#1b1b1f"); };
      const fs = () => { g.fill(); g.stroke(); };
      switch (k) {
        case 0: g.beginPath(); g.ellipse(-r * 0.1, 0, r * 0.75, r * 0.45, 0, 0, TAU); fs(); g.beginPath(); g.moveTo(r * 0.55, 0); g.lineTo(r, -r * 0.45); g.lineTo(r, r * 0.45); g.closePath(); fs(); eye(-r * 0.45, -r * 0.08); break;
        case 1: g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.42 : r; g.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } g.closePath(); fs(); eye(-r * 0.15, -r * 0.1, r * 0.09); eye(r * 0.15, -r * 0.1, r * 0.09); break;
        case 2: g.beginPath(); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { g.moveTo(sx * r * 0.4, r * 0.1 + i * r * 0.15); g.lineTo(sx * r * 0.85, r * 0.3 + i * r * 0.2); } g.stroke();
          g.beginPath(); g.ellipse(0, r * 0.15, r * 0.6, r * 0.38, 0, 0, TAU); fs();
          for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * r * 0.75, -r * 0.45, r * 0.22, 0, TAU); fs(); g.beginPath(); g.moveTo(sx * r * 0.45, 0); g.lineTo(sx * r * 0.68, -r * 0.3); g.stroke(); }
          eye(-r * 0.18, -r * 0.2); eye(r * 0.18, -r * 0.2); break;
        case 3: g.beginPath(); for (let i = 0; i < 4; i++) { const x0 = -r * 0.45 + i * r * 0.3; g.moveTo(x0, r * 0.1); g.quadraticCurveTo(x0 - r * 0.2, r * 0.55, x0 + r * 0.05, r * 0.9); } g.lineWidth = S * 0.08; g.strokeStyle = c; g.stroke(); g.lineWidth = Math.max(1.5, S * 0.035); g.strokeStyle = d;
          g.beginPath(); g.ellipse(0, -r * 0.15, r * 0.6, r * 0.55, 0, Math.PI, 0); g.lineTo(r * 0.6, r * 0.2); g.lineTo(-r * 0.6, r * 0.2); g.closePath(); fs(); eye(-r * 0.22, -r * 0.1); eye(r * 0.22, -r * 0.1); break;
        case 4: for (const [fx2, fy] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.45], [0.6, 0.45]]) { g.beginPath(); g.ellipse(fx2 * r, fy * r, r * 0.22, r * 0.12, fx2 * fy > 0 ? 0.6 : -0.6, 0, TAU); fs(); }
          g.beginPath(); g.arc(0, -r * 0.75, r * 0.2, 0, TAU); fs(); g.beginPath(); g.ellipse(0, 0, r * 0.6, r * 0.65, 0, 0, TAU); fs();
          g.strokeStyle = alpha("#000000", 0.35); g.beginPath(); g.moveTo(-r * 0.3, -r * 0.3); g.lineTo(r * 0.3, -r * 0.3); g.lineTo(r * 0.3, r * 0.3); g.lineTo(-r * 0.3, r * 0.3); g.closePath(); g.stroke(); break;
        case 5: g.lineWidth = S * 0.13; g.strokeStyle = d; g.beginPath(); g.moveTo(r * 0.05, -r * 0.55); g.quadraticCurveTo(r * 0.55, -r * 0.1, r * 0.05, r * 0.35); g.quadraticCurveTo(-r * 0.3, r * 0.65, 0, r * 0.85); g.arc(r * 0.15, r * 0.75, r * 0.15, Math.PI, Math.PI * 2.6); g.stroke();
          g.lineWidth = S * 0.09; g.strokeStyle = c; g.stroke(); g.lineWidth = Math.max(1.5, S * 0.035); g.strokeStyle = d;
          g.beginPath(); g.arc(0, -r * 0.62, r * 0.25, 0, TAU); fs(); g.beginPath(); g.moveTo(-r * 0.2, -r * 0.6); g.lineTo(-r * 0.6, -r * 0.5); g.lineTo(-r * 0.58, -r * 0.42); g.lineTo(-r * 0.15, -r * 0.48); fs(); eye(r * 0.02, -r * 0.68, r * 0.09); break;
        case 6: g.beginPath(); g.moveTo(-r * 0.9, r * 0.25); g.quadraticCurveTo(-r * 0.85, -r * 0.55, 0, -r * 0.5); g.quadraticCurveTo(r * 0.6, -r * 0.45, r * 0.6, 0); g.lineTo(r * 0.95, -r * 0.35); g.lineTo(r * 0.85, r * 0.15); g.quadraticCurveTo(r * 0.3, r * 0.5, -r * 0.9, r * 0.25); fs();
          eye(-r * 0.45, -r * 0.05); g.beginPath(); g.moveTo(-r * 0.3, -r * 0.55); g.quadraticCurveTo(-r * 0.4, -r * 0.85, -r * 0.6, -r * 0.9); g.moveTo(-r * 0.3, -r * 0.55); g.quadraticCurveTo(-r * 0.2, -r * 0.85, 0, -r * 0.9); g.strokeStyle = "#7fc8ff"; g.stroke(); break;
        case 7: g.beginPath(); for (let i = 0; i < 4; i++) { const x0 = -r * 0.36 + i * r * 0.24; g.moveTo(x0, r * 0.05); g.bezierCurveTo(x0 + r * 0.15, r * 0.35, x0 - r * 0.15, r * 0.6, x0, r * 0.9); } g.stroke();
          g.beginPath(); g.ellipse(0, 0, r * 0.62, r * 0.6, 0, Math.PI, 0); g.closePath(); g.globalAlpha = 0.9; fs(); g.globalAlpha = 1; eye(-r * 0.2, -r * 0.2, r * 0.09); eye(r * 0.2, -r * 0.2, r * 0.09); break;
        case 8: g.beginPath(); g.moveTo(0, r * 0.65); g.arc(0, r * 0.15, r * 0.8, Math.PI * 1.1, Math.PI * 1.9); g.closePath(); fs(); g.beginPath(); for (let i = 1; i < 6; i++) { const a = Math.PI * (1.1 + i * 0.8 / 6); g.moveTo(0, r * 0.65); g.lineTo(Math.cos(a) * r * 0.78, r * 0.15 + Math.sin(a) * r * 0.78); } g.stroke(); g.beginPath(); g.rect(-r * 0.25, r * 0.55, r * 0.5, r * 0.22); fs(); break;
        case 9: g.lineWidth = S * 0.16; g.strokeStyle = d; g.beginPath(); g.arc(0, 0, r * 0.55, -Math.PI * 0.85, Math.PI * 0.55); g.stroke(); g.lineWidth = S * 0.12; g.strokeStyle = c; g.stroke();
          g.lineWidth = Math.max(1.5, S * 0.03); g.strokeStyle = d; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.6 + i * 0.4; g.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45); g.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66); } g.moveTo(-r * 0.4, -r * 0.4); g.quadraticCurveTo(-r * 0.2, -r * 0.95, r * 0.4, -r * 0.9); g.stroke(); eye(-r * 0.32, -r * 0.3, r * 0.09); break;
        case 10: g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, rr2 = i % 2 ? r * 0.62 : r * 0.82; g.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } g.closePath(); fs(); g.beginPath(); g.arc(0, 0, r * 0.55, 0, TAU); g.fill(); eye(-r * 0.2, -r * 0.12); eye(r * 0.2, -r * 0.12); g.beginPath(); g.arc(0, r * 0.2, r * 0.1, 0, TAU); g.stroke(); break;
        case 11: g.beginPath(); g.moveTo(0, -r * 0.6); g.quadraticCurveTo(r * 0.6, -r * 0.3, r * 0.9, r * 0.05); g.quadraticCurveTo(r * 0.3, r * 0.15, 0, r * 0.4); g.quadraticCurveTo(-r * 0.3, r * 0.15, -r * 0.9, r * 0.05); g.quadraticCurveTo(-r * 0.6, -r * 0.3, 0, -r * 0.6); fs();
          g.beginPath(); g.moveTo(0, r * 0.4); g.quadraticCurveTo(r * 0.1, r * 0.7, -r * 0.05, r * 0.95); g.stroke(); eye(-r * 0.15, -r * 0.25, r * 0.08); eye(r * 0.15, -r * 0.25, r * 0.08); break;
        default: g.beginPath(); g.moveTo(-r * 0.9, r * 0.5); g.quadraticCurveTo(-r * 0.9, r * 0.15, -r * 0.55, r * 0.15); g.lineTo(r * 0.6, r * 0.2); g.quadraticCurveTo(r * 0.95, r * 0.35, r * 0.85, r * 0.5); g.closePath(); g.fillStyle = shade(c, 0.35); fs();
          g.beginPath(); g.moveTo(-r * 0.75, r * 0.15); g.lineTo(-r * 0.85, -r * 0.3); g.stroke(); circle(g, -r * 0.85, -r * 0.32, r * 0.06, d);
          g.fillStyle = c; g.beginPath(); g.arc(r * 0.12, -r * 0.12, r * 0.45, 0, TAU); fs(); g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.32, rr2 = r * 0.4 * (1 - i / 44); g.lineTo(r * 0.12 + Math.cos(a) * rr2, -r * 0.12 + Math.sin(a) * rr2); } g.stroke(); eye(-r * 0.62, r * 0.25, r * 0.08);
      }
      g.restore();
    }
    function card(g, k, x, y, w, h, { up = true, selected = false, n = 1 } = {}) {
      g.save();
      g.fillStyle = "rgba(0,0,0,.25)"; rr(g, x + 2, y + 4, w, h, w * 0.12).fill();
      if (!up) {
        fillRR(g, x, y, w, h, w * 0.12, "#1f6f9a");
        g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = Math.max(1, w * 0.03);
        for (let i = 1; i < 4; i++) { g.beginPath(); for (let t = 0; t <= 10; t++) { const px = x + w * 0.12 + (t / 10) * w * 0.76, py = y + (i / 4) * h + Math.sin(t * 1.3) * h * 0.03; t ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
        g.strokeStyle = "#ffffff"; g.lineWidth = 2; rr(g, x + 3, y + 3, w - 6, h - 6, w * 0.1).stroke();
        g.restore(); return;
      }
      fillRR(g, x, y, w, h, w * 0.12, "#fffdf6");
      g.strokeStyle = selected ? "#ffb400" : "#9fc7d6"; g.lineWidth = selected ? 5 : 2; rr(g, x, y, w, h, w * 0.12).stroke();
      const lab = labelsOpt === "both" && w > 60;
      creature(g, k, x + w / 2, y + h * (lab ? 0.42 : 0.5), w * 0.95);
      if (lab) text(g, cap(NAMES[k]), x + w / 2, y + h * 0.86, { size: Math.max(11, Math.min(17, w * 0.15)), color: "#1d3b4a" });
      if (showNums) text(g, String(k + 1), x + w * 0.14, y + w * 0.16, { size: Math.max(11, w * 0.17), color: "#1d3b4a", align: "left" });
      if (n > 1) { circle(g, x + w - w * 0.12, y + w * 0.12, w * 0.16, "#e5484d"); text(g, "×" + n, x + w - w * 0.12, y + w * 0.125, { size: Math.max(11, w * 0.16), color: "#fff" }); }
      g.restore();
    }
    function avatar(g, p, x, y, R) {
      const c = ctx.pal.players[p % 4];
      g.fillStyle = c; g.strokeStyle = shade(c, -0.45); g.lineWidth = 3;
      g.beginPath();
      if (p === 1) g.arc(x, y, R, 0, TAU);
      else if (p === 2) { g.moveTo(x, y - R * 1.1); g.lineTo(x + R * 1.05, y + R * 0.8); g.lineTo(x - R * 1.05, y + R * 0.8); g.closePath(); }
      else rr(g, x - R * 0.9, y - R * 0.9, R * 1.8, R * 1.8, R * 0.35);
      g.fill(); g.stroke();
      circle(g, x - R * 0.3, y - R * 0.1, R * 0.14, "#1b1b1f"); circle(g, x + R * 0.3, y - R * 0.1, R * 0.14, "#1b1b1f");
      g.strokeStyle = "#1b1b1f"; g.lineWidth = 2; g.beginPath(); g.arc(x, y + R * 0.15, R * 0.3, 0.2, Math.PI - 0.2); g.stroke();
    }
    function bubble(g, b) {
      const sp = b.p === 0 ? { x: W / 2, y: handLayout().top - 70 } : (() => { const r = oppRect(b.p); return { x: r.x + r.w / 2, y: r.y + r.h + 14 }; })();
      const size = wide ? 20 : 22;
      g.font = `700 ${size}px system-ui, sans-serif`;
      const maxW = Math.min(W - 60, wide ? 520 : 600);
      const words = b.t.split(" "), lines = []; let line = "";
      for (const wd of words) { const t2 = line ? line + " " + wd : wd; if (g.measureText(t2).width > maxW - 36 && line) { lines.push(line); line = wd; } else line = t2; }
      lines.push(line);
      const bw = Math.min(maxW, Math.max(...lines.map((l) => g.measureText(l).width)) + 36), bh = lines.length * (size + 8) + 22;
      let bx = Math.max(20, Math.min(W - 20 - bw, sp.x - bw / 2));
      const by = b.p === 0 ? sp.y - bh : sp.y + 12;
      g.globalAlpha = calm() ? 1 : b.a;
      fillRR(g, bx, by, bw, bh, 18, "#ffffff");
      g.fillStyle = "#ffffff"; g.beginPath();
      if (b.p === 0) { g.moveTo(sp.x - 12, by + bh - 1); g.lineTo(sp.x, by + bh + 16); g.lineTo(sp.x + 12, by + bh - 1); }
      else { g.moveTo(sp.x - 12, by + 1); g.lineTo(sp.x, by - 14); g.lineTo(sp.x + 12, by + 1); }
      g.fill();
      lines.forEach((l, i) => text(g, l, bx + bw / 2, by + 11 + (size + 8) * (i + 0.5), { size, color: "#16323f" }));
      g.globalAlpha = 1;
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#7fd3ef"); bg.addColorStop(0.5, "#2a8fbf"); bg.addColorStop(1, "#0f4f74");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      if (!ctx.lowFx) { g.fillStyle = "rgba(255,255,255,.12)"; for (let i = 0; i < 12; i++) { const bx = (i * 97) % W, by = H - ((t * (calm() ? 0 : 20) + i * 130) % H); circle(g, bx, by, 3 + (i % 3) * 2, "rgba(255,255,255,.12)"); } }
      const humanTurn = !over && !busy && s.turn === 0;
      // opponents
      for (const p of opps) {
        const r = oppRect(p), active = !over && s.turn === p, sel2 = humanTurn && target === p;
        fillRR(g, r.x, r.y, r.w, r.h, 18, active ? "rgba(255,255,255,.42)" : "rgba(255,255,255,.2)");
        if (sel2) { g.strokeStyle = "#ffd23f"; g.lineWidth = 5; rr(g, r.x, r.y, r.w, r.h, 18).stroke(); }
        const R = Math.min(30, r.h * 0.22);
        avatar(g, p, r.x + R + 16, r.y + R + 16, R);
        text(g, name(p), r.x + R * 2 + 28, r.y + R + 10, { size: 21, color: "#08283a", align: "left" });
        text(g, `Sets ${s.sets[p].length}`, r.x + R * 2 + 28, r.y + R + 36, { size: 16, color: "#08283a", align: "left", weight: 600 });
        const nc = s.hands[p].length, cw = Math.min(wide ? 40 : 34, r.w * 0.12);
        const fx0 = wide ? r.x + R * 2 + 140 : r.x + 16, fy0 = wide ? r.y + r.h / 2 - cw * 0.68 : r.y + r.h - cw * 1.36 - 10;
        const fstep = Math.min(cw * 0.45, (r.x + r.w - 50 - cw - fx0) / Math.max(1, nc - 1));
        for (let i = 0; i < nc; i++) card(g, -1, fx0 + i * fstep, fy0, cw, cw * 1.36, { up: false });
        if (nc) text(g, String(nc), r.x + r.w - 26, r.y + r.h - 30, { size: 20, color: "#fff", shadow: "rgba(0,0,0,.4)" });
      }
      // pond
      const pp = pondPos(), pw = wide ? 84 : 92;
      g.fillStyle = "rgba(10,60,90,.45)"; g.beginPath(); g.ellipse(pp.x, pp.y + pw * 0.5, pw * 1.1, pw * 0.45, 0, 0, TAU); g.fill();
      for (let i = 0; i < Math.min(5, s.pond.length); i++) card(g, -1, pp.x - pw / 2 + i * 3, pp.y - pw * 0.7 - i * 3, pw, pw * 1.36, { up: false });
      text(g, s.pond.length ? `Pond ${s.pond.length}` : "Pond empty", pp.x, pp.y + pw * 0.85 + 10, { size: 18, color: "#fff", shadow: "rgba(0,0,0,.4)" });
      // ask button + messages
      const ab = askBtn(), ks = hand(), k = ks[Math.min(sel, ks.length - 1)];
      if (humanTurn && k != null && target != null) {
        fillRR(g, ab.x, ab.y, ab.w, ab.h, 22, "#ffd23f");
        creature(g, k, ab.x + 40, ab.y + ab.h / 2, 58);
        text(g, `Ask ${name(target)}`, ab.x + ab.w / 2 + 24, ab.y + ab.h / 2, { size: 25, color: "#3a2a00" });
        if (!calm()) { g.strokeStyle = alpha("#ffffff", 0.4 + 0.4 * Math.sin(pulse * 5)); g.lineWidth = 4; rr(g, ab.x - 5, ab.y - 5, ab.w + 10, ab.h + 10, 26).stroke(); }
      }
      const status = over ? "" : s.turn === 0 ? (busy ? msg : "Your turn!") : `${name(s.turn)}'s turn`;
      text(g, status, ab.x + ab.w / 2, ab.y - (wide ? 22 : 34), { size: wide ? 21 : 24, color: "#ffffff", shadow: "rgba(0,0,0,.45)" });
      if (msg && s.turn !== 0) text(g, msg, ab.x + ab.w / 2, ab.y + ab.h / 2, { size: 19, color: "#e8f8ff", shadow: "rgba(0,0,0,.4)" });
      // your sets
      const L = handLayout();
      const sy = L.top - 34;
      text(g, s.sets[0].length ? "Your sets" : "Your sets: none yet", 24, sy, { size: 17, color: "#fff", align: "left", shadow: "rgba(0,0,0,.4)" });
      s.sets[0].forEach((kk, i) => { const x = 130 + i * 46; fillRR(g, x - 20, sy - 20, 40, 40, 10, "rgba(255,255,255,.85)"); creature(g, kk, x, sy, 38); });
      // your hand
      L.cards.forEach((c, i) => {
        const selected = i === sel && !over;
        card(g, c.k, c.x, c.y - (selected ? 16 : 0), c.w, c.h, { selected, n: count(s.hands[0], c.k) });
        if (selected && humanTurn && !calm()) focusRing(g, c.x - 4, c.y - 20, c.w + 8, c.h + 8, "#ffd23f", t, c.w * 0.14);
      });
      if (!L.cards.length && !over) text(g, "No cards", W / 2, L.top + 60, { size: 20, color: "#fff" });
      for (const b of bubbles) bubble(g, b);
      for (const f of flying) {
        const k2 = Math.min(1, f.t), x = f.x0 + (f.x1 - f.x0) * k2, y = f.y0 + (f.y1 - f.y0) * k2 - Math.sin(Math.PI * k2) * 60;
        card(g, f.k, x - 30, y - 40, 60, 82, { up: f.k >= 0 });
      }
      fx.draw(g);
    }
  },
};
