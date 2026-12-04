// FreeTools round 3 (text3): line tools, word frequency, readability, Morse,
// NATO alphabet, Braille, fancy text, Unicode inspector, text tables,
// HTML ⇄ Markdown and text clean-up. Logic lives in lib/text3.js.
import { h, toast, downloadBlob, debounce, haptic } from "../../core/core.js";
import * as X from "../lib/text3.js";
import { offThread } from "../lib/guard.js";
import { markdown } from "../lib/text.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, copyText, copyBtn, shareRow, card, emptyNote, range, audio, table } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
const keep = (ctx, key, v) => ctx.setPref(key, v.length < 100000 ? v : "");
const clearBtn = (ta, after) => btn("delete", "Clear", () => { ta.value = ""; after && after(); ta.focus(); }, "ghost sm");

/* ================================================================== lines */
export function lines(ctx) {
  const ta = textarea({ rows: 12, value: fromInput(ctx, "text", "banana\napple\nCherry\napple\n\n  date  \nbanana"), "aria-label": "Lines", class: "mono" });
  const info = h("div.small.muted");
  const undo = [];
  let icase = ctx.pref("icase", true), regex = false;
  const filt = input({ placeholder: "Text to match", "aria-label": "Filter text" });
  const pre = input({ placeholder: "Prefix", "aria-label": "Prefix", value: ctx.pref("pre", "") });
  const suf = input({ placeholder: "Suffix", "aria-label": "Suffix", value: ctx.pref("suf", "") });
  const sep = input({ placeholder: "Separator", "aria-label": "Separator", value: ctx.pref("sep", ", ") });
  const undoBtn = btn("history", "Undo", () => { if (undo.length) { ta.value = undo.pop(); upd(); } }, "ghost sm");
  const upd = () => {
    keep(ctx, "text", ta.value);
    const L = X.splitLines(ta.value);
    const uniq = new Set(L.map((l) => (icase ? l.toLowerCase() : l))).size;
    info.textContent = ta.value ? `${fmtN(L.length)} lines · ${fmtN(uniq)} different · ${fmtN(L.filter((l) => !l.trim()).length)} empty` : "No text yet";
    undoBtn.disabled = !undo.length;
  };
  const run = async (op, extra = {}) => {
    try {
      // Regex filters run in a worker that is stopped after 2 s, so a pattern that backtracks can't freeze the page.
      const opts = { icase, regex, arg: filt.value, ...extra };
      const out = regex && (op === "keep" || op === "remove") && filt.value ? await offThread("./text3.js", "lineOp", [ta.value, op, opts], { key: "lines", timeout: 2000 }) : X.lineOp(ta.value, op, opts);
      if (out === ta.value) { toast("No change", { ms: 1200 }); return; }
      undo.push(ta.value); if (undo.length > 50) undo.shift();
      ta.value = out; haptic("tap"); upd();
    } catch (e) { toast(e.message); }
  };
  ta.addEventListener("input", upd);
  const A = (label, op, extra) => h("button.btn.sm", { type: "button", onclick: () => run(op, typeof extra === "function" ? extra() : extra) }, label);
  upd();
  return h("div.stack",
    ta, info,
    h("div.t3-actions",
      h("div.t3-group", h("div.t3-gl", "Sort"), A("A → Z", "sort"), A("Z → A", "sortDesc"), A("Natural (2 before 10)", "natural"), A("By number", "numeric"), A("By length", "length"), A("Reverse", "reverse"), A("Shuffle", "shuffle")),
      h("div.t3-group", h("div.t3-gl", "Tidy"), A("Remove duplicates", "dedupe"), A("Remove empty lines", "removeEmpty"), A("Trim spaces", "trim"), A("Number lines", "number"), A("Remove numbers", "unnumber"))),
    toggle("Ignore case (sorting, duplicates, filter)", icase, (v) => { icase = v; ctx.setPref("icase", v); upd(); }),
    card(h("h3", "Filter"), filt, h("div.row.wrap", toggle("Regular expression", regex, (v) => { regex = v; }), A("Keep matching lines", "keep"), A("Remove matching lines", "remove"))),
    card(h("h3", "Wrap, join & split"), h("div.grid3", field("Prefix", pre), field("Suffix", suf), field("Separator", sep)),
      h("div.row.wrap",
        A("Add prefix/suffix to each line", "prefix", () => { ctx.setPref("pre", pre.value); ctx.setPref("suf", suf.value); return { arg: pre.value, suffix: suf.value }; }),
        A("Join lines", "join", () => { ctx.setPref("sep", sep.value); return { arg: pre.value, suffix: suf.value, sep: sep.value.replace(/\\n/g, "\n").replace(/\\t/g, "\t") }; }),
        A("Split into lines", "split", () => ({ arg: pre.value, suffix: suf.value, sep: sep.value.trim() || sep.value }))),
      h("p.small.muted", "Tip: prefix ' suffix ' and separator , turns a column into 'a','b','c' for SQL. Type \\n or \\t in the separator for a new line or tab.")),
    h("div.row.wrap", undoBtn, copyBtn(() => ta.value, "Copy", "primary"), clearBtn(ta, upd)));
}

