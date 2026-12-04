// FreeTools round 4 (make4): creative tools: pixel-art editor, emoji mosaic,
// font pairing preview (system fonts only), seamless patterns, initials
// avatars, symmetry drawing and writing prompts. Logic lives in lib/make4.js.
import { h, toast, haptic, downloadBlob, debounce, confirmDialog } from "../../core/core.js";
import * as M from "../lib/make4.js";
import { btn as rawBtn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, copyBtn, copyText, shareRow, card, emptyNote, select, range, dropZone as rawDrop, loadImage, makeCanvas, canvasToBlob as rawToBlob } from "../ui.js";
import { friendlyError } from "../lib/files3.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });
const canvasToBlob = async (c, type, q) => { const b = await rawToBlob(c, type, q); if (!b) throw new Error("This picture is too big for this browser to save, or the format isn't supported. Try a smaller size."); return b; };

/* ============================================================= pixel art */
export async function pixelart(ctx) {
  const saved = await ctx.saved.get("pixelart", null);
  const okSave = saved && [8, 16, 24, 32, 48, 64].includes(saved.w) && saved.h === saved.w && Array.isArray(saved.grid) && saved.grid.length === saved.w * saved.h;
  let W = okSave ? saved.w : 16, H = okSave ? saved.h : 16, grid = okSave ? saved.grid.map((c) => (typeof c === "string" ? c : "")) : Array(W * H).fill(""), color = ctx.pref("color", "#e53935"), tool = "pen", palName = ctx.pref("pal", "PICO-8"), showGrid = true;
  const undo = [], redo = [];
  // Keyboard / remote: arrows move a cursor, Enter or Space uses the tool there.
  let kx = 0, ky = 0, kbd = false;
  const cv = h("canvas.r4-px", { width: 512, height: 512, tabindex: "0", role: "application", "aria-label": "Pixel canvas: arrow keys move, Enter paints", "data-nav": "off" });
  const g2 = cv.getContext("2d");
  const save = debounce(() => ctx.saved.set("pixelart", { w: W, h: H, grid }), 300);
  const draw = () => {
    const s = Math.floor(512 / Math.max(W, H)); cv.width = W * s; cv.height = H * s;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[y * W + x];
      g2.fillStyle = c || ((x + y) % 2 ? "#d0d0d0" : "#f4f4f4"); g2.fillRect(x * s, y * s, s, s);
    }
    if (kbd && document.activeElement === cv) { g2.strokeStyle = "#ff00aa"; g2.lineWidth = 2; g2.strokeRect(kx * s + 1, ky * s + 1, s - 2, s - 2); }
    if (showGrid && s >= 8) { g2.strokeStyle = "rgba(0,0,0,.12)"; g2.lineWidth = 1; g2.beginPath(); for (let i = 0; i <= W; i++) { g2.moveTo(i * s + 0.5, 0); g2.lineTo(i * s + 0.5, H * s); } for (let j = 0; j <= H; j++) { g2.moveTo(0, j * s + 0.5); g2.lineTo(W * s, j * s + 0.5); } g2.stroke(); }
  };
  const snap = () => { undo.push(grid.slice()); if (undo.length > 100) undo.shift(); redo.length = 0; };
  const cell = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * W), Math.floor(((e.clientY - r.top) / r.height) * H)]; };
  let down = false;
  const apply = (e) => {
    const [x, y] = cell(e); if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    if (tool === "pen") grid[i] = color;
    else if (tool === "erase") grid[i] = "";
    else if (tool === "fill") { grid = M.floodFill(grid, W, H, x, y, color); down = false; }
    else if (tool === "pick") { if (grid[i]) { color = grid[i]; colorIn.value = color; ctx.setPref("color", color); renderPal(); } down = false; }
    draw(); save();
  };
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); down = true; snap(); cv.setPointerCapture(e.pointerId); apply(e); });
  cv.addEventListener("pointermove", (e) => down && (tool === "pen" || tool === "erase") && apply(e));
  cv.addEventListener("pointerup", () => { down = false; });
  cv.addEventListener("keydown", (e) => {
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); kbd = true; kx = Math.min(W - 1, Math.max(0, kx + mv[0])); ky = Math.min(H - 1, Math.max(0, ky + mv[1])); draw(); return; }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); kbd = true; snap();
      const r = cv.getBoundingClientRect();
      apply({ clientX: r.left + ((kx + 0.5) / W) * r.width, clientY: r.top + ((ky + 0.5) / H) * r.height });
    }
  });
  cv.addEventListener("blur", () => draw());
  cv.addEventListener("focus", () => { kx = Math.min(kx, W - 1); ky = Math.min(ky, H - 1); draw(); });
  const colorIn = h("input", { type: "color", value: color, "aria-label": "Colour", oninput: () => { color = colorIn.value; ctx.setPref("color", color); renderPal(); } });
  const pal = h("div.r4-pal");
  const renderPal = () => pal.replaceChildren(...M.PIXEL_PALETTES[palName].map((c) => h("button.r4-sw" + (c === color ? ".on" : ""), { type: "button", style: { background: c }, "aria-label": c, onclick: () => { color = c; colorIn.value = c; ctx.setPref("color", c); renderPal(); } })));
  const sizeSel = select([[8, "8×8"], [16, "16×16"], [24, "24×24"], [32, "32×32"], [48, "48×48"], [64, "64×64"]], W, async (v) => { v = Number(v); snap(); grid = M.resizeGrid(grid, W, H, v, v); W = H = v; draw(); save(); }, { "aria-label": "Canvas size" });
  const exportPNG = async (scale) => { const c = makeCanvas(W * scale, H * scale), x = c.getContext("2d"); for (let i = 0; i < grid.length; i++) if (grid[i]) { x.fillStyle = grid[i]; x.fillRect((i % W) * scale, Math.floor(i / W) * scale, scale, scale); } downloadBlob(await canvasToBlob(c), `pixel-art-${W}x${H}@${scale}x.png`); };
  ctx.key("ctrl+z", "Undo", () => { if (undo.length) { redo.push(grid.slice()); grid = undo.pop(); draw(); save(); } });
  ctx.key("ctrl+y", "Redo", () => { if (redo.length) { undo.push(grid.slice()); grid = redo.pop(); draw(); save(); } });
  draw(); renderPal();
  return h("div.stack",
    h("div.row.wrap", seg([["pen", "✏️ Pen"], ["erase", "Eraser"], ["fill", "🪣 Fill"], ["pick", "Pick colour"]], tool, (v) => { tool = v; }, "Tool"), colorIn),
    h("div.row.wrap", select(Object.keys(M.PIXEL_PALETTES).map((k) => [k, k]), palName, (v) => { palName = v; ctx.setPref("pal", v); renderPal(); }, { "aria-label": "Palette" }), pal),
    h("div.r4-pxwrap", cv),
    h("div.row.wrap", btn("history", "Undo", () => { if (undo.length) { redo.push(grid.slice()); grid = undo.pop(); draw(); save(); } }, "ghost sm"), btn("next", "Redo", () => { if (redo.length) { undo.push(grid.slice()); grid = redo.pop(); draw(); save(); } }, "ghost sm"),
      btn("sort", "Flip", () => { snap(); grid = M.mirrorGridH(grid, W, H); draw(); save(); }, "ghost sm"), toggle("Grid lines", showGrid, (v) => { showGrid = v; draw(); }), sizeSel,
      btn("delete", "Clear", async () => { if (await confirmDialog("Clear the canvas?", "You can undo this.", "Clear", true)) { snap(); grid = Array(W * H).fill(""); draw(); save(); } }, "ghost sm")),
    h("div.row.wrap", btn("download", "PNG 1×", () => exportPNG(1), "ghost sm"), btn("download", "PNG 8×", () => exportPNG(8), "primary sm"), btn("download", "PNG 32×", () => exportPNG(32), "ghost sm"),
      btn("download", "SVG", () => downloadBlob(new Blob([M.gridToSVG(grid, W, H, 16)], { type: "image/svg+xml" }), `pixel-art-${W}x${H}.svg`), "ghost sm")),
    h("p.small.muted", "Your drawing is saved on this device as you go. Ctrl+Z undoes."));
}

