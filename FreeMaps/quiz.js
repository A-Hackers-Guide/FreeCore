// Geo quiz / learn mode (#/quiz): "Where is this capital?" (tap the map, scored
// by distance), "What's the capital of…?" and "Which country is this?"
// (multiple choice, easy with a TV remote). Uses the on-device country table
// and a label-free relief map so the answers aren't printed on the map.
import { h, clear, fmt, haptic, device } from "../core/core.js";
import { haversine } from "./geo.js";
import { app, ico, header, distText, pinMarker, dotMarker } from "./ui.js";
import { COUNTRIES } from "./countries.js";
import { flag } from "./travel.js";

const ROUNDS = 10;
const MODES = {
  where: { label: "Where is this capital?", icon: "place", hint: "Tap the map where you think it is" },
  capital: { label: "Capital of…", icon: "flag", hint: "Pick the right capital" },
  country: { label: "Which country?", icon: "globe", hint: "A capital is marked on the map" },
};
const REGIONS = { world: "World", Europe: "Europe", Asia: "Asia", Africa: "Africa", Americas: "Americas", Oceania: "Oceania" };
const SKIP = new Set(["PS", "IL", "TW", "XK", "EH", "VA"]); // contested or trivial capitals left out of the quiz
const pool = (region) => COUNTRIES.filter((c) => !SKIP.has(c[0]) && (region === "world" || (region === "Americas" ? /America/.test(c[11]) : c[11] === region)))
  .map((c) => ({ code: c[0], name: c[1], capital: c[2], lat: c[3], lon: c[4], pop: c[5], cont: c[11] }));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Bigger countries first come up more often (so it starts friendly).
const pickQuestions = (list) => shuffle(list).sort((a, b) => (Math.random() < 0.6 ? b.pop - a.pop : 0)).slice(0, Math.min(ROUNDS, list.length));
export const distanceScore = (m) => (m < 50000 ? 1000 : Math.round(1000 * Math.exp(-(m - 50000) / 1200000)));
const REGION_BOUNDS = { world: [-150, -50, 160, 70], Europe: [-25, 34, 45, 70], Asia: [25, -10, 150, 55], Africa: [-20, -36, 52, 38], Americas: [-130, -55, -30, 60], Oceania: [110, -48, 180, 10] };

