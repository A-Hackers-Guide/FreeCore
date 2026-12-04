// Automatic EQ preset by genre (off by default): when a song starts, its
// genre tag picks an equalizer preset (classical → Classical, hip hop → Hip
// hop, podcasts and audiobooks → Podcast / spoken, ...). Songs without a
// matching genre go back to the EQ you chose yourself. Changing the EQ by hand
// always wins until the next song. Rules are editable and stay on this device.
import { h, clear, dialog, toast } from "../core/core.js";
import * as P from "./player.js";
import { store, on, isSpoken, isStream } from "./store.js";
import { presetForGenre, GENRE_EQ_DEFAULT } from "./playmath.js";

export const genreEqOn = () => store.get("genreEq", false);
export const genreEqMap = () => { const m = store.get("genreEqMap", null); return Array.isArray(m) && m.length ? m : GENRE_EQ_DEFAULT; };

function apply(t) {
  if (!genreEqOn() || !t || isStream(t)) return;
  const id = presetForGenre(t.genre, genreEqMap(), { spoken: isSpoken(t) });
  const eq = P.getEQ();
  if (id && P.PRESETS[id]) {
    if (!(eq.enabled && eq.preset === id)) P.setEQ({ enabled: true, preset: id }, { auto: true });
  } else if (eq.auto && eq.manual) {
    P.setEQ({ ...eq.manual }); // back to your own EQ
  }
}
on("track", apply);

export function setGenreEq(on) {
  store.set("genreEq", !!on);
  const eq = P.getEQ();
  if (on) apply(P.player.current);
  else if (eq.auto && eq.manual) P.setEQ({ ...eq.manual });
}

export async function editGenreEq() {
  let rows = genreEqMap().map(([p, id]) => [p, id]);
  const list = h("div.stack.genre-eq-rows");
  const presetSelect = (row) => {
    const s = h("select.input.sm", { "aria-label": "Preset for " + (row[0] || "this rule"), onchange: () => { row[1] = s.value; } },
      Object.entries(P.PRESETS).map(([id, p]) => h("option", { value: id, selected: id === row[1] }, p.name)));
    return s;
  };
  const draw = () => clear(list).append(...rows.map((row, i) => h("div.row.genre-eq-row",
    h("input.input.grow", { value: row[0], "aria-label": "Genre words (separate with |)", placeholder: "jazz|blues", oninput: (e) => { row[0] = e.target.value; } }),
    presetSelect(row),
    h("button.icon-btn", { type: "button", "aria-label": "Remove rule", title: "Remove rule", onclick: () => { rows.splice(i, 1); draw(); } }, "×"))));
  draw();
  const body = h("div.stack",
    h("p.muted.small", "When a song starts, the first rule whose words appear in its genre picks the EQ preset. Separate alternatives with |. Podcasts and audiobooks use the rule with the Podcast / spoken preset."),
    list,
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => { rows.push(["", "flat"]); draw(); const ins = list.querySelectorAll("input"); if (ins.length) ins[ins.length - 1].focus(); } }, "Add rule"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { rows = GENRE_EQ_DEFAULT.map(([p, id]) => [p, id]); draw(); } }, "Reset to defaults")));
  const ok = await dialog({ title: "EQ preset by genre", body, wide: true, actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (!ok) return;
  const clean = rows.map(([p, id]) => [String(p || "").trim(), id]).filter(([p, id]) => p && P.PRESETS[id]);
  store.set("genreEqMap", clean);
  toast(`Saved ${clean.length} genre rule${clean.length === 1 ? "" : "s"}.`);
  apply(P.player.current);
}
