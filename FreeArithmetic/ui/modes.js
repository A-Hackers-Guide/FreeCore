// Practice modes: quiz, test, unit test, timed drill, sprint, survival, endless,
// zen, fact fluency; daily challenge; custom mix; mistakes; flashcards; assignments.
import { h, icon, toast, shareOrCopy, sendToMessenger } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById } from "../engine/contract.js";
import { loadArea, skillsFor, skill as getSkill, makeProblem, categoriesFor } from "../engine/curriculum.js";
import { makeRng, randomSeed, dailySeed, todayKey, addDays, strToSeed, seedToStr, hashStr } from "../engine/rng.js";
import { md, inline } from "../engine/render.js";
import { formatAnswer } from "../engine/check.js";
import { isDue } from "../engine/mastery.js";
import { CHALLENGE_MS, challengeStart, challengeStep, challengeKey } from "../engine/motivate.js";
import { runSession } from "./session.js";
import { scopePicker } from "./scope.js";
import { ensureSkill, emptyState, gradeLabel, skillHref, fmtMs } from "./common.js";
import { sfx, confetti } from "./fx.js";

export const MODES = [
  { id: "quiz", emoji: "❓", name: "Quiz", desc: "10 questions with feedback after each one.", count: 10 },
  { id: "test", emoji: "📝", name: "Test", desc: "20 questions, results at the end. Calculator off unless allowed in Settings.", count: 20, feedback: "end", test: true },
  { id: "unit", emoji: "📚", name: "Unit test", desc: "15 questions covering one whole unit.", count: 15, feedback: "end", test: true, unit: true },
  { id: "drill", emoji: "⏱️", name: "Timed drill", desc: "As many as you can in 2 minutes.", time: 120000, fast: true },
  { id: "sprint", emoji: "⚡", name: "Sprint", desc: "60 seconds. Go go go!", time: 60000, fast: true },
  { id: "challenge", emoji: "🏆", name: "Challenge", desc: "A 90-second round: every 3 in a row makes questions harder and raises your combo. Beat your best score!", time: CHALLENGE_MS, fast: true, challenge: true },
  { id: "survival", emoji: "❤️", name: "Survival", desc: "Keep going until you lose 3 lives.", lives: 3 },
  { id: "endless", emoji: "♾️", name: "Endless", desc: "Questions forever, finish whenever you like." },
  { id: "zen", emoji: "🧘", name: "Zen", desc: "No timer, no score. Just calm practice." },
  { id: "facts", emoji: "🔢", name: "Fact fluency", desc: "Fast number facts: +, −, ×, ÷ up to 12, 6 seconds each.", facts: true },
];

export async function modesPage(root) {
  const p = store.me();
  root.replaceChildren(h("div.page",
    h("h1", "Practice modes"),
    h("p.muted", "Pick how you want to practise, then choose the subject, grade and unit."),
    h("div.mode-grid", MODES.map((m) => h("a.mode-card", { href: "#/run/" + m.id }, h("span.mode-emoji", m.emoji), h("b", m.name), h("span.small.muted", m.desc))),
      h("a.mode-card", { href: "#/diagnostic" }, h("span.mode-emoji", "🧭"), h("b", "Placement / diagnostic"), h("span.small.muted", "Find your level in any subject.")),
      h("a.mode-card", { href: "#/daily" }, h("span.mode-emoji", "☀️"), h("b", "Daily challenge"), h("span.small.muted", "Same 10 questions for everyone in your grade today.")),
      h("a.mode-card", { href: "#/mix" }, h("span.mode-emoji", "🎛️"), h("b", "Custom mix"), h("span.small.muted", "Choose exactly which skills to mix.")),
      h("a.mode-card", { href: "#/warmup" }, h("span.mode-emoji", "☀️"), h("b", "Warm-up"), h("span.small.muted", `5 quick questions${store.warmInfo(p).streak ? " · 🔥 " + store.warmInfo(p).streak : ""}`)),
      h("a.mode-card", { href: "#/spaced" }, h("span.mode-emoji", "🛠️"), h("b", "Review mistakes"), h("span.small.muted", `Spaced: 1, 3, 7, 14 days · ${store.spacedInfo(p).due} due`)),
      h("a.mode-card", { href: "#/mistakes" }, h("span.mode-emoji", "🛠️"), h("b", "Mistakes review"), h("span.small.muted", `${p.mistakes.length} to fix`)),
      h("a.mode-card", { href: "#/flash" }, h("span.mode-emoji", "🃏"), h("b", "Flashcards"), h("span.small.muted", "Spaced repetition that remembers what you forget."))),
    p.tests.length ? h("section", h("h2.section-h", "Recent results"), h("div.table-wrap", h("table.data", h("thead", h("tr", h("th", "When"), h("th", "Mode"), h("th", "What"), h("th", "Score"))),
      h("tbody", p.tests.slice(0, 10).map((t) => h("tr", h("td", new Date(t.at).toLocaleDateString()), h("td", t.mode), h("td", t.title || ""), h("td", `${t.correct}/${t.total}`))))))) : null));
}

