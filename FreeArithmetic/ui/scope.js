// "What should we practise?" picker shared by modes, games, worksheets, flashcards
// and assignments: subject -> grade -> unit (category) -> optional individual skills.
import { h } from "../../core/core.js";
import { AREAS, GRADES, gradeIndex } from "../engine/contract.js";
import { loadArea, gradesWith, categoriesFor, skillsFor } from "../engine/curriculum.js";
import * as store from "./store.js";

// opts: { area, grade, cat, skills: "pick"|false, onChange(scope) }
// scope = { area, grade, cat, skills: [skill objects] }
export async function scopePicker(opts = {}) {
  const p = store.me() || {};
  const st = { area: opts.area || p.lastArea || "math", grade: opts.grade || p.viewGrade || p.grade || "3", cat: opts.cat || "", picked: new Set(opts.picked || []) };
  const areaSel = h("select.input", { "aria-label": "Subject" }, AREAS.map((a) => h("option", { value: a.id }, a.icon + " " + a.name)));
  const gradeSel = h("select.input", { "aria-label": "Grade" });
  const catSel = h("select.input", { "aria-label": "Unit" });
  const skillBox = h("div.scope-skills");
  const box = h("div.scope", h("div.scope-row",
    h("label.field", h("span", "Subject"), areaSel),
    h("label.field", h("span", "Grade"), gradeSel),
    h("label.field.grow", h("span", "Unit"), catSel)), opts.skills === "pick" ? skillBox : null);
  areaSel.value = st.area;
  const api = { el: box, get: () => scope() };
  function scope() {
    let list = st.cat ? categoriesFor(st.area, st.grade).find((c) => c.id === st.cat)?.skills || [] : skillsFor(st.area, st.grade);
    if (opts.skills === "pick" && st.picked.size) { const sel = list.filter((s) => st.picked.has(s.id)); if (sel.length) list = sel; }
    return { area: st.area, grade: st.grade, cat: st.cat, skills: list, catName: st.cat ? (categoriesFor(st.area, st.grade).find((c) => c.id === st.cat) || {}).name : "" };
  }
  async function fillGrades() {
    await loadArea(st.area);
    const gs = gradesWith(st.area);
    if (!gs.find((g) => g.id === st.grade)) {
      const want = gradeIndex(st.grade);
      st.grade = (gs.reduce((b, g) => (Math.abs(gradeIndex(g.id) - want) < Math.abs(gradeIndex(b.id) - want) ? g : b), gs[0]) || GRADES[0]).id;
    }
    gradeSel.replaceChildren(...gs.map((g) => h("option", { value: g.id, selected: g.id === st.grade }, g.name)));
    fillCats();
  }
  function fillCats() {
    const cats = categoriesFor(st.area, st.grade);
    if (st.cat && !cats.find((c) => c.id === st.cat)) st.cat = "";
    catSel.replaceChildren(h("option", { value: "" }, `All units (${skillsFor(st.area, st.grade).length} skills)`),
      ...cats.map((c) => h("option", { value: c.id, selected: c.id === st.cat }, `${c.letter}. ${c.name} (${c.skills.length})`)));
    fillSkills();
  }
  function fillSkills() {
    if (opts.skills !== "pick") { changed(); return; }
    const list = st.cat ? categoriesFor(st.area, st.grade).find((c) => c.id === st.cat)?.skills || [] : skillsFor(st.area, st.grade);
    skillBox.replaceChildren(
      h("div.row", h("span.small.muted.grow", st.picked.size ? `${[...st.picked].filter((id) => list.some((s) => s.id === id)).length} chosen. Leave empty to use every skill in the unit.` : "Tick skills to choose them, or leave empty for all."),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { st.picked.clear(); fillSkills(); } }, "Clear")),
      h("div.scope-list", list.map((s) => {
        const cb = h("input", { type: "checkbox", checked: st.picked.has(s.id), onchange: () => { cb.checked ? st.picked.add(s.id) : st.picked.delete(s.id); changed(); } });
        return h("label.scope-item", cb, h("span.skill-code", s.code), h("span", s.name));
      })));
    changed();
  }
  const changed = () => opts.onChange && opts.onChange(scope());
  areaSel.onchange = () => { st.area = areaSel.value; st.cat = ""; st.picked.clear(); fillGrades(); };
  gradeSel.onchange = () => { st.grade = gradeSel.value; st.cat = ""; st.picked.clear(); fillCats(); };
  catSel.onchange = () => { st.cat = catSel.value; fillSkills(); };
  await fillGrades();
  return api;
}
