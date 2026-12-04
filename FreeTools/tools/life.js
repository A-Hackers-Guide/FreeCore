// Money, health & home tools: BMI/BMR, pregnancy & ovulation dates, fuel,
// unit prices, salary, sales tax, savings goals, retirement, inflation, GPA,
// grades, time cards, recipe scaling and cooking conversions. Formulas live
// in lib/life.js; everything is calculated on this device.
import { h, toast, settings, downloadBlob, haptic, icon } from "../../core/core.js";
import { prefs } from "../data.js";
import * as L from "../lib/life.js";
import { parseDate, toISO, today } from "../lib/datemath.js";
import { btn, field, input, num, textarea, select, seg, toggle, kv, kvList, fmtN, money, parseNum, shareRow, copyBtn, copyText, card, emptyNote, errorBox, table, disclaimer, ic } from "../ui.js";

const P = (el) => parseNum(el.value);
const imperialDefault = () => { try { return settings.get("units") === "imperial"; } catch { return false; } };
const fmtDate = (t, opts = { weekday: "short", year: "numeric", month: "short", day: "numeric" }) => new Date(t).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
const pct = (x, d = 1) => (Number.isFinite(x) ? fmtN(x, { max: d }) + "%" : "—");
// "Save result" → this tool's on-device history.
const saveBtn = (ctx, get, label = "") => btn("history", "Save result", () => { const t = get(); if (!t) return toast("Nothing to save yet."); ctx.remember(t, typeof label === "function" ? label() : label); toast("Saved to this tool's history", { ms: 1500 }); haptic("success"); }, "ghost sm");
const resultRow = (ctx, get, label) => h("div.row.wrap", shareRow(get), saveBtn(ctx, get, label));
const xBtn = (label, onclick) => h("button.icon-btn.sm", { type: "button", "aria-label": label, title: label, onclick, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>' });
// Persisted text inputs: ctx.pref("v") object → { key: input }.
function prefInputs(ctx, defs, make = num) {
  const v = ctx.pref("v", {});
  const els = {};
  for (const [k, d, attrs] of defs) els[k] = make({ value: v[k] ?? d, "aria-label": k, ...(attrs || {}) });
  els.save = () => ctx.setPref("v", Object.fromEntries(defs.map(([k]) => [k, els[k].value])));
  return els;
}
const listen = (els, fn) => { for (const e of els) e.addEventListener("input", fn); };

/* ================================================================== health */
export function health(ctx) {
  let sex = ctx.pref("sex", "female"), imp = ctx.pref("imp", imperialDefault()), act = ctx.pref("act", 1.375);
  const f = prefInputs(ctx, [["age", "30"], ["cm", "170"], ["ft", "5"], ["inch", "7"], ["kg", "65"], ["lb", "145"], ["neck", ""], ["waist", ""], ["hip", ""]]);
  const res = h("div.stack");
  const form = h("div.stack");
  const lenU = () => (imp ? "in" : "cm");
  const renderForm = () => form.replaceChildren(
    h("div.grid2",
      field("Age (years)", f.age),
      imp ? field("Height", h("div.row", f.ft, h("span.muted", "ft"), f.inch, h("span.muted", "in"))) : field("Height (cm)", f.cm),
      imp ? field("Weight (lb)", f.lb) : field("Weight (kg)", f.kg),
      field("Activity", select(L.ACTIVITY.map(([m, l]) => [m, l]), act, (x) => { act = Number(x); ctx.setPref("act", act); calc(); }))),
    h("details.card", { open: !!(f.neck.value || f.waist.value) }, h("summary", "Body fat (US Navy method): tape measurements"),
      h("div.grid3", field(`Neck (${lenU()})`, f.neck), field(`Waist at navel (${lenU()})`, f.waist), sex === "female" ? field(`Hips (${lenU()})`, f.hip) : null)));
  const calc = () => {
    f.save();
    const age = P(f.age);
    const cm = imp ? (P(f.ft) * 12 + (P(f.inch) || 0)) * 2.54 : P(f.cm);
    const kg = imp ? P(f.lb) * 0.45359237 : P(f.kg);
    if (!(cm > 50 && kg > 10 && age > 0)) { res.replaceChildren(emptyNote("Enter your age, height and weight.")); return; }
    const w = (x) => (imp ? `${fmtN(x / 0.45359237, { max: 1 })} lb` : `${fmtN(x, { max: 1 })} kg`);
    const b = L.bmi(kg, cm), p = { sex, kg, cm, age };
    const mif = L.bmrMifflin(p), har = L.bmrHarris(p), tdee = mif * act;
    const iw = L.idealWeights(cm, sex);
    const toCm = (x) => (imp ? P({ value: x }) * 2.54 : P({ value: x }));
    const bf = f.neck.value && f.waist.value ? L.navyBodyFat({ sex, cm, neck: toCm(f.neck.value), waist: toCm(f.waist.value), hip: toCm(f.hip.value) || 0 }) : NaN;
    const kcal = (x) => `${fmtN(Math.round(x))} kcal`;
    res.replaceChildren(
      kvList([kv("BMI", `${fmtN(b, { max: 1 })} · ${L.bmiCategory(b)}`, { big: true }),
        kv("Healthy weight for your height (BMI 18.5-24.9)", `${w(iw.bmiLow)} - ${w(iw.bmiHigh)}`),
        kv("BMR (Mifflin-St Jeor)", kcal(mif) + "/day"), kv("BMR (Harris-Benedict)", kcal(har) + "/day"),
        kv("Daily calories to maintain (TDEE)", kcal(tdee), { big: true }),
        kv("Lose about 0.5 kg / 1 lb a week", kcal(Math.max(sex === "male" ? 1500 : 1200, tdee - 500))),
        kv("Gain slowly", kcal(tdee + 300)),
        Number.isFinite(bf) ? kv("Body fat (US Navy)", `${fmtN(bf, { max: 1 })}% · lean mass ${w(kg * (1 - bf / 100))}`) : null,
        kv("Water (rough guide)", `${fmtN(L.waterLitres(kg), { max: 1 })} L a day, more when hot or active`)].filter(Boolean)),
      h("details", h("summary", "Ideal weight formulas"), kvList(["Devine", "Robinson", "Miller", "Hamwi"].map((k) => kv(k, w(iw[k]))))),
      resultRow(ctx, () => `BMI ${fmtN(b, { max: 1 })} (${L.bmiCategory(b)}), BMR ${Math.round(mif)} kcal, TDEE ${Math.round(tdee)} kcal${Number.isFinite(bf) ? `, body fat ${fmtN(bf, { max: 1 })}%` : ""}`, "Health"),
      disclaimer("BMI is a rough screen for adults; it isn't meant for children, pregnancy, athletes or older adults with low muscle. All numbers are estimates, not medical advice."));
  };
  listen([f.age, f.cm, f.ft, f.inch, f.kg, f.lb, f.neck, f.waist, f.hip], calc);
  renderForm(); calc();
  return h("div.stack.narrow",
    h("div.row.wrap", seg([["female", "Female"], ["male", "Male"]], sex, (x) => { sex = x; ctx.setPref("sex", x); renderForm(); calc(); }, "Sex"),
      seg([[false, "Metric"], [true, "Imperial"]], imp, (x) => { imp = x; ctx.setPref("imp", x); renderForm(); calc(); }, "Units")),
    form, res);
}

/* =============================================================== pregnancy */
export function pregnancy(ctx) {
  let mode = ctx.pref("mode", "lmp"), embryo = ctx.pref("embryo", 5);
  const def = toISO(today() - 60 * 86400000);
  const date = input({ type: "date", value: ctx.pref("date", def), "aria-label": "Date" });
  const cycle = num({ value: ctx.pref("cycle", "28"), "aria-label": "Cycle length", style: "max-width:110px" });
  const form = h("div.stack"), res = h("div.stack");
  const renderForm = () => form.replaceChildren(h("div.grid2",
    field(mode === "lmp" ? "First day of your last period" : mode === "conception" ? "Conception date" : "Embryo transfer date", date),
    mode === "lmp" ? field("Usual cycle length (days)", cycle) : mode === "ivf" ? field("Embryo age at transfer", select([[3, "Day 3"], [5, "Day 5 (blastocyst)"]], embryo, (x) => { embryo = Number(x); ctx.setPref("embryo", embryo); calc(); })) : h("span")));
  const calc = () => {
    ctx.setPref("date", date.value); ctx.setPref("cycle", cycle.value); ctx.setPref("mode", mode);
    let t = NaN;
    try { t = parseDate(date.value); } catch {}
    if (!Number.isFinite(t)) { res.replaceChildren(emptyNote("Pick a date.")); return; }
    const cyc = Math.min(45, Math.max(20, Math.round(P(cycle)) || 28));
    const due = mode === "lmp" ? L.dueFromLMP(t, cyc) : mode === "conception" ? L.dueFromConception(t) : L.dueFromIVF(t, embryo);
    const start = L.addDays(due, -280), g = L.gestation(due, today());
    const conception = L.addDays(due, -266);
    const status = g.days < 0 ? "Not yet pregnant on this date" : g.days > 300 ? "Past the due date" : `${g.weeks} weeks ${g.rem} day${g.rem === 1 ? "" : "s"}`;
    const ms = L.MILESTONES.map(([wk, text]) => { const d = L.addDays(start, wk * 7); return h("div.item.lfx-ms" + (d <= today() ? ".past" : ""), h("span.lfx-wk", `Week ${wk}`), h("div.meta", h("div.title", text), h("div.sub", fmtDate(d)))); });
    const lmp = mode === "lmp" ? t : start;
    const cycles = L.ovulationCycles(mode === "lmp" ? t : today(), mode === "lmp" ? cyc : 28, 6);
    res.replaceChildren(
      kvList([kv("Estimated due date", fmtDate(due, { weekday: "long", year: "numeric", month: "long", day: "numeric" }), { big: true }),
        kv("Today", status + (g.trimester ? ` · trimester ${g.trimester}` : "")),
        g.left >= 0 && g.days >= 0 ? kv("Days to go", fmtN(g.left)) : null,
        kv("Likely conception", fmtDate(conception)), kv("Equivalent last period", fmtDate(lmp))].filter(Boolean)),
      h("details", { open: true }, h("summary", "Milestones"), h("div.list", ms)),
      card(h("h3", "Ovulation & fertile window"), mode === "lmp" ? null : h("p.small.muted", "Based on today as the start of a 28-day cycle; switch to “Last period” for your own dates."),
        h("div.lfx-cal", calMonths(cycles)), h("div.row.wrap.small", h("span.lfx-key.per"), "Period (estimated)", h("span.lfx-key.fer"), "Fertile window", h("span.lfx-key.ov"), "Ovulation"),
        h("div.table-wrap", table([["Cycle starts", "Fertile window", "Ovulation", "Next period"], ...cycles.map((c) => [fmtDate(c.start), `${fmtDate(c.fertileStart, { month: "short", day: "numeric" })} - ${fmtDate(c.fertileEnd, { month: "short", day: "numeric" })}`, fmtDate(c.ovulation), fmtDate(c.nextPeriod)])]))),
      resultRow(ctx, () => `Due date ${fmtDate(due)}; today ${status}.`, "Pregnancy"),
      disclaimer("For information only. Dates are averages: most babies arrive within two weeks of the due date, and ovulation varies cycle to cycle. Don't use this as contraception; ask a doctor or midwife."));
  };
  function calMonths(cycles) {
    const mark = new Map();
    for (const c of cycles) {
      for (let i = 0; i < 5; i++) mark.set(L.addDays(c.start, i), "per");
      for (let d = c.fertileStart; d <= c.fertileEnd; d = L.addDays(d, 1)) if (!mark.has(d)) mark.set(d, "fer");
      mark.set(c.ovulation, "ov");
    }
    const first = new Date(cycles[0].start), out = [];
    for (let k = 0; k < 3; k++) {
      const y = first.getUTCFullYear(), m = first.getUTCMonth() + k;
      const m0 = Date.UTC(y, m, 1), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), off = (new Date(m0).getUTCDay() + 6) % 7;
      const cells = [..."MTWTFSS"].map((d) => h("b", d));
      for (let i = 0; i < off; i++) cells.push(h("span"));
      for (let d = 1; d <= days; d++) { const t = Date.UTC(y, m, d); cells.push(h("span" + (mark.get(t) ? "." + mark.get(t) : "") + (t === today() ? ".today" : ""), String(d))); }
      out.push(h("div.lfx-month", h("div.lfx-mh", new Date(m0).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })), h("div.lfx-grid", cells)));
    }
    return out;
  }
  date.oninput = cycle.oninput = calc;
  renderForm(); calc();
  return h("div.stack.narrow", seg([["lmp", "Last period"], ["conception", "Conception"], ["ivf", "IVF transfer"]], mode, (x) => { mode = x; renderForm(); calc(); }, "Calculate from"), form, res);
}

