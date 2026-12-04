// Seasons: Earth's tilted axis as it orbits the Sun. Computes daylight hours and noon Sun height at
// any latitude and date (simple geometric model), with solstices, equinoxes and a no-tilt experiment.
const ID = "seasons";
const P = "sim-seasons-";

/* ------------------------------------------------------------------ model (pure) */
const TILT = 23.44;
const RAD = Math.PI / 180;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const model = {
  TILT,
  // Sun's declination (latitude where it is overhead at noon), degrees. Day N = 1..365 (1 = 1 Jan).
  // Standard approximation (includes the small effect of Earth's slightly oval orbit): about 0 at the
  // equinoxes (~day 80 and ~day 266) and +tilt at the June solstice (~day 172).
  declination(N, tilt = TILT) {
    const w = 2 * Math.PI / 365.24;
    return -Math.asin(Math.sin(tilt * RAD) * Math.cos(w * (N + 10) + 2 * 0.0167 * Math.sin(w * (N - 2)))) / RAD;
  },
  // hours of daylight: centre of the Sun above the horizon (ignores refraction and the Sun's width)
  daylight(lat, decl) {
    const phi = Math.max(-89.99, Math.min(89.99, lat)) * RAD;
    const x = -Math.tan(phi) * Math.tan(decl * RAD);
    if (x <= -1) return 24;
    if (x >= 1) return 0;
    return 24 / Math.PI * Math.acos(x);
  },
  daylightOn: (lat, N, tilt = TILT) => model.daylight(lat, model.declination(N, tilt)),
  // height of the Sun above the horizon at local noon, degrees (negative = below the horizon all day)
  noonAltitude: (lat, decl) => 90 - Math.abs(lat - decl),
  // noon sunlight intensity on flat ground compared with the Sun straight overhead
  intensity: (alt) => Math.max(0, Math.sin(alt * RAD)),
  dateLabel(N) { let n = Math.round(N); for (let m = 0; m < 12; m++) { if (n <= MDAYS[m]) return `${MONTHS[m]} ${n}`; n -= MDAYS[m]; } return "Dec 31"; },
  monthOf(N) { let n = Math.round(N); for (let m = 0; m < 12; m++) { if (n <= MDAYS[m]) return m; n -= MDAYS[m]; } return 11; },
  // astronomical season for a hemisphere
  season(lat, N) {
    const north = N >= 80 && N < 172 ? "spring" : N >= 172 && N < 266 ? "summer" : N >= 266 && N < 355 ? "autumn" : "winter";
    if (lat >= 0) return north;
    return { spring: "autumn", summer: "winter", autumn: "spring", winter: "summer" }[north];
  },
  KEY_DAYS: { "March equinox": 80, "June solstice": 172, "September equinox": 266, "December solstice": 355 },
};