// Fact fluency problems (made here, not from the curriculum).
function factProblem(op, max, rng) {
  let a = rng.int(0, max), b = rng.int(0, max), q, ans;
  if (op === "+") { q = `${a} + ${b}`; ans = a + b; }
  else if (op === "-") { if (b > a) [a, b] = [b, a]; q = `${a} - ${b}`; ans = a - b; }
  else if (op === "x") { q = `${a} \\times ${b}`; ans = a * b; }
  else { b = rng.int(1, max); const c = a * b; q = `${c} \\div ${b}`; ans = a; }
  return { q: `$${q} = $ [[blank]]`, a: { kind: "num", value: ans }, hints: [], steps: [`$${q} = ${ans}$`], keypad: "num", data: { op, a, b } };
}

export async function runModePage(root, params, q) {
  const m = MODES.find((x) => x.id === params.mode);
  if (!m) { location.hash = "#/modes"; return; }
  const p = store.me();
  const start = h("button.btn.primary.big", { type: "button" }, "Start");
  let scope = null, picker = null, opts = { op: "x", max: 12, count: m.count || 10, timer: true };
  const extra = h("div.mode-opts");
  if (m.facts) {
    const opSel = h("div.seg", ["+", "-", "x", "/"].map((o) => h("button.seg-btn" + (o === opts.op ? ".on" : ""), { type: "button", onclick: (e) => { opts.op = o; opSel.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); } }, { "+": "＋ Add", "-": "− Subtract", x: "× Multiply", "/": "÷ Divide" }[o])));
    const maxSel = h("select.input", { onchange: () => { opts.max = Number(maxSel.value); } }, [5, 10, 12, 15, 20].map((n) => h("option", { value: n, selected: n === 12 }, `Up to ${n}`)));
    extra.append(h("div.field", h("span", "Operation"), opSel), h("label.field", h("span", "Numbers"), maxSel));
  } else {
    picker = await scopePicker({ area: q.area, grade: q.grade, onChange: (s) => { scope = s; start.disabled = !s.skills.length; } });
    scope = picker.get();
    extra.append(picker.el);
    if (m.count) {
      const cnt = h("select.input", { onchange: () => { opts.count = Number(cnt.value); } }, [5, 10, 15, 20, 25, 30, 40, 50].map((n) => h("option", { value: n, selected: n === m.count }, `${n} questions`)));
      extra.append(h("label.field", h("span", "Length"), cnt));
    }
  }
  root.replaceChildren(h("div.page",
    h("div.page-head", h("span.mode-emoji.lg", m.emoji), h("div", h("h1", m.name), h("p.muted", m.desc))),
    h("section.card", m.unit ? h("p.small.muted", "Choose a unit (or the whole grade) to be tested on.") : null, extra, h("div.row", h("span.grow"), start))));
  start.onclick = () => go();
  function go() {
    const rng = makeRng(randomSeed());
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const title = m.facts ? `${m.name}: ${{ "+": "addition", "-": "subtraction", x: "multiplication", "/": "division" }[opts.op]}` :
      `${m.name}: ${areaById(scope.area).name}, ${gradeLabel(scope.grade)}${scope.catName ? " · " + scope.catName : ""}`;
    const skills = scope ? scope.skills : [];
    // unit/test: balanced across skills; others random
    const order = skills.length ? rng.shuffle(skills.slice()) : [];
    // Challenge mode: start one level below the learner's average and climb with the streak.
    let cs = null, best = null;
    const ckey = m.challenge ? challengeKey(scope.area, scope.grade, scope.cat) : null;
    if (m.challenge) {
      const avg = order.reduce((t, s) => t + store.levelOf(s.id), 0) / Math.max(1, order.length);
      cs = challengeStart(Math.max(1, Math.round(avg) - 1));
    }
    const prevBest = m.challenge ? ((store.me().challenge || {})[ckey] || {}).best || 0 : 0;
    const sess = runSession(host, {
      title, mode: m.id, count: m.count ? opts.count : null, timeLimit: m.time || null, lives: m.lives ?? null, feedback: m.feedback,
      perQuestion: m.facts ? 6000 : null, fastAdvance: m.fast || m.facts, calc: !m.facts, noCalc: m.test && !store.setting("calcInTests"),
      allowHints: !m.test && !m.facts && !m.challenge, allowSolution: !m.test && !m.challenge, showSkill: !m.facts, endable: true,
      scoreLabel: m.challenge ? "Points" : null,
      score: m.challenge ? () => ({ value: cs.score.toLocaleString(), sub: `Level ${cs.level} · combo ×${cs.combo}${prevBest ? " · best " + prevBest.toLocaleString() : ""}` }) : null,
      onAnswer: m.challenge ? ({ ok }) => { const before = cs.combo; cs = challengeStep(cs, ok); if (cs.combo > before) { sfx("combo"); toast(`Combo ×${cs.combo}! Level ${cs.level}`, { id: "fa-combo", ms: 1400 }); } } : null,
      next: (i) => m.facts ? { problem: factProblem(opts.op, opts.max, rng) } : { skill: order[i % order.length], level: m.challenge ? cs.level : m.id === "zen" ? Math.max(1, store.levelOf(order[i % order.length].id) - 1) : store.levelOf(order[i % order.length].id), seed: randomSeed() },
      onFinish: (r) => {
        if (m.challenge) { best = store.recordChallenge(ckey, cs.score); store.addXP(Math.round(cs.score / 20), "challenge"); if (best.isBest && cs.score > 0) { sfx("goal"); } }
        const nb = store.recordTest({ mode: m.name, title: m.facts ? title : (scope.catName || gradeLabel(scope.grade) + " " + areaById(scope.area).name), correct: r.correct, total: r.results.length, ms: r.elapsed });
        if (m.facts) store.addXP(r.correct * 3, "facts");
        return false;
      },
      reportExtra: m.facts ? (r) => h("p.muted", `Average ${(r.elapsed / Math.max(1, r.results.length) / 1000).toFixed(1)} s per fact`)
        : m.challenge ? () => h("div.challenge-result", h("p.challenge-points", h("b", cs.score.toLocaleString()), " points"),
          h("p.muted", best && best.isBest && cs.score > 0 ? "🏆 New personal best!" : `Your best here: ${(best ? best.best : prevBest).toLocaleString()} points`),
          h("p.small.muted", `Reached level ${cs.level} · longest run ${cs.best} in a row`)) : null,
      again: () => go(), backHref: "#/modes",
    });
    host.classList.toggle("zen", m.id === "zen");
    cleanup = () => sess.stop();
  }
  let cleanup = () => {};
  if (q.go && scope && scope.skills.length) go();
  return () => cleanup();
}

