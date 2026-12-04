// Shared helpers for FreeArithmetic games: the game shell (HUD, how-to
// overlay, pause-on-hidden loop, keys, effects) and pure scoring rules.
// Nothing here touches document/window at import time (node tests import it).

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const P1_KEYS = ["1", "2", "3", "4"];
export const P2_KEYS = ["7", "8", "9", "0"];

/* ------------------------------------------------------------ scoring */
// streak = the streak INCLUDING this answer (1 for a first correct answer).
export function scoreFor(streak, level = 1) {
  return 10 + 2 * (clamp(level, 1, 5) - 1) + 2 * Math.min(Math.max(streak - 1, 0), 5);
}
export function newStats(lives = null) { return { score: 0, correct: 0, wrong: 0, streak: 0, best: 0, lives }; }
// Pure: returns a new stats object after a right/wrong answer.
// Wrong answers cost a life (when the game uses lives) and reset the streak.
export function applyAnswer(s, ok, level = 1, { loseLife = true } = {}) {
  const n = { ...s };
  if (ok) { n.correct++; n.streak++; n.best = Math.max(n.best, n.streak); n.score += scoreFor(n.streak, level); }
  else { n.wrong++; n.streak = 0; if (loseLife && n.lives != null) n.lives = Math.max(0, n.lives - 1); }
  return n;
}
export const loseLife = (s) => ({ ...s, lives: s.lives == null ? null : Math.max(0, s.lives - 1), streak: 0 });
export const hearts = (n, max) => "♥".repeat(Math.max(0, n)) + "♡".repeat(Math.max(0, max - n));
export const fmtClock = (sec) => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };

// Numeric value of an answer when it has one (num, money, frac); else null.
export function numericValue(a) {
  if (!a || typeof a !== "object") return null;
  if ((a.kind === "num" || a.kind === "money") && Number.isFinite(Number(a.value))) return Number(a.value);
  if (a.kind === "frac" && Number.isFinite(a.n) && Number.isFinite(a.d) && a.d !== 0) return a.n / a.d;
  return null;
}

/* -------------------------------------------------------------- DOM */
export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
export function button(cls, html, onclick) {
  const b = el("button", cls, html);
  b.type = "button";
  if (onclick) b.addEventListener("click", onclick);
  return b;
}
export function ensureCss() {
  if (document.querySelector("link[data-gm-css]")) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = new URL("./games.css", import.meta.url).href;
  l.dataset.gmCss = "";
  document.head.append(l);
}
// Fetch an item, tolerating a throwing/odd generator.
export function safeNext(ctx) {
  for (let i = 0; i < 5; i++) {
    try {
      const it = ctx.next();
      if (it && Array.isArray(it.choices) && it.choices.length >= 2 && it.correct >= 0 && it.correct < it.choices.length) return it;
    } catch (e) { console.warn("games: next() failed", e); }
  }
  return { q: "$2 + 2$", qText: "2 + 2", a: { kind: "num", value: 4 }, choices: ["3", "4", "5", "6"], correct: 1, answerText: "4", short: true };
}

