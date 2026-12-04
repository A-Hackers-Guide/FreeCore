// "Play together in a chat": FreeGames' turn-based two-player games over
// FreeMessenger (core/messenger.js startGameSync / joinGameSync, app "games").
// Pure: no DOM, no network, no storage of its own (tests/together.test.mjs and
// tools/test-games-sync.test.mjs import it). lib/together-ui.js draws it.
//
//   RULES[id]   one adapter per game over its existing logic module:
//               init(), turn(s) -> 0 | 1 (0 = the side that moves first),
//               moves(s) -> ["3", "27", "41.32", ...] (compact move codes),
//               play(s, mv) -> next state | null (illegal), result(s) ->
//               null | { winner: 0 | 1 | null (draw), text }, encode(s) /
//               decode(str) (the position, strict), label(mv, s).
//   Match       one match between this tab and the friend: round (rematch
//               number), n (moves played), who moves first, resign, rematch,
//               and what to send / do for every message from the other side.
//   saveTogether / loadTogether   the session in sessionStorage (this tab only).
//
// Protocol (validated first by core validateGame):
//   move  { r, n, mv, h }   n = moves played before it, h = hash after it. Both
//                           players send their own moves (host true / false).
//   state { r, n, st, h, first, resigned? }  host only: the whole position
//                           (after a join, a sync request, a rejected move or a
//                           new round). The host is the referee.
//   sync  { r, n, h }       guest only: "send me the position".
//   ctl   { r, act }        resign | rematch | accept | decline.
//   hello                   every 5 s also carries { r, n, h, first }: a side
//                           that is behind asks for the position, and a move the
//                           other side never got is sent again.
import * as C4 from "../logic/connect4.js";
import * as RV from "../logic/reversi.js";
import * as CK from "../logic/checkers.js";
import * as MC from "../logic/mancala.js";

export const TOGETHER_GAMES = Object.freeze(["fourup", "flipside", "checkers", "mancala"]);
export const SIDES = Object.freeze(["host", "guest"]);
export const STORE_KEY = "freegames.together";
export const TOGETHER_LIMITS = Object.freeze({ moveNo: 9999, round: 999, syncGapMs: 2000, resendMs: 2500, storeMaxMs: 12 * 3600e3, storeRaw: 4096 });
const SID_RE = /^[A-Za-z0-9_-]{16,32}$/;
const FROM_RE = /^[A-Za-z0-9_-]{8,32}$/;
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const other = (role) => (role === "host" ? "guest" : "host");

// FNV-1a, 32 bits, as 8 hex digits: enough to notice two boards differ.
export function hash32(str) {
  let x = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
  return x.toString(16).padStart(8, "0");
}
const sq = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3)); // board square name, row 0 at the top

/* ---------------------------------------------------------------- rules */

const fourup = {
  id: "fourup", name: "Four Up", sideNames: ["Violet", "Teal"],
  init: () => ({ board: C4.newBoard(), turn: 0 }),
  turn: (s) => s.turn,
  moves: (s) => (fourup.result(s) ? [] : C4.legal(s.board).map(String)),
  play(s, mv) {
    if (typeof mv !== "string" || fourup.result(s) || !/^[0-6]$/.test(mv)) return null;
    const c = Number(mv);
    if (!C4.canDrop(s.board, c)) return null;
    const board = C4.clone(s.board);
    C4.drop(board, c, s.turn + 1);
    return { board, turn: 1 - s.turn };
  },
  result(s) {
    const w = C4.winner(s.board);
    if (!w) return null;
    return w.draw ? { winner: null, text: "The board is full" } : { winner: w.player - 1, text: "Four in a row", cells: w.cells };
  },
  encode: (s) => s.board.map((col) => col.join("")).join("") + ":" + s.turn,
  decode(str) {
    if (typeof str !== "string" || !/^[012]{42}:[01]$/.test(str)) return null;
    const board = [];
    let a = 0, b = 0;
    for (let c = 0; c < C4.COLS; c++) {
      const col = Array.from(str.slice(c * C4.ROWS, (c + 1) * C4.ROWS), Number);
      if (col.some((v, r) => v && r > 0 && !col[r - 1])) return null; // tokens fall to the bottom
      for (const v of col) { if (v === 1) a++; else if (v === 2) b++; }
      board.push(col);
    }
    const turn = Number(str[43]);
    if (!(a === b && turn === 0) && !(a === b + 1 && turn === 1)) return null;
    return { board, turn };
  },
  label: (mv) => "column " + (Number(mv) + 1),
};

