// FreeArithmetic: free learning for every subject and grade, Pre-K to college.
// Plain ES modules, no build step. Everything is saved on this device only.
import { h, icon, shell, makeRouter, boot, toast, registerCommand, extraSettings, menu, device, dialog } from "../core/core.js";
import * as store from "./ui/store.js";
import { AREAS, GRADES } from "./engine/contract.js";
import { searchSkills, loadAll, loadArea, isLoaded } from "./engine/curriculum.js";
import { playerLevel } from "./engine/mastery.js";
import { loading, skillHref } from "./ui/common.js";
import { onboarding, pickProfileScreen } from "./ui/profiles.js";
import { skillActions, skillOnShow } from "./ui/cards.js";

const NAV = [
  { href: "#/", label: "Learn", short: "Learn", icon: "home", tab: true },
  { href: "#/recommend", label: "Recommendations", icon: "star" },
  { href: "#/modes", label: "Practice modes", short: "Practice", icon: "timer", tab: true },
  { href: "#/path", label: "Adventure path", icon: "map" },
  { href: "#/quests", label: "Quests", icon: "flag" },
  { href: "#/daily", label: "Daily challenge", icon: "sun" },
  { href: "#/queue", label: "Review queue", icon: "repeat" },
  { href: "#/diagnostic", label: "Placement test", icon: "compass" },
  { href: "#/games", label: "Games", icon: "gamepad", tab: true },
  { href: "#/sims", label: "Labs & sims", short: "Labs", icon: "rocket", tab: true },
  { href: "#/flash", label: "Flashcards", icon: "note" },
  { href: "#/glossary", label: "Glossary", icon: "book" },
  { href: "#/worksheet", label: "Worksheets", icon: "file" },
  { href: "#/helper", label: "Homework helper", icon: "calc" },
  { href: "#/tools", label: "Math tools", icon: "build" },
  "-",
  { href: "#/awards", label: "Awards", short: "Awards", icon: "flag", tab: true },
  { href: "#/certificates", label: "Certificates", icon: "star" },
  { href: "#/parent", label: "Parents & teachers", icon: "person" },
  { href: "#/profiles", label: "Learners", icon: "devices" },
];

const meBtn = h("button.me-btn", { type: "button", "aria-label": "Switch learner", onclick: (e) => learnerMenu(e) });
const { main, sideNav } = shell({ app: "math", nav: NAV, topActions: [meBtn] });
const sideMe = h("button.me-side", { type: "button", onclick: (e) => learnerMenu(e) });
sideNav.querySelector(".brand").after(sideMe);
boot("math");

function paintMe() {
  const p = store.me();
  const root = document.documentElement;
  root.classList.toggle("fa-big", !!(p && p.settings.bigText));
  root.classList.toggle("fa-dyslexia", !!(p && p.settings.dyslexia));
  if (!p) { meBtn.replaceChildren(); sideMe.replaceChildren(); return; }
  const lv = playerLevel(p.xp);
  meBtn.replaceChildren(h("span.avatar.sm", { style: { "--pc": p.color } }, p.avatar));
  sideMe.replaceChildren(h("span.avatar", { style: { "--pc": p.color } }, p.avatar),
    h("span.me-text", h("b.ellipsis", p.name), h("span.small.muted", `Level ${lv.level} · ${p.xp.toLocaleString()} XP`)),
    h("span.me-xp", h("i", { style: { width: Math.round(lv.pct * 100) + "%" } })));
}
function learnerMenu(e) {
  const items = store.profiles().map((p) => ({ label: (p.id === store.me()?.id ? "✓ " : "") + p.avatar + " " + p.name, onclick: async () => { await store.switchProfile(p.id); router.render(); } }));
  menu(e, [...items, "-", { label: "Add a learner", icon: "add", onclick: () => { location.hash = "#/profiles?new=1"; } }, { label: "Manage learners", icon: "settings", onclick: () => { location.hash = "#/profiles"; } }]);
}
store.onChange(() => paintMe());

