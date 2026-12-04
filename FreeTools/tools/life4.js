// FreeTools round 4 (life4): productivity & home tools: meeting cost timer,
// agenda timer, teleprompter, decision matrix, pros & cons, Eisenhower matrix,
// checklists, recipe nutrition, mortgage overpayments, carbon footprint,
// rent vs buy and tyre sizes. Logic lives in lib/life4.js.
import { h, toast, haptic, keepAwake, debounce, confirmDialog, downloadBlob, uid } from "../../core/core.js";
import * as F from "../lib/life4.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, money, parseNum, copyBtn, shareRow, card, emptyNote, errorBox, select, range, table, disclaimer, digits } from "../ui.js";

const pn = (el, d = 0) => { const v = parseNum(el.value); return Number.isFinite(v) ? v : d; };
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return (hh ? hh + ":" + String(mm).padStart(2, "0") : String(mm)) + ":" + String(ss).padStart(2, "0"); };
const fillPrefs = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };

/* ============================================================ meeting cost */
export function meetingcost(ctx) {
  const rows = ctx.pref("rows", [{ n: 4, rate: 45, per: "hour" }, { n: 1, rate: 90000, per: "year" }]);
  const overhead = num({ value: ctx.pref("oh", "0"), "aria-label": "Overhead percent" });
  const list = h("div.stack");
  const big = digits("0.00"), timeEl = h("div.r4-mc-time"), rateEl = h("div.small.muted");
  let running = false, started = 0, acc = ctx.pref("acc", 0);
  const perHour = () => F.hourlyCost(rows, 2080, pn(overhead));
  const save = () => ctx.setPref("rows", rows);
  const renderRows = () => list.replaceChildren(...rows.map((r, i) => {
    const n = num({ value: String(r.n), "aria-label": "People", inputmode: "numeric", oninput: () => { r.n = pn(n); save(); tick(); } });
    const rate = num({ value: String(r.rate), "aria-label": "Pay", oninput: () => { r.rate = pn(rate); save(); tick(); } });
    return h("div.r4-mcrow", n, h("span.muted", "people at"), rate, select([["hour", "per hour"], ["year", "per year"]], r.per, (v) => { r.per = v; save(); tick(); }, { "aria-label": "Pay period" }),
      rows.length > 1 ? (() => { const b = btn("close", "", () => { rows.splice(i, 1); save(); renderRows(); tick(); }, "ghost sm"); b.setAttribute("aria-label", "Remove this group"); return b; })() : null);
  }), btn("add", "Add a group", () => { rows.push({ n: 1, rate: 30, per: "hour" }); save(); renderRows(); }, "ghost sm"));
  const elapsed = () => acc + (running ? Date.now() - started : 0);
  const tick = () => { const ms = elapsed(), c = F.meetingCost(perHour(), ms); big.textContent = money(c); timeEl.textContent = clock(ms); rateEl.textContent = `${money(perHour())} per hour · ${money(perHour() / 60)} per minute`; };
  const startBtn = btn("play", "Start", () => toggleRun(), "primary lg-btn");
  const toggleRun = async () => {
    if (running) { acc = elapsed(); running = false; ctx.setPref("acc", acc); startBtn.lastChild.textContent = "Resume"; keepAwake(false, "meetingcost"); }
    else { started = Date.now(); running = true; startBtn.lastChild.textContent = "Pause"; keepAwake(true, "meetingcost"); }
    haptic("tap");
  };
  ctx.every(250, tick);
  ctx.cleanup(() => { if (running) ctx.setPref("acc", elapsed()); keepAwake(false, "meetingcost"); });
  overhead.addEventListener("input", () => { ctx.setPref("oh", overhead.value); tick(); });
  renderRows(); tick();
  const est = num({ value: ctx.pref("est", "60"), "aria-label": "Planned minutes" });
  const estOut = h("div.small.muted");
  const updEst = () => { ctx.setPref("est", est.value); estOut.textContent = `A ${pn(est)}-minute meeting costs about ${money(F.meetingCost(perHour(), pn(est) * 60000))}; weekly for a year, ${money(F.meetingCost(perHour(), pn(est) * 60000) * 52)}.`; };
  est.addEventListener("input", updEst); updEst();
  return h("div.stack", h("div.r4-mc", big, timeEl, rateEl, h("div.row.wrap", { style: "justify-content:center" }, startBtn, btn("delete", "Reset", () => { acc = 0; running = false; ctx.setPref("acc", 0); startBtn.lastChild.textContent = "Start"; tick(); }, "ghost"))),
    card(h("h3", "Who's in the meeting"), list, field("Overhead on top of pay (%)", overhead, "Benefits, office, tax: often 20-40%. Salaries use 2,080 working hours a year.")),
    card(h("h3", "Before you book it"), field("Planned length (minutes)", est), estOut));
}

