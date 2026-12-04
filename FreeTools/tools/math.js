// Math tools: calculator, graphing, percentages, tip, loan, compound interest,
// discount, fractions, number bases, random picker, statistics.
import { h, haptic, device, toast, downloadBlob, debounce } from "../../core/core.js";
import { evaluate, compile, formatNumber, ExprError } from "../lib/expr.js";
import { stats, loanPayment, amortize, compound, tip as tipCalc, discount as discountCalc, evalFraction, toFraction } from "../lib/numbers.js";
import { convertBase, parseBig, formatBig, groupDigits, twosComplement } from "../lib/base.js";
import { randInt, shuffle } from "../lib/secrets.js";
import { btn, field, num, input, textarea, select, seg, toggle, kv, kvList, fmtN, money, parseNum, shareRow, copyText, card, emptyNote, errorBox, ic, playSound } from "../ui.js";

const labelled = (el, label) => { el.setAttribute("aria-label", label); el.title = label; return el; };
const isTyping = (e) => { const t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };

/* ============================================================= calculator */
export async function calculator(ctx) {
  let expr = "", justEvaluated = false, mode = ctx.pref("mode", device.form === "phone" ? "basic" : "sci"), angle = ctx.pref("angle", "deg");
  let memory = ctx.pref("memory", 0), ans = ctx.pref("ans", 0);
  const exprEl = h("div.calc-expr", { "aria-live": "polite" });
  const resEl = h("div.calc-res", { "aria-live": "polite" });
  const memEl = h("span.badge.calc-mem", { hidden: !memory }, "M");
  const angleBtn = h("button.chip.calc-angle", { type: "button", onclick: () => { angle = angle === "deg" ? "rad" : "deg"; ctx.setPref("angle", angle); angleBtn.textContent = angle.toUpperCase(); update(); } }, angle.toUpperCase());
  const histList = h("div.list.calc-hist");
  const toEval = (s) => s.replace(/Ans/g, "(ans)").replace(/E/g, "e");
  const tryEval = (s) => { try { const v = evaluate(toEval(s), { angle, vars: { ans } }); return Number.isFinite(v) || Number.isNaN(v) ? v : v; } catch { return undefined; } };
  function update() {
    exprEl.textContent = expr || "0";
    exprEl.classList.toggle("long", expr.length > 14);
    const v = expr && !justEvaluated ? tryEval(expr) : undefined;
    resEl.textContent = justEvaluated ? "" : typeof v === "number" && Number.isFinite(v) && !/^-?[\d.]+$/.test(expr) ? "= " + formatNumber(v) : "";
    memEl.hidden = !memory;
  }
  const lastNumRe = /(\(-)?(\d*\.?\d+(?:E[+-]?\d+)?)(\))?$/;
  function press(k) {
    haptic("tap");
    const ops = ["+", "−", "×", "÷", "^", "mod "];
    if (k === "=") return equals();
    if (k === "AC") { expr = ""; justEvaluated = false; return update(); }
    if (k === "⌫") { if (justEvaluated) expr = ""; else expr = expr.replace(/(sin|cos|tan|asin|acos|atan|ln|log|√|sqrt|abs)\($|Ans$|mod $|.$/u, ""); justEvaluated = false; return update(); }
    if (justEvaluated) {
      // An operator continues from the answer; anything else starts fresh.
      if (ops.includes(k) || k === "%" || k === "!" || k === "x²") expr = "Ans"; else expr = "";
      justEvaluated = false;
    }
    if (k === "±") {
      const m = lastNumRe.exec(expr);
      if (m) expr = m[1] && m[3] ? expr.slice(0, m.index) + m[2] : expr.slice(0, m.index) + "(-" + m[2] + ")";
      else expr = expr ? "-(" + expr + ")" : "-";
      return update();
    }
    if (k === "x²") k = "^2";
    else if (k === "xʸ") k = "^";
    else if (k === "1/x") { expr = expr ? "1/(" + expr + ")" : "1/"; return update(); }
    else if (k === "EXP") k = "E";
    else if (["sin", "cos", "tan", "asin", "acos", "atan", "ln", "log", "abs"].includes(k)) k += "(";
    else if (k === "√") k = "√(";
    else if (k === "π") k = "π";
    else if (k === "(") k = "(";
    // Replace a trailing operator with a new one.
    if (ops.includes(k) && ops.some((o) => expr.endsWith(o)) && !(k === "−" && !expr.endsWith("−"))) expr = expr.replace(/(mod |[+−×÷^])$/, "");
    if (k === "." ) { const m = /[\d.]*$/.exec(expr)[0]; if (m.includes(".")) return; if (!m) k = "0."; }
    expr += k;
    update();
  }
  async function equals() {
    if (!expr) return;
    let v;
    try { v = evaluate(toEval(expr), { angle, vars: { ans } }); }
    catch (e) { resEl.textContent = e instanceof ExprError ? e.message : "Error"; haptic("error"); return; }
    // 1/0, sqrt(-1), 171!: say so instead of showing ∞ or "Not a number" as an answer.
    if (typeof v !== "number" || !Number.isFinite(v)) { resEl.textContent = Number.isNaN(v) ? "Not a real number" : "Too big, or division by zero"; haptic("error"); return; }
    const r = formatNumber(v);
    const list = await ctx.history.add({ text: expr, result: r }, 100);
    if (Number.isFinite(v)) { ans = v; ctx.setPref("ans", ans); }
    expr = Number.isFinite(v) ? r.replace(/e([+-]?)/, "E$1").replace("E+", "E") : "";
    exprEl.textContent = r;
    resEl.textContent = "";
    justEvaluated = true;
    haptic("success");
    renderHist(list);
    exprEl.textContent = r;
  }
  function mem(k) {
    const v = tryEval(expr || "0");
    if (k === "MC") memory = 0;
    else if (k === "MR") { if (justEvaluated) { expr = ""; justEvaluated = false; } expr += formatNumber(memory); }
    else if (typeof v === "number" && Number.isFinite(v)) { memory += k === "M+" ? v : -v; if (!Number.isFinite(memory)) memory = 0; }
    ctx.setPref("memory", memory);
    toast(k === "MC" ? "Memory cleared" : k === "MR" ? "Memory recalled" : `Memory: ${formatNumber(memory)}`, { ms: 1100 });
    update();
  }
  function renderHist(list) {
    histList.replaceChildren(...list.slice(0, 50).map((e) => h("button.item.hist-item", { type: "button", onclick: () => { expr = e.text; justEvaluated = false; update(); } },
      h("div.meta", h("div.sub", e.text), h("div.title", "= " + e.result)))));
    histWrap.hidden = !list.length;
  }
  const key = (k, cls = "") => h("button.key" + (cls ? "." + cls : ""), { type: "button", onclick: () => press(k), "aria-label": { "÷": "divide", "×": "times", "−": "minus", "⌫": "backspace", "±": "plus or minus" }[k] || k }, k);
  const mkey = (k) => h("button.key.mem", { type: "button", onclick: () => mem(k) }, k);
  const basic = h("div.keys.basic",
    key("AC", "fn"), key("⌫", "fn"), key("%", "fn"), key("÷", "op"),
    key("7"), key("8"), key("9"), key("×", "op"),
    key("4"), key("5"), key("6"), key("−", "op"),
    key("1"), key("2"), key("3"), key("+", "op"),
    key("±"), key("0"), key("."), key("=", "eq"));
  const sci = h("div.keys.sci",
    ...["sin", "cos", "tan", "π", "asin", "acos", "atan", "e", "ln", "log", "√", "x²", "xʸ", "(", ")", "!", "1/x", "abs", "EXP", "Ans", "mod "].map((k) => key(k, "sci")));
  const memRow = h("div.keys.memrow", mkey("MC"), mkey("MR"), mkey("M+"), mkey("M−"));
  const pad = h("div.calc-pad", memRow, h("div.calc-keys", sci, basic));
  const setMode = (m) => { mode = m; ctx.setPref("mode", m); pad.dataset.mode = m; };
  setMode(mode);
  const histWrap = h("div.calc-hist-wrap", h("div.row", h("h3.grow", "History"), btn("delete", "Clear", async () => { await ctx.history.clear(); renderHist([]); }, "ghost sm")), histList);
  renderHist(await ctx.history.list());
  // Keyboard input (also numpad).
  ctx.on(window, "keydown", (e) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".backdrop")) return;
    const map = { "*": "×", "/": "÷", "-": "−", "+": "+", Enter: "=", "=": "=", Backspace: "⌫", Escape: "AC", Delete: "AC", "^": "xʸ", "(": "(", ")": ")", ".": ".", ",": ".", "%": "%", "!": "!", p: "π", e: "e", s: "sin", c: "cos", t: "tan", l: "ln", r: "√" };
    const k = /^\d$/.test(e.key) ? e.key : map[e.key];
    if (!k) return;
    e.preventDefault(); e.stopPropagation();
    press(k);
    const b = [...pad.querySelectorAll(".key")].find((x) => x.textContent === k);
    if (b) { b.classList.add("pressed"); setTimeout(() => b.classList.remove("pressed"), 120); }
  }, true);
  ctx.on(window, "paste", (e) => { if (isTyping(e)) return; const t = (e.clipboardData || window.clipboardData).getData("text"); if (t) { expr = t.replace(/\*/g, "×").replace(/\//g, "÷").trim(); justEvaluated = false; update(); } });
  update();
  return h("div.calc",
    h("div.calc-top",
      h("div.calc-screen", { tabindex: "0", role: "button", title: "Copy", "aria-label": "Copy the result", onclick: (e) => { if (e.target.closest("button")) return; const v = tryEval(expr || "0"); copyText(justEvaluated ? exprEl.textContent : Number.isFinite(v) ? formatNumber(v) : expr || "0"); }, onkeydown: (e) => { if (e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); e.stopPropagation(); e.currentTarget.click(); } } },
        h("div.row.calc-flags", memEl, angleBtn, h("span.grow")), exprEl, resEl),
      seg([["basic", "Basic"], ["sci", "Scientific"]], mode, setMode, "Calculator mode")),
    pad, histWrap);
}

/* ===================================================== graphing calculator */
const COLORS = ["#2f6fed", "#e0405e", "#1f9d6b", "#e67e22", "#7a4dff", "#00a3a3", "#c026d3"];
export async function graph(ctx) {
  let fns = ctx.pref("fns", ["sin(x)", "x^2/4 - 1"]);
  let view = { cx: 0, cy: 0, scale: 50 };
  let angle = "rad", trace = null;
  const canvas = h("canvas.graph-canvas", { tabindex: "0", "aria-label": "Graph. Drag to pan, scroll to zoom, arrows pan.", dataset: { nav: "off" } });
  const readout = h("div.graph-readout.small", "");
  const list = h("div.stack.fn-list");
  let compiled = [];
  const recompile = () => {
    compiled = fns.map((f, i) => { try { return f.trim() ? { f: compile(f.replace(/^y\s*=/, ""), { angle }), color: COLORS[i % COLORS.length], src: f } : null; } catch (e) { return { err: e.message, color: COLORS[i % COLORS.length], src: f }; } });
    ctx.setPref("fns", fns);
  };
  function renderList() {
    list.replaceChildren(...fns.map((f, i) => {
      const inp = input({ value: f, placeholder: "e.g. sin(x) or x^3 - 2x", "aria-label": `Function ${i + 1}`, oninput: () => { fns[i] = inp.value; recompile(); err.textContent = compiled[i]?.err || ""; draw(); } });
      const err = h("small.err-inline", compiled[i]?.err || "");
      return h("div.fn-row", h("span.fn-sw", { style: { background: COLORS[i % COLORS.length] } }), h("span.fn-y", "y ="), inp,
        h("button.icon-btn", { type: "button", "aria-label": "Remove", html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { fns.splice(i, 1); recompile(); renderList(); draw(); } }), err);
    }));
  }
  const W = () => canvas.clientWidth, H = () => canvas.clientHeight;
  const toPx = (x, y) => [W() / 2 + (x - view.cx) * view.scale, H() / 2 - (y - view.cy) * view.scale];
  const toWorld = (px, py) => [view.cx + (px - W() / 2) / view.scale, view.cy - (py - H() / 2) / view.scale];
  function niceStep(px) { const raw = px / view.scale, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 2 ? 2 : m < 5 ? 5 : 10) * p; }
  function draw() {
    const dpr = window.devicePixelRatio || 1, w = W(), hh = H();
    if (!w || !hh) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(canvas);
    const fg = cs.getPropertyValue("--text").trim() || "#000", line = cs.getPropertyValue("--line").trim() || "#ddd", muted = cs.getPropertyValue("--muted").trim() || "#888";
    g.fillStyle = cs.getPropertyValue("--panel").trim() || "#fff";
    g.fillRect(0, 0, w, hh);
    const step = niceStep(80);
    const [x0, y1] = toWorld(0, 0), [x1, y0] = toWorld(w, hh);
    g.lineWidth = 1; g.strokeStyle = line; g.fillStyle = muted; g.font = "11px system-ui, sans-serif";
    g.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { const [px] = toPx(x, 0); g.moveTo(px + 0.5, 0); g.lineTo(px + 0.5, hh); }
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { const [, py] = toPx(0, y); g.moveTo(0, py + 0.5); g.lineTo(w, py + 0.5); }
    g.stroke();
    const [ax, ay] = toPx(0, 0);
    g.strokeStyle = fg; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(0, ay + 0.5); g.lineTo(w, ay + 0.5); g.moveTo(ax + 0.5, 0); g.lineTo(ax + 0.5, hh); g.stroke(); g.globalAlpha = 1;
    const lab = (v) => formatNumber(+v.toPrecision(10), 6);
    const ly = Math.min(Math.max(ay + 13, 13), hh - 4), lx = Math.min(Math.max(ax + 4, 4), w - 40);
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) if (Math.abs(x) > step / 2) { const [px] = toPx(x, 0); g.fillText(lab(x), px + 3, ly); }
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) if (Math.abs(y) > step / 2) { const [, py] = toPx(0, y); g.fillText(lab(y), lx, py - 3); }
    g.lineWidth = 2.2;
    for (const c of compiled) {
      if (!c || !c.f) continue;
      g.strokeStyle = c.color; g.beginPath();
      let pen = false, prevY = null;
      for (let px = 0; px <= w; px += 1) {
        const [x] = toWorld(px, 0);
        let y; try { y = c.f({ x }); } catch { y = NaN; }
        const [, py] = toPx(x, y);
        if (!Number.isFinite(y) || Math.abs(py) > hh * 20 || (prevY !== null && Math.abs(py - prevY) > hh * 2)) { pen = false; prevY = Number.isFinite(y) ? py : null; continue; }
        if (pen) g.lineTo(px, py); else g.moveTo(px, py);
        pen = true; prevY = py;
      }
      g.stroke();
    }
    if (trace) {
      const vals = compiled.map((c) => { if (!c || !c.f) return null; try { return c.f({ x: trace }); } catch { return null; } });
      const [tx] = toPx(trace, 0);
      g.strokeStyle = muted; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(tx, 0); g.lineTo(tx, hh); g.stroke(); g.setLineDash([]);
      vals.forEach((v, i) => { if (v == null || !Number.isFinite(v)) return; const [, py] = toPx(trace, v); g.fillStyle = compiled[i].color; g.beginPath(); g.arc(tx, py, 4.5, 0, 7); g.fill(); });
      readout.textContent = `x = ${formatNumber(trace, 6)}   ` + vals.map((v, i) => (v == null ? "" : `y${i + 1} = ${formatNumber(v, 6)}`)).filter(Boolean).join("   ");
    } else readout.textContent = "Drag to move · scroll or pinch to zoom · tap to read values";
  }
  // Pointer pan / pinch / tap-to-trace.
  const pts = new Map();
  let lastDist = 0, moved = false;
  ctx.on(canvas, "pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; lastDist = Math.hypot(a.x - b.x, a.y - b.y); } });
  ctx.on(canvas, "pointermove", (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      view.cx -= dx / view.scale; view.cy += dy / view.scale;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (lastDist) zoom(d / lastDist); lastDist = d; moved = true; }
    draw();
  });
  const up = (e) => {
    if (pts.size === 1 && !moved) { const r = canvas.getBoundingClientRect(); trace = toWorld(e.clientX - r.left, e.clientY - r.top)[0]; draw(); }
    pts.delete(e.pointerId); lastDist = 0;
  };
  ctx.on(canvas, "pointerup", up); ctx.on(canvas, "pointercancel", up);
  ctx.on(canvas, "wheel", (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); draw(); }, { passive: false });
  ctx.on(canvas, "keydown", (e) => {
    const s = 40 / view.scale;
    const k = { ArrowLeft: () => (view.cx -= s), ArrowRight: () => (view.cx += s), ArrowUp: () => (view.cy += s), ArrowDown: () => (view.cy -= s), "+": () => zoom(1.25), "=": () => zoom(1.25), "-": () => zoom(0.8) }[e.key];
    if (k) { e.preventDefault(); k(); draw(); }
  });
  const zoom = (f) => { view.scale = Math.min(1e6, Math.max(1e-4, view.scale * f)); };
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => draw()); ro.observe(canvas); ctx.cleanup(() => ro.disconnect()); }
  recompile(); renderList();
  setTimeout(draw, 30);
  const angleSeg = seg([["rad", "Radians"], ["deg", "Degrees"]], angle, (v) => { angle = v; recompile(); draw(); }, "Angle");
  return h("div.stack",
    h("div.graph-wrap", canvas, readout),
    h("div.row.wrap",
      btn("add", "Zoom in", () => { zoom(1.5); draw(); }, "ghost sm"), btn("remove", "Zoom out", () => { zoom(1 / 1.5); draw(); }, "ghost sm"),
      btn("myLocation", "Reset view", () => { view = { cx: 0, cy: 0, scale: 50 }; trace = null; draw(); }, "ghost sm"),
      btn("download", "Save PNG", () => canvas.toBlob((b) => b && downloadBlob(b, "graph.png")), "ghost sm"), angleSeg),
    list,
    btn("add", "Add function", () => { fns.push(""); recompile(); renderList(); list.querySelector(".fn-row:last-child input")?.focus(); }, "ghost"),
    h("p.muted.small", "Functions: sin cos tan asin acos atan sinh cosh tanh sqrt cbrt abs ln log log2 exp floor ceil round sign min max · constants pi e · powers with ^ · implicit multiplication like 2x."));
}

