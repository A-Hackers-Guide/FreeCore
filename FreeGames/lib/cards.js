// FreeMessenger cards for FreeGames (core/messenger.js, core/README.md "Messenger integration").
// Pure: no DOM at import time, so node tests can import it (tests/share-cards.test.mjs).
//
//   challengeCard(meta, o)  { kind: "challenge", title: "Beat my <game> score|time", subtitle: <value>,
//                             route: "#/play/<id>?seed=&diff=[&mode=]&beat=&from=[&daily=1]", data: { score } }
//   resultCard(meta, o)     { kind: "result" }  the reply after playing a challenge: my value vs theirs,
//                             its route challenges them back on the same seed
//   inviteCard(meta)        { kind: "game", route: "#/play/<id>?mode=<local 2-player mode>" } (turn-based
//                             pass-and-play / one-device modes only; nothing networked)
//   playCard(meta, o)       { kind: "game", "Play <game> with me", route: the same seeded game }
//   pickCard(meta)          { kind: "game", "Let's play <game>", route: "#/game/<id>" } (pick mode list)
//   partyCard()             { kind: "game", route: "#/party" }
//   togetherCard(meta, o)   { kind: "play", "Play <game> with me", route: "#/together/<id>?sync=<sid>&first=<host|guest>",
//                             data: { sync, live: true, game, first } }: a live game over the chat (lib/together.js)
//   sendCard(card)          pick mode: hand it back (returnCard); otherwise open FreeMessenger with it.
//
// Every route here is one that playPage() reads back through lib/safe.js linkOpts(), and every
// card goes through core makeCard() / validateCard(); a card that can't be made is null.
import { makeCard, shareCard, isPicking, returnCard } from "../../core/messenger.js";
import { actionsFor } from "../../core/intents.js";

export const MAX_BEAT = 1e12;
export const FROM_MAX = 24;
const tryCard = (o) => { try { return makeCard(o); } catch { return null; } };

/* ------------------------------------------------------------ formatting */
export function fmtTime(s) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60), r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
export const fmtValue = (meta, v) => (meta.score === "time" ? fmtTime(v) : meta.score === "low" ? v + (meta.unit ? " " + meta.unit : " moves") : Number(v).toLocaleString());
const what = (meta) => (meta.score === "time" ? "time" : "score");

/* ----------------------------------------------------------------- names */
// Control, invisible and direction characters, and the few characters that would make a card route
// look like an address ("data:", "\") are dropped. Capped by code points, so no half emoji.
const DROP = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\ufff0-\ufffb:\\]/g;
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g; // half an emoji can't be %-encoded
export function cleanFrom(v, max = FROM_MAX) {
  if (typeof v !== "string") return "";
  const s = v.replace(DROP, "").replace(LONE, "").replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, max).join("").trim();
}
// The sender's first name for "from": the profile name's first word, or "A friend" for the default "Player 1".
export function friendName(profile) {
  const n = cleanFrom(profile, 60);
  if (!n || /^player\s*\d*$/i.test(n)) return "A friend";
  return cleanFrom(n.split(" ")[0]) || "A friend";
}

/* ---------------------------------------------------------------- values */
// A score as linkOpts() accepts it back (/^-?\d{1,15}(\.\d{1,6})?$/, |v| ≤ 1e12), or null.
export function beatString(v) {
  if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > MAX_BEAT) return null;
  const s = String(Math.round(v * 1e6) / 1e6);
  return /^-?\d{1,15}(\.\d{1,6})?$/.test(s) ? s : null;
}

