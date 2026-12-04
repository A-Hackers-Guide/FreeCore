// Echo Pads — watch the glowing pads, echo the pattern back; it grows every round.
// Solo / Speed: how long a pattern can you repeat? Pass and play: repeat the shared
// pattern, add one pad of your own, pass the device. A miss knocks you out.
import { genSeq, check, timing, newMatch, addPad, eliminate, winner, aliveCount, STEP_TIMEOUT } from "../logic/echo.js";
import { rr, text, circle, particles, shaker, clamp, shade, alpha, TAU } from "../lib/draw.js";
import { tone } from "../lib/audio.js";
import { mem } from "../lib/data.js";

import { V } from "../lib/safe.js";
const DIRS = ["up", "left", "right", "down"];
const NOTES = [659.3, 523.3, 392, 261.6]; // E5 C5 G4 C4: a bright, easy-to-tell-apart chord
const WAVES = ["triangle", "sine", "triangle", "sine"];
const SHAPE_NAMES = ["circle", "triangle", "square", "star"];
const BG = "#0a1424", INK = "#e9f1ff";
const ADD_TIMEOUT = 8;

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.3, 2)), 640] : [600, Math.round(clamp(600 / aspect, 900, 1300))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the pattern length drives the sequence.
  validate(s, ctx) {
    if (s.match != null) { const m = s.match; return V.obj(m) && V.int(m.players, 2, 6) && V.arr(m.alive, m.players, m.players) && V.int(m.turn, 0, m.players - 1) && V.ints(m.seq, null, 0, 3) && m.seq.length <= 1000 && V.arr(m.out ?? [], 0, 6); }
    return V.int(s.len, 1, 1000) && V.int(s.best ?? 0, 0, 1000);
  },
  create(ctx, saved) {
    const pass = ctx.players > 1;
    const speed = ctx.mode === "speed";
    const S = ctx.pal.series;
    const COLORS = [S[3], S[0], S[2], S[1]];
    const pcol = (i) => S[(i + 4) % 8];
    const name = (i) => ctx.names[i] || "Player " + (i + 1);
    const big = ctx.bigUI ? 1.1 : 1;

    // ---- persistent state
    const st = saved || (pass ? { match: newMatch(ctx.players) } : { len: 1, best: 0 });
    const seqNow = () => (pass ? st.match.seq : genSeq(ctx.seed, st.len));

    // ---- view state
    let phase = pass ? "pass" : "start"; // start | pass | show | input | add | good | fail | handing | over
    let seq = seqNow(), pos = 0, t = 0, stepT = 0, failPad = -1, ended = false;
    const lit = [0, 0, 0, 0], press = [0, 0, 0, 0];
    let msg = "", hubPulse = 0;
    const fx = particles(ctx.lowFx ? 60 : 260), shake = shaker();

    /* ----------------------------------------------------------- layout */
    const wide = ctx.W > ctx.H;
    const L = {};
    if (wide) {
      L.panelW = Math.min(360, ctx.W * 0.34);
      L.B = Math.min(540, ctx.W - L.panelW - 60);
      L.cx = (ctx.W - L.panelW) / 2 + 10; L.cy = 300;
      L.dotsY = L.cy + L.B / 2 + 26;
      L.panel = { x: ctx.W - L.panelW - 20, y: 24, w: L.panelW, h: ctx.H - 48 };
    } else {
      L.B = 560; L.cx = 300; L.cy = 170 + L.B / 2;
      L.dotsY = L.cy + L.B / 2 + 30;
      L.panel = { x: 24, y: L.dotsY + 40, w: 552, h: ctx.H - L.dotsY - 60 };
    }
    L.gap = L.B * 0.025;
    L.r = (L.B / 2 - L.gap * 0.7) / 2; // half-diagonal of each diamond pad
    L.d = L.r + L.gap * 0.7;
    L.hub = L.r * 0.55;
    const padPos = (i) => [L.cx + [0, -L.d, L.d, 0][i], L.cy + [-L.d, 0, 0, L.d][i]];
    function padAt(x, y) {
      if (Math.hypot(x - L.cx, y - L.cy) < L.hub + 4) return -1;
      for (let i = 0; i < 4; i++) { const [px, py] = padPos(i); if (Math.abs(x - px) + Math.abs(y - py) <= L.r + L.gap * 0.5) return i; }
      return -1;
    }

    /* ------------------------------------------------------------ sound */
    const playPad = (i, dur = 0.3) => { if (mem.settings.sound === false) return; try { tone(NOTES[i], dur, WAVES[i], { vol: 0.22 }); tone(NOTES[i] * 2, dur * 0.6, "sine", { vol: 0.05 }); } catch {} };

    /* ------------------------------------------------------------- flow */
    function hud() {
      if (pass) ctx.hud({ Pattern: st.match.seq.length, Left: aliveCount(st.match) + "/" + ctx.players });
      else ctx.hud({ Round: st.len, Best: st.best, ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    }
    hud();
    function startShow() {
      seq = seqNow(); pos = 0;
      if (!seq.length) { startAdd(); return; }
      phase = "show"; t = -0.7; msg = "Watch…"; ctx.dirty();
    }
    function startInput() { phase = "input"; pos = 0; stepT = STEP_TIMEOUT; msg = pass ? `${name(st.match.turn)}: your turn!` : "Your turn: echo it!"; }
    function startAdd() { phase = "add"; stepT = ADD_TIMEOUT; msg = seq.length ? "Now add a pad of your own" : `${name(st.match.turn)}: pick the first pad`; }
    function hit(i) {
      if (phase !== "input" && phase !== "add") return;
      lit[i] = 1; press[i] = 1; playPad(i, 0.25); ctx.haptic("tap");
      if (phase === "add") {
        st.match = addPad(st.match, i);
        phase = "handing"; t = 0; msg = "Added! Pass it on"; ctx.sfx("whoosh");
        burst(i, 10); hud(); ctx.save(); return;
      }
      const r = check(seq, pos, i);
      if (r === "wrong") return fail();
      pos++; stepT = STEP_TIMEOUT;
      if (r === "done") {
        if (pass) { ctx.sfx("match"); burst(-1, 16); startAdd(); return; }
        st.best = st.len; hubPulse = 1;
        if (st.best >= 10) ctx.badge("ten");
        if (st.best >= 20) ctx.badge("twenty");
        phase = "good"; t = 0; msg = ["Nice!", "Spot on!", "Echoed!", "Great ear!", "Perfect!"][st.len % 5];
        ctx.sfx("combo", { pitch: 1 + Math.min(st.len, 20) * 0.02 }); burst(-1, 22);
        if (st.len % 5 === 0) ctx.toast(`${st.len} steps!`);
        st.len++; hud(); ctx.save();
      }
    }
    function fail(timeout) {
      failPad = phase === "input" ? seq[pos] : -1;
      phase = "fail"; t = 0; msg = timeout ? "Too slow!" : "Oops! Wrong pad";
      ctx.sfx("error"); ctx.haptic("error"); shake.add(14);
    }
    function afterFail() {
      if (!pass) {
        phase = "over"; ended = true;
        ctx.end({ score: st.best, title: st.best >= 10 ? "What a memory!" : "Game over", detail: `You echoed a ${st.best}-step pattern${speed ? " in Speed mode" : ""}.` });
        return;
      }
      const out = st.match.turn;
      st.match = eliminate(st.match);
      ctx.toast(`${name(out)} is out!`);
      const w = winner(st.match);
      hud();
      if (w >= 0) {
        phase = "over"; ended = true; ctx.badge("last");
        ctx.end({ won: true, title: `${name(w)} wins!`, detail: `Last one standing with a ${st.match.seq.length}-step pattern.` });
        return;
      }
      phase = "pass"; ctx.save();
    }
    function go() {
      if (phase === "start") { ctx.sfx("select"); startShow(); }
      else if (phase === "pass") { ctx.sfx("select"); startShow(); }
    }
    function burst(i, n) {
      if (ctx.lowFx) n = Math.ceil(n / 3);
      const [x, y] = i >= 0 ? padPos(i) : [L.cx, L.cy];
      fx.burst(x, y, { n, color: i >= 0 ? [COLORS[i], "#fff"] : [...COLORS, "#fff"], speed: 260, life: 0.8, size: 6 });
    }

    /* ------------------------------------------------------------ shapes */
    function shape(g, k, x, y, s, color) {
      g.fillStyle = color; g.beginPath();
      if (k === 0) g.arc(x, y, s, 0, TAU);
      else if (k === 1) { g.moveTo(x, y - s * 1.1); g.lineTo(x + s * 1.05, y + s * 0.75); g.lineTo(x - s * 1.05, y + s * 0.75); g.closePath(); }
      else if (k === 2) { rr(g, x - s * 0.85, y - s * 0.85, s * 1.7, s * 1.7, s * 0.2); }
      else for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 5, rad = j % 2 ? s * 0.48 : s * 1.12; j ? g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad) : g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
      g.fill();
    }
    function drawPad(g, i, now) {
      const [x, y] = padPos(i), l = lit[i], c = COLORS[i];
      const k = 1 - press[i] * 0.05 + l * 0.02;
      const side = L.r * Math.SQRT2 * 0.94;
      g.save(); g.translate(x, y); g.scale(k, k); g.rotate(Math.PI / 4);
      if (l > 0.05) { g.shadowColor = c; g.shadowBlur = 50 * l; }
      const gr = g.createLinearGradient(-side / 2, -side / 2, side / 2, side / 2);
      gr.addColorStop(0, shade(c, -0.35 + l * 0.6)); gr.addColorStop(1, shade(c, -0.62 + l * 0.5));
      g.fillStyle = gr; rr(g, -side / 2, -side / 2, side, side, side * 0.16).fill();
      g.shadowBlur = 0;
      g.strokeStyle = alpha(shade(c, 0.3), 0.35 + l * 0.6); g.lineWidth = 3; rr(g, -side / 2 + 2, -side / 2 + 2, side - 4, side - 4, side * 0.15).stroke();
      g.fillStyle = `rgba(255,255,255,${0.06 + l * 0.12})`; rr(g, -side / 2 + 10, -side / 2 + 10, side * 0.5, side * 0.16, 8).fill();
      g.restore();
      // the shape sits towards the outer corner so the hub never covers it
      const ox = x + [0, -1, 1, 0][i] * L.r * 0.22, oy = y + [-1, 0, 0, 1][i] * L.r * 0.22;
      shape(g, i, ox, oy, L.r * 0.2, l > 0.3 ? "#ffffff" : alpha("#ffffff", 0.55));
      if (failPad === i && phase === "fail") { g.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(now * 14)})`; g.lineWidth = 6; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); rr(g, -side / 2 - 6, -side / 2 - 6, side + 12, side + 12, side * 0.18).stroke(); g.restore(); }
    }
    function drawHub(g, now) {
      const R = L.hub * (1 + hubPulse * 0.12);
      circle(g, L.cx, L.cy, R + 8, "#06101e");
      const gr = g.createRadialGradient(L.cx, L.cy - R * 0.4, R * 0.1, L.cx, L.cy, R);
      gr.addColorStop(0, "#22385c"); gr.addColorStop(1, "#111e33");
      circle(g, L.cx, L.cy, R, "#111e33"); g.fillStyle = gr; g.beginPath(); g.arc(L.cx, L.cy, R, 0, TAU); g.fill();
      if (phase === "input" || phase === "add") {
        const f = clamp(stepT / (phase === "add" ? ADD_TIMEOUT : STEP_TIMEOUT), 0, 1);
        g.strokeStyle = f < 0.35 ? ctx.pal.warn : "#8fd3ff"; g.lineWidth = 7; g.lineCap = "round";
        g.beginPath(); g.arc(L.cx, L.cy, R + 1, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.stroke();
      }
      const n = pass ? st.match.seq.length : st.len;
      const label = pass ? "PATTERN" : "ROUND";
      text(g, label, L.cx, L.cy - R * 0.38, { size: R * 0.2, color: "rgba(233,241,255,.6)", weight: 800 });
      text(g, String(phase === "add" ? n + 1 : n), L.cx, L.cy + R * 0.12, { size: R * 0.62, color: INK, weight: 900 });
      if (phase === "input") text(g, `${pos}/${seq.length}`, L.cx, L.cy + R * 0.58, { size: R * 0.18, color: "rgba(233,241,255,.6)", weight: 700 });
    }
    function drawDots(g) {
      const n = phase === "add" || phase === "handing" ? st.match.seq.length : seq.length;
      if (!n) return;
      const per = Math.min(n, wide ? 24 : 20), rows = Math.ceil(n / per), step = Math.min(24, (L.B - 20) / per);
      for (let k = 0; k < n; k++) {
        const row = Math.floor(k / per), col = k % per, inRow = Math.min(per, n - row * per);
        const x = L.cx - ((inRow - 1) * step) / 2 + col * step, y = L.dotsY + row * 18 - (rows - 1) * 9;
        const done = phase === "input" ? k < pos : phase === "show" ? k < showIdx() : phase === "good";
        circle(g, x, y, done ? 6 : 4.5, done ? INK : "rgba(233,241,255,.22)");
      }
    }
    const per = () => { const tm = timing(seq.length, speed); return tm.on + tm.gap; };
    const showIdx = () => (t < 0 ? 0 : Math.min(seq.length, Math.floor(t / per()) + 1));
    function drawPanel(g) {
      const P = L.panel;
      g.fillStyle = "rgba(255,255,255,.04)"; rr(g, P.x, P.y, P.w, P.h, 20).fill();
      const cx = P.x + P.w / 2;
      let y = P.y + 36;
      text(g, speed ? "SPEED" : pass ? "PASS & PLAY" : ctx.daily ? "DAILY PATTERN" : "SOLO", cx, y, { size: 15 * big, color: "rgba(233,241,255,.55)", weight: 800 });
      y += 40;
      if (wide) { const m = msg || ""; text(g, m, cx, y, { size: Math.min(24 * big, (P.w - 20) / Math.max(1, m.length) * 1.9), color: INK, weight: 800 }); y += 44; }
      if (!pass) {
        text(g, `Best this game: ${st.best}`, cx, y, { size: 18 * big, color: "rgba(233,241,255,.75)", weight: 700 });
        y += 34;
        if (ctx.beat != null) { text(g, `Beat: ${ctx.beat}`, cx, y, { size: 18 * big, color: ctx.pal.warn, weight: 700 }); y += 34; }
        // pad legend: shape, colour, key
        const cols = wide ? 2 : 4, cw = (P.w - 40) / cols, rh = 70;
        y += 20;
        for (let i = 0; i < 4; i++) {
          const x = P.x + 20 + (i % cols) * cw + cw / 2, yy = y + Math.floor(i / cols) * rh;
          if (yy + 30 > P.y + P.h) break;
          g.fillStyle = "rgba(255,255,255,.05)"; rr(g, x - cw / 2 + 6, yy - 28, cw - 12, rh - 12, 14).fill();
          shape(g, i, x - 30, yy + 2, 13, COLORS[i]);
          text(g, ["↑", "←", "→", "↓"][i] + "  " + (i + 1), x + 16, yy + 3, { size: 20 * big, color: INK, weight: 800 });
        }
        y += Math.ceil(4 / cols) * rh + 10;
        const tip = ctx.tv ? "D-pad: press the matching pad" : "Tap a pad, or use arrows / 1–4";
        if (y + 20 < P.y + P.h) text(g, tip, cx, y, { size: 16 * big, color: "rgba(233,241,255,.55)", weight: 600 });
        if (y + 50 < P.y + P.h) text(g, `${STEP_TIMEOUT} seconds per step · +1 step each round`, cx, y + 30, { size: 16 * big, color: "rgba(233,241,255,.45)", weight: 600 });
        return;
      }
      const rowH = Math.min(48, (P.y + P.h - y - 10) / ctx.players);
      for (let i = 0; i < ctx.players; i++) {
        const ry = y + i * rowH, on = i === st.match.turn && st.match.alive[i], alive = st.match.alive[i];
        if (on) { g.fillStyle = alpha(pcol(i), 0.22); rr(g, P.x + 14, ry - rowH / 2 + 3, P.w - 28, rowH - 6, 12).fill(); }
        circle(g, P.x + 38, ry, 10, alive ? pcol(i) : "rgba(255,255,255,.18)");
        const nm = name(i);
        text(g, nm, P.x + 60, ry + 1, { size: 19 * big, color: alive ? INK : "rgba(233,241,255,.35)", align: "left", weight: on ? 800 : 600 });
        if (!alive) { g.font = `600 ${19 * big}px system-ui, sans-serif`; const w = g.measureText(nm).width; g.strokeStyle = ctx.pal.bad; g.lineWidth = 3; g.beginPath(); g.moveTo(P.x + 56, ry + 1); g.lineTo(P.x + 64 + w, ry + 1); g.stroke(); text(g, "out", P.x + P.w - 30, ry + 1, { size: 15, color: ctx.pal.bad, align: "right" }); }
        else if (on) text(g, "◀", P.x + P.w - 30, ry + 1, { size: 16, color: INK, align: "right" });
      }
    }
    function drawCard(g, now) {
      g.fillStyle = "rgba(4,9,18,.94)"; g.fillRect(0, 0, ctx.W, ctx.H);
      const cx = ctx.W / 2, cy = ctx.H / 2;
      if (phase === "pass") {
        const i = st.match.turn;
        circle(g, cx, cy - 120, 54, pcol(i));
        text(g, name(i).slice(0, 1).toUpperCase(), cx, cy - 116, { size: 54, color: "#0a1424", weight: 900 });
        text(g, `Pass to ${name(i)}`, cx, cy, { size: Math.min(44 * big, ctx.W / (name(i).length + 9) * 1.7), color: INK, weight: 900 });
        text(g, st.match.seq.length ? `Repeat the ${st.match.seq.length}-step pattern, then add one pad` : "Start the pattern with one pad", cx, cy + 50, { size: 19 * big, color: "rgba(233,241,255,.7)", weight: 600 });
        text(g, `${aliveCount(st.match)} of ${ctx.players} players still in`, cx, cy + 84, { size: 17 * big, color: "rgba(233,241,255,.5)", weight: 600 });
      } else {
        for (let k = 0; k < 4; k++) shape(g, k, cx + (k - 1.5) * 64, cy - 120 + Math.sin(now * 3 + k) * 5, 18, COLORS[k]);
        text(g, speed ? "Speed Echo" : ctx.daily ? "Today's pattern" : "Echo Pads", cx, cy - 20, { size: 44 * big, color: INK, weight: 900 });
        text(g, st.best ? `Carry on from round ${st.len}` : "Watch the pads light up, then repeat them", cx, cy + 30, { size: 19 * big, color: "rgba(233,241,255,.7)", weight: 600 });
      }
      const bw = 300, bh = 72, by = cy + 130;
      g.fillStyle = "#8fd3ff"; rr(g, cx - bw / 2, by, bw, bh, 36).fill();
      g.strokeStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(now * 5)})`; g.lineWidth = 3; rr(g, cx - bw / 2 - 5, by - 5, bw + 10, bh + 10, 40).stroke();
      text(g, phase === "pass" ? "I'm ready" : "Start", cx, by + bh / 2 + 1, { size: 26, color: "#0a1424", weight: 900 });
      text(g, ctx.tv ? "Press A when ready" : "Tap anywhere or press Enter", cx, by + bh + 32, { size: 16 * big, color: "rgba(233,241,255,.5)", weight: 600 });
    }

    /* --------------------------------------------------------- instance */
    return {
      get animating() { return true; },
      get state() { return { phase, seq, pos, st }; },
      update(dt) {
        for (let i = 0; i < 4; i++) { lit[i] = Math.max(0, lit[i] - dt * 3.2); press[i] = Math.max(0, press[i] - dt * 6); }
        hubPulse = Math.max(0, hubPulse - dt * 2);
        fx.update(dt); shake.update(dt);
        if (phase === "show") {
          const prev = t; t += dt;
          const p = per(), tm = timing(seq.length, speed);
          const ip = Math.floor(prev / p), ic = Math.floor(t / p);
          if (t >= 0 && (prev < 0 || ic > ip) && ic < seq.length) { const pad = seq[ic]; playPad(pad, tm.on); }
          if (t >= 0 && ic < seq.length && t - ic * p < tm.on) lit[seq[ic]] = Math.max(lit[seq[ic]], 1);
          if (t >= seq.length * p) startInput();
        } else if (phase === "input" || phase === "add") {
          stepT -= dt;
          if (stepT <= 0) {
            if (phase === "add") hit(Math.floor(Math.random() * 4));
            else fail(true);
          }
        } else if (phase === "good") { t += dt; if (t > 0.75) startShow(); }
        else if (phase === "handing") { t += dt; if (t > 0.8) { phase = "pass"; ctx.save(); } }
        else if (phase === "fail") { t += dt; if (failPad >= 0 && Math.floor(t * 5) % 2 === 0) lit[failPad] = Math.max(lit[failPad], 0.6); if (t > 1.5) afterFail(); }
      },
      button(b, p, repeat) {
        if (repeat) return;
        const i = DIRS.indexOf(b);
        if (i >= 0) { if (phase === "input" || phase === "add") hit(i); return; }
        if (b === "a") go();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (/^[1-4]$/.test(e.key)) { if (!e.repeat) hit(Number(e.key) - 1); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        if (phase === "start" || phase === "pass") return go();
        const i = padAt(x, y);
        if (i >= 0) hit(i);
      },
      serialize: () => st,
      draw(g) {
        const now = performance.now() / 1000;
        const bg = g.createRadialGradient(L.cx, L.cy, 40, L.cx, L.cy, Math.max(ctx.W, ctx.H) * 0.8);
        bg.addColorStop(0, "#15284a"); bg.addColorStop(1, BG);
        g.fillStyle = bg; g.fillRect(0, 0, ctx.W, ctx.H);
        // soft colour wash from whichever pad is lit
        for (let i = 0; i < 4; i++) if (lit[i] > 0.05) { const [x, y] = padPos(i); const w = g.createRadialGradient(x, y, 10, x, y, L.B * 0.8); w.addColorStop(0, alpha(COLORS[i], 0.22 * lit[i])); w.addColorStop(1, alpha(COLORS[i], 0)); g.fillStyle = w; g.fillRect(0, 0, ctx.W, ctx.H); }
        g.save(); shake.apply(g);
        for (let i = 0; i < 4; i++) drawPad(g, i, now);
        drawHub(g, now);
        g.restore();
        fx.draw(g);
        drawDots(g);
        if (!wide) {
          text(g, msg, L.cx, 70, { size: Math.min(34 * big, 560 / Math.max(1, msg.length) * 1.8), color: INK, weight: 900 });
          const sub = pass ? `${name(st.match.turn)} · ${aliveCount(st.match)} of ${ctx.players} left` : speed ? "Speed mode" : ctx.daily ? "Daily pattern" : "Solo";
          text(g, sub, L.cx, 116, { size: 18 * big, color: "rgba(233,241,255,.55)", weight: 700 });
        }
        drawPanel(g);
        if (phase === "start" || phase === "pass") drawCard(g, now);
      },
    };
  },
};
