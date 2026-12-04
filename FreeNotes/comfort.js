// Reading & writing comfort (accessibility): dyslexia-friendly font, letter /
// word / line spacing, line length, paragraph spacing, a tinted page and a
// reading ruler that follows the pointer or caret. Applies to note text
// (editor, preview, outline, journal). Saved per device in localStorage
// "freenotes.comfort"; the suite-wide font/contrast settings still apply.
import { h, dialog, toast } from "../core/core.js";
import { prefs } from "./store.js";

export const DEFAULTS = { font: "", letter: 0, word: 0, line: 0, width: "", para: false, tint: "", ruler: false, align: "" };
const FONTS = [["", "App default"], ["readable", "Clear sans (Atkinson / Lexend / Verdana if installed)"], ["dyslexic", "Dyslexia-friendly (OpenDyslexic if installed)"], ["serif", "Serif (book-like)"], ["mono", "Monospace"]];
const TINTS = [["", "None"], ["cream", "Cream"], ["blue", "Soft blue"], ["green", "Soft green"], ["rose", "Rose"], ["grey", "Grey"]];
export const PRESETS = {
  dyslexia: { font: "dyslexic", letter: 2, word: 2, line: 2, width: "narrow", para: true, tint: "cream", ruler: false, align: "left" },
  lowvision: { font: "readable", letter: 1, word: 1, line: 2, width: "wide", para: true, tint: "", ruler: false, align: "left" },
  focus: { font: "", letter: 0, word: 0, line: 1, width: "narrow", para: false, tint: "", ruler: true, align: "" },
};
export const comfort = () => ({ ...DEFAULTS, ...(prefs.get("comfort", {}) || {}) });

export function applyComfort(c = comfort()) {
  const r = document.documentElement;
  r.dataset.nfFont = c.font || "";
  r.dataset.nfTint = c.tint || "";
  r.dataset.nfPara = c.para ? "1" : "";
  r.dataset.nfAlign = c.align || "";
  r.style.setProperty("--nf-ls", [0, 0.03, 0.06, 0.1][c.letter | 0] + "em");
  r.style.setProperty("--nf-ws", [0, 0.08, 0.16, 0.28][c.word | 0] + "em");
  r.style.setProperty("--nf-lh", String([0, 1.8, 2.0, 2.3][c.line | 0] || ""));
  r.style.setProperty("--nf-measure", c.width === "narrow" ? "62ch" : c.width === "wide" ? "90ch" : "");
  if (!c.line) r.style.removeProperty("--nf-lh");
  if (!c.width) r.style.removeProperty("--nf-measure");
  setRuler(!!c.ruler);
}

/* ------------------------------------------------------------ the ruler */
let ruler = null, rulerOff = null;
function setRuler(on) {
  if (!on) { if (rulerOff) rulerOff(); rulerOff = null; ruler?.remove(); ruler = null; return; }
  if (ruler) return;
  ruler = h("div.nf-ruler", { "aria-hidden": "true", hidden: true });
  document.body.append(ruler);
  const place = (y, target) => {
    const area = target && target.closest && target.closest(".md, .note-body, .ol-text, .ol-input");
    if (!area) { ruler.hidden = true; return; }
    const lh = parseFloat(getComputedStyle(area).lineHeight) || 26;
    ruler.hidden = false;
    ruler.style.top = Math.round(y - lh * 0.6) + "px";
    ruler.style.height = Math.round(lh * 1.2) + "px";
  };
  const move = (e) => place(e.clientY, e.target);
  const key = (e) => {
    const t = e.target;
    if (!t || t.tagName !== "TEXTAREA") return;
    // caret line: rough estimate from line count up to the caret
    const before = t.value.slice(0, t.selectionStart);
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 26;
    const rr = t.getBoundingClientRect();
    const line = before.split("\n").length - 1;
    place(rr.top + parseFloat(getComputedStyle(t).paddingTop || 0) + line * lh + lh / 2 - t.scrollTop, t);
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("keyup", key);
  rulerOff = () => { removeEventListener("pointermove", move); removeEventListener("keyup", key); };
}

export async function comfortDialog() {
  const c = comfort();
  const sel = (label, key, opts) => {
    const s = h("select.input", { "aria-label": label, onchange: () => { c[key] = s.value; preview(); } }, opts.map(([v, l]) => h("option", { value: v, selected: String(c[key]) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const range = (label, key, names) => {
    const out = h("span.small.muted", names[c[key] | 0]);
    const r = h("input.range", { type: "range", min: 0, max: 3, step: 1, value: c[key] | 0, "aria-label": label, oninput: () => { c[key] = +r.value; out.textContent = names[c[key]]; preview(); } });
    return h("label.field", h("span", label, " ", out), r);
  };
  const check = (label, key) => h("label.row", h("input", { type: "checkbox", checked: !!c[key], onchange: (e) => { c[key] = e.target.checked; preview(); } }), h("span", label));
  const sample = h("div.md.comfort-sample", { html: "<p>The quick brown fox jumps over the lazy dog. Reading should feel easy: these settings change spacing, fonts and colours for your notes only.</p><p>Each paragraph gets a little more room when “space between paragraphs” is on.</p>" });
  const preview = () => applyComfort(c);
  const controls = h("div.stack");
  const build = () => controls.replaceChildren(
    sel("Font", "font", FONTS),
    h("div.row.wrap", range("Letter spacing", "letter", ["Normal", "A little", "More", "Most"]), range("Word spacing", "word", ["Normal", "A little", "More", "Most"])),
    h("div.row.wrap", range("Line spacing", "line", ["Normal", "Relaxed", "Loose", "Very loose"]), sel("Line length", "width", [["", "Normal"], ["narrow", "Shorter lines"], ["wide", "Longer lines"]])),
    h("div.row.wrap", sel("Page tint", "tint", TINTS), sel("Alignment", "align", [["", "Default"], ["left", "Always left-aligned"]])),
    check("Space between paragraphs", "para"),
    check("Reading ruler (a band that follows your pointer or caret)", "ruler"));
  const usePreset = (p) => { Object.assign(c, p); build(); preview(); };
  build();
  const body = h("div.stack.comfort",
    h("div.row.wrap", h("span.small.muted", "Presets:"),
      ...[["dyslexia", "Dyslexia-friendly"], ["lowvision", "Low vision"], ["focus", "Focus"]].map(([k, l]) => h("button.btn.ghost.sm", { type: "button", onclick: () => usePreset(PRESETS[k]) }, l)),
      h("button.btn.ghost.sm", { type: "button", onclick: () => usePreset(DEFAULTS) }, "Reset")),
    controls, sample,
    h("p.small.muted", "Fonts are never downloaded: FreeNotes uses OpenDyslexic, Lexend or Atkinson Hyperlegible when they're installed on this device, otherwise a clear system font."));
  const v = await dialog({ title: "Reading & writing comfort", wide: true, body, actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: "save" }] });
  if (v === "save") { prefs.set("comfort", c); toast("Comfort settings saved for this device."); }
  applyComfort();
}
