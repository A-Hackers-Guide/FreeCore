// FreeArithmetic simulation: Balanced plate (health / nutrition). Tap or drag foods onto a plate
// with sections for vegetables, fruits, grains, protein foods and dairy & alternatives, add glasses of
// water, see how many food groups the meal covers, and (grades 6-8) read simple label numbers for
// fibre and added sugar. General guidance only, in neutral language. Pure at import time.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
const GROUPS = [
  { id: "veg", name: "vegetables", col: "#16a34a" },
  { id: "fruit", name: "fruits", col: "#dc2626" },
  { id: "grain", name: "grains", col: "#d97706" },
  { id: "protein", name: "protein foods", col: "#7c3aed" },
  { id: "dairy", name: "dairy & alternatives", col: "#2563eb" },
];
const SECTIONS = [...GROUPS, { id: "extra", name: "extras (side dish)", col: "#64748b" }];
const GNAME = Object.fromEntries(SECTIONS.map((g) => [g.id, g.name]));
// [id, name, emoji, groups ("veg+grain"), fibre g, added sugar g] per typical child-size serving;
// rounded example numbers for practice, not exact values for any product.
const FOOD_TEXT = `carrot|carrot sticks|🥕|veg|2|0
broccoli|broccoli|🥦|veg|2.5|0
corn|corn|🌽|veg|2|0
tomato|tomato|🍅|veg|1.5|0
cucumber|cucumber|🥒|veg|0.5|0
lettuce|leafy greens|🥬|veg|1|0
potato|baked potato|🥔|veg|3|0
sweetpotato|sweet potato|🍠|veg|3.5|0
pepper|bell pepper|🫑|veg|1.5|0
peas|peas|🫛|veg|4|0
eggplant|eggplant|🍆|veg|2.5|0
mushroom|mushrooms|🍄|veg|1|0
onion|onion|🧅|veg|1.5|0
salad|mixed salad|🥗|veg|3|0
fries|potato fries|🍟|veg|3|0
apple|apple|🍎|fruit|4|0
banana|banana|🍌|fruit|3|0
orange|orange|🍊|fruit|3|0
grapes|grapes|🍇|fruit|1|0
strawberry|strawberries|🍓|fruit|2|0
watermelon|watermelon|🍉|fruit|0.5|0
pear|pear|🍐|fruit|5|0
pineapple|pineapple|🍍|fruit|1.5|0
mango|mango|🥭|fruit|2.5|0
blueberry|blueberries|🫐|fruit|2|0
peach|peach|🍑|fruit|2|0
cherry|cherries|🍒|fruit|2|0
kiwi|kiwi|🥝|fruit|2|0
avocado|avocado|🥑|fruit|5|0
juice|fruit juice (no sugar added)|🧃|fruit|0.5|0
bread|whole grain bread|🍞|grain|3|1.5
rice|rice|🍚|grain|1|0
pasta|pasta|🍝|grain|2|0
tortilla|tortilla|🫓|grain|2|0
bagel|bagel|🥯|grain|2|1
oatmeal|oatmeal|🥣|grain|4|0
crackers|rice crackers|🍘|grain|0.5|0
popcorn|popcorn|🍿|grain|3.5|0
pancakes|pancakes with syrup|🥞|grain|1|10
croissant|croissant|🥐|grain|1|4
egg|egg|🥚|protein|0|0
chicken|chicken|🍗|protein|0|0
fish|fish|🐟|protein|0|0
shrimp|shrimp|🍤|protein|0|0
steak|beef|🥩|protein|0|0
peanuts|peanuts|🥜|protein|2.5|0
beans|beans|🫘|protein+veg|6|0
seeds|sunflower seeds|🌻|protein|3|0
milk|milk|🥛|dairy|0|0
soymilk|soy drink (fortified)|🧋|dairy|1|3
cheese|cheese|🧀|dairy|0|0
yogurt|yogurt|🫙|dairy|0|6
icecream|ice cream|🍨|dairy|0.5|14
pizza|veggie pizza slice|🍕|grain+dairy+veg|2|2
burrito|bean burrito|🌯|grain+protein+veg|6|1
sandwich|sandwich|🥪|grain+protein+veg|4|2
taco|taco|🌮|grain+protein+veg|3|1
burger|burger|🍔|grain+protein|2|3
sushi|sushi rolls|🍣|grain+protein+veg|1|3
dumplings|dumplings|🥟|grain+protein+veg|1.5|1
soup|vegetable soup|🍲|veg+protein|3|1
cookie|cookie|🍪||0.5|8
cupcake|cupcake|🧁||0.5|18
doughnut|doughnut|🍩||1|12
chocolate|chocolate|🍫||1.5|12
candy|candy|🍬||0|15`;
const FOODS = FOOD_TEXT.split("\n").map((l) => { const [id, name, emoji, g, fibre, sugar] = l.split("|"); return { id, name, emoji, groups: g ? g.split("+") : [], fibre: +fibre, sugar: +sugar }; });
const FOOD = Object.fromEntries(FOODS.map((f) => [f.id, f]));
const CAP = 6;
const emptyPlate = () => Object.fromEntries(SECTIONS.map((s) => [s.id, []]));