/* =========================================================== emoji mosaic */
export function emojimosaic(ctx) {
  let cols = ctx.pref("cols", 32), img = null, set = ctx.pref("set", "all");
  const out = h("pre.r4-emoji", { "aria-label": "Emoji mosaic" });
  const status = h("div.small.muted");
  const lists = { all: M.EMOJI_COLORS, squares: M.EMOJI_COLORS.slice(0, 9), hearts: M.EMOJI_COLORS.filter((e) => /[💜💙💚💛🧡❤🤍🖤🤎]/u.test(e[0])), nature: M.EMOJI_COLORS.filter((e) => !/[🟥🟧🟨🟩🟦🟪🟫⬛⬜💜💙💚💛🧡❤🤍🖤🤎]/u.test(e[0])) };
  const render = () => {
    if (!img) { out.textContent = ""; status.textContent = "Pick a picture to start."; return; }
    const rows = Math.max(1, Math.round((img.height / img.width) * cols));
    const c = makeCanvas(cols, rows), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, cols, rows);
    const d = x.getImageData(0, 0, cols, rows).data, list = lists[set] || M.EMOJI_COLORS;
    let s = "";
    for (let yy = 0; yy < rows; yy++) { for (let xx = 0; xx < cols; xx++) { const i = (yy * cols + xx) * 4; s += d[i + 3] < 40 ? "⬜" : M.nearestEmoji(d[i], d[i + 1], d[i + 2], list); } s += "\n"; }
    out.textContent = s;
    out.style.fontSize = `min(${Math.max(4, 560 / cols)}px, ${90 / cols}vw)`;
    status.textContent = `${cols} × ${rows} = ${fmtN(cols * rows)} emoji`;
  };
  const demo = () => { const c = makeCanvas(64, 64), x = c.getContext("2d"); const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "#55acee"); gr.addColorStop(0.6, "#bfe3ff"); gr.addColorStop(0.6, "#78b159"); gr.addColorStop(1, "#4a8a3a"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); x.fillStyle = "#fdcb58"; x.beginPath(); x.arc(46, 16, 9, 0, 7); x.fill(); x.fillStyle = "#dd2e44"; x.fillRect(12, 30, 18, 14); x.fillStyle = "#c1694f"; x.beginPath(); x.moveTo(9, 31); x.lineTo(21, 20); x.lineTo(33, 31); x.fill(); img = c; render(); };
  demo();
  return h("div.stack", dropZone({ accept: "image/*", multiple: false, label: "Choose a picture", onFiles: async ([f]) => { try { img = await loadImage(f); render(); } catch (e) { toast(e.message); } } }),
    h("div.row.wrap", field("Width in emoji", range(8, 96, 1, cols, (v) => { cols = v; ctx.setPref("cols", v); render(); }, "Width in emoji")),
      seg([["all", "All"], ["squares", "Squares"], ["hearts", "Hearts"], ["nature", "Things"]], set, (v) => { set = v; ctx.setPref("set", v); render(); }, "Emoji set")),
    status, h("div.r4-emojiwrap", out),
    h("div.row.wrap", copyBtn(() => out.textContent, "Copy emoji", "primary"), btn("download", "Save .txt", () => downloadBlob(new Blob([out.textContent], { type: "text/plain;charset=utf-8" }), "emoji-mosaic.txt"), "ghost sm")),
    h("p.small.muted", "Your picture never leaves this device. Emoji look different on each system, so the colours are approximate."));
}

