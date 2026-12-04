// FreeCore <-> FreeMessenger integration (core/messenger.js, sendToMessenger, hub badge).
// Cards and bridge data cross a trust boundary (a URL, a chat message, another
// tab), so every reader must clean them: these tests throw hostile input at it.
//   node --test tools/test-messenger-bridge.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { installFakeDom, fakeIndexedDB } from "./fake-dom.mjs";

const ORIGIN = "https://a-hackers-guide.github.io";
installFakeDom({ url: ORIGIN + "/FreeCore/" });
globalThis.indexedDB = fakeIndexedDB();
const C = (...cps) => String.fromCharCode(...cps);

/* ------------------------------------------------ mocked BroadcastChannel */
const bus = new Map(); // name -> Set(channel)
const posted = [];
class FakeBC {
  constructor(name) { this.name = name; this.onmessage = null; this.closed = false; (bus.get(name) || bus.set(name, new Set()).get(name)).add(this); }
  postMessage(data) {
    if (this.closed) throw new Error("closed");
    posted.push({ name: this.name, data: structuredClone(data) });
    for (const ch of bus.get(this.name)) if (ch !== this) { const d = structuredClone(data); setTimeout(() => { if (!ch.closed && ch.onmessage) ch.onmessage({ data: d }); }, 0); }
  }
  close() { this.closed = true; bus.get(this.name).delete(this); }
}
globalThis.BroadcastChannel = FakeBC;
const opened = [];
globalThis.open = (url, name) => { opened.push({ url, name }); return { closed: false }; };
globalThis.close = () => {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const M = await import("../core/messenger.js");
const suite = await import("../core/suite.js");
const { validateCard, makeCard, cardToText, cardUrl, cardShareUrl, decodeCardParam, encodeCardParam, cleanStatus, CARD_LIMITS } = M;

const good = { v: 1, app: "maps", kind: "place", title: "Big Ben", subtitle: "Westminster, London", route: "#/@51.50073,-0.12463,17?q=Big%20Ben", data: { lat: 51.50073, lon: -0.12463 } };

/* ------------------------------------------------------------- cards */

test("a good card validates to a fresh copy with only known fields", () => {
  const c = validateCard({ ...good, extra: "x", html: "<b>" });
  assert.deepEqual(c, good);
  assert.notEqual(c, good);
  assert.deepEqual(validateCard(JSON.stringify(good)), good, "JSON text is accepted too");
});

test("hostile routes are refused", () => {
  const bad = ["javascript:alert(1)", "#javascript:alert(1)", "#/x\" onmouseover=\"alert(1)", "#//evil.example/x", "https://evil.example/#/x", "/#/x", "#x", "",
    "#/%0ajavascript:alert(1)", "#/%E0%A4%A", "#/a\\b", "#/a%5Cb", "#/ok?u=javascript:alert(1)", "#/ok?u=javascript%3Aalert(1)", "#/ok?u=JaVa%09ScRiPt:alert(1)",
    "#/ok?u=data:text/html,<script>", "#/ok?u=data%3Atext%2Fhtml%2Cx", "#/go?to=https://evil.example", "#/go?to=https%3A%2F%2Fevil.example", " #/ok", "#/ok ", "#/<script>",
    "#/" + "a".repeat(CARD_LIMITS.route), "#/a#b", "#/x?y=" + C(0x202e) + "abc", "#/x%E2%80%AEabc", "#/x%00", "#/blob:https://x", "#/vbscript:x",
    null, 42, ["#/"], { toString: () => "#/" }];
  for (const route of bad) assert.equal(validateCard({ ...good, route }), null, "route accepted: " + JSON.stringify(route));
  for (const route of ["#/", "#/radio/station/abc-123", "#/play/snake?seed=123&beat=4200", "#/@1,2,3z", "#/shared?d=AbC-_9", "#/x?q=caf%C3%A9"])
    assert.ok(validateCard({ ...good, route }), "route refused: " + route);
});

test("only Free app ids, sane kinds and a non-empty title", () => {
  for (const app of ["messenger", "evil", "__proto__", "constructor", "toString", "", 7, null, "MAPS"]) assert.equal(validateCard({ ...good, app }), null, "app " + app);
  for (const kind of ["", "Place", "a b", "<x>", "x".repeat(30), 1, null]) assert.equal(validateCard({ ...good, kind }), null, "kind " + kind);
  for (const title of ["", "   ", C(0x200b, 0x202e), 5, { html: "<img onerror=alert(1)>" }, ["x"]]) assert.equal(validateCard({ ...good, title }), null);
  for (const v of [0, 2, "1", null]) assert.equal(validateCard({ ...good, v }), null);
  for (const x of [null, undefined, 1, "x", "{", [], [good], () => good]) assert.equal(validateCard(x), null);
});

test("text is plain: controls, newlines, direction overrides removed; long text trimmed", () => {
  const c = validateCard({ ...good, title: "Line1\nLine2" + C(0x202e) + "evil" + C(0, 7, 0x2066), subtitle: "x".repeat(500) });
  assert.equal(c.title, "Line1 Line2evil");
  assert.equal(Array.from(c.subtitle).length, CARD_LIMITS.subtitle);
  assert.ok(c.subtitle.endsWith("…"));
  const t = validateCard({ ...good, title: "😀".repeat(400) }).title;
  assert.equal(Array.from(t).length, CARD_LIMITS.title, "trimmed by code point, no broken surrogates");
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t));
});

