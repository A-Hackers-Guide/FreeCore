// Deepdelve canvas art: tiles, monsters, items and the hero. Draws only on the 2D context it is
// given (no DOM access), so it stays importable anywhere. Sizes are in logical pixels.
const TAU = Math.PI * 2;

export const THEMES = [
  { name: "Sandstone halls", floor: "#4a3e31", floor2: "#544636", wall: "#6b5641", wallTop: "#2b2219", line: "#54432f", glow: "#e0b56b" },
  { name: "Frost caverns", floor: "#2e3e48", floor2: "#354752", wall: "#45606c", wallTop: "#162127", line: "#36505b", glow: "#8fd3ea" },
  { name: "Ember depths", floor: "#432c2b", floor2: "#4d3230", wall: "#72423a", wallTop: "#231413", line: "#5a332d", glow: "#ff8a4f" },
  { name: "The hollow throne", floor: "#322845", floor2: "#3a2f50", wall: "#55437a", wallTop: "#17122a", line: "#433463", glow: "#c48cff" },
];
export const themeFor = (depth) => THEMES[depth >= 10 ? 3 : Math.min(2, Math.floor((depth - 1) / 3))];

const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const circ = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

export function drawFloor(g, x, y, s, th, tx, ty) {
  const h = hash(tx, ty);
  g.fillStyle = h < 0.5 ? th.floor : th.floor2;
  g.fillRect(x, y, s + 0.5, s + 0.5);
  g.strokeStyle = th.line; g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  if (h > 0.82) { g.fillStyle = "rgba(255,255,255,.06)"; g.beginPath(); g.arc(x + s * (0.3 + h * 0.4), y + s * (0.7 - h * 0.3), s * 0.08, 0, TAU); g.fill(); }
  if (h < 0.08) { g.strokeStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.moveTo(x + s * 0.2, y + s * 0.3); g.lineTo(x + s * 0.45, y + s * 0.5); g.lineTo(x + s * 0.4, y + s * 0.75); g.stroke(); }
}
// faceBelow: the tile below is floor, so draw the lit front face of the wall.
export function drawWall(g, x, y, s, th, tx, ty, faceBelow) {
  g.fillStyle = th.wallTop; g.fillRect(x, y, s + 0.5, s + 0.5);
  if (faceBelow) {
    const fy = y + s * 0.38;
    g.fillStyle = th.wall; g.fillRect(x, fy, s + 0.5, s * 0.62 + 0.5);
    g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = 1.2;
    const rows = 2, rh = (s * 0.62) / rows;
    for (let r = 0; r < rows; r++) {
      const yy = fy + r * rh;
      g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s, yy); g.stroke();
      const off = (r + tx) % 2 ? s * 0.5 : s * 0.15;
      g.beginPath(); g.moveTo(x + off, yy); g.lineTo(x + off, yy + rh); g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x, fy, s, 2);
  } else if (hash(tx, ty) > 0.7) {
    g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(x + s * 0.2, y + s * 0.25, s * 0.3, s * 0.12);
  }
}
export function drawStairs(g, x, y, s, th, t) {
  g.fillStyle = "#0b0a0e"; g.fillRect(x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8);
  for (let i = 0; i < 4; i++) {
    const k = i / 4;
    g.fillStyle = `rgba(255,255,255,${0.32 - k * 0.07})`;
    g.fillRect(x + s * (0.14 + k * 0.08), y + s * (0.16 + k * 0.18), s * (0.72 - k * 0.16), s * 0.1);
  }
  g.strokeStyle = th.glow; g.globalAlpha = 0.4 + 0.25 * Math.sin(t * 3); g.lineWidth = 2;
  g.strokeRect(x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8); g.globalAlpha = 1;
}

