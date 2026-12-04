// Parent & teacher view: per-learner analytics, printable report, classroom mode
// (shared device: pick a learner at start) and assignment links with a fixed seed.
import { h, icon, toast, shareOrCopy, sendToMessenger } from "../../core/core.js";
import * as store from "./store.js";
import { AREAS, areaById, GRADES } from "../engine/contract.js";
import { loadArea, skill as getSkill, allSkills, categoriesFor } from "../engine/curriculum.js";
import { buildReport } from "../engine/report.js";
import { inline } from "../engine/render.js";
import { playerLevel } from "../engine/mastery.js";
import { todayKey, addDays, randomSeed, seedToStr } from "../engine/rng.js";
import { scopePicker } from "./scope.js";
import { fmtDuration, gradeLabel, medal, scoreBar, skillHref } from "./common.js";

export async function parentPage(root, params, q) {
  let who = q.p && store.getProfile(q.p) ? store.getProfile(q.p) : store.me();
  const areas = new Set();
  for (const p of store.profiles()) { for (const s of Object.values(p.skills)) if (s.area) areas.add(s.area); for (const a of Object.keys(p.placement || {})) areas.add(a); }
  await Promise.all([...areas].map((a) => loadArea(a).catch(() => null)));
  const body = h("div");
  const tabs = h("div.chips.parent-tabs", store.profiles().map((p) => h("button.chip" + (p.id === who.id ? ".on" : ""), { type: "button", onclick: (e) => { who = p; tabs.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); paint(); } }, p.avatar + " " + p.name)));
  const classroom = h("input", { type: "checkbox", checked: !!store.mem.app.classroom, onchange: () => { store.setApp("classroom", classroom.checked); toast(classroom.checked ? "Classroom mode on: learners pick their name when the app opens." : "Classroom mode off."); } });
  root.replaceChildren(h("div.page.parent",
    h("div.page-head.no-print", h("h1", "👪 Parents & teachers"), h("span.grow"),
      store.profiles().length > 1 ? h("button.btn.ghost.sm", { type: "button", onclick: () => printAll() }, "Print all learners") : null,
      h("button.btn.primary.sm", { type: "button", onclick: () => print() }, h("span", { html: icon("file"), style: "display:contents" }), "Print report")),
    h("p.small.muted.no-print", "Pick a learner, then print their progress report: skills mastered, time spent, the review queue and recommendations. Reports are made on this device; nothing is uploaded."),
    h("div.no-print", tabs),
    body,
    h("section.card.no-print", h("h2.section-h", "🧭 Assessment & planning"),
      h("p.small.muted", "Adaptive placement tests find a working grade per subject (with a strand-by-strand report). The skill plan turns results, mistakes and review dates into a printable week of practice. Certificates are earned for every unit."),
      h("div.row.wrap",
        h("a.btn.primary.sm", { href: "#/plan", onclick: (e) => { e.currentTarget.href = "#/plan?p=" + encodeURIComponent(who.id); } }, "📋 Skill plan"),
        h("a.btn.ghost.sm", { href: "#/certificates", onclick: (e) => { e.currentTarget.href = "#/certificates?p=" + encodeURIComponent(who.id); } }, "🎓 Certificates"),
        h("a.btn.ghost.sm", { href: "#/diagnostic" }, "🧭 Placement tests"))),
    h("section.card.no-print", h("h2.section-h", "🏫 Classroom mode"),
      h("label.row", h("span.grow", "Ask \"Who's learning?\" every time the app opens", h("span.small.muted.block", "For a shared family or classroom device. Each learner's progress stays separate.")), h("span.switch", classroom, h("i")))),
    h("section.card.no-print", h("h2.section-h", "📬 Make an assignment"), await assignBuilder())));
  function paint() { body.replaceChildren(report(who)); }
  // One report per learner, each on its own printed page; the screen goes back afterwards.
  function printAll() {
    body.replaceChildren(...store.profiles().map((p) => report(p)));
    const back = () => { window.removeEventListener("afterprint", back); paint(); };
    window.addEventListener("afterprint", back);
    print();
  }
  paint();
  // #/parent?print=1 (palette: "Print progress report") opens the print dialog straight away.
  if (q.print === "1") setTimeout(() => print(), 300);
  else if (q.print === "all") setTimeout(() => printAll(), 300);
}

