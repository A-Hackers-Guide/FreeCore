// The game screen: canvas, loop, HUD, pause / game-over overlays, input,
// saving, scores and badges. Every game module plugs into this.
//
// ── Game module contract (games/<id>.js, default export) ───────────────────
//   {
//     size: [w, h] | (aspect) => [w, h],  // logical canvas size; letterboxed to fit
//     realtime: true,                     // update(dt) every frame + pause on blur
//     touch: "dpad+a",                    // on-screen controls (see input.js); "none" for pointer games
//     labels: { a: "Fire" },              // touch button labels
//     swipe: true,                        // swipes on the canvas become direction presses
//     textInput: true,                    // game wants raw keys via inst.key(e) (word games)
//     create(ctx, saved) → instance
//   }
//   instance: {
//     update(dt)            // seconds, capped at 0.05. Called every frame while not paused.
//     draw(g)               // g = 2D context already scaled to logical units. Called every frame
//                           // for realtime games, otherwise after ctx.dirty() / while inst.animating.
//     button(b, p, repeat)  // b: up down left right a b c; p: player 0/1; repeat: auto-repeat press
//     release?(b, p)
//     pointer?(type, x, y, e)  // "down" | "move" | "up", logical coords
//     key?(e) → true if handled (only with textInput, or for extra keys)
//     serialize?() → JSON   // enables Continue; call ctx.save() after each move
//     pause?() / resume?()  destroy?()
//     animating?: bool      // keep drawing while true
//   }
//   ctx: { W, H, g, canvas, mode, modeDef, players, diff (index), diffName, daily, seed, rng,
//          lowFx, colors, time (s, excl. pauses), held(b, p), hud({Score: 10}), sfx(name, opts),
//          haptic(kind), dirty(), save(), end(result), badge(id), toast(msg), later(fn, ms),
//          paused(), over(), restart(), music,
//          pal (colour-blind aware palette, lib/palette.js), opt(id) (game setting from meta.settings),
//          lefty (left-handed layout wanted), bigUI (VR / couch: larger targets), profile (player name),
//          ghost.load(key) → Promise<data|null> / ghost.save(key, data) (best-run replays),
//          beat (score from a "beat my score" link, or null), tv (couch / remote mode),
//          names (player names for pass-and-play, from the device's profiles, 6 long), celebrate(msg) (confetti + toast),
//          announce(text, { assertive }) (screen-reader live region: moves, turns, results),
//          reducedMotion (true when animations should be calm: skip shakes / long tweens) }
//   The runner itself announces game start, pause / resume, changes of HUD "Turn" / "Score"-like
//   fields (throttled) and the result, so every game says something useful to a screen reader.
//   A first-run tour (core onboarding) runs before create() the first time a game is opened; it uses
//   meta.tour (one-paragraph rules) or the first help lines, plus keys / touchHelp / padHelp.
//   ctx.end({ won: true }) and new bests get confetti automatically (pass quiet: true to skip).
//   ctx.end({ won: true|false|undefined, score, title, detail }) finishes the game: records
//   stats/scores/daily, shows the game-over overlay (play again, share, send to FreeMessenger).
import { h, icon, iconBtn, keepAwake, device, haptic, toast, shareOrCopy, sendToMessenger, dialog, clear, celebrate, onboarding } from "../../core/core.js";
import { mulberry32, randomSeed, dailySeed, todayKey } from "./rng.js";
import * as data from "./data.js";
import { sfx, music } from "./audio.js";
import { createInput, touchControls } from "./input.js";
import { palette } from "./palette.js";
import { cancelCompute } from "./worker.js";
import { cleanSave, restoreState, guardRestored } from "./safe.js";
import { fmtTime, fmtValue, playRoute, challengeCard, resultCard, inviteCard, playCard, pickCard, sendCard, sendLabel, picking, cleanFrom, friendName } from "./cards.js";
export { fmtTime, fmtValue };

// Developer mode (localStorage "freegames.dev" = "1", or ?dev=1 in the URL): keeps the games'
// test hooks (debug / dbg / _solve / _auto …) on the instance for automated tests. Off for players.
export const DEV = (() => { try { return localStorage.getItem("freegames.dev") === "1" || /[?&]dev=1/.test(location.search); } catch { return false; } })();
const HOOK = /^(_|debug$|dbg$)/;
export function stripTestHooks(inst) {
  if (!inst || DEV) return inst;
  for (const k of Object.keys(inst)) if (HOOK.test(k)) { try { delete inst[k]; } catch {} }
  return inst;
}

let current = null;
export const currentGame = () => current;
export function stopGame() { if (current) { const c = current; current = null; c.quit(); } }

