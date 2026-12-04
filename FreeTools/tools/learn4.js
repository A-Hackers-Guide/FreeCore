// FreeTools round 4 (learn4): education tools: unit circle, long division,
// column arithmetic, factor trees, times-table trainer, essay targets,
// flashcards (spaced repetition) and a tell-the-time trainer.
// Logic lives in lib/learn4.js.
import { h, toast, haptic, confirmDialog, promptDialog, downloadBlob, debounce } from "../../core/core.js";
import * as L from "../lib/learn4.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, copyBtn, shareRow, card, emptyNote, errorBox, select } from "../ui.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const svgBox = (svg, cls = "") => h("div.r4-svg" + cls, { html: svg });

/* ============================================================ unit circle */
export function unitcircle(ctx) {
  let deg = ctx.pref("deg", 30);
  const degIn = num({ value: String(deg), "aria-label": "Angle in degrees" });
  const box = h("div.r4-uc", { "data-nav": "off" });
  const out = h("div");
  const special = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  const draw = () => {
    const a = (deg * Math.PI) / 180, R = 120, cx = 150, cy = 150, x = cx + R * Math.cos(a), y = cy - R * Math.sin(a);
    const ticks = special.map((d) => { const t = (d * Math.PI) / 180; return `<circle cx="${cx + R * Math.cos(t)}" cy="${cy - R * Math.sin(t)}" r="3" class="r4-tick"/>`; }).join("");
    const arcLarge = ((deg % 360) + 360) % 360 > 180 ? 1 : 0, nd = ((deg % 360) + 360) % 360;
    const arc = nd ? `<path d="M${cx + 28} ${cy} A28 28 0 ${arcLarge} 0 ${cx + 28 * Math.cos(a)} ${cy - 28 * Math.sin(a)}" class="r4-arc"/>` : "";
    box.innerHTML = `<svg viewBox="0 0 300 300" role="img" aria-label="Unit circle at ${fmtN(deg)} degrees">
      <line x1="10" y1="150" x2="290" y2="150" class="r4-axis"/><line x1="150" y1="10" x2="150" y2="290" class="r4-axis"/>
      <circle cx="150" cy="150" r="120" class="r4-circle"/>${ticks}${arc}
      <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="r4-radius"/>
      <line x1="${x}" y1="${y}" x2="${x}" y2="${cy}" class="r4-sin"/><line x1="${cx}" y1="${cy}" x2="${x}" y2="${cy}" class="r4-cos"/>
      <circle cx="${x}" cy="${y}" r="9" class="r4-knob"/>
      <text x="${(cx + x) / 2}" y="${cy + 16}" class="r4-lbl r4-cosl">cos</text><text x="${x + (x >= cx ? 6 : -30)}" y="${(cy + y) / 2}" class="r4-lbl r4-sinl">sin</text></svg>`;
    const ex = L.exactTrig(deg), s = Math.sin(a), c = Math.cos(a), t = Math.abs(c) < 1e-12 ? Infinity : s / c;
    const f = (v) => (Number.isFinite(v) ? fmtN(Math.abs(v) < 1e-12 ? 0 : v, { max: 6 }) : "undefined");
    out.replaceChildren(kvList([
      kv("Angle", `${fmtN(deg, { max: 4 })}° = ${L.radFraction(deg)} rad = ${fmtN(a, { max: 6 })} rad`, { big: true }),
      kv("sin θ", (ex ? ex.sin + "  ≈ " : "") + f(s)), kv("cos θ", (ex ? ex.cos + "  ≈ " : "") + f(c)), kv("tan θ", (ex && ex.tan !== "undefined" ? ex.tan + "  ≈ " : "") + f(t)),
      kv("Point on the circle", `(${f(c)}, ${f(s)})`),
      kv("Quadrant", nd % 90 === 0 ? "On an axis" : ["I (all positive)", "II (sin positive)", "III (tan positive)", "IV (cos positive)"][Math.floor(nd / 90)]),
      kv("Reference angle", fmtN(nd <= 90 ? nd : nd <= 180 ? 180 - nd : nd <= 270 ? nd - 180 : 360 - nd, { max: 4 }) + "°")]));
  };
  const set = (v, from) => { deg = Math.round(v * 100) / 100; if (from !== "in") degIn.value = String(deg); ctx.setPref("deg", deg); draw(); };
  degIn.addEventListener("input", () => { const v = Number(degIn.value); if (Number.isFinite(v)) set(v, "in"); });
  let drag = false;
  const fromPointer = (e) => {
    const r = box.querySelector("svg").getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 300 - 150, y = 150 - ((e.clientY - r.top) / r.height) * 300;
    let d = (Math.atan2(y, x) * 180) / Math.PI; if (d < 0) d += 360;
    const snap = special.concat([360]).find((s) => Math.abs(s - d) < 4);
    set(snap != null ? snap % 360 : Math.round(d));
  };
  box.addEventListener("pointerdown", (e) => { drag = true; box.setPointerCapture(e.pointerId); fromPointer(e); });
  box.addEventListener("pointermove", (e) => drag && fromPointer(e));
  box.addEventListener("pointerup", () => { drag = false; });
  draw();
  return h("div.stack",
    h("div.r4-split", box, h("div.stack", field("Angle (degrees)", degIn, "Drag the point, type an angle or tap one below."),
      h("div.chips.wrap-chips", special.map((d) => h("button.chip", { type: "button", onclick: () => set(d) }, d + "°"))), out)),
    h("p.small.muted", "Memory aid: sin of 0°, 30°, 45°, 60°, 90° is √0/2, √1/2, √2/2, √3/2, √4/2. Cos runs the other way."));
}

