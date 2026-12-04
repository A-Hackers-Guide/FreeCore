// Letter Dash — seven letters, ninety seconds: spell as many words as you can.
// Solo for a high score, or pass the device: everyone gets the same rack in turn.
import { makeRack, rackFrom, check, scoreWord, totalScore, ranking, ROUND_TIME } from "../logic/letterdash.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU } from "../lib/draw.js";

const BG1 = "#3a1606", BG2 = "#160703", TILE = "#fff1dc", INK = "#4a1b00", ORANGE = "#ff8a3d", HOT = "#ffd43b";

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.4, 2)), 640] : [600, Math.round(clamp(600 / aspect, 940, 1300))]),
  touch: "none",
  textInput: true,
  realtime: true,
  create(ctx, saved) {
    const n = ctx.players, multi = n > 1;
    const names = ctx.names.slice(0, n).map((s, i) => (multi ? s : ctx.profile || s || "You"));
    let st = saved;
    if (!st) {
      const r = makeRack(ctx.rng);
      st = { letters: r.letters, found: Array.from({ length: n }, () => []), turn: 0, phase: multi ? "pass" : "count", left: ROUND_TIME, pick: [] };
    }
    if (st.phase === "play") st.phase = "count"; // resuming: give a fresh countdown
    const rack = rackFrom([...st.letters].sort());
    let cd = 3, msg = "", msgGood = true, msgT = 0, shake = 0, ended = false, lastTick = 99, shufT = 0;
    const floats = [], pop = new Array(7).fill(0);
    const fx = particles(ctx.lowFx ? 60 : 240);
    const embers = Array.from({ length: ctx.lowFx ? 8 : 26 }, () => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 1 + Math.random() * 2.2, p: Math.random() * TAU }));
    const P = ctx.pal;
    const pcol = (i) => (i < 4 ? P.players[i] : P.series[i]);

    /* ----------------------------------------------------------- layout */
    const wide = ctx.W > ctx.H;
    const big = ctx.bigUI ? 1.05 : 1;
    const L = wide
      ? { cx: Math.round(ctx.W * 0.31), timerY: 64, wordY: 190, msgY: 262, rackY: 352, btnY: 466, ts: 82 * big, ws: 60, panel: { x: Math.round(ctx.W * 0.62), y: 24, w: Math.round(ctx.W * 0.38) - 24, h: ctx.H - 48 } }
      : { cx: 300, timerY: 44, wordY: 160, msgY: 232, rackY: 318, btnY: 420, ts: 74, ws: 58, panel: { x: 20, y: 516, w: 560, h: ctx.H - 536 } };
    const TG = 8;
    const tileRect = (i) => { const tw = 7 * L.ts + 6 * TG; return { x: L.cx - tw / 2 + i * (L.ts + TG), y: L.rackY - L.ts / 2, w: L.ts, h: L.ts }; };
    const wordRect = (k, len) => { const tw = len * L.ws + (len - 1) * 6; return { x: L.cx - tw / 2 + k * (L.ws + 6), y: L.wordY - L.ws / 2, w: L.ws, h: L.ws }; };
    function targets() {
      if (st.phase === "play") {
        const out = st.letters.map((c, i) => ({ id: "t" + i, ...tileRect(i) }));
        const labels = [["shuf", "Shuffle"], ["clr", "Clear"], ["del", "⌫"], ["ent", "Enter"]];
        const bw = wide ? 140 : 128, g = 12, total = 4 * bw + 3 * g;
        labels.forEach(([id, label], i) => out.push({ id, label, x: L.cx - total / 2 + i * (bw + g), y: L.btnY, w: bw, h: 70, main: id === "ent" }));
        st.pick.forEach((ti, k) => out.push({ id: "w" + k, ...wordRect(k, st.pick.length), word: true }));
        return out;
      }
      if (st.phase === "pass" || st.phase === "between") return [{ id: "ready", label: st.phase === "pass" ? "I'm ready" : st.turn + 1 < n ? "Pass it on" : "See results", x: ctx.W / 2 - 150, y: ctx.H / 2 + 66, w: 300, h: 76, main: true }];
      return [];
    }
    const focus = { id: "t0", visible: !!ctx.tv };
    const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    function navTarget(fromId, dir) {
      const list = targets().filter((b) => !b.word); if (!list.length) return null;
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
    const fixFocus = () => { const list = targets().filter((b) => !b.word); if (list.length && !list.some((b) => b.id === focus.id)) focus.id = list[0].id; };

    /* ------------------------------------------------------------- flow */
    const found = () => st.found[st.turn];
    const score = (i = st.turn) => totalScore(st.found[i]);
    const say = (m, good = true, t = 1.6) => { msg = m; msgGood = good; msgT = t; };
    const hud = () => ctx.hud({ ...(multi ? { Player: names[st.turn] } : {}), Score: score(), Words: found().length, ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    hud();
    fixFocus();

    const cur = () => st.pick.map((i) => st.letters[i]).join("");
    function pickTile(i) {
      if (st.phase !== "play" || st.pick.includes(i) || st.pick.length >= 7) return;
      st.pick.push(i); pop[i] = 1; ctx.sfx("click", { pitch: 0.85 + st.pick.length * 0.07 });
    }
    function typeCh(ch) {
      const i = st.letters.findIndex((c, k) => c === ch && !st.pick.includes(k));
      if (i < 0) { shake = 0.25; ctx.sfx("error", { pitch: 1.3 }); return; }
      pickTile(i);
    }
    function del() { if (st.pick.length) { st.pick.pop(); ctx.sfx("click", { pitch: 0.7 }); } }
    function clearWord() { if (st.pick.length) { st.pick = []; ctx.sfx("whoosh", { pitch: 1.4 }); } }
    function unpick(k) { st.pick.splice(k, 1); ctx.sfx("click", { pitch: 0.75 }); }
    function shuffle() {
      const perm = ctx.rng.shuffle([0, 1, 2, 3, 4, 5, 6]);
      const letters = perm.map((p) => st.letters[p]);
      st.pick = st.pick.map((old) => perm.indexOf(old));
      st.letters = letters; shufT = 0.35; ctx.sfx("card");
    }
    function submit() {
      if (st.phase !== "play") return;
      const w = cur();
      if (!w) return;
      const r = check(w, st.letters, found());
      if (!r.ok) { shake = 0.4; ctx.sfx("error"); ctx.haptic("error"); say(r.reason, false); st.pick = []; return; }
      found().push(w); st.pick = [];
      const seven = w.length === 7;
      floats.push({ s: "+" + r.points, x: L.cx, y: L.wordY - 10, t: 1.2, big: seven });
      if (seven) {
        say("FULL RACK! +20", true, 2.4); ctx.sfx("combo"); ctx.haptic("success"); ctx.badge("seven");
        if (!ctx.lowFx) for (let i = 0; i < 4; i++) fx.burst(L.cx + (i - 1.5) * 90, L.rackY, { n: 20, color: [HOT, ORANGE, "#fff"], speed: 260, life: 1, size: 5, gravity: 140 });
      } else {
        say(["Nice!", "Good one!", "Yes!", "Sharp!", "Keep dashing!"][found().length % 5], true, 1); ctx.sfx("coin", { pitch: 0.9 + w.length * 0.06 });
        if (!ctx.lowFx) fx.burst(L.cx, L.wordY, { n: 8 + w.length * 2, color: [HOT, ORANGE], speed: 150, life: 0.5, size: 4 });
      }
      if (found().length >= 20) ctx.badge("twenty");
      if (score() >= 50) ctx.badge("fifty");
      hud(); ctx.save();
      if (found().length >= rack.answers.length) { say("You found every word!", true, 3); st.left = Math.min(st.left, 0.01); }
    }
    function timeUp() {
      st.pick = []; ctx.sfx("thud"); ctx.haptic("error");
      if (!multi) {
        st.phase = "done"; ctx.save();
        const sc = score(), words = found().length, sevenFound = found().some((w) => w.length === 7);
        ctx.later(() => endGame({ score: sc, title: sevenFound ? "Full rack!" : words >= 15 ? "Speedy speller!" : "Time's up!", detail: `${words} word${words === 1 ? "" : "s"} of ${rack.answers.length} · 7-letter word: ${rack.sevens.join(" / ")}` }), 2200);
      } else { st.phase = "between"; fixFocus(); ctx.save(); }
      hud();
    }
    function ready() {
      if (st.phase === "pass") { st.phase = "count"; cd = 3; ctx.sfx("select"); return; }
      if (st.phase === "between") {
        if (st.turn + 1 < n) { st.turn++; st.left = ROUND_TIME; st.phase = "pass"; ctx.sfx("whoosh"); hud(); ctx.save(); return; }
        st.phase = "final"; ctx.save();
        const rk = ranking(st.found.map((f) => totalScore(f)));
        const top = rk.filter((o) => o.place === 1);
        const title = top.length > 1 ? "It's a tie!" : names[top[0].i] + " wins!";
        const detail = rk.map((o) => `${o.place}. ${names[o.i]} ${o.score}`).join(" · ") + ` · 7-letter word: ${rack.sevens.join(" / ")}`;
        ctx.later(() => endGame({ title, detail }), 1600);
      }
    }
    function endGame(r) { if (ended) return; ended = true; ctx.end(r); }
    function activate(id) {
      if (id === "ready") return ready();
      if (st.phase !== "play") return;
      if (id[0] === "t") return pickTile(+id.slice(1));
      if (id[0] === "w") return unpick(+id.slice(1));
      if (id === "shuf") return shuffle();
      if (id === "clr") return clearWord();
      if (id === "del") return del();
      if (id === "ent") return submit();
    }
    const inRect = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

    /* -------------------------------------------------------------- art */
    function tile(g, b, ch, { used = false, scale = 1, focus: f = false, color = TILE, ink = INK, size } = {}) {
      g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(scale, scale);
      const w = b.w, h = b.h;
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, -w / 2 + 2, -h / 2 + 5, w, h, w * 0.18).fill();
      if (used) { g.fillStyle = "rgba(255,241,220,.12)"; rr(g, -w / 2, -h / 2, w, h, w * 0.18).fill(); }
      else {
        const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
        gr.addColorStop(0, color); gr.addColorStop(1, "#f3cf9e");
        g.fillStyle = gr; rr(g, -w / 2, -h / 2, w, h, w * 0.18).fill();
        g.fillStyle = "rgba(255,255,255,.4)"; rr(g, -w / 2 + 5, -h / 2 + 4, w - 10, h * 0.16, 5).fill();
        text(g, ch, 0, 2, { size: size || w * 0.56, color: ink, weight: 900 });
      }
      g.restore();
      if (f) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(performance.now() / 160); rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, b.w * 0.22).stroke(); }
    }
    function drawTimer(g) {
      const frac = clamp(st.left / ROUND_TIME, 0, 1), w = wide ? ctx.W * 0.52 : 520, x = L.cx - w / 2, y = L.timerY;
      g.fillStyle = "rgba(255,241,220,.12)"; rr(g, x, y - 12, w, 24, 12).fill();
      const hot = st.left < 10;
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, hot ? "#ff4d4f" : ORANGE); gr.addColorStop(1, hot ? "#ff8a3d" : HOT);
      g.fillStyle = gr; if (frac > 0) rr(g, x, y - 12, Math.max(24, w * frac), 24, 12).fill();
      // the fuse spark
      const sx = x + w * frac, t = performance.now() / 1000;
      if (st.phase === "play" && frac > 0) for (let i = 0; i < 5; i++) { const a = t * 9 + i * 1.3; circle(g, sx + Math.cos(a) * 7, y + Math.sin(a) * 7, 2.5, i % 2 ? "#fff" : HOT); }
      text(g, Math.ceil(st.left) + "s", x + w + 34, y + 1, { size: 22, color: hot ? "#ff8787" : "#fff1dc", weight: 800 });
    }
    function drawFound(g) {
      const p = L.panel, list = found();
      g.fillStyle = "rgba(0,0,0,.28)"; rr(g, p.x, p.y, p.w, p.h, 18).fill();
      text(g, `${list.length} word${list.length === 1 ? "" : "s"}`, p.x + 20, p.y + 30, { size: 20, color: "#fff1dc", weight: 800, align: "left" });
      text(g, `${score()} pts`, p.x + p.w - 20, p.y + 30, { size: 22, color: HOT, weight: 900, align: "right" });
      if (multi) text(g, names[st.turn], p.x + p.w / 2, p.y + 30, { size: 17, color: pcol(st.turn), weight: 800 });
      const rowH = 30, colW = wide ? 132 : 138, cols = Math.max(1, Math.floor((p.w - 20) / colW)), rowsN = Math.max(1, Math.floor((p.h - 70) / rowH));
      const cap = cols * rowsN, show = list.slice().sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).slice(0, cap);
      show.forEach((w, k) => {
        const c = Math.floor(k / rowsN), r = k % rowsN, x = p.x + 20 + c * colW, y = p.y + 70 + r * rowH;
        const seven = w.length === 7;
        if (seven) { g.fillStyle = "rgba(255,212,59,.22)"; rr(g, x - 6, y - 13, colW - 10, 26, 8).fill(); }
        text(g, w, x, y, { size: 18, color: seven ? HOT : "#fff1dc", weight: 700, align: "left" });
        text(g, "" + scoreWord(w), x + colW - 22, y, { size: 13, color: "rgba(255,241,220,.5)", weight: 700, align: "right" });
      });
      if (!list.length) text(g, "Your words land here", p.x + p.w / 2, p.y + p.h / 2, { size: 18, color: "rgba(255,241,220,.35)", weight: 600 });
    }
    function card(g, title, lines, col) {
      g.fillStyle = "rgba(10,3,0,.78)"; g.fillRect(0, 0, ctx.W, ctx.H);
      const cw = Math.min(ctx.W - 40, 560), ch = 410, x = ctx.W / 2 - cw / 2, y = ctx.H / 2 - 210;
      g.fillStyle = "#2a1005"; rr(g, x, y, cw, ch, 24).fill();
      g.strokeStyle = col || ORANGE; g.lineWidth = 4; rr(g, x, y, cw, ch, 24).stroke();
      text(g, title, ctx.W / 2, y + 70, { size: title.length > 18 ? 30 : 38, color: col || "#fff1dc", weight: 900 });
      lines.forEach((l, i) => text(g, l, ctx.W / 2, y + 130 + i * 36, { size: 20, color: "rgba(255,241,220,.82)", weight: 600 }));
    }

    return {
      get focusInfo() { return { id: focus.id, visible: focus.visible, targets: targets(), navTarget, phase: st.phase }; },
      debug: { st, rack, submit, typeCh, ready, finishTurn: () => { st.left = 0.01; } },
      update(dt) {
        if (st.phase === "count") { cd -= dt; if (Math.ceil(cd) !== Math.ceil(cd + dt) && cd > 0) ctx.sfx("tick"); if (cd <= 0) { st.phase = "play"; ctx.sfx("power"); fixFocus(); hud(); } }
        else if (st.phase === "play") {
          st.left -= dt;
          const s = Math.ceil(st.left);
          if (s <= 10 && s !== lastTick && s > 0) { lastTick = s; ctx.sfx("tick", { pitch: 1 + (10 - s) * 0.05 }); }
          if (st.left <= 0) { st.left = 0; timeUp(); }
        }
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (shufT > 0) shufT = Math.max(0, shufT - dt);
        for (let i = 0; i < 7; i++) pop[i] = Math.max(0, pop[i] - dt * 4);
        for (let i = floats.length - 1; i >= 0; i--) { floats[i].t -= dt; floats[i].y -= dt * 50; if (floats[i].t <= 0) floats.splice(i, 1); }
        for (const e of embers) { e.y -= e.v * dt; if (e.y < -0.05) { e.y = 1.05; e.x = Math.random(); } }
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) {
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); const id = navTarget(focus.id, b); if (id) { focus.id = id; ctx.sfx("tick"); }
        } else if (b === "a" && !repeat) {
          if (st.phase === "pass" || st.phase === "between") return ready();
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); activate(focus.id);
        } else if (b === "b" && st.phase === "play") del();
        else if (b === "c" && !repeat && st.phase === "play") submit();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        const k = e.key;
        if (st.phase === "pass" || st.phase === "between") { if (k === "Enter" || k === " ") { ready(); return true; } return false; }
        if (st.phase !== "play") return false;
        if (/^[a-zA-Z]$/.test(k)) { focus.visible = false; typeCh(k.toUpperCase()); return true; }
        if (k === "Backspace") { del(); return true; }
        if (k === " ") { shuffle(); return true; }
        if (k === "Enter") { if (focus.visible) activate(focus.id); else submit(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        if (st.phase === "pass") return ready(); // tap anywhere when ready
        const b = targets().find((r) => inRect(r, x, y));
        if (b) { focus.visible = false; focus.id = b.word ? focus.id : b.id; activate(b.id); }
      },
      serialize: () => st,
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bg = g.createRadialGradient(L.cx, L.rackY, 40, L.cx, L.rackY, Math.max(W, H));
        bg.addColorStop(0, BG1); bg.addColorStop(1, BG2);
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const e of embers) { g.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2 + e.p); circle(g, e.x * W, e.y * H, e.r, ORANGE); }
        g.globalAlpha = 1;
        if (st.phase === "pass") {
          card(g, "Pass to " + names[st.turn], ["Same rack for everyone.", `${ROUND_TIME} seconds to find words.`, "Don't let the others peek!"], pcol(st.turn));
          drawButtons(g, t);
          drawScores(g);
          return;
        }
        drawTimer(g);
        // current word
        const sx = shake > 0 ? Math.sin(shake * 60) * 10 * shake : 0;
        const w = cur();
        if (st.phase === "play" || st.phase === "count") {
          if (!w) {
            for (let k = 0; k < 7; k++) { const b = wordRect(k, 7); g.fillStyle = "rgba(255,241,220,.07)"; rr(g, b.x + sx, b.y, b.w, b.h, 10).fill(); }
          } else st.pick.forEach((ti, k) => { const b = wordRect(k, w.length); tile(g, { ...b, x: b.x + sx }, st.letters[ti], { color: "#ffe3b8" }); });
          // rack
          st.letters.forEach((c, i) => {
            const b = tileRect(i);
            const wob = shufT > 0 ? Math.sin((shufT / 0.35) * Math.PI) * (i % 2 ? -18 : 18) : 0;
            tile(g, { ...b, y: b.y + wob }, c, { used: st.pick.includes(i), scale: 1 + pop[i] * 0.12, focus: focus.visible && focus.id === "t" + i && st.phase === "play" });
          });
          drawButtons(g, t);
        }
        if (msg) {
          g.globalAlpha = clamp(msgT * 3, 0, 1);
          text(g, msg, L.cx, L.msgY, { size: 22, color: msgGood ? HOT : "#ff8787", weight: 800 });
          g.globalAlpha = 1;
        }
        for (const f of floats) { g.globalAlpha = clamp(f.t, 0, 1); text(g, f.s, f.x + 150, f.y, { size: f.big ? 40 : 28, color: HOT, weight: 900 }); }
        g.globalAlpha = 1;
        fx.draw(g);
        drawFound(g);
        if (st.phase === "count") {
          g.fillStyle = "rgba(10,3,0,.55)"; g.fillRect(0, 0, W, H);
          const c = Math.max(1, Math.ceil(cd)), k = cd - Math.floor(cd);
          text(g, String(c), W / 2, H / 2 - 40, { size: 120 + k * 40, color: HOT, weight: 900 });
          text(g, multi ? names[st.turn] + ", get set!" : "Get set!", W / 2, H / 2 + 60, { size: 26, color: "#fff1dc", weight: 800 });
        }
        if (st.phase === "between" || st.phase === "final") {
          const sc = score(), nw = found().length;
          if (st.phase === "between") card(g, "Time's up, " + names[st.turn] + "!", [`${sc} point${sc === 1 ? "" : "s"} from ${nw} word${nw === 1 ? "" : "s"}`, st.turn + 1 < n ? `Next up: ${names[st.turn + 1]}` : "Everyone has dashed!", "(Words stay secret until the end)"], pcol(st.turn));
          else card(g, "Final standings", ranking(st.found.map((f) => totalScore(f))).slice(0, 6).map((o) => `${o.place}. ${names[o.i]}: ${o.score} pts`), HOT);
          drawButtons(g, t);
          if (st.phase === "between") drawScores(g);
        }
        if (st.phase === "done") {
          g.fillStyle = "rgba(10,3,0,.6)"; g.fillRect(0, 0, W, H);
          text(g, "Time's up!", W / 2, H / 2 - 30, { size: 54, color: HOT, weight: 900 });
          text(g, `${score()} points · the full-rack word was ${rack.sevens[0]}`, W / 2, H / 2 + 26, { size: 22, color: "#fff1dc", weight: 700 });
        }
      },
    };
    function drawButtons(g, t) {
      for (const b of targets()) {
        if (b.word || b.id[0] === "t") continue;
        g.fillStyle = b.main ? HOT : "rgba(255,241,220,.14)"; rr(g, b.x, b.y, b.w, b.h, 16).fill();
        text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: b.label.length > 1 ? 21 * big : 30, color: b.main ? INK : "#fff1dc", weight: 800 });
        if (b.id === "ready") { g.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 5) * 0.4})`; g.lineWidth = 3; rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 20).stroke(); text(g, ctx.tv ? "Press A" : "Tap / Enter", b.x + b.w / 2, b.y + b.h + 26, { size: 15, color: "rgba(255,241,220,.5)", weight: 600 }); }
        else if (focus.visible && focus.id === b.id) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 19).stroke(); }
      }
    }
    // Who has played so far (scores hidden until the end) — a row of name chips.
    function drawScores(g) {
      const y = ctx.H - 50, cw = Math.min(150, (ctx.W - 40) / n - 8), total = n * cw + (n - 1) * 8;
      for (let i = 0; i < n; i++) {
        const x = ctx.W / 2 - total / 2 + i * (cw + 8), done = i < st.turn || (i === st.turn && st.phase === "between");
        g.fillStyle = i === st.turn ? pcol(i) : "rgba(255,241,220,.12)"; rr(g, x, y - 20, cw, 40, 20).fill();
        g.font = "700 15px system-ui, sans-serif";
        let nm = names[i]; while (nm.length > 3 && g.measureText(nm + (done ? " ✓" : "")).width > cw - 16) nm = nm.slice(0, -1);
        text(g, nm + (done ? " ✓" : ""), x + cw / 2, y + 1, { size: 15, color: i === st.turn ? "#1a0a00" : "#fff1dc", weight: 700 });
      }
    }
  },
};