const flipside = {
  id: "flipside", name: "Flipside", sideNames: ["Dark", "Light"],
  init: () => ({ board: RV.newBoard(), turn: 0 }),
  turn: (s) => s.turn,
  moves: (s) => (flipside.result(s) ? [] : RV.legalMoves(s.board, s.turn + 1).map(String)),
  play(s, mv) {
    if (typeof mv !== "string" || flipside.result(s) || !/^(?:0|[1-9][0-9]?)$/.test(mv) || Number(mv) > 63) return null;
    const board = RV.applyMove(s.board, s.turn + 1, Number(mv));
    if (!board) return null;
    const nt = RV.nextTurn(board, s.turn + 1);
    return { board, turn: nt.over ? 1 - s.turn : nt.turn - 1 }; // a side with no move passes
  },
  result(s) {
    if (RV.legalMoves(s.board, 1).length || RV.legalMoves(s.board, 2).length) return null;
    const [d, l] = RV.count(s.board);
    return { winner: d > l ? 0 : l > d ? 1 : null, text: `${d}–${l}` };
  },
  encode: (s) => s.board.join("") + ":" + s.turn,
  decode(str) {
    if (typeof str !== "string" || !/^[012]{64}:[01]$/.test(str)) return null;
    const board = Array.from(str.slice(0, 64), Number), turn = Number(str[65]);
    if (board.filter(Boolean).length < 4) return null;
    const s = { board, turn };
    // The side to move must have a move, unless the game is over.
    if (!flipside.result(s) && !RV.legalMoves(board, turn + 1).length) return null;
    return s;
  },
  label: (mv) => sq(Number(mv)),
};

const checkers = {
  id: "checkers", name: "Checkers", sideNames: ["Red", "White"],
  init: () => ({ board: CK.newBoard(), turn: 0, quiet: 0 }),
  turn: (s) => s.turn,
  game: (s) => ({ board: s.board, turn: s.turn + 1, quiet: s.quiet }),
  moves: (s) => (checkers.result(s) ? [] : CK.legalMoves(s.board, s.turn + 1).map((m) => m.path.join("."))),
  play(s, mv) {
    if (typeof mv !== "string" || checkers.result(s) || !/^(?:0|[1-9][0-9]?)(?:\.(?:0|[1-9][0-9]?)){1,12}$/.test(mv)) return null;
    const path = mv.split(".").map(Number);
    if (path.some((x) => x > 63)) return null;
    const m = CK.legalMoves(s.board, s.turn + 1).find((x) => CK.sameMove(x, { path }));
    if (!m) return null;
    const g = CK.play(checkers.game(s), m);
    return { board: g.board, turn: g.turn - 1, quiet: g.quiet };
  },
  result(s) {
    const st = CK.status(checkers.game(s));
    if (!st.over) return null;
    return { winner: st.winner ? st.winner - 1 : null, text: st.reason };
  },
  encode: (s) => s.board.join("") + ":" + s.turn + ":" + s.quiet,
  decode(str) {
    if (typeof str !== "string" || !/^[0-4]{64}:[01]:(?:0|[1-9][0-9]?)$/.test(str)) return null;
    const board = Array.from(str.slice(0, 64), Number);
    const [, t, q] = str.split(":");
    const turn = Number(t), quiet = Number(q);
    if (quiet > CK.DRAW_PLIES) return null;
    const n = [0, 0];
    for (let i = 0; i < 64; i++) {
      const v = board[i];
      if (!v) continue;
      const r = i >> 3, c = i & 7;
      if ((r + c) % 2 === 0) return null;               // only the dark squares
      if ((v === 1 && r === 0) || (v === 2 && r === 7)) return null; // a man there is a king
      n[CK.owner(v) - 1]++;
    }
    if (n[0] > 12 || n[1] > 12) return null;
    return { board, turn, quiet };
  },
  label: (mv) => mv.split(".").map((x) => sq(Number(x))).join("–"),
};

