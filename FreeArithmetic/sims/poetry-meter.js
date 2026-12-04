// FreeArithmetic simulation: Poetry meter tapper (mark or tap stressed syllables, name the foot and line
// length, count syllables in your own line). Pure at import time (no DOM).

/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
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
  const choices = r.shuffle([correct, ...ds.slice(0, 3)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;user-select:none}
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
${p}sel select,${p}inp{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%;box-sizing:border-box}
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

const SVGNS = "http://www.w3.org/2000/svg";
// h("div", attrs, ...kids); tag "svg:path" makes an SVG element.
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") { if (svg) e.setAttribute("class", v); else e.className = v; }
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
  const K = {
    P, h, nextId,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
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
/* ---- end sim kit ---- */

/* =========================== poetry-meter: data =========================== */
// Lines of verse. syl splits words into syllables with "-"; stress is one digit per syllable (1 = stressed).
// All lines are written for this app except the two marked with a credit (public domain, pre-1900).
const LINES = [
  { text: "The kettle sings beside the sleeping cat.", syl: "The ket-tle sings be-side the sleep-ing cat.", stress: "0101010101" },
  { text: "I walk along the river after rain.", syl: "I walk a-long the riv-er af-ter rain.", stress: "0101010101" },
  { text: "The quiet snow forgets the busy road.", syl: "The qui-et snow for-gets the bus-y road.", stress: "0101010101" },
  { text: "The lantern glows; the night is long.", syl: "The lan-tern glows; the night is long.", stress: "01010101" },
  { text: "A crow upon the fence", syl: "A crow up-on the fence", stress: "010101" },
  { text: "Away we go!", syl: "A-way we go!", stress: "0101" },
  { text: "Silver rivers wander slowly", syl: "Sil-ver riv-ers wan-der slow-ly", stress: "10101010" },
  { text: "Candles flicker, shadows dancing", syl: "Can-dles flick-er, shad-ows danc-ing", stress: "10101010" },
  { text: "Winter wind is calling", syl: "Win-ter wind is call-ing", stress: "101010" },
  { text: "In the hush of the snow on the hill", syl: "In the hush of the snow on the hill", stress: "001001001" },
  { text: "And the boats in the harbor are rocking to sleep", syl: "And the boats in the har-bor are rock-ing to sleep", stress: "001001001001" },
  { text: "Hurrying, scurrying, rabbits are scattering", syl: "Hur-ry-ing, scur-ry-ing, rab-bits are scat-ter-ing", stress: "100100100100" },
  { text: "Glittering, shimmering, beautiful", syl: "Glit-ter-ing, shim-mer-ing, beau-ti-ful", stress: "100100100" },
  { text: "Black ships, cold seas, long nights", syl: "Black ships, cold seas, long nights", stress: "111111" },
  { text: "Shall I compare thee to a summer's day?", syl: "Shall I com-pare thee to a sum-mer's day?", stress: "0101010101", credit: "William Shakespeare, Sonnet 18 (1609)" },
  { text: "Tyger Tyger, burning bright", syl: "Ty-ger Ty-ger, burn-ing bright", stress: "1010101", credit: "William Blake, \"The Tyger\" (1794)" },
];
const FEET = { iamb: "01", trochee: "10", anapest: "001", dactyl: "100", spondee: "11" };
const ADJ = { iamb: "iambic", trochee: "trochaic", anapest: "anapestic", dactyl: "dactylic", spondee: "spondaic" };
const SOUND = { iamb: "da-DUM", trochee: "DUM-da", anapest: "da-da-DUM", dactyl: "DUM-da-da", spondee: "DUM-DUM" };
const LENGTHS = ["", "monometer", "dimeter", "trimeter", "tetrameter", "pentameter", "hexameter", "heptameter", "octameter"];
const WORD_FEET = {
  trochee: ["garden", "happy", "river", "silver", "mountain", "window"],
  iamb: ["today", "believe", "alone", "began", "return", "delight"],
  dactyl: ["beautiful", "elephant", "wonderful", "galaxy"],
  anapest: ["understand", "interrupt", "disappear", "volunteer"],
};

/* =========================== poetry-meter: pure model =========================== */
const syllablesOf = (line) => line.syl.split(/\s+/).flatMap((w) => w.split("-")).filter((x) => /[A-Za-z]/.test(x));
// Name the meter of a 0/1 stress pattern. Exact matches (allowing a trochaic/dactylic line to drop its
// final unstressed syllables, "catalexis") win; otherwise the closest pattern of the same length.
function classify(pattern) {
  const p = String(pattern || "");
  if (!p.length) return { foot: null, feet: 0, exact: false, name: "—" };
  const cands = [];
  for (const [foot, unit] of Object.entries(FEET)) {
    for (let n = 1; n <= 8; n++) {
      const full = unit.repeat(n);
      cands.push({ foot, feet: n, pat: full, cat: false });
      if (foot === "trochee") cands.push({ foot, feet: n, pat: full.slice(0, -1), cat: true });
      if (foot === "dactyl") { cands.push({ foot, feet: n, pat: full.slice(0, -1), cat: true }); cands.push({ foot, feet: n, pat: full.slice(0, -2), cat: true }); }
    }
  }
  const named = (c, exact) => ({ foot: c.foot, feet: c.feet, exact, catalectic: c.cat, name: `${ADJ[c.foot]} ${LENGTHS[c.feet]}${c.cat ? " (last foot shortened)" : ""}` });
  const ex = cands.find((c) => c.pat === p && c.pat.length);
  if (ex) return named(ex, true);
  let best = null, bd = Infinity;
  for (const c of cands) {
    if (c.pat.length !== p.length || c.cat || c.foot === "spondee") continue;
    let d = 0;
    for (let i = 0; i < p.length; i++) if (p[i] !== c.pat[i]) d++;
    if (d < bd) { bd = d; best = c; }
  }
  if (!best) return { foot: null, feet: 0, exact: false, name: "no regular meter" };
  return { ...named(best, false), off: bd, name: `closest to ${ADJ[best.foot]} ${LENGTHS[best.feet]}` };
}
function scoreTaps(expected, marks) {
  let right = 0;
  for (let i = 0; i < expected.length; i++) if (String(marks[i] ? 1 : 0) === expected[i]) right++;
  return { right, total: expected.length, pct: expected.length ? Math.round((100 * right) / expected.length) : 0 };
}
// Rough English syllable counter: counts vowel groups, then adjusts for a silent final -e, -ed and -es
// endings, consonant + "le", and y between vowels. Real English has many exceptions (poem, created, fire...).
function countSyllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return /[aeiouy]/.test(w) ? 1 : 0;
  if (/[^aeiou]les?$/.test(w)) w = w.replace(/les?$/, "ul");       // table, candles: the "-le" is a syllable
  else if (/[^aeiou]e$/.test(w) && !/[aeiou]{2}e$/.test(w)) w = w.slice(0, -1); // silent final e: make, hope
  if (/[^td]ed$/.test(w)) w = w.slice(0, -2);                       // jumped, played: -ed is not a syllable
  else if (/[^aeiouszxh]es$/.test(w) && !/(ch|sh)es$/.test(w)) w = w.slice(0, -2); // makes, hopes (but boxes, wishes)
  w = w.replace(/^y/, "");                                           // yellow: initial y is a consonant
  w = w.replace(/yi/g, "y-i").replace(/iet/g, "i-et");               // hurrying, quiet: two separate vowel sounds
  const groups = w.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 0);
}
function lineSyllables(text) {
  const words = String(text).split(/[\s—-]+/).map((x) => x.replace(/[^A-Za-z']/g, "")).filter((x) => /[A-Za-z]/.test(x));
  const list = words.map((wd) => ({ word: wd, n: countSyllables(wd) }));
  return { words: list, total: list.reduce((s, x) => s + x.n, 0) };
}
const dum = (pattern) => [...pattern].map((c) => (c === "1" ? "DUM" : "da")).join(" ");

export const model = {
  LINES, FEET, ADJ, SOUND, LENGTHS, WORD_FEET, syllablesOf, classify, scoreTaps, countSyllables, lineSyllables, dum,
  meterOf: (k) => classify(LINES[k].stress),
  initialState: () => ({ mode: "toggle", line: 0, marks: new Array(LINES[0].stress.length).fill(0), checked: false, perfect: [], tapPerfect: 0, own: "", ownMarks: [], tempo: 60 }),
  snapshot(S) {
    const L = LINES[S.line], c = classify(L.stress);
    const sc = scoreTaps(L.stress, S.marks);
    const perfectFeet = [...new Set(S.perfect.map((k) => classify(LINES[k].stress).foot))].sort();
    const perfectLengths = [...new Set(S.perfect.map((k) => classify(LINES[k].stress).feet))].sort((a, b) => a - b);
    const own = lineSyllables(S.own || "");
    const ownPat = (S.ownMarks || []).slice(0, own.total).map((x) => (x ? 1 : 0)).join("");
    const oc = own.total && ownPat.length === own.total ? classify(ownPat) : { name: "—", foot: null, feet: 0, exact: false };
    return { mode: S.mode, line: S.line, expected: L.stress, foot: c.foot, feet: c.feet, meter: c.name, marks: S.marks.map((x) => (x ? 1 : 0)),
      checked: !!S.checked, pct: S.checked ? sc.pct : null, right: S.checked ? sc.right : null, perfect: S.perfect.slice(), perfectFeet, perfectLengths, tapPerfect: S.tapPerfect,
      ownText: S.own || "", ownCount: own.total, ownPattern: ownPat, ownMeter: oc.name, ownFoot: oc.foot, ownFeet: oc.feet, ownExact: !!oc.exact, tempo: S.tempo };
  },
  // Score the current marks (pure): records a perfect line, and tap-mode perfect runs.
  check(S, viaTap = false) {
    const L = LINES[S.line], sc = scoreTaps(L.stress, S.marks);
    const perfect = sc.pct === 100 && !S.perfect.includes(S.line) ? [...S.perfect, S.line] : S.perfect.slice();
    return { ...S, checked: true, perfect, tapPerfect: S.tapPerfect + (viaTap && sc.pct === 100 ? 1 : 0) };
  },
};

/* =========================== poetry-meter: sim =========================== */
const ID = "poetry-meter";
export default {
  id: ID,
  title: "Poetry meter tapper",
  area: "ela",
  category: "literature",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🥁",
  desc: "Tap the stressed and unstressed syllables of lines of verse, then name the foot (iamb, trochee, anapest, dactyl, spondee) and the line length.",
  topics: ["poetry", "meter", "rhythm", "stressed syllables", "iambic pentameter", "iamb", "trochee", "anapest", "dactyl", "spondee", "scansion", "syllables", "poetic devices"],
  lesson: `# Rhythm in poetry
Spoken English has a beat: some syllables are **stressed** (said louder and longer) and some are **unstressed**. Say *to-DAY* and *GAR-den*: the stress falls in different places. **Meter** is a regular pattern of stresses in a line of verse. Marking the stresses is called **scansion**.

The repeating unit is a **foot**:
- **iamb**: da-DUM (*a-WAY*)
- **trochee**: DUM-da (*GAR-den*)
- **anapest**: da-da-DUM (*un-der-STAND*)
- **dactyl**: DUM-da-da (*BEAU-ti-ful*)
- **spondee**: DUM-DUM (*BLACK SHIPS*)

The number of feet gives the **line length**: monometer (1), dimeter (2), trimeter (3), tetrameter (4), **pentameter** (5), hexameter (6). So five iambs in a row, *da-DUM da-DUM da-DUM da-DUM da-DUM*, is **iambic pentameter**, the meter of many plays and sonnets. Trochaic lines often drop their last unstressed syllable.

# What to try
Read the line aloud, a little over-dramatically. In **Mark syllables**, tap each syllable that sounds stressed, then **Check**. In **Tap in time**, a beat moves across the syllables: press **TAP** (or the space bar) on every stressed one. In **Write your own**, type a line: the lab estimates its syllables with a simple rule (it can miscount words like *poem* or *fire*), and you mark the stresses to see what meter you wrote. Real poems vary the pattern now and then for effect, so meter is a guide, not a cage.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-line{font-size:1.25em;line-height:1.4;font-weight:600}
.sim-${ID}-credit{font-size:.85em;color:var(--muted)}
.sim-${ID}-syls{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:flex-end}
.sim-${ID}-word{display:flex;gap:3px}
.sim-${ID}-syl{min-width:46px;min-height:58px;border:2px solid var(--line);border-radius:10px;background:var(--panel);color:var(--text);font:600 1em system-ui,sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px 6px}
.sim-${ID}-syl b{font-size:1.2em;line-height:1}
.sim-${ID}-syl[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-syl.now{box-shadow:0 0 0 4px #f59e0b}
.sim-${ID}-syl.ok{border-color:#16a34a;border-width:3px}.sim-${ID}-syl.bad{border-color:#dc2626;border-width:3px;border-style:dashed}
.sim-${ID}-tap{min-height:72px;font-size:1.3em;font-weight:800;border-radius:16px;padding:10px 28px}
.sim-${ID}-res{line-height:1.5}
.sim-${ID}-res b{color:var(--accent)}
`;
    const K = makeKit(ID, root, ctx, extra);
    let S = model.initialState();
    let timer = 0, beat = -1, audio = null;
    const resetMarks = () => { S = { ...S, marks: new Array(LINES[S.line].stress.length).fill(0), checked: false }; };

    const modeSel = K.select({ label: "Mode", options: [["toggle", "Mark syllables"], ["tap", "Tap in time"], ["own", "Write your own"]], value: S.mode, onChange: (v) => { stopBeat(); S = { ...S, mode: v }; resetMarks(); render(); } });
    const lineSel = K.select({ label: "Line", options: LINES.map((L, k) => [String(k), `${k + 1}. ${L.text.length > 34 ? L.text.slice(0, 33) + "…" : L.text}`]), value: "0", onChange: (v) => { stopBeat(); S = { ...S, line: Number(v) }; resetMarks(); render(); } });
    const tempoS = K.slider({ label: "Beat speed", min: 40, max: 120, step: 5, value: S.tempo, fmt: (v) => `${v} beats per minute`, onInput: (v) => { S = { ...S, tempo: v }; } });
    const tickTog = K.toggle({ label: "Tick sound", checked: false });
    const lineEl = h("div", { class: K.P + "line" });
    const creditEl = h("div", { class: K.P + "credit" });
    const syls = h("div", { class: K.P + "syls", role: "group", "aria-label": "Syllables: press the stressed ones" });
    const ownIn = h("input", { type: "text", class: K.P + "inp", maxlength: "120", "aria-label": "Write your own line of verse", placeholder: "Type a line of verse…", style: "width:100%" });
    ownIn.addEventListener("input", () => { S = { ...S, own: ownIn.value, ownMarks: [] }; render(); K.changed(); });
    const ownWrap = h("div", null, ownIn);
    const checkB = K.button("Check", () => { S = model.check(S, false); render(); K.changed(); });
    const clearB = K.button("Clear marks", () => { if (S.mode === "own") S = { ...S, ownMarks: [] }; else resetMarks(); render(); K.changed(); });
    const answerB = K.button("Show the pattern", () => { S = { ...S, marks: [...LINES[S.line].stress].map(Number), checked: false }; render(); K.changed(); });
    const nextB = K.button("Next line", () => { stopBeat(); S = { ...S, line: (S.line + 1) % LINES.length }; lineSel.set(String(S.line)); resetMarks(); render(); K.changed(); });
    const startB = K.button("▶ Start the beat", () => (timer ? stopBeat() : startBeat()));
    const tapB = h("button", { type: "button", class: `${K.P}btn ${K.P}tap`, "aria-label": "Tap on a stressed syllable (or press the space bar)" }, "TAP");
    const res = h("div", { class: K.P + "res", "aria-live": "polite" });
    const out = K.readouts([["pct", "Last score"], ["perf", "Perfect lines"], ["feet", "Feet mastered"]]);

    function tick(strong) {
      if (!tickTog.get() || (ctx && ctx.soundOn && !ctx.soundOn())) return;
      try {
        const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return;
        if (!audio) audio = new AC();
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = strong ? 880 : 520; g.gain.value = 0.06;
        o.connect(g); g.connect(audio.destination);
        const t = audio.currentTime; g.gain.setTargetAtTime(0.0001, t + 0.03, 0.02); o.start(t); o.stop(t + 0.12);
      } catch (e) { /* sound is optional */ }
    }
    function startBeat() {
      resetMarks(); beat = -1;
      startB.textContent = "■ Stop";
      const ms = 60000 / S.tempo;
      const step = () => {
        beat++;
        if (beat >= LINES[S.line].stress.length) { stopBeat(); S = model.check(S, true); render(); K.changed(); return; }
        tick(false); render();
      };
      timer = setInterval(step, ms);
      step();
      try { tapB.focus({ preventScroll: true }); } catch (e) { /* ok */ }
    }
    function stopBeat() { if (timer) clearInterval(timer); timer = 0; beat = -1; startB.textContent = "▶ Start the beat"; }
    function tap() {
      if (!timer || beat < 0) return;
      const m = S.marks.slice(); m[beat] = 1; S = { ...S, marks: m }; tick(true); render();
    }
    K.on(tapB, "pointerdown", (e) => { e.preventDefault(); tap(); });
    K.on(tapB, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) tap(); } });
    K.cleanup(() => { stopBeat(); try { if (audio && audio.close) Promise.resolve(audio.close()).catch(() => {}); } catch (e) { /* ok */ } audio = null; });

    function sylButton(label, pressed, onClick, cls = "") {
      return h("button", { type: "button", class: `${K.P}syl ${cls}`, "aria-pressed": String(!!pressed), "aria-label": `${label}: ${pressed ? "stressed" : "unstressed"}`, onclick: onClick }, h("span", { text: label }), h("b", { text: pressed ? "/" : "˘" }));
    }
    function render() {
      const own = S.mode === "own", L = LINES[S.line];
      lineSel.el.style.display = own ? "none" : "";
      ownWrap.style.display = own ? "" : "none";
      tempoS.el.style.display = tickTog.el.style.display = S.mode === "tap" ? "" : "none";
      startB.style.display = tapB.style.display = S.mode === "tap" ? "" : "none";
      checkB.style.display = answerB.style.display = S.mode === "toggle" ? "" : "none";
      nextB.style.display = own ? "none" : "";
      const kids = [];
      if (!own) {
        lineEl.textContent = L.text;
        creditEl.textContent = L.credit ? "— " + L.credit + " (public domain)" : "Original line written for this lab";
        let k = 0;
        for (const word of L.syl.split(/\s+/)) {
          const parts = word.split("-").filter((x) => /[A-Za-z]/.test(x));
          kids.push(h("span", { class: K.P + "word" }, parts.map((sy) => {
            const idx = k++;
            const mark = !!S.marks[idx];
            let cls = idx === beat ? "now" : "";
            if (S.checked) cls += String(mark ? 1 : 0) === L.stress[idx] ? " ok" : " bad";
            return sylButton(sy.replace(/[^A-Za-z']/g, ""), mark, () => {
              if (S.mode === "tap") return;
              const m = S.marks.slice(); m[idx] = m[idx] ? 0 : 1; S = { ...S, marks: m, checked: false }; render(); K.changed();
            }, cls);
          })));
        }
      } else {
        lineEl.textContent = S.own ? "" : "Write a line, then mark its stresses.";
        creditEl.textContent = "";
        const info = lineSyllables(S.own);
        let k = 0;
        for (const w of info.words) {
          kids.push(h("span", { class: K.P + "word", title: `${w.word}: ${w.n} syllable${w.n === 1 ? "" : "s"} (estimate)` },
            Array.from({ length: w.n }, (_, j) => { const idx = k++; const on = !!(S.ownMarks || [])[idx];
              return sylButton(j === 0 ? w.word : "·", on, () => { const m = (S.ownMarks || []).slice(); while (m.length < info.total) m.push(0); m[idx] = m[idx] ? 0 : 1; S = { ...S, ownMarks: m }; render(); K.changed(); }); })));
        }
      }
      syls.replaceChildren(...kids);
      const st = model.snapshot(S);
      const r = [];
      if (own) {
        r.push(h("div", null, `Estimated syllables: `, h("b", { text: String(st.ownCount) }), st.ownCount ? ` (${lineSyllables(S.own).words.map((w) => `${w.word} ${w.n}`).join(", ")})` : ""));
        r.push(h("div", null, "Your stress pattern: ", h("b", { text: st.ownPattern ? dum(st.ownPattern) : "—" }), " → ", h("b", { text: st.ownMeter })));
        r.push(h("p", { class: K.P + "note", text: "The counter uses a simple rule (vowel groups, silent e, -ed and -es endings), so it can be off by one for some words. Each word shows one button per estimated syllable." }));
      } else if (st.checked) {
        const mine = classify(st.marks.join(""));
        r.push(h("div", null, `Score: `, h("b", { text: `${st.right} of ${st.expected.length} syllables (${st.pct}%)` })));
        r.push(h("div", null, "Expected: ", h("b", { text: dum(st.expected) }), " → ", h("b", { text: st.meter })));
        r.push(h("div", null, `Your marks: ${dum(st.marks.join(""))} → ${mine.name}`));
        r.push(h("div", { class: K.P + "note", text: `One ${st.foot} sounds like ${SOUND[st.foot]}. ${st.pct === 100 ? "Perfect!" : "Say the line aloud again and listen for the louder syllables."}` }));
      } else r.push(h("p", { class: K.P + "note", text: S.mode === "tap" ? "Press Start, then TAP (or the space bar) whenever the highlighted syllable is stressed." : "Tap the syllables that are stressed (/), then press Check." }));
      res.replaceChildren(...r);
      out.set("pct", st.pct == null ? "—" : st.pct + "%");
      out.set("perf", `${st.perfect.length} of ${LINES.length}`);
      out.set("feet", st.perfectFeet.length ? st.perfectFeet.join(", ") : "none yet");
    }

    K.layout(
      [lineEl, creditEl, ownWrap, syls, h("div", { class: K.P + "btns" }, checkB, clearB, answerB, nextB, startB), tapB, res],
      [K.heading("Practice"), modeSel.el, lineSel.el, tempoS.el, tickTog.el, out.el,
        h("p", { class: K.P + "note", text: "˘ = unstressed, / = stressed. Reading aloud helps: stressed syllables are louder, longer and a little higher." })]
    );
    render();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Mark an **iambic** line perfectly and press Check.", check: (s) => (s.perfectFeet || []).includes("iamb"), hint: "Line 1 is iambic: da-DUM da-DUM… *the KET-tle SINGS…*" },
    { text: "Score **100%** on lines that use **three different feet**.", check: (s) => (s.perfectFeet || []).length >= 3, hint: "Try a trochaic line (*SIL-ver RIV-ers…*) and an anapestic one (*in the HUSH of the SNOW…*)." },
    { text: "Get a whole line right using **Tap in time**.", check: (s) => s.tapPerfect >= 1, hint: "Slow the beat right down, and choose a short line such as *Winter wind is calling*." },
    { text: "Perfectly mark a line of **pentameter** (five feet).", check: (s) => (s.perfectLengths || []).includes(5), hint: "Pentameter lines have 10 syllables when the feet are iambs, like the kettle and river lines." },
    { text: "In **Write your own**, write a line the counter reads as **10 syllables** and mark it as **iambic pentameter**.", check: (s) => s.ownCount === 10 && s.ownFoot === "iamb" && s.ownFeet === 5 && s.ownExact, hint: "Mark every second syllable: ˘ / ˘ / ˘ / ˘ / ˘ /. Try something like *I like to read beside the window light*." },
  ],

  quiz(r) {
    const out = [];
    const feetNames = Object.keys(FEET);
    // 1. name the foot from its sound
    const f1 = r.pick(feetNames), n1 = r.int(2, 4);
    out.push(choiceP(r, { q: `Which foot repeats in this rhythm? **${(SOUND[f1] + " ").repeat(n1).trim()}**`, correct: f1, wrong: r.shuffle(feetNames.filter((x) => x !== f1)),
      hints: ["DUM is a stressed syllable, da is unstressed.", "Iamb da-DUM, trochee DUM-da, anapest da-da-DUM, dactyl DUM-da-da, spondee DUM-DUM."], steps: [`Each repeat is ${SOUND[f1]}, which is a ${f1}.`], data: { foot: f1, n: n1 } }));
    // 2. line length name
    const f2 = r.pick(["iamb", "trochee", "anapest", "dactyl"]), n2 = r.int(2, 6);
    out.push(choiceP(r, { q: `A line made of **${n2}** ${f2}s is called ${ADJ[f2]} ___.`, correct: LENGTHS[n2], wrong: r.shuffle(LENGTHS.slice(1, 7).filter((x) => x !== LENGTHS[n2])),
      hints: ["di = 2, tri = 3, tetra = 4, penta = 5, hexa = 6."], steps: [`${n2} feet → ${LENGTHS[n2]}, so the line is ${ADJ[f2]} ${LENGTHS[n2]}.`], data: { foot: f2, n: n2 } }));
    // 3. scan a line shown with stresses in capitals
    const k = r.int(0, LINES.length - 1), L = LINES[k], c = classify(L.stress);
    const sylls = syllablesOf(L);
    const shown = L.syl.split(/\s+/).map((w) => w.split("-")).reduce((acc, parts) => { acc.words.push(parts.map((p) => { const i = acc.i++; return L.stress[i] === "1" ? p.toUpperCase() : p.toLowerCase(); }).join("-")); return acc; }, { i: 0, words: [] }).words.join(" ");
    const correct = `${ADJ[c.foot]} ${LENGTHS[c.feet]}`;
    const wrong = r.shuffle([`${ADJ[c.foot === "iamb" ? "trochee" : "iamb"]} ${LENGTHS[c.feet]}`, `${ADJ[c.foot]} ${LENGTHS[c.feet === 5 ? 4 : c.feet + 1]}`, `${ADJ[c.foot === "dactyl" ? "anapest" : "dactyl"]} ${LENGTHS[Math.max(1, c.feet - 1)]}`, `${ADJ.spondee} ${LENGTHS[c.feet]}`]);
    out.push(choiceP(r, { q: `Stressed syllables are in CAPITALS. What is the meter of this line?\n${shown}`, correct, wrong,
      hints: ["Find the repeating unit of stressed and unstressed syllables.", "Then count how many times it repeats."],
      steps: [`Pattern: ${dum(L.stress)} (${sylls.length} syllables).`, `That is ${c.feet} ${c.foot}${c.feet > 1 ? "s" : ""}${c.catalectic ? " with the last one shortened" : ""}: ${correct}.`], data: { line: k } }));
    // 4. count syllables in a full line of a meter
    const f4 = r.pick(["iamb", "trochee", "anapest", "dactyl"]), n4 = r.int(2, 5);
    out.push(numP({ q: `How many syllables are in a full line of **${ADJ[f4]} ${LENGTHS[n4]}** (no syllables dropped)?`, value: FEET[f4].length * n4,
      hints: [`One ${f4} has ${FEET[f4].length} syllables (${SOUND[f4]}).`, `${LENGTHS[n4]} means ${n4} feet.`], steps: [`$${FEET[f4].length} \\times ${n4} = ${FEET[f4].length * n4}$ syllables.`], data: { foot: f4, n: n4 } }));
    // 5. which word is a given foot
    const f5 = r.pick(Object.keys(WORD_FEET)), w5 = r.pick(WORD_FEET[f5]);
    const wrong5 = r.shuffle(Object.keys(WORD_FEET).filter((x) => x !== f5).map((x) => r.pick(WORD_FEET[x])));
    out.push(choiceP(r, { q: `Which word on its own is ${/^[aeiou]/.test(f5) ? "an" : "a"} **${f5}** (${SOUND[f5]})?`, correct: w5, wrong: wrong5,
      hints: ["Say each word aloud and listen for the loudest syllable.", `A ${f5} sounds like ${SOUND[f5]}.`], steps: [`"${w5}" is said ${SOUND[f5]}, a ${f5}.`], data: { foot: f5, word: w5 } }));
    return out;
  },
};
