/* =============================================================================
   FreeArithmetic visuals: Visual object (contract section 5) -> SVG / HTML string.
   PURE module: no DOM access, imports in node. Colours come from the core CSS
   variables (--text, --muted, --line, --panel, --panel-2, --accent) plus bright
   fills that read on light and dark themes. All art is original and simple.

     renderVisual(v, opts?) -> string      opts.math(markup) -> HTML for table cells
                                           opts.strict: throw instead of placeholder
     registerVisuals({ "sci-cell": (v) => "<svg..." })  subject renderers (prefixed)
     VISUAL_TYPES                           built-in type names
   ============================================================================= */
import { compile } from "./expr.js";

/* ------------------------------------------------------------------ helpers */
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const num = (x, d = 0) => { const n = typeof x === "string" && x.trim() !== "" ? Number(x) : x; return isNum(n) ? n : d; };
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
const r2 = (x) => (isNum(x) ? Math.round(x * 100) / 100 : 0);           // coordinates in markup
const arr = (x) => (Array.isArray(x) ? x : []);
const str = (x) => (x == null ? "" : String(x));
const plural = (n, w, pl) => `${n} ${n === 1 ? w : pl || w + "s"}`;
let UID = 0;
const uid = (p) => `fav${p}${(++UID).toString(36)}`;