const mancala = {
  id: "mancala", name: "Mancala", sideNames: ["South", "North"],
  init: () => ({ board: MC.newBoard(4), turn: 0 }),
  turn: (s) => s.turn,
  moves: (s) => (mancala.result(s) ? [] : MC.legal(s.board, s.turn).map(String)),
  play(s, mv) {
    if (typeof mv !== "string" || mancala.result(s) || !/^(?:0|[1-9][0-9]?)$/.test(mv)) return null;
    const pit = Number(mv);
    if (!MC.legal(s.board, s.turn).includes(pit)) return null;
    const r = MC.sow(s.board, s.turn, pit);
    return r ? { board: r.board, turn: r.next } : null;
  },
  result(s) {
    if (!MC.isOver(s.board)) return null;
    const w = MC.winner(s.board);
    return { winner: w < 0 ? null : w, text: `${s.board[6]}–${s.board[13]}` };
  },
  encode: (s) => s.board.join(".") + ":" + s.turn,
  decode(str) {
    if (typeof str !== "string" || !/^(?:0|[1-9][0-9]?)(?:\.(?:0|[1-9][0-9]?)){13}:[01]$/.test(str)) return null;
    const [b, t] = str.split(":");
    const board = b.split(".").map(Number);
    if (board.reduce((a, v) => a + v, 0) !== 48) return null; // 6 pits × 4 seeds × 2
    return { board, turn: Number(t) };
  },
  label: (mv) => "pit " + ((Number(mv) % 7) + 1),
};

export const RULES = Object.freeze({ fourup, flipside, checkers, mancala });
export const rulesFor = (id) => (TOGETHER_GAMES.includes(id) ? RULES[id] : null);

/* ---------------------------------------------------------------- match */

// new Match({ game, role, first, round, n, st, resigned, send, onEvent, now })
//   send(type, fields) -> bool     posts a game message (session.sendGame)
//   onEvent(kind, info)            "move" | "rejected" | "resync" | "over" |
//                                  "rematch-offer" | "rematch-sent" |
//                                  "rematch-declined" | "round" | "desync"
export class Match {
  constructor({ game, role, first = "host", round = 0, n = 0, st = null, resigned = null, send = () => false, onEvent = () => {}, now = () => Date.now() } = {}) {
    const rules = rulesFor(game);
    if (!rules) throw new Error("Match: unknown game");
    if (!SIDES.includes(role)) throw new Error("Match: role must be host or guest");
    this.game = game; this.rules = rules; this.role = role;
    this.first = SIDES.includes(first) ? first : "host";
    this.round = isInt(round, 0, TOGETHER_LIMITS.round) ? round : 0;
    this.n = 0;
    this.state = rules.init();
    if (st != null) {
      const s = rules.decode(st);
      if (!s || !isInt(n, 0, TOGETHER_LIMITS.moveNo)) throw new Error("Match: bad saved position");
      this.state = s; this.n = n;
    }
    this.resigned = SIDES.includes(resigned) ? resigned : null;
    this.send = send; this.onEvent = onEvent; this.now = now;
    this.myOffer = false; this.theirOffer = false;
    this.lastOwn = null;          // { r, n, mv, h, at }: my last move, until the other side shows it has it
    this.lastSyncAt = -Infinity;  // guest: when we last asked for the position
    this.pendingSync = false;
    this.lastResignAt = -Infinity;
  }
  /* what is true now */
  sideOf(role) { return role === this.first ? 0 : 1; }
  get mySide() { return this.sideOf(this.role); }
  get st() { return this.rules.encode(this.state); }
  get hash() { return hash32(this.st + ":" + (this.resigned || "-")); }
  get result() {
    if (this.resigned) return { winner: this.sideOf(other(this.resigned)), text: (this.resigned === this.role ? "You" : "Your friend") + " resigned", resigned: this.resigned };
    return this.rules.result(this.state);
  }
  get over() { return !!this.result; }
  get turnSide() { return this.rules.turn(this.state); }
  get myTurn() { return !this.over && this.turnSide === this.mySide; }
  // Did I win? true / false / null (a draw) / undefined (still playing).
  get iWon() { const r = this.result; return !r ? undefined : r.winner == null ? null : r.winner === this.mySide; }
  myMoves() { return this.myTurn ? this.rules.moves(this.state) : []; }
  heartbeat() { return { r: this.round, n: this.n, h: this.hash, first: this.first }; }
  snapshot() { return { game: this.game, first: this.first, round: this.round, n: this.n, st: this.st, resigned: this.resigned }; }
  _emit(kind, info = {}) { try { this.onEvent(kind, info, this); } catch {} }
  _send(type, fields) { try { return !!this.send(type, fields); } catch { return false; } }

