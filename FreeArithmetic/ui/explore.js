// Adventure path (skill map per grade), unit reviews, subject glossaries, daily & seasonal
// quests, and the extra lesson sections (labs, real-world notes, key words).
import { h, icon, toast } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById, gradeIndex } from "../engine/contract.js";
import { loadArea, gradesWith, categoriesFor, lessonFor } from "../engine/curriculum.js";
import { md, inline } from "../engine/render.js";
import { todayKey, randomSeed, makeRng, addDays } from "../engine/rng.js";
import { SIMS } from "../sims/index.js";
import { loadGlossary, hasGlossary, glossaryAreas, termsInText, filterGlossary, simsForSkill, realWorldFor, dailyQuests, questProgress, seasonFor, monthDays, buildPath } from "../engine/extras.js";
import { skillHref, gradeLabel, gradeShort, medal, emptyState } from "./common.js";
import { runSession } from "./session.js";
import { say, canSpeak, reducedMotion, sfx, confetti } from "./fx.js";

const gName = (g) => (GRADES.find((x) => x.id === g) || {}).name || g;
async function pickAreaGrade(q, fallbackArea = "math") {
  const p = store.me();
  const areaId = areaById(q.area) ? q.area : p.lastArea || fallbackArea;
  await loadArea(areaId);
  const gs = gradesWith(areaId);
  let grade = q.grade || p.viewGrade || p.grade || "3";
  if (!gs.find((g) => g.id === grade)) grade = (gs[0] || {}).id;
  return { areaId, grade, gs, ar: areaById(areaId) };
}
const vocabSkill = (areaId, grade) => {
  const cats = categoriesFor(areaId, grade);
  for (const c of cats) for (const s of c.skills) if (/vocab/i.test(s.gen) || /vocabulary/i.test(s.topic || "")) return s;
  return null;
};
const firstPara = (txt) => String(txt || "").split(/\n\s*\n/).find((x) => x.trim() && !x.trim().startsWith("#")) || "";

/* ------------------------------------------------------- lesson extras */
// Extra sections under a lesson: lab cards, real-world notes and key words from the glossary.
export function lessonExtras(sk, lesson) {
  const box = h("div.lesson-extras");
  const sims = simsForSkill(SIMS, sk, lesson, 3);
  const rw = realWorldFor(sk, 2);
  if (sims.length) {
    box.append(h("section.card.lx-labs", h("h2.section-h", "🔬 See it in a lab"),
      h("p.small.muted", "Interactive labs that go with this lesson. Try the challenges, then come back and practise."),
      h("div.lx-lab-row", sims.map((s) => h("a.lx-lab", { href: "#/sim/" + s.id, style: { "--ac": areaById(s.area).color } },
        h("span.lx-lab-icon", s.icon), h("span", h("b", s.title), h("span.small.muted.block", s.desc)))))));
  }
  if (rw.length) box.append(h("section.card.lx-real", h("h2.section-h", "🌍 In the real world"), h("ul.lx-real-list", rw.map((t) => h("li", { html: inline(t) })))));
  if (hasGlossary(sk.area)) {
    const words = h("section.card.lx-words", { hidden: true });
    box.append(words);
    loadGlossary(sk.area).then((G) => {
      const hits = termsInText(G, lesson + " " + sk.name, sk.grade, 6);
      if (!hits.length) return;
      words.hidden = false;
      words.append(h("div.row", h("h2.section-h.grow", "🔤 Key words"), h("a.btn.ghost.sm", { href: `#/glossary?area=${sk.area}&grade=${sk.grade}` }, "Glossary")),
        h("dl.lx-dl", hits.flatMap((t) => [h("dt", t.term, canSpeak ? h("button.say-mini", { type: "button", "aria-label": "Say " + t.term, onclick: () => say(t.term) }, "🔊") : null), h("dd", t.def)])));
    });
  }
  return box;
}

