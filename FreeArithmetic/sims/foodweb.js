// FreeArithmetic sim: Food web & energy pyramid. Pure model exported for tests; DOM only inside mount().
// Population model: logistic producers; consumers eat with a saturating (type III) response and
// crowding interference, convert part of what they eat into new biomass and die at a steady rate.

/* ------------------------------------------------------------------ model */
const SPECIES = [
  { id: "grass", name: "Grass", icon: "🌾", level: 1, prey: [], r: 0.8, K: 120, B0: 80 },
  { id: "shrub", name: "Berry shrubs", icon: "🌳", level: 1, prey: [], r: 0.4, K: 80, B0: 50 },
  { id: "insect", name: "Grasshoppers", icon: "🦗", level: 2, prey: ["grass"], a: 0.0006, m: 0.1, c: 0.03, e: 0.35, B0: 15 },
  { id: "rabbit", name: "Rabbits", icon: "🐇", level: 2, prey: ["grass", "shrub"], a: 0.0004, m: 0.08, c: 0.04, e: 0.3, B0: 10 },
  { id: "mouse", name: "Mice", icon: "🐁", level: 2, prey: ["grass", "shrub"], a: 0.0004, m: 0.09, c: 0.04, e: 0.3, B0: 10 },
  { id: "frog", name: "Frogs", icon: "🐸", level: 3, prey: ["insect"], a: 0.01, m: 0.06, c: 0.3, e: 0.15, B0: 4 },
  { id: "bird", name: "Songbirds", icon: "🐦", level: 3, prey: ["insect", "grass"], a: 0.006, m: 0.06, c: 0.3, e: 0.15, B0: 4 },
  { id: "fox", name: "Foxes", icon: "🦊", level: 3, prey: ["rabbit", "mouse", "bird"], a: 0.01, m: 0.05, c: 0.6, e: 0.12, B0: 2 },
  { id: "snake", name: "Snakes", icon: "🐍", level: 4, prey: ["mouse", "frog"], a: 0.01, m: 0.05, c: 0.6, e: 0.12, B0: 2 },
  { id: "hawk", name: "Hawks", icon: "🦅", level: 4, prey: ["mouse", "snake", "rabbit", "bird"], a: 0.01, m: 0.04, c: 0.8, e: 0.12, B0: 1 },
];
const SP = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
const EXTINCT = 0.01, CAP = 1e4;
const initial = (present = SPECIES.map((s) => s.id)) => Object.fromEntries(SPECIES.map((s) => [s.id, present.includes(s.id) ? s.B0 : 0]));
const predatorsOf = (id) => SPECIES.filter((s) => s.prey.includes(id)).map((s) => s.id);
// One Euler step. pops: {id: biomass}; opts.present: Set of ids allowed; opts.kScale: producer capacity multiplier.
function step(pops, dt = 0.1, opts = {}) {
  const present = opts.present || new Set(SPECIES.map((s) => s.id)), kScale = opts.kScale ?? 1;
  const d = Object.fromEntries(SPECIES.map((s) => [s.id, 0]));
  for (const s of SPECIES) {
    const B = pops[s.id] || 0;
    if (!present.has(s.id) || B <= 0) continue;
    if (!s.prey.length) { d[s.id] += s.r * B * (1 - B / (s.K * kScale)); continue; }
    const prey = s.prey.filter((p) => present.has(p) && pops[p] > 0);
    const F = prey.reduce((t, p) => t + s.a * pops[p] * pops[p], 0);
    const den = 1 + F + s.c * B;
    let gain = 0;
    for (const p of prey) { const take = (s.a * pops[p] * pops[p] * B) / den; d[p] -= take; gain += take; }
    d[s.id] += s.e * gain - s.m * B;
  }
  const out = {};
  for (const s of SPECIES) {
    let v = (pops[s.id] || 0) + d[s.id] * dt;
    if (!present.has(s.id) || !(v > EXTINCT) || !Number.isFinite(v)) v = 0;
    out[s.id] = Math.min(CAP, v);
  }
  return out;
}
function run(pops, time, opts = {}, dt = 0.1) {
  let p = pops;
  for (let i = 0, n = Math.round(time / dt); i < n; i++) p = step(p, dt, opts);
  return p;
}
function pyramid(pops) {
  const lv = [0, 0, 0, 0];
  for (const s of SPECIES) lv[s.level - 1] += pops[s.id] || 0;
  return lv;
}
// Energy reaching level n if each transfer passes on about 10 %.
const energyAt = (base, level, eff = 0.1) => base * eff ** (level - 1);
export const model = { SPECIES, initial, step, run, pyramid, energyAt, predatorsOf, EXTINCT };

