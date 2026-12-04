/* =============================================================================
   FreeArithmetic study tools: interactive maths & reference tools.
     export const TOOLS = [{ id, name, icon, desc, mount(root, ctx) -> cleanup }]
   ctx = { reducedMotion, lowEnd, toast(msg) }
   Every control is a real <button>/<input>/<select> (keyboard, TV remote and
   gamepad friendly). Styles: ui/tools.css (classes "tl-"), loaded on first mount.
   ============================================================================= */
import { h } from "../../core/core.js";
import { compile } from "../engine/expr.js";
import { renderVisual } from "../engine/visual.js";

/* ------------------------------------------------------------------ helpers */
function ensureCss() {
  if (typeof document === "undefined" || document.querySelector("link[data-tl-css]")) return;
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("./tools.css", import.meta.url).href; l.dataset.tlCss = "";
  document.head.append(l);
}
const btn = (label, onclick, cls = "", attrs = {}) => h("button.tl-btn" + (cls ? "." + cls.split(" ").filter(Boolean).join(".") : ""), { type: "button", onclick, ...attrs }, label);
const numInput = (value, oninput, attrs = {}) => h("input.tl-input.tl-num", { type: "number", value: String(value), inputmode: "decimal", oninput, ...attrs });
const field = (label, input) => h("label.tl-field", h("span.tl-field-label", label), input);
const toastOf = (ctx) => (msg) => { try { (ctx && ctx.toast ? ctx.toast : () => {})(msg); } catch { /* ignore */ } };
function fmt(x, sig = 12) {
  if (typeof x !== "number") return String(x);
  if (Number.isNaN(x)) return "undefined";
  if (!Number.isFinite(x)) return x > 0 ? "∞" : "−∞";
  if (Math.abs(x) < 1e-12) return "0";
  const a = Math.abs(x);
  if (a >= 1e12 || a < 1e-6) return x.toExponential(Math.min(sig - 1, 8)).replace(/\.?0+e/, "e").replace("e+", "e");
  return String(Number(x.toPrecision(sig)));
}
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
function cssVar(el, name, fallback) {
  try { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fallback; } catch { return fallback; }
}
// Calls fn when the element's WIDTH changes (height follows from it, so no feedback loop).
function onResize(el, fn) {
  let lastW = -1, raf = 0;
  const check = () => { raf = 0; const w = Math.round(el.getBoundingClientRect().width); if (w !== lastW) { lastW = w; fn(); } };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(check); };
  let ro = null;
  if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(schedule); ro.observe(el); }
  window.addEventListener("resize", schedule);
  return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", schedule); if (raf) cancelAnimationFrame(raf); };
}
function nice(x) {
  if (!(x > 0) || !isFinite(x)) return 1;
  const e = 10 ** Math.floor(Math.log10(x)), f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}

// Turn calculator-style text into expr.js syntax (symbols, degree mode, ans/memory, n!)
function findClose(s, i) { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (d === 0) return j; } } return -1; }
function degWrap(s) {
  let out = "", i = 0;
  while (i < s.length) {
    const m = /^(a(?:sin|cos|tan)|sin|cos|tan|sec|csc|cot)\(/.exec(s.slice(i));
    const prev = i ? s[i - 1] : "";
    if (m && !/[a-z]/i.test(prev)) {
      const open = i + m[1].length, close = findClose(s, open);
      const inner = degWrap(close < 0 ? s.slice(open + 1) : s.slice(open + 1, close));
      out += m[1][0] === "a" ? `(180/pi*${m[1]}(${inner}))` : `${m[1]}(pi/180*(${inner}))`;
      i = close < 0 ? s.length : close + 1;
    } else { out += s[i]; i++; }
  }
  return out;
}
function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) return NaN;
  if (n > 170) return Infinity;
  let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
}
function toExpr(text, { deg = false, ans = 0, mem = 0 } = {}) {
  let s = String(text).trim()
    .replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/\bans\b/gi, `(${ans})`).replace(/\bmem\b/gi, `(${mem})`).replace(/(\d+(?:\.\d+)?|\))\s*%/g, "($1/100)");
  // n!  and (expr)!
  for (let guard = 0; guard < 20 && s.includes("!"); guard++) {
    const m = /(\d+(?:\.\d+)?)!/.exec(s);
    if (m) { s = s.slice(0, m.index) + `(${factorial(Number(m[1]))})` + s.slice(m.index + m[0].length); continue; }
    const k = s.indexOf(")!");
    if (k < 0) break;
    let d = 0, j = k;
    for (; j >= 0; j--) { if (s[j] === ")") d++; else if (s[j] === "(") { d--; if (d === 0) break; } }
    if (j < 0) break;
    const v = evalExpr(s.slice(j, k + 1), {});
    s = s.slice(0, j) + `(${factorial(v)})` + s.slice(k + 2);
  }
  return deg ? degWrap(s) : s;
}
function evalExpr(src, scope = {}) {
  const f = compile(src);
  const v = f(scope);
  if (typeof v === "number") return v;
  if (v && typeof v.re === "number") return Math.abs(v.im || 0) < 1e-12 ? v.re : NaN;
  return Number(v);
}
const cleanFn = (s) => String(s).trim().replace(/^(?:y|f\s*\(\s*x\s*\)|[a-z]\d?\s*\(\s*x\s*\))\s*=\s*/i, "");

/* =============================================================== calculator */
function mountCalc(root, ctx) {
  const toast = toastOf(ctx);
  let deg = (() => { try { return localStorage.getItem("freemath.calc.deg") === "1"; } catch { return false; } })();
  let ans = 0, mem = 0, hist = [], hPos = -1;
  const input = h("input.tl-input.tl-calc-in", { type: "text", inputmode: "text", autocomplete: "off", spellcheck: false, "aria-label": "Expression", placeholder: "e.g. 2(3+4)^2 or sin(30)" });
  const out = h("output.tl-calc-out", { "aria-live": "polite" }, "0");
  const histEl = h("ol.tl-calc-hist", { "aria-label": "History" });
  const modeBtn = btn(deg ? "DEG" : "RAD", () => { deg = !deg; modeBtn.textContent = deg ? "DEG" : "RAD"; modeBtn.setAttribute("aria-pressed", String(deg)); try { localStorage.setItem("freemath.calc.deg", deg ? "1" : "0"); } catch { /* ignore */ } preview(); }, "tl-mode", { "aria-pressed": String(deg), title: "Degrees / radians" });
  const memEl = h("span.tl-calc-mem", "");
  const showMem = () => { memEl.textContent = mem ? "M = " + fmt(mem) : ""; };
  const compute = (text) => evalExpr(toExpr(text, { deg, ans, mem }));
  function preview() {
    const t = input.value.trim();
    if (!t) { out.textContent = fmt(ans); out.classList.remove("tl-err"); return; }
    try { const v = compute(t); out.textContent = "= " + fmt(v); out.classList.remove("tl-err"); } catch { out.textContent = "…"; }
  }
  function equals() {
    const t = input.value.trim();
    if (!t) return;
    try {
      const v = compute(t);
      ans = v; hist.unshift({ t, v }); hist = hist.slice(0, 50); hPos = -1;
      out.textContent = fmt(v); out.classList.remove("tl-err");
      renderHist();
      input.value = "";
    } catch (e) { out.textContent = "Check the expression"; out.classList.add("tl-err"); toast("Couldn't read that expression"); }
  }
  function renderHist() {
    histEl.replaceChildren(...hist.map((x) => h("li", btn([h("span.tl-hist-q", x.t), h("span.tl-hist-a", "= " + fmt(x.v))], () => { input.value = x.t; input.focus(); preview(); }, "tl-hist-item", { title: "Use again" }))));
  }
  const insert = (s, back = 0) => {
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    input.value = input.value.slice(0, a) + s + input.value.slice(b);
    const p = a + s.length - back;
    input.focus({ preventScroll: true });
    try { input.setSelectionRange(p, p); } catch { /* ignore */ }
    preview();
  };
  const del = () => {
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    if (a !== b) input.value = input.value.slice(0, a) + input.value.slice(b);
    else if (a > 0) { input.value = input.value.slice(0, a - 1) + input.value.slice(a); try { input.setSelectionRange(a - 1, a - 1); } catch { /* ignore */ } }
    preview();
  };
  const fnKey = (label, ins, back = 1, title) => btn(label, () => insert(ins, back), "tl-key tl-fn", { title: title || ins });
  const k = (label, ins = label, cls = "") => btn(label, () => insert(ins, 0), "tl-key " + cls);
  const keys = h("div.tl-keys.tl-calc-keys",
    fnKey("sin", "sin()"), fnKey("cos", "cos()"), fnKey("tan", "tan()"), fnKey("√", "sqrt()", 1, "square root"), fnKey("x²", "^2", 0, "square"),
    fnKey("sin⁻¹", "asin()"), fnKey("cos⁻¹", "acos()"), fnKey("tan⁻¹", "atan()"), fnKey("∛", "cbrt()", 1, "cube root"), fnKey("xʸ", "^", 0, "power"),
    fnKey("ln", "ln()"), fnKey("log", "log()"), fnKey("eˣ", "exp()"), fnKey("|x|", "abs()", 1, "absolute value"), fnKey("n!", "!", 0, "factorial"),
    k("π", "pi", "tl-fn"), k("e", "e", "tl-fn"), k("("), k(")"), btn("⌫", del, "tl-key tl-op", { "aria-label": "Delete" }),
    k("7"), k("8"), k("9"), k("÷", "/", "tl-op"), btn("AC", () => { input.value = ""; preview(); input.focus(); }, "tl-key tl-danger", { "aria-label": "Clear" }),
    k("4"), k("5"), k("6"), k("×", "*", "tl-op"), k("%", "%", "tl-op"),
    k("1"), k("2"), k("3"), k("−", "-", "tl-op"), k("Ans", "ans", "tl-fn"),
    k("0"), k("."), k("E", "*10^", "tl-fn"), k("+", "+", "tl-op"), btn("=", equals, "tl-key tl-eq", { "aria-label": "Equals" }),
  );
  const memRow = h("div.tl-row.tl-calc-memrow", modeBtn,
    btn("MC", () => { mem = 0; showMem(); }, "tl-sm", { title: "Memory clear" }),
    btn("MR", () => insert("mem", 0), "tl-sm", { title: "Memory recall" }),
    btn("M+", () => { try { mem += input.value.trim() ? compute(input.value) : ans; showMem(); } catch { toast("Nothing to add"); } }, "tl-sm", { title: "Add to memory" }),
    btn("M−", () => { try { mem -= input.value.trim() ? compute(input.value) : ans; showMem(); } catch { toast("Nothing to subtract"); } }, "tl-sm", { title: "Subtract from memory" }),
    memEl);
  input.addEventListener("input", preview);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); equals(); }
    else if (e.key === "Escape" && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; preview(); }
    else if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); hPos = Math.min(hist.length - 1, hPos + 1); input.value = hist[hPos].t; preview(); }
    else if (e.key === "ArrowDown" && hPos >= 0) { e.preventDefault(); hPos--; input.value = hPos >= 0 ? hist[hPos].t : ""; preview(); }
  });
  root.append(h("div.tl-calc", h("div.tl-calc-screen", input, out), memRow, keys, h("details.tl-calc-histbox", { open: true }, h("summary", "History"), histEl),
    h("p.tl-hint", "Type or tap. Enter = evaluate, ↑/↓ = history. Implicit multiplication works: 2π, 3(x+1). DEG/RAD switches angle units.")));
  showMem(); preview();
  return () => {};
}

