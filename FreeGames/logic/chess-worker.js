// Chess engine in a module worker so the board stays smooth while the computer thinks.
// Move request (unchanged): { id, fen, opts: { depth, time, random, seed } } → { id, move: {from,to,promo}|null, depth, nodes }
// Analysis:  { id, type: "analyse", fen, opts: { depth, time, multi } }
//   → progress { id, partial: true, depth, lines: [{ uci, score, mate, pv: [uci] }] } after each depth, then the same with done: true.
import { parseFEN, search, analyse, mulberryLite, uci, mateIn } from "./chess.js";

const pack = (r) => ({ depth: r.depth, nodes: r.nodes, lines: r.lines.map((l) => ({ uci: uci(l.move), score: l.score, mate: mateIn(l.score), pv: l.pv.slice(0, 10).map(uci) })) });

// Options are clamped (a position from a restored save or a pasted game must not start an
// unbounded search): depth 1..20, time 10..5000 ms, noise 0..1, 1..5 lines.
const fin = (v, lo, hi, d) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
function cleanOpts(o) {
  o = o && typeof o === "object" ? o : {};
  return { depth: Math.round(fin(o.depth, 1, 20, 4)), time: fin(o.time, 10, 5000, 1000), random: fin(o.random, 0, 1, 0), multi: Math.round(fin(o.multi, 1, 5, 1)), seed: fin(o.seed, 0, 0xffffffff, 1) >>> 0 };
}

self.onmessage = (e) => {
  const d = e.data && typeof e.data === "object" ? e.data : {};
  const { id, type } = d;
  try {
    const fen = d.fen;
    if (typeof fen !== "string" || fen.length > 120) throw new Error("bad position");
    const opts = cleanOpts(d.opts);
    if (type === "analyse") {
      const r = analyse(parseFEN(fen), { ...opts, onDepth: (p) => self.postMessage({ id, partial: true, ...pack(p) }) });
      self.postMessage({ id, done: true, ...pack(r) });
      return;
    }
    const r = search(parseFEN(fen), { ...opts, rng: mulberryLite(opts.seed || 1) });
    self.postMessage({ id, move: r && r.move ? { from: r.move.from, to: r.move.to, promo: r.move.promo || null } : null, depth: r?.depth, nodes: r?.nodes });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
