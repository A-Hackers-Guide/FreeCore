// Spellbound Deck — canvas painters (card faces, icons, creatures). Only draws on a passed-in
// 2D context; no DOM access, no images.
import { CARDS, ENEMIES } from "./spellbound-data.js";
import { cardDesc } from "./spellbound.js";

const TAU = Math.PI * 2;
export const TYPE = {
  atk: { c: "#b8402e", label: "Attack" },
  skl: { c: "#2f69a8", label: "Skill" },
  pow: { c: "#7448b5", label: "Power" },
  cur: { c: "#4a4450", label: "Curse" },
};
const FONT = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

export function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  return g;
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); gg = Math.round((t - gg) * p + gg); b = Math.round((t - b) * p + b);
  return "#" + ((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1);
}
export function txt(g, s, x, y, size, color = "#fff", align = "center", weight = 700, base = "middle") {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = base; g.fillStyle = color; g.fillText(s, x, y);
}
export function wrap(g, s, maxW, size, weight = 600) {
  g.font = `${weight} ${size}px ${FONT}`;
  const out = [];
  let line = "";
  for (const w of s.split(" ")) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/* ---------------------------------------------------------------- icons */
// Draws icon `k` centred at (x, y) with radius s.
export function icon(g, k, x, y, s, col = "#fff") {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.14; g.lineJoin = "round"; g.lineCap = "round";
  const P = (pts, fill = true) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); fill ? g.fill() : g.stroke(); };
  const C = (a, b, r, fill = true) => { g.beginPath(); g.arc(a, b, r, 0, TAU); fill ? g.fill() : g.stroke(); };
  switch (k) {
    case "bolt": P([[0.15, -1], [-0.55, 0.12], [-0.05, 0.12], [-0.2, 1], [0.55, -0.15], [0.05, -0.15]]); break;
    case "shield": g.beginPath(); g.moveTo(0, -0.95); g.lineTo(0.8, -0.65); g.quadraticCurveTo(0.8, 0.5, 0, 0.98); g.quadraticCurveTo(-0.8, 0.5, -0.8, -0.65); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(0, -0.7); g.lineTo(0.55, -0.48); g.quadraticCurveTo(0.5, 0.35, 0, 0.7); g.closePath(); g.fill(); break;
    case "eye": g.beginPath(); g.moveTo(-1, 0); g.quadraticCurveTo(0, -0.95, 1, 0); g.quadraticCurveTo(0, 0.95, -1, 0); g.fill();
      g.fillStyle = "rgba(0,0,0,.55)"; C(0, 0, 0.36); g.fillStyle = col; C(0.1, -0.1, 0.12); break;
    case "wave": g.lineWidth = 0.22; for (const yy of [-0.45, 0.1, 0.65]) { g.beginPath(); g.moveTo(-0.9, yy); g.bezierCurveTo(-0.45, yy - 0.45, -0.1, yy + 0.35, 0.3, yy - 0.1); g.quadraticCurveTo(0.6, yy - 0.4, 0.9, yy - 0.15); g.stroke(); } break;
    case "hammer": g.save(); g.rotate(-0.6); g.fillRect(-0.1, -0.3, 0.2, 1.3); rr(g, -0.62, -0.85, 1.24, 0.55, 0.12).fill(); g.restore(); break;
    case "wing": g.beginPath(); g.moveTo(-0.9, 0.7); g.bezierCurveTo(-0.6, -0.6, 0.3, -1, 0.95, -0.85); g.bezierCurveTo(0.6, -0.4, 0.7, -0.1, 0.3, 0.05); g.bezierCurveTo(0.45, 0.25, 0.2, 0.45, -0.1, 0.4); g.bezierCurveTo(0, 0.6, -0.4, 0.7, -0.9, 0.7); g.fill(); break;
    case "thorn": g.lineWidth = 0.18; g.beginPath(); g.moveTo(-0.9, 0.8); g.bezierCurveTo(-0.3, 0.3, 0.2, 0.1, 0.85, -0.85); g.stroke();
      for (const [a, b, d] of [[-0.45, 0.42, 1], [-0.05, 0.12, -1], [0.38, -0.3, 1]]) P([[a - 0.12, b + 0.06], [a + 0.12 * d - 0.3 * d, b - 0.42], [a + 0.15, b - 0.05]]); break;
    case "feather": g.beginPath(); g.moveTo(0.8, -0.95); g.bezierCurveTo(-0.3, -0.7, -0.75, 0.1, -0.55, 0.55); g.bezierCurveTo(-0.1, 0.5, 0.6, 0.1, 0.8, -0.95); g.fill();
      g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0.7, -0.8); g.lineTo(-0.85, 0.95); g.stroke(); break;
    case "fist": rr(g, -0.62, -0.5, 1.24, 0.95, 0.28).fill(); rr(g, -0.5, 0.35, 0.95, 0.55, 0.15).fill();
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 0.08; for (const xx of [-0.2, 0.15]) { g.beginPath(); g.moveTo(xx, -0.5); g.lineTo(xx, -0.05); g.stroke(); } break;
    case "heart": g.beginPath(); g.moveTo(0, 0.9); g.bezierCurveTo(-1.3, 0, -0.6, -1.1, 0, -0.4); g.bezierCurveTo(0.6, -1.1, 1.3, 0, 0, 0.9); g.fill(); break;
    case "star": { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } P(pts); break; }
    case "drop": g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.35, -0.4, 0.75, 0, 0.7, 0.35); g.arc(0, 0.35, 0.7, 0, Math.PI); g.bezierCurveTo(-0.75, 0, -0.35, -0.4, 0, -1); g.fill();
      g.fillStyle = "rgba(255,255,255,.4)"; C(-0.25, 0.3, 0.15); break;
    case "flame": g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.5, -0.4, 0.85, 0, 0.7, 0.45); g.bezierCurveTo(0.6, 0.85, 0.25, 1, 0, 1); g.bezierCurveTo(-0.45, 1, -0.75, 0.7, -0.7, 0.3); g.bezierCurveTo(-0.65, -0.05, -0.3, -0.15, -0.25, -0.5); g.bezierCurveTo(-0.05, -0.3, 0, -0.6, 0, -1); g.fill();
      g.fillStyle = "rgba(255,240,180,.6)"; g.beginPath(); g.ellipse(0, 0.5, 0.3, 0.42, 0, 0, TAU); g.fill(); break;
    case "swirl": g.lineWidth = 0.2; g.beginPath(); for (let a = 0; a < TAU * 2.2; a += 0.15) { const r = 0.08 + a * 0.065; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); break;
    case "crystal": P([[0, -1], [0.5, -0.3], [0.3, 0.9], [-0.3, 0.9], [-0.5, -0.3]]); g.fillStyle = "rgba(255,255,255,.35)"; P([[0, -1], [0.18, -0.3], [0, 0.9], [-0.3, 0.9], [-0.5, -0.3]]); break;
    case "snow": g.lineWidth = 0.15; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, -0.95); g.lineTo(0, 0.95); g.moveTo(-0.25, -0.75); g.lineTo(0, -0.5); g.lineTo(0.25, -0.75); g.moveTo(-0.25, 0.75); g.lineTo(0, 0.5); g.lineTo(0.25, 0.75); g.stroke(); g.restore(); } break;
    case "sun": C(0, 0, 0.45); g.lineWidth = 0.14; for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; g.beginPath(); g.moveTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62); g.lineTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95); g.stroke(); } break;
    case "moon": g.beginPath(); g.arc(0, 0, 0.85, 0.6, TAU - 0.6 + TAU * 0, false); g.arc(0.35, -0.1, 0.62, TAU - 0.9, 0.95, true); g.fill(); break;
    case "leaf": g.beginPath(); g.moveTo(-0.85, 0.85); g.bezierCurveTo(-0.9, -0.3, 0, -0.95, 0.9, -0.9); g.bezierCurveTo(0.9, 0, 0.3, 0.9, -0.85, 0.85); g.fill();
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.85, 0.85); g.lineTo(0.5, -0.5); g.stroke(); break;
    case "skull": g.beginPath(); g.arc(0, -0.15, 0.78, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(0.42, 0.85); g.lineTo(-0.42, 0.85); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.65)"; C(-0.3, -0.12, 0.2); C(0.3, -0.12, 0.2); P([[0, 0.12], [0.1, 0.35], [-0.1, 0.35]]); break;
    case "sword": g.save(); g.rotate(Math.PI / 4); P([[0, -1.05], [0.15, -0.85], [0.15, 0.4], [-0.15, 0.4], [-0.15, -0.85]]); g.fillRect(-0.45, 0.38, 0.9, 0.16); g.fillRect(-0.08, 0.5, 0.16, 0.4); g.restore(); break;
    case "coin": C(0, 0, 0.85); g.fillStyle = "rgba(0,0,0,.25)"; C(0, 0, 0.6); g.fillStyle = col; txt(g, "g", 0, 0.02, 0.9, "rgba(0,0,0,.45)"); break;
    case "chest": rr(g, -0.85, -0.25, 1.7, 1.05, 0.12).fill(); g.beginPath(); g.moveTo(-0.85, -0.2); g.quadraticCurveTo(0, -1.05, 0.85, -0.2); g.fill();
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-0.85, -0.22, 1.7, 0.14); g.fillRect(-0.12, -0.2, 0.24, 0.4); break;
    case "crown": P([[-0.9, 0.6], [-0.9, -0.5], [-0.45, 0], [0, -0.75], [0.45, 0], [0.9, -0.5], [0.9, 0.6]]); break;
    case "up": P([[0, -0.95], [0.75, 0], [0.28, 0], [0.28, 0.9], [-0.28, 0.9], [-0.28, 0], [-0.75, 0]]); break;
    case "down": P([[0, 0.95], [0.75, 0], [0.28, 0], [0.28, -0.9], [-0.28, -0.9], [-0.28, 0], [-0.75, 0]]); break;
    case "energy": C(0, 0, 0.95); g.fillStyle = "rgba(255,255,255,.45)"; icon(g, "bolt", 0, 0, 0.7, "#fff8d0"); break;
    default: C(0, 0, 0.6);
  }
  g.restore();
}