/* ------------------------------------------------------------ daily */
export async function dailyPage(root) {
  const p = store.me();
  const day = todayKey();
  const grade = p.grade || "3";
  const done = p.daily[day];
  const cal = h("div.daily-cal", Array.from({ length: 28 }, (_, i) => {
    const d = addDays(day, i - 27);
    const r = p.daily[d];
    return h("span.dcell" + (r ? (r.score === r.total ? ".perfect" : ".done") : "") + (d === day ? ".today" : ""), { title: d + (r ? `: ${r.score}/${r.total}` : "") }, String(Number(d.slice(8))));
  }));
  const startBtn = h("button.btn.primary.big", { type: "button", onclick: () => go() }, done ? "Play again (practice)" : "Start today's challenge");
  root.replaceChildren(h("div.page.daily",
    h("div.daily-hero", h("div.big-emoji", done ? "🌟" : "☀️"), h("h1", "Daily challenge"),
      h("p", `${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · ${gradeLabel(grade)}`),
      h("p.muted", "Ten questions: six math, two science, two English. Everyone in your grade gets the same set today, so you can compare with friends."),
      done ? h("p.daily-score", `Today: ${done.score}/${done.total} in ${fmtMs(done.ms)}`) : null, startBtn),
    h("h2.section-h", `🔥 ${store.streak(p)} day streak`), cal));
  async function go() {
    await Promise.all(["math", "science", "ela"].map((a) => loadArea(a)));
    const rng = makeRng(dailySeed("daily:" + grade, day));
    const pickFrom = (a) => { let list = skillsFor(a, grade); if (!list.length) list = skillsFor(a); return list; };
    const plan = [..."mmmmmmssee"].map((c) => { const list = pickFrom({ m: "math", s: "science", e: "ela" }[c]); return { skill: rng.pick(list), level: 2, seed: (rng() * 4294967296) >>> 0 }; });
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const sess = runSession(host, {
      title: "Daily challenge", subtitle: day, mode: "daily", count: plan.length, showSkill: true, allowSolution: true,
      next: (i) => plan[i],
      onFinish: (r) => {
        if (!done) { const nb = store.recordDaily(day, { score: r.correct, total: r.results.length, ms: r.elapsed }); store.addXP(25, "daily"); }
        return false;
      },
      reportTitle: "Daily challenge complete!",
      reportExtra: () => h("p.muted", "Come back tomorrow for a new set."),
      shareUrl: location.href.split("#")[0] + "#/daily", backHref: "#/daily",
    });
    cleanup = () => sess.stop();
  }
  let cleanup = () => {};
  return () => cleanup();
}

