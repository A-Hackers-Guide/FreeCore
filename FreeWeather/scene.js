// Animated weather scene behind the current conditions: sun rays, drifting
// clouds, rain, snow, sleet, lightning, fog banks and twinkling stars, drawn on
// a <canvas>. One still frame on low-end devices, with reduced motion, data
// saver, or when the user turns animation off in Settings.
import { device } from "../core/core.js";
import { codeKind, store } from "./wx.js";
import { heroInk, scrimCSS, PARTICLES } from "./contrast.js";
const rgba = ([c, a]) => `rgba(${c.join(",")},${a})`;

// Text colour + scrim so everything written over the sky meets WCAG AA
// (contrast.js works out the lightest scrim per sky). `opts.scene: false`
// when there's no animated canvas, `opts.ink` to force light / dark text.
export function applyInk(el, code, isDay, opts = {}) {
  const r = heroInk(codeKind(code), isDay, opts);
  el.classList.remove("ink-light", "ink-dark");
  el.classList.add("ink-" + r.ink);
  el.style.setProperty("--scrim", scrimCSS(r));
  el.dataset.contrast = String(r.ratio);
  return r;
}

export function skyClass(code, isDay) {
  const k = codeKind(code);
  const g = k === "clear" || k === "mostly" ? "clear" : k === "partly" ? "partly" : k === "fog" ? "fog" : k === "thunder" ? "storm" : k === "snow" ? "snow" : (k === "cloudy" ? "cloudy" : "rain");
  return `sky-${g} ${isDay ? "day" : "night"}`;
}

export const animationsOn = () => {
  const r = document.documentElement;
  return store.get("scene", true) && !device.lowEnd && !r.hasAttribute("data-reducemotion") && r.dataset.data !== "saver";
};

const rnd = (a, b) => a + Math.random() * (b - a);

