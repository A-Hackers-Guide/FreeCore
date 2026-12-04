// Hamlet — grow a village over 30 years. Place buildings on a generated valley,
// chase adjacency bonuses, keep everyone fed and happy, and score at year 30.
import { N, YEARS, RES, TERRAIN, BUILD, TOOLS, newGame, whyNot, build, computeYields, tileYield, previewDelta, refundOf, endYear, scoreParts, score, neighbours } from "../logic/hamlet.js";
import { text, rr, focusRing, particles, circle, alpha, shade, TAU } from "../lib/draw.js";

const RC = { food: "#f2c14e", wood: "#b07a43", stone: "#a9b4c2", coins: "#ffd43b", joy: "#ff8fb1", pop: "#8fd3ff", cap: "#8fd3ff" };
const RN = { food: "Food", wood: "Wood", stone: "Stone", coins: "Coins", joy: "Happiness", pop: "People", cap: "Homes" };
const TOOL_NAME = (t) => (t === "clear" ? "Clear" : BUILD[t].name);

export default {
  size: (aspect) => (aspect > 1.1 ? [Math.round(Math.max(1100, Math.min(1300, 680 * aspect))), 680] : [600, Math.round(Math.max(1010, Math.min(1150, 600 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const s = saved?.s || newGame(Math.floor(ctx.rng() * 2 ** 31));
    const W = ctx.W, H = ctx.H, wide = W > H;
    let tool = saved?.tool || "house", cur = saved?.cur ?? ((N >> 1) * N + (N >> 1) + 1), focus = "map", menuSel = Math.max(0, TOOLS.indexOf(tool));
    let cursorOn = false, done = false, floats = [], banner = null, flash = new Map(), lastResult = null;
    const fx = particles(ctx.lowFx ? 60 : 240);

    /* ---------------------------------------------------------- layout */
    let T, MX, MY, resR = [], infoR, menuR = [], endR, cols;
    if (wide) {
      T = Math.floor((H - 40) / N); MX = 20; MY = 20;
      const px = MX + N * T + 20, pw = W - px - 20, rw = (pw - 16) / 3;
      ["food", "wood", "stone", "coins", "joy", "pop"].forEach((k, i) => resR.push({ k, x: px + (i % 3) * (rw + 8), y: 20 + Math.floor(i / 3) * 62, w: rw, h: 56 }));
      infoR = { x: px, y: 148, w: pw, h: 112 };
      cols = 4; const mw = (pw - 3 * 8) / 4, mh = 88;
      TOOLS.forEach((t, i) => menuR.push({ t, x: px + (i % cols) * (mw + 8), y: 270 + Math.floor(i / cols) * (mh + 8), w: mw, h: mh }));
      endR = { x: px, y: H - 20 - 72, w: pw, h: 72 };
    } else {
      T = Math.floor((W - 36) / N); MX = (W - T * N) / 2; MY = 84;
      const rw = (W - 24 - 5 * 6) / 6;
      ["food", "wood", "stone", "coins", "joy", "pop"].forEach((k, i) => resR.push({ k, x: 12 + i * (rw + 6), y: 10, w: rw, h: 66 }));
      infoR = { x: 12, y: MY + N * T + 8, w: W - 24, h: 92 };
      cols = 6; const mw = (W - 24 - 5 * 6) / 6, mh = 86;
      TOOLS.forEach((t, i) => menuR.push({ t, x: 12 + (i % cols) * (mw + 6), y: infoR.y + infoR.h + 8 + Math.floor(i / cols) * (mh + 6), w: mw, h: mh }));
      const my = menuR[menuR.length - 1].y + 86 + 10;
      endR = { x: 12, y: Math.min(H - 80, my), w: W - 24, h: 68 };
    }
    const fs = wide ? 17 : 16;
    const tileXY = (i) => [MX + (i % N) * T, MY + ((i / N) | 0) * T];

    /* ------------------------------------------------------------ rules */
    let Y = computeYields(s);
    const refresh = () => { Y = computeYields(s); hud(); };
    function hud() { ctx.hud({ Year: Math.min(s.year, YEARS) + "/" + YEARS, People: s.pop + "/" + Y.cap, Score: score(s) }); }
    const persist = () => ctx.save();

    function tryBuild(i) {
      if (done) return;
      const why = whyNot(s, i, tool);
      if (why) { ctx.sfx("error"); ctx.toast(why); flash.set(i, { t: 0.5, bad: true }); return; }
      const was = s.b[i];
      build(s, i, tool);
      const [x, y] = tileXY(i);
      if (tool === "clear") { ctx.sfx("break"); fx.burst(x + T / 2, y + T / 2, { n: 14, color: ["#9a8a70", "#6b5d48"], speed: 90 }); floats.push({ x: x + T / 2, y: y + T / 3, s: "Cleared " + BUILD[was].name, c: "#fff", t: 0 }); }
      else { ctx.sfx("place"); ctx.haptic("tap"); fx.burst(x + T / 2, y + T / 2, { n: 16, color: ["#fff3c4", "#c8f08f", "#ffd43b"], speed: 110 }); flash.set(i, { t: 0.6 }); }
      refresh(); persist();
    }
    function nextYear() {
      if (done) return;
      const before = { ...s.res, pop: s.pop };
      const yy = computeYields(s);
      const r = endYear(s);
      lastResult = r;
      // floating yields over each building
      for (let i = 0; i < N * N; i++) {
        const ty = yy.tiles[i]; if (!ty) continue;
        const [x, y] = tileXY(i);
        let k = 0;
        for (const res of RES) if (ty[res]) floats.push({ x: x + T / 2, y: y + T * 0.45 - k++ * 16, s: (ty[res] > 0 ? "+" : "") + ty[res], c: RC[res], icon: res, t: -k * 0.08 });
      }
      const ev = r.event, lines = [...r.msgs];
      if (ev) lines.push(ev.text);
      if (r.growth > 0) lines.unshift(`+${r.growth} villager${r.growth > 1 ? "s" : ""} moved in`);
      const dCoins = s.res.coins - before.coins, dFood = s.res.food - before.food;
      banner = { title: r.over ? (s.pop <= 0 ? "The hamlet is empty" : "Year " + YEARS + " complete!") : "Year " + s.year, lines: lines.length ? lines : [`Food ${dFood >= 0 ? "+" : ""}${dFood} · Coins ${dCoins >= 0 ? "+" : ""}${dCoins}`], good: ev ? ev.good : r.growth >= 0, t: 0 };
      ctx.sfx(ev ? (ev.good ? "power" : "thud") : "coin");
      if (r.msgs.some((m) => /Famine/.test(m))) ctx.haptic("error");
      if (s.pop >= 60) ctx.badge("bustling");
      if (s.joy >= 10) ctx.badge("cheer");
      refresh();
      if (r.over) {
        done = true;
        const p = scoreParts(s);
        if (s.pop > 0 && s.famines === 0 && s.year > YEARS) ctx.badge("fed");
        if (p.total >= 2000) ctx.badge("golden");
        ctx.later(() => ctx.end({
          won: s.pop > 0 ? undefined : false, score: p.total,
          title: s.pop > 0 ? "Year 30: " + rank(p.total) : "The hamlet is empty",
          detail: `${s.pop} people ×10 = ${p.people} · wealth ${p.wealth} · buildings ${p.town} · happiness ${p.cheer}`,
        }), 1800);
      } else persist();
    }

    /* ------------------------------------------------------------ input */
    const hit = (r, x, y) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;
    function selectTool(t) { tool = t; menuSel = TOOLS.indexOf(t); ctx.sfx("select"); persist(); }

    hud();
    return {
      get animating() { return true; },
      update(dt) {
        fx.update(dt);
        for (const f of floats) f.t += dt;
        floats = floats.filter((f) => f.t < 1.6);
        if (banner) { banner.t += dt; if (banner.t > 3.4 && !done) banner = null; }
        for (const [k, v] of flash) { v.t -= dt; if (v.t <= 0) flash.delete(k); }
      },
      button(b, p, repeat) {
        if (done) return;
        if (b === "c") { if (!repeat) nextYear(); return; }
        if (focus === "map") {
          const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
          if (d) { cursorOn = true; const x = (cur % N + d[0] + N) % N, y = (((cur / N) | 0) + d[1] + N) % N; cur = y * N + x; ctx.sfx("move"); return; }
          if (b === "a" && !repeat) { cursorOn = true; tryBuild(cur); }
          else if (b === "b" && !repeat) { focus = "menu"; menuSel = Math.max(0, TOOLS.indexOf(tool)); ctx.sfx("click"); }
        } else {
          const n = TOOLS.length;
          if (b === "left") menuSel = (menuSel - 1 + n) % n;
          else if (b === "right") menuSel = (menuSel + 1) % n;
          else if (b === "up") menuSel = menuSel - cols >= 0 ? menuSel - cols : menuSel;
          else if (b === "down") menuSel = Math.min(n - 1, menuSel + cols);
          else if (b === "a" && !repeat) { selectTool(TOOLS[menuSel]); focus = "map"; cursorOn = true; return; }
          else if (b === "b" && !repeat) { focus = "map"; ctx.sfx("click"); return; }
          if (["left", "right", "up", "down"].includes(b)) ctx.sfx("move");
        }
      },
      pointer(type, x, y, e) {
        if (done) return;
        const gx = Math.floor((x - MX) / T), gy = Math.floor((y - MY) / T), onMap = gx >= 0 && gy >= 0 && gx < N && gy < N;
        if (type === "move") { if (onMap && e && e.pointerType === "mouse") { cur = gy * N + gx; cursorOn = false; } return; }
        if (type !== "down") return;
        focus = "map";
        if (onMap) {
          const i = gy * N + gx;
          const mouse = e && e.pointerType === "mouse";
          if (i === cur || mouse) { cur = i; tryBuild(i); } else { cur = i; ctx.sfx("move"); }
          cursorOn = false;
          return;
        }
        const m = menuR.find((r) => hit(r, x, y));
        if (m) { selectTool(m.t); return; }
        if (hit(endR, x, y)) nextYear();
      },
      serialize: () => ({ s, tool, cur }),
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------- draw */
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#1d2a1f"); bg.addColorStop(1, "#111813");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // map
      g.fillStyle = "#0c120d"; rr(g, MX - 8, MY - 8, N * T + 16, N * T + 16, 14).fill();
      const pv = !done && whyNot(s, cur, tool) === null && tool !== "clear" && !s.b[cur] ? tool : null;
      for (let i = 0; i < N * N; i++) {
        const [x, y] = tileXY(i);
        drawTerrain(g, s.t[i], x, y, T, i, t);
        const b = s.b[i];
        if (b) drawBuilding(g, b, x, y, T, t);
        else if (i === cur && pv) { g.globalAlpha = 0.55 + Math.sin(t * 5) * 0.15; drawBuilding(g, pv, x, y, T, t); g.globalAlpha = 1; }
        const fl = flash.get(i);
        if (fl) { g.fillStyle = fl.bad ? alpha(ctx.pal.bad, fl.t) : `rgba(255,255,220,${fl.t * 0.6})`; g.fillRect(x, y, T, T); }
      }
      // neighbourhood hint for the cursor (adjacency matters!)
      if (!done) {
        g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2; g.setLineDash([5, 5]);
        const cx = cur % N, cy = (cur / N) | 0, x0 = Math.max(0, cx - 1), y0 = Math.max(0, cy - 1), x1 = Math.min(N - 1, cx + 1), y1 = Math.min(N - 1, cy + 1);
        g.strokeRect(MX + x0 * T + 2, MY + y0 * T + 2, (x1 - x0 + 1) * T - 4, (y1 - y0 + 1) * T - 4);
        g.setLineDash([]);
        const [x, y] = tileXY(cur);
        focusRing(g, x + 2, y + 2, T - 4, T - 4, focus === "map" ? "#fff" : "rgba(255,255,255,.5)", t, 6);
      }
      fx.draw(g);
      for (const f of floats) {
        if (f.t < 0) continue;
        const k = f.t / 1.6;
        g.globalAlpha = Math.max(0, 1 - k * k);
        const yy = f.y - k * 34;
        if (f.icon) { drawRes(g, f.icon, f.x - 12, yy, 11); text(g, f.s, f.x + 8, yy, { size: 16, color: f.c, shadow: "#000" }); }
        else text(g, f.s, f.x, yy, { size: 15, color: f.c, shadow: "#000" });
        g.globalAlpha = 1;
      }
      if (banner) drawBanner(g);
      drawResBar(g);
      drawInfo(g);
      drawMenu(g, t);
      // end year button
      const pulse = done ? 0 : 0.5 + Math.sin(t * 3) * 0.5;
      const eg = g.createLinearGradient(0, endR.y, 0, endR.y + endR.h);
      eg.addColorStop(0, done ? "#3a3f45" : "#4f9a3a"); eg.addColorStop(1, done ? "#2a2e33" : "#2f6b22");
      g.fillStyle = eg; rr(g, endR.x, endR.y, endR.w, endR.h, 16).fill();
      g.strokeStyle = `rgba(220,255,190,${0.25 + pulse * 0.25})`; g.lineWidth = 2; rr(g, endR.x, endR.y, endR.w, endR.h, 16).stroke();
      text(g, done ? "Final year done" : s.year >= YEARS ? "End final year (C)" : `End year ${s.year} (C)`, endR.x + endR.w / 2, endR.y + endR.h / 2 - 9, { size: 22, color: "#fff", shadow: "rgba(0,0,0,.4)" });
      const n = Y.net;
      text(g, `next: food ${sg(n.food)} · wood ${sg(n.wood)} · stone ${sg(n.stone)} · coins ${sg(n.coins)}`, endR.x + endR.w / 2, endR.y + endR.h / 2 + 16, { size: 13, color: "rgba(255,255,255,.8)", weight: 600 });
    }

    function drawResBar(g) {
      for (const r of resR) {
        g.fillStyle = "rgba(255,255,255,.06)"; rr(g, r.x, r.y, r.w, r.h, 12).fill();
        const k = r.k, val = k === "joy" ? Y.joy : k === "pop" ? s.pop + "/" + Y.cap : s.res[k];
        const delta = k === "joy" ? null : k === "pop" ? null : Y.net[k];
        if (wide) {
          drawRes(g, k, r.x + 24, r.y + r.h / 2, 13);
          text(g, String(val), r.x + 46, r.y + r.h / 2 - 8, { size: 22, align: "left", color: "#fff" });
          text(g, delta != null ? sg(delta) + "/yr" : k === "pop" ? `workers ${s.pop}/${Y.jobs}` : Y.joy < 0 ? "unhappy!" : "happiness", r.x + 46, r.y + r.h / 2 + 14, { size: 13, align: "left", weight: 600, color: delta != null ? (delta < 0 ? ctx.pal.bad : "rgba(255,255,255,.6)") : (k === "joy" && Y.joy < 0 ? ctx.pal.bad : "rgba(255,255,255,.6)") });
        } else {
          drawRes(g, k, r.x + r.w / 2, r.y + 16, 10);
          text(g, String(val), r.x + r.w / 2, r.y + 38, { size: String(val).length > 5 ? 15 : 19, color: "#fff" });
          if (delta != null) text(g, sg(delta), r.x + r.w / 2, r.y + 56, { size: 12, weight: 600, color: delta < 0 ? ctx.pal.bad : "rgba(255,255,255,.6)" });
          else text(g, k === "pop" ? `${Y.jobs} jobs` : "happy", r.x + r.w / 2, r.y + 56, { size: 12, weight: 600, color: k === "joy" && Y.joy < 0 ? ctx.pal.bad : "rgba(255,255,255,.6)" });
        }
      }
    }

    function infoLines() {
      const i = cur, b = s.b[i], terr = TERRAIN[s.t[i]].name;
      const L = [];
      if (b) {
        const ty = Y.tiles[i] || tileYield(s, i);
        const outs = [...RES.filter((r) => ty[r]).map((r) => sg(ty[r]) + " " + r), ty.joy ? sg(ty.joy) + " happiness" : null, ty.cap ? "homes " + ty.cap : null].filter(Boolean);
        L.push({ s: `${BUILD[b].name} on ${terr.toLowerCase()}: ${outs.join(", ") || "no output"}`, b: true });
        if (ty.notes.length) L.push({ s: "Bonuses: " + ty.notes.join(", ") });
        else L.push({ s: BUILD[b].desc, dim: true });
      } else L.push({ s: `${terr} · empty`, b: true });
      if (tool === "clear") {
        const why = whyNot(s, i, "clear");
        if (why) L.push({ s: "Clear tool: " + why, dim: true });
        else { const rf = refundOf(s, i); L.push({ s: `Clear it (refund ${fmtCost(rf) || "nothing"}). Tap again / A to confirm.`, warn: true }); }
      } else if (!b) {
        const why = whyNot(s, i, tool);
        if (why) L.push({ s: `${BUILD[tool].name}: ${why}. ${BUILD[tool].desc}`, bad: true });
        else {
          const d = previewDelta(s, i, tool);
          const parts = [...RES.filter((r) => d[r]).map((r) => sg(d[r]) + " " + r), d.joy ? sg(d.joy) + " happiness" : null, d.cap ? sg(d.cap) + " homes" : null].filter(Boolean);
          L.push({ s: `Build ${BUILD[tool].name} (${fmtCost(BUILD[tool].cost) || "free"}): ${parts.join(", ") || "no change"}${d.effAfter < 1 && d.jobs > 0 ? " (short of workers!)" : ""}`, good: true });
        }
      }
      return L;
    }
    function drawInfo(g) {
      const r = infoR;
      g.fillStyle = "rgba(0,0,0,.28)"; rr(g, r.x, r.y, r.w, r.h, 12).fill();
      let y = r.y + 12;
      g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
      for (const l of infoLines()) {
        const col = l.bad ? shade(ctx.pal.bad, 0.35) : l.good ? "#c8f08f" : l.warn ? "#ffe08a" : l.dim ? "rgba(255,255,255,.62)" : "#fff";
        for (const ln of wrap(g, l.s, r.w - 24, fs, l.b ? 800 : 600)) {
          if (y + fs > r.y + r.h - 4) break;
          text(g, ln, r.x + 12, y + fs / 2, { size: fs, align: "left", color: col, weight: l.b ? 800 : 600 });
          y += fs + 5;
        }
      }
      g.restore();
    }
    function drawMenu(g, t) {
      menuR.forEach((m, i) => {
        const sel = m.t === tool, afford = m.t === "clear" || Object.keys(BUILD[m.t].cost).every((r) => s.res[r] >= BUILD[m.t].cost[r]);
        g.fillStyle = sel ? "rgba(200,240,143,.22)" : "rgba(255,255,255,.07)"; rr(g, m.x, m.y, m.w, m.h, 12).fill();
        if (sel) { g.strokeStyle = "#c8f08f"; g.lineWidth = 2.5; rr(g, m.x, m.y, m.w, m.h, 12).stroke(); }
        g.globalAlpha = afford ? 1 : 0.45;
        const is = Math.min(m.h * 0.42, m.w * 0.42);
        if (m.t === "clear") {
          g.strokeStyle = "#ff9a8a"; g.lineWidth = 4; g.lineCap = "round";
          const cx = m.x + m.w / 2, cy = m.y + 8 + is / 2;
          g.beginPath(); g.moveTo(cx - is / 3, cy - is / 3); g.lineTo(cx + is / 3, cy + is / 3); g.moveTo(cx + is / 3, cy - is / 3); g.lineTo(cx - is / 3, cy + is / 3); g.stroke(); g.lineCap = "butt";
        } else drawBuilding(g, m.t, m.x + (m.w - is) / 2, m.y + 6, is, t, true);
        const nm = TOOL_NAME(m.t);
        text(g, nm, m.x + m.w / 2, m.y + m.h - 30, { size: nm.length > 9 ? 12 : 14, color: "#fff" });
        text(g, m.t === "clear" ? "½ refund" : fmtCost(BUILD[m.t].cost, true), m.x + m.w / 2, m.y + m.h - 12, { size: 12, weight: 600, color: afford ? "rgba(255,255,255,.7)" : shade(ctx.pal.bad, 0.3) });
        g.globalAlpha = 1;
        if (focus === "menu" && i === menuSel) focusRing(g, m.x - 3, m.y - 3, m.w + 6, m.h + 6, "#fff", t, 14);
      });
    }
    function drawBanner(g) {
      const k = banner.t, a = Math.min(1, k * 4) * (done ? 1 : Math.min(1, (3.4 - k) * 2));
      const bw = Math.min(N * T - 20, 520), lh = 22, bh = 56 + banner.lines.length * lh;
      const bx = MX + (N * T - bw) / 2, by = MY + N * T / 2 - bh / 2 - (1 - Math.min(1, k * 4)) * 20;
      g.globalAlpha = Math.max(0, a);
      g.fillStyle = "rgba(14,20,15,.9)"; rr(g, bx, by, bw, bh, 16).fill();
      g.strokeStyle = banner.good ? ctx.pal.good : ctx.pal.warn; g.lineWidth = 3; rr(g, bx, by, bw, bh, 16).stroke();
      text(g, banner.title, bx + bw / 2, by + 26, { size: 22, color: "#fff" });
      banner.lines.forEach((l, j) => text(g, l, bx + bw / 2, by + 56 + j * lh, { size: l.length > 46 ? 13 : 15, color: "rgba(255,255,255,.88)", weight: 600 }));
      g.globalAlpha = 1;
    }
  },
};

/* ---------------------------------------------------------------- helpers */
const sg = (v) => (v >= 0 ? "+" : "") + v;
const rank = (v) => (v >= 2400 ? "a thriving town" : v >= 1600 ? "a busy village" : v >= 900 ? "a cosy hamlet" : "a quiet hamlet");
function fmtCost(c, short) {
  const ab = { food: "food", wood: "wood", stone: "stone", coins: "coins" };
  return Object.keys(c).map((r) => c[r] + (short ? r[0].toUpperCase() : " " + ab[r])).join(short ? " " : ", ");
}
function wrap(g, s, maxW, size, weight) {
  g.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const words = s.split(" "), out = [];
  let line = "";
  for (const w of words) { const tst = line ? line + " " + w : w; if (g.measureText(tst).width > maxW && line) { out.push(line); line = w; } else line = tst; }
  if (line) out.push(line);
  return out;
}
function hash(i, k = 0) { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function drawRes(g, k, x, y, r) {
  g.save();
  switch (k) {
    case "food": // wheat sheaf
      g.strokeStyle = "#c99a2e"; g.lineWidth = 2;
      for (const a of [-0.35, 0, 0.35]) { g.beginPath(); g.moveTo(x, y + r); g.lineTo(x + Math.sin(a) * r, y - r * 0.4); g.stroke(); g.fillStyle = "#f2c14e"; g.beginPath(); g.ellipse(x + Math.sin(a) * r * 1.05, y - r * 0.55, r * 0.28, r * 0.5, a, 0, TAU); g.fill(); }
      break;
    case "wood":
      g.fillStyle = "#8a5a2b"; rr(g, x - r, y - r * 0.5, r * 2, r, r * 0.4).fill();
      circle(g, x + r * 0.8, y, r * 0.5, "#d8a96a"); g.strokeStyle = "#8a5a2b"; g.lineWidth = 1; g.beginPath(); g.arc(x + r * 0.8, y, r * 0.25, 0, TAU); g.stroke();
      break;
    case "stone":
      g.fillStyle = "#a9b4c2"; g.beginPath(); g.moveTo(x - r, y + r * 0.6); g.lineTo(x - r * 0.6, y - r * 0.5); g.lineTo(x + r * 0.2, y - r * 0.8); g.lineTo(x + r, y - r * 0.1); g.lineTo(x + r * 0.7, y + r * 0.7); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.5); g.lineTo(x + r * 0.2, y - r * 0.8); g.lineTo(x, y - r * 0.1); g.closePath(); g.fill();
      break;
    case "coins":
      circle(g, x, y, r, "#e0a800"); circle(g, x, y, r * 0.75, "#ffd43b");
      g.fillStyle = "#e0a800"; g.fillRect(x - r * 0.12, y - r * 0.45, r * 0.24, r * 0.9);
      break;
    case "joy":
      circle(g, x, y, r, "#ff8fb1");
      circle(g, x - r * 0.35, y - r * 0.2, r * 0.13, "#5a1a2e"); circle(g, x + r * 0.35, y - r * 0.2, r * 0.13, "#5a1a2e");
      g.strokeStyle = "#5a1a2e"; g.lineWidth = Math.max(1.5, r * 0.15); g.beginPath(); g.arc(x, y + r * 0.05, r * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
      break;
    default: // pop
      circle(g, x, y - r * 0.45, r * 0.42, "#8fd3ff");
      g.fillStyle = "#8fd3ff"; g.beginPath(); g.ellipse(x, y + r * 0.6, r * 0.75, r * 0.55, 0, Math.PI, TAU); g.fill();
  }
  g.restore();
}

function drawTerrain(g, kind, x, y, T, i, t) {
  const v = hash(i) * 0.08;
  if (kind === "water") {
    const gr = g.createLinearGradient(x, y, x, y + T); gr.addColorStop(0, shade("#3b82c4", v)); gr.addColorStop(1, "#2a5f99");
    g.fillStyle = gr; g.fillRect(x, y, T, T);
    g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 1.5;
    for (let k = 0; k < 2; k++) { const yy = y + T * (0.35 + k * 0.32), off = Math.sin(t * 1.5 + i + k) * T * 0.08; g.beginPath(); g.moveTo(x + T * 0.2 + off, yy); g.quadraticCurveTo(x + T * 0.35 + off, yy - 4, x + T * 0.5 + off, yy); g.quadraticCurveTo(x + T * 0.65 + off, yy + 4, x + T * 0.8 + off, yy); g.stroke(); }
    return;
  }
  g.fillStyle = shade(kind === "hill" ? "#7f8a4e" : "#5f9e45", v - 0.04); g.fillRect(x, y, T, T);
  g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
  if (kind === "grass") {
    g.strokeStyle = "rgba(170,220,120,.5)"; g.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) { const gx = x + T * (0.15 + hash(i, k) * 0.7), gy = y + T * (0.2 + hash(i, k + 7) * 0.65); g.beginPath(); g.moveTo(gx - 3, gy); g.lineTo(gx - 1, gy - 5); g.moveTo(gx + 1, gy); g.lineTo(gx + 3, gy - 5); g.stroke(); }
  } else if (kind === "forest") {
    for (let k = 0; k < 3; k++) {
      const tx = x + T * [0.28, 0.7, 0.48][k], ty = y + T * [0.42, 0.38, 0.75][k], s = T * 0.2;
      g.fillStyle = "#4a3320"; g.fillRect(tx - 2, ty, 4, s * 0.6);
      g.fillStyle = k === 1 ? "#2d6b33" : "#2a5e2f"; g.beginPath(); g.moveTo(tx, ty - s * 1.4); g.lineTo(tx + s, ty + s * 0.2); g.lineTo(tx - s, ty + s * 0.2); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.08)"; g.beginPath(); g.moveTo(tx, ty - s * 1.4); g.lineTo(tx, ty + s * 0.2); g.lineTo(tx - s, ty + s * 0.2); g.closePath(); g.fill();
    }
  } else if (kind === "hill") {
    g.fillStyle = "#968a5c"; g.beginPath(); g.moveTo(x + T * 0.05, y + T * 0.85); g.quadraticCurveTo(x + T * 0.38, y + T * 0.15, x + T * 0.7, y + T * 0.85); g.fill();
    g.fillStyle = "#a99d6c"; g.beginPath(); g.moveTo(x + T * 0.4, y + T * 0.9); g.quadraticCurveTo(x + T * 0.7, y + T * 0.35, x + T * 0.98, y + T * 0.9); g.fill();
    g.fillStyle = "rgba(255,255,255,.2)"; g.beginPath(); g.moveTo(x + T * 0.3, y + T * 0.4); g.quadraticCurveTo(x + T * 0.38, y + T * 0.32, x + T * 0.46, y + T * 0.4); g.fill();
  }
}

// Buildings drawn in a TxT box. icon=true skips the ground shadow.
function drawBuilding(g, type, x, y, T, t, icon) {
  const u = T / 10;
  g.save(); g.translate(x, y);
  if (!icon) { g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(5 * u, 8.6 * u, 4 * u, 1.1 * u, 0, 0, TAU); g.fill(); }
  const roof = (x0, y0, w, h, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0 - 0.4 * u, y0); g.lineTo(x0 + w / 2, y0 - h); g.lineTo(x0 + w + 0.4 * u, y0); g.closePath(); g.fill(); };
  const box = (x0, y0, w, h, c) => { g.fillStyle = c; g.fillRect(x0, y0, w, h); };
  switch (type) {
    case "hall":
      box(1.5 * u, 4.5 * u, 7 * u, 4 * u, "#e8dcc0"); roof(1.5 * u, 4.6 * u, 7 * u, 2.6 * u, "#8c3b2e");
      box(4.3 * u, 6.3 * u, 1.4 * u, 2.2 * u, "#5a3a22");
      g.strokeStyle = "#3a2a1a"; g.lineWidth = Math.max(1, u * 0.3); g.beginPath(); g.moveTo(5 * u, 2 * u); g.lineTo(5 * u, 0.4 * u); g.stroke();
      g.fillStyle = "#ffd43b"; g.beginPath(); g.moveTo(5 * u, 0.4 * u); g.lineTo((6.6 + Math.sin(t * 4) * 0.2) * u, 0.9 * u); g.lineTo(5 * u, 1.4 * u); g.fill();
      break;
    case "house":
      box(2.5 * u, 4.8 * u, 5 * u, 3.6 * u, "#f0e2c4"); roof(2.5 * u, 4.9 * u, 5 * u, 2.6 * u, "#c0533a");
      box(4.4 * u, 6.4 * u, 1.3 * u, 2 * u, "#6b4426"); box(3.1 * u, 5.5 * u, 1 * u, 1 * u, "#7cc3e8"); box(6 * u, 5.5 * u, 1 * u, 1 * u, "#7cc3e8");
      box(6.2 * u, 2.6 * u, 0.8 * u, 1.6 * u, "#7a4a33");
      break;
    case "farm":
      box(1 * u, 3 * u, 8 * u, 5.6 * u, "#8a6a3a");
      for (let k = 0; k < 4; k++) { box(1.3 * u, (3.4 + k * 1.35) * u, 7.4 * u, 0.7 * u, "#e0b84a"); for (let j = 0; j < 6; j++) { g.fillStyle = "#f5d36b"; g.beginPath(); g.arc((1.9 + j * 1.25) * u, (3.5 + k * 1.35 + Math.sin(t * 2 + j + k) * 0.08) * u, 0.32 * u, 0, TAU); g.fill(); } }
      break;
    case "fishery":
      box(1.2 * u, 5.4 * u, 7.6 * u, 0.9 * u, "#9c6b3c"); for (let k = 0; k < 4; k++) box((1.6 + k * 2) * u, 6.2 * u, 0.5 * u, 2 * u, "#6b4426");
      box(2 * u, 3 * u, 3.4 * u, 2.4 * u, "#d9c8a0"); roof(2 * u, 3.1 * u, 3.4 * u, 1.6 * u, "#3f7cb3");
      g.fillStyle = "#c0533a"; g.beginPath(); g.moveTo(6 * u, 4 * u); g.lineTo(8.8 * u, 4 * u); g.lineTo(8.2 * u, 5 * u); g.lineTo(6.5 * u, 5 * u); g.fill();
      g.strokeStyle = "#eee"; g.lineWidth = Math.max(1, u * 0.2); g.beginPath(); g.moveTo(7.3 * u, 4 * u); g.lineTo(7.3 * u, 1.8 * u); g.stroke();
      break;
    case "lumber":
      for (let k = 0; k < 3; k++) { box((2 + k * 0.6) * u, (6.6 - k * 1.1) * u, (5 - k * 1.2) * u, 1 * u, "#8a5a2b"); circle(g, (2 + k * 0.6 + 5 - k * 1.2) * u, (7.1 - k * 1.1) * u, 0.5 * u, "#d8a96a"); }
      box(6.8 * u, 2.6 * u, 0.4 * u, 2.6 * u, "#5a3a22"); g.fillStyle = "#c9d2dc"; g.beginPath(); g.moveTo(7.2 * u, 2.6 * u); g.lineTo(8.6 * u, 2.9 * u); g.lineTo(8.4 * u, 3.9 * u); g.lineTo(7.2 * u, 3.6 * u); g.fill();
      break;
    case "quarry":
      g.fillStyle = "#6f7782"; g.beginPath(); g.moveTo(1 * u, 8.5 * u); g.lineTo(3 * u, 3.5 * u); g.lineTo(6 * u, 2.6 * u); g.lineTo(9 * u, 8.5 * u); g.fill();
      box(3 * u, 6.4 * u, 1.8 * u, 1.4 * u, "#c3cbd4"); box(5.2 * u, 6.8 * u, 1.6 * u, 1.2 * u, "#b0b9c4"); box(4 * u, 5.2 * u, 1.5 * u, 1.1 * u, "#d6dde4");
      g.strokeStyle = "#3a3f45"; g.lineWidth = Math.max(1, u * 0.35); g.beginPath(); g.moveTo(6.5 * u, 3.8 * u); g.lineTo(8 * u, 5.6 * u); g.stroke();
      break;
    case "well":
      g.fillStyle = "#8d96a3"; g.beginPath(); g.ellipse(5 * u, 7 * u, 2.6 * u, 1.2 * u, 0, 0, TAU); g.fill();
      box(2.4 * u, 5.6 * u, 5.2 * u, 1.4 * u, "#9aa3af"); g.fillStyle = "#2a5f99"; g.beginPath(); g.ellipse(5 * u, 5.6 * u, 2.2 * u, 0.7 * u, 0, 0, TAU); g.fill();
      box(2.6 * u, 2.6 * u, 0.5 * u, 3 * u, "#6b4426"); box(6.9 * u, 2.6 * u, 0.5 * u, 3 * u, "#6b4426"); roof(2.2 * u, 2.8 * u, 5.6 * u, 1.6 * u, "#8c3b2e");
      break;
    case "market":
      box(1.6 * u, 5 * u, 6.8 * u, 3.4 * u, "#d9c8a0");
      for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? "#fff" : "#2f8f6b"; g.beginPath(); g.moveTo((1.2 + k * 1.27) * u, 3 * u); g.lineTo((2.47 + k * 1.27) * u, 3 * u); g.lineTo((2.47 + k * 1.27) * u, 4.6 * u); g.arc((1.835 + k * 1.27) * u, 4.6 * u, 0.635 * u, 0, Math.PI); g.fill(); }
      circle(g, 3 * u, 6.3 * u, 0.6 * u, "#e5484d"); circle(g, 4.4 * u, 6.4 * u, 0.6 * u, "#f2b705"); circle(g, 5.8 * u, 6.3 * u, 0.6 * u, "#2bb673"); circle(g, 7 * u, 6.4 * u, 0.5 * u, "#ff8a3d");
      break;
    case "workshop":
      box(1.8 * u, 4 * u, 6.4 * u, 4.4 * u, "#b5764a"); g.fillStyle = "#6b4426"; g.beginPath(); g.moveTo(1.4 * u, 4.1 * u); g.lineTo(4 * u, 2.4 * u); g.lineTo(4 * u, 4.1 * u); g.lineTo(6.2 * u, 2.4 * u); g.lineTo(6.2 * u, 4.1 * u); g.lineTo(8.6 * u, 2.4 * u); g.lineTo(8.6 * u, 4.1 * u); g.fill();
      g.save(); g.translate(5 * u, 6.3 * u); g.rotate(t * 1.2); g.fillStyle = "#d6dde4";
      for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); g.fillRect(-0.35 * u, -1.6 * u, 0.7 * u, 0.6 * u); }
      g.beginPath(); g.arc(0, 0, 1.15 * u, 0, TAU); g.fill(); circle(g, 0, 0, 0.45 * u, "#b5764a"); g.restore();
      break;
    case "park":
      g.fillStyle = "#79c25a"; g.beginPath(); g.ellipse(5 * u, 7 * u, 4 * u, 1.8 * u, 0, 0, TAU); g.fill();
      box(4.7 * u, 4 * u, 0.6 * u, 3 * u, "#6b4426"); circle(g, 5 * u, 3.4 * u, 2 * u, "#3d8f3a"); circle(g, 4.2 * u, 3.8 * u, 1.3 * u, "#4aa646");
      box(1.5 * u, 6.6 * u, 2 * u, 0.4 * u, "#8a5a2b"); box(1.7 * u, 7 * u, 0.3 * u, 0.6 * u, "#5a3a22"); box(3 * u, 7 * u, 0.3 * u, 0.6 * u, "#5a3a22");
      for (const [fx, fy, c] of [[6.8, 7.3, "#ff8fb1"], [7.6, 6.6, "#ffd43b"], [6.2, 6.4, "#fff"]]) circle(g, fx * u, fy * u, 0.4 * u, c);
      break;
    case "chapel":
      box(2.6 * u, 4.6 * u, 4.8 * u, 3.8 * u, "#efe8da"); roof(2.6 * u, 4.7 * u, 4.8 * u, 1.8 * u, "#5d6f8a");
      box(4.3 * u, 1.8 * u, 1.4 * u, 3 * u, "#efe8da"); roof(4.3 * u, 1.9 * u, 1.4 * u, 1.6 * u, "#5d6f8a");
      g.fillStyle = "#6b4426"; g.beginPath(); g.moveTo(4.3 * u, 8.4 * u); g.lineTo(4.3 * u, 6.8 * u); g.arc(5 * u, 6.8 * u, 0.7 * u, Math.PI, 0); g.lineTo(5.7 * u, 8.4 * u); g.fill();
      circle(g, 5 * u, 3 * u, 0.4 * u, "#ffd43b");
      break;
  }
  g.restore();
}