export function drawItem(g, I, k, x, y, s, t) {
  const cx = x + s / 2, cy = y + s / 2 + Math.sin(t * 2 + x) * s * 0.03;
  g.save(); g.translate(cx, cy); g.scale(s / 40, s / 40);
  g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(0, 13, 11, 3.5, 0, 0, TAU); g.fill();
  const kind = k === "gold" ? "gold" : I.kind;
  if (kind === "gold") {
    for (const [ox, oy] of [[-5, 6], [5, 6], [0, 1]]) { circ(g, ox, oy, 6.5, "#a8790f"); circ(g, ox, oy - 1.5, 6.5, "#ffd34a"); g.strokeStyle = "#c8960f"; g.lineWidth = 1.2; g.beginPath(); g.arc(ox, oy - 1.5, 4, 0, TAU); g.stroke(); }
  } else if (kind === "heal" || kind === "fury" || kind === "stone") {
    g.fillStyle = "#d9e4ea"; g.fillRect(-3, -14, 6, 8);
    g.fillStyle = "#8a5a3a"; g.fillRect(-3.5, -16, 7, 3);
    circ(g, 0, 3, 10, "rgba(220,235,245,.9)");
    circ(g, 0, 4, 8, I.color);
    g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-3.5, 0, 2.2, 3.5, 0.4, 0, TAU); g.fill();
    if (kind === "fury") { g.fillStyle = "#fff4"; g.fillRect(-1, 2, 2, 6); }
    if (kind === "stone") { g.strokeStyle = "#fff8"; g.lineWidth = 1.5; g.strokeRect(-3, 2, 6, 5); }
  } else if (kind === "blink" || kind === "map" || kind === "thunder") {
    g.fillStyle = "#f1e2bd"; g.fillRect(-11, -8, 22, 16);
    circ(g, -11, 0, 4, "#d8c597"); circ(g, 11, 0, 4, "#d8c597");
    g.fillStyle = I.color; g.fillRect(-11, -8, 22, 3); g.fillRect(-11, 5, 22, 3);
    g.strokeStyle = "#6a5a3c"; g.lineWidth = 1.2;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(-7, i * 3); g.lineTo(7 - Math.abs(i) * 3, i * 3); g.stroke(); }
  } else if (kind === "weapon") {
    const col = ["#9a8b7a", "#cfd8dc", "#9fe0ff", "#ffe17a"][I.tier];
    g.rotate(-0.8);
    g.fillStyle = col; g.beginPath(); g.moveTo(-2.5, -16); g.lineTo(2.5, -16); g.lineTo(2.5, 6); g.lineTo(0, I.tier >= 2 ? 3 : 8); g.lineTo(-2.5, 6); g.closePath();
    if (I.tier === 2) { g.moveTo(2, -14); g.quadraticCurveTo(13, -9, 2, -2); }
    g.fill();
    g.fillStyle = "#6b4b2a"; g.fillRect(-1.8, 6, 3.6, 9);
    g.fillStyle = "#c9a23a"; g.fillRect(-6, 5, 12, 3);
    g.rotate(0.8);
  } else if (kind === "armour") {
    const col = ["#9c7b55", "#9aa6ad", "#5f8fa0", "#b48cff"][I.tier];
    g.fillStyle = col; g.beginPath(); g.moveTo(-12, -10); g.lineTo(-5, -13); g.lineTo(0, -9); g.lineTo(5, -13); g.lineTo(12, -10); g.lineTo(9, -2); g.lineTo(9, 12); g.lineTo(-9, 12); g.lineTo(-9, -2); g.closePath(); g.fill();
    g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 1.2;
    if (I.tier >= 1) for (let yy = -5; yy < 12; yy += 4) { g.beginPath(); g.moveTo(-8, yy); g.lineTo(8, yy); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(-7, -8, 4, 16);
  }
  g.restore();
}