export function makeScene(code, isDay) {
  const canvas = document.createElement("canvas");
  canvas.className = "wx-scene";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, flash = 0, bolt = null;
  let kind = codeKind(code), day = isDay;
  let stars = [], clouds = [], drops = [], flakes = [], fogs = [];

  const cfg = () => ({
    stars: !day && ["clear", "mostly", "partly"].includes(kind) ? 70 : 0,
    clouds: { clear: 0, mostly: 2, partly: 4, cloudy: 8, fog: 3, drizzle: 6, rain: 7, showers: 5, heavyrain: 9, snow: 6, sleet: 7, thunder: 9 }[kind] ?? 4,
    dark: ["heavyrain", "thunder"].includes(kind) ? 0.55 : ["rain", "sleet", "showers"].includes(kind) ? 0.35 : kind === "cloudy" ? 0.18 : 0,
    rain: { drizzle: 70, rain: 150, showers: 110, heavyrain: 280, sleet: 90, thunder: 220 }[kind] || 0,
    snow: { snow: 120, sleet: 40 }[kind] || 0,
    fog: kind === "fog" ? 5 : 0,
    sun: day && ["clear", "mostly", "partly"].includes(kind),
    moon: !day && ["clear", "mostly", "partly"].includes(kind),
    storm: kind === "thunder",
  });
  function seed() {
    const c = cfg();
    stars = Array.from({ length: c.stars }, () => ({ x: Math.random(), y: Math.random() * 0.75, r: rnd(0.4, 1.4), p: rnd(0, 6.28), s: rnd(0.5, 2) }));
    clouds = Array.from({ length: c.clouds }, (_, i) => ({ x: Math.random() * 1.3 - 0.15, y: rnd(-0.05, kind === "cloudy" || c.dark ? 0.55 : 0.4), s: rnd(0.6, 1.25) * (c.clouds > 6 ? 1.15 : 1), v: rnd(0.004, 0.012) * (i % 2 ? 1 : 0.7), a: rnd(0.55, 0.95) }));
    drops = Array.from({ length: c.rain }, () => ({ x: Math.random(), y: Math.random(), l: rnd(0.04, 0.09), v: rnd(0.9, 1.5) }));
    flakes = Array.from({ length: c.snow }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1, 3.2), v: rnd(0.05, 0.14), p: rnd(0, 6.28) }));
    fogs = Array.from({ length: c.fog }, (_, i) => ({ y: 0.25 + i * 0.15, x: Math.random(), v: rnd(0.005, 0.015) * (i % 2 ? -1 : 1), h: rnd(0.12, 0.2) }));
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!raf) draw(0);
  }
  function cloud(x, y, s, a, dark) {
    const w = 170 * s, hgt = 60 * s;
    const shade = Math.round(255 - dark * 150);
    ctx.fillStyle = `rgba(${shade},${shade},${Math.min(255, shade + 8)},${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y + hgt * 0.25, w * 0.5, hgt * 0.38, 0, 0, 6.283);
    ctx.ellipse(x - w * 0.18, y + hgt * 0.05, w * 0.24, hgt * 0.4, 0, 0, 6.283);
    ctx.ellipse(x + w * 0.12, y - hgt * 0.12, w * 0.28, hgt * 0.5, 0, 0, 6.283);
    ctx.fill();
  }
  function draw(dt) {
    const c = cfg(), t = performance.now() / 1000;
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * s.s + s.p));
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (c.sun) {
      const sx = W * 0.82, sy = H * 0.2, R = Math.min(W, H) * 0.12 + 18;
      const g = ctx.createRadialGradient(sx, sy, R * 0.2, sx, sy, R * 3.2);
      g.addColorStop(0, "rgba(255,240,180,.95)"); g.addColorStop(0.25, "rgba(255,220,120,.45)"); g.addColorStop(1, "rgba(255,220,120,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.05);
      ctx.fillStyle = "rgba(255,240,190,.12)";
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * 4, -R * 0.35); ctx.lineTo(R * 4, R * 0.35); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = "#fff6d5"; ctx.beginPath(); ctx.arc(sx, sy, R * 0.55, 0, 6.283); ctx.fill();
    }
    if (c.moon) {
      const mx = W * 0.82, my = H * 0.22, R = Math.min(W, H) * 0.07 + 10;
      const g = ctx.createRadialGradient(mx, my, R, mx, my, R * 4);
      g.addColorStop(0, "rgba(220,230,255,.25)"); g.addColorStop(1, "rgba(220,230,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#f4ecd0"; ctx.beginPath(); ctx.arc(mx, my, R, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.08)"; ctx.beginPath(); ctx.arc(mx - R * 0.3, my - R * 0.2, R * 0.22, 0, 6.283); ctx.arc(mx + R * 0.35, my + R * 0.3, R * 0.15, 0, 6.283); ctx.fill();
    }
    for (const cl of clouds) {
      cl.x += cl.v * dt; if (cl.x > 1.25) cl.x = -0.25;
      cloud(cl.x * W, cl.y * H, cl.s * Math.max(0.7, W / 700), cl.a * (day ? 1 : 0.55), c.dark + (day ? 0 : 0.35));
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(0, 0, W, H);
      if (bolt) {
        ctx.strokeStyle = `rgba(255,255,230,${flash})`; ctx.lineWidth = 2.5; ctx.beginPath();
        bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H))); ctx.stroke();
      }
      flash -= dt * 2.5;
    } else if (c.storm && Math.random() < dt * 0.25) {
      flash = 1;
      let x = rnd(0.15, 0.85), y = 0.05; bolt = [[x, y]];
      while (y < 0.9) { x += rnd(-0.05, 0.05); y += rnd(0.06, 0.14); bolt.push([x, y]); }
    }
    if (drops.length) {
      ctx.strokeStyle = rgba(PARTICLES.rain[day ? "day" : "night"]); ctx.lineWidth = 1.3; ctx.beginPath();
      for (const d of drops) {
        d.y += d.v * dt; d.x += 0.08 * dt; if (d.y > 1.05) { d.y = -0.1; d.x = Math.random(); }
        const x = d.x * W, y = d.y * H; ctx.moveTo(x, y); ctx.lineTo(x - d.l * H * 0.12, y - d.l * H);
      }
      ctx.stroke();
    }
    if (flakes.length) {
      ctx.fillStyle = rgba(PARTICLES.snow[day ? "day" : "night"]);
      for (const f of flakes) {
        f.y += f.v * dt; f.p += dt; if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
        ctx.beginPath(); ctx.arc((f.x + Math.sin(f.p) * 0.01) * W, f.y * H, f.r, 0, 6.283); ctx.fill();
      }
    }
    for (const f of fogs) {
      f.x += f.v * dt;
      const g = ctx.createLinearGradient(0, (f.y - f.h) * H, 0, (f.y + f.h) * H);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(235,238,242,${day ? 0.35 : 0.18})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(((f.x % 1) - 0.5) * W * 0.3, 0); ctx.fillRect(-W * 0.2, (f.y - f.h) * H, W * 1.4, f.h * 2 * H); ctx.restore();
    }
  }
  function loop(now) {
    if (!canvas.isConnected) { raf = 0; ro?.disconnect(); return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (document.visibilityState === "visible") draw(dt);
    raf = requestAnimationFrame(loop);
  }
  function start() {
    seed();
    cancelAnimationFrame(raf); raf = 0; last = 0;
    if (animationsOn()) raf = requestAnimationFrame(loop); else requestAnimationFrame(() => draw(0));
  }
  // The observer lets go once the hero leaves the page (every forecast update
  // rebuilds the hero, so a kept observer would pile up).
  let ro = null, seen = false;
  if ("ResizeObserver" in window) { ro = new ResizeObserver(() => { if (!canvas.isConnected) { if (seen) ro.disconnect(); return; } seen = true; resize(); }); ro.observe(canvas); }
  else addEventListener("resize", resize);
  // Starts once it's in the document (sizes are known then).
  requestAnimationFrame(() => { resize(); start(); });
  return {
    el: canvas,
    set(code2, isDay2) { const k = codeKind(code2); if (k !== kind || isDay2 !== day) { kind = k; day = isDay2; start(); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
