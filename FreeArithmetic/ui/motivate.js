// Review queue (spaced repetition for skills whose Mastery score is falling or due),
// unit lessons (a short worked lesson for a whole unit before practice), the
// mastery sticker collection and the week strip on the home page.
import { h, toast } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById } from "../engine/contract.js";
import { loadArea, loadAll, gradesWith, categoriesFor, lessonFor, unitLessonFor, skill as getSkill, makeProblem } from "../engine/curriculum.js";
import { md, inline } from "../engine/render.js";
import { formatAnswer } from "../engine/check.js";
import { todayKey, addDays, randomSeed, makeRng } from "../engine/rng.js";
import { collectionStatus, freshness, reviewInterval, AREA_TIERS } from "../engine/motivate.js";
import { SIMS } from "../sims/index.js";
import { simsForSkill } from "../engine/extras.js";
import { runSession } from "./session.js";
import { skillHref, gradeLabel, medal, emptyState, scoreBar } from "./common.js";
import { sayMarkup, canSpeak, stopSpeaking, sfx, confetti } from "./fx.js";

const firstPara = (txt) => String(txt || "").split(/\n\s*\n/).find((x) => x.trim() && !x.trim().startsWith("#")) || "";

/* ------------------------------------------------------------ week strip */
// Last 7 days: a flame for days that counted towards the streak, a shield for days a
// streak shield covered. Shown under the home greeting.
export function weekStrip(p) {
  const today = todayKey();
  const need = Math.max(1, Math.min(p.settings.goal || 20, 10));
  const frozen = new Set(p.frozen || []);
  const cells = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const day = p.days[d];
    const on = (day && day.q >= need) || !!p.daily[d];
    const fz = !on && frozen.has(d);
    const wd = new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "narrow" });
    cells.push(h("span.wk-day" + (on ? ".on" : fz ? ".frozen" : "") + (i === 0 ? ".today" : ""), { title: d + (on ? ": learned" : fz ? ": covered by a streak shield" : "") },
      h("span.wk-e", { "aria-hidden": "true" }, on ? "🔥" : fz ? "🛡️" : "·"), h("span.wk-l", { "aria-hidden": "true" }, wd)));
  }
  const learned = cells.filter((c) => c.classList.contains("on")).length;
  return h("div.week-strip", { role: "img", "aria-label": `This week: learned on ${learned} of the last 7 days. ${p.shields || 0} streak shield${p.shields === 1 ? "" : "s"}. Best streak ${p.bestStreak || 0} days.` },
    ...cells,
    h("span.wk-meta.small", { "aria-hidden": "true" }, `🛡️ ${p.shields || 0}`, h("span.muted", ` · best ${p.bestStreak || 0}`)));
}

/* ------------------------------------------------------------ review queue */
export async function queuePage(root) {
  const p = store.me();
  const areas = [...new Set(Object.values(p.skills).map((s) => s.area).filter(Boolean))];
  await Promise.all(areas.map((a) => loadArea(a).catch(() => null)));
  const due = store.dueReviews(40).filter((r) => getSkill(r.id));
  let sess = null;
  const list = due.map((r) => {
    const sk = getSkill(r.id), st = store.skillState(r.id);
    const fresh = Math.round(freshness(st) * 100);
    const why = r.reason === "dropped" ? `Mastery score fell ${r.drop} points (best ${st.b}, now ${st.s})` : `Last practised ${Math.max(1, Math.round((Date.now() - (st.last || 0)) / 86400000))} days ago · review every ${reviewInterval(st)} days`;
    return h("div.q-item", { style: { "--ac": areaById(sk.area).color } },
      h("span.q-area", { "aria-hidden": "true" }, areaById(sk.area).icon),
      h("div.q-text", h("b", sk.name), h("span.small.muted.block", `${gradeLabel(sk.grade)} · ${why}`),
        h("span.q-fresh", { role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(fresh), "aria-label": `Memory freshness ${fresh}%` }, h("i", { style: { width: fresh + "%" } }))),
      h("span.q-badge" + (r.reason === "dropped" ? ".drop" : ""), r.reason === "dropped" ? "📉 Falling" : "⏰ Due"),
      h("a.btn.ghost.sm", { href: skillHref(sk), "aria-label": "Practise " + sk.name }, "Practise"));
  });
  const n = Math.min(8, due.length);
  root.replaceChildren(h("div.page.queue-page",
    h("div.page-head", h("div", h("h1", "🔁 Review queue"), h("p.muted.small", "Skills come back here when their Mastery score starts to fall or when it's time to refresh them. Reviews that go well wait longer before coming back; tricky ones return tomorrow.")), h("span.grow"),
      due.length ? h("button.btn.primary.big", { type: "button", onclick: () => start() }, `Review ${n} skill${n === 1 ? "" : "s"}`) : null),
    due.length ? h("div.q-list", list) : emptyState("🌿", "Nothing to review right now", "Practise some skills and they'll come back here at the right time to keep them fresh.", h("a.btn.primary", { href: "#/recommend" }, "Find something to practise"))));
  function start() {
    const pick = due.slice(0, n).map((r) => getSkill(r.id));
    const order = [];
    for (let k = 0; k < 2; k++) order.push(...makeRng(randomSeed()).shuffle(pick.slice()));
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const tally = {};
    sess = runSession(host, {
      title: "Review queue", subtitle: `${pick.length} skill${pick.length === 1 ? "" : "s"} to refresh`, mode: "queue", count: order.length, showSkill: true,
      next: (i) => ({ skill: order[i], level: store.levelOf(order[i].id), seed: randomSeed() }),
      onAnswer: ({ ok, sk }) => { const t = (tally[sk.id] ||= { c: 0, n: 0 }); t.n++; if (ok) t.c++; },
      onFinish: (r) => {
        for (const [id, t] of Object.entries(tally)) store.recordReview(id, t.c, t.n);
        store.recordTest({ mode: "Review queue", title: `${pick.length} skills`, correct: r.correct, total: r.results.length, ms: r.elapsed });
        store.logEvent("reviews");
        return false; // show the normal results report
      },
      again: () => queuePage(root), backHref: "#/queue",
    });
  }
  return () => { if (sess) sess.stop(); };
}

