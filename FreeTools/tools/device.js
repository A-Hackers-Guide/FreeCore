// Device & everyday tools: flashlight, sound meter, tuner, ruler, level,
// compass, screen/keyboard/gamepad testers, network, battery, device info,
// dictation, text-to-speech and white noise.
import { h, toast, device, keepAwake, haptic, fmt, online } from "../../core/core.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, shareRow, errorBox, card, emptyNote, ic, audio } from "../ui.js";

const micErr = (e) => (e && e.name === "NotAllowedError" ? "Microphone permission was denied. Allow it in the browser's site settings." : "Couldn't open the microphone.");

/* ============================================================== flashlight */
export function flashlight(ctx) {
  let track = null;
  const status = h("div.small.muted");
  const light = h("div.flash-screen", { hidden: true, tabindex: "0", role: "button", "aria-label": "Turn off screen light" });
  let tone = "#ffffff";
  const screenOn = async () => {
    light.style.background = tone; light.hidden = false;
    keepAwake(true, "flashlight");
    try { await light.requestFullscreen?.(); } catch {}
    light.focus();
  };
  const screenOff = () => { light.hidden = true; keepAwake(false, "flashlight"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  light.onclick = screenOff;
  ctx.on(light, "keydown", (e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " " || e.key === "Backspace") { e.preventDefault(); screenOff(); } });
  ctx.on(document, "fullscreenchange", () => { if (!document.fullscreenElement && !light.hidden) { light.hidden = true; keepAwake(false, "flashlight"); } });
  const torch = async () => {
    if (track) { try { await track.applyConstraints({ advanced: [{ torch: false }] }); } catch {} track.stop(); track = null; torchBtn.replaceChildren(ic("sun"), "Camera torch"); status.textContent = ""; return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      track = s.getVideoTracks()[0];
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (!caps.torch) { track.stop(); track = null; status.textContent = "This browser or camera can't control the torch. Use the screen light instead."; return; }
      await track.applyConstraints({ advanced: [{ torch: true }] });
      torchBtn.replaceChildren(ic("stop"), "Torch off");
      status.textContent = "Torch on.";
    } catch (e) { track = null; status.textContent = e.name === "NotAllowedError" ? "Camera permission was denied." : "No camera torch available here."; }
  };
  const torchBtn = btn("sun", "Camera torch", torch, "lg-btn");
  ctx.cleanup(() => { screenOff(); if (track) track.stop(); });
  document.body.append(light);
  ctx.cleanup(() => light.remove());
  return h("div.stack.narrow",
    btn("sun", "Screen light", screenOn, "primary lg-btn"),
    field("Colour", seg([["#ffffff", "White"], ["#ffd9a0", "Warm"], ["#ff2a2a", "Red (night vision)"]], tone, (v) => { tone = v; }, "Light colour")),
    h("p.small.muted", "Turn your screen brightness all the way up. Tap the light (or press Back) to turn it off."),
    torchBtn, status);
}

/* ============================================================ sound meter */
export function soundmeter(ctx) {
  let stream = null, raf = 0, an = null, src = null;
  let offset = ctx.pref("offset", 94); // dBFS → approximate dB SPL
  const val = h("div.digits.db-v", "—"), label = h("div.db-l", "Tap Start");
  const bar = h("div.db-bar", h("span"));
  const stats = h("div.small.muted.mono");
  const canvas = h("canvas.db-hist", { width: 600, height: 120, "aria-hidden": "true" });
  let min = Infinity, max = -Infinity, sum = 0, n = 0;
  const hist = [];
  const describe = (db) => db < 30 ? "Very quiet (whisper)" : db < 45 ? "Quiet (library)" : db < 60 ? "Moderate (conversation)" : db < 75 ? "Loud (busy street)" : db < 90 ? "Very loud (lawn mower)" : db < 105 ? "Harmful over time (concert)" : "Dangerous";
  const loop = () => {
    const buf = new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(buf);
    let rms = 0; for (const x of buf) rms += x * x; rms = Math.sqrt(rms / buf.length);
    const dbfs = 20 * Math.log10(Math.max(rms, 1e-8)), db = Math.max(0, dbfs + offset);
    min = Math.min(min, db); max = Math.max(max, db); sum += db; n++;
    val.textContent = db.toFixed(0) + " dB"; label.textContent = describe(db);
    bar.firstChild.style.width = Math.min(100, (db / 120) * 100) + "%"; bar.dataset.level = db < 70 ? "ok" : db < 90 ? "warn" : "bad";
    stats.textContent = `min ${min.toFixed(0)} · avg ${(sum / n).toFixed(0)} · max ${max.toFixed(0)} dB`;
    hist.push(db); if (hist.length > 300) hist.shift();
    const g = canvas.getContext("2d"); g.clearRect(0, 0, 600, 120); g.fillStyle = getComputedStyle(canvas).getPropertyValue("--accent") || "#5b6b7f";
    hist.forEach((d, i) => { const hh = (d / 120) * 120; g.fillRect(i * 2, 120 - hh, 2, hh); });
    raf = requestAnimationFrame(loop);
  };
  const start = async () => {
    if (stream) return stop();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const c = audio(); src = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.fftSize = 2048; src.connect(an);
      min = Infinity; max = -Infinity; sum = 0; n = 0;
      startBtn.replaceChildren(ic("stop"), "Stop"); loop();
    } catch (e) { toast(micErr(e)); stream = null; }
  };
  const stop = () => { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; try { src && src.disconnect(); } catch {} startBtn.replaceChildren(ic("mic"), "Start"); };
  const startBtn = btn("mic", "Start", start, "primary lg-btn");
  ctx.cleanup(stop);
  return h("div.stack.narrow.db", val, label, bar, stats, canvas, startBtn,
    h("details.card", h("summary", "Calibrate"), h("p.small.muted", "Phone and laptop microphones differ. If you know the real level of a sound (from a proper meter), adjust until they match."),
      field("Offset", range(60, 130, 1, offset, (v) => { offset = v; ctx.setPref("offset", v); }, "Calibration offset"))),
    h("p.small.muted", "Approximate readings, not for safety or legal measurements."));
}