  /* this player's actions */
  // move(mv) -> { ok: true } | { ok: false, error }. Applied here at once, then sent.
  move(mv) {
    if (this.over) return { ok: false, error: "The game is over." };
    if (!this.myTurn) return { ok: false, error: "It's your friend's turn." };
    if (this.n >= TOGETHER_LIMITS.moveNo) return { ok: false, error: "That's the move limit." };
    const next = typeof mv === "string" ? this.rules.play(this.state, mv) : null;
    if (!next) return { ok: false, error: "That move isn't allowed." };
    const before = this.n;
    this.state = next; this.n++;
    const h = this.hash;
    this.lastOwn = { r: this.round, n: before, mv, h, at: this.now() };
    this._send("move", { r: this.round, n: before, mv, h });
    this._emit("move", { mine: true, mv, side: this.mySide });
    if (this.over) this._emit("over", this.result);
    return { ok: true };
  }
  resign() {
    if (this.over) return false;
    this.resigned = this.role;
    this.lastOwn = null;
    this.lastResignAt = this.now();
    this._send("ctl", { r: this.round, act: "resign" });
    this._emit("over", this.result);
    return true;
  }
  offerRematch() {
    if (!this.over || this.round >= TOGETHER_LIMITS.round) return false;
    if (this.theirOffer) return this.acceptRematch();
    this.myOffer = true;
    this._send("ctl", { r: this.round, act: "rematch" });
    this._emit("rematch-sent");
    return true;
  }
  acceptRematch() {
    if (!this.theirOffer) return false;
    this._send("ctl", { r: this.round, act: "accept" });
    this._newRound();
    return true;
  }
  declineRematch() {
    if (!this.theirOffer) return false;
    this.theirOffer = false;
    this._send("ctl", { r: this.round, act: "decline" });
    return true;
  }
  // The next round: the other side moves first.
  _newRound() {
    this.round++;
    this.first = other(this.first);
    this.state = this.rules.init(); this.n = 0; this.resigned = null;
    this.myOffer = this.theirOffer = false; this.lastOwn = null; this.pendingSync = false;
    if (this.role === "host") this.sendState();
    this._emit("round", { round: this.round, first: this.first });
  }
  sendState() {
    if (this.role !== "host") return false;
    const f = { r: this.round, n: this.n, st: this.st, h: this.hash, first: this.first };
    if (this.resigned) f.resigned = this.resigned;
    return this._send("state", f);
  }
  requestSync(force = false) {
    if (this.role !== "guest") return false;
    const t = this.now();
    if (!force && t - this.lastSyncAt < TOGETHER_LIMITS.syncGapMs) return false;
    this.lastSyncAt = t; this.pendingSync = true;
    return this._send("sync", { r: this.round, n: this.n, h: this.hash });
  }
  // Something doesn't add up: the host sends the position, the guest asks for it.
  _resync(reason) {
    this._emit("desync", { reason });
    if (this.role === "host") this.sendState(); else this.requestSync(true);
  }

