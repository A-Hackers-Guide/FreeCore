// FreeArithmetic sim: Human body systems. Pure model exported for tests; DOM only inside mount().
// The body outline and organ shapes are simple original drawings, not to scale.

/* ------------------------------------------------------------------ model */
const SYSTEMS = [
  { id: "skeletal", name: "Skeletal", col: "#d6d3d1" },
  { id: "muscular", name: "Muscular", col: "#f87171" },
  { id: "circulatory", name: "Circulatory", col: "#dc2626" },
  { id: "respiratory", name: "Respiratory", col: "#60a5fa" },
  { id: "digestive", name: "Digestive", col: "#f97316" },
  { id: "urinary", name: "Urinary", col: "#eab308" },
  { id: "nervous", name: "Nervous", col: "#a855f7" },
];
const ORGANS = [
  { id: "skull", sys: "skeletal", name: "Skull", fn: "Bony case that protects the brain and shapes the face." },
  { id: "ribs", sys: "skeletal", name: "Ribcage", fn: "Curved bones that shield the heart and lungs and lift during breathing." },
  { id: "spine", sys: "skeletal", name: "Spine (backbone)", fn: "A column of vertebrae that holds the body upright and protects the spinal cord." },
  { id: "pelvis", sys: "skeletal", name: "Pelvis", fn: "Hip bones that carry the weight of the upper body to the legs and support the organs above." },
  { id: "humerus", sys: "skeletal", name: "Humerus", fn: "The bone of the upper arm." },
  { id: "femur", sys: "skeletal", name: "Femur", fn: "The thigh bone, the longest and strongest bone in the body." },
  { id: "biceps", sys: "muscular", name: "Biceps", fn: "Upper-arm muscle that bends the elbow by pulling on the forearm bones. Muscles can only pull, so the triceps behind it straightens the arm." },
  { id: "abs", sys: "muscular", name: "Abdominal muscles", fn: "Sheets of muscle that hold the belly organs in place and bend and twist the trunk." },
  { id: "quads", sys: "muscular", name: "Quadriceps", fn: "Big thigh muscles that straighten the knee for walking, running and jumping." },
  { id: "heart", sys: "circulatory", name: "Heart", fn: "A muscular pump with four chambers. The right side pumps blood to the lungs; the left side pumps it around the whole body." },
  { id: "vessels", sys: "circulatory", name: "Arteries and veins", fn: "Arteries carry blood away from the heart; veins bring it back. Tiny capillaries between them let oxygen and food pass into the cells." },
  { id: "ra", sys: "circulatory", name: "Right atrium", fn: "Upper right chamber of the heart. It receives oxygen-poor blood returning from the body.", inset: true },
  { id: "rv", sys: "circulatory", name: "Right ventricle", fn: "Lower right chamber. It pumps oxygen-poor blood to the lungs.", inset: true },
  { id: "la", sys: "circulatory", name: "Left atrium", fn: "Upper left chamber. It receives oxygen-rich blood from the lungs.", inset: true },
  { id: "lv", sys: "circulatory", name: "Left ventricle", fn: "Lower left chamber with the thickest wall. It pumps oxygen-rich blood out to the whole body.", inset: true },
  { id: "venacava", sys: "circulatory", name: "Vena cava", fn: "The largest veins, returning oxygen-poor blood from the body to the right atrium.", inset: true },
  { id: "pulmart", sys: "circulatory", name: "Pulmonary artery", fn: "Carries oxygen-poor blood from the right ventricle to the lungs.", inset: true },
  { id: "pulmvein", sys: "circulatory", name: "Pulmonary veins", fn: "Carry oxygen-rich blood from the lungs back to the left atrium.", inset: true },
  { id: "aorta", sys: "circulatory", name: "Aorta", fn: "The largest artery, carrying oxygen-rich blood from the left ventricle towards every part of the body.", inset: true },
  { id: "nose", sys: "respiratory", name: "Nose and mouth", fn: "Where air enters. Hairs and sticky mucus in the nose trap dust, and the air is warmed and moistened." },
  { id: "trachea", sys: "respiratory", name: "Trachea (windpipe)", fn: "A tube held open by rings of cartilage that carries air down to the chest." },
  { id: "bronchi", sys: "respiratory", name: "Bronchi", fn: "The two branches of the trachea, one into each lung, which divide into smaller and smaller bronchioles." },
  { id: "lungs", sys: "respiratory", name: "Lungs", fn: "Spongy organs packed with millions of tiny air sacs (alveoli), where oxygen passes into the blood and carbon dioxide passes out." },
  { id: "diaphragm", sys: "respiratory", name: "Diaphragm", fn: "A dome of muscle under the lungs. When it contracts and flattens, air is drawn in; when it relaxes, air is pushed out." },
  { id: "mouth", sys: "digestive", name: "Mouth", fn: "Teeth cut and grind food; saliva moistens it and starts breaking down starch." },
  { id: "esophagus", sys: "digestive", name: "Oesophagus (food pipe)", fn: "A muscular tube that squeezes food down to the stomach in waves (peristalsis)." },
  { id: "stomach", sys: "digestive", name: "Stomach", fn: "A stretchy muscular bag that churns food with acid and enzymes, starting the digestion of proteins and killing many germs." },
  { id: "liver", sys: "digestive", name: "Liver", fn: "The largest internal organ. It makes bile to help digest fats, stores sugar and processes nutrients and toxins in the blood." },
  { id: "pancreas", sys: "digestive", name: "Pancreas", fn: "Sends digestive enzymes into the small intestine and makes hormones such as insulin that control blood sugar." },
  { id: "smallint", sys: "digestive", name: "Small intestine", fn: "A long coiled tube where most digestion finishes and nutrients are absorbed into the blood through finger-like villi." },
  { id: "largeint", sys: "digestive", name: "Large intestine", fn: "Absorbs water from the leftover material and is home to helpful gut bacteria." },
  { id: "rectum", sys: "digestive", name: "Rectum and anus", fn: "The rectum stores solid waste (faeces) until it leaves the body through the anus." },
  { id: "kidneys", sys: "urinary", name: "Kidneys", fn: "Two bean-shaped organs that filter waste and extra water out of the blood, making urine." },
  { id: "ureters", sys: "urinary", name: "Ureters", fn: "Thin tubes that carry urine from the kidneys down to the bladder." },
  { id: "bladder", sys: "urinary", name: "Bladder", fn: "A stretchy muscular bag that stores urine until it is released." },
  { id: "brain", sys: "nervous", name: "Brain", fn: "The control centre: it receives signals from the senses, makes decisions, stores memories and sends commands to muscles." },
  { id: "spinalcord", sys: "nervous", name: "Spinal cord", fn: "A thick bundle of nerves inside the spine that carries messages between the brain and body, and handles fast reflexes." },
  { id: "nerves", sys: "nervous", name: "Nerves", fn: "Cable-like bundles of neurons that carry electrical signals to and from every part of the body." },
];
const PATHS = {
  air: { name: "Breath of air", steps: [
    { organs: ["nose"], text: "Air enters through the nose or mouth, where it is filtered, warmed and moistened." },
    { organs: ["trachea"], text: "It flows down the trachea (windpipe), held open by rings of cartilage." },
    { organs: ["bronchi"], text: "The trachea splits into two bronchi, one leading into each lung." },
    { organs: ["lungs"], text: "The bronchi branch into tiny bronchioles that end in millions of air sacs called alveoli." },
    { organs: ["lungs", "vessels"], text: "Oxygen diffuses through the thin alveolus walls into the blood; carbon dioxide moves from the blood into the air sacs." },
    { organs: ["diaphragm"], text: "The diaphragm relaxes, the chest gets smaller and the used air, now richer in carbon dioxide, is breathed out." },
  ] },
  food: { name: "Bite of food", steps: [
    { organs: ["mouth"], text: "Teeth chew the food into a soft ball, and saliva starts digesting starch." },
    { organs: ["esophagus"], text: "Swallowing pushes it into the oesophagus; muscle waves squeeze it down to the stomach." },
    { organs: ["stomach"], text: "The stomach churns the food with acid and enzymes for a few hours, starting protein digestion." },
    { organs: ["smallint", "liver", "pancreas"], text: "In the small intestine, bile from the liver and enzymes from the pancreas finish breaking the food into small molecules." },
    { organs: ["smallint", "vessels"], text: "Nutrients pass through the villi of the small intestine into the blood, which carries them to every cell." },
    { organs: ["largeint"], text: "The large intestine absorbs most of the remaining water." },
    { organs: ["rectum"], text: "What cannot be digested is stored in the rectum and leaves the body through the anus." },
  ] },
  blood: { name: "Drop of blood", steps: [
    { organs: ["vessels"], text: "Blood that has delivered oxygen to the body's cells flows back through veins." },
    { organs: ["venacava"], text: "The vena cava returns this oxygen-poor blood to the heart." },
    { organs: ["ra"], text: "It enters the right atrium…" },
    { organs: ["rv"], text: "…passes through a valve into the right ventricle, which pumps it out…" },
    { organs: ["pulmart"], text: "…along the pulmonary artery towards the lungs." },
    { organs: ["lungs"], text: "In the lungs the blood drops off carbon dioxide and picks up oxygen." },
    { organs: ["pulmvein"], text: "Oxygen-rich blood returns to the heart in the pulmonary veins…" },
    { organs: ["la"], text: "…into the left atrium…" },
    { organs: ["lv"], text: "…and down into the left ventricle, the strongest chamber." },
    { organs: ["aorta"], text: "The left ventricle pumps it into the aorta…" },
    { organs: ["vessels"], text: "…and through arteries to capillaries all over the body, ready to go round again. The blood passes through the heart twice on each full trip." },
  ] },
};
const byId = Object.fromEntries(ORGANS.map((o) => [o.id, o]));
const organsOf = (sys) => ORGANS.filter((o) => o.sys === sys);
export const model = { SYSTEMS, ORGANS, PATHS, byId, organsOf };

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
@media (min-width:760px){.${P}{grid-template-columns:minmax(0,1fr) minmax(280px,1.1fr)}}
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
// Viewer faces the person: the person's left side is on the viewer's right.
const o = (id, inner) => `<g data-o="${id}" tabindex="0" role="button" aria-label="${byId[id].name}">${inner}</g>`;
const limb = (d, w) => `<path d="${d}" fill="none" stroke="var(--muted)" stroke-width="${w + 3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="var(--panel)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const OUTLINE = limb("M70 102 Q54 150 50 200 Q47 235 44 262", 17) + limb("M170 102 Q186 150 190 200 Q193 235 196 262", 17) +
  limb("M102 248 L98 330 L96 404", 26) + limb("M138 248 L142 330 L144 404", 26) +
  `<path d="M84 86 Q120 80 156 86 L172 102 Q178 160 160 252 L80 252 Q62 160 68 102 Z" fill="var(--panel)" stroke="var(--muted)" stroke-width="1.5"/>` +
  `<rect x="110" y="66" width="20" height="22" fill="var(--panel)" stroke="var(--muted)" stroke-width="1.5"/><ellipse cx="120" cy="44" rx="24" ry="28" fill="var(--panel)" stroke="var(--muted)" stroke-width="1.5"/>`;
const BONE = "#e7e5e4", BONE_S = "#78716c";
const ART = {
  skeletal: () =>
    o("spine", Array.from({ length: 17 }, (_, i) => `<rect x="116" y="${70 + i * 10.4}" width="8" height="8" rx="2" fill="${BONE}" stroke="${BONE_S}" stroke-width=".8"/>`).join("")) +
    o("skull", `<path d="M96 46 Q96 14 120 14 Q144 14 144 46 Q144 62 134 66 L106 66 Q96 62 96 46 Z" fill="none" stroke="${BONE_S}" stroke-width="3"/>`) +
    o("ribs", [0, 1, 2, 3, 4, 5].map((i) => `<path d="M120 ${98 + i * 10} Q${86 - i} ${96 + i * 10} ${84 + i * 1.5} ${110 + i * 11} M120 ${98 + i * 10} Q${154 + i} ${96 + i * 10} ${156 - i * 1.5} ${110 + i * 11}" fill="none" stroke="${BONE_S}" stroke-width="2.6" stroke-linecap="round"/>`).join("")) +
    o("pelvis", `<path d="M92 236 Q120 228 148 236 L150 252 Q136 262 120 256 Q104 262 90 252 Z" fill="${BONE}" stroke="${BONE_S}" stroke-width="1.5"/>`) +
    o("humerus", `<path d="M72 104 L58 168 M168 104 L182 168" stroke="${BONE}" stroke-width="7" stroke-linecap="round"/><path d="M72 104 L58 168 M168 104 L182 168" stroke="${BONE_S}" stroke-width="1" fill="none"/>`) +
    o("femur", `<path d="M104 258 L99 328 M136 258 L141 328" stroke="${BONE}" stroke-width="9" stroke-linecap="round"/><path d="M104 258 L99 328 M136 258 L141 328" stroke="${BONE_S}" stroke-width="1"/>`),
  muscular: () =>
    o("biceps", `<ellipse cx="62" cy="140" rx="7" ry="20" transform="rotate(14 62 140)" fill="#f87171" stroke="#991b1b"/><ellipse cx="178" cy="140" rx="7" ry="20" transform="rotate(-14 178 140)" fill="#f87171" stroke="#991b1b"/>`) +
    o("abs", [0, 1, 2].map((r) => [0, 1].map((c) => `<rect x="${108 + c * 13}" y="${190 + r * 15}" width="11" height="13" rx="3" fill="#fca5a5" stroke="#991b1b" stroke-width=".8"/>`).join("")).join("")) +
    o("quads", `<ellipse cx="101" cy="292" rx="11" ry="30" fill="#f87171" stroke="#991b1b"/><ellipse cx="139" cy="292" rx="11" ry="30" fill="#f87171" stroke="#991b1b"/>`),
  circulatory: () =>
    o("vessels", `<path d="M126 120 L126 246 L142 330 L144 398 M126 246 L104 330 L98 398 M126 104 L176 120 L190 200 L194 258 M120 104 L66 120 L50 200 L46 258 M124 104 L124 66" stroke="#dc2626" stroke-width="2.2" fill="none" stroke-linejoin="round"/>` +
      `<path d="M114 120 L114 246 L100 330 L94 398 M114 246 L138 330 L146 398 M114 104 L172 126 L186 200 L190 258 M116 104 L68 126 L54 200 L50 258 M116 104 L116 66" stroke="#2563eb" stroke-width="2.2" fill="none" stroke-linejoin="round" opacity=".9"/>`) +
    o("heart", `<path d="M128 120 C122 112 110 116 112 126 C114 134 124 140 128 146 C132 140 142 134 144 126 C146 116 134 112 128 120 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/>`),
  respiratory: () =>
    o("lungs", `<path d="M112 108 Q90 102 84 128 Q80 150 86 158 Q100 160 112 152 Z" fill="#fda4af" stroke="#be123c" stroke-width="1.2"/><path d="M128 108 Q150 102 156 128 Q160 150 154 158 Q140 160 128 152 Z" fill="#fda4af" stroke="#be123c" stroke-width="1.2"/>`) +
    o("bronchi", `<path d="M120 106 L108 118 L100 130 M108 118 L104 140 M120 106 L132 118 L140 130 M132 118 L136 140" stroke="#60a5fa" stroke-width="2.5" fill="none" stroke-linecap="round"/>`) +
    o("trachea", `<rect x="116" y="70" width="8" height="38" rx="3" fill="#93c5fd" stroke="#1d4ed8" stroke-width="1"/>${[76, 84, 92, 100].map((y) => `<line x1="116" y1="${y}" x2="124" y2="${y}" stroke="#1d4ed8" stroke-width=".8"/>`).join("")}`) +
    o("diaphragm", `<path d="M78 166 Q120 146 162 166" stroke="#3b82f6" stroke-width="3.5" fill="none" stroke-linecap="round"/>`) +
    o("nose", `<path d="M120 38 L114 52 L126 52 Z" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1"/>`),
  digestive: () =>
    o("esophagus", `<path d="M120 62 L120 110 Q122 140 132 162" stroke="#fb923c" stroke-width="4" fill="none" stroke-linecap="round"/>`) +
    o("liver", `<path d="M80 168 Q86 156 116 158 Q128 160 124 170 Q110 182 86 182 Q78 178 80 168 Z" fill="#92400e" stroke="#451a03" stroke-width="1"/>`) +
    o("stomach", `<path d="M130 160 Q152 156 154 176 Q154 194 134 194 Q124 192 128 184 Q140 182 138 172 Q134 166 130 160 Z" fill="#f97316" stroke="#9a3412" stroke-width="1"/>`) +
    o("pancreas", `<ellipse cx="124" cy="198" rx="17" ry="3.6" fill="#fde047" stroke="#a16207" stroke-width="1"/>`) +
    o("largeint", `<path d="M98 238 L96 204 Q96 196 104 196 L140 196 Q148 196 148 204 L148 236 Q146 242 132 242" stroke="#a16207" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`) +
    o("smallint", `<path d="M108 208 q6 -4 12 0 t12 0 t0 8 t-12 0 t-12 0 t0 8 t12 0 t12 0 t0 8 t-12 0 t-12 0" stroke="#fdba74" stroke-width="4" fill="none" stroke-linecap="round"/>`) +
    o("rectum", `<path d="M132 242 Q122 244 120 252 L120 258" stroke="#78350f" stroke-width="5" fill="none" stroke-linecap="round"/>`) +
    o("mouth", `<ellipse cx="120" cy="60" rx="7" ry="3" fill="#f43f5e" stroke="#881337" stroke-width="1"/>`),
  urinary: () =>
    o("kidneys", `<path d="M90 186 q-8 10 0 22 q6 4 8 -2 q-4 -9 0 -18 q-2 -6 -8 -2 Z" fill="#b91c1c" stroke="#7f1d1d"/><path d="M150 186 q8 10 0 22 q-6 4 -8 -2 q4 -9 0 -18 q2 -6 8 -2 Z" fill="#b91c1c" stroke="#7f1d1d"/>`) +
    o("ureters", `<path d="M96 200 Q104 226 114 244 M144 200 Q136 226 126 244" stroke="#eab308" stroke-width="2" fill="none"/>`) +
    o("bladder", `<ellipse cx="120" cy="246" rx="9" ry="7" fill="#fde68a" stroke="#a16207" stroke-width="1.2"/>`),
  nervous: () =>
    o("nerves", `<path d="M120 100 L66 126 L52 200 L46 256 M120 100 L174 126 L188 200 L194 256 M120 240 L100 330 L96 398 M120 240 L140 330 L144 398 M120 150 L90 170 M120 150 L150 170" stroke="#c084fc" stroke-width="1.4" fill="none"/>`) +
    o("spinalcord", `<path d="M120 58 L120 242" stroke="#a855f7" stroke-width="3.5" stroke-linecap="round"/>`) +
    o("brain", `<path d="M100 38 Q100 20 120 20 Q140 20 140 38 Q140 50 128 50 L112 50 Q100 50 100 38 Z" fill="#f9a8d4" stroke="#9d174d" stroke-width="1.2"/><path d="M106 32 q6 -6 12 0 t12 0 M110 42 q6 -5 10 0 t10 0" stroke="#9d174d" stroke-width="1" fill="none"/>`),
};
// Inset: heart chambers, top-left corner. Person's right side drawn on the viewer's left.
const INSET = () =>
  `<g transform="translate(6 6)"><rect x="0" y="0" width="64" height="80" rx="8" fill="var(--panel)" stroke="var(--line)"/><text x="32" y="10" text-anchor="middle" font-size="7" fill="var(--muted)">heart (front view)</text>` +
  o("venacava", `<path d="M4 22 L16 22" stroke="#2563eb" stroke-width="4"/>`) +
  o("pulmart", `<path d="M24 44 L24 14" stroke="#2563eb" stroke-width="4"/>`) +
  o("pulmvein", `<path d="M60 22 L48 22" stroke="#dc2626" stroke-width="4"/>`) +
  o("aorta", `<path d="M42 44 Q42 12 50 12" stroke="#dc2626" stroke-width="4" fill="none"/>`) +
  o("ra", `<rect x="14" y="18" width="16" height="14" rx="3" fill="#93c5fd" stroke="#1e3a8a"/><text x="22" y="28" text-anchor="middle" font-size="6" fill="#111">RA</text>`) +
  o("la", `<rect x="34" y="18" width="16" height="14" rx="3" fill="#fca5a5" stroke="#7f1d1d"/><text x="42" y="28" text-anchor="middle" font-size="6" fill="#111">LA</text>`) +
  o("rv", `<rect x="14" y="36" width="16" height="22" rx="4" fill="#60a5fa" stroke="#1e3a8a"/><text x="22" y="50" text-anchor="middle" font-size="6" fill="#111">RV</text>`) +
  o("lv", `<rect x="34" y="36" width="16" height="22" rx="4" fill="#f87171" stroke="#7f1d1d"/><text x="42" y="50" text-anchor="middle" font-size="6" fill="#111">LV</text>`) +
  `<text x="32" y="70" text-anchor="middle" font-size="5.5" fill="var(--muted)">blue: low O₂ · red: rich</text></g>`;