/* ================================================================ agenda */
export function agenda(ctx) {
  const ta = textarea({ rows: 6, value: ctx.pref("items", "5 Welcome & goals\n15 Project update\n20 Decisions needed\n10 Questions\n5 Next steps"), "aria-label": "Agenda items: minutes then title" });
  const start = input({ type: "time", value: ctx.pref("start", "09:30"), "aria-label": "Start time" });
  const plan = h("div"), live = h("div.r4-agenda-live");
  let runIdx = -1, itemStart = 0, overAcc = 0;
  const parse = () => ta.value.split(/\r?\n/).map((l) => /^\s*(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes)?\s*[-–:.]?\s*(.*)$/.exec(l)).filter(Boolean).map((m) => ({ min: Math.min(Number(m[1]) || 0, 1440), title: m[2] || "Item" })); // at most a day per item
  const render = () => {
    ctx.setPref("items", ta.value); ctx.setPref("start", start.value);
    const [hh, mm] = (/^[0-9]{1,2}:[0-9]{2}/.test(start.value) ? start.value : "09:00").split(":").map(Number), p = F.agendaPlan(parse(), hh * 60 + mm);
    plan.replaceChildren(p.rows.length ? table([["Time", "Item", "Min"], ...p.rows.map((r, i) => [`${F.hhmm(r.start)}–${F.hhmm(r.end)}`, h("span" + (i === runIdx ? ".r4-best" : ""), r.title), String(r.min)]), ["", h("strong", `Ends ${F.hhmm(p.end)}`), h("strong", String(p.total))]]) : emptyNote("Add items like “10 Project update”."));
  };
  let liveFor = -2, dEl = null, barEl = null, behindEl = null;
  const next = () => {
    const items = parse(), it = items[runIdx];
    if (it) overAcc += Math.max(0, Date.now() - itemStart - it.min * 60000);
    runIdx++; itemStart = Date.now();
    if (runIdx >= items.length) { toast(overAcc ? `Done, ${clock(overAcc)} over` : "Done on time!"); runIdx = -1; overAcc = 0; }
    render(); tick(); haptic("tap");
  };
  const tick = () => {
    const items = parse();
    if (runIdx < 0 || runIdx >= items.length) { if (liveFor !== -1) { live.replaceChildren(); liveFor = -1; } return; }
    const it = items[runIdx], used = Date.now() - itemStart, left = it.min * 60000 - used;
    if (liveFor !== runIdx) {
      liveFor = runIdx;
      dEl = digits(""); barEl = h("div"); behindEl = h("div.small.muted");
      live.replaceChildren(h("div.small.muted", `Item ${runIdx + 1} of ${items.length}`), h("div.r4-agenda-title", it.title), dEl, h("div.r4-progress", barEl), behindEl,
        h("div.row.wrap", { style: "justify-content:center" }, btn("next", runIdx < items.length - 1 ? "Next item" : "Finish", next, "primary"),
          btn("stop", "Stop", () => { runIdx = -1; overAcc = 0; render(); tick(); }, "ghost")));
    }
    dEl.textContent = (left < 0 ? "+" : "") + clock(Math.abs(left));
    barEl.style.width = Math.min(100, (used / (it.min * 60000)) * 100) + "%";
    barEl.parentNode.classList.toggle("over", left < 0);
    behindEl.textContent = overAcc > 0 ? `Running ${clock(overAcc)} behind` : "";
  };
  ctx.every(500, tick);
  ta.addEventListener("input", debounce(render, 150)); start.addEventListener("input", render);
  render();
  return h("div.stack", h("div.grid2", field("Items: minutes then title, one per line", ta), field("Start time", start)), plan,
    h("div.row.wrap", btn("play", "Run the meeting", () => { runIdx = 0; liveFor = -2; overAcc = 0; itemStart = Date.now(); render(); tick(); }, "primary"), copyBtn(() => { const [hh, mm] = (start.value || "09:00").split(":").map(Number); return F.agendaPlan(parse(), hh * 60 + mm).rows.map((r) => `${F.hhmm(r.start)}  ${r.title} (${r.min} min)`).join("\n"); }, "Copy agenda")), live);
}