  /* the other side's messages (already through validateGame and the session) */
  receive(m) {
    if (!m || typeof m !== "object") return;
    if (m.game !== undefined && m.game !== this.game) return;
    const theirs = m.host ? "host" : "guest";
    if (theirs === this.role) return;
    switch (m.type) {
      case "join": if (this.role === "host") this.sendState(); break;
      case "sync": if (this.role === "host") this.sendState(); break;
      case "state": if (this.role === "guest") this._takeState(m); break;
      case "hello": this._compare(m); break;
      case "move": this._theirMove(m, theirs); break;
      case "ctl": this._ctl(m, theirs); break;
      default: break;
    }
  }
  _theirMove(m, theirs) {
    if (typeof m.mv !== "string" || !isInt(m.r, 0, TOGETHER_LIMITS.round) || !isInt(m.n, 0, TOGETHER_LIMITS.moveNo)) return;
    if (m.r !== this.round) { if (m.r > this.round) this._resync("round"); return; }
    if (m.n < this.n) return;                         // we have it already (sent again)
    if (m.n > this.n) { this._resync("missed a move"); return; }
    const side = this.sideOf(theirs);
    let why = "";
    if (this.over) why = "the game is over";
    else if (this.turnSide !== side) why = "it wasn't their turn";
    const next = why ? null : this.rules.play(this.state, m.mv);
    if (!next) {
      this._emit("rejected", { mv: m.mv, reason: why || "that move isn't allowed" });
      this._resync("rejected");
      return;
    }
    this.state = next; this.n++;
    if (this.lastOwn && (this.lastOwn.r !== this.round || this.lastOwn.n < m.n)) this.lastOwn = null; // they had mine
    this._emit("move", { mine: false, mv: m.mv, side });
    if (m.h && m.h !== this.hash) { this._resync("hash"); return; }
    if (this.over) this._emit("over", this.result);
  }
  _takeState(m) {
    if (!isInt(m.r, 0, TOGETHER_LIMITS.round) || !isInt(m.n, 0, TOGETHER_LIMITS.moveNo) || !SIDES.includes(m.first)) return;
    if (m.r < this.round) return; // the host is the referee: any position of this round or a newer one wins
    const s = this.rules.decode(m.st);
    if (!s || this.rules.encode(s) !== m.st) return;
    const resigned = SIDES.includes(m.resigned) ? m.resigned : null;
    if (hash32(m.st + ":" + (resigned || "-")) !== m.h) return;
    const same = m.r === this.round && m.n === this.n && m.h === this.hash && m.first === this.first;
    const newRound = m.r !== this.round;
    const undone = !newRound && !!this.lastOwn && this.lastOwn.r === m.r && this.lastOwn.n >= m.n; // my last move isn't in it
    this.round = m.r; this.first = m.first; this.state = s; this.n = m.n; this.resigned = resigned;
    this.pendingSync = false;
    if (newRound) this.myOffer = this.theirOffer = false;
    this.lastOwn = null; // it's in this position, or the host turned it down
    if (!same) this._emit("resync", { round: this.round, n: this.n, undone });
    if (this.over && !same) this._emit("over", this.result);
  }
  _compare(m) {
    if (!isInt(m.r, 0, TOGETHER_LIMITS.round) || !isInt(m.n, 0, TOGETHER_LIMITS.moveNo)) return;
    const t = this.now();
    // My last move never arrived: send it again (same move number, so it's applied once).
    const lo = this.lastOwn;
    if (lo && m.r === lo.r && m.n === lo.n && t - lo.at >= TOGETHER_LIMITS.resendMs) {
      lo.at = t;
      this._send("move", { r: lo.r, n: lo.n, mv: lo.mv, h: lo.h });
      return;
    }
    // I resigned and they haven't heard: say it again.
    if (this.resigned === this.role && m.r === this.round && m.h !== this.hash && t - this.lastResignAt >= TOGETHER_LIMITS.resendMs) {
      this.lastResignAt = t;
      this._send("ctl", { r: this.round, act: "resign" });
      return;
    }
    if (this.role !== "guest") return;
    const behind = m.r > this.round || (m.r === this.round && (m.n > this.n || (m.n === this.n && m.h && m.h !== this.hash)));
    if (behind) this.requestSync();
  }
  _ctl(m, theirs) {
    if (m.r !== this.round) return;
    if (m.act === "resign") {
      if (this.over) return;
      this.resigned = theirs; this.lastOwn = null;
      this._emit("over", this.result);
    } else if (m.act === "rematch") {
      if (!this.over) return;
      if (this.myOffer) { this._newRound(); return; } // both asked at once: that's a yes
      this.theirOffer = true;
      this._emit("rematch-offer");
    } else if (m.act === "accept") {
      if (this.myOffer) this._newRound();
    } else if (m.act === "decline") {
      if (this.myOffer) { this.myOffer = false; this._emit("rematch-declined"); }
    }
  }
}