function report(p) {
  const lv = playerLevel(p.xp);
  const t = store.totals(p);
  const day = todayKey();
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13));
  const week = days.slice(7).reduce((s, d) => { const x = p.days[d]; if (x) { s.ms += x.ms; s.q += x.q; s.c += x.c; } return s; }, { ms: 0, q: 0, c: 0 });
  const maxQ = Math.max(5, ...days.map((d) => (p.days[d] || {}).q || 0));
  const W = 14 * 22, H = 90;
  const bars = days.map((d, i) => { const x = p.days[d] || { q: 0, c: 0 }; const bh = (x.q / maxQ) * (H - 18), ch = (x.c / maxQ) * (H - 18);
    return `<g><rect x="${i * 22 + 3}" y="${H - 14 - bh}" width="16" height="${bh}" rx="3" fill="var(--line)"/><rect x="${i * 22 + 3}" y="${H - 14 - ch}" width="16" height="${ch}" rx="3" fill="var(--accent)"/><text x="${i * 22 + 11}" y="${H - 2}" font-size="8" text-anchor="middle" fill="var(--muted)">${Number(d.slice(8))}</text><title>${d}: ${Math.round(+x.q || 0)} questions, ${Math.round(+x.c || 0)} correct</title></g>`; }).join("");
  const byArea = {};
  for (const [id, st] of Object.entries(p.skills)) { const a = st.area || "math"; const b = (byArea[a] ||= { n: 0, q: 0, c: 0, m: 0, sum: 0 }); b.n++; b.q += st.n; b.c += st.c; b.sum += st.s; if (st.s >= 100) b.m++; }
  const trouble = Object.entries(p.skills).filter(([, s]) => s.n >= 3).map(([id, s]) => ({ id, s, acc: s.c / s.n })).filter((x) => x.acc < 0.7 && x.s.s < 80).sort((a, b) => a.acc - b.acc).slice(0, 8);
  const recent = Object.entries(p.skills).sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 10);
  const nm = (id) => { const sk = getSkill(id); return sk ? `${sk.name}` : id; };
  const meta = (id) => { const sk = getSkill(id); return sk ? `${areaById(sk.area).name} · ${gradeLabel(sk.grade)} · ${sk.code}` : ""; };
  return h("article.report-sheet",
    h("header.rs-head", h("span.avatar.lg", { style: { "--pc": p.color } }, p.avatar),
      h("div.grow", h("h2", `${p.name}: progress report`), h("p.small.muted", `${gradeLabel(p.grade)} · Level ${lv.level} · ${p.xp.toLocaleString()} XP · printed ${new Date().toLocaleDateString()}`))),
    h("div.stat-row",
      stat(fmtDuration(week.ms), "learning this week"), stat(String(week.q), "questions this week"),
      stat(week.q ? Math.round((week.c / week.q) * 100) + "%" : "–", "accuracy this week"),
      stat(String(t.mastered), "skills mastered"), stat(String(t.started), "skills started"), stat(String(store.streak(p)), "day streak")),
    reportExtras(p),
    h("section", h("h3", "Activity, last 14 days"), h("div.chart", { html: `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H * 1.4}" role="img" aria-label="Questions per day"><g>${bars}</g></svg>` }), h("p.small.muted", "Grey: questions answered. Colour: answered correctly.")),
    h("section", h("h3", "By subject"),
      h("div.table-wrap", h("table.data", h("thead", h("tr", h("th", "Subject"), h("th", "Skills tried"), h("th", "Mastered"), h("th", "Avg Mastery score"), h("th", "Accuracy"))),
        h("tbody", AREAS.filter((a) => byArea[a.id]).map((a) => { const b = byArea[a.id]; return h("tr", h("td", a.icon + " " + a.name), h("td", String(b.n)), h("td", String(b.m)), h("td", h("div.row", scoreBar(Math.round(b.sum / b.n)), String(Math.round(b.sum / b.n)))), h("td", b.q ? Math.round((b.c / b.q) * 100) + "%" : "–")); }))))),
    trouble.length ? h("section", h("h3", "Needs support"), h("ul.plain-list", trouble.map((x) => h("li", h("a", { href: getSkill(x.id) ? skillHref(getSkill(x.id)) : "#/" }, nm(x.id)), h("span.small.muted", ` ${meta(x.id)} · ${Math.round(x.acc * 100)}% right over ${x.s.n} questions`))))) : null,
    h("section", h("h3", "Recently practised"), recent.length ? h("ul.plain-list", recent.map(([id, s]) => h("li.row", medal(s.s, true, 0.55), h("span.grow", nm(id), h("span.small.muted", "  " + meta(id))), h("span.small.muted", s.last ? new Date(s.last).toLocaleDateString() : "")))) : h("p.muted", "Nothing yet.")),
    Object.keys(p.placement).length ? h("section", h("h3", "Diagnostic results"), h("ul.plain-list", Object.entries(p.placement).map(([a, r]) => h("li", `${areaById(a)?.name || a}: working at ${gradeLabel(r.grade)} level (${r.correct}/${r.total}, ${new Date(r.at).toLocaleDateString()})`, r.strands && r.strands.some((x) => x.status === "work") ? h("span.small.muted", ` · needs work: ${r.strands.filter((x) => x.status === "work").map((x) => (allSkills().find((k) => k.area === a && k.category === x.cat) || {}).catName || x.cat).join(", ")}`) : null)))) : null,
    p.tests.length ? h("section", h("h3", "Quizzes & tests"), h("div.table-wrap", h("table.data", h("thead", h("tr", h("th", "Date"), h("th", "Mode"), h("th", "Topic"), h("th", "Score"))),
      h("tbody", p.tests.slice(0, 12).map((x) => h("tr", h("td", new Date(x.at).toLocaleDateString()), h("td", x.mode), h("td", x.title || ""), h("td", `${x.correct}/${x.total} (${Math.round((x.correct / Math.max(1, x.total)) * 100)}%)`))))))) : null,
    p.assigned.length ? h("section", h("h3", "Assignments"), h("ul.plain-list", p.assigned.map((a) => h("li", `${a.title}: ${a.done ? `done, ${a.score}/${a.n}` : "not finished"}`)))) : null,
    h("footer.small.muted", "FreeArithmetic keeps all progress on this device. No data is sent anywhere."));
}
const stat = (v, l) => h("div.stat", h("b", v), h("span", l));