/* ========================================================= word frequency */
export function wordfreq(ctx) {
  const ta = textarea({ rows: 8, value: fromInput(ctx, "text", "Paste an article here to see which words it uses most. Words that appear often are shown first, and little words like 'the' can be hidden."), "aria-label": "Text" });
  let n = ctx.pref("n", 1), hide = ctx.pref("hide", true);
  const out = h("div");
  const sum = h("div.small.muted");
  let last = [];
  const calc = () => {
    keep(ctx, "text", ta.value);
    last = X.wordFreq(ta.value, { n, hideStop: hide });
    const total = X.words(ta.value).length;
    sum.textContent = `${fmtN(total)} words · ${fmtN(last.length)} different ${n === 1 ? "words" : "phrases"} shown`;
    if (!last.length) { out.replaceChildren(emptyNote("No words yet.")); return; }
    const max = last[0][1];
    out.replaceChildren(h("div.table-wrap", h("table.tbl.t3-freq", h("thead", h("tr", h("th", "#"), h("th", n === 1 ? "Word" : "Phrase"), h("th", "Count"), h("th", "%"), h("th.t3-barh", ""))),
      h("tbody", last.slice(0, 200).map(([w, c], i) => h("tr", h("td.muted", String(i + 1)), h("td", w), h("td.num", fmtN(c)), h("td.num", fmtN((c / Math.max(1, total)) * 100, { max: 1 })), h("td.t3-barc", h("span.t3-bar", { style: { width: (c / max) * 100 + "%" } }))))))),
      last.length > 200 ? h("p.small.muted", `Showing the top 200 of ${fmtN(last.length)}. The CSV has them all.`) : null);
  };
  ta.addEventListener("input", debounce(calc, 120));
  calc();
  return h("div.stack", ta,
    h("div.row.wrap", seg([[1, "Words"], [2, "2-word phrases"], [3, "3-word phrases"]], n, (v) => { n = v; ctx.setPref("n", v); calc(); }, "Phrase length"),
      toggle("Hide common little words", hide, (v) => { hide = v; ctx.setPref("hide", v); calc(); })),
    sum, out,
    h("div.row.wrap", btn("download", "Download CSV", () => downloadBlob(new Blob(["term,count\n" + last.map(([w, c]) => `"${w.replace(/"/g, '""')}",${c}`).join("\n")], { type: "text/csv" }), "word-frequency.csv"), "ghost sm"),
      copyBtn(() => last.map(([w, c]) => `${w}\t${c}`).join("\n"), "Copy list")));
}

