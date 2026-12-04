// FreeTools round 7: password encryption for text and files, paper / envelope / photo sizes, and a
// net worth tally. Logic lives in lib/r7.js (unit-tested in tests/r7-new.test.mjs). Nothing leaves the device.
import { h, debounce, downloadBlob, toast, confirmDialog } from "../../core/core.js";
import * as R from "../lib/r7.js";
import { btn, field, input, textarea, seg, toggle, kv, kvList, copyBtn, card, emptyNote, errorBox, select, num, parseNum, dropZone, readBytes, baseName, table, disclaimer, fmtN } from "../ui.js";
import { passwordStrength } from "../lib/q5.js";

/* ====================================================== encrypt / decrypt */
export function encrypt(ctx) {
  let mode = ctx.pref("mode", "text");
  const pw = input({ type: "password", autocomplete: "new-password", "aria-label": "Password", placeholder: "A long password or passphrase" });
  const pw2 = input({ type: "password", autocomplete: "new-password", "aria-label": "Repeat the password", placeholder: "Type it again" });
  const show = toggle("Show password", false, (v) => { pw.type = pw2.type = v ? "text" : "password"; });
  const meter = h("div.small.muted", { "aria-live": "polite" });
  pw.addEventListener("input", () => { const s = pw.value ? passwordStrength(pw.value) : null; meter.textContent = s ? `Password strength: ${s.label}${s.score < 3 ? ". Anyone who gets the encrypted copy can try guesses offline, so make it long." : ""}` : ""; });
  const err = errorBox(), status = h("div.small.muted", { role: "status" });
  const plain = textarea({ rows: 6, "aria-label": "Text to encrypt", placeholder: "Your private note…" });
  const coded = textarea({ rows: 6, "aria-label": "Encrypted text", placeholder: "Encrypted text appears here, or paste some to decrypt", class: "input ta mono" });
  const busy = async (label, f) => {
    err.show(""); status.textContent = label;
    await new Promise((r) => setTimeout(r, 20));
    try { await f(); } catch (e) { err.show(e.message || String(e)); } finally { status.textContent = ""; }
  };
  const needPw = (twice) => {
    if (!pw.value) throw new Error("Type a password first.");
    if (twice && pw2.value !== pw.value) throw new Error("The two passwords don't match.");
  };
  const textBox = h("div.stack",
    field("Text", plain),
    h("div.row.wrap", btn("shield", "Encrypt ↓", () => busy("Encrypting…", async () => { needPw(true); if (!plain.value) throw new Error("Type the text to encrypt."); coded.value = await R.encryptText(plain.value, pw.value); toast("Encrypted. Send it any way you like; only the password opens it.", { ms: 2500 }); }), "primary"),
      btn("shield", "Decrypt ↑", () => busy("Decrypting…", async () => { needPw(false); plain.value = await R.decryptText(coded.value, pw.value); toast("Decrypted.", { ms: 1500 }); }), "ghost")),
    field("Encrypted", coded),
    h("div.row.wrap", copyBtn(() => coded.value, "Copy encrypted"), copyBtn(() => plain.value, "Copy text")));
  const fileList = h("div.stack");
  const fileBox = h("div.stack",
    dropZone({ multiple: true, label: "Choose files to encrypt or decrypt", hint: "Files ending in .enc are decrypted; others are encrypted", onFiles: (files) => busy("Working…", async () => {
      for (const f of files) {
        if (f.size > 1.5e9) throw new Error(`${f.name} is over 1.5 GB: too big to handle in the browser.`);
        const bytes = await readBytes(f);
        if (R.isEncrypted(bytes)) {
          needPw(false);
          const r = await R.decryptBytes(bytes, pw.value);
          const name = r.name || baseName(f.name);
          fileList.prepend(h("div.row.wrap", h("span.grow.ellipsis", `Decrypted: ${name}`), btn("download", "Save", () => downloadBlob(new Blob([r.data]), name), "ghost sm")));
          downloadBlob(new Blob([r.data]), name);
        } else {
          needPw(true);
          const out = await R.encryptBytes(bytes, pw.value, { name: f.name });
          const name = f.name + ".enc";
          fileList.prepend(h("div.row.wrap", h("span.grow.ellipsis", `Encrypted: ${name}`), btn("download", "Save", () => downloadBlob(new Blob([out], { type: "application/octet-stream" }), name), "ghost sm")));
          downloadBlob(new Blob([out], { type: "application/octet-stream" }), name);
        }
      }
    }) }),
    fileList);
  const body = h("div");
  const layout = () => body.replaceChildren(mode === "text" ? textBox : fileBox);
  layout();
  ctx.cleanup(() => { pw.value = pw2.value = ""; });
  return h("div.stack",
    seg([["text", "Text"], ["files", "Files"]], mode, (v) => { mode = v; ctx.setPref("mode", v); err.show(""); layout(); }, "What to encrypt"),
    h("div.grid2", field("Password", pw), field("Repeat password", pw2, "Needed to encrypt, not to decrypt")), show, meter,
    err, status, body,
    disclaimer("AES-256-GCM with a key made from your password (PBKDF2, 600,000 rounds), all on this device. There is no way to recover a forgotten password. The password is never saved."));
}

