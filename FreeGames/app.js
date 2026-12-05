// FreeGames: original arcade, puzzle, board and card games. Free, offline,
// no ads, no account. Entry point: shell, hub, game pages, daily challenge,
// stats & badges, settings, command palette and shortcuts.
import { h, shell, makeRouter, boot, shortcut, extraSettings, toast, iconBtn, icon, device, registerCommand, confirmDialog, shareOrCopy, sendToMessenger, clear, $, $$ } from "../core/core.js";
import { GAMES, CATS, byId, DAILY_GAMES } from "./games/index.js";
import * as data from "./lib/data.js";
import { gameScreen, stopGame, currentGame, helpBody, fmtTime, challengeLink } from "./lib/runner.js";
import { todayKey, addDays, dailySeed } from "./lib/rng.js";
import { setVolume, sfx, music } from "./lib/audio.js";
import { PALETTES } from "./lib/palette.js";
import { featuredDaily as pickDaily, msToNextDay, dailyHistory } from "./lib/progress.js";
import { linkOpts } from "./lib/safe.js";
import { pickCard, partyCard, inviteCard, sendCard, sendLabel, picking, practiceAction } from "./lib/cards.js";
import { canPlayTogether, startTogether, togetherPage, resumeTogether, onResume, activeTogether } from "./lib/together-ui.js";
import { flashIntro } from "./lib/flashui.js";
import { levelCard, weeklyCard, achievementsPage, historyChart, leaderboard, gameSettingsCard, profilesDialog, partyPage, partyPlay, personalBests, bestsPage } from "./pages.js";

const { main } = shell({
  app: "games",
  nav: [
    { href: "#/", label: "All games", short: "Games", icon: "gamepad", tab: true },
    { href: "#/daily", label: "Daily challenge", short: "Daily", icon: "timer", tab: true },
    { href: "#/favourites", label: "Favourites", icon: "heart", tab: true },
    { href: "#/stats", label: "Stats & badges", short: "Stats", icon: "star", tab: true },
    { href: "#/achievements", label: "Achievements", icon: "flag" },
    { href: "#/bests", label: "Personal bests", icon: "fire" },
    { href: "#/party", label: "Party mode", icon: "person" },
    "-",
    { label: "Categories" },
    ...CATS.map((c) => ({ href: "#/cat/" + c.id, label: c.label, icon: { arcade: "rocket", puzzle: "grid", board: "apps", cards: "layers", sim: "build", study: "book" }[c.id] })),
    { href: "#/cat/words", label: "Word games", icon: "book" },
    { href: "#/cat/new", label: "New games", icon: "star" },
    { href: "#/cat/kids", label: "For kids", icon: "heart" },
    { href: "#/cat/versus", label: "2 players", icon: "person" },
    { href: "#/cat/pass", label: "Pass & play", icon: "person" },
  ],
});
boot("games");
await data.load();
data.syncAchievements(); // earlier play counts towards the cross-game achievements (silently)
const applyPrefs = () => {
  const r = document.documentElement;
  r.dataset.palette = data.mem.settings.palette || "standard";
  r.toggleAttribute("data-lefty", !!data.mem.settings.lefty);
  r.toggleAttribute("data-bigui", !!data.mem.settings.bigUI);
};
applyPrefs();

/* ------------------------------------------------------------ helpers */
const art = (g, cls = "") => h("span.g-art" + cls, { html: g.art, style: { "--c": g.color } });
const catLabel = (id) => (CATS.find((c) => c.id === id) || {}).label || "";
// Today's challenge: one seeded puzzle, worked out from the date on this device (lib/progress.js).
const featuredDaily = (day = todayKey()) => pickDaily(day, GAMES) || DAILY_GAMES[0];
const dailyHref = (g) => `#/play/${g.id}?daily=1${g.diffs ? "&diff=" + Math.min(1, g.diffs.length - 1) : ""}`;
const featuredDone = (day = todayKey()) => data.mem.dailyLog?.[day]?.[featuredDaily(day)] || null;
const tv = () => device.form === "tv" || device.tenFoot;