/* ------------------------------------------------------------- unit lesson */
// A short worked lesson for a whole unit, shown before practice. Uses the unit's own
// hand-written lesson when there is one, and always adds a mini lesson + worked example
// for each skill in the unit (built from the skill lessons and their generators).
export async function unitPage(root, params, q) {
  const p = store.me();
  const areaId = areaById(q.area) ? q.area : p.lastArea || "math";
  await loadArea(areaId);
  const gs = gradesWith(areaId);
  const grade = gs.find((g) => g.id === q.grade) ? q.grade : (gs.find((g) => g.id === (p.viewGrade || p.grade)) || gs[0] || {}).id;
  const cats = categoriesFor(areaId, grade);
  const ci = Math.max(0, cats.findIndex((c) => c.id === q.cat));
  const cat = cats[ci];
  const ar = areaById(areaId);
  if (!cat) { root.replaceChildren(emptyState("📖", "No unit here", "Pick another grade or subject.", h("a.btn.primary", { href: "#/" }, "Home"))); return; }
  const own = unitLessonFor(areaId, grade, cat.id);
  const lessons = cat.skills.map((s) => lessonFor(s));
  const intro = own || `# ${cat.name}\n\nThis unit has ${cat.skills.length} skill${cat.skills.length === 1 ? "" : "s"}. Read the key idea of each one below, look at the worked example, then practise.`;
  const sims = [];
  cat.skills.forEach((s, i) => { for (const m of simsForSkill(SIMS, s, lessons[i], 2)) if (!sims.includes(m) && sims.length < 4) sims.push(m); });
  const first = cat.skills.find((s) => store.scoreOf(s.id) < 80) || cat.skills[0];
  const prevC = cats[ci - 1], nextC = cats[ci + 1];
  const unitHref = (c) => `#/unit?area=${areaId}&grade=${grade}&cat=${c.id}`;
  root.replaceChildren(h("div.page.unit-page", { style: { "--ac": ar.color } },
    h("nav.crumbs", { "aria-label": "Breadcrumb" }, h("a", { href: `#/?area=${areaId}&grade=${grade}` }, ar.icon + " " + ar.name), " › ", h("a", { href: `#/?area=${areaId}&grade=${grade}` }, gradeLabel(grade)), " › ", h("span", "Unit " + cat.letter)),
    h("div.page-head", h("div", h("span.sess-code", "Unit " + cat.letter), h("h1", "📖 " + cat.name)), h("span.grow"),
      canSpeak ? h("button.btn.ghost.sm", { type: "button", onclick: () => sayMarkup(intro) }, "🔊 Read aloud") : null,
      h("a.btn.primary", { href: skillHref(first) }, "Start practising")),
    h("section.card.lesson.unit-lesson", h("div.md", { html: md(intro) })),
    h("section.card", h("h2.section-h", `🧩 The ${cat.skills.length} skill${cat.skills.length === 1 ? "" : "s"} in this unit`),
      h("div.unit-skills", cat.skills.map((s, i) => unitSkill(s, lessons[i])))),
    sims.length ? h("section.card", h("h2.section-h", "🔬 Labs for this unit"), h("div.lx-lab-row", sims.map((m) => h("a.lx-lab", { href: "#/sim/" + m.id }, h("span.lx-lab-icon", { "aria-hidden": "true" }, m.icon), h("span", h("b", m.title), h("span.small.muted.block", m.desc)))))) : null,
    h("div.row.wrap.center",
      h("a.btn.primary.big", { href: skillHref(first) }, "Start practising"),
      h("a.btn.ghost", { href: `#/review?area=${areaId}&grade=${grade}&cat=${cat.id}` }, "🏁 Unit review"),
      prevC ? h("a.btn.ghost", { href: unitHref(prevC) }, "← " + prevC.name) : null,
      nextC ? h("a.btn.ghost", { href: unitHref(nextC) }, nextC.name + " →") : null)));
  store.logEvent("lessons");
  return () => stopSpeaking();
}
function unitSkill(sk, lesson) {
  const ex = h("div.unit-ex");
  const d = h("details.recap.unit-skill",
    h("summary", h("span.skill-code", sk.code), h("b", sk.name), h("span.grow"), medal(store.scoreOf(sk.id), !!store.skillState(sk.id), 0.55)),
    h("div.md", { html: md(firstPara(lesson)) }),
    ex,
    h("div.row", h("a.btn.ghost.sm", { href: skillHref(sk, "learn") }, "Full lesson"), h("a.btn.primary.sm", { href: skillHref(sk) }, "Practise")));
  // Worked example, made when the learner opens the skill (keeps the page fast).
  d.addEventListener("toggle", () => {
    if (!d.open || ex.childElementCount) return;
    let pr;
    try { pr = makeProblem(sk, 1, (sk.id.length * 7919 + 17) >>> 0); } catch { return; }
    ex.append(h("div.unit-ex-box", h("b.small", "Worked example"), h("div.md", { html: md(pr.q) }),
      pr.choices && pr.a.kind !== "order" ? h("ol.lchoices", { type: "A" }, pr.choices.map((c) => h("li", { html: inline(c) }))) : null,
      h("ol.lsteps.on", (pr.steps || []).map((s) => h("li.lstep.on", { html: md(s) }))),
      h("p", h("b", "Answer: "), h("span", { html: inline(formatAnswer(pr.a, pr)) }))));
  });
  return d;
}

