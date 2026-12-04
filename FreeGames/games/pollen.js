// Pollen — a seven-letter word hive. Spell words of 4+ letters from the hive;
// every word needs the golden centre letter. Use all seven for a Full Bloom.
import { makeHive, hiveFrom, check, scoreWord, rankOf, rankPoints, RANKS, REASONS, totalScore } from "../logic/pollen.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU } from "../lib/draw.js";

const GOLD = "#f5b301", AMBER = "#c77d02", CREAM = "#fff3cf", INK = "#3b2304", DEEP = "#160c02";
const S3 = Math.sqrt(3);

function hexPath(g, x, y, r, rot = 0) {
  const pts = [];
  for (let i = 0; i < 6; i++) { const a = rot + (i * TAU) / 6; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  const k = r * 0.2;
  g.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[5], pts[0]);
  g.moveTo(m0[0], m0[1]);
  for (let i = 0; i < 6; i++) { const p = pts[i], n = pts[(i + 1) % 6], m = mid(p, n); g.arcTo(p[0], p[1], m[0], m[1], k); }
  g.closePath();
  return g;
}

export default {
  size: (aspect) => (aspect > 1.15 ? [1000, 640] : [600, Math.round(clamp(600 / aspect, 840, 1300))]),
  touch: "none",
  textInput: true,
  create(ctx, saved) {
    const hive = saved?.centre ? hiveFrom(saved.centre, saved.outer) : makeHive(ctx.rng);
    let outer = hive.outer.slice();
    let found = saved?.found ? saved.found.filter((w) => hive.answers.includes(w)) : [];
    let input = "", msg = "", msgGood = true, msgT = 0, shake = 0, done = false, finishArm = 0, shufT = -1, pendingOrder = null;
    let score = totalScore(found, hive.letters), rank = rankOf(score, hive.max);
    const pts = rankPoints(hive.max);
    const fx = particles(ctx.lowFx ? 60 : 260);
    const floats = [];
    const pulse = new Array(7).fill(0); // per-hex press animation
    let lastFound = null, lastFoundT = 0;
    const big = ctx.bigUI ? 1.08 : 1;

    /* ----------------------------------------------------------- layout */
    const wide = ctx.W > ctx.H;
    const L = {};
    if (wide) {
      Object.assign(L, { bar: { x: 30, y: 22, w: 520 }, inputY: 150, msgY: 196, hx: 290, hy: 374, R: 58 * big, btnY: 560, btnCx: 290 });
      L.panel = { x: 590, y: 22, w: 386, h: 596 };
    } else {
      const H = ctx.H;
      Object.assign(L, { bar: { x: 30, y: 22, w: 540 }, inputY: 150, msgY: 196, hx: 300, hy: 410, R: 70 * Math.min(big, 1.04), btnY: 640, btnCx: 300 });
      L.panel = { x: 24, y: 730, w: 552, h: H - 730 - 20 };
    }
    const D = S3 * L.R + 8; // centre-to-centre distance
    const slots = [[L.hx, L.hy]];
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * TAU) / 6; slots.push([L.hx + Math.cos(a) * D, L.hy + Math.sin(a) * D]); }
    const bw = wide ? 150 : 160, bh = 66, bg = 14;
    const btns = [["del", "Delete"], ["shuf", "Shuffle"], ["ent", "Enter"]].map(([id, label], i) => ({ id, label, x: L.btnCx - (3 * bw + 2 * bg) / 2 + i * (bw + bg), y: L.btnY, w: bw, h: bh }));
    if (ctx.lefty) btns.reverse().forEach((b, i) => { b.x = L.btnCx - (3 * bw + 2 * bg) / 2 + i * (bw + bg); });
    const finBtn = wide ? { id: "fin", label: "Finish", x: L.panel.x + L.panel.w - 132, y: L.panel.y + L.panel.h - 64, w: 116, h: 50 }
      : { id: "fin", label: "Finish", x: ctx.W - 24 - 124, y: L.panel.y + 10, w: 124, h: 56 };
    // focusable items for D-pad navigation
    const items = () => [
      ...slots.map(([x, y], i) => ({ id: "h" + i, x, y })),
      ...btns.map((b) => ({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 })),
      { id: "fin", x: finBtn.x + finBtn.w / 2, y: finBtn.y + finBtn.h / 2 },
    ];
    const focus = { id: "h0", visible: !!ctx.tv };

    const letterAt = (i) => (i === 0 ? hive.centre : outer[i - 1]);
    const hud = () => ctx.hud({ Score: score, Words: `${found.length}/${hive.answers.length}`, ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    const say = (m, good = true, t = 1.8) => { msg = m; msgGood = good; msgT = t; };
    hud();
    if (!found.length) say(ctx.daily ? "Today's hive: the same for everyone" : "Make words that use the gold centre letter", true, 4);

    /* ----------------------------------------------------------- actions */
    function typeLetter(ch) {
      if (done) return;
      ch = ch.toUpperCase();
      if (!hive.letters.includes(ch)) { shake = 0.3; ctx.sfx("error"); ctx.haptic("error"); say(`${ch} isn't in this hive`, false, 1.2); return; }
      if (input.length >= 14) return;
      input += ch;
      const i = ch === hive.centre ? 0 : outer.indexOf(ch) + 1;
      pulse[i] = 1;
      ctx.sfx("click", { pitch: ch === hive.centre ? 1.25 : 0.9 + i * 0.04 });
      ctx.haptic("tap");
    }
    function del() { if (done || !input) return; input = input.slice(0, -1); ctx.sfx("click", { pitch: 0.7 }); }
    function shuffle() {
      if (done || shufT >= 0) return;
      let o;
      do { o = outer.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } } while (o.join("") === outer.join(""));
      pendingOrder = o; shufT = 0; ctx.sfx("whoosh");
    }
    function submit() {
      if (done) return;
      if (!input) { say("Tap letters to spell a word", false, 1.4); return; }
      const r = check(input, hive, found);
      if (!r.ok) { shake = 0.4; ctx.sfx("error"); ctx.haptic("error"); say(REASONS[r.reason], false); input = r.reason === "found" ? "" : input; if (r.reason !== "found") ctx.later(() => { if (!done) input = ""; ctx.dirty(); }, 650); return; }
      const word = input; input = "";
      found.push(word); found.sort();
      lastFound = word; lastFoundT = 1.4;
      score += r.points;
      const before = rank; rank = rankOf(score, hive.max);
      floats.push({ s: "+" + r.points, t: 0, x: wide ? L.hx : ctx.W / 2, y: L.inputY + 4 });
      const n = ctx.lowFx ? 10 : r.bloom ? 70 : 22;
      fx.burst(L.hx, L.inputY, { n, color: [GOLD, "#ffe48a", "#fff7dc", "#ffcf40"], speed: r.bloom ? 320 : 180, life: r.bloom ? 1.2 : 0.7, size: 5, gravity: 220 });
      if (r.bloom) { say("Full Bloom! +" + r.points, true, 2.4); ctx.sfx("combo"); ctx.haptic("success"); ctx.badge("bloom"); }
      else { say(word.length >= 7 ? "Magnificent!" : word.length >= 6 ? "Lovely!" : word.length === 5 ? "Nice!" : "Good!", true, 1.3); ctx.sfx("coin", { pitch: 0.9 + Math.min(word.length, 9) * 0.04 }); }
      if (word.length >= 8) ctx.badge("long");
      if (rank > before) {
        ctx.later(() => { say(`New rank: ${RANKS[rank].name}`, true, 2.2); ctx.sfx("power"); }, r.bloom ? 900 : 450);
        if (rank >= 7) ctx.badge("busy");
      }
      hud(); ctx.save();
      if (found.length === hive.answers.length) { ctx.badge("golden"); finish(true); }
    }
    function finish(all = false) {
      if (done) return;
      if (!all && finishArm <= 0) { finishArm = 3; say("Tap Finish again to end this hive", true, 3); ctx.sfx("select"); return; }
      done = true; input = "";
      if (rank === RANKS.length - 1) ctx.badge("golden");
      const missed = hive.answers.filter((w) => !found.includes(w));
      const bloomsMissed = hive.blooms.filter((w) => !found.includes(w));
      const detail = `${found.length} of ${hive.answers.length} words · ${score} of ${hive.max} points` + (bloomsMissed.length ? ` · Full Bloom: ${bloomsMissed.join(", ")}` : "") + (missed.length && missed.length <= 6 ? ` · Missed: ${missed.filter((w) => !bloomsMissed.includes(w)).join(", ")}` : "");
      if (!ctx.lowFx) for (let i = 0; i < 6; i++) fx.burst(L.hx + (Math.random() - 0.5) * 300, L.hy + (Math.random() - 0.5) * 300, { n: 18, color: [GOLD, "#fff7dc"], speed: 200, life: 1, size: 5 });
      ctx.later(() => ctx.end({ won: rank >= 7 ? true : undefined, score, title: all ? "Golden Hive!" : RANKS[rank].name, detail }), all ? 1500 : 700);
    }
    function activate(id) {
      if (id[0] === "h") typeLetter(letterAt(Number(id.slice(1))));
      else if (id === "del") del();
      else if (id === "shuf") shuffle();
      else if (id === "ent") submit();
      else if (id === "fin") finish();
    }
    // Nearest item roughly in that direction (cost = distance / cos²; within ~70°). Ties keep list order (centre first).
    function navTarget(fromId, dir) {
      const list = items(), cur = list.find((it) => it.id === fromId) || list[0];
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      let best = null, bc = 1e9;
      for (const it of list) {
        if (it.id === cur.id) continue;
        const vx = it.x - cur.x, vy = it.y - cur.y, along = vx * dx + vy * dy, dist = Math.hypot(vx, vy);
        if (along < 12 || along / dist < 0.34) continue;
        const cost = (dist * dist * dist) / (along * along);
        if (cost < bc - 0.5) { bc = cost; best = it; }
      }
      return best ? best.id : null;
    }
    function nav(dir) {
      focus.visible = true;
      const id = navTarget(focus.id, dir);
      if (id) { focus.id = id; ctx.sfx("tick"); }
    }
    const inRect = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

    /* -------------------------------------------------------- background */
    const bgc = document.createElement("canvas");
    bgc.width = ctx.W; bgc.height = ctx.H;
    {
      const b = bgc.getContext("2d");
      const gr = b.createRadialGradient(L.hx, L.hy, 40, L.hx, L.hy, Math.max(ctx.W, ctx.H));
      gr.addColorStop(0, "#4a2d06"); gr.addColorStop(0.55, "#24160a"); gr.addColorStop(1, DEEP);
      b.fillStyle = gr; b.fillRect(0, 0, ctx.W, ctx.H);
      b.strokeStyle = "rgba(255,200,80,.05)"; b.lineWidth = 1.5;
      const r = 26, w = r * 1.5, hgt = r * S3;
      for (let cx = 0, col = 0; cx < ctx.W + r; cx += w, col++) for (let cy = (col % 2) * hgt / 2; cy < ctx.H + hgt; cy += hgt) { hexPath(b, cx, cy, r - 2); b.stroke(); }
    }

    // A friendly bee that buzzes around the hive.
    function drawBee(g, t) {
      const ax = D + L.R + 40, ay = (D + L.R + 24) * 0.92;
      const p = (tt) => [L.hx + Math.cos(tt * 0.6) * ax, L.hy + Math.sin(tt * 0.6) * ay + Math.sin(tt * 1.7) * 12];
      const [x, y] = p(t), [x2, y2] = p(t + 0.02);
      const dir = x2 >= x ? 1 : -1;
      g.save(); g.translate(x, y + Math.sin(t * 9) * 3); g.scale(dir * big, big);
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(0, 26, 12, 4, 0, 0, TAU); g.fill();
      const flap = Math.abs(Math.sin(t * 40));
      g.fillStyle = "rgba(220,240,255,.75)";
      g.beginPath(); g.ellipse(-3, -10, 7, 11 * (0.5 + flap * 0.5), -0.4, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(5, -10, 6, 10 * (0.5 + flap * 0.5), 0.4, 0, TAU); g.fill();
      g.fillStyle = "#ffcc1f"; g.beginPath(); g.ellipse(0, 0, 15, 11, 0, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.ellipse(0, 0, 15, 11, 0, 0, TAU); g.clip();
      g.fillStyle = "#2b1a05"; g.fillRect(-7, -12, 5, 24); g.fillRect(2, -12, 5, 24); g.restore();
      g.fillStyle = "#2b1a05"; g.beginPath(); g.moveTo(-15, 0); g.lineTo(-21, -2); g.lineTo(-15, 3); g.fill();
      circle(g, 11, -3, 2.4, "#2b1a05"); circle(g, 11.6, -3.6, 0.8, "#fff");
      g.strokeStyle = "#2b1a05"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(10, -9); g.quadraticCurveTo(13, -16, 17, -15); g.stroke();
      g.restore();
    }

    return {
      get animating() { return true; },
      get focusInfo() { return { id: focus.id, visible: focus.visible, items: items(), navTarget }; },
      update(dt) {
        fx.update(dt);
        for (let i = 0; i < 7; i++) pulse[i] = Math.max(0, pulse[i] - dt * 4);
        for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += dt; if (floats[i].t > 1.1) floats.splice(i, 1); }
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        if (finishArm > 0) finishArm -= dt;
        if (lastFoundT > 0) lastFoundT -= dt;
        if (shufT >= 0) {
          const before = shufT; shufT += dt;
          if (before < 0.18 && shufT >= 0.18 && pendingOrder) { outer = pendingOrder; pendingOrder = null; }
          if (shufT >= 0.36) shufT = -1;
        }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) nav(b);
        else if (b === "a" && !repeat) { if (!focus.visible) { focus.visible = true; return; } activate(focus.id); }
        else if (b === "b") del();
        else if (b === "c" && !repeat) shuffle();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (/^[a-zA-Z]$/.test(e.key)) { focus.visible = false; typeLetter(e.key); return true; }
        if (e.key === "Backspace" || e.key === "Delete") { del(); return true; }
        if (e.key === "Enter") { if (focus.visible) activate(focus.id); else submit(); return true; }
        if (e.key === " ") { if (focus.visible) activate(focus.id); else shuffle(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        for (let i = 0; i < 7; i++) if (Math.hypot(x - slots[i][0], y - slots[i][1]) < L.R * 0.95) { focus.visible = false; focus.id = "h" + i; activate("h" + i); return; }
        for (const b of [...btns, finBtn]) if (inRect(b, x, y)) { focus.visible = false; focus.id = b.id; activate(b.id); return; }
      },
      serialize: () => ({ centre: hive.centre, outer, found }),
      draw(g) {
        const t = performance.now() / 1000;
        g.drawImage(bgc, 0, 0);
        drawBee(g, t);

        /* rank ladder */
        const B = L.bar, last = RANKS.length - 1;
        text(g, RANKS[rank].name, B.x, B.y + 16, { size: 24, align: "left", color: "#ffe9a8", weight: 800 });
        const next = rank < last ? `${pts[rank + 1] - score} to ${RANKS[rank + 1].name}` : "Every word found!";
        text(g, `${score} pts · ${next}`, B.x + B.w, B.y + 16, { size: 15, align: "right", color: "rgba(255,233,168,.7)", weight: 600 });
        const ly = B.y + 52;
        g.strokeStyle = "rgba(255,220,140,.18)"; g.lineWidth = 6; g.lineCap = "round";
        g.beginPath(); g.moveTo(B.x + 8, ly); g.lineTo(B.x + B.w - 8, ly); g.stroke();
        const frac = rank >= last ? 1 : (rank + clamp((score - pts[rank]) / Math.max(1, pts[rank + 1] - pts[rank]), 0, 1)) / last;
        g.strokeStyle = GOLD; g.beginPath(); g.moveTo(B.x + 8, ly); g.lineTo(B.x + 8 + (B.w - 16) * frac, ly); g.stroke();
        for (let i = 0; i <= last; i++) {
          const x = B.x + 8 + ((B.w - 16) * i) / last, on = i <= rank;
          hexPath(g, x, ly, i === rank ? 11 : 7.5, 0);
          g.fillStyle = on ? (i === rank ? "#ffd84a" : AMBER) : "#3a2a12"; g.fill();
          if (i === rank) { g.strokeStyle = "#fff3cf"; g.lineWidth = 2; g.stroke(); }
        }

        /* input word */
        const dx = shake > 0 ? Math.sin(shake * 70) * 10 * shake : 0;
        g.save(); g.translate(dx, 0);
        const shown = input || (lastFoundT > 0 && lastFound ? lastFound : "");
        const fs = clamp(Math.floor((wide ? 480 : 520) / Math.max(6, shown.length) / 0.62), 26, 46);
        g.font = `800 ${fs}px system-ui, sans-serif`;
        const tw = g.measureText(shown).width;
        let cx = L.hx - tw / 2;
        g.globalAlpha = input ? 1 : clamp(lastFoundT, 0, 1);
        for (const ch of shown) {
          const w = g.measureText(ch).width;
          text(g, ch, cx + w / 2, L.inputY, { size: fs, color: !input ? "#ffe48a" : ch === hive.centre ? GOLD : CREAM, weight: 800 });
          cx += w;
        }
        g.globalAlpha = 1;
        if (!done && !(lastFoundT > 0 && !input)) { const on = Math.sin(t * 6) > 0; if (on) { g.fillStyle = GOLD; g.fillRect(L.hx + tw / 2 + 4, L.inputY - fs * 0.45, 3, fs * 0.9); } }
        g.restore();
        if (!input && !(lastFoundT > 0)) text(g, ctx.tv ? "Pick letters with the arrows and A" : "Type or tap the letters", L.hx, L.inputY, { size: 17, color: "rgba(255,233,168,.32)", weight: 600 });

        /* message pill */
        if (msg) {
          g.font = "700 17px system-ui, sans-serif";
          const w = g.measureText(msg).width + 34, a = clamp(msgT * 3, 0, 1);
          g.globalAlpha = a;
          g.fillStyle = msgGood ? "rgba(245,179,1,.92)" : "rgba(60,32,20,.95)";
          rr(g, L.hx - w / 2, L.msgY - 17, w, 34, 17).fill();
          if (!msgGood) { g.strokeStyle = "rgba(255,140,110,.6)"; g.lineWidth = 1.5; rr(g, L.hx - w / 2, L.msgY - 17, w, 34, 17).stroke(); }
          text(g, msg, L.hx, L.msgY + 1, { size: 17, color: msgGood ? INK : "#ffd2c4", weight: 700 });
          g.globalAlpha = 1;
        }

        /* hive */
        const shufK = shufT >= 0 ? Math.abs(1 - shufT / 0.18) : 1;
        for (let i = 0; i < 7; i++) {
          const [x, y] = slots[i], c = i === 0;
          const s = 1 - ease.out(pulse[i]) * 0.1 + (c ? Math.sin(t * 2) * 0.01 : 0);
          g.save(); g.translate(x, y); g.scale(s, s);
          g.fillStyle = "rgba(0,0,0,.35)"; hexPath(g, 0, 6, L.R); g.fill();
          const gr = g.createLinearGradient(0, -L.R, 0, L.R);
          if (c) { gr.addColorStop(0, "#ffd84a"); gr.addColorStop(1, "#e09400"); }
          else { gr.addColorStop(0, "#fff8e2"); gr.addColorStop(1, "#f0d58f"); }
          g.fillStyle = gr; hexPath(g, 0, 0, L.R); g.fill();
          g.strokeStyle = c ? "rgba(255,240,180,.8)" : "rgba(255,255,255,.7)"; g.lineWidth = 2; hexPath(g, 0, 0, L.R - 3); g.stroke();
          g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.ellipse(-L.R * 0.2, -L.R * 0.5, L.R * 0.42, L.R * 0.16, -0.2, 0, TAU); g.fill();
          const k = c ? 1 : shufK;
          if (k > 0.02) { g.save(); g.scale(k, k); text(g, letterAt(i), 0, 3, { size: L.R * 0.78, color: c ? "#3a1f00" : INK, weight: 800 }); g.restore(); }
          g.restore();
          if (focus.visible && focus.id === "h" + i && !done) {
            g.save(); g.strokeStyle = "#fff"; g.lineWidth = 4 + Math.sin(t * 6) * 1.2; g.globalAlpha = 0.8 + Math.sin(t * 6) * 0.2;
            hexPath(g, x, y, L.R + 7); g.stroke(); g.restore();
          }
        }

        /* buttons */
        for (const b of btns) {
          g.fillStyle = b.id === "ent" ? "rgba(245,179,1,.95)" : "rgba(255,233,168,.12)";
          rr(g, b.x, b.y, b.w, b.h, 30).fill();
          if (b.id !== "ent") { g.strokeStyle = "rgba(255,233,168,.35)"; g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, 30).stroke(); }
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 19, color: b.id === "ent" ? INK : "#ffe9a8", weight: 800 });
          if (focus.visible && focus.id === b.id && !done) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 34).stroke(); }
        }

        /* found words panel */
        const P = L.panel;
        g.fillStyle = "rgba(20,11,2,.72)"; rr(g, P.x, P.y, P.w, P.h, 18).fill();
        g.strokeStyle = "rgba(255,200,80,.18)"; g.lineWidth = 1.5; rr(g, P.x, P.y, P.w, P.h, 18).stroke();
        text(g, `Found ${found.length} of ${hive.answers.length}`, P.x + 18, P.y + 32, { size: 18, align: "left", color: "#ffe9a8", weight: 800 });
        if (hive.blooms.length) text(g, `✿ ${hive.blooms.filter((w) => found.includes(w)).length}/${hive.blooms.length} Full Bloom`, P.x + 18, P.y + 56, { size: 13, align: "left", color: "rgba(255,216,74,.75)", weight: 700 });
        const top = P.y + 76, bottom = wide ? finBtn.y - 10 : P.y + P.h - 12, availH = bottom - top;
        let fsz = 18, cols, rows, colW;
        for (fsz of [18, 16, 14, 12]) {
          colW = fsz * 6.4; cols = Math.max(1, Math.floor((P.w - 30) / colW)); rows = Math.floor(availH / (fsz + 9));
          if (cols * rows >= found.length) break;
        }
        colW = (P.w - 30) / cols;
        const cap = cols * rows, list = found.length > cap ? found.slice(0, cap - 1) : found;
        list.forEach((w, i) => {
          const col = Math.floor(i / rows), row = i % rows, x = P.x + 18 + col * colW, y = top + row * (fsz + 9) + fsz / 2;
          const bloom = hive.blooms.includes(w), fresh = w === lastFound && lastFoundT > 0;
          text(g, (bloom ? "✿ " : "") + w[0] + w.slice(1).toLowerCase(), x, y, { size: fsz, align: "left", color: bloom ? "#ffd84a" : fresh ? "#fff" : "rgba(255,243,207,.82)", weight: bloom || fresh ? 800 : 600 });
        });
        if (found.length > cap) text(g, `+${found.length - cap + 1} more`, P.x + 18 + (cols - 1) * colW, top + (rows - 1) * (fsz + 9) + fsz / 2, { size: fsz, align: "left", color: "rgba(255,233,168,.55)" });
        if (!found.length) text(g, "Your words will bloom here", P.x + P.w / 2, top + Math.min(availH / 2, 50), { size: 15, color: "rgba(255,233,168,.35)", weight: 600 });

        /* finish */
        const fb = finBtn, armed = finishArm > 0;
        g.fillStyle = armed ? "rgba(255,120,80,.9)" : "rgba(255,233,168,.12)"; rr(g, fb.x, fb.y, fb.w, fb.h, 25).fill();
        g.strokeStyle = "rgba(255,233,168,.35)"; g.lineWidth = 2; rr(g, fb.x, fb.y, fb.w, fb.h, 25).stroke();
        text(g, armed ? "Sure?" : "Finish", fb.x + fb.w / 2, fb.y + fb.h / 2 + 1, { size: 17, color: armed ? "#fff" : "#ffe9a8", weight: 800 });
        if (focus.visible && focus.id === "fin" && !done) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, fb.x - 4, fb.y - 4, fb.w + 8, fb.h + 8, 29).stroke(); }

        fx.draw(g);
        for (const f of floats) { g.globalAlpha = clamp(1.1 - f.t, 0, 1); text(g, f.s, f.x + 150, f.y - f.t * 30, { size: 26, color: "#ffe48a", weight: 800, shadow: "rgba(0,0,0,.4)" }); }
        g.globalAlpha = 1;
      },
    };
  },
};