/* ---------------------------------------------------------------- cards */
export function summary(id) {
  const c = CARDS[id];
  if (c.type === "cur") return "Unplayable";
  if (c.type === "pow") return "Power";
  const f = c.fx[0];
  if (f.dmg != null) return f.x ? `${f.dmg}×${f.x} dmg` : `${f.dmg} dmg`;
  if (f.all != null) return f.x ? `${f.all}×${f.x} all` : `${f.all} to all`;
  if (f.blockdmg) return "Slam";
  if (f.block != null) return `${f.block} block`;
  if (f.dblock) return "×2 block";
  if (f.draw != null) return `Draw ${f.draw}`;
  if (f.energy != null) return `+${f.energy} energy`;
  if (f.poison != null || f.allPoison != null) return `${f.poison ?? f.allPoison} venom`;
  if (f.weak != null) return `${f.weak} weak`;
  if (f.heal != null) return `Heal ${f.heal}`;
  if (f.str != null) return `+${f.str} str`;
  if (f.poisonx) return `Venom ×${f.poisonx}`;
  if (f.wilt) return `-${f.wilt} str`;
  return "";
}
// Card face at (x, y) size w×h. detail: full rules text (needs w ≥ ~140).
export function drawCard(g, id, x, y, w, h, { detail = w >= 140, dim = false, glow = null, cost = null, t = 0 } = {}) {
  const c = CARDS[id], ty = TYPE[c.type], k = w / 150;
  g.save();
  if (glow) { g.shadowColor = glow; g.shadowBlur = 22 * k; }
  else { g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 10 * k; g.shadowOffsetY = 4 * k; }
  const frame = g.createLinearGradient(x, y, x + w, y + h);
  frame.addColorStop(0, shade(ty.c, 0.25)); frame.addColorStop(1, shade(ty.c, -0.35));
  g.fillStyle = frame; rr(g, x, y, w, h, 12 * k).fill();
  g.restore();
  // parchment body
  const pad = 7 * k;
  g.fillStyle = "#f3e7cc"; rr(g, x + pad, y + pad, w - pad * 2, h - pad * 2, 8 * k).fill();
  // name band
  const nameH = 30 * k;
  g.fillStyle = shade(ty.c, -0.15); rr(g, x + pad, y + pad, w - pad * 2, nameH, 8 * k).fill();
  const nm = c.name;
  let ns = 15 * k; g.font = `800 ${ns}px ${FONT}`;
  const nx0 = x + (c.cost >= 0 ? 31 * k : pad + 4 * k), nx1 = x + w - pad - 3 * k;
  while (g.measureText(nm).width > nx1 - nx0 && ns > 9 * k) { ns -= 1; g.font = `800 ${ns}px ${FONT}`; }
  txt(g, nm, (nx0 + nx1) / 2, y + pad + nameH / 2 + 1, ns, "#fff", "center", 800);
  // art window
  const ax = x + pad + 5 * k, ay = y + pad + nameH + 5 * k, aw = w - pad * 2 - 10 * k, ah = detail ? h * 0.33 : h * 0.4;
  const art = g.createRadialGradient(ax + aw / 2, ay + ah / 2, 2, ax + aw / 2, ay + ah / 2, aw * 0.7);
  art.addColorStop(0, shade(ty.c, 0.55)); art.addColorStop(1, shade(ty.c, -0.4));
  g.fillStyle = art; rr(g, ax, ay, aw, ah, 6 * k).fill();
  if (!dim) for (let i = 0; i < 5; i++) { const a = t * 0.6 + i * 1.3; g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.arc(ax + aw / 2 + Math.cos(a) * aw * 0.36, ay + ah / 2 + Math.sin(a * 1.3) * ah * 0.32, 2.2 * k, 0, TAU); g.fill(); }
  icon(g, c.icon, ax + aw / 2, ay + ah / 2, Math.min(aw, ah) * 0.34, "#fff6dc");
  // type ribbon
  const ry = ay + ah + 3 * k;
  txt(g, ty.label + (c.exhaust ? " · fades" : ""), x + w / 2, ry + 8 * k, 11 * k, shade(ty.c, -0.3), "center", 700);
  // text
  if (detail) {
    const lines = wrap(g, cardDesc(id), w - pad * 2 - 12 * k, 13 * k, 600);
    const lh = 15.5 * k, top = ry + 18 * k, room = y + h - pad - 4 * k - top;
    const sz = lines.length * lh > room ? 12 * k : 13 * k;
    lines.slice(0, Math.floor(room / (sz * 1.18))).forEach((l, i) => txt(g, l, x + w / 2, top + i * sz * 1.18 + sz * 0.6, sz, "#3a2c1a", "center", 600));
  } else {
    txt(g, summary(id), x + w / 2, ry + (y + h - pad - ry) / 2 + 6 * k, 19 * k, "#3a2c1a", "center", 800);
  }
  // cost orb
  if (c.cost >= 0) {
    const ox = x + 15 * k, oy = y + 15 * k, or = 15 * k;
    const og = g.createRadialGradient(ox - 4 * k, oy - 4 * k, 2, ox, oy, or);
    og.addColorStop(0, "#fff3a8"); og.addColorStop(1, "#d99a1e");
    g.fillStyle = og; g.beginPath(); g.arc(ox, oy, or, 0, TAU); g.fill();
    g.strokeStyle = "#5b3b0b"; g.lineWidth = 2 * k; g.stroke();
    txt(g, String(cost ?? c.cost), ox, oy + 1, 18 * k, "#3b2400", "center", 900);
  }
  if (dim) { g.fillStyle = "rgba(10,8,20,.45)"; rr(g, x, y, w, h, 12 * k).fill(); }
}