// While FreeMessenger waits for a pick (?pick=1&return=messenger), every tile gets a "Send to chat"
// button that hands back a "Let's play <game>" card.
function tile(g, href) {
  // Never trust a second argument blindly: Array.map passes the index there.
  if (typeof href !== "string") href = "#/game/" + g.id;
  const t = gameTile(g, href);
  if (!picking()) return t;
  return h("div.g-pickwrap", { dataset: { id: g.id } }, t,
    h("button.btn.sm.primary.g-sendchat", { type: "button", "aria-label": "Send " + g.name + " to chat", onclick: () => sendGameCard(pickCard(g)) }, h("span", { html: icon("chat"), style: "display:contents" }), "Send to chat"));
}
const sendGameCard = (card) => { if (!sendCard(card)) toast("Couldn't hand this back to FreeMessenger."); };
function gameTile(g, href) {
  const save = data.getSave(g.id);
  const st = data.getStats(g.id);
  return h("a.tile.g-tile", { href, dataset: { id: g.id }, title: g.desc },
    h("div.art", art(g), save ? h("span.g-flag", "Continue") : g.isNew && !st.plays ? h("span.g-flag.new", "New") : null, data.isFav(g.id) ? h("span.g-fav", { html: icon("heart") }) : null,
      g.versus || g.modes?.some((m) => m.players > 1) ? h("span.g-2p", "2P") : null),
    h("div.title", g.name),
    h("div.sub", st.best != null && g.score !== "none" ? `${g.genre} · best ${fmtBest(g, st.best)}` : g.genre));
}
const fmtBest = (g, v) => (g.score === "time" ? fmtTime(v) : g.score === "low" ? v + " " + (g.unit || "moves") : Number(v).toLocaleString());
function matches(g, q) {
  q = q.trim().toLowerCase();
  return !q || [g.name, g.genre, g.desc, catLabel(g.cat)].join(" ").toLowerCase().includes(q);
}

/* ---------------------------------------------------------------- hub */
function hubPage(filter = "all", query = {}) {
  const q = query.q || "";
  const page = h("div.page.g-hub");
  const search = h("input.input.search", { type: "search", placeholder: "Search games", value: q, "aria-label": "Search games", id: "game-search",
    oninput: () => renderGrid() });
  const chips = h("div.chips", [["all", "All"], ["new", "New"], ...CATS.map((c) => [c.id, c.label]), ["words", "Words"], ["kids", "For kids"], ["versus", "2 players"], ["pass", "Pass & play"], ["favourites", "Favourites"], tv() ? ["tv", "Remote friendly"] : null].filter(Boolean).map(([id, label]) =>
    h("a.chip" + (filter === id ? ".on" : ""), { href: id === "all" ? "#/" : id === "favourites" ? "#/favourites" : "#/cat/" + id }, label)));
  const grid = h("div.grid.g-grid");
  const pick = (g) => filter === "all" ? true : filter === "versus" ? g.versus || g.modes?.some((m) => m.players > 1) : filter === "favourites" ? data.isFav(g.id) : filter === "tv" ? g.tv : filter === "words" ? g.words : filter === "new" ? g.isNew : filter === "kids" ? g.kids : filter === "pass" ? g.pass : g.cat === filter;
  function renderGrid() {
    const list = GAMES.filter((g) => pick(g) && matches(g, search.value));
    grid.replaceChildren(...list.map((g) => tile(g)));
    if (!list.length) grid.replaceChildren(h("div.empty", h("span", { html: icon(filter === "favourites" ? "heart" : "search") }),
      h("h3", filter === "favourites" ? "No favourites yet" : "No games found"),
      h("p", filter === "favourites" ? "Open a game and tap the heart to keep it here." : "Try another word.")));
  }
  renderGrid();

  const top = [];
  if (filter === "all" && !q) {
    const fid = featuredDaily(), fg = byId[fid], doneToday = featuredDone();
    top.push(h("a.card.g-daily", { href: "#/daily" },
      art(fg, ".big"),
      h("div.stack.g-daily-text",
        h("span.badge", "Daily challenge · " + new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })),
        h("h2", fg.name),
        h("p.muted.small", doneToday ? "Done for today. Come back tomorrow for a new one!" : "Same puzzle for everyone today. Keep your streak going."),
        h("div.row", h("span.g-streak", { html: icon("timer") + `<b>${data.dailyStreak()}</b> day streak` })))));
    top.push(h("div.g-hubcards", levelCard({ compact: true }), weeklyCard()));
    top.push(h("a.card.g-flashcard", { href: "#/cat/study", dataset: { id: "flashcards" } }, h("span", { html: icon("layers"), style: "display:contents" }),
      h("div.stack", h("h2", "Flashcard games"), h("p.muted.small", "Match, Quick fire and Falling words with your FreeBooks decks, or a sample deck."))));
    const saves = GAMES.filter((g) => data.getSave(g.id));
    if (saves.length) top.push(h("div.section", h("h2", "Continue")), h("div.shelf", saves.map((g) => tile(g))));
    const fresh = GAMES.filter((g) => g.isNew);
    if (fresh.length) top.push(h("div.section", h("h2", "New games"), h("a.small", { href: "#/cat/new" }, "See all")), h("div.shelf", fresh.map((g) => tile(g))));
    const recent = data.mem.recent.map((id) => byId[id]).filter(Boolean).slice(0, 8);
    if (recent.length) top.push(h("div.section", h("h2", "Recently played")), h("div.shelf", recent.map((g) => tile(g))));
    const favs = data.mem.favs.map((id) => byId[id]).filter(Boolean);
    if (favs.length) top.push(h("div.section", h("h2", "Favourites"), h("a.small", { href: "#/favourites" }, "See all")), h("div.shelf", favs.map((g) => tile(g))));
    top.push(h("div.section", h("h2", "All games"), h("span.muted.small", GAMES.length + " games")));
  } else {
    if (filter === "study" && !q) top.push(flashIntro());
    top.push(h("div.section", h("h2", filter === "all" ? "Search" : filter === "versus" ? "2-player games" : filter === "favourites" ? "Favourites" : filter === "tv" ? "Remote-friendly games" : filter === "words" ? "Word games" : filter === "new" ? "New games" : filter === "kids" ? "Games for kids" : filter === "pass" ? "Pass-and-play games" : /games$/i.test(catLabel(filter)) ? catLabel(filter) : catLabel(filter) + " games")));
  }
  page.append(h("div.page-head", h("h1", "FreeGames"), search), chips, ...top, grid,
    h("p.muted.small.g-foot", "Every game here is original, free and works offline. No ads, no accounts, no tracking. Scores stay on this device."));
  return page;
}

