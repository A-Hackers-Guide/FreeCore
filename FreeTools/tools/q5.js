// FreeTools round 5: feels-like temperature, video/audio bitrate and size, print
// size & DPI, weighted average & percent error, loan comparison with true APR,
// JSON path query, calendar event (.ics) maker, speed reader, password strength
// checker and speed / distance / time. Logic lives in lib/q5.js (unit-tested).
import { h, debounce, downloadBlob, settings, toast } from "../../core/core.js";
import * as Q from "../lib/q5.js";
import { offThread, superseded } from "../lib/guard.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, money, parseNum, copyBtn, shareRow, card, emptyNote, errorBox, select, range, table, disclaimer } from "../ui.js";

const pn = (el) => parseNum(el.value);
const ok = (x) => Number.isFinite(x);
const keep = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };
const imperial = () => settings.get("units") === "imperial";
const bytesText = (b) => {
  if (!ok(b) || b < 0) return "—";
  const u = ["bytes", "KB", "MB", "GB", "TB", "PB"];
  let i = 0; while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
  return `${fmtN(b, { max: i ? 2 : 0 })} ${u[i]}`;
};

/* ============================================================ feels like */
export function feelslike(ctx) {
  let unit = ctx.pref("unit", imperial() ? "f" : "c");
  const temp = num({ value: "30", "aria-label": "Air temperature" }), rh = num({ value: "60", "aria-label": "Relative humidity, percent" }), wind = num({ value: "10", "aria-label": "Wind speed" });
  keep(ctx, { t: temp, rh, w: wind });
  const tLabel = h("span"), wLabel = h("span");
  const out = kvList([]), err = errorBox();
  const run = () => {
    tLabel.textContent = unit === "f" ? "Temperature (°F)" : "Temperature (°C)";
    wLabel.textContent = unit === "f" ? "Wind (mph)" : "Wind (km/h)";
    const t = pn(temp), r = pn(rh), w = wind.value.trim() ? pn(wind) : 0;
    if (!ok(t)) { err.show(temp.value.trim() ? "Type the temperature as a number." : ""); out.replaceChildren(); return; }
    if (ok(r) && (r < 0 || r > 100)) { err.show("Humidity is a percentage from 0 to 100."); out.replaceChildren(); return; }
    if (!ok(w) || w < 0) { err.show("Wind speed can't be negative."); out.replaceChildren(); return; }
    if ((unit === "f" ? Q.fToC(t) : t) < -90 || (unit === "f" ? Q.fToC(t) : t) > 60) { err.show("That's outside temperatures measured on Earth (−90 to 60 °C)."); out.replaceChildren(); return; }
    err.show("");
    const tempC = unit === "f" ? Q.fToC(t) : t, windKmh = unit === "f" ? w * 1.609344 : w;
    const f = Q.feelsLike({ tempC, rh: ok(r) ? r : NaN, windKmh });
    const show = (c) => (ok(c) ? (unit === "f" ? `${fmtN(Q.cToF(c), { max: 1 })} °F` : `${fmtN(c, { max: 1 })} °C`) : "—");
    out.replaceChildren(
      kv("Feels like", show(f.feelsC), { big: true }),
      kv("Based on", f.kind === "air" ? "Air temperature (no wind chill or heat index applies)" : f.kind === "wind chill" ? "Wind chill" : "Heat index"),
      ok(r) && ok(f.dewC) ? kv("Dew point", show(f.dewC)) : null,
      f.comfort ? kv("How the air feels", f.comfort) : null,
      f.risk ? kv("Warning", f.risk) : null);
  };
  for (const el of [temp, rh, wind]) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack",
    seg([["c", "°C, km/h"], ["f", "°F, mph"]], unit, (v) => {
      const t = pn(temp), w = pn(wind);
      if (ok(t)) temp.value = fmtN(v === "f" ? Q.cToF(t) : Q.fToC(t), { max: 1 }).replace(/,/g, "");
      if (ok(w)) wind.value = fmtN(v === "f" ? w / 1.609344 : w * 1.609344, { max: 1 }).replace(/,/g, "");
      unit = v; ctx.setPref("unit", v); ctx.setPref("t", temp.value); ctx.setPref("w", wind.value); run();
    }, "Units"),
    h("div.grid2", h("label.field", tLabel, temp), field("Humidity (%)", rh, "Leave empty if you don't know"), h("label.field", wLabel, wind)),
    err, out,
    disclaimer("Heat index and wind chill use the US National Weather Service formulas. Sun, shade and activity change how it really feels."));
}

