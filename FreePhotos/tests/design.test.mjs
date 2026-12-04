// Design tool maths: sizes, hit-testing, snapping, layers, history, templates. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SIZES, TEMPLATES, parseSize, fitSize, exportDims, filterCss, rotatePoint, boxCorners, aabb, hitBox, hitTest, handleAt,
  normAngle, snapAngle, snapTargets, snapMove, coverRect, panDelta, gradientLine, withDefaults, layerName, moveLayerBy,
  scaleLayer, moveIndex, duplicateLayer, makeHistory, blankDesign, normalizeDesign, emptySlots, usedItemIds, usedAssetIds,
  fillSlots, instantiateTemplate, resizeDesign, designForFile, parseDesignFile, gridRects, slug, sizeName,
} from "../designmath.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("standard sizes", () => {
  const ids = new Set(SIZES.map((s) => s.id));
  assert.equal(ids.size, SIZES.length);
  assert.ok(SIZES.length >= 15);
  assert.deepEqual(SIZES.find((s) => s.id === "story"), { id: "story", name: "Story / Reel", w: 1080, h: 1920 });
  assert.equal(sizeName(1280, 720), "YouTube thumbnail");
  assert.equal(sizeName(123, 456), "Custom");
});

test("parse sizes", () => {
  assert.deepEqual(parseSize("1080x1350"), { w: 1080, h: 1350 });
  assert.deepEqual(parseSize(" 1920 × 1080 "), { w: 1920, h: 1080 });
  assert.deepEqual(parseSize("800,600"), { w: 800, h: 600 });
  assert.equal(parseSize("10x10"), null);
  assert.equal(parseSize("99999x100"), null);
  assert.equal(parseSize("big"), null);
  assert.equal(parseSize(""), null);
});

test("fit and export sizes", () => {
  const f = fitSize(1080, 1920, 500, 500);
  near(f.h, 500); near(f.w, 281.25); near(f.scale, 500 / 1920);
  assert.deepEqual(fitSize(100, 50, 400, 400, { upscale: false }), { w: 100, h: 50, scale: 1 });
  assert.equal(fitSize(0, 10, 10, 10).w, 0);
  assert.deepEqual(exportDims(1080, 1080, 2), { w: 2160, h: 2160, clamped: false });
  assert.deepEqual(exportDims(1080, 1350, 0.5), { w: 540, h: 675, clamped: false });
  const big = exportDims(2480, 3508, 2, { maxPixels: 20e6 });
  assert.ok(big.clamped && big.w * big.h <= 20e6);
  near(big.w / big.h, 2480 / 3508, 0.002);
  assert.ok(exportDims(12000, 100, 2).w <= 16384);
});

test("filters", () => {
  assert.equal(filterCss("none"), "none");
  assert.equal(filterCss("bw"), "grayscale(1) contrast(1.05)");
  assert.equal(filterCss("blur", 20, 1000), "blur(20.00px)");
  assert.equal(filterCss("blur", 20, 500), "blur(10.00px)");   // relative to the short side
  assert.equal(filterCss("nope"), "none");
});

test("rotated boxes: corners, bounds, hit-testing", () => {
  const [x, y] = rotatePoint(1, 0, 90); near(x, 0); near(y, 1);
  const b = { cx: 100, cy: 100, w: 100, h: 20, rot: 90 };
  const a = aabb(b);
  near(a.x0, 90); near(a.x1, 110); near(a.y0, 50); near(a.y1, 150);
  assert.equal(boxCorners({ cx: 0, cy: 0, w: 2, h: 2, rot: 0 })[2].join(), "1,1");
  assert.ok(hitBox(b, 100, 60));        // inside the rotated (vertical) bar
  assert.ok(!hitBox(b, 140, 100));      // would be inside if it weren't rotated
  assert.ok(hitBox(b, 140, 100, { min: 0, pad: 41 }));
  assert.ok(hitBox({ cx: 0, cy: 0, w: 2, h: 2, rot: 0 }, 8, 0, { min: 20 }));
  const boxes = [{ cx: 50, cy: 50, w: 100, h: 100, rot: 0 }, null, { cx: 60, cy: 60, w: 20, h: 20, rot: 45 }];
  assert.equal(hitTest(boxes, 60, 60), 2);      // topmost wins
  assert.equal(hitTest(boxes, 10, 10), 0);
  assert.equal(hitTest(boxes, 500, 500), -1);
});

