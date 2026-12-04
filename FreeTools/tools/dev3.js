// Developer tools, round 3: JSON → code types, URL parser, semver, config
// converter (JSON/YAML/TOML/INI/.env), easing editor, type scale, meta tags,
// mock data, placeholder images, TOTP codes and CSS units. Logic lives in
// lib/dev3.js; everything runs on this device.
import { h, toast, downloadBlob, debounce, confirmDialog } from "../../core/core.js";
import * as D from "../lib/dev3.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, copyText, copyBtn, errorBox, card, emptyNote, table, makeCanvas, canvasToBlob, parseNum } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
const mono = (attrs) => textarea({ class: "input ta mono", spellcheck: "false", ...attrs });
const keep = (s) => (s.length < 200000 ? s : "");
const out2 = (label, ta) => field(label, ta);

/* ========================================================== JSON → types */
const EXT = { ts: "types.ts", go: "types.go", python: "models.py", csharp: "Models.cs", rust: "types.rs", kotlin: "Models.kt" };
export function jsonts(ctx) {
  let lang = ctx.pref("lang", "ts");
  const sample = JSON.stringify({ id: 42, name: "FreeTools", active: true, rating: 4.8, tags: ["offline", "private"], owner: { name: "You", email: null }, releases: [{ version: "1.0.0", date: "2026-01-01" }, { version: "2.0.0", date: "2026-06-01", notes: "Round 2" }] }, null, 2);
  const src = mono({ rows: 14, value: fromInput(ctx, "src", sample), "aria-label": "JSON input" });
  const root = input({ value: ctx.pref("root", "Root"), "aria-label": "Root type name", style: "max-width:200px" });
  const out = mono({ rows: 14, readonly: true, "aria-label": "Generated types" });
  const err = errorBox();
  const run = () => {
    ctx.setPref("src", keep(src.value)); ctx.setPref("root", root.value);
    if (!src.value.trim()) { out.value = ""; err.show(""); return; }
    try { out.value = D.jsonToTypes(JSON.parse(src.value), lang, root.value || "Root"); err.show(""); }
    catch (e) { err.show(e instanceof SyntaxError ? "Not valid JSON: " + e.message : e.message); }
  };
  src.oninput = debounce(run, 200); root.oninput = debounce(run, 200);
  run();
  return h("div.stack",
    h("div.row.wrap", seg(D.LANGS, lang, (v) => { lang = v; ctx.setPref("lang", v); run(); }, "Language"), field("Root type name", root)),
    err, h("div.grid2.cdx-io", out2("JSON sample", src), out2("Types", out)),
    h("div.row.wrap", copyBtn(() => out.value, "Copy types", "primary"),
      btn("download", "Download", () => out.value && downloadBlob(new Blob([out.value], { type: "text/plain" }), EXT[lang]), "ghost sm"),
      btn("delete", "Clear", () => { src.value = ""; run(); src.focus(); }, "ghost sm")),
    h("p.small.muted", "Fields missing from some array items become optional; null makes a field nullable. Numbers with decimals anywhere become floats."));
}

/* ============================================================ URL parser */
export function urlparse(ctx) {
  const src = input({ class: "input mono", value: fromInput(ctx, "url", "https://user@example.com:8080/docs/getting%20started?utm_source=news&q=free+tools&page=2#install"), "aria-label": "URL", type: "url" });
  const err = errorBox(), parts = h("div.kvs"), rows = h("div.d3-params"), outEl = input({ class: "input mono", readonly: true, "aria-label": "Rebuilt URL" });
  const hash = input({ class: "input mono", "aria-label": "Hash" });
  let params = [], base = "";
  const rebuild = () => { if (!base) return; try { outEl.value = D.buildURL(base, params, hash.value); err.show(""); } catch (e) { err.show(e.message); } };
  const drawParams = () => {
    rows.replaceChildren(...params.map((p, i) => {
      const k = input({ class: "input mono", value: p[0], "aria-label": `Name ${i + 1}`, oninput: () => { p[0] = k.value; rebuild(); } });
      const v = input({ class: "input mono", value: p[1], "aria-label": `Value ${i + 1}`, oninput: () => { p[1] = v.value; rebuild(); } });
      return h("div.d3-param", k, h("span.muted", "="), v, h("button.icon-btn.sm", { type: "button", "aria-label": "Remove parameter", title: "Remove", onclick: () => { params.splice(i, 1); drawParams(); rebuild(); } }, "✕"));
    }), params.length ? "" : emptyNote("No query parameters."));
  };
  const parse = () => {
    ctx.setPref("url", src.value);
    let u;
    try { u = D.parseURL(src.value); } catch { err.show(src.value.trim() ? "That isn't a full URL. Include the scheme, like https://" : ""); parts.replaceChildren(); base = ""; return; }
    err.show("");
    base = u.href; params = u.params.map((p) => [...p]); hash.value = u.hash;
    parts.replaceChildren(...[["Protocol", u.protocol], ["Username", u.username], ["Password", u.password ? "•".repeat(u.password.length) : ""], ["Host", u.hostname],
      ["Port", u.port || (u.defaultPort ? `${u.defaultPort} (default)` : "")], ["Path", u.pathname], ["Path segments", u.segments.join("  /  ")], ["Origin", u.origin], ["Hash", u.hash]]
      .filter(([, v]) => v).map(([l, v]) => kv(l, v, { mono: true })));
    drawParams(); rebuild();
  };
  src.oninput = debounce(parse, 150);
  hash.oninput = rebuild;
  parse();
  return h("div.stack.narrow",
    field("URL", src), err, card(h("h3", "Parts"), parts),
    card(h("h3", "Query parameters"), rows, h("div.row.wrap", btn("add", "Add parameter", () => { params.push(["", ""]); drawParams(); rebuild(); rows.querySelector(".d3-param:last-child input")?.focus(); }, "ghost sm")), field("Hash (after #)", hash)),
    card(h("h3", "Rebuilt URL"), outEl, h("div.row.wrap", copyBtn(() => outEl.value, "Copy URL", "primary"), btn("sort", "Use as input", () => { src.value = outEl.value; parse(); }, "ghost sm"))));
}

