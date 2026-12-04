// Word Match: pick a word, then the meaning that goes with it. Uses the subject
// glossary (subjects/<area>/glossary.js) for the chosen subject, with words
// close to the learner's grade. Self-contained: it ignores ctx.next.
import { createShell, el, button, clamp } from "./common.js";
import { GRADES } from "../engine/contract.js";

export const GLOSSARY_AREAS = ["math", "science", "ela", "social", "cs", "arts", "health", "finlit", "study"];
export const WM = { rounds: 3 };
export const pairsPerRound = (level = 1) => [3, 4, 5, 6, 6][clamp(level, 1, 5) - 1];
export const glossaryArea = (area) => (GLOSSARY_AREAS.includes(area) ? area : "math");
const GI = Object.fromEntries(GRADES.map((g, i) => [g.id, i]));
export const gradeIdx = (id) => (id != null && GI[String(id)] != null ? GI[String(id)] : GI["3"]);
const low = (s) => String(s).toLowerCase().trim();

// Small built-in maths list, used only if a glossary file can't be loaded.
export const FALLBACK = [
  { term: "sum", def: "the answer you get when you add numbers together", grade: "1", cat: "operations" },
  { term: "difference", def: "the answer you get when you take one number away from another", grade: "1", cat: "operations" },
  { term: "product", def: "the answer you get when you multiply numbers", grade: "3", cat: "operations" },
  { term: "quotient", def: "the answer you get when you divide one number by another", grade: "3", cat: "operations" },
  { term: "even number", def: "a whole number that can be split into two equal groups with none left over", grade: "2", cat: "number" },
  { term: "odd number", def: "a whole number that always leaves one over when split into two equal groups", grade: "2", cat: "number" },
  { term: "fraction", def: "a number that names equal parts of a whole, written with a top and bottom number", grade: "3", cat: "fractions" },
  { term: "perimeter", def: "the total distance all the way around the outside of a shape", grade: "3", cat: "geometry" },
  { term: "area", def: "how much flat space a shape covers, counted in squares", grade: "3", cat: "geometry" },
  { term: "angle", def: "the amount of turn between two lines that meet at a point", grade: "4", cat: "geometry" },
  { term: "triangle", def: "a flat shape with three straight sides and three corners", grade: "k", cat: "geometry" },
  { term: "circle", def: "a perfectly round flat shape where every edge point is the same distance from the middle", grade: "k", cat: "geometry" },
  { term: "digit", def: "any one of the ten symbols 0 to 9 used to write numbers", grade: "1", cat: "number" },
  { term: "equation", def: "a number sentence that says two amounts are equal, using an equals sign", grade: "2", cat: "algebra" },
];

// Choose n glossary entries near a grade: unique words AND unique meanings,
// nothing whose meaning gives its word away, none listed in `exclude` (a Set of
// lower-cased words). Prefers `cat` when it has enough words. Words above the
// grade count as further away than words below it (review beats too-hard).
export function pickGlossaryPairs(gloss, grade, n, rng, { cat = null, exclude = null } = {}) {
  const g = gradeIdx(grade);
  const valid = (gloss || []).filter((t) => t && typeof t.term === "string" && typeof t.def === "string" && t.term.trim() && t.def.trim()
    && !low(t.def).includes(low(t.term)) && !(exclude && exclude.has(low(t.term))));
  const dist = (t) => { const d = (GI[t.grade] ?? g) - g; return d > 0 ? d * 1.5 : -d; };
  const inCat = cat ? valid.filter((t) => t.cat === cat) : [];
  const base = inCat.length >= n ? inCat : valid;
  // widen the grade window until there are plenty to choose from
  const want = Math.max(n * 3, n + 4);
  let pool = [];
  for (let w = 0; w <= 30; w += 1) { pool = base.filter((t) => dist(t) <= w); if (pool.length >= want) break; }
  const shuffled = rng && rng.shuffle ? rng.shuffle(pool.slice()) : pool.slice();
  shuffled.sort((a, b) => Math.round(dist(a)) - Math.round(dist(b))); // stable: closest grades first, random within
  const out = [], terms = new Set(), defs = new Set();
  const take = (list) => {
    for (const t of list) {
      if (out.length >= n) break;
      const a = low(t.term), d = low(t.def);
      if (terms.has(a) || defs.has(d)) continue;
      // a word must not appear inside another chosen meaning (would give it away)
      if (out.some((o) => low(o.def).includes(a) || d.includes(low(o.term)))) continue;
      terms.add(a); defs.add(d); out.push(t);
    }
  };
  take(shuffled);
  if (out.length < n) take(rng && rng.shuffle ? rng.shuffle(valid.slice()) : valid);
  return out;
}
// Read area / grade / unit for the game: ctx first, then the page's #hash query.
export function scopeFrom(ctx, hash = typeof location !== "undefined" ? location.hash : "") {
  const qs = new URLSearchParams(String(hash || "").split("?")[1] || "");
  return { area: glossaryArea(ctx.area || qs.get("area")), grade: ctx.grade || qs.get("grade") || "3", cat: ctx.cat || qs.get("cat") || null };
}
export const matchScore = (pairs, misses) => Math.max(pairs * 4, pairs * 15 - misses * 5);

