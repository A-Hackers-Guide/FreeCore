// Editor add-ons: find & replace bar, dictation, writing stats panel, local
// graph, unlinked mentions, read-view block dragging + table sorting, image
// annotation and HTML / Word exports. Everything runs on this device.
import { h, toast, dialog, downloadBlob, device, confirmDialog } from "../core/core.js";
import { findMatches, replaceAllText, expandReplacement, readability, htmlDocument } from "./writing.js";
import { plainMentions, linkFirstMention } from "./outline.js";
export { moveBlockLines } from "./outline.js";
import { prefs, noteTitle, liveNotes, findNoteByTitle, backlinks, getFile, putFile } from "./store.js";
import { ico, ibtn, plural } from "./ui.js";
import { lowerBodyOf } from "./notecache.js";

/* --------------------------------------------------------- find & replace */
export function findBar(ta, { onReplace }) {
  const q = h("input.input", { type: "search", placeholder: "Find", "aria-label": "Find", autocomplete: "off", spellcheck: "false" });
  const r = h("input.input", { placeholder: "Replace with", "aria-label": "Replace with", autocomplete: "off", spellcheck: "false" });
  const info = h("span.small.muted.fb-info", { "aria-live": "polite" });
  const opt = { regex: false, caseSensitive: false, wholeWord: false };
  const tgl = (key, label, title) => {
    const b = h("button.fb-opt", { type: "button", title, "aria-label": title, "aria-pressed": "false", onclick: () => { opt[key] = !opt[key]; b.setAttribute("aria-pressed", String(opt[key])); cur = -1; update(); } }, label);
    return b;
  };
  let matches = [], cur = -1;
  const update = (select = false) => {
    try { matches = findMatches(ta.value, q.value, opt); q.classList.remove("bad"); }
    catch { matches = []; q.classList.add("bad"); info.textContent = "Invalid pattern"; return; }
    if (!q.value) { info.textContent = ""; return; }
    if (cur >= matches.length) cur = matches.length - 1;
    info.textContent = matches.length ? `${cur >= 0 ? cur + 1 : 0} of ${matches.length}` : "No matches";
    if (select && cur >= 0) pick(cur);
  };
  const pick = (i) => {
    const m = matches[i];
    if (!m) return;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(m.start, m.end);
    // scroll the caret into view (textarea grows with content, so scroll its pane)
    const pane = ta.closest(".editor-scroll");
    if (pane) {
      const before = ta.value.slice(0, m.start).split("\n").length;
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 24;
      pane.scrollTo({ top: Math.max(0, ta.offsetTop + before * lh - pane.clientHeight / 2) });
    }
    setTimeout(() => q.focus({ preventScroll: true }), 0);
  };
  const step = (d) => {
    update();
    if (!matches.length) return;
    if (cur < 0) { const caret = ta.selectionEnd; cur = d > 0 ? Math.max(0, matches.findIndex((m) => m.start >= caret)) : matches.length - 1; }
    else cur = (cur + d + matches.length) % matches.length;
    info.textContent = `${cur + 1} of ${matches.length}`;
    pick(cur);
  };
  const replaceOne = () => {
    update();
    if (cur < 0 || !matches[cur]) { step(1); return; }
    const m = matches[cur];
    const rep = expandReplacement(r.value, m, ta.value, opt.regex);
    onReplace(ta.value.slice(0, m.start) + rep + ta.value.slice(m.end), m.start + rep.length);
    update();
    if (matches.length) { cur = Math.max(0, matches.findIndex((x) => x.start >= m.start + rep.length)); if (cur < 0) cur = 0; pick(cur); info.textContent = `${cur + 1} of ${matches.length}`; }
  };
  const replaceAll = () => {
    let res;
    try { res = replaceAllText(ta.value, q.value, r.value, opt); } catch { return; }
    if (!res.count) { toast("Nothing to replace."); return; }
    onReplace(res.text, 0);
    cur = -1; update();
    toast(`Replaced ${plural(res.count, "match", "matches")}.`);
  };
  q.addEventListener("input", () => { cur = -1; update(); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bar.close(); }
  });
  r.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); if (e.ctrlKey || e.metaKey) replaceAll(); else replaceOne(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bar.close(); }
  });
  const bar = h("div.find-bar", { role: "search", hidden: true },
    h("div.row.wrap.fb-row", q, tgl("caseSensitive", "Aa", "Match case"), tgl("wholeWord", "W", "Whole words"), tgl("regex", ".*", "Regular expression"), info,
      ibtn("chevron", "Previous (Shift+Enter)", () => step(-1), "flip-up"), ibtn("chevron", "Next (Enter)", () => step(1), "flip-down"), ibtn("close", "Close (Esc)", () => bar.close())),
    h("div.row.wrap.fb-row", r, h("button.btn.ghost.sm", { type: "button", onclick: replaceOne }, "Replace"), h("button.btn.ghost.sm", { type: "button", onclick: replaceAll, title: "Ctrl+Enter" }, "Replace all")));
  bar.open = (withReplace) => {
    bar.hidden = false;
    bar.classList.toggle("with-replace", !!withReplace || !!r.value);
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (sel && !sel.includes("\n")) q.value = sel;
    q.focus(); q.select(); cur = -1; update();
  };
  bar.close = () => { bar.hidden = true; ta.focus(); };
  bar.refresh = () => { if (!bar.hidden) update(); };
  return bar;
}