/* =============================================================== semver */
export function semver(ctx) {
  const list = mono({ rows: 8, value: ctx.pref("list", "1.2.3\n2.0.0-rc.1\n1.10.0\n1.2.10\n2.0.0\n1.2.3-beta.2\n0.9.12\n1.4.0"), "aria-label": "Versions, one per line" });
  const rng = input({ class: "input mono", value: ctx.pref("range", "^1.2.0"), "aria-label": "Range", placeholder: "^1.2.0 || >=2 <3" });
  const res = h("div.stack"), desc = h("div.small.muted"), err = errorBox();
  const bv = input({ class: "input mono", value: ctx.pref("bv", "1.4.2"), "aria-label": "Version to bump", style: "max-width:200px" });
  const pre = input({ value: ctx.pref("pre", "beta"), "aria-label": "Prerelease name", style: "max-width:140px" });
  const bumps = h("div.kvs");
  const run = () => {
    ctx.setPref("list", list.value); ctx.setPref("range", rng.value);
    const lines = list.value.split("\n").map((x) => x.trim()).filter(Boolean);
    const good = lines.filter((x) => D.parseSemver(x)), bad = lines.filter((x) => !D.parseSemver(x));
    const sorted = D.sortSemver(good);
    let ok = null;
    err.show(""); desc.textContent = "";
    if (rng.value.trim()) { try { desc.textContent = "Means: " + D.describeRange(rng.value); ok = new Set(sorted.filter((v) => D.satisfies(v, rng.value))); } catch (e) { err.show(e.message); } }
    const max = ok && [...ok].pop();
    res.replaceChildren(
      sorted.length ? h("div.list.d3-vers", sorted.map((v) => h("div.item", h("span.mono.grow", v), ok ? h("span" + (ok.has(v) ? ".d3-yes" : ".d3-no"), ok.has(v) ? (v === max ? "✓ highest match" : "✓ matches") : "✗") : null))) : emptyNote("Type versions like 1.2.3, one per line."),
      ok ? h("p.small", `${ok.size} of ${sorted.length} satisfy the range.`) : null,
      bad.length ? h("p.small.warn-text", "Not valid semver: " + bad.join(", ")) : null);
  };
  const runBump = () => {
    ctx.setPref("bv", bv.value); ctx.setPref("pre", pre.value);
    if (!D.parseSemver(bv.value)) { bumps.replaceChildren(emptyNote("Enter a version like 1.4.2.")); return; }
    bumps.replaceChildren(...["major", "minor", "patch", "premajor", "preminor", "prepatch", "prerelease"].map((k) => kv(k, D.bumpSemver(bv.value, k, pre.value.trim()), { mono: true })));
  };
  list.oninput = debounce(run, 150); rng.oninput = debounce(run, 150); bv.oninput = runBump; pre.oninput = runBump;
  run(); runBump();
  return h("div.stack.narrow",
    field("Versions (one per line)", list), field("Range to test", rng), desc, err,
    h("div.chips.wrap-chips", ["^1.2.0", "~1.2.3", "1.x", ">=1.4 <2", "1.0 - 1.5", "^1 || ^2.0.0-rc", "*"].map((r) => h("button.chip", { type: "button", onclick: () => { rng.value = r; run(); } }, r))),
    card(h("h3", "Sorted (lowest first)"), res, h("div.row.wrap", copyBtn(() => D.sortSemver(list.value.split("\n").map((x) => x.trim()).filter((x) => D.parseSemver(x))).join("\n"), "Copy sorted"))),
    card(h("h3", "Bump"), h("div.row.wrap", field("Version", bv), field("Prerelease name", pre)), bumps));
}

