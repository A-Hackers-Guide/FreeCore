// Spider solitaire rules — pure logic, no DOM.
// Two decks (104 cards), 10 columns. Build down by rank regardless of suit; a run
// can be moved only when it is one suit in sequence. A full King→Ace run of one
// suit is lifted off the table. Deal a new row (one card per column) from the
// stock, but only when no column is empty.
// state: { tab: [[card]×10], stock: [card], done: [suit], runs: [[card]] (lifted runs), suits: 1|2|4, moves, deals }
// card: { s, r, up, id }  (id is unique across both decks; used for animation keys)

export const COLS = 10;
export const SUIT_SETS = { 1: [0], 2: [0, 1], 4: [0, 1, 2, 3] };

export function makeDeck(suits = 1) {
  const set = SUIT_SETS[suits] || SUIT_SETS[1];
  const d = [];
  let id = 0;
  for (let k = 0; k < 8; k++) { const s = set[k % set.length]; for (let r = 1; r <= 13; r++) d.push({ s, r, up: false, id: id++ }); }
  return d;
}
export function deal(rng, suits = 1) {
  const d = makeDeck(suits);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const tab = [];
  for (let c = 0; c < COLS; c++) tab.push(d.splice(0, c < 4 ? 6 : 5));
  for (const p of tab) p[p.length - 1].up = true;
  return { tab, stock: d, done: [], runs: [], suits, moves: 0, deals: 0 };
}
export const cloneState = (s) => JSON.parse(JSON.stringify(s));
export const dealsLeft = (s) => Math.floor(s.stock.length / COLS);
export const isWon = (s) => s.done.length === 8;

// Can the cards of column `col` from idx to the end be lifted together?
export function canPick(s, col, idx) {
  const p = s.tab[col];
  if (!p || idx < 0 || idx >= p.length || !p[idx].up) return false;
  for (let k = idx; k < p.length - 1; k++) if (p[k + 1].s !== p[k].s || p[k + 1].r !== p[k].r - 1) return false;
  return true;
}
// Lowest index of the movable run at the bottom of a column (-1 if empty).
export function runStart(s, col) {
  const p = s.tab[col];
  if (!p.length) return -1;
  let k = p.length - 1;
  while (k > 0 && canPick(s, col, k - 1)) k--;
  return k;
}
export function canDrop(s, card, col) {
  const p = s.tab[col];
  if (!p.length) return true;
  const t = p[p.length - 1];
  return t.up && t.r === card.r + 1;
}
// Lift a finished K→A run off the bottom of a column. Returns the suit or -1.
export function collect(s, col) {
  const p = s.tab[col];
  if (p.length < 13) return -1;
  const k = p.length - 13;
  if (p[k].r !== 13 || !canPick(s, col, k)) return -1;
  const suit = p[k].s;
  const run = p.splice(k);
  s.done.push(suit);
  (s.runs || (s.runs = [])).push(run.map((c) => ({ ...c, up: true })));
  if (p.length && !p[p.length - 1].up) p[p.length - 1].up = true;
  return suit;
}
// Move the run from (from, idx) onto column `to`. Returns { ok, collected, flipped }.
export function move(s, from, idx, to) {
  if (from === to || !canPick(s, from, idx)) return null;
  const src = s.tab[from];
  if (!canDrop(s, src[idx], to)) return null;
  const cards = src.splice(idx);
  s.tab[to].push(...cards);
  let flipped = false;
  if (src.length && !src[src.length - 1].up) { src[src.length - 1].up = true; flipped = true; }
  s.moves++;
  const collected = collect(s, to);
  return { ok: true, collected, flipped };
}
// Dealing needs cards in the stock and no empty column.
export const canDeal = (s) => s.stock.length >= COLS && s.tab.every((p) => p.length > 0);
export function dealRow(s) {
  if (!canDeal(s)) return null;
  for (let c = 0; c < COLS; c++) { const card = s.stock.pop(); card.up = true; s.tab[c].push(card); }
  s.moves++; s.deals++;
  const collected = [];
  for (let c = 0; c < COLS; c++) { const r = collect(s, c); if (r >= 0) collected.push(r); }
  return { ok: true, collected };
}