/* ======================================================== bitrate & size */
export function bitrate(ctx) {
  let mode = ctx.pref("mode", "size");
  const vk = num({ value: "5000", "aria-label": "Video bitrate in kbps" }), ak = num({ value: "128", "aria-label": "Audio bitrate in kbps" });
  const hh = num({ value: "0", "aria-label": "Hours", inputmode: "numeric" }), mm = num({ value: "10", "aria-label": "Minutes", inputmode: "numeric" }), ss = num({ value: "0", "aria-label": "Seconds", inputmode: "numeric" });
  const target = num({ value: "500", "aria-label": "Target file size" }), store = num({ value: "64", "aria-label": "Storage space" });
  const tUnit = select([["MB", "MB"], ["GB", "GB"]], ctx.pref("tu", "MB"), (v) => { ctx.setPref("tu", v); run(); }, { "aria-label": "Size unit" });
  const sUnit = select([["GB", "GB"], ["TB", "TB"], ["MB", "MB"]], ctx.pref("su", "GB"), (v) => { ctx.setPref("su", v); run(); }, { "aria-label": "Storage unit" });
  keep(ctx, { vk, ak, hh, mm, ss, target, store });
  const out = kvList([]), err = errorBox(), body = h("div.stack");
  const mult = { MB: 1e6, GB: 1e9, TB: 1e12 };
  const dur = () => { const a = [hh, mm, ss].map((e) => (e.value.trim() ? pn(e) : 0)); return a.every((x) => ok(x) && x >= 0) ? a[0] * 3600 + a[1] * 60 + a[2] : NaN; };
  const durRow = h("div.field", h("span", "Length"), h("div.row.q5-hms", hh, h("span.muted", "h"), mm, h("span.muted", "min"), ss, h("span.muted", "s")));
  const layout = () => body.replaceChildren(...(mode === "size" ? [h("div.grid2", field("Video bitrate (kbps)", vk, "1000 kbps = 1 Mbps"), field("Audio bitrate (kbps)", ak, "0 for none")), durRow]
    : mode === "rate" ? [h("div.grid2", field("Target size", h("div.row.q5-unit", target, tUnit)), field("Audio bitrate (kbps)", ak)), durRow]
      : [h("div.grid2", field("Storage space", h("div.row.q5-unit", store, sUnit)), field("Total bitrate (kbps)", vk, "Video + audio"))]));
  const run = () => {
    const d = dur(), v = pn(vk), a = ak.value.trim() ? pn(ak) : 0;
    out.replaceChildren(); err.show("");
    if (mode === "size") {
      if (!ok(v) || v < 0 || !ok(a) || a < 0) return err.show("Bitrates are positive numbers in kbps.");
      if (!ok(d) || d <= 0) return err.show("Enter the length.");
      const b = Q.mediaSize(v + a, d);
      out.append(kv("File size", bytesText(b), { big: true }), kv("In binary units", `${fmtN(b / 2 ** 20, { max: 1 })} MiB · ${fmtN(b / 2 ** 30, { max: 2 })} GiB`), kv("Per minute", bytesText(b / (d / 60))));
    } else if (mode === "rate") {
      const t = pn(target) * mult[tUnit.value];
      if (!ok(t) || t <= 0) return err.show("Enter the size you want the file to be.");
      if (!ok(d) || d <= 0) return err.show("Enter the length.");
      const r = Q.videoBitrateFor(t, d, ok(a) ? a : 0);
      if (!(r > 0)) return err.show("Too small: the audio alone needs more than that. Lower the audio bitrate or allow a bigger file.");
      out.append(kv("Video bitrate", `${fmtN(r, { max: 0 })} kbps`, { big: true }), kv("In Mbps", fmtN(r / 1000, { max: 2 })), kv("Allowance", "2% kept for the container (headers and indexes)"));
    } else {
      const s = pn(store) * mult[sUnit.value];
      if (!ok(s) || s <= 0) return err.show("Enter the storage space.");
      if (!ok(v) || v <= 0) return err.show("Enter the bitrate.");
      const sec = Q.durationFor(s, v);
      out.append(kv("Recording time", Q.fmtHMS(sec), { big: true }), kv("In hours", fmtN(sec / 3600, { max: 1 })));
    }
  };
  for (const el of [vk, ak, hh, mm, ss, target, store]) el.addEventListener("input", debounce(run, 120));
  layout(); run();
  return h("div.stack", seg([["size", "File size"], ["rate", "Bitrate for a size"], ["time", "Recording time"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); run(); }, "What to work out"), body, err, out);
}

