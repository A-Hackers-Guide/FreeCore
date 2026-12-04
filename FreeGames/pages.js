// FreeGames: player-facing pages and cards beyond the hub: level & XP, weekly
// goals, achievements, personal-record graphs, local leaderboards per profile,
// per-game settings, profiles and party mode (2–6 players taking turns).
import { h, icon, toast, dialog, promptDialog, confirmDialog, device } from "../core/core.js";
import { GAMES, byId } from "./games/index.js";
import * as data from "./lib/data.js";
import { gameScreen, fmtTime, fmtValue } from "./lib/runner.js";
import { randomSeed, weekKey } from "./lib/rng.js";

const art = (g, cls = "") => h("span.g-art" + cls, { html: g.art, style: { "--c": g.color } });
const ic = (n) => h("span", { html: icon(n), style: "display:contents" });
const PROFILE_COLORS = ["#e5484d", "#2f6fed", "#2bb673", "#f2b705", "#9b5cf0", "#ff8a3d", "#1fb5c9", "#e04a8a"];
export const profileColor = (p) => PROFILE_COLORS[(p?.color ?? 0) % PROFILE_COLORS.length];

/* ------------------------------------------------------------ level & XP */
export function levelCard({ compact = false } = {}) {
  const L = data.levelInfo(), p = data.currentProfile();
  return h("div.card.g-level" + (compact ? ".compact" : ""),
    h("button.g-avatar", { type: "button", title: "Switch player", style: { background: profileColor(p) }, onclick: () => profilesDialog() }, (p.name || "?").slice(0, 1).toUpperCase()),
    h("div.g-level-main",
      h("div.row", h("b", p.name), h("span.badge", "Level " + L.level), compact ? null : h("span.muted.small", `${L.xp.toLocaleString()} XP`)),
      h("div.g-xpbar", { title: `${L.into} / ${L.need} XP to level ${L.level + 1}` }, h("i", { style: { width: Math.round(L.pct * 100) + "%" } })),
      compact ? null : h("span.small.muted", `${(L.need - L.into).toLocaleString()} XP to level ${L.level + 1} · earn XP by finishing games, wins, dailies, personal bests, badges and weekly goals`)));
}

/* -------------------------------------------------------- weekly goals */
export function weeklyCard() {
  const w = data.weeklyState(), goals = data.weeklyGoals(w.week);
  const end = new Date(); end.setDate(end.getDate() + ((8 - (end.getDay() || 7)) % 7 || 7)); end.setHours(0, 0, 0, 0);
  const days = Math.max(1, Math.ceil((end - Date.now()) / 86400000));
  return h("div.card.g-weekly",
    h("div.row", h("h2", "Weekly goals"), h("span.muted.small", `${weekKey()} · ${days} day${days === 1 ? "" : "s"} left`)),
    h("div.g-goals", goals.map((g) => {
      const v = Math.min(g.n, Math.floor(w.progress[g.id] || 0)), done = !!w.done[g.id];
      return h("div.g-goal" + (done ? ".done" : ""),
        h("span.g-goal-ic", { html: icon(done ? "check" : "star") }),
        h("span.g-goal-main", h("span", g.label), h("span.g-xpbar.thin", h("i", { style: { width: Math.round((v / g.n) * 100) + "%" } }))),
        h("b.small", done ? "+40 XP" : `${v}/${g.n}`));
    })));
}

/* -------------------------------------------------------- achievements */
export function achievementsPage(filterId) {
  const list = filterId && byId[filterId] ? [byId[filterId]] : GAMES;
  const all = [...data.SUITE_BADGES, ...GAMES.flatMap((g) => data.gameBadges(g))];
  const got = all.filter((b) => data.hasBadge(b.id)).length;
  const badge = (b) => {
    const t = data.mem.badges[b.id];
    return h("div.g-badge" + (t ? ".got" : ""), { title: b.desc }, h("span.g-badge-ic", { html: icon("star") }),
      h("span", h("b", b.label), h("small", b.desc + (t ? " · " + new Date(t).toLocaleDateString() : ""))));
  };
  return h("div.page.g-achpage",
    h("div.page-head", h("h1", filterId && byId[filterId] ? byId[filterId].name + " achievements" : "Achievements"), filterId ? h("a.btn", { href: "#/achievements" }, "All games") : null),
    h("div.card.g-achsum", h("b", `${got} / ${all.length}`), h("span.muted", " badges unlocked"), h("div.g-xpbar", h("i", { style: { width: Math.round((got / all.length) * 100) + "%" } }))),
    filterId ? null : h("div.section", h("h2", "Suite")),
    filterId ? null : h("div.g-badgelist.wide", data.SUITE_BADGES.map(badge)),
    ...list.map((g) => {
      const bs = data.gameBadges(g), n = bs.filter((b) => data.hasBadge(b.id)).length;
      return h("section.g-achgame", h("div.section", h("a.row.g-achhead", { href: "#/game/" + g.id }, art(g, ".mini"), h("h2", g.name)), h("span.muted.small", `${n}/${bs.length}`)),
        h("div.g-badgelist.wide", bs.map(badge)));
    }));
}