/* ----------------------------------------------------------- game page */
function gamePage(id) {
  const g = byId[id];
  if (!g) return notFound();
  const st = data.getStats(id);
  const save = data.getSave(id);
  let diff = data.mem.settings.lastDiff[id] ?? (g.diffs ? Math.min(1, g.diffs.length - 1) : 0);
  let mode = data.mem.settings.lastMode[id] || g.modes?.[0]?.id || "solo";
  if (!g.modes?.some((m) => m.id === mode)) mode = g.modes?.[0]?.id || "solo";

  const favBtn = iconBtn("heart", "Favourite", () => { const on = data.toggleFav(id); favBtn.classList.toggle("on", on); toast(on ? "Added to favourites" : "Removed from favourites"); }, data.isFav(id) ? "on fav" : "fav");
  const diffChips = g.diffs ? h("div.chips.g-diffs", { role: "radiogroup", "aria-label": "Difficulty" }, g.diffs.map((d, i) => h("button.chip" + (i === diff ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(i === diff),
    onclick: (e) => { diff = i; $$(".g-diffs .chip").forEach((c, j) => { c.classList.toggle("on", j === i); c.setAttribute("aria-checked", String(j === i)); }); renderScores(); } }, d))) : null;
  const play = (m, extra = {}) => { data.rememberChoice(id, m, g.diffs ? diff : null); location.hash = `#/play/${id}?mode=${m}${g.diffs ? "&diff=" + diff : ""}${extra.daily ? "&daily=1" : ""}`; };
  const modeBtns = (g.modes || [{ id: "solo", label: "Play" }]).map((m, i) => h("button.btn" + (i === 0 && !save ? ".primary" : ""), { type: "button", onclick: () => play(m.id, { daily: m.id === "daily" }) },
    h("span", { html: icon(m.players > 1 ? "person" : m.id === "daily" ? "timer" : "play"), style: "display:contents" }), g.modes ? m.label : "New game"));
  const scoresBox = h("div");
  const pbBox = h("div");
  function renderScores() {
    scoresBox.replaceChildren(g.score === "none" ? h("p.muted.small", "This game records wins and losses (below).") : leaderboard(g, diff));
    pbBox.replaceChildren(personalBests(g, diff) || "");
  }
  renderScores();
  const badges = data.gameBadges(g);
  const page = h("div.page.g-page", { style: { "--c": g.color } },
    h("div.g-hero",
      art(g, ".hero"),
      h("div.stack",
        h("div.row", h("span.badge", catLabel(g.cat) + " · " + g.genre), g.tv && tv() ? h("span.badge", "Remote friendly") : null),
        h("div.row", h("h1", g.name), favBtn, iconBtn("share", "Share", () => shareOrCopy({ title: g.name, text: `Play ${g.name} on FreeGames`, url: location.origin + location.pathname + "#/game/" + id }))),
        h("p", g.desc),
        diffChips ? h("div.stack.g-tight", h("span.small.muted", "Difficulty"), diffChips) : null,
        h("div.row.wrap.g-play",
          picking() ? h("button.btn.primary", { type: "button", onclick: () => sendGameCard(pickCard(g)) }, h("span", { html: icon("chat"), style: "display:contents" }), "Send to chat") : null,
          save ? h("button.btn.primary", { type: "button", onclick: () => { location.hash = `#/play/${id}?resume=1`; } }, h("span", { html: icon("play"), style: "display:contents" }), "Continue" + (save.time > 5 ? " (" + fmtTime(save.time) + ")" : "")) : null,
          modeBtns,
          g.daily ? h("button.btn", { type: "button", onclick: () => play(g.modes?.[0]?.id || "solo", { daily: true }) },
            h("span", { html: icon("timer"), style: "display:contents" }), "Daily puzzle") : null,
          !picking() && inviteCard(g) ? h("button.btn", { type: "button", onclick: () => sendGameCard(inviteCard(g)) }, h("span", { html: icon("chat"), style: "display:contents" }), "Invite to play") : null,
          // Turn-based two-player games: a live game over a FreeMessenger chat (lib/together-ui.js).
          canPlayTogether(g) ? h("button.btn.g-together", { type: "button", onclick: () => startTogether(g) }, h("span", { html: icon("chat"), style: "display:contents" }), picking() ? "Play live in this chat" : "Play with someone in a chat") : null,
          // Number games: the matching skill in FreeArithmetic (core/intents.js).
          !picking() && practiceAction(id) ? h("button.btn.ghost.g-practice", { type: "button", title: "Opens FreeArithmetic", dataset: { action: "math:practice" }, onclick: () => practiceAction(id).run() },
            h("span", { html: icon("calc"), style: "display:contents" }), "Practise sums in FreeArithmetic") : null))),
    h("div.g-cols",
      h("section.card", h("h2", "How to play"), helpBody(g)),
      h("div.stack",
        h("section.card", h("h2", g.score === "none" ? "Record" : "High scores"), scoresBox),
        h("section.card", h("h2", "Stats"), h("div.g-statgrid",
          stat("Played", st.plays), g.score === "none" || g.winnable || g.modes ? stat("Won", st.wins) : null,
          g.score !== "none" ? stat("Best", st.best != null ? fmtBest(g, st.best) : "—") : stat("Win streak", st.bestStreak || 0),
          stat("Time played", fmtTime(st.time)), g.daily ? stat("Dailies", st.dailies || 0) : null)),
        h("section.card", h("h2", "Your progress"), historyChart(g)),
        g.score && g.score !== "none" ? h("section.card", h("div.row", h("h2", "Personal best history"), h("a.small", { href: "#/bests" }, "All games")), pbBox) : null,
        gameSettingsCard(g),
        h("section.card", h("div.row", h("h2", "Badges"), h("a.small", { href: "#/achievements/" + id }, "Achievements")), h("div.g-badgelist", badges.map((b) => badgeEl(b)))))));
  return page;
}
const stat = (k, v) => h("div.g-stat", h("b", String(v)), h("span", k));
const badgeEl = (b) => { const got = data.hasBadge(b.id); return h("div.g-badge" + (got ? ".got" : ""), { title: b.desc }, h("span.g-badge-ic", { html: icon("star") }), h("span", h("b", b.label), h("small", b.desc))); };

