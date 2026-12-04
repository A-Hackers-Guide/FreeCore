// node --test FreeBooks/tests/cite.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { citation, splitAuthors, splitName, titleCase, sentenceCase, citeFields } from "../cite.js";

const D = new Date(2026, 11, 3);
const PP = { title: "Pride and Prejudice", author: "Jane Austen", year: "1813", publisher: "Project Gutenberg", url: "https://www.gutenberg.org/ebooks/1342" };

test("names and author lists", () => {
  assert.deepEqual(splitName("Jane Austen"), { first: "Jane", last: "Austen", suffix: "" });
  assert.deepEqual(splitName("Austen, Jane"), { first: "Jane", last: "Austen", suffix: "" });
  assert.equal(splitName("Ludwig van Beethoven").last, "van Beethoven");
  assert.equal(splitName("Homer").last, "Homer");
  assert.equal(splitName("Twain, Mark (1835-1910)").first, "Mark");
  assert.equal(splitAuthors("Austen, Jane").length, 1);
  assert.equal(splitAuthors("Jane Austen, Mark Twain").length, 2);
  assert.equal(splitAuthors("Terry Pratchett and Neil Gaiman").length, 2);
  assert.equal(splitAuthors("A One; B Two; C Three").length, 3);
  assert.deepEqual(splitAuthors(""), []);
});

test("title and sentence case", () => {
  assert.equal(titleCase("the wind in the willows"), "The Wind in the Willows");
  assert.equal(titleCase("a tale of two cities"), "A Tale of Two Cities");
  assert.equal(sentenceCase("Pride and Prejudice"), "Pride and prejudice");
  assert.equal(sentenceCase("pride and prejudice: a novel"), "Pride and prejudice: A novel");
  assert.match(sentenceCase("Adventures of Sherlock Holmes"), /^Adventures of Sherlock Holmes$/);
});

test("APA 7", () => {
  const c = citation(PP, "apa", { accessed: D });
  assert.equal(c.text, "Austen, J. (1813). Pride and prejudice. Project Gutenberg. https://www.gutenberg.org/ebooks/1342");
  assert.match(c.html, /<i>Pride and prejudice<\/i>/);
  assert.equal(citation({ title: "Good Omens", author: "Terry Pratchett and Neil Gaiman", year: "1990" }, "apa").text.startsWith("Pratchett, T., & Gaiman, N. (1990)."), true);
  assert.match(citation({ title: "Untitled thing" }, "apa").text, /^Untitled thing\. \(n\.d\.\)\./);
});

test("MLA 9", () => {
  assert.equal(citation(PP, "mla", { accessed: D }).text, "Austen, Jane. Pride and Prejudice. Project Gutenberg, 1813, www.gutenberg.org/ebooks/1342. Accessed 3 Dec. 2026.");
  assert.equal(citation({ title: "war and peace", author: "Leo Tolstoy", translator: "Louise Maude and Aylmer Maude" }, "mla").text, "Tolstoy, Leo. War and Peace. Translated by Louise Maude and Aylmer Maude.");
  assert.match(citation({ title: "X", author: "A One; B Two; C Three" }, "mla").text, /^One, A, et al\./);
  assert.match(citation({ title: "X", author: "A One and B Two" }, "mla").text, /^One, A, and B Two\./);
});

test("Chicago 17 and BibTeX", () => {
  assert.equal(citation(PP, "chicago", { accessed: D }).text, "Austen, Jane. Pride and Prejudice. Project Gutenberg, 1813. Accessed December 3, 2026. https://www.gutenberg.org/ebooks/1342.");
  assert.match(citation({ title: "X", author: "A One; B Two; C Three" }, "chicago").text, /^One, A, B Two, and C Three\./);
  const b = citation(PP, "bibtex", { accessed: D }).text;
  assert.match(b, /^@book\{austen1813pride,/);
  assert.match(b, /author = \{Austen, Jane\}/);
  assert.match(b, /urldate = \{2026-12-03\}/);
});

test("fields from a library record", () => {
  const f = citeFields({ title: "Emma", author: "Jane Austen", source: { kind: "gutenberg", url: "https://www.gutenberg.org/ebooks/158" } });
  assert.equal(f.publisher, "Project Gutenberg");
  assert.equal(f.url, "https://www.gutenberg.org/ebooks/158");
  assert.equal(citeFields({ title: "x", source: { kind: "se" }, citeUrl: "https://a" }).url, "https://a");
});