// Time spent, skills mastered, review queue and recommendations (engine/report.js).
function reportExtras(p) {
  const R = buildReport(p, { getSkill, categoriesFor });
  const T = R.time;
  const areaName = (id) => { const a = areaById(id); return a ? a.icon + " " + a.name : id; };
  const timeAreas = Object.entries(T.byArea).filter(([, ms]) => ms >= 30000).sort((a, b) => b[1] - a[1]);
  return h("div.rs-extras",
    h("section.rs-time", h("h3", "⏱️ Time spent"),
      h("div.stat-row", stat(fmtDuration(T.total), "in total"), stat(fmtDuration(T.week), "last 7 days"), stat(fmtDuration(T.month), "last 30 days"),
        stat(String(T.activeDays), T.activeDays === 1 ? "day active" : "days active"), stat(fmtDuration(T.perActiveDay), "per active day")),
      timeAreas.length ? h("p.small.muted", "Practice time by subject: " + timeAreas.map(([a, ms]) => `${areaName(a)} ${fmtDuration(ms)}`).join(" · ")) : null),
    h("section.rs-mastered", h("h3", `🥇 Skills mastered (${R.mastered.count})`),
      R.mastered.count ? h("div.rs-cols", AREAS.filter((a) => R.mastered.byArea[a.id]).map((a) => h("div.rs-col", h("b", `${a.icon} ${a.name} (${R.mastered.byArea[a.id].length})`),
        h("ul.plain-list.small", R.mastered.byArea[a.id].slice(0, 40).map((m) => h("li", m.name, h("span.muted", ` · ${gradeLabel(m.grade)}${m.at ? " · " + new Date(m.at).toLocaleDateString() : ""}`))),
          R.mastered.byArea[a.id].length > 40 ? h("li.muted", `and ${R.mastered.byArea[a.id].length - 40} more`) : null))))
        : h("p.muted.small", "No skills mastered yet. A skill is mastered at a Mastery score of 100.")),
    h("section.rs-review", h("h3", `🔁 Review queue (${R.review.length})`),
      R.review.length ? h("div.table-wrap", h("table.data", h("thead", h("tr", h("th", "Skill"), h("th", "Subject"), h("th", "Why"), h("th", "Mastery score"), h("th", "Last practised"))),
        h("tbody", R.review.map((r) => h("tr", h("td", r.name), h("td", areaName(r.area)), h("td", r.reason === "dropped" ? `dropped ${r.drop} from best` : "due for review"), h("td", `${r.score} (best ${r.best})`), h("td", r.daysAgo == null ? "–" : r.daysAgo === 0 ? "today" : `${r.daysAgo} day${r.daysAgo === 1 ? "" : "s"} ago`))))))
        : h("p.muted.small", "Nothing to review right now. Skills join the queue when their Mastery score drops or a review date passes.")),
    h("section.rs-recs", h("h3", "💡 Recommendations"),
      R.recommendations.length ? h("ol.rs-rec-list", R.recommendations.map((r) => h("li", { html: inline(r.text) }))) : h("p.muted.small", "Keep practising: suggestions appear as progress builds.")));
}

