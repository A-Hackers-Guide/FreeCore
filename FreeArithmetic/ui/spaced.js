// Spaced practice screens: "Review mistakes" (missed problem types come back after 1, 3, 7, 14 days,
// engine/spaced.js) and the daily "Warm-up" (5 quick questions, due reviews + current level, with a streak).
import { h } from "../../core/core.js";
import * as store from "./store.js";
import { areaById } from "../engine/contract.js";
import { loadArea, skill as getSkill, categoriesFor } from "../engine/curriculum.js";
import { makeRng, randomSeed, hashStr, todayKey } from "../engine/rng.js";
import { INTERVALS, WARM_SIZE, buildWarmup } from "../engine/spaced.js";
import { runSession } from "./session.js";
import { emptyState, gradeLabel } from "./common.js";

const MAX_REVIEW = 10;
const loadFor = (ids, extra = []) => {
  const p = store.me();
  const areas = new Set([...extra, ...ids.map((id) => (p.skills[id] || {}).area).filter(Boolean)]);
  return Promise.all([...areas].map((a) => loadArea(a).catch(() => null)));
};
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const fmtDay = (k) => new Date(k + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const sizeFor = (e) => `${INTERVALS[Math.min(INTERVALS.length - 1, e.box)]}-day step`;

/* ------------------------------------------------------- review mistakes */
export async function reviewMistakesPage(root) {
  const p = store.me();
  await loadFor(Object.keys(p.missed || {}));
  const due = store.spacedDue(p).filter((e) => getSkill(e.id));
  const info = store.spacedInfo(p);
  let sess = null;
  const n = Math.min(MAX_REVIEW, due.length);
  const row = (e) => {
    const sk = getSkill(e.id);
    return h("div.q-item.sp-item", { style: { "--ac": areaById(sk.area).color }, dataset: { skill: e.id } },
      h("span.q-area", { "aria-hidden": "true" }, areaById(sk.area).icon),
      h("div.q-text", h("b", sk.name), h("span.small.muted.block", `${gradeLabel(sk.grade)} · missed ${plural(e.misses || 1, "time")} · ${sizeFor(e)}${e.streak ? " · 1 right so far" : ""}`)),
      h("span.q-badge", "Due"));
  };
  root.replaceChildren(h("div.page.queue-page.spaced-page",
    h("div.page-head", h("div", h("h1", h("span", { "aria-hidden": "true" }, "🛠️ "), "Review mistakes"),
      h("p.muted.small", "Problem types you got wrong come back after 1, 3, 7 and 14 days. Get one right on two different days in a row and it leaves the list.")),
      h("span.grow"),
      n ? h("button.btn.primary.big", { type: "button", dataset: { act: "start-review" }, onclick: () => start() }, `Review ${plural(n, "problem type")}`) : null),
    h("div.sp-stats", h("span.hchip", h("b", String(info.due)), " due now"), h("span.hchip", h("b", String(info.waiting)), " waiting"),
      info.next ? h("span.hchip", "Next: ", h("b", fmtDay(info.next))) : null),
    due.length ? h("div.q-list", due.map(row))
      : emptyState("🌿", info.waiting ? "Nothing due today" : "No missed problems", info.waiting ? `Your next review is ${fmtDay(info.next)}.` : "When you get a question wrong, its problem type shows up here to review later.", h("a.btn.primary", { href: "#/warmup" }, "Do today's warm-up"))));

  function start() {
    const items = due.slice(0, n);
    const before = new Set(items.map((e) => e.id));
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    sess = runSession(host, {
      title: "Review mistakes", subtitle: plural(items.length, "problem type"), mode: "spaced", count: items.length, showSkill: true, readBtn: true,
      next: (i) => (i < items.length ? { skill: getSkill(items[i].id), level: items[i].level || store.levelOf(items[i].id), seed: randomSeed() } : null),
      onFinish: (r) => {
        const left = store.me().missed || {};
        const cleared = [...before].filter((id) => !left[id]).length;
        store.recordTest({ mode: "Review mistakes", title: plural(items.length, "problem type"), correct: r.correct, total: r.results.length, ms: r.elapsed });
        store.logEvent("reviews");
        finished = { cleared, again: items.length - cleared };
        return false;
      },
      reportTitle: "Review done!",
      reportExtra: () => finished && h("p.muted", `${plural(finished.cleared, "problem type")} cleared. ${plural(finished.again, "type")} will come back on the schedule.`),
      again: () => reviewMistakesPage(root), backHref: "#/",
    });
  }
  let finished = null;
  return () => { if (sess) sess.stop(); };
}

/* --------------------------------------------------------------- warm-up */
// Skills at the learner's current level: those in progress (most recent first), else the start of the current grade.
async function currentSkills(p) {
  const area = p.lastArea || "math";
  await loadFor(Object.keys(p.skills), [area]);
  const inProgress = Object.entries(p.skills).filter(([id, s]) => s.s > 0 && s.s < 100 && getSkill(id)).sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 8).map(([id]) => id);
  if (inProgress.length >= 3) return inProgress;
  const grade = p.viewGrade || p.grade || "3";
  const base = categoriesFor(area, grade).flatMap((c) => c.skills.slice(0, 2)).filter((s) => store.scoreOf(s.id) < 100).slice(0, 8).map((s) => s.id);
  return [...new Set([...inProgress, ...base])];
}