/* ============================================================ percentages */
export function percent(ctx) {
  const rows = [
    { a: "What is", b: "% of", fn: (a, b) => (a / 100) * b, out: (v) => fmtN(v) },
    { a: "", b: "is what % of", fn: (a, b) => (a / b) * 100, out: (v) => fmtN(v) + "%" },
    { a: "% change from", b: "to", fn: (a, b) => ((b - a) / Math.abs(a)) * 100, out: (v) => (v > 0 ? "+" : "") + fmtN(v) + "%" },
    { a: "", b: "is this % of what:", fn: (a, b) => (a / b) * 100, out: (v) => fmtN(v) },
    { a: "Increase", b: "by %", fn: (a, b) => a * (1 + b / 100), out: (v) => fmtN(v) },
    { a: "Decrease", b: "by %", fn: (a, b) => a * (1 - b / 100), out: (v) => fmtN(v) },
    { a: "% difference between", b: "and", fn: (a, b) => (Math.abs(a - b) / ((a + b) / 2)) * 100, out: (v) => fmtN(v) + "%" },
  ];
  const saved = ctx.pref("vals", {});
  return h("div.stack.pct", rows.map((r, i) => {
    const res = h("output.pct-out", "—");
    const ia = num({ value: saved[i]?.[0] ?? "", "aria-label": `${(r.a || "Value").replace(/^%\s*/, "Percent ")}: first value`, placeholder: "0" }), ib = num({ value: saved[i]?.[1] ?? "", "aria-label": `${r.a || "Value"} ${r.b}: second value`, placeholder: "0" });
    const calc = () => {
      const a = parseNum(ia.value), b = parseNum(ib.value);
      const v = r.fn(a, b);
      res.textContent = Number.isFinite(v) ? r.out(v) : "—";
      saved[i] = [ia.value, ib.value]; ctx.setPref("vals", saved);
    };
    ia.oninput = ib.oninput = calc;
    calc();
    return h("div.pct-row.card", r.a ? h("span", r.a) : null, ia, h("span", r.b), ib, h("span.pct-eq", "="), res,
      h("button.icon-btn.sm", { type: "button", "aria-label": "Copy", onclick: () => res.textContent !== "—" && copyText(res.textContent), html: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>' }));
  }));
}

/* ================================================================ tip */
export function tip(ctx) {
  let pct = ctx.pref("pct", 15), people = 1, round = false;
  const bill = num({ placeholder: "0.00", "aria-label": "Bill amount" });
  const custom = num({ placeholder: "Custom %", value: "", "aria-label": "Custom tip percent", style: "max-width:140px" });
  const peopleOut = h("span.stepper-v", "1");
  const out = { tip: kv("Tip", "—", { big: true }), total: kv("Total", "—", { big: true }), each: kv("Each person pays", "—", { big: true }) };
  const calc = () => {
    const b = parseNum(bill.value) || 0;
    const p = custom.value ? parseNum(custom.value) : pct;
    const r = tipCalc(b, p || 0, people, { roundUp: round });
    out.tip.set(money(r.tip)); out.total.set(money(r.total)); out.each.set(money(r.each));
    out.each.hidden = people < 2;
    peopleOut.textContent = people;
  };
  bill.oninput = custom.oninput = calc;
  const s = seg([10, 12, 15, 18, 20, 25].map((x) => [x, x + "%"]), pct, (v) => { pct = v; custom.value = ""; ctx.setPref("pct", v); calc(); }, "Tip");
  calc();
  setTimeout(() => !device.touch && bill.focus(), 50);
  return h("div.stack.narrow",
    field("Bill", bill),
    field("Tip", h("div.row.wrap", s, custom)),
    field("People", h("div.row.stepper", labelled(btn("remove", "", () => { people = Math.max(1, people - 1); calc(); }, "ghost"), "Fewer people"), peopleOut, labelled(btn("add", "", () => { people = Math.min(1000, people + 1); calc(); }, "ghost"), "More people"))),
    toggle("Round each share up", round, (v) => { round = v; calc(); }),
    kvList([out.tip, out.total, out.each]),
    shareRow(() => `Bill ${bill.value || 0}, tip ${out.tip.textContent.replace("Tip", "")}. Total ${out.total.querySelector(".kv-v").textContent}${people > 1 ? `, ${out.each.querySelector(".kv-v").textContent} each (${people} people)` : ""}.`));
}

/* ================================================================ loan */
export function loan(ctx) {
  const v = ctx.pref("v", { amount: "250000", rate: "5.5", years: "25", extra: "" });
  const amount = num({ value: v.amount }), rate = num({ value: v.rate }), years = num({ value: v.years, "aria-label": "Length" }), extra = num({ value: v.extra, placeholder: "0" });
  let unit = ctx.pref("unit", "years");
  const res = h("div.stack");
  const calc = () => {
    ctx.setPref("v", { amount: amount.value, rate: rate.value, years: years.value, extra: extra.value });
    const P = parseNum(amount.value), r = parseNum(rate.value) || 0, n = Math.round((parseNum(years.value) || 0) * (unit === "years" ? 12 : 1)), x = parseNum(extra.value) || 0;
    if (!(P > 0 && n > 0)) { res.replaceChildren(emptyNote("Enter an amount, a rate and a length.")); return; }
    if (n > 1200) { res.replaceChildren(emptyNote("Loans up to 100 years (1200 months).")); return; }
    if (r < 0 || r > 1000) { res.replaceChildren(emptyNote("Use a yearly rate between 0% and 1000%.")); return; }
    const base = amortize(P, r, n, 0), withX = x > 0 ? amortize(P, r, n, x) : null;
    const s = withX || base;
    const payoff = new Date(); payoff.setMonth(payoff.getMonth() + s.months);
    const yearly = [];
    s.rows.forEach((row) => { const y = Math.ceil(row.month / 12); const e = yearly[y - 1] || (yearly[y - 1] = { y, principal: 0, interest: 0, balance: 0 }); e.principal += row.principal; e.interest += row.interest; e.balance = row.balance; });
    res.replaceChildren(
      kvList([kv("Monthly payment", money(base.payment + x), { big: true }), kv("Total interest", money(s.totalInterest)), kv("Total paid", money(s.totalPaid)), kv("Paid off", payoff.toLocaleDateString(undefined, { month: "long", year: "numeric" }))]),
      withX ? h("p.good", `Paying ${money(x)} extra each month saves ${money(base.totalInterest - withX.totalInterest)} interest and finishes ${base.months - withX.months} months sooner.`) : null,
      h("div.bar-split", { title: "Principal vs interest" }, h("span", { style: { flex: P } }, "Principal"), h("span.int", { style: { flex: s.totalInterest } }, "Interest")),
      h("details", h("summary", "Year-by-year table"),
        h("div.table-wrap", h("table.tbl", h("thead", h("tr", h("th", "Year"), h("th", "Principal"), h("th", "Interest"), h("th", "Balance"))),
          h("tbody", yearly.map((e) => h("tr", h("td", e.y), h("td", money(e.principal)), h("td", money(e.interest)), h("td", money(e.balance)))))))),
      shareRow(() => `Loan ${money(P)} at ${r}% over ${n} months: ${money(base.payment + x)}/month, total interest ${money(s.totalInterest)}.`));
  };
  for (const i of [amount, rate, years, extra]) i.oninput = calc;
  calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Loan amount", amount), field("Interest rate (% per year)", rate),
      field("Length", h("div.row", years, select([["years", "years"], ["months", "months"]], unit, (u) => { unit = u; ctx.setPref("unit", u); calc(); }, { style: "max-width:120px", "aria-label": "Length unit" }))),
      field("Extra each month (optional)", extra)),
    res);
}

/* ===================================================== compound interest */
export function interest(ctx) {
  const v = ctx.pref("v", { p: "10000", r: "5", y: "10", c: "200", n: "12" });
  const p = num({ value: v.p }), r = num({ value: v.r }), y = num({ value: v.y }), c = num({ value: v.c });
  let n = v.n;
  const res = h("div.stack");
  const calc = () => {
    ctx.setPref("v", { p: p.value, r: r.value, y: y.value, c: c.value, n });
    const out = compound({ principal: parseNum(p.value) || 0, ratePct: parseNum(r.value) || 0, years: Math.min(100, parseNum(y.value) || 0), n: Number(n), contribution: parseNum(c.value) || 0 });
    const max = Math.max(1, ...out.rows.map((x) => x.balance));
    res.replaceChildren(
      kvList([kv("Final balance", money(out.final), { big: true }), kv("You put in", money(out.contributed)), kv("Interest earned", money(out.interest))]),
      h("div.bars", out.rows.map((row) => h("div.bar-row", h("span.bar-l", "Y" + row.year), h("div.bar", h("span.bar-c", { style: { width: (row.contributed / max) * 100 + "%" } }), h("span.bar-i", { style: { width: (row.interest / max) * 100 + "%" } })), h("span.bar-v", money(row.balance))))),
      h("div.row.small.muted", h("span.legend.c"), "Deposits", h("span.legend.i"), "Interest"));
  };
  for (const i of [p, r, y, c]) i.oninput = calc;
  calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Starting amount", p), field("Interest rate (% per year)", r), field("Years", y), field("Monthly deposit", c),
      field("Compounding", select([["1", "Yearly"], ["4", "Quarterly"], ["12", "Monthly"], ["365", "Daily"]], n, (x) => { n = x; calc(); }))),
    res);
}

