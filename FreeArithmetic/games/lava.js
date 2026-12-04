// Lava Climb: type answers to climb the tower before the lava catches up.
import { createShell, safeNext, applyAnswer, newStats, el, button, clamp } from "./common.js";

export const LAVA = { rungs: 12, start: -2.5 };
// Lava rise in rungs per second.
export const lavaSpeed = (level = 1, reduced = false) => (1 / (16 - clamp(level, 1, 5) * 1.8)) * (reduced ? 0.85 : 1);
export const newClimb = () => ({ climber: 0, lava: LAVA.start });
export function climb(st) { st.climber = Math.min(LAVA.rungs, st.climber + 1); return st; }
// Advance the lava; returns "won", "lost" or null.
export function lavaStep(st, dt, level = 1, reduced = false) {
  if (st.climber >= LAVA.rungs) return "won";
  st.lava += lavaSpeed(level, reduced) * dt;
  if (st.lava >= st.climber) return "lost";
  return null;
}
const NUMERIC = new Set(["num", "frac", "money", "tuple", "set", "list", "time", "ineq", "complex", "compare"]);

const climberSvg = `<svg viewBox="0 0 32 40" aria-hidden="true"><circle cx="16" cy="9" r="7" fill="#fcd34d"/><path d="M9 7 Q16 0 23 7" fill="#dc2626"/><circle cx="13.5" cy="10" r="1.3" fill="#111"/><circle cx="18.5" cy="10" r="1.3" fill="#111"/><rect x="10" y="16" width="12" height="13" rx="4" fill="#2563eb"/><path d="M10 19 L4 13 M22 19 L28 13 M13 29 L11 38 M19 29 L21 38" stroke="#2563eb" stroke-width="3.5" stroke-linecap="round"/></svg>`;

const game = {
  id: "lava", name: "Lava Climb", icon: "🌋",
  desc: "Type answers to climb before the lava rises.",
  players: [1], input: "typed",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#292524"/><path d="M20 4 V60 M44 4 V60" stroke="#a8a29e" stroke-width="3"/><path d="M20 12 H44 M20 22 H44 M20 32 H44 M20 42 H44" stroke="#a8a29e" stroke-width="3"/><path d="M0 48 Q10 42 20 48 T40 48 T64 48 V64 H0Z" fill="#f97316"/><path d="M0 54 Q10 50 20 54 T40 54 T64 54 V64 H0Z" fill="#dc2626"/><g transform="translate(22 12) scale(.6)">${climberSvg.replace(/<\/?svg[^>]*>/g, "")}</g></svg>`,
  howTo: "The lava is rising! Type each answer and press Enter to climb one rung. Reach the top before the lava catches you.",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      typing: true,
      controls: () => ctx.touch ? "Use the keypad, then ✓." : "Type the answer and press Enter.",
      onStart: () => nextQ(),
    });
    const wrap = el("div", "gm-lv-wrap");
    const towerEl = el("div", "gm-lv-tower");
    for (let i = 1; i <= LAVA.rungs; i++) { const r = el("div", "gm-lv-rung"); r.style.setProperty("--r", i / (LAVA.rungs + 1)); towerEl.append(r); }
    const flag = el("div", "gm-lv-flag", "🏁");
    const man = el("div", "gm-lv-climber", climberSvg);
    const lava = el("div", "gm-lv-lava");
    towerEl.append(flag, man, lava);
    const side = el("div", "gm-lv-side");
    const qEl = el("div", "gm-q gm-lv-q");
    const form = el("form", "gm-lv-form");
    const input = el("input", "gm-lv-input");
    input.type = "text"; input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("autocapitalize", "off");
    input.setAttribute("aria-label", "Your answer");
    const go = button("gm-btn gm-primary", "Go");
    go.type = "submit";
    form.append(input, go);
    const fb = el("div", "gm-lv-fb", "&nbsp;");
    const pad = el("div", "gm-lv-pad");
    for (const k of ["7", "8", "9", "4", "5", "6", "1", "2", "3", "-", "0", ".", "/", "⌫", "✓"]) {
      const b = button("gm-lv-key" + (k === "✓" ? " gm-primary" : ""), k === "-" ? "−" : k, () => keypad(k));
      b.setAttribute("aria-label", { "⌫": "Delete", "✓": "Submit", "-": "minus", ".": "point", "/": "fraction bar" }[k] || k);
      pad.append(b);
    }
    side.append(qEl, form, fb, pad);
    wrap.append(towerEl, side);
    shell.stage.append(wrap);

    let st = newClimb(), stats = newStats(), item = null, locked = true;
    function nextQ() {
      if (shell.ended) return;
      item = safeNext(ctx);
      qEl.innerHTML = ctx.math(item.q);
      input.value = "";
      const numeric = NUMERIC.has(item.a && item.a.kind);
      pad.hidden = !numeric;
      input.setAttribute("inputmode", numeric && ctx.touch ? "none" : "text");
      locked = false;
      if (!ctx.touch || !numeric) input.focus({ preventScroll: true });
    }
    function keypad(k) {
      if (locked) return;
      if (k === "⌫") input.value = input.value.slice(0, -1);
      else if (k === "✓") submit();
      else input.value += k;
    }
    function submit() {
      if (locked || !shell.running || !item) return;
      const v = input.value.trim();
      if (!v) { shell.flash(input, "gm-shake", 300); return; }
      locked = true;
      let ok = false;
      try { ok = !!ctx.check(v, item); } catch { ok = false; }
      stats = applyAnswer(stats, ok, ctx.level, { loseLife: false });
      if (ok) {
        climb(st);
        fb.className = "gm-lv-fb gm-good"; fb.textContent = ["Nice!", "Up you go!", "Great!", "Climbing!"][stats.correct % 4];
        ctx.sfx("correct"); ctx.haptic("success");
        shell.after(0.15, () => shell.burstAt(man, ctx.lowEnd ? 5 : 14));
      } else {
        fb.className = "gm-lv-fb gm-bad"; fb.innerHTML = "Answer: " + ctx.math(item.answerText);
        ctx.sfx("wrong"); ctx.haptic("error");
        shell.flash(input, "gm-shake", 400);
      }
      shell.after(ok ? 0.35 : 1.4, nextQ);
    }
    shell.on(form, "submit", (e) => { e.preventDefault(); submit(); });
    shell.onKey = () => false;
    shell.onTick = (dt) => {
      const r = lavaStep(st, dt, ctx.level, ctx.reducedMotion);
      const toPct = (rung) => clamp(rung / (LAVA.rungs + 1), -0.1, 1);
      man.style.setProperty("--r", toPct(st.climber));
      lava.style.setProperty("--r", Math.max(0, toPct(st.lava) + 0.03));
      const gap = st.climber - st.lava;
      towerEl.classList.toggle("gm-danger", gap < 1);
      shell.hud({ Rung: st.climber + "/" + LAVA.rungs, Score: stats.score, Streak: stats.streak });
      if (r) {
        const won = r === "won";
        if (won) shell.burstAt(flag, ctx.lowEnd ? 10 : 36);
        shell.end({ score: stats.score + (won ? 60 : 0), correct: stats.correct, wrong: stats.wrong, winner: won ? 0 : null, lost: !won });
      }
    };
    shell.hud({ Rung: "0/" + LAVA.rungs, Score: 0, Streak: 0 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
