// Sprout Acres — a little farm on a timer. Till, plant, water, harvest and sell
// until the coin box holds 10,000. Fewer days is better. The farm keeps ticking
// slowly while you're away (capped at 8 hours).
import { newGame, act, tick, sell, buy, price, basketCount, basketValue, catchUp, playDays, seasonOf, inSeason, ripe, upCost, clock,
  CROPS, UPGRADES, SEASONS, GOAL, DAY_TICKS, TICK_SEC } from "../logic/acres.js";
import { text, rr, focusRing, particles, circle, shade, alpha, clamp, TAU } from "../lib/draw.js";

const SEASON_COL = ["#7fd36b", "#ffd04a", "#f08a3c", "#bfe3ff"];
const EVENT_TEXT = { rain: "Rain today: every plot is watered", snow: "Snow: crops grow slowly today", crows: "Crows raided the field!", crowsaway: "The scarecrow kept the crows away", boom: "Market boom: prices +50% today" };

export default {
  size: (aspect) => (aspect > 1.15 ? [1280, 720] : [480, Math.round(clamp(480 / aspect, 760, 920))]),
  realtime: true,
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let st = saved && saved.tiles ? saved : newGame(ctx.seed);
    let modal = saved ? null : "intro", shopSel = 0, focus = "grid", cx = 0, cy = 0, cursorOn = false, hover = -1;
    let acc = 0, ended = false, banner = null, away = null, flash = 0;
    const fx = particles(ctx.lowFx ? 60 : 260), floats = [], crows = [], drops = [];
    const helper = { x: 0, y: 0, tx: 0, ty: 0, on: false, t: 0 };
    const pop = new Map(); // tile index → animation time

    // ---------- catch-up after being away
    if (saved && saved.last) {
      const ms = Date.now() - saved.last;
      if (ms > 60000) { away = catchUp(st, ms); if (away.ticks > 0) modal = "away"; }
    }

    // ---------- layout
    const L = {};
    if (wide) {
      Object.assign(L, { sky: { x: 0, y: 0, w: 880, h: 88 }, info: { x: 20, y: 96, w: 840, h: 30 }, area: { x: 20, y: 134, w: 840, h: 570 }, px: 900, pw: 360 });
      L.goal = { x: L.px, y: 16, w: L.pw, h: 120 };
      L.seeds = { x: L.px, y: 314, cols: 2, cw: (L.pw - 12) / 2, ch: 60, gap: 10 };
      L.btn = [{ k: "sell", x: L.px, y: 150, w: L.pw, h: 124 }, { k: "shop", x: L.px, y: 610, w: L.pw * 0.55 - 6, h: 90 }, { k: "sleep", x: L.px + L.pw * 0.55 + 6, y: 610, w: L.pw * 0.45 - 6, h: 90 }];
    } else {
      Object.assign(L, { sky: { x: 0, y: 0, w: W, h: 84 }, goal: { x: 12, y: 90, w: W - 24, h: 40 }, info: { x: 12, y: 136, w: W - 24, h: 28 }, area: { x: 12, y: 170, w: W - 24, h: H - 170 - 276 } });
      L.seeds = { x: 12, y: H - 266, cols: 4, cw: (W - 24 - 18) / 4, ch: 64, gap: 6 };
      const by = H - 124, bw = W - 24;
      L.btn = [{ k: "sell", x: 12, y: by, w: bw * 0.44, h: 76 }, { k: "shop", x: 12 + bw * 0.44 + 8, y: by, w: bw * 0.28 - 8, h: 76 }, { k: "sleep", x: 12 + bw * 0.72 + 8, y: by, w: bw * 0.28 - 8, h: 76 }];
    }
    const geom = () => {
      const a = L.area, T = Math.min(a.w / st.cols, a.h / st.rows, 150);
      return { T, gx: a.x + (a.w - st.cols * T) / 2, gy: a.y + (a.h - st.rows * T) / 2 };
    };
    const tileXY = (i) => { const { T, gx, gy } = geom(); return [gx + (i % st.cols + 0.5) * T, gy + (Math.floor(i / st.cols) + 0.5) * T, T]; };
    const chipRect = (c) => { const s = L.seeds, col = c % s.cols, row = Math.floor(c / s.cols); return { x: s.x + col * (s.cw + s.gap), y: s.y + row * (s.ch + s.gap), w: s.cw, h: s.ch }; };
    const inR = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const shopRect = () => { const w = Math.min(W - 24, 760), rh = wide ? 74 : 86, h = 92 + rh * (UPGRADES.length + 1) + 70; return { x: (W - w) / 2, y: Math.max(10, (H - h) / 2), w, h, rh }; };

    const hud = () => ctx.hud({ Day: st.day, Coins: st.coins.toLocaleString() });
    const floatText = (x, y, s, color = "#fff") => floats.push({ x, y, s, color, t: 0 });

    // ---------- actions
    function doAct(i) {
      if (ended || i < 0 || i >= st.tiles.length) return;
      const [x, y, T] = tileXY(i);
      const r = act(st, i);
      pop.set(i, 0);
      if (r.k === "till") { ctx.sfx("thud", { pitch: 0.9 }); fx.burst(x, y + T * 0.2, { n: ctx.lowFx ? 4 : 10, color: ["#8a5a2b", "#6b4420"], speed: 90, life: 0.4, gravity: 300 }); }
      else if (r.k === "plant") { ctx.sfx("place"); floatText(x, y - T * 0.3, "-" + r.cost, "#ffd0a0"); }
      else if (r.k === "water") { ctx.sfx("hop", { pitch: 1.4 }); fx.burst(x, y, { n: ctx.lowFx ? 5 : 14, color: ["#7cc7ff", "#cfeaff"], speed: 110, life: 0.5, gravity: 260, angle: -Math.PI / 2, spread: 2.2 }); }
      else if (r.k === "harvest") { ctx.sfx("coin", { pitch: 0.9 + r.c * 0.05 }); ctx.haptic("tap"); fx.burst(x, y, { n: ctx.lowFx ? 6 : 16, color: [CROPS[r.c].color, "#fff"], speed: 150, life: 0.6 }); floatText(x, y - T * 0.3, "+1 " + CROPS[r.c].short, CROPS[r.c].color); }
      else if (r.k === "poor") { ctx.sfx("error"); ctx.toast(`Need ${r.cost} coins for ${CROPS[st.sel].name} seeds`); }
      else if (r.k === "growing") ctx.sfx("tick");
      afterChange();
    }
    function doSell() {
      if (ended) return;
      const n = basketCount(st);
      if (!n) { ctx.sfx("error"); ctx.toast("The basket is empty: harvest ripe crops first"); return; }
      const v = sell(st);
      ctx.sfx("coin"); ctx.later(() => ctx.sfx("coin", { pitch: 1.3 }), 90);
      const b = L.btn[0];
      fx.burst(b.x + b.w / 2, b.y + b.h / 2, { n: ctx.lowFx ? 8 : 24, color: ["#ffd84a", "#fff3b0"], speed: 200, life: 0.7 });
      floatText(b.x + b.w / 2, b.y - 6, "+" + v.toLocaleString(), "#ffd84a");
      if (v >= 1000) ctx.badge("bumper");
      afterChange();
    }
    function doBuy(id) {
      const cost = upCost(st, id);
      if (cost == null) { ctx.sfx("error"); return; }
      if (!buy(st, id)) { ctx.sfx("error"); ctx.toast(`Need ${cost.toLocaleString()} coins`); return; }
      ctx.sfx("power"); ctx.haptic("success");
      const u = UPGRADES.find((x) => x.id === id);
      ctx.toast(u.name + ": " + u.desc[st.up[id] - 1]);
      if (id === "help" && st.up.help === 3) ctx.badge("crew");
      if (id === "field") { cx = Math.min(cx, st.cols - 1); cy = Math.min(cy, st.rows - 1); }
      afterChange();
    }
    function doSleep() {
      if (ended) return;
      modal = null;
      let guard = 0;
      while (guard++ < DAY_TICKS + 2) { const evs = tick(st); handle(evs, true); if (evs.some((e) => e.k === "dusk")) break; }
      ctx.sfx("whoosh"); flash = 1;
      afterChange();
    }
    function afterChange() {
      hud(); ctx.save();
      if (st.won && !ended) {
        ended = true;
        ctx.sfx("combo");
        const days = playDays(st);
        if (days <= 24) ctx.badge("speedy");
        ctx.later(() => ctx.end({ won: true, score: days, title: "10,000 coins!", detail: `Goal reached in ${days} farming day${days === 1 ? "" : "s"}${st.awayDays ? ` (day ${st.wonDay}, ${st.awayDays} away)` : ""} · ${SEASONS[seasonOf(st.wonDay)]} · ${st.stats.harvested} crops harvested` }), 1600);
      }
    }
    function handle(evs, quiet) {
      for (const e of evs) {
        if (e.k === "ripe" && !quiet) { const [x, y] = tileXY(e.i); if (!ctx.lowFx) fx.burst(x, y - 10, { n: 6, color: ["#fff6b0", "#ffffff"], speed: 60, life: 0.5 }); pop.set(e.i, 0); }
        else if (e.k === "help" && !quiet) {
          const [x, y, T] = tileXY(e.i);
          helper.tx = x; helper.ty = y + T * 0.15; if (!helper.on) { helper.x = helper.tx; helper.y = helper.ty; helper.on = true; }
          if (e.what === "harvest") { ctx.sfx("click", { pitch: 1.4 }); floatText(x, y - T * 0.3, "+1 " + CROPS[e.c].short, CROPS[e.c].color); }
          pop.set(e.i, 0);
        } else if (e.k === "dusk") {
          if (e.sold > 0) floatText(W / 2, wide ? 60 : 60, `Evening cart bought leftovers: +${e.sold.toLocaleString()}`, "#ffd84a");
        } else if (e.k === "dawn") {
          flash = Math.max(flash, 0.7);
          const lines = [`Day ${e.day} · ${SEASONS[e.season]}${e.newSeason ? " begins!" : ""}`];
          if (e.event && EVENT_TEXT[e.event]) lines.push(EVENT_TEXT[e.event]);
          if (e.gift) lines.push(`A neighbour lent you ${e.gift} coins for seeds`);
          lines.push(`Hot crop today: ${CROPS[st.hot].name} (×1.5 at the stand)`);
          banner = { lines, t: 0 };
          if (e.event === "crows") { ctx.sfx("explode", { pitch: 1.8 }); for (let k = 0; k < (ctx.lowFx ? 3 : 6); k++) crows.push({ x: -40 - k * 50, y: 120 + Math.random() * 200, v: 260 + Math.random() * 120, t: Math.random() * 3 }); for (const j of e.eaten) { const [x, y] = tileXY(j); fx.burst(x, y, { n: 10, color: ["#2a2a2a", "#6b4420"], speed: 120, life: 0.6 }); } }
          else ctx.sfx("tick", { pitch: 0.8 });
          ctx.save();
        }
      }
    }

    // ---------- input
    function moveCursor(b) {
      cursorOn = true; ctx.sfx("move");
      if (focus === "seeds") {
        const sc = L.seeds.cols;
        if (b === "left") { if (wide && st.sel % sc === 0) focus = "grid"; else st.sel = (st.sel + CROPS.length - 1) % CROPS.length; }
        else if (b === "right") st.sel = (st.sel + 1) % CROPS.length;
        else if (b === "up") { if (st.sel >= sc) st.sel -= sc; else focus = "grid"; }
        else if (b === "down" && st.sel + sc < CROPS.length) st.sel += sc;
        return;
      }
      if (b === "left") cx = Math.max(0, cx - 1);
      else if (b === "up") cy = Math.max(0, cy - 1);
      else if (b === "right") { if (cx < st.cols - 1) cx++; else if (wide) focus = "seeds"; }
      else if (b === "down") { if (cy < st.rows - 1) cy++; else focus = "seeds"; }
    }
    const shopAction = (k) => (k === 0 ? doSleep() : doBuy(UPGRADES[k - 1].id));

    hud();
    return {
      get modal() { return modal; },
      serialize() { st.last = Date.now(); return st; },
      update(dt) {
        if (modal == null && !ended) {
          acc += dt;
          let n = 0;
          while (acc >= TICK_SEC && n++ < 4) {
            acc -= TICK_SEC;
            handle(tick(st));
            if (st.tick % 12 === 0) ctx.save();
            if (st.won) { afterChange(); break; }
          }
          if (st.tick % 6 === 0) hud();
        }
        fx.update(dt);
        for (let k = floats.length - 1; k >= 0; k--) { floats[k].t += dt; if (floats[k].t > 1.4) floats.splice(k, 1); }
        for (const [i, t] of pop) { if (t > 0.4) pop.delete(i); else pop.set(i, t + dt); }
        for (let k = crows.length - 1; k >= 0; k--) { const c = crows[k]; c.x += c.v * dt; c.t += dt; if (c.x > W + 60) crows.splice(k, 1); }
        if (banner) { banner.t += dt; if (banner.t > 4) banner = null; }
        flash = Math.max(0, flash - dt * 1.5);
        if (helper.on) { helper.x += (helper.tx - helper.x) * Math.min(1, dt * 6); helper.y += (helper.ty - helper.y) * Math.min(1, dt * 6); helper.t += dt; }
        const weather = st.event === "rain" || st.event === "snow";
        if (weather && modal == null && !ctx.lowFx && drops.length < 90) drops.push({ x: Math.random() * W, y: -10, v: st.event === "snow" ? 60 + Math.random() * 40 : 500 + Math.random() * 200, s: st.event === "snow" });
        for (let k = drops.length - 1; k >= 0; k--) { const d = drops[k]; d.y += d.v * dt; if (d.s) d.x += Math.sin(d.y / 30) * 0.6; if (d.y > H) drops.splice(k, 1); }
      },
      button(b, p, repeat) {
        if (ended) return;
        if (modal === "intro" || modal === "away") { if (b === "a" || b === "b") { modal = null; ctx.sfx("select"); } return; }
        if (modal === "shop") {
          const n = UPGRADES.length + 1;
          if (b === "up") { shopSel = (shopSel + n - 1) % n; ctx.sfx("move"); }
          else if (b === "down") { shopSel = (shopSel + 1) % n; ctx.sfx("move"); }
          else if (b === "a" && !repeat) shopAction(shopSel);
          else if ((b === "b" || b === "c") && !repeat) { modal = null; ctx.sfx("click"); }
          return;
        }
        if (["up", "down", "left", "right"].includes(b)) return moveCursor(b);
        if (repeat) return;
        if (b === "a") { cursorOn = true; if (focus === "seeds") { focus = "grid"; ctx.sfx("select"); } else doAct(cy * st.cols + cx); }
        else if (b === "b") { modal = "shop"; shopSel = 0; ctx.sfx("select"); }
        else if (b === "c") doSell();
      },
      key(e) { const n = Number(e.key); if (n >= 1 && n <= CROPS.length && modal == null) { st.sel = n - 1; ctx.sfx("select"); return true; } return false; },
      pointer(type, x, y) {
        if (type === "move") { const { T, gx, gy } = geom(); const tx = Math.floor((x - gx) / T), ty = Math.floor((y - gy) / T); hover = modal == null && tx >= 0 && ty >= 0 && tx < st.cols && ty < st.rows ? ty * st.cols + tx : -1; return; }
        if (type !== "down" || ended) return;
        if (modal === "intro" || modal === "away") { modal = null; ctx.sfx("select"); return; }
        if (modal === "shop") {
          const s = shopRect();
          if (!inR(s, x, y) || (y > s.y + s.h - 66 && Math.abs(x - (s.x + s.w / 2)) < 120)) { modal = null; ctx.sfx("click"); return; }
          const k = Math.floor((y - s.y - 80) / s.rh);
          if (k >= 0 && k <= UPGRADES.length) { shopSel = k; shopAction(k); }
          return;
        }
        cursorOn = false;
        for (const b of L.btn) if (inR(b, x, y)) { if (b.k === "sell") doSell(); else if (b.k === "shop") { modal = "shop"; shopSel = 0; ctx.sfx("select"); } else doSleep(); return; }
        for (let c = 0; c < CROPS.length; c++) if (inR(chipRect(c), x, y)) { st.sel = c; focus = "grid"; ctx.sfx("select"); ctx.save(); return; }
        const { T, gx, gy } = geom();
        const tx = Math.floor((x - gx) / T), ty = Math.floor((y - gy) / T);
        if (tx >= 0 && ty >= 0 && tx < st.cols && ty < st.rows) { cx = tx; cy = ty; focus = "grid"; doAct(ty * st.cols + tx); }
      },
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = "#3d6b2c"; g.fillRect(0, 0, W, H);
        drawSky(g, t);
        if (wide) { g.fillStyle = "#2c2418"; g.fillRect(L.px - 20, 0, W - L.px + 20, H); }
        drawField(g, t);
        drawInfo(g);
        drawGoal(g);
        drawSeeds(g, t);
        drawButtons(g);
        for (const c of crows) drawCrow(g, c.x, c.y + Math.sin(c.t * 5) * 10, c.t);
        fx.draw(g);
        for (const d of drops) { if (d.s) circle(g, d.x, d.y, 2.5, "rgba(255,255,255,.85)"); else { g.strokeStyle = "rgba(170,210,255,.55)"; g.lineWidth = 2; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y + 14); g.stroke(); } }
        for (const f of floats) { g.globalAlpha = Math.max(0, 1 - f.t / 1.4); text(g, f.s, clamp(f.x, 80, W - 80), f.y - f.t * 40, { size: wide ? 22 : 20, color: f.color, shadow: "rgba(0,0,0,.6)" }); g.globalAlpha = 1; }
        if (flash > 0) { g.fillStyle = `rgba(20,16,40,${flash * 0.6})`; g.fillRect(0, 0, W, H); }
        if (banner) drawBanner(g);
        if (modal === "shop") drawShop(g, t);
        else if (modal === "intro") drawCard(g, "Sprout Acres", [`Goal: ${GOAL.toLocaleString()} coins. Fewer days is better.`, "Tap a plot: grass → till → plant the chosen seed → water → harvest.", "Unwatered crops don't grow. Sell your basket at the stand.", "Crops grow fastest in their season (marked ★).", "The shop has sprinklers, compost, farmhands, a bigger field…"], "Start farming");
        else if (modal === "away") drawCard(g, "While you were away", [`${fmtDur(away.ms)}${away.capped ? " (capped at 8 h)" : ""} passed at a slow idle pace.`, `${away.days} day${away.days === 1 ? "" : "s"} went by · now day ${st.day}${away.days ? " (away days don't count against your score)" : ""}`, `${away.ripened} crops ripened · ${away.harvested} harvested by helpers`, `Coins ${away.coins >= 0 ? "+" : ""}${away.coins.toLocaleString()}`], "Back to work");
      },
    };

    // ---------- drawing
    function drawSky(g, t) {
      const s = L.sky, k = st.tick / DAY_TICKS;
      const top = k < 0.12 ? "#f6a96b" : k > 0.85 ? "#e0705a" : st.event === "rain" || st.event === "snow" ? "#7d8fa6" : "#6cb8ff";
      const grd = g.createLinearGradient(0, s.y, 0, s.y + s.h);
      grd.addColorStop(0, top); grd.addColorStop(1, shade(top, 0.4));
      g.fillStyle = grd; g.fillRect(s.x, s.y, s.w, s.h);
      const sx = s.x + 40 + k * (s.w - 80), sy = s.y + s.h - 14 - Math.sin(k * Math.PI) * (s.h - 34);
      circle(g, sx, sy, 16, k > 0.85 ? "#ffb070" : "#fff1a8");
      g.fillStyle = "#4f8c35"; g.beginPath(); g.moveTo(s.x, s.y + s.h); for (let x = 0; x <= s.w; x += 40) g.lineTo(s.x + x, s.y + s.h - 10 - Math.sin(x / 90) * 7); g.lineTo(s.x + s.w, s.y + s.h); g.fill();
      const se = seasonOf(st.day);
      text(g, `Day ${st.day}`, s.x + 16, s.y + 26, { size: wide ? 28 : 24, align: "left", shadow: "rgba(0,0,0,.4)" });
      text(g, `${SEASONS[se]} · ${clock(st.tick)}`, s.x + 16, s.y + 58, { size: wide ? 20 : 18, align: "left", color: SEASON_COL[se], shadow: "rgba(0,0,0,.5)" });
      if (st.event && EVENT_TEXT[st.event]) text(g, { rain: "Rain", snow: "Snow", crows: "Crows!", crowsaway: "Scarecrow", boom: "Boom ×1.5" }[st.event], s.x + s.w - 16, s.y + 26, { size: wide ? 20 : 18, align: "right", shadow: "rgba(0,0,0,.5)" });
      text(g, `Hot: ${CROPS[st.hot].short}`, s.x + s.w - 16, s.y + 58, { size: wide ? 20 : 18, align: "right", color: "#ffe28a", shadow: "rgba(0,0,0,.5)" });
    }
    function drawField(g, t) {
      const { T, gx, gy } = geom();
      g.fillStyle = "#2f5a22"; rr(g, gx - 10, gy - 10, st.cols * T + 20, st.rows * T + 20, 16).fill();
      const sr = [0, 2, 4, 99][st.up.sprk];
      for (let i = 0; i < st.tiles.length; i++) {
        const tile = st.tiles[i], x = gx + (i % st.cols) * T, y = gy + Math.floor(i / st.cols) * T, row = Math.floor(i / st.cols);
        const pt = pop.has(i) ? pop.get(i) : 1, sc = pt < 0.4 ? 1 + Math.sin(pt / 0.4 * Math.PI) * 0.08 : 1;
        g.save(); g.translate(x + T / 2, y + T / 2); g.scale(sc, sc); g.translate(-T / 2, -T / 2);
        if (tile.t === 0) {
          g.fillStyle = (i + row) % 2 ? "#5d9b3c" : "#57933a"; rr(g, 3, 3, T - 6, T - 6, 10).fill();
          g.strokeStyle = "#78b851"; g.lineWidth = 2;
          for (let k = 0; k < 3; k++) { const tx = T * (0.25 + k * 0.25), ty = T * (0.35 + ((k * 37 + i * 13) % 40) / 100); g.beginPath(); g.moveTo(tx - 4, ty + 6); g.lineTo(tx - 2, ty); g.moveTo(tx, ty + 6); g.lineTo(tx + 1, ty - 2); g.moveTo(tx + 4, ty + 6); g.lineTo(tx + 5, ty + 1); g.stroke(); }
        } else {
          g.fillStyle = tile.w ? "#4a2f17" : "#7a5230"; rr(g, 3, 3, T - 6, T - 6, 10).fill();
          g.strokeStyle = tile.w ? "#3a2412" : "#674322"; g.lineWidth = 3;
          for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(10, (T * k) / 4); g.lineTo(T - 10, (T * k) / 4); g.stroke(); }
          if (tile.w) { g.strokeStyle = "rgba(140,200,255,.45)"; g.lineWidth = 2; g.beginPath(); g.moveTo(T * 0.16, T * 0.3); g.lineTo(T * 0.26, T * 0.3); g.moveTo(T * 0.2, T * 0.56); g.lineTo(T * 0.34, T * 0.56); g.stroke(); }
          if (tile.t === 2) drawPlant(g, tile, T, t + i);
          if (tile.t === 2 && !tile.w && tile.g < 1) drawDrop(g, T - 18, 18, T * 0.12);
        }
        if (row < sr && i % st.cols === 0) { g.fillStyle = "#9aa7b4"; g.fillRect(4, T / 2 - 3, 8, 6); }
        g.restore();
        if (i === hover && !cursorOn) { g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 3; rr(g, x + 3, y + 3, T - 6, T - 6, 10).stroke(); }
      }
      if (helper.on) drawHelper(g, helper.x, helper.y, T, helper.t);
      if (cursorOn && focus === "grid" && modal == null) focusRing(g, gx + cx * T + 2, gy + cy * T + 2, T - 4, T - 4, "#fff", t, 12);
    }
    function drawPlant(g, tile, T, t) {
      const c = CROPS[tile.c], sz = Math.min(1, tile.g), cxp = T / 2, base = T * 0.78, sway = Math.sin(t * 2) * 2 * sz;
      if (sz < 0.15) { circle(g, cxp, base - 4, T * 0.07, "#5a3a1c"); g.strokeStyle = c.leaf; g.lineWidth = 3; g.beginPath(); g.moveTo(cxp, base - 6); g.lineTo(cxp + 2, base - 6 - T * 0.08); g.stroke(); return; }
      const hgt = T * (0.2 + 0.4 * sz);
      g.strokeStyle = shade(c.leaf, -0.2); g.lineWidth = Math.max(3, T * 0.045); g.lineCap = "round";
      g.beginPath(); g.moveTo(cxp, base); g.quadraticCurveTo(cxp + sway, base - hgt / 2, cxp + sway, base - hgt); g.stroke();
      g.fillStyle = c.leaf;
      const leaves = sz < 0.5 ? 2 : 4;
      for (let k = 0; k < leaves; k++) {
        const ly = base - hgt * (0.3 + 0.18 * k), dir = k % 2 ? 1 : -1, lw = T * (0.1 + 0.08 * sz);
        g.beginPath(); g.ellipse(cxp + sway * (ly / base) + dir * lw * 0.8, ly, lw, lw * 0.42, dir * -0.5, 0, TAU); g.fill();
      }
      if (sz >= 0.6) cropIcon(g, tile.c, cxp + sway, base - hgt * 0.8, T * (tile.g >= 1 ? 0.3 : 0.16), tile.g >= 1 ? 1 : 0.55);
      if (tile.g >= 1) {
        const by = 16 + Math.sin(t * 5) * 3;
        circle(g, T - 18, by, 11, ctx.pal.good); text(g, "✓", T - 18, by + 1, { size: 14, color: "#fff" });
      }
    }
    function drawDrop(g, x, y, s) {
      g.fillStyle = ctx.pal.info; g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x + s * 0.9, y + s * 0.2, x, y + s * 0.7); g.quadraticCurveTo(x - s * 0.9, y + s * 0.2, x, y - s); g.fill();
      g.fillStyle = "rgba(255,255,255,.5)"; circle(g, x - s * 0.25, y + s * 0.1, s * 0.18, "rgba(255,255,255,.6)");
    }
    function drawHelper(g, x, y, T, t) {
      const s = T * 0.22, bob = Math.sin(t * 8) * 2;
      circle(g, x, y + s * 1.1, s * 0.8, "rgba(0,0,0,.25)");
      g.fillStyle = "#3d6fd6"; rr(g, x - s * 0.5, y - s * 0.2 + bob, s, s * 1.1, 4).fill();
      circle(g, x, y - s * 0.55 + bob, s * 0.42, "#f2c79a");
      g.fillStyle = "#e6c35a"; g.beginPath(); g.ellipse(x, y - s * 0.85 + bob, s * 0.75, s * 0.18, 0, 0, TAU); g.fill(); g.fillRect(x - s * 0.35, y - s * 1.15 + bob, s * 0.7, s * 0.3);
    }
    function drawCrow(g, x, y, t) {
      const f = Math.sin(t * 14) * 10;
      g.strokeStyle = "#1b1b1b"; g.lineWidth = 5; g.lineCap = "round";
      g.beginPath(); g.moveTo(x - 22, y - f); g.quadraticCurveTo(x - 8, y - 6, x, y); g.quadraticCurveTo(x + 8, y - 6, x + 22, y - f); g.stroke();
      circle(g, x, y + 2, 6, "#1b1b1b");
    }
    function drawInfo(g) {
      const r = L.info;
      let s = "";
      const i = !cursorOn && hover >= 0 ? hover : cursorOn && focus === "grid" ? cy * st.cols + cx : -1;
      if (focus === "seeds" && cursorOn) s = `${CROPS[st.sel].name}: ${CROPS[st.sel].cost}c seed, sells ${price(st, st.sel)}c, ${CROPS[st.sel].days} day${CROPS[st.sel].days > 1 ? "s" : ""}${CROPS[st.sel].regrow ? ", regrows" : ""}`;
      else if (i >= 0 && st.tiles[i]) {
        const tile = st.tiles[i];
        s = tile.t === 0 ? "Grass: tap to till" : tile.t === 1 ? `Tilled: tap to plant ${CROPS[st.sel].name} (${CROPS[st.sel].cost}c)` : ripe(tile) ? `${CROPS[tile.c].name} is ripe: tap to harvest` : `${CROPS[tile.c].name} ${Math.floor(tile.g * 100)}% · ${tile.w ? "watered" : "dry: tap to water"}${inSeason(tile.c, seasonOf(st.day)) ? "" : " · out of season (slow)"}`;
      } else s = `Seed: ${CROPS[st.sel].name} · Basket ${basketCount(st)}`;
      text(g, s, r.x + r.w / 2, r.y + r.h / 2, { size: wide ? 20 : 17, color: "#f4ffe8", shadow: "rgba(0,0,0,.5)" });
    }
    function drawGoal(g) {
      const r = L.goal, k = Math.min(1, st.coins / GOAL);
      if (wide) {
        g.fillStyle = "#3b3122"; rr(g, r.x, r.y, r.w, r.h, 14).fill();
        coinIcon(g, r.x + 34, r.y + 40, 18);
        text(g, st.coins.toLocaleString(), r.x + 62, r.y + 42, { size: 36, align: "left", color: "#ffe28a" });
        text(g, `Goal ${GOAL.toLocaleString()}`, r.x + r.w - 16, r.y + 42, { size: 18, align: "right", color: "#c9b994" });
        g.fillStyle = "#1e1810"; rr(g, r.x + 16, r.y + 78, r.w - 32, 26, 13).fill();
        g.fillStyle = ctx.pal.good; rr(g, r.x + 16, r.y + 78, Math.max(26, (r.w - 32) * k), 26, 13).fill();
        text(g, Math.floor(k * 100) + "%", r.x + r.w / 2, r.y + 92, { size: 16, color: "#fff", shadow: "rgba(0,0,0,.6)" });
      } else {
        g.fillStyle = "#1e1810"; rr(g, r.x, r.y, r.w, r.h, 20).fill();
        g.fillStyle = ctx.pal.good; rr(g, r.x, r.y, Math.max(40, r.w * k), r.h, 20).fill();
        coinIcon(g, r.x + 22, r.y + r.h / 2, 13);
        text(g, `${st.coins.toLocaleString()} / ${GOAL.toLocaleString()} coins`, r.x + r.w / 2 + 10, r.y + r.h / 2 + 1, { size: 20, color: "#fff", shadow: "rgba(0,0,0,.7)" });
      }
    }
    function drawSeeds(g, t) {
      if (wide) text(g, "Seeds  (★ = in season)", L.seeds.x, L.seeds.y - 4 - 14, { size: 18, align: "left", color: "#c9b994" });
      const se = seasonOf(st.day);
      for (let c = 0; c < CROPS.length; c++) {
        const r = chipRect(c), sel = c === st.sel, cr = CROPS[c];
        g.fillStyle = sel ? "#f4e6c0" : "rgba(30,24,16,.82)"; rr(g, r.x, r.y, r.w, r.h, 12).fill();
        if (sel) { g.strokeStyle = "#ffd84a"; g.lineWidth = 3; rr(g, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, 12).stroke(); }
        const col = sel ? "#3a2a12" : "#f4e6c0";
        if (wide) {
          cropIcon(g, c, r.x + 30, r.y + r.h / 2, 18, 1);
          text(g, cr.short, r.x + 56, r.y + 21, { size: 18, align: "left", color: col });
          text(g, `${cr.cost}c → ${price(st, c)}c`, r.x + 56, r.y + 43, { size: 15, align: "left", color: sel ? "#6b5530" : "#bfae88", weight: 600 });
        } else {
          cropIcon(g, c, r.x + r.w / 2, r.y + 21, 14, 1);
          text(g, cr.short, r.x + r.w / 2, r.y + 47, { size: 16, color: col });
          text(g, cr.cost + "c", r.x + r.w - 6, r.y + 12, { size: 13, align: "right", color: sel ? "#6b5530" : "#bfae88" });
        }
        if (inSeason(c, se)) text(g, "★", r.x + 10, r.y + 13, { size: 15, color: "#ffc93c" });
        if (c === st.hot) {
          if (wide) text(g, "HOT", r.x + r.w - 24, r.y + r.h - 11, { size: 11, color: "#ff7a3d" });
          else { g.fillStyle = "#ff6a2a"; rr(g, r.x + r.w / 2 - 20, r.y - 7, 40, 15, 7).fill(); text(g, "HOT", r.x + r.w / 2, r.y + 1, { size: 11, color: "#fff" }); }
        }
      }
      if (focus === "seeds" && cursorOn && modal == null) { const r = chipRect(st.sel); focusRing(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, "#fff", t, 14); }
    }
    function drawButtons(g) {
      for (const b of L.btn) {
        const col = b.k === "sell" ? "#d98b1f" : b.k === "shop" ? "#3f7fd0" : "#5b4a8a";
        g.fillStyle = shade(col, -0.35); rr(g, b.x, b.y + 4, b.w, b.h, 16).fill();
        g.fillStyle = col; rr(g, b.x, b.y, b.w, b.h, 16).fill();
        if (b.k === "sell") {
          const n = basketCount(st), v = basketValue(st);
          if (wide) {
            text(g, "Market stand", b.x + b.w / 2, b.y + 24, { size: 18, color: "#ffe9c2" });
            let bx = b.x + 20;
            for (const [c, cnt] of Object.entries(st.basket)) { if (bx > b.x + b.w - 50) break; cropIcon(g, +c, bx + 12, b.y + 58, 12, 1); text(g, "×" + cnt, bx + 26, b.y + 60, { size: 15, align: "left" }); bx += 62; }
            if (!n) text(g, "basket empty", b.x + b.w / 2, b.y + 60, { size: 16, color: "#ffe9c2", weight: 600 });
            text(g, n ? `Sell ${n} for ${v.toLocaleString()}  (C)` : "Sell (C)", b.x + b.w / 2, b.y + 104, { size: 22 });
          } else {
            text(g, n ? `Sell ${n}` : "Sell", b.x + b.w / 2, b.y + 26, { size: 22 });
            text(g, n ? `+${v.toLocaleString()} coins` : "basket empty", b.x + b.w / 2, b.y + 54, { size: 15, color: "#ffe9c2", weight: 600 });
          }
        } else text(g, b.k === "shop" ? "Shop" : "Sleep", b.x + b.w / 2, b.y + b.h / 2 - (wide ? 8 : 0), { size: wide ? 26 : 21 });
        if (wide && b.k !== "sell") text(g, b.k === "shop" ? "upgrades (X)" : "end the day", b.x + b.w / 2, b.y + b.h / 2 + 20, { size: 14, color: "rgba(255,255,255,.75)", weight: 600 });
      }
    }
    function drawBanner(g) {
      const a = Math.min(1, banner.t * 4, (4 - banner.t) * 2), lh = wide ? 30 : 26, w = Math.min(W - 24, 640), h = 24 + banner.lines.length * lh;
      const x = (W - w) / 2, y = wide ? 140 : 176;
      g.globalAlpha = a; g.fillStyle = "rgba(20,16,10,.88)"; rr(g, x, y, w, h, 16).fill();
      banner.lines.forEach((l, k) => text(g, l, W / 2, y + 12 + lh * (k + 0.5), { size: k ? (wide ? 19 : 16) : wide ? 24 : 21, color: k ? "#f4e6c0" : "#ffe28a", weight: k ? 600 : 800 }));
      g.globalAlpha = 1;
    }
    function drawCard(g, title, lines, btn) {
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, 0, W, H);
      const w = Math.min(W - 24, 680), lh = wide ? 34 : 30, wrapped = lines.flatMap((l) => wrap(g, l, w - 40, wide ? 20 : 17)), h = 160 + wrapped.length * lh;
      const x = (W - w) / 2, y = (H - h) / 2;
      g.fillStyle = "#f4e6c0"; rr(g, x, y, w, h, 20).fill();
      text(g, title, W / 2, y + 40, { size: wide ? 32 : 26, color: "#3a2a12", weight: 800 });
      wrapped.forEach((l, k) => text(g, l, W / 2, y + 84 + k * lh, { size: wide ? 20 : 17, color: "#4a3a20", weight: 600 }));
      g.fillStyle = "#3f9e43"; rr(g, W / 2 - 120, y + h - 70, 240, 54, 27).fill();
      text(g, btn, W / 2, y + h - 43, { size: 20 });
    }
    function drawShop(g, t) {
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, 0, W, H);
      const s = shopRect();
      g.fillStyle = "#f4e6c0"; rr(g, s.x, s.y, s.w, s.h, 20).fill();
      text(g, "Shop", s.x + 24, s.y + 40, { size: 30, align: "left", color: "#3a2a12", weight: 800 });
      coinIcon(g, s.x + s.w - 150, s.y + 40, 13);
      text(g, st.coins.toLocaleString(), s.x + s.w - 130, s.y + 41, { size: 22, align: "left", color: "#6b4a10" });
      const rows = [{ name: "Sleep till morning", desc: "Skip the rest of today (crops still grow)", cost: null, lvl: null }, ...UPGRADES.map((u) => ({ name: u.name, desc: st.up[u.id] < u.costs.length ? u.desc[st.up[u.id]] : "Fully upgraded", cost: upCost(st, u.id), lvl: [st.up[u.id], u.costs.length] }))];
      rows.forEach((r, k) => {
        const y = s.y + 80 + k * s.rh, sel = k === shopSel;
        g.fillStyle = sel ? "#ffe9a8" : k % 2 ? "#ead9ae" : "#efdfb6"; rr(g, s.x + 12, y + 3, s.w - 24, s.rh - 6, 12).fill();
        const bw = wide ? 150 : 112;
        text(g, r.name, s.x + 26, y + (wide ? 26 : 26), { size: wide ? 21 : 18, align: "left", color: "#3a2a12" });
        for (const l of wrap(g, r.desc, s.w - bw - 150, wide ? 16 : 14).slice(0, 2).map((l, j) => [l, j])) text(g, l[0], s.x + 26, y + (wide ? 50 : 50) + l[1] * 17, { size: wide ? 16 : 14, align: "left", color: "#6b5530", weight: 600 });
        if (r.lvl) for (let d = 0; d < r.lvl[1]; d++) circle(g, s.x + s.w - bw - 40 - (r.lvl[1] - 1 - d) * 18, y + s.rh / 2, 6, d < r.lvl[0] ? "#3f9e43" : "#c9b994");
        const can = r.cost == null ? r.lvl == null : st.coins >= r.cost, bx = s.x + s.w - bw - 22;
        g.fillStyle = r.cost == null && r.lvl ? "#b9a77f" : can ? "#3f9e43" : "#a08a5c"; rr(g, bx, y + 12, bw, s.rh - 24, 12).fill();
        text(g, r.lvl == null ? "Sleep" : r.cost == null ? "Max" : r.cost.toLocaleString() + "c", bx + bw / 2, y + s.rh / 2 + 1, { size: wide ? 20 : 17 });
        if (sel) focusRing(g, s.x + 10, y + 1, s.w - 20, s.rh - 2, "#7a5a10", t, 12);
      });
      g.fillStyle = "#7a5a3a"; rr(g, s.x + s.w / 2 - 110, s.y + s.h - 62, 220, 50, 25).fill();
      text(g, "Close", s.x + s.w / 2, s.y + s.h - 37, { size: 20 });
    }
    function cropIcon(g, c, x, y, s, a) {
      const cr = CROPS[c]; g.globalAlpha = a;
      const col = cr.color, dk = shade(col, -0.3);
      const glossy = (px, py, r) => { circle(g, px, py, r, col); circle(g, px - r * 0.3, py - r * 0.35, r * 0.3, "rgba(255,255,255,.5)"); };
      switch (cr.id) {
        case "sunroot": g.fillStyle = col; g.beginPath(); g.moveTo(x - s * 0.7, y - s * 0.2); g.quadraticCurveTo(x, y - s * 0.9, x + s * 0.7, y - s * 0.2); g.quadraticCurveTo(x + s * 0.2, y + s * 0.6, x, y + s); g.quadraticCurveTo(x - s * 0.2, y + s * 0.6, x - s * 0.7, y - s * 0.2); g.fill(); break;
        case "bluepea": g.fillStyle = "#6cbf3a"; g.beginPath(); g.ellipse(x, y, s, s * 0.45, -0.4, 0, TAU); g.fill(); for (let k = -1; k <= 1; k++) circle(g, x + k * s * 0.5 * Math.cos(0.4), y - k * s * 0.5 * Math.sin(0.4), s * 0.26, col); break;
        case "starberry": for (const [dx, dy] of [[-0.45, 0], [0.45, 0], [0, 0.55], [0, -0.4]]) glossy(x + dx * s, y + dy * s, s * 0.42); break;
        case "ember": g.fillStyle = col; g.beginPath(); g.moveTo(x - s * 0.35, y - s * 0.7); g.quadraticCurveTo(x + s * 0.7, y - s * 0.6, x + s * 0.2, y + s); g.quadraticCurveTo(x - s * 0.6, y, x - s * 0.35, y - s * 0.7); g.fill(); g.fillStyle = "#3a8a2a"; g.fillRect(x - s * 0.4, y - s * 0.95, s * 0.3, s * 0.3); break;
        case "honeycorn": g.fillStyle = "#7ab83a"; g.beginPath(); g.ellipse(x - s * 0.3, y + s * 0.2, s * 0.25, s * 0.8, 0.3, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.ellipse(x + s * 0.05, y, s * 0.38, s * 0.95, 0, 0, TAU); g.fill(); g.fillStyle = dk; for (let k = -2; k <= 2; k++) g.fillRect(x - s * 0.25, y + k * s * 0.3, s * 0.6, 1.5); break;
        case "moonmelon": glossy(x, y, s * 0.95); g.strokeStyle = shade(col, -0.25); g.lineWidth = 2; for (const k of [-0.4, 0, 0.4]) { g.beginPath(); g.ellipse(x + k * s, y, s * 0.18, s * 0.9, 0, 0, TAU); g.stroke(); } break;
        case "squash": g.fillStyle = col; g.beginPath(); g.ellipse(x, y + s * 0.15, s * 0.95, s * 0.7, 0, 0, TAU); g.fill(); g.strokeStyle = dk; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + s * 0.15, s * 0.35, s * 0.7, 0, 0, TAU); g.stroke(); g.fillStyle = "#4a7a2a"; g.fillRect(x - 2, y - s * 0.75, 4, s * 0.3); break;
        case "frostkale": for (let k = 0; k < 6; k++) { const an = (k / 6) * TAU; g.fillStyle = k % 2 ? col : shade(col, -0.2); g.beginPath(); g.ellipse(x + Math.cos(an) * s * 0.45, y + Math.sin(an) * s * 0.45, s * 0.42, s * 0.26, an, 0, TAU); g.fill(); } circle(g, x, y, s * 0.3, "#e8fbff"); break;
      }
      g.globalAlpha = 1;
    }
    function coinIcon(g, x, y, r) { circle(g, x, y, r, "#e0a81e"); circle(g, x, y, r * 0.75, "#ffd84a"); text(g, "c", x, y + 1, { size: r * 1.1, color: "#a87408", weight: 800 }); }
  },
};

function wrap(g, s, maxW, size) {
  g.font = `600 ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const words = s.split(" "), out = [];
  let line = "";
  for (const w of words) { const tryL = line ? line + " " + w : w; if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL; }
  if (line) out.push(line);
  return out;
}
function fmtDur(ms) { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; }