/* ============================================================ font pairing */
export function fontpair(ctx) {
  let head = ctx.pref("head", "Classical serif"), body = ctx.pref("body", "Humanist sans");
  const title = input({ value: ctx.pref("title", "The quiet art of good typography"), "aria-label": "Heading text" });
  const text = textarea({ rows: 3, value: ctx.pref("text", "Good type disappears: you notice the ideas, not the letters. Pair a characterful heading face with a calm, readable body face, and keep line lengths comfortable."), "aria-label": "Body text" });
  const size = num({ value: ctx.pref("size", "17"), "aria-label": "Body size" });
  const prev = h("div.r4-fontprev"), css = h("pre.r4-out.small");
  const opts = Object.keys(M.FONT_STACKS).map((k) => [k, k]);
  const hs = select(opts, head, (v) => { head = v; ctx.setPref("head", v); render(); }, { "aria-label": "Heading font" }), bs = select(opts, body, (v) => { body = v; ctx.setPref("body", v); render(); }, { "aria-label": "Body font" });
  const render = () => {
    ctx.setPref("title", title.value); ctx.setPref("text", text.value); ctx.setPref("size", size.value);
    const px = Math.max(10, Math.min(30, Number(size.value) || 17));
    prev.replaceChildren(h("h2", { style: { fontFamily: M.FONT_STACKS[head], fontSize: px * 2 + "px" } }, title.value), h("h3", { style: { fontFamily: M.FONT_STACKS[head], fontSize: px * 1.35 + "px" } }, "A smaller heading"),
      h("p", { style: { fontFamily: M.FONT_STACKS[body], fontSize: px + "px" } }, text.value), h("p.small", { style: { fontFamily: M.FONT_STACKS[body] } }, "0123456789 · Quick brown fox · Hamburgefonstiv"));
    css.textContent = M.cssForPair(head, body);
  };
  for (const el of [title, text, size]) el.addEventListener("input", debounce(render, 100));
  render();
  return h("div.stack", h("div.grid3", field("Headings", hs), field("Body", bs), field("Body size (px)", size)), field("Heading text", title), field("Body text", text), prev,
    card(h("h3", "Suggested pairs"), h("div.r4-pairs", M.FONT_PAIRS.map(([a, b, why]) => h("button.r4-pair", { type: "button", onclick: () => { head = a; body = b; hs.value = a; bs.value = b; ctx.setPref("head", a); ctx.setPref("body", b); render(); } },
      h("strong", { style: { fontFamily: M.FONT_STACKS[a] } }, a), h("span", { style: { fontFamily: M.FONT_STACKS[b] } }, ` + ${b}`), h("small.muted", why))))),
    card(h("h3", "CSS"), css, copyBtn(() => css.textContent, "Copy CSS")),
    h("p.small.muted", "Only fonts already on devices are used (font stacks), so pages stay fast and private. Each system shows its own closest match."));
}