/* ---------------------------------------------------------------- routes */
const seedOk = (s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff;
const modeOk = (meta, m) => typeof m === "string" && Array.isArray(meta.modes) && meta.modes.length > 1 && meta.modes.some((x) => x.id === m);
// "#/play/<id>?seed=…&diff=…[&mode=…][&beat=…&from=…][&daily=1]". Only values linkOpts() takes back.
export function playRoute(meta, { seed, diff, mode, beat, from, daily } = {}) {
  const q = new URLSearchParams();
  if (seedOk(seed)) q.set("seed", String(seed));
  if (meta.diffs && Number.isInteger(diff) && diff >= 0 && diff < meta.diffs.length) q.set("diff", String(diff));
  if (modeOk(meta, mode)) q.set("mode", mode);
  const b = beat != null ? beatString(beat) : null;
  if (b != null) { q.set("beat", b); q.set("from", cleanFrom(from) || "A friend"); }
  if (daily) q.set("daily", "1");
  const qs = q.toString();
  return `#/play/${meta.id}${qs ? "?" + qs : ""}`;
}

/* ----------------------------------------------------------------- cards */
// o: { seed, diff, mode, daily, score, from (the sender's profile name) }
export function challengeCard(meta, { seed, diff, mode, daily = false, score, from } = {}) {
  if (!meta || !meta.score || meta.score === "none" || !seedOk(seed) || beatString(score) == null) return null;
  const n = Number(beatString(score));
  return tryCard({ app: "games", kind: "challenge", title: `Beat my ${meta.name} ${what(meta)}`, subtitle: fmtValue(meta, n) + (daily ? " · daily puzzle" : ""),
    route: playRoute(meta, { seed, diff, mode, beat: n, from: friendName(from), daily }), data: { score: n } });
}

// The answer to a challenge: o = challengeCard's o plus { beat (their value), beaten }.
export function resultCard(meta, { seed, diff, mode, daily = false, score, beat, beaten = false, from } = {}) {
  if (!meta || !meta.score || meta.score === "none" || !seedOk(seed) || beatString(beat) == null) return null;
  const mine = beatString(score) != null ? Number(beatString(score)) : null, theirs = Number(beatString(beat));
  const title = beaten ? `I beat your ${meta.name} ${what(meta)}!` : `I took your ${meta.name} challenge`;
  const subtitle = (mine != null ? fmtValue(meta, mine) : "Didn't finish") + " vs your " + fmtValue(meta, theirs);
  // The link challenges them back (same game, my value to beat); without a value of mine it's the same game.
  const route = playRoute(meta, mine != null ? { seed, diff, mode, beat: mine, from: friendName(from), daily } : { seed, diff, mode, daily });
  const data = { beat: theirs, beaten: !!beaten };
  if (mine != null) data.score = mine;
  return tryCard({ app: "games", kind: "result", title, subtitle, route, data });
}

// The mode that two or more people play on one device, taking turns (not realtime split-screen).
export function localMode(meta) {
  return (Array.isArray(meta?.modes) ? meta.modes : []).find((m) => (m.players || 1) > 1 && !m.split) || null;
}
export function inviteCard(meta) {
  const m = localMode(meta);
  if (!m) return null;
  return tryCard({ app: "games", kind: "game", title: `Play ${meta.name} with me`, subtitle: `${m.label} · ${meta.genre}`, route: playRoute(meta, { mode: m.id }) });
}
export function playCard(meta, { seed, diff, mode, daily = false } = {}) {
  if (!meta) return null;
  return tryCard({ app: "games", kind: "game", title: `Play ${meta.name} with me`, subtitle: meta.genre + (daily ? " · daily puzzle" : ""), route: playRoute(meta, { seed, diff, mode, daily }) });
}
export function pickCard(meta) {
  if (!meta) return null;
  return tryCard({ app: "games", kind: "game", title: `Let's play ${meta.name}`, subtitle: meta.genre, route: `#/game/${meta.id}` });
}
export function partyCard() {
  return tryCard({ app: "games", kind: "game", title: "Party mode: let's play together", subtitle: "2–6 players take turns on one device", route: "#/party" });
}

// A live two-player game in a chat. first: who moves first, "host" (the sender) or "guest".
const SYNC_RE = /^[A-Za-z0-9_-]{16,32}$/;
export function togetherCard(meta, { sid, first = "host" } = {}) {
  if (!meta || typeof sid !== "string" || !SYNC_RE.test(sid) || (first !== "host" && first !== "guest")) return null;
  return tryCard({ app: "games", kind: "play", title: `Play ${meta.name} with me`, subtitle: `Live in this chat · ${first === "host" ? "I move first" : "you move first"}`,
    route: `#/together/${meta.id}?sync=${sid}&first=${first}`, data: { sync: sid, live: true, game: meta.id, first } });
}

/* ------------------------------------------------------------------ send */
export const picking = () => { try { return isPicking(); } catch { return false; } };
// Button text: "Send to chat" while FreeMessenger is waiting for a pick, else the given label.
export const sendLabel = (label) => (picking() ? "Send to chat" : label);
// → true when the card went somewhere (handed back, or FreeMessenger opened with it).
export function sendCard(card) {
  if (!card) return false;
  if (picking()) return returnCard(card);
  shareCard(card);
  return true;
}

/* ------------------------------------------- cross-app (core/intents.js) */

// Number games → "Practise sums" in FreeArithmetic (Cross Sums: addition facts,
// Cage Sums: times tables). Only the game id is used. null for other games.
export function practiceAction(gameId) {
  if (typeof gameId !== "string" || !/^[a-z0-9-]{1,40}$/.test(gameId)) return null;
  let card;
  try { card = makeCard({ app: "games", kind: "game", title: gameId, route: "#/game/" + gameId, data: { game: gameId } }); } catch { return null; }
  return actionsFor(card).find((a) => a.id === "math:practice") || null;
}
