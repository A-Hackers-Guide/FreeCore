// Home (grade + subject skill lists), search, recommendations wall and awards.
import { h, icon } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, GRADES, areaById, gradeIndex } from "../engine/contract.js";
import { loadArea, loadAll, gradesWith, categoriesFor, skillsFor, searchSkills, skill as getSkill, isLoaded } from "../engine/curriculum.js";
import { playerLevel, band } from "../engine/mastery.js";
import { todayKey, makeRng, hashStr } from "../engine/rng.js";
import { skillRow, skillHref, medal, scoreBar, gradeLabel, emptyState, ensureSkill } from "./common.js";
import { SIMS } from "../sims/index.js";
import { questsSummary } from "./explore.js";
import { seasonFor, hasGlossary } from "../engine/extras.js";
import { weekStrip, collectionSection } from "./motivate.js";

const gName = (g) => (GRADES.find((x) => x.id === g) || {}).name || g;

function hero(p) {
  const lv = playerLevel(p.xp);
  const today = store.todayStats(p);
  const goal = p.settings.goal || 20;
  const pct = Math.min(1, today.q / goal);
  const critter = [...store.CRITTERS].reverse().find((c) => lv.level >= c[2]) || store.CRITTERS[0];
  const streak = store.streak(p);
  const R = 26, C = 2 * Math.PI * R;
  return h("section.hero", { style: { "--pc": p.color } },
    h("span.avatar.xl", p.avatar),
    h("div.hero-text",
      h("h1", `Hi, ${p.name}!`),
      h("div.hero-level", h("span.lvl-badge", "Level " + lv.level), h("span.xpbar", h("i", { style: { width: Math.round(lv.pct * 100) + "%" } })), h("span.small", `${lv.into}/${lv.need} XP`)),
      h("div.hero-chips",
        h("span.hchip", { title: "Days in a row" }, "🔥 ", h("b", String(streak)), streak === 1 ? " day" : " days"),
        h("span.hchip", "✅ ", h("b", String(today.q)), " today"),
        h("span.hchip", { title: "Your companion" }, critter[0] + " " + critter[1])),
      weekStrip(p)),
    h("div.goal-ring", { title: `Daily goal: ${today.q} of ${goal} questions`, role: "img", "aria-label": `Daily goal ${today.q} of ${goal}` },
      h("span", { html: `<svg viewBox="0 0 64 64" width="72" height="72"><circle cx="32" cy="32" r="${R}" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="7"/><circle cx="32" cy="32" r="${R}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 32 32)"/></svg>` }),
      h("b", pct >= 1 ? "🎉" : `${today.q}/${goal}`), h("small", "goal")));
}

