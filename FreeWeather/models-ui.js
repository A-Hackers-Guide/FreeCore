// Models & confidence screen: the forecast from seven national weather models
// side by side with a confidence rating per day, their hourly temperatures
// on one chart, an ensemble plume (percentile bands of 20–50 runs) with
// rain / frost probabilities, and what changed since yesterday's run.
import { h, clear } from "../core/core.js";
import * as W from "./wx.js";
import { T, P, tDay, tDate, tHour, store } from "./wx.js";
import { multiModel, ensemble, previousRuns } from "./api.js";
import { offsetFn, localHourAt } from "./tz.js";
import { MODELS, ENSEMBLES, splitModels, dayConfidence, members, bands, dailyProbability, forecastChanges, stats } from "./models.js";
import { chart, chartTable } from "./charts.js";
import { pageHead, placeLine, loading, empty, seg, wxIcon, wxFmt } from "./ui.js";

const COLORS = ["#7a4dff", "#e5484d", "#1fa463", "#f08c2e", "#0b8fd6", "#c2185b", "#8d6e63"];
const LEVEL = { high: ["High", "#1fa463"], medium: ["Medium", "#e6b800"], low: ["Low", "#e5484d"] };
const name = (id) => (MODELS.find((m) => m[0] === id) || [id, id])[1];

export function modelsPage(place) {
  const page = h("div.page.wx-models", pageHead("Models & confidence"), placeLine(place),
    h("p.small.muted", "Every forecast comes from a computer model. When the big models agree, you can trust the forecast more; when they disagree, plans should stay flexible."));
  const top = h("div.stack", loading("Asking seven weather models…"));
  const ens = h("div.stack");
  const changes = h("div.stack");
  page.append(top, ens, changes);
  drawModels(place, top);
  drawEnsemble(place, ens);
  drawChanges(place, changes);
  page.append(h("p.small.muted.credit", { html: 'Models via <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0): ECMWF, NOAA GFS/GEFS, DWD ICON, Environment Canada GEM, UK Met Office, Météo-France, JMA.' }));
  return page;
}

