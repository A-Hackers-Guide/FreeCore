// Games, simulations (labs), maths tools and the homework helper.
import { h, icon, toast, device, haptic, shareOrCopy, sendToMessenger, applyTheme } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, areaById, gradeIndex } from "../engine/contract.js";
import { loadArea, searchSkills, loadAll } from "../engine/curriculum.js";
import { makeRng, randomSeed } from "../engine/rng.js";
import { md, inline } from "../engine/render.js";
import { check } from "../engine/check.js";
import { quickItem } from "../engine/quick.js";
import { GAMES, gameById } from "../games/index.js";
import { SIMS, simById, loadSim } from "../sims/index.js";
import { runSession } from "./session.js";
import { scopePicker } from "./scope.js";
import { emptyState, gradeLabel, skillHref, fmtMs } from "./common.js";
import { sfx, say, reducedMotion, confetti, canListen, listen, canSpeak, sayMarkup, VOICE_NOTE } from "./fx.js";

const isDark = () => matchMedia("(prefers-color-scheme: dark)").matches && !/light/.test(document.documentElement.dataset.theme || "") || /dark|black/.test(document.documentElement.dataset.theme || "");

/* ------------------------------------------------------------------ games */
export async function gamesPage(root, params, q) {
  const p = store.me();
  let scope;
  const level = h("select.input", { "aria-label": "Level" }, [1, 2, 3, 4, 5].map((n) => h("option", { value: n, selected: n === 2 }, `Level ${n}`)));
  const picker = await scopePicker({ area: q.area, grade: q.grade, onChange: (s) => { scope = s; } });
  scope = picker.get();
  const link = (g, players) => `#/game/${g.id}?area=${scope.area}&grade=${scope.grade}&cat=${scope.cat}&lvl=${level.value}&p=${players}`;
  root.replaceChildren(h("div.page",
    h("h1", "🎮 Games"),
    h("p.muted", "Every game uses questions from the subject, grade and unit you choose. Games marked 2P can be played by two people on one device."),
    h("section.card", picker.el, h("label.field", h("span", "Difficulty"), level)),
    h("div.game-grid", GAMES.map((g) => {
      const st = p.games[g.id];
      return h("div.game-card",
        h("div.game-art", { html: g.art || "", "aria-hidden": "true" }),
        h("div.game-info", h("b", g.icon + " " + g.name), h("p.small.muted", g.desc), st ? h("p.small", `Best: ${st.best} · played ${st.plays}×`) : null),
        h("div.row.wrap",
          h("button.btn.primary.sm", { type: "button", onclick: () => { location.hash = link(g, 1); } }, "Play"),
          g.players.includes(2) ? h("button.btn.ghost.sm", { type: "button", onclick: () => { location.hash = link(g, 2); } }, "2P versus") : null));
    }))));
}

