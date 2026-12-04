/* ---- sim kit: shared helpers, copied into every physics sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 5)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;touch-action:none;user-select:none}
${p}view canvas{display:block;width:100%;height:100%}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  let colorCache = null, colorAt = 0;
  const K = {
    P, h,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    colors() {
      const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
      if (colorCache && now - colorAt < 800) return colorCache;
      const cs = getComputedStyle(root);
      const v = (n, d) => (cs.getPropertyValue(n) || "").trim() || d;
      colorCache = { text: v("--text", "#222"), muted: v("--muted", "#777"), panel: v("--panel", "#fff"), panel2: v("--panel-2", "#eee"),
        line: v("--line", "#ccc"), accent: v("--accent", "#2f6fed"), bg: v("--bg", v("--panel", "#fff")) };
      colorAt = now;
      return colorCache;
    },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    // Responsive DPR-aware canvas. aspect = height/width. draw(g, w, h) is called after each resize.
    canvas({ aspect = 0.6, minH = 220, maxH = 620, label = "simulation view", draw }) {
      const cv = h("canvas", { role: "img", "aria-label": label });
      const view = h("div", { class: P + "view" }, cv);
      const g = cv.getContext("2d");
      const C = { el: view, cv, g, w: 300, h: 200, draw };
      const resize = () => {
        const w = Math.max(200, view.clientWidth || 300);
        const hh = Math.round(clamp(w * aspect, minH, Math.max(minH, Math.min(maxH, (typeof innerHeight !== "undefined" ? innerHeight * 0.7 : maxH)))));
        const dpr = Math.min(3, (typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1) * (ctx.lowEnd ? 0.75 : 1);
        view.style.height = hh + "px";
        cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        C.w = w; C.h = hh;
        C.draw && C.draw(g, w, hh);
      };
      C.resize = resize;
      if (typeof ResizeObserver !== "undefined") {
        let last = -1;
        const ro = new ResizeObserver(() => { const w = view.clientWidth; if (w !== last) { last = w; resize(); } });
        ro.observe(view);
        cleanups.push(() => ro.disconnect());
      } else K.on(window, "resize", resize);
      requestAnimationFrame(resize);
      return C;
    },
    // Pointer helper: handlers get canvas-CSS-pixel coordinates.
    pointer(el, { down, move, up }) {
      const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      let active = false;
      K.on(el, "pointerdown", (e) => { const [x, y] = pos(e); if (down && down(x, y, e) !== false) { active = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } e.preventDefault(); } });
      K.on(el, "pointermove", (e) => { const [x, y] = pos(e); if (move) move(x, y, e, active); });
      const end = () => { if (active) { active = false; up && up(); } };
      K.on(el, "pointerup", end); K.on(el, "pointercancel", end);
    },
    // rAF loop with dt (s, capped). Pauses while the page is hidden.
    loop(tick) {
      let raf = 0, last = 0, running = false, hiddenPause = false;
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
        last = t;
        tick(dt);
      };
      const L = {
        get running() { return running; },
        start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); L.onstate && L.onstate(true); },
        stop() { if (!running) return; running = false; cancelAnimationFrame(raf); L.onstate && L.onstate(false); },
        toggle() { running ? L.stop() : L.start(); },
      };
      K.on(document, "visibilitychange", () => {
        if (document.hidden && running) { hiddenPause = true; running = false; cancelAnimationFrame(raf); }
        else if (!document.hidden && hiddenPause) { hiddenPause = false; L.start(); }
      });
      cleanups.push(() => { running = false; hiddenPause = false; cancelAnimationFrame(raf); });
      return L;
    },
    // Play/Pause + Step + Reset row bound to a loop.
    transport(loop, { onStep, onReset, playLabel = "Play", pauseLabel = "Pause" } = {}) {
      const play = K.button(playLabel, () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
      loop.onstate = (on) => { play.textContent = on ? pauseLabel : playLabel; play.setAttribute("aria-pressed", String(on)); };
      const kids = [play];
      if (onStep) kids.push(K.button("Step", () => { loop.stop(); onStep(); K.changed(); }));
      if (onReset) kids.push(K.button("Reset", () => { onReset(); K.changed(); }));
      return h("div", { class: P + "btns" }, kids);
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}

// Canvas drawing helpers.
function arrow(g, x1, y1, x2, y2, color, width = 3, head = 10) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return;
  const ux = dx / L, uy = dy / L, hd = Math.min(head, L * 0.6);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width; g.lineCap = "round";
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * hd * 0.8, y2 - uy * hd * 0.8); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - ux * hd - uy * hd * 0.55, y2 - uy * hd + ux * hd * 0.55);
  g.lineTo(x2 - ux * hd + uy * hd * 0.55, y2 - uy * hd - ux * hd * 0.55); g.closePath(); g.fill();
}
function label(g, text, x, y, color, size = 13, align = "left", base = "alphabetic") {
  g.fillStyle = color; g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.textBaseline = base; g.fillText(text, x, y);
}
/* ---- end sim kit ---- */