/* --------------------------------------------------------------- play */
async function playPage(id, q) {
  const g = byId[id];
  if (!g) return notFound();
  // The flashcard games are plain DOM pages: they keep the navigation and scroll like any page (not the full-screen "play" layout).
  if (g.dom) {
    stopGame();
    document.documentElement.dataset.route = "flash";
    try { return (await g.load()).default.screen(g, q, { onExit: () => { location.hash = "#/game/" + id; } }); }
    catch (e) { console.error(e); return h("div.page", h("div.empty", h("h3", "This game couldn't start"), h("p", String(e && e.message || e)), h("a.btn.primary", { href: "#/game/" + id }, "Back"))); }
  }
  document.documentElement.dataset.route = "play";
  // Link parameters are checked against the game (lib/safe.js): a link can't ask for an unknown
  // mode, a difficulty that doesn't exist, a non-numeric seed or a huge "beat" value.
  const opts = linkOpts(g, q);
  // A daily puzzle from a friend's challenge card (&daily=1 plus its seed): today's daily stays a
  // daily; another day's is played as that exact puzzle (same seed), not as today's.
  if (opts.daily && opts.seed != null && opts.seed !== dailySeed(id)) {
    opts.daily = false;
    if (opts.mode === "daily") opts.mode = g.modes?.find((m) => m.id !== "daily" && (m.players || 1) === 1)?.id;
  }
  if (opts.resume && !data.getSave(id)) opts.resume = false;
  // A saved daily from an earlier day can't continue as today's daily.
  const s = data.getSave(id);
  if (opts.resume && s?.daily && s.day !== todayKey()) { data.clearSave(id); opts.resume = false; }
  try {
    return await gameScreen(g, opts, { onExit: () => { location.hash = "#/game/" + id; } });
  } catch (e) {
    console.error(e);
    return h("div.page", h("div.empty", h("h3", "This game couldn't start"), h("p", String(e && e.message || e)), h("a.btn.primary", { href: "#/game/" + id }, "Back")));
  }
}