/* ==================================================================== fuel */
export function fuel(ctx) {
  const imp = imperialDefault();
  const s = ctx.pref("s", { du: imp ? "mi" : "km", eu: imp ? "mpgus" : "l100", pu: imp ? "galus" : "l", fdu: imp ? "mi" : "km", fvu: imp ? "galus" : "l", cu: "mpgus", round: false });
  const f = prefInputs(ctx, [["dist", "250"], ["eco", imp ? "30" : "6.5"], ["price", imp ? "3.50" : "1.75"], ["people", "1"], ["fd", "400"], ["fa", imp ? "12" : "32"], ["cv", "30"]]);
  const save = () => { ctx.setPref("s", s); f.save(); };
  const ecoOpts = Object.entries(L.ECONOMY).map(([k, e]) => [k, e.name]);
  const sel = (opts, key) => select(opts, s[key], (x) => { s[key] = x; calc(); }, { style: "max-width:150px", "aria-label": key });
  const trip = h("div.kvs"), fill = h("div.kvs"), conv = h("div.kvs");
  const calc = () => {
    save();
    const people = Math.max(1, Math.round(P(f.people)) || 1);
    const t = L.tripCost({ distance: (P(f.dist) || 0) * (s.round ? 2 : 1), distUnit: s.du, economy: P(f.eco), ecoUnit: s.eu, price: P(f.price) || 0, priceUnit: s.pu });
    const vol = (l, u) => `${fmtN(l / L.VOL_L[u], { max: 2 })} ${({ l: "L", galus: "US gal", galuk: "UK gal" })[u]}`;
    if (Number.isFinite(t.cost) && t.km > 0) trip.replaceChildren(kv("Trip cost", money(t.cost), { big: true }), people > 1 ? kv(`Each of ${people} people`, money(t.cost / people)) : null, kv("Fuel needed", vol(t.litres, s.pu)),
      kv(s.du === "mi" ? "Cost per mile" : "Cost per km", money(s.du === "mi" ? t.perMile : t.perKm)));
    else trip.replaceChildren(emptyNote("Enter distance, fuel economy and price."));
    const e = L.fillUpL100(P(f.fd), s.fdu, P(f.fa), s.fvu);
    fill.replaceChildren(...(Number.isFinite(e) && e > 0 ? Object.entries(L.ECONOMY).map(([k, x]) => kv(x.name, fmtN(x.fromL100(e), { max: 2 }))) : [emptyNote("Enter the distance since your last fill-up and how much fuel it took.")]));
    const cv = P(f.cv);
    conv.replaceChildren(...(cv > 0 ? Object.entries(L.ECONOMY).filter(([k]) => k !== s.cu).map(([k, x]) => kv(x.name, fmtN(L.convertEconomy(cv, s.cu, k), { max: 3 }))) : []));
  };
  listen([f.dist, f.eco, f.price, f.people, f.fd, f.fa, f.cv], calc);
  calc();
  return h("div.stack.narrow",
    card(h("h3", "Trip cost"),
      h("div.grid2", field("Distance", h("div.row", f.dist, sel([["km", "km"], ["mi", "miles"]], "du"))),
        field("Fuel economy", h("div.row", f.eco, sel(ecoOpts, "eu"))),
        field("Fuel price", h("div.row", f.price, sel([["l", "per litre"], ["galus", "per US gal"], ["galuk", "per UK gal"]], "pu"))),
        field("People sharing", f.people)),
      toggle("Round trip (double the distance)", s.round, (v) => { s.round = v; calc(); }), trip,
      resultRow(ctx, () => trip.textContent ? `Trip ${f.dist.value} ${s.du}${s.round ? " (round trip)" : ""}: ${trip.querySelector(".kv-v")?.textContent || ""}` : "", "Fuel")),
    card(h("h3", "Fuel economy from a fill-up"), h("div.grid2", field("Distance driven", h("div.row", f.fd, sel([["km", "km"], ["mi", "miles"]], "fdu"))), field("Fuel added", h("div.row", f.fa, sel([["l", "litres"], ["galus", "US gal"], ["galuk", "UK gal"]], "fvu")))), fill),
    card(h("h3", "Convert fuel economy"), field("Value", h("div.row", f.cv, sel(ecoOpts, "cu"))), conv));
}