/* ============================================================== discount */
export function discount(ctx) {
  const price = num({ placeholder: "0.00" }), off = num({ value: ctx.pref("off", "20") }), off2 = num({ placeholder: "optional" }), tax = num({ value: ctx.pref("tax", "") , placeholder: "0" });
  const out = { saved: kv("You save", "—"), after: kv("Price after discount", "—", { big: true }), tax: kv("Tax", "—"), total: kv("Final price", "—", { big: true }) };
  const rev = num({ placeholder: "Price including tax" }), revOut = kv("Price before tax", "—"), revTax = kv("Tax part", "—");
  const calc = () => {
    ctx.setPref("off", off.value); ctx.setPref("tax", tax.value);
    const P = parseNum(price.value) || 0, d1 = parseNum(off.value) || 0, d2 = parseNum(off2.value) || 0, t = parseNum(tax.value) || 0;
    const a = discountCalc(P, d1, 0), b = discountCalc(a.after, d2, t);
    out.saved.set(money(P - b.after) + (P ? ` (${fmtN(((P - b.after) / P) * 100, { max: 1 })}%)` : ""));
    out.after.set(money(b.after)); out.tax.set(money(b.tax)); out.total.set(money(b.total));
    const R = parseNum(rev.value) || 0;
    revOut.set(money(R / (1 + t / 100))); revTax.set(money(R - R / (1 + t / 100)));
  };
  for (const i of [price, off, off2, tax, rev]) i.oninput = calc;
  calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Original price", price), field("Discount %", off), field("Extra discount % (stacked)", off2), field("Sales tax / VAT %", tax)),
    kvList(Object.values(out)),
    card(h("h3", "Remove tax from a price"), field("Price including tax (uses the tax rate above)", rev), kvList([revOut, revTax])));
}

