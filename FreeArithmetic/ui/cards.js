// FreeMessenger cards for FreeArithmetic (core/messenger.js, README "Messenger
// integration"). Pure: no DOM at import time (tests/share-cards.test.mjs).
//
//   practiceCard(skill, score, total)  { kind: "practice", title: "Beat my score in <skill>", route: "#/skill/<id>?beat=<score>&a=<area>" }
//   parseBeat(q.beat)                  the receiving side: a whole number 0..BEAT_MAX, or null
//   worksheetCard(settings)            { kind: "worksheet", route: "#/worksheet?…" } with every setting, or null
//                                      when they don't fit in a card route (512 characters)
//   readWorksheetQuery(q)              the receiving side: the worksheet settings in a link, validated
import { makeCard, cleanText, isPicking, returnCard, CARD_LIMITS } from "../../core/messenger.js";
import { actionsFor } from "../../core/intents.js";
import { id as cleanId } from "../engine/sanitize.js";
import { AREAS, GRADES } from "../engine/contract.js";

const tryCard = (o) => { try { return makeCard(o); } catch { return null; } };
const AREA_IDS = AREAS.map((a) => a.id), GRADE_IDS = GRADES.map((g) => g.id);
const areaOk = (a) => (typeof a === "string" && AREA_IDS.includes(a) ? a : "");
const gradeOk = (g) => (typeof g === "string" && GRADE_IDS.includes(g) ? g : "");
const gradeName = (g) => (GRADES.find((x) => x.id === g) || {}).name || "";
const areaName = (a) => (AREAS.find((x) => x.id === a) || {}).name || "";
const enc = encodeURIComponent;

/* ----------------------------------------------------- practice challenge */

// A score is "questions right in one practice session". Bigger numbers in a
// link are clamped; anything that isn't a plain whole number is ignored.
export const BEAT_MAX = 999;
export function parseBeat(v) {
  if (typeof v === "number") v = Number.isInteger(v) && v >= 0 ? String(v) : "";
  if (typeof v !== "string" || !/^\d{1,15}$/.test(v)) return null;
  return Math.min(BEAT_MAX, Number(v));
}

export function practiceCard(sk, score, total) {
  if (!sk || typeof sk !== "object") return null;
  const sid = cleanId(sk.id);
  const n = typeof score === "number" && Number.isFinite(score) ? parseBeat(Math.floor(score)) : null;
  if (!sid || n == null) return null;
  const tot = typeof total === "number" && Number.isFinite(total) ? parseBeat(Math.floor(total)) : null;
  const area = areaOk(sk.area);
  const name = cleanText(sk.name, 80) || "this skill";
  return tryCard({ app: "math", kind: "practice", title: `Beat my score in ${name}`,
    subtitle: [tot ? `${n} of ${tot} right` : `${n} right`, areaName(area), gradeName(String(sk.grade || ""))].filter(Boolean).join(" · "),
    route: `#/skill/${enc(sid)}?beat=${n}` + (area ? "&a=" + area : ""), data: { score: n, total: tot || 0 } });
}

/* ------------------------------------------------------------- worksheets */

// The worksheet page's choices (ui/worksheet.js).
export const WS_COUNTS = [6, 10, 12, 16, 20, 24, 30, 40], WS_LEVELS = [0, 1, 2, 3, 4, 5], WS_COLS = [1, 2, 3];
export const WS_DEFAULTS = Object.freeze({ n: 12, lv: 2, cols: 2, key: true, nl: true, wk: true, title: "" });
const SEED_MAX = 12, TITLE_MAX = 80, SKILLS_MAX = 60;
const pick = (v, list, d) => { const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : NaN; return list.includes(n) ? n : d; };
const flag = (v, d) => (v === "1" || v === true ? true : v === "0" || v === false ? false : d);
const seedOk = (s) => (typeof s === "string" && s.length <= SEED_MAX && /^[A-Za-z0-9_-]+$/.test(s) ? s : "");

// The settings in a link (q = the route's query object) -> clean values; bad ones fall back to defaults.
export function readWorksheetQuery(q = {}) {
  const get = (k) => (q && Object.prototype.hasOwnProperty.call(q, k) && typeof q[k] === "string" ? q[k] : undefined);
  const sk = get("sk");
  const skills = sk ? [...new Set(sk.split(",").map((x) => cleanId(x, 120)).filter(Boolean))].slice(0, SKILLS_MAX) : [];
  return {
    area: areaOk(get("area")), grade: gradeOk(get("grade")), cat: cleanId(get("cat") || "", 80) || "", skills,
    seed: seedOk(get("seed")), title: cleanText(get("t") || "", TITLE_MAX),
    n: pick(get("n"), WS_COUNTS, WS_DEFAULTS.n), lv: pick(get("lv"), WS_LEVELS, WS_DEFAULTS.lv), cols: pick(get("cols"), WS_COLS, WS_DEFAULTS.cols),
    key: flag(get("key"), WS_DEFAULTS.key), nl: flag(get("nl"), WS_DEFAULTS.nl), wk: flag(get("wk"), WS_DEFAULTS.wk),
  };
}