/* ========================================================= graphing calculator */
const FN_COLORS = ["#2563eb", "#ea580c", "#16a34a", "#db2777", "#7c3aed", "#0891b2"];
function mountGraph(root, ctx) {
  const toast = toastOf(ctx);
  let view = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };
  const fns = [];
  let trace = false, traceX = 0, traceI = 0, marks = [];
  const canvas = h("canvas.tl-graph-canvas", { tabindex: "0", "aria-label": "Graph. Drag to pan, wheel or pinch to zoom, arrow keys pan (or move the trace point), plus and minus zoom.", role: "img", "data-nav": "off" });
  const wrap = h("div.tl-graph-wrap", canvas);
  const readout = h("output.tl-graph-readout", { "aria-live": "polite" }, "");
  const list = h("div.tl-graph-fns");
  const results = h("div.tl-graph-results", { "aria-live": "polite" });
  const tableBox = h("div.tl-graph-table");
  let dpr = 1, W = 300, H = 300;

  function addFn(src = "") {
    if (fns.length >= 6) { toast("Up to 6 functions"); return; }
    const color = FN_COLORS.find((c) => !fns.some((f) => f.color === c)) || FN_COLORS[0];
    const item = { src, f: null, color, err: false, show: true };
    const inp = h("input.tl-input.tl-graph-in", { type: "text", value: src, spellcheck: false, autocomplete: "off", placeholder: "e.g. x^2 - 3", "aria-label": `Function ${fns.length + 1}` });
    const sw = h("button.tl-swatch", { type: "button", style: { background: color }, title: "Show / hide", "aria-label": "Show or hide this graph", "aria-pressed": "true",
      onclick: () => { item.show = !item.show; sw.setAttribute("aria-pressed", String(item.show)); sw.classList.toggle("tl-off", !item.show); draw(); } });
    const rm = btn("✕", () => { const i = fns.indexOf(item); if (i >= 0) fns.splice(i, 1); row.remove(); relabel(); marks = []; results.textContent = ""; draw(); table(); }, "tl-sm tl-ghost", { "aria-label": "Remove function" });
    const lab = h("span.tl-graph-lab", "");
    const row = h("div.tl-graph-row", sw, lab, inp, rm);
    item.lab = lab; item.inp = inp;
    const parse = () => {
      item.src = inp.value;
      const s = cleanFn(inp.value);
      if (!s) { item.f = null; item.err = false; }
      else { try { const g = compile(s); g({ x: 0.5 }); item.f = g; item.err = false; } catch { item.f = null; item.err = true; } }
      row.classList.toggle("tl-bad", item.err);
      marks = []; draw(); table();
    };
    inp.addEventListener("input", parse);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addFn(""); } });
    fns.push(item); list.append(row); relabel(); parse();
    return inp;
  }
  function relabel() { fns.forEach((f, i) => { f.lab.textContent = `y${i + 1} =`; f.inp.setAttribute("aria-label", `Function y${i + 1}`); }); }
  const val = (it, x) => { if (!it.f) return NaN; try { const y = it.f({ x }); return typeof y === "number" ? y : (y && typeof y.re === "number" && Math.abs(y.im || 0) < 1e-12 ? y.re : NaN); } catch { return NaN; } };
  const X = (x) => ((x - view.xmin) / (view.xmax - view.xmin)) * W, Y = (y) => ((view.ymax - y) / (view.ymax - view.ymin)) * H;
  const wx = (px) => view.xmin + (px / W) * (view.xmax - view.xmin), wy = (py) => view.ymax - (py / H) * (view.ymax - view.ymin);

  function resize() {
    const r = wrap.getBoundingClientRect();
    W = Math.max(200, Math.round(r.width)); H = Math.max(200, Math.round(Math.min(r.width * 0.75, Math.max(260, window.innerHeight * 0.55))));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    // keep the scale square-ish: adjust y range to the aspect ratio around the centre
    const cy = (view.ymin + view.ymax) / 2, xr = view.xmax - view.xmin, yr = xr * (H / W);
    view.ymin = cy - yr / 2; view.ymax = cy + yr / 2;
    draw();
  }
  function draw() {
    const g = canvas.getContext("2d");
    if (!g) return;
    const text = cssVar(root, "--text", "#15171c"), muted = cssVar(root, "--muted", "#6b7280"), line = cssVar(root, "--line", "#e4e6eb"), panel = cssVar(root, "--panel", "#ffffff");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = panel; g.fillRect(0, 0, W, H);
    const xr = view.xmax - view.xmin, yr = view.ymax - view.ymin;
    const sx = nice(xr / 12), sy = nice(yr / 9);
    g.lineWidth = 1; g.strokeStyle = line; g.beginPath();
    for (let x = Math.ceil(view.xmin / sx) * sx; x <= view.xmax; x += sx) { const p = Math.round(X(x)) + 0.5; g.moveTo(p, 0); g.lineTo(p, H); }
    for (let y = Math.ceil(view.ymin / sy) * sy; y <= view.ymax; y += sy) { const p = Math.round(Y(y)) + 0.5; g.moveTo(0, p); g.lineTo(W, p); }
    g.stroke();
    const ax = Y(0), ay = X(0);
    g.strokeStyle = text; g.lineWidth = 1.5; g.beginPath();
    if (ax >= 0 && ax <= H) { g.moveTo(0, ax); g.lineTo(W, ax); }
    if (ay >= 0 && ay <= W) { g.moveTo(ay, 0); g.lineTo(ay, H); }
    g.stroke();
    g.fillStyle = muted; g.font = "12px system-ui, sans-serif";
    const lx = Math.min(Math.max(ax + 4, 2), H - 16), ly = Math.min(Math.max(ay - 4, 30), W - 2);
    g.textAlign = "center"; g.textBaseline = "top";
    for (let x = Math.ceil(view.xmin / sx) * sx; x <= view.xmax; x += sx) if (Math.abs(x) > sx / 2 && X(x) > 12 && X(x) < W - 12) g.fillText(fmt(x, 6), X(x), lx);
    g.textAlign = "right"; g.textBaseline = "middle";
    for (let y = Math.ceil(view.ymin / sy) * sy; y <= view.ymax; y += sy) if (Math.abs(y) > sy / 2 && Y(y) > 8 && Y(y) < H - 8) g.fillText(fmt(y, 6), ly, Y(y));
    // curves
    const N = Math.min(1600, W * 2);
    for (const it of fns) {
      if (!it.f || !it.show) continue;
      g.strokeStyle = it.color; g.lineWidth = 2.5; g.beginPath();
      let pen = false, py = null;
      for (let i = 0; i <= N; i++) {
        const x = view.xmin + (i / N) * xr, y = val(it, x);
        if (!Number.isFinite(y)) { pen = false; py = null; continue; }
        const yc = Math.max(view.ymin - yr * 4, Math.min(view.ymax + yr * 4, y));
        if (py !== null && Math.abs(yc - py) > yr * 1.5) pen = false;
        if (pen) g.lineTo(X(x), Y(yc)); else g.moveTo(X(x), Y(yc));
        pen = true; py = yc;
      }
      g.stroke();
    }
    for (const m of marks) {
      g.fillStyle = panel; g.strokeStyle = text; g.lineWidth = 2;
      g.beginPath(); g.arc(X(m.x), Y(m.y), 5, 0, 7); g.fill(); g.stroke();
    }
    if (trace) {
      const it = fns[traceI];
      const y = it ? val(it, traceX) : NaN;
      g.strokeStyle = muted; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(X(traceX), 0); g.lineTo(X(traceX), H); g.stroke(); g.setLineDash([]);
      if (Number.isFinite(y)) { g.fillStyle = it.color; g.beginPath(); g.arc(X(traceX), Y(y), 6, 0, 7); g.fill(); }
      readout.textContent = it ? `y${traceI + 1}(${fmt(traceX, 6)}) = ${Number.isFinite(y) ? fmt(y, 8) : "undefined"}` : "Add a function to trace";
    }
  }
  // pointer pan / pinch
  const ptrs = new Map();
  let pinch0 = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), view: { ...view }, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
    if (trace && ptrs.size === 1) { traceX = wx(e.offsetX); draw(); }
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (trace && e.pointerType === "mouse") { traceX = wx(e.offsetX); draw(); } return; }
    if (ptrs.size === 1) {
      if (trace) { traceX = wx(e.offsetX); p.x = e.offsetX; p.y = e.offsetY; draw(); return; }
      const dx = ((e.offsetX - p.x) / W) * (view.xmax - view.xmin), dy = ((e.offsetY - p.y) / H) * (view.ymax - view.ymin);
      view.xmin -= dx; view.xmax -= dx; view.ymin += dy; view.ymax += dy;
      p.x = e.offsetX; p.y = e.offsetY; draw();
    } else if (ptrs.size === 2 && pinch0) {
      p.x = e.offsetX; p.y = e.offsetY;
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, k = pinch0.d / d;
      const v0 = pinch0.view, cxw = v0.xmin + (pinch0.cx / W) * (v0.xmax - v0.xmin), cyw = v0.ymax - (pinch0.cy / H) * (v0.ymax - v0.ymin);
      view = { xmin: cxw - (cxw - v0.xmin) * k, xmax: cxw + (v0.xmax - cxw) * k, ymin: cyw - (cyw - v0.ymin) * k, ymax: cyw + (v0.ymax - cyw) * k };
      draw();
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const step = (view.xmax - view.xmin) / (trace ? 100 : 10), stepY = (view.ymax - view.ymin) / 10;
    const k = e.key;
    if (trace && (k === "ArrowLeft" || k === "ArrowRight")) traceX += k === "ArrowLeft" ? -step : step;
    else if (trace && (k === "ArrowUp" || k === "ArrowDown")) { if (fns.length) traceI = (traceI + (k === "ArrowUp" ? 1 : fns.length - 1)) % fns.length; }
    else if (k === "ArrowLeft") pan(-step, 0); else if (k === "ArrowRight") pan(step, 0);
    else if (k === "ArrowUp") pan(0, stepY); else if (k === "ArrowDown") pan(0, -stepY);
    else if (k === "+" || k === "=") zoomAt(1 / 1.25); else if (k === "-" || k === "_") zoomAt(1.25);
    else return;
    e.preventDefault(); draw();
  });
  function pan(dx, dy) { view.xmin += dx; view.xmax += dx; view.ymin += dy; view.ymax += dy; draw(); }
  function zoomAt(k, px = W / 2, py = H / 2) {
    const cx = wx(px), cy = wy(py);
    view = { xmin: cx - (cx - view.xmin) * k, xmax: cx + (view.xmax - cx) * k, ymin: cy - (cy - view.ymin) * k, ymax: cy + (view.ymax - cy) * k };
    draw();
  }
  function analyse() {
    const out = [];
    const N = 1000, xr = view.xmax - view.xmin;
    const scan = (fn, label) => {
      let px = view.xmin, pv = fn(px);
      for (let i = 1; i <= N; i++) {
        const x = view.xmin + (i / N) * xr, v = fn(x);
        if (Number.isFinite(pv) && Number.isFinite(v)) {
          if (v === 0) out.push({ x, y: null, label });
          else if (pv * v < 0) {
            let a = px, b = x, fa = pv;
            for (let k = 0; k < 80; k++) { const m = (a + b) / 2, fm = fn(m); if (!Number.isFinite(fm)) break; if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
            const r = (a + b) / 2, fr = fn(r);
            if (Number.isFinite(fr) && Math.abs(fr) < 1e-6 * (1 + Math.abs(pv) + Math.abs(v))) out.push({ x: r, y: null, label });
          }
        }
        px = x; pv = v;
      }
    };
    const live = fns.map((f, i) => ({ f, i })).filter((o) => o.f.f && o.f.show);
    for (const { f, i } of live) scan((x) => val(f, x), `y${i + 1} = 0`);
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) scan((x) => val(live[a].f, x) - val(live[b].f, x), `y${live[a].i + 1} = y${live[b].i + 1}`);
    const seen = new Set();
    marks = [];
    const rows = [];
    for (const o of out) {
      const key = o.label + "|" + o.x.toFixed(6);
      if (seen.has(key)) continue; seen.add(key);
      const fi = Number((/y(\d)/.exec(o.label) || [0, 1])[1]) - 1;
      const y = o.label.includes("= 0") ? 0 : val(fns[fi], o.x);
      marks.push({ x: o.x, y });
      rows.push(h("li", `${o.label}: (${fmt(o.x, 7)}, ${fmt(y, 7)})`));
    }
    results.replaceChildren(rows.length ? h("ul", rows.slice(0, 40)) : h("p.tl-hint", "No roots or intersections in this window. Zoom out or pan, then try again."));
    draw();
  }
  let tStart = -3, tStep = 1;
  function table() {
    const live = fns.map((f, i) => ({ f, i })).filter((o) => o.f.f);
    const head = h("tr", h("th", "x"), live.map((o) => h("th", { style: { color: o.f.color } }, `y${o.i + 1}`)));
    const rows = [];
    for (let k = 0; k < 11; k++) { const x = tStart + k * tStep; rows.push(h("tr", h("td", fmt(x, 8)), live.map((o) => h("td", fmt(val(o.f, x), 8))))); }
    tableBox.querySelector("table")?.remove();
    tableBox.append(h("table.tl-table", h("thead", head), h("tbody", rows)));
  }
  const traceBtn = btn("Trace", () => { trace = !trace; traceBtn.setAttribute("aria-pressed", String(trace)); traceBtn.classList.toggle("tl-on", trace); traceX = (view.xmin + view.xmax) / 2; if (!trace) readout.textContent = ""; draw(); if (trace) canvas.focus(); }, "", { "aria-pressed": "false", title: "Trace along a graph" });
  const controls = h("div.tl-row.tl-wrap",
    btn("＋", () => zoomAt(1 / 1.5), "tl-sm", { "aria-label": "Zoom in" }), btn("－", () => zoomAt(1.5), "tl-sm", { "aria-label": "Zoom out" }),
    btn("←", () => pan(-(view.xmax - view.xmin) / 8, 0), "tl-sm", { "aria-label": "Pan left" }), btn("→", () => pan((view.xmax - view.xmin) / 8, 0), "tl-sm", { "aria-label": "Pan right" }),
    btn("↑", () => pan(0, (view.ymax - view.ymin) / 8), "tl-sm", { "aria-label": "Pan up" }), btn("↓", () => pan(0, -(view.ymax - view.ymin) / 8), "tl-sm", { "aria-label": "Pan down" }),
    btn("Reset", () => { view = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 }; resize(); }, "tl-sm"),
    traceBtn, btn("Roots & intersections", analyse, "tl-primary"));
  const tableCtl = h("div.tl-row.tl-wrap", field("Table from x =", numInput(tStart, (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) { tStart = v; table(); } })),
    field("step", numInput(tStep, (e) => { const v = Number(e.target.value); if (v > 0) { tStep = v; table(); } }, { min: "0", step: "any" })));
  root.append(h("div.tl-graph", h("div.tl-graph-side", list, h("div.tl-row", btn("+ Add function", () => addFn("").focus(), "tl-sm"))),
    h("div.tl-graph-main", wrap, readout, controls, results, h("details.tl-details", h("summary", "Table of values"), tableCtl, tableBox))));
  addFn("x^2 - 3"); addFn("2x + 1");
  const off = onResize(wrap, resize);
  resize(); table();
  return () => off();
}

