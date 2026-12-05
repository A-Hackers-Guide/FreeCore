// One engine for every question-answering mode: adaptive practice (Mastery score),
// quizzes, tests, placement, timed drills, survival, endless, zen, daily, mistakes,
// custom mixes and assigned sets. Layout: question card + stats rail,
// big Submit button, "Sorry, incorrect" explanation screen, results report.
import { h, icon, toast, keepAwake, shareOrCopy, gamepadMap, shortcut, device, registerCommand } from "../../core/core.js";
import { isPicking } from "../../core/messenger.js";
import { practiceCard, sendCard, sendLabel } from "./cards.js";
import { md, inline, plain } from "../engine/render.js";
import { check, formatAnswer } from "../engine/check.js";
import { makeProblem, skill as getSkill } from "../engine/curriculum.js";
import { questionView } from "./question.js";
import { sessionEnter } from "./enterkey.js";
import * as store from "./store.js";
import { sfx, confetti, praise, stopSpeaking, buddyLine, reducedMotion, toggleSound } from "./fx.js";
import { playerLevel } from "../engine/mastery.js";
import { band, BAND_LABEL, questionsToMaster } from "../engine/mastery.js";
import { readAloudButton, stopReading, questionSpeech } from "./voiceread.js";
import { medal, scoreBar, openToolsDrawer, badgeToast, fmtMs } from "./common.js";