/* ----------------------------------------------------- learn-first card */
// Shown on a skill's practice page the first time: the key idea, a link to the full
// lesson and the unit lesson, then "Start practising" mounts the session.
export function learnFirstCard(sk, lesson, onStart) {
  const unitHref = `#/unit?area=${sk.area}&grade=${sk.grade}&cat=${sk.category}`;
  const hasUnit = !!unitLessonFor(sk.area, sk.grade, sk.category);
  const go = h("button.btn.primary.big", { type: "button", onclick: onStart }, "Start practising");
  const card = h("section.card.learn-first",
    h("div.lf-head", h("span.lf-e", { "aria-hidden": "true" }, "🌱"), h("div", h("h2", "New skill: " + sk.name), h("p.small.muted", "Here's the key idea in one minute. Read it, then start practising."))),
    h("div.md", { html: md(firstPara(lesson)) }),
    h("div.row.wrap", go, h("a.btn.ghost", { href: `#/learn/${encodeURIComponent(sk.id)}?a=${sk.area}` }, "📖 Full lesson with example"),
      hasUnit ? h("a.btn.ghost", { href: unitHref }, "🧩 Unit lesson") : null));
  setTimeout(() => go.focus({ preventScroll: true }), 30);
  return card;
}

/* ---------------------------------------------------------- collection */
export function collectionSection(p, onWear) {
  const items = collectionStatus(p.skills);
  const got = items.filter((i) => i.unlocked).length;
  const byArea = AREAS.map((a) => ({ a, list: items.filter((i) => i.area === a.id) }));
  const tile = (it) => {
    const name = areaById(it.area)?.name || "all subjects";
    return h("div.coll-item" + (it.unlocked ? ".on" : ""),
      h("span.coll-e", { "aria-hidden": "true" }, it.unlocked ? it.icon : "🔒"),
      h("b.small", it.unlocked ? it.name : "Locked"),
      h("span.small.muted", it.unlocked ? `Mastered ${it.need}+ in ${name}` : `Master ${it.need} skill${it.need === 1 ? "" : "s"} in ${name} (${it.have}/${it.need})`),
      it.unlocked ? h("button.btn.ghost.sm", { type: "button", "aria-pressed": String(p.avatar === it.icon), "aria-label": `Wear ${it.name} as your avatar`, onclick: () => { store.updateProfile({ avatar: it.icon }); sfx("pop"); toast(`${it.icon} You're wearing ${it.name}!`); onWear && onWear(); } }, p.avatar === it.icon ? "Wearing" : "Wear") : null);
  };
  return h("section.collection", { id: "collection" },
    h("h2.section-h", `🎒 Mastery collection (${got} of ${items.length})`),
    h("p.muted.small", `Master skills to unlock stickers: one for each subject at ${AREA_TIERS.join(", ")} mastered skills, and star stickers for your total. Wear any sticker you've unlocked as your avatar. Saved on this device only.`),
    h("div.coll-row", items.filter((i) => !i.area).map(tile)),
    ...byArea.map(({ a, list }) => h("div.coll-area", { style: { "--ac": a.color } }, h("h3.small", a.icon + " " + a.name), h("div.coll-row", list.map(tile)))));
}