export async function homePage(root, params, q) {
  const p = store.me();
  const areaId = areaById(q.area) ? q.area : p.lastArea || "math";
  await loadArea(areaId);
  const gs = gradesWith(areaId);
  let grade = q.grade || p.viewGrade || p.grade || "3";
  if (!gs.find((g) => g.id === grade)) {
    const want = gradeIndex(grade);
    grade = gs.reduce((b, g) => (Math.abs(gradeIndex(g.id) - want) < Math.abs(gradeIndex(b.id) - want) ? g : b), gs[0]).id;
  }
  if (p.lastArea !== areaId || p.viewGrade !== grade) store.updateProfile({ lastArea: areaId, viewGrade: grade });
  store.maintainStreak(p);
  store.syncCollection(p);
  const dueN = store.dueReviews(99).length;
  const sp = store.spacedInfo(p), wu = store.warmInfo(p);
  const ar = areaById(areaId);
  const cats = categoriesFor(areaId, grade);
  const all = cats.flatMap((c) => c.skills);
  const mastered = all.filter((s) => store.scoreOf(s.id) >= 100).length;
  const filter = h("input.input.skill-filter", { type: "search", placeholder: `Search ${all.length} ${ar.name.toLowerCase()} skills…`, "aria-label": "Filter skills" });
  const catsBox = h("div.cats");
  const paintCats = () => {
    const f = filter.value.trim().toLowerCase();
    catsBox.replaceChildren(...cats.map((c) => {
      const list = f ? c.skills.filter((s) => (s.name + " " + s.code + " " + (s.keywords || []).join(" ")).toLowerCase().includes(f)) : c.skills;
      if (!list.length) return null;
      return h("section.cat", h("h3.cat-h", h("span.cat-letter", c.letter), h("span.grow", c.name), h("a.cat-review", { href: `#/unit?area=${areaId}&grade=${grade}&cat=${c.id}`, title: "Unit lesson", "aria-label": `Unit lesson: ${c.name}` }, "📖 Lesson"), h("a.cat-review", { href: `#/review?area=${areaId}&grade=${grade}&cat=${c.id}`, title: "Unit review", "aria-label": `Unit review: ${c.name}` }, "🏁 Review")), h("div.cat-list", list.map((s) => skillRow(s))));
    }).filter(Boolean));
    if (!catsBox.children.length) catsBox.append(h("p.muted", "No skills match."));
  };
  filter.oninput = paintCats;
  paintCats();
  const sims = SIMS.filter((s) => s.area === areaId && s.grades.includes(grade));
  const last = Object.entries(p.skills).sort((a, b) => (b[1].last || 0) - (a[1].last || 0))[0];
  const lastSk = last && getSkill(last[0]);
  const daily = p.daily[todayKey()];
  root.replaceChildren(h("div.page.home", { style: { "--ac": ar.color } },
    hero(p),
    h("div.quick-tiles",
      lastSk ? h("a.qtile", { href: skillHref(lastSk) }, h("span.qt-emoji", "▶️"), h("b", "Continue"), h("span.small.ellipsis", lastSk.name)) :
        h("a.qtile", { href: "#/diagnostic?area=" + areaId }, h("span.qt-emoji", "🧭"), h("b", "Find my level"), h("span.small", "Quick diagnostic")),
      h("a.qtile", { href: "#/daily" }, h("span.qt-emoji", daily ? "🌟" : "☀️"), h("b", "Daily challenge"), h("span.small", daily ? `Done: ${daily.score}/${daily.total}` : "10 questions")),
      h("a.qtile" + (dueN ? ".due" : ""), { href: "#/queue" }, h("span.qt-emoji", "🔁"), h("b", "Review queue"), h("span.small", dueN ? `${dueN} skill${dueN === 1 ? "" : "s"} to refresh` : "All fresh")),
      h("a.qtile" + (wu.done ? "" : ".due"), { href: "#/warmup", dataset: { tile: "warmup" } }, h("span.qt-emoji", wu.done ? "✅" : "☀️"), h("b", "Warm-up"), h("span.small", wu.done ? `Done · 🔥 ${wu.streak}` : wu.streak ? `5 questions · 🔥 ${wu.streak}` : "5 quick questions")),
      h("a.qtile" + (sp.due ? ".due" : ""), { href: "#/spaced", dataset: { tile: "spaced" } }, h("span.qt-emoji", "🛠️"), h("b", "Review mistakes"), h("span.small", sp.due ? `${sp.due} due` : sp.waiting ? `None due · ${sp.waiting} waiting` : "Nothing missed")),
      h("a.qtile", { href: `#/run/challenge?area=${areaId}&grade=${grade}` }, h("span.qt-emoji", "🏆"), h("b", "Challenge"), h("span.small", "90-second round")),
      h("a.qtile", { href: "#/recommend" }, h("span.qt-emoji", "💡"), h("b", "Recommended"), h("span.small", "Picked for you")),
      h("a.qtile", { href: "#/games" }, h("span.qt-emoji", "🎮"), h("b", "Games"), h("span.small", "Learn by playing")),
      h("a.qtile", { href: `#/path?area=${areaId}&grade=${grade}` }, h("span.qt-emoji", "🗺️"), h("b", "Adventure path"), h("span.small", "Your skill map")),
      (() => { const qs = questsSummary(); const se = seasonFor(); return h("a.qtile", { href: "#/quests" }, h("span.qt-emoji", qs.claimed >= 3 ? "🌟" : "📜"), h("b", "Quests"), h("span.small", `${qs.done}/3 today · ${se.icon} ${se.name}`)); })()),
    h("nav.subj-tabs", { "aria-label": "Subjects" }, AREAS.map((a) => h("a.subj-tab" + (a.id === areaId ? ".on" : ""), { href: `#/?area=${a.id}&grade=${grade}`, style: { "--ac": a.color }, "aria-current": a.id === areaId ? "page" : null }, h("span.subj-icon", a.icon), h("span", a.name)))),
    h("nav.grade-pills", { "aria-label": "Grades" }, gs.map((g) => h("a.gpill" + (g.id === grade ? ".on" : ""), { href: `#/?area=${areaId}&grade=${g.id}`, title: g.course, "aria-current": g.id === grade ? "page" : null }, g.short))),
    h("div.home-head",
      h("div", h("h2", `${gName(grade)} ${ar.name}`), h("p.muted.small", `${all.length} skills · ${mastered} mastered${areaId === "math" ? " · " + (GRADES.find((g) => g.id === grade) || {}).course : ""}`)),
      h("span.grow"),
      h("a.btn.ghost.sm", { href: `#/path?area=${areaId}&grade=${grade}` }, "🗺️ Map"),
      hasGlossary(areaId) ? h("a.btn.ghost.sm", { href: `#/glossary?area=${areaId}&grade=${grade}` }, "🔤 Words") : null,
      h("a.btn.ghost.sm", { href: `#/diagnostic?area=${areaId}` }, "🧭 Diagnostic"),
      h("a.btn.ghost.sm", { href: `#/run/unit?area=${areaId}&grade=${grade}` }, "📝 Unit test"),
      h("a.btn.ghost.sm", { href: `#/worksheet?area=${areaId}&grade=${grade}` }, "🖨️ Worksheet")),
    filter,
    sims.length ? h("div.sim-strip", h("span.small.muted", "Labs: "), sims.map((s) => h("a.chip", { href: "#/sim/" + s.id }, s.icon + " " + s.title))) : null,
    catsBox));
}