export function runSession(root, cfg) {
  const st = { i: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, start: Date.now(), qStart: Date.now(), lives: cfg.lives ?? null, results: [], done: false, hintsUsed: 0, paused: false };
  const cleanups = [];
  let cur = null, qv = null, hintIdx = 0, attempts = 0, timerId = 0, perQTimer = 0;
  keepAwake(true, "session");
  cleanups.push(() => keepAwake(false, "session"));

  const page = h("div.page.sess" + (cfg.mode ? ".sess-" + cfg.mode : ""));
  const head = h("div.sess-head",
    h("div.sess-title", cfg.code ? h("span.sess-code", cfg.code) : null, h("h1", cfg.title || "Practice"), cfg.subtitle ? h("span.muted.small", cfg.subtitle) : null),
    h("div.sess-actions",
      cfg.learnHref ? h("a.btn.ghost.sm", { href: cfg.learnHref }, h("span", { html: icon("book"), style: "display:contents" }), "Learn") : null,
      cfg.calc !== false ? h("button.btn.ghost.sm", { type: "button", onclick: () => openToolsDrawer(cfg) }, h("span", { html: icon("build"), style: "display:contents" }), "Tools") : null,
      muteBtn(),
      cfg.endable !== false && cfg.count == null && !cfg.timeLimit ? h("button.btn.ghost.sm", { type: "button", onclick: () => finish() }, "Finish") : null));
  const card = h("section.sess-card", { "aria-live": "polite" });
  const rail = h("aside.sess-rail");
  const statQ = h("b", "0"), statT = h("b", "0:00"), statScore = h("b.ss-num", "0");
  const scoreWrap = h("div.ss-box", h("div.ss-label", cfg.adaptive ? "Mastery score" : cfg.lives != null ? "Lives" : cfg.scoreLabel || "Score"), statScore, h("div.ss-sub"));
  rail.append(
    h("div.rail-stat", h("span", "Questions"), statQ),
    h("div.rail-stat", h("span", cfg.timeLimit ? "Time left" : "Time"), statT),
    scoreWrap);
  const body = h("div.sess-body", card, rail);
  page.append(head, body);
  root.replaceChildren(page);

  const skillSt = () => (cfg.practiceSkill ? store.skillState(cfg.practiceSkill.id) : null);
  function updateRail() {
    statQ.textContent = String(st.i);
    const el = Date.now() - st.start;
    statT.textContent = cfg.timeLimit ? fmtMs(Math.max(0, cfg.timeLimit - el)) : fmtMs(el);
    const sub = scoreWrap.querySelector(".ss-sub");
    if (cfg.adaptive && cfg.practiceSkill) {
      const s = store.scoreOf(cfg.practiceSkill.id);
      statScore.textContent = String(s);
      scoreWrap.dataset.band = band(s, true);
      sub.replaceChildren(scoreBar(s), h("span.small.muted", BAND_LABEL[band(s, true)]));
    } else if (cfg.score) {
      const sc = cfg.score(st) || {};
      statScore.textContent = String(sc.value ?? st.correct);
      sub.textContent = sc.sub || "";
    } else if (cfg.lives != null) {
      statScore.textContent = "❤️".repeat(Math.max(0, st.lives)) || "0";
      sub.textContent = `${st.correct} correct`;
    } else {
      statScore.textContent = String(st.correct);
      sub.textContent = cfg.count ? `of ${cfg.count}` : st.i ? `${Math.round((st.correct / Math.max(1, st.i)) * 100)}% right` : "";
    }
  }
  timerId = setInterval(() => {
    if (st.paused || st.done) return;
    updateRail();
    if (cfg.timeLimit && Date.now() - st.start >= cfg.timeLimit) finish("time");
  }, 500);
  cleanups.push(() => clearInterval(timerId));
  const onVis = () => { st.paused = document.hidden; };
  document.addEventListener("visibilitychange", onVis);
  cleanups.push(() => document.removeEventListener("visibilitychange", onVis));

  function next() {
    if (st.done) return;
    clearTimeout(perQTimer);
    if (cfg.readBtn) stopReading();
    if (cfg.count != null && st.i >= cfg.count) return finish();
    let spec = null;
    try { spec = cfg.next(st.i, st); } catch (e) { console.error(e); }
    if (!spec) return finish();
    let p;
    try { p = spec.problem || makeProblem(spec.skill, spec.level || 1, spec.seed >>> 0); }
    catch (e) { console.error(e); st.i++; return next(); }
    cur = { spec, p, sk: typeof spec.skill === "string" ? getSkill(spec.skill) : spec.skill };
    hintIdx = 0; attempts = 0;
    st.qStart = Date.now();
    renderQuestion();
    if (cfg.perQuestion) perQTimer = setTimeout(() => { if (!cur.answered) answer(null, true); }, cfg.perQuestion);
  }

  function renderQuestion() {
    const { p, sk } = cur;
    const hintBox = h("div.sess-hints");
    const msg = h("div.sess-msg", { role: "status" });
    qv = questionView(p, { onSubmit: (v) => answer(v), area: sk && sk.area, category: sk && sk.category });
    const submitBtn = h("button.btn.primary.sess-submit", { type: "button", onclick: () => answer(qv.value()) }, "Submit");
    const hintBtn = cfg.allowHints !== false && p.hints && p.hints.length ? h("button.btn.ghost", { type: "button", onclick: () => {
      if (hintIdx < p.hints.length) { hintBox.append(h("div.hint", h("span.hint-n", "Hint " + (hintIdx + 1)), h("div", { html: md(p.hints[hintIdx]) }))); hintIdx++; st.hintsUsed++; }
      if (hintIdx >= p.hints.length) hintBtn.disabled = true;
    } }, h("span", { html: icon("info"), style: "display:contents" }), "Hint") : null;
    const showBtn = cfg.allowSolution !== false && cfg.feedback !== "end" ? h("button.btn.ghost", { type: "button", onclick: () => { if (!cur.answered) answer(null, false, true); } }, "Show me how") : null;
    const progress = cfg.count ? h("div.sess-progress", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(cfg.count), "aria-valuenow": String(st.i) }, h("i", { style: { width: (st.i / cfg.count) * 100 + "%" } })) : null;
    const qhead = h("div.sess-qhead",
      h("span.small.muted", cfg.count ? `Question ${st.i + 1} of ${cfg.count}` : `Question ${st.i + 1}`),
      sk && cfg.showSkill ? h("span.chip.sm", sk.name) : null,
      cfg.perQuestion ? h("span.sess-qtimer", h("i", { style: { animationDuration: cfg.perQuestion + "ms" } })) : null);
    const readBtn = cfg.readBtn ? readAloudButton(() => questionSpeech(p)) : null;
    card.replaceChildren(progress, qhead, qv.el, hintBox, msg, h("div.sess-buttons", hintBtn, showBtn, readBtn, h("span.grow"), submitBtn));
    card._msg = msg; card._submit = submitBtn;
    card.scrollTop = 0;
  }

  function answer(input, timedOut = false, gaveUp = false) {
    if (!cur || cur.answered || st.done) return;
    const { p, sk, spec } = cur;
    let res;
    if (gaveUp) res = { ok: false, msg: "" };
    else if (timedOut) res = { ok: false, msg: "Time's up!" };
    else res = check(input, p.a, p);
    if (res.blank) { card._msg.textContent = res.msg; card._msg.className = "sess-msg warn"; qv.focus(); return; }
    if (!res.ok && res.equivalent && attempts < 2) {
      attempts++;
      card._msg.textContent = res.msg || "Almost - check the form of your answer.";
      card._msg.className = "sess-msg warn";
      qv.focus();
      return;
    }
    if (!res.ok && !timedOut && !gaveUp && res.msg && /couldn't read|Type a|Write an|Put|Use exactly|Choose/.test(res.msg) && attempts < 2) {
      attempts++;
      card._msg.textContent = res.msg; card._msg.className = "sess-msg warn"; qv.focus();
      return;
    }
    cur.answered = true;
    // The key press that submitted (Enter in the answer box, a choice's letter)
    // is still bubbling to onKey below; it must not also press "Got it" / "Next".
    cur.answeredAt = performance.now();
    clearTimeout(perQTimer);
    const ms = Date.now() - st.qStart;
    const ok = !!res.ok;
    st.i++;
    if (ok) { st.correct++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else { st.wrong++; st.streak = 0; if (st.lives != null) st.lives--; }
    const rec = sk && cfg.record !== false ? store.recordAnswer({ skill: sk.id, area: sk.area, correct: ok, level: p.level, ms, hinted: hintIdx > 0, mode: cfg.mode || "practice", seed: p.seed, given: Array.isArray(input) ? input.join(",") : input, streak: st.streak, adaptive: !!cfg.adaptive || cfg.mode === "practice" || cfg.mode === "queue" }) : {};
    st.results.push({ skill: sk && sk.id, p, input, ok, ms, msg: res.msg });
    if (cfg.onAnswer) cfg.onAnswer({ ok, p, sk, input, rec }, st);
    for (const b of rec.newBadges || []) badgeToast(b);
    if (rec.levelUp) { toast("Level up! You reached a new level."); sfx("level"); }
    if (rec.goalReached) { toast("🎯 Daily goal reached! Your streak is safe for today.", { id: "fa-goal" }); sfx("goal"); confetti(card, 50); }
    for (const it of rec.newItems || []) { toast(`${it.icon} New sticker for your collection: ${it.name}! You can wear it as your avatar.`, { action: "See", onAction: () => { location.hash = "#/awards?tab=collection"; } }); sfx("unlock"); }
    if (rec.newShields) { toast(`🛡️ You earned a streak shield! It covers one missed day.`); sfx("shield"); }
    qv.lock(ok);
    updateRail();
    if (cfg.feedback === "end") {
      sfx("tick");
      setTimeout(next, 150);
      return;
    }
    if (ok) {
      sfx("correct");
      const words = res.msg ? res.msg : praise();
      card._msg.className = "sess-msg ok";
      card._msg.replaceChildren(h("span.ok-icon", "✓"), h("b", words), cfg.adaptive && rec.score != null ? h("span.small.muted", ` Mastery score ${rec.prev} → ${rec.score}`) : null,
        buddy(st.streak >= 3 && st.streak % 3 === 0 ? "streak" : st.lastWrong ? "comeback" : ms < 4000 && st.i > 1 && Math.random() < 0.4 ? "fast" : "correct", st.streak));
      st.lastWrong = false;
      if (st.streak && st.streak % 5 === 0) { confetti(card); toast(`${st.streak} in a row!`); }
      if (rec.mastered) return masteredScreen();
      card._submit.textContent = "Next";
      card._submit.onclick = () => next();
      card._submit.focus({ preventScroll: true });
      if (cfg.autoAdvance !== false && store.setting("autoNext") !== false) setTimeout(() => { if (cur && cur.p === p && !st.done) next(); }, cfg.fastAdvance ? 450 : 1000);
    } else {
      sfx("wrong");
      st.lastWrong = true;
      if (st.lives != null && st.lives <= 0) { sorryScreen(input, res, () => finish("lives")); return; }
      sorryScreen(input, res, () => next());
    }
  }

  // Companion reaction: the critter unlocked at the learner's level says something kind.
  function buddy(kind, n) {
    if (cfg.mode === "placement" || cfg.mode === "check" && kind === "wrong") return null;
    const p = store.me();
    const lv = p ? playerLevel(p.xp).level : 1;
    const c = [...store.CRITTERS].reverse().find((x) => lv >= x[2]) || store.CRITTERS[0];
    return h("div.buddy" + (reducedMotion() ? ".still" : "") + ".buddy-" + kind, { "aria-live": "off" }, h("span.buddy-e", { "aria-hidden": "true" }, c[0]), h("span.buddy-say", h("b", c[1].split(" ")[0] + ": "), buddyLine(kind, n)));
  }

  function sorryScreen(input, res, onDone) {
    const { p } = cur;
    const given = input == null || input === "" ? null : Array.isArray(input) ? (p.choices ? input.map((i) => p.choices[i]).join(" → ") : input.join(", ")) : p.choices && (p.a.kind === "choice") ? p.choices[input] : String(input);
    const box = h("div.sorry", { role: "alert" },
      buddy("wrong"),
      h("h2.sorry-title", res.msg === "Time's up!" ? "Time's up!" : given == null ? "Here's how to solve it" : "Sorry, incorrect..."),
      given != null ? h("div.sorry-row", h("span.muted", "You answered"), h("div.sorry-given", { html: p.a.kind === "choice" || Array.isArray(input) ? inline(given) : inline(escapeDollar(given)) })) : null,
      res.msg && res.msg !== "Time's up!" ? h("p.small.muted", res.msg) : null,
      h("div.sorry-row", h("span.muted", "The correct answer is"), h("div.sorry-right", { html: inline(formatAnswer(p.a, p)) })),
      h("h3", "Explanation"),
      h("ol.sorry-steps", p.steps.map((s) => h("li", { html: md(s) }))),
      h("div.row", h("span.grow"), h("button.btn.primary.sess-submit", { type: "button", onclick: onDone }, "Got it")));
    card.append(box);
    box.scrollIntoView({ block: "start", behavior: device.lowEnd ? "auto" : "smooth" });
    setTimeout(() => box.querySelector(".btn.primary").focus({ preventScroll: true }), 50);
    card._submit.hidden = true;
  }

  function masteredScreen() {
    const sk = cfg.practiceSkill;
    confetti(page, 120);
    sfx("win");
    card.replaceChildren(h("div.mastered",
      h("div.mastered-medal", medal(100, true)),
      h("h2", "Skill mastered!"),
      buddy("mastered"),
      h("p", `You reached a mastery score of 100 in ${sk ? sk.name : "this skill"}. Amazing work!`),
      h("div.row.wrap.center",
        cfg.upNext ? h("a.btn.primary", { href: cfg.upNext }, "Up next") : null,
        h("button.btn.ghost", { type: "button", onclick: () => next() }, "Keep practising"),
        h("a.btn.ghost", { href: "#/awards" }, "See my awards"))));
  }

  function finish(why) {
    if (st.done) return;
    st.done = true;
    stopSpeaking(); if (cfg.readBtn) stopReading();
    clearTimeout(perQTimer);
    store.addTime(0);
    const results = { ...st, elapsed: Date.now() - st.start, why };
    cleanup();
    if (cfg.onFinish) { const out = cfg.onFinish(results, root); if (out !== false) return; }
    reportScreen(root, cfg, results);
  }

  // keyboard
  const onKey = (e) => {
    if (st.done) return;
    if (qv && qv.keys && !cur?.answered) qv.keys(e);
    // One Enter = submit; a second, separate press = Got it / Next (ui/enterkey.js).
    const act = sessionEnter(e, { answered: !!(cur && cur.answered), answeredAt: cur && cur.answeredAt, onButton: document.activeElement?.tagName === "BUTTON" });
    if (act === "swallow") e.preventDefault();
    else if (act === "advance") { const b = card.querySelector(".sorry .btn.primary") || card._submit; if (b && !b.hidden) { e.preventDefault(); b.click(); } }
  };
  document.addEventListener("keydown", onKey);
  cleanups.push(() => document.removeEventListener("keydown", onKey));
  const prevY = gamepadMap[3];
  gamepadMap[3] = () => qv && qv.readAloud && qv.readAloud();
  cleanups.push(() => { gamepadMap[3] = prevY; });

  function cleanup() { for (const f of cleanups.splice(0)) { try { f(); } catch {} } }
  updateRail();
  next();
  return { stop: () => { if (!st.done) { st.done = true; cleanup(); stopSpeaking(); if (cfg.readBtn) stopReading(); } }, state: st, finish };
}
// Mute / unmute sound effects for this learner (kept in their settings).
function muteBtn() {
  const b = h("button.icon-btn.sess-mute", { type: "button" });
  const paint = () => {
    const on = store.setting("sound") !== false;
    b.innerHTML = icon(on ? "volume" : "volumeOff");
    b.setAttribute("aria-label", on ? "Mute sounds" : "Turn sounds on");
    b.setAttribute("aria-pressed", String(!on));
    b.title = on ? "Mute sounds" : "Turn sounds on";
  };
  b.onclick = () => { toggleSound(); paint(); };
  paint();
  return b;
}
const escapeDollar = (s) => String(s).replace(/\$/g, "\\$");

