// More text diagrams, rendered on this device to SVG. Pure (no DOM).
// Mermaid-like subsets inside ```mermaid (or ```sequence / ```gantt / ```pie):
//
//   sequenceDiagram                gantt                               pie title Pets
//     participant A as Alice         title Launch                        "Dogs" : 386
//     actor B as Bob                 section Design                      "Cats" : 85
//     autonumber                     Research :done, a1, 2026-01-05, 5d
//     A->>B: Hello                   Mockups  :active, a2, after a1, 1w
//     B-->>A: Hi!                    Review   :milestone, after a2, 0d
//     A-)B: async  · A-xB: lost      section Build
//     Note right of A: thinking      Code     :crit, 2026-01-20, 2026-02-03
//     loop Every day … end           Ship     :after a2 a1, 3d
//     alt ok … else not ok … end
//
// renderDiagram(lang, text) picks the right one (falls back to flowcharts).
import { renderFlow } from "./diagram.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const textW = (s, cw = 7) => String(s).length * cw;
const lines = (text) => String(text || "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/%%.*$/, "").trim()).filter(Boolean);
const SVG = (w, h, label, body, cls) => `<svg class="${cls}" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" width="${Math.ceil(w)}" height="${Math.ceil(h)}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

// Which kind of diagram a block holds.
export function diagramKind(lang, text) {
  const l = String(lang || "").toLowerCase();
  if (l === "sequence" || l === "gantt" || l === "pie") return l;
  const first = lines(text)[0] || "";
  if (/^sequenceDiagram\b/i.test(first)) return "sequence";
  if (/^gantt\b/i.test(first)) return "gantt";
  if (/^pie\b/i.test(first)) return "pie";
  return "flow";
}
export function renderDiagram(lang, text) {
  const k = diagramKind(lang, text);
  try {
    if (k === "sequence") return renderSequence(text);
    if (k === "gantt") return renderGantt(text);
    if (k === "pie") return renderPie(text);
  } catch (e) {
    return `<p class="diagram-error">Couldn't draw this ${k} diagram: ${esc(e.message)}</p>`;
  }
  return renderFlow(text);
}

