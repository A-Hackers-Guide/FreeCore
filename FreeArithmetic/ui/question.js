// Renders one Problem and the right answer input for its answer kind:
// big choice tiles, select-all, tap-to-order, < = > buttons, or a text box with an
// on-screen keypad (digits, fractions, algebra, time...) and a live math preview.
//   const qv = questionView(problem, { onSubmit, area, category, compact })
//   qv.el, qv.value(), qv.focus(), qv.lock(), qv.clear(), qv.setValue(v)
import { h, icon, device } from "../../core/core.js";
import { md, inline } from "../engine/render.js";
import { renderVisual } from "../engine/visual.js";
import { exprToTex } from "../engine/check.js";
import { setting } from "./store.js";
import { canListen, listen, spokenToAnswer, sayMarkup, canSpeak, VOICE_NOTE } from "./fx.js";
import { answerBoxEnter } from "./enterkey.js";

const ACCENTS = {
  spanish: "á é í ó ú ñ ü ¿ ¡", french: "é è ê à â ç î ô û ë ï œ", german: "ä ö ü ß", italian: "à è é ì ò ù",
  portuguese: "á â ã à ç é ê í ó ô õ ú", latin: "ā ē ī ō ū", esl: "", japanese: "", chinese: "ā á ǎ à ē é ě è ī í ǐ ì ō ó ǒ ò ū ú ǔ ù ǖ ǘ ǚ ǜ",
};
const KIND_KEYPAD = { num: "num", frac: "frac", money: "money", expr: "expr", eq: "expr", set: "list", list: "list", tuple: "list", ineq: "ineq", time: "time", complex: "complex", matrix: "matrix", text: "text" };

function keysFor(kind, vars = ["x"]) {
  const v = vars.length ? vars : ["x"];
  const digits = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "−"];
  switch (kind) {
    case "num": return [digits, ["/"]];
    case "money": return [digits.slice(0, 11), ["$"]];
    case "frac": return [digits, ["/", "␣"]];
    case "list": return [digits, ["/", ",", "(", ")", "√"]];
    case "ineq": return [digits, ["/", v[0], "<", ">", "≤", "≥"]];
    case "time": return [digits.slice(0, 10), [":"]];
    case "complex": return [digits, ["i", "+", "/", "√"]];
    case "matrix": return [digits, ["[", "]", ",", ";", "/"]];
    case "expr": return [digits, [...v.slice(0, 3), "+", "×", "÷", "^", "(", ")", "√", "π", ...(kind === "eq" ? ["="] : [])]];
  }
  return null;
}
const KEY_TEXT = { "−": "-", "×": "*", "÷": "/", "␣": " ", "√": "sqrt(", "π": "pi" };

