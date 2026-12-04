// Deepdelve — a turn-based roguelike. Ten generated floors, fog of war, permadeath, a guardian at the bottom.
import * as D from "../logic/delve.js";
import { themeFor, drawFloor, drawWall, drawStairs, drawItem, drawMonster, drawHero } from "../logic/delve-art.js";
import { text, rr, particles, shaker, clamp, focusRing } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const { MW, MH, idx, ITEMS, MONSTERS } = D;
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SHOT = { archer: "#efe6cc", imp: "#ff7a3d", warden: "#c48cff" };
const DESC = {
  heal: () => "Restores half your HP + 5 and cures poison.",
  fury: () => "+4 attack for 15 turns.",
  stone: () => "+4 defence for 15 turns.",
  blink: () => "Teleports you to a random spot on this floor.",
  map: () => "Reveals the layout of the whole floor.",
  thunder: (s) => `Strikes every foe in sight for ${8 + 2 * s.depth} damage.`,
};

export default {
  size: (aspect) => (aspect < 1 ? [480, clamp(Math.round(480 / aspect), 760, 1000)] : [clamp(Math.round(720 * aspect), 1100, 1400), 720]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): positions and the map drive the field of view and paths.
  validate(s) {
    if (!s.tiles) return true; // the start screen (no dungeon yet)
    const cells = D.MW * D.MH, inMap = (o) => V.obj(o) && V.int(o.x, 0, D.MW - 1) && V.int(o.y, 0, D.MH - 1);
    const p = s.player;
    return typeof s.tiles === "string" && s.tiles.length === cells && /^[0-2]+$/.test(s.tiles) && typeof s.seen === "string" && s.seen.length === cells && /^[01]+$/.test(s.seen)
      && V.int(s.depth, 1, D.LAST) && V.int(s.turn, 0, 1e7) && V.int(s.rngState, 0, 0xffffffff)
      && inMap(p) && ["hp", "maxHp", "atk", "def", "lvl", "xp", "gold", "kills", "fury", "stone", "poison"].every((k) => V.num(p[k] ?? 0, -1e6, 1e6)) && V.arr(p.bag, 0, D.BAG)
      && V.arr(s.monsters, 0, 300) && s.monsters.every((m) => inMap(m) && V.num(m.hp, -1e6, 1e6)) && V.arr(s.items, 0, 300) && s.items.every(inMap) && V.arr(s.log, 0, 200);
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, big = ctx.bigUI, portrait = W < H;
    let s;
    if (saved && saved.tiles) s = D.deserialize(saved);
    else { s = D.newGame(ctx.seed); s.log.unshift({ text: "Find the stairs down on each floor. Defeat the Deepwarden on floor 10.", kind: "info" }); }

    /* ------------------------------------------------------------ layout */
    const L = {};
    if (portrait) {
      L.T = big ? 46 : 40;
      L.panelH = 262;
      L.map = { x: 0, y: 0, w: W, h: H - L.panelH };
      L.px = 14; L.pw = W - 28; L.py = H - L.panelH + 10;
      L.btnH = 68; L.btnY = H - L.btnH - 12;
    } else {
      const P = big ? 400 : 360;
      L.T = big ? 52 : 44;
      L.map = { x: 0, y: 0, w: W - P, h: H };
      L.px = W - P + 16; L.pw = P - 32; L.py = 14;
      L.btnH = big ? 74 : 66; L.btnY = H - L.btnH - 14;
      L.mini = Math.floor(L.pw / MW);
    }
    const bw = (L.pw - 20) / 3;
    const BTNS = ["a", "b", "c"].map((k, i) => ({ k, x: L.px + i * (bw + 10), y: L.btnY, w: bw, h: L.btnH }));
    const T = L.T;

    /* ------------------------------------------------------- animation */
    const disp = new WeakMap(); // entity → drawn position (tiles), eased toward the real one
    const dpos = (o) => { let d = disp.get(o); if (!d) { d = { x: o.x, y: o.y, lx: 0, ly: 0, flash: 0 }; disp.set(o, d); } return d; };
    const fx = particles(ctx.lowFx ? 60 : 260), shake = shaker();
    const floats = [], shots = [];
    let face = 1, flashScreen = 0, fade = 0.8, walk = null, ending = false, hover = null, inv = null;
    let camX = 0, camY = 0;

    const hud = () => ctx.hud({ Floor: s.depth + "/10", Gold: s.player.gold, Score: D.scoreOf(s) });
    const visibleFoes = () => s.monsters.filter((m) => s.vis[idx(m.x, m.y)]).length;
    const float = (x, y, str, color, size = 18) => floats.push({ x, y, str, color, size, t: 0 });
    const lunge = (o, tx, ty) => { const d = dpos(o); d.lx = (tx - o.x) * 0.35; d.ly = (ty - o.y) * 0.35; };

    function doAct(a) {
      const p = s.player, hp0 = p.hp, depth0 = s.depth;
      if (a.type === "move" && a.dx) face = a.dx;
      const ev = D.act(s, a);
      for (const e of ev) handle(e);
      if (s.depth !== depth0) { const d = dpos(p); d.x = p.x; d.y = p.y; fade = 0.8; walk = null; }
      if (s.depth >= 5) ctx.badge("deep5");
      if (s.player.gold >= 500) ctx.badge("hoard");
      hud(); ctx.save(); ctx.dirty();
      if ((s.dead || s.won) && !ending) {
        ending = true; walk = null; inv = null;
        if (s.won) ctx.badge("warden");
        const detail = `Floor ${s.depth} · level ${p.lvl} · ${p.gold} gold · ${p.kills} kills` + (s.dead ? ` · slain by ${s.cause === "poison" ? "poison" : "a " + s.cause}` : "");
        ctx.later(() => ctx.end({ won: s.won, score: D.scoreOf(s), title: s.won ? "The deep is conquered!" : `Fallen on floor ${s.depth}`, detail }), 1400);
      }
      return { ev, hurt: p.hp < hp0 };
    }
    function handle(e) {
      const p = s.player;
      switch (e.e) {
        case "move": ctx.sfx("move", { pitch: 0.8 + Math.random() * 0.2 }); break;
        case "hit": case "miss":
          if (e.by === "player") {
            lunge(p, e.x, e.y);
            const m = D.monsterAt(s, e.x, e.y); if (m && e.e === "hit") dpos(m).flash = 0.18;
            float(e.x, e.y, e.e === "hit" ? (e.crit ? e.dmg + "!" : String(e.dmg)) : "miss", e.e === "hit" ? (e.crit ? "#ffd34a" : "#ffffff") : "#9aa3ad", e.crit ? 24 : 19);
            ctx.sfx(e.e === "hit" ? "hit" : "whoosh", { pitch: e.crit ? 1.4 : 1 });
          } else {
            if (e.from && !e.ranged) { const m = D.monsterAt(s, e.from[0], e.from[1]); if (m) lunge(m, p.x, p.y); }
            float(p.x, p.y, e.e === "hit" ? "-" + e.dmg : "miss", e.e === "hit" ? (e.by === "poison" ? "#9be36b" : "#ff6b6b") : "#9aa3ad");
            if (e.e === "hit") { dpos(p).flash = 0.18; shake.add(e.by === "poison" ? 2 : 6); ctx.sfx("thud", { pitch: 0.8 }); ctx.haptic("hit"); }
          }
          break;
        case "shoot": shots.push({ x0: e.x, y0: e.y, x1: e.tx, y1: e.ty, t: 0, color: SHOT[e.type] || "#fff" }); ctx.sfx(e.type === "archer" ? "shoot" : "laser"); break;
        case "die": fx.burst((e.x + 0.5) * T, (e.y + 0.5) * T, { n: ctx.lowFx ? 8 : 22, color: [MONSTERS[e.type].color, "#ffffff"], speed: 160, life: 0.6, size: 5 }); ctx.sfx("break"); break;
        case "gold": float(p.x, p.y, "+" + e.n, "#ffd34a"); ctx.sfx("coin"); break;
        case "pickup": case "equip": ctx.sfx("select"); break;
        case "levelup": float(p.x, p.y - 0.5, "LEVEL " + e.lvl + "!", "#7fe3ff", 24); fx.burst((p.x + 0.5) * T, (p.y + 0.5) * T, { n: ctx.lowFx ? 10 : 34, color: ["#7fe3ff", "#ffffff", "#ffd34a"], speed: 200, life: 0.9 }); ctx.sfx("power"); break;
        case "descend": ctx.sfx("whoosh"); ctx.toast(`Floor ${e.depth}${e.depth === 10 ? " — the Deepwarden's lair" : ""}`); break;
        case "heal": float(p.x, p.y, "+" + e.n, "#7dff9a"); ctx.sfx("power"); break;
        case "buff": ctx.sfx("power", { pitch: 1.3 }); break;
        case "map": ctx.sfx("flip"); break;
        case "thunder": flashScreen = 1; shake.add(10); ctx.sfx("explode"); break;
        case "blink": { const d = dpos(p); d.x = p.x; d.y = p.y; fx.burst((e.fx + 0.5) * T, (e.fy + 0.5) * T, { n: 20, color: "#9be7ff", speed: 120 }); ctx.sfx("whoosh", { pitch: 1.5 }); break; }
        case "steal": float(e.x, e.y, "-" + e.n + " gold", "#ffd34a"); ctx.sfx("error"); break;
        case "summon": ctx.sfx("laser", { pitch: 0.6 }); shake.add(4); break;
        case "dead": shake.add(12); break;
      }
    }

    function quickPotion() {
      const i = D.firstPotion(s);
      if (i < 0) { ctx.toast("No potions in your bag"); ctx.sfx("error"); return; }
      doAct({ type: "use", i });
    }
    function startWalk(tx, ty) {
      const path = D.pathTo(s, tx, ty);
      if (!path || !path.length) { ctx.sfx("error"); return; }
      walk = { path, timer: 0, foes: visibleFoes() };
    }
    function walkStep() {
      const p = s.player, nx = walk.path.shift();
      if (visibleFoes() > walk.foes) { walk = null; ctx.toast("Something is near…"); return; }
      const dx = nx[0] - p.x, dy = nx[1] - p.y;
      if (Math.abs(dx) + Math.abs(dy) !== 1) { walk = null; return; }
      const r = doAct({ type: "move", dx, dy });
      if (!walk) return;
      if (r.hurt || r.ev.some((e) => e.e === "pickup" || e.e === "hit") || !walk.path.length) walk = null;
      else walk.foes = Math.min(walk.foes, visibleFoes());
    }

    /* ------------------------------------------------------- inventory */
    const IV = () => {
      const w = Math.min(W - 32, 480), n = Math.max(1, s.player.bag.length), rowH = Math.min(portrait ? 54 : 48, Math.floor((H - 270) / n));
      const h = 112 + n * rowH + 64 + 70;
      return { x: (W - w) / 2, y: Math.max(12, (H - h) / 2), w, h, rowH };
    };
    const ivButtons = (b) => { const y = b.y + b.h - 70, w3 = (b.w - 40) / 3; return [["use", "Use"], ["drop", "Drop"], ["close", "Close"]].map(([k, l], i) => ({ k, l, x: b.x + 10 + i * (w3 + 10), y, w: w3, h: 58 })); };
    function invAction(k) {
      const bag = s.player.bag;
      if (k === "close") { inv = null; ctx.sfx("click"); return; }
      if (!bag.length) return;
      const i = inv.sel;
      inv = null;
      doAct({ type: k === "use" ? "use" : "drop", i });
    }

    hud();

    /* ------------------------------------------------------------ input */
    function press(b) {
      if (ending) return;
      if (inv) {
        const n = s.player.bag.length;
        if (b === "up" && n) { inv.sel = (inv.sel + n - 1) % n; ctx.sfx("move"); }
        else if (b === "down" && n) { inv.sel = (inv.sel + 1) % n; ctx.sfx("move"); }
        else if (b === "a") invAction("use");
        else if (b === "c") invAction("drop");
        else if (b === "b") invAction("close");
        return;
      }
      walk = null;
      if (DIR[b]) doAct({ type: "move", dx: DIR[b][0], dy: DIR[b][1] });
      else if (b === "a") doAct(D.contextAction(s));
      else if (b === "b") { inv = { sel: 0 }; ctx.sfx("click"); }
      else if (b === "c") quickPotion();
    }
    const tileAt = (x, y) => [Math.floor((x - L.map.x + camX) / T), Math.floor((y - L.map.y + camY) / T)];
    const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

    return {
      get animating() { return true; },
      get state() { return s; }, // read-only handle for test drivers
      update(dt) {
        fx.update(dt); shake.update(dt);
        flashScreen = Math.max(0, flashScreen - dt * 3); fade = Math.max(0, fade - dt * 1.8);
        const k = Math.min(1, dt * 16);
        for (const o of [s.player, ...s.monsters]) { const d = dpos(o); d.x += (o.x - d.x) * k; d.y += (o.y - d.y) * k; d.lx *= 1 - k; d.ly *= 1 - k; d.flash = Math.max(0, d.flash - dt); }
        for (let i = floats.length - 1; i >= 0; i--) if ((floats[i].t += dt) > 1) floats.splice(i, 1);
        for (let i = shots.length - 1; i >= 0; i--) if ((shots[i].t += dt) > 0.25) shots.splice(i, 1);
        if (walk && !ending && !inv) { walk.timer -= dt; if (walk.timer <= 0) { walk.timer = 0.11; walkStep(); } }
      },
      button(b, p, repeat) { if (repeat && (b === "b" || b === "c")) return; press(b); },
      pointer(type, x, y) {
        if (type === "move") { hover = inside(L.map, x, y) && !inv ? tileAt(x, y) : null; return; }
        if (type !== "down" || ending) return;
        if (inv) {
          const b = IV();
          const hit = ivButtons(b).find((r) => inside(r, x, y));
          if (hit) return invAction(hit.k);
          const row = Math.floor((y - (b.y + 96)) / b.rowH);
          if (x >= b.x && x <= b.x + b.w && row >= 0 && row < s.player.bag.length && y >= b.y + 96) {
            if (inv.sel === row) invAction("use"); else { inv.sel = row; ctx.sfx("move"); }
          } else if (!inside(b, x, y)) invAction("close");
          return;
        }
        const btn = BTNS.find((r) => inside(r, x, y));
        if (btn) { walk = null; press(btn.k); return; }
        if (!inside(L.map, x, y)) return;
        if (walk) { walk = null; return; }
        const [tx, ty] = tileAt(x, y), p = s.player, md = Math.abs(tx - p.x) + Math.abs(ty - p.y);
        if (md === 0) doAct(D.contextAction(s));
        else if (md === 1) doAct({ type: "move", dx: tx - p.x, dy: ty - p.y });
        else startWalk(tx, ty);
      },
      serialize: () => D.serialize(s),
      draw(g) {
        const t = performance.now() / 1000, th = themeFor(s.depth), p = s.player, pd = dpos(p);
        g.fillStyle = "#07060a"; g.fillRect(0, 0, W, H);
        /* ---- map */
        const M = L.map;
        camX = clamp((pd.x + 0.5) * T - M.w / 2, Math.min(0, (MW * T - M.w) / 2), Math.max((MW * T - M.w) / 2, MW * T - M.w));
        camY = clamp((pd.y + 0.5) * T - M.h / 2, Math.min(0, (MH * T - M.h) / 2), Math.max((MH * T - M.h) / 2, MH * T - M.h));
        g.save(); g.beginPath(); g.rect(M.x, M.y, M.w, M.h); g.clip();
        shake.apply(g);
        g.translate(M.x - camX, M.y - camY);
        const x0 = Math.max(0, Math.floor(camX / T)), x1 = Math.min(MW - 1, Math.ceil((camX + M.w) / T));
        const y0 = Math.max(0, Math.floor(camY / T)), y1 = Math.min(MH - 1, Math.ceil((camY + M.h) / T));
        const itemAt = new Map(s.items.map((it) => [idx(it.x, it.y), it]));
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
          const i = idx(tx, ty);
          if (!s.seen[i]) continue;
          const px = tx * T, py = ty * T, tile = s.tiles[i];
          if (tile === D.WALL) drawWall(g, px, py, T, th, tx, ty, ty + 1 < MH && D.walkable(s.tiles[i + MW]) && s.seen[i + MW]);
          else { drawFloor(g, px, py, T, th, tx, ty); if (tile === D.STAIRS) drawStairs(g, px, py, T, th, t); }
          const it = itemAt.get(i);
          if (it) drawItem(g, ITEMS[it.k], it.k, px, py, T, t);
          if (!s.vis[i]) { g.fillStyle = "rgba(6,5,12,.62)"; g.fillRect(px, py, T + 0.5, T + 0.5); }
          else { const dd = Math.hypot(tx - p.x, ty - p.y) / D.FOV_R; if (dd > 0.35) { g.fillStyle = `rgba(6,5,12,${Math.min(0.4, (dd - 0.35) * 0.55)})`; g.fillRect(px, py, T + 0.5, T + 0.5); } }
        }
        if (walk && walk.path.length) { g.fillStyle = "rgba(255,255,255,.16)"; for (const [wx, wy] of walk.path) { g.beginPath(); g.arc((wx + 0.5) * T, (wy + 0.5) * T, T * 0.1, 0, 7); g.fill(); } }
        if (hover && s.seen[idx(clamp(hover[0], 0, MW - 1), clamp(hover[1], 0, MH - 1))]) { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.strokeRect(hover[0] * T + 2, hover[1] * T + 2, T - 4, T - 4); }
        for (const m of s.monsters) {
          if (!s.vis[idx(m.x, m.y)]) continue;
          const d = dpos(m), M2 = MONSTERS[m.type];
          drawMonster(g, m.type, M2.color, (d.x + d.lx) * T, (d.y + d.ly) * T, T, t, d.flash > 0);
          if (m.hp < m.maxHp) { const bx = (d.x + 0.12) * T, by = d.y * T + 1; g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(bx, by, T * 0.76, 5); g.fillStyle = ctx.pal.bad; g.fillRect(bx, by, T * 0.76 * Math.max(0, m.hp / m.maxHp), 5); }
          if (!m.awake && !ctx.lowFx) text(g, "z", (d.x + 0.85) * T, (d.y + 0.15) * T - Math.sin(t * 2) * 3, { size: T * 0.3, color: "rgba(255,255,255,.6)" });
        }
        drawHero(g, (pd.x + pd.lx) * T, (pd.y + pd.ly) * T, T, t, face, ctx.pal.players[1], pd.flash > 0, p.fury > 0);
        if (p.stone > 0) { g.strokeStyle = "rgba(170,190,210,.7)"; g.lineWidth = 2; g.beginPath(); g.arc((pd.x + 0.5) * T, (pd.y + 0.5) * T, T * 0.48, 0, 7); g.stroke(); }
        for (const sh of shots) {
          const k = Math.min(1, sh.t / 0.2), hx = sh.x0 + (sh.x1 - sh.x0) * k, hy = sh.y0 + (sh.y1 - sh.y0) * k;
          g.strokeStyle = sh.color; g.lineWidth = 3; g.beginPath();
          g.moveTo((hx - (sh.x1 - sh.x0) * 0.15 + 0.5) * T, (hy - (sh.y1 - sh.y0) * 0.15 + 0.5) * T); g.lineTo((hx + 0.5) * T, (hy + 0.5) * T); g.stroke();
        }
        fx.draw(g);
        for (const f of floats) text(g, f.str, (f.x + 0.5) * T, (f.y + 0.2) * T - f.t * T * 0.9, { size: f.size, color: f.color, shadow: "rgba(0,0,0,.8)", weight: 800 });
        g.restore();
        if (flashScreen > 0) { g.fillStyle = `rgba(220,200,255,${flashScreen * 0.45})`; g.fillRect(M.x, M.y, M.w, M.h); }
        if (fade > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, fade * 1.3)})`; g.fillRect(M.x, M.y, M.w, M.h); }
        if (fade > 0.05 || s.turn < 2) text(g, `Floor ${s.depth} · ${th.name}`, M.x + M.w / 2, M.y + 34, { size: 22, color: th.glow, shadow: "#000" });

        /* ---- panel */
        g.fillStyle = "#121018";
        if (portrait) g.fillRect(0, H - L.panelH, W, L.panelH); else g.fillRect(W - (L.pw + 32), 0, L.pw + 32, H);
        g.fillStyle = th.glow; g.globalAlpha = 0.5; if (portrait) g.fillRect(0, H - L.panelH, W, 2); else g.fillRect(W - (L.pw + 32), 0, 2, H); g.globalAlpha = 1;
        let y = L.py;
        if (!portrait) { text(g, "DEEPDELVE", L.px, y + 12, { size: 20, align: "left", color: th.glow, weight: 900 }); text(g, `Floor ${s.depth} / 10`, L.px + L.pw, y + 12, { size: 17, align: "right", color: "#e8e2f0" }); y += 34; }
        const hpK = p.hp / p.maxHp, hpCol = hpK > 0.5 ? ctx.pal.good : hpK > 0.25 ? ctx.pal.warn : ctx.pal.bad;
        g.fillStyle = "#24202e"; rr(g, L.px, y, L.pw, 26, 8).fill();
        g.fillStyle = hpCol; rr(g, L.px, y, Math.max(8, L.pw * hpK), 26, 8).fill();
        text(g, `HP ${p.hp} / ${p.maxHp}`, L.px + 10, y + 14, { size: 16, align: "left", color: "#fff", shadow: "rgba(0,0,0,.7)" });
        text(g, `Lv ${p.lvl}`, L.px + L.pw - 10, y + 14, { size: 16, align: "right", color: "#fff", shadow: "rgba(0,0,0,.7)" });
        y += 31;
        g.fillStyle = "#24202e"; rr(g, L.px, y, L.pw, 7, 3).fill();
        g.fillStyle = ctx.pal.info; rr(g, L.px, y, Math.max(3, (L.pw * p.xp) / D.xpNext(p.lvl)), 7, 3).fill();
        y += 14;
        const chips = [`ATK ${D.playerAtk(p)}`, `DEF ${D.playerDef(p)}`, p.fury ? `Fury ${p.fury}` : null, p.stone ? `Stone ${p.stone}` : null, p.poison ? `Poison ${p.poison}` : null].filter(Boolean);
        let cx = L.px;
        g.font = "700 15px system-ui, sans-serif";
        for (const c of chips) {
          const w = g.measureText(c).width + 18;
          if (cx + w > L.px + L.pw) break;
          g.fillStyle = /Poison/.test(c) ? "#2f4a22" : /Fury/.test(c) ? "#4a2c18" : /Stone/.test(c) ? "#2d3540" : "#221e2c"; rr(g, cx, y, w, 26, 13).fill();
          text(g, c, cx + w / 2, y + 14, { size: 15, color: /Poison/.test(c) ? "#9be36b" : "#e8e2f0" });
          cx += w + 6;
        }
        y += 34;
        if (!portrait) {
          const ms = L.mini, mx = L.px + (L.pw - ms * MW) / 2;
          g.fillStyle = "#0a090e"; g.fillRect(mx - 3, y - 3, ms * MW + 6, ms * MH + 6);
          for (let i = 0; i < s.tiles.length; i++) {
            if (!s.seen[i] || s.tiles[i] === D.WALL) continue;
            g.fillStyle = s.tiles[i] === D.STAIRS ? "#ffe28a" : s.vis[i] ? "#5d5670" : "#36314a";
            g.fillRect(mx + (i % MW) * ms, y + ((i / MW) | 0) * ms, ms, ms);
          }
          for (const m of s.monsters) if (s.vis[idx(m.x, m.y)]) { g.fillStyle = ctx.pal.bad; g.fillRect(mx + m.x * ms, y + m.y * ms, ms, ms); }
          g.fillStyle = "#fff"; g.fillRect(mx + p.x * ms - 1, y + p.y * ms - 1, ms + 2, ms + 2);
          y += ms * MH + 14;
        }
        /* log */
        const lh = portrait ? 21 : 21, lsize = portrait ? 15 : 15, maxY = L.btnY - 8;
        const lines = [];
        for (let i = s.log.length - 1; i >= 0 && lines.length < 12; i--) {
          const wr = wrap(g, s.log[i].text, L.pw, lsize);
          for (let j = wr.length - 1; j >= 0; j--) lines.unshift({ str: wr[j], kind: s.log[i].kind, age: s.log.length - 1 - i });
        }
        const fit = Math.max(1, Math.floor((maxY - y) / lh));
        const show = lines.slice(-fit);
        show.forEach((ln, i) => {
          const col = { bad: "#ff8a8a", good: "#9cf0b0", gold: "#ffd34a", warn: "#ffc46b", item: "#a9d8ff", info: th.glow }[ln.kind] || "#d6d0e0";
          g.globalAlpha = ln.age === 0 ? 1 : ln.age < 3 ? 0.78 : 0.5;
          text(g, ln.str, L.px, y + i * lh + lh / 2, { size: lsize, align: "left", color: col, weight: 600 });
        });
        g.globalAlpha = 1;
        /* buttons */
        const ctxA = D.contextAction(s).type, labels = { a: ctxA === "descend" ? "Descend" : ctxA === "pickup" ? "Pick up" : "Wait", b: `Bag ${p.bag.length}/${D.BAG}`, c: "Potion" };
        const keys = ctx.tv ? { a: "A", b: "X", c: "Y" } : { a: "Space", b: "X", c: "C" };
        for (const b of BTNS) {
          const hot = b.k === "a" && ctxA === "descend";
          g.fillStyle = hot ? th.glow : "#2a2536"; rr(g, b.x, b.y, b.w, b.h, 14).fill();
          g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, 14).stroke();
          text(g, labels[b.k], b.x + b.w / 2, b.y + b.h / 2 - 6, { size: 18, color: hot ? "#1a1420" : "#f2eefa" });
          text(g, keys[b.k], b.x + b.w / 2, b.y + b.h / 2 + 16, { size: 12, color: hot ? "#1a1420" : "#9a93ab", weight: 600 });
          if (b.k === "c" && D.firstPotion(s) < 0) { g.fillStyle = "rgba(18,16,24,.55)"; rr(g, b.x, b.y, b.w, b.h, 14).fill(); }
        }
        if (inv) drawInv(g, th, t);
      },
    };

    function drawInv(g, th, t) {
      const b = IV(), bag = s.player.bag, p = s.player;
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#17141f"; rr(g, b.x, b.y, b.w, b.h, 18).fill();
      g.strokeStyle = th.glow; g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, 18).stroke();
      text(g, "Bag", b.x + 18, b.y + 26, { size: 22, align: "left", color: th.glow, weight: 900 });
      text(g, `${p.gold} gold`, b.x + b.w - 18, b.y + 26, { size: 17, align: "right", color: "#ffd34a" });
      const eq = (k) => (k ? `${ITEMS[k].name} +${ITEMS[k].bonus}` : "none");
      text(g, "Weapon: " + eq(p.weapon), b.x + 18, b.y + 56, { size: 14, align: "left", color: "#cfc8dc", weight: 600 });
      text(g, "Armour: " + eq(p.armour), b.x + 18, b.y + 78, { size: 14, align: "left", color: "#cfc8dc", weight: 600 });
      const y0 = b.y + 96;
      if (!bag.length) text(g, "Empty — explore to find potions, scrolls and gear.", b.x + b.w / 2, y0 + b.rowH / 2, { size: 15, color: "#9a93ab" });
      bag.forEach((k, i) => {
        const y = y0 + i * b.rowH, I = ITEMS[k], sel = i === inv.sel;
        if (sel) { g.fillStyle = "rgba(255,255,255,.09)"; rr(g, b.x + 8, y + 2, b.w - 16, b.rowH - 4, 10).fill(); focusRing(g, b.x + 8, y + 2, b.w - 16, b.rowH - 4, th.glow, t, 10); }
        drawItem(g, I, k, b.x + 14, y + (b.rowH - 40) / 2, 40, 0);
        const better = (I.kind === "weapon" && (!p.weapon || I.bonus > ITEMS[p.weapon].bonus)) || (I.kind === "armour" && (!p.armour || I.bonus > ITEMS[p.armour].bonus));
        text(g, I.name + (I.bonus ? ` +${I.bonus}` : ""), b.x + 64, y + b.rowH / 2, { size: 17, align: "left", color: "#f2eefa" });
        if (better) text(g, "▲ better", b.x + b.w - 20, y + b.rowH / 2, { size: 14, align: "right", color: ctx.pal.good });
      });
      const k = bag[inv.sel], I = k && ITEMS[k];
      const desc = !I ? "" : DESC[k] ? DESC[k](s) : `${I.kind === "weapon" ? "Weapon" : "Armour"}: +${I.bonus} ${I.kind === "weapon" ? "attack" : "defence"}. Equipping swaps it with your current one.`;
      const dy = y0 + Math.max(1, bag.length) * b.rowH + 8;
      wrap(g, desc, b.w - 36, 14).slice(0, 2).forEach((ln, i) => text(g, ln, b.x + 18, dy + 12 + i * 20, { size: 14, align: "left", color: "#b7b0c6", weight: 600 }));
      for (const r of ivButtons(b)) {
        const l = r.k === "use" && I && (I.kind === "weapon" || I.kind === "armour") ? "Equip" : r.l;
        g.fillStyle = r.k === "use" ? th.glow : "#2a2536"; rr(g, r.x, r.y, r.w, r.h, 12).fill();
        text(g, l, r.x + r.w / 2, r.y + r.h / 2 - 5, { size: 18, color: r.k === "use" ? "#1a1420" : "#f2eefa" });
        text(g, ctx.tv ? { use: "A", drop: "Y", close: "X" }[r.k] : { use: "Space", drop: "C", close: "X" }[r.k], r.x + r.w / 2, r.y + r.h / 2 + 15, { size: 11, color: r.k === "use" ? "#1a1420" : "#9a93ab", weight: 600 });
      }
    }
  },
};

function wrap(g, str, maxW, size) {
  g.font = `600 ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const words = str.split(" "), out = [];
  let cur = "";
  for (const w of words) {
    const tryS = cur ? cur + " " + w : w;
    if (g.measureText(tryS).width > maxW && cur) { out.push(cur); cur = w; } else cur = tryS;
  }
  if (cur) out.push(cur);
  return out;
}