/* ------------------------------------------------------------- sequence */
const MSG_RE = /^([^\s:>-]+?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-]?)([^\s:]+?)\s*:\s*(.*)$/;
// → { participants: [{ id, label, actor }], items: [...], autonumber }
export function parseSequence(text) {
  const parts = new Map();
  const items = [];
  let autonumber = false;
  const add = (id, label, actor = false) => {
    id = id.trim();
    if (!parts.has(id)) parts.set(id, { id, label: label || id, actor });
    else if (label) Object.assign(parts.get(id), { label, actor: actor || parts.get(id).actor });
    return id;
  };
  for (const raw of lines(text)) {
    let m;
    if (/^sequenceDiagram\b/i.test(raw)) continue;
    if (/^autonumber\b/i.test(raw)) { autonumber = true; continue; }
    if ((m = /^(participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/i.exec(raw))) { add(m[2], m[3] && m[3].trim(), m[1].toLowerCase() === "actor"); continue; }
    if ((m = /^note\s+(left of|right of|over)\s+([^:]+?)\s*:\s*(.*)$/i.exec(raw))) {
      const over = m[2].split(",").map((s) => add(s));
      items.push({ kind: "note", pos: m[1].toLowerCase().split(" ")[0], over, text: m[3] });
      continue;
    }
    if ((m = /^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/i.exec(raw))) { items.push({ kind: "block", type: m[1].toLowerCase(), label: m[2] }); continue; }
    if ((m = /^(else|and|option)\b\s*(.*)$/i.exec(raw))) { items.push({ kind: "else", label: m[2] }); continue; }
    if (/^end$/i.test(raw)) { items.push({ kind: "end" }); continue; }
    if (/^(activate|deactivate|title)\b/i.test(raw)) continue;
    if ((m = MSG_RE.exec(raw))) {
      const [, a, op, , b, msg] = m;
      const from = add(a), to = add(b);
      items.push({ kind: "msg", from, to, text: msg, dashed: op.startsWith("--"), arrow: /x$/.test(op) ? "cross" : /\)$/.test(op) ? "async" : />>$/.test(op) ? "filled" : "open" });
    }
  }
  return { participants: [...parts.values()], items, autonumber };
}
export function renderSequence(text) {
  const g = parseSequence(text);
  if (!g.participants.length) return `<p class="diagram-error">Empty sequence diagram. Add lines like “Alice->>Bob: Hello”.</p>`;
  if (g.participants.length > 40 || g.items.length > 400) return `<p class="diagram-error">Sequence diagram too large.</p>`;
  const PAD = 20, HEAD = 36, ROW = 38;
  const colW = Math.max(110, ...g.participants.map((p) => textW(p.label) + 30));
  // wider columns when messages are long
  const longest = Math.max(0, ...g.items.filter((i) => i.kind === "msg" && i.from !== i.to).map((i) => textW(i.text, 6.6) + 30));
  const gap = Math.max(colW, Math.min(360, longest));
  const x = new Map(g.participants.map((p, i) => [p.id, PAD + colW / 2 + i * gap]));
  const W = PAD * 2 + colW + (g.participants.length - 1) * gap + 60;
  let y = PAD + HEAD + 16, body = "", n = 0;
  const stack = [];
  const minX = PAD - 6, maxX = W - PAD - 54;
  for (const it of g.items) {
    if (it.kind === "msg") {
      const x1 = x.get(it.from), x2 = x.get(it.to);
      const label = (g.autonumber ? `${++n}. ` : "") + it.text;
      const cls = `sq-msg${it.dashed ? " dashed" : ""}`;
      const mk = it.arrow === "filled" ? ' marker-end="url(#sq-fill)"' : it.arrow === "open" ? "" : it.arrow === "async" ? ' marker-end="url(#sq-open)"' : "";
      if (x1 === x2) {
        body += `<path class="${cls}" d="M${x1} ${y} h36 v16 h-36"${mk}/><text class="sq-label" x="${x1 + 42}" y="${y + 4}" text-anchor="start">${esc(label)}</text>`;
        y += ROW + 10;
      } else {
        body += `<path class="${cls}" d="M${x1} ${y} L${x2 + (x2 > x1 ? -2 : 2)} ${y}"${mk}/>`;
        if (it.arrow === "cross") body += `<path class="sq-cross" d="M${x2 - 5} ${y - 5} l10 10 M${x2 + 5} ${y - 5} l-10 10"/>`;
        body += `<text class="sq-label" x="${(x1 + x2) / 2}" y="${y - 7}">${esc(label)}</text>`;
        y += ROW;
      }
    } else if (it.kind === "note") {
      const xs = it.over.map((id) => x.get(id));
      const w = Math.max(textW(it.text, 6.6) + 20, it.pos === "over" && xs.length > 1 ? Math.max(...xs) - Math.min(...xs) + 60 : 0);
      const left = it.pos === "left" ? Math.min(...xs) - w - 12 : it.pos === "right" ? Math.max(...xs) + 12 : (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2;
      body += `<g class="sq-note"><rect x="${left}" y="${y - 14}" width="${w}" height="26" rx="3"/><text x="${left + w / 2}" y="${y + 4}">${esc(it.text)}</text></g>`;
      y += ROW;
    } else if (it.kind === "block") {
      stack.push({ ...it, top: y - 10, splits: [] });
      y += 22;
    } else if (it.kind === "else" && stack.length) {
      stack[stack.length - 1].splits.push({ y: y - 6, label: it.label });
      y += 22;
    } else if (it.kind === "end" && stack.length) {
      const b = stack.pop();
      const depth = stack.length * 6;
      const l = minX + depth, r = maxX - depth;
      let s = `<g class="sq-block"><rect x="${l}" y="${b.top}" width="${r - l}" height="${y - b.top}" rx="4"/>`;
      const tag = b.type;
      s += `<path class="sq-tag" d="M${l} ${b.top} h${textW(tag, 6.6) + 14} v12 l-6 6 h${-(textW(tag, 6.6) + 8)} z"/><text class="sq-tagt" x="${l + 6}" y="${b.top + 13}" text-anchor="start">${esc(tag)}</text>`;
      if (b.label) s += `<text class="sq-blabel" x="${l + textW(tag, 6.6) + 22}" y="${b.top + 13}" text-anchor="start">[${esc(b.label)}]</text>`;
      for (const sp of b.splits) s += `<path class="sq-split" d="M${l} ${sp.y} H${r}"/>` + (sp.label ? `<text class="sq-blabel" x="${l + 8}" y="${sp.y + 13}" text-anchor="start">[${esc(sp.label)}]</text>` : "");
      body = s + "</g>" + body;
      y += 12;
    }
  }
  const H = y + HEAD + PAD;
  let heads = "", life = "";
  for (const p of g.participants) {
    const cx = x.get(p.id);
    life += `<path class="sq-life" d="M${cx} ${PAD + HEAD} V${y + 4}"/>`;
    for (const top of [PAD, y + 4]) {
      heads += p.actor
        ? `<g class="sq-actor"><circle cx="${cx}" cy="${top + 7}" r="6"/><path d="M${cx} ${top + 13} v10 m-9 -6 h18 m-9 6 l-7 9 m7 -9 l7 9"/><text x="${cx}" y="${top + HEAD + 8}">${esc(p.label)}</text></g>`
        : `<g class="sq-head"><rect x="${cx - colW / 2 + 6}" y="${top}" width="${colW - 12}" height="${HEAD - 4}" rx="5"/><text x="${cx}" y="${top + HEAD / 2 + 2}">${esc(p.label)}</text></g>`;
    }
  }
  const defs = `<defs><marker id="sq-fill" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" class="fl-head"/></marker>` +
    `<marker id="sq-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10" class="sq-openhead"/></marker></defs>`;
  return SVG(W, H + (g.participants.some((p) => p.actor) ? 12 : 0), `Sequence diagram with ${g.participants.length} participants`, defs + life + body + heads, "flow seq");
}

/* ----------------------------------------------------------------- gantt */
const DAY = 864e5;
const isoDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim()); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; };
const fromDay = (d) => new Date(d * DAY).toISOString().slice(0, 10);
const durDays = (s) => { const m = /^(\d+(?:\.\d+)?)\s*(d|w|h|m)?$/i.exec(String(s).trim()); if (!m) return null; const v = +m[1], u = (m[2] || "d").toLowerCase(); return u === "w" ? v * 7 : u === "h" ? v / 24 : u === "m" ? v * 30 : v; };
// → { title, sections: [name], tasks: [{ name, section, id, start, end (day numbers, end exclusive), done, active, crit, milestone }], errors }
export function parseGantt(text) {
  const out = { title: "", sections: [], tasks: [], errors: [] };
  const byId = new Map();
  let section = "", prevEnd = null;
  for (const raw of lines(text)) {
    let m;
    if (/^gantt\b/i.test(raw) || /^(dateFormat|axisFormat|excludes|todayMarker|tickInterval|weekday)\b/i.test(raw)) continue;
    if ((m = /^title\s+(.*)$/i.exec(raw))) { out.title = m[1]; continue; }
    if ((m = /^section\s+(.*)$/i.exec(raw))) { section = m[1]; out.sections.push(section); continue; }
    const c = raw.indexOf(":");
    if (c < 0) continue;
    const name = raw.slice(0, c).trim();
    const toks = raw.slice(c + 1).split(",").map((s) => s.trim()).filter(Boolean);
    const t = { name, section, id: null, start: null, end: null, done: false, active: false, crit: false, milestone: false };
    while (toks.length && /^(done|active|crit|milestone)$/i.test(toks[0])) t[toks.shift().toLowerCase()] = true;
    if (toks.length >= 2 && isoDay(toks[0]) == null && !/^after\s/i.test(toks[0]) && durDays(toks[0]) == null) t.id = toks.shift();
    else if (toks.length === 3) t.id = toks.shift();
    let startTok = null, endTok = null;
    if (toks.length >= 2) [startTok, endTok] = toks; else if (toks.length === 1) endTok = toks[0];
    if (startTok) {
      if ((m = /^after\s+(.+)$/i.exec(startTok))) {
        const ends = m[1].split(/\s+/).map((id) => byId.get(id)?.end).filter((v) => v != null);
        t.start = ends.length ? Math.max(...ends) : prevEnd;
        if (!ends.length) out.errors.push(`“${name}”: unknown task ${m[1]}`);
      } else t.start = isoDay(startTok);
    } else t.start = prevEnd;
    if (t.start == null) { out.errors.push(`“${name}”: needs a start date (YYYY-MM-DD)`); continue; }
    const asDate = endTok != null ? isoDay(endTok) : null;
    const dur = endTok != null ? durDays(endTok) : null;
    t.end = asDate != null ? asDate + 1 : dur != null ? t.start + dur : t.start + 1;
    if (t.milestone) t.end = t.start;
    if (t.end < t.start) t.end = t.start;
    out.tasks.push(t);
    if (t.id) byId.set(t.id, t);
    prevEnd = t.end;
  }
  return out;
}
// Tick marks for a span of days: ~6-12 ticks at day / week / month steps.
export function ganttTicks(from, to) {
  const span = Math.max(1, to - from);
  const out = [];
  if (span <= 21) for (let d = Math.floor(from); d <= to; d++) out.push(d);
  else if (span <= 120) { let d = Math.floor(from); const dow = new Date(d * DAY).getUTCDay(); d += (8 - dow) % 7; for (; d <= to; d += 7) out.push(d); }
  else {
    const s = new Date(from * DAY); let y = s.getUTCFullYear(), mo = s.getUTCMonth() + 1;
    const step = span > 900 ? 6 : span > 400 ? 3 : 1;
    for (; ; mo += step) { const d = Date.UTC(y + Math.floor((mo) / 12), mo % 12, 1) / DAY; if (d > to) break; if (d >= from) out.push(d); }
  }
  return out;
}
export function renderGantt(text, { today = null } = {}) {
  const g = parseGantt(text);
  if (!g.tasks.length) return `<p class="diagram-error">Empty Gantt chart. Add lines like “Design :2026-01-05, 5d”.${g.errors.length ? " " + esc(g.errors[0]) : ""}</p>`;
  if (g.tasks.length > 300) return `<p class="diagram-error">Gantt chart too large (max 300 tasks).</p>`;
  return ganttSVG(g.tasks.map((t) => ({ ...t, group: t.section })), { title: g.title, today });
}
// Shared with the Projects page: rows [{ name, start, end, group?, done, active, crit, milestone }] (day numbers).
export function ganttSVG(rows, { title = "", today = null, pxPerDay = null, labelW = null } = {}) {
  const from = Math.min(...rows.map((t) => t.start)), to = Math.max(...rows.map((t) => Math.max(t.end, t.start + 1)));
  const span = Math.max(1, to - from);
  const LW = labelW ?? Math.min(240, Math.max(110, ...rows.map((t) => textW(t.name, 6.8) + 24)));
  const ppd = pxPerDay ?? Math.max(4, Math.min(40, 760 / span));
  const ROW = 26, TOP = (title ? 30 : 8) + 24;
  const groups = [];
  rows.forEach((t) => { if (t.group && !groups.includes(t.group)) groups.push(t.group); });
  let y = TOP, body = "", labels = "", lastGroup = null;
  const X = (d) => LW + (d - from) * ppd;
  for (const t of rows) {
    if (t.group && t.group !== lastGroup) { labels += `<text class="gt-section" x="6" y="${y + 15}">${esc(t.group)}</text>`; body += `<path class="gt-sep" d="M0 ${y} H${X(to) + 10}"/>`; y += 22; lastGroup = t.group; }
    labels += `<text class="gt-name" x="14" y="${y + 17}">${esc(t.name.length > 34 ? t.name.slice(0, 33) + "…" : t.name)}</text>`;
    const cls = "gt-bar" + (t.done ? " done" : "") + (t.active ? " active" : "") + (t.crit ? " crit" : "");
    const tip = `${t.name}: ${fromDay(t.start)}${t.milestone ? "" : " → " + fromDay(Math.max(t.start, t.end - 1))}`;
    if (t.milestone) { const cx = X(t.start), cy = y + 13; body += `<path class="gt-ms${t.done ? " done" : ""}" d="M${cx} ${cy - 8} l8 8 l-8 8 l-8 -8 z"><title>${esc(tip)}</title></path>`; }
    else body += `<rect class="${cls}" x="${X(t.start).toFixed(1)}" y="${y + 5}" width="${Math.max(3, (t.end - t.start) * ppd).toFixed(1)}" height="${ROW - 10}" rx="4"><title>${esc(tip)}</title></rect>`;
    if (t.pct != null && !t.milestone) body += `<rect class="gt-pct" x="${X(t.start).toFixed(1)}" y="${y + ROW - 8}" width="${Math.max(0, (t.end - t.start) * ppd * Math.min(1, t.pct)).toFixed(1)}" height="3"/>`;
    y += ROW;
  }
  let axis = "";
  for (const d of ganttTicks(from, to)) {
    const tx = X(d);
    const dt = new Date(d * DAY);
    const lab = span > 120 ? dt.toLocaleDateString("en", { month: "short", year: "2-digit", timeZone: "UTC" }) : dt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
    axis += `<path class="gt-grid" d="M${tx.toFixed(1)} ${TOP - 6} V${y}"/><text class="gt-tick" x="${tx.toFixed(1)}" y="${TOP - 10}">${esc(lab)}</text>`;
  }
  const td = today != null ? (typeof today === "string" ? isoDay(today) : today) : null;
  if (td != null && td >= from && td <= to) axis += `<path class="gt-today" d="M${X(td).toFixed(1)} ${TOP - 6} V${y}"/>`;
  const W = X(to) + 16, H = y + 8;
  const head = title ? `<text class="gt-title" x="${W / 2}" y="20">${esc(title)}</text>` : "";
  return SVG(W, H, (title || "Gantt chart") + `, ${rows.length} rows`, head + axis + body + labels, "flow gantt");
}

