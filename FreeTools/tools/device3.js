// Device testers (round 3): touch screen, mouse, refresh rate, motion sensors,
// GPS and screen size / PPI. Maths in lib/device3.js; nothing leaves the device.
import { h, toast, settings, haptic, device } from "../../core/core.js";
import { btn, field, num, select, seg, toggle, kv, kvList, fmtN, parseNum, copyText, shareRow, errorBox, card, emptyNote, disclaimer } from "../ui.js";
import * as D from "../lib/device3.js";

const COLORS = ["#2f6fed", "#e53935", "#1f9d6b", "#e0a100", "#7a4dff", "#00acc1", "#d81b60", "#6d4c41", "#43a047", "#fb8c00"];
const imperial = () => { try { return settings.get("units") === "imperial"; } catch { return false; } };
async function fullscreen(el) {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await el.requestFullscreen(); }
  catch { toast("Full screen isn't available here."); }
}
// Keep a canvas sized to its box (device pixels); calls onSize after each change.
function fitCanvas(ctx, canvas, onSize) {
  const fit = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), hh = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; onSize && onSize(w, hh, dpr); }
  };
  if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(fit); ro.observe(canvas); ctx.cleanup(() => ro.disconnect()); }
  else ctx.on(window, "resize", fit);
  requestAnimationFrame(fit);
  return fit;
}
// Small multi-line graph: series = [{ color, data: number[] }], fixed or auto range.
function drawLines(canvas, series, { min, max, zero = true, ref } = {}) {
  const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  let lo = min, hi = max;
  if (lo == null || hi == null) {
    lo = Infinity; hi = -Infinity;
    for (const s of series) for (const v of s.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
    if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  }
  const y = (v) => H - ((v - lo) / (hi - lo)) * (H - 8) - 4;
  const css = getComputedStyle(canvas);
  g.strokeStyle = css.getPropertyValue("--line") || "#8884"; g.lineWidth = 1;
  if (zero && lo < 0 && hi > 0) { g.beginPath(); g.moveTo(0, y(0)); g.lineTo(W, y(0)); g.stroke(); }
  if (ref != null) { g.setLineDash([6, 6]); g.strokeStyle = "#888"; g.beginPath(); g.moveTo(0, y(ref)); g.lineTo(W, y(ref)); g.stroke(); g.setLineDash([]); }
  g.lineWidth = Math.max(1.5, (window.devicePixelRatio || 1) * 1.5);
  for (const s of series) {
    const n = s.data.length; if (n < 2) continue;
    const step = W / Math.max(1, (s.len || n) - 1);
    g.strokeStyle = s.color; g.beginPath();
    s.data.forEach((v, i) => { const px = i * step, py = y(Math.max(lo, Math.min(hi, v))); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
  }
}

/* =============================================================== touch test */
export function touchtest(ctx) {
  let mode = ctx.pref("mode", "trails");
  const canvas = h("canvas.dv3-touch-c", { "aria-label": "Touch area" });
  const hint = h("div.dv3-touch-hint", "Touch here with one or more fingers");
  const area = h("div.dv3-touch", { "data-nav": "off" }, canvas, hint);
  const nowEl = kv("Touching now", "0", { copy: false }), maxEl = kv("Most at once", "0", { copy: false }),
    presEl = kv("Pressure", "—", { copy: false }), covEl = kv("Area covered", "—", { copy: false }), typeEl = kv("Input", "—", { copy: false });
  const active = new Map();
  let maxN = 0, colorN = 0, grid = null, gw = 0, gh = 0, needClear = true;
  const CELL = 24;
  const resetGrid = () => { gw = Math.ceil(canvas.width / CELL) || 1; gh = Math.ceil(canvas.height / CELL) || 1; grid = new Uint8Array(gw * gh); };
  fitCanvas(ctx, canvas, () => { resetGrid(); needClear = true; });
  const g = canvas.getContext("2d");
  const pos = (e) => { const r = canvas.getBoundingClientRect(), dpr = canvas.width / Math.max(1, r.width); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, dpr]; };
  const mark = (x, y, rad) => {
    if (!grid) resetGrid();
    for (let cy = Math.max(0, Math.floor((y - rad) / CELL)); cy <= Math.min(gh - 1, Math.floor((y + rad) / CELL)); cy++)
      for (let cx = Math.max(0, Math.floor((x - rad) / CELL)); cx <= Math.min(gw - 1, Math.floor((x + rad) / CELL)); cx++) grid[cy * gw + cx] = 1;
  };
  const updStats = () => {
    nowEl.set(String(active.size)); maxEl.set(String(maxN));
    if (grid && mode === "paint") { let c = 0; for (const v of grid) c += v; covEl.set(Math.round((c / grid.length) * 100) + "%"); } else covEl.set("Paint mode only");
  };
  const down = (e) => {
    e.preventDefault();
    hint.hidden = true;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    const [x, y] = pos(e);
    active.set(e.pointerId, { x, y, px: x, py: y, color: COLORS[colorN++ % COLORS.length], p: e.pressure });
    maxN = Math.max(maxN, active.size);
    typeEl.set(e.pointerType || "—");
    haptic("tap");
    updStats();
  };
  const move = (e) => {
    const a = active.get(e.pointerId); if (!a) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) {
      const [x, y, dpr] = pos(ev);
      const w = mode === "paint" ? 44 * dpr : 6 * dpr;
      g.strokeStyle = a.color; g.lineWidth = w; g.lineCap = "round";
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(x, y); g.stroke();
      if (mode === "paint") mark(x, y, 22 * dpr);
      a.x = x; a.y = y;
    }
    a.p = e.pressure;
    if (e.pointerType !== "mouse" || e.pressure !== 0.5) presEl.set(fmtN(e.pressure, { max: 2 }));
  };
  const up = (e) => { if (active.delete(e.pointerId)) updStats(); };
  ctx.on(canvas, "pointerdown", down);
  ctx.on(canvas, "pointermove", move);
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) ctx.on(canvas, ev, up);
  ctx.on(canvas, "contextmenu", (e) => e.preventDefault());
  ctx.on(canvas, "touchstart", (e) => e.preventDefault(), { passive: false });
  ctx.raf(() => {
    const W = canvas.width, H = canvas.height;
    if (needClear) { g.clearRect(0, 0, W, H); needClear = false; }
    if (mode === "trails") { g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,0.06)"; g.fillRect(0, 0, W, H); g.restore(); }
    const dpr = window.devicePixelRatio || 1;
    for (const [id, a] of active) {
      g.fillStyle = a.color;
      g.beginPath(); g.arc(a.x, a.y, 26 * dpr, 0, Math.PI * 2); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
      g.font = `${14 * dpr}px system-ui, sans-serif`; g.textAlign = "center"; g.fillStyle = "#fff";
      g.fillText(String([...active.keys()].indexOf(id) + 1), a.x, a.y + 5 * dpr);
    }
  });
  const clear = () => { needClear = true; resetGrid(); maxN = active.size; hint.hidden = false; updStats(); };
  updStats();
  return h("div.stack",
    h("div.row.wrap",
      seg([["trails", "Trails"], ["paint", "Paint (find dead zones)"]], mode, (v) => { mode = v; ctx.setPref("mode", v); clear(); }, "Mode"),
      btn("delete", "Clear", clear, "ghost"),
      btn("fullscreen", "Full screen", () => fullscreen(area), "ghost")),
    area,
    h("div.kvs.kvs-grid.dv3-kv4", nowEl, maxEl, presEl, covEl, typeEl),
    h("p.small.muted", "Most phones track 5-10 fingers. In Paint mode, cover the whole area: any spot that won't colour in is a dead zone. A pressure of 0 or 1 means the screen doesn't report pressure."));
}