/* -------------------------------------------------------------- daily */
function dailyPage() {
  const day = todayKey(), fid = featuredDaily(day), g = byId[fid];
  const done = featuredDone(day);
  const days = Array.from({ length: 28 }, (_, i) => addDays(day, i - 27));
  // Countdown to the next puzzle (local midnight); refreshes itself while the page is open.
  const left = h("span.g-next");
  const tick = () => {
    if (!left.isConnected && left.dataset.started) return;
    left.dataset.started = "1";
    const ms = msToNextDay(), hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000);
    left.textContent = `Next puzzle in ${hh ? hh + " h " : ""}${mm} min`;
    if (ms < 60000 && todayKey() !== day) { router.render(); return; }
    setTimeout(tick, Math.min(60000, ms + 500));
  };
  tick();
  const yesterday = addDays(day, -1), yid = featuredDaily(yesterday), yg = byId[yid];
  const past = dailyHistory(data.mem.dailyLog, GAMES, 7, day).slice(0, -1).reverse();
  return h("div.page.g-dailypage",
    h("div.page-head", h("h1", "Daily challenge")),
    h("div.card.g-daily.big",
      art(g, ".big"),
      h("div.stack",
        h("span.badge", new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })),
        h("h2", "Today: " + g.name),
        h("p.muted", g.desc),
        h("p.small", "One puzzle a day, the same for everyone. It's worked out from today's date right on this device: nothing is downloaded and your result stays here."),
        done ? h("p.small.g-dailydone", { role: "status" }, h("b", done.won ? "Solved" : "Played"), done.v != null ? " · " + fmtBest(g, done.v) : "") : null,
        h("div.row.wrap",
          h("a.btn.primary", { href: dailyHref(g) }, h("span", { html: icon("play"), style: "display:contents" }), done ? "Play again" : "Play today's puzzle"),
          done ? h("button.btn", { type: "button", onclick: () => { const t = `FreeGames daily ${day}: ${g.name}${done.v != null ? " — " + fmtBest(g, done.v) : ""}. Streak ${data.dailyStreak()}!`; shareOrCopy({ title: "FreeGames daily", text: t, url: location.origin + location.pathname + "#/daily" }); } }, h("span", { html: icon("share"), style: "display:contents" }), "Share result") : null),
        left)),
    h("div.section", h("h2", "Streak"), h("span.g-streak", { html: icon("timer") + `<b>${data.dailyStreak()}</b> day${data.dailyStreak() === 1 ? "" : "s"}` })),
    h("div.section", h("h2", "Past puzzles"), yg ? h("a.small", { href: `#/play/${yid}?seed=${dailySeed(yid, yesterday)}${yg.diffs ? "&diff=" + Math.min(1, yg.diffs.length - 1) : ""}` }, "Replay yesterday's for practice") : null),
    h("div.list.g-pastdaily", past.map((p) => { const pg = byId[p.id]; if (!pg) return null; const r = p.result;
      return h("div.item", h("span.thumb", art(pg, ".mini")), h("span.meta", h("span.title", pg.name), h("span.sub", new Date(p.day + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }))),
        h("span.badge" + (r ? ".ok" : ""), r ? (r.won ? "Solved" : "Played") + (r.v != null ? " · " + fmtBest(pg, r.v) : "") : "Missed")); })),
    h("div.g-cal", days.map((d) => h("div.g-day" + (data.mem.daily[d] ? ".done" : "") + (d === day ? ".today" : ""), { title: d + (data.mem.daily[d] ? " — " + (byId[data.mem.daily[d].g]?.name || "") : "") }, String(Number(d.slice(8)))))),
    h("div.section", h("h2", "More daily puzzles"), h("span.muted.small", "Each of these has its own puzzle of the day")),
    h("div.grid.g-grid", GAMES.filter((x) => x.daily || x.modes?.some((m) => m.id === "daily")).map((x) => {
      return tile(x, x.modes?.some((m) => m.id === "daily") ? `#/play/${x.id}?mode=daily` : `#/play/${x.id}?daily=1${x.diffs ? "&diff=" + Math.min(1, x.diffs.length - 1) : ""}`);
    })));
}

/* -------------------------------------------------------------- stats */
function statsPage() {
  const all = Object.values(data.mem.stats);
  const plays = all.reduce((a, s) => a + s.plays, 0), wins = all.reduce((a, s) => a + s.wins, 0), time = all.reduce((a, s) => a + (s.time || 0), 0);
  const allBadges = [...data.SUITE_BADGES, ...GAMES.flatMap((g) => data.gameBadges(g))];
  const got = allBadges.filter((b) => data.hasBadge(b.id)).length;
  return h("div.page.g-statspage",
    h("div.page-head", h("h1", "Stats & badges"), h("button.btn", { type: "button", onclick: () => profilesDialog() }, h("span", { html: icon("person"), style: "display:contents" }), "Players")),
    levelCard(), weeklyCard(),
    h("div.card.g-statgrid.wide", stat("Games played", plays), stat("Wins", wins), stat("Time played", fmtTime(time)), stat("Daily streak", data.dailyStreak()), stat("Badges", `${got} / ${allBadges.length}`), stat("Games tried", all.filter((s) => s.plays).length + " / " + GAMES.length)),
    h("div.section", h("h2", "Suite badges"), h("span.row", h("a.small", { href: "#/bests" }, "Personal bests"), h("a.small", { href: "#/achievements" }, "All achievements"))),
    h("div.g-badgelist.wide", data.SUITE_BADGES.map(badgeEl)),
    h("div.section", h("h2", "By game")),
    h("div.list.g-bygame", GAMES.map((g) => {
      const s = data.getStats(g.id);
      const gb = data.gameBadges(g), n = gb.filter((b) => data.hasBadge(b.id)).length;
      return h("a.item", { href: "#/game/" + g.id }, h("span.thumb", art(g, ".mini")), h("span.meta", h("span.title", g.name),
        h("span.sub", s.plays ? `${s.plays} played · ${s.wins} won${s.best != null && g.score !== "none" ? " · best " + fmtBest(g, s.best) : ""} · ${fmtTime(s.time)}` : "Not played yet")),
        h("span.badge", `★ ${n}/${gb.length}`));
    })),
    h("div.row.wrap", { style: { marginTop: "24px" } },
      h("button.btn.danger", { type: "button", onclick: async () => { if (await confirmDialog("Reset FreeGames?", "This deletes every score, stat, badge, saved game and setting in FreeGames on this device. It can't be undone.", "Reset everything", true)) { await data.resetAll(); toast("FreeGames was reset."); router.render(); } } }, "Reset all game data")));
}

