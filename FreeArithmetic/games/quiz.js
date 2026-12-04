// Buzzer Duel: a quiz show. Buzz in first, then answer. A wrong answer lets the
// other side steal. Two players on one device, or one player vs Quizbot.
import { createShell, choiceGrid, safeNext, el, button, clamp, P1_KEYS, P2_KEYS } from "./common.js";

export const DUEL = { toWin: 5, maxQ: 12, buzzTime: 12, answerTime: 8 };
export const duelStart = () => ({ scores: [0, 0], phase: "open", turn: null, tried: [false, false], q: 1 });
export function duelBuzz(s, p) {
  if (s.phase !== "open" || s.tried[p]) return s;
  return { ...s, phase: "answer", turn: p };
}
// The player whose turn it is answered (ok = right?). Wrong hands a steal to the
// other player if they haven't tried yet; otherwise the question is over.
export function duelAnswer(s, ok) {
  if (s.phase !== "answer" && s.phase !== "steal") return s;
  const p = s.turn, tried = s.tried.slice();
  tried[p] = true;
  if (ok) { const scores = s.scores.slice(); scores[p]++; return { ...s, scores, tried, phase: "reveal", turn: p }; }
  if (!tried[1 - p]) return { ...s, tried, phase: "steal", turn: 1 - p };
  return { ...s, tried, phase: "reveal", turn: null };
}
// Time ran out: nobody buzzed → reveal; the answering player ran out → like a wrong answer.
export const duelTimeout = (s) => (s.phase === "open" ? { ...s, phase: "reveal", turn: null } : duelAnswer(s, false));
export const duelNext = (s) => ({ ...s, phase: "open", turn: null, tried: [false, false], q: s.q + 1 });
// undefined while the match goes on; else 0, 1 or null (tie).
export function duelWinner(s) {
  if (s.scores[0] >= DUEL.toWin) return 0;
  if (s.scores[1] >= DUEL.toWin) return 1;
  if (s.q >= DUEL.maxQ && s.phase === "reveal") return s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  return undefined;
}
// Quizbot: seconds before it buzzes, and how often it is right.
export const botDelay = (level, r) => (9 - clamp(level, 1, 5) * 1.2) + r() * 3;
export const botAccuracy = (level) => 0.45 + clamp(level, 1, 5) * 0.08;

const botSvg = `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="6" fill="#64748b"/><circle cx="15" cy="20" r="3.5" fill="#67e8f9"/><circle cx="25" cy="20" r="3.5" fill="#67e8f9"/><rect x="14" y="25" width="12" height="2" rx="1" fill="#e2e8f0"/><path d="M20 10 V5" stroke="#64748b" stroke-width="2"/><circle cx="20" cy="4" r="2.5" fill="#f43f5e"/></svg>`;

