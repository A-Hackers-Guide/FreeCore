// Rungs — a word ladder. Change one letter at a time to climb from the start word
// to the goal word; every rung must be a real word. Par is the shortest ladder.
import { DIFFS, generate, checkStep, hint, scoreOf, distance, changedAt } from "../logic/rungs.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const ABC = ["ABCDEFG", "HIJKLMN", "OPQRSTU", "VWXYZ"];
const WOOD = "#b7804a", WOOD2 = "#8a5a2e", SKY1 = "#123a2e", SKY2 = "#0a1f19", CREAM = "#fff6e4", INK = "#24170b", GOLD = "#ffd43b";

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.4, 2)), 640] : [600, Math.round(clamp(600 / aspect, 940, 1300))]),
  touch: "none",
  textInput: true,
  // A restored save is checked before create() (lib/safe.js): word length drives the letter grid.
  validate(s) {
    const p = s.pz, word = (w) => typeof w === "string" && /^[A-Z]+$/.test(w) && w.length === p.len;
    return V.obj(p) && V.int(p.len, 3, 7) && word(p.start) && word(p.goal) && V.arr(p.path, 1, 60) && p.path.every(word)
      && (s.chain == null || (V.arr(s.chain, 0, 500) && s.chain.every(word))) && (s.inp == null || (typeof s.inp === "string" && s.inp.length <= p.len)) && V.int(s.hints ?? 0, 0, 1e4);
  },
  create(ctx, saved) {
    const st = saved || { pz: generate(ctx.rng, ctx.diff), hints: 0, inp: "" };
    if (!st.chain) st.chain = [st.pz.start];
    const pz = st.pz, N = pz.len;
    let msg = "", msgGood = false, msgT = 0, shake = 0, done = false, ended = false;
    let climbY = null, slide = 0, toGo = distance(st.chain.at(-1), pz.goal), flash = {}, winT = 0;
    const fx = particles(ctx.lowFx ? 60 : 260);
    const leaves = Array.from({ length: ctx.lowFx ? 6 : 18 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random(), p: Math.random() * TAU, v: 0.015 + Math.random() * 0.03 }));
    const P = ctx.pal;

    /* ----------------------------------------------------------- layout */
    const wide = ctx.W > ctx.H;
    const L = {};
    if (wide) {
      const lw = Math.round(ctx.W * 0.46);
      Object.assign(L, { lx: 0, lw, top: 26, bottom: ctx.H - 26, kx: lw + (ctx.W - lw) / 2, kbY: 150, kw: 66, kh: 62, kg: 8 });
    } else {
      const kh = 70, kg = 8, kbY = ctx.H - (4 * (kh + kg) + 96 + 16);
      Object.assign(L, { lx: 0, lw: ctx.W, top: 20, bottom: kbY - 70, kx: ctx.W / 2, kbY, kw: 74, kh, kg });
    }
    const big = ctx.bigUI ? 1.05 : 1;
    const ts = Math.min(wide ? 54 : 64, (L.lw - 150) / N - 8) * big; // tile size on the ladder
    const rh = ts + 18; // rung spacing
    const lcx = L.lx + L.lw / 2;

    function targets() {
      if (done) return [];
      const out = [];
      ABC.forEach((row, r) => {
        const chars = [...row];
        if (r === 3) chars.push("⌫");
        const widths = chars.map((c) => (c === "⌫" ? L.kw * 2 + L.kg : L.kw));
        const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * L.kg;
        let x = L.kx - total / 2;
        chars.forEach((c, i) => { out.push({ id: c === "⌫" ? "del" : "k" + c, ch: c, x, y: L.kbY + r * (L.kh + L.kg), w: widths[i], h: L.kh }); x += widths[i] + L.kg; });
      });
      const by = L.kbY + 4 * (L.kh + L.kg) + 8, bw = (7 * L.kw + 6 * L.kg - 2 * 12) / 3;
      const x0 = L.kx - (7 * L.kw + 6 * L.kg) / 2;
      [["undo", "Undo"], ["hint", "Hint +1"], ["go", "Climb"]].forEach(([id, label], i) => out.push({ id, label, x: x0 + i * (bw + 12), y: by, w: bw, h: 72, main: id === "go" }));
      return out;
    }
    const focus = { id: "kA", visible: !!ctx.tv };
    const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    function navTarget(fromId, dir) {
      const list = targets(); if (!list.length) return null;
      const cur = list.find((b) => b.id === fromId) || list[0], c = centerOf(cur);
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      let best = null, bc = 1e9;
      for (const b of list) {
        if (b.id === cur.id) continue;
        const p = centerOf(b), vx = p.x - c.x, vy = p.y - c.y, along = vx * dx + vy * dy, dist = Math.hypot(vx, vy);
        if (along < 10 || along / dist < 0.34) continue;
        const cost = (dist * dist * dist) / (along * along);
        if (cost < bc - 0.5) { bc = cost; best = b; }
      }
      return best ? best.id : null;
    }

    /* ------------------------------------------------------------- flow */
    const say = (m, good = false, t = 2) => { msg = m; msgGood = good; msgT = t; if (ctx.announce) ctx.announce(m); };
    const steps = () => scoreOf(st.chain, st.hints);
    const hud = () => ctx.hud({ Steps: steps(), Par: pz.par, ...(st.hints ? { Hints: st.hints } : {}), ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    hud();
    if (!saved) say(ctx.daily ? `Today's ladder: ${pz.start} → ${pz.goal}` : `Climb from ${pz.start} to ${pz.goal}`, true, 3.5);

    function typeCh(ch) {
      if (done) return;
      if (st.inp.length >= N) { shake = 0.25; ctx.sfx("error"); return; }
      st.inp += ch; flash[ch] = 0.5; ctx.sfx("click", { pitch: 0.9 + st.inp.length * 0.05 });
    }
    function del() { if (done || !st.inp) return; st.inp = st.inp.slice(0, -1); ctx.sfx("click", { pitch: 0.7 }); }
    function addRung(word, viaHint) {
      st.chain.push(word); st.inp = "";
      slide = 1;
      toGo = distance(word, pz.goal);
      ctx.sfx(viaHint ? "power" : "place", { pitch: 0.9 + Math.min(st.chain.length, 10) * 0.03 }); ctx.haptic("tap");
      if (!ctx.lowFx) fx.burst(lcx, rungY(1), { n: 14, color: [GOLD, CREAM, "#9be3b8"], speed: 160, life: 0.6, size: 4 });
      if (word === pz.goal) return win();
      say(toGo === 1 ? "One rung from the top!" : viaHint ? `Hint: ${word}` : ["Nice rung!", "Up you go!", "Steady climb!", "Good grip!"][st.chain.length % 4], true, 1.6);
      hud(); ctx.save();
    }
    function climb() {
      if (done) return;
      if (st.inp.length < N) { shake = 0.3; ctx.sfx("error"); say(`Type a ${N}-letter word`); return; }
      const r = checkStep(st.chain, st.inp);
      if (!r.ok) { shake = 0.4; ctx.sfx("error"); ctx.haptic("error"); say(r.reason); return; }
      addRung(st.inp, false);
    }
    function undo() {
      if (done) return;
      if (st.inp) { st.inp = ""; ctx.sfx("click", { pitch: 0.6 }); return; }
      if (st.chain.length < 2) { ctx.sfx("error"); say("Nothing to undo"); return; }
      st.chain.pop(); toGo = distance(st.chain.at(-1), pz.goal); ctx.sfx("whoosh"); slide = -0.6; hud(); ctx.save();
    }
    function useHint() {
      if (done) return;
      const cur = st.chain.at(-1), h = hint(cur, pz.goal);
      if (!h) return;
      st.hints++;
      const back = st.chain.indexOf(h);
      if (back >= 0) { st.chain.length = back + 1; st.inp = ""; toGo = distance(h, pz.goal); say("Shortcut: back down to " + h, true); ctx.sfx("power"); hud(); ctx.save(); return; }
      addRung(h, true);
    }
    function win() {
      done = true; winT = 0; focus.visible = false;
      const sc = steps();
      hud();
      ctx.sfx("combo"); ctx.haptic("success");
      say(sc <= pz.par ? "Par! A perfect climb!" : "You reached the top!", true, 5);
      if (!ctx.lowFx) for (let i = 0; i < 5; i++) fx.burst(lcx + (Math.random() - 0.5) * 220, L.top + 40 + Math.random() * 40, { n: 18, color: [GOLD, "#ffffff", "#69db7c", "#ffa94d"], speed: 240, life: 1.1, size: 5, gravity: 160 });
      if (sc <= pz.par) ctx.badge("par");
      if (ctx.diff === 2 && !st.hints) ctx.badge("nohint");
      if (ctx.daily) ctx.badge("daily");
      ctx.save();
      ctx.later(() => {
        if (ended) return; ended = true;
        ctx.end({ won: true, score: sc, title: sc <= pz.par ? "Par climb!" : sc <= pz.par + 2 ? "Nice climb!" : "Made it!", detail: `${st.chain.join(" → ")} · ${sc} step${sc === 1 ? "" : "s"} (par ${pz.par})${st.hints ? ` · ${st.hints} hint${st.hints === 1 ? "" : "s"}` : ""}` });
      }, 1800);
    }
    function activate(id) {
      if (id === "go") return climb();
      if (id === "del") return del();
      if (id === "undo") return undo();
      if (id === "hint") return useHint();
      if (id[0] === "k") typeCh(id.slice(1));
    }

    /* -------------------------------------------------------- ladder geometry */
    // Visible rows from the top: goal, gap, input, then chain (latest first) down to the start.
    const maxRows = () => Math.max(4, Math.floor((L.bottom - L.top) / rh));
    function rows() {
      const list = [{ kind: "goal", word: pz.goal }];
      if (!done) list.push({ kind: "gap" }, { kind: "input" });
      const chain = st.chain.map((w, i) => ({ kind: i === 0 ? "start" : "rung", word: w, i }));
      const room = maxRows() - list.length;
      const rev = chain.slice().reverse();
      if (rev.length > room) { const keep = rev.slice(0, room - 2); list.push(...keep, { kind: "more", n: rev.length - keep.length - 1 }, rev.at(-1)); }
      else list.push(...rev);
      return list;
    }
    // y of row k counted from the bottom (0 = bottom row).
    const rowsCache = { list: rows() };
    function rungY(fromTop) { const n = rowsCache.list.length, used = n * rh, y0 = L.bottom - used + (wide ? 0 : 0); return y0 + fromTop * rh + rh / 2; }

    function drawTiles(g, word, cx, y, opts = {}) {
      const gap = 8, tw = N * ts + (N - 1) * gap;
      let x = cx - tw / 2;
      for (let i = 0; i < N; i++) {
        const ch = word[i] || "";
        const goalHit = ch && ch === pz.goal[i] && opts.kind !== "goal";
        const changed = opts.changed === i;
        let fill = opts.fill || CREAM;
        if (opts.ghost && !ch) fill = "rgba(255,246,228,.10)";
        g.fillStyle = "rgba(0,0,0,.25)"; rr(g, x + 2, y - ts / 2 + 4, ts, ts, ts * 0.2).fill();
        g.fillStyle = fill; rr(g, x, y - ts / 2, ts, ts, ts * 0.2).fill();
        if (goalHit) { g.fillStyle = P.good; rr(g, x, y + ts / 2 - 7, ts, 7, 3).fill(); }
        if (changed) { g.strokeStyle = P.info; g.lineWidth = 3.5; rr(g, x + 2, y - ts / 2 + 2, ts - 4, ts - 4, ts * 0.18).stroke(); }
        if (ch) text(g, ch, x + ts / 2, y + 2, { size: ts * 0.58, color: opts.ink || INK, weight: 800 });
        else if (opts.ghostWord) text(g, opts.ghostWord[i], x + ts / 2, y + 2, { size: ts * 0.58, color: "rgba(255,246,228,.25)", weight: 800 });
        if (opts.caret && i === word.length) { const a = 0.5 + 0.5 * Math.sin(performance.now() / 160); g.fillStyle = `rgba(255,212,59,${a})`; g.fillRect(x + ts * 0.2, y + ts * 0.3, ts * 0.6, 4); }
        x += ts + gap;
      }
      return tw;
    }

    function drawClimber(g, x, y, t) {
      const bob = Math.sin(t * 4) * 2, cheer = done ? Math.abs(Math.sin(t * 8)) * 10 : 0;
      y += bob - cheer;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(x, y + 20 + cheer, 16, 4, 0, 0, TAU); g.fill();
      // body
      const grd = g.createRadialGradient(x - 5, y - 8, 2, x, y, 22);
      grd.addColorStop(0, "#ffe08a"); grd.addColorStop(1, "#f59f00");
      g.fillStyle = grd; g.beginPath(); g.ellipse(x, y, 17, 19, 0, 0, TAU); g.fill();
      // little cap
      g.fillStyle = P.players[0]; g.beginPath(); g.arc(x, y - 10, 13, Math.PI, 0); g.fill(); g.fillRect(x - 2, y - 13, 18, 4);
      circle(g, x - 6, y - 1, 3, INK); circle(g, x + 6, y - 1, 3, INK);
      circle(g, x - 5, y - 2, 1, "#fff"); circle(g, x + 7, y - 2, 1, "#fff");
      g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 5, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      // arms reach the rail
      g.strokeStyle = "#f08c00"; g.lineWidth = 4; g.lineCap = "round";
      const up = done ? -14 : -4;
      g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x - 24, y + up); g.moveTo(x + 14, y); g.lineTo(x + 24, y + up); g.stroke();
    }

    const inRect = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

    return {
      get animating() { return true; },
      get focusInfo() { return { id: focus.id, visible: focus.visible, targets: targets(), navTarget }; },
      debug: { st, pz, climb, typeCh, useHint },
      update(dt) {
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (slide > 0) slide = Math.max(0, slide - dt * 3.2); else if (slide < 0) slide = Math.min(0, slide + dt * 3.2);
        for (const k in flash) { flash[k] -= dt; if (flash[k] <= 0) delete flash[k]; }
        for (const l of leaves) { l.y += l.v * dt; l.x += Math.sin(ctx.time + l.p) * 0.0006; if (l.y > 1.05) { l.y = -0.05; l.x = Math.random(); } }
        if (done) winT += dt;
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (done) return;
        if (["up", "down", "left", "right"].includes(b)) {
          if (!focus.visible) { focus.visible = true; return; }
          const id = navTarget(focus.id, b); if (id) { focus.id = id; ctx.sfx("tick"); }
        } else if (b === "a" && !repeat) {
          if (!focus.visible) { focus.visible = true; return; }
          activate(focus.id);
        } else if (b === "b") del();
        else if (b === "c" && !repeat) climb();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey || done) return false;
        const k = e.key;
        if (/^[a-zA-Z]$/.test(k)) { focus.visible = false; typeCh(k.toUpperCase()); return true; }
        if (k === "Backspace") { del(); return true; }
        if (k === "Enter") { if (focus.visible) activate(focus.id); else climb(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || done) return;
        const b = targets().find((r) => inRect(r, x, y));
        if (b) { focus.visible = false; focus.id = b.id; activate(b.id); }
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        const W = ctx.W, H = ctx.H;
        // forest backdrop
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, SKY1); bg.addColorStop(1, SKY2);
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "rgba(120,220,160,.05)";
        for (let i = 0; i < 6; i++) { const x = ((i * 0.19 + 0.05) % 1) * W; g.beginPath(); g.moveTo(x - 90, H); g.lineTo(x, H * 0.35 + (i % 3) * 60); g.lineTo(x + 90, H); g.fill(); }
        for (const l of leaves) {
          g.save(); g.translate(l.x * W, l.y * H); g.rotate(Math.sin(t + l.p) * 0.8); g.scale(l.s, l.s);
          g.fillStyle = "rgba(140,220,150,.35)"; g.beginPath(); g.ellipse(0, 0, 7, 3.5, 0, 0, TAU); g.fill(); g.restore();
        }
        if (wide) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(L.lw, 0, W - L.lw, H); }

        // ladder
        rowsCache.list = rows();
        const list = rowsCache.list;
        const n = list.length;
        const tw = N * ts + (N - 1) * 8, railX1 = lcx - tw / 2 - 30, railX2 = lcx + tw / 2 + 30;
        const yTop = rungY(0) - rh / 2 - 10, yBot = Math.min(H - 4, rungY(n - 1) + rh / 2 + 14);
        for (const rx of [railX1, railX2]) {
          const gr = g.createLinearGradient(rx - 8, 0, rx + 8, 0);
          gr.addColorStop(0, WOOD2); gr.addColorStop(0.5, WOOD); gr.addColorStop(1, WOOD2);
          g.fillStyle = gr; rr(g, rx - 8, yTop, 16, yBot - yTop, 6).fill();
        }
        const dy = slide > 0 ? slide * rh * 0.35 : 0;
        list.forEach((row, k) => {
          const y = rungY(k) + (k >= 2 && row.kind !== "goal" ? dy : 0);
          if (row.kind === "gap") {
            g.setLineDash([8, 8]); g.strokeStyle = "rgba(255,246,228,.35)"; g.lineWidth = 4;
            g.beginPath(); g.moveTo(railX1, y); g.lineTo(railX2, y); g.stroke(); g.setLineDash([]);
            g.fillStyle = "rgba(10,31,25,.85)"; rr(g, lcx - 120, y - 15, 240, 30, 15).fill();
            text(g, toGo > 1 ? `${toGo - 1} more rung${toGo - 1 === 1 ? "" : "s"} at best` : "Next word can be the goal!", lcx, y + 1, { size: 15, color: "rgba(255,246,228,.8)", weight: 700 });
            return;
          }
          if (row.kind === "more") { text(g, `⋮  ${row.n} more  ⋮`, lcx, y, { size: 16, color: "rgba(255,246,228,.6)", weight: 700 }); return; }
          // plank
          g.fillStyle = WOOD2; rr(g, railX1 - 4, y + ts / 2 - 2, railX2 - railX1 + 8, 10, 4).fill();
          if (row.kind === "goal") {
            const glow = 0.5 + 0.5 * Math.sin(t * 3);
            g.fillStyle = `rgba(255,212,59,${0.12 + glow * 0.12 + (done ? 0.2 : 0)})`; rr(g, railX1 - 14, y - ts / 2 - 10, railX2 - railX1 + 28, ts + 20, 16).fill();
            drawTiles(g, row.word, lcx, y, { fill: GOLD, kind: "goal" });
            text(g, "GOAL", railX1 - 16, y, { size: 13, color: GOLD, weight: 800, align: "right" });
          } else if (row.kind === "input") {
            const sx = shake > 0 ? Math.sin(shake * 60) * 10 * shake : 0;
            g.fillStyle = "rgba(255,212,59,.10)"; rr(g, railX1 - 14 + sx, y - ts / 2 - 8, railX2 - railX1 + 28, ts + 16, 14).fill();
            drawTiles(g, st.inp, lcx + sx, y, { ghost: true, ghostWord: st.chain.at(-1), caret: true, fill: "#fffbe9" });
          } else {
            const prev = row.i > 0 ? st.chain[row.i - 1] : null;
            drawTiles(g, row.word, lcx, y, { changed: prev ? changedAt(prev, row.word) : -1, fill: row.kind === "start" ? "#d8f5e3" : CREAM });
            if (row.kind === "start") text(g, "START", railX1 - 16, y, { size: 13, color: "#9be3b8", weight: 800, align: "right" });
          }
        });
        // climber next to the newest rung (or on the goal)
        const targetY = done ? rungY(0) : rungY(list.findIndex((r) => r.kind === "rung" || r.kind === "start"));
        climbY = climbY == null ? targetY : lerp(climbY, targetY, 0.15);
        drawClimber(g, railX2 + 40, climbY, t);
        fx.draw(g);

        // header info
        const infoY = wide ? 60 : L.bottom + 34;
        const cx = wide ? L.kx : W / 2;
        if (wide) {
          text(g, `${pz.start}  →  ${pz.goal}`, cx, 46, { size: 30, color: CREAM, weight: 800 });
          text(g, `Par ${pz.par} · ${N}-letter words · ${DIFFS[ctx.diff]?.name || ""}${ctx.daily ? " · Daily" : ""}`, cx, 84, { size: 16, color: "rgba(255,246,228,.6)", weight: 600 });
        }
        if (msg) {
          g.globalAlpha = clamp(msgT * 3, 0, 1);
          g.font = "700 18px system-ui, sans-serif";
          const mw = Math.min(g.measureText(msg).width + 36, (wide ? W - L.lw : W) - 30);
          const my = wide ? 122 : infoY;
          g.fillStyle = msgGood ? "rgba(43,182,115,.25)" : "rgba(229,72,77,.28)"; rr(g, cx - mw / 2, my - 19, mw, 38, 19).fill();
          text(g, msg, cx, my + 1, { size: 18, color: "#fff", weight: 700 });
          g.globalAlpha = 1;
        } else if (!wide) text(g, `Par ${pz.par} · ${pz.start} → ${pz.goal}`, cx, infoY, { size: 17, color: "rgba(255,246,228,.6)", weight: 700 });

        // keyboard + buttons
        if (!done) {
          for (const b of targets()) {
            const k = flash[b.ch] > 0 ? 1 + flash[b.ch] * 0.15 : 1;
            g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(k, k);
            const goalLetter = b.ch && pz.goal.includes(b.ch);
            g.fillStyle = b.main ? GOLD : b.id === "hint" ? "rgba(77,171,247,.30)" : "rgba(255,246,228,.13)";
            rr(g, -b.w / 2, -b.h / 2, b.w, b.h, 12).fill();
            const label = b.label || (b.id === "del" ? "⌫ Delete" : b.ch);
            text(g, label, 0, 1, { size: b.label || b.id === "del" ? 20 * big : 27 * big, color: b.main ? INK : CREAM, weight: 800 });
            if (goalLetter) circle(g, b.w / 2 - 9, -b.h / 2 + 9, 3.2, GOLD);
            g.restore();
            if (focus.visible && focus.id === b.id) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 15).stroke(); }
          }
        } else {
          const cy = wide ? H / 2 : L.kbY + 140;
          text(g, steps() <= pz.par ? "★ Par climb! ★" : "Top of the ladder!", cx, cy - 20, { size: 34, color: GOLD, weight: 900 });
          text(g, `${steps()} steps · par ${pz.par}`, cx, cy + 26, { size: 20, color: CREAM, weight: 700 });
        }
      },
    };
  },
};
