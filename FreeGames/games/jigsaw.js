// Piecework — a relaxing jigsaw. Original procedural pictures (or your own photo, which
// never leaves the device), real tab-and-blank pieces, snapping groups, edge filter,
// ghost preview, optional rotation, and a remote-friendly cursor.
import * as J from "../logic/jigsaw.js";
import { paint, STYLE_NAMES } from "../logic/jigsaw-art.js";
import { mulberry32 } from "../lib/rng.js";
import { text, rr, particles, clamp, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const PHOTO_MAX = 1600, SAVE_LIMIT = 400 * 1024;

export default {
  size: (aspect) => (aspect > 1.1 ? [Math.round(Math.min(1500, Math.max(1100, 800 * aspect))), 800] : [560, Math.round(Math.min(1250, Math.max(860, 560 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): piece counts drive every loop, and a saved
  // photo must be an image held in the save itself (a data: URL), never an address to fetch.
  validate(s) {
    if (s.pieces == null) return true;
    if (!V.int(s.cols, 2, 40) || !V.int(s.rows, 2, 40) || s.cols * s.rows > 400 || !V.num(s.ph, 0.1, 10)) return false;
    if (s.photo != null && !(typeof s.photo === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s.photo))) return false;
    const n = s.cols * s.rows;
    return V.arr(s.pieces, n, n) && s.pieces.every((p) => Array.isArray(p) && V.int(p[0], 0, s.cols - 1) && V.int(p[1], 0, s.rows - 1) && V.num(p[2], -1e4, 1e4) && V.num(p[3], -1e4, 1e4) && V.int(p[4] ?? 0, 0, 3) && V.int(p[5] ?? 0, -1, 1e6))
      && (s.order == null || V.ints(s.order, n, 0, n - 1)) && V.obj(s.E);
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const count = J.COUNTS[ctx.diff] ?? 35;
    const rotateOn = ctx.opt("rotate") === "on";
    const photoMode = ctx.mode === "photo" && !ctx.daily;
    const big = ctx.bigUI ? 1.15 : 1;
    const TB = Math.round((wide ? 64 : 72) * big); // toolbar height
    const fx = particles(ctx.lowFx ? 80 : 500);

    let phase = "loading"; // loading | pick | play | done
    let img = null, imgAspect = 4 / 3, photoURL = null, style = null, artSeed = 0;
    let st = null, BX = 0, BY = 0, PW = 1, BWpx = 1, BHpx = 1, tray = null;
    let sprites = [], order = [];
    let edgesOnly = false, ghost = false, drops = 0, lastSec = -1, doneT = 0;
    let drag = null; // { g, lastX, lastY, sx, sy, moved, pid, src: "pointer"|"cursor" }
    const cur = { x: W * 0.7, y: H * 0.5, on: !!ctx.tv, vx: 0, vy: 0, held: 0 };
    let cycleIdx = -1, flash = null, pressedBtn = null, hover = null;

    /* -------------------------------------------------------- toolbar */
    function buttons() {
      const list = [
        { id: "edges", label: "Edges", on: edgesOnly },
        { id: "ghost", label: "Ghost", on: ghost },
        { id: "spread", label: "Spread" },
      ];
      if (photoMode) list.push({ id: "photo", label: "New photo" });
      const bh = Math.round((wide ? 46 : 54) * big), gap = 10;
      const bw = wide ? 132 * big : Math.min(150, (W - 24 - gap * (list.length - 1)) / list.length);
      const total = list.length * bw + (list.length - 1) * gap;
      const x0 = wide ? W - total - 18 : (W - total) / 2;
      list.forEach((b, i) => Object.assign(b, { x: x0 + i * (bw + gap), y: (TB - bh) / 2 + 2, w: bw, h: bh }));
      return list;
    }
    const btnAt = (x, y) => (phase === "play" ? buttons().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) : null);
    function pressButton(id) {
      if (id === "edges") { edgesOnly = !edgesOnly; ctx.sfx("click"); ctx.toast(edgesOnly ? "Showing edge pieces only" : "Showing all pieces"); }
      else if (id === "ghost") { ghost = !ghost; ctx.sfx("click"); }
      else if (id === "spread") { spread(); }
      else if (id === "photo") { pickPhoto(); }
      ctx.save();
    }

    /* -------------------------------------------------------- layout */
    function layoutBoard() {
      const ax = 20, ay = TB + 14;
      const aw = wide ? W * 0.56 - 30 : W - 32, ah = wide ? H - ay - 20 : H * 0.44;
      let bw = aw, bh = aw / imgAspect;
      if (bh > ah) { bh = ah; bw = ah * imgAspect; }
      BWpx = bw; BHpx = bh;
      BX = wide ? ax + (aw - bw) / 2 : (W - bw) / 2; BY = ay + (wide ? (ah - bh) / 2 : 0);
      tray = wide ? { x: BX + bw + 26, y: TB + 10, w: W - (BX + bw + 26) - 12, h: H - TB - 20 } : { x: 12, y: BY + bh + 22, w: W - 24, h: H - (BY + bh + 22) - 12 };
    }
    const toX = (x) => BX + x * PW, toY = (y) => BY + y * PW;
    const fromX = (X) => (X - BX) / PW, fromY = (Y) => (Y - BY) / PW;

    /* --------------------------------------------------- picture prep */
    function makeArt() {
      const scale = Math.min(2, 2400 / BWpx);
      const c = document.createElement("canvas");
      c.width = Math.round(BWpx * scale); c.height = Math.round(BHpx * scale);
      style = paint(c.getContext("2d"), c.width, c.height, mulberry32(artSeed), style || undefined);
      return c;
    }
    function fromImage(im) {
      // crop to a sensible aspect and downscale
      let a = im.width / im.height;
      const ca = clamp(a, 0.62, 1.6);
      let sw = im.width, sh = im.height, sx = 0, sy = 0;
      if (a > ca) { sw = im.height * ca; sx = (im.width - sw) / 2; } else if (a < ca) { sh = im.width / ca; sy = (im.height - sh) / 2; }
      const k = Math.min(1, PHOTO_MAX / Math.max(sw, sh));
      const c = document.createElement("canvas");
      c.width = Math.round(sw * k); c.height = Math.round(sh * k);
      c.getContext("2d").drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return c;
    }
    function compressForSave(c) {
      for (const [maxSide, q] of [[1024, 0.8], [900, 0.65], [720, 0.55]]) {
        const k = Math.min(1, maxSide / Math.max(c.width, c.height));
        const t = document.createElement("canvas");
        t.width = Math.round(c.width * k); t.height = Math.round(c.height * k);
        t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
        try { const url = t.toDataURL("image/jpeg", q); if (url.length <= SAVE_LIMIT) return url; } catch { return null; }
      }
      return null; // too big: this photo puzzle can't be continued later
    }

    function buildSprites() {
      const dpr = Math.min(2, Math.max(1, ctx.canvas.width / W));
      const phPx = st.ph * PW, k = Math.min(PW, phPx), pad = Math.ceil(k * 0.32);
      const sx = img.width / BWpx, sy = img.height / BHpx;
      sprites = st.pieces.map((p) => {
        const c = document.createElement("canvas");
        c.width = Math.ceil((PW + pad * 2) * dpr); c.height = Math.ceil((phPx + pad * 2) * dpr);
        const g = c.getContext("2d");
        g.scale(dpr, dpr); g.translate(pad, pad);
        const o = J.pieceOutline(st.E, p.c, p.r, PW, phPx);
        const path = new Path2D();
        path.moveTo(...o.start);
        for (const [c1, c2, e] of o.segs) path.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
        path.closePath();
        g.save(); g.clip(path);
        const x0 = p.c * PW - pad, y0 = p.r * phPx - pad;
        g.drawImage(img, x0 * sx, y0 * sy, (PW + pad * 2) * sx, (phPx + pad * 2) * sy, -pad, -pad, PW + pad * 2, phPx + pad * 2);
        // inner bevel
        g.lineWidth = Math.max(2, k * 0.05);
        g.translate(1.2, 1.2); g.strokeStyle = "rgba(255,255,255,.38)"; g.stroke(path);
        g.translate(-2.4, -2.4); g.strokeStyle = "rgba(0,0,0,.38)"; g.stroke(path);
        g.restore();
        g.lineWidth = 1; g.strokeStyle = "rgba(0,0,0,.45)"; g.stroke(path);
        return { c, pad, path };
      });
    }

    /* ------------------------------------------------------ puzzle setup */
    // Even spread: a jittered grid over the tray, cells handed out in random order.
    function scatterSlots(rng, n) {
      const m = PW * 0.55, tw = Math.max(1, tray.w - m * 2), th = Math.max(1, tray.h - m * 2);
      const cols = Math.max(1, Math.round(Math.sqrt(n * tw / th))), rows = Math.max(1, Math.ceil(n / cols));
      const cw = tw / cols, ch = th / rows, out = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: fromX(tray.x + m + (c + 0.5 + (rng() - 0.5) * 0.5) * cw), y: fromY(tray.y + m + (r + 0.5 + (rng() - 0.5) * 0.5) * ch) });
      return rng.shuffle(out).slice(0, n);
    }
    function scatterPos(rng) {
      const m = PW * 0.6;
      const X = tray.x + m + rng() * Math.max(1, tray.w - m * 2), Y = tray.y + m + rng() * Math.max(1, tray.h - m * 2);
      return { x: fromX(X), y: fromY(Y) };
    }
    function startPuzzle(fresh) {
      layoutBoard();
      const aspect = imgAspect;
      if (fresh) {
        const { cols, rows } = J.gridFor(count, aspect);
        PW = BWpx / cols;
        const ph = (BHpx / rows) / PW;
        const r = mulberry32(artSeed ^ 0x5bd1e995);
        const slots = scatterSlots(r, cols * rows);
        st = J.newPuzzle(r, cols, rows, ph, (i) => slots[i], rotateOn);
        order = r.shuffle(st.pieces.map((_, i) => i));
        // edge pieces a little more likely on top so the frame is easy to start
        order.sort((a, b) => (J.isEdge(st, st.pieces[a]) ? 1 : 0) - (J.isEdge(st, st.pieces[b]) ? 1 : 0));
      } else PW = BWpx / st.cols;
      buildSprites();
      clampAll();
      phase = "play";
      hud();
    }
    function hud() {
      if (!st) return ctx.hud({ Pieces: count });
      ctx.hud({ Placed: `${J.placedCount(st)}/${st.pieces.length}`, Time: fmt(ctx.time) });
    }
    const fmt = (s) => { s = Math.floor(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

    /* ----------------------------------------------------- photo picker */
    function pickPhoto() {
      try {
        const inp = document.createElement("input");
        inp.type = "file"; inp.accept = "image/*";
        inp.style.cssText = "position:fixed;left:-9999px;opacity:0;width:1px;height:1px";
        document.body.appendChild(inp);
        const cleanup = () => { setTimeout(() => inp.remove(), 0); };
        inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; cleanup(); if (f) loadFile(f); });
        inp.addEventListener("cancel", cleanup);
        inp.click();
      } catch { ctx.toast("Couldn't open the photo picker"); }
    }
    function loadFile(f) {
      const url = URL.createObjectURL(f);
      const im = new Image();
      phase = "loading"; ctx.dirty();
      im.onload = () => {
        URL.revokeObjectURL(url);
        img = fromImage(im);
        imgAspect = img.width / img.height;
        photoURL = compressForSave(img);
        style = null;
        artSeed = (ctx.rng() * 2 ** 31) | 0;
        ctx.time = 0; // the clock starts with the puzzle, not with the file picker
        edgesOnly = false; drops = 0; photoArt = false;
        startPuzzle(true);
        if (!photoURL) ctx.toast("Big photo: this puzzle can't be continued later");
        ctx.sfx("deal"); ctx.save(); ctx.dirty();
      };
      im.onerror = () => { URL.revokeObjectURL(url); phase = img ? "play" : "pick"; ctx.toast("That file isn't an image this browser can read"); ctx.dirty(); };
      im.src = url;
    }

    /* ----------------------------------------------------- piece helpers */
    const isLoose = (p) => !p.placed;
    const visible = (p) => !edgesOnly || p.placed || J.isEdge(st, p) || (drag && p.g === drag.g);
    function pieceAt(X, Y) {
      const x = fromX(X), y = fromY(Y);
      for (let k = order.length - 1; k >= 0; k--) {
        const p = st.pieces[order[k]];
        if (!isLoose(p) || !visible(p)) continue;
        let dx = x - p.x, dy = y - p.y;
        for (let r = 0; r < p.rot; r++) { const t = dx; dx = dy; dy = -t; } // undo rotation
        if (Math.abs(dx) <= 0.55 && Math.abs(dy) <= st.ph * 0.55) return p;
      }
      return null;
    }
    function nearestLoose(X, Y, maxD) {
      let best = null, bd = maxD;
      for (const p of st.pieces) {
        if (!isLoose(p) || !visible(p)) continue;
        const d = Math.hypot(toX(p.x) - X, toY(p.y) - Y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }
    function raise(g) {
      const top = [], rest = [];
      for (const i of order) (st.pieces[i].g === g ? top : rest).push(i);
      order = rest.concat(top);
    }
    function clampGroup(g) {
      const ps = J.groupOf(st, g);
      if (!ps.length || ps[0].placed) return;
      const m = PW * 0.35;
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (const p of ps) { minX = Math.min(minX, toX(p.x)); maxX = Math.max(maxX, toX(p.x)); minY = Math.min(minY, toY(p.y)); maxY = Math.max(maxY, toY(p.y)); }
      let dx = 0, dy = 0;
      if (minX < m) dx = m - minX; else if (maxX > W - m) dx = W - m - maxX;
      if (minY < TB + m) dy = TB + m - minY; else if (maxY > H - m) dy = H - m - maxY;
      if (dx || dy) J.moveGroup(st, g, dx / PW, dy / PW);
    }
    function clampAll() { for (const g of new Set(st.pieces.map((p) => p.g))) clampGroup(g); }
    function spread() {
      const r = mulberry32((ctx.time * 1000) | 0);
      // single loose pieces get re-spread over the tray; built clusters stay where they are
      const singles = st.pieces.filter((p) => !p.placed && J.groupOf(st, p.g).length === 1);
      const slots = scatterSlots(r, singles.length);
      singles.forEach((p, i) => { p.x = slots[i].x; p.y = slots[i].y; });
      order = order.filter((i) => !singles.includes(st.pieces[i])).concat(singles.map((p) => st.pieces.indexOf(p)));
      ctx.sfx("deal");
    }

    /* ------------------------------------------------------- drag & drop */
    function grab(p, X, Y, src) {
      raise(p.g);
      drag = { g: p.g, pid: st.pieces.indexOf(p), lastX: X, lastY: Y, sx: X, sy: Y, moved: false, src, t: performance.now() };
      ctx.sfx("select", { vol: 0.5 });
      ctx.haptic("tap");
    }
    function dragTo(X, Y) {
      if (!drag) return;
      J.moveGroup(st, drag.g, (X - drag.lastX) / PW, (Y - drag.lastY) / PW);
      drag.lastX = X; drag.lastY = Y;
      if (Math.hypot(X - drag.sx, Y - drag.sy) > 8) drag.moved = true;
    }
    function drop() {
      if (!drag) return;
      const g = drag.g, p = st.pieces[drag.pid];
      const tap = !drag.moved && drag.src === "pointer" && performance.now() - drag.t < 400;
      drag = null;
      if (tap && rotateOn) { J.rotateGroup(st, g, p); ctx.sfx("flip"); clampGroup(g); ctx.save(); return; }
      const before = J.placedCount(st);
      const res = J.snap(st, p.g, 0.3);
      const gNow = p.g;
      clampGroup(gNow);
      drops++;
      if (res.placed && J.placedCount(st) > before) {
        ctx.sfx("place", { pitch: 1.1 }); ctx.haptic("success");
        sparkle(gNow, "#ffe7a3");
      } else if (res.joined) { ctx.sfx("place"); ctx.haptic("tap"); sparkle(gNow, "#ffffff"); }
      else ctx.sfx("thud", { vol: 0.35 });
      hud();
      if (J.isComplete(st)) complete();
      else ctx.save();
    }
    function sparkle(g, col) {
      flash = { g, t: 0 };
      if (ctx.lowFx) return;
      const ps = J.groupOf(st, g);
      const n = Math.min(ps.length, 6);
      for (let k = 0; k < n; k++) { const p = ps[(Math.random() * ps.length) | 0]; fx.burst(toX(p.x), toY(p.y), { n: 8, color: [col, "#fff"], speed: 90, life: 0.45, size: 3 }); }
    }
    function complete() {
      phase = "done"; doneT = 0;
      ctx.sfx("combo"); ctx.haptic("success");
      ctx.badge("done");
      if (st.pieces.length >= 130) ctx.badge("master");
      if (photoMode) ctx.badge("photo");
      if (!ctx.lowFx) for (let k = 0; k < 10; k++) fx.burst(BX + Math.random() * BWpx, BY + Math.random() * BHpx, { n: 14, color: ["#ff6b8b", "#ffd43b", "#69db7c", "#4dabf7", "#da77f2", "#fff"], speed: 220, life: 1.1, size: 5, gravity: 220 });
      const name = photoMode ? "your photo" : STYLE_NAMES[style] || "the picture";
      ctx.later(() => ctx.end({ won: true, title: "Picture complete!", detail: `${st.pieces.length} pieces · ${name}${rotateOn ? " · with rotation" : ""}` }), 1800);
    }

    /* ------------------------------------------------------------ input */
    function pointer(type, X, Y) {
      if (phase === "pick") {
        if (type !== "up") return;
        const b = pickButtons().find((b) => X >= b.x && X <= b.x + b.w && Y >= b.y && Y <= b.y + b.h);
        if (b) b.id === "choose" ? pickPhoto() : useArtInstead();
        return;
      }
      if (phase !== "play") return;
      if (type === "down") {
        cur.on = false;
        const b = btnAt(X, Y);
        if (b) { pressedBtn = b.id; return; }
        const p = pieceAt(X, Y);
        if (p) grab(p, X, Y, "pointer");
      } else if (type === "move") {
        if (drag && drag.src === "pointer") dragTo(X, Y);
        else hover = pieceAt(X, Y) ? "piece" : null;
      } else if (type === "up") {
        if (pressedBtn) { const b = btnAt(X, Y); if (b && b.id === pressedBtn) pressButton(b.id); pressedBtn = null; return; }
        if (drag && drag.src === "pointer") { dragTo(X, Y); drop(); }
      }
    }
    function button(b, p, repeat) {
      if (phase === "pick") {
        if (b === "a" && !repeat) pickPhoto();
        else if (b === "b" && !repeat) useArtInstead();
        return;
      }
      if (phase !== "play") return;
      const wasOff = !cur.on;
      cur.on = true;
      if (["up", "down", "left", "right"].includes(b)) {
        if (!repeat && !wasOff) { const step = PW * 0.2 + 6; moveCursor(b === "left" ? -step : b === "right" ? step : 0, b === "up" ? -step : b === "down" ? step : 0); }
        return;
      }
      if (repeat) return;
      if (b === "a") {
        if (drag && drag.src === "cursor") { drop(); return; }
        const bt = btnAt(cur.x, cur.y);
        if (bt) { pressButton(bt.id); return; }
        const q = pieceAt(cur.x, cur.y) || nearestLoose(cur.x, cur.y, PW * 2.2 + 40);
        if (!q) { ctx.sfx("error", { vol: 0.4 }); return; }
        cur.x = toX(q.x); cur.y = toY(q.y);
        grab(q, cur.x, cur.y, "cursor");
      } else if (b === "c") {
        if (drag) return;
        const reps = [];
        const seen = new Set();
        for (const p of st.pieces) if (isLoose(p) && visible(p) && !seen.has(p.g)) { seen.add(p.g); reps.push(p); }
        if (!reps.length) return;
        cycleIdx = (cycleIdx + 1) % reps.length;
        const q = reps[cycleIdx];
        cur.x = toX(q.x); cur.y = toY(q.y);
        raise(q.g); ctx.sfx("tick");
      } else if (b === "b") {
        if (drag && rotateOn) { const q = st.pieces[drag.pid]; J.rotateGroup(st, drag.g, q); ctx.sfx("flip"); }
        else pressButton("edges");
      }
    }
    function moveCursor(dx, dy) {
      cur.x = clamp(cur.x + dx, 4, W - 4); cur.y = clamp(cur.y + dy, 4, H - 4);
      if (drag && drag.src === "cursor") dragTo(cur.x, cur.y);
    }
    function key(e) {
      if (phase !== "play" || e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = (e.key || "").toLowerCase();
      if (k === "e") { pressButton("edges"); return true; }
      if (k === "g") { pressButton("ghost"); return true; }
      if (k === "r" && rotateOn && drag) { const q = st.pieces[drag.pid]; J.rotateGroup(st, drag.g, q); ctx.sfx("flip"); return true; }
      return false;
    }

    /* ------------------------------------------------------ pick screen */
    function pickButtons() {
      const bw = Math.min(W - 60, 380), bh = 70 * big;
      return [
        { id: "choose", label: "Choose a photo", x: (W - bw) / 2, y: H / 2 + 10, w: bw, h: bh, primary: true },
        { id: "art", label: "Use original art", x: (W - bw) / 2, y: H / 2 + 30 + bh, w: bw, h: bh * 0.8 },
      ];
    }
    function useArtInstead() {
      artSeed = (ctx.rng() * 2 ** 31) | 0;
      imgAspect = 4 / 3; layoutBoard(); img = makeArt(); photoURL = null; ctx.time = 0;
      startPuzzle(true); ctx.save();
      photoArt = true;
    }
    let photoArt = false;

    /* ------------------------------------------------------------ init */
    if (saved && saved.pieces) {
      artSeed = saved.artSeed; style = saved.style || null; imgAspect = saved.aspect || 4 / 3; edgesOnly = !!saved.edgesOnly; ghost = !!saved.ghost; drops = saved.drops || 0;
      photoArt = !!saved.photoArt;
      const ph = saved.ph;
      st = { cols: saved.cols, rows: saved.rows, ph, E: saved.E, pieces: saved.pieces.map(([c, r, x, y, rot, g, pl]) => ({ c, r, x, y, rot, g, placed: !!pl })) };
      order = saved.order || st.pieces.map((_, i) => i);
      layoutBoard();
      if (saved.photo) {
        photoURL = saved.photo;
        const im = new Image();
        im.onload = () => { img = fromImage(im); imgAspect = saved.aspect || img.width / img.height; startPuzzle(false); ctx.dirty(); };
        im.onerror = () => { phase = "pick"; st = null; ctx.dirty(); };
        im.src = saved.photo;
      } else { img = makeArt(); startPuzzle(false); }
    } else if (photoMode) {
      phase = "pick";
    } else {
      artSeed = (ctx.rng() * 2 ** 31) | 0;
      imgAspect = 4 / 3; layoutBoard();
      img = makeArt();
      startPuzzle(true);
    }
    hud();

    /* ------------------------------------------------------------ draw */
    function drawTable(g) {
      const bg = g.createRadialGradient(W * 0.45, H * 0.45, 60, W / 2, H / 2, Math.max(W, H) * 0.8);
      bg.addColorStop(0, "#2a2f3a"); bg.addColorStop(1, "#12141b");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, W, TB);
      g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(0, TB - 1, W, 1);
    }
    function drawPiece(g, p, lift) {
      const s = sprites[st.pieces.indexOf(p)];
      if (!s) return;
      const phPx = st.ph * PW;
      g.save();
      g.translate(toX(p.x), toY(p.y));
      if (p.rot) g.rotate(p.rot * Math.PI / 2);
      if (lift && !ctx.lowFx) { g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 14; g.shadowOffsetY = 6; }
      g.drawImage(s.c, -PW / 2 - s.pad, -phPx / 2 - s.pad, PW + s.pad * 2, phPx + s.pad * 2);
      g.restore();
    }
    function draw(g) {
      const t = performance.now() / 1000;
      drawTable(g);
      if (phase === "pick" || (phase === "loading" && !st)) {
        text(g, "Piecework", W / 2, H / 2 - 120, { size: 44, color: "#fff", weight: 800 });
        if (phase === "loading") { text(g, "Preparing your puzzle…", W / 2, H / 2 - 50, { size: 20, color: "rgba(255,255,255,.7)" }); return; }
        text(g, "Turn one of your photos into a jigsaw.", W / 2, H / 2 - 66, { size: wide ? 20 : 17, color: "rgba(255,255,255,.8)", weight: 600 });
        text(g, "It stays on this device: nothing is uploaded.", W / 2, H / 2 - 36, { size: wide ? 16 : 14, color: "rgba(255,255,255,.55)", weight: 500 });
        for (const b of pickButtons()) {
          g.fillStyle = b.primary ? "#c2255c" : "rgba(255,255,255,.1)"; rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: b.primary ? 22 : 18, color: "#fff" });
        }
        if (cur.on || ctx.tv) text(g, "A: choose a photo · B: original art", W / 2, H - 40, { size: 15, color: "rgba(255,255,255,.5)" });
        return;
      }
      if (!st) return;
      // board
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, BX - 10, BY - 10, BWpx + 20, BHpx + 20, 14).fill();
      g.fillStyle = "#1a1d25"; g.fillRect(BX, BY, BWpx, BHpx);
      g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 1;
      for (let c = 1; c < st.cols; c++) { g.beginPath(); g.moveTo(BX + c * PW, BY); g.lineTo(BX + c * PW, BY + BHpx); g.stroke(); }
      for (let r = 1; r < st.rows; r++) { g.beginPath(); g.moveTo(BX, BY + r * st.ph * PW); g.lineTo(BX + BWpx, BY + r * st.ph * PW); g.stroke(); }
      if (ghost || phase === "done") { g.globalAlpha = phase === "done" ? Math.min(1, doneT / 1.2) : 0.22; g.drawImage(img, BX, BY, BWpx, BHpx); g.globalAlpha = 1; }
      // placed pieces under loose ones
      if (phase !== "done" || doneT < 1.2) for (const i of order) { const p = st.pieces[i]; if (p.placed) drawPiece(g, p, false); }
      for (const i of order) {
        const p = st.pieces[i];
        if (p.placed) continue;
        if (!visible(p)) continue;
        drawPiece(g, p, drag && p.g === drag.g);
      }
      if (edgesOnly) {
        const hidden = st.pieces.filter((p) => !p.placed && !visible(p)).length;
        if (hidden) text(g, `${hidden} inner pieces hidden`, tray.x + tray.w / 2, tray.y + tray.h - 14, { size: 14, color: "rgba(255,255,255,.45)" });
      }
      if (flash) {
        const k = 1 - flash.t / 0.5;
        if (k > 0) for (const p of J.groupOf(st, flash.g)) { g.globalAlpha = k * 0.35; g.fillStyle = "#fff"; g.fillRect(toX(p.x) - PW / 2, toY(p.y) - st.ph * PW / 2, PW, st.ph * PW); }
        g.globalAlpha = 1;
      }
      fx.draw(g);
      // toolbar
      for (const b of buttons()) {
        g.fillStyle = b.on ? "#c2255c" : pressedBtn === b.id ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.1)";
        rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
        text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: (wide ? 17 : 17) * big, color: "#fff" });
      }
      if (wide) {
        text(g, photoMode && !photoArt ? "Your photo" : STYLE_NAMES[style] || "", 22, TB / 2 + 2, { size: 18 * big, color: "rgba(255,255,255,.85)", align: "left" });
        text(g, `${J.placedCount(st)} / ${st.pieces.length} placed`, 22 + 190 * big, TB / 2 + 2, { size: 15 * big, color: "rgba(255,255,255,.5)", align: "left", weight: 600 });
      }
      // first-moments hint
      if (drops < 2 && phase === "play") {
        const msg = cur.on ? "D-pad moves the hand · A picks up / drops · C jumps to the next piece" : "Drag pieces onto the board · matching pieces click together";
        const y = wide ? H - 22 : tray.y - 10;
        g.fillStyle = "rgba(0,0,0,.45)"; const tw = Math.min(W - 20, msg.length * (wide ? 8.4 : 7.4) + 30); rr(g, (wide ? BX + BWpx / 2 : W / 2) - tw / 2, y - 14, tw, 28, 14).fill();
        text(g, msg, wide ? BX + BWpx / 2 : W / 2, y + 1, { size: wide ? 15 : 13, color: "rgba(255,255,255,.85)", weight: 600 });
      }
      // remote cursor
      if (cur.on && phase === "play") {
        const holding = drag && drag.src === "cursor";
        g.save(); g.translate(cur.x, cur.y);
        g.strokeStyle = holding ? "#ffd166" : "#fff"; g.lineWidth = (holding ? 4 : 3) * big;
        g.globalAlpha = 0.9;
        g.beginPath(); g.arc(0, 0, (holding ? 22 + Math.sin(t * 8) * 2 : 16 + Math.sin(t * 5) * 2) * big, 0, TAU); g.stroke();
        g.fillStyle = "#c2255c"; g.beginPath(); g.arc(0, 0, 5 * big, 0, TAU); g.fill();
        g.restore();
        if (!holding) {
          const q = pieceAt(cur.x, cur.y) || nearestLoose(cur.x, cur.y, PW * 2.2 + 40);
          if (q) { g.strokeStyle = `rgba(255,214,102,${0.6 + Math.sin(t * 6) * 0.3})`; g.lineWidth = 3; rr(g, toX(q.x) - PW * 0.55, toY(q.y) - st.ph * PW * 0.55, PW * 1.1, st.ph * PW * 1.1, 8).stroke(); }
        }
      }
    }

    return {
      get animating() { return phase === "loading" || phase === "done" || !!drag || cur.on || fx.list.length > 0 || !!flash; },
      update(dt) {
        fx.update(dt);
        if (flash) { flash.t += dt; if (flash.t > 0.5) flash = null; }
        if (phase === "done") doneT += dt;
        if (phase === "play") {
          const s = Math.floor(ctx.time);
          if (s !== lastSec) { lastSec = s; hud(); }
          // smooth D-pad cursor with acceleration
          const dx = (ctx.held("right") ? 1 : 0) - (ctx.held("left") ? 1 : 0), dy = (ctx.held("down") ? 1 : 0) - (ctx.held("up") ? 1 : 0);
          if (dx || dy) {
            cur.held += dt; cur.on = true;
            const sp = (220 + Math.min(1, cur.held / 0.9) * 680) * (W / 1280 + 0.3) * dt;
            const n = Math.hypot(dx, dy);
            if (cur.held > 0.12) moveCursor(dx / n * sp, dy / n * sp);
          } else cur.held = 0;
        }
      },
      button, pointer, key, draw,
      serialize() {
        if (!st || phase === "pick") return null;
        if (photoMode && !photoArt && !photoURL) return null;
        const r3 = (v) => Math.round(v * 1000) / 1000;
        return {
          v: 1, cols: st.cols, rows: st.rows, ph: st.ph, E: st.E, aspect: imgAspect, artSeed, style, photo: photoMode && !photoArt ? photoURL : null, photoArt,
          pieces: st.pieces.map((p) => [p.c, p.r, r3(p.x), r3(p.y), p.rot, p.g, p.placed ? 1 : 0]), order, edgesOnly, ghost, drops,
        };
      },
      // test hooks
      get st() { return st; },
      geom: () => ({ BX, BY, PW, TB, ph: st && st.ph }),
      homeXY: (i) => { const p = st.pieces[i], h = J.home(st, p); return [toX(h.x), toY(h.y)]; },
      pieceXY: (i) => { const p = st.pieces[i]; return [toX(p.x), toY(p.y)]; },
      get phase() { return phase; },
      get heldPiece() { return drag ? drag.pid : -1; },
      get cursor() { return { x: cur.x, y: cur.y }; },
      loadFile,
    };
  },
};
