// "Play with someone in a chat": the FreeGames screens for lib/together.js.
//   startTogether(meta)        host: who moves first? -> session + invite card -> the board
//   togetherPage(meta, query)  #/together/<id>?sync=<sid>&first=<host|guest>: the board, or
//                              (a friend's card) "Join" first; nothing is joined before that
//   resumeTogether()           at start-up: a game of this tab survives a reload (sessionStorage)
// One game per tab. The status bar ("Playing Four Up with a chat · Resign · End") stays on
// screen while the game runs, wherever you are in FreeGames.
import { h, toast, dialog, icon } from "../../core/core.js";
import { startGameSync, joinGameSync, resumeGameSync, syncBar, isPicking, returnCard, shareCard } from "../../core/messenger.js";
import { RULES, Match, playTogether, saveTogether, loadTogether, clearTogether, TOGETHER_GAMES } from "./together.js";
import { togetherCard } from "./cards.js";

const SID_RE = /^[A-Za-z0-9_-]{16,32}$/;
const store = () => { try { return sessionStorage; } catch { return null; } };
const ico = (n) => h("span", { html: icon(n), style: "display:contents" });
let active = null; // { session, match, meta, bar, offs: [], note, redraw }
const endedSids = new Set(); // games ended in this tab (their page says so instead of "Join")

export const canPlayTogether = (meta) => !!meta && TOGETHER_GAMES.includes(meta.id);
export const activeTogether = () => (active && !active.session.ended ? active : null);
const routeOf = (a) => `#/together/${a.meta.id}?sync=${a.session.id}`;

/* ------------------------------------------------------------ sessions */

function bind(session, match, meta) {
  if (active) stopLocal();
  const a = { session, match, meta, bar: null, offs: [], note: "", redraw: () => {} };
  active = a;
  const save = () => { if (active === a && !session.ended) saveTogether(store(), session, match); };
  match.onEvent = (kind, info) => {
    const R = match.rules;
    if (kind === "rejected") a.note = `Your friend's move (${R.label(info.mv, match.state)}) was refused: ${info.reason}. Getting the board again…`;
    else if (kind === "desync") { if (!a.note) a.note = "The boards didn't match. Getting the host's board…"; }
    else if (kind === "resync") a.note = info.undone ? "Your last move didn't reach your friend, so it was taken back. Please play again." : a.note ? "Board updated: you're both on the same board again." : "";
    else if (kind === "move") { a.note = ""; announce(a, info.mine ? `You played ${R.label(info.mv)}` : `Your friend played ${R.label(info.mv)}`); }
    else if (kind === "over") announce(a, overText(match));
    else if (kind === "rematch-offer") announce(a, "Your friend wants a rematch");
    else if (kind === "rematch-declined") a.note = "Your friend said no to a rematch.";
    else if (kind === "round") { a.note = ""; toast(`New game: ${match.first === match.role ? "you move" : "your friend moves"} first.`); }
    save();
    redraw(a);
  };
  a.offs.push(playTogether(session, match));
  a.offs.push(session.onStatus((s) => {
    if (s === "ended") {
      if (active !== a) return;
      const quiet = session.hidden; // a reload: the next page picks it up again
      cleanup(a);
      if (!quiet) { endedSids.add(session.id); clearTogether(store()); toast("The game has ended."); }
      redrawPage();
      return;
    }
    save();
    redraw(a);
  }, { now: false }));
  const bar = syncBar(session, { what: "play " + meta.name, endLabel: "End", text: (s) => barText(a, s) });
  if (bar) {
    bar.classList.add("fg-tg-bar");
    const resign = h("button.btn.ghost.sm.fg-tg-resign", { type: "button", onclick: () => doResign(a) }, "Resign");
    const show = h("a.btn.ghost.sm.fg-tg-show", { href: routeOf(a) }, "Board");
    const endBtn = bar.lastChild; // syncBar's End stays last
    endBtn.remove();
    bar.append(show, resign, endBtn);
    a.bar = bar;
    a.resignBtn = resign; a.showBtn = show;
    document.body.append(bar);
  }
  save();
  redraw(a);
  return a;
}
function cleanup(a) {
  for (const f of a.offs) try { f(); } catch {}
  a.offs = [];
  if (a.bar) a.bar.remove();
  if (active === a) active = null;
}
// Close this tab's side without telling anyone (another game is starting here).
function stopLocal() { const a = active; if (!a) return; cleanup(a); a.session.end(); clearTogether(store()); }
export function endTogether() { const a = activeTogether(); if (a) a.session.end(); }