/* ============================================================== patterns */
export function patterns(ctx) {
  let kind = ctx.pref("kind", "dots");
  const fg = h("input", { type: "color", value: ctx.pref("fg", "#5b6b7f"), "aria-label": "Pattern colour" }), bg = h("input", { type: "color", value: ctx.pref("bg", "#f3f5f8"), "aria-label": "Background colour" });
  let size = ctx.pref("size", 24), stroke = ctx.pref("stroke", 2);
  const prev = h("div.r4-patprev"), code = h("pre.r4-out.small");
  let svg = "";
  const render = () => {
    ctx.setPref("fg", fg.value); ctx.setPref("bg", bg.value);
    svg = M.patternSVG(kind, { fg: fg.value, bg: bg.value, size, stroke });
    prev.style.backgroundImage = `url("${M.svgDataUrl(svg)}")`;
    code.textContent = M.patternCSS(svg);
  };
  for (const el of [fg, bg]) el.addEventListener("input", render);
  render();
  const tilePNG = async () => { const n = 4, img = new Image(); img.src = M.svgDataUrl(svg); await img.decode(); const c = makeCanvas(size * n * 4, size * n * 4), x = c.getContext("2d"); x.fillStyle = x.createPattern(img, "repeat"); x.scale(4, 4); x.fillRect(0, 0, size * n, size * n); downloadBlob(await canvasToBlob(c), `pattern-${kind}.png`); };
  return h("div.stack", h("div.chips.wrap-chips", M.PATTERNS.map((p) => h("button.chip" + (p === kind ? ".on" : ""), { type: "button", onclick: (e) => { kind = p; ctx.setPref("kind", p); e.currentTarget.parentNode.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); render(); } }, p))),
    h("div.row.wrap", field("Colour", fg), field("Background", bg), field("Tile size", range(6, 80, 1, size, (v) => { size = v; ctx.setPref("size", v); render(); }, "Tile size")), field("Line / dot size", range(1, 12, 0.5, stroke, (v) => { stroke = v; ctx.setPref("stroke", v); render(); }, "Stroke"))),
    prev, h("div.row.wrap", copyBtn(() => code.textContent, "Copy CSS", "primary"), btn("download", "SVG tile", () => downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `pattern-${kind}.svg`), "ghost sm"), btn("download", "PNG (4×4 tiles)", tilePNG, "ghost sm")), code);
}