/* ------------------------------------------------------------- dictation */
// Speech recognition is only used where the browser can do it ON THIS DEVICE
// (processLocally). Browsers that would send audio to an online service are
// used only if the person explicitly allows that in Settings.
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
export const canDictate = () => !!SR();
let activeRec = null;
// A SpeechRecognition ready to start (on-device when the browser can; online
// only with the person's permission), or null. Shared by dictation and voice
// notes with a transcript.
export async function prepareRecognizer({ quiet = false } = {}) {
  const Rec = SR();
  if (!Rec) { if (!quiet) toast("Speech-to-text isn't available in this browser."); return null; }
  const lang = navigator.language || "en-US";
  const rec = new Rec();
  let local = false;
  if ("processLocally" in rec || typeof Rec.available === "function") {
    try {
      const avail = typeof Rec.available === "function" ? await Rec.available({ langs: [lang], processLocally: true }) : "available";
      if (avail === "available") local = true;
      else if (avail === "downloadable" && typeof Rec.install === "function") {
        if (await confirmDialog("Download on-device speech recognition?", "Your browser can download a speech model so dictation works offline and your voice never leaves this device.", "Download")) {
          local = !!(await Rec.install({ langs: [lang], processLocally: true }));
        }
      }
    } catch {}
  }
  if (local) rec.processLocally = true;
  else if (prefs.get("cloudDictation", "") === "no") { toast("On-device dictation isn't available in this browser, and online dictation is turned off in Settings. Try your system's dictation (Windows: Win+H)."); return null; }
  else if (![true, "yes"].includes(prefs.get("cloudDictation", ""))) {
    const ok = await dialog({ title: "Dictation needs an online service here", body: h("div.stack",
      h("p", "This browser can't recognise speech on this device. Its built-in dictation sends your voice to the browser maker's speech service (for Chrome that's Google)."),
      h("p.small.muted", "FreeNotes itself never uploads anything. Your system's own dictation (Windows: Win+H, macOS: Fn Fn, phone keyboards' mic button) is often a better choice.")),
      actions: [{ label: "Cancel", value: false }, { label: "Allow online dictation", value: true }] });
    if (!ok) return null;
    prefs.set("cloudDictation", "yes");
  }
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = false;
  return { rec, local };
}
export const cleanSpeech = (t) => t.replace(/\s+(period|full stop)$/i, ".").replace(/\s+comma$/i, ",").replace(/\s+question mark$/i, "?").replace(/\s*new line$/i, "\n");
export async function dictate(insert, { onState } = {}) {
  if (activeRec) { activeRec.stop(); return; }
  const prep = await prepareRecognizer();
  if (!prep) return;
  const { rec, local } = prep;
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) {
      let t = e.results[i][0].transcript.trim();
      if (!t) continue;
      t = t.replace(/\s+(period|full stop)$/i, ".").replace(/\s+comma$/i, ",").replace(/\s+question mark$/i, "?").replace(/\s*new line$/i, "\n");
      insert(t[0].toUpperCase() + t.slice(1) + (t.endsWith("\n") ? "" : " "));
    }
  };
  rec.onerror = (e) => { if (e.error !== "aborted" && e.error !== "no-speech") toast("Dictation stopped: " + e.error); };
  rec.onend = () => { activeRec = null; onState && onState(false); };
  try { rec.start(); activeRec = rec; onState && onState(true); toast(local ? "Listening (on this device)… click the mic again to stop." : "Listening… click the mic again to stop.", { ms: 2500 }); }
  catch (e) { toast("Couldn't start dictation: " + e.message); }
}
export const stopDictation = () => { if (activeRec) activeRec.stop(); };