export async function warmupPage(root) {
  const p = store.me();
  await loadFor(Object.keys(p.missed || {}));
  const due = store.spacedDue(p).filter((e) => getSkill(e.id));
  const current = await currentSkills(p);
  const info = store.warmInfo(p);
  let sess = null;
  const rng = makeRng(hashStr(todayKey() + p.id + (info.done ? ":again" : "")));
  const plan = buildWarmup({ due, current, n: WARM_SIZE, rng });
  const dueIn = plan.filter((x) => x.review).length;
  root.replaceChildren(h("div.page.queue-page.warm-page",
    h("div.page-head", h("div", h("h1", h("span", { "aria-hidden": "true" }, "☀️ "), "Warm-up"), h("p.muted.small", `${WARM_SIZE} quick questions: your reviews that are due, mixed with practice at your current level.`)), h("span.grow")),
    h("section.card.warm-card",
      h("div.warm-streak", h("span.warm-fire", { "aria-hidden": "true" }, "🔥"), h("b.warm-n", String(info.streak)), h("span.muted", info.streak === 1 ? "day streak" : "day streak")),
      h("p", info.done ? "Today's warm-up is done. Nice! You can do another one for fun." : info.streak ? "Do today's warm-up to keep your streak going." : "Do a warm-up today to start a streak."),
      plan.length ? h("p.small.muted", `${plural(plan.length, "question")}: ${plural(dueIn, "review")} + ${plural(plan.length - dueIn, "from your level")}.`) : null,
      info.best ? h("p.small.muted", `Best streak: ${plural(info.best, "day")}`) : null,
      plan.length ? h("button.btn.primary.big", { type: "button", dataset: { act: "start-warmup" }, onclick: () => start() }, info.done ? "Warm up again" : "Start warm-up")
        : h("p.muted", "Practise a few skills first, then come back for a warm-up."),
      h("a.btn.ghost.sm", { href: "#/spaced" }, `Review mistakes (${store.spacedInfo(p).due} due)`))));

  function start() {
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    let res = null;
    sess = runSession(host, {
      title: "Warm-up", subtitle: "5 quick questions", mode: "warmup", count: plan.length, showSkill: true, readBtn: true, fastAdvance: true, calc: false,
      next: (i) => (i < plan.length ? { skill: getSkill(plan[i].skill), level: (due.find((d) => d.id === plan[i].skill) || {}).level || store.levelOf(plan[i].skill), seed: randomSeed() } : null),
      onFinish: (r) => { res = store.recordWarmup({ correct: r.correct, total: r.results.length }); store.logEvent("warmups"); return false; },
      reportTitle: "Warm-up done!",
      reportExtra: () => res && h("p.warm-result", "🔥 ", h("b", String(res.streak)), res.streak === 1 ? " day streak" : " day streak", h("span.muted", ` · best ${res.best}`)),
      again: () => warmupPage(root), backHref: "#/",
    });
  }
  return () => { if (sess) sess.stop(); };
}
