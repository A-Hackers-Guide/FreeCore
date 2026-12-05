// First-run tour stacking: the tour card must sit above every FreePhotos
// surface (the library header's tool row sits right where the card's text
// goes on phones), on its own composited layer, with its highlight ring under
// the card.
//   node --test tests/tour.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const css = (f) => readFileSync(dir + f, "utf8");
const sheets = readdirSync(dir).filter((f) => f.endsWith(".css"));
const html = css("index.html");

test("tour rules live in a stylesheet FreePhotos loads after core.css", () => {
  const order = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  const at = order.indexOf("more.css");
  assert.ok(at > order.indexOf("../core/core.css") && at >= 0, order.join(", "));
  assert.match(css("more.css"), /\.fc-tour-layer \{[^}]*z-index: 2147483000;[^}]*isolation: isolate;[^}]*transform: translateZ\(0\)/);
  assert.match(css("more.css"), /\.fc-tour \{[^}]*z-index: 1;[^}]*will-change: transform;[^}]*background: var\(--panel\)/);
  assert.match(css("more.css"), /\.fc-tour-ring \{[^}]*z-index: 0;/);
});

test("nothing in FreePhotos is stacked above the tour layer", () => {
  const tour = 2147483000;
  const others = [];
  for (const f of sheets) {
    for (const m of css(f).matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      if (/fc-tour/.test(m[1])) continue;
      const z = /z-index:\s*(\d+)/.exec(m[2]);
      if (z) others.push([+z[1], f + " " + m[1].trim().slice(0, 60)]);
    }
  }
  const top = others.sort((a, b) => b[0] - a[0])[0];
  assert.ok(top[0] < tour, `${top[1]} has z-index ${top[0]}`);
});