export function questionView(p, { onSubmit, area, category, compact = false, autoFocus = true } = {}) {
  const a = p.a;
  const root = h("div.qv" + (compact ? ".compact" : ""));
  const qBox = h("div.qv-q", { html: md(p.q) });
  root.append(qBox);
  if (p.visual) {
    let svg = "";
    try { svg = renderVisual(p.visual, { math: inline }); } catch {}
    if (svg) root.append(h("div.qv-visual", { html: svg }));
  }
  let value = () => "", focus = () => {}, lock = () => {}, clearIt = () => {}, setValue = () => {};
  const submit = () => onSubmit && onSubmit(value());

  if (a.kind === "choice" || a.kind === "multi") {
    const multi = a.kind === "multi";
    const sel = new Set();
    const grid = h("div.qv-choices" + (p.choices.some((c) => c.length > 60) ? ".long" : ""), { role: multi ? "group" : "radiogroup", "aria-label": "Answer choices" });
    const btns = p.choices.map((c, i) => {
      const b = h("button.qv-choice", { type: "button", role: multi ? "checkbox" : "radio", "aria-checked": "false", dataset: { i },
        onclick: () => {
          if (b.disabled) return;
          if (multi) { sel.has(i) ? sel.delete(i) : sel.add(i); }
          else { sel.clear(); sel.add(i); }
          btns.forEach((x, j) => { x.classList.toggle("on", sel.has(j)); x.setAttribute("aria-checked", String(sel.has(j))); });
          if (!multi && setting("autoNext") !== false && !compact) setTimeout(submit, 120);
        } },
        h("span.qv-key", String.fromCharCode(65 + i)), h("span.qv-ct", { html: inline(c) }));
      return b;
    });
    grid.append(...btns);
    root.append(grid);
    if (multi) root.append(h("p.small.muted.qv-tip", "Select all that apply."));
    value = () => (multi ? [...sel].sort((x, y) => x - y) : sel.size ? [...sel][0] : "");
    focus = () => btns[0] && btns[0].focus({ preventScroll: true });
    lock = (correct) => btns.forEach((b, j) => {
      b.disabled = true;
      if (correct != null) {
        const right = multi ? a.indices.includes(j) : j === a.index;
        b.classList.toggle("right", right);
        b.classList.toggle("wrong", sel.has(j) && !right);
      }
    });
    clearIt = () => { sel.clear(); btns.forEach((b) => { b.disabled = false; b.className = "qv-choice"; b.setAttribute("aria-checked", "false"); }); };
    root._keys = (e) => {
      const k = e.key.toUpperCase();
      const idx = /^[1-9]$/.test(k) ? +k - 1 : /^[A-F]$/.test(k) && e.target.tagName !== "INPUT" ? k.charCodeAt(0) - 65 : -1;
      if (idx >= 0 && btns[idx]) { btns[idx].click(); e.preventDefault(); }
    };
  } else if (a.kind === "order") {
    const picked = [];
    const pool = h("div.qv-order-pool");
    const row = h("ol.qv-order-row", { "aria-label": "Your order" });
    const tiles = p.choices.map((c, i) => h("button.qv-tile", { type: "button", html: inline(c), onclick: () => { if (picked.includes(i)) return; picked.push(i); draw(); } }));
    const draw = () => {
      tiles.forEach((t, i) => { t.hidden = picked.includes(i); });
      row.replaceChildren(...picked.map((i, k) => h("li", h("button.qv-tile.in", { type: "button", title: "Tap to remove", html: inline(p.choices[i]), onclick: () => { picked.splice(k, 1); draw(); } }))));
      if (!picked.length) row.append(h("li.qv-order-empty", "Tap the items below in the right order."));
    };
    pool.append(...tiles);
    draw();
    root.append(row, pool, h("div.row.qv-order-tools", h("button.btn.ghost.sm", { type: "button", onclick: () => { picked.length = 0; draw(); } }, "Start over")));
    value = () => picked.slice();
    focus = () => tiles[0] && tiles[0].focus({ preventScroll: true });
    lock = () => root.querySelectorAll("button").forEach((b) => (b.disabled = true));
    clearIt = () => { picked.length = 0; root.querySelectorAll("button").forEach((b) => (b.disabled = false)); draw(); };
  } else if (a.kind === "compare") {
    let v = "";
    const btns = ["<", "=", ">"].map((s) => h("button.qv-cmp", { type: "button", "aria-label": { "<": "less than", "=": "equal to", ">": "greater than" }[s],
      onclick: () => { v = s; btns.forEach((b) => b.classList.toggle("on", b === btn(s))); if (setting("autoNext") !== false && !compact) setTimeout(submit, 120); } }, s));
    const btn = (s) => btns[["<", "=", ">"].indexOf(s)];
    root.append(h("div.qv-cmps", btns));
    value = () => v;
    focus = () => btns[0].focus({ preventScroll: true });
    lock = () => btns.forEach((b) => (b.disabled = true));
    clearIt = () => { v = ""; btns.forEach((b) => { b.disabled = false; b.classList.remove("on"); }); };
    root._keys = (e) => { if (e.target.tagName === "INPUT") return; if (e.key === "<" || e.key === ">" || e.key === "=") { btn(e.key).click(); e.preventDefault(); } };
  } else {
    // Typed answer with keypad.
    const kp = p.keypad && KIND_KEYPAD[p.keypad] ? p.keypad : KIND_KEYPAD[a.kind] || "text";
    const vars = a.vars || [];
    const isMath = kp !== "text";
    const input = h("input.input.qv-input" + (isMath ? ".math-in" : ""), {
      type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "done",
      inputmode: kp === "num" || kp === "frac" || kp === "money" || kp === "time" ? (device.touch && setting("keypad") !== "system" ? "none" : "decimal") : (isMath && device.touch && setting("keypad") !== "system" ? "none" : "text"),
      "aria-label": "Your answer", placeholder: placeholderFor(a, kp),
      // Once answered (read-only) Enter is left to the session ("Got it" / "Next");
      // an IME's Enter confirms its candidate; a held key's repeat never submits.
      onkeydown: (e) => { const act = answerBoxEnter(e, input.readOnly); if (act === "pass") return; e.preventDefault(); if (act === "submit") submit(); },
      oninput: () => preview(),
    });
    const prev = h("div.qv-preview", { "aria-live": "polite" });
    const preview = () => {
      const v = input.value.trim();
      if (!v || kp === "text" || kp === "num" || kp === "money" || kp === "time") { prev.innerHTML = ""; return; }
      try {
        let texs = v;
        if (kp === "expr" && !v.includes("=")) texs = exprToTex(v);
        else if (v.includes("=") && kp === "expr") texs = v.split("=").map((x) => exprToTex(x)).join(" = ");
        else if (kp === "frac") texs = v.replace(/^(-?)(\d+)\s+(\d+)\/(\d+)$/, "$1$2\\frac{$3}{$4}").replace(/^(-?\d+)\/(\d+)$/, "\\frac{$1}{$2}");
        else texs = v.replace(/sqrt\(([^)]*)\)/g, "\\sqrt{$1}").replace(/\^(\d+|\([^)]*\))/g, "^{$1}").replace(/<=/g, "\\le ").replace(/>=/g, "\\ge ");
        prev.innerHTML = `<span class="small muted">You typed:</span> ` + inline("$" + texs + "$");
      } catch { prev.innerHTML = ""; }
    };
    const line = h("div.qv-line", p.prompt ? h("span.qv-prompt", { html: inline(p.prompt) }) : null, input,
      p.unit || a.unit ? h("span.qv-unit", { html: inline(p.unit || a.unit) }) : null);
    const tools = h("div.qv-tools");
    if (canListen) tools.append(h("button.icon-btn.sm", { type: "button", title: "Answer by voice. " + VOICE_NOTE, "aria-label": "Answer by voice", html: icon("mic"),
      onclick: async (e) => {
        const b = e.currentTarget; b.classList.add("on");
        try { const t = await listen(area === "languages" ? langOf(category) : "en-US"); if (t) { input.value = kp === "text" ? t : spokenToAnswer(t); preview(); input.focus(); } }
        catch (err) { input.placeholder = err.message; }
        b.classList.remove("on");
      } }));
    root.append(line, prev);
    // accent keys for languages
    const acc = area === "languages" && ACCENTS[category] ? ACCENTS[category].split(" ").filter(Boolean) : [];
    const keys = keysFor(kp === "expr" && a.kind === "eq" ? "expr" : kp, vars);
    const insert = (txt) => {
      const s = input.selectionStart ?? input.value.length, e2 = input.selectionEnd ?? input.value.length;
      input.value = input.value.slice(0, s) + txt + input.value.slice(e2);
      const pos = s + txt.length;
      try { input.setSelectionRange(pos, pos); } catch {}
      preview();
    };
    if (acc.length) root.append(h("div.qv-accents", acc.map((c) => h("button.qv-key-btn.sm", { type: "button", onclick: () => { insert(c); input.focus(); } }, c))));
    let pad = null;
    if (keys && setting("keypad") !== "off") {
      const [dig, extra] = keys;
      pad = h("div.qv-pad", { role: "group", "aria-label": "Keypad" },
        h("div.qv-pad-digits", dig.map((k) => h("button.qv-key-btn", { type: "button", onclick: () => { insert(KEY_TEXT[k] ?? k); } }, k))),
        h("div.qv-pad-extra", extra.map((k) => h("button.qv-key-btn.op", { type: "button", onclick: () => { insert(KEY_TEXT[k] ?? k); } }, k)),
          h("button.qv-key-btn.op", { type: "button", "aria-label": "Delete", onclick: () => {
            const s = input.selectionStart ?? input.value.length;
            if (s > 0) { input.value = input.value.slice(0, s - 1) + input.value.slice(input.selectionEnd ?? s); try { input.setSelectionRange(s - 1, s - 1); } catch {} preview(); }
          } }, "⌫")));
      const showPad = setting("keypad") === "on" || (setting("keypad") === "auto" && (device.touch || device.form === "tv" || device.input === "gamepad"));
      pad.hidden = !showPad;
      const sysMode = kp === "num" || kp === "frac" || kp === "money" || kp === "time" ? "decimal" : "text";
      if (!showPad) input.inputMode = sysMode;
      tools.append(h("button.icon-btn.sm", { type: "button", title: "Keypad", "aria-label": "Show or hide keypad", html: icon("grid"),
        onclick: () => { pad.hidden = !pad.hidden; input.inputMode = pad.hidden ? sysMode : device.touch ? "none" : sysMode; input.focus(); } }));
    } else if (isMath) {
      input.inputMode = kp === "num" || kp === "frac" || kp === "money" || kp === "time" ? "decimal" : "text";
      root.append(pad);
    }
    line.append(tools);
    value = () => input.value;
    focus = () => { if (!device.touch || !pad || pad.hidden) input.focus({ preventScroll: true }); else input.focus({ preventScroll: true }); };
    lock = () => { input.readOnly = true; root.querySelectorAll(".qv-pad button, .qv-accents button").forEach((b) => (b.disabled = true)); };
    clearIt = () => { input.readOnly = false; input.value = ""; preview(); root.querySelectorAll("button").forEach((b) => (b.disabled = false)); };
    setValue = (v) => { input.value = v; preview(); };
  }
  if (canSpeak) qBox.prepend(h("button.icon-btn.sm.qv-say", { type: "button", title: "Read aloud", "aria-label": "Read the question aloud", html: icon("volume"), onclick: () => readAloud() }));
  const readAloud = () => sayMarkup(p.q + (p.choices && p.a.kind !== "order" ? ". " + p.choices.map((c, i) => String.fromCharCode(65 + i) + ": " + c).join(". ") : ""));
  if (setting("readAloud")) setTimeout(readAloud, 250);
  if (autoFocus) setTimeout(() => focus(), 30);
  return { el: root, value, focus, lock, clear: clearIt, setValue, readAloud, keys: root._keys };
}

function placeholderFor(a, kp) {
  switch (kp) {
    case "frac": return a.mixed || a.mixedOnly ? "e.g. 2 1/3" : "e.g. 3/4";
    case "money": return "e.g. 2.50";
    case "time": return "e.g. 3:15";
    case "list": return a.kind === "tuple" ? "e.g. (2, -3)" : "separate with commas";
    case "ineq": return `e.g. ${a.v || "x"} > 3`;
    case "complex": return "e.g. 3 - 4i";
    case "matrix": return "e.g. [[1,2],[3,4]]";
    case "expr": return a.kind === "eq" ? "e.g. y = 2x + 3" : a.noVars ? "e.g. 3sqrt(2)" : "type an expression";
    case "text": return "type your answer";
  }
  return "";
}
const LANG = { spanish: "es-ES", french: "fr-FR", german: "de-DE", italian: "it-IT", portuguese: "pt-BR", japanese: "ja-JP", chinese: "zh-CN", latin: "it-IT", esl: "en-US" };
const langOf = (cat) => LANG[cat] || "en-US";
