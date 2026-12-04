// Chess AI in a module worker so the board stays smooth while the computer thinks.
// in: { id, fen, opts: { depth, time, random, seed } }  out: { id, move: {from,to,promo}|null, depth, nodes }
import { parseFEN, search, mulberryLite } from "./chess.js";

self.onmessage = (e) => {
  const { id, fen, opts } = e.data;
  try {
    const r = search(parseFEN(fen), { ...opts, rng: mulberryLite(opts.seed || 1) });
    self.postMessage({ id, move: r && r.move ? { from: r.move.from, to: r.move.to, promo: r.move.promo || null } : null, depth: r?.depth, nodes: r?.nodes });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