/* ------------------------------------------------------------------ UI kit (DOM only inside mount) */
let UID = 0;
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
function themeColors(el) {
  const cs = getComputedStyle(el); const g = (n, f) => cs.getPropertyValue(n).trim() || f;
  return { text: g("--text", "#1f2937"), muted: g("--muted", "#6b7280"), panel: g("--panel", "#ffffff"), panel2: g("--panel-2", "#f1f5f9"), line: g("--line", "#cbd5e1"), accent: g("--accent", "#0284c7") };
}
function makeCanvas(parent, heightFor, label) {
  const c = h("canvas", { role: "img", "aria-label": label }); parent.append(c);
  const s = { c, g: c.getContext("2d"), w: 0, h: 0, draw: null, ro: null };
  s.fit = () => {
    const w = Math.round(c.clientWidth || parent.clientWidth || 320); if (!w) return;
    const hh = Math.round(heightFor(w)); const d = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === s.w && hh === s.h && c.width === Math.round(w * d)) return;
    s.w = w; s.h = hh; c.style.height = hh + "px"; c.width = Math.round(w * d); c.height = Math.round(hh * d);
    s.g.setTransform(d, 0, 0, d, 0, 0); if (s.draw) s.draw();
  };
  // refit only when the width changes, one frame later (avoids ResizeObserver feedback loops)
  if (typeof ResizeObserver !== "undefined") { s.ro = new ResizeObserver(() => { if (Math.round(c.clientWidth || parent.clientWidth) !== s.w && !s.pend) { s.pend = requestAnimationFrame(() => { s.pend = 0; s.fit(); }); } }); s.ro.observe(parent); }
  s.fit();
  return s;
}
function makeLoop(tick) {
  let raf = 0, last = 0, on = false;
  const frame = (t) => { raf = 0; if (!on) return; const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; tick(dt); if (on && !document.hidden) raf = requestAnimationFrame(frame); };
  const vis = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", vis);
  return {
    start() { if (on) return; on = true; last = 0; if (!document.hidden) raf = requestAnimationFrame(frame); },
    stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    get running() { return on; },
    destroy() { this.stop(); document.removeEventListener("visibilitychange", vis); },
  };
}
function btn(text, onclick, attrs = {}) { return h("button", { type: "button", class: P + "btn", onclick, ...attrs }, text); }
function seg(label, opts, value, onchange) {
  const bs = opts.map((o) => h("button", { type: "button", class: P + "btn", "aria-pressed": String(o.v === value), onclick: () => { set(o.v); onchange(o.v); } }, o.t));
  function set(v) { bs.forEach((b, i) => b.setAttribute("aria-pressed", String(opts[i].v === v))); }
  return { el: h("div", { class: P + "seg", role: "group", "aria-label": label }, h("span", { class: P + "lab" }, label), h("div", { class: P + "btns" }, bs)), set };
}
function slider(label, min, max, step, value, fmt, oninput) {
  const id = P + "r" + (++UID);
  const out = h("output", { class: P + "val", for: id });
  const inp = h("input", { type: "range", id, min, max, step, value });
  const set = (v) => { inp.value = v; out.textContent = fmt(+inp.value); };
  inp.addEventListener("input", () => { out.textContent = fmt(+inp.value); oninput(+inp.value); });
  set(value);
  return { el: h("div", { class: P + "field" }, h("label", { for: id, class: P + "lab" }, label), out, inp), inp, set };
}
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); }
function stat(label) { const b = h("b", null, "–"); return { el: h("div", { class: P + "stat" }, h("span", null, label), b), set: (t) => { b.textContent = t; } }; }
const BASE_CSS = `
.${P}wrap{display:grid;gap:12px;color:var(--text);max-width:1200px;margin:0 auto}
.${P}stage{position:relative;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.${P}stage canvas{display:block;width:100%;touch-action:none}
.${P}controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 16px;align-items:end}
.${P}field{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.9rem}
.${P}field input[type=range]{grid-column:1/-1;width:100%;min-height:34px;accent-color:var(--accent);margin:0}
.${P}val{font-variant-numeric:tabular-nums;font-weight:600}
.${P}lab{font-size:.85rem;color:var(--muted)}
.${P}seg{display:grid;gap:4px}
.${P}btns{display:flex;flex-wrap:wrap;gap:6px}
.${P}btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;font-size:.92rem;cursor:pointer}
.${P}btn:hover{border-color:var(--accent)}
.${P}btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.${P}btn:focus-visible,.${P}wrap input:focus-visible,.${P}wrap canvas:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}read{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}
.${P}stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
.${P}stat span{display:block;font-size:.75rem;color:var(--muted)}
.${P}stat b{font-size:1.02rem;font-variant-numeric:tabular-nums}
.${P}card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;line-height:1.45}
.${P}card h3{margin:0 0 4px;font-size:1.05rem}
.${P}note{font-size:.82rem;color:var(--muted);margin:0}
`;
function mc(r, q, right, wrongs, hints, steps, data) {
  const opts = [right]; for (const w of wrongs) if (!opts.includes(w) && opts.length < 4) opts.push(w);
  const order = r.shuffle(opts.map((_, i) => i));
  return { q, a: { kind: "choice", index: order.indexOf(0) }, choices: order.map((i) => opts[i]), hints, steps, data };
}
const fmt = (n, d = 2) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : (+n.toFixed(d)).toString());