const game = {
  id: "quiz", name: "Buzzer Duel", icon: "🔔",
  desc: "Quiz-show showdown: buzz in first and answer right.",
  players: [1, 2], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#f59e0b"/><rect x="8" y="10" width="48" height="22" rx="5" fill="#1f2937"/><text x="32" y="26" font-size="12" text-anchor="middle" font-family="sans-serif" font-weight="800" fill="#fde047">? ? ?</text><ellipse cx="18" cy="50" rx="10" ry="4" fill="#7f1d1d"/><path d="M8 50 a10 8 0 0 1 20 0z" fill="#ef4444"/><ellipse cx="46" cy="50" rx="10" ry="4" fill="#1e3a8a"/><path d="M36 50 a10 8 0 0 1 20 0z" fill="#3b82f6"/></svg>`,
  howTo: "A question appears — hit your buzzer first, then pick the answer. Get it wrong and the other side can steal! First to 5 points wins.",
  mount(root, ctx) {
    const two = ctx.players === 2;
    const shell = createShell(root, ctx, game, {
      controls: () => two ? (ctx.touch ? "Each player has a buzzer on their side." : "Player 1: buzz with A, answer with 1 2 3 4 · Player 2: buzz with L, answer with 7 8 9 0") : (ctx.touch ? "Tap BUZZ before Quizbot does!" : "Space or A buzzes, then answer with 1 2 3 4."),
      onStart: () => openQuestion(),
    });
    const names = two ? ["Player 1", "Player 2"] : ["You", "Quizbot"];
    const board = el("div", "gm-qz-board");
    const cards = names.map((n, i) => {
      const c = el("div", "gm-qz-score gm-p" + (i + 1), (i === 1 && !two ? `<span class="gm-qz-bot">${botSvg}</span>` : "") + `<span class="gm-qz-name">${n}</span><b>0</b>`);
      return c;
    });
    board.append(cards[0], el("div", "gm-qz-vs", "vs"), cards[1]);
    const status = el("div", "gm-qz-status", "&nbsp;");
    const qEl = el("div", "gm-q gm-qz-q");
    const ansBox = el("div", "gm-qz-ans");
    const buzzRow = el("div", "gm-qz-buzzers" + (two ? "" : " gm-solo"));
    const buzzers = (two ? [0, 1] : [0]).map((p) => {
      const b = button("gm-qz-buzz gm-p" + (p + 1), `<span>BUZZ</span><small>${ctx.touch ? names[p] : two ? (p === 0 ? "Player 1 · A" : "Player 2 · L") : "Space"}</small>`, () => buzz(p));
      buzzRow.append(b);
      return b;
    });
    shell.stage.append(board, status, qEl, ansBox, buzzRow);

    let s = duelStart(), item = null, grid = null, phaseT = 0, botAt = Infinity, botAnswerAt = Infinity, correct = [0, 0], wrong = [0, 0];

    function openQuestion() {
      if (shell.ended) return;
      item = safeNext(ctx);
      qEl.innerHTML = ctx.math(item.q);
      grid = choiceGrid(item, ctx, { keys: null, onPick: (k) => pick(k, "touch") });
      ansBox.innerHTML = ""; ansBox.append(grid.el);
      grid.lock(true);
      phaseT = DUEL.buzzTime;
      botAt = two ? Infinity : shell.time + botDelay(ctx.level, ctx.rng);
      botAnswerAt = Infinity;
      setStatus("Buzz in!");
      buzzers.forEach((b) => { b.disabled = false; b.classList.remove("gm-on"); });
      if (ctx.tv || !two) buzzers[0].focus({ preventScroll: true });
      sync();
    }
    function setStatus(t) { status.innerHTML = t; }
    function sync() {
      cards.forEach((c, i) => { c.querySelector("b").textContent = s.scores[i]; c.classList.toggle("gm-on", s.turn === i && (s.phase === "answer" || s.phase === "steal")); });
      shell.hud({ Question: s.q + "/" + DUEL.maxQ, "First to": DUEL.toWin });
    }
    function showKeys(p) {
      if (ctx.touch) return;
      const keys = p === 0 ? P1_KEYS : P2_KEYS;
      grid.buttons.forEach((b, i) => {
        b.querySelector(".gm-key")?.remove();
        b.insertAdjacentHTML("afterbegin", `<kbd class="gm-key">${keys[i]}</kbd>`);
      });
    }
    function startTurn() {
      phaseT = DUEL.answerTime;
      const p = s.turn;
      buzzers.forEach((b, i) => { b.disabled = true; b.classList.toggle("gm-on", i === p); });
      grid.buttons.forEach((b) => { if (!b.classList.contains("gm-wrong")) b.disabled = false; });
      const human = two || p === 0;
      if (!human) { grid.lock(true); botAnswerAt = shell.time + 1.1 + ctx.rng() * 0.8; }
      else { showKeys(p); const f = grid.buttons.find((b) => !b.disabled); f && f.focus({ preventScroll: true }); }
      setStatus((s.phase === "steal" ? "Steal! " : "") + `<b>${names[p]}</b> ${p === 0 && !two ? "answer" : "answers"}…`);
      ctx.sfx("tick");
      sync();
    }
    function buzz(p) {
      if (!shell.running || s.phase !== "open") return;
      const n = duelBuzz(s, p);
      if (n === s) return;
      s = n;
      ctx.sfx("pop"); ctx.haptic("tap");
      startTurn();
    }
    function pick(k, src) {
      if (!shell.running || (s.phase !== "answer" && s.phase !== "steal")) return;
      if (!two && s.turn === 1 && src !== "bot") return;
      const b = grid.buttons[k];
      if (!b || b.classList.contains("gm-wrong") || (src !== "bot" && b.disabled)) return;
      const p = s.turn, ok = k === item.correct;
      s = duelAnswer(s, ok);
      if (ok) {
        correct[p]++;
        b.classList.add("gm-right");
        if (two || p === 0) { ctx.sfx("correct"); ctx.haptic("success"); shell.burstAt(b); } else ctx.sfx("tick");
        setStatus(`<b>${names[p]}</b> got it!`);
      } else {
        wrong[p]++;
        b.classList.add("gm-wrong"); b.disabled = true;
        ctx.sfx("wrong");
        setStatus(`Not ${names[p] === "You" ? "quite" : "it, " + names[p]}!`);
      }
      after();
    }
    function after() {
      sync();
      delete status.dataset.t;
      if (s.phase === "steal") {
        grid.lock(true);
        shell.after(0.9, () => { if (s.phase === "steal") startTurn(); });
        return;
      }
      // reveal
      grid.reveal(-1);
      grid.buttons.forEach((b) => { if (b.classList.contains("gm-wrong")) b.classList.remove("gm-dim"); });
      buzzers.forEach((b) => { b.disabled = true; b.classList.remove("gm-on"); });
      const w = duelWinner(s);
      if (w !== undefined) {
        shell.after(1.4, () => shell.end({
          score: two ? Math.max(...s.scores) * 20 : s.scores[0] * 20, correct: correct[0] + correct[1] * (two ? 1 : 0), wrong: wrong[0] + wrong[1] * (two ? 1 : 0),
          winner: two ? w : w === 0 ? 0 : null, lost: !two && w !== 0,
        }));
        if (w != null && (two || w === 0)) shell.after(0.3, () => shell.burstAt(cards[w], ctx.lowEnd ? 10 : 36));
        return;
      }
      shell.after(1.8, () => { s = duelNext(s); openQuestion(); });
    }
    shell.onKey = (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (s.phase === "open") {
        if (two) { if (key === "a") { buzz(0); return true; } if (key === "l") { buzz(1); return true; } }
        else if (key === " " || key === "a" || key === "Enter") { if (key === "Enter" && e.target.closest?.("button") && e.target !== buzzers[0]) return false; buzz(0); return true; }
      } else if (s.phase === "answer" || s.phase === "steal") {
        const p = s.turn;
        let k = (p === 0 ? P1_KEYS : P2_KEYS).indexOf(e.key);
        if (!two && k < 0) k = P2_KEYS.indexOf(e.key);
        if (k >= 0 && (two || p === 0)) { pick(k, "key"); return true; }
      }
      return false;
    };
    shell.onTick = (dt, t) => {
      if (s.phase === "open" || s.phase === "answer" || s.phase === "steal") {
        phaseT -= dt;
        if (s.phase === "open" && t >= botAt && !s.tried[1]) { buzz(1); return; }
        if (!two && s.turn === 1 && t >= botAnswerAt) {
          botAnswerAt = Infinity;
          const okBot = ctx.rng() < botAccuracy(ctx.level);
          const wrongs = grid.buttons.map((b, i) => i).filter((i) => i !== item.correct && !grid.buttons[i].classList.contains("gm-wrong"));
          pick(okBot || !wrongs.length ? item.correct : ctx.rng.pick(wrongs), "bot");
          return;
        }
        if (phaseT <= 0) {
          const was = s.phase;
          s = duelTimeout(s);
          setStatus(was === "open" ? "Time's up!" : "Too slow!");
          ctx.sfx("wrong");
          after();
          return;
        }
        status.dataset.t = Math.ceil(phaseT);
      }
    };
    sync();
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