/* ============================================================ teleprompter */
export function teleprompter(ctx) {
  const ta = textarea({ rows: 8, value: ctx.pref("text", "Paste your script here.\n\nThe text scrolls at your speaking speed. Tap the screen or press Space to pause, and use the arrow keys to nudge the speed.\n\nLook just below the camera and speak naturally."), "aria-label": "Script" });
  const wpm = num({ value: ctx.pref("wpm", "140"), "aria-label": "Words per minute", inputmode: "numeric" });
  const size = num({ value: ctx.pref("size", "44"), "aria-label": "Text size", inputmode: "numeric" });
  let mirror = ctx.pref("mirror", false), running = false, pos = 0, last = 0;
  const words = () => (ta.value.match(/\S+/g) || []).length;
  const info = h("div.small.muted");
  const updInfo = () => { info.textContent = `${words()} words · about ${clock(F.speechSeconds(words(), pn(wpm, 140)) * 1000)} at ${pn(wpm, 140)} wpm`; ctx.setPref("text", ta.value.length < 100000 ? ta.value : ""); ctx.setPref("wpm", wpm.value); ctx.setPref("size", size.value); };
  const stage = h("div.r4-tp", { tabindex: "0", "data-nav": "capture" });
  const inner = h("div.r4-tp-inner");
  stage.append(inner, h("div.r4-tp-line"));
  const setup = () => { inner.textContent = ta.value; inner.style.fontSize = pn(size, 44) + "px"; inner.style.transform = `translateY(${-pos}px)` + (mirror ? " scaleX(-1)" : ""); };
  const loop = (ts) => {
    if (!running) return;
    const dt = last ? (ts - last) / 1000 : 0; last = ts;
    const total = inner.scrollHeight, speed = F.scrollSpeed(total, words(), pn(wpm, 140));
    pos += speed * dt;
    if (pos >= total) { running = false; pos = total; }
    inner.style.transform = `translateY(${-pos}px)` + (mirror ? " scaleX(-1)" : "");
    requestAnimationFrame(loop);
  };
  const play = async () => { running = !running; last = 0; playBtn.lastChild.textContent = running ? "Pause" : "Play"; keepAwake(running, "teleprompter"); if (running) requestAnimationFrame(loop); };
  const playBtn = btn("play", "Play", play, "primary");
  stage.addEventListener("click", play);
  ctx.key("space", "Play / pause the teleprompter", play, { when: () => document.activeElement !== ta });
  ctx.key("arrowup", "Faster", () => { wpm.value = String(pn(wpm, 140) + 10); updInfo(); }, { when: () => document.activeElement !== ta });
  ctx.key("arrowdown", "Slower", () => { wpm.value = String(Math.max(40, pn(wpm, 140) - 10)); updInfo(); }, { when: () => document.activeElement !== ta });
  ctx.cleanup(() => { running = false; keepAwake(false, "teleprompter"); });
  for (const el of [ta, wpm, size]) el.addEventListener("input", () => { updInfo(); setup(); });
  updInfo(); setup();
  return h("div.stack", ta, h("div.grid3", field("Speed (words per minute)", wpm), field("Text size (px)", size), h("div", toggle("Mirror (for a glass prompter)", mirror, (v) => { mirror = v; ctx.setPref("mirror", v); setup(); }))), info,
    h("div.row.wrap", playBtn, btn("back", "Back to start", () => { pos = 0; setup(); }, "ghost"), btn("fullscreen", "Full screen", () => stage.requestFullscreen?.().catch(() => {}), "ghost")), stage);
}

/* ======================================================== decision matrix */
export function decision(ctx) {
  const st = ctx.pref("dm", { options: ["Option A", "Option B", "Option C"], criteria: [{ name: "Cost", weight: 3 }, { name: "Quality", weight: 2 }, { name: "Speed", weight: 1 }], scores: [[3, 4, 2], [5, 2, 3], [2, 5, 4]] });
  const box = h("div.stack"), res = h("div.stack");
  const save = () => ctx.setPref("dm", st);
  const render = () => {
    const head = h("tr", h("th", "Option"), st.criteria.map((c, j) => h("th", h("input.input.r4-cell", { value: c.name, "aria-label": "Criterion name", oninput: (e) => { c.name = e.target.value; save(); calc(); } }),
      h("div.r4-weight", h("span.small.muted", "weight"), h("input.input.r4-cell.num", { value: String(c.weight), inputmode: "decimal", "aria-label": `Weight of ${c.name}`, oninput: (e) => { c.weight = parseNum(e.target.value) || 0; save(); calc(); } })),
      st.criteria.length > 1 ? h("button.linkish.small", { type: "button", onclick: () => { st.criteria.splice(j, 1); st.scores.forEach((r) => r.splice(j, 1)); save(); render(); } }, "remove") : null)), h("th", ""));
    const body = st.options.map((o, i) => h("tr", h("td", h("input.input.r4-cell", { value: o, "aria-label": "Option name", oninput: (e) => { st.options[i] = e.target.value; save(); calc(); } })),
      st.criteria.map((c, j) => h("td", h("input.input.r4-cell.num", { value: String(st.scores[i]?.[j] ?? 0), inputmode: "decimal", "aria-label": `${o}: ${c.name} score`, oninput: (e) => { st.scores[i][j] = parseNum(e.target.value) || 0; save(); calc(); } }))),
      h("td", st.options.length > 1 ? h("button.linkish.small", { type: "button", onclick: () => { st.options.splice(i, 1); st.scores.splice(i, 1); save(); render(); } }, "remove") : null)));
    box.replaceChildren(h("div.table-wrap", h("table.tbl.r4-dm", h("thead", head), h("tbody", body))),
      h("div.row.wrap", btn("add", "Add option", () => { st.options.push("Option " + String.fromCharCode(65 + st.options.length)); st.scores.push(st.criteria.map(() => 3)); save(); render(); }, "ghost sm"),
        btn("add", "Add criterion", () => { st.criteria.push({ name: "Criterion", weight: 1 }); st.scores.forEach((r) => r.push(3)); save(); render(); }, "ghost sm")));
    calc();
  };
  const calc = () => {
    const r = F.decisionMatrix(st.options, st.criteria, st.scores);
    res.replaceChildren(card(h("h3", r.tie ? "It's a tie at the top" : `Best: ${r.ranked[0].option}`), h("div.bars", r.ranked.map((x) => h("div.bar-row", h("div.ellipsis", `${x.rank}. ${x.option}`), h("div.bar", h("span", { style: { width: x.pct + "%" } })), h("div.bar-v", `${fmtN(x.total, { max: 1 })} (${fmtN(x.pct, { max: 0 })}%)`))))),
      shareRow(() => r.ranked.map((x) => `${x.rank}. ${x.option}: ${fmtN(x.total, { max: 1 })}`).join("\n")));
  };
  render();
  return h("div.stack", h("p.small.muted", "Score each option for each criterion (1 bad … 5 great), and give important criteria a bigger weight."), box, res);
}