/* ============================================================== fractions */
export function fraction(ctx) {
  const ex = input({ value: ctx.pref("ex", "1 1/2 + 3/4"), placeholder: "e.g. 2/3 × (1 1/4 - 1/2)", "aria-label": "Fraction expression" });
  const err = errorBox();
  const out = { frac: kv("Fraction", "—", { big: true, mono: true }), mixed: kv("Mixed number", "—", { mono: true }), dec: kv("Decimal", "—", { mono: true }) };
  const dec = input({ placeholder: "e.g. 0.375 or 3.14159", inputmode: "decimal" });
  const decOut = kv("As a fraction", "—", { big: true, mono: true });
  const calc = () => {
    ctx.setPref("ex", ex.value);
    try {
      const v = evalFraction(ex.value);
      out.frac.set(v.toString()); out.mixed.set(v.mixed()); out.dec.set(formatNumber(v.valueOf(), 12)); err.show("");
    } catch (e) { err.show(ex.value.trim() ? e.message : ""); }
    const d = parseNum(dec.value);
    try { decOut.set(Number.isFinite(d) ? `${toFraction(d, 10000).toString()}  (${toFraction(d, 10000).mixed()})` : "—"); } catch { decOut.set("—"); }
  };
  ex.oninput = dec.oninput = calc;
  calc();
  return h("div.stack.narrow", field("Expression", ex, "Use spaces for mixed numbers (1 1/2). Operators + − × ÷ ^ and brackets."), err, kvList(Object.values(out)),
    card(h("h3", "Decimal to fraction"), dec, decOut));
}