function barText(a, s) {
  const { match: m, meta } = a;
  const head = `Playing ${meta.name} with a chat`;
  if (s === "live") return `${head} · ${m.over ? overText(m) : m.pendingSync ? "getting the board…" : m.myTurn ? "your turn" : "friend's turn"}`;
  if (s === "waiting") return a.session.role === "host" && !a.session.peerFrom ? `${head} · waiting for your friend to join (keep the chat open in FreeMessenger)` : `${head} · waiting for your friend… keep the chat open in FreeMessenger`;
  if (s === "lost") return `${head} · waiting for your opponent to come back…`;
  if (s === "connecting") return `${head} · looking for FreeMessenger…`;
  return null; // no-messenger: "Open FreeMessenger to …" with its button
}
function overText(m) {
  const r = m.result;
  if (!r) return "";
  const why = r.text ? ` (${r.text})` : "";
  return r.winner == null ? `It's a draw${why}` : r.winner === m.mySide ? `You win!${why}` : `Your friend wins${why}`;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function announce(a, text) { if (a.live) a.live.textContent = text; }

// Host: start a game and send the invite card.
export async function startTogether(meta) {
  if (!canPlayTogether(meta)) return null;
  const cur = activeTogether();
  if (cur) {
    const go = await dialog({ title: "You're already playing in a chat", body: `${cur.meta.name} with a chat is still on. End it and start a new game?`,
      actions: [{ label: "Keep playing", value: "keep" }, { label: "End it", value: "end", danger: true }] });
    if (go !== "end") { if (go === "keep") location.hash = routeOf(cur); return null; }
    cur.session.end();
  }
  let closer = null;
  const pick = (first, label, primary) => h("button.btn" + (primary ? ".primary" : ""), { type: "button", dataset: { first }, onclick: () => closer && closer(first) }, label);
  const first = await dialog({
    title: `Play ${meta.name} in a chat`,
    body: h("div.stack.fg-tg-start",
      h("p", "Send an invite to a chat. When your friend taps Join, you play the same game, each on your own device, taking turns."),
      h("div.row.wrap", { role: "group", "aria-label": "Who moves first" }, pick("host", "I move first", true), pick("guest", "My friend moves first")),
      h("p.muted.small", "Only while this tab and the chat in FreeMessenger stay open. Moves pass through the chat without being saved there; nothing else is shared.")),
    actions: [{ label: "Cancel" }],
    onOpen: (_b, close) => { closer = close; },
  });
  if (first !== "host" && first !== "guest") return null;
  const session = startGameSync({ game: meta.id });
  const card = togetherCard(meta, { sid: session.id, first });
  if (!card) { session.end(); toast("Couldn't make the invite card."); return null; }
  const a = bind(session, new Match({ game: meta.id, role: "host", first }), meta);
  // In pick mode the card goes back to the chat that opened FreeGames, and this tab stays to play.
  if (isPicking()) { if (!returnCard(card, { stay: true })) { a.session.end(); toast("Couldn't hand this back to FreeMessenger."); return null; } }
  else shareCard(card);
  location.hash = routeOf(a);
  return a;
}

// At start-up: this tab's game, if a reload interrupted one.
export function resumeTogether(metaById) {
  if (activeTogether()) return activeTogether();
  const rec = loadTogether(store());
  const meta = rec && metaById(rec.game);
  if (!rec || !meta) { if (!rec) clearTogether(store()); return null; }
  const session = resumeGameSync(rec);
  if (!session) return null;
  let match;
  try { match = new Match({ game: rec.game, role: rec.role, first: rec.first, round: rec.round, n: rec.n, st: rec.st, resigned: rec.resigned }); }
  catch { session.end({ remote: true }); clearTogether(store()); return null; }
  const a = bind(session, match, meta);
  if (rec.role === "host") match.sendState(); // the friend may have missed something while we were away
  return a;
}
// After a back / forward cache restore the page is back but its session was closed.
addEventListener("pageshow", (e) => { if (e.persisted && !activeTogether() && resumeHook) resumeHook(); });
let resumeHook = null;
addEventListener("hashchange", () => { const a = activeTogether(); if (a) redraw(a); });
export function onResume(fn) { resumeHook = fn; }

/* ------------------------------------------------------------ the page */

let pageEl = null, pageArgs = null;
const connected = (el) => (typeof el.isConnected === "boolean" ? el.isConnected : document.body.contains(el));
function redrawPage() { if (pageEl && connected(pageEl) && pageArgs) { pageEl.replaceChildren(); fillPage(pageEl, ...pageArgs); } }
function redraw(a) {
  if (a.bar) { const here = location.hash.startsWith("#/together/"); a.showBtn.hidden = here; a.resignBtn.hidden = a.match.over; }
  a.redraw();
}

export function togetherPage(meta, q = {}) {
  pageArgs = [meta, q];
  pageEl = h("div.page.fg-tg", { dataset: { game: meta.id }, style: { "--c": meta.color } });
  return fillPage(pageEl, meta, q);
}
function fillPage(page, meta, q) {
  const sid = typeof q.sync === "string" && SID_RE.test(q.sync) ? q.sync : "";
  const first = q.first === "guest" ? "guest" : "host";
  if (!canPlayTogether(meta) || !sid) {
    page.append(h("div.empty", h("h3", "This invite doesn't work"), h("p", "The link is incomplete or this game can't be played in a chat."), h("a.btn.primary", { href: "#/game/" + meta.id }, "Back")));
    return page;
  }
  let a = activeTogether();
  if (!a || a.session.id !== sid) {
    const rec = loadTogether(store());
    if (rec && rec.sid === sid && rec.game === meta.id && !a) a = resumeTogether(() => meta);
  }
  if (a && a.session.id === sid) { renderBoard(page, a); return page; }
  if (endedSids.has(sid)) {
    page.append(h("div.empty", h("h3", "This game has ended"), h("p", `Thanks for playing ${meta.name}!`),
      h("div.row.wrap", h("a.btn.primary", { href: "#/game/" + meta.id }, "Back to " + meta.name), h("button.btn", { type: "button", onclick: () => startTogether(meta) }, ico("chat"), "Play again in a chat"))));
    return page;
  }
  // A friend's invite: ask first.
  page.append(h("div.card.fg-tg-join",
    h("h1", `Play ${meta.name} with your friend?`),
    h("p", `Your friend invited you from a chat. You'd play the same game live, each on your own device, taking turns. ${first === "guest" ? "You move first." : "Your friend moves first."}`),
    h("p.muted.small", "Moves pass through that chat in FreeMessenger while it's open there, without being saved. Nothing else about you is shared, and the game is forgotten when you close this tab."),
    a ? h("p.small", `This ends your other game (${a.meta.name}).`) : null,
    h("div.row.wrap",
      h("button.btn.primary.fg-tg-joinbtn", { type: "button", onclick: () => {
        if (activeTogether()) activeTogether().session.end();
        const session = joinGameSync(sid, { game: meta.id });
        if (!session) { toast("This invite doesn't work."); return; }
        bind(session, new Match({ game: meta.id, role: "guest", first }), meta);
        redrawPage();
      } }, ico("play"), "Join"),
      h("a.btn.ghost", { href: "#/game/" + meta.id }, "Not now"))));
  return page;
}

function renderBoard(page, a) {
  const { match: m, meta, session } = a;
  const status = h("p.fg-tg-status", { role: "status" });
  const note = h("p.small.fg-tg-note");
  const board = h("div.fg-tg-board.fg-tg-" + meta.id);
  const actions = h("div.row.wrap.fg-tg-actions");
  a.live = h("p.sr-only", { "aria-live": "polite" });
  const sides = h("div.row.fg-tg-sides");
  page.append(h("div.page-head", h("h1", meta.name), h("span.badge", "Live in a chat")), sides, status, board, note, actions, a.live);
  let sel = []; // checkers: the squares picked so far
  const canMove = () => session.status === "live" && !m.pendingSync && m.myTurn;
  const tryMove = (mv) => {
    if (!canMove()) return;
    const r = m.move(mv);
    if (!r.ok) toast(r.error);
    sel = [];
  };
  a.redraw = () => {
    if (page.dataset.drawn && (!connected(page) || !page.contains(board))) return;
    page.dataset.drawn = "1";
    const mine = m.mySide, nm = RULES[meta.id].sideNames;
    sides.replaceChildren(
      h("span.fg-tg-side.s" + mine, h("i"), `You · ${nm[mine]}`),
      h("span.fg-tg-side.s" + (1 - mine), h("i"), `Friend · ${nm[1 - mine]}`),
      h("span.muted.small", `Game ${m.round + 1} · move ${m.n + 1}`));
    const st = session.status;
    status.textContent = m.over ? overText(m) : st !== "live" ? cap((barText(a, st) || "Open FreeMessenger to play").replace(/^Playing [^·]+· /, "")) : m.pendingSync ? "Getting the board from your friend…" : m.myTurn ? "Your turn" : "Your friend's turn";
    status.dataset.turn = st === "live" && m.myTurn ? "me" : "them";
    note.textContent = a.note || "";
    drawBoard(board, a, canMove(), sel, (x) => { sel = x; a.redraw(); }, tryMove);
    const acts = [];
    if (!m.over) acts.push(h("button.btn.ghost", { type: "button", onclick: () => doResign(a) }, ico("flag"), "Resign"));
    else if (m.theirOffer) acts.push(h("p.fg-tg-offer", "Your friend wants a rematch."),
      h("button.btn.primary", { type: "button", onclick: () => m.acceptRematch() }, ico("play"), "Rematch"),
      h("button.btn.ghost", { type: "button", onclick: () => { m.declineRematch(); a.redraw(); } }, "No thanks"));
    else if (m.myOffer) acts.push(h("p.muted", "Asked for a rematch… waiting for your friend."));
    else acts.push(h("button.btn.primary.fg-tg-rematch", { type: "button", onclick: () => m.offerRematch() }, ico("play"), "Rematch"));
    acts.push(h("button.btn.ghost", { type: "button", onclick: () => session.end() }, ico("close"), "End"));
    actions.replaceChildren(...acts);
  };
  a.redraw();
}
async function doResign(a) {
  if (a.match.over) return;
  const ok = await dialog({ title: "Resign this game?", body: "Your friend wins this game. You can still ask for a rematch.", actions: [{ label: "Keep playing" }, { label: "Resign", value: true, danger: true }] });
  if (ok && activeTogether() === a) a.match.resign();
}

/* ------------------------------------------------------------ boards */

function drawBoard(el, a, enabled, sel, setSel, play) {
  const { match: m, meta } = a;
  const legal = new Set(enabled ? m.myMoves() : []);
  const s = m.state;
  const cell = (cls, label, onclick, kids = []) => h("button.fg-tg-cell" + cls, { type: "button", "aria-label": label, disabled: !onclick, onclick }, kids);
  const disc = (v) => (v ? h("i.fg-tg-disc.s" + (v - 1)) : null);
  if (meta.id === "fourup") {
    const cols = [];
    for (let c = 0; c < 7; c++) {
      const ok = legal.has(String(c));
      const cells = [];
      for (let r = 5; r >= 0; r--) cells.push(h("span.fg-tg-slot", disc(s.board[c][r])));
      cols.push(cell(ok ? ".ok" : "", `Column ${c + 1}${ok ? "" : ", can't drop"}`, ok ? () => play(String(c)) : null, cells));
    }
    el.replaceChildren(...cols);
  } else if (meta.id === "flipside") {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const ok = legal.has(String(i));
      out.push(cell(ok ? ".ok" : "", RULES.flipside.label(String(i)) + (s.board[i] ? (s.board[i] === 1 ? " dark" : " light") : ok ? " (you can play here)" : ""), ok ? () => play(String(i)) : null, disc(s.board[i])));
    }
    el.replaceChildren(...out);
  } else if (meta.id === "checkers") {
    const paths = [...legal].map((x) => x.split(".").map(Number));
    const flip = m.mySide === 1; // my men at the bottom
    const starts = new Set(paths.map((p) => p[0]));
    const next = new Set(sel.length ? paths.filter((p) => p.length > sel.length && sel.every((x, j) => p[j] === x)).map((p) => p[sel.length]) : []);
    const out = [];
    for (let k = 0; k < 64; k++) {
      const i = flip ? 63 - k : k, v = s.board[i], dark = ((i >> 3) + (i & 7)) % 2 === 1;
      const ok = next.has(i) || (starts.has(i) && sel[0] !== i), picked = sel.includes(i);
      const click = ok ? () => {
        const ns = next.has(i) ? [...sel, i] : [i];
        const done = paths.find((p) => p.length === ns.length && p.every((x, j) => x === ns[j]));
        if (done) play(done.join(".")); else setSel(ns);
      } : picked ? () => setSel([]) : null;
      const piece = v ? h("i.fg-tg-man.s" + (CKowner(v) - 1) + (v >= 3 ? ".king" : "")) : null;
      out.push(cell((dark ? ".dark" : ".light") + (ok ? ".ok" : "") + (picked ? ".sel" : ""), RULES.checkers.label(String(i)) + (v ? (CKowner(v) - 1 === m.mySide ? " your " : " friend's ") + (v >= 3 ? "king" : "man") : ""), click, piece));
    }
    el.replaceChildren(...out);
  } else if (meta.id === "mancala") {
    const me = m.mySide, mine = me === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12], theirs = (me === 0 ? [7, 8, 9, 10, 11, 12] : [0, 1, 2, 3, 4, 5]).reverse();
    const myStore = me === 0 ? 6 : 13, theirStore = me === 0 ? 13 : 6;
    const pit = (i, own) => {
      const ok = own && legal.has(String(i));
      return cell(".pit" + (ok ? ".ok" : "") + (own ? ".mine" : ""), `${own ? "Your" : "Friend's"} pit ${(i % 7) + 1}: ${s.board[i]} seeds`, ok ? () => play(String(i)) : null, h("b", String(s.board[i])));
    };
    el.replaceChildren(
      h("div.fg-tg-store.theirs", { "aria-label": `Friend's store: ${s.board[theirStore]}` }, h("b", String(s.board[theirStore]))),
      h("div.fg-tg-pits", theirs.map((i) => pit(i, false)), mine.map((i) => pit(i, true))),
      h("div.fg-tg-store.mine", { "aria-label": `Your store: ${s.board[myStore]}` }, h("b", String(s.board[myStore]))));
  }
  el.classList.toggle("myturn", enabled);
}
const CKowner = (v) => (v === 1 || v === 3 ? 1 : 2);
