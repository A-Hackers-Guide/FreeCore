// "My alerts": rules you write ("frost tonight", "gusts over 60 km/h
// tomorrow") checked on the device whenever the forecast updates and every
// few minutes while FreeWeather is open. Saved in localStorage
// freeweather.rules (in suite backups); which ones already fired today in
// freeweather.rulesFired.
import { h, icon, iconBtn, dialog, toast, confirmDialog, uid, haptic, clear, notify } from "../core/core.js";
import { withTabLock } from "./alerts.js";
import * as W from "./wx.js";
import { store, tTime, tDay } from "./wx.js";
import { METRICS, WINDOWS, PRESETS, metricById, evaluate, describe, due, pruneFired, normalizeRule } from "./rules.js";
import { pageHead, placeLine, empty } from "./ui.js";

export const allRules = () => (Array.isArray(store.get("rules", [])) ? store.get("rules", []) : []).map((r, i) => normalizeRule(r, "r" + i));
const saveRules = (a) => store.set("rules", a.slice(0, 40));

// Unit-aware formatting / parsing of rule values (stored in base units).
const fmts = () => ({ temp: (c) => W.T(c), mm: (x) => W.P(x), cm: (x) => W.S(x), wind: (x) => W.W(x), dist: (x) => W.D(x) });
function toUser(kind, v) {
  const u = W.units();
  if (kind === "temp") return Math.round(W.tempVal(v, u) * 10) / 10;
  if (kind === "wind") return Math.round(W.windVal(v, u));
  if (kind === "mm") return u.precip === "in" ? Math.round((v / 25.4) * 100) / 100 : v;
  if (kind === "cm") return u.precip === "in" ? Math.round((v / 2.54) * 10) / 10 : v;
  if (kind === "dist") return u.dist === "mi" ? Math.round((v / 1609.344) * 10) / 10 : Math.round(v / 100) / 10;
  return v;
}
function fromUser(kind, x) {
  const u = W.units(), n = +x;
  if (kind === "temp") return u.temp === "f" ? ((n - 32) * 5) / 9 : n;
  if (kind === "wind") return { kmh: n, mph: n * 1.609344, ms: n * 3.6, kn: n * 1.852, bft: [0, 3, 9, 16, 24, 34, 44, 56, 68, 82, 96, 110, 120][Math.max(0, Math.min(12, n | 0))] }[u.wind];
  if (kind === "mm") return u.precip === "in" ? n * 25.4 : n;
  if (kind === "cm") return u.precip === "in" ? n * 2.54 : n;
  if (kind === "dist") return u.dist === "mi" ? n * 1609.344 : n * 1000;
  return n;
}
const unitOf = (kind) => { const u = W.units(); return { temp: W.tempUnit(u), wind: W.windUnit(u), mm: W.precipUnit(u), cm: u.precip === "in" ? "in" : "cm", pct: "%", uv: "", aqi: "", dist: u.dist === "mi" ? "mi" : "km", none: "" }[kind]; };