// Every setting -> "#/worksheet?…", or "" when one can't be written exactly
// (an unknown subject, a seed with odd characters, too many skills…).
export function worksheetRoute(o = {}) {
  const area = areaOk(o.area), grade = gradeOk(o.grade), seed = seedOk(o.seed);
  if (!area || !grade || !seed) return "";
  const cat = o.cat ? cleanId(o.cat, 80) : "";
  if (o.cat && !cat) return "";
  const skills = Array.isArray(o.skills) ? o.skills : [];
  if (skills.length > SKILLS_MAX || skills.some((s) => !cleanId(s, 120) || String(s).includes(","))) return "";
  const title = typeof o.title === "string" ? o.title.trim() : "";
  if (title && cleanText(title, TITLE_MAX) !== title) return ""; // would change on the way: not "fully encoded"
  const n = pick(o.n, WS_COUNTS, NaN), lv = pick(o.lv, WS_LEVELS, NaN), cols = pick(o.cols, WS_COLS, NaN);
  if ([n, lv, cols].some((x) => Number.isNaN(x))) return "";
  const parts = [["area", area], ["grade", grade], cat && ["cat", cat], skills.length && ["sk", skills.join(",")], ["seed", seed], ["n", n], ["lv", lv], ["cols", cols],
    ["key", o.key === false ? 0 : 1], ["nl", o.nl === false ? 0 : 1], ["wk", o.wk === false ? 0 : 1], title && ["t", title]].filter(Boolean);
  return "#/worksheet?" + parts.map(([k, v]) => k + "=" + enc(String(v))).join("&");
}

export function worksheetCard(o = {}) {
  const route = worksheetRoute(o);
  if (!route || route.length > CARD_LIMITS.route) return null;
  const area = areaOk(o.area), grade = gradeOk(o.grade);
  return tryCard({ app: "math", kind: "worksheet", title: o.title ? "Worksheet: " + o.title : `${areaName(area)} worksheet`,
    subtitle: [gradeName(grade), o.catName ? cleanText(o.catName, 60) : "", `${o.n} questions`, `seed ${o.seed}`].filter(Boolean).join(" · "), route, data: { seed: o.seed } });
}
// Why there's no card, for the toast.
export const worksheetTooBig = (o) => (worksheetRoute(o) ? "This worksheet has too many settings to fit in a chat card. Use Share link instead, or pick fewer skills." : "This worksheet's settings can't be put in a chat card (check the seed: letters and numbers only). Use Share link instead.");

/* ------------------------------------------------------------------ UI */

export const sendLabel = () => (isPicking() ? "Send to chat" : "Send in FreeMessenger");
export async function sendCard(card) {
  if (!card) return false;
  if (isPicking()) return returnCard(card);
  const { sendToMessenger } = await import("../../core/core.js");
  return !!(await sendToMessenger({ card }));
}

/* ------------------------------------------- cross-app (core/intents.js) */

// A maths skill → the FreeTools tool that helps with it ("Graphing calculator"
// for slope skills) and, for addition / times-table facts, a number game in
// FreeGames. Only the tool or game id travels; nothing about the learner.
export function skillActions(sk) {
  if (!sk || typeof sk !== "object" || sk.area !== "math") return [];
  const sid = cleanId(sk.id);
  if (!sid) return [];
  const c = tryCard({ app: "math", kind: "practice", title: cleanText(sk.name, 80) || "Skill", route: "#/skill/" + enc(sid) + "?a=math", data: { skill: sid } });
  return c ? actionsFor(c).filter((a) => a.id === "tools:tool" || a.id === "games:play") : [];
}
// The skill page on show, for the palette's "Use the tool" / "Play" commands.
let shownSkill = null;
export function offerSkill(sk) { shownSkill = sk && typeof location !== "undefined" ? { hash: location.hash.split("?")[0], sk } : null; }
export const skillOnShow = () => (shownSkill && typeof location !== "undefined" && location.hash.split("?")[0] === shownSkill.hash ? shownSkill.sk : null);