/* ----------------------------------------------------------- tiny DOM kit */
function h(tag, attrs, ...kids) {
  const [t, ...cls] = tag.split(".");
  const e = document.createElement(t || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.4fr) minmax(280px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P} svg,.${P} canvas{display:block;width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}
function fitCanvas(cv, onSize) {
  const ro = new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d));
    const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); onSize(r.width, r.height);
  });
  ro.observe(cv);
  return ro;
}

/* ------------------------------------------------------------------- view */
const ID = "foodweb", P = "sim-foodweb";
const COL = { grass: "#65a30d", shrub: "#15803d", insect: "#a3e635", rabbit: "#a8a29e", mouse: "#78716c", frog: "#22c55e", bird: "#38bdf8", fox: "#f97316", snake: "#ca8a04", hawk: "#7c3aed" };
// node positions in % of the web box
const POS = { hawk: [72, 10], snake: [40, 22], fox: [86, 36], frog: [14, 42], bird: [58, 44], insect: [16, 66], mouse: [48, 68], rabbit: [80, 66], grass: [28, 90], shrub: [70, 90] };
const LEVEL_NAMES = ["Producers", "Primary consumers", "Secondary consumers", "Tertiary consumers"];
const CSS = baseCSS(P) + `
.${P}-web{position:relative;aspect-ratio:4/3;max-height:52vh;width:100%;margin:0 auto}
.${P}-web svg{position:absolute;inset:0;width:100%;height:100%}
.${P}-node{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:1px;font:inherit;font-size:.78em;padding:3px 6px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;min-width:52px;touch-action:manipulation}
.${P}-node span{font-size:1.7em;line-height:1}
.${P}-node[aria-pressed="true"]{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent)}
.${P}-node[data-gone="1"]{opacity:.35;text-decoration:line-through}
.${P}-node:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-pb{width:44px;height:5px;background:var(--line);border-radius:3px;overflow:hidden}.${P}-pb i{display:block;height:100%}
.${P}-graph{height:150px}
.${P}-pyr{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:.8em}
.${P}-pyr{align-items:stretch}.${P}-pyr>div{display:flex;flex-direction:column;align-items:center}
.${P}-pyr i{display:block;height:14px;border-radius:5px;min-width:3px;transition:width .3s;border:1px solid rgba(0,0,0,.25)}
.${P}[data-still="1"] .${P}-pyr i{transition:none}
.${P}-stage{container-type:inline-size}
@container (max-width:460px){.${P}-node{font-size:.66em;min-width:42px;padding:2px 4px}.${P}-node span{font-size:1.5em}.${P}-pb{width:34px}}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const still = !!ctx.reducedMotion;
  const S = { pops: initial(), t: 0, removed: new Set(), drought: false, droughtTime: 0, sel: null, running: false, hist: [] };
  const present = () => new Set(SPECIES.map((s) => s.id).filter((id) => !S.removed.has(id)));
  const NS = "http://www.w3.org/2000/svg";
  const arrows = document.createElementNS(NS, "svg");
  arrows.setAttribute("viewBox", "0 0 100 75"); arrows.setAttribute("preserveAspectRatio", "none"); arrows.setAttribute("aria-hidden", "true");
  const web = h(`div.${P}-web`, { role: "group", "aria-label": "Food web: arrows point from food to the animal that eats it" }, arrows);
  const nodes = {};
  for (const s of SPECIES) {
    nodes[s.id] = h(`button.${P}-node`, { type: "button", style: `left:${POS[s.id][0]}%;top:${POS[s.id][1]}%`, "aria-pressed": "false", onclick: () => { S.sel = S.sel === s.id ? null : s.id; render(); changed(); } },
      h("span", { "aria-hidden": "true" }, s.icon), s.name, h(`div.${P}-pb`, { "aria-hidden": "true" }, h("i", { style: `background:${COL[s.id]}` })));
    web.append(nodes[s.id]);
  }
  const cv = h(`canvas.${P}-graph`, { role: "img", "aria-label": "Population graph over time" });
  const pyr = h(`div.${P}-pyr`, { role: "img" });
  const info = h(`div.${P}-card`, { "aria-live": "polite" });
  const tEl = h(`span.${P}-label`);
  const runBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.running = !S.running; if (S.running) start(); else stop(); render(); } }, "Run");
  const adv = (n) => h(`button.${P}-btn`, { type: "button", onclick: () => { advance(n); render(); changed(); } }, `+${n} time`);
  const droughtBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.drought = !S.drought; render(); changed(); } }, "Drought");
  const wrap = h(`div.${P}`, { "data-still": still ? "1" : "0" },
    h(`div.${P}-stage`, {}, web),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, still ? null : runBtn, adv(10), adv(50), droughtBtn,
        h(`button.${P}-btn`, { type: "button", onclick: () => { stop(); Object.assign(S, { pops: initial(), t: 0, removed: new Set(), drought: false, droughtTime: 0, sel: null, running: false, hist: [] }); render(); changed(); } }, "Reset"), tEl),
      info,
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Populations (biomass units) over time"), cv),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, { style: "margin-bottom:4px" }, "Biomass pyramid now (bar width) · energy passed up (≈10% per level)"), pyr)));
  root.append(wrap);
  function advance(time) {
    const dt = 0.1, n = Math.round(time / dt);
    const opts = { present: present(), kScale: S.drought ? 0.35 : 1 };
    for (let i = 0; i < n; i++) {
      S.pops = step(S.pops, dt, opts);
      S.t = Math.round((S.t + dt) * 10) / 10;
      if (S.drought) S.droughtTime += dt;
      if (Math.abs(S.t * 2 - Math.round(S.t * 2)) < 1e-6) { S.hist.push({ ...S.pops }); if (S.hist.length > 400) S.hist.shift(); }
    }
  }
  let W = 300, H = 150;
  const ro = fitCanvas(cv, (w, hh) => { W = w; H = hh; graph(); });
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function graph() {
    const g = cv.getContext("2d");
    g.clearRect(0, 0, W, H);
    const hist = S.hist.length ? S.hist : [S.pops];
    const max = Math.max(10, ...hist.flatMap((p) => SPECIES.map((s) => p[s.id])));
    g.strokeStyle = css("--line", "#ccc"); g.lineWidth = 1;
    g.beginPath(); g.moveTo(28, 4); g.lineTo(28, H - 16); g.lineTo(W - 4, H - 16); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "10px system-ui,sans-serif";
    g.fillText(Math.round(max), 2, 12); g.fillText("0", 14, H - 16); g.fillText("time →", W - 44, H - 4);
    for (const s of SPECIES) {
      g.strokeStyle = COL[s.id]; g.lineWidth = S.sel === s.id ? 3.5 : S.sel ? 1 : 1.8; g.globalAlpha = S.sel && S.sel !== s.id ? 0.45 : 1;
      g.beginPath();
      hist.forEach((p, i) => { const x = 28 + ((W - 32) * i) / Math.max(1, 399), y = H - 16 - ((H - 22) * p[s.id]) / max; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function render() {
    const pr = present();
    runBtn.textContent = S.running ? "Pause" : "Run";
    runBtn.setAttribute("aria-pressed", String(S.running));
    droughtBtn.setAttribute("aria-pressed", String(S.drought));
    tEl.textContent = `time ${Math.floor(S.t)}`;
    const maxB = { 1: 120, 2: 40, 3: 15, 4: 8 };
    let a = `<defs><marker id="${P}-ah" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L6 3 L0 6z" fill="var(--muted)"/></marker></defs>`;
    for (const s of SPECIES) for (const p of s.prey) {
      const [x1, y1] = POS[p], [x2, y2] = POS[s.id];
      const live = pr.has(s.id) && pr.has(p) && S.pops[s.id] > 0 && S.pops[p] > 0;
      const hi = S.sel && (S.sel === s.id || S.sel === p);
      const k = 0.78;
      a += `<line x1="${x1}" y1="${y1 * 0.75}" x2="${x1 + (x2 - x1) * k}" y2="${(y1 + (y2 - y1) * k) * 0.75}" stroke="${hi ? "var(--accent)" : "var(--muted)"}" stroke-width="${hi ? 0.7 : 0.35}" opacity="${live ? (S.sel && !hi ? 0.25 : 0.9) : 0.15}" marker-end="url(#${P}-ah)"/>`;
    }
    arrows.innerHTML = a;
    for (const s of SPECIES) {
      const n = nodes[s.id], B = S.pops[s.id];
      n.setAttribute("aria-pressed", String(S.sel === s.id));
      n.dataset.gone = B <= 0 ? "1" : "0";
      n.querySelector("i").style.width = `${Math.min(100, (100 * B) / maxB[s.level])}%`;
      n.setAttribute("aria-label", `${s.name}: ${B > 0 ? B.toFixed(1) + " units" : S.removed.has(s.id) ? "removed" : "extinct"}`);
    }
    if (S.sel) {
      const s = SP[S.sel], B = S.pops[s.id], eats = s.prey.map((p) => SP[p].name.toLowerCase()), by = predatorsOf(s.id).map((p) => SP[p].name.toLowerCase());
      info.innerHTML = "";
      info.append(h(`div.${P}-big`, {}, `${s.icon} ${s.name}`),
        h("div", {}, `${LEVEL_NAMES[s.level - 1].replace(/s$/, "")} · population ${B > 0 ? B.toFixed(1) : S.removed.has(s.id) ? "removed" : "extinct"}`),
        h(`div.${P}-label`, {}, s.prey.length ? `Eats: ${eats.join(", ")}.` : "Makes its own food from sunlight (photosynthesis)."),
        h(`div.${P}-label`, {}, by.length ? `Eaten by: ${by.join(", ")}.` : "Nothing in this web eats it."),
        h(`div.${P}-row`, { style: "margin-top:6px" }, h(`button.${P}-btn`, { type: "button", onclick: () => {
          if (S.removed.has(s.id)) { S.removed.delete(s.id); S.pops[s.id] = s.B0; } else { S.removed.add(s.id); S.pops[s.id] = 0; }
          render(); changed();
        } }, S.removed.has(s.id) || B <= 0 ? `Bring back ${s.name.toLowerCase()}` : `Remove ${s.name.toLowerCase()}`)));
    } else {
      info.innerHTML = `<div class="${P}-big">Tap a species</div><div class="${P}-label">Arrows show the direction energy flows: from the food to the eater. Remove a species, then run time forward and watch the others respond.</div>`;
    }
    const lv = pyramid(S.pops), maxL = Math.max(1, ...lv);
    pyr.innerHTML = [3, 2, 1, 0].map((i) => `<div><span>${LEVEL_NAMES[i]}: ${lv[i].toFixed(0)} · ${[100, 10, 1, 0.1][i]}% energy</span><i style="width:${Math.max(1, (100 * lv[i]) / maxL)}%;background:${["#86efac", "#fde68a", "#fdba74", "#c4b5fd"][i]}"></i></div>`).join("");
    pyr.setAttribute("aria-label", "Biomass pyramid: " + LEVEL_NAMES.map((n, i) => `${n} ${lv[i].toFixed(0)}`).join(", "));
    graph();
  }
  let raf = 0, last = 0;
  function tick(t) {
    const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
    acc += dt * (ctx.lowEnd ? 4 : 6);
    if (acc >= 0.5) { advance(Math.floor(acc * 2) / 2); acc -= Math.floor(acc * 2) / 2; render(); changed(); }
    raf = requestAnimationFrame(tick);
  }
  let acc = 0;
  const start = () => { if (!raf && S.running && !document.hidden && !still) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  S.hist.push({ ...S.pops });
  render();
  return {
    destroy() { stop(); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() {
      const alive = SPECIES.filter((s) => S.pops[s.id] > 0).map((s) => s.id);
      return { t: S.t, pops: { ...S.pops }, alive, removed: [...S.removed], drought: S.drought, droughtTime: S.droughtTime, selected: S.sel, collapsed: alive.length === 0 };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
function quiz(r) {
  const animals = SPECIES.filter((s) => s.prey.length);
  const makers = [
    () => {
      const s = r.pick(animals), food = r.pick(s.prey);
      return mc(r, { q: `In this food web, which of these does **${s.name.toLowerCase()}** eat?`, correct: SP[food].name, wrongs: SPECIES.filter((x) => !s.prey.includes(x.id) && x.id !== s.id).map((x) => x.name),
        hints: ["Arrows point from the food to the eater.", `Look for arrows that end at ${s.name.toLowerCase()}.`],
        steps: [`${s.name} eat: ${s.prey.map((p) => SP[p].name.toLowerCase()).join(", ")}.`], data: { id: s.id, food } });
    },
    () => {
      const [pred, prey] = r.pick([["fox", "rabbit"], ["frog", "insect"], ["snake", "mouse"], ["hawk", "snake"], ["fox", "bird"]]);
      return mc(r, { q: `If all the ${SP[pred].name.toLowerCase()} were removed from the web, what would most likely happen to the ${SP[prey].name.toLowerCase()} at first?`,
        correct: "Their population would increase", wrongs: ["Their population would decrease", "Their population would stay exactly the same", "They would immediately go extinct"],
        hints: [`${SP[pred].name} eat ${SP[prey].name.toLowerCase()}.`, "Fewer predators means fewer prey get eaten."],
        steps: [`With no ${SP[pred].name.toLowerCase()}, fewer ${SP[prey].name.toLowerCase()} are eaten, so their numbers rise, at least until food runs short.`], data: { pred, prey } });
    },
    () => {
      const base = r.pick([1000, 5000, 10000, 20000, 50000]), lvl = r.int(2, 4);
      const v = energyAt(base, lvl);
      return { q: `Producers in an ecosystem capture ${base.toLocaleString("en-US")} kJ of energy. About **10%** passes to each level above. How much energy reaches the **${["", "", "primary", "secondary", "tertiary"][lvl]} consumers**?`, a: { kind: "num", value: Math.round(v * 1000) / 1000 }, unit: "kJ",
        hints: ["Each step up the food chain keeps about one tenth of the energy.", `Primary consumers are 1 step up; tertiary are 3 steps up.`],
        steps: [`${lvl - 1} step${lvl > 2 ? "s" : ""} up: ${base} × 0.1${lvl > 2 ? `^${lvl - 1}` : ""} = ${Math.round(v * 1000) / 1000} kJ.`], data: { base, lvl } };
    },
    () => {
      const s = r.pick(SPECIES.filter((x) => x.id !== "bird" && x.id !== "hawk" && x.id !== "snake"));
      const role = ["a producer", "a primary consumer (herbivore)", "a secondary consumer", "a tertiary consumer"][s.level - 1];
      return mc(r, { q: `In this food web, ${s.name.toLowerCase()} are…`, correct: role, wrongs: ["a producer", "a primary consumer (herbivore)", "a secondary consumer", "a tertiary consumer", "a decomposer"],
        hints: ["Producers make food from sunlight; primary consumers eat producers.", "Secondary consumers eat primary consumers."],
        steps: [s.prey.length ? `${s.name} eat ${s.prey.map((p) => SP[p].name.toLowerCase()).join(" and ")}, so they are ${role}.` : `${s.name} make their own food, so they are a producer.`], data: { id: s.id } });
    },
    () => mc(r, { q: "In a food web, what does an arrow from grass to a rabbit show?", correct: "Energy and matter pass from the grass to the rabbit",
      wrongs: ["The rabbit gives energy to the grass", "The grass eats the rabbit", "The rabbit and grass compete for food", "The rabbit is a producer"],
      hints: ["Arrows follow the food.", "The rabbit eats the grass."], steps: ["The arrow points to the eater: energy flows from grass to rabbit."], data: {} }),
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Food web & energy pyramid", area: "science", category: "environment",
  grades: ["3", "4", "5", "6", "7", "8", "9"], icon: "🦊",
  desc: "Remove species, cause a drought and run time forward to see populations rise and fall through a food web.",
  lesson: `A **food web** shows who eats whom. Arrows point from the food to the eater, the way energy flows. **Producers** such as grass make food from sunlight. **Primary consumers** (herbivores) eat producers, **secondary consumers** eat them, and so on up to the top predators.

Only about **10%** of the energy at one level ends up stored in the level above; the rest is used for living or lost as heat. That is why there is far more plant material than herbivores, and only a few top predators: an **energy pyramid**.

Everything is connected. Remove a predator and its prey may boom, then eat so much that their own food crashes. A drought that shrinks the plants is felt all the way to the top. This simulation uses a simple population model, so treat the numbers as a picture of the pattern, not a forecast.`,
  mount,
  challenges: [
    { text: "Run the ecosystem for **100 time units**.", check: (s) => s.t >= 100, hint: "Press Run (or +50 time twice) and wait." },
    { text: "Find a species that is **both predator and prey**.", check: (s) => ["frog", "bird", "snake"].includes(s.selected), hint: "It eats other animals and is eaten itself. Look in the middle of the web." },
    { text: "Remove the **foxes and hawks** and let the **rabbit** population climb above 25.", check: (s) => s.removed.includes("fox") && s.removed.includes("hawk") && s.pops.rabbit > 25, hint: "Tap each predator, remove it, then run time forward." },
    { text: "Keep a **drought** going for 20 time units.", check: (s) => s.droughtTime >= 20, hint: "Switch Drought on, then run time forward." },
    { text: "Remove **both producers** and run until every population has collapsed.", check: (s) => s.removed.includes("grass") && s.removed.includes("shrub") && s.collapsed, hint: "Without plants no energy enters the web. It may take a while for the top predators to vanish." },
  ],
  quiz,
};
