// FreeArithmetic simulation: Bits and bytes (toggle 8 bit lamps, read the byte as decimal, hex and an ASCII
// character, count up in binary, hit target numbers, and add two bytes with carries and overflow).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng } from "../engine/rng.js";

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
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

/* ---------- model (pure) ---------- */
const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];
const clampByte = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
export const model = {
  PLACES, clampByte,
  fromBits: (bits) => bits.reduce((v, b, i) => v + (b ? PLACES[i] : 0), 0),
  toBits: (n) => PLACES.map((p) => (Math.floor(n / p) % 2 === 1 ? 1 : 0)),
  bin: (n, width = 8) => n.toString(2).padStart(width, "0"),
  hex: (n) => n.toString(16).toUpperCase().padStart(2, "0"),
  // ASCII: codes 32-126 are printable characters (32 is a space); 0-31 and 127 are control codes; 128-255 are outside standard 7-bit ASCII
  ascii(n) {
    if (n === 32) return { printable: true, char: " ", label: "a space" };
    if (n > 32 && n < 127) return { printable: true, char: String.fromCharCode(n), label: `"${String.fromCharCode(n)}"` };
    if (n < 32 || n === 127) return { printable: false, char: "", label: "a control code (not a visible character)" };
    return { printable: false, char: "", label: "outside standard ASCII (0 to 127)" };
  },
  // column addition from the ones column (right) to the 128s column (left)
  add(a, b) {
    const A = model.toBits(a).reverse(), Bb = model.toBits(b).reverse(), sumBits = [], carryIn = [0];
    let c = 0;
    for (let i = 0; i < 8; i++) { const t = A[i] + Bb[i] + c; sumBits.push(t % 2); c = t >= 2 ? 1 : 0; carryIn.push(c); }
    const sum = a + b;
    return { sum, kept: sum % 256, overflow: sum > 255, carryOut: c, sumBits: sumBits.reverse(), carries: carryIn.slice(1).reverse(), carryCount: carryIn.slice(1).filter((x) => x).length };
  },
  initialState: () => ({ value: 0, target: 37, targetsHit: 0, credited: false, wraps: 0, a: 12, b: 3, maxCarries: 0, addOverflowSeen: false, seed: 1 }),
  credit(s) { return s.value === s.target && !s.credited ? { ...s, targetsHit: s.targetsHit + 1, credited: true } : s; },
  toggle(s, i) { const bits = model.toBits(s.value); bits[i] = bits[i] ? 0 : 1; return model.credit({ ...s, value: model.fromBits(bits) }); },
  setValue: (s, n) => model.credit({ ...s, value: clampByte(n) }),
  // count by d; going past 255 wraps to 0 (an 8-bit overflow) and going below 0 wraps to 255
  inc(s, d = 1) {
    const raw = s.value + d, wrapped = raw > 255 || raw < 0;
    return model.credit({ ...s, value: ((raw % 256) + 256) % 256, wraps: s.wraps + (raw > 255 ? 1 : 0), lastWrap: wrapped });
  },
  newTarget(s, seed) {
    const r = makeRng(seed); let t = r.int(1, 255);
    if (t === s.value) t = (t % 255) + 1;
    return { ...s, target: t, credited: false, seed };
  },
  setAdd(s, a, b) {
    a = clampByte(a); b = clampByte(b);
    const res = model.add(a, b);
    return { ...s, a, b, maxCarries: Math.max(s.maxCarries, res.carryCount), addOverflowSeen: s.addOverflowSeen || res.overflow };
  },
  snapshot(s) {
    const res = model.add(s.a, s.b), ch = model.ascii(s.value);
    return { value: s.value, bits: model.toBits(s.value), binary: model.bin(s.value), hex: model.hex(s.value), char: ch.char, printable: ch.printable,
      target: s.target, targetsHit: s.targetsHit, wraps: s.wraps, a: s.a, b: s.b, sum: res.sum, kept: res.kept, overflow: res.overflow,
      carryCount: res.carryCount, maxCarries: s.maxCarries, addOverflowSeen: s.addOverflowSeen };
  },
};