test("huge input is refused before parsing; data is capped and flat", () => {
  assert.equal(validateCard({ ...good, title: "x".repeat(10000) }), null);
  assert.equal(validateCard("x".repeat(CARD_LIMITS.raw + 1)), null);
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ["k" + i, i]));
  assert.equal(Object.keys(validateCard({ ...good, data: many }).data).length, CARD_LIMITS.dataKeys);
  const c = validateCard({ ...good, data: { ok: "yes", n: 1e400, nan: NaN, obj: { a: 1 }, arr: [1], f: true, z: null, big: 1e30, "bad key": 1, _x: 1 } });
  assert.deepEqual(c.data, { ok: "yes", n: null, nan: null, f: true, z: null, big: 1e15 }, "non-finite numbers arrive as JSON null");
  const cards = [];
  for (let n = 0; n < 200; n++) cards.push(validateCard({ ...good, subtitle: "é".repeat(160), data: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ["k" + i, "€".repeat(200)])) }));
  for (const x of cards) assert.ok(x === null || JSON.stringify(x).length <= CARD_LIMITS.json);
});

test("prototype keys never pollute or survive", () => {
  const raw = `{"v":1,"app":"maps","kind":"place","title":"T","route":"#/","__proto__":{"polluted":1},"constructor":{"prototype":{"p2":1}},
    "data":{"__proto__":{"polluted":2},"constructor":"x","toString":"y","hasOwnProperty":"z","valueOf":1,"ok":1}}`;
  const c = validateCard(raw);
  assert.ok(c);
  assert.equal(({}).polluted, undefined);
  assert.equal(({}).p2, undefined);
  assert.deepEqual(Object.keys(c), ["v", "app", "kind", "title", "route", "data"]);
  assert.deepEqual(c.data, { ok: 1 });
  assert.equal(Object.getPrototypeOf(c), Object.prototype);
  // An inherited (polluted) field doesn't count as the card's own.
  Object.prototype.title = "inherited";
  try { assert.equal(validateCard({ v: 1, app: "maps", kind: "place", route: "#/" }), null); } finally { delete Object.prototype.title; }
});