/* -------------------------------------------------------------- mix */
export async function mixPage(root, params, q) {
  let scope;
  const count = h("select.input", [10, 15, 20, 30, 50].map((n) => h("option", { value: n }, `${n} questions`)));
  const start = h("button.btn.primary.big", { type: "button" }, "Start mix");
  const picker = await scopePicker({ skills: "pick", onChange: (s) => { scope = s; start.disabled = !s.skills.length; } });
  scope = picker.get();
  root.replaceChildren(h("div.page", h("h1", "🎛️ Custom mix"), h("p.muted", "Choose a unit or tick individual skills, then practise them shuffled together."),
    h("section.card", picker.el, h("div.row", h("label.field", h("span", "Length"), count), h("span.grow"), start))));
  let cleanup = () => {};
  start.onclick = () => {
    const skills = scope.skills.slice();
    const n = Number(count.value);
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const rng = makeRng(randomSeed());
    const sess = runSession(host, { title: "Custom mix", subtitle: `${skills.length} skills`, mode: "mix", count: n, showSkill: true,
      next: (i) => { if (i % skills.length === 0) rng.shuffle(skills); const sk = skills[i % skills.length]; return { skill: sk, level: store.levelOf(sk.id), seed: randomSeed() }; },
      onFinish: (r) => { store.recordTest({ mode: "Custom mix", title: `${skills.length} skills`, correct: r.correct, total: r.results.length, ms: r.elapsed }); return false; },
      backHref: "#/mix" });
    cleanup = () => sess.stop();
  };
  return () => cleanup();
}

