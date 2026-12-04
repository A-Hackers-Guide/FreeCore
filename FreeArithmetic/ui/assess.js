// Assessment screens: adaptive placement test per subject (grade + strand report), printable
// certificates for mastered units, and the parents' skill plan.
import { h, icon, toast } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById, gradeIndex } from "../engine/contract.js";
import { loadArea, gradesWith, categoriesFor, skillsFor, allSkills, skill as getSkill } from "../engine/curriculum.js";
import { placementInit, placementPickCategory, placementAnswer, placementResult, unitStatus, certificateCode, skillPlan } from "../engine/assess.js";
import { randomSeed, makeRng } from "../engine/rng.js";
import { runSession } from "./session.js";
import { skillHref, gradeLabel, emptyState, medal, scoreBar } from "./common.js";
import { sfx, confetti, reducedMotion } from "./fx.js";

const gName = (g) => (GRADES.find((x) => x.id === g) || {}).name || g;
const STATUS = { strong: ["💪", "Strong", "Answered above the overall level"], ok: ["✅", "On track", "Secure at the overall level"], work: ["🛠️", "Needs work", "Missed questions at or below the overall level"] };
const catName = (areaId, catId) => {
  for (const g of GRADES) { const c = categoriesFor(areaId, g.id).find((x) => x.id === catId); if (c) return c.name; }
  return catId;
};

/* ------------------------------------------------------------ placement */
export async function placementPage(root, params, q) {
  const p = store.me();
  if (!q.area) {
    root.replaceChildren(h("div.page",
      h("div.page-head", h("div", h("h1", "🧭 Placement test"), h("p.muted", "About 10-16 questions per subject that get harder or easier as you answer. You get a working grade, a strand-by-strand report and a list of skills to start with. No hints, no pressure: it's fine not to know."))),
      h("div.area-grid", AREAS.map((a) => {
        const pl = p.placement[a.id];
        return h("a.area-card", { href: "#/diagnostic?area=" + a.id, style: { "--ac": a.color } }, h("span.area-emoji", a.icon), h("b", a.name),
          h("span.small.muted", pl ? `Last result: ${gradeLabel(pl.grade)} · ${new Date(pl.at).toLocaleDateString()}` : "Not taken yet"));
      })),
      h("p.small.muted", "Parents: results also appear in the Parents & teachers report and feed the ", h("a", { href: "#/plan" }, "skill plan"), ".")));
    return;
  }
  const ar = areaById(q.area);
  if (!ar) { location.hash = "#/diagnostic"; return; }
  await loadArea(ar.id);
  const gs = gradesWith(ar.id);
  if (!gs.length) { root.replaceChildren(emptyState("🧭", "No skills yet", "This subject has no skills to test.")); return; }
  const startIdx = Math.max(0, gs.findIndex((g) => gradeIndex(g.id) >= gradeIndex(p.grade || "3")));
  let pst = placementInit(gs.length, startIdx);
  const rng = makeRng(randomSeed());
  let curCat = null;
  const usedSkills = new Set();
  const host = h("div.sess-host");
  root.replaceChildren(h("div.skill-page", { style: { "--ac": ar.color } }, host));
  const sess = runSession(host, {
    title: `${ar.name} placement test`, subtitle: "Do your best, it's okay to not know", mode: "placement", feedback: "end", allowHints: false, allowSolution: false, calc: false, endable: false,
    next: () => {
      if (pst.done) return null;
      const g = gs[pst.cur];
      const cats = categoriesFor(ar.id, g.id);
      curCat = placementPickCategory(pst, cats.map((c) => c.id));
      const cat = cats.find((c) => c.id === curCat) || cats[0];
      const pool = (cat ? cat.skills : skillsFor(ar.id, g.id)).filter((s) => !usedSkills.has(s.id));
      const sk = rng.pick(pool.length ? pool : skillsFor(ar.id, g.id));
      usedSkills.add(sk.id);
      return { skill: sk, level: 2, seed: randomSeed() };
    },
    onAnswer: ({ ok }) => { pst = placementAnswer(pst, ok, curCat); },
    onFinish: (r) => {
      const res = placementResult(pst);
      const g = gs[res.gradeIdx] || gs[0];
      const strands = res.strands.map((s) => ({ ...s, topGrade: s.top >= 0 ? gs[s.top].id : null }));
      store.recordPlacement(ar.id, { grade: g.id, correct: res.correct, total: res.total, strands: strands.map(({ cat, status, topGrade, asked, correct }) => ({ cat, status, topGrade, asked, correct })) });
      store.logEvent("tests", 1);
      const next = gs[Math.min(gs.length - 1, res.gradeIdx + (res.passedAny ? 1 : 0))];
      const weak = new Set(strands.filter((s) => s.status === "work").map((s) => s.cat));
      // Start-here list: weak strands first (at the working grade), then the next grade's first unmastered skills.
      const recs = [];
      for (const c of categoriesFor(ar.id, g.id)) if (weak.has(c.id)) { const s = c.skills.find((x) => store.scoreOf(x.id) < 80); if (s) recs.push(s); }
      for (const c of categoriesFor(ar.id, next.id)) { const s = c.skills.find((x) => store.scoreOf(x.id) < 80); if (s && !recs.includes(s)) recs.push(s); }
      sfx("win");
      host.replaceChildren(h("div.page.report",
        h("div.report-hero", h("div.big-emoji", "🧭"), h("h1", res.passedAny ? `You're working at ${g.name} level` : `Let's start at ${g.name}`),
          h("p.muted", `${ar.name} · ${res.correct} of ${res.total} correct. ${res.passedAny ? `Next up: ${next.name} skills.` : "Build up from the basics."}`)),
        h("div.row.wrap.center",
          h("a.btn.primary", { href: `#/?area=${ar.id}&grade=${next.id}`, onclick: () => store.updateProfile({ viewGrade: next.id, lastArea: ar.id }) }, `Go to ${next.name} ${ar.name}`),
          h("a.btn.ghost", { href: "#/plan" }, "Skill plan"),
          h("a.btn.ghost", { href: "#/diagnostic" }, "Another subject")),
        strands.length ? h("section.card", h("h2.section-h", "Strand by strand"), strandTable(ar.id, strands)) : null,
        h("h2.section-h", "Start with these"),
        h("div.cat-list", recs.slice(0, 8).map((s) => h("a.skill-row", { href: skillHref(s) }, h("span.skill-code", s.code), h("span.skill-name", s.name, h("span.small.muted.block", `${gName(s.grade)} · ${s.catName}`)), h("span.sbar-empty"), medal(store.scoreOf(s.id), !!store.skillState(s.id), 0.7))))));
      return true;
    },
  });
  return () => sess.stop();
}
function strandTable(areaId, strands) {
  return h("div.table-wrap", h("table.data.strand-table",
    h("thead", h("tr", h("th", "Strand"), h("th", "Result"), h("th", "Highest grade right"), h("th", "Score"))),
    h("tbody", strands.map((s) => { const [em, label, tip] = STATUS[s.status] || STATUS.ok;
      return h("tr", h("td", catName(areaId, s.cat)), h("td", { title: tip }, `${em} ${label}`), h("td", s.topGrade ? gradeLabel(s.topGrade) : "–"), h("td", `${s.correct}/${s.asked}`)); }))));
}