/* ======================================================= config converter */
export function config(ctx) {
  let from = ctx.pref("from", "auto"), to = ctx.pref("to", "toml");
  const sample = "# App settings\nname: FreeTools\nversion: 3\ndebug: false\nserver:\n  host: localhost\n  port: 8420\n  tags: [offline, private]\ndatabase:\n  path: ./data.db\n  timeout: 2.5\n";
  const src = mono({ rows: 14, value: fromInput(ctx, "src", sample), "aria-label": "Input" });
  const out = mono({ rows: 14, readonly: true, "aria-label": "Result" });
  const err = errorBox(), note = h("div.small.muted");
  const opts = [["auto", "Detect"], ...D.CONFIG_FORMATS];
  const run = () => {
    ctx.setPref("src", keep(src.value));
    if (!src.value.trim()) { out.value = ""; err.show(""); note.textContent = ""; return; }
    const f = from === "auto" ? D.detectConfig(src.value) : from;
    note.textContent = from === "auto" ? `Looks like ${D.CONFIG_FORMATS.find((x) => x[0] === f)[1]}.` : "";
    try {
      const v = D.parseConfig(src.value, f);
      out.value = D.stringifyConfig(v, to); err.show("");
      if (to === "env" && v && typeof v === "object" && Object.values(v).some((x) => x && typeof x === "object")) note.textContent += " Nested values were flattened into KEY_NAME pairs.";
      if (f === "env" || f === "ini") note.textContent += f === "env" ? " .env values are always text." : "";
    } catch (e) { err.show(e.message); }
  };
  src.oninput = debounce(run, 200);
  const fromSel = select(opts, from, (v) => { from = v; ctx.setPref("from", v); run(); }, { "aria-label": "From" });
  const toSel = select(D.CONFIG_FORMATS, to, (v) => { to = v; ctx.setPref("to", v); run(); }, { "aria-label": "To" });
  run();
  const ext = { json: "json", yaml: "yaml", toml: "toml", ini: "ini", env: "env" };
  return h("div.stack",
    h("div.row.wrap.d3-conv", field("From", fromSel), btn("sort", "Swap", () => {
      if (!out.value) return;
      const f = from === "auto" ? D.detectConfig(src.value) : from;
      src.value = out.value; from = to; to = f === to ? "json" : f; fromSel.value = from; toSel.value = to; ctx.setPref("from", from); ctx.setPref("to", to); run();
    }, "ghost sm"), field("To", toSel)),
    err, note, h("div.grid2.cdx-io", out2("Input", src), out2("Result", out)),
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"),
      btn("download", "Download", () => out.value && downloadBlob(new Blob([out.value], { type: "text/plain" }), to === "env" ? ".env" : "config." + ext[to]), "ghost sm"),
      btn("delete", "Clear", () => { src.value = ""; run(); src.focus(); }, "ghost sm")),
    h("p.small.muted", "TOML has no null, so null values stop a conversion to TOML. INI and .env have no types: true/yes, false/no and plain numbers in INI are read as booleans and numbers."));
}

/* ========================================================= easing editor */
export function easing(ctx) {
  let pts = ctx.pref("pts", [0.25, 0.1, 0.25, 1]), dur = ctx.pref("dur", 1000);
  const NS = "http://www.w3.org/2000/svg";
  const S = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const X = (x) => 50 + x * 200, Y = (y) => 300 - y * 200;
  const svg = S("svg", { viewBox: "0 0 300 400", class: "d3-bez", role: "img", "aria-label": "Easing curve" });
  svg.append(S("rect", { x: 50, y: 100, width: 200, height: 200, class: "d3-bez-box" }));
  for (let i = 1; i < 4; i++) { svg.append(S("line", { x1: X(i / 4), y1: 100, x2: X(i / 4), y2: 300, class: "d3-bez-grid" }), S("line", { x1: 50, y1: Y(i / 4), x2: 250, y2: Y(i / 4), class: "d3-bez-grid" })); }
  svg.append(S("line", { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), class: "d3-bez-diag" }));
  const l1 = S("line", { class: "d3-bez-arm" }), l2 = S("line", { class: "d3-bez-arm" }), curve = S("path", { class: "d3-bez-curve" });
  const h1 = S("circle", { r: 11, class: "d3-bez-h", tabindex: "0", "aria-label": "Handle 1 (arrow keys move it)", "data-nav": "off" });
  const h2 = S("circle", { r: 11, class: "d3-bez-h h2", tabindex: "0", "aria-label": "Handle 2 (arrow keys move it)", "data-nav": "off" });
  svg.append(l1, l2, curve, S("circle", { cx: X(0), cy: Y(0), r: 4, class: "d3-bez-end" }), S("circle", { cx: X(1), cy: Y(1), r: 4, class: "d3-bez-end" }), h1, h2);
  const inputs = pts.map((v, i) => num({ value: String(v), "aria-label": ["x1", "y1", "x2", "y2"][i], class: "input num mono" }));
  const cssOut = h("code.d3-code"), ball = h("div.d3-ball"), lball = h("div.d3-ball.lin");
  const clampXY = () => { pts[0] = Math.min(1, Math.max(0, pts[0])); pts[2] = Math.min(1, Math.max(0, pts[2])); pts[1] = Math.min(1.5, Math.max(-0.5, pts[1])); pts[3] = Math.min(1.5, Math.max(-0.5, pts[3])); pts = pts.map((x) => Math.round(x * 100) / 100); };
  const css = () => `cubic-bezier(${pts.join(", ")})`;
  const draw = (fromInputs) => {
    clampXY(); ctx.setPref("pts", pts);
    h1.setAttribute("cx", X(pts[0])); h1.setAttribute("cy", Y(pts[1])); h2.setAttribute("cx", X(pts[2])); h2.setAttribute("cy", Y(pts[3]));
    Object.entries({ x1: X(0), y1: Y(0), x2: X(pts[0]), y2: Y(pts[1]) }).forEach(([k, v]) => l1.setAttribute(k, v));
    Object.entries({ x1: X(1), y1: Y(1), x2: X(pts[2]), y2: Y(pts[3]) }).forEach(([k, v]) => l2.setAttribute(k, v));
    curve.setAttribute("d", `M${X(0)},${Y(0)} C${X(pts[0])},${Y(pts[1])} ${X(pts[2])},${Y(pts[3])} ${X(1)},${Y(1)}`);
    if (!fromInputs) inputs.forEach((el, i) => { el.value = String(pts[i]); });
    cssOut.textContent = `transition-timing-function: ${css()};`;
  };
  const toPt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = svg.getScreenCTM(); if (!m) return [0, 0]; const q = p.matrixTransform(m.inverse()); return [(q.x - 50) / 200, (300 - q.y) / 200]; };
  [h1, h2].forEach((hd, idx) => {
    hd.addEventListener("pointerdown", (e) => { e.preventDefault(); hd.setPointerCapture(e.pointerId); hd.focus(); });
    hd.addEventListener("pointermove", (e) => { if (!hd.hasPointerCapture(e.pointerId)) return; const [x, y] = toPt(e); pts[idx * 2] = x; pts[idx * 2 + 1] = y; draw(); });
    hd.addEventListener("keydown", (e) => {
      const d = e.shiftKey ? 0.1 : 0.01, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
      if (!m) return; e.preventDefault(); e.stopPropagation(); pts[idx * 2] += m[0]; pts[idx * 2 + 1] += m[1]; draw();
    });
  });
  inputs.forEach((el, i) => el.addEventListener("input", () => { const v = parseNum(el.value); if (Number.isFinite(v)) { pts[i] = v; draw(true); } }));
  const play = () => {
    for (const [b, e] of [[ball, css()], [lball, "linear"]]) {
      const track = b.parentElement.clientWidth - b.offsetWidth;
      b.animate([{ transform: "translateX(0)" }, { transform: `translateX(${track}px)` }], { duration: dur, easing: e, fill: "forwards" });
    }
  };
  const presetSel = select([["", "Presets…"], ...D.EASINGS.map(([n]) => [n, n])], "", (v) => { const p = D.EASINGS.find((x) => x[0] === v); if (p) { pts = [...p[1]]; draw(); play(); } }, { "aria-label": "Preset" });
  draw();
  return h("div.d3-ease",
    h("div.d3-ease-l", svg),
    h("div.stack.d3-ease-r",
      presetSel,
      h("div.d3-4", inputs.map((el, i) => field(["x1", "y1", "x2", "y2"][i], el))),
      h("div.d3-track", ball, h("span.small.muted.d3-tl", "Your curve")), h("div.d3-track", lball, h("span.small.muted.d3-tl", "Linear")),
      h("div.row.wrap", btn("play", "Play", play, "primary"), field(`Duration`, select([[300, "0.3 s"], [600, "0.6 s"], [1000, "1 s"], [2000, "2 s"], [3000, "3 s"]], dur, (v) => { dur = Number(v); ctx.setPref("dur", dur); }, { "aria-label": "Duration" }))),
      card(cssOut, h("div.row.wrap", copyBtn(() => css(), "Copy cubic-bezier()", "primary"), copyBtn(() => cssOut.textContent, "Copy CSS line"))),
      h("p.small.muted", "x values stay between 0 and 1; y can overshoot (below 0 or above 1) for a bounce. Focus a handle and use the arrow keys (Shift = bigger steps).")));
}

