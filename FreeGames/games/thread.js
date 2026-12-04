// Common Thread — sixteen words, four hidden links. Pick four that share a thread.
import { generate, evaluate, shareRows, LIVES } from "../logic/thread.js";
import { rr, text, circle, focusRing, particles, ease, clamp, TAU } from "../lib/draw.js";

const BG = "#16132a", INK = "#efeaff", MUTED = "#9a93bd", TILE = "#2a2550", TILE_SEL = "#f1ecff";
const TIER_SLOT = [3, 2, 1, 4]; // tier 1..4 → ctx.pal.series index

function lum(hex) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export default {
  size: (aspect) => (aspect > 1.15 ? [1000, 660] : [600, Math.round(clamp(600 / aspect, 860, 1320))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let st = saved && saved.groups ? saved : (() => { const p = generate(ctx.rng); return { groups: p.groups, tiles: p.tiles, solved: [], mistakes: 0, guesses: [], history: [], sel: [] }; })();
    const tierCol = (t) => ctx.pal.series[TIER_SLOT[t - 1]];
    const fx = particles(ctx.lowFx ? 40 : 240);

    // Layout
    const GX = wide ? 120 : 20, GW = wide ? 760 : 560, GAP = 10;
    const TW = (GW - 3 * GAP) / 4, TH = wide ? 92 : 108;
    const GY = wide ? 92 : Math.max(130, Math.round((H - (4 * (TH + GAP) + 150)) / 2));
    const rowY = (r) => GY + r * (TH + GAP);
    const LIVES_Y = rowY(4) + 18;
    const BY = LIVES_Y + 34, BH = 62;
    const btns = [["shuffle", "Shuffle"], ["deselect", "Deselect"], ["submit", "Submit"]].map(([k, l], i) => {
      const bw = wide ? 200 : 176, total = 3 * bw + 2 * 14;
      return { k, l, x: W / 2 - total / 2 + i * (bw + 14), y: BY, w: bw, h: BH };
    });

    // Animated tile positions
    const pos = {};
    const target = () => {
      const free = st.tiles.filter((w) => !st.solved.some((id) => st.groups.find((g) => g.id === id).words.includes(w)));
      const out = {};
      free.forEach((w, i) => { const r = st.solved.length + Math.floor(i / 4), c = i % 4; out[w] = { x: GX + c * (TW + GAP), y: rowY(r) }; });
      return { free, out };
    };
    { const { out } = target(); for (const w in out) pos[w] = { ...out[w] }; }
    const bars = st.solved.map((id) => ({ id, t: 1 }));
    let cursor = { r: st.solved.length, c: 0 }, cursorOn = false, shake = 0, msg = st.solved.length || st.mistakes ? "" : "Find four groups of four. Select four words, then Submit.", msgT = 6, done = false, pulse = 0;

    const hud = () => ctx.hud({ Groups: `${st.solved.length}/4`, Mistakes: st.mistakes });
    hud();
    const say = (m, t = 2.2) => { msg = m; msgT = t; if (ctx.announce) ctx.announce(m); };

    const freeWords = () => target().free;
    const rowsLeft = () => 4 - st.solved.length;
    function toggle(w) {
      if (done) return;
      const i = st.sel.indexOf(w);
      if (i >= 0) { st.sel.splice(i, 1); ctx.sfx("click", { pitch: 0.8 }); }
      else if (st.sel.length < 4) { st.sel.push(w); ctx.sfx("click"); ctx.haptic("tap"); }
      else { say("Four at most: deselect one first"); ctx.sfx("error"); }
      ctx.save();
    }
    function shuffle() {
      if (done) return;
      const free = freeWords();
      const solvedWords = st.tiles.filter((w) => !free.includes(w));
      st.tiles = solvedWords.concat(ctx.rng.shuffle(free.slice()));
      ctx.sfx("whoosh"); ctx.save();
    }
    function deselect() { if (done || !st.sel.length) return; st.sel = []; ctx.sfx("flip"); ctx.save(); }
    function submit() {
      if (done) return;
      if (st.sel.length < 4) { say("Pick four words first"); ctx.sfx("error"); shake = 0.35; return; }
      const res = evaluate(st.groups, st.sel, st.history);
      if (res.kind === "repeat") { say("You already tried those four"); ctx.sfx("error"); shake = 0.35; return; }
      st.history.push(res.key);
      st.guesses.push(st.sel.slice());
      if (res.kind === "correct") {
        const g = res.group;
        if (!st.solved.length && g.tier === 4) ctx.badge("deep");
        st.solved.push(g.id);
        bars.push({ id: g.id, t: 0 });
        st.sel = [];
        // keep solved words at the front so the grid order stays stable
        st.tiles = st.tiles.filter((w) => !g.words.includes(w));
        st.tiles = st.groups.filter((x) => st.solved.includes(x.id)).flatMap((x) => x.words).concat(st.tiles.filter((w) => !st.groups.some((x) => st.solved.includes(x.id) && x.words.includes(w))));
        ctx.sfx("match"); ctx.haptic("success");
        const y = rowY(st.solved.length - 1) + TH / 2;
        fx.burst(W / 2, y, { n: ctx.lowFx ? 10 : 40, color: [tierCol(g.tier), "#fff"], speed: 260, life: 0.8, size: 5 });
        say(["Nice!", "Got it!", "Great thread!", "Brilliant!"][st.solved.length - 1] || "Nice!", 1.5);
        cursor = { r: Math.min(st.solved.length, 3), c: 0 };
        if (st.solved.length === 4) win();
      } else {
        st.mistakes++;
        shake = 0.5;
        ctx.sfx("error"); ctx.haptic("error");
        say(res.kind === "one" ? "One away!" : "Not quite", 2);
        if (st.mistakes >= LIVES) lose();
      }
      hud(); ctx.save();
    }
    function detailText() {
      return `${st.mistakes} mistake${st.mistakes === 1 ? "" : "s"} · ${shareRows(st.groups, st.guesses)}`;
    }
    function win() {
      done = true;
      if (st.mistakes === 0) ctx.badge("flawless");
      ctx.later(() => ctx.end({ won: true, score: st.mistakes, title: st.mistakes === 0 ? "Flawless!" : "All threads found!", detail: detailText() }), 1400);
    }
    function lose() {
      done = true; st.sel = [];
      say("Out of mistakes. Here are the threads.", 9);
      const rest = st.groups.filter((g) => !st.solved.includes(g.id)).sort((a, b) => a.tier - b.tier);
      rest.forEach((g, i) => ctx.later(() => {
        st.solved.push(g.id); bars.push({ id: g.id, t: 0, lost: true });
        st.tiles = st.groups.filter((x) => st.solved.includes(x.id)).flatMap((x) => x.words).concat(st.tiles.filter((w) => !st.groups.some((x) => st.solved.includes(x.id) && x.words.includes(w))));
        ctx.sfx("flip");
      }, 700 + i * 800));
      ctx.later(() => ctx.end({ won: false, score: st.mistakes, title: "Threads tangled", detail: detailText() }), 900 + rest.length * 800 + 900);
    }

    const tileAt = (x, y) => {
      for (const w of freeWords()) { const p = target().out[w]; if (x >= p.x && x <= p.x + TW && y >= p.y && y <= p.y + TH) return w; }
      return null;
    };
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const press = (b) => (b.k === "shuffle" ? shuffle() : b.k === "deselect" ? deselect() : submit());

    function fitText(g, s, maxW, size) {
      g.font = `800 ${size}px system-ui, sans-serif`;
      while (size > 11 && g.measureText(s).width > maxW) { size -= 1; g.font = `800 ${size}px system-ui, sans-serif`; }
      return size;
    }

    return {
      get animating() { return true; },
      get dbg() { return { st, cursor, free: freeWords(), btns, rowsLeft: rowsLeft(), rect: (w) => target().out[w], TW, TH }; },
      update(dt) {
        pulse += dt;
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        for (const b of bars) b.t = Math.min(1, b.t + dt * 2.2);
        const { out } = target();
        for (const w in out) { const p = pos[w] || (pos[w] = { ...out[w] }); const k = Math.min(1, dt * 12); p.x += (out[w].x - p.x) * k; p.y += (out[w].y - p.y) * k; }
        fx.update(dt);
        if (cursor.r < st.solved.length) cursor.r = Math.min(st.solved.length, 3);
      },
      button(b, p, repeat) {
        const rl = rowsLeft(), free = freeWords();
        if (["up", "down", "left", "right"].includes(b)) {
          cursorOn = true;
          const rows = rl + 1; // free rows + button row
          let r = cursor.r - st.solved.length;
          if (r < 0) r = 0;
          if (b === "up") r = (r + rows - 1) % rows;
          if (b === "down") r = (r + 1) % rows;
          const cols = r === rl ? 3 : 4;
          if (b === "left") cursor.c = (cursor.c + cols - 1) % cols;
          if (b === "right") cursor.c = (cursor.c + 1) % cols;
          cursor.r = r + st.solved.length;
          cursor.c = Math.min(cursor.c, cols - 1);
          ctx.sfx("tick");
          return;
        }
        if (b === "a" && !repeat) {
          cursorOn = true;
          const r = cursor.r - st.solved.length;
          if (r >= rl) press(btns[cursor.c]);
          else { const w = free[r * 4 + cursor.c]; if (w) toggle(w); }
        } else if (b === "b" && !repeat) deselect();
        else if (b === "c" && !repeat) submit();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.key === "Enter" && st.sel.length === 4 && !cursorOn) { submit(); return true; }
        if (e.key === "Backspace" || e.key === "Delete") { deselect(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        cursorOn = false;
        const b = btnAt(x, y);
        if (b) { press(b); return; }
        const w = tileAt(x, y);
        if (w) toggle(w);
      },
      serialize: () => st,
      draw(g) {
        g.fillStyle = BG; g.fillRect(0, 0, W, H);
        const gr = g.createRadialGradient(W / 2, H * 0.35, 30, W / 2, H * 0.35, Math.max(W, H) * 0.7);
        gr.addColorStop(0, "rgba(140,110,255,.16)"); gr.addColorStop(1, "rgba(140,110,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        // faint thread lines in the background
        g.strokeStyle = "rgba(190,170,255,.06)"; g.lineWidth = 2;
        for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, H * (0.15 + i * 0.2)); g.bezierCurveTo(W * 0.3, H * (0.05 + i * 0.2) + Math.sin(pulse * 0.4 + i) * 20, W * 0.7, H * (0.3 + i * 0.2), W, H * (0.12 + i * 0.2)); g.stroke(); }

        // header
        const headY = GY - (wide ? 44 : 60);
        if (msg) text(g, msg, W / 2, headY, { size: wide ? 22 : 21, color: msg === "One away!" ? ctx.pal.warn : INK, weight: 800 });
        else text(g, "Create four groups of four", W / 2, headY, { size: wide ? 20 : 19, color: MUTED, weight: 700 });

        // solved bars
        bars.forEach((b, i) => {
          const grp = st.groups.find((x) => x.id === b.id);
          const col = tierCol(grp.tier), dark = lum(col) > 0.35;
          const k = ease.back(b.t), y = rowY(i);
          g.save();
          g.translate(W / 2, y + TH / 2); g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); g.globalAlpha = Math.min(1, b.t * 2);
          g.fillStyle = col; rr(g, -GW / 2, -TH / 2, GW, TH, 14).fill();
          g.fillStyle = "rgba(255,255,255,.12)"; rr(g, -GW / 2 + 6, -TH / 2 + 4, GW - 12, TH * 0.18, 8).fill();
          const tc = dark ? "#1b1630" : "#ffffff";
          // tier badge (number so colour isn't the only cue)
          circle(g, -GW / 2 + 34, 0, 19, dark ? "rgba(0,0,0,.18)" : "rgba(255,255,255,.22)");
          text(g, String(grp.tier), -GW / 2 + 34, 1, { size: 20, color: tc, weight: 900 });
          const name = grp.name.toUpperCase();
          const ns = fitText(g, name, GW - 110, wide ? 24 : 22);
          text(g, name, 10, -14, { size: ns, color: tc, weight: 900 });
          const ws = grp.words.join(", ");
          const wsz = fitText(g, ws, GW - 110, wide ? 19 : 18);
          text(g, ws, 10, 16, { size: wsz, color: tc, weight: 600 });
          if (b.lost) { g.globalAlpha = 0.25; g.fillStyle = "#000"; rr(g, -GW / 2, -TH / 2, GW, TH, 14).fill(); }
          g.restore();
        });

        // tiles
        const free = freeWords();
        const dx = shake > 0 ? Math.sin(shake * 55) * 9 * (shake / 0.5) : 0;
        free.forEach((w, i) => {
          const p = pos[w]; if (!p) return;
          const sel = st.sel.includes(w);
          const x = p.x + (sel ? dx : 0), y = p.y;
          g.fillStyle = "rgba(0,0,0,.25)"; rr(g, x + 2, y + 4, TW, TH, 12).fill();
          const tg = g.createLinearGradient(0, y, 0, y + TH);
          if (sel) { tg.addColorStop(0, "#ffffff"); tg.addColorStop(1, "#d9d0ff"); } else { tg.addColorStop(0, "#3a3470"); tg.addColorStop(1, TILE); }
          g.fillStyle = tg; rr(g, x, y, TW, TH, 12).fill();
          g.strokeStyle = sel ? "#ffffff" : "rgba(255,255,255,.08)"; g.lineWidth = 2; rr(g, x, y, TW, TH, 12).stroke();
          const fs = fitText(g, w, TW - 14, wide ? 24 : 22);
          text(g, w, x + TW / 2, y + TH / 2 + 1, { size: fs, color: sel ? "#241c4f" : INK, weight: 800 });
          const r = Math.floor(i / 4) + st.solved.length, c = i % 4;
          if (cursorOn && !done && cursor.r === r && cursor.c === c) focusRing(g, x - 4, y - 4, TW + 8, TH + 8, "#ffd84a", undefined, 14);
        });

        // lives
        text(g, "Mistakes left:", W / 2 - 40, LIVES_Y, { size: 17, color: MUTED, weight: 700, align: "right" });
        for (let i = 0; i < LIVES; i++) {
          const left = i < LIVES - st.mistakes;
          const cx = W / 2 - 20 + i * 30;
          if (left) circle(g, cx, LIVES_Y, 9, "#c9bcff");
          else { g.strokeStyle = "rgba(201,188,255,.35)"; g.lineWidth = 2; g.beginPath(); g.arc(cx, LIVES_Y, 8, 0, TAU); g.stroke(); }
        }

        // buttons
        btns.forEach((b, i) => {
          const enabled = !done && (b.k !== "submit" || st.sel.length === 4) && (b.k !== "deselect" || st.sel.length > 0);
          const primary = b.k === "submit" && enabled;
          g.fillStyle = primary ? "#efeaff" : "rgba(255,255,255,.06)";
          rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          g.strokeStyle = enabled ? "rgba(239,234,255,.8)" : "rgba(239,234,255,.2)"; g.lineWidth = 2;
          rr(g, b.x, b.y, b.w, b.h, b.h / 2).stroke();
          text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 20, color: primary ? "#241c4f" : enabled ? INK : "rgba(239,234,255,.35)", weight: 800 });
          if (cursorOn && !done && cursor.r - st.solved.length === rowsLeft() && cursor.c === i) focusRing(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, "#ffd84a", undefined, b.h / 2 + 5);
        });
        if (!wide) text(g, ctx.daily ? "Daily puzzle: the same for everyone today" : "Practice puzzle", W / 2, BY + BH + 40, { size: 15, color: "rgba(154,147,189,.7)", weight: 600 });
        fx.draw(g);
      },
    };
  },
};