/* --------------------------------------------------------- certificates */
async function loadUsedAreas(p) {
  const used = new Set(Object.values(p.skills).map((s) => s.area).filter(Boolean));
  await Promise.all([...used].map((a) => loadArea(a).catch(() => null)));
  return [...used];
}
function unitsFor(p, areas) {
  const st = (id) => store.skillState(id, p);
  const out = [];
  for (const a of areas) for (const g of gradesWith(a)) {
    const cats = categoriesFor(a, g.id);
    if (!cats.some((c) => c.skills.some((s) => st(s.id)))) continue;
    for (const u of unitStatus(cats, st)) out.push({ ...u, area: a, grade: g.id });
  }
  return out;
}
export async function certificatesPage(root, params, q) {
  const p = (q.p && store.getProfile(q.p)) || store.me();
  const areas = await loadUsedAreas(p);
  if (q.cat && q.area && q.grade) return certificateView(root, p, q);
  const units = unitsFor(p, areas);
  const earned = units.filter((u) => u.level).sort((a, b) => b.at - a.at);
  const close = units.filter((u) => !u.level && u.proficient > 0).sort((a, b) => b.proficient / b.total - a.proficient / a.total).slice(0, 12);
  const href = (u) => `#/certificates?p=${encodeURIComponent(p.id)}&area=${u.area}&grade=${u.grade}&cat=${encodeURIComponent(u.cat.id)}`;
  root.replaceChildren(h("div.page.cert-page",
    h("div.page-head", h("div", h("h1", "🎓 Certificates"), h("p.muted.small", `${p.avatar} ${p.name}: earn a certificate for every unit. Gold when every skill in the unit reaches a Mastery score of 100, silver when every skill is at 80 or more.`))),
    earned.length ? h("div.cert-grid", earned.map((u) => h("a.cert-card." + u.level, { href: href(u), style: { "--ac": areaById(u.area).color } },
      h("span.cert-seal", u.level === "mastery" ? "🥇" : "🥈"), h("b", u.cat.name), h("span.small.muted", `${areaById(u.area).name} · ${gName(u.grade)}`),
      h("span.small", u.level === "mastery" ? "Mastery certificate" : "Proficiency certificate"), h("span.small.muted", "Open & print")))) :
      emptyState("🎓", "No certificates yet", "Bring every skill in a unit to a Mastery score of 80 or more to earn your first one.", h("a.btn.primary", { href: "#/" }, "Start practising")),
    close.length ? h("section", h("h2.section-h", "Almost there"), h("div.cat-list", close.map((u) => h("a.skill-row", { href: `#/?area=${u.area}&grade=${u.grade}` },
      h("span.skill-code", areaById(u.area).icon), h("span.skill-name", u.cat.name, h("span.small.muted.block", `${areaById(u.area).name} · ${gName(u.grade)} · ${u.proficient} of ${u.total} skills at 80+`)), scoreBar(Math.round((u.proficient / u.total) * 100)), h("span.small.muted", `${u.total - u.proficient} to go`))))) : null));
}
function certificateView(root, p, q) {
  const ar = areaById(q.area);
  const cats = categoriesFor(q.area, q.grade);
  const cat = cats.find((c) => c.id === q.cat);
  if (!ar || !cat) { root.replaceChildren(emptyState("🎓", "Certificate not found", "", h("a.btn.primary", { href: "#/certificates" }, "All certificates"))); return; }
  const u = unitStatus([cat], (id) => store.skillState(id, p))[0];
  const back = h("a.btn.ghost.sm", { href: `#/certificates?p=${encodeURIComponent(p.id)}` }, "All certificates");
  if (!u.level) {
    root.replaceChildren(h("div.page", h("div.page-head.no-print", h("h1", "🎓 Not yet earned"), h("span.grow"), back),
      h("p", `${cat.name} (${ar.name}, ${gName(q.grade)}): ${u.proficient} of ${u.total} skills are at a Mastery score of 80 or more.`),
      h("div.cat-list", cat.skills.map((s) => h("a.skill-row", { href: skillHref(s) }, h("span.skill-code", s.code), h("span.skill-name", s.name), h("span.sbar-empty"), medal(store.scoreOf(s.id, p), !!store.skillState(s.id, p), 0.7))))));
    return;
  }
  const gold = u.level === "mastery";
  const date = new Date(u.at || Date.now()).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const code = certificateCode(p.id, q.area, q.grade, cat.id);
  const sheet = h("article.certificate" + (gold ? ".gold" : ".silver"), { style: { "--ac": ar.color }, "aria-label": "Certificate" },
    h("div.cert-inner",
      h("div.cert-top", h("span.cert-emoji", ar.icon), h("span.cert-kicker", gold ? "Certificate of Mastery" : "Certificate of Proficiency")),
      h("p.cert-small", "This certifies that"),
      h("h2.cert-name", `${p.avatar} ${p.name}`),
      h("p.cert-small", gold ? "reached a Mastery score of 100 in every skill of the unit" : "reached a Mastery score of 80 or more in every skill of the unit"),
      h("h3.cert-unit", cat.name),
      h("p.cert-meta", `${ar.name} · ${gName(q.grade)} · ${u.total} skill${u.total === 1 ? "" : "s"}`),
      h("ul.cert-skills", cat.skills.map((s) => h("li", s.name))),
      h("div.cert-foot",
        h("div", h("span.cert-line", date), h("span.cert-small", "Date")),
        h("div.cert-medal", { "aria-hidden": "true" }, gold ? "🥇" : "🥈"),
        h("div", h("span.cert-line", code), h("span.cert-small", "Certificate no.")))),
    h("p.cert-brand", "FreeArithmetic · progress saved on this device"));
  root.replaceChildren(h("div.page.cert-view",
    h("div.page-head.no-print", h("h1", "🎓 " + cat.name), h("span.grow"), back,
      h("button.btn.primary.sm", { type: "button", onclick: () => print() }, h("span", { html: icon("file"), style: "display:contents" }), "Print")),
    sheet));
  if (!reducedMotion()) setTimeout(() => confetti(sheet, 50), 200);
}

