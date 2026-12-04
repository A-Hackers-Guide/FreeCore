// Round 9: "Tonight" — a three-question picker that suggests ONE thing to
// watch from the free public sources, and "What fits my time", which fills
// the time you have (or the time until bed) from what you've started, saved
// and your own unwatched videos. Logic in tonight.js; everything you answer
// stays on this device (prefs "tonight").
import { h, fmt, toast } from "../../core/core.js";
import { S, prefs, isKids, profiles, sourceOK, jfVisible, watchHref, archiveSearch, nasaSearch, commonsSearch } from "../ctx.js";
import { LENGTHS, MOODS, WHO, tonightSpecs, pickTonight, tonightExclude, fitCandidates, fitToTime, minutesUntil } from "../tonight.js";
import { tile, emptyBox, errorBox, vi, pageHead, itemHref, SOURCES } from "../ui.js";
import { toQueueItem } from "../queueui.js";
import { routeHref } from "../safe.js";

const BUDGETS = [30, 45, 60, 90, 120, 180];
const allowedFor = () => {
  const p = profiles.current();
  return (src) => sourceOK(src) && (src !== "local" || !isKids() || !!p.allowLocal) && (src !== "jellyfin" || jfVisible()) && (src !== "stream" || !isKids());
};

// One search per spec; cards come back through the app's cached, kid-filtered calls.
async function loadSpec(spec, seed) {
  const page = 1 + (seed % 3);
  if (spec.source === "archive") return (await archiveSearch({ collection: spec.collection, extra: spec.extra || "", rows: 50, page })).items || [];
  if (spec.source === "nasa") return (await nasaSearch({ q: spec.q, page: 1 + (seed % 2), pageSize: 40 })).items || [];
  if (spec.source === "commons") return (await commonsSearch({ q: spec.q, limit: 40 })).items || [];
  return [];
}

