// FreeMessenger cards for FreeTools (core/messenger.js, README "Messenger
// integration"). The pure part (resultCard, resultRoute) has no DOM, so
// tests/share-cards.test.mjs runs it in node; sendResult() works on a tool page.
//
//   resultCard(toolId, toolName, result, stateCode)
//     { kind: "result", title: <result, ≤ 120>, subtitle: <tool name>, route: "#/<tool id>[?s=<inputs>]" }
//
// Inputs go in the route only for tools that already allow "Copy link with my
// inputs" (ux4.js ?s= links), only when they fit in a card route (512
// characters), and never for tools on the private list: those cards open the
// tool empty.
import { makeCard, cleanText, isPicking, returnCard, CARD_LIMITS } from "../core/messenger.js";
import { NO_STATE, encodeState, captureState } from "./ux4.js";
import { actionsFor } from "../core/intents.js";

// NO_STATE (ux4.js) plus tools whose inputs are personal enough that they
// shouldn't ride along in a chat card either.
export const PRIVATE = new Set([...NO_STATE, "secrets", "hash", "filehash", "idinspect", "mailmerge", "redact", "gps", "pwcheck", "clipboard", "deviceinfo", "network"]);
const TOOL_ID = /^[a-z][a-z0-9]{0,39}$/;
const STATE = /^[zj][A-Za-z0-9_-]{1,600}$/;
export const RESULT_MAX = CARD_LIMITS.title;

// "#/<id>?s=<code>" when allowed and short enough, else "#/<id>"; "" for a bad id.
export function resultRoute(toolId, stateCode = "") {
  if (typeof toolId !== "string" || !TOOL_ID.test(toolId)) return "";
  const bare = "#/" + toolId;
  if (PRIVATE.has(toolId) || typeof stateCode !== "string" || !STATE.test(stateCode)) return bare;
  const full = bare + "?s=" + stateCode;
  return full.length <= CARD_LIMITS.route ? full : bare;
}

export function resultCard(toolId, toolName, result, stateCode = "") {
  const route = resultRoute(toolId, stateCode);
  const title = cleanText(typeof result === "string" ? result.slice(0, 2000) : "", RESULT_MAX);
  if (!route || !title) return null;
  try {
    return makeCard({ app: "tools", kind: "result", title, subtitle: cleanText(toolName, 80) || undefined, route, data: { tool: toolId, inputs: route.includes("?s=") } });
  } catch { return null; }
}
// Short enough to be the whole card title (longer results go as plain text).
export const fitsCard = (result) => typeof result === "string" && Array.from(result.replace(/\s+/g, " ").trim()).length <= RESULT_MAX;

/* ------------------------------------------------------------------ UI */

export const sendLabel = () => (isPicking() ? "Send to chat" : "Send in FreeMessenger");

// The tool page `el` is on -> { id, name, body } or null.
function toolOf(el) {
  const page = el && el.closest ? el.closest(".tool-page") : null;
  const id = page && page.dataset ? page.dataset.tool : "";
  if (!id || !TOOL_ID.test(id)) return null;
  const head = page.querySelector(".tool-head h1");
  return { id, name: head ? head.textContent : "", body: page.querySelector(".tool-body") };
}

// "Send result": a result card when the text is short (with the inputs when
// allowed), plain text otherwise. In pick mode a card is always handed back.
export async function sendResult(el, text) {
  const core = await import("../core/core.js");
  const t = toolOf(el);
  const picking = isPicking();
  let card = null;
  if (t && (picking || fitsCard(text))) {
    let code = "";
    if (!PRIVATE.has(t.id) && t.body) { try { code = await encodeState(captureState(t.body)); } catch {} }
    card = resultCard(t.id, t.name, text, code);
  }
  if (picking) {
    if (card) return returnCard(card);
    core.toast("There's no result to send yet.");
    return false;
  }
  if (card) return !!(await core.sendToMessenger({ card }));
  return text ? !!core.sendToMessenger({ text }) : false;
}

/* ------------------------------------------- cross-app (core/intents.js) */

// A maths tool → "Practice this" (the matching FreeArithmetic skill), e.g.
// Fraction calculator → adding fractions. Only the tool id is used; the
// tool's inputs stay here. null for tools without a matching skill.
export function practiceAction(toolId) {
  if (typeof toolId !== "string" || !TOOL_ID.test(toolId)) return null;
  let card;
  try { card = makeCard({ app: "tools", kind: "tool", title: toolId, route: "#/" + toolId, data: { tool: toolId } }); } catch { return null; }
  return actionsFor(card).find((a) => a.id === "math:practice") || null;
}