/* ============================================================== bases */
export function base(ctx) {
  const bases = [[2, "Binary"], [8, "Octal"], [10, "Decimal"], [16, "Hexadecimal"]];
  let custom = ctx.pref("custom", 36), bits = ctx.pref("bits", 32);
  const inputs = new Map();
  const err = errorBox();
  const info = h("div.small.muted");
  const twos = kv("Two's complement", "—", { mono: true });
  let value = 0n;
  const show = (from) => {
    for (const [b, el] of inputs) if (b !== from) {
      el.value = b === 2 ? groupDigits(formatBig(value, 2), 4) : b === 16 ? formatBig(value, 16).toUpperCase() : formatBig(value, b);
    }
    const abs = value < 0n ? -value : value;
    info.textContent = `${abs.toString(2).length} bits · ${Math.ceil(abs.toString(16).length / 2) || 1} bytes`;
    // Fits when −2^(bits−1) ≤ value < 2^bits (unsigned values up to the top show as their bit pattern).
    const lim = 1n << BigInt(bits);
    try { twos.set(value >= -(lim >> 1n) && value < lim ? groupDigits(twosComplement(value, bits), 4) : `Doesn't fit in ${bits} bits`); } catch { twos.set("—"); }
  };
  const mk = (b, label) => {
    const el = input({ "aria-label": label, class: "input mono", inputmode: b === 10 ? "numeric" : "text",
      oninput: () => {
        const s = el.value.trim();
        if (!s) { value = 0n; err.show(""); for (const [bb, e2] of inputs) if (bb !== b) e2.value = ""; info.textContent = ""; twos.set("—"); return; }
        if (s.length > 4000) { err.show("That's too long: up to 4000 digits."); return; }
        try {
          if (s.includes(".")) { err.show(""); for (const [bb, e2] of inputs) if (bb !== b) e2.value = convertBase(s, b, bb); return; }
          value = parseBig(s, b); err.show(""); show(b); ctx.setPref("last", value.toString());
        } catch (e) { err.show(e.message); }
      } });
    inputs.set(b, el);
    return field(label + (b === custom && ![2, 8, 10, 16].includes(b) ? "" : ""), el);
  };
  const fields = bases.map(([b, l]) => mk(b, l));
  const customWrap = h("div");
  const renderCustom = () => { inputs.delete([...inputs.keys()].find((k) => ![2, 8, 10, 16].includes(k))); customWrap.replaceChildren(mk(custom, `Base ${custom}`)); show(-1); };
  value = BigInt(ctx.pref("last", "255"));
  renderCustom();
  show(-1);
  return h("div.stack.narrow", ...fields,
    h("div.row.wrap", h("span.small", "Other base"), select(Array.from({ length: 35 }, (_, i) => [i + 2, String(i + 2)]).filter(([b]) => ![2, 8, 10, 16].includes(b)), custom, (b) => { custom = Number(b); ctx.setPref("custom", custom); renderCustom(); }, { style: "max-width:100px", "aria-label": "Other base" })),
    customWrap, err, info,
    card(h("div.row", h("h3.grow", "How it's stored"), select([[8, "8-bit"], [16, "16-bit"], [32, "32-bit"], [64, "64-bit"]], bits, (b) => { bits = Number(b); ctx.setPref("bits", bits); show(-1); }, { style: "max-width:120px", "aria-label": "Bit width" })), twos,
      h("p.small.muted", "Negative numbers in computers use two's complement: type -1 in Decimal to see 1111 1111…")));
}