/* ============================================================ type scale */
export function typescale(ctx) {
  const v = ctx.pref("v", { base: "16", ratio: "1.25", up: "6", down: "2", root: "16", text: "The quick brown fox", minB: "16", minR: "1.2", maxB: "20", maxR: "1.333", minW: "360", maxW: "1280" });
  const I = {}; for (const k of Object.keys(v)) I[k] = (k === "text" ? input : num)({ value: v[k], "aria-label": k });
  const ratioSel = select([...D.RATIOS.map(([r, n]) => [r, `${r} · ${n}`]), ["custom", "Custom…"]], D.RATIOS.some(([r]) => String(r) === v.ratio) ? v.ratio : "custom", (x) => { if (x !== "custom") I.ratio.value = x; I.ratio.hidden = x !== "custom"; run(); }, { "aria-label": "Ratio" });
  I.ratio.hidden = ratioSel.value !== "custom";
  const prev = h("div.d3-scale"), tbl = h("div"), cssOut = mono({ rows: 8, readonly: true, "aria-label": "CSS" }), fluidOut = mono({ rows: 8, readonly: true, "aria-label": "Fluid CSS" }), err = errorBox();
  const run = () => {
    for (const k of Object.keys(I)) v[k] = I[k].value;
    ctx.setPref("v", v);
    const P = (k) => parseNum(I[k].value);
    const base = P("base"), ratio = P("ratio"), root = P("root") || 16, up = Math.min(10, Math.max(0, Math.round(P("up")) || 0)), down = Math.min(5, Math.max(0, Math.round(P("down")) || 0));
    if (!(base > 0 && ratio > 1)) { prev.replaceChildren(emptyNote("Enter a base size and a ratio above 1.")); return; }
    const sc = D.typeScale(base, ratio, down, up, root);
    prev.replaceChildren(...sc.map((s) => h("div.d3-srow", h("span.d3-sl.mono.small", `${s.step} · ${Math.round(s.px * 10) / 10}px`), h("span.d3-st", { style: { fontSize: Math.min(s.px, 160) + "px" } }, I.text.value || "Aa"))));
    tbl.replaceChildren(table([["Step", "px", "rem"], ...sc.map((s) => [String(s.step), D.fmtCss(s.px), D.fmtCss(s.rem)])]));
    cssOut.value = ":root {\n" + sc.map((s) => `  --step-${s.step < 0 ? "n" + -s.step : s.step}: ${D.fmtCss(s.rem)}rem;`).join("\n") + "\n}\n";
    try {
      if (!(P("minB") > 0 && P("maxB") > 0 && P("minR") > 1 && P("maxR") > 1)) throw new Error("Small and large screens each need a base size and a ratio above 1.");
      const a = D.typeScale(P("minB"), P("minR"), down, up, root), b = D.typeScale(P("maxB"), P("maxR"), down, up, root);
      fluidOut.value = ":root {\n" + a.map((s, i) => `  --step-${s.step < 0 ? "n" + -s.step : s.step}: ${D.fluidClamp(s.px, b[i].px, P("minW"), P("maxW"), root)};`).join("\n") + "\n}\n";
      err.show("");
    } catch (e) { err.show(e.message); fluidOut.value = ""; }
  };
  for (const el of Object.values(I)) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack",
    h("div.grid3", field("Base size (px)", I.base), field("Ratio", h("div.stack", ratioSel, I.ratio)), field("Steps up", I.up), field("Steps down", I.down), field("Root font size (px)", I.root), field("Preview text", I.text)),
    card(prev), h("details", h("summary", "Sizes table"), tbl),
    card(h("h3", "CSS variables"), cssOut, copyBtn(() => cssOut.value, "Copy CSS")),
    card(h("h3", "Fluid scale with clamp()"), h("p.small.muted", "Sizes grow smoothly from the small-screen scale to the large-screen scale."),
      h("div.grid3", field("Small screen width (px)", I.minW), field("Base on small (px)", I.minB), field("Ratio on small", I.minR), field("Large screen width (px)", I.maxW), field("Base on large (px)", I.maxB), field("Ratio on large", I.maxR)),
      err, fluidOut, copyBtn(() => fluidOut.value, "Copy fluid CSS")));
}