/* ============================================================ readability */
export function readability(ctx) {
  const ta = textarea({ rows: 9, value: fromInput(ctx, "text", "Readability formulas count words, sentences and syllables. Short sentences and everyday words make text easier to read. This sentence, which goes on considerably longer than necessary and contains several unnecessarily complicated multisyllabic constructions, demonstrates the opposite."), "aria-label": "Text" });
  const res = h("div.stack");
  const calc = () => {
    keep(ctx, "text", ta.value);
    const r = X.readability(ta.value);
    if (!r) { res.replaceChildren(emptyNote("Paste some text to score it.")); return; }
    const g = (x) => (x < 1 ? "below grade 1" : x > 18 ? "post-graduate" : `grade ${fmtN(x, { max: 1 })}`);
    const avg = (r.fkGrade + r.fog + r.smog + r.coleman + r.ari) / 5;
    const preview = h("div.preview.t3-read");
    let pos = 0;
    const t = ta.value.slice(0, 50000);
    for (const s of r.list) {
      if (s.start >= t.length) break;
      if (s.start > pos) preview.append(t.slice(pos, s.start));
      const hard = s.words > 30 || (s.words > 14 && s.syllables / s.words > 1.9);
      const long = s.words > 20;
      preview.append(hard ? h("mark.t3-hard", { title: `${s.words} words: very hard` }, s.text) : long ? h("mark.t3-long", { title: `${s.words} words: long` }, s.text) : s.text);
      pos = s.start + s.text.length;
    }
    if (pos < t.length) preview.append(t.slice(pos));
    const nLong = r.list.filter((s) => s.words > 20).length;
    res.replaceChildren(
      h("div.t3-score", h("div.t3-score-v", fmtN(Math.max(0, Math.min(100, r.fleschRE)), { max: 0 })), h("div", h("div", h("strong", "Flesch reading ease")), h("div.muted", X.fleschLabel(r.fleschRE) + " · 0 hard, 100 easy"))),
      kvList([
        kv("Flesch-Kincaid grade", g(r.fkGrade)), kv("Gunning fog", g(r.fog)), kv("SMOG", g(r.smog)), kv("Coleman-Liau", g(r.coleman)), kv("Automated readability (ARI)", g(r.ari)),
        kv("Average of the grade levels", g(avg), { big: true }),
        kv("Words · sentences · syllables", `${fmtN(r.words)} · ${fmtN(r.sentences)} · ${fmtN(r.syllables)}`),
        kv("Words per sentence", fmtN(r.wordsPerSentence, { max: 1 })), kv("Syllables per word", fmtN(r.syllablesPerWord, { max: 2 })),
        kv("Complex words (3+ syllables)", `${fmtN(r.complex)} (${fmtN((r.complex / r.words) * 100, { max: 0 })}%)`)]),
      h("div.row.wrap.small", h("span", h("mark.t3-long", "Long sentence"), " over 20 words"), h("span", h("mark.t3-hard", "Very hard"), " over 30 words, or long with many long words"), h("span.muted", `${nLong} long`)),
      preview,
      shareRow(() => `Flesch reading ease ${r.fleschRE} (${X.fleschLabel(r.fleschRE)}), grade level about ${fmtN(avg, { max: 1 })}`),
      h("p.small.muted", "Formulas are designed for English. They measure sentence and word length, not whether the text makes sense."));
  };
  ta.addEventListener("input", debounce(calc, 150));
  calc();
  return h("div.stack", ta, res);
}

