// Social studies custom visuals: pure functions returning SVG strings. Colours use CSS variables
// (with fallbacks) or bright fills that read on light and dark themes.
import { esc } from "./util.js";
import { STATES } from "./banks-geo.js";

const T = "var(--text, #222)", M = "var(--muted, #777)", LN = "var(--line, #bbb)", P = "var(--panel, #fff)", A = "var(--accent, #2563eb)";
const svg = (w, h, body, label = "map") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px" role="img" aria-label="${esc(label)}" font-family="system-ui, sans-serif">${body}</svg>`;
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 12}" fill="${o.fill || T}" text-anchor="${o.anchor || "middle"}"${o.weight ? ` font-weight="${o.weight}"` : ""} dominant-baseline="middle">${esc(s)}</text>`;
const COLS = "ABCDEFGH";

function compassRose(cx, cy, r, o = {}) {
  const pts = [["N", 0], ["NE", 45], ["E", 90], ["SE", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]];
  const hl = o.highlight ? { north: "N", northeast: "NE", east: "E", southeast: "SE", south: "S", southwest: "SW", west: "W", northwest: "NW" }[o.highlight] : null;
  let s = `<circle cx="${cx}" cy="${cy}" r="${r * 0.25}" fill="${P}" stroke="${LN}"/>`;
  for (const [lab, deg] of pts) {
    const main = lab.length === 1;
    if (!main && !o.eight) continue;
    const rad = ((deg - 90) * Math.PI) / 180, len = main ? r : r * 0.7;
    const x = cx + Math.cos(rad) * len, y = cy + Math.sin(rad) * len;
    const on = hl === lab;
    s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${on ? "#f59e0b" : main ? T : M}" stroke-width="${on ? 5 : main ? 2.5 : 1.5}" stroke-linecap="round"/>`;
    if (on) s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#f59e0b"/>`;
    const lx = cx + Math.cos(rad) * (len + (main ? 11 : 12)), ly = cy + Math.sin(rad) * (len + (main ? 11 : 12));
    if (!(o.hideLabels && !main) && !(o.hideLabels && on)) s += txt(lx.toFixed(1), ly.toFixed(1), lab, { size: main ? 12 : 10, weight: main ? "bold" : null, fill: main ? T : M });
  }
  return s;
}

