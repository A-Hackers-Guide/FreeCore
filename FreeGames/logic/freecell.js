// Open Cell (open-cell solitaire rules) — pure logic. No DOM.
// state: { cells:[card|null ×4], found:[[]×4], tab:[[]×8], moves }
// Pile refs: { t: "cell" | "found" | "tab", i }
import { shuffled, stacks, toFoundation, isRed, cloneState } from "./cards.js";
export function deal(rng) {
  const d = shuffled(rng).map((c) => ({ ...c, up: true }));
  const tab = Array.from({ length: 8 }, () => []);
  d.forEach((c, i) => tab[i % 8].push(c));
  return { cells: [null, null, null, null], found: [[], [], [], []], tab, moves: 0 };
}
export const freeCells = (s) => s.cells.filter((c) => !c).length;
export const emptyCols = (s) => s.tab.filter((p) => !p.length).length;
// Largest run that can move at once (supermove): (free cells + 1) × 2^(empty columns),
// not counting the destination column if it is empty.
export const maxMove = (s, toEmpty = false) => (freeCells(s) + 1) * Math.pow(2, Math.max(0, emptyCols(s) - (toEmpty ? 1 : 0)));
export function cardsAt(s, ref, idx) {
  if (ref.t === "cell") return s.cells[ref.i] ? [s.cells[ref.i]] : [];
  if (ref.t === "found") { const f = s.found[ref.i]; return f.length && idx === f.length - 1 ? [f[f.length - 1]] : []; }
  return s.tab[ref.i].slice(idx);
}
export function canPick(s, ref, idx) {
  const cards = cardsAt(s, ref, idx);
  if (!cards.length) return false;
  if (ref.t !== "tab") return true;
  for (let k = 0; k < cards.length - 1; k++) if (!stacks(cards[k], cards[k + 1])) return false;
  return true;
}
export function canDrop(s, cards, to) {
  if (!cards.length) return false;
  if (to.t === "cell") return cards.length === 1 && !s.cells[to.i];
  if (to.t === "found") return cards.length === 1 && toFoundation(s.found[to.i], cards[0]);
  const p = s.tab[to.i];
  if (cards.length > maxMove(s, !p.length)) return false;
  return p.length ? stacks(p[p.length - 1], cards[0]) : true;
}
export function move(s, from, idx, to) {
  if (from.t === to.t && from.i === to.i) return false;
  if (!canPick(s, from, idx)) return false;
  const cards = cardsAt(s, from, idx);
  if (!canDrop(s, cards, to)) return false;
  if (from.t === "cell") s.cells[from.i] = null;
  else if (from.t === "found") s.found[from.i].pop();
  else s.tab[from.i].splice(idx);
  if (to.t === "cell") s.cells[to.i] = cards[0];
  else if (to.t === "found") s.found[to.i].push(cards[0]);
  else s.tab[to.i].push(...cards);
  s.moves++;
  return true;
}
// Tap target: foundation, then a non-empty column, then an empty column, then a free cell.
export function autoTarget(s, from, idx) {
  if (!canPick(s, from, idx)) return null;
  const cards = cardsAt(s, from, idx);
  if (cards.length === 1 && from.t !== "found") for (let i = 0; i < 4; i++) if (canDrop(s, cards, { t: "found", i })) return { t: "found", i };
  for (let i = 0; i < 8; i++) if (!(from.t === "tab" && from.i === i) && s.tab[i].length && canDrop(s, cards, { t: "tab", i })) return { t: "tab", i };
  if (!(from.t === "tab" && idx === 0)) for (let i = 0; i < 8; i++) if (!s.tab[i].length && canDrop(s, cards, { t: "tab", i })) return { t: "tab", i };
  if (cards.length === 1 && from.t !== "cell") for (let i = 0; i < 4; i++) if (!s.cells[i]) return { t: "cell", i };
  return null;
}
// A card is safe to send up when it can't be needed to hold a lower opposite-colour card.
export function isSafeUp(s, c) {
  if (c.r <= 2) return true;
  const opp = [0, 1, 2, 3].filter((k) => isRed({ s: k }) !== isRed(c));
  return opp.every((k) => { const f = s.found.find((p) => p.length && p[0].s === k); return f && f.length >= c.r - 1; });
}
// One safe auto move to a foundation, or null.
export function autoStep(s) {
  const srcs = [...s.cells.map((c, i) => ({ ref: { t: "cell", i }, c, idx: 0 })), ...s.tab.map((p, i) => ({ ref: { t: "tab", i }, c: p[p.length - 1], idx: p.length - 1 }))];
  for (const o of srcs) {
    if (!o.c || !isSafeUp(s, o.c)) continue;
    for (let i = 0; i < 4; i++) if (toFoundation(s.found[i], o.c)) { move(s, o.ref, o.idx, { t: "found", i }); return { from: o.ref, to: { t: "found", i }, c: o.c }; }
  }
  return null;
}
export const isWon = (s) => s.found.every((f) => f.length === 13);
export { cloneState };