/* ================================================================== morse */
export function morse(ctx) {
  const txt = textarea({ rows: 4, value: ctx.pref("text", "SOS"), "aria-label": "Text", placeholder: "Text" });
  const code = textarea({ rows: 4, "aria-label": "Morse code", placeholder: "... --- ...", class: "mono t3-morse" });
  let wpm = ctx.pref("wpm", 18), freq = ctx.pref("freq", 650), stopFn = null;
  const flash = h("div.t3-flash", { "aria-hidden": "true" });
  const state = h("div.small.muted");
  const fromText = () => { ctx.setPref("text", txt.value); code.value = X.toMorse(txt.value); };
  const fromCode = () => { txt.value = X.fromMorse(code.value); ctx.setPref("text", txt.value); };
  txt.addEventListener("input", fromText);
  code.addEventListener("input", fromCode);
  const stop = () => { if (stopFn) stopFn(); stopFn = null; flash.classList.remove("on", "show"); state.textContent = ""; playB.disabled = flashB.disabled = false; };
  ctx.cleanup(stop);
  const play = (mode) => {
    stop();
    const sched = X.morseTiming(code.value, wpm);
    if (!sched.length) return toast("Nothing to play");
    playB.disabled = flashB.disabled = true;
    state.textContent = mode === "sound" ? "Playing…" : "Flashing…";
    const timers = [];
    let t = 0;
    if (mode === "sound") {
      const c = audio();
      if (!c) { toast("Sound isn't available here"); stop(); return; }
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = freq; o.type = "sine"; g.gain.value = 0;
      o.connect(g); g.connect(c.destination);
      const t0 = c.currentTime + 0.05;
      for (const s of sched) {
        if (s.on) { g.gain.setValueAtTime(0, t0 + t); g.gain.linearRampToValueAtTime(0.5, t0 + t + 0.004); g.gain.setValueAtTime(0.5, t0 + t + s.dur - 0.004); g.gain.linearRampToValueAtTime(0, t0 + t + s.dur); }
        t += s.dur;
      }
      o.start(t0); o.stop(t0 + t + 0.05);
      timers.push(setTimeout(stop, (t + 0.1) * 1000));
      stopFn = () => { timers.forEach(clearTimeout); try { g.gain.cancelScheduledValues(0); g.gain.value = 0; o.stop(); } catch {} };
    } else {
      flash.classList.add("show");
      for (const s of sched) { const on = s.on; timers.push(setTimeout(() => flash.classList.toggle("on", on), t * 1000)); t += s.dur; }
      timers.push(setTimeout(stop, (t + 0.3) * 1000));
      stopFn = () => timers.forEach(clearTimeout);
    }
  };
  const playB = btn("play", "Play sound", () => play("sound"), "primary");
  const flashB = btn("sun", "Flash light", () => play("flash"));
  flash.addEventListener("click", stop);
  const wpmL = h("span", `${wpm} WPM`), fL = h("span", `${freq} Hz`);
  fromText();
  return h("div.stack.narrow",
    field("Text", txt), field("Morse (spaces between letters, / between words)", code),
    h("div.row.wrap", playB, flashB, btn("stop", "Stop", stop, "ghost"), copyBtn(() => code.value, "Copy Morse")),
    state,
    h("div.grid2",
      field(h("span", "Speed ", wpmL), range(5, 40, 1, wpm, (v) => { wpm = v; wpmL.textContent = `${v} WPM`; ctx.setPref("wpm", v); }, "Speed in words per minute")),
      field(h("span", "Tone ", fL), range(300, 1200, 10, freq, (v) => { freq = v; fL.textContent = `${v} Hz`; ctx.setPref("freq", v); }, "Tone frequency"))),
    h("details", h("summary", "Morse alphabet"), h("div.t3-mtab", Object.entries(X.MORSE).map(([k, v]) => h("button.t3-mcell", { type: "button", onclick: () => { txt.value += k; fromText(); } }, h("b", k), h("span.mono", v))))),
    flash);
}