export async function ruleDialog(rule = null) {
  const r = rule || { id: uid(), name: "", metric: "temp_below", value: 0, window: "tonight", on: true };
  const metric = h("select.input", { "aria-label": "When" }, METRICS.map((m) => h("option", { value: m.id, selected: m.id === r.metric }, m.label)));
  const val = h("input.input", { type: "number", step: "any", inputmode: "decimal", "aria-label": "Value" });
  const unit = h("span.small.muted.rule-unit");
  const win = h("select.input", { "aria-label": "Window" }, WINDOWS.map(([id, l]) => h("option", { value: id, selected: id === r.window }, l)));
  const name = h("input.input", { value: r.name, placeholder: "Optional name, e.g. Cover the tomatoes", maxlength: 60 });
  const sync = (init) => { const m = metricById(metric.value); val.hidden = m.kind === "none"; unit.textContent = unitOf(m.kind); if (!init) val.value = String(toUser(m.kind, m.def)); };
  metric.addEventListener("change", () => sync(false));
  val.value = String(toUser(metricById(r.metric).kind, r.value));
  sync(true);
  const body = h("div.stack.rule-edit",
    h("label.field", h("span", "Alert me when"), metric), h("div.row", val, unit), h("label.field", h("span", "Time window"), win), h("label.field", h("span", "Name"), name),
    h("p.small.muted", "Checked against the forecast for the place you're viewing, whenever FreeWeather is open. Each rule notifies at most once a day per place."));
  const ok = await dialog({ title: rule ? "Edit alert" : "New alert", body, actions: [...(rule ? [{ label: "Delete", value: "delete", danger: true }] : []), { label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  const list = allRules();
  if (ok === "delete") { if (await confirmDialog("Delete this alert?", describe(r, fmts()), "Delete", true)) { saveRules(list.filter((x) => x.id !== r.id)); toast("Alert deleted."); return true; } return false; }
  if (!ok) return false;
  const m = metricById(metric.value);
  const rec = normalizeRule({ id: r.id, name: name.value.trim(), metric: m.id, value: m.kind === "none" ? m.def : Math.round(fromUser(m.kind, val.value) * 100) / 100, window: win.value, on: r.on }, r.id);
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) list[i] = rec; else list.push(rec);
  saveRules(list);
  haptic("success");
  toast("Alert saved.");
  return true;
}

export function rulesPage(place, s) {
  const page = h("div.page.wx-rules", pageHead("My alerts", h("button.btn.primary.sm", { type: "button", onclick: () => ruleDialog().then((ok) => ok && draw()) }, h("span", { html: icon("add"), style: "display:contents" }), "New alert")), placeLine(place));
  const list = h("div.stack"), presets = h("div.chips");
  page.append(h("p.small.muted", "Your own conditions, checked on this device. Notifications need permission and FreeWeather open (a tab or the installed app); otherwise they appear here and on the Alerts page."), list,
    h("section.card.stack", h("h3", "Quick add"), presets),
    h("p.small.muted", h("a", { href: "#/alerts" }, "Official and automatic alerts →")));
  function draw() {
    const rules = allRules(), f = fmts(), tz = s?.fc?.timezone;
    clear(list).append(...(rules.length ? rules.map((r) => {
      const hit = s ? evaluate(r, s.fc, s.aq) : null;
      const sw = h("input", { type: "checkbox", checked: r.on, "aria-label": "On", onchange: () => { saveRules(allRules().map((x) => (x.id === r.id ? { ...x, on: sw.checked } : x))); draw(); } });
      return h("div.card.rule-row" + (hit && r.on ? ".hit" : ""),
        h("span.rule-ic", { html: icon(hit && r.on ? "warning" : "check") }),
        h("div.grow", h("strong", r.name || describe(r, f)), r.name ? h("div.small.muted", describe(r, f)) : null,
          h("div.small" + (hit ? ".rule-hit" : ".muted"), !r.on ? "Off" : hit ? `Yes: ${metricById(r.metric).kind === "none" ? "" : f[metricById(r.metric).kind]?.(hit.v) ?? hit.v} around ${tDay(hit.t, tz)} ${tTime(hit.t, tz)}` : s ? "Not in the current forecast" : "")),
        h("span.switch", sw, h("i")),
        iconBtn("edit", "Edit", () => ruleDialog(r).then((ok) => ok && draw())));
    }) : [empty("warning", "No alerts yet", "Add one below, like frost tonight or rain in the next hour.")]));
    presets.replaceChildren(...PRESETS.map((p) => h("button.chip", { type: "button", onclick: () => { saveRules([...allRules(), normalizeRule({ ...p, id: uid() })]); toast(`Added "${p.name}".`); draw(); } }, h("span", { html: icon("add"), style: "display:contents" }), p.name)));
  }
  draw();
  return page;
}

// Active rule hits for a place, as alert banners for the Alerts page.
export function ruleAlerts(place, s) {
  if (!s?.fc) return [];
  const f = fmts(), tz = s.fc.timezone;
  return due(allRules(), place, s.fc, s.aq, {}).map(({ rule, hit }) => ({ id: "rule:" + rule.id, level: "advisory", mine: true, title: rule.name || describe(rule, f), icon: "flag",
    text: `Your alert: ${describe(rule, f)}. First around ${tDay(hit.t, tz)} ${tTime(hit.t, tz)}.`, start: hit.t }));
}

// Notify new hits (once per rule, place and local day), in ONE tab only:
// the check runs under a cross-tab lock and re-reads what already fired.
export function checkRules(place, s) {
  if (!place || !s?.fc) return;
  if (!allRules().length) return;
  return withTabLock("rules", async () => {
    const rules = allRules();
    const fired = pruneFired(store.get("rulesFired", {}));
    const fresh = due(rules, place, s.fc, s.aq, fired).filter((x) => x.fresh);
    if (!fresh.length) return;
    for (const { key } of fresh.slice(0, 3)) fired[key] = Date.now();
    store.set("rulesFired", fired); // claim before showing, so no other tab repeats it
    const f = fmts(), tz = s.fc.timezone;
    for (const { rule, hit, key } of fresh.slice(0, 3)) {
      const title = `${rule.name || "Your alert"} · ${place.name}`, body = `${describe(rule, f)}: around ${tDay(hit.t, tz)} ${tTime(hit.t, tz)}.`;
      let shown = false;
      if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
        try { shown = await notify(title, { body, tag: "wx-rule-" + key, url: location.href.split("#")[0] + "#/rules", fallback: false }); } catch {}
      }
      if (!shown) toast(`${title}: ${body}`, { ms: 9000, action: "View", onAction: () => { location.hash = "#/rules"; } });
    }
  });
}