/* ============================================================ random picker */
export function random(ctx) {
  let mode = ctx.pref("mode", "number");
  const area = h("div.stack");
  const big = (t) => h("div.rand-big", { "aria-live": "polite" }, t);
  const views = {
    number() {
      const min = num({ value: ctx.pref("min", "1") }), max = num({ value: ctx.pref("max", "100") }), count = num({ value: "1" });
      let unique = true;
      const out = big("?");
      const roll = () => {
        let a = Math.ceil(parseNum(min.value)), b = Math.floor(parseNum(max.value)), n = Math.min(1000, Math.max(1, parseInt(count.value) || 1));
        if (!Number.isFinite(a) || !Number.isFinite(b)) { out.textContent = "?"; toast("Enter two whole numbers."); return; }
        if (a > b) [a, b] = [b, a];
        if (Math.abs(a) > 2 ** 32 || Math.abs(b) > 2 ** 32 || b - a + 1 > 2 ** 32) { toast("Use numbers within ±4,294,967,296."); return; }
        ctx.setPref("min", min.value); ctx.setPref("max", max.value);
        let res;
        if (unique && n > 1) { if (n > b - a + 1) n = b - a + 1; const set = new Set(); while (set.size < n) set.add(a + randInt(b - a + 1)); res = [...set]; }
        else res = Array.from({ length: n }, () => a + randInt(b - a + 1));
        out.textContent = res.join(", "); out.classList.toggle("many", res.length > 3); haptic("success"); animate(out);
      };
      return [h("div.grid3", field("From", min), field("To", max), field("How many", count)), toggle("No repeats", unique, (v) => (unique = v)), out, btn("shuffle", "Pick", roll, "primary block lg-btn"), shareRow(() => out.textContent)];
    },
    dice() {
      let n = ctx.pref("dice", 2), sides = ctx.pref("sides", 6);
      const out = h("div.dice-row"), total = h("div.rand-total", "");
      const roll = () => {
        const r = Array.from({ length: n }, () => 1 + randInt(sides));
        out.replaceChildren(...r.map((x) => h("div.die" + (sides === 6 ? ".d6" : ""), { "aria-label": String(x) }, sides === 6 ? "⚀⚁⚂⚃⚄⚅"[x - 1] : String(x))));
        total.textContent = n > 1 ? `Total ${r.reduce((a, b) => a + b, 0)}` : ""; haptic("success"); animate(out);
      };
      return [h("div.row.wrap", seg([1, 2, 3, 4, 5, 6].map((x) => [x, String(x)]), n, (v) => { n = v; ctx.setPref("dice", v); }, "Number of dice"),
        select([4, 6, 8, 10, 12, 20, 100].map((s) => [s, "d" + s]), sides, (v) => { sides = Number(v); ctx.setPref("sides", sides); }, { style: "max-width:100px", "aria-label": "Sides" })),
        out, total, btn("shuffle", "Roll", roll, "primary block lg-btn")];
    },
    coin() {
      const out = big("?"), tally = h("div.small.muted", "");
      let heads = 0, tails = 0;
      const flip = () => { const hds = randInt(2) === 0; hds ? heads++ : tails++; out.textContent = hds ? "Heads" : "Tails"; tally.textContent = `Heads ${heads} · Tails ${tails}`; haptic("success"); animate(out, "flip"); };
      return [out, tally, btn("shuffle", "Flip", flip, "primary block lg-btn")];
    },
    wheel() {
      const ta = textarea({ rows: 5, value: ctx.pref("wheel", "Pizza\nTacos\nSushi\nPasta\nCurry\nBurgers"), "aria-label": "Choices, one per line" });
      const c = h("canvas.wheel", { width: 600, height: 600, "aria-hidden": "true" });
      const out = big("");
      let rot = 0, spinning = false;
      const items = () => ta.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 40);
      const drawW = () => {
        const g = c.getContext("2d"), it = items(), n = Math.max(1, it.length), R = 290;
        g.clearRect(0, 0, 600, 600);
        g.save(); g.translate(300, 300); g.rotate(rot);
        it.forEach((t, i) => {
          g.fillStyle = `hsl(${(i * 360) / n} 65% 55%)`;
          g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, (i * 2 * Math.PI) / n, ((i + 1) * 2 * Math.PI) / n); g.fill();
          g.save(); g.rotate(((i + 0.5) * 2 * Math.PI) / n); g.fillStyle = "#fff"; g.font = `bold ${n > 16 ? 18 : 26}px system-ui`; g.textAlign = "right"; g.fillText(t.slice(0, 18), R - 16, 9); g.restore();
        });
        g.restore();
        g.fillStyle = "#222"; g.beginPath(); g.moveTo(580, 300); g.lineTo(600, 282); g.lineTo(600, 318); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(300, 300, 26, 0, 7); g.fill();
      };
      const spin = () => {
        if (spinning) return;
        const it = items(); if (it.length < 2) { toast("Add at least two choices."); return; }
        ctx.setPref("wheel", ta.value);
        spinning = true; out.textContent = "";
        const start = rot, target = rot + 6 * Math.PI + Math.random() * 0 + (randInt(3600) / 3600) * 2 * Math.PI, t0 = performance.now(), dur = 3800;
        const step = (now) => {
          const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
          rot = start + (target - start) * e; drawW();
          if (p < 1) requestAnimationFrame(step);
          else {
            spinning = false;
            const n = it.length, a = ((-rot % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            out.textContent = it[Math.floor((a / (2 * Math.PI)) * n) % n]; haptic("success"); playSound("soft");
          }
        };
        requestAnimationFrame(step);
      };
      ta.oninput = drawW;
      setTimeout(drawW);
      return [h("div.wheel-wrap", c), out, btn("shuffle", "Spin", spin, "primary block lg-btn"), field("Choices (one per line)", ta)];
    },
    list() {
      const ta = textarea({ rows: 6, value: ctx.pref("list", ""), placeholder: "One name or item per line", "aria-label": "Items" });
      const out = h("ol.rand-list"), pickOut = big("");
      const items = () => ta.value.split("\n").map((s) => s.trim()).filter(Boolean);
      const groups = num({ value: "2", style: "max-width:90px" });
      return [field("Items", ta), h("div.row.wrap",
        btn("shuffle", "Shuffle", () => { ctx.setPref("list", ta.value); pickOut.textContent = ""; out.replaceChildren(...shuffle(items()).map((x) => h("li", x))); }, "primary"),
        btn("check", "Pick one", () => { const it = items(); if (!it.length) return; ctx.setPref("list", ta.value); out.replaceChildren(); pickOut.textContent = it[randInt(it.length)]; animate(pickOut); haptic("success"); }),
        btn("grid", "Make groups", () => {
          const it = shuffle(items()), g = Math.max(1, Math.min(it.length, parseInt(groups.value) || 2));
          const gs = Array.from({ length: g }, () => []); it.forEach((x, i) => gs[i % g].push(x));
          pickOut.textContent = ""; out.replaceChildren(...gs.map((x, i) => h("li", h("strong", `Group ${i + 1}: `), x.join(", "))));
        }), groups), pickOut, out, shareRow(() => pickOut.textContent || [...out.children].map((li, i) => `${i + 1}. ${li.textContent}`).join("\n"))];
    },
  };
  const render = () => { ctx.setPref("mode", mode); area.replaceChildren(...views[mode]()); };
  render();
  ctx.key(" ", "Pick / roll again", () => area.querySelector(".lg-btn")?.click(), { when: () => !document.activeElement || !/^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName) });
  return h("div.stack.narrow", seg([["number", "Number"], ["dice", "Dice"], ["coin", "Coin"], ["wheel", "Wheel"], ["list", "List"]], mode, (m) => { mode = m; render(); }, "Mode"), area);
}
function animate(el, kind = "pop") { el.classList.remove("anim-pop", "anim-flip"); void el.offsetWidth; el.classList.add("anim-" + kind); }

