// FreeBooks translation of a selected word, using Wiktionary only (free, no
// keys, CORS-enabled through the MediaWiki API with origin=*):
//  - English word  -> its translations into your language (Wiktionary "Translations" tables)
//  - other language -> English meanings (Wiktionary definitions API)
// Sentences: each word links to its translation, plus optional links that open
// a translation website in a new tab (only when you tap them).
import { h, dialog, fetchJSON, cached } from "../core/core.js";
import { store } from "./store.js";
import { define } from "./sources.js";

export const TARGETS = [["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["it", "Italiano"], ["pt", "Português"], ["nl", "Nederlands"], ["pl", "Polski"], ["ru", "Русский"], ["uk", "Українська"], ["tr", "Türkçe"], ["ar", "العربية"], ["he", "עברית"], ["hi", "हिन्दी"], ["bn", "বাংলা"], ["zh", "中文"], ["ja", "日本語"], ["ko", "한국어"], ["vi", "Tiếng Việt"], ["id", "Bahasa Indonesia"], ["sv", "Svenska"], ["da", "Dansk"], ["fi", "Suomi"], ["no", "Norsk"], ["el", "Ελληνικά"], ["cs", "Čeština"], ["hu", "Magyar"], ["ro", "Română"], ["en", "English"]];
// Wiktionary uses some different codes in translation tables.
const WIKT = { zh: ["cmn", "zh"], no: ["nb", "no", "nn"] };

async function wikitext(page) {
  const url = `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&origin=*&formatversion=2&redirects=1`;
  const r = await cached("wt:" + page, 24 * 3600e3, () => fetchJSON(url, { timeout: 12000, retries: 0 }));
  return (r.parse && r.parse.wikitext) || "";
}

// English word -> [{ gloss, words: [..] }] in language `lang`.
export async function translationsOf(word, lang) {
  let w = await wikitext(word).catch(() => "");
  if (!w && word !== word.toLowerCase()) w = await wikitext(word.toLowerCase()).catch(() => "");
  if (!w) return [];
  const en = w.split(/\n==(?!=)/).find((s) => /^\s*English\s*==/.test(s)) || w;
  let text = en;
  if (/\{\{(see )?translation subpage|\{\{trans-see/i.test(en) && !/\{\{t\+?\|/.test(en)) text += "\n" + (await wikitext(word + "/translations").catch(() => ""));
  const codes = WIKT[lang] || [lang];
  const out = [];
  let gloss = "";
  for (const line of text.split("\n")) {
    const top = /\{\{trans-top(?:-see)?\|([^}|]+)/.exec(line);
    if (top) { gloss = top[1].replace(/\[\[|\]\]/g, "").trim(); continue; }
    if (!/^\*:?\s/.test(line)) continue;
    const words = [];
    for (const m of line.matchAll(/\{\{tt?\+?\|([a-z-]+)\|([^}|]+)(?:\|([^}]*))?\}\}/g)) {
      if (!codes.includes(m[1])) continue;
      const extra = m[3] || "";
      const tr = (/tr=([^|}]+)/.exec(extra) || [])[1];
      words.push(m[2] + (tr ? ` (${tr})` : ""));
    }
    if (words.length) out.push({ gloss, words: [...new Set(words)] });
  }
  return out.slice(0, 8);
}

const clean = (s) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const defaultTarget = (bookLang) => {
  const mine = (navigator.language || "en").slice(0, 2).toLowerCase();
  const saved = store.get("transLang", "");
  if (saved) return saved;
  return mine === (bookLang || "en").slice(0, 2) ? (mine === "en" ? "es" : "en") : mine;
};

export function translateDialog(text, bookLang = "en") {
  const lang = (bookLang || "en").slice(0, 2).toLowerCase();
  const words = text.split(/\s+/).map(clean).filter(Boolean);
  const single = words.length === 1;
  let target = defaultTarget(lang);
  const body = h("div.stack");
  const sel = h("select.input.sm-select", { "aria-label": "Translate into", onchange: () => { target = sel.value; store.set("transLang", target); run(); } },
    TARGETS.map(([v, l]) => h("option", { value: v, selected: v === target }, l)));
  const out = h("div.stack");
  const run = async () => {
    out.replaceChildren(h("div.loading", h("div.spinner")));
    out.replaceChildren(...(single ? await wordBlock(words[0], lang, target) : sentenceBlock(text, words, lang, target)));
  };
  body.append(h("div.row.wrap", h("span.grow.small.muted", single ? `"${words[0]}"` : `${words.length} words`), h("label.row", h("span.small", "Into"), sel)), out);
  dialog({ title: "Translate", wide: true, body, actions: [{ label: "Close" }] });
  run();
}

async function wordBlock(word, lang, target) {
  const parts = [];
  try {
    if (lang === "en" && target !== "en") {
      const tr = await translationsOf(word, target);
      if (tr.length) parts.push(h("div.list.trans-list", tr.map((t) => h("div.item", h("span.meta", h("span.sub", t.gloss || "Meaning"), h("span.title", t.words.join(", ")))))));
    } else {
      // Foreign word: Wiktionary's definitions in English.
      const defs = await define(word);
      const mine = (defs || []).filter((d) => !lang || d.lang.toLowerCase().startsWith(langName(lang).toLowerCase()) || lang === "en");
      const use = mine.length ? mine : defs || [];
      if (use.length) parts.push(...use.slice(0, 3).map((d) => h("div.def", h("div.small.muted", `${d.pos} · ${d.lang}`), h("ol", d.defs.map((x) => h("li", x.text))))));
      if (use.length && target !== "en") parts.push(h("p.small.muted", "Wiktionary explains foreign words in English."));
    }
  } catch {}
  if (!parts.length) parts.push(h("p.muted", navigator.onLine === false ? "Translation needs an internet connection." : `Wiktionary has no translation for "${word}" yet.`));
  parts.push(h("p.small.muted", "From ", h("a", { href: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`, target: "_blank", rel: "noopener" }, "Wiktionary"), " (CC BY-SA)."));
  return parts;
}

function sentenceBlock(text, words, lang, target) {
  const chips = h("div.chips.wrap", words.slice(0, 60).map((w) => h("button.chip", { type: "button", onclick: async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    const res = lang === "en" && target !== "en" ? await translationsOf(w, target).catch(() => []) : null;
    const defs = res ? null : await define(w).catch(() => null);
    const tip = res ? (res[0] ? res[0].words.slice(0, 3).join(", ") : "—") : defs && defs[0] ? defs[0].defs[0].text.slice(0, 80) : "—";
    b.replaceChildren(h("span", w), h("span.chip-tr", " → " + tip));
  } }, w)));
  const q = encodeURIComponent(text.slice(0, 1500));
  return [
    h("p.small.muted", "Tap a word for its translation (Wiktionary). For whole sentences, you can open a translation website:"),
    chips,
    h("blockquote.quote", text.length > 500 ? text.slice(0, 500) + "…" : text),
    h("div.row.wrap",
      h("a.btn.ghost.sm", { href: `https://translate.google.com/?sl=${lang}&tl=${target}&text=${q}&op=translate`, target: "_blank", rel: "noopener noreferrer" }, "Google Translate ↗"),
      h("a.btn.ghost.sm", { href: `https://www.deepl.com/translator#${lang}/${target}/${q}`, target: "_blank", rel: "noopener noreferrer" }, "DeepL ↗"),
      h("a.btn.ghost.sm", { href: `https://www.bing.com/translator?from=${lang}&to=${target}&text=${q}`, target: "_blank", rel: "noopener noreferrer" }, "Bing ↗")),
    h("p.small.muted", "These sites open in a new tab and receive the selected text. FreeBooks itself sends nothing."),
  ];
}

const LANG_NAMES = { en: "English", fr: "French", de: "German", es: "Spanish", it: "Italian", pt: "Portuguese", nl: "Dutch", la: "Latin", ru: "Russian", el: "Greek", sv: "Swedish", da: "Danish", fi: "Finnish", pl: "Polish", hu: "Hungarian", eo: "Esperanto", zh: "Chinese", ja: "Japanese" };
const langName = (c) => LANG_NAMES[c] || c;