/* ============================================================ pros & cons */
export function proscons(ctx) {
  const st = ctx.pref("pc", { q: "Should I take the new job?", pros: [{ text: "Higher salary", weight: 4 }, { text: "Shorter commute", weight: 3 }], cons: [{ text: "Leaving my team", weight: 3 }] });
  const q = input({ value: st.q, "aria-label": "Decision", oninput: () => { st.q = q.value; save(); } });
  const lists = h("div.grid2"), res = h("div");
  const save = () => ctx.setPref("pc", st);
  const col = (key, label) => {
    const items = st[key];
    return card(h("h3", label), ...items.map((it, i) => h("div.r4-pcrow",
      h("input.input", { value: it.text, "aria-label": label + " item", oninput: (e) => { it.text = e.target.value; save(); } }),
      select([[1, "1 minor"], [2, "2"], [3, "3"], [4, "4"], [5, "5 major"]], it.weight, (v) => { it.weight = Number(v); save(); calc(); }, { "aria-label": "Weight" }),
      (() => { const b = btn("close", "", () => { items.splice(i, 1); save(); render(); }, "ghost sm"); b.setAttribute("aria-label", "Remove " + label.toLowerCase().replace(/s$/, "") + " " + (i + 1)); return b; })())),
      btn("add", "Add", () => { items.push({ text: "", weight: 3 }); save(); render(); setTimeout(() => { const all = lists.querySelectorAll(".r4-pcrow input"); all[all.length - 1]?.focus(); }); }, "ghost sm"));
  };
  const calc = () => {
    const r = F.prosCons(st.pros, st.cons);
    res.replaceChildren(h("div.r4-scale", h("div.r4-scale-pro", { style: { flex: String(Math.max(0.01, r.pros)) } }, `Pros ${r.pros}`), h("div.r4-scale-con", { style: { flex: String(Math.max(0.01, r.cons)) } }, `Cons ${r.cons}`)),
      h("div.r4-verdict" + (r.ratio >= 0.55 ? ".ok" : r.ratio <= 0.45 ? ".no" : ""), r.verdict), h("p.small.muted", "A tool to think with, not an oracle: if the result feels wrong, that feeling is worth listening to."));
  };
  const render = () => { lists.replaceChildren(col("pros", "Pros"), col("cons", "Cons")); calc(); };
  render();
  return h("div.stack", field("What are you deciding?", q), lists, res);
}

