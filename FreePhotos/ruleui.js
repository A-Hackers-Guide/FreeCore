// Smart album editor: pick rules ("Rating at least 4 stars", "Camera contains
// …", "Taken in the last 90 days"…), see how many photos match as you go.
import { h, dialog, toast, clear, iconBtn, plural } from "../core/core.js";
import { lib, allItems, createRuleAlbum, updateAlbum, inAlbumSet } from "./library.js";
import { RULE_FIELDS, normalizeRules, filterByRules } from "./rules.js";
import { go } from "./ui.js";

const FIELD = new Map(RULE_FIELDS.map((d) => [d.f, d]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const defaultValue = (d) => (d.values ? d.values[0][0] : d.date ? today() : d.f === "lastdays" ? "90" : d.f === "year" ? String(new Date().getFullYear()) : d.number ? "1" : "");

// Opens the editor. album: an existing rule album to edit, or null for a new one. seed: starting rules.
export async function ruleAlbumDialog(album = null, seed = null) {
  const start = (album && album.rules) || normalizeRules(seed) || { match: "all", rules: [{ f: "rating", op: "gte", v: "4" }] };
  let rules = start.rules.map((r) => ({ ...r }));
  const name = h("input.input", { type: "text", value: album ? album.name : "", placeholder: "Album name, e.g. Best of this year", "aria-label": "Album name", maxlength: "80" });
  const match = h("select.input", { "aria-label": "Match" }, h("option", { value: "all", selected: start.match !== "any" }, "all of these rules"), h("option", { value: "any", selected: start.match === "any" }, "any of these rules"));
  const list = h("div.stack.rule-list");
  const count = h("p.small.muted", { "aria-live": "polite" });
  const def = () => ({ match: match.value, rules });
  const inAlbum = inAlbumSet();
  const all = allItems();
  const recount = () => {
    const d = normalizeRules(def());
    const n = d ? filterByRules(all, d, { inAlbum }).length : 0;
    count.textContent = d ? `${plural(n, "photo or video", "photos and videos")} match right now. The album keeps itself up to date.` : "Add at least one complete rule.";
  };
  const row = (r, i) => {
    const d = FIELD.get(r.f);
    const field = h("select.input", { "aria-label": "Rule " + (i + 1) + " field", onchange: () => { const nd = FIELD.get(field.value); rules[i] = { f: nd.f, op: nd.ops[0][0], v: defaultValue(nd) }; paint(); } },
      RULE_FIELDS.map((x) => h("option", { value: x.f, selected: x.f === r.f }, x.label)));
    const op = d.ops.length > 1 ? h("select.input", { "aria-label": "Rule " + (i + 1) + " condition", onchange: () => { r.op = op.value; recount(); } }, d.ops.map(([o, l]) => h("option", { value: o, selected: o === r.op }, l))) : h("span.small.muted.rule-op", d.ops[0][1] === "date" || d.ops[0][1] === "days" ? "" : d.ops[0][1]);
    let val;
    if (d.values) val = h("select.input", { "aria-label": "Rule " + (i + 1) + " value", onchange: () => { r.v = val.value; recount(); } }, d.values.map(([v, l]) => h("option", { value: v, selected: v === r.v }, l)));
    else val = h("input.input", { type: d.date ? "date" : d.number ? "number" : "text", value: r.v, min: d.number ? "0" : null, "aria-label": "Rule " + (i + 1) + " value", placeholder: d.text ? "text" : "", oninput: () => { r.v = val.value; recount(); } });
    const unit = d.f === "lastdays" ? h("span.small.muted", "days") : null;
    return h("div.rule-row", field, op, val, unit, iconBtn("close", "Remove rule", () => { rules.splice(i, 1); paint(); }, "sm"));
  };
  const paint = () => { clear(list).append(...rules.map(row)); recount(); };
  const add = h("button.btn.ghost.sm", { type: "button", onclick: () => { rules.push({ f: "kind", op: "is", v: "image" }); paint(); const s = list.querySelectorAll(".rule-row select"); const last = list.lastElementChild && list.lastElementChild.querySelector("select"); (last || s[0]) && (last || s[0]).focus(); } }, "+ Add rule");
  paint();
  const body = h("div.stack.rule-editor",
    h("label.field", h("span", "Name"), name),
    h("div.row.wrap", h("span", "Include photos that match"), match),
    list, add, count,
    h("p.small.muted", "Smart albums are worked out on this device from what FreePhotos knows about each photo."));
  match.addEventListener("change", recount);
  const ok = await dialog({ title: album ? "Edit smart album" : "New smart album", wide: true, body, actions: [{ label: "Cancel", value: false }, { label: album ? "Save" : "Create", primary: true, value: true }] });
  if (!ok) return null;
  const d = normalizeRules(def());
  if (!d) { toast("Add at least one complete rule."); return null; }
  const nm = name.value.trim() || "Smart album";
  if (album) { await updateAlbum(album.id, { name: nm, rules: d }); toast("Smart album saved."); return lib.albums.get(album.id); }
  const a = await createRuleAlbum(nm, d);
  if (a) go("#/album/" + encodeURIComponent(a.id));
  return a;
}