/* =============================================================== mouse test */
export function mousetest(ctx) {
  const NAMES = ["Left", "Middle (wheel)", "Right", "Back (side)", "Forward (side)"];
  const counts = [0, 0, 0, 0, 0], last = [0, 0, 0, 0, 0], chatter = [0, 0, 0, 0, 0];
  const btnEls = NAMES.map((n, i) => h("div.dv3-mbtn", { dataset: { b: String(i) } }, h("div.dv3-mbn", n), h("div.dv3-mbc", "0"), h("div.dv3-mbx.small")));
  const area = h("div.dv3-mouse", { tabindex: "0", "aria-label": "Mouse test area: click, double-click and scroll here" },
    h("div.dv3-mouse-msg", "Click, double-click and scroll in this box"), h("div.dv3-mbtns", btnEls));
  const dblEl = kv("Last time between two clicks", "—", { copy: false }), chatEl = kv("Too-fast double clicks", "0", { copy: false });
  const wheelEl = kv("Wheel", "—", { copy: false }), wheelSum = kv("Wheel total (up / down)", "0 / 0", { copy: false });
  const rateEl = kv("Polling rate (move fast)", "—", { copy: false }), maxRateEl = kv("Highest polling rate", "—", { copy: false });
  const warn = h("div.err", { hidden: true, role: "alert" });
  let up = 0, downN = 0, stamps = [], maxRate = 0;
  const setBtn = (i, on) => { const el = btnEls[i]; if (el) el.classList.toggle("on", on); };
  ctx.on(area, "mousedown", (e) => {
    if (e.button > 0) e.preventDefault(); // no autoscroll / navigation from the test area
    const i = e.button; if (i > 4) return;
    const now = e.timeStamp, d = last[i] ? now - last[i] : -1;
    last[i] = now; counts[i]++;
    setBtn(i, true);
    btnEls[i].querySelector(".dv3-mbc").textContent = String(counts[i]);
    if (d >= 0 && d < 1000) {
      dblEl.set(`${Math.round(d)} ms (${NAMES[i].split(" ")[0]})`);
      if (D.isChatter(d)) {
        chatter[i]++;
        chatEl.set(String(chatter.reduce((a, b) => a + b, 0)));
        btnEls[i].querySelector(".dv3-mbx").textContent = `${chatter[i]} too fast`;
        warn.show(`Two ${NAMES[i].split(" ")[0].toLowerCase()} clicks only ${Math.round(d)} ms apart. If you clicked once, the switch may be wearing out ("double-click chatter").`);
      }
    }
  });
  warn.show = (m) => { warn.textContent = m; warn.hidden = !m; };
  ctx.on(area, "mouseup", (e) => { if (e.button > 0) e.preventDefault(); setBtn(e.button, false); });
  ctx.on(area, "mouseleave", () => btnEls.forEach((b) => b.classList.remove("on")));
  ctx.on(area, "contextmenu", (e) => e.preventDefault());
  ctx.on(area, "auxclick", (e) => e.preventDefault());
  ctx.on(area, "wheel", (e) => {
    e.preventDefault();
    const unit = ["px", "lines", "pages"][e.deltaMode] || "";
    if (e.deltaY < 0) up++; else if (e.deltaY > 0) downN++;
    wheelEl.set(`${e.deltaY < 0 ? "▲ up" : e.deltaY > 0 ? "▼ down" : e.deltaX ? (e.deltaX < 0 ? "◀ left" : "▶ right") : "—"} · ${fmtN(Math.abs(e.deltaY || e.deltaX), { max: 1 })} ${unit}`);
    wheelSum.set(`${up} / ${downN}`);
    area.classList.add("wheel"); setTimeout(() => area.classList.remove("wheel"), 120);
  }, { passive: false });
  ctx.on(area, "pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (evs.length) for (const c of evs) stamps.push(c.timeStamp); else stamps.push(e.timeStamp);
    if (stamps.length > 400) stamps = stamps.slice(-400);
  });
  ctx.every(500, () => {
    if (stamps.length < 10) return;
    const recent = stamps.filter((t) => t > performance.now() - 600);
    const r = D.pollingRate(recent);
    if (Number.isFinite(r)) { rateEl.set(`${Math.round(r)} Hz`); if (r > maxRate) { maxRate = r; maxRateEl.set(`${Math.round(r)} Hz`); } }
  });
  return h("div.stack",
    area, warn,
    h("div.kvs.kvs-grid", dblEl, chatEl, wheelEl, wheelSum, rateEl, maxRateEl),
    h("div.row.wrap", btn("repeat", "Reset", () => { counts.fill(0); chatter.fill(0); last.fill(0); up = downN = 0; maxRate = 0; stamps = []; btnEls.forEach((b) => { b.querySelector(".dv3-mbc").textContent = "0"; b.querySelector(".dv3-mbx").textContent = ""; }); [dblEl, wheelEl, rateEl, maxRateEl].forEach((k) => k.set("—")); chatEl.set("0"); wheelSum.set("0 / 0"); warn.show(""); }, "ghost")),
    h("p.small.muted", "Office mice report about 125 Hz, gaming mice 500-1000 Hz or more. Browsers may cap the rate they pass on, so the reading can be lower than the mouse's real rate. Side buttons don't go back a page while you're in the box."));
}