function canPlace(foodId, sec) {
  const f = FOOD[foodId];
  if (!f) return false;
  return sec === "extra" ? true : f.groups.includes(sec);
}
function place(S, foodId, sec) {
  const f = FOOD[foodId];
  if (!f || !S.placed[sec]) return { ...S, last: { ok: false, msg: "Choose a food first." } };
  if (!canPlace(foodId, sec)) {
    const where = f.groups.length ? f.groups.map((g) => GNAME[g]).join(" or ") : "the extras side dish";
    return { ...S, tries: S.tries + 1, last: { ok: false, msg: `${f.name} is usually counted with ${where}. Try that section.` } };
  }
  if (S.placed[sec].length >= CAP) return { ...S, last: { ok: false, msg: `The ${GNAME[sec]} section is full. Remove something first.` } };
  const placed = { ...S.placed, [sec]: [...S.placed[sec], foodId] };
  return { ...S, placed, last: { ok: true, msg: `${f.name} added to ${GNAME[sec]}.` } };
}
function remove(S, sec, i) {
  const list = S.placed[sec].slice(); const [id] = list.splice(i, 1);
  return { ...S, placed: { ...S.placed, [sec]: list }, last: { ok: true, msg: id ? `${FOOD[id].name} removed.` : "" } };
}
function summarize(placed) {
  const all = SECTIONS.flatMap((s) => placed[s.id]);
  const covered = new Set(all.flatMap((id) => FOOD[id].groups));
  const plateItems = ["veg", "fruit", "grain", "protein"].reduce((a, k) => a + placed[k].length, 0);
  const fv = placed.veg.length + placed.fruit.length;
  const fibre = Math.round(all.reduce((a, id) => a + FOOD[id].fibre, 0) * 10) / 10;
  const sugar = Math.round(all.reduce((a, id) => a + FOOD[id].sugar, 0) * 10) / 10;
  return { all, covered: GROUPS.map((g) => g.id).filter((g) => covered.has(g)), plateItems, fv, fibre, sugar };
}
function feedback(placed, water) {
  const s = summarize(placed), out = [];
  if (!s.all.length) return ["Your plate is empty. Pick a food, then pick where it goes."];
  const missing = GROUPS.filter((g) => !s.covered.includes(g.id)).map((g) => g.name);
  out.push(missing.length ? `This meal has ${s.covered.length} of the 5 food groups. You could add something from ${missing.join(", ")}.` : "This meal has all 5 food groups. Nice variety!");
  if (s.plateItems >= 2) out.push(s.fv * 2 >= s.plateItems ? "Fruits and vegetables fill about half of the plate or more." : `Fruits and vegetables could fill about half of the plate; right now they are ${s.fv} of ${s.plateItems} foods on it.`);
  if (placed.veg.length >= 2 && new Set(placed.veg).size >= 2) out.push(`${new Set(placed.veg).size} different vegetables: different colours bring different nutrients.`);
  out.push(water ? `${water} glass${water > 1 ? "es" : ""} of water on the table.` : "Want a drink? Water is an easy way to stay hydrated.");
  if (placed.extra.length) out.push("Extras are mostly for flavour and fun. They can share the table with the five groups.");
  return out;
}