export async function searchPage(root, params, q) {
  const input = h("input.input.big-search", { type: "search", value: q.q || "", placeholder: "Search every skill in every subject", "aria-label": "Search skills" });
  const out = h("div.cat-list.search-results");
  root.replaceChildren(h("div.page", h("h1", "Search skills"), h("form", { onsubmit: (e) => { e.preventDefault(); go(); } }, input), out));
  out.append(h("p.muted", "Loading every subject…"));
  await loadAll();
  const go = () => {
    const r = searchSkills(input.value, { limit: 80 });
    out.replaceChildren(...(r.length ? r.map((s) => skillRow(s, { showGrade: true, showArea: true })) : [h("p.muted", input.value ? "Nothing found. Try fewer words." : "Type to search.")]));
  };
  input.oninput = () => { clearTimeout(input._t); input._t = setTimeout(go, 200); };
  go();
  input.focus();
}

/* ------------------------------------------------------- recommendations */
export async function recommendPage(root) {
  const p = store.me();
  const grade = p.viewGrade || p.grade || "3";
  const used = new Set([p.lastArea || "math", "math", ...Object.values(p.skills).map((s) => s.area).filter(Boolean)]);
  await Promise.all([...used].map((a) => loadArea(a).catch(() => null)));
  const entries = Object.entries(p.skills).map(([id, st]) => ({ sk: getSkill(id), st })).filter((x) => x.sk);
  const keep = entries.filter((x) => x.st.s > 0 && x.st.s < 100).sort((a, b) => (b.st.last || 0) - (a.st.last || 0)).slice(0, 8);
  const missCount = {};
  for (const m of p.mistakes.slice(0, 120)) missCount[m.skill] = (missCount[m.skill] || 0) + 1;
  const tricky = Object.entries(missCount).sort((a, b) => b[1] - a[1]).map(([id]) => getSkill(id)).filter(Boolean).slice(0, 6);
  const fresh = entries.filter((x) => x.st.s >= 80 && Date.now() - (x.st.last || 0) > 14 * 86400000).slice(0, 6).map((x) => x.sk);
  const upNext = [];
  for (const a of used) {
    for (const c of categoriesFor(a, grade)) {
      const s = c.skills.find((s) => !p.skills[s.id]);
      if (s) upNext.push(s);
    }
  }
  const rng = makeRng(hashStr(todayKey() + p.id));
  const picks = rng.shuffle(upNext).slice(0, 12);
  const sims = SIMS.filter((s) => s.grades.includes(grade) && !(p.sims[s.id] && p.sims[s.id].done.length >= s.challenges));
  const card = (sk, why) => h("a.rec-card", { href: skillHref(sk), style: { "--ac": areaById(sk.area).color } },
    h("span.rec-area", areaById(sk.area).icon + " " + gName(sk.grade)), h("b", sk.name), h("span.small.muted", why), store.skillState(sk.id) ? scoreBar(store.scoreOf(sk.id)) : null);
  const section = (title, emoji, items) => items.length ? h("section.rec-sec", h("h2.section-h", emoji + " " + title), h("div.rec-wall", items)) : null;
  const secs = [
    section("Keep going", "▶️", keep.map((x) => card(x.sk, `Mastery score ${x.st.s} · ${100 - x.st.s} to go`))),
    section("Tricky spots to fix", "🛠️", tricky.map((s) => card(s, `${missCount[s.id]} recent mistake${missCount[s.id] === 1 ? "" : "s"}`))),
    section("Ready for something new", "🌱", picks.map((s) => card(s, `${s.code} · ${s.catName}`))),
    section("Review to keep it fresh", "🔁", fresh.map((s) => card(s, "Not practised for 2 weeks"))),
    section("Try a lab", "🔬", rng.shuffle(sims.slice()).slice(0, 4).map((s) => h("a.rec-card", { href: "#/sim/" + s.id, style: { "--ac": areaById(s.area).color } }, h("span.rec-area", s.icon + " Simulation"), h("b", s.title), h("span.small.muted", s.desc)))),
  ].filter(Boolean);
  root.replaceChildren(h("div.page",
    h("div.page-head", h("h1", "Recommendations"), h("span.grow"), h("a.btn.ghost.sm", { href: "#/diagnostic" }, "🧭 Take a diagnostic")),
    h("p.muted", `Suggestions for ${p.name}, based on what you've practised and your grade (${gName(grade)}).`),
    ...secs));
}

