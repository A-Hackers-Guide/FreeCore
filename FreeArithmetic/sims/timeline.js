// FreeArithmetic simulation: History timeline builder (order events, zoom by era, BCE/CE, measure durations).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng } from "../engine/rng.js";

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
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- data: events with years (negative = BCE). Dates marked c. are approximate. ---------- */
const E = (id, year, text, approx = false) => ({ id, year, text, approx });
const EVENTS = [
  E("writing", -3200, "Scribes in Sumer press the first wedge-shaped writing into clay", true),
  E("pyramid", -2560, "The Great Pyramid rises at Giza in Egypt", true),
  E("hammurabi", -1754, "King Hammurabi of Babylon has his law code carved in stone", true),
  E("olympics", -776, "The first recorded Olympic Games are held in Greece"),
  E("buddha", -528, "Siddhartha Gautama begins teaching in northern India", true),
  E("qin", -221, "Qin Shi Huang unites China as its first emperor"),
  E("caesar", -44, "Julius Caesar is killed in Rome"),
  E("vesuvius", 79, "Mount Vesuvius buries the town of Pompeii"),
  E("rome", 476, "The last Western Roman emperor is removed from power"),
  E("hastings", 1066, "The Normans win the Battle of Hastings in England"),
  E("magna", 1215, "English barons force King John to seal Magna Carta"),
  E("musa", 1324, "Mansa Musa of Mali makes his famous journey to Mecca"),
  E("plague", 1347, "The Black Death reaches Europe"),
  E("press", 1440, "Gutenberg builds his movable-type printing press in Europe", true),
  E("columbus", 1492, "Columbus's ships reach the Caribbean"),
  E("declaration", 1776, "The Declaration of Independence is adopted in the United States"),
  E("france", 1789, "The French Revolution begins"),
  E("flight", 1903, "The Wright brothers make the first powered aeroplane flight"),
  E("ww1", 1914, "World War I begins"),
  E("ww2", 1945, "World War II ends"),
  E("moon", 1969, "Astronauts walk on the Moon for the first time"),
  E("web", 1991, "The first website goes online"),
];
const ERAS = { all: { name: "All of history", from: -3500, to: 2050 }, ancient: { name: "Ancient (before 500 CE)", from: -3500, to: 500 },
  medieval: { name: "Middle Ages (500–1500)", from: 500, to: 1500 }, modern: { name: "Modern (1500–today)", from: 1500, to: 2050 } };