// Number for display: trims float noise, real minus sign.
function fmtN(x, dp = 3) {
  if (!isNum(x)) return "";
  const v = Math.round(x * 10 ** dp) / 10 ** dp;
  const s = String(Math.abs(v) < 1e-12 ? 0 : v);
  return s.replace(/^-/, "−");
}
// A value as a short fraction-ish label (1½, 2¾, 0.3)
const UF = { "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾", "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘", "1/6": "⅙", "5/6": "⅚", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞" };
function fracLabel(x) {
  if (!isNum(x)) return "";
  if (Math.abs(x - Math.round(x)) < 1e-9) return fmtN(Math.round(x));
  for (const d of [2, 3, 4, 5, 6, 8]) {
    const n = Math.round(Math.abs(x) * d);
    if (Math.abs(Math.abs(x) * d - n) < 1e-6) {
      const w = Math.floor(n / d), k = n % d, g = gcd(k, d);
      const key = `${k / g}/${d / g}`;
      return (x < 0 ? "−" : "") + (w ? w : "") + (UF[key] || (w ? " " : "") + key);
    }
  }
  return fmtN(x, 2);
}
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
function nice(x) {
  if (!(x > 0) || !isFinite(x)) return 1;
  const e = 10 ** Math.floor(Math.log10(x)), f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

// TeX-ish markup -> plain unicode text (for SVG labels, which cannot hold HTML)
const TEXMAP = { circ: "°", degree: "°", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", pi: "π", phi: "φ", omega: "ω", lambda: "λ", mu: "μ", sigma: "σ", Sigma: "Σ", epsilon: "ε",
  times: "×", div: "÷", cdot: "·", pm: "±", mp: "∓", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", infty: "∞", angle: "∠", triangle: "△", parallel: "∥", perp: "⊥", cong: "≅", sim: "∼",
  to: "→", rightarrow: "→", Rightarrow: "⇒", cup: "∪", cap: "∩", in: "∈", notin: "∉", emptyset: "∅", ldots: "…", cdots: "⋯", quad: " ", sqrt: "√", "%": "%", $: "$", "{": "{", "}": "}", ",": " ", " ": " " };
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺", n: "ⁿ", x: "ˣ", "°": "°" };
function plain(s) {
  s = str(s);
  if (!/[\\$^_*{}]/.test(s)) return s;
  let t = s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\\\$/g, "\u0001").replace(/\$/g, "").replace(/\u0001/g, "$");
  t = t.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2")
    .replace(/\\sqrt\[(\d)\]\{([^{}]*)\}/g, (_, n, x) => (n === "3" ? "∛" : n === "4" ? "∜" : n + "√") + x)
    .replace(/\\sqrt\{([^{}]*)\}/g, (_, x) => "√" + (x.length > 1 ? "(" + x + ")" : x))
    .replace(/\\(?:text|mathrm|textbf|mathbf|overline|vec|hat|boxed|underline)\{([^{}]*)\}/g, "$1")
    .replace(/\\color\{\w+\}\{([^{}]*)\}/g, "$1")
    .replace(/\^\{\\circ\}|\^\\circ/g, "°")
    .replace(/\\([A-Za-z]+|.)/g, (m, w) => (w in TEXMAP ? TEXMAP[w] : /^(sin|cos|tan|sec|csc|cot|log|ln|exp|lim|max|min|det|arcsin|arccos|arctan)$/.test(w) ? w : w.length === 1 ? w : ""))
    .replace(/\^\{([^{}]*)\}|\^(.)/g, (m, a, b) => { const x = a ?? b; return [...x].every((c) => SUP[c]) ? [...x].map((c) => SUP[c]).join("") : "^" + x; })
    .replace(/_\{([^{}]*)\}|_(.)/g, (m, a, b) => a ?? b)
    .replace(/[{}]/g, "");
  return t;
}
const tx = (s) => esc(plain(s));

function svg(w, h, body, label, maxW = w) {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="fa-vis" viewBox="0 0 ${r2(w)} ${r2(h)}" width="100%" style="max-width:${Math.round(maxW)}px;height:auto;display:block;margin:0 auto;overflow:visible" role="img" aria-label="${esc(label)}" font-family="${FONT}">${body}</svg>`;
}
// text: o = { size, anchor, fill, bold, base, halo }
function T(x, y, s, o = {}) {
  const t = tx(s);
  if (t === "") return "";
  const a = `x="${r2(x)}" y="${r2(y)}" text-anchor="${o.anchor || "middle"}" dominant-baseline="${o.base || "central"}" font-size="${o.size || 14}"${o.bold ? ' font-weight="700"' : ""}${o.italic ? ' font-style="italic"' : ""}`;
  const halo = o.halo ? `<text ${a} fill="none" stroke="var(--panel)" stroke-width="4" stroke-linejoin="round">${t}</text>` : "";
  return `${halo}<text ${a} fill="${o.fill || "var(--text)"}">${t}</text>`;
}
const L = (x1, y1, x2, y2, stroke = "var(--text)", w = 2, extra = "") => `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"${extra}/>`;
const C = (cx, cy, r, fill, stroke = "none", w = 1.5, extra = "") => `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(Math.max(0, r))}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"${extra}/>`;
const R = (x, y, w, h, fill, stroke = "none", sw = 1.5, rx = 0, extra = "") => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(Math.max(0, w))}" height="${r2(Math.max(0, h))}"${rx ? ` rx="${rx}"` : ""} fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${extra}/>`;
const P = (pts, fill, stroke = "none", sw = 1.5, extra = "") => `<polygon points="${pts.map(([x, y]) => `${r2(x)},${r2(y)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`;
const PATH = (d, fill, stroke = "none", sw = 1.5, extra = "") => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
function arrow(x1, y1, x2, y2, color = "var(--text)", w = 2, head = 9) {
  const a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1e-6) return "";
  const h = Math.min(head, len * 0.6);
  const bx = x2 - h * Math.cos(a), by = y2 - h * Math.sin(a);
  const p1 = [bx + (h / 2) * Math.sin(a), by - (h / 2) * Math.cos(a)], p2 = [bx - (h / 2) * Math.sin(a), by + (h / 2) * Math.cos(a)];
  return L(x1, y1, bx, by, color, w) + P([[x2, y2], p1, p2], color, color, 1);
}
// arc path (SVG y-down; angles in maths degrees, counter-clockwise)
function arcD(cx, cy, r, a0, a1) {
  const rad = (d) => (d * Math.PI) / 180;
  const sweep = a1 - a0;
  if (Math.abs(sweep) >= 359.999) return `M${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}`;
  const x0 = cx + r * Math.cos(rad(a0)), y0 = cy - r * Math.sin(rad(a0)), x1 = cx + r * Math.cos(rad(a1)), y1 = cy - r * Math.sin(rad(a1));
  return `M${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${Math.abs(sweep) > 180 ? 1 : 0} ${sweep > 0 ? 0 : 1} ${r2(x1)} ${r2(y1)}`;
}
const sectorD = (cx, cy, r, a0, a1) => (Math.abs(a1 - a0) >= 359.999 ? arcD(cx, cy, r, 0, 360) : `M${r2(cx)} ${r2(cy)}L` + arcD(cx, cy, r, a0, a1).slice(1) + "Z");

/* ------------------------------------------------------------------ colours */
const COLORS = {
  red: ["#ef4444", "#991b1b"], orange: ["#f97316", "#9a3412"], yellow: ["#facc15", "#a16207"], green: ["#22c55e", "#166534"],
  blue: ["#3b82f6", "#1e3a8a"], purple: ["#a855f7", "#6b21a8"], pink: ["#ec4899", "#9d174d"], brown: ["#a16207", "#713f12"],
  teal: ["#14b8a6", "#115e59"], gray: ["#9ca3af", "#4b5563"], grey: ["#9ca3af", "#4b5563"], black: ["#334155", "#0f172a"],
  white: ["#f8fafc", "#64748b"], gold: ["#eab308", "#854d0e"], silver: ["#cbd5e1", "#64748b"], violet: ["#8b5cf6", "#5b21b6"],
};
const PALETTE = ["#3b82f6", "#f97316", "#22c55e", "#ec4899", "#a855f7", "#facc15", "#14b8a6", "#ef4444", "#84cc16", "#6366f1"];
function col(name, i = 0) {
  const k = str(name).toLowerCase().trim();
  if (COLORS[k]) return COLORS[k];
  if (/^#[0-9a-f]{3,8}$/i.test(k)) return [k, "var(--text)"];
  const c = PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];
  return [c, "var(--text)"];
}

/* -------------------------------------------- shape icons (shared drawers)
   icon(name, cx, cy, s, color) draws a friendly shape filling about s x s. */
const SHAPE_DEFAULT = { apple: "red", star: "yellow", ball: "blue", dot: "accent", square: "orange", heart: "pink", fish: "orange", car: "blue",
  circle: "blue", triangle: "green", rectangle: "orange", pentagon: "purple", hexagon: "teal", octagon: "red", rhombus: "pink", diamond: "pink",
  trapezoid: "yellow", parallelogram: "purple", oval: "teal", kite: "orange", cube: "blue", sphere: "red", cone: "orange", cylinder: "green", pyramid: "yellow", prism: "purple" };
function starPts(cx, cy, R, r, n = 5) {
  const out = [];
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r : R; out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
  return out;
}
function regPts(cx, cy, R, n, rot = -Math.PI / 2) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = rot + (i * 2 * Math.PI) / n; out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  return out;
}
function heartD(cx, cy, s) {
  const k = s / 2;
  return `M${r2(cx)} ${r2(cy + k * 0.85)}C${r2(cx - k * 1.15)} ${r2(cy + k * 0.05)} ${r2(cx - k * 0.95)} ${r2(cy - k * 0.95)} ${r2(cx)} ${r2(cy - k * 0.4)}C${r2(cx + k * 0.95)} ${r2(cy - k * 0.95)} ${r2(cx + k * 1.15)} ${r2(cy + k * 0.05)} ${r2(cx)} ${r2(cy + k * 0.85)}Z`;
}
function icon(name, cx, cy, s, color) {
  const nm = str(name).toLowerCase();
  const ck = color || SHAPE_DEFAULT[nm] || "blue";
  const [f, k] = ck === "accent" ? ["var(--accent)", "var(--text)"] : col(ck);
  const h = s / 2, sw = Math.max(1.2, s / 22);
  switch (nm) {
    case "apple":
      return PATH(`M${r2(cx)} ${r2(cy - h * 0.5)}C${r2(cx - h * 0.25)} ${r2(cy - h * 0.8)} ${r2(cx - h * 0.95)} ${r2(cy - h * 0.7)} ${r2(cx - h * 0.9)} ${r2(cy)}C${r2(cx - h * 0.85)} ${r2(cy + h * 0.7)} ${r2(cx - h * 0.35)} ${r2(cy + h * 0.95)} ${r2(cx)} ${r2(cy + h * 0.78)}C${r2(cx + h * 0.35)} ${r2(cy + h * 0.95)} ${r2(cx + h * 0.85)} ${r2(cy + h * 0.7)} ${r2(cx + h * 0.9)} ${r2(cy)}C${r2(cx + h * 0.95)} ${r2(cy - h * 0.7)} ${r2(cx + h * 0.25)} ${r2(cy - h * 0.8)} ${r2(cx)} ${r2(cy - h * 0.5)}Z`, f, k, sw)
        + L(cx, cy - h * 0.5, cx + h * 0.1, cy - h * 0.92, "#78350f", sw * 1.4)
        + PATH(`M${r2(cx + h * 0.08)} ${r2(cy - h * 0.72)}q${r2(h * 0.35)} ${r2(-h * 0.35)} ${r2(h * 0.6)} ${r2(-h * 0.15)}q${r2(-h * 0.3)} ${r2(h * 0.3)} ${r2(-h * 0.6)} ${r2(h * 0.15)}Z`, "#22c55e", "#166534", sw * 0.6)
        + C(cx - h * 0.4, cy - h * 0.15, h * 0.13, "#fff", "none", 0, ' opacity=".55"');
    case "star":
      return P(starPts(cx, cy + h * 0.06, h * 0.98, h * 0.42), f, k, sw);
    case "ball":
      return C(cx, cy, h * 0.88, f, k, sw) + PATH(`M${r2(cx - h * 0.88)} ${r2(cy)}Q${r2(cx)} ${r2(cy + h * 0.55)} ${r2(cx + h * 0.88)} ${r2(cy)}`, "none", "#fff", sw * 1.6) + PATH(`M${r2(cx)} ${r2(cy - h * 0.88)}Q${r2(cx - h * 0.5)} ${r2(cy)} ${r2(cx)} ${r2(cy + h * 0.88)}`, "none", "#fff", sw * 1.2, ' opacity=".7"');
    case "dot":
      return C(cx, cy, h * 0.62, f, k, sw);
    case "circle":
      return C(cx, cy, h * 0.9, f, k, sw);
    case "square":
      return R(cx - h * 0.8, cy - h * 0.8, h * 1.6, h * 1.6, f, k, sw, Math.round(s / 14));
    case "rectangle":
      return R(cx - h * 0.95, cy - h * 0.55, h * 1.9, h * 1.1, f, k, sw, 2);
    case "heart":
      return PATH(heartD(cx, cy, s * 0.95), f, k, sw);
    case "triangle":
      return P([[cx, cy - h * 0.85], [cx + h * 0.95, cy + h * 0.75], [cx - h * 0.95, cy + h * 0.75]], f, k, sw);
    case "pentagon": return P(regPts(cx, cy + h * 0.06, h * 0.92, 5), f, k, sw);
    case "hexagon": return P(regPts(cx, cy, h * 0.92, 6, 0), f, k, sw);
    case "octagon": return P(regPts(cx, cy, h * 0.92, 8, Math.PI / 8), f, k, sw);
    case "rhombus": case "diamond": return P([[cx, cy - h * 0.92], [cx + h * 0.7, cy], [cx, cy + h * 0.92], [cx - h * 0.7, cy]], f, k, sw);
    case "kite": return P([[cx, cy - h * 0.92], [cx + h * 0.62, cy - h * 0.25], [cx, cy + h * 0.92], [cx - h * 0.62, cy - h * 0.25]], f, k, sw);
    case "trapezoid": return P([[cx - h * 0.5, cy - h * 0.55], [cx + h * 0.5, cy - h * 0.55], [cx + h * 0.95, cy + h * 0.55], [cx - h * 0.95, cy + h * 0.55]], f, k, sw);
    case "parallelogram": return P([[cx - h * 0.45, cy - h * 0.55], [cx + h * 0.95, cy - h * 0.55], [cx + h * 0.45, cy + h * 0.55], [cx - h * 0.95, cy + h * 0.55]], f, k, sw);
    case "oval": return `<ellipse cx="${r2(cx)}" cy="${r2(cy)}" rx="${r2(h * 0.95)}" ry="${r2(h * 0.6)}" fill="${f}" stroke="${k}" stroke-width="${sw}"/>`;
    case "fish":
      return `<ellipse cx="${r2(cx - h * 0.1)}" cy="${r2(cy)}" rx="${r2(h * 0.62)}" ry="${r2(h * 0.42)}" fill="${f}" stroke="${k}" stroke-width="${sw}"/>`
        + P([[cx + h * 0.45, cy], [cx + h * 0.95, cy - h * 0.42], [cx + h * 0.95, cy + h * 0.42]], f, k, sw)
        + C(cx - h * 0.4, cy - h * 0.08, h * 0.09, "#111827") + PATH(`M${r2(cx - h * 0.05)} ${r2(cy - h * 0.25)}q${r2(h * 0.15)} ${r2(h * 0.25)} 0 ${r2(h * 0.5)}`, "none", k, sw * 0.8);
    case "car":
      return PATH(`M${r2(cx - h * 0.95)} ${r2(cy + h * 0.3)}v${r2(-h * 0.38)}q0 ${r2(-h * 0.12)} ${r2(h * 0.14)} ${r2(-h * 0.14)}h${r2(h * 0.2)}l${r2(h * 0.25)} ${r2(-h * 0.36)}h${r2(h * 0.75)}l${r2(h * 0.3)} ${r2(h * 0.36)}h${r2(h * 0.12)}q${r2(h * 0.14)} 0 ${r2(h * 0.14)} ${r2(h * 0.14)}v${r2(h * 0.38)}Z`, f, k, sw)
        + P([[cx - h * 0.36, cy - h * 0.25], [cx - h * 0.18, cy - h * 0.5], [cx + h * 0.12, cy - h * 0.5], [cx + h * 0.12, cy - h * 0.25]], "#e0f2fe", k, sw * 0.6)
        + P([[cx + h * 0.22, cy - h * 0.25], [cx + h * 0.22, cy - h * 0.5], [cx + h * 0.42, cy - h * 0.5], [cx + h * 0.6, cy - h * 0.25]], "#e0f2fe", k, sw * 0.6)
        + C(cx - h * 0.5, cy + h * 0.32, h * 0.2, "#1f2937", "#9ca3af", sw) + C(cx + h * 0.5, cy + h * 0.32, h * 0.2, "#1f2937", "#9ca3af", sw);
    case "cube": {
      const a = h * 1.1, o = h * 0.45, x = cx - h * 0.8, y = cy - h * 0.45;
      return R(x, y, a, a, f, k, sw) + P([[x, y], [x + o, y - o], [x + a + o, y - o], [x + a, y]], "#ffffff", k, sw, ' fill-opacity=".45"') + P([[x + a, y], [x + a + o, y - o], [x + a + o, y + a - o], [x + a, y + a]], "#000000", k, sw, ' fill-opacity=".18"') + R(x, y, a, a, "none", k, sw);
    }
    case "sphere":
      return C(cx, cy, h * 0.9, f, k, sw) + `<ellipse cx="${r2(cx)}" cy="${r2(cy)}" rx="${r2(h * 0.9)}" ry="${r2(h * 0.28)}" fill="none" stroke="${k}" stroke-width="${sw * 0.7}" stroke-dasharray="3 3"/>` + C(cx - h * 0.35, cy - h * 0.38, h * 0.16, "#fff", "none", 0, ' opacity=".5"');
    case "cylinder": {
      const rx = h * 0.62, ry = h * 0.2, t = cy - h * 0.7, b = cy + h * 0.7;
      return PATH(`M${r2(cx - rx)} ${r2(t)}V${r2(b)}A${r2(rx)} ${r2(ry)} 0 0 0 ${r2(cx + rx)} ${r2(b)}V${r2(t)}`, f, k, sw) + `<ellipse cx="${r2(cx)}" cy="${r2(t)}" rx="${r2(rx)}" ry="${r2(ry)}" fill="${f}" stroke="${k}" stroke-width="${sw}"/>` + `<ellipse cx="${r2(cx)}" cy="${r2(t)}" rx="${r2(rx)}" ry="${r2(ry)}" fill="#fff" fill-opacity=".35" stroke="none"/>`;
    }
    case "cone": {
      const rx = h * 0.7, ry = h * 0.2, b = cy + h * 0.72;
      return PATH(`M${r2(cx)} ${r2(cy - h * 0.9)}L${r2(cx - rx)} ${r2(b)}A${r2(rx)} ${r2(ry)} 0 0 0 ${r2(cx + rx)} ${r2(b)}Z`, f, k, sw) + PATH(`M${r2(cx - rx)} ${r2(b)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(cx + rx)} ${r2(b)}`, "none", k, sw * 0.7, ' stroke-dasharray="3 3"');
    }
    case "pyramid": {
      const apex = [cx, cy - h * 0.9], bl = [cx - h * 0.9, cy + h * 0.6], br = [cx + h * 0.45, cy + h * 0.78], bk = [cx + h * 0.9, cy + h * 0.35];
      return P([apex, bl, br], f, k, sw) + P([apex, br, bk], "#000000", k, sw, ' fill-opacity=".2"') + P([apex, br, bk], "none", k, sw) + PATH(`M${r2(bl[0])} ${r2(bl[1])}L${r2(cx - h * 0.45)} ${r2(cy + h * 0.2)}L${r2(bk[0])} ${r2(bk[1])}M${r2(cx - h * 0.45)} ${r2(cy + h * 0.2)}L${r2(apex[0])} ${r2(apex[1])}`, "none", k, sw * 0.7, ' stroke-dasharray="3 3"') + P([apex, bl, br], "none", k, sw);
    }
    case "prism": {
      const a = [cx - h * 0.95, cy + h * 0.6], b = [cx + h * 0.2, cy + h * 0.6], c = [cx - h * 0.38, cy - h * 0.45], o = [h * 0.75, -h * 0.4];
      const sh = ([x, y]) => [x + o[0], y + o[1]];
      return P([c, sh(c), sh(b), b], "#000000", k, sw, ' fill-opacity=".2"') + P([c, sh(c), sh(b), b], "none", k, sw) + P([a, b, c], f, k, sw) + PATH(`M${r2(a[0])} ${r2(a[1])}L${r2(sh(a)[0])} ${r2(sh(a)[1])}L${r2(sh(b)[0])} ${r2(sh(b)[1])}M${r2(sh(a)[0])} ${r2(sh(a)[1])}L${r2(sh(c)[0])} ${r2(sh(c)[1])}`, "none", k, sw * 0.7, ' stroke-dasharray="3 3"');
    }
    default:
      return C(cx, cy, h * 0.7, f, k, sw);
  }
}
const SHAPE_WORD = { apple: "apples", star: "stars", ball: "balls", dot: "dots", square: "squares", heart: "hearts", fish: "fish", car: "cars" };

/* ===================================================================== types */
const R_ = Object.create(null);

/* -------------------------------------------------------------- objects */
R_.objects = (v) => {
  const groups = arr(v.groups).map((g) => ({ n: clampN(Math.round(num(g && g.n)), 0, 120), shape: str(g && g.shape) || "dot", color: g && g.color }));
  const total = groups.reduce((s, g) => s + g.n, 0);
  const cross = clampN(Math.round(num(v.cross)), 0, total);
  const S = 40, GAP = 26, MAXW = 560;
  let x = 0, y = 0, rowH = 0, W = 0, body = "", idx = 0;
  const boxes = [];
  for (const g of groups) {
    if (!g.n) continue;
    const cols = Math.min(g.n, g.n > 10 ? 10 : 5), rows = Math.ceil(g.n / cols);
    const gw = cols * S, gh = rows * S;
    if (x > 0 && x + gw > MAXW) { x = 0; y += rowH + GAP / 2; rowH = 0; }
    boxes.push({ g, x, y, cols });
    x += gw + GAP; rowH = Math.max(rowH, gh); W = Math.max(W, x - GAP);
  }
  const H = y + rowH;
  for (const b of boxes) {
    for (let i = 0; i < b.g.n; i++) {
      const cx = b.x + (i % b.cols) * S + S / 2, cy = b.y + Math.floor(i / b.cols) * S + S / 2;
      body += icon(b.g.shape, cx, cy, S * 0.8, b.g.color);
      if (idx >= total - cross) body += L(cx - 14, cy - 14, cx + 14, cy + 14, "#dc2626", 3.5) + L(cx + 14, cy - 14, cx - 14, cy + 14, "#dc2626", 3.5);
      idx++;
    }
  }
  const desc = groups.filter((g) => g.n).map((g) => `${g.n} ${g.color ? g.color + " " : ""}${g.n === 1 ? g.shape : SHAPE_WORD[g.shape] || g.shape + "s"}`).join(" and ");
  if (!total) return svg(120, 60, R(4, 4, 112, 52, "var(--panel-2)", "var(--line)", 1.5, 10) + T(60, 30, "0", { fill: "var(--muted)" }), "No objects", 120);
  return svg(W + 8, H + 8, `<g transform="translate(4 4)">${body}</g>`, desc + (cross ? `, ${cross} crossed out` : ""), Math.min(W + 8, 560));
};

/* ------------------------------------------------------------- tenframe */
R_.tenframe = (v) => {
  const n = clampN(Math.round(num(v.n)), 0, 100), n2 = clampN(Math.round(num(v.n2)), 0, 100 - n);
  const frames = Math.max(1, Math.ceil((n + n2) / 10)), S = 34, FW = 5 * S, FH = 2 * S, GAP = 16, perRow = 2;
  const cols = Math.min(frames, perRow), rows = Math.ceil(frames / perRow);
  const W = cols * FW + (cols - 1) * GAP + 6, H = rows * FH + (rows - 1) * GAP + 6;
  let b = "";
  for (let f = 0; f < frames; f++) {
    const ox = 3 + (f % perRow) * (FW + GAP), oy = 3 + Math.floor(f / perRow) * (FH + GAP);
    b += R(ox, oy, FW, FH, "var(--panel)", "var(--text)", 2.5, 4);
    for (let c = 1; c < 5; c++) b += L(ox + c * S, oy, ox + c * S, oy + FH, "var(--text)", 1.5);
    b += L(ox, oy + S, ox + FW, oy + S, "var(--text)", 1.5);
    for (let i = 0; i < 10; i++) {
      const k = f * 10 + i;
      if (k >= n + n2) break;
      const cx = ox + (i % 5) * S + S / 2, cy = oy + Math.floor(i / 5) * S + S / 2;
      b += k < n ? C(cx, cy, S * 0.36, "#ef4444", "#991b1b", 1.5) : C(cx, cy, S * 0.36, "#facc15", "#a16207", 1.5);
    }
  }
  return svg(W, H, b, `Ten frame${frames > 1 ? "s" : ""} showing ${n}${n2 ? ` and ${n2}` : ""}`, Math.min(W, 380));
};

/* ----------------------------------------------------------------- dice */
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
R_.dice = (v) => {
  const vals = arr(v.values).map((x) => Math.round(num(x)));
  if (!vals.length) vals.push(1);
  const S = 64, G = 14, W = vals.length * S + (vals.length - 1) * G + 6;
  let b = "";
  vals.forEach((val, i) => {
    const x = 3 + i * (S + G), y = 3, cx = x + S / 2, cy = y + S / 2;
    b += R(x, y, S, S, "#ffffff", "#334155", 2.5, 12);
    if (PIPS[val]) for (const [dx, dy] of PIPS[val]) b += C(cx + dx * 17, cy + dy * 17, 6, "#1f2937");
    else b += `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="26" font-weight="700" fill="#1f2937">${esc(fmtN(val))}</text>`;
  });
  return svg(W, S + 6, b, `${vals.length === 1 ? "A die" : "Dice"} showing ${vals.join(" and ")}`, Math.min(W, 420));
};

/* -------------------------------------------------------------- fingers */
function hand(ox, up, mirror) {
  // a friendly hand: palm + 5 fingers; `up` fingers raised (thumb last)
  const skin = "#f6c7a1", line = "#b7794a";
  const m = (x) => (mirror ? 2 * ox + 60 - x : x);
  let b = "";
  const fx = [ox + 8, ox + 20, ox + 32, ox + 44], fh = [34, 42, 46, 44];   // pinky .. index (index next to the thumb)
  for (let i = 0; i < 4; i++) {
    const raised = up > 3 - i;
    const hgt = raised ? fh[i] : 12, x = m(fx[i]) - (mirror ? 10 : 0);
    b += R(x, 60 - hgt, 10, hgt + 8, skin, line, 1.6, 5);
    if (!raised) b += L(x + 2, 58, x + 8, 58, line, 1.2);
  }
  b += R(m(ox + 4) - (mirror ? 52 : 0), 56, 52, 48, skin, line, 1.8, 14);
  const th = up > 4;
  const tx0 = m(ox + 56), ty0 = 84;
  if (th) b += `<g transform="rotate(${mirror ? 30 : -30} ${r2(tx0)} ${ty0})">${R(tx0 - 5, ty0 - 34, 11, 38, skin, line, 1.6, 5.5)}</g>`;
  else b += R(Math.min(tx0, m(ox + 30)) - (mirror ? 0 : 0), 72, 26, 11, skin, line, 1.6, 5.5);
  return b;
}
R_.fingers = (v) => {
  const n = clampN(Math.round(num(v.n)), 0, 10);
  const two = n > 5;
  const left = two ? 5 : n, right = two ? n - 5 : 0;
  const W = two ? 170 : 80;
  // order of raising: index, middle, ring, pinky, thumb
  let b = hand(8, left, false);
  if (two) b += hand(96, right, true);
  return svg(W, 110, b, `${plural(n, "finger")} held up`, two ? 200 : 110);
};

/* ---------------------------------------------------------------- clock */
R_.clock = (v) => {
  let h = Math.round(num(v.h, 12)), m = clampN(Math.round(num(v.m)), 0, 59);
  h = ((h % 12) + 12) % 12 || 12;
  const cx = 110, cy = 110, Rr = 96;
  let b = C(cx, cy, Rr + 4, "var(--panel)", "var(--text)", 4) + C(cx, cy, Rr - 2, "none", "var(--line)", 1);
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 * Math.PI) / 180, big = i % 5 === 0;
    const r1 = Rr - (big ? 10 : 5);
    b += L(cx + r1 * Math.sin(a), cy - r1 * Math.cos(a), cx + (Rr - 1) * Math.sin(a), cy - (Rr - 1) * Math.cos(a), big ? "var(--text)" : "var(--muted)", big ? 2.5 : 1);
  }
  for (let i = 1; i <= 12; i++) {
    const a = (i * 30 * Math.PI) / 180, rr = Rr - 24;
    b += T(cx + rr * Math.sin(a), cy - rr * Math.cos(a) + 1, String(i), { size: 18, bold: true });
    if (v.showMinutes) { const r3 = Rr + 14; b += T(cx + r3 * Math.sin(a), cy - r3 * Math.cos(a), String((i * 5) % 60).padStart(2, "0"), { size: 10, fill: "var(--muted)" }); }
  }
  const ha = (((h % 12) + m / 60) * 30 * Math.PI) / 180, ma = (m * 6 * Math.PI) / 180;
  b += L(cx, cy, cx + 50 * Math.sin(ha), cy - 50 * Math.cos(ha), "var(--text)", 7);
  b += L(cx, cy, cx + 78 * Math.sin(ma), cy - 78 * Math.cos(ma), "var(--accent)", 4);
  b += C(cx, cy, 6, "var(--text)");
  const pad = v.showMinutes ? 22 : 8;
  return `${svg(220 + 2 * pad, 220 + 2 * pad, `<g transform="translate(${pad} ${pad})">${b}</g>`, `Clock showing ${h}:${String(m).padStart(2, "0")}`, 240)}`;
};

/* ---------------------------------------------------------------- coins */
const COIN = {
  penny: { r: 15, label: "1¢", fill: "#c8794a", ring: "#8a4b24", word: "penny", pl: "pennies" },
  nickel: { r: 17.5, label: "5¢", fill: "#c3c9d1", ring: "#6b7280", word: "nickel" },
  dime: { r: 13.5, label: "10¢", fill: "#d4d9e0", ring: "#6b7280", word: "dime" },
  quarter: { r: 20, label: "25¢", fill: "#cdd3db", ring: "#6b7280", word: "quarter" },
  half: { r: 23, label: "50¢", fill: "#d1d5db", ring: "#6b7280", word: "half dollar" },
  dollar: { r: 21.5, label: "$1", fill: "#e3b341", ring: "#8a6514", word: "dollar coin" },
};
const BILL = { one: 1, five: 5, ten: 10, twenty: 20, fifty: 50, hundred: 100 };
R_.coins = (v) => {
  const list = arr(v.coins).map((c) => str(c).toLowerCase());
  const items = list.map((c) => (COIN[c] ? { kind: "coin", c, w: COIN[c].r * 2 + 8 } : BILL[c] ? { kind: "bill", c, w: 108 } : { kind: "coin", c: "?", w: 40 }));
  const MAXW = 460;
  let x = 4, y = 4, rowH = 0, W = 0, b = "";
  const place = [];
  for (const it of items) {
    const hgt = it.kind === "bill" ? 52 : 54;
    if (x + it.w > MAXW && x > 4) { x = 4; y += rowH + 6; rowH = 0; }
    place.push({ ...it, x, y }); x += it.w + 4; rowH = Math.max(rowH, hgt); W = Math.max(W, x);
  }
  for (const p of place) {
    if (p.kind === "bill") {
      const val = BILL[p.c], bx = p.x, by = p.y + 2;
      b += R(bx, by, 104, 48, "#bfe3c0", "#2f7d4a", 2, 5) + R(bx + 5, by + 5, 94, 38, "none", "#2f7d4a", 1, 3);
      b += `<ellipse cx="${bx + 52}" cy="${by + 24}" rx="18" ry="15" fill="#e8f5e9" stroke="#2f7d4a" stroke-width="1.2"/>`;
      b += `<text x="${bx + 52}" y="${by + 25}" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="800" fill="#14532d">$${val}</text>`;
      b += `<text x="${bx + 14}" y="${by + 14}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#14532d">${val}</text><text x="${bx + 90}" y="${by + 36}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#14532d">${val}</text>`;
    } else {
      const c = COIN[p.c] || { r: 16, label: "?", fill: "#e5e7eb", ring: "#6b7280" };
      const cx = p.x + p.w / 2, cy = p.y + 27;
      b += C(cx, cy, c.r, c.fill, c.ring, 2) + C(cx, cy, c.r - 4, "none", c.ring, 0.8, ' stroke-dasharray="2 2"');
      b += `<text x="${r2(cx)}" y="${r2(cy + 0.5)}" text-anchor="middle" dominant-baseline="central" font-size="${c.r > 16 ? 13 : 11}" font-weight="800" fill="#1f2937">${esc(c.label)}</text>`;
    }
  }
  const counts = {};
  for (const c of list) counts[c] = (counts[c] || 0) + 1;
  const desc = Object.entries(counts).map(([c, k]) => (COIN[c] ? plural(k, COIN[c].word, COIN[c].pl) : BILL[c] ? plural(k, `$${BILL[c]} bill`) : plural(k, "coin"))).join(", ");
  if (!list.length) return svg(120, 60, R(4, 4, 112, 52, "var(--panel-2)", "var(--line)", 1.5, 10) + T(60, 30, "no coins", { fill: "var(--muted)", size: 12 }), "No coins", 120);
  return svg(W + 2, y + rowH + 6, b, "Money: " + desc, Math.min(W + 2, 460));
};

/* --------------------------------------------------------------- base10 */
R_.base10 = (v) => {
  const k = { th: num(v.thousands), h: num(v.hundreds), t: num(v.tens), o: num(v.ones) };
  for (const x in k) k[x] = clampN(Math.round(k[x]), 0, 99);
  const u = 7, G = 18;
  let x = 4, b = "", Hmax = 10 * u + 26;
  const cap = (n, max) => Math.min(n, max);
  const more = (n, max, xx, yy) => (n > max ? T(xx, yy, `×${n}`, { size: 13, bold: true }) : "");
  // thousands: isometric cubes
  for (let i = 0; i < cap(k.th, 5); i++) {
    const a = 10 * u * 0.8, o = a * 0.4, x0 = x + i * (a * 0.35), y0 = 4 + o;
    b += R(x0, y0, a, a, "#c4b5fd", "#5b21b6", 1.5) + P([[x0, y0], [x0 + o, y0 - o], [x0 + a + o, y0 - o], [x0 + a, y0]], "#ddd6fe", "#5b21b6", 1.5) + P([[x0 + a, y0], [x0 + a + o, y0 - o], [x0 + a + o, y0 + a - o], [x0 + a, y0 + a]], "#a78bfa", "#5b21b6", 1.5);
    for (let j = 1; j < 10; j++) b += L(x0 + (j * a) / 10, y0, x0 + (j * a) / 10, y0 + a, "#5b21b6", 0.4) + L(x0, y0 + (j * a) / 10, x0 + a, y0 + (j * a) / 10, "#5b21b6", 0.4);
  }
  if (k.th) { const a = 10 * u * 0.8; x += a + a * 0.4 + (cap(k.th, 5) - 1) * a * 0.35 + 6; b += more(k.th, 5, x, 10 * u + 18); x += G; }
  for (let i = 0; i < cap(k.h, 9); i++) {
    const x0 = x + i * (10 * u + 6);
    b += R(x0, 4, 10 * u, 10 * u, "#93c5fd", "#1d4ed8", 1.5);
    for (let j = 1; j < 10; j++) b += L(x0 + j * u, 4, x0 + j * u, 4 + 10 * u, "#1d4ed8", 0.5) + L(x0, 4 + j * u, x0 + 10 * u, 4 + j * u, "#1d4ed8", 0.5);
  }
  if (k.h) { x += cap(k.h, 9) * (10 * u + 6); b += more(k.h, 9, x + 4, 10 * u + 18); x += G - 6; }
  for (let i = 0; i < cap(k.t, 20); i++) {
    const x0 = x + i * (u + 5);
    b += R(x0, 4, u, 10 * u, "#86efac", "#15803d", 1.5);
    for (let j = 1; j < 10; j++) b += L(x0, 4 + j * u, x0 + u, 4 + j * u, "#15803d", 0.6);
  }
  if (k.t) { x += cap(k.t, 20) * (u + 5); b += more(k.t, 20, x + 4, 10 * u + 18); x += G - 5; }
  const oc = cap(k.o, 30);
  for (let i = 0; i < oc; i++) {
    const col_ = Math.floor(i / 10), row = i % 10;
    b += R(x + col_ * (u + 5), 4 + (9 - row) * u, u, u, "#fde68a", "#b45309", 1.2);
  }
  if (k.o) { x += Math.ceil(oc / 10) * (u + 5); b += more(k.o, 30, x + 6, 10 * u + 18); }
  const W = Math.max(60, x + 8);
  const parts = [];
  if (k.th) parts.push(plural(k.th, "thousand"));
  parts.push(plural(k.h, "hundred"), plural(k.t, "ten"), plural(k.o, "one"));
  return svg(W, Hmax, b, "Base-ten blocks: " + parts.join(", "), Math.min(W, 560));
};

/* ----------------------------------------------------------- numberline */
function fracStack(x, y, n, d, size = 12, fill = "var(--text)") {
  return T(x, y - size * 0.62, String(n), { size, fill }) + L(x - size * 0.55, y, x + size * 0.55, y, fill, 1.2) + T(x, y + size * 0.62, String(d), { size, fill });
}
R_.numberline = (v) => {
  let min = num(v.min, 0), max = num(v.max, 10);
  if (max < min) [min, max] = [max, min];
  if (max === min) max = min + 1;
  let step = num(v.step, 1);
  if (!(step > 0)) step = 1;
  let nT = Math.round((max - min) / step);
  while (nT > 120) { step *= 2; nT = Math.round((max - min) / step); }
  const le = num(v.labelEvery, 1) > 0 ? num(v.labelEvery, 1) : 1;
  // labelEvery: value units when it is a whole multiple of a whole-number step and gives 3+ labels; else every k-th tick
  const ratio = le / step;
  const byValue = step >= 1 && Math.abs(ratio - Math.round(ratio)) < 1e-9 && ratio >= 1 && Math.floor((max - min) / le + 1e-9) + 1 >= 3;
  const every = byValue ? Math.round(ratio) : Math.max(1, Math.round(le));
  const fd = Math.round(num(v.fractions));
  const decStep = Math.abs(step * 100 - Math.round(step * 100)) < 1e-9;
  const W = 520, pad = 30, Y = 64;
  const X = (x) => pad + ((x - min) / (max - min)) * (W - 2 * pad);
  let b = L(pad - 18, Y, W - pad + 18, Y, "var(--text)", 2);
  b += P([[pad - 22, Y], [pad - 12, Y - 6], [pad - 12, Y + 6]], "var(--text)") + P([[W - pad + 22, Y], [W - pad + 12, Y - 6], [W - pad + 12, Y + 6]], "var(--text)");
  let needFracRoom = false;
  for (let i = 0; i <= nT; i++) {
    const x = min + i * step, lab = i % every === 0 || (byValue && Math.abs(((x - min) / le) - Math.round((x - min) / le)) < 1e-9);
    b += L(X(x), Y - (lab ? 9 : 6), X(x), Y + (lab ? 9 : 6), "var(--text)", lab ? 2 : 1.4);
    if (lab) {
      if (fd > 1 && Math.abs(x - Math.round(x)) > 1e-9) { b += fracStack(X(x), Y + 30, Math.round(x * fd), fd, 12); needFracRoom = true; }
      else b += T(X(x), Y + 24, fd > 1 || decStep ? fmtN(x) : fracLabel(x), { size: 13 });
    }
  }
  const ray = v.ray && isNum(num(v.ray.from, NaN)) ? v.ray : null;
  if (ray) {
    const f = clampN(num(ray.from), min, max), dir = num(ray.dir, 1) < 0 ? -1 : 1;
    const end = dir > 0 ? W - pad + 18 : pad - 18;
    b += L(X(f), Y, end - dir * 6, Y, "var(--accent)", 6) + P([[end + dir * 6, Y], [end - dir * 6, Y - 9], [end - dir * 6, Y + 9]], "var(--accent)");
  }
  let jy = Y - 14;
  const done = [];
  for (const j of arr(v.jumps)) {
    const a = num(j && j.from, NaN), c = num(j && j.to, NaN);
    if (!isNum(a) || !isNum(c) || a === c) continue;
    const lo = Math.min(a, c), hi = Math.max(a, c), stack = done.filter(([l, h2]) => l < hi && h2 > lo).length;
    done.push([lo, hi]);
    const x1 = X(a), x2 = X(c), hgt = Math.min(44, 14 + Math.abs(x2 - x1) * 0.25) + Math.min(stack, 3) * 16, mx = (x1 + x2) / 2;
    b += PATH(`M${r2(x1)} ${r2(jy)}Q${r2(mx)} ${r2(jy - hgt * 2)} ${r2(x2)} ${r2(jy)}`, "none", "#f97316", 2.5);
    const ang = Math.atan2(2 * hgt, x2 - mx), hl = 10;          // tangent at the end of the curve (pointing down into the line)
    const ux = Math.cos(ang), uy = Math.sin(ang);
    b += P([[x2, jy], [x2 - hl * ux + hl * 0.5 * uy, jy - hl * uy - hl * 0.5 * ux], [x2 - hl * ux - hl * 0.5 * uy, jy - hl * uy + hl * 0.5 * ux]], "#f97316");
    b += T(mx, jy - hgt - 10, str(j.label), { size: 13, bold: true, fill: "#ea580c", halo: true });
  }
  for (const p of arr(v.points)) {
    const x = num(p && p.x, NaN);
    if (!isNum(x)) continue;
    const px = X(clampN(x, min - (max - min) * 0.03, max + (max - min) * 0.03));
    b += p.open ? C(px, Y, 7, "var(--panel)", "var(--accent)", 3) : C(px, Y, 7, "var(--accent)", "var(--panel)", 2);
    if (p.label != null && p.label !== "") b += T(px, Y - 20, str(p.label), { size: 14, bold: true, fill: "var(--accent)", halo: true });
  }
  const H = needFracRoom ? 112 : 96;
  const anyJump = arr(v.jumps).length;
  const top = anyJump ? 46 + Math.min(Math.max(0, anyJump - 1), 3) * 16 : 8;
  const pts = arr(v.points).filter((p) => p && isNum(num(p.x, NaN)));
  const desc = `Number line from ${fmtN(min)} to ${fmtN(max)}` + (pts.length ? `, ${pts.length === 1 ? "a point" : pts.length + " points"}${pts.some((p) => p.label) ? " labelled " + pts.map((p) => str(p.label)).filter(Boolean).join(", ") : ""}` : "") + (ray ? `, a ray from ${fmtN(num(ray.from))} going ${num(ray.dir, 1) < 0 ? "left" : "right"}` : "") + (anyJump ? `, ${plural(anyJump, "jump")}` : "");
  return svg(W, H + top - 8, `<g transform="translate(0 ${top - 8})">${b}</g>`, desc, 560);
};

/* ------------------------------------------------- fraction bars/circles */
function oneBar(x, y, w, hgt, n, d, fill) {
  let b = R(x, y, w, hgt, "var(--panel)", "none");
  for (let i = 0; i < d; i++) if (i < n) b += R(x + (i * w) / d, y, w / d, hgt, fill, "none");
  for (let i = 1; i < d; i++) b += L(x + (i * w) / d, y, x + (i * w) / d, y + hgt, "var(--text)", 1.5);
  return b + R(x, y, w, hgt, "none", "var(--text)", 2, 2);
}
R_.fracbar = (v) => {
  let bars = arr(v.bars).filter((x) => x && num(x.d) > 0).map((x) => ({ n: Math.max(0, Math.round(num(x.n))), d: clampN(Math.round(num(x.d)), 1, 60) }));
  if (!bars.length) bars = [{ n: Math.max(0, Math.round(num(v.n))), d: clampN(Math.round(num(v.d, 1)), 1, 60) }];
  const W = 380, BH = 40, G = 12;
  let y = 4, b = "";
  const fills = ["#60a5fa", "#fb923c", "#4ade80", "#f472b6"];
  bars.forEach((bar, i) => {
    const wholes = Math.max(1, Math.ceil(bar.n / bar.d));
    for (let k = 0; k < Math.min(wholes, 6); k++) {
      b += oneBar(4, y, W - 8, BH, clampN(bar.n - k * bar.d, 0, bar.d), bar.d, fills[i % fills.length]);
      y += BH + 6;
    }
    y += G - 6;
  });
  const desc = bars.map((x) => `${x.n} of ${x.d} equal parts shaded`).join("; ");
  return svg(W, y - G + 6, b, `Fraction bar${bars.length > 1 ? "s" : ""}: ${desc}`, 400);
};
R_.fraccircle = (v) => {
  const d = clampN(Math.round(num(v.d, 1)), 1, 60), n = Math.max(0, Math.round(num(v.n)));
  const wholes = Math.min(6, Math.max(1, Math.ceil(n / d))), Rr = 60, G = 16;
  let b = "";
  for (let k = 0; k < wholes; k++) {
    const cx = 4 + Rr + k * (2 * Rr + G), cy = 4 + Rr, shaded = clampN(n - k * d, 0, d);
    b += C(cx, cy, Rr, "var(--panel)");
    for (let i = 0; i < shaded; i++) b += PATH(sectorD(cx, cy, Rr, 90 - (i * 360) / d, 90 - ((i + 1) * 360) / d), "#60a5fa", "none", 0);
    if (d > 1) for (let i = 0; i < d; i++) { const a = ((90 - (i * 360) / d) * Math.PI) / 180; b += L(cx, cy, cx + Rr * Math.cos(a), cy - Rr * Math.sin(a), "var(--text)", 1.5); }
    b += C(cx, cy, Rr, "none", "var(--text)", 2.5);
  }
  const W = wholes * (2 * Rr) + (wholes - 1) * G + 8;
  return svg(W, 2 * Rr + 8, b, `Fraction circle${wholes > 1 ? "s" : ""}: ${n} of ${d} equal parts shaded`, Math.min(W, 420));
};

/* ------------------------------------------------------- array & grid */
R_.array = (v) => {
  const rows = clampN(Math.round(num(v.rows)), 0, 30), cols = clampN(Math.round(num(v.cols)), 0, 30);
  const sq = str(v.shape) === "square", S = Math.max(16, Math.min(36, Math.floor(380 / Math.max(rows, cols, 1))));
  let b = "";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = 4 + c * S + S / 2, cy = 4 + r * S + S / 2;
    b += sq ? R(cx - S / 2, cy - S / 2, S, S, "#93c5fd", "#1d4ed8", 1.5) : C(cx, cy, S * 0.34, "#f97316", "#9a3412", 1.4);
  }
  const W = Math.max(1, cols) * S + 8, H = Math.max(1, rows) * S + 8;
  return svg(W, H, b, `Array of ${plural(rows, "row")} with ${cols} in each row`, Math.min(W, 420));
};
R_.grid = (v) => {
  const rows = clampN(Math.round(num(v.rows)), 1, 40), cols = clampN(Math.round(num(v.cols)), 1, 40);
  const S = Math.max(9, Math.min(36, Math.floor(380 / Math.max(rows, cols))));
  const sh = new Set(arr(v.shaded).filter(Array.isArray).map(([r, c]) => `${Math.round(num(r))},${Math.round(num(c))}`));
  let b = R(4, 4, cols * S, rows * S, "var(--panel)");
  let count = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (sh.has(`${r},${c}`)) { b += R(4 + c * S, 4 + r * S, S, S, "#60a5fa"); count++; }
  for (let r = 0; r <= rows; r++) b += L(4, 4 + r * S, 4 + cols * S, 4 + r * S, "var(--text)", r === 0 || r === rows ? 2 : 1);
  for (let c = 0; c <= cols; c++) b += L(4 + c * S, 4, 4 + c * S, 4 + rows * S, "var(--text)", c === 0 || c === cols ? 2 : 1);
  return svg(cols * S + 8, rows * S + 8, b, `Grid of ${rows} by ${cols} squares, ${count} shaded`, Math.min(cols * S + 8, 400));
};

/* ------------------------------------------------------------ areamodel */
function placeSplit(n) {
  n = Math.abs(Math.round(n));
  const s = String(n), out = [];
  for (let i = 0; i < s.length; i++) { const d = Number(s[i]); if (d) out.push(d * 10 ** (s.length - 1 - i)); }
  return out.length ? out : [0];
}
R_.areamodel = (v) => {
  const a = Math.round(num(v.a)), bb = Math.round(num(v.b));
  const A = placeSplit(a), B = placeSplit(bb);
  const scale = (parts, total) => { const ws = parts.map((p) => Math.max(0.2, Math.sqrt(Math.max(p, 0.01)))); const s = ws.reduce((x, y) => x + y, 0); return ws.map((w) => (w / s) * total); };
  const WW = Math.min(420, 120 + A.length * 110), HH = Math.min(260, 60 + B.length * 70);
  const ws = scale(A, WW), hs = scale(B, HH), ox = 50, oy = 30;
  let b = "", x = ox;
  const fills = ["#bfdbfe", "#fed7aa", "#bbf7d0", "#fbcfe8", "#ddd6fe", "#fef08a"];
  A.forEach((p, i) => {
    let y = oy;
    b += T(x + ws[i] / 2, oy - 14, fmtN(p), { size: 15, bold: true, fill: "#2563eb" });
    B.forEach((q, j) => {
      b += R(x, y, ws[i], hs[j], fills[(i + j * 2) % fills.length], "var(--text)", 2);
      b += T(x + ws[i] / 2, y + hs[j] / 2, `${fmtN(p)} × ${fmtN(q)}`, { size: Math.min(15, Math.max(10, ws[i] / 6)), fill: "#1f2937" });
      if (i === 0) b += T(ox - 10, y + hs[j] / 2, fmtN(q), { size: 15, bold: true, fill: "#ea580c", anchor: "end" });
      y += hs[j];
    });
    x += ws[i];
  });
  return svg(ox + WW + 10, oy + HH + 10, b, `Area model for ${a} × ${bb}: ${A.join(" + ")} by ${B.join(" + ")}`, Math.min(ox + WW + 10, 480));
};

/* ---------------------------------------------------------- shape(s) */
R_.shape = (v) => svg(130, 130, icon(str(v.name) || "circle", 65, 65, 116, v.color), `${v.color ? v.color + " " : ""}${str(v.name) || "shape"}`, 150);
R_.shapes = (v) => {
  const items = arr(v.items).map((it) => (typeof it === "string" ? { name: it } : it || {}));
  if (!items.length) return svg(80, 60, R(4, 4, 72, 52, "var(--panel-2)", "var(--line)", 1.5, 10), "No shapes", 80);
  const S = 70, perRow = 8, rows = Math.ceil(items.length / perRow), cols = Math.min(items.length, perRow);
  let b = "";
  items.forEach((it, i) => { b += icon(str(it.name) || "circle", 4 + (i % perRow) * S + S / 2, 4 + Math.floor(i / perRow) * S + S / 2, S * 0.78, it.color); });
  return svg(cols * S + 8, rows * S + 8, b, "Shapes: " + items.map((it) => `${it.color ? it.color + " " : ""}${str(it.name)}`).join(", "), Math.min(cols * S + 8, 580));
};

/* -------------------------------------------------------------- pattern */
R_.pattern = (v) => {
  const items = arr(v.items).map(str);
  if (!items.length) return svg(80, 60, "", "Empty pattern", 80);
  const S = 58, perRow = 9, rows = Math.ceil(items.length / perRow), cols = Math.min(items.length, perRow);
  let b = "";
  const words = [];
  items.forEach((it, i) => {
    const cx = 4 + (i % perRow) * S + S / 2, cy = 4 + Math.floor(i / perRow) * S + S / 2;
    if (it === "?" || it === "") { b += R(cx - S * 0.4, cy - S * 0.4, S * 0.8, S * 0.8, "var(--panel-2)", "var(--accent)", 2.5, 8, ' stroke-dasharray="6 4"') + T(cx, cy + 1, "?", { size: 24, bold: true, fill: "var(--accent)" }); words.push("missing"); return; }
    const m = /^([a-z]+)-([a-z]+)$/i.exec(it);
    if (m && (COLORS[m[1].toLowerCase()] || SHAPE_DEFAULT[m[2].toLowerCase()])) { b += icon(m[2], cx, cy, S * 0.72, m[1]); words.push(`${m[1]} ${m[2]}`); }
    else if (SHAPE_DEFAULT[it.toLowerCase()]) { b += icon(it, cx, cy, S * 0.72); words.push(it); }
    else { b += R(cx - S * 0.42, cy - S * 0.32, S * 0.84, S * 0.64, "var(--panel-2)", "var(--line)", 1.5, 8) + T(cx, cy, it, { size: it.length > 3 ? 13 : 20, bold: true }); words.push(it); }
  });
  return svg(cols * S + 8, rows * S + 8, b, "Pattern: " + words.join(", "), Math.min(cols * S + 8, 560));
};

/* -------------------------------------------------------------- polygon */
// fit maths coords (y up) into a box; returns mapper
function fitter(pts, W, H, pad) {
  let xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1e-6), (H - 2 * pad) / Math.max(y1 - y0, 1e-6));
  const w = (x1 - x0) * s, h = (y1 - y0) * s;
  return { f: ([x, y]) => [pad + (x - x0) * s + (W - 2 * pad - w) / 2, pad + (y1 - y) * s + (H - 2 * pad - h) / 2], s };
}
function tickMarks(a, b, n, color = "var(--text)") {
  if (!(n > 0)) return "";
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy, ny = ux;
  let s = "";
  for (let k = 0; k < Math.min(n, 4); k++) { const o = (k - (n - 1) / 2) * 5; s += L(mx + ux * o - nx * 7, my + uy * o - ny * 7, mx + ux * o + nx * 7, my + uy * o + ny * 7, color, 2); }
  return s;
}
function rightMark(p, a, b, size = 12, color = "var(--text)") {
  const u = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const ua = u(a), ub = u(b);
  const s = Math.min(size, Math.hypot(a[0] - p[0], a[1] - p[1]) / 3, Math.hypot(b[0] - p[0], b[1] - p[1]) / 3);
  return PATH(`M${r2(p[0] + ua[0] * s)} ${r2(p[1] + ua[1] * s)}L${r2(p[0] + (ua[0] + ub[0]) * s)} ${r2(p[1] + (ua[1] + ub[1]) * s)}L${r2(p[0] + ub[0] * s)} ${r2(p[1] + ub[1] * s)}`, "none", color, 1.6);
}
function polyFigure(ptsIn, o = {}) {
  const pts = ptsIn.filter((p) => Array.isArray(p) && isNum(num(p[0], NaN)) && isNum(num(p[1], NaN))).map((p) => [num(p[0]), num(p[1])]);
  const W = o.W || 360, H = o.H || 260;
  if (pts.length < 2) return { body: "", W, H };
  const { f } = fitter(pts, W, H, o.pad || 46);
  const sp = pts.map(f), n = sp.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [x1, y1] = sp[i], [x2, y2] = sp[(i + 1) % n]; area += x1 * y2 - x2 * y1; }
  const orient = area >= 0 ? 1 : -1;                       // screen coords: >0 = clockwise
  const cx = sp.reduce((s, p) => s + p[0], 0) / n, cy = sp.reduce((s, p) => s + p[1], 0) / n;
  let b = P(sp, o.fill || "rgba(96,165,250,.22)", o.stroke || "var(--accent)", 2.5);
  const sides = arr(o.sides), angles = arr(o.angles), verts = arr(o.vertices), ticks = arr(o.ticks), rights = new Set(arr(o.rightAngles).map((x) => Math.round(num(x, -1))));
  for (let i = 0; i < n; i++) {
    const a = sp[i], c = sp[(i + 1) % n];
    if (ticks[i]) b += tickMarks(a, c, Math.round(num(ticks[i])));
    if (sides[i] != null && sides[i] !== "") {
      const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      let nx = (c[1] - a[1]) / len, ny = -(c[0] - a[0]) / len;
      nx *= orient; ny *= orient;                            // outward normal
      if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - cx) ** 2 + (my - cy) ** 2) { nx = -nx; ny = -ny; }
      const t = plain(sides[i]);
      const off = 12 + Math.abs(nx) * t.length * 3.6;
      b += T(mx + nx * off, my + ny * off, sides[i], { size: 14, bold: true, halo: true });
    }
  }
  for (let i = 0; i < n; i++) {
    const p = sp[i], prev = sp[(i - 1 + n) % n], next = sp[(i + 1) % n];
    const u1 = [prev[0] - p[0], prev[1] - p[1]], u2 = [next[0] - p[0], next[1] - p[1]];
    const l1 = Math.hypot(...u1) || 1, l2 = Math.hypot(...u2) || 1;
    let bx = u1[0] / l1 + u2[0] / l2, by = u1[1] / l1 + u2[1] / l2;
    let bl = Math.hypot(bx, by);
    if (bl < 1e-6) { bx = -u1[1] / l1; by = u1[0] / l1; bl = 1; }
    bx /= bl; by /= bl;
    // make the bisector point inside (towards the centroid side) for convex-ish figures
    if ((p[0] + bx - cx) ** 2 + (p[1] + by - cy) ** 2 > (p[0] - cx) ** 2 + (p[1] - cy) ** 2) { bx = -bx; by = -by; }
    if (rights.has(i)) b += rightMark(p, prev, next);
    const ang = angles[i];
    if (ang != null && ang !== "") {
      const a1 = Math.atan2(-(prev[1] - p[1]), prev[0] - p[0]) * 180 / Math.PI, a2 = Math.atan2(-(next[1] - p[1]), next[0] - p[0]) * 180 / Math.PI;
      let d = a2 - a1; while (d <= -180) d += 360; while (d > 180) d -= 360;
      const rr = Math.min(22, l1 / 3, l2 / 3);
      if (!rights.has(i)) b += PATH(arcD(p[0], p[1], rr, a1, a1 + d), "none", "var(--text)", 1.4);
      const t = plain(ang);
      const half = Math.abs(d) / 2 * Math.PI / 180;
      const dist = Math.max(30, Math.min(64, (t.length * 4 + 12) / Math.max(Math.sin(half), 0.3)));
      b += T(p[0] + bx * dist, p[1] + by * dist, ang, { size: 13, fill: "#c2410c", bold: true, halo: true });
    }
    if (verts[i] != null && verts[i] !== "") b += T(p[0] - bx * 16, p[1] - by * 16, verts[i], { size: 15, bold: true, italic: true });
  }
  return { body: b, W, H };
}
R_.polygon = (v) => {
  const pts = arr(v.points);
  const fig = polyFigure(pts, v);
  const n = pts.length;
  const names = { 3: "Triangle", 4: "Quadrilateral", 5: "Pentagon", 6: "Hexagon", 7: "Heptagon", 8: "Octagon" };
  const parts = [];
  if (arr(v.vertices).length) parts.push(arr(v.vertices).join(""));
  if (arr(v.sides).some((s) => s !== "" && s != null)) parts.push("sides " + arr(v.sides).filter((s) => s !== "" && s != null).map(plain).join(", "));
  if (arr(v.angles).some((s) => s !== "" && s != null)) parts.push("angles " + arr(v.angles).filter((s) => s !== "" && s != null).map(plain).join(", "));
  if (arr(v.rightAngles).length) parts.push(plural(arr(v.rightAngles).length, "right angle"));
  return svg(fig.W, fig.H, fig.body, `${names[n] || "Polygon with " + n + " sides"}${parts.length ? ": " + parts.join("; ") : ""}`, 380);
};

/* ----------------------------------------------------------------- rect */
R_.rect = (v) => {
  const w = Math.max(0.1, num(v.w, 1)), h = Math.max(0.1, num(v.h, 1));
  const s = Math.min(300 / w, 190 / h), W = w * s, H = h * s, ox = 30, oy = 16;
  let b = R(ox, oy, W, H, "rgba(96,165,250,.22)", "var(--accent)", 2.5);
  if (v.grid && w <= 40 && h <= 40 && Number.isInteger(w) && Number.isInteger(h)) {
    for (let i = 1; i < w; i++) b += L(ox + i * s, oy, ox + i * s, oy + H, "var(--accent)", 0.8, ' opacity=".6"');
    for (let j = 1; j < h; j++) b += L(ox, oy + j * s, ox + W, oy + j * s, "var(--accent)", 0.8, ' opacity=".6"');
  }
  const u = v.unit ? " " + v.unit : "";
  if (v.labels !== false) {
    b += T(ox + W / 2, oy + H + 16, fmtN(w) + u, { size: 14, bold: true });
    b += T(ox + W + 10, oy + H / 2, fmtN(h) + u, { size: 14, bold: true, anchor: "start" });
  }
  return svg(ox + W + 70, oy + H + 32, b, `Rectangle ${fmtN(w)}${u} by ${fmtN(h)}${u}`, Math.min(ox + W + 70, 420));
};

/* --------------------------------------------------------------- circle */
R_.circle = (v) => {
  const cx = 130, cy = 120, Rr = 96;
  const lab = v.label != null ? str(v.label) : "";
  let b = C(cx, cy, Rr, "rgba(96,165,250,.16)", "var(--accent)", 2.5);
  const sec = num(v.sector, 0);
  if (sec > 0) {
    b += PATH(sectorD(cx, cy, Rr, 0, Math.min(sec, 360)), "rgba(249,115,22,.45)", "#c2410c", 2);
    if (sec < 360) {
      b += PATH(arcD(cx, cy, 18, 0, sec), "none", "var(--text)", 1.5);
      const mid = (sec / 2) * Math.PI / 180;
      b += T(cx + 34 * Math.cos(mid), cy - 34 * Math.sin(mid), `${fmtN(sec)}°`, { size: 13, bold: true, halo: true });
    }
  }
  if (v.chord) { const a1 = 200 * Math.PI / 180, a2 = 320 * Math.PI / 180; b += L(cx + Rr * Math.cos(a1), cy - Rr * Math.sin(a1), cx + Rr * Math.cos(a2), cy - Rr * Math.sin(a2), "#16a34a", 2.5); }
  const show = str(v.show) || "radius";
  if (show === "diameter") {
    b += L(cx - Rr, cy, cx + Rr, cy, "var(--text)", 2.5) + C(cx - Rr, cy, 3, "var(--text)") + C(cx + Rr, cy, 3, "var(--text)");
    if (lab) b += T(cx, cy - 14, lab, { size: 15, bold: true, halo: true });
  } else if (show !== "none") {
    const a = sec > 0 && sec < 360 ? 0 : -30 * Math.PI / 180;
    const ex = cx + Rr * Math.cos(a), ey = cy - Rr * Math.sin(a);
    b += L(cx, cy, ex, ey, "var(--text)", 2.5);
    if (lab) b += T((cx + ex) / 2 + 6 * Math.sin(a) * 0, (cy + ey) / 2 + (sec > 0 && sec < 360 ? 14 : 16), lab, { size: 15, bold: true, halo: true });
  }
  b += C(cx, cy, 3.5, "var(--text)");
  const desc = `Circle${show === "diameter" ? " with diameter" : show === "none" ? "" : " with radius"}${lab ? " " + plain(lab) : ""}${sec > 0 ? `, a ${fmtN(sec)}° sector shaded` : ""}${v.chord ? ", with a chord" : ""}`;
  return svg(260, 240, b, desc, 300);
};

/* ---------------------------------------------------------------- solid */
R_.solid = (v) => {
  const name = str(v.name) || "prism", dims = v.dims || {}, lb = v.labels || {};
  const lab = (k) => (lb[k] != null ? str(lb[k]) : !v.labels && dims[k] != null ? fmtN(num(dims[k])) : "");
  const stroke = "var(--accent)", face = "rgba(96,165,250,.20)", side = "rgba(96,165,250,.36)", top = "rgba(96,165,250,.12)", dash = ' stroke-dasharray="5 4"';
  let b = "", W = 320, H = 250, desc = name;
  const lt = (x, y, s, a = "middle") => T(x, y, s, { size: 14, bold: true, anchor: a, halo: true });
  if (name === "prism" || name === "cube") {
    let l = Math.max(0.1, num(dims.l, name === "cube" ? 1 : 4)), w = Math.max(0.1, num(dims.w, name === "cube" ? l : 2)), h = Math.max(0.1, num(dims.h, name === "cube" ? l : 3));
    if (name === "cube") w = h = l;
    const m = Math.max(l, w * 0.6, h);
    const s = 150 / m, L1 = Math.max(40, l * s), H1 = Math.max(30, h * s), D = Math.max(18, w * s * 0.5);
    const x0 = 40, y0 = 30 + D * 0.8;
    const ox = D * 0.9, oy = -D * 0.8;
    const A = [x0, y0 + H1], B = [x0 + L1, y0 + H1], Cc = [x0 + L1, y0], Dd = [x0, y0];
    const sh = ([x, y]) => [x + ox, y + oy];
    b += P([Dd, Cc, sh(Cc), sh(Dd)], top, stroke, 2) + P([B, sh(B), sh(Cc), Cc], side, stroke, 2) + P([A, B, Cc, Dd], face, stroke, 2.5);
    b += PATH(`M${r2(A[0])} ${r2(A[1])}L${r2(sh(A)[0])} ${r2(sh(A)[1])}L${r2(sh(B)[0])} ${r2(sh(B)[1])}M${r2(sh(A)[0])} ${r2(sh(A)[1])}L${r2(sh(Dd)[0])} ${r2(sh(Dd)[1])}`, "none", "var(--muted)", 1.4, dash);
    const ll = lab("l"), ww = lab("w"), hh = lab("h");
    if (ll) b += lt(x0 + L1 / 2, y0 + H1 + 16, ll);
    if (ww) b += lt(B[0] + ox / 2 + 8, B[1] + oy / 2 + 6, ww, "start");
    if (hh) b += lt(x0 - 8, y0 + H1 / 2, hh, "end");
    W = x0 + L1 + ox + 50; H = y0 + H1 + 30;
    desc = name === "cube" ? `Cube${ll ? " with edge " + plain(ll) : ""}` : `Rectangular prism${[ll, ww, hh].some(Boolean) ? ` with length ${plain(ll) || "?"}, width ${plain(ww) || "?"}, height ${plain(hh) || "?"}` : ""}`;
  } else if (name === "cylinder" || name === "cone") {
    const r = Math.max(0.1, num(dims.r, 2)), h = Math.max(0.1, num(dims.h, 4));
    const s = Math.min(150 / Math.max(h, 0.1), 80 / Math.max(r, 0.1)), rx = Math.max(30, r * s), ry = rx * 0.3, Hh = Math.max(50, h * s);
    const cx = 60 + rx, topY = 24 + ry, botY = topY + Hh;
    if (name === "cylinder") {
      b += PATH(`M${r2(cx - rx)} ${r2(topY)}V${r2(botY)}A${r2(rx)} ${r2(ry)} 0 0 0 ${r2(cx + rx)} ${r2(botY)}V${r2(topY)}`, face, stroke, 2.5);
      b += `<ellipse cx="${r2(cx)}" cy="${r2(topY)}" rx="${r2(rx)}" ry="${r2(ry)}" fill="${top}" stroke="${stroke}" stroke-width="2.5"/>`;
      b += PATH(`M${r2(cx - rx)} ${r2(botY)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(cx + rx)} ${r2(botY)}`, "none", "var(--muted)", 1.4, dash);
      b += L(cx, topY, cx + rx, topY, "var(--text)", 2) + C(cx, topY, 3, "var(--text)");
      if (lab("r")) b += lt(cx + rx / 2, topY - 12, lab("r"));
      if (lab("h")) b += lt(cx + rx + 10, (topY + botY) / 2, lab("h"), "start");
    } else {
      b += PATH(`M${r2(cx)} ${r2(topY - ry)}L${r2(cx - rx)} ${r2(botY)}A${r2(rx)} ${r2(ry)} 0 0 0 ${r2(cx + rx)} ${r2(botY)}Z`, face, stroke, 2.5);
      b += PATH(`M${r2(cx - rx)} ${r2(botY)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(cx + rx)} ${r2(botY)}`, "none", "var(--muted)", 1.4, dash);
      b += L(cx, topY - ry, cx, botY, "var(--muted)", 1.6, dash) + L(cx, botY, cx + rx, botY, "var(--text)", 2) + C(cx, botY, 3, "var(--text)") + rightMark([cx, botY], [cx, botY - 20], [cx + 20, botY], 8);
      if (lab("r")) b += lt(cx + rx / 2, botY + 16, lab("r"));
      if (lab("h")) b += lt(cx - 8, (topY + botY) / 2, lab("h"), "end");
    }
    W = cx + rx + 60; H = botY + ry + 26;
    desc = `${name === "cylinder" ? "Cylinder" : "Cone"}${lab("r") ? " with radius " + plain(lab("r")) : ""}${lab("h") ? " and height " + plain(lab("h")) : ""}`;
  } else if (name === "sphere") {
    const cx = 130, cy = 115, Rr = 90;
    b += C(cx, cy, Rr, face, stroke, 2.5) + `<ellipse cx="${cx}" cy="${cy}" rx="${Rr}" ry="${Rr * 0.28}" fill="none" stroke="var(--muted)" stroke-width="1.4"${dash}/>`;
    b += L(cx, cy, cx + Rr, cy, "var(--text)", 2) + C(cx, cy, 3.5, "var(--text)");
    if (lab("r")) b += lt(cx + Rr / 2, cy - 14, lab("r"));
    W = 260; H = 230;
    desc = `Sphere${lab("r") ? " with radius " + plain(lab("r")) : ""}`;
  } else if (name === "pyramid") {
    const l = Math.max(0.1, num(dims.l, 4)), w = Math.max(0.1, num(dims.w, l)), h = Math.max(0.1, num(dims.h, 4));
    const s = 150 / Math.max(l, h, w), L1 = Math.max(60, l * s), D = Math.max(24, w * s * 0.45), H1 = Math.max(60, h * s);
    const x0 = 40, by = 30 + H1 + D;
    const A = [x0, by], B = [x0 + L1, by], Cc = [x0 + L1 + D, by - D * 0.8], Dd = [x0 + D, by - D * 0.8];
    const apex = [x0 + (L1 + D) / 2, by - D * 0.4 - H1], foot = [apex[0], by - D * 0.4];
    b += PATH(`M${r2(A[0])} ${r2(A[1])}L${r2(Dd[0])} ${r2(Dd[1])}L${r2(Cc[0])} ${r2(Cc[1])}M${r2(Dd[0])} ${r2(Dd[1])}L${r2(apex[0])} ${r2(apex[1])}`, "none", "var(--muted)", 1.4, dash);
    b += P([A, B, apex], face, stroke, 2.5) + P([B, Cc, apex], side, stroke, 2.5);
    b += L(apex[0], apex[1], foot[0], foot[1], "var(--muted)", 1.6, dash) + rightMark(foot, [foot[0], foot[1] - 20], [foot[0] + 20, foot[1]], 7);
    if (lab("l")) b += lt(x0 + L1 / 2, by + 16, lab("l"));
    if (lab("w")) b += lt(B[0] + D / 2 + 8, by - D * 0.4 + 8, lab("w"), "start");
    if (lab("h")) b += lt(apex[0] + 8, (apex[1] + foot[1]) / 2, lab("h"), "start");
    W = x0 + L1 + D + 50; H = by + 30;
    desc = `Pyramid${lab("h") ? " with height " + plain(lab("h")) : ""}${lab("l") ? ", base " + plain(lab("l")) + (lab("w") ? " by " + plain(lab("w")) : "") : ""}`;
  } else {
    return svg(130, 130, icon(name, 65, 65, 116), name, 150);
  }
  return svg(W, H, b, desc, Math.min(W, 380));
};

/* ---------------------------------------------------------------- angle */
R_.angle = (v) => {
  const deg = clampN(num(v.deg, 45), 0, 360);
  const cx = 170, cy = 170, Rr = 140;
  let b = "";
  if (v.protractor) {
    b += PATH(`M${cx - Rr - 10} ${cy}A${Rr + 10} ${Rr + 10} 0 0 1 ${cx + Rr + 10} ${cy}Z`, "rgba(250,204,21,.18)", "#a16207", 1.5);
    for (let a = 0; a <= 180; a += 5) {
      const big = a % 10 === 0, rad = a * Math.PI / 180, r1 = Rr + 10 - (a % 30 === 0 ? 16 : big ? 10 : 6);
      b += L(cx + r1 * Math.cos(rad), cy - r1 * Math.sin(rad), cx + (Rr + 10) * Math.cos(rad), cy - (Rr + 10) * Math.sin(rad), "#a16207", big ? 1.4 : 0.8);
      if (a % 30 === 0) b += T(cx + (Rr - 16) * Math.cos(rad), cy - (Rr - 16) * Math.sin(rad) - (a % 180 === 0 ? 9 : 0), String(a), { size: 11, fill: "#a16207" });
    }
  }
  const rad = deg * Math.PI / 180, len = Rr - 14;
  b += arrow(cx, cy, cx + len, cy, "var(--text)", 3, 11);
  b += arrow(cx, cy, cx + len * Math.cos(rad), cy - len * Math.sin(rad), "var(--text)", 3, 11);
  if (Math.abs(deg - 90) < 1e-9) b += rightMark([cx, cy], [cx + 30, cy], [cx, cy - 30], 18, "var(--accent)");
  else b += PATH(arcD(cx, cy, 30, 0, deg), "none", "var(--accent)", 2.5);
  b += C(cx, cy, 4, "var(--text)");
  if (v.label != null && v.label !== "") {
    const mid = rad / 2, d = deg > 300 ? 50 : 52;
    b += T(cx + d * Math.cos(mid) + (deg < 25 ? 18 : 0), cy - d * Math.sin(mid) - (deg < 25 ? 6 : 0), v.label, { size: 15, bold: true, fill: "var(--accent)", halo: true });
  }
  const below = deg > 180;
  const top = 8, H = below ? 330 : 190, minX = deg > 90 || v.protractor ? 10 : cx - 40, Wd = 335 - minX;
  return svg(Wd, H - top + 4, `<g transform="translate(${-minX} ${-top + 4})">${b}</g>`, `An angle${v.label ? " labelled " + plain(v.label) : ""}${v.protractor ? " on a protractor" : ""}`, Wd);
};

/* ---------------------------------------------------------------- lines */
R_.lines = (v) => {
  const kind = str(v.kind) || "parallel-transversal", A = v.angles || {};
  const lab = (k) => (A[k] != null ? str(A[k]) : "");
  let b = "", W = 380, H = 260, desc = "";
  const put = (x, y, s, color = "#c2410c") => (s ? T(x, y, s, { size: 14, bold: true, fill: color, halo: true }) : "");
  const arcAt = (x, y, a0, a1, r = 22, color = "#c2410c") => PATH(arcD(x, y, r, a0, a1), "none", color, 2);
  if (kind === "parallel-transversal") {
    const y1 = 80, y2 = 180, t = 64 * Math.PI / 180;              // transversal angle with the horizontal
    const xAt = (y) => 190 + (130 - y) / Math.tan(t);
    b += arrow(20, y1, 360, y1, "var(--text)", 2.5, 10) + arrow(360, y1, 20, y1, "var(--text)", 2.5, 10);
    b += arrow(20, y2, 360, y2, "var(--text)", 2.5, 10) + arrow(360, y2, 20, y2, "var(--text)", 2.5, 10);
    b += P([[96, y1 - 6], [106, y1], [96, y1 + 6]], "var(--muted)") + P([[96, y2 - 6], [106, y2], [96, y2 + 6]], "var(--muted)");
    b += L(xAt(20), 20, xAt(240), 240, "var(--accent)", 2.5);
    const p1 = [xAt(y1), y1], p2 = [xAt(y2), y2], dg = 64;
    // positions: a at top crossing below-right (interior), b at bottom crossing above-left (interior)
    const pos = v.pos || {};
    const spot = (p, where, s) => {
      const q = { ne: [0, dg], nw: [dg, 180], sw: [180, 180 + dg], se: [180 + dg, 360] }[where] || [0, dg];
      const mid = (q[0] + q[1]) / 2 * Math.PI / 180, d = 40 + s.length * 2.2;
      return arcAt(p[0], p[1], q[0], q[1]) + put(p[0] + d * Math.cos(mid), p[1] - d * Math.sin(mid), s);
    };
    if (lab("a")) b += spot(p1, pos.a || "se", plain(lab("a")));
    if (lab("b")) b += spot(p2, pos.b || "nw", plain(lab("b")));
    if (lab("c")) b += spot(p2, pos.c || "se", plain(lab("c")));
    desc = `Two parallel lines cut by a transversal${lab("a") ? `, angles marked ${[lab("a"), lab("b"), lab("c")].filter(Boolean).map(plain).join(" and ")}` : ""}`;
  } else if (kind === "vertical") {
    const cx = 190, cy = 130, t1 = 25, t2 = 145;
    for (const t of [t1, t2]) { const r = t * Math.PI / 180; b += L(cx - 160 * Math.cos(r), cy + 160 * Math.sin(r) * 0.75, cx + 160 * Math.cos(r), cy - 160 * Math.sin(r) * 0.75, "var(--text)", 2.5); }
    const a1 = Math.atan2(Math.sin(t1 * Math.PI / 180) * 0.75, Math.cos(t1 * Math.PI / 180)) * 180 / Math.PI, a2 = Math.atan2(Math.sin(t2 * Math.PI / 180) * 0.75, Math.cos(t2 * Math.PI / 180)) * 180 / Math.PI;
    // angle a: between the two right rays (around 0°) ; angle b: opposite (around 180°)
    const aMid = ((a1 + (a2 - 180)) / 2) * Math.PI / 180;
    b += arcAt(cx, cy, a2 - 180, a1, 26) + put(cx + 56 * Math.cos(aMid), cy - 56 * Math.sin(aMid), plain(lab("a")));
    b += arcAt(cx, cy, a2, a1 + 180, 26, "#2563eb") + put(cx - 56 * Math.cos(aMid), cy + 56 * Math.sin(aMid), plain(lab("b")), "#2563eb");
    b += C(cx, cy, 3.5, "var(--text)");
    desc = `Two intersecting lines forming vertical angles ${plain(lab("a"))} and ${plain(lab("b"))}`;
  } else if (kind === "linear-pair") {
    const cx = 190, cy = 170, t = 62 * Math.PI / 180;
    b += arrow(190, cy, 360, cy, "var(--text)", 2.5, 10) + arrow(190, cy, 20, cy, "var(--text)", 2.5, 10);
    b += arrow(cx, cy, cx + 150 * Math.cos(t), cy - 150 * Math.sin(t), "var(--text)", 2.5, 10);
    b += arcAt(cx, cy, 0, 62, 30) + put(cx + 62 * Math.cos(t / 2), cy - 62 * Math.sin(t / 2), plain(lab("a")));
    const mb = (62 + 180) / 2 * Math.PI / 180;
    b += arcAt(cx, cy, 62, 180, 24, "#2563eb") + put(cx + 56 * Math.cos(mb), cy - 56 * Math.sin(mb), plain(lab("b")), "#2563eb");
    b += C(cx, cy, 3.5, "var(--text)");
    H = 200;
    desc = `A linear pair of angles on a straight line: ${plain(lab("a"))} and ${plain(lab("b"))}`;
  } else {                                                        // triangle-ext
    const A_ = [40, 200], B_ = [150, 50], C_ = [250, 200], E = [360, 200];
    b += P([A_, B_, C_], "rgba(96,165,250,.18)", "var(--accent)", 2.5) + L(C_[0], C_[1], E[0], E[1], "var(--text)", 2.5);
    const ang = (p, q) => Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180 / Math.PI;
    const aA0 = 0, aA1 = ang(A_, B_), aB0 = ang(B_, C_), aB1 = ang(B_, A_);
    b += arcAt(A_[0], A_[1], aA0, aA1, 24) + put(A_[0] + 50 * Math.cos(aA1 / 2 * Math.PI / 180), A_[1] - 50 * Math.sin(aA1 / 2 * Math.PI / 180), plain(lab("a")));
    const mB = (aB0 + aB1) / 2 * Math.PI / 180;
    b += arcAt(B_[0], B_[1], aB0, aB1, 20) + put(B_[0] + 44 * Math.cos(mB), B_[1] - 44 * Math.sin(mB), plain(lab("b")));
    const ext = lab("ext") || lab("c");
    const aC = ang(C_, B_);
    b += arcAt(C_[0], C_[1], 0, aC, 26, "#2563eb") + put(C_[0] + 54 * Math.cos(aC / 2 * Math.PI / 180), C_[1] - 54 * Math.sin(aC / 2 * Math.PI / 180), plain(ext), "#2563eb");
    H = 226;
    desc = `Triangle with an exterior angle ${plain(ext)}; remote interior angles ${plain(lab("a"))} and ${plain(lab("b"))}`;
  }
  return svg(W, H, b, desc, 400);
};

/* ------------------------------------------------------------- righttri */
R_.righttri = (v) => {
  const a = str(v.a ?? ""), bb = str(v.b ?? ""), c = str(v.c ?? "");
  const na = Number(a), nb = Number(bb), nc = Number(c);
  let la = 3, lb = 4;
  if (a && bb && na > 0 && nb > 0) { la = na; lb = nb; }
  else if (a && c && na > 0 && nc > na) { la = na; lb = Math.sqrt(nc * nc - na * na); }
  else if (bb && c && nb > 0 && nc > nb) { lb = nb; la = Math.sqrt(nc * nc - nb * nb); }
  let ratio = clampN(la / lb, 0.35, 2.2);
  const W = 360, H = 250, ox = 60, oy = 24;
  let w = 240, hh = w * ratio;
  if (hh > 180) { hh = 180; w = hh / ratio; }
  const Cc = [ox, oy + hh], B_ = [ox, oy], A_ = [ox + w, oy + hh];
  let body = P([Cc, B_, A_], "rgba(96,165,250,.2)", "var(--accent)", 2.5) + rightMark(Cc, B_, A_, 16);
  if (a) body += T(ox - 12, oy + hh / 2, a, { size: 15, bold: true, anchor: "end", halo: true });
  if (bb) body += T(ox + w / 2, oy + hh + 18, bb, { size: 15, bold: true, halo: true });
  if (c) { const len = Math.hypot(w, hh); body += T(ox + w / 2 + (hh / len) * 16, oy + hh / 2 - (w / len) * 16, c, { size: 15, bold: true, halo: true }); }
  body += T(Cc[0] - 10, Cc[1] + 12, "C", { size: 13, italic: true, fill: "var(--muted)" }) + T(B_[0] - 8, B_[1] - 8, "B", { size: 13, italic: true, fill: "var(--muted)" }) + T(A_[0] + 10, A_[1] + 10, "A", { size: 13, italic: true, fill: "var(--muted)" });
  const an = v.angle && v.angle.label != null ? v.angle : null;
  if (an) {
    if (str(an.at) === "B") {
      const a0 = -90, a1 = -90 + Math.atan2(w, hh) * 180 / Math.PI;
      body += PATH(arcD(B_[0], B_[1], 26, a0, a1), "none", "#c2410c", 2) + T(B_[0] + 14 * Math.sin((a1 + 90) / 2 * Math.PI / 180) + 4, B_[1] + 40, an.label, { size: 14, bold: true, fill: "#c2410c", halo: true });
    } else {
      const a1 = 180 - Math.atan2(hh, w) * 180 / Math.PI;
      const mid = (180 + a1) / 2 * Math.PI / 180;
      body += PATH(arcD(A_[0], A_[1], 30, a1, 180), "none", "#c2410c", 2) + T(A_[0] + 48 * Math.cos(mid), A_[1] - 48 * Math.sin(mid) + 2, an.label, { size: 14, bold: true, fill: "#c2410c", halo: true });
    }
  }
  const desc = `Right triangle, right angle at C; vertical leg ${plain(a) || "unlabelled"}, horizontal leg ${plain(bb) || "unlabelled"}, hypotenuse ${plain(c) || "unlabelled"}${an ? `; angle ${plain(an.label)} at ${str(an.at) === "B" ? "B" : "A"}` : ""}`;
  return svg(W, Math.max(oy + hh + 36, 120), body, desc, 380);
};

/* ---------------------------------------------------------------- plane */
const fnCache = new Map();
function getFn(s) {
  if (fnCache.has(s)) return fnCache.get(s);
  let f = null;
  try { const g = compile(String(s)); if (typeof g === "function") f = g; } catch { f = null; }
  if (fnCache.size > 400) fnCache.clear();
  fnCache.set(s, f);
  return f;
}
function evalFn(f, x) { try { const y = f({ x }); return typeof y === "number" ? y : (y && typeof y.re === "number" && Math.abs(y.im || 0) < 1e-9 ? y.re : NaN); } catch { return NaN; } }
function niceStep(range, target) { return nice(range / target); }
function planeSVG(v, extra = {}) {
  let xmin = num(v.xmin, -10), xmax = num(v.xmax, 10), ymin = num(v.ymin, -10), ymax = num(v.ymax, 10);
  if (xmax <= xmin) { xmin = -10; xmax = 10; }
  if (ymax <= ymin) { ymin = -10; ymax = 10; }
  const xr = xmax - xmin, yr = ymax - ymin;
  let PW = 400, PH = clampN(400 * yr / xr, 220, 400);
  if (yr > xr) { PH = 400; PW = clampN(400 * xr / yr, 240, 400); }
  const pad = 26, W = PW + 2 * pad, H = PH + 2 * pad;
  const X = (x) => pad + (x - xmin) / xr * PW, Y = (y) => pad + (ymax - y) / yr * PH;
  const clip = uid("c");
  let b = `<defs><clipPath id="${clip}"><rect x="${pad}" y="${pad}" width="${r2(PW)}" height="${r2(PH)}"/></clipPath></defs>`;
  b += R(pad, pad, PW, PH, "var(--panel)", "var(--line)", 1);
  const gx = xr <= 24 ? 1 : niceStep(xr, 20), gy = yr <= 24 ? 1 : niceStep(yr, 20);
  if (v.grid !== false) {
    for (let x = Math.ceil(xmin / gx) * gx; x <= xmax + 1e-9; x += gx) b += L(X(x), pad, X(x), pad + PH, "var(--line)", 1);
    for (let y = Math.ceil(ymin / gy) * gy; y <= ymax + 1e-9; y += gy) b += L(pad, Y(y), pad + PW, Y(y), "var(--line)", 1);
  }
  const lx = Math.max(gx, xr <= 12 ? 1 : xr <= 24 ? 2 : niceStep(xr, 10)), ly = Math.max(gy, yr <= 12 ? 1 : yr <= 24 ? 2 : niceStep(yr, 10));
  const ax = ymin <= 0 && ymax >= 0 ? Y(0) : null, ay = xmin <= 0 && xmax >= 0 ? X(0) : null;
  if (ax != null) b += arrow(pad - 6, ax, pad + PW + 10, ax, "var(--text)", 1.8, 8) + T(pad + PW + 14, ax, "x", { size: 13, italic: true, anchor: "start" });
  if (ay != null) b += arrow(ay, pad + PH + 6, ay, pad - 10, "var(--text)", 1.8, 8) + T(ay, pad - 16, "y", { size: 13, italic: true });
  const xLabY = ax != null ? clampN(ax + 13, pad + 10, pad + PH + 14) : pad + PH + 13;
  const yLabX = ay != null ? clampN(ay - 6, pad + 12, pad + PW) : pad - 4;
  for (let x = Math.ceil(xmin / lx) * lx; x <= xmax + 1e-9; x += lx) {
    if (Math.abs(x) < 1e-9 && ay != null) continue;
    if (ax != null) b += L(X(x), ax - 3, X(x), ax + 3, "var(--text)", 1.2);
    b += T(X(x), xLabY, fmtN(x), { size: 11, fill: "var(--muted)", halo: true });
  }
  for (let y = Math.ceil(ymin / ly) * ly; y <= ymax + 1e-9; y += ly) {
    if (Math.abs(y) < 1e-9 && ax != null) continue;
    if (ay != null) b += L(ay - 3, Y(y), ay + 3, Y(y), "var(--text)", 1.2);
    b += T(yLabX, Y(y), fmtN(y), { size: 11, fill: "var(--muted)", anchor: "end", halo: true });
  }
  if (ax != null && ay != null) b += T(ay - 6, ax + 12, "0", { size: 11, fill: "var(--muted)", anchor: "end" });
  let g = "";
  const big = Math.max(xr, yr) * 4;
  // inequality shading
  const sh = v.shade;
  if (sh && isNum(num(sh.m, NaN)) && isNum(num(sh.b, NaN))) {
    const m = num(sh.m), c = num(sh.b), op = str(sh.op) || ">";
    const up = op.includes(">");
    const ext = up ? ymax + big : ymin - big;
    g += P([[X(xmin - 1), Y(m * (xmin - 1) + c)], [X(xmax + 1), Y(m * (xmax + 1) + c)], [X(xmax + 1), Y(ext)], [X(xmin - 1), Y(ext)]], "var(--accent)", "none", 0, ' fill-opacity=".18"');
    g += L(X(xmin - 1), Y(m * (xmin - 1) + c), X(xmax + 1), Y(m * (xmax + 1) + c), "var(--accent)", 2.5, op.includes("=") ? "" : ' stroke-dasharray="8 6"');
  }
  for (const pg of arr(v.polygons)) {
    const pts = (Array.isArray(pg) ? pg : arr(pg && pg.pts)).filter((p) => Array.isArray(p) && isNum(num(p[0], NaN)) && isNum(num(p[1], NaN)));
    if (pts.length < 2) continue;
    const color = (pg && pg.color) || "#3b82f6";
    g += P(pts.map(([x, y]) => [X(num(x)), Y(num(y))]), color, color, 2.5, ' fill-opacity=".22" stroke-opacity="1"');
  }
  const lineColors = ["#2563eb", "#ea580c", "#16a34a", "#db2777", "#7c3aed"];
  arr(v.lines).forEach((ln, i) => {
    if (!ln) return;
    const color = ln.color || lineColors[i % lineColors.length];
    const dash = ln.dashed ? ' stroke-dasharray="8 6"' : "";
    if (ln.x != null && ln.m == null && isNum(num(ln.x, NaN))) g += L(X(num(ln.x)), pad - 2, X(num(ln.x)), pad + PH + 2, color, 2.5, dash);
    else if (isNum(num(ln.m, NaN))) { const m = num(ln.m), c = num(ln.b); g += L(X(xmin - 1), Y(m * (xmin - 1) + c), X(xmax + 1), Y(m * (xmax + 1) + c), color, 2.5, dash); }
  });
  arr(v.fns).forEach((s, i) => {
    const f = getFn(s);
    if (!f) return;
    const N = 480;
    let d = "", pen = false, py = null;
    for (let k = 0; k <= N; k++) {
      const x = xmin + (k / N) * xr, y = evalFn(f, x);
      if (!isNum(y) || Math.abs(y) > 1e7) { pen = false; py = null; continue; }
      const yc = clampN(y, ymin - yr, ymax + yr);
      if (py != null && Math.abs(yc - py) > yr * 0.9 && (Math.abs(y - py) > yr * 0.9)) pen = false;
      d += (pen ? "L" : "M") + r2(X(x)) + " " + r2(Y(yc));
      pen = Math.abs(y) < ymax + yr * 2 && y > ymin - yr * 2 ? true : false;
      py = yc;
    }
    if (d) g += PATH(d, "none", lineColors[i % lineColors.length], 2.6);
  });
  for (const sg of arr(v.segments)) {
    if (!Array.isArray(sg) || sg.length < 4 || sg.slice(0, 4).some((q) => !isNum(num(q, NaN)))) continue;
    g += L(X(num(sg[0])), Y(num(sg[1])), X(num(sg[2])), Y(num(sg[3])), "#7c3aed", 2.5);
  }
  for (const vc of arr(v.vectors)) {
    if (!Array.isArray(vc) || vc.length < 4 || vc.slice(0, 4).some((q) => !isNum(num(q, NaN)))) continue;
    g += arrow(X(num(vc[0])), Y(num(vc[1])), X(num(vc[2])), Y(num(vc[3])), vc[5] || "#db2777", 2.8, 11);
    if (vc[4] != null && vc[4] !== "") g += T(X(num(vc[2])) + 10, Y(num(vc[3])) - 10, vc[4], { size: 14, bold: true, italic: true, fill: vc[5] || "#db2777", halo: true });
  }
  b += `<g clip-path="url(#${clip})">${g}</g>`;
  let pts = "";
  for (const p of arr(v.points)) {
    const x = num(p && p.x, NaN), y = num(p && p.y, NaN);
    if (!isNum(x) || !isNum(y)) continue;
    if (x < xmin - 1e-9 || x > xmax + 1e-9 || y < ymin - 1e-9 || y > ymax + 1e-9) continue;
    const color = p.color || "#dc2626";
    pts += p.open ? C(X(x), Y(y), 5.5, "var(--panel)", color, 2.5) : C(X(x), Y(y), 5.5, color, "var(--panel)", 1.5);
    if (p.label != null && p.label !== "") pts += T(X(x) + 9, Y(y) - 11, p.label, { size: 14, bold: true, anchor: "start", halo: true });
  }
  b += pts + (extra.after || "");
  return svg(W, H, b, extra.label || planeDesc(v, xmin, xmax, ymin, ymax), Math.min(W, 470));
}
function planeDesc(v, xmin, xmax, ymin, ymax) {
  const parts = [`Coordinate plane, x from ${fmtN(xmin)} to ${fmtN(xmax)}, y from ${fmtN(ymin)} to ${fmtN(ymax)}`];
  const fns = arr(v.fns);
  if (fns.length) parts.push(`graph of y = ${fns.join(" and y = ")}`);
  const lines = arr(v.lines).filter(Boolean).map((l) => (l.x != null && l.m == null ? `x = ${fmtN(num(l.x))}` : `y = ${fmtN(num(l.m))}x + ${fmtN(num(l.b))}`));
  if (lines.length) parts.push(`line${lines.length > 1 ? "s" : ""} ${lines.join(", ")}`);
  if (v.shade) parts.push(`shaded where y ${str(v.shade.op) || ">"} ${fmtN(num(v.shade.m))}x + ${fmtN(num(v.shade.b))}`);
  const ps = arr(v.points).filter((p) => p && isNum(num(p.x, NaN)) && isNum(num(p.y, NaN)));
  if (ps.length) parts.push(`points ${ps.map((p) => `${p.label ? plain(p.label) + " " : ""}(${fmtN(num(p.x))}, ${fmtN(num(p.y))})`).join(", ")}`);
  if (arr(v.segments).length) parts.push(plural(arr(v.segments).length, "segment"));
  if (arr(v.polygons).length) parts.push(plural(arr(v.polygons).length, "polygon"));
  if (arr(v.vectors).length) parts.push(plural(arr(v.vectors).length, "vector"));
  return parts.join("; ");
}
R_.plane = (v) => planeSVG(v);

R_.vectors = (v) => {
  const items = arr(v.items).filter((it) => Array.isArray(it) && isNum(num(it[0], NaN)) && isNum(num(it[1], NaN)));
  const m = Math.max(4, Math.ceil(Math.max(0, ...items.flatMap((it) => [Math.abs(num(it[0])), Math.abs(num(it[1]))])) + 1));
  const cols = ["#db2777", "#2563eb", "#16a34a", "#ea580c"];
  const vectors = items.map((it, i) => [0, 0, num(it[0]), num(it[1]), it[2] != null ? str(it[2]) : "", cols[i % cols.length]]);
  const desc = "Vectors from the origin: " + (items.length ? items.map((it) => `${it[2] ? plain(it[2]) + " = " : ""}⟨${fmtN(num(it[0]))}, ${fmtN(num(it[1]))}⟩`).join(", ") : "none");
  return planeSVG({ xmin: -m, xmax: m, ymin: -m, ymax: m, grid: true, vectors }, { label: desc });
};

R_.transform = (v) => {
  const ok = (list) => arr(list).filter((p) => Array.isArray(p) && isNum(num(p[0], NaN)) && isNum(num(p[1], NaN))).map((p) => [num(p[0]), num(p[1])]);
  const s = ok(v.shape), im = ok(v.image);
  const m = Math.max(5, Math.ceil(Math.max(0, ...[...s, ...im].flatMap((p) => [Math.abs(p[0]), Math.abs(p[1])])) + 1));
  const letters = "ABCDEFGH";
  const points = [...s.map((p, i) => ({ x: p[0], y: p[1], label: letters[i] || "", color: "#2563eb" })), ...im.map((p, i) => ({ x: p[0], y: p[1], label: (letters[i] || "") + "′", color: "#ea580c" }))];
  const polygons = [];
  if (s.length) polygons.push({ pts: s, color: "#3b82f6" });
  if (im.length) polygons.push({ pts: im, color: "#f97316" });
  const desc = `Coordinate plane with ${s.length ? "figure " + s.map((p, i) => `${letters[i] || ""}(${fmtN(p[0])}, ${fmtN(p[1])})`).join(", ") : "no figure"}${im.length ? "; image " + im.map((p, i) => `${letters[i] || ""}′(${fmtN(p[0])}, ${fmtN(p[1])})`).join(", ") : ""}${v.kind ? "; " + str(v.kind) : ""}`;
  return planeSVG({ xmin: -m, xmax: m, ymin: -m, ymax: m, grid: true, polygons, points }, { label: desc });
};

/* --------------------------------------------------------------- charts */
function axisFrame(W, H, o) {
  // o: { x0, y0, x1, y1 (plot box), lo, hi, step, horizontal, yLabel }
  let b = "";
  const { x0, y0, x1, y1, lo, hi, step } = o;
  const V = o.horizontal ? (v) => x0 + (v - lo) / (hi - lo) * (x1 - x0) : (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
  for (let t = lo, k = 0; t <= hi + 1e-9 && k < 60; t += step, k++) {
    const tt = Math.round(t / step) * step;
    if (o.horizontal) { b += L(V(tt), y0, V(tt), y1, "var(--line)", 1) + T(V(tt), y1 + 14, fmtN(tt), { size: 11, fill: "var(--muted)" }); }
    else { b += L(x0, V(tt), x1, V(tt), "var(--line)", 1) + T(x0 - 6, V(tt), fmtN(tt), { size: 11, fill: "var(--muted)", anchor: "end" }); }
  }
  b += L(x0, y0, x0, y1, "var(--text)", 2) + L(x0, y1, x1, y1, "var(--text)", 2);
  return { b, V };
}
function valueScale(values, ticks = 5) {
  const finite = values.filter(isNum);
  let lo = Math.min(0, ...finite), hi = Math.max(0, ...finite);
  if (hi === lo) hi = lo + 1;
  const step = nice((hi - lo) / ticks);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  if (hi === lo) hi = lo + step;
  return { lo, hi, step };
}
R_.bars = (v) => {
  const labels = arr(v.labels).map(str), values = arr(v.values).map((x) => num(x));
  const n = Math.max(labels.length, values.length);
  const { lo, hi, step } = valueScale(values);
  let b = "", W, H;
  const title = v.title ? T(0, 0, "", {}) : "";
  if (v.horizontal) {
    const lw = Math.min(140, 16 + Math.max(4, ...labels.map((s) => plain(s).length)) * 7.2), BH = 30;
    W = 470; H = 40 + n * (BH + 10) + 30;
    const x0 = lw, x1 = W - 20, y0 = v.title ? 34 : 12, y1 = y0 + n * (BH + 10) + 6;
    const ax = axisFrame(W, H, { x0, y0, x1, y1, lo, hi, step, horizontal: true });
    b += ax.b;
    for (let i = 0; i < n; i++) {
      const y = y0 + 8 + i * (BH + 10), val = values[i] ?? 0;
      b += R(Math.min(ax.V(0), ax.V(val)), y, Math.abs(ax.V(val) - ax.V(0)), BH, PALETTE[i % PALETTE.length], "none", 0, 3);
      b += T(x0 - 8, y + BH / 2, labels[i] ?? "", { size: 12, anchor: "end" });
    }
    if (v.yLabel) b += T((x0 + x1) / 2, y1 + 30, v.yLabel, { size: 12, fill: "var(--muted)" });
    H = y1 + (v.yLabel ? 44 : 26);
  } else {
    const slot = Math.max(44, Math.min(80, 420 / Math.max(n, 1)));
    const x0 = v.yLabel ? 58 : 44, y0 = v.title ? 36 : 14, y1 = y0 + 200, x1 = x0 + n * slot + 10;
    W = x1 + 14;
    const ax = axisFrame(W, 0, { x0, y0, x1, y1, lo, hi, step });
    b += ax.b;
    const long = labels.some((s) => plain(s).length * 6.5 > slot);
    for (let i = 0; i < n; i++) {
      const x = x0 + 10 + i * slot, val = values[i] ?? 0;
      b += R(x + slot * 0.12, Math.min(ax.V(0), ax.V(val)), slot * 0.66, Math.abs(ax.V(val) - ax.V(0)), PALETTE[i % PALETTE.length], "none", 0, 3);
      const cx = x + slot * 0.45;
      b += long ? `<g transform="translate(${r2(cx)} ${y1 + 10}) rotate(35)">${T(0, 0, labels[i] ?? "", { size: 12, anchor: "start" })}</g>` : T(cx, y1 + 15, labels[i] ?? "", { size: 12 });
    }
    if (v.yLabel) b += `<g transform="translate(14 ${(y0 + y1) / 2}) rotate(-90)">${T(0, 0, v.yLabel, { size: 12, fill: "var(--muted)" })}</g>`;
    H = y1 + (long ? 16 + Math.min(80, Math.max(...labels.map((s) => plain(s).length)) * 5) : 30);
  }
  if (v.title) b += T(W / 2, 16, v.title, { size: 14, bold: true });
  void title;
  const desc = `${v.horizontal ? "Horizontal bar" : "Bar"} graph${v.title ? " titled " + plain(v.title) : ""}: ${labels.map((l, i) => `${plain(l)} ${fmtN(values[i] ?? 0)}`).join(", ") || "no data"}`;
  return svg(W, H, b, desc, Math.min(W, 520));
};
R_.pictograph = (v) => {
  const labels = arr(v.labels).map(str), values = arr(v.values).map((x) => Math.max(0, num(x)));
  const key = num(v.key, 1) > 0 ? num(v.key, 1) : 1, shape = str(v.icon) || "star";
  const n = Math.max(labels.length, values.length), S = 30, lw = Math.min(150, 20 + Math.max(4, ...labels.map((s) => plain(s).length)) * 7.4);
  const maxIcons = Math.min(16, Math.max(1, ...values.map((x) => Math.ceil(x / key))));
  const W = lw + maxIcons * S + 20;
  let b = "";
  for (let i = 0; i < n; i++) {
    const y = 6 + i * (S + 8);
    b += R(2, y - 3, W - 4, S + 6, i % 2 ? "var(--panel-2)" : "var(--panel)", "var(--line)", 1, 6);
    b += T(lw - 12, y + S / 2, labels[i] ?? "", { size: 13, anchor: "end", bold: true });
    const cnt = (values[i] ?? 0) / key, whole = Math.floor(cnt + 1e-9), frac = cnt - whole;
    for (let k = 0; k < Math.min(whole, 16); k++) b += icon(shape, lw + k * S + S / 2, y + S / 2, S * 0.84);
    if (frac > 1e-6 && whole < 16) {
      const id = uid("p"), x = lw + whole * S;
      b += `<clipPath id="${id}"><rect x="${r2(x)}" y="${y}" width="${r2(S * frac)}" height="${S}"/></clipPath><g clip-path="url(#${id})">${icon(shape, x + S / 2, y + S / 2, S * 0.84)}</g>`;
    }
  }
  const ky = 6 + n * (S + 8) + 8;
  b += icon(shape, lw - 30, ky + S / 2, S * 0.8) + T(lw - 10, ky + S / 2, `= ${fmtN(key)}`, { size: 14, anchor: "start", bold: true });
  return svg(Math.max(W, lw + 80), ky + S + 6, b, `Pictograph, each ${shape} = ${fmtN(key)}: ${labels.map((l, i) => `${plain(l)} ${fmtN(values[i] ?? 0)}`).join(", ")}`, Math.min(Math.max(W, lw + 80), 560));
};
R_.lineplot = (v) => {
  let min = num(v.min, 0), max = num(v.max, 10), step = num(v.step, 1);
  if (max <= min) max = min + 1;
  if (!(step > 0)) step = 1;
  let nT = Math.round((max - min) / step);
  while (nT > 40) { step *= 2; nT = Math.round((max - min) / step); }
  const vals = arr(v.values).map((x) => num(x, NaN)).filter(isNum);
  const W = 480, pad = 30, X = (x) => pad + (x - min) / (max - min) * (W - 2 * pad);
  const counts = new Map();
  for (const x of vals) { const k = Math.round(x * 1e6) / 1e6; counts.set(k, (counts.get(k) || 0) + 1); }
  const tallest = Math.max(1, ...counts.values()), XS = 16;
  const Y = 20 + tallest * XS + 6;
  let b = L(pad - 10, Y, W - pad + 10, Y, "var(--text)", 2);
  const every = nT > 12 ? 2 : 1;
  for (let i = 0; i <= nT; i++) {
    const x = min + i * step;
    b += L(X(x), Y - 6, X(x), Y + 6, "var(--text)", 1.6);
    if (i % every === 0) b += T(X(x), Y + 20, fracLabel(x), { size: 12 });
  }
  for (const [k, c] of counts) {
    if (k < min - 1e-9 || k > max + 1e-9) continue;
    for (let j = 0; j < c; j++) { const cx = X(k), cy = Y - 12 - j * XS; b += L(cx - 5, cy - 5, cx + 5, cy + 5, "var(--accent)", 2.6) + L(cx + 5, cy - 5, cx - 5, cy + 5, "var(--accent)", 2.6); }
  }
  if (v.label) b += T(W / 2, Y + 40, v.label, { size: 12, fill: "var(--muted)" });
  return svg(W, Y + (v.label ? 52 : 32), b, `Line plot${v.label ? " (" + plain(v.label) + ")" : ""} with ${plural(vals.length, "X mark")}: ${[...counts.entries()].sort((a, b2) => a[0] - b2[0]).map(([k, c]) => `${fracLabel(k)}: ${c}`).join(", ")}`, 520);
};
R_.linegraph = (v) => {
  const labels = arr(v.labels).map(str), values = arr(v.values).map((x) => num(x, NaN));
  const n = Math.max(labels.length, values.length);
  const { lo, hi, step } = valueScale(values.filter(isNum));
  const x0 = 46, y0 = v.title ? 36 : 14, y1 = y0 + 200, slot = Math.max(36, Math.min(70, 400 / Math.max(n, 1))), x1 = x0 + n * slot + 6, W = x1 + 16;
  const ax = axisFrame(W, 0, { x0, y0, x1, y1, lo, hi, step });
  let b = ax.b, d = "";
  for (let i = 0; i < n; i++) {
    const x = x0 + slot / 2 + 3 + i * slot;
    b += T(x, y1 + 15, labels[i] ?? "", { size: 12 });
    if (isNum(values[i])) { d += (d ? "L" : "M") + r2(x) + " " + r2(ax.V(values[i])); }
  }
  b += PATH(d, "none", "var(--accent)", 3);
  for (let i = 0; i < n; i++) if (isNum(values[i])) b += C(x0 + slot / 2 + 3 + i * slot, ax.V(values[i]), 4.5, "var(--accent)", "var(--panel)", 2);
  if (v.title) b += T(W / 2, 16, v.title, { size: 14, bold: true });
  return svg(W, y1 + 30, b, `Line graph${v.title ? " titled " + plain(v.title) : ""}: ${labels.map((l, i) => `${plain(l)} ${isNum(values[i]) ? fmtN(values[i]) : "no value"}`).join(", ")}`, Math.min(W, 520));
};
R_.histogram = (v) => {
  const bins = arr(v.bins).filter((bn) => Array.isArray(bn) && isNum(num(bn[0], NaN)) && isNum(num(bn[1], NaN))), counts = arr(v.counts).map((x) => Math.max(0, num(x)));
  const n = bins.length;
  const { lo, hi, step } = valueScale(counts.slice(0, n));
  const x0 = 46, y0 = 14, y1 = 214, bw = Math.max(36, Math.min(80, 400 / Math.max(n, 1))), x1 = x0 + n * bw + 8, W = x1 + 20;
  const ax = axisFrame(W, 0, { x0, y0, x1, y1, lo, hi, step });
  let b = ax.b;
  for (let i = 0; i < n; i++) {
    const x = x0 + 4 + i * bw, c = counts[i] ?? 0;
    b += R(x, ax.V(c), bw, ax.V(0) - ax.V(c), "#60a5fa", "var(--text)", 1.5);
    b += T(x, y1 + 14, fmtN(num(bins[i][0])), { size: 11 });
  }
  if (n) b += T(x0 + 4 + n * bw, y1 + 14, fmtN(num(bins[n - 1][1])), { size: 11 });
  return svg(W, y1 + 30, b, `Histogram: ${bins.map((bn, i) => `${fmtN(num(bn[0]))} to ${fmtN(num(bn[1]))}: ${fmtN(counts[i] ?? 0)}`).join(", ") || "no data"}`, Math.min(W, 520));
};
R_.boxplot = (v) => {
  const k = ["min", "q1", "med", "q3", "max"].map((x) => num(v[x], NaN));
  const vals = k.filter(isNum);
  const [mn, q1, md, q3, mx] = k.map((x, i) => (isNum(x) ? x : vals.length ? vals[Math.min(i, vals.length - 1)] : i));
  let lo, hi;
  if (Array.isArray(v.axis) && isNum(num(v.axis[0], NaN)) && isNum(num(v.axis[1], NaN)) && num(v.axis[1]) > num(v.axis[0])) { lo = num(v.axis[0]); hi = num(v.axis[1]); }
  else { const r = Math.max(1, mx - mn); lo = Math.floor(mn - r * 0.1); hi = Math.ceil(mx + r * 0.1); if (hi <= lo) hi = lo + 1; }
  const W = 480, pad = 30, X = (x) => pad + (x - lo) / (hi - lo) * (W - 2 * pad), Y = 50, AY = 100;
  let b = "";
  const step = nice((hi - lo) / 10);
  b += L(pad, AY, W - pad, AY, "var(--text)", 2);
  for (let t = Math.ceil(lo / step) * step, c = 0; t <= hi + 1e-9 && c < 60; t += step, c++) b += L(X(t), AY - 5, X(t), AY + 5, "var(--text)", 1.4) + T(X(t), AY + 18, fmtN(t), { size: 11 });
  b += L(X(mn), Y, X(q1), Y, "var(--text)", 2) + L(X(q3), Y, X(mx), Y, "var(--text)", 2);
  b += L(X(mn), Y - 12, X(mn), Y + 12, "var(--text)", 2) + L(X(mx), Y - 12, X(mx), Y + 12, "var(--text)", 2);
  b += R(X(q1), Y - 22, X(q3) - X(q1), 44, "rgba(96,165,250,.3)", "var(--accent)", 2.5);
  b += L(X(md), Y - 22, X(md), Y + 22, "#ea580c", 3.5);
  return svg(W, 128, b, `Box plot: minimum ${fmtN(mn)}, first quartile ${fmtN(q1)}, median ${fmtN(md)}, third quartile ${fmtN(q3)}, maximum ${fmtN(mx)}`, 520);
};
R_.scatter = (v) => {
  const pts = arr(v.points).filter((p) => Array.isArray(p) && isNum(num(p[0], NaN)) && isNum(num(p[1], NaN))).map((p) => [num(p[0]), num(p[1])]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const rng = (a) => {
    let lo = a.length ? Math.min(...a) : 0, hi = a.length ? Math.max(...a) : 10;
    if (lo >= 0 && lo <= (hi - lo) * 0.6) lo = 0;
    if (hi === lo) hi = lo + 1;
    const st = nice((hi - lo) / 8);
    let L0 = Math.floor(lo / st) * st, H0 = Math.ceil(hi / st) * st;
    if (a.length && L0 === Math.min(...a) && L0 !== 0) L0 -= st;
    if (a.length && H0 === Math.max(...a)) H0 += st;
    if (H0 <= L0) H0 = L0 + st;
    return { lo: L0, hi: H0, st };
  };
  const rx = rng(xs), ry = rng(ys);
  const x0 = 46, y0 = 12, x1 = 450, y1 = 272;
  const X = (x) => x0 + (x - rx.lo) / (rx.hi - rx.lo) * (x1 - x0), Y = (y) => y1 - (y - ry.lo) / (ry.hi - ry.lo) * (y1 - y0);
  let b = "";
  for (let t = rx.lo, c = 0; t <= rx.hi + 1e-9 && c < 40; t += rx.st, c++) b += L(X(t), y0, X(t), y1, "var(--line)", 1) + T(X(t), y1 + 14, fmtN(t), { size: 11, fill: "var(--muted)" });
  for (let t = ry.lo, c = 0; t <= ry.hi + 1e-9 && c < 40; t += ry.st, c++) b += L(x0, Y(t), x1, Y(t), "var(--line)", 1) + T(x0 - 6, Y(t), fmtN(t), { size: 11, fill: "var(--muted)", anchor: "end" });
  b += L(x0, y0, x0, y1, "var(--text)", 2) + L(x0, y1, x1, y1, "var(--text)", 2);
  const clip = uid("s");
  if (v.line && isNum(num(v.line.m, NaN))) {
    const m = num(v.line.m), c = num(v.line.b);
    b += `<defs><clipPath id="${clip}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath></defs><g clip-path="url(#${clip})">${L(X(rx.lo), Y(m * rx.lo + c), X(rx.hi), Y(m * rx.hi + c), "#ea580c", 2.5)}</g>`;
  }
  for (const [x, y] of pts) b += C(X(x), Y(y), 5, "var(--accent)", "var(--panel)", 1.5);
  return svg(470, 296, b, `Scatter plot of ${plural(pts.length, "point")}${v.line ? `, with line y = ${fmtN(num(v.line.m))}x + ${fmtN(num(v.line.b))}` : ""}`, 500);
};
R_.pie = (v) => {
  const labels = arr(v.labels).map(str), values = arr(v.values).map((x) => Math.max(0, num(x)));
  const tot = values.reduce((s, x) => s + x, 0);
  const cx = 110, cy = 110, Rr = 96;
  let b = "", a = 90;
  if (tot <= 0) b += C(cx, cy, Rr, "var(--panel-2)", "var(--line)", 2);
  else values.forEach((x, i) => {
    if (x <= 0) return;
    const sweep = (x / tot) * 360;
    b += PATH(sectorD(cx, cy, Rr, a, a - sweep), PALETTE[i % PALETTE.length], "var(--panel)", 2);
    a -= sweep;
  });
  const lh = 24, ly = Math.max(8, cy - (labels.length * lh) / 2);
  labels.forEach((l, i) => { b += R(236, ly + i * lh, 16, 16, PALETTE[i % PALETTE.length], "none", 0, 3) + T(260, ly + i * lh + 8, l, { size: 13, anchor: "start" }); });
  const lw = Math.max(0, ...labels.map((l) => plain(l).length)) * 7.4;
  const W = 270 + lw, H = Math.max(222, ly + labels.length * lh + 6);
  return svg(W, H, b, `Pie chart: ${labels.map((l, i) => `${plain(l)}${tot > 0 ? ` ${fmtN((100 * (values[i] || 0)) / tot, 1)}%` : ""}`).join(", ") || "no data"}`, Math.min(W, 520));
};

/* ---------------------------------------------------------------- table */
R_.table = (v, opts) => {
  const cell = (c) => (opts && typeof opts.math === "function" ? String(opts.math(str(c)) ?? "") : tx(c));
  const head = arr(v.head), rows = arr(v.rows).map((r) => (Array.isArray(r) ? r : [r]));
  const th = "padding:6px 12px;border:1px solid var(--line);background:var(--panel-2);font-weight:700;text-align:center";
  const td = "padding:6px 12px;border:1px solid var(--line);text-align:center";
  let h = `<div class="fa-vis fa-vtable-wrap" style="overflow-x:auto;max-width:100%;margin:0 auto"><table class="fa-vtable" style="border-collapse:collapse;margin:0 auto;background:var(--panel);color:var(--text);font-variant-numeric:tabular-nums">`;
  if (v.caption) h += `<caption style="caption-side:top;padding:4px;font-weight:700">${cell(v.caption)}</caption>`;
  if (head.length) h += `<thead><tr>${head.map((c) => `<th scope="col" style="${th}">${cell(c)}</th>`).join("")}</tr></thead>`;
  h += `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="${td}">${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  return h;
};

/* ---------------------------------------------------------------- tally */
R_.tally = (v) => {
  const n = clampN(Math.round(num(v.n)), 0, 200);
  const groups = Math.ceil(n / 5), perRow = 6, GW = 64, H1 = 50;
  let b = "";
  for (let g = 0; g < groups; g++) {
    const k = Math.min(5, n - g * 5), ox = 6 + (g % perRow) * GW, oy = 6 + Math.floor(g / perRow) * (H1 + 12);
    for (let i = 0; i < Math.min(k, 4); i++) b += L(ox + 6 + i * 11, oy, ox + 6 + i * 11 + (i % 2 ? 1 : -1), oy + H1, "var(--text)", 3);
    if (k === 5) b += L(ox - 2, oy + H1 - 8, ox + 46, oy + 8, "#dc2626", 3);
  }
  const rows = Math.max(1, Math.ceil(groups / perRow));
  const W = Math.max(60, Math.min(groups, perRow) * GW + 6);
  return svg(W, rows * (H1 + 12) + 2, b, n ? `Tally marks showing ${n}` : "No tally marks", Math.min(W, 420));
};

/* -------------------------------------------------------------- spinner */
R_.spinner = (v) => {
  const secs = arr(v.sections).map(str);
  const n = Math.max(1, secs.length), cx = 120, cy = 120, Rr = 104;
  let b = "";
  const named = secs.every((s) => COLORS[s.toLowerCase()]);
  for (let i = 0; i < n; i++) {
    const s = secs[i] ?? "", a0 = 90 - (i * 360) / n, a1 = 90 - ((i + 1) * 360) / n;
    const fill = COLORS[s.toLowerCase()] ? COLORS[s.toLowerCase()][0] : PALETTE[i % PALETTE.length];
    b += PATH(sectorD(cx, cy, Rr, a0, a1), fill, "var(--text)", 2);
    const mid = ((a0 + a1) / 2) * Math.PI / 180;
    if (s) b += T(cx + Rr * 0.64 * Math.cos(mid), cy - Rr * 0.64 * Math.sin(mid), named ? s : s, { size: n > 8 ? 10 : 12, bold: true, fill: "#111827" });
  }
  b += C(cx, cy, Rr, "none", "var(--text)", 3);
  b += P([[cx - 6, cy + 8], [cx + 6, cy + 8], [cx + 30, cy - 56], [cx + 24, cy - 60]], "var(--text)", "var(--panel)", 1.5) + C(cx, cy, 9, "var(--text)", "var(--panel)", 2);
  const counts = {};
  secs.forEach((s) => (counts[s] = (counts[s] || 0) + 1));
  return svg(240, 240, b, `Spinner with ${plural(secs.length, "equal section")}: ${Object.entries(counts).map(([s, c]) => `${c} ${s}`).join(", ") || "none"}`, 260);
};

/* ----------------------------------------------------------------- venn */
R_.venn = (v) => {
  const sets = arr(v.sets).map(str), rg = v.regions || {};
  const three = sets.length >= 3 || ["c", "ac", "bc", "abc"].some((k) => rg[k] != null);
  const W = 400, H = three ? 300 : 240;
  let b = R(4, 4, W - 8, H - 8, "var(--panel)", "var(--text)", 2, 8);
  const val = (k) => (rg[k] != null ? str(rg[k]) : "");
  const put = (x, y, k) => (val(k) !== "" ? T(x, y, val(k), { size: 17, bold: true }) : "");
  if (!three) {
    const c1 = [155, 128], c2 = [245, 128], Rr = 86;
    b += C(...c1, Rr, "#3b82f6", "#1d4ed8", 2.5, ' fill-opacity=".22"') + C(...c2, Rr, "#f97316", "#c2410c", 2.5, ' fill-opacity=".22"');
    b += T(c1[0] - 40, 26, sets[0] ?? "A", { size: 14, bold: true, fill: "#1d4ed8" }) + T(c2[0] + 40, 26, sets[1] ?? "B", { size: 14, bold: true, fill: "#c2410c" });
    b += put(112, 128, "a") + put(200, 128, "ab") + put(288, 128, "b");
  } else {
    const c1 = [160, 116], c2 = [240, 116], c3 = [200, 186], Rr = 76;
    b += C(...c1, Rr, "#3b82f6", "#1d4ed8", 2.5, ' fill-opacity=".2"') + C(...c2, Rr, "#f97316", "#c2410c", 2.5, ' fill-opacity=".2"') + C(...c3, Rr, "#22c55e", "#15803d", 2.5, ' fill-opacity=".2"');
    b += T(90, 30, sets[0] ?? "A", { size: 14, bold: true, fill: "#1d4ed8" }) + T(310, 30, sets[1] ?? "B", { size: 14, bold: true, fill: "#c2410c" }) + T(200, 280, sets[2] ?? "C", { size: 14, bold: true, fill: "#15803d" });
    b += put(128, 98, "a") + put(272, 98, "b") + put(200, 228, "c") + put(200, 88, "ab") + put(158, 168, "ac") + put(242, 168, "bc") + put(200, 140, "abc");
  }
  b += put(W - 34, H - 24, "out");
  const regs = ["a", "b", "c", "ab", "ac", "bc", "abc", "out"].filter((k) => val(k) !== "");
  return svg(W, H, b, `Venn diagram of ${sets.length ? sets.map(plain).join(", ") : "two sets"}: ${regs.map((k) => `${k === "out" ? "outside" : k === "abc" ? "all three" : k.length === 2 ? `${plain(sets["abc".indexOf(k[0])] ?? k[0])} and ${plain(sets["abc".indexOf(k[1])] ?? k[1])}` : "only " + plain(sets["abc".indexOf(k)] ?? k)} ${plain(val(k))}`).join(", ")}`, 420);
};

/* -------------------------------------------------------- measuring tools */
R_.ruler = (v) => {
  const unit = str(v.unit) || "cm", len = clampN(Math.round(num(v.length, 10)), 1, 36), obj = clampN(num(v.object, NaN), 0, len);
  const ppu = Math.min(unit === "in" ? 70 : 38, 460 / len), ox = 16, W = ox * 2 + len * ppu, RY = 70;
  const sub = unit === "in" ? 8 : ppu >= 20 ? 10 : 2;
  let b = "";
  if (isNum(obj) && obj > 0) {
    const ow = obj * ppu, y = 30;
    b += R(ox, y, Math.max(0, ow - 16), 22, "#facc15", "#a16207", 1.5, 2) + R(ox, y, 10, 22, "#f472b6", "#9d174d", 1.5, 2);
    b += P([[ox + ow - 16, y], [ox + ow, y + 11], [ox + ow - 16, y + 22]], "#fde68a", "#a16207", 1.5) + P([[ox + ow - 5, y + 8], [ox + ow, y + 11], [ox + ow - 5, y + 14]], "#374151");
    b += L(ox, y - 4, ox, RY, "var(--muted)", 1, ' stroke-dasharray="3 3"') + L(ox + ow, y - 4, ox + ow, RY, "var(--muted)", 1, ' stroke-dasharray="3 3"');
  }
  b += R(ox - 8, RY, W - 2 * ox + 16, 54, "#fef3c7", "#a16207", 1.8, 4);
  for (let i = 0; i <= len * sub; i++) {
    const x = ox + (i / sub) * ppu, whole = i % sub === 0, half = !whole && (i * 2) % sub === 0, quarter = !whole && !half && (i * 4) % sub === 0;
    const hgt = whole ? 20 : half ? 13 : quarter ? 9 : 6;
    b += L(x, RY, x, RY + hgt, "#422006", whole ? 1.8 : 1);
    if (whole) b += `<text x="${r2(x)}" y="${RY + 34}" text-anchor="middle" dominant-baseline="central" font-size="12" fill="#422006">${i / sub}</text>`;
  }
  b += `<text x="${r2(W - ox - 4)}" y="${RY + 46}" text-anchor="end" dominant-baseline="central" font-size="10" fill="#713f12">${esc(unit)}</text>`;
  return svg(W, RY + 58, b, `Ruler marked 0 to ${len} ${unit}${isNum(obj) && obj > 0 ? `, with an object lined up at 0 reaching ${fmtN(obj)} ${unit}` : ""}`, Math.min(W, 560));
};
R_.scale = (v) => {
  const val = Math.max(0, num(v.value)), unit = str(v.unit) || "kg";
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  let max = num(v.max, 0) > 0 ? num(v.max) : steps.find((s) => s >= val * 1.15 && s >= 5) || nice(val * 1.2);
  const cx = 120, cy = 132, Rr = 86;
  let b = R(cx - 70, cy + 60, 140, 26, "#94a3b8", "#475569", 2, 6) + R(cx - 80, 14, 160, 14, "#cbd5e1", "#475569", 2, 5) + R(cx - 8, 28, 16, 18, "#94a3b8", "#475569", 1.5);
  b += C(cx, cy, Rr + 10, "#e2e8f0", "#475569", 3) + C(cx, cy, Rr, "#ffffff", "#94a3b8", 1);
  const A0 = 225, SW = 270;
  const ang = (x) => (A0 - (x / max) * SW) * Math.PI / 180;
  const majors = 10;
  for (let i = 0; i <= majors * 5; i++) {
    const x = (i / (majors * 5)) * max, big = i % 5 === 0, a = ang(x), r1 = Rr - (big ? 14 : 7);
    b += L(cx + r1 * Math.cos(a), cy - r1 * Math.sin(a), cx + (Rr - 2) * Math.cos(a), cy - (Rr - 2) * Math.sin(a), "#1f2937", big ? 2 : 1);
    if (big && (i / 5) % 2 === 0) b += `<text x="${r2(cx + (Rr - 28) * Math.cos(a))}" y="${r2(cy - (Rr - 28) * Math.sin(a))}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#1f2937">${esc(fmtN(x))}</text>`;
  }
  const a = ang(Math.min(val, max));
  b += L(cx, cy, cx + (Rr - 12) * Math.cos(a), cy - (Rr - 12) * Math.sin(a), "#dc2626", 3.5) + C(cx, cy, 6, "#1f2937");
  b += `<text x="${cx}" y="${cy + 34}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="#1f2937">${esc(unit)}</text>`;
  return svg(240, 222, b, `Scale showing ${fmtN(val)} ${unit}`, 260);
};
R_.thermometer = (v) => {
  const unit = str(v.unit) || "°C", F = /F/.test(unit);
  let val = num(v.value), min = num(v.min, F ? 0 : -20), max = num(v.max, F ? 120 : 50);
  if (max <= min) max = min + 10;
  if (val < min) min = Math.floor(val / 10) * 10;
  if (val > max) max = Math.ceil(val / 10) * 10;
  const top = 34, bot = 256, x = 70, Y = (t) => bot - (t - min) / (max - min) * (bot - top);
  const major = nice((max - min) / 8), minor = major / (major % 5 === 0 || major === 1 ? 5 : 2);
  let b = R(x - 12, top - 10, 24, bot - top + 20, "#f8fafc", "#64748b", 2, 12);
  for (let t = Math.ceil(min / minor) * minor, c = 0; t <= max + 1e-9 && c < 200; t += minor, c++) {
    const tt = Math.round(t / minor) * minor, isMajor = Math.abs(tt / major - Math.round(tt / major)) < 1e-6;
    b += L(x + 12, Y(tt), x + 12 + (isMajor ? 14 : 7), Y(tt), "var(--text)", isMajor ? 1.8 : 1);
    if (isMajor) b += T(x + 32, Y(tt), fmtN(tt), { size: 12, anchor: "start" });
  }
  b += R(x - 5, Y(clampN(val, min, max)), 10, bot - Y(clampN(val, min, max)) + 10, "#ef4444", "none", 0, 3) + C(x, bot + 22, 18, "#ef4444", "#64748b", 2);
  b += T(x + 22, top - 22, unit, { size: 13, bold: true, anchor: "start" });
  return svg(150, 290, b, `Thermometer showing ${fmtN(val)} ${unit}`, 170);
};
R_.cup = (v) => {
  const unit = str(v.unit) || "mL";
  let max = num(v.max, 0) > 0 ? num(v.max) : nice(Math.max(1, num(v.value)) * 1.25);
  const val = clampN(num(v.value), 0, max);
  const top = 30, bot = 240, x0 = 50, x1 = 170, Y = (q) => bot - (q / max) * (bot - top - 10);
  const step = nice(max / 5), minor = step / 2;
  let b = "";
  b += PATH(`M${x0} ${top}L${x0 + 6} ${bot}Q${x0 + 8} ${bot + 10} ${x0 + 18} ${bot + 10}H${x1 - 18}Q${x1 - 8} ${bot + 10} ${x1 - 6} ${bot}L${x1} ${top}`, "rgba(186,230,253,.25)", "#64748b", 2.5);
  const ly = Y(val);
  const lx0 = x0 + 6 * ((ly - top) / (bot - top)), lx1 = x1 - 6 * ((ly - top) / (bot - top));
  if (val > 0) b += PATH(`M${r2(lx0)} ${r2(ly)}L${x0 + 6} ${bot}Q${x0 + 8} ${bot + 10} ${x0 + 18} ${bot + 10}H${x1 - 18}Q${x1 - 8} ${bot + 10} ${x1 - 6} ${bot}L${r2(lx1)} ${r2(ly)}Z`, "#38bdf8", "none", 0, ' fill-opacity=".75"');
  b += PATH(`M${x1} ${top + 20}q24 4 24 30t-22 34`, "none", "#64748b", 5);
  for (let q = minor, c = 0; q <= max + 1e-9 && c < 100; q += minor, c++) {
    const big = Math.abs(q / step - Math.round(q / step)) < 1e-6;
    b += L(x0 + 6, Y(q), x0 + 6 + (big ? 30 : 16), Y(q), "var(--text)", big ? 2 : 1);
    if (big) b += T(x0 + 42, Y(q), q + step > max + 1e-9 ? `${fmtN(q)} ${unit}` : fmtN(q), { size: 11, anchor: "start", halo: true });
  }
  return svg(220, 262, b, `Measuring cup filled to ${fmtN(val)} ${unit} (marked up to ${fmtN(max)} ${unit})`, 230);
};

/* ----------------------------------------------------------------- tree */
R_.tree = (v) => {
  let levels = arr(v.levels).map((l) => arr(l).map(str)).filter((l) => l.length);
  let truncated = false;
  while (levels.length > 1 && levels.reduce((p, l) => p * l.length, 1) > 48) { levels = levels.slice(0, -1); truncated = true; }
  if (!levels.length) return svg(80, 40, C(20, 20, 5, "var(--text)"), "Empty tree diagram", 80);
  const leaves = levels.reduce((p, l) => p * l.length, 1);
  const rowH = Math.max(18, Math.min(34, 420 / leaves)), colW = 110, W = 30 + levels.length * colW + 40, H = leaves * rowH + 16;
  const font = Math.min(14, rowH * 0.62);
  let leafI = 0;
  // returns { y, svg } for the subtree under a node at column `depth` (children are levels[depth])
  const pw = (k) => plain(k).length * font * 0.6 + 14;
  function sub(depth) {
    const kids = [];
    for (const k of levels[depth]) {
      const cx = 30 + (depth + 1) * colW;
      let cy, inner = () => "";
      if (depth === levels.length - 1) cy = 8 + (leafI++ + 0.5) * rowH;
      else { const s0 = leafI; const r = sub(depth + 1); inner = r.draw(cx, pw(k)); cy = 8 + ((s0 + leafI) / 2) * rowH; }
      kids.push({ k, cx, cy, inner });
    }
    return { draw: (px, ppw) => (py) => kids.map((c) => L(px + ppw / 2, py, c.cx - pw(c.k) / 2, c.cy, "var(--muted)", 1.6) + c.inner(c.cy) + T(c.cx, c.cy, c.k, { size: font, bold: true, halo: true })).join("") };
  }
  const root = sub(0);
  const rootY = 8 + (leaves / 2) * rowH;
  let b = root.draw(30, 10)(rootY) + C(30, rootY, 5, "var(--text)");
  if (truncated) b += T(W - 10, H - 8, "…", { size: 16, anchor: "end" });
  return svg(W, H, b, `Tree diagram: ${levels.map((l) => l.join(" or ")).join(", then ")}${truncated ? " (more stages not shown)" : ""}`, Math.min(W, 520));
};

/* ---------------------------------------------------------------- graph */
R_.graph = (v) => {
  const nodes = arr(v.nodes).map(str).slice(0, 16), n = nodes.length;
  const cx = 180, cy = 150, Rr = n <= 2 ? 90 : 118, NR = 17;
  const pos = {};
  nodes.forEach((nm, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1); pos[nm] = [cx + Rr * Math.cos(a), cy + Rr * Math.sin(a)]; });
  let b = "", w = "";
  const seen = new Set();
  for (const e of arr(v.edges)) {
    if (!Array.isArray(e)) continue;
    const p = pos[str(e[0])], q = pos[str(e[1])];
    if (!p || !q || p === q) continue;
    const key = [str(e[0]), str(e[1])].sort().join("|");
    const dup = seen.has(key); seen.add(key);
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const off = dup && v.directed ? 6 : 0;
    const a = [p[0] + ux * NR - uy * off, p[1] + uy * NR + ux * off], c = [q[0] - ux * (NR + 2) - uy * off, q[1] - uy * (NR + 2) + ux * off];
    b += v.directed ? arrow(a[0], a[1], c[0], c[1], "var(--muted)", 2.2, 11) : L(a[0], a[1], c[0], c[1], "var(--muted)", 2.2);
    if (e[2] != null && e[2] !== "") {
      const mx = (p[0] + q[0]) / 2 - uy * (off + 2), my = (p[1] + q[1]) / 2 + ux * (off + 2), t = str(e[2]);
      w += R(mx - 5 - t.length * 4, my - 10, 10 + t.length * 8, 20, "var(--panel)", "var(--line)", 1, 5) + T(mx, my, t, { size: 13, bold: true, fill: "#c2410c" });
    }
  }
  for (const nm of nodes) { const [x, y] = pos[nm]; b += C(x, y, NR, "var(--accent)", "var(--panel)", 2.5) + T(x, y + 0.5, nm, { size: 14, bold: true, fill: "#ffffff" }); }
  const ed = arr(v.edges).filter(Array.isArray).map((e) => `${str(e[0])}${v.directed ? " to " : "–"}${str(e[1])}${e[2] != null && e[2] !== "" ? " (" + str(e[2]) + ")" : ""}`);
  return svg(360, 300, b + w, `${v.directed ? "Directed graph" : "Graph"} with ${plural(n, "vertex", "vertices")} ${nodes.join(", ")}; edges ${ed.join(", ") || "none"}`, 400);
};

/* ----------------------------------------------------------- unit circle */
const SPECIAL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const EXACT = { 0: ["1", "0"], 30: ["√3/2", "1/2"], 45: ["√2/2", "√2/2"], 60: ["1/2", "√3/2"], 90: ["0", "1"] };
R_.unitcircle = (v) => {
  const cx = 180, cy = 170, Rr = 120, show = str(v.show) || (v.angle != null ? "point" : "all");
  let b = L(cx - Rr - 30, cy, cx + Rr + 30, cy, "var(--muted)", 1.5) + L(cx, cy + Rr + 30, cx, cy - Rr - 30, "var(--muted)", 1.5);
  b += C(cx, cy, Rr, "none", "var(--accent)", 2.5);
  b += T(cx + Rr + 36, cy, "x", { size: 13, italic: true, anchor: "start" }) + T(cx, cy - Rr - 38, "y", { size: 13, italic: true });
  if (show === "all") {
    for (const d of SPECIAL) {
      const a = d * Math.PI / 180, px = cx + Rr * Math.cos(a), py = cy - Rr * Math.sin(a);
      b += L(cx, cy, px, py, "var(--line)", 1) + C(px, py, 4.5, "var(--accent)");
      b += T(cx + (Rr + 22) * Math.cos(a), cy - (Rr + 20) * Math.sin(a), `${d}°`, { size: 11, fill: "var(--muted)", halo: true });
      if (EXACT[d] && d % 90) b += T(px + 8, py - 12, `(${EXACT[d][0]}, ${EXACT[d][1]})`, { size: 11, anchor: "start", halo: true, bold: true });
    }
    b += T(cx + Rr + 6, cy + 14, "(1, 0)", { size: 11, anchor: "start" }) + T(cx + 8, cy - Rr - 14, "(0, 1)", { size: 11, anchor: "start" });
  }
  const ang = num(v.angle, NaN);
  if (isNum(ang)) {
    const a = ang * Math.PI / 180, px = cx + Rr * Math.cos(a), py = cy - Rr * Math.sin(a);
    b += L(cx, cy, px, py, "#ea580c", 3) + L(px, py, px, cy, "#ea580c", 1.5, ' stroke-dasharray="4 4"');
    const sweep = clampN(ang, -720, 720);
    b += PATH(arcD(cx, cy, 30, 0, Math.abs(sweep) >= 360 ? Math.sign(sweep) * 359.9 : sweep), "none", "#ea580c", 2);
    const mid = (Math.abs(sweep) >= 360 ? 45 : sweep / 2) * Math.PI / 180;
    b += T(cx + 50 * Math.cos(mid), cy - 50 * Math.sin(mid), `${fmtN(ang)}°`, { size: 13, bold: true, fill: "#c2410c", halo: true });
    b += C(px, py, 6.5, "#ea580c", "var(--panel)", 2);
  }
  b += C(cx, cy, 3.5, "var(--text)");
  return svg(360, 340, b, `Unit circle${isNum(ang) ? ` with the terminal side of ${fmtN(ang)}° marked` : ""}${show === "all" ? ", special angles labelled" : ""}`, 400);
};

/* ===================================================================== API */
const CUSTOM = Object.create(null);
export const VISUAL_TYPES = Object.freeze(Object.keys(R_));
export function registerVisuals(map) {
  if (!map || typeof map !== "object") return;
  for (const [k, fn] of Object.entries(map)) if (typeof fn === "function") CUSTOM[k] = fn;
}
function placeholder(t) {
  return svg(160, 60, R(3, 3, 154, 54, "var(--panel-2)", "var(--line)", 1.5, 10, ' stroke-dasharray="5 4"') + T(80, 30, "picture", { size: 13, fill: "var(--muted)" }), `Picture (${str(t) || "unknown"})`, 160);
}
export function renderVisual(v, opts = {}) {
  if (!v || typeof v !== "object") return placeholder("none");
  const t = str(v.type);
  const fn = R_[t] || CUSTOM[t];
  if (!fn) { if (opts.strict) throw new Error("unknown visual type " + t); return placeholder(t); }
  let out;
  try { out = fn(v, opts); } catch (e) { if (opts.strict) throw e; return placeholder(t); }
  if (typeof out !== "string" || !/^\s*</.test(out)) { if (opts.strict) throw new Error("visual " + t + " returned nothing"); return placeholder(t); }
  if (fn !== R_.table && /NaN|="undefined"|Infinity/.test(out)) { if (opts.strict) throw new Error(`visual ${t} produced NaN/undefined`); return placeholder(t); }
  return out;
}
export { plain as visualPlainText };