const HUES = [210, 340, 140, 40, 270, 180];

const game = {
  id: "pairs", name: "Word Match", icon: "🔤",
  desc: "Match each key word to its meaning. Uses your subject's word list.",
  players: [1], input: "choice", selfContained: true,
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0f766e"/><rect x="6" y="10" width="22" height="12" rx="4" fill="#fef3c7"/><rect x="6" y="28" width="22" height="12" rx="4" fill="#fef3c7"/><rect x="6" y="46" width="22" height="10" rx="4" fill="#fef3c7" opacity=".7"/><rect x="36" y="8" width="22" height="16" rx="4" fill="#ccfbf1"/><rect x="36" y="28" width="22" height="16" rx="4" fill="#ccfbf1"/><rect x="36" y="48" width="22" height="10" rx="4" fill="#ccfbf1" opacity=".7"/><path d="M28 16 C32 16 32 36 36 36 M28 34 C32 34 32 16 36 16" stroke="#facc15" stroke-width="2.5" fill="none"/><text x="17" y="19" font-size="7" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#134e4a">Aa</text></svg>`,
  howTo: "Choose a word, then choose the meaning that matches it (or meaning first, then word). Matched pairs light up. Clear three rounds of words!",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap a word, then its meaning." : "Click, or move with Tab / arrow keys and press Enter.",
      onStart: () => { started = true; if (ready) newRound(); },
    });
    const scope = scopeFrom(ctx);
    const head = el("div", "gm-wm-head", "Loading words…");
    head.setAttribute("aria-live", "polite");
    const board = el("div", "gm-wm-board");
    const wordsEl = el("div", "gm-wm-col gm-wm-words");
    const defsEl = el("div", "gm-wm-col gm-wm-defs");
    wordsEl.setAttribute("role", "group"); wordsEl.setAttribute("aria-label", "Words");
    defsEl.setAttribute("role", "group"); defsEl.setAttribute("aria-label", "Meanings");
    board.append(wordsEl, defsEl);
    shell.stage.append(head, board);

    let gloss = FALLBACK, ready = false, started = false, round = 0, cards = [], sel = null, matched = 0, misses = 0, correct = 0, busy = false;
    const used = new Set();
    let alive = true;
    import(new URL(`../subjects/${scope.area}/glossary.js`, import.meta.url).href)
      .then((m) => { if (Array.isArray(m.GLOSSARY) && m.GLOSSARY.length >= 6) gloss = m.GLOSSARY; })
      .catch((e) => console.warn("Word Match: glossary not available, using maths words", e))
      .finally(() => { if (!alive) return; ready = true; head.textContent = "Ready!"; if (started) newRound(); });

    function newRound() {
      if (shell.ended) return;
      round++;
      const n = pairsPerRound(ctx.level);
      let picks = pickGlossaryPairs(gloss, scope.grade, n, ctx.rng, { cat: scope.cat, exclude: used });
      if (picks.length < 2) picks = pickGlossaryPairs(gloss, scope.grade, n, ctx.rng, { cat: scope.cat });
      if (picks.length < 2) picks = pickGlossaryPairs(FALLBACK, scope.grade, n, ctx.rng);
      for (const t of picks) used.add(low(t.term));
      head.textContent = `Round ${round} of ${WM.rounds}: match ${picks.length} words`;
      matched = 0; sel = null; busy = false;
      cards = [];
      const mk = (t, pair, side) => {
        const b = button("gm-wm-card gm-wm-" + side, "");
        b.append(el("span", "gm-wm-text"));
        b.firstChild.textContent = side === "w" ? t.term : t.def;
        const c = { pair, side, el: b, done: false };
        b.addEventListener("click", () => pick(c));
        cards.push(c);
        return c;
      };
      const ws = picks.map((t, i) => mk(t, i, "w"));
      const ds = picks.map((t, i) => mk(t, i, "d"));
      const order = (arr) => (ctx.rng && ctx.rng.shuffle ? ctx.rng.shuffle(arr.slice()) : arr);
      wordsEl.replaceChildren(...order(ws).map((c) => c.el));
      defsEl.replaceChildren(...order(ds).map((c) => c.el));
      const f = wordsEl.querySelector("button");
      if (f) f.focus({ preventScroll: true });
    }
    function pick(c) {
      if (busy || c.done || !shell.running) return;
      if (!sel || sel.side === c.side) {
        if (sel) sel.el.classList.remove("gm-wm-sel");
        sel = sel === c ? null : c;
        if (sel) { sel.el.classList.add("gm-wm-sel"); sel.el.setAttribute("aria-pressed", "true"); ctx.sfx("tick"); }
        cards.forEach((x) => { if (x !== sel) x.el.removeAttribute("aria-pressed"); });
        // jump to the other column so keyboard / remote users can answer quickly
        if (sel) { const other = (sel.side === "w" ? defsEl : wordsEl).querySelector("button:not(:disabled)"); if (other && (ctx.tv || !ctx.touch)) other.focus({ preventScroll: true }); }
        return;
      }
      const a = sel, b = c;
      sel = null;
      a.el.classList.remove("gm-wm-sel"); a.el.removeAttribute("aria-pressed");
      if (a.pair === b.pair) {
        a.done = b.done = true;
        const hue = HUES[matched % HUES.length];
        for (const x of [a, b]) { x.el.classList.add("gm-wm-done"); x.el.style.setProperty("--wm-h", hue); x.el.disabled = true; }
        matched++; correct++;
        ctx.sfx("correct"); ctx.haptic("success");
        shell.burstAt(b.el, ctx.lowEnd ? 4 : 12);
        const next = wordsEl.querySelector("button:not(:disabled)");
        if (next) next.focus({ preventScroll: true });
        if (cards.every((x) => x.done)) {
          busy = true;
          head.textContent = round >= WM.rounds ? "All matched!" : "Round complete!";
          shell.after(1.0, () => (round >= WM.rounds ? finish() : newRound()));
        }
      } else {
        misses++; busy = true;
        ctx.sfx("wrong"); ctx.haptic("error");
        for (const x of [a, b]) x.el.classList.add("gm-wm-miss");
        shell.after(0.8, () => { for (const x of [a, b]) x.el.classList.remove("gm-wm-miss"); busy = false; });
      }
    }
    function finish() {
      shell.end({ score: matchScore(correct, misses), correct, wrong: misses, winner: 0 });
    }
    shell.onKey = () => false;
    shell.onTick = (dt, t) => shell.hud({ Round: Math.max(round, 1) + "/" + WM.rounds, Matched: correct, Misses: misses, Time: Math.floor(t) + "s" });
    shell.hud({ Round: "1/" + WM.rounds, Matched: 0, Misses: 0 });
    shell.start();
    return { destroy: () => { alive = false; shell.destroy(); } };
  },
};
export default game;
