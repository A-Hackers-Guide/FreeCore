// Flashcards with spaced repetition, from ordinary notes. Pure (no DOM).
//
// Card syntax inside any note:
//   Capital of France :: Paris            one card (front :: back)
//   Bonjour ::: Hello                      two cards (both directions)
//   What is a monad?                       multi-line card: front lines, a line with
//   ?                                      only "?", then back lines up to a blank line
//   A burrito, basically.
//   ==Photosynthesis== turns light into …  cloze cards: in notes tagged #flashcards
//                                          (or #cards) every ==highlight== is hidden in turn
//
// Scheduling is SM-2 (as in Anki / SuperMemo) with four answers:
//   0 Again · 1 Hard · 2 Good · 3 Easy.  State per card: { due, ivl, ef, reps, lapses, updated }.
import { addDays } from "./dates.js";

// Small stable hash → card ids that survive edits elsewhere in the note.
export function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
const stripCode = (src) => String(src || "").replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, " "));
const clean = (s) => s.replace(/\s+\^[a-z0-9-]{4,32}\s*$/i, "").replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, "").trim();

export function extractCards(body, { noteId = "", tags = [] } = {}) {
  const out = [];
  const lines = stripCode(body).split("\n");
  const add = (front, back, kind, extra = {}) => {
    front = front.trim(); back = back.trim();
    if (!front || !back) return;
    out.push({ id: hash(noteId + "\u0001" + kind + "\u0001" + front), noteId, front, back, kind, ...extra });
  };
  const cloze = tags.some((t) => t === "flashcards" || t === "cards" || t.startsWith("flashcards/"));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if ((m = /^(.*?\S)\s+:::\s+(\S.*)$/.exec(line))) { const f = clean(m[1]), b = m[2].trim(); add(f, b, "basic", { ln: i }); add(b, f, "reverse", { ln: i }); continue; }
    if ((m = /^(.*?\S)\s+::\s+(\S.*)$/.exec(line)) && !/^\s*\|/.test(line)) { add(clean(m[1]), m[2], "basic", { ln: i }); continue; }
    if (line.trim() === "?" && i > 0 && lines[i - 1].trim()) {
      let s = i - 1;
      while (s > 0 && lines[s - 1].trim() && !/^#{1,6}\s/.test(lines[s - 1])) s--;
      let e = i + 1;
      const back = [];
      while (e < lines.length && lines[e].trim()) back.push(lines[e++]);
      add(lines.slice(s, i).map(clean).join("\n"), back.join("\n"), "multi", { ln: s });
      i = e;
      continue;
    }
    if (cloze && line.includes("==")) {
      const hits = [...line.matchAll(/==([^=\n]+)==/g)];
      hits.forEach((hm, k) => {
        let n = -1;
        const front = clean(line.replace(/==([^=\n]+)==/g, (all, inner) => { n++; return n === k ? "[…]" : inner; }));
        add(front, hm[1], "cloze", { ln: i, full: clean(line.replace(/==([^=\n]+)==/g, "$1")) });
      });
    }
  }
  return out;
}

export const GRADES = [["again", "Again"], ["hard", "Hard"], ["good", "Good"], ["easy", "Easy"]];
export const isNew = (st) => !st || !st.reps;

// SM-2. grade 0..3 → next state. `today` is "YYYY-MM-DD".
export function schedule(st, grade, today, now = Date.now()) {
  const s = { ivl: 0, ef: 2.5, reps: 0, lapses: 0, ...(st || {}) };
  const q = [1, 3, 4, 5][grade]; // SM-2 quality
  if (grade === 0) {
    s.lapses += st && st.reps ? 1 : 0;
    s.reps = 0;
    s.ivl = 0; // see it again this session / today
  } else {
    if (s.reps === 0) s.ivl = grade === 3 ? 4 : grade === 1 ? 1 : 1;
    else if (s.reps === 1) s.ivl = grade === 3 ? 7 : grade === 1 ? 3 : 6;
    else s.ivl = Math.max(s.ivl + 1, Math.round(s.ivl * (grade === 1 ? 1.2 : grade === 3 ? s.ef * 1.3 : s.ef)));
    s.reps += 1;
  }
  s.ef = Math.max(1.3, +(s.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(3));
  s.ivl = Math.min(s.ivl, 3650);
  s.due = addDays(today, s.ivl);
  s.updated = now;
  return s;
}
// When will each answer show the card next? → ["<1d", "3d", "6d", "15d"] (for the buttons)
export function previews(st, today) {
  return [0, 1, 2, 3].map((g) => { const n = schedule(st, g, today, 0); return n.ivl === 0 ? "now" : fmtIvl(n.ivl); });
}
export const fmtIvl = (d) => d < 30 ? d + "d" : d < 365 ? Math.round(d / 30) + "mo" : (d / 365).toFixed(1).replace(/\.0$/, "") + "y";

// Cards to study now: due ones first (oldest due first), then up to `newLimit` new ones.
export function studyQueue(cards, states, today, { newLimit = 20, newSeenToday = 0 } = {}) {
  const due = [], fresh = [];
  for (const c of cards) {
    const st = states[c.id];
    if (isNew(st)) { if (!st || !st.due || st.due <= today) fresh.push(c); }
    else if (st.due <= today) due.push(c);
  }
  due.sort((a, b) => states[a.id].due.localeCompare(states[b.id].due));
  return [...due, ...fresh.slice(0, Math.max(0, newLimit - newSeenToday))];
}
export function deckStats(cards, states, today) {
  let fresh = 0, due = 0, learned = 0;
  for (const c of cards) {
    const st = states[c.id];
    if (isNew(st)) fresh++;
    else { learned++; if (st.due <= today) due++; }
  }
  return { total: cards.length, fresh, due, learned };
}
