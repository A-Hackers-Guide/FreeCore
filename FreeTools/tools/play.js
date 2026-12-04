// Games & time helpers (round 3): mental maths trainer, team generator,
// tournaments, scoreboard, time durations and download times.
// Logic lives in lib/play.js; randomness comes from lib/secrets.js (crypto).
import { h, toast, haptic, device, promptDialog, confirmDialog } from "../../core/core.js";
import { btn, field, input, num, textarea, select, seg, toggle, kv, kvList, fmtN, parseNum, copyText, shareRow, errorBox, card, emptyNote, playSound, table } from "../ui.js";
import { randInt, shuffle } from "../lib/secrets.js";
import * as P from "../lib/play.js";

const TEAM_COLORS = ["#2f6fed", "#e53935", "#1f9d6b", "#e0a100", "#7a4dff", "#00acc1", "#d81b60", "#6d4c41", "#43a047", "#fb8c00", "#5c6bc0", "#8d6e63"];
const isTyping = () => { const a = document.activeElement; return !!(a && (a.closest("input,textarea,select,[contenteditable]"))); };
const nameList = (s) => String(s).split(/\n|,/).map((x) => x.trim()).filter(Boolean);

/* ============================================================ maths trainer */
export function mathquiz(ctx) {
  const cfg = Object.assign({ ops: ["add", "sub", "mul", "div"], level: 1, table: 0, mode: "60" }, ctx.pref("cfg", {}));
  const root = h("div.stack.pl-quiz");
  let timer = null;
  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  ctx.cleanup(stopTimer);
  let keyHandler = null;
  ctx.on(document, "keydown", (e) => keyHandler && keyHandler(e));
  const key = () => `${[...cfg.ops].sort().join("")}-${cfg.level}-${cfg.table}-${cfg.mode}`;

  function setup() {
    stopTimer(); keyHandler = null;
    const opChips = h("div.chips", Object.entries(P.QUIZ_OPS).map(([op, sym]) => {
      const b = h("button.chip.pl-op" + (cfg.ops.includes(op) ? ".on" : ""), { type: "button", "aria-pressed": String(cfg.ops.includes(op)), onclick: () => {
        const on = cfg.ops.includes(op);
        if (on && cfg.ops.length === 1) return toast("Keep at least one.");
        cfg.ops = on ? cfg.ops.filter((x) => x !== op) : [...cfg.ops, op];
        b.classList.toggle("on", !on); b.setAttribute("aria-pressed", String(!on)); ctx.setPref("cfg", cfg); bestLine();
      } }, sym);
      return b;
    }));
    const best = h("p.pl-best");
    const bestLine = () => { const b = ctx.pref("best", {})[key()]; best.textContent = b != null ? `Best with these settings: ${b}` : "No best score with these settings yet."; };
    bestLine();
    const tableSel = select([[0, "Any numbers"], ...Array.from({ length: 11 }, (_, i) => [i + 2, `${i + 2} times table`])], cfg.table, (v) => { cfg.table = Number(v); ctx.setPref("cfg", cfg); bestLine(); }, { "aria-label": "Times table" });
    root.replaceChildren(card(
      h("h3", "Operations"), opChips,
      h("h3", "Difficulty"), seg([[1, "Easy"], [2, "Medium"], [3, "Hard"]], cfg.level, (v) => { cfg.level = v; ctx.setPref("cfg", cfg); bestLine(); }, "Difficulty"),
      h("h3", "Times table (for × and ÷)"), tableSel,
      h("h3", "Length"), seg([["60", "1 minute"], ["120", "2 minutes"], ["q20", "20 questions"]], cfg.mode, (v) => { cfg.mode = v; ctx.setPref("cfg", cfg); bestLine(); }, "Length"),
      best,
      btn("play", "Start", play, "primary pl-start")));
    setTimeout(() => root.querySelector(".pl-start")?.focus({ preventScroll: true }), 30);
  }

  function play() {
    const timed = cfg.mode !== "q20", limit = timed ? Number(cfg.mode) : 20;
    let q = null, typed = "", right = 0, wrong = 0, streak = 0, bestStreak = 0, asked = 0, started = Date.now(), locked = false;
    const missed = [];
    const qEl = h("div.pl-q", { "aria-live": "polite" }), ans = h("div.pl-ans", { "aria-label": "Your answer" }), fb = h("div.pl-fb");
    const tEl = h("div.pl-stat"), sEl = h("div.pl-stat"), stEl = h("div.pl-stat");
    const next = () => { q = P.quizQuestion(cfg, randInt); typed = ""; asked++; qEl.textContent = q.text + " = ?"; ans.textContent = " "; locked = false; };
    const show = () => { ans.textContent = typed || " "; };
    const stats = () => {
      const el = (Date.now() - started) / 1000;
      tEl.textContent = timed ? `⏱ ${Math.max(0, Math.ceil(limit - el))}s` : `${Math.min(asked, limit)} / ${limit}`;
      sEl.textContent = `✓ ${right}  ✗ ${wrong}`; stEl.textContent = `🔥 ${streak}`;
      if (timed && el >= limit) finish();
    };
    const submit = () => {
      if (locked || typed === "" || typed === "-") return;
      const ok = Number(typed) === q.answer;
      if (ok) { right++; streak++; bestStreak = Math.max(bestStreak, streak); fb.textContent = "✓ Right!"; fb.className = "pl-fb ok"; haptic("success"); }
      else { wrong++; streak = 0; missed.push(`${q.text} = ${q.answer} (you said ${typed})`); fb.textContent = `✗ ${q.text} = ${q.answer}`; fb.className = "pl-fb bad"; haptic("error"); }
      stats();
      if (!timed && asked >= limit) { locked = true; setTimeout(finish, ok ? 250 : 900); return; }
      if (ok) next(); else { locked = true; setTimeout(() => { if (root.contains(qEl)) next(); }, 900); }
    };
    const press = (k) => {
      if (locked) return;
      if (k === "ok") return submit();
      if (k === "del") typed = typed.slice(0, -1);
      else if (k === "-") typed = typed.startsWith("-") ? typed.slice(1) : "-" + typed;
      else if (typed.replace("-", "").length < 7) typed += k;
      show();
    };
    keyHandler = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".dialog, dialog[open]")) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === "Backspace") { e.preventDefault(); press("del"); }
      else if (e.key === "-") { e.preventDefault(); press("-"); }
      else if (e.key === "Enter" && !(e.target && e.target.closest && e.target.closest("button"))) { e.preventDefault(); submit(); }
      else if (e.key === "Escape") { e.preventDefault(); setup(); }
    };
    const kb = (label, k, cls = "") => h("button.btn.pl-key" + cls, { type: "button", onclick: () => press(k), "aria-label": k === "del" ? "Delete" : k === "ok" ? "Submit answer" : label }, label);
    const pad = h("div.pl-pad", ["7", "8", "9", "4", "5", "6", "1", "2", "3"].map((d) => kb(d, d)), kb("±", "-"), kb("0", "0"), kb("⌫", "del"), kb("OK", "ok", ".primary.pl-ok"));
    function finish() {
      stopTimer(); keyHandler = null;
      const bests = ctx.pref("best", {}), prev = bests[key()];
      const isBest = right > 0 && (prev == null || right > prev);
      if (isBest) { bests[key()] = right; ctx.setPref("best", bests); playSound("chime"); }
      const secs = (Date.now() - started) / 1000, total = right + wrong;
      root.replaceChildren(card(
        h("div.pl-final", h("div.pl-score", String(right)), h("div", "correct answers"), isBest ? h("div.badge.pl-new", "New best!") : prev != null ? h("div.muted", `Best: ${prev}`) : null),
        kvList([kv("Accuracy", total ? Math.round((right / total) * 100) + "%" : "—", { copy: false }), kv("Wrong", String(wrong), { copy: false }),
          kv("Best streak", String(bestStreak), { copy: false }), kv("Average time per answer", total ? fmtN(secs / total, { max: 1 }) + " s" : "—", { copy: false })]),
        missed.length ? h("details", h("summary", `Review mistakes (${missed.length})`), h("ul.pl-missed", missed.map((m) => h("li", m)))) : null,
        h("div.row.wrap", btn("repeat", "Play again", play, "primary pl-again"), btn("tune", "Change settings", setup, "ghost"))));
      setTimeout(() => root.querySelector(".pl-again")?.focus({ preventScroll: true }), 30);
    }
    root.replaceChildren(h("div.pl-play",
      h("div.pl-stats", tEl, sEl, stEl),
      qEl, ans, fb, pad,
      h("div.row.wrap.pl-playfoot", btn("close", "Stop", () => finish(), "ghost sm"), h("span.small.muted", "Type the answer and press Enter, or use the keys."))));
    started = Date.now(); next(); stats();
    timer = setInterval(stats, 250);
    setTimeout(() => pad.querySelector("button")?.focus({ preventScroll: true }), 30);
  }
  setup();
  return root;
}

