// Flashcard games: Match, Quick fire and Falling words, played with the decks made in FreeBooks.
// DOM-based on purpose (no canvas, no requestAnimationFrame): a hidden tab pauses rAF, but the
// timers here are plain intervals measured against the clock, with a capped step so a hidden tab
// just pauses the fall. Decks are read-only (core/decks.js); results go to FreeGames' own stats
// (data.recordResult) and per-deck bests in localStorage "freegames.flashbest" - never to FreeBooks.
// The rules and scoring are in ../logic/flashgames.js.
import { h, icon } from "../../core/core.js";
import { cleanIf } from "../../core/clean.js";
import { listDecks, getCards } from "../../core/decks.js";
import * as data from "./data.js";
import { sfx } from "./audio.js";
import * as L from "../logic/flashgames.js";

export const BOOKS_STUDY = "../FreeBooks/#/study";
export const KIND = { "flash-match": "match", "flash-quickfire": "quick", "flash-falling": "fall" };
const BEST_KEY = "freegames.flashbest", DECK_KEY = "freegames.flashdeck";
const T = (s) => cleanIf(String(s == null ? "" : s));
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const readBests = () => { try { return L.cleanBests(JSON.parse(ls.get(BEST_KEY) || "{}")); } catch { return {}; } };
const fmtMs = (ms) => { const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`; };
const sound = (n) => { try { sfx(n); } catch {} };
const reducedMotion = () => { try { return document.documentElement.hasAttribute("data-reducemotion") || matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
const focusEl = (el) => { try { if (el) { if (!el.matches("button,input,select,a[href]")) el.tabIndex = -1; el.focus({ preventScroll: true }); } } catch {} };
const btn = (cls, attrs, ...kids) => h("button" + cls, { type: "button", ...attrs }, ...kids);

/** Decks to offer: the user's FreeBooks decks, then the built-in sample. Never throws. */
export async function deckChoices() {
  let decks = [];
  try { decks = await listDecks(); } catch {}
  return { decks, all: [...decks, { bookId: L.SAMPLE_ID, title: L.SAMPLE_DECK.title, author: L.SAMPLE_DECK.author, count: L.SAMPLE_DECK.cards.length, sample: true }] };
}
async function loadItems(deckId) {
  if (deckId === L.SAMPLE_ID) return L.toItems(L.SAMPLE_DECK.cards);
  try { return L.toItems(await getCards(deckId)); } catch { return []; }
}

/** The "Flashcard games" intro on the category page: how many decks were found, or the friendly empty state. */
export function flashIntro() {
  const box = h("section.card.gf-intro", h("p.muted", "Looking for your FreeBooks decks…"));
  deckChoices().then(({ decks }) => {
    const cards = decks.reduce((a, d) => a + d.count, 0);
    box.replaceChildren(...(decks.length
      ? [h("h2", "Your decks"), h("p", `${decks.length} deck${decks.length === 1 ? "" : "s"} with ${cards.toLocaleString()} cards from FreeBooks. Pick a game, then a deck. Playing never changes your review schedule.`),
        h("div.chips", decks.slice(0, 8).map((d) => h("span.chip", `${T(d.title)} · ${d.count}`)))]
      : emptyState()));
  });
  return box;
}
const emptyState = () => [
  h("div.empty", h("span", { html: icon("layers") }), h("h3", "No flashcard decks yet"),
    h("p", "Make cards from a book in FreeBooks and you can play with them here. Until then, try the built-in sample deck (science basics)."),
    h("a.btn.primary", { href: BOOKS_STUDY }, "Make a deck in FreeBooks")),
];

/* ===================================================================== screen */
export function flashScreen(meta, q = {}, { onExit } = {}) {
  const kind = KIND[meta.id] || "match";
  const root = h("div.page.g-flash", { dataset: { game: meta.id, kind } });
  const body = h("div.gf-body");
  const live = h("div.sr-only", { role: "status", "aria-live": "polite" });
  const timers = new Set();
  let wasConnected = false, state = { decks: [], all: [], deck: null, items: [] };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const every = (fn, ms) => {
    const t = setInterval(() => { if (root.isConnected) wasConnected = true; else if (wasConnected) return stop(); fn(); }, ms);
    timers.add(t); return t;
  };
  const stop = () => { for (const t of timers) { clearTimeout(t); clearInterval(t); } timers.clear(); document.removeEventListener("keydown", keyHandler, true); keyHandler = null; };
  let keyHandler = null;
  const onKey = (fn) => { if (keyHandler) document.removeEventListener("keydown", keyHandler, true); keyHandler = (e) => { if (!root.isConnected) return; fn(e); }; document.addEventListener("keydown", keyHandler, true); };
  const say = (t) => { live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const back = () => { stop(); onExit && onExit(); };

  root.append(
    h("div.page-head", btn(".icon-btn", { "aria-label": "Back to " + meta.name, title: "Back", html: icon("back"), onclick: back }), h("h1", meta.name)),
    body, live);

  /* ------------------------------------------------------------------ setup */
  async function setup() {
    stop();
    const c = await deckChoices();
    state = { ...state, ...c };
    const want = q.deck || ls.get(DECK_KEY);
    const first = c.all.find((d) => d.bookId === want) || c.all[0];
    const sel = h("select.input", { id: "gf-deck", "aria-label": "Deck" }, c.all.map((d) => h("option", { value: d.bookId, selected: d.bookId === first.bookId }, `${T(d.title)} (${d.count} card${d.count === 1 ? "" : "s"})`)));
    const info = h("p.muted.small", { role: "status" });
    const bestLine = h("p.small.gf-best");
    const go = btn(".btn.primary", { disabled: true, "data-act": "start", onclick: () => run() }, h("span", { html: icon("play"), style: "display:contents" }), "Start");
    async function pick() {
      go.disabled = true;
      const id = sel.value;
      ls.set(DECK_KEY, id);
      info.textContent = "Loading cards…";
      state.deck = c.all.find((d) => d.bookId === id);
      state.items = await loadItems(id);
      const ok = L.canPlay(state.items);
      info.textContent = ok ? `${state.items.length} playable card${state.items.length === 1 ? "" : "s"} in this deck.` : `This deck has ${state.items.length} playable card${state.items.length === 1 ? "" : "s"}; the games need at least ${L.MIN_ITEMS}. Add more cards in FreeBooks or pick the sample deck.`;
      go.disabled = !ok;
      const b = readBests()[`${kind}:${id}`];
      bestLine.textContent = b == null ? "" : kind === "match" ? `Best time on this deck: ${fmtMs(b)}` : `Best score on this deck: ${b.toLocaleString()}`;
    }
    sel.onchange = pick;
    body.replaceChildren(
      ...(c.decks.length ? [] : [h("section.card.gf-empty", ...emptyState())]),
      h("section.card.gf-setup", h("p", T(meta.desc)),
        h("label.gf-label", { for: "gf-deck" }, "Deck"), sel, info, bestLine,
        h("p.muted.small", "Your FreeBooks review schedule is never changed by these games."),
        h("div.row", go)));
    await pick();
  }

  /* ---------------------------------------------------------------- results */
  function finish({ title, rows, record, best, again }) {
    stop();
    const res = data.recordResult(meta, record);
    sound(record.won === false ? "lose" : "win");
    const lines = rows.map(([k, v]) => h("div.g-stat", h("b", String(v)), h("span", k)));
    if (best) lines.push(h("div.g-stat", h("b", best.text), h("span", best.label)));
    body.replaceChildren(h("section.card.gf-result", { "data-state": "result" },
      h("h2", title), h("div.g-statgrid", lines),
      res.newBest || best?.isNew ? h("p.gf-newbest", "New best!") : null,
      h("div.row.wrap", btn(".btn.primary", { "data-act": "again", onclick: again }, "Play again"), btn(".btn", { onclick: setup }, "Change deck"), btn(".btn.ghost", { onclick: () => { stop(); location.hash = "#/cat/study"; } }, "Back to games"))));
    say(title + ". " + rows.map(([k, v]) => `${k} ${v}`).join(", "));
    focusEl(body.querySelector("h2"));
  }
  const saveBest = (game, value) => {
    const r = L.recordBest(readBests(), game, state.deck.bookId, value);
    ls.set(BEST_KEY, JSON.stringify(r.bests));
    return r;
  };

  /* ------------------------------------------------------------------ match */
  function playMatch() {
    const m = L.matchDeal(state.items, Math.random);
    const t0 = Date.now();
    const clock = h("span.gf-clock", { "aria-hidden": "true" }, "0:00.0"), left = h("span", `${m.pairs} pairs left`), miss = h("span", "0 misses");
    const grid = h("div.gf-match", { role: "group", "aria-label": "Match each term with its definition", dataset: { pairs: m.pairs } });
    const els = new Map();
    for (const t of m.tiles) {
      const b = btn(".gf-tile." + t.side, { "aria-pressed": "false", dataset: { key: t.key, pair: t.pair, side: t.side }, onclick: () => tap(t.key) }, h("span.sr-only", t.side === "term" ? "Term: " : "Definition: "), T(t.text));
      els.set(t.key, b); grid.append(b);
    }
    const paint = () => { for (const [k, b] of els) { b.setAttribute("aria-pressed", String(m.sel === k)); b.classList.toggle("sel", m.sel === k); } };
    function tap(key) {
      const prev = m.sel;
      const r = L.matchTap(m, key);
      if (r === "ignore") return;
      if (r === "match") {
        sound("match");
        const t = m.tiles.find((x) => x.key === key);
        for (const x of m.tiles.filter((y) => y.pair === t.pair)) { const b = els.get(x.key); b.classList.add("done"); b.classList.remove("sel"); b.disabled = true; }
        left.textContent = `${m.pairs - m.done.length} pair${m.pairs - m.done.length === 1 ? "" : "s"} left`;
        say(`Matched. ${left.textContent}`);
        if (L.matchOver(m)) return end();
        if (document.activeElement === els.get(key) || document.activeElement === document.body) focusEl([...els.values()].find((b) => !b.disabled)); // a disabled tile must not strand keyboard focus
      } else if (r === "miss") {
        sound("error");
        miss.textContent = `${m.misses} miss${m.misses === 1 ? "" : "es"}`;
        say(`Not a pair. ${miss.textContent}`);
        for (const b of [els.get(key), els.get(prev)]) { b.classList.add("bad"); later(() => b.classList.remove("bad"), 450); }
      } else sound("select");
      paint();
    }
    function end() {
      const ms = L.matchTime(Date.now() - t0, m.misses);
      const b = saveBest("match", ms);
      finish({ title: "All matched!", rows: [["Time", fmtMs(ms)], ["Pairs", m.pairs], ["Misses (+2 s each)", m.misses]],
        record: { won: true, time: ms / 1000, mode: "solo", players: 1, diff: null }, best: { label: "Best time on this deck", text: fmtMs(b.best), isNew: b.newBest }, again: run });
    }
    every(() => { clock.textContent = fmtMs(Date.now() - t0); }, 100);
    body.replaceChildren(h("div.gf-hud", clock, left, miss), grid, h("p.muted.small", "Tap or press Enter on a term, then its definition (Tab moves between tiles). Each wrong pair adds 2 seconds."));
    focusEl(grid.querySelector("button"));
  }

  /* -------------------------------------------------------------- quick fire */
  function playQuick() {
    const items = state.items, deck = L.makeDeck(items, Math.random), s = L.newQuick();
    const end_at = Date.now() + L.QUICK_SECONDS * 1000;
    let qn = null, locked = false, over = false;
    const timeEl = h("span.gf-clock", `${L.QUICK_SECONDS}s`), scoreEl = h("span", "0 points"), streakEl = h("span", "Streak 0 · x1");
    const prompt = h("p.gf-prompt", { "aria-live": "polite" });
    const opts = h("div.gf-options", { role: "group", "aria-label": "Answers" });
    const bar = h("div.gf-bar", h("i"));
    const hud = () => { scoreEl.textContent = `${s.score.toLocaleString()} points`; streakEl.textContent = `Streak ${s.streak} · x${L.multiplier(s.streak)}`; };
    function next() {
      locked = false;
      qn = L.makeQuestion(items, deck.next(), Math.random);
      prompt.textContent = T(qn.prompt);
      opts.replaceChildren(...qn.options.map((o, i) => btn(".btn.gf-opt", { dataset: { i }, onclick: () => answer(i) }, h("kbd", String(i + 1)), h("span", T(o)))));
    }
    function answer(i) {
      if (locked || over) return;
      locked = true;
      const ok = i === qn.correct;
      const pts = L.quickAnswer(s, ok);
      const bs = opts.querySelectorAll(".gf-opt");
      bs[i].classList.add(ok ? "good" : "bad");
      if (!ok) bs[qn.correct].classList.add("good");
      sound(ok ? (s.streak >= 3 ? "combo" : "match") : "error");
      say(ok ? `Correct, ${pts} points` : `Wrong. It was ${qn.answer}`);
      hud();
      later(() => { if (!over) next(); }, ok ? 280 : 800);
    }
    function end() {
      over = true;
      const b = saveBest("quick", s.score);
      finish({ title: "Time's up!", rows: [["Score", s.score.toLocaleString()], ["Correct", s.right], ["Wrong", s.wrong], ["Accuracy", L.accuracy(s) + "%"], ["Best streak", s.bestStreak]],
        record: { score: s.score, time: L.QUICK_SECONDS, mode: "solo", players: 1, diff: null }, best: { label: "Best score on this deck", text: b.best.toLocaleString(), isNew: b.newBest }, again: run });
    }
    every(() => {
      const left = Math.max(0, end_at - Date.now());
      timeEl.textContent = Math.ceil(left / 1000) + "s";
      bar.firstChild.style.width = (left / (L.QUICK_SECONDS * 10)) + "%";
      if (left <= 0 && !over) end();
    }, 100);
    onKey((e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && qn && n <= qn.options.length) { e.preventDefault(); answer(n - 1); }
    });
    next(); hud();
    body.replaceChildren(h("div.gf-hud", timeEl, scoreEl, streakEl), bar, h("section.card.gf-quiz", h("p.muted.small", "Which term fits?"), prompt, opts),
      h("p.muted.small", "Press 1 to 4 or tap. Three right in a row raises the multiplier (up to x5); a wrong answer resets it."));
  }

  /* ------------------------------------------------------------ falling words */
  function playFall() {
    const items = state.items, deck = L.makeDeck(items, Math.random), s = L.newFall();
    let qn = null, last = Date.now(), over = false;
    const stage = h("div.gf-fall", { dataset: { state: "falling", calm: String(reducedMotion()) } });
    const card = h("div.gf-fallcard", { "aria-live": "polite" });
    const ground = h("div.gf-ground");
    const msg = h("p.gf-msg", { "aria-hidden": "true" }); // spoken through the polite live region instead, so it is not read twice
    let calm = reducedMotion(); // calm mode: the card stays put and nothing times out (offered, and on by default, for reduced motion)
    const calmBtn = btn(".btn.ghost", { "aria-pressed": String(calm), "data-act": "calm", onclick: () => { calm = !calm; calmBtn.setAttribute("aria-pressed", String(calm)); stage.dataset.calm = String(calm); last = Date.now(); } }, "Calm mode: no falling");
    const livesTxt = h("span", { "aria-hidden": "true" }), livesSr = h("span.sr-only"), lives = h("span", livesTxt, livesSr), scoreEl = h("span", "0 points"), levelEl = h("span", "Level 1");
    const opts = h("div.gf-options.small", { role: "group", "aria-label": "Answers" });
    const typed = h("input.input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Type the term and press Enter", "aria-label": "Type the matching term",
      oninput: () => { if (qn && L.sameAnswer(typed.value, qn.answer)) good(); },
      onkeydown: (e) => { if (e.key === "Enter" && typed.value.trim()) { if (qn && L.sameAnswer(typed.value, qn.answer)) good(); else { typed.classList.add("bad"); sound("error"); later(() => typed.classList.remove("bad"), 350); typed.select(); } } } });
    stage.append(card, ground);
    const hud = () => {
      livesTxt.textContent = "♥".repeat(Math.max(0, s.lives)) + "♡".repeat(Math.max(0, L.FALL_LIVES - Math.max(0, s.lives)));
      livesSr.textContent = `${Math.max(0, s.lives)} ${s.lives === 1 ? "life" : "lives"} left`;
      scoreEl.textContent = `${s.score.toLocaleString()} points`; levelEl.textContent = `Level ${s.level}`;
    };
    const place = () => { stage.style.setProperty("--p", String(L.fallProgress(s))); };
    function next() {
      qn = L.makeQuestion(items, deck.next(), Math.random);
      card.textContent = T(qn.prompt);
      typed.value = ""; s.elapsed = 0; place();
      opts.replaceChildren(...qn.options.map((o, i) => btn(".btn.gf-opt", { dataset: { i }, onclick: () => tapOpt(i) }, T(o))));
    }
    function good() {
      const pts = L.fallRight(s);
      sound("match"); msg.textContent = `+${pts}`; say(`Correct, ${pts} points`); hud(); next();
    }
    function tapOpt(i) {
      if (over || !qn) return;
      if (i === qn.correct) return good();
      if (!calm) L.fallWrongTap(s); sound("error"); opts.children[i].disabled = true; opts.children[i].classList.add("bad"); place();
    }
    every(() => {
      if (over) return;
      const now = Date.now(), dt = Math.min(250, now - last); last = now; // a hidden tab pauses the fall instead of dropping everything
      const r = L.fallTick(s, calm ? 0 : dt);
      place();
      if (r === "missed") {
        sound("thud"); msg.textContent = `Missed: it was ${T(qn.answer)}`; say(`Missed. It was ${qn.answer}`);
        stage.dataset.state = "missed"; later(() => { stage.dataset.state = "falling"; }, 400);
        hud();
        if (s.over) return end();
        next();
      }
    }, 50);
    function end() {
      over = true;
      const b = saveBest("fall", s.score);
      finish({ title: "Game over", rows: [["Score", s.score.toLocaleString()], ["Level", s.level], ["Right", s.right], ["Missed", s.missed], ["Best streak", s.bestStreak]],
        record: { score: s.score, time: 0, mode: "solo", players: 1, diff: null, won: undefined }, best: { label: "Best score on this deck", text: b.best.toLocaleString(), isNew: b.newBest }, again: run });
    }
    next(); hud();
    body.replaceChildren(h("div.gf-hud", lives, scoreEl, levelEl, calmBtn), stage, msg, h("div.gf-answer", typed, h("p.muted.small", "…or tap a term:"), opts));
    later(() => { try { typed.focus({ preventScroll: true }); } catch {} }, 50);
  }

  function run() {
    stop();
    if (!L.canPlay(state.items)) return setup();
    data.touchRecent(meta.id);
    ({ match: playMatch, quick: playQuick, fall: playFall })[kind]();
  }
  setup();

  return root;
}
