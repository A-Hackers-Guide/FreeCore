// Mosswall — garden tower defence. Moss-covered stone towers guard the vegetable
// patch from slugs, beetles, aphid swarms and moths across six gardens of 25 waves.
import { MAPS, COLS, ROWS, TOWERS, TOWER_IDS, ENEMIES, WAVES, TARGETS, createGame, snapshot, towerAt, canBuild, build, upgrade, sell, cycleTarget, startWave, step, wavePreview, towerStats, upgradeCost, sellValue, score, wavesCleared, cell } from "../logic/mosswall.js";
import { rr, circle, text, shade, alpha, particles, shaker, clamp, lerp, TAU } from "../lib/draw.js";

const PROG_KEY = "freegames.mosswall.progress";
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const THEME = {
  day: { g1: "#6fb456", g2: "#67ab4f", path: "#c9a26a", pathDk: "#a9844f", edge: "#4f8a3c", tint: null, sky: "#2d4a22" },
  dusk: { g1: "#7aa851", g2: "#71a04a", path: "#d0a06a", pathDk: "#a87c4c", edge: "#557f37", tint: "rgba(255,140,60,.10)", sky: "#3a3020" },
  night: { g1: "#3f6b4a", g2: "#3a6444", path: "#8f7a5e", pathDk: "#6e5d47", edge: "#2c4f36", tint: "rgba(20,30,80,.22)", sky: "#141d2a" },
};
const TCOL = { pebble: "#b9a58a", fern: "#7fd8ff", thorn: "#6fbf4a", beacon: "#ffd166", sap: "#e8a33c" };

