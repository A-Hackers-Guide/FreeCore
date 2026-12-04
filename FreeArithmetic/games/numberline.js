// Frog Hop: move the frog to the answer's spot on a number line and hop.
// Items without a numeric answer become lily pads labelled with the choices.
import { createShell, safeNext, applyAnswer, newStats, hearts, el, button, clamp, numericValue } from "./common.js";

export const HOP = { rounds: 10, lives: 3, pad: 0.06 };
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };

// Choose a number line for a numeric answer. Positions are integer tick indices
// i in [minI, maxI]; the value of tick i is i * step (step = 1/den for fractions).
// Returns null when the answer can't sit exactly on a tick (then use choices).
export function lineRange(a, r, level = 1) {
  const value = numericValue(a);
  if (value == null || Math.abs(value) > 1e6) return null;
  level = clamp(level, 1, 5);
  let den = 1, dp = 0;
  if (a.kind === "frac" && !Number.isInteger(value)) {
    den = Math.abs(a.d) / gcd(a.n, a.d);
    if (den > 12) return null;
  } else if (!Number.isInteger(value)) {
    const s = String(value);
    if (/e/i.test(s)) return null;
    dp = (s.split(".")[1] || "").length;
    if (dp > 2) return null;
  }
  const scale = den > 1 ? den : 10 ** dp;
  const vi = Math.round(value * scale);
  let n = level <= 2 ? 10 : 20;
  if (den > 1) n = clamp(den * 2, 4, 20);
  const k = r.int(1, n - 1);
  const minI = vi - k, maxI = minI + n;
  let labelEvery = [1, 2, 5, 10, 10][level - 1];
  if (den > 1) labelEvery = level <= 2 && den <= 4 ? 1 : den;
  if (dp > 0 && level >= 3) labelEvery = 5;
  return { minI, maxI, vi, n, den, dp, scale, labelEvery };
}
export const indexToPct = (i, rg) => (i - rg.minI) / (rg.maxI - rg.minI);
export const pctToIndex = (p, rg) => clamp(rg.minI + Math.round(clamp(p, 0, 1) * (rg.maxI - rg.minI)), rg.minI, rg.maxI);
export const indexValue = (i, rg) => i / rg.scale;
// Markup label for tick i.
export function tickLabel(i, rg) {
  if (rg.den > 1) {
    if (i % rg.den === 0) return String(i / rg.den);
    const g = gcd(i, rg.den), n = i / g, d = rg.den / g;
    return `$${n < 0 ? "-" : ""}\\frac{${Math.abs(n)}}{${d}}$`;
  }
  if (rg.dp > 0) return (i / rg.scale).toFixed(rg.dp);
  return String(i);
}
// Should tick i show its number? Ends and every labelEvery-th tick (never the answer
// unless it falls on a labelled tick by chance at gentle levels).
export const showLabel = (i, rg) => i === rg.minI || i === rg.maxI || i % rg.labelEvery === 0;