/* ============================================================ refresh rate */
export function refresh(ctx) {
  const hzBig = h("div.dv3-hz", "…");
  const rawEl = kv("Measured", "—", { copy: false }), ftEl = kv("Frame time", "—", { copy: false }), dropEl = kv("Dropped frames", "0", { copy: false }), resEl = kv("Screen", `${screen.width}×${screen.height} @ ${window.devicePixelRatio || 1}×`, { copy: false });
  const graph = h("canvas.dv3-graph", { "aria-label": "Frame time graph" });
  const motion = h("canvas.dv3-motion", { "aria-label": "Moving blocks" });
  fitCanvas(ctx, graph); fitCanvas(ctx, motion);
  let lastTs = 0, iv = [], dropped = 0, pending = [], paused = false, t0 = 0, frameMs = 16.67, hz = 60;
  const SPEEDS = [240, 480, 960];
  ctx.raf((ts) => {
    if (lastTs) { const d = ts - lastTs; if (d > 0 && d < 500) { iv.push(d); pending.push(d); if (iv.length > 240) iv.shift(); } }
    lastTs = ts;
    if (!t0) t0 = ts;
    const g = motion.getContext("2d"), W = motion.width, H = motion.height, dpr = window.devicePixelRatio || 1;
    g.clearRect(0, 0, W, H);
    const lane = H / SPEEDS.length, size = Math.min(lane * 0.6, 60 * dpr);
    g.font = `${12 * dpr}px system-ui, sans-serif`;
    SPEEDS.forEach((s, i) => {
      const yy = i * lane + (lane - size) / 2;
      g.fillStyle = i % 2 ? "rgba(128,128,128,.08)" : "rgba(128,128,128,.16)"; g.fillRect(0, i * lane, W, lane);
      const travel = W + size, x = paused ? W / 2 : (((ts - t0) / 1000) * s * dpr) % travel - size;
      g.fillStyle = COLORS[i]; g.fillRect(x, yy, size, size);
      g.fillStyle = "#fff"; g.fillRect(x + size * 0.42, yy + size * 0.2, size * 0.16, size * 0.6);
      g.fillStyle = "#888"; g.fillText(`${s} px/s`, 8 * dpr, i * lane + 16 * dpr);
    });
  });
  ctx.every(500, () => {
    if (iv.length < 20) return;
    const raw = D.medianHz(iv.slice(-120));
    hz = D.snapHz(raw); frameMs = 1000 / raw;
    dropped += D.droppedFrames(pending, frameMs); pending = [];
    hzBig.textContent = `${hz} Hz`;
    rawEl.set(`${fmtN(raw, { max: 1 })} Hz`);
    ftEl.set(`${fmtN(frameMs, { max: 2 })} ms`);
    dropEl.set(String(dropped));
    drawLines(graph, [{ color: getComputedStyle(graph).getPropertyValue("--accent") || "#2f6fed", data: iv.slice(-240), len: 240 }], { min: 0, max: Math.max(frameMs * 3, 40), zero: false, ref: frameMs });
  });
  return h("div.stack",
    h("div.dv3-hzbox", hzBig, h("div.small.muted", "Refresh rate this browser is drawing at")),
    h("div.kvs.kvs-grid", rawEl, ftEl, dropEl, resEl),
    card(h("h3", "Motion test"), motion,
      h("div.row.wrap", toggle("Freeze blocks", false, (v) => { paused = v; })),
      h("p.small.muted", "The white bar should stay crisp. Smearing or a trailing shadow is motion blur or ghosting; a block that jumps is stutter.")),
    card(h("h3", "Frame times"), graph, h("p.small.muted", "Each point is one frame. A flat line at the dashed level is smooth; spikes are dropped frames.")),
    h("p.small.muted", "Laptops on battery and browsers in power-saving mode may draw at a lower rate than the screen supports. Close other tabs for a steadier reading."));
}