/* ----------------------------------------------------------------- router */
const router = makeRouter(main, { notFound: () => h("div.page", h("h1", "Page not found"), h("p", h("a", { href: "#/" }, "Go home"))) });
let active = null; // page cleanup
const page = (loader, fn) => async (params, query, alive) => {
  if (active) { try { active(); } catch {} active = null; }
  if (!store.me()) return gate();
  main.replaceChildren(loading());
  const mod = await loader();
  if (!alive()) return;
  const holder = h("div.page-host");
  const out = await mod[fn](holder, params, query, alive);
  if (!alive()) { if (typeof out === "function") out(); return; }
  if (typeof out === "function") active = out;
  return holder;
};
const home = () => import("./ui/home.js"), learn = () => import("./ui/learn.js"), modes = () => import("./ui/modes.js"),
  play = () => import("./ui/play.js"), sheet = () => import("./ui/worksheet.js"), parent = () => import("./ui/parent.js"), prof = () => import("./ui/profiles.js"), explore = () => import("./ui/explore.js"), assess = () => import("./ui/assess.js"), motivate = () => import("./ui/motivate.js"), spaced = () => import("./ui/spaced.js");
router
  .add("/", page(home, "homePage"))
  .add("/search", page(home, "searchPage"))
  .add("/recommend", page(home, "recommendPage"))
  .add("/awards", page(home, "awardsPage"))
  .add("/skill/:id", page(learn, "practicePage"))
  .add("/learn/:id", page(learn, "learnPage"))
  .add("/diagnostic", page(assess, "placementPage"))
  .add("/placement", page(assess, "placementPage"))
  .add("/certificates", page(assess, "certificatesPage"))
  .add("/plan", page(assess, "planPage"))
  .add("/modes", page(modes, "modesPage"))
  .add("/run/:mode", page(modes, "runModePage"))
  .add("/daily", page(modes, "dailyPage"))
  .add("/mix", page(modes, "mixPage"))
  .add("/mistakes", page(modes, "mistakesPage"))
  .add("/flash", page(modes, "flashPage"))
  .add("/assign", page(modes, "assignPage"))
  .add("/games", page(play, "gamesPage"))
  .add("/game/:id", page(play, "gamePage"))
  .add("/sims", page(play, "simsPage"))
  .add("/sim/:id", page(play, "simPage"))
  .add("/tools", page(play, "toolsPage"))
  .add("/tool/:id", page(play, "toolPage"))
  .add("/helper", page(play, "helperPage"))
  .add("/worksheet", page(sheet, "worksheetPage"))
  .add("/parent", page(parent, "parentPage"))
  .add("/profiles", page(prof, "profilesPage"))
  .add("/path", page(explore, "pathPage"))
  .add("/review", page(explore, "reviewPage"))
  .add("/glossary", page(explore, "glossaryPage"))
  .add("/quests", page(explore, "questsPage"))
  .add("/queue", page(motivate, "queuePage"))
  .add("/spaced", page(spaced, "reviewMistakesPage"))
  .add("/warmup", page(spaced, "warmupPage"))
  .add("/unit", page(motivate, "unitPage"));

function gate() {
  const box = h("div.page-host");
  onboarding(box, () => router.render());
  return box;
}

/* --------------------------------------------------------------- settings */
extraSettings.math = () => {
  const p = store.me();
  if (!p) return null;
  const sw = (key, label, hint) => {
    const cb = h("input", { type: "checkbox", checked: !!store.setting(key), onchange: () => { store.setSetting(key, cb.checked); paintMe(); } });
    return h("label.row", h("span.grow", label, hint ? h("span.small.muted.block", hint) : null), h("span.switch", cb, h("i")));
  };
  const goal = h("select.input", { onchange: () => store.setSetting("goal", Number(goal.value)) },
    [10, 20, 30, 50, 100].map((n) => h("option", { value: n, selected: store.setting("goal") === n }, `${n} questions a day`)));
  const keypad = h("select.input", { onchange: () => store.setSetting("keypad", keypad.value) },
    [["auto", "On touch screens"], ["on", "Always"], ["off", "Never"]].map(([v, l]) => h("option", { value: v, selected: store.setting("keypad") === v }, l)));
  return h("details.device-settings", { open: true },
    h("summary", h("span", { html: icon("calc"), style: "display:contents" }), h("span.grow", `Learning (${p.name})`)),
    h("div.stack",
      sw("readAloud", "Read questions aloud", "Uses your device's voice"),
      sw("sound", "Sound effects"),
      sw("celebrate", "Celebrations", "Confetti when you do well (off when animations are reduced)"),
      sw("autoNext", "Go to the next question automatically"),
      sw("bigText", "Large text"),
      sw("dyslexia", "Dyslexia-friendly text", "Wider spacing and a heavier, rounder font"),
      sw("timer", "Show timers"),
      sw("calcInTests", "Allow the calculator in tests"),
      h("label.field", h("span", "Daily goal"), goal),
      h("label.field", h("span", "On-screen keypad"), keypad)));
};