/* =========================== bonding: pure model =========================== */
// ve = valence electrons, en = Pauling electronegativity, ion = usual ion charge,
// bonds = usual number of covalent bonds (octet rule; H duet).
const EL = {
  H: { name: "hydrogen", Z: 1, ve: 1, en: 2.20, metal: false, ion: -1, bonds: 1 },
  Li: { name: "lithium", Z: 3, ve: 1, en: 0.98, metal: true, ion: 1, bonds: 0 },
  C: { name: "carbon", Z: 6, ve: 4, en: 2.55, metal: false, ion: 0, bonds: 4 },
  N: { name: "nitrogen", Z: 7, ve: 5, en: 3.04, metal: false, ion: -3, bonds: 3 },
  O: { name: "oxygen", Z: 8, ve: 6, en: 3.44, metal: false, ion: -2, bonds: 2 },
  F: { name: "fluorine", Z: 9, ve: 7, en: 3.98, metal: false, ion: -1, bonds: 1 },
  Na: { name: "sodium", Z: 11, ve: 1, en: 0.93, metal: true, ion: 1, bonds: 0 },
  Mg: { name: "magnesium", Z: 12, ve: 2, en: 1.31, metal: true, ion: 2, bonds: 0 },
  Al: { name: "aluminium", Z: 13, ve: 3, en: 1.61, metal: true, ion: 3, bonds: 0 },
  P: { name: "phosphorus", Z: 15, ve: 5, en: 2.19, metal: false, ion: -3, bonds: 3 },
  S: { name: "sulfur", Z: 16, ve: 6, en: 2.58, metal: false, ion: -2, bonds: 2 },
  Cl: { name: "chlorine", Z: 17, ve: 7, en: 3.16, metal: false, ion: -1, bonds: 1 },
  K: { name: "potassium", Z: 19, ve: 1, en: 0.82, metal: true, ion: 1, bonds: 0 },
  Ca: { name: "calcium", Z: 20, ve: 2, en: 1.00, metal: true, ion: 2, bonds: 0 },
};
const SYMS = Object.keys(EL);
const SUB = "₀₁₂₃₄₅₆₇₈₉", SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const subs = (n) => String(n).split("").map((d) => SUB[+d]).join("");
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const HOMO = { H: 1, N: 3, O: 2, F: 1, Cl: 1 };
const HOMO_NOTE = { C: "Carbon atoms join into giant networks (diamond, graphite) rather than small molecules.", P: "Phosphorus forms P₄ molecules (four atoms in a pyramid), not P₂.", S: "Sulfur forms rings of eight atoms (S₈), not S₂." };

