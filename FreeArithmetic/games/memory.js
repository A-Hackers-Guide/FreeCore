// Match Up: flip cards to pair each question with its answer. Solo or 2 players
// taking turns (a match keeps your turn).
import { createShell, safeNext, el, button, clamp } from "./common.js";

export const pairsForLevel = (level) => [4, 5, 6, 8, 8][clamp(level, 1, 5) - 1];
const plain = (s) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

// Pick `pairs` items whose questions and answers are all different (so every
// card has exactly one partner). getItem() returns a new item each call.
export function pickPairs(getItem, pairs, tries = pairs * 6) {
  const out = [], qs = new Set(), as = new Set();
  for (let i = 0; i < tries && out.length < pairs; i++) {
    const it = getItem();
    if (!it) continue;
    const q = plain(it.qText || it.q), a = plain(it.answerText);
    if (!q || !a || qs.has(q) || as.has(a) || qs.has(a) || as.has(q)) continue;
    qs.add(q); as.add(a); out.push(it);
  }
  return out;
}
// Build a shuffled deck: two cards per item (question side + answer side).
export function buildDeck(items, shuffle) {
  const cards = [];
  items.forEach((it, pair) => {
    cards.push({ id: pair * 2, pair, side: "q", markup: it.q });
    cards.push({ id: pair * 2 + 1, pair, side: "a", markup: it.answerText });
  });
  return shuffle ? shuffle(cards) : cards;
}
export const isMatch = (a, b) => a !== b && a.pair === b.pair && a.side !== b.side;
export function memoryScore(pairs, misses, seconds) {
  return Math.max(pairs * 5, pairs * 25 - misses * 4 + Math.max(0, Math.round(pairs * 8 - seconds / 2)));
}

const game = {
  id: "memory", name: "Match Up", icon: "🃏",
  desc: "Flip cards to pair each question with its answer.",
  players: [1, 2], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#7c3aed"/><g transform="rotate(-10 22 34)"><rect x="8" y="16" width="26" height="36" rx="5" fill="#fff"/><text x="21" y="38" font-size="11" font-family="sans-serif" text-anchor="middle" font-weight="700" fill="#4c1d95">3×4</text></g><g transform="rotate(8 44 32)"><rect x="30" y="12" width="26" height="36" rx="5" fill="#fde047"/><text x="43" y="35" font-size="13" font-family="sans-serif" text-anchor="middle" font-weight="700" fill="#4c1d95">12</text></g></svg>`,
  howTo: "Flip two cards. If a question and its answer match, they stay face up. Find every pair in as few tries as you can!",
  mount(root, ctx) {
    const two = ctx.players === 2;
    const shell = createShell(root, ctx, game, {
      controls: () => two ? "Take turns. A match lets you go again!" : ctx.touch ? "Tap a card to flip it." : "Click cards, or use arrow keys + Enter.",
      onStart: () => { const f = grid.querySelector("button"); f && f.focus({ preventScroll: true }); },
    });
    const pairs = pairsForLevel(ctx.level);
    let items = pickPairs(() => safeNext(ctx), pairs);
    if (items.length < 3) items = pickPairs(() => safeNext(ctx), pairs, pairs * 20);
    const deck = buildDeck(items, ctx.rng.shuffle);
    const turnEl = el("div", "gm-mem-turn");
    const grid = el("div", "gm-mem-grid gm-n" + deck.length);
    shell.stage.append(turnEl, grid);

    let open = [], matched = 0, misses = 0, busy = false, turn = 0;
    const scores = [0, 0], correct = [0, 0];
    const views = deck.map((c) => {
      const b = button("gm-mem-card", `<span class="gm-mem-back" aria-hidden="true">?</span><span class="gm-mem-face gm-side-${c.side}">${ctx.math(c.markup)}</span>`, () => flip(c));
      b.setAttribute("aria-label", "Hidden card");
      grid.append(b);
      c.el = b;
      return b;
    });
    function setTurn() {
      if (!two) { turnEl.textContent = ""; turnEl.hidden = true; return; }
      turnEl.innerHTML = `<span class="gm-p1 ${turn === 0 ? "gm-on" : ""}">Player 1 · ${scores[0]}</span><span class="gm-p2 ${turn === 1 ? "gm-on" : ""}">Player 2 · ${scores[1]}</span>`;
    }
    function flip(c) {
      if (busy || c.done || open.includes(c) || !shell.running) return;
      c.el.classList.add("gm-open");
      c.el.setAttribute("aria-label", plain(c.markup));
      ctx.sfx("pop");
      open.push(c);
      if (open.length < 2) return;
      const [a, b] = open;
      if (isMatch(a, b)) {
        a.done = b.done = true;
        a.el.classList.add("gm-done"); b.el.classList.add("gm-done");
        a.el.disabled = b.el.disabled = true;
        matched++; scores[turn] += 10; correct[turn]++;
        ctx.sfx("correct"); ctx.haptic("success");
        shell.burstAt(b.el, ctx.lowEnd ? 6 : 16);
        open = [];
        setTurn();
        const next = views.find((v) => !v.disabled);
        if (next && document.activeElement && document.activeElement.disabled) next.focus({ preventScroll: true });
        if (matched === deck.length / 2) shell.after(0.7, finish);
      } else {
        misses++; busy = true;
        ctx.sfx("wrong");
        a.el.classList.add("gm-miss"); b.el.classList.add("gm-miss");
        shell.after(1.0, () => {
          for (const x of [a, b]) { x.el.classList.remove("gm-open", "gm-miss"); x.el.setAttribute("aria-label", "Hidden card"); }
          open = []; busy = false;
          if (two) { turn = 1 - turn; setTurn(); }
        });
      }
    }
    function finish() {
      const secs = shell.time;
      const winner = two ? (scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1) : 0;
      shell.end({ score: two ? Math.max(scores[0], scores[1]) : memoryScore(matched, misses, secs), correct: matched, wrong: misses, winner });
    }
    shell.onTick = (dt, t) => {
      shell.hud(two ? { Pairs: matched + "/" + deck.length / 2, Tries: matched + misses } : { Pairs: matched + "/" + deck.length / 2, Misses: misses, Time: Math.floor(t) + "s" });
    };
    setTurn();
    shell.hud({ Pairs: "0/" + deck.length / 2 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
