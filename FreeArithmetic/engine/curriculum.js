// Curriculum: lazy-loads subject areas, indexes skills, gives skill codes and
// generates problems. Pure (no DOM) so node tests can use it.
//   await loadArea("math") / await loadAll()
//   skill(id), skillsFor(area, grade), categoriesFor(area, grade), codeOf(id)
//   makeProblem(skillOrId, level, seed) -> Problem (+ skill, level, seed)
import { AREAS, GRADES, gradeIndex } from "./contract.js";
import { makeRng, hashStr } from "./rng.js";
import { registerVisuals } from "./visual.js";

const LOADERS = {
  math: () => import("../subjects/math/index.js"),
  science: () => import("../subjects/science/index.js"),
  ela: () => import("../subjects/ela/index.js"),
  social: () => import("../subjects/social/index.js"),
  languages: () => import("../subjects/languages/index.js"),
  cs: () => import("../subjects/cs/index.js"),
  arts: () => import("../subjects/arts/index.js"),
  health: () => import("../subjects/health/index.js"),
  finlit: () => import("../subjects/finlit/index.js"),
  study: () => import("../subjects/study/index.js"),
};

// Hand-written lessons (lessons/<area>.js): UNIT_LESSONS["<grade>|<category>"] is a short
// worked lesson for a whole unit; SKILL_LESSONS[skillId] replaces a generator's shared lesson.
const LESSON_LOADERS = {
  math: () => import("../lessons/math.js"),
  science: () => import("../lessons/science.js"),
  ela: () => import("../lessons/ela.js"),
  social: () => import("../lessons/social.js"),
  languages: () => import("../lessons/languages.js"),
  cs: () => import("../lessons/cs.js"),
  arts: () => import("../lessons/arts.js"),
  health: () => import("../lessons/health.js"),
  finlit: () => import("../lessons/finlit.js"),
  study: () => import("../lessons/study.js"),
};

const areas = {};        // id -> { SUBJECT, GENERATORS, SKILLS, UNIT_LESSONS, SKILL_LESSONS }
const byId = new Map();  // skill id -> skill (with .area, .code, .catName)
const pending = {};

export const isLoaded = (id) => !!areas[id];
export const loadedAreas = () => Object.keys(areas);

export function loadArea(id) {
  if (areas[id]) return Promise.resolve(areas[id]);
  if (pending[id]) return pending[id];
  if (!LOADERS[id]) return Promise.reject(new Error("Unknown subject " + id));
  const lessons = LESSON_LOADERS[id] ? LESSON_LOADERS[id]().catch(() => ({})) : Promise.resolve({});
  pending[id] = Promise.all([LOADERS[id](), lessons]).then(([m, L]) => {
    const a = { id, SUBJECT: m.SUBJECT, GENERATORS: m.GENERATORS, SKILLS: [], UNIT_LESSONS: L.UNIT_LESSONS || {}, SKILL_LESSONS: L.SKILL_LESSONS || {} };
    if (m.VISUALS) registerVisuals(m.VISUALS);
    const cats = new Map(m.SUBJECT.categories.map((c, i) => [c.id, { ...c, i }]));
    for (const s of m.SKILLS) {
      const sk = { ...s, area: id, category: s.category || s.subject };
      sk.catName = (cats.get(sk.category) || {}).name || sk.category;
      if (!byId.has(sk.id)) { byId.set(sk.id, sk); a.SKILLS.push(sk); }
    }
    assignCodes(a, cats);
    areas[id] = a;
    return a;
  });
  return pending[id];
}
export const loadAll = () => Promise.all(AREAS.map((a) => loadArea(a.id).catch(() => null)));

