// Relative dating: a cross-section of rock layers with fossils, igneous intrusions, faults and
// erosion surfaces. Use superposition and cross-cutting to put the events in order, oldest first.
import { makeRng } from "../engine/rng.js";

const ID = "fossils";
const P = "sim-fossils-";

/* ------------------------------------------------------------------ model (pure) */
const ROCKS = [
  { rock: "sandstone", color: "#e3b76f" }, { rock: "shale", color: "#8d939b" }, { rock: "limestone", color: "#d8d2bb" },
  { rock: "conglomerate", color: "#b8a589" }, { rock: "siltstone", color: "#bf946c" },
];
// fossils listed oldest → youngest (faunal succession)
const FOSSILS = ["trilobite", "brachiopod shell", "ammonite", "fern leaf", "dinosaur bone", "mammal tooth"];
const LETTERS = "ABCDEFG";
const EVENT_NAME = { intrusion: "Igneous intrusion (I)", fault: "Fault (F)", erosion: "Erosion surface (U)" };
const an = (w) => (/^[aeiou]/i.test(w) ? "an " : "a ") + w;
const EVENT_DESC = { intrusion: "magma squeezed into cracks and hardened", fault: "the rocks cracked and slipped", erosion: "rock was worn away, then new layers were laid on top" };

function makeScenario(r, opts = {}) {
  const n = opts.layers || r.int(3, 5);
  const layers = []; let prev = -1;
  const fos = r.sample(FOSSILS.map((_, i) => i), Math.min(n, FOSSILS.length)).sort((a, b) => a - b);
  for (let i = 0; i < n; i++) {
    let k = r.int(0, ROCKS.length - 1); if (k === prev) k = (k + 1) % ROCKS.length; prev = k;
    layers.push({ id: LETTERS[i], ...ROCKS[k], fossil: r.chance(0.75) ? FOSSILS[fos[i]] : null });
  }
  let kinds = opts.kinds || r.sample(["intrusion", "fault", "erosion"], r.int(1, 3));
  const free = Array.from({ length: n }, (_, i) => i);
  const events = [];
  if (kinds.includes("erosion")) { const g = r.int(0, n - 2); events.push({ id: "U", kind: "erosion", gap: g }); free.splice(free.indexOf(g), 1); }
  for (const kind of kinds.filter((k) => k !== "erosion")) { const g = r.pick(free); free.splice(free.indexOf(g), 1); events.push({ id: kind === "intrusion" ? "I" : "F", kind, gap: g }); }
  return { layers, events };
}
const itemIds = (s) => [...s.layers.map((l) => l.id), ...s.events.map((e) => e.id)];
function itemName(s, id) {
  const L = s.layers.find((l) => l.id === id); if (L) return `Layer ${L.id} (${L.rock}${L.fossil ? ", " + L.fossil : ""})`;
  const e = s.events.find((x) => x.id === id); return e ? EVENT_NAME[e.kind] : id;
}
// [older, younger] pairs from what the cross-section shows
function constraints(s) {
  const c = [], L = s.layers;
  for (let i = 0; i + 1 < L.length; i++) c.push([L[i].id, L[i + 1].id]);                       // superposition
  for (const e of s.events) {
    c.push([L[e.gap].id, e.id]);                                                                // it cuts / wears the layers below it
    if (e.gap + 1 < L.length) c.push([e.id, L[e.gap + 1].id]);                                  // and is covered by the next layer up
  }
  return c;
}
function solve(s) {
  const ids = itemIds(s), c = constraints(s), indeg = Object.fromEntries(ids.map((i) => [i, 0])), out = Object.fromEntries(ids.map((i) => [i, []]));
  for (const [a, b] of c) { out[a].push(b); indeg[b]++; }
  const order = []; let unique = true; let ready = ids.filter((i) => indeg[i] === 0);
  while (ready.length) {
    if (ready.length > 1) unique = false;
    const x = ready.shift(); order.push(x);
    for (const y of out[x]) if (--indeg[y] === 0) ready.push(y);
  }
  return { order, unique, valid: order.length === ids.length };
}
function describe(s) {
  const parts = [`From bottom to top the rock layers are ${s.layers.map((l) => `${l.id} (${l.rock}${l.fossil ? " with " + an(l.fossil) : ""})`).join(", ")}.`];
  const range = (g) => (g === 0 ? `layer ${s.layers[0].id}` : `layers ${s.layers[0].id} to ${s.layers[g].id}`);
  for (const e of s.events) {
    const above = s.layers[e.gap + 1];
    if (e.kind === "intrusion") parts.push(`An igneous intrusion (I) cuts through ${range(e.gap)}${above ? ` but not layer ${above.id}` : ""}.`);
    if (e.kind === "fault") parts.push(`A fault (F) breaks ${range(e.gap)}${above ? `, but layer ${above.id} lies unbroken across it` : ""}.`);
    if (e.kind === "erosion") parts.push(`An erosion surface (U, an unconformity) wears down the top of layer ${s.layers[e.gap].id}, and layer ${above.id} was laid on top of it.`);
  }
  return parts.join(" ");
}
// two worked examples with known answers (used by the tests)
const EXAMPLES = [
  { scenario: { layers: ["A", "B", "C", "D"].map((id) => ({ id, rock: "shale", fossil: null })), events: [{ id: "I", kind: "intrusion", gap: 1 }, { id: "F", kind: "fault", gap: 2 }] }, answer: ["A", "B", "I", "C", "F", "D"] },
  { scenario: { layers: ["A", "B", "C", "D"].map((id) => ({ id, rock: "sandstone", fossil: null })), events: [{ id: "U", kind: "erosion", gap: 2 }, { id: "I", kind: "intrusion", gap: 3 }] }, answer: ["A", "B", "C", "U", "D", "I"] },
  { scenario: { layers: ["A", "B", "C"].map((id) => ({ id, rock: "limestone", fossil: null })), events: [{ id: "F", kind: "fault", gap: 0 }, { id: "U", kind: "erosion", gap: 1 }] }, answer: ["A", "F", "B", "U", "C"] },
];
export const model = { ROCKS, FOSSILS, makeScenario, itemIds, itemName, constraints, solve, describe, EXAMPLES };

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
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);align-items:start}
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.3fr) minmax(280px,1fr)}}
.${P}list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.${P}item{display:grid;grid-template-columns:auto 1fr auto auto;gap:6px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:4px 6px;touch-action:none}
.${P}item.drag{opacity:.75;border-color:var(--accent)}
.${P}item.good{border-color:#16a34a;box-shadow:inset 4px 0 0 #16a34a}
.${P}item.badpos{border-color:#dc2626;box-shadow:inset 4px 0 0 #dc2626}
.${P}item.sel{outline:3px solid var(--accent)}
.${P}grip{cursor:grab;padding:6px 8px;color:var(--muted);font-size:1.1rem;user-select:none}
.${P}item .${P}btn{min-height:36px;min-width:36px;padding:2px 8px}
.${P}num{font-variant-numeric:tabular-nums;color:var(--muted);font-size:.8rem}
.${P}ok{color:#16a34a;font-weight:700}.${P}bad{color:#dc2626;font-weight:700}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { seed: 1, scn: null, order: [], solved: 0, solvedWith: new Set(), tapped: null, result: null, checked: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => Math.max(240, Math.min(w * 0.65, 460)), "Cross-section of rock layers with fossils and geological events");
  const list = h("ol", { class: P + "list", "aria-label": "Events, oldest at the top" });
  const msg = h("p", { class: P + "card", "aria-live": "polite" });
  const checkBtn = btn("Check my order", () => check());
  const newBtn = btn("New cross-section", () => { S.seed++; build(); changed(); });
  const hintBtn = btn("Show a clue", () => { const sol = solve(S.scn).order; const i = S.order.findIndex((id, k) => id !== sol[k]); msg.textContent = i < 0 ? "Your order already matches the evidence. Press Check." : `Clue: position ${i + 1} should be ${itemName(S.scn, sol[i])}.`; });
  const listCard = h("div", { class: P + "card" }, h("h3", null, "Oldest (first) at the top"), list, h("div", { class: P + "btns" }, checkBtn, hintBtn, newBtn));
  wrap.append(h("div", { class: P + "cols" }, stage, listCard), msg,
    h("p", { class: P + "note" }, "Tap the picture to identify a layer or feature. Drag the ☰ handle or use the ▲ ▼ buttons to reorder. Relative dating tells you the order of events, not their age in years (that needs radiometric dating)."));
  root.append(wrap);

  function build() {
    const r = makeRng(1000 + S.seed * 7919);
    S.scn = makeScenario(r); S.checked = false; S.result = null; S.tapped = null;
    const sol = solve(S.scn).order;
    let ord = r.shuffle(sol.slice()); for (let k = 0; k < 5 && ord.join() === sol.join(); k++) ord = r.shuffle(ord);
    S.order = ord; renderList(); msg.textContent = "Read the cross-section: lower layers formed first, and anything that cuts across rocks is younger than the rocks it cuts."; draw();
  }
  function renderList() {
    const sol = S.checked ? solve(S.scn).order : null;
    fill(list, ...S.order.map((id, i) => {
      const up = btn("▲", () => move(i, i - 1), { "aria-label": `Move ${itemName(S.scn, id)} earlier`, disabled: i === 0 });
      const dn = btn("▼", () => move(i, i + 1), { "aria-label": `Move ${itemName(S.scn, id)} later`, disabled: i === S.order.length - 1 });
      const grip = h("span", { class: P + "grip", "aria-hidden": "true" }, "☰");
      const li = h("li", { class: P + "item" + (sol ? (sol[i] === id ? " good" : " badpos") : "") + (S.tapped === id ? " sel" : ""), "data-id": id }, grip, h("span", null, h("span", { class: P + "num" }, `${i + 1}. `), itemName(S.scn, id)), up, dn);
      grip.addEventListener("pointerdown", (e) => startDrag(e, li));
      return li;
    }));
  }
  function move(i, j) { if (j < 0 || j >= S.order.length) return; const [x] = S.order.splice(i, 1); S.order.splice(j, 0, x); S.checked = false; renderList(); const b = list.children[j] && list.children[j].querySelectorAll("button")[j < i ? 0 : 1]; if (b && !b.disabled) b.focus(); changed(); }
  function startDrag(e, li) {
    e.preventDefault(); li.setPointerCapture(e.pointerId); li.classList.add("drag");
    const mv = (ev) => {
      const items = [...list.children]; const from = items.indexOf(li);
      let to = items.findIndex((el) => { const r = el.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); if (to < 0) to = items.length - 1;
      if (to > from) to--; if (to !== from && to >= 0) { const [x] = S.order.splice(from, 1); S.order.splice(to, 0, x); list.insertBefore(li, list.children[to + (to > from ? 1 : 0)] || null); }
    };
    const up = () => { li.removeEventListener("pointermove", mv); li.removeEventListener("pointerup", up); li.removeEventListener("pointercancel", up); S.checked = false; renderList(); changed(); };
    li.addEventListener("pointermove", mv); li.addEventListener("pointerup", up); li.addEventListener("pointercancel", up);
  }
  function check() {
    const sol = solve(S.scn).order, ok = sol.join() === S.order.join();
    S.checked = true; S.result = ok;
    if (ok) { S.solved++; for (const e of S.scn.events) S.solvedWith.add(e.kind); fill(msg, h("span", { class: P + "ok" }, "Correct! "), `You read the rocks like a geologist. Solved: ${S.solved}. Try a new cross-section.`); }
    else { const wrong = S.order.filter((id, k) => id !== sol[k]).length; fill(msg, h("span", { class: P + "bad" }, "Not yet. "), `${wrong} item${wrong === 1 ? " is" : "s are"} in the wrong place (red). Remember: lower layers are older; an intrusion or fault is younger than every layer it cuts and older than layers lying unbroken on top of it.`); }
    renderList(); changed();
  }

  // ---------- drawing
  function geo() {
    const W = cv.w, H = cv.h, n = S.scn.layers.length, top = H * 0.16, bot = H, th = (bot - top) / n;
    const fault = S.scn.events.find((e) => e.kind === "fault"), intr = S.scn.events.find((e) => e.kind === "intrusion"), ero = S.scn.events.find((e) => e.kind === "erosion");
    const yTop = (i) => bot - (i + 1) * th, yBot = (i) => bot - i * th; // layer i band
    return { W, H, n, top, bot, th, yTop, yBot, fault, intr, ero, fx: W * 0.64, slip: th * 0.45, dx: W * 0.26, dw: Math.max(12, W * 0.045) };
  }
  const faultX = (G, y) => G.fx + (y - G.top) * 0.28;
  function erosionY(G, x) { const y = G.yTop(G.ero.gap) + 6 + Math.sin(x / 23) * 4 + Math.sin(x / 9) * 2; return G.fault && G.fault.gap > G.ero.gap && x > faultX(G, y) ? y + G.slip : y; }
  function drawFossil(g, kind, x, y) {
    g.strokeStyle = "rgba(40,30,20,.85)"; g.fillStyle = "rgba(40,30,20,.25)"; g.lineWidth = 1.4;
    if (kind === "trilobite") { g.beginPath(); g.ellipse(x, y, 6, 9, 0, 0, Math.PI * 2); g.fill(); g.stroke(); for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x - 6, y + k * 3); g.lineTo(x + 6, y + k * 3); g.stroke(); } }
    else if (kind === "ammonite") { g.beginPath(); for (let a = 0; a < 14; a += 0.3) { const r = 1 + a * 0.6; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } g.stroke(); }
    else if (kind === "brachiopod shell") { g.beginPath(); g.moveTo(x - 7, y + 4); g.quadraticCurveTo(x, y - 10, x + 7, y + 4); g.closePath(); g.fill(); g.stroke(); for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + k * 5, y - 3); g.stroke(); } }
    else if (kind === "fern leaf") { g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x, y - 8); g.stroke(); for (let k = -6; k <= 6; k += 3) { g.beginPath(); g.moveTo(x, y + k); g.lineTo(x - 5, y + k - 3); g.moveTo(x, y + k); g.lineTo(x + 5, y + k - 3); g.stroke(); } }
    else if (kind === "dinosaur bone") { g.lineWidth = 3; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.stroke(); g.lineWidth = 1.4; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 8, y - 2, 2.5, 0, Math.PI * 2); g.arc(x + s * 8, y + 2, 2.5, 0, Math.PI * 2); g.fill(); g.stroke(); } }
    else if (kind === "mammal tooth") { g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y - 5); g.lineTo(x + 4, y + 2); g.lineTo(x + 2, y + 7); g.lineTo(x, y + 2); g.lineTo(x - 2, y + 7); g.lineTo(x - 4, y + 2); g.closePath(); g.fill(); g.stroke(); }
    g.lineWidth = 1;
  }
  function band(g, G, i, shift) {
    const L = S.scn.layers[i], y0 = G.yTop(i) + shift, hgt = G.th;
    g.fillStyle = L.color; g.fillRect(0, y0, G.W, hgt);
    g.fillStyle = "rgba(0,0,0,.08)";
    if (L.rock === "sandstone" || L.rock === "siltstone") for (let k = 0; k < G.W; k += 9) for (let j = 4; j < hgt; j += 8) g.fillRect(k + (j % 2) * 4, y0 + j, 1.5, 1.5);
    if (L.rock === "shale") for (let j = 5; j < hgt; j += 6) g.fillRect(0, y0 + j, G.W, 1);
    if (L.rock === "limestone") for (let j = 0; j < hgt; j += 12) for (let k = (j / 12 % 2) * 14; k < G.W; k += 28) g.fillRect(k, y0 + j, 1, 12);
    if (L.rock === "conglomerate") for (let k = 6; k < G.W; k += 17) { g.beginPath(); g.ellipse(k, y0 + hgt * (0.3 + 0.4 * ((k * 7) % 3) / 3), 4, 3, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.moveTo(0, y0); g.lineTo(G.W, y0); g.stroke();
    if (L.fossil) for (const fx of [0.12, 0.46, 0.84]) drawFossil(g, L.fossil, G.W * fx, y0 + hgt / 2);
    g.font = "bold 13px system-ui, sans-serif"; g.fillStyle = "#111827"; g.textAlign = "left"; g.fillText(L.id, 6, y0 + 15);
  }
  function draw() {
    const g = cv.g; if (!cv.w || !S.scn) return;
    const G = geo(), { W, H } = G;
    g.fillStyle = "#cfe8fb"; g.fillRect(0, 0, W, H);
    const fault = G.fault;
    // layers: anything at or below the fault's gap is offset on the right-hand block
    for (let i = 0; i < G.n; i++) {
      const cut = fault && i <= fault.gap;
      if (!cut) { band(g, G, i, 0); continue; }
      g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(faultX(G, 0), 0); g.lineTo(faultX(G, H), H); g.lineTo(0, H); g.closePath(); g.clip(); band(g, G, i, 0); g.restore();
      g.save(); g.beginPath(); g.moveTo(faultX(G, 0), 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(faultX(G, H), H); g.closePath(); g.clip(); band(g, G, i, G.slip); g.restore();
    }
    // the layer above a fault fills the dropped block (or the sky shows a step if nothing covers it)
    if (fault && fault.gap + 1 < G.n) { const L = S.scn.layers[fault.gap + 1]; g.save(); g.beginPath(); g.moveTo(faultX(G, 0), 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(faultX(G, H), H); g.closePath(); g.clip(); g.fillStyle = L.color; g.fillRect(0, G.yTop(fault.gap) - 0.5, W, G.slip + 1); g.restore(); }
    // erosion surface: wavy, eating into the top of its layer
    if (G.ero) { const L = S.scn.layers[G.ero.gap + 1]; g.fillStyle = L.color; g.beginPath(); g.moveTo(0, G.yTop(G.ero.gap) - 1); for (let x = 0; x <= W; x += 4) g.lineTo(x, erosionY(G, x)); g.lineTo(W, G.yTop(G.ero.gap) - 1); g.closePath(); g.fill();
      g.strokeStyle = "#7c2d12"; g.lineWidth = 2.5; g.beginPath(); for (let x = 0; x <= W; x += 4) x ? g.lineTo(x, erosionY(G, x)) : g.moveTo(x, erosionY(G, x)); g.stroke(); g.lineWidth = 1;
      g.fillStyle = "#7c2d12"; g.font = "bold 13px system-ui, sans-serif"; g.textAlign = "right"; g.fillText("U", W - 6, erosionY(G, W - 6) - 4); }
    // intrusion (dike) from the bottom to the top of its gap layer
    if (G.intr) {
      const yT = G.yTop(G.intr.gap);
      g.fillStyle = "#7f1d1d"; g.beginPath(); g.moveTo(G.dx - G.dw / 2, G.bot); g.lineTo(G.dx - G.dw * 0.3, yT + 6); g.quadraticCurveTo(G.dx, yT - 2, G.dx + G.dw * 0.35, yT + 4); g.lineTo(G.dx + G.dw / 2, G.bot); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,180,160,.5)"; for (let y = yT + 10; y < G.bot; y += 9) g.fillRect(G.dx - 3 + ((y * 3) % 7) - 3, y, 3, 2);
      g.font = "bold 13px system-ui, sans-serif"; g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText("I", G.dx, G.bot - 10);
    }
    // fault line
    if (fault) { const yT = G.yTop(fault.gap); g.strokeStyle = "#111827"; g.lineWidth = 3; g.beginPath(); g.moveTo(faultX(G, G.bot), G.bot); g.lineTo(faultX(G, yT), yT); g.stroke(); g.lineWidth = 1;
      g.fillStyle = "#111827"; g.font = "bold 13px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("F", faultX(G, G.bot - 20) + 6, G.bot - 20);
      g.font = "16px system-ui, sans-serif"; g.fillText("↓", faultX(G, yT + G.th) + 10, yT + G.th); g.fillText("↑", faultX(G, yT + G.th) - 22, yT + G.th); }
    // ground surface & highlight
    g.fillStyle = "#4d9f45"; g.fillRect(0, G.yTop(G.n - 1) - 4, W, 4);
    if (S.tapped) { g.strokeStyle = "#ec4899"; g.lineWidth = 3; const L = S.scn.layers.findIndex((l) => l.id === S.tapped); if (L >= 0) g.strokeRect(2, G.yTop(L) + 2, W - 4, G.th - 4); g.lineWidth = 1; }
    g.fillStyle = "#0f172a"; g.font = "12px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("Cross-section (side view of the rocks)", 8, 16);
    if (S.tapped) { g.textAlign = "right"; g.fillText("Selected: " + itemName(S.scn, S.tapped), W - 8, 16); }
  }
  cv.c.addEventListener("pointerdown", (e) => {
    const r = cv.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, G = geo();
    let hit = null;
    if (G.intr && Math.abs(x - G.dx) < G.dw * 0.7 && y > G.yTop(G.intr.gap)) hit = "I";
    else if (G.fault && Math.abs(x - faultX(G, y)) < 10 && y > G.yTop(G.fault.gap)) hit = "F";
    else if (G.ero && Math.abs(y - erosionY(G, x)) < 8) hit = "U";
    else { const shift = G.fault && x > faultX(G, y) ? G.slip : 0; for (let i = 0; i < G.n; i++) { const cut = G.fault && i <= G.fault.gap; const s = cut ? shift : 0; if (y >= G.yTop(i) + s && y < G.yBot(i) + s) hit = S.scn.layers[i].id; } }
    if (hit) { S.tapped = hit; const sol = solve(S.scn).order; msg.textContent = `${itemName(S.scn, hit)}: ${hit === sol[0] ? "the oldest thing here!" : S.scn.events.find((ev) => ev.id === hit) ? EVENT_DESC[S.scn.events.find((ev) => ev.id === hit).kind] + "." : "a sedimentary layer."}`; renderList(); draw(); changed(); }
  });
  cv.draw = draw;
  build();
  return {
    destroy() { cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const sol = solve(S.scn).order; return { order: S.order.slice(), solution: sol, correct: sol.join() === S.order.join(), checked: S.checked, solved: S.solved, solvedWith: [...S.solvedWith], tapped: S.tapped, oldest: sol[0], kinds: S.scn.events.map((e) => e.kind) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const s = makeScenario(r), sol = solve(s).order, i = r.int(0, sol.length - 2), j = r.int(i + 1, sol.length - 1), a = sol[i], b = sol[j];
      const pair = r.shuffle([a, b]);
      return mc(r, `${describe(s)}\n\nWhich formed or happened **first**?`, itemName(s, a), [itemName(s, pair[0] === a ? pair[1] : pair[0])],
        ["Lower layers are older (superposition).", "Something that cuts through rocks is younger than the rocks it cuts (cross-cutting)."], [`The full order, oldest first: ${sol.map((x) => (s.layers.find((l) => l.id === x) ? x : s.events.find((e) => e.id === x).kind)).join(" → ")}. So ${itemName(s, a)} came first.`], { scenario: s, a, b }); },
    () => { const s = makeScenario(r, { kinds: ["intrusion", ...(r.chance(0.5) ? ["fault"] : [])] }), sol = solve(s).order;
      return { q: `${describe(s)}\n\nPut all the layers and events in order from **oldest** to **youngest**.`, choices: r.shuffle(sol.map((x) => itemName(s, x))), a: null, hints: ["Start with the bottom layer.", "Place the intrusion right after the youngest layer it cuts."], steps: [`Oldest to youngest: ${sol.map((x) => itemName(s, x)).join(" → ")}.`], data: { scenario: s, solution: sol } }; },
    () => mc(r, "What does the **law of superposition** say?", "In undisturbed layers, the oldest rocks are at the bottom", ["The youngest rocks are always at the bottom", "Fossils are always the same age as the rocks around them", "Rock layers form side by side, not on top of each other"],
      ["Think about how sediment builds up over time.", "Each new layer settles on top of the ones before."], ["Sediment settles in layers, each on top of the last, so in undisturbed rock the bottom layer is oldest and the top is youngest."], { law: "superposition" }),
    () => mc(r, "A dike of igneous rock cuts through layers A, B and C. What can you say?", "The dike is younger than layers A, B and C", ["The dike is older than all three layers", "The dike is the same age as layer B", "You can't say anything about its age"],
      ["The rocks had to be there before something could cut through them.", "This is the law of cross-cutting relationships."], ["You can only cut something that already exists, so the dike formed after layers A, B and C."], { law: "cross-cutting" }),
    () => { const i = r.int(0, FOSSILS.length - 2), j = r.int(i + 1, FOSSILS.length - 1);
      return mc(r, `In undisturbed rock, a layer with **${FOSSILS[i]}** fossils lies below a layer with **${FOSSILS[j]}** fossils. Which fossil is older?`, `The ${FOSSILS[i]}`, [`The ${FOSSILS[j]}`, "They are the same age", "You can't tell from the layers"],
        ["Which layer formed first?", "Fossils are as old as the layer they were buried in."], [`The lower layer formed first, so the ${FOSSILS[i]} is older. Fossils appear in a consistent order worldwide (faunal succession), which lets geologists match layers in different places.`], { lower: FOSSILS[i], upper: FOSSILS[j] }); },
  ];
  const out = r.sample(builders, 4).map((b) => b());
  // order problems: answer lists the choice indices in the correct sequence
  for (const p of out) if (p.a === null) { const sol = p.data.solution.map((x) => model.itemName(p.data.scenario, x)); p.a = { kind: "order", order: sol.map((t) => p.choices.indexOf(t)) }; }
  return out;
}

export default {
  id: ID, title: "Rock layers & relative dating", area: "science", category: "earth",
  grades: ["4", "5", "6", "7", "8", "9"], icon: "🦴",
  desc: "Read a cross-section of rock layers, fossils, intrusions, faults and erosion, and put Earth's history in order.",
  lesson: `# Reading the story in the rocks

Geologists work out the **order** of past events from a few simple rules:

- **Superposition:** sediment piles up in layers, so in undisturbed rock the lowest layer is the oldest and the top is the youngest.
- **Cross-cutting relationships:** anything that cuts through rock (an igneous **intrusion** of magma, or a **fault** where rocks broke and slipped) is younger than every layer it cuts, and older than layers lying unbroken on top of it.
- **Unconformities:** a wavy **erosion surface** shows a time when rock was worn away before new layers were laid down, so some of the record is missing.
- **Faunal succession:** fossils appear in the same order everywhere (trilobites long before dinosaurs, dinosaurs before most mammals), so fossils help match layers from place to place.

This gives **relative** ages (which came first), not ages in years. Absolute ages come from radioactive decay in igneous rocks.

**Try it:** tap features in the picture, then drag the list into order, oldest first, and press Check.`,
  mount,
  challenges: [
    { text: "Tap the **oldest** rock layer in the cross-section.", check: (s) => s.tapped && s.tapped === s.oldest, hint: "Superposition: the oldest layer is at the bottom." },
    { text: "Put a cross-section's events in the **correct order** and press Check.", check: (s) => s.solved >= 1, hint: "Start with the bottom layer, then work upward, slotting each cutting event in after the youngest layer it cuts." },
    { text: "Solve a cross-section that includes an **igneous intrusion**.", check: (s) => s.solvedWith.includes("intrusion"), hint: "Press New cross-section until you see the dark red dike (I)." },
    { text: "Solve a cross-section with a **fault** or an **erosion surface**.", check: (s) => s.solvedWith.includes("fault") || s.solvedWith.includes("erosion"), hint: "A fault (F) is younger than the layers it breaks; an erosion surface (U) comes before the layer laid on top of it." },
    { text: "Solve **3** cross-sections.", check: (s) => s.solved >= 3, hint: "After each correct answer, press New cross-section." },
  ],
  quiz,
};