// Monsters face the hero; t = seconds for idle motion. s = tile size.
export function drawMonster(g, type, color, x, y, s, t, flash) {
  const big = type === "warden" ? 1.3 : type === "brute" ? 1.12 : 1;
  const cx = x + s / 2, cy = y + s / 2;
  g.save(); g.translate(cx, cy); g.scale((s / 40) * big, (s / 40) * big);
  g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse(0, 14, 12, 4, 0, 0, TAU); g.fill();
  const c = flash ? "#ffffff" : color;
  const eye = (ex, ey, r = 2, col = "#ff3b3b") => circ(g, ex, ey, r, col);
  const bob = Math.sin(t * 4 + x * 0.1) * 1.2;
  switch (type) {
    case "gnawler":
      g.strokeStyle = "#d8a7a0"; g.lineWidth = 2; g.beginPath(); g.moveTo(9, 8); g.quadraticCurveTo(18, 6 + bob, 16, -2); g.stroke();
      g.fillStyle = c; g.beginPath(); g.ellipse(0, 6, 11, 7, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(-9, 2, 6, 5, -0.3, 0, TAU); g.fill();
      circ(g, -9, -3, 3, "#d8a7a0"); circ(g, -5, -3, 3, "#d8a7a0"); eye(-11, 1, 1.6); circ(g, -15, 3, 1.3, "#222");
      break;
    case "flitter": {
      const f = Math.sin(t * 18) * 8;
      g.fillStyle = flash ? c : "#5b3f9a";
      g.beginPath(); g.moveTo(-3, -2 + bob); g.lineTo(-17, -8 - f + bob); g.lineTo(-13, 2 + bob); g.lineTo(-8, 0 + bob); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(3, -2 + bob); g.lineTo(17, -8 - f + bob); g.lineTo(13, 2 + bob); g.lineTo(8, 0 + bob); g.closePath(); g.fill();
      circ(g, 0, bob, 6.5, c); eye(-2.5, -1 + bob, 1.5, "#ffe14d"); eye(2.5, -1 + bob, 1.5, "#ffe14d");
      g.fillStyle = c; g.beginPath(); g.moveTo(-4, -5 + bob); g.lineTo(-2, -10 + bob); g.lineTo(0, -5 + bob); g.lineTo(2, -10 + bob); g.lineTo(4, -5 + bob); g.fill();
      break;
    }
    case "ooze": {
      const w = Math.sin(t * 3) * 1.5;
      g.fillStyle = c; g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(-14 - w, 13); g.quadraticCurveTo(-15, -12 + w, 0, -12 - w); g.quadraticCurveTo(15, -12 + w, 14 + w, 13); g.closePath(); g.fill();
      g.globalAlpha = 1; g.fillStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.ellipse(-5, -5, 3, 5, 0.3, 0, TAU); g.fill();
      circ(g, -4, 2, 2.5, "#123"); circ(g, 5, 2, 2.5, "#123");
      break;
    }
    case "sporecap":
      g.fillStyle = flash ? c : "#efe2c4"; g.fillRect(-4, -1, 8, 14);
      g.fillStyle = c; g.beginPath(); g.ellipse(0, -2, 15, 10, 0, Math.PI, TAU); g.fill();
      for (const [ox, oy] of [[-7, -6], [2, -9], [8, -4]]) circ(g, ox, oy, 2.2, "#fff2d0");
      eye(-2, 5, 1.5, "#222"); eye(2, 5, 1.5, "#222");
      if (!flash) { g.fillStyle = "rgba(210,160,70,.35)"; for (let i = 0; i < 3; i++) circ(g, Math.sin(t * 1.3 + i * 2) * 12, -14 - ((t * 8 + i * 7) % 10), 1.6, "rgba(230,190,90,.45)"); }
      break;
    case "skulker":
      g.fillStyle = c; g.beginPath(); g.moveTo(-11, 13); g.quadraticCurveTo(-13, -6, 0, -13 + bob); g.quadraticCurveTo(13, -6, 11, 13); g.closePath(); g.fill();
      g.fillStyle = "#1c2412"; g.beginPath(); g.ellipse(0, -3 + bob, 7, 6, 0, 0, TAU); g.fill();
      eye(-3, -3 + bob, 1.8, "#ffe14d"); eye(3, -3 + bob, 1.8, "#ffe14d");
      g.strokeStyle = "#cfd8dc"; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 4); g.lineTo(16, -6); g.stroke();
      break;
    case "pilferer":
      g.fillStyle = "#6b5520"; circ(g, 10, 6, 6, flash ? c : "#8a6d2a");
      g.fillStyle = c; g.beginPath(); g.moveTo(-10, 13); g.lineTo(-7, -6); g.quadraticCurveTo(0, -15 + bob, 7, -6); g.lineTo(9, 13); g.closePath(); g.fill();
      g.fillStyle = "#2a2410"; g.fillRect(-6, -6 + bob, 12, 5);
      eye(-3, -3.5 + bob, 1.5, "#fff"); eye(3, -3.5 + bob, 1.5, "#fff");
      g.fillStyle = "#ffd34a"; g.font = "bold 8px sans-serif"; g.textAlign = "center"; g.fillText("$", 10, 9);
      break;
    case "archer":
      g.strokeStyle = flash ? c : "#8a6a44"; g.lineWidth = 2.2; g.beginPath(); g.arc(-8, 0, 13, -1.1, 1.1); g.stroke();
      g.strokeStyle = "#ddd"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-8 + 13 * Math.cos(-1.1), 13 * Math.sin(-1.1)); g.lineTo(-8 + 13 * Math.cos(1.1), 13 * Math.sin(1.1)); g.stroke();
      g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 12); g.moveTo(-5, 4); g.lineTo(5, 4); g.moveTo(-4, 8); g.lineTo(4, 8); g.stroke();
      circ(g, 0, -7 + bob * 0.5, 7, c);
      circ(g, -2.5, -7 + bob * 0.5, 2, "#1a1a1a"); circ(g, 2.5, -7 + bob * 0.5, 2, "#1a1a1a");
      g.fillStyle = "#1a1a1a"; g.fillRect(-3, -2 + bob * 0.5, 6, 1.5);
      break;
    case "wisp": {
      const a = 0.55 + 0.25 * Math.sin(t * 5);
      g.globalAlpha = a;
      const gr = g.createRadialGradient(0, 0, 2, 0, 0, 16); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.4, c); gr.addColorStop(1, "rgba(127,214,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(0, bob, 16, 0, TAU); g.fill();
      g.globalAlpha = 1; eye(-3, bob - 1, 1.6, "#0b2a3a"); eye(3, bob - 1, 1.6, "#0b2a3a");
      break;
    }
    case "brute":
      g.fillStyle = c; g.beginPath(); g.ellipse(0, 3, 14, 11, 0, 0, TAU); g.fill();
      circ(g, -14, 6 + bob, 5, c); circ(g, 14, 6 - bob, 5, c);
      g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(4, 6, 6, 4, 0.5, 0, TAU); g.fill();
      circ(g, 0, -9, 7, c); eye(-3, -9, 1.8, "#ff9b2f"); eye(3, -9, 1.8, "#ff9b2f");
      g.fillStyle = "#fff"; g.fillRect(-4, -5, 2, 2.5); g.fillRect(2, -5, 2, 2.5);
      break;
    case "imp": {
      const fl = Math.sin(t * 12) * 2;
      g.fillStyle = "rgba(255,190,60,.7)"; g.beginPath(); g.moveTo(-6, -10); g.quadraticCurveTo(0, -24 - fl, 6, -10); g.fill();
      g.fillStyle = c; circ(g, 0, 2 + bob, 10, c);
      g.beginPath(); g.moveTo(-8, -4 + bob); g.lineTo(-11, -13 + bob); g.lineTo(-4, -7 + bob); g.moveTo(8, -4 + bob); g.lineTo(11, -13 + bob); g.lineTo(4, -7 + bob); g.fill();
      eye(-3.5, 0 + bob, 2, "#ffee88"); eye(3.5, 0 + bob, 2, "#ffee88");
      g.strokeStyle = "#3a0d00"; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 5 + bob, 3.5, 0.2, Math.PI - 0.2); g.stroke();
      break;
    }
    case "warden": {
      const gr = g.createRadialGradient(0, -2, 2, 0, 0, 22); gr.addColorStop(0, "rgba(196,140,255,.5)"); gr.addColorStop(1, "rgba(196,140,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill();
      g.fillStyle = flash ? c : "#2b1a44"; g.beginPath(); g.moveTo(-15, 15); g.quadraticCurveTo(-16, -10, 0, -17 + bob); g.quadraticCurveTo(16, -10, 15, 15); g.closePath(); g.fill();
      g.strokeStyle = c; g.lineWidth = 2; g.stroke();
      g.fillStyle = "#08040f"; g.beginPath(); g.ellipse(0, -5 + bob, 8, 7, 0, 0, TAU); g.fill();
      eye(-3.5, -5 + bob, 2.2, "#e6c8ff"); eye(3.5, -5 + bob, 2.2, "#e6c8ff");
      g.fillStyle = c; for (let i = 0; i < 3; i++) { const a = t * 1.5 + (i * TAU) / 3; circ(g, Math.cos(a) * 18, Math.sin(a) * 6 - 2, 2.2, c); }
      break;
    }
  }
  g.restore();
}

