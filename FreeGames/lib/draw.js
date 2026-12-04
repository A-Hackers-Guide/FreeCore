// Canvas helpers shared by the games. All coordinates are the game's logical units.
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Reduced motion (Settings → This device → Animations, or the OS setting; core sets
// data-reducemotion on <html>): screen shake is skipped and particle bursts are small and slow.
export const reducedMotion = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-reducemotion");
export const ease = { out: (t) => 1 - (1 - t) * (1 - t), inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), back: (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2) };

export function rr(g, x, y, w, h, r = 8) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else { r = Math.min(r, w / 2, h / 2); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  return g;
}
export function fillRR(g, x, y, w, h, r, color) { g.fillStyle = color; rr(g, x, y, w, h, r).fill(); }
export function circle(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
export function text(g, s, x, y, { size = 16, color = "#fff", align = "center", base = "middle", weight = 700, font = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", shadow } = {}) {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align; g.textBaseline = base;
  if (shadow) { g.fillStyle = shadow; g.fillText(s, x + size * 0.06, y + size * 0.08); }
  g.fillStyle = color; g.fillText(s, x, y);
}
// Shift a #rrggbb colour lighter (+) or darker (-) by amt in [-1, 1].
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
export const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

// A bevelled, glossy block (used by several arcade/puzzle games).
export function block(g, x, y, s, color, r = s * 0.18) {
  const grd = g.createLinearGradient(x, y, x, y + s);
  grd.addColorStop(0, shade(color, 0.28)); grd.addColorStop(1, shade(color, -0.22));
  g.fillStyle = grd; rr(g, x + 1, y + 1, s - 2, s - 2, r).fill();
  g.fillStyle = "rgba(255,255,255,.22)"; rr(g, x + s * 0.16, y + s * 0.12, s * 0.68, s * 0.2, r * 0.6).fill();
}

// Simple particle system. Keep counts low on weak devices (ctx.lowFx).
export function particles(max = 400) {
  const list = [];
  return {
    list,
    burst(x, y, { n = 12, color = "#fff", speed = 120, life = 0.6, size = 3, gravity = 0, spread = TAU, angle = 0, shrink = true } = {}) {
      if (reducedMotion()) { n = Math.min(4, Math.ceil(n / 4)); speed *= 0.35; life = Math.min(life, 0.45); }
      for (let i = 0; i < n && list.length < max; i++) {
        const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.65);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: size * (0.6 + Math.random() * 0.8), color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color, gravity, shrink });
      }
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      }
    },
    draw(g) {
      for (const p of list) {
        const k = p.life / p.max;
        g.globalAlpha = Math.min(1, k * 1.5);
        g.fillStyle = p.color;
        const s = p.shrink ? p.size * k : p.size;
        g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      g.globalAlpha = 1;
    },
    clear() { list.length = 0; },
  };
}

// Screen shake: shake.add(6); in draw: shake.apply(g) before drawing the world.
export function shaker() {
  let mag = 0;
  return {
    add(m) { if (!reducedMotion()) mag = Math.max(mag, m); },
    update(dt) { mag = Math.max(0, mag - dt * 40); },
    apply(g) { if (mag > 0.1) g.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag); },
  };
}

// Keyboard/gamepad cursor over a grid. cursor.move("left") wraps or clamps.
export function gridCursor(cols, rows, { x = 0, y = 0, wrap = false } = {}) {
  return {
    x, y, visible: false,
    move(dir) {
      const dx = dir === "left" ? -1 : dir === "right" ? 1 : 0, dy = dir === "up" ? -1 : dir === "down" ? 1 : 0;
      if (wrap) { this.x = (this.x + dx + cols) % cols; this.y = (this.y + dy + rows) % rows; }
      else { this.x = clamp(this.x + dx, 0, cols - 1); this.y = clamp(this.y + dy, 0, rows - 1); }
      this.visible = true;
    },
  };
}
// Draw a pulsing focus ring for the keyboard cursor.
export function focusRing(g, x, y, w, h, color = "#fff", t = performance.now() / 1000, r = 8) {
  g.save();
  g.strokeStyle = color; g.lineWidth = 3 + Math.sin(t * 6) * 1;
  g.globalAlpha = 0.75 + Math.sin(t * 6) * 0.25;
  rr(g, x, y, w, h, r).stroke();
  g.restore();
}