/* ============================================================== meta tags */
export function metatags(ctx) {
  const v = ctx.pref("v", { title: "FreeTools: everyday tools that run on your device", description: "Calculators, converters, PDF and image tools. Free, private and offline.", url: "https://example.com/", image: "https://example.com/card.png", imageAlt: "", siteName: "FreeTools", type: "website", twitter: "", themeColor: "#5b6b7f", author: "", locale: "en_GB", noindex: false });
  const I = {};
  const mk = (k, attrs = {}) => (I[k] = input({ value: v[k] || "", "aria-label": k, ...attrs }));
  const desc = textarea({ rows: 3, value: v.description, "aria-label": "Description" }); I.description = desc;
  const count = (el, max) => { const c = h("small.muted"); const u = () => { const n = el.value.length; c.textContent = `${n} characters${n > max ? ` · longer than ~${max} may be cut off` : ""}`; c.classList.toggle("warn-text", n > max); }; el.addEventListener("input", u); u(); return c; };
  mk("title"); mk("url", { type: "url", class: "input mono" }); mk("image", { type: "url", class: "input mono" }); mk("imageAlt"); mk("siteName"); mk("twitter", { placeholder: "@handle" }); mk("themeColor", { class: "input mono" }); mk("author"); mk("locale", { class: "input mono" });
  const typeSel = select([["website", "website"], ["article", "article"], ["product", "product"], ["profile", "profile"], ["video.other", "video"]], v.type, (x) => { v.type = x; run(); }, { "aria-label": "Type" });
  const noidx = toggle("Hide from search engines (noindex)", !!v.noindex, (x) => { v.noindex = x; run(); });
  const out = mono({ rows: 14, readonly: true, "aria-label": "HTML" });
  const serp = h("div.d3-serp"), social = h("div.d3-social");
  const host = (u) => { try { return new URL(u).hostname; } catch { return u; } };
  const run = () => {
    for (const k of Object.keys(I)) v[k] = I[k].value;
    ctx.setPref("v", v);
    out.value = D.metaTags(v);
    serp.replaceChildren(h("div.small.d3-serp-u", v.url || "example.com"), h("div.d3-serp-t", (v.title || "Page title").slice(0, 70)), h("div.small.d3-serp-d", (v.description || "").slice(0, 170)));
    social.replaceChildren(h("div.d3-social-img", v.image ? h("span.small.muted", "Image: " + host(v.image)) : h("span.small.muted", "No image")),
      h("div.d3-social-b", h("div.small.muted", (host(v.url) || v.siteName || "").toUpperCase()), h("div.d3-social-t", v.title || "Page title"), h("div.small.muted.d3-clamp2", v.description || "")));
  };
  for (const el of Object.values(I)) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack.narrow",
    field("Title", I.title, count(I.title, 60)), field("Description", desc, count(desc, 160)),
    h("div.grid2", field("Page URL", I.url), field("Share image URL (1200×630)", I.image), field("Image description (alt)", I.imageAlt), field("Site name", I.siteName), field("Type", typeSel), field("Social handle (@name)", I.twitter), field("Theme colour", I.themeColor), field("Author", I.author), field("Locale", I.locale)),
    noidx,
    card(h("h3", "Preview"), h("div.small.muted", "Search result"), serp, h("div.small.muted", "Shared link"), social, h("p.small.muted", "The image isn't loaded here, so nothing goes online.")),
    card(h("h3", "HTML for your <head>"), out, copyBtn(() => out.value, "Copy HTML", "primary")));
}