/* ============================================================ print size */
const PRINTS = [["4 × 6 in", 4, 6], ["5 × 7 in", 5, 7], ["8 × 10 in", 8, 10], ["A4", 8.27, 11.69], ["11 × 14 in", 11, 14], ["A3", 11.69, 16.54], ["16 × 20 in", 16, 20], ["A2", 16.54, 23.39], ["24 × 36 in", 24, 36]];
export function printsize(ctx) {
  let mode = ctx.pref("mode", "px");
  const w = num({ value: "6000", "aria-label": "Width in pixels", inputmode: "numeric" }), hgt = num({ value: "4000", "aria-label": "Height in pixels", inputmode: "numeric" }), dpi = num({ value: "300", "aria-label": "Dots per inch" });
  const pw = num({ value: "8", "aria-label": "Print width" }), ph = num({ value: "10", "aria-label": "Print height" });
  const u = select([["in", "inches"], ["cm", "cm"]], ctx.pref("u", imperial() ? "in" : "cm"), (v) => { ctx.setPref("u", v); run(); }, { "aria-label": "Print size unit" });
  keep(ctx, { w, hgt, dpi, pw, ph });
  const body = h("div.stack"), out = h("div.stack"), err = errorBox();
  const layout = () => body.replaceChildren(mode === "px"
    ? h("div.grid2", field("Width (px)", w), field("Height (px)", hgt), field("Print resolution (DPI)", dpi, "300 for photos, 150 for posters"))
    : h("div.grid2", field("Print width", pw), field("Print height", ph), field("Unit", u), field("Print resolution (DPI)", dpi)));
  const run = () => {
    out.replaceChildren(); err.show("");
    const d = pn(dpi);
    if (!ok(d) || d <= 0 || d > 10000) return err.show("DPI is a number like 300.");
    if (mode === "px") {
      const W = pn(w), H = pn(hgt);
      const p = Q.printSize(W, H, d);
      if (!p || W > 1e6 || H > 1e6) return err.show("Enter the picture's width and height in pixels.");
      const long = Math.max(W, H), short = Math.min(W, H);
      out.append(kvList([kv("Print size", `${fmtN(p.wIn, { max: 2 })} × ${fmtN(p.hIn, { max: 2 })} in`, { big: true }), kv("In centimetres", `${fmtN(p.wCm, { max: 1 })} × ${fmtN(p.hCm, { max: 1 })} cm`), kv("Megapixels", fmtN(p.mp, { max: 1 })), kv("Quality at this DPI", p.quality)]),
        h("h3", "Common print sizes from this picture"),
        table([["Size", "DPI you'd get", "Quality"], ...PRINTS.map(([n, a, b]) => { const got = Math.min(long / Math.max(a, b), short / Math.min(a, b)); return [n, fmtN(got, { max: 0 }), Q.printQuality(got)]; })]));
    } else {
      const k = u.value === "cm" ? 1 / 2.54 : 1;
      const r = Q.pixelsFor(pn(pw) * k, pn(ph) * k, d);
      if (!r || r.w > 1e7 || r.h > 1e7) return err.show("Enter the print width and height.");
      out.append(kvList([kv("Pixels needed", `${r.w.toLocaleString()} × ${r.h.toLocaleString()} px`, { big: true }), kv("Megapixels", fmtN(r.mp, { max: 1 })), kv("Quality at this DPI", Q.printQuality(d))]));
    }
  };
  for (const el of [w, hgt, dpi, pw, ph]) el.addEventListener("input", debounce(run, 120));
  layout(); run();
  return h("div.stack", seg([["px", "Pixels → print size"], ["print", "Print size → pixels"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); run(); }, "Direction"), body, err, out);
}

