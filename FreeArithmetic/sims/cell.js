// FreeArithmetic sim: Cell explorer (animal, plant, bacterium). Pure model exported for tests; DOM only inside mount().

/* ------------------------------------------------------------------ model */
// in: { animal, plant, bacteria } -> true | false | "some"; notes per type where useful.
const ORGANELLES = [
  { id: "membrane", name: "Cell membrane", col: "#f59e0b", in: { animal: true, plant: true, bacteria: true },
    fn: "A thin, flexible double layer of fat-like molecules that wraps the cell and controls what goes in and out." },
  { id: "wall", name: "Cell wall", col: "#65a30d", in: { animal: false, plant: true, bacteria: true },
    fn: "A stiff layer outside the membrane that gives support and stops the cell bursting when it takes in water.",
    note: { plant: "Made of cellulose.", bacteria: "Made of peptidoglycan, not cellulose." } },
  { id: "cytoplasm", name: "Cytoplasm", col: "#7dd3fc", in: { animal: true, plant: true, bacteria: true },
    fn: "The jelly-like fluid filling the cell. Many chemical reactions happen here, and the organelles sit in it." },
  { id: "nucleus", name: "Nucleus", col: "#8b5cf6", in: { animal: true, plant: true, bacteria: false },
    fn: "Holds the cell's DNA, packed into chromosomes, inside a double membrane. It controls which proteins the cell makes." },
  { id: "nucleoid", name: "Nucleoid", col: "#8b5cf6", in: { animal: false, plant: false, bacteria: true },
    fn: "The region where a bacterium's single, circular chromosome lies. There is no membrane around it." },
  { id: "ribosome", name: "Ribosomes", col: "#1e3a8a", in: { animal: true, plant: true, bacteria: true },
    fn: "Tiny machines that join amino acids into proteins, following instructions copied from DNA.",
    note: { bacteria: "Smaller than the ribosomes of plant and animal cells." } },
  { id: "mito", name: "Mitochondria", col: "#ef4444", in: { animal: true, plant: true, bacteria: false },
    fn: "Release energy from glucose using oxygen (aerobic respiration), storing it in ATP for the rest of the cell." },
  { id: "chloro", name: "Chloroplasts", col: "#16a34a", in: { animal: false, plant: true, bacteria: false },
    fn: "Capture light energy with green chlorophyll and use it to make glucose from carbon dioxide and water (photosynthesis)." },
  { id: "vacuole", name: "Vacuole", col: "#38bdf8", in: { animal: "some", plant: true, bacteria: false },
    fn: "A fluid-filled sac. In plants one large central vacuole stores water and sugars and pushes outward to keep the cell firm.",
    note: { animal: "Animal cells have only small, temporary vacuoles.", plant: "One large central vacuole." } },
  { id: "er", name: "Endoplasmic reticulum", col: "#ec4899", in: { animal: true, plant: true, bacteria: false },
    fn: "A folded network of membranes. Rough ER is dotted with ribosomes and makes proteins; smooth ER makes lipids." },
  { id: "golgi", name: "Golgi apparatus", col: "#f97316", in: { animal: true, plant: true, bacteria: false },
    fn: "A stack of flattened sacs that sorts, labels and packages proteins and lipids into vesicles to send where they are needed." },
  { id: "lysosome", name: "Lysosomes", col: "#a16207", in: { animal: true, plant: false, bacteria: false },
    fn: "Small sacs of digestive enzymes that break down worn-out parts, food particles and invading microbes.",
    note: { plant: "Plant cells use their vacuole for this job instead." } },
  { id: "centriole", name: "Centrioles", col: "#0d9488", in: { animal: true, plant: false, bacteria: false },
    fn: "A pair of short bundles of protein tubes that help organise the spindle fibres when the cell divides." },
  { id: "flagellum", name: "Flagellum", col: "#64748b", in: { animal: "some", plant: false, bacteria: "some" },
    fn: "A long whip-like tail that moves the cell through liquid.",
    note: { animal: "Only some cells, such as sperm; built differently from a bacterial flagellum.", bacteria: "Many bacteria; it spins like a propeller." } },
  { id: "plasmid", name: "Plasmids", col: "#db2777", in: { animal: false, plant: false, bacteria: "some" },
    fn: "Small extra rings of DNA. They often carry useful genes, such as resistance to an antibiotic, and can be passed between bacteria." },
  { id: "pili", name: "Pili", col: "#94a3b8", in: { animal: false, plant: false, bacteria: "some" },
    fn: "Short hair-like threads that help a bacterium stick to surfaces and, in some cases, pass DNA to another bacterium." },
  { id: "capsule", name: "Capsule", col: "#a3e635", in: { animal: false, plant: false, bacteria: "some" },
    fn: "A slimy outer coat that protects some bacteria from drying out and from the body's defences." },
];
const TYPES = [["animal", "Animal cell"], ["plant", "Plant cell"], ["bacteria", "Bacterium"]];
const byId = Object.fromEntries(ORGANELLES.map((o) => [o.id, o]));
const has = (type, id) => byId[id].in[type];
const inCell = (type) => ORGANELLES.filter((o) => o.in[type] === true || o.in[type] === "some");
const always = (type) => ORGANELLES.filter((o) => o.in[type] === true);
export const model = { ORGANELLES, TYPES, has, inCell, always, byId };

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
@media (min-width:760px){.${P}{grid-template-columns:minmax(0,1.4fr) minmax(260px,1fr)}}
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