test("fuzz: whatever comes out obeys the rules", () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const alphabet = ["#", "/", "?", "&", "=", "%", "2", "F", "0", "A", ":", "j", "a", "v", "s", "c", "r", "i", "p", "t", "\\", " ", "\n", "<", ">", "\"", "'", ".", "@", ",",
    "data", "javascript", "http", "//", C(0x202e), C(0), "é", "😀", "__proto__", "%3A", "%2F", "%0A"];
  const str = (max) => Array.from({ length: rnd(max) }, () => alphabet[rnd(alphabet.length)]).join("");
  const apps = [...M.CARD_APPS, "messenger", "x", "__proto__"];
  const RE = /^#\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]*$/;
  let kept = 0;
  for (let i = 0; i < 4000; i++) {
    const card = { v: rnd(10) ? 1 : rnd(3), app: apps[rnd(apps.length)], kind: rnd(5) ? "place" : str(6), title: str(30), route: (rnd(3) ? "#/" : "") + str(40), subtitle: str(20), data: rnd(2) ? { a: str(10), [str(4)]: str(4) } : str(5) };
    const c = validateCard(card);
    if (!c) continue;
    kept++;
    assert.ok(RE.test(c.route) && !c.route.startsWith("#//") && c.route.length <= CARD_LIMITS.route);
    const dec = decodeURIComponent(c.route).toLowerCase().replace(/[\x00-\x20]/g, "");
    assert.ok(!/javascript:|data:|:\/\//.test(dec), c.route);
    assert.ok(M.CARD_APPS.includes(c.app) && c.app !== "messenger");
    assert.ok(!/[\x00-\x1f‪-‮⁦-⁩]/.test(c.title + (c.subtitle || "")));
    assert.ok(JSON.stringify(c).length <= CARD_LIMITS.json);
    const u = new URL(cardUrl(c));
    assert.equal(u.origin, ORIGIN);
    assert.ok(u.pathname.startsWith("/FreeCore/"));
    assert.deepEqual(validateCard(c), c, "validation is idempotent");
  }
  assert.ok(kept > 100, "fuzz produced valid cards too (" + kept + ")");
});

test("makeCard encodes routes and explains mistakes", () => {
  const c = makeCard({ app: "music", kind: "station", title: "Jazz FM", route: "#/radio/station/a b" });
  assert.equal(c.route, "#/radio/station/a%20b");
  assert.throws(() => makeCard({ app: "nope", title: "x" }), /unknown app/);
  assert.throws(() => makeCard({ app: "music", title: "" }), /title/);
  assert.throws(() => makeCard({ app: "music", title: "x", route: "javascript:alert(1)" }), /route/);
});

/* ------------------------------------------- backward-compatible sharing */

test("card text is readable and carries one absolute link", () => {
  const t = cardToText(good);
  assert.equal(t, "Big Ben · Westminster, London\nOpen in FreeMaps: " + ORIGIN + "/FreeCore/FreeMaps/#/@51.50073,-0.12463,17?q=Big%20Ben");
  assert.equal(cardToText({ ...good, route: "javascript:1" }), "");
});

test("share URL: old builds read ?share= text, new builds read &card=", () => {
  const url = cardShareUrl(good, { to: "tok_ABCDEFGH" });
  assert.ok(url.startsWith("/FreeMessenger/?share="));
  const q = new URLSearchParams(url.split("?")[1]);
  assert.equal(q.get("share"), cardToText(good), "an old messenger puts exactly the card text in the composer");
  assert.deepEqual(decodeCardParam(q.get("card")), good);
  assert.equal(q.get("to"), "tok_ABCDEFGH");
  assert.ok(!cardShareUrl(good, { to: "bad token!" }).includes("&to="));
  assert.equal(decodeCardParam("not base64!"), null);
  assert.equal(decodeCardParam(Buffer.from(JSON.stringify({ ...good, route: "javascript:x" })).toString("base64url")), null);
  assert.equal(decodeCardParam("x".repeat(9000)), null);
  const uni = { ...good, title: "Café 😀 ünïcode" };
  assert.deepEqual(decodeCardParam(encodeCardParam(uni)), validateCard(uni));
});

test("sendToMessenger stays backward compatible and accepts a card", async () => {
  opened.length = 0;
  assert.equal(suite.sendToMessenger({ text: "Hello", url: "https://x.example/" }), "/FreeMessenger/?share=" + encodeURIComponent("Hello https://x.example/"));
  assert.equal(opened[0].url, "/FreeMessenger/?share=Hello%20https%3A%2F%2Fx.example%2F");
  assert.equal(opened[0].name, "freemessenger");
  const u1 = await suite.sendToMessenger(good);
  assert.equal(u1, cardShareUrl(good));
  const u2 = await suite.sendToMessenger({ card: good, to: "tok_ABCDEFGH" });
  assert.ok(u2.endsWith("&to=tok_ABCDEFGH"));
  // A broken card with text falls back to the old text share; without text nothing opens.
  const n = opened.length;
  assert.equal(suite.sendToMessenger({ card: { ...good, route: "javascript:x" }, text: "Plain" }), "/FreeMessenger/?share=Plain");
  assert.equal(suite.sendToMessenger({ ...good, route: "javascript:x" }), null);
  assert.equal(opened.length, n + 1);
  assert.equal(await M.shareCard({ ...good, app: "evil" }), null);
});