/* ================================================================== sensors */
export function sensors(ctx) {
  const err = errorBox();
  const status = h("p.small.muted", "Press Start to read the motion sensors.");
  const accEl = kv("Acceleration with gravity (x, y, z)", "—", { mono: true }), linEl = kv("Acceleration without gravity", "—", { mono: true }),
    rotEl = kv("Rotation rate (α, β, γ °/s)", "—", { mono: true }), oriEl = kv("Orientation (α compass, β front/back, γ left/right)", "—", { mono: true }),
    gEl = kv("G-force now", "—", { big: true }), peakEl = kv("Peak G-force", "—", { big: true }), rateEl = kv("Updates", "—", { copy: false });
  const graph = h("canvas.dv3-graph", { "aria-label": "Acceleration graph" });
  fitCanvas(ctx, graph);
  const xs = [], ys = [], zs = [];
  let peak = 0, running = false, got = false, count = 0, lastCount = 0;
  const f = (v) => (v == null ? "—" : (v >= 0 ? " " : "") + v.toFixed(2));
  const motion = (e) => {
    const a = e.accelerationIncludingGravity || {}, l = e.acceleration || {}, r = e.rotationRate || {};
    if (a.x == null && l.x == null && r.alpha == null) return; // desktops fire one empty event
    got = true; count++;
    accEl.set(`${f(a.x)}  ${f(a.y)}  ${f(a.z)} m/s²`);
    linEl.set(l.x == null ? "Not reported" : `${f(l.x)}  ${f(l.y)}  ${f(l.z)} m/s²`);
    rotEl.set(r.alpha == null ? "No gyroscope" : `${f(r.alpha)}  ${f(r.beta)}  ${f(r.gamma)}`);
    const gv = D.gForce(a.x, a.y, a.z);
    gEl.set(fmtN(gv, { max: 2 }) + " g");
    if (gv > peak) { peak = gv; peakEl.set(fmtN(peak, { max: 2 }) + " g"); }
    xs.push(a.x || 0); ys.push(a.y || 0); zs.push(a.z || 0);
    if (xs.length > 200) { xs.shift(); ys.shift(); zs.shift(); }
  };
  const orient = (e) => { if (e.beta == null) return; got = true; oriEl.set(`${f(e.alpha)}°  ${f(e.beta)}°  ${f(e.gamma)}°`); };
  const start = async () => {
    if (running) return;
    err.show("");
    if (typeof DeviceMotionEvent === "undefined" && typeof DeviceOrientationEvent === "undefined") { err.show("This browser has no motion sensor support."); return; }
    try {
      if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
        const p = await DeviceMotionEvent.requestPermission();
        if (p !== "granted") { err.show("Motion sensor permission was denied. Allow Motion & Orientation access in your browser settings."); return; }
        if (typeof DeviceOrientationEvent.requestPermission === "function") await DeviceOrientationEvent.requestPermission().catch(() => {});
      }
    } catch { err.show("Couldn't get permission for the motion sensors."); return; }
    running = true;
    ctx.on(window, "devicemotion", motion);
    ctx.on(window, "deviceorientation", orient);
    status.textContent = "Listening… tilt or shake the device.";
    setTimeout(() => { if (!got && running) { status.textContent = ""; err.show("No readings arrived. This device probably has no motion sensors (desktops and most laptops don't)."); } }, 2500);
  };
  ctx.every(250, () => {
    if (!got) return;
    drawLines(graph, [{ color: "#e53935", data: xs, len: 200 }, { color: "#1f9d6b", data: ys, len: 200 }, { color: "#2f6fed", data: zs, len: 200 }], { min: -20, max: 20 });
  });
  ctx.every(1000, () => { if (got) { rateEl.set(`${count - lastCount} a second`); lastCount = count; } });
  return h("div.stack.narrow",
    h("div.row.wrap", btn("play", "Start", start, "primary"), btn("repeat", "Reset peak", () => { peak = 0; peakEl.set("—"); }, "ghost")),
    status, err,
    h("div.kvs", gEl, peakEl, accEl, linEl, rotEl, oriEl, rateEl),
    card(h("h3", "Acceleration"), graph, h("div.row.wrap.small", h("span", { style: { color: "#e53935" } }, "■ x (left/right)"), h("span", { style: { color: "#1f9d6b" } }, "■ y (up/down)"), h("span", { style: { color: "#2f6fed" } }, "■ z (front/back)"))),
    h("p.small.muted", "Lying flat and still, a phone reads about 9.8 m/s² (1 g) on z. Readings come straight from the device and are not stored."));
}