/* --------------------------------------------------------------- path */
export async function pathPage(root, params, q) {
  const p = store.me();
  const { areaId, grade, gs, ar } = await pickAreaGrade(q);
  const cats = categoriesFor(areaId, grade);
  const { stops, here } = buildPath(cats, (id) => store.scoreOf(id));
  const ROW = 92, UNIT = 58;
  // y of each stop: one row per stop plus room for a unit banner before each unit's first stop.
  const ys = [];
  { let y = 0, last = null; for (const s of stops) { if (s.cat !== last) { y += UNIT; last = s.cat; } ys.push(y + 20); y += ROW; } }
  const H = (ys.length ? ys[ys.length - 1] : 0) + 110;
  const pts = stops.map((s, i) => `${s.x},${ys[i]}`).join(" ");
  const doneCount = stops.filter((s) => s.kind === "skill" && s.score >= 80).length;
  const totalSk = stops.filter((s) => s.kind === "skill").length;
  let lastCat = null;
  const nodes = [];
  stops.forEach((s, i) => {
    const top = ys[i];
    if (s.cat !== lastCat) {
      lastCat = s.cat;
      nodes.push(h("div.path-unit", { style: { top: top - 20 - UNIT + 12 + "px" } }, h("span", `Unit ${s.cat.letter}: ${s.cat.name}`)));
    }
    const isHere = i === here;
    if (s.kind === "skill") {
      nodes.push(h("a.path-stop" + (s.score >= 100 ? ".gold" : s.score >= 80 ? ".done" : s.score > 0 ? ".started" : "") + (isHere ? ".here" : ""),
        { href: skillHref(s.skill), style: { left: s.x + "%", top: top + "px" }, title: s.skill.name, "aria-label": `${s.skill.code} ${s.skill.name}, ${s.stars} of 3 stars${isHere ? ", you are here" : ""}` },
        h("span.ps-dot", isHere ? h("span.ps-me", { style: { "--pc": p.color } }, p.avatar) : s.skill.code),
        h("span.ps-stars", "★".repeat(s.stars) + "☆".repeat(3 - s.stars)),
        h("span.ps-name", s.skill.name)));
    } else {
      const ready = s.done === s.total;
      nodes.push(h("a.path-stop.review" + (ready ? ".done" : ""), { href: `#/review?area=${areaId}&grade=${grade}&cat=${s.cat.id}`, style: { left: s.x + "%", top: top + "px" }, "aria-label": `Unit review: ${s.cat.name}` },
        h("span.ps-dot", ready ? "🏆" : "🏁"), h("span.ps-stars", `${s.done}/${s.total}`), h("span.ps-name", "Unit review")));
    }
  });
  nodes.push(h("div.path-goal", { style: { top: H - 30 + "px" } }, doneCount === totalSk && totalSk ? "🏰 Grade complete!" : "🏰"));
  root.replaceChildren(h("div.page.path-page", { style: { "--ac": ar.color } },
    h("div.page-head", h("div", h("h1", `🗺️ ${gName(grade)} ${ar.name} adventure`), h("p.muted.small", `${doneCount} of ${totalSk} stops cleared (Mastery score 80+). Each unit ends with a review checkpoint.`)), h("span.grow"),
      h("a.btn.ghost.sm", { href: `#/?area=${areaId}&grade=${grade}` }, "List view")),
    h("nav.subj-tabs", { "aria-label": "Subjects" }, AREAS.map((a) => h("a.subj-tab" + (a.id === areaId ? ".on" : ""), { href: `#/path?area=${a.id}&grade=${grade}`, style: { "--ac": a.color } }, h("span.subj-icon", a.icon), h("span", a.name)))),
    h("nav.grade-pills", { "aria-label": "Grades" }, gs.map((g) => h("a.gpill" + (g.id === grade ? ".on" : ""), { href: `#/path?area=${areaId}&grade=${g.id}` }, g.short))),
    stops.length ? h("div.path-map" + (reducedMotion() ? ".still" : ""), { style: { height: H + "px" } },
      h("span.path-svg", { "aria-hidden": "true", html: `<svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" width="100%" height="${H}"><polyline points="${pts}" fill="none" stroke="var(--line)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><polyline points="${pts}" fill="none" stroke="var(--ac)" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".7"/></svg>` }),
      ...nodes) : emptyState("🗺️", "No skills here yet", "Pick another grade or subject.")));
  const cur = root.querySelector(".path-stop.here");
  if (cur) setTimeout(() => cur.scrollIntoView({ block: "center", behavior: "auto" }), 60);
}