/* ============================================================= statistics */
export { statsTool as stats };
function statsTool(ctx) {
  const ta = textarea({ rows: 6, value: ctx.pref("data", "12 15 11 9 14 15 18 21 15 10"), placeholder: "Numbers separated by spaces, commas or lines", "aria-label": "Numbers" });
  const res = h("div.stack");
  const calc = () => {
    ctx.setPref("data", ta.value);
    const xs = ta.value.split(/[\s,;|\t]+/).map((s) => parseNum(s)).filter((n) => Number.isFinite(n));
    const s = stats(xs);
    if (!s) { res.replaceChildren(emptyNote("Type some numbers.")); return; }
    // Sample SD needs 2+ values, geometric/harmonic means need positives: show a dash, not "Not a number".
    const f = (x) => (Number.isFinite(x) ? fmtN(x, { sig: 8 }) : "—");
    const rows = [["Count", s.count], ["Sum", f(s.sum)], ["Mean (average)", f(s.mean)], ["Median", f(s.median)], ["Mode", s.mode.length ? s.mode.map(f).join(", ") : "none"],
      ["Minimum", f(s.min)], ["Maximum", f(s.max)], ["Range", f(s.range)], ["Q1 / Q3", `${f(s.q1)} / ${f(s.q3)}`], ["Interquartile range", f(s.iqr)],
      ["Std deviation (sample)", f(s.sampleStdDev)], ["Std deviation (population)", f(s.popStdDev)], ["Variance (sample)", f(s.sampleVariance)], ["Variance (population)", f(s.popVariance)],
      ["Standard error", f(s.stdError)], ["Geometric mean", f(s.geometricMean)], ["Harmonic mean", f(s.harmonicMean)], ["Skewness", f(s.skewness)]];
    // Histogram with ~sqrt(n) bins.
    const bins = Math.min(20, Math.max(3, Math.round(Math.sqrt(s.count)))), w = s.range / bins || 1, counts = new Array(bins).fill(0);
    for (const x of xs) counts[Math.min(bins - 1, Math.floor((x - s.min) / w))]++;
    const top = Math.max(...counts);
    res.replaceChildren(h("div.kvs.kvs-grid", rows.map(([l, v]) => kv(l, String(v)))),
      h("div.hist", { "aria-label": "Histogram" }, counts.map((c, i) => h("div.hbar", { style: { height: (c / top) * 100 + "%" }, title: `${f(s.min + i * w)} – ${f(s.min + (i + 1) * w)}: ${c}` }))),
      h("details", h("summary", "Sorted values"), h("p.mono.small", s.sorted.slice(0, 5000).map(f).join(", ") + (s.count > 5000 ? `, … (${s.count - 5000} more)` : ""))),
      shareRow(() => rows.map(([l, v]) => `${l}: ${v}`).join("\n")));
  };
  ta.oninput = debounce(calc, 120);
  calc();
  return h("div.stack", field("Numbers", ta), res);
}