/* ------------------------------------------------------------------- art */
const C = (id) => byId[id].col;
const g = (id, inner) => `<g data-o="${id}" tabindex="0" role="button" aria-label="${byId[id].name}">${inner}</g>`;
const ribos = (pts) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${C("ribosome")}"/>`).join("");
const mito = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="22" ry="11" fill="${C("mito")}" stroke="#7f1d1d" stroke-width="1.5"/><path d="M-16 0 q4 -8 8 0 t8 0 t8 0 t8 0" fill="none" stroke="#fecaca" stroke-width="2"/></g>`;
const chloro = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="22" ry="12" fill="${C("chloro")}" stroke="#14532d" stroke-width="1.5"/>${[-10, 0, 10].map((dx) => `<rect x="${dx - 3}" y="-7" width="6" height="14" rx="2" fill="#86efac"/>`).join("")}</g>`;
const golgi = (x, y) => `<g transform="translate(${x} ${y})">${[0, 7, 14, 21].map((d, i) => `<path d="M${-26 + i * 2} ${d} q${26 - i * 2} -12 ${52 - i * 4} 0" fill="none" stroke="${C("golgi")}" stroke-width="4.5" stroke-linecap="round"/>`).join("")}<circle cx="32" cy="16" r="4" fill="${C("golgi")}"/></g>`;
const er = (x, y) => `<path transform="translate(${x} ${y})" d="M0 0 q10 -14 20 0 t20 0 t20 0 M0 12 q10 -14 20 0 t20 0 t20 0 M0 24 q10 -14 20 0 t20 0 t20 0" fill="none" stroke="${C("er")}" stroke-width="4" stroke-linecap="round"/>` + ribos([[x + 5, y - 6], [x + 25, y - 6], [x + 45, y - 6], [x + 15, y + 8], [x + 35, y + 8]]);
const ART = {
  animal: () => {
    const blob = "M80 70 Q150 20 250 40 Q350 55 355 140 Q365 230 270 262 Q170 290 95 245 Q30 200 45 130 Q55 90 80 70 Z";
    return g("cytoplasm", `<path d="${blob}" fill="${C("cytoplasm")}" fill-opacity=".35"/>`) +
      g("membrane", `<path d="${blob}" fill="none" stroke="${C("membrane")}" stroke-width="7"/>`) +
      g("nucleus", `<circle cx="200" cy="150" r="46" fill="${C("nucleus")}" fill-opacity=".85" stroke="#4c1d95" stroke-width="3"/><circle cx="210" cy="142" r="14" fill="#4c1d95"/>`) +
      g("er", er(255, 120)) + g("golgi", golgi(130, 215)) +
      g("mito", mito(115, 110, 25) + mito(290, 215, -20) + mito(230, 235, 10)) +
      g("lysosome", [[175, 75], [300, 85], [90, 175]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${C("lysosome")}" stroke="#713f12" stroke-width="1.5"/>`).join("")) +
      g("centriole", `<g transform="translate(140 150)"><rect x="-14" y="-5" width="22" height="10" rx="3" fill="${C("centriole")}"/><rect x="2" y="-16" width="10" height="22" rx="3" fill="${C("centriole")}"/></g>`) +
      g("vacuole", `<circle cx="318" cy="160" r="13" fill="${C("vacuole")}" fill-opacity=".7" stroke="#0369a1"/>`) +
      g("ribosome", ribos([[160, 100], [250, 80], [110, 220], [190, 245], [320, 120], [70, 140], [270, 180], [240, 210], [150, 260]]));
  },
  plant: () =>
    g("wall", `<rect x="38" y="28" width="324" height="244" rx="18" fill="#bef264" fill-opacity=".35" stroke="${C("wall")}" stroke-width="10"/>`) +
    g("cytoplasm", `<rect x="52" y="42" width="296" height="216" rx="12" fill="${C("cytoplasm")}" fill-opacity=".3"/>`) +
    g("membrane", `<rect x="50" y="40" width="300" height="220" rx="12" fill="none" stroke="${C("membrane")}" stroke-width="4"/>`) +
    g("vacuole", `<path d="M150 70 Q240 55 300 90 Q330 150 300 210 Q230 240 160 220 Q120 150 150 70 Z" fill="${C("vacuole")}" fill-opacity=".55" stroke="#0369a1" stroke-width="2"/>`) +
    g("nucleus", `<circle cx="95" cy="90" r="30" fill="${C("nucleus")}" fill-opacity=".85" stroke="#4c1d95" stroke-width="3"/><circle cx="101" cy="85" r="9" fill="#4c1d95"/>`) +
    g("chloro", chloro(90, 160, 70) + chloro(200, 238, 0) + chloro(320, 70, 20) + chloro(330, 220, -40) + chloro(140, 240, 10)) +
    g("mito", mito(95, 222, -30) + mito(250, 52, 0)) +
    g("er", er(70, 128).replace(/stroke-width="4"/, 'stroke-width="3.5"')) +
    g("golgi", golgi(100, 46).replace('translate(100 46)', 'translate(110 46) scale(.7)')) +
    g("ribosome", ribos([[140, 120], [130, 200], [260, 245], [315, 140], [75, 195], [205, 60], [335, 180]])),
  bacteria: () =>
    g("flagellum", `<path d="M332 150 q18 -24 36 0 t36 0" fill="none" stroke="${C("flagellum")}" stroke-width="4" stroke-linecap="round" transform="translate(-24 0)"/>`) +
    g("pili", [[110, 82, -150], [150, 70, -110], [250, 70, -70], [290, 82, -30], [110, 218, 150], [200, 232, 90], [290, 218, 30]].map(([x, y, a]) => `<line x1="${x}" y1="${y}" x2="${x + 18 * Math.cos(a * Math.PI / 180)}" y2="${y + 18 * Math.sin(a * Math.PI / 180)}" stroke="${C("pili")}" stroke-width="3" stroke-linecap="round"/>`).join("")) +
    g("capsule", `<rect x="62" y="70" width="256" height="160" rx="80" fill="${C("capsule")}" fill-opacity=".3" stroke="${C("capsule")}" stroke-width="6" stroke-dasharray="2 6" stroke-linecap="round"/>`) +
    g("wall", `<rect x="74" y="82" width="232" height="136" rx="68" fill="none" stroke="${C("wall")}" stroke-width="8"/>`) +
    g("cytoplasm", `<rect x="84" y="92" width="212" height="116" rx="58" fill="${C("cytoplasm")}" fill-opacity=".35"/>`) +
    g("membrane", `<rect x="83" y="91" width="214" height="118" rx="59" fill="none" stroke="${C("membrane")}" stroke-width="4"/>`) +
    g("nucleoid", `<path d="M160 150 q10 -30 30 -10 t30 10 t-10 25 t-30 -5 t-20 -20 q15 -10 25 5 t20 -5" fill="none" stroke="${C("nucleoid")}" stroke-width="4" stroke-linecap="round"/>`) +
    g("plasmid", [[120, 130], [260, 175], [255, 120]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${C("plasmid")}" stroke-width="3.5"/>`).join("")) +
    g("ribosome", ribos([[115, 165], [140, 190], [235, 105], [280, 150], [215, 195], [145, 110], [190, 112], [240, 150]])),
};

/* ------------------------------------------------------------------- view */
const ID = "cell", P = "sim-cell";
const CSS = baseCSS(P) + `
.${P}-stage svg{max-height:58vh}
.${P}-stage [data-o]{cursor:pointer;outline:none}
.${P}-stage [data-o]:hover,.${P}-stage [data-o]:focus-visible{filter:drop-shadow(0 0 4px var(--accent)) drop-shadow(0 0 2px var(--accent))}
.${P}-stage [data-o].on{filter:drop-shadow(0 0 3px var(--text)) drop-shadow(0 0 6px var(--accent))}
.${P}-stage[data-dim="1"] [data-o]:not(.on){opacity:.35}
.${P}-list{display:flex;flex-wrap:wrap;gap:6px}
.${P}-list .${P}-btn{font-size:.9em;min-height:36px}
.${P}-sw{display:inline-block;width:.75em;height:.75em;border-radius:50%;margin-right:6px}
.${P}-table{width:100%;border-collapse:collapse;font-size:.9em}
.${P}-table th,.${P}-table td{border-bottom:1px solid var(--line);padding:5px 4px;text-align:center}
.${P}-table th:first-child,.${P}-table td:first-child{text-align:left}
.${P}-yes{color:#16a34a;font-weight:700}.${P}-no{color:var(--muted)}.${P}-some{color:#ca8a04;font-weight:600}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { type: "animal", sel: null, compare: false, viewed: { animal: new Set(), plant: new Set(), bacteria: new Set() } };
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 400 300"); svg.setAttribute("aria-label", "Cell diagram; tap a part to learn about it");
  const stage = h(`div.${P}-stage`, {}, svg);
  const typeBtns = TYPES.map(([k, lab]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.type = k; S.sel = null; draw(); changed(); } }, lab));
  const cmpBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.compare = !S.compare; draw(); changed(); } }, "Compare cells");
  const info = h(`div.${P}-card`, { "aria-live": "polite" });
  const list = h(`div.${P}-list`);
  const cmp = h(`div.${P}-card`, { style: "overflow-x:auto" });
  const wrap = h(`div.${P}`, {},
    stage,
    h(`div.${P}-panel`, {}, h(`div.${P}-row`, {}, ...typeBtns, cmpBtn), info, h(`div.${P}-label`, {}, "Parts of this cell (or tap the picture):"), list, cmp));
  root.append(wrap);
  svg.addEventListener("click", (e) => { const t = e.target.closest("[data-o]"); if (t) pick(t.dataset.o); });
  svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { const t = e.target.closest("[data-o]"); if (t) { e.preventDefault(); pick(t.dataset.o); } } });
  function pick(id) { S.sel = id; S.viewed[S.type].add(id); draw(); changed(); }
  function draw() {
    typeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(TYPES[i][0] === S.type)));
    cmpBtn.setAttribute("aria-pressed", String(S.compare));
    svg.innerHTML = ART[S.type]();
    svg.querySelectorAll("[data-o]").forEach((n) => n.classList.toggle("on", n.dataset.o === S.sel));
    stage.dataset.dim = S.sel ? "1" : "0";
    const parts = inCell(S.type);
    list.innerHTML = "";
    for (const o of parts) list.append(h(`button.${P}-btn`, { type: "button", "aria-pressed": String(o.id === S.sel), onclick: () => pick(o.id) }, h(`span.${P}-sw`, { style: `background:${o.col}` }), o.name));
    if (S.sel) {
      const o = byId[S.sel], st = o.in[S.type];
      info.innerHTML = "";
      info.append(...[h(`div.${P}-big`, {}, o.name), h("p", { style: "margin:.4em 0" }, o.fn),
        (o.note && o.note[S.type]) || st === "some" ? h(`div.${P}-label`, {}, (o.note && o.note[S.type]) || "Only in some cells of this kind.") : null,
        h(`div.${P}-label`, {}, "Found in: " + TYPES.filter(([k]) => o.in[k]).map(([k, lab]) => lab.toLowerCase() + (o.in[k] === "some" ? " (some)" : "")).join(", "))].filter(Boolean));
    } else {
      info.innerHTML = "";
      info.append(h(`div.${P}-big`, {}, TYPES.find(([k]) => k === S.type)[1]),
        h("p", { style: "margin:.4em 0" }, { animal: "A eukaryotic cell: its DNA is inside a nucleus and it has membrane-bound organelles, but no cell wall or chloroplasts.",
          plant: "A eukaryotic cell with a cellulose cell wall, chloroplasts for photosynthesis and a large central vacuole.",
          bacteria: "A prokaryotic cell: much smaller, with no nucleus and no membrane-bound organelles. Its DNA floats in the cytoplasm." }[S.type]),
        h(`div.${P}-label`, {}, `Explored ${S.viewed[S.type].size} of ${parts.length} parts.`));
    }
    cmp.style.display = S.compare ? "" : "none";
    if (S.compare) {
      const mark = (v) => (v === true ? `<span class="${P}-yes" aria-label="yes">✓</span>` : v === "some" ? `<span class="${P}-some">some</span>` : `<span class="${P}-no" aria-label="no">✗</span>`);
      cmp.innerHTML = `<table class="${P}-table"><thead><tr><th>Structure</th>${TYPES.map(([, l]) => `<th>${l.replace(" cell", "")}</th>`).join("")}</tr></thead><tbody>${ORGANELLES.map((o) => `<tr><td>${o.name}</td>${TYPES.map(([k]) => `<td>${mark(o.in[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    }
  }
  draw();
  return {
    destroy() { wrap.remove(); },
    state() { return { type: S.type, selected: S.sel, compare: S.compare, viewed: { animal: S.viewed.animal.size, plant: S.viewed.plant.size, bacteria: S.viewed.bacteria.size } }; },
  };
}

/* ------------------------------------------------------------------- quiz */
const typeName = { animal: "an animal cell", plant: "a plant cell", bacteria: "a bacterium" };
function quiz(r) {
  const makers = [
    () => {
      const o = r.pick(ORGANELLES.filter((x) => !["cytoplasm", "capsule"].includes(x.id)));
      return mc(r, { q: `Which cell part does this job? *${o.fn}*`, correct: o.name, wrongs: ORGANELLES.filter((x) => x !== o && !(o.id === "nucleus" && x.id === "nucleoid") && !(o.id === "nucleoid" && x.id === "nucleus")).map((x) => x.name),
        hints: ["Think about which part has the right equipment for the job.", `It is found in ${TYPES.filter(([k]) => o.in[k]).map(([k]) => ({ animal: "animal cells", plant: "plant cells", bacteria: "bacteria" })[k]).join(" and ")}.`],
        steps: [`That is the job of the ${o.name.toLowerCase()}.`], data: { id: o.id } });
    },
    () => {
      const correct = r.pick(["Chloroplasts", "Cell wall"]);
      return mc(r, { q: "Which structure is found in plant cells but **not** in animal cells?", correct, wrongs: ["Mitochondria", "Nucleus", "Ribosomes", "Cell membrane", "Golgi apparatus"],
        hints: ["Animal and plant cells share most organelles.", "Think about what a plant needs that an animal does not: making its own food, standing up without a skeleton."],
        steps: [`${correct}: present in plant cells, absent in animal cells.`], data: { correct } });
    },
    () => {
      const correct = r.pick(["Nucleus", "Mitochondria", "Endoplasmic reticulum", "Golgi apparatus"]);
      return mc(r, { q: "Which structure does a **bacterium** lack?", correct, wrongs: ["Ribosomes", "Cell membrane", "Cytoplasm", "Cell wall", "DNA"],
        hints: ["Bacteria are prokaryotes: no membrane-bound organelles.", "All cells need a membrane, cytoplasm, ribosomes and DNA."],
        steps: [`Bacteria have no ${correct.toLowerCase()}; it is a membrane-bound organelle.`], data: { correct } });
    },
    () => {
      const correct = r.pick(["Ribosomes", "Cell membrane", "Cytoplasm"]);
      return mc(r, { q: "Which structure is found in animal cells, plant cells **and** bacteria?", correct, wrongs: ["Nucleus", "Mitochondria", "Chloroplasts", "Cell wall", "Lysosomes", "Large central vacuole"],
        hints: ["Every living cell must make proteins and keep its contents together.", "Bacteria have no nucleus or mitochondria."],
        steps: [`${correct} occur in all three.`], data: { correct } });
    },
    () => {
      const type = r.pick(["animal", "plant", "bacteria"]);
      const yes = r.sample(always(type).filter((o) => o.id !== "nucleoid"), 3);
      const no = r.sample(ORGANELLES.filter((o) => o.in[type] === false && o.id !== "nucleoid"), 3);
      const opts = r.shuffle([...yes, ...no]);
      return { q: `Select **all** the structures that are found in ${typeName[type]}.`, choices: opts.map((o) => o.name), a: { kind: "multi", indices: opts.map((o, i) => (yes.includes(o) ? i : -1)).filter((i) => i >= 0) },
        hints: [type === "bacteria" ? "Bacteria have no membrane-bound organelles." : type === "plant" ? "Plants have chloroplasts and a cell wall but no centrioles or lysosomes." : "Animal cells have no cell wall or chloroplasts."],
        steps: [`Found: ${yes.map((o) => o.name).join(", ")}.`, `Not found: ${no.map((o) => o.name).join(", ")}.`], data: { type, yes: yes.map((o) => o.id) } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Cell explorer", area: "science", category: "life",
  grades: ["4", "5", "6", "7", "8", "9", "10"], icon: "🦠",
  desc: "Tap the parts of animal, plant and bacterial cells to learn what each one does, then compare them.",
  lesson: `All living things are made of **cells**. Every cell has a **membrane** around it, watery **cytoplasm** inside, **ribosomes** to build proteins and **DNA** carrying its instructions.

Animal and plant cells are **eukaryotic**: their DNA sits inside a **nucleus**, and they contain membrane-bound organelles such as **mitochondria**, which release energy from food. Plant cells add a stiff **cell wall**, green **chloroplasts** for photosynthesis and a big **central vacuole**.

Bacteria are **prokaryotic**: much smaller and simpler, with no nucleus and no membrane-bound organelles. Their DNA lies in a region called the nucleoid, often with small extra rings called plasmids. (The drawings are not to scale: a typical bacterium is about ten times smaller than an animal cell.)`,
  mount,
  challenges: [
    { text: "Find the organelle that releases energy from glucose to make **ATP**.", check: (s) => s.selected === "mito", hint: "Look for the bean-shaped red parts with folded insides." },
    { text: "In a **plant cell**, find where photosynthesis happens.", check: (s) => s.type === "plant" && s.selected === "chloro", hint: "Switch to the plant cell and look for the green ovals." },
    { text: "Find where a **bacterium** keeps its main DNA.", check: (s) => s.type === "bacteria" && s.selected === "nucleoid", hint: "Bacteria have no nucleus; look for the tangled loop in the middle." },
    { text: "Open the **compare** table.", check: (s) => s.compare, hint: "Use the Compare cells button." },
    { text: "Explore **every part** of the plant cell.", check: (s) => s.viewed.plant >= inCell("plant").length, hint: "Use the list of parts under the buttons to make sure you open each one." },
  ],
  quiz,
};