/* ============================================================ mock data */
export function mockdata(ctx) {
  let fields = ctx.pref("fields", [{ name: "id", type: "id" }, { name: "name", type: "fullName" }, { name: "email", type: "email" }, { name: "city", type: "city" }, { name: "joined", type: "date" }]);
  let fmt = ctx.pref("fmt", "json");
  const count = num({ value: ctx.pref("count", "10"), "aria-label": "Rows", inputmode: "numeric" });
  const seed = input({ value: ctx.pref("seed", "free"), "aria-label": "Seed", class: "input mono" });
  const tname = input({ value: ctx.pref("table", "people"), "aria-label": "Table name", class: "input mono" });
  const opts = h("div.grid3");
  const drawOpts = () => opts.replaceChildren(field("Rows (max 10,000)", count), field("Seed", seed, "Same seed, same data"), fmt === "sql" ? field("Table name", tname) : "");
  const list = h("div.d3-fields"), out = mono({ rows: 12, readonly: true, "aria-label": "Generated data" }), preview = h("div");
  const save = () => ctx.setPref("fields", fields);
  const drawFields = () => list.replaceChildren(...fields.map((f, i) => h("div.d3-field",
    input({ value: f.name, "aria-label": `Field ${i + 1} name`, class: "input mono", oninput: (e) => { f.name = e.target.value; save(); gen(); } }),
    select(D.MOCK_TYPES, f.type, (t) => { f.type = t; save(); gen(); }, { "aria-label": `Field ${i + 1} type` }),
    h("button.icon-btn.sm", { type: "button", "aria-label": "Remove field", title: "Remove", onclick: () => { fields.splice(i, 1); save(); drawFields(); gen(); } }, "✕"))));
  const gen = () => {
    ctx.setPref("count", count.value); ctx.setPref("seed", seed.value); ctx.setPref("table", tname.value); ctx.setPref("fmt", fmt);
    const n = Math.min(10000, Math.max(1, Math.round(parseNum(count.value)) || 1));
    const fs = fields.filter((f) => f.name.trim()).map((f) => ({ name: f.name.trim(), type: f.type }));
    if (!fs.length) { out.value = ""; preview.replaceChildren(emptyNote("Add at least one field.")); return; }
    const rows = D.mockRows(fs, n, seed.value || "0");
    out.value = fmt === "json" ? JSON.stringify(rows, null, 2) : fmt === "csv" ? D.rowsToCSV(rows) : D.rowsToSQL(rows, tname.value || "data");
    preview.replaceChildren(table([fs.map((f) => f.name), ...rows.slice(0, 5).map((r) => fs.map((f) => String(r[f.name])))]), n > 5 ? h("p.small.muted", `First 5 of ${n} rows.`) : null);
  };
  count.oninput = debounce(gen, 200); seed.oninput = debounce(gen, 200); tname.oninput = debounce(gen, 200);
  drawFields(); drawOpts(); gen();
  return h("div.stack",
    card(h("h3", "Fields"), list, h("div.row.wrap", btn("add", "Add field", () => { fields.push({ name: "field" + (fields.length + 1), type: "word" }); save(); drawFields(); gen(); }, "ghost sm"))),
    opts,
    h("div.row.wrap", seg([["json", "JSON"], ["csv", "CSV"], ["sql", "SQL"]], fmt, (x) => { fmt = x; drawOpts(); gen(); }, "Format"),
      btn("shuffle", "New seed", () => { seed.value = Math.random().toString(36).slice(2, 8); gen(); }, "ghost sm")),
    preview, out,
    h("div.row.wrap", copyBtn(() => out.value, "Copy", "primary"), btn("download", "Download", () => out.value && downloadBlob(new Blob([out.value], { type: "text/plain" }), "mock." + fmt), "ghost sm")),
    h("p.small.muted", "Names, places and companies are made up from small built-in lists; emails use example domains, which never belong to anyone."));
}