/* ------------------------------------------------- personal-record graph */
// Line chart of every scored result for a game (last 50), with the running best.
export function historyChart(g) {
  const hist = data.getHist(g.id).slice(-50);
  if (!hist.length) return h("p.muted.small", "Play a few games to see your progress here.");
  const W = 320, H = 120, P = 8;
  if (g.score === "none" || hist.every((e) => e.v == null)) {
    const n = hist.length, bw = (W - P * 2) / Math.max(n, 1);
    const wins = hist.filter((e) => e.w === true).length, losses = hist.filter((e) => e.w === false).length;
    return h("div.g-chart",
      h("svg", { viewBox: `0 0 ${W} ${H}`, html: hist.map((e, i) => `<rect x="${P + i * bw + 1}" y="${e.w === true ? 20 : e.w === false ? 64 : 50}" width="${Math.max(2, bw - 2)}" height="${e.w === true ? 40 : e.w === false ? 36 : 14}" rx="2" fill="${e.w === true ? "var(--ok, #2bb673)" : e.w === false ? "var(--danger, #e5484d)" : "var(--muted)"}" opacity=".85"/>`).join("") + `<line x1="${P}" x2="${W - P}" y1="62" y2="62" stroke="var(--line)"/>` }),
      h("span.small.muted", `Last ${n} games: ${wins} won · ${losses} lost${n - wins - losses ? " · " + (n - wins - losses) + " other" : ""}`));
  }
  const vals = hist.map((e) => e.v).filter((v) => v != null);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const better = g.score === "high" ? (a, b) => a > b : (a, b) => a < b;
  // y: better results are always drawn higher.
  const y = (v) => (g.score === "high" ? H - P - ((v - lo) / span) * (H - P * 2 - 10) : P + 10 + ((v - lo) / span) * (H - P * 2 - 10));
  const pts = [], bestPts = [];
  let best = null, i = 0;
  const step = (W - P * 2) / Math.max(1, vals.length - 1);
  for (const v of vals) {
    if (best == null || better(v, best)) best = v;
    const x = P + i * step;
    pts.push(`${x.toFixed(1)},${y(v).toFixed(1)}`); bestPts.push(`${x.toFixed(1)},${y(best).toFixed(1)}`);
    i++;
  }
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return h("div.g-chart",
    h("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Your recent results", html:
      `<polyline points="${bestPts.join(" ")}" fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="4 3" opacity=".7"/>` +
      `<polyline points="${pts.join(" ")}" fill="none" stroke="var(--text)" stroke-width="2" stroke-linejoin="round" opacity=".85"/>` +
      vals.map((v, k) => `<circle cx="${(P + k * step).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${v === best ? 4 : 2.5}" fill="${v === best ? "var(--accent)" : "var(--text)"}"/>`).join("") }),
    h("div.row.small.muted.g-chartkey", h("span", `Best ${fmtValue(g, best)}`), h("span", `Average ${fmtValue(g, g.score === "high" ? Math.round(avg) : Math.round(avg))}`), h("span", `${vals.length} results`), h("span", g.score === "high" ? "higher is better" : "lower is better")));
}

