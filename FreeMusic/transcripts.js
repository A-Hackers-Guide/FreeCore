// Podcast transcripts (Podcasting 2.0 <podcast:transcript>): shown in a
// searchable sheet that follows playback; tap a line to jump there. Only
// works when the podcast's host lets browsers read the file (CORS); if not,
// the sheet links to it instead.
import { h, icon, clear, dialog, fmt } from "../core/core.js";
import * as P from "./player.js";
import { onWhile } from "./store.js";
import { parseTranscript } from "./formats.js";
import { readTextCapped, MAX_TRANSCRIPT_BYTES } from "./safety.js";
import { emptyState } from "./ui.js";

const cache = new Map();
async function load(tr) {
  if (cache.has(tr.url)) return cache.get(tr.url);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(tr.url, { signal: ctl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const segs = parseTranscript(await readTextCapped(r, MAX_TRANSCRIPT_BYTES), tr.type || r.headers.get("content-type") || tr.url);
    cache.set(tr.url, segs);
    return segs;
  } finally { clearTimeout(timer); }
}

export function transcriptSheet(t = P.player.current) {
  if (!t || !t.transcript) return;
  const list = h("div.transcript", { role: "list" });
  const search = h("input.input", { type: "search", placeholder: "Search the transcript", "aria-label": "Search the transcript" });
  const body = h("div.stack.transcript-sheet", h("label.search", { html: icon("search") }, search), list);
  let rows = [], segs = [];
  const playingThis = () => P.player.current && P.player.current.id === t.id;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    rows = segs.map((s) => {
      if (q && !s.text.toLowerCase().includes(q) && !String(s.speaker).toLowerCase().includes(q)) return null;
      const timed = isFinite(s.t);
      return h("button.tr-line", { type: "button", role: "listitem", disabled: !timed, dataset: { t: timed ? String(s.t) : "" },
        onclick: () => { if (!timed) return; if (!playingThis()) P.setQueue([t], 0, { keepOrder: true, at: s.t }); else P.seek(s.t); } },
        timed ? h("span.tr-time", fmt.time(s.t)) : null, s.speaker ? h("strong.tr-who", s.speaker + " ") : null, h("span", s.text));
    }).filter(Boolean);
    clear(list).append(...(rows.length ? rows : [h("p.muted.small", q ? "No lines match." : "This transcript is empty.")]));
  };
  const follow = (tm) => {
    if (!playingThis() || search.value) return;
    let cur = null;
    for (const r of rows) { const v = parseFloat(r.dataset.t); if (isFinite(v) && v <= tm.time + 0.3) cur = r; else if (isFinite(v)) break; }
    rows.forEach((r) => r.classList.toggle("on", r === cur));
    if (cur && !list.matches(":hover")) list.scrollTo({ top: Math.max(0, cur.offsetTop - list.clientHeight / 3), behavior: document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth" });
  };
  search.addEventListener("input", draw);
  list.append(h("div.loading", h("div.spinner"), h("p.muted.small", "Loading the transcript…")));
  load(t.transcript).then((s) => { segs = s; draw(); onWhile(list, "time", follow); follow(P.times()); }).catch(() => {
    clear(list).append(emptyState("subtitles", "Couldn't open the transcript", "This podcast's host doesn't let browsers read it here.",
      h("a.btn", { href: t.transcript.url, target: "_blank", rel: "noopener noreferrer" }, "Open it in a new tab")));
  });
  dialog({ title: "Transcript · " + t.title, body, wide: true });
}
