// FreeTools round 4 (a11y4): pure accessibility helpers: nearest passing
// colours for WCAG contrast, alt-text checks, an HTML accessibility lint-lite,
// a plain-language checker and dyslexia-friendly text helpers.
// No DOM: tested in tests/a11y4.test.mjs.
import { parseColor, toHex, contrast, rgbToOklch, oklchToRgb } from "./color.js";

/* ========================================================= contrast fixer */
// Keep hue (and as much chroma as fits), move OKLCH lightness until the ratio passes.
export function adjustToContrast(colorStr, againstStr, target = 4.5) {
  const c = parseColor(colorStr), bg = parseColor(againstStr);
  if (!c || !bg) throw new Error("Use colours like #336699, rgb(…) or a name.");
  const base = contrast(c, bg);
  if (base >= target) return { color: toHex(c), ratio: base, changed: false };
  const { l: L, c: C, h: H } = rgbToOklch(c);
  const results = [];
  for (const dir of [-1, 1]) {
    for (let step = 1; step <= 200; step++) {
      const nl = L + dir * step * 0.005;
      if (nl < 0 || nl > 1) break;
      const rgb = oklchToRgb(nl, C, H); // (clamped to sRGB)
      const ratio = contrast(rgb, bg);
      if (ratio >= target) { results.push({ color: toHex(rgb), ratio, dL: Math.abs(nl - L), dir: dir < 0 ? "darker" : "lighter" }); break; }
    }
  }
  if (!results.length) return { color: null, ratio: base, changed: false };
  results.sort((x, y) => x.dL - y.dL);
  return { ...results[0], alternatives: results.slice(1), changed: true, from: base };
}
export function fixPair(fg, bg, target = 4.5) {
  return { text: adjustToContrast(fg, bg, target), background: adjustToContrast(bg, fg, target), ratio: contrast(parseColor(fg), parseColor(bg)) };
}
export const LEVELS = [["AA normal text", 4.5], ["AA large text / UI", 3], ["AAA normal text", 7], ["AAA large text", 4.5]];

/* =============================================================== alt text */
export function checkAlt(alt, { decorative = false, context = "" } = {}) {
  const a = String(alt ?? ""), t = a.trim(), out = [];
  const add = (level, msg) => out.push({ level, msg });
  if (decorative) { if (t) add("warn", 'Decorative images should have empty alt (alt="") so screen readers skip them.'); else add("ok", 'Empty alt is right for a decorative image.'); return out; }
  if (!t) { add("error", "Missing alt text. Describe what the image shows or why it's there."); return out; }
  if (/^(image|picture|photo|graphic|icon|img|logo|spacer|banner)\.?$/i.test(t)) add("error", `"${t}" says nothing about the image.`);
  if (/\.(jpe?g|png|gif|webp|svg|avif|bmp)$/i.test(t) || /^(img|dsc|pxl|screenshot)[_-]?\d+/i.test(t)) add("error", "This looks like a file name, not a description.");
  if (/^(an? )?(image|picture|photo|graphic) (of|showing)\b/i.test(t)) add("warn", 'Drop "image of…": screen readers already say it\'s an image.');
  if (t.length > 150) add("warn", `${t.length} characters: keep alt text short (about 125). Put long descriptions in the page or a caption.`);
  if (t.length < 4 && !/^[\d%$€£]+$/.test(t)) add("warn", "Very short: does it really describe the image?");
  if (t === t.toUpperCase() && /[A-Z]{5,}/.test(t)) add("warn", "All capitals can be read letter by letter; use normal case.");
  if (/\b(click|tap) here\b/i.test(t)) add("warn", 'Describe the destination instead of "click here".');
  if (context && t.toLowerCase() === String(context).trim().toLowerCase()) add("warn", "Same as the nearby text: screen readers will hear it twice. Use empty alt if the text already says it.");
  if (/(\w)\1{4,}/.test(t)) add("warn", "Repeated characters look like a placeholder.");
  if (!out.length) add("ok", "Looks good.");
  return out;
}
export const ALT_CHECKLIST = [
  "Does the alt text say what matters about the image in this context?",
  "Is it short (about a sentence)? Longer detail belongs in a caption or the page.",
  "No “image of” / “picture of”: screen readers announce images already.",
  "Text in the image (signs, buttons, logos) is included word for word.",
  "Purely decorative images use empty alt (alt=\"\").",
  "Linked images describe where the link goes, not the picture.",
  "Charts and diagrams have the key finding in the alt, the data nearby.",
  "Emoji and icons used as buttons have a label (aria-label) instead of alt.",
];

