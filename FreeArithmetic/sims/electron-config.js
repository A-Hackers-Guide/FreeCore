// FreeArithmetic sim: electron configurations (Z = 1..36). Pure model exported for tests; DOM only inside mount().
// Aufbau filling order 1s 2s 2p 3s 3p 4s 3d 4p, Hund's rule inside each subshell, Pauli: at most two
// electrons of opposite spin per orbital. Chromium (Z 24) and copper (Z 29) are the two exceptions in this
// range: a half-filled or full 3d set is lower in energy, so they are [Ar] 3d5 4s1 and [Ar] 3d10 4s1.
import { ELEMENTS } from "../subjects/science/physical.js";

/* ------------------------------------------------------------------ model */
const ORDER = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p"];      // Aufbau (energy) order
const SHELL_ORDER = ["1s", "2s", "2p", "3s", "3p", "3d", "4s", "4p"]; // order used when writing configurations
const CAP = { s: 2, p: 6, d: 10 };
const ORBITALS = { s: 1, p: 3, d: 5 };
const cap = (sub) => CAP[sub[1]];
const nOrb = (sub) => ORBITALS[sub[1]];
const ZMAX = 36;
const EXCEPTIONS = { 24: { "4s": 1, "3d": 5 }, 29: { "4s": 1, "3d": 10 } };
const NOBLE = [[2, "He"], [10, "Ne"], [18, "Ar"], [36, "Kr"]];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function aufbau(Z) {
  const out = {}; let left = clamp(Z, 0, ZMAX);
  for (const s of ORDER) { const k = Math.min(left, cap(s)); if (k > 0) out[s] = k; left -= k; }
  return out;
}
function fill(Z) {
  const out = aufbau(Z);
  if (EXCEPTIONS[Z]) Object.assign(out, EXCEPTIONS[Z]);
  return out;
}
const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
const fmt = (counts, subs = SHELL_ORDER) => subs.filter((s) => counts[s] > 0).map((s) => `${s}${counts[s]}`).join(" ");
const config = (Z) => fmt(fill(Z));
const aufbauString = (Z) => fmt(fill(Z), ORDER);
function shorthand(Z) {
  const core = NOBLE.filter(([z]) => z < Z).pop();
  if (!core) return config(Z);
  const c = fill(Z), coreSubs = Object.keys(fill(core[0]));
  const rest = {};
  for (const [s, n] of Object.entries(c)) if (!coreSubs.includes(s)) rest[s] = n;
  return `[${core[1]}] ${fmt(rest)}`;
}
// Hund's rule: singles first (all spin up), then pair. Returns per-orbital electron counts.
function boxes(sub, n) {
  const m = nOrb(sub), out = new Array(m).fill(0);
  for (let i = 0; i < n; i++) out[i % m] += 1;
  return out;
}
const unpairedIn = (sub, n) => boxes(sub, n).filter((x) => x === 1).length;
const unpaired = (Z) => Object.entries(fill(Z)).reduce((s, [sub, n]) => s + unpairedIn(sub, n), 0);
const period = (Z) => Math.max(0, ...Object.keys(fill(Z)).map((s) => Number(s[0])));
function valence(Z) { const p = period(Z), c = fill(Z); return Object.entries(c).filter(([s]) => Number(s[0]) === p).reduce((a, [, n]) => a + n, 0); }
function block(Z) {
  if (Z === 2) return "s";
  const last = ORDER.filter((s) => aufbau(Z)[s] > 0).pop();
  return last ? last[1] : "";
}
function group(Z) {
  if (Z <= 0) return null;
  if (Z === 1) return 1;
  if (Z === 2) return 18;
  const c = fill(Z), p = period(Z), s = c[`${p}s`] || 0, pp = c[`${p}p`] || 0, d = c[`${p - 1}d`] || 0, b = block(Z);
  if (b === "s") return s;
  if (b === "d") return s + d;
  return 10 + s + pp;
}
// Learner arrangement: { sub: [per-orbital counts] }.
const emptyBoxes = () => Object.fromEntries(ORDER.map((s) => [s, new Array(nOrb(s)).fill(0)]));
function groundBoxes(Z) { const c = fill(Z), out = emptyBoxes(); for (const s of ORDER) out[s] = boxes(s, c[s] || 0); return out; }
function countsFromBoxes(bx) { const out = {}; for (const s of ORDER) { const n = (bx[s] || []).reduce((a, b) => a + b, 0); if (n) out[s] = n; } return out; }
function checkArrangement(bx) {
  const counts = countsFromBoxes(bx), Z = total(counts), g = fill(Z);
  const hundOk = ORDER.every((s) => { const o = bx[s] || []; return !(o.some((x) => x === 2) && o.some((x) => x === 0)); });
  const pauliOk = ORDER.every((s) => (bx[s] || []).every((x) => x >= 0 && x <= 2));
  const aufbauOk = ORDER.every((s) => (counts[s] || 0) === (g[s] || 0));
  let firstGap = null;
  if (!aufbauOk) {
    for (let i = 0; i < ORDER.length; i++) {
      const s = ORDER[i];
      if ((counts[s] || 0) < cap(s) && ORDER.slice(i + 1).some((t) => (counts[t] || 0) > 0)) { firstGap = s; break; }
    }
  }
  return { Z, counts, hundOk, pauliOk, aufbauOk, firstGap, ground: Z > 0 && hundOk && pauliOk && aufbauOk };
}
const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const pretty = (str) => str.replace(/([spd])(\d+)/g, (_, l, n) => l + n.split("").map((c) => SUP[c]).join(""));
const element = (Z) => (Z >= 1 && Z <= ELEMENTS.length ? ELEMENTS[Z - 1] : null);
export const model = { ORDER, SHELL_ORDER, CAP, EXCEPTIONS, NOBLE, aufbau, fill, config, aufbauString, shorthand, boxes, unpairedIn, unpaired, period, valence, block, group, emptyBoxes, groundBoxes, countsFromBoxes, checkArrangement, pretty, element };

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
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "electron-config", P = "sim-electron-config";
const CSS = `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.3fr) minmax(260px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;min-width:0;padding:10px;display:flex;flex-direction:column;gap:6px}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover,.${P}-orb:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P}-orb:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.3em;font-weight:700;overflow-wrap:anywhere}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
.${P}-lvl{display:grid;grid-template-columns:2.6em minmax(0,1fr);align-items:center;gap:6px}
.${P}-lvl[data-n="1"]{border-left:4px solid #0ea5e9}.${P}-lvl[data-n="2"]{border-left:4px solid #22c55e}.${P}-lvl[data-n="3"]{border-left:4px solid #f59e0b}.${P}-lvl[data-n="4"]{border-left:4px solid #a855f7}
.${P}-lvl{padding-left:6px}
.${P}-sub{font-weight:700;font-variant-numeric:tabular-nums}
.${P}-orbs{display:flex;flex-wrap:wrap;gap:4px}
.${P}-orb{font:inherit;width:clamp(36px,9vw,48px);height:clamp(36px,9vw,48px);border:2px solid var(--line);border-radius:8px;background:var(--panel);color:var(--text);font-size:1.15em;font-weight:800;letter-spacing:-2px;cursor:pointer;padding:0;touch-action:manipulation}
.${P}-orb[data-n="1"]{border-color:var(--accent)}
.${P}-orb[data-n="2"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 18%,var(--panel))}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P}-status{padding:8px 10px;border-radius:10px;font-weight:600}
.${P}-status[data-ok="1"]{background:#16a34a;color:#fff}
.${P}-status[data-ok="0"]{background:var(--panel);border:1px solid var(--line)}
.${P}-energy{font-size:.75em;color:var(--muted);text-align:center}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  let bx = emptyBoxes();
  const orbBtns = {};
  const levels = ORDER.slice().reverse().map((s) => {
    orbBtns[s] = bx[s].map((_, i) => h(`button.${P}-orb`, { type: "button", "data-n": "0", onclick: () => cycle(s, i) }));
    return h(`div.${P}-lvl`, { "data-n": s[0] }, h(`span.${P}-sub`, {}, s), h(`div.${P}-orbs`, {}, ...orbBtns[s]));
  });
  const stage = h(`div.${P}-stage`, { role: "group", "aria-label": "Orbital diagram: higher energy at the top" },
    h(`div.${P}-energy`, {}, "▲ higher energy"), ...levels, h(`div.${P}-energy`, {}, "Tap a box: empty → ↑ → ↑↓ → empty"));
  const elSel = h("select", { "aria-label": "Jump to an element", onchange: () => { const z = Number(elSel.value); if (z > 0) { bx = groundBoxes(z); render(); changed(); } } },
    h("option", { value: "0" }, "Jump to element…"), ...Array.from({ length: ZMAX }, (_, i) => { const e = element(i + 1); return h("option", { value: String(i + 1) }, `${i + 1} ${e ? e.sym + " " + e.name : ""}`); }));
  const addBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { const z = checkArrangement(bx).Z; if (z < ZMAX) { bx = groundBoxes(z + 1); render(); changed(); } } }, "Add electron (Aufbau)");
  const remBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { const z = checkArrangement(bx).Z; if (z > 0) { bx = groundBoxes(z - 1); render(); changed(); } } }, "Remove electron");
  const clrBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { bx = emptyBoxes(); render(); changed(); } }, "Clear");
  const nameEl = h(`div.${P}-big`, { "aria-live": "polite" }), cfgEl = h(`div.${P}-big`), dl = h(`dl.${P}-read`), status = h(`div.${P}-status`, { "aria-live": "polite" });
  const wrap = h(`div.${P}`, {},
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, nameEl, h(`div.${P}-label`, { style: "margin-top:6px" }, "Configuration"), cfgEl, dl),
      status,
      h(`div.${P}-row`, {}, addBtn, remBtn, clrBtn),
      h(`div.${P}-row`, {}, elSel)));
  root.append(wrap);

  function cycle(s, i) {
    const cur = bx[s][i], z = checkArrangement(bx).Z;
    const next = cur === 2 ? 0 : z >= ZMAX ? 0 : cur + 1;
    bx = { ...bx, [s]: bx[s].map((v, k) => (k === i ? next : v)) };
    render(); changed();
    const b = orbBtns[s][i]; if (b && b.focus) b.focus();
  }
  function render() {
    const c = checkArrangement(bx), Z = c.Z, el = element(Z);
    for (const s of ORDER) bx[s].forEach((v, i) => {
      const b = orbBtns[s][i];
      b.textContent = v === 2 ? "↑↓" : v === 1 ? "↑" : "";
      b.dataset.n = String(v);
      b.setAttribute("aria-label", `${s} orbital ${i + 1} of ${bx[s].length}: ${v === 2 ? "two electrons, opposite spins" : v === 1 ? "one electron, spin up" : "empty"}`);
    });
    addBtn.disabled = Z >= ZMAX; remBtn.disabled = Z <= 0;
    elSel.value = c.ground ? String(Z) : "0";
    nameEl.textContent = Z === 0 ? "No electrons yet" : `${el ? el.name : "Z " + Z} (${el ? el.sym : "?"}), Z = ${Z}`;
    cfgEl.textContent = Z === 0 ? "—" : pretty(fmt(c.counts));
    const extra = Z > 0 && c.ground
      ? `<dt>Noble-gas shorthand</dt><dd>${pretty(shorthand(Z))}</dd><dt>Valence electrons</dt><dd>${valence(Z)} (outer shell n = ${period(Z)})${block(Z) === "d" ? "; d electrons can bond too" : ""}</dd>`
        + `<dt>Period · group</dt><dd>${period(Z)} · ${group(Z)}</dd><dt>Block</dt><dd>${block(Z)}-block</dd><dt>Unpaired electrons</dt><dd>${unpaired(Z)}</dd>`
      : Z > 0 ? `<dt>Electrons placed</dt><dd>${Z}</dd>` : "";
    dl.innerHTML = extra + (EXCEPTIONS[Z] && c.ground ? `<dt>Note</dt><dd>${el.name} is an exception: a ${Z === 24 ? "half-filled" : "full"} 3d set is more stable, so one 4s electron moves to 3d.</dd>` : "");
    let msg, ok = "0";
    if (Z === 0) msg = "Add an electron to start. The lowest energy box is 1s.";
    else if (c.ground) { msg = `Ground state ✓ This is how a neutral ${el.name.toLowerCase()} atom arranges its electrons.`; ok = "1"; }
    else if (!c.hundOk) msg = "Hund's rule: in a subshell, put one electron in each box before pairing any.";
    else if (c.firstGap) msg = `Aufbau: fill ${c.firstGap} before using higher-energy subshells.`;
    else if (EXCEPTIONS[Z]) msg = `Close! ${el.name} is an exception: try ${pretty(shorthand(Z))}.`;
    else msg = "This is an excited state. Move electrons down into the lowest empty boxes.";
    status.textContent = msg; status.dataset.ok = ok;
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const c = checkArrangement(bx);
      return { Z: c.Z, ground: c.ground, hundOk: c.hundOk, aufbauOk: c.aufbauOk, config: fmt(c.counts), shorthand: c.ground ? shorthand(c.Z) : null, unpaired: c.ground ? unpaired(c.Z) : null };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const MAIN = [3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 19, 20, 31, 32, 33, 34, 35];
function quiz(r) {
  const makers = [
    () => {
      const Z = r.int(3, 36), e = element(Z), correct = pretty(shorthand(Z));
      const wrongs = [Z - 1, Z + 1, Z + 2].filter((z) => z >= 3 && z <= 36).map((z) => pretty(shorthand(z)));
      const c = fill(Z); if (c["3d"] && Z <= 30 && c["3d"] + (c["4s"] || 0) <= 10) wrongs.push(pretty(`[Ar] 3d${c["3d"] + (c["4s"] || 0)}`));
      return mc(r, { q: `What is the ground-state electron configuration of **${e.name.toLowerCase()}** (Z = ${Z})?`, correct, wrongs,
        hints: [`Place ${Z} electrons in the order 1s 2s 2p 3s 3p 4s 3d 4p.`, "Shorthand starts from the previous noble gas."],
        steps: [`Full: ${pretty(config(Z))}.`, `Shorthand: ${correct}.`], data: { Z } });
    },
    () => {
      const Z = r.pick(MAIN), e = element(Z), v = valence(Z);
      return { q: `How many **valence electrons** does ${e.name.toLowerCase()} (Z = ${Z}) have?`, a: { kind: "num", value: v },
        hints: ["Write the configuration and find the highest shell number n.", "Count the s and p electrons in that outer shell."],
        steps: [`${e.name}: ${pretty(shorthand(Z))}.`, `Outer shell n = ${period(Z)} holds ${v} electrons.`], data: { Z } };
    },
    () => {
      const Z = r.pick([5, 6, 7, 8, 9, 14, 15, 16, 22, 23, 24, 25, 26, 27, 28, 29, 33]), e = element(Z), u = unpaired(Z);
      return { q: `Using Hund's rule, how many **unpaired electrons** does a ground-state ${e.name.toLowerCase()} atom have?`, a: { kind: "num", value: u },
        hints: ["Only the partly filled subshell matters.", "Put one electron in each orbital of the subshell before pairing (p has 3 orbitals, d has 5)."],
        steps: [`${e.name}: ${pretty(shorthand(Z))}.`, `That leaves ${u} unpaired electron${u === 1 ? "" : "s"}.`], data: { Z } };
    },
    () => {
      const Z = r.pick(MAIN.concat([21, 22, 25, 26, 28, 30])), g = group(Z);
      return { q: `An element has the configuration **${pretty(shorthand(Z))}**. Which **group** (1–18) is it in?`, a: { kind: "num", value: g },
        hints: ["s-block: group = number of outer s electrons. d-block: s + d electrons. p-block: 10 + s + p.", `It is in period ${period(Z)}.`],
        steps: [`It is a ${block(Z)}-block element in period ${period(Z)}.`, `Group ${g} (${element(Z).name}).`], data: { Z } };
    },
    () => {
      const Z = r.pick([24, 29]), e = element(Z), correct = pretty(shorthand(Z));
      const wrongs = Z === 24 ? ["[Ar] 3d⁴ 4s²", "[Ar] 3d⁶", "[Ar] 4s² 4p⁴"] : ["[Ar] 3d⁹ 4s²", "[Ar] 3d⁸ 4s² 4p¹", "[Ar] 3d¹⁰ 4p¹"];
      return mc(r, { q: `${e.name} is an exception to the simple Aufbau order. What is its real ground-state configuration?`, correct, wrongs,
        hints: ["A half-filled (d⁵) or completely filled (d¹⁰) d subshell is extra stable.", "One 4s electron moves into 3d."],
        steps: [`Aufbau would predict ${pretty(fmt(aufbau(Z)))} in order, but`, `${e.name} is actually ${correct}.`], data: { Z } });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Electron configuration builder", area: "science", category: "chemistry",
  grades: ["9", "10", "11", "12", "college"], icon: "🧲",
  desc: "Place electrons in orbital boxes with the Aufbau principle, Hund's rule and Pauli spins, and link the result to the periodic table.",
  topics: ["electron configuration", "electron configurations", "orbitals", "aufbau", "hund's rule", "pauli exclusion", "valence electrons", "periodic table", "subshells", "atomic structure", "quantum numbers"],
  lesson: `# What to try
Tap the boxes to place electrons yourself, starting with the lowest energy box (1s at the bottom). Each box is one **orbital** and holds at most two electrons, shown as ↑↓ arrows. The status line tells you if you break a rule. **Add electron** follows the rules for you, one electron at a time, and **Jump to element** builds any atom up to krypton (Z = 36). Watch how the configuration, noble-gas shorthand, valence electrons, period and group update.

# The rules
1. **Aufbau principle**: electrons fill the lowest-energy subshell first: 1s, 2s, 2p, 3s, 3p, **4s, then 3d**, then 4p. The 4s subshell fills before 3d because it is slightly lower in energy for these atoms.
2. **Pauli exclusion principle**: an orbital holds at most two electrons, and they must have opposite spins (↑↓).
3. **Hund's rule**: within a subshell, electrons spread out one per orbital with parallel spins before any pair up, which keeps them apart. That is why nitrogen has three unpaired 2p electrons.

Configurations are usually written in shell order, so iron is $\\text{[Ar]}\\ 3d^{6}\\ 4s^{2}$. **Exceptions:** chromium is $\\text{[Ar]}\\ 3d^{5}\\ 4s^{1}$ and copper is $\\text{[Ar]}\\ 3d^{10}\\ 4s^{1}$, because a half-filled or full d subshell is especially stable.

# Link to the periodic table
The highest shell number gives the **period**. The last subshell being filled gives the **block** (s, p or d), and the outer electrons give the **group**: oxygen, $\\text{[He]}\\ 2s^{2}\\ 2p^{4}$, has 6 valence electrons and sits in period 2, group 16.`,
  mount,
  challenges: [
    { text: "Build an **oxygen** atom (Z = 8) in its ground state.", check: (s) => s.Z === 8 && s.ground, hint: "1s², 2s², then four 2p electrons: one in each box first, then pair one." },
    { text: "Build **nitrogen** and show its **three unpaired** 2p electrons.", check: (s) => s.Z === 7 && s.ground && s.unpaired === 3, hint: "Seven electrons: 1s² 2s² 2p³, with one arrow in each 2p box." },
    { text: "Build **iron** (Z = 26): [Ar] 3d⁶ 4s².", check: (s) => s.Z === 26 && s.ground, hint: "Fill 4s before 3d. In 3d, five singles then one pair." },
    { text: "Build the exception **chromium** (Z = 24) correctly.", check: (s) => s.Z === 24 && s.ground, hint: "Chromium is [Ar] 3d⁵ 4s¹: one electron in 4s and five singles in 3d." },
    { text: "Build any **noble gas** after helium, with every subshell full.", check: (s) => s.ground && [10, 18, 36].includes(s.Z), hint: "Neon (10), argon (18) or krypton (36) end with a full p subshell." },
  ],
  quiz,
};
