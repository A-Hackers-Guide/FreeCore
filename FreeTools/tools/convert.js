// Unit converter and currency converter.
import { h, toast, fmt, online } from "../../core/core.js";
import { CATEGORIES, convert, convertAll } from "../lib/units.js";
import { evaluate } from "../lib/expr.js";
import { btn, field, input, select, seg, kv, kvList, fmtN, copyText, shareRow, ic, parseNum } from "../ui.js";

// Accept "1,5", "12k", or a small sum like "5*12+3".
function readValue(s) {
  const n = parseNum(s);
  if (Number.isFinite(n)) return n;
  try { const v = evaluate(String(s).replace(/,/g, ".")); return Number.isFinite(v) ? v : NaN; } catch { return NaN; }
}

/* ========================================================= unit converter */
const DEFAULT_PAIRS = { length: ["km", "mi"], mass: ["kg", "lb"], volume: ["l", "usgal"], cooking: ["cup", "ml"], temperature: ["c", "f"], speed: ["kph", "mph"], area: ["m2", "ft2"],
  data: ["GB", "GiB"], energy: ["kcal", "kJ"], power: ["kW", "hp"], pressure: ["bar", "psi"], time: ["h", "min"], angle: ["deg", "rad"], fuel: ["l100", "mpgus"], frequency: ["MHz", "Hz"] };
export function units(ctx) {
  let cat = ctx.pref("cat", "length");
  let pairs = ctx.pref("pairs", {});
  const value = input({ value: ctx.pref("value", "1"), inputmode: "decimal", class: "input big-input", "aria-label": "Value" });
  const fromSel = h("div"), toSel = h("div");
  const result = h("div.conv-result", { role: "button", tabindex: "0", title: "Copy", onclick: () => copyText(result.dataset.v || "") });
  const formula = h("div.small.muted");
  const all = h("div.kvs.kvs-grid");
  let from, to;
  const opts = () => Object.entries(CATEGORIES[cat].units).map(([id, u]) => [id, `${u.name} (${u.sym})`]);
  function build() {
    const p = pairs[cat] || DEFAULT_PAIRS[cat];
    [from, to] = p;
    fromSel.replaceChildren(select(opts(), from, (v) => { from = v; save(); calc(); }, { "aria-label": "From unit" }));
    toSel.replaceChildren(select(opts(), to, (v) => { to = v; save(); calc(); }, { "aria-label": "To unit" }));
    calc();
  }
  const save = () => { pairs[cat] = [from, to]; ctx.setPref("pairs", pairs); ctx.setPref("cat", cat); };
  function calc() {
    ctx.setPref("value", value.value);
    const v = readValue(value.value);
    const U = CATEGORIES[cat].units;
    if (!Number.isFinite(v)) { result.textContent = "—"; all.replaceChildren(); return; }
    const r = convert(v, cat, from, to);
    // 0 L/100 km has no mpg equivalent, -500 K isn't a temperature: say so instead of ∞ / NaN.
    if (!Number.isFinite(r) || (cat === "temperature" && convert(v, cat, from, "k") < -1e-9)) {
      result.dataset.v = ""; result.textContent = "—";
      formula.textContent = cat === "temperature" ? "That's colder than absolute zero (0 K)." : "No equivalent for this value.";
      all.replaceChildren(); return;
    }
    const txt = fmtN(r, { sig: 10 });
    result.dataset.v = txt;
    result.replaceChildren(h("span.cr-n", txt), h("span.cr-u", " " + U[to].sym));
    const one = convert(1, cat, from, to);
    formula.textContent = U[from].to || U[to].to ? `${fmtN(v)} ${U[from].sym} = ${txt} ${U[to].sym}` : `1 ${U[from].sym} = ${fmtN(one, { sig: 10 })} ${U[to].sym}`;
    all.replaceChildren(...convertAll(v, cat, from).filter((x) => x.id !== from).map((x) => kv(x.name, Number.isFinite(x.value) ? `${fmtN(x.value, { sig: 8 })} ${x.sym}` : "—")));
  }
  value.oninput = calc;
  const cats = seg(Object.entries(CATEGORIES).map(([id, c]) => [id, c.name]), cat, (c) => { cat = c; ctx.setPref("cat", c); build(); }, "Category");
  build();
  return h("div.stack.conv",
    cats,
    h("div.conv-grid",
      field("Value", value),
      field("From", fromSel),
      h("button.icon-btn.swap", { type: "button", "aria-label": "Swap units", onclick: () => { [from, to] = [to, from]; save(); build(); }, html: '<svg viewBox="0 0 24 24"><path d="M16 17.01V10h-2v7.01h-3L15 21l4-3.99h-3zM9 3 5 6.99h3V14h2V6.99h3L9 3z"/></svg>' }),
      field("To", toSel)),
    result, formula,
    shareRow(() => formula.textContent),
    h("details.conv-all", { open: ctx.pref("allOpen", false), ontoggle: (e) => ctx.setPref("allOpen", e.target.open) }, h("summary", "All units"), all));
}