/* ---------------------------------------------------------- side panels */
// Readability is only computed while the section is open (it is closed by
// default, and scoring a 50k-word note took a noticeable moment on every refresh).
export function writingPanel(body, goal) {
  if (!body || !body.trim()) return null;
  const open = prefs.get("side.writing", false);
  const sec = h("details.side-sec", { open, ontoggle: (e) => { prefs.set("side.writing", e.target.open); if (e.target.open && !filled) fill(); } }, h("summary", "Writing"));
  let filled = false;
  const fill = () => { filled = true; const r = readability(body); if (r.words) sec.append(writingStats(r, goal)); };
  if (open) fill();
  return sec;
}
function writingStats(r, goal) {
  return h("div",
    h("div.small.stack.writing-stats",
      h("div", h("b", r.ease == null ? "—" : String(r.ease)), " reading ease · ", r.label),
      h("div.muted", `Grade ${r.grade} · ${r.sentences} sentences · ${r.avgSentence} words per sentence`),
      goal ? h("div.muted", `Goal: ${goal} words`) : null,
      r.longSentences.length ? h("div.muted", `${plural(r.longSentences.length, "long sentence")} (30+ words):`) : null,
      r.longSentences.map((s) => h("div.long-sent", s.slice(0, 120) + (s.length > 120 ? "…" : "")))));
}
export function mentionsPanel(note, onLink) {
  const title = noteTitle(note);
  if (title.length < 3 || title === "Untitled") return null;
  const linked = new Set(backlinks(note).map((n) => n.id));
  const found = [];
  const lt = title.toLowerCase();
  for (const n of liveNotes()) {
    if (n.id === note.id || n.locked || linked.has(n.id) || !n.body) continue;
    if (!lowerBodyOf(n).includes(lt)) continue; // cheap cached pre-check before the word-boundary scan
    const m = plainMentions(n.body, title);
    if (m.length) found.push([n, m]);
    if (found.length >= 30) break;
  }
  // Outgoing: other notes' titles mentioned here without a link.
  const out = [];
  const body = note.locked ? "" : note.body || "";
  // Words of this note once, so each of thousands of titles is checked with a set
  // lookup before scanning the text (was a full scan of this note per title).
  const words = body.length < 100000 ? new Set(body.toLowerCase().split(/[^\p{L}\p{N}]+/u)) : null;
  if (words) for (const n of liveNotes()) {
    if (n.id === note.id || n.daily) continue;
    const t = noteTitle(n);
    if (t.length < 4 || t === "Untitled") continue;
    const first = t.toLowerCase().split(/[^\p{L}\p{N}]+/u).find(Boolean);
    if (!first || !words.has(first)) continue;
    if ((note.links || []).some((l) => l.toLowerCase() === t.toLowerCase())) continue;
    if (plainMentions(body, t).length) out.push(n);
    if (out.length >= 15) break;
  }
  if (!found.length && !out.length) return null;
  return h("details.side-sec", { open: prefs.get("side.mentions", true), ontoggle: (e) => prefs.set("side.mentions", e.target.open) },
    h("summary", `Unlinked mentions (${found.length + out.length})`),
    found.length ? h("div.side-list", found.map(([n, m]) => h("div.mention-row",
      h("a.grow", { href: "#/note/" + n.id, title: excerpt(n.body, m[0]) }, h("span", { html: ico("note") }), h("span.ellipsis", noteTitle(n))),
      h("button.btn.ghost.sm", { type: "button", title: `Turn the first mention in “${noteTitle(n)}” into a link`, onclick: async (e) => {
        n.body = linkFirstMention(n.body, title);
        const { saveNote } = await import("./store.js");
        await saveNote(n);
        e.currentTarget.closest(".mention-row").remove();
        toast(`Linked from “${noteTitle(n)}”.`);
      } }, "Link")))) : null,
    out.length ? h("p.small.muted", "Mentioned here, not linked:") : null,
    out.length ? h("div.side-list", out.map((n) => h("div.mention-row",
      h("a.grow", { href: "#/note/" + n.id }, h("span", { html: ico("graph") }), h("span.ellipsis", noteTitle(n))),
      h("button.btn.ghost.sm", { type: "button", title: "Link the first mention", onclick: () => onLink(noteTitle(n)) }, "Link")))) : null);
}
const excerpt = (body, [s, e]) => body.slice(Math.max(0, s - 40), e + 40).replace(/\s+/g, " ");

