// PeerTube fallback to the public instance index: instance list parsing, per-instance
// search URLs and results, merging and de-duplicating, and the fail-soft search().
// Fixture JSON only; fetch is stubbed. Run: node --test FreeVideo/tests/peertube-instances.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as pt from "../sources/peertube.js";

const inst = (host, o = {}) => ({ host, totalLocalVideos: 100, health: 100, isNSFW: false, defaultNSFWPolicy: "do_not_list", ...o });
const vid = (o = {}) => ({ uuid: "11111111-aaaa-bbbb-cccc-000000000001", shortUUID: "abc", name: "Nature walk", duration: 120, publishedAt: "2024-05-01T00:00:00Z", nsfw: false, isLive: false,
  licence: { id: 2, label: "CC BY-SA" }, tags: ["nature"], account: { host: "a.example" }, channel: { displayName: "Chan" }, thumbnailUrl: "https://a.example/t.jpg", ...o });

test("index URL asks for the biggest instances", () => {
  const u = new URL(pt.buildInstancesURL({ count: 9 }));
  assert.equal(u.origin + u.pathname, "https://instances.joinpeertube.org/api/v1/instances");
  assert.equal(u.searchParams.get("count"), "9");
  assert.equal(u.searchParams.get("sort"), "-totalLocalVideos");
});
test("instances: adult, unhealthy, empty and malformed ones are skipped; biggest first", () => {
  const hosts = pt.parseInstances({ data: [inst("small.example", { totalLocalVideos: 5 }), inst("big.example", { totalLocalVideos: 900 }), inst("adult.example", { isNSFW: true }), inst("open.example", { defaultNSFWPolicy: "display" }),
    inst("sick.example", { health: 10 }), inst("empty.example", { totalLocalVideos: 0 }), inst("not a host"), inst("javascript:x"), null, inst("Mixed.Example", { totalLocalVideos: 50 })] });
  assert.deepEqual(hosts, ["big.example", "mixed.example", "small.example"]);
  assert.deepEqual(pt.parseInstances({ data: [inst("a.example"), inst("b.example")] }, { max: 1 }).length, 1);
  assert.deepEqual(pt.parseInstances(null), []);
});
test("instance search URL: local, safe-for-work, free licences only", () => {
  const u = new URL(pt.buildInstanceSearchURL("a.example", { q: "nature", start: 24, count: 12, categories: [15] }));
  assert.equal(u.origin + u.pathname, "https://a.example/api/v1/search/videos");
  assert.equal(u.searchParams.get("search"), "nature");
  assert.equal(u.searchParams.get("nsfw"), "false");
  assert.equal(u.searchParams.get("searchTarget"), "local");
  assert.equal(u.searchParams.get("start"), "24");
  assert.deepEqual(u.searchParams.getAll("licenceOneOf"), ["1", "2", "3", "4", "5", "6", "7"]);
  assert.deepEqual(u.searchParams.getAll("categoryOneOf"), ["15"]);
});
test("instance results get the instance as host, and non-free, nsfw and live videos are dropped", () => {
  const json = { total: 4, data: [vid({ account: {} }), vid({ uuid: "2", licence: { id: 0, label: "Unknown" } }), vid({ uuid: "3", nsfw: true }), vid({ uuid: "4", isLive: true })] };
  const r = pt.parseInstanceSearch(json, "a.example");
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].id, "a.example:11111111-aaaa-bbbb-cccc-000000000001");
  assert.equal(r.items[0].sub, "Chan · a.example");
  assert.equal(r.total, 4);
});
test("Clean mode: swear words in titles are masked, adult-tagged videos hidden", () => {
  const r = pt.parseSearch({ data: [vid({ name: "holy shit" }), vid({ uuid: "5", tags: ["adult"] })] });
  assert.deepEqual(r.items.map((c) => c.title), ["holy s***"]);
});
test("merging: the same video or title and year appears once; instances are interleaved", () => {
  const a = pt.parseInstanceSearch({ total: 2, data: [vid({ uuid: "u1", name: "One" }), vid({ uuid: "u2", name: "Shared" })] }, "a.example");
  const b = pt.parseInstanceSearch({ total: 2, data: [vid({ uuid: "u3", name: "Shared" }), vid({ uuid: "u4", name: "Four" })] }, "b.example");
  const m = pt.mergeResults([a, b]);
  assert.deepEqual(m.items.map((c) => c.title), ["One", "Shared", "Four"]);
  assert.equal(m.total, 4);
});

function stubFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    for (const [pat, fn] of routes) if (String(url).includes(pat)) { const r = await fn(url); if (r instanceof Error) throw r; return new Response(JSON.stringify(r), { status: 200 }); }
    return new Response("{}", { status: 404 });
  };
  return calls;
}
test("search(): SepiaSearch down -> the instances answer, merged; one dead instance is ignored", async () => {
  const calls = stubFetch([
    ["sepiasearch.org", () => new TypeError("down")],
    ["instances.joinpeertube.org", () => ({ data: [inst("a.example", { totalLocalVideos: 9 }), inst("b.example", { totalLocalVideos: 8 })] })],
    ["a.example/api", () => ({ total: 1, data: [vid({ uuid: "ua1", name: "Alpha" })] })],
    ["b.example/api", () => new TypeError("dead instance")],
  ]);
  const r = await pt.search({ q: "alpha", count: 5 });
  assert.deepEqual(r.items.map((c) => c.title), ["Alpha"]);
  assert.ok(calls.some((u) => u.includes("a.example/api/v1/search/videos")));
});
test("search(): Sepia answers -> no instance is contacted", async () => {
  const calls = stubFetch([["sepiasearch.org", () => ({ total: 1, data: [vid({ name: "From Sepia" })] })]]);
  const r = await pt.search({ q: "x" });
  assert.deepEqual(r.items.map((c) => c.title), ["From Sepia"]);
  assert.equal(calls.length, 1);
});
test("search(): everything down -> the original error, not a hang", async () => {
  stubFetch([["sepiasearch.org", () => new TypeError("down")], ["instances.joinpeertube.org", () => new TypeError("down too")]]);
  await assert.rejects(() => pt.search({ q: "x" }));
});
