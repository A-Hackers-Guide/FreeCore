// PGN / SAN helpers for chess: parse SAN moves, export and import PGN text. Pure logic, no DOM.
import { parseFEN, toFEN, START, legalMoves, make, san, inCheck, positionKey, sqIndex, uci, fromUci } from "./chess.js";

const PIECE_RE = /^([NBRQK])([a-h])?([1-8])?x?([a-h][1-8])$/;
const PAWN_RE = /^([a-h])(?:x([a-h][1-8])|([1-8]))(?:=?([NBRQnbrq]))?$/;

// Clean a SAN token: strip check / mate / annotation marks, "e.p.", and normalise zero-castling.
export function cleanSAN(tok) {
  return String(tok).trim().replace(/\s*e\.p\.?$/i, "").replace(/[+#!?]+$/g, "").replace(/^[0o]-[0o]-[0o]$/i, "O-O-O").replace(/^[0o]-[0o]$/i, "O-O");
}

// SAN (or UCI as a fallback) → legal move object for state s, or null if illegal / ambiguous.
export function parseSAN(s, tok, legal = legalMoves(s)) {
  const t = cleanSAN(tok);
  if (!t) return null;
  if (t === "O-O" || t === "O-O-O") return legal.find((m) => m.flag === (t === "O-O" ? "K" : "Q")) || null;
  const white = s.turn === "w";
  let m = PIECE_RE.exec(t);
  if (m) {
    const piece = white ? m[1] : m[1].toLowerCase(), to = sqIndex(m[4]);
    const fileD = m[2] ? "abcdefgh".indexOf(m[2]) : -1, rankD = m[3] ? 8 - Number(m[3]) : -1;
    const c = legal.filter((x) => x.piece === piece && x.to === to && (fileD < 0 || (x.from & 7) === fileD) && (rankD < 0 || x.from >> 3 === rankD));
    return c.length === 1 ? c[0] : null;
  }
  m = PAWN_RE.exec(t);
  if (m) {
    const pawn = white ? "P" : "p", file = "abcdefgh".indexOf(m[1]);
    const dest = m[2] ? m[2] : m[1] + m[3];
    const to = sqIndex(dest), promo = m[4] ? m[4].toUpperCase() : "";
    const c = legal.filter((x) => x.piece === pawn && x.to === to && (x.from & 7) === file && (m[2] ? (x.from & 7) !== (to & 7) : (x.from & 7) === (to & 7)) && (x.promo || "").toUpperCase() === (promo || ((to >> 3) % 7 === 0 ? "Q" : "")));
    return c.length === 1 ? c[0] : null;
  }
  if (/^[a-h][1-8][a-h][1-8][nbrq]?$/i.test(t)) return fromUci(s, t.toLowerCase(), legal);
  return null;
}

// Play a list of SAN tokens from a FEN. → { moves, sans, state, error? }
export function playSANs(tokens, fen = START) {
  const s = parseFEN(fen), moves = [], sans = [];
  for (let i = 0; i < tokens.length; i++) {
    const legal = legalMoves(s);
    const m = parseSAN(s, tokens[i], legal);
    if (!m) return { moves, sans, state: s, error: `Move ${Math.floor(i / 2) + 1}${i % 2 ? "…" : "."} "${tokens[i]}" is not legal here` };
    sans.push(san(s, m, legal));
    make(s, m);
    moves.push(m);
  }
  return { moves, sans, state: s };
}

const tagEscape = (v) => String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const pgnDate = (d = new Date()) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;

// Build PGN text. opts: { moves: [move objects] | sans: [strings], fen (start), headers: {}, result }
export function toPGN({ moves, sans, fen = START, headers = {}, result = "*" } = {}) {
  const s = parseFEN(fen);
  const list = [];
  if (moves) for (const m of moves) { const legal = legalMoves(s); const real = legal.find((x) => x.from === m.from && x.to === m.to && (x.promo || "").toUpperCase() === (m.promo || "").toUpperCase()); if (!real) break; list.push(san(s, real, legal)); make(s, real); }
  else if (sans) list.push(...playSANs(sans, fen).sans);
  const h = { Event: "Casual game", Site: "FreeGames", Date: pgnDate(), Round: "-", White: "White", Black: "Black", Result: result, ...headers };
  h.Result = result;
  if (fen !== START) { h.SetUp = "1"; h.FEN = fen; }
  const order = ["Event", "Site", "Date", "Round", "White", "Black", "Result"];
  const keys = [...order, ...Object.keys(h).filter((k) => !order.includes(k))];
  const head = keys.filter((k) => h[k] != null && h[k] !== "").map((k) => `[${k} "${tagEscape(h[k])}"]`).join("\n");
  const s0 = parseFEN(fen);
  let n = s0.full, white = s0.turn === "w";
  const toks = [];
  list.forEach((x, i) => {
    if (white) toks.push(n + ".");
    else if (i === 0) toks.push(n + "...");
    toks.push(x);
    if (!white) n++;
    white = !white;
  });
  toks.push(result);
  // wrap movetext at 80 columns
  const lines = [];
  let line = "";
  for (const t of toks) { if (line && line.length + 1 + t.length > 80) { lines.push(line); line = t; } else line = line ? line + " " + t : t; }
  if (line) lines.push(line);
  return head + "\n\n" + lines.join("\n") + "\n";
}

// Parse PGN text (first game). Comments {…} / ;…, variations (…), NAGs and move numbers are skipped.
// → { headers, fen, moves, sans, result, error? }
export function parsePGN(text) {
  const src = String(text || "").replace(/\r/g, "");
  const headers = {};
  const tagRe = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]/g;
  let lastTagEnd = 0, mt;
  while ((mt = tagRe.exec(src))) { headers[mt[1]] = mt[2].replace(/\\(.)/g, "$1"); lastTagEnd = tagRe.lastIndex; }
  let body = src.slice(lastTagEnd);
  // strip comments and variations (variations may nest)
  let out = "", depth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "{") { const j = body.indexOf("}", i); i = j < 0 ? body.length : j; out += " "; continue; }
    if (ch === ";") { const j = body.indexOf("\n", i); i = j < 0 ? body.length : j; out += " "; continue; }
    if (ch === "(") { depth++; continue; }
    if (ch === ")") { depth = Math.max(0, depth - 1); out += " "; continue; }
    if (depth === 0) out += ch;
  }
  body = out.replace(/\$\d+/g, " ").replace(/(\d+)\.(\.\.)?/g, " ").replace(/…/g, " ");
  let result = headers.Result || "*";
  const tokens = [];
  for (const tok of body.split(/\s+/)) {
    if (!tok) continue;
    if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(tok)) { result = tok === "½-½" ? "1/2-1/2" : tok; break; }
    if (/^[!?]+$/.test(tok) || /^\.+$/.test(tok)) continue;
    tokens.push(tok);
  }
  let fen = START;
  if (headers.FEN) { try { parseFEN(headers.FEN); fen = headers.FEN.trim(); } catch { return { headers, fen, moves: [], sans: [], result, error: "The FEN tag is not valid" }; } }
  if (!tokens.length && !headers.FEN) return { headers, fen, moves: [], sans: [], result, error: "No moves found" };
  const r = playSANs(tokens, fen);
  return { headers, fen, moves: r.moves, sans: r.sans, result, error: r.error };
}

// Is this a well-formed, playable FEN? (both kings, side not to move not in check)
export function validFEN(fen) {
  try {
    const s = parseFEN(fen);
    if (s.board.filter((p) => p === "K").length !== 1 || s.board.filter((p) => p === "k").length !== 1) return false;
    if (!/^[wb]$/.test(s.turn)) return false;
    for (let c = 0; c < 8; c++) if (/[Pp]/.test(s.board[c]) || /[Pp]/.test(s.board[56 + c])) return false;
    // the side that just moved must not be in check
    return !inCheck(s, s.turn === "w" ? "b" : "w");
  } catch { return false; }
}

export { uci, fromUci, toFEN, positionKey };
