// Learner profiles: first-run welcome, classroom picker, manage/export/import.
import { h, icon, toast, confirmDialog, downloadBlob, pickFiles, dialog } from "../../core/core.js";
import * as store from "./store.js";
import { GRADES } from "../engine/contract.js";
import { playerLevel } from "../engine/mastery.js";

function profileForm(init = {}, { submitLabel = "Start learning", onSubmit }) {
  let avatar = init.avatar || store.AVATARS[0], color = init.color || store.COLORS[0];
  const name = h("input.input", { value: init.name || "", placeholder: "Your name or nickname", maxlength: 24, "aria-label": "Name", autocomplete: "off" });
  const grade = h("select.input", { "aria-label": "Grade" }, GRADES.map((g) => h("option", { value: g.id, selected: (init.grade || "3") === g.id }, g.name)));
  const preview = h("span.avatar.xl");
  const paint = () => { preview.textContent = avatar; preview.style.setProperty("--pc", color); avs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === avatar)); cols.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.c === color)); };
  const avs = h("div.avatar-grid", { role: "group", "aria-label": "Avatar" }, store.AVATARS.map((a) => h("button", { type: "button", onclick: () => { avatar = a; paint(); } }, a)));
  const cols = h("div.color-row", { role: "group", "aria-label": "Colour" }, store.COLORS.map((c) => h("button", { type: "button", dataset: { c }, style: { background: c }, "aria-label": "Colour " + c, onclick: () => { color = c; paint(); } })));
  const form = h("form.profile-form", { onsubmit: (e) => { e.preventDefault(); onSubmit({ name: name.value.trim() || "Learner", avatar, color, grade: grade.value }); } },
    h("div.row.center", preview),
    h("label.field", h("span", "Name"), name),
    h("label.field", h("span", "Grade"), grade),
    h("div.field", h("span", "Pick an avatar"), avs),
    h("div.field", h("span", "Pick a colour"), cols),
    h("button.btn.primary.big", { type: "submit" }, submitLabel));
  paint();
  setTimeout(() => name.focus(), 50);
  return form;
}

export function onboarding(root, done) {
  root.replaceChildren(h("div.page.welcome",
    h("div.welcome-hero",
      h("div.welcome-art", { "aria-hidden": "true" }, "🧮📚🔬🌍🎨"),
      h("h1", "Welcome to FreeArithmetic"),
      h("p.lead", "Every subject, every grade, Pre-K to college: maths, science, English, social studies, languages, coding, art, music, health and money skills. Lessons, practice, games and science labs."),
      h("p.muted.small", "Free forever. No ads, no account. Your progress is saved on this device only.")),
    h("div.card.welcome-card", h("h2", "Who's learning?"),
      profileForm({}, { onSubmit: async (v) => { const p = await store.createProfile(v.name, v); await store.switchProfile(p.id); toast(`Hi ${p.name}! Let's learn.`); done(); } })),
    h("div.row.center", h("button.btn.ghost.sm", { type: "button", onclick: () => importFlow(done) }, h("span", { html: icon("upload"), style: "display:contents" }), "I have a progress file"))));
}

export function pickProfileScreen(root, done) {
  root.replaceChildren(h("div.page.picker",
    h("h1", "Who's learning today?"),
    h("div.picker-grid", store.profiles().map((p) => h("button.picker-card", { type: "button", onclick: async () => { await store.switchProfile(p.id); done(); } },
      h("span.avatar.xl", { style: { "--pc": p.color } }, p.avatar), h("b", p.name), h("span.small.muted", gradeName(p.grade)))),
      h("button.picker-card.add", { type: "button", onclick: () => { location.hash = "#/profiles?new=1"; done(); } }, h("span.avatar.xl", "＋"), h("b", "New learner")))));
}
const gradeName = (g) => (GRADES.find((x) => x.id === g) || {}).name || "";

async function importFlow(after) {
  const files = await pickFiles({ accept: ".json,application/json", multiple: false });
  if (!files || !files.length) return;
  try {
    const data = await store.readProgressFile(files[0]);
    const p = await store.importProfile(data);
    if (!store.me()) await store.switchProfile(p.id);
    toast(`Imported ${p.name}'s progress.`);
    after && after();
  } catch (e) { toast(e.message || "That file couldn't be read."); }
}

export async function profilesPage(root, params, query) {
  const render = () => {
    const cur = store.me();
    root.replaceChildren(h("div.page",
      h("div.page-head", h("h1", "Learners"), h("span.grow"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => importFlow(render) }, h("span", { html: icon("upload"), style: "display:contents" }), "Import"),
        h("button.btn.primary.sm", { type: "button", onclick: () => addNew() }, h("span", { html: icon("add"), style: "display:contents" }), "Add learner")),
      h("p.muted", "Each learner has their own progress, awards and settings. Everything stays on this device; export a file to move it, or use Settings → Backup & move for the whole suite."),
      h("div.profile-list", store.profiles().map((p) => {
        const lv = playerLevel(p.xp);
        const t = store.totals(p);
        return h("div.card.profile-card" + (cur && p.id === cur.id ? ".on" : ""),
          h("span.avatar.lg", { style: { "--pc": p.color } }, p.avatar),
          h("div.grow", h("b", p.name), h("div.small.muted", `${gradeName(p.grade)} · Level ${lv.level} · ${t.mastered} mastered · ${t.q} questions`)),
          h("div.row.wrap",
            cur && p.id === cur.id ? h("span.badge", "Learning now") : h("button.btn.primary.sm", { type: "button", onclick: async () => { await store.switchProfile(p.id); toast(`Switched to ${p.name}`); render(); } }, "Switch"),
            h("button.btn.ghost.sm", { type: "button", onclick: () => edit(p) }, "Edit"),
            h("button.btn.ghost.sm", { type: "button", onclick: () => exportP(p) }, h("span", { html: icon("download"), style: "display:contents" }), "Export"),
            h("button.btn.ghost.sm.danger-text", { type: "button", onclick: () => del(p) }, "Delete")));
      }))));
  };
  const addNew = async () => {
    const box = h("div");
    let close;
    box.append(profileForm({ grade: store.me()?.grade }, { submitLabel: "Add learner", onSubmit: async (v) => { const p = await store.createProfile(v.name, v); await store.switchProfile(p.id); toast(`Welcome, ${p.name}!`); close && close(); render(); } }));
    dialog({ title: "New learner", body: box, actions: [{ label: "Cancel" }], onOpen: (_, c) => { close = c; } });
  };
  const edit = (p) => {
    const box = h("div");
    let close;
    box.append(profileForm(p, { submitLabel: "Save", onSubmit: (v) => { store.updateProfile(v, p); close && close(); render(); } }));
    dialog({ title: "Edit " + p.name, body: box, actions: [{ label: "Cancel" }], onOpen: (_, c) => { close = c; } });
  };
  const exportP = (p) => {
    const blob = new Blob([JSON.stringify(store.exportProfile(p), null, 1)], { type: "application/json" });
    downloadBlob(blob, `FreeArithmetic-${p.name.replace(/[^\w-]+/g, "_")}-${new Date().toISOString().slice(0, 10)}.json`);
  };
  const del = async (p) => {
    if (!(await confirmDialog(`Delete ${p.name}?`, `This permanently removes ${p.name}'s progress, awards and settings from this device. Export a file first if you might want it back.`, "Delete", true))) return;
    await store.deleteProfile(p.id);
    toast(`${p.name} was deleted.`);
    if (!store.hasProfiles()) { location.hash = "#/"; return; }
    render();
  };
  render();
  if (query.new) { history.replaceState(null, "", "#/profiles"); addNew(); }
}