/* ---------------------------------------------------------------- creatures */
export function drawCreature(g, id, x, y, s, t, { hurt = 0, lunge = 0, dead = 0 } = {}) {
  const L = ENEMIES[id].look, c = L.c;
  g.save();
  g.translate(x, y + lunge * s * 0.25);
  if (dead) { g.globalAlpha = Math.max(0, 1 - dead); g.scale(1 + dead * 0.3, 1 - dead * 0.6); }
  const bob = Math.sin(t * 2.2 + x * 0.01) * s * 0.03;
  g.translate(hurt ? Math.sin(t * 60) * s * 0.06 * hurt : 0, bob);
  // shadow
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(0, s * 0.5 - bob, s * 0.45, s * 0.09, 0, 0, TAU); g.fill();
  if (L.glow) { const gl = g.createRadialGradient(0, -s * 0.1, 2, 0, -s * 0.1, s * 0.9); gl.addColorStop(0, shade(c, 0.3) + "88"); gl.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gl; g.fillRect(-s, -s, s * 2, s * 1.6); }
  const body = g.createLinearGradient(0, -s * 0.6, 0, s * 0.5);
  body.addColorStop(0, shade(c, 0.25)); body.addColorStop(1, shade(c, -0.35));
  if (L.wings) { g.fillStyle = shade(c, 0.4) + "cc"; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * s * 0.42, -s * 0.15 + Math.sin(t * 12) * s * 0.04, s * 0.32, s * 0.18, d * -0.5, 0, TAU); g.fill(); } }
  g.fillStyle = body;
  let eyeY = -s * 0.12, eyeSpread = s * 0.14, topY = -s * 0.4;
  g.beginPath();
  switch (L.body) {
    case "blob": g.moveTo(-s * 0.42, s * 0.45); g.bezierCurveTo(-s * 0.5, -s * 0.2, -s * 0.25, -s * 0.45, 0, -s * 0.42); g.bezierCurveTo(s * 0.25, -s * 0.45, s * 0.5, -s * 0.2, s * 0.42, s * 0.45); g.closePath(); topY = -s * 0.42; break;
    case "tall": g.moveTo(-s * 0.3, s * 0.45); g.bezierCurveTo(-s * 0.36, -s * 0.2, -s * 0.2, -s * 0.62, 0, -s * 0.62); g.bezierCurveTo(s * 0.2, -s * 0.62, s * 0.36, -s * 0.2, s * 0.3, s * 0.45); g.closePath(); eyeY = -s * 0.3; eyeSpread = s * 0.1; topY = -s * 0.62; break;
    case "wide": g.ellipse(0, s * 0.12, s * 0.5, s * 0.34, 0, 0, TAU); eyeY = -s * 0.02; eyeSpread = s * 0.18; topY = -s * 0.22; break;
    case "orb": g.arc(0, -s * 0.1, s * 0.3, 0, TAU); eyeY = -s * 0.12; eyeSpread = s * 0.1; topY = -s * 0.4; break;
    case "block": g.roundRect ? g.roundRect(-s * 0.4, -s * 0.45, s * 0.8, s * 0.9, s * 0.12) : g.rect(-s * 0.4, -s * 0.45, s * 0.8, s * 0.9); eyeY = -s * 0.2; topY = -s * 0.45; break;
  }
  g.fill();
  if (L.spikes) { g.fillStyle = shade(c, -0.45); for (let i = -2; i <= 2; i++) { const px = i * s * 0.12; g.beginPath(); g.moveTo(px - s * 0.06, topY + s * 0.08); g.lineTo(px, topY - s * 0.1); g.lineTo(px + s * 0.06, topY + s * 0.08); g.fill(); } }
  if (L.horns) { g.fillStyle = "#e9dcc0"; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * s * 0.12, topY + s * 0.06); g.quadraticCurveTo(d * s * 0.3, topY - s * 0.05, d * s * 0.28, topY - s * 0.22); g.quadraticCurveTo(d * s * 0.2, topY - s * 0.02, d * s * 0.02, topY + s * 0.1); g.fill(); } }
  if (L.crown) { g.fillStyle = "#f1c232"; g.beginPath(); const cy = topY + s * 0.02; g.moveTo(-s * 0.2, cy); g.lineTo(-s * 0.22, cy - s * 0.2); g.lineTo(-s * 0.1, cy - s * 0.09); g.lineTo(0, cy - s * 0.25); g.lineTo(s * 0.1, cy - s * 0.09); g.lineTo(s * 0.22, cy - s * 0.2); g.lineTo(s * 0.2, cy); g.closePath(); g.fill(); }
  // eyes
  const n = L.eyes || 2;
  for (let i = 0; i < n; i++) {
    const ex = n === 1 ? 0 : -eyeSpread + (2 * eyeSpread * i) / (n - 1), er = s * (n === 1 ? 0.09 : 0.065);
    g.fillStyle = L.glow ? "#fff7c2" : "#fff"; g.beginPath(); g.arc(ex, eyeY, er, 0, TAU); g.fill();
    const blink = Math.sin(t * 0.9 + i + x) > 0.97 ? 0.15 : 1;
    g.fillStyle = "#1b1420"; g.beginPath(); g.ellipse(ex, eyeY + er * 0.15, er * 0.5, er * 0.55 * blink, 0, 0, TAU); g.fill();
  }
  // mouth
  g.strokeStyle = shade(c, -0.6); g.lineWidth = Math.max(2, s * 0.025); g.beginPath(); g.arc(0, eyeY + s * 0.12, s * 0.07, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  if (hurt) { g.globalCompositeOperation = "source-atop"; g.fillStyle = `rgba(255,255,255,${0.6 * hurt})`; g.fillRect(-s, -s, s * 2, s * 2); }
  g.restore();
}