/* ================================================================ tuner */
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
function autoCorrelate(buf, rate) {
  let rms = 0; for (const x of buf) rms += x * x;
  if (Math.sqrt(rms / buf.length) < 0.01) return -1;
  let r1 = 0, r2 = buf.length - 1;
  const th = 0.2;
  for (let i = 0; i < buf.length / 2; i++) if (Math.abs(buf[i]) < th) { r1 = i; break; }
  for (let i = 1; i < buf.length / 2; i++) if (Math.abs(buf[buf.length - i]) < th) { r2 = buf.length - i; break; }
  const b = buf.slice(r1, r2), n = b.length, c = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) c[i] += b[j] * b[j + i];
  let d = 0; while (d < n - 1 && c[d] > c[d + 1]) d++;
  let maxv = -1, maxp = -1;
  for (let i = d; i < n; i++) if (c[i] > maxv) { maxv = c[i]; maxp = i; }
  let T0 = maxp;
  if (T0 <= 0) return -1;
  const x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1] ?? x2, a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
  if (a) T0 -= bb / (2 * a);
  return rate / T0;
}
export function tuner(ctx) {
  let stream = null, raf = 0, an = null, src = null, a4 = ctx.pref("a4", 440);
  const note = h("div.tuner-note", "—"), freq = h("div.small.muted.mono", ""), cents = h("div.tuner-cents", "");
  const needle = h("div.tuner-needle");
  const loop = () => {
    const buf = new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(buf);
    const f = autoCorrelate(buf, an.context.sampleRate);
    if (f > 30 && f < 4200) {
      const n = 12 * Math.log2(f / a4) + 69, r = Math.round(n), c = Math.round((n - r) * 100);
      note.textContent = NOTES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
      freq.textContent = f.toFixed(1) + " Hz";
      cents.textContent = (c > 0 ? "+" : "") + c + " cents";
      needle.style.transform = `rotate(${Math.max(-50, Math.min(50, c)) * 0.9}deg)`;
      needle.parentNode.dataset.ok = Math.abs(c) <= 5 ? "1" : "0";
    }
    raf = requestAnimationFrame(loop);
  };
  const start = async () => {
    if (stream) return stop();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const c = audio(); src = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.fftSize = 2048; src.connect(an);
      startBtn.replaceChildren(ic("stop"), "Stop"); loop();
    } catch (e) { toast(micErr(e)); stream = null; }
  };
  const stop = () => { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; try { src && src.disconnect(); } catch {} startBtn.replaceChildren(ic("mic"), "Start"); };
  const startBtn = btn("mic", "Start", start, "primary lg-btn");
  ctx.cleanup(stop);
  const ref = (f, l) => btn("volume", l, () => { const c = audio(); const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.3, c.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 2); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 2.1); }, "ghost sm");
  const gtr = [["E2", 82.41], ["A2", 110], ["D3", 146.83], ["G3", 196], ["B3", 246.94], ["E4", 329.63]];
  return h("div.stack.narrow.tuner",
    h("div.tuner-dial", h("div.tuner-scale"), needle), note, cents, freq, startBtn,
    h("h3", "Reference tones (guitar)"), h("div.row.wrap", gtr.map(([n, f]) => ref(f * (a4 / 440), n))),
    field(`A4 = ${a4} Hz`, range(415, 466, 1, a4, (v) => { a4 = v; ctx.setPref("a4", v); }, "A4 reference")),
    h("a.btn.ghost", { href: "../FreeMusic/" }, ic("music"), "Open FreeMusic"));
}