/* ------------------------------------------------------------------- pie */
export const PIE_COLORS = ["#e08a00", "#2f6fed", "#1f9d6b", "#d63031", "#7a4dff", "#00a3a3", "#e0405e", "#6c7a89", "#b8860b", "#3d9970"];
export function parsePie(text) {
  const out = { title: "", slices: [] };
  for (const raw of lines(text)) {
    let m;
    if ((m = /^pie\b(?:\s+showData)?(?:\s+title\s+(.*))?$/i.exec(raw))) { if (m[1]) out.title = m[1]; continue; }
    if ((m = /^title\s+(.*)$/i.exec(raw))) { out.title = m[1]; continue; }
    if ((m = /^"([^"]*)"\s*:\s*(-?\d+(?:\.\d+)?)\s*$/.exec(raw)) || (m = /^([^:]+?)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/.exec(raw))) {
      const v = +m[2];
      if (v > 0) out.slices.push({ label: m[1].trim(), value: v });
    }
  }
  return out;
}
export function renderPie(text) {
  const g = parsePie(text);
  const total = g.slices.reduce((a, s) => a + s.value, 0);
  if (!total) return `<p class="diagram-error">Empty pie chart. Add lines like “"Dogs" : 386”.</p>`;
  const R = 110, cx = 130, top = g.title ? 34 : 10, cy = top + R + 10;
  let a = -Math.PI / 2, body = "";
  g.slices.forEach((s, i) => {
    const frac = s.value / total, a2 = a + frac * Math.PI * 2;
    const col = PIE_COLORS[i % PIE_COLORS.length];
    const pct = (frac * 100).toFixed(frac < 0.1 ? 1 : 0) + "%";
    if (frac >= 0.9999) body += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${col}" class="pie-slice"><title>${esc(s.label)}: ${s.value} (${pct})</title></circle>`;
    else {
      const p = (ang) => `${(cx + R * Math.cos(ang)).toFixed(2)} ${(cy + R * Math.sin(ang)).toFixed(2)}`;
      body += `<path class="pie-slice" fill="${col}" d="M${cx} ${cy} L${p(a)} A${R} ${R} 0 ${frac > 0.5 ? 1 : 0} 1 ${p(a2)} Z"><title>${esc(s.label)}: ${s.value} (${pct})</title></path>`;
    }
    if (frac > 0.06) { const m = (a + a2) / 2; body += `<text class="pie-pct" x="${(cx + R * 0.62 * Math.cos(m)).toFixed(1)}" y="${(cy + R * 0.62 * Math.sin(m) + 4).toFixed(1)}">${pct}</text>`; }
    a = a2;
  });
  let legend = "";
  g.slices.forEach((s, i) => {
    const ly = top + 14 + i * 22;
    legend += `<rect x="${cx + R + 30}" y="${ly - 10}" width="12" height="12" rx="2" fill="${PIE_COLORS[i % PIE_COLORS.length]}"/><text class="pie-legend" x="${cx + R + 50}" y="${ly}">${esc(s.label)} · ${s.value}</text>`;
  });
  const W = cx + R + 50 + Math.max(...g.slices.map((s) => textW(`${s.label} · ${s.value}`, 7))) + 16;
  const H = Math.max(cy + R + 12, top + 14 + g.slices.length * 22);
  const head = g.title ? `<text class="gt-title" x="${W / 2}" y="20">${esc(g.title)}</text>` : "";
  return SVG(W, H, (g.title || "Pie chart") + `, ${g.slices.length} slices`, head + body + legend, "flow pie");
}