/* --------------------------------------------------------- leaderboard */
export function leaderboard(g, diff) {
  const who = { v: "all" };
  const box = h("div");
  const me = data.profileName();
  function render() {
    let list = (data.mem.scores[g.id] || []).filter((s) => !g.diffs || s.d == null || s.d === diff);
    const names = [...new Set(list.map((s) => s.p).filter(Boolean))];
    if (who.v !== "all") list = list.filter((s) => (s.p || me) === who.v);
    box.replaceChildren(
      names.length > 1 ? h("div.chips.g-who", ["all", ...names].map((n) => h("button.chip" + (who.v === n ? ".on" : ""), { type: "button", onclick: () => { who.v = n; render(); } }, n === "all" ? "Everyone" : n))) : null,
      list.length ? h("ol.list.g-scores", list.slice(0, 10).map((s, i) => h("li.item", h("b.g-rank", String(i + 1)),
        h("span.meta", h("span.title", fmtValue(g, s.v)), h("span.sub", [s.p, new Date(s.t).toLocaleDateString(), s.daily ? "daily" : "", s.m && g.modes?.length > 1 ? (g.modes.find((m) => m.id === s.m)?.label || "") : ""].filter(Boolean).join(" · "))))))
        : h("p.muted.small", "No scores yet" + (g.diffs ? " on " + g.diffs[diff] : "") + ". Play a game to set one!"));
  }
  render();
  return box;
}

/* ------------------------------------------------------ game settings */
export function gameSettingsCard(g) {
  if (!g.settings?.length) return null;
  return h("section.card.g-gsettings", h("h2", "Game settings"),
    h("div.stack", g.settings.map((st) => {
      const cur = data.gameOpt(g, st.id);
      const sel = h("select.input", { "aria-label": st.label, onchange: () => { const o = st.options[sel.selectedIndex]; data.setGameOpt(g.id, st.id, o[0]); toast(st.label + ": " + o[1]); } },
        st.options.map(([v, l]) => h("option", { selected: String(v) === String(cur) }, l)));
      return h("label.field", h("span", st.label), sel);
    })));
}

/* ------------------------------------------------------------ profiles */
export async function profilesDialog() {
  const body = h("div.stack.g-profiles");
  let closeFn = null;
  function render() {
    body.replaceChildren(
      h("p.muted.small", "Everyone who plays on this device can have their own name. Scores and leaderboards remember who set them. Nothing leaves this device."),
      h("div.list", data.mem.profiles.map((p) => h("div.item" + (p.id === data.mem.profile ? ".on" : ""),
        h("button.g-avatar.sm", { type: "button", style: { background: profileColor(p) }, onclick: () => { data.setProfile(p.id); render(); } }, p.name.slice(0, 1).toUpperCase()),
        h("button.meta.g-plain", { type: "button", onclick: () => { data.setProfile(p.id); toast("Playing as " + p.name); render(); } }, h("span.title", p.name), h("span.sub", p.id === data.mem.profile ? "Playing now" : "Tap to switch")),
        h("button.btn.sm.ghost", { type: "button", onclick: async () => { const n = await promptDialog("Rename player", { value: p.name, okLabel: "Rename" }); if (n) { data.renameProfile(p.id, n); render(); } } }, "Rename"),
        data.mem.profiles.length > 1 ? h("button.btn.sm.ghost", { type: "button", onclick: async () => { if (await confirmDialog("Remove " + p.name + "?", "Their scores stay in the leaderboards under their name.", "Remove", true)) { data.removeProfile(p.id); render(); } } }, "Remove") : null))),
      data.mem.profiles.length < 8 ? h("button.btn", { type: "button", onclick: async () => { const n = await promptDialog("New player", { placeholder: "Name", okLabel: "Add" }); if (n) { const id = data.addProfile(n); data.setProfile(id); toast("Playing as " + data.profileName()); render(); } } }, ic("add"), " Add player") : null);
  }
  render();
  await dialog({ title: "Players on this device", body, actions: [{ label: "Done", primary: true }], onOpen: (b, c) => { closeFn = c; } });
  dispatchEvent(new CustomEvent("fg:profile"));
}

/* ------------------------------------------------------------- party mode */
// Two to four people take turns on the same games with the same seed (fair!),
// points by rank each round. Works with every single-player game that has a score.
let party = null;
export const partyGames = () => GAMES.filter((g) => g.score && g.score !== "none" && soloMode(g));
const soloMode = (g) => (g.modes ? g.modes.find((m) => (m.players || 1) === 1 && m.id !== "daily" && m.id !== "ai" && m.id !== "editor" && m.id !== "analysis" && m.id !== "puzzles") : { id: "solo" });