/* =============================================================== unit price */
const UNIT_OPTS = [{ group: "Weight", items: [["g", "g"], ["kg", "kg"], ["oz", "oz"], ["lb", "lb"]] }, { group: "Volume", items: [["ml", "ml"], ["l", "L"], ["floz", "fl oz (US)"], ["cup", "cup (US)"], ["pint", "pint (US)"], ["quart", "quart (US)"], ["gal", "gallon (US)"]] },
  { group: "Count", items: [["ct", "items"], ["dozen", "dozen"]] }, { group: "Length & area", items: [["m", "m"], ["cm", "cm"], ["ft", "ft"], ["yd", "yd"], ["m2", "m²"], ["ft2", "ft²"]] }];
export function unitprice(ctx) {
  const imp = imperialDefault();
  let items = ctx.pref("items", [{ name: "Small pack", price: "2.49", qty: imp ? "12" : "500", unit: imp ? "oz" : "g" }, { name: "Big pack", price: "4.29", qty: imp ? "2" : "1", unit: imp ? "lb" : "kg" }]);
  const per = ctx.pref("per", imp ? { mass: "lb", volume: "floz", count: "ct", length: "ft", area: "ft2" } : { mass: "kg", volume: "l", count: "ct", length: "m", area: "m2" });
  const rows = h("div.stack"), res = h("div.stack");
  const save = () => { ctx.setPref("items", items); ctx.setPref("per", per); };
  const renderRows = () => rows.replaceChildren(...items.map((it, i) => {
    const mk = (k, ph, attrs = {}) => (k === "name" ? input : num)({ value: it[k], placeholder: ph, "aria-label": `${ph} ${i + 1}`, oninput: (e) => { it[k] = e.target.value; calc(); }, ...attrs });
    return h("div.lfx-up-row", mk("name", "Name"), mk("price", "Price"), mk("qty", "Amount"),
      select(UNIT_OPTS, it.unit, (x) => { it.unit = x; calc(); }, { "aria-label": `Unit ${i + 1}` }),
      xBtn(`Remove item ${i + 1}`, () => { items.splice(i, 1); renderRows(); calc(); }));
  }));
  const calc = () => {
    save();
    const r = L.compareUnitPrices(items.map((it) => ({ ...it, price: parseNum(it.price), qty: parseNum(it.qty) })), per);
    const valid = r.items.map((x, i) => ({ ...x, i })).filter((x) => Number.isFinite(x.perUnit)).sort((a, b) => a.perUnit - b.perUnit);
    if (!valid.length) { res.replaceChildren(emptyNote("Add at least one item with a price and amount.")); return; }
    const perName = (d) => L.QTY_UNITS[per[d]]?.[2] || "";
    res.replaceChildren(
      r.mixed ? h("p.warn-text", "Some items are measured differently (e.g. weight vs volume), so they're compared only within their own group.") : null,
      h("div.list", valid.map((x) => h("div.item" + (x.best ? ".lfx-best" : ""), h("div.meta", h("div.title", (x.name || `Item ${x.i + 1}`) + (x.best ? " · best value" : "")),
        h("div.sub", `${money(x.perUnit)} per ${perName(x.dim)}${x.best ? "" : ` · ${fmtN(x.over, { max: 1 })}% more expensive`}`))))),
      h("div.row.wrap.small", "Compare per:", ...["mass", "volume", "length"].filter((d) => r.items.some((x) => x.dim === d)).map((d) =>
        select(UNIT_OPTS.flatMap((g) => g.items).filter(([k]) => L.QTY_UNITS[k][0] === d), per[d], (x) => { per[d] = x; calc(); }, { style: "max-width:140px", "aria-label": "Compare per " + d }))),
      resultRow(ctx, () => valid.map((x) => `${x.name || "Item " + (x.i + 1)}: ${money(x.perUnit)}/${perName(x.dim)}${x.best ? " (best)" : ""}`).join("\n"), "Unit prices"));
  };
  renderRows(); calc();
  return h("div.stack.narrow", h("div.lfx-up-row.lfx-up-head.small.muted", h("span", "Name"), h("span", "Price"), h("span", "Amount"), h("span", "Unit"), h("span")), rows,
    h("div.row.wrap", btn("add", "Add item", () => { items.push({ name: "", price: "", qty: "", unit: items[items.length - 1]?.unit || "g" }); renderRows(); calc(); rows.lastChild?.querySelector("input")?.focus(); }, "ghost"),
      btn("delete", "Clear", () => { items = [{ name: "", price: "", qty: "", unit: "g" }]; renderRows(); calc(); }, "ghost sm")), res);
}

/* ================================================================== salary */
export function salary(ctx) {
  let period = ctx.pref("period", "yearly");
  const f = prefInputs(ctx, [["amt", "50000"], ["hpd", "8"], ["dpw", "5"], ["wpy", "52"], ["ot", "1.5"], ["old", "50000"], ["rp", "4"], ["ra", ""]]);
  const res = h("div.stack"), rres = h("div.kvs");
  const calc = () => {
    f.save(); ctx.setPref("period", period);
    const pos = (x, d, max) => (x > 0 && x <= max ? x : d);
    const opts = { hoursPerDay: pos(P(f.hpd), 8, 24), daysPerWeek: pos(P(f.dpw), 5, 7), weeksPerYear: pos(P(f.wpy), 52, 53) };
    const a = P(f.amt);
    if (!(a > 0)) { res.replaceChildren(emptyNote("Enter your pay.")); } else {
      const c = L.convertPay(a, period, opts);
      res.replaceChildren(kvList([...L.PAY_PERIODS.map(([k, l]) => kv(l, money(c[k]), { big: k === "hourly" || k === "yearly" })), kv(`Overtime hourly (×${P(f.ot) || 1.5})`, money(c.hourly * (P(f.ot) || 1.5)))]),
        resultRow(ctx, () => `${money(c.yearly)} a year = ${money(c.monthly)} a month = ${money(c.hourly)} an hour (${opts.hoursPerDay} h/day, ${opts.daysPerWeek} days/week, ${opts.weeksPerYear} weeks/year)`, "Salary"));
    }
    const old = P(f.old), ra = P(f.ra), rp = P(f.rp);
    if (old > 0 && (Number.isFinite(ra) || Number.isFinite(rp))) {
      const nw = Number.isFinite(ra) ? L.raise(old, { amount: ra }) : L.raise(old, { pct: rp });
      rres.replaceChildren(kv("New pay", money(nw), { big: true }), kv("Increase", `${money(nw - old)} (${pct(((nw - old) / old) * 100, 2)})`));
    } else rres.replaceChildren();
  };
  listen([f.amt, f.hpd, f.dpw, f.wpy, f.ot, f.old, f.rp, f.ra], calc);
  calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Pay", f.amt), field("Per", select(L.PAY_PERIODS, period, (x) => { period = x; calc(); }))),
    h("div.grid4", field("Hours a day", f.hpd), field("Days a week", f.dpw), field("Paid weeks a year", f.wpy), field("Overtime ×", f.ot)),
    h("p.small.muted", "Tip: take unpaid holidays off the weeks (e.g. 50 instead of 52). Figures are before tax and deductions."),
    res,
    card(h("h3", "Pay raise"), h("div.grid3", field("Current pay", f.old), field("Raise %", f.rp), field("…or raise amount", f.ra)), rres));
}