const notFound = () => h("div.page", h("div.empty", h("h3", "Not found"), h("p", "That game doesn't exist."), h("a.btn.primary", { href: "#/" }, "All games")));

/* ------------------------------------------------------------- routes */
const router = makeRouter(main, { notFound });
router
  .add("/", (p, q) => hubPage("all", q))
  .add("/cat/:cat", (p, q) => hubPage(p.cat, q))
  .add("/favourites", () => hubPage("favourites"))
  .add("/game/:id", (p) => gamePage(p.id))
  .add("/play/:id", (p, q) => playPage(p.id, q))
  .add("/daily", () => dailyPage())
  .add("/achievements", () => achievementsPage())
  .add("/achievements/:id", (p) => achievementsPage(p.id))
  .add("/bests", () => bestsPage())
  .add("/party", () => partyPage())
  .add("/together/:id", (p, q) => (byId[p.id] ? togetherPage(byId[p.id], q) : notFound()))
  .add("/party/play/:round/:turn", (p) => partyPlay(/^\d{1,3}$/.test(p.round) ? Number(p.round) : -1, /^\d{1,2}$/.test(p.turn) ? Number(p.turn) : -1))
  .add("/stats", () => statsPage());
router.onChange((path) => {
  const parts = path.split("/");
  const r = parts[1] === "party" && parts[2] === "play" ? "play" : parts[1] || "home";
  if (r !== "play") stopGame();
  document.documentElement.dataset.route = r;
  const g = byId[parts[1] === "party" ? "" : parts[2]];
  document.title = g ? `${g.name} - FreeGames` : "FreeGames";
});
// A game in a chat that a reload interrupted carries on (sessionStorage, this tab only).
resumeTogether((id) => byId[id] || null);
onResume(() => { resumeTogether((id) => byId[id] || null); router.render(); });
router.render();

/* ------------------------------------------------------------ settings */
extraSettings.games = () => {
  const sw = (key, label, after) => {
    const i = h("input", { type: "checkbox", checked: !!data.mem.settings[key], onchange: () => { data.setSetting(key, i.checked); after && after(i.checked); } });
    return h("label.row", h("span.grow", label), h("span.switch", i, h("i")));
  };
  const sel = (key, label, opts) => {
    const s = h("select.input", { onchange: () => { data.setSetting(key, s.value); applyPrefs(); } }, opts.map(([v, l]) => h("option", { value: v, selected: data.mem.settings[key] === v }, l)));
    return h("label.field", h("span", label), s);
  };
  const vol = h("input.range", { type: "range", min: "0", max: "1", step: "0.05", value: String(data.mem.settings.volume ?? 0.7), "aria-label": "Game volume", oninput: () => { data.setSetting("volume", Number(vol.value)); setVolume(Number(vol.value)); }, onchange: () => sfx("coin") });
  return h("details.device-settings", { open: true },
    h("summary", h("span", { html: icon("gamepad"), style: "display:contents" }), h("span.grow", "Games")),
    h("div.stack",
      sw("sound", "Sound effects"),
      sw("music", "Music (synthesised)", (on) => { if (!on) music.stop(); }),
      h("label.field", h("span", "Volume"), vol),
      sel("effects", "Visual effects", [["auto", "Automatic"], ["full", "Full"], ["low", "Low (older devices)"]]),
      sel("touch", "On-screen controls", [["auto", "On touch screens"], ["always", "Always"], ["never", "Never"]]),
      sel("palette", "Colours in games", Object.entries(PALETTES).map(([k, p]) => [k, p.label])),
      sw("lefty", "Left-handed controls", applyPrefs),
      sw("bigUI", "Large game controls (couch, VR)", applyPrefs),
      h("button.btn", { type: "button", onclick: () => profilesDialog() }, h("span", { html: icon("person"), style: "display:contents" }), "Players on this device: " + data.profileName())));
};