async function drawModels(place, box) {
  let j;
  try { j = (await multiModel(place)).v; } catch { clear(box).append(empty("wifiOff", "Model comparison isn't available", "Check your connection and try again.")); return; }
  const models = splitModels(j);
  const ids = Object.keys(models);
  if (ids.length < 2) { clear(box).append(empty("info", "Not enough models here", "Fewer than two models cover this place.")); return; }
  const tz = j.timezone, dl = j.daily, now = Date.now() / 1000;
  const d0 = Math.max(0, dl.time.findIndex((t) => t > now) - 1);
  const days = dl.time.map((t, d) => ({ t, d })).slice(d0, d0 + 14);
  const conf = days.map(({ d }) => dayConfidence(models, d));
  // Confidence strip.
  const strip = h("div.conf-strip", days.map(({ t, d }, k) => {
    const c = conf[k], [lbl, col] = LEVEL[c.level];
    const st = stats(ids.map((id) => models[id].daily.temperature_2m_max?.[d]));
    return h("div.conf-day", { title: `${tDay(t + 43200, tz)}: ${lbl} confidence (${c.score}/100), ${c.n} models` },
      h("span.small.muted", k === 0 ? "Today" : tDay(t + 43200, tz)),
      h("strong", st ? T(st.mean) : "–"),
      h("span.small.muted", st && st.n > 1 ? `±${W.units().temp === "f" ? Math.round(st.spread * 0.9) : Math.round(st.spread / 2)}°` : ""),
      h("i.conf-dot", { style: { background: col } }), h("span.small", lbl),
      h("span.small.muted", `${Math.round(c.wetShare * c.n)}/${c.n} wet`));
  }));
  const overall = conf.slice(0, 5).reduce((a, c) => a + c.score, 0) / Math.min(5, conf.length);
  const firstLow = conf.findIndex((c) => c.level === "low");
  const verdict = overall >= 70 ? "The models agree well for the next few days." : overall >= 45 ? "Fair agreement: the broad picture is clear, details may change." : "The models disagree: expect changes to the forecast.";
  // Table: one row per day, one column per model.
  const head = h("tr", h("th", "Day"), ...ids.map((id) => h("th", { title: (MODELS.find((m) => m[0] === id) || [])[2] || "" }, name(id))), h("th", "Spread"));
  const rows = days.map(({ t, d }, k) => {
    const his = ids.map((id) => models[id].daily.temperature_2m_max?.[d]);
    const st = stats(his);
    return h("tr", h("td", h("strong", k === 0 ? "Today" : tDay(t + 43200, tz)), h("br"), h("span.small.muted", tDate(t + 43200, tz))),
      ...ids.map((id) => {
        const m = models[id].daily, hi = m.temperature_2m_max?.[d], lo = m.temperature_2m_min?.[d], r = m.precipitation_sum?.[d];
        if (hi == null) return h("td.muted", "–");
        return h("td", h("div.mt", m.weather_code?.[d] != null ? wxIcon(m.weather_code[d], true, "sm") : null,
          h("div", h("div", h("strong", T(hi)), " / ", T(lo)), h("div.small" + (r >= 1 ? ".wet" : ".muted"), r == null ? "" : r < 0.1 ? "dry" : P(r)))));
      }),
      h("td", st && st.n > 1 ? h("span.badge." + conf[k].level, `${W.units().temp === "f" ? Math.round(st.spread * 1.8) : Math.round(st.spread)}°`) : "–"));
  });
  // Hourly temperatures, next 7 days.
  const hr = j.hourly, i0 = Math.max(0, hr.time.findIndex((t) => t > now) - 1), N = 168;
  const series = ids.map((id, k) => ({ label: name(id), values: (models[id].hourly.temperature_2m || []).slice(i0, i0 + N).map((x) => W.tempVal(x)), color: COLORS[k % COLORS.length], width: 1.6, fmt: (x) => Math.round(x) + "°" }));
  const rainSeries = ids.map((id, k) => ({ label: name(id), values: (models[id].hourly.precipitation || []).slice(i0, i0 + N).map((x) => W.precipVal(x)), color: COLORS[k % COLORS.length], width: 1.4, min: 0, fmt: (x) => x.toFixed(1) + " " + W.precipUnit() }));
  clear(box).append(
    h("section.card.wx-card.conf-card", h("div.card-h", h("h2", "Forecast confidence"), h("span.small.muted", `${ids.length} models`)),
      h("p", verdict + (firstLow > 0 ? ` Confidence drops from ${tDay(days[firstLow].t + 43200, tz)}.` : "")), strip),
    h("section.card.wx-card", h("h2", "Highs, lows and rain by model"), h("div.table-wrap", h("table.hours.models-t", h("thead", head), h("tbody", rows))),
      h("p.small.muted", "Spread is the gap between the warmest and coolest model. Models stop at different ranges (ICON about 7 days, ECMWF 15, GFS 16).")),
    h("section.card.wx-card", h("h2", "Temperature by model"), chart({ times: hr.time.slice(i0, i0 + N), tz, series, height: 220 })),
    h("section.card.wx-card", h("h2", "Rain by model"), chart({ times: hr.time.slice(i0, i0 + N), tz, series: rainSeries, height: 160 })));
}

