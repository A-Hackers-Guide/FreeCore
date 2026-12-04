// Sound effects, read-aloud, voice input and celebrations. All optional and
// feature-detected; respect reduced motion / low-end devices.
import { device, haptic } from "../../core/core.js";
import { setting, setSetting } from "./store.js";
import { speak as markupSpeech } from "../engine/render.js";

/* ------------------------------------------------------------- sounds */
let ac = null;
function ctx() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}
function tone(freq, t0, dur, type = "sine", vol = 0.12) {
  const c = ctx(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
}
const SFX = {
  correct: () => { tone(660, 0, 0.12, "triangle"); tone(990, 0.09, 0.2, "triangle"); },
  // Gentle: a soft low "hmm" instead of a buzzer.
  wrong: () => { tone(330, 0, 0.16, "sine", 0.06); tone(262, 0.12, 0.24, "sine", 0.05); },
  tick: () => tone(1200, 0, 0.04, "sine", 0.05),
  pop: () => tone(520 + Math.random() * 300, 0, 0.08, "sine", 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle")),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.25, "sine", 0.08)),
  level: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.08, 0.2, "triangle")),
  badge: () => [660, 880, 1320].forEach((f, i) => tone(f, i * 0.1, 0.3, "sine")),
  goal: () => [523, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.35, "sine", 0.08)),
  unlock: () => [784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.07, 0.28, "sine", 0.07)),
  combo: () => tone(880, 0, 0.1, "sine", 0.06),
  shield: () => [440, 660].forEach((f, i) => tone(f, i * 0.12, 0.3, "sine", 0.07)),
};
export function sfx(kind) {
  if (!setting("sound")) return;
  try { (SFX[kind] || SFX.tick)(); } catch {}
  if (kind === "correct") haptic("success"); else if (kind === "wrong") haptic("error");
}
// Sound on/off for the current learner (Settings → Learning, the palette and the
// mute buttons all use this). Returns the new state.
export function toggleSound() {
  const on = !setting("sound");
  setSetting("sound", on);
  if (on) sfx("pop");
  return on;
}
export function playNote(freq, dur = 0.5) { tone(freq, 0, dur, "triangle", 0.15); }

/* ----------------------------------------------------------- read aloud */
const synth = window.speechSynthesis;
export const canSpeak = !!synth;
let voicesCache = null;
function voiceFor(lang) {
  if (!synth) return null;
  voicesCache = voicesCache && voicesCache.length ? voicesCache : synth.getVoices();
  if (!voicesCache.length) return null;
  const l = (lang || "en-US").toLowerCase();
  return voicesCache.find((v) => v.lang.toLowerCase() === l) || voicesCache.find((v) => v.lang.toLowerCase().startsWith(l.slice(0, 2))) || null;
}
if (synth) synth.addEventListener?.("voiceschanged", () => { voicesCache = synth.getVoices(); });
export function say(text, lang = "en-US", { rate } = {}) {
  if (!synth || !text) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = lang;
  const v = voiceFor(lang);
  if (v) u.voice = v;
  u.rate = rate || (lang.startsWith("en") ? 0.95 : 0.85);
  synth.speak(u);
}
export const sayMarkup = (markup) => say(markupSpeech(markup));
export const stopSpeaking = () => synth && synth.cancel();
// Clicks on [[say:...]] buttons anywhere in the app.
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".say-btn");
  if (!b) return;
  e.preventDefault();
  say(b.dataset.say, b.dataset.lang || "en-US");
});

