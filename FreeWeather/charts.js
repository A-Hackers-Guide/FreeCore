// Canvas charts, no libraries: lines, filled areas and bars on a shared time
// axis with left/right value axes, day separators, a "now" marker and a
// touch/mouse/keyboard crosshair with a tooltip.
import { h } from "../core/core.js";
import { tHour, tDay, tTime, tDayLong } from "./wx.js";

const css = (name, el = document.documentElement) => getComputedStyle(el).getPropertyValue(name).trim();

// chart({ times, tz, series: [{ label, values, color, type: "line"|"area"|"bar", axis: "left"|"right", fmt, dash, min, max }], height, step: "hour"|"day", bands })
export function chart(opts) {
  const { times, tz, series, height = 200, step = "hour", now = Date.now() / 1000, bands = [], xLabel, tipTitle, title } = opts;
  const when = (t) => (tipTitle ? tipTitle(t) : step === "hour" ? tDay(t, tz) + " " + tTime(t, tz) : tDayLong(t, tz));
  const summaryText = describeChart({ times, series, when, title });
  const wrap = h("div.wx-chart", { tabindex: "0", role: "group", "aria-roledescription": "chart", "aria-label": summaryText + " Use the left and right arrow keys to read each value; Home and End jump to the ends.", dataset: { nav: "off" } });
  const canvas = h("canvas", { "aria-hidden": "true" });
  const tip = h("div.wx-tip", { hidden: true });
  // What the crosshair shows, announced for screen readers.
  const live = h("div.sr-only", { role: "status", "aria-live": "polite" });
  wrap.append(canvas, tip, live);
  const ctx = canvas.getContext("2d");
  let W = 0, Hh = height, dpr = 1, hover = -1;
  const pad = { l: 40, r: series.some((s) => s.axis === "right") ? 40 : 12, t: 12, b: 26 };

  function range(axis) {
    const ss = series.filter((s) => (s.axis || "left") === axis && !s.hidden);
    if (!ss.length) return null;
    let lo = Infinity, hi = -Infinity;
    for (const s of ss) for (const v of s.values) if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const fixedMin = ss.find((s) => s.min != null), fixedMax = ss.find((s) => s.max != null);
    if (fixedMin) lo = Math.min(lo, fixedMin.min);
    if (fixedMax) hi = Math.max(hi, fixedMax.max);
    if (hi - lo < 1e-6) { hi += 1; lo -= ss.some((s) => s.type === "bar") ? 0 : 1; }
    const span = hi - lo, stepV = nice(span / 4);
    lo = Math.floor(lo / stepV) * stepV; hi = Math.ceil(hi / stepV) * stepV;
    if (ss.every((s) => s.type === "bar" || s.min === 0)) lo = Math.max(0, lo);
    let fmt = ss[0].fmt || ((v) => Math.round(v));
    // Small values in coarse units (0.004 in) would label every tick "0.00 in":
    // fall back to as many decimals as the tick step needs, keeping the unit.
    if (String(fmt(lo)) === String(fmt(lo + stepV))) {
      const base = fmt, dec = Math.min(4, Math.max(0, -Math.floor(Math.log10(stepV)))), unit = (v) => String(base(v)).replace(/^[-−+]?[\d.,]+/, "");
      fmt = (v) => (+v).toFixed(dec) + unit(v);
    }
    return { lo, hi, step: stepV, fmt };
  }
  function nice(x) { const p = 10 ** Math.floor(Math.log10(x)), f = x / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }

  function draw() {
    if (!W) return;
    const text = css("--text") || "#222", muted = css("--muted") || "#888", line = css("--line") || "#ddd", accent = css("--accent") || "#0b8fd6";
    ctx.clearRect(0, 0, W, Hh);
    const L = range("left"), R = range("right");
    ctx.font = `${11 * (parseFloat(css("--text-scale")) || 1)}px system-ui, sans-serif`;
    const widest = (r) => { let m = 0; for (let v = r.lo; v <= r.hi + 1e-9; v += r.step) m = Math.max(m, ctx.measureText(r.fmt(v)).width); return m; };
    const n = times.length, x0 = L ? Math.max(28, widest(L) + 10) : 12, x1 = W - (R ? Math.max(28, widest(R) + 10) : 12), y0 = pad.t, y1 = Hh - pad.b;
    pad.l = x0; pad.r = W - x1;
    const X = (i) => x0 + (n <= 1 ? 0 : (i / (n - 1)) * (x1 - x0));
    const Y = (v, r) => y1 - ((v - r.lo) / (r.hi - r.lo)) * (y1 - y0);
    ctx.textBaseline = "middle";
    // background bands (night shading etc.)
    for (const b of bands) {
      const a = times.findIndex((t) => t >= b[0]), z = times.findIndex((t) => t >= b[1]);
      const xa = a < 0 ? null : X(a), xz = z < 0 ? x1 : X(z);
      if (xa == null) continue;
      ctx.fillStyle = b[2] || "rgba(120,130,160,.09)"; ctx.fillRect(xa, y0, xz - xa, y1 - y0);
    }
    // grid + axes
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.fillStyle = muted;
    const grid = L || R;
    if (grid) for (let v = grid.lo; v <= grid.hi + 1e-9; v += grid.step) {
      const y = Math.round(Y(v, grid)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
    // x labels
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    const every = Math.max(1, Math.ceil(n / Math.max(2, (x1 - x0) / (step === "hour" ? 46 : 40))));
    let lastDay = "";
    for (let i = 0; i < n; i++) {
      const d = tDay(times[i], tz);
      if (step === "hour" && d !== lastDay && i > 0) {
        ctx.strokeStyle = line; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(Math.round(X(i)) + 0.5, y0); ctx.lineTo(Math.round(X(i)) + 0.5, y1); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = text; ctx.fillText(d, X(i), y1 + 13);
      }
      lastDay = d;
      if (i % every === 0) { ctx.fillStyle = muted; ctx.fillText(xLabel ? xLabel(times[i]) : step === "hour" ? tHour(times[i], tz) : tDay(times[i], tz), X(i), y1 + 3); }
    }
    // series
    const bars = series.filter((s) => s.type === "bar" && !s.hidden);
    const bw = Math.max(1, ((x1 - x0) / Math.max(1, n)) * 0.7 / Math.max(1, bars.length));
    for (const s of series) {
      if (s.hidden) continue;
      const r = (s.axis || "left") === "right" ? R : L;
      if (!r) continue;
      if (s.type === "bar") {
        const k = bars.indexOf(s);
        ctx.fillStyle = s.color;
        s.values.forEach((v, i) => { if (v == null || v <= 0) return; const y = Y(v, r); ctx.fillRect(X(i) - (bw * bars.length) / 2 + k * bw, y, bw, y1 - y); });
        continue;
      }
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2.2; ctx.setLineDash(s.dash || []); ctx.lineJoin = "round";
      ctx.beginPath(); let started = false;
      s.values.forEach((v, i) => { if (v == null) { started = false; return; } const x = X(i), y = Y(v, r); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
      if (s.type === "area") {
        const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, s.color + "55"); g.addColorStop(1, s.color + "05");
        ctx.fillStyle = g; ctx.beginPath();
        let first = -1, lastI = -1;
        s.values.forEach((v, i) => { if (v == null) return; if (first < 0) { first = i; ctx.moveTo(X(i), y1); } ctx.lineTo(X(i), Y(v, r)); lastI = i; });
        if (first >= 0) { ctx.lineTo(X(lastI), y1); ctx.closePath(); ctx.fill(); }
      }
    }
    // value axes (after the series so bars never cover them)
    ctx.fillStyle = muted; ctx.textBaseline = "middle";
    if (L) { ctx.textAlign = "right"; for (let v = L.lo; v <= L.hi + 1e-9; v += L.step) ctx.fillText(L.fmt(v), x0 - 6, Y(v, L)); }
    if (R) { ctx.textAlign = "left"; for (let v = R.lo; v <= R.hi + 1e-9; v += R.step) ctx.fillText(R.fmt(v), x1 + 6, Y(v, R)); }
    // now marker
    if (now >= times[0] && now <= times[n - 1]) {
      let i = times.findIndex((t) => t > now); if (i < 1) i = 1;
      const f = (now - times[i - 1]) / (times[i] - times[i - 1]);
      const x = X(i - 1) + f * (X(i) - X(i - 1));
      ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    }
    // crosshair
    if (hover >= 0 && hover < n) {
      const x = X(hover);
      ctx.strokeStyle = text; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.globalAlpha = 1;
      for (const s of series) {
        const v = s.values[hover], r = (s.axis || "left") === "right" ? R : L;
        if (s.hidden || v == null || !r || s.type === "bar") continue;
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(x, Y(v, r), 4, 0, 6.283); ctx.fill();
      }
      tip.hidden = false;
      tip.replaceChildren(h("strong", when(times[hover])),
        ...series.filter((s) => !s.hidden && s.values[hover] != null).map((s) => h("div", h("i", { style: { background: s.color } }), s.label + ": ", h("b", (s.tip || s.fmt || String)(s.values[hover])))));
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(W - tw - 4, Math.max(4, x + 12 + tw > W ? x - tw - 12 : x + 12)) + "px";
    } else tip.hidden = true;
  }
  function resize() {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    dpr = Math.min(2.5, devicePixelRatio || 1); W = r.width; Hh = height * (parseFloat(css("--text-scale")) || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
    canvas.style.height = Hh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  const pick = (clientX) => {
    const r = canvas.getBoundingClientRect(), n = times.length;
    const f = (clientX - r.left - pad.l) / (r.width - pad.l - pad.r);
    hover = Math.max(0, Math.min(n - 1, Math.round(f * (n - 1))));
    draw();
  };
  canvas.addEventListener("pointermove", (e) => pick(e.clientX));
  canvas.addEventListener("pointerdown", (e) => pick(e.clientX));
  canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hover = -1; draw(); } });
  const announce = () => { if (hover < 0) return; live.textContent = when(times[hover]) + ": " + series.filter((s) => !s.hidden && s.values[hover] != null).map((s) => s.label + " " + (s.tip || s.fmt || String)(s.values[hover])).join(", "); };
  wrap.addEventListener("keydown", (e) => {
    const n = times.length;
    let to = null;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") to = (hover < 0 ? 0 : hover) + (e.key === "ArrowRight" ? 1 : -1);
    else if (e.key === "Home") to = 0; else if (e.key === "End") to = n - 1;
    else if (e.key === "PageDown" || e.key === "PageUp") to = (hover < 0 ? 0 : hover) + (e.key === "PageDown" ? 1 : -1) * (step === "hour" ? 6 : 3);
    if (to != null) { e.preventDefault(); e.stopPropagation(); hover = Math.max(0, Math.min(n - 1, to)); draw(); announce(); }
    if (e.key === "Escape") { hover = -1; draw(); }
  });
  wrap.addEventListener("blur", () => { hover = -1; draw(); });
  // Self-disconnecting observer: charts are rebuilt on every update.
  let seen = false;
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => { if (!wrap.isConnected) { if (seen) ro.disconnect(); return; } seen = true; resize(); }); ro.observe(wrap); }
  else setTimeout(resize, 50);
  wrap.redraw = () => draw();
  wrap.setHidden = (label, hidden) => { const s = series.find((x) => x.label === label); if (s) { s.hidden = hidden; draw(); } };
  // Every chart comes with its numbers as a table (built when opened).
  const tbl = h("details.chart-table", { ontoggle: () => { if (tbl.open && tbl.children.length < 2) tbl.append(chartTable({ times, series, when, step })); } },
    h("summary.small", "Show as table"));
  const out = h("div.wx-chart-wrap", wrap, tbl);
  out.redraw = wrap.redraw; out.setHidden = wrap.setHidden;
  return out;
}

