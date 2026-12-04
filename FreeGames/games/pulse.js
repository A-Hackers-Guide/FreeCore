// Pulse Lanes — four-lane rhythm game. Songs are composed from seeded presets
// (logic/pulse.js) and played live through our own WebAudio graph; the chart
// comes from the same composition, and every press is judged against the
// AudioContext clock (or a steady performance clock when audio is off).
import { SONGS, jamSong, composeSong, makeChart, judge, accuracy, grade, comboMul, WINDOWS, POINTS, LANES } from "../logic/pulse.js";
import { particles, text, rr, circle, shade, alpha, clamp, TAU } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const DIFF_NAMES = ["Easy", "Normal", "Hard"];
const KEY_LANE = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const BTN_LANE = { left: 0, down: 1, up: 2, right: 3 };
const KEY_LABEL = ["D", "F", "J", "K"];
const SPEEDS = [[0.75, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.65, "Blazing"]];
const JCOL = { perfect: "#7cf7ff", great: "#8cff9e", good: "#ffd36b", miss: "#ff6b81" };
const JTXT = { perfect: "PERFECT", great: "GREAT", good: "GOOD", miss: "MISS" };
const LEAD_IN = 2.2; // seconds before step 0

/* --------------------------------------------------------------- audio */
function createEngine() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ac;
  try { ac = new AC(); } catch { return null; }
  const master = ac.createGain();
  const comp = ac.createDynamicsCompressor();
  master.connect(comp); comp.connect(ac.destination);
  const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function env(t, vol, attack, dur) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(master);
    return g;
  }
  function osc(type, f, t, dur, vol, attack = 0.005, cutoff = 0, slide = 0) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur * 0.6);
    const g = env(t, vol, attack, dur);
    if (cutoff) { const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = cutoff; o.connect(fl); fl.connect(g); }
    else o.connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(t, dur, vol, type, freq, q = 1) {
    const s = ac.createBufferSource(); s.buffer = nb;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = env(t, vol, 0.002, dur);
    s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  return {
    ac,
    setVol(v) { master.gain.setTargetAtTime(v, ac.currentTime, 0.02); },
    play(ev, t, sd, song) {
      const len = (ev.len || 1) * sd;
      switch (ev.kind) {
        case "kick": osc("sine", 150, t, 0.22, 0.75, 0.002, 0, 42); break;
        case "snare": hiss(t, 0.16, 0.32, "bandpass", 1900, 0.8); osc("triangle", 190, t, 0.09, 0.18); break;
        case "hat": hiss(t, 0.04, 0.12, "highpass", 7500); break;
        case "bass": osc("sawtooth", hz(ev.midi), t, Math.min(len, 0.5), 0.2, 0.008, 520); break;
        case "pad": osc("triangle", hz(ev.midi), t, len * 0.98, 0.045, 0.18); break;
        case "lead": {
          const type = song.lead || "square";
          const v = type === "triangle" ? 0.2 : type === "square" ? 0.075 : 0.07;
          osc(type, hz(ev.midi), t, Math.max(0.09, len * 0.92), v, 0.006, type === "sawtooth" ? 2600 : 0);
          break;
        }
      }
    },
    close() { try { ac.close(); } catch {} },
  };
}