export const model = {
  EL, SYMS,
  dEN: (a, b) => round(Math.abs(EL[a].en - EL[b].en), 2),
  // Rule of thumb (approximate!): < 0.4 nonpolar covalent, 0.4–1.7 polar covalent, > 1.7 ionic.
  bondClass(d) { return d < 0.4 ? "nonpolar covalent" : d <= 1.7 ? "polar covalent" : "ionic"; },
  // Lewis-dot positions: up to four single dots, then pairs (right, top, left, bottom).
  lewisDots(ve) { const sides = [0, 0, 0, 0]; for (let i = 0; i < ve; i++) sides[i % 4]++; return sides; },
  formulaText(parts) { return parts.map(([s, n]) => s + (n > 1 ? n : "")).join(""); },
  formulaPretty(parts) { return parts.map(([s, n]) => s + (n > 1 ? subs(n) : "")).join(""); },
  // Charge balance: x cations of charge +q and y anions of charge -p with x q = y p (smallest whole numbers).
  ionicRatio(q, p) { const g = gcd(q, p); return [p / g, q / g]; },
  compound(a, b) {
    const A = EL[a], B = EL[b], d = model.dEN(a, b), cls = model.bondClass(d);
    const base = { a, b, dEN: d, bondClass: cls };
    if (A.metal && B.metal) return { ...base, type: "metallic", formula: null, pretty: "", buildable: false,
      note: "Two metals do not make a compound with a simple formula: their atoms share a 'sea' of electrons (metallic bonding) and can mix as an alloy." };
    if (A.metal || B.metal) {
      const [M, X] = A.metal ? [a, b] : [b, a];
      const q = EL[M].ion, p = -EL[X].ion;
      const [x, y] = model.ionicRatio(q, p);
      const parts = [[M, x], [X, y]];
      const agree = cls === "ionic";
      return { ...base, type: "ionic", cation: M, anion: X, q, p, ratio: [x, y], formula: model.formulaText(parts), pretty: model.formulaPretty(parts), buildable: true, bondOrder: 0,
        polarMolecule: null, shape: "ionic lattice",
        note: `${M} gives away ${q} electron${q > 1 ? "s" : ""} to become ${M}${q > 1 ? SUP[q] : ""}⁺; ${X} takes ${p} to become ${X}${p > 1 ? SUP[p] : ""}⁻. ${x} × (+${q}) and ${y} × (−${p}) balance to zero.` +
          (agree ? "" : ` The 1.7 cut-off calls this bond polar covalent (ΔEN = ${fmt(d, 2)}), so it is a borderline case: the rule of thumb is only approximate.`) };
    }
    if (a === b) {
      if (!HOMO[a]) return { ...base, type: "covalent", formula: null, pretty: "", buildable: false, note: HOMO_NOTE[a] };
      const order = HOMO[a], lp = (A.ve - order) / 2;
      return { ...base, type: "covalent", formula: a + "2", pretty: a + "₂", buildable: true, central: a, terminal: a, nTerm: 1, bondOrder: order,
        lpCentral: lp, lpTerminal: lp, shape: "linear (two atoms)", polarMolecule: false, ratio: [2, 0],
        note: `Two ${A.name} atoms share ${order} pair${order > 1 ? "s" : ""} of electrons (a ${["", "single", "double", "triple"][order]} bond) so each reaches a full outer shell.` };
    }
    const va = A.bonds, vb = B.bonds, g = gcd(va, vb), x = vb / g, y = va / g;
    if ((x !== 1 && y !== 1) || (x === 1 && y === 1 && va > 1)) return { ...base, type: "covalent", formula: null, pretty: "", buildable: false,
      note: `${a} and ${b} do not make a simple octet molecule in this lab (real compounds such as ${a === "O" || b === "O" ? "oxides" : "these"} have more complicated structures).` };
    // the atom that appears once is the central atom
    const [C, T, nT] = x === 1 ? [a, b, y] : [b, a, x];
    const order = EL[C].bonds / nT;
    const lpC = (EL[C].ve - EL[C].bonds) / 2, lpT = (EL[T].ve - EL[T].bonds) / 2;
    const shape = nT === 1 ? "linear (two atoms)" : ({ "2,0": "linear", "2,2": "bent", "3,1": "trigonal pyramidal", "4,0": "tetrahedral", "3,0": "trigonal planar" })[nT + "," + lpC] || "other";
    const polar = nT === 1 ? d > 0 : shape === "bent" || shape === "trigonal pyramidal";
    // writing order: the less electronegative element first, except CH4 and NH3 (H last)
    let first = EL[C].en <= EL[T].en ? C : T;
    if ((C === "C" || C === "N") && T === "H") first = C;
    const parts = first === C ? [[C, 1], [T, nT]] : [[T, nT], [C, 1]];
    return { ...base, type: "covalent", formula: model.formulaText(parts), pretty: model.formulaPretty(parts), buildable: true,
      central: C, terminal: T, nTerm: nT, bondOrder: order, lpCentral: lpC, lpTerminal: lpT, shape, polarMolecule: polar, ratio: [1, nT],
      note: `${C} needs ${EL[C].bonds} bond${EL[C].bonds > 1 ? "s" : ""} and each ${T} needs ${EL[T].bonds}, so ${nT} ${T} atom${nT > 1 ? "s share" : " shares"} ${order === 1 ? "single" : order === 2 ? "double" : "triple"} bonds with one ${C}. ` +
        (polar ? "The bonds' pulls do not cancel, so the molecule is polar." : nT > 1 ? "The shape is symmetric, so the bond pulls cancel: a nonpolar molecule." : "Equal sharing: nonpolar.") };
  },
  sharedPairs(c) { return c.type === "covalent" && c.buildable ? c.nTerm * c.bondOrder : 0; },
  initialState: () => ({ a: "Na", b: "Cl" }),
  snapshot(S) {
    const c = model.compound(S.a, S.b);
    return { a: S.a, b: S.b, enA: EL[S.a].en, enB: EL[S.b].en, dEN: c.dEN, bondClass: c.bondClass, type: c.type, formula: c.formula,
      pretty: c.pretty, buildable: c.buildable, ratio: c.ratio || null, bondOrder: c.bondOrder || 0, shape: c.shape || "",
      polarMolecule: !!c.polarMolecule, sharedPairs: model.sharedPairs(c) };
  },
};