/* --------------------------------------------------------------- commands */
const SCREENS = [
  ["/", "Learn: subjects and skills", "home", ["home", "grade", "subject"]],
  ["/recommend", "Recommendations", "star", ["suggested", "next"]],
  ["/diagnostic", "Placement test (find my level in a subject)", "compass", ["placement", "level test", "diagnostic", "grade level", "assessment"]],
  ["/certificates", "Certificates for mastered units", "star", ["certificate", "print", "unit", "mastery", "award"]],
  ["/plan", "Skill plan (recommendations for parents)", "task", ["plan", "recommendations", "next steps", "parent", "weekly plan"]],
  ["/modes", "Practice modes", "timer", ["quiz", "test", "drill", "sprint", "survival", "zen"]],
  ["/run/quiz", "Start a quiz", "check", []], ["/run/test", "Start a test", "edit", []], ["/run/unit", "Start a unit test", "edit", []],
  ["/run/drill", "Timed drill", "timer", []], ["/run/sprint", "Sprint (60 seconds)", "speed", []], ["/run/survival", "Survival (3 lives)", "heart", []],
  ["/run/challenge", "Challenge mode (90-second round, beat your best)", "speed", ["challenge", "timed", "combo", "high score", "beat my best"]],
  ["/queue", "Review queue (skills to refresh)", "repeat", ["spaced repetition", "review", "refresh", "falling", "forgetting", "due"]],
  ["/unit", "Unit lesson (worked lesson before practice)", "book", ["lesson", "unit", "teach", "explain", "worked example", "learn first"]],
  ["/awards?tab=collection", "Mastery collection (stickers and avatars)", "star", ["collection", "stickers", "avatar", "unlock", "mastery"]],
  ["/run/endless", "Endless practice", "repeat", []], ["/run/zen", "Zen mode", "sleep", ["calm", "relax"]], ["/run/facts", "Fact fluency (times tables etc.)", "calc", ["times tables", "number facts"]],
  ["/daily", "Daily challenge", "sun", ["today", "streak"]],
  ["/path", "Adventure path (skill map)", "map", ["map", "journey", "units", "progress"]],
  ["/quests", "Daily and seasonal quests", "flag", ["quest", "missions", "rewards", "season"]],
  ["/glossary", "Glossary (key words for every subject)", "book", ["vocabulary", "words", "dictionary", "definitions"]],
  ["/flash", "Flashcards", "note", ["spaced repetition", "review"]],
  ["/games", "Games", "gamepad", ["play", "versus", "2 player"]],
  ["/sims", "Labs and simulations (every subject)", "rocket", ["sim", "lab", "experiment", "physics", "chemistry", "map", "grammar", "poetry", "rhythm", "coding", "typing", "listening", "speaking"]],
  ["/worksheet", "Worksheet generator", "file", ["print", "pdf", "answer key"]],
  ["/mistakes", "Review my mistakes", "history", ["wrong", "errors"]],
  ["/mix", "Custom mix", "shuffle", ["mixed", "choose skills"]],
  ["/helper", "Homework helper (step-by-step solver)", "calc", ["solve", "equation"]],
  ["/tools", "Math tools", "build", ["calculator", "graph", "number line", "fraction", "unit circle", "periodic table", "converter"]],
  ["/awards", "Awards and prizes", "flag", ["badges", "medals", "characters", "xp"]],
  ["/parent", "Parent & teacher dashboard", "person", ["report", "analytics", "classroom", "assign"]],
  ["/profiles", "Learners (switch, export, import)", "devices", ["profile", "avatar", "export", "import"]],
];
for (const [path, label, ic, kw] of SCREENS) registerCommand({ id: "fa:" + path, label, icon: ic, keywords: kw, run: () => { location.hash = "#" + path; } });
for (const a of AREAS) registerCommand({ id: "fa:area:" + a.id, label: `Open ${a.name}`, icon: "book", keywords: ["subject", a.id], run: () => { location.hash = `#/?area=${a.id}`; } });
registerCommand({
  id: "fa:practise", input: true, icon: "search", label: (q) => `Practise "${q}"`,
  run: async (q) => {
    toast("Searching every subject…");
    await loadAll();
    const r = searchSkills(q, { limit: 1 });
    location.hash = r.length ? skillHref(r[0]) : `#/search?q=${encodeURIComponent(q)}`;
  },
});
registerCommand({
  id: "fa:sound", icon: "volume", label: () => (store.setting("sound") === false ? "Turn learning sounds on" : "Mute learning sounds"), keywords: ["sound", "mute", "audio", "quiet", "volume", "effects"],
  run: async () => { const { toggleSound } = await import("./ui/fx.js"); toast(toggleSound() ? "Sounds on" : "Sounds muted"); },
});
// The round-4 labs, so typing their names in the palette opens them.
import("./sims/index.js").then(({ SIMS }) => {
  for (const id of ["fraction-line", "transformations", "stats-plotter", "ten-frames", "sentence-diagram", "phonics-blender", "word-builder", "note-reader", "plate-builder", "history-map", "bill-to-law", "sort-lab", "binary-lab", "savings-growth"]) {
    const s = SIMS.find((x) => x.id === id);
    if (s) registerCommand({ id: "fa:sim:" + id, label: `Open lab: ${s.title}`, icon: "rocket", searchOnly: true, keywords: ["lab", "sim", ...(s.topics || []).slice(0, 8)], run: () => { location.hash = "#/sim/" + id; } });
  }
}).catch(() => {});
// Round 5: parent/teacher reports and a quick learner switcher (all on this device).
registerCommand({ id: "fa:report:print", icon: "file", label: "Print progress report (current learner)", keywords: ["report", "print", "parent", "teacher", "progress", "mastered", "time spent", "review queue", "recommendations"],
  run: () => { location.hash = "#/parent?print=1&p=" + encodeURIComponent(store.me()?.id || ""); } });