export const VISUALS = {
  "social-gridmap"(v) {
    v = { rows: 4, cols: 4, ...v };
    const cs = 52, ox = v.coords ? 26 : 10, oy = v.coords ? 24 : 10;
    const w = ox + v.cols * cs, h = oy + v.rows * cs;
    const side = v.compass || v.legend || v.scale ? 130 : 0;
    let s = `<rect x="${ox}" y="${oy}" width="${v.cols * cs}" height="${v.rows * cs}" fill="#86efac" fill-opacity="0.25" stroke="${LN}"/>`;
    for (let i = 1; i < v.cols; i++) s += `<line x1="${ox + i * cs}" y1="${oy}" x2="${ox + i * cs}" y2="${h}" stroke="${LN}" stroke-dasharray="3 3"/>`;
    for (let j = 1; j < v.rows; j++) s += `<line x1="${ox}" y1="${oy + j * cs}" x2="${w}" y2="${oy + j * cs}" stroke="${LN}" stroke-dasharray="3 3"/>`;
    if (v.coords) {
      for (let i = 0; i < v.cols; i++) s += txt(ox + i * cs + cs / 2, 12, COLS[i], { weight: "bold" });
      for (let j = 0; j < v.rows; j++) s += txt(12, oy + j * cs + cs / 2, String(j + 1), { weight: "bold" });
    }
    for (const p of v.places || []) {
      const x = ox + p.c * cs + cs / 2, y = oy + p.r * cs + cs / 2;
      s += txt(x, p.label ? y - 7 : y, p.icon || "●", { size: p.label ? 20 : 24 });
      if (p.label) s += txt(x, y + 15, p.label, { size: 9, weight: "bold" });
    }
    let sy = 10;
    const sx = w + 15;
    if (v.compass) { s += compassRose(sx + 50, sy + 42, 28); sy += 92; }
    if (v.scale) {
      const len = v.scale.cells * cs > 110 ? 110 : v.scale.cells * cs;
      s += `<rect x="${sx}" y="${sy + 8}" width="${len}" height="6" fill="${T}"/>` + txt(sx + len / 2, sy + 26, "Scale: " + v.scale.label, { size: 10 });
      s += txt(sx + len / 2, sy, `${v.scale.cells} square${v.scale.cells > 1 ? "s" : ""}`, { size: 9, fill: M });
      sy += 44;
    }
    if (v.legend) {
      s += `<rect x="${sx - 4}" y="${sy}" width="118" height="${22 + v.legend.length * 22}" fill="${P}" stroke="${LN}" rx="6"/>` + txt(sx + 55, sy + 12, "Map key", { size: 11, weight: "bold" });
      v.legend.forEach((l, i) => { s += txt(sx + 12, sy + 32 + i * 22, l.icon, { size: 16 }) + txt(sx + 30, sy + 32 + i * 22, l.label, { size: 11, anchor: "start" }); });
      sy += 30 + v.legend.length * 22;
    }
    return svg(w + side, Math.max(h + 10, sy + 10), s, "grid map");
  },

  "social-compass"(v) {
    return svg(200, 200, compassRose(100, 100, 70, { eight: true, highlight: v.highlight, hideLabels: v.hideLabels }), "compass rose");
  },

  "social-timeline"(v) {
    const ev = v.events || [];
    const ys = ev.map((e) => e.year);
    let lo = v.start != null ? v.start : ys.length ? Math.min(...ys) : 0, hi = v.end != null ? v.end : ys.length ? Math.max(...ys) : 100;
    if (!(hi > lo)) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.1;
    lo -= pad; hi += pad;
    const W = 520, X = (y) => 30 + ((y - lo) / (hi - lo)) * (W - 60);
    let s = `<line x1="20" y1="60" x2="${W - 20}" y2="60" stroke="${T}" stroke-width="3"/><polygon points="${W - 20},54 ${W - 8},60 ${W - 20},66" fill="${T}"/>`;
    if (lo < 0 && hi > 0) s += `<line x1="${X(0)}" y1="48" x2="${X(0)}" y2="72" stroke="${M}" stroke-dasharray="3 2"/>` + txt(X(0), 84, "BCE | CE", { size: 9, fill: M });
    ev.forEach((e, i) => {
      const x = X(e.year), up = i % 2 === 0;
      s += `<circle cx="${x}" cy="60" r="6" fill="${A}"/><line x1="${x}" y1="60" x2="${x}" y2="${up ? 36 : 84}" stroke="${A}"/>`;
      s += txt(x, up ? 26 : 96, e.label, { size: 11, weight: "bold" });
    });
    return svg(W, 110, s, "timeline");
  },

  "social-usgrid"(v) {
    const cs = 40, g = 3;
    const RC = { Northeast: "#60a5fa", Midwest: "#34d399", South: "#fbbf24", West: "#f472b6" };
    const ZC = { "-5": "#60a5fa", "-6": "#34d399", "-7": "#fbbf24", "-8": "#f472b6", "-9": "#a78bfa", "-10": "#fb923c" };
    // Approximate main time zone for each state (standard time; many states are split).
    const ZONE = { AK: -9, HI: -10, WA: -8, OR: -8, CA: -8, NV: -8, ID: -7, MT: -7, WY: -7, UT: -7, CO: -7, AZ: -7, NM: -7, ND: -6, SD: -6, NE: -6, KS: -6, OK: -6, TX: -6,
      MN: -6, IA: -6, MO: -6, AR: -6, LA: -6, WI: -6, IL: -6, MS: -6, AL: -6, TN: -6 };
    let s = "";
    for (const st of STATES) {
      const x = st.col * (cs + g) + 4, y = st.row * (cs + g) + 4;
      const on = v.highlight === st.abbr;
      let fill = P, op = 1;
      if (v.regions) { fill = RC[st.region]; op = 0.55; }
      if (v.zones) { fill = ZC[String(ZONE[st.abbr] || -5)]; op = 0.6; }
      if (on) { fill = "#ef4444"; op = 1; }
      s += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" rx="4" fill="${fill}" fill-opacity="${op}" stroke="${on ? "#991b1b" : LN}" stroke-width="${on ? 3 : 1}"/>`;
      s += txt(x + cs / 2, y + cs / 2, st.abbr, { size: 12, weight: "bold", fill: on ? "#fff" : T });
    }
    let ly = 8 * (cs + g) + 12;
    if (v.regions) Object.entries(RC).forEach(([k, c], i) => { s += `<rect x="${4 + i * 115}" y="${ly}" width="14" height="14" fill="${c}" fill-opacity="0.7"/>` + txt(22 + i * 115, ly + 7, k, { size: 11, anchor: "start" }); });
    if (v.zones) ["Eastern -5", "Central -6", "Mountain -7", "Pacific -8", "Alaska -9", "Hawaii -10"].forEach((k, i) => {
      const off = k.split(" ")[1];
      s += `<rect x="${4 + (i % 3) * 150}" y="${ly + Math.floor(i / 3) * 20}" width="14" height="14" fill="${ZC[off]}" fill-opacity="0.7"/>` + txt(22 + (i % 3) * 150, ly + 7 + Math.floor(i / 3) * 20, k.split(" ")[0] + " (main zone)", { size: 11, anchor: "start" });
    });
    return svg(11 * (cs + g) + 8, ly + (v.zones ? 44 : v.regions ? 24 : 0), s, "tile map of the United States");
  },

  "social-world"(v) {
    const W = 540, H = 270, X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H;
    const poly = (pts) => pts.map(([lo, la]) => `${X(lo).toFixed(1)},${Y(la).toFixed(1)}`).join(" ");
    let s = `<rect width="${W}" height="${H}" fill="#38bdf8" fill-opacity="0.28" rx="8"/>`;
    for (const [name, shapes] of Object.entries(WORLD)) {
      const on = v.kind !== "ocean" && v.highlight === name;
      for (const sh of shapes) s += `<polygon points="${poly(sh)}" fill="${on ? "#f97316" : "#a3a380"}" fill-opacity="${on ? 1 : 0.85}" stroke="${on ? "#7c2d12" : LN}" stroke-width="${on ? 2 : 1}"/>`;
      if (v.numbers && v.numbers[name] != null) {
        const [lo, la] = LABEL_AT[name];
        s += `<circle cx="${X(lo)}" cy="${Y(la)}" r="11" fill="${P}" stroke="${T}"/>` + txt(X(lo), Y(la), String(v.numbers[name]), { size: 12, weight: "bold" });
      }
    }
    for (const [name, [lo, la]] of Object.entries(OCEAN_AT)) {
      if (v.kind === "ocean") {
        if (v.highlight === name) s += txt(X(lo), Y(la), "★", { size: 26, fill: "#f59e0b" });
      } else if (!v.numbers) s += txt(X(lo), Y(la), name, { size: 10, fill: "#0c4a6e" });
    }
    return svg(W, H, s, "world map");
  },

  "social-latlong"(v) {
    const W = 460, H = 300, lats = v.lats || [], lons = v.lons || [];
    const latMin = Math.min(...lats, -10), latMax = Math.max(...lats, 10);
    const lonMin = lons.length ? Math.min(...lons) : -180, lonMax = lons.length ? Math.max(...lons) : 180;
    const pad = 40;
    const X = (lo) => pad + ((lo - lonMin) / ((lonMax - lonMin) || 1)) * (W - pad * 1.6);
    const Y = (la) => 20 + ((latMax - la) / ((latMax - latMin) || 1)) * (H - 50);
    let s = `<rect x="${pad}" y="20" width="${W - pad * 1.6}" height="${H - 50}" fill="#38bdf8" fill-opacity="0.15" stroke="${LN}"/>`;
    if (v.zones) {
      const band = (a, b, c) => `<rect x="${pad}" y="${Y(Math.min(b, latMax))}" width="${W - pad * 1.6}" height="${Math.max(0, Y(Math.max(a, latMin)) - Y(Math.min(b, latMax)))}" fill="${c}" fill-opacity="0.25"/>`;
      s += band(-23.5, 23.5, "#f97316") + band(23.5, 66.5, "#22c55e") + band(-66.5, -23.5, "#22c55e") + band(66.5, 90, "#60a5fa") + band(-90, -66.5, "#60a5fa");
      s += txt(W - 18, Y(0), "tropical", { size: 9, anchor: "end", fill: M }) + txt(W - 18, Y(45), "temperate", { size: 9, anchor: "end", fill: M }) + txt(W - 18, Y(-45), "temperate", { size: 9, anchor: "end", fill: M });
      for (const l of [23.5, -23.5]) s += `<line x1="${pad}" y1="${Y(l)}" x2="${W - pad * 0.6}" y2="${Y(l)}" stroke="#f97316" stroke-dasharray="4 3"/>`;
      if (v.mark != null) s += `<circle cx="${(pad + W - pad * 0.6) / 2}" cy="${Y(v.mark)}" r="7" fill="#ef4444"/>`;
    }
    for (const la of lats) {
      const y = Y(la);
      s += `<line x1="${pad}" y1="${y}" x2="${W - pad * 0.6}" y2="${y}" stroke="${la === 0 ? T : LN}" stroke-width="${la === 0 ? 2 : 1}"/>`;
      s += txt(pad - 6, y, la === 0 ? "0°" : `${Math.abs(la)}°${la > 0 ? "N" : "S"}`, { size: 10, anchor: "end" });
    }
    for (const lo of lons) {
      const x = X(lo);
      s += `<line x1="${x}" y1="20" x2="${x}" y2="${H - 30}" stroke="${lo === 0 ? T : LN}" stroke-width="${lo === 0 ? 2 : 1}"/>`;
      s += txt(x, H - 18, lo === 0 ? "0°" : `${Math.abs(lo)}°${lo > 0 ? "E" : "W"}`, { size: 10 });
    }
    for (const p of v.points || []) s += `<circle cx="${X(p.lon)}" cy="${Y(p.lat)}" r="6" fill="#ef4444" stroke="#fff"/>` + txt(X(p.lon) + 11, Y(p.lat) - 9, p.label, { size: 13, weight: "bold" });
    return svg(W, H, s, "latitude and longitude grid");
  },

  "social-supplydemand"(v) {
    const W = 300, H = 240, ox = 40, oy = 210;
    const line = (x1, y1, x2, y2, c, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="3"${dash ? ' stroke-dasharray="6 4"' : ""}/>`;
    let s = `<line x1="${ox}" y1="20" x2="${ox}" y2="${oy}" stroke="${T}" stroke-width="2"/><line x1="${ox}" y1="${oy}" x2="${W - 10}" y2="${oy}" stroke="${T}" stroke-width="2"/>`;
    s += txt(16, 115, "Price", { size: 11 }) + txt((ox + W) / 2, oy + 18, "Quantity", { size: 11 });
    s += line(70, 40, 250, 190, "#3b82f6") + txt(258, 194, "D", { weight: "bold", fill: "#3b82f6" });
    s += line(70, 190, 250, 40, "#ef4444") + txt(258, 36, "S", { weight: "bold", fill: "#ef4444" });
    for (const sh of v.shifts || []) {
      const dx = 40 * sh.dir;
      if (sh.curve === "D") s += line(70 + dx, 40, 250 + dx, 190, "#3b82f6", true) + txt(258 + dx, 180, "D₂", { size: 11, fill: "#3b82f6" });
      else s += line(70 + dx, 190, 250 + dx, 40, "#ef4444", true) + txt(258 + dx, 50, "S₂", { size: 11, fill: "#ef4444" });
    }
    s += `<circle cx="160" cy="115" r="5" fill="${T}"/>`;
    return svg(W, H, s, "supply and demand graph");
  },

  "social-pyramid"(v) {
    v = { groups: [], male: [], female: [], ...v };
    const W = 420, rowH = 26, n = v.groups.length, H = n * rowH + 50, mid = W / 2, k = 9;
    let s = txt(mid - 80, 12, "Male (%)", { size: 11, weight: "bold" }) + txt(mid + 80, 12, "Female (%)", { size: 11, weight: "bold" });
    v.groups.forEach((g, i) => {
      const y = 24 + (n - 1 - i) * rowH;
      const m = v.male[i] * k, f = v.female[i] * k;
      s += `<rect x="${mid - 24 - m}" y="${y}" width="${m}" height="${rowH - 4}" fill="#60a5fa"/><rect x="${mid + 24}" y="${y}" width="${f}" height="${rowH - 4}" fill="#f472b6"/>`;
      s += txt(mid, y + rowH / 2 - 2, g, { size: 10 }) + txt(mid - 30 - m, y + rowH / 2 - 2, String(v.male[i]), { size: 10, anchor: "end" }) + txt(mid + 30 + f, y + rowH / 2 - 2, String(v.female[i]), { size: 10, anchor: "start" });
    });
    return svg(W, H, s, "population pyramid");
  },
};

// Rough, original stylised continent outlines (longitude, latitude).
const WORLD = {
  "North America": [[[-168, 66], [-150, 71], [-120, 71], [-95, 73], [-80, 68], [-62, 60], [-55, 50], [-66, 44], [-76, 36], [-81, 30], [-80, 25], [-84, 30], [-90, 29], [-97, 26], [-97, 21], [-90, 21], [-87, 15], [-83, 9], [-78, 8], [-85, 12], [-92, 15], [-105, 20], [-110, 24], [-115, 30], [-118, 34], [-124, 40], [-124, 48], [-133, 55], [-150, 60], [-165, 60]],
    [[-55, 60], [-42, 60], [-20, 70], [-18, 80], [-40, 83], [-60, 80], [-70, 76], [-55, 70]]],
  "South America": [[[-80, 8], [-72, 12], [-62, 11], [-50, 2], [-35, -5], [-39, -15], [-48, -26], [-58, -36], [-65, -42], [-68, -53], [-74, -50], [-74, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 1]]],
  Europe: [[[-10, 36], [-9, 43], [-2, 44], [-5, 48], [0, 50], [5, 53], [8, 57], [5, 62], [12, 66], [20, 70], [30, 71], [45, 68], [60, 68], [60, 55], [50, 47], [40, 45], [30, 46], [28, 41], [22, 37], [15, 40], [12, 44], [8, 44], [3, 42], [-2, 37]],
    [[-6, 50], [2, 51], [0, 54], [-3, 58], [-6, 57]]],
  Africa: [[[-17, 15], [-17, 21], [-10, 30], [-6, 36], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 12], [50, 2], [40, -5], [40, -15], [35, -24], [32, -29], [20, -35], [18, -30], [12, -17], [13, -6], [9, 4], [0, 5], [-8, 4], [-14, 10]],
    [[44, -25], [47, -25], [50, -15], [48, -13]]],
  Asia: [[[30, 46], [40, 45], [50, 47], [60, 55], [60, 68], [80, 73], [100, 77], [120, 73], [140, 72], [160, 70], [179, 68], [179, 64], [165, 60], [160, 55], [142, 50], [140, 40], [130, 35], [122, 30], [120, 22], [108, 20], [106, 10], [100, 13], [103, 1], [98, 8], [92, 20], [88, 22], [80, 10], [77, 8], [72, 20], [67, 25], [57, 25], [52, 16], [43, 13], [39, 21], [35, 28], [35, 33], [36, 36], [27, 37], [26, 41]],
    [[130, 31], [135, 34], [140, 36], [142, 40], [141, 45], [139, 42], [135, 35]], [[95, 5], [105, -6], [115, -8], [118, -3], [110, 1], [100, 2]]],
  Australia: [[[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -25], [150, -37], [141, -38], [135, -35], [131, -31], [115, -34], [114, -26]], [[167, -46], [174, -41], [178, -38], [173, -35], [172, -41]]],
  Antarctica: [[[-179, -72], [-120, -74], [-60, -64], [-30, -77], [0, -70], [60, -67], [120, -66], [179, -72], [179, -89], [-179, -89]]],
};
const LABEL_AT = { "North America": [-100, 48], "South America": [-60, -15], Europe: [20, 52], Africa: [20, 5], Asia: [95, 50], Australia: [134, -25], Antarctica: [0, -80] };
const OCEAN_AT = { Pacific: [-140, 0], Atlantic: [-35, 15], Indian: [78, -25], Arctic: [0, 84], Southern: [60, -58] };
