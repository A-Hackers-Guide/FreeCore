// Web & system reference tools: HTTP status/MIME lookup, user-agent parser,
// IP subnet calculator, chmod, CSS generators, palette generator, regex
// library, date format converter and barcode generator. All on the device.
import { h, toast, downloadBlob, debounce, haptic } from "../../core/core.js";
import * as N from "../lib/net.js";
import * as C from "../lib/color.js";
import * as F from "../lib/datefmt.js";
import { SYMBOLOGIES, barcodeSVG } from "../lib/barcode.js";
import { makeZip } from "../lib/zip.js";
import { escHTML } from "../lib/text.js";
import { prefs } from "../data.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, shareRow, errorBox, card, emptyNote, ic, table, makeCanvas, canvasToBlob } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
const norm = (s) => String(s).toLowerCase();

/* ============================================================ HTTP reference */
export function httpref(ctx) {
  let tab = ctx.pref("tab", "status"), cls = "all";
  const q = input({ type: "search", placeholder: "Search: 404, teapot, json, .webp, cors…", "aria-label": "Search", value: fromInput(ctx, "q", "") });
  const out = h("div.wbx-ref");
  const filters = h("div");
  const row = (badge, title, sub, copy, kind = "") => h("div.item.wbx-row", { role: "button", tabindex: "0", title: "Copy", onclick: () => copyText(copy), onkeydown: (e) => { if (e.key === "Enter") copyText(copy); } },
    h("span.wbx-badge" + (kind ? ".k" + kind : ""), badge), h("div.meta", h("div.title", title), h("div.sub", { style: "white-space:normal" }, sub)));
  const render = () => {
    ctx.setPref("tab", tab); ctx.setPref("q", q.value);
    const t = norm(q.value.trim());
    let items = [];
    if (tab === "status") {
      filters.replaceChildren(seg([["all", "All"], ["1", "1xx"], ["2", "2xx"], ["3", "3xx"], ["4", "4xx"], ["5", "5xx"]], cls, (v) => { cls = v; render(); }, "Class"));
      items = N.HTTP_STATUS.filter(([c, n, d]) => (cls === "all" || String(c)[0] === cls) && (!t || `${c} ${n} ${d}`.toLowerCase().includes(t)))
        .sort((a, b) => a[0] - b[0])
        .map(([c, n, d, u]) => row(String(c), `${n}${u ? " (unofficial)" : ""}`, `${N.statusClass(c)}. ${d}`, `${c} ${n}`, String(c)[0]));
    } else if (tab === "mime") {
      filters.replaceChildren();
      const tt = t.replace(/^\./, "");
      items = N.MIME.filter(([e, m, d]) => !t || e.split(" ").includes(tt) || `${e} ${m} ${d}`.toLowerCase().includes(tt))
        .map(([e, m, d]) => row(e ? "." + e.split(" ")[0] : "—", m, (e.includes(" ") ? "." + e.split(" ").join(", .") + " · " : "") + d, m));
    } else {
      filters.replaceChildren(seg([["all", "All"], ["req", "Request"], ["res", "Response"], ["sec", "Security"]], cls, (v) => { cls = v; render(); }, "Kind"));
      items = N.HEADERS.filter(([n, k, d]) => (cls === "all" || k === cls || (k === "both" && cls !== "sec")) && (!t || `${n} ${d}`.toLowerCase().includes(t)))
        .map(([n, k, d]) => row({ req: "REQ", res: "RES", both: "BOTH", sec: "SEC" }[k], n, d, n, k));
    }
    out.replaceChildren(items.length ? h("div.list", items.slice(0, 400)) : emptyNote("Nothing matches. Try a number, a word or a file extension."));
  };
  q.oninput = debounce(render, 80);
  render();
  return h("div.stack.wbx-fit", seg([["status", "Status codes"], ["mime", "MIME types"], ["headers", "Headers"]], tab, (v) => { tab = v; cls = "all"; render(); }, "Reference"),
    q, filters, out, h("p.small.muted", "Tap a row to copy it."));
}