/* ---------- model (pure) ---------- */
const byId = (id) => EVENTS.find((e) => e.id === id);
export const model = {
  EVENTS, ERAS, byId,
  fmtYear: (y) => (y < 0 ? `${-y} BCE` : `${y} CE`),
  // there is no year 0: 1 BCE is followed directly by 1 CE
  yearsBetween(y1, y2) {
    const a = Math.min(y1, y2), b = Math.max(y1, y2);
    return a < 0 && b > 0 ? b - a - 1 : b - a;
  },
  // an astronomical number line position (1 BCE -> 0, 2 BCE -> -1) for drawing
  axis: (y) => (y < 0 ? y + 1 : y),
  sortIds: (ids) => ids.slice().sort((a, b) => byId(a).year - byId(b).year),
  isOrdered: (ids) => ids.every((id, i) => i === 0 || byId(ids[i - 1]).year <= byId(id).year),
  century(y) { const c = Math.ceil(Math.abs(y) / 100); return y < 0 ? -c : c; },
  eraOf: (y) => (y < 500 ? "ancient" : y < 1500 ? "medieval" : "modern"),
  // a deck of n distinct events, shuffled so it is never already in order (r = seeded rng)
  makeDeck(r, n = 5) {
    const ids = r.sample(EVENTS.map((e) => e.id), n);
    if (model.isOrdered(ids)) [ids[0], ids[n - 1]] = [ids[n - 1], ids[0]];
    return ids;
  },
  initial: () => ({ deck: model.makeDeck(makeRng(2024)), checked: false, solved: 0, era: "all", a: null, b: null }),
  describe(s) {
    const ya = s.a && byId(s.a).year, yb = s.b && byId(s.b).year;
    return { deck: s.deck.slice(), checked: s.checked, correct: s.checked && model.isOrdered(s.deck), solved: s.solved, era: s.era, a: s.a, b: s.b,
      years: s.a && s.b && s.a !== s.b ? model.yearsBetween(ya, yb) : null, crossesZero: !!(s.a && s.b && Math.min(ya, yb) < 0 && Math.max(ya, yb) > 0) };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "timeline";
const COLS = ["#f59e0b", "#3b82f6", "#10b981", "#ec4899", "#8b5cf6", "#ef4444"];
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-deck{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.sim-${ID}-card{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;background:var(--panel-2);border:2px solid var(--line);border-radius:12px;padding:6px 8px;touch-action:none}
.sim-${ID}-card.drag{opacity:.75;border-style:dashed;border-color:var(--accent)}
.sim-${ID}-card.ok{border-color:#10b981}.sim-${ID}-card.bad{border-color:#ef4444}
.sim-${ID}-grip{cursor:grab;font-size:1.3em;color:var(--muted);padding:4px 6px;user-select:none}
.sim-${ID}-card .yr{font-weight:700;color:var(--accent);white-space:nowrap}
.sim-${ID}-mv{display:flex;gap:4px}
.sim-${ID}-mv button{min-width:40px;background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:middle}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-ctl select{max-width:100%}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read b{color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const deck = h("ol", { class: `sim-${ID}-deck`, "aria-label": "Event cards, oldest first" });
  const checkBtn = B("Check order", () => { s.checked = true; if (model.isOrdered(s.deck)) s.solved++; changed(); }, null, "btn sm primary");
  const newBtn = B("New deck", () => { s.deck = model.makeDeck(makeRng((Math.random() * 4294967296) >>> 0), s.deck.length); s.checked = false; s.a = s.b = null; changed(); });
  const sizeBtn = B("6 cards", () => { const n = s.deck.length === 5 ? 6 : 5; sizeBtn.textContent = `${n === 5 ? 6 : 5} cards`; s.deck = model.makeDeck(makeRng((Math.random() * 4294967296) >>> 0), n); s.checked = false; s.a = s.b = null; changed(); });
  const eraBtns = Object.entries(ERAS).map(([k, v]) => B(v.name, () => { s.era = k; changed(); }));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 640 220", role: "img", "aria-label": "Timeline" });
  const sel = (w) => h("select", { class: "input", "aria-label": w === "a" ? "Measure from event" : "Measure to event", onchange: (e) => { s[w] = e.target.value || null; changed(); } });
  const selA = sel("a"), selB = sel("b");
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = B("Reset", () => { s = model.initial(); sizeBtn.textContent = "6 cards"; changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: "small muted" }, "Put the cards in order from oldest (top) to newest (bottom). Drag the ⠿ grip or use the arrows."),
    deck, h("div", { class: `sim-${ID}-row` }, checkBtn, newBtn, sizeBtn, reset),
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Zoom to era" }, eraBtns), svg,
    h("div", { class: `sim-${ID}-ctl` }, h("span", {}, "Measure years between:"), selA, selB), read));

  const moveCard = (i, d) => { const j = i + d; if (j < 0 || j >= s.deck.length) return; [s.deck[i], s.deck[j]] = [s.deck[j], s.deck[i]]; s.checked = false; changed(); };
  // pointer drag on the grip: reorder by the card's vertical position
  let drag = null;
  function startDrag(e, i) {
    e.preventDefault();
    drag = { i, el: deck.children[i] };
    drag.el.classList.add("drag");
  }
  function moveDrag(e) {
    if (!drag) return;
    const items = [...deck.children];
    for (let j = 0; j < items.length; j++) {
      const b = items[j].getBoundingClientRect();
      if (j !== drag.i && e.clientY > b.top && e.clientY < b.bottom) {
        const [id] = s.deck.splice(drag.i, 1); s.deck.splice(j, 0, id); drag.i = j; s.checked = false;
        draw(); drag.el = deck.children[j]; drag.el.classList.add("drag");
        break;
      }
    }
  }
  function endDrag() { if (!drag) return; drag = null; changed(); }

  function draw() {
    const d = model.describe(s);
    deck.replaceChildren(...s.deck.map((id, i) => {
      const ev = byId(id);
      const grip = h("span", { class: `sim-${ID}-grip`, "aria-hidden": "true" }, "⠿");
      grip.addEventListener("pointerdown", (e) => startDrag(e, i));
      const ok = s.checked ? (model.sortIds(s.deck)[i] === id ? " ok" : " bad") : "";
      return h("li", { class: `sim-${ID}-card${ok}` }, grip,
        h("span", {}, h("span", { class: `sim-${ID}-dot`, style: `background:${COLS[i % COLS.length]}` }), ev.text, s.checked ? h("span", { class: "yr" }, `  ${ev.approx ? "c. " : ""}${model.fmtYear(ev.year)}`) : ""),
        h("span", { class: `sim-${ID}-mv` }, B("↑", () => moveCard(i, -1), `Move "${ev.text}" earlier`), B("↓", () => moveCard(i, 1), `Move "${ev.text}" later`)));
    }));
    eraBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(ERAS)[i] === s.era)));
    for (const [selEl, v] of [[selA, s.a], [selB, s.b]]) {
      selEl.replaceChildren(h("option", { value: "" }, selEl === selA ? "From…" : "To…"), ...s.deck.map((id) => h("option", { value: id }, byId(id).text.slice(0, 48) + (byId(id).text.length > 48 ? "…" : ""))));
      selEl.value = v || "";
    }
    // timeline drawing: every event is shown; dates only after Check
    const era = ERAS[s.era], x0 = 30, W = 580, ax = (y) => x0 + ((model.axis(y) - model.axis(era.from)) / (model.axis(era.to) - model.axis(era.from))) * W, y0 = 120;
    svg.replaceChildren(h("svg:line", { x1: x0, y1: y0, x2: x0 + W, y2: y0, stroke: "var(--text)", "stroke-width": 3 }));
    const span = era.to - era.from, stepY = span > 3000 ? 1000 : span > 800 ? 250 : 100;
    for (let y = Math.ceil(era.from / stepY) * stepY; y <= era.to; y += stepY) {
      const yy = y === 0 ? 1 : y, x = ax(yy);
      svg.append(h("svg:line", { x1: x, y1: y0 - 8, x2: x, y2: y0 + 8, stroke: "var(--text)", "stroke-width": 2 }));
      svg.append(h("svg:text", { x, y: y0 + 32, "text-anchor": "middle", style: "font-size:16px;fill:var(--muted)" }, y === 0 ? "1 CE" : y < 0 ? `${-y} BCE` : `${y}`));
    }
    if (era.from < 0 && era.to > 0) { const x = ax(1); svg.append(h("svg:text", { x: x + 6, y: 30, style: "font-size:15px;fill:var(--muted)" }, "BCE ◀ ▶ CE"), h("svg:line", { x1: x, y1: 36, x2: x, y2: y0, stroke: "var(--muted)", "stroke-dasharray": "4 4" })); }
    if (s.a && s.b && s.a !== s.b) {
      const cl = (x) => Math.max(x0, Math.min(x0 + W, x)), xa = cl(ax(byId(s.a).year)), xb = cl(ax(byId(s.b).year));
      svg.append(h("svg:rect", { x: Math.min(xa, xb), y: y0 + 46, width: Math.max(2, Math.abs(xb - xa)), height: 12, fill: "#ec4899", opacity: 0.7, rx: 6 }));
    }
    s.deck.forEach((id, i) => {
      const ev = byId(id); if (!s.checked || ev.year < era.from || ev.year > era.to) return; // dots appear after Check so they do not give the order away
      const x = ax(ev.year), lift = 18 + (i % 3) * 26;
      svg.append(h("svg:line", { x1: x, y1: y0, x2: x, y2: y0 - lift, stroke: COLS[i % COLS.length], "stroke-width": 3 }),
        h("svg:circle", { cx: x, cy: y0 - lift, r: 9, fill: COLS[i % COLS.length], stroke: "var(--panel)", "stroke-width": 2 }));
      if (s.checked) svg.append(h("svg:text", { x: Math.max(40, Math.min(600, x)), y: y0 - lift - 14, "text-anchor": "middle", style: "font-size:15px" }, model.fmtYear(ev.year)));
    });
    const out = [];
    if (!s.checked) out.push(h("div", { class: "small muted" }, "The event dots appear on the timeline after you check."));
    if (s.checked) out.push(h("div", {}, d.correct ? h("b", {}, `In order! Decks solved: ${s.solved}.`) : "Not quite: the red cards are in the wrong place. Use the years to fix them."));
    else out.push(h("div", {}, "Order the cards, then press Check order to reveal the years."));
    if (d.years != null) {
      const ya = byId(s.a).year, yb = byId(s.b).year, lo = Math.min(ya, yb), hi = Math.max(ya, yb);
      out.push(h("div", {}, h("b", {}, `${d.years.toLocaleString("en")} years`), ` from ${model.fmtYear(lo)} to ${model.fmtYear(hi)}`,
        d.crossesZero ? ` (${-lo} + ${hi} − 1, because there is no year 0)` : ` (${hi < 0 ? `${-lo} − ${-hi}` : `${hi} − ${lo}`})`, "."));
    }
    read.replaceChildren(...out);
  }
  window.addEventListener("pointerup", endDrag); window.addEventListener("pointercancel", endDrag); window.addEventListener("pointermove", moveDrag);
  draw();
  return { destroy() { window.removeEventListener("pointerup", endDrag); window.removeEventListener("pointercancel", endDrag); window.removeEventListener("pointermove", moveDrag); root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const ids = r.sample(EVENTS.map((e) => e.id), 4), sorted = model.sortIds(ids);
    out.push({ q: "Put these events in order from **earliest** to **latest**.", choices: ids.map((id) => byId(id).text), a: { kind: "order", order: sorted.map((id) => ids.indexOf(id)) }, keypad: "choice",
      hints: ["BCE years count down toward year 1, so a bigger BCE number is earlier.", "Every BCE date comes before every CE date."],
      steps: sorted.map((id, i) => `${i + 1}. ${byId(id).text} (${byId(id).approx ? "c. " : ""}${model.fmtYear(byId(id).year)})`), data: { ids } });
  }
  {
    const a = r.int(2, 40) * 25, b = r.int(1, 80) * 25, yrs = model.yearsBetween(-a, b);
    out.push({ q: `How many years passed from ${a} BCE to ${b} CE?`, a: { kind: "num", value: yrs }, unit: "years",
      hints: [`From ${a} BCE to 1 BCE, then from 1 CE to ${b} CE.`, "There is no year 0, so subtract 1 after adding."],
      steps: [`$${a} + ${b} = ${a + b}$`, `No year 0: $${a + b} - 1 = ${yrs}$ years.`], data: { a: -a, b } });
  }
  {
    const bce = r.chance(0.35), y = bce ? -r.int(101, 1999) : r.int(101, 2025);
    const c = Math.abs(model.century(y));
    const sfx = (n) => (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
    out.push({ q: `The year ${model.fmtYear(y)} is in which century${bce ? " BCE" : ""}? (Type the number.)`, a: { kind: "num", value: c }, prompt: "century:",
      hints: ["The 1st century is years 1–100, the 2nd is 101–200, and so on.", "Divide by 100 and round **up**."],
      steps: [`$${Math.abs(y)} \\div 100 = ${Math.abs(y) / 100}$, rounded up is $${c}$.`, `It is the ${c}${sfx(c)} century${bce ? " BCE" : ""}.`], data: { year: y } });
  }
  {
    const a = r.int(2, 30) * 50; let b = r.int(2, 30) * 50; if (b === a) b = a + 150;
    const earlier = Math.max(a, b), later = Math.min(a, b);
    out.push(mc(r, `Which year came **first**: ${a} BCE or ${b} BCE?`, `${earlier} BCE`, [`${later} BCE`, "They are the same year"],
      ["BCE years count backward toward year 1.", "The bigger the BCE number, the longer ago it was."], [`${earlier} BCE is ${earlier - later} years before ${later} BCE.`, `${earlier} BCE came first.`], { a: -a, b: -b }));
  }
  return out;
}

export default {
  id: ID, title: "Timeline builder", area: "social", category: "worldhistory",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10"], icon: "🗓️",
  desc: "Drag history events into order, zoom by era, and measure the years between them across BCE and CE.",
  lesson: `# Putting the past in order
A **timeline** places events along a line in the order they happened. Historians count years from a starting point: years after it are **CE** (Common Era) and count up, years before it are **BCE** (Before the Common Era) and count **down** toward it. So 500 BCE is earlier than 200 BCE.

# Build it
Drag the cards (or use the ↑ ↓ arrows) so the oldest event is at the top, then press **Check order**. Green cards are in the right spot; red ones need to move. Zoom into an **era** to spread crowded dots apart.

# How long between?
Pick two events to measure. If both are CE, subtract. If both are BCE, subtract the smaller number from the bigger. If one is BCE and one is CE, add the two numbers and then **subtract 1**, because the calendar jumps straight from 1 BCE to 1 CE with no year 0.

Some very old dates are approximate (marked c., for *circa*, "about").`,
  mount,
  challenges: [
    { text: "Put the deck in order from oldest to newest and press **Check order**.", check: (s) => s.correct === true, hint: "Find the earliest event first: anything BCE comes before anything CE." },
    { text: "Zoom into the **Ancient** era.", check: (s) => s.era === "ancient", hint: "Press the Ancient era button under the cards." },
    { text: "Measure between one **BCE** event and one **CE** event.", check: (s) => s.years != null && s.crossesZero, hint: "Choose one event from before year 1 and one after it. Watch for the minus 1!" },
    { text: "Find two events in your deck more than **2,000 years** apart.", check: (s) => s.years != null && s.years > 2000, hint: "Pair the oldest event in the deck with the newest." },
    { text: "Solve **3 decks** in a row (press New deck after each).", check: (s) => s.solved >= 3, hint: "After a correct check, press New deck and order the next set." },
  ],
  quiz,
};
