// FreeArithmetic simulation: History timeline builder (order events from themed packs, zoom by era, BCE/CE,
// measure durations, and build your own personal timeline).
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
// Extra events for the themed packs (descriptions written for this app; c. = approximate date).
const PACK_EVENTS = [
  // ancient world
  E("indus", -2600, "Planned cities such as Mohenjo-daro flourish in the Indus Valley", true),
  E("stonehenge", -2500, "Builders raise the great sarsen stones at Stonehenge", true),
  E("shang", -1600, "The Shang dynasty begins to rule along China's Yellow River", true),
  E("tut", -1323, "The young pharaoh Tutankhamun is buried in the Valley of the Kings", true),
  E("romefound", -753, "Rome's traditional founding date, according to Roman legend", true),
  E("marathon", -490, "Athenian soldiers defeat a Persian army at Marathon"),
  E("parthenon", -432, "Work on the Parthenon temple in Athens is finished"),
  E("alexander", -323, "Alexander the Great dies in Babylon"),
  E("ashoka", -261, "After the bloody Kalinga war, Emperor Ashoka turns to Buddhism", true),
  E("augustus", -27, "Octavian takes the name Augustus and becomes Rome's first emperor"),
  E("hadrian", 122, "Soldiers begin building Hadrian's Wall across northern Britain"),
  E("constantinople", 330, "Constantine dedicates his new capital, Constantinople"),
  // medieval world
  E("hagia", 537, "The great domed church of Hagia Sophia is completed"),
  E("tang", 618, "The Tang dynasty begins a golden age in China"),
  E("heian", 794, "Japan's capital moves to Heian-kyō, today's Kyoto"),
  E("charlemagne", 800, "Charlemagne is crowned emperor in Rome"),
  E("crusade", 1096, "The First Crusade sets out from Europe"),
  E("angkor", 1150, "The temple of Angkor Wat is completed in the Khmer Empire", true),
  E("genghis", 1206, "Temüjin is proclaimed Genghis Khan, ruler of the Mongols"),
  E("tenochtitlan", 1325, "The Mexica found Tenochtitlan on an island in Lake Texcoco", true),
  E("ming", 1368, "The Ming dynasty takes power in China"),
  E("hangul", 1446, "King Sejong publishes the Hangul alphabet for Korean"),
  E("fallconst", 1453, "Ottoman forces capture Constantinople"),
  // age of exploration
  E("zhenghe", 1405, "Zheng He's treasure fleet sails on its first voyage from China"),
  E("dias", 1488, "Bartolomeu Dias sails around the southern tip of Africa"),
  E("dagama", 1498, "Vasco da Gama reaches India by sea from Portugal"),
  E("cabral", 1500, "Pedro Álvares Cabral's fleet reaches the coast of Brazil"),
  E("cortes", 1521, "Tenochtitlan falls to Spanish soldiers and their Indigenous allies"),
  E("magellan", 1522, "The last ship of Magellan's expedition completes the first voyage around the world"),
  E("jamestown", 1607, "English colonists found Jamestown in Virginia"),
  E("tasman", 1642, "Abel Tasman's ships reach Tasmania and New Zealand"),
  E("cook", 1770, "James Cook charts the east coast of Australia"),
  // modern world
  E("haiti", 1804, "Haiti declares independence after a revolution led by formerly enslaved people"),
  E("waterloo", 1815, "Napoleon is defeated at the Battle of Waterloo"),
  E("meiji", 1868, "The Meiji Restoration begins rapid change in Japan"),
  E("nzvote", 1893, "New Zealand becomes the first self-governing country where women vote in national elections"),
  E("indiaindep", 1947, "India and Pakistan become independent"),
  E("berlinwall", 1989, "Crowds open the Berlin Wall"),
  E("mandela", 1994, "Nelson Mandela is elected president of South Africa"),
  // United States
  E("mayflower", 1620, "The Mayflower lands the Pilgrims at Plymouth"),
  E("constitution", 1787, "Delegates sign the US Constitution in Philadelphia"),
  E("louisiana", 1803, "The Louisiana Purchase roughly doubles the size of the United States"),
  E("civilwar", 1861, "The American Civil War begins"),
  E("emancipation", 1863, "Lincoln issues the Emancipation Proclamation"),
  E("nineteenth", 1920, "The 19th Amendment guarantees women the right to vote"),
  E("brown", 1954, "Brown v. Board of Education rules school segregation unconstitutional"),
  E("civilrights", 1964, "The Civil Rights Act becomes law"),
  // science & invention
  E("euclid", -300, "Euclid writes the Elements, a famous geometry textbook", true),
  E("eratosthenes", -240, "Eratosthenes estimates the size of the Earth using shadows", true),
  E("paper", 105, "Cai Lun improves papermaking in Han China"),
  E("zero", 628, "Brahmagupta writes rules for calculating with zero"),
  E("copernicus", 1543, "Copernicus publishes his Sun-centred model of the planets"),
  E("galileo", 1610, "Galileo reports moons circling Jupiter"),
  E("newton", 1687, "Newton publishes his laws of motion and gravity"),
  E("darwin", 1859, "Darwin publishes On the Origin of Species"),
  E("telephone", 1876, "Alexander Graham Bell patents the telephone"),
  E("penicillin", 1928, "Alexander Fleming discovers penicillin"),
  E("dnahelix", 1953, "Scientists describe the double-helix shape of DNA"),
  // Africa
  E("kush", -744, "Kushite kings from Nubia begin ruling Egypt", true),
  E("carthage", -146, "Rome destroys the city of Carthage"),
  E("aksum", 330, "King Ezana makes Christianity the faith of the kingdom of Aksum", true),
  E("lalibela", 1200, "Churches are carved out of solid rock at Lalibela in Ethiopia", true),
  E("zimbabwe", 1300, "Great Zimbabwe's tall stone walls rise in southern Africa", true),
  E("songhai", 1468, "Sunni Ali of Songhai captures Timbuktu"),
  E("suez", 1869, "The Suez Canal opens, linking the Mediterranean and Red Seas"),
  E("ghana", 1957, "Ghana becomes independent from British rule"),
  // Asia
  E("confucius", -551, "Confucius is born in the state of Lu, in China"),
  E("silkroad", -130, "Han envoy Zhang Qian's journeys help open the Silk Road", true),
  E("taj", 1653, "The Taj Mahal complex is completed in Agra, India", true),
];
const ALL = [...EVENTS, ...PACK_EVENTS];
// Event packs: lists of event ids. "mixed" is the original deck. No two events in a pack share a year.
const PACKS = {
  mixed: { name: "Mixed history", ids: EVENTS.map((e) => e.id) },
  ancient: { name: "Ancient world", ids: ["writing", "indus", "stonehenge", "pyramid", "hammurabi", "tut", "olympics", "romefound", "marathon", "parthenon", "alexander", "ashoka", "qin", "augustus", "vesuvius", "hadrian", "constantinople"] },
  medieval: { name: "Medieval world", ids: ["rome", "hagia", "tang", "heian", "charlemagne", "hastings", "crusade", "angkor", "genghis", "magna", "tenochtitlan", "plague", "ming", "hangul", "fallconst"] },
  exploration: { name: "Age of exploration", ids: ["zhenghe", "dias", "columbus", "dagama", "cabral", "cortes", "magellan", "jamestown", "tasman", "cook"] },
  modern: { name: "Modern world", ids: ["declaration", "france", "haiti", "waterloo", "meiji", "nzvote", "flight", "ww1", "ww2", "indiaindep", "moon", "berlinwall", "web", "mandela"] },
  us: { name: "US history", ids: ["jamestown", "mayflower", "declaration", "constitution", "louisiana", "civilwar", "emancipation", "nineteenth", "brown", "civilrights", "moon"] },
  science: { name: "Science & invention", ids: ["euclid", "eratosthenes", "paper", "zero", "press", "copernicus", "galileo", "newton", "darwin", "telephone", "flight", "penicillin", "dnahelix", "web"] },
  africa: { name: "Africa", ids: ["pyramid", "kush", "carthage", "aksum", "lalibela", "zimbabwe", "musa", "songhai", "suez", "ghana", "mandela"] },
  asia: { name: "Asia", ids: ["indus", "shang", "confucius", "buddha", "qin", "silkroad", "tang", "heian", "genghis", "hangul", "taj", "meiji", "indiaindep"] },
};
const ERAS = { all: { name: "All of history", from: -3500, to: 2050 }, ancient: { name: "Ancient (before 500 CE)", from: -3500, to: 500 },
  medieval: { name: "Middle Ages (500–1500)", from: 500, to: 1500 }, modern: { name: "Modern (1500–today)", from: 1500, to: 2050 } };