export function quizView(params, query, isCurrent) {
  app.view("quiz", "half");
  app.setSearchText("");
  const map = app.map;
  const prevLayer = map.layer.id;
  const S = { mode: app.store.get("quizMode", "where"), region: app.store.get("quizRegion", "world"), qs: [], i: 0, score: 0, answered: false, guess: null, results: [] };
  let marks = [];
  const body = h("div.fm-quizbody");
  const node = h("div.fm-quiz", header("Geo quiz", { sub: "Learn the world's countries and capitals", onClose: app.back }), body);
  app.root.classList.add("quizzing");

  map.addLayer({
    id: "quiz", z: 30,
    draw(ctx, m) {
      if (!S.answered || !S.guess) return;
      const q = S.qs[S.i];
      const a = m.project(S.guess[0], S.guess[1]), b = m.project(q.lon, q.lat);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      ctx.setLineDash([8, 6]); ctx.lineWidth = 3; ctx.strokeStyle = "#111"; ctx.stroke(); ctx.setLineDash([]);
    },
  });
  const clearMarks = () => { marks.forEach((mk) => mk.remove()); marks = []; };
  const mark = (lon, lat, el, z = 5) => marks.push(map.addMarker({ lon, lat, el, z }));
  const fitRegion = () => map.fitBounds(REGION_BOUNDS[S.region] || REGION_BOUNDS.world, { padding: app.padding(), maxZoom: 5 });

  const start = () => {
    S.qs = pickQuestions(pool(S.region)); S.i = 0; S.score = 0; S.results = [];
    app.store.set("quizMode", S.mode); app.store.set("quizRegion", S.region);
    map.setLayer("physical");
    ask();
  };
  const options = (q, key) => {
    const others = shuffle(pool(S.region).filter((c) => c.code !== q.code)).slice(0, 3);
    return shuffle([q, ...others]).map((c) => ({ c, label: key === "capital" ? c.capital : c.name, right: c.code === q.code }));
  };
  const ask = () => {
    S.answered = false; S.guess = null; clearMarks(); map.redraw();
    const q = S.qs[S.i];
    const M = MODES[S.mode];
    const progress = h("div.fm-quizprog", h("span", `Question ${S.i + 1} of ${S.qs.length}`), h("b", `${S.score.toLocaleString()} points`));
    if (S.mode === "where") {
      fitRegion();
      clear(body).append(progress,
        h("div.fm-quizq", h("span.muted.small", "Where is"), h("h3", q.capital), h("span.muted", `the capital of ${q.name} ${flag(q.code)}`)),
        h("p.muted.small.fm-hint", ico("info"), h("span", device.form === "tv" || device.input === "gamepad" ? "Press “Move the map”, use the arrows to put the cross on the spot, then OK." : M.hint + ". Zoom in for more precision.")),
        h("div.fm-actions", h("button.btn", { type: "button", onclick: () => { const [lon, lat] = map.getCenter(); answerWhere(lon, lat); } }, ico("myLocation"), h("span", "Guess at the map center")),
          h("button.btn.ghost", { type: "button", onclick: () => answerWhere(null) }, h("span", "Skip"))));
      return;
    }
    if (S.mode === "country") { map.easeTo({ center: [q.lon, q.lat], zoom: 3.2, duration: 700 }); mark(q.lon, q.lat, pinMarker("info", { color: "#e0405e", title: "Which country is this?" })); }
    else fitRegion();
    const opts = options(q, S.mode === "capital" ? "capital" : "country");
    const grid = h("div.fm-quizopts", opts.map((o) => h("button.btn.fm-quizopt", { type: "button", onclick: (e) => answerChoice(o, opts, e.currentTarget) }, o.label)));
    clear(body).append(progress,
      S.mode === "capital" ? h("div.fm-quizq", h("span.muted.small", "What is the capital of"), h("h3", `${q.name} ${flag(q.code)}`)) : h("div.fm-quizq", h("span.muted.small", "This marker is on a capital city."), h("h3", "Which country is it in?")),
      grid);
    setTimeout(() => grid.querySelector("button")?.focus({ preventScroll: true }), 50);
  };
  const reveal = (q, text, pts, good) => {
    S.answered = true; S.score += pts; S.results.push({ q, pts });
    haptic(good ? "success" : "warn");
    const next = h("button.btn.primary", { type: "button", onclick: () => { S.i++; S.i < S.qs.length ? ask() : finish(); } }, h("span", S.i + 1 < S.qs.length ? "Next question" : "See your score"), ico("back", "fm-next"));
    body.querySelector(".fm-quizfeedback")?.remove();
    body.querySelector(".fm-actions")?.remove();
    body.append(h("div.fm-quizfeedback" + (good ? ".good" : ".bad"), { role: "status" }, h("b", text), h("span", `+${pts} points`)), h("div.fm-actions", next));
    body.querySelectorAll(".fm-quizopt").forEach((b) => (b.disabled = true));
    setTimeout(() => next.focus({ preventScroll: true }), 60);
  };
  const answerWhere = (lon, lat) => {
    if (S.answered) return;
    const q = S.qs[S.i];
    mark(q.lon, q.lat, pinMarker("flag", { color: "#1f9d6b", title: q.capital }), 6);
    if (lon == null) { reveal(q, `${q.capital} is here.`, 0, false); app.focus(q.lon, q.lat, 4); return; }
    S.guess = [lon, lat];
    mark(lon, lat, dotMarker("start", "Your guess"), 5);
    const d = haversine([lon, lat], [q.lon, q.lat]), pts = distanceScore(d);
    const lons = [lon, q.lon], lats = [lat, q.lat];
    app.fitBounds([Math.min(...lons) - 1, Math.min(...lats) - 1, Math.max(...lons) + 1, Math.max(...lats) + 1], 6);
    reveal(q, d < 50000 ? `Spot on! ${q.capital} is right there.` : `${distText(d)} from ${q.capital}.`, pts, pts >= 600);
  };
  const answerChoice = (o, opts, btn) => {
    if (S.answered) return;
    const q = S.qs[S.i];
    btn.classList.add(o.right ? "right" : "wrong");
    if (!o.right) body.querySelectorAll(".fm-quizopt").forEach((b, k) => { if (opts[k].right) b.classList.add("right"); });
    if (S.mode === "capital") { mark(q.lon, q.lat, pinMarker("flag", { color: "#1f9d6b", title: q.capital }), 6); app.focus(q.lon, q.lat, 4); }
    reveal(q, o.right ? "Correct!" : S.mode === "capital" ? `It's ${q.capital}.` : `It's ${q.name} — the city is ${q.capital}.`, o.right ? 1000 : 0, o.right);
  };
  app.onMapClick = (e) => { if (S.mode !== "where" || !S.qs.length || S.answered) return true; answerWhere(e.lngLat[0], e.lngLat[1]); return true; };
  app.onMapEnter = (lon, lat) => { if (S.mode === "where" && S.qs.length && !S.answered) { answerWhere(lon, lat); return true; } return !!S.qs.length; };

  const finish = () => {
    clearMarks(); S.answered = false; map.redraw();
    const max = S.qs.length * 1000, key = `quizBest:${S.mode}:${S.region}`, best = app.store.get(key, 0), isBest = S.score > best;
    if (isBest) app.store.set(key, S.score);
    clear(body).append(
      h("div.fm-quizdone", h("span.fm-quizbig", `${Math.round(S.score / max * 100)}%`), h("b", `${S.score.toLocaleString()} of ${max.toLocaleString()} points`),
        h("span.muted", isBest ? "New best score!" : best ? `Your best: ${best.toLocaleString()}` : "")),
      h("div.list", S.results.map((r) => h("div.item", h("span.fm-flag", flag(r.q.code)), h("span.meta", h("span.title", r.q.name), h("span.sub", r.q.capital)), h("b", String(r.pts))))),
      h("div.fm-actions", h("button.btn.primary", { type: "button", onclick: start }, ico("replay10"), h("span", "Play again")), h("button.btn", { type: "button", onclick: menuScreen }, h("span", "Change quiz"))));
    setTimeout(() => body.querySelector(".btn.primary")?.focus({ preventScroll: true }), 60);
  };
  const menuScreen = () => {
    S.qs = []; clearMarks(); map.redraw();
    map.setLayer("physical"); fitRegion();
    clear(body).append(
      h("div.fm-sec", "Quiz"),
      h("div.list.fm-quizmodes", Object.entries(MODES).map(([k, M]) => h("button.item" + (S.mode === k ? ".on" : ""), { type: "button", "aria-pressed": String(S.mode === k), onclick: () => { S.mode = k; menuScreen(); } },
        h("span.thumb", ico(M.icon)), h("span.meta", h("span.title", M.label), h("span.sub", M.hint)), S.mode === k ? ico("check") : null))),
      h("div.fm-sec", "Region"),
      h("div.chips.wrap.fm-quizregions", Object.entries(REGIONS).map(([k, l]) => h("button.chip" + (S.region === k ? ".on" : ""), { type: "button", "aria-pressed": String(S.region === k), onclick: () => { S.region = k; menuScreen(); } }, l))),
      h("div.fm-actions", h("button.btn.primary", { type: "button", onclick: start }, ico("play"), h("span", `Start (${Math.min(ROUNDS, pool(S.region).length)} questions)`))),
      (() => { const b = app.store.get(`quizBest:${S.mode}:${S.region}`, 0); return b ? h("p.muted.small.fm-hint", `Best score here: ${b.toLocaleString()} points`) : null; })(),
      h("p.muted.small.fm-credit", "Country data from Wikidata (CC0). Relief map © Esri."));
    setTimeout(() => body.querySelector(".btn.primary")?.focus({ preventScroll: true }), 60);
  };
  app.onLeave(() => { clearMarks(); map.removeLayer("quiz"); app.onMapEnter = null; app.root.classList.remove("quizzing"); map.setLayer(prevLayer); app.refreshTheme && app.refreshTheme(); });
  menuScreen();
  void fmt;
  return node;
}