/* ------------------------------------------------------------ pick mode */

test("pick round trip over BroadcastChannel; hostile and wrong-id messages ignored", async () => {
  opened.length = 0;
  const p = M.requestPick("games", { route: "#/play/snake", open: (u) => { opened.push({ url: u }); return { closed: false }; } });
  const u = new URL(opened[0].url, ORIGIN);
  assert.equal(u.pathname, "/FreeCore/FreeGames/");
  assert.equal(u.searchParams.get("pick"), "1");
  assert.equal(u.searchParams.get("return"), "messenger");
  const id = u.searchParams.get("pid");
  assert.match(id, /^[A-Za-z0-9_-]{16,64}$/);
  assert.equal(u.hash, "#/play/snake");

  // The app's tab: opens with the pick address.
  history.replaceState(null, "", u.pathname + u.search + u.hash);
  assert.equal(M.isPicking(), true);
  assert.equal(location.search, "", "pick parameters removed from the address");
  assert.equal(location.hash, "#/play/snake");
  assert.equal(M.pickMode().id, id);

  // Noise first: other ids, bad cards, junk.
  const bc = new FakeBC("fc-pick");
  let settled = false;
  p.then(() => { settled = true; });
  bc.postMessage({ type: "fc-pick", v: 1, id: "x".repeat(20), card: good });
  bc.postMessage({ type: "fc-pick", v: 1, id, card: { ...good, route: "javascript:alert(1)" } });
  bc.postMessage({ type: "fc-pick", v: 1, id, card: { ...good, app: "messenger" } });
  bc.postMessage("junk"); bc.postMessage(null); bc.postMessage({ type: "fc-pick", v: 2, id, card: good });
  await wait(20);
  assert.equal(settled, false, "nothing hostile settles the pick");
  bc.close();

  const card = { v: 1, app: "games", kind: "challenge", title: "Beat my Snake score", subtitle: "4,200 points", route: "#/play/snake?seed=77&beat=4200", data: { score: 4200 } };
  assert.equal(M.returnCard({ ...card, route: "javascript:x" }), false, "invalid cards are not returned");
  assert.equal(M.returnCard(card), true);
  assert.deepEqual(await p, card);
  assert.equal(M.isPicking(), false, "pick mode ends after returning");
  assert.equal(M.returnCard(card), false, "single use");
});

test("pick: cancel and timeout resolve null; expired pick mode is ignored", async () => {
  let url;
  const p = M.requestPick("notes", { open: (u) => { url = u; return null; } });
  history.replaceState(null, "", url);
  assert.ok(M.isPicking());
  assert.equal(M.cancelPick(), true);
  assert.equal(await p, null);
  assert.equal(await M.requestPick("music", { timeoutMs: 20, open: () => null }), null);
  assert.equal(await M.requestPick("messenger", { open: () => null }), null, "can't pick from the messenger itself");
  sessionStorage.setItem("freecore.pick", JSON.stringify({ id: "a".repeat(20), at: Date.now() - M.PICK_TIMEOUT_MS - 1 }));
  assert.equal(M.isPicking(), false);
  history.replaceState(null, "", "/FreeCore/FreeMaps/?pick=1&return=elsewhere&pid=" + "b".repeat(20) + "#/");
  assert.equal(M.isPicking(), false, "only return=messenger");
  history.replaceState(null, "", "/FreeCore/FreeMaps/?pick=1&return=messenger&pid=short#/");
  assert.equal(M.isPicking(), false, "pid must be long and plain");
  history.replaceState(null, "", "/FreeCore/");
});

/* ------------------------------------------------------- presence bridge */