/* ============================================================== number line */
function mountNumberLine(root) {
  let min = 0, max = 20, step = 1, points = [], jumps = [], cur = null;
  const pic = h("div.tl-pic.tl-click", { title: "Click the line to place a marker" });
  const status = h("output.tl-status", { "aria-live": "polite" });
  const valIn = numInput(5, null, { step: "any", "aria-label": "Value" });
  const jumpIn = numInput(3, null, { step: "any", "aria-label": "Jump size" });
  const render = () => {
    const labelEvery = Math.max(1, Math.round((max - min) / step / 10));
    const uniq = [...new Set(points)];
    pic.innerHTML = renderVisual({ type: "numberline", min, max, step, labelEvery, points: uniq.map((x) => ({ x, label: fmt(x) })), jumps });
    status.textContent = cur == null ? "Place a marker, then jump forward or back." : `Marker at ${fmt(cur)}${jumps.length ? ` after ${jumps.length} jump${jumps.length > 1 ? "s" : ""}` : ""}.`;
  };
  const place = (x) => { if (!Number.isFinite(x)) return; x = Math.round(x / step) * step; x = Number(x.toFixed(10)); cur = x; points.push(x); render(); };
  const jump = (dir) => {
    const d = Number(jumpIn.value);
    if (!Number.isFinite(d) || cur == null) { status.textContent = "Place a marker first."; return; }
    const to = Number((cur + dir * d).toFixed(10));
    jumps.push({ from: cur, to, label: (dir > 0 ? "+" : "−") + fmt(d) });
    if (to < min || to > max) { const span = max - min; if (to < min) min = Math.floor((to - span * 0.1) / step) * step; else max = Math.ceil((to + span * 0.1) / step) * step; syncRange(); }
    cur = to; points.push(to); render();
  };
  const minIn = numInput(min, () => apply(), { step: "any", "aria-label": "From" }), maxIn = numInput(max, () => apply(), { step: "any", "aria-label": "To" }), stepIn = numInput(step, () => apply(), { step: "any", min: "0", "aria-label": "Tick step" });
  function syncRange() { minIn.value = String(min); maxIn.value = String(max); }
  function apply() {
    const a = Number(minIn.value), b = Number(maxIn.value), s = Number(stepIn.value);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a && s > 0 && (b - a) / s <= 400) { min = a; max = b; step = s; render(); }
  }
  pic.addEventListener("click", (e) => {
    const svg = pic.querySelector("svg"); if (!svg) return;
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const vx = ((e.clientX - r.left) / r.width) * vb.width;
    place(min + ((vx - 30) / (vb.width - 60)) * (max - min));
  });
  root.append(h("div.tl-stack",
    h("div.tl-row.tl-wrap", field("From", minIn), field("To", maxIn), field("Tick step", stepIn),
      btn("0 to 10", () => { min = 0; max = 10; step = 1; syncRange(); stepIn.value = "1"; render(); }, "tl-sm"),
      btn("−10 to 10", () => { min = -10; max = 10; step = 1; syncRange(); stepIn.value = "1"; render(); }, "tl-sm"),
      btn("0 to 1 (tenths)", () => { min = 0; max = 1; step = 0.1; syncRange(); stepIn.value = "0.1"; render(); }, "tl-sm")),
    pic, status,
    h("div.tl-row.tl-wrap", field("Value", valIn), btn("Place marker", () => place(Number(valIn.value)), "tl-primary"),
      field("Jump", jumpIn), btn("Jump ← back", () => jump(-1)), btn("Jump forward →", () => jump(1)),
      btn("Clear", () => { points = []; jumps = []; cur = null; render(); }, "tl-ghost"))));
  render();
  return () => {};
}

