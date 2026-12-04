// FreeBooks X-Ray (like Kindle's): the people, places and terms that matter in
// a book, found on the device by counting capitalised names that appear in the
// middle of sentences. Shows where each one appears (a bar per chapter) and
// every mention, and is spoiler-safe by default (only up to where you are).
import { h, icon, dialog } from "../core/core.js";
import { emptyState } from "./ui.js";

const STOP = new Set(("I Me My Mine We Us Our You Your He Him His She Her Hers It Its They Them Their The A An And But Or Nor For So Yet If Then When While Where What Who Whom Whose Which Why How " +
  "This That These Those There Here Not No Yes Oh Ah Alas Well Now Thus Yet Still Also Even Just Only Very Upon Into Unto Over Under After Before Again Once Some Any All Each Every " +
  "Chapter Book Part Volume Act Scene Section Letter Contents Preface Introduction Epilogue Prologue Appendix Note Notes Footnote Illustration Page The End Finis " +
  "Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December " +
  "Mr Mrs Miss Ms Dr Sir Madam Madame Lady Lord St Saint God Heaven Christ Christian English French German Spanish Italian Russian American British Indian " +
  "Project Gutenberg Ebook Ebooks Online Internet Archive Standard").split(" "));
const TITLES = "Mr|Mrs|Miss|Ms|Dr|Sir|Lady|Lord|Captain|Colonel|Major|General|Professor|Madame|Monsieur|Mademoiselle|Count|Countess|Prince|Princess|King|Queen|Uncle|Aunt|Father|Mother|Sister|Brother|Saint|St|Herr|Frau|Señor|Don|Doña";
const NAME_RE = new RegExp(`(?:\\b(?:${TITLES})\\.?\\s+)?\\b\\p{Lu}[\\p{Ll}’'\\-]+(?:\\s+(?:de|van|von|du|la|le|of)?\\s*\\p{Lu}[\\p{Ll}’'\\-]+)*`, "gu");
const PLACE_CUE = /\b(in|at|to|from|near|towards|toward|through|across|into|reached|visited|left|of the (city|town|village|county|kingdom) of)\s+$/i;
const PERSON_CUE_BEFORE = new RegExp(`\\b(${TITLES})\\.?\\s+$|\\b(said|cried|asked|replied|answered|exclaimed|told|saw|thanked|dear|poor|young|old)\\s+$`, "i");
const PERSON_CUE_AFTER = /^\s*(said|says|cried|asked|replied|answered|exclaimed|thought|smiled|laughed|looked|turned|nodded|had|was|is|took|went|came|’s|'s)\b/i;

// texts: [string] per chapter. Returns [{ name, kind, total, per: [counts], first: { ch, off } }]
export function analyse(texts) {
  const ents = new Map();
  texts.forEach((t, ch) => {
    if (!t) return;
    NAME_RE.lastIndex = 0;
    let m;
    while ((m = NAME_RE.exec(t))) {
      let name = m[0].replace(/\s+/g, " ").replace(/[’']s$/, "").trim();
      const words = name.split(" ");
      if (words.length === 1 && (STOP.has(name) || name.length < 3)) continue;
      if (words.every((w) => STOP.has(w.replace(/\.$/, "")))) continue;
      if (words.length > 4) continue;
      const before = t.slice(Math.max(0, m.index - 40), m.index);
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
      const sentenceStart = /(^|[.!?…:;"“”‘’—]\s*|\n\s*)$/.test(before) || before.trim() === "";
      let e = ents.get(name);
      if (!e) { e = { name, total: 0, mid: 0, place: 0, person: 0, per: new Array(texts.length).fill(0), first: { ch, off: m.index } }; ents.set(name, e); }
      e.total++; e.per[ch]++;
      if (!sentenceStart) e.mid++;
      if (PLACE_CUE.test(before)) e.place++;
      if (PERSON_CUE_BEFORE.test(before) || PERSON_CUE_AFTER.test(after) || new RegExp(`^(${TITLES})\\b`).test(name)) e.person++;
    }
  });
  const all = texts.join("\n");
  const out = [];
  for (const e of ents.values()) {
    if (e.total < 3 || e.mid < 2 || e.mid < e.total * 0.35) continue;
    // A word that's mostly written in lower case is an ordinary word ("Hope", "Will").
    if (!e.name.includes(" ")) {
      const low = e.name.toLowerCase();
      const re = new RegExp(`\\b${low.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
      const lc = (all.match(re) || []).length;
      if (lc > e.mid * 0.6) continue;
    }
    e.kind = e.person > 0 && e.place < e.person * 2 ? "person" : e.place > e.person ? "place" : "term";
    out.push(e);
  }
  out.sort((a, b) => b.total - a.total);
  return out.slice(0, 120);
}

// api: { count, text(i) -> Promise<string>, title(i), current, goTo(ch, off, len), lookup(name) }
export async function xrayDialog(api) {
  const body = h("div.stack.xray");
  let close;
  let spoilerSafe = true, tab = "person";
  const p = dialog({ title: "X-Ray", wide: true, body, actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; } });
  body.append(h("div.loading", h("div.spinner"), h("p.small.muted", "Reading the book…")));
  const texts = [];
  for (let i = 0; i < api.count; i++) { try { texts.push(await api.text(i)); } catch { texts.push(""); } }
  const results = { safe: analyse(texts.map((t, i) => (i <= api.current ? t : ""))), all: null };
  const render = () => {
    const list = spoilerSafe ? results.safe : (results.all || (results.all = analyse(texts)));
    const shown = list.filter((e) => e.kind === tab).slice(0, 60);
    const max = Math.max(1, ...shown.flatMap((e) => e.per));
    const chips = h("div.chips", [["person", "People"], ["place", "Places"], ["term", "Terms"]].map(([k, l]) => h("button.chip" + (k === tab ? ".on" : ""), { type: "button", onclick: () => { tab = k; render(); } }, `${l} (${list.filter((e) => e.kind === k).length})`)));
    const sw = h("input", { type: "checkbox", checked: spoilerSafe, onchange: () => { spoilerSafe = sw.checked; render(); } });
    body.replaceChildren(
      h("div.row.wrap", chips, h("label.row.xr-spoil", h("span.small", "Only up to where I am"), h("span.switch", sw, h("i")))),
      shown.length ? h("div.list.xr-list", shown.map((e) => h("div.item.xr-item",
        h("button.meta", { type: "button", onclick: () => mentions(e) },
          h("span.title", e.name, h("span.small.muted", ` · ${e.total} mentions`)),
          h("span.xr-bars", { "aria-hidden": "true" }, e.per.map((n, i) => h("i", { style: { height: Math.max(n ? 12 : 0, (n / max) * 100) + "%" }, class: i === api.current ? "cur" : "" })))),
        h("button.icon-btn", { type: "button", "aria-label": "Look up " + e.name, html: icon("globe"), onclick: () => api.lookup(e.name) })))) : emptyState("person", "Nothing found yet", spoilerSafe ? "Read a bit further, or turn off \"Only up to where I am\"." : "This book doesn't have recurring names FreeBooks could find."),
      h("p.small.muted", "Found on this device by looking for names that recur in the middle of sentences. It can make mistakes."));
  };
  const mentions = (e) => {
    const hits = [];
    const re = new RegExp(e.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "g");
    texts.forEach((t, ch) => {
      if (spoilerSafe && ch > api.current) return;
      re.lastIndex = 0; let m;
      while ((m = re.exec(t)) && hits.length < 300) hits.push({ ch, off: m.index, len: m[0].length, snip: [t.slice(Math.max(0, m.index - 60), m.index), m[0], t.slice(m.index + m[0].length, m.index + m[0].length + 80)] });
    });
    let last = -1;
    body.replaceChildren(
      h("div.row", h("button.btn.ghost.sm", { type: "button", onclick: render }, h("span", { html: icon("back"), style: "display:contents" }), "All"), h("h3.grow", e.name), h("span.small.muted", `${hits.length} mentions`)),
      h("div.list", hits.flatMap((x) => {
        const head = x.ch !== last ? [h("div.nav-label.search-ch", api.title(x.ch))] : [];
        last = x.ch;
        return [...head, h("button.item.search-hit", { type: "button", onclick: () => { close(); api.goTo(x.ch, x.off, x.len); } },
          h("span.meta", h("span.sub.snip", "…" + x.snip[0].replace(/\s+/g, " "), h("mark", x.snip[1]), x.snip[2].replace(/\s+/g, " ") + "…")))];
      })));
  };
  render();
  return p;
}
