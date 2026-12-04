// Printable worksheets: any subject/grade/unit/skills, seeded so the same seed
// always prints the same sheet; answer key on its own page; seed in the footer.
import { h, icon, toast, shareOrCopy } from "../../core/core.js";
import * as store from "./store.js";
import { areaById } from "../engine/contract.js";
import { makeProblem } from "../engine/curriculum.js";
import { makeRng, randomSeed, seedToStr, strToSeed } from "../engine/rng.js";
import { md, inline } from "../engine/render.js";
import { renderVisual } from "../engine/visual.js";
import { formatAnswer } from "../engine/check.js";
import { scopePicker } from "./scope.js";
import { gradeLabel } from "./common.js";
import { categoriesFor, skillsFor } from "../engine/curriculum.js";
import { readWorksheetQuery, worksheetCard, worksheetTooBig, sendCard, sendLabel } from "./cards.js";

export async function worksheetPage(root, params, q) {
  let scope;
  // Settings from a link or a FreeMessenger card (ui/cards.js), validated; defaults otherwise.
  const ws = readWorksheetQuery(q);
  const title = h("input.input", { placeholder: "Worksheet title (optional)", "aria-label": "Title", value: ws.title });
  const count = h("select.input", { "aria-label": "Questions" }, [6, 10, 12, 16, 20, 24, 30, 40].map((n) => h("option", { value: n, selected: n === ws.n }, `${n} questions`)));
  const level = h("select.input", { "aria-label": "Difficulty" }, [["0", "Mixed"], ["1", "Easy"], ["2", "Medium"], ["3", "Harder"], ["4", "Hard"], ["5", "Challenge"]].map(([v, l]) => h("option", { value: v, selected: v === String(ws.lv) }, l)));
  const cols = h("select.input", { "aria-label": "Columns" }, [["1", "1 column"], ["2", "2 columns"], ["3", "3 columns"]].map(([v, l]) => h("option", { value: v, selected: v === String(ws.cols) }, l)));
  const seedIn = h("input.input", { value: ws.seed || seedToStr(randomSeed()), "aria-label": "Seed", spellcheck: "false", maxlength: 12 });
  const key = h("input", { type: "checkbox", checked: ws.key });
  const nameLine = h("input", { type: "checkbox", checked: ws.nl });
  const work = h("input", { type: "checkbox", checked: ws.wk });
  let ready = false, bt = 0;
  const picker = await scopePicker({ area: ws.area || undefined, grade: ws.grade || undefined, cat: ws.cat, picked: ws.skills, skills: "pick", onChange: (s) => { scope = s; if (ready) { clearTimeout(bt); bt = setTimeout(build, 60); } } });
  scope = picker.get();
  const preview = h("div.ws-preview");
  // Every setting, for a FreeMessenger card. Picked skills only when they're a subset of the unit.
  const settings = () => {
    const all = scope.cat ? (categoriesFor(scope.area, scope.grade).find((c) => c.id === scope.cat) || {}).skills || [] : skillsFor(scope.area, scope.grade);
    return { area: scope.area, grade: scope.grade, cat: scope.cat, catName: scope.catName, skills: scope.skills.length < all.length ? scope.skills.map((s) => s.id) : [],
      seed: seedIn.value.trim(), title: title.value.trim(), n: Number(count.value), lv: Number(level.value), cols: Number(cols.value), key: key.checked, nl: nameLine.checked, wk: work.checked };
  };
  const sendSheet = () => { const s = settings(), c = worksheetCard(s); if (c) sendCard(c); else toast(worksheetTooBig(s), { ms: 5000 }); };
  const build = () => {
    const skills = scope.skills;
    if (!skills.length) { preview.replaceChildren(h("p.muted", "Choose some skills first.")); return; }
    const seed = strToSeed(seedIn.value.trim() || "1");
    const rng = makeRng(seed);
    const n = Number(count.value), lv = Number(level.value);
    const probs = [];
    for (let i = 0; i < n; i++) {
      const sk = skills[i % skills.length];
      try { probs.push(makeProblem(sk, lv || 1 + (i * 4 / n | 0), (rng() * 4294967296) >>> 0)); } catch {}
    }
    const ar = areaById(scope.area);
    const t = title.value.trim() || (scope.catName ? scope.catName : `${ar.name} practice`);
    const footer = `FreeArithmetic · ${ar.name} · ${gradeLabel(scope.grade)} · seed ${seedIn.value.trim()}`;
    const item = (p, i) => {
      let svg = "";
      if (p.visual) { try { svg = renderVisual(p.visual, { math: inline, strict: true }); } catch {} }
      return h("li.ws-q", h("div.md", { html: md(p.q) }), svg ? h("div.ws-visual", { html: svg }) : null,
        p.choices && p.a.kind !== "order" ? h("ol.ws-choices", { type: "A" }, p.choices.map((c) => h("li", { html: inline(c) }))) :
        p.choices && p.a.kind === "order" ? h("p.small", "Put in order: ", p.choices.map((c, k) => h("span.ws-chip", { html: inline(c) }))) :
        h("div.ws-answer", "Answer: ", h("span.ws-line")),
        work.checked && !p.choices ? h("div.ws-work") : null);
    };
    preview.replaceChildren(h("article.worksheet",
      h("header.ws-head", h("div", h("h1", t), h("p.small", `${gradeLabel(scope.grade)} · ${ar.name}${scope.catName ? " · " + scope.catName : ""}`)),
        nameLine.checked ? h("div.ws-name", h("span", "Name ", h("span.ws-line.long")), h("span", "Date ", h("span.ws-line"))) : null),
      h("ol.ws-list.cols-" + cols.value, probs.map(item)),
      h("footer.ws-foot", footer)),
      key.checked ? h("article.worksheet.ws-key",
        h("header.ws-head", h("h1", "Answer key: " + t)),
        h("ol.ws-keylist", probs.map((p) => h("li", h("span", { html: inline(formatAnswer(p.a, p)) }), p.steps && p.steps.length ? h("div.small.muted", { html: inline(String(p.steps[p.steps.length - 1]).replace(/\n/g, " ")) }) : null))),
        h("footer.ws-foot", footer)) : null);
  };
  root.replaceChildren(h("div.page.ws-page",
    h("div.page-head.no-print", h("h1", "🖨️ Worksheets"), h("span.grow"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => shareOrCopy({ title: "FreeArithmetic worksheet", url: location.href.split("#")[0] + `#/worksheet?area=${scope.area}&grade=${scope.grade}&seed=${encodeURIComponent(seedIn.value.trim())}` }) }, h("span", { html: icon("share"), style: "display:contents" }), "Share link"),
      h("button.btn.ghost.sm", { type: "button", dataset: { card: "worksheet" }, onclick: sendSheet }, h("span", { html: icon("chat"), style: "display:contents" }), sendLabel()),
      h("button.btn.primary", { type: "button", onclick: () => { build(); setTimeout(() => print(), 100); } }, "Print / Save PDF")),
    h("section.card.no-print", picker.el,
      h("div.scope-row", h("label.field.grow", h("span", "Title"), title), h("label.field", h("span", "Questions"), count), h("label.field", h("span", "Difficulty"), level), h("label.field", h("span", "Layout"), cols),
        h("label.field", h("span", "Seed"), h("div.row", seedIn, h("button.icon-btn", { type: "button", "aria-label": "New seed", title: "New seed", html: icon("shuffle"), onclick: () => { seedIn.value = seedToStr(randomSeed()); build(); } })))),
      h("div.row.wrap", h("label.row.small", key, "Answer key"), h("label.row.small", nameLine, "Name & date lines"), h("label.row.small", work, "Space for working"), h("span.grow"),
        h("button.btn.ghost", { type: "button", onclick: build }, "Update preview")),
      h("p.small.muted", "The same seed always makes the same worksheet, so a class can share one. Use your browser's print dialog to save it as a PDF.")),
    preview));
  for (const el of [count, level, cols, key, nameLine, work]) el.addEventListener("change", build);
  seedIn.addEventListener("change", build);
  title.addEventListener("change", build);
  ready = true;
  build();
}
