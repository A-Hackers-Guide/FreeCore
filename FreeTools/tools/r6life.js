// FreeTools round 6, everyday tools: gift-exchange draw, bingo cards & caller,
// dice roller with notation, cash counter and word-search maker.
// Logic lives in lib/r6life.js (unit-tested in tests/r6-life.test.mjs).
import { h, debounce, downloadBlob, toast, confirmDialog } from "../../core/core.js";
import * as L from "../lib/r6life.js";
import { escHTML } from "../lib/text.js";
import { CSP } from "../lib/r6docs.js";
import { btn, field, input, textarea, seg, toggle, kv, kvList, copyBtn, card, emptyNote, errorBox, select, num, parseNum, printHTML, playSound } from "../ui.js";

const keep = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };
const printPage = (title, css, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">${CSP}<title>${escHTML(title)}</title><style>@page { size: auto; margin: 12mm; } html { background: #fff; color: #000; } body { font: 12pt/1.3 system-ui, 'Segoe UI', Roboto, Arial, sans-serif; margin: 0; } ${css}</style></head><body>${body}</body></html>`;

/* ================================================== gift exchange draw */
export async function secretsanta(ctx) {
  const names = textarea({ rows: 6, value: "Ann, Ben\nCara\nDev, Eli\nFay\nGus", "aria-label": "People, one household per line" });
  const ex = textarea({ rows: 3, value: "", placeholder: "Cara > Gus", "aria-label": "Rules: who must not give to whom" });
  keep(ctx, { n: names, x: ex });
  let noSwaps = ctx.pref("noSwaps", true);
  const err = errorBox(), out = h("div.stack");
  let result = (await ctx.saved.get("santaDraw", null)) || null;
  const show = () => {
    out.replaceChildren();
    if (!result) return;
    const rows = result.map((p) => {
      const reveal = h("button.btn.ghost.sm.r6-reveal", { type: "button", "aria-label": `Show who ${p.giver} gives to`, onclick: () => { const on = reveal.dataset.on !== "1"; reveal.dataset.on = on ? "1" : ""; reveal.textContent = on ? `→ ${p.receiver}` : "Tap to reveal"; } }, "Tap to reveal");
      return h("div.r6-pair", h("strong", p.giver), reveal, copyBtn(() => `Hi ${p.giver}! In our gift exchange you're buying a present for ${p.receiver}. Keep it secret!`, "Copy message"));
    });
    out.append(card(h("h3", `Draw for ${result.length} people`), h("p.small.muted", "Hand the device round: each person taps their own name's button, then hides it again. Or copy each message and send it privately."),
      ...rows, h("div.row.wrap", btn("file", "Print slips", () => printHTML(printPage("Gift exchange slips", ".slip { border: 1px dashed #888; padding: 14px; margin: 0 0 10px; break-inside: avoid; } .to { font-size: 18pt; font-weight: 700; margin-top: 6px; } .fold { color: #777; font-size: 9pt; }",
        result.map((p) => `<div class="slip"><div><strong>${escHTML(p.giver)}</strong>, you're giving a present to:</div><div class="fold">fold here ✂</div><div class="to">${escHTML(p.receiver)}</div></div>`).join(""))), "ghost sm"),
        btn("delete", "Clear draw", async () => { if (await confirmDialog("Clear this draw?", "The saved draw is deleted from this device.", "Clear", true)) { result = null; await ctx.saved.set("santaDraw", null); show(); } }, "ghost sm"))));
  };
  const draw = async () => {
    const { people, dupes } = L.parsePeople(names.value);
    const rules = L.parseExclusions(ex.value, people);
    const notes = [];
    if (dupes.length) notes.push(`Listed twice (ignored): ${dupes.join(", ")}`);
    if (rules.unknown.length) notes.push(`Rules with names not in the list (ignored): ${rules.unknown.join("; ")}`);
    if (people.length < 3) { err.show([...notes, "Add at least 3 people."].join("\n")); return; }
    if (result && !(await confirmDialog("Draw again?", "This replaces the current draw.", "Draw again"))) return;
    const d = L.drawGifts(people, { exclude: rules.pairs, noSwaps });
    if (!d) { err.show([...notes, L.drawProblem(people, rules.pairs) || "No draw works with these households and rules. Remove a rule or split a household."].join("\n")); return; }
    err.show(notes.join("\n"));
    result = d; await ctx.saved.set("santaDraw", d); show(); toast("Drawn. Nobody gets themselves or their own household.");
  };
  show();
  return h("div.stack",
    field("People", names, "One line per household: people on the same line never draw each other"),
    field("Rules (optional)", ex, "One per line: Name > Name means the first must not give to the second"),
    toggle("Avoid pairs giving to each other", noSwaps, (v) => { noSwaps = v; ctx.setPref("noSwaps", v); }, "Makes one big circle when possible"),
    h("div.row.wrap", btn("shuffle", "Draw names", draw, "primary")), err, out,
    h("p.small.muted", "The draw is made and kept on this device only."));
}

/* =============================================================== bingo */
export async function bingo(ctx) {
  let mode = ctx.pref("mode", "caller");
  const area = h("div.stack");
  const words = textarea({ rows: 5, value: "Someone is muted\nCan you see my screen?\nDog barks\nLet's take this offline\nFrozen video\nYou're on mute\nSorry, go ahead\nCoffee refill\nWrong window shared\nI have a hard stop\nEcho\nBaby cries\nLate joiner\nCircle back\nAction items\nCamera off\nKeyboard noise\nCan everyone hear me?\nQuick question\nRunning over\nPhone rings\nBad connection\nLet me share\nThanks everyone", "aria-label": "Words for word bingo, one per line" });
  const count = num({ value: "4", "aria-label": "Number of cards", inputmode: "numeric" });
  const size = select([[3, "3 × 3"], [4, "4 × 4"], [5, "5 × 5"]], ctx.pref("size", 5), (v) => ctx.setPref("size", Number(v)), { "aria-label": "Card size" });
  keep(ctx, { w: words, c: count });
  const err = errorBox();
  let nextBtn = null;
  ctx.key("space", "Next number", () => nextBtn?.click(), { when: () => mode === "caller" && !document.activeElement?.closest?.("button, input, textarea, select") });
  const cardsHTML = (cards, head) => cards.map((rows) => `<table class="card">${head ? `<tr>${head.map((x) => `<th>${x}</th>`).join("")}</tr>` : ""}${rows.map((r) => `<tr>${r.map((c) => `<td>${c === null ? "<b>FREE</b>" : escHTML(String(c))}</td>`).join("")}</tr>`).join("")}</table>`).join("");
  const cardCSS = (n) => `.card { border-collapse: collapse; margin: 0 auto 14mm; break-inside: avoid; width: 100%; max-width: 170mm; table-layout: fixed; } .card th { font-size: 22pt; padding: 4px; } .card td { border: 2px solid #000; height: ${n === 5 ? 30 : n === 4 ? 38 : 50}mm; text-align: center; vertical-align: middle; font-size: ${n === 5 ? 13 : 15}pt; padding: 4px; overflow-wrap: anywhere; } .card td b { font-size: 11pt; }`;
  const caller = async () => {
    let st = (await ctx.saved.get("bingoCaller", null)) || L.makeCaller();
    const big = h("div.r6-ball", { "aria-live": "polite" }), board = h("div.r6-board", { role: "grid", "aria-label": "Numbers called" });
    const render = () => {
      const called = st.order.slice(0, st.pos);
      const n = called[called.length - 1];
      big.textContent = n ? `${L.bingoLetter(n)} ${n}` : "Ready";
      board.replaceChildren(...[0, 1, 2, 3, 4].map((c) => h("div.r6-bcol", h("b", "BINGO"[c]), ...Array.from({ length: 15 }, (_, i) => { const v = c * 15 + i + 1; return h("span" + (called.includes(v) ? ".on" : ""), String(v)); }))));
      next.disabled = st.pos >= 75;
      count2.textContent = `${st.pos} of 75 called`;
    };
    const next = btn("play", "Next number", async () => { if (st.pos < 75) { st.pos++; await ctx.saved.set("bingoCaller", st); playSound("soft"); render(); } }, "primary");
    const count2 = h("div.small.muted");
    nextBtn = next;
    render();
    return [big, h("div.row.wrap", next, btn("history", "New game", async () => { if (st.pos && !(await confirmDialog("Start a new game?", "The numbers called so far are cleared.", "New game"))) return; st = L.makeCaller(); await ctx.saved.set("bingoCaller", st); render(); }, "ghost"), copyBtn(() => st.order.slice(0, st.pos).map((n) => L.bingoLetter(n) + n).join(", "), "Copy called")), count2, board];
  };
  const render = async () => {
    err.show("");
    if (mode === "caller") area.replaceChildren(...(await caller()));
    else if (mode === "numbers") area.replaceChildren(field("Cards to print", count, "1 to 100"), h("div.row.wrap", btn("file", "Print number cards", () => {
      const n = Math.max(1, Math.min(100, Math.round(parseNum(count.value)) || 1));
      printHTML(printPage("Bingo cards", cardCSS(5), cardsHTML(Array.from({ length: n }, () => L.bingoCard()), ["B", "I", "N", "G", "O"])));
    }, "primary")), h("p.small.muted", "Classic 75-ball cards: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, free centre. Every card is different."));
    else area.replaceChildren(field("Words or phrases", words, "One per line"), h("div.grid2", field("Card size", size), field("Cards to print", count)), h("div.row.wrap", btn("file", "Print word cards", () => {
      const n = Math.max(1, Math.min(100, Math.round(parseNum(count.value)) || 1)), s = Number(size.value);
      const list = words.value.split(/\n/);
      const cards = [];
      for (let i = 0; i < n; i++) { const c = L.wordBingoCard(list, s); if (c.error) { err.show(c.error); return; } cards.push(c.rows); }
      printHTML(printPage("Word bingo", cardCSS(s), cardsHTML(cards)));
    }, "primary")), h("p.small.muted", "Odd sizes get a free centre square."));
  };
  await render();
  return h("div.stack", seg([["caller", "Number caller"], ["numbers", "Number cards"], ["words", "Word bingo"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Mode"), err, area);
}

/* ========================================================= dice roller */
export function dice(ctx) {
  const expr = input({ value: ctx.input?.text ?? "2d6+3", "aria-label": "Dice notation", class: "input mono r6-dice-in", autocapitalize: "off" });
  const target = num({ value: "", placeholder: "e.g. 10", "aria-label": "Chance of rolling at least", inputmode: "numeric" });
  keep(ctx, { e: expr, t: target });
  const err = errorBox(), result = h("div.r6-roll", { "aria-live": "polite" }), stats = kvList([]), hist = h("ol.r6-hist");
  const log = [];
  const QUICK = ["d20", "2d6", "d100", "4d6kh3", "2d20kh1", "2d20kl1", "3d6", "4dF", "d6!"];
  const parse = () => { try { const t = L.parseDice(expr.value); err.show(""); return t; } catch (e) { err.show(e.message); return null; } };
  const showStats = () => {
    const t = parse();
    stats.replaceChildren();
    if (!t) return;
    const s = L.diceStats(t);
    const fmt = (x) => (Number.isFinite(x) ? x.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "—");
    const tv = parseNum(target.value);
    const range = s.max === Infinity ? `${fmt(s.min)} or more (no upper limit)` : s.min === -Infinity ? `${fmt(s.max)} or less (no lower limit)` : `${fmt(s.min)} to ${fmt(s.max)}`;
    stats.append(kv("Range", range), kv(s.meanExact === false ? "Average (estimated)" : "Average", fmt(s.mean)),
      Number.isFinite(tv) && s.dist ? kv(`Chance of ${tv.toLocaleString()} or more`, `${(L.chanceAtLeast(s.dist, tv) * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`) : null,
      Number.isFinite(tv) && !s.dist ? kv("Chance", "Too many combinations to work out exactly", { copy: false }) : null);
  };
  const roll = () => {
    const t = parse();
    if (!t) return;
    const r = L.rollDice(t);
    result.replaceChildren(h("div.r6-total", String(r.total)), h("div.small.r6-parts", r.parts.map((p, i) => h("span", (i ? (p.sign < 0 ? " − " : " + ") : p.sign < 0 ? "−" : ""), p.rolls ? [p.text, " [", ...p.rolls.slice(0, 60).map((x, j) => h("span" + (x.kept ? "" : ".r6-drop"), (j ? ", " : "") + x.v)), p.rolls.length > 60 ? " …" : "", "]"] : p.text))));
    log.unshift(`${expr.value.trim()} = ${r.total}`); if (log.length > 20) log.pop();
    hist.replaceChildren(...log.map((x) => h("li", x)));
    ctx.remember(`${expr.value.trim()} = ${r.total}`, "Roll");
  };
  expr.addEventListener("input", debounce(showStats, 150)); target.addEventListener("input", debounce(showStats, 150));
  expr.addEventListener("keydown", (e) => { if (e.key === "Enter") roll(); });
  showStats();
  return h("div.stack",
    field("Dice", expr, "NdS, d% = 1-100, dF = fudge, ! explodes, kh/kl keep highest/lowest, dh/dl drop, + − numbers"),
    h("div.chips.wrap-chips", QUICK.map((q) => h("button.chip", { type: "button", onclick: () => { expr.value = q; ctx.setPref("e", q); showStats(); roll(); } }, q))),
    h("div.row.wrap", btn("shuffle", "Roll", roll, "primary lg"), copyBtn(() => log[0] || "", "Copy result")), err, result,
    card(h("h3", "Odds"), field("Chance of at least", target), stats), h("details", h("summary", "Recent rolls"), hist));
}

/* ======================================================== cash counter */
export function cashcount(ctx) {
  let cur = ctx.pref("cur", "USD");
  const counts = ctx.pref("counts", {});
  const curSel = select(Object.keys(L.CASH).map((c) => [c, `${c} (${L.CASH[c].sym})`]), cur, (v) => { cur = v; ctx.setPref("cur", v); build(); }, { "aria-label": "Currency" });
  const expected = input({ value: "", placeholder: "Optional", "aria-label": "Expected amount", inputmode: "decimal" });
  const float = input({ value: "", placeholder: "Optional", "aria-label": "Float to leave in the drawer", inputmode: "decimal" });
  keep(ctx, { exp: expected, fl: float });
  const grid = h("div.r6-cash"), out = kvList([]), err = errorBox();
  const run = () => {
    const t = L.cashTotal(cur, counts);
    for (const r of t.rows) { const el = grid.querySelector(`[data-k="${r.kind}:${r.value}"] .r6-sub`); if (el) el.textContent = r.count ? L.fmtMinor(r.sub, cur) : ""; }
    const e = expected.value.trim() ? L.toMinor(expected.value, cur) : null, f = float.value.trim() ? L.toMinor(float.value, cur) : null;
    err.show((expected.value.trim() && !Number.isFinite(e)) || (float.value.trim() && !Number.isFinite(f)) ? "Type amounts like 250 or 250.00." : "");
    const notes = t.rows.filter((r) => r.kind === "n").reduce((a, r) => a + r.sub, 0);
    out.replaceChildren(kv("Total", L.fmtMinor(t.total, cur), { big: true }), kv("Notes / coins", `${L.fmtMinor(notes, cur)} / ${L.fmtMinor(t.total - notes, cur)}`), kv("Pieces", t.pieces.toLocaleString()),
      Number.isFinite(e) ? kv(t.total - e === 0 ? "Balanced" : t.total > e ? "Over by" : "Short by", L.fmtMinor(Math.abs(t.total - e), cur)) : null,
      Number.isFinite(f) ? kv("To bank (total − float)", L.fmtMinor(t.total - f, cur)) : null);
  };
  const build = () => {
    const c = L.CASH[cur];
    grid.replaceChildren(...[["n", c.notes, "Notes"], ["c", c.coins, "Coins"]].map(([k, list, title]) => h("div.r6-cash-col", h("h3", title), ...list.map((v) => {
      const key = `${k}:${v}`;
      const box = h("input.input.num", { type: "text", inputmode: "numeric", value: counts[key] || "", "aria-label": `Number of ${L.denomLabel(v, cur)} ${k === "n" ? "notes" : "coins"}`, placeholder: "0",
        oninput: () => { const n = Math.floor(parseNum(box.value)); if (Number.isFinite(n) && n > 0) counts[key] = Math.min(1e7, n); else delete counts[key]; ctx.setPref("counts", counts); run(); } });
      return h("label.r6-cash-row", { dataset: { k: key } }, h("span.r6-den", L.denomLabel(v, cur)), h("span.muted", "×"), box, h("span.r6-sub"));
    }))));
    run();
  };
  expected.addEventListener("input", debounce(run, 120)); float.addEventListener("input", debounce(run, 120));
  build();
  return h("div.stack", h("div.grid2", field("Currency", curSel), field("Expected total", expected), field("Float to keep", float)), grid, err, out,
    h("div.row.wrap", copyBtn(() => { const t = L.cashTotal(cur, counts); return [...t.rows.filter((r) => r.count).map((r) => `${L.denomLabel(r.value, cur)} × ${r.count} = ${L.fmtMinor(r.sub, cur)}`), `Total: ${L.fmtMinor(t.total, cur)}`].join("\n"); }, "Copy count"),
      btn("delete", "Clear counts", () => { for (const k of Object.keys(counts)) delete counts[k]; ctx.setPref("counts", counts); build(); }, "ghost sm")),
    h("p.small.muted", "Counted in whole cents, so totals are exact. Counts are kept on this device until you clear them."));
}

/* ========================================================= word search */
export function wordsearch(ctx) {
  const words = textarea({ rows: 6, value: "planet\ncomet\norbit\ngalaxy\nnebula\nrocket\nmoon\nstar\nmeteor\ncrater", "aria-label": "Words to hide, one per line" });
  const title = input({ value: "Space word search", "aria-label": "Puzzle title" });
  const size = num({ value: "12", "aria-label": "Grid size", inputmode: "numeric" });
  keep(ctx, { w: words, t: title, s: size });
  let diag = ctx.pref("diag", true), back = ctx.pref("back", false), puzzle = null, showAns = false;
  const err = errorBox(), view = h("div.r6-ws-wrap"), list = h("div.small");
  const draw = () => {
    if (!puzzle) return;
    const ans = new Set();
    if (showAns) for (const p of puzzle.placed) { const d = { E: [0, 1], S: [1, 0], SE: [1, 1], NE: [-1, 1], W: [0, -1], N: [-1, 0], NW: [-1, -1], SW: [1, -1] }[p.dir]; for (let i = 0; i < p.word.length; i++) ans.add(`${p.r + d[0] * i},${p.c + d[1] * i}`); }
    view.replaceChildren(h("div.r6-ws", { style: { "--n": puzzle.size }, role: "img", "aria-label": `Word search grid, ${puzzle.size} by ${puzzle.size}` }, ...puzzle.grid.flatMap((row, r) => row.map((ch, c) => h("span" + (ans.has(`${r},${c}`) ? ".on" : ""), ch)))));
    list.replaceChildren(h("strong", "Find: "), puzzle.placed.map((p) => p.word).sort().join(", "));
  };
  const make = () => {
    const n = Math.round(parseNum(size.value));
    const ws = L.wordSearch(words.value.split(/[\n,]/), { size: Number.isFinite(n) ? n : 12, diagonal: diag, backwards: back });
    if (!ws.placed.length) { err.show(ws.skipped.length ? `None of the words fit in a ${ws.size} × ${ws.size} grid. Make the grid bigger or the words shorter.` : "Add some words of 2 letters or more."); puzzle = null; view.replaceChildren(); list.replaceChildren(); return; }
    const sizeNote = Number.isFinite(n) && (n < 5 || n > 30) ? `Grids are 5 to 30 squares a side, so this one is ${ws.size} × ${ws.size}. ` : "";
    const shown = ws.skipped.slice(0, 40).join(", ") + (ws.skipped.length > 40 ? ` and ${ws.skipped.length - 40} more` : "");
    err.show(sizeNote + (ws.skipped.length ? `Didn't fit: ${shown}. Make the grid bigger, the words shorter or the list shorter (up to 60 words).` : ""));
    puzzle = ws; draw();
  };
  const printIt = (withAns) => {
    if (!puzzle) return;
    const grid = (g, hl) => `<table class="g">${g.map((row) => `<tr>${row.map((ch) => `<td${hl && ch === "." ? ' class="x"' : ""}>${ch === "." ? "" : ch}</td>`).join("")}</tr>`).join("")}</table>`;
    const words = puzzle.placed.map((p) => p.word).sort();
    printHTML(printPage(title.value || "Word search", `h1 { text-align: center; font-size: 20pt; } .g { border-collapse: collapse; margin: 0 auto; } .g td { width: ${Math.min(12, 170 / puzzle.size).toFixed(1)}mm; height: ${Math.min(12, 170 / puzzle.size).toFixed(1)}mm; text-align: center; font: 600 ${puzzle.size > 18 ? 10 : 14}pt ui-monospace, Consolas, monospace; } .w { columns: 3; margin: 10mm auto 0; max-width: 170mm; font-size: 12pt; } .ans { break-before: page; } .ans .g td { border: 1px solid #ccc; } .ans .g td.x { color: #fff; }`,
      `<h1>${escHTML(title.value || "Word search")}</h1>${grid(puzzle.grid)}<div class="w">${words.map((w) => `<div>☐ ${w}</div>`).join("")}</div>${withAns ? `<div class="ans"><h1>Answers</h1>${grid(puzzle.solution, true)}</div>` : ""}`));
  };
  make();
  return h("div.stack", field("Title", title), field("Words", words, "One per line; letters only (accents are dropped)"),
    h("div.grid2", field("Grid size", size, "5 to 30"), toggle("Diagonal words", diag, (v) => { diag = v; ctx.setPref("diag", v); }), toggle("Backwards words", back, (v) => { back = v; ctx.setPref("back", v); })),
    h("div.row.wrap", btn("shuffle", "Make puzzle", make, "primary"), btn("check", "Show answers", () => { showAns = !showAns; draw(); }, "ghost"), btn("file", "Print", () => printIt(false), "ghost"), btn("file", "Print with answers", () => printIt(true), "ghost"),
      copyBtn(() => (puzzle ? puzzle.grid.map((r) => r.join(" ")).join("\n") + "\n\n" + puzzle.placed.map((p) => p.word).sort().join(", ") : ""), "Copy as text")),
    err, view, list);
}
