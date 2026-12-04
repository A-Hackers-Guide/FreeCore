// Spellbound Deck — a single-player deck-building card battler. Climb a branching map of
// battles, campfires, peddlers and treasure; beat the boss at the top.
import * as L from "../logic/spellbound.js";
import { CARDS, ENEMIES, NODE_INFO } from "../logic/spellbound-data.js";
import { drawCard, drawCreature, drawMage, icon, txt, wrap, rr, shade, TYPE, summary } from "../logic/spellbound-art.js";
import { particles, shaker } from "../lib/draw.js";

const DELAY = { play: 0.16, hit: 0.13, pblock: 0.08, act: 0.42, phit: 0.16, poison: 0.32, die: 0.22, turn: 0.25, won: 0.45, lost: 0.6, eblock: 0.1, curse: 0.2 };
const NODE_COL = { fight: "#c4553a", elite: "#8e2b8a", rest: "#e08a1e", shop: "#2f8f6a", treasure: "#c9a227", boss: "#5b2a86" };

export default {
  size: (aspect) => (aspect < 1 ? [600, Math.round(Math.min(1300, Math.max(900, 600 / aspect)))] : [Math.round(Math.min(1560, Math.max(1100, 780 * aspect))), 780]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = W < H;
    let run = saved?.run || L.newRun(ctx.seed);
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    let sel = -1, tgt = 0, focus = 0, view = null, viewFocus = 0, ending = false;
    let queue = [], qt = 0, enemyPhase = false, dealT = 1, pendingWin = false, pendingLoss = false;
    let floats = [], fly = null, drag = null, hoverHand = -1, rewardPick = -1;
    const anim = { hurt: [], lunge: [], dying: [], phurt: 0 };
    let shown = null;
    const P = ctx.pal;

    /* ------------------------------------------------------------ geometry */
    const G = portrait
      ? (() => { const eTop = 64, eH = H * 0.33, sY = eTop + eH + 8, ch = Math.min(200, H * 0.165), cw = ch * 0.7, hy = H - ch - 18;
          return { eZone: [12, eTop, W - 24, eH], strip: sY, mage: [62, sY + 58, 96], hp: [124, sY + 22, 250], orb: [W - 64, sY + 52, 42], ch, cw, hy, end: [W - 186, hy - 84, 170, 64], piles: [16, hy - 80], prev: [sY + 130, hy - 96] }; })()
      : (() => { const ch = 222, cw = 156, hy = H - ch - 14;
          return { eZone: [360, 70, W - 400, 380], strip: 0, mage: [170, 290, 190], hp: [70, 420, 200], orb: [W - 120, hy + 26, 46], ch, cw, hy, end: [W - 220, H - 96, 200, 70], piles: [50, hy - 44], prev: null }; })();
    const enemyPos = (i, n) => { const [zx, zy, zw, zh] = G.eZone, s = Math.min(portrait ? 150 : 175, (zw / n) * 0.72, zh * 0.5); return { x: zx + (zw * (i + 0.5)) / n, y: zy + zh * 0.52, s }; };
    function handRects() {
      const b = run.battle; if (!b) return [];
      const n = b.hand.length, w = G.cw, h = G.ch;
      const AW = portrait ? W - 24 : W - 270, sp = n > 1 ? Math.min(w + 10, (AW - w) / (n - 1)) : 0, total = sp * (n - 1) + w, x0 = portrait ? (W - total) / 2 : 16 + (AW - total) / 2;
      return b.hand.map((id, i) => { const lift = i === sel ? (portrait ? 26 : 46) : i === hoverHand ? 16 : 0; return { x: x0 + i * sp, y: G.hy - lift, w, h, i }; });
    }
    const inR = (r, x, y) => r && x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;
    const enemyRect = (i) => { const e = run.battle.enemies, p = enemyPos(i, e.length); return { x: p.x - p.s * 0.6, y: p.y - p.s * 0.75, w: p.s * 1.2, h: p.s * 1.5, ...p }; };
    const endRect = () => ({ x: G.end[0], y: G.end[1], w: G.end[2], h: G.end[3] });
    const deckBtn = () => (portrait ? { x: 16, y: 10, w: 132, h: 46 } : { x: 20, y: 14, w: 140, h: 48 });

    /* ------------------------------------------------------------ helpers */
    const say = (s, x, y, c = "#fff", size = 30) => floats.push({ s, x, y, c, size, t: 0 });
    function sync() {
      const b = run.battle;
      shown = b ? { ref: b, php: run.hp, pblk: b.p.block, ehp: b.enemies.map((e) => e.hp), eblk: b.enemies.map((e) => e.block), bars: shown?.bars || {} } : null;
    }
    function hud() { ctx.hud({ HP: `${Math.max(0, run.hp)}/${run.maxHp}`, Gold: run.gold, Floor: `${Math.min(run.floor + 1, L.LAYERS + 1)}/${L.LAYERS + 1}` }); }
    const save = () => { hud(); ctx.save(); };
    const alive = () => run.battle.enemies.map((e, i) => (e.dead ? -1 : i)).filter((i) => i >= 0);
    function fixTarget() { const a = alive(); if (!a.includes(tgt)) tgt = a[0] ?? 0; }
    function push(evs) { for (const ev of evs || []) queue.push({ ev, d: DELAY[ev.k] ?? 0.1 }); if (queue.length && qt <= 0) qt = queue[0].d; }
    const busy = () => queue.length > 0 || pendingWin || pendingLoss || ending;

    /* ------------------------------------------------------------ actions */
    function tryPlay(i, ti) {
      const b = run.battle;
      if (busy() || !b || enemyPhase) return;
      const id = b.hand[i];
      if (!id) return;
      if (CARDS[id].cost < 0) { ctx.sfx("error"); ctx.toast("A Snag can't be played"); return; }
      if (!L.canPlay(run, i)) { ctx.sfx("error"); say("Not enough energy", W / 2, G.hy - 30, "#ffd166", 26); return; }
      if (ti == null) ti = tgt;
      const rect = handRects()[i];
      const ev = L.play(run, i, ti);
      if (!ev) return;
      const tp = L.needsTarget(id) ? enemyPos(ev[0].e, b.enemies.length) : { x: W / 2, y: portrait ? G.strip : H * 0.45 };
      fly = { id, x0: rect.x, y0: rect.y, x1: tp.x - G.cw / 2, y1: tp.y - G.ch / 2, t: 0 };
      ctx.sfx("card", { pitch: 1 + Math.random() * 0.1 });
      if (CARDS[id].type === "pow") ctx.sfx("power");
      push(ev);
      sel = -1;
      if (b.played >= 7) ctx.badge("combo");
      fixTarget();
      save();
    }
    function endTurn() {
      if (busy() || !run.battle || enemyPhase) return;
      sel = -1; enemyPhase = true;
      ctx.sfx("whoosh");
      push(L.endTurn(run));
      save();
    }
    function enterNode(l, j) {
      if (!L.enter(run, l, j)) return;
      ctx.sfx("select");
      focus = 0; sel = -1; rewardPick = -1; tgt = 0; enemyPhase = false; queue = []; qt = 0; fly = null;
      if (run.phase === "battle") {
        anim.hurt = []; anim.lunge = []; anim.dying = [];
        sync(); dealT = 0; ctx.sfx("deal");
        if (run.battle.kind === "boss") ctx.toast(ENEMIES[run.boss].name + " awaits");
      }
      if (run.phase === "reward") ctx.sfx("coin");
      save();
    }
    function victory() {
      pendingWin = false; enemyPhase = false; queue = []; qt = 0;
      const kind = run.battle.kind;
      L.claimVictory(run);
      if (kind === "elite") ctx.badge("elite");
      if (run.phase === "won") return finish(true);
      ctx.sfx("coin"); focus = 0; rewardPick = -1;
      save();
    }
    function finish(won) {
      if (ending) return;
      ending = true;
      if (won) { ctx.badge("boss"); if (run.deck.length <= 14) ctx.badge("lean"); }
      const sc = L.score(run);
      const detail = won ? `Defeated ${ENEMIES[run.boss].name} with ${run.hp} HP left · ${run.deck.length}-card deck · ${run.stats.kills} foes` : `Fell on floor ${run.floor + 1} of ${L.LAYERS + 1} · ${run.stats.kills} foes defeated`;
      ctx.later(() => ctx.end({ won, score: sc, title: won ? "The spire is yours!" : "Your spell is broken", detail }), won ? 900 : 1300);
    }

    /* ------------------------------------------------------------ event visuals */
    function apply(ev) {
      const b = run.battle;
      if (b && (!shown || shown.ref !== b)) sync();
      const ep = (i) => enemyPos(i, b ? b.enemies.length : 1);
      const mp = { x: G.mage[0], y: G.mage[1] - G.mage[2] * 0.3 };
      switch (ev.k) {
        case "hit": { const p = ep(ev.e); shown.ehp[ev.e] -= ev.n; shown.eblk[ev.e] -= ev.blocked; anim.hurt[ev.e] = 1;
          say(ev.n ? "-" + ev.n : "blocked", p.x + (Math.random() - 0.5) * 30, p.y - p.s * 0.4, ev.n ? (ev.thorns ? "#9be37a" : "#ff6b5b") : "#8ecbff", ev.n >= 15 ? 44 : 34);
          fx.burst(p.x, p.y - p.s * 0.1, { n: ctx.lowFx ? 5 : 14, color: ["#ffd166", "#ff8a5b", "#fff"], speed: 260, life: 0.45, size: 6 });
          ctx.sfx(ev.n ? "hit" : "thud", { pitch: 0.9 + Math.random() * 0.3 }); shake.add(ev.n >= 12 ? 9 : 4); break; }
        case "phit": shown.php -= ev.n; shown.pblk -= ev.blocked; anim.phurt = 1; say(ev.n ? "-" + ev.n : "blocked", mp.x, mp.y, ev.n ? "#ff6b5b" : "#8ecbff", 38);
          if (ev.n) { ctx.sfx("hit", { pitch: 0.7 }); ctx.haptic("error"); shake.add(ev.n >= 10 ? 12 : 6); fx.burst(mp.x, mp.y, { n: ctx.lowFx ? 4 : 12, color: ["#ff6b5b", "#fff"], speed: 220, life: 0.4, size: 5 }); } else ctx.sfx("thud"); break;
        case "pblock": shown.pblk += ev.n; if (ev.n) say("+" + ev.n + " block", mp.x, mp.y - 30, "#8ecbff", 28); ctx.sfx("place"); break;
        case "eblock": { const p = ep(ev.e); shown.eblk[ev.e] += ev.n; say("+" + ev.n + " block", p.x, p.y - p.s * 0.5, "#8ecbff", 26); ctx.sfx("place", { pitch: 0.8 }); break; }
        case "heal": shown.php += ev.n; if (ev.n) say("+" + ev.n, mp.x, mp.y - 20, "#7be38a", 34); ctx.sfx("power", { pitch: 1.3 }); break;
        case "poison": { const p = ep(ev.e); shown.ehp[ev.e] -= ev.n; anim.hurt[ev.e] = 0.7; say("-" + ev.n, p.x, p.y - p.s * 0.4, "#c58cff", 34); ctx.sfx("tick"); break; }
        case "act": anim.lunge[ev.e] = 1; ctx.sfx("whoosh", { pitch: 0.8 }); break;
        case "die": { const p = ep(ev.e); anim.dying[ev.e] = 0.001; ctx.sfx("explode"); fx.burst(p.x, p.y, { n: ctx.lowFx ? 10 : 36, color: [ENEMIES[b.enemies[ev.e].id].look.c, "#fff", "#ffd166"], speed: 320, life: 0.8, size: 7, gravity: 300 }); break; }
        case "status": { const p = ep(ev.e); say({ weak: "Weak", vuln: "Exposed", poison: "Venom", wilt: "Wilted" }[ev.s], p.x, p.y - p.s * 0.65, "#e6c3ff", 24); break; }
        case "pstatus": say(ev.s === "weak" ? "Weak!" : "Exposed!", mp.x, mp.y - 50, "#ffb36b", 28); ctx.sfx("error"); break;
        case "buff": say({ str: "+Strength", dex: "+Agility", thorns: "Thorns", ward: "Rune Circle", flow: "Tidal Mind", regen: "Regrowth", surge: "Overflow" }[ev.s], mp.x, mp.y - 60, "#ffe28a", 26); break;
        case "ebuff": { const p = ep(ev.e); say("Stronger!", p.x, p.y - p.s * 0.65, "#ffb36b", 26); ctx.sfx("power", { pitch: 0.6 }); break; }
        case "curse": { const p = ep(ev.e); say(`+${ev.n} Snag`, p.x, p.y - p.s * 0.65, "#cfc6d6", 26); ctx.sfx("error"); break; }
        case "shuffle": ctx.sfx("whoosh", { pitch: 1.4 }); break;
        case "turn": enemyPhase = false; dealT = 0; sync(); ctx.sfx("deal"); break;
        case "won": pendingWin = true; ctx.later(victory, 650); break;
        case "lost": pendingLoss = true; finish(false); break;
      }
    }

    /* ------------------------------------------------------------ menus (non-battle screens) */
    function items() {
      const out = [];
      if (run.phase === "map") {
        for (const [l, j] of L.choices(run)) { const p = nodePos(l, j); out.push({ x: p.x - p.r - 6, y: p.y - p.r - 6, w: p.r * 2 + 12, h: p.r * 2 + 12, act: () => enterNode(l, j), node: [l, j] }); }
      } else if (run.phase === "reward") {
        const cs = run.reward.cards, [cw, ch] = bigCard(3), gap = (W - cw * 3) / 4, y = portrait ? H * 0.28 : 170;
        cs.forEach((id, i) => out.push({ x: gap + i * (cw + gap), y, w: cw, h: ch, two: true, card: id, act: () => { L.takeReward(run, i); ctx.sfx("card"); afterNode(); } }));
        out.push({ ...btn(y + ch + (portrait ? 40 : 30), "Skip card"), act: () => { L.takeReward(run, -1); ctx.sfx("click"); afterNode(); } });
      } else if (run.phase === "shop") {
        const s = run.shop, cols = portrait ? 2 : 4, [cw, ch] = portrait ? [190, 270] : bigCard(4.6), gx = (W - cols * cw) / (cols + 1), y0 = portrait ? 170 : 150;
        s.items.forEach((it, i) => { const c = i % cols, r = (i / cols) | 0; out.push({ x: gx + c * (cw + gx), y: y0 + r * (ch + 64), w: cw, h: ch, two: true, card: it.id, price: it.price, sold: it.sold, act: () => { if (L.shopBuy(run, i)) { ctx.sfx("coin"); save(); } else ctx.sfx("error"); } }); });
        let by = y0 + Math.ceil(s.items.length / cols) * (ch + 64) + 6;
        const bw = portrait ? W - 80 : 330, bx = portrait ? 40 : W / 2 - (bw * 3 + 40) / 2;
        const B = [[`Remove a card · ${s.removeCost}g`, s.removed || run.gold < s.removeCost, () => { if (L.shopRemove(run)) { ctx.sfx("select"); viewFocus = 0; save(); } else ctx.sfx("error"); }],
          [`Mend +15 HP · ${s.healCost}g`, s.healed || run.gold < s.healCost || run.hp >= run.maxHp, () => { if (L.shopHeal(run)) { ctx.sfx("power", { pitch: 1.3 }); save(); } else ctx.sfx("error"); }],
          ["Leave", false, () => { L.leaveShop(run); ctx.sfx("click"); afterNode(); }]];
        B.forEach(([label, off, act], i) => out.push(portrait ? { x: bx, y: by + i * 72, w: bw, h: 62, label, off, act } : { x: bx + i * (bw + 20), y: by, w: bw, h: 62, label, off, act }));
      } else if (run.phase === "rest") {
        const heal = Math.min(Math.round(run.maxHp * 0.3), run.maxHp - run.hp), bw = Math.min(W - 80, 520), x = (W - bw) / 2, y = H * 0.45;
        out.push({ x, y, w: bw, h: 96, label: `Rest · heal ${heal} HP`, sub: "Sleep by the fire", act: () => { const h = L.restHeal(run); say("+" + h, W / 2, y - 30, "#7be38a", 44); ctx.sfx("power", { pitch: 1.2 }); afterNode(); } });
        out.push({ x, y: y + 120, w: bw, h: 96, label: "Prune · remove a card", sub: "A leaner deck draws its best spells more often", off: run.deck.length <= 5, act: () => { L.restPrune(run); viewFocus = 0; ctx.sfx("select"); save(); } });
      }
      return out;
    }
    function afterNode() { focus = 0; rewardPick = -1; save(); }
    const btn = (y, label) => { const w = Math.min(W - 80, 300); return { x: (W - w) / 2, y, w, h: 62, label }; };
    const bigCard = (n) => { const cw = Math.min(portrait ? 182 : 240, (W - 40) / n - 16); return [cw, cw / 0.7]; };
    function nodePos(l, j) {
      const top = portrait ? 180 : 150, bot = H - (portrait ? 150 : 80), rows = L.LAYERS, gap = (bot - top) / rows;
      if (l === L.LAYERS) return { x: W / 2, y: top, r: portrait ? 46 : 40 };
      const row = run.map.layers[l], k = row.length, sp = Math.min(portrait ? 170 : 220, W / (k + 0.4));
      const jit = (((l * 7 + j * 13) % 5) - 2) * 7;
      return { x: W / 2 + (j - (k - 1) / 2) * sp + jit, y: bot - l * gap, r: portrait ? 36 : 31 };
    }
    // Deck / prune grid
    function grid() {
      const cols = portrait ? 4 : Math.min(8, Math.floor((W - 40) / 160)), cw = portrait ? 132 : 150, chh = portrait ? 76 : 68, gx = (W - cols * cw) / (cols + 1);
      const deck = run.deck.map((id, i) => ({ id, i })).sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name));
      const top = portrait ? 110 : 96;
      const cells = deck.map((d, k) => ({ x: gx + (k % cols) * (cw + gx), y: top + ((k / cols) | 0) * (chh + 10), w: cw, h: chh, id: d.id, di: d.i }));
      const close = btn(H - (portrait ? 96 : 84), view === "deck" ? "Close" : "Cancel");
      return { cells, cols, close };
    }

    /* ------------------------------------------------------------ input */
    function gridButton(b) {
      const gr = grid(), n = gr.cells.length;
      if (b === "left") viewFocus = Math.max(0, viewFocus - 1);
      else if (b === "right") viewFocus = Math.min(n, viewFocus + 1);
      else if (b === "up") viewFocus = viewFocus >= n ? Math.max(0, n - 1) : Math.max(0, viewFocus - gr.cols);
      else if (b === "down") viewFocus = Math.min(n, viewFocus + gr.cols);
      else if (b === "a") return gridPick(viewFocus >= n ? -1 : viewFocus);
      else if (b === "b") return gridPick(-1);
      ctx.sfx("move");
    }
    function gridPick(k) {
      const gr = grid();
      if (view === "deck") { if (k < 0) { view = null; ctx.sfx("click"); } else viewFocus = k; return; }
      if (k < 0) { L.prune(run, -1); ctx.sfx("click"); save(); return; }
      const c = gr.cells[k];
      if (L.prune(run, c.di)) { ctx.sfx("break"); ctx.toast(`${CARDS[c.id].name} removed`); focus = 0; save(); }
    }
    function menuButton(b) {
      const it = items();
      if (!it.length) return;
      if (b === "left" || b === "up") { focus = (focus - 1 + it.length) % it.length; ctx.sfx("move"); }
      else if (b === "right" || b === "down") { focus = (focus + 1) % it.length; ctx.sfx("move"); }
      else if (b === "a") activate(it, Math.min(focus, it.length - 1), true);
      else if (b === "b") openDeck();
    }
    function activate(it, k, keyed) {
      const x = it[k];
      if (!x) return;
      if (x.off || x.sold) { ctx.sfx("error"); return; }
      if (x.two && !keyed && focus !== k) { focus = k; ctx.sfx("select"); return; }
      x.act();
    }
    function openDeck() { view = "deck"; viewFocus = 0; ctx.sfx("select"); }

    sync(); hud();
    if (run.phase === "won" || run.phase === "lost") ctx.later(() => finish(run.phase === "won"), 200);
    if (run.battle && run.battle.result === "won") ctx.later(victory, 300);

    return {
      get animating() { return true; },
      serialize: () => ({ run }),
      get ui() { return { view, sel, busy: busy(), enemyPhase, phase: run.phase }; }, // read-only peek (tests / harness)
      update(dt) {
        fx.update(dt); shake.update(dt);
        for (const f of floats) { f.t += dt; f.y -= dt * 46; }
        floats = floats.filter((f) => f.t < 1.1);
        for (const k of ["hurt", "lunge"]) anim[k] = anim[k].map((v) => Math.max(0, (v || 0) - dt * 3.5));
        anim.dying = anim.dying.map((v) => (v ? Math.min(1, v + dt * 1.8) : v));
        anim.phurt = Math.max(0, anim.phurt - dt * 3);
        dealT = Math.min(1, dealT + dt * 2.6);
        if (fly) { fly.t += dt * 4; if (fly.t >= 1) fly = null; }
        if (queue.length) {
          qt -= dt;
          while (queue.length && qt <= 0) { const q = queue.shift(); apply(q.ev); qt += queue.length ? queue[0].d : 0; }
          if (!queue.length) { qt = 0; if (run.battle && !pendingLoss) { const keep = shown?.bars || {}; sync(); shown.bars = keep; } }
        }
        if (shown) for (const [k, v] of [["p", shown.php], ...shown.ehp.map((h, i) => ["e" + i, h])]) { const cur = shown.bars[k] ?? v; shown.bars[k] = cur + (v - cur) * Math.min(1, dt * 9); }
      },
      button(b, p, repeat) {
        if (ending) return;
        if (view === "deck" || run.phase === "prune") return gridButton(b);
        if (run.phase === "battle") {
          if (b === "b") return openDeck();
          if (busy() || enemyPhase) return;
          const n = run.battle.hand.length;
          if (b === "left" || b === "right") { if (!n) return; sel = sel < 0 ? 0 : (sel + (b === "left" ? -1 : 1) + n) % n; ctx.sfx("move"); }
          else if (b === "up" || b === "down") { const a = alive(); const k = a.indexOf(tgt); tgt = a[(k + (b === "up" ? -1 : 1) + a.length) % a.length]; ctx.sfx("move"); }
          else if (b === "a" && !repeat) { if (sel < 0) { if (n) sel = 0; ctx.sfx("move"); } else tryPlay(sel, tgt); }
          else if (b === "c" && !repeat) endTurn();
          return;
        }
        if (repeat && (b === "a" || b === "c")) return;
        menuButton(b);
      },
      pointer(type, x, y) {
        if (ending) return;
        if (view === "deck" || run.phase === "prune") {
          if (type !== "down") return;
          const gr = grid();
          if (inR(gr.close, x, y)) return gridPick(-1);
          const k = gr.cells.findIndex((c) => inR(c, x, y));
          if (k >= 0) { if (view === "deck" || viewFocus !== k) { viewFocus = k; ctx.sfx("select"); } else gridPick(k); }
          return;
        }
        if (run.phase === "battle") return battlePointer(type, x, y);
        if (type !== "down") return;
        if (inR(deckBtn(), x, y)) return openDeck();
        const it = items(), k = it.findIndex((r) => inR(r, x, y));
        if (k >= 0) activate(it, k, false);
      },
      draw,
    };

    function battlePointer(type, x, y) {
      const b = run.battle;
      if (type === "move" && !drag) { const hr = handRects(); let h = -1; for (let i = hr.length - 1; i >= 0; i--) if (inR(hr[i], x, y)) { h = i; break; } hoverHand = portrait ? -1 : h; return; }
      if (type === "down") {
        if (inR(deckBtn(), x, y)) return openDeck();
        if (busy() || enemyPhase) return;
        if (inR(endRect(), x, y)) return endTurn();
        const hr = handRects();
        for (let i = hr.length - 1; i >= 0; i--) if (inR(hr[i], x, y)) { drag = { i, x0: x, y0: y, x, y, moved: false }; return; }
        for (const i of alive()) if (inR(enemyRect(i), x, y)) {
          tgt = i;
          if (sel >= 0 && L.needsTarget(b.hand[sel])) tryPlay(sel, i);
          return;
        }
        if (sel >= 0 && G.prev && y > G.prev[0] && y < G.prev[1] && !L.needsTarget(b.hand[sel])) return tryPlay(sel);
        sel = -1;
        return;
      }
      if (!drag) return;
      if (type === "move") { drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > 14) { drag.moved = true; sel = drag.i; } return; }
      if (type === "up") {
        const d = drag; drag = null;
        const id = b.hand[d.i];
        if (d.moved) {
          if (y < G.hy - 40) {
            if (L.needsTarget(id)) { const t = alive().find((i) => inR(enemyRect(i), x, y)); if (t != null) tryPlay(d.i, t); else if (alive().length === 1) tryPlay(d.i, alive()[0]); }
            else tryPlay(d.i);
          }
          return;
        }
        if (sel !== d.i) { sel = d.i; ctx.sfx("select"); return; }
        if (!L.needsTarget(id) || alive().length === 1) tryPlay(d.i, L.needsTarget(id) ? alive()[0] : tgt);
        else ctx.toast("Now tap a foe to aim");
      }
    }

    /* ------------------------------------------------------------ drawing */
    function draw(g) {
      const t = performance.now() / 1000;
      g.save();
      shake.apply(g);
      background(g, t);
      if (view === "deck" || run.phase === "prune") drawGrid(g, t);
      else if (run.phase === "battle" || run.phase === "lost" || (run.phase === "won" && !run.battle)) run.battle ? drawBattle(g, t) : drawMap(g, t);
      else if (run.phase === "map" || run.phase === "won") drawMap(g, t);
      else drawMenu(g, t);
      fx.draw(g);
      for (const f of floats) { g.globalAlpha = Math.min(1, (1.1 - f.t) * 2.5); txt(g, f.s, f.x + 2, f.y + 2, f.size, "rgba(0,0,0,.6)", "center", 900); txt(g, f.s, f.x, f.y, f.size, f.c, "center", 900); }
      g.globalAlpha = 1;
      g.restore();
    }
    function background(g, t) {
      const bg = g.createLinearGradient(0, 0, 0, H);
      const pal = run.phase === "battle" && run.battle?.kind === "boss" ? ["#2a1030", "#0d0612"] : run.phase === "shop" ? ["#123026", "#07120e"] : run.phase === "rest" ? ["#3a1e0c", "#120804"] : ["#1b1838", "#0a0916"];
      bg.addColorStop(0, pal[0]); bg.addColorStop(1, pal[1]);
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      if (!ctx.lowFx) for (let i = 0; i < 26; i++) { const sx = (i * 197.3) % W, sy = (i * 131.7 + t * (6 + (i % 5) * 3)) % H; g.fillStyle = `rgba(200,190,255,${0.08 + (i % 4) * 0.04})`; g.beginPath(); g.arc(sx, H - sy, 1.5 + (i % 3), 0, Math.PI * 2); g.fill(); }
    }
    function pill(g, r, label, { on = false, off = false, col = "#3a3170", size = 22, sub = null } = {}) {
      g.fillStyle = off ? "rgba(255,255,255,.06)" : on ? shade(col, 0.25) : col; rr(g, r.x, r.y, r.w, r.h, Math.min(18, r.h / 2)).fill();
      if (on) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(performance.now() / 160); rr(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, Math.min(20, r.h / 2 + 3)).stroke(); }
      txt(g, label, r.x + r.w / 2, r.y + (sub ? r.h * 0.36 : r.h / 2) + 1, size, off ? "rgba(255,255,255,.35)" : "#fff", "center", 800);
      if (sub) txt(g, sub, r.x + r.w / 2, r.y + r.h * 0.7, size * 0.66, off ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.75)", "center", 600);
    }
    function deckButton(g) { const r = deckBtn(); pill(g, r, `Deck ${run.deck.length}`, { size: 20, col: "#2c2654" }); }

    function drawMap(g, t) {
      deckButton(g);
      txt(g, "Choose your path", W / 2, portrait ? 92 : 40, portrait ? 30 : 28, "#efe6ff", "center", 800);
      const ch = L.choices(run), avail = new Set(ch.map(([l, j]) => l + ":" + j));
      // edges
      g.lineWidth = 4; g.setLineDash([8, 9]);
      for (let l = 0; l < L.LAYERS; l++) run.map.layers[l].forEach((n, j) => {
        const a = nodePos(l, j);
        const targets = l === L.LAYERS - 1 ? [[L.LAYERS, 0]] : n.edges.map((k) => [l + 1, k]);
        for (const [l2, k] of targets) { const b = nodePos(l2, k); const onPath = run.pos && run.pos[0] === l && run.pos[1] === j; g.strokeStyle = onPath ? "rgba(255,230,150,.8)" : "rgba(200,190,255,.22)"; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
      });
      g.setLineDash([]);
      const it = items();
      const all = run.map.layers.flatMap((row, l) => row.map((n, j) => [l, j, n.t])).concat([[L.LAYERS, 0, "boss"]]);
      for (const [l, j, ty] of all) {
        const p = nodePos(l, j), on = avail.has(l + ":" + j), past = l < run.floor && !(run.pos && run.pos[0] === l && run.pos[1] === j);
        const isFocus = on && it[focus] && it[focus].node[0] === l && it[focus].node[1] === j;
        const r = p.r * (on ? 1 + Math.sin(t * 4) * 0.05 : 1);
        if (on) { g.fillStyle = "rgba(255,230,150,.18)"; g.beginPath(); g.arc(p.x, p.y, r + 12, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = past ? "#2a2640" : NODE_COL[ty]; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = on ? "#ffe9a8" : run.pos && run.pos[0] === l && run.pos[1] === j ? "#fff" : "rgba(0,0,0,.4)"; g.lineWidth = on ? 4 : 3; g.stroke();
        icon(g, NODE_INFO[ty].icon, p.x, p.y, r * 0.55, past ? "#6b6488" : "#fff");
        if (isFocus) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); g.beginPath(); g.arc(p.x, p.y, r + 8, 0, Math.PI * 2); g.stroke(); }
        if (on || ty === "boss") txt(g, ty === "boss" ? ENEMIES[run.boss].name : NODE_INFO[ty].name, p.x, p.y + r + 18, 18, on ? "#ffe9a8" : "#cfc4ff", "center", 700);
      }
      // legend
      const leg = Object.entries(NODE_INFO).filter(([k]) => k !== "boss"), lx = portrait ? 20 : W - 190, ly = portrait ? H - 46 : 120;
      leg.forEach(([k, v], i) => {
        const x = portrait ? lx + (i % 5) * ((W - 30) / 5) : lx, y = portrait ? ly : ly + i * 40;
        g.fillStyle = NODE_COL[k]; g.beginPath(); g.arc(x + 14, y, 14, 0, Math.PI * 2); g.fill(); icon(g, v.icon, x + 14, y, 8, "#fff");
        txt(g, v.name, x + 34, y + 1, 15, "#cfc4ff", "left", 600);
      });
    }

    function drawBattle(g, t) {
      const b = run.battle, n = b.enemies.length;
      if (!shown || shown.ref !== b || shown.ehp.length !== b.enemies.length) sync();
      if (b.kind !== "fight") txt(g, b.kind === "boss" ? "BOSS" : "ELITE", W / 2, portrait ? 30 : 34, 24, b.kind === "boss" ? "#ff9ad5" : "#e3a8ff", "center", 900);
      deckButton(g);
      fixTarget();
      const aiming = sel >= 0 && L.needsTarget(b.hand[sel] || "ward");
      // enemies
      b.enemies.forEach((e, i) => {
        const p = enemyPos(i, n), dying = anim.dying[i] || 0;
        if (e.dead && (!dying || dying >= 1) && !queue.length) return;
        if (e.dead && dying >= 1) return;
        if (aiming && !e.dead) { g.strokeStyle = i === tgt ? "#ffe066" : "rgba(255,224,102,.35)"; g.lineWidth = i === tgt ? 5 : 3; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(p.x, p.y + p.s * 0.48, p.s * 0.55, p.s * 0.14, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
        else if (i === tgt && sel < 0 && alive().length > 1 && !e.dead) { g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 3; g.beginPath(); g.ellipse(p.x, p.y + p.s * 0.48, p.s * 0.5, p.s * 0.12, 0, 0, Math.PI * 2); g.stroke(); }
        drawCreature(g, e.id, p.x, p.y, p.s, t, { hurt: anim.hurt[i] || 0, lunge: anim.lunge[i] || 0, dead: e.dead ? dying : 0 });
        if (e.dead) return;
        // hp bar + block
        const bw = Math.max(110, p.s * 1.1), bx = p.x - bw / 2, by = p.y + p.s * 0.6;
        bar(g, bx, by, bw, 18, shown.bars["e" + i] ?? e.hp, e.maxHp, shown.eblk[i] > 0);
        txt(g, `${Math.max(0, Math.round(shown.ehp[i]))}/${e.maxHp}`, p.x, by + 10, 14, "#fff", "center", 800);
        if (shown.eblk[i] > 0) blockBadge(g, bx - 4, by + 9, shown.eblk[i]);
        statuses(g, p.x, by + 34, [["weak", e.weak], ["vuln", e.vuln], ["poison", e.poison], ["str", e.str]]);
        txt(g, ENEMIES[e.id].name, p.x, p.y - p.s * 0.82 - 34, portrait ? 16 : 17, "#d8d0f0", "center", 700);
        intent(g, e, p.x, p.y - p.s * 0.82 - 6);
      });
      // player
      const [mx, my, ms] = G.mage;
      drawMage(g, mx, my, ms, t, anim.phurt);
      const [hx, hy, hw] = G.hp;
      bar(g, hx, hy, hw, 24, shown.bars.p ?? run.hp, run.maxHp, shown.pblk > 0);
      txt(g, `${Math.max(0, Math.round(shown.php))} / ${run.maxHp}`, hx + hw / 2, hy + 13, 16, "#fff", "center", 800);
      if (shown.pblk > 0) blockBadge(g, hx - 6, hy + 12, shown.pblk, 20);
      statuses(g, hx + hw / 2, hy + 46, [["weak", b.p.weak], ["vuln", b.p.vuln], ["str", b.p.str], ["dex", b.p.dex], ["thorns", b.p.thorns], ["ward", b.p.ward], ["regen", b.p.regen]]);
      // energy orb
      const [ox, oy, or] = G.orb;
      const og = g.createRadialGradient(ox - or * 0.3, oy - or * 0.3, 3, ox, oy, or);
      og.addColorStop(0, "#fff6b0"); og.addColorStop(1, b.energy ? "#e0901a" : "#5a4a2a");
      g.fillStyle = og; g.beginPath(); g.arc(ox, oy, or, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#3b2400"; g.lineWidth = 3; g.stroke();
      txt(g, `${b.energy}/${L.ENERGY + b.p.surge}`, ox, oy + 2, or * 0.62, "#2c1a00", "center", 900);
      txt(g, "energy", ox, oy + or + 14, 14, "#ffd98a", "center", 700);
      // piles
      const [px, py] = G.piles;
      txt(g, `Draw ${b.draw.length}  ·  Discard ${b.discard.length}${b.exhaust.length ? "  ·  Faded " + b.exhaust.length : ""}`, px, py + 30, portrait ? 16 : 17, "#bdb3e0", "left", 600);
      // end turn
      const er = endRect(), canEnd = !busy() && !enemyPhase;
      const noMoves = canEnd && !b.hand.some((_, i) => L.canPlay(run, i));
      pill(g, er, enemyPhase ? "Foes act…" : "End turn", { col: noMoves ? "#b8562a" : "#4a3d8f", off: !canEnd, size: 24, on: noMoves && Math.sin(t * 5) > 0 });
      if (!portrait) txt(g, "C / Y", er.x + er.w / 2, er.y - 12, 13, "rgba(255,255,255,.45)", "center", 600);
      // hand
      if (!enemyPhase) {
        const hr = handRects();
        const order = hr.map((_, i) => i).filter((i) => i !== sel && !(drag && drag.moved && drag.i === i));
        for (const i of order) handCard(g, hr[i], i, t);
        if (sel >= 0 && hr[sel] && !(drag && drag.moved)) handCard(g, hr[sel], sel, t, true);
        if (drag && drag.moved && hr[drag.i]) { const r = hr[drag.i]; drawCard(g, b.hand[drag.i], drag.x - r.w / 2, drag.y - r.h * 0.6, r.w, r.h, { glow: "#ffe066", t }); }
        // portrait: big preview of the selected card
        if (portrait && sel >= 0 && b.hand[sel] && !(drag && drag.moved)) {
          const [y0, y1] = G.prev, ph = Math.min(330, y1 - y0 - 34), pw = ph * 0.7;
          drawCard(g, b.hand[sel], W / 2 - pw / 2, y0, pw, ph, { detail: true, glow: L.canPlay(run, sel) ? "#ffe066" : null, dim: !L.canPlay(run, sel), t });
          txt(g, !L.canPlay(run, sel) ? (CARDS[b.hand[sel]].cost < 0 ? "Unplayable" : "Not enough energy") : L.needsTarget(b.hand[sel]) ? (alive().length > 1 ? "Tap a foe (or drag the card onto one)" : "Tap the card again to cast") : "Tap again to cast", W / 2, y0 + ph + 20, 18, "#ffe9a8", "center", 700);
        } else if (portrait && !busy()) txt(g, "Tap a card to inspect it", W / 2, (G.prev[0] + G.prev[1]) / 2, 20, "rgba(220,210,255,.45)", "center", 600);
      }
      if (fly) { const k = fly.t, e = 1 - (1 - k) * (1 - k); g.globalAlpha = 1 - k * 0.6; drawCard(g, fly.id, fly.x0 + (fly.x1 - fly.x0) * e, fly.y0 + (fly.y1 - fly.y0) * e, G.cw * (1 - k * 0.4), G.ch * (1 - k * 0.4), { t }); g.globalAlpha = 1; }
    }
    function handCard(g, r, i, t, top = false) {
      const b = run.battle, id = b.hand[i], k = Math.max(0, 1 - dealT * 1.6 + i * 0.12);
      const x = r.x - k * (r.x - 10), y = r.y + k * 60;
      const can = L.canPlay(run, i);
      if (!portrait && top) { const s = 1.22, w = r.w * s, h = r.h * s; drawCard(g, id, Math.min(W - 250 - w, Math.max(6, r.x - (w - r.w) / 2)), r.y - (h - r.h) - 10, w, h, { glow: can ? "#ffe066" : null, dim: !can, t, detail: true }); return; }
      drawCard(g, id, x, y, r.w, r.h, { detail: !portrait, glow: top && can ? "#ffe066" : can && !busy() ? "rgba(255,230,120,.35)" : null, dim: !can, t });
    }
    function bar(g, x, y, w, h, v, max, blocked) {
      g.fillStyle = "rgba(0,0,0,.55)"; rr(g, x, y, w, h, h / 2).fill();
      const k = Math.max(0, Math.min(1, v / max));
      g.fillStyle = blocked ? P.info : P.bad; if (k > 0) rr(g, x + 2, y + 2, Math.max(h - 4, (w - 4) * k), h - 4, (h - 4) / 2).fill();
    }
    function blockBadge(g, x, y, n, s = 16) { icon(g, "shield", x, y, s, P.info); txt(g, String(Math.round(n)), x, y + 1, s * 0.85, "#fff", "center", 900); }
    function statuses(g, cx, y, list) {
      const on = list.filter(([, v]) => v), w = 50, x0 = cx - (on.length * w) / 2 + w / 2;
      const ICON = { weak: ["down", "#ffb36b"], vuln: ["eye", "#ff8ab0"], poison: ["drop", "#b98cff"], str: ["fist", "#ffd166"], dex: ["feather", "#8ee0ff"], thorns: ["thorn", "#9be37a"], ward: ["swirl", "#8ecbff"], regen: ["heart", "#7be38a"] };
      on.forEach(([k, v], i) => { const [ic, c] = ICON[k]; g.fillStyle = "rgba(0,0,0,.45)"; rr(g, x0 + i * w - 23, y - 14, 46, 28, 10).fill(); icon(g, ic, x0 + i * w - 10, y, 9, c); txt(g, String(v), x0 + i * w + 10, y + 1, 15, "#fff", "center", 800); });
    }
    function intent(g, e, x, y) {
      const m = L.intentOf(e), p = run.battle.p, parts = [];
      if (m.atk != null) { const d = L.attackDamage(m.atk, e, p); parts.push(["sword", m.x ? `${d}×${m.x}` : String(d), "#ff6b5b"]); }
      if (m.def) parts.push(["shield", String(m.def), "#8ecbff"]);
      if (m.buff) parts.push(["up", "", "#ffd166"]);
      if (m.weak || m.vuln) parts.push(["swirl", "", "#ff9ad5"]);
      if (m.curse) parts.push(["skull", "", "#cfc6d6"]);
      const w = parts.reduce((a, [, s]) => a + 34 + s.length * 11, 0), x0 = x - w / 2;
      g.fillStyle = "rgba(0,0,0,.5)"; rr(g, x0 - 8, y - 18, w + 16, 34, 14).fill();
      let cx = x0;
      for (const [ic, s, c] of parts) { icon(g, ic, cx + 14, y - 1 + Math.sin(performance.now() / 300) * 1.5, 11, c); if (s) txt(g, s, cx + 28, y, 19, "#fff", "left", 900); cx += 34 + s.length * 11; }
    }

    function drawMenu(g, t) {
      deckButton(g);
      const it = items();
      if (run.phase === "reward") {
        const r = run.reward;
        txt(g, r.kind === "treasure" ? "Treasure!" : r.kind === "elite" ? "Elite vanquished!" : "Victory!", W / 2, portrait ? 110 : 60, portrait ? 40 : 38, "#ffe28a", "center", 900);
        txt(g, `+${r.gold} gold${r.hp ? ` · +${r.hp} max HP` : ""} · choose a card for your deck`, W / 2, portrait ? 160 : 112, portrait ? 19 : 21, "#e6dcff", "center", 600);
      } else if (run.phase === "shop") {
        txt(g, "The Wandering Peddler", W / 2, portrait ? 70 : 46, portrait ? 30 : 32, "#bff2d8", "center", 900);
        txt(g, `You have ${run.gold} gold`, W / 2, portrait ? 106 : 84, 20, "#ffe28a", "center", 700);
      } else if (run.phase === "rest") {
        const fx0 = W / 2, fy = H * 0.3;
        for (let i = 0; i < 3; i++) icon(g, "flame", fx0 + (i - 1) * 26, fy + Math.sin(t * 7 + i) * 4, 40 + Math.sin(t * 9 + i * 2) * 6, ["#ff8a2a", "#ffc23a", "#ff5a2a"][i]);
        g.fillStyle = "#4a2a14"; rr(g, fx0 - 70, fy + 36, 140, 18, 9).fill();
        txt(g, "A quiet campfire", W / 2, portrait ? 110 : 70, 34, "#ffd9a8", "center", 900);
        txt(g, `HP ${run.hp} / ${run.maxHp}`, W / 2, portrait ? 156 : 112, 20, "#ffe9d0", "center", 700);
      }
      it.forEach((x, i) => {
        const on = focus === i;
        if (x.card) {
          const dim = x.sold || (x.price != null && x.price > run.gold);
          const lift = on ? 10 : 0;
          drawCard(g, x.card, x.x, x.y - lift, x.w, x.h, { detail: true, glow: on ? "#ffe066" : null, dim, t });
          if (x.price != null) { const py = x.y + x.h + 12; g.fillStyle = "rgba(0,0,0,.5)"; rr(g, x.x + x.w / 2 - 50, py, 100, 36, 18).fill(); icon(g, "coin", x.x + x.w / 2 - 26, py + 18, 11, "#ffd23f"); txt(g, x.sold ? "Sold" : String(x.price), x.x + x.w / 2 + 10, py + 19, 19, x.sold ? "#999" : x.price > run.gold ? "#ff8a7a" : "#ffe28a", "center", 800); }
          if (on && !x.sold) txt(g, x.price != null ? (x.price > run.gold ? "Too pricey" : "Tap again / A to buy") : "Tap again / A to take", x.x + x.w / 2, x.y - 28, 16, "#ffe9a8", "center", 700);
        } else pill(g, x, x.label, { on, off: x.off, size: x.sub ? 26 : 22, sub: x.sub, col: run.phase === "rest" ? "#7a3d1a" : "#3a3170" });
      });
      // phone: the focused card's rules in large print below the menu
      const fc = it[focus];
      if (portrait && fc && fc.card) {
        const last = it[it.length - 1], lines = wrap(g, `${CARDS[fc.card].name}: ${L.cardDesc(fc.card)}`, W - 60, 22, 600);
        lines.forEach((l, i) => txt(g, l, W / 2, last.y + last.h + 44 + i * 28, 22, "#fff1c8", "center", 600));
      }
    }

    function drawGrid(g, t) {
      const gr = grid(), pr = run.phase === "prune" && view !== "deck";
      txt(g, pr ? "Remove a card" : `Your deck · ${run.deck.length} cards`, W / 2, portrait ? 64 : 50, 30, "#efe6ff", "center", 900);
      if (pr) txt(g, "Tap a card twice (or A) to remove it", W / 2, portrait ? 94 : 80, 16, "#cfc4ff", "center", 600);
      gr.cells.forEach((c, k) => {
        const cd = CARDS[c.id], ty = TYPE[cd.type], on = viewFocus === k;
        g.fillStyle = shade(ty.c, on ? 0.05 : -0.25); rr(g, c.x, c.y, c.w, c.h, 12).fill();
        if (on) { g.strokeStyle = pr ? "#ff8a7a" : "#ffe066"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, c.x - 2, c.y - 2, c.w + 4, c.h + 4, 13).stroke(); }
        if (cd.cost >= 0) { g.fillStyle = "#e9a92a"; g.beginPath(); g.arc(c.x + 18, c.y + 18, 13, 0, Math.PI * 2); g.fill(); txt(g, String(cd.cost), c.x + 18, c.y + 19, 16, "#2c1a00", "center", 900); }
        icon(g, cd.icon, c.x + c.w - 18, c.y + 18, 10, "rgba(255,255,255,.7)");
        const nm = wrap(g, cd.name, c.w - 14, 15, 800);
        nm.slice(0, 2).forEach((l, i) => txt(g, l, c.x + c.w / 2, c.y + (nm.length > 1 ? 36 : 42) + i * 17, 15, "#fff", "center", 800));
        if (nm.length < 2) txt(g, summary(c.id), c.x + c.w / 2, c.y + c.h - 12, 13, "rgba(255,255,255,.75)", "center", 600);
      });
      const fc = gr.cells[viewFocus];
      if (fc) {
        const lines = wrap(g, `${CARDS[fc.id].name}: ${L.cardDesc(fc.id)}`, W - 80, 19, 600), y = gr.close.y - 26 - lines.length * 24;
        lines.forEach((l, i) => txt(g, l, W / 2, y + i * 24, 19, "#fff1c8", "center", 600));
      }
      pill(g, gr.close, gr.close.label, { on: viewFocus >= gr.cells.length, size: 22 });
    }
  },
};
