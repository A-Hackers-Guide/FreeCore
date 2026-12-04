// Skill practice (Mastery score), Learn (lesson + step-through worked example +
// check for understanding) and the per-subject diagnostic.
import { h, icon, toast } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById, gradeIndex } from "../engine/contract.js";
import { loadArea, gradesWith, categoriesFor, skillsFor, lessonFor, makeProblem } from "../engine/curriculum.js";
import { md, inline } from "../engine/render.js";
import { renderVisual } from "../engine/visual.js";
import { formatAnswer } from "../engine/check.js";
import { placementStart, placementAnswer } from "../engine/mastery.js";
import { randomSeed, makeRng } from "../engine/rng.js";
import { runSession } from "./session.js";
import { ensureSkill, skillHref, gradeLabel, emptyState, medal } from "./common.js";
import { say, sayMarkup, stopSpeaking, canSpeak, reducedMotion, sfx } from "./fx.js";
import { SIMS } from "../sims/index.js";
import { simsForSkill } from "../engine/extras.js";
import { lessonExtras } from "./explore.js";

const notFound = (root) => root.replaceChildren(emptyState("🔍", "Skill not found", "It may have moved. Try searching for it.", h("a.btn.primary", { href: "#/search" }, "Search skills")));
function crumbs(sk) {
  const ar = areaById(sk.area);
  return h("nav.crumbs", { "aria-label": "Breadcrumb" },
    h("a", { href: `#/?area=${sk.area}&grade=${sk.grade}` }, ar.icon + " " + ar.name), " › ",
    h("a", { href: `#/?area=${sk.area}&grade=${sk.grade}` }, gradeLabel(sk.grade)), " › ",
    h("span", sk.catName));
}
function upNextOf(sk) {
  const cat = categoriesFor(sk.area, sk.grade).find((c) => c.id === sk.category);
  if (!cat) return null;
  const i = cat.skills.findIndex((s) => s.id === sk.id);
  return cat.skills[i + 1] || null;
}

export async function practicePage(root, params, q) {
  const sk = await ensureSkill(params.id, q.a);
  if (!sk) return notFound(root);
  const nxt = upNextOf(sk);
  const host = h("div.sess-host");
  const sims = simsForSkill(SIMS, sk, lessonFor(sk), 2);
  root.replaceChildren(h("div.skill-page", { style: { "--ac": areaById(sk.area).color } }, crumbs(sk), host,
    sims.length ? h("div.sim-strip", h("span.small.muted", "Try the lab: "), sims.map((s) => h("a.chip", { href: "#/sim/" + s.id }, s.icon + " " + s.title))) : null));
  const sess = runSession(host, {
    title: sk.name, code: sk.code, subtitle: `${gradeLabel(sk.grade)} · ${sk.catName}`, mode: "practice", adaptive: true, practiceSkill: sk,
    next: () => ({ skill: sk, level: store.levelOf(sk.id), seed: randomSeed() }),
    learnHref: skillHref(sk, "learn"), upNext: nxt ? skillHref(nxt) : null, backHref: `#/?area=${sk.area}&grade=${sk.grade}`,
    again: () => practicePage(root, params, q),
  });
  return () => sess.stop();
}