/* ====================================================== HTML lint-lite */
// A small tag scanner (no DOM) good enough for snippets and simple pages.
export function scanTags(html) {
  const tags = [], re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = {}, ar = /([^\s=>/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
    let a;
    while ((a = ar.exec(m[3]))) attrs[a[1].toLowerCase()] = a[2] == null ? "" : a[2].replace(/^["']|["']$/g, "");
    tags.push({ close: !!m[1], name: m[2].toLowerCase(), attrs, index: m.index, end: re.lastIndex });
  }
  return tags;
}
const lineAt = (s, i) => s.slice(0, i).split("\n").length;
const textBetween = (html, tags, i) => {
  const t = tags[i];
  let depth = 0;
  for (let j = i + 1; j < tags.length; j++) {
    if (tags[j].name === t.name) { if (tags[j].close) { if (!depth) return html.slice(t.end, tags[j].index); depth--; } else depth++; }
  }
  return "";
};
const stripTags = (s) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const innerAlts = (s) => (s.match(/<img\b[^>]*\balt\s*=\s*("[^"]*"|'[^']*')/gi) || []).map((x) => x.replace(/.*alt\s*=\s*["']|["']$/gi, "")).join(" ").trim();
export function lintHTML(html) {
  const s = String(html), tags = scanTags(s), out = [];
  const add = (i, level, msg) => out.push({ line: i == null ? 0 : lineAt(s, i), level, msg });
  const opens = tags.filter((t) => !t.close);
  const ids = new Map();
  for (const t of opens) if (t.attrs.id) { if (ids.has(t.attrs.id)) add(t.index, "error", `Duplicate id="${t.attrs.id}".`); ids.set(t.attrs.id, t); }
  const labelFor = new Set(opens.filter((t) => t.name === "label" && t.attrs.for).map((t) => t.attrs.for));
  if (/<html\b/i.test(s)) {
    const h = opens.find((t) => t.name === "html");
    if (h && !h.attrs.lang) add(h.index, "error", "<html> needs a lang attribute (e.g. lang=\"en\").");
    if (!opens.some((t) => t.name === "title")) add(null, "error", "The page has no <title>.");
    const vp = opens.find((t) => t.name === "meta" && t.attrs.name === "viewport");
    if (vp && /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/.test(vp.attrs.content || "")) add(vp.index, "error", "The viewport blocks zooming: remove user-scalable=no / maximum-scale=1.");
    if (!opens.some((t) => t.name === "main" || t.attrs.role === "main")) add(null, "info", "No <main> landmark.");
  }
  let lastH = 0, h1s = 0;
  opens.forEach((t) => {
    const i = tags.indexOf(t), A = t.attrs;
    const hm = /^h([1-6])$/.exec(t.name);
    if (hm) {
      const lvl = +hm[1];
      if (lvl === 1) h1s++;
      if (lastH && lvl > lastH + 1) add(t.index, "warn", `Heading jumps from h${lastH} to h${lvl}; don't skip levels.`);
      if (!stripTags(textBetween(s, tags, i)) && !innerAlts(textBetween(s, tags, i))) add(t.index, "error", `Empty <${t.name}>.`);
      lastH = lvl;
    }
    if (t.name === "img") {
      if (!("alt" in A) && A.role !== "presentation" && A["aria-hidden"] !== "true") add(t.index, "error", `<img src="${(A.src || "").slice(0, 40)}"> has no alt attribute.`);
      else if (A.alt) for (const r of checkAlt(A.alt)) if (r.level === "error") add(t.index, "warn", `alt="${A.alt.slice(0, 40)}": ${r.msg}`);
    }
    if (t.name === "a") {
      const text = stripTags(textBetween(s, tags, i)) || innerAlts(textBetween(s, tags, i)) || A["aria-label"] || A.title || "";
      if (!("href" in A)) add(t.index, "info", "<a> without href isn't keyboard-focusable; use a <button> for actions.");
      if (!text.trim()) add(t.index, "error", "Link has no text (or image alt / aria-label).");
      else if (/^(click here|here|read more|more|link|this|learn more)$/i.test(text.trim())) add(t.index, "warn", `Link text "${text.trim()}" doesn't say where it goes.`);
      if (A.target === "_blank" && !/new (tab|window)/i.test(text + (A["aria-label"] || ""))) add(t.index, "info", "Opens in a new tab: say so in the link text.");
    }
    if (t.name === "button") {
      const text = stripTags(textBetween(s, tags, i)) || innerAlts(textBetween(s, tags, i)) || A["aria-label"] || A.title || "";
      if (!text.trim() && !A["aria-labelledby"]) add(t.index, "error", "Button has no accessible name (text or aria-label).");
    }
    if (["input", "select", "textarea"].includes(t.name) && !["hidden", "submit", "button", "reset", "image"].includes(A.type)) {
      const labelled = (A.id && labelFor.has(A.id)) || A["aria-label"] || A["aria-labelledby"] || A.title || tags.slice(0, i).filter((x) => x.name === "label").length > tags.slice(0, i).filter((x) => x.name === "label" && x.close).length;
      if (!labelled) add(t.index, "error", `<${t.name}${A.name ? ` name="${A.name}"` : ""}> has no label.`);
      if (!labelled && A.placeholder) add(t.index, "info", "A placeholder isn't a label: it disappears when typing.");
    }
    if (A.tabindex && Number(A.tabindex) > 0) add(t.index, "warn", `tabindex="${A.tabindex}" changes the natural tab order; use 0 or -1.`);
    if ((t.name === "video" || t.name === "audio") && "autoplay" in A && !("muted" in A)) add(t.index, "warn", `Autoplaying <${t.name}> with sound.`);
    if (t.name === "video" && !textBetween(s, tags, i).includes("<track")) add(t.index, "info", "Video without a <track> for captions.");
    if (t.name === "table" && !/<th\b/i.test(textBetween(s, tags, i))) add(t.index, "warn", "Table without <th> headers.");
    if (A.onclick != null && ["div", "span"].includes(t.name) && !A.role) add(t.index, "warn", `Clickable <${t.name}> isn't keyboard accessible; use a <button>.`);
    if (t.name === "iframe" && !A.title) add(t.index, "warn", "<iframe> needs a title.");
    if (A.style && /outline\s*:\s*(none|0)/.test(A.style)) add(t.index, "warn", "outline: none hides the keyboard focus ring.");
  });
  if (/<html\b/i.test(s) && h1s === 0) add(null, "warn", "No <h1> heading.");
  if (h1s > 1) add(null, "info", `${h1s} <h1> headings; one per page is clearer.`);
  return out.sort((a, b) => a.line - b.line);
}

/* ============================================================ plain words */
export const PLAIN = {
  "utilize": "use", "utilise": "use", "utilization": "use", "commence": "start", "terminate": "end", "facilitate": "help", "endeavour": "try", "endeavor": "try",
  "in order to": "to", "prior to": "before", "subsequent to": "after", "approximately": "about", "sufficient": "enough", "numerous": "many", "assist": "help",
  "assistance": "help", "purchase": "buy", "obtain": "get", "require": "need", "requirement": "need", "demonstrate": "show", "indicate": "show", "inform": "tell",
  "additional": "more, extra", "regarding": "about", "with regard to": "about", "in relation to": "about", "in respect of": "about", "pertaining to": "about",
  "at this point in time": "now", "at the present time": "now", "in the event that": "if", "due to the fact that": "because", "owing to the fact that": "because",
  "in spite of the fact that": "although", "for the purpose of": "for", "on a daily basis": "daily", "a large number of": "many", "a majority of": "most",
  "ascertain": "find out", "beneficial": "helpful", "consequently": "so", "nevertheless": "but, still", "notwithstanding": "despite", "henceforth": "from now on",
  "therefore": "so", "thereby": "by this", "herein": "here", "aforementioned": "this, these", "accordingly": "so", "accompany": "go with", "modify": "change",
  "optimum": "best", "initiate": "start", "implement": "do, carry out", "remuneration": "pay", "reside": "live", "residence": "home", "dwelling": "home",
  "comply with": "follow, obey", "submit": "send", "provide": "give", "it is essential that": "you must", "it is important to note that": "note:", "please be advised": "(delete)",
  "the undersigned": "I, we", "at your earliest convenience": "soon, by (date)", "per annum": "a year", "in excess of": "more than", "in the vicinity of": "near",
  "commensurate": "equal, matching", "disseminate": "spread, share", "expedite": "speed up", "leverage": "use", "paradigm": "model", "synergy": "teamwork",
  "going forward": "from now on", "touch base": "talk", "reach out": "contact", "circle back": "come back to", "deep dive": "close look", "best practice": "good way",
  "whilst": "while", "amongst": "among", "is able to": "can", "has the ability to": "can", "make a decision": "decide", "give consideration to": "consider",
  "conduct an investigation": "investigate", "make an application": "apply", "until such time as": "until", "in close proximity": "near", "end result": "result",
};
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PLAIN_RE = new RegExp("\\b(" + Object.keys(PLAIN).sort((a, b) => b.length - a.length).map(escRe).join("|") + ")\\b", "gi");
const BE = "(?:am|is|are|was|were|be|been|being)";
const IRREG = "done|made|given|taken|seen|written|known|shown|told|sent|built|paid|held|kept|found|brought|bought|caught|taught|thought|left|lost|met|put|read|run|said|set|sold|spent|stood|won|chosen|driven|eaten|forgotten|hidden|spoken|stolen|broken|frozen";
const PASSIVE_RE = new RegExp(`\\b${BE}\\s+(?:\\w+ly\\s+)?(\\w+ed|${IRREG})\\b`, "gi");
export function plainCheck(text) {
  const t = String(text), hits = [];
  for (const m of t.matchAll(PLAIN_RE)) hits.push({ kind: "word", index: m.index, length: m[0].length, text: m[0], suggestion: PLAIN[m[0].toLowerCase()] });
  for (const m of t.matchAll(PASSIVE_RE)) hits.push({ kind: "passive", index: m.index, length: m[0].length, text: m[0], suggestion: "Try the active voice: who does it?" });
  const sentences = t.split(/(?<=[.!?])\s+/);
  let pos = 0;
  for (const s of sentences) {
    const idx = t.indexOf(s, pos); pos = idx + s.length;
    const n = (s.match(/[A-Za-z0-9']+/g) || []).length;
    if (n > 25) hits.push({ kind: "long", index: idx, length: s.length, text: s, suggestion: `${n} words: split into shorter sentences.` });
  }
  return hits.sort((a, b) => a.index - b.index);
}

/* ========================================================== dyslexia help */
// Bold the first part of each word as a reading guide ("fixation" style).
export function boldSplit(word, ratio = 0.45) {
  const chars = [...word], letters = chars.filter((c) => /\p{L}|\p{N}/u.test(c)).length;
  if (!letters) return [word, ""];
  const n = letters <= 3 ? 1 : Math.ceil(letters * ratio);
  let seen = 0, k = 0;
  while (k < chars.length && seen < n) { if (/\p{L}|\p{N}/u.test(chars[k])) seen++; k++; }
  return [chars.slice(0, k).join(""), chars.slice(k).join("")];
}
// Split long paragraphs into chunks of at most `max` sentences.
export function chunkParagraphs(text, max = 3) {
  return String(text).split(/\n\s*\n/).flatMap((p) => {
    const s = p.replace(/\s*\n\s*/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z0-9"“'])/);
    const out = [];
    for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max).join(" "));
    return out.filter(Boolean);
  });
}
