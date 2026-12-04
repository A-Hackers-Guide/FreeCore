// Trip cost estimate for driving routes: fuel or electricity used and what it
// costs, from your own vehicle numbers. Everything is stored on this device
// (localStorage) and nothing is fetched: there is no fuel price feed.
import { h, dialog, toast, settings } from "../core/core.js";
import { app, ico } from "./ui.js";
import { COST_UNITS, tripCost, costText } from "./tripcalc.js";
export { COST_UNITS, energyFor, tripCost, costText } from "./tripcalc.js";

export const vehicle = () => app.store.get("vehicle", null);
export const costModes = ["car", "truck", "scooter"];

// The line under a driving route ("Fuel ≈ 4.2 L · 7.35"), or a prompt to set it up.
export function costLine(route, mode) {
  if (!costModes.includes(mode)) return null;
  const v = vehicle();
  const c = v ? tripCost(route.distance, v) : null;
  return h("div.fm-costline.small",
    ico(v && /^kwh/.test(v.unit) ? "ev" : "fuel"),
    h("span.grow", c ? `Trip cost ≈ ${costText(c, v.currency)}` : "Trip cost: add your vehicle's consumption"),
    h("button.linkbtn", { type: "button", onclick: () => costDialog() }, c ? "Change" : "Set up"));
}

export async function costDialog() {
  const v = vehicle() || { unit: settings.get("units") === "imperial" ? "mpg" : "l100", consumption: "", price: "", currency: "", people: 1 };
  const unit = h("select.input", { "aria-label": "Consumption unit" }, Object.entries(COST_UNITS).map(([k, u]) => h("option", { value: k, selected: k === v.unit }, u.label)));
  const cons = h("input.input", { type: "number", min: "0", step: "0.1", inputmode: "decimal", value: v.consumption, "aria-label": "Consumption", placeholder: String(COST_UNITS[v.unit]?.def || 7) });
  const price = h("input.input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: v.price, "aria-label": "Price per unit", placeholder: "Optional" });
  const cur = h("input.input", { value: v.currency || "", maxlength: "4", "aria-label": "Currency symbol", placeholder: "e.g. €, $, £" });
  const people = h("input.input", { type: "number", min: "1", max: "9", step: "1", value: v.people || 1, "aria-label": "People sharing the cost" });
  const priceLbl = h("span", "Price per " + COST_UNITS[v.unit].energy);
  unit.onchange = () => { priceLbl.textContent = "Price per " + COST_UNITS[unit.value].energy; cons.placeholder = String(COST_UNITS[unit.value].def); };
  const r = await dialog({ title: "Trip cost", body: h("div.stack",
    h("p.muted.small", "Used for the cost line on driving routes. Kept on this device only."),
    h("label.field", h("span", "Consumption unit"), unit),
    h("label.field", h("span", "Consumption"), cons),
    h("label.field", priceLbl, price),
    h("label.field", h("span", "Currency symbol"), cur),
    h("label.field", h("span", "People sharing"), people)),
  actions: [{ label: "Remove", value: "remove", danger: true }, { label: "Cancel", value: null }, { label: "Save", value: "save", primary: true }] });
  if (r === "remove") { app.store.remove ? app.store.remove("vehicle") : app.store.set("vehicle", null); toast("Trip cost turned off"); app.refreshDirections && app.refreshDirections(); return; }
  if (r !== "save") return;
  const c = parseFloat(cons.value);
  if (!(c > 0)) { toast("Enter how much your vehicle uses"); return; }
  app.store.set("vehicle", { unit: unit.value, consumption: c, price: parseFloat(price.value) > 0 ? parseFloat(price.value) : "", currency: cur.value.trim().slice(0, 4), people: Math.max(1, Math.min(9, parseInt(people.value, 10) || 1)) });
  toast("Trip cost saved");
  app.refreshDirections && app.refreshDirections();
}