/* --------------------------------------------------------- mistakes */
export async function mistakesPage(root) {
  const p = store.me();
  const list = p.mistakes.slice(0, 100);
  if (!list.length) { root.replaceChildren(h("div.page", emptyState("🎉", "No mistakes to fix", "When you get a question wrong it shows up here so you can try it again.", h("a.btn.primary", { href: "#/" }, "Go practise")))); return; }
  const areas = new Set(list.map((m) => (store.skillState(m.skill) || {}).area).filter(Boolean));
  await Promise.all([...areas].map((a) => loadArea(a).catch(() => null)));
  const valid = list.filter((m) => getSkill(m.skill));
  const groups = {};
  for (const m of valid) (groups[m.skill] ||= []).push(m);
  let cleanup = () => {};
  const run = (items) => {
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const sess = runSession(host, { title: "Fix your mistakes", subtitle: "The same questions you missed. Get one right to clear it.", mode: "mistakes", count: items.length, showSkill: true,
      next: (i) => ({ skill: items[i].skill, level: items[i].level || 1, seed: items[i].seed }),
      onAnswer: ({ ok, p: prob }) => { if (ok) store.resolveMistake(prob.skill, prob.seed); },
      backHref: "#/mistakes", again: () => mistakesPage(root) });
    cleanup = () => sess.stop();
  };
  root.replaceChildren(h("div.page",
    h("div.page-head", h("h1", "🛠️ Mistakes review"), h("span.grow"), h("button.btn.primary", { type: "button", onclick: () => run(valid.slice(0, 20)) }, `Retry ${Math.min(20, valid.length)} now`)),
    h("p.muted", "Each mistake is saved with its exact question, so you can retry the very same one. Getting it right clears it."),
    h("div.cat-list", Object.entries(groups).map(([id, ms]) => { const sk = getSkill(id); return h("div.skill-row",
      h("span.skill-code", sk.code), h("span.skill-name", sk.name, h("span.skill-meta", `${areaById(sk.area).name} · ${gradeLabel(sk.grade)} · ${ms.length} to fix`)),
      h("button.btn.ghost.sm", { type: "button", onclick: () => run(ms) }, "Retry"), h("a.btn.ghost.sm", { href: skillHref(sk, "learn") }, "Learn")); }))));
  return () => cleanup();
}

/* ------------------------------------------------------- flashcards */
export async function flashPage(root) {
  const p = store.me();
  let cleanup = () => {};
  const due = () => Object.entries(p.cards).filter(([, c]) => isDue(c)).map(([k, c]) => ({ key: k, ...c }));
  async function home() {
    let scope;
    const n = h("select.input", [10, 20, 30].map((k) => h("option", { value: k }, `${k} new cards`)));
    const picker = await scopePicker({ onChange: (s) => { scope = s; } });
    scope = picker.get();
    const d = due();
    root.replaceChildren(h("div.page",
      h("h1", "🃏 Flashcards"),
      h("p.muted", "Cards you find hard come back sooner; easy ones wait longer (spaced repetition). Make cards from any unit, then review a little every day."),
      h("div.flash-stats", h("div.stat", h("b", String(Object.keys(p.cards).length)), h("span", "cards")), h("div.stat", h("b", String(d.length)), h("span", "due now"))),
      d.length ? h("button.btn.primary.big", { type: "button", onclick: () => review(d) }, `Review ${d.length} due card${d.length === 1 ? "" : "s"}`) : h("p", "Nothing due right now. 🎉"),
      h("section.card", h("h2.section-h", "Make new cards"), picker.el, h("div.row", h("label.field", h("span", "How many"), n), h("span.grow"),
        h("button.btn.primary", { type: "button", onclick: () => {
          const rng = makeRng(randomSeed());
          const cards = [];
          for (let i = 0; i < Number(n.value) && scope.skills.length; i++) {
            const sk = scope.skills[i % scope.skills.length];
            const seed = (rng() * 4294967296) >>> 0;
            cards.push({ key: `${sk.id}:${seed}`, skill: sk.id, seed, level: Math.max(1, store.levelOf(sk.id)), area: sk.area });
          }
          review(cards, true);
        } }, "Make & study")))));
  }
  async function review(cards, isNew) {
    await Promise.all([...new Set(cards.map((c) => c.area).filter(Boolean))].map((a) => loadArea(a).catch(() => null)));
    let i = 0, right = 0;
    const show = () => {
      if (i >= cards.length) {
        sfx("win");
        root.replaceChildren(h("div.page.report", h("div.report-hero", h("div.big-emoji", "🃏"), h("h1", "Session done!"), h("p", `${cards.length} cards · ${right} remembered`)),
          h("div.row.center", h("button.btn.primary", { type: "button", onclick: home }, "Back to flashcards"))));
        store.addXP(cards.length * 2, "flash");
        return;
      }
      const c = cards[i];
      const sk = getSkill(c.skill);
      let prob;
      try { prob = makeProblem(sk, c.level || 1, c.seed); } catch { i++; return show(); }
      const back = h("div.flash-back", { hidden: true },
        h("div.flash-ans", { html: inline(formatAnswer(prob.a, prob)) }),
        prob.steps.length ? h("ol.sorry-steps", prob.steps.slice(0, 4).map((s) => h("li", { html: md(s) }))) : null);
      const rate = h("div.flash-rate", { hidden: true }, [["Again", 1], ["Hard", 3], ["Good", 4], ["Easy", 5]].map(([l, qv]) => h("button.btn" + (qv === 4 ? ".primary" : ".ghost"), { type: "button", onclick: () => {
        store.reviewCard(c.key, qv, { skill: c.skill, seed: c.seed, level: c.level, area: c.area || sk.area });
        if (qv >= 3) right++; else cards.push({ ...c });
        i++; show();
      } }, l)));
      const flip = h("button.btn.primary.big", { type: "button", onclick: () => { back.hidden = false; rate.hidden = false; flip.hidden = true; rate.querySelector(".btn.primary").focus(); } }, "Show answer");
      root.replaceChildren(h("div.page.flash",
        h("div.row", h("span.small.muted", `Card ${i + 1} of ${cards.length}`), h("span.grow"), h("span.chip.sm", sk ? sk.name : ""), h("button.btn.ghost.sm", { type: "button", onclick: home }, "Stop")),
        h("div.flash-card", h("div.md", { html: md(prob.q) }), prob.choices && prob.a.kind !== "order" ? h("ol.lchoices", { type: "A" }, prob.choices.map((x) => h("li", { html: inline(x) }))) : null, back),
        h("div.row.center", flip), rate));
      flip.focus();
    };
    show();
  }
  await home();
  return () => cleanup();
}