/* =================================================================== NATO */
export function nato(ctx) {
  const inp = input({ value: ctx.pref("text", "FreeTools 42"), "aria-label": "Text to spell", placeholder: "Type a word, name or code" });
  let icao = ctx.pref("icao", false);
  const cards = h("div.t3-nato");
  const back = textarea({ rows: 3, "aria-label": "Phonetic words", placeholder: "Paste words like Hotel Echo Lima Lima Oscar" });
  const backOut = h("div.kv-v.big.mono");
  const calc = () => {
    ctx.setPref("text", inp.value);
    const list = X.toNato(inp.value, { icao });
    cards.replaceChildren(...list.map((x) => (x.ch === " " ? h("div.t3-nsp") : h("div.t3-ncard" + (x.word ? "" : ".unk"), h("div.t3-nch", x.ch), h("div.t3-nw", x.word || "—")))));
  };
  inp.addEventListener("input", calc);
  back.addEventListener("input", () => { backOut.textContent = X.fromNato(back.value) || "—"; });
  const say = () => {
    if (!("speechSynthesis" in window)) return toast("This browser can't speak.");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(X.natoString(inp.value, { icao }).replace(/\s*\/\s*/g, ", ... "));
    u.rate = 0.85; u.lang = "en-US";
    speechSynthesis.speak(u);
  };
  ctx.cleanup(() => { try { speechSynthesis.cancel(); } catch {} });
  calc();
  backOut.textContent = "—";
  return h("div.stack",
    inp,
    h("div.row.wrap", btn("volume", "Speak", say, "primary"), copyBtn(() => X.natoString(inp.value, { icao }), "Copy"),
      toggle("Radio numbers (Tree, Fife, Niner)", icao, (v) => { icao = v; ctx.setPref("icao", v); calc(); })),
    cards,
    card(h("h3", "Phonetic words → letters"), back, backOut));
}

/* ================================================================ braille */
export function braille(ctx) {
  const txt = textarea({ rows: 4, value: ctx.pref("text", "Hello World 2026"), "aria-label": "Text" });
  const br = textarea({ rows: 4, "aria-label": "Braille", class: "t3-braille" });
  const fromText = () => { ctx.setPref("text", txt.value); br.value = X.toBraille(txt.value); };
  txt.addEventListener("input", fromText);
  br.addEventListener("input", () => { txt.value = X.fromBraille(br.value); ctx.setPref("text", txt.value); });
  fromText();
  const legend = [["⠠", "Capital sign: next letter is a capital"], ["⠠⠠", "Whole word in capitals"], ["⠼", "Number sign: a-j are now 1-0"], ["⠰", "Letter sign: back to letters after a number"]];
  return h("div.stack.narrow",
    field("Text", txt), field("Braille (grade 1, uncontracted)", br),
    h("div.row.wrap", copyBtn(() => br.value, "Copy Braille", "primary"), copyBtn(() => txt.value, "Copy text")),
    h("details", h("summary", "Signs used"), kvList(legend.map(([a, b]) => kv(b, a, { big: true })))),
    h("p.small.muted", "Grade 1 spells every letter. Most printed Braille in English uses grade 2 contractions, which this tool doesn't produce. Braille characters on screen are for sighted readers; embossers and Braille displays have their own translators."));
}

/* ============================================================= fancy text */
export function fancytext(ctx) {
  const inp = input({ value: ctx.pref("text", "Fancy Text 123"), "aria-label": "Your text", placeholder: "Type something" });
  const list = h("div.t3-fancy");
  const calc = () => {
    ctx.setPref("text", inp.value);
    const t = inp.value || "Fancy Text 123";
    list.replaceChildren(...X.FANCY.map(([id, name, f]) => {
      const out = f(t);
      return h("button.t3-fitem", { type: "button", title: "Copy " + name, onclick: () => copyText(out, name + " copied") }, h("span.t3-fname", name), h("span.t3-fout", out));
    }));
  };
  inp.addEventListener("input", calc);
  calc();
  return h("div.stack", inp, h("p.small.muted", "Tap a style to copy it."), list,
    h("p.small.muted", "These are special Unicode characters, not fonts. Search engines and screen readers may not read them as normal words, so avoid them for important text."));
}

