// Music quiz: hear 5 seconds of one of your own songs, pick the title.
// Questions come from your library (plus liked and downloaded free songs,
// which need the network unless downloaded). The clip plays on its own audio
// element, so your queue is only paused, never replaced.
import { h, icon, clear, toast, celebrate } from "../core/core.js";
import * as P from "./player.js";
import { store, liked, plural } from "./store.js";
import { libraryTracks, localFile } from "./library.js";
import { isDownloaded, offlineURL, downloads } from "./offline.js";
import { pageHead, btn, emptyState, go } from "./ui.js";
import { quizPool, makeRound, clipStart, points, CLIP_SEC } from "./quizlogic.js";

const ROUNDS = 10;
const playableNow = (t) => t.kind === "local" || isDownloaded(t.id) || (navigator.onLine !== false && t.kind === "archive" && t.src);

async function clipURL(t) {
  if (isDownloaded(t.id)) { const u = await offlineURL(t.id); if (u) return { url: u, own: true }; }
  if (t.kind === "local") return { url: URL.createObjectURL(await localFile(t, true)), own: true };
  return { url: t.src, own: false };
}

export function quizPage() {
  const page = h("div.page.quiz");
  const body = h("div");
  const status = h("p.sr-only", { role: "status", "aria-live": "polite" });
  page.append(pageHead("Music quiz"), status, body);
  const audio = new Audio();
  audio.preload = "auto";
  let urlInfo = null, stopT = 0, raf = 0, pool = [], game = null, wasPlaying = false;
  const cleanup = () => {
    clearTimeout(stopT); cancelAnimationFrame(raf);
    audio.pause(); audio.removeAttribute("src"); try { audio.load(); } catch {}
    if (urlInfo && urlInfo.own) URL.revokeObjectURL(urlInfo.url);
    urlInfo = null;
  };
  // Leaving the page stops the clip and frees its file.
  const watch = setInterval(() => { if (!page.isConnected) { cleanup(); clearInterval(watch); } }, 1000);

  const best = () => store.get("quizBest", 0);
  const intro = async () => {
    const lib = await libraryTracks();
    const extra = [...liked.all(), ...(await downloads()).map((d) => d.track)].filter((t) => t && t.kind === "archive");
    pool = quizPool([...lib, ...extra]).filter(playableNow);
    clear(body);
    if (pool.length < 4) {
      body.append(emptyState("music", "Add a few songs first", pool.length ? `The quiz needs at least 4 songs it can play; you have ${pool.length}. Add music to your library, or like or download a few free songs.` : "The quiz plays 5 seconds of one of your songs and you guess which. Add music to your library (or like a few free songs) to play.",
        h("a.btn.primary", { href: "#/library" }, "Open your library"), h("a.btn", { href: "#/discover" }, "Find free music")));
      return;
    }
    body.append(h("div.card.stack",
      h("p", `Guess the song from a ${CLIP_SEC}-second clip. ${ROUNDS} rounds, 4 choices each; quick answers score more.`),
      h("p.muted.small", `${plural(pool.length, "song")} to choose from${best() ? ` · Your best: ${best()} points` : ""}. Keys 1–4 answer, Space replays the clip.`),
      h("div.row.wrap", btn("play", "Start the quiz", start, "primary"))));
  };
  const start = () => {
    wasPlaying = P.player.playing;
    if (wasPlaying) P.pause();
    game = { round: 0, score: 0, streak: 0, right: 0, recent: [] };
    next();
  };
  const next = async () => {
    cleanup();
    if (game.round >= ROUNDS) return finish();
    const q = makeRound(pool, Math.random, game.recent);
    if (!q) return finish();
    game.round++; game.recent.push(q.answer.id); game.recent = game.recent.slice(-30);
    let answered = false, t0 = 0;
    const ring = h("div.quiz-ring", { style: "--p:0" });
    const playB = h("button.icon-btn.fill.lg", { type: "button", "aria-label": "Play the clip again", html: icon("play") });
    ring.append(playB);
    const opts = h("div.quiz-opts", { role: "group", "aria-label": "Which song is it?" });
    const note = h("p.muted.small", "Loading the clip…");
    const nextB = btn("next", game.round >= ROUNDS ? "See your score" : "Next song", () => next(), "primary");
    nextB.hidden = true;
    const choose = (i) => {
      if (answered) return;
      answered = true;
      const right = i === q.correct;
      const ms = t0 ? performance.now() - t0 : 10000;
      game.streak = right ? game.streak + 1 : 0;
      const pts = points(right, ms, game.streak - 1);
      game.score += pts; if (right) game.right++;
      [...opts.children].forEach((b, k) => { b.disabled = true; b.classList.toggle("right", k === q.correct); b.classList.toggle("wrong", k === i && !right); b.setAttribute("aria-disabled", "true"); });
      const msg = right ? `Right! +${pts} points.` : `Not quite: it was "${q.answer.title}"${q.answer.artist ? " by " + q.answer.artist : ""}.`;
      note.textContent = msg; status.textContent = msg;
      // Let the song play on a little after answering, then stop.
      clearTimeout(stopT); if (!audio.paused) stopT = setTimeout(() => audio.pause(), 4000);
      nextB.hidden = false; nextB.focus();
    };
    q.options.forEach((t, i) => opts.append(h("button.btn.block", { type: "button", onclick: () => choose(i) },
      h("strong", `${i + 1}. `), h("span", t.title), t.artist ? h("span.muted", " · " + t.artist) : null)));
    const play = async () => {
      try {
        if (!urlInfo) { urlInfo = await clipURL(q.answer); audio.src = urlInfo.url; }
        const at = clipStart(q.answer.duration || audio.duration, Math.random);
        await new Promise((res) => { if (audio.readyState >= 1) res(); else { audio.onloadedmetadata = res; audio.onerror = res; } });
        if (audio.error) throw new Error("load");
        if (game.clipAt == null || game.clipFor !== q) { game.clipAt = clipStart(isFinite(audio.duration) ? audio.duration : q.answer.duration, Math.random); game.clipFor = q; }
        audio.currentTime = game.clipAt || at;
        await audio.play();
        if (!t0) t0 = performance.now();
        note.textContent = answered ? note.textContent : "Which song is this?";
        clearTimeout(stopT); cancelAnimationFrame(raf);
        const s0 = performance.now();
        const tick = () => { const p = Math.min(1, (performance.now() - s0) / (CLIP_SEC * 1000)); ring.style.setProperty("--p", p.toFixed(3)); if (p < 1 && !audio.paused) raf = requestAnimationFrame(tick); };
        tick();
        if (!answered) stopT = setTimeout(() => audio.pause(), CLIP_SEC * 1000);
      } catch (e) {
        note.textContent = e && e.code === "permission" ? e.message : "This song couldn't be played. Skipping it.";
        if (!answered) { answered = true; game.round--; setTimeout(() => { if (page.isConnected) next(); }, 1500); }
      }
    };
    playB.onclick = play;
    const onKey = (e) => {
      if (!page.isConnected) { removeEventListener("keydown", onKey); return; }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = +e.key;
      if (n >= 1 && n <= q.options.length && !answered) { e.preventDefault(); e.stopPropagation(); choose(n - 1); }
      else if (e.key === " " && e.target === document.body) { e.preventDefault(); e.stopPropagation(); play(); }
    };
    addEventListener("keydown", onKey, true);
    nextB.addEventListener("click", () => removeEventListener("keydown", onKey, true));
    clear(body).append(h("div.stack",
      h("div.quiz-score", h("span", `Round ${game.round} of ${ROUNDS}`), h("strong", `${game.score} points`), game.streak > 1 ? h("span", `🔥 ${game.streak} in a row`) : null),
      h("div.quiz-stage", ring, note), opts, h("div.row.center", nextB)));
    play();
  };
  const finish = () => {
    cleanup();
    const record = game.score > best();
    if (record) store.set("quizBest", game.score);
    store.update("quizGames", 0, (n) => n + 1);
    const msg = `${game.right} of ${game.round} right · ${game.score} points${record ? " · new best!" : ""}`;
    status.textContent = "Quiz over. " + msg;
    if (record && game.score > 0) celebrate("New best score!");
    clear(body).append(h("div.card.stack.center",
      h("h2", game.right === game.round ? "Perfect!" : game.right >= game.round * 0.7 ? "You know your music!" : "Good game"),
      h("p", msg),
      h("div.row.wrap.center", btn("history", "Play again", start, "primary"),
        wasPlaying ? btn("play", "Back to my music", () => { P.play(); go("#/now"); }) : h("a.btn", { href: "#/library" }, "Your library"))));
  };
  body.append(h("p.muted", "Loading your songs…"));
  intro().catch((e) => { console.warn(e); clear(body).append(emptyState("warning", "The quiz couldn't start", "Your library couldn't be read. Try reloading the page.")); });
  return page;
}