/* ===================================================================== vat */
export async function vat(ctx) {
  let rates = await ctx.saved.get("taxRates", []);
  let dir = ctx.pref("dir", "add"), inclusive = ctx.pref("incl", false);
  const amt = num({ value: ctx.pref("amt", "100"), "aria-label": "Amount" }), rate = num({ value: ctx.pref("rate", rates[0]?.rate ?? "20"), "aria-label": "Tax rate" });
  const quick = h("div.kvs"), rateChips = h("div.chips.wrap-chips"), linesEl = h("div.stack"), totals = h("div.stack");
  let lines = ctx.pref("lines", [{ name: "", price: "", qty: "1", rate: "" }]);
  const dl = h("datalist", { id: "lfx-rates" });
  const renderRates = () => {
    dl.replaceChildren(...rates.map((r) => h("option", { value: r.rate }, r.name)));
    rateChips.replaceChildren(...rates.map((r, i) => h("span.chip.lfx-rate", h("button", { type: "button", onclick: () => { rate.value = r.rate; calc(); } }, `${r.name} ${r.rate}%`),
      h("button", { type: "button", "aria-label": `Delete rate ${r.name}`, onclick: () => { rates.splice(i, 1); ctx.saved.set("taxRates", rates); renderRates(); } }, "×"))),
    rates.length ? null : h("span.small.muted", "No saved rates yet."));
  };
  const renderLines = () => linesEl.replaceChildren(...lines.map((l, i) => {
    const mk = (k, ph, make = num, attrs = {}) => make({ value: l[k], placeholder: ph, "aria-label": `${ph} ${i + 1}`, oninput: (e) => { l[k] = e.target.value; calc(); }, ...attrs });
    return h("div.lfx-tax-row", mk("name", "Item", input), mk("price", "Price"), mk("qty", "Qty"), mk("rate", "Rate %", num, { list: "lfx-rates" }), xBtn(`Remove line ${i + 1}`, () => { lines.splice(i, 1); renderLines(); calc(); }));
  }));
  let linesText = "";
  const calc = () => {
    ctx.setPref("amt", amt.value); ctx.setPref("rate", rate.value); ctx.setPref("dir", dir); ctx.setPref("lines", lines); ctx.setPref("incl", inclusive);
    const a = P(amt) || 0, r = P(rate) || 0;
    const q = dir === "add" ? L.addTax(a, r) : L.removeTax(a, r);
    quick.replaceChildren(kv("Before tax (net)", money(q.net), { big: dir === "remove" }), kv(`Tax at ${fmtN(r)}%`, money(q.tax)), kv("Including tax (gross)", money(q.gross), { big: dir === "add" }));
    const used = lines.filter((l) => parseNum(l.price) > 0);
    if (!used.length) { totals.replaceChildren(); linesText = ""; return; }
    const t = L.taxLines(used.map((l) => ({ price: parseNum(l.price), qty: parseNum(l.qty) || 1, rate: parseNum(l.rate) || 0 })), { inclusive });
    linesText = used.map((l) => `${l.name || "Item"} × ${parseNum(l.qty) || 1} @ ${money(parseNum(l.price))} (${parseNum(l.rate) || 0}%)`).join("\n") + `\nNet ${money(t.net)}\n` + t.byRate.map((x) => `Tax ${x.rate}%: ${money(x.tax)}`).join("\n") + `\nTotal ${money(t.gross)}`;
    totals.replaceChildren(kvList([kv("Net", money(t.net)), ...t.byRate.map((x) => kv(`Tax ${fmtN(x.rate)}% (on ${money(x.net)})`, money(x.tax))), kv("Total", money(t.gross), { big: true })]),
      resultRow(ctx, () => linesText, "Tax lines"));
  };
  const rname = input({ placeholder: "Name, e.g. Standard VAT", "aria-label": "Rate name" }), rval = num({ placeholder: "Rate %", "aria-label": "Rate percent", style: "max-width:110px" });
  amt.oninput = rate.oninput = calc;
  renderRates(); renderLines(); calc();
  return h("div.stack.narrow", dl,
    card(seg([["add", "Add tax"], ["remove", "Remove tax"]], dir, (x) => { dir = x; calc(); }, "Direction"),
      h("div.grid2", field(dir === "add" ? "Price before tax" : "Price including tax", amt), field("Tax rate %", rate)), rateChips, quick,
      resultRow(ctx, () => { const a = P(amt) || 0, r = P(rate) || 0, q = dir === "add" ? L.addTax(a, r) : L.removeTax(a, r); return `${money(q.net)} + ${fmtN(r)}% tax ${money(q.tax)} = ${money(q.gross)}`; }, "Tax")),
    card(h("h3", "Your saved rates"), h("p.small.muted", "Enter your own rates (no built-in tax tables, because rates change). They're saved on this device."),
      h("div.row.wrap", rname, rval, btn("add", "Save rate", () => { const v = P(rval); if (!Number.isFinite(v)) return toast("Enter a rate."); rates.push({ name: rname.value.trim() || `${v}%`, rate: v }); ctx.saved.set("taxRates", rates); rname.value = rval.value = ""; renderRates(); }, "ghost"))),
    card(h("h3", "Several items"), toggle("Prices already include tax", inclusive, (v) => { inclusive = v; calc(); }), linesEl,
      h("div.row.wrap", btn("add", "Add line", () => { lines.push({ name: "", price: "", qty: "1", rate: rate.value }); renderLines(); calc(); }, "ghost"),
        btn("delete", "Clear lines", () => { lines = [{ name: "", price: "", qty: "1", rate: "" }]; renderLines(); calc(); }, "ghost sm")), totals));
}

/* ================================================================= savings */
const barChart = (rows, val, lab, max = Math.max(1, ...rows.map(val))) => h("div.bars", rows.map((r) => h("div.bar-row", h("span.bar-l", lab(r)), h("div.bar", h("span.bar-c", { style: { width: (r.deposited / max) * 100 + "%" } }), h("span.bar-i", { style: { width: (Math.max(0, r.interest) / max) * 100 + "%" } })), h("span.bar-v", money(val(r))))));
export function savings(ctx) {
  let mode = ctx.pref("mode", "date");
  const inMonths = new Date(); inMonths.setFullYear(inMonths.getFullYear() + 3);
  const f = prefInputs(ctx, [["goal", "10000"], ["start", "1000"], ["rate", "4"], ["dep", "250"]]);
  const by = input({ type: "month", value: ctx.pref("by", `${inMonths.getFullYear()}-${String(inMonths.getMonth() + 1).padStart(2, "0")}`), "aria-label": "Target month" });
  const form = h("div.grid2"), res = h("div.stack");
  const renderForm = () => form.replaceChildren(field("Goal", f.goal), field("Saved already", f.start), field("Interest (% a year)", f.rate), mode === "date" ? field("Reach it by", by) : field("Monthly deposit", f.dep));
  const calc = () => {
    f.save(); ctx.setPref("by", by.value); ctx.setPref("mode", mode);
    const goal = P(f.goal), start = P(f.start) || 0, r = P(f.rate) || 0;
    if (!(goal > 0)) { res.replaceChildren(emptyNote("Enter a goal.")); return; }
    let monthly, months;
    if (mode === "date") {
      const [y, m] = by.value.split("-").map(Number), now = new Date();
      months = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth());
      if (!(months > 0)) { res.replaceChildren(emptyNote("Pick a month in the future.")); return; }
      if (months > 1200) { res.replaceChildren(emptyNote("Pick a month within the next 100 years.")); return; }
      monthly = L.monthlyNeeded(goal, start, r, months);
    } else {
      monthly = P(f.dep) || 0; months = L.monthsToGoal(goal, start, monthly, r);
      if (!Number.isFinite(months)) { res.replaceChildren(h("div.err", "At this rate you won't reach the goal within 100 years. Try a bigger deposit.")); return; }
    }
    const rows = L.savingsTable(start, monthly, r, months), end = rows[rows.length - 1] || { balance: start, deposited: start, interest: 0 };
    const when = new Date(); when.setMonth(when.getMonth() + months);
    const text = mode === "date" ? `Save ${money(monthly)} a month for ${months} months to reach ${money(goal)}.` : `${money(monthly)} a month reaches ${money(goal)} in ${months} months (${when.toLocaleDateString(undefined, { month: "long", year: "numeric" })}).`;
    res.replaceChildren(
      kvList([mode === "date" ? kv("Save each month", money(monthly), { big: true }) : kv("Time to goal", `${Math.floor(months / 12) ? Math.floor(months / 12) + " y " : ""}${months % 12} m`, { big: true }),
        kv("Goal reached", when.toLocaleDateString(undefined, { month: "long", year: "numeric" })), kv("You put in", money(end.deposited)), kv("Interest earned", money(end.interest)), kv("Final balance", money(end.balance))]),
      rows.length ? barChart(rows, (x) => x.balance, (x) => (x.month % 12 ? `${x.month}m` : `Y${x.month / 12}`)) : null,
      h("div.row.small.muted", h("span.legend.c"), "Deposits", h("span.legend.i"), "Interest"),
      resultRow(ctx, () => text, "Savings goal"),
      disclaimer("Assumes monthly compounding and a steady rate; real returns vary. An estimate, not financial advice."));
  };
  listen([f.goal, f.start, f.rate, f.dep, by], calc);
  renderForm(); calc();
  return h("div.stack.narrow", seg([["date", "By a date"], ["deposit", "With a monthly amount"]], mode, (x) => { mode = x; renderForm(); calc(); }, "Mode"), form, res);
}