/* ------------------------------------------------------ assignments */
// Link: #/assign?s=id1,id2&n=10&seed=abc&t=Title&a=area
export async function assignPage(root, params, q) {
  // A link can carry anything: at most 40 plain skill ids and a short title.
  const ids = [...new Set(String(q.s || "").slice(0, 2000).split(",").filter((x) => /^[\w.-]{1,40}$/.test(x)))].slice(0, 40);
  if (!ids.length) { root.replaceChildren(h("div.page", emptyState("📬", "No assignment here", "Teachers and parents can make an assignment link from the Parents & teachers page.", h("a.btn.primary", { href: "#/parent" }, "Make an assignment")))); return; }
  const skills = [];
  for (const id of ids) { const sk = await ensureSkill(id, q.a); if (sk) skills.push(sk); }
  if (!skills.length) { root.replaceChildren(h("div.page", emptyState("🔍", "Skills not found", "This link may be from a newer version."))); return; }
  const n = Math.max(1, Math.min(60, Number(q.n) || 10));
  const seed = q.seed ? strToSeed(q.seed) : hashStr(ids.join(","));
  const link = location.href;
  const title = String(q.t || "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, 80) || "Assignment";
  store.addAssigned({ link, title, skills: ids, n, at: Date.now() });
  const rng = makeRng(seed);
  const plan = Array.from({ length: n }, (_, i) => ({ skill: skills[i % skills.length], level: Math.max(1, Math.min(5, Number(q.l) || 2)), seed: (rng() * 4294967296) >>> 0 }));
  let cleanup = () => {};
  const go = () => {
    const host = h("div.sess-host");
    root.replaceChildren(h("div.skill-page", host));
    const sess = runSession(host, { title, subtitle: `${n} questions · ${skills.map((s) => s.name).join(", ").slice(0, 120)}`, mode: "assigned", count: n, showSkill: skills.length > 1,
      next: (i) => plan[i],
      onFinish: (r) => { store.markAssignedDone(link, r.correct); store.recordTest({ mode: "Assignment", title, correct: r.correct, total: r.results.length, ms: r.elapsed }); return false; },
      reportExtra: (r) => h("div.row.center", h("button.btn.ghost", { type: "button", onclick: () => sendToMessenger({ text: `${store.me().name} finished "${title}": ${r.correct}/${r.results.length} correct in ${fmtMs(r.elapsed)} (FreeArithmetic)`, url: link }) }, h("span", { html: icon("chat"), style: "display:contents" }), "Send result to teacher")),
      shareUrl: link, again: go, backHref: "#/" });
    cleanup = () => sess.stop();
  };
  root.replaceChildren(h("div.page", h("div.daily-hero", h("div.big-emoji", "📬"), h("h1", title), h("p", `${n} questions on: ${skills.map((s) => s.name).join(", ")}`),
    h("p.muted.small", "Everyone with this link gets the same questions."), h("button.btn.primary.big", { type: "button", onclick: go }, "Start"))));
  return () => cleanup();
}