/* ------------------------------------------------------------- ensemble */
async function drawEnsemble(place, box) {
  let model = store.get("ensModel", "ecmwf_ifs025");
  if (!ENSEMBLES.some((e) => e[0] === model)) model = "ecmwf_ifs025";
  const body = h("div.stack", loading("Loading ensemble…"));
  const picker = seg(ENSEMBLES.map((e) => [e[0], e[1]]), model, (v) => { store.set("ensModel", v); model = v; load(); });
  box.append(h("section.card.wx-card.ens-card", h("div.card-h", h("h2", "Ensemble plume")), picker,
    h("p.small.muted", "One model run many times with slightly different starting points. A narrow plume means a confident forecast; a wide one means anything in the band can happen."), body));
  async function load() {
    clear(body).append(loading("Loading ensemble…"));
    let e;
    try { e = (await ensemble(place, model)).v; } catch { clear(body).append(empty("wifiOff", "Ensemble isn't available", "Check your connection and try again.")); return; }
    const now = Date.now() / 1000, hr = e.hourly;
    const i0 = Math.max(0, hr.time.findIndex((t) => t > now) - 1);
    const times = hr.time.slice(i0);
    const temp = members(hr, "temperature_2m").map((m) => m.slice(i0));
    const rain = members(hr, "precipitation").map((m) => m.slice(i0));
    if (temp.length < 3) { clear(body).append(empty("info", "No ensemble here", "")); return; }
    const b = bands(temp);
    const wet = dailyProbability(times, rain, offsetFn(e), "sum", (x) => x >= 1);
    const heavy = dailyProbability(times, rain, offsetFn(e), "sum", (x) => x >= 10);
    const frost = dailyProbability(times, temp, offsetFn(e), "min", (x) => x <= 0);
    const hot = dailyProbability(times, temp, offsetFn(e), "max", (x) => x >= 30);
    const tz = e.timezone;
    const pct = (x) => Math.round(x * 100) + "%";
    const cellP = (x) => h("td", h("span.pbar", { style: { "--p": x * 100 + "%" } }, pct(x)));
    const showFrost = frost.some((x) => x.p > 0.02), showHot = hot.some((x) => x.p > 0.02);
    clear(body).append(plume(times, b, temp, tz),
      h("div.table-wrap", h("table.hours.ens-t",
        h("thead", h("tr", h("th", ""), ...wet.map((x) => h("th", tDay(x.t + 43200, tz))))),
        h("tbody",
          h("tr", h("td", "Rain 1 mm+"), ...wet.map((x) => cellP(x.p))),
          h("tr", h("td", "Heavy 10 mm+"), ...heavy.map((x) => cellP(x.p))),
          showFrost ? h("tr", h("td", "Frost"), ...frost.map((x) => cellP(x.p))) : null,
          showHot ? h("tr", h("td", "30°C / 86°F+"), ...hot.map((x) => cellP(x.p))) : null))),
      h("p.small.muted", `${temp.length} runs. Bands: middle half of the runs (dark) and 80% of them (light); line: the median.`));
  }
  load();
}