/* =========================================================== long division */
export function longdiv(ctx) {
  const a = num({ value: ctx.pref("a", "7488"), "aria-label": "Dividend", inputmode: "numeric" });
  const b = num({ value: ctx.pref("b", "12"), "aria-label": "Divisor", inputmode: "numeric" });
  const dec = num({ value: ctx.pref("dec", "0"), "aria-label": "Decimal places", inputmode: "numeric" });
  const err = errorBox(), out = h("div.stack");
  const run = () => {
    ctx.setPref("a", a.value); ctx.setPref("b", b.value); ctx.setPref("dec", dec.value);
    let r;
    if (a.value.replace(/[\s,_]/g, "").length > 60 || b.value.replace(/[\s,_]/g, "").length > 30) { err.show("Up to 60 digits to divide and 30 in the divisor, so the working fits on screen."); out.replaceChildren(); return; }
    try { r = L.longDivision(a.value, b.value, { decimals: Math.min(20, Math.max(0, parseInt(dec.value, 10) || 0)) }); err.show(""); }
    catch (e) { err.show(e.message); out.replaceChildren(); return; }
    const D = a.value.trim().replace(/[\s,_]/g, ""), dv = b.value.trim().replace(/[\s,_]/g, "").replace(/^0+(?=\d)/, "");
    const P = dv.length + 3, nd = D.length, col = (k) => P + k + (k >= nd ? 1 : 0);
    const allQ = r.digits + r.frac, digitsShown = D + (r.frac ? "." + "0".repeat(r.frac.length) : "");
    const lines = [];
    const at = (str, right) => " ".repeat(Math.max(0, right - str.length + 1)) + str;
    let qline = " ".repeat(P), started = false;
    for (let k = 0; k < allQ.length; k++) { if (k === nd) qline += "."; const ch = allQ[k]; if (ch !== "0" || started || k === nd - 1 || k >= nd) started = true; qline += started ? ch : " "; }
    lines.push(qline, " ".repeat(dv.length + 1) + "┌" + "─".repeat(digitsShown.length + 1), dv + " │ " + digitsShown);
    const st = r.steps;
    let first = st.findIndex((s) => s.q > 0);
    if (first < 0) first = st.length - 1;
    for (let i = first; i < st.length; i++) {
      const s = st[i], c = col(s.idx), prod = String(s.product), cur = String(s.cur);
      if (i > first) lines.push(at(cur, c));
      lines.push(at(prod, c), at("─".repeat(Math.max(prod.length, cur.length)), c));
      if (i === st.length - 1) lines.push(at(String(s.rem), c));
    }
    const remText = r.remainder ? ` remainder ${r.remainder}` : "";
    out.replaceChildren(
      kvList([kv("Answer", r.frac ? `${r.quotient}.${r.frac}` : `${r.quotient}${remText}`, { big: true }),
        kv("Exact decimal", L.expansionText(r.expansion)), kv("As a mixed number", r.remainder ? `${r.quotient} ${r.remainder}/${dv}` : String(r.quotient)),
        kv("Check", `${dv} × ${r.quotient} + ${r.remainder} = ${BigInt(dv) * r.quotient + r.remainder}`)]),
      h("pre.r4-work", { "aria-label": "Long division layout" }, lines.join("\n")),
      card(h("h3", "Step by step"), h("ol.r4-steps", st.slice(first).map((s) => h("li", s.decimal ? `Bring down a 0 → ${s.cur}. ` : `${s.cur}. `, `${dv} goes into ${s.cur} ${s.q} time${s.q === 1 ? "" : "s"} (${dv} × ${s.q} = ${s.product}). `, `${s.cur} − ${s.product} = ${s.rem}.`)))),
      shareRow(() => `${D} ÷ ${dv} = ${r.frac ? r.quotient + "." + r.frac : r.quotient + remText}`));
    ctx.remember(`${D} ÷ ${dv} = ${r.quotient}${remText}`);
  };
  for (const x of [a, b, dec]) x.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", h("div.grid3", field("Number to divide", a), field("Divide by", b), field("Decimal places", dec, "0 = remainder")), err, out);
}