/* ----------------------------------------------------------------- learn */
export async function learnPage(root, params, q) {
  const sk = await ensureSkill(params.id, q.a);
  if (!sk) return notFound(root);
  const lesson = lessonFor(sk) || `**${sk.name}**\n\nWork through the example below step by step, then try a few questions yourself.`;
  let seedN = 1;
  const exHost = h("div.learn-example");
  const checkHost = h("div.learn-check");
  const cleanups = [];
  const page = h("div.page.learn", { style: { "--ac": areaById(sk.area).color } },
    crumbs(sk),
    h("div.page-head", h("div", h("span.sess-code", sk.code), h("h1", "Learn: " + sk.name)), h("span.grow"),
      canSpeak ? h("button.btn.ghost.sm", { type: "button", onclick: () => sayMarkup(lesson) }, h("span", { html: icon("volume"), style: "display:contents" }), "Read lesson") : null,
      h("a.btn.primary", { href: skillHref(sk) }, "Practise")),
    h("section.card.lesson", h("h2.section-h", "📖 Lesson"), h("div.md", { html: md(lesson) }), lessonPicture(sk)),
    lessonExtras(sk, lesson),
    h("section.card", h("div.row", h("h2.section-h.grow", "🎬 Watch it step by step"), h("button.btn.ghost.sm", { type: "button", onclick: () => { seedN++; example(); } }, "Another example")), exHost),
    h("section.card", h("h2.section-h", "✅ Check for understanding"), h("p.muted.small", "Three quick questions. They don't change your Mastery score."), checkHost),
    h("div.row.center", h("a.btn.primary.big", { href: skillHref(sk) }, "Start practising"), h("a.btn.ghost", { href: `#/?area=${sk.area}&grade=${sk.grade}` }, "Back to skills")));
  root.replaceChildren(page);
  store.logEvent("lessons");
  function example() {
    for (const f of cleanups.splice(0)) f();
    let p;
    try { p = makeProblem(sk, 1, (sk.id.length * 7919 + seedN * 104729) >>> 0); } catch { exHost.replaceChildren(h("p.muted", "No example available.")); return; }
    cleanups.push(stepPlayer(exHost, p));
  }
  example();
  let k = 0;
  const startCheck = () => {
    const s = runSession(checkHost, {
      title: "Quick check", mode: "check", count: 3, record: false, calc: false, endable: false, autoAdvance: false,
      next: (i) => ({ skill: sk, level: Math.min(2, 1 + Math.floor(i / 2)), seed: (sk.id.length * 31 + 1000 + i + k * 3) >>> 0 }),
      onFinish: (r) => {
        const good = r.correct >= 2;
        if (good) sfx("win");
        checkHost.replaceChildren(h("div.check-done" + (good ? ".ok" : ""), h("div.big-emoji", good ? "🎉" : "💪"),
          h("h3", `${r.correct} of ${r.results.length} right`),
          h("p", good ? "You're ready to practise!" : "Have another look at the example, then try again."),
          h("div.row.center", h("a.btn.primary", { href: skillHref(sk) }, "Practise now"), h("button.btn.ghost", { type: "button", onclick: () => { k++; startCheck(); } }, "Try 3 more"))));
      },
    });
    cleanups.push(() => s.stop());
  };
  startCheck();
  return () => { for (const f of cleanups.splice(0)) f(); stopSpeaking(); };
}

// "Picture it": a visual from a gentle example problem, drawn in with a short animation
// (static when motion is reduced). Only shown when the skill's problems carry a visual.
function lessonPicture(sk) {
  for (let t = 0; t < 4; t++) {
    let p;
    try { p = makeProblem(sk, 1, (sk.id.length * 131 + t * 7) >>> 0); } catch { return null; }
    if (!p.visual) { if (t === 1) return null; continue; }
    let svg = "";
    try { svg = renderVisual(p.visual, { math: inline }); } catch { return null; }
    if (!svg) return null;
    return h("figure.lesson-pic" + (reducedMotion() ? ".still" : ""), h("div.qv-visual", { html: svg }), h("figcaption.small.muted", "Picture it: a visual like the ones you'll see in this skill."));
  }
  return null;
}

// "Video-like" worked example: the question, then each step appears in turn
// with optional narration. Play / pause / step / restart; respects reduced motion.
export function stepPlayer(host, p) {
  let i = 0, playing = false, timer = 0, speed = 1, narrate = false;
  let svg = "";
  if (p.visual) { try { svg = renderVisual(p.visual, { math: inline }); } catch {} }
  const steps = (p.steps || []).concat([`**Answer:** ${formatAnswer(p.a, p)}`]);
  const stepEls = steps.map((s, n) => h("li.lstep", { html: md(s) }));
  const list = h("ol.lsteps", stepEls);
  const dots = h("div.ldots", steps.map((_, n) => h("button.ldot", { type: "button", "aria-label": `Step ${n + 1}`, onclick: () => go(n + 1) })));
  const playBtn = h("button.btn.primary.sm", { type: "button", onclick: () => (playing ? pause() : play()) });
  const speedSel = h("select.input.sm", { "aria-label": "Speed", onchange: () => { speed = Number(speedSel.value); } }, [["0.75", "0.75×"], ["1", "1×"], ["1.5", "1.5×"], ["2", "2×"]].map(([v, l]) => h("option", { value: v, selected: v === "1" }, l)));
  const narr = canSpeak ? h("label.row.small", h("input", { type: "checkbox", onchange: (e) => { narrate = e.target.checked; } }), "Narrate") : null;
  const stage = h("div.lstage" + (reducedMotion() ? ".still" : ""),
    h("div.lq", h("div.md", { html: md(p.q) }), svg ? h("div.qv-visual", { html: svg }) : null,
      p.choices && p.a.kind !== "order" ? h("ol.lchoices", { type: "A" }, p.choices.map((c) => h("li", { html: inline(c) }))) : null),
    list);
  const controls = h("div.lcontrols",
    h("button.icon-btn", { type: "button", "aria-label": "Restart", html: icon("replay10"), onclick: () => go(0) }),
    h("button.icon-btn", { type: "button", "aria-label": "Previous step", html: icon("prev"), onclick: () => go(i - 1) }),
    playBtn,
    h("button.icon-btn", { type: "button", "aria-label": "Next step", html: icon("next"), onclick: () => go(i + 1) }),
    dots, h("span.grow"), speedSel, narr);
  host.replaceChildren(stage, controls);
  function paint() {
    stepEls.forEach((e, n) => { e.classList.toggle("on", n < i); e.classList.toggle("cur", n === i - 1); });
    dots.querySelectorAll(".ldot").forEach((d, n) => d.classList.toggle("on", n < i));
    playBtn.replaceChildren(h("span", { html: icon(playing ? "pause" : "play"), style: "display:contents" }), playing ? "Pause" : i >= steps.length ? "Replay" : i ? "Continue" : "Play");
    const cur = stepEls[i - 1];
    if (cur && i > 0) cur.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }
  function go(n) {
    i = Math.max(0, Math.min(steps.length, n));
    paint();
    if (narrate && i > 0) sayMarkup(steps[i - 1]);
  }
  function tick() {
    if (!playing) return;
    if (i >= steps.length) { pause(); return; }
    go(i + 1);
    const len = String(steps[i - 1] || "").length;
    timer = setTimeout(tick, (1800 + Math.min(4000, len * 35)) / speed);
  }
  function play() { if (i >= steps.length) i = 0; playing = true; if (narrate && i === 0) sayMarkup(p.q); paint(); timer = setTimeout(tick, 700 / speed); }
  function pause() { playing = false; clearTimeout(timer); paint(); }
  paint();
  return () => { playing = false; clearTimeout(timer); };
}