/* ============================================================== retirement */
export function retirement(ctx) {
  let wmode = ctx.pref("wmode", "rate");
  const f = prefInputs(ctx, [["age", "35"], ["ret", "65"], ["sav", "50000"], ["mon", "500"], ["raise", "2"], ["pre", "6"], ["post", "4"], ["inf", "2.5"], ["wr", "4"], ["inc", "3000"], ["end", "95"]]);
  const res = h("div.stack"), wbox = h("div");
  const renderW = () => wbox.replaceChildren(wmode === "rate" ? field("Withdrawal rate (% a year)", f.wr) : field("Monthly income wanted (today's money)", f.inc));
  const calc = () => {
    f.save(); ctx.setPref("wmode", wmode);
    const age = P(f.age), ret = P(f.ret);
    if (!(age > 0 && ret > age)) { res.replaceChildren(emptyNote("Enter your age and a later retirement age.")); return; }
    if (ret > 120) { res.replaceChildren(emptyNote("Use a retirement age of 120 or less.")); return; }
    const r = L.retirement({ age, retireAge: ret, savings: P(f.sav) || 0, monthly: P(f.mon) || 0, raisePct: P(f.raise) || 0, returnPre: P(f.pre) || 0, returnPost: P(f.post) || 0, inflation: P(f.inf) || 0, withdrawPct: P(f.wr) || 4, income: wmode === "income" ? P(f.inc) || 0 : 0, endAge: Math.min(150, Math.max(ret + 1, P(f.end) || 95)) });
    const lasts = Number.isFinite(r.lastsYears) ? `until about age ${fmtN(ret + r.lastsYears, { max: 0 })} (${fmtN(r.lastsYears, { max: 1 })} years)` : `past age ${fmtN(Math.min(150, Math.max(ret + 1, P(f.end) || 95)))}`;
    res.replaceChildren(
      kvList([kv(`Savings at ${ret}`, money(r.atRetire), { big: true }), kv("In today's money", money(r.realAtRetire)),
        kv(`Income at ${fmtN(P(f.wr) || 4)}% withdrawal`, `${money(r.sustainableMonthly)}/month (${money(r.sustainableReal)} today)`),
        kv(wmode === "income" ? `Spending ${money(P(f.inc) || 0)}/month (today's money), savings last` : "At that withdrawal, savings last", lasts, { big: true })]),
      h("details", h("summary", "Year by year"), table([["Age", "Balance", "Today's money", ""], ...r.rows.map((x) => [String(x.age), money(x.balance), money(x.real), x.phase === "save" ? "saving" : "spending"])])),
      resultRow(ctx, () => `Retire at ${ret} with about ${money(r.atRetire)} (${money(r.realAtRetire)} in today's money); money lasts ${lasts}.`, "Retirement"),
      disclaimer("A rough estimate with steady returns and inflation; markets, fees, taxes and pensions change the picture. Not financial advice: for decisions, talk to a qualified adviser."));
  };
  listen(Object.values(f).filter((x) => x instanceof HTMLElement), calc);
  renderW(); calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Your age", f.age), field("Retire at", f.ret), field("Saved so far", f.sav), field("Monthly contribution", f.mon),
      field("Contribution rise (% a year)", f.raise), field("Inflation (% a year)", f.inf), field("Return before retiring (%)", f.pre), field("Return after retiring (%)", f.post), field("Plan until age", f.end)),
    seg([["rate", "Withdrawal rate"], ["income", "Income I want"]], wmode, (x) => { wmode = x; renderW(); calc(); }, "Spending"), wbox, res);
}

/* =============================================================== inflation */
export function inflation(ctx) {
  const f = prefInputs(ctx, [["amt", "100"], ["rate", "3"], ["years", "10"]]);
  const res = h("div.stack");
  const calc = () => {
    f.save();
    const a = P(f.amt), r = P(f.rate), y = Math.min(200, P(f.years));
    if (!(a > 0 && Number.isFinite(r) && r > -100 && y >= 0)) { res.replaceChildren(emptyNote("Enter an amount, a rate above −100% and a number of years.")); return; }
    const fut = L.inflateFuture(a, r, y), pp = L.purchasingPower(r, y), dbl = r > 0 ? L.doublingYears(r) : null;
    const step = y > 40 ? 5 : 1, rows = [];
    for (let i = 0; i <= y; i += step) rows.push([String(i), money(L.inflateFuture(a, r, i)), money(a * L.purchasingPower(r, i))]);
    res.replaceChildren(
      kvList([kv(`${money(a)} today will cost in ${y} years`, money(fut), { big: true }),
        kv(`${money(a)} from ${y} years ago is worth today`, money(fut)),
        kv(`${money(a)} kept as cash will buy in ${y} years`, `${money(a * pp)} worth (−${pct((1 - pp) * 100)})`),
        dbl ? kv("Prices double in", `${fmtN(dbl.exact, { max: 1 })} years (rule of 72: ${fmtN(dbl.rule72, { max: 1 })})`) : null].filter(Boolean)),
      h("details", h("summary", "Year by year"), table([["Year", "Cost of the same things", "What the cash buys"], ...rows])),
      resultRow(ctx, () => `At ${r}% inflation, ${money(a)} today ≈ ${money(fut)} in ${y} years.`, "Inflation"),
      disclaimer("Uses the steady average rate you enter, not official price data; real inflation changes year to year."));
  };
  listen([f.amt, f.rate, f.years], calc);
  calc();
  return h("div.stack.narrow", h("div.grid3", field("Amount", f.amt), field("Average inflation (% a year)", f.rate), field("Years", f.years)), res);
}