/* =========================================================== placeholder */
export function placeholder(ctx) {
  const v = ctx.pref("v", { w: "1200", hh: "630", bg: "#cfd8dc", fg: "#37474f", text: "" });
  const W = num({ value: v.w, "aria-label": "Width", inputmode: "numeric" }), H = num({ value: v.hh, "aria-label": "Height", inputmode: "numeric" });
  const bg = h("input.input.d3-color", { type: "color", value: v.bg, "aria-label": "Background colour" }), fg = h("input.input.d3-color", { type: "color", value: v.fg, "aria-label": "Text colour" });
  const text = input({ value: v.text, placeholder: "Default: width × height", "aria-label": "Text" });
  const img = h("img.d3-ph", { alt: "Placeholder preview" }), info = h("div.small.muted"), err = errorBox();
  const size = () => [Math.round(parseNum(W.value)), Math.round(parseNum(H.value))];
  const svgStr = () => { const [w, hh] = size(); return D.placeholderSVG(w, hh, bg.value, fg.value, text.value); };
  const valid = () => { const [w, hh] = size(); return w >= 1 && hh >= 1 && w <= 8000 && hh <= 8000; };
  const run = () => {
    v.w = W.value; v.hh = H.value; v.bg = bg.value; v.fg = fg.value; v.text = text.value; ctx.setPref("v", v);
    if (!valid()) { err.show("Width and height must be between 1 and 8000 pixels."); return; }
    err.show(""); img.src = D.svgDataURI(svgStr()); const [w, hh] = size(); info.textContent = `${w} × ${hh} px`;
  };
  const toPNG = async () => {
    const [w, hh] = size(); const c = makeCanvas(w, hh), g = c.getContext("2d");
    g.fillStyle = bg.value; g.fillRect(0, 0, w, hh);
    const t = text.value || `${w}×${hh}`, fs = Math.max(8, Math.round(Math.min(w / Math.max(4, t.length * 0.62), hh / 3)));
    g.fillStyle = fg.value; g.font = `600 ${fs}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, w / 2, hh / 2);
    return c;
  };
  for (const el of [W, H, text]) el.addEventListener("input", debounce(run, 120));
  for (const el of [bg, fg]) el.addEventListener("input", run);
  run();
  const presets = [[1200, 630, "Social card"], [1080, 1080, "Square post"], [1920, 1080, "Full HD"], [1280, 720, "HD"], [300, 250, "Ad box"], [728, 90, "Banner"], [150, 150, "Avatar"], [800, 600, "4:3"]];
  return h("div.stack.narrow",
    h("div.chips.wrap-chips", presets.map(([w, hh, l]) => h("button.chip", { type: "button", onclick: () => { W.value = w; H.value = hh; run(); } }, `${l} ${w}×${hh}`))),
    h("div.grid3", field("Width (px)", W), field("Height (px)", H), field("Text", text), field("Background", bg), field("Text colour", fg)),
    err, h("div.d3-ph-wrap", img), info,
    h("div.row.wrap",
      btn("download", "PNG", async () => { if (!valid()) return; const c = await toPNG(); downloadBlob(await canvasToBlob(c), `placeholder-${size().join("x")}.png`); }, "primary"),
      btn("download", "SVG", () => valid() && downloadBlob(new Blob([svgStr()], { type: "image/svg+xml" }), `placeholder-${size().join("x")}.svg`), "ghost sm"),
      btn("check", "Copy SVG data URI", () => valid() && copyText(D.svgDataURI(svgStr())), "ghost sm"),
      btn("check", "Copy PNG data URI", async () => { if (!valid()) return; const c = await toPNG(); copyText(c.toDataURL("image/png")); }, "ghost sm")));
}

/* ================================================================= TOTP */
export async function totp(ctx) {
  let accounts = await ctx.saved.get("totp", []);
  if (!Array.isArray(accounts)) accounts = [];
  let temp = null;
  const listEl = h("div.d3-otps"), err = errorBox();
  const secret = input({ class: "input mono", placeholder: "JBSWY3DPEHPK3PXP  or  otpauth://totp/…", "aria-label": "Secret or otpauth link", autocomplete: "off" });
  const issuer = input({ placeholder: "e.g. My email", "aria-label": "Service" }), account = input({ placeholder: "e.g. you@example.com", "aria-label": "Account" });
  let algorithm = "SHA1";
  const digits = select([[6, "6 digits"], [7, "7 digits"], [8, "8 digits"]], 6, null, { "aria-label": "Digits" });
  const period = select([[30, "30 seconds"], [60, "60 seconds"], [15, "15 seconds"]], 30, null, { "aria-label": "Period" });
  const algSel = select([["SHA1", "SHA-1 (usual)"], ["SHA256", "SHA-256"], ["SHA512", "SHA-512"]], "SHA1", (x) => { algorithm = x; }, { "aria-label": "Algorithm" });
  const persist = () => ctx.saved.set("totp", accounts);
  const read = () => {
    const raw = secret.value.trim();
    if (!raw) throw new Error("Paste a secret key or an otpauth:// link.");
    if (/^otpauth:/i.test(raw)) { const o = D.parseOtpauth(raw); if (issuer.value.trim()) o.issuer = issuer.value.trim(); if (account.value.trim()) o.account = account.value.trim(); return o; }
    D.base32Decode(raw);
    return { type: "totp", issuer: issuer.value.trim(), account: account.value.trim(), secret: raw.toUpperCase().replace(/[\s=-]/g, ""), algorithm, digits: Number(digits.value), period: Number(period.value), counter: 0 };
  };
  const cache = new Map();
  const codeFor = async (a, now) => {
    const ctr = a.type === "hotp" ? a.counter : Math.floor(now / 1000 / a.period);
    const k = a.secret + "|" + a.algorithm + "|" + a.digits + "|" + a.type + "|" + ctr;
    if (!cache.has(k)) cache.set(k, await D.hotp(D.base32Decode(a.secret), ctr, a.digits, a.algorithm));
    return cache.get(k);
  };
  const group = (c) => (c.length === 6 ? c.slice(0, 3) + " " + c.slice(3) : c.length === 8 ? c.slice(0, 4) + " " + c.slice(4) : c);
  const rows = [];
  const draw = () => {
    rows.length = 0;
    const all = [...(temp ? [{ ...temp, temp: true }] : []), ...accounts];
    listEl.replaceChildren(...(all.length ? all.map((a, i) => {
      const code = h("div.d3-otp-code.mono", "··· ···"), bar = h("div.d3-otp-bar", h("i")), left = h("span.small.muted");
      const idx = a.temp ? -1 : i - (temp ? 1 : 0);
      const row = h("div.card.d3-otp",
        h("div.d3-otp-h", h("div.grow", h("strong", a.issuer || "Account"), h("div.small.muted.ellipsis", a.account || (a.temp ? "Not saved" : ""))),
          a.temp ? btn("add", "Save on this device", async () => { accounts.push({ ...temp }); temp = null; await persist(); toast("Saved on this device"); draw(); }, "sm primary") : null,
          a.type === "hotp" && !a.temp ? btn("next", "Next code", async () => { accounts[idx].counter++; await persist(); tick(); }, "ghost sm") : null,
          h("button.icon-btn.sm", { type: "button", "aria-label": "Copy otpauth link", title: "Copy otpauth:// link (contains the secret)", onclick: () => copyText(D.otpauthURI(a), "Link copied. It contains the secret, so keep it private.") }, "🔗"),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Remove", title: "Remove", onclick: async () => {
            if (a.temp) { temp = null; draw(); return; }
            if (await confirmDialog("Remove this account?", `${a.issuer || "This account"}'s secret will be deleted from this device. Make sure you can still sign in another way.`, "Remove", true)) { accounts.splice(idx, 1); await persist(); draw(); }
          } }, "✕")),
        h("button.d3-otp-tap", { type: "button", "aria-label": "Copy code", onclick: () => copyText(code.textContent.replace(/\s/g, ""), "Code copied") }, code),
        a.type === "hotp" ? h("div.small.muted", `Counter ${a.counter}`) : h("div.row", bar, left));
      rows.push({ a, code, bar, left });
      return row;
    }) : [emptyNote("No accounts yet. Add one below.")]));
    tick();
  };
  const tick = async () => {
    const now = Date.now();
    for (const r of rows) {
      try {
        r.code.textContent = group(await codeFor(r.a, now));
        if (r.a.type !== "hotp") { const sec = now / 1000, rem = r.a.period - (sec % r.a.period); r.left.textContent = Math.ceil(rem) + " s"; r.bar.firstChild.style.width = (rem / r.a.period) * 100 + "%"; r.bar.classList.toggle("low", rem < 6); }
      } catch (e) { r.code.textContent = "Error"; r.left.textContent = e.message; }
    }
    if (cache.size > 200) cache.clear();
  };
  ctx.every(1000, tick);
  draw();
  return h("div.stack.narrow",
    h("div.d3-warn.small", "🔒 Secrets stay on this device (in this browser's storage) and are never sent anywhere. Anyone who can open FreeTools on this device can see your codes, and clearing site data deletes them: keep your backup codes or another authenticator too."),
    listEl,
    card(h("h3", "Add an account"), field("Secret key or otpauth:// link", secret), h("div.grid2", field("Service (optional)", issuer), field("Account (optional)", account)),
      h("details", h("summary", "Advanced (only if the service says so)"), h("div.grid3", field("Digits", digits), field("Period", period), field("Algorithm", algSel))),
      err,
      h("div.row.wrap", btn("info", "Show code", () => { try { temp = read(); err.show(""); draw(); secret.value = ""; } catch (e) { err.show(e.message); } }, "ghost"),
        btn("add", "Save on this device", async () => { try { accounts.push(read()); err.show(""); secret.value = ""; issuer.value = ""; account.value = ""; await persist(); toast("Saved on this device"); draw(); } catch (e) { err.show(e.message); } }, "primary"))),
    h("p.small.muted", "Codes depend on this device's clock: if they're rejected, check the time is set automatically."));
}

