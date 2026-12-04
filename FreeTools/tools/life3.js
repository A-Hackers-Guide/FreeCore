// FreeTools round 3, money, health & home: running pace, heart-rate zones,
// calories burned, sleep cycles, clothing/shoe/ring sizes, paint/tiles/
// flooring/wallpaper/concrete, electricity cost, debt payoff, ROI/CAGR,
// margin & break-even, budget planner, group expenses and a habit tracker.
// Formulas live in lib/life3.js; lists are saved on this device (IndexedDB).
import { h, toast, settings, haptic, confirmDialog, downloadBlob } from "../../core/core.js";
import * as L from "../lib/life3.js";
import { btn, field, input, num, select, seg, toggle, kv, kvList, fmtN, money, parseNum, shareRow, card, emptyNote, disclaimer as uiDisclaimer } from "../ui.js";

const P = (el) => parseNum(el.value);
const disclaimer = (t) => { const d = uiDisclaimer(t); d.classList.add("l3-disc"); return d; };
const imperialDefault = () => { try { return settings.get("units") === "imperial"; } catch { return false; } };
const pct = (x, d = 1) => (Number.isFinite(x) ? fmtN(x, { max: d }) + "%" : "—");
const saveBtn = (ctx, get, label = "") => btn("history", "Save result", () => { const t = get(); if (!t) return toast("Nothing to save yet."); ctx.remember(t, typeof label === "function" ? label() : label); toast("Saved to this tool's history", { ms: 1500 }); haptic("success"); }, "ghost sm");
const resultRow = (ctx, get, label) => h("div.row.wrap", shareRow(get), saveBtn(ctx, get, label));
const xBtn = (label, onclick) => h("button.icon-btn.sm", { type: "button", "aria-label": label, title: label, onclick, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>' });
function prefInputs(ctx, defs, make = num) {
  const v = ctx.pref("v", {});
  const els = {};
  for (const [k, d, attrs] of defs) els[k] = make({ value: v[k] ?? d, "aria-label": k, ...(attrs || {}) });
  els.save = () => ctx.setPref("v", Object.fromEntries(defs.map(([k]) => [k, els[k].value])));
  return els;
}
const listen = (els, fn) => { for (const e of els) e.addEventListener("input", fn); };
// A small table with an optional highlighted row.
function tbl(head, rows, hl = -1) {
  return h("div.table-wrap", h("table.tbl.l3-tbl", h("thead", h("tr", head.map((c) => h("th", c)))),
    h("tbody", rows.map((r, i) => h("tr" + (i === hl ? ".l3-hl" : ""), r.map((c) => h("td", c)))))));
}
// A list saved in IndexedDB under "life3.<key>".
async function savedList(ctx, key, def) {
  const k = "life3." + key;
  let v = await ctx.saved.get(k, undefined);
  if (v === undefined) v = typeof def === "function" ? def() : def;
  return { value: v, save: (x) => ctx.saved.set(k, x) };
}
const kmUnit = (imp) => (imp ? "mi" : "km");
const toKm = (x, imp) => (imp ? x * L.KM_PER_MILE : x);
const fromKm = (x, imp) => (imp ? x / L.KM_PER_MILE : x);

/* =================================================================== pace */
export function pace(ctx) {
  let imp = ctx.pref("imp", imperialDefault()), find = ctx.pref("find", "pace");
  const f = prefInputs(ctx, [["dist", imp ? "6.2" : "10"], ["time", "50:00"], ["pace", imp ? "8:03" : "5:00"]], input);
  f.dist.inputMode = "decimal"; f.time.placeholder = "h:mm:ss"; f.pace.placeholder = "m:ss";
  const race = select([["", "Distance…"], ...L.RACES.map(([n, km]) => [km, n])], "", (x) => { if (!x) return; f.dist.value = fmtN(fromKm(Number(x), imp), { max: 3 }).replace(/,/g, ""); race.value = ""; calc(); }, { "aria-label": "Race distance", class: "input l3-race" });
  const res = h("div.stack"), form = h("div.grid3");
  const renderForm = () => {
    const u = kmUnit(imp);
    form.replaceChildren(
      find !== "dist" ? field(`Distance (${u})`, h("div.row.l3-nowrap", f.dist, race)) : null,
      find !== "time" ? field("Time (h:mm:ss)", f.time) : null,
      find !== "pace" ? field(`Pace (min per ${u})`, f.pace) : null);
  };
  const calc = () => {
    f.save(); ctx.setPref("imp", imp); ctx.setPref("find", find);
    const km = find === "dist" ? NaN : toKm(P(f.dist), imp);
    const sec = find === "time" ? NaN : L.parseTime(f.time.value);
    const pRaw = find === "pace" ? NaN : L.parseTime(f.pace.value);
    const paceKm = imp ? pRaw / L.KM_PER_MILE : pRaw;
    const r = L.solvePace({ km, sec, paceSec: paceKm });
    if (!r) { res.replaceChildren(emptyNote("Fill in the two boxes (time as 50:00 or 1:23:45, pace as 5:00).")); return; }
    const unitLen = imp ? L.KM_PER_MILE : 1;
    const sp = L.splits(r.km, r.paceSec, unitLen);
    const preds = L.RACES.map(([n, d]) => [n, L.fmtTime(L.riegel(r.sec, r.km, d)), L.fmtTime(L.riegel(r.sec, r.km, d) / d * (imp ? L.KM_PER_MILE : 1)) + "/" + kmUnit(imp)]);
    const summary = `${fmtN(fromKm(r.km, imp), { max: 2 })} ${kmUnit(imp)} in ${L.fmtTime(r.sec)} = ${L.fmtTime(r.paceSec)}/km, ${L.fmtTime(r.paceSec * L.KM_PER_MILE)}/mi`;
    res.replaceChildren(
      kvList([
        kv("Distance", `${fmtN(fromKm(r.km, imp), { max: 3 })} ${kmUnit(imp)}`, { big: find === "dist" }),
        kv("Time", L.fmtTime(r.sec), { big: find === "time" }),
        kv("Pace per km", L.fmtTime(r.paceSec) + " /km", { big: find === "pace" && !imp }),
        kv("Pace per mile", L.fmtTime(r.paceSec * L.KM_PER_MILE) + " /mi", { big: find === "pace" && imp }),
        kv("Speed", `${fmtN(L.speedKmh(r.paceSec), { max: 2 })} km/h · ${fmtN(L.speedKmh(r.paceSec) / L.KM_PER_MILE, { max: 2 })} mph`)]),
      resultRow(ctx, () => summary, "Pace"),
      h("details", h("summary", `Splits every ${kmUnit(imp)} (${sp.length})`), tbl([kmUnit(imp), "Time"], sp.map((s) => [fmtN(fromKm(s.at, imp), { max: 2 }), L.fmtTime(s.sec)]))),
      card(h("h3", "Race time predictor"), h("p.small.muted", "Riegel formula (T₂ = T₁ × (D₂/D₁)^1.06), based on the result above. Most accurate for nearby distances and with training for the longer race."),
        tbl(["Race", "Predicted time", "Pace"], preds)),
      disclaimer("Predictions are estimates for healthy, trained runners; weather, terrain and fitness change real results."));
  };
  listen([f.dist, f.time, f.pace], calc);
  renderForm(); calc();
  return h("div.stack.narrow",
    h("div.row.wrap", seg([["pace", "Find pace"], ["time", "Find time"], ["dist", "Find distance"]], find, (x) => { find = x; renderForm(); calc(); }, "Find"),
      seg([[false, "km"], [true, "miles"]], imp, (x) => { imp = x; renderForm(); calc(); }, "Units")),
    form, res);
}

/* ================================================================ hrzones */
export function hrzones(ctx) {
  let method = ctx.pref("method", "tanaka");
  const f = prefInputs(ctx, [["age", "35"], ["rest", ""], ["max", ""]]);
  f.rest.placeholder = "e.g. 60"; f.max.placeholder = "if you know it";
  const res = h("div.stack");
  const colors = ["#7bb1e0", "#5fbf7f", "#e8c547", "#f08a3c", "#e04848"];
  const calc = () => {
    f.save(); ctx.setPref("method", method);
    const age = P(f.age), rest = P(f.rest), known = P(f.max);
    const max = known > 80 ? known : age > 0 && age < 120 ? L.hrMax(age, method) : NaN;
    if (!Number.isFinite(max)) { res.replaceChildren(emptyNote("Enter your age.")); return; }
    const useRest = rest > 25 && rest < max;
    const z = L.hrZones(max, useRest ? rest : undefined);
    res.replaceChildren(
      kvList([kv("Estimated maximum heart rate", `${Math.round(max)} bpm`, { big: true }),
        kv("Method", known > 80 ? "Your measured maximum" : L.HR_METHODS.find(([k]) => k === method)[1]),
        kv("Zones calculated with", useRest ? `Karvonen (heart-rate reserve ${Math.round(max - rest)} bpm)` : "Percent of maximum (add resting HR for Karvonen)")]),
      h("div.l3-zones", z.map((x, i) => h("div.l3-zone", { style: { "--zc": colors[i] } },
        h("div.l3-zone-n", "Zone " + x.n), h("div.grow", h("div.l3-zone-t", x.name), h("div.small.muted", `${L.ZONES[i][3] * 100}-${L.ZONES[i][4] * 100}% · ${x.use}`)),
        h("div.l3-zone-v", `${x.lo}-${x.hi}`, h("span.small.muted", " bpm"))))),
      resultRow(ctx, () => `Max HR ${Math.round(max)} bpm. ` + z.map((x) => `Z${x.n} ${x.lo}-${x.hi}`).join(", "), "Heart-rate zones"),
      disclaimer("Formulas give an estimate; your real maximum can differ by 10-20 bpm. Check with a doctor before hard exercise if you have a heart condition, take heart medication or are new to exercise."));
  };
  listen([f.age, f.rest, f.max], calc);
  calc();
  return h("div.stack.narrow",
    h("div.grid3", field("Age", f.age), field("Resting heart rate (optional)", f.rest), field("Measured max HR (optional)", f.max)),
    h("p.small.muted", "Resting heart rate: count your pulse for a minute just after waking."),
    field("Formula", select(L.HR_METHODS, method, (x) => { method = x; calc(); })), res);
}

/* ================================================================ calburn */
export function calburn(ctx) {
  let imp = ctx.pref("imp", imperialDefault()), act = ctx.pref("act", "Running 9.7 km/h (6 mph)");
  const f = prefInputs(ctx, [["kg", "70"], ["lb", "155"], ["min", "30"]]);
  const all = L.ACTIVITIES.flatMap(([, list]) => list);
  const metOf = (n) => (all.find(([x]) => x === n) || all[0])[1];
  const wf = h("div");
  const res = h("div.stack");
  const renderW = () => wf.replaceChildren(imp ? field("Weight (lb)", f.lb) : field("Weight (kg)", f.kg));
  const calc = () => {
    f.save(); ctx.setPref("imp", imp); ctx.setPref("act", act);
    const kg = imp ? P(f.lb) * 0.45359237 : P(f.kg), min = P(f.min);
    if (!(kg > 10 && min > 0)) { res.replaceChildren(emptyNote("Enter your weight and how many minutes.")); return; }
    const met = metOf(act), k = L.kcalBurned(met, kg, min);
    const others = ["Walking, brisk (6.4 km/h, 4 mph)", "Cycling, moderate (19-22 km/h)", "Swimming laps, freestyle, moderate", "Yoga, hatha", "Jumping rope"].filter((n) => n !== act);
    res.replaceChildren(
      kvList([kv("Calories burned", `${fmtN(Math.round(k))} kcal`, { big: true }), kv("Per hour", `${fmtN(Math.round(L.kcalBurned(met, kg, 60)))} kcal`),
        kv("In kilojoules", `${fmtN(Math.round(k * 4.184))} kJ`), kv("MET value", fmtN(met))]),
      h("details", h("summary", `The same ${fmtN(min)} minutes doing…`), kvList(others.map((n) => kv(n, `${fmtN(Math.round(L.kcalBurned(metOf(n), kg, min)))} kcal`)))),
      resultRow(ctx, () => `${act}, ${fmtN(min)} min: about ${Math.round(k)} kcal`, "Calories"),
      disclaimer("MET-based estimates include the calories you'd burn at rest anyway and can be off by 20% or more; fitness, effort and body make-up all matter."));
  };
  const sel = select(L.ACTIVITIES.map(([g, list]) => ({ group: g, items: list.map(([n]) => [n, n]) })), act, (x) => { act = x; calc(); }, { "aria-label": "Activity" });
  listen([f.kg, f.lb, f.min], calc);
  renderW(); calc();
  return h("div.stack.narrow",
    seg([[false, "kg"], [true, "lb"]], imp, (x) => { imp = x; renderW(); calc(); }, "Units"),
    field("Activity", sel), h("div.grid2", wf, field("Duration (minutes)", f.min)), res);
}

/* ================================================================== sleep */
export function sleep(ctx) {
  let mode = ctx.pref("mode", "wake");
  const t = h("input.input", { type: "time", value: ctx.pref("time", "07:00"), "aria-label": "Time" });
  const fall = num({ value: ctx.pref("fall", "15"), "aria-label": "Minutes to fall asleep" });
  const tf = h("div"), res = h("div.stack");
  const fmt = (m) => { const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  const renderT = () => tf.replaceChildren(mode === "now" ? h("p.muted", "Times if you go to bed right now.") : field(mode === "wake" ? "I want to wake up at" : "I'm going to bed at", t));
  const calc = () => {
    ctx.setPref("mode", mode); ctx.setPref("time", t.value); ctx.setPref("fall", fall.value);
    const fl = Math.max(0, Math.min(120, P(fall))) || 0;
    const now = new Date();
    const base = mode === "now" ? now.getHours() * 60 + now.getMinutes() : L.parseHHMM(t.value);
    if (!Number.isFinite(base)) { res.replaceChildren(emptyNote("Pick a time.")); return; }
    const list = mode === "wake" ? L.bedtimes(base, fl) : L.waketimes(base, fl).reverse();
    res.replaceChildren(
      h("h3", mode === "wake" ? "Go to bed at one of these times" : "Set your alarm for one of these times"),
      h("div.l3-sleep", list.map((x) => h("div.l3-sleep-t" + (x.cycles >= 5 ? ".good" : ""), h("div.l3-sleep-v", fmt(x.at)),
        h("div.small.muted", `${x.cycles} cycles · ${fmtN(x.hours)} h sleep${x.cycles >= 5 ? " · recommended" : ""}`)))),
      h("p.small.muted", `Includes ${fl} minutes to fall asleep. One sleep cycle is about 90 minutes; waking at the end of one tends to feel easier.`),
      resultRow(ctx, () => (mode === "wake" ? `To wake at ${fmt(base)}, go to bed at: ` : `In bed at ${fmt(base)}, wake at: `) + list.map((x) => fmt(x.at)).join(", "), "Sleep"),
      disclaimer("Cycle length varies from about 70 to 120 minutes between people and nights. Adults generally need 7-9 hours. If you're always tired, talk to a doctor."));
  };
  t.addEventListener("input", calc); fall.addEventListener("input", calc);
  ctx.every(20000, () => { if (mode === "now") calc(); });
  renderT(); calc();
  return h("div.stack.narrow",
    seg([["wake", "Wake up at…"], ["bed", "Go to bed at…"], ["now", "Sleep now"]], mode, (x) => { mode = x; renderT(); calc(); }, "Mode"),
    h("div.grid2", tf, field("Minutes to fall asleep", fall)), res);
}

/* ================================================================== sizes */
export function sizes(ctx) {
  const groups = [["shoes", "Shoes", ["shoeMen", "shoeWomen", "shoeKids"]], ["clothes", "Clothing", ["womenClothes", "menJackets", "menShirts"]], ["rings", "Rings", ["rings"]]];
  let grp = ctx.pref("grp", "shoes"), chartKey = ctx.pref("chart", "shoeMen"), sys = ctx.pref("sys", 0), val = ctx.pref("val", "9");
  const top = h("div.stack"), res = h("div.stack");
  const chart = () => L.SIZE_CHARTS[chartKey];
  const render = () => {
    ctx.setPref("grp", grp); ctx.setPref("chart", chartKey); ctx.setPref("sys", sys); ctx.setPref("val", val);
    const c = chart();
    if (sys >= c.systems.length) sys = 0;
    const vals = [...new Set(c.rows.map((r) => String(r[sys])))];
    if (!vals.includes(String(val))) val = vals[Math.floor(vals.length / 2)];
    const keys = groups.find(([g]) => g === grp)[2];
    top.replaceChildren(
      keys.length > 1 ? seg(keys.map((k) => [k, L.SIZE_CHARTS[k].name]), chartKey, (x) => { chartKey = x; render(); }, "Chart") : null,
      h("div.grid2", field("Size system", select(c.systems.map((s, i) => [i, s]), sys, (x) => { sys = Number(x); render(); })),
        field("Your size", select(vals.map((v) => [v, v]), val, (x) => { val = x; render(); }))));
    const i = L.findSize(c, sys, val);
    const row = c.rows[i];
    res.replaceChildren(
      kvList(c.systems.map((s, j) => kv(s, String(row[j]), { big: j !== sys }))),
      shareRow(() => `${c.name}: ` + c.systems.map((s, j) => `${s} ${row[j]}`).join(" = ")),
      h("details", { open: device_wide() }, h("summary", "Full chart"), tbl(c.systems, c.rows.map((r) => r.map(String)), i)),
      disclaimer("Sizes vary between brands and countries; when it matters, measure (foot length, chest, finger) and check the brand's own chart."));
  };
  const device_wide = () => window.innerWidth > 700;
  render();
  return h("div.stack.narrow", seg(groups.map(([g, n]) => [g, n]), grp, (x) => { grp = x; chartKey = groups.find(([k]) => k === x)[2][0]; sys = 0; val = ""; render(); }, "Kind"), top, res);
}

/* =============================================================== homecalc */
export function homecalc(ctx) {
  let job = ctx.pref("job", "paint"), imp = ctx.pref("imp", imperialDefault()), ceiling = ctx.pref("ceil", false);
  const f = prefInputs(ctx, [["l", imp ? "13" : "4"], ["w", imp ? "10" : "3"], ["hgt", imp ? "8" : "2.5"], ["doors", "1"], ["wins", "1"], ["coats", "2"], ["cov", ""], ["tin", ""],
    ["tw", imp ? "12" : "30"], ["th", imp ? "12" : "30"], ["waste", "10"], ["box", ""], ["fbox", imp ? "24" : "2.2"], ["rw", ""], ["rl", ""], ["rep", "0"], ["open", "0"], ["depth", imp ? "4" : "10"], ["bag", ""]]);
  const form = h("div.stack"), res = h("div.stack");
  const U = () => (imp ? { len: "ft", area: "ft²", vol: "ft³", small: "in", liq: "gal" } : { len: "m", area: "m²", vol: "m³", small: "cm", liq: "L" });
  const ph = () => { // unit-dependent defaults shown as placeholders and used when empty
    f.cov.placeholder = imp ? "350" : "10"; f.tin.placeholder = imp ? "1" : "2.5";
    f.rw.placeholder = imp ? "20.5" : "0.53"; f.rl.placeholder = imp ? "33" : "10.05";
    f.bag.placeholder = imp ? "80" : "25";
  };
  const V = (el) => { const v = P(el); return Number.isFinite(v) ? v : parseNum(el.placeholder); };
  const room = () => h("div.grid3", field(`Length (${U().len})`, f.l), field(`Width (${U().len})`, f.w), job === "paint" || job === "wallpaper" ? field(`Height (${U().len})`, f.hgt) : null);
  const renderForm = () => {
    ph();
    const u = U();
    const parts = {
      paint: () => [room(), h("div.grid4", field("Doors", f.doors), field("Windows", f.wins), field("Coats", f.coats), field(`Coverage (${u.area}/${u.liq})`, f.cov), field(`Tin size (${u.liq})`, f.tin)),
        toggle("Paint the ceiling too", ceiling, (x) => { ceiling = x; ctx.setPref("ceil", x); calc(); })],
      tiles: () => [room(), h("div.grid4", field(`Tile width (${u.small})`, f.tw), field(`Tile height (${u.small})`, f.th), field("Waste %", f.waste), field("Tiles per box (optional)", f.box))],
      flooring: () => [room(), h("div.grid3", field("Waste %", f.waste), field(`Coverage per box (${u.area})`, f.fbox))],
      wallpaper: () => [room(), h("div.grid4", field(`Roll width (${imp ? "in" : "m"})`, f.rw), field(`Roll length (${u.len})`, f.rl), field(`Pattern repeat (${u.small})`, f.rep), field(`Doors & windows width (${u.len})`, f.open))],
      concrete: () => [h("div.grid3", field(`Length (${u.len})`, f.l), field(`Width (${u.len})`, f.w), field(`Depth (${u.small})`, f.depth)),
        h("div.grid2", field("Waste %", f.waste), field(`Bag size (${imp ? "lb" : "kg"})`, select((imp ? L.BAG_YIELD.imperial : L.BAG_YIELD.metric).map(([w]) => [w, `${w} ${imp ? "lb" : "kg"}`]), V(f.bag), (x) => { f.bag.value = x; calc(); })))],
    };
    form.replaceChildren(...parts[job]());
  };
  const calc = () => {
    f.save(); ctx.setPref("job", job); ctx.setPref("imp", imp);
    const u = U(), l = P(f.l), w = P(f.w), hh = P(f.hgt);
    if (!(l > 0 && w > 0)) { res.replaceChildren(emptyNote("Enter the length and width.")); return; }
    const area = l * w;
    let rows = [], text = "";
    if (job === "paint") {
      if (!(hh > 0)) { res.replaceChildren(emptyNote("Enter the wall height.")); return; }
      const r = L.paintNeeded({ length: l, width: w, height: hh, doors: P(f.doors) || 0, windows: P(f.wins) || 0, coats: V(f.coats) || 1, coverage: V(f.cov), ceiling, imperial: imp, tin: V(f.tin) });
      if (!Number.isFinite(r.amount)) { res.replaceChildren(emptyNote("Enter the paint's coverage (from the tin).")); return; }
      rows = [kv("Paint needed", `${fmtN(r.amount, { max: 2 })} ${u.liq}`, { big: true }), r.tins != null ? kv("Tins to buy", `${r.tins} × ${fmtN(V(f.tin))} ${u.liq}`, { big: true }) : null,
        kv("Wall area (less doors & windows)", `${fmtN(r.walls, { max: 1 })} ${u.area}`), ceiling ? kv("Ceiling", `${fmtN(area, { max: 1 })} ${u.area}`) : null].filter(Boolean);
      text = `Paint: ${fmtN(r.amount, { max: 2 })} ${u.liq}${r.tins != null ? ` (${r.tins} tins)` : ""} for ${fmtN(r.area, { max: 1 })} ${u.area}, ${V(f.coats)} coats`;
    } else if (job === "tiles") {
      const toLen = imp ? 1 / 12 : 1 / 100;
      const r = L.tilesNeeded({ area, tileW: P(f.tw) * toLen, tileH: P(f.th) * toLen, waste: P(f.waste) || 0, perBox: P(f.box) || 0 });
      if (!Number.isFinite(r.tiles) || !(P(f.tw) > 0 && P(f.th) > 0)) { res.replaceChildren(emptyNote("Enter the tile size.")); return; }
      rows = [kv("Tiles needed", fmtN(r.tiles), { big: true }), r.boxes ? kv("Boxes", fmtN(r.boxes), { big: true }) : null, kv("Floor/wall area", `${fmtN(area, { max: 2 })} ${u.area}`), kv("Area incl. waste", `${fmtN(r.withWaste, { max: 2 })} ${u.area}`)].filter(Boolean);
      text = `Tiles: ${r.tiles}${r.boxes ? ` (${r.boxes} boxes)` : ""} for ${fmtN(area, { max: 2 })} ${u.area}`;
    } else if (job === "flooring") {
      const r = L.flooringNeeded({ area, waste: P(f.waste) || 0, boxCoverage: P(f.fbox) });
      rows = [kv("Flooring to buy", `${fmtN(r.need, { max: 2 })} ${u.area}`, { big: true }), r.boxes ? kv("Boxes", fmtN(r.boxes), { big: true }) : null, kv("Room area", `${fmtN(area, { max: 2 })} ${u.area}`)].filter(Boolean);
      text = `Flooring: ${fmtN(r.need, { max: 2 })} ${u.area}${r.boxes ? ` = ${r.boxes} boxes` : ""}`;
    } else if (job === "wallpaper") {
      if (!(hh > 0)) { res.replaceChildren(emptyNote("Enter the wall height.")); return; }
      const rw = imp ? V(f.rw) / 12 : V(f.rw), rep = (P(f.rep) || 0) * (imp ? 1 / 12 : 1 / 100);
      const r = L.wallpaperRolls({ perimeter: 2 * (l + w), height: hh, rollWidth: rw, rollLength: V(f.rl), repeat: rep, openingsWidth: P(f.open) || 0 });
      if (!Number.isFinite(r.rolls)) { res.replaceChildren(emptyNote("The roll is shorter than one strip: check the height and roll length.")); return; }
      rows = [kv("Rolls needed", fmtN(r.rolls), { big: true }), kv("Strips", fmtN(r.strips)), kv("Full strips per roll", fmtN(r.perRoll)), kv("Wall length", `${fmtN(2 * (l + w), { max: 2 })} ${u.len}`)];
      text = `Wallpaper: ${r.rolls} rolls (${r.strips} strips)`;
    } else {
      const d = (P(f.depth) || 0) * (imp ? 1 / 12 : 1 / 100);
      const r = L.concreteNeeded({ length: l, width: w, depth: d, waste: P(f.waste) || 0, imperial: imp, bag: V(f.bag) });
      rows = [kv("Concrete", imp ? `${fmtN(r.yd3, { max: 2 })} yd³ (${fmtN(r.volume, { max: 1 })} ft³)` : `${fmtN(r.volume, { max: 3 })} m³`, { big: true }),
        r.bags ? kv(`Bags of ready-mix (${V(f.bag)} ${imp ? "lb" : "kg"})`, fmtN(r.bags), { big: true }) : null].filter(Boolean);
      text = `Concrete: ${imp ? fmtN(r.yd3, { max: 2 }) + " yd³" : fmtN(r.volume, { max: 3 }) + " m³"}${r.bags ? `, ${r.bags} bags` : ""}`;
    }
    res.replaceChildren(kvList(rows), resultRow(ctx, () => text, "Home project"),
      disclaimer("Rounded up to whole tins, boxes and rolls. Check the coverage printed on the product; rough walls, dark colours and complex rooms need more."));
  };
  form.addEventListener("input", calc);
  renderForm(); calc();
  return h("div.stack.narrow",
    seg([["paint", "Paint"], ["tiles", "Tiles"], ["flooring", "Flooring"], ["wallpaper", "Wallpaper"], ["concrete", "Concrete"]], job, (x) => { job = x; renderForm(); calc(); }, "Job"),
    seg([[false, "Metric"], [true, "Imperial"]], imp, (x) => { imp = x; f.cov.value = f.tin.value = f.rw.value = f.rl.value = f.bag.value = ""; renderForm(); calc(); }, "Units"),
    form, res);
}

/* ============================================================ electricity */
export async function electricity(ctx) {
  const store = await savedList(ctx, "electricity", () => [{ name: "Fridge-freezer", w: "150", hrs: "24", qty: "1" }, { name: "TV (LED, 55\")", w: "100", hrs: "4", qty: "1" }, { name: "LED bulb", w: "9", hrs: "5", qty: "6" }]);
  let items = store.value;
  const price = num({ value: ctx.pref("price", "0.25"), "aria-label": "Price per kWh" });
  const rows = h("div.stack"), res = h("div.stack");
  const renderRows = () => rows.replaceChildren(...items.map((it, i) => {
    const mk = (k, ph) => (k === "name" ? input : num)({ value: it[k], placeholder: ph, "aria-label": `${ph} ${i + 1}`, oninput: (e) => { it[k] = e.target.value; calc(); } });
    return h("div.l3-row4", mk("name", "Appliance"), mk("w", "Watts"), mk("hrs", "Hours/day"), mk("qty", "How many"), xBtn(`Remove ${it.name || "appliance"}`, () => { items.splice(i, 1); renderRows(); calc(); }));
  }));
  const calc = () => {
    store.save(items); ctx.setPref("price", price.value);
    const p = P(price);
    const list = items.map((it) => ({ it, c: L.applianceCost({ watts: parseNum(it.w), hours: parseNum(it.hrs), qty: parseNum(it.qty) || 1, price: p }) })).filter((x) => Number.isFinite(x.c.kwhDay));
    if (!list.length || !(p >= 0)) { res.replaceChildren(emptyNote("Add an appliance with its watts and hours, and your price per kWh.")); return; }
    const tot = list.reduce((a, x) => ({ kwh: a.kwh + x.c.kwhDay, day: a.day + x.c.day, month: a.month + x.c.month, year: a.year + x.c.year }), { kwh: 0, day: 0, month: 0, year: 0 });
    const sorted = [...list].sort((a, b) => b.c.year - a.c.year);
    res.replaceChildren(
      kvList([kv("Per day", `${money(tot.day)} · ${fmtN(tot.kwh, { max: 2 })} kWh`), kv("Per month", money(tot.month), { big: true }), kv("Per year", `${money(tot.year)} · ${fmtN(tot.kwh * 365.25, { max: 0 })} kWh`, { big: true })]),
      tbl(["Appliance", "kWh/day", "Month", "Year", "Share"], sorted.map((x) => [x.it.name || "—", fmtN(x.c.kwhDay, { max: 2 }), money(x.c.month), money(x.c.year), pct(tot.year ? (x.c.year / tot.year) * 100 : 0, 0)])),
      shareRow(() => sorted.map((x) => `${x.it.name}: ${money(x.c.year)}/year`).join("\n") + `\nTotal: ${money(tot.month)}/month, ${money(tot.year)}/year`),
      disclaimer("Uses the rated power; many appliances (fridges, heaters, AC) cycle on and off, so real use is often lower. A plug-in power meter gives exact numbers."));
  };
  price.addEventListener("input", calc);
  const preset = select([["", "Add a common appliance…"], ...L.APPLIANCES.map(([n]) => [n, n])], "", (x) => {
    const a = L.APPLIANCES.find(([n]) => n === x); if (!a) return;
    items.push({ name: a[0], w: String(a[1]), hrs: String(a[2]), qty: "1" }); preset.value = ""; renderRows(); calc();
  }, { "aria-label": "Add a common appliance" });
  renderRows(); calc();
  return h("div.stack.narrow",
    field("Price per kWh (from your bill)", price),
    h("div.l3-row4.l3-head.small.muted", h("span", "Appliance"), h("span", "Watts"), h("span", "Hours/day"), h("span", "How many"), h("span")), rows,
    h("div.row.wrap", btn("add", "Add appliance", () => { items.push({ name: "", w: "", hrs: "", qty: "1" }); renderRows(); calc(); rows.lastChild?.querySelector("input")?.focus(); }, "ghost"), preset,
      btn("delete", "Clear", async () => { if (await confirmDialog("Clear the list?", "Every appliance is removed.", "Clear", true)) { items = []; renderRows(); calc(); } }, "ghost sm")),
    res);
}

/* =================================================================== debt */
export async function debt(ctx) {
  const store = await savedList(ctx, "debts", () => [{ name: "Credit card", bal: "3500", rate: "22.9", min: "90" }, { name: "Car loan", bal: "8000", rate: "6.5", min: "220" }, { name: "Store card", bal: "600", rate: "29.9", min: "25" }]);
  let items = store.value;
  const budget = num({ value: ctx.pref("budget", "600"), "aria-label": "Monthly budget" });
  const rows = h("div.stack"), res = h("div.stack");
  const renderRows = () => rows.replaceChildren(...items.map((it, i) => {
    const mk = (k, ph) => (k === "name" ? input : num)({ value: it[k], placeholder: ph, "aria-label": `${ph} ${i + 1}`, oninput: (e) => { it[k] = e.target.value; calc(); } });
    return h("div.l3-row4", mk("name", "Debt"), mk("bal", "Balance"), mk("rate", "Rate %"), mk("min", "Minimum"), xBtn(`Remove ${it.name || "debt"}`, () => { items.splice(i, 1); renderRows(); calc(); }));
  }));
  const when = (m) => { const d = new Date(); d.setMonth(d.getMonth() + m); return d.toLocaleDateString(undefined, { month: "long", year: "numeric" }); };
  const dur = (m) => { const y = Math.floor(m / 12), mo = m % 12; return [y ? `${y} year${y > 1 ? "s" : ""}` : "", mo ? `${mo} month${mo > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ") || "0 months"; };
  const calc = () => {
    store.save(items); ctx.setPref("budget", budget.value);
    const ds = items.map((it) => ({ name: it.name || "Debt", balance: parseNum(it.bal), rate: parseNum(it.rate) || 0, min: parseNum(it.min) || 0 })).filter((d) => d.balance > 0);
    const b = P(budget);
    if (!ds.length || !(b > 0)) { res.replaceChildren(emptyNote("Add your debts and your total monthly budget for repayments.")); return; }
    const plans = ["snowball", "avalanche"].map((s) => [s, L.payoffPlan(ds, b, s)]);
    if (plans[0][1].error) { res.replaceChildren(h("p.warn-text", `Your budget must at least cover the minimum payments (${money(plans[0][1].minSum)} a month).`)); return; }
    const box = ([s, p]) => card(h("h3", s === "snowball" ? "Snowball: smallest balance first" : "Avalanche: highest rate first"),
      p.never ? h("p.warn-text", "At this budget the debt never gets paid off: interest grows faster than your payments.") :
        h("div.stack", kvList([kv("Debt-free in", dur(p.months), { big: true }), kv("Debt-free by", when(p.months)), kv("Total interest", money(p.totalInterest))]),
          h("details", h("summary", "Payoff order"), tbl(["Debt", "Paid off", "Interest"], [...p.debts].sort((a, c) => a.paidMonth - c.paidMonth).map((d) => [d.name, `${when(d.paidMonth)} (month ${d.paidMonth})`, money(d.interest)])))));
    const [sb, av] = plans.map((x) => x[1]);
    const diff = sb.totalInterest - av.totalInterest;
    res.replaceChildren(
      h("div.grid2", ...plans.map(box)),
      !sb.never && Number.isFinite(diff) ? h("p", Math.abs(diff) < 1 ? "Both methods cost about the same here." : `Avalanche saves ${money(diff)} in interest${av.months < sb.months ? ` and finishes ${sb.months - av.months} month(s) sooner` : ""}. Snowball clears your first debt sooner, which many people find motivating.`) : null,
      shareRow(() => plans.map(([s, p]) => `${s}: ${p.never ? "never" : `${dur(p.months)}, ${money(p.totalInterest)} interest`}`).join("\n")),
      disclaimer("Assumes fixed rates, monthly interest and no new spending. Talk to a free debt advice service if repayments feel unmanageable."));
  };
  budget.addEventListener("input", calc);
  renderRows(); calc();
  return h("div.stack.narrow",
    h("div.l3-row4.l3-head.small.muted", h("span", "Debt"), h("span", "Balance"), h("span", "Yearly rate %"), h("span", "Min. payment"), h("span")), rows,
    h("div.row.wrap", btn("add", "Add debt", () => { items.push({ name: "", bal: "", rate: "", min: "" }); renderRows(); calc(); rows.lastChild?.querySelector("input")?.focus(); }, "ghost")),
    field("Total I can pay each month", budget), h("p.small.muted", "Everything above the minimums goes to one debt at a time."), res);
}

/* ==================================================================== roi */
export function roi(ctx) {
  const f = prefInputs(ctx, [["start", "10000"], ["end", "16000"], ["years", "5"]]);
  const res = h("div.stack");
  const calc = () => {
    f.save();
    const s = P(f.start), e = P(f.end), y = P(f.years);
    if (!(s > 0 && Number.isFinite(e))) { res.replaceChildren(emptyNote("Enter what you put in and what it's worth now.")); return; }
    const r = L.investReturn(s, e, y);
    const yr = Number.isFinite(r.cagr) && r.cagr > 0;
    res.replaceChildren(
      kvList([kv("Total return (ROI)", pct(r.roi, 2), { big: true }), kv("Gain / loss", money(r.gain)), kv("Multiple", `${fmtN(r.multiple, { max: 3 })}×`),
        Number.isFinite(r.cagr) ? kv("Yearly return (CAGR)", pct(r.cagr, 2), { big: true }) : null,
        yr ? kv("Doubling time at that rate", `${fmtN(L.doublingYears(r.cagr), { max: 1 })} years (rule of 72: ${fmtN(L.rule72(r.cagr), { max: 1 })})`) : null].filter(Boolean)),
      resultRow(ctx, () => `${money(s)} → ${money(e)}${y ? ` over ${y} years` : ""}: ROI ${pct(r.roi, 2)}${Number.isFinite(r.cagr) ? `, CAGR ${pct(r.cagr, 2)}` : ""}`, "ROI"),
      card(h("h3", "Rule of 72"), h("p.small.muted", "A quick way to see how long money takes to double: 72 ÷ yearly rate."),
        tbl(["Rate", "Rule of 72", "Exact"], [2, 4, 6, 8, 10, 12, 15].map((p) => [p + "%", fmtN(L.rule72(p), { max: 1 }) + " yrs", fmtN(L.doublingYears(p), { max: 1 }) + " yrs"]))),
      disclaimer("Past returns don't predict future ones. Fees, taxes and inflation aren't included. This isn't financial advice."));
  };
  listen([f.start, f.end, f.years], calc);
  calc();
  return h("div.stack.narrow", h("div.grid3", field("Amount invested", f.start), field("Value now (incl. income)", f.end), field("Years held", f.years)), h("p.small.muted", "Years can have decimals: 18 months = 1.5."), res);
}

/* ================================================================= margin */
export function margin(ctx) {
  const f = prefInputs(ctx, [["cost", "75"], ["price", "100"], ["margin", ""], ["markup", ""], ["fixed", "10000"], ["uprice", "50"], ["ucost", "30"]]);
  let order = ctx.pref("order", ["cost", "price"]);
  const res = h("div.stack"), bres = h("div.stack");
  const keys = ["cost", "price", "margin", "markup"];
  for (const k of keys) f[k].addEventListener("input", () => { order = [k, ...order.filter((x) => x !== k)]; calc(); });
  const calc = () => {
    f.save(); ctx.setPref("order", order);
    const use = order.filter((k) => f[k].value.trim() !== "" && Number.isFinite(P(f[k]))).slice(0, 2);
    const args = Object.fromEntries(use.map((k) => [k, P(f[k])]));
    const r = use.length === 2 ? L.solveMargin(args) : null;
    for (const k of keys) f[k].classList.toggle("l3-used", use.includes(k));
    if (!r || (use.includes("margin") && args.margin >= 100)) { res.replaceChildren(emptyNote("Fill in any two boxes (margin must be under 100%).")); }
    else res.replaceChildren(kvList([kv("Cost", Number.isFinite(r.cost) ? money(r.cost) : "—"), kv("Selling price", Number.isFinite(r.price) ? money(r.price) : "—", { big: true }),
      kv("Profit", Number.isFinite(r.profit) ? money(r.profit) : "—"), kv("Margin (of price)", pct(r.margin, 2), { big: true }), kv("Markup (on cost)", pct(r.markup, 2), { big: true })]),
      shareRow(() => `Cost ${money(r.cost)}, price ${money(r.price)}, margin ${pct(r.margin, 2)}, markup ${pct(r.markup, 2)}`));
    const be = L.breakEven(P(f.fixed), P(f.uprice), P(f.ucost));
    bres.replaceChildren(!(P(f.fixed) >= 0) ? emptyNote("Enter your fixed costs.") : !Number.isFinite(be.units) ? h("p.warn-text", "The price must be higher than the cost per unit to ever break even.") :
      kvList([kv("Break-even units", fmtN(be.units), { big: true }), kv("Break-even sales", money(be.revenue)), kv("Contribution per unit", `${money(be.contribution)} (${pct(be.ratio, 1)} of price)`)]));
  };
  listen([f.fixed, f.uprice, f.ucost], calc);
  calc();
  return h("div.stack.narrow",
    h("p.small.muted", "Type in any two boxes; the two you changed last are used (outlined)."),
    h("div.grid4", field("Cost", f.cost), field("Selling price", f.price), field("Margin %", f.margin), field("Markup %", f.markup)), res,
    card(h("h3", "Break-even"), h("div.grid3", field("Fixed costs (rent, wages…)", f.fixed), field("Price per unit", f.uprice), field("Cost per unit", f.ucost)), bres));
}

/* ================================================================= budget */
export async function budget(ctx) {
  const store = await savedList(ctx, "budget", () => ({ income: "3000", lines: [
    { name: "Rent / mortgage", amt: "1100", b: "needs" }, { name: "Groceries", amt: "350", b: "needs" }, { name: "Utilities & phone", amt: "180", b: "needs" }, { name: "Transport", amt: "150", b: "needs" },
    { name: "Eating out", amt: "150", b: "wants" }, { name: "Subscriptions", amt: "40", b: "wants" }, { name: "Hobbies", amt: "100", b: "wants" },
    { name: "Savings", amt: "300", b: "savings" }, { name: "Extra debt payments", amt: "100", b: "savings" }] }));
  const data = store.value;
  const income = num({ value: data.income, "aria-label": "Monthly income" });
  const rows = h("div.stack"), res = h("div.stack");
  const B = L.BUCKETS.map(([k, n]) => [k, n]);
  const renderRows = () => rows.replaceChildren(...data.lines.map((it, i) => h("div.l3-row3",
    input({ value: it.name, placeholder: "Item", "aria-label": `Item ${i + 1}`, oninput: (e) => { it.name = e.target.value; calc(); } }),
    num({ value: it.amt, placeholder: "Amount", "aria-label": `Amount ${i + 1}`, oninput: (e) => { it.amt = e.target.value; calc(); } }),
    select(B, it.b, (x) => { it.b = x; calc(); }, { "aria-label": `Group ${i + 1}` }),
    xBtn(`Remove ${it.name || "line"}`, () => { data.lines.splice(i, 1); renderRows(); calc(); }))));
  const calc = () => {
    data.income = income.value; store.save(data);
    const inc = P(income);
    const s = L.budgetSummary(inc, data.lines.map((l) => ({ bucket: l.b, amount: parseNum(l.amt) })));
    if (!(inc > 0)) { res.replaceChildren(emptyNote("Enter your monthly income after tax.")); return; }
    res.replaceChildren(
      kvList([kv("Income", money(inc)), kv("Planned spending & saving", money(s.spent)), kv(s.left >= 0 ? "Left over" : "Over budget by", money(Math.abs(s.left)), { big: true })]),
      s.left < 0 ? h("p.warn-text", "You're planning to spend more than you earn.") : null,
      card(h("h3", "Compared with the 50/30/20 guide"), h("div.stack", s.buckets.map((b) => h("div.l3-bud",
        h("div.row", h("strong.grow", b.name), h("span", `${money(b.amount)} · ${pct(b.pct, 0)}`), h("span.muted.small", ` (guide ${b.target}% = ${money(b.targetAmount)})`)),
        h("div.l3-bar", h("i", { style: { width: Math.min(100, (b.pct / Math.max(b.target, b.pct || 0, 1)) * 100) + "%" } }), h("b", { style: { left: Math.min(100, (b.target / Math.max(b.target, b.pct || 0, 1)) * 100) + "%" } }))))),
        h("p.small.muted", "Needs: rent, food, bills, transport, minimum debt payments. Wants: everything optional. Savings: emergency fund, pension, extra debt payments. Unplanned money left over is best moved to savings.")),
      shareRow(() => s.buckets.map((b) => `${b.name}: ${money(b.amount)} (${pct(b.pct, 0)}, guide ${b.target}%)`).join("\n") + `\nLeft over: ${money(s.left)}`));
  };
  income.addEventListener("input", calc);
  renderRows(); calc();
  return h("div.stack.narrow",
    field("Monthly income (after tax)", income),
    h("div.l3-row3.l3-head.small.muted", h("span", "Item"), h("span", "Per month"), h("span", "Group"), h("span")), rows,
    h("div.row.wrap", btn("add", "Add line", () => { data.lines.push({ name: "", amt: "", b: "wants" }); renderRows(); calc(); rows.lastChild?.querySelector("input")?.focus(); }, "ghost")),
    res);
}

/* ========================================================= group expenses */
export async function groupsplit(ctx) {
  const store = await savedList(ctx, "group", () => ({ people: [], expenses: [] }));
  const g = store.value;
  const peopleBox = h("div.chips.wrap-chips"), expBox = h("div.stack"), res = h("div.stack"), addBox = h("div.stack");
  const newName = input({ placeholder: "Name", "aria-label": "New person's name", onkeydown: (e) => { if (e.key === "Enter") addPerson(); } });
  const addPerson = () => {
    const n = newName.value.trim().slice(0, 30);
    if (!n) return;
    if (g.people.includes(n)) return toast("That name is already in the group.");
    g.people.push(n); among.add(n); newName.value = ""; renderAll();
  };
  const desc = input({ placeholder: "What for? (e.g. Dinner)", "aria-label": "Expense description" });
  const amt = num({ placeholder: "Amount", "aria-label": "Expense amount" });
  let payer = "", among = new Set();
  const save = () => store.save(g);
  const renderAdd = () => {
    if (!g.people.includes(payer)) payer = g.people[0] || "";
    among = new Set([...among].filter((p) => g.people.includes(p)));
    if (!among.size) among = new Set(g.people);
    addBox.replaceChildren(g.people.length < 2 ? emptyNote("Add at least two people first.") : h("div.stack",
      h("div.grid2", field("Description", desc), field("Amount", amt)),
      field("Paid by", select(g.people.map((p) => [p, p]), payer, (x) => { payer = x; })),
      h("div.field", h("span", "Shared by"), h("div.chips.wrap-chips", g.people.map((p) => h("button.chip" + (among.has(p) ? ".on" : ""), { type: "button", "aria-pressed": String(among.has(p)), onclick: (e) => {
        among.has(p) ? among.delete(p) : among.add(p); e.currentTarget.classList.toggle("on", among.has(p)); e.currentTarget.setAttribute("aria-pressed", String(among.has(p))); } }, p)))),
      h("div.row", btn("add", "Add expense", () => {
        const c = L.toCents(parseNum(amt.value));
        if (!(c > 0)) return toast("Enter an amount.");
        if (c > 1e13) return toast("That amount is too large.");
        if (!among.size) return toast("Pick who shared it.");
        g.expenses.unshift({ d: desc.value.trim().slice(0, 60) || "Expense", cents: c, payer, among: [...among], at: Date.now() });
        desc.value = ""; amt.value = ""; among = new Set(g.people); haptic("success"); renderAll();
      }, "primary"))));
  };
  const renderAll = () => {
    save();
    peopleBox.replaceChildren(...g.people.map((p) => h("span.chip.l3-person", p, h("button.l3-x", { type: "button", "aria-label": "Remove " + p, title: "Remove " + p, onclick: async () => {
      if (g.expenses.some((e) => e.payer === p || e.among.includes(p))) return toast(`${p} is in some expenses; remove those first.`);
      g.people = g.people.filter((x) => x !== p); renderAll(); } }, "×"))));
    renderAdd();
    const m = (c) => money(c / 100);
    expBox.replaceChildren(g.expenses.length ? h("div.list", g.expenses.map((e, i) => h("div.item", h("div.meta", h("div.title", `${e.d} · ${m(e.cents)}`),
      h("div.sub", `${e.payer} paid · shared by ${e.among.length === g.people.length ? "everyone" : e.among.join(", ")}`)),
      xBtn("Remove expense " + e.d, () => { g.expenses.splice(i, 1); renderAll(); })))) : emptyNote("No expenses yet."));
    const bal = L.balances(g.people, g.expenses);
    const tr = L.settleUp(bal);
    const total = g.expenses.reduce((a, e) => a + e.cents, 0);
    const text = () => `Settle up (total ${m(total)}):\n` + (tr.length ? tr.map((t) => `${t.from} pays ${t.to} ${m(t.cents)}`).join("\n") : "Everyone is even.");
    res.replaceChildren(!g.expenses.length ? "" : h("div.stack",
      card(h("h3", "Settle up"), tr.length ? h("div.list", tr.map((t) => h("div.item.l3-settle", h("div.meta", h("div.title", `${t.from} → ${t.to}`)), h("strong", m(t.cents))))) : h("p", "Everyone is even."),
        shareRow(text)),
      h("details", h("summary", `Balances · total spent ${m(total)}`), kvList(g.people.map((p) => kv(p, (bal[p] > 0 ? "is owed " : bal[p] < 0 ? "owes " : "even ") + (bal[p] ? m(Math.abs(bal[p])) : ""), { copy: false }))))));
  };
  renderAll();
  return h("div.stack.narrow",
    card(h("h3", "People"), peopleBox, h("div.row", newName, btn("add", "Add", addPerson, "ghost"))),
    card(h("h3", "Add an expense"), addBox),
    res,
    h("div.section", h("h2", "Expenses")), expBox,
    h("div.row.wrap", btn("delete", "New group (clear all)", async () => { if (await confirmDialog("Start a new group?", "All people and expenses are removed from this device.", "Clear", true)) { g.people = []; g.expenses = []; renderAll(); } }, "ghost sm"),
      btn("download", "Export CSV", () => {
        const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
        const csv = ["Description,Amount,Paid by,Shared by", ...g.expenses.map((e) => [q(e.d), (e.cents / 100).toFixed(2), q(e.payer), q(e.among.join("; "))].join(","))].join("\n");
        downloadBlob(new Blob([csv], { type: "text/csv" }), "group-expenses.csv");
      }, "ghost sm")));
}

/* ================================================================= habits */
export async function habits(ctx) {
  const store = await savedList(ctx, "habits", []);
  let list = store.value;
  const box = h("div.stack");
  const name = input({ placeholder: "New habit, e.g. Read 20 minutes", "aria-label": "New habit", onkeydown: (e) => { if (e.key === "Enter") add(); } });
  const add = () => {
    const n = name.value.trim().slice(0, 60);
    if (!n) return;
    list.push({ id: Date.now().toString(36), name: n, done: [] }); name.value = ""; render();
  };
  const days = () => (window.innerWidth < 520 ? 21 : 35);
  let today = L.dayKey();
  const render = () => {
    today = L.dayKey();
    store.save(list);
    const n = days();
    const keys = Array.from({ length: n }, (_, i) => L.addDays(today, i - n + 1));
    box.replaceChildren(...(list.length ? list.map((hb, idx) => {
      const set = new Set(hb.done);
      const s = L.streaks(set, today);
      const toggleDay = (k) => { set.has(k) ? set.delete(k) : set.add(k); hb.done = [...set].sort(); if (k === today && set.has(k)) haptic("success"); render(); };
      return card(
        h("div.row.l3-hab-head", h("div.grow", h("h3", hb.name), h("div.small.muted", `Streak ${s.current} day${s.current === 1 ? "" : "s"} · best ${s.best} · ${s.total} total`)),
          h("button.btn" + (set.has(today) ? ".primary" : ""), { type: "button", "aria-pressed": String(set.has(today)), onclick: () => toggleDay(today) }, set.has(today) ? "✓ Done today" : "Mark today"),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Move up", title: "Move up", disabled: idx === 0, onclick: () => { [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; render(); }, html: '<svg viewBox="0 0 24 24"><path d="M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>' }),
          xBtn("Delete " + hb.name, async () => { if (await confirmDialog(`Delete "${hb.name}"?`, "Its history is removed from this device.", "Delete", true)) { list = list.filter((x) => x !== hb); render(); } })),
        h("div.l3-days", { role: "group", "aria-label": hb.name + ": last days" }, keys.map((k) => {
          const d = new Date(k + "T12:00:00");
          return h("button.l3-day" + (set.has(k) ? ".on" : "") + (k === today ? ".today" : ""), { type: "button", title: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), "aria-label": d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) + (set.has(k) ? ", done" : ""), "aria-pressed": String(set.has(k)), onclick: () => toggleDay(k) },
            h("span", String(d.getDate())));
        })));
    }) : [emptyNote("No habits yet. Add one above, then tick it off each day.")]));
  };
  ctx.every(60000, () => { if (L.dayKey() !== today) render(); });
  let lastN = days();
  ctx.on(window, "resize", () => { if (days() !== lastN) { lastN = days(); render(); } });
  render();
  return h("div.stack.narrow", h("div.row", name, btn("add", "Add habit", add, "primary")),
    h("p.small.muted", "Tap a day in the grid to tick or untick it (useful when you forgot yesterday)."), box);
}