async function assignBuilder() {
  let scope;
  const out = h("div.assign-out");
  const n = h("select.input", { "aria-label": "Questions" }, [5, 10, 15, 20, 30].map((k) => h("option", { value: k, selected: k === 10 }, `${k} questions`)));
  const lvl = h("select.input", { "aria-label": "Difficulty" }, [1, 2, 3, 4, 5].map((k) => h("option", { value: k, selected: k === 2 }, `Level ${k}`)));
  const title = h("input.input", { placeholder: "Title, e.g. Homework: fractions", "aria-label": "Assignment title" });
  const picker = await scopePicker({ skills: "pick", onChange: (s) => { scope = s; } });
  scope = picker.get();
  const make = () => {
    const ids = scope.skills.slice(0, 12).map((s) => s.id);
    if (!ids.length) { toast("Choose some skills first."); return; }
    const t = title.value.trim() || `${areaById(scope.area).name}: ${scope.catName || gradeLabel(scope.grade)}`;
    const link = location.href.split("#")[0] + `#/assign?s=${ids.map(encodeURIComponent).join(",")}&a=${scope.area}&n=${n.value}&l=${lvl.value}&seed=${seedToStr(randomSeed())}&t=${encodeURIComponent(t)}`;
    const inp = h("input.input", { value: link, readonly: true, "aria-label": "Assignment link", onfocus: (e) => e.target.select() });
    out.replaceChildren(h("p.small.muted", "Everyone who opens this link gets the same questions. Learners can send their result back with FreeMessenger."), inp,
      h("div.row.wrap",
        h("button.btn.primary.sm", { type: "button", onclick: () => shareOrCopy({ title: t, text: `${t} (FreeArithmetic)`, url: link }) }, h("span", { html: icon("share"), style: "display:contents" }), "Share / copy"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => sendToMessenger({ text: `${t}: ${n.value} questions on FreeArithmetic`, url: link }) }, h("span", { html: icon("chat"), style: "display:contents" }), "Send in FreeMessenger"),
        h("a.btn.ghost.sm", { href: link.slice(link.indexOf("#")) }, "Try it")));
  };
  return h("div", picker.el, h("div.scope-row", h("label.field.grow", h("span", "Title"), title), h("label.field", h("span", "Length"), n), h("label.field", h("span", "Difficulty"), lvl)),
    h("div.row", h("span.grow"), h("button.btn.primary", { type: "button", onclick: make }, "Make link")), out);
}