/* ============================================================ CSS units */
export function cssunits(ctx) {
  const v = ctx.pref("v", { root: "16", parent: "16", vw: String(Math.round(window.innerWidth) || 1440), vh: String(Math.round(window.innerHeight) || 900), unit: "px", val: "24" });
  const I = { root: num({ value: v.root, "aria-label": "Root font size" }), parent: num({ value: v.parent, "aria-label": "Parent font size" }), vw: num({ value: v.vw, "aria-label": "Viewport width" }), vh: num({ value: v.vh, "aria-label": "Viewport height" }) };
  const boxes = Object.fromEntries(D.CSS_UNITS.map((u) => [u, num({ "aria-label": u, class: "input num mono" })]));
  const tbl = h("div");
  const cctx = () => ({ root: parseNum(I.root.value) || 16, parent: parseNum(I.parent.value) || 16, vw: parseNum(I.vw.value) || 1440, vh: parseNum(I.vh.value) || 900 });
  const update = (from) => {
    for (const k of Object.keys(I)) v[k] = I[k].value;
    if (from) { v.unit = from; v.val = boxes[from].value; }
    ctx.setPref("v", v);
    const val = parseNum(v.val);
    if (Number.isFinite(val)) { const r = D.cssConvert(val, v.unit, cctx()); for (const u of D.CSS_UNITS) if (u !== from) boxes[u].value = D.fmtCss(r[u]); }
    else for (const u of D.CSS_UNITS) if (u !== from) boxes[u].value = "";
    if (!from) boxes[v.unit].value = v.val;
    const c = cctx();
    tbl.replaceChildren(table([["px", "rem", "em", "pt", "vw"], ...[10, 12, 14, 16, 18, 20, 24, 32, 48, 64].map((px) => { const r = D.cssConvert(px, "px", c); return [String(px), D.fmtCss(r.rem), D.fmtCss(r.em), D.fmtCss(r.pt), D.fmtCss(r.vw)]; })]));
  };
  for (const [u, el] of Object.entries(boxes)) el.addEventListener("input", () => update(u));
  for (const el of Object.values(I)) el.addEventListener("input", () => update());
  update();
  const LBL = { px: "px (CSS pixels)", rem: "rem (root font)", em: "em (parent font)", "%": "% (of parent font)", pt: "pt (points)", pc: "pc (picas)", in: "in (inches)", cm: "cm", mm: "mm", vw: "vw (viewport width)", vh: "vh (viewport height)", vmin: "vmin", vmax: "vmax" };
  return h("div.stack.narrow",
    h("div.grid3", field("Root font size (px)", I.root), field("Parent font size (px)", I.parent), field("Viewport width (px)", I.vw), field("Viewport height (px)", I.vh)),
    h("div.row.wrap", btn("devices", "Use this screen", () => { I.vw.value = Math.round(window.innerWidth); I.vh.value = Math.round(window.innerHeight); update(); }, "ghost sm")),
    card(h("div.d3-units", D.CSS_UNITS.map((u) => field(LBL[u], boxes[u])))),
    h("details", { open: true }, h("summary", "Common sizes"), tbl),
    h("p.small.muted", "Physical units (in, cm, mm, pt) use CSS's fixed 96 px per inch, so they only match a real ruler at 100% zoom on a 96 dpi screen."));
}