export async function gamePage(root, params, q) {
  const g = gameById(params.id);
  if (!g) { location.hash = "#/games"; return; }
  const areaId = areaById(q.area) ? q.area : "math";
  await loadArea(areaId);
  const { skillsFor, categoriesFor } = await import("../engine/curriculum.js");
  let skills = q.cat ? (categoriesFor(areaId, q.grade).find((c) => c.id === q.cat) || {}).skills : skillsFor(areaId, q.grade);
  if (!skills || !skills.length) skills = skillsFor(areaId, q.grade || "3");
  if (!skills.length) skills = skillsFor(areaId);
  const level = Math.max(1, Math.min(5, Number(q.lvl) || 2));
  const players = q.p === "2" && g.players.includes(2) ? 2 : 1;
  const rng = makeRng(randomSeed());
  const stage = h("div.game-stage");
  let inst = null;
  const startedAt = Date.now();
  root.replaceChildren(h("div.game-page", h("div.row.game-top", h("a.btn.ghost.sm", { href: `#/games?area=${areaId}&grade=${q.grade || ""}` }, h("span", { html: icon("back"), style: "display:contents" }), "Games"),
    h("span.small.muted.ellipsis", `${areaById(areaId).name} · ${gradeLabel(q.grade || skills[0].grade)} · Level ${level}${players === 2 ? " · 2 players" : ""}`)), stage));
  const mount = () => {
    if (inst) { try { inst.destroy(); } catch {} }
    stage.replaceChildren();
    const ctx = {
      next: () => quickItem(skills, level, rng),
      check: (input, item) => (typeof input === "number" ? input === item.correct : check(String(input), item.a, item.problem).ok),
      math: (m) => inline(String(m)), players, level, rng, area: areaId, grade: q.grade || skills[0].grade, cat: q.cat || null,
      reducedMotion: reducedMotion(), lowEnd: !!device.lowEnd, tv: device.form === "tv", touch: !!device.touch,
      sfx, haptic, say: (t) => say(t),
      end: (r) => finished(r),
    };
    try { inst = g.mount(stage, ctx); } catch (e) { console.error(e); stage.replaceChildren(emptyState("😵", "This game couldn't start", String(e.message || e))); }
  };
  function finished(r) {
    const nb = store.recordGame(g.id, r);
    store.addXP(Math.min(60, Math.round((r.correct || 0) * 3 + (r.score || 0) / 20)), "game");
    for (const b of nb) toast(`${b.icon} New award: ${b.name}!`);
    const two = players === 2;
    const title = two ? (r.winner === 0 ? "Player 1 wins!" : r.winner === 1 ? "Player 2 wins!" : "It's a draw!") : r.winner === 0 ? "You win!" : r.winner === null && r.lost !== false && (r.correct || 0) === 0 ? "Game over" : "Well played!";
    if (!two && r.winner === 0) confetti(stage, 80);
    const over = h("div.game-over", { role: "dialog", "aria-label": "Results" },
      h("div.game-over-card",
        h("div.big-emoji", two ? "🏆" : r.winner === 0 ? "🏆" : "🎮"),
        h("h2", title),
        h("p", h("b", `Score ${r.score || 0}`), ` · ${r.correct || 0} right · ${r.wrong || 0} wrong · ${fmtMs(r.timeMs || Date.now() - startedAt)}`),
        h("div.row.wrap.center",
          h("button.btn.primary", { type: "button", onclick: () => { over.remove(); mount(); } }, "Play again"),
          h("button.btn.ghost", { type: "button", onclick: () => shareOrCopy({ title: "FreeArithmetic", text: `I scored ${r.score || 0} in ${g.name} on FreeArithmetic!`, url: location.href }) }, h("span", { html: icon("share"), style: "display:contents" }), "Share"),
          h("a.btn.ghost", { href: "#/games" }, "More games"))));
    stage.append(over);
    setTimeout(() => over.querySelector(".btn.primary").focus(), 50);
  }
  mount();
  return () => { if (inst) { try { inst.destroy(); } catch {} } };
}

