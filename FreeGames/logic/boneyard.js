// Boneyard (dominoes, double-six set) — pure rules + greedy AI + chain layout. No DOM.
// Tiles are [a, b] with a <= b. The chain is a list of placed tiles in left-to-right order,
// each { l, r } (the value on its left and right side), so the open ends are chain[0].l and chain[last].r.
// State (plain JSON, safe to serialize):
//   { n, rules: "draw"|"block", hands: [[tile]], stock: [tile], chain: [{l,r}], left (tiles added on the left),
//     turn, passes (consecutive), opening (tile the first lead must be, or null), lacks: [[bool x7]], over }
//   over = { winner: index|null, reason: "domino"|"blocked", points, pips: [hand pip totals] } | null

export const FULL = () => { const t = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push([a, b]); return t; };
export const pips = (t) => t[0] + t[1];
export const isDouble = (t) => t[0] === t[1];
export const handPips = (h) => h.reduce((s, t) => s + pips(t), 0);
export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const clone = (s) => JSON.parse(JSON.stringify(s));
export const handSize = (n, rules) => (rules === "draw" && n > 2 ? 5 : 7);

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

// New round. starter: player who leads freely (previous round's winner); null = highest double leads it.
export function newRound(n, rng, { rules = "draw", starter = null } = {}) {
  const stock = shuffle(FULL(), rng), k = handSize(n, rules);
  const hands = Array.from({ length: n }, () => stock.splice(0, k));
  let turn = 0, opening = null;
  if (starter == null) {
    // highest double; failing that the heaviest tile
    let best = -1;
    hands.forEach((h, p) => h.forEach((t) => { const v = isDouble(t) ? 100 + t[0] : pips(t) * 2 + t[1] / 10; if (v > best) { best = v; turn = p; opening = t.slice(); } }));
  } else turn = starter;
  return { n, rules, hands, stock, chain: [], left: 0, turn, passes: 0, opening, lacks: Array.from({ length: n }, () => Array(7).fill(false)), over: null };
}

export const ends = (s) => (s.chain.length ? [s.chain[0].l, s.chain[s.chain.length - 1].r] : null);

// Legal plays for player p: [{ i (hand index), side: "L"|"R" }]
export function legalPlays(s, p = s.turn) {
  const hand = s.hands[p], out = [];
  if (s.over) return out;
  if (!s.chain.length) {
    hand.forEach((t, i) => { if (!s.opening || sameTile(t, s.opening)) out.push({ i, side: "R" }); });
    return out;
  }
  const [L, R] = ends(s);
  hand.forEach((t, i) => {
    if (t[0] === L || t[1] === L) out.push({ i, side: "L" });
    if (t[0] === R || t[1] === R) out.push({ i, side: "R" });
  });
  return out;
}
export const mustDraw = (s, p = s.turn) => !s.over && s.rules === "draw" && s.stock.length > 0 && legalPlays(s, p).length === 0;
export const mustPass = (s, p = s.turn) => !s.over && legalPlays(s, p).length === 0 && !mustDraw(s, p);
export const isLegal = (s, p, mv) => legalPlays(s, p).some((m) => m.i === mv.i && m.side === mv.side);

function next(s) { s.turn = (s.turn + 1) % s.n; }
function roundOver(s, winner, reason) {
  const totals = s.hands.map(handPips);
  const points = winner == null ? 0 : totals.reduce((a, v, p) => a + (p === winner ? 0 : v), 0);
  s.over = { winner, reason, points, pips: totals };
}