const evilImg = '<img src=x onerror="alert(1)">';
const hostile = {
  v: 1, at: Date.now(), signedIn: true, unread: 123456789, extra: { html: evilImg }, __proto__x: 1,
  chats: [
    { t: "tok_AAAAAAAA", name: { html: evilImg }, avatar: "javascript:alert(1)" },
    { t: "tok_BBBBBBBB", name: evilImg, avatar: "data:text/html,<script>alert(1)</script>" },
    { t: "tok_CCCCCCCC", name: "Ann" + C(0x202e) + "evil\n", avatar: "data:image/png;base64,iVBORw0KGgo=" },
    { t: "tok_DDDDDDDD", name: "Bob", avatar: "https://evil.example/track.png" },
    { t: "tok_EEEEEEEE", name: "Cy", avatar: "//evil.example/a.png" },
    { t: "tok_FFFFFFFF", name: "Di", avatar: "data:image/svg+xml;base64,PHN2Zz4=" },
    { t: "tok_GGGGGGGG", name: "Ed", avatar: "blob:https://evil.example/123" },
    { t: "tok_HHHHHHHH", name: "Flo", avatar: "/FreeMessenger/icon-192.png" },
    { t: "javascript:alert(1)", name: "Bad token" },
    { t: "tok_IIIIIIII", name: "Gus", avatar: "data:image/png;base64," + "A".repeat(30000) },
    { t: "tok_JJJJJJJJ", name: "x".repeat(500) },
    ...Array.from({ length: 30 }, (_, i) => ({ t: "tok_more" + String(i).padStart(4, "0"), name: "Extra " + i })),
  ],
};

test("cleanStatus: hostile payloads become safe, bounded data", () => {
  const s = cleanStatus(JSON.stringify(hostile));
  assert.equal(s.available, true);
  assert.equal(s.signedIn, true);
  assert.equal(s.unread, 9999);
  assert.equal(s.chats.length, 8);
  assert.deepEqual(Object.keys(s).sort(), ["at", "available", "chats", "signedIn", "unread"]);
  for (const c of s.chats) {
    assert.deepEqual(Object.keys(c).sort(), ["avatar", "name", "token"]);
    assert.equal(typeof c.name, "string");
    assert.ok(c.name.length <= 40 && !/[\n‮]/.test(c.name));
    assert.ok(c.avatar === "" || c.avatar.startsWith("data:image/png;base64,") || c.avatar.startsWith("/FreeMessenger/"), c.avatar);
  }
  assert.ok(!s.chats.some((c) => c.token === "tok_AAAAAAAA"), "a chat whose name isn't text is dropped");
  assert.equal(s.chats[0].name, evilImg, "markup in a name stays plain text (shown with textContent)");
  assert.equal(s.chats[0].avatar, "");
});

test("cleanStatus: off, stale, future, wrong version, junk and unread edge cases", () => {
  const now = Date.now();
  for (const x of [null, "", "{", "[]", 5, { v: 2, at: now, signedIn: true }, { v: 1, off: true, at: now, signedIn: true }, { v: 1, signedIn: true },
    { v: 1, at: now - 31 * 86400e3, signedIn: true }, { v: 1, at: now + 5 * 86400e3, signedIn: true }, "x".repeat(300000)])
    assert.equal(cleanStatus(typeof x === "string" ? x : JSON.stringify(x)).available, false, JSON.stringify(x)?.slice(0, 60));
  const u = (unread, signedIn = true) => cleanStatus({ v: 1, at: now, signedIn, unread }).unread;
  assert.equal(u(-5), 0); assert.equal(u(NaN), 0); assert.equal(u("999"), 0); assert.equal(u(3.9), 3); assert.equal(u(Infinity), 0); assert.equal(u(7, false), 0);
  assert.equal(cleanStatus({ v: 1, at: now, signedIn: "yes", unread: 4 }).signedIn, false);
  assert.equal(cleanStatus({ v: 1, at: now, signedIn: false, chats: [{ t: "tok_AAAAAAAA", name: "A" }] }).chats.length, 0, "no chats while signed out");
  assert.equal(M.unreadLabel(100), "99+"); assert.equal(M.unreadLabel(7), "7");
});

test("safeAvatar only allows images that can't fetch elsewhere or run anything", () => {
  const ok = ["data:image/png;base64,AAAA", "data:image/jpeg;base64,AA==", "/FreeMessenger/a.png", ORIGIN + "/x"].map(M.safeAvatar);
  assert.deepEqual(ok, ["data:image/png;base64,AAAA", "data:image/jpeg;base64,AA==", "/FreeMessenger/a.png", ""]);
  for (const v of ["javascript:alert(1)", "data:image/svg+xml;base64,AAAA", "data:image/png,<svg onload=alert(1)>", "//evil.example/a", "/\\evil.example/a", "https://evil.example/a.png",
    "blob:https://evil.example/1", "data:text/html;base64,AAAA", "/a b", "/a\"onerror=x", 5, null, { src: "/a" }])
    assert.equal(M.safeAvatar(v), "", String(v));
  assert.equal(M.safeAvatar("blob:" + ORIGIN + "/abc-123"), "blob:" + ORIGIN + "/abc-123");
});