export function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => (cs.getPropertyValue(n) || d).trim() || d;
  return { bg: v("--bg", "#0f1115"), panel: v("--panel", "#171a20"), panel2: v("--panel-2", "#232730"), text: v("--text", "#e8eaee"), muted: v("--muted", "#9097a3"), line: v("--line", "#262a32"), accent: v("--accent", "#e5484d") };
}
export const lowFx = () => data.mem.settings.effects === "low" || (data.mem.settings.effects === "auto" && (device.lowEnd || document.documentElement.hasAttribute("data-lowend")));
const showTouch = () => { const t = data.mem.settings.touch; return t === "always" || (t !== "never" && (device.touch || device.input === "touch")); };

// Builds and runs a game screen. opts: { mode, diff, daily, seed, resume }
export async function gameScreen(meta, opts = {}, { onExit, party } = {}) {
  stopGame();
  const mod = await meta.load();
  const def = mod.default;
  const dropSave = (why) => dropSaveFor(meta, why);
  // A save (or a link) can come from anywhere (a restored backup, a hand-edited file): the envelope
  // is checked here and the state in create() (lib/safe.js); anything wrong starts a fresh game.
  const rawSave = opts.resume ? data.getSave(meta.id) : null;
  const saved = rawSave ? cleanSave(rawSave, meta) : null;
  if (rawSave && !saved) dropSave("bad envelope");
  const okMode = (m) => typeof m === "string" && (meta.modes?.length ? meta.modes.some((x) => x.id === m) : m === "solo");
  const modeId = saved?.mode || (okMode(opts.mode) ? opts.mode : null) || meta.modes?.[0]?.id || "solo";
  const modeDef = meta.modes?.find((m) => m.id === modeId) || { id: modeId, label: "", players: 1 };
  const okDiff = (d) => Number.isInteger(d) && d >= 0 && d < (meta.diffs?.length || 1);
  const diff = saved ? saved.diff : okDiff(opts.diff) ? opts.diff : meta.diffs ? Math.min(1, meta.diffs.length - 1) : 0;
  const daily = saved ? !!saved.daily : !!opts.daily;
  const seed = saved?.seed ?? (daily ? dailySeed(meta.id) : opts.seed != null && isFinite(Number(opts.seed)) ? Number(opts.seed) >>> 0 : randomSeed());
  const challenge = opts.seed != null && !daily;
  const beat = opts.beat != null && opts.beat !== "" && isFinite(Number(opts.beat)) && Math.abs(Number(opts.beat)) <= 1e12 ? Number(opts.beat) : null;
  const beatFrom = beat != null ? cleanFrom(opts.from) : "";
  data.touchRecent(meta.id);
  data.rememberChoice(meta.id, modeId, meta.diffs ? diff : null);

  /* ---------------------------------------------------------------- DOM */
  const hud = h("div.gs-hud", { "aria-live": "off" });
  const pauseBtn = iconBtn("pause", "Pause (Esc)", () => togglePause());
  const soundBtn = iconBtn("volume", "Sound", () => { data.setSetting("sound", !data.mem.settings.sound); syncSound(); });
  const syncSound = () => { soundBtn.classList.toggle("off", !data.mem.settings.sound); soundBtn.title = data.mem.settings.sound ? "Sound on" : "Sound off"; };
  const canvas = h("canvas.gs-canvas", { "aria-label": meta.name + " game area" });
  const overlay = h("div.gs-overlay", { hidden: true });
  // Screen-reader live regions (the canvas itself is opaque to assistive tech).
  const live = h("div.sr-only", { role: "status", "aria-live": "polite", "aria-atomic": "true" });
  const liveA = h("div.sr-only", { role: "alert", "aria-live": "assertive", "aria-atomic": "true" });
  const stage = h("div.gs-stage", { tabindex: "0", role: "application", "aria-roledescription": "game", "aria-label": meta.name + (meta.keys?.length ? ". Keys: " + meta.keys.slice(0, 4).map(([k, d]) => k + " " + d).join(", ") : "") }, canvas, overlay, live, liveA);
  const titleEl = h("div.gs-title", h("b", meta.name), h("span.small.muted", [party ? party.label : null, daily ? "Daily " + todayKey() : beat != null ? "Beat " + fmtValue(meta, beat) + (beatFrom ? " (" + beatFrom + ")" : "") : challenge ? "Challenge" : null, modeDef.label && meta.modes?.length > 1 ? modeDef.label : null, meta.diffs ? meta.diffs[diff] : null].filter(Boolean).join(" · ")));
  const bar = h("header.gs-bar",
    iconBtn("back", "Back to " + meta.name, () => exit()),
    titleEl, hud,
    h("div.gs-actions",
      iconBtn("info", "How to play", () => { if (!paused && def.realtime) togglePause(true); helpDialog(meta); }),
      soundBtn, pauseBtn,
      iconBtn("fullscreen", "Full screen", () => toggleFullscreen())));
  const root = h("div.gs" + (data.mem.settings.lefty ? ".lefty" : ""), { dataset: { nav: "capture", game: meta.id } }, bar, stage);
  syncSound();
  // A challenge from a friend's card: "<from> scored N. Can you beat it?" (plain text; the name went
  // through linkOpts() and cleanFrom()). It floats over the top of the board and goes away by itself.
  const challengeText = beat != null ? `${beatFrom || "A friend"} ${meta.score === "time" ? "finished in" : "scored"} ${fmtValue(meta, beat)}. Can you beat it?` : "";
  let banner = null, bannerT = 0;
  const hideBanner = () => { clearTimeout(bannerT); if (banner) { banner.remove(); banner = null; } };
  if (challengeText) {
    banner = h("div.gs-challenge", { role: "status" }, h("span", challengeText),
      h("button.icon-btn.gs-challenge-x", { type: "button", "aria-label": "Hide", title: "Hide", html: icon("close"), onclick: (e) => { e.stopPropagation(); hideBanner(); stage.focus({ preventScroll: true }); } }));
    stage.append(banner);
  }

  /* ------------------------------------------------------------- state */
  let inst = null, raf = 0, last = 0, paused = false, over = false, alive = true, dirtyF = true, W = 100, H = 100, saveTimer = 0;
  let lastCard = null; // the best card for the finished game (palette command "Challenge a friend")
  let guarded = false; // true while the instance came from a saved state (see restoredFailed)
  const seedRef = { v: seed };
  const curSeed = () => seedRef.v;
  const timers = new Set();
  const lastToast = { m: "", t: 0 };
  const g = canvas.getContext("2d");

  const input = createInput({
    split: !!modeDef.split,
    onPress(b, p, repeat) {
      if (!alive) return;
      if (b === "pause") { if (!repeat) togglePause(); return; }
      if (over || paused) return;
      inst && inst.button && inst.button(b, p, repeat);
      dirtyF = true;
    },
    onRelease(b, p) { if (!paused && !over && inst && inst.release) inst.release(b, p); },
    onKey(e) {
      if (!inst || paused || over || !inst.key) return false;
      if (e.key === "Escape") return false;
      const r = inst.key(e);
      if (r) dirtyF = true;
      return r;
    },
  });
  const controls = showTouch() ? touchControls(typeof def.touch === "function" ? def.touch(modeId) : def.touch, input, { players: modeDef.split ? 2 : 1, labels: typeof def.labels === "function" ? def.labels(modeId) : def.labels }) : null;
  if (controls) { root.append(controls); root.classList.add("has-touch"); }

  const ctx = {
    meta, mode: modeId, modeDef, players: modeDef.players || 1, diff, diffName: meta.diffs ? meta.diffs[diff] : "", daily,
    get seed() { return seedRef.v; },
    rng: mulberry32(seed), lowFx: lowFx(), colors: themeColors(), time: 0, g, canvas, music,
    pal: palette(data.mem.settings.palette), opt: (k) => data.gameOpt(meta, k), lefty: !!data.mem.settings.lefty,
    bigUI: !!data.mem.settings.bigUI || device.form === "vr" || device.form === "tv", tv: device.form === "tv" || !!device.tenFoot,
    profile: party ? party.player : data.profileName(), beat,
    // Names for multi-player (pass-and-play) modes: the device's player profiles, padded to 6.
    names: (() => { const n = data.mem.profiles.map((p) => p.name); for (let i = n.length; i < 6; i++) n.push("Player " + (i + 1)); return n; })(),
    celebrate: (msg) => celebrate(msg, { colors: [meta.color, "#ffd43b", "#ffffff", "#4dabf7"] }),
    announce: (t, o) => announce(t, o),
    get reducedMotion() { return document.documentElement.hasAttribute("data-reducemotion"); },
    ghost: { load: (k) => data.loadGhost(meta.id, k), save: (k, v) => data.saveGhost(meta.id, k, v) },
    get W() { return W; }, get H() { return H; },
    held: (b, p = 0) => input.held(b, p),
    hud: (obj) => renderHud(obj),
    sfx: (n, o) => sfx(n, o),
    // no buzz before the player has touched the page (browsers block it and log a warning)
    haptic: (k) => { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; haptic(k); },
    dirty: () => { dirtyF = true; },
    save: () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); },
    end: (r) => finish(r || {}),
    badge: (id) => { const b = data.unlockBadge(meta, id); if (b) { toast("Badge unlocked: " + b.label); sfx("power"); } return b; },
    toast: (m, o) => { const now = performance.now(); if (m === lastToast.m && now - lastToast.t < 2500) return; lastToast.m = m; lastToast.t = now; toast(m, o); }, // same message twice in a row is dropped
    // (timers of a replaced instance are always cleared, so `guarded` here means "this restored game")
    later: (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!alive) return; if (guarded) { try { fn(); } catch (err) { restoredFailed(err); } } else fn(); }, ms); timers.add(t); return t; },
    paused: () => paused,
    over: () => over,
    restart: () => restart(),
    resetClock: (t = 0) => { ctx.time = t; },
  };

  // announce(): queued, de-duplicated text for the live region. Repeating the same text forces a
  // re-read by adding a zero-width space.
  let liveLast = "", liveT = 0, liveQ = [], hudPrev = {}, hudTimer = 0, liveTimer = 0;
  function announce(text, { assertive = false } = {}) {
    if (!text || !alive) return;
    text = String(text).slice(0, 240);
    const el = assertive ? liveA : live;
    const now = performance.now();
    if (!assertive && now - liveT < 700) { liveQ.push(text); if (liveQ.length > 3) liveQ.shift(); clearTimeout(liveTimer); liveTimer = setTimeout(flushLive, 750); return; }
    el.textContent = text === liveLast ? text + "​" : text;
    liveLast = text; liveT = now;
  }
  function flushLive() { if (!liveQ.length) return; const t = liveQ.join(". "); liveQ = []; liveT = 0; announce(t); }
  const HUD_SAY = /^(turn|score|you|p1|p2|player|lives|level|moves|round|to move|black|white|bots|computer|phase|mistakes|took|words|stones)$/i;
  function renderHud(obj) {
    // speak the HUD fields that matter (turn, score...), a moment after they settle
    const changed = [];
    for (const [k, v] of Object.entries(obj || {})) if (v != null && v !== "" && HUD_SAY.test(k) && hudPrev[k] !== String(v)) changed.push(k + " " + v);
    hudPrev = Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [k, String(v)]));
    if (changed.length && !def.realtime) { clearTimeout(hudTimer); hudTimer = setTimeout(() => announce(changed.join(", ")), 400); }
    clear(hud);
    for (const [k, v] of Object.entries(obj || {})) if (v != null && v !== "") hud.append(h("div.gs-stat", h("span", k), h("b", String(v))));
  }

  /* ------------------------------------------------------------ sizing */
  function computeSize() {
    const r = stage.getBoundingClientRect();
    const aspect = r.width > 0 && r.height > 0 ? r.width / r.height : 1;
    const s = typeof def.size === "function" ? def.size(aspect, ctx) : def.size || [480, 640];
    W = s[0]; H = s[1];
  }
  function layout() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const scale = Math.min(r.width / W, r.height / H);
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, ctx.lowFx ? 1.25 : 2.5);
    canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
    canvas.width = Math.max(1, Math.round(cw * dpr)); canvas.height = Math.max(1, Math.round(ch * dpr));
    dirtyF = true;
  }
  // Rotation / window resize: re-letterbox at once; if the game picks its logical size from the
  // aspect ratio and that size changed, a turn-based game with a save is rebuilt from its own
  // serialized state (same as Continue), so its layout fits the new shape. Realtime games keep
  // their logical size (letterboxed) so physics and positions never jump mid-play.
  let reflowT = 0;
  function onResize() {
    layout();
    clearTimeout(reflowT);
    reflowT = setTimeout(reflow, 250);
  }
  function reflow() {
    if (!alive || !inst || over || typeof def.size !== "function" || def.realtime || !inst.serialize || def.reflow === false) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = def.size(r.width / r.height, ctx);
    if (!s || (s[0] === W && s[1] === H)) return;
    let state;
    try { state = JSON.parse(JSON.stringify(inst.serialize())); } catch { return; }
    if (state == null) return; // nothing to rebuild from (e.g. a menu screen): keep letterboxing
    cancelCompute();
    try { inst.destroy && inst.destroy(); } catch {}
    for (const t of timers) clearTimeout(t);
    timers.clear();
    const keepTime = ctx.time;
    W = s[0]; H = s[1];
    layout();
    g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const rs = restoreState(def, ctx, state, { onDrop: (why) => console.warn("FreeGames: reflow failed", why) });
    inst = rs.inst;
    guarded = rs.restored;
    if (guarded) guardRestored(inst, restoredFailed);
    stripTestHooks(inst);
    ctx.time = keepTime;
    if (paused && inst.pause) inst.pause();
    dirtyF = true;
  }
  const ro = "ResizeObserver" in window ? new ResizeObserver(() => onResize()) : null;

  /* ------------------------------------------------------------- loop */
  function frame(t) {
    if (banner && !bannerT && inst && !over) bannerT = setTimeout(hideBanner, 9000);
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    input.pollPads(t, !paused && !over);
    if (!inst) return;
    if (!paused && !over) {
      ctx.time += dt;
      inst.update && inst.update(dt);
    }
    if (def.realtime || dirtyF || inst.animating || over) {
      dirtyF = false;
      g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      inst.draw(g);
    }
  }

  /* -------------------------------------------------------- pointer */
  let down = null;
  const toLogical = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
  canvas.addEventListener("pointerdown", (e) => {
    if (paused || over || !inst) return;
    e.preventDefault();
    stage.focus({ preventScroll: true });
    canvas.setPointerCapture?.(e.pointerId);
    const [x, y] = toLogical(e);
    down = { x, y, t: performance.now(), id: e.pointerId };
    inst.pointer && inst.pointer("down", x, y, e);
    dirtyF = true;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (paused || over || !inst || !inst.pointer) return;
    const [x, y] = toLogical(e);
    inst.pointer("move", x, y, e);
    if (down || e.pointerType === "mouse") dirtyF = true;
  });
  const up = (e) => {
    if (!inst || paused || over) { down = null; return; }
    const [x, y] = toLogical(e);
    inst.pointer && inst.pointer("up", x, y, e);
    if (def.swipe && down && down.id === e.pointerId) {
      const dx = x - down.x, dy = y - down.y, dist = Math.hypot(dx, dy), min = Math.min(W, H) * 0.06;
      if (dist > min && performance.now() - down.t < 600) {
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
        inst.button && inst.button(dir, 0, false, { swipe: true });
      }
    }
    down = null; dirtyF = true;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", () => { down = null; });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /* ------------------------------------------------------ pause / over */
  function setCapture(on) { if (on) root.dataset.nav = "capture"; else delete root.dataset.nav; }
  function togglePause(force) {
    if (over || !inst) return;
    const want = force != null ? force : !paused;
    if (want === paused) return;
    paused = want;
    pauseBtn.innerHTML = icon(paused ? "play" : "pause");
    announce(paused ? "Paused" : "Resumed");
    if (paused) {
      inst.pause && inst.pause();
      if (data.mem.settings.music) music.stop();
      keepAwake(false, "game");
      saveNow();
      showOverlay(h("div.gs-card",
        h("h2", "Paused"),
        h("p.muted.small", meta.name + (ctx.time > 5 ? " · " + fmtTime(ctx.time) : "")),
        h("div.gs-menu",
          h("button.btn.primary.block", { type: "button", onclick: () => togglePause(false) }, "Resume"),
          h("button.btn.block", { type: "button", onclick: () => restart() }, "Restart"),
          h("button.btn.block", { type: "button", onclick: () => helpDialog(meta) }, "How to play"),
          h("button.btn.block", { type: "button", onclick: () => { data.setSetting("music", !data.mem.settings.music); toast(data.mem.settings.music ? "Music on" : "Music off"); } }, "Music on / off"),
          h("button.btn.ghost.block", { type: "button", onclick: () => exit() }, def.realtime || !inst.serialize ? "Quit" : "Save & quit"))));
    } else {
      hideOverlay();
      inst.resume && inst.resume();
      startMusic();
      keepAwake(true, "game");
      last = 0;
    }
  }
  function showOverlay(card) {
    clear(overlay).append(card);
    overlay.hidden = false;
    setCapture(false);
    const f = card.querySelector(".btn.primary") || card.querySelector("button");
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
  }
  function hideOverlay() { overlay.hidden = true; clear(overlay); setCapture(true); stage.focus({ preventScroll: true }); dirtyF = true; }

  function finish(r) {
    if (over) return;
    over = true;
    hideBanner(); // the game-over card says whether the challenge was beaten
    clearTimeout(saveTimer);
    data.clearSave(meta.id);
    music.stop();
    keepAwake(false, "game");
    const kind = meta.score || "none";
    const res = data.recordResult(meta, { ...r, time: ctx.time, diff: meta.diffs ? diff : null, mode: modeId, daily, players: ctx.players, party: party ? party.player : null });
    const scoreVal = kind === "time" ? Math.round(ctx.time) : r.score;
    const beaten = beat != null && scoreVal != null && (kind === "high" ? scoreVal > beat : scoreVal < beat) && r.won !== false;
    if (r.won === false) { sfx("lose"); haptic("error"); } else { sfx("win"); haptic("success"); }
    // Confetti for a real win or a new best (core skips it with reduced motion / trims it on low-end devices).
    if ((r.won === true || (res.newBest && kind !== "none" && r.won !== false)) && !r.quiet) { try { celebrate(null, { colors: [meta.color, "#ffd43b", "#ffffff", "#4dabf7"], count: ctx.lowFx ? 40 : 90 }); } catch {} }
    if (res.levelUp) setTimeout(() => { toast("Level up! You're level " + res.level.level); sfx("power"); }, 700);
    if (res.achievements?.length) setTimeout(() => { toast("Achievement: " + res.achievements.map((a) => a.label).join(", "), { action: "See all", onAction: () => { location.hash = "#/achievements"; } }); sfx("power"); }, res.levelUp ? 2200 : 900);
    const title = r.title || (r.won === true ? "You win!" : r.won === false || kind === "high" ? "Game over" : "Finished!");
    setTimeout(() => announce([title, r.detail, kind !== "none" && r.score != null ? "Score " + r.score : null, res.newBest ? "New best" : null, res.achievements?.length ? "Achievement unlocked: " + res.achievements.map((a) => a.label).join(", ") : null].filter(Boolean).join(". "), { assertive: true }), 50);
    const valueText = kind === "time" ? fmtTime(ctx.time) : r.score != null ? Number(r.score).toLocaleString() : null;
    const showScore = kind !== "none" && valueText && (kind === "high" || r.won !== false);
    const shareText = daily ? `${meta.name} daily ${todayKey()}: ${valueText || (r.won ? "solved" : "played")} on FreeGames` : showScore ? `I got ${valueText} in ${meta.name} on FreeGames. Can you beat it?` : `Play ${meta.name} with me on FreeGames`;
    const linkMode = meta.modes?.length > 1 ? modeId : undefined;
    const link = challengeLink(meta, curSeed(), diff, daily, { mode: linkMode });
    const beatLink = showScore && !daily && scoreVal != null && ctx.players === 1 ? challengeLink(meta, curSeed(), diff, false, { beat: scoreVal, from: data.profileName(), mode: linkMode }) : null;
    const partyNext = party ? party.result(scoreVal ?? null, r) : null;
    // FreeMessenger cards (lib/cards.js): a challenge on the same seed, the answer to a friend's
    // challenge, or an invite to the game's one-device mode. In pick mode they go back to the chat.
    const cardOpts = { seed: curSeed(), diff: meta.diffs ? diff : undefined, mode: linkMode, daily, from: data.profileName() };
    const chCard = !party && showScore && scoreVal != null && ctx.players === 1 ? challengeCard(meta, { ...cardOpts, score: scoreVal }) : null;
    const replyCard = !party && beat != null ? resultCard(meta, { ...cardOpts, score: showScore ? scoreVal : null, beat, beaten }) : null;
    const invCard = !party && !chCard && !def.realtime ? inviteCard(meta) : null;
    const anyCard = chCard || invCard || (party ? null : playCard(meta, cardOpts));
    const ico = (n) => h("span", { html: icon(n), style: "display:contents" });
    const cardBtn = (card, label, cls = "") => h("button.btn.block" + cls, { type: "button", onclick: () => { if (!sendCard(card)) toast("Couldn't hand this back to FreeMessenger."); } }, ico("chat"), " " + sendLabel(label));
    lastCard = replyCard || chCard || invCard || anyCard;
    // In pick mode (FreeMessenger waiting for something to send) the card buttons come first.
    const pk = picking();
    const cardBtns = [
      replyCard ? cardBtn(replyCard, "Send result back", pk ? ".primary" : "") : null,
      chCard ? cardBtn(chCard, "Challenge a friend", pk && !replyCard ? ".primary" : "") : null,
      invCard ? cardBtn(invCard, "Invite to play", pk ? ".primary" : "") : null,
      !chCard && !invCard && anyCard ? cardBtn(anyCard, "Send in FreeMessenger", pk && !replyCard ? ".primary" : "") : null,
    ].filter(Boolean);
    showOverlay(h("div.gs-card",
      h("h2", title),
      r.detail ? h("p.muted", r.detail) : null,
      showScore ? h("div.gs-score", valueText) : null,
      showScore ? h("p.small", res.newBest ? h("b.gs-best", "New best!") : res.best != null && kind !== "none" ? "Best: " + (kind === "time" ? fmtTime(res.best) : Number(res.best).toLocaleString()) : null) : null,
      res.badges.length ? h("div.gs-badges", res.badges.map((b) => h("span.badge", { title: b.desc }, "★ " + b.label))) : null,
      daily ? h("p.small.muted", `Daily streak: ${data.dailyStreak()} day${data.dailyStreak() === 1 ? "" : "s"}`) : null,
      beat != null ? h("p.gs-beat" + (beaten ? ".won" : ""), beaten ? `You beat ${beatFrom || "the challenge"}'s ${fmtValue(meta, beat)}!` : `${beatFrom || "The challenge"}'s ${fmtValue(meta, beat)} still stands.`) : null,
      res.achievements?.length ? h("p.small.gs-ach", h("a", { href: "#/achievements" }, "Achievement unlocked: " + res.achievements.map((a) => a.label).join(" · "))) : null,
      res.weekly?.length ? h("p.small.gs-weekly", res.weekly.map((w) => "Weekly goal done: " + w.label).join(" · ")) : null,
      h("div.gs-xp", h("span", `+${res.xp} XP`), h("span.gs-xpbar", h("i", { style: { width: Math.round(res.level.pct * 100) + "%" } })), h("b", res.levelUp ? `Level ${res.level.level}!` : `Lv ${res.level.level}`)),
      h("div.gs-menu",
        partyNext ? h("button.btn.primary.block", { type: "button", onclick: () => partyNext.go() }, partyNext.label) : null,
        pk ? cardBtns : null,
        daily || party ? null : h("button.btn.block" + (pk ? "" : ".primary"), { type: "button", onclick: () => restart(true) }, "Play again"),
        pk ? null : cardBtns,
        beatLink && !party && !pk ? h("button.btn.block", { type: "button", onclick: () => shareOrCopy({ title: meta.name, text: `I got ${valueText} in ${meta.name}. Beat my score!`, url: beatLink }) }, h("span", { html: icon("star"), style: "display:contents" }), " Beat my score link") : null,
        pk ? null : h("button.btn.block" + (daily ? ".primary" : ""), { type: "button", onclick: () => shareOrCopy({ title: meta.name, text: shareText, url: link }) }, h("span", { html: icon("share"), style: "display:contents" }), " Share"),
        party && !pk ? h("button.btn.block", { type: "button", onclick: () => sendToMessenger({ text: shareText, url: link }) }, ico("chat"), " Send in FreeMessenger") : null,
        h("button.btn.ghost.block", { type: "button", onclick: () => exit() }, "Back to menu"))));
  }

  /* ------------------------------------------------------------ saving */
  function saveNow() {
    clearTimeout(saveTimer);
    if (!inst || over || !inst.serialize) return;
    try { data.setSave(meta.id, { mode: modeId, diff, seed: curSeed(), daily, day: daily ? todayKey() : null, state: inst.serialize(), time: ctx.time }); }
    catch (err) { console.warn("FreeGames: could not save", meta.id, err); }
  }

  /* -------------------------------------------------------- lifecycle */
  function startMusic() { if (data.mem.settings.music) music.start(curSeed() ^ (meta.id.length * 7919), { tempo: meta.tempo }); }
  function create(state) {
    over = false; paused = false;
    ctx.rng = mulberry32(curSeed());
    ctx.time = state ? saved?.time || 0 : 0;
    computeSize();
    layout();
    g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    // A save that doesn't load (corrupt, hand-edited, or from an incompatible version) is checked
    // (generic guard + the game's validate()), created and drawn once in lib/safe.js restoreState();
    // anything that fails starts a fresh game instead of a dead screen.
    const r = restoreState(def, ctx, state || null, { onDrop: (why) => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
      cancelCompute();
      ctx.rng = mulberry32(curSeed()); ctx.time = 0;
      dropSave(why);
    } });
    inst = r.inst;
    guarded = r.restored;
    if (guarded) guardRestored(inst, restoredFailed);
    stripTestHooks(inst);
    announce(meta.name + (state ? " resumed" : " started") + (modeDef.label && meta.modes?.length > 1 ? ", " + modeDef.label : "") + (meta.diffs ? ", " + meta.diffs[diff] : ""));
    dirtyF = true;
    startMusic();
    keepAwake(true, "game");
  }
  // The restored game threw while playing (a state it didn't expect): drop the save, start fresh.
  function restoredFailed(err) {
    if (!guarded || !alive) return;
    guarded = false;
    cancelCompute();
    try { inst && inst.destroy && inst.destroy(); } catch {}
    for (const t of timers) clearTimeout(t);
    timers.clear();
    inst = null;
    dropSave(err);
    hideOverlay(); paused = false; over = false;
    pauseBtn.innerHTML = icon("pause");
    ctx.rng = mulberry32(curSeed()); ctx.time = 0;
    inst = def.create(ctx, null);
    stripTestHooks(inst);
    dirtyF = true;
  }
  function restart(fresh) {
    cancelCompute();
    try { inst && inst.destroy && inst.destroy(); } catch {}
    for (const t of timers) clearTimeout(t);
    timers.clear();
    guarded = false;
    data.clearSave(meta.id);
    hideOverlay();
    pauseBtn.innerHTML = icon("pause");
    if (fresh && !daily && !challenge) seedRef.v = randomSeed();
    create(null);
  }

  function onVis() { if (document.hidden) { if (def.realtime && !paused && !over) togglePause(true); saveNow(); } else last = 0; }
  function onPageHide() { saveNow(); }
  // A controller unplugged mid-game: pause realtime games so nobody keeps running into a wall.
  function onPadGone() { input.releaseAll(); if (def.realtime && !paused && !over && inst) { togglePause(true); toast("Controller disconnected — paused"); } }
  function onBlur() { if (def.realtime && !paused && !over && inst) togglePause(true); }
  function onFs() { setTimeout(layout, 50); }
  function exit() { saveNow(); onExit ? onExit() : (location.hash = "#/game/" + meta.id); }
  function toggleFullscreen() {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {});
    else {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) Promise.resolve(req.call(root, { navigationUI: "hide" })).then(() => {
        if (meta.orient && screen.orientation && screen.orientation.lock) screen.orientation.lock(meta.orient).catch(() => {});
      }).catch(() => {});
    }
  }
  function quit() {
    alive = false;
    saveNow();
    cancelAnimationFrame(raf);
    for (const t of timers) clearTimeout(t);
    input.detach();
    ro && ro.disconnect();
    music.stop();
    keepAwake(false, "game");
    removeEventListener("visibilitychange", onVis);
    document.removeEventListener("visibilitychange", onVis);
    removeEventListener("blur", onBlur);
    removeEventListener("pagehide", onPageHide);
    removeEventListener("gamepaddisconnected", onPadGone);
    removeEventListener("resize", onResize);
    clearTimeout(reflowT); clearTimeout(hudTimer); clearTimeout(liveTimer); clearTimeout(bannerT);
    cancelCompute();
    document.removeEventListener("fullscreenchange", onFs);
    try { inst && inst.destroy && inst.destroy(); } catch {}
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener("visibilitychange", onVis);
  addEventListener("blur", onBlur);
  addEventListener("pagehide", onPageHide);
  addEventListener("gamepaddisconnected", onPadGone);
  if (!ro) addEventListener("resize", onResize);
  document.addEventListener("fullscreenchange", onFs);

  current = { quit, root, meta, togglePause, ctx, exit: () => exit(), party: !!party, get inst() { return inst; }, get paused() { return paused; }, get over() { return over; },
    // A card for this game: after game over the challenge / reply / invite, before it the same seeded game.
    card: () => (over && lastCard) || (!party && (inviteCard(meta) || playCard(meta, { seed: curSeed(), diff: meta.diffs ? diff : undefined, mode: meta.modes?.length > 1 ? modeId : undefined, daily }))) || null };
  // Start once the screen is in the document so sizes are real.
  requestAnimationFrame(async () => {
    if (!alive) return;
    ro && ro.observe(stage);
    if (!saved && !party) await firstRunTour();
    if (!alive) return;
    create(saved ? saved.state : null);
    stage.focus({ preventScroll: true });
    raf = requestAnimationFrame(frame);
  });
  // First time a game is opened: a short tour (rules, this device's controls, where help lives).
  // Shown once per game (core remembers it); the game starts when it's closed.
  async function firstRunTour() {
    if (data.getStats(meta.id).plays) return;
    const touchy = !!controls || device.input === "touch";
    const pad = device.form === "tv" || device.input === "gamepad";
    const rules = meta.tour || (meta.help || []).slice(0, 3).join(" ");
    const how = pad ? (meta.padHelp || "D-pad or stick moves, A acts, X is the second action, B pauses.")
      : touchy ? (meta.touchHelp || "Tap, drag or use the on-screen buttons.")
      : (meta.keys || []).slice(0, 5).map(([k, d]) => k + ": " + d).join(" · ") || "Use the mouse or the keyboard.";
    const steps = [
      { title: meta.name, text: rules || meta.desc },
      { title: pad ? "Controller / remote" : touchy ? "Touch controls" : "Controls", text: how + (meta.modes?.some((m) => m.split) ? " Two players can share one keyboard or use a controller each." : "") },
      { target: bar.querySelector(".gs-actions .icon-btn"), title: "Help any time", text: "The ⓘ button shows the full rules. Esc / P (or B / Back) pauses." },
    ];
    setCapture(false);
    try { await onboarding("games." + meta.id, steps); } catch {}
    setCapture(true);
    stage.focus({ preventScroll: true });
  }
  // links built after restarts use the live seed
  function challengeLinkLive() { return challengeLink(meta, curSeed(), diff, daily, { mode: meta.modes?.length > 1 ? modeId : undefined }); }
  current.link = challengeLinkLive;
  return root;
}

