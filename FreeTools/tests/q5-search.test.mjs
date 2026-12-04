import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TOOLS, CATS, byId, OLD_IDS, searchTools } from "../registry.js";
const here = new URL("..", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, here), "utf8");

test("registry: unique ids, valid categories, complete entries", () => {
  const ids = new Set();
  for (const t of TOOLS) {
    assert.ok(!ids.has(t.id), "duplicate id " + t.id); ids.add(t.id);
    assert.ok(CATS.some((c) => c.id === t.cat), t.id + " has unknown category " + t.cat);
    for (const k of ["name", "desc", "keywords", "how", "glyph"]) assert.ok(String(t[k] || "").trim(), `${t.id}.${k} is empty`);
    assert.match(t.id, /^[a-z0-9]+$/);
  }
  for (const [o, n] of Object.entries(OLD_IDS)) { assert.equal(byId[o], byId[n]); assert.ok(!TOOLS.some((t) => t.id === o)); }
});
test("registry: every tool's module exports a function with its id", () => {
  const src = {};
  for (const t of TOOLS) {
    src[t.mod] ??= read(`tools/${t.mod}.js`);
    assert.match(src[t.mod], new RegExp("export (async )?function " + t.id + "\\(|export const " + t.id + " |export \\{ \\w+ as " + t.id + " \\}"), `${t.id} missing in tools/${t.mod}.js`);
  }
});
test("service worker caches every module, lib and stylesheet", () => {
  const sw = read("sw.js");
  for (const dir of ["tools", "lib", "styles"]) for (const f of fs.readdirSync(new URL(dir + "/", here))) if (/\.(js|css)$/.test(f)) assert.ok(sw.includes(`"${dir}/${f}"`), `sw.js shell is missing ${dir}/${f}`);
  for (const f of ["index.html", "app.js", "registry.js", "ui.js", "style.css"]) assert.ok(sw.includes(`"${f}"`), f);
  for (const m of read("index.html").matchAll(/href="(styles\/[^"]+)"/g)) assert.ok(sw.includes(`"${m[1]}"`), m[1]);
});
test("no other products' brand names in tool names, descriptions or how-tos", () => {
  const brands = /\b(Scrabble|Splitwise|Pomodoro|CyberChef|Instagram|Twitter|Netlify|Vercel|Excel|Photoshop|Chrome|Safari|Firefox|Edge|Windows|Android|iPhone|Apple|Google|Microsoft|Spotify|WhatsApp|Facebook|TikTok|YouTube|Wordle|Sudoku|hadolint|quicktype)\b/;
  for (const t of TOOLS) for (const k of ["name", "desc", "how"]) assert.doesNotMatch(t[k], brands, `${t.id}.${k}`);
});
test("search finds the right tool for everyday words", () => {
  const Q = {
  "mortgage": "loan", "emi": "loan", "bmi": "health", "calories": "calburn", "kcal": "calburn", "timezone": "tzconvert", "time zone": "tzconvert",
  "pdf merge": "pdf", "merge pdf": "pdf", "combine pdf": "pdf", "split pdf": "pdf", "jpg to pdf": "img2pdf", "png to jpg": "image", "heic": "image", "resize image": "image", "shrink photo": "imgcompress",
  "md5": "hash", "sha256": "hash", "base64": "encode", "url encode": "encode", "uuid": "uuid", "guid": "uuid", "password": "password", "2fa": "totp", "authenticator": "totp",
  "word count": "counter", "character count": "counter", "uppercase": "case", "lowercase": "case", "compare text": "diff", "dummy text": "lorem",
  "stopwatch": "stopwatch", "egg timer": "timers", "kitchen timer": "timers", "alarm clock": "alarm", "days until": "countdown", "how old": "age", "birthday": "age",
  "tape measure": "ruler", "torch": "flashlight", "spirit level": "level", "bubble level": "level", "decibel meter": "soundmeter", "guitar tuner": "tuner", "mic test": "camtest", "webcam": "camtest",
  "speed test": "network", "internet speed": "network", "screen dead pixel": "screentest", "dead pixel": "screentest", "qr": "qr", "barcode scanner": "scan",
  "celsius": "units", "fahrenheit": "units", "kg to lbs": "units", "miles to km": "units", "cups to grams": "cooking", "oven temperature": "cooking", "exchange rate": "currency", "dollars to euros": "currency",
  "vat": "vat", "sales tax": "vat", "tip": "tip", "split bill": "tip", "percentage": "percent", "average": "stats", "standard deviation": "stats", "square root": "calculator",
  "fractions": "fraction", "binary": "base", "hexadecimal": "base", "dice": "random", "coin flip": "random", "roman": "roman", "prime": "primes", "quadratic": "solver", "equation": "solver",
  "zip": "zip", "unzip": "zip", "extract zip": "zip", "remove exif": "exif", "gps from photo": "exif", "checksum": "filehash", "spreadsheet": "csv", "excel": "csv",
  "srt": "subtitles", "gif": "vid2gif", "make gif": "vid2gif", "meme": "meme", "blur face": "redact", "favicon": "favicon", "ascii art": "ascii", "watermark": "watermark", "crop image": "imgedit", "rotate photo": "imgedit", "collage": "collage",
  "salary": "salary", "hourly wage": "salary", "budget": "budget", "inflation": "inflation", "retirement": "retirement", "pension": "retirement", "loan payoff": "debt", "credit card payoff": "debt", "due date": "pregnancy", "ovulation": "pregnancy",
  "fuel cost": "fuel", "mpg": "fuel", "gas mileage": "fuel", "gpa": "gpa", "paint": "homecalc", "tiles": "homecalc", "electricity bill": "electricity", "kwh cost": "electricity", "running pace": "pace", "marathon": "pace",
  "shoe size": "sizes", "ring size": "sizes", "split expenses": "groupsplit", "who owes": "groupsplit", "habit": "habits", "todo": "eisenhower", "packing list": "checklists",
  "json": "json", "yaml": "yaml", "regex": "regex", "regular expression": "regex", "cron": "cron", "crontab": "cron", "epoch": "timestamp", "unix time": "timestamp", "colour picker": "color", "color picker": "color", "hex to rgb": "color", "contrast": "color",
  "gradient": "gradient", "sql": "sqlfmt", "minify": "minify", "beautify js": "minify", "jwt": "jwt", "subnet": "subnet", "cidr": "subnet", "ip calculator": "subnet", "user agent": "useragent", "http status": "httpref", "404": "httpref",
  "periodic table": "periodic", "element": "periodic", "physics": "physics", "ohms law": "electronics", "resistor": "electronics", "ph": "ph", "punnett": "punnett", "truth table": "logic",
  "times tables": "timestables", "multiplication": "timestables", "flash cards": "flashcards", "learn clock": "telltime", "long division": "longdiv",
  "morse": "morse", "braille": "braille", "anagram": "anagram", "rhymes": "rhyme", "syllables": "haiku", "word game": "wordfinder", "cipher": "ciphers", "caesar": "ciphers",
  "text to speech": "speak", "read aloud": "speak", "speech to text": "dictation", "voice typing": "dictation", "white noise": "noise", "rain sounds": "noise", "record audio": "recorder", "voice memo": "recorder",
  "typing test": "typing", "wpm": "typing", "keyboard test": "keyboard", "controller test": "gamepad", "joystick": "gamepad", "pixels per inch": "ppi", "screen size": "ppi", "compass": "compass", "location": "gps", "coordinates": "gps",
  "tone generator": "tonegen", "frequency": "tonegen", "hearing test": "hearing", "left right speaker": "speakertest", "metronome": "metronome", "bpm": "metronome", "chess": "chessclock", "tabata": "hiit", "workout timer": "hiit",
  "focus timer": "pomodoro", "pomodoro": "pomodoro", "study timer": "pomodoro", "sunrise": "sun", "sunset": "sun", "week number": "calendar", "business days": "datecalc", "working days": "datecalc", "days between": "datecalc",
  "word frequency": "wordfreq", "remove duplicates": "lines", "sort lines": "lines", "remove line breaks": "textclean", "html to markdown": "htmlmd", "emoji": "unicode", "fancy font": "fancytext",
  "teleprompter": "teleprompter", "meeting cost": "meetingcost", "paint app": "sketch", "pixel art": "pixelart", "avatar": "avatar",
  "hex editor": "hexview", "file type": "filetype", "duplicate files": "dupes", "disk usage": "foldersize", "pdf to text": "pdftext", "pdf password": "pdfinfo", "sign pdf": "pdfsign", "compress pdf": "pdfcompress", "page numbers": "pdfstamp",
  "fill form": "pdfform", "bracket": "tournament", "round robin": "tournament", "random teams": "team", "score keeper": "scoreboard", "counter clicker": "tally", "mental math": "mathquiz",
  "bits": "base", "bytes": "units", "download time": "dltime", "interest": "interest", "compound": "interest", "roi": "roi", "cagr": "roi", "markup": "margin", "break even": "margin",
  "true apr": "loancompare", "compare loans": "loancompare", "heat index": "feelslike", "wind chill": "feelslike", "dew point": "feelslike", "add to calendar": "ics", "ics": "ics", "jsonpath": "jsonpath", "password strength": "pwcheck", "dpi": "printsize", "print size": "printsize", "bitrate": "bitrate", "video size": "bitrate", "weighted average": "weightedavg", "percent error": "weightedavg", "travel time": "speeddist", "speed distance time": "speeddist", "speed reading": "speedread",
  "rent or buy": "rentbuy", "tire size": "tyres", "co2": "carbon", "calorie": "nutrition", "macros": "nutrition", "heart rate": "hrzones", "sleep": "sleep", "bedtime": "sleep",
  };
  const bad = [];
  for (const [q, want] of Object.entries(Q)) { const r = searchTools(q).slice(0, 3).map((t) => t.id); if (!r.includes(want)) bad.push(`"${q}" → ${r.join(", ")} (want ${want})`); }
  assert.deepEqual(bad, []);
});
test("search: typos, soft words, synonyms, empty and junk queries", () => {
  assert.equal(searchTools("pasword")[0].id, "password");
  assert.equal(searchTools("stopwach")[0].id, "stopwatch");
  assert.equal(searchTools("bmi calculator")[0].id, "health");
  assert.ok(searchTools("colour picker").slice(0, 2).some((t) => t.id === "color"));
  assert.ok(searchTools("tire").some((t) => t.id === "tyres"));
  assert.equal(searchTools("").length, TOOLS.length);
  assert.equal(searchTools("   ").length, TOOLS.length);
  assert.deepEqual(searchTools("xyzzyqq"), []);
  assert.doesNotThrow(() => searchTools("(*+?[\\"));
  assert.doesNotThrow(() => searchTools("a".repeat(5000)));
});