/* ===================================================================== GPA */
export async function gpa(ctx) {
  let scale = ctx.pref("scale", "plusminus");
  let cutoffs = { ...L.DEFAULT_CUTOFFS, ...ctx.pref("cutoffs", {}) };
  let courses = ctx.pref("courses", [{ name: "English", credits: "3", grade: "A-", level: "regular" }, { name: "Maths", credits: "4", grade: "B+", level: "regular" }, { name: "Biology", credits: "3", grade: "92", level: "honors" }]);
  let sems = await ctx.saved.get("gpaSemesters", []);
  const prevG = num({ value: ctx.pref("pg", ""), placeholder: "e.g. 3.4", "aria-label": "Previous GPA" }), prevC = num({ value: ctx.pref("pc", ""), placeholder: "e.g. 30", "aria-label": "Previous credits" });
  const rows = h("div.stack"), res = h("div.stack"), semList = h("div.list");
  const dl = h("datalist", { id: "lfx-letters" }, L.LETTERS.map((l) => h("option", { value: l })));
  const save = () => { ctx.setPref("courses", courses); ctx.setPref("scale", scale); ctx.setPref("pg", prevG.value); ctx.setPref("pc", prevC.value); };
  const renderRows = () => rows.replaceChildren(...courses.map((c, i) => h("div.lfx-gpa-row",
    input({ value: c.name, placeholder: "Course", "aria-label": `Course ${i + 1}`, oninput: (e) => { c.name = e.target.value; calc(); } }),
    num({ value: c.credits, placeholder: "Credits", "aria-label": `Credits ${i + 1}`, oninput: (e) => { c.credits = e.target.value; calc(); } }),
    input({ value: c.grade, placeholder: "A- or 91", list: "lfx-letters", "aria-label": `Grade ${i + 1}`, oninput: (e) => { c.grade = e.target.value.trim(); calc(); } }),
    select([["regular", "Regular"], ["honors", "Honors +0.5"], ["ap", "Advanced / college-level +1"]], c.level || "regular", (x) => { c.level = x; calc(); }, { "aria-label": `Level ${i + 1}` }),
    xBtn(`Remove course ${i + 1}`, () => { courses.splice(i, 1); renderRows(); calc(); }))));
  let cur = null;
  const calc = () => {
    save();
    cur = L.gpa(courses.map((c) => ({ ...c, credits: parseNum(c.credits) })), scale, cutoffs);
    if (!cur.credits) { res.replaceChildren(emptyNote("Add courses with credits and grades (a letter like B+ or a percentage).")); return; }
    const pg = P(prevG), pc = P(prevC);
    const cum = pg >= 0 && pc > 0 ? L.cumulativeGpa(pg, pc, cur) : NaN;
    const all = sems.reduce((a, s) => ({ credits: a.credits + s.credits, points: a.points + s.points }), { credits: 0, points: 0 });
    res.replaceChildren(kvList([kv("Term GPA", fmtN(cur.gpa, { min: 2, max: 2 }), { big: true }),
      courses.some((c) => c.level && c.level !== "regular") ? kv("Weighted GPA", fmtN(cur.weighted, { min: 2, max: 2 })) : null,
      kv("Credits", fmtN(cur.credits)),
      Number.isFinite(cum) ? kv(`Cumulative (with ${fmtN(pc)} earlier credits)`, fmtN(cum, { min: 2, max: 2 }), { big: true }) : null,
      sems.length ? kv(`Saved terms + this term (${sems.length + 1})`, fmtN((all.points + cur.points) / (all.credits + cur.credits), { min: 2, max: 2 })) : null].filter(Boolean)),
      resultRow(ctx, () => `GPA ${fmtN(cur.gpa, { min: 2, max: 2 })} over ${cur.credits} credits${Number.isFinite(cum) ? `, cumulative ${fmtN(cum, { min: 2, max: 2 })}` : ""}`, "GPA"));
  };
  const renderSems = () => semList.replaceChildren(...(sems.length ? sems.map((s, i) => h("div.item", h("div.meta", h("div.title", s.name), h("div.sub", `GPA ${fmtN(s.points / s.credits, { min: 2, max: 2 })} · ${fmtN(s.credits)} credits`)),
    btn("upload", "Load", () => { courses = s.courses.map((c) => ({ ...c })); renderRows(); calc(); }, "ghost sm"),
    xBtn(`Delete ${s.name}`, () => { sems.splice(i, 1); ctx.saved.set("gpaSemesters", sems); renderSems(); calc(); })))
    : [emptyNote("Save each term to keep a running cumulative GPA on this device.")]));
  const semName = input({ placeholder: "Term name, e.g. Fall 2026", "aria-label": "Term name" });
  const cutEl = h("div.lfx-cut", L.LETTERS.filter((l) => l !== "F").map((l) => field(l + " from", num({ value: String(cutoffs[l]), "aria-label": `${l} cutoff`, oninput: (e) => { const v = parseNum(e.target.value); if (Number.isFinite(v)) { cutoffs[l] = v; ctx.setPref("cutoffs", cutoffs); calc(); } } }))));
  prevG.oninput = prevC.oninput = calc;
  renderRows(); renderSems(); calc();
  return h("div.stack.narrow", dl,
    field("Scale", select(Object.entries(L.GPA_SCALES).map(([k, s]) => [k, s.name]), scale, (x) => { scale = x; calc(); })),
    rows, h("div.row.wrap", btn("add", "Add course", () => { courses.push({ name: "", credits: "3", grade: "", level: "regular" }); renderRows(); calc(); }, "ghost")),
    h("div.grid2", field("Earlier GPA (optional)", prevG), field("Earlier credits", prevC)), res,
    card(h("h3", "Saved terms"), h("div.row.wrap", semName, btn("add", "Save this term", () => { if (!cur?.credits) return toast("Add courses first."); sems.push({ name: semName.value.trim() || `Term ${sems.length + 1}`, credits: cur.credits, points: cur.points, courses: courses.map((c) => ({ ...c })) }); ctx.saved.set("gpaSemesters", sems); semName.value = ""; renderSems(); calc(); toast("Term saved"); }, "ghost")), semList),
    h("details.card", h("summary", "Percentage → letter cut-offs"), cutEl, btn("sort", "Reset to defaults", () => { cutoffs = { ...L.DEFAULT_CUTOFFS }; ctx.setPref("cutoffs", {}); cutEl.querySelectorAll("input").forEach((inp, i) => { inp.value = cutoffs[L.LETTERS[i]]; }); calc(); }, "ghost sm")));
}

/* =================================================================== grade */
export function grade(ctx) {
  let mode = ctx.pref("mode", "weighted");
  let cats = ctx.pref("cats", [{ name: "Homework", weight: "20", score: "92" }, { name: "Quizzes", weight: "20", score: "85" }, { name: "Midterm", weight: "25", score: "78" }, { name: "Final exam", weight: "35", score: "" }]);
  let pts = ctx.pref("pts", [{ name: "Test 1", got: "42", of: "50" }, { name: "Project", got: "88", of: "100" }]);
  const target = num({ value: ctx.pref("target", "90"), "aria-label": "Target grade" }), fw = num({ value: ctx.pref("fw", "35"), "aria-label": "Final exam weight" });
  const rows = h("div.stack"), res = h("div.stack"), fin = h("div.kvs");
  let current = NaN;
  const cut = { ...L.DEFAULT_CUTOFFS, ...prefs.get("gpa.cutoffs", {}) }; // shared with the GPA calculator
  const letter = (x) => L.letterFor(x, cut);
  const renderRows = () => rows.replaceChildren(...(mode === "weighted" ? cats : pts).map((c, i, arr) => {
    const keys = mode === "weighted" ? [["name", "Category", input], ["weight", "Weight %", num], ["score", "Score %", num]] : [["name", "Item", input], ["got", "Points", num], ["of", "Out of", num]];
    return h("div.lfx-grade-row", ...keys.map(([k, ph, mk]) => mk({ value: c[k], placeholder: ph, "aria-label": `${ph} ${i + 1}`, oninput: (e) => { c[k] = e.target.value; calc(); } })), xBtn(`Remove row ${i + 1}`, () => { arr.splice(i, 1); renderRows(); calc(); }));
  }));
  const calc = () => {
    ctx.setPref("cats", cats); ctx.setPref("pts", pts); ctx.setPref("mode", mode); ctx.setPref("target", target.value); ctx.setPref("fw", fw.value);
    let w = 0;
    if (mode === "weighted") { const r = L.weightedGrade(cats.map((c) => ({ weight: parseNum(c.weight), score: parseNum(c.score) }))); current = r.grade; w = r.weight; }
    else { const got = pts.reduce((a, p) => a + (parseNum(p.got) || 0), 0), of = pts.reduce((a, p) => a + (parseNum(p.of) || 0), 0); current = of ? (got / of) * 100 : NaN; w = of; }
    const totalW = mode === "weighted" ? cats.reduce((a, c) => a + (parseNum(c.weight) || 0), 0) : 100;
    res.replaceChildren(Number.isFinite(current) ? kvList([kv("Current grade", `${pct(current, 2)} · ${letter(current)}`, { big: true }),
      mode === "weighted" ? kv("Weight graded so far", `${fmtN(w)}% of ${fmtN(totalW)}%`) : kv("Points", `${fmtN(pts.reduce((a, p) => a + (parseNum(p.got) || 0), 0))} / ${fmtN(w)}`)]) : emptyNote("Fill in some scores."),
      mode === "weighted" && Math.abs(totalW - 100) > 0.01 ? h("p.warn-text.small", `Weights add up to ${fmtN(totalW)}%, not 100%. Scores are averaged over the weights you entered.`) : null,
      Number.isFinite(current) ? resultRow(ctx, () => `Current grade ${pct(current, 2)} (${letter(current)})`, "Grade") : null);
    const tg = P(target), f = P(fw);
    if (Number.isFinite(current) && tg >= 0 && f > 0 && f < 100) {
      const need = L.neededOnFinal(current, f, tg);
      fin.replaceChildren(kv(`You need on the final for ${fmtN(tg)}%`, pct(need, 1), { big: true }),
        h("p.small " + (need > 100 ? "warn-text" : need <= 0 ? "good" : "muted"), need > 100 ? "That's over 100%, so this target isn't reachable with the final alone." : need <= 0 ? "You've already secured this grade (as long as you sit the final)." : "Assumes your other scores stay the same."));
    } else fin.replaceChildren(emptyNote("Enter a target and the final's weight."));
  };
  target.oninput = fw.oninput = calc;
  renderRows(); calc();
  return h("div.stack.narrow",
    seg([["weighted", "Weighted categories"], ["points", "Points"]], mode, (x) => { mode = x; renderRows(); calc(); }, "Mode"),
    rows, btn("add", "Add row", () => { (mode === "weighted" ? cats : pts).push(mode === "weighted" ? { name: "", weight: "", score: "" } : { name: "", got: "", of: "" }); renderRows(); calc(); }, "ghost"),
    res, card(h("h3", "What do I need on the final?"), h("div.grid2", field("Target grade %", target), field("Final exam weight %", fw)), fin),
    h("p.small.muted", "Letters use the common US scale (A 93+, A− 90+, B+ 87+…) unless you've changed the cut-offs in the GPA calculator."));
}