/* ============================================================ team generator */
export function team(ctx) {
  const names = textarea({ rows: 8, value: ctx.pref("names", "Alex\nSam\nJordan\nTaylor\nCasey\nRiley\nMorgan\nJamie"), "aria-label": "Names, one per line", placeholder: "One name per line. Start a name with * for a captain." });
  let mode = ctx.pref("mode", "teams");
  const count = num({ value: ctx.pref("count", "2"), "aria-label": "Number" });
  const countLabel = h("span");
  const out = h("div.pl-teams"), err = errorBox();
  let result = ctx.pref("last", null);
  if (!Array.isArray(result) || (result[0] && !Array.isArray(result[0].m))) result = null;
  const setLabel = () => { countLabel.textContent = mode === "teams" ? "Number of teams" : "People per team"; };
  const shareWrap = h("div", { hidden: true });
  const render = () => {
    if (!shareWrap.firstChild) shareWrap.append(shareRow(() => text(), { title: "Teams" }));
    shareWrap.hidden = !result;
    if (!result) { out.replaceChildren(emptyNote("Your teams will appear here.")); return; }
    out.replaceChildren(...result.map((t, i) => h("div.pl-team", { style: { "--c": TEAM_COLORS[i % TEAM_COLORS.length] } },
      h("h3", `Team ${i + 1}`, h("span.muted.small", ` · ${t.m.length}`)),
      h("ol", t.m.map((n, k) => h("li", k === 0 && t.cap ? h("strong", n + " ★") : n))))));
  };
  const make = () => {
    err.show("");
    ctx.setPref("names", names.value); ctx.setPref("count", count.value);
    const raw = nameList(names.value);
    const caps = raw.filter((n) => n.startsWith("*")).map((n) => n.replace(/^\*+\s*/, ""));
    const all = raw.map((n) => n.replace(/^\*+\s*/, ""));
    if (all.length < 2) { err.show("Enter at least two names."); return; }
    const k = Math.max(1, Math.round(parseNum(count.value) || 2));
    const nTeams = mode === "teams" ? Math.min(k, all.length) : P.teamsForSize(all.length, k);
    const capsShuffled = shuffle(caps);
    const final = P.makeTeams([...capsShuffled, ...shuffle(all.filter((n) => !caps.includes(n)))], nTeams, capsShuffled);
    result = final.map((m, i) => ({ m, cap: i < capsShuffled.length }));
    ctx.setPref("last", result);
    haptic("success");
    render();
  };
  const text = () => (result || []).map((t, i) => `Team ${i + 1}: ${t.m.join(", ")}`).join("\n");
  setLabel(); render();
  return h("div.stack",
    h("div.pl-teamgrid",
      h("div.stack",
        field("Names (one per line, * for a captain)", names),
        seg([["teams", "Number of teams"], ["size", "People per team"]], mode, (v) => { mode = v; ctx.setPref("mode", v); setLabel(); }, "Split by"),
        h("label.field", countLabel, count),
        h("div.row.wrap", btn("shuffle", "Make teams", make, "primary pl-big"), btn("delete", "Clear names", () => { names.value = ""; names.focus(); }, "ghost")),
        err),
      h("div.stack", out, shareWrap)),
    h("p.small.muted", "Each draw uses your device's secure random generator. Captains are spread one per team; extra people go to the smallest teams so sizes differ by at most one."));
}