/* ================================================================ ruler */
export function ruler(ctx) {
  let pxPerMm = ctx.pref("pxPerMm", 0) || (96 / 25.4) * (window.devicePixelRatio > 1.5 ? 1 : 1);
  const calibrated = () => !!ctx.pref("pxPerMm", 0);
  let unit = ctx.pref("unit", "cm");
  const tape = h("div.ruler-tape", { dataset: { nav: "off" } });
  const readout = h("div.small.muted");
  const draw = () => {
    const w = tape.clientWidth || 600;
    tape.replaceChildren();
    if (unit === "cm") {
      const mm = Math.floor(w / pxPerMm);
      for (let i = 0; i <= mm; i++) tape.append(h("i" + (i % 10 === 0 ? ".l" : i % 5 === 0 ? ".m" : ""), { style: { left: i * pxPerMm + "px" } }, i % 10 === 0 ? h("b", String(i / 10)) : null));
    } else {
      const ppi = pxPerMm * 25.4, n = Math.floor((w / ppi) * 16);
      for (let i = 0; i <= n; i++) tape.append(h("i" + (i % 16 === 0 ? ".l" : i % 8 === 0 ? ".m" : i % 4 === 0 ? ".s" : ".xs"), { style: { left: (i * ppi) / 16 + "px" } }, i % 16 === 0 ? h("b", String(i / 16)) : null));
    }
    readout.textContent = calibrated() ? `Calibrated: ${pxPerMm.toFixed(3)} px per mm.` : "Not calibrated yet: lengths are a guess. Calibrate with a bank card below.";
  };
  // Calibration: resize a card outline to match an ID-1 card (85.60 mm wide).
  let cardPx = 85.6 * pxPerMm;
  const cardBox = h("div.cal-card", { style: { width: cardPx + "px", height: cardPx * (53.98 / 85.6) + "px" } }, "Bank card");
  const slider = range(150, 900, 0.5, cardPx, (v) => { cardPx = v; cardBox.style.width = v + "px"; cardBox.style.height = v * (53.98 / 85.6) + "px"; }, "Card width");
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(draw); ro.observe(tape); ctx.cleanup(() => ro.disconnect()); }
  setTimeout(draw);
  return h("div.stack",
    seg([["cm", "Centimetres"], ["in", "Inches"]], unit, (u) => { unit = u; ctx.setPref("unit", u); draw(); }, "Unit"),
    tape, readout,
    h("details.card", { open: !calibrated() }, h("summary", "Calibrate with a card"),
      h("p.small.muted", "Hold any bank, ID or loyalty card (standard size) against the screen and drag the slider until the box matches its width exactly."),
      cardBox, slider,
      btn("check", "Save calibration", () => { pxPerMm = cardPx / 85.6; ctx.setPref("pxPerMm", pxPerMm); draw(); toast("Ruler calibrated."); }, "primary")));
}

/* ============================================================ spirit level */
async function motionPermission() {
  for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
    if (E && typeof E.requestPermission === "function") { try { if ((await E.requestPermission()) !== "granted") return false; } catch { return false; } }
  }
  return true;
}
export function level(ctx) {
  let cal = ctx.pref("cal", { b: 0, g: 0 }), last = null;
  const bubble = h("div.lvl-bubble"), vial = h("div.lvl-disc", h("div.lvl-ring"), bubble);
  const read = h("div.digits.lvl-read", "0.0°"), sub = h("div.small.muted", "Lay your phone flat or on its edge.");
  const onOri = (e) => {
    if (e.beta == null) return;
    last = e;
    const b = e.beta - cal.b, g = e.gamma - cal.g;
    const flat = Math.abs(e.beta) < 45;
    const x = Math.max(-1, Math.min(1, g / 20)), y = Math.max(-1, Math.min(1, b / 20));
    bubble.style.transform = `translate(${-x * 42}%, ${-y * 42}%)`;
    const ang = flat ? Math.hypot(b, g) : g;
    read.textContent = Math.abs(ang).toFixed(1) + "°";
    vial.dataset.ok = Math.abs(ang) < 0.5 ? "1" : "0";
    sub.textContent = flat ? `Front-back ${b.toFixed(1)}° · left-right ${g.toFixed(1)}°` : `On its edge: ${g.toFixed(1)}°`;
    if (Math.abs(ang) < 0.3 && !onOri.buzz) { haptic("success"); onOri.buzz = true; } else if (Math.abs(ang) > 1) onOri.buzz = false;
  };
  const start = async () => {
    if (!(await motionPermission())) { toast("Motion access was denied."); return; }
    ctx.on(window, "deviceorientation", onOri);
    startBtn.hidden = true;
    setTimeout(() => { if (!last) sub.textContent = "No motion sensor found on this device."; }, 1500);
  };
  const startBtn = btn("play", "Start", start, "primary");
  if (!(window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === "function")) start();
  keepAwake(true, "level"); ctx.cleanup(() => keepAwake(false, "level"));
  return h("div.stack.narrow.lvl", vial, read, sub, startBtn,
    h("div.row.wrap", btn("check", "Calibrate (set as level)", () => { if (last) { cal = { b: last.beta, g: last.gamma }; ctx.setPref("cal", cal); toast("Calibrated."); } }, "ghost sm"),
      btn("replay10", "Reset calibration", () => { cal = { b: 0, g: 0 }; ctx.setPref("cal", cal); }, "ghost sm")));
}