// Plays a move for the player on turn (mutates s). Returns the placed chain entry { l, r }.
export function play(s, mv) {
  const p = s.turn;
  if (!isLegal(s, p, mv)) throw new Error("illegal play");
  const [t] = s.hands[p].splice(mv.i, 1);
  let e;
  if (!s.chain.length) { e = { l: t[0], r: t[1] }; s.chain.push(e); }
  else if (mv.side === "L") { const L = s.chain[0].l; e = { l: t[0] === L ? t[1] : t[0], r: L }; s.chain.unshift(e); s.left++; }
  else { const R = s.chain[s.chain.length - 1].r; e = { l: R, r: t[0] === R ? t[1] : t[0] }; s.chain.push(e); }
  s.passes = 0; s.opening = null;
  if (!s.hands[p].length) roundOver(s, p, "domino");
  else next(s);
  return e;
}
// Draws one tile from the boneyard for the player on turn (only when stuck in the draw game).
export function draw(s) {
  if (!mustDraw(s)) throw new Error("cannot draw");
  const t = s.stock.pop();
  s.hands[s.turn].push(t);
  s.lacks[s.turn].fill(false); // the new tile is unknown to the others
  return t;
}
// Passes (no play and nothing to draw). All players passing in a row blocks the round.
export function pass(s) {
  if (!mustPass(s)) throw new Error("cannot pass");
  const e = ends(s);
  if (e) { s.lacks[s.turn][e[0]] = true; s.lacks[s.turn][e[1]] = true; }
  s.passes++;
  if (s.passes >= s.n) {
    const totals = s.hands.map(handPips), lo = Math.min(...totals), who = totals.map((v, p) => (v === lo ? p : -1)).filter((p) => p >= 0);
    roundOver(s, who.length === 1 ? who[0] : null, "blocked");
  } else next(s);
}
export function isBlocked(s) {
  if (!s.chain.length) return false;
  return s.hands.every((_, p) => legalPlays(s, p).length === 0) && (s.rules === "block" || s.stock.length === 0);
}
// Index of the game winner once someone reaches the target, else -1.
export function gameWinner(scores, target) {
  const hi = Math.max(...scores);
  if (hi < target) return -1;
  return scores.indexOf(hi);
}

// Greedy AI. diff 0 easy, 1 normal, 2 hard. Returns a legal move or null.
export function chooseMove(s, p, diff = 1, rng = Math.random) {
  const moves = legalPlays(s, p);
  if (!moves.length) return null;
  const hand = s.hands[p];
  const e = ends(s);
  let best = null, bestV = -Infinity;
  for (const mv of moves) {
    const t = hand[mv.i];
    let v;
    if (diff === 0) v = rng() * 10 + pips(t) * 0.4;
    else {
      v = pips(t) + (isDouble(t) ? 3 : 0) + rng() * (diff === 1 ? 2.5 : 0.4);
      const rest = hand.filter((_, k) => k !== mv.i);
      let newEnds;
      if (!e) newEnds = [t[0], t[1]];
      else if (mv.side === "L") newEnds = [t[0] === e[0] ? t[1] : t[0], e[1]];
      else newEnds = [e[0], t[0] === e[1] ? t[1] : t[0]];
      // keep variety: can I follow up on the new ends?
      const follow = rest.filter((r) => newEnds.some((x) => r[0] === x || r[1] === x)).length;
      v += follow * (diff === 2 ? 1.6 : 0.8);
      const suits = new Set(rest.flat()).size;
      v += suits * (diff === 2 ? 0.6 : 0.3);
      if (diff === 2) {
        // block: ends opponents are known to lack, or suits that are all visible to me
        for (const x of new Set(newEnds)) {
          for (let o = 0; o < s.n; o++) if (o !== p && s.lacks[o][x]) v += 2.5;
          let seen = rest.filter((r) => r[0] === x || r[1] === x).length;
          for (const c of s.chain) { if (c.l === x || c.r === x) seen++; }
          if (t[0] === x || t[1] === x) seen++;
          if (seen >= 7) v += 4;
          // and the next player is close to going out: prefer ends they cannot match
        }
        const nxt = (p + 1) % s.n;
        if (s.hands[nxt].length <= 2) for (const x of new Set(newEnds)) if (s.lacks[nxt][x]) v += 3;
      }
    }
    if (v > bestV) { bestV = v; best = mv; }
  }
  return best;
}

