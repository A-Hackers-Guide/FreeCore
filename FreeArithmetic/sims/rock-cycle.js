// Rock cycle: apply heat & pressure, weathering, compaction, melting and cooling to a real example
// rock and follow it between igneous, sedimentary and metamorphic forms.
const ID = "rock-cycle";
const P = "sim-rock-cycle-";

/* ------------------------------------------------------------------ model (pure) */
const TYPES = ["magma", "igneous", "sediment", "sedimentary", "metamorphic"];
const PROCESSES = {
  weather: "Weathering & erosion", compact: "Compaction & cementation", heat: "Heat & pressure",
  melt: "Melting", coolSlow: "Cool slowly (underground)", coolFast: "Cool quickly (at the surface)",
};
const TRANSITIONS = {
  magma: { coolSlow: "igneous", coolFast: "igneous" },
  igneous: { weather: "sediment", heat: "metamorphic", melt: "magma" },
  sediment: { weather: "sediment", compact: "sedimentary" },
  sedimentary: { weather: "sediment", heat: "metamorphic", melt: "magma" },
  metamorphic: { weather: "sediment", heat: "metamorphic", melt: "magma" },
};
const ROCKS = {
  Granite: { type: "igneous", color: "#d8c3b5", texture: "coarse: big crystals you can see", info: "Magma rich in silica cooled slowly deep underground, giving crystals time to grow. Used for kitchen counters and buildings." },
  Gabbro: { type: "igneous", color: "#3f4a45", texture: "coarse, dark crystals", info: "Dark, iron-rich magma cooled slowly underground. It makes up much of the lower ocean crust." },
  Basalt: { type: "igneous", color: "#3b3f46", texture: "fine: crystals too small to see", info: "Dark lava cooled quickly at the surface. Most of the ocean floor and Hawaii's islands are basalt." },
  Rhyolite: { type: "igneous", color: "#d9b8a6", texture: "fine-grained, pale", info: "Silica-rich lava cooled quickly at the surface: the fast-cooled twin of granite." },
  Sandstone: { type: "sedimentary", color: "#e3b76f", texture: "sand grains cemented together", info: "Layers of sand were buried, squeezed and glued by minerals. Often shows layers and ripple marks." },
  Shale: { type: "sedimentary", color: "#7b7f86", texture: "very fine, splits into thin layers", info: "Mud and clay settled in quiet water and were compacted. Shale often holds fossils." },
  Conglomerate: { type: "sedimentary", color: "#a99a83", texture: "rounded pebbles in a sandy cement", info: "Gravel rounded by rivers or waves was cemented together." },
  Limestone: { type: "sedimentary", color: "#e8e2cf", texture: "fine, often with shell fossils", info: "Made mostly of calcite from shells and skeletons of sea creatures. It fizzes in weak acid." },
  Slate: { type: "metamorphic", color: "#4b5563", texture: "fine, splits into flat sheets", info: "Shale squeezed and gently heated. Used for roof tiles and old school chalkboards." },
  Phyllite: { type: "metamorphic", color: "#6b7280", texture: "fine with a silky shine", info: "Slate heated a bit more: tiny mica crystals give it a sheen." },
  Schist: { type: "metamorphic", color: "#8a8f7a", texture: "sparkly flakes of mica in layers", info: "Higher heat and pressure grow visible mica flakes." },
  Gneiss: { type: "metamorphic", color: "#b9aea3", texture: "light and dark bands", info: "Very high heat and pressure sort minerals into stripes. Any more heat and it would start to melt." },
  Quartzite: { type: "metamorphic", color: "#efe6dc", texture: "very hard, fused quartz grains", info: "Sandstone heated and squeezed until its grains fused together." },
  Marble: { type: "metamorphic", color: "#f3f1ec", texture: "interlocking calcite crystals", info: "Limestone recrystallised by heat and pressure. Used by sculptors for statues." },
  Metaconglomerate: { type: "metamorphic", color: "#a39484", texture: "stretched, flattened pebbles", info: "Conglomerate squeezed so hard its pebbles were flattened." },
  Greenschist: { type: "metamorphic", color: "#5f7c5a", texture: "greenish, finely layered", info: "Basalt changed by moderate heat and pressure; green minerals grow." },
  Amphibolite: { type: "metamorphic", color: "#2f3a35", texture: "dark, coarse, layered", info: "Basalt or gabbro changed at higher temperature." },
};
const SEDIMENTS = { sand: "Sandstone", mud: "Shale", gravel: "Conglomerate", shells: "Limestone" };
const META = { Shale: "Slate", Slate: "Phyllite", Phyllite: "Schist", Schist: "Gneiss", Gneiss: "Gneiss", Sandstone: "Quartzite", Quartzite: "Quartzite", Limestone: "Marble", Marble: "Marble", Conglomerate: "Metaconglomerate", Metaconglomerate: "Gneiss", Granite: "Gneiss", Rhyolite: "Schist", Basalt: "Greenschist", Greenschist: "Amphibolite", Gabbro: "Amphibolite", Amphibolite: "Amphibolite" };
const WEATHERS_TO = { Granite: "sand", Rhyolite: "sand", Sandstone: "sand", Quartzite: "sand", Gneiss: "sand", Schist: "mud", Phyllite: "mud", Slate: "mud", Shale: "mud", Basalt: "mud", Gabbro: "mud", Greenschist: "mud", Amphibolite: "mud", Conglomerate: "gravel", Metaconglomerate: "gravel", Limestone: "shells", Marble: "shells" };
const MAFIC = new Set(["Basalt", "Gabbro", "Greenschist", "Amphibolite"]);