/* ================================================================ timecard */
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function timecard(ctx) {
  const blank = () => DAYS.map((d, i) => ({ in1: i < 5 ? "9:00" : "", out1: i < 5 ? "17:30" : "", in2: "", out2: "", brk: i < 5 ? "30" : "" }));
  let days = ctx.pref("days", blank()), two = ctx.pref("two", false);
  const f = prefInputs(ctx, [["dot", ""], ["wot", "40"], ["rate", "20"], ["mult", "1.5"]]);
  const grid = h("div.lfx-tc"), res = h("div.stack");
  let last = null;
  const renderGrid = () => grid.replaceChildren(
    h("div.lfx-tc-row.lfx-tc-head.small.muted" + (two ? ".two" : ""), h("span", "Day"), h("span", "In"), h("span", "Out"), two ? h("span", "In") : null, two ? h("span", "Out") : null, h("span", "Break (min)"), h("span", "Hours")),
    ...days.map((d, i) => {
      const mk = (k, ph) => input({ value: d[k], placeholder: ph, inputmode: k === "brk" ? "numeric" : "text", "aria-label": `${DAYS[i]} ${ph}`, oninput: (e) => { d[k] = e.target.value; calc(); } });
      return h("div.lfx-tc-row" + (two ? ".two" : ""), h("b", DAYS[i]), mk("in1", "in"), mk("out1", "out"), two ? mk("in2", "in 2") : null, two ? mk("out2", "out 2") : null, mk("brk", "break"), h("span.mono.lfx-tc-h", { dataset: { i } }, "—"));
    }));
  const calc = () => {
    ctx.setPref("days", days); ctx.setPref("two", two); f.save();
    const r = L.timecard(days.map((d) => ({ periods: [[d.in1, d.out1], ...(two ? [[d.in2, d.out2]] : [])], breakMin: parseNum(d.brk) || 0 })),
      { dailyOT: P(f.dot) || 0, weeklyOT: P(f.wot) || 0, rate: P(f.rate) || 0, otMult: P(f.mult) || 1.5 });
    last = r;
    grid.querySelectorAll(".lfx-tc-h").forEach((el) => { const m = r.perDay[+el.dataset.i]; el.textContent = m ? `${L.hmm(m)}` : "—"; el.title = m ? `${fmtN(m / 60, { max: 2 })} h` : ""; });
    const bad = days.some((d) => (d.in1 && !Number.isFinite(L.parseClock(d.in1))) || (d.out1 && !Number.isFinite(L.parseClock(d.out1))));
    res.replaceChildren(bad ? h("p.warn-text.small", "Some times couldn't be read. Use 9:00, 0930 or 5:30 pm.") : null,
      kvList([kv("Total", `${L.hmm(r.total)} (${fmtN(r.total / 60, { max: 2 })} h)`, { big: true }), kv("Regular", `${L.hmm(r.regular)} (${fmtN(r.regular / 60, { max: 2 })} h)`),
        kv("Overtime", `${L.hmm(r.ot)} (${fmtN(r.ot / 60, { max: 2 })} h)`), P(f.rate) > 0 ? kv("Pay (before tax)", money(r.pay), { big: true }) : null].filter(Boolean)),
      h("div.row.wrap", copyBtn(() => csv("\t"), "Copy for spreadsheet"), btn("download", "CSV", () => downloadBlob(new Blob([csv(",")], { type: "text/csv" }), "timecard.csv"), "ghost sm"),
        saveBtn(ctx, () => `Week: ${L.hmm(r.total)} (${fmtN(r.total / 60, { max: 2 })} h), overtime ${fmtN(r.ot / 60, { max: 2 })} h${P(f.rate) > 0 ? `, pay ${money(r.pay)}` : ""}`, "Time card")));
  };
  const csv = (sep) => [["Day", "In", "Out", ...(two ? ["In 2", "Out 2"] : []), "Break min", "Hours"], ...days.map((d, i) => [DAYS[i], d.in1, d.out1, ...(two ? [d.in2, d.out2] : []), d.brk, fmtN(last.perDay[i] / 60, { max: 2 })]), ["Total", "", "", ...(two ? ["", ""] : []), "", fmtN(last.total / 60, { max: 2 })]].map((r) => r.join(sep)).join("\n");
  listen([f.dot, f.wot, f.rate, f.mult], calc);
  renderGrid(); calc();
  return h("div.stack",
    h("div.row.wrap", toggle("Two work periods a day", two, (v) => { two = v; renderGrid(); calc(); }), btn("delete", "Clear week", () => { days = DAYS.map(() => ({ in1: "", out1: "", in2: "", out2: "", brk: "" })); renderGrid(); calc(); }, "ghost sm")),
    h("div.table-wrap", grid),
    h("div.grid4", field("Overtime after (h/day)", f.dot), field("Overtime after (h/week)", f.wot), field("Hourly rate", f.rate), field("Overtime ×", f.mult)),
    res, h("p.small.muted", "Shifts past midnight are handled (e.g. 22:00 → 6:00). Leave a threshold empty to switch that overtime rule off."));
}