/* ---------- model (pure) ---------- */
const byId = (id) => ALL.find((e) => e.id === id);
// look up an event id, including the learner's own events in state s
const look = (s, id) => (s && s.custom && s.custom.find((e) => e.id === id)) || byId(id);
export const model = {
  EVENTS, ERAS, byId, PACKS, PACK_EVENTS, ALL, look,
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
  // a deck of n distinct events from a pack, shuffled so it is never already in order (r = seeded rng)
  makeDeck(r, n = 5, pack = "mixed") {
    const ids = r.sample((PACKS[pack] || PACKS.mixed).ids, n);
    if (model.isOrdered(ids)) [ids[0], ids[n - 1]] = [ids[n - 1], ids[0]];
    return ids;
  },
  initial: () => ({ deck: model.makeDeck(makeRng(2024)), checked: false, solved: 0, era: "all", a: null, b: null, pack: "mixed", mode: "order", custom: [], nextId: 1 }),
  // Build-your-own: add a personal event (pure). year: negative = BCE; returns the new state (unchanged if invalid).
  addCustom(s, text, year) {
    const t = String(text || "").trim().slice(0, 80), y = Math.trunc(Number(year));
    if (!t || !Number.isFinite(y) || y === 0 || Math.abs(y) > 10000) return s;
    const n = s.nextId || 1;
    return { ...s, custom: [...(s.custom || []), { id: "my" + n, year: y, text: t, approx: false, mine: true }], nextId: n + 1 };
  },
  removeCustom: (s, id) => ({ ...s, custom: (s.custom || []).filter((e) => e.id !== id), a: s.a === id ? null : s.a, b: s.b === id ? null : s.b }),
  sortedCustom: (s) => (s.custom || []).slice().sort((x, y) => x.year - y.year),
  describe(s) {
    const ya = s.a && look(s, s.a) && look(s, s.a).year, yb = s.b && look(s, s.b) && look(s, s.b).year;
    const ok = s.a && s.b && s.a !== s.b && ya != null && yb != null;
    const custom = model.sortedCustom(s);
    return { deck: s.deck.slice(), checked: s.checked, correct: s.checked && model.isOrdered(s.deck), solved: s.solved, era: s.era, a: s.a, b: s.b,
      years: ok ? model.yearsBetween(ya, yb) : null, crossesZero: !!(ok && Math.min(ya, yb) < 0 && Math.max(ya, yb) > 0),
      pack: s.pack || "mixed", mode: s.mode || "order", customCount: custom.length, custom: custom.map((e) => ({ year: e.year, text: e.text })),
      measuringCustom: !!(ok && String(s.a).startsWith("my") && String(s.b).startsWith("my")) };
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
  const seed = () => (Math.random() * 4294967296) >>> 0;
  const deck = h("ol", { class: `sim-${ID}-deck`, "aria-label": "Event cards, oldest first" });
  const checkBtn = B("Check order", () => { s.checked = true; if (model.isOrdered(s.deck)) s.solved++; changed(); }, null, "btn sm primary");
  const newBtn = B("New deck", () => { s.deck = model.makeDeck(makeRng(seed()), s.deck.length, s.pack); s.checked = false; s.a = s.b = null; changed(); });
  const sizeBtn = B("6 cards", () => { const n = s.deck.length === 5 ? 6 : 5; sizeBtn.textContent = `${n === 5 ? 6 : 5} cards`; s.deck = model.makeDeck(makeRng(seed()), n, s.pack); s.checked = false; s.a = s.b = null; changed(); });
  const eraKeys = [...Object.keys(ERAS), "fit"];
  const eraBtns = eraKeys.map((k) => B(k === "fit" ? "Fit to cards" : ERAS[k].name, () => { s.era = k; changed(); }));
  const packSel = h("select", { class: "input", "aria-label": "Event pack", onchange: (e) => { s.pack = e.target.value; s.deck = model.makeDeck(makeRng(seed()), s.deck.length, s.pack); s.checked = false; s.a = s.b = null; changed(); } },
    Object.entries(PACKS).map(([k, p]) => h("option", { value: k }, p.name)));
  const modeBtns = [["order", "Order the cards"], ["build", "Build your own timeline"]].map(([m, t]) => B(t, () => { s.mode = m; s.a = s.b = null; changed(); }));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 640 220", role: "img", "aria-label": "Timeline" });
  const sel = (w) => h("select", { class: "input", "aria-label": w === "a" ? "Measure from event" : "Measure to event", onchange: (e) => { s[w] = e.target.value || null; changed(); } });
  const selA = sel("a"), selB = sel("b");
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = B("Reset", () => { s = model.initial(); sizeBtn.textContent = "6 cards"; packSel.value = "mixed"; changed(); });
  // build-your-own form
  const txt = h("input", { class: "input", type: "text", maxlength: "80", "aria-label": "What happened", placeholder: "What happened? (e.g. I was born)" });
  const yr = h("input", { class: "input", type: "number", min: "1", max: "10000", step: "1", "aria-label": "Year", placeholder: "Year", style: "width:7em" });
  const era = h("select", { class: "input", "aria-label": "BCE or CE" }, h("option", { value: "CE" }, "CE"), h("option", { value: "BCE" }, "BCE"));
  const formMsg = h("div", { class: "small muted", "aria-live": "polite" });
  const addBtn = B("Add event", () => {
    const y = Math.trunc(Number(yr.value));
    if (!txt.value.trim()) { formMsg.textContent = "Write what happened first."; return; }
    if (!Number.isFinite(y) || y < 1 || y > 10000) { formMsg.textContent = "Enter a year from 1 to 10000 (there is no year 0)."; return; }
    const before = (s.custom || []).length;
    s = model.addCustom(s, txt.value, era.value === "BCE" ? -y : y);
    formMsg.textContent = s.custom.length > before ? "Added." : "That event could not be added.";
    txt.value = ""; yr.value = "";
    changed();
    try { txt.focus(); } catch (e) { /* ok */ }
  }, null, "btn sm primary");
  for (const el of [txt, yr]) el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addBtn.click(); } });
  const myList = h("ol", { class: `sim-${ID}-deck`, "aria-label": "Your events, oldest first" });
  const orderBox = h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: "small muted" }, "Put the cards in order from oldest (top) to newest (bottom). Drag the ⠿ grip or use the arrows."),
    deck, h("div", { class: `sim-${ID}-row` }, checkBtn, newBtn, sizeBtn, reset));
  const buildBox = h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: "small muted" }, "Add events from your own life or anything you are studying. They sort themselves into order. They stay on this page only and are not saved."),
    h("div", { class: `sim-${ID}-row` }, txt, yr, era, addBtn), formMsg, myList);
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Mode" }, modeBtns),
    h("div", { class: `sim-${ID}-ctl` }, h("label", {}, "Event pack: "), packSel),
    orderBox, buildBox,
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
  const short = (t) => t.slice(0, 48) + (t.length > 48 ? "…" : "");
  const dateOf = (ev) => `${ev.approx ? "c. " : ""}${model.fmtYear(ev.year)}`;

  function draw() {
    const d = model.describe(s), build = s.mode === "build";
    orderBox.style.display = build ? "none" : "";
    buildBox.style.display = build ? "" : "none";
    packSel.parentNode.style.display = build ? "none" : "";
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0 ? "order" : "build") === s.mode)));
    packSel.value = s.pack;
    deck.replaceChildren(...s.deck.map((id, i) => {
      const ev = byId(id);
      const grip = h("span", { class: `sim-${ID}-grip`, "aria-hidden": "true" }, "⠿");
      grip.addEventListener("pointerdown", (e) => startDrag(e, i));
      const ok = s.checked ? (model.sortIds(s.deck)[i] === id ? " ok" : " bad") : "";
      return h("li", { class: `sim-${ID}-card${ok}` }, grip,
        h("span", {}, h("span", { class: `sim-${ID}-dot`, style: `background:${COLS[i % COLS.length]}` }), ev.text, s.checked ? h("span", { class: "yr" }, `  ${dateOf(ev)}`) : ""),
        h("span", { class: `sim-${ID}-mv` }, B("↑", () => moveCard(i, -1), `Move "${ev.text}" earlier`), B("↓", () => moveCard(i, 1), `Move "${ev.text}" later`)));
    }));
    const mine = model.sortedCustom(s);
    myList.replaceChildren(...(mine.length ? mine.map((ev, i) => h("li", { class: `sim-${ID}-card` }, h("span", { class: `sim-${ID}-dot`, style: `background:${COLS[i % COLS.length]}`, "aria-hidden": "true" }),
      h("span", {}, ev.text, h("span", { class: "yr" }, `  ${model.fmtYear(ev.year)}`)),
      h("span", { class: `sim-${ID}-mv` }, B("✕", () => { s = model.removeCustom(s, ev.id); changed(); }, `Remove "${ev.text}"`)))) : [h("li", { class: "small muted" }, "No events yet.")]));
    eraBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(eraKeys[i] === s.era)));
    const shown = build ? mine : s.deck.map((id) => byId(id));
    for (const [selEl, v] of [[selA, s.a], [selB, s.b]]) {
      selEl.replaceChildren(h("option", { value: "" }, selEl === selA ? "From…" : "To…"), ...shown.map((ev) => h("option", { value: ev.id }, short(ev.text))));
      selEl.value = shown.some((ev) => ev.id === v) ? v : "";
    }
    // timeline drawing: deck dots appear only after Check (so they do not give the order away); your own events always show
    let span = ERAS[s.era] || ERAS.all;
    if (s.era === "fit" && shown.length) {
      const ys = shown.map((ev) => ev.year), lo = Math.min(...ys), hi = Math.max(...ys), pad = Math.max(5, Math.round((hi - lo) * 0.08));
      span = { from: lo - pad, to: hi + pad };
    }
    const x0 = 30, W = 580, den = Math.max(1, model.axis(span.to) - model.axis(span.from)), ax = (y) => x0 + ((model.axis(y) - model.axis(span.from)) / den) * W, y0 = 120;
    svg.replaceChildren(h("svg:line", { x1: x0, y1: y0, x2: x0 + W, y2: y0, stroke: "var(--text)", "stroke-width": 3 }));
    const width = span.to - span.from, stepY = width > 3000 ? 1000 : width > 800 ? 250 : width > 300 ? 100 : width > 120 ? 25 : width > 40 ? 10 : width > 12 ? 2 : 1;
    for (let y = Math.ceil(span.from / stepY) * stepY; y <= span.to; y += stepY) {
      const yy = y === 0 ? 1 : y, x = ax(yy);
      svg.append(h("svg:line", { x1: x, y1: y0 - 8, x2: x, y2: y0 + 8, stroke: "var(--text)", "stroke-width": 2 }));
      svg.append(h("svg:text", { x, y: y0 + 32, "text-anchor": "middle", style: "font-size:16px;fill:var(--muted)" }, y === 0 ? "1 CE" : y < 0 ? `${-y} BCE` : `${y}`));
    }
    if (span.from < 0 && span.to > 0) { const x = ax(1); svg.append(h("svg:text", { x: x + 6, y: 30, style: "font-size:15px;fill:var(--muted)" }, "BCE ◀ ▶ CE"), h("svg:line", { x1: x, y1: 36, x2: x, y2: y0, stroke: "var(--muted)", "stroke-dasharray": "4 4" })); }
    if (d.years != null) {
      const cl = (x) => Math.max(x0, Math.min(x0 + W, x)), xa = cl(ax(look(s, s.a).year)), xb = cl(ax(look(s, s.b).year));
      svg.append(h("svg:rect", { x: Math.min(xa, xb), y: y0 + 46, width: Math.max(2, Math.abs(xb - xa)), height: 12, fill: "#ec4899", opacity: 0.7, rx: 6 }));
    }
    shown.forEach((ev, i) => {
      if ((!build && !s.checked) || ev.year < span.from || ev.year > span.to) return;
      const x = ax(ev.year), lift = 18 + (i % 3) * 26, c = COLS[i % COLS.length];
      svg.append(h("svg:line", { x1: x, y1: y0, x2: x, y2: y0 - lift, stroke: c, "stroke-width": 3 }),
        h("svg:circle", { cx: x, cy: y0 - lift, r: 9, fill: c, stroke: "var(--panel)", "stroke-width": 2 }),
        h("svg:text", { x: Math.max(40, Math.min(600, x)), y: y0 - lift - 14, "text-anchor": "middle", style: "font-size:15px" }, build ? short(ev.text).slice(0, 18) : model.fmtYear(ev.year)));
    });
    const out = [];
    if (build) out.push(h("div", {}, mine.length ? `Your timeline has ${mine.length} event${mine.length === 1 ? "" : "s"}. Pick two to measure the years between them.` : "Add a few events to start your timeline."));
    else {
      if (!s.checked) out.push(h("div", { class: "small muted" }, "The event dots appear on the timeline after you check."));
      if (s.checked) out.push(h("div", {}, d.correct ? h("b", {}, `In order! Decks solved: ${s.solved}.`) : "Not quite: the red cards are in the wrong place. Use the years to fix them."));
      else out.push(h("div", {}, `Pack: ${PACKS[s.pack].name}. Order the cards, then press Check order to reveal the years.`));
    }
    if (d.years != null) {
      const ya = look(s, s.a).year, yb = look(s, s.b).year, lo = Math.min(ya, yb), hi = Math.max(ya, yb);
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
  {
    // which event in a themed pack came first?
    const pk = r.pick(Object.keys(PACKS).filter((k) => k !== "mixed")), ids = r.sample(PACKS[pk].ids, 3), first = model.sortIds(ids)[0];
    out.push(mc(r, `${PACKS[pk].name}: which of these happened **first**?`, byId(first).text, ids.filter((id) => id !== first).map((id) => byId(id).text),
      ["Compare the dates: any BCE date is earlier than any CE date.", "Bigger BCE numbers are further back in time."],
      model.sortIds(ids).map((id, i) => `${i + 1}. ${byId(id).text} (${byId(id).approx ? "c. " : ""}${model.fmtYear(byId(id).year)})`), { pack: pk, ids }));
  }
  return out;
}