/* ================================================================ compass */
export function compass(ctx) {
  const rose = h("div.compass-rose", ["N", "E", "S", "W"].map((d, i) => h("span.cr-" + d.toLowerCase(), d)));
  const dial = h("div.compass", rose, h("div.compass-pointer"));
  const read = h("div.digits.compass-read", "—"), sub = h("div.small.muted", "Hold your phone flat, away from metal and magnets.");
  let got = false;
  const card = (deg) => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(deg / 22.5) % 16];
  const show = (heading) => {
    got = true;
    rose.style.transform = `rotate(${-heading}deg)`;
    read.textContent = `${Math.round(heading)}° ${card(heading)}`;
  };
  const onOri = (e) => {
    if (e.webkitCompassHeading != null) show(e.webkitCompassHeading);
    else if (e.absolute && e.alpha != null) show((360 - e.alpha) % 360);
  };
  const start = async () => {
    if (!(await motionPermission())) { toast("Motion access was denied."); return; }
    if ("ondeviceorientationabsolute" in window) ctx.on(window, "deviceorientationabsolute", onOri);
    else ctx.on(window, "deviceorientation", onOri);
    startBtn.hidden = true;
    setTimeout(() => { if (!got) sub.textContent = "No compass sensor found. Compasses need a phone or tablet with a magnetometer."; }, 2000);
  };
  const startBtn = btn("compass", "Start", start, "primary");
  if (!(window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === "function")) start();
  return h("div.stack.narrow.compass-wrap", dial, read, sub, startBtn, h("p.small.muted", "Shows magnetic north, which can differ from true north by a few degrees depending on where you are."));
}

/* ============================================================ screen tester */
const SCREENS = [["#ff0000", "Red"], ["#00ff00", "Green"], ["#0000ff", "Blue"], ["#ffffff", "White"], ["#000000", "Black"], ["#808080", "Grey 50%"], ["#00ffff", "Cyan"], ["#ff00ff", "Magenta"], ["#ffff00", "Yellow"],
  ["linear-gradient(90deg,#000,#fff)", "Gradient (banding)"], ["linear-gradient(90deg,red,yellow,lime,cyan,blue,magenta,red)", "Spectrum"],
  ["repeating-conic-gradient(#000 0 25%,#fff 0 50%) 0 0/2px 2px", "Fine checker (sharpness)"], ["repeating-linear-gradient(90deg,#000 0 1px,#fff 1px 2px)", "1-pixel lines"]];