/* =========================== bonding: sim =========================== */
const ID = "bonding";
export default {
  id: ID,
  title: "Chemical bonding builder",
  area: "science",
  category: "chemistry",
  grades: ["8", "9", "10", "11", "12", "college"],
  icon: "🔗",
  desc: "Pick two elements, compare their electronegativities and see whether they form an ionic compound or a polar or nonpolar covalent molecule, with Lewis dots and the formula.",
  topics: ["chemical bonding", "ionic bonds", "covalent bonds", "polar covalent", "electronegativity", "lewis structures", "lewis dot", "valence electrons", "chemical formulas", "double bond", "triple bond", "molecular polarity", "vsepr"],
  lesson: `# What to try
Choose **two elements**. The top of the picture shows each atom's **valence electrons** as dots (a Lewis symbol) and its **electronegativity**: how strongly it pulls on shared electrons, on Pauling's scale where fluorine is the greediest at 3.98.

The coloured bar shows the **difference** $\\Delta EN$. A common rule of thumb:
- $\\Delta EN < 0.4$: **nonpolar covalent**: electrons shared about equally (C–H, Cl–Cl).
- $0.4 \\le \\Delta EN \\le 1.7$: **polar covalent**: shared unequally, one end slightly negative (O–H).
- $\\Delta EN > 1.7$: **ionic**: one atom effectively takes electrons and the ions attract (Na–Cl).

The cut-offs are only approximate: bonding is a smooth scale, and some metal + nonmetal pairs such as Al–Cl sit in the borderline zone.

# Building the formula
For **ionic** compounds the charges must cancel. Mg forms Mg²⁺ and Cl forms Cl⁻, so you need two chlorides: MgCl₂. Al³⁺ with O²⁻ needs 2 × (+3) = 3 × (−2), giving Al₂O₃.

For **covalent** molecules each atom forms enough bonds to fill its outer shell: H makes 1, O makes 2, N makes 3, C makes 4. That gives H₂O, NH₃, CH₄, and CO₂ with two **double bonds** (O=C=O). N₂ shares three pairs: a **triple bond**. A molecule is **polar** when its bonds are polar and its shape is lopsided (bent water, pyramid-shaped ammonia); symmetric CO₂ and CH₄ are nonpolar even though their bonds are polar.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    const view = K.canvas({ aspect: 0.72, minH: 300, maxH: 600, label: "Lewis symbols, electronegativity bar and the compound formed", draw: () => draw() });

    function dotsAround(g, x, y, sym, ve, size, col) {
      label(g, sym, x, y, col, size, "center", "middle");
      const sides = model.lewisDots(ve), off = size * 0.62 + (sym.length > 1 ? size * 0.18 : 0), r = Math.max(2, size * 0.09), sp = size * 0.22;
      const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      g.fillStyle = col;
      sides.forEach((n, k) => {
        const [dx, dy] = dirs[k];
        const ox = k % 2 === 0 ? off : size * 0.62, cx = x + dx * ox, cy = y + dy * (size * 0.62);
        for (let j = 0; j < n; j++) {
          const t = n === 1 ? 0 : (j === 0 ? -sp / 2 : sp / 2);
          g.beginPath(); g.arc(cx + (dy ? t : 0), cy + (dx ? t : 0), r, 0, 2 * Math.PI); g.fill();
        }
      });
    }
    function lonePairs(g, x, y, n, awayAngles, rr, col) {
      g.fillStyle = col;
      for (let k = 0; k < n && k < awayAngles.length; k++) {
        const a = awayAngles[k], cx = x + Math.cos(a) * rr, cy = y + Math.sin(a) * rr, px = -Math.sin(a) * 4, py = Math.cos(a) * 4;
        g.beginPath(); g.arc(cx + px, cy + py, 2.6, 0, 2 * Math.PI); g.arc(cx - px, cy - py, 2.6, 0, 2 * Math.PI); g.fill();
      }
    }
    const lpAngles = (a, n) => (n >= 3 ? [a, a + Math.PI / 2, a - Math.PI / 2] : n === 2 ? [a + 0.9, a - 0.9] : n === 1 ? [a] : []);
    function bondLines(g, x1, y1, x2, y2, order, col) {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux, cut = 17;
      g.strokeStyle = col; g.lineWidth = 2.4;
      for (let k = 0; k < order; k++) {
        const o = (k - (order - 1) / 2) * 6;
        g.beginPath(); g.moveTo(x1 + ux * cut + nx * o, y1 + uy * cut + ny * o); g.lineTo(x2 - ux * cut + nx * o, y2 - uy * cut + ny * o); g.stroke();
      }
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      const comp = model.compound(S.a, S.b);
      g.clearRect(0, 0, w, hh);
      const big = clamp(w / 14, 24, 40);
      // atoms
      const ya = hh * 0.13;
      for (const [sym, x] of [[S.a, w * 0.27], [S.b, w * 0.73]]) {
        dotsAround(g, x, ya, sym, EL[sym].ve, big, c.text);
        label(g, `EN ${EL[sym].en.toFixed(2)} · ${EL[sym].ve} valence e⁻`, x, ya + big * 1.15, c.muted, 12, "center");
      }
      // ΔEN bar 0..3.3
      const bx = 20, bw = w - 40, by = hh * 0.3, sc = (v) => bx + bw * clamp(v / 3.3, 0, 1);
      const zones = [[0, 0.4, "#22c55e", "nonpolar"], [0.4, 1.7, "#f59e0b", "polar covalent"], [1.7, 3.3, "#ef4444", "ionic"]];
      for (const [lo, hi, col, nm] of zones) {
        g.fillStyle = col; g.globalAlpha = 0.75; g.fillRect(sc(lo), by, sc(hi) - sc(lo), 12); g.globalAlpha = 1;
        label(g, nm, (sc(lo) + sc(hi)) / 2, by + 26, c.muted, 11, "center");
      }
      for (const t of [0, 0.4, 1.7, 3.3]) label(g, String(t), sc(t), by - 4, c.muted, 10, "center");
      const mx = sc(comp.dEN);
      g.fillStyle = c.text; g.beginPath(); g.moveTo(mx, by + 14); g.lineTo(mx - 7, by + 24); g.lineTo(mx + 7, by + 24); g.closePath(); g.fill();
      label(g, `ΔEN = ${comp.dEN.toFixed(2)}`, clamp(mx, 50, w - 50), by - 16, c.text, 13, "center");
      // product
      const cy = hh * 0.68;
      if (!comp.buildable) {
        label(g, comp.type === "metallic" ? "Metallic bonding: no simple formula" : "No simple molecule here", w / 2, cy, c.muted, 15, "center", "middle");
      } else if (comp.type === "ionic") {
        const [x, y] = comp.ratio, n = x + y, step = Math.min(110, (w - 30) / n);
        let px = w / 2 - step * (n - 1) / 2;
        const size = clamp(step / 3.2, 16, 30);
        for (let i = 0; i < n; i++) {
          const cat = i < x, sym = cat ? comp.cation : comp.anion;
          if (cat) label(g, `[${sym}]`, px, cy, c.text, size, "center", "middle");
          else { dotsAround(g, px, cy, sym, sym === "H" ? 2 : 8, size, c.text); }
          const ch = cat ? `${comp.q > 1 ? comp.q : ""}+` : `${comp.p > 1 ? comp.p : ""}−`;
          label(g, ch, px + size * 1.05, cy - size * 0.75, cat ? "#3b82f6" : "#ef4444", size * 0.6, "left", "middle");
          px += step;
        }
      } else {
        const C = comp.central, T = comp.terminal, R = clamp(w / 7, 55, 85), size = clamp(w / 22, 18, 26);
        let pts = [], lpDirs = [];
        if (comp.nTerm === 1) {
          const x1 = w / 2 - R / 2 - 8, x2 = w / 2 + R / 2 + 8;
          bondLines(g, x1, cy, x2, cy, comp.bondOrder, c.text);
          label(g, C, x1, cy, c.text, size, "center", "middle"); label(g, T, x2, cy, c.text, size, "center", "middle");
          lonePairs(g, x1, cy, comp.lpCentral, lpAngles(Math.PI, comp.lpCentral), 20, c.text);
          lonePairs(g, x2, cy, comp.lpTerminal, lpAngles(0, comp.lpTerminal), 20, c.text);
        } else {
          const D = Math.PI / 180;
          const sets = { linear: [180, 0], bent: [90 + 52, 90 - 52], "trigonal pyramidal": [90, 210, 330], tetrahedral: [0, 90, 180, 270], "trigonal planar": [90, 210, 330] };
          const lps = { bent: [-90 - 50, -90 + 50], "trigonal pyramidal": [-90] };
          pts = (sets[comp.shape] || []).map((a) => a * D);
          lpDirs = (lps[comp.shape] || []).map((a) => a * D);
          for (const a of pts) {
            const tx = w / 2 + Math.cos(a) * R, ty = cy + Math.sin(a) * R;
            bondLines(g, w / 2, cy, tx, ty, comp.bondOrder, c.text);
            label(g, T, tx, ty, c.text, size, "center", "middle");
            lonePairs(g, tx, ty, comp.lpTerminal, lpAngles(a, comp.lpTerminal), 20, c.text);
          }
          label(g, C, w / 2, cy, c.text, size, "center", "middle");
          lonePairs(g, w / 2, cy, comp.lpCentral, lpDirs, 22, c.text);
          if (comp.polarMolecule) label(g, "δ−/δ+ ends: polar", w - 8, hh - 10, "#f59e0b", 12, "right");
        }
      }
      label(g, comp.pretty ? comp.pretty : "—", 12, hh - 12, c.accent, 22, "left");
    }

    const out = K.readouts([["d", "ΔEN"], ["cls", "Bond (rule of thumb)"], ["type", "Compound type"], ["f", "Formula"], ["shape", "Shape"], ["pol", "Molecule polarity"], ["ord", "Bond order"]]);
    const note = h("p", { class: K.P + "note", "aria-live": "polite" });
    function update() {
      const comp = model.compound(S.a, S.b);
      out.set("d", comp.dEN.toFixed(2));
      out.set("cls", comp.type === "metallic" ? "metallic" : comp.bondClass);
      out.set("type", comp.type);
      out.set("f", comp.pretty || "—");
      out.set("shape", comp.shape || "—");
      out.set("pol", comp.type === "covalent" && comp.buildable ? (comp.polarMolecule ? "polar" : "nonpolar") : "—");
      out.set("ord", comp.type === "covalent" && comp.buildable ? ["", "single", "double", "triple"][comp.bondOrder] : "—");
      note.textContent = comp.note;
    }
    const redraw = () => { draw(); update(); };
    const opts = SYMS.map((s) => [s, `${s}: ${EL[s].name} (EN ${EL[s].en.toFixed(2)})`]);
    const aSel = K.select({ label: "First element", options: opts, value: S.a, onChange: (v) => { S.a = v; redraw(); } });
    const bSel = K.select({ label: "Second element", options: opts, value: S.b, onChange: (v) => { S.b = v; redraw(); } });
    const swap = K.button("⇄ Swap", () => { [S.a, S.b] = [S.b, S.a]; aSel.set(S.a); bSel.set(S.b); redraw(); K.changed(); });
    const rand = K.button("🎲 Random pair", () => { S.a = SYMS[Math.floor(Math.random() * SYMS.length)]; S.b = SYMS[Math.floor(Math.random() * SYMS.length)]; aSel.set(S.a); bSel.set(S.b); redraw(); K.changed(); });
    const quick = h("div", { class: K.P + "btns" }, [["Na", "Cl"], ["Mg", "Cl"], ["Al", "O"], ["H", "O"], ["C", "O"], ["N", "N"]].map(([x, y]) =>
      K.button(model.compound(x, y).pretty, () => { S.a = x; S.b = y; aSel.set(x); bSel.set(y); redraw(); K.changed(); })));

    K.layout([view.el, note], [K.heading("Elements"), aSel.el, bSel.el, h("div", { class: K.P + "btns" }, swap, rand), K.heading("Examples"), quick, out.el,
      h("p", { class: K.P + "note", text: "Electronegativities are Pauling values. The 0.4 and 1.7 cut-offs are a rough guide, not a law." })]);
    redraw();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Make an **ionic** compound whose ions are in a **2 : 1** ratio.",
      check: (s) => s.type === "ionic" && !!s.ratio && ((s.ratio[0] === 2 && s.ratio[1] === 1) || (s.ratio[0] === 1 && s.ratio[1] === 2)),
      hint: "A 2+ ion with two 1− ions (MgCl₂, CaF₂) or two 1+ ions with a 2− ion (K₂S, Na₂O)." },
    { text: "Make a molecule that contains a **double bond**.",
      check: (s) => s.type === "covalent" && s.buildable && s.bondOrder === 2,
      hint: "Carbon needs 4 bonds and oxygen 2: CO₂ is O=C=O. O₂ works too." },
    { text: "Make a **polar** molecule.",
      check: (s) => s.type === "covalent" && s.buildable && s.polarMolecule,
      hint: "You need polar bonds in a lopsided shape: try H with O (bent water) or N with H (ammonia), or a two-atom molecule like HCl." },
    { text: "Make a molecule with a **triple bond**.",
      check: (s) => s.type === "covalent" && s.buildable && s.bondOrder === 3,
      hint: "Nitrogen has 5 valence electrons and needs 3 more: two N atoms share three pairs." },
    { text: "Find two **different** elements whose bond is **nonpolar covalent** by the rule of thumb.",
      check: (s) => s.type === "covalent" && s.buildable && s.a !== s.b && s.dEN < 0.4,
      hint: "Look for electronegativities within 0.4 of each other: C (2.55) and H (2.20), or P and H." },
  ],

  quiz(r) {
    const out = [];
    const pairs = [["H", "Cl"], ["Na", "F"], ["C", "O"], ["H", "O"], ["Mg", "O"], ["N", "H"], ["C", "H"], ["K", "Cl"], ["S", "O"], ["Al", "Cl"], ["Ca", "O"], ["P", "Cl"], ["Li", "F"], ["C", "Cl"]];
    // 1. ΔEN
    const [a1, b1] = r.pick(pairs), d1 = model.dEN(a1, b1);
    out.push(numP({ q: `The Pauling electronegativity of ${a1} is ${EL[a1].en.toFixed(2)} and of ${b1} is ${EL[b1].en.toFixed(2)}. What is the electronegativity difference $\\Delta EN$?`,
      value: d1, tol: 0.01, hints: ["Subtract the smaller value from the larger one."], steps: [`$\\Delta EN = |${EL[a1].en.toFixed(2)} - ${EL[b1].en.toFixed(2)}| = ${d1.toFixed(2)}$`], data: { a: a1, b: b1 } }));
    // 2. classify
    const [a2, b2] = r.pick(pairs.filter(([x, y]) => x !== a1 || y !== b1)), d2 = model.dEN(a2, b2), cls = model.bondClass(d2);
    out.push(choiceP(r, { q: `Using the rule of thumb (below 0.4, 0.4 to 1.7, above 1.7), what kind of bond forms between ${a2} (EN ${EL[a2].en.toFixed(2)}) and ${b2} (EN ${EL[b2].en.toFixed(2)})?`,
      correct: cls, wrong: ["nonpolar covalent", "polar covalent", "ionic"], hints: ["First work out the difference in electronegativity."],
      steps: [`$\\Delta EN = ${d2.toFixed(2)}$, so the rule of thumb says **${cls}**.`], data: { a: a2, b: b2, dEN: d2 } }));
    // 3. ionic formula by charge balance
    const M = r.pick(["Li", "Na", "K", "Mg", "Ca", "Al"]), X = r.pick(M === "Na" ? ["F", "Cl", "O", "S"] : ["F", "Cl", "O", "S", "N"]); // (no "NaN" strings)
    const q = EL[M].ion, p = -EL[X].ion, [x, y] = model.ionicRatio(q, p);
    const F = (i, j) => model.formulaPretty([[M, i], [X, j]]);
    out.push(choiceP(r, { q: `${M} forms ions with charge ${q > 1 ? q : ""}+ and ${X} forms ions with charge ${p > 1 ? p : ""}−. What is the formula of the ionic compound?`,
      correct: F(x, y), wrong: [F(1, 1), F(y, x), F(x, y + 1), F(x + 1, y), F(1, 2), F(2, 1), F(2, 3)],
      hints: ["The total positive charge must equal the total negative charge."],
      steps: [`${x} × (+${q}) = ${y} × (−${p}) in size: ${x * q} = ${y * p}, so the formula is ${F(x, y)}.`], data: { M, X, q, p, x, y } }));
    // 4. valence electrons
    const e4 = r.pick(SYMS);
    out.push(numP({ q: `How many valence electrons (dots in the Lewis symbol) does an atom of ${EL[e4].name} (${e4}) have?`, value: EL[e4].ve, tol: 0,
      hints: ["For main-group elements, count the column: group 1 has 1, group 2 has 2, groups 13–18 have 3–8."], steps: [`${e4} has ${EL[e4].ve} valence electron${EL[e4].ve > 1 ? "s" : ""}.`], data: { el: e4 } }));
    // 5. shared pairs
    const [a5, b5] = r.pick([["N", "N"], ["O", "O"], ["C", "O"], ["H", "O"], ["N", "H"], ["C", "H"], ["H", "H"], ["C", "S"], ["C", "Cl"]]);
    const c5 = model.compound(a5, b5), sp = model.sharedPairs(c5);
    out.push(numP({ q: `How many shared electron pairs (bonding pairs) are there in one molecule of ${c5.pretty}? Count a double bond as 2 pairs and a triple bond as 3.`,
      value: sp, tol: 0, hints: ["Each atom forms its usual number of bonds: H 1, O and S 2, N 3, C 4, Cl 1."],
      steps: [`${c5.pretty} has ${c5.nTerm} bond${c5.nTerm > 1 ? "s" : ""} of order ${c5.bondOrder}: ${c5.nTerm} × ${c5.bondOrder} = ${sp} shared pairs.`], data: { a: a5, b: b5 } }));
    return out;
  },
};