export default {
  size: (aspect) => (aspect >= 1.15 ? [Math.round(Math.min(1100, Math.max(900, 620 * aspect))), 620] : [480, Math.round(Math.min(1000, Math.max(760, 480 / aspect)))]),
  realtime: true,
  touch: "none",
  create(ctx) {
    const W = ctx.W, H = ctx.H, land = W > H;
    const big = ctx.bigUI ? 1.15 : 1;
    const laneW = 110, lanesW = laneW * LANES;
    const lx = land ? (W - lanesW) / 2 : (W - lanesW) / 2;
    const topY = land ? 30 : 92, hitY = H - (land ? 110 : 150);
    const diff = clamp(ctx.diff | 0, 0, 2);
    const fx = particles(ctx.lowFx ? 80 : 500);
    const laneCol = (i) => ctx.pal.series[i];
    const offsetMs = () => Number(ctx.opt("offset") ?? 0) || 0;
    let speedIdx = Math.max(0, SPEEDS.findIndex((s) => s[0] === Number(ctx.opt("speed") ?? 1)));
    if (speedIdx < 0) speedIdx = 1;

    const menuSongs = [...SONGS, jamSong(ctx.seed, "Seeded Jam")];
    const bests = {};
    menuSongs.forEach((s) => ctx.ghost.load(`best-${s.id === "jam" ? "jam" + ctx.seed : s.id}-${diff}`).then((v) => { if (v) bests[s.id] = v; }).catch(() => {}));

    let state = ctx.daily ? "ready" : "menu", sel = 0, menuScroll = 0, pressSel = -1;
    let song = null, comp = null, notes = [], evIdx = 0;
    let engine = null, clockMode = "perf", t0 = 0, perf0 = 0, pausedAt = 0, armT = 0, unpause = 0;
    let counts, score, combo, maxCombo, judgedUnits, totalUnits, pops, flash, laneDown, laneGlow, endT, lastJ, lastJT, earlyLate, holds;
    const pointerLane = new Map();
    if (ctx.daily) song = jamSong(ctx.seed, "Daily Jam");

    function resetRun() {
      counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      score = 0; combo = 0; maxCombo = 0; judgedUnits = 0; pops = []; flash = 0; endT = 0; lastJ = ""; lastJT = 0; earlyLate = "";
      laneDown = [false, false, false, false]; laneGlow = [0, 0, 0, 0]; holds = [null, null, null, null];
    }
    resetRun();
    const hud = () => {
      if (state === "menu" || state === "ready") ctx.hud({ Difficulty: DIFF_NAMES[diff], Speed: SPEEDS[speedIdx][1], Beat: ctx.beat ?? null });
      else ctx.hud({ Score: score.toLocaleString(), Combo: combo, Acc: accuracy(counts).toFixed(1) + "%", Beat: ctx.beat != null ? ctx.beat.toLocaleString() : null });
    };
    hud();

    /* clock */
    const nowRaw = () => {
      if (clockMode === "audio") return engine.ac.currentTime - t0;
      const p = pausedAt || performance.now();
      return (p - perf0) / 1000 - LEAD_IN;
    };
    const now = () => nowRaw() - offsetMs() / 1000; // judged / drawn time
    const soundOn = () => mem.settings.sound !== false;
    const vol = () => (soundOn() ? 0.85 * (mem.settings.volume ?? 0.7) : 0);

    function startSong(s) {
      song = s; comp = composeSong(s); notes = makeChart(comp, diff).map((n) => ({ ...n, j: null, tail: null }));
      totalUnits = notes.length + notes.filter((n) => n.hold).length;
      evIdx = 0; resetRun();
      if (!engine) engine = createEngine();
      if (engine && engine.ac.state !== "running") engine.ac.resume().catch(() => {});
      state = "arm"; armT = 0;
      ctx.sfx("select");
      hud();
    }
    function beginClock() {
      if (engine && engine.ac.state === "running") { clockMode = "audio"; t0 = engine.ac.currentTime + LEAD_IN; engine.setVol(vol()); }
      else { clockMode = "perf"; perf0 = performance.now(); }
      pausedAt = 0;
      state = "play";
    }
    function schedule() {
      if (clockMode !== "audio") return;
      const ac = engine.ac, sd = comp.stepDur, horizon = ac.currentTime + 0.3;
      while (evIdx < comp.events.length) {
        const ev = comp.events[evIdx];
        const at = t0 + ev.step * sd;
        if (at > horizon) break;
        if (at >= ac.currentTime - 0.02) engine.play(ev, Math.max(at, ac.currentTime), sd, song);
        evIdx++;
      }
    }

    /* judging */
    function award(kind, lane, dt) {
      counts[kind]++; judgedUnits++;
      if (kind === "miss") { if (combo >= 10) ctx.sfx("error"); combo = 0; ctx.haptic("warn"); }
      else {
        combo++; maxCombo = Math.max(maxCombo, combo);
        score += Math.round(POINTS[kind] * comboMul(combo));
        if (lane != null) {
          laneGlow[lane] = 1;
          if (!ctx.lowFx || kind === "perfect") fx.burst(lx + laneW * (lane + 0.5), hitY, { n: kind === "perfect" ? 16 : 9, color: [laneCol(lane), "#fff"], speed: 220, life: 0.45, size: 4, angle: -Math.PI / 2, spread: Math.PI * 1.2 });
        }
        if (combo > 0 && combo % 50 === 0) { flash = 1; ctx.sfx("combo"); }
      }
      lastJ = kind; lastJT = 0.6;
      earlyLate = dt == null || kind === "perfect" || kind === "miss" ? "" : dt < 0 ? "early" : "late";
      if (lane != null) pops.push({ lane, kind, t: 0.5 });
      hud();
    }
    function lanePress(lane) {
      if (state === "ready") { startSong(song); return; }
      if (state !== "play" || unpause > 0) return;
      laneDown[lane] = true; laneGlow[lane] = Math.max(laneGlow[lane], 0.45);
      const tn = now();
      let best = null;
      for (const n of notes) {
        if (n.t - tn > WINDOWS.good) break;
        if (n.lane !== lane || n.j) continue;
        if (Math.abs(n.t - tn) <= WINDOWS.good) { best = n; break; }
      }
      if (!best) return;
      const dt = tn - best.t;
      const k = judge(dt);
      best.j = k;
      if (best.hold) holds[lane] = best;
      award(k, lane, dt);
      if (!soundOn() || clockMode !== "audio") ctx.sfx("tick", { pitch: 0.8 + lane * 0.15 });
      ctx.haptic("tap");
    }
    function laneRelease(lane) {
      laneDown[lane] = false;
      const h = holds[lane];
      if (!h || state !== "play") return;
      holds[lane] = null;
      if (now() < h.end - WINDOWS.great) { h.tail = "miss"; award("miss", lane, null); }
      else { h.tail = "perfect"; award("perfect", lane, null); }
    }

    function finish() {
      state = "done";
      const acc = accuracy(counts), fc = counts.miss === 0, gr = grade(acc, fc);
      const key = `best-${song.id === "jam" ? "jam" + ctx.seed : song.id}-${diff}`;
      const prev = bests[song.id];
      if (!prev || score > prev.score) { bests[song.id] = { score, grade: gr }; ctx.ghost.save(key, { score, grade: gr, acc: Math.round(acc * 10) / 10 }); }
      if (fc && totalUnits > 0) ctx.badge("fc");
      if (gr.startsWith("S")) ctx.badge("srank");
      if (diff === 2 && acc >= 88) ctx.badge("hard");
      if (maxCombo >= 100) ctx.badge("c100");
      const detail = `${song.name} · ${DIFF_NAMES[diff]} · Accuracy ${acc.toFixed(1)}% · Max combo ${maxCombo}${fc ? " (full combo!)" : ""} · Perfect ${counts.perfect} · Great ${counts.great} · Good ${counts.good} · Miss ${counts.miss}`;
      ctx.later(() => ctx.end({ won: acc >= 50 ? true : undefined, score, title: `Grade ${gr}`, detail }), 900);
    }

    /* menu */
    const rowH = land ? 50 : 62, listY = land ? 120 : 176, listX = land ? 250 : 24, listW = land ? 500 : W - 48;
    const visibleRows = Math.floor(((land ? H - 70 : H - 130) - listY) / rowH);
    const rowAt = (x, y) => { if (x < listX || x > listX + listW || y < listY) return -1; const i = Math.floor((y - listY) / rowH) + menuScroll; return i >= 0 && i < menuSongs.length && i - menuScroll < visibleRows ? i : -1; };
    const speedChip = () => ({ x: land ? 780 : W / 2 - 90, y: land ? 120 : 112, w: 180, h: 46 });
    const ensureVisible = () => { if (sel < menuScroll) menuScroll = sel; if (sel >= menuScroll + visibleRows) menuScroll = sel - visibleRows + 1; };

    /* background */
    const bg = document.createElement("canvas");
    bg.width = W; bg.height = H;
    {
      const b = bg.getContext("2d");
      const gr = b.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, "#120b24"); gr.addColorStop(0.6, "#1a0f2e"); gr.addColorStop(1, "#08050f");
      b.fillStyle = gr; b.fillRect(0, 0, W, H);
      const r = Math.random;
      for (let i = 0; i < (ctx.lowFx ? 40 : 110); i++) { b.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.25})`; b.fillRect(r() * W, r() * H * 0.8, 1.5, 1.5); }
    }

    function drawArrow(g, cx, cy, s, dir, color) {
      const rot = [Math.PI, Math.PI / 2, -Math.PI / 2, 0][dir];
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(s * 0.62, 0); g.lineTo(-s * 0.05, -s * 0.55); g.lineTo(-s * 0.05, -s * 0.22); g.lineTo(-s * 0.6, -s * 0.22);
      g.lineTo(-s * 0.6, s * 0.22); g.lineTo(-s * 0.05, s * 0.22); g.lineTo(-s * 0.05, s * 0.55); g.closePath(); g.fill();
      g.restore();
    }
    function noteGem(g, cx, cy, lane, alphaK = 1) {
      const c = laneCol(lane), w = laneW - 18, h = 34;
      g.globalAlpha = alphaK;
      if (!ctx.lowFx) { g.fillStyle = alpha(c, 0.25); rr(g, cx - w / 2 - 5, cy - h / 2 - 5, w + 10, h + 10, 16).fill(); }
      const gr = g.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
      gr.addColorStop(0, shade(c, 0.35)); gr.addColorStop(1, shade(c, -0.25));
      g.fillStyle = gr; rr(g, cx - w / 2, cy - h / 2, w, h, 12).fill();
      g.fillStyle = "rgba(255,255,255,.28)"; rr(g, cx - w / 2 + 6, cy - h / 2 + 4, w - 12, 7, 4).fill();
      drawArrow(g, cx, cy + 1, 22, lane, "rgba(10,6,20,.75)");
      g.globalAlpha = 1;
    }

    function drawLanes(g, tn) {
      const sd = comp ? comp.stepDur : 0.125;
      const beatPos = comp ? tn / (sd * 4) : 0;
      const beatFrac = beatPos - Math.floor(beatPos);
      const pulse = Math.pow(1 - beatFrac, 3) * (tn > -LEAD_IN ? 1 : 0);
      // lane bodies
      g.fillStyle = "rgba(8,5,16,.72)"; rr(g, lx - 6, topY - 6, lanesW + 12, hitY - topY + 96, 18).fill();
      for (let i = 0; i < LANES; i++) {
        const x = lx + i * laneW;
        const gr = g.createLinearGradient(0, topY, 0, hitY);
        gr.addColorStop(0, alpha(laneCol(i), 0)); gr.addColorStop(1, alpha(laneCol(i), 0.1 + laneGlow[i] * 0.3));
        g.fillStyle = gr; g.fillRect(x + 2, topY, laneW - 4, hitY - topY + 40);
        if (i) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(x - 1, topY, 2, hitY - topY + 80); }
      }
      // beat lines scrolling down with the music
      if (comp) {
        const app = approach();
        const firstBeat = Math.ceil((tn - 0.2) / (sd * 4)), lastBeat = Math.floor((tn + app) / (sd * 4));
        for (let b = firstBeat; b <= lastBeat; b++) {
          const y = yOf(b * sd * 4, tn);
          if (y < topY || y > hitY) continue;
          g.fillStyle = b % 4 === 0 ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.06)";
          g.fillRect(lx, y - (b % 4 === 0 ? 1 : 0.5), lanesW, b % 4 === 0 ? 2 : 1);
        }
      }
      // hit line + visual metronome
      const silent = !soundOn() || clockMode !== "audio";
      g.fillStyle = `rgba(255,255,255,${0.35 + pulse * 0.55})`;
      g.fillRect(lx, hitY - 2, lanesW, 4);
      if (pulse > 0.02) { g.fillStyle = `rgba(255,255,255,${pulse * (silent ? 0.25 : 0.1)})`; g.fillRect(lx, hitY - 14, lanesW, 28); }
      // receptors
      for (let i = 0; i < LANES; i++) {
        const cx = lx + laneW * (i + 0.5);
        const on = laneDown[i];
        g.strokeStyle = alpha(laneCol(i), on ? 1 : 0.55); g.lineWidth = on ? 4 : 2.5;
        rr(g, cx - (laneW - 18) / 2, hitY - 17, laneW - 18, 34, 12).stroke();
        if (on) { g.fillStyle = alpha(laneCol(i), 0.25); rr(g, cx - (laneW - 18) / 2, hitY - 17, laneW - 18, 34, 12).fill(); }
        drawArrow(g, cx, hitY + 1, 20, i, alpha(laneCol(i), on ? 1 : 0.5));
        text(g, KEY_LABEL[i], cx, hitY + 46, { size: 15 * big, color: "rgba(255,255,255,.45)", weight: 700 });
      }
      // metronome dots (4 per bar)
      if (comp) {
        const beatIdx = Math.floor(beatPos);
        for (let k = 0; k < 4; k++) {
          const on = ((beatIdx % 4) + 4) % 4 === k && tn > -LEAD_IN;
          circle(g, lx + lanesW / 2 + (k - 1.5) * 26, hitY + 72, on ? 7 + pulse * 3 : 5, on ? (k === 0 ? "#ffd43b" : "#fff") : "rgba(255,255,255,.18)");
        }
        if (silent) text(g, "sound off · follow the beat", lx + lanesW / 2, hitY + 92, { size: 12, color: "rgba(255,255,255,.4)", weight: 600 });
      }
    }
    const approach = () => 1.7 / SPEEDS[speedIdx][0];
    const yOf = (t, tn) => hitY - ((t - tn) / approach()) * (hitY - topY);

    function drawNotes(g, tn) {
      const app = approach();
      g.save(); g.beginPath(); g.rect(lx - 6, topY - 6, lanesW + 12, hitY - topY + 120); g.clip();
      for (const n of notes) {
        if (n.t - tn > app + 0.1) break;
        const cx = lx + laneW * (n.lane + 0.5);
        if (n.hold) {
          if (n.tail) continue;
          if (n.j === "miss" && n.end < tn - 0.3) continue;
          const holding = holds[n.lane] === n;
          const yHead = holding ? hitY : yOf(n.t, tn), yTail = yOf(n.end, tn);
          if (yHead < topY - 40) continue;
          const c = laneCol(n.lane);
          g.fillStyle = alpha(c, n.j === "miss" ? 0.15 : holding ? 0.75 : 0.45);
          rr(g, cx - 16, Math.max(topY - 20, yTail), 32, Math.max(0, yHead - Math.max(topY - 20, yTail)), 10).fill();
          if (holding && !ctx.lowFx && Math.random() < 0.5) fx.burst(cx, hitY, { n: 1, color: c, speed: 90, life: 0.3, size: 3, angle: -Math.PI / 2, spread: 1.2 });
          if (!holding && !n.j) noteGem(g, cx, yHead, n.lane);
          else if (n.j === "miss") noteGem(g, cx, yHead, n.lane, 0.25);
          continue;
        }
        if (n.j) continue;
        const y = yOf(n.t, tn);
        if (y < topY - 30) continue;
        noteGem(g, cx, y, n.lane, tn > n.t + WINDOWS.good * 0.5 ? 0.5 : 1);
      }
      g.restore();
    }

    function drawMenu(g, t) {
      text(g, "PULSE LANES", W / 2, land ? 50 : 58, { size: 34 * big, color: "#fff", weight: 900, shadow: "#d6336c" });
      text(g, `${DIFF_NAMES[diff]} · offset ${offsetMs() > 0 ? "+" : ""}${offsetMs()} ms`, W / 2, land ? 86 : 92, { size: 14, color: "#b9a8d9", weight: 600 });
      const sc = speedChip();
      g.fillStyle = "rgba(255,255,255,.08)"; rr(g, sc.x, sc.y, sc.w, sc.h, 23).fill();
      text(g, `◀  Speed: ${SPEEDS[speedIdx][1]}  ▶`, sc.x + sc.w / 2, sc.y + sc.h / 2, { size: 15, color: "#fff", weight: 700 });
      if (land) { text(g, "Note speed", sc.x + sc.w / 2, sc.y - 14, { size: 12, color: "#9a8bb8", weight: 600 }); }
      for (let r = 0; r < visibleRows && r + menuScroll < menuSongs.length; r++) {
        const i = r + menuScroll, s = menuSongs[i], y = listY + r * rowH, on = i === sel;
        g.fillStyle = on ? alpha(s.color, 0.28) : "rgba(255,255,255,.05)";
        rr(g, listX, y + 3, listW, rowH - 6, 14).fill();
        if (on) { g.strokeStyle = s.color; g.lineWidth = 2.5 + Math.sin(t * 6); rr(g, listX, y + 3, listW, rowH - 6, 14).stroke(); }
        circle(g, listX + 26, y + rowH / 2, 9, s.color);
        text(g, s.name, listX + 46, y + rowH / 2 - (land ? 0 : 8), { size: 18 * big, color: "#fff", align: "left", weight: 800 });
        text(g, `${s.tag} · ${s.bpm} BPM`, land ? listX + 250 : listX + 46, y + rowH / 2 + (land ? 0 : 14), { size: 13, color: "#c3b5df", align: "left", weight: 600 });
        const b = bests[s.id];
        if (b) text(g, b.grade, listX + listW - 22, y + rowH / 2, { size: 22, color: "#ffd43b", align: "right", weight: 900 });
        else if (on) text(g, "Play ▶", listX + listW - 18, y + rowH / 2, { size: 15, color: "#fff", align: "right", weight: 800 });
      }
      if (menuScroll > 0) text(g, "▲", listX + listW / 2, listY - 10, { size: 14, color: "#9a8bb8" });
      if (menuScroll + visibleRows < menuSongs.length) text(g, "▼", listX + listW / 2, listY + visibleRows * rowH + 8, { size: 14, color: "#9a8bb8" });
      const tip = ctx.tv ? "↑↓ choose · OK play · ←→ note speed" : "Tap a song twice (or ↑↓ + Enter) · ←→ note speed";
      text(g, tip, W / 2, H - (land ? 30 : 60), { size: 14, color: "#9a8bb8", weight: 600 });
      text(g, "Play: D F J K or ← ↓ ↑ →, or tap the lanes", W / 2, H - (land ? 12 : 36), { size: 13, color: "#6f6390", weight: 600 });
    }

    function drawSide(g, tn) {
      const acc = accuracy(counts);
      const progress = comp ? clamp(tn / (comp.steps * comp.stepDur), 0, 1) : 0;
      if (land) {
        text(g, song.name, 40, 60, { size: 26, color: "#fff", align: "left", weight: 900 });
        text(g, `${song.tag} · ${song.bpm} BPM · ${DIFF_NAMES[diff]}`, 40, 90, { size: 14, color: "#c3b5df", align: "left", weight: 600 });
        text(g, score.toLocaleString(), 40, 150, { size: 36, color: "#fff", align: "left", weight: 900 });
        text(g, `${acc.toFixed(1)}%`, 40, 188, { size: 20, color: "#c3b5df", align: "left", weight: 700 });
        g.fillStyle = "rgba(255,255,255,.1)"; rr(g, 40, 210, 200, 8, 4).fill();
        g.fillStyle = song.color; rr(g, 40, 210, 200 * progress, 8, 4).fill();
        ["perfect", "great", "good", "miss"].forEach((k, i) => { text(g, JTXT[k], W - 230, 80 + i * 30, { size: 15, color: JCOL[k], align: "left", weight: 800 }); text(g, String(counts[k]), W - 40, 80 + i * 30, { size: 16, color: "#fff", align: "right", weight: 800 }); });
        if (ctx.beat != null) text(g, `Beat ${ctx.beat.toLocaleString()}`, W - 40, 220, { size: 15, color: score > ctx.beat ? "#8cff9e" : "#ffd36b", align: "right", weight: 800 });
      } else {
        text(g, song.name, 20, 30, { size: 19, color: "#fff", align: "left", weight: 900 });
        text(g, score.toLocaleString(), W - 20, 30, { size: 22, color: "#fff", align: "right", weight: 900 });
        text(g, `${DIFF_NAMES[diff]} · ${song.bpm} BPM`, 20, 56, { size: 13, color: "#c3b5df", align: "left", weight: 600 });
        text(g, `${acc.toFixed(1)}%`, W - 20, 56, { size: 14, color: "#c3b5df", align: "right", weight: 700 });
        g.fillStyle = "rgba(255,255,255,.1)"; rr(g, 20, 72, W - 40, 6, 3).fill();
        g.fillStyle = song.color; rr(g, 20, 72, (W - 40) * progress, 6, 3).fill();
      }
    }

    function drawJudgement(g, tn) {
      const cx = lx + lanesW / 2, cy = topY + (hitY - topY) * 0.42;
      if (combo >= 4) {
        text(g, String(combo), cx, cy, { size: (52 + flash * 20) * big, color: flash > 0 ? "#ffd43b" : "rgba(255,255,255,.9)", weight: 900, shadow: "rgba(0,0,0,.4)" });
        text(g, "COMBO", cx, cy + 36, { size: 13, color: "rgba(255,255,255,.55)", weight: 800 });
      }
      if (lastJT > 0) {
        const k = Math.min(1, lastJT / 0.6), s = 1 + (1 - k) * 0.1 + (k > 0.85 ? (k - 0.85) * 2 : 0);
        g.globalAlpha = Math.min(1, lastJT * 3);
        text(g, JTXT[lastJ], cx, cy + 78, { size: 28 * s * big, color: JCOL[lastJ], weight: 900, shadow: "rgba(0,0,0,.5)" });
        if (earlyLate) text(g, earlyLate, cx, cy + 104, { size: 13, color: earlyLate === "early" ? "#74c0fc" : "#ffa8a8", weight: 700 });
        g.globalAlpha = 1;
      }
      for (const p of pops) {
        g.globalAlpha = p.t / 0.5;
        text(g, p.kind === "miss" ? "✕" : "✦", lx + laneW * (p.lane + 0.5), hitY - 40 - (0.5 - p.t) * 50, { size: 18, color: JCOL[p.kind], weight: 900 });
      }
      g.globalAlpha = 1;
      if (tn < 0 && state === "play") {
        const n = Math.ceil(-tn / (comp.stepDur * 4));
        if (n <= 4 && tn < -0.05) text(g, n > 3 ? "Get ready" : String(n), cx, cy - 70, { size: n > 3 ? 26 : 60, color: "#fff", weight: 900 });
      }
      if (notes.length && tn < 1.5 && tn > -LEAD_IN && song.practice) {
        text(g, "Hit each note as it crosses the line", cx, hitY - 70, { size: 15, color: "#fff", weight: 700 });
      }
    }

    addEventListener("keyup", onKeyUp);
    return {
      update(dt) {
        if (ctx.music.playing) ctx.music.stop();
        fx.update(dt);
        for (let i = 0; i < LANES; i++) laneGlow[i] = Math.max(laneDown[i] ? 0.35 : 0, laneGlow[i] - dt * 3);
        for (const p of pops) p.t -= dt;
        pops = pops.filter((p) => p.t > 0);
        lastJT = Math.max(0, lastJT - dt); flash = Math.max(0, flash - dt * 1.5);
        if (engine) engine.setVol(vol());
        if (state === "arm") {
          armT += dt;
          if ((engine && engine.ac.state === "running") || armT > 0.8 || !engine) beginClock();
          return;
        }
        if (unpause > 0) {
          unpause -= dt;
          if (unpause <= 0) {
            unpause = 0;
            if (clockMode === "audio") engine.ac.resume().catch(() => {});
            else if (pausedAt) { perf0 += performance.now() - pausedAt; pausedAt = 0; }
          }
          return;
        }
        if (state !== "play") return;
        schedule();
        const tn = now();
        for (const n of notes) {
          if (n.t > tn) break;
          if (!n.j && tn - n.t > WINDOWS.good) { n.j = "miss"; award("miss", null, null); if (n.hold) { n.tail = "miss"; award("miss", null, null); } }
        }
        for (let l = 0; l < LANES; l++) {
          const h = holds[l];
          if (h && tn >= h.end) { holds[l] = null; h.tail = "perfect"; award("perfect", l, null); }
        }
        const last = notes.length ? notes[notes.length - 1] : null;
        const songEnd = Math.max(comp.steps * comp.stepDur, last ? Math.max(...notes.slice(-8).map((n) => n.end)) : 0);
        if (judgedUnits >= totalUnits && tn > songEnd - 0.2) finish();
      },
      button(b, p, repeat) {
        if (state === "menu") {
          if (b === "up" || b === "down") { sel = (sel + (b === "up" ? -1 : 1) + menuSongs.length) % menuSongs.length; ensureVisible(); ctx.sfx("move"); }
          else if ((b === "left" || b === "right") && !repeat) { speedIdx = clamp(speedIdx + (b === "left" ? -1 : 1), 0, SPEEDS.length - 1); ctx.sfx("click"); hud(); }
          else if (b === "a" && !repeat) startSong(menuSongs[sel]);
          return;
        }
        if (state === "ready") { if (!repeat) startSong(song); return; }
        if (repeat) return;
        if (BTN_LANE[b] != null) lanePress(BTN_LANE[b]);
      },
      release(b) { if (BTN_LANE[b] != null) laneRelease(BTN_LANE[b]); },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        const lane = KEY_LANE[e.code];
        if (lane == null || state === "menu") return false;
        if (!e.repeat) lanePress(lane);
        return true;
      },
      pointer(type, x, y, e) {
        const id = e && e.pointerId != null ? e.pointerId : 0;
        if (state === "menu") {
          if (type === "down") {
            const sc = speedChip();
            if (x >= sc.x && x <= sc.x + sc.w && y >= sc.y && y <= sc.y + sc.h) { speedIdx = (speedIdx + (x < sc.x + sc.w / 2 ? SPEEDS.length - 1 : 1)) % SPEEDS.length; ctx.sfx("click"); hud(); return; }
            const r = rowAt(x, y); pressSel = r === sel ? r : -1;
            if (r >= 0 && r !== sel) { sel = r; ctx.sfx("move"); }
          } else if (type === "up") {
            const r = rowAt(x, y);
            if (r >= 0 && r === pressSel) startSong(menuSongs[r]);
            pressSel = -1;
          }
          return;
        }
        if (state === "ready") { if (type === "down") startSong(song); return; }
        if (type === "down") {
          if (x < lx - 20 || x > lx + lanesW + 20 || y < topY) return;
          const lane = clamp(Math.floor((x - lx) / laneW), 0, LANES - 1);
          pointerLane.set(id, lane); lanePress(lane);
        } else if (type === "up") {
          const lane = pointerLane.get(id);
          if (lane != null) { pointerLane.delete(id); laneRelease(lane); }
        }
      },
      pause() {
        if (state !== "play") return;
        if (clockMode === "audio") engine.ac.suspend().catch(() => {});
        else if (!pausedAt) pausedAt = performance.now();
        for (let l = 0; l < LANES; l++) laneRelease(l);
        pointerLane.clear();
      },
      resume() { if (state === "play") unpause = 1.5; },
      destroy() { removeEventListener("keyup", onKeyUp); if (engine) engine.close(); engine = null; },
      draw(g) {
        const t = performance.now() / 1000;
        g.drawImage(bg, 0, 0, W, H);
        if (state === "menu") {
          const gl = g.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.3, W);
          gl.addColorStop(0, alpha(menuSongs[sel].color, 0.18)); gl.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gl; g.fillRect(0, 0, W, H);
          drawMenu(g, t);
          return;
        }
        const tn = state === "play" ? now() : -LEAD_IN;
        const gl = g.createRadialGradient(W / 2, hitY, 10, W / 2, hitY, H);
        gl.addColorStop(0, alpha(song.color, 0.16 + flash * 0.2)); gl.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gl; g.fillRect(0, 0, W, H);
        if (state === "ready") {
          text(g, "Daily Jam", W / 2, H * 0.32, { size: 40 * big, color: "#fff", weight: 900, shadow: song.color });
          text(g, `${song.tag} · ${song.bpm} BPM · ${DIFF_NAMES[diff]}`, W / 2, H * 0.32 + 44, { size: 16, color: "#c3b5df", weight: 600 });
          text(g, "Today's song is the same for everyone.", W / 2, H * 0.5, { size: 16, color: "#fff", weight: 600 });
          text(g, ctx.tv ? "Press OK to start" : "Tap or press any lane key to start", W / 2, H * 0.5 + 40 + Math.sin(t * 4) * 3, { size: 18, color: "#ffd43b", weight: 800 });
          return;
        }
        drawSide(g, tn);
        drawLanes(g, tn);
        if (comp) drawNotes(g, tn);
        fx.draw(g);
        drawJudgement(g, tn);
        if (unpause > 0) {
          g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, 0, W, H);
          text(g, String(Math.ceil(unpause / 0.5)), W / 2, H * 0.4, { size: 72, color: "#fff", weight: 900 });
        }
      },
      // test hooks
      get state() { return state; }, get notes() { return notes; }, get counts() { return counts; }, get songTime() { return comp ? now() : 0; }, get clock() { return clockMode; },
    };
    function onKeyUp(e) { const lane = KEY_LANE[e.code]; if (lane != null) laneRelease(lane); }
  },
};