/* ======================================================= currency converter */
const RATE_TTL = 12 * 3600 * 1000;
async function fetchRates() {
  const get = async (url, ms = 9000) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url, { signal: c.signal, referrerPolicy: "no-referrer", credentials: "omit" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    finally { clearTimeout(t); }
  };
  try {
    const j = await get("https://open.er-api.com/v6/latest/USD");
    if (j.result === "success" && j.rates) return { rates: j.rates, at: (j.time_last_update_unix || Date.now() / 1000) * 1000, source: "ExchangeRate-API (open.er-api.com)" };
  } catch {}
  const j = await get("https://api.frankfurter.dev/v1/latest?base=USD");
  return { rates: { USD: 1, ...j.rates }, at: Date.parse(j.date + "T16:00:00Z") || Date.now(), source: "Frankfurter (European Central Bank)" };
}
const POPULAR = ["USD", "EUR", "GBP", "JPY", "CNY", "INR", "CAD", "AUD", "CHF", "MXN", "BRL", "KRW", "SEK", "NOK", "NZD", "SGD", "HKD", "ZAR", "TRY", "PLN"];
export async function currency(ctx) {
  let data = await ctx.saved.get("rates", null);
  const status = h("div.small.muted.rate-status");
  const amount = input({ value: ctx.pref("amount", "100"), inputmode: "decimal", class: "input big-input", "aria-label": "Amount" });
  let from = ctx.pref("from", guessCurrency()), to = ctx.pref("to", from === "EUR" ? "USD" : "EUR");
  let compare = ctx.pref("compare", ["USD", "EUR", "GBP", "JPY", "CAD", "AUD"]);
  const fromWrap = h("div"), toWrap = h("div");
  const result = h("div.conv-result", { role: "button", tabindex: "0", title: "Copy", onclick: () => copyText(result.dataset.v || "") });
  const rateLine = h("div.small.muted");
  const list = h("div.kvs");
  const names = (() => { try { return new Intl.DisplayNames(undefined, { type: "currency" }); } catch { return null; } })();
  const nameOf = (c) => { try { return names ? names.of(c) : c; } catch { return c; } };
  const fmtCur = (v, c) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: c, maximumFractionDigits: v < 1 ? 6 : 2 }).format(v); } catch { return fmtN(v) + " " + c; } };
  function options() {
    const codes = Object.keys(data.rates).sort();
    return [{ group: "Popular", items: POPULAR.filter((c) => data.rates[c]).map((c) => [c, `${c} · ${nameOf(c)}`]) }, { group: "All currencies", items: codes.map((c) => [c, `${c} · ${nameOf(c)}`]) }];
  }
  function build() {
    if (!data) return;
    fromWrap.replaceChildren(select(options(), from, (v) => { from = v; ctx.setPref("from", v); calc(); }, { "aria-label": "From currency" }));
    toWrap.replaceChildren(select(options(), to, (v) => { to = v; ctx.setPref("to", v); calc(); }, { "aria-label": "To currency" }));
    calc();
  }
  function calc() {
    ctx.setPref("amount", amount.value);
    if (!data) return;
    const v = readValue(amount.value);
    const R = data.rates;
    if (!R[from] || !R[to] || !Number.isFinite(v)) { result.textContent = "—"; result.dataset.v = ""; return; }
    const r = (v / R[from]) * R[to];
    result.dataset.v = r.toFixed(r < 1 ? 6 : 2);
    result.replaceChildren(h("span.cr-n", fmtCur(r, to)));
    rateLine.textContent = `1 ${from} = ${fmtN(R[to] / R[from], { sig: 6 })} ${to} · 1 ${to} = ${fmtN(R[from] / R[to], { sig: 6 })} ${from}`;
    list.replaceChildren(...compare.filter((c) => c !== from && R[c]).map((c) => {
      const row = kv(`${c} · ${nameOf(c)}`, fmtCur((v / R[from]) * R[c], c));
      row.append(h("button.icon-btn.sm.rm", { type: "button", "aria-label": "Remove " + c, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
        onclick: (e) => { e.stopPropagation(); compare = compare.filter((x) => x !== c); ctx.setPref("compare", compare); calc(); } }));
      return row;
    }));
  }
  const showStatus = () => {
    if (!data) { status.textContent = online() ? "Loading exchange rates…" : "You're offline and no rates are saved yet. Connect once to download them."; return; }
    status.textContent = `Rates from ${data.source}, updated ${fmt.ago(data.at)}${Date.now() - data.at > 2 * 86400000 ? " (old: connect to refresh)" : ""}. For information only.`;
  };
  async function refresh(force) {
    if (!online()) { showStatus(); return; }
    if (!force && data && Date.now() - (data.fetched || 0) < RATE_TTL) return;
    try { const d = await fetchRates(); data = { ...d, fetched: Date.now() }; await ctx.saved.set("rates", data); build(); if (force) toast("Rates updated"); }
    catch { if (force || !data) toast("Couldn't download rates right now."); }
    showStatus();
  }
  amount.oninput = calc;
  showStatus();
  if (data) build();
  refresh(false);
  const addSel = h("div");
  const renderAdd = () => { if (!data) return; addSel.replaceChildren(select([["", "Add a currency to compare…"], ...Object.keys(data.rates).sort().filter((c) => !compare.includes(c)).map((c) => [c, `${c} · ${nameOf(c)}`])], "", (c) => { if (c) { compare.push(c); ctx.setPref("compare", compare); calc(); renderAdd(); } }, { "aria-label": "Add currency" })); };
  setTimeout(renderAdd, 0);
  ctx.every(2000, () => { if (data && !addSel.firstChild) renderAdd(); });
  return h("div.stack.conv",
    h("div.conv-grid", field("Amount", amount), field("From", fromWrap),
      h("button.icon-btn.swap", { type: "button", "aria-label": "Swap currencies", onclick: () => { [from, to] = [to, from]; ctx.setPref("from", from); ctx.setPref("to", to); build(); }, html: '<svg viewBox="0 0 24 24"><path d="M16 17.01V10h-2v7.01h-3L15 21l4-3.99h-3zM9 3 5 6.99h3V14h2V6.99h3L9 3z"/></svg>' }),
      field("To", toWrap)),
    result, rateLine,
    shareRow(() => `${amount.value} ${from} = ${result.textContent}`),
    h("h3", "Compare"), list, addSel,
    h("div.row.wrap", status, btn("history", "Refresh rates", () => refresh(true), "ghost sm")));
}
function guessCurrency() {
  const r = (navigator.language || "en-US").split("-")[1] || "US";
  const map = { US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", CN: "CNY", IN: "INR", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", BR: "BRL", MX: "MXN", KR: "KRW", ZA: "ZAR", TR: "TRY", SG: "SGD", HK: "HKD", RU: "RUB", IL: "ILS", CZ: "CZK", HU: "HUF" };
  const euro = ["DE", "FR", "IT", "ES", "NL", "BE", "AT", "IE", "PT", "FI", "GR", "SK", "SI", "LT", "LV", "EE", "LU", "MT", "CY", "HR"];
  return map[r] || (euro.includes(r) ? "EUR" : "USD");
}