// A saved game that can't be restored: forget it and say so (once per game screen).
let droppedToastAt = 0;
function dropSaveFor(meta, why) {
  console.warn("FreeGames: saved game could not be restored", meta.id, why);
  data.clearSave(meta.id);
  const now = Date.now();
  if (now - droppedToastAt > 3000) { droppedToastAt = now; toast("That saved game couldn't be restored, so a new one has started."); }
}

// The same routes the cards use (lib/cards.js playRoute), as a full link for other share targets.
export function challengeLink(meta, seed, diff, daily, { beat, from, mode } = {}) {
  const base = location.origin + location.pathname;
  if (daily) return `${base}#/game/${meta.id}`;
  return base + playRoute(meta, { seed: seed >>> 0, diff, mode, beat, from: beat != null ? friendName(from) : undefined });
}

/* ------------------------------------------------------------ how to play */
export function helpBody(meta) {
  const keys = meta.keys || [];
  return h("div.stack.help",
    h("p", meta.desc),
    meta.help ? h("ul.help-list", meta.help.map((l) => h("li", l))) : null,
    keys.length ? h("div", h("h3", "Keyboard"), h("div.list.keys", keys.map(([k, d]) => h("div.item", h("kbd.badge", k), h("span.meta", d))))) : null,
    h("div", h("h3", "Other controls"), h("ul.help-list",
      h("li", meta.touchHelp || "Touch: tap, drag or use the on-screen buttons."),
      h("li", meta.padHelp || "Controller / TV remote: D-pad or stick moves, A (OK) acts, X second action, B (Back) pauses."),
      meta.modes?.some((m) => m.split) ? h("li", "Two players on one keyboard: player 1 uses W A S D + F, player 2 uses the arrows + Enter. With two controllers each player takes one.") : null,
      h("li", "Esc or P pauses. Long games are saved automatically; pick Continue to carry on."))));
}
export function helpDialog(meta) { return dialog({ title: "How to play " + meta.name, body: helpBody(meta), wide: true }); }