/* ============================================= weighted average & % error */
export function weightedavg(ctx) {
  let mode = ctx.pref("mode", "wavg");
  const lines = textarea({ value: ctx.pref("lines", "85 x 20\n92 x 30\n78 x 50"), rows: 6, "aria-label": "Values and weights, one per line" });
  lines.addEventListener("input", () => ctx.setPref("lines", lines.value));
  const a = num({ value: "9.5", "aria-label": "Measured or new value" }), b = num({ value: "10", "aria-label": "Actual or old value" });
  keep(ctx, { a, b });
  const aL = h("span"), bL = h("span");
  const body = h("div.stack"), out = kvList([]), err = errorBox();
  const layout = () => {
    aL.textContent = mode === "change" ? "From (old value)" : mode === "diff" ? "First value" : "Measured value";
    bL.textContent = mode === "change" ? "To (new value)" : mode === "diff" ? "Second value" : "Actual (true) value";
    body.replaceChildren(mode === "wavg" ? field("Value and weight on each line", lines, "e.g. 85 x 20 (or 85, 20). A line with only a value has weight 1.") : h("div.grid2", h("label.field", aL, a), h("label.field", bL, b)));
  };
  const run = () => {
    out.replaceChildren(); err.show("");
    if (mode === "wavg") {
      const rows = Q.parseWeightedLines(lines.value);
      if (!rows.length) return err.show(lines.value.trim() ? "Couldn't read any lines. Write a value and a weight, like 85 x 20." : "");
      const used = rows.filter((x) => x[1] > 0);
      const unread = lines.value.split(/\r?\n/).filter((l) => l.trim()).length - rows.length, noWeight = rows.length - used.length;
      const r = Q.weightedMean(rows.map((x) => x[0]), rows.map((x) => x[1]));
      if (!r) return err.show(used.length ? "Those numbers are too large to average." : "Every weight is 0 or negative: weights must be more than 0.");
      // Plain average of the same values (a running mean, so huge values can't overflow).
      const plain = Q.weightedMean(used.map((x) => x[0]), used.map(() => 1))?.mean;
      err.show([unread > 0 ? `${unread} line${unread === 1 ? "" : "s"} couldn't be read and ${unread === 1 ? "was" : "were"} left out.` : "", noWeight > 0 ? `${noWeight} line${noWeight === 1 ? "" : "s"} with a weight of 0 or less left out.` : ""].filter(Boolean).join(" "));
      out.append(kv("Weighted average", fmtN(r.mean, { max: 4 }), { big: true }), kv("Plain average", fmtN(plain, { max: 4 })), kv("Values used", String(r.count)), kv("Total weight", fmtN(r.totalWeight, { max: 4 })));
      return;
    }
    const x = pn(a), y = pn(b);
    if (!ok(x) || !ok(y)) return err.show(a.value.trim() && b.value.trim() ? "Both boxes need numbers." : "");
    const v = mode === "error" ? Q.percentError(x, y) : mode === "diff" ? Q.percentDifference(x, y) : Q.percentChange(x, y);
    if (!ok(v)) return err.show(mode === "error" ? "The actual value can't be 0." : mode === "diff" ? "The two values can't add up to 0." : "The old value can't be 0.");
    out.append(kv(mode === "error" ? "Percent error" : mode === "diff" ? "Percent difference" : "Percent change", `${mode === "change" && v > 0 ? "+" : ""}${fmtN(v, { max: 4 })}%`, { big: true }),
      kv("Difference", fmtN(mode === "change" ? y - x : Math.abs(x - y), { max: 6 })));
  };
  lines.addEventListener("input", debounce(run, 150));
  for (const el of [a, b]) el.addEventListener("input", debounce(run, 120));
  layout(); run();
  return h("div.stack", seg([["wavg", "Weighted average"], ["error", "Percent error"], ["diff", "Percent difference"], ["change", "Percent change"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); run(); }, "Calculation"), body, err, out);
}

/* ======================================================== loan comparison */
export function loancompare(ctx) {
  const loans = ctx.pref("loans", [{ name: "Loan A", amount: "200000", rate: "6", years: "30", fees: "4000" }, { name: "Loan B", amount: "200000", rate: "6.25", years: "30", fees: "0" }]);
  const save = () => ctx.setPref("loans", loans);
  const box = h("div.grid2"), out = h("div.stack");
  const render = () => {
    box.replaceChildren(...loans.map((l, i) => {
      const f = (k, label, hint) => { const e = num({ value: l[k], "aria-label": `${label} for ${l.name}` }); e.addEventListener("input", () => { l[k] = e.value; save(); calc(); }); return field(label, e, hint); };
      const nm = input({ value: l.name, "aria-label": "Name of this loan" }); nm.addEventListener("input", () => { l.name = nm.value; save(); calc(); });
      return card(field("Name", nm), f("amount", "Amount borrowed"), f("rate", "Interest rate (% a year)"), f("years", "Length (years)"), f("fees", "Up-front fees", "Arrangement, origination, broker…"),
        loans.length > 2 ? btn("close", "Remove", () => { loans.splice(i, 1); save(); render(); }, "ghost sm", { "aria-label": "Remove " + l.name }) : null);
    }));
    calc();
  };
  const calc = () => {
    const rows = loans.map((l) => {
      const amount = parseNum(l.amount), rate = parseNum(l.rate), years = parseNum(l.years), fees = String(l.fees ?? "").trim() ? parseNum(l.fees) : 0;
      const valid = ok(amount) && amount > 0 && amount < 1e12 && ok(rate) && rate >= 0 && rate <= 100 && ok(years) && years > 0 && years <= 100 && ok(fees) && fees >= 0;
      return { l, r: valid ? Q.compareLoan({ amount, rate, months: Math.round(years * 12), fees }) : null };
    });
    const good = rows.filter((x) => x.r && ok(x.r.totalCost));
    if (!good.length) { out.replaceChildren(emptyNote("Fill in the amount, rate and length of at least one loan.")); return; }
    const best = good.reduce((a, b) => (b.r.totalCost < a.r.totalCost ? b : a));
    const cell = (x, f) => (x.r ? f(x.r) : "—");
    out.replaceChildren(
      table([["", ...rows.map((x) => x.l.name || "Loan")],
        ["Monthly payment", ...rows.map((x) => cell(x, (r) => money(r.payment)))],
        ["Total interest", ...rows.map((x) => cell(x, (r) => money(r.interest)))],
        ["Fees", ...rows.map((x) => cell(x, (r) => money(r.fees)))],
        ["Total cost of borrowing", ...rows.map((x) => cell(x, (r) => money(r.totalCost)))],
        ["True APR (with fees)", ...rows.map((x) => cell(x, (r) => (ok(r.apr) ? fmtN(r.apr, { max: 3 }) + "%" : "—")))]]),
      kvList([kv("Cheapest overall", `${best.l.name || "Loan"}: ${money(best.r.totalCost)} in interest and fees`, { big: true }),
        ...good.filter((x) => x !== best).map((x) => kv(`${x.l.name || "Loan"} costs more by`, money(x.r.totalCost - best.r.totalCost)))]),
      disclaimer("True APR spreads up-front fees over the loan, so loans with different fees can be compared. Real offers may add other costs."));
  };
  render();
  return h("div.stack", box, h("div.row.wrap", btn("add", "Add a loan", () => { if (loans.length >= 4) return toast("Up to 4 loans at a time."); loans.push({ name: "Loan " + "ABCD"[loans.length], amount: loans[0]?.amount || "", rate: "", years: loans[0]?.years || "", fees: "0" }); save(); render(); }, "ghost")), out);
}