/* ---------------------------------------------------------- voice input */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;
const WORDNUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
export function spokenToAnswer(t) {
  let s = String(t).toLowerCase().trim()
    .replace(/\bpoint\b/g, ".").replace(/\bminus\b|\bnegative\b/g, "-").replace(/\bover\b|\bdivided by\b/g, "/")
    .replace(/\bplus\b/g, "+").replace(/\btimes\b/g, "*").replace(/\bsquared\b/g, "^2").replace(/\bcubed\b/g, "^3");
  // "twenty three" -> 23
  s = s.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, a, b) => String(WORDNUM[a] + WORDNUM[b]));
  s = s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (w) => String(WORDNUM[w]));
  return s.replace(/\s*([.\/+*^-])\s*/g, "$1").trim();
}
// Voice input is the browser's own speech recognition. Some browsers send the
// audio to an online speech service, so the buttons say so.
export const VOICE_NOTE = "Voice input uses your browser's speech recognition, which may send the audio to an online service.";
export function listen(lang = "en-US") {
  return new Promise((resolve, reject) => {
    if (!SR) { reject(new Error("Voice input isn't supported in this browser.")); return; }
    const r = new SR();
    r.lang = lang; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => resolve(e.results[0][0].transcript);
    r.onerror = (e) => reject(new Error(e.error === "not-allowed" ? "Microphone permission was denied." : "I didn't catch that."));
    r.onend = () => resolve("");
    r.start();
  });
}

/* --------------------------------------------------------- celebrations */
export const reducedMotion = () => document.documentElement.hasAttribute("data-reducemotion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const PRAISE = ["Great job!", "Nice work!", "You got it!", "Brilliant!", "Super!", "Excellent!", "Way to go!", "Fantastic!", "Spot on!", "Awesome!", "Keep it up!", "Nailed it!"];
export const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
export function confetti(target = document.body, n = 60) {
  if (reducedMotion() || !setting("celebrate")) return;
  if (device.lowEnd) n = Math.min(n, 18);
  const c = document.createElement("canvas");
  c.className = "fa-confetti";
  c.setAttribute("aria-hidden", "true");
  const r = target.getBoundingClientRect();
  const W = c.width = Math.max(200, r.width) * (devicePixelRatio || 1), H = c.height = Math.max(200, Math.min(innerHeight, r.height + 200)) * (devicePixelRatio || 1);
  Object.assign(c.style, { position: "fixed", left: r.left + "px", top: Math.max(0, r.top - 100) + "px", width: Math.max(200, r.width) + "px", height: H / (devicePixelRatio || 1) + "px", pointerEvents: "none", zIndex: 60 });
  document.body.append(c);
  const g = c.getContext("2d");
  const cols = ["#65a30d", "#0284c7", "#e11d48", "#f59e0b", "#7c3aed", "#14b8a6", "#ec4899"];
  const parts = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.45, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 16 - 6, s: 6 + Math.random() * 8, c: cols[(Math.random() * cols.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 }));
  let t = 0;
  const step = () => {
    t++;
    g.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.6; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.99;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (t < 70) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------ companion lines */
// The learner's companion (unlocked by level) reacts to answers. Original lines, picked at random.
const BUDDY = {
  correct: ["Yes! That's the one.", "You made that look easy.", "Wow, high five!", "Your brain is warming up nicely.", "Correct! I knew you had it.", "Smooth move!", "That was a tricky one. Well done!", "Look at you go!"],
  streak: ["{n} in a row! I'm doing a happy dance.", "{n} straight! You're on a roll.", "Streak of {n}! Keep the rhythm going.", "{n} correct in a row. Legendary!"],
  wrong: ["Oops! Mistakes help our brains grow.", "Not quite. Let's look at the steps together.", "Close! Read the explanation and try the next one.", "Every expert got this wrong once.", "Hmm, tricky. You'll get the next one.", "That's okay. Slow down and spot the clue."],
  comeback: ["Back on track! Nice recovery.", "See? You bounced right back.", "That's the comeback I was waiting for!"],
  fast: ["Lightning fast! ⚡", "Speedy and correct. Nice!"],
  mastered: ["You mastered it! I'm so proud of you.", "Gold medal! Time to pick a new adventure."],
};
export function buddyLine(kind, n = 0) {
  const list = BUDDY[kind] || BUDDY.correct;
  return list[Math.floor(Math.random() * list.length)].replace("{n}", String(n));
}