export function screentest(ctx) {
  let i = 0;
  const label = h("div.st-label");
  const full = h("div.st-full", { hidden: true, tabindex: "0", role: "button", "aria-label": "Screen test. Tap for next colour, Escape to leave." }, label);
  const show = () => { full.style.background = SCREENS[i][0]; label.textContent = `${SCREENS[i][1]} · ${i + 1}/${SCREENS.length} · tap / → next · Esc exit`; label.classList.remove("fade"); void label.offsetWidth; label.classList.add("fade"); };
  const open = async (k = 0) => { i = k; full.hidden = false; show(); try { await full.requestFullscreen?.(); } catch {} full.focus(); keepAwake(true, "screentest"); };
  const close = () => { full.hidden = true; keepAwake(false, "screentest"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  full.onclick = () => { i = (i + 1) % SCREENS.length; show(); };
  ctx.on(full, "keydown", (e) => {
    if (e.key === "Escape" || e.key === "Backspace" || e.key === "GoBack") { e.preventDefault(); close(); }
    else if (["ArrowRight", "ArrowDown", "Enter", " "].includes(e.key)) { e.preventDefault(); i = (i + 1) % SCREENS.length; show(); }
    else if (["ArrowLeft", "ArrowUp"].includes(e.key)) { e.preventDefault(); i = (i - 1 + SCREENS.length) % SCREENS.length; show(); }
  });
  ctx.on(document, "fullscreenchange", () => { if (!document.fullscreenElement && !full.hidden) { full.hidden = true; keepAwake(false, "screentest"); } });
  document.body.append(full);
  ctx.cleanup(() => { close(); full.remove(); });
  return h("div.stack",
    btn("fullscreen", "Start full-screen test", () => open(0), "primary lg-btn"),
    h("div.st-grid", SCREENS.map(([bg, l], k) => h("button.st-sw", { type: "button", style: { background: bg }, onclick: () => open(k), "aria-label": l }, h("span", l)))),
    kvList([kv("Screen", `${screen.width}×${screen.height} CSS px · ${devicePixelRatio}× → ${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)} pixels`), kv("Colour depth", screen.colorDepth + "-bit"),
      kv("Wide colour (P3)", matchMedia("(color-gamut: p3)").matches ? "Yes" : "No"), kv("HDR", matchMedia("(dynamic-range: high)").matches ? "Yes" : "No")]),
    h("p.small.muted", "Dead pixels stay black on white; stuck pixels stay one colour on black. Look for uneven brightness on grey and black."));
}

/* ========================================================== keyboard tester */
const KB = [
  ["Escape:Esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"],
  ["Backquote:`", "Digit1:1", "Digit2:2", "Digit3:3", "Digit4:4", "Digit5:5", "Digit6:6", "Digit7:7", "Digit8:8", "Digit9:9", "Digit0:0", "Minus:-", "Equal:=", "Backspace:⌫:2"],
  ["Tab:Tab:1.5", "KeyQ:Q", "KeyW:W", "KeyE:E", "KeyR:R", "KeyT:T", "KeyY:Y", "KeyU:U", "KeyI:I", "KeyO:O", "KeyP:P", "BracketLeft:[", "BracketRight:]", "Backslash:\\:1.5"],
  ["CapsLock:Caps:1.8", "KeyA:A", "KeyS:S", "KeyD:D", "KeyF:F", "KeyG:G", "KeyH:H", "KeyJ:J", "KeyK:K", "KeyL:L", "Semicolon:;", "Quote:'", "Enter:Enter:2.2"],
  ["ShiftLeft:Shift:2.3", "KeyZ:Z", "KeyX:X", "KeyC:C", "KeyV:V", "KeyB:B", "KeyN:N", "KeyM:M", "Comma:,", "Period:.", "Slash:/", "ShiftRight:Shift:2.7"],
  ["ControlLeft:Ctrl:1.5", "MetaLeft:Win/⌘:1.3", "AltLeft:Alt:1.3", "Space:Space:6", "AltRight:Alt:1.3", "MetaRight:⌘:1.3", "ContextMenu:Menu:1.3", "ControlRight:Ctrl:1.5"],
  ["ArrowLeft:←", "ArrowUp:↑", "ArrowDown:↓", "ArrowRight:→", "Insert:Ins", "Delete:Del", "Home:Home", "End:End", "PageUp:PgUp", "PageDown:PgDn"],
];
export function keyboard(ctx) {
  const keys = new Map();
  const board = h("div.kb", { dataset: { nav: "off" } }, KB.map((row) => h("div.kb-row", row.map((k) => { const [code, label = code, w = 1] = k.split(":"); const el = h("div.kb-k", { style: { flex: w } }, label); keys.set(code, el); return el; }))));
  const last = h("div.kb-last", "Press any key");
  const log = h("div.list.kb-log");
  const tested = new Set();
  const count = h("div.small.muted");
  const onDown = (e) => {
    if (e.key === "Escape" && document.querySelector(".backdrop")) return;
    e.preventDefault(); e.stopPropagation();
    const el = keys.get(e.code);
    if (el) { el.classList.add("down", "done"); }
    tested.add(e.code);
    last.replaceChildren(h("div.kb-big", e.key === " " ? "Space" : e.key), h("div.mono.small", `code ${e.code} · keyCode ${e.keyCode} · location ${e.location}${e.repeat ? " · repeat" : ""}${[e.ctrlKey && "Ctrl", e.shiftKey && "Shift", e.altKey && "Alt", e.metaKey && "Meta"].filter(Boolean).map((x) => " · " + x).join("")}`));
    if (!e.repeat) { log.prepend(h("div.item.mono.small", `${e.key === " " ? "Space" : e.key}  ·  ${e.code}  ·  ${e.keyCode}`)); while (log.children.length > 30) log.lastChild.remove(); }
    count.textContent = `${tested.size} different keys pressed`;
  };
  const onUp = (e) => { const el = keys.get(e.code); if (el) el.classList.remove("down"); e.preventDefault(); };
  ctx.on(window, "keydown", onDown, true);
  ctx.on(window, "keyup", onUp, true);
  return h("div.stack", last, board, count, h("div.row.wrap", btn("replay10", "Reset", () => { tested.clear(); keys.forEach((k) => k.classList.remove("done", "down")); log.replaceChildren(); count.textContent = ""; }, "ghost sm")),
    h("p.small.muted", "While this tool is open, keys don't trigger shortcuts. Some keys (like the Windows key or Fn) may be captured by the system. Leave with the back button."), log);
}

/* =========================================================== gamepad tester */
export function gamepad(ctx) {
  const area = h("div.stack");
  const NAMES = ["A / Cross", "B / Circle", "X / Square", "Y / Triangle", "LB / L1", "RB / R1", "LT / L2", "RT / R2", "View / Select", "Menu / Start", "L stick", "R stick", "D-pad ↑", "D-pad ↓", "D-pad ←", "D-pad →", "Home"];
  let built = "";
  const render = () => {
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    const sig = pads.map((p) => p.id + p.buttons.length + p.axes.length).join("|");
    if (sig !== built) {
      built = sig;
      area.replaceChildren(...(pads.length ? pads.map((p) => h("div.card.gp", { dataset: { i: p.index } },
        h("h3", p.id), h("div.small.muted", `Mapping: ${p.mapping || "non-standard"} · ${p.buttons.length} buttons · ${p.axes.length} axes`),
        h("div.gp-sticks", ...Array.from({ length: Math.ceil(p.axes.length / 2) }, (_, k) => h("div.gp-stick", h("div.gp-dot"), h("div.gp-val.mono.small")))),
        h("div.gp-btns", p.buttons.map((b, k) => h("div.gp-b", h("div.gp-fill"), h("span", p.mapping === "standard" ? NAMES[k] || "B" + k : "B" + k)))),
        p.vibrationActuator ? btn("speed", "Test vibration", () => p.vibrationActuator.playEffect("dual-rumble", { duration: 600, strongMagnitude: 1, weakMagnitude: 0.6 }).catch(() => {}), "ghost sm") : null))
        : [h("div.empty", h("h3", "No controller detected"), h("p", "Connect a controller by USB or Bluetooth, then press any button (browsers only reveal controllers after a press)."))]));
    }
    for (const p of pads) {
      const el = area.querySelector(`.gp[data-i="${p.index}"]`);
      if (!el) continue;
      el.querySelectorAll(".gp-stick").forEach((s, k) => {
        const x = p.axes[k * 2] || 0, y = p.axes[k * 2 + 1] || 0;
        s.firstChild.style.transform = `translate(${x * 42}px, ${y * 42}px)`;
        s.lastChild.textContent = `${x.toFixed(2)}, ${y.toFixed(2)}`;
        s.classList.toggle("drift", Math.hypot(x, y) > 0.08 && Math.hypot(x, y) < 0.3);
      });
      el.querySelectorAll(".gp-b").forEach((b, k) => { const v = p.buttons[k]?.value || 0; b.firstChild.style.height = v * 100 + "%"; b.classList.toggle("on", !!p.buttons[k]?.pressed); });
    }
  };
  ctx.raf(render);
  return h("div.stack", area, h("p.small.muted", "A stick dot that rests away from the centre (shown in orange) means stick drift."));
}

/* ============================================================ network info */
export function network(ctx) {
  const rows = h("div.kvs");
  const lat = h("div");
  const render = () => {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    rows.replaceChildren(kv("Status", online() ? "Online" : "Offline", { big: true }),
      c ? kv("Connection type", c.type || "unknown") : null,
      c && c.effectiveType ? kv("Effective speed class", c.effectiveType.toUpperCase()) : null,
      c && c.downlink ? kv("Estimated download", `${c.downlink} Mbit/s`) : null,
      c && c.rtt != null ? kv("Estimated round trip", `${c.rtt} ms`) : null,
      c && c.saveData != null ? kv("Data saver", c.saveData ? "On" : "Off") : null,
      !c ? h("p.small.muted", "This browser doesn't share connection details (Firefox and Safari keep them private).") : null);
  };
  const ping = async () => {
    lat.replaceChildren(h("div.small.muted", "Measuring…"));
    const times = [];
    for (let i = 0; i < 6; i++) {
      const t0 = performance.now();
      try { await fetch("manifest.webmanifest?ping=" + Math.random(), { cache: "no-store" }); times.push(performance.now() - t0); } catch { break; }
    }
    if (!times.length) { lat.replaceChildren(h("div.err", "Couldn't reach the server.")); return; }
    times.sort((a, b) => a - b);
    lat.replaceChildren(kvList([kv("Latency to this site (median)", `${Math.round(times[Math.floor(times.length / 2)])} ms`), kv("Best / worst", `${Math.round(times[0])} / ${Math.round(times[times.length - 1])} ms`)]));
  };
  render();
  ctx.on(window, "online", render); ctx.on(window, "offline", render);
  const c = navigator.connection; if (c && c.addEventListener) { c.addEventListener("change", render); ctx.cleanup(() => c.removeEventListener("change", render)); }
  return h("div.stack.narrow", rows, btn("speed", "Measure latency", ping, "primary"), lat, h("p.small.muted", "Nothing is sent to third parties. Latency is measured by fetching a tiny file from this site."));
}

/* ================================================================ battery */
export async function battery(ctx) {
  if (!navigator.getBattery) return h("div.empty", h("h3", "Battery info isn't available"), h("p", "Only Chromium-based browsers (Chrome, Edge, Samsung Internet…) share battery details. Firefox and Safari keep them private."));
  const b = await navigator.getBattery();
  const fill = h("div.bat-fill"), pct = h("div.digits.bat-pct"), rows = h("div.kvs");
  const dur = (s) => (s === Infinity || !s ? "—" : fmt.duration(s));
  const render = () => {
    const p = Math.round(b.level * 100);
    fill.style.width = p + "%"; fill.dataset.low = p <= 20 ? "1" : "0"; pct.textContent = p + "%";
    rows.replaceChildren(kv("Charging", b.charging ? "Yes ⚡" : "No"), kv(b.charging ? "Time until full" : "Time remaining", dur(b.charging ? b.chargingTime : b.dischargingTime)));
  };
  for (const ev of ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"]) { b.addEventListener(ev, render); ctx.cleanup(() => b.removeEventListener(ev, render)); }
  render();
  return h("div.stack.narrow", h("div.bat", h("div.bat-body", fill), h("div.bat-tip")), pct, rows, h("p.small.muted", "Desktop computers without a battery report 100% and charging."));
}

/* ============================================================ device info */
export async function deviceinfo(ctx) {
  const nav = navigator;
  const has = (x) => (x ? "Yes" : "No");
  let gpu = "";
  try { const gl = document.createElement("canvas").getContext("webgl"); const ext = gl && gl.getExtension("WEBGL_debug_renderer_info"); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : ""; } catch {}
  let storage = null; try { storage = await nav.storage?.estimate(); } catch {}
  const rows = [
    ["Device", device.label()], ["Form", `${device.form} · ${device.size} · input ${device.input}`], ["Platform", device.platform], ["Browser", device.browser + (nav.userAgentData ? " · " + nav.userAgentData.brands.map((b) => `${b.brand} ${b.version}`).filter((x) => !/Not/.test(x)).join(", ") : "")],
    ["Display mode", device.display], ["Screen", `${screen.width}×${screen.height} @${devicePixelRatio}× (${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)} px)`],
    ["Window", `${innerWidth}×${innerHeight}`], ["Orientation", screen.orientation ? screen.orientation.type : device.orient], ["Colour", `${screen.colorDepth}-bit${matchMedia("(color-gamut: p3)").matches ? " · P3" : ""}${matchMedia("(dynamic-range: high)").matches ? " · HDR" : ""}`],
    ["Dark mode", has(matchMedia("(prefers-color-scheme: dark)").matches)], ["Reduced motion", has(matchMedia("(prefers-reduced-motion: reduce)").matches)],
    ["CPU threads", nav.hardwareConcurrency || "?"], ["Memory", nav.deviceMemory ? `≈${nav.deviceMemory} GB (rounded)` : "not shared"], ["GPU", gpu || "not shared"],
    ["Touch points", nav.maxTouchPoints || 0], ["Language", (nav.languages || [nav.language]).join(", ")], ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
    ["Storage used", storage ? `${fmt.bytes(storage.usage)} of ${fmt.bytes(storage.quota)}` : "?"], ["Cookies", has(nav.cookieEnabled)], ["Online", has(nav.onLine)],
    ["User agent", nav.userAgent],
  ];
  const feats = [["Service worker", "serviceWorker" in nav], ["Web Share", !!nav.share], ["Barcode detection", "BarcodeDetector" in window], ["Speech recognition", !!(window.SpeechRecognition || window.webkitSpeechRecognition)], ["Speech synthesis", "speechSynthesis" in window],
    ["Wake lock", "wakeLock" in nav], ["Vibration", "vibrate" in nav], ["Bluetooth", "bluetooth" in nav], ["USB", "usb" in nav], ["Gamepads", "getGamepads" in nav], ["WebGPU", "gpu" in nav], ["WebXR", "xr" in nav],
    ["File System Access", "showOpenFilePicker" in window], ["EyeDropper", "EyeDropper" in window], ["Notifications", "Notification" in window], ["Badging", "setAppBadge" in nav], ["Battery", "getBattery" in nav], ["Clipboard", !!nav.clipboard]];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n") + "\nSupports: " + feats.filter(([, v]) => v).map(([k]) => k).join(", ");
  return h("div.stack", h("div.kvs.kvs-grid", rows.map(([k, v]) => kv(k, String(v)))), h("h3", "Features"), h("div.feats", feats.map(([k, v]) => h("span.feat" + (v ? ".yes" : ".no"), (v ? "✓ " : "✗ ") + k))),
    shareRow(() => text, { title: "My device" }));
}

/* ================================================================ dictation */
export function dictation(ctx) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ta = textarea({ rows: 10, value: ctx.pref("text", ""), placeholder: "Your words appear here…", "aria-label": "Transcript" });
  if (!SR) return h("div.stack.narrow", h("div.card", h("h3", "Speech recognition isn't available in this browser"), h("p", "Try Chrome, Edge or Safari. On phones, your keyboard's microphone button also types what you say.")), ta);
  let rec = null, on = false;
  const interim = h("div.small.muted.interim");
  const lang = select([["", "Browser language"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["es-ES", "Español"], ["fr-FR", "Français"], ["de-DE", "Deutsch"], ["it-IT", "Italiano"], ["pt-BR", "Português (BR)"], ["nl-NL", "Nederlands"], ["pl-PL", "Polski"], ["ru-RU", "Русский"], ["ja-JP", "日本語"], ["zh-CN", "中文"], ["hi-IN", "हिन्दी"], ["ar-SA", "العربية"]], ctx.pref("lang", ""), (v) => ctx.setPref("lang", v), { style: "max-width:220px", "aria-label": "Language" });
  const toggleRec = () => {
    if (on) { on = false; rec && rec.stop(); return; }
    rec = new SR();
    rec.continuous = true; rec.interimResults = true; rec.lang = lang.value || navigator.language;
    rec.onresult = (e) => {
      let fin = "", mid = "";
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript));
      if (fin) { ta.value += (ta.value && !/\s$/.test(ta.value) ? " " : "") + fin.trim(); ctx.setPref("text", ta.value); }
      interim.textContent = mid;
    };
    rec.onerror = (e) => { if (e.error !== "no-speech") toast(e.error === "not-allowed" ? "Microphone permission was denied." : "Speech recognition stopped: " + e.error); };
    rec.onend = () => { if (on) { try { rec.start(); } catch { on = false; } } sync(); };
    on = true;
    try { rec.start(); } catch {}
    sync();
  };
  const micBtn = btn("mic", "Start dictating", toggleRec, "primary lg-btn");
  const sync = () => { micBtn.replaceChildren(ic(on ? "stop" : "mic"), on ? "Stop" : "Start dictating"); micBtn.classList.toggle("rec", on); interim.textContent = on ? interim.textContent || "Listening…" : ""; };
  ctx.cleanup(() => { on = false; rec && rec.abort(); });
  ta.oninput = () => ctx.setPref("text", ta.value);
  return h("div.stack", h("div.row.wrap", micBtn, lang), interim, ta, shareRow(() => ta.value), btn("delete", "Clear", () => { ta.value = ""; ctx.setPref("text", ""); }, "ghost sm"),
    h("p.small.muted", "Your browser does the recognition; Chrome and Edge send audio to their own speech service, Safari may process it on the device."));
}

/* ============================================================ text to speech */
export function speak(ctx) {
  if (!("speechSynthesis" in window)) return emptyNote("This browser can't speak text.");
  const ta = textarea({ rows: 8, value: ctx.input?.text || ctx.pref("text", "Hello! FreeTools can read any text aloud using the voices on your device."), "aria-label": "Text to read" });
  const voiceWrap = h("div");
  let voice = ctx.pref("voice", ""), rate = ctx.pref("rate", 1), pitch = ctx.pref("pitch", 1);
  const fillVoices = () => {
    const vs = speechSynthesis.getVoices().slice().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    voiceWrap.replaceChildren(select([["", "Default voice"], ...vs.map((v) => [v.name, `${v.name} (${v.lang})${v.localService ? "" : " · online"}`])], voice, (v) => { voice = v; ctx.setPref("voice", v); }, { "aria-label": "Voice" }));
  };
  fillVoices();
  speechSynthesis.addEventListener?.("voiceschanged", fillVoices);
  ctx.cleanup(() => { speechSynthesis.removeEventListener?.("voiceschanged", fillVoices); speechSynthesis.cancel(); });
  const say = () => {
    speechSynthesis.cancel();
    ctx.setPref("text", ta.value.slice(0, 20000));
    const u = new SpeechSynthesisUtterance(ta.value);
    const v = speechSynthesis.getVoices().find((x) => x.name === voice);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = rate; u.pitch = pitch;
    speechSynthesis.speak(u);
  };
  return h("div.stack", ta, field("Voice", voiceWrap),
    h("div.grid2", field("Speed", range(0.5, 2, 0.05, rate, (v) => { rate = v; ctx.setPref("rate", v); }, "Speed")), field("Pitch", range(0.5, 2, 0.05, pitch, (v) => { pitch = v; ctx.setPref("pitch", v); }, "Pitch"))),
    h("div.row.wrap", btn("play", "Speak", say, "primary"), btn("pause", "Pause / resume", () => (speechSynthesis.paused ? speechSynthesis.resume() : speechSynthesis.pause()), "ghost"), btn("stop", "Stop", () => speechSynthesis.cancel(), "ghost")));
}

/* ============================================================== white noise */
export function noise(ctx) {
  let kind = ctx.pref("kind", "pink"), vol = ctx.pref("vol", 0.5), node = null, gain = null, playing = false;
  const make = (c, k) => {
    const len = c.sampleRate * 4, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (k === "white") d[i] = w * 0.3;
        else if (k === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
      }
    }
    return b;
  };
  const stop = () => { try { node && node.stop(); } catch {} node = null; playing = false; keepAwake(false, "noise"); sync(); };
  const play = () => {
    const c = audio(); if (!c) return;
    stop();
    gain = c.createGain(); gain.gain.value = vol; gain.connect(c.destination);
    node = c.createBufferSource(); node.buffer = make(c, kind); node.loop = true; node.connect(gain); node.start();
    playing = true; sync();
  };
  const playBtn = btn("play", "Play", () => (playing ? stop() : play()), "primary lg-btn");
  const sync = () => playBtn.replaceChildren(ic(playing ? "stop" : "play"), playing ? "Stop" : "Play");
  ctx.cleanup(stop);
  return h("div.stack.narrow",
    seg([["white", "White"], ["pink", "Pink"], ["brown", "Brown"]], kind, (k) => { kind = k; ctx.setPref("kind", k); if (playing) play(); }, "Noise colour"),
    playBtn, field("Volume", range(0, 1, 0.01, vol, (v) => { vol = v; ctx.setPref("vol", v); if (gain) gain.gain.value = v; }, "Volume")),
    h("p.small.muted", "White is bright and masks voices; pink is balanced; brown is a deep rumble many people sleep to. Plays only while this page is open."),
    h("a.btn.ghost", { href: "../FreeMusic/" }, ic("music"), "More sleep sounds and a sleep timer in FreeMusic"));
}