/* ================================================================ tournament */
export function tournament(ctx) {
  const st = Object.assign({ names: "Lions\nTigers\nBears\nWolves\nEagles\nSharks", type: "rr", twice: false, shuffle: true, plan: null }, ctx.pref("state", {}));
  const names = textarea({ rows: 7, value: st.names, "aria-label": "Players or teams, one per line" });
  const out = h("div.stack"), err = errorBox();
  const save = () => { st.names = names.value; ctx.setPref("state", st); };
  const render = () => {
    const p = st.plan;
    if (!p) { out.replaceChildren(emptyNote("Enter the players or teams and press Make fixtures.")); return; }
    if (p.type === "rr") {
      out.replaceChildren(h("div.pl-rounds", p.rounds.map((r, i) => card(h("h3", `Round ${i + 1}`),
        h("ul.pl-fixtures", r.map(([a, b]) => h("li", b === null ? h("span.muted", `${a} has a bye`) : h("span", h("strong", a), " vs ", h("strong", b)))))))),
      shareRow(() => p.rounds.map((r, i) => `Round ${i + 1}\n` + r.map(([a, b]) => (b === null ? `  ${a}: bye` : `  ${a} vs ${b}`)).join("\n")).join("\n\n"), { title: "Fixtures" }));
      return;
    }
    const br = p.bracket, champ = P.champion(br);
    out.replaceChildren(
      champ ? h("div.pl-champ", "🏆 ", champ, " wins!") : null,
      h("div.pl-bracket", br.rounds.map((r, ri) => h("div.pl-bround", h("h3", P.roundName(ri, br.rounds.length)),
        r.map((m, mi) => {
          if (P.isBye(m)) return h("div.pl-match.bye", h("div.pl-slot.win", m.a ?? m.b), h("div.pl-slot.muted", "bye"));
          const slot = (who) => who === null
            ? h("div.pl-slot.muted", "…")
            : h("button.pl-slot" + (m.winner === who ? ".win" : m.winner ? ".lose" : ""), { type: "button", "aria-pressed": String(m.winner === who), "aria-label": `${who} wins`, onclick: () => { P.setWinner(br, ri, mi, who); haptic("tap"); save(); render(); } }, who);
          return h("div.pl-match", slot(m.a), slot(m.b));
        })))),
      h("p.small.muted", "Tap the winner of each match to send them through. Tap the other name to change a result."),
      shareRow(() => br.rounds.map((r, ri) => P.roundName(ri, br.rounds.length) + "\n" + r.map((m) => `  ${m.a ?? "bye"} vs ${m.b ?? "bye"}${m.winner ? ` → ${m.winner}` : ""}`).join("\n")).join("\n\n"), { title: "Bracket" }));
  };
  const make = () => {
    err.show("");
    let list = [...new Set(nameList(names.value))];
    if (list.length < 2) { err.show("Enter at least two players or teams."); return; }
    if (list.length > 64) { err.show("Up to 64 players, please."); return; }
    if (st.shuffle) list = shuffle(list);
    if (st.type === "rr") {
      let rounds = P.roundRobin(list);
      if (st.twice) rounds = rounds.concat(rounds.map((r) => r.map(([a, b]) => (b === null ? [a, b] : [b, a]))));
      st.plan = { type: "rr", rounds };
    } else st.plan = { type: "ko", bracket: P.knockout(list) };
    save(); render();
  };
  render();
  return h("div.stack",
    h("div.pl-tsetup",
      field("Players or teams (one per line)", names),
      h("div.stack",
        seg([["rr", "Round robin"], ["ko", "Knockout"]], st.type, (v) => { st.type = v; save(); }, "Format"),
        toggle("Shuffle the draw", st.shuffle, (v) => { st.shuffle = v; save(); }, "Off: the list order is the seeding"),
        toggle("Play everyone twice (round robin)", st.twice, (v) => { st.twice = v; save(); }),
        h("div.row.wrap", btn("flag", "Make fixtures", make, "primary"), btn("delete", "Clear", () => { st.plan = null; save(); render(); }, "ghost")),
        err)),
    out);
}

