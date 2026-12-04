// Circulatory system: an animated four-chambered heart with valves. Follow one blood cell round the
// double circulation (body → right heart → lungs → left heart → body), watch it change colour when it
// gains or gives up oxygen, and change heart rate and stroke volume to see the cardiac output.
const ID = "heart";
const P = "sim-heart-";

/* ------------------------------------------------------------------ model (pure) */
const PATH = [
  { id: "body", name: "Body (capillaries)", desc: "In the tiny capillaries of muscles and organs, blood gives oxygen and food to the cells and picks up carbon dioxide.", o2: false },
  { id: "venacava", name: "Vena cava", desc: "The two biggest veins bring oxygen-poor blood back from the body to the heart.", o2: false },
  { id: "ra", name: "Right atrium", desc: "The upper right chamber collects oxygen-poor blood from the body.", o2: false },
  { id: "tricuspid", name: "Tricuspid valve", desc: "A one-way valve with three flaps between the right atrium and right ventricle.", o2: false },
  { id: "rv", name: "Right ventricle", desc: "The lower right chamber squeezes the blood out towards the lungs.", o2: false },
  { id: "pulmvalve", name: "Pulmonary valve", desc: "A one-way valve that stops blood sliding back into the right ventricle.", o2: false },
  { id: "pulmartery", name: "Pulmonary artery", desc: "The only artery carrying oxygen-poor blood: it leads from the heart to the lungs.", o2: false },
  { id: "lungs", name: "Lungs", desc: "In capillaries around the air sacs, carbon dioxide leaves the blood and oxygen joins it. The blood turns bright red.", o2: true },
  { id: "pulmveins", name: "Pulmonary veins", desc: "The only veins carrying oxygen-rich blood: from the lungs back to the heart.", o2: true },
  { id: "la", name: "Left atrium", desc: "The upper left chamber collects oxygen-rich blood from the lungs.", o2: true },
  { id: "mitral", name: "Mitral (bicuspid) valve", desc: "A one-way valve with two flaps between the left atrium and left ventricle.", o2: true },
  { id: "lv", name: "Left ventricle", desc: "The strongest chamber, with the thickest wall, pumps blood out to the whole body.", o2: true },
  { id: "aorticvalve", name: "Aortic valve", desc: "A one-way valve at the exit of the left ventricle.", o2: true },
  { id: "aorta", name: "Aorta", desc: "The largest artery. Its branches carry oxygen-rich blood to every part of the body.", o2: true },
];
const pathOrder = () => PATH.map((p) => p.id);
const indexOf = (id) => PATH.findIndex((p) => p.id === id);
const nextPlace = (id) => PATH[(indexOf(id) + 1) % PATH.length].id;
// Oxygen state of blood LEAVING a place: it loses oxygen in the body, gains it in the lungs.
const oxygenated = (id) => PATH[indexOf(id)].o2;
const side = (id) => { const i = indexOf(id); return i >= 2 && i <= 6 ? "right" : i >= 9 && i <= 13 ? "left" : "outside"; };
// Cardiac output = heart rate × stroke volume
const cardiacOutput = (hr, svMl) => hr * svMl;                 // mL per minute
const cardiacOutputL = (hr, svMl) => (hr * svMl) / 1000;       // litres per minute
const strokeVolumeFor = (coL, hr) => (coL * 1000) / hr;        // mL per beat
const circulationTime = (hr, svMl, bloodL = 5) => (bloodL / cardiacOutputL(hr, svMl)) * 60; // seconds for the whole volume
// One heartbeat split into phases (fractions of a beat): atria squeeze, then ventricles, then rest.
const ATRIAL_END = 0.15, VENT_END = 0.45;
const beatPhase = (tSec, hr) => (((tSec * hr) / 60) % 1 + 1) % 1;
function phaseName(ph) { return ph < ATRIAL_END ? "atrial systole" : ph < VENT_END ? "ventricular systole" : "diastole"; }
// Valves: the atrioventricular (tricuspid, mitral) valves are open except while the ventricles squeeze;
// the semilunar (pulmonary, aortic) valves open only while the ventricles squeeze.
function valveOpen(valve, ph) { const vs = ph >= ATRIAL_END && ph < VENT_END; return valve === "tricuspid" || valve === "mitral" ? !vs : valve === "pulmvalve" || valve === "aorticvalve" ? vs : false; }
export const model = { PATH, pathOrder, indexOf, nextPlace, oxygenated, side, cardiacOutput, cardiacOutputL, strokeVolumeFor, circulationTime, beatPhase, phaseName, valveOpen, ATRIAL_END, VENT_END };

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
  const s = { c, g: c.getContext("2d"), w: 0, h: 0, draw: null, ro: null, pend: 0 };
  s.fit = () => {
    const w = Math.round(c.clientWidth || parent.clientWidth || 320); if (!w) return;
    const hh = Math.round(heightFor(w)); const d = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === s.w && hh === s.h && c.width === Math.round(w * d)) return;
    s.w = w; s.h = hh; c.style.height = hh + "px"; c.width = Math.round(w * d); c.height = Math.round(hh * d);
    if (s.g) s.g.setTransform(d, 0, 0, d, 0, 0);
    if (s.draw) s.draw();
  };
  // refit only when the width changes, one frame later (avoids ResizeObserver feedback loops)
  if (typeof ResizeObserver !== "undefined") { s.ro = new ResizeObserver(() => { if (Math.round(c.clientWidth || parent.clientWidth) !== s.w && !s.pend) { s.pend = requestAnimationFrame(() => { s.pend = 0; s.fit(); }); } }); s.ro.observe(parent); }
  s.fit();
  s.destroy = () => { if (s.ro) s.ro.disconnect(); if (s.pend) cancelAnimationFrame(s.pend); s.pend = 0; };
  // pointer position in CSS pixels
  s.pt = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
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
function toggle(label, value, onchange) {
  const b = h("button", { type: "button", class: P + "btn", "aria-pressed": String(!!value), onclick: () => { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); onchange(v); } }, label);
  return { el: b, set: (v) => b.setAttribute("aria-pressed", String(!!v)) };
}
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); }
function stat(label) { const b = h("b", null, "–"); return { el: h("div", { class: P + "stat" }, h("span", null, label), b), set: (t) => { b.textContent = t; } }; }
function label(g, t, x, y, color = "#fff", align = "center", size = 12) { g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); g.lineWidth = 1; }
const BASE_CSS = `
.${P}wrap{display:grid;gap:12px;color:var(--text);max-width:1200px;margin:0 auto;min-width:0}
.${P}stage{position:relative;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;min-width:0}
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
.${P}btn:disabled{opacity:.5;cursor:default}
.${P}btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.${P}btn:focus-visible,.${P}wrap input:focus-visible,.${P}wrap canvas:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}read{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}
.${P}stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
.${P}stat span{display:block;font-size:.75rem;color:var(--muted)}
.${P}stat b{font-size:1.02rem;font-variant-numeric:tabular-nums}
.${P}card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;line-height:1.45;min-width:0}
.${P}card h3{margin:0 0 4px;font-size:1.05rem}
.${P}card p{margin:4px 0}
.${P}note{font-size:.82rem;color:var(--muted);margin:0}
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr)}}
@media (min-width:1500px){.${P}wrap{font-size:1.08rem}}
`;
function mc(r, q, right, wrongs, hints, steps, data) {
  const opts = [right]; for (const w of wrongs) if (!opts.includes(w) && opts.length < 4) opts.push(w);
  const order = r.shuffle(opts.map((_, i) => i));
  return { q, a: { kind: "choice", index: order.indexOf(0) }, choices: order.map((i) => opts[i]), hints, steps, data };
}
function orderProb(r, q, items, hints, steps, data) {
  // items are in the correct order; choices are shuffled; a.order lists choice indices in correct order
  let idx = items.map((_, i) => i);
  for (let k = 0; k < 5; k++) { r.shuffle(idx); if (idx.some((v, i) => v !== i)) break; }
  const choices = idx.map((i) => items[i]);
  return { q, a: { kind: "order", order: items.map((_, i) => idx.indexOf(i)) }, choices, hints, steps, data };
}
const fmt = (n, d = 2) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : (+n.toFixed(d)).toString());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ------------------------------------------------------------------ simulation */
const CSS = BASE_CSS + `
.${P}path{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:40px}
.${P}pill{padding:3px 9px;border-radius:999px;font-size:.82rem;color:#fff}
.${P}msg{min-height:1.4em;font-size:.9rem}
`;
// Waypoints (diagram units 0-100 × 0-80). Viewed from the front, so the heart's RIGHT side is on the LEFT.
const WP = {
  body: [[64, 74], [50, 75], [36, 74]], venacava: [[18, 72], [17, 56], [18, 40]], ra: [[27, 36], [36, 37]], tricuspid: [[39, 45]], rv: [[39, 53], [43, 57]],
  pulmvalve: [[46, 45]], pulmartery: [[47, 32], [47, 22], [38, 15]], lungs: [[28, 12], [17, 9], [12, 15], [22, 20]], pulmveins: [[34, 22], [50, 24], [59, 28]],
  la: [[64, 35]], mitral: [[61, 45]], lv: [[58, 54], [55, 57]], aorticvalve: [[53, 45]], aorta: [[53, 31], [56, 20], [70, 17], [82, 26], [83, 50], [80, 68]],
};
const LOOP = []; PATH.forEach((p, k) => WP[p.id].forEach((pt) => LOOP.push({ pt, k })));
const COL_OX = "#ef4444", COL_DE = "#3b6fd8";

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { hr: 70, sv: 70, exercise: false, t: 0, playing: false, cellPos: 0, cellSteps: 0, built: [], msg: "" };
  // the learner must change something first; after that, automatic flow also re-checks challenges
  const changed = () => { S.touched = true; if (ctx.onChange) ctx.onChange(); };
  // cumulative arc length of the loop
  const segLen = LOOP.map((w, i) => { const n = LOOP[(i + 1) % LOOP.length].pt; return Math.hypot(n[0] - w.pt[0], n[1] - w.pt[1]); });
  const total = segLen.reduce((a, b) => a + b, 0);
  const startOf = (k) => { let s = 0; for (let i = 0; i < LOOP.length; i++) { if (LOOP[i].k === k) return s; s += segLen[i]; } return 0; };
  const placeAt = (s) => { s = ((s % total) + total) % total; let acc = 0; for (let i = 0; i < LOOP.length; i++) { if (s < acc + segLen[i]) return { i, f: (s - acc) / segLen[i] }; acc += segLen[i]; } return { i: 0, f: 0 }; };
  const xyAt = (s) => { const { i, f } = placeAt(s), a = LOOP[i].pt, b = LOOP[(i + 1) % LOOP.length].pt; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const kAt = (s) => LOOP[placeAt(s).i].k;
  const NC = ctx.lowEnd ? 28 : 70;
  const cells = Array.from({ length: NC }, (_, i) => ({ s: (i / NC) * total, off: ((i * 0.618) % 1 - 0.5) * 2.2 }));

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const cv = makeCanvas(stage, (w) => clamp(w * 0.78, 260, 620), "Diagram of the heart, lungs and body with blood cells flowing round; one cell is highlighted");
  const read = h("div", { class: P + "read" });
  const st = { co: stat("Cardiac output"), ct: stat("Time for all 5 L of blood to go round"), beat: stat("Heartbeat phase"), day: stat("Beats per day") };
  read.append(...Object.values(st).map((x) => x.el));

  const hrSl = slider("Heart rate", 40, 200, 1, S.hr, (v) => v + " beats/min", (v) => { S.hr = v; refresh(); changed(); });
  const svSl = slider("Stroke volume (blood per beat)", 40, 130, 1, S.sv, (v) => v + " mL", (v) => { S.sv = v; refresh(); changed(); });
  const exT = toggle("Exercise mode 🏃", false, (v) => { S.exercise = v; S.hr = v ? 150 : 70; S.sv = v ? 105 : 70; hrSl.set(S.hr); svSl.set(S.sv); refresh(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Beat once" : "Pause", () => {
    if (ctx.reducedMotion) { S.t += 60 / S.hr; refresh(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play"; } };
  const stepBtn = btn("Move my cell to the next place ▶", () => { const k = kAt(S.cellPos + 0.01); S.cellPos = startOf((k + 1) % PATH.length) + 0.01; S.cellSteps++; refresh(); changed(); });

  // path builder: tap the places in order, starting from the body
  const pathOut = h("div", { class: P + "path", "aria-live": "polite" });
  const msg = h("div", { class: P + "msg", role: "status" });
  const shuffled = [5, 11, 2, 8, 0, 13, 6, 3, 10, 1, 7, 12, 4, 9].map((i) => PATH[i]);
  const placeBtns = shuffled.map((p) => btn(p.name, () => {
    const want = PATH[S.built.length];
    if (!want) return;
    if (p.id === want.id) { S.built.push(p.id); S.msg = S.built.length === PATH.length ? "Complete loop! From the aorta the blood goes back to the body and round again." : `Yes: ${p.name}.`; }
    else S.msg = S.built.length ? `Not yet. Where does blood go straight after the ${PATH[S.built.length - 1].name.toLowerCase()}?` : "Start where oxygen-poor blood comes from: the body.";
    refresh(); changed();
  }));
  const clearBtn = btn("Clear my path", () => { S.built = []; S.msg = ""; refresh(); changed(); });

  wrap.append(h("div", { class: P + "cols" }, stage, info), h("div", { class: P + "btns" }, playBtn, stepBtn, exT.el), read,
    h("div", { class: P + "controls" }, hrSl.el, svSl.el),
    h("div", { class: P + "card" }, h("h3", null, "Build the path"), h("p", { class: P + "note" }, "Tap the places in the order a blood cell visits them, starting in the body."), h("div", { class: P + "btns" }, placeBtns), pathOut, msg, h("div", { class: P + "btns" }, clearBtn)),
    h("p", { class: P + "note" }, "Simplified diagram, not to scale. The heart is drawn as if you are facing the person, so its right side is on your left. Real blood is always red: dark red when low in oxygen and bright red when rich in oxygen; blue is only a diagram convention."));
  root.append(wrap);

  function refresh() {
    const co = cardiacOutputL(S.hr, S.sv), k = kAt(S.cellPos + 0.01), p = PATH[k];
    st.co.set(`${S.hr} × ${S.sv} mL = ${co.toFixed(2)} L/min`); st.ct.set(circulationTime(S.hr, S.sv).toFixed(0) + " s"); st.beat.set(phaseName(beatPhase(S.t, S.hr))); st.day.set((S.hr * 60 * 24).toLocaleString("en-US"));
    fill(info, h("h3", null, `My blood cell: ${p.name}`), h("p", null, p.desc),
      h("p", { class: P + "note" }, `Blood here is ${p.o2 ? "oxygen-rich (bright red)" : "oxygen-poor (dark red, drawn blue)"}. ${side(p.id) === "right" ? "Right side of the heart: pumps to the lungs." : side(p.id) === "left" ? "Left side of the heart: pumps to the whole body." : ""} Next stop: ${PATH[(k + 1) % PATH.length].name}.`),
      S.exercise ? h("p", { class: P + "note" }, "Exercising: working muscles need much more oxygen, so the heart beats faster and pushes out more blood with each beat.") : null);
    fill(pathOut, S.built.map((id) => h("span", { class: P + "pill", style: `background:${oxygenated(id) ? COL_OX : COL_DE}` }, PATH[indexOf(id)].name)));
    msg.textContent = S.msg;
    draw();
  }

  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W || !g) return;
    const th = themeColors(root);
    const sc = Math.min(W / 100, H / 80), ox = (W - 100 * sc) / 2, oy = (H - 80 * sc) / 2, X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
    const ph = beatPhase(S.t, S.hr), aSq = ph < ATRIAL_END ? Math.sin((ph / ATRIAL_END) * Math.PI) : 0, vSq = ph >= ATRIAL_END && ph < VENT_END ? Math.sin(((ph - ATRIAL_END) / (VENT_END - ATRIAL_END)) * Math.PI) : 0;
    g.clearRect(0, 0, W, H);
    // lungs and body
    g.fillStyle = "rgba(244,114,182,.28)"; for (const cx of [20, 80]) { g.beginPath(); g.ellipse(X(cx), Y(13), 13 * sc, 10 * sc, 0, 0, Math.PI * 2); g.fill(); }
    label(g, "lungs", X(20), Y(4)); label(g, "lungs", X(80), Y(4));
    g.fillStyle = "rgba(251,146,60,.22)"; g.beginPath(); g.roundRect ? g.roundRect(X(30), Y(69), 40 * sc, 10 * sc, 8) : g.rect(X(30), Y(69), 40 * sc, 10 * sc); g.fill();
    label(g, "body: muscles & organs", X(50), Y(79.3));
    // vessels (thick tubes) drawn under the chambers
    const tube = (pts, col, wdt) => { g.strokeStyle = col; g.lineWidth = wdt * sc; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); g.lineWidth = 1; };
    tube([[36, 74], ...WP.venacava, [27, 36]], "rgba(59,111,216,.35)", 5);
    tube([[46, 45], ...WP.pulmartery, [28, 12]], "rgba(59,111,216,.35)", 4.5);
    tube([[22, 20], ...WP.pulmveins, [64, 35]], "rgba(239,68,68,.35)", 4);
    tube([[53, 45], ...WP.aorta, [64, 74]], "rgba(239,68,68,.35)", 5);
    // chambers
    const chamber = (x, y, w, hh, col, sq, name) => { const k = 1 - sq * 0.12; g.fillStyle = col; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2; g.beginPath(); g.ellipse(X(x), Y(y), (w / 2) * k * sc, (hh / 2) * k * sc, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.lineWidth = 1; label(g, name, X(x), Y(y) + 4, "#fff", "center", Math.max(10, Math.min(13, sc * 2.6))); };
    chamber(33, 37, 15, 12, "#5b7fcf", aSq, "RA"); chamber(41, 55, 15, 15, "#3b5fb8", vSq, "RV");
    chamber(65, 37, 15, 12, "#e56b6b", aSq, "LA"); chamber(58, 55, 17, 16, "#c43c3c", vSq, "LV");
    g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 3; g.beginPath(); g.moveTo(X(49.5), Y(30)); g.lineTo(X(49.5), Y(63)); g.stroke(); g.lineWidth = 1; // septum
    // valves: two flaps, open (apart) or shut (meeting)
    const valve = (id, x, y, horiz) => { const open = valveOpen(id, ph), d = (open ? 2.6 : 0.3) * sc, len = 2.4 * sc; g.strokeStyle = open ? "#facc15" : "#fff"; g.lineWidth = 2.5; g.beginPath();
      if (horiz) { g.moveTo(X(x) - len - d, Y(y)); g.lineTo(X(x) - d, Y(y) + (open ? len : 0)); g.moveTo(X(x) + len + d, Y(y)); g.lineTo(X(x) + d, Y(y) + (open ? len : 0)); }
      else { g.moveTo(X(x), Y(y) + len + d); g.lineTo(X(x) + (open ? -len : 0), Y(y) + d); g.moveTo(X(x), Y(y) - len - d); g.lineTo(X(x) + (open ? -len : 0), Y(y) - d); }
      g.stroke(); g.lineWidth = 1; };
    valve("tricuspid", 38, 45, true); valve("mitral", 62, 45, true); valve("pulmvalve", 46, 44, true); valve("aorticvalve", 53, 44, true);
    // blood cells
    for (const c of cells) { const [x, y] = xyAt(c.s), k = kAt(c.s); g.fillStyle = PATH[k].o2 ? COL_OX : COL_DE; g.beginPath(); g.arc(X(x + c.off * 0.4), Y(y + c.off * 0.4), Math.max(1.6, sc * 0.75), 0, Math.PI * 2); g.fill(); }
    // my cell
    const [mx, my] = xyAt(S.cellPos), mk = kAt(S.cellPos + 0.01);
    g.fillStyle = PATH[mk].o2 ? COL_OX : COL_DE; g.strokeStyle = "#fde047"; g.lineWidth = 3;
    g.beginPath(); g.arc(X(mx), Y(my), Math.max(5, sc * 1.6), 0, Math.PI * 2); g.fill(); g.stroke(); g.lineWidth = 1;
    label(g, "my cell", X(mx), Y(my) - Math.max(9, sc * 2.4), "#fde68a");
    label(g, phaseName(ph), 8, 16, "#fff", "left");
    label(g, "vena cava", X(12), Y(58), "#c7d2fe", "center", 11); label(g, "aorta", X(88), Y(40), "#fecaca", "center", 11);
  }

  const loop = makeLoop((dt) => {
    S.t += dt;
    // flow speed follows cardiac output; blood surges a little while the ventricles squeeze
    const ph = beatPhase(S.t, S.hr), surge = ph >= ATRIAL_END && ph < VENT_END ? 1.8 : 0.6;
    const v = dt * total * (cardiacOutputL(S.hr, S.sv) / 4.9) * 0.05 * surge;
    for (const c of cells) c.s = (c.s + v) % total;
    const before = kAt(S.cellPos + 0.01); S.cellPos = (S.cellPos + v) % total; const after = kAt(S.cellPos + 0.01);
    if (after !== before) { S.cellSteps += (after - before + PATH.length) % PATH.length; S.tick = 1; }
    S.acc = (S.acc || 0) + dt; if (S.tick || S.acc > 0.5) { S.acc = 0; S.tick = 0; refresh(); if (after !== before && S.touched && ctx.onChange) ctx.onChange(); } else draw();
  });
  cv.draw = draw;
  S.cellPos = startOf(0) + 0.01;
  refresh();
  if (!ctx.reducedMotion) { S.playing = true; loop.start(); syncPlay(); }
  return {
    destroy() { loop.destroy(); cv.destroy(); wrap.remove(); },
    state() { const k = kAt(S.cellPos + 0.01); return { hr: S.hr, sv: S.sv, co: cardiacOutputL(S.hr, S.sv), exercise: S.exercise, place: PATH[k].id, oxygenated: PATH[k].o2, cellSteps: S.cellSteps, pathBuilt: S.built.length, path: [...S.built] }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const names = PATH.map((p) => p.name);
  const builders = [
    () => { const hr = r.int(55, 95), sv = r.int(55, 85), co = cardiacOutputL(hr, sv);
      return { q: `A heart beats **${hr} times a minute** and pumps **${sv} mL** of blood with each beat. What is the cardiac output in litres per minute?`, a: { kind: "num", value: +co.toFixed(3), tol: 0.011, unit: "L/min" }, unit: "L/min", data: { hr, sv },
        hints: ["Cardiac output = heart rate × stroke volume.", "Then change millilitres to litres: divide by 1000."], steps: [`$${hr} \\times ${sv} = ${hr * sv}$ mL/min`, `$${hr * sv} \\div 1000 = ${fmt(co, 3)}$ L/min`] }; },
    () => { const sv = r.int(6, 12) * 10, hr = r.pick([50, 60, 75, 80, 100, 120, 150]), coMl = hr * sv;
      return { q: `During a run, a heart pumps **${coMl.toLocaleString("en-US")} mL per minute** at **${hr} beats per minute**. What is the stroke volume (mL per beat)?`, a: { kind: "num", value: sv, unit: "mL" }, unit: "mL", data: { coMl, hr },
        hints: ["Stroke volume = cardiac output ÷ heart rate."], steps: [`$${coMl} \\div ${hr} = ${sv}$ mL per beat`] }; },
    () => { const i = r.int(0, PATH.length - 1), right = PATH[(i + 1) % PATH.length].name;
      const wrongs = r.shuffle(names.filter((n) => n !== right && n !== PATH[i].name));
      return mc(r, `Blood has just passed through the **${PATH[i].name.toLowerCase()}**. Where does it go next?`, right, wrongs,
        ["Blood goes body → right side of the heart → lungs → left side → body.", "Valves sit between each atrium and ventricle, and at each ventricle's exit."], [`After the ${PATH[i].name.toLowerCase()} comes the ${right.toLowerCase()}.`], { from: PATH[i].id }); },
    () => { const s = r.int(0, PATH.length - 5), items = PATH.slice(s, s + 5).map((p) => p.name);
      return orderProb(r, "Put these in the order a blood cell passes through them.", items,
        ["Oxygen-poor blood from the body enters the right atrium.", "Each ventricle pushes blood out through a valve into a big artery."], [items.join(" → ")], { start: PATH[s].id }); },
    () => mc(r, "Which blood vessel carries **oxygen-rich** blood?", "Pulmonary vein", ["Pulmonary artery", "Vena cava", "Veins from the legs"],
      ["Arteries usually carry oxygen-rich blood, but the lung vessels are the exception.", "Which vessel brings blood back from the lungs?"], ["The pulmonary veins bring freshly oxygenated blood from the lungs to the left atrium. The pulmonary artery is the odd artery out: it carries oxygen-poor blood to the lungs."], { topic: "o2" }),
    () => mc(r, "Why is the wall of the left ventricle much thicker than the right ventricle's?", "It must pump blood all the way round the body, not just to the nearby lungs",
      ["It holds more oxygen-poor blood", "It has to stop blood flowing backwards", "It pumps blood to the lungs, which are far away"],
      ["Compare where each ventricle sends its blood.", "A longer journey needs a stronger push."], ["The right ventricle only pushes blood next door to the lungs. The left ventricle must drive blood through every organ from head to toe, so it needs much thicker muscle."], { topic: "wall" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Heart & circulation", area: "science", category: "body",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"], icon: "❤️",
  desc: "Follow a blood cell through the four chambers, valves, lungs and body, and change heart rate and stroke volume to see the cardiac output.",
  topics: ["heart", "circulatory system", "blood", "blood vessels", "circulation", "cardiac output", "heart rate", "human body", "exercise", "lungs"],
  lesson: `# A double pump

Your heart is really **two pumps side by side**. The **right side** receives oxygen-poor blood from the body and pumps it to the **lungs**. The **left side** receives oxygen-rich blood from the lungs and pumps it to the **whole body**. Blood passes through the heart twice on every trip round, so this is called a **double circulation**.

Each side has an upper chamber (**atrium**) that collects blood and a lower chamber (**ventricle**) that pumps it out. One-way **valves** stop blood flowing backwards: the tricuspid and mitral (bicuspid) valves between atria and ventricles, and the pulmonary and aortic valves where blood leaves. The thump of a heartbeat is the sound of valves snapping shut.

The full route: body → vena cava → right atrium → tricuspid valve → right ventricle → pulmonary valve → pulmonary artery → lungs → pulmonary veins → left atrium → mitral valve → left ventricle → aortic valve → aorta → body.

**Cardiac output** is how much blood the heart pumps per minute: heart rate × stroke volume. At 70 beats/min and 70 mL per beat that is $70 \\times 70 = 4900$ mL, about 4.9 litres a minute: roughly all your blood every minute.

**What to try:** follow the highlighted cell (or step it place by place) and watch it change colour in the lungs and in the body. Build the path yourself. Then turn on exercise mode, or drag the sliders, and compare the cardiac output.`,
  mount,
  challenges: [
    { text: "Follow your blood cell **once all the way round** (14 places).", check: (s) => s.cellSteps >= 14, hint: "Let it flow, or press Move my cell to the next place 14 times." },
    { text: "Move your cell to the place where it **picks up oxygen**.", check: (s) => s.place === "lungs" && s.cellSteps > 0, hint: "Blood gains oxygen in the capillaries around the air sacs." },
    { text: "**Build the whole path** in order, starting in the body.", check: (s) => s.pathBuilt === 14, hint: "Right atrium comes before right ventricle; the lungs come between the right and left sides." },
    { text: "Raise the cardiac output above **15 L/min**, as in hard exercise.", check: (s) => s.co > 15, hint: "Both a faster heart rate and a bigger stroke volume help: try exercise mode, then push a slider." },
    { text: "Keep about **5 L/min** (±0.25) with a heart rate **below 60**, like a trained athlete at rest.", check: (s) => s.hr < 60 && Math.abs(s.co - 5) <= 0.25, hint: "A strong heart pumps more per beat. At 55 beats/min you need about 91 mL per beat." },
  ],
  quiz,
};