/* ================================================================== scaler */
export function scaler(ctx) {
  let mode = ctx.pref("mode", "servings"), metric = ctx.pref("metric", false);
  const src = textarea({ rows: 10, "aria-label": "Ingredients" });
  src.value = ctx.pref("src", "2 1/4 cups flour\n1 tsp baking soda\n½ tsp salt\n1 cup butter, softened\n3/4 cup sugar\n2 eggs\n1-2 tbsp milk\n2 cups chocolate chips\nBake at 375°F for 10 minutes") || "";
  const factor = num({ value: ctx.pref("factor", "2"), "aria-label": "Scale factor", style: "max-width:100px" });
  const from = num({ value: ctx.pref("from", "4"), "aria-label": "Original servings", style: "max-width:90px" }), to = num({ value: ctx.pref("to", "6"), "aria-label": "New servings", style: "max-width:90px" });
  const out = textarea({ rows: 10, readonly: true, "aria-label": "Scaled ingredients" });
  const ctl = h("div.row.wrap"), info = h("div.small.muted");
  const renderCtl = () => ctl.replaceChildren(...(mode === "servings" ? [h("span", "Serves"), from, h("span", "→"), to] : [h("span", "Multiply by"), factor,
    ...[0.5, 1.5, 2, 3].map((x) => h("button.chip", { type: "button", onclick: () => { factor.value = String(x); run(); } }, `×${x}`))]));
  const run = () => {
    ["src", "factor", "from", "to"].forEach((k) => ctx.setPref(k, ({ src, factor, from, to })[k].value)); ctx.setPref("mode", mode); ctx.setPref("metric", metric);
    const k = mode === "servings" ? P(to) / P(from) : P(factor);
    if (!(k > 0) || !Number.isFinite(k)) { out.value = ""; info.textContent = "Enter a scale."; return; }
    if (k > 1000) { out.value = ""; info.textContent = "Scale by at most ×1000."; return; }
    info.textContent = `Scale ×${fmtN(k, { max: 3 })}`;
    out.value = L.scaleRecipe(src.value, k, { metric });
  };
  listen([src, factor, from, to], run);
  renderCtl(); run();
  return h("div.stack",
    h("div.row.wrap", seg([["servings", "By servings"], ["factor", "By factor"]], mode, (x) => { mode = x; renderCtl(); run(); }, "Scale by"), toggle("Convert US units to metric", metric, (v) => { metric = v; run(); })),
    ctl, info, h("div.grid2", field("Ingredients (one per line)", src), field("Scaled", out)),
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"), saveBtn(ctx, () => out.value, () => info.textContent)),
    h("p.small.muted", "Understands 2, 1.5, 1/2, 1 1/2, ½ and ranges like 1-2. Eggs and pinches are scaled too: round sensibly. Metric conversion turns cups and spoons into ml (by volume) and oz/lb into grams."));
}

/* ================================================================= cooking */
export function cooking(ctx) {
  const s = ctx.pref("s", { from: "cup", to: "g", ing: "flour" });
  const amt = num({ value: ctx.pref("amt", "1"), "aria-label": "Amount", style: "max-width:110px" });
  const res = h("div.lfx-cook-res"), quick = h("div.kvs");
  const unitOpts = [{ group: "Volume", items: Object.entries(L.COOK_VOL).map(([k, [n]]) => [k, n]) }, { group: "Weight", items: Object.entries(L.COOK_WT).map(([k, [n]]) => [k, n]) }];
  const ingOpts = Object.entries(L.DENSITY).map(([k, [n]]) => [k, n]);
  const unitName = (k) => (L.COOK_VOL[k] || L.COOK_WT[k])[0];
  const fromSel = select(unitOpts, s.from, (x) => { s.from = x; calc(); }, { style: "max-width:170px", "aria-label": "From" });
  const toSel = select(unitOpts, s.to, (x) => { s.to = x; calc(); }, { style: "max-width:170px", "aria-label": "To" });
  const calc = () => {
    ctx.setPref("s", s); ctx.setPref("amt", amt.value);
    const v = L.cookConvert(P(amt), s.from, s.to, s.ing);
    res.textContent = Number.isFinite(v) ? `${amt.value} ${unitName(s.from)} = ${fmtN(v, { max: v < 10 ? 2 : 1 })} ${unitName(s.to)}` : "Enter an amount.";
    if (!L.DENSITY[s.ing]) s.ing = "water";
    const g = L.DENSITY[s.ing][1];
    quick.replaceChildren(kv(`1 cup (US) of ${L.DENSITY[s.ing][0].toLowerCase()}`, `${fmtN(g)} g`), kv("1 tablespoon", `${fmtN(g / 16, { max: 1 })} g`), kv("1 teaspoon", `${fmtN(g / 48, { max: 1 })} g`), kv("100 g", `${fmtN(100 / g, { max: 2 })} cups`));
  };
  amt.oninput = calc;
  // pan sizes
  const pv = ctx.pref("pan", { a: "round", a1: "20", a2: "", b: "square", b1: "23", b2: "" });
  const panRes = h("div.kvs");
  const panSide = (k) => { const w1 = num({ value: pv[k + "1"], "aria-label": `Pan ${k} size`, oninput: (e) => { pv[k + "1"] = e.target.value; panCalc(); } }), w2 = num({ value: pv[k + "2"], placeholder: "length", "aria-label": `Pan ${k} length`, oninput: (e) => { pv[k + "2"] = e.target.value; panCalc(); } });
    const box = h("div.row");
    const draw = () => { box.replaceChildren(select([["round", "Round"], ["square", "Square"], ["rect", "Rectangle"]], pv[k], (x) => { pv[k] = x; draw(); panCalc(); }, { style: "max-width:130px", "aria-label": `Pan ${k === "a" ? "in the recipe" : "you have"}: shape` }), w1, pv[k] === "rect" ? w2 : null); };
    draw(); return box; };
  const panCalc = () => {
    ctx.setPref("pan", pv);
    const A = L.panArea({ shape: pv.a, a: parseNum(pv.a1), b: parseNum(pv.a2) }), B = L.panArea({ shape: pv.b, a: parseNum(pv.b1), b: parseNum(pv.b2) });
    panRes.replaceChildren(...(A > 0 && B > 0 ? [kv("Multiply the recipe by", fmtN(B / A, { max: 2 }), { big: true }), h("p.small.muted", B / A > 1.2 ? "A bigger pan: also expect a slightly longer bake if it's deeper." : B / A < 0.8 ? "A smaller pan: check for doneness early." : "About the same size.")] : [emptyNote("Enter both pans' sizes (diameter or side, same unit).")]));
  };
  calc(); panCalc();
  return h("div.stack.narrow",
    card(h("h3", "Cups ⇄ grams"), field("Ingredient", select(ingOpts, s.ing, (x) => { s.ing = x; calc(); })),
      h("div.row.wrap", amt, fromSel, h("span", "→"), toSel,
        h("button.icon-btn.sm", { type: "button", "aria-label": "Swap units", title: "Swap units", html: icon("sort"), onclick: () => { [s.from, s.to] = [s.to, s.from]; fromSel.value = s.from; toSel.value = s.to; calc(); } })),
      res, quick, h("p.small.muted", "Weights are typical values for spooned-and-levelled cups; flour scooped from the bag weighs more.")),
    card(h("h3", "Oven temperatures"), table([["Gas mark", "°C", "°C fan", "°F"], ...L.OVEN.map(([g, c, f]) => [String(g), String(c), String(c - 20), String(f)])])),
    card(h("h3", "Pan size swap"), field("Recipe's pan", panSide("a")), field("Your pan", panSide("b")), panRes),
    h("details.card", h("summary", "Handy substitutions"), h("ul.lfx-subs", [
      ["Buttermilk, 1 cup", "1 tbsp lemon juice or vinegar + milk to 1 cup; wait 5 minutes"], ["Self-raising flour, 1 cup", "1 cup plain flour + 1½ tsp baking powder + ¼ tsp salt"],
      ["1 egg (baking)", "1 tbsp ground flax + 3 tbsp water, rested 5 min; or ¼ cup apple sauce"], ["Baking powder, 1 tsp", "¼ tsp baking soda + ½ tsp cream of tartar"],
      ["Brown sugar, 1 cup", "1 cup white sugar + 1 tbsp molasses"], ["Cake flour, 1 cup", "1 cup minus 2 tbsp plain flour + 2 tbsp cornstarch"],
      ["Butter, 1 cup", "⅞ cup (200 ml) vegetable oil, for most cakes and muffins"], ["Sour cream, 1 cup", "1 cup plain Greek yogurt"],
      ["Fresh herbs, 1 tbsp", "1 tsp dried herbs"], ["Garlic, 1 clove", "⅛ tsp garlic powder"]].map(([a, b]) => h("li", h("b", a), " → ", b)))));
}
