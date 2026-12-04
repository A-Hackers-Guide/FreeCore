// Klondike solitaire rules — pure logic. No DOM.
// state: { stock:[], waste:[], found:[[]×4], tab:[[]×7], draw:1|3, moves, passes }
// Pile refs: { t: "stock" | "waste" | "found" | "tab", i }
import { shuffled, stacks, toFoundation, cloneState } from "./cards.js";
export function deal(rng, draw = 1) {
  const d = shuffled(rng);
  const tab = [];
  for (let i = 0; i < 7; i++) { tab.push(d.splice(0, i + 1)); tab[i][i].up = true; }
  return { stock: d, waste: [], found: [[], [], [], []], tab, draw, moves: 0, passes: 0 };
}
export const pile = (s, ref) => (ref.t === "tab" ? s.tab[ref.i] : ref.t === "found" ? s.found[ref.i] : s[ref.t]);
export function drawStock(s) {
  if (!s.stock.length) {
    if (!s.waste.length) return false;
    s.stock = s.waste.reverse().map((c) => ({ ...c, up: false }));
    s.waste = []; s.passes++; s.moves++;
    return true;
  }
  for (let k = 0; k < s.draw && s.stock.length; k++) { const c = s.stock.pop(); c.up = true; s.waste.push(c); }
  s.moves++;
  return true;
}
// Can the cards from `from` starting at idx be picked up?
export function canPick(s, from, idx) {
  const p = pile(s, from);
  if (!p || idx < 0 || idx >= p.length || !p[idx].up) return false;
  if (from.t === "waste" || from.t === "found") return idx === p.length - 1;
  if (from.t !== "tab") return false;
  for (let k = idx; k < p.length - 1; k++) if (!stacks(p[k], p[k + 1])) return false;
  return true;
}
export function canDrop(s, cards, to) {
  const p = pile(s, to);
  const c = cards[0];
  if (to.t === "found") return cards.length === 1 && toFoundation(p, c);
  if (to.t === "tab") return p.length ? p[p.length - 1].up && stacks(p[p.length - 1], c) : c.r === 13;
  return false;
}
export function move(s, from, idx, to) {
  if (!canPick(s, from, idx)) return false;
  const src = pile(s, from);
  const cards = src.slice(idx);
  if (!canDrop(s, cards, to) || (from.t === to.t && from.i === to.i)) return false;
  src.splice(idx);
  pile(s, to).push(...cards);
  if (from.t === "tab" && src.length && !src[src.length - 1].up) src[src.length - 1].up = true;
  s.moves++;
  return true;
}
// Best destination for a tap: foundation first (single card), then a tableau pile (non-empty preferred).
export function autoTarget(s, from, idx) {
  if (!canPick(s, from, idx)) return null;
  const cards = pile(s, from).slice(idx);
  if (cards.length === 1 && from.t !== "found") for (let i = 0; i < 4; i++) if (canDrop(s, cards, { t: "found", i })) return { t: "found", i };
  const order = [0, 1, 2, 3, 4, 5, 6].filter((i) => !(from.t === "tab" && from.i === i));
  const nonEmpty = order.filter((i) => s.tab[i].length && canDrop(s, cards, { t: "tab", i }));
  if (nonEmpty.length) return { t: "tab", i: nonEmpty[0] };
  // Kings to empty piles only if that actually frees something.
  if (!(from.t === "tab" && idx === 0)) { const e = order.find((i) => !s.tab[i].length && canDrop(s, cards, { t: "tab", i })); if (e != null) return { t: "tab", i: e }; }
  return null;
}
export const isWon = (s) => s.found.every((f) => f.length === 13);
export const canAutoFinish = (s) => !s.stock.length && !s.waste.length && s.tab.every((p) => p.every((c) => c.up)) && !isWon(s);
// One auto-finish step: move the lowest available card to its foundation.
export function autoStep(s) {
  let best = null;
  const tops = [...s.tab.map((p, i) => ({ t: "tab", i, p })), { t: "waste", p: s.waste }];
  for (const o of tops) {
    if (!o.p.length) continue;
    const c = o.p[o.p.length - 1];
    for (let i = 0; i < 4; i++) if (toFoundation(s.found[i], c) && (!best || c.r < best.c.r)) best = { from: { t: o.t, i: o.i }, to: { t: "found", i }, c };
  }
  if (!best) return null;
  move(s, best.from, pile(s, best.from).length - 1, best.to);
  return best;
}
export { cloneState };