export const model = {
  GROUPS, SECTIONS, FOODS, FOOD, CAP, canPlace, place, remove, summarize, feedback,
  groupCount: (ids) => new Set(ids.flatMap((id) => FOOD[id].groups)).size,
  initialState: () => ({ placed: emptyPlate(), water: 0, labels: false, tries: 0, last: null }),
  addWater: (S) => ({ ...S, water: Math.min(8, S.water + 1) }),
  emptyWater: (S) => ({ ...S, water: 0 }),
  clear: (S) => ({ ...S, placed: emptyPlate(), last: null }),
  setLabels: (S, on) => ({ ...S, labels: !!on }),
  snapshot(S) {
    const s = summarize(S.placed);
    return { counts: Object.fromEntries(SECTIONS.map((g) => [g.id, S.placed[g.id].length])), groupsCovered: s.covered.length, groups: s.covered,
      items: s.all.length, plateItems: s.plateItems, fv: s.fv, halfFV: s.plateItems >= 4 && s.fv * 2 >= s.plateItems, water: S.water,
      fibre: s.fibre, sugar: s.sugar, labels: !!S.labels, vegKinds: new Set(S.placed.veg).size, foods: s.all.slice() };
  },
};

/* ---------- view ---------- */
const ID = "plate-builder";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;align-items:start}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sim-${ID}-btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;min-height:44px;cursor:pointer}
.sim-${ID}-btn.primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-svg{width:100%;height:auto;max-height:440px;background:var(--panel-2);border:1px solid var(--line);border-radius:14px;touch-action:none}
.sim-${ID}-svg text{font-family:system-ui,sans-serif}
.sim-${ID}-svg [data-sec]{cursor:pointer}
.sim-${ID}-secs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.sim-${ID}-sec{appearance:none;text-align:left;min-height:48px;padding:6px 10px;border-radius:10px;border:1px solid var(--line);border-left:8px solid var(--c);background:var(--panel);color:var(--text);font:inherit;cursor:pointer}
.sim-${ID}-sec.hot{outline:3px dashed var(--c);outline-offset:2px}
.sim-${ID}-foods{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;max-height:380px;overflow:auto;padding:2px}
.sim-${ID}-food{appearance:none;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:72px;padding:6px 4px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);font:600 .82em system-ui,sans-serif;cursor:grab;touch-action:none;text-align:center}
.sim-${ID}-food .e{font-size:1.9em;line-height:1}
.sim-${ID}-food[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent)}
.sim-${ID}-placed{display:flex;flex-wrap:wrap;gap:4px}
.sim-${ID}-placed button{appearance:none;min-height:36px;border-radius:999px;border:1px solid var(--line);background:var(--panel-2);color:var(--text);font:inherit;font-size:.85em;padding:2px 10px;cursor:pointer}
.sim-${ID}-box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:6px;line-height:1.5}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-box ul{margin:0;padding-left:20px}
.sim-${ID}-msg{min-height:1.4em;font-weight:600}
.sim-${ID}-msg.no{color:#d97706}.sim-${ID}-msg.ok{color:#16a34a}
.sim-${ID}-label{border:2px solid var(--text);border-radius:6px;padding:6px 10px;max-width:300px;font-size:.92em}
.sim-${ID}-label div{display:flex;justify-content:space-between;border-top:1px solid var(--line);padding:2px 0}
.sim-${ID}-label div:first-child{border-top:none;font-weight:800;font-size:1.1em}
.sim-${ID}-ghost{position:fixed;pointer-events:none;font-size:2.4em;z-index:1000;transform:translate(-50%,-50%)}
.sim-${ID}-tog{display:flex;gap:8px;align-items:center;min-height:44px}
.sim-${ID}-tog input{width:22px;height:22px;accent-color:var(--accent)}
.sim-${ID}-note{font-size:.86em;color:var(--muted);margin:0}
.sim-${ID}-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;
// Plate geometry (viewBox 0 0 360 300): plate centre (150,155) r 120; sector angles in degrees from 12 o'clock.
const SECT = { veg: [180, 288], fruit: [288, 360], grain: [0, 108], protein: [108, 180] };
const pt = (a, r) => [150 + r * Math.sin((a * Math.PI) / 180), 155 - r * Math.cos((a * Math.PI) / 180)];

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  let sel = null, drag = null;
  const live = h("div", { class: `sim-${ID}-vh`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const changed = (msg) => { render(); if (msg) announce(msg); try { ctx.onChange && ctx.onChange(); } catch (e) { /* host */ } };
  const doPlace = (foodId, sec) => { S = model.place(S, foodId, sec); if (S.last.ok) sel = null; changed(S.last.msg + " " + model.feedback(S.placed, S.water)[0]); };

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 360 300", role: "img" });
  svg.addEventListener("click", (e) => { const g = e.target.closest && e.target.closest("[data-sec]"); if (g && sel) doPlace(sel, g.getAttribute("data-sec")); });
  const msg = h("div", { class: `sim-${ID}-msg`, "aria-hidden": "true" });
  const secBox = h("div", { class: `sim-${ID}-secs`, role: "group", "aria-label": "Put the chosen food on" });
  const placedBox = h("div", { class: `sim-${ID}-box` });
  const fbBox = h("div", { class: `sim-${ID}-box` });
  const labelBox = h("div", { class: `sim-${ID}-box` });
  const foodsBox = h("div", { class: `sim-${ID}-foods`, role: "group", "aria-label": "Foods" });
  const labelTog = h("input", { type: "checkbox", id: `sim-${ID}-lab`, onchange: (e) => { S = model.setLabels(S, e.target.checked); changed(e.target.checked ? "Label reader on." : "Label reader off."); } });

  // drag with pointer events (tap = select; keyboard = select + section button)
  const ghost = h("div", { class: `sim-${ID}-ghost`, "aria-hidden": "true" });
  const onMove = (e) => {
    if (!drag) return;
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) { drag.active = true; ghost.textContent = FOOD[drag.id].emoji; document.body.append(ghost); }
    if (drag.active) { ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px"; }
  };
  const onUp = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.active) return;
    ghost.remove();
    d.btn.dataset.dragged = "1";
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const g = el && el.closest && el.closest("[data-sec]");
    if (g) doPlace(d.id, g.getAttribute("data-sec"));
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  const waterB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.addWater(S); changed(`${S.water} glass${S.water > 1 ? "es" : ""} of water.`); } }, "💧 + Glass of water");
  const waterE = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.emptyWater(S); changed("Water cleared."); } }, "Empty glasses");
  const clearB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.clear(S); sel = null; changed("Plate cleared."); } }, "Clear plate");

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("p", { class: `sim-${ID}-note` }, "Tap a food, then tap a plate section (or a button below). You can also drag a food onto the plate. Keyboard: Tab to a food, press Enter, then choose a section button."),
    h("div", { class: `sim-${ID}-main` },
      h("div", { style: "display:grid;gap:8px" }, svg, msg, secBox, h("div", { class: `sim-${ID}-row` }, waterB, waterE, clearB), placedBox),
      h("div", { style: "display:grid;gap:8px" }, h("h4", { style: "margin:0" }, "Foods"), foodsBox, fbBox,
        h("label", { class: `sim-${ID}-tog`, for: `sim-${ID}-lab` }, labelTog, "Label reader (grades 6–8): fibre and added sugar"), labelBox)),
    live));

  function drawPlate() {
    const kids = [h("svg:circle", { cx: 150, cy: 155, r: 132, fill: "var(--panel)", stroke: "var(--line)", "stroke-width": 3 })];
    for (const [sec, [a0, a1]] of Object.entries(SECT)) {
      const g = GROUPS.find((x) => x.id === sec);
      const [x0, y0] = pt(a0, 120), [x1, y1] = pt(a1, 120);
      const large = a1 - a0 > 180 ? 1 : 0;
      const grp = h("svg:g", { "data-sec": sec },
        h("svg:path", { d: `M150 155 L${x0.toFixed(1)} ${y0.toFixed(1)} A120 120 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`, fill: g.col, "fill-opacity": sel && model.canPlace(sel, sec) ? 0.35 : 0.16, stroke: g.col, "stroke-width": 2 }));
      const mid = (a0 + a1) / 2, [lx, ly] = pt(mid, 100);
      grp.append(h("svg:text", { x: lx, y: ly, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "currentColor" }, g.name.split(" ")[0]));
      S.placed[sec].forEach((id, i) => { const [ex, ey] = pt(a0 + ((i % 3) + 1) * (a1 - a0) / 4, i < 3 ? 70 : 40); grp.append(h("svg:text", { x: ex, y: ey + 8, "text-anchor": "middle", "font-size": 22 }, FOOD[id].emoji)); });
      kids.push(grp);
    }
    // dairy cup, extras side dish, water glasses
    const dairy = h("svg:g", { "data-sec": "dairy" }, h("svg:path", { d: "M292 30 L340 30 L334 96 L298 96 Z", fill: GROUPS[4].col, "fill-opacity": sel && model.canPlace(sel, "dairy") ? 0.35 : 0.16, stroke: GROUPS[4].col, "stroke-width": 2 }),
      h("svg:text", { x: 316, y: 112, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "currentColor" }, "dairy"));
    S.placed.dairy.forEach((id, i) => dairy.append(h("svg:text", { x: 304 + (i % 2) * 24, y: 56 + Math.floor(i / 2) * 20, "text-anchor": "middle", "font-size": 18 }, FOOD[id].emoji)));
    const extra = h("svg:g", { "data-sec": "extra" }, h("svg:ellipse", { cx: 316, cy: 250, rx: 38, ry: 26, fill: "#94a3b8", "fill-opacity": sel ? 0.3 : 0.15, stroke: "#64748b", "stroke-width": 2 }),
      h("svg:text", { x: 316, y: 290, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "currentColor" }, "extras"));
    S.placed.extra.forEach((id, i) => extra.append(h("svg:text", { x: 296 + (i % 3) * 20, y: 248 + Math.floor(i / 3) * 16, "text-anchor": "middle", "font-size": 16 }, FOOD[id].emoji)));
    const water = h("svg:g", {});
    for (let i = 0; i < Math.max(1, S.water); i++) {
      const x = 296 + (i % 4) * 14, y = 130 + Math.floor(i / 4) * 40;
      water.append(h("svg:rect", { x, y, width: 11, height: 32, rx: 2, fill: i < S.water ? "#38bdf8" : "none", "fill-opacity": 0.7, stroke: "#0ea5e9", "stroke-width": 1.5 }));
    }
    water.append(h("svg:text", { x: 318, y: 222, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "currentColor" }, `water ×${S.water}`));
    kids.push(dairy, extra, water);
    svg.replaceChildren(...kids);
    const st = model.snapshot(S);
    const parts = SECTIONS.filter((g) => S.placed[g.id].length).map((g) => `${g.name}: ${S.placed[g.id].map((id) => FOOD[id].name).join(", ")}`);
    svg.setAttribute("aria-label", `Plate. ${parts.length ? parts.join("; ") + "." : "Empty."} ${st.groupsCovered} of 5 food groups. ${st.water} glasses of water.`);
  }
  function render() {
    const st = model.snapshot(S);
    msg.className = `sim-${ID}-msg` + (S.last ? (S.last.ok ? " ok" : " no") : "");
    msg.textContent = S.last ? S.last.msg : sel ? `Chosen: ${FOOD[sel].name}. Now pick a section.` : "Pick a food to start.";
    secBox.replaceChildren(...SECTIONS.map((g) => h("button", { type: "button", class: `sim-${ID}-sec${sel && model.canPlace(sel, g.id) ? " hot" : ""}`, style: `--c:${g.col}`, "data-sec": g.id,
      "aria-label": `Put ${sel ? FOOD[sel].name : "the chosen food"} on ${g.name}. ${S.placed[g.id].length} there now.`,
      onclick: () => { if (!sel) { announce("Choose a food first."); return; } doPlace(sel, g.id); } }, `${g.name} (${S.placed[g.id].length})`)));
    foodsBox.replaceChildren(...FOODS.map((f) => {
      const b = h("button", { type: "button", class: `sim-${ID}-food`, "aria-pressed": String(sel === f.id), "data-food": f.id,
        "aria-label": `${f.name}${S.labels ? `, ${f.fibre} grams fibre, ${f.sugar} grams added sugar` : ""}`,
        onclick: () => { if (b.dataset.dragged) { delete b.dataset.dragged; return; } sel = sel === f.id ? null : f.id; S = { ...S, last: null }; render(); announce(sel ? `${f.name} chosen. Now pick a section.` : "No food chosen."); const nb = foodsBox.querySelector(`[data-food="${f.id}"]`); if (nb) nb.focus(); } },
        h("span", { class: "e", "aria-hidden": "true" }, f.emoji), f.name);
      b.addEventListener("pointerdown", (e) => { if (e.button === 0) drag = { id: f.id, x: e.clientX, y: e.clientY, active: false, btn: b }; });
      return b;
    }));
    placedBox.replaceChildren(h("h4", {}, "On your plate (tap to remove)"),
      ...(st.items ? SECTIONS.filter((g) => S.placed[g.id].length).map((g) => h("div", {}, h("span", { class: `sim-${ID}-note` }, g.name + ": "),
        h("span", { class: `sim-${ID}-placed` }, ...S.placed[g.id].map((id, i) => h("button", { type: "button", "aria-label": `Remove ${FOOD[id].name} from ${g.name}`,
          onclick: () => { S = model.remove(S, g.id, i); changed(S.last.msg); } }, `${FOOD[id].emoji} ${FOOD[id].name} ✕`))))) : [h("p", { class: `sim-${ID}-note` }, "Nothing yet.")]));
    fbBox.replaceChildren(h("h4", {}, `Food groups: ${st.groupsCovered} of 5`), h("ul", {}, ...model.feedback(S.placed, S.water).map((t) => h("li", {}, t))),
      h("p", { class: `sim-${ID}-note` }, "This is general learning, not advice for any one person. Every body and family is different."));
    labelTog.checked = S.labels;
    labelBox.hidden = !S.labels;
    if (S.labels) {
      const f = sel ? FOOD[sel] : null;
      labelBox.replaceChildren(h("h4", {}, "Reading a label"),
        h("p", { class: `sim-${ID}-note` }, "Fibre helps digestion and keeps you full; many people aim for more of it. Added sugar is sugar put in while the food is made; labels list it separately from sugar that is naturally in fruit or milk."),
        f ? h("div", { class: `sim-${ID}-label`, "aria-label": `Label for ${f.name}` }, h("div", {}, f.name), h("div", {}, h("span", {}, "Fibre"), h("span", {}, `${f.fibre} g`)), h("div", {}, h("span", {}, "Added sugars"), h("span", {}, `${f.sugar} g`))) : h("p", { class: `sim-${ID}-note` }, "Choose a food to see its label."),
        h("div", { class: `sim-${ID}-label`, "aria-label": "Totals for your plate" }, h("div", {}, "Whole meal"), h("div", {}, h("span", {}, "Fibre"), h("span", {}, `${st.fibre} g`)), h("div", {}, h("span", {}, "Added sugars"), h("span", {}, `${st.sugar} g`))),
        h("p", { class: `sim-${ID}-note` }, "Numbers are rounded examples for practice; real labels differ by product and serving size."));
    }
    drawPlate();
  }
  render();
  return {
    destroy() { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); ghost.remove(); root.replaceChildren(); },
    state: () => model.snapshot(S),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const single = FOODS.filter((f) => f.groups.length === 1 && f.id !== "juice");
  // 1. group of a food
  {
    const f = r.pick(single), g = f.groups[0];
    out.push(mc(r, `Which food group does **${f.name}** ${f.emoji} belong to?`, GNAME[g], r.shuffle(GROUPS.filter((x) => x.id !== g).map((x) => x.name)),
      ["Think about where the food comes from: a plant part, a seed or grain, an animal, or milk.", "Grains include bread, rice, pasta and oats."],
      [`${f.name} is counted with ${GNAME[g]}.`], { food: f.id }));
  }
  // 2. pick the food from a group
  {
    const g = r.pick(GROUPS), f = r.pick(single.filter((x) => x.groups[0] === g.id));
    const wrong = r.shuffle(single.filter((x) => x.groups[0] !== g.id)).slice(0, 6).map((x) => x.name);
    out.push(mc(r, `Which of these belongs to the **${g.name}** group?`, f.name, wrong,
      [`Picture the ${g.name} section of a plate.`, "Check each food one at a time."], [`${f.name} is in the ${g.name} group.`], { group: g.id, food: f.id }));
  }
  // 3. add fibre from labels
  {
    const picks = r.sample(FOODS.filter((f) => f.fibre > 0), 3);
    const total = Math.round(picks.reduce((a, f) => a + f.fibre, 0) * 10) / 10;
    out.push({ q: `Label reading: a lunch has ${picks.map((f) => `${f.name} (${f.fibre} g fibre)`).join(", ")}. How many grams of fibre is that in all?`,
      a: { kind: "num", value: total, unit: "g" }, unit: "g",
      hints: ["Add the fibre numbers from the three labels.", `${picks.map((f) => f.fibre).join(" + ")} = ?`],
      steps: [`${picks.map((f) => f.fibre).join(" + ")} = ${total} g of fibre.`], data: { foods: picks.map((f) => f.id), total } });
  }
  // 4. plate proportions
  {
    out.push(mc(r, "On a balanced plate, about how much of the plate is usually filled with **fruits and vegetables**?", "about half", ["about a tenth", "none of it", "all of it"],
      ["Picture the plate split into four parts.", "Vegetables and fruits together take two of the four parts."],
      ["Fruits and vegetables usually fill about half the plate; grains and protein foods share the other half, with dairy or an alternative on the side."], { topic: "proportions" }));
  }
  // 5. label literacy
  {
    const items = [
      ["Which line on a food label shows sugar that was put in while the food was made?", "Added sugars", ["Serving size", "Fibre", "Protein"], "Added sugars counts sugar added during making, separate from sugar found naturally in fruit or milk."],
      ["On a label, what does the **serving size** tell you?", "the amount of food all the other numbers are for", ["how many people should eat it", "the weight of the box", "how long the food stays fresh"], "Every number on the label is for one serving; if you eat two servings, double them."],
      ["Two cereals have 1 g and 5 g of fibre per serving. Which has **more fibre**?", "the one with 5 g", ["the one with 1 g", "they are the same", "you cannot tell from a label"], "5 g is more than 1 g, so that cereal has more fibre per serving."],
    ];
    const [q, a, w, why] = r.pick(items);
    out.push(mc(r, q, a, w, ["Food labels list amounts for one serving.", "Read the name at the start of each label line."], [why], { q }));
  }
  return out;
}