export function tonightPage(_, query = {}) {
  const root = h("div.page.tonight");
  let mode = query.mode === "fit" ? "fit" : "pick";
  const saved = prefs.get("tonight") || {};
  const ans = { length: LENGTHS[saved.length] ? saved.length : "long", mood: MOODS[saved.mood] ? saved.mood : "surprise", who: isKids() ? "family" : WHO[saved.who] ? saved.who : "me" };
  const skipped = [];
  const tabs = h("div.chips.tonight-tabs", { role: "tablist" });
  const body = h("div.tonight-body");
  root.append(pageHead("Tonight"), h("p.muted", "Answer three quick questions and get one suggestion, or let FreeVideo fill the time you have. Your answers stay on this device."), tabs, body);

  const drawTabs = () => tabs.replaceChildren(...[["pick", "Pick something for me", "shuffle"], ["fit", "What fits my time", "timer"]].map(([k, l, ic]) =>
    h("button.chip" + (mode === k ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(mode === k), onclick: () => { mode = k; history.replaceState(null, "", "#/tonight" + (k === "fit" ? "?mode=fit" : "")); drawTabs(); draw(); } }, vi(ic), l)));

  const group = (title, map, key, opts = {}) => h("fieldset.tq", h("legend", title),
    h("div.chips.wrap", { role: "radiogroup", "aria-label": title }, Object.entries(map).map(([k, v]) => {
      const label = typeof v === "string" ? v : v.label;
      return h("button.chip" + (ans[key] === k ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(ans[key] === k), disabled: opts.locked ? ans[key] !== k : false, title: v.hint || "",
        onclick: (e) => { ans[key] = k; prefs.set("tonight", { ...ans }); const box = e.currentTarget.parentElement; box.querySelectorAll("button").forEach((b) => { const on = b === e.currentTarget; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); } },
        v.icon ? vi(v.icon) : null, label);
    })));

  /* ------------------------------------------------------------ pick */
  const result = h("div.tonight-result", { "aria-live": "polite" });
  async function pick() {
    const seed = (Date.now() ^ (skipped.length * 2654435761)) >>> 0;
    const plan = tonightSpecs(ans, { kids: isKids(), allowed: allowedFor(), seed });
    if (!plan.specs.length) { result.replaceChildren(emptyBox("lock", "No sources to pick from", "This profile can't use the sources these suggestions come from. Try another mood, or change the profile's sources.")); return; }
    result.replaceChildren(h("div.center", h("span.spinner"), h("p.muted", "Finding something good…")));
    const exclude = tonightExclude({ watched: S.finishedMap(), ratings: S.ratings.all(), skipped });
    let card = null, err = null;
    for (const [i, spec] of plan.specs.entries()) {
      try { card = pickTonight(await loadSpec(spec, seed + i), { length: plan.length, exclude, seed: seed + i }); }
      catch (e) { err = e; }
      if (card) break;
    }
    if (!card) { result.replaceChildren(err ? errorBox(err, pick) : emptyBox("search", "Nothing new found", "You may have seen everything this search finds. Try another mood or length.")); return; }
    showPick(card, plan);
  }
  function showPick(c, plan) {
    const key = `${c.source}:${c.id}`;
    const play = h("a.btn.primary", { href: watchHref(c.source, c.id) }, vi("play"), "Play");
    const laterBtn = h("button.btn.ghost", { type: "button", onclick: () => { const on = S.later.toggle(c); laterBtn.lastChild.textContent = on ? "Saved" : "Watch later"; toast(on ? "Saved to Watch later" : "Removed from Watch later"); } }, vi("watchLater"), h("span", S.later.has(c.source, c.id) ? "Saved" : "Watch later"));
    result.replaceChildren(h("div.card.tonight-pick",
      h("div.tonight-art", tile(c, { noMenu: true })),
      h("div.stack.tonight-meta",
        h("div.muted.small", `${MOODS[plan.mood].label} · ${LENGTHS[plan.length].hint}${plan.family ? " · all ages" : ""}`),
        h("h2", String(c.title || "Untitled")),
        h("div.muted", [SOURCES[c.source]?.label, c.year, c.runtime ? fmt.time(c.runtime) : ""].filter(Boolean).join(" · ")),
        c.description ? h("p.tonight-desc", String(c.description).replace(/<[^>]*>/g, " ").slice(0, 320)) : null,
        h("div.row.wrap", play, h("a.btn.ghost", { href: routeHref(itemHref(c)) }, vi("info"), "Details"), laterBtn,
          h("button.btn.ghost", { type: "button", onclick: () => { skipped.push(key); pick(); } }, vi("shuffle"), "Another one")))));
    play.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------- fit */
  let budget = +(saved.budget) || 60, bedtime = saved.bedtime || "";
  const plan = h("div.tonight-plan", { "aria-live": "polite" });
  async function drawFit() {
    const mins = bedtime ? minutesUntil(bedtime) : budget;
    const allowed = allowedFor();
    let localRecs = [];
    if (allowed("local")) { try { localRecs = await (await import("../local.js")).list(); } catch {} }
    const cands = fitCandidates({ resume: S.resume.list(), later: S.later.list(), localRecs, watched: S.finishedMap(), allowed });
    const res = fitToTime(cands, mins * 60);
    if (!cands.length) {
      plan.replaceChildren(emptyBox("timer", "Nothing with a known length yet", "Start a video, save some to Watch later, or add your own videos: anything whose length is known can be fitted here.", h("a.btn.ghost", { href: "#/tonight" }, vi("shuffle"), "Pick something instead")));
      return;
    }
    if (!res.items.length) { plan.replaceChildren(emptyBox("timer", "Nothing fits in " + fmt.duration(mins * 60), "Everything you've started or saved is longer than that. Try more time.")); return; }
    const playAll = () => { const items = res.items.map((x) => toQueueItem(x)); S.queue.clear(); S.queue.addMany(items); const f = res.items[0]; location.hash = watchHref(f.source, f.id, f.ep).slice(1); };
    plan.replaceChildren(
      h("div.row.wrap.tonight-sum", h("strong", `${fmt.duration(res.total)} of ${fmt.duration(mins * 60)}`), h("span.muted", `${res.items.length} video${res.items.length === 1 ? "" : "s"}` + (bedtime ? ` · until ${bedtime}` : "")),
        h("button.btn.primary", { type: "button", onclick: playAll }, vi("play"), "Play these in order"),
        h("button.btn.ghost", { type: "button", onclick: () => { const n = S.queue.addMany(res.items.map((x) => toQueueItem(x))); toast(`Added to your queue (${n})`, { action: "Queue", onAction: () => { location.hash = "/queue"; } }); } }, vi("playlistAdd"), "Add to queue")),
      h("ol.list.tonight-list", res.items.map((x) => h("li.item",
        h("div.thumb", vi(SOURCES[x.source]?.icon || "movie")),
        h("a.meta", { href: watchHref(x.source, x.id, x.ep) }, h("div.title", String(x.title)), h("div.sub", [x.why, fmt.time(x.sec) + (x.prio === 3 ? " left" : ""), SOURCES[x.source]?.short].filter(Boolean).join(" · ")))))));
  }

  function draw() {
    if (mode === "pick") {
      body.replaceChildren(
        group("How long have you got?", LENGTHS, "length"),
        group("In the mood for…", MOODS, "mood"),
        group("Who's watching?", WHO, "who", { locked: isKids() }),
        h("div.row.wrap", h("button.btn.primary.lg", { type: "button", onclick: pick }, vi("shuffle"), "Pick one for me")),
        result);
      return;
    }
    const budgetChips = h("div.chips.wrap", { role: "radiogroup", "aria-label": "Time you have" }, BUDGETS.map((m) =>
      h("button.chip" + (!bedtime && budget === m ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(!bedtime && budget === m), onclick: () => { budget = m; bedtime = ""; bedIn.value = ""; save(); draw(); } }, fmt.duration(m * 60))));
    const bedIn = h("input.input", { type: "time", value: bedtime, "aria-label": "Bedtime", onchange: () => { bedtime = bedIn.value; save(); drawFit(); } });
    const save = () => prefs.set("tonight", { ...ans, budget, bedtime });
    body.replaceChildren(
      h("fieldset.tq", h("legend", "How much time have you got?"), budgetChips,
        h("label.row.tonight-bed", h("span", "…or until bedtime at"), bedIn)),
      plan);
    drawFit();
  }
  drawTabs();
  draw();
  return root;
}