/* ------------------------------------------------------------- diagnostic */
export async function diagnosticPage(root, params, q) {
  const p = store.me();
  if (!q.area) {
    root.replaceChildren(h("div.page",
      h("h1", "Diagnostic"),
      h("p.muted", "Answer questions that get harder or easier as you go. In a few minutes we'll find your level in a subject and recommend where to start."),
      h("div.area-grid", AREAS.map((a) => {
        const pl = p.placement[a.id];
        return h("a.area-card", { href: "#/diagnostic?area=" + a.id, style: { "--ac": a.color } }, h("span.area-emoji", a.icon), h("b", a.name),
          h("span.small.muted", pl ? `Last result: ${gradeLabel(pl.grade)}` : "Not taken yet"));
      }))));
    return;
  }
  const ar = areaById(q.area);
  if (!ar) { location.hash = "#/diagnostic"; return; }
  await loadArea(ar.id);
  const gs = gradesWith(ar.id);
  const startIdx = Math.max(0, gs.findIndex((g) => gradeIndex(g.id) >= gradeIndex(p.grade || "3")));
  let pst = placementStart(gs.length, startIdx);
  const rng = makeRng(randomSeed());
  const host = h("div.sess-host");
  root.replaceChildren(h("div.skill-page", { style: { "--ac": ar.color } }, host));
  const sess = runSession(host, {
    title: `${ar.name} diagnostic`, subtitle: "Do your best, it's okay to not know", mode: "placement", feedback: "end", allowHints: false, allowSolution: false, calc: false, endable: false,
    next: () => {
      if (pst.done) return null;
      const g = gs[pst.cur];
      const list = skillsFor(ar.id, g.id);
      return { skill: rng.pick(list), level: 2, seed: randomSeed() };
    },
    onAnswer: ({ ok }) => { pst = placementAnswer(pst, ok); },
    onFinish: (r) => {
      const g = gs[pst.result] || gs[0];
      const passed = pst.passedAny;
      store.recordPlacement(ar.id, { grade: g.id, correct: r.correct, total: r.results.length });
      const next = gs[Math.min(gs.length - 1, pst.result + (passed ? 1 : 0))];
      const recs = categoriesFor(ar.id, next.id).map((c) => c.skills.find((s) => store.scoreOf(s.id) < 80)).filter(Boolean).slice(0, 8);
      sfx("win");
      host.replaceChildren(h("div.page.report",
        h("div.report-hero", h("div.big-emoji", "🧭"), h("h1", passed ? `You're working at ${g.name} level` : `Let's start at ${g.name}`),
          h("p.muted", `${ar.name} · ${r.correct} of ${r.results.length} correct. ${passed ? `Next up: ${next.name} skills.` : "Build up from the basics."}`)),
        h("div.row.wrap.center",
          h("a.btn.primary", { href: `#/?area=${ar.id}&grade=${next.id}`, onclick: () => store.updateProfile({ viewGrade: next.id, lastArea: ar.id }) }, `Go to ${next.name} ${ar.name}`),
          h("a.btn.ghost", { href: "#/diagnostic" }, "Another subject")),
        h("h2.section-h", "Start with these"),
        h("div.cat-list", recs.map((s) => h("a.skill-row", { href: skillHref(s) }, h("span.skill-code", s.code), h("span.skill-name", s.name), h("span.sbar-empty"), medal(store.scoreOf(s.id), !!store.skillState(s.id), 0.7))))));
      return true;
    },
  });
  return () => sess.stop();
}