const frogSvg = `<svg viewBox="0 0 48 40" aria-hidden="true"><ellipse cx="24" cy="27" rx="18" ry="11" fill="#22c55e"/><ellipse cx="24" cy="31" rx="11" ry="6" fill="#bbf7d0"/><circle cx="14" cy="13" r="7" fill="#22c55e"/><circle cx="34" cy="13" r="7" fill="#22c55e"/><circle cx="14" cy="12" r="4" fill="#fff"/><circle cx="34" cy="12" r="4" fill="#fff"/><circle cx="15" cy="12.5" r="2" fill="#111"/><circle cx="33" cy="12.5" r="2" fill="#111"/><path d="M17 26 Q24 30 31 26" stroke="#14532d" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M6 34 Q2 38 8 38 M42 34 Q46 38 40 38" stroke="#16a34a" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;

const game = {
  id: "numberline", name: "Frog Hop", icon: "🐸",
  desc: "Hop the frog to the right spot on the number line.",
  players: [1], input: "both",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0e7490"/><path d="M6 46 H58" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M10 41 v10 M22 41 v10 M34 41 v10 M46 41 v10 M58 41 v10" stroke="#fff" stroke-width="2"/><path d="M14 30 Q28 6 42 30" stroke="#fde047" stroke-width="2" stroke-dasharray="3 3" fill="none"/><g transform="translate(30 22) scale(.5)">${frogSvg.replace(/<\/?svg[^>]*>/g, "")}</g></svg>`,
  howTo: "Work out the answer, move the frog to that spot on the number line, then press Hop! If there are no numbers, hop onto the lily pad with the right answer.",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      capture: true,
      controls: () => ctx.touch ? "Tap the line (or ◀ ▶) to aim, then Hop!" : "Left / right arrows aim, Enter or Space hops. Mouse: click the line.",
      onStart: () => nextRound(),
    });
    const qBar = el("div", "gm-q gm-hop-q");
    const pond = el("div", "gm-hop-pond");
    const line = el("div", "gm-hop-line");
    const frog = el("div", "gm-hop-frog", frogSvg);
    const marker = el("div", "gm-hop-marker");
    pond.append(line, marker, frog);
    const ctrls = el("div", "gm-hop-ctrls");
    const left = button("gm-btn gm-hop-arrow", "◀", () => move(-1));
    const hopBtn = button("gm-btn gm-primary gm-hop-go", "Hop!", () => hop());
    const right = button("gm-btn gm-hop-arrow", "▶", () => move(1));
    left.setAttribute("aria-label", "Move left"); right.setAttribute("aria-label", "Move right");
    for (const b of [left, hopBtn, right]) b.tabIndex = -1;
    ctrls.append(left, hopBtn, right);
    shell.stage.append(qBar, pond, ctrls);

    let stats = newStats(HOP.lives), round = 0, item = null, rg = null, cur = 0, locked = true, padsMode = false, pads = [];
    const pctToX = (p) => HOP.pad + p * (1 - 2 * HOP.pad);

    function nextRound() {
      if (shell.ended) return;
      if (round >= HOP.rounds) { finish(true); return; }
      round++;
      item = safeNext(ctx);
      qBar.innerHTML = ctx.math(item.q);
      line.innerHTML = "";
      marker.hidden = true;
      rg = lineRange(item.a, ctx.rng, ctx.level);
      padsMode = !rg;
      pond.classList.toggle("gm-pads", padsMode);
      if (rg) {
        for (let i = rg.minI; i <= rg.maxI; i++) {
          const tk = el("div", "gm-hop-tick" + (i % (rg.den > 1 ? rg.den : 5) === 0 ? " gm-major" : ""));
          tk.style.setProperty("--x", pctToX(indexToPct(i, rg)));
          if (showLabel(i, rg)) tk.append(el("span", "gm-hop-lbl", ctx.math(tickLabel(i, rg))));
          line.append(tk);
        }
        cur = Math.round((rg.minI + rg.maxI) / 2);
      } else {
        const order = item.choices.map((_, i) => i);
        pads = order.map((ci, k) => {
          const p = el("div", "gm-hop-pad", `<span>${ctx.math(item.choices[ci])}</span>`);
          p.style.setProperty("--x", ((k + 0.5) / item.choices.length).toFixed(4));
          line.append(p);
          return { ci, el: p, k };
        });
        cur = 0;
      }
      frog.classList.add("gm-home");
      place(false);
      setTimeout(() => frog.classList.remove("gm-home"), 20);
      locked = false;
      shell.focusRoot();
    }
    function place(anim = true) {
      frog.classList.toggle("gm-noanim", !anim);
      frog.style.setProperty("--x", (padsMode ? (cur + 0.5) / pads.length : pctToX(indexToPct(cur, rg))).toFixed(4));
      if (padsMode) pads.forEach((p, k) => p.el.classList.toggle("gm-sel", k === cur));
    }
    function move(d) {
      if (locked || !shell.running) return;
      const max = padsMode ? pads.length - 1 : rg.maxI, min = padsMode ? 0 : rg.minI;
      const nv = clamp(cur + d, min, max);
      if (nv !== cur) { cur = nv; place(); ctx.sfx("tick"); }
    }
    function hop() {
      if (locked || !shell.running) return;
      locked = true;
      const ok = padsMode ? pads[cur].ci === item.correct : cur === rg.vi;
      stats = applyAnswer(stats, ok, ctx.level);
      frog.classList.remove("gm-jump"); void frog.offsetWidth; frog.classList.add("gm-jump");
      if (ok) { ctx.sfx("correct"); ctx.haptic("success"); shell.after(0.3, () => shell.burstAt(frog)); }
      else {
        ctx.sfx("wrong"); ctx.haptic("error");
        if (padsMode) pads.find((p) => p.ci === item.correct)?.el.classList.add("gm-right");
        else { marker.hidden = false; marker.style.setProperty("--x", pctToX(indexToPct(rg.vi, rg))); marker.innerHTML = `<span>${ctx.math(item.answerText || tickLabel(rg.vi, rg))}</span>`; }
        shell.flash(frog, "gm-splash", 600);
      }
      if (stats.lives <= 0) { shell.after(1.2, () => finish(false)); return; }
      shell.after(ok ? 0.8 : 1.6, nextRound);
    }
    function finish(won) {
      shell.end({ score: stats.score + (won ? stats.lives * 10 : 0), correct: stats.correct, wrong: stats.wrong, winner: won ? 0 : null, lost: !won });
    }
    shell.onKey = (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "ArrowDown") { move(-1); return true; }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "ArrowUp") { move(1); return true; }
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") { if (e.target === root || e.target === document.body || !e.target.closest?.("button")) { hop(); return true; } }
      return false;
    };
    shell.onAction = hop;
    const aimAt = (e) => {
      const r = line.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width;
      if (padsMode) cur = clamp(Math.floor(fx * pads.length), 0, pads.length - 1);
      else cur = pctToIndex((fx - HOP.pad) / (1 - 2 * HOP.pad), rg);
      place();
    };
    let aiming = false;
    shell.on(pond, "pointerdown", (e) => { if (locked || !shell.running) return; aiming = true; pond.setPointerCapture?.(e.pointerId); aimAt(e); e.preventDefault(); });
    shell.on(pond, "pointermove", (e) => { if (aiming && !locked) aimAt(e); });
    shell.on(pond, "pointerup", () => { aiming = false; });
    shell.on(pond, "pointercancel", () => { aiming = false; });
    shell.onTick = () => shell.hud({ Score: stats.score, Round: round + "/" + HOP.rounds, Hearts: hearts(stats.lives, HOP.lives) });
    shell.hud({ Score: 0, Round: "0/" + HOP.rounds, Hearts: hearts(HOP.lives, HOP.lives) });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