export default {
  id: ID, title: "Balanced plate", area: "health", category: "nutrition",
  grades: ["k", "1", "2", "3", "4", "5", "6", "7", "8"], icon: "🥗",
  desc: "Tap or drag foods onto a plate with vegetable, fruit, grain, protein and dairy sections, add water, count food groups and read simple label numbers.",
  topics: ["nutrition", "food groups", "balanced meals", "healthy plate", "vegetables", "fruits", "grains", "protein foods", "dairy", "water", "hydration", "food labels", "nutrition labels", "fibre", "fiber", "added sugar", "serving size"],
  lesson: `# Five food groups
Foods can be sorted into **five groups**. **Vegetables** are plant parts like leaves, roots and stems (carrots, broccoli, peas). **Fruits** hold a plant's seeds (apples, berries, oranges). **Grains** come from seeds such as wheat, rice, oats and corn (bread, pasta, oatmeal). **Protein foods** include eggs, fish, chicken, beans, nuts and seeds. **Dairy & alternatives** are milk, cheese, yogurt and fortified soy drinks. Each group gives the body different building blocks, so a mix is helpful.

# Building a balanced plate
A simple picture many people use: fill about **half the plate with vegetables and fruits**, about a quarter with **grains** and a quarter with **protein foods**, with **dairy or an alternative** on the side. Mixed dishes like a burrito or a veggie pizza slice count toward several groups at once. **Water** is an easy drink for staying hydrated. Some foods, like cookies or candy, are not part of a group; here they go on the extras side dish, and they can share the table with the rest of a meal.

# Reading labels (grades 6–8)
Packaged foods have labels. All the numbers are for one **serving**. **Fibre** helps digestion and helps you feel full; many people try to choose foods with more of it. **Added sugars** shows sugar put in while the food was made, separate from sugar that is naturally in fruit and milk.

# What to try
Tap a food, then tap where it goes on the plate (or drag it). The lab counts the food groups and gives friendly suggestions. Turn on the label reader to add up fibre and added sugar for the whole meal. This lab is general learning; everyone's needs are different.`,
  mount,
  challenges: [
    { text: "Put a food from **all five food groups** on the table.", check: (s) => s.groupsCovered >= 5, hint: "Look at the Food groups box: it lists the groups still missing. A mixed food like a sandwich counts for several." },
    { text: "Make fruits and vegetables fill **about half** of the plate (at least 4 foods on the plate).", check: (s) => s.halfFV, hint: "Count the foods in the vegetables and fruits sections; they should be at least half of the foods on the plate." },
    { text: "Add a **glass of water**.", check: (s) => s.water >= 1, hint: "Press 💧 + Glass of water." },
    { text: "Put **3 different vegetables** on the plate.", check: (s) => s.vegKinds >= 3, hint: "Try carrot sticks, broccoli and peas in the vegetables section." },
    { text: "Label reader: build a meal of 3 or more foods with **at least 12 g fibre** and **no more than 10 g added sugar**.", check: (s) => s.items >= 3 && s.fibre >= 12 && s.sugar <= 10, hint: "Turn on the label reader. Beans, pears, apples, oatmeal and a bean burrito are high in fibre." },
  ],
  quiz,
};