// "C.4": category letter by the order categories appear in that grade, number within the category.
function assignCodes(a, cats) {
  for (const g of GRADES) {
    const list = a.SKILLS.filter((s) => s.grade === g.id);
    const order = [...new Set(list.map((s) => s.category))].sort((x, y) => ((cats.get(x) || {}).i ?? 99) - ((cats.get(y) || {}).i ?? 99));
    order.forEach((cat, ci) => {
      const letter = ci < 26 ? String.fromCharCode(65 + ci) : "Z" + (ci - 25);
      list.filter((s) => s.category === cat).forEach((s, k) => { s.code = `${letter}.${k + 1}`; s.letter = letter; });
    });
  }
}

export const skill = (id) => byId.get(id) || null;
export const allSkills = () => [...byId.values()];
export const area = (id) => areas[id] || null;
export function skillsFor(areaId, grade) {
  const a = areas[areaId];
  if (!a) return [];
  return grade ? a.SKILLS.filter((s) => s.grade === grade) : a.SKILLS;
}
// [{ id, name, letter, skills: [...] }] for a grade
export function categoriesFor(areaId, grade) {
  const a = areas[areaId];
  if (!a) return [];
  const list = skillsFor(areaId, grade);
  const groups = new Map();
  for (const s of list) {
    if (!groups.has(s.category)) groups.set(s.category, { id: s.category, name: s.catName, letter: s.letter, skills: [] });
    groups.get(s.category).skills.push(s);
  }
  return [...groups.values()].sort((x, y) => (x.letter || "").localeCompare(y.letter || "", undefined, { numeric: true }));
}
export const gradesWith = (areaId) => GRADES.filter((g) => skillsFor(areaId, g.id).length);
export const gradeOrder = (s) => gradeIndex(s.grade);

/* ------------------------------------------------------------ problems */

export function makeProblem(sk, level = 1, seed = 1) {
  if (typeof sk === "string") sk = skill(sk);
  if (!sk) throw new Error("Unknown skill");
  const a = areas[sk.area];
  const g = a && a.GENERATORS[sk.gen];
  if (!g) throw new Error("Missing generator " + sk.gen);
  level = Math.max(1, Math.min(5, Math.round(level) || 1));
  let lastErr;
  for (let t = 0; t < 6; t++) {
    const s = (seed + t * 7919) >>> 0;
    try {
      const p = g.gen(makeRng(s), level, sk.params || {});
      if (!p || !p.q || !p.a) throw new Error("empty problem");
      p.skill = sk.id; p.level = level; p.seed = s; p.area = sk.area;
      return p;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("Could not make a problem");
}
export function lessonFor(sk) {
  if (typeof sk === "string") sk = skill(sk);
  const a = sk && areas[sk.area];
  if (a && a.SKILL_LESSONS[sk.id]) return a.SKILL_LESSONS[sk.id];
  const g = a && a.GENERATORS[sk.gen];
  if (!g) return "";
  try { return typeof g.lesson === "function" ? g.lesson(sk.params || {}) : g.lesson || ""; } catch { return ""; }
}
// A unit's own hand-written lesson, or "" when there is none (the unit page then
// builds one from the unit's skill lessons).
export function unitLessonFor(areaId, grade, cat) {
  const a = areas[areaId];
  return (a && a.UNIT_LESSONS[grade + "|" + cat]) || "";
}
export const skillSeed = (id, n) => hashStr(id + ":" + n);

/* -------------------------------------------------------------- search */

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export function searchSkills(q, { area: ar, grade, limit = 60 } = {}) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const res = [];
  for (const s of byId.values()) {
    if (ar && s.area !== ar) continue;
    if (grade && s.grade !== grade) continue;
    const hay = norm([s.name, s.topic, s.catName, (s.keywords || []).join(" "), s.std, s.code, s.id].join(" "));
    let score = 0;
    for (const w of words) {
      const i = hay.indexOf(w);
      if (i < 0) { score = -1; break; }
      score += norm(s.name).includes(w) ? 3 : 1;
      if (norm(s.name).startsWith(w)) score += 2;
    }
    if (score > 0) res.push([score, s]);
  }
  res.sort((x, y) => y[0] - x[0] || gradeIndex(x[1].grade) - gradeIndex(y[1].grade));
  return res.slice(0, limit).map((x) => x[1]);
}