/* ============================================================ paper sizes */
export function papersizes(ctx) {
  const q = input({ type: "search", value: "", placeholder: "A4, letter, envelope, passport…", "aria-label": "Find a size" });
  const dpi = num({ value: String(ctx.pref("dpi", 300)), "aria-label": "Dots per inch for pixel sizes", inputmode: "numeric" });
  let land = false, unit = ctx.pref("unit", "mm");
  const out = h("div.stack"), near = h("div.stack");
  const wIn = num({ value: "", placeholder: "e.g. 210", "aria-label": "Your width in millimetres" }), hIn = num({ value: "", placeholder: "e.g. 297", "aria-label": "Your height in millimetres" });
  const f = (v, d = 1) => fmtN(v, { max: d });
  const show = (p, i) => {
    const s = R.paperIn(p, { dpi: parseNum(dpi.value), landscape: land });
    const main = unit === "in" ? `${f(s.in[0], 2)} × ${f(s.in[1], 2)} in` : unit === "cm" ? `${f(s.cm[0], 1)} × ${f(s.cm[1], 1)} cm` : `${f(s.mm[0], 1)} × ${f(s.mm[1], 1)} mm`;
    return [p.name + (p.note ? ` · ${p.note}` : ""), main, `${f(s.pt[0], 0)} × ${f(s.pt[1], 0)} pt`, `${s.px[0].toLocaleString()} × ${s.px[1].toLocaleString()} px`];
  };
  const run = () => {
    ctx.setPref("dpi", dpi.value);
    const list = R.findPaper(q.value);
    if (!list.length) { out.replaceChildren(emptyNote(`No size called "${q.value}".`)); }
    else {
      const groups = [...new Set(list.map((p) => p.group))];
      out.replaceChildren(...groups.map((g) => h("div.stack", h("h3", g), table([["Size", "Width × height", "Points", `Pixels at ${R.paperIn(list[0], { dpi: parseNum(dpi.value) }).dpi} dpi`], ...list.filter((p) => p.group === g).map(show)]))));
    }
    const w = parseNum(wIn.value), hh = parseNum(hIn.value);
    const n = R.nearestPaper(w, hh);
    near.replaceChildren(n ? kvList([kv("Closest standard size", `${n.paper.name}${n.off < 1 ? " (exact)" : `, off by ${f(n.off, 1)} mm`}`, { big: true })]) : emptyNote("Type a width and height to find the nearest standard size."));
  };
  for (const el of [q, dpi, wIn, hIn]) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack",
    h("div.grid2", field("Find", q), field("Pixels at (dpi)", dpi, "300 for print, 96 for screens")),
    h("div.row.wrap", seg([["mm", "mm"], ["cm", "cm"], ["in", "inches"]], unit, (v) => { unit = v; ctx.setPref("unit", v); run(); }, "Units"), toggle("Landscape", false, (v) => { land = v; run(); })),
    out,
    card(h("h3", "What size is this?"), h("div.grid2", field("Width (mm)", wIn), field("Height (mm)", hIn)), near));
}