/* ------------------------------------------------------------ unit review */
export async function reviewPage(root, params, q) {
  const { areaId, grade, ar } = await pickAreaGrade(q);
  const cats = categoriesFor(areaId, grade);
  const cat = cats.find((c) => c.id === q.cat) || cats[0];
  if (!cat) { root.replaceChildren(emptyState("🏁", "Nothing to review", "This grade has no units yet.")); return; }
  const skills = cat.skills;
  const lessons = skills.map((s) => lessonFor(s));
  let cleanup = () => {};
  const startBtn = h("button.btn.primary.big", { type: "button", onclick: () => start() }, `Start the unit review (${Math.min(12, Math.max(6, skills.length * 2))} questions)`);
  const wordsBox = h("div");
  const sims = [];
  for (let i = 0; i < skills.length && sims.length < 4; i++) for (const s of simsForSkill(SIMS, skills[i], lessons[i], 2)) if (!sims.includes(s)) sims.push(s);
  root.replaceChildren(h("div.page.review-page", { style: { "--ac": ar.color } },
    h("nav.crumbs", h("a", { href: `#/?area=${areaId}&grade=${grade}` }, ar.icon + " " + ar.name), " › ", h("a", { href: `#/path?area=${areaId}&grade=${grade}` }, gradeLabel(grade) + " adventure"), " › ", h("span", "Unit review")),
    h("div.page-head", h("div", h("span.sess-code", "Unit " + cat.letter), h("h1", "🏁 Review: " + cat.name)), h("span.grow"), startBtn),
    h("p.muted", `A quick recap of the ${skills.length} skill${skills.length === 1 ? "" : "s"} in this unit, then a mixed set of questions from all of them.`),
    h("section.card", h("h2.section-h", "📌 What this unit covers"),
      h("div.review-recap", skills.map((s, i) => h("details.recap",
        h("summary", h("span.skill-code", s.code), h("b", s.name), h("span.grow"), medal(store.scoreOf(s.id), !!store.skillState(s.id), 0.55)),
        h("div.md", { html: md(firstPara(lessons[i])) }),
        h("div.row", h("a.btn.ghost.sm", { href: skillHref(s, "learn") }, "Full lesson"), h("a.btn.ghost.sm", { href: skillHref(s) }, "Practise")))))),
    wordsBox,
    sims.length ? h("section.card", h("h2.section-h", "🔬 Labs for this unit"), h("div.lx-lab-row", sims.map((s) => h("a.lx-lab", { href: "#/sim/" + s.id }, h("span.lx-lab-icon", s.icon), h("span", h("b", s.title)))))) : null,
    h("div.row.center", startBtn.cloneNode(true))));
  root.querySelectorAll(".btn.big").forEach((b) => { b.onclick = () => start(); });
  if (hasGlossary(areaId)) loadGlossary(areaId).then((G) => {
    const hits = termsInText(G, lessons.join("\n") + skills.map((s) => s.name).join(" "), grade, 10);
    if (hits.length) wordsBox.replaceWith(h("section.card", h("h2.section-h", "🔤 Unit words"), h("dl.lx-dl", hits.flatMap((t) => [h("dt", t.term), h("dd", t.def)]))));
  });
  function start() {
    const n = Math.min(12, Math.max(6, skills.length * 2));
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", { style: { "--ac": ar.color } }, host));
    const rng = makeRng(randomSeed());
    const order = [];
    while (order.length < n) order.push(...rng.shuffle(skills.slice()));
    const sess = runSession(host, {
      title: "Unit review: " + cat.name, subtitle: `${gradeLabel(grade)} · ${ar.name}`, mode: "review", count: n, showSkill: true,
      next: (i) => ({ skill: order[i], level: store.levelOf(order[i].id), seed: randomSeed() }),
      onFinish: (r) => { store.recordTest({ mode: "Unit review", title: cat.name, correct: r.correct, total: r.results.length, ms: r.elapsed }); return false; },
      again: () => reviewPage(root, params, q), backHref: `#/path?area=${areaId}&grade=${grade}`,
    });
    cleanup = () => sess.stop();
  }
  return () => cleanup();
}