/* ================================================================ fractions */
function mountFractions(root) {
  const st = { a: [1, 2], b: [3, 4], view: "bar" };
  const pic = h("div.tl-pic"), info = h("div.tl-frac-info", { "aria-live": "polite" });
  const stepper = (key, idx, label) => {
    const out = h("output.tl-step-val", "");
    const set = (v) => { st[key][idx] = Math.max(idx ? 1 : 0, Math.min(idx ? 24 : 48, v)); render(); };
    const el = h("div.tl-stepper", { role: "group", "aria-label": label }, btn("−", () => set(st[key][idx] - 1), "tl-sm", { "aria-label": `${label} down` }), out, btn("+", () => set(st[key][idx] + 1), "tl-sm", { "aria-label": `${label} up` }));
    el.sync = () => { out.textContent = String(st[key][idx]); };
    return el;
  };
  const steppers = [stepper("a", 0, "First numerator"), stepper("a", 1, "First denominator"), stepper("b", 0, "Second numerator"), stepper("b", 1, "Second denominator")];
  const fracBox = (s1, s2, name) => h("div.tl-frac", h("span.tl-frac-name", name), s1, h("span.tl-frac-line"), s2);
  const viewBtns = ["bar", "circle"].map((v) => btn(v === "bar" ? "Bars" : "Circles", () => { st.view = v; render(); }, "tl-sm", { "aria-pressed": "false" }));
  function render() {
    steppers.forEach((s) => s.sync());
    viewBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["bar", "circle"][i] === st.view)));
    const [n1, d1] = st.a, [n2, d2] = st.b;
    pic.innerHTML = st.view === "bar" ? renderVisual({ type: "fracbar", bars: [{ n: n1, d: d1 }, { n: n2, d: d2 }] })
      : `<div class="tl-circles">${renderVisual({ type: "fraccircle", n: n1, d: d1 })}${renderVisual({ type: "fraccircle", n: n2, d: d2 })}</div>`;
    const cmp = n1 * d2 - n2 * d1, sym = cmp < 0 ? "<" : cmp > 0 ? ">" : "=";
    const simp = (n, d) => { const g = gcd(n, d); return `${n / g}/${d / g}`; };
    const equiv = (n, d) => [2, 3, 4, 5].map((k) => `${n * k}/${d * k}`).join(", ");
    const L = (d1 * d2) / gcd(d1, d2);
    info.replaceChildren(
      h("p.tl-big", `${n1}/${d1} ${sym} ${n2}/${d2}`),
      h("p", `Common denominator ${L}: ${n1 * (L / d1)}/${L} ${sym} ${n2 * (L / d2)}/${L}`),
      h("ul",
        h("li", `${n1}/${d1}: simplest ${simp(n1, d1)}, decimal ${fmt(n1 / d1, 6)}, ${fmt((100 * n1) / d1, 5)}%. Equivalent: ${equiv(n1, d1)}`),
        h("li", `${n2}/${d2}: simplest ${simp(n2, d2)}, decimal ${fmt(n2 / d2, 6)}, ${fmt((100 * n2) / d2, 5)}%. Equivalent: ${equiv(n2, d2)}`)),
      h("p", `Sum ${simp(n1 * (L / d1) + n2 * (L / d2), L)} · Difference (first − second) ${n1 * (L / d1) - n2 * (L / d2) < 0 ? "−" : ""}${simp(Math.abs(n1 * (L / d1) - n2 * (L / d2)), L)}`));
  }
  root.append(h("div.tl-stack", h("div.tl-row.tl-wrap.tl-center", fracBox(steppers[0], steppers[1], "First"), fracBox(steppers[2], steppers[3], "Second"), h("div.tl-row", ...viewBtns),
    btn("Make equivalent", () => { st.b = [st.a[0] * 2, st.a[1] * 2]; render(); }, "tl-sm", { title: "Set the second fraction to an equivalent of the first" })), pic, info));
  render();
  return () => {};
}

/* ================================================================ area model */
function mountAreaModel(root) {
  let a = 23, b = 15;
  const pic = h("div.tl-pic"), info = h("div.tl-stack", { "aria-live": "polite" });
  const split = (n) => { const s = String(n), o = []; for (let i = 0; i < s.length; i++) { const d = Number(s[i]); if (d) o.push(d * 10 ** (s.length - 1 - i)); } return o.length ? o : [0]; };
  function render() {
    pic.innerHTML = renderVisual({ type: "areamodel", a, b });
    const A = split(a), B = split(b), parts = [];
    for (const q of B) for (const p of A) parts.push([p, q, p * q]);
    info.replaceChildren(h("ul.tl-cols", parts.map(([p, q, r]) => h("li", `${p} × ${q} = ${r}`))), h("p.tl-big", `${a} × ${b} = ${parts.map((x) => x[2]).join(" + ")} = ${a * b}`));
  }
  const ain = numInput(a, (e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 9999) { a = v; render(); } }, { min: "1", max: "9999", "aria-label": "First number" });
  const bin = numInput(b, (e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 9999) { b = v; render(); } }, { min: "1", max: "9999", "aria-label": "Second number" });
  root.append(h("div.tl-stack", h("div.tl-row.tl-wrap", field("Multiply", ain), h("span.tl-big", "×"), field("by", bin),
    btn("Random", () => { a = 10 + Math.floor(Math.random() * 90); b = 2 + Math.floor(Math.random() * 98); ain.value = String(a); bin.value = String(b); render(); }, "tl-sm")), pic, info));
  render();
  return () => {};
}