export function reportScreen(root, cfg, r) {
  const total = r.results.length;
  const pct = total ? Math.round((r.correct / total) * 100) : 0;
  const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
  if (stars >= 2) { confetti(root, stars === 3 ? 100 : 50); sfx("win"); }
  const wrong = r.results.filter((x) => !x.ok);
  // Practice on one skill: a "Beat my score in <skill>" card for FreeMessenger.
  const card = cfg.practiceSkill && total ? practiceCard(cfg.practiceSkill, r.correct, total) : null;
  const page = h("div.page.report",
    h("div.report-hero",
      h("div.report-stars", { "aria-label": `${stars} of 3 stars` }, [0, 1, 2].map((i) => h("span" + (i < stars ? ".on" : ""), "★"))),
      h("h1", cfg.reportTitle || (pct >= 90 ? "Outstanding!" : pct >= 70 ? "Great work!" : pct >= 40 ? "Good effort!" : "Keep practising!")),
      h("p.report-score", h("b", `${r.correct} / ${total}`), ` correct · ${pct}% · ${fmtMs(r.elapsed)}`),
      r.bestStreak > 2 ? h("p.muted", `Best streak: ${r.bestStreak} in a row`) : null,
      // Opened from a friend's "Beat my score" card (?beat=, ui/cards.js parseBeat).
      cfg.beat != null ? h("p.report-beat", r.correct > cfg.beat ? `🎉 You beat your friend's score of ${cfg.beat}!` : r.correct === cfg.beat ? `You tied with your friend's score of ${cfg.beat}.` : `Your friend scored ${cfg.beat}. Try again to beat it!`) : null,
      cfg.reportExtra ? cfg.reportExtra(r) : null),
    h("div.row.wrap.center",
      cfg.again ? h("button.btn.primary", { type: "button", onclick: cfg.again }, "Try again") : null,
      card ? h("button.btn" + (isPicking() ? ".primary" : ".ghost"), { type: "button", dataset: { card: "practice" }, onclick: () => sendCard(card) }, h("span", { html: icon("chat"), style: "display:contents" }), sendLabel()) : null,
      wrong.length ? h("button.btn.ghost", { type: "button", onclick: () => reviewMistakes(root, wrong, cfg) }, `Practise ${wrong.length} mistake${wrong.length === 1 ? "" : "s"}`) : null,
      h("button.btn.ghost", { type: "button", onclick: () => shareOrCopy({ title: "FreeArithmetic", text: `I scored ${r.correct}/${total} (${pct}%) on ${cfg.title || "a quiz"} in FreeArithmetic!`, url: cfg.shareUrl || location.href }) }, h("span", { html: icon("share"), style: "display:contents" }), "Share"),
      h("a.btn.ghost", { href: cfg.backHref || "#/" }, "Done")),
    h("h2.section-h", "Review"),
    h("div.review-list", r.results.map((x, i) => reviewItem(x, i))));
  root.replaceChildren(page);
  if (card) registerCommand({ id: "math:card", icon: "chat", keywords: ["challenge", "friend", "message", "chat", "beat", "score", "share"],
    label: () => (isPicking() ? "Send this score to chat" : "Challenge a friend in FreeMessenger"), when: () => page.isConnected, run: () => sendCard(card) });
}