// One-sentence description of a chart: each series' range and when it peaks.
export function describeChart({ times, series, when, title }) {
  const parts = [];
  for (const s of series) {
    if (s.hidden) continue;
    let lo = Infinity, hi = -Infinity, iHi = -1, iLo = -1;
    s.values.forEach((v, i) => { if (v == null || !isFinite(v)) return; if (v > hi) { hi = v; iHi = i; } if (v < lo) { lo = v; iLo = i; } });
    if (iHi < 0) continue;
    const f = s.fmt || ((v) => String(Math.round(v)));
    parts.push(s.type === "bar" && lo <= 0 ? `${s.label}: up to ${f(hi)} (${when(times[iHi])})` : `${s.label} ${f(lo)} to ${f(hi)}, highest ${when(times[iHi])}, lowest ${when(times[iLo])}`);
  }
  const span = times.length ? `${when(times[0])} to ${when(times[times.length - 1])}` : "";
  return `${title ? title + ". " : ""}Chart, ${span}. ${parts.join(". ")}.`;
}
export function chartTable({ times, series, when, step = "hour" }) {
  const ss = series.filter((s) => !s.hidden);
  const every = step === "hour" && times.length > 72 ? 3 : 1; // keep long hourly tables readable
  const rows = [];
  for (let i = 0; i < times.length; i += every) rows.push(h("tr", h("th", { scope: "row" }, when(times[i])), ...ss.map((s) => h("td", s.values[i] == null ? "–" : (s.tip || s.fmt || String)(s.values[i])))));
  return h("div.table-wrap", h("table.data-table", h("thead", h("tr", h("th", { scope: "col" }, "Time"), ...ss.map((s) => h("th", { scope: "col" }, s.label)))), h("tbody", rows)));
}

// Small inline sparkline (SVG) for lists.
export function spark(values, { w = 120, hgt = 28, color = "currentColor", fill = false } = {}) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return h("span");
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = values.map((x, i) => x == null ? null : [(i / (values.length - 1)) * w, hgt - 2 - ((x - lo) / span) * (hgt - 4)]).filter(Boolean);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
  return h("span.spark", { html: `<svg viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}" aria-hidden="true">${fill ? `<path d="${d}L${w} ${hgt}L0 ${hgt}z" fill="${color}" opacity=".15"/>` : ""}<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/></svg>` });
}