/* ------------------------------------------------------------------- view */
const ID = "body", P = "sim-body";
const CSS = baseCSS(P) + `
.${P}-stage svg{max-height:74vh;margin:0 auto}
.${P}-stage [data-o]{cursor:pointer;outline:none}
.${P}-stage [data-o]:hover,.${P}-stage [data-o]:focus-visible{filter:drop-shadow(0 0 3px var(--accent)) drop-shadow(0 0 2px var(--accent))}
.${P}-stage [data-o].on{filter:drop-shadow(0 0 2px var(--text)) drop-shadow(0 0 5px var(--accent))}
@keyframes ${P}-pulse{50%{opacity:.55}}
.${P}-stage [data-o].on{animation:${P}-pulse 1.2s ease-in-out infinite}
.${P}[data-still="1"] .${P}-stage [data-o].on{animation:none}
.${P}-sys .${P}-btn{min-height:36px;font-size:.92em}
.${P}-sw{display:inline-block;width:.7em;height:.7em;border-radius:50%;margin-right:6px}
.${P}-stepn{font-size:.8em;color:var(--muted)}
.${P}-list{display:flex;flex-wrap:wrap;gap:4px}.${P}-list .${P}-btn{min-height:34px;font-size:.85em;padding:4px 10px}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { on: new Set(["digestive"]), sel: null, path: null, step: 0, done: new Set() };
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 240 412"); svg.setAttribute("aria-label", "Human body outline; tap an organ");
  const sysBtns = SYSTEMS.map((s) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.on.has(s.id) ? S.on.delete(s.id) : S.on.add(s.id); draw(); changed(); } }, h(`span.${P}-sw`, { style: `background:${s.col}` }), s.name));
  const pathBtns = Object.entries(PATHS).map(([k, p]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => startPath(k) }, `Follow a ${p.name.toLowerCase()}`));
  const stepCard = h(`div.${P}-card`, { "aria-live": "polite" });
  const info = h(`div.${P}-card`, { "aria-live": "polite" });
  const list = h(`div.${P}-list`);
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    h(`div.${P}-stage`, {}, svg),
    h(`div.${P}-panel`, {},
      h(`div.${P}-label`, {}, "Body systems (turn on as many as you like):"), h(`div.${P}-row.${P}-sys`, {}, ...sysBtns),
      info, list,
      h(`div.${P}-label`, {}, "Follow a journey through the body:"), h(`div.${P}-row`, {}, ...pathBtns), stepCard));
  root.append(wrap);
  svg.addEventListener("click", (e) => { const t = e.target.closest("[data-o]"); if (t) pick(t.dataset.o); });
  svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { const t = e.target.closest("[data-o]"); if (t) { e.preventDefault(); pick(t.dataset.o); } } });
  function pick(id) { S.sel = id; draw(); changed(); }
  function startPath(k) {
    S.path = k; S.step = 0;
    const need = { air: ["respiratory"], food: ["digestive"], blood: ["circulatory", "respiratory"] }[k];
    need.forEach((s) => S.on.add(s));
    draw(); changed();
  }
  function go(d) {
    const p = PATHS[S.path];
    S.step = Math.max(0, Math.min(p.steps.length - 1, S.step + d));
    if (S.step === p.steps.length - 1) S.done.add(S.path);
    draw(); changed();
  }
  function draw() {
    sysBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(S.on.has(SYSTEMS[i].id))));
    pathBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(PATHS)[i] === S.path)));
    let s = OUTLINE;
    for (const sys of ["skeletal", "muscular", "nervous", "circulatory", "urinary", "digestive", "respiratory"]) if (S.on.has(sys)) s += ART[sys]();
    if (S.on.has("circulatory")) s += INSET();
    svg.innerHTML = s;
    const lit = new Set(S.path ? PATHS[S.path].steps[S.step].organs : []);
    if (S.sel) lit.add(S.sel);
    svg.querySelectorAll("[data-o]").forEach((n) => n.classList.toggle("on", lit.has(n.dataset.o)));
    // organ card
    info.innerHTML = "";
    if (S.sel && byId[S.sel]) {
      const og = byId[S.sel], sy = SYSTEMS.find((x) => x.id === og.sys);
      info.append(h(`div.${P}-big`, {}, og.name), h(`div.${P}-label`, {}, `${sy.name} system`), h("p", { style: "margin:.4em 0 0" }, og.fn));
    } else info.append(h(`div.${P}-big`, {}, "Tap an organ"), h(`div.${P}-label`, {}, "Or use the buttons below the card. The drawing is simplified and not to scale."));
    list.innerHTML = "";
    for (const sys of SYSTEMS) if (S.on.has(sys.id)) for (const og of organsOf(sys.id)) list.append(h(`button.${P}-btn`, { type: "button", "aria-pressed": String(S.sel === og.id), onclick: () => pick(og.id) }, og.name));
    // step card
    stepCard.innerHTML = "";
    if (S.path) {
      const p = PATHS[S.path], st = p.steps[S.step];
      stepCard.append(h(`div.${P}-stepn`, {}, `${p.name}: step ${S.step + 1} of ${p.steps.length}`),
        h("div", { style: "font-weight:700;margin:.2em 0" }, st.organs.map((x) => byId[x].name).join(" + ")),
        h("p", { style: "margin:.2em 0 .5em" }, st.text),
        h(`div.${P}-row`, {},
          h(`button.${P}-btn`, { type: "button", disabled: S.step === 0, onclick: () => go(-1) }, "◀ Back"),
          h(`button.${P}-btn`, { type: "button", disabled: S.step === p.steps.length - 1, onclick: () => go(1) }, "Next ▶"),
          S.done.has(S.path) ? h("span", { style: "color:#16a34a;font-weight:700" }, "Journey complete!") : null));
    } else stepCard.append(h(`div.${P}-label`, {}, "Pick a journey to trace it step by step."));
  }
  draw();
  return {
    destroy() { wrap.remove(); },
    state() { return { systems: [...S.on], selected: S.sel, path: S.path, step: S.step, completed: [...S.done] }; },
  };
}

/* ------------------------------------------------------------------- quiz */
const ORDERS = {
  food: ["Mouth", "Oesophagus", "Stomach", "Small intestine", "Large intestine", "Rectum"],
  air: ["Nose or mouth", "Trachea", "Bronchi", "Bronchioles", "Alveoli"],
  blood: ["Right atrium", "Right ventricle", "Pulmonary artery", "Lungs", "Pulmonary veins", "Left atrium", "Left ventricle", "Aorta"],
};
const ORDER_Q = { food: "Put these in the order food passes through them.", air: "Put these in the order a breath of air passes through them.", blood: "Starting from blood returning from the body, put these in the order blood flows through them." };
function quiz(r) {
  const makers = [
    () => {
      const k = r.pick(Object.keys(ORDERS)), seq = ORDERS[k];
      const startAt = seq.length > 5 ? r.int(0, seq.length - 5) : 0, pickSeq = seq.slice(startAt, startAt + 5);
      const shuffled = r.shuffle(pickSeq.slice());
      if (shuffled.every((x, i) => x === pickSeq[i])) shuffled.reverse();
      return { q: ORDER_Q[k], choices: shuffled, a: { kind: "order", order: pickSeq.map((x) => shuffled.indexOf(x)) },
        hints: [k === "blood" ? "Blood visits the right side of the heart, then the lungs, then the left side." : "Think about where it enters the body first.", "Each structure leads directly into the next."],
        steps: [pickSeq.join(" → ")], data: { k, seq: pickSeq } };
    },
    () => {
      const og = r.pick(ORGANS.filter((x) => !x.inset));
      const sy = SYSTEMS.find((x) => x.id === og.sys);
      return mc(r, { q: `Which body system does the **${og.name.toLowerCase()}** belong to?`, correct: `${sy.name} system`, wrongs: SYSTEMS.filter((x) => x !== sy).map((x) => `${x.name} system`),
        hints: [`What does it do? ${og.fn}`], steps: [`The ${og.name.toLowerCase()} is part of the ${sy.name.toLowerCase()} system.`], data: { id: og.id } });
    },
    () => {
      const og = r.pick(ORGANS.filter((x) => ["kidneys", "lungs", "smallint", "heart", "brain", "stomach", "diaphragm", "liver", "bladder", "trachea", "femur", "biceps"].includes(x.id)));
      return mc(r, { q: `Which organ does this job? *${og.fn}*`, correct: og.name, wrongs: ORGANS.filter((x) => x !== og && !x.inset).map((x) => x.name),
        hints: [`It belongs to the ${og.sys} system.`], steps: [`That describes the ${og.name.toLowerCase()}.`], data: { id: og.id } });
    },
    () => mc(r, { q: r.pick(["Where does oxygen pass from the air into the blood?", "Where does carbon dioxide leave the blood to be breathed out?"]), correct: "In the alveoli of the lungs",
      wrongs: ["In the trachea", "In the heart's left ventricle", "In the stomach", "In the bronchi", "In the kidneys"],
      hints: ["Gas exchange needs a huge surface with very thin walls.", "Think of the millions of tiny air sacs."], steps: ["Gases diffuse across the thin walls of the alveoli and their capillaries."], data: {} }),
  ];
  return makers.map((f) => f());
}

export default {
  id: ID, title: "Human body systems", area: "science", category: "body",
  grades: ["3", "4", "5", "6", "7", "8", "9"], icon: "🫀",
  desc: "Switch body systems on and off, tap organs to learn their jobs and follow air, food and blood on their journeys.",
  lesson: `Your body is built from **systems**, groups of organs working together. The **skeletal** system supports and protects; **muscles** pull on bones to move them; the **nervous** system carries messages; the **digestive** system breaks food down; the **respiratory** system brings in oxygen; the **circulatory** system delivers it; and the **urinary** system filters waste from the blood.

No system works alone. Oxygen from the lungs is useless until the heart pumps blood to carry it. Food digested in the small intestine travels in the same blood. Waste made by the cells is carried to the kidneys and lungs to be removed.

Follow the three journeys to see how. Notice that blood passes through the heart **twice** on each complete trip: once on the way to the lungs and once on the way to the rest of the body.`,
  mount,
  challenges: [
    { text: "Turn on the **respiratory** system.", check: (s) => s.systems.includes("respiratory"), hint: "Use the Respiratory button." },
    { text: "Tap the organ that **filters blood to make urine**.", check: (s) => s.selected === "kidneys", hint: "Turn on the urinary system and look for the two bean shapes." },
    { text: "Find where **oxygen enters the blood**.", check: (s) => s.selected === "lungs", hint: "It happens in tiny air sacs inside a spongy pair of organs in the chest." },
    { text: "Follow a **bite of food** all the way through.", check: (s) => s.completed.includes("food"), hint: "Choose the food journey and press Next until the last step." },
    { text: "Follow a **drop of blood** around the whole circuit.", check: (s) => s.completed.includes("blood"), hint: "Choose the blood journey and watch the heart chambers in the inset light up." },
  ],
  quiz,
};
