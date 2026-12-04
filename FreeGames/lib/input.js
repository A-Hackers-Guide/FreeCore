// Unified game input: keyboard, gamepads, on-screen touch controls.
// Games see abstract buttons per player: up down left right a b c pause.
//   solo:   arrows / WASD move · Space Enter Z J = A · X K Shift = B · C L = C · Esc P = pause
//   split (2-player versus): P1 WASD + F (A) G (B) · P2 arrows + Enter / L (A) K (B)
//   gamepads: D-pad / left stick · A = A · X = B · Y = C · Menu = pause (B is Back → pause via core)
// In split mode pad #1 drives P1 and pad #2 drives P2 (a single pad drives P2 so P1 can use the keyboard).
import { h } from "../../core/core.js";

const SOLO = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "a", Enter: "a", NumpadEnter: "a", KeyZ: "a", KeyJ: "a", KeyX: "b", KeyK: "b", ShiftLeft: "b", ShiftRight: "b", KeyC: "c", KeyL: "c",
  Escape: "pause", KeyP: "pause",
};
const SPLIT = [
  { KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right", KeyF: "a", Space: "a", KeyG: "b", KeyH: "c" },
  { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "a", NumpadEnter: "a", KeyL: "a", Numpad0: "a", KeyK: "b", ShiftRight: "b", KeyJ: "c" },
];
const SPLIT_COMMON = { Escape: "pause", KeyP: "pause" };
const KEY_FALLBACK = { ArrowUp: "ArrowUp", ArrowDown: "ArrowDown", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", Enter: "Enter", " ": "Space", Escape: "Escape", w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD", z: "KeyZ", x: "KeyX", c: "KeyC", p: "KeyP", f: "KeyF", g: "KeyG", j: "KeyJ", k: "KeyK", l: "KeyL", h: "KeyH" };
export const DIRS = ["up", "down", "left", "right"];

export function createInput({ split = false, onPress, onRelease, onKey }) {
  const held = [new Set(), new Set()];
  let lastPad = 0;
  const codeOf = (e) => e.code || KEY_FALLBACK[e.key] || KEY_FALLBACK[(e.key || "").toLowerCase()] || "";
  function resolve(e) {
    const code = codeOf(e);
    if (split) {
      if (SPLIT_COMMON[code]) return [SPLIT_COMMON[code], 0];
      for (let p = 0; p < 2; p++) if (SPLIT[p][code]) return [SPLIT[p][code], p];
      return null;
    }
    return SOLO[code] ? [SOLO[code], 0] : null;
  }
  const press = (b, p, repeat = false, src = "key") => {
    if (!repeat) held[p].add(b);
    onPress && onPress(b, p, repeat, src);
  };
  const release = (b, p) => { if (held[p].delete(b)) onRelease && onRelease(b, p); };

  function keydown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && t !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (document.querySelector(".backdrop")) return; // a dialog is open
    // Core turns gamepad D-pad into synthetic arrow keys; we read pads ourselves.
    if (!e.isTrusted && /^Arrow/.test(e.key) && performance.now() - lastPad < 400) return;
    if (onKey && onKey(e)) { e.preventDefault(); return; }
    const r = resolve(e);
    if (!r) return;
    e.preventDefault();
    press(r[0], r[1], e.repeat, "key");
  }
  function keyup(e) { const r = resolve(e); if (r) release(r[0], r[1]); }
  function blur() { for (const p of [0, 1]) for (const b of [...held[p]]) release(b, p); }

  /* gamepads */
  const prev = new Map(), rep = new Map();
  function pollPads(t, active = true) {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter((p) => p && p.connected) : [];
    // A pad that vanished (unplugged / Bluetooth dropped) releases whatever it was holding.
    if (prev.size) for (const [index, was] of prev) {
      if (pads.some((p) => p.index === index)) continue;
      for (const b of Object.keys(was)) if (b !== "_p" && was[b]) release(b, was._p || 0);
      prev.delete(index);
    }
    pads.forEach((pad, idx) => {
      const player = split ? (pads.length === 1 ? 1 : Math.min(idx, 1)) : 0;
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      const now = {
        up: !!(pad.buttons[12]?.pressed || ay < -0.5), down: !!(pad.buttons[13]?.pressed || ay > 0.5),
        left: !!(pad.buttons[14]?.pressed || ax < -0.5), right: !!(pad.buttons[15]?.pressed || ax > 0.5),
        a: !!pad.buttons[0]?.pressed, b: !!(pad.buttons[2]?.pressed || pad.buttons[7]?.value > 0.5), c: !!(pad.buttons[3]?.pressed || pad.buttons[6]?.value > 0.5),
        pause: !!pad.buttons[9]?.pressed,
      };
      const was = prev.get(pad.index) || {};
      if (Object.values(now).some(Boolean)) lastPad = performance.now();
      for (const b of Object.keys(now)) {
        if (b === "_p") continue;
        const key = pad.index + b;
        if (now[b] && !was[b]) { if (active) press(b, player, false, "pad"); rep.set(key, t + 380); }
        else if (now[b] && was[b] && DIRS.includes(b) && t > (rep.get(key) || 0)) { if (active) onPress && onPress(b, player, true, "pad"); rep.set(key, t + 110); }
        else if (!now[b] && was[b]) release(b, player);
      }
      now._p = player;
      prev.set(pad.index, now);
    });
  }

  addEventListener("keydown", keydown);
  addEventListener("keyup", keyup);
  addEventListener("blur", blur);
  return {
    held: (b, p = 0) => held[p].has(b),
    press, release, pollPads, releaseAll: blur,
    padRecently: () => performance.now() - lastPad < 4000,
    detach() { removeEventListener("keydown", keydown); removeEventListener("keyup", keyup); removeEventListener("blur", blur); },
  };
}