/* ============================================================== net worth */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export async function networth(ctx) {
  const data = (await ctx.saved.get("networth", null)) || { assets: [{ name: "Current account", amount: "" }, { name: "Savings", amount: "" }, { name: "Home", amount: "" }], debts: [{ name: "Mortgage", amount: "" }, { name: "Credit card", amount: "" }], snaps: [] };
  for (const k of ["assets", "debts", "snaps"]) if (!Array.isArray(data[k])) data[k] = [];
  const save = debounce(() => ctx.saved.set("networth", data), 400);
  const money = (c) => (Number.isFinite(c) ? (c < 0 ? "−" : "") + (Math.abs(c) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");
  const out = kvList([]), warn = h("div.small.warn-text", { role: "status" }), hist = h("div.stack");
  const listBox = (key, title, label) => {
    const box = h("div.stack");
    const draw = () => box.replaceChildren(...data[key].map((r, i) => {
      const n = input({ value: r.name, "aria-label": `${label} ${i + 1} name`, placeholder: "Name" }), a = num({ value: r.amount, "aria-label": `${label} ${i + 1} amount`, placeholder: "0" });
      n.addEventListener("input", () => { r.name = n.value; save(); });
      a.addEventListener("input", () => { r.amount = a.value; save(); calc(); });
      return h("div.row.nw-row", n, a, btn("delete", "", () => { data[key].splice(i, 1); save(); draw(); calc(); }, "ghost sm", { "aria-label": `Remove ${r.name || label + " " + (i + 1)}` }));
    }), h("div", btn("add", "Add " + label.toLowerCase(), () => { data[key].push({ name: "", amount: "" }); save(); draw(); box.querySelector(".nw-row:last-of-type input")?.focus(); }, "ghost sm")));
    draw();
    return card(h("h3", title), box);
  };
  const calc = () => {
    const r = R.netWorth(data.assets, data.debts);
    out.replaceChildren(kv("Net worth", money(r.net), { big: true }), kv("Assets", money(r.assets)), kv("Debts", money(r.debts)), r.debtRatio != null ? kv("Debts as a share of assets", fmtN(r.debtRatio * 100, { max: 1 }) + "%") : null);
    const bad = r.badAssets.length + r.badDebts.length;
    warn.textContent = bad ? `${bad} amount${bad === 1 ? " isn't a number" : "s aren't numbers"} and ${bad === 1 ? "is" : "are"} left out.` : "";
    return r;
  };
  const drawHist = () => {
    const t = R.netTrend(data.snaps);
    hist.replaceChildren(
      t.last ? kvList([kv("Since the last snapshot", `${t.last.change >= 0 ? "+" : "−"}${money(Math.abs(t.last.change))} in ${t.last.days} day${t.last.days === 1 ? "" : "s"}`), kv("Since the first", `${t.total.change >= 0 ? "+" : "−"}${money(Math.abs(t.total.change))} in ${t.total.days} days`)]) : null,
      data.snaps.length ? table([["Date", "Net worth", ""], ...data.snaps.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 60).map((s) => [s.date, money(s.net), btn("delete", "", async () => { if (await confirmDialog("Delete this snapshot?", s.date, "Delete", true)) { data.snaps.splice(data.snaps.indexOf(s), 1); save(); drawHist(); } }, "ghost sm", { "aria-label": "Delete snapshot " + s.date })])]) : emptyNote("Save a snapshot now and then (say, monthly) to see how it changes."));
  };
  calc(); drawHist();
  return h("div.stack", listBox("assets", "What you own", "Asset"), listBox("debts", "What you owe", "Debt"), out, warn,
    h("div.row.wrap", btn("check", "Save today's snapshot", () => { const r = calc(); const d = today(); data.snaps = data.snaps.filter((s) => s.date !== d); data.snaps.push({ date: d, net: r.net, assets: r.assets, debts: r.debts }); data.snaps = data.snaps.slice(-500); save(); drawHist(); toast("Snapshot saved on this device."); }, "primary"),
      copyBtn(() => { const r = calc(); return `Net worth ${money(r.net)} (assets ${money(r.assets)}, debts ${money(r.debts)}) on ${today()}`; }, "Copy summary")),
    card(h("h3", "History"), hist),
    disclaimer("Use today's values: what you'd get if you sold, and what you'd pay to clear each debt. Kept on this device only."));
}