/* ------------------------------------------------------------------ simulation */
const CSS = BASE_CSS;
const latLabel = (v) => (Math.abs(v) < 0.05 ? "0° (equator)" : `${Math.abs(v).toFixed(1)}° ${v > 0 ? "N" : "S"}`);
const hm = (hrs) => { const t = Math.round(hrs * 60); return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, "0")} min`; };

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { day: 172, lat: 45, tilt: TILT, playing: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const decl = () => model.declination(S.day, S.tilt);
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const heights = (W) => (W >= 700 ? [Math.min(W / 2 * 0.72, 340), Math.min(W / 2 * 0.62, 300)] : [W * 0.56, W * 0.6, W * 0.52, W * 0.44]);
  const cv = makeCanvas(stage, (W) => heights(W).reduce((a, b) => a + b, 0), "Earth orbiting the Sun with its tilted axis, Earth's day and night, a graph of daylight over the year and the noon Sun height");

  const daySl = slider("Date", 1, 365, 1, S.day, (v) => model.dateLabel(v), (v) => { S.day = v; update(); changed(); });
  const latSl = slider("Latitude", -90, 90, 0.5, S.lat, latLabel, (v) => { S.lat = v; update(); changed(); });
  const tiltSl = slider("Axis tilt", 0, 45, 0.1, S.tilt, (v) => v.toFixed(1) + "°", (v) => { S.tilt = v; update(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Step 10 days" : "Play year", () => {
    if (ctx.reducedMotion) { setDay(S.day + 10); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); playBtn.textContent = S.playing ? "Pause" : "Play year"; playBtn.setAttribute("aria-pressed", String(S.playing));
  });
  const keyBtns = Object.entries(model.KEY_DAYS).map(([n, d]) => btn(n.replace("September", "Sep").replace("December", "Dec"), () => { setDay(d); changed(); }));
  const latBtns = [["Equator", 0], ["45° N", 45], ["Arctic Circle", 66.6], ["Tropic of Capricorn", -23.4], ["45° S", -45]].map(([t, v]) => btn(t, () => { S.lat = v; latSl.set(v); update(); changed(); }));
  const resetBtn = btn("Reset", () => { S.tilt = TILT; tiltSl.set(TILT); S.lat = 45; latSl.set(45); setDay(172); changed(); });

  const sDate = stat("Date"), sDay = stat("Daylight"), sAlt = stat("Noon Sun height"), sSeason = stat("Season here"), sDecl = stat("Sun overhead at noon");
  const msg = h("p", { class: P + "card", "aria-live": "polite" });
  wrap.append(h("div", { class: P + "read" }, sDate.el, sDay.el, sAlt.el, sSeason.el, sDecl.el), stage, msg,
    h("div", { class: P + "controls" }, daySl.el, latSl.el, tiltSl.el),
    h("div", { class: P + "btns" }, playBtn, ...keyBtns, resetBtn),
    h("div", { class: P + "btns", role: "group", "aria-label": "Latitude shortcuts" }, ...latBtns),
    h("p", { class: P + "note" }, "Simplified model: the orbit is drawn as a circle, and daylight measured to the centre of the Sun without the bending of light by the air (real days are a few minutes longer). Sizes and distances are not to scale."));
  root.append(wrap);

  function setDay(d) { S.day = ((Math.round(d) - 1) % 365 + 365) % 365 + 1; daySl.set(S.day); update(); }

  function panels() {
    const W = cv.w, hs = heights(W);
    if (W >= 700) { const w2 = W / 2; return [{ x: 0, y: 0, w: w2, h: hs[0] }, { x: w2, y: 0, w: w2, h: hs[0] }, { x: 0, y: hs[0], w: w2, h: hs[1] }, { x: w2, y: hs[0], w: w2, h: hs[1] }]; }
    let y = 0; return hs.map((hh) => { const p = { x: 0, y, w: W, h: hh }; y += hh; return p; });
  }
  function drawEarth(g, x, y, r, tiltToward, sunDir) {
    // sunDir: -1 = sunlight from the left, +1 from the right; tiltToward: axis angle (deg) from vertical, + = top leans right
    g.fillStyle = "#18263f"; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3b82f6"; g.beginPath(); g.arc(x, y, r, sunDir < 0 ? Math.PI / 2 : -Math.PI / 2, sunDir < 0 ? Math.PI * 1.5 : Math.PI / 2); g.fill();
    const a = tiltToward * RAD, dx = Math.sin(a), dy = -Math.cos(a);
    g.strokeStyle = "#f8fafc"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - dx * r * 1.4, y - dy * r * 1.4); g.lineTo(x + dx * r * 1.4, y + dy * r * 1.4); g.stroke();
    g.fillStyle = "#f8fafc"; g.font = "11px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("N", x + dx * r * 1.65, y + dy * r * 1.65 + 4);
    return { dx, dy };
  }
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    const col = themeColors(root), [A, B, C, D] = panels(), d = decl();
    g.clearRect(0, 0, W, H);
    // A: orbit view
    g.fillStyle = "#0a0f1f"; g.fillRect(A.x, A.y, A.w, A.h);
    const cx = A.x + A.w / 2, cy = A.y + A.h / 2 + 6, Rx = A.w * 0.36, Ry = A.h * 0.28;
    g.strokeStyle = "rgba(255,255,255,.22)"; g.beginPath(); g.ellipse(cx, cy, Rx, Ry, 0, 0, Math.PI * 2); g.stroke();
    const sg = g.createRadialGradient(cx, cy, 2, cx, cy, 26); sg.addColorStop(0, "#fff7c2"); sg.addColorStop(0.5, "#ffc533"); sg.addColorStop(1, "rgba(255,180,0,0)");
    g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, 26, 0, Math.PI * 2); g.fill();
    g.font = "11px system-ui, sans-serif"; g.textAlign = "center"; g.fillStyle = "rgba(229,231,235,.75)";
    const marks = [[172, "Jun solstice"], [266, "Sep equinox"], [355, "Dec solstice"], [80, "Mar equinox"]];
    for (const [n, t] of marks) { const a = Math.PI + 2 * Math.PI * (n - 172) / 365; const x = cx + Rx * Math.cos(a), y = cy - Ry * Math.sin(a); g.fillText(t, Math.min(A.x + A.w - 36, Math.max(A.x + 36, x)), y + (Math.sin(a) > 0.5 ? -16 : Math.sin(a) < -0.5 ? 24 : -14)); }
    const ang = Math.PI + 2 * Math.PI * (S.day - 172) / 365;
    const ex = cx + Rx * Math.cos(ang), ey = cy - Ry * Math.sin(ang), er = Math.max(9, A.w * 0.035);
    // Earth: lit side faces the Sun (approximate as left/right half)
    drawEarth(g, ex, ey, er, S.tilt, ex > cx ? -1 : 1);
    g.fillStyle = "#e5e7eb"; g.textAlign = "left"; g.font = "12px system-ui, sans-serif"; g.fillText("Orbit (axis always points the same way)", A.x + 8, A.y + 16);
    // B: side view, sunlight from the left, axis leaning toward the Sun by the declination
    g.fillStyle = "#0a0f1f"; g.fillRect(B.x, B.y, B.w, B.h);
    const bx = B.x + B.w * 0.56, by = B.y + B.h / 2 + 4, br = Math.min(B.w, B.h) * 0.32;
    g.strokeStyle = "rgba(255,214,90,.35)"; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(B.x + 8, by + i * br * 0.32); g.lineTo(bx - br * 1.15, by + i * br * 0.32); g.stroke(); }
    const ax = drawEarth(g, bx, by, br, -d, -1);
    // latitude circle seen edge-on: a line perpendicular to the axis
    const px = -ax.dy, py = ax.dx; // perpendicular direction
    const s = Math.sin(S.lat * RAD), c = Math.cos(S.lat * RAD);
    const mx = bx + ax.dx * br * s, my = by + ax.dy * br * s;
    const x1 = mx - px * br * c, y1 = my - py * br * c, x2 = mx + px * br * c, y2 = my + py * br * c;
    g.lineWidth = 3; g.strokeStyle = "#475569"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    // daylight part: left of the terminator (x < bx)
    const lx = Math.min(x1, x2), rx = Math.max(x1, x2);
    if (lx < bx) { const t1 = 0, t2 = Math.min(1, (bx - lx) / Math.max(1e-6, rx - lx)); const ly = x1 < x2 ? [y1, y2] : [y2, y1]; g.strokeStyle = "#facc15"; g.beginPath(); g.moveTo(lx, ly[0]); g.lineTo(lx + (rx - lx) * t2, ly[0] + (ly[1] - ly[0]) * t2); g.stroke(); void t1; }
    g.fillStyle = "#f472b6"; g.beginPath(); g.arc(x1 < x2 ? x1 : x2, x1 < x2 ? y1 : y2, 4, 0, Math.PI * 2); g.fill();
    g.lineWidth = 1; g.fillStyle = "#e5e7eb"; g.textAlign = "left"; g.font = "12px system-ui, sans-serif";
    g.fillText(`Side view on ${model.dateLabel(S.day)}`, B.x + 8, B.y + 16);
    g.fillStyle = "#facc15"; g.fillText(`yellow = your latitude in daylight`, B.x + 8, B.y + B.h - 10);
    // C: graph of daylight over the year
    g.fillStyle = col.panel; g.fillRect(C.x, C.y, C.w, C.h);
    const gl = C.x + 38, gr = C.x + C.w - 12, gt = C.y + 24, gb = C.y + C.h - 26;
    g.strokeStyle = col.line; g.fillStyle = col.muted; g.font = "11px system-ui, sans-serif"; g.textAlign = "right";
    for (const hr of [0, 6, 12, 18, 24]) { const y = gb - (gb - gt) * hr / 24; g.beginPath(); g.moveTo(gl, y); g.lineTo(gr, y); g.stroke(); g.fillText(hr + " h", gl - 4, y + 4); }
    g.textAlign = "center";
    for (let m = 0; m < 12; m += 2) { let n = 1; for (let k = 0; k < m; k++) n += MDAYS[k]; g.fillText(MONTHS[m], gl + (gr - gl) * (n - 1) / 364, gb + 14); }
    g.strokeStyle = "#f59e0b"; g.lineWidth = 2.5; g.beginPath();
    for (let n = 1; n <= 365; n += 2) { const y = gb - (gb - gt) * model.daylightOn(S.lat, n, S.tilt) / 24, x = gl + (gr - gl) * (n - 1) / 364; n === 1 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    const mxg = gl + (gr - gl) * (S.day - 1) / 364, myg = gb - (gb - gt) * model.daylightOn(S.lat, S.day, S.tilt) / 24;
    g.strokeStyle = col.accent; g.lineWidth = 1; g.beginPath(); g.moveTo(mxg, gt); g.lineTo(mxg, gb); g.stroke();
    g.fillStyle = col.accent; g.beginPath(); g.arc(mxg, myg, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = col.text; g.textAlign = "left"; g.font = "12px system-ui, sans-serif"; g.fillText(`Daylight through the year at ${latLabel(S.lat)}`, C.x + 8, C.y + 15);
    // D: noon Sun height
    const alt = model.noonAltitude(S.lat, d);
    const sky = g.createLinearGradient(0, D.y, 0, D.y + D.h); sky.addColorStop(0, alt > 0 ? "#7cc4f5" : "#1e293b"); sky.addColorStop(1, alt > 0 ? "#cfe9fb" : "#334155");
    g.fillStyle = sky; g.fillRect(D.x, D.y, D.w, D.h);
    const gy = D.y + D.h - 26, ox = D.x + D.w / 2;
    g.fillStyle = "#4d9f45"; g.fillRect(D.x, gy, D.w, 26);
    const rr = Math.min(D.w * 0.4, D.h - 44);
    g.strokeStyle = "rgba(15,23,42,.35)"; g.setLineDash([4, 4]); g.beginPath(); g.arc(ox, gy, rr, Math.PI, 0); g.stroke(); g.setLineDash([]);
    const shown = Math.max(-5, alt), sa = shown * RAD;
    // Sun on the side of the equator (southern sky for northern observers)
    const side = S.lat >= d ? -1 : 1;
    const sx = ox + side * rr * Math.cos(sa), sy = gy - rr * Math.sin(sa);
    g.strokeStyle = "rgba(250,204,21,.9)"; g.lineWidth = 2; g.beginPath(); g.moveTo(ox, gy); g.lineTo(sx, sy); g.stroke();
    g.fillStyle = "#facc15"; g.beginPath(); g.arc(sx, sy, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1f2937"; g.fillRect(ox - 2, gy - 22, 4, 22); g.beginPath(); g.arc(ox, gy - 26, 5, 0, Math.PI * 2); g.fill();
    g.font = "12px system-ui, sans-serif"; g.textAlign = "left"; g.fillStyle = "#0f172a";
    g.fillText(alt > 0 ? `Noon Sun: ${alt.toFixed(1)}° high (${side < 0 ? "toward the south" : "toward the north"})` : "The Sun stays below the horizon all day", D.x + 8, D.y + 16);
    g.fillText(`Sunlight strength on flat ground: ${Math.round(model.intensity(alt) * 100)}% of overhead`, D.x + 8, D.y + 32);
    g.lineWidth = 1;
  }
  function update() {
    const d = decl(), hrs = model.daylight(S.lat, d), alt = model.noonAltitude(S.lat, d);
    sDate.set(model.dateLabel(S.day)); sDay.set(hm(hrs)); sAlt.set(alt > 0 ? alt.toFixed(1) + "°" : "below horizon");
    sSeason.set(S.tilt < 0.5 ? "none (no tilt)" : Math.abs(S.lat) < S.tilt ? model.season(S.lat, S.day) + " (tropics)" : model.season(S.lat, S.day));
    sDecl.set(latLabel(d));
    let t;
    if (S.tilt < 0.5) t = "With no tilt the Sun is always overhead at the equator: every place gets the same daylight and Sun height all year, so there are no seasons.";
    else if (hrs >= 23.99) t = "Midnight Sun! This far toward the pole, tilted toward the Sun, the Sun never sets.";
    else if (hrs <= 0.01) t = "Polar night: the Sun never rises today at this latitude.";
    else if (Math.abs(d) < 0.4) t = "Equinox: the Sun is overhead at the equator, and every latitude gets about 12 hours of daylight.";
    else t = `Your hemisphere is tilted ${(d > 0) === (S.lat >= 0) ? "toward" : "away from"} the Sun: ${(d > 0) === (S.lat >= 0) ? "longer days and a higher, stronger noon Sun" : "shorter days and a lower, weaker noon Sun"}. The opposite hemisphere has the opposite season.`;
    msg.textContent = t;
    draw();
  }
  const loop = makeLoop((dt) => { S.day += dt * 25; if (S.day > 365.5) S.day -= 365; daySl.set(Math.round(S.day)); const keep = S.day; S.day = Math.round(S.day); update(); S.day = keep; if (Math.random() < 0.1) changed(); });
  cv.draw = draw;
  update();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const day = Math.round(S.day), d = model.declination(day, S.tilt); return { day, date: model.dateLabel(day), lat: S.lat, tilt: S.tilt, declination: d, daylight: model.daylight(S.lat, d), noonAltitude: model.noonAltitude(S.lat, d), season: model.season(S.lat, day) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const N = r.int(1, 365);
      return { q: `About how many hours of daylight does a town on the **equator** get on ${model.dateLabel(N)}?`, a: { kind: "num", value: 12, tol: 0.3 }, unit: "hours", data: { lat: 0, N },
        hints: ["The equator is always cut exactly in half by the line between day and night.", "So day and night are equal there all year."], steps: ["At the equator daylight stays at about 12 hours every day of the year."] }; },
    () => { const lat = 5 * r.int(2, 12);
      return { q: `On an equinox the Sun is directly overhead at the equator at noon. How high above the horizon (in degrees) is the noon Sun at latitude ${lat}° N?`, a: { kind: "num", value: 90 - lat, tol: 0.01 }, unit: "°", data: { lat },
        hints: ["Overhead is 90°.", "Each degree of latitude away from where the Sun is overhead lowers it by one degree."], steps: [`Noon height $= 90^{\\circ} - ${lat}^{\\circ} = ${90 - lat}^{\\circ}$.`] }; },
    () => { const lat = 5 * r.int(6, 12), ans = +(90 - lat + 23.4).toFixed(1);
      return { q: `On the June solstice the noon Sun is overhead at 23.4° N. How high is the noon Sun at ${lat}° N?`, a: { kind: "num", value: ans, tol: 0.15 }, unit: "°", data: { lat, decl: 23.4 },
        hints: ["Noon height = 90° − (distance in latitude from where the Sun is overhead).", `The distance is ${lat}° − 23.4°.`], steps: [`Distance $= ${lat} - 23.4 = ${(lat - 23.4).toFixed(1)}^{\\circ}$.`, `Noon height $= 90 - ${(lat - 23.4).toFixed(1)} = ${ans}^{\\circ}$.`] }; },
    () => { const hrs = r.int(13, 17);
      return { q: `A city at 50° N has ${hrs} hours of daylight today. About how many hours of daylight does a city at 50° **S** get on the same day?`, a: { kind: "num", value: 24 - hrs, tol: 0.2 }, unit: "hours", data: { hrs },
        hints: ["The hemispheres have opposite seasons.", "Daylight in the north and south at the same latitude add up to 24 hours."], steps: [`$24 - ${hrs} = ${24 - hrs}$ hours.`] }; },
    () => { const m = r.pick([[6, "July", "winter"], [0, "January", "summer"], [3, "April", "autumn"], [9, "October", "spring"]]);
      return mc(r, `What season is it in Australia (southern hemisphere) in ${m[1]}?`, m[2], ["summer", "winter", "spring", "autumn"].filter((x) => x !== m[2]),
        ["The southern hemisphere has the opposite season to the northern one.", `What season is it in Europe or North America in ${m[1]}?`], [`In ${m[1]} the north has ${{ summer: "winter", winter: "summer", spring: "autumn", autumn: "spring" }[m[2]]}, so Australia has ${m[2]}.`], { month: m[1] }); },
    () => mc(r, "What causes Earth's seasons?", "The tilt of Earth's axis as Earth orbits the Sun", ["Earth getting much closer to the Sun in summer", "The Moon blocking sunlight in winter", "The Sun burning hotter in summer"],
      ["Remember: when it is summer in the north, it is winter in the south.", "If distance caused seasons, both hemispheres would have summer together."],
      ["Earth's tilted axis points the same way all year. For half the orbit one hemisphere leans toward the Sun (longer days, higher Sun: summer) and then the other does. Earth is actually closest to the Sun in early January."], { kind: "cause" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Reasons for the seasons", area: "science", category: "space",
  grades: ["2", "3", "4", "5", "6", "7", "8", "9"], icon: "🌞",
  desc: "Tilt Earth's axis, pick a latitude and date, and see how daylight hours and the noon Sun change.",
  lesson: `# Why we have seasons