/* ---------- view ---------- */
const ID = "binary-lab";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-lamps{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;max-width:640px}
.sim-${ID}-lamp{display:grid;justify-items:center;gap:2px;padding:6px 0;border-radius:10px;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;font:inherit;min-width:0}
.sim-${ID}-lamp .bulb{width:min(34px,8vw);height:min(34px,8vw);border-radius:50%;background:var(--panel-2);border:2px solid var(--line)}
.sim-${ID}-lamp[aria-pressed="true"] .bulb{background:#facc15;border-color:#ca8a04;box-shadow:0 0 12px #facc15}
.sim-${ID}-lamp b{font-size:1.2em}
.sim-${ID}-lamp small{color:var(--muted);font-size:.75em}
.sim-${ID}-read{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.sim-${ID}-read div{background:var(--panel-2);border-radius:10px;padding:8px;text-align:center}
.sim-${ID}-read b{display:block;font-size:1.5em;color:var(--accent);word-break:break-all}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-sum{display:grid;grid-template-columns:auto repeat(9,minmax(0,28px));gap:2px 4px;font:700 1.05em ui-monospace,monospace;justify-content:start;align-items:center;text-align:center}
.sim-${ID}-sum .lab{text-align:right;font:600 .85em system-ui,sans-serif;color:var(--muted);padding-right:4px}
.sim-${ID}-sum .c{color:#ef4444;font-size:.8em}
.sim-${ID}-sum .rule{grid-column:1/-1;border-top:2px solid var(--text)}
.sim-${ID}-sum .of{color:#ef4444}
.sim-${ID}-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const reduced = !!ctx.reducedMotion;
  let s = model.initialState(), timer = 0;
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite" });
  const say = (t) => { live.textContent = t; };
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const stop = () => { if (timer) clearInterval(timer); timer = 0; };
  const lamps = PLACES.map((p, i) => h("button", { class: `sim-${ID}-lamp`, type: "button", "aria-pressed": "false", onclick: () => {
    const before = s.targetsHit; s = model.toggle(s, i); changed();
    say(`${p} ${model.toBits(s.value)[i] ? "on" : "off"}. Value ${s.value}.${s.targetsHit > before ? " Target made!" : ""}`);
  } }, h("span", { class: "bulb", "aria-hidden": "true" }), h("b", {}, "0"), h("small", {}, String(p))));
  const read = h("div", { class: `sim-${ID}-read` });
  const targetEl = h("div", {});
  const countBtn = B(reduced ? "Count +1" : "▶ Count up", () => {
    if (reduced) { tick(); return; }
    if (timer) { stop(); draw(); return; }
    timer = setInterval(tick, 600); draw();
  }, null, "btn sm primary");
  function tick() {
    const before = s.targetsHit; s = model.inc(s, 1); changed();
    if (s.lastWrap) say("Overflow! 255 plus 1 needs a ninth bit, so the 8 lamps wrap around to 0.");
    else if (s.targetsHit > before) say(`Target ${s.target} made!`);
    else if (reduced || !timer) say(`Value ${s.value}, binary ${model.bin(s.value)}.`);
  }
  const msg = h("div", { class: "small" });
  const numIn = (label, val, fn) => { const e = h("input", { class: "input sm", type: "number", min: 0, max: 255, step: 1, value: val, "aria-label": label, style: "width:6em" }); e.addEventListener("input", () => { if (e.value !== "") fn(+e.value); }); return e; };
  const aIn = numIn("First number A (0 to 255)", s.a, (v) => { s = model.setAdd(s, v, s.b); changed(); announceAdd(); });
  const bIn = numIn("Second number B (0 to 255)", s.b, (v) => { s = model.setAdd(s, s.a, v); changed(); announceAdd(); });
  const sumGrid = h("div", { class: `sim-${ID}-sum`, role: "table", "aria-label": "Column addition" });
  const addMsg = h("div", {});
  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: "small muted" }, "Each lamp is one bit. Turn lamps on (1) and off (0); the number under each lamp is its place value."),
    h("div", { class: `sim-${ID}-lamps`, role: "group", "aria-label": "Eight bit lamps, 128 on the left to 1 on the right" }, lamps),
    read,
    h("div", { class: `sim-${ID}-row` }, B("All off", () => { stop(); s = model.setValue(s, 0); changed(); say("All lamps off: 0."); }), B("−1", () => { s = model.inc(s, -1); changed(); say(`Value ${s.value}.`); }, "Subtract one"),
      B("+1", () => { tick(); }, "Add one"), countBtn),
    h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Target"), targetEl, h("div", { class: `sim-${ID}-row` }, B("New target", () => { s = model.newTarget(s, (Math.random() * 1e9) >>> 0); changed(); say(`New target: make ${s.target}.`); }))),
    msg,
    h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Add two bytes"),
      h("div", { class: `sim-${ID}-row` }, h("label", {}, "A ", aIn), h("label", {}, "B ", bIn),
        B("Random pair", () => { const r = makeRng((Math.random() * 1e9) >>> 0); s = model.setAdd(s, r.int(0, 255), r.int(0, 255)); aIn.value = s.a; bIn.value = s.b; changed(); announceAdd(); })),
      sumGrid, addMsg),
    live));

  function announceAdd() { const d = model.snapshot(s); say(`${d.a} plus ${d.b} is ${d.sum}${d.overflow ? `, which overflows 8 bits; the byte keeps ${d.kept}` : ""}. ${d.carryCount} carries.`); }
  function draw() {
    const d = model.snapshot(s);
    lamps.forEach((el, i) => { el.setAttribute("aria-pressed", String(!!d.bits[i])); el.setAttribute("aria-label", `Bit with place value ${PLACES[i]}: ${d.bits[i] ? "on" : "off"}`); el.querySelector("b").textContent = String(d.bits[i]); });
    const ch = model.ascii(d.value);
    read.replaceChildren(h("div", {}, h("b", {}, d.value), "decimal"), h("div", {}, h("b", {}, d.binary), "binary"), h("div", {}, h("b", {}, "0x" + d.hex), "hexadecimal"),
      h("div", {}, h("b", {}, ch.printable ? (d.value === 32 ? "␠" : ch.char) : "—"), ch.printable ? `ASCII character${d.value === 32 ? " (space)" : ""}` : ch.label));
    const on = PLACES.filter((p, i) => d.bits[i]);
    msg.textContent = on.length ? `${on.join(" + ")} = ${d.value}. Hex splits the byte into two groups of 4 bits: ${d.binary.slice(0, 4)} = ${d.hex[0]} and ${d.binary.slice(4)} = ${d.hex[1]}.` : "All lamps are off, so the value is 0.";
    targetEl.replaceChildren(h("span", {}, `Make ${d.target} using the lamps. `), d.value === d.target ? h("b", { style: "color:#10b981" }, "Made it! ") : h("span", { class: "small muted" }, `(now ${d.value})`), h("span", { class: "small muted" }, ` Targets made: ${d.targetsHit}.`));
    countBtn.textContent = reduced ? "Count +1" : timer ? "⏸ Stop counting" : "▶ Count up";
    // column addition
    const res = model.add(d.a, d.b), A = model.bin(d.a).split(""), Bb = model.bin(d.b).split("");
    const cell = (t, cls) => h("span", { class: cls || "", role: "cell" }, t);
    const rowEl = (lab, cells) => [cell(lab, "lab"), ...cells];
    sumGrid.replaceChildren(
      ...rowEl("carry", [cell(res.carryOut ? "1" : "", "c of"), ...res.carries.map((c, i) => cell(i < 7 && res.carries[i + 1] ? "1" : "", "c"))]),
      ...rowEl(`A = ${d.a}`, [cell(""), ...A.map((x) => cell(x))]),
      ...rowEl(`+ B = ${d.b}`, [cell(""), ...Bb.map((x) => cell(x))]),
      h("span", { class: "rule", "aria-hidden": "true" }),
      ...rowEl(`= ${d.sum}`, [cell(res.carryOut ? "1" : "", "of"), ...res.sumBits.map((x) => cell(String(x)))]));
    addMsg.textContent = res.overflow ? `${d.a} + ${d.b} = ${d.sum}, more than 255, so the answer needs a 9th bit (red). A computer that keeps only 8 bits drops it and stores ${d.kept}: this is called overflow.`
      : `${d.a} + ${d.b} = ${d.sum}. Carries: ${res.carryCount}. In binary 1 + 1 = 10, so you write 0 and carry 1 to the next column.`;
  }
  draw();
  return { destroy() { stop(); root.replaceChildren(); }, state: () => model.snapshot(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const n = r.int(5, 255), b = model.bin(n), on = PLACES.filter((p, i) => model.toBits(n)[i]);
    out.push({ q: `What is the binary byte ${b} in decimal?`, a: { kind: "num", value: n },
      hints: ["The place values from left to right are 128, 64, 32, 16, 8, 4, 2, 1.", "Add the place values where there is a 1."],
      steps: [`$${on.join(" + ")} = ${n}$`], data: { n, binary: b } });
  }
  {
    const n = r.int(3, 200), b = model.bin(n), short = n.toString(2);
    out.push({ q: `Write ${n} as an 8-bit binary number.`, a: { kind: "text", accept: [b, short], spell: true, display: b }, keypad: "text",
      hints: ["Start at 128 and work right: if the place value fits into what is left, write 1 and subtract it.", "Otherwise write 0 and move to the next place value."],
      steps: [`${PLACES.filter((p, i) => model.toBits(n)[i]).join(" + ")} = ${n}`, `So ${n} = ${b}.`], data: { n } });
  }
  {
    const n = r.int(16, 255), hx = model.hex(n), b = model.bin(n);
    out.push({ q: `What is ${n} in hexadecimal (base 16)? Use the digits 0-9 and A-F.`, a: { kind: "text", accept: [hx, "0x" + hx], spell: true, display: hx }, keypad: "text",
      hints: ["Split the byte into two groups of 4 bits; each group is one hex digit.", `In binary, ${n} is ${b}.`],
      steps: [`${b.slice(0, 4)} = ${parseInt(b.slice(0, 4), 2)} = ${hx[0]} and ${b.slice(4)} = ${parseInt(b.slice(4), 2)} = ${hx[1]}.`, `${n} = 0x${hx}.`], data: { n } });
  }
  {
    const upper = r.chance(0.5), k = r.int(0, 25), code = (upper ? 65 : 97) + k, ch = String.fromCharCode(code);
    const wrongs = [String.fromCharCode(code + 1 > (upper ? 90 : 122) ? code - 2 : code + 1), String.fromCharCode(upper ? code + 32 : code - 32), String.fromCharCode(code - 1 < (upper ? 65 : 97) ? code + 2 : code - 1)];
    out.push(mc(r, `In ASCII, capital A is 65 and lowercase a is 97. Which character has the code ${code}?`, ch, wrongs,
      [`Count from ${upper ? "A = 65" : "a = 97"}.`, "Lowercase letters are exactly 32 more than the matching capitals."], [`${code} − ${upper ? 65 : 97} = ${k}, so it is ${k} letters after ${upper ? "A" : "a"}: ${ch}.`], { code }));
  }
  {
    const a = r.int(130, 250), b = r.int(260 - a, 255), sum = a + b;
    out.push({ q: `A computer adds ${a} + ${b} but keeps only 8 bits (0 to 255). What value is stored?`, a: { kind: "num", value: sum - 256 },
      hints: [`${a} + ${b} = ${sum}, which is more than 255.`, "The 9th bit (worth 256) is dropped, so subtract 256."],
      steps: [`$${a} + ${b} = ${sum}$`, `Overflow: $${sum} - 256 = ${sum - 256}$`], data: { a, b } });
  }
  return out;
}

