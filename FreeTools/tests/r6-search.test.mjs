import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { searchTools, byId } from "../registry.js";

const NEW = ["regexexplain", "idinspect", "specificity", "htmljsx", "csvsql", "cssgrid", "svgpath", "checkdigit", "secretsanta", "bingo", "dice", "cashcount", "wordsearch", "mdprint", "invoice", "resume", "mailmerge", "bgremove", "spritesheet", "screenrec", "bpm", "piano"];

test("round 6 tools are registered", () => { for (const id of NEW) assert.ok(byId[id], id); });
test("search finds the round 6 tools by everyday words", () => {
  const Q = {
    "explain regex": "regexexplain", "what does this regex mean": "regexexplain", "ulid": "idinspect", "decode uuid": "idinspect", "objectid": "idinspect", "snowflake id": "idinspect",
    "css specificity": "specificity", "selector weight": "specificity", "html to jsx": "htmljsx", "classname": "htmljsx", "csv to sql": "csvsql", "insert statements": "csvsql", "sql to csv": "csvsql",
    "css grid": "cssgrid", "grid template areas": "cssgrid", "svg path": "svgpath", "path d attribute": "svgpath", "isbn": "checkdigit", "iban": "checkdigit", "luhn": "checkdigit", "ean check digit": "checkdigit",
    "secret santa": "secretsanta", "draw names": "secretsanta", "gift exchange": "secretsanta", "bingo": "bingo", "bingo caller": "bingo", "d20": "dice", "dice roller": "dice", "4d6": "dice",
    "count cash": "cashcount", "till": "cashcount", "word search": "wordsearch", "wordsearch puzzle": "wordsearch", "markdown to pdf": "mdprint", "print markdown": "mdprint",
    "invoice": "invoice", "receipt maker": "invoice", "quote": "invoice", "resume": "resume", "cv": "resume", "mail merge": "mailmerge", "remove background": "bgremove", "transparent png": "bgremove",
    "sprite sheet": "spritesheet", "tileset": "spritesheet", "screen recorder": "screenrec", "record screen": "screenrec", "song tempo": "bpm", "beats per minute": "bpm", "piano": "piano", "chord finder": "piano", "identify chord": "piano",
    "resumee": "resume", "invoce": "invoice",
  };
  const bad = [];
  for (const [q, want] of Object.entries(Q)) { const r = searchTools(q).slice(0, 3).map((t) => t.id); if (!r.includes(want)) bad.push(`"${q}" → ${r.join(", ")} (want ${want})`); }
  assert.deepEqual(bad, []);
});
test("round 6 UI text names no other products", () => {
  const brands = /\b(Scrabble|Splitwise|Pomodoro|CyberChef|Instagram|Twitter|Discord|MongoDB|MySQL|Postgres|PostgreSQL|SQL Server|React|Netlify|Vercel|Excel|Photoshop|Chrome|Safari|Firefox|Edge|Windows|Android|iPhone|Apple|Google|Microsoft|Spotify|WhatsApp|Facebook|TikTok|YouTube|Wordle|Sudoku|Canva|Figma)\b/;
  for (const f of ["tools/r6dev.js", "tools/r6life.js", "tools/r6docs.js", "tools/r6media.js", "lib/r6dev.js", "lib/r6life.js", "lib/r6docs.js", "lib/r6media.js"]) {
    const src = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    const m = src.match(brands);
    assert.equal(m, null, `${f} mentions ${m && m[0]}`);
  }
});
test("round 6 code makes no network calls", () => {
  for (const f of ["tools/r6dev.js", "tools/r6life.js", "tools/r6docs.js", "tools/r6media.js", "lib/r6dev.js", "lib/r6life.js", "lib/r6docs.js", "lib/r6media.js"]) {
    const src = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/, f);
  }
});