/* ============================================================ user agent */
const UA_SAMPLES = [
  ["iPhone Safari", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"],
  ["Android Chrome", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"],
  ["Windows Edge", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70"],
  ["Mac Firefox", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0"],
  ["Meta Quest", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/34.1.0.12.62 SamsungBrowser/4.0 Chrome/126.0.6478.122 VR Safari/537.36"],
  ["Fire TV", "Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7233) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"],
  ["Googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
];
export function useragent(ctx) {
  const ta = textarea({ rows: 4, value: ctx.input?.text || navigator.userAgent, class: "input ta mono", "aria-label": "User-agent string" });
  const out = h("div.kvs"), hints = h("div");
  const DEV = { desktop: "Desktop / laptop", phone: "Phone", tablet: "Tablet", tv: "TV", vr: "VR headset", console: "Games console", bot: "Bot / crawler", tool: "Command-line tool / library" };
  const run = () => {
    const r = N.parseUA(ta.value.trim());
    out.replaceChildren(
      kv("Browser", [r.browser || "Unknown", r.version].filter(Boolean).join(" "), { big: true }),
      kv("Engine", r.engine || "—"),
      kv("Operating system", [r.os || "Unknown", r.osVersion].filter(Boolean).join(" ")),
      kv("Device type", DEV[r.device] || r.device),
      r.vendor || r.model ? kv("Device", [r.vendor, r.model].filter(Boolean).join(" ")) : null,
      r.bot ? h("p.warn-text", "This is a bot or crawler, not a person's browser.") : null,
      r.os === "Windows" && r.osVersion === "10 or 11" ? h("p.small.muted", "Windows 11 still says \"Windows NT 10.0\" in its user agent; only client hints (below, for this browser) can tell them apart.") : null,
      r.os === "macOS" ? h("p.small.muted", "Browsers freeze the macOS version at 10.15 (or 10_15_7), so the real version can't be read from the user agent.") : null);
  };
  ta.oninput = debounce(run, 100);
  run();
  (async () => {
    const d = navigator.userAgentData;
    if (!d) { hints.replaceChildren(h("p.small.muted", "This browser doesn't offer client hints (Chromium browsers do), so only the user-agent string is available.")); return; }
    let x = {};
    try { x = await d.getHighEntropyValues(["platformVersion", "model", "fullVersionList", "architecture", "bitness", "formFactors"]); } catch {}
    const win = d.platform === "Windows" && x.platformVersion ? (parseInt(x.platformVersion) >= 13 ? "Windows 11" : "Windows 10 or older") : null;
    hints.replaceChildren(card(h("h3", "This browser's client hints"),
      kvList([
        kv("Brands", (x.fullVersionList || d.brands || []).filter((b) => !/Not.?A.?Brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(", ") || "—"),
        kv("Platform", [d.platform, x.platformVersion].filter(Boolean).join(" ") + (win ? ` (${win})` : "")),
        kv("Mobile", d.mobile ? "Yes" : "No"),
        x.architecture ? kv("Architecture", `${x.architecture}${x.bitness ? " " + x.bitness + "-bit" : ""}`) : null,
        x.model ? kv("Model", x.model) : null,
        x.formFactors && x.formFactors.length ? kv("Form factors", x.formFactors.join(", ")) : null].filter(Boolean)),
      h("p.small.muted", "Read on this device; nothing is sent anywhere.")));
  })();
  return h("div.stack.wbx-fit", ta,
    h("div.row.wrap", btn("devices", "This browser", () => { ta.value = navigator.userAgent; run(); }, "ghost sm"), copyBtn(() => ta.value, "Copy UA")),
    h("div.chips.wrap-chips", UA_SAMPLES.map(([l, u]) => h("button.chip", { type: "button", onclick: () => { ta.value = u; run(); } }, l))),
    out, hints);
}

/* ============================================================ subnet */
export function subnet(ctx) {
  let fam = ctx.pref("fam", "v4");
  const inp = input({ value: fromInput(ctx, "v4", "192.168.1.10/24"), class: "input mono big-input", "aria-label": "Address with prefix", autocapitalize: "off" });
  const err = errorBox(), out = h("div.stack");
  const check = input({ placeholder: "Is this address in the range?", class: "input mono", "aria-label": "Address to check" });
  const checkOut = h("div");
  const splitBy = num({ value: String(ctx.pref("split", 4)), "aria-label": "Number of subnets", style: "max-width:110px" });
  const splitOut = h("div");
  let cur = null;
  const runCheck = () => {
    if (!check.value.trim() || !cur) { checkOut.replaceChildren(); return; }
    try {
      const yes = fam === "v4" ? N.inSubnet4(check.value.trim(), cur.cidr) : N.inSubnet6(check.value.trim(), cur.cidr);
      checkOut.replaceChildren(yes ? h("p.good", `✓ ${check.value.trim()} is inside ${cur.cidr}`) : h("div.err", `✗ ${check.value.trim()} is outside ${cur.cidr}`));
    } catch (e) { checkOut.replaceChildren(h("div.err", e.message)); }
  };
  const runSplit = () => {
    if (fam !== "v4" || !cur) { splitOut.replaceChildren(); return; }
    const n = Math.max(1, Math.min(4096, parseInt(splitBy.value) || 1));
    ctx.setPref("split", n);
    const np = cur.prefix + N.prefixForCount(n);
    if (np > 32) { splitOut.replaceChildren(h("div.err", `A /${cur.prefix} can't be split into ${n} subnets.`)); return; }
    const sp = N.split4(cur.cidr, np, 256);
    splitOut.replaceChildren(h("p.small.muted", `${fmtN(sp.count)} subnets of /${np} (${fmtN(N.subnet4(sp.list[0].cidr).usable)} usable hosts each)${sp.count > 256 ? ", first 256 shown" : ""}.`),
      table([["Subnet", "First host", "Last host", "Broadcast"], ...sp.list.map((s) => [s.cidr, N.ipv4ToString(s.first), N.ipv4ToString(s.last), N.ipv4ToString(s.broadcast)])], { cls: "wbx-tbl" }),
      copyBtn(() => sp.list.map((s) => s.cidr).join("\n"), "Copy list"));
  };
  const run = () => {
    ctx.setPref(fam, inp.value); ctx.setPref("fam", fam);
    try {
      if (fam === "v4") {
        const s = N.subnet4(inp.value);
        cur = s;
        out.replaceChildren(kvList([
          kv("Network", s.cidr, { big: true, mono: true }),
          kv("Address", N.ipv4ToString(s.ip), { mono: true }),
          kv("Subnet mask", N.ipv4ToString(s.mask), { mono: true }), kv("Wildcard", N.ipv4ToString(s.wildcard), { mono: true }),
          kv("Broadcast", s.prefix >= 31 ? "— (none for /31 and /32)" : N.ipv4ToString(s.broadcast), { mono: true }),
          kv("Usable hosts", s.prefix === 32 ? "1 (single host)" : s.prefix === 31 ? "2 (point-to-point link)" : fmtN(s.usable)),
          kv("Host range", `${N.ipv4ToString(s.first)} – ${N.ipv4ToString(s.last)}`, { mono: true }),
          kv("Total addresses", fmtN(s.total)), kv("Type", s.kind), kv("Class (historic)", s.cls),
          kv("Hex", "0x" + s.ip.toString(16).padStart(8, "0"), { mono: true }), kv("Decimal", String(s.ip), { mono: true }),
          kv("Reverse DNS", `${N.ipv4ToString(s.ip).split(".").reverse().join(".")}.in-addr.arpa`, { mono: true })]),
          h("details", h("summary", "Binary"), h("pre.code.wbx-bin", `Address  ${N.toBinary32(s.ip)}\nMask     ${N.toBinary32(s.mask)}\nNetwork  ${N.toBinary32(s.network)}\nBroadcast${N.toBinary32(s.broadcast)}`)));
      } else {
        const s = N.subnet6(inp.value);
        cur = s;
        out.replaceChildren(kvList([
          kv("Network", s.cidr, { big: true, mono: true }),
          kv("Compressed", s.compressed, { mono: true }), kv("Expanded", s.expanded, { mono: true }),
          kv("First address", N.ipv6Compress(s.network), { mono: true }), kv("Last address", N.ipv6Compress(s.last), { mono: true }),
          kv("Prefix mask", s.mask, { mono: true }),
          kv("Addresses", s.prefix <= 64 ? `2^${128 - s.prefix} = ${N.fmtBig(s.count)}` : N.fmtBig(s.count)),
          s.prefix <= 64 && s.prefix >= 32 ? kv("/64 networks inside", N.fmtBig(1n << BigInt(64 - s.prefix))) : null,
          kv("Type", s.kind), s.v4 ? kv("Embedded IPv4", s.v4, { mono: true }) : null,
          kv("Reverse DNS", s.expanded.replace(/:/g, "").split("").reverse().join(".") + ".ip6.arpa", { mono: true })].filter(Boolean)));
      }
      err.show("");
    } catch (e) { cur = null; err.show(e.message); out.replaceChildren(); }
    runCheck(); runSplit();
  };
  inp.oninput = debounce(run, 120); check.oninput = runCheck; splitBy.oninput = debounce(runSplit, 150);
  const splitCard = card(h("h3", "Split into subnets"), h("div.row.wrap", h("span", "Split into"), splitBy, h("span", "subnets")), splitOut);
  const cheat = h("details.card", h("summary", "IPv4 prefix cheat sheet"),
    table([["Prefix", "Mask", "Addresses", "Usable"], ...Array.from({ length: 25 }, (_, i) => { const p = 8 + i, s = N.subnet4({ ip: 0, prefix: p }); return ["/" + p, N.ipv4ToString(s.mask), fmtN(s.total), fmtN(s.usable)]; })], { cls: "wbx-tbl" }));
  const setFam = (f) => { fam = f; inp.value = ctx.pref(f, f === "v4" ? "192.168.1.10/24" : "2001:db8:abcd:12::1/64"); splitCard.hidden = cheat.hidden = f !== "v4"; run(); };
  setFam(fam);
  return h("div.stack.wbx-fit",
    seg([["v4", "IPv4"], ["v6", "IPv6"]], fam, setFam, "Address family"),
    inp, h("p.small.muted", "e.g. 10.0.0.5/8, 172.16.4.1 255.255.240.0, 2001:db8::1/48"), err, out,
    card(h("h3", "Check an address"), check, checkOut), splitCard, cheat);
}

/* ============================================================ chmod */
export function chmod(ctx) {
  let mode = N.parseOctal(fromInput(ctx, "mode", "755").replace(/[^0-7]/g, "").slice(0, 4) || "755");
  const oct = input({ class: "input mono big-input", "aria-label": "Octal", inputmode: "numeric", style: "max-width:160px" });
  const sym = input({ class: "input mono big-input", "aria-label": "Symbolic", style: "max-width:220px" });
  const err = errorBox(), cmds = h("div.kvs"), warn = h("div");
  const grid = h("div.wbx-chmod");
  const boxes = [];
  const who = [["Owner (u)", 6], ["Group (g)", 3], ["Others (o)", 0]];
  grid.append(h("div"), h("b", "Read"), h("b", "Write"), h("b", "Execute"));
  for (const [label, shift] of who) {
    grid.append(h("b", label));
    for (const [bit] of [[4], [2], [1]]) {
      const cb = h("input", { type: "checkbox", "aria-label": `${label} ${bit === 4 ? "read" : bit === 2 ? "write" : "execute"}`, onchange: () => { mode ^= bit << shift; update("box"); } });
      boxes.push([cb, bit << shift]); grid.append(h("label.wbx-cb", cb));
    }
  }
  const specials = [[0o4000, "setuid", "Runs as the file's owner"], [0o2000, "setgid", "Runs as the group / new files inherit the group"], [0o1000, "sticky", "Only owners can delete files in this folder"]].map(([b, l, d]) => {
    const cb = h("input", { type: "checkbox", onchange: () => { mode ^= b; update("box"); } });
    boxes.push([cb, b]);
    return h("label.wbx-special", cb, h("span", h("b", l), " ", h("span.muted.small", d)));
  });
  const update = (from) => {
    ctx.setPref("mode", N.modeToOctal(mode));
    for (const [cb, b] of boxes) cb.checked = !!(mode & b);
    if (from !== "oct") oct.value = N.modeToOctal(mode);
    if (from !== "sym") sym.value = N.modeToSymbolic(mode);
    cmds.replaceChildren(kv("Command", `chmod ${N.modeToOctal(mode)} file`, { mono: true }), kv("Symbolic command", `chmod ${N.modeToUGO(mode)} file`, { mono: true }),
      kv("ls -l shows", "-" + N.modeToSymbolic(mode), { mono: true }), kv("Recursive", `chmod -R ${N.modeToOctal(mode)} folder`, { mono: true }));
    const w = [];
    if (mode & 0o2) w.push("Anyone on the system can change this file (world-writable).");
    if ((mode & 0o4000) && (mode & 0o2)) w.push("setuid plus world-writable is a serious security risk.");
    if ((mode & 0o777) === 0o777) w.push("777 gives everyone full control. It's rarely the right fix.");
    if (!(mode & 0o400)) w.push("The owner can't read this file.");
    warn.replaceChildren(...w.map((x) => h("p.warn-text", "⚠ " + x)));
    err.show("");
  };
  oct.oninput = () => { try { mode = N.parseOctal(oct.value); update("oct"); } catch (e) { err.show(e.message); } };
  sym.oninput = () => { try { mode = N.symbolicToMode(sym.value); update("sym"); } catch (e) { err.show(e.message); } };
  update();
  const presets = [["644", "Files (owner edits, all read)"], ["755", "Programs & folders"], ["600", "Private file (keys)"], ["700", "Private folder/script"], ["664", "Shared group file"], ["775", "Shared group folder"], ["400", "Read-only (SSH key)"], ["1777", "Shared temp folder (/tmp)"], ["777", "Everyone everything ⚠"]];
  return h("div.stack.narrow.wbx-fit",
    h("div.row.wrap", field("Octal", oct), field("Symbolic", sym)), err,
    h("div.table-wrap", grid), h("div.stack", specials),
    warn, cmds,
    h("h3", "Common permissions"),
    h("div.chips.wrap-chips", presets.map(([o, l]) => h("button.chip", { type: "button", title: l, onclick: () => { mode = N.parseOctal(o); update(); } }, `${o} · ${l}`))));
}

/* ============================================================ CSS generators */
const hexA = (hex, a) => { const c = C.parseColor(hex) || { r: 0, g: 0, b: 0 }; return a >= 1 ? C.toHex({ ...c, a: 1 }) : `rgb(${c.r} ${c.g} ${c.b} / ${+a.toFixed(2)})`; };
const CLIPS = {
  triangle: [[50, 0], [100, 100], [0, 100]], rhombus: [[50, 0], [100, 50], [50, 100], [0, 50]], pentagon: [[50, 0], [100, 38], [82, 100], [18, 100], [0, 38]],
  hexagon: [[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]], star: [[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]],
  arrow: [[0, 20], [60, 20], [60, 0], [100, 50], [60, 100], [60, 80], [0, 80]], chevron: [[75, 0], [100, 50], [75, 100], [0, 100], [25, 50], [0, 0]],
  message: [[0, 0], [100, 0], [100, 75], [75, 75], [75, 100], [50, 75], [0, 75]], cross: [[20, 0], [80, 0], [80, 20], [100, 20], [100, 80], [80, 80], [80, 100], [20, 100], [20, 80], [0, 80], [0, 20], [20, 20]],
};
export function cssgen(ctx) {
  let tab = ctx.pref("tab", "shadow");
  const st = ctx.pref("st", {
    shadow: [{ x: 0, y: 8, blur: 24, spread: -4, color: "#000000", a: 0.25, inset: false }, { x: 0, y: 2, blur: 6, spread: 0, color: "#000000", a: 0.12, inset: false }],
    radius: { linked: true, tl: 16, tr: 16, br: 16, bl: 16, ellipse: false, v: 16, unit: "px" },
    clip: { shape: "hexagon", pts: CLIPS.hexagon.map((p) => p.slice()), circle: 50, inset: 10, round: 0 },
    text: [{ x: 2, y: 2, blur: 4, color: "#000000", a: 0.5 }],
    tf: { rotate: 0, scale: 100, skewX: 0, skewY: 0, tx: 0, ty: 0, blur: 0, brightness: 100, contrast: 100, grayscale: 0, hue: 0, saturate: 100, sepia: 0, invert: 0 },
  });
  const save = () => ctx.setPref("st", st);
  const panel = h("div.stack"), preview = h("div.wbx-stage"), code = h("pre.code.mono.wbx-code");
  const ctrl = (label, min, max, step, get, set, unit = "") => {
    const v = h("span.muted", ` ${get()}${unit}`);
    return h("label.field.wbx-ctrl", h("span", label, v), range(min, max, step, get(), (x) => { set(x); v.textContent = ` ${x}${unit}`; save(); draw(); }, label));
  };
  const colorIn = (get, set, label) => h("input.color-in", { type: "color", value: get(), "aria-label": label, oninput: (e) => { set(e.target.value); save(); draw(); } });
  const layerUI = (list, mk, fields) => {
    const box = h("div.stack");
    const rebuild = () => box.replaceChildren(...list.map((L, i) => card(h("div.row", h("b.grow", `Layer ${i + 1}`),
      list.length > 1 ? btn("delete", "Remove", () => { list.splice(i, 1); save(); rebuild(); draw(); }, "ghost sm") : null), fields(L))),
    btn("add", "Add layer", () => { list.push(mk()); save(); rebuild(); draw(); }, "ghost sm"));
    rebuild();
    return box;
  };
  let target = h("div.wbx-box");
  const css = () => {
    if (tab === "shadow") return `box-shadow: ${st.shadow.map((s) => `${s.inset ? "inset " : ""}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${hexA(s.color, s.a)}`).join(",\n            ")};`;
    if (tab === "radius") {
      const r = st.radius, u = r.unit, c = r.linked ? [r.tl] : [r.tl, r.tr, r.br, r.bl];
      return `border-radius: ${c.map((x) => x + u).join(" ")}${r.ellipse ? " / " + r.v + u : ""};`;
    }
    if (tab === "clip") {
      const c = st.clip;
      if (c.shape === "circle") return `clip-path: circle(${c.circle}% at 50% 50%);`;
      if (c.shape === "ellipse") return `clip-path: ellipse(${c.circle}% ${Math.round(c.circle * 0.7)}% at 50% 50%);`;
      if (c.shape === "inset") return `clip-path: inset(${c.inset}%${c.round ? ` round ${c.round}px` : ""});`;
      return `clip-path: polygon(${c.pts.map(([x, y]) => `${Math.round(x)}% ${Math.round(y)}%`).join(", ")});`;
    }
    if (tab === "text") return `text-shadow: ${st.text.map((s) => `${s.x}px ${s.y}px ${s.blur}px ${hexA(s.color, s.a)}`).join(", ")};`;
    const t = st.tf, tr = [], fl = [];
    if (t.tx || t.ty) tr.push(`translate(${t.tx}px, ${t.ty}px)`);
    if (t.rotate) tr.push(`rotate(${t.rotate}deg)`);
    if (t.scale !== 100) tr.push(`scale(${t.scale / 100})`);
    if (t.skewX || t.skewY) tr.push(`skew(${t.skewX}deg, ${t.skewY}deg)`);
    if (t.blur) fl.push(`blur(${t.blur}px)`);
    for (const [k, n, d, u] of [["brightness", "brightness", 100, "%"], ["contrast", "contrast", 100, "%"], ["grayscale", "grayscale", 0, "%"], ["hue", "hue-rotate", 0, "deg"], ["saturate", "saturate", 100, "%"], ["sepia", "sepia", 0, "%"], ["invert", "invert", 0, "%"]]) if (t[k] !== d) fl.push(`${n}(${t[k]}${u})`);
    return [tr.length ? `transform: ${tr.join(" ")};` : "", fl.length ? `filter: ${fl.join(" ")};` : ""].filter(Boolean).join("\n") || "/* no changes yet */";
  };
  const handles = h("div.wbx-handles");
  function draw() {
    const c = css();
    code.textContent = c;
    target.removeAttribute("style");
    for (const line of c.split(";")) { const m = /^\s*([a-z-]+):\s*([\s\S]+)$/.exec(line); if (m) target.style.setProperty(m[1], m[2].trim()); }
    if (tab === "clip") {
      const poly = !["circle", "ellipse", "inset"].includes(st.clip.shape);
      handles.hidden = !poly;
      if (poly) handles.replaceChildren(...st.clip.pts.map((p, i) => {
        const d = h("span.wbx-h", { style: { left: p[0] + "%", top: p[1] + "%" }, tabindex: "0", "aria-label": `Point ${i + 1}` });
        d.addEventListener("pointerdown", (e) => {
          e.preventDefault(); d.setPointerCapture(e.pointerId);
          const move = (ev) => {
            const r = handles.getBoundingClientRect();
            p[0] = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)); p[1] = Math.max(0, Math.min(100, ((ev.clientY - r.top) / r.height) * 100));
            d.style.left = p[0] + "%"; d.style.top = p[1] + "%"; code.textContent = css(); target.style.clipPath = css().replace(/^clip-path:\s*|;$/g, "");
          };
          const up = () => { d.removeEventListener("pointermove", move); d.removeEventListener("pointerup", up); st.clip.shape = "custom"; save(); };
          d.addEventListener("pointermove", move); d.addEventListener("pointerup", up);
        });
        return d;
      }));
    }
  }
  const panels = {
    shadow: () => layerUI(st.shadow, () => ({ x: 0, y: 4, blur: 12, spread: 0, color: "#000000", a: 0.2, inset: false }), (L) => h("div.wbx-grid",
      ctrl("X", -50, 50, 1, () => L.x, (v) => (L.x = v), "px"), ctrl("Y", -50, 50, 1, () => L.y, (v) => (L.y = v), "px"),
      ctrl("Blur", 0, 100, 1, () => L.blur, (v) => (L.blur = v), "px"), ctrl("Spread", -50, 50, 1, () => L.spread, (v) => (L.spread = v), "px"),
      ctrl("Opacity", 0, 1, 0.01, () => L.a, (v) => (L.a = v)),
      h("div.row", colorIn(() => L.color, (v) => (L.color = v), "Shadow colour"), toggle("Inset", L.inset, (v) => { L.inset = v; save(); draw(); })))),
    radius: () => {
      const r = st.radius, box = h("div.stack");
      const build = () => box.replaceChildren(
        h("div.row.wrap", toggle("Same for all corners", r.linked, (v) => { r.linked = v; save(); build(); draw(); }), toggle("Elliptical", r.ellipse, (v) => { r.ellipse = v; save(); build(); draw(); }),
          seg([["px", "px"], ["%", "%"]], r.unit, (v) => { r.unit = v; save(); build(); draw(); }, "Unit")),
        h("div.wbx-grid", ...(r.linked ? [ctrl("All corners", 0, r.unit === "%" ? 50 : 200, 1, () => r.tl, (v) => (r.tl = r.tr = r.br = r.bl = v), r.unit)] :
          [["tl", "Top left"], ["tr", "Top right"], ["br", "Bottom right"], ["bl", "Bottom left"]].map(([k, l]) => ctrl(l, 0, r.unit === "%" ? 50 : 200, 1, () => r[k], (v) => (r[k] = v), r.unit))),
          r.ellipse ? ctrl("Vertical radius", 0, r.unit === "%" ? 50 : 200, 1, () => r.v, (v) => (r.v = v), r.unit) : null));
      build();
      return box;
    },
    clip: () => {
      const c = st.clip, box = h("div.stack");
      const build = () => box.replaceChildren(
        h("div.chips.wrap-chips", [...Object.keys(CLIPS), "circle", "ellipse", "inset"].map((k) => h("button.chip" + (c.shape === k ? ".on" : ""), { type: "button", onclick: () => { c.shape = k; if (CLIPS[k]) c.pts = CLIPS[k].map((p) => p.slice()); save(); build(); draw(); } }, k))),
        c.shape === "circle" || c.shape === "ellipse" ? ctrl("Size", 10, 70, 1, () => c.circle, (v) => (c.circle = v), "%") : null,
        c.shape === "inset" ? h("div.wbx-grid", ctrl("Inset", 0, 45, 1, () => c.inset, (v) => (c.inset = v), "%"), ctrl("Round", 0, 80, 1, () => c.round, (v) => (c.round = v), "px")) : null,
        !["circle", "ellipse", "inset"].includes(c.shape) ? h("p.small.muted", "Drag the dots on the preview to reshape the polygon.") : null);
      build();
      return box;
    },
    text: () => layerUI(st.text, () => ({ x: 0, y: 0, blur: 8, color: "#2f6fed", a: 0.8 }), (L) => h("div.wbx-grid",
      ctrl("X", -30, 30, 1, () => L.x, (v) => (L.x = v), "px"), ctrl("Y", -30, 30, 1, () => L.y, (v) => (L.y = v), "px"),
      ctrl("Blur", 0, 50, 1, () => L.blur, (v) => (L.blur = v), "px"), ctrl("Opacity", 0, 1, 0.01, () => L.a, (v) => (L.a = v)),
      colorIn(() => L.color, (v) => (L.color = v), "Shadow colour"))),
    tf: () => { const t = st.tf; return h("div.stack", h("h3", "Transform"), h("div.wbx-grid",
      ctrl("Rotate", -180, 180, 1, () => t.rotate, (v) => (t.rotate = v), "°"), ctrl("Scale", 10, 200, 1, () => t.scale, (v) => (t.scale = v), "%"),
      ctrl("Skew X", -45, 45, 1, () => t.skewX, (v) => (t.skewX = v), "°"), ctrl("Skew Y", -45, 45, 1, () => t.skewY, (v) => (t.skewY = v), "°"),
      ctrl("Move X", -100, 100, 1, () => t.tx, (v) => (t.tx = v), "px"), ctrl("Move Y", -100, 100, 1, () => t.ty, (v) => (t.ty = v), "px")),
      h("h3", "Filter"), h("div.wbx-grid",
        ctrl("Blur", 0, 20, 0.5, () => t.blur, (v) => (t.blur = v), "px"), ctrl("Brightness", 0, 200, 1, () => t.brightness, (v) => (t.brightness = v), "%"),
        ctrl("Contrast", 0, 200, 1, () => t.contrast, (v) => (t.contrast = v), "%"), ctrl("Saturate", 0, 300, 1, () => t.saturate, (v) => (t.saturate = v), "%"),
        ctrl("Grayscale", 0, 100, 1, () => t.grayscale, (v) => (t.grayscale = v), "%"), ctrl("Sepia", 0, 100, 1, () => t.sepia, (v) => (t.sepia = v), "%"),
        ctrl("Hue rotate", 0, 360, 1, () => t.hue, (v) => (t.hue = v), "°"), ctrl("Invert", 0, 100, 1, () => t.invert, (v) => (t.invert = v), "%")),
      btn("sort", "Reset", () => { Object.assign(t, { rotate: 0, scale: 100, skewX: 0, skewY: 0, tx: 0, ty: 0, blur: 0, brightness: 100, contrast: 100, grayscale: 0, hue: 0, saturate: 100, sepia: 0, invert: 0 }); save(); show(); }, "ghost sm")); },
  };
  function show() {
    ctx.setPref("tab", tab);
    target = tab === "text" ? h("div.wbx-text", "FreeTools") : h("div.wbx-box" + (tab === "clip" ? ".wbx-clipbox" : ""));
    preview.replaceChildren(h("div.wbx-target", target, tab === "clip" ? handles : null));
    panel.replaceChildren(panels[tab]());
    draw();
  }
  show();
  return h("div.stack.wbx-fit",
    seg([["shadow", "Box shadow"], ["radius", "Border radius"], ["clip", "Clip path"], ["text", "Text shadow"], ["tf", "Transform & filter"]], tab, (v) => { tab = v; show(); }, "Generator"),
    h("div.wbx-gen", h("div.stack.wbx-gen-side", preview, code, h("div.row.wrap", copyBtn(() => code.textContent, "Copy CSS", "primary"))), panel));
}

/* ============================================================ palette generator */
export async function palettegen(ctx) {
  let base = C.parseColor(fromInput(ctx, "base", "#2f6fed")) || C.parseColor("#2f6fed");
  let mode = ctx.pref("mode", "analogous");
  let cols = ctx.pref("cols", null), locks = [];
  let saved = await ctx.saved.get("palettes", []);
  const picker = h("input.color-in", { type: "color", "aria-label": "Base colour" });
  const text = input({ class: "input mono", "aria-label": "Base colour", style: "max-width:170px" });
  const swatches = h("div.wbx-swatches"), grid = h("div.wbx-min"), savedBox = h("div.wbx-min");
  const randomColor = () => C.toHex(C.oklchToRgb(0.45 + Math.random() * 0.45, 0.05 + Math.random() * 0.17, Math.random() * 360));
  const gen = () => {
    if (mode === "random") {
      const prev = cols || [];
      cols = Array.from({ length: 5 }, (_, i) => (locks[i] && prev[i] ? prev[i] : randomColor()));
    } else { cols = C.harmony(base, mode); locks = []; }
    ctx.setPref("cols", cols); ctx.setPref("mode", mode); ctx.setPref("base", C.toHex(base));
    render();
  };
  const fmt = (hex) => {
    const c = C.parseColor(hex), hsl = C.rgbToHsl(c), k = C.rgbToCmyk(c), lab = C.rgbToLab(c), lch = C.rgbToLch(c), r = (x) => Math.round(x);
    return [["HEX", hex], ["RGB", `rgb(${c.r} ${c.g} ${c.b})`], ["HSL", `hsl(${r(hsl.h)} ${r(hsl.s)}% ${r(hsl.l)}%)`], ["CMYK", `${r(k.c)}, ${r(k.m)}, ${r(k.y)}, ${r(k.k)}`],
      ["LAB", `lab(${r(lab.l)}% ${r(lab.a)} ${r(lab.b)})`], ["LCH", `lch(${r(lch.l)}% ${r(lch.c)} ${r(lch.h)})`]];
  };
  const render = () => {
    picker.value = C.toHex({ ...base, a: 1 }); if (document.activeElement !== text) text.value = C.toHex(base);
    swatches.replaceChildren(...cols.map((hex, i) => {
      const c = C.parseColor(hex), fg = C.contrast(c, { r: 255, g: 255, b: 255 }) >= 4.5 ? "#fff" : "#111";
      return h("div.wbx-sw",
        h("button.wbx-sw-c", { type: "button", style: { background: hex, color: fg }, title: "Copy " + hex, onclick: () => copyText(hex) }, h("span.mono", hex.toUpperCase())),
        h("div.wbx-sw-meta", ...fmt(hex).slice(1).map(([l, v]) => h("div.wbx-f", { role: "button", tabindex: "0", title: "Copy", onclick: () => copyText(v) }, h("b", l), " ", h("span.mono", v)))),
        h("div.row.wbx-sw-act",
          mode === "random" ? h("button.icon-btn.sm" + (locks[i] ? ".on" : ""), { type: "button", "aria-pressed": String(!!locks[i]), "aria-label": locks[i] ? "Unlock colour" : "Lock colour", title: locks[i] ? "Locked" : "Lock", onclick: () => { locks[i] = !locks[i]; render(); }, html: locks[i] ? '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h2c0-1.66 1.34-3 3-3s3 1.34 3 3v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z"/></svg>' }) : null,
          h("button.icon-btn.sm", { type: "button", "aria-label": "Use as base colour", title: "Use as base", onclick: () => { base = c; if (mode === "random") mode = "analogous"; modeSeg.value = mode; gen(); }, html: '<svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>' })));
    }));
    // contrast grid (plus white & black)
    const all = [...cols, "#ffffff", "#000000"];
    grid.replaceChildren(h("div.table-wrap", h("table.tbl.wbx-cgrid",
      h("thead", h("tr", h("th", "Text ↓ / Bg →"), all.map((b) => h("th", h("span.wbx-dot", { style: { background: b } }), b.toUpperCase())))),
      h("tbody", all.map((f) => h("tr", h("th", h("span.wbx-dot", { style: { background: f } }), f.toUpperCase()), all.map((b) => {
        if (f === b) return h("td.muted", "—");
        const r = C.contrast(C.parseColor(f), C.parseColor(b)), w = C.wcag(r);
        return h("td", { style: { background: b, color: f } }, h("div.wbx-cr", r.toFixed(2)), h("div.wbx-cb", w.aaaNormal ? "AAA" : w.aaNormal ? "AA" : w.aaLarge ? "AA large" : "✗"));
      })))))));
  };
  const renderSaved = () => savedBox.replaceChildren(saved.length ? h("div.list", saved.map((p, i) => h("div.item",
    h("button.wbx-mini", { type: "button", "aria-label": "Load palette", onclick: () => { cols = p.cols.slice(); mode = "random"; locks = cols.map(() => true); modeSeg.value = mode; ctx.setPref("cols", cols); render(); } }, p.cols.map((c) => h("span", { style: { background: c } }))),
    h("div.meta", h("div.title", p.name), h("div.sub.mono", p.cols.join(" "))),
    btn("delete", "Remove", () => { saved.splice(i, 1); ctx.saved.set("palettes", saved); renderSaved(); }, "ghost sm")))) : emptyNote("Saved palettes appear here (on this device)."));
  const exportAs = (kind) => {
    const names = cols.map((_, i) => `color-${i + 1}`);
    if (kind === "css") return `:root {\n${cols.map((c, i) => `  --${names[i]}: ${c};`).join("\n")}\n}`;
    if (kind === "scss") return cols.map((c, i) => `$${names[i]}: ${c};`).join("\n");
    if (kind === "json") return JSON.stringify(Object.fromEntries(cols.map((c, i) => [names[i], c])), null, 2);
    return cols.join(", ");
  };
  picker.oninput = () => { base = C.parseColor(picker.value); if (mode === "random") { mode = "analogous"; modeSeg.value = mode; } gen(); };
  text.oninput = () => { const c = C.parseColor(text.value); if (c) { base = c; if (mode !== "random") gen(); } };
  const modeSeg = select([["complementary", "Complementary"], ["analogous", "Analogous"], ["triadic", "Triadic"], ["split", "Split complementary"], ["tetradic", "Tetradic"], ["monochromatic", "Monochromatic"], ["shades", "Tints & shades"], ["random", "Random (lockable)"]], mode, (v) => { mode = v; gen(); }, { "aria-label": "Harmony", style: "max-width:220px" });
  ctx.key(" ", "Shuffle the palette", () => { if (mode !== "random") { mode = "random"; modeSeg.value = mode; } gen(); });
  if (!cols || mode !== "random") gen(); else render();
  renderSaved();
  return h("div.stack.wbx-fit",
    h("div.row.wrap", picker, text, modeSeg, btn("shuffle", "Shuffle", () => { if (mode !== "random") { mode = "random"; modeSeg.value = mode; } gen(); haptic("tap"); }, "primary")),
    h("p.small.muted", "Random palettes: lock the colours you like and shuffle the rest (Space on a keyboard). Harmonies are computed in OKLCH so lightness stays even."),
    swatches,
    h("div.row.wrap", copyBtn(() => exportAs("css"), "Copy CSS variables"), copyBtn(() => exportAs("scss"), "Copy SCSS"), copyBtn(() => exportAs("json"), "Copy JSON"),
      btn("star", "Save palette", async () => { saved.unshift({ name: new Date().toLocaleString(), cols: cols.slice() }); saved = saved.slice(0, 50); await ctx.saved.set("palettes", saved); renderSaved(); toast("Palette saved on this device"); }, "ghost sm")),
    h("h3", "Contrast grid (WCAG)"), h("p.small.muted", "Each cell is text in the row colour on the column colour. AA needs 4.5:1 for body text, 3:1 for large text."), grid,
    h("h3", "Saved palettes"), savedBox);
}

/* ============================================================ regex library */
const RX = [
  ["Email address", "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "g", "Practical check for normal addresses.", "Full RFC 5322 is far more permissive; confirm by sending an email.", "ada@example.com, bad@, grace.hopper+navy@mail.co.uk"],
  ["URL (http/https)", "https?:\\/\\/[^\\s/$.?#].[^\\s]*", "gi", "Links starting with http:// or https://.", "Trailing punctuation like ) or . may be included.", "See https://example.com/path?q=1 or http://x.org."],
  ["Domain name", "\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}\\b", "gi", "Host names like sub.example.co.uk.", "Doesn't check that the domain exists.", "example.com mail.server.co.uk not_a_domain"],
  ["IPv4 address", "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b", "g", "Four numbers 0-255 separated by dots.", "", "192.168.1.1 256.1.1.1 10.0.0.254"],
  ["IPv6 address (common forms)", "(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|::(?:[0-9a-fA-F]{1,4}:){0,5}[0-9a-fA-F]{1,4}|::1?", "g", "Full and :: compressed IPv6 addresses.", "Validate exactly with the IP subnet calculator.", "2001:db8::1 fe80::1 ::1"],
  ["MAC address", "\\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\\b", "g", "Six hex pairs with : or -.", "", "00:1A:2B:3C:4D:5E 00-1a-2b-3c-4d-5e"],
  ["UUID", "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b", "gi", "UUID v1-v8 with hyphens.", "", "550e8400-e29b-41d4-a716-446655440000"],
  ["Hex colour", "#(?:[0-9a-fA-F]{3,4}){1,2}\\b", "g", "#rgb, #rgba, #rrggbb, #rrggbbaa.", "", "#fff #2f6fed #12345678 #12"],
  ["ISO date (YYYY-MM-DD)", "\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b", "g", "Dates like 2026-12-31.", "Accepts 2026-02-31; check real dates in code.", "2026-12-31 2026-13-01"],
  ["US date (MM/DD/YYYY)", "\\b(?:0?[1-9]|1[0-2])\\/(?:0?[1-9]|[12]\\d|3[01])\\/\\d{4}\\b", "g", "Month first.", "", "12/31/2026 1/5/2025"],
  ["European date (DD/MM/YYYY)", "\\b(?:0?[1-9]|[12]\\d|3[01])[\\/.](?:0?[1-9]|1[0-2])[\\/.]\\d{4}\\b", "g", "Day first, / or . separators.", "", "31/12/2026 05.01.2025"],
  ["Time 24-hour", "\\b(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b", "g", "HH:MM or HH:MM:SS.", "", "09:30 23:59:59 24:00"],
  ["Time 12-hour", "\\b(?:1[0-2]|0?[1-9]):[0-5]\\d\\s?(?:[AaPp][Mm])\\b", "g", "With AM/PM.", "", "9:30 am 12:00PM"],
  ["Phone number (E.164)", "\\+[1-9]\\d{6,14}\\b", "g", "International format like +14155550123.", "Real numbers vary; use a phone library for validation.", "+14155550123 +442071838750"],
  ["US ZIP code", "\\b\\d{5}(?:-\\d{4})?\\b", "g", "12345 or 12345-6789.", "", "90210 10001-1234"],
  ["UK postcode", "\\b[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}\\b", "gi", "Like SW1A 1AA.", "Shape only.", "SW1A 1AA, M1 1AE, EC1A1BB"],
  ["Canadian postal code", "\\b[ABCEGHJ-NPRSTVXY]\\d[ABCEGHJ-NPRSTV-Z] ?\\d[ABCEGHJ-NPRSTV-Z]\\d\\b", "gi", "Like K1A 0B1.", "", "K1A 0B1 H0H0H0"],
  ["Credit card number (shape)", "\\b(?:\\d[ -]?){12,18}\\d\\b", "g", "13-19 digits, spaces/dashes allowed. Matches are Luhn-checked below.", "Never paste real card numbers into websites; this runs on your device only.", "4111 1111 1111 1111 4111 1111 1111 1112"],
  ["IBAN (shape)", "\\b[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\\b", "g", "Country code, check digits, account.", "Doesn't verify the mod-97 checksum.", "GB82 WEST 1234 5698 7654 32 DE89370400440532013000"],
  ["Semantic version", "\\bv?(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?\\b", "g", "1.2.3, 2.0.0-beta.1+build.5.", "", "v1.2.3 2.0.0-rc.1 1.2"],
  ["URL slug", "^[a-z0-9]+(?:-[a-z0-9]+)*$", "gm", "lowercase-words-with-dashes (one per line).", "", "my-blog-post\nNot A Slug\nanother-one"],
  ["Username", "^[a-zA-Z][a-zA-Z0-9_.-]{2,19}$", "gm", "3-20 chars, starts with a letter.", "", "ada_l\n1bad\ngrace.hopper"],
  ["Strong password rule", "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{12,}$", "gm", "12+ chars with lower, upper, digit and symbol.", "Length matters more than rules; a long passphrase is better.", "Tr0ub4dor&3xyz\npassword"],
  ["HTML tag", "<\\/?([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*>", "g", "Opening/closing tags; group 1 = tag name.", "Don't parse HTML with regex for anything serious.", "<p class=\"x\">Hi</p><br/>"],
  ["Markdown link", "\\[([^\\]]+)\\]\\(([^)\\s]+)(?:\\s+\"([^\"]*)\")?\\)", "g", "[text](url \"title\").", "", "See [FreeTools](https://example.com \"tools\")."],
  ["Hashtag", "(?:^|\\s)#([\\p{L}\\p{N}_]+)", "gu", "Words starting with #.", "", "Loving #FreeTools and #privacy!"],
  ["@mention", "(?:^|\\s)@([A-Za-z0-9_]{1,30})", "g", "@username.", "", "Thanks @ada and @grace_h"],
  ["Leading/trailing spaces", "^\\s+|\\s+$", "gm", "Whitespace at line starts/ends (replace with nothing to trim).", "", "  padded line  \nclean"],
  ["Repeated word", "\\b(\\w+)\\s+\\1\\b", "gi", "\"the the\" typos.", "", "This is the the test."],
  ["Integer", "-?\\b\\d+\\b", "g", "Whole numbers.", "", "-12 0 42 3.14"],
  ["Decimal number", "-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?", "g", "Decimals and scientific notation.", "", "3.14 -0.5 6.02e23 7"],
  ["Number with thousands separators", "\\b\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?\\b", "g", "1,234,567.89.", "", "1,234 12,345,678.9 1234"],
  ["Base64 string", "^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$", "gm", "Standard Base64 (one per line).", "", "SGVsbG8=\nnot base64!"],
  ["JWT", "\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*", "g", "header.payload.signature starting with eyJ.", "", "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc"],
  ["Latitude, longitude", "[-+]?(?:[1-8]?\\d(?:\\.\\d+)?|90(?:\\.0+)?),\\s*[-+]?(?:180(?:\\.0+)?|(?:1[0-7]\\d|[1-9]?\\d)(?:\\.\\d+)?)", "g", "Decimal degrees pair.", "", "51.5074, -0.1278 and 91, 10"],
  ["File extension", "\\.([A-Za-z0-9]+)$", "gm", "Group 1 = extension (one file per line).", "", "photo.jpeg\narchive.tar.gz"],
  ["Windows path", "^[A-Za-z]:\\\\(?:[^\\\\/:*?\"<>|\\r\\n]+\\\\)*[^\\\\/:*?\"<>|\\r\\n]*$", "gm", "C:\\folder\\file.txt.", "", "C:\\Users\\Ada\\notes.txt\n/not/windows"],
  ["Unix path", "^\\/(?:[^\\/\\0]+\\/?)*$", "gm", "Absolute POSIX paths.", "", "/usr/local/bin\nrelative/path"],
  ["YouTube video ID", "(?:youtu\\.be\\/|youtube\\.com\\/(?:watch\\?v=|embed\\/|shorts\\/))([\\w-]{11})", "g", "Group 1 = 11-char ID.", "", "https://youtu.be/dQw4w9WgXcQ https://www.youtube.com/watch?v=abcdefghijk"],
  ["Emoji (most)", "\\p{Extended_Pictographic}", "gu", "Pictographic emoji characters.", "", "Hi 👋 there 🎉!"],
  ["Non-ASCII characters", "[^\\x00-\\x7F]", "g", "Finds accents, curly quotes, emoji…", "", "café “quotes” naïve"],
];
const luhn = (s) => { const d = s.replace(/\D/g, ""); let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return d.length >= 12 && sum % 10 === 0; };
export function regexlib(ctx) {
  let sel = Math.min(RX.length - 1, ctx.pref("sel", 0));
  const q = input({ type: "search", placeholder: `Search ${RX.length} patterns…`, "aria-label": "Search patterns" });
  const list = h("div.list.wbx-rxlist"), detail = h("div.stack");
  const test = textarea({ rows: 4, "aria-label": "Test text" });
  const view = h("div.preview.mono"), info = h("div.small.muted"), extra = h("div");
  const runTest = () => {
    const [, p, f] = RX[sel];
    let re; try { re = new RegExp(p, f.includes("g") ? f : f + "g"); } catch (e) { view.textContent = e.message; return; }
    let html = "", last = 0, n = 0; const t = test.value, found = [];
    for (const m of t.matchAll(re)) { if (m[0] === "") continue; n++; found.push(m[0]); html += escHTML(t.slice(last, m.index)) + `<mark>${escHTML(m[0])}</mark>`; last = m.index + m[0].length; if (n > 2000) break; }
    view.innerHTML = html + escHTML(t.slice(last));
    info.textContent = `${n} match${n === 1 ? "" : "es"}`;
    extra.replaceChildren(RX[sel][0].startsWith("Credit card") && found.length ? h("div.stack", ...found.map((x) => h("div.small", h("span.mono", x), " → ", luhn(x) ? h("b.good", "passes Luhn check") : h("b", { style: "color:var(--danger,#c62828)" }, "fails Luhn check")))) : null);
  };
  const showDetail = () => {
    ctx.setPref("sel", sel);
    const [name, p, f, desc, caveat, sample] = RX[sel];
    test.value = sample;
    detail.replaceChildren(card(h("h3", name), h("pre.code.mono.wbx-rx", `/${p}/${f}`), h("p", desc), caveat ? h("p.small.muted", "Note: " + caveat) : null,
      h("div.row.wrap", copyBtn(p, "Copy pattern", "primary"), copyBtn(`/${p}/${f}`, "Copy as /regex/"), copyBtn(`new RegExp(${JSON.stringify(p)}, ${JSON.stringify(f)})`, "Copy as JS"),
        btn("build", "Open in Regex tester", () => { prefs.set("regex.pat", p); prefs.set("regex.flags", f); prefs.set("regex.text", test.value); location.hash = "#/regex"; }, "ghost sm")),
      field("Try it", test), info, view, extra));
    runTest();
    renderList();
  };
  const renderList = () => {
    const t = norm(q.value.trim());
    list.replaceChildren(...RX.map((r, i) => [r, i]).filter(([r]) => !t || norm(r[0] + " " + r[3]).includes(t)).map(([r, i]) =>
      h("button.item" + (i === sel ? ".on" : ""), { type: "button", onclick: () => { sel = i; showDetail(); detail.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, h("span.meta", h("span.title", r[0]), h("span.sub.mono.ellipsis", r[1])))));
  };
  test.oninput = debounce(runTest, 80);
  q.oninput = renderList;
  showDetail();
  return h("div.wbx-rxwrap.wbx-fit", h("div.stack", q, list), detail);
}

/* ============================================================ date formats */
export function dateformats(ctx) {
  const inp = input({ value: fromInput(ctx, "v", String(Math.floor(Date.now() / 1000))), class: "input mono big-input", "aria-label": "Date or timestamp" });
  let kind = "auto";
  const tzs = (() => { try { return ["UTC", ...Intl.supportedValuesOf("timeZone")]; } catch { return ["UTC"]; } })();
  let tz = ctx.pref("tz", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const err = errorBox(), out = h("div.kvs"), det = h("div.small.muted");
  const rel = (ms) => { const s = (ms - Date.now()) / 1000, rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }), a = Math.abs(s);
    return a < 60 ? rtf.format(Math.round(s), "second") : a < 3600 ? rtf.format(Math.round(s / 60), "minute") : a < 86400 ? rtf.format(Math.round(s / 3600), "hour") : a < 86400 * 60 ? rtf.format(Math.round(s / 86400), "day") : a < 86400 * 730 ? rtf.format(Math.round(s / 86400 / 30.44), "month") : rtf.format(Math.round(s / 86400 / 365.25), "year"); };
  const run = () => {
    ctx.setPref("v", inp.value); ctx.setPref("tz", tz);
    try {
      const { ms, kind: k } = F.parseAny(inp.value, kind);
      if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) throw new Error("That's outside the range of dates this can show.");
      err.show("");
      det.textContent = kind === "auto" ? `Read as: ${(F.INPUT_KINDS.find(([x]) => x === k) || [, { isoweek: "ISO week date", ordinal: "Ordinal date", dotnetjson: ".NET JSON date" }[k] || "date"])[1]}` : "";
      out.replaceChildren(
        kv(`In ${tz.replace(/_/g, " ")}`, new Date(ms).toLocaleString(undefined, { timeZone: tz, dateStyle: "full", timeStyle: "long" }), { big: true }),
        kv("Relative", rel(ms)),
        ...F.formatAll(ms, tz).map(([, l, v]) => kv(l, v, { mono: true })));
    } catch (e) { err.show(e.message); out.replaceChildren(); det.textContent = ""; }
  };
  inp.oninput = debounce(run, 120);
  run();
  return h("div.stack.wbx-fit",
    field("Date or number", inp),
    h("div.row.wrap",
      select(F.INPUT_KINDS, kind, (v) => { kind = v; run(); }, { "aria-label": "Input type", style: "max-width:220px" }),
      select(tzs.map((z) => [z, z.replace(/_/g, " ")]), tz, (v) => { tz = v; run(); }, { "aria-label": "Time zone", style: "max-width:240px" }),
      btn("timer", "Now", () => { inp.value = new Date().toISOString(); run(); }, "ghost sm")),
    det, err, out,
    h("p.small.muted", "Tap any line to copy it. Excel serials use the chosen zone's wall-clock time; Excel's 1900 system includes its famous fake 29 February 1900. GPS time includes the 18 leap seconds."));
}

/* ============================================================ barcode */
export function barcode(ctx) {
  const o = ctx.pref("o", { sym: "code128", x: 2, height: 80, quiet: 10, text: true, check39: false, dark: "#000000", light: "#ffffff" });
  const val = input({ value: fromInput(ctx, "val", SYMBOLOGIES[o.sym].sample), class: "input mono big-input", "aria-label": "Value to encode" });
  const box = h("div.wbx-bc"), err = errorBox(), info = h("div.small.muted");
  const batch = textarea({ rows: 5, placeholder: "One value per line", "aria-label": "Batch values" });
  let svg = "";
  const save = () => ctx.setPref("o", o);
  const encode = (v) => SYMBOLOGIES[o.sym].fn(v, o.sym === "code39" ? { check: o.check39 } : undefined);
  const opts = () => ({ x: o.x, height: o.height, quiet: o.quiet, text: o.text, dark: o.dark, light: o.light });
  const run = () => {
    ctx.setPref("val", val.value); save();
    try {
      const c = encode(val.value);
      svg = barcodeSVG(c, opts());
      box.innerHTML = svg;
      err.show("");
      info.textContent = `${SYMBOLOGIES[o.sym].name} · ${c.modules.length} modules${c.added ? ` · check digit ${c.text.slice(-1)} added` : ""}${c.check != null ? ` · checksum value ${c.check}` : ""}`;
    } catch (e) { svg = ""; box.replaceChildren(); err.show(e.message); info.textContent = ""; }
  };
  const toPNG = (s) => new Promise((res) => {
    const img = new Image(), url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
    img.onload = async () => { const k = 2, cv = makeCanvas(img.width * k, img.height * k), g = cv.getContext("2d"); g.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); res(await canvasToBlob(cv)); };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
  const fname = (v) => `${o.sym}-${String(v).replace(/[^\w-]+/g, "_").slice(0, 40) || "barcode"}`;
  val.oninput = debounce(run, 80);
  run();
  return h("div.stack.wbx-fit",
    h("div.row.wrap", select(Object.entries(SYMBOLOGIES).map(([k, s]) => [k, s.name]), o.sym, (v) => { const wasSample = Object.values(SYMBOLOGIES).some((s) => s.sample === val.value); o.sym = v; if (wasSample || !val.value) val.value = SYMBOLOGIES[v].sample; run(); }, { "aria-label": "Barcode type", style: "max-width:220px" })),
    val, err, h("div.wbx-bc-wrap", box), info,
    h("div.row.wrap",
      btn("download", "SVG", () => svg && downloadBlob(new Blob([svg], { type: "image/svg+xml" }), fname(val.value) + ".svg"), "primary"),
      btn("download", "PNG", async () => { if (!svg) return; const b = await toPNG(svg); if (b) downloadBlob(b, fname(val.value) + ".png"); else toast("Couldn't make the PNG."); }, "ghost"),
      copyBtn(() => svg, "Copy SVG code")),
    h("details.card", h("summary", "Style"),
      h("div.wbx-grid",
        h("label.field", h("span", "Bar width (px)"), range(1, 5, 1, o.x, (v) => { o.x = v; run(); }, "Bar width")),
        h("label.field", h("span", "Height (px)"), range(30, 200, 5, o.height, (v) => { o.height = v; run(); }, "Height")),
        h("label.field", h("span", "Quiet zone (modules)"), range(0, 20, 1, o.quiet, (v) => { o.quiet = v; run(); }, "Quiet zone")),
        h("div.row", h("input.color-in", { type: "color", value: o.dark, "aria-label": "Bar colour", oninput: (e) => { o.dark = e.target.value; run(); } }), h("input.color-in", { type: "color", value: o.light, "aria-label": "Background", oninput: (e) => { o.light = e.target.value; run(); } }))),
      h("div.row.wrap", toggle("Show text", o.text, (v) => { o.text = v; run(); }), toggle("Code 39 check character (mod 43)", o.check39, (v) => { o.check39 = v; run(); })),
      h("p.small.muted", "Scanners need a quiet zone (about 10 bars wide) and dark bars on a light background.")),
    card(h("h3", "Many at once"), batch,
      btn("download", "Download all as ZIP", async () => {
        const lines = batch.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (!lines.length) return toast("Type one value per line first.");
        const files = [], bad = [];
        for (const v of lines.slice(0, 500)) { try { files.push({ name: fname(v) + ".svg", data: barcodeSVG(encode(v), opts()) }); } catch (e) { bad.push(`${v}: ${e.message}`); } }
        if (files.length) downloadBlob(new Blob([await makeZip(files)], { type: "application/zip" }), "barcodes.zip");
        toast(`${files.length} barcode${files.length === 1 ? "" : "s"} saved${bad.length ? `; ${bad.length} skipped (${bad[0]})` : ""}.`, { ms: 6000 });
      }, "ghost"), h("p.small.muted", "Each line becomes an SVG in the same style. Up to 500.")));
}