test("selection handles", () => {
  const b = { cx: 100, cy: 100, w: 100, h: 60, rot: 0 };
  assert.equal(handleAt(b, 150, 130, { size: 8 }), "se");
  assert.equal(handleAt(b, 50, 70, { size: 8 }), "nw");
  assert.equal(handleAt(b, 100, 70 - 28, { size: 8, rotOffset: 28 }), "rotate");
  assert.equal(handleAt(b, 100, 42, { size: 8, rotOffset: 28, rotate: false }), null);
  assert.equal(handleAt(b, 100, 100), null);
  const r = { ...b, rot: 180 };                 // rotated: the "se" handle is now at the top left
  assert.equal(handleAt(r, 50, 70, { size: 8 }), "se");
});

test("angles", () => {
  assert.equal(normAngle(190), -170);
  assert.equal(normAngle(-190), 170);
  assert.equal(normAngle(540), 180);
  assert.equal(snapAngle(43), 45);
  assert.equal(snapAngle(30), 30);
  assert.equal(snapAngle(-2), 0);
  assert.equal(snapAngle(22, 15, 7.5), 15);
  assert.equal(snapAngle(178, 90, 4), 180);
});

test("snapping to the canvas and other layers", () => {
  const t = snapTargets(1000, 800, [{ cx: 200, cy: 200, w: 100, h: 100, rot: 0 }]);
  assert.ok(t.xs.includes(500) && t.xs.includes(150) && t.ys.includes(400));
  // a 100-wide box centred at 503 snaps its centre to 500
  let s = snapMove({ cx: 503, cy: 300, w: 100, h: 50, rot: 0 }, t, 6);
  assert.equal(s.dx, -3); assert.deepEqual(s.gx, [500]);
  // left edge 4px from the canvas edge
  s = snapMove({ cx: 54, cy: 600, w: 100, h: 50, rot: 0 }, t, 6);
  assert.equal(s.dx, -4); assert.deepEqual(s.gx, [0]);
  // bottom edge to the other box's top (150)
  s = snapMove({ cx: 700, cy: 127, w: 40, h: 40, rot: 0 }, t, 6);
  assert.equal(s.dy, 3); assert.deepEqual(s.gy, [150]);
  // nothing near
  s = snapMove({ cx: 333, cy: 611, w: 10, h: 10, rot: 0 }, t, 6);
  assert.deepEqual(s, { dx: 0, dy: 0, gx: [], gy: [] });
});

test("cover crop with zoom and pan", () => {
  // 2000×1000 photo into a square frame: crops the sides
  let r = coverRect(2000, 1000, 500, 500);
  assert.deepEqual(r, { sx: 500, sy: 0, sw: 1000, sh: 1000 });
  r = coverRect(2000, 1000, 500, 500, 1, 0, 0);
  assert.equal(r.sx, 0);
  r = coverRect(2000, 1000, 500, 500, 2, 0.5, 0.5);
  assert.deepEqual(r, { sx: 750, sy: 250, sw: 500, sh: 500 });
  // dragging the content right by 100 dst px moves the window left
  const d = panDelta(2000, 1000, 500, 500, 1, 100, 0);
  near(d.dox, -0.2); assert.equal(d.doy, 0);   // 100px = 200 src px of 1000 px slack
});

test("gradient line follows CSS angles", () => {
  const g = gradientLine(180, 200, 100);
  near(g.x0, 100); near(g.y0, 0); near(g.x1, 100); near(g.y1, 100);
  const h = gradientLine(90, 200, 100);
  near(h.x0, 0); near(h.x1, 200); near(h.y0, 50);
});