/* ------------------------------------------------------ palette & keys */
for (const g of GAMES) {
  registerCommand({ id: "game:" + g.id, label: "Play " + g.name, hint: g.genre, icon: "gamepad", keywords: [g.cat, g.genre, "game"], run: () => { location.hash = "#/play/" + g.id; } });
  if (data.getSave(g.id)) registerCommand({ id: "continue:" + g.id, label: "Continue " + g.name, icon: "play", keywords: ["resume", "saved"], run: () => { location.hash = "#/play/" + g.id + "?resume=1"; } });
}
registerCommand({ id: "games:practice", label: "Practise the sums in this game (FreeArithmetic)", icon: "calc", keywords: ["maths", "math", "learn", "practice", "addition", "times tables"],
  when: () => { const m = /^#\/(?:game|play)\/([a-z0-9-]{1,40})/.exec(location.hash); return !!(m && practiceAction(m[1])); },
  run: () => { const m = /^#\/(?:game|play)\/([a-z0-9-]{1,40})/.exec(location.hash), a = m && practiceAction(m[1]); if (a) a.run(); } });
registerCommand({ id: "games:daily", label: "Today's daily challenge", icon: "timer", keywords: ["daily", "streak", "puzzle of the day"], run: () => { location.hash = dailyHref(byId[featuredDaily()]); } });
registerCommand({ id: "games:dailypage", label: "Daily challenge: streak and past puzzles", icon: "today", keywords: ["daily", "calendar", "yesterday", "streak"], run: () => { location.hash = "#/daily"; } });
registerCommand({ id: "games:bests", label: "Personal bests", icon: "fire", keywords: ["records", "high score", "history", "best"], run: () => { location.hash = "#/bests"; } });
registerCommand({ id: "games:kids", label: "Games for kids", icon: "heart", keywords: ["children", "family", "young", "easy"], run: () => { location.hash = "#/cat/kids"; } });
registerCommand({ id: "games:hub", label: "All games", icon: "gamepad", run: () => { location.hash = "#/"; } });
registerCommand({ id: "games:stats", label: "Stats & badges", icon: "star", keywords: ["achievements", "scores"], run: () => { location.hash = "#/stats"; } });
registerCommand({ id: "games:favs", label: "Favourite games", icon: "heart", run: () => { location.hash = "#/favourites"; } });
registerCommand({ id: "games:achievements", label: "Achievements", icon: "flag", keywords: ["badges", "trophies"], run: () => { location.hash = "#/achievements"; } });
registerCommand({ id: "games:party", label: "Party mode (2–6 players)", icon: "person", keywords: ["friends", "family", "hot seat", "pass and play", "multiplayer"], run: () => { location.hash = "#/party"; } });
registerCommand({ id: "games:players", label: "Switch player / add a player", icon: "person", keywords: ["profile", "who is playing", "account"], run: () => profilesDialog() });
registerCommand({ id: "games:weekly", label: "Weekly goals & level", icon: "star", keywords: ["xp", "level", "challenges", "week"], run: () => { location.hash = "#/stats"; } });
registerCommand({ id: "games:new", label: "New games", icon: "star", keywords: ["latest"], run: () => { location.hash = "#/cat/new"; } });
registerCommand({ id: "games:pass", label: "Pass-and-play games (2–6 players)", icon: "person", keywords: ["party", "family", "turns", "trivia", "drawing", "dice"], run: () => { location.hash = "#/cat/pass"; } });
registerCommand({ id: "games:sim", label: "Strategy & sim games", icon: "build", keywords: ["roguelike", "farm", "city", "deck"], run: () => { location.hash = "#/cat/sim"; } });
registerCommand({ id: "games:words", label: "Word games", icon: "book", keywords: ["letters", "vocabulary"], run: () => { location.hash = "#/cat/words"; } });
registerCommand({ id: "games:palette", label: "Colour-blind friendly game colours on / off", icon: "contrast", keywords: ["colorblind", "colour blind", "accessibility", "palette"], run: () => { data.setSetting("palette", data.mem.settings.palette === "safe" ? "standard" : "safe"); applyPrefs(); toast(data.mem.settings.palette === "safe" ? "Colour-blind safe colours on" : "Standard colours"); } });
registerCommand({ id: "games:lefty", label: "Left-handed controls on / off", icon: "gamepad", keywords: ["left hand", "mirror"], run: () => { data.setSetting("lefty", !data.mem.settings.lefty); applyPrefs(); toast(data.mem.settings.lefty ? "Left-handed controls on" : "Left-handed controls off"); } });
registerCommand({ id: "games:random", label: "Play a random game", icon: "shuffle", keywords: ["surprise", "lucky"], run: () => { location.hash = "#/play/" + GAMES[Math.floor(Math.random() * GAMES.length)].id; } });
registerCommand({ id: "games:sound", label: "Sound effects on / off", icon: "volume", keywords: ["mute"], run: () => { data.setSetting("sound", !data.mem.settings.sound); toast(data.mem.settings.sound ? "Sound on" : "Sound off"); } });
registerCommand({ id: "games:music", label: "Music on / off", icon: "music", run: () => { data.setSetting("music", !data.mem.settings.music); if (!data.mem.settings.music) music.stop(); toast(data.mem.settings.music ? "Music on (starts with the next game)" : "Music off"); } });
// FreeMessenger cards (lib/cards.js). In pick mode they go back to the waiting chat.
const gameOnPage = () => { const m = /^#\/(?:game|play)\/([a-z0-9]+)/.exec(location.hash); return m ? byId[m[1]] || null : null; };
registerCommand({ id: "games:share", label: "Challenge a friend in FreeMessenger", icon: "chat", keywords: ["send", "share score", "beat my score", "card"], run: () => {
  const c = currentGame(), g = gameOnPage();
  const card = c && c.card ? c.card() : g ? inviteCard(g) || pickCard(g) : null;
  if (card) sendGameCard(card);
  else sendToMessenger({ text: "Play games with me on FreeGames", url: location.origin + location.pathname });
} });
registerCommand({ id: "games:send-game", label: "Send this game to chat", icon: "chat", keywords: ["pick", "messenger", "let's play"], when: () => picking() && !!gameOnPage(), run: () => sendGameCard(pickCard(gameOnPage())) });
registerCommand({ id: "games:invite", label: "Invite a friend to play this game (one device)", icon: "person", keywords: ["pass and play", "2 players", "messenger"], when: () => !!gameOnPage() && !!inviteCard(gameOnPage()), run: () => sendGameCard(inviteCard(gameOnPage())) });
registerCommand({ id: "games:together", label: "Play this game with someone in a chat", icon: "chat", keywords: ["online", "friend", "messenger", "live", "versus", "2 players"],
  when: () => canPlayTogether(gameOnPage()), run: () => startTogether(gameOnPage()) });
registerCommand({ id: "games:together-end", label: "End the game in the chat", icon: "close", keywords: ["stop", "quit", "messenger"], when: () => !!activeTogether(), run: () => activeTogether()?.session.end() });
registerCommand({ id: "games:party-invite", label: "Invite friends to party mode in FreeMessenger", icon: "person", keywords: ["party", "game night", "messenger", "invite"], run: () => sendGameCard(partyCard()) });

const notPlaying = () => (document.documentElement.dataset.route || "") !== "play";
shortcut("/", "Search games", () => { if (location.hash.startsWith("#/game") || location.hash.startsWith("#/stats") || location.hash.startsWith("#/daily")) location.hash = "#/"; setTimeout(() => $("#game-search")?.focus(), 60); }, { when: notPlaying });
shortcut("g", "All games", () => { location.hash = "#/"; }, { when: notPlaying });
shortcut("t", "Today's daily challenge", () => { location.hash = "#/daily"; }, { when: notPlaying });
shortcut("a", "Achievements", () => { location.hash = "#/achievements"; }, { when: notPlaying });
shortcut("r", "Random game", () => { location.hash = "#/play/" + GAMES[Math.floor(Math.random() * GAMES.length)].id; }, { when: notPlaying });
shortcut("m", "Sound on / off", () => { data.setSetting("sound", !data.mem.settings.sound); toast(data.mem.settings.sound ? "Sound on" : "Sound off"); });
shortcut("f", "Full screen", () => { document.fullscreenElement ? document.exitFullscreen() : (document.querySelector(".gs") || document.documentElement).requestFullscreen().catch(() => {}); }, { when: () => notPlaying() });
// On a game page, Enter/Space on nothing focused starts the first play button (handy with remotes).
shortcut("enter", "Play (on a game page)", () => $(".g-play .btn")?.click(), { when: () => location.hash.startsWith("#/game/") && (!document.activeElement || document.activeElement === document.body || document.activeElement.id === "main") });

// Back from the game screen on TV remotes: first Back pauses (Escape), second leaves via the pause menu.
addEventListener("fc:back", (e) => {
  const c = currentGame();
  if (c && c.paused && !document.querySelector(".backdrop")) { e.preventDefault(); c.exit(); }
});
// Hub on TVs: focus the first tile so the remote has somewhere to start.
addEventListener("fg:profile", () => { if (notPlaying()) router.render(); });
function focusFirst() { if (tv() && notPlaying()) requestAnimationFrame(() => { const t = $(".g-daily, .g-play .btn, .g-party .btn.primary, .g-tile"); if (t && (!document.activeElement || document.activeElement === document.body)) t.focus({ preventScroll: true }); }); }
addEventListener("hashchange", () => setTimeout(focusFirst, 80));
focusFirst();