test("onMessengerStatus: live updates from the channel and storage, cleaned, and off() stops them", async () => {
  const seen = [];
  const off = M.onMessengerStatus((s) => seen.push(s));
  assert.equal(seen.length, 1);
  const bc = new FakeBC("fc-messenger-bridge");
  bc.postMessage({ type: "status", status: { v: 1, at: Date.now(), signedIn: true, unread: -3 } });
  await wait(10);
  assert.equal(seen.at(-1).signedIn, true);
  assert.equal(seen.at(-1).unread, 0);
  bc.postMessage({ type: "status", status: { v: 1, off: true } });
  await wait(10);
  assert.equal(seen.at(-1).available, false);
  off();
  const n = seen.length;
  bc.postMessage({ type: "status", status: { v: 1, at: Date.now(), signedIn: true, unread: 5 } });
  await wait(10);
  assert.equal(seen.length, n);
  bc.close();
});

/* ------------------------------------------- hub with a hostile bridge */

const scripted = () => document.documentElement.all().filter((el) => el.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*(javascript|vbscript|data:text)/i.test(value)));

test("hub: hostile bridge data renders as text, clamped, with safe links and avatars", async () => {
  localStorage.setItem("fc-messenger-bridge", JSON.stringify(hostile));
  await import("../hub.js");
  await wait(120);
  assert.deepEqual(scripted().map((el) => el.outerHTML.slice(0, 120)), []);
  const badge = document.body.querySelector("span.msg-unread");
  assert.ok(badge && !badge.hidden, "unread badge on the FreeMessenger tile");
  assert.equal(badge.textContent, "99+");
  const card = document.body.querySelector("section.messenger-card");
  assert.ok(card, "Messages card on Today");
  assert.match(card.textContent, /9,999 unread messages/);
  assert.ok(card.textContent.includes(evilImg), "the name is shown as text");
  for (const img of document.body.querySelectorAll("img")) {
    const src = img.getAttribute("src") || "";
    assert.ok(src.startsWith("data:image/") || src.startsWith("/") || src.startsWith("blob:" + ORIGIN + "/") || /^icon/.test(src) || src.startsWith("../") , "img src " + src.slice(0, 60));
    assert.ok(!src.startsWith("//") && !/^https?:/.test(src));
  }
  for (const a of card.querySelectorAll("a")) {
    const href = a.getAttribute("href");
    assert.ok(href.startsWith("/FreeMessenger/"), href);
  }
  assert.ok(card.querySelectorAll("a").some((a) => a.getAttribute("href") === "/FreeMessenger/?action=new" && /Message someone/.test(a.textContent)));
  assert.ok(card.querySelectorAll("a.msg-chat").every((a) => /^\/FreeMessenger\/\?to=tok_[A-Za-z0-9_-]+$/.test(a.getAttribute("href"))));
});

test("hub: signed out or bridge off shows no badge and no Messages card", async () => {
  const bc = new FakeBC("fc-messenger-bridge");
  const st = { v: 1, at: Date.now(), signedIn: false, unread: 50 };
  localStorage.setItem("fc-messenger-bridge", JSON.stringify(st)); // the messenger writes the key and posts the same status
  bc.postMessage({ type: "status", status: st });
  await wait(150);
  assert.equal(document.body.querySelector("span.msg-unread").hidden, true);
  const card = document.body.querySelector("section.messenger-card");
  assert.ok(!card || card.textContent === "", "card emptied");
  bc.close();
});

/* ------------------------------------------- FreeCore never reads messenger data */

test("core and the hub never touch FreeMessenger's own storage (fm.*)", () => {
  const files = readdirSync(new URL("../core/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => "core/" + f).concat(["hub.js", "launcher.js"]);
  for (const f of files) {
    const src = readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.ok(!/["'`]fm\.|fm\.pendingShare|"fm"\s*\+/.test(src), f + " mentions fm.* storage");
    assert.ok(!/indexedDB\.open\(\s*["'`]fm/.test(src), f + " opens a messenger database");
  }
});