/* ============================================================== JSON path */
const SAMPLE_JSON = JSON.stringify({ store: { book: [{ title: "Sea Stories", author: "A. Writer", price: 8.95 }, { title: "Mountain Days", author: "B. Author", price: 12.99, isbn: "0-111-22222-3" }, { title: "Desert Nights", author: "C. Pen", price: 22.99, isbn: "0-444-55555-6" }], bicycle: { color: "red", price: 19.95 } } }, null, 2);
export function jsonpath(ctx) {
  const src = textarea({ value: ctx.pref("json", SAMPLE_JSON), rows: 10, class: "mono", "aria-label": "JSON to search" });
  const path = input({ value: ctx.pref("path", "$.store.book[?(@.price < 20)].title"), class: "mono", "aria-label": "Path", placeholder: "$.store.book[*].title" });
  src.addEventListener("input", () => { if (src.value.length < 200000) ctx.setPref("json", src.value); });
  path.addEventListener("input", () => ctx.setPref("path", path.value));
  const out = h("div.stack"), err = errorBox(), count = h("div.small.muted");
  let last = [];
  let parsedText = null, parsed;
  const run = async () => {
    out.replaceChildren(); count.textContent = ""; last = [];
    if (!src.value.trim()) { err.show(""); out.append(emptyNote("Paste JSON above.")); return; }
    if (parsedText !== src.value) { try { parsed = JSON.parse(src.value); parsedText = src.value; } catch (e) { parsedText = null; err.show("That isn't valid JSON: " + e.message); return; } }
    // A =~ /regex/ filter runs in a worker with a time limit (a pattern can backtrack for ages).
    try { last = /=~/.test(path.value) ? await offThread("./q5.js", "jsonPath", [parsed, path.value], { key: "jsonpath", timeout: 2000 }) : Q.jsonPath(parsed, path.value); err.show(""); }
    catch (e) { if (superseded(e)) return; err.show(e.message); return; }
    out.replaceChildren(); count.textContent = "";
    count.textContent = last.length === 1 ? "1 match" : `${last.length.toLocaleString()} matches`;
    if (!last.length) { out.append(emptyNote("No matches.")); return; }
    out.append(h("div.q5-jp", last.slice(0, 300).map((m) => { const v = JSON.stringify(m.value, null, 1) ?? "undefined"; return h("div.q5-jp-row", h("code.q5-jp-path", m.path), h("pre.q5-jp-val", v.length > 2000 ? v.slice(0, 2000) + " …" : v)); })),
      last.length > 300 ? emptyNote(`Showing the first 300. Copy gets all ${last.length.toLocaleString()}.`) : null);
  };
  src.addEventListener("input", debounce(run, 300));
  path.addEventListener("input", debounce(run, 150));
  const ex = (p, label) => h("button.chip", { type: "button", onclick: () => { path.value = p; ctx.setPref("path", p); run(); } }, label);
  run();
  return h("div.stack", field("JSON", src), field("Path", path, "$ is the whole document; .name or ['name'] a key; [0] or [-1] an item; [*] everything; ..name searches at any depth; [?(@.price < 20)] filters."),
    h("div.chips.wrap-chips", { role: "group", "aria-label": "Example paths" }, ex("$..price", "Every price"), ex("$.store.book[*].title", "All titles"), ex("$.store.book[-1]", "Last book"), ex("$.store.book[?(@.isbn)].title", "Books with an ISBN"), ex("$.store.book[0:2]", "First two")),
    err, h("div.row.wrap", count, copyBtn(() => JSON.stringify(last.map((m) => m.value), null, 2), "Copy values"), copyBtn(() => last.map((m) => m.path).join("\n"), "Copy paths")), out);
}