/* ====================================================================== gps */
export function gps(ctx) {
  const err = errorBox();
  const status = h("p.small.muted", "Press Start and allow location access.");
  const ddEl = kv("Latitude, longitude", "—", { big: true, mono: true }), dmsEl = kv("Degrees, minutes, seconds", "—", { mono: true }),
    accEl = kv("Accuracy", "—"), bestEl = kv("Best accuracy so far", "—"), altEl = kv("Altitude", "—"), spdEl = kv("Speed", "—"),
    hdgEl = kv("Heading", "—"), timeEl = kv("Last fix", "—", { copy: false }), nEl = kv("Fixes received", "0", { copy: false });
  let watch = null, last = null, best = Infinity, n = 0;
  const dist = (m) => !Number.isFinite(m) ? "—" : (imperial() ? `±${fmtN(m * 3.28084, { max: 0 })} ft` : `±${fmtN(m, { max: m < 10 ? 1 : 0 })} m`);
  const height = (m) => !Number.isFinite(m) ? "—" : (imperial() ? `${fmtN(m * 3.28084, { max: 0 })} ft` : `${fmtN(m, { max: 1 })} m`);
  const ok = (p) => {
    const c = p.coords; n++; last = c;
    err.show("");
    status.textContent = "Updating live. Accuracy usually improves over the first minute outdoors.";
    ddEl.set(`${c.latitude.toFixed(6)}, ${c.longitude.toFixed(6)}`);
    dmsEl.set(`${D.toDMS(c.latitude, true)}, ${D.toDMS(c.longitude, false)}`);
    accEl.set(dist(c.accuracy));
    if (c.accuracy < best) { best = c.accuracy; bestEl.set(dist(best)); }
    altEl.set(c.altitude == null ? "Not reported" : height(c.altitude) + (c.altitudeAccuracy != null ? ` (${dist(c.altitudeAccuracy)})` : ""));
    spdEl.set(c.speed == null || Number.isNaN(c.speed) ? "Not reported (moving needed)" : imperial() ? `${fmtN(c.speed * 2.23694, { max: 1 })} mph` : `${fmtN(c.speed * 3.6, { max: 1 })} km/h`);
    hdgEl.set(c.heading == null || Number.isNaN(c.heading) ? "Not reported (moving needed)" : `${Math.round(D.normHeading(c.heading)) % 360}° ${D.cardinal16(c.heading)}`);
    timeEl.set(new Date(p.timestamp).toLocaleTimeString());
    nEl.set(String(n));
  };
  const fail = (e) => {
    const msg = e && e.code === 1 ? "Location permission was denied. Allow it in your browser's site settings, then press Start again."
      : e && e.code === 3 ? "No location fix yet (timed out). Move near a window or outdoors and try again."
      : "Your location isn't available right now. Check that location services are on for this device.";
    err.show(msg); status.textContent = "";
    stop();
  };
  const stop = () => { if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; } };
  ctx.cleanup(stop);
  const start = () => {
    if (!("geolocation" in navigator)) { err.show("This browser can't get your location."); return; }
    if (!window.isSecureContext) { err.show("Location only works on a secure (https) page."); return; }
    stop(); err.show(""); status.textContent = "Finding your position…";
    try { watch = navigator.geolocation.watchPosition(ok, fail, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }); }
    catch { fail({ code: 2 }); }
  };
  const text = () => (last ? `${last.latitude.toFixed(6)}, ${last.longitude.toFixed(6)} (±${Math.round(last.accuracy)} m)\ngeo:${last.latitude.toFixed(6)},${last.longitude.toFixed(6)}` : "");
  return h("div.stack.narrow",
    h("div.row.wrap", btn("myLocation", "Start", start, "primary"), btn("pause", "Stop", () => { stop(); status.textContent = "Stopped."; }, "ghost"),
      btn("check", "Copy coordinates", () => { if (last) copyText(`${last.latitude.toFixed(6)}, ${last.longitude.toFixed(6)}`); else toast("No position yet."); }, "ghost")),
    status, err,
    h("div.kvs", ddEl, dmsEl, accEl, bestEl, altEl, spdEl, hdgEl, timeEl, nEl),
    shareRow(text, { title: "My location" }),
    h("p.small.muted", "Your position comes from your device (GPS, Wi-Fi or mobile network) and isn't sent anywhere by this tool. Indoors, accuracy can be hundreds of metres."));
}