// Percentile plume on a canvas with a hover readout.
function plume(times, b, mem, tz) {
  const md = b[0.5].filter((x) => x != null);
  const wrap = h("div.plume", { tabindex: "0", role: "group", "aria-roledescription": "chart", "aria-label": `Ensemble temperature plume: most likely ${md.length ? T(Math.min(...md)) + " to " + T(Math.max(...md)) : "unknown"} over ${Math.round(times.length / 24)} days. Use the arrow keys to read values, or open the table below.`, dataset: { nav: "off" } });
  const cv = h("canvas", { "aria-hidden": "true" }), tip = h("div.wx-tip", { hidden: true }), live = h("div.sr-only", { role: "status", "aria-live": "polite" });
  wrap.append(cv, tip, live);
  const offAt = offsetFn({ timezone: tz });
  const val = (x) => (x == null ? null : W.tempVal(x));
  let hover = -1, Wd = 0, Hh = 220;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || "#888";
  function draw() {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2.5, devicePixelRatio || 1);
    Wd = r.width; Hh = 220 * (parseFloat(css("--text-scale")) || 1);
    cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hh * dpr); cv.style.height = Hh + "px";
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wd, Hh);
    const all = [b[0.1], b[0.9]].flat().filter((x) => x != null).map(val);
    if (!all.length) return;
    let lo = Math.floor(Math.min(...all) - 1), hi = Math.ceil(Math.max(...all) + 1);
    const pad = { l: 34, r: 8, t: 8, b: 22 };
    const X = (i) => pad.l + (i / (times.length - 1)) * (Wd - pad.l - pad.r), Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (Hh - pad.t - pad.b);
    g.font = "11px system-ui, sans-serif"; g.fillStyle = css("--muted"); g.strokeStyle = css("--line"); g.lineWidth = 1;
    const step = Math.max(1, Math.round((hi - lo) / 5));
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { const y = Y(v); g.beginPath(); g.moveTo(pad.l, y); g.lineTo(Wd - pad.r, y); g.stroke(); g.fillText(Math.round(v) + "°", 2, y + 4); }
    // Day lines and labels.
    times.forEach((t, i) => {
      const hr = localHourAt(t, offAt); // (was a new Intl formatter per hour, per draw)
      if (hr === 0 && i) { g.strokeStyle = css("--line"); g.beginPath(); g.moveTo(X(i), pad.t); g.lineTo(X(i), Hh - pad.b); g.stroke(); }
      if (hr === 12 && X(i) > pad.l + 10 && X(i) < Wd - 20) { g.fillStyle = css("--muted"); g.fillText(tDay(t, tz), X(i) - 10, Hh - 6); }
    });
    const accent = css("--accent");
    const band = (a, z, alpha) => {
      g.beginPath(); let started = false;
      a.forEach((v, i) => { if (v == null) return; const x = X(i), y = Y(val(v)); if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y); });
      for (let i = z.length - 1; i >= 0; i--) if (z[i] != null) g.lineTo(X(i), Y(val(z[i])));
      g.closePath(); g.globalAlpha = alpha; g.fillStyle = accent; g.fill(); g.globalAlpha = 1;
    };
    // Faint spaghetti behind the bands.
    if (mem.length <= 60 && Wd > 360) {
      g.globalAlpha = 0.12; g.strokeStyle = accent; g.lineWidth = 0.7;
      for (const m of mem) { g.beginPath(); let st = false; m.forEach((v, i) => { if (v == null) return; if (!st) { g.moveTo(X(i), Y(val(v))); st = true; } else g.lineTo(X(i), Y(val(v))); }); g.stroke(); }
      g.globalAlpha = 1;
    }
    band(b[0.1], b[0.9], 0.18); band(b[0.25], b[0.75], 0.32);
    g.beginPath(); g.strokeStyle = accent; g.lineWidth = 2.2; let st = false;
    b[0.5].forEach((v, i) => { if (v == null) return; if (!st) { g.moveTo(X(i), Y(val(v))); st = true; } else g.lineTo(X(i), Y(val(v))); }); g.stroke();
    if (hover >= 0) {
      g.strokeStyle = css("--text"); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(X(hover), pad.t); g.lineTo(X(hover), Hh - pad.b); g.stroke(); g.globalAlpha = 1;
      const q = (p) => (b[p][hover] == null ? "–" : T(b[p][hover]));
      tip.hidden = false;
      tip.replaceChildren(h("strong", `${tDay(times[hover], tz)} ${tHour(times[hover], tz)}`), h("div", `Most likely ${q(0.5)}`), h("div.small", `Range ${q(0.1)} – ${q(0.9)}`));
      live.textContent = `${tDay(times[hover], tz)} ${tHour(times[hover], tz)}: most likely ${q(0.5)}, range ${q(0.1)} to ${q(0.9)}`;
      const x = X(hover); tip.style.left = Math.min(Wd - 150, Math.max(0, x + 10)) + "px"; tip.style.top = "8px";
    } else tip.hidden = true;
  }
  const at = (cx) => { const r = wrap.getBoundingClientRect(); return Math.max(0, Math.min(times.length - 1, Math.round(((cx - r.left - 34) / (r.width - 42)) * (times.length - 1)))); };
  wrap.addEventListener("pointermove", (e) => { hover = at(e.clientX); draw(); });
  wrap.addEventListener("pointerleave", () => { hover = -1; draw(); });
  wrap.addEventListener("keydown", (e) => {
    let to = null;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") to = (hover < 0 ? 0 : hover) + (e.key === "ArrowRight" ? 3 : -3);
    else if (e.key === "Home") to = 0; else if (e.key === "End") to = times.length - 1;
    if (to == null) return;
    e.preventDefault(); e.stopPropagation(); hover = Math.max(0, Math.min(times.length - 1, to)); draw();
  });
  wrap.addEventListener("blur", () => { hover = -1; draw(); });
  let seen = false;
  const ro = new ResizeObserver(() => { if (!wrap.isConnected) { if (seen) ro.disconnect(); return; } seen = true; draw(); });
  ro.observe(wrap);
  // The same numbers as a table, every 6 hours.
  const idx = times.map((t, i) => i).filter((i) => localHourAt(times[i], offAt) % 6 === 0);
  const series = [["Most likely", 0.5], ["Low (10%)", 0.1], ["High (90%)", 0.9]].map(([label, p]) => ({ label, values: idx.map((i) => b[p][i]), fmt: (v) => T(v) }));
  const tbl = h("details.chart-table", { ontoggle: () => { if (tbl.open && tbl.children.length < 2) tbl.append(chartTable({ times: idx.map((i) => times[i]), series, when: (t) => `${tDay(t, tz)} ${tHour(t, tz)}` })); } }, h("summary.small", "Show as table"));
  return h("div.wx-chart-wrap", wrap, tbl);
}

