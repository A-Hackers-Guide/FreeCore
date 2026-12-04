// Twin Flip — memory pairs with hand-drawn icons. Solo for the fewest moves,
// or pass and play: find a pair and go again, most pairs wins.
import { ICONS, SIZES, newGame, flip, hide, isOver, pairsLeft, leaders } from "../logic/twinflip.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU } from "../lib/draw.js";

const FELT1 = "#0e4d3c", FELT2 = "#062a20", CREAM = "#fffaf0", BACK1 = "#13a37c", BACK2 = "#0a6b51";

/* ------------------------------------------------------------------ icons */
// Each icon draws in a 100×100 box centred on (0, 0).
const K = "#2b2118";
function poly(g, pts, fill, stroke) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); } }
function ell(g, x, y, rx, ry, fill, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = fill; g.fill(); }
function line(g, pts, color, w = 5) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
const DRAW = {
  leaf(g) { g.beginPath(); g.moveTo(-30, 30); g.bezierCurveTo(-36, -20, 10, -40, 34, -34); g.bezierCurveTo(36, 0, 10, 40, -30, 30); g.fillStyle = "#37b24d"; g.fill(); line(g, [[-38, 38], [-30, 30], [24, -24]], "#1f6e2e", 4); line(g, [[-8, 8], [-2, -12]], "#1f6e2e", 3); line(g, [[6, -6], [18, 0]], "#1f6e2e", 3); },
  kite(g) { poly(g, [[0, -42], [26, -8], [0, 30], [-26, -8]], "#f03e3e"); poly(g, [[0, -42], [26, -8], [0, -8]], "#ffd43b"); poly(g, [[0, -8], [-26, -8], [0, 30]], "#ffd43b"); line(g, [[0, 30], [8, 38], [-6, 44], [6, 50]], K, 2.5); poly(g, [[4, 38], [12, 34], [12, 42]], "#4dabf7"); poly(g, [[-2, 45], [-10, 41], [-10, 49]], "#4dabf7"); },
  teapot(g) { line(g, [[24, -4], [40, -18]], "#e64980", 8); g.lineWidth = 6; g.strokeStyle = "#c2255c"; g.beginPath(); g.arc(-28, 4, 13, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); ell(g, 0, 6, 30, 24, "#e64980"); ell(g, 0, -18, 16, 5, "#c2255c"); circle(g, 0, -26, 5, "#c2255c"); g.fillStyle = "#c2255c"; g.fillRect(-22, 26, 44, 6); circle(g, -8, 2, 4, "#fff"); circle(g, 8, 10, 3, "#fff"); },
  anchor(g) { g.strokeStyle = "#1c5d99"; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.arc(0, -32, 8, 0, TAU); g.stroke(); line(g, [[0, -24], [0, 36]], "#1c5d99", 7); line(g, [[-18, -12], [18, -12]], "#1c5d99", 7); g.beginPath(); g.arc(0, 12, 28, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); poly(g, [[-30, 14], [-22, 30], [-34, 30]], "#1c5d99"); poly(g, [[30, 14], [22, 30], [34, 30]], "#1c5d99"); },
  sun(g) { g.strokeStyle = "#f59f00"; g.lineWidth = 6; g.lineCap = "round"; for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); g.lineTo(Math.cos(a) * 42, Math.sin(a) * 42); g.stroke(); } circle(g, 0, 0, 24, "#ffd43b"); circle(g, -8, -4, 3, K); circle(g, 8, -4, 3, K); g.strokeStyle = K; g.lineWidth = 3; g.beginPath(); g.arc(0, 2, 10, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); },
  moon(g) { g.beginPath(); g.arc(0, 0, 36, Math.PI * 0.35, Math.PI * 1.65); g.arc(14, -6, 28, Math.PI * 1.45, Math.PI * 0.55, true); g.closePath(); g.fillStyle = "#fab005"; g.fill(); circle(g, -18, -6, 3, "#e67700"); circle(g, -12, 14, 4, "#e67700"); poly(g, [[28, 22], [31, 28], [37, 29], [32, 33], [33, 39], [28, 36], [23, 39], [24, 33], [19, 29], [25, 28]], "#ffe066"); },
  star(g) { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 18 : 42; p.push([Math.cos(a) * r, Math.sin(a) * r + 4]); } poly(g, p, "#fcc419"); g.lineWidth = 3; poly(g, p, null, "#e67700"); circle(g, -7, 2, 3, K); circle(g, 7, 2, 3, K); },
  fish(g) { poly(g, [[22, 0], [44, -20], [40, 0], [44, 20]], "#ff922b"); ell(g, -4, 0, 32, 22, "#ff922b"); g.strokeStyle = "#d9480f"; g.lineWidth = 3; g.beginPath(); g.arc(4, 0, 16, -1, 1); g.stroke(); circle(g, -20, -5, 5, "#fff"); circle(g, -21, -5, 2.6, K); poly(g, [[-6, -20], [6, -32], [10, -18]], "#d9480f"); },
  umbrella(g) { g.beginPath(); g.moveTo(-42, 0); g.arc(0, 0, 42, Math.PI, 0); for (let i = 0; i < 4; i++) g.arc(31.5 - i * 21, 0, 10.5, 0, Math.PI, true); g.fillStyle = "#7048e8"; g.fill(); g.beginPath(); g.moveTo(0, -42); g.quadraticCurveTo(-10, -20, -10, 0); g.lineTo(10, 0); g.quadraticCurveTo(10, -20, 0, -42); g.fillStyle = "#9775fa"; g.fill(); line(g, [[0, 0], [0, 34]], K, 5); g.strokeStyle = K; g.beginPath(); g.arc(-8, 34, 8, 0, Math.PI); g.stroke(); },
  key(g) { g.strokeStyle = "#e8a400"; g.lineWidth = 9; g.beginPath(); g.arc(-22, 0, 14, 0, TAU); g.stroke(); line(g, [[-8, 0], [40, 0]], "#e8a400", 9); line(g, [[26, 0], [26, 14]], "#e8a400", 8); line(g, [[38, 0], [38, 12]], "#e8a400", 8); circle(g, -22, 0, 4, "#fff4cc"); },
  bell(g) { g.beginPath(); g.moveTo(-32, 26); g.quadraticCurveTo(-24, 18, -24, -4); g.quadraticCurveTo(-22, -32, 0, -32); g.quadraticCurveTo(22, -32, 24, -4); g.quadraticCurveTo(24, 18, 32, 26); g.closePath(); g.fillStyle = "#fcc419"; g.fill(); g.fillStyle = "#e67700"; g.fillRect(-32, 24, 64, 6); circle(g, 0, 36, 7, "#e67700"); circle(g, 0, -36, 5, "#e67700"); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(-14, -20, 5, 26); },
  mushroom(g) { g.fillStyle = "#f1e3c8"; rr(g, -12, -2, 24, 36, 8).fill(); g.beginPath(); g.moveTo(-40, 2); g.quadraticCurveTo(-38, -38, 0, -38); g.quadraticCurveTo(38, -38, 40, 2); g.closePath(); g.fillStyle = "#e03131"; g.fill(); circle(g, -18, -14, 6, "#fff"); circle(g, 8, -26, 5, "#fff"); circle(g, 22, -8, 5, "#fff"); circle(g, -4, -8, 3.5, "#fff"); },
  cactus(g) { g.fillStyle = "#2f9e44"; rr(g, -10, -40, 20, 64, 10).fill(); rr(g, -32, -16, 14, 28, 7).fill(); rr(g, 18, -28, 14, 26, 7).fill(); rr(g, -26, 4, 20, 10, 5).fill(); rr(g, 6, -10, 20, 10, 5).fill(); poly(g, [[-22, 22], [22, 22], [16, 44], [-16, 44]], "#d9480f"); g.fillStyle = "#e8590c"; g.fillRect(-24, 20, 48, 7); circle(g, 0, -42, 5, "#f06595"); },
  house(g) { g.fillStyle = "#f8f0e3"; g.fillRect(-28, -6, 56, 42); poly(g, [[-38, -4], [0, -38], [38, -4]], "#c92a2a"); g.fillStyle = "#862e9c"; rr(g, -8, 12, 16, 24, 3).fill(); g.fillStyle = "#74c0fc"; g.fillRect(-24, 2, 12, 12); g.fillRect(12, 2, 12, 12); g.fillStyle = "#868e96"; g.fillRect(16, -34, 9, 18); },
  boat(g) { poly(g, [[-40, 14], [40, 14], [28, 32], [-28, 32]], "#a0522d"); line(g, [[0, 14], [0, -40]], K, 4); poly(g, [[3, -38], [3, 8], [32, 8]], "#fff", "#adb5bd"); poly(g, [[-3, -30], [-3, 8], [-28, 8]], "#ffd43b"); line(g, [[-44, 38], [-30, 34], [-16, 38], [-2, 34], [12, 38], [26, 34], [40, 38]], "#4dabf7", 4); },
  balloon(g) { ell(g, 0, -10, 26, 32, "#f03e3e"); poly(g, [[-5, 24], [5, 24], [0, 18]], "#c92a2a"); g.strokeStyle = K; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-10, 32, 10, 38, 0, 46); g.stroke(); ell(g, -10, -20, 6, 10, "rgba(255,255,255,.55)", -0.4); },
  apple(g) { g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(-24, -32, -40, -8, -32, 14); g.bezierCurveTo(-24, 38, -8, 38, 0, 32); g.bezierCurveTo(8, 38, 24, 38, 32, 14); g.bezierCurveTo(40, -8, 24, -32, 0, -18); g.fillStyle = "#e03131"; g.fill(); line(g, [[0, -18], [4, -36]], "#5c3d1e", 5); ell(g, 16, -32, 12, 6, "#37b24d", -0.5); ell(g, -16, -2, 5, 9, "rgba(255,255,255,.45)", 0.3); },
  cherries(g) { g.strokeStyle = "#2b8a3e"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(-16, 18); g.quadraticCurveTo(-8, -20, 10, -36); g.moveTo(18, 22); g.quadraticCurveTo(14, -10, 10, -36); g.stroke(); ell(g, 20, -36, 12, 6, "#37b24d", -0.4); circle(g, -16, 22, 15, "#c2255c"); circle(g, 18, 26, 15, "#e64980"); circle(g, -21, 17, 4, "rgba(255,255,255,.5)"); circle(g, 13, 21, 4, "rgba(255,255,255,.5)"); },
  snail(g) { ell(g, 0, 26, 42, 9, "#c5a880"); line(g, [[-36, 18], [-44, -4]], "#c5a880", 4); line(g, [[-30, 18], [-32, -6]], "#c5a880", 4); circle(g, -44, -6, 3.5, K); circle(g, -32, -8, 3.5, K); circle(g, 8, 0, 26, "#e8590c"); g.strokeStyle = "#ffd8a8"; g.lineWidth = 5; g.beginPath(); for (let a = 0; a < 4 * Math.PI; a += 0.2) { const r = 22 - a * 1.6; g.lineTo(8 + Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); },
  cloud(g) { const c = "#74c0fc"; circle(g, -18, 6, 18, c); circle(g, 4, -6, 24, c); circle(g, 24, 8, 16, c); g.fillStyle = c; rr(g, -36, 6, 76, 20, 10).fill(); for (const x of [-20, 0, 20]) line(g, [[x, 34], [x - 4, 44]], "#339af0", 4); },
  flower(g) { line(g, [[0, 6], [0, 44]], "#2f9e44", 5); ell(g, 10, 30, 10, 5, "#37b24d", -0.5); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; circle(g, Math.cos(a) * 18, -10 + Math.sin(a) * 18, 12, "#f783ac"); } circle(g, 0, -10, 11, "#fcc419"); },
  pine(g) { g.fillStyle = "#795548"; g.fillRect(-6, 26, 12, 16); poly(g, [[-36, 30], [36, 30], [0, -6]], "#2b8a3e"); poly(g, [[-28, 10], [28, 10], [0, -24]], "#37b24d"); poly(g, [[-20, -10], [20, -10], [0, -42]], "#40c057"); },
  crown(g) { poly(g, [[-38, 26], [-38, -18], [-20, 2], [0, -30], [20, 2], [38, -18], [38, 26]], "#fcc419"); g.fillStyle = "#f08c00"; g.fillRect(-38, 18, 76, 8); circle(g, 0, 8, 6, "#e03131"); circle(g, -22, 12, 4.5, "#4dabf7"); circle(g, 22, 12, 4.5, "#4dabf7"); for (const [x, y] of [[-38, -18], [0, -30], [38, -18]]) circle(g, x, y, 5, "#fff3bf"); },
  feather(g) { g.save(); g.rotate(-0.6); g.beginPath(); g.moveTo(0, -44); g.bezierCurveTo(22, -24, 18, 14, 0, 36); g.bezierCurveTo(-18, 14, -22, -24, 0, -44); g.fillStyle = "#15aabf"; g.fill(); line(g, [[0, -40], [0, 46]], "#0b7285", 3.5); for (let y = -24; y < 24; y += 10) { line(g, [[0, y], [14, y - 8]], "#0b7285", 2); line(g, [[0, y + 4], [-14, y - 4]], "#0b7285", 2); } g.restore(); },
  bolt(g) { poly(g, [[8, -44], [-26, 6], [-2, 6], [-10, 44], [26, -8], [2, -8]], "#fab005"); g.lineWidth = 3; poly(g, [[8, -44], [-26, 6], [-2, 6], [-10, 44], [26, -8], [2, -8]], null, "#e67700"); },
  tophat(g) { ell(g, 0, 26, 40, 9, "#343a40"); g.fillStyle = "#495057"; rr(g, -22, -34, 44, 60, 5).fill(); g.fillStyle = "#e03131"; g.fillRect(-22, 8, 44, 9); g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(-16, -28, 6, 34); },
  candle(g) { g.fillStyle = "#e7f5ff"; rr(g, -11, -10, 22, 48, 4).fill(); g.fillStyle = "#a5d8ff"; g.fillRect(-11, 6, 22, 5); g.fillRect(-11, 20, 22, 5); line(g, [[0, -10], [0, -16]], K, 3); g.beginPath(); g.moveTo(0, -42); g.quadraticCurveTo(13, -24, 0, -16); g.quadraticCurveTo(-13, -24, 0, -42); g.fillStyle = "#ff922b"; g.fill(); ell(g, 0, -22, 3.5, 6, "#ffe066"); ell(g, 0, 40, 22, 5, "#adb5bd"); },
  rocket(g) { poly(g, [[-8, 26], [8, 26], [0, 46]], "#ff922b"); poly(g, [[-14, 6], [-28, 28], [-12, 24]], "#e03131"); poly(g, [[14, 6], [28, 28], [12, 24]], "#e03131"); g.beginPath(); g.moveTo(0, -44); g.bezierCurveTo(22, -24, 16, 14, 12, 26); g.lineTo(-12, 26); g.bezierCurveTo(-16, 14, -22, -24, 0, -44); g.fillStyle = "#dee2e6"; g.fill(); circle(g, 0, -10, 9, "#4dabf7"); g.strokeStyle = "#868e96"; g.lineWidth = 3; g.beginPath(); g.arc(0, -10, 9, 0, TAU); g.stroke(); },
  envelope(g) { g.fillStyle = "#fff3bf"; rr(g, -40, -26, 80, 54, 5).fill(); g.lineWidth = 4; g.strokeStyle = "#e67700"; rr(g, -40, -26, 80, 54, 5).stroke(); line(g, [[-38, -24], [0, 6], [38, -24]], "#e67700", 4); line(g, [[-38, 26], [-12, 0]], "#e67700", 3); line(g, [[38, 26], [12, 0]], "#e67700", 3); circle(g, 0, 6, 7, "#e03131"); },
  note(g) { ell(g, -14, 28, 14, 10, "#5f3dc4", -0.4); line(g, [[-2, 26], [-2, -36]], "#5f3dc4", 6); g.beginPath(); g.moveTo(-2, -38); g.quadraticCurveTo(22, -26, 26, -6); g.quadraticCurveTo(18, -18, -2, -18); g.fillStyle = "#5f3dc4"; g.fill(); },
};
export function drawIcon(g, id, x, y, size) {
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
  (DRAW[ICONS[id]] || DRAW.star)(g);
  g.restore();
}

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.4, 2)), 640] : [600, Math.round(clamp(600 / aspect, 900, 1300))]),
  touch: "none",
  create(ctx, saved) {
    const n = ctx.players, multi = n > 1;
    const names = ctx.names.slice(0, n);
    let s = saved?.s || newGame(ctx.rng, ctx.diff, n);
    if (s.up.length === 2) s = hide(s);
    const P = ctx.pal, pcol = (i) => (i < 4 ? P.players[i] : P.series[i]);
    let peek = false, wait = 0, ended = false, banner = multi ? 1.4 : 0, msg = "", msgT = 0;
    const fa = s.deck.map((_, i) => (s.owner[i] >= 0 ? 1 : 0)); // flip animation 0 = back, 1 = face
    const pulse = s.deck.map(() => 0), shakeC = s.deck.map(() => 0);
    const fx = particles(ctx.lowFx ? 60 : 260);

    /* ----------------------------------------------------------- layout */
    const wide = ctx.W > ctx.H;
    let [cols, rows] = SIZES[ctx.diff] || SIZES[1];
    if (!wide) [cols, rows] = [rows, cols];
    const area = wide ? { x: 24, y: 24, w: ctx.W - 24 - 300, h: ctx.H - 48 } : { x: 20, y: 150, w: ctx.W - 40, h: ctx.H - 170 };
    const panel = wide ? { x: ctx.W - 280, y: 24, w: 256, h: ctx.H - 48 } : { x: 20, y: 16, w: ctx.W - 40, h: 120 };
    const gap = cols > 5 || rows > 5 ? 10 : 14, ratio = 1.25;
    const cw = Math.min((area.w - gap * (cols - 1)) / cols, (area.h - gap * (rows - 1)) / rows / ratio), ch = cw * ratio;
    const gx = area.x + (area.w - (cols * cw + (cols - 1) * gap)) / 2, gy = area.y + (area.h - (rows * ch + (rows - 1) * gap)) / 2;
    const rect = (i) => ({ x: gx + (i % cols) * (cw + gap), y: gy + Math.floor(i / cols) * (ch + gap), w: cw, h: ch });
    const cur = { x: 0, y: 0, visible: !!ctx.tv };

    /* ------------------------------------------------------------- flow */
    const say = (m, t = 1.5) => { msg = m; msgT = t; if (ctx.announce) ctx.announce(m); };
    const hud = () => ctx.hud(multi ? { Turn: names[s.turn], Left: pairsLeft(s) } : { Moves: s.moves, Pairs: `${s.pairs[0]}/${s.deck.length / 2}`, ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    hud();
    function tap(i) {
      if (ended) return;
      if (wait > 0) { resolveMiss(); return; }
      const r = flip(s, i);
      if (r.result === "invalid") { if (s.owner[i] < 0 && !s.up.includes(i)) return; shakeC[i] = 0.3; ctx.sfx("click", { pitch: 0.6 }); return; }
      s = r.s; ctx.sfx("flip", { pitch: r.result === "first" ? 1 : 1.12 });
      if (r.result === "match") {
        const [a, b] = s.deck.map((_, k) => k).filter((k) => s.owner[k] >= 0 && pulse[k] === 0 && s.deck[k] === s.deck[i]);
        for (const k of [a, b]) if (k != null) pulse[k] = 1;
        ctx.later(() => { ctx.sfx("match", { pitch: 0.9 + Math.min(s.streak, 6) * 0.06 }); ctx.haptic("tap"); }, 200);
        if (!ctx.lowFx) for (const k of [a, b]) if (k != null) { const R = rect(k); fx.burst(R.x + R.w / 2, R.y + R.h / 2, { n: 14, color: [multi ? pcol(s.turn) : "#69db7c", "#fff", "#ffd43b"], speed: 170, life: 0.7, size: 4 }); }
        if (s.streak >= 2) say(s.streak >= 4 ? `${s.streak} in a row!` : multi ? `${names[s.turn]} goes again!` : "Two in a row!", 1.3);
        else if (multi) say(`${names[s.turn]} goes again`, 1.2);
        if (s.streak >= 4) ctx.badge("streak");
        if (isOver(s)) finish();
      } else if (r.result === "miss") wait = 1.1;
      hud(); ctx.save();
    }
    function resolveMiss() {
      wait = 0; s = hide(s); ctx.sfx("card", { pitch: 0.8 });
      if (multi) { banner = 1.4; ctx.sfx("whoosh"); }
      hud(); ctx.save();
    }
    function finish() {
      ended = true;
      ctx.later(() => {
        if (!multi) {
          if (ctx.diff >= 1 && s.misses <= 4) ctx.badge("perfect");
          if (ctx.diff === 2) ctx.badge("large");
          const pairs = s.deck.length / 2;
          ctx.end({ won: true, score: s.moves, title: s.moves === pairs ? "Flawless!" : s.misses <= pairs / 2 ? "Sharp memory!" : "Table cleared!", detail: `${s.moves} moves for ${pairs} pairs · ${s.misses} miss${s.misses === 1 ? "" : "es"} · best streak ${s.best}` });
        } else {
          if (ctx.diff === 2) ctx.badge("large");
          const top = leaders(s);
          const order = s.pairs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
          ctx.end({ title: top.length > 1 ? "It's a tie!" : names[top[0]] + " wins!", detail: order.map(([p, i]) => `${names[i]} ${p} pair${p === 1 ? "" : "s"}`).join(" · ") });
        }
      }, 1100);
    }
    const hit = (x, y) => { for (let i = 0; i < s.deck.length; i++) { const R = rect(i); if (x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h) return i; } return -1; };

    /* -------------------------------------------------------------- art */
    function drawCard(g, i, t) {
      const R = rect(i), k = fa[i];
      const sx = Math.abs(Math.cos(k * Math.PI)), face = k > 0.5;
      const own = s.owner[i];
      const bounce = pulse[i] > 0 ? Math.sin((1 - pulse[i]) * Math.PI) * 0.12 : 0;
      const shx = shakeC[i] > 0 ? Math.sin(shakeC[i] * 70) * 5 : 0;
      g.save(); g.translate(R.x + R.w / 2 + shx, R.y + R.h / 2); g.scale(Math.max(0.02, sx) * (1 + bounce), 1 + bounce);
      const w = R.w, h = R.h, r = w * 0.12;
      g.fillStyle = "rgba(0,0,0,.3)"; rr(g, -w / 2 + 3, -h / 2 + 5, w, h, r).fill();
      if (!face) {
        const gr = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        gr.addColorStop(0, BACK1); gr.addColorStop(1, BACK2);
        g.fillStyle = gr; rr(g, -w / 2, -h / 2, w, h, r).fill();
        g.save(); rr(g, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, r * 0.7).clip();
        g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 2;
        for (let d = -h; d < h + w; d += 14) { g.beginPath(); g.moveTo(-w / 2 + d, -h / 2); g.lineTo(-w / 2 + d - h, h / 2); g.moveTo(-w / 2 + d - h, -h / 2); g.lineTo(-w / 2 + d, h / 2); g.stroke(); }
        g.restore();
        g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2.5; rr(g, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, r * 0.7).stroke();
        // twin-cards emblem
        const e = w * 0.16;
        g.fillStyle = "rgba(255,255,255,.85)"; g.save(); g.rotate(-0.2); rr(g, -e * 1.2, -e * 0.8, e, e * 1.4, 3).fill(); g.restore();
        g.save(); g.rotate(0.2); rr(g, e * 0.2, -e * 0.8, e, e * 1.4, 3).fill(); g.restore();
      } else {
        g.fillStyle = own >= 0 && !multi ? "#effbf2" : CREAM; rr(g, -w / 2, -h / 2, w, h, r).fill();
        drawIcon(g, s.deck[i], 0, 0, Math.min(w, h) * 0.72);
        if (own >= 0) {
          const col = multi ? pcol(own) : P.good;
          g.strokeStyle = col; g.lineWidth = 5; rr(g, -w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5, r).stroke();
          if (multi) { circle(g, w / 2 - 14, -h / 2 + 14, 11, col); text(g, String(own + 1), w / 2 - 14, -h / 2 + 15, { size: 13, color: "#111", weight: 900 }); }
          else { g.strokeStyle = col; g.lineWidth = 3.5; g.beginPath(); g.moveTo(w / 2 - 22, -h / 2 + 14); g.lineTo(w / 2 - 15, -h / 2 + 20); g.lineTo(w / 2 - 6, -h / 2 + 8); g.stroke(); }
        }
      }
      g.restore();
      if (cur.visible && cur.x + cur.y * cols === i && !ended) { g.strokeStyle = "#fff"; g.lineWidth = 3.5 + Math.sin(t * 6); rr(g, R.x - 5, R.y - 5, R.w + 10, R.h + 10, R.w * 0.15).stroke(); }
    }
    function drawPanel(g, t) {
      g.fillStyle = "rgba(0,0,0,.25)"; rr(g, panel.x, panel.y, panel.w, panel.h, 18).fill();
      if (!multi) {
        const items = [["Moves", s.moves], ["Pairs", `${s.pairs[0]}/${s.deck.length / 2}`], ["Misses", s.misses], ["Streak", s.streak]];
        items.forEach(([k, v], j) => {
          const [x, y] = wide ? [panel.x + panel.w / 2, panel.y + 70 + j * 120] : [panel.x + panel.w * (j + 0.5) / 4, panel.y + panel.h / 2];
          text(g, k.toUpperCase(), x, y - 24, { size: 15, color: "rgba(255,250,240,.6)", weight: 700 });
          text(g, String(v), x, y + 14, { size: wide ? 44 : 38, color: CREAM, weight: 900 });
        });
        return;
      }
      const rowsN = n, ph = wide ? Math.min(74, (panel.h - 30) / rowsN) : panel.h, colsN = wide ? 1 : n;
      for (let i = 0; i < n; i++) {
        const [x, y, w, h] = wide ? [panel.x + 12, panel.y + 14 + i * ph, panel.w - 24, ph - 10] : [panel.x + 8 + i * ((panel.w - 16) / colsN), panel.y + 10, (panel.w - 16) / colsN - 8, panel.h - 20];
        const on = i === s.turn && !ended;
        g.fillStyle = on ? pcol(i) : "rgba(255,255,255,.07)"; rr(g, x, y, w, h, 14).fill();
        if (on) { g.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 5) * 0.4})`; g.lineWidth = 3; rr(g, x - 3, y - 3, w + 6, h + 6, 16).stroke(); }
        const ink = on ? "#111" : CREAM;
        g.font = "800 18px system-ui, sans-serif";
        let nm = names[i]; const maxW = wide ? w - 80 : w - 12; while (nm.length > 2 && g.measureText(nm).width > maxW) nm = nm.slice(0, -1);
        if (wide) {
          circle(g, x + 22, y + h / 2, 12, on ? "rgba(0,0,0,.2)" : pcol(i)); text(g, String(i + 1), x + 22, y + h / 2 + 1, { size: 14, color: "#111", weight: 900 });
          text(g, nm, x + 44, y + h / 2 + 1, { size: 18, color: ink, weight: 800, align: "left" });
          text(g, String(s.pairs[i]), x + w - 16, y + h / 2 + 1, { size: 26, color: ink, weight: 900, align: "right" });
        } else {
          text(g, nm, x + w / 2, y + 26, { size: n > 4 ? 14 : 17, color: ink, weight: 800 });
          text(g, String(s.pairs[i]), x + w / 2, y + h - 30, { size: 34, color: on ? ink : pcol(i), weight: 900 });
        }
      }
    }

    return {
      get animating() { return true; },
      debug: { get s() { return s; }, tap, resolveMiss, peek: (v) => { peek = v; } },
      update(dt) {
        for (let i = 0; i < fa.length; i++) {
          const want = peek || s.owner[i] >= 0 || s.up.includes(i) ? 1 : 0;
          fa[i] += clamp(want - fa[i], -dt * 5, dt * 5);
          if (pulse[i] > 0) pulse[i] = Math.max(0, pulse[i] - dt * 2.5);
          if (shakeC[i] > 0) shakeC[i] = Math.max(0, shakeC[i] - dt);
        }
        if (wait > 0) { wait -= dt; if (wait <= 0) resolveMiss(); }
        if (banner > 0) banner = Math.max(0, banner - dt);
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (ended) return;
        if (["up", "down", "left", "right"].includes(b)) {
          if (!cur.visible) { cur.visible = true; return; }
          const dx = b === "left" ? -1 : b === "right" ? 1 : 0, dy = b === "up" ? -1 : b === "down" ? 1 : 0;
          cur.x = clamp(cur.x + dx, 0, cols - 1); cur.y = clamp(cur.y + dy, 0, rows - 1); ctx.sfx("tick");
        } else if (b === "a" && !repeat) {
          if (wait > 0) return resolveMiss();
          if (!cur.visible) { cur.visible = true; return; }
          tap(cur.x + cur.y * cols);
        }
      },
      pointer(type, x, y) {
        if (type !== "down" || ended) return;
        const i = hit(x, y);
        if (i >= 0) { cur.visible = false; cur.x = i % cols; cur.y = Math.floor(i / cols); tap(i); }
        else if (wait > 0) resolveMiss();
      },
      serialize: () => ({ s }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bg = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, Math.max(W, H) * 0.75);
        bg.addColorStop(0, FELT1); bg.addColorStop(1, FELT2);
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "rgba(255,255,255,.025)";
        for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
        for (let i = 0; i < s.deck.length; i++) drawCard(g, i, t);
        fx.draw(g);
        drawPanel(g, t);
        if (wait > 0 && !multi) { /* quiet */ }
        if (banner > 0 && multi && !ended) {
          const a = Math.min(1, banner * 3, (1.4 - banner) * 6);
          g.globalAlpha = a;
          const bw = Math.min(area.w - 20, 440), bx = area.x + area.w / 2 - bw / 2, by = area.y + area.h / 2 - 44;
          g.fillStyle = "rgba(0,0,0,.72)"; rr(g, bx, by, bw, 88, 22).fill();
          g.strokeStyle = pcol(s.turn); g.lineWidth = 4; rr(g, bx, by, bw, 88, 22).stroke();
          g.fillStyle = pcol(s.turn); rr(g, bx + 16, by + 16, 10, 56, 5).fill(); rr(g, bx + bw - 26, by + 16, 10, 56, 5).fill();
          text(g, `${names[s.turn]}'s turn`, bx + bw / 2, by + 45, { size: 30, color: "#fff", weight: 900 });
          g.globalAlpha = 1;
        }
        if (msg) {
          g.globalAlpha = clamp(msgT * 3, 0, 1);
          const cx = area.x + area.w / 2, cy = wide ? H - 4 - 14 : panel.y + panel.h + 2 + 0;
          g.font = "800 18px system-ui, sans-serif";
          const mw = g.measureText(msg).width + 36;
          g.fillStyle = "rgba(0,0,0,.65)"; rr(g, cx - mw / 2, cy - 16, mw, 32, 16).fill();
          text(g, msg, cx, cy + 1, { size: 18, color: "#ffd43b", weight: 800 });
          g.globalAlpha = 1;
        }
      },
    };
  },
};