/* ================================================================ scoreboard */
export async function scoreboard(ctx) {
  const def = { players: [{ name: "Player 1", score: 0 }, { name: "Player 2", score: 0 }], target: 0, low: false, step: 1 };
  const g = Object.assign(def, await ctx.saved.get("scoreboard", def));
  let sel = 0, announced = false;
  const save = () => ctx.saved.set("scoreboard", g);
  const board = h("div.pl-board"), banner = h("div.pl-champ", { hidden: true });
  const leader = () => {
    if (g.players.length < 2) return -1;
    const s = g.players.map((p) => p.score), best = g.low ? Math.min(...s) : Math.max(...s);
    return s.filter((x) => x === best).length === 1 ? s.indexOf(best) : -1;
  };
  const bump = (i, d) => {
    const p = g.players[i]; if (!p) return;
    p.score = Math.round((p.score + d) * 100) / 100; sel = i;
    haptic(d > 0 ? "tap" : "select"); save(); render(true);
  };
  function render(keepFocus) {
    const focusKey = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    const lead = leader();
    board.replaceChildren(...g.players.map((p, i) => h("div.pl-player" + (i === sel ? ".sel" : "") + (i === lead ? ".lead" : ""), { style: { "--c": TEAM_COLORS[i % TEAM_COLORS.length] }, onclick: (e) => { if (!e.target.closest("button")) { sel = i; render(); } } },
      h("div.row.pl-phead",
        h("button.linkish.grow.ellipsis.pl-pname", { type: "button", dataset: { k: "n" + i }, "aria-label": `Rename ${p.name}`, onclick: async () => { const n = await promptDialog("Name", { value: p.name }); if (n != null && n.trim()) { p.name = n.trim().slice(0, 30); save(); render(); } } }, (i === lead ? "👑 " : "") + p.name),
        h("button.icon-btn.sm", { type: "button", "aria-label": `Remove ${p.name}`, dataset: { k: "x" + i }, onclick: async () => { if (await confirmDialog(`Remove ${p.name}?`, "", "Remove", true)) { g.players.splice(i, 1); sel = Math.min(sel, g.players.length - 1); save(); render(); } }, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>' })),
      h("div.pl-pscore", { "aria-live": "polite" }, String(p.score)),
      g.target ? h("div.pl-prog", h("span", { style: { width: Math.max(0, Math.min(100, (p.score / g.target) * 100)) + "%" } })) : null,
      h("div.pl-pbtns",
        h("button.btn.pl-minus", { type: "button", dataset: { k: "m" + i }, "aria-label": `${p.name} minus ${g.step}`, onclick: () => bump(i, -g.step) }, "−"),
        h("button.btn.primary.pl-plus", { type: "button", dataset: { k: "p" + i }, "aria-label": `${p.name} plus ${g.step}`, onclick: () => bump(i, g.step) }, "+"),
        h("button.btn.ghost.pl-plus5", { type: "button", dataset: { k: "f" + i }, "aria-label": `${p.name} plus ${g.step * 5}`, onclick: () => bump(i, g.step * 5) }, "+" + g.step * 5)))));
    if (focusKey) board.querySelector(`[data-k="${focusKey}"]`)?.focus({ preventScroll: true });
    const won = g.target ? g.players.findIndex((p) => (g.low ? p.score >= g.target : p.score >= g.target)) : -1;
    if (won >= 0) {
      const w = g.low ? g.players[leader()] || g.players[won] : g.players[won];
      banner.hidden = false;
      banner.textContent = g.low ? `${g.players[won].name} reached ${g.target}: ${w.name} wins with the lowest score!` : `🏆 ${w.name} wins!`;
      if (!announced) { announced = true; playSound("chime"); haptic("success"); }
    } else { banner.hidden = true; announced = false; }
  }
  const target = num({ value: g.target ? String(g.target) : "", placeholder: "none", "aria-label": "Target score", onchange: () => { g.target = Math.max(0, parseNum(target.value) || 0); save(); render(); } });
  const step = num({ value: String(g.step), "aria-label": "Points per tap", onchange: () => { const v = parseNum(step.value); g.step = v > 0 ? v : 1; step.value = String(g.step); save(); render(); } });
  const free = () => !isTyping() && !document.activeElement?.closest?.("button,select");
  ctx.key("+", "Add a point to the selected player", () => bump(sel, g.step)); ctx.key("=", "Add a point", () => bump(sel, g.step));
  ctx.key("-", "Take a point off", () => bump(sel, -g.step));
  ctx.key("arrowup", "Add a point", () => bump(sel, g.step), { when: free });
  ctx.key("arrowdown", "Take a point off", () => bump(sel, -g.step), { when: free });
  ctx.key("arrowright", "Next player", () => { sel = (sel + 1) % g.players.length; render(); }, { when: free });
  ctx.key("arrowleft", "Previous player", () => { sel = (sel - 1 + g.players.length) % g.players.length; render(); }, { when: free });
  for (let i = 1; i <= 9; i++) ctx.key(String(i), `Select player ${i}`, () => { if (g.players[i - 1]) { sel = i - 1; render(); } }, { when: () => !isTyping() });
  render();
  return h("div.stack.pl-sbwrap",
    banner, board,
    h("div.row.wrap",
      btn("add", "Add player", () => { if (g.players.length >= 12) return toast("Up to 12 players."); g.players.push({ name: `Player ${g.players.length + 1}`, score: 0 }); save(); render(); }, "ghost"),
      btn("repeat", "Reset scores", async () => { if (await confirmDialog("Reset all scores to 0?", "", "Reset", true)) { g.players.forEach((p) => (p.score = 0)); save(); render(); } }, "ghost"),
      btn("check", "Copy scores", () => copyText(g.players.map((p) => `${p.name}: ${p.score}`).join("\n")), "ghost sm")),
    h("div.grid3", field("Target score", target), field("Points per tap", step),
      h("div.field", toggle("Lowest score wins", g.low, (v) => { g.low = v; save(); render(); }, "For golf and some card games"))),
    h("p.small.muted", "Keys: + / − score for the selected player, 1-9 pick a player; with the remote, move to a button and press OK. The game is saved on this device."));
}

/* ========================================================== time durations */
export function duration(ctx) {
  let mode = ctx.pref("mode", "sum");
  const box = h("div.stack");
  const lines = textarea({ rows: 7, value: ctx.pref("lines", "1:30\n45m\n2h 15m\n-20m"), "aria-label": "Durations, one per line", placeholder: "1:30:00\n45m\n2h 15m\n-10m" });
  const res = h("div.stack");
  const calcSum = () => {
    ctx.setPref("lines", lines.value);
    const s = P.sumDurations(lines.value);
    if (!s.lines.length) { res.replaceChildren(emptyNote("Type durations, one per line.")); return; }
    res.replaceChildren(
      kvList([kv("Total", P.fmtHMS(s.total), { big: true, mono: true }), kv("In words", P.fmtWords(s.total)),
        kv("Decimal hours", fmtN(s.total / 3600, { max: 4 })), kv("Minutes", fmtN(s.total / 60, { max: 2 })), kv("Seconds", fmtN(s.total, { max: 3 }))]),
      s.bad ? h("div.err", `${s.bad} line${s.bad > 1 ? "s" : ""} not understood: ${s.lines.filter((l) => !Number.isFinite(l.secs)).map((l) => `"${l.line}"`).join(", ")}`) : null,
      h("details", h("summary", "Each line"), table([["Line", "Read as"], ...s.lines.map((l) => [l.line, Number.isFinite(l.secs) ? P.fmtHMS(l.secs) : "?"])])),
      shareRow(() => `Total ${P.fmtHMS(s.total)} (${fmtN(s.total / 3600, { max: 4 })} h)`));
  };
  lines.addEventListener("input", calcSum);
  const a = input({ value: ctx.pref("a", "22:00"), "aria-label": "Start time", placeholder: "22:00 or 9:30 pm" });
  const b = input({ value: ctx.pref("b", "06:30"), "aria-label": "End time", placeholder: "06:30" });
  const brk = num({ value: ctx.pref("brk", ""), placeholder: "0", "aria-label": "Break in minutes" });
  const res2 = h("div.stack");
  const calcBetween = () => {
    ctx.setPref("a", a.value); ctx.setPref("b", b.value); ctx.setPref("brk", brk.value);
    const m = P.clockDiff(a.value, b.value);
    if (!Number.isFinite(m)) { res2.replaceChildren(emptyNote("Enter two clock times like 9:00 and 17:30 (or 9am, 5:30 pm).")); return; }
    const net = m - (parseNum(brk.value) || 0), x = P.parseClockTime(a.value), y = P.parseClockTime(b.value);
    res2.replaceChildren(kvList([kv("Time between", P.fmtHMS(net * 60).replace(/:00$/, ""), { big: true, mono: true }), kv("In words", P.fmtWords(net * 60)), kv("Decimal hours", fmtN(net / 60, { max: 4 })),
      y < x ? kv("Note", "Goes past midnight", { copy: false }) : null].filter(Boolean)));
  };
  [a, b, brk].forEach((e) => e.addEventListener("input", calcBetween));
  const render = () => {
    if (mode === "sum") { box.replaceChildren(field("Durations (one per line; start with - to subtract)", lines), res); calcSum(); }
    else { box.replaceChildren(h("div.grid3", field("From", a), field("To", b), field("Minus a break (minutes)", brk)), res2); calcBetween(); }
  };
  render();
  return h("div.stack.narrow",
    seg([["sum", "Add up durations"], ["between", "Between two times"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Mode"),
    box,
    h("p.small.muted", "Understands 1:30 (1 h 30 min), 1:30:15, 45m, 2h 15m, 1.5h, 90s and 1d; a bare number counts as minutes."));
}

/* =========================================================== download time */
export function dltime(ctx) {
  let mode = ctx.pref("mode", "time");
  const v = Object.assign({ size: "4.7", su: "GB", speed: "100", sp: "Mbps", oh: "0", target: "10m" }, ctx.pref("v", {}));
  const size = num({ value: v.size, "aria-label": "File size" }), speed = num({ value: v.speed, "aria-label": "Speed" }), oh = num({ value: v.oh, "aria-label": "Overhead percent" }), target = input({ value: v.target, "aria-label": "Time to finish in", placeholder: "10m, 1h 30m" });
  let su = v.su, sp = v.sp;
  const suSel = select(Object.keys(P.SIZE_UNITS).map((k) => [k, k]), su, (x) => { su = x; calc(); }, { "aria-label": "Size unit" });
  const spSel = select(Object.keys(P.SPEED_UNITS).map((k) => [k, k]), sp, (x) => { sp = x; calc(); }, { "aria-label": "Speed unit" });
  const res = h("div.stack"), form = h("div.stack");
  const fmtSpeed = (bps) => (bps >= 1e9 ? `${fmtN(bps / 1e9, { max: 2 })} Gbps` : bps >= 1e6 ? `${fmtN(bps / 1e6, { max: 2 })} Mbps` : `${fmtN(bps / 1e3, { max: 2 })} kbps`) + ` · ${fmtN(bps / 8e6, { max: 2 })} MB/s`;
  const fmtT = (s) => (Number.isFinite(s) ? (s < 1 ? `${fmtN(s * 1000, { max: 0 })} ms` : P.fmtWords(s)) : "—");
  function calc() {
    ctx.setPref("v", { size: size.value, su, speed: speed.value, sp, oh: oh.value, target: target.value });
    const bytes = parseNum(size.value) * P.SIZE_UNITS[su], o = parseNum(oh.value) || 0;
    if (!(bytes > 0)) { res.replaceChildren(emptyNote("Enter the file size.")); return; }
    if (mode === "time") {
      const bps = parseNum(speed.value) * P.SPEED_UNITS[sp];
      if (!(bps > 0)) { res.replaceChildren(emptyNote("Enter the connection speed.")); return; }
      const s = P.downloadSeconds(bytes, bps, o);
      const common = [1e6, 10e6, 50e6, 100e6, 300e6, 1e9];
      res.replaceChildren(kvList([kv("Transfer time", fmtT(s), { big: true }), kv("h:mm:ss", P.fmtHMS(Math.round(s)), { mono: true }), kv("Speed", fmtSpeed(bps))]),
        table([["At", "Time"], ...common.map((c) => [fmtSpeed(c).split(" · ")[0], fmtT(P.downloadSeconds(bytes, c, o))])]),
        shareRow(() => `${size.value} ${su} at ${speed.value} ${sp}: ${fmtT(s)}`));
    } else {
      const secs = P.parseDur(target.value);
      if (!(secs > 0)) { res.replaceChildren(emptyNote("Enter the time, like 10m or 1h 30m.")); return; }
      const need = P.speedNeeded(bytes, secs, o);
      res.replaceChildren(kvList([kv("Speed needed", fmtSpeed(need), { big: true }), kv("In", P.fmtWords(secs))]), shareRow(() => `${size.value} ${su} in ${P.fmtWords(secs)} needs ${fmtSpeed(need)}`));
    }
  }
  [size, speed, oh, target].forEach((e) => e.addEventListener("input", calc));
  const render = () => {
    form.replaceChildren(
      h("div.grid2", field("File size", h("div.row.pl-unitrow", size, suSel)),
        mode === "time" ? field("Connection speed", h("div.row.pl-unitrow", speed, spSel)) : field("Finish in", target),
        field("Overhead (%)", oh, "About 10% is typical for real-world downloads")));
    calc();
  };
  render();
  return h("div.stack.narrow",
    seg([["time", "How long will it take?"], ["speed", "Speed needed"]], mode, (x) => { mode = x; ctx.setPref("mode", x); render(); }, "Mode"),
    form, res,
    h("p.small.muted", "Internet speeds are quoted in megabits (Mbps); file sizes in megabytes. 1 byte = 8 bits. KB/MB/GB are decimal (1000), KiB/MiB/GiB binary (1024), which is what Windows shows as \"GB\"."));
}
