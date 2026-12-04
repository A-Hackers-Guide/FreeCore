// Small shared UI pieces: medals, score bars, skill rows, tools drawer, badge toasts.
import { h, icon, toast, dialog } from "../../core/core.js";
import { band } from "../engine/mastery.js";
import { areaById } from "../engine/contract.js";
import * as store from "./store.js";
import { sfx } from "./fx.js";

export const fmtMs = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return hh ? `${hh}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`;
};
export const fmtDuration = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

// Original medal art: ribbon + disc; colour by score band.
export function medal(score, started = true, size = 1) {
  score = typeof score === "number" && isFinite(score) ? Math.round(score) : 0; // it goes into markup below
  const b = band(score, started);
  const col = { new: "#cbd5e1", started: "#fb923c", progress: "#facc15", excellent: "#a3e635", challenge: "#38bdf8", mastered: "#f59e0b" }[b];
  const ring = b === "mastered" ? "#fde68a" : "rgba(255,255,255,.55)";
  const s = 40 * size;
  const inner = b === "mastered" ? `<path d="M20 11.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#fff"/>` :
    b === "new" ? "" : `<text x="20" y="24.5" text-anchor="middle" font-size="10" font-weight="800" fill="#1f2937">${score}</text>`;
  const ribbon = b === "mastered" || b === "challenge" || b === "excellent" ? `<path d="M12 2h6l3 8-5 3zM28 2h-6l-3 8 5 3z" fill="${b === "mastered" ? "#e11d48" : "#0284c7"}" opacity=".9"/>` : "";
  return h("span.medal.b-" + b, { "aria-label": b === "new" ? "Not started" : `Mastery score ${score}`, title: b === "new" ? "Not started" : `Mastery score ${score}`,
    html: `<svg viewBox="0 0 40 40" width="${s}" height="${s}" aria-hidden="true">${ribbon}<circle cx="20" cy="21" r="13" fill="${col}" stroke="${ring}" stroke-width="2.5"/>${inner}</svg>` });
}
export function scoreBar(score) {
  const b = band(score, score > 0);
  return h("span.sbar.b-" + b, { role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(score), "aria-label": `Mastery score ${score}` },
    h("i", { style: { width: Math.max(0, Math.min(100, score)) + "%" } }));
}

export function skillRow(sk, { showGrade = false, showArea = false } = {}) {
  const st = store.skillState(sk.id);
  const sc = st ? st.s : 0;
  const ar = areaById(sk.area);
  return h("a.skill-row", { href: skillHref(sk), dataset: { band: band(sc, !!(st && st.n)) } },
    h("span.skill-code", sk.code || ""),
    h("span.skill-name", sk.name,
      showGrade || showArea ? h("span.skill-meta", [showArea && ar ? ar.icon + " " + ar.name : null, showGrade ? gradeLabel(sk.grade) : null].filter(Boolean).join(" · ")) : null),
    st && st.n ? scoreBar(sc) : h("span.sbar-empty"),
    medal(sc, !!(st && st.n), 0.7));
}
export const gradeLabel = (g) => ({ prek: "Pre-K", k: "Kindergarten", college: "College" }[g] || "Grade " + g);
export const gradeShort = (g) => ({ prek: "Pre-K", k: "K", college: "College" }[g] || g);

export function badgeToast(b) {
  sfx("badge");
  toast(`${b.icon} New award: ${b.name}!`, { action: "See", onAction: () => { location.hash = "#/awards"; }, ms: 4500 });
}

// Tools drawer (calculator, scratchpad, number line...) beside any question.
let drawer = null;
export async function openToolsDrawer(cfg = {}) {
  if (drawer) { drawer.close(); return; }
  const { TOOLS } = await import("./tools.js");
  const allowed = TOOLS.filter((t) => !(cfg.noCalc && (t.id === "calc" || t.id === "graph")));
  const body = h("div.tdrawer-body");
  let cleanup = null;
  const tabs = h("div.chips.tdrawer-tabs", allowed.map((t) => h("button.chip", { type: "button", onclick: (e) => open(t, e.currentTarget) }, t.icon + " " + t.name)));
  const panel = h("aside.tdrawer", { role: "dialog", "aria-label": "Tools" },
    h("div.tdrawer-head", h("b", "Tools"), h("span.grow"), h("button.icon-btn", { type: "button", "aria-label": "Close tools", html: icon("close"), onclick: () => close() })),
    tabs, body);
  function open(t, btn) {
    if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
    tabs.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === btn));
    body.replaceChildren();
    try { cleanup = t.mount(body, { reducedMotion: false, lowEnd: false, toast }); } catch (e) { body.textContent = "This tool couldn't start."; }
  }
  function close() { if (cleanup) { try { cleanup(); } catch {} } panel.remove(); drawer = null; removeEventListener("hashchange", close); }
  document.body.append(panel);
  drawer = { close };
  addEventListener("hashchange", close);
  const first = tabs.querySelector(".chip");
  if (first) first.click();
  if (cfg.noCalc) toast("Calculator is off for this test.");
}

export function areaChip(id) {
  const a = areaById(id);
  return a ? h("span.area-chip", { style: { "--ac": a.color } }, a.icon + " " + a.name) : null;
}
export async function confirmBox(title, text, ok = "OK") {
  return !!(await dialog({ title, body: text, actions: [{ label: "Cancel", value: false }, { label: ok, value: true, primary: true }] }));
}
export const skillHref = (sk, page = "skill") => `#/${page}/${encodeURIComponent(sk.id)}?a=${sk.area}`;

// Loads whatever area holds a skill id (hint first, then a prefix guess, then everything).
const PREFIX = [[/^s[lp]-/, "science"], [/^e[eu]-/, "ela"]];
export async function ensureSkill(id, hint) {
  const cur = await import("../engine/curriculum.js");
  if (cur.skill(id)) return cur.skill(id);
  const tryArea = async (a) => { try { await cur.loadArea(a); } catch {} return cur.skill(id); };
  if (hint && (await tryArea(hint))) return cur.skill(id);
  const st = store.skillState(id);
  if (st && st.area && (await tryArea(st.area))) return cur.skill(id);
  for (const [re, a] of PREFIX) if (re.test(id) && (await tryArea(a))) return cur.skill(id);
  if (await tryArea("math")) return cur.skill(id);
  await cur.loadAll();
  return cur.skill(id);
}
export const loading = (text = "Loading…") => h("div.page.loading", h("div.spinner", { "aria-hidden": "true" }), h("p.muted", text));
export const emptyState = (emoji, title, text, action) => h("div.empty", h("div.empty-emoji", emoji), h("h2", title), text ? h("p.muted", text) : null, action || null);