/* --------------------------------------------------------------- changes */
async function drawChanges(place, box) {
  try {
    const r = (await previousRuns(place)).v;
    const days = forecastChanges(r);
    if (!days.length) return;
    const tz = r.timezone, f = wxFmt(tz);
    const hr = r.hourly, now = Date.now() / 1000, i0 = Math.max(0, hr.time.findIndex((t) => t > now) - 1), N = 96;
    const sl = (k) => (hr[k] || []).slice(i0, i0 + N);
    box.append(h("section.card.wx-card", h("h2", "How the forecast changed"),
      h("ul.changes", days.map((d) => h("li", h("strong", (d.offset === 0 ? "Today" : d.offset === 1 ? "Tomorrow" : tDay(d.t + 43200, tz)) + ": "),
        d.steady ? "no big change since yesterday." : d.items.map((it) => it.kind === "hi" ? `high ${it.delta > 0 ? "raised" : "lowered"} ${f.dT(it.delta)} to ${T(it.to)}` : it.kind === "lo" ? `low ${it.delta > 0 ? "raised" : "lowered"} ${f.dT(it.delta)} to ${T(it.to)}` : it.kind === "pop" ? `rain chance ${Math.round(it.from)}% → ${Math.round(it.to)}%` : `rain ${P(it.from)} → ${P(it.to)}`).join(", ") + "."))),
      chart({ times: hr.time.slice(i0, i0 + N), tz, height: 180, series: [
        { label: "Latest forecast", values: sl("temperature_2m").map((x) => W.tempVal(x)), color: "#f08c2e", fmt: (x) => Math.round(x) + "°" },
        { label: "Yesterday's forecast", values: sl("temperature_2m_previous_day1").map((x) => W.tempVal(x)), color: "#8e9cab", dash: [5, 4], width: 1.6, fmt: (x) => Math.round(x) + "°" },
        { label: "2 days ago", values: sl("temperature_2m_previous_day2").map((x) => W.tempVal(x)), color: "#8e9cab", dash: [2, 4], width: 1.2, fmt: (x) => Math.round(x) + "°" },
      ] }),
      h("p.small.muted", "A forecast that keeps changing is less certain. Data: Open-Meteo previous model runs.")));
  } catch {}
}