/* ===================================================== calendar event .ics */
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function ics(ctx) {
  const tomorrow = new Date(Date.now() + 86400000);
  const here = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } })();
  const zones = (() => { try { const z = Intl.supportedValuesOf("timeZone"); return z.includes(here) ? z : [here, ...z]; } catch { return [here]; } })();
  const zoneSel = select(zones.map((z) => [z, z.replace(/_/g, " ") + (z === here ? " (this device)" : "")]), here, () => run(), { "aria-label": "Time zone of the event" });
  const zoneNote = h("p.small.muted");
  const title = input({ value: "", placeholder: "Dentist, team meeting…", "aria-label": "Event title" });
  const date = input({ type: "date", value: ymd(tomorrow), "aria-label": "Start date" }), endDate = input({ type: "date", value: "", "aria-label": "End date" });
  const start = input({ type: "time", value: "10:00", "aria-label": "Start time" }), end = input({ type: "time", value: "11:00", "aria-label": "End time" });
  const where = input({ value: "", placeholder: "Address or video-call link", "aria-label": "Location" });
  const notes = textarea({ rows: 3, "aria-label": "Notes" });
  const count = num({ value: "", placeholder: "Forever", "aria-label": "Number of repeats", inputmode: "numeric" });
  let allDay = false;
  const alarm = select([["", "No reminder"], ["0", "At the start"], ["10", "10 minutes before"], ["30", "30 minutes before"], ["60", "1 hour before"], ["1440", "1 day before"]], ctx.pref("alarm", "30"), (v) => { ctx.setPref("alarm", v); run(); }, { "aria-label": "Reminder" });
  const repeat = select([["", "Doesn't repeat"], ["DAILY", "Every day"], ["WEEKLY", "Every week"], ["MONTHLY", "Every month"], ["YEARLY", "Every year"]], "", () => run(), { "aria-label": "Repeat" });
  const times = h("div.grid2", field("Start time", start), field("End time", end, "If it's earlier than the start, the event ends the next day"), field("Time zone", zoneSel, "Where the times are meant; calendars show them in each person's own time"));
  const allDayT = toggle("All day", false, (v) => { allDay = v; times.hidden = v; zoneNote.hidden = v; endField.hidden = !v; run(); });
  const endField = field("Last day", endDate, "Leave empty for a one-day event"); endField.hidden = true;
  const err = errorBox(), preview = h("pre.q5-ics.mono.small");
  let text = "";
  const make = () => {
    const ev = { title: title.value, location: where.value.trim(), description: notes.value.trim(), allDay, repeat: repeat.value, alarmMin: alarm.value === "" ? NaN : Number(alarm.value) };
    const c = parseNum(count.value); if (ok(c) && c >= 1) ev.count = Math.round(c);
    if (allDay) { ev.startDate = date.value; ev.endDate = endDate.value || date.value; }
    else {
      const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.value), sm = /^(\d{1,2}):(\d{2})/.exec(start.value), em = /^(\d{1,2}):(\d{2})/.exec(end.value);
      if (!dm || !sm) throw new Error("Pick a start date and time.");
      const y = +dm[1], mo = +dm[2], d = +dm[3];
      ev.tz = zoneSel.value || here;
      ev.startLocal = { y, m: mo, d, hh: +sm[1], mm: +sm[2] };
      if (em) {
        // An end time at or before the start time means the next day (same wall-clock time rules, so DST days are right).
        const next = +em[1] * 60 + +em[2] <= +sm[1] * 60 + +sm[2] ? new Date(Date.UTC(y, mo - 1, d + 1)) : new Date(Date.UTC(y, mo - 1, d));
        ev.endLocal = { y: next.getUTCFullYear(), m: next.getUTCMonth() + 1, d: next.getUTCDate(), hh: +em[1], mm: +em[2] };
      }
      const st = new Date(Q.zonedToUTC(ev.startLocal, ev.tz));
      zoneNote.textContent = ev.tz !== here && Number.isFinite(st.getTime()) ? "On this device that starts " + st.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + "." : "";
    }
    return Q.buildICS(ev);
  };
  const run = () => { try { text = make(); err.show(""); preview.textContent = text; } catch (e) { text = ""; preview.textContent = ""; zoneNote.textContent = ""; err.show(e.message); } };
  for (const el of [title, date, endDate, start, end, where, notes, count]) el.addEventListener("input", debounce(run, 150));
  run();
  const fileName = () => (title.value.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "event") + ".ics";
  return h("div.stack",
    field("Title", title),
    h("div.grid2", field("Date", date), endField), allDayT, times, zoneNote,
    field("Location", where), field("Notes", notes),
    h("div.grid2", field("Reminder", alarm), field("Repeat", repeat), field("How many times", count, "Only used when it repeats")),
    err,
    h("div.row.wrap", btn("download", "Download .ics file", () => { if (!text) return err.show(err.textContent || "Fill in the event first."); downloadBlob(new Blob([text], { type: "text/calendar" }), fileName()); }, "primary"), copyBtn(() => text, "Copy")),
    h("p.small.muted", "Open the downloaded file to add the event to almost any calendar app. One-off events are saved in UTC; repeating events keep their time zone, so they stay at the same local time when the clocks change."),
    h("details", h("summary", "Show the file"), preview));
}

