// Moon phases: top view of Sun–Earth–Moon plus the Moon as seen from Earth (northern hemisphere).
// Drag the Moon or animate the days; phase names, % lit, tides, rise time and eclipse alignment.
const ID = "moon-phases";
const P = "sim-moon-phases-";

/* ------------------------------------------------------------------ model (pure) */
const SYNODIC = 29.53; // days from one new moon to the next
const NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
const norm = (deg) => ((deg % 360) + 360) % 360;
export const model = {
  SYNODIC, NAMES, norm,
  // angle = elongation: how far round its orbit the Moon is from the Sun direction, seen from above
  // the north pole (0 = between Earth and Sun, 180 = opposite the Sun).
  phaseIndex: (deg) => Math.floor((norm(deg) + 22.5) / 45) % 8,
  phaseName: (deg) => NAMES[model.phaseIndex(deg)],
  illuminated: (deg) => (1 - Math.cos(norm(deg) * Math.PI / 180)) / 2,
  angleForDay: (day) => norm(360 * day / SYNODIC),
  dayForAngle: (deg) => norm(deg) / 360 * SYNODIC,
  waxing: (deg) => norm(deg) > 0 && norm(deg) < 180,
  // relative tidal range: Moon's tide 1, Sun's tide 0.46, adding in line (spring) or at right angles (neap)
  tideRange: (deg) => { const s = 0.46, t = 2 * norm(deg) * Math.PI / 180; return Math.sqrt(1 + s * s + 2 * s * Math.cos(t)); },
  tideType(deg) { const r = model.tideRange(deg); return r > 1.3 ? "spring" : r < 0.75 ? "neap" : "between"; },
  // approximate moonrise in hours after midnight (local solar time): new moon rises with the Sun (~6 h)
  riseHour: (deg) => (6 + norm(deg) / 360 * 24) % 24,
  // eclipses need a near-perfect line-up AND the Moon crossing Earth's orbital plane (a "node")
  eclipse(deg, atNode) {
    const d = norm(deg);
    if (!atNode) return "none";
    if (Math.min(d, 360 - d) <= 6) return "solar";
    if (Math.abs(d - 180) <= 6) return "lunar";
    return "none";
  },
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
const CSS = BASE_CSS + `
.${P}check{display:flex;gap:8px;align-items:center;min-height:40px;font-size:.92rem}
.${P}check input{width:22px;height:22px;accent-color:var(--accent)}
`;
const clock = (hr) => { const h24 = Math.floor(hr) % 24, m = Math.round((hr % 1) * 60 / 15) * 15; const hh = (h24 + (m === 60 ? 1 : 0)) % 24, mm = m % 60; const ap = hh < 12 ? "am" : "pm"; return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, "0")} ${ap}`; };

function drawMoonDisc(g, cx, cy, r, deg, colors, red) {
  // dark side
  g.fillStyle = red ? "#7a2e1d" : "#2b2f3a"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  const d = norm(deg), right = d <= 180, th = (right ? d : 360 - d) * Math.PI / 180, c = Math.cos(th);
  g.save();
  if (!right) { g.translate(cx, 0); g.scale(-1, 1); g.translate(-cx, 0); }
  g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false);
  if (c >= 0) g.ellipse(cx, cy, Math.max(0.01, r * c), r, 0, Math.PI / 2, -Math.PI / 2, true);
  else g.ellipse(cx, cy, -r * c, r, 0, Math.PI / 2, Math.PI * 1.5, false);
  g.closePath(); g.fillStyle = red ? "#c2552f" : colors; g.fill();
  g.restore();
  // a few soft "seas" so it reads as the Moon (drawn faintly over both halves)
  g.fillStyle = "rgba(90,90,100,.22)";
  for (const [dx, dy, rr] of [[-0.3, -0.25, 0.22], [0.15, -0.35, 0.15], [0.1, 0.15, 0.25], [-0.35, 0.3, 0.12]]) { g.beginPath(); g.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
}

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { deg: 0, playing: false, atNode: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => (w >= 640 ? Math.max(300, Math.min(w * 0.5, 520)) : w * 1.3), "Sun, Earth and Moon seen from above, and the Moon as seen from Earth");
  cv.c.tabIndex = 0; cv.c.setAttribute("data-nav", "off");

  const daySl = slider("Day of the lunar cycle", 0, SYNODIC, 0.1, 0, (v) => "day " + v.toFixed(1), (v) => { S.deg = model.angleForDay(v); update(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Step 1 day" : "Play", () => {
    if (ctx.reducedMotion) { setDeg(S.deg + 360 / SYNODIC); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing));
  });
  const prevBtn = btn("◀ Previous phase", () => { setDeg((model.phaseIndex(S.deg) + 7) % 8 * 45); changed(); });
  const nextBtn = btn("Next phase ▶", () => { setDeg((model.phaseIndex(S.deg) + 1) % 8 * 45); changed(); });
  const resetBtn = btn("Reset", () => { S.playing = false; loop.stop(); playBtn.textContent = ctx.reducedMotion ? "Step 1 day" : "Play"; setDeg(0); changed(); });
  const nodeBox = h("input", { type: "checkbox", id: P + "node" });
  nodeBox.addEventListener("change", () => { S.atNode = nodeBox.checked; update(); changed(); });
  const nodeLab = h("label", { class: P + "check", for: P + "node" }, nodeBox, "Moon is crossing Earth's orbital plane this month");

  const sPhase = stat("Phase"), sLit = stat("Lit (as seen from Earth)"), sTide = stat("Tides"), sRise = stat("Rises about");
  const msg = h("p", { class: P + "card", "aria-live": "polite" });
  wrap.append(stage, h("div", { class: P + "read" }, sPhase.el, sLit.el, sTide.el, sRise.el), msg,
    h("div", { class: P + "btns" }, playBtn, prevBtn, nextBtn, resetBtn),
    h("div", { class: P + "controls" }, daySl.el, nodeLab),
    h("p", { class: P + "note" }, "Not to scale: the real Moon is about 30 Earth-widths away. The view is from the northern hemisphere (south of the equator the picture is flipped left–right). The Moon's orbit is tilted about 5°, which is why eclipses don't happen every month. Rise times are approximate."));
  root.append(wrap);

  function setDeg(d) { S.deg = norm(d); daySl.set(model.dayForAngle(S.deg).toFixed(1)); update(); }
  function layout() {
    const W = cv.w, H = cv.h, wide = W >= 640;
    const top = wide ? { x: 0, y: 0, w: W * 0.6, h: H } : { x: 0, y: 0, w: W, h: W * 0.78 };
    const view = wide ? { x: W * 0.6, y: 0, w: W * 0.4, h: H } : { x: 0, y: top.h, w: W, h: H - top.h };
    const cx = top.x + top.w * 0.56, cy = top.y + top.h / 2, R = Math.min(top.w * 0.36, top.h * 0.38);
    return { top, view, cx, cy, R };
  }
  function moonXY(L) { const a = Math.PI + S.deg * Math.PI / 180; return [L.cx + L.R * Math.cos(a), L.cy - L.R * Math.sin(a)]; }
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    const L = layout(), col = themeColors(root);
    g.fillStyle = "#0a0f1f"; g.fillRect(0, 0, W, H);
    // sunlight from the left
    const sx = L.top.x + 4;
    const sg = g.createRadialGradient(sx - 30, L.cy, 4, sx - 30, L.cy, 70); sg.addColorStop(0, "#fff6c0"); sg.addColorStop(0.5, "#ffc93a"); sg.addColorStop(1, "rgba(255,190,40,0)");
    g.fillStyle = sg; g.fillRect(L.top.x, L.cy - 80, 80, 160);
    g.strokeStyle = "rgba(255,214,90,.28)"; g.fillStyle = "rgba(255,214,90,.45)"; g.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) { const y = L.cy + i * L.R * 0.3; g.beginPath(); g.moveTo(sx + 44, y); g.lineTo(sx + 44 + L.top.w * 0.14, y); g.stroke(); g.beginPath(); g.moveTo(sx + 44 + L.top.w * 0.14, y); g.lineTo(sx + 38 + L.top.w * 0.14, y - 4); g.lineTo(sx + 38 + L.top.w * 0.14, y + 4); g.fill(); }
    g.fillStyle = "rgba(255,230,150,.9)"; g.font = "12px system-ui, sans-serif"; g.fillText("Sunlight", sx + 40, L.cy - L.R * 0.9 - 6);
    // orbit
    g.strokeStyle = "rgba(255,255,255,.2)"; g.setLineDash([3, 5]); g.beginPath(); g.arc(L.cx, L.cy, L.R, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    // Earth, day side left
    const er = Math.max(14, L.R * 0.17);
    g.fillStyle = "#16233d"; g.beginPath(); g.arc(L.cx, L.cy, er, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3b82f6"; g.beginPath(); g.arc(L.cx, L.cy, er, Math.PI / 2, Math.PI * 1.5); g.fill();
    g.fillStyle = "#22c55e"; g.beginPath(); g.arc(L.cx - er * 0.35, L.cy - er * 0.3, er * 0.32, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#e5e7eb"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("Earth", L.cx, L.cy + er + 14);
    // line of sight from Earth to Moon
    const [mx, my] = moonXY(L);
    g.strokeStyle = "rgba(125,211,252,.5)"; g.beginPath(); g.moveTo(L.cx, L.cy); g.lineTo(mx, my); g.stroke();
    // Moon in top view: half facing the Sun is lit
    const mr = Math.max(8, L.R * 0.09);
    const ecl = model.eclipse(S.deg, S.atNode);
    if (ecl === "solar") { g.fillStyle = "rgba(0,0,0,.6)"; g.beginPath(); g.moveTo(mx, my - mr); g.lineTo(L.cx - er, L.cy - 2); g.lineTo(L.cx - er, L.cy + 2); g.lineTo(mx, my + mr); g.fill(); }
    if (ecl === "lunar") { g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.moveTo(L.cx, L.cy - er); g.lineTo(mx + mr * 2, my - mr * 0.8); g.lineTo(mx + mr * 2, my + mr * 0.8); g.lineTo(L.cx, L.cy + er); g.fill(); }
    g.fillStyle = "#3a3f4b"; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
    g.fillStyle = ecl === "lunar" ? "#c2552f" : "#e8e4d8"; g.beginPath(); g.arc(mx, my, mr, Math.PI / 2, Math.PI * 1.5); g.fill();
    g.strokeStyle = col.accent; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, mr + 4, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#e5e7eb"; g.fillText("Moon (drag me)", mx, my + mr + 16);
    g.fillStyle = "rgba(229,231,235,.7)"; g.textAlign = "left"; g.fillText("View from above the North Pole", L.top.x + 8, L.top.y + L.top.h - 10);
    // Moon as seen from Earth
    const v = L.view;
    g.fillStyle = "#060914"; g.fillRect(v.x, v.y, v.w, v.h);
    g.strokeStyle = "rgba(255,255,255,.15)"; g.strokeRect(v.x + 0.5, v.y + 0.5, v.w - 1, v.h - 1);
    const vr = Math.min(v.w, v.h) * 0.3;
    drawMoonDisc(g, v.x + v.w / 2, v.y + v.h / 2 + 4, vr, S.deg, "#f2efe4", ecl === "lunar");
    if (ecl === "solar") { g.strokeStyle = "rgba(255,240,200,.9)"; g.lineWidth = 3; g.beginPath(); g.arc(v.x + v.w / 2, v.y + v.h / 2 + 4, vr + 3, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = "#e5e7eb"; g.textAlign = "center"; g.font = "13px system-ui, sans-serif";
    g.fillText("The Moon as seen from Earth", v.x + v.w / 2, v.y + 20);
    g.font = "bold 15px system-ui, sans-serif"; g.fillText(ecl === "solar" ? "Solar eclipse!" : ecl === "lunar" ? "Lunar eclipse!" : model.phaseName(S.deg), v.x + v.w / 2, v.y + v.h - 14);
    g.textAlign = "left";
  }
  function update() {
    const name = model.phaseName(S.deg), lit = model.illuminated(S.deg), tide = model.tideType(S.deg), ecl = model.eclipse(S.deg, S.atNode);
    sPhase.set(name); sLit.set(Math.round(lit * 100) + "%" + (lit > 0.01 && lit < 0.99 ? (model.waxing(S.deg) ? " · waxing" : " · waning") : ""));
    sTide.set(tide === "spring" ? "Spring (biggest)" : tide === "neap" ? "Neap (smallest)" : "In between");
    sRise.set(clock(model.riseHour(S.deg)));
    const d = norm(S.deg), near0 = Math.min(d, 360 - d) <= 6, near180 = Math.abs(d - 180) <= 6;
    let t = `Day ${model.dayForAngle(S.deg).toFixed(1)} of ${SYNODIC}. Half of the Moon is always lit by the Sun; we see ${Math.round(lit * 100)}% of the side facing us lit. `;
    if (ecl === "solar") t += "The Moon is exactly between the Sun and Earth AND on Earth's orbital plane, so its shadow falls on Earth: a solar eclipse.";
    else if (ecl === "lunar") t += "Earth is exactly between the Sun and the Moon AND the Moon is on the orbital plane, so it passes through Earth's shadow: a lunar eclipse (the Moon turns coppery red).";
    else if (near0 || near180) t += "Sun, Earth and Moon are lined up, but this month the Moon passes a little above or below the line, so there is no eclipse. Tick the box to line it up exactly.";
    else if (tide === "spring") t += "The Sun's and Moon's pulls add together: extra-high high tides and extra-low low tides.";
    else if (tide === "neap") t += "The Sun pulls at a right angle to the Moon, partly cancelling: the smallest tidal range.";
    msg.textContent = t;
    draw();
  }
  const loop = makeLoop((dt) => { setDeg(S.deg + dt * 2 * 360 / SYNODIC); if (Math.random() < 0.15) changed(); });
  cv.draw = draw;
  let dragging = false;
  const fromPointer = (e) => { const rect = cv.c.getBoundingClientRect(), L = layout(); const x = e.clientX - rect.left - L.cx, y = e.clientY - rect.top - L.cy; setDeg(Math.atan2(-y, x) * 180 / Math.PI - 180); };
  cv.c.addEventListener("pointerdown", (e) => { const rect = cv.c.getBoundingClientRect(), L = layout(); const x = e.clientX - rect.left, y = e.clientY - rect.top; if (x > L.top.x + L.top.w || y > L.top.y + L.top.h) return; dragging = true; cv.c.setPointerCapture(e.pointerId); fromPointer(e); });
  cv.c.addEventListener("pointermove", (e) => { if (dragging) fromPointer(e); });
  const end = () => { if (dragging) { dragging = false; changed(); } };
  cv.c.addEventListener("pointerup", end); cv.c.addEventListener("pointercancel", end);
  cv.c.addEventListener("keydown", (e) => { const k = e.key; if (k === "ArrowRight" || k === "ArrowUp") { setDeg(S.deg + 5); changed(); e.preventDefault(); } else if (k === "ArrowLeft" || k === "ArrowDown") { setDeg(S.deg - 5); changed(); e.preventDefault(); } });
  update();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const lit = model.illuminated(S.deg); return { angle: S.deg, day: model.dayForAngle(S.deg), phase: model.phaseName(S.deg), lit, waxing: model.waxing(S.deg), waning: norm(S.deg) > 180, tide: model.tideType(S.deg), atNode: S.atNode, eclipse: model.eclipse(S.deg, S.atNode) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const i = r.int(0, 7), day = +((i * SYNODIC / 8) + r.float(-0.8, 0.8)).toFixed(1), d = Math.max(0, day), name = model.phaseName(model.angleForDay(d));
      return mc(r, `A new moon happened ${d} days ago. Which phase is the Moon in now? (one full cycle takes about 29.5 days)`, name, r.shuffle(NAMES.filter((n) => n !== name)),
        ["Each of the 8 phases lasts about 29.5 ÷ 8 ≈ 3.7 days.", "Order: new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, last quarter, waning crescent."],
        [`${d} days is about ${(d / SYNODIC * 360).toFixed(0)}° of the way round the orbit, which is the ${name.toLowerCase()} phase.`], { day: d }); },
    () => { const i = r.pick([0, 2, 4, 6]), deg = i * 45, pct = Math.round(model.illuminated(deg) * 100);
      return { q: `About what percent of the Moon's face that we see is lit at **${NAMES[i].toLowerCase()}**?`, a: { kind: "num", value: pct, tol: 0.5 }, unit: "%", data: { deg, pct },
        hints: ["New: none of the near side is lit. Full: all of it.", "At a quarter moon we see exactly half of the near side lit."],
        steps: [`Fraction lit $= \\frac{1 - \\cos ${deg}^{\\circ}}{2} = ${pct / 100}$, so about ${pct}%.`] }; },
    () => { const i = r.int(0, 7), nxt = NAMES[(i + 1) % 8];
      return mc(r, `Which phase comes right after **${NAMES[i].toLowerCase()}**?`, nxt, r.shuffle(NAMES.filter((n) => n !== nxt && n !== NAMES[i])),
        ["Waxing means the lit part is growing; waning means shrinking.", "Crescent < half lit < gibbous < full."], [`After ${NAMES[i].toLowerCase()} comes ${nxt.toLowerCase()}.`], { i }); },
    () => mc(r, "At which phase can a **solar** eclipse happen?", "New moon", ["Full moon", "First quarter", "Last quarter"],
      ["In a solar eclipse the Moon blocks the Sun.", "So the Moon must be between Earth and the Sun."], ["The Moon is between the Sun and Earth only at new moon, so solar eclipses happen only then (and only when the Moon crosses Earth's orbital plane)."], { kind: "solar" }),
    () => mc(r, "When are tides the **biggest** (spring tides)?", "At new moon and full moon", ["At first and last quarter", "Only at full moon", "Only in the spring season"],
      ["Tides are caused by the pull of the Moon and the Sun.", "The pulls add up when the Sun, Earth and Moon are in a line."], ["At new and full moon the Sun and Moon line up, so their tides add: spring tides. (The name has nothing to do with the season.)"], { kind: "tide" }),
    () => mc(r, "Why does the Moon show phases?", "We see different amounts of its sunlit half as it orbits Earth", ["Earth's shadow covers part of it", "Clouds hide part of it", "The Moon makes its own light, which changes"],
      ["The Sun always lights half of the Moon.", "What changes is our viewing angle."], ["Half the Moon is always sunlit. As it orbits Earth we see more or less of that lit half. Earth's shadow only matters during a lunar eclipse."], { kind: "why" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Moon phases", area: "science", category: "space",
  grades: ["1", "2", "3", "4", "5", "6", "7", "8"], icon: "🌗",
  desc: "Drag the Moon around Earth to see its phases, tides, rise times and when eclipses can happen.",
  lesson: `# Why the Moon changes shape

The Sun always lights **half** of the Moon, just as it lights half of Earth. The Moon takes about **29.5 days** to go round Earth and come back to the same phase. As it travels, we on Earth see different amounts of its sunlit half.

**Waxing** means the lit part is growing (from new moon to full); **waning** means it is shrinking. A **crescent** is less than half lit and a **gibbous** moon is more than half lit. In the northern hemisphere a waxing moon is lit on the right.

**Tides.** The Moon's gravity (and, about half as strongly, the Sun's) pulls the oceans into bulges. At new and full moon the pulls line up and make **spring tides**; at the quarters they work at right angles and make small **neap tides**.

**Eclipses.** A solar eclipse can only happen at new moon and a lunar eclipse only at full moon. Most months there is none, because the Moon's orbit is tilted about 5° and it passes above or below the shadow.

Drag the Moon in the top view (or use the arrow keys on the picture) and watch the right-hand view change.`,
  mount,
  challenges: [
    { text: "Show a **waxing gibbous** moon.", check: (s) => s.phase === "Waxing gibbous", hint: "More than half lit and growing: between first quarter and full moon." },
    { text: "Show a **full moon** and notice what time it rises.", check: (s) => s.phase === "Full moon", hint: "The Moon must be on the far side of Earth from the Sun." },
    { text: "Make a moon that is **less than 30% lit and waning**.", check: (s) => s.waning && s.lit < 0.3 && s.lit > 0.01, hint: "A waning crescent: just before the next new moon." },
    { text: "Find a phase that gives the **smallest (neap) tides**.", check: (s) => s.tide === "neap", hint: "Neap tides happen when the Moon is at a right angle to the Sun: the quarter moons." },
    { text: "Set up a **solar eclipse**.", check: (s) => s.eclipse === "solar", hint: "New moon exactly (day 0), and tick the box so the Moon is on Earth's orbital plane." },
  ],
  quiz,
};