/* ================================================================ avatars */
export function avatar(ctx) {
  const name = input({ value: ctx.pref("name", "Ada Lovelace"), "aria-label": "Name" });
  let shape = ctx.pref("shape", "circle"), auto = ctx.pref("auto", true);
  const bg = h("input", { type: "color", value: ctx.pref("bg", "#3d6fd8"), "aria-label": "Background" }), fg = h("input", { type: "color", value: ctx.pref("fg", "#ffffff"), "aria-label": "Text colour" });
  const prev = h("div.r4-avatars");
  let svg = "";
  const render = () => {
    ctx.setPref("name", name.value); ctx.setPref("bg", bg.value); ctx.setPref("fg", fg.value);
    const o = { shape, bg: auto ? null : bg.value, fg: fg.value };
    svg = M.avatarSVG(name.value, { ...o, size: 256 });
    prev.replaceChildren(...[128, 64, 40, 24].map((s) => h("div", { html: M.avatarSVG(name.value, { ...o, size: s }), title: `${s}px` })));
  };
  const png = async (s) => { const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(M.avatarSVG(name.value, { shape, bg: auto ? null : bg.value, fg: fg.value, size: s })); await img.decode(); const c = makeCanvas(s, s); c.getContext("2d").drawImage(img, 0, 0, s, s); downloadBlob(await canvasToBlob(c), `avatar-${M.initials(name.value)}-${s}.png`); };
  for (const el of [name, bg, fg]) el.addEventListener("input", render);
  render();
  return h("div.stack", field("Name", name), h("div.row.wrap", seg([["circle", "Circle"], ["rounded", "Rounded"], ["square", "Square"]], shape, (v) => { shape = v; ctx.setPref("shape", v); render(); }, "Shape"),
    toggle("Colour from the name", auto, (v) => { auto = v; ctx.setPref("auto", v); render(); }), field("Background", bg), field("Text", fg)), prev,
    h("div.row.wrap", btn("download", "PNG 512", () => png(512), "primary sm"), btn("download", "PNG 128", () => png(128), "ghost sm"), btn("download", "SVG", () => downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `avatar-${M.initials(name.value)}.svg`), "ghost sm"), copyBtn(() => svg, "Copy SVG")));
}