/* ------------------------------------------------------------------- sims */
export async function simsPage(root, params, q) {
  const p = store.me();
  let filt = q.area || "", grade = q.grade || "";
  const grid = h("div.sim-grid");
  const chips = h("div.chips", [["", "All"], ...AREAS.filter((a) => SIMS.some((s) => s.area === a.id)).map((a) => [a.id, a.icon + " " + a.name])].map(([id, l]) => h("button.chip" + (id === filt ? ".on" : ""), { type: "button", "aria-pressed": String(id === filt), onclick: (e) => { filt = id; chips.querySelectorAll(".chip").forEach((c) => { c.classList.toggle("on", c === e.currentTarget); c.setAttribute("aria-pressed", String(c === e.currentTarget)); }); paint(); } }, l)));
  const gsel = h("select.input", { "aria-label": "Grade", onchange: () => { grade = gsel.value; paint(); } }, h("option", { value: "" }, "Any grade"), ...["prek", "k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "college"].map((g) => h("option", { value: g, selected: g === grade }, gradeLabel(g))));
  const paint = () => {
    const list = SIMS.filter((s) => (!filt || s.area === filt) && (!grade || s.grades.includes(grade)));
    grid.replaceChildren(...list.map((s) => {
      const st = p.sims[s.id];
      const done = st ? st.done.length : 0;
      return h("a.sim-card", { href: "#/sim/" + s.id, style: { "--ac": areaById(s.area).color } },
        h("span.sim-icon", s.icon), h("b", s.title), h("span.small.muted", s.desc),
        h("span.sim-meta", h("span.small", `${gradeLabel(s.grades[0])}–${gradeLabel(s.grades[s.grades.length - 1]).replace("Grade ", "")}`), h("span.grow"),
          h("span.small" + (done >= s.challenges ? ".done" : ""), done >= s.challenges ? "✓ All challenges" : `${done}/${s.challenges} challenges`)));
    }));
    if (!list.length) grid.append(h("p.muted", "No labs match."));
  };
  root.replaceChildren(h("div.page",
    h("h1", "🔬 Labs & simulations"),
    h("p.muted", `${SIMS.length} hands-on labs. Change things, watch what happens, complete the challenges, then take the quick quiz.`),
    h("div.row.wrap", h("div", { role: "group", "aria-label": "Filter labs by subject" }, chips), h("span.grow"), gsel), grid));
  paint();
}

export async function simPage(root, params) {
  const meta = simById(params.id);
  if (!meta) { location.hash = "#/sims"; return; }
  root.replaceChildren(h("div.page", h("p.muted", "Loading lab…")));
  const sim = await loadSim(meta.id);
  const p = store.me();
  const prev = new Set((p.sims[sim.id] || {}).done || []);
  const doneNow = new Set(prev);
  const stage = h("div.sim-stage", { role: "region", "aria-label": `${sim.title} lab. Use Tab to move between the lab's controls.` });
  const chal = h("ol.sim-challenges", { "aria-label": "Lab challenges" });
  const live = h("div.fa-sr", { role: "status", "aria-live": "polite" });
  let inst = null;
  let touched = false; // only credit challenges after the learner changes something
  const recheck = () => {
    if (!inst || !inst.state) return;
    let s; try { s = inst.state(); } catch { return; }
    (sim.challenges || []).forEach((c, i) => {
      let ok = false; try { ok = !!c.check(s); } catch {}
      if (ok && touched && !doneNow.has(i)) {
        doneNow.add(i); sfx("correct"); toast("Challenge complete! 🎉");
        live.textContent = `Challenge ${i + 1} complete. ${doneNow.size} of ${sim.challenges.length} done.`;
        const nb = store.recordSim(sim.id, [i]); store.addXP(15, "sim");
        for (const b of nb) toast(`${b.icon} New award: ${b.name}!`);
        if (doneNow.size === sim.challenges.length) confetti(stage, 90);
      }
    });
    paintChal();
  };
  const paintChal = () => chal.replaceChildren(...(sim.challenges || []).map((c, i) => h("li" + (doneNow.has(i) ? ".done" : ""),
    h("span.chk", { "aria-label": doneNow.has(i) ? `Challenge ${i + 1}, done` : `Challenge ${i + 1}` }, doneNow.has(i) ? "✓" : String(i + 1)), h("div", h("div", { html: md(c.text) }), !doneNow.has(i) && c.hint ? h("details.small", h("summary", "Hint"), h("div", { html: md(c.hint) })) : null))));
  const quizHost = h("div.sim-quiz");
  root.replaceChildren(h("div.page.sim-page", { style: { "--ac": areaById(sim.area).color } },
    h("div.page-head", h("span.sim-icon.lg", sim.icon), h("div", h("h1", sim.title), h("p.muted.small", `${areaById(sim.area).name} · ${gradeLabel(sim.grades[0])} to ${gradeLabel(sim.grades[sim.grades.length - 1])}`)), h("span.grow"),
      h("a.btn.ghost.sm", { href: "#/sims" }, "All labs")),
    h("div.sim-layout", stage, h("aside.sim-side",
      h("section.card", h("h2.section-h", "🎯 Challenges"), chal),
      h("section.card", h("h2.section-h", "🧪 Quick quiz"), h("p.small.muted", "Check what you learned."), h("button.btn.primary", { type: "button", onclick: () => quiz() }, "Start quiz"), quizHost))),
    h("details.card.sim-lesson", { open: !prev.size }, h("summary", h("b", "📖 About this lab")), h("div.md", { html: md(sim.lesson || meta.desc) })), live));
  try {
    inst = sim.mount(stage, { reducedMotion: reducedMotion(), lowEnd: !!device.lowEnd, say: (t, l) => say(t, l), onChange: () => { touched = true; recheck(); }, dark: isDark(), soundOn: () => !!store.setting("sound") });
  } catch (e) { console.error(e); stage.replaceChildren(emptyState("😵", "This lab couldn't start", String(e.message || e))); }
  paintChal();
  setTimeout(recheck, 300);
  store.recordSim(sim.id, []);
  let sess = null;
  function quiz() {
    let probs = [];
    try { probs = sim.quiz(makeRng(randomSeed())) || []; } catch (e) { console.error(e); }
    if (!probs.length) { toast("No quiz for this lab yet."); return; }
    if (sess) sess.stop();
    sess = runSession(quizHost, { title: sim.title + " quiz", mode: "simquiz", count: probs.length, calc: false, endable: false, autoAdvance: false,
      next: (i) => ({ problem: probs[i] }),
      onFinish: (r) => { store.addXP(r.correct * 5, "simquiz"); quizHost.replaceChildren(h("div.check-done" + (r.correct >= probs.length - 1 ? ".ok" : ""), h("div.big-emoji", r.correct === probs.length ? "🏆" : "🧪"), h("h3", `${r.correct} of ${probs.length} right`), h("button.btn.ghost", { type: "button", onclick: quiz }, "Try again"))); },
    });
    quizHost.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }
  // Labs with their own sound follow the app-wide mute: muting mid-tone stops it.
  const offSound = store.onChange((what) => { if (what === "settings" && !store.setting("sound") && inst && inst.silence) { try { inst.silence(); } catch {} } });
  return () => { offSound(); if (sess) sess.stop(); if (inst) { try { inst.destroy(); } catch {} } };
}

/* ------------------------------------------------------------------ tools */
export async function toolsPage(root) {
  const { TOOLS } = await import("./tools.js");
  root.replaceChildren(h("div.page", h("h1", "🧰 Maths tools"), h("p.muted", "Use them any time, or open them beside a question with the Tools button."),
    h("div.tool-grid", TOOLS.map((t) => h("a.tool-card", { href: "#/tool/" + t.id }, h("span.tool-icon", t.icon), h("b", t.name), h("span.small.muted", t.desc))))));
}
export async function toolPage(root, params) {
  const { TOOLS } = await import("./tools.js");
  const t = TOOLS.find((x) => x.id === params.id);
  if (!t) { location.hash = "#/tools"; return; }
  const body = h("div.tool-body");
  root.replaceChildren(h("div.page.tool-page", h("div.page-head", h("span.tool-icon.lg", t.icon), h("h1", t.name), h("span.grow"), h("a.btn.ghost.sm", { href: "#/tools" }, "All tools")), body));
  let cleanup = null;
  try { cleanup = t.mount(body, { reducedMotion: reducedMotion(), lowEnd: !!device.lowEnd, toast }); } catch (e) { body.replaceChildren(emptyState("😵", "This tool couldn't start", String(e.message || e))); }
  return () => { if (typeof cleanup === "function") cleanup(); };
}

/* ---------------------------------------------------------- homework helper */
export async function helperPage(root, params, q) {
  const { solve, FAMILIES } = await import("../engine/solver.js");
  const input = h("textarea.input.helper-in", { rows: 2, placeholder: "Type a problem, e.g. 2x + 3 = 11, factor x^2 - 5x + 6, 3/4 + 1/6, derivative of x^3 sin x", "aria-label": "Problem", spellcheck: "false" });
  input.value = q.text || "";
  const out = h("div.helper-out", { "aria-live": "polite" });
  const go = () => {
    const text = input.value.trim();
    if (!text) { out.replaceChildren(); return; }
    let r = null;
    try { r = solve(text); } catch (e) { console.error(e); }
    if (!r) {
      out.replaceChildren(h("div.card", h("h2", "I couldn't solve that one yet"), h("p.muted", "Try writing it like one of the examples below, or search for a matching lesson."),
        h("a.btn.ghost", { href: "#/search?q=" + encodeURIComponent(text.replace(/[^a-z ]/gi, " ").trim() || text) }, "Search lessons")));
      return;
    }
    const answer = h("div.helper-answer", h("span.muted", "Answer"), h("div", { html: inline(r.answer) }));
    const list = h("ol.sorry-steps.helper-steps", r.steps.map((s) => h("li", { html: md(s) })));
    out.replaceChildren(h("div.card.helper-card",
      h("div.row.wrap", h("span.chip.sm", r.title || r.family), h("span.grow"),
        canSpeak ? h("button.btn.ghost.sm", { type: "button", onclick: () => sayMarkup(r.steps.join(". ") + ". Answer: " + r.answer) }, h("span", { html: icon("volume"), style: "display:contents" }), "Read") : null,
        h("button.btn.ghost.sm", { type: "button", onclick: () => shareOrCopy({ title: "FreeArithmetic solution", text: `${text}\n\n${r.steps.map((s, i) => `${i + 1}. ${s.replace(/\$/g, "")}`).join("\n")}\n\nAnswer: ${r.answerPlain || r.answer}`, url: location.href.split("#")[0] + "#/helper?text=" + encodeURIComponent(text) }) }, h("span", { html: icon("share"), style: "display:contents" }), "Share")),
      h("h2.section-h", "Step by step"), list, answer,
      r.check ? h("p.small.muted", { html: "✔ Check: " + inline(r.check) }) : null,
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => similar(r) }, "Practise similar problems"))));
  };
  async function similar(r) {
    toast("Finding matching skills…");
    await loadAll();
    const hits = searchSkills(r.family.replace(/-/g, " "), { limit: 1 }).concat(searchSkills((r.title || "").split(/[:(]/)[0], { limit: 1 }));
    if (hits.length) location.hash = skillHref(hits[0]); else location.hash = "#/search?q=" + encodeURIComponent(r.title || r.family);
  }
  const mic = canListen ? h("button.btn.ghost", { type: "button", onclick: async () => { try { const t = await listen("en-US"); if (t) { input.value = t.replace(/\bequals\b/gi, "=").replace(/\bsquared\b/gi, "^2").replace(/\bplus\b/gi, "+").replace(/\bminus\b/gi, "-").replace(/\btimes\b/gi, "*").replace(/\bover\b/gi, "/"); go(); } } catch (e) { toast(e.message); } } }, h("span", { html: icon("mic"), style: "display:contents" }), "Speak") : null;
  if (mic) mic.title = VOICE_NOTE;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } });
  root.replaceChildren(h("div.page.helper",
    h("h1", "🧑‍🏫 Homework helper"),
    h("p.muted", "Type or paste a maths problem and get every step explained. Works offline: what you type stays on this device." + (canListen ? " Speak uses the browser's own speech recognition, which some browsers run on an online service." : "")),
    h("div.helper-bar", input, h("div.row", mic, h("span.grow"), h("button.btn.primary", { type: "button", onclick: go }, "Solve"))),
    out,
    h("h2.section-h", "What I can solve"),
    h("div.helper-fams", FAMILIES.map((f) => h("div.fam", h("b.small", f.name), h("div.chips", (f.examples || []).slice(0, 3).map((ex) => h("button.chip.sm", { type: "button", onclick: () => { input.value = ex; go(); input.scrollIntoView({ block: "center" }); } }, ex))))))));
  if (input.value) go(); else input.focus();
}
