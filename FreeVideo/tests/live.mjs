// Live checks against the real Internet Archive and NASA APIs, using the app's
// own source modules. Run: node tests/live.mjs   (needs internet)
// For each shelf it searches, opens the top items, picks the quality the app
// would play and range-requests the first KB to confirm a playable video URL.
import * as archive from "../sources/archive.js";
import * as nasa from "../sources/nasa.js";
import { chooseQuality } from "../state.js";
import { parseSubtitles } from "../subs.js";

let fails = 0;
const ok = (c, msg) => { console.log((c ? "  ok   " : "  FAIL ") + msg); if (!c) fails++; };

async function probe(url) {
  const r = await fetch(url, { headers: { Range: "bytes=0-1023" }, redirect: "follow" });
  const type = r.headers.get("content-type") || "";
  await r.body?.cancel();
  return { status: r.status, type, range: r.headers.get("content-range") || "" };
}

console.log("Internet Archive");
for (const col of archive.COLLECTIONS) {
  const res = await archive.search({ collection: col.id, rows: 3 });
  ok(res.items.length > 0, `${col.id}: ${res.total} items, first “${res.items[0]?.title}”`);
  for (const card of res.items.slice(0, 2)) {
    try {
      const { item, episodes } = await archive.getItem(card.id);
      if (!episodes.length) { ok(false, `  ${card.id}: no playable file`); continue; }
      const ep = episodes[0];
      const q = ep.qualities[chooseQuality(ep.qualities, {})];
      const p = await probe(q.url);
      ok((p.status === 206 || p.status === 200) && /^video\//.test(p.type), `  ${card.id} [${episodes.length} ep] ${q.label}: ${p.status} ${p.type} ${p.range}`);
    } catch (e) { ok(false, `  ${card.id}: ${e.message}`); }
  }
}

console.log("Archive search + subtitles via /cors/");
const s = await archive.search({ q: "his girl friday", rows: 5 });
ok(s.items.some((i) => i.id === "his_girl_friday"), "search finds his_girl_friday");
const hgf = await archive.getItem("his_girl_friday");
const sub = hgf.episodes[0].subs[0];
ok(!!sub, "his_girl_friday has a subtitle track: " + (sub && sub.label));
if (sub) {
  const r = await fetch(sub.url, { headers: { Origin: "http://localhost:8420" } });
  const text = await r.text();
  ok(r.status === 200 && !!r.headers.get("access-control-allow-origin"), `subtitle ${r.status}, ACAO=${r.headers.get("access-control-allow-origin")}`);
  const cues = parseSubtitles(text, sub.name);
  ok(cues.length > 100, `parsed ${cues.length} cues, first at ${cues[0]?.start}s: “${cues[0]?.text.slice(0, 40)}”`);
}
const tv = await archive.getItem("theloneranger_201705");
ok(tv.episodes.length > 10, `Lone Ranger: ${tv.episodes.length} episodes, first “${tv.episodes[0].title}”`);

console.log("NASA");
for (const t of nasa.TOPICS) {
  const res = await nasa.search({ q: t.q, pageSize: 3 });
  ok(res.items.length > 0, `${t.id}: ${res.total} hits, first “${res.items[0]?.title}”`);
}
const first = (await nasa.search({ q: "artemis", pageSize: 3 })).items;
for (const c of first) {
  const { episodes } = await nasa.getItem(c.id);
  const ep = episodes[0];
  const q = ep.qualities[chooseQuality(ep.qualities, {})];
  const low = ep.qualities[chooseQuality(ep.qualities, { dataSaver: true })];
  const p = await probe(q.url);
  ok((p.status === 206 || p.status === 200) && /^video\//.test(p.type), `  ${c.id}: ${ep.qualities.map((x) => x.tag).join("/")} -> ${q.tag} ${p.status} ${p.type} ${p.range}; data saver -> ${low.tag}; captions ${ep.subs.length}`);
}

console.log(fails ? `\n${fails} FAILED` : "\nall live checks passed");
process.exitCode = fails ? 1 : 0;