// A small graph of this note's neighbourhood (links + backlinks, 2 steps).
export function localGraph(note) {
  const byTitle = new Map(liveNotes().map((n) => [noteTitle(n).toLowerCase(), n]));
  const nodes = new Map([[note.id, { n: note, d: 0 }]]);
  const edges = [];
  const neighbours = (n) => {
    const out = (n.links || []).map((l) => byTitle.get(l.toLowerCase())).filter(Boolean);
    return [...new Set([...out, ...backlinks(n)])];
  };
  for (const a of neighbours(note)) { if (!nodes.has(a.id)) nodes.set(a.id, { n: a, d: 1 }); edges.push([note.id, a.id]); }
  if (nodes.size < 25) for (const [id, x] of [...nodes]) if (x.d === 1) for (const b of neighbours(x.n)) {
    if (nodes.size >= 30) break;
    if (!nodes.has(b.id)) nodes.set(b.id, { n: b, d: 2 });
    if (b.id !== id) edges.push([id, b.id]);
  }
  if (nodes.size < 2) return null;
  const W = 220, H = 180, cx = W / 2, cy = H / 2;
  const list = [...nodes.values()];
  const ring1 = list.filter((x) => x.d === 1), ring2 = list.filter((x) => x.d === 2);
  list[0].x = cx; list[0].y = cy;
  ring1.forEach((x, i) => { const a = (i / ring1.length) * Math.PI * 2 - Math.PI / 2; x.x = cx + Math.cos(a) * 52; x.y = cy + Math.sin(a) * 52; });
  ring2.forEach((x, i) => { const a = (i / ring2.length) * Math.PI * 2 - Math.PI / 2 + 0.3; x.x = cx + Math.cos(a) * 84; x.y = cy + Math.sin(a) * 72; });
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "local-graph");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Local graph: ${nodes.size - 1} connected notes`);
  const seen = new Set();
  for (const [a, b] of edges) {
    const k = [a, b].sort().join("|");
    if (seen.has(k)) continue;
    seen.add(k);
    const A = nodes.get(a), B = nodes.get(b);
    const l = document.createElementNS(svgNS, "line");
    Object.entries({ x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: A.d + B.d >= 3 ? "lg-edge far" : "lg-edge" }).forEach(([k2, v]) => l.setAttribute(k2, v));
    svg.append(l);
  }
  for (const x of list) {
    const g = document.createElementNS(svgNS, "a");
    g.setAttribute("href", "#/note/" + x.n.id);
    g.setAttribute("class", "lg-node d" + x.d);
    const c = document.createElementNS(svgNS, "circle");
    c.setAttribute("cx", x.x); c.setAttribute("cy", x.y); c.setAttribute("r", x.d === 0 ? 7 : x.d === 1 ? 5 : 3.5);
    const t = document.createElementNS(svgNS, "title");
    t.textContent = noteTitle(x.n);
    g.append(c, t);
    if (x.d < 2 && list.length <= 14) {
      const tx = document.createElementNS(svgNS, "text");
      tx.setAttribute("x", x.x); tx.setAttribute("y", x.y + (x.d === 0 ? 18 : 15));
      tx.textContent = noteTitle(x.n).slice(0, 18);
      g.append(tx);
    }
    svg.append(g);
  }
  return h("details.side-sec", { open: prefs.get("side.graph", true), ontoggle: (e) => prefs.set("side.graph", e.target.open) },
    h("summary", `Local graph (${nodes.size - 1})`), svg);
}

/* ---------------------------------------------------- read-view helpers */
// Click a table header to sort that table (view only; the note text is unchanged).
export function sortableTables(root) {
  root.addEventListener("click", (e) => {
    const th = e.target.closest("table.sortable th");
    if (!th || e.target.closest("a")) return;
    const table = th.closest("table"), tbody = table.tBodies[0];
    if (!tbody) return;
    const col = [...th.parentNode.children].indexOf(th);
    const dir = th.dataset.sort === "asc" ? "desc" : th.dataset.sort === "desc" ? "" : "asc";
    table.querySelectorAll("th").forEach((x) => { delete x.dataset.sort; x.removeAttribute("aria-sort"); });
    if (!tbody._orig) tbody._orig = [...tbody.rows];
    let rows = tbody._orig.slice();
    if (dir) {
      th.dataset.sort = dir;
      th.setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending");
      const val = (r) => (r.cells[col]?.textContent || "").trim();
      rows.sort((a, b) => {
        const x = val(a), y = val(b), nx = parseFloat(x.replace(/[^\d.-]/g, "")), ny = parseFloat(y.replace(/[^\d.-]/g, ""));
        const c = !isNaN(nx) && !isNaN(ny) && /^[\s$€£¥-]*[\d.,]+\s*%?$/.test(x) && /^[\s$€£¥-]*[\d.,]+\s*%?$/.test(y) ? nx - ny : x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
        return dir === "asc" ? c : -c;
      });
    }
    tbody.replaceChildren(...rows);
  });
}
// Notion-style drag handles on top-level blocks in Read view. onMove(fromLine, toLine)
// moves the source lines of one block before another block (or to the end with toLine = -1).
export function blockHandles(root, onMove) {
  if (device.touch) return;
  let dragFrom = null;
  root.addEventListener("mouseover", (e) => {
    const b = e.target.closest(".md.preview > [data-ln]");
    if (!b || b.querySelector(":scope > .blk-handle")) return;
    const handle = h("span.blk-handle", { draggable: "true", title: "Drag to move this block", "aria-hidden": "true", html: ico("drag") });
    handle.addEventListener("dragstart", (ev) => { dragFrom = +b.dataset.ln; ev.dataTransfer.setData("text/x-fn-block", String(dragFrom)); ev.dataTransfer.effectAllowed = "move"; b.classList.add("blk-dragging"); });
    handle.addEventListener("dragend", () => { b.classList.remove("blk-dragging"); dragFrom = null; root.querySelectorAll(".blk-drop-above, .blk-drop-below").forEach((x) => x.classList.remove("blk-drop-above", "blk-drop-below")); });
    b.prepend(handle);
  });
  root.addEventListener("dragover", (e) => {
    if (dragFrom == null) return;
    const b = e.target.closest(".md.preview > [data-ln]");
    if (!b) return;
    e.preventDefault();
    const r = b.getBoundingClientRect();
    root.querySelectorAll(".blk-drop-above, .blk-drop-below").forEach((x) => x.classList.remove("blk-drop-above", "blk-drop-below"));
    b.classList.add(e.clientY < r.top + r.height / 2 ? "blk-drop-above" : "blk-drop-below");
  });
  root.addEventListener("drop", (e) => {
    if (dragFrom == null) return;
    const b = e.target.closest(".md.preview > [data-ln]");
    if (!b) return;
    e.preventDefault();
    const below = b.classList.contains("blk-drop-below");
    const blocks = [...root.querySelectorAll(":scope > [data-ln]")];
    const i = blocks.indexOf(b);
    const to = below ? (blocks[i + 1] ? +blocks[i + 1].dataset.ln : -1) : +b.dataset.ln;
    const from = dragFrom;
    dragFrom = null;
    if (to !== from) onMove(from, to, blocks.map((x) => +x.dataset.ln));
  });
}
/* --------------------------------------------------------- image annotate */
export async function annotateAttachment(attId) {
  const rec = await getFile(attId);
  if (!rec || !rec.type.startsWith("image/")) { toast("Only images can be annotated."); return null; }
  const { openSketch } = await import("./media.js");
  const blob = await openSketch({ background: rec.blob });
  if (!blob) return null;
  return putFile(blob, (rec.name || "image").replace(/\.[^.]+$/, "") + "-annotated.png");
}

/* ----------------------------------------------------------------- export */
const safeName = (s) => (String(s || "note").replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "note");
const resolveWiki = (t) => { const n = findNoteByTitle(t); return n ? { href: "#/note/" + n.id } : null; };
export function exportHtml(note, body, word = false) {
  const doc = htmlDocument(noteTitle(note), body, { word, resolveWiki });
  if (word) downloadBlob(new Blob(["﻿" + doc], { type: "application/msword" }), safeName(noteTitle(note)) + ".doc");
  else downloadBlob(new Blob([doc], { type: "text/html;charset=utf-8" }), safeName(noteTitle(note)) + ".html");
}
