// FreeArithmetic simulation: Clock lab (geared analogue clock, digital readout, elapsed time).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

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

/* ---------- model (pure) ----------
   Time is stored as minutes after midnight, 0..1439. Angles are degrees clockwise from 12. */
const DAY = 1440;
const mod = (x, m) => ((x % m) + m) % m;
export const model = {
  norm: (t) => mod(Math.round(t), DAY),
  to12(t) { t = mod(t, DAY); const H = Math.floor(t / 60), m = t % 60; return { h: H % 12 === 0 ? 12 : H % 12, m, ampm: H < 12 ? "AM" : "PM" }; },
  from12(h, m, ampm = "AM") { const H = (h % 12) + (ampm === "PM" ? 12 : 0); return H * 60 + m; },
  // hand angles for a time (hour hand moves 0.5 degree per minute, minute hand 6 degrees per minute)
  angles(h, m) { return { hour: mod((h % 12) * 30 + m * 0.5, 360), minute: mod(m * 6, 360) }; },
  // smallest angle between the hands
  between(h, m) { const a = model.angles(h, m); const d = Math.abs(a.hour - a.minute); return Math.min(d, 360 - d); },
  // the 12-hour time (minutes after 12:00, 0..719) shown by an hour-hand angle
  minutesFromHourAngle: (deg) => mod(Math.round(mod(deg, 360) * 2), 720),
  // minute value shown by a minute-hand angle
  minuteFromAngle: (deg) => mod(Math.round(mod(deg, 360) / 6), 60),
  // geared drag: moving the minute hand from angle a0 to a1 changes the time by the shortest turn
  gearDelta(a0, a1) { let d = mod(a1 - a0, 360); if (d > 180) d -= 360; return d / 6; },
  elapsed: (start, end) => mod(end - start, DAY),
  addMinutes: (t, d) => mod(t + d, DAY),
  hm: (mins) => ({ h: Math.floor(mins / 60), m: mins % 60 }),
  fmt12(t) { const c = model.to12(t); return `${c.h}:${String(c.m).padStart(2, "0")} ${c.ampm}`; },
  fmt24(t) { t = mod(t, DAY); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; },
  fmtDur(mins) { const { h, m } = model.hm(mins); return h ? `${h} h ${m} min` : `${m} min`; },
  describe(s) {
    const c = model.to12(s.t);
    return { t: s.t, h: c.h, m: c.m, ampm: c.ampm, mode: s.mode, start: s.start, elapsed: s.mode === "elapsed" ? model.elapsed(s.start, s.t) : 0, angle: model.between(c.h, c.m) };
  },
  initial: () => ({ t: 10 * 60 + 10, mode: "clock", start: 10 * 60 + 10 }),
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "clock-lab";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;align-items:start}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-tabs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-svg{width:100%;max-width:440px;justify-self:center;height:auto;touch-action:none;user-select:none}
.sim-${ID}-svg text{fill:var(--text);font:700 22px system-ui,sans-serif}
.sim-${ID}-svg .hand{cursor:grab}
.sim-${ID}-side{display:grid;gap:10px}
.sim-${ID}-digital{font:800 2.4em ui-monospace,Consolas,monospace;text-align:center;background:var(--panel-2);border-radius:12px;padding:8px;letter-spacing:.04em}
.sim-${ID}-digital small{font-size:.45em;color:var(--muted);display:block;letter-spacing:0}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.7}
.sim-${ID}-read strong{color:var(--accent)}
.sim-${ID}-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.sim-${ID}-grid .btn{padding:0 6px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  let timer = null, running = false;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const step = (d) => { s.t = model.addMinutes(s.t, d); changed(); };

  const tabs = h("div", { class: `sim-${ID}-row sim-${ID}-tabs`, role: "group", "aria-label": "Mode" });
  const tabBtns = [["clock", "Tell time"], ["elapsed", "Elapsed time"]].map(([m, label]) =>
    h("button", { class: "btn sm", type: "button", onclick: () => { if (m === "elapsed" && s.mode !== "elapsed") s.start = s.t; s.mode = m; changed(); } }, label));
  tabs.append(...tabBtns);

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 400 400", role: "img" });
  const digital = h("div", { class: `sim-${ID}-digital`, "aria-live": "polite" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || label, onclick: fn }, label);
  const grid = h("div", { class: `sim-${ID}-grid` },
    B("−1 h", () => step(-60), "Back one hour"), B("−5 min", () => step(-5), "Back five minutes"), B("−1 min", () => step(-1), "Back one minute"),
    B("+1 h", () => step(60), "Forward one hour"), B("+5 min", () => step(5), "Forward five minutes"), B("+1 min", () => step(1), "Forward one minute"));
  const ampmBtn = B("AM / PM", () => step(720), "Switch between morning and afternoon");
  const runBtn = B("Run", () => toggleRun());
  const startBtn = B("Start timer here", () => { s.start = s.t; changed(); });
  const reset = B("Reset", () => { stop(); s = model.initial(); changed(); });
  const side = h("div", { class: `sim-${ID}-side` }, digital, grid, h("div", { class: `sim-${ID}-row` }, ampmBtn, runBtn, startBtn, reset), read);
  root.append(h("div", { class: `sim-${ID}-wrap` }, tabs, h("div", { class: `sim-${ID}-main` }, svg, side)));

  function stop() { running = false; if (timer) clearInterval(timer); timer = null; runBtn.textContent = "Run"; }
  function toggleRun() {
    if (running) return stop();
    running = true; runBtn.textContent = "Stop";
    // reduced motion: jump 5 minutes once a second instead of a smooth 1-minute tick
    const fast = !ctx.reducedMotion;
    timer = setInterval(() => { if (typeof document !== "undefined" && document.hidden) return; s.t = model.addMinutes(s.t, fast ? 1 : 5); draw(); }, fast ? 120 : 1000);
  }
  const onVis = () => { if (document.hidden && running) stop(); };
  document.addEventListener("visibilitychange", onVis);

  // dragging hands
  const C = 200;
  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  const angleAt = (p) => mod(Math.atan2(p.x - C, -(p.y - C)) * 180 / Math.PI, 360);
  let drag = null;
  svg.addEventListener("pointerdown", (e) => {
    const p = toSvg(e); if (!p) return;
    const a = angleAt(p), c = model.to12(s.t), ang = model.angles(c.h, c.m);
    const dist = Math.hypot(p.x - C, p.y - C);
    if (dist < 20) return;
    const dm = Math.min(Math.abs(a - ang.minute), 360 - Math.abs(a - ang.minute)), dh = Math.min(Math.abs(a - ang.hour), 360 - Math.abs(a - ang.hour));
    drag = { hand: dist < 110 && dh < dm + 10 ? "hour" : "minute", last: a, acc: 0 };
    if (running) stop();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = toSvg(e); if (!p) return;
    const a = angleAt(p);
    if (drag.hand === "minute") {
      drag.acc += model.gearDelta(drag.last, a);
      const whole = Math.trunc(drag.acc);
      if (whole) { s.t = model.addMinutes(s.t, whole); drag.acc -= whole; }
    } else {
      // hour hand: geared at 0.5 degree per minute
      let d = mod(a - drag.last, 360); if (d > 180) d -= 360;
      drag.acc += d * 2;
      const whole = Math.trunc(drag.acc);
      if (whole) { s.t = model.addMinutes(s.t, whole); drag.acc -= whole; }
    }
    drag.last = a;
    draw();
  });
  const end = () => { if (drag) { drag = null; changed(); } };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);

  function hand(deg, len, w, col, cls) {
    const r = deg * Math.PI / 180;
    return h("svg:line", { class: cls, x1: C, y1: C, x2: C + len * Math.sin(r), y2: C - len * Math.cos(r), stroke: col, "stroke-width": w, "stroke-linecap": "round" });
  }
  function draw() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0 ? "clock" : "elapsed") === s.mode)));
    startBtn.hidden = s.mode !== "elapsed";
    const c = model.to12(s.t), ang = model.angles(c.h, c.m);
    svg.setAttribute("aria-label", `Analogue clock showing ${model.fmt12(s.t)}. Drag the hands to change the time.`);
    svg.replaceChildren(h("svg:circle", { cx: C, cy: C, r: 190, fill: "var(--panel)", stroke: "var(--text)", "stroke-width": 6 }));
    for (let i = 0; i < 60; i++) {
      const r = i * 6 * Math.PI / 180, big = i % 5 === 0, r1 = big ? 166 : 176;
      svg.append(h("svg:line", { x1: C + r1 * Math.sin(r), y1: C - r1 * Math.cos(r), x2: C + 184 * Math.sin(r), y2: C - 184 * Math.cos(r), stroke: "var(--text)", "stroke-width": big ? 4 : 1.5 }));
    }
    for (let n = 1; n <= 12; n++) {
      const r = n * 30 * Math.PI / 180;
      svg.append(h("svg:text", { x: C + 140 * Math.sin(r), y: C - 140 * Math.cos(r) + 8, "text-anchor": "middle" }, String(n)));
    }
    if (s.mode === "elapsed") {
      // shade the minutes passed since the start (within the current hour sweep, up to 12 h)
      const el = model.elapsed(s.start, s.t);
      if (el > 0 && el < 720) {
        const sc = model.to12(s.start), a0 = model.angles(sc.h, sc.m).hour, a1 = a0 + el * 0.5;
        const P = (a) => [C + 120 * Math.sin(a * Math.PI / 180), C - 120 * Math.cos(a * Math.PI / 180)];
        const [x0, y0] = P(a0), [x1, y1] = P(a1);
        svg.append(h("svg:path", { d: `M ${C} ${C} L ${x0} ${y0} A 120 120 0 ${el * 0.5 > 180 ? 1 : 0} 1 ${x1} ${y1} Z`, fill: "rgba(16,185,129,.28)", stroke: "#10b981", "stroke-width": 2 }));
      }
    }
    svg.append(hand(ang.hour, 100, 12, "#3b82f6", "hand"), hand(ang.minute, 158, 7, "#f59e0b", "hand"),
      h("svg:circle", { cx: C, cy: C, r: 10, fill: "var(--text)" }));
    digital.replaceChildren(model.fmt12(s.t), h("small", {}, `24-hour: ${model.fmt24(s.t)}`));
    const parts = [
      h("div", {}, h("strong", {}, "Hour hand"), ` (short, blue) points just past ${c.h}: it moves 30° per hour, ½° per minute.`),
      h("div", {}, h("strong", {}, "Minute hand"), ` (long, orange) points to ${c.m} minutes: 6° per minute.`),
      h("div", {}, `Angle between the hands: ${model.between(c.h, c.m)}°`),
    ];
    if (s.mode === "elapsed") parts.unshift(h("div", {}, "Start ", h("strong", {}, model.fmt12(s.start)), " → now ", h("strong", {}, model.fmt12(s.t)), ": elapsed ", h("strong", {}, model.fmtDur(model.elapsed(s.start, s.t)))));
    read.replaceChildren(...parts);
  }
  draw();
  return { destroy() { stop(); document.removeEventListener("visibilitychange", onVis); root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const h = r.int(1, 12), m = r.pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    out.push({ q: "What time does the clock show?", a: { kind: "time", h, m }, keypad: "time", visual: { type: "clock", h, m },
      hints: ["The short hand shows the hour: read the number it has just passed.", "The long hand shows minutes: count by 5s from the 12."],
      steps: [`The hour hand is ${m ? "just past" : "on"} ${h}.`, `The minute hand points at ${m / 5 || 12}, which means ${m} minutes.`, `The time is ${h}:${String(m).padStart(2, "0")}.`], data: { h, m } });
  }
  {
    const t0 = model.from12(r.int(1, 11), r.pick([0, 10, 15, 20, 30, 40, 45]), "AM"), d = r.int(2, 20) * 5, t1 = model.addMinutes(t0, d), c = model.to12(t1);
    out.push({ q: `A class starts at ${model.fmt12(t0)} and lasts $${d}$ minutes. What time does it end?`, a: { kind: "time", h: c.h, m: c.m }, keypad: "time",
      hints: ["Add the minutes. If you pass 60 minutes, add 1 to the hour.", `$${d}$ minutes is ${model.fmtDur(d)}.`],
      steps: [`${model.fmt12(t0)} + ${model.fmtDur(d)}`, `= ${model.fmt12(t1)}`], data: { t0, d } });
  }
  {
    const t0 = model.from12(r.int(7, 11), r.pick([0, 15, 30, 45, 10, 20]), "AM"), d = r.int(4, 40) * 5, t1 = model.addMinutes(t0, d);
    out.push({ q: `How many minutes pass from ${model.fmt12(t0)} to ${model.fmt12(t1)}?`, a: { kind: "num", value: d, unit: "min" }, unit: "min",
      hints: ["Count on to the next o'clock first, then count whole hours, then the leftover minutes.", "1 hour = 60 minutes."],
      steps: [`From ${model.fmt12(t0)} to ${model.fmt12(t1)} is ${model.fmtDur(d)}.`, `${model.fmtDur(d)} = $${d}$ minutes.`], data: { t0, t1 } });
  }
  {
    const h = r.int(1, 12), ang = model.between(h, 0);
    out.push({ q: `What is the smaller angle between the hands at ${h}:00?`, a: { kind: "num", value: ang, unit: "°" }, unit: "°", visual: { type: "clock", h, m: 0 },
      hints: ["The clock face is $360^{\\circ}$ split into 12 hour spaces.", "Each hour space is $30^{\\circ}$."],
      steps: [`The hands are ${Math.min(h % 12, 12 - (h % 12))} hour spaces apart.`, `$${Math.min(h % 12, 12 - (h % 12))} \\times 30^{\\circ} = ${ang}^{\\circ}$`], data: { h } });
  }
  {
    const h = r.int(1, 12), m = r.pick([15, 30, 45]);
    const name = m === 15 ? `quarter past ${h}` : m === 30 ? `half past ${h}` : `quarter to ${h === 12 ? 1 : h + 1}`;
    const right = `${h}:${m}`;
    out.push(mc(r, `Which digital time means **${name}**?`, right, [`${h}:${m === 15 ? 45 : 15}`, `${h === 12 ? 1 : h + 1}:${m}`, `${h}:${m === 30 ? 45 : 30}`, `${m}:${String(h).padStart(2, "0")}`],
      ["Quarter = 15 minutes, half = 30 minutes.", "\"Quarter to\" means 15 minutes before the next hour, which is 45 minutes past."],
      [`${name} = ${right}`], { h, m }));
  }
  return out;
}

