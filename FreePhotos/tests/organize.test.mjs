// Sorting, bulk rename patterns, ratings and the album HTML file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sortItems, isDateSort, renderName, clampRating, nextRating, starText, escapeHtml, albumHtml } from "../organize.js";

const items = [
  { id: "a", name: "IMG_10.jpg", taken: 3000, added: 1, size: 50, rating: 2 },
  { id: "b", name: "IMG_9.jpg", taken: 1000, added: 3, size: 500, rating: 5 },
  { id: "c", name: "beach.png", taken: 2000, added: 2, size: 5, flag: "pick", rating: 2 },
];

test("sortItems by each key, without mutating the input", () => {
  const ids = (k) => sortItems(items, k).map((i) => i.id).join("");
  assert.equal(ids("taken-desc"), "acb");
  assert.equal(ids("taken-asc"), "bca");
  assert.equal(ids("added-desc"), "bca");
  assert.equal(ids("name"), "cba"); // numeric-aware: IMG_9 before IMG_10
  assert.equal(ids("size-desc"), "bac");
  assert.equal(ids("rating-desc"), "bca"); // ties: pick first
  assert.equal(items[0].id, "a");
  assert.ok(isDateSort("taken-asc") && !isDateSort("name"));
});

test("renderName tokens, padding, start number, extension and sanitising", () => {
  const it = { name: "IMG_0001.JPG", taken: new Date(2024, 4, 7, 9, 5, 3).getTime(), camera: "Pixel 8", w: 4000, h: 3000 };
  assert.equal(renderName("{date} {n:3}", it, 0), "2024-05-07 001.JPG");
  assert.equal(renderName("Trip-{n:2:10}", it, 4), "Trip-14.JPG");
  assert.equal(renderName("{name}_{w}x{h}", it), "IMG_0001_4000x3000.JPG");
  assert.equal(renderName("{year}/{month}:{day}", it), "2024_05_07.JPG");
  assert.equal(renderName("{camera} {time}.{ext}", it), "Pixel 8 09-05-03.JPG");
  assert.equal(renderName("", it), "IMG_0001.JPG");
  assert.equal(renderName("...", { name: "x.png", taken: 0 }), "x.png");
});

test("ratings: clamp and toggle-off", () => {
  assert.equal(clampRating(7), 5); assert.equal(clampRating(-1), 0); assert.equal(clampRating("3"), 3);
  assert.equal(nextRating(0, 4), 4); assert.equal(nextRating(4, 4), 0); assert.equal(nextRating(2, 5), 5);
  assert.equal(starText(3), "★★★☆☆"); assert.equal(starText(0), "");
});

test("albumHtml escapes text, embeds only data: images and has a strict CSP", () => {
  const html = albumHtml('Trip <script>alert(1)</script>', [{ src: "data:image/jpeg;base64,AAAA", w: 10, h: 8, caption: 'a "b" & <c>' }]);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("Trip &lt;script&gt;"));
  assert.ok(html.includes("a &quot;b&quot; &amp; &lt;c&gt;"));
  assert.ok(html.includes("default-src 'none'; img-src data:"));
  assert.ok(!/https?:\/\//.test(html.replace(/http-equiv/g, "")));
  assert.equal(escapeHtml("<&>"), "&lt;&amp;&gt;");
});