export default {
  size: (aspect) => (aspect < 0.9 ? [420, Math.round(clamp(420 / aspect, 800, 920))] : [1000, 540]),
  realtime: true,
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = H > W, U = ctx.bigUI ? 1.15 : 1;
    const C = portrait ? 40 : 50, OX = 10, OY = portrait ? 10 : 20;
    const PX = portrait ? 10 : OX + COLS * C + 14, PY = portrait ? OY + COLS * C + 12 : 16, PW = portrait ? W - 20 : W - PX - 10, PH = portrait ? H - PY - 10 : H - 32;
    const fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    const prog = lsGet(PROG_KEY, { cleared: {} });
    if (!prog.cleared) prog.cleared = {};
    let screen = "maps", mapSel = 0, game = null, speed = 1, radial = null, cur = { x: 2, y: 2, show: false }, selTower = null, banner = null, texts = [], rings = [], time = 0, lastSnap = null, ending = false, flash = 0, hover = null, buttons = [];

    // grid <-> screen
    const sx = (gx, gy) => (portrait ? OX + gy * C : OX + gx * C);
    const sy = (gx, gy) => (portrait ? OY + gx * C : OY + gy * C);
    const toCell = (x, y) => { const a = Math.floor((x - OX) / C), b = Math.floor((y - OY) / C); const gx = portrait ? b : a, gy = portrait ? a : b; return gx >= 0 && gy >= 0 && gx < COLS && gy < ROWS ? { x: gx, y: gy } : null; };

    function newGame(mi, snap) {
      game = createGame(mi, ctx.diff, snap);
      screen = "game"; speed = 1; radial = null; selTower = null; ending = false;
      const sp = game.map.pads[0]; cur = { x: sp.x, y: sp.y, show: false };
      lastSnap = snapshot(game);
      banner = { s: MAPS[mi].name, sub: snap ? `Wave ${game.wave} of ${WAVES}` : "Tap a stone pad to build", t: 2.4 };
      hud(); ctx.save();
    }
    if (saved && saved.map != null && MAPS[saved.map]) newGame(saved.map, saved);

    function hud() {
      if (!game) return ctx.hud({ Gardens: `${Object.keys(prog.cleared).length}/${MAPS.length}` });
      ctx.hud({ Wave: `${Math.min(game.wave, WAVES)}/${WAVES}`, Lives: game.lives, Gold: game.gold, Score: score(game) });
    }
    function persist() { lastSnap = snapshot(game); ctx.save(); hud(); }

    /* ---------------------------------------------------------- actions */
    function openAt(x, y) {
      if (!game || game.phase === "won" || game.phase === "lost") return;
      cur.x = x; cur.y = y;
      const t = towerAt(game, x, y);
      if (t) { openTowerMenu(t); return; }
      if (cell(game.map, x, y) === "o") { openBuildMenu(x, y); return; }
      radial = null; selTower = null;
      const c = cell(game.map, x, y);
      if (c === "#" || c === "S" || c === "E") ctx.toast("Towers go on the round stone pads");
    }
    function openBuildMenu(x, y) {
      selTower = null;
      radial = { kind: "build", x, y, idx: 0, items: [...TOWER_IDS.map((id) => ({ id, label: TOWERS[id].short, cost: TOWERS[id].cost, ok: () => game.gold >= TOWERS[id].cost, fn: () => doBuild(id, x, y) })), { id: "close", label: "Close", ok: () => true, fn: () => { radial = null; } }] };
      ctx.sfx("select");
    }
    function openTowerMenu(t) {
      selTower = t;
      radial = { kind: "tower", x: t.x, y: t.y, idx: 0, items: [
        { id: "up", label: () => (upgradeCost(t) == null ? "Max" : "Upgrade"), cost: () => upgradeCost(t), ok: () => upgradeCost(t) != null && game.gold >= upgradeCost(t), fn: () => doUpgrade(t) },
        { id: "target", label: () => t.target[0].toUpperCase() + t.target.slice(1), ok: () => !!TOWERS[t.type].dmg && !TOWERS[t.type].pulse, fn: () => { cycleTarget(t); ctx.sfx("click"); persist(); } },
        { id: "sell", label: "Sell", cost: () => -sellValue(t), ok: () => true, fn: () => doSell(t) },
        { id: "close", label: "Close", ok: () => true, fn: () => { radial = null; selTower = null; } },
      ] };
      ctx.sfx("select");
    }
    function doBuild(id, x, y) {
      const t = build(game, id, x, y);
      if (!t) { ctx.sfx("error"); ctx.toast(game.gold < TOWERS[id].cost ? `Need ${TOWERS[id].cost} gold` : "Can't build there"); return; }
      ctx.sfx("place"); ctx.haptic("tap");
      burstAt(x + 0.5, y + 0.5, ["#8fd16a", "#c9b79a", "#fff"], 14);
      radial = null; selTower = t;
      persist();
    }
    function doUpgrade(t) {
      if (!upgrade(game, t)) { ctx.sfx("error"); if (upgradeCost(t) != null) ctx.toast(`Need ${upgradeCost(t)} gold`); return; }
      ctx.sfx("power"); ctx.haptic("tap");
      burstAt(t.x + 0.5, t.y + 0.5, ["#ffd166", "#fff", TCOL[t.type]], 18);
      if (t.lvl === 2) ctx.badge("maxed");
      persist();
    }
    function doSell(t) {
      const v = sell(game, t);
      ctx.sfx("coin");
      floatText(t.x + 0.5, t.y + 0.3, `+${v}`, "#ffd166");
      burstAt(t.x + 0.5, t.y + 0.5, ["#9a8f80", "#c9b79a"], 10);
      radial = null; selTower = null;
      persist();
    }
    function goWave() {
      if (!game) return;
      if (game.phase === "build") {
        if (!game.towers.length) { ctx.toast("Build a tower first: tap a stone pad"); ctx.sfx("error"); return; }
        lastSnap = snapshot(game); ctx.save();
        startWave(game); radial = null;
        ctx.sfx("whoosh");
        banner = { s: `Wave ${game.wave}`, sub: game.wave === WAVES ? "The final wave!" : null, t: 1.4 };
        hud();
      } else if (game.phase === "wave") { speed = speed === 1 ? 2 : 1; ctx.sfx("click"); }
    }

    function burstAt(gx, gy, color, n) { fx.burst(sx(gx, gy), sy(gx, gy), { n: ctx.lowFx ? Math.ceil(n / 3) : n, color, speed: 120, life: 0.55, size: 4 }); }
    function floatText(gx, gy, s, color) { texts.push({ x: sx(gx, gy), y: sy(gx, gy), s, color, t: 0 }); }

    function handleEvents() {
      for (const e of game.events) {
        if (e.type === "kill") { ctx.sfx(e.boss ? "explode" : "hit", { pitch: 1.2 + Math.random() * 0.3 }); burstAt(e.x, e.y, e.boss ? ["#ffd166", "#ff6b4a", "#fff"] : ["#a6d36a", "#e8f5c8", "#7a5a3a"], e.boss ? 60 : 10); floatText(e.x, e.y - 0.3, `+${e.bounty}`, "#ffd166"); if (e.boss) { shake.add(12); ctx.badge("boss"); } }
        else if (e.type === "leak") { ctx.sfx("thud"); ctx.haptic("warn"); shake.add(e.n > 2 ? 14 : 5); flash = 0.35; }
        else if (e.type === "pulse") { rings.push({ x: e.x, y: e.y, r: e.r, t: 0, c: e.tt === "fern" ? "#bfefff" : "#9be06a" }); if (Math.random() < 0.5) ctx.sfx(e.tt === "fern" ? "flip" : "tick", { pitch: e.tt === "fern" ? 1.6 : 0.8 }); }
        else if (e.type === "shoot") { if (Math.random() < 0.6) ctx.sfx(e.tt === "sap" ? "thud" : "shoot", { pitch: e.tt === "sap" ? 1.5 : 1.8 }); }
        else if (e.type === "splash") { rings.push({ x: e.x, y: e.y, r: e.r, t: 0, c: "#ffb347" }); burstAt(e.x, e.y, ["#e8a33c", "#ffd88a"], 8); }
        else if (e.type === "boss") { banner = { s: "A giant approaches!", sub: "Boss wave", t: 2.2 }; ctx.sfx("power", { pitch: 0.6 }); }
        else if (e.type === "waveclear") { ctx.sfx("coin"); banner = { s: `Wave ${e.wave} cleared`, sub: `+${e.bonus} gold`, t: 1.6 }; if (game.phase === "build") { speed = 1; persist(); } }
        else if (e.type === "won" && !ending) {
          ending = true;
          prog.cleared[game.mapIdx] = Math.max(prog.cleared[game.mapIdx] ?? -1, game.diff); lsSet(PROG_KEY, prog);
          ctx.badge("firstwin");
          if (game.lives === game.maxLives) ctx.badge("untouched");
          if (MAPS.every((_, i) => prog.cleared[i] != null)) ctx.badge("allmaps");
          const sc = score(game);
          ctx.later(() => ctx.end({ won: true, score: sc, title: "Garden saved!", detail: `${MAPS[game.mapIdx].name}: all ${WAVES} waves held · ${game.lives}/${game.maxLives} lives · ${game.gold} gold` }), 1400);
        } else if (e.type === "lost" && !ending) {
          ending = true;
          const sc = score(game);
          ctx.later(() => ctx.end({ won: false, score: sc, title: "The garden was eaten", detail: `${MAPS[game.mapIdx].name}: held ${wavesCleared(game)} of ${WAVES} waves` }), 1200);
        }
      }
      if (game.events.length) hud();
      game.events.length = 0;
    }

    /* ---------------------------------------------------------- radial geometry */
    function radialItems() {
      if (!radial) return [];
      const n = radial.items.length, R = C * (portrait ? 1.45 : 1.35), r = C * (portrait ? 0.6 : 0.55);
      let cx = sx(radial.x + 0.5, radial.y + 0.5), cy = sy(radial.x + 0.5, radial.y + 0.5);
      const bw = portrait ? W : OX + COLS * C, bh = portrait ? OY + COLS * C : H;
      cx = clamp(cx, R + r + 4, bw - R - r - 4); cy = clamp(cy, R + r + 4, bh - R - r - 4);
      return radial.items.map((it, i) => { const a = -Math.PI / 2 + (i / n) * TAU; return { it, i, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, r, cx, cy }; });
    }
    const val = (v) => (typeof v === "function" ? v() : v);

    /* ---------------------------------------------------------- map select layout */
    function mapCards() {
      const cols = portrait ? 2 : 3, rows = Math.ceil(MAPS.length / cols), top = portrait ? 80 : 74, pad = portrait ? 14 : 40, gap = portrait ? 12 : 20;
      const cw = (W - pad * 2 - gap * (cols - 1)) / cols, ch = Math.min(portrait ? 230 : 210, (H - top - 40 - gap * (rows - 1)) / rows);
      return MAPS.map((m, i) => ({ x: pad + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, cols }));
    }

    hud();
    return {
      update(dt) {
        time += dt;
        fx.update(dt); shake.update(dt);
        flash = Math.max(0, flash - dt);
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        for (const t of texts) { t.t += dt; t.y -= 26 * dt; }
        texts = texts.filter((t) => t.t < 1);
        for (const r of rings) r.t += dt;
        rings = rings.filter((r) => r.t < 0.45);
        if (screen === "game" && game && game.phase === "wave") {
          for (let i = 0; i < speed; i++) { step(game, dt); handleEvents(); if (game.phase !== "wave") break; }
        }
      },
      button(b, p, repeat) {
        if (screen === "maps") {
          const cols = portrait ? 2 : 3, n = MAPS.length;
          if (b === "left") mapSel = (mapSel + n - 1) % n; else if (b === "right") mapSel = (mapSel + 1) % n;
          else if (b === "up") mapSel = (mapSel + n - cols) % n; else if (b === "down") mapSel = (mapSel + cols) % n;
          else if (b === "a" && !repeat) { newGame(mapSel); return; }
          else return;
          ctx.sfx("move"); return;
        }
        if (!game) return;
        if (radial) {
          const n = radial.items.length;
          if (b === "left" || b === "up") { radial.idx = (radial.idx + n - 1) % n; ctx.sfx("move"); }
          else if (b === "right" || b === "down") { radial.idx = (radial.idx + 1) % n; ctx.sfx("move"); }
          else if (b === "a" && !repeat) { const it = radial.items[radial.idx]; if (it.ok()) it.fn(); else { ctx.sfx("error"); if (val(it.cost) > 0) ctx.toast(`Need ${val(it.cost)} gold`); } }
          else if (b === "b" && !repeat) { radial = null; ctx.sfx("click"); }
          else if (b === "c" && !repeat) goWave();
          return;
        }
        const map = portrait ? { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] } : { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
        if (map[b]) {
          if (cur.show) { cur.x = clamp(cur.x + map[b][0], 0, COLS - 1); cur.y = clamp(cur.y + map[b][1], 0, ROWS - 1); }
          cur.show = true; selTower = towerAt(game, cur.x, cur.y); ctx.sfx("tick"); return;
        }
        if (b === "a" && !repeat) { cur.show = true; openAt(cur.x, cur.y); }
        else if (b === "c" && !repeat) goWave();
        else if (b === "b" && !repeat) { selTower = null; }
      },
      pointer(type, x, y) {
        if (type === "move") { hover = toCell(x, y); return; }
        if (type !== "down") return;
        if (screen === "maps") {
          const i = mapCards().findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          if (i >= 0) { mapSel = i; newGame(i); }
          return;
        }
        if (!game) return;
        if (radial) {
          const hit = radialItems().find((q) => Math.hypot(q.x - x, q.y - y) <= q.r + 6);
          if (hit) { radial.idx = hit.i; const it = hit.it; if (it.ok()) it.fn(); else { ctx.sfx("error"); if (val(it.cost) > 0) ctx.toast(`Need ${val(it.cost)} gold`); } return; }
          radial = null;
        }
        const btn = buttons.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
        if (btn) { btn.fn(); return; }
        const c = toCell(x, y);
        cur.show = false;
        if (c) openAt(c.x, c.y);
        else selTower = null;
      },
      serialize() { return game ? (game.phase === "build" ? snapshot(game) : lastSnap) : null; },
      draw(g) {
        if (screen === "maps") return drawMaps(g);
        drawGame(g);
      },
      _dbg: { get game() { return game; }, get radial() { return radial; }, get screen() { return screen; }, get speed() { return speed; }, newGame, openAt, goWave },
    };

    /* ================================================================ drawing */
    function drawMapTiles(g, map, theme, ox, oy, cs, trans, full) {
      const th = THEME[theme];
      const X = (gx, gy) => ox + (trans ? gy : gx) * cs, Y = (gx, gy) => oy + (trans ? gx : gy) * cs;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        g.fillStyle = (x + y) % 2 ? th.g1 : th.g2; g.fillRect(X(x, y), Y(x, y), cs + 0.5, cs + 0.5);
        if (full && hash2(x, y) > 0.55) { g.fillStyle = alpha("#ffffff", 0.08); const k = hash2(y, x); g.fillRect(X(x, y) + k * cs * 0.7, Y(x, y) + hash2(x + 3, y) * cs * 0.7, cs * 0.06, cs * 0.16); g.fillRect(X(x, y) + k * cs * 0.3 + 6, Y(x, y) + hash2(x, y + 5) * cs * 0.8, cs * 0.06, cs * 0.14); }
      }
      // path as a thick rounded trail
      const pts = map.path;
      if (pts.length) {
        const P = (p) => [ox + (trans ? p.y : p.x) * cs, oy + (trans ? p.x : p.y) * cs];
        g.lineCap = "round"; g.lineJoin = "round";
        for (const [w, c] of [[0.92, th.edge], [0.8, th.pathDk], [0.62, th.path]]) {
          g.strokeStyle = c; g.lineWidth = cs * w; g.beginPath();
          pts.forEach((p, i) => { const [a, b] = P(p); i ? g.lineTo(a, b) : g.moveTo(a, b); });
          g.stroke();
        }
        if (full) { g.fillStyle = alpha(th.pathDk, 0.7); for (let i = 1; i < pts.length; i++) { const k = hash2(i, 9); const p = { x: lerp(pts[i - 1].x, pts[i].x, k), y: lerp(pts[i - 1].y, pts[i].y, k) }; const [a, b] = P(p); circle(g, a + (hash2(i, 2) - 0.5) * cs * 0.4, b + (hash2(i, 3) - 0.5) * cs * 0.4, cs * 0.05, alpha(th.pathDk, 0.8)); } }
      }
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const c = map.grid[y][x], cx = X(x, y) + cs / 2, cy = Y(x, y) + cs / 2, k = hash2(x, y);
        if (c === "o") {
          circle(g, cx, cy + cs * 0.05, cs * 0.4, "rgba(0,0,0,.18)");
          const grd = g.createRadialGradient(cx - cs * 0.12, cy - cs * 0.14, 1, cx, cy, cs * 0.4);
          grd.addColorStop(0, "#c8c3b8"); grd.addColorStop(1, "#8d877c");
          g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, cs * 0.38, 0, TAU); g.fill();
          circle(g, cx - cs * 0.18, cy + cs * 0.14, cs * 0.1, "#6aa84f"); circle(g, cx + cs * 0.2, cy - cs * 0.12, cs * 0.07, "#7cbf5a");
        } else if (c === "x") {
          if (k > 0.5) { circle(g, cx, cy + cs * 0.12, cs * 0.34, "rgba(0,0,0,.15)"); circle(g, cx - cs * 0.08, cy, cs * 0.3, "#3f7a34"); circle(g, cx + cs * 0.12, cy - cs * 0.08, cs * 0.24, "#4f9140"); circle(g, cx - cs * 0.1, cy - cs * 0.12, cs * 0.12, "#6db55a"); }
          else { g.fillStyle = "#8a8f94"; rr(g, cx - cs * 0.3, cy - cs * 0.18, cs * 0.6, cs * 0.42, cs * 0.16).fill(); g.fillStyle = "#a8adb2"; rr(g, cx - cs * 0.24, cy - cs * 0.16, cs * 0.34, cs * 0.14, cs * 0.07).fill(); }
        } else if (c === "w") {
          g.fillStyle = "#3f8fc4"; rr(g, X(x, y) + 1, Y(x, y) + 1, cs - 2, cs - 2, cs * 0.3).fill();
          g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.arc(cx + cs * 0.05, cy + Math.sin(time * 2 + x) * 2, cs * 0.18, 0.2, 2.2); g.stroke();
        } else if (c === "f") {
          for (let i = 0; i < 3; i++) { const fx2 = cx + (hash2(x + i, y) - 0.5) * cs * 0.6, fy = cy + (hash2(x, y + i) - 0.5) * cs * 0.6; for (let j = 0; j < 5; j++) circle(g, fx2 + Math.cos(j * 1.26) * cs * 0.07, fy + Math.sin(j * 1.26) * cs * 0.07, cs * 0.06, ["#ff8fb1", "#ffd166", "#c9a0ff"][i]); circle(g, fx2, fy, cs * 0.04, "#fff4c2"); }
        } else if (c === "S") {
          g.fillStyle = "#5b4630"; g.beginPath(); g.ellipse(cx, cy, cs * 0.42, cs * 0.34, 0, 0, TAU); g.fill();
          g.fillStyle = "#1e140c"; g.beginPath(); g.ellipse(cx, cy + cs * 0.04, cs * 0.28, cs * 0.2, 0, 0, TAU); g.fill();
        } else if (c === "E") {
          g.fillStyle = "#6b4a2c"; rr(g, cx - cs * 0.46, cy - cs * 0.46, cs * 0.92, cs * 0.92, cs * 0.12).fill();
          g.fillStyle = "#4a321c"; rr(g, cx - cs * 0.38, cy - cs * 0.38, cs * 0.76, cs * 0.76, cs * 0.1).fill();
          for (const [dx, dy, col] of [[-0.18, -0.16, "#7ccf5a"], [0.18, -0.14, "#5fb848"], [-0.16, 0.18, "#5fb848"], [0.17, 0.17, "#ff8a3d"]]) { circle(g, cx + dx * cs, cy + dy * cs, cs * 0.14, col); circle(g, cx + dx * cs - cs * 0.04, cy + dy * cs - cs * 0.04, cs * 0.05, "rgba(255,255,255,.35)"); }
          g.strokeStyle = "#e8d6b0"; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * cs * 0.2, cy - cs * 0.5); g.lineTo(cx + i * cs * 0.2, cy - cs * 0.38); g.stroke(); }
        }
      }
      if (th.tint) { g.fillStyle = th.tint; g.fillRect(ox, oy, (trans ? ROWS : COLS) * cs, (trans ? COLS : ROWS) * cs); }
    }

    function drawTower(g, t, cx, cy, s, ghost) {
      const T = TOWERS[t.type];
      g.save(); if (ghost) g.globalAlpha = 0.55;
      circle(g, cx, cy + s * 0.06, s * 0.4, "rgba(0,0,0,.25)");
      const grd = g.createRadialGradient(cx - s * 0.12, cy - s * 0.14, 1, cx, cy, s * 0.4);
      grd.addColorStop(0, "#b8b3a8"); grd.addColorStop(1, "#77716a");
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, s * 0.38, 0, TAU); g.fill();
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + t.x, rr2 = s * (0.26 + (i % 2) * 0.06); circle(g, cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2, s * (0.07 + (i % 3) * 0.02), i % 2 ? "#5fa043" : "#79bd57"); }
      const aim = t.aim ?? -Math.PI / 2;
      if (t.type === "pebble") {
        g.save(); g.translate(cx, cy); g.rotate(aim + Math.PI / 2);
        g.fillStyle = "#8a5a32"; rr(g, -s * 0.06, -s * 0.34, s * 0.12, s * 0.36, s * 0.05).fill();
        g.fillStyle = "#6e4526"; rr(g, -s * 0.15, -s * 0.38, s * 0.3, s * 0.1, s * 0.05).fill();
        g.restore();
        circle(g, cx - s * 0.1, cy + s * 0.08, s * 0.08, "#9c958a"); circle(g, cx + s * 0.06, cy + s * 0.12, s * 0.07, "#b3ab9e");
      } else if (t.type === "fern") {
        for (let i = 0; i < 6; i++) { const a = i * (TAU / 6) + Math.sin(time * 1.5 + i) * 0.08; g.fillStyle = i % 2 ? "#7fd8ff" : "#a9e9ff"; g.beginPath(); g.ellipse(cx + Math.cos(a) * s * 0.16, cy + Math.sin(a) * s * 0.16, s * 0.18, s * 0.07, a, 0, TAU); g.fill(); }
        circle(g, cx, cy, s * 0.08, "#e8fbff");
      } else if (t.type === "thorn") {
        g.fillStyle = "#3e7a2c";
        for (let i = 0; i < 10; i++) { const a = i * (TAU / 10) + time * 0.4; g.beginPath(); g.moveTo(cx + Math.cos(a - 0.2) * s * 0.14, cy + Math.sin(a - 0.2) * s * 0.14); g.lineTo(cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32); g.lineTo(cx + Math.cos(a + 0.2) * s * 0.14, cy + Math.sin(a + 0.2) * s * 0.14); g.fill(); circle(g, cx + Math.cos(a) * s * 0.3, cy + Math.sin(a) * s * 0.3, s * 0.03, "#e5484d"); }
        circle(g, cx, cy, s * 0.16, "#5c9e3d");
      } else if (t.type === "beacon") {
        const p = 0.5 + 0.5 * Math.sin(time * 3 + t.x);
        circle(g, cx, cy, s * (0.28 + p * 0.06), alpha("#ffd166", 0.25));
        g.fillStyle = "#ffe08a"; g.beginPath(); g.moveTo(cx, cy - s * 0.3); g.lineTo(cx + s * 0.14, cy - s * 0.02); g.lineTo(cx, cy + s * 0.2); g.lineTo(cx - s * 0.14, cy - s * 0.02); g.closePath(); g.fill();
        g.fillStyle = "#fff6d0"; g.beginPath(); g.moveTo(cx, cy - s * 0.24); g.lineTo(cx + s * 0.05, cy - s * 0.04); g.lineTo(cx - s * 0.05, cy - s * 0.04); g.fill();
      } else if (t.type === "sap") {
        g.save(); g.translate(cx, cy); g.rotate(aim);
        g.fillStyle = "#7a4b20"; rr(g, -s * 0.12, -s * 0.12, s * 0.46, s * 0.24, s * 0.1).fill();
        g.fillStyle = "#e8a33c"; rr(g, s * 0.2, -s * 0.09, s * 0.16, s * 0.18, s * 0.06).fill();
        g.restore();
        circle(g, cx, cy, s * 0.14, "#9a6230"); circle(g, cx - s * 0.04, cy - s * 0.04, s * 0.05, "#ffd88a");
      }
      for (let i = 0; i < t.lvl; i++) circle(g, cx - s * 0.12 + i * s * 0.24, cy + s * 0.34, s * 0.06, "#ffd166");
      g.restore();
    }

    function drawEnemy(g, e, s) {
      const E = ENEMIES[e.type], x = sx(e.x, e.y), y = sy(e.x, e.y), r = E.r * s;
      let ang = Math.atan2(e.dy, e.dx); if (portrait) ang = Math.atan2(e.dx, e.dy);
      const hit = e.hitT > 0, cold = e.slowF < 1;
      const wob = Math.sin(time * 8 + e.wob * 10);
      g.save();
      if (e.fly) { circle(g, x + 4, y + r * 1.2, r * 0.7, "rgba(0,0,0,.18)"); }
      g.translate(x, y - (e.fly ? r * 0.4 : 0)); g.rotate(ang);
      const col = (c) => (hit ? shade(c, 0.55) : cold ? shade(c, 0.35) : c);
      if (e.type === "slug") {
        g.fillStyle = col("#c9cf4a"); g.beginPath(); g.ellipse(0, 0, r * (1.25 + wob * 0.08), r * 0.7, 0, 0, TAU); g.fill();
        g.strokeStyle = col("#8f9a2e"); g.lineWidth = 2; g.beginPath(); g.moveTo(r, -r * 0.2); g.lineTo(r * 1.5, -r * 0.6); g.moveTo(r, r * 0.2); g.lineTo(r * 1.5, r * 0.6); g.stroke();
        circle(g, r * 1.5, -r * 0.6, 2.2, "#222"); circle(g, r * 1.5, r * 0.6, 2.2, "#222");
      } else if (e.type === "aphid") {
        circle(g, 0, 0, r, col("#9be06a")); circle(g, r * 0.7, 0, r * 0.55, col("#7cc24f")); circle(g, r * 0.9, -r * 0.2, 1.5, "#222");
      } else if (e.type === "beetle" || e.type === "stag") {
        const big = e.type === "stag";
        g.strokeStyle = "#1c1c22"; g.lineWidth = big ? 3 : 2; g.beginPath();
        for (const k of [-0.5, 0, 0.5]) { g.moveTo(r * k, -r * 0.6); g.lineTo(r * k + wob * 2, -r * 1.05); g.moveTo(r * k, r * 0.6); g.lineTo(r * k - wob * 2, r * 1.05); }
        g.stroke();
        if (big) { g.strokeStyle = col("#5a2a14"); g.lineWidth = 4; g.beginPath(); g.moveTo(r * 0.9, -r * 0.2); g.quadraticCurveTo(r * 1.6, -r * 0.7, r * 1.7, -r * 0.1); g.moveTo(r * 0.9, r * 0.2); g.quadraticCurveTo(r * 1.6, r * 0.7, r * 1.7, r * 0.1); g.stroke(); }
        circle(g, r * 0.75, 0, r * 0.38, col(big ? "#3a1a0c" : "#1f2a3a"));
        g.fillStyle = col(big ? "#7a3418" : "#3c5a86"); g.beginPath(); g.ellipse(-r * 0.1, 0, r * 0.85, r * 0.68, 0, 0, TAU); g.fill();
        g.strokeStyle = col(big ? "#4a1e0c" : "#25395a"); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-r * 0.95, 0); g.lineTo(r * 0.7, 0); g.stroke();
        circle(g, -r * 0.3, -r * 0.3, r * 0.12, "rgba(255,255,255,.35)");
      } else if (e.type === "moth" || e.type === "queen") {
        const big = e.type === "queen", flap = Math.abs(Math.sin(time * (big ? 9 : 14) + e.wob * 6));
        if (big) circle(g, 0, 0, r * 1.6, alpha("#e0b3ff", 0.18 + flap * 0.1));
        g.fillStyle = col(big ? "#c9a0ff" : "#b08f6a");
        for (const sgn of [-1, 1]) { g.beginPath(); g.ellipse(-r * 0.1, sgn * r * (0.4 + flap * 0.5), r * 0.75, r * (0.3 + flap * 0.35), sgn * 0.4, 0, TAU); g.fill(); }
        g.fillStyle = col(big ? "#7a4fb8" : "#6e5338"); g.beginPath(); g.ellipse(0, 0, r * 0.8, r * 0.28, 0, 0, TAU); g.fill();
        circle(g, r * 0.7, -r * 0.12, 1.6, "#111"); circle(g, r * 0.7, r * 0.12, 1.6, "#111");
      } else if (e.type === "snail") {
        g.fillStyle = col("#b7a98f"); g.beginPath(); g.ellipse(r * 0.3, 0, r * 1.15, r * 0.45, 0, 0, TAU); g.fill();
        circle(g, -r * 0.15, 0, r * 0.75, col("#6f7480"));
        g.strokeStyle = col("#c5cad4"); g.lineWidth = 2; g.beginPath(); for (let a = 0; a < 9; a += 0.4) { const rr2 = r * 0.65 * (1 - a / 10); g.lineTo(-r * 0.15 + Math.cos(a) * rr2, Math.sin(a) * rr2); } g.stroke();
      }
      g.restore();
      if (e.hp < e.max) {
        const bw = Math.max(18, r * 2.2), by = y - r - (e.fly ? r * 0.6 : 0) - 8;
        g.fillStyle = "rgba(0,0,0,.45)"; rr(g, x - bw / 2, by, bw, 5, 2.5).fill();
        g.fillStyle = e.hp / e.max > 0.5 ? ctx.pal.good : e.hp / e.max > 0.25 ? ctx.pal.warn : ctx.pal.bad; rr(g, x - bw / 2, by, bw * Math.max(0, e.hp / e.max), 5, 2.5).fill();
      }
    }
    function enemyIcon(g, type, x, y, s) {
      drawEnemy(g, { type, x: portrait ? (y - OY) / C : (x - OX) / C, y: portrait ? (x - OX) / C : (y - OY) / C, dx: 1, dy: 0, hp: 1, max: 1, hitT: 0, slowF: 1, fly: false, wob: 0.3 }, s);
    }

    function drawGame(g) {
      const th = THEME[MAPS[game.mapIdx].theme];
      g.fillStyle = th.sky; g.fillRect(0, 0, W, H);
      g.save(); shake.apply(g);
      g.beginPath(); rr(g, OX, OY, (portrait ? ROWS : COLS) * C, (portrait ? COLS : ROWS) * C, 10); g.clip();
      drawMapTiles(g, game.map, MAPS[game.mapIdx].theme, OX, OY, C, portrait, true);
      if (MAPS[game.mapIdx].theme === "night" && !ctx.lowFx) for (let i = 0; i < 14; i++) { const fxx = OX + (hash2(i, 1) * (portrait ? ROWS : COLS) + Math.sin(time * 0.5 + i) * 0.6) * C, fyy = OY + (hash2(i, 2) * (portrait ? COLS : ROWS) + Math.cos(time * 0.4 + i * 2) * 0.6) * C; circle(g, fxx, fyy, 2.2, alpha("#fff47a", 0.4 + 0.4 * Math.sin(time * 3 + i))); }
      // range previews
      const showRange = (t, type) => { const st = t ? towerStats(game, t) : { range: TOWERS[type].range[0] }; const x = radial ? radial.x : t.x, y = radial ? radial.y : t.y; const tt = t ? t.type : type; g.fillStyle = alpha(TCOL[tt], 0.14); g.strokeStyle = alpha(TCOL[tt], 0.7); g.lineWidth = 2; g.beginPath(); g.arc(sx(x + 0.5, y + 0.5), sy(x + 0.5, y + 0.5), st.range * C, 0, TAU); g.fill(); g.stroke(); };
      if (radial && radial.kind === "build") { const it = radial.items[radial.idx]; if (TOWERS[it.id]) showRange(null, it.id); }
      else if (selTower && game.towers.includes(selTower)) showRange(selTower);
      for (const t of game.towers) drawTower(g, t, sx(t.x + 0.5, t.y + 0.5), sy(t.x + 0.5, t.y + 0.5), C);
      if (radial && radial.kind === "build") { const it = radial.items[radial.idx]; if (TOWERS[it.id]) drawTower(g, { type: it.id, x: radial.x, y: radial.y, lvl: 0 }, sx(radial.x + 0.5, radial.y + 0.5), sy(radial.x + 0.5, radial.y + 0.5), C, true); }
      const ground = game.enemies.filter((e) => !e.fly), air = game.enemies.filter((e) => e.fly);
      for (const e of ground) drawEnemy(g, e, C);
      for (const e of air) drawEnemy(g, e, C);
      for (const s of game.shots) { const x = sx(s.x, s.y), y = sy(s.x, s.y); if (s.kind === "sap") { circle(g, x, y, 6, "#e8a33c"); circle(g, x - 1.5, y - 1.5, 2.2, "#ffe1a0"); } else { circle(g, x, y, 4, "#8f877a"); circle(g, x - 1, y - 1, 1.5, "#d6d0c4"); } }
      for (const r of rings) { const k = r.t / 0.45; g.strokeStyle = alpha(r.c, 0.7 * (1 - k)); g.lineWidth = 3; g.beginPath(); g.arc(sx(r.x, r.y), sy(r.x, r.y), r.r * C * (0.4 + 0.6 * k), 0, TAU); g.stroke(); }
      fx.draw(g);
      for (const t of texts) text(g, t.s, t.x, t.y, { size: 15, color: alpha(t.color, 1 - t.t), shadow: `rgba(0,0,0,${0.5 * (1 - t.t)})` });
      // cursor
      if (cur.show && !radial) { const x = sx(cur.x, cur.y), y = sy(cur.x, cur.y); g.strokeStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(time * 6)})`; g.lineWidth = 3; rr(g, x + 2, y + 2, C - 4, C - 4, 8).stroke(); }
      else if (hover && !radial && !cur.show && !ctx.tv) { const x = sx(hover.x, hover.y), y = sy(hover.x, hover.y); if (canBuild(game, hover.x, hover.y) || towerAt(game, hover.x, hover.y)) { g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2; rr(g, x + 3, y + 3, C - 6, C - 6, 8).stroke(); } }
      g.restore();
      if (flash > 0) { g.fillStyle = `rgba(229,72,77,${flash * 0.5})`; g.fillRect(0, 0, W, H); }
      drawPanel(g);
      if (banner) {
        const a = Math.min(1, banner.t * 2), bx = OX + (portrait ? ROWS : COLS) * C / 2, by = OY + (portrait ? COLS : ROWS) * C * 0.42;
        g.fillStyle = `rgba(10,20,10,${0.55 * a})`; rr(g, bx - 190 * U, by - 34 * U, 380 * U, banner.sub ? 74 * U : 54 * U, 18).fill();
        text(g, banner.s, bx, by - 6 * U, { size: 26 * U, color: alpha("#ffffff", a), weight: 900 });
        if (banner.sub) text(g, banner.sub, bx, by + 22 * U, { size: 15 * U, color: alpha("#ffd166", a) });
      }
      if (radial) drawRadial(g);
      if (game.wave === 1 && game.phase === "build" && !game.towers.length && !radial && !banner) {
        const bx = OX + (portrait ? ROWS : COLS) * C / 2, by = OY + (portrait ? COLS : ROWS) * C - 30;
        const s = ctx.tv ? "D-pad to a stone pad · A to build · Y starts the wave" : "Tap a round stone pad to build a tower";
        g.fillStyle = "rgba(0,0,0,.55)"; rr(g, bx - 200 * U, by - 16 * U, 400 * U, 32 * U, 16 * U).fill();
        text(g, s, bx, by, { size: 14 * U, color: "#fff" });
      }
    }

    function drawRadial(g) {
      const items = radialItems();
      if (!items.length) return;
      const { cx, cy } = items[0];
      circle(g, cx, cy, C * (portrait ? 2.15 : 2.0), "rgba(10,16,10,.55)");
      for (const q of items) {
        const it = q.it, ok = it.ok(), on = q.i === radial.idx;
        g.save();
        if (on) { g.shadowColor = "#ffd166"; g.shadowBlur = 14; }
        circle(g, q.x, q.y, q.r, on ? "#fff4d6" : ok ? "#2c3a26" : "#3a3a3a");
        g.restore();
        g.strokeStyle = on ? "#ffd166" : ok ? "rgba(255,255,255,.35)" : "rgba(255,255,255,.12)"; g.lineWidth = on ? 3 : 2; g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.stroke();
        const dark = on ? "#2a2a1a" : "#fff";
        g.save(); if (!ok) g.globalAlpha = 0.45;
        if (TOWERS[it.id]) drawTower(g, { type: it.id, x: 0, y: 0, lvl: 0 }, q.x, q.y - q.r * 0.18, q.r * 1.15);
        else text(g, it.id === "up" ? "▲" : it.id === "sell" ? "$" : it.id === "target" ? "◎" : "✕", q.x, q.y - q.r * 0.18, { size: q.r * 0.7, color: dark, weight: 900 });
        const cost = val(it.cost);
        text(g, cost != null ? (cost < 0 ? `+${-cost}` : `${cost}`) : val(it.label), q.x, q.y + q.r * 0.52, { size: Math.max(11, q.r * 0.38) * U, color: on ? "#7a4a00" : cost != null ? "#ffd166" : dark, weight: 800 });
        g.restore();
      }
      // description of highlighted item
      const it = radial.items[radial.idx];
      let d = "";
      if (TOWERS[it.id]) d = `${TOWERS[it.id].name}: ${TOWERS[it.id].desc}`;
      else if (it.id === "up" && selTower) d = upgradeCost(selTower) == null ? "Fully upgraded" : `Upgrade to level ${selTower.lvl + 2}`;
      else if (it.id === "target" && selTower) d = TOWERS[selTower.type].pulse || !TOWERS[selTower.type].dmg ? "Hits everything in reach" : `Targets the ${selTower.target === "first" ? "leader on the path" : selTower.target === "strong" ? "toughest pest" : "closest pest"}`;
      else if (it.id === "sell" && selTower) d = `Sell for ${sellValue(selTower)} gold`;
      if (d) {
        const by = cy + C * (portrait ? 2.15 : 2.0) + 18, bw = Math.min(W - 20, d.length * 7.4 * U + 24), bx = clamp(cx, bw / 2 + 10, (portrait ? W : OX + COLS * C) - bw / 2 - 10);
        const yy = by > (portrait ? OY + COLS * C : H) - 20 ? cy - C * (portrait ? 2.15 : 2.0) - 18 : by;
        g.fillStyle = "rgba(10,16,10,.8)"; rr(g, bx - bw / 2, yy - 14 * U, bw, 28 * U, 14 * U).fill();
        text(g, d, bx, yy, { size: 13 * U, color: "#fff", weight: 600 });
      }
    }

    function drawPanel(g) {
      buttons = [];
      g.fillStyle = "rgba(20,28,18,.92)"; rr(g, PX, PY, PW, PH, 14).fill();
      const btn = (x, y, w, h, label, color, fn, on) => {
        g.fillStyle = color; rr(g, x, y, w, h, 12).fill();
        if (on) { g.strokeStyle = "#ffd166"; g.lineWidth = 3; rr(g, x, y, w, h, 12).stroke(); }
        text(g, label, x + w / 2, y + h / 2 + 1, { size: 16 * U, color: "#fff", weight: 800 });
        buttons.push({ x, y, w, h, fn });
      };
      const waveBtn = () => (game.phase === "build" ? [`▶ Start wave ${game.wave}`, "#3f9a4a"] : game.phase === "wave" ? [speed === 2 ? "⏩ Speed ×2" : "▶ Speed ×1", speed === 2 ? "#c47a20" : "#4b5a8a"] : ["…", "#555"]);
      const prev = game.phase === "build" || game.phase === "wave" ? wavePreview(game.mapIdx, game.phase === "build" ? game.wave : Math.min(WAVES, game.wave + 1)) : [];
      const prevLabel = game.phase === "build" ? `Wave ${game.wave} brings` : game.wave < WAVES ? `Next: wave ${game.wave + 1}` : "Final wave!";
      const drawPreview = (x, y, w) => {
        text(g, prevLabel, x, y, { size: 13 * U, color: "#cfe3c2", align: "left", weight: 700 });
        if (game.phase === "wave" && game.wave >= WAVES) return;
        const per = Math.max(1, Math.floor(w / 78));
        prev.forEach((p, i) => {
          const ix = x + (i % per) * 78, iy = y + 30 + Math.floor(i / per) * 40;
          g.fillStyle = p.boss ? "rgba(229,72,77,.35)" : "rgba(255,255,255,.07)"; rr(g, ix, iy - 16, 72, 32, 10).fill();
          enemyIcon(g, p.type, ix + 18, iy, p.boss ? 30 : 38);
          text(g, `×${p.count}`, ix + 50, iy, { size: 14 * U, color: "#fff", weight: 800 });
          if (p.fly) text(g, "✈", ix + 66, iy - 10, { size: 10, color: "#bde0ff" });
        });
      };
      const stat = (x, y, icon, v, col) => { text(g, icon, x, y, { size: 18 * U, align: "left", color: col }); text(g, String(v), x + 26 * U, y, { size: 20 * U, align: "left", color: "#fff", weight: 900 }); };
      const towerInfo = (x, y, w) => {
        const t = selTower && game.towers.includes(selTower) ? selTower : null;
        if (!t) { text(g, ctx.tv ? "A: build / tower menu" : "Tap a pad to build,", x, y, { size: 12.5 * U, align: "left", color: "#9fb894" }); text(g, ctx.tv ? "Y: start wave / speed" : "tap a tower to upgrade", x, y + 18 * U, { size: 12.5 * U, align: "left", color: "#9fb894" }); return; }
        const st = towerStats(game, t), T = TOWERS[t.type];
        text(g, `${T.name}  ${"★".repeat(t.lvl + 1)}`, x, y, { size: 14 * U, align: "left", color: TCOL[t.type], weight: 800 });
        const line = T.buff ? `Boost +${Math.round(T.buff[t.lvl] * 100)}% · reach ${st.range.toFixed(1)}` : `Dmg ${st.dmg.toFixed(0)}${st.buff ? ` (+${Math.round(st.buff * 100)}%)` : ""} · ${st.rate}s · reach ${st.range.toFixed(1)}`;
        text(g, line, x, y + 19 * U, { size: 12 * U, align: "left", color: "#e8f0e0" });
        text(g, `${T.pulse || !T.dmg ? "Area" : "Aim: " + t.target}${T.air === false ? " · no flyers" : ""}`, x, y + 37 * U, { size: 12 * U, align: "left", color: "#b9ccb0" });
        text(g, `Sells for ${sellValue(t)}${upgradeCost(t) != null ? ` · upgrade ${upgradeCost(t)}` : " · max level"}`, x, y + 55 * U, { size: 12 * U, align: "left", color: "#b9ccb0" });
      };
      const [wl, wc] = waveBtn();
      if (!portrait) {
        let y = PY + 22;
        text(g, MAPS[game.mapIdx].name, PX + PW / 2, y, { size: 16 * U, color: "#fff", weight: 900 }); y += 24;
        text(g, `Wave ${Math.min(game.wave, WAVES)} / ${WAVES}`, PX + PW / 2, y, { size: 13 * U, color: "#cfe3c2" }); y += 30;
        stat(PX + 14, y, "♥", game.lives, "#ff6b7a"); stat(PX + PW / 2 + 4, y, "●", game.gold, "#ffd166"); y += 30;
        btn(PX + 10, y, PW - 20, 50, wl, wc, goWave, false); y += 66;
        drawPreview(PX + 12, y, PW - 24); y += 30 + Math.ceil(prev.length / Math.max(1, Math.floor((PW - 24) / 78))) * 40 + 10;
        g.strokeStyle = "rgba(255,255,255,.1)"; g.beginPath(); g.moveTo(PX + 12, y); g.lineTo(PX + PW - 12, y); g.stroke(); y += 20;
        towerInfo(PX + 12, y, PW - 24);
        text(g, `Score ${score(game).toLocaleString()}`, PX + PW / 2, PY + PH - 16, { size: 13 * U, color: "#9fb894" });
      } else {
        const colW = PW / 2;
        let y = PY + 22;
        text(g, MAPS[game.mapIdx].name, PX + 14, y, { size: 16 * U, color: "#fff", weight: 900, align: "left" });
        text(g, `Wave ${Math.min(game.wave, WAVES)}/${WAVES}`, PX + PW - 14, y, { size: 14 * U, color: "#cfe3c2", align: "right" }); y += 32;
        stat(PX + 14, y, "♥", game.lives, "#ff6b7a"); stat(PX + 110, y, "●", game.gold, "#ffd166");
        btn(PX + colW + 6, y - 20, colW - 18, 48, wl, wc, goWave, false); y += 42;
        drawPreview(PX + 14, y, PW - 28); y += 30 + Math.ceil(prev.length / Math.max(1, Math.floor((PW - 28) / 78))) * 40;
        if (y + 50 < PY + PH) towerInfo(PX + 14, y + 4, PW - 28);
      }
    }

    function drawMaps(g) {
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, "#22381c"); grd.addColorStop(1, "#13200f");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      text(g, "Mosswall", W / 2, portrait ? 32 : 30, { size: 30 * U, color: "#fff", weight: 900, shadow: "rgba(0,0,0,.5)" });
      text(g, "Choose a garden to defend", W / 2, portrait ? 60 : 56, { size: 14 * U, color: "#b9d6a8" });
      mapCards().forEach((q, i) => {
        const m = MAPS[i], on = i === mapSel, done = prog.cleared[i] != null;
        g.fillStyle = "rgba(255,255,255,.07)"; rr(g, q.x, q.y, q.w, q.h, 14).fill();
        const cs = Math.min((q.w - 16) / COLS, (q.h - 46) / ROWS), mw = cs * COLS, ox = q.x + (q.w - mw) / 2, oy = q.y + 8;
        g.save(); rr(g, ox, oy, mw, cs * ROWS, 8).clip();
        drawMapTiles(g, { ...m, grid: m.rows.map((r) => r.split("")), path: pathOf(i) }, m.theme, ox, oy, cs, false, false);
        g.restore();
        if (on) { g.strokeStyle = "#ffd166"; g.lineWidth = 4; rr(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, 16).stroke(); }
        text(g, `${done ? "★ " : ""}${m.name}`, q.x + q.w / 2, q.y + q.h - 20, { size: 15 * U, color: done ? "#ffd166" : "#fff", weight: 800 });
      });
      text(g, ctx.tv ? "D-pad choose · A defend" : "Tap a garden · arrows + Space work too", W / 2, H - 16, { size: 13 * U, color: "#9fb894" });
    }
    function pathOf(i) { if (!pathOf.c) pathOf.c = {}; if (!pathOf.c[i]) pathOf.c[i] = createGame(i, 1).map.path; return pathOf.c[i]; }
  },
};