export function partyPage() {
  if (party) return partyBoard();
  const names = data.mem.profiles.slice(0, 6).map((p) => p.name);
  while (names.length < 2) names.push("Player " + (names.length + 1));
  let count = Math.min(6, Math.max(2, names.length)), rounds = 3;
  const chosen = new Set();
  const page = h("div.page.g-party");
  const nameInputs = [0, 1, 2, 3, 4, 5].map((i) => h("input.input", { value: names[i] || "Player " + (i + 1), "aria-label": "Player " + (i + 1) + " name", maxlength: "24" }));
  const pool = partyGames();
  const pickGrid = h("div.g-partypick");
  function renderPick() {
    pickGrid.replaceChildren(...pool.map((g) => h("button.g-pick" + (chosen.has(g.id) ? ".on" : ""), { type: "button", "aria-pressed": String(chosen.has(g.id)), onclick: () => { chosen.has(g.id) ? chosen.delete(g.id) : chosen.add(g.id); renderPick(); } }, art(g, ".mini"), h("span", g.name))));
  }
  renderPick();
  const countChips = h("div.chips", [2, 3, 4, 5, 6].map((n) => h("button.chip" + (n === count ? ".on" : ""), { type: "button", onclick: (e) => { count = n; [...countChips.children].forEach((c, i) => c.classList.toggle("on", i + 2 === n)); nameInputs.forEach((inp, i) => (inp.closest(".field").hidden = i >= count)); } }, n + " players")));
  const roundChips = h("div.chips", [1, 3, 5].map((n) => h("button.chip" + (n === rounds ? ".on" : ""), { type: "button", onclick: () => { rounds = n; [...roundChips.children].forEach((c) => c.classList.toggle("on", c.textContent.startsWith(String(n)))); } }, n + (n === 1 ? " game" : " games"))));
  const versus = GAMES.filter((g) => !g.pass && (g.versus || g.modes?.some((m) => m.players > 1)));
  const startBtn = () => h("button.btn.primary.g-big", { type: "button", onclick: () => {
      const players = nameInputs.slice(0, count).map((i, k) => i.value.trim() || "Player " + (k + 1));
      let games = [...chosen];
      if (!games.length) { const shuffled = pool.slice().sort(() => Math.random() - 0.5); games = shuffled.slice(0, rounds).map((g) => g.id); }
      party = { players, games, seeds: games.map(() => randomSeed()), round: 0, turn: 0, scores: games.map(() => players.map(() => null)), points: players.map(() => 0), started: Date.now() };
      location.hash = "#/party/play/0/0";
    } }, ic("play"), " Start the party");
  page.append(
    h("div.page-head", h("h1", "Party mode")),
    h("p.muted", "Pass the device (or the controller) around: everyone plays the same game with the same level, one after another. Best result wins the round: 3 points for first, 2 for second, 1 for third."),
    h("div.card.stack",
      h("h2", "Who's playing?"), countChips,
      h("div.g-partynames", nameInputs.map((inp, i) => h("label.field", { hidden: i >= count }, h("span", "Player " + (i + 1)), inp)))),
    h("div.card.stack",
      h("div.row", h("h2", "Games"), h("span.muted.small", "Pick some, or leave empty for a random mix")),
      h("div.row.wrap", roundChips, startBtn()), pickGrid),
    h("div.row.wrap", startBtn()),
    h("div.section", h("h2", "Pass-and-play games"), h("span.muted.small", "Turn-based games for 2–6 players on one device: trivia, drawing, dice, cards and more")),
    h("div.grid.g-grid", GAMES.filter((g) => g.pass).map((g) => h("a.tile.g-tile", { href: "#/game/" + g.id }, h("div.art", art(g)), h("div.title", g.name), h("div.sub", g.genre)))),
    h("div.section", h("h2", "Head-to-head games"), h("span.muted.small", "Two players at once: split keyboard or one controller each")),
    h("div.grid.g-grid", versus.map((g) => h("a.tile.g-tile", { href: "#/game/" + g.id }, h("div.art", art(g)), h("div.title", g.name), h("div.sub", g.genre)))));
  return page;
}