/* ============================================================ Eisenhower */
export async function eisenhower(ctx) {
  const st = await ctx.saved.get("eisenhower", { items: [{ id: "1", text: "Finish the report due tomorrow", q: 1 }, { id: "2", text: "Plan next quarter", q: 2 }, { id: "3", text: "Reply to non-urgent emails", q: 3 }, { id: "4", text: "Scroll social media", q: 4 }] });
  const save = () => ctx.saved.set("eisenhower", st);
  const Q = { 1: ["Do now", "Urgent & important"], 2: ["Schedule", "Important, not urgent"], 3: ["Delegate", "Urgent, not important"], 4: ["Drop", "Neither"] };
  const grid = h("div.r4-eis");
  const add = input({ placeholder: "New task", "aria-label": "New task" });
  let addQ = 1;
  const render = () => grid.replaceChildren(...[1, 2, 3, 4].map((q) => h("section.r4-eisq.q" + q, { ondragover: (e) => e.preventDefault(), ondrop: (e) => { const id = e.dataTransfer.getData("text/plain"); const it = st.items.find((x) => x.id === id); if (it) { it.q = q; save(); render(); } } },
    h("h3", Q[q][0], h("span.small.muted", " · " + Q[q][1])),
    h("ul", st.items.filter((x) => x.q === q).map((it) => h("li", { draggable: "true", ondragstart: (e) => e.dataTransfer.setData("text/plain", it.id) },
      h("label.r4-eisitem", h("input", { type: "checkbox", checked: !!it.done, onchange: (e) => { it.done = e.target.checked; save(); render(); } }), h("span" + (it.done ? ".r4-done" : ""), it.text)),
      select([[1, "Do"], [2, "Schedule"], [3, "Delegate"], [4, "Drop"]], it.q, (v) => { it.q = Number(v); save(); render(); }, { "aria-label": "Move to" }),
      h("button.linkish.small", { type: "button", "aria-label": "Delete task", onclick: () => { st.items = st.items.filter((x) => x !== it); save(); render(); } }, "×")))))));
  const doAdd = () => { if (!add.value.trim()) return; st.items.push({ id: uid(), text: add.value.trim(), q: addQ }); add.value = ""; save(); render(); add.focus(); };
  add.addEventListener("keydown", (e) => { if (e.key === "Enter") doAdd(); });
  render();
  return h("div.stack", h("div.row.wrap", add, seg([[1, "Do"], [2, "Schedule"], [3, "Delegate"], [4, "Drop"]], addQ, (v) => { addQ = Number(v); }, "Quadrant"), btn("add", "Add", doAdd, "primary")), grid,
    h("div.row.wrap", btn("delete", "Clear done", () => { st.items = st.items.filter((x) => !x.done); save(); render(); }, "ghost sm"), copyBtn(() => [1, 2, 3, 4].map((q) => `${Q[q][0]}:\n` + st.items.filter((x) => x.q === q).map((x) => `${x.done ? "[x]" : "[ ]"} ${x.text}`).join("\n")).join("\n\n"), "Copy as text")),
    h("p.small.muted", "Drag tasks between boxes (or use the menu). Saved on this device."));
}

/* ============================================================ checklists */
export async function checklists(ctx) {
  const st = await ctx.saved.get("checklists", { lists: [], cur: null });
  const save = () => ctx.saved.set("checklists", st);
  const body = h("div.stack");
  const newFrom = (key) => { const id = uid(); st.lists.push({ id, name: F.CHECKLIST_NAMES[key] || "My list", items: (F.CHECKLISTS[key] || []).map((t) => ({ text: t, done: false })) }); st.cur = id; save(); render(); };
  const render = () => {
    const L = st.lists.find((x) => x.id === st.cur);
    if (!L) {
      body.replaceChildren(h("h3", "Start a checklist"), h("div.tgrid", Object.keys(F.CHECKLISTS).map((k) => h("button.ttile", { type: "button", onclick: () => newFrom(k) }, h("span.glyph", "✓"), h("span.tt-name", F.CHECKLIST_NAMES[k]), h("span.tt-desc", `${F.CHECKLISTS[k].length} items`)))),
        h("button.btn", { type: "button", onclick: () => newFrom("blank") }, "Blank list"),
        st.lists.length ? card(h("h3", "Your lists"), h("div.list", st.lists.map((x) => { const p = F.progress(x.items); return h("button.item", { type: "button", onclick: () => { st.cur = x.id; save(); render(); } }, h("span.meta", h("span.title", x.name), h("span.sub", `${p.done}/${p.total} done`))); }))) : null);
      return;
    }
    const p = F.progress(L.items);
    const add = input({ placeholder: "Add an item", "aria-label": "New item", onkeydown: (e) => { if (e.key === "Enter" && add.value.trim()) { L.items.push({ text: add.value.trim(), done: false }); save(); render(); body.querySelector(".r4-cl-add input")?.focus(); } } });
    body.replaceChildren(h("div.row.wrap", btn("back", "All lists", () => { st.cur = null; save(); render(); }, "ghost sm"),
      h("input.input.r4-cl-name", { value: L.name, "aria-label": "List name", oninput: (e) => { L.name = e.target.value; save(); } })),
      h("div.r4-progress", h("div", { style: { width: p.pct + "%" } })), h("div.small.muted", `${p.done} of ${p.total} done`),
      h("ul.r4-cl", L.items.map((it, i) => h("li", h("label", h("input", { type: "checkbox", checked: it.done, onchange: (e) => { it.done = e.target.checked; save(); render(); haptic("select"); } }), h("span" + (it.done ? ".r4-done" : ""), it.text)),
        h("button.linkish.small.r4-noprint", { type: "button", "aria-label": "Remove item", onclick: () => { L.items.splice(i, 1); save(); render(); } }, "×")))),
      h("div.r4-cl-add.r4-noprint", add),
      h("div.row.wrap.r4-noprint", btn("file", "Print", () => window.print(), "ghost sm"), copyBtn(() => L.items.map((x) => `${x.done ? "☑" : "☐"} ${x.text}`).join("\n"), "Copy"),
        btn("history", "Untick all", () => { L.items.forEach((x) => { x.done = false; }); save(); render(); }, "ghost sm"),
        btn("delete", "Delete list", async () => { if (await confirmDialog("Delete this list?", `"${L.name}" is removed from this device.`, "Delete", true)) { st.lists = st.lists.filter((x) => x !== L); st.cur = null; save(); render(); } }, "ghost sm")));
  };
  render();
  return h("div.stack", body);
}