/* ================================================================ unicode */
export function unicode(ctx) {
  const ta = textarea({ rows: 5, value: fromInput(ctx, "text", "Café ☕ 😀​ hidden space"), "aria-label": "Text" });
  const sum = h("div");
  const list = h("div");
  const MAX = 1500;
  const calc = () => {
    keep(ctx, "text", ta.value);
    const t = ta.value;
    // Only the shown rows are inspected one by one, so a multi-megabyte paste stays fast.
    const all = X.inspect(t, MAX);
    const total = X.countCodePoints(t);
    const inv = { length: X.countInvisible(t) };
    let graphemes = total;
    try { if (t.length < 2e6) { graphemes = 0; for (const _ of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)) graphemes++; } } catch { graphemes = total; }
    sum.replaceChildren(kvList([
      kv("Code points", fmtN(total)), kv("Characters as seen (graphemes)", fmtN(graphemes)), kv("UTF-16 units (JavaScript length)", fmtN(t.length)),
      kv("UTF-8 bytes", fmtN(new TextEncoder().encode(t).length)),
      kv("Invisible or unusual spaces", inv.length ? `${fmtN(inv.length)} found` : "none", { big: inv.length > 0 })]),
      inv.length ? h("div.row.wrap", btn("check", `Remove ${fmtN(inv.length)} invisible character${inv.length > 1 ? "s" : ""}`, () => { ta.value = X.cleanInvisible(ta.value); calc(); toast("Cleaned"); }, "primary"),
        copyBtn(() => X.cleanInvisible(ta.value), "Copy cleaned text")) : null);
    const rows = all.map((c) => h("tr" + (c.invisible ? ".t3-inv" : ""),
      h("td.t3-uch", c.invisible || /\p{M}/u.test(c.ch) ? h("span.t3-ph", c.invisible ? "⍽" : "◌" + c.ch) : c.ch),
      h("td.mono", c.code), h("td", c.name || c.catName, c.invisible ? h("span.badge.t3-badge", "invisible") : null),
      h("td.mono.small", c.utf8), h("td.mono.small", c.html), h("td.mono.small", c.js)));
    list.replaceChildren(all.length ? h("div.table-wrap.t3-uwrap", h("table.tbl.t3-utab", h("thead", h("tr", ...["Char", "Code", "What", "UTF-8", "HTML", "JS"].map((x) => h("th", x)))), h("tbody", rows))) : emptyNote("Paste text to inspect it."),
      total > MAX ? h("p.small.muted", `Showing the first ${MAX} of ${fmtN(total)} characters.`) : null);
  };
  ta.addEventListener("input", debounce(calc, 150));
  calc();
  return h("div.stack", ta, sum, list, h("p.small.muted", "Tap any value in the summary to copy it. Invisible characters are sometimes used to fingerprint or break copied text."));
}

/* ================================================================= tables */
export function texttable(ctx) {
  const ta = textarea({ rows: 7, value: fromInput(ctx, "text", "Fruit\tColour\tPrice\nApple\tRed\t0.40\nBanana\tYellow\t0.25\nKiwi\tGreen\t0.60"), "aria-label": "Cells", class: "mono" });
  let style = ctx.pref("style", "markdown"), align = ctx.pref("align", "left"), header = ctx.pref("header", true);
  const out = h("pre.t3-out.mono");
  const info = h("div.small.muted");
  const calc = () => {
    keep(ctx, "text", ta.value);
    const rows = X.parseCells(ta.value);
    info.textContent = rows.length ? `${fmtN(rows.length)} rows × ${X.maxOf(rows.map((r) => r.length), 0)} columns${X.isMarkdownTable(ta.value) ? " (read as a Markdown table)" : ""}` : "";
    out.textContent = rows.length ? X.renderTable(rows, { style, align, header }) : "";
  };
  ta.addEventListener("input", debounce(calc, 80));
  calc();
  return h("div.stack",
    ta, info,
    seg([["markdown", "Markdown"], ["ascii", "ASCII"], ["box", "Box lines"], ["html", "HTML"], ["wiki", "Wiki"], ["latex", "LaTeX"], ["csv", "CSV"], ["tsv", "Tabs"]], style, (v) => { style = v; ctx.setPref("style", v); calc(); }, "Output style"),
    h("div.row.wrap", seg([["left", "Left"], ["center", "Centre"], ["right", "Right"]], align, (v) => { align = v; ctx.setPref("align", v); calc(); }, "Alignment"),
      toggle("First row is a header", header, (v) => { header = v; ctx.setPref("header", v); calc(); })),
    out,
    h("div.row.wrap", copyBtn(() => out.textContent, "Copy table", "primary"), btn("upload", "Use as input", () => { ta.value = out.textContent; calc(); }, "ghost sm"), clearBtn(ta, calc)));
}