function reviewItem(x, i) {
  const p = x.p;
  const given = x.input == null || x.input === "" ? "(no answer)" : Array.isArray(x.input) ? (p.choices ? x.input.map((k) => p.choices[k]).join(", ") : x.input.join(", ")) : p.a.kind === "choice" && p.choices ? p.choices[x.input] : escapeDollar(String(x.input));
  const d = h("details.review" + (x.ok ? ".ok" : ".bad"),
    h("summary", h("span.review-mark", x.ok ? "✓" : "✗"), h("span.review-n", `${i + 1}.`), h("span.review-q.ellipsis", plain(p.q).slice(0, 120))),
    h("div.review-body",
      h("div", { html: md(p.q) }),
      h("p", h("span.muted", "Your answer: "), h("span", { html: inline(given) })),
      h("p", h("span.muted", "Correct answer: "), h("span", { html: inline(formatAnswer(p.a, p)) })),
      h("ol.sorry-steps", p.steps.map((s) => h("li", { html: md(s) })))));
  return d;
}

function reviewMistakes(root, wrong, cfg) {
  let k = 0;
  runSession(root, {
    title: "Fix your mistakes", mode: "mistakes", count: wrong.length, backHref: cfg.backHref,
    next: (i) => (i < wrong.length ? { skill: wrong[i].skill, level: wrong[i].p.level, seed: wrong[i].p.seed + 1 + (k++) } : null),
  });
}