/* ------------------------------------------------------------- glossary */
export async function glossaryPage(root, params, q) {
  const p = store.me();
  const areas = glossaryAreas();
  const areaId = areas.includes(q.area) ? q.area : areas.includes(p.lastArea) ? p.lastArea : "math";
  const ar = areaById(areaId);
  root.replaceChildren(h("div.page", h("p.muted", "Loading words…")));
  const [G] = await Promise.all([loadGlossary(areaId), loadArea(areaId)]);
  const gradeSel = h("select.input", { "aria-label": "Grades" },
    h("option", { value: "" }, "All grades"),
    GRADES.map((g) => h("option", { value: g.id, selected: (q.grade || "") === g.id }, `Up to ${g.name}`)));
  const search = h("input.input", { type: "search", placeholder: `Search ${G.length} ${ar.name.toLowerCase()} words…`, value: q.q || "", "aria-label": "Search words" });
  let letter = "";
  const letters = [...new Set(G.map((e) => e.term.charAt(0).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")).filter((c) => /[a-z]/.test(c)))].sort();
  const letterBar = h("div.az-bar", { role: "toolbar", "aria-label": "First letter" },
    h("button.az" + (letter ? "" : ".on"), { type: "button", onclick: () => { letter = ""; paint(); } }, "All"),
    letters.map((c) => h("button.az", { type: "button", dataset: { l: c }, onclick: () => { letter = letter === c ? "" : c; paint(); } }, c.toUpperCase())));
  const list = h("div.gloss-list");
  const practise = h("div.row.wrap");
  let looked = 0;
  function paint() {
    letterBar.querySelectorAll(".az").forEach((b) => b.classList.toggle("on", (b.dataset.l || "") === letter));
    const g = gradeSel.value;
    const items = filterGlossary(G, { q: search.value, to: g || undefined, letter: letter || undefined });
    list.replaceChildren(...(items.length ? items.slice(0, 400).map((e) => h("details.gloss-item", {
      ontoggle: (ev) => { if (ev.target.open && looked < 50) { looked++; store.logEvent("words"); } },
    },
      h("summary", h("b.gloss-term", e.term), h("span.gloss-grade", gradeShort(e.grade)), h("span.gloss-def", e.def)),
      h("div.gloss-more", e.ex ? h("p", h("i", e.ex)) : null, canSpeak ? h("button.btn.ghost.sm", { type: "button", onclick: () => say(e.term + ". " + e.def) }, "🔊 Hear it") : null))) : [h("p.muted", "No words match.")]));
    const vs = vocabSkill(areaId, g || p.grade || "3");
    practise.replaceChildren(vs ? h("a.btn.primary.sm", { href: skillHref(vs) }, `Practise ${gName(vs.grade)} words`) : null,
      h("a.btn.ghost.sm", { href: `#/game/pairs?area=${areaId}&grade=${g || p.grade || "3"}` }, "🃏 Word Match game"));
  }
  gradeSel.onchange = paint;
  search.oninput = () => { clearTimeout(search._t); search._t = setTimeout(paint, 150); };
  root.replaceChildren(h("div.page.gloss-page", { style: { "--ac": ar.color } },
    h("div.page-head", h("div", h("h1", "🔤 Glossary"), h("p.muted.small", "Key words for every subject, with kid-friendly meanings. Tap a word for an example.")), h("span.grow"), practise),
    h("nav.subj-tabs", areas.map((id) => { const a = areaById(id); return h("a.subj-tab" + (id === areaId ? ".on" : ""), { href: `#/glossary?area=${id}`, style: { "--ac": a.color } }, h("span.subj-icon", a.icon), h("span", a.name)); })),
    h("div.row.wrap.gloss-tools", search, gradeSel), letterBar, list));
  paint();
}

/* --------------------------------------------------------------- quests */
export function questsSummary() {
  const day = todayKey();
  const qs = dailyQuests(day);
  const log = store.dayLog(day);
  const done = qs.filter((qd) => questProgress(qd, log).done).length;
  return { qs, done, claimed: qs.filter((qd) => store.questClaimed(day, qd.id)).length };
}
export async function questsPage(root) {
  const p = store.me();
  const day = todayKey();
  const paint = () => {
    const log = store.dayLog(day);
    const qs = dailyQuests(day);
    const season = seasonFor(new Date());
    const mkey = day.slice(0, 7);
    const days = monthDays(day);
    const monthQ = days.reduce((s, d) => s + ((p.days[d] || {}).q || 0), 0);
    const monthStart = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, 1).getTime();
    const monthM = Object.values(p.skills).filter((s) => s.m && s.m >= monthStart).length;
    const monthSims = days.reduce((s, d) => s + ((p.qlog || {})[d]?.sims || 0), 0);
    const goals = [["Answer questions", monthQ, season.q], ["Master skills", monthM, season.mastered]];
    if (season.sims) goals.push(["Complete lab challenges", monthSims, season.sims]);
    const seasonDone = goals.every(([, a, b]) => a >= b);
    const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
    const card = (qd) => {
      const pr = questProgress(qd, log);
      const claimed = store.questClaimed(day, qd.id);
      return h("div.quest" + (pr.done ? ".done" : "") + (claimed ? ".claimed" : ""),
        h("span.quest-icon", qd.icon),
        h("div.quest-body", h("b", qd.text), h("span.qbar", h("i", { style: { width: (pr.have / pr.need) * 100 + "%" } })), h("span.small.muted", `${pr.have} / ${pr.need} · +${qd.xp} XP`)),
        claimed ? h("span.quest-ok", "✓ Claimed") : h("button.btn.sm" + (pr.done ? ".primary" : ".ghost"), { type: "button", disabled: !pr.done, onclick: (e) => {
          const nb = store.claimQuest(day, qd.id, qd.xp); sfx("win"); toast(`Quest complete! +${qd.xp} XP`);
          for (const b of nb) toast(`${b.icon} New award: ${b.name}!`);
          confetti(e.target.closest(".quest"), 40); paint();
        } }, pr.done ? "Claim" : "In progress"));
    };
    const allClaimed = qs.every((qd) => store.questClaimed(day, qd.id));
    root.replaceChildren(h("div.page.quests-page",
      h("div.page-head", h("h1", "📜 Quests"), h("span.grow"), h("span.hchip.dark", "🔥 " + store.streak(p) + " day streak")),
      h("p.muted", "Three new quests every day, plus a seasonal quest that lasts all month. Finish them for bonus XP and awards."),
      h("section.card", h("h2.section-h", "☀️ Today's quests"), h("div.quest-list", qs.map(card)),
        allClaimed ? h("p.quest-cheer", "All done for today! Come back tomorrow for new quests. 🌙") : null),
      h("section.card.season", { style: { "--sc": season.color } },
        h("div.season-head", h("span.season-icon", season.icon), h("div", h("h2", season.name), h("p.small.muted", `Seasonal quest for ${new Date().toLocaleString(undefined, { month: "long" })}: +150 XP and the Season Champion award`))),
        h("div.quest-list", goals.map(([t, a, b]) => h("div.quest" + (a >= b ? ".done" : ""), h("span.quest-icon", a >= b ? "✅" : "⭐"), h("div.quest-body", h("b", t), h("span.qbar", h("i", { style: { width: Math.min(100, (a / b) * 100) + "%" } })), h("span.small.muted", `${Math.min(a, b)} / ${b}`))))),
        store.questClaimed(mkey, "season") ? h("p.quest-ok", "✓ Season reward claimed. See you next month!") :
          h("button.btn" + (seasonDone ? ".primary" : ".ghost"), { type: "button", disabled: !seasonDone, onclick: () => { const nb = store.claimQuest(mkey, "season", 150); sfx("level"); toast("Season complete! +150 XP"); for (const b of nb) toast(`${b.icon} New award: ${b.name}!`); confetti(root, 100); paint(); } }, seasonDone ? "Claim season reward" : "Keep going")),
      h("section.card", h("h2.section-h", "📅 This week"),
        h("div.week-dots", week.map((d) => {
          const n = (p.quests[d] || []).filter((x) => x !== "season").length;
          return h("div.wd" + (n >= 3 ? ".full" : n ? ".some" : ""), { title: `${d}: ${n} quests` }, h("b", ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][new Date(d + "T12:00:00").getDay()]), h("span", n >= 3 ? "🌟" : n ? "⭐" : "·"));
        }))),
      h("div.row.wrap.center", h("a.btn.ghost", { href: "#/" }, "Practise"), h("a.btn.ghost", { href: "#/sims" }, "Labs"), h("a.btn.ghost", { href: "#/games" }, "Games"), h("a.btn.ghost", { href: "#/glossary" }, "Glossary"))));
  };
  paint();
  const off = store.onChange((w) => { if (w === "progress" || w === "quests") { /* claim buttons repaint themselves */ } });
  return () => off();
}