/* ======================================================= HTML ⇄ Markdown */
export function htmlmd(ctx) {
  let dir = ctx.pref("dir", "h2m");
  const src = textarea({ rows: 10, value: ctx.pref("src", '<h2>Hello</h2>\n<p>This is <strong>bold</strong>, <em>italic</em> and a <a href="https://example.com">link</a>.</p>\n<ul><li>One</li><li>Two</li></ul>'), "aria-label": "Input", class: "mono" });
  const out = textarea({ rows: 10, readonly: true, "aria-label": "Output", class: "mono" });
  const view = h("div.md-view.t3-mdview");
  const srcL = h("span"), outL = h("span");
  const calc = () => {
    keep(ctx, "src", src.value);
    srcL.textContent = dir === "h2m" ? "HTML" : "Markdown";
    outL.textContent = dir === "h2m" ? "Markdown" : "HTML";
    const md = dir === "h2m" ? X.htmlToMarkdown(src.value) : src.value;
    out.value = dir === "h2m" ? md : markdown(src.value);
    view.innerHTML = markdown(md); // markdown() escapes all text and only allows safe link schemes
  };
  src.addEventListener("input", debounce(calc, 120));
  calc();
  const dirSeg = seg([["h2m", "HTML → Markdown"], ["m2h", "Markdown → HTML"]], dir, (v) => { dir = v; ctx.setPref("dir", v); calc(); }, "Direction");
  return h("div.stack",
    dirSeg,
    h("div.t3-two", field(srcL, src), field(outL, out)),
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"), btn("sort", "Swap", () => { src.value = out.value; dir = dir === "h2m" ? "m2h" : "h2m"; ctx.setPref("dir", dir); dirSeg.value = dir; calc(); }, "ghost sm"),
      btn("download", "Download", () => downloadBlob(new Blob([out.value], { type: "text/plain" }), dir === "h2m" ? "converted.md" : "converted.html"), "ghost sm")),
    h("details", { open: true }, h("summary", "Preview"), view),
    h("p.small.muted", "Scripts, styles and forms in pasted HTML are dropped. The preview never runs code from the input."));
}

/* ============================================================ text clean */
export function textclean(ctx) {
  const ta = textarea({ rows: 8, value: fromInput(ctx, "text", "This line was  broken by a\nPDF copy, with “smart quotes” — and odd spaces.\n\n\n\nCafé · naïve"), "aria-label": "Text" });
  const out = textarea({ rows: 8, readonly: true, "aria-label": "Cleaned text" });
  const on = ctx.pref("ops", { joinLines: true, collapseSpaces: true, trimLines: true, blankLines: true, oddSpaces: true, quotes: true });
  const info = h("div.small.muted");
  const calc = () => {
    keep(ctx, "text", ta.value);
    ctx.setPref("ops", on);
    out.value = X.cleanText(ta.value, on);
    info.textContent = `${fmtN([...ta.value].length)} → ${fmtN([...out.value].length)} characters`;
  };
  ta.addEventListener("input", debounce(calc, 80));
  calc();
  return h("div.stack",
    ta,
    h("div.t3-opts", X.CLEAN_OPS.map(([k, label, sub]) => toggle(label, !!on[k], (v) => { on[k] = v; calc(); }, sub || undefined))),
    info, out,
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"), btn("upload", "Use as input", () => { ta.value = out.value; calc(); }, "ghost sm"), clearBtn(ta, calc)));
}