export default {
  id: ID, title: "Bits and bytes", area: "cs", category: "data",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10"], icon: "💡",
  desc: "Switch 8 bit lamps to build a byte and read it as decimal, hexadecimal and an ASCII letter; count in binary, hit target numbers and add bytes with carries and overflow.",
  topics: ["binary", "binary numbers", "bits and bytes", "place value", "base 2", "hexadecimal", "ascii", "character encoding", "binary addition", "overflow", "data representation", "number systems"],
  lesson: `# Computers count with switches
A computer stores everything as **bits**: tiny switches that are either off (0) or on (1). Eight bits make a **byte**. Each lamp in this lab is one bit, and each has a **place value** that doubles from right to left: 1, 2, 4, 8, 16, 32, 64, 128.

# Reading a byte
Add the place values of the lamps that are on. 00100101 has 32, 4 and 1 switched on, so it means $32 + 4 + 1 = 37$. With all eight on you get $255$, the biggest number one byte can hold. Counting from 0 to 255 gives 256 different patterns.

# Hexadecimal and ASCII
Programmers often write bytes in **hexadecimal** (base 16), using 0-9 and A-F. Each hex digit stands for 4 bits, so a byte is always two hex digits: 37 = 0010 0101 = 0x25. Text is stored as numbers too: in the **ASCII** code, 65 is "A", 97 is "a" and 32 is a space.

# Adding in binary
Add column by column from the right. $0 + 0 = 0$, $0 + 1 = 1$, and $1 + 1 = 10$ in binary: write 0 and **carry** 1 to the next column. If the answer is bigger than 255 it needs a ninth bit. When a computer keeps only 8 bits, that extra bit is lost and the result wraps around: this is called **overflow**.`,
  mount,
  challenges: [
    { text: "Make the **target number** with the lamps.", check: (s) => s.targetsHit >= 1, hint: "Start with the biggest place value that fits, then fill in the rest. 37 = 32 + 4 + 1." },
    { text: "Make the byte for the capital letter **A**.", check: (s) => s.value === 65, hint: "In ASCII, A is 65 = 64 + 1." },
    { text: "Turn on all eight lamps. What is the biggest byte?", check: (s) => s.value === 255, hint: "128 + 64 + 32 + 16 + 8 + 4 + 2 + 1." },
    { text: "Add two numbers that make **3 or more carries**.", check: (s) => s.maxCarries >= 3, hint: "Try numbers whose binary forms both have 1s in the same columns, like 7 + 7." },
    { text: "Cause an **overflow**: add past 255 or count up past 255.", check: (s) => s.addOverflowSeen === true || s.wraps >= 1, hint: "Try 200 + 100 in the adder, or turn all lamps on and press +1." },
  ],
  quiz,
};