export function drawHero(g, x, y, s, t, face, col, flash, fury) {
  g.save(); g.translate(x + s / 2, y + s / 2); g.scale((s / 40) * face, s / 40);
  if (fury) { g.fillStyle = "rgba(255,120,40,.25)"; g.beginPath(); g.arc(0, 0, 18 + Math.sin(t * 8) * 1.5, 0, TAU); g.fill(); }
  g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse(0, 14, 11, 3.8, 0, 0, TAU); g.fill();
  const bob = Math.sin(t * 3) * 0.8;
  g.fillStyle = flash ? "#fff" : col; g.beginPath(); g.moveTo(-9, 12); g.lineTo(-7, -2 + bob); g.lineTo(7, -2 + bob); g.lineTo(9, 12); g.closePath(); g.fill(); // cloak
  g.fillStyle = flash ? "#fff" : "#c9ced6"; g.fillRect(-6, -2 + bob, 12, 10); // mail
  circ(g, 0, -8 + bob, 6.5, flash ? "#fff" : "#f1c9a5");
  g.fillStyle = flash ? "#fff" : "#9aa3ad"; g.beginPath(); g.arc(0, -9 + bob, 7, Math.PI, TAU); g.fill(); g.fillRect(-7, -9 + bob, 14, 2.5); // helm
  circ(g, 2.5, -7 + bob, 1.2, "#222");
  g.strokeStyle = "#e6edf3"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(9, 6); g.lineTo(15, -10); g.stroke(); // sword
  g.strokeStyle = "#c9a23a"; g.lineWidth = 2; g.beginPath(); g.moveTo(6, 4); g.lineTo(12, 7); g.stroke();
  g.fillStyle = "#7a5230"; g.beginPath(); g.ellipse(-9, 4, 4.5, 6.5, 0, 0, TAU); g.fill(); // shield
  g.restore();
}