/* ============================================================ nutrition */
export function nutrition(ctx) {
  const ta = textarea({ rows: 8, value: ctx.pref("recipe", "2 cups flour\n1 cup sugar\n100 g butter\n2 eggs\n1 cup milk\n1 tsp baking powder"), "aria-label": "Ingredients, one per line" });
  const serv = num({ value: ctx.pref("serv", "8"), "aria-label": "Servings", inputmode: "numeric" });
  const out = h("div.stack");
  const run = () => {
    ctx.setPref("recipe", ta.value); ctx.setPref("serv", serv.value);
    const r = F.nutrition(ta.value, Math.max(1, pn(serv, 1)));
    const f1 = (x) => fmtN(x, { max: 1 });
    out.replaceChildren(kvList([kv("Per serving", `${fmtN(r.per.kcal, { max: 0 })} kcal`, { big: true }), kv("Protein · carbs · fat", `${f1(r.per.protein)} g · ${f1(r.per.carbs)} g · ${f1(r.per.fat)} g`), kv("Fibre", `${f1(r.per.fibre)} g`), kv("Whole recipe", `${fmtN(r.total.kcal, { max: 0 })} kcal · ${fmtN(r.total.grams, { max: 0 })} g of ingredients`)]),
      table([["Ingredient", "Matched as", "Grams", "kcal"], ...r.items.map((it) => [it.line, it.food ? it.food[0] : h("span.r4-warn", "not recognised"), it.food ? fmtN(it.grams, { max: 0 }) : "—", it.food ? fmtN(it.kcal, { max: 0 }) : "—"])]),
      r.unknown ? h("p.small.muted", `${r.unknown} line${r.unknown > 1 ? "s" : ""} not recognised: write grams and a plain food name (e.g. “150 g chicken”).`) : null,
      disclaimer("Approximate: values are rounded averages per 100 g from public food tables, and cup weights vary. Not for medical diets; check packaging for exact numbers."));
  };
  for (const el of [ta, serv]) el.addEventListener("input", debounce(run, 200));
  run();
  return h("div.stack", h("div.grid2", field("Ingredients, one per line", ta, "e.g. 2 cups flour · 200 g chicken · 3 eggs · 1 tbsp olive oil"), field("Servings", serv)), out,
    h("details.small", h("summary", `Foods it knows (${F.FOODS.length})`), h("p.muted", F.FOODS.map((f) => f[0]).join(", "))));
}

/* ============================================================ overpayment */
export function overpay(ctx) {
  const P = num({ value: "250000", "aria-label": "Loan balance" }), rate = num({ value: "4.5", "aria-label": "Interest rate" }), yrs = num({ value: "25", "aria-label": "Years left" });
  const extra = num({ value: "200", "aria-label": "Extra each month" }), lumps = textarea({ rows: 3, value: "12 5000", "aria-label": "Lump sums: month amount" });
  fillPrefs(ctx, { P, rate, yrs, extra, lumps });
  let mode = ctx.pref("mode", "term");
  const out = h("div.stack");
  const run = () => {
    const p = pn(P), r = pn(rate), n = Math.round(pn(yrs) * 12);
    if (!(p > 0 && n > 0)) { out.replaceChildren(emptyNote("Enter the balance, rate and years left.")); return; }
    if (n > 600 || p > 1e12 || !(r >= 0 && r < 100)) { out.replaceChildren(emptyNote("Use up to 50 years, a rate from 0 to 100% and a realistic balance.")); return; }
    const L = lumps.value.split(/\r?\n/).map((l) => l.trim().split(/[\s,]+/)).filter((x) => x.length >= 2).map(([m, a]) => ({ month: parseInt(m, 10), amount: parseNum(a) })).filter((x) => x.month > 0 && x.amount > 0);
    const base = F.amortize(p, r, n), over = F.amortize(p, r, n, { extra: pn(extra), lumps: L, mode });
    const saved = base.interest - over.interest, months = base.months - over.months;
    const yearsTxt = (m) => `${Math.floor(m / 12)} yr ${m % 12} mo`;
    const byYear = [];
    for (let y = 1; y <= Math.ceil(base.months / 12); y++) { const b = base.rows[Math.min(base.rows.length, y * 12) - 1], o = over.rows[Math.min(over.rows.length, y * 12) - 1]; byYear.push([String(y), money(b ? b.balance : 0), money(o && y * 12 <= over.months + 11 ? o.balance : 0)]); }
    out.replaceChildren(kvList([kv("Interest saved", money(saved), { big: true }), mode === "term" ? kv("Paid off sooner by", months > 0 ? yearsTxt(months) : "—") : kv("New monthly payment (after lumps)", money(over.lastPayment)),
      kv("Monthly payment now", money(base.firstPayment)), kv("Total interest without / with overpaying", `${money(base.interest)} / ${money(over.interest)}`), kv("Mortgage-free in", yearsTxt(over.months))]),
      h("details", h("summary", "Balance year by year"), table([["Year", "Without", "With overpayments"], ...byYear])),
      disclaimer("Assumes a fixed rate, monthly interest and no overpayment fees. Many lenders cap penalty-free overpayments (often 10% a year): check yours."));
  };
  for (const el of [P, rate, yrs, extra, lumps]) el.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", h("div.grid3", field("Balance", P), field("Interest rate (%)", rate), field("Years left", yrs), field("Extra every month", extra)),
    field("One-off lump sums: month number and amount, one per line", lumps, "e.g. “12 5000” = 5,000 after the first year"),
    seg([["term", "Keep the payment, finish sooner"], ["payment", "Keep the term, lower the payment"]], mode, (v) => { mode = v; ctx.setPref("mode", v); run(); }, "After a lump sum"), out);
}