/* ============================================================== symmetry */
export function symmetry(ctx) {
  let n = ctx.pref("n", 8), mirror = ctx.pref("mirror", true), color = ctx.pref("color", "#7a4dff"), width = ctx.pref("w", 3), rainbow = ctx.pref("rainbow", true);
  const cv = h("canvas.r4-sym", { width: 900, height: 900, "aria-label": "Symmetry drawing canvas", "data-nav": "off" });
  const g = cv.getContext("2d");
  const bgc = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim() || "#ffffff";
  const clearC = () => { g.fillStyle = bgc; g.fillRect(0, 0, 900, 900); };
  clearC();
  let last = null, hue = 0;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 900]; };
  const stroke = (a, b) => {
    const A = M.symmetryPoints(a[0], a[1], 450, 450, n, mirror), B = M.symmetryPoints(b[0], b[1], 450, 450, n, mirror);
    g.lineCap = "round"; g.lineWidth = width; g.strokeStyle = rainbow ? `hsl(${(hue += 0.6) % 360} 80% 55%)` : color;
    g.beginPath(); for (let i = 0; i < A.length; i++) { g.moveTo(A[i][0], A[i][1]); g.lineTo(B[i][0], B[i][1]); } g.stroke();
  };
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); last = pt(e); stroke(last, [last[0] + 0.1, last[1]]); });
  cv.addEventListener("pointermove", (e) => { if (!last) return; const p = pt(e); stroke(last, p); last = p; });
  cv.addEventListener("pointerup", () => { last = null; });
  const colorIn = h("input", { type: "color", value: color, "aria-label": "Colour", oninput: () => { color = colorIn.value; ctx.setPref("color", color); } });
  return h("div.stack", h("div.row.wrap", field("Copies", range(2, 24, 1, n, (v) => { n = v; ctx.setPref("n", v); }, "Copies")), toggle("Mirror", mirror, (v) => { mirror = v; ctx.setPref("mirror", v); }),
    toggle("Rainbow", rainbow, (v) => { rainbow = v; ctx.setPref("rainbow", v); }), colorIn, field("Brush", range(1, 20, 1, width, (v) => { width = v; ctx.setPref("w", v); }, "Brush size"))),
    h("div.r4-symwrap", cv), h("div.row.wrap", btn("delete", "Clear", clearC, "ghost sm"), btn("download", "Save PNG", async () => downloadBlob(await canvasToBlob(cv), "symmetry.png"), "primary sm")));
}

/* ============================================================== prompts */
export function prompts(ctx) {
  const out = h("div.stack");
  let cur = M.makePrompt();
  const lock = new Set();
  const render = () => out.replaceChildren(...[["character", "Character"], ["setting", "Setting"], ["conflict", "Problem"], ["object", "Object"], ["first", "First line"]].map(([k, l]) =>
    h("div.r4-prompt" + (lock.has(k) ? ".locked" : ""), h("div.small.muted", l), h("div.r4-prompt-t", cur[k]), h("button.linkish.small", { type: "button", "aria-pressed": String(lock.has(k)), onclick: () => { lock.has(k) ? lock.delete(k) : lock.add(k); render(); } }, lock.has(k) ? "Locked" : "Lock"))));
  const roll = () => { const n = M.makePrompt(); for (const k of Object.keys(n)) if (!lock.has(k)) cur[k] = n[k]; render(); haptic("tap"); };
  ctx.key("space", "New prompt", roll);
  render();
  const text = () => `Character: ${cur.character}\nSetting: ${cur.setting}\nProblem: ${cur.conflict}\nObject: ${cur.object}\nFirst line: ${cur.first}`;
  return h("div.stack", out, h("div.row.wrap", btn("history", "New prompt", roll, "primary"), copyBtn(text, "Copy"), btn("check", "Save", () => { ctx.remember(text(), "Prompt"); toast("Saved to this tool's history"); }, "ghost sm")),
    h("p.small.muted", "Lock the parts you like and roll again (Space). Try writing for 10 minutes without stopping."));
}