function apply(rock, proc) {
  const next = TRANSITIONS[rock.type] && TRANSITIONS[rock.type][proc];
  if (!next) {
    const why = {
      magma: "Magma is molten rock. It has to cool and crystallise before anything else can happen to it.",
      sediment: proc === "heat" || proc === "melt" ? "Loose sediment must first be buried, squeezed and cemented into rock." : "Loose sediment can be carried further or compacted into rock.",
    }[rock.type] || (proc === "compact" ? "Only loose sediment can be compacted and cemented. Solid rock must be weathered first." : "That process doesn't apply to solid rock. Melt it first.");
    return { ok: false, rock, why };
  }
  let out;
  if (next === "magma") out = { type: "magma", name: "Magma", mafic: MAFIC.has(rock.name) };
  else if (next === "igneous") {
    const fast = proc === "coolFast";
    out = { type: "igneous", name: rock.mafic ? (fast ? "Basalt" : "Gabbro") : (fast ? "Rhyolite" : "Granite"), cooling: fast ? "fast" : "slow" };
  } else if (next === "sediment") out = { type: "sediment", name: "Sediment", grain: rock.type === "sediment" ? rock.grain : (WEATHERS_TO[rock.name] || "sand") };
  else if (next === "sedimentary") out = { type: "sedimentary", name: SEDIMENTS[rock.grain] || "Sandstone" };
  else out = { type: "metamorphic", name: META[rock.name] || "Gneiss" };
  return { ok: true, rock: out, why: "" };
}
function reachable(from) {
  const seen = new Set([from]), q = [from];
  while (q.length) { const t = q.shift(); for (const n of Object.values(TRANSITIONS[t])) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  return seen;
}
export const model = { TYPES, PROCESSES, TRANSITIONS, ROCKS, SEDIMENTS, META, apply, reachable, typeOf: (name) => (ROCKS[name] ? ROCKS[name].type : null) };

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
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:860px){.${P}cols{grid-template-columns:minmax(0,1.4fr) minmax(260px,1fr)}}
.${P}svg{display:block;width:100%;height:auto;max-height:70vh}
.${P}node circle{stroke:var(--line);stroke-width:2;fill:var(--panel)}
.${P}node text{fill:var(--text);font:600 15px system-ui,sans-serif;text-anchor:middle}
.${P}node.on circle{stroke:var(--accent);stroke-width:5}
.${P}edge{fill:none;stroke:var(--muted);stroke-width:2;opacity:.55}
.${P}edge.on{stroke:var(--accent);stroke-width:4;opacity:1}
.${P}elab{fill:var(--muted);font:12px system-ui,sans-serif;text-anchor:middle}
.${P}token{transition:transform .9s ease-in-out}
.${P}nomove .${P}token{transition:none}
.${P}proc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:8px}
.${P}proc .${P}btn{text-align:left}
.${P}proc .${P}btn.no{opacity:.55;border-style:dashed}
.${P}path{font-size:.88rem;line-height:1.6}
.${P}sw{display:inline-block;width:1.1em;height:1.1em;border-radius:4px;border:1px solid var(--line);vertical-align:-3px;margin-right:6px}
`;
const NS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); for (const c of kids) e.append(c.nodeType ? c : document.createTextNode(String(c))); return e; };
const POS = { magma: [300, 360], igneous: [110, 250], sediment: [160, 70], sedimentary: [440, 70], metamorphic: [490, 250] };
const LABEL = { magma: "Magma", igneous: "Igneous rock", sediment: "Sediment", sedimentary: "Sedimentary rock", metamorphic: "Metamorphic rock" };
const NODE_R = 46;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const start = { type: "igneous", name: "Granite", cooling: "slow" };
  const S = { rock: start, history: [{ rock: start, proc: null }], visited: new Set(["igneous"]), loopDone: false, msg: "" };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" + (ctx.reducedMotion ? " " + P + "nomove" : "") });
  const stage = h("div", { class: P + "stage" });
  const svg = sv("svg", { viewBox: "0 0 600 430", class: P + "svg", role: "img", "aria-label": "Rock cycle diagram" });
  svg.append(sv("defs", {}, sv("marker", { id: P + "arr", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, sv("path", { d: "M0 0L10 5L0 10z", fill: "currentColor" }))));
  const edges = {};
  const edgeDefs = [];
  for (const [from, outs] of Object.entries(TRANSITIONS)) for (const [proc, to] of Object.entries(outs)) {
    const key = from + ">" + to; if (edges[key] || from === to) continue;
    edgeDefs.push([from, to, key]); edges[key] = null;
  }
  const labelFor = (from, to) => Object.entries(TRANSITIONS[from]).filter(([, t]) => t === to).map(([p]) => ({ coolSlow: "cooling", coolFast: "cooling", weather: "weathering", compact: "compaction", heat: "heat & pressure", melt: "melting" }[p]))[0];
  for (const [from, to, key] of edgeDefs) {
    const [x1, y1] = POS[from], [x2, y2] = POS[to];
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const back = !!TRANSITIONS[to][Object.keys(TRANSITIONS[to]).find((p) => TRANSITIONS[to][p] === from)];
    const bend = back ? 26 : 0, nx = -uy * bend, ny = ux * bend;
    const sx = x1 + ux * NODE_R + nx * 0.4, sy = y1 + uy * NODE_R + ny * 0.4, ex = x2 - ux * (NODE_R + 4) + nx * 0.4, ey = y2 - uy * (NODE_R + 4) + ny * 0.4;
    const mx = (x1 + x2) / 2 + nx, my = (y1 + y2) / 2 + ny;
    const path = sv("path", { d: `M${sx} ${sy}Q${mx} ${my} ${ex} ${ey}`, class: P + "edge", "marker-end": `url(#${P}arr)`, style: "color:var(--muted)" });
    const lab = sv("text", { x: mx + nx * 0.25, y: my + ny * 0.25 + 4, class: P + "elab" }, labelFor(from, to));
    edges[key] = path; svg.append(path, lab);
  }
  const nodes = {};
  for (const t of TYPES) {
    const [x, y] = POS[t];
    const g = sv("g", { class: P + "node" }, sv("circle", { cx: x, cy: y, r: NODE_R }), sv("text", { x, y: y + NODE_R + 20 }, LABEL[t]));
    nodes[t] = g; svg.append(g);
  }
  // self-loop hint for metamorphic (more heat) and sediment (carried further)
  svg.append(sv("text", { x: POS.metamorphic[0] + 58, y: POS.metamorphic[1] - 40, class: P + "elab" }, "↻ more heat"));
  svg.append(sv("text", { x: POS.sediment[0] - 50, y: POS.sediment[1] - 52, class: P + "elab" }, "↻ carried further"));
  const tokenShape = sv("circle", { r: 30, cx: 0, cy: 0, stroke: "rgba(0,0,0,.35)", "stroke-width": "2" });
  const tokenText = sv("text", { y: 5, "text-anchor": "middle", style: "font:700 12px system-ui,sans-serif;fill:#111" });
  const token = sv("g", { class: P + "token" }, tokenShape, tokenText);
  svg.append(token);
  stage.append(svg);

  const card = h("div", { class: P + "card", "aria-live": "polite" });
  const procBox = h("div", { class: P + "proc", role: "group", "aria-label": "Apply a process" });
  const procBtns = Object.entries(PROCESSES).map(([k, t]) => { const b = btn(t, () => doProc(k)); b.dataset.proc = k; return b; });
  procBox.append(...procBtns);
  const grainSeg = seg("What kind of sediment?", [{ v: "sand", t: "Sand" }, { v: "mud", t: "Mud & clay" }, { v: "gravel", t: "Pebbles" }, { v: "shells", t: "Shell bits" }], "sand", (v) => { if (S.rock.type === "sediment") { S.rock = { ...S.rock, grain: v }; render(); changed(); } });
  const pathBox = h("p", { class: P + "path" });
  const startSeg = seg("Start again with", [{ v: "Granite", t: "Granite" }, { v: "Basalt", t: "Basalt" }, { v: "Limestone", t: "Limestone" }, { v: "Shale", t: "Shale" }], "Granite", (v) => {
    const t = ROCKS[v].type; S.rock = { type: t, name: v, cooling: v === "Basalt" ? "fast" : v === "Granite" ? "slow" : undefined }; S.history = [{ rock: S.rock, proc: null }]; S.visited = new Set([t]); S.loopDone = false; S.msg = ""; render(); changed();
  });
  wrap.append(h("div", { class: P + "cols" }, stage, card), procBox, grainSeg.el, pathBox, startSeg.el,
    h("p", { class: P + "note" }, "Simplified: real rocks take thousands to millions of years for each step, and a rock can skip around the cycle in many ways. The example rocks are typical results, not the only possibilities."));
  root.append(wrap);

  function doProc(k) {
    const res = apply(S.rock, k);
    if (!res.ok) { S.msg = "Not possible: " + res.why; render(); return; }
    const prevType = S.rock.type;
    S.rock = res.rock; S.history.push({ rock: res.rock, proc: k }); S.visited.add(res.rock.type);
    if (res.rock.type === "magma") { const types = new Set(S.history.map((x) => x.rock.type)); if (types.has("sedimentary") && types.has("metamorphic")) S.loopDone = true; }
    S.msg = `${PROCESSES[k]}: ${prevType === res.rock.type ? "still " + LABEL[prevType].toLowerCase() : LABEL[prevType].toLowerCase() + " → " + LABEL[res.rock.type].toLowerCase()}.`;
    if (res.rock.type === "sediment") grainSeg.set(res.rock.grain);
    render(); changed();
  }
  function render() {
    const r = S.rock, info = ROCKS[r.name];
    for (const t of TYPES) nodes[t].classList.toggle("on", t === r.type);
    const last = S.history[S.history.length - 1], prev = S.history[S.history.length - 2];
    for (const k in edges) edges[k] && edges[k].classList.toggle("on", !!prev && k === prev.rock.type + ">" + last.rock.type);
    for (const k in edges) if (edges[k]) edges[k].style.color = edges[k].classList.contains("on") ? "var(--accent)" : "var(--muted)";
    const [x, y] = POS[r.type];
    token.setAttribute("transform", `translate(${x} ${y})`); token.style.transform = `translate(${x}px, ${y}px)`;
    const col = r.type === "magma" ? "#ff5a1f" : r.type === "sediment" ? ({ sand: "#e7c37f", mud: "#8d8577", gravel: "#b3a58c", shells: "#efe8d6" }[r.grain]) : info.color;
    tokenShape.setAttribute("fill", col);
    tokenText.textContent = r.type === "sediment" ? r.grain : r.name;
    tokenText.style.fill = ["#3b3f46", "#3f4a45", "#4b5563", "#2f3a35", "#5f7c5a", "#6b7280", "#7b7f86", "#ff5a1f"].includes(col) ? "#fff" : "#111";
    // card
    const desc = r.type === "magma" ? `Molten rock below the surface (called lava if it erupts). This magma is ${r.mafic ? "dark and iron-rich (basaltic)" : "pale and silica-rich (granitic)"}. Cool it slowly underground or quickly at the surface.`
      : r.type === "sediment" ? `Loose ${r.grain === "mud" ? "mud and clay" : r.grain === "shells" ? "shell fragments and lime mud" : r.grain === "gravel" ? "pebbles and gravel" : "sand"} carried by water, wind or ice and dropped in layers. Bury and cement it to make ${SEDIMENTS[r.grain].toLowerCase()}.`
      : info.info;
    fill(card, 
      h("h3", null, h("span", { class: P + "sw", style: "background:" + col }), r.type === "sediment" ? "Sediment" : r.name),
      h("p", { class: P + "note" }, r.type === "magma" || r.type === "sediment" ? LABEL[r.type] : `${LABEL[r.type]} · texture: ${info.texture}`),
      h("p", null, desc), S.msg ? h("p", { class: P + "note" }, S.msg) : null);
    for (const b of procBtns) b.classList.toggle("no", !TRANSITIONS[r.type][b.dataset.proc]);
    grainSeg.el.style.display = r.type === "sediment" ? "" : "none";
    pathBox.textContent = "Journey: " + S.history.map((x) => (x.proc ? `→ (${PROCESSES[x.proc].toLowerCase()}) ` : "") + (x.rock.type === "sediment" ? x.rock.grain : x.rock.name)).join(" ");
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() { return { rock: { ...S.rock }, type: S.rock.type, name: S.rock.name, history: S.history.map((x) => x.rock.name === "Sediment" ? "Sediment" : x.rock.name), visited: [...S.visited], loopDone: S.loopDone }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const named = Object.keys(ROCKS);
  const builders = [
    () => mc(r, "Which process turns loose sediment into sedimentary rock?", "Compaction and cementation", ["Melting", "Heat and pressure", "Cooling quickly"],
      ["The sediment gets buried under more layers.", "Weight squeezes it and minerals glue the grains."], ["Buried sediment is squeezed (compaction) and glued by minerals from water (cementation) to become sedimentary rock."], { from: "sediment", to: "sedimentary" }),
    () => { const n = r.pick(named), t = ROCKS[n].type;
      return mc(r, `What type of rock is **${n.toLowerCase()}**?`, t, ["igneous", "sedimentary", "metamorphic"].filter((x) => x !== t),
        ["Igneous rocks form from cooled magma or lava; sedimentary from squeezed sediment; metamorphic from rocks changed by heat and pressure.", `Clue: ${ROCKS[n].texture}.`], [`${n} is ${t}: ${ROCKS[n].info}`], { rock: n }); },
    () => { const pair = r.pick([["Slate", "Shale"], ["Marble", "Limestone"], ["Quartzite", "Sandstone"], ["Gneiss", "Granite"]]);
      return mc(r, `${pair[0]} is a metamorphic rock. Which rock could it have formed from?`, pair[1], r.shuffle(["Shale", "Limestone", "Sandstone", "Granite", "Basalt"].filter((x) => x !== pair[1])),
        ["Metamorphic rocks keep the chemistry of their parent rock.", `${pair[0]}: ${ROCKS[pair[0]].texture}.`], [`Heat and pressure change ${pair[1].toLowerCase()} into ${pair[0].toLowerCase()}.`], { rock: pair[0], parent: pair[1] }); },
    () => mc(r, "Granite has large crystals but basalt has tiny ones. Why?", "Granite cooled slowly underground; basalt cooled quickly at the surface",
      ["Granite is younger than basalt", "Basalt was squeezed harder", "Granite was weathered by rain"],
      ["Crystals need time to grow.", "Where does magma cool slowly: deep underground or out in the air?"], ["Magma that cools slowly deep underground has time to grow big crystals (granite). Lava that cools fast at the surface gets only tiny crystals (basalt)."], { kind: "cooling" }),
    () => { const opts = []; for (const [from, outs] of Object.entries(TRANSITIONS)) for (const [p, to] of Object.entries(outs)) if (from !== to && !(from === "magma" && p === "coolFast")) opts.push([from, p, to]);
      const [from, p, to] = r.pick(opts), right = from === "magma" ? "Cooling and crystallising" : PROCESSES[p];
      return mc(r, `Which process changes **${LABEL[from].toLowerCase()}** into **${LABEL[to].toLowerCase()}**?`, right, r.shuffle(["Weathering & erosion", "Compaction & cementation", "Heat & pressure", "Melting", "Cooling and crystallising"].filter((x) => x !== right)),
        ["Look at the arrows in the rock cycle diagram.", `What would have to happen to ${LABEL[from].toLowerCase()} to become ${LABEL[to].toLowerCase()}?`], [`${LABEL[from]} → ${LABEL[to]}: ${right.toLowerCase()}.`], { from, to }); },
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "The rock cycle", area: "science", category: "earth",
  grades: ["3", "4", "5", "6", "7", "8"], icon: "🪨",
  desc: "Heat, squeeze, weather, melt and cool a rock to follow it through igneous, sedimentary and metamorphic forms.",
  lesson: `# Rocks are recycled

Rocks may look permanent, but over millions of years they change from one kind to another. Geologists group them into three families by **how they formed**:

- **Igneous** rocks crystallise from melted rock. Slow cooling underground gives big crystals (granite); fast cooling at the surface gives tiny crystals (basalt).
- **Sedimentary** rocks form when sand, mud, pebbles or shells settle in layers and are buried, squeezed and cemented (sandstone, shale, limestone).
- **Metamorphic** rocks are rocks changed by heat and pressure without melting (shale → slate, limestone → marble).

Any rock can be **weathered** into sediment, **squeezed and heated** into metamorphic rock, or **melted** back into magma. There is no single fixed path.

**Try it:** start with granite and see how many different rocks you can turn it into. Buttons with dashed edges don't apply to the current rock; tap them to find out why.`,
  mount,
  challenges: [
    { text: "Make an igneous rock that **cooled quickly**.", check: (s) => s.type === "igneous" && s.rock.cooling === "fast", hint: "Melt your rock into magma, then choose “Cool quickly (at the surface)”." },
    { text: "Turn **limestone** into **marble**.", check: (s) => s.name === "Marble" && s.history.includes("Limestone"), hint: "Make shell sediment, compact it into limestone, then apply heat & pressure." },
    { text: "Make **gneiss**, the banded rock.", check: (s) => s.name === "Gneiss", hint: "Heat & pressure on granite, or keep heating shale → slate → phyllite → schist → gneiss." },
    { text: "Visit **all three** rock families in one journey.", check: (s) => ["igneous", "sedimentary", "metamorphic"].every((t) => s.visited.includes(t)), hint: "Weather your rock, compact the sediment, then heat it." },
    { text: "Take a rock from **sedimentary** to **metamorphic** and back to **magma**.", check: (s) => s.loopDone, hint: "Once you have a metamorphic rock, choose Melting." },
  ],
  quiz,
};