/* ---------------------------------------------------------- session glue */

// playTogether(session, match) -> off(). Wires a core game session to a match:
// moves go out with session.sendGame, everything from the friend goes to
// match.receive, and the 5 s hello carries { r, n, h, first }.
export function playTogether(session, match) {
  match.send = (type, fields) => session.sendGame(type, fields);
  session.helloExtra = () => match.heartbeat();
  return session.on((m) => match.receive(m));
}

/* ---------------------------------------------------------- persistence */

// One game per tab, in sessionStorage: { v, sid, role, from, peerFrom, at, ...match.snapshot() }.
// Nothing about the friend but their random per-tab id; gone when the tab closes.
export function saveTogether(storage, session, match, now = Date.now()) {
  if (!storage || !session || !match) return false;
  const rec = { v: 1, sid: session.id, role: session.role, from: session.from, peerFrom: session.peerFrom || "", at: now, ...match.snapshot() };
  try { storage.setItem(STORE_KEY, JSON.stringify(rec)); return true; } catch { return false; }
}
export function clearTogether(storage) { try { storage && storage.removeItem(STORE_KEY); } catch {} }
// -> a clean record or null (anything odd, too old or too big: null).
export function loadTogether(storage, now = Date.now()) {
  let raw = null;
  try { raw = storage ? storage.getItem(STORE_KEY) : null; } catch { return null; }
  if (typeof raw !== "string" || raw.length > TOGETHER_LIMITS.storeRaw) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o) || o.v !== 1) return null;
  const own = (k) => Object.prototype.hasOwnProperty.call(o, k);
  for (const k of Object.keys(o)) if (!["v", "sid", "role", "from", "peerFrom", "at", "game", "first", "round", "n", "st", "resigned"].includes(k)) return null;
  if (!own("sid") || typeof o.sid !== "string" || !SID_RE.test(o.sid)) return null;
  if (!SIDES.includes(o.role) || !SIDES.includes(o.first) || !TOGETHER_GAMES.includes(o.game)) return null;
  if (typeof o.from !== "string" || !FROM_RE.test(o.from)) return null;
  if (o.peerFrom !== "" && (typeof o.peerFrom !== "string" || !FROM_RE.test(o.peerFrom))) return null;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || now - o.at > TOGETHER_LIMITS.storeMaxMs || o.at - now > 60e3) return null;
  if (!isInt(o.round, 0, TOGETHER_LIMITS.round) || !isInt(o.n, 0, TOGETHER_LIMITS.moveNo)) return null;
  if (o.resigned !== null && !SIDES.includes(o.resigned)) return null;
  const s = RULES[o.game].decode(o.st);
  if (!s || RULES[o.game].encode(s) !== o.st) return null;
  return { sid: o.sid, role: o.role, from: o.from, peerFrom: o.peerFrom, at: o.at, game: o.game, first: o.first, round: o.round, n: o.n, st: o.st, resigned: o.resigned };
}