// Every legal move with a usefulness score (higher = better). Pointless shuffles are skipped.
export function legalMoves(s) {
  const out = [];
  for (let f = 0; f < COLS; f++) {
    const p = s.tab[f];
    if (!p.length) continue;
    const start = runStart(s, f);
    for (let idx = start; idx < p.length; idx++) {
      const c = p[idx], below = idx > 0 ? p[idx - 1] : null;
      const reveals = idx === 0 ? 2 : !below.up ? 4 : 0; // emptying a column / turning a card
      const natural = below && below.up && below.r === c.r + 1; // already sitting on its next rank
      for (let t = 0; t < COLS; t++) {
        if (t === f || !canDrop(s, c, t)) continue;
        const q = s.tab[t];
        if (!q.length) {
          if (idx === 0 || natural) continue; // moving a whole column / a settled run to an empty one is pointless
          out.push({ from: f, idx, to: t, score: 0.5 + reveals });
          continue;
        }
        const top = q[q.length - 1];
        const suited = top.s === c.s;
        // How long the joined same-suit run becomes (prefer building long runs).
        let len = p.length - idx;
        if (suited) { let k = q.length - 1; len++; while (k > 0 && q[k - 1].up && q[k - 1].s === q[k].s && q[k - 1].r === q[k].r + 1) { k--; len++; } }
        const completes = suited && len >= 13;
        if (natural && !completes && !(suited && below.s !== c.s)) continue; // no gain unless it joins its own suit
        out.push({ from: f, idx, to: t, score: (completes ? 20 : suited ? 3 + len * 0.15 : 1) + reveals + (idx === start ? 0.2 : 0) });
      }
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}
// A hint: the best move, else "deal", else a move that fills an empty column (needed
// before dealing), else null. `last` = the previous move { from, to } so the hint
// never just undoes it.
export const stateKey = (s) => s.tab.map((p) => p.map((c) => (c.up ? "" : "_") + c.r + "." + c.s).join(",")).join("/") + "|" + s.stock.length;
function leadsTo(s, m) { const t = cloneState(s); move(t, m.from, m.idx, m.to); return stateKey(t); }
// opts.seen: Set of stateKey()s already visited (e.g. from the undo history) so hints never go round in circles.
export function hint(s, { last = null, seen = null } = {}) {
  const back = (m) => (last && m.from === last.to && m.to === last.from) || (seen && seen.has(leadsTo(s, m)));
  const hole = s.tab.findIndex((q) => !q.length);
  const m = legalMoves(s).filter((x) => !back(x) && (hole < 0 || !s.stock.length || x.score >= 3));
  if (m.length) return { kind: "move", ...m[0] };
  if (canDeal(s)) return { kind: "deal" };
  if (s.stock.length && hole >= 0) {
    // Prefer lifting a run that uncovers something; else split the longest column.
    const opts = [];
    for (let f = 0; f < COLS; f++) {
      const p = s.tab[f];
      if (p.length < 2) continue;
      const k = runStart(s, f);
      if (k > 0) opts.push({ from: f, idx: k, w: !p[k - 1].up ? 2 : 1 });
      opts.push({ from: f, idx: p.length - 1, w: p.length / 100 });
    }
    opts.sort((x, y) => y.w - x.w);
    const fresh = opts.filter((o) => !back({ from: o.from, idx: o.idx, to: hole }));
    const ok = fresh.length ? fresh : opts.filter((o) => !(last && o.from === last.to && hole === last.from));
    if (ok.length) return { kind: "move", from: ok[0].from, idx: ok[0].idx, to: hole, score: 0 };
  }
  return null;
}
// Best target for a tapped run: same-suit match, then any match, then an empty column.
export function autoTarget(s, from, idx) {
  if (!canPick(s, from, idx)) return -1;
  const c = s.tab[from][idx];
  let best = -1, bs = -1;
  for (let t = 0; t < COLS; t++) {
    if (t === from || !canDrop(s, c, t)) continue;
    const q = s.tab[t];
    const sc = !q.length ? (idx === 0 ? -1 : 1) : q[q.length - 1].s === c.s ? 3 : 2;
    if (sc > bs) { bs = sc; best = t; }
  }
  return bs >= 0 ? best : -1;
}

// Auto-finish: once the stock is empty and every card is face up, search for a sequence of moves
// that lifts every remaining run (depth-first over legalMoves, memoised by position, node-capped).
// Returns the move list [{ from, idx, to }] or null if none was found within the budget.
export const canAutoFinish = (s) => !isWon(s) && s.stock.length === 0 && s.tab.every((p) => p.every((c) => c.up));
export function autoFinish(s, { maxNodes = 20000 } = {}) {
  if (!canAutoFinish(s)) return null;
  const seen = new Set(), path = [];
  let nodes = 0;
  const allMoves = (t) => {
    // legalMoves() skips "pointless" shuffles; with everything face up some of those are needed
    // (e.g. moving a run onto an empty column), so fall back to every legal move.
    const out = legalMoves(t);
    if (out.length) return out;
    const any = [];
    for (let f = 0; f < COLS; f++) { const p = t.tab[f]; if (!p.length) continue; for (let idx = runStart(t, f); idx < p.length; idx++) for (let to = 0; to < COLS; to++) if (to !== f && canDrop(t, p[idx], to) && !(idx === 0 && !t.tab[to].length)) any.push({ from: f, idx, to }); }
    return any;
  };
  function rec(t) {
    if (isWon(t)) return true;
    if (++nodes > maxNodes) return false;
    const key = stateKey(t);
    if (seen.has(key)) return false;
    seen.add(key);
    for (const m of allMoves(t)) {
      const u = cloneState(t);
      if (!move(u, m.from, m.idx, m.to)) continue;
      path.push({ from: m.from, idx: m.idx, to: m.to });
      if (rec(u)) return true;
      path.pop();
      if (nodes > maxNodes) return false;
    }
    return false;
  }
  return rec(cloneState(s)) ? path : null;
}
