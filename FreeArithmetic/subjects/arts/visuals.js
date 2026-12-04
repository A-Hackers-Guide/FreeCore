// Art & music custom visuals: pure functions returning SVG strings (no DOM, no font glyphs for
// musical symbols: clefs, notes, rests and accidentals are drawn as paths).
// Types: arts-staff, arts-rhythm, arts-keyboard, arts-wheel, arts-swatch.

const LETTERS = "CDEFGAB";
const NAT = [0, 2, 4, 5, 7, 9, 11];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
const r1 = (x) => Math.round(x * 10) / 10;
function parseNote(s) {
  const m = /^([A-G])(##|bb|#|b)?(-?\d+)?$/.exec(String(s || ""));
  if (!m) return null;
  return { l: LETTERS.indexOf(m[1]), a: { "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0, o: m[3] === undefined ? 4 : Number(m[3]) };
}
const svgOpen = (w, h, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(w)} ${r1(h)}" width="${r1(w)}" height="${r1(h)}" role="img" aria-label="${esc(label)}" style="max-width:100%;height:auto">`;

/* ------------------------------------------------------------ glyph paths */
function trebleClef(x, top) {
  // top = y of the top staff line; spacing 10 (G line at top + 30)
  const T = top;
  return `<path d="M${x + 10} ${T + 56} C${x + 4} ${T + 58} ${x + 1} ${T + 50} ${x + 7} ${T + 48} M${x + 10} ${T + 56} L${x + 12} ${T - 10} C${x + 22} ${T - 4} ${x + 20} ${T + 8} ${x + 8} ${T + 20} C${x - 2} ${T + 30} ${x + 1} ${T + 44} ${x + 13} ${T + 43} C${x + 23} ${T + 42} ${x + 23} ${T + 28} ${x + 13} ${T + 27} C${x + 6} ${T + 27} ${x + 5} ${T + 35} ${x + 11} ${T + 37}" fill="none" stroke="var(--text)" stroke-width="2.2" stroke-linecap="round"/>`;
}
function bassClef(x, top) {
  const T = top; // F line = top + 10
  return `<circle cx="${x + 5}" cy="${T + 10}" r="3.4" fill="var(--text)"/>` +
    `<path d="M${x + 4} ${T + 10} C${x + 3} ${T - 1} ${x + 19} ${T - 3} ${x + 21} ${T + 9} C${x + 23} ${T + 22} ${x + 12} ${T + 32} ${x + 2} ${T + 38}" fill="none" stroke="var(--text)" stroke-width="2.4" stroke-linecap="round"/>` +
    `<circle cx="${x + 27}" cy="${T + 5}" r="1.9" fill="var(--text)"/><circle cx="${x + 27}" cy="${T + 15}" r="1.9" fill="var(--text)"/>`;
}
function sharp(x, y, c = "var(--text)") {
  return `<g stroke="${c}" stroke-linecap="round"><line x1="${x - 2}" y1="${y - 9}" x2="${x - 2}" y2="${y + 9}" stroke-width="1.2"/><line x1="${x + 2}" y1="${y - 10}" x2="${x + 2}" y2="${y + 8}" stroke-width="1.2"/>` +
    `<line x1="${x - 5}" y1="${y - 2}" x2="${x + 5}" y2="${y - 5}" stroke-width="2.6"/><line x1="${x - 5}" y1="${y + 5}" x2="${x + 5}" y2="${y + 2}" stroke-width="2.6"/></g>`;
}
function flat(x, y, c = "var(--text)") {
  return `<path d="M${x - 3} ${y - 13} L${x - 3} ${y + 5} C${x + 6} ${y} ${x + 6} ${y - 6} ${x - 3} ${y - 2}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>`;
}
function natural(x, y, c = "var(--text)") {
  return `<g stroke="${c}" stroke-linecap="round"><line x1="${x - 3}" y1="${y - 10}" x2="${x - 3}" y2="${y + 4}" stroke-width="1.3"/><line x1="${x + 3}" y1="${y - 4}" x2="${x + 3}" y2="${y + 10}" stroke-width="1.3"/>` +
    `<line x1="${x - 3}" y1="${y - 2}" x2="${x + 3}" y2="${y - 4}" stroke-width="2.4"/><line x1="${x - 3}" y1="${y + 4}" x2="${x + 3}" y2="${y + 2}" stroke-width="2.4"/></g>`;
}
function accidental(a, x, y, c) {
  if (a === 1) return sharp(x, y, c);
  if (a === -1) return flat(x, y, c);
  if (a === 2) return `<g stroke="${c || "var(--text)"}" stroke-width="2" stroke-linecap="round"><line x1="${x - 4}" y1="${y - 4}" x2="${x + 4}" y2="${y + 4}"/><line x1="${x - 4}" y1="${y + 4}" x2="${x + 4}" y2="${y - 4}"/></g>`;
  if (a === -2) return flat(x - 4, y, c) + flat(x + 4, y, c);
  if (a === "n") return natural(x, y, c);
  return "";
}
const head = (x, y, filled, c = "var(--text)") => `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="4" transform="rotate(-20 ${x} ${y})" fill="${filled ? c : "none"}" stroke="${c}" stroke-width="${filled ? 1 : 1.8}"/>`;

/* ------------------------------------------------------------ staff */
const SHARP_POS = { treble: ["F5", "C5", "G5", "D5", "A4", "E5", "B4"], bass: ["F3", "C3", "G3", "D3", "A2", "E3", "B2"] };
const FLAT_POS = { treble: ["B4", "E5", "A4", "D5", "G4", "C5", "F4"], bass: ["B2", "E3", "A2", "D3", "G2", "C3", "F2"] };
const BOTTOM_STEP = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 };
function staff(v = {}) {
  const clef = v.clef === "bass" ? "bass" : "treble";
  const sp = 10;
  const groups = (Array.isArray(v.notes) ? v.notes : []).map((g) => (Array.isArray(g) ? g : [g]).map(parseNote).filter(Boolean)).filter((g) => g.length);
  const posOf = (n) => n.o * 7 + n.l - BOTTOM_STEP[clef];
  let minPos = 0, maxPos = 8;
  for (const g of groups) for (const n of g) { minPos = Math.min(minPos, posOf(n)); maxPos = Math.max(maxPos, posOf(n)); }
  const top = 22 + Math.max(0, (maxPos - 8)) * 5;
  const bottomY = top + 4 * sp;
  const H = bottomY + 26 + Math.max(0, -minPos) * 5;
  const ks = Math.max(-7, Math.min(7, Math.round(num(v.keySig))));
  let x0 = clef === "bass" ? 50 : 44;
  const kx = x0;
  x0 += Math.abs(ks) * 10 + (ks ? 6 : 0);
  const time = Array.isArray(v.time) && v.time.length === 2 ? v.time : null;
  const tx = x0;
  if (time) x0 += 26;
  const gap = groups.length > 6 ? 34 : 44;
  const W = Math.max(150, x0 + 20 + groups.length * gap + 20);
  const yOf = (pos) => bottomY - pos * 5;
  let s = svgOpen(W, H, `${clef} clef staff${groups.length ? " with notes" : ""}`);
  for (let i = 0; i < 5; i++) s += `<line x1="6" y1="${top + i * sp}" x2="${W - 6}" y2="${top + i * sp}" stroke="var(--text)" stroke-width="1.1"/>`;
  s += `<line x1="6" y1="${top}" x2="6" y2="${bottomY}" stroke="var(--text)" stroke-width="1.1"/>`;
  s += clef === "bass" ? bassClef(12, top) : trebleClef(12, top);
  if (ks) {
    const list = (ks > 0 ? SHARP_POS : FLAT_POS)[clef].slice(0, Math.abs(ks));
    list.forEach((nn, i) => { const n = parseNote(nn); s += accidental(ks > 0 ? 1 : -1, kx + 4 + i * 10, yOf(posOf(n))); });
  }
  if (time) {
    s += `<text x="${tx + 9}" y="${top + 17}" text-anchor="middle" font-size="19" font-weight="700" font-family="Georgia, serif" fill="var(--text)">${esc(time[0])}</text>`;
    s += `<text x="${tx + 9}" y="${top + 37}" text-anchor="middle" font-size="19" font-weight="700" font-family="Georgia, serif" fill="var(--text)">${esc(time[1])}</text>`;
  }
  groups.forEach((g, gi) => {
    const x = x0 + 20 + gi * gap;
    const poss = g.map(posOf);
    // ledger lines
    const lo = Math.min(...poss), hi = Math.max(...poss);
    for (let p = -2; p >= lo; p -= 2) s += `<line x1="${x - 10}" y1="${yOf(p)}" x2="${x + 10}" y2="${yOf(p)}" stroke="var(--text)" stroke-width="1.1"/>`;
    for (let p = 10; p <= hi; p += 2) s += `<line x1="${x - 10}" y1="${yOf(p)}" x2="${x + 10}" y2="${yOf(p)}" stroke="var(--text)" stroke-width="1.1"/>`;
    const color = v.color || "var(--text)";
    const sorted = g.map((n, i) => ({ n, p: poss[i] })).sort((a, b) => a.p - b.p);
    sorted.forEach(({ n, p }, i) => {
      const shift = i > 0 && p - sorted[i - 1].p === 1 ? 11 : 0;
      s += head(x + shift, yOf(p), true, color);
      if (n.a) s += accidental(n.a, x - 13 - (g.length > 1 ? (i % 2) * 9 : 0), yOf(p), color);
    });
    const avg = (lo + hi) / 2;
    const upStem = avg < 4;
    s += upStem ? `<line x1="${x + 5}" y1="${yOf(lo) - 1}" x2="${x + 5}" y2="${yOf(hi) - 32}" stroke="${color}" stroke-width="1.3"/>`
      : `<line x1="${x - 5}" y1="${yOf(hi) + 1}" x2="${x - 5}" y2="${yOf(lo) + 32}" stroke="${color}" stroke-width="1.3"/>`;
    if (Array.isArray(v.labels) && v.labels[gi] != null) s += `<text x="${x}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(v.labels[gi])}</text>`;
  });
  if (v.bar !== false && groups.length) s += `<line x1="${W - 6}" y1="${top}" x2="${W - 6}" y2="${bottomY}" stroke="var(--text)" stroke-width="1.1"/>`;
  return s + "</svg>";
}

/* ------------------------------------------------------------ rhythm */
const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
function noteShape(it, x, y, c) {
  // y = line through note heads; stem up
  let s = "";
  const filled = it.v !== "w" && it.v !== "h";
  s += head(x, y, filled, c);
  if (it.v !== "w") s += `<line x1="${x + 5}" y1="${y - 1}" x2="${x + 5}" y2="${y - 34}" stroke="${c}" stroke-width="1.4"/>`;
  const flags = it.v === "e" ? 1 : it.v === "s" ? 2 : 0;
  for (let f = 0; f < flags; f++) s += `<path d="M${x + 5} ${y - 34 + f * 7} C${x + 12} ${y - 28 + f * 7} ${x + 15} ${y - 22 + f * 7} ${x + 12} ${y - 15 + f * 7}" fill="none" stroke="${c}" stroke-width="2"/>`;
  return s;
}
function restShape(it, x, y, c) {
  // y = middle line
  if (it.v === "w") return `<rect x="${x - 7}" y="${y}" width="14" height="5" fill="${c}"/>`;
  if (it.v === "h") return `<rect x="${x - 7}" y="${y - 5}" width="14" height="5" fill="${c}"/>`;
  if (it.v === "q") return `<path d="M${x - 3} ${y - 15} L${x + 4} ${y - 7} L${x - 2} ${y} L${x + 4} ${y + 7} C${x - 4} ${y + 4} ${x - 5} ${y + 11} ${x} ${y + 14}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
  const dots = it.v === "e" ? 1 : 2;
  let s = `<line x1="${x + 5}" y1="${y - 9}" x2="${x - 2}" y2="${y + 12}" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`;
  for (let d = 0; d < dots; d++) s += `<circle cx="${x - 2 + d * 2}" cy="${y - 7 + d * 7}" r="2.6" fill="${c}"/><path d="M${x - 2 + d * 2} ${y - 5 + d * 7} Q${x + 2} ${y - 3 + d * 7} ${x + 5 - d * 2} ${y - 9 + d * 7}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
  return s;
}
function rhythm(v = {}) {
  const items = (Array.isArray(v.items) ? v.items : []).filter((it) => it && (BEATS[it.v] !== undefined || it.v === "?"));
  const time = Array.isArray(v.time) && v.time.length === 2 ? v.time : null;
  const step = 46, x0 = time ? 50 : 22;
  const W = Math.max(120, x0 + items.length * step + 20);
  const H = 92, y = 58;
  let s = svgOpen(W, H, `rhythm of ${items.length} note${items.length === 1 ? "" : "s"}`);
  s += `<line x1="6" y1="${y}" x2="${W - 6}" y2="${y}" stroke="var(--line)" stroke-width="1.2"/>`;
  if (time) {
    s += `<text x="24" y="${y - 6}" text-anchor="middle" font-size="20" font-weight="700" font-family="Georgia, serif" fill="var(--text)">${esc(time[0])}</text>`;
    s += `<text x="24" y="${y + 18}" text-anchor="middle" font-size="20" font-weight="700" font-family="Georgia, serif" fill="var(--text)">${esc(time[1])}</text>`;
  }
  items.forEach((it, i) => {
    const x = x0 + i * step + 12;
    const c = "var(--text)";
    if (it.v === "?") {
      s += `<rect x="${x - 12}" y="${y - 30}" width="26" height="40" rx="5" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/><text x="${x + 1}" y="${y - 3}" text-anchor="middle" font-size="20" font-weight="700" fill="var(--accent)">?</text>`;
      return;
    }
    s += it.rest ? restShape(it, x, y, c) : noteShape(it, x, y, c);
    for (let d = 0; d < (it.dot | 0); d++) s += `<circle cx="${x + 11 + d * 6}" cy="${y - (it.rest ? 3 : 2)}" r="2.2" fill="${c}"/>`;
    if (it.tie && i < items.length - 1) s += `<path d="M${x + 3} ${y + 7} Q${x + step / 2} ${y + 22} ${x + step - 3} ${y + 7}" fill="none" stroke="${c}" stroke-width="1.6"/>`;
  });
  if (v.bar) s += `<line x1="${W - 8}" y1="${y - 26}" x2="${W - 8}" y2="${y + 22}" stroke="var(--text)" stroke-width="1.6"/>`;
  return s + "</svg>";
}

/* ------------------------------------------------------------ keyboard */
const BLACK = new Set([1, 3, 6, 8, 10]);
const PCN = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
function keyboard(v = {}) {
  const st = parseNote(v.start || "C4") || { l: 0, a: 0, o: 4 };
  const startMidi = 12 * (st.o + 1) + NAT[st.l];
  const octaves = Math.max(1, Math.min(4, Math.round(num(v.octaves, 2))));
  const end = startMidi + 12 * octaves; // include the final C
  const marks = new Map();
  for (const m of Array.isArray(v.marks) ? v.marks : []) {
    const mm = typeof m.midi === "number" ? m.midi : (() => { const n = parseNote(m.note); return n ? 12 * (n.o + 1) + NAT[n.l] + n.a : null; })();
    if (mm != null) marks.set(mm, m);
  }
  const ww = 24, wh = 110, bw = 15, bh = 68;
  const whites = [];
  for (let m = startMidi; m <= end; m++) if (!BLACK.has(((m % 12) + 12) % 12)) whites.push(m);
  const W = whites.length * ww + 4, H = wh + 8;
  let s = svgOpen(W, H, "piano keyboard");
  const xOfWhite = new Map(whites.map((m, i) => [m, 2 + i * ww]));
  for (const m of whites) {
    const x = xOfWhite.get(m), mk = marks.get(m);
    s += `<rect x="${x}" y="2" width="${ww}" height="${wh}" rx="3" fill="${mk ? mk.color || "var(--accent)" : "#fdfdfd"}" stroke="#555" stroke-width="1"/>`;
    const lab = mk ? mk.label : v.names ? PCN[m % 12] + (m % 12 === 0 ? Math.floor(m / 12) - 1 : "") : (m % 12 === 0 && v.cLabels !== false ? "C" + (Math.floor(m / 12) - 1) : "");
    if (lab !== undefined && lab !== "") s += `<text x="${x + ww / 2}" y="${wh - 8}" text-anchor="middle" font-size="${mk ? 13 : 10}" font-weight="${mk ? 700 : 400}" fill="${mk ? "#fff" : "#666"}">${esc(lab)}</text>`;
  }
  for (let m = startMidi; m < end; m++) {
    if (!BLACK.has(m % 12)) continue;
    const left = xOfWhite.get(m - 1);
    if (left === undefined) continue;
    const x = left + ww - bw / 2, mk = marks.get(m);
    s += `<rect x="${x}" y="2" width="${bw}" height="${bh}" rx="2" fill="${mk ? mk.color || "var(--accent)" : "#222"}" stroke="#111" stroke-width="1"/>`;
    if (mk && mk.label !== undefined && mk.label !== "") s += `<text x="${x + bw / 2}" y="${bh - 8}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${esc(mk.label)}</text>`;
  }
  return s + "</svg>";
}

/* ------------------------------------------------------------ colour wheel */
const WHEEL_HEX = ["#e53935", "#f4511e", "#fb8c00", "#ffb300", "#fdd835", "#9ccc65", "#43a047", "#00897b", "#1e88e5", "#5e35b1", "#8e24aa", "#c2185b"];
const WHEEL_NAMES = ["red", "red-orange", "orange", "yellow-orange", "yellow", "yellow-green", "green", "blue-green", "blue", "blue-violet", "violet", "red-violet"];
function wheel(v = {}) {
  const hl = new Set((Array.isArray(v.highlight) ? v.highlight : []).map((x) => ((Math.round(num(x)) % 12) + 12) % 12));
  const S = 240, c = S / 2, R = 96, r0 = 40;
  let s = svgOpen(S, S, "12-part colour wheel");
  for (let i = 0; i < 12; i++) {
    const a0 = ((i * 30 - 15 - 90) * Math.PI) / 180, a1 = ((i * 30 + 15 - 90) * Math.PI) / 180;
    const out = hl.has(i) ? 12 : 0, RR = R + out;
    const p = (rad, a) => `${r1(c + rad * Math.cos(a))} ${r1(c + rad * Math.sin(a))}`;
    s += `<path d="M${p(r0, a0)} L${p(RR, a0)} A${RR} ${RR} 0 0 1 ${p(RR, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)} Z" fill="${WHEEL_HEX[i]}" stroke="${hl.has(i) ? "var(--text)" : "var(--panel)"}" stroke-width="${hl.has(i) ? 3 : 1.5}"/>`;
    if (v.numbers) {
      const am = ((i * 30 - 90) * Math.PI) / 180;
      s += `<text x="${r1(c + (r0 + 28) * Math.cos(am))}" y="${r1(c + (r0 + 28) * Math.sin(am) + 4)}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${i}</text>`;
    }
    if (v.marks && v.marks[i] != null) {
      const am = ((i * 30 - 90) * Math.PI) / 180;
      s += `<text x="${r1(c + (r0 + 30) * Math.cos(am))}" y="${r1(c + (r0 + 30) * Math.sin(am) + 5)}" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">${esc(v.marks[i])}</text>`;
    }
  }
  return s + "</svg>";
}

/* ------------------------------------------------------------ swatches */
function swatches(v = {}) {
  const cols = (Array.isArray(v.colors) ? v.colors : []).filter((x) => /^#[0-9a-fA-F]{3,8}$/.test(String(x)) || /^[a-z]+$/i.test(String(x))).slice(0, 12);
  const labels = Array.isArray(v.labels) ? v.labels : [];
  const sz = cols.length > 5 ? 52 : 72, gap = 14;
  const hasLab = labels.some((l) => l != null && l !== "");
  const W = Math.max(sz + 12, cols.length * (sz + gap) - gap + 12), H = sz + 12 + (hasLab ? 22 : 0);
  let s = svgOpen(W, H, `colour swatch${cols.length === 1 ? "" : "es"}`);
  cols.forEach((col, i) => {
    const x = 6 + i * (sz + gap);
    s += `<rect x="${x}" y="6" width="${sz}" height="${sz}" rx="10" fill="${esc(col)}" stroke="var(--line)" stroke-width="2"/>`;
    if (labels[i] != null && labels[i] !== "") s += `<text x="${x + sz / 2}" y="${sz + 26}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--text)">${esc(labels[i])}</text>`;
  });
  return s + "</svg>";
}

export const VISUALS = {
  "arts-staff": staff,
  "arts-rhythm": rhythm,
  "arts-keyboard": keyboard,
  "arts-wheel": wheel,
  "arts-swatch": swatches,
};
export { WHEEL_NAMES };