function standings() {
  return party.players.map((n, i) => ({ n, i, pts: party.points[i] })).sort((a, b) => b.pts - a.pts);
}
function partyBoard() {
  const done = party.round >= party.games.length;
  const g = byId[party.games[Math.min(party.round, party.games.length - 1)]];
  const table = h("table.g-ptable", h("thead", h("tr", h("th", "Player"), ...party.games.map((id, k) => h("th", { title: byId[id].name }, art(byId[id], ".mini"))), h("th", "Points"))),
    h("tbody", party.players.map((n, i) => h("tr", h("td", n), ...party.games.map((id, k) => h("td", party.scores[k][i] == null ? (k < party.round ? "—" : "") : fmtValue(byId[id], party.scores[k][i]))), h("td", h("b", String(party.points[i])))))));
  const st = standings();
  return h("div.page.g-party",
    h("div.page-head", h("h1", done ? "Party results" : "Party mode")),
    done ? h("div.card.g-podium", st.slice(0, 3).map((s, k) => { const place = st.findIndex((x) => x.pts === s.pts); return h("div.g-pod.p" + (k + 1), h("b", s.n), h("span", s.pts + " pts"), h("i", (place < k ? "=" : "") + ["1st", "2nd", "3rd"][place])); })) :
      h("div.card.g-daily", art(g, ".big"), h("div.stack", h("span.badge", `Game ${party.round + 1} of ${party.games.length}`), h("h2", g.name), h("p", `${party.players[party.turn]}'s turn`),
        h("div.row.wrap", h("a.btn.primary", { href: `#/party/play/${party.round}/${party.turn}` }, ic("play"), " Play")))),
    h("div.card", table),
    h("div.row.wrap",
      done ? h("button.btn.primary", { type: "button", onclick: () => { party = { ...party, seeds: party.games.map(() => randomSeed()), round: 0, turn: 0, scores: party.games.map(() => party.players.map(() => null)), points: party.players.map(() => 0) }; location.hash = "#/party/play/0/0"; } }, "Rematch") : null,
      h("button.btn" + (done ? "" : ".ghost"), { type: "button", onclick: async () => { if (done || await confirmDialog("End the party?", "Scores of this party will be lost.", "End party", true)) { party = null; location.hash = "#/party"; dispatchEvent(new HashChangeEvent("hashchange")); } } }, done ? "New party" : "End party")));
}

function rankPoints(round) {
  const g = byId[party.games[round]], vals = party.scores[round];
  party.points = party.points.map(() => 0);
  // recompute all rounds so replays stay consistent
  for (let k = 0; k < party.games.length; k++) {
    const gg = byId[party.games[k]], vs = party.scores[k];
    const order = vs.map((v, i) => ({ v, i })).filter((x) => x.v != null).sort((a, b) => (gg.score === "high" ? b.v - a.v : a.v - b.v));
    let place = 0;
    order.forEach((x, idx) => { if (idx > 0 && x.v !== order[idx - 1].v) place = idx; party.points[x.i] += Math.max(0, 3 - place); });
  }
  return { g, vals };
}

export async function partyPlay(round, turn) {
  if (!party || round >= party.games.length || turn >= party.players.length) { location.hash = "#/party"; return h("div"); }
  party.round = round; party.turn = turn;
  const g = byId[party.games[round]];
  const mode = soloMode(g);
  document.documentElement.dataset.route = "play";
  const player = party.players[turn];
  return gameScreen(g, { mode: mode.id, diff: g.diffs ? Math.min(1, g.diffs.length - 1) : undefined, seed: party.seeds[round] }, {
    onExit: () => { location.hash = "#/party"; },
    party: {
      label: `Party · ${player}`,
      player,
      result(score, r) {
        const kind = g.score;
        party.scores[round][turn] = score == null || (r.won === false && kind !== "high") ? null : score;
        rankPoints(round);
        let nr = round, nt = turn + 1;
        if (nt >= party.players.length) { nt = 0; nr++; }
        const last = nr >= party.games.length;
        return { label: last ? "See party results" : nr !== round ? `Next game: ${byId[party.games[nr]].name} (${party.players[nt]})` : `Next: ${party.players[nt]}'s turn`,
          go: () => { party.round = nr; party.turn = nt; location.hash = last ? "#/party" : `#/party/play/${nr}/${nt}`; } };
      },
    },
  });
}
export const partyActive = () => !!party && party.round < party.games.length;