/* ------------------------------------------------------------ skill plan */
export async function planPage(root, params, q) {
  let who = (q.p && store.getProfile(q.p)) || store.me();
  const body = h("div");
  const tabs = h("div.chips.no-print", store.profiles().map((p) => h("button.chip" + (p.id === who.id ? ".on" : ""), { type: "button", onclick: (e) => { who = p; tabs.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); paint(); } }, p.avatar + " " + p.name)));
  root.replaceChildren(h("div.page.plan-page",
    h("div.page-head.no-print", h("div", h("h1", "📋 Skill plan"), h("p.muted.small", "A suggested week of practice built from placement results, recent mistakes, unit progress and skills due for review.")), h("span.grow"),
      h("a.btn.ghost.sm", { href: "#/parent" }, "Parent dashboard"),
      h("button.btn.primary.sm", { type: "button", onclick: () => print() }, h("span", { html: icon("file"), style: "display:contents" }), "Print plan")),
    tabs, body));
  async function paint() {
    body.replaceChildren(h("p.muted", "Building the plan…"));
    const plan = await buildPlanFor(who);
    body.replaceChildren(planView(who, plan));
  }
  await paint();
}
export async function buildPlanFor(p) {
  const used = new Set(Object.values(p.skills).map((s) => s.area).filter(Boolean));
  for (const a of Object.keys(p.placement || {})) used.add(a);
  if (!used.size) used.add(p.lastArea || "math");
  await Promise.all([...used].map((a) => loadArea(a).catch(() => null)));
  const areas = [];
  for (const a of used) {
    const gs = gradesWith(a);
    if (!gs.length) continue;
    const want = (p.placement[a] && p.placement[a].grade) || p.grade || "3";
    let gi = gs.findIndex((g) => g.id === want);
    if (gi < 0) gi = Math.max(0, gs.findIndex((g) => gradeIndex(g.id) >= gradeIndex(want)));
    const g = gs[gi], ng = gs[gi + 1];
    areas.push({ id: a, grade: g.id, cats: categoriesFor(a, g.id), nextCats: ng ? categoriesFor(a, ng.id) : [] });
  }
  const st = (id) => store.skillState(id, p);
  const all = allSkills().filter((s) => used.has(s.area));
  return { areas, ...skillPlan({ areas, st, allSkills: all, perDay: Math.max(2, Math.min(5, Math.round((p.settings.goal || 20) / 8))) }) };
}
function planView(p, plan) {
  const row = ({ skill: s, why }) => h("a.skill-row", { href: skillHref(s), style: { "--ac": areaById(s.area).color } },
    h("span.skill-code", areaById(s.area).icon), h("span.skill-name", s.name, h("span.small.muted.block", `${areaById(s.area).name} · ${gName(s.grade)} · ${why}`)),
    h("span.sbar-empty"), medal(store.scoreOf(s.id, p), !!store.skillState(s.id, p), 0.6));
  const sec = (emoji, title, note, list) => list.length ? h("section.card.plan-sec", h("h2.section-h", `${emoji} ${title}`), h("p.small.muted", note), h("div.cat-list", list.map(row))) : null;
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const pl = Object.entries(p.placement || {});
  return h("article.report-sheet.plan-sheet",
    h("header.rs-head", h("span.avatar.lg", { style: { "--pc": p.color } }, p.avatar),
      h("div.grow", h("h2", `${p.name}: skill plan`), h("p.small.muted", `${gradeLabel(p.grade)} · made ${new Date().toLocaleDateString()} · working grades: ${plan.areas.map((a) => `${areaById(a.id).name} ${gradeLabel(a.grade)}`).join(", ")}`))),
    h("section", h("h3", "This week"), h("div.plan-week", DAYS.map((d, i) => h("div.plan-day", h("b", d),
      plan.week[i] && plan.week[i].length ? h("ul.plain-list", plan.week[i].map(({ skill: s }) => h("li", h("a", { href: skillHref(s) }, s.name), h("span.small.muted", ` · ${areaById(s.area).name}`)))) : h("p.small.muted", "Free choice: a game, a lab or the daily challenge.")))),
      h("p.small.muted", "About 10-15 minutes a day. Aim for a Mastery score of 80+ before moving on; short daily sessions beat one long one.")),
    sec("🛠️", "Fix first", "Practised several times with under 70% right. A short lesson, then slow practice with hints, works best.", plan.fix),
    sec("🌱", "Next up", "The next skill in each unit at the working grade, in teaching order.", plan.next),
    sec("🔁", "Review to keep it fresh", "Skills that were secure but haven't been practised for three weeks or more.", plan.review),
    sec("🚀", "Stretch", "Most of this grade is secure: a preview of next grade's first units.", plan.stretch),
    !plan.fix.length && !plan.next.length && !plan.review.length && !plan.stretch.length ? h("p.muted", "Nothing to plan yet: practise a few skills or take a placement test first.") : null,
    pl.length ? h("section", h("h3", "Placement results"), h("ul.plain-list", pl.map(([a, r]) => h("li", `${areaById(a)?.name || a}: ${gradeLabel(r.grade)} (${r.correct}/${r.total}, ${new Date(r.at).toLocaleDateString()})`,
      r.strands && r.strands.some((s) => s.status === "work") ? h("span.small.muted", ` · needs work: ${r.strands.filter((s) => s.status === "work").map((s) => catName(a, s.cat)).join(", ")}`) : null)))) :
      h("p.small.muted.no-print", "Tip: a ", h("a", { href: "#/diagnostic" }, "placement test"), " in each subject makes this plan more accurate."),
    h("footer.small.muted", "Suggestions only, made on this device from this learner's own practice. Nothing is sent anywhere."));
}