/* ========================================================== speed reader */
const SAMPLE_READ = "Speed reading shows one word at a time in the same place, so your eyes don't have to move along the line. The highlighted letter marks where to look. Start slowly, around 250 words a minute, and raise the speed as it gets comfortable. Punctuation gets a little extra time so sentences still make sense.";
export function speedread(ctx) {
  const src = textarea({ value: ctx.pref("text", SAMPLE_READ), rows: 6, "aria-label": "Text to read" });
  src.addEventListener("input", () => { if (src.value.length < 200000) ctx.setPref("text", src.value); stop(); load(); });
  let wpm = ctx.pref("wpm", 300);
  const wpmLabel = h("span", `${wpm} words a minute`);
  const speed = range(100, 1000, 25, wpm, (v) => { wpm = v; ctx.setPref("wpm", v); wpmLabel.textContent = `${v} words a minute`; info(); }, "Reading speed, words a minute");
  const before = h("span.q5-rsvp-b"), focus = h("span.q5-rsvp-f"), after = h("span.q5-rsvp-a");
  const stage = h("div.q5-rsvp", { "aria-live": "off" }, h("div.q5-rsvp-word", before, focus, after));
  const progress = h("progress.q5-rsvp-p", { max: 1, value: 0, "aria-label": "Progress" });
  const meta = h("div.small.muted");
  let tokens = [], i = 0, timer = null;
  const show = () => {
    const t = tokens[Math.min(i, tokens.length - 1)];
    const [a, b, c] = t ? Q.splitAtOrp(t.w) : ["", "", ""];
    before.textContent = a; focus.textContent = b; after.textContent = c;
    progress.value = tokens.length ? i / tokens.length : 0;
  };
  const info = () => { meta.textContent = tokens.length ? `${tokens.length.toLocaleString()} words · about ${Q.fmtHMS(Q.readingTimeMs(tokens.slice(i), wpm) / 1000)} left at this speed` : "Paste some text to read."; };
  const load = () => { tokens = Q.rsvpTokens(src.value); i = 0; show(); info(); };
  const step = () => {
    if (i >= tokens.length) { stop(); i = 0; return; }
    show();
    const t = tokens[i++];
    timer = setTimeout(step, Q.msPerWord(wpm) * t.mult);
  };
  const playBtn = btn("play", "Play", () => toggle(), "primary");
  const toggle = () => (timer ? stop() : start());
  const start = () => { if (!tokens.length) return; if (i >= tokens.length) i = 0; playBtn.lastChild.textContent = "Pause"; step(); };
  function stop() { clearTimeout(timer); timer = null; playBtn.lastChild.textContent = "Play"; info(); }
  ctx.cleanup(() => clearTimeout(timer));
  ctx.key(" ", "Play / pause", () => toggle(), { when: () => !/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName || "") && !document.activeElement?.closest?.("button") });
  ctx.key("arrowleft", "Back 10 words", () => { i = Math.max(0, i - 10); show(); info(); }, { when: () => document.activeElement?.tagName !== "TEXTAREA" && document.activeElement?.type !== "range" });
  load();
  return h("div.stack", stage, progress,
    h("div.row.wrap", playBtn, btn("back", "Back 10", () => { i = Math.max(0, i - 10); show(); info(); }, "ghost"), btn("repeat", "Restart", () => { stop(); i = 0; show(); info(); }, "ghost")),
    h("label.field", wpmLabel, speed), meta, field("Text", src, "Paste anything: an article, notes, a chapter. Space plays and pauses."));
}