/* ====================================================================== ppi */
const RES = [["", "Choose a common resolution…"], ["1280x720", "HD 720p · 1280×720"], ["1366x768", "Laptop · 1366×768"], ["1920x1080", "Full HD 1080p · 1920×1080"],
  ["1920x1200", "WUXGA · 1920×1200"], ["2560x1440", "QHD 1440p · 2560×1440"], ["2560x1600", "WQXGA · 2560×1600"], ["3440x1440", "Ultrawide · 3440×1440"], ["2560x1080", "Ultrawide · 2560×1080"],
  ["3840x2160", "4K UHD · 3840×2160"], ["5120x2880", "5K · 5120×2880"], ["7680x4320", "8K · 7680×4320"], ["5120x1440", "Super ultrawide · 5120×1440"],
  ["2532x1170", "Phone · 2532×1170"], ["2400x1080", "Phone · 2400×1080"], ["2732x2048", "Tablet · 2732×2048"]];
export function ppi(ctx) {
  const dpr = window.devicePixelRatio || 1;
  const sw = Math.round(screen.width * dpr), sh = Math.round(screen.height * dpr);
  const guess = device.form === "phone" ? 6.1 : device.form === "tablet" ? 11 : device.form === "tv" ? 55 : 24;
  const v = ctx.pref("v", { w: String(sw), hh: String(sh), d: String(guess) });
  let unit = ctx.pref("unit", "in");
  const w = num({ value: v.w, "aria-label": "Width in pixels" }), hh = num({ value: v.hh, "aria-label": "Height in pixels" }), d = num({ value: v.d, "aria-label": "Diagonal" });
  const res = h("div.stack");
  const dLabel = h("span", unit === "in" ? "Diagonal (inches)" : "Diagonal (cm)");
  const calc = () => {
    ctx.setPref("v", { w: w.value, hh: hh.value, d: d.value });
    const W = parseNum(w.value), H = parseNum(hh.value); let diag = parseNum(d.value);
    if (unit === "cm") diag /= 2.54;
    if (!(W > 0 && H > 0 && diag > 0)) { res.replaceChildren(emptyNote("Enter the resolution and the diagonal size.")); return; }
    const r = D.screenPPI(W, H, diag), ar = D.aspectRatio(W, H);
    if (!r || !ar) { res.replaceChildren(emptyNote("Those numbers are out of range. Use a resolution up to 1,000,000 pixels and a real screen size.")); return; }
    const len = (inch) => `${fmtN(inch, { max: 2 })} in · ${fmtN(inch * 2.54, { max: 1 })} cm`;
    const far = (inch) => (inch > 60 ? `${fmtN(inch / 12, { max: 1 })} ft · ${fmtN(inch * 0.0254, { max: 2 })} m` : `${fmtN(inch, { max: 1 })} in · ${fmtN(inch * 2.54, { max: 0 })} cm`);
    res.replaceChildren(kvList([
      kv("Pixel density", `${fmtN(r.ppi, { max: 2 })} PPI`, { big: true }),
      kv("Aspect ratio", ar.name && ar.name !== ar.exact ? `${ar.exact} (≈ ${ar.name})` : ar.exact),
      kv("Width × height", `${len(r.widthIn)}  ×  ${len(r.heightIn)}`),
      kv("Dot pitch (pixel size)", `${fmtN(r.dotPitchMm, { max: 4 })} mm`),
      kv("Total pixels", `${fmtN(W * H)} (${fmtN(r.megapixels, { max: 2 })} MP)`),
      kv("Pixels stop being visible beyond", far(r.retinaIn)),
      kv("Screen area", `${fmtN(r.areaIn2, { max: 1 })} sq in · ${fmtN(r.areaIn2 * 6.4516, { max: 0 })} cm²`)]),
      shareRow(() => `${W}×${H} at ${fmtN(diag, { max: 2 })}": ${fmtN(r.ppi, { max: 2 })} PPI, ${ar.exact}${ar.name && ar.name !== ar.exact ? ` (≈${ar.name})` : ""}, ${fmtN(r.widthIn, { max: 2 })}×${fmtN(r.heightIn, { max: 2 })} in`));
  };
  [w, hh, d].forEach((e) => e.addEventListener("input", calc));
  const preset = select(RES, "", (val) => { if (!val) return; const [a, b] = val.split("x"); w.value = a; hh.value = b; calc(); }, { "aria-label": "Common resolutions" });
  calc();
  return h("div.stack.narrow",
    h("div.grid3", field("Width (pixels)", w), field("Height (pixels)", hh), h("label.field", dLabel, d)),
    h("div.row.wrap", preset,
      seg([["in", "Inches"], ["cm", "cm"]], unit, (u) => { const x = parseNum(d.value); if (x > 0) d.value = String(+(u === "cm" ? x * 2.54 : x / 2.54).toFixed(2)); unit = u; ctx.setPref("unit", u); dLabel.textContent = u === "in" ? "Diagonal (inches)" : "Diagonal (cm)"; calc(); }, "Diagonal unit"),
      btn("devices", "This screen", () => { w.value = String(sw); hh.value = String(sh); calc(); }, "ghost sm")),
    h("p.small.muted", `This screen reports ${sw}×${sh} physical pixels (${screen.width}×${screen.height} at ${dpr}× scaling). Browsers can't read the real size, so enter your screen's diagonal.`),
    res);
}
