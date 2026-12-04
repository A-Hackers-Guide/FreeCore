// My plants: a list of what you grow (kept on this device only,
// localStorage freeweather.plants) and what each needs in the next 36 hours:
// fleece or bring in for frost and cold, shade and water in heat, stakes in
// gales, and whether to water or let the rain do it. A home-screen card shows
// up only when something needs doing.
import { h, icon, iconBtn, dialog, toast, uid } from "../core/core.js";
import { T, tTime, tDay, store, units, tempUnit, P, W } from "./wx.js";
import { nextHours } from "./model.js";
import { pageHead, placeLine, loading, empty } from "./ui.js";
import { PLANT_TYPES, plantCare, needsAction } from "./plants.js";

export const myPlants = () => store.get("plants", []);
const savePlants = (a) => store.set("plants", a);
const LEVEL = ["Fine", "Keep an eye", "Act today", "Urgent"];
const COLOR = ["#1fa463", "#e6b800", "#f08c2e", "#e5484d"];

const rowsFor = (fc) => nextHours(fc, 48);

export async function plantDialog(p = null) {
  const u = units();
  const cur = p || { id: uid(), type: "tender", name: "", cold: null, pot: false };
  const type = h("select.input", { "aria-label": "Kind of plant" }, PLANT_TYPES.map((t) => h("option", { value: t.id, selected: t.id === cur.type }, `${t.name} (${T(t.cold)})`)));
  const name = h("input.input", { value: cur.name || "", placeholder: "Optional name, e.g. Balcony tomatoes", maxlength: 50 });
  const toU = (c) => (c == null ? "" : Math.round(u.temp === "f" ? c * 1.8 + 32 : c));
  const fromU = (v) => (v === "" || v == null ? null : u.temp === "f" ? ((+v - 32) * 5) / 9 : +v);
  const cold = h("input.input", { type: "number", inputmode: "numeric", value: String(toU(cur.cold)), placeholder: "Use the default" });
  const pot = h("input", { type: "checkbox", checked: !!cur.pot });
  const body = h("div.stack",
    h("label.field", h("span", "Kind"), type),
    h("label.field", h("span", "Name"), name),
    h("label.field", h("span", `Lowest safe temperature (${tempUnit(u)}), optional`), cold, h("span.small.muted", "Leave empty to use the usual value for this kind of plant.")),
    h("label.row", h("span.grow", "In a pot I can move"), h("span.switch", pot, h("i"))),
    h("p.small.muted", "Saved on this device only."));
  const ok = await dialog({ title: p ? "Edit plant" : "Add a plant", body, actions: [...(p ? [{ label: "Remove", value: "delete", danger: true }] : []), { label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  const all = myPlants();
  if (ok === "delete") { savePlants(all.filter((x) => x.id !== cur.id)); toast("Plant removed."); return true; }
  if (!ok) return false;
  const c = fromU(cold.value.trim());
  const rec = { id: cur.id, type: type.value, name: name.value.trim().slice(0, 50), cold: c != null && isFinite(c) ? Math.max(-40, Math.min(25, c)) : null, pot: pot.checked };
  savePlants(all.some((x) => x.id === rec.id) ? all.map((x) => (x.id === rec.id ? rec : x)) : [...all, rec]);
  toast(p ? "Plant saved." : "Plant added.");
  return true;
}

function careItem(c, tz) {
  const p = c.plant;
  return h("div.item.plant",
    h("span.thumb", { style: { background: COLOR[c.worst] }, "aria-hidden": "true" }),
    h("div.meta",
      h("div.title", p.name, h("span.badge", LEVEL[c.worst])),
      h("div.sub", `Safe to ${T(p.cold)} · lowest at leaf level ${T(c.low)}${c.lowT ? ` around ${tDay(c.lowT, tz)} ${tTime(c.lowT, tz)}` : ""}${p.pot ? " · in a pot" : ""}`),
      c.actions.length ? h("ul.plant-acts", c.actions.map((a) => h("li", h("strong", a.text), a.kind === "cold" ? ` (${T(a.low)} ${tDay(a.t, tz)} ${tTime(a.t, tz)})` : a.kind === "heat" ? ` (${T(a.high)})` : a.kind === "wind" ? ` (gusts ${W(a.gust)})` : a.kind === "water" ? ` (${P(a.rain)} expected)` : ""))) : h("p.small.ok", "Nothing to do.")));
}

export function plantsPage(place, s) {
  if (!s) return loading();
  const fc = s.fc, tz = fc.timezone, plants = myPlants();
  const page = h("div.page.wx-plants", pageHead("My plants", h("button.btn.primary.sm", { type: "button", onclick: async () => { if (await plantDialog()) location.hash = "#/plants?v=" + Date.now().toString(36); } }, h("span", { html: icon("add"), style: "display:contents" }), "Add")), placeLine(place));
  if (!plants.length) {
    page.append(empty("sun", "Add what you grow", "Tell FreeWeather what's in the garden or on the balcony and it warns you before frost, cold, heat or gales reach them, and says when the rain will do the watering.",
      h("button.btn.primary", { type: "button", onclick: async () => { if (await plantDialog()) location.hash = "#/plants?v=" + Date.now().toString(36); } }, "Add a plant")));
  } else {
    const care = plantCare(rowsFor(fc), plants);
    page.append(h("div.list.plant-list", care.map((c) => {
      const it = careItem(c, tz);
      it.append(iconBtn("edit", "Edit " + c.plant.name, async () => { const raw = plants.find((x) => x.id === c.plant.id); if (await plantDialog(raw)) location.hash = "#/plants?v=" + Date.now().toString(36); }));
      return it;
    })));
  }
  page.append(h("p.small.muted", "Leaves and the ground can be 2–3° colder than the air on clear, calm nights, so FreeWeather allows for that. Safe temperatures are rough garden guidance; your own plants may be tougher or more tender."),
    h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/garden" }, h("span", { html: icon("sun"), style: "display:contents" }), "Frost dates & degree days"), h("a.btn.ghost.sm", { href: "#/rules" }, h("span", { html: icon("flag"), style: "display:contents" }), "My alerts")));
  return page;
}

// Home card: only when a plant needs something in the next 36 hours.
export function plantsCard(s) {
  const plants = myPlants();
  if (!plants.length || !s?.fc) return null;
  const care = plantCare(rowsFor(s.fc), plants);
  if (!needsAction(care)) return null;
  const tz = s.fc.timezone, todo = care.filter((c) => c.worst >= 1).slice(0, 3);
  return h("section.card.wx-card.plants-card",
    h("div.card-h", h("h2", "Plants"), h("a.small", { href: "#/plants" }, "All plants")),
    h("ul.plant-acts", todo.map((c) => h("li", h("strong", c.plant.name + ": "), c.actions[0].text, c.actions[0].kind === "cold" ? ` (${T(c.actions[0].low)} around ${tTime(c.actions[0].t, tz)})` : ""))));
}
