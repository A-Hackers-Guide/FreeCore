// Chess engine in a module worker so the board stays smooth while the computer thinks.
// Move request (unchanged): { id, fen, opts: { depth, time, random, seed } } → { id, move: {from,to,promo}|null, depth, nodes }
// Analysis:  { id, type: "analyse", fen, opts: { depth, time, multi } }
//   → progress { id, partial: true, depth, lines: [{ uci, score, mate, pv: [uci] }] } after each depth, then the same with done: true.
import { parseFEN, search, analyse, mulberryLite, uci, mateIn } from "./chess.js";

const pack = (r) => ({ depth: r.depth, nodes: r.nodes, lines: r.lines.map((l) => ({ uci: uci(l.move), score: l.score, mate: mateIn(l.score), pv: l.pv.slice(0, 10).map(uci) })) });

self.onmessage = (e) => {
  const { id, fen, opts = {}, type } = e.data;
  try {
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