/* ============================================================ carbon */
export function carbon(ctx) {
  const f = { petrolKm: num({ value: "150", "aria-label": "Petrol car km per week" }), dieselKm: num({ value: "0", "aria-label": "Diesel" }), evKm: num({ value: "0", "aria-label": "Electric car" }),
    busKm: num({ value: "20", "aria-label": "Bus km per week" }), trainKm: num({ value: "30", "aria-label": "Train km per week" }), flightsShort: num({ value: "1", "aria-label": "Short return flights per year" }), flightsLong: num({ value: "0", "aria-label": "Long return flights per year" }),
    kwh: num({ value: "250", "aria-label": "Electricity kWh per month" }), gasKwh: num({ value: "800", "aria-label": "Gas kWh per month" }), people: num({ value: "2", "aria-label": "People at home" }) };
  fillPrefs(ctx, f);
  let diet = ctx.pref("diet", "average"), green = ctx.pref("green", false);
  const out = h("div.stack");
  const run = () => {
    const r = F.footprint({ ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, Math.max(0, pn(el))])), diet, greenPower: green });
    const parts = [["Car & transport", r.travel], ["Flights", r.flights], ["Home energy", r.home], ["Food", r.food]], max = Math.max(...parts.map((p) => p[1]), 1);
    out.replaceChildren(kv("Estimated yearly footprint", `${fmtN(r.tonnes, { max: 1 })} tonnes CO₂e`, { big: true }),
      h("div.bars", parts.map(([n, v]) => h("div.bar-row", h("div", n), h("div.bar", h("span", { style: { width: (v / max) * 100 + "%" } })), h("div.bar-v", `${fmtN(v / 1000, { max: 2 })} t`)))),
      h("p.small", `For comparison: the world average is roughly 4.7 t of CO₂ per person from fossil fuels, and about 2.3 t a person by 2030 is in line with the 1.5 °C goal. Your biggest slice is ${parts.sort((a, b) => b[1] - a[1])[0][0].toLowerCase()}.`),
      disclaimer("A rough estimate with simplified average factors (e.g. 0.17 kg per km for a petrol car, 0.4 kg per kWh of grid electricity). Real numbers depend on your car, grid and habits. Shopping and services aren't included."));
  };
  for (const el of Object.values(f)) el.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack",
    card(h("h3", "Travel (per week, km)"), h("div.grid3", field("Petrol / hybrid car", f.petrolKm), field("Diesel car", f.dieselKm), field("Electric car", f.evKm), field("Bus", f.busKm), field("Train / metro", f.trainKm))),
    card(h("h3", "Flights (return trips per year)"), h("div.grid2", field("Short (under ~3 h)", f.flightsShort), field("Long-haul", f.flightsLong))),
    card(h("h3", "Home (per month)"), h("div.grid3", field("Electricity kWh", f.kwh), field("Gas kWh", f.gasKwh), field("People sharing", f.people)), toggle("Renewable electricity tariff / solar", green, (v) => { green = v; ctx.setPref("green", v); run(); })),
    card(h("h3", "Food"), seg([["meat", "Lots of meat"], ["average", "Average"], ["lowmeat", "Little meat"], ["pescatarian", "Fish, no meat"], ["vegetarian", "Vegetarian"], ["vegan", "Vegan"]], diet, (v) => { diet = v; ctx.setPref("diet", v); run(); }, "Diet")),
    out);
}