/* ======================================================= column arithmetic */
export function columns(ctx) {
  let op = ctx.pref("op", "+");
  const a = num({ value: ctx.pref("a", "478"), "aria-label": "First number", inputmode: "decimal" });
  const b = num({ value: ctx.pref("b", "256"), "aria-label": "Second number", inputmode: "decimal" });
  const err = errorBox(), out = h("div.stack");
  const grid = (rows, width) => h("div.table-wrap", h("table.r4-cols", h("tbody", rows.map((r) => h("tr", { class: r.cls || "" }, [h("td.r4-op", r.op || "")].concat(Array.from({ length: width }, (_, i) => { const s = r.cells; const j = i - (width - s.length); return h("td", j >= 0 ? s[j] : ""); })))))));
  const run = () => {
    ctx.setPref("op", op); ctx.setPref("a", a.value); ctx.setPref("b", b.value);
    try {
      err.show("");
      if (a.value.replace(/[\s,_]/g, "").length > 40 || b.value.replace(/[\s,_]/g, "").length > 40) throw new Error("Up to 40 digits each, so the columns fit on screen.");
      if (op === "×") {
        const r = L.longMultiply(a.value, b.value);
        const width = Math.max(r.intResult.length, r.a.length, r.b.length, ...r.rows.map((x) => x.padded.length)) + 1;
        const rows = [{ cells: [...r.a] }, { op: "×", cells: [...r.b], cls: "r4-under" }];
        r.rows.forEach((row, i) => rows.push({ op: i === r.rows.length - 1 && r.rows.length > 1 ? "+" : "", cells: [...row.value, ...Array(row.shift).fill("0")].map((c, k, arr) => (k >= arr.length - row.shift ? h("span.muted", c) : c)), cls: i === r.rows.length - 1 ? "r4-under" : "" }));
        if (r.rows.length > 1) rows.push({ cells: [...r.intResult], cls: "r4-res" });
        out.replaceChildren(grid(rows, width), kvList([kv("Answer", r.result, { big: true }), r.places ? kv("Decimal point", `${r.places} decimal place${r.places > 1 ? "s" : ""} in total, so ${r.intResult} → ${r.result}`) : null].filter(Boolean)),
          card(h("h3", "Steps"), h("ol.r4-steps", r.rows.map((row) => h("li", `${r.a} × ${row.digit}${row.shift ? ` (×${10 ** row.shift}: add ${row.shift} zero${row.shift > 1 ? "s" : ""})` : ""} = ${row.padded}`)), r.rows.length > 1 ? h("li", `Add the rows: ${r.intResult}`) : null)));
        ctx.remember(`${a.value} × ${b.value} = ${r.result}`);
        return;
      }
      if (/\./.test(a.value + b.value)) throw new Error("Use whole numbers for + and − (or switch to ×).");
      if (op === "+") {
        const r = L.columnAdd([a.value, b.value]);
        const width = r.result.length + 1;
        const carry = Array.from({ length: width - 1 }, (_, i) => { const c = r.carries[width - 2 - i]; return c ? h("sup.r4-carry", String(c)) : ""; });
        out.replaceChildren(grid([{ cells: carry, cls: "r4-carryrow" }, { cells: [...r.numbers[0]] }, { op: "+", cells: [...r.numbers[1]], cls: "r4-under" }, { cells: [...r.result], cls: "r4-res" }], width),
          kv("Answer", r.result, { big: true }),
          card(h("h3", "Steps (ones first)"), h("ol.r4-steps", Array.from({ length: r.width }, (_, c) => {
            const x = r.numbers.map((n) => Number(n[n.length - 1 - c] || 0)), s = x.reduce((p, q) => p + q, 0) + r.carries[c];
            return h("li", `${["Ones", "Tens", "Hundreds", "Thousands"][c] || "Column " + (c + 1)}: ${x.join(" + ")}${r.carries[c] ? ` + ${r.carries[c]} carried` : ""} = ${s}${s >= 10 ? `: write ${s % 10}, carry ${Math.floor(s / 10)}` : ""}`);
          }))));
        ctx.remember(`${a.value} + ${b.value} = ${r.result}`);
      } else {
        const r = L.columnSub(a.value, b.value);
        const width = r.top.length + 1;
        const top = [...r.top].map((d, i) => { const c = r.top.length - 1 - i; return r.borrows[c - 1] ? h("span", h("sup.r4-carry", "1"), d) : d; });
        const marks = [...r.top].map((d, i) => (r.borrows[r.top.length - 1 - i] ? h("span.r4-borrow", String(Number(d) - 1 < 0 ? 9 : Number(d) - 1)) : ""));
        out.replaceChildren(grid([{ cells: marks, cls: "r4-carryrow" }, { cells: top }, { op: "−", cells: [...r.bottom], cls: "r4-under" }, { cells: [...r.result], cls: "r4-res" }], width),
          kv("Answer", (r.negative ? "−" : "") + r.result, { big: true }),
          r.negative ? h("p.small.muted", "The second number is bigger, so we subtract the other way round and make the answer negative.") : null,
          h("p.small.muted", "Small 1s show where a column borrowed ten from its left; the crossed digit above is what's left after lending."));
        ctx.remember(`${a.value} − ${b.value} = ${(r.negative ? "−" : "") + r.result}`);
      }
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  for (const x of [a, b]) x.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", seg([["+", "Add +"], ["−", "Subtract −"], ["×", "Multiply ×"]], op, (v) => { op = v; run(); }, "Operation"),
    h("div.grid2", field("First number", a), field("Second number", b)), err, out);
}

/* ============================================================ factor tree */
export function factortree(ctx) {
  const n = num({ value: ctx.pref("n", "360"), "aria-label": "Number", inputmode: "numeric" });
  let style = ctx.pref("style", "prime");
  const err = errorBox(), out = h("div.stack");
  const draw = (tree) => {
    const pos = [];
    let leafX = 0;
    const place = (t, d) => { // simple tidy layout: leaves left to right
      if (t.prime && d > 0) { const p = { t, x: leafX++, y: d }; pos.push(p); return p; }
      if (t.prime) { const p = { t, x: 0, y: 0 }; pos.push(p); return p; }
      const l = place(t.left, d + 1), r = place(t.right, d + 1);
      const p = { t, x: (l.x + r.x) / 2, y: d, l, r }; pos.push(p); return p;
    };
    place(tree, 0);
    const dx = 64, dy = 70, maxX = Math.max(...pos.map((p) => p.x)), maxY = Math.max(...pos.map((p) => p.y));
    const W = (maxX + 1) * dx + 20, H = (maxY + 1) * dy + 10;
    const X = (p) => 10 + dx / 2 + p.x * dx, Y = (p) => 30 + p.y * dy;
    const lines = pos.filter((p) => p.l).map((p) => `<line x1="${X(p)}" y1="${Y(p) + 12}" x2="${X(p.l)}" y2="${Y(p.l) - 16}"/><line x1="${X(p)}" y1="${Y(p) + 12}" x2="${X(p.r)}" y2="${Y(p.r) - 16}"/>`).join("");
    const nodes = pos.map((p) => { const s = String(p.t.value), w = Math.max(30, s.length * 10 + 14); return `<g class="${p.t.prime ? "r4-prime" : "r4-comp"}"><rect x="${X(p) - w / 2}" y="${Y(p) - 16}" width="${w}" height="30" rx="${p.t.prime ? 15 : 6}"/><text x="${X(p)}" y="${Y(p) + 5}">${s}</text></g>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Factor tree"><g class="r4-tree-lines">${lines}</g>${nodes}</svg>`;
  };
  const run = () => {
    ctx.setPref("n", n.value); ctx.setPref("style", style);
    try {
      const v = Number(n.value.replace(/[\s,_]/g, ""));
      const tree = style === "balanced" ? L.factorTreeBalanced(v) : L.factorTree(v);
      const primes = L.treePrimes(tree).sort((x, y) => x - y), exp = L.exponentForm(primes);
      err.show("");
      out.replaceChildren(h("div.r4-treewrap", svgBox(draw(tree))),
        kvList([kv("Prime factorisation", primes.length === 1 ? `${v} is prime` : exp, { big: true }), kv("As a product", primes.join(" × ")),
          kv("Number of prime factors", `${primes.length} (${new Set(primes).size} different)`)]),
        h("p.small.muted", "Circles are primes: they can't be split any further. Every tree for the same number ends with the same primes."));
      ctx.remember(`${v} = ${exp}`);
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  n.addEventListener("input", debounce(run, 200));
  run();
  return h("div.stack", h("div.row.wrap", field("Number", n), seg([["prime", "Smallest prime first"], ["balanced", "Two close factors"]], style, (v) => { style = v; run(); }, "Tree style")), err, out);
}

/* ======================================================= times tables */
export async function timestables(ctx) {
  let tables = ctx.pref("tables", [2, 3, 4, 5, 6, 7, 8, 9]), upTo = ctx.pref("upto", 12), mode = "practice";
  const stats = await ctx.saved.get("ttstats", {});
  const saveStats = debounce(() => ctx.saved.set("ttstats", stats), 400);
  const body = h("div.stack");
  const picker = h("div.chips.wrap-chips", { role: "group", "aria-label": "Tables" });
  const renderPicker = () => picker.replaceChildren(...Array.from({ length: 12 }, (_, i) => i + 1).map((t) => h("button.chip" + (tables.includes(t) ? ".on" : ""), { type: "button", "aria-pressed": String(tables.includes(t)), onclick: () => { tables = tables.includes(t) ? tables.filter((x) => x !== t) : [...tables, t].sort((x, y) => x - y); ctx.setPref("tables", tables); renderPicker(); render(); } }, `${t}×`)));
  let q = null, t0 = 0, streak = 0, score = { right: 0, total: 0 };
  const practice = () => {
    if (!tables.length) return emptyNote("Pick at least one table above.");
    const qEl = h("div.r4-ttq"), ans = h("input.input.r4-ttans", { type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": "Your answer" }), fb = h("div.r4-ttfb", { "aria-live": "polite" });
    const sc = h("div.small.muted");
    const next = () => { q = L.pickFact(tables, upTo, stats); t0 = performance.now(); qEl.textContent = `${q[0]} × ${q[1]} = ?`; ans.value = ""; ans.focus(); };
    const check = () => {
      if (!q || ans.value.trim() === "") return;
      const ok = Number(ans.value) === q[0] * q[1], k = `${q[0]}x${q[1]}`, s = stats[k] || (stats[k] = { right: 0, wrong: 0, ms: 0 });
      const ms = performance.now() - t0;
      if (ok) { s.right++; s.ms = s.ms ? s.ms * 0.6 + ms * 0.4 : ms; streak++; score.right++; haptic("success"); fb.textContent = streak >= 5 ? `Right! ${streak} in a row` : "Right!"; fb.className = "r4-ttfb ok"; }
      else { s.wrong++; streak = 0; haptic("error"); fb.textContent = `${q[0]} × ${q[1]} = ${q[0] * q[1]}`; fb.className = "r4-ttfb bad"; }
      score.total++; sc.textContent = `${score.right} / ${score.total} right this session`;
      saveStats(); setTimeout(next, ok ? 450 : 1400);
    };
    ans.addEventListener("keydown", (e) => { if (e.key === "Enter") check(); });
    const pad = h("div.r4-pad", [..."789456123"].map((d) => h("button.btn", { type: "button", onclick: () => { ans.value += d; } }, d)),
      h("button.btn", { type: "button", onclick: () => { ans.value = ans.value.slice(0, -1); } }, "⌫"), h("button.btn", { type: "button", onclick: () => { ans.value += "0"; } }, "0"), h("button.btn.primary", { type: "button", onclick: check }, "OK"));
    setTimeout(next, 0);
    return h("div.r4-tt", qEl, ans, fb, pad, sc);
  };
  const gridView = () => {
    const rows = [[h("th", "×"), ...Array.from({ length: upTo }, (_, i) => h("th", String(i + 1)))]];
    for (let a = 1; a <= 12; a++) {
      rows.push([h("th", String(a)), ...Array.from({ length: upTo }, (_, i) => {
        const b = i + 1, s = stats[`${a}x${b}`], tot = s ? s.right + s.wrong : 0, acc = tot ? s.right / tot : null;
        return h("td" + (acc == null ? "" : acc >= 0.9 ? ".r4-good" : acc >= 0.6 ? ".r4-mid" : ".r4-bad"), { title: tot ? `${s.right} right, ${s.wrong} wrong` : "Not practised yet" }, String(a * b));
      })]);
    }
    return h("div.stack", h("div.table-wrap", h("table.r4-ttgrid", h("tbody", rows.map((r) => h("tr", r))))),
      h("div.row.wrap.small", h("span.r4-key.r4-good", "Mostly right"), h("span.r4-key.r4-mid", "Getting there"), h("span.r4-key.r4-bad", "Needs practice"), h("span.muted", "Facts you get wrong or answer slowly come up more often.")),
      h("div.row.wrap", btn("file", "Print grid", () => window.print(), "ghost sm"), btn("delete", "Reset progress", async () => { if (await confirmDialog("Reset progress?", "Your times-table scores on this device are deleted.", "Reset", true)) { for (const k of Object.keys(stats)) delete stats[k]; await ctx.saved.set("ttstats", stats); render(); } }, "ghost sm")));
  };
  const render = () => body.replaceChildren(mode === "practice" ? practice() : gridView());
  renderPicker();
  render();
  return h("div.stack", card(h("h3", "Tables"), picker, h("div.row.wrap", seg([[10, "Up to ×10"], [12, "Up to ×12"]], upTo, (v) => { upTo = Number(v); ctx.setPref("upto", upTo); render(); }, "Range"))),
    seg([["practice", "Practise"], ["grid", "Progress grid"]], mode, (v) => { mode = v; render(); }, "Mode"), body);
}

/* ============================================================ essay */
export function essay(ctx) {
  const target = num({ value: ctx.pref("target", "2000"), "aria-label": "Target words", inputmode: "numeric" });
  const written = num({ value: ctx.pref("written", "0"), "aria-label": "Words written", inputmode: "numeric" });
  const due = input({ type: "date", value: ctx.pref("due", new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)), "aria-label": "Due date" });
  const sessions = num({ value: ctx.pref("sessions", "1"), "aria-label": "Writing sessions per day", inputmode: "numeric" });
  const draft = textarea({ rows: 6, placeholder: "Optional: paste your draft here to count it.", "aria-label": "Draft", value: ctx.pref("draft", "") });
  const out = h("div.stack");
  const run = () => {
    if (draft.value.trim()) written.value = String(L.countWords(draft.value));
    for (const [k, el] of [["target", target], ["written", written], ["due", due], ["sessions", sessions]]) ctx.setPref(k, el.value);
    ctx.setPref("draft", draft.value.length < 60000 ? draft.value : "");
    const cap = (x) => (Number.isFinite(x) && x > 0 ? Math.min(Math.round(x), 1e7) : 0); // no NaN or ∞ from odd input
    const T = cap(Number(target.value)), W = cap(Number(written.value));
    const days = due.value ? Math.max(0, Math.ceil((new Date(due.value + "T23:59:59") - Date.now()) / 864e5)) : 0;
    const p = L.essayPlan({ target: T, written: W, daysLeft: days, sessionsPerDay: Number(sessions.value) || 1 });
    out.replaceChildren(
      h("div.r4-progress", { role: "progressbar", "aria-valuenow": String(Math.round(p.pct)), "aria-valuemin": "0", "aria-valuemax": "100" }, h("div", { style: { width: p.pct + "%" } })),
      kvList([kv("Progress", `${fmtN(W)} of ${fmtN(T)} words (${fmtN(p.pct, { max: 0 })}%)`, { big: true }), kv("Words left", fmtN(p.left)),
        kv("Days left (including today)", String(days)), kv("Words per day", days ? fmtN(p.perDay) : "Due today: " + fmtN(p.left)), kv("Words per session", fmtN(p.perSession)),
        kv("Writing time left (at ~20 words/min)", fmtN(p.writeMinutesLeft) + " min"), kv("Reading time (finished)", `${fmtN(p.readMinutes, { max: 1 })} min`), kv("Speaking time (finished)", `${fmtN(p.speakMinutes, { max: 1 })} min`)]),
      card(h("h3", "Suggested shape"), table4([["Part", "Words", "Paragraphs"], ["Introduction", fmtN(p.intro), "1"], ["Main body", fmtN(p.body), String(p.bodyParagraphs)], ["Conclusion", fmtN(p.conclusion), "1"]]),
        h("p.small.muted", "About 10% each for the introduction and conclusion, with body paragraphs of around 150 words. Check your assignment's own guidance first.")));
  };
  for (const el of [target, written, due, sessions]) el.addEventListener("input", run);
  draft.addEventListener("input", debounce(run, 300));
  run();
  return h("div.stack", h("div.grid2", field("Target words", target), field("Words written so far", written), field("Due date", due), field("Writing sessions a day", sessions)), draft, out);
}
const table4 = (rows) => h("div.table-wrap", h("table.tbl", h("thead", h("tr", rows[0].map((c) => h("th", c)))), h("tbody", rows.slice(1).map((r) => h("tr", r.map((c) => h("td", c)))))));

/* ============================================================ flashcards */
export async function flashcards(ctx) {
  const store = await ctx.saved.get("flashcards", null) || { decks: [{ id: "d1", name: "Spanish basics", cards: L.parseCards("hello - hola\nthank you - gracias\nplease - por favor\ngood morning - buenos días\ncat - gato\ndog - perro\nhouse - casa\nwater - agua").map((c, i) => ({ ...c, id: "c" + i })) }], cur: "d1" };
  const save = () => ctx.saved.set("flashcards", store);
  const body = h("div.stack");
  const deck = () => store.decks.find((d) => d.id === store.cur) || store.decks[0];
  const header = h("div.row.wrap");
  const renderHeader = () => {
    const d = deck();
    header.replaceChildren(
      d ? select(store.decks.map((x) => [x.id, `${x.name} (${L.dueCards(x.cards).length} due)`]), d.id, (v) => { store.cur = v; save(); renderAll(); }, { "aria-label": "Deck" }) : null,
      btn("add", "New deck", async () => { const name = await promptDialog("New deck", { label: "Name", okLabel: "Create" }); if (!name) return; const id = "d" + Date.now(); store.decks.push({ id, name, cards: [] }); store.cur = id; save(); renderAll(); edit(); }, "ghost sm"),
      d ? btn("edit", "Edit cards", () => edit(), "ghost sm") : null,
      d ? btn("delete", "Delete deck", async () => { if (await confirmDialog("Delete deck?", `"${d.name}" and its progress are deleted from this device.`, "Delete", true)) { store.decks = store.decks.filter((x) => x !== d); store.cur = store.decks[0] && store.decks[0].id; save(); renderAll(); } }, "ghost sm") : null);
  };
  const edit = () => {
    const d = deck(); if (!d) return;
    const name = input({ value: d.name, "aria-label": "Deck name" });
    const ta = textarea({ rows: 12, value: d.cards.map((c) => `${c.front} - ${c.back}`).join("\n"), "aria-label": "Cards" });
    body.replaceChildren(card(h("h3", "Edit deck"), field("Name", name), field("Cards, one per line", ta, "front - back (or a tab, ; or :: between them). Progress is kept for cards whose front doesn't change."),
      h("div.row.wrap", btn("check", "Save", () => {
        const old = new Map(d.cards.map((c) => [c.front, c]));
        d.name = name.value.trim() || d.name;
        d.cards = L.parseCards(ta.value).map((c, i) => ({ ...(old.get(c.front) || {}), ...c, id: (old.get(c.front) || {}).id || "c" + Date.now() + i }));
        save(); toast(`${d.cards.length} cards saved`); renderAll();
      }, "primary"), btn("download", "Export .txt", () => downloadBlob(new Blob([ta.value], { type: "text/plain" }), (d.name || "deck") + ".txt"), "ghost sm"), btn("close", "Cancel", () => renderAll(), "ghost sm"))));
  };
  let flipped = false, reverse = ctx.pref("reverse", false), curFlip = null;
  ctx.key("space", "Show the answer", () => curFlip && curFlip());
  const study = () => {
    const d = deck();
    if (!d) return h("div.empty", h("p", "Make a deck to start."));
    if (!d.cards.length) return h("div.empty", h("p", "This deck has no cards yet."), btn("edit", "Add cards", () => edit(), "primary"));
    const due = L.dueCards(d.cards).sort((x, y) => (x.due || 0) - (y.due || 0));
    if (!due.length) {
      const next = Math.min(...d.cards.map((c) => c.due || Infinity));
      return h("div.empty", h("h3", "All done for now"), h("p", `Next card is due ${new Date(next).toLocaleDateString()}.`), btn("history", "Study all anyway", () => { d.cards.forEach((c) => { c.due = 0; }); save(); renderAll(); }, "ghost"));
    }
    const c = due[0];
    flipped = false;
    const face = h("button.r4-card", { type: "button", "aria-live": "polite", onclick: () => flip() }, h("div.r4-card-q", reverse ? c.back : c.front), h("div.small.muted", "Tap to show the answer"));
    const grades = h("div.r4-grades", { hidden: true }, [[1, "Again", "danger"], [3, "Hard", ""], [4, "Good", "primary"], [5, "Easy", ""]].map(([g, l, cls]) => {
      const nx = L.sm2(c, g), lbl = nx.interval <= 1 ? "1 day" : `${nx.interval} days`;
      return h("button.btn" + (cls ? "." + cls : ""), { type: "button", onclick: () => { Object.assign(c, L.sm2(c, g)); save(); haptic(g >= 4 ? "success" : "tap"); renderAll(); } }, h("strong", l), h("span.small", lbl));
    }));
    const flip = curFlip = () => { if (flipped) return; flipped = true; face.replaceChildren(h("div.r4-card-q.muted.small", reverse ? c.back : c.front), h("div.r4-card-a", reverse ? c.front : c.back)); grades.hidden = false; grades.querySelector(".primary").focus(); };
    return h("div.stack", h("div.small.muted", `${due.length} due · ${d.cards.length} cards`), face, grades,
      toggle("Show the back first", reverse, (v) => { reverse = v; ctx.setPref("reverse", v); renderAll(); }));
  };
  const renderAll = () => { renderHeader(); body.replaceChildren(study()); };
  renderAll();
  return h("div.stack", header, body, h("p.small.muted", "Spaced repetition (SM-2): cards you know come back after longer and longer gaps. Everything stays on this device."));
}

/* ============================================================ tell the time */
export function telltime(ctx) {
  let hh = 3, mm = 15, mode = "learn", h24 = ctx.pref("h24", false);
  const face = h("div.r4-clock");
  const words = h("div.r4-timewords", { "aria-live": "polite" });
  const quiz = h("div.stack");
  const clockSVG = (H, M) => {
    const { hour, minute } = L.handAngles(H, M);
    const nums = Array.from({ length: 12 }, (_, i) => { const n = i + 1, a = (n * 30 - 90) * Math.PI / 180; return `<text x="${100 + 76 * Math.cos(a)}" y="${100 + 76 * Math.sin(a) + 6}">${n}</text>`; }).join("");
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i * 6 - 90) * Math.PI / 180, r1 = i % 5 ? 90 : 86; return `<line x1="${100 + r1 * Math.cos(a)}" y1="${100 + r1 * Math.sin(a)}" x2="${100 + 94 * Math.cos(a)}" y2="${100 + 94 * Math.sin(a)}" class="${i % 5 ? "r4-mt" : "r4-ht"}"/>`; }).join("");
    const hand = (deg, len, cls) => { const a = (deg - 90) * Math.PI / 180; return `<line x1="100" y1="100" x2="${100 + len * Math.cos(a)}" y2="${100 + len * Math.sin(a)}" class="${cls}"/>`; };
    return `<svg viewBox="0 0 200 200" role="img" aria-label="Clock showing ${L.timeInWords(H, M)}"><circle cx="100" cy="100" r="96" class="r4-face"/>${ticks}${nums}${hand(hour, 48, "r4-hh")}${hand(minute, 76, "r4-mh")}<circle cx="100" cy="100" r="5" class="r4-pin"/></svg>`;
  };
  const learn = () => {
    face.innerHTML = clockSVG(hh, mm);
    words.replaceChildren(h("div.r4-tw-big", L.timeInWords(hh, mm)), h("div.r4-tw-dig", L.digitalTime(hh, mm, h24) + (h24 ? "" : hh < 12 ? " am" : " pm")));
  };
  const step = (d) => { let t = (hh * 60 + mm + d + 1440) % 1440; hh = Math.floor(t / 60); mm = t % 60; learn(); };
  let score = 0, asked = 0;
  const ask = () => {
    const level = ctx.pref("level", 15);
    const H = Math.floor(Math.random() * 12) + 1, M = Math.floor(Math.random() * (60 / level)) * level;
    face.innerHTML = clockSVG(H, M);
    words.replaceChildren();
    const right = L.timeInWords(H, M), opts = new Set([right]);
    while (opts.size < 4) { const h2 = Math.floor(Math.random() * 12) + 1, m2 = Math.floor(Math.random() * (60 / level)) * level; opts.add(L.timeInWords(Math.random() < 0.5 ? H : h2, Math.random() < 0.5 ? M : m2)); }
    const list = [...opts].sort(() => Math.random() - 0.5);
    quiz.replaceChildren(h("div.small.muted", asked ? `Score: ${score} / ${asked}` : "What time does the clock show?"),
      h("div.r4-choices", list.map((o) => h("button.btn", { type: "button", onclick: (e) => {
        asked++;
        if (o === right) { score++; haptic("success"); e.currentTarget.classList.add("r4-right"); }
        else { haptic("error"); e.currentTarget.classList.add("r4-wrong"); [...quiz.querySelectorAll(".r4-choices .btn")].find((b) => b.textContent === right).classList.add("r4-right"); }
        quiz.querySelectorAll(".r4-choices .btn").forEach((b) => { b.disabled = true; });
        setTimeout(ask, o === right ? 800 : 1800);
      } }, o))),
      h("div.row.wrap", seg([[60, "o'clock"], [30, "half past"], [15, "quarters"], [5, "5 minutes"], [1, "any minute"]], level, (v) => { ctx.setPref("level", Number(v)); score = asked = 0; ask(); }, "Difficulty")));
  };
  const controls = h("div.row.wrap.r4-steps-btns", [[-60, "−1 h"], [-5, "−5 min"], [-1, "−1 min"], [1, "+1 min"], [5, "+5 min"], [60, "+1 h"]].map(([d, l]) => h("button.btn.sm", { type: "button", onclick: () => step(d) }, l)),
    toggle("24-hour clock", h24, (v) => { h24 = v; ctx.setPref("h24", v); learn(); }), btn("timer", "Now", () => { const n = new Date(); hh = n.getHours(); mm = n.getMinutes(); learn(); }, "ghost sm"));
  const area = h("div.stack");
  const render = () => { if (mode === "learn") { area.replaceChildren(controls); learn(); } else { area.replaceChildren(quiz); ask(); } };
  render();
  return h("div.stack", seg([["learn", "Learn"], ["quiz", "Quiz"]], mode, (v) => { mode = v; render(); }, "Mode"), h("div.r4-split", face, h("div.stack", words, area)));
}
