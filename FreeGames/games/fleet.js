// Fleet Hunt — hidden-fleet guessing game vs the computer or pass-and-play.
import { N, SHIPS, LEN, NAME, cells, canPlace, randomFleet, newBoard, fire, view, shipsLeft, remainingLens, isSunk, shipAt, aiShot, shotCount } from "../logic/fleet.js";
import { text, rr, fillRR, circle, particles, shaker, focusRing, alpha, shade, clamp, TAU } from "../lib/draw.js";

const HULL = { corsair: "#8d9db6", tidecutter: "#93a596", kestrel: "#a49cbc", lantern: "#b4a68a", skiff: "#87aeb8" };
const LETTERS = "ABCDEFGHIJ";

export default {
  size: (aspect) => (aspect >= 1.15 ? [1240, 820] : [720, Math.round(clamp(720 / aspect, 1250, 1600))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const ai = ctx.mode !== "pvp";
    const diff = ctx.diff ?? 1;
    const salvo = String(ctx.opt("salvo")) === "on";
    const rng = ctx.rng;
    const pal = ctx.pal;

    /* ---------------------------------------------------------- layout */
    const L = {};
    if (wide) {
      Object.assign(L, { S: 60, bx: 66, by: 112, s: 34, sx: 800, sy: 150, btnY: 740, btnH: 64, rosterY: 520 });
    } else {
      const oy = Math.max(0, Math.round((H - 1250) / 2)), by = 150 + oy;
      Object.assign(L, { S: 64, bx: 56, by, s: 34, sx: 56, sy: by + 716, btnY: by + 668, btnH: 84, rosterY: by + 694 });
    }
    const btns = () => {
      const n = 3, gap = 18, w = (N * L.S - gap * (n - 1)) / n;
      return ["Rotate", "Shuffle", "Ready"].map((label, i) => ({ label, x: L.bx + i * (w + gap), y: L.btnY, w, h: L.btnH }));
    };

    /* ----------------------------------------------------------- state */
    let st;
    if (saved && saved.boards) st = saved;
    else {
      st = { phase: ai ? "place" : "pass", placer: 0, ships: randomFleet(rng), boards: [null, ai ? newBoard(randomFleet(rng)) : null], turn: 0, left: 1, next: "place", shots: [0, 0], hits: [0, 0], first: true };
    }
    let sel = null, drag = null, lifted = false, busy = false, thinking = false, banner = null, msg = "", msgT = 0;
    const cur = { x: 4, y: 4, bx: 2, visible: !!ctx.tv };
    const fx = [], ripples = [], pending = new Set();
    const parts = particles(ctx.lowFx ? 120 : 500), shake = shaker();
    let revealAll = false;

    const shotsFor = (p) => (salvo ? Math.max(1, shipsLeft(st.boards[p])) : 1);
    const human = (p) => !ai || p === 0;
    const who = (p) => (ai ? (p === 0 ? "You" : "Computer") : "Player " + (p + 1));
    // Which boards are drawn where: big = the board being fired at this turn (or the fleet being placed).
    function views() {
      if (st.phase === "place") return { big: { ships: st.ships, own: true }, small: null };
      const t = st.turn;
      if (ai && t === 1 && st.phase === "fire") return { big: { board: st.boards[0], own: true, idx: 0 }, small: { board: st.boards[1], own: false, idx: 1 } };
      const me = ai ? 0 : t;
      return { big: { board: st.boards[1 - me], own: false, idx: 1 - me }, small: { board: st.boards[me], own: true, idx: me } };
    }

    function hud() {
      if (st.phase === "place") return ctx.hud({ Phase: "Deploy", Player: ai ? null : "P" + (st.placer + 1) });
      if (st.phase === "pass") return ctx.hud({ Phase: "Pass" });
      const o = {};
      o.Turn = st.phase === "over" ? "—" : thinking ? "Thinking…" : who(st.turn);
      if (salvo && st.phase === "fire") o.Shots = st.left;
      o.Fired = ai ? st.shots[0] : st.shots[st.turn];
      o.Afloat = ai ? `${shipsLeft(st.boards[0])}–${shipsLeft(st.boards[1])}` : `${shipsLeft(st.boards[0])}–${shipsLeft(st.boards[1])}`;
      ctx.hud(o);
    }
    const say = (m) => { msg = m; msgT = performance.now() / 1000; if (ctx.announce) ctx.announce(m); };

    /* ------------------------------------------------------ placement */
    function findShip(id) { return st.ships.find((s) => s.id === id); }
    function setShip(ns) { const i = st.ships.findIndex((s) => s.id === ns.id); st.ships[i] = ns; }
    function tryPlace(ns) { if (!canPlace(st.ships, ns)) return false; setShip(ns); return true; }
    function rotate(id) {
      const s = findShip(id); if (!s) return false;
      const len = LEN[id], nd = 1 - s.dir;
      for (let k = 0; k < len; k++) for (const sgn of [1, -1]) {
        const ns = { ...s, dir: nd, x: s.x - (nd ? 0 : k * sgn), y: s.y - (nd ? k * sgn : 0) };
        if (tryPlace(ns)) { ctx.sfx("flip"); ctx.haptic("tap"); return true; }
      }
      ctx.sfx("error"); ctx.toast("No room to turn the " + NAME[id] + " there.");
      return false;
    }
    function shuffle() { st.ships = randomFleet(rng); sel = null; lifted = false; ctx.sfx("deal"); ctx.save(); }
    function ready() {
      sel = null; lifted = false; drag = null;
      const b = newBoard(st.ships);
      ctx.sfx("power"); ctx.haptic("success");
      if (ai) { st.boards[0] = b; startFire(); return; }
      st.boards[st.placer] = b;
      if (st.placer === 0) { st.placer = 1; st.ships = randomFleet(rng); st.phase = "pass"; st.next = "place"; }
      else { st.phase = "pass"; st.next = "fire"; st.turn = 0; st.left = shotsFor(0); }
      hud(); ctx.save();
    }
    function startFire() { st.phase = "fire"; st.turn = 0; st.left = shotsFor(0); cur.x = 4; cur.y = 4; hud(); ctx.save(); }
    function pressButton(i) {
      const b = btns()[i].label;
      if (b === "Rotate") { if (sel) rotate(sel); else { ctx.sfx("error"); ctx.toast("Pick a ship first, then rotate it."); } }
      else if (b === "Shuffle") shuffle();
      else ready();
    }

    /* --------------------------------------------------------- firing */
    function cellXY(gx, gy, cs, idx) { return [gx + (idx % N) * cs + cs / 2, gy + Math.floor(idx / N) * cs + cs / 2]; }
    function gridOf(boardIdx) {
      const v = views();
      if (v.big.idx === boardIdx) return [L.bx, L.by, L.S];
      return [L.sx, L.sy, L.s];
    }
    function doShot(t, idx) {
      const target = st.boards[1 - t];
      if (busy || st.phase !== "fire" || target.shots[idx]) { ctx.sfx("error"); return; }
      busy = true;
      const r = fire(target, idx);
      st.shots[t]++;
      if (r.result !== "miss") st.hits[t]++;
      pending.add(idx + ":" + (1 - t));
      const [gx, gy, cs] = gridOf(1 - t);
      const [x, y] = cellXY(gx, gy, cs, idx);
      fx.push({ x, y, cs, t: 0, dur: 0.38 });
      ctx.sfx("whoosh");
      st.first = false;
      ctx.later(() => impact(t, idx, r, x, y, cs), 380);
    }
    function impact(t, idx, r, x, y, cs) {
      pending.delete(idx + ":" + (1 - t));
      const n = ctx.lowFx ? 0.4 : 1;
      if (r.result === "miss") {
        ctx.sfx("thud", { pitch: 1.6 });
        parts.burst(x, y, { n: Math.round(16 * n), color: ["#dff4ff", "#8fd3ff", "#ffffff"], speed: cs * 3.2, life: 0.55, size: cs * 0.09, gravity: cs * 9, angle: -Math.PI / 2, spread: 1.6 });
        ripples.push({ x, y, cs, t: 0, color: "#cfefff" });
        say(who(t) + (t === 0 && ai ? " miss" : " misses") + ".");
      } else {
        ctx.sfx(r.result === "sunk" ? "explode" : "hit"); ctx.haptic(r.result === "sunk" ? "error" : "tap");
        shake.add(r.result === "sunk" ? 10 : 5);
        parts.burst(x, y, { n: Math.round(26 * n), color: ["#ffd166", "#ff8c42", "#ff4d3d", "#fff3c4"], speed: cs * 3.6, life: 0.7, size: cs * 0.12 });
        parts.burst(x, y, { n: Math.round(8 * n), color: ["#5b5b66", "#3d3d46"], speed: cs * 1.2, life: 1.1, size: cs * 0.2, gravity: -cs * 2 });
        ripples.push({ x, y, cs, t: 0, color: "#ffb347" });
        if (r.result === "sunk") {
          const sunkBy = who(t), name = NAME[r.ship.id];
          const mine = ai ? t === 1 : false;
          say(mine ? `Your ${name} went down!` : `${sunkBy} sank the ${name}!`);
          ctx.toast(mine ? `The computer sank your ${name}` : ai ? `You sank the ${name}!` : `${sunkBy} sank the ${name}!`);
          for (const c of cells(r.ship)) { const [cx, cy] = cellXY(...gridOf(1 - t).slice(0, 2), cs, c); parts.burst(cx, cy, { n: Math.round(10 * n), color: ["#ffd166", "#ff6b3d"], speed: cs * 2, life: 0.6, size: cs * 0.1 }); }
        } else say(who(t) + (t === 0 && ai ? " scored a hit!" : " hits!"));
      }
      busy = false;
      hud();
      if (r.won) return finish(t);
      st.left--;
      ctx.save();
      if (st.left > 0) { hud(); if (!human(t)) think(); return; }
      endTurn();
    }
    function endTurn() {
      busy = true;
      const t = st.turn;
      if (ai) {
        ctx.later(() => {
          busy = false;
          st.turn = 1 - t; st.left = shotsFor(st.turn); hud(); ctx.save();
          if (st.turn === 1) think();
        }, t === 0 ? 650 : 900);
      } else {
        banner = { text: "Turn over", t: performance.now() / 1000 };
        ctx.later(() => {
          busy = false; banner = null;
          st.turn = 1 - t; st.left = shotsFor(st.turn); st.phase = "pass"; st.next = "fire"; hud(); ctx.save();
        }, 1300);
      }
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => {
        thinking = false;
        if (st.phase !== "fire" || st.turn !== 1) return;
        const v = view(st.boards[0]);
        const idx = aiShot(v, remainingLens(st.boards[0]), diff, rng);
        if (idx >= 0) doShot(1, idx);
      }, salvo && st.left < shotsFor(1) ? 420 : 620);
    }
    function finish(t) {
      st.phase = "over"; revealAll = true; hud(); busy = true;
      const shots = st.shots[t], acc = Math.round((st.hits[t] / Math.max(1, shots)) * 100);
      if (ai && t === 0) {
        if (diff >= 2) ctx.badge("admiral");
        if (shots <= 45) ctx.badge("sharp");
        if (shipsLeft(st.boards[0]) === SHIPS.length) ctx.badge("untouched");
      }
      if (!ctx.lowFx) for (let i = 0; i < 6; i++) ctx.later(() => parts.burst(L.bx + rng() * N * L.S, L.by + rng() * N * L.S, { n: 20, color: ["#ffd166", "#7ee8fa", "#ffffff"], speed: 220, life: 0.9, size: 6 }), i * 160);
      ctx.later(() => {
        const detail = `${shots} shots · ${acc}% hits`;
        if (ai) ctx.end({ won: t === 0, score: t === 0 ? shots : undefined, title: t === 0 ? "Enemy fleet sunk!" : "Your fleet is lost", detail: t === 0 ? detail : `The computer needed ${shots} shots. You sank ${SHIPS.length - shipsLeft(st.boards[1])} of 5.` });
        else ctx.end({ title: `Player ${t + 1} wins!`, detail });
      }, 1900);
    }

    /* ---------------------------------------------------------- input */
    const hitGrid = (x, y, gx, gy, cs) => { const c = Math.floor((x - gx) / cs), r = Math.floor((y - gy) / cs); return c < 0 || c >= N || r < 0 || r >= N ? -1 : r * N + c; };
    const inR = (x, y, b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    function passOn() {
      if (st.phase !== "pass") return;
      ctx.sfx("select");
      st.phase = st.next === "place" ? "place" : "fire";
      cur.x = 4; cur.y = 4; cur.bx = 2;
      hud(); ctx.save();
    }
    function aimCell() { return cur.y * N + cur.x; }
    function placeA() {
      if (cur.y >= N) { pressButton(cur.bx); return; }
      const idx = aimCell();
      if (lifted && sel) {
        const s = findShip(sel);
        if (tryPlace({ ...s, x: cur.x, y: cur.y })) { lifted = false; ctx.sfx("place"); ctx.haptic("tap"); ctx.save(); }
        else ctx.sfx("error");
        return;
      }
      const s = shipAt({ ships: st.ships }, idx);
      if (s) { sel = s.id; lifted = true; cur.x = s.x; cur.y = s.y; ctx.sfx("select"); }
      else { sel = null; ctx.sfx("click"); }
    }

    if (st.phase === "fire" && ai && st.turn === 1) think();
    hud();

    return {
      animating: true,
      update(dt) {
        parts.update(dt); shake.update(dt);
        for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1); }
        for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 0.9) ripples.splice(i, 1); }
      },
      button(b, p, repeat) {
        if (st.phase === "over") return;
        if (st.phase === "pass") { if ((b === "a") && !repeat) passOn(); return; }
        const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (dir) {
          if (!cur.visible) { cur.visible = true; ctx.sfx("move"); return; }
          if (st.phase === "place" && cur.y >= N) {
            if (b === "up") cur.y = N - 1; else if (dir[0]) cur.bx = clamp(cur.bx + dir[0], 0, 2);
          } else {
            const maxY = st.phase === "place" && !lifted ? N : N - 1;
            cur.x = clamp(cur.x + dir[0], 0, N - 1); cur.y = clamp(cur.y + dir[1], 0, maxY);
            if (st.phase === "place" && lifted && sel) { const s = findShip(sel), len = LEN[sel]; if (s.dir === 0) cur.x = Math.min(cur.x, N - len); else cur.y = Math.min(cur.y, N - len); }
          }
          ctx.sfx("move");
          return;
        }
        if (repeat) return;
        cur.visible = true;
        if (st.phase === "place") {
          if (b === "a") placeA();
          else if (b === "b") { if (sel) rotate(sel); else { const s = cur.y < N && shipAt({ ships: st.ships }, aimCell()); if (s) { sel = s.id; rotate(s.id); } else ctx.sfx("error"); } }
          else if (b === "c") shuffle();
          return;
        }
        if (st.phase === "fire" && b === "a" && human(st.turn) && !busy && !thinking) {
          const target = st.boards[ai ? 1 : 1 - st.turn];
          if (target.shots[aimCell()]) { ctx.sfx("error"); return; }
          doShot(st.turn, aimCell());
        }
      },
      key(e) {
        if (st.phase === "place" && (e.key === "r" || e.key === "R")) { if (sel) rotate(sel); return true; }
        if (st.phase === "place" && e.key === "Enter" && e.shiftKey) { ready(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (st.phase === "over") return;
        if (st.phase === "pass") { if (type === "up") passOn(); return; }
        if (st.phase === "place") {
          const idx = hitGrid(x, y, L.bx, L.by, L.S);
          if (type === "down") {
            cur.visible = false;
            const bi = btns().findIndex((b) => inR(x, y, b));
            if (bi >= 0) { pressButton(bi); return; }
            if (idx < 0) { sel = null; lifted = false; return; }
            const s = shipAt({ ships: st.ships }, idx);
            if (s) { const k = cells(s).indexOf(idx); drag = { id: s.id, k, x0: x, y0: y, x, y, moved: false }; return; }
            if (sel) { // move the selected ship's bow here
              const s2 = findShip(sel);
              if (tryPlace({ ...s2, x: idx % N, y: Math.floor(idx / N) })) { ctx.sfx("place"); ctx.save(); } else ctx.sfx("error");
            }
            return;
          }
          if (!drag) return;
          if (type === "move") { drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > L.S * 0.3) drag.moved = true; return; }
          if (type === "up") {
            const d = drag; drag = null;
            if (d.moved) {
              const g = dragGhost(d);
              if (g && tryPlace(g)) { sel = d.id; ctx.sfx("place"); ctx.haptic("tap"); ctx.save(); } else ctx.sfx("error");
            } else if (sel === d.id) { if (rotate(d.id)) ctx.save(); }
            else { sel = d.id; lifted = false; ctx.sfx("select"); }
          }
          return;
        }
        if (st.phase === "fire" && type === "down") {
          cur.visible = false;
          const idx = hitGrid(x, y, L.bx, L.by, L.S);
          if (idx < 0 || !human(st.turn) || busy || thinking) return;
          cur.x = idx % N; cur.y = Math.floor(idx / N);
          doShot(st.turn, idx);
        }
      },
      serialize: () => (st.phase === "over" ? null : JSON.parse(JSON.stringify(st))),
      draw(g) { drawAll(g); },
    };

    function dragGhost(d) {
      const s = findShip(d.id); if (!s) return null;
      const c = Math.floor((d.x - L.bx) / L.S), r = Math.floor((d.y - L.by) / L.S);
      return { ...s, x: c - (s.dir ? 0 : d.k), y: r - (s.dir ? d.k : 0) };
    }

    /* ------------------------------------------------------------ drawing */
    function drawShip(g, id, x, y, cs, dir, { a = 1, sunk = false, bad = false, glow = false } = {}) {
      const len = LEN[id], Lx = len * cs, h = cs * 0.6, t = performance.now() / 1000;
      g.save();
      g.globalAlpha = a;
      g.translate(x, y);
      if (dir) { g.translate(cs, 0); g.rotate(Math.PI / 2); }
      const top = (cs - h) / 2, bot = top + h, mid = cs / 2, p0 = cs * 0.1, p1 = Lx - cs * 0.06;
      // hull
      g.beginPath();
      g.moveTo(p0 + h * 0.3, top);
      g.lineTo(p1 - cs * 0.7, top);
      g.quadraticCurveTo(p1 - cs * 0.12, top, p1, mid);
      g.quadraticCurveTo(p1 - cs * 0.12, bot, p1 - cs * 0.7, bot);
      g.lineTo(p0 + h * 0.3, bot);
      g.quadraticCurveTo(p0, bot, p0, mid);
      g.quadraticCurveTo(p0, top, p0 + h * 0.3, top);
      g.closePath();
      const base = bad ? "#c0504a" : sunk ? "#4a4648" : HULL[id];
      const grd = g.createLinearGradient(0, top, 0, bot);
      grd.addColorStop(0, shade(base, 0.35)); grd.addColorStop(0.5, base); grd.addColorStop(1, shade(base, -0.45));
      g.fillStyle = "rgba(0,0,0,.28)"; g.save(); g.translate(cs * 0.05, cs * 0.07); g.fill(); g.restore();
      g.fillStyle = grd; g.fill();
      g.strokeStyle = glow ? "#ffe27a" : shade(base, -0.55); g.lineWidth = glow ? 3 : 1.5; g.stroke();
      // deck stripe
      g.strokeStyle = alpha("#ffffff", sunk ? 0.08 : 0.25); g.lineWidth = Math.max(1, cs * 0.04);
      g.beginPath(); g.moveTo(p0 + h * 0.4, mid - h * 0.22); g.lineTo(p1 - cs * 0.6, mid - h * 0.22); g.stroke();
      // superstructure + turrets
      const bridge = Math.max(0, Math.floor(len / 2) - (len > 3 ? 1 : 0));
      for (let k = 0; k < len; k++) {
        const cx = k * cs + cs / 2;
        if (k === bridge) {
          fillRR(g, cx - cs * 0.26, mid - h * 0.3, cs * 0.5, h * 0.6, cs * 0.08, shade(base, sunk ? -0.2 : 0.5));
          fillRR(g, cx - cs * 0.12, mid - h * 0.18, cs * 0.26, h * 0.36, cs * 0.05, sunk ? "#2c2a2c" : "#2c3e50");
          if (!sunk) { g.fillStyle = id === "lantern" ? `rgba(255,214,90,${0.7 + Math.sin(t * 3) * 0.3})` : "#9fd8ff"; g.fillRect(cx - cs * 0.07, mid - h * 0.1, cs * 0.12, h * 0.2); }
        } else if (k < len - 1 || len === 2) {
          circle(g, cx, mid, cs * 0.15, shade(base, -0.3));
          circle(g, cx, mid, cs * 0.1, shade(base, 0.25));
          g.strokeStyle = shade(base, -0.5); g.lineWidth = Math.max(1.5, cs * 0.06); g.lineCap = "round";
          g.beginPath(); g.moveTo(cx, mid); g.lineTo(cx + cs * 0.3 * (k > bridge ? 1 : -1), mid); g.stroke();
        }
      }
      if (sunk) { g.fillStyle = "rgba(120,20,10,.35)"; g.fill(); }
      g.restore();
    }
    function drawGrid(g, gx, gy, cs, opt) {
      const t = performance.now() / 1000, size = N * cs;
      const enemy = !opt.own;
      // frame
      fillRR(g, gx - 6, gy - 6, size + 12, size + 12, 12, enemy ? "#0b2a3f" : "#0c2c3a");
      const grd = g.createLinearGradient(gx, gy, gx + size, gy + size);
      if (enemy) { grd.addColorStop(0, "#0d4a6b"); grd.addColorStop(1, "#072a44"); }
      else { grd.addColorStop(0, "#106a7e"); grd.addColorStop(1, "#0a3b55"); }
      g.fillStyle = grd; rr(g, gx, gy, size, size, 8).fill();
      // waves
      g.save(); rr(g, gx, gy, size, size, 8).clip();
      g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = Math.max(1, cs * 0.05);
      for (let r = 0; r < N * 2; r++) {
        const yy = gy + r * cs / 2 + cs / 4;
        g.beginPath();
        for (let xx = 0; xx <= size; xx += cs / 3) g.lineTo(gx + xx, yy + Math.sin(xx / cs * 2.1 + t * 1.3 + r) * cs * 0.06);
        g.stroke();
      }
      g.restore();
      // lines
      g.strokeStyle = enemy ? "rgba(140,210,255,.18)" : "rgba(180,240,255,.16)"; g.lineWidth = 1;
      g.beginPath();
      for (let i = 1; i < N; i++) { g.moveTo(gx + i * cs, gy); g.lineTo(gx + i * cs, gy + size); g.moveTo(gx, gy + i * cs); g.lineTo(gx + size, gy + i * cs); }
      g.stroke();
      // labels
      const fs = Math.max(11, Math.min(17, cs * 0.3));
      for (let i = 0; i < N; i++) {
        text(g, LETTERS[i], gx + i * cs + cs / 2, gy - fs * 0.85, { size: fs, color: "rgba(200,230,255,.6)", weight: 600 });
        text(g, String(i + 1), gx - fs * 0.8, gy + i * cs + cs / 2, { size: fs, color: "rgba(200,230,255,.6)", weight: 600 });
      }
      // ships
      const ships = opt.ships || opt.board.ships;
      for (const s of ships) {
        const sunk = opt.board && isSunk(opt.board, s);
        if (!opt.own && !sunk && !revealAll) continue;
        if (drag && drag.moved && s.id === drag.id) { drawShip(g, s.id, gx + s.x * cs, gy + s.y * cs, cs, s.dir, { a: 0.3 }); continue; }
        if (lifted && s.id === sel && st.phase === "place") { drawShip(g, s.id, gx + s.x * cs, gy + s.y * cs, cs, s.dir, { a: 0.3 }); continue; }
        drawShip(g, s.id, gx + s.x * cs, gy + s.y * cs, cs, s.dir, { sunk, a: !opt.own && !sunk ? 0.55 : 1, glow: st.phase === "place" && s.id === sel });
      }
      // markers
      if (opt.board) {
        const v = view(opt.board), boardIdx = opt.idx;
        for (let i = 0; i < N * N; i++) {
          const s = v[i]; if (!s || pending.has(i + ":" + boardIdx)) continue;
          const [x, y] = cellXY(gx, gy, cs, i);
          if (s === 1) {
            g.strokeStyle = "rgba(220,245,255,.75)"; g.lineWidth = Math.max(1.5, cs * 0.05);
            g.beginPath(); g.arc(x, y, cs * 0.2, 0, TAU); g.stroke();
            circle(g, x, y, cs * 0.07, "rgba(230,248,255,.9)");
          } else {
            const fl = 0.85 + Math.sin(t * 9 + i * 1.7) * 0.15;
            if (s === 2 && !opt.own) fillRR(g, x - cs / 2 + 3, y - cs / 2 + 3, cs - 6, cs - 6, cs * 0.15, "rgba(255,90,60,.22)");
            circle(g, x, y, cs * 0.3 * fl, "rgba(255,120,40,.35)");
            circle(g, x, y, cs * 0.19 * fl, s === 3 ? "#d9452f" : pal.bad);
            circle(g, x, y - cs * 0.04, cs * 0.09 * fl, "#ffd36b");
            g.strokeStyle = "rgba(40,10,0,.75)"; g.lineWidth = Math.max(1.5, cs * 0.06); g.lineCap = "round";
            const k = cs * 0.13;
            g.beginPath(); g.moveTo(x - k, y - k); g.lineTo(x + k, y + k); g.moveTo(x + k, y - k); g.lineTo(x - k, y + k); g.stroke();
          }
        }
      }
    }
    function roster(g, x, y, w, rowH, board, title, enemy) {
      text(g, title, x, y - 2, { size: wide ? 15 : 19, color: "rgba(200,230,255,.75)", align: "left", base: "bottom", weight: 700 });
      SHIPS.forEach((d, i) => {
        const sunk = board ? isSunk(board, board.ships.find((s) => s.id === d.id)) : false;
        const yy = y + i * rowH + 4;
        fillRR(g, x, yy, w, rowH - 6, 8, sunk ? "rgba(255,80,60,.12)" : "rgba(255,255,255,.05)");
        const cs = Math.min((rowH - 6) * 0.9, (w * 0.45) / 5);
        drawShip(g, d.id, x + 6, yy + (rowH - 6 - cs) / 2, cs, 0, { sunk, a: enemy && !sunk ? 0.75 : 1 });
        text(g, d.name, x + 12 + cs * 5, yy + (rowH - 6) / 2, { size: Math.min(wide ? 17 : 22, rowH * 0.55), color: sunk ? "rgba(255,170,150,.7)" : "#e8f4ff", align: "left", weight: 600 });
        if (sunk) { g.strokeStyle = "rgba(255,140,120,.8)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, yy + (rowH - 6) / 2); g.lineTo(x + w - 8, yy + (rowH - 6) / 2); g.stroke(); }
      });
    }
    function button(g, b, focus, accent) {
      const grd = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      grd.addColorStop(0, accent ? "#2fbf8f" : "#2a4f6e"); grd.addColorStop(1, accent ? "#1a8a64" : "#1a3550");
      g.fillStyle = "rgba(0,0,0,.3)"; rr(g, b.x + 2, b.y + 4, b.w, b.h, 14).fill();
      g.fillStyle = grd; rr(g, b.x, b.y, b.w, b.h, 14).fill();
      g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2; rr(g, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 13).stroke();
      text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: Math.min(28, b.h * 0.36), color: "#fff", shadow: "rgba(0,0,0,.35)" });
      if (focus) focusRing(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, "#ffe27a", undefined, 16);
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#06182b"); bg.addColorStop(1, "#020a14");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // faint sonar rings
      g.strokeStyle = "rgba(90,180,255,.05)"; g.lineWidth = 2;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(W * 0.8, H * 0.12, ((t * 40 + i * 120) % 700), 0, TAU); g.stroke(); }

      if (st.phase === "pass") return drawPass(g, t);
      g.save(); shake.apply(g);
      const v = views();
      const headY = L.by - (wide ? 72 : 92), HS = wide ? 26 : 36, SS = wide ? 15 : 21;
      if (st.phase === "place") {
        text(g, ai ? "Deploy your fleet" : `Player ${st.placer + 1}: deploy your fleet`, L.bx, headY, { size: HS, color: "#fff", align: "left" });
        text(g, wide ? "Drag ships to move · tap a chosen ship again to turn it" : "Drag to move · tap a chosen ship again to turn", L.bx, headY + HS, { size: SS, color: "rgba(200,230,255,.7)", align: "left", weight: 500 });
        drawGrid(g, L.bx, L.by, L.S, { ships: st.ships, own: true });
        // ghost
        let ghost = null;
        if (drag && drag.moved) ghost = dragGhost(drag);
        else if (lifted && sel && cur.visible) { const s = findShip(sel); ghost = { ...s, x: cur.x, y: cur.y }; }
        if (ghost) {
          const ok = canPlace(st.ships, ghost);
          drawShip(g, ghost.id, L.bx + ghost.x * L.S, L.by + ghost.y * L.S, L.S, ghost.dir, { a: 0.85, bad: !ok });
        }
        if (cur.visible && cur.y < N && !(lifted && sel)) focusRing(g, L.bx + cur.x * L.S + 2, L.by + cur.y * L.S + 2, L.S - 4, L.S - 4, "#ffe27a", t, 8);
        btns().forEach((b, i) => button(g, b, cur.visible && cur.y >= N && cur.bx === i, b.label === "Ready"));
        // side panel
        if (wide) {
          text(g, "Your fleet", L.sx - 30, L.sy - 40, { size: 24, color: "#fff", align: "left" });
          roster(g, L.sx - 30, L.sy, 410, 62, null, "", false);
          const tips = ["Tap a ship to pick it, tap again to turn it.", "Drag it, or tap an empty square to move its bow.", "Shuffle deals a fresh random layout.", "Keys: arrows + Space pick / drop, X turns, C shuffles."];
          tips.forEach((s, i) => text(g, s, L.sx - 30, L.sy + 350 + i * 28, { size: 16, color: "rgba(200,230,255,.7)", align: "left", weight: 500 }));
        } else {
          roster(g, L.bx, L.btnY + L.btnH + 56, N * L.S, 56, null, "Your fleet", false);
        }
        g.restore();
        return;
      }
      // fire / over
      const bigOwn = v.big.own;
      const tName = bigOwn ? (ai ? "Your waters" : "Your waters") : ai ? "Enemy waters" : `Player ${v.big.idx + 1}'s waters`;
      text(g, tName, L.bx, headY, { size: HS, color: bigOwn ? "#9fe7ff" : "#fff", align: "left" });
      const sub = st.phase === "over" ? "Battle over" : thinking || (ai && st.turn === 1) ? "Incoming fire…" : st.first ? "Tap a square to fire" + (salvo ? ` · ${st.left} shots this turn` : "") : salvo ? `${st.left} shot${st.left === 1 ? "" : "s"} left this turn` : `${who(st.turn)} to fire`;
      text(g, sub, L.bx, headY + HS, { size: SS, color: "rgba(200,230,255,.7)", align: "left", weight: 500 });
      if (msg && t - msgT < 2.6) {
        const a = Math.min(1, (2.6 - (t - msgT)) * 2);
        g.globalAlpha = a;
        text(g, msg, L.bx + N * L.S, headY + HS * 0.45, { size: wide ? 20 : 26, color: /sank|down|hit/i.test(msg) ? "#ffb38a" : "#bfe9ff", align: "right" });
        g.globalAlpha = 1;
      }
      drawGrid(g, L.bx, L.by, L.S, v.big);
      if (cur.visible && st.phase === "fire" && human(st.turn) && !bigOwn) {
        const x = L.bx + cur.x * L.S, y = L.by + cur.y * L.S;
        g.strokeStyle = "rgba(255,226,122,.35)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(L.bx, y + L.S / 2); g.lineTo(L.bx + N * L.S, y + L.S / 2); g.moveTo(x + L.S / 2, L.by); g.lineTo(x + L.S / 2, L.by + N * L.S); g.stroke();
        focusRing(g, x + 2, y + 2, L.S - 4, L.S - 4, "#ffe27a", t, 8);
      }
      // small grid
      const sTitle = v.small.own ? (ai ? "Your fleet" : `Player ${v.small.idx + 1}'s fleet`) : "Enemy waters";
      text(g, sTitle, L.sx, L.sy - (wide ? 30 : 32), { size: wide ? 18 : 22, color: "rgba(220,240,255,.85)", align: "left" });
      drawGrid(g, L.sx, L.sy, L.s, v.small);
      // rosters
      const enemyIdx = ai ? 1 : 1 - st.turn, meIdx = 1 - enemyIdx;
      if (wide) {
        roster(g, 740, L.rosterY + 30, 225, 50, st.boards[enemyIdx], ai ? "Enemy ships" : `P${enemyIdx + 1} ships`, true);
        roster(g, 985, L.rosterY + 30, 225, 50, st.boards[meIdx], ai ? "Your ships" : `P${meIdx + 1} ships`, false);
      } else {
        roster(g, 420, L.sy - 8, 270, 34, st.boards[enemyIdx], ai ? "Enemy ships" : `P${enemyIdx + 1} ships`, true);
        roster(g, 420, L.sy + 200, 270, 34, st.boards[meIdx], ai ? "Your ships" : `P${meIdx + 1} ships`, false);
      }
      // shells and ripples
      for (const f of fx) {
        const k = f.t / f.dur, hgt = (1 - k) * f.cs * 4;
        circle(g, f.x, f.y, f.cs * 0.12 * (0.5 + k), "rgba(0,0,0,.35)");
        circle(g, f.x, f.y - hgt, f.cs * 0.13 * (1.5 - k * 0.6), "#e9eef5");
        circle(g, f.x - f.cs * 0.03, f.y - hgt - f.cs * 0.03, f.cs * 0.05, "#ffffff");
      }
      for (const r of ripples) {
        const k = r.t / 0.9;
        g.strokeStyle = alpha(r.color, (1 - k) * 0.8); g.lineWidth = Math.max(1.5, r.cs * 0.06);
        g.beginPath(); g.arc(r.x, r.y, r.cs * (0.2 + k * 0.7), 0, TAU); g.stroke();
      }
      parts.draw(g);
      g.restore();
      if (banner) {
        fillRR(g, W / 2 - 200, L.by + N * L.S / 2 - 50, 400, 100, 20, "rgba(4,16,30,.85)");
        text(g, banner.text, W / 2, L.by + N * L.S / 2 - 8, { size: 34, color: "#fff" });
        text(g, `Pass to Player ${2 - st.turn}`, W / 2, L.by + N * L.S / 2 + 26, { size: 17, color: "rgba(200,230,255,.8)", weight: 500 });
      }
    }
    function drawPass(g, t) {
      const nextP = st.next === "place" ? st.placer : st.turn;
      const cx = W / 2, cy = H / 2;
      // periscope emblem
      g.save(); g.translate(cx, cy - 150);
      circle(g, 0, 0, 90, "rgba(60,150,220,.12)");
      circle(g, 0, 0, 64, "#0d3550");
      g.strokeStyle = "#7ecbff"; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 64, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(126,203,255,.5)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-64, 0); g.lineTo(64, 0); g.moveTo(0, -64); g.lineTo(0, 64); g.stroke();
      g.save(); g.rotate(t * 1.5); g.fillStyle = "rgba(126,203,255,.25)"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 64, 0, 0.7); g.closePath(); g.fill(); g.restore();
      g.restore();
      text(g, `Pass the device to Player ${nextP + 1}`, cx, cy - 20, { size: wide ? 38 : 36, color: "#fff" });
      text(g, `Player ${2 - nextP}: no peeking!`, cx, cy + 26, { size: 20, color: "rgba(200,230,255,.75)", weight: 500 });
      const b = { label: st.next === "place" ? "Deploy my fleet" : "Show my boards", x: cx - 190, y: cy + 80, w: 380, h: 90 };
      button(g, b, true, true);
      if (st.next === "fire" && st.boards[0] && st.boards[1]) {
        text(g, `Afloat: P1 ${shipsLeft(st.boards[0])} · P2 ${shipsLeft(st.boards[1])}`, cx, cy + 210, { size: 18, color: "rgba(200,230,255,.6)", weight: 500 });
      }
    }
  },
};