const CONFETTI = ["#f43f5e", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#14b8a6", "#facc15"];

/* ------------------------------------------------------------- shell */
// createShell(root, ctx, game, opts) builds the frame every game uses.
//   opts.capture: own the arrow keys (data-nav="capture" while playing)
//   opts.onStart(): called when the player presses Start
//   opts.typing: still deliver keys while an <input> has focus
// Returns an api; the game sets api.onKey(e) / api.onTick(dt, t) / api.onAction().
export function createShell(root, ctx, game, opts = {}) {
  ensureCss();
  root.innerHTML = "";
  root.classList.add("gm-root", "gm-g-" + game.id);
  root.classList.toggle("gm-still", !!ctx.reducedMotion);
  root.classList.toggle("gm-tv", !!ctx.tv);
  root.classList.toggle("gm-two", ctx.players === 2);
  if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
  const hudEl = el("div", "gm-hud");
  const stage = el("div", "gm-stage");
  const fx = el("div", "gm-fx");
  const overlay = el("div", "gm-overlay");
  overlay.hidden = true;
  const pauseBtn = button("gm-pausebtn", "❚❚", () => pause(true));
  pauseBtn.title = "Pause";
  pauseBtn.setAttribute("aria-label", "Pause");
  hudEl.append(el("span", "gm-hud-name", game.icon + " " + game.name), el("span", "gm-hud-stats"), pauseBtn);
  root.append(hudEl, stage, fx, overlay);
  const statsEl = hudEl.children[1];

  let raf = 0, last = 0, t = 0, running = false, paused = false, ended = false, destroyed = false;
  let tasks = [];
  const listeners = [];
  const on = (target, ev, fn, o) => { target.addEventListener(ev, fn, o); listeners.push([target, ev, fn, o]); };

  const api = {
    root, stage, fx, ctx,
    onKey: null, onTick: null, onAction: null, onPause: null,
    get time() { return t; },
    get running() { return running && !paused && !ended; },
    get ended() { return ended; },
    hud(obj) {
      const html = Object.entries(obj).filter(([, v]) => v != null && v !== "").map(([k, v]) => `<span class="gm-stat"><small>${k}</small><b>${v}</b></span>`).join("");
      if (statsEl._html !== html) { statsEl._html = html; statsEl.innerHTML = html; }
    },
    after(sec, fn) { tasks.push({ at: t + sec, fn }); },
    clearTasks() { tasks = []; },
    // Center of an element in root coordinates.
    rel(target) {
      const r = target.getBoundingClientRect(), o = root.getBoundingClientRect();
      return [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2];
    },
    burst(x, y, n) { burst(x, y, n); },
    burstAt(target, n) { const [x, y] = api.rel(target); burst(x, y, n); },
    float(x, y, text, cls = "") {
      const f = el("div", "gm-float " + cls, text);
      f.style.left = x + "px"; f.style.top = y + "px";
      fx.append(f);
      setTimeout(() => f.remove(), 1000);
    },
    flash(target, cls, ms = 450) { target.classList.add(cls); setTimeout(() => target.classList.remove(cls), ms); },
    focusRoot() { root.focus({ preventScroll: true }); },
    start, pause, end, destroy, showOverlay, hideOverlay, on,
  };

  function burst(x, y, n) {
    if (ctx.reducedMotion || destroyed) return;
    const count = n != null ? n : ctx.lowEnd ? 7 : 22;
    for (let i = 0; i < count; i++) {
      const p = el("i", "gm-confetti" + (i % 3 === 0 ? " gm-c-round" : i % 5 === 0 ? " gm-c-star" : ""));
      p.style.left = x + "px"; p.style.top = y + "px";
      p.style.background = CONFETTI[i % CONFETTI.length];
      fx.append(p);
      const ang = Math.random() * Math.PI * 2, dist = 40 + Math.random() * 90;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 30;
      if (p.animate) {
        const a = p.animate([
          { transform: "translate(-50%,-50%) rotate(0deg) scale(1)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${Math.random() * 540 - 270}deg) scale(.9)`, opacity: 1, offset: 0.6 },
          { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 60}px)) rotate(${Math.random() * 720}deg) scale(.6)`, opacity: 0 },
        ], { duration: 700 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.4,1)" });
        a.onfinish = () => p.remove();
      } else setTimeout(() => p.remove(), 900);
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    if (!running || paused || ended) return;
    t += dt;
    if (tasks.length) {
      const due = tasks.filter((k) => k.at <= t);
      if (due.length) { tasks = tasks.filter((k) => k.at > t); for (const k of due) { try { k.fn(); } catch (e) { console.error(e); } if (ended) return; } }
    }
    if (api.onTick) api.onTick(dt, t);
  }

  function setCapture(onOff) {
    if (!opts.capture) return;
    if (onOff) root.dataset.nav = "capture"; else delete root.dataset.nav;
  }
  function showOverlay(content, focusSel) {
    overlay.innerHTML = "";
    overlay.append(content);
    overlay.hidden = false;
    setCapture(false);
    const f = (focusSel && overlay.querySelector(focusSel)) || overlay.querySelector("button");
    if (f) setTimeout(() => { if (!destroyed) f.focus({ preventScroll: true }); }, 30);
  }
  function hideOverlay() { overlay.hidden = true; overlay.innerHTML = ""; setCapture(true); }

  function howToCard() {
    const card = el("div", "gm-card");
    card.append(el("div", "gm-card-art", game.art || ""), el("h2", "", game.icon + " " + game.name));
    card.append(el("p", "gm-howto", game.howTo));
    const tips = [];
    if (opts.controls) tips.push(opts.controls(ctx));
    if (tips.length) card.append(el("p", "gm-tips", tips.join("<br>")));
    const go = button("gm-btn gm-primary gm-start", ctx.players === 2 ? "Start · 2 players" : "Start", () => { hideOverlay(); begin(); });
    card.append(go);
    return card;
  }
  function begin() {
    running = true; last = 0;
    if (opts.capture) api.focusRoot();
    try { ctx.sfx && ctx.sfx("level"); } catch {}
    opts.onStart && opts.onStart();
  }
  function start() { showOverlay(howToCard(), ".gm-start"); }

  function pause(want = true) {
    if (ended || !running || destroyed || want === paused) return;
    paused = want;
    api.onPause && api.onPause(paused);
    if (paused) {
      const card = el("div", "gm-card");
      card.append(el("h2", "", "Paused"), el("p", "gm-howto", game.howTo));
      card.append(button("gm-btn gm-primary", "Resume", () => pause(false)));
      showOverlay(card);
    } else {
      hideOverlay();
      last = 0;
      if (opts.capture) api.focusRoot();
    }
  }

  function end(result) {
    if (ended || destroyed) return;
    ended = true;
    running = false;
    setCapture(false);
    const r = { score: 0, correct: 0, wrong: 0, timeMs: Math.round(t * 1000), winner: null, ...result };
    try { ctx.sfx && ctx.sfx(r.lost ? "lose" : "win"); } catch {}
    delete r.lost;
    try { ctx.end(r); } catch (e) { console.error(e); }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    running = false;
    cancelAnimationFrame(raf);
    for (const [tg, ev, fn, o] of listeners) tg.removeEventListener(ev, fn, o);
    listeners.length = 0;
    tasks = [];
    delete root.dataset.nav;
    root.innerHTML = "";
    root.classList.remove("gm-root", "gm-g-" + game.id, "gm-still", "gm-tv", "gm-two");
  }

  on(window, "keydown", (e) => {
    if (destroyed || !root.isConnected || ended || !running || paused) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target;
    if (!opts.typing && tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
    if (document.querySelector(".backdrop")) return; // a core dialog is open
    if (api.onKey && api.onKey(e) === true) e.preventDefault();
  });
  on(window, "keyup", (e) => { if (api.onKeyUp && running) api.onKeyUp(e); });
  on(document, "visibilitychange", () => { if (document.hidden) pause(true); });
  // Gamepad A / remote OK on the focused game root arrives as a synthetic click.
  on(root, "click", (e) => { if (e.target === root && e.detail === 0 && api.running && api.onAction) api.onAction(); });
  raf = requestAnimationFrame(frame);
  return api;
}

// A row/grid of answer buttons for an item.
//   keys: labels shown on the buttons (e.g. ["1","2","3","4"]) or null
export function choiceGrid(item, ctx, { keys = null, onPick, cls = "" } = {}) {
  const grid = el("div", "gm-choices " + cls + (item.choices.length === 3 ? " gm-c3" : ""));
  const buttons = item.choices.map((c, i) => {
    const b = button("gm-choice", (keys && keys[i] != null ? `<kbd class="gm-key">${keys[i]}</kbd>` : "") + `<span class="gm-ctext">${ctx.math(c)}</span>`, () => onPick && onPick(i));
    b.dataset.i = i;
    grid.append(b);
    return b;
  });
  return {
    el: grid, buttons,
    lock(on = true) { buttons.forEach((b) => { b.disabled = on; }); },
    reveal(picked) {
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (i === item.correct) b.classList.add("gm-right");
        else if (i === picked) b.classList.add("gm-wrong");
        else b.classList.add("gm-dim");
      });
    },
  };
}