test("layers: defaults, names, move, scale, duplicate", () => {
  const t = withDefaults({ type: "text", text: "Hello\nworld" });
  assert.ok(t.id && t.opacity === 1 && t.blend === "normal" && t.font === "sans");
  assert.equal(layerName(t), "Hello");
  assert.equal(layerName(withDefaults({ type: "image" })), "Empty photo frame");
  assert.equal(layerName({ type: "sticker", svg: "heart" }), "Sticker: Heart");
  assert.equal(layerName({ type: "shape", shape: "arrow" }), "Arrow");
  assert.equal(layerName({ type: "text", text: "x", name: "Title" }), "Title");

  const s = { type: "shape", x1: 0.1, y1: 0.1, x2: 0.3, y2: 0.2 };
  moveLayerBy(s, { ...s }, 0.1, 0.2);
  near(s.x1, 0.2); near(s.y2, 0.4);
  const i = withDefaults({ type: "image", x: 0.5, y: 0.5, w: 0.4, h: 0.2 });
  moveLayerBy(i, { ...i }, 5, 0);
  assert.equal(i.x, 1.5);                                  // clamped, never lost off-canvas
  scaleLayer(i, { ...i }, 2); near(i.w, 0.8); near(i.h, 0.4);
  scaleLayer(i, { ...i }, 100); assert.ok(i.w <= 4 && Math.abs(i.w / i.h - 2) < 1e-9);
  const tx = { type: "text", size: 0.1 };
  scaleLayer(tx, { ...tx }, 0.5); near(tx.size, 0.05);
  scaleLayer(tx, { ...tx }, NaN); near(tx.size, 0.05);
  const sh = { type: "shape", x1: 0.4, y1: 0.4, x2: 0.6, y2: 0.6 };
  scaleLayer(sh, { ...sh }, 2); near(sh.x1, 0.3); near(sh.x2, 0.7);

  const c = duplicateLayer({ ...t, locked: true });
  assert.notEqual(c.id, t.id); assert.equal(c.locked, undefined); near(c.x, t.x + 0.03);
  assert.deepEqual(moveIndex(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveIndex(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(moveIndex(["a", "b"], 1, 9), ["a", "b"]);
  assert.deepEqual(moveIndex(["a", "b"], 5, 0), ["a", "b"]);
});

test("history: undo, redo, branch, limit", () => {
  const hst = makeHistory(3);
  hst.reset("a");
  assert.equal(hst.canUndo, false);
  assert.equal(hst.push("a"), false);           // duplicate of current
  hst.push("b"); hst.push("c");
  assert.equal(hst.undo(), "b");
  assert.equal(hst.undo(), "a");
  assert.equal(hst.undo(), null);
  assert.equal(hst.redo(), "b");
  hst.push("x");                                 // drops "c"
  assert.equal(hst.redo(), null);
  assert.equal(hst.current(), "x");
  hst.push("y"); hst.push("z");
  assert.equal(hst.size, 3);                     // oldest dropped
  assert.equal(hst.undo(), "y"); assert.equal(hst.undo(), "x"); assert.equal(hst.undo(), null);
});

test("designs are validated", () => {
  const d = blankDesign(1080, 1350);
  assert.equal(d.w, 1080); assert.equal(d.layers.length, 0); assert.equal(d.bg.type, "solid");
  assert.throws(() => normalizeDesign(null));
  assert.throws(() => normalizeDesign({ w: 0, h: 100 }));
  const n = normalizeDesign({
    w: 500.4, h: 99999, bg: { type: "plaid", c1: "javascript:alert(1)" }, frame: { type: "film", size: 9 },
    layers: [
      { type: "text", text: 42, x: 9, size: -1, align: "justify", color: "url(x)" },
      { type: "image", src: { kind: "http", id: "x" }, w: 0, blend: "nope", filter: "sepia", opacity: 3 },
      { type: "image", src: { kind: "item", id: "abc", name: "a.jpg" } },
      { type: "script" }, null,
      { type: "sticker" },
      { type: "shape", shape: "star", id: "same" }, { type: "shape", id: "same" },
    ],
  });
  assert.equal(n.w, 500); assert.equal(n.h, 12000);
  assert.equal(n.bg.type, "solid"); assert.equal(n.bg.c1, "#ffffff");
  assert.equal(n.frame.type, "film"); assert.equal(n.frame.size, 0.2);
  assert.equal(n.layers.length, 6);
  const [t, i1, i2, st, s1, s2] = n.layers;
  assert.equal(t.text, "Text"); assert.equal(t.x, 1.5); assert.equal(t.size, 0.005); assert.equal(t.align, "center"); assert.equal(t.color, "#ffffff");
  assert.equal(i1.src, null); assert.equal(i1.w, 0.005); assert.equal(i1.blend, "normal"); assert.equal(i1.filter, "sepia"); assert.equal(i1.opacity, 1);
  assert.deepEqual(i2.src, { kind: "item", id: "abc", name: "a.jpg" });
  assert.equal(st.svg, "star");
  assert.equal(s1.shape, "rect");
  assert.notEqual(s1.id, s2.id);
});

test("templates instantiate and fill photo frames", () => {
  assert.ok(TEMPLATES.length >= 10);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  for (const tpl of TEMPLATES) {
    const d = instantiateTemplate(tpl, []);
    assert.equal(d.w, tpl.w); assert.equal(d.layers.length, tpl.layers.length, tpl.id);
    assert.ok(d.layers.every((L) => L.id), tpl.id);
    assert.equal(d.template, tpl.id);
  }
  const mood = TEMPLATES.find((t) => t.id === "moodboard");
  const d = instantiateTemplate(mood, ["p1", "p2"]);
  const imgs = d.layers.filter((L) => L.type === "image");
  assert.deepEqual(imgs.map((L) => L.src && L.src.id), ["p1", "p2", null, null]);
  assert.equal(emptySlots(d).length, 2);
  const rest = fillSlots(d, [{ kind: "asset", id: "a1" }, { kind: "item", id: "p3" }, { kind: "item", id: "p4" }]);
  assert.deepEqual(rest, [{ kind: "item", id: "p4" }]);
  assert.equal(emptySlots(d).length, 0);
  assert.deepEqual(usedItemIds(d), ["p1", "p2", "p3"]);
  assert.deepEqual(usedAssetIds(d), ["a1"]);
  // instantiating twice gives fresh layer ids, and doesn't touch the template
  const again = instantiateTemplate(mood, []);
  assert.notEqual(again.layers[0].id, d.layers[0].id);
  assert.equal(mood.layers[0].src, undefined);
});

test("resizing keeps frames' shape", () => {
  const d = normalizeDesign({ w: 1000, h: 1000, layers: [
    { type: "image", x: 0.5, y: 0.5, w: 0.4, h: 0.4 },
    { type: "image", x: 0.5, y: 0.5, w: 1, h: 1 },
    { type: "shape", shape: "ellipse", x1: 0.4, y1: 0.4, x2: 0.6, y2: 0.6 },
  ] });
  const r = resizeDesign(d, 2000, 1000);
  assert.equal(r.w, 2000);
  const [a, full, e] = r.layers;
  near(a.w * r.w, a.h * r.h);                    // still square in pixels
  near(a.h * r.h, 400);                          // same size relative to the short side
  assert.equal(full.w, 1); assert.equal(full.h, 1);
  near((e.x2 - e.x1) * r.w, (e.y2 - e.y1) * r.h);
  assert.equal(d.w, 1000);                       // original untouched
});

test("design files", () => {
  const d = normalizeDesign({ name: "Party", w: 1080, h: 1080, thumb: "data:...", layers: [
    { type: "image", src: { kind: "asset", id: "z", name: "me.png" } },
    { type: "image", src: { kind: "item", id: "lib1" } },
  ] });
  d.thumb = "data:image/jpeg;base64,xx";
  const f = designForFile(d);
  assert.equal(f.format, "freephotos-design");
  assert.equal(f.thumb, undefined);
  assert.equal(f.layers[0].src, null); assert.equal(f.layers[0].name, "me.png");
  assert.deepEqual(f.layers[1].src, { kind: "item", id: "lib1" });
  assert.equal(d.layers[0].src.kind, "asset");  // original untouched
  const back = parseDesignFile(JSON.stringify(f));
  assert.notEqual(back.id, d.id);
  assert.equal(back.name, "Party");
  assert.throws(() => parseDesignFile("{nope"), /isn't a FreePhotos design/);
  assert.throws(() => parseDesignFile(JSON.stringify({ w: 10, h: 10 })), /isn't a FreePhotos design/);
});

test("grid layout and slugs", () => {
  assert.deepEqual(gridRects(0), []);
  const one = gridRects(1);
  near(one[0].x, 0.5); near(one[0].w, 0.88);
  const g = gridRects(5);
  assert.equal(g.length, 5);
  assert.ok(g.every((c) => c.x - c.w / 2 >= 0.06 - 1e-9 && c.x + c.w / 2 <= 0.94 + 1e-9));
  near(g[0].y, g[2].y); assert.ok(g[3].y > g[0].y);
  assert.equal(slug("Summer Sale 50%!"), "summer-sale-50");
  assert.equal(slug("Café   déjà vu"), "cafe-deja-vu");
  assert.equal(slug(""), "design");
});