// The player's mage avatar (hooded figure with a staff).
export function drawMage(g, x, y, s, t, hurt = 0) {
  g.save(); g.translate(x + (hurt ? Math.sin(t * 60) * s * 0.05 * hurt : 0), y + Math.sin(t * 2) * s * 0.02);
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(0, s * 0.5, s * 0.35, s * 0.07, 0, 0, TAU); g.fill();
  g.strokeStyle = "#8a5a2b"; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(s * 0.32, s * 0.5); g.lineTo(s * 0.38, -s * 0.5); g.stroke();
  const orb = g.createRadialGradient(s * 0.38, -s * 0.56, 1, s * 0.38, -s * 0.56, s * 0.16);
  orb.addColorStop(0, "#fff"); orb.addColorStop(0.4, "#9be7ff"); orb.addColorStop(1, "rgba(80,180,255,0)");
  g.fillStyle = orb; g.beginPath(); g.arc(s * 0.38, -s * 0.56, s * (0.15 + Math.sin(t * 4) * 0.02), 0, TAU); g.fill();
  const robe = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5); robe.addColorStop(0, "#4a3d8f"); robe.addColorStop(1, "#231b4d");
  g.fillStyle = robe; g.beginPath(); g.moveTo(-s * 0.3, s * 0.5); g.quadraticCurveTo(-s * 0.2, -s * 0.1, -s * 0.15, -s * 0.35); g.quadraticCurveTo(0, -s * 0.7, s * 0.15, -s * 0.35); g.quadraticCurveTo(s * 0.2, -s * 0.1, s * 0.3, s * 0.5); g.closePath(); g.fill();
  g.fillStyle = "#120d26"; g.beginPath(); g.ellipse(0, -s * 0.3, s * 0.1, s * 0.12, 0, 0, TAU); g.fill();
  g.fillStyle = "#9be7ff"; g.beginPath(); g.arc(-s * 0.04, -s * 0.3, s * 0.018, 0, TAU); g.arc(s * 0.04, -s * 0.3, s * 0.018, 0, TAU); g.fill();
  g.fillStyle = "#f1c232"; g.fillRect(-s * 0.22, s * 0.05, s * 0.44, s * 0.04);
  if (hurt) { g.globalCompositeOperation = "source-atop"; g.fillStyle = `rgba(255,80,80,${0.5 * hurt})`; g.fillRect(-s, -s, s * 2, s * 2); }
  g.restore();
}