/* ------------------------------------------------------- touch controls */
// kind: "dpad" | "dpad+a" | "dpad+ab" | "dpad+abc" | "lr+a" | "lr+ab" | "ud+a" | "a" | "none"
// labels: { a: "Fire", b: "Bomb", c: "…" }. players: 2 → a set on each side.
export function touchControls(kind, input, { players = 1, labels = {} } = {}) {
  if (!kind || kind === "none") return null;
  const [move, acts] = kind.split("+");
  const btns = (acts || (move === "a" ? "a" : "")).split("");
  const moveKind = move === "a" ? null : move;
  const box = h("div.gs-controls" + (players > 1 ? ".two" : ""), { "aria-hidden": "true" });
  for (let p = 0; p < players; p++) {
    const side = h("div.gs-side" + (p === 1 ? ".p2" : ""));
    if (moveKind) side.append(dpad(moveKind, input, p));
    if (btns.length) side.append(h("div.gs-btns", btns.map((b) => actionBtn(b, labels[b] || b.toUpperCase(), input, p))));
    if (players === 1) { if (moveKind) box.append(side.firstChild); if (btns.length) box.append(side.lastChild); }
    else box.append(side);
  }
  return box;
}
function actionBtn(b, label, input, p) {
  const el = h("button.gs-act.act-" + b, { type: "button", tabindex: "-1" }, label);
  const up = (e) => { e.preventDefault(); el.classList.remove("on"); input.release(b, p); };
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add("on"); input.press(b, p, false, "touch"); if (navigator.vibrate) try { navigator.vibrate(8); } catch {} });
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  return el;
}
function dpad(kind, input, p) {
  const axes = kind === "lr" ? ["left", "right"] : kind === "ud" ? ["up", "down"] : DIRS;
  const el = h("div.gs-dpad.k-" + kind, axes.map((d) => h("span.arm.arm-" + d)));
  let cur = null, timer = 0;
  const set = (d) => {
    if (d === cur) return;
    if (cur) { input.release(cur, p); el.querySelector(".arm-" + cur)?.classList.remove("on"); }
    cur = d; clearTimeout(timer); clearInterval(timer);
    if (d) {
      input.press(d, p, false, "touch"); el.querySelector(".arm-" + d)?.classList.add("on");
      timer = setTimeout(() => { timer = setInterval(() => input.press(d, p, true, "touch"), 120); }, 340); // auto-repeat for cursors
    }
  };
  const at = (e) => {
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return cur; // dead zone keeps the current direction
    if (kind === "lr") return dx < 0 ? "left" : "right";
    if (kind === "ud") return dy < 0 ? "up" : "down";
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
  };
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); set(at(e)); });
  el.addEventListener("pointermove", (e) => { if (cur) set(at(e)); });
  const end = () => set(null);
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end); el.addEventListener("lostpointercapture", end);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  return el;
}