/* ======================================================= password check */
export function pwcheck(ctx) {
  const pw = input({ type: "password", autocomplete: "off", "aria-label": "Password to check", placeholder: "Type a password", class: "mono" });
  const meter = h("div.q5-meter", { role: "meter", "aria-label": "Password strength", "aria-valuemin": "0", "aria-valuemax": "4" }, ...[0, 1, 2, 3].map(() => h("span")));
  const label = h("div.q5-meter-l"), out = kvList([]), tips = h("ul.q5-tips");
  const run = () => {
    const r = Q.passwordStrength(pw.value.slice(0, 1000));
    meter.dataset.score = pw.value ? String(r.score) : "";
    meter.setAttribute("aria-valuenow", String(r.score));
    label.textContent = pw.value ? r.label : "";
    out.replaceChildren(...(pw.value ? [kv("Estimated strength", `${Math.round(r.bits)} bits`, { copy: false }), kv("Online attack (100 guesses an hour)", Q.crackTime(r.guesses, 100 / 3600), { copy: false }),
      kv("Offline attack on a fast hash (10 billion a second)", Q.crackTime(r.guesses, 1e10), { copy: false })] : []));
    tips.replaceChildren(...(pw.value ? r.tips : []).map((t) => h("li", t)));
  };
  pw.addEventListener("input", run);
  ctx.cleanup(() => { pw.value = ""; });
  run();
  return h("div.stack",
    field("Password", h("div.row.q5-unit", pw, toggle("Show", false, (v) => { pw.type = v ? "text" : "password"; }).input.closest("label"))),
    meter, label, out, tips,
    disclaimer("Checked only on this device: nothing is sent or saved, and the box is cleared when you leave. Estimates are rough; a password manager and unique passwords matter more."),
    btn("shield", "Make a strong password", () => ctx.open("password"), "ghost"));
}

/* ================================================= speed, distance & time */
export function speeddist(ctx) {
  let find = ctx.pref("find", "time");
  const dist = num({ value: "300", "aria-label": "Distance" }), speed = num({ value: "90", "aria-label": "Speed" }), time = input({ value: "3:20", "aria-label": "Time", placeholder: "1:30 or 90m" });
  keep(ctx, { d: dist, s: speed, t: time });
  const dU = select(Object.entries(Q.DIST).map(([k, v]) => [k, v[0]]), ctx.pref("du", imperial() ? "mi" : "km"), (v) => { ctx.setPref("du", v); run(); }, { "aria-label": "Distance unit" });
  const sU = select(Object.entries(Q.SPEED).map(([k, v]) => [k, v[0]]), ctx.pref("su", imperial() ? "mph" : "kmh"), (v) => { ctx.setPref("su", v); run(); }, { "aria-label": "Speed unit" });
  const fD = field("Distance", h("div.row.q5-unit", dist, dU)), fS = field("Speed", h("div.row.q5-unit", speed, sU)), fT = field("Time", time, "h:mm, h:mm:ss, 90m or 1h 20m");
  const out = kvList([]), err = errorBox();
  const run = () => {
    for (const [k, f] of [["distance", fD], ["speed", fS], ["time", fT]]) f.hidden = k === find;
    out.replaceChildren(); err.show("");
    const d = find === "distance" ? NaN : pn(dist), s = find === "speed" ? NaN : pn(speed), t = find === "time" ? NaN : Q.parseHMS(time.value);
    const r = Q.solveSDT({ distance: d, dUnit: dU.value, speed: s, sUnit: sU.value, time: t });
    if (!r) {
      const need = { time: "distance and speed", speed: "distance and time", distance: "speed and time" }[find];
      return err.show(`Enter the ${need} as positive numbers.`);
    }
    const unitD = Q.DIST[dU.value][0], unitS = Q.SPEED[sU.value][0];
    if (find === "time") {
      const arrive = r.time < 86400 * 365 ? new Date(Date.now() + r.time * 1000) : null;
      out.append(kv("Time", Q.fmtHMS(r.time), { big: true }), kv("In hours", fmtN(r.time / 3600, { max: 2 })), arrive ? kv("Leaving now, you'd arrive", arrive.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })) : null);
    } else if (find === "speed") {
      // Singular unit for the pace ("per foot", not "per feet"); under a minute, show seconds ("0.4 s").
      const pace = r.time / r.distance, one = unitD === "feet" ? "foot" : unitD.replace(/s$/, "");
      out.append(kv("Average speed", `${fmtN(r.speed, { max: 2 })} ${unitS}`, { big: true }), kv("Pace", `${pace < 60 ? fmtN(pace, { max: 2 }) + " s" : Q.fmtHMS(pace).replace(/^0:/, "")} per ${one}`));
    } else {
      out.append(kv("Distance", `${fmtN(r.distance, { max: 3 })} ${unitD}`, { big: true }));
    }
  };
  for (const el of [dist, speed, time]) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack", seg([["time", "Find time"], ["speed", "Find speed"], ["distance", "Find distance"]], find, (v) => { find = v; ctx.setPref("find", v); run(); }, "What to work out"),
    h("div.grid2", fD, fS, fT), err, out);
}