export default {
  id: ID, title: "Clock lab", area: "math", category: "measurement",
  grades: ["1", "2", "3", "4"], icon: "🕒",
  desc: "Drag the hands of a geared analogue clock, read the digital time and measure elapsed time.",
  lesson: `# Two hands, one time
The **short hand** shows the **hour** and the **long hand** shows the **minutes**. They are geared together: when the minute hand goes all the way round (60 minutes) the hour hand moves forward one number.

Drag either hand, or use the buttons, and watch the digital clock change. Notice that at 2:30 the hour hand is **halfway between 2 and 3**, not on the 2.

# Counting minutes
The numbers 1 to 12 also mark minutes in fives: the 3 means 15 minutes, the 6 means 30, the 9 means 45. **Quarter past** is 15 minutes after, **half past** is 30, **quarter to** is 15 minutes before the next hour.

# Elapsed time
Switch to **Elapsed time**, press **Start timer here**, then move the clock forward. The shaded slice shows how much time has passed. A handy way to count: jump to the next o'clock, then count whole hours, then the leftover minutes.`,
  mount,
  challenges: [
    { text: "Set the clock to **3:30**.", check: (s) => s.h === 3 && s.m === 30, hint: "Half past three: the minute hand on the 6, the hour hand halfway between 3 and 4." },
    { text: "Show **quarter to 5**.", check: (s) => s.h === 4 && s.m === 45, hint: "Quarter to 5 is 15 minutes before 5:00, which is 4:45." },
    { text: "Make the hands form a **straight line** at an o'clock time.", check: (s) => s.m === 0 && s.h === 6, hint: "Only one o'clock time puts the hands exactly opposite each other." },
    { text: "Set an afternoon time: **2:15 PM**.", check: (s) => s.t === 14 * 60 + 15, hint: "Set 2:15, then use AM / PM to switch to the afternoon." },
    { text: "In **Elapsed time** mode, show exactly **1 h 45 min** passing.", check: (s) => s.mode === "elapsed" && s.elapsed === 105, hint: "Press Start timer here, then +1 h, then add 45 more minutes." },
  ],
  quiz,
};