registerCommand({ id: "fa:report:all", icon: "file", label: "Print progress reports for every learner", keywords: ["report", "print", "class", "all learners", "teacher"],
  when: () => store.profiles().length > 1, run: () => { location.hash = "#/parent?print=all"; } });
registerCommand({ id: "fa:learner:switch", icon: "person", label: "Switch learner", keywords: ["profile", "learner", "child", "student", "change user", "who is learning"],
  when: () => store.profiles().length > 0,
  run: async () => {
    const cur = store.me()?.id;
    const pick = await dialog({ title: "Who's learning?", body: "Each learner's progress is kept separately on this device.",
      actions: [...store.profiles().map((p) => ({ label: (p.id === cur ? "✓ " : "") + p.avatar + " " + p.name, value: p.id, primary: p.id === cur })), { label: "Add a learner", value: "+new" }] });
    if (pick === "+new") { location.hash = "#/profiles?new=1"; return; }
    if (pick && pick !== cur) { await store.switchProfile(pick); toast("Switched to " + store.me().name); router.render(); }
  } });
// Other Free apps for the skill on show (core/intents.js, ui/cards.js skillActions).
for (const [id, label, ic] of [["tools:tool", "Open the matching tool in FreeTools", "build"], ["games:play", "Play a matching number game in FreeGames", "gamepad"]]) {
  registerCommand({ id: "fa:x-" + id.replace(":", "-"), icon: ic, keywords: ["tool", "calculator", "game", "graph", "freetools", "freegames"],
    label: () => { const a = skillOnShow() && skillActions(skillOnShow()).find((x) => x.id === id); return a ? `${a.label} (${a.appName})` : label; },
    when: () => !!(skillOnShow() && skillActions(skillOnShow()).some((x) => x.id === id)),
    run: () => { const a = skillOnShow() && skillActions(skillOnShow()).find((x) => x.id === id); if (a) a.run(); } });
}
registerCommand({ id: "fa:solve", input: true, icon: "calc", label: (q) => `Solve "${q}" step by step`, run: (q) => { location.hash = `#/helper?text=${encodeURIComponent(q)}`; } });

/* ------------------------------------------------------------------ start */
(async () => {
  main.replaceChildren(loading("Getting your progress…"));
  await store.load();
  // Share target / ?text= links open the homework helper.
  const sp = new URLSearchParams(location.search);
  const shared = [sp.get("text"), sp.get("title"), sp.get("url")].filter(Boolean).join(" ").trim();
  if (shared) { history.replaceState(null, "", location.pathname + "#/helper?text=" + encodeURIComponent(shared)); }
  paintMe();
  if (store.hasProfiles() && store.mem.app.classroom && !sessionStorage.getItem("fa.picked")) {
    const box = h("div.page-host");
    main.replaceChildren(box);
    pickProfileScreen(box, () => { try { sessionStorage.setItem("fa.picked", "1"); } catch {} paintMe(); router.render(); });
    return;
  }
  router.render();
})();
addEventListener("fc:back", () => { if (location.hash && location.hash !== "#/") history.back(); });