export default {
  id: ID, title: "History timeline builder", area: "social", category: "worldhistory",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10"], icon: "🗓️",
  desc: "Order history events from themed packs, zoom by era, measure the years between them across BCE and CE, and build your own timeline.",
  topics: ["timeline", "chronological order", "bce and ce", "centuries", "ancient history", "medieval history", "age of exploration", "modern history", "us history", "history of science", "african history", "asian history", "personal timeline"],
  lesson: `# Putting the past in order
A **timeline** places events along a line in the order they happened. Historians count years from a starting point: years after it are **CE** (Common Era) and count up, years before it are **BCE** (Before the Common Era) and count **down** toward it. So 500 BCE is earlier than 200 BCE.

# Build it
Drag the cards (or use the ↑ ↓ arrows) so the oldest event is at the top, then press **Check order**. Green cards are in the right spot; red ones need to move. Zoom into an **era** to spread crowded dots apart.

# How long between?
Pick two events to measure. If both are CE, subtract. If both are BCE, subtract the smaller number from the bigger. If one is BCE and one is CE, add the two numbers and then **subtract 1**, because the calendar jumps straight from 1 BCE to 1 CE with no year 0.

Some very old dates are approximate (marked c., for *circa*, "about").

# Event packs and your own timeline
Choose an **event pack** (Ancient world, Medieval world, Age of exploration, Modern world, US history, Science & invention, Africa or Asia) to get cards on one theme. Switch to **Build your own timeline** to add events from your own life or a topic you are studying: type what happened and the year, choose BCE or CE, and the timeline sorts itself. **Fit to cards** zooms the line to just the events you have.`,
  mount,
  challenges: [
    { text: "Put the deck in order from oldest to newest and press **Check order**.", check: (s) => s.correct === true, hint: "Find the earliest event first: anything BCE comes before anything CE." },
    { text: "Zoom into the **Ancient** era.", check: (s) => s.era === "ancient", hint: "Press the Ancient era button under the cards." },
    { text: "Measure between one **BCE** event and one **CE** event.", check: (s) => s.years != null && s.crossesZero, hint: "Choose one event from before year 1 and one after it. Watch for the minus 1!" },
    { text: "Find two events in your deck more than **2,000 years** apart.", check: (s) => s.years != null && s.years > 2000, hint: "Pair the oldest event in the deck with the newest." },
    { text: "Solve **3 decks** in a row (press New deck after each).", check: (s) => s.solved >= 3, hint: "After a correct check, press New deck and order the next set." },
    { text: "In **Build your own timeline**, add at least **3 events** and measure the years between two of them.", check: (s) => s.mode === "build" && s.customCount >= 3 && s.measuringCustom === true && s.years != null, hint: "Add events like the year you were born or started school, then pick two in the Measure menus." },
  ],
  quiz,
};