/* ============================================================ rent vs buy */
export function rentbuy(ctx) {
  const f = { price: num({ value: "300000", "aria-label": "Home price" }), down: num({ value: "60000", "aria-label": "Deposit" }), rate: num({ value: "5", "aria-label": "Mortgage rate" }), years: num({ value: "25", "aria-label": "Mortgage years" }),
    rent: num({ value: "1300", "aria-label": "Monthly rent" }), horizon: num({ value: "10", "aria-label": "Years to compare" }), growth: num({ value: "3", "aria-label": "House price growth" }), rentGrowth: num({ value: "3", "aria-label": "Rent increase" }),
    invest: num({ value: "5", "aria-label": "Investment return" }), taxPct: num({ value: "1", "aria-label": "Property tax %" }), maintPct: num({ value: "1", "aria-label": "Maintenance %" }), buyCostPct: num({ value: "3", "aria-label": "Buying costs %" }), sellCostPct: num({ value: "3", "aria-label": "Selling costs %" }) };
  fillPrefs(ctx, f);
  const out = h("div.stack");
  const run = () => {
    const p = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, pn(el)]));
    if (!(p.price > 0 && p.horizon >= 1 && p.years > 0 && p.years <= 50 && p.down >= 0 && p.down < p.price && p.rate >= 0 && p.rate < 100)) { out.replaceChildren(emptyNote("Check the price, deposit and years.")); return; }
    p.horizon = Math.min(40, Math.round(p.horizon));
    const r = F.rentVsBuy(p);
    out.replaceChildren(h("div.r4-verdict" + (r.better === "buy" ? ".ok" : ""), r.better === "buy" ? `Buying comes out ahead after ${p.horizon} years` : `Renting and investing comes out ahead after ${p.horizon} years`),
      kvList([kv("Net worth if you buy", money(r.buyerWorth), { big: true }), kv("Net worth if you rent & invest", money(r.renterWorth), { big: true }), kv("Monthly mortgage payment", money(r.payment)), kv("Buying pays off from year", r.breakEven ? String(r.breakEven) : "not within this period")]),
      h("details", h("summary", "Year by year"), table([["Year", "Buy: equity after selling costs", "Rent: investments"], ...r.yearly.map((y) => [String(y.year), money(y.buyerWorth), money(y.renterWorth)])])),
      disclaimer("A simplified model: the renter invests the deposit, buying costs and any monthly difference. Taxes, fees and future rates change the answer: use it to explore, not as financial advice."));
  };
  for (const el of Object.values(f)) el.addEventListener("input", debounce(run, 200));
  run();
  return h("div.stack", h("div.grid3", field("Home price", f.price), field("Deposit", f.down), field("Mortgage rate %", f.rate), field("Mortgage years", f.years), field("Monthly rent", f.rent), field("Years to compare", f.horizon)),
    h("details.card.tcard", h("summary", "Assumptions"), h("div.grid3", field("House prices rise % / yr", f.growth), field("Rent rises % / yr", f.rentGrowth), field("Investments return % / yr", f.invest), field("Property tax % / yr", f.taxPct), field("Maintenance % / yr", f.maintPct), field("Buying costs %", f.buyCostPct), field("Selling costs %", f.sellCostPct))), out);
}

/* ================================================================== tyres */
export function tyres(ctx) {
  const a = input({ value: ctx.pref("a", "205/55 R16"), "aria-label": "Current tyre size", class: "mono" }), b = input({ value: ctx.pref("b", "225/45 R17"), "aria-label": "New tyre size", class: "mono" });
  const out = h("div.stack"), err = errorBox();
  const run = () => {
    ctx.setPref("a", a.value); ctx.setPref("b", b.value);
    try {
      const c = F.compareTyres(a.value, b.value); err.show("");
      const mm = (x) => `${fmtN(x, { max: 1 })} mm (${fmtN(x / 25.4, { max: 2 })}″)`;
      const ok = Math.abs(c.diffPct) <= 3;
      out.replaceChildren(table([["", a.value.trim(), b.value.trim(), "Difference"], ["Width", mm(c.a.width), mm(c.b.width), `${fmtN(c.b.width - c.a.width, { max: 1 })} mm`], ["Sidewall", mm(c.a.sidewall), mm(c.b.sidewall), `${fmtN(c.b.sidewall - c.a.sidewall, { max: 1 })} mm`],
        ["Overall diameter", mm(c.a.diameter), mm(c.b.diameter), `${fmtN(c.diffPct, { max: 2 })}%`], ["Circumference", mm(c.a.circumference), mm(c.b.circumference), ""], ["Revolutions per km", fmtN(c.a.revsPerKm, { max: 0 }), fmtN(c.b.revsPerKm, { max: 0 }), ""]]),
        kvList([kv("When the speedometer shows 100", `you're really doing ${fmtN(c.speedoAt100, { max: 1 })}`, { big: true }), kv("Rule of thumb", ok ? "Within ±3%: usually fine" : "More than 3% different: check with a tyre fitter")]),
        disclaimer("Also check load and speed ratings, clearance and what your vehicle's manufacturer allows."));
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  for (const el of [a, b]) el.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", h("div.grid2", field("Current size", a, "From the sidewall, e.g. 205/55 R16"), field("New size", b)), err, out);
}