/* ------------------------------------------------------------------ awards */
const PRIZES = ["🍎", "🎈", "🧩", "🪁", "🎲", "🌻", "🐚", "🍩", "🎨", "🚲", "🛹", "🎺", "🔭", "🧸", "🍉", "🌈", "🪀", "🎯", "🏓", "🎻", "🧁", "🪐", "🦕", "🏆", "🍀", "🎁", "🪅", "🌋", "🧲", "🛶", "🎡", "🎠", "🍓", "🦩", "🌵", "🪸", "🧭", "🎪", "🛸", "💎"];
export async function awardsPage(root, params = {}, q = {}) {
  const p = store.me();
  store.syncCollection(p);
  const lv = playerLevel(p.xp);
  const t = store.totals(p);
  const reveals = Math.floor(p.xp / 120) + t.mastered * 2 + Object.keys(p.badges).length;
  const board = Math.floor(reveals / PRIZES.length);
  const shown = reveals % PRIZES.length;
  const byArea = {};
  for (const st of Object.values(p.skills)) if (st.area) { const b = (byArea[st.area] ||= { m: 0, e: 0, s: 0 }); b.s++; if (st.s >= 100) b.m++; else if (st.s >= 80) b.e++; }
  root.replaceChildren(h("div.page.awards",
    h("section.hero", { style: { "--pc": p.color } }, h("span.avatar.xl", p.avatar),
      h("div.hero-text", h("h1", `${p.name}'s awards`),
        h("div.hero-level", h("span.lvl-badge", "Level " + lv.level), h("span.xpbar", h("i", { style: { width: Math.round(lv.pct * 100) + "%" } })), h("span.small", `${p.xp.toLocaleString()} XP`)),
        h("div.hero-chips", h("span.hchip", "🥇 ", h("b", String(t.mastered)), " mastered"), h("span.hchip", "🏅 ", h("b", String(Object.keys(p.badges).length)), ` of ${store.BADGES.length} badges`), h("span.hchip", "🔥 ", h("b", String(store.streak(p))), " day streak")))),
    h("h2.section-h", `🗺️ Prize board ${board + 1}`),
    h("p.muted.small", "Reveal a square for every 120 XP, every badge, and two for every mastered skill. Fill the board to start a new one."),
    h("div.prize-board", PRIZES.map((e, i) => h("div.prize" + (i < shown ? ".on" : ""), { "aria-label": i < shown ? "Prize " + (i + 1) : "Hidden prize" }, i < shown ? e : "?"))),
    collectionSection(p, () => awardsPage(root, params, q)),
    h("h2.section-h", "🐾 Companions"),
    h("div.critters", store.CRITTERS.map(([e, name, need]) => h("div.critter" + (lv.level >= need ? ".on" : ""), h("span.critter-e", lv.level >= need ? e : "🔒"), h("b.small", lv.level >= need ? name : "???"), h("span.small.muted", "Level " + need)))),
    h("h2.section-h", "🏅 Badges"),
    h("div.badges", store.BADGES.map((b) => h("div.badge-card" + (p.badges[b.id] ? ".on" : ""), h("span.badge-e", b.icon), h("b", b.name), h("span.small.muted", b.desc), p.badges[b.id] ? h("span.small", "Earned " + new Date(p.badges[b.id]).toLocaleDateString()) : null))),
    h("h2.section-h", "🥇 Medals by subject"),
    h("div.medal-table", AREAS.map((a) => { const b = byArea[a.id] || { m: 0, e: 0, s: 0 }; return h("div.medal-row", { style: { "--ac": a.color } }, h("span", a.icon + " " + a.name), h("span.grow"), medal(100, true, 0.6), h("b", String(b.m)), medal(85, true, 0.6), h("b", String(b.e)), h("span.small.muted", `${b.s} tried`)); }))));
  if (q.tab === "collection") setTimeout(() => root.querySelector("#collection")?.scrollIntoView({ block: "start" }), 50);
}