// ── Chain layout (pure geometry, used by the game screen and tests) ──────────
// Lays the chain out as a snake: the first tile played sits in the middle row, the right arm
// runs right then turns down and back; the left arm runs left then turns up. Tile short side = S.
// Returns { tiles: [{ x, y, w, h, near, far, dir, vert, dbl }] (in chain order), box, ghost: { L, R } }
// where (x, y) is the tile centre, near/far the values toward/away from the anchor, and ghost
// rectangles mark where the next tile goes on each end.
export function layoutChain(chain, left, rect, S) {
  const out = new Array(chain.length);
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, P = S * 2 + S * 0.25;
  const minX = rect.x + S * 0.1, maxX = rect.x + rect.w - S * 0.1;
  const ghost = {};
  if (!chain.length) return { tiles: out, box: { x: cx - S, y: cy - S / 2, w: S * 2, h: S }, ghost: { R: { x: cx, y: cy, w: S * 2, h: S } }, rows: [0, 0] };
  const a = chain[left], aDbl = a.l === a.r;
  out[left] = { x: cx, y: cy, w: aDbl ? S : S * 2, h: aDbl ? S * 2 : S, near: a.l, far: a.r, dir: 1, vert: aDbl, dbl: aDbl, row: 0 };
  const rows = [0, 0];
  for (const arm of [1, -1]) {
    let dir = arm, row = 0, x = cx + arm * out[left].w / 2;
    const idx = [];
    if (arm === 1) for (let i = left + 1; i <= chain.length; i++) idx.push(i);
    else for (let i = left - 1; i >= -1; i--) idx.push(i);
    for (const i of idx) {
      const virt = i === chain.length || i === -1; // ghost slot after the last tile
      const c = virt ? null : chain[i];
      const dbl = c ? c.l === c.r : false;
      const near = c ? (arm === 1 ? c.l : c.r) : 0, far = c ? (arm === 1 ? c.r : c.l) : 0;
      const len = dbl ? S : S * 2;
      const edge = dir === 1 ? maxX : minX;
      const room = S; // always keep room for a turning tile
      const fits = dir === 1 ? x + len <= edge - room : x - len >= edge + room;
      let t;
      if (fits) {
        t = { x: x + dir * len / 2, y: cy + row * P, w: len, h: dbl ? S * 2 : S, near, far, dir, vert: dbl, dbl, row };
        x += dir * len;
      } else {
        // turn: a vertical tile drops (right arm) or rises (left arm) into the next row
        const colX = x + dir * S / 2;
        const nrow = row + arm;
        if (dbl) {
          // doubles stay crosswise: start the new row with it
          t = { x: colX, y: cy + nrow * P, w: S, h: S * 2, near, far, dir: -dir, vert: true, dbl, row: nrow };
          x = colX - dir * S / 2;
        } else {
          t = { x: colX, y: cy + (row + nrow) / 2 * P, w: S, h: S * 2, near, far, dir: arm === 1 ? 2 : -2, vert: true, dbl, row: nrow, turn: true };
          x = colX - dir * S / 2;
        }
        row = nrow; dir = -dir;
      }
      if (virt) ghost[arm === 1 ? "R" : "L"] = { x: t.x, y: t.y, w: t.w, h: t.h };
      else out[i] = t;
    }
    rows[arm === 1 ? 1 : 0] = row;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of out) { x0 = Math.min(x0, t.x - t.w / 2); x1 = Math.max(x1, t.x + t.w / 2); y0 = Math.min(y0, t.y - t.h / 2); y1 = Math.max(y1, t.y + t.h / 2); }
  for (const g of Object.values(ghost)) { y0 = Math.min(y0, g.y - g.h / 2); y1 = Math.max(y1, g.y + g.h / 2); }
  // centre vertically
  const dy = cy - (y0 + y1) / 2;
  for (const t of out) t.y += dy;
  for (const g of Object.values(ghost)) g.y += dy;
  return { tiles: out, box: { x: x0, y: y0 + dy, w: x1 - x0, h: y1 - y0 }, ghost, rows };
}
// Largest tile size (from maxS down) whose layout fits in rect.
export function fitChain(chain, left, rect, maxS = 40, minS = 10) {
  for (let S = maxS; S >= minS; S -= 1) {
    const L = layoutChain(chain, left, rect, S);
    if (L.box.h <= rect.h && L.box.w <= rect.w + 1) return { S, L };
  }
  return { S: minS, L: layoutChain(chain, left, rect, minS) };
}