/* =============================================================== unit circle */
const EX = { 0: ["0", "1", "0"], 30: ["1/2", "√3/2", "√3/3"], 45: ["√2/2", "√2/2", "1"], 60: ["√3/2", "1/2", "√3"], 90: ["1", "0", "undefined"] };
function exactTrig(deg) {
  const d = ((Math.round(deg) % 360) + 360) % 360;
  if (Math.abs(deg - Math.round(deg)) > 1e-9 || d % 15 !== 0 || (d % 30 !== 0 && d % 45 !== 0)) return null;
  const q = Math.floor(d / 90), r = d % 90;
  let ref = [0, 90].includes(r) ? r : r, sinS, cosS, base;
  if (d % 90 === 0) { const s = [["0", "1", "0"], ["1", "0", "undefined"], ["0", "−1", "0"], ["−1", "0", "undefined"]][d / 90]; return { sin: s[0], cos: s[1], tan: s[2] }; }
  ref = q % 2 === 0 ? r : 90 - r;
  base = EX[ref];
  sinS = q < 2 ? "" : "−"; cosS = q === 0 || q === 3 ? "" : "−";
  const tanS = sinS === cosS ? "" : "−";
  return { sin: sinS + base[0], cos: cosS + base[1], tan: tanS + base[2] };
}
function radLabel(deg) {
  const n = Math.round(deg), g = gcd(n, 180);
  if (Math.abs(deg - n) > 1e-9) return fmt((deg * Math.PI) / 180, 6);
  if (n === 0) return "0";
  const num = n / g, den = 180 / g;
  return `${num === 1 ? "" : num === -1 ? "−" : String(num).replace("-", "−")}π${den === 1 ? "" : "/" + den}`;
}
function mountUnitCircle(root) {
  let deg = 30, snap = true;
  const S = 300, C0 = 150, R0 = 115;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${S} ${S}`); svg.setAttribute("class", "tl-uc-svg"); svg.setAttribute("role", "img"); svg.setAttribute("data-nav", "off");
  const readout = h("div.tl-uc-read", { "aria-live": "polite" });
  const range = h("input.tl-range", { type: "range", min: "0", max: "360", step: "1", value: String(deg), "aria-label": "Angle in degrees", oninput: (e) => set(Number(e.target.value)) });
  const numIn = numInput(deg, (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) set(v, false); }, { step: "any", "aria-label": "Angle (degrees)" });
  const snapBtn = btn("Snap to special angles", () => { snap = !snap; snapBtn.setAttribute("aria-pressed", String(snap)); }, "tl-sm", { "aria-pressed": "true" });
  function set(d, sync = true) {
    deg = d;
    if (sync) numIn.value = String(Math.round(d * 100) / 100);
    range.value = String(((d % 360) + 360) % 360);
    draw();
  }
  function draw() {
    const a = (deg * Math.PI) / 180, px = C0 + R0 * Math.cos(a), py = C0 - R0 * Math.sin(a);
    let s = `<line x1="10" y1="${C0}" x2="${S - 10}" y2="${C0}" stroke="var(--muted)" stroke-width="1.2"/><line x1="${C0}" y1="${S - 10}" x2="${C0}" y2="10" stroke="var(--muted)" stroke-width="1.2"/>`;
    s += `<circle cx="${C0}" cy="${C0}" r="${R0}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`;
    for (const d of [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]) { const t = (d * Math.PI) / 180; s += `<circle cx="${(C0 + R0 * Math.cos(t)).toFixed(1)}" cy="${(C0 - R0 * Math.sin(t)).toFixed(1)}" r="3" fill="var(--muted)"/>`; }
    const n = ((deg % 360) + 360) % 360;
    const large = n > 180 ? 1 : 0, ar = 28, ax = C0 + ar * Math.cos(a), ay = C0 - ar * Math.sin(a);
    if (n > 0.01) s += `<path d="M${C0 + ar} ${C0}A${ar} ${ar} 0 ${large} 0 ${ax.toFixed(1)} ${ay.toFixed(1)}" fill="none" stroke="#ea580c" stroke-width="2"/>`;
    s += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${C0}" stroke="#2563eb" stroke-width="3"/>`;     // sin
    s += `<line x1="${C0}" y1="${C0}" x2="${px.toFixed(1)}" y2="${C0}" stroke="#16a34a" stroke-width="3"/>`;                          // cos
    s += `<line x1="${C0}" y1="${C0}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="var(--text)" stroke-width="2.5"/>`;
    s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="11" fill="#ea580c" stroke="var(--panel)" stroke-width="3" class="tl-uc-handle"/>`;
    svg.innerHTML = s;
    svg.setAttribute("aria-label", `Unit circle at ${fmt(deg)} degrees`);
    const ex = exactTrig(deg), sn = Math.sin(a), cs = Math.cos(a), tn = Math.abs(cs) < 1e-12 ? NaN : sn / cs;
    const row = (name, cls, e, v) => h("div.tl-uc-row", h("span." + cls, name), h("b", e ? e : fmt(v, 6)), e && e !== "undefined" ? h("span.tl-muted", " ≈ " + fmt(v, 6)) : "");
    readout.replaceChildren(h("p.tl-big", `θ = ${fmt(deg, 6)}° = ${radLabel(deg)} rad`),
      row("sin θ", "tl-c-sin", ex && ex.sin, sn), row("cos θ", "tl-c-cos", ex && ex.cos, cs), row("tan θ", "tl-c-tan", ex && ex.tan, tn),
      h("p.tl-muted", `Point on the circle: (cos θ, sin θ) = (${ex ? ex.cos : fmt(cs, 4)}, ${ex ? ex.sin : fmt(sn, 4)})`));
  }
  let dragging = false;
  const fromEvent = (e) => {
    const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * S - C0, y = C0 - ((e.clientY - r.top) / r.height) * S;
    let d = (Math.atan2(y, x) * 180) / Math.PI; if (d < 0) d += 360;
    if (snap) { const sp = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360]; const near = sp.reduce((b, s) => (Math.abs(s - d) < Math.abs(b - d) ? s : b), 0); d = Math.abs(near - d) < 6 ? near % 360 : Math.round(d); }
    else d = Math.round(d);
    set(d);
  };
  svg.addEventListener("pointerdown", (e) => { dragging = true; svg.setPointerCapture(e.pointerId); fromEvent(e); });
  svg.addEventListener("pointermove", (e) => { if (dragging) fromEvent(e); });
  svg.addEventListener("pointerup", () => { dragging = false; });
  svg.addEventListener("pointercancel", () => { dragging = false; });
  root.append(h("div.tl-uc", h("div.tl-uc-pic", svg), h("div.tl-stack", readout, range,
    h("div.tl-row.tl-wrap", btn("−15°", () => set(deg - 15), "tl-sm"), btn("−1°", () => set(deg - 1), "tl-sm"), field("θ (degrees)", numIn), btn("+1°", () => set(deg + 1), "tl-sm"), btn("+15°", () => set(deg + 15), "tl-sm")),
    h("div.tl-row.tl-wrap", ...[0, 30, 45, 60, 90, 120, 135, 150, 180, 270].map((d) => btn(d + "°", () => set(d), "tl-sm tl-ghost"))), snapBtn,
    h("p.tl-hint", "Drag the orange point. Blue = sin (height), green = cos (width)."))));
  draw();
  return () => {};
}

/* ======================================================= multiplication grid */
function mountTimesGrid(root, ctx) {
  let size = 10, sel = null, hide = false;
  const revealed = new Set();
  const gridEl = h("div.tl-tg", { role: "grid", "aria-label": "Multiplication grid" });
  const status = h("output.tl-status", { "aria-live": "polite" }, "Choose a square to see the fact.");
  function render() {
    gridEl.style.setProperty("--n", String(size + 1));
    const cells = [h("div.tl-tg-h.tl-tg-corner", "×")];
    for (let c = 1; c <= size; c++) cells.push(h("div.tl-tg-h" + (sel && sel[1] === c ? ".tl-hl" : ""), String(c)));
    for (let r = 1; r <= size; r++) {
      cells.push(h("div.tl-tg-h" + (sel && sel[0] === r ? ".tl-hl" : ""), String(r)));
      for (let c = 1; c <= size; c++) {
        const k = r + "x" + c, hidden = hide && !revealed.has(k);
        const inLine = sel && (sel[0] === r || sel[1] === c), isSel = sel && sel[0] === r && sel[1] === c;
        cells.push(h("button.tl-tg-c" + (inLine ? ".tl-line" : "") + (isSel ? ".tl-sel" : "") + (r === c ? ".tl-sq" : ""), {
          type: "button", "aria-label": hidden ? `${r} times ${c}, hidden` : `${r} times ${c} is ${r * c}`,
          onclick: () => { sel = [r, c]; if (hide) revealed.add(k); status.textContent = `${r} × ${c} = ${r * c}`; render(); gridEl.querySelector(".tl-sel")?.focus(); },
        }, hidden ? "?" : String(r * c)));
      }
    }
    gridEl.replaceChildren(...cells);
  }
  const hideBtn = btn("Hide answers", () => { hide = !hide; revealed.clear(); hideBtn.setAttribute("aria-pressed", String(hide)); hideBtn.textContent = hide ? "Show all answers" : "Hide answers"; render(); }, "", { "aria-pressed": "false" });
  root.append(h("div.tl-stack", h("div.tl-row.tl-wrap",
    btn("10 × 10", () => { size = 10; sel = null; render(); }, "tl-sm"), btn("12 × 12", () => { size = 12; sel = null; render(); }, "tl-sm"), hideBtn,
    btn("Quiz me", () => { hide = true; revealed.clear(); hideBtn.setAttribute("aria-pressed", "true"); hideBtn.textContent = "Show all answers"; const r = 1 + Math.floor(Math.random() * size), c = 1 + Math.floor(Math.random() * size); sel = [r, c]; status.textContent = `What is ${r} × ${c}? Tap the square to check.`; render(); }, "tl-sm"),
    btn("Clear highlight", () => { sel = null; status.textContent = ""; render(); }, "tl-sm tl-ghost")), status, h("div.tl-tg-scroll", gridEl)));
  render();
  void ctx;
  return () => {};
}

/* ================================================================ scratchpad */
function mountScratchpad(root, ctx) {
  const toast = toastOf(ctx);
  const canvas = h("canvas.tl-pad-canvas", { "data-nav": "off", "aria-label": "Drawing area", role: "img" });
  const box = h("div.tl-pad-box", canvas);
  const strokes = [];
  const redoStack = [];
  let color = "#2563eb", width = 4, mode = "pen", bg = "grid", cur = null, dpr = 1, W = 300, H = 300;
  const COLORS = [["Blue", "#2563eb"], ["Black", "text"], ["Red", "#dc2626"], ["Green", "#16a34a"], ["Orange", "#ea580c"], ["Purple", "#7c3aed"]];
  const colorBtns = COLORS.map(([name, c]) => h("button.tl-swatch", { type: "button", title: name, "aria-label": name, "aria-pressed": String(c === color), style: { background: c === "text" ? "var(--text)" : c },
    onclick: () => { color = c; mode = "pen"; sync(); } }));
  const penBtn = btn("✏️ Pen", () => { mode = "pen"; sync(); }, "tl-sm", { "aria-pressed": "true" });
  const eraseBtn = btn("🧽 Eraser", () => { mode = "eraser"; sync(); }, "tl-sm", { "aria-pressed": "false" });
  const sizeSel = h("select.tl-input", { "aria-label": "Pen size", onchange: (e) => { width = Number(e.target.value); } }, [["Fine", 2], ["Medium", 4], ["Thick", 8], ["Marker", 14]].map(([n, v]) => h("option", { value: String(v), selected: v === width }, n)));
  const bgSel = h("select.tl-input", { "aria-label": "Background", onchange: (e) => { bg = e.target.value; redraw(); } }, [["Grid", "grid"], ["Lines", "lines"], ["Blank", "blank"]].map(([n, v]) => h("option", { value: v, selected: v === bg }, n)));
  function sync() {
    colorBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(mode === "pen" && COLORS[i][1] === color)));
    penBtn.setAttribute("aria-pressed", String(mode === "pen")); eraseBtn.setAttribute("aria-pressed", String(mode === "eraser"));
    canvas.style.cursor = mode === "eraser" ? "cell" : "crosshair";
  }
  function resize() {
    const r = box.getBoundingClientRect();
    W = Math.max(200, Math.round(r.width)); H = Math.max(240, Math.round(Math.min(window.innerHeight * 0.65, Math.max(320, r.width * 0.7))));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    redraw();
  }
  function strokePath(g, s) {
    const pts = s.pts;
    if (!pts.length) return;
    g.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    g.strokeStyle = s.color === "text" ? cssVar(root, "--text", "#111") : s.color; g.fillStyle = g.strokeStyle;
    g.lineCap = "round"; g.lineJoin = "round";
    if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0], pts[0][1], (s.w * (pts[0][2] || 1)) / 2, 0, 7); g.fill(); return; }
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, p0] = pts[i - 1], [x1, y1, p1] = pts[i];
      g.lineWidth = s.w * (((p0 || 1) + (p1 || 1)) / 2);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
  function redraw() {
    const g = canvas.getContext("2d"); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, H);
    for (const s of strokes) strokePath(g, s);
    g.globalCompositeOperation = "destination-over";
    if (bg !== "blank") {
      g.strokeStyle = cssVar(root, "--line", "#e4e6eb"); g.lineWidth = 1; g.beginPath();
      const step = 28;
      for (let y = step; y < H; y += step) { g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); }
      if (bg === "grid") for (let x = step; x < W; x += step) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); }
      g.stroke();
    }
    g.fillStyle = cssVar(root, "--panel", "#fff"); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); const pr = e.pointerType === "pen" && e.pressure > 0 ? 0.35 + e.pressure * 1.3 : 1; return [e.clientX - r.left, e.clientY - r.top, pr]; };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0 && e.pointerType === "mouse") return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    const erase = mode === "eraser" || e.button === 5 || (e.buttons & 32);
    cur = { color, w: erase ? width * 4 : width, erase, pts: [pos(e)], id: e.pointerId };
    strokes.push(cur); redoStack.length = 0; redraw();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const evs = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) cur.pts.push(pos(ev));
    const g = canvas.getContext("2d"); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cur.erase) redraw(); else strokePath(g, { ...cur, pts: cur.pts.slice(-evs.length - 1) });
  });
  const end = (e) => { if (cur && e.pointerId === cur.id) { cur = null; redraw(); } };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  const undo = () => { if (strokes.length) { redoStack.push(strokes.pop()); redraw(); } };
  const redo = () => { if (redoStack.length) { strokes.push(redoStack.pop()); redraw(); } };
  const onKey = (e) => {
    if (!root.isConnected) return;
    const t = e.target; if (t && /input|textarea|select/i.test(t.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
  };
  document.addEventListener("keydown", onKey);
  root.append(h("div.tl-stack", h("div.tl-row.tl-wrap.tl-pad-tools", penBtn, eraseBtn, h("div.tl-row", ...colorBtns), sizeSel, bgSel,
    btn("↶ Undo", undo, "tl-sm"), btn("↷ Redo", redo, "tl-sm"),
    btn("Clear", () => { if (!strokes.length) return; strokes.length = 0; redoStack.length = 0; redraw(); toast("Cleared"); }, "tl-sm tl-danger")), box,
    h("p.tl-hint", "Draw with a finger, stylus or mouse. Stylus pressure changes the line width. Ctrl+Z undoes.")));
  const off = onResize(box, resize);
  sync(); resize();
  return () => { off(); document.removeEventListener("keydown", onKey); };
}

/* ============================================================ formula sheets */
const F = (s) => `<span class="tl-f">${s}</span>`;
const FORMULAS = [
  { id: "elem", name: "Elementary", sections: [
    ["Place value", ["In 4,375: 4 thousands, 3 hundreds, 7 tens, 5 ones", "Each place is 10 times the place to its right"]],
    ["Operations", ["Addition and multiplication can be done in any order: " + F("a + b = b + a") + ", " + F("a × b = b × a"), "Subtraction undoes addition; division undoes multiplication", "Fact families: " + F("3 × 4 = 12, 12 ÷ 4 = 3"), "Anything times 0 is 0; anything times 1 stays the same"]],
    ["Fractions", ["Numerator (top) counts parts; denominator (bottom) says how many equal parts make a whole", "Equivalent fractions: multiply top and bottom by the same number: " + F("1/2 = 2/4 = 3/6"), "Same denominator: add the tops: " + F("2/7 + 3/7 = 5/7")]],
    ["Measurement & money", ["1 m = 100 cm, 1 km = 1000 m, 1 kg = 1000 g, 1 L = 1000 mL", "1 ft = 12 in, 1 yd = 3 ft, 1 lb = 16 oz", "1 hour = 60 minutes, 1 minute = 60 seconds, 1 day = 24 hours", "Penny 1¢, nickel 5¢, dime 10¢, quarter 25¢, $1 = 100¢"]],
    ["Shapes", ["Perimeter = distance around (add all the sides)", "Rectangle area = length × width", "Triangle: 3 sides; quadrilateral: 4; pentagon: 5; hexagon: 6; octagon: 8"]],
  ] },
  { id: "middle", name: "Middle school", sections: [
    ["Order of operations", ["Brackets, then powers, then × and ÷ (left to right), then + and − (left to right)"]],
    ["Fractions, decimals, percents", ["Percent means per hundred: " + F("p% = p/100"), F("part = percent × whole"), "Percent change = (new − old) ÷ old × 100%", "Multiply fractions: " + F("a/b × c/d = ac/bd") + "; divide: multiply by the reciprocal"]],
    ["Ratios & rates", ["Unit rate = amount ÷ number of units", "Proportion: " + F("a/b = c/d ⇔ ad = bc"), "Simple interest: " + F("I = P r t")]],
    ["Integers", ["Same signs multiply/divide to positive; different signs to negative", "Subtracting a number = adding its opposite: " + F("a − (−b) = a + b"), "|x| is the distance from 0"]],
    ["Geometry", ["Triangle area " + F("A = ½ b h") + "; parallelogram " + F("A = b h") + "; trapezoid " + F("A = ½ (a + b) h"), "Circle: " + F("C = 2πr = πd") + ", " + F("A = πr²"), "Prism / cylinder volume " + F("V = (base area) × h"), "Angles: straight line 180°, around a point 360°, triangle 180°"]],
    ["Statistics", ["Mean = sum ÷ count; median = middle value in order; mode = most common", "Range = largest − smallest", "Probability = favourable outcomes ÷ possible outcomes"]],
  ] },
  { id: "algebra", name: "Algebra", sections: [
    ["Linear", ["Slope " + F("m = (y₂ − y₁)/(x₂ − x₁)"), "Slope-intercept " + F("y = mx + b") + "; point-slope " + F("y − y₁ = m(x − x₁)") + "; standard " + F("Ax + By = C"), "Parallel lines: equal slopes. Perpendicular: slopes multiply to −1"]],
    ["Exponents", [F("aᵐ · aⁿ = aᵐ⁺ⁿ") + ", " + F("aᵐ / aⁿ = aᵐ⁻ⁿ") + ", " + F("(aᵐ)ⁿ = aᵐⁿ"), F("a⁰ = 1") + ", " + F("a⁻ⁿ = 1/aⁿ") + ", " + F("a^(m/n) = ⁿ√(aᵐ)")]],
    ["Polynomials", [F("(a + b)² = a² + 2ab + b²"), F("(a − b)² = a² − 2ab + b²"), F("a² − b² = (a + b)(a − b)"), F("a³ ± b³ = (a ± b)(a² ∓ ab + b²)")]],
    ["Quadratics", ["Quadratic formula: " + F("x = (−b ± √(b² − 4ac)) / 2a"), "Discriminant " + F("D = b² − 4ac") + ": D > 0 two real roots, D = 0 one, D < 0 none (two complex)", "Vertex form " + F("y = a(x − h)² + k") + ", vertex (h, k); axis " + F("x = −b/2a")]],
    ["Functions & logs", ["Exponential growth/decay " + F("y = a·bˣ") + "; compound interest " + F("A = P(1 + r/n)ⁿᵗ") + "; continuous " + F("A = Pe^(rt)"), F("log_b x = y ⇔ bʸ = x"), F("log(xy) = log x + log y") + ", " + F("log(x/y) = log x − log y") + ", " + F("log(xᵏ) = k log x"), "Change of base: " + F("log_b x = ln x / ln b")]],
    ["Sequences", ["Arithmetic: " + F("aₙ = a₁ + (n − 1)d") + ", " + F("Sₙ = n(a₁ + aₙ)/2"), "Geometric: " + F("aₙ = a₁ rⁿ⁻¹") + ", " + F("Sₙ = a₁(1 − rⁿ)/(1 − r)") + ", infinite sum " + F("a₁/(1 − r)") + " for |r| < 1"]],
  ] },
  { id: "geometry", name: "Geometry", sections: [
    ["Triangles", ["Angle sum 180°; exterior angle = sum of the two remote interior angles", "Pythagoras: " + F("a² + b² = c²") + " (c = hypotenuse)", "Special right triangles: 45-45-90 sides " + F("1 : 1 : √2") + "; 30-60-90 sides " + F("1 : √3 : 2"), "Area " + F("½ab sin C") + "; Heron " + F("√(s(s−a)(s−b)(s−c))") + " with s = half the perimeter"]],
    ["Polygons", ["Interior angle sum " + F("(n − 2) × 180°"), "Each exterior angle of a regular n-gon: " + F("360°/n"), "Regular polygon area " + F("½ × apothem × perimeter")]],
    ["Circles", [F("C = 2πr") + ", " + F("A = πr²"), "Arc length " + F("(θ/360) × 2πr") + "; sector area " + F("(θ/360) × πr²"), "Inscribed angle = half the central angle on the same arc", "Equation: " + F("(x − h)² + (y − k)² = r²")]],
    ["Coordinates", ["Distance " + F("d = √((x₂ − x₁)² + (y₂ − y₁)²)"), "Midpoint " + F("((x₁ + x₂)/2, (y₁ + y₂)/2)")]],
    ["Solids", ["Prism/cylinder " + F("V = Bh") + "; cylinder " + F("V = πr²h") + ", surface " + F("2πr² + 2πrh"), "Pyramid/cone " + F("V = ⅓Bh") + "; cone " + F("V = ⅓πr²h"), "Sphere " + F("V = ⁴⁄₃πr³") + ", surface " + F("4πr²")]],
    ["Transformations", ["Translation " + F("(x, y) → (x + a, y + b)"), "Reflect over x-axis " + F("(x, −y)") + "; y-axis " + F("(−x, y)") + "; y = x " + F("(y, x)"), "Rotate 90° counter-clockwise " + F("(−y, x)") + "; 180° " + F("(−x, −y)"), "Dilation by k about the origin " + F("(kx, ky)")]],
  ] },
  { id: "trig", name: "Trigonometry", sections: [
    ["Right triangles", ["SOH CAH TOA: " + F("sin θ = opp/hyp") + ", " + F("cos θ = adj/hyp") + ", " + F("tan θ = opp/adj"), F("csc = 1/sin, sec = 1/cos, cot = 1/tan")]],
    ["Unit circle", ["Point at angle θ: " + F("(cos θ, sin θ)"), "Radians: " + F("180° = π rad") + "; arc length " + F("s = rθ"), "sin 30° = 1/2, sin 45° = √2/2, sin 60° = √3/2 (cos runs the other way)"]],
    ["Identities", [F("sin²θ + cos²θ = 1") + ", " + F("1 + tan²θ = sec²θ"), F("sin 2θ = 2 sin θ cos θ") + ", " + F("cos 2θ = cos²θ − sin²θ"), F("sin(a ± b) = sin a cos b ± cos a sin b"), F("cos(a ± b) = cos a cos b ∓ sin a sin b")]],
    ["Any triangle", ["Law of sines " + F("a/sin A = b/sin B = c/sin C"), "Law of cosines " + F("c² = a² + b² − 2ab cos C")]],
    ["Graphs", [F("y = A sin(B(x − C)) + D") + ": amplitude |A|, period " + F("2π/|B|") + ", phase shift C, midline y = D"]],
  ] },
  { id: "calculus", name: "Calculus", sections: [
    ["Limits & derivatives", ["Derivative " + F("f′(x) = lim (f(x + h) − f(x))/h") + " as h → 0", "Power " + F("(xⁿ)′ = n xⁿ⁻¹") + "; " + F("(eˣ)′ = eˣ") + "; " + F("(ln x)′ = 1/x"), F("(sin x)′ = cos x") + ", " + F("(cos x)′ = −sin x") + ", " + F("(tan x)′ = sec²x"), "Product " + F("(uv)′ = u′v + uv′") + "; quotient " + F("(u/v)′ = (u′v − uv′)/v²") + "; chain " + F("(f(g(x)))′ = f′(g(x)) g′(x)")]],
    ["Using derivatives", ["Critical points where f′ = 0 or undefined; f″ > 0 concave up (minimum), f″ < 0 concave down (maximum)", "Tangent line " + F("y = f(a) + f′(a)(x − a)")]],
    ["Integrals", [F("∫ xⁿ dx = xⁿ⁺¹/(n + 1) + C") + " (n ≠ −1); " + F("∫ 1/x dx = ln|x| + C"), F("∫ eˣ dx = eˣ + C") + ", " + F("∫ sin x dx = −cos x + C") + ", " + F("∫ cos x dx = sin x + C"), "Fundamental theorem: " + F("∫ₐᵇ f(x) dx = F(b) − F(a)") + " where F′ = f", "Substitution: " + F("∫ f(g(x)) g′(x) dx = ∫ f(u) du") + "; parts: " + F("∫ u dv = uv − ∫ v du")]],
    ["Series", ["Taylor " + F("f(x) = Σ f⁽ⁿ⁾(a)(x − a)ⁿ / n!"), F("eˣ = 1 + x + x²/2! + x³/3! + …")]],
  ] },
  { id: "stats", name: "Statistics", sections: [
    ["Describing data", ["Mean " + F("x̄ = Σx / n"), "Sample standard deviation " + F("s = √(Σ(x − x̄)² / (n − 1))"), "Five-number summary: min, Q1, median, Q3, max; IQR = Q3 − Q1", "Outliers: below Q1 − 1.5·IQR or above Q3 + 1.5·IQR", "z-score " + F("z = (x − μ)/σ")]],
    ["Probability", [F("P(A or B) = P(A) + P(B) − P(A and B)"), "Independent: " + F("P(A and B) = P(A)·P(B)"), "Conditional " + F("P(A | B) = P(A and B) / P(B)"), "Complement " + F("P(not A) = 1 − P(A)")]],
    ["Counting", ["Permutations " + F("ₙPᵣ = n! / (n − r)!"), "Combinations " + F("ₙCᵣ = n! / (r!(n − r)!)")]],
    ["Distributions", ["Binomial " + F("P(X = k) = ₙCₖ pᵏ (1 − p)ⁿ⁻ᵏ") + ", mean np, sd " + F("√(np(1 − p))"), "Normal: about 68% within 1 sd, 95% within 2, 99.7% within 3", "Expected value " + F("E(X) = Σ x·P(x)")]],
    ["Regression", ["Least-squares line " + F("ŷ = a + bx") + " with " + F("b = r·s_y/s_x") + ", " + F("a = ȳ − b x̄"), "r is between −1 and 1; r² is the fraction of variation explained"]],
  ] },
  { id: "physics", name: "Physics", sections: [
    ["Motion", ["Speed = distance ÷ time; velocity includes direction", F("v = u + at") + ", " + F("s = ut + ½at²") + ", " + F("v² = u² + 2as"), "Free fall near Earth: " + F("g ≈ 9.8 m/s²")]],
    ["Forces & energy", ["Newton's 2nd law " + F("F = ma") + "; weight " + F("W = mg"), "Momentum " + F("p = mv") + "; impulse " + F("FΔt = Δp"), "Work " + F("W = Fd") + "; power " + F("P = W/t"), "Kinetic " + F("KE = ½mv²") + "; gravitational potential " + F("PE = mgh"), "Density " + F("ρ = m/V") + "; pressure " + F("P = F/A")]],
    ["Waves", [F("v = fλ") + "; period " + F("T = 1/f"), "Speed of light " + F("c ≈ 3.00 × 10⁸ m/s")]],
    ["Electricity", ["Ohm's law " + F("V = IR") + "; power " + F("P = VI = I²R"), "Series " + F("R = R₁ + R₂ + …") + "; parallel " + F("1/R = 1/R₁ + 1/R₂ + …"), "Charge " + F("Q = It")]],
    ["Heat", [F("Q = mcΔT"), "Kelvin " + F("K = °C + 273.15")]],
  ] },
  { id: "chemistry", name: "Chemistry", sections: [
    ["Atoms", ["Atomic number = protons; mass number = protons + neutrons", "Neutral atom: electrons = protons; ions gain (−) or lose (+) electrons"]],
    ["Moles", [F("n = m / M") + " (moles = mass ÷ molar mass)", "Avogadro " + F("Nₐ ≈ 6.022 × 10²³ per mol"), "Molarity " + F("M = mol solute / L solution") + "; dilution " + F("M₁V₁ = M₂V₂")]],
    ["Gases", ["Ideal gas " + F("PV = nRT") + ", " + F("R = 0.08206 L·atm/(mol·K) = 8.314 J/(mol·K)"), "Combined gas law " + F("P₁V₁/T₁ = P₂V₂/T₂") + " (temperatures in kelvin)", "At STP one mole of gas ≈ 22.4 L"]],
    ["Acids & bases", [F("pH = −log[H⁺]") + "; " + F("pOH = −log[OH⁻]") + "; at 25 °C " + F("pH + pOH = 14"), "pH < 7 acidic, 7 neutral, > 7 basic"]],
    ["Energy", ["Heat " + F("q = mcΔT") + "; water " + F("c ≈ 4.18 J/(g·°C)"), "Percent yield = actual ÷ theoretical × 100%"]],
  ] },
];
function mountFormulas(root) {
  let cur = (() => { try { return localStorage.getItem("freemath.formulas") || "algebra"; } catch { return "algebra"; } })();
  if (!FORMULAS.some((f) => f.id === cur)) cur = "algebra";
  const tabs = h("div.tl-tabs", { role: "tablist", "aria-label": "Formula sheets" });
  const body = h("div.tl-sheet", { role: "tabpanel" });
  function render() {
    tabs.replaceChildren(...FORMULAS.map((f) => h("button.tl-tab", { type: "button", role: "tab", "aria-selected": String(f.id === cur), onclick: () => { cur = f.id; try { localStorage.setItem("freemath.formulas", cur); } catch { /* ignore */ } render(); } }, f.name)));
    const sheet = FORMULAS.find((f) => f.id === cur);
    body.replaceChildren(h("h3.tl-sheet-title", sheet.name), ...sheet.sections.map(([title, items]) => h("section.tl-sheet-sec", h("h4", title), h("ul", items.map((it) => h("li", { html: it }))))));
  }
  root.append(h("div.tl-stack", tabs, body));
  render();
  return () => {};
}

/* =========================================================== periodic table */
const PT_RAW = "H Hydrogen 1.008 nm|He Helium 4.0026 ng|Li Lithium 6.94 am|Be Beryllium 9.0122 ae|B Boron 10.81 ml|C Carbon 12.011 nm|N Nitrogen 14.007 nm|O Oxygen 15.999 nm|F Fluorine 18.998 hg|Ne Neon 20.180 ng|"
  + "Na Sodium 22.990 am|Mg Magnesium 24.305 ae|Al Aluminium 26.982 pt|Si Silicon 28.085 ml|P Phosphorus 30.974 nm|S Sulfur 32.06 nm|Cl Chlorine 35.45 hg|Ar Argon 39.95 ng|"
  + "K Potassium 39.098 am|Ca Calcium 40.078 ae|Sc Scandium 44.956 tm|Ti Titanium 47.867 tm|V Vanadium 50.942 tm|Cr Chromium 51.996 tm|Mn Manganese 54.938 tm|Fe Iron 55.845 tm|Co Cobalt 58.933 tm|Ni Nickel 58.693 tm|Cu Copper 63.546 tm|Zn Zinc 65.38 tm|Ga Gallium 69.723 pt|Ge Germanium 72.630 ml|As Arsenic 74.922 ml|Se Selenium 78.971 nm|Br Bromine 79.904 hg|Kr Krypton 83.798 ng|"
  + "Rb Rubidium 85.468 am|Sr Strontium 87.62 ae|Y Yttrium 88.906 tm|Zr Zirconium 91.224 tm|Nb Niobium 92.906 tm|Mo Molybdenum 95.95 tm|Tc Technetium (98) tm|Ru Ruthenium 101.07 tm|Rh Rhodium 102.91 tm|Pd Palladium 106.42 tm|Ag Silver 107.87 tm|Cd Cadmium 112.41 tm|In Indium 114.82 pt|Sn Tin 118.71 pt|Sb Antimony 121.76 ml|Te Tellurium 127.60 ml|I Iodine 126.90 hg|Xe Xenon 131.29 ng|"
  + "Cs Caesium 132.91 am|Ba Barium 137.33 ae|La Lanthanum 138.91 la|Ce Cerium 140.12 la|Pr Praseodymium 140.91 la|Nd Neodymium 144.24 la|Pm Promethium (145) la|Sm Samarium 150.36 la|Eu Europium 151.96 la|Gd Gadolinium 157.25 la|Tb Terbium 158.93 la|Dy Dysprosium 162.50 la|Ho Holmium 164.93 la|Er Erbium 167.26 la|Tm Thulium 168.93 la|Yb Ytterbium 173.05 la|Lu Lutetium 174.97 la|"
  + "Hf Hafnium 178.49 tm|Ta Tantalum 180.95 tm|W Tungsten 183.84 tm|Re Rhenium 186.21 tm|Os Osmium 190.23 tm|Ir Iridium 192.22 tm|Pt Platinum 195.08 tm|Au Gold 196.97 tm|Hg Mercury 200.59 tm|Tl Thallium 204.38 pt|Pb Lead 207.2 pt|Bi Bismuth 208.98 pt|Po Polonium (209) pt|At Astatine (210) hg|Rn Radon (222) ng|"
  + "Fr Francium (223) am|Ra Radium (226) ae|Ac Actinium (227) ac|Th Thorium 232.04 ac|Pa Protactinium 231.04 ac|U Uranium 238.03 ac|Np Neptunium (237) ac|Pu Plutonium (244) ac|Am Americium (243) ac|Cm Curium (247) ac|Bk Berkelium (247) ac|Cf Californium (251) ac|Es Einsteinium (252) ac|Fm Fermium (257) ac|Md Mendelevium (258) ac|No Nobelium (259) ac|Lr Lawrencium (266) ac|"
  + "Rf Rutherfordium (267) tm|Db Dubnium (268) tm|Sg Seaborgium (269) tm|Bh Bohrium (270) tm|Hs Hassium (277) tm|Mt Meitnerium (278) un|Ds Darmstadtium (281) un|Rg Roentgenium (282) un|Cn Copernicium (285) tm|Nh Nihonium (286) un|Fl Flerovium (289) un|Mc Moscovium (290) un|Lv Livermorium (293) un|Ts Tennessine (294) un|Og Oganesson (294) un";
const PT_CATS = { am: "Alkali metal", ae: "Alkaline earth metal", tm: "Transition metal", pt: "Post-transition metal", ml: "Metalloid", nm: "Reactive nonmetal", hg: "Halogen", ng: "Noble gas", la: "Lanthanide", ac: "Actinide", un: "Unknown properties" };
export const ELEMENTS = PT_RAW.split("|").map((s, i) => { const [sym, name, mass, cat] = s.split(" "); return { z: i + 1, sym, name, mass, cat }; });
function ptPos(z) {               // [row 1..7 (+ 9/10 for the f-block rows), column 1..18]
  if (z === 1) return [1, 1]; if (z === 2) return [1, 18];
  const P = [[3, 10, 2], [11, 18, 3], [19, 36, 4], [37, 54, 5], [55, 86, 6], [87, 118, 7]];
  for (const [a, b, row] of P) {
    if (z < a || z > b) continue;
    const k = z - a;
    if (row <= 3) return [row, k < 2 ? k + 1 : k + 11];
    if (row <= 5) return [row, k + 1];
    if (k < 2) return [row, k + 1];
    if (k <= 16) return [row + 3, k + 1];        // La-Lu / Ac-Lr in the separate rows 9/10 (cols 3..17)
    return [row, k - 13];
  }
  return [1, 1];
}
function mountPeriodic(root) {
  const detail = h("div.tl-pt-detail", { "aria-live": "polite" });
  const search = h("input.tl-input", { type: "search", placeholder: "Search name, symbol or number", "aria-label": "Search elements" });
  const grid = h("div.tl-pt", { role: "grid", "aria-label": "Periodic table" });
  const show = (e) => {
    const [row, col] = ptPos(e.z), period = row > 7 ? row - 3 : row;
    const mass = e.mass.replace(/[()]/g, ""), neutrons = Math.round(Number(mass)) - e.z;
    detail.replaceChildren(h("div.tl-pt-big.tl-cat-" + e.cat, h("span.tl-pt-z", String(e.z)), h("span.tl-pt-sym", e.sym)),
      h("div", h("h3", e.name), h("p", `${PT_CATS[e.cat]} · period ${period}${row > 7 ? "" : ` · group ${col}`}`),
        h("p", `Atomic mass ${e.mass}${e.mass.startsWith("(") ? " (most stable isotope; radioactive)" : " u"}`),
        h("p", `${e.z} protons, ${e.z} electrons (neutral atom), about ${neutrons} neutrons in the common isotope`)));
  };
  const cells = ELEMENTS.map((e) => {
    const [row, col] = ptPos(e.z);
    const b = h("button.tl-pt-el.tl-cat-" + e.cat, { type: "button", style: { gridRow: String(row), gridColumn: String(col) }, "aria-label": `${e.name}, ${e.z}`, title: e.name, onclick: () => show(e), onfocus: () => show(e) },
      h("span.tl-pt-n", String(e.z)), h("span.tl-pt-s", e.sym));
    b._el = e;
    return b;
  });
  grid.append(...cells, h("div.tl-pt-gap", { style: { gridRow: "8", gridColumn: "1 / -1" } }),
    h("div.tl-pt-mark", { style: { gridRow: "6", gridColumn: "3" } }, "57–71"), h("div.tl-pt-mark", { style: { gridRow: "7", gridColumn: "3" } }, "89–103"));
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let first = null;
    for (const c of cells) {
      const e = c._el, hit = !q || e.name.toLowerCase().includes(q) || e.sym.toLowerCase() === q || String(e.z) === q;
      c.classList.toggle("tl-dim", !hit);
      if (hit && q && !first) first = e;
    }
    if (first) show(first);
  });
  const legend = h("div.tl-pt-legend", Object.entries(PT_CATS).map(([k, v]) => h("span.tl-pt-key.tl-cat-" + k, v)));
  root.append(h("div.tl-stack", search, detail, h("div.tl-pt-scroll", grid), legend));
  show(ELEMENTS[0]);
  return () => {};
}

/* ============================================================ unit converter */
const UNITS = {
  length: { name: "Length", u: { mm: ["millimetre", 0.001], cm: ["centimetre", 0.01], m: ["metre", 1], km: ["kilometre", 1000], in: ["inch", 0.0254], ft: ["foot", 0.3048], yd: ["yard", 0.9144], mi: ["mile", 1609.344], nmi: ["nautical mile", 1852] } },
  mass: { name: "Mass", u: { mg: ["milligram", 1e-6], g: ["gram", 0.001], kg: ["kilogram", 1], t: ["tonne", 1000], oz: ["ounce", 0.028349523125], lb: ["pound", 0.45359237], st: ["stone", 6.35029318], ton: ["US ton", 907.18474] } },
  volume: { name: "Volume", u: { mL: ["millilitre", 0.001], L: ["litre", 1], "cm³": ["cubic centimetre", 0.001], "m³": ["cubic metre", 1000], tsp: ["teaspoon (US)", 0.00492892159375], tbsp: ["tablespoon (US)", 0.01478676478125], "fl oz": ["fluid ounce (US)", 0.0295735295625], cup: ["cup (US)", 0.2365882365], pt: ["pint (US)", 0.473176473], qt: ["quart (US)", 0.946352946], gal: ["gallon (US)", 3.785411784], "imp gal": ["gallon (UK)", 4.54609], "in³": ["cubic inch", 0.016387064], "ft³": ["cubic foot", 28.316846592] } },
  temperature: { name: "Temperature", u: { "°C": ["Celsius"], "°F": ["Fahrenheit"], K: ["kelvin"] } },
  time: { name: "Time", u: { ms: ["millisecond", 0.001], s: ["second", 1], min: ["minute", 60], h: ["hour", 3600], d: ["day", 86400], wk: ["week", 604800], yr: ["year (365.25 days)", 31557600] } },
  speed: { name: "Speed", u: { "m/s": ["metres per second", 1], "km/h": ["kilometres per hour", 1 / 3.6], mph: ["miles per hour", 0.44704], "ft/s": ["feet per second", 0.3048], kn: ["knot", 1852 / 3600] } },
  area: { name: "Area", u: { "mm²": ["square millimetre", 1e-6], "cm²": ["square centimetre", 1e-4], "m²": ["square metre", 1], ha: ["hectare", 1e4], "km²": ["square kilometre", 1e6], "in²": ["square inch", 0.00064516], "ft²": ["square foot", 0.09290304], "yd²": ["square yard", 0.83612736], ac: ["acre", 4046.8564224], "mi²": ["square mile", 2589988.110336] } },
};
export function convertUnit(cat, v, from, to) {
  if (cat === "temperature") {
    const c = from === "°C" ? v : from === "°F" ? ((v - 32) * 5) / 9 : v - 273.15;
    return to === "°C" ? c : to === "°F" ? (c * 9) / 5 + 32 : c + 273.15;
  }
  const U = UNITS[cat].u;
  return (v * U[from][1]) / U[to][1];
}
function mountUnits(root) {
  let cat = "length", from = "m", to = "ft";
  const catSel = h("select.tl-input", { "aria-label": "Quantity" }, Object.entries(UNITS).map(([k, c]) => h("option", { value: k }, c.name)));
  const fromSel = h("select.tl-input", { "aria-label": "From unit" }), toSel = h("select.tl-input", { "aria-label": "To unit" });
  const valIn = numInput(1, () => render(), { step: "any", "aria-label": "Value" });
  const out = h("output.tl-big", { "aria-live": "polite" });
  const all = h("table.tl-table");
  const fill = () => {
    const opts = () => Object.entries(UNITS[cat].u).map(([k, [nm]]) => h("option", { value: k }, `${nm} (${k})`));
    fromSel.replaceChildren(...opts()); toSel.replaceChildren(...opts());
    fromSel.value = from; toSel.value = to;
  };
  function render() {
    const v = Number(valIn.value);
    if (!Number.isFinite(v)) { out.textContent = "Enter a number"; return; }
    out.textContent = `${fmt(v)} ${from} = ${fmt(convertUnit(cat, v, from, to), 8)} ${to}`;
    all.replaceChildren(h("tbody", Object.entries(UNITS[cat].u).map(([k, [nm]]) => h("tr" + (k === to ? ".tl-hlrow" : ""), h("td", nm), h("td.tl-r", fmt(convertUnit(cat, v, from, k), 8) + " " + k)))));
  }
  catSel.addEventListener("change", () => { cat = catSel.value; const ks = Object.keys(UNITS[cat].u); from = ks[cat === "temperature" ? 0 : Math.min(2, ks.length - 1)]; to = ks[cat === "temperature" ? 1 : Math.min(3, ks.length - 1)]; fill(); render(); });
  fromSel.addEventListener("change", () => { from = fromSel.value; render(); });
  toSel.addEventListener("change", () => { to = toSel.value; render(); });
  root.append(h("div.tl-stack", h("div.tl-row.tl-wrap", field("Quantity", catSel), field("Value", valIn), field("From", fromSel),
    btn("⇄", () => { [from, to] = [to, from]; fill(); render(); }, "tl-sm", { "aria-label": "Swap units", title: "Swap units" }), field("To", toSel)), out, h("details.tl-details", { open: true }, h("summary", "In every unit"), all)));
  fill(); render();
  return () => {};
}

/* ===================================================================== list */
function wrapMount(fn, cls) {
  return (root, ctx = {}) => {
    ensureCss();
    const box = h("div.tl-tool." + cls);
    root.append(box);
    let clean = () => {};
    try { clean = fn(box, ctx) || (() => {}); } catch (e) { box.append(h("p.tl-err", "This tool could not start: " + (e && e.message ? e.message : e))); }
    return () => { try { clean(); } catch { /* ignore */ } box.remove(); };
  };
}
export const TOOLS = [
  { id: "calc", name: "Scientific calculator", icon: "🧮", desc: "Type or tap expressions with powers, roots, trig, logs, memory and history.", mount: wrapMount(mountCalc, "tl-t-calc") },
  { id: "graph", name: "Graphing calculator", icon: "📈", desc: "Graph several functions, pan and zoom, trace, tables, roots and intersections.", mount: wrapMount(mountGraph, "tl-t-graph") },
  { id: "numberline", name: "Number line", icon: "↔️", desc: "Choose a range, place markers and make jumps forward or back.", mount: wrapMount(mountNumberLine, "tl-t-numberline") },
  { id: "fractions", name: "Fraction explorer", icon: "🍕", desc: "Compare fractions with bars and circles; find equivalents, decimals and percents.", mount: wrapMount(mountFractions, "tl-t-fractions") },
  { id: "areamodel", name: "Area model", icon: "🟦", desc: "Multiply two numbers by splitting them into place-value parts.", mount: wrapMount(mountAreaModel, "tl-t-areamodel") },
  { id: "unitcircle", name: "Unit circle", icon: "⭕", desc: "Drag the angle and watch sine, cosine and tangent, with exact values.", mount: wrapMount(mountUnitCircle, "tl-t-unitcircle") },
  { id: "timesgrid", name: "Times table grid", icon: "✖️", desc: "Explore the multiplication grid, highlight rows and columns, or quiz yourself.", mount: wrapMount(mountTimesGrid, "tl-t-timesgrid") },
  { id: "scratchpad", name: "Scratchpad", icon: "✏️", desc: "Work things out by hand with a finger, stylus or mouse.", mount: wrapMount(mountScratchpad, "tl-t-scratchpad") },
  { id: "formulas", name: "Formula sheets", icon: "📐", desc: "Key formulas from elementary maths to calculus, statistics, physics and chemistry.", mount: wrapMount(mountFormulas, "tl-t-formulas") },
  { id: "periodic", name: "Periodic table", icon: "⚛️", desc: "All 118 elements with symbols, masses and families.", mount: wrapMount(mountPeriodic, "tl-t-periodic") },
  { id: "units", name: "Unit converter", icon: "📏", desc: "Convert length, mass, volume, temperature, time, speed and area.", mount: wrapMount(mountUnits, "tl-t-units") },
];
export const _test = { toExpr, degWrap, exactTrig, radLabel, ptPos, factorial };