Earth's axis is tilted about **23.4°** and keeps pointing the same way in space (toward the North Star) all year. As Earth orbits the Sun, first the northern half and then the southern half leans toward the Sun.

The half leaning toward the Sun gets **longer days** and a **higher noon Sun**. High sunlight is concentrated on a smaller patch of ground, so it heats it more: that is summer. The other half has short days and low, spread-out sunlight: winter.

**Solstices** (around 21 June and 21 December) are the days of greatest lean. **Equinoxes** (around 20 March and 22 September) are when neither half leans toward the Sun and day and night are about 12 hours everywhere.

It is **not** about distance: Earth is closest to the Sun in early January, during northern winter!

**Try it:** set the tilt to 0° and play a year. Then try 45° and see the extremes.`,
  mount,
  challenges: [
    { text: "Find the day with the **most daylight at 45° N**.", check: (s) => Math.abs(s.lat - 45) <= 1 && Math.abs(s.day - 172) <= 3 && s.tilt > 20, hint: "Set latitude to 45° N, then move the date to where the daylight graph peaks." },
    { text: "At the **Arctic Circle** (about 66.6° N), find a day with **24 hours** of daylight.", check: (s) => s.lat >= 66 && s.lat <= 67.5 && s.daylight >= 23.95, hint: "Use the Arctic Circle button, then go to the June solstice." },
    { text: "Show an **equinox**: about 12 hours of daylight at a latitude of 30° or more.", check: (s) => Math.abs(s.lat) >= 30 && Math.abs(s.daylight - 12) < 0.1 && s.tilt > 20, hint: "Try the March or September equinox buttons." },
    { text: "Make the noon Sun **directly overhead** somewhere **south** of the equator.", check: (s) => s.noonAltitude >= 89.5 && s.lat < -1, hint: "Try the Tropic of Capricorn on the December solstice." },
    { text: "Remove Earth's tilt and see the seasons disappear.", check: (s) => s.tilt < 0.5, hint: "Drag the axis tilt slider to 0°." },
  ],
  quiz,
};
